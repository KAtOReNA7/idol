// Compare two anonymous local builds inside the same Codex browser. The loopback
// server shapes response delivery; no Chromium/CDP network override is used.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import host from '../tests/browser/qa-host.cjs';
const {loopback,requireAnonymous,preview,appResponse,save,start}=host;
const origins={before:loopback(process.argv[2]),after:loopback(process.argv[3])};
assert.notEqual(origins.before,origins.after);
const output=process.argv[4];
async function catalog(origin,artist){
  const url='/api/catalog?shape=display-v1'+(artist?'&artist='+artist:'');
  const response=await preview(origin,url);
  assert.equal(response.status,200);
  const bytes=Buffer.from(await response.arrayBuffer());
  const {groups,members,works,ratings,counts}=JSON.parse(bytes);
  return {bytes:bytes.length,counts,stages:works.filter(work=>work.stage).length,
    rowsSha256:createHash('sha256').update(JSON.stringify([groups,members,works,ratings])).digest('hex')};
}
const contract={};
for(const [name,origin] of Object.entries(origins)){
  await requireAnonymous(origin);
  contract[name]={all:await catalog(origin),ive:await catalog(origin,'ive')};
}
assert.deepEqual(contract.before,contract.after,'两版本需要相同的匿名目录和 IVE 子集');
const conditions={
  samplesPerWidthAndBuild:7,warmupPairsExcluded:1,latencyMs:25,downMbps:20,upMbps:null,
  browserCache:'每项新建同宽内嵌页面，所有资源禁用 HTTP 缓存，共用浏览器会话',
  workerCache:'预热后测量',externalRequests:'禁止外部请求',
  network:'本机 GET 服务按响应体字节以共享速率串行发出，单请求额外等 25 ms。没有模拟上传带宽或浏览器协议栈。',
  metric:'从导航开始到第一张作品卡片标题有文字且布局高度大于零所用的毫秒数。',
};
const jobs=[];
for(const width of [390,1440]){
  for(let round=-1;round<conditions.samplesPerWidthAndBuild;round++){
    const order=round%2===0?['before','after']:['after','before'];
    for(const name of order)jobs.push({width,round,name});
  }
}

function observeTitle(){
  const observer=new MutationObserver(()=>{
    const title=document.querySelector('.work-card h3');
    if(!title?.textContent||title.getBoundingClientRect().height<=0)return;
    window.firstWorkTitleMs=performance.now();
    observer.disconnect();
  });
  observer.observe(document,{subtree:true,childList:true});
}
async function measure({jobs},status,send){
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  for(const [index,job] of jobs.entries()){
    const {width,name,round}=job;
    status.textContent=[index+1,'/',jobs.length,name,width,round<0?'预热':'测量'].join(' ');
    const frame=document.createElement('iframe');
    frame.width=width;frame.height=900;
    frame.title='作品库 · '+name;
    await send({begin:index});
    frame.src='/?view=works';
    document.querySelector('section').replaceChildren(frame);
    const end=performance.now()+45000;
    while(!frame.contentWindow.firstWorkTitleMs){
      if(performance.now()>end)throw Error('未显示作品标题 · '+name);
      await delay(35);
    }
    const win=frame.contentWindow;
    const ms=win.firstWorkTitleMs;
    const title=frame.contentDocument.querySelector('.work-card h3').textContent;
    if(win.innerWidth!==width||win.qaErrors.length||!title)throw Error('首张卡片、宽度或运行状态异常');
    await send({index,...job,ms,title});
    frame.remove();
  }
  return await send({finish:true});
}
const result={status:'running',conditions,contract,measurements:[],median:{}};
let active=null,next=0,nextResponse=0,title;
await start({
  title:'作品库两版本同条件测量',run:measure,config:{jobs},
  receive(row){
    if(row.status==='failed'){
      result.status='failed';result.error=row.error;save(output,result);
      console.error(row.error);return;
    }
    if(row.begin!==undefined){
      assert.ok(!active&&row.begin===next&&jobs[next]);
      active=jobs[next];nextResponse=0;return;
    }
    if(row.finish){
      assert.equal(next,jobs.length);
      for(const width of [390,1440]){
        result.median[width]={};
        for(const name of Object.keys(origins)){
          const values=result.measurements.filter(r=>r.width===width&&r.name===name).map(r=>r.ms).sort((a,b)=>a-b);
          assert.equal(values.length,conditions.samplesPerWidthAndBuild);
          result.median[width][name]=values[Math.floor(values.length/2)];
        }
      }
      result.status='passed';
      save(output,result);
      console.log(JSON.stringify(result.median));
      return {status:'passed',measurements:result.measurements.length,median:result.median};
    }
    assert.ok(active&&row.index===next&&Object.keys(active).every(k=>row[k]===active[k]));
    assert.ok(Number.isFinite(row.ms)&&row.ms>0&&row.title);
    if(!title)title=row.title;
    assert.equal(row.title,title,'两个版本的首支作品不同');
    if(row.round>=0)result.measurements.push({...active,ms:row.ms});
    active=null;next++;
    save(output,result);console.log(next+'/'+jobs.length);
  },
  async route(context){
    const job=active;
    if(!job)return context.reply('等待下一项',undefined,409);
    const {body,type,status}=await appResponse(origins[job.name],context,{observer:observeTitle});
    if(active!==job||context.res.destroyed)return context.reply('已完成本项',undefined,409);
    const now=performance.now();
    nextResponse=Math.max(now+conditions.latencyMs,nextResponse)+body.length*8/(conditions.downMbps*1000);
    await delay(Math.max(0,nextResponse-now));
    context.reply(body,type,status);
  },
});
