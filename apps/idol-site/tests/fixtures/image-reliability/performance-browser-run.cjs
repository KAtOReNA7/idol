'use strict';
// Start the existing synthetic performance-server.py first. Open the URL printed
// below in the Codex browser. Every sample is saved before the next one starts.
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {loopback,preview,save,start}=require('../../browser/qa-host.cjs');
const dimensions=[{width:1280,height:900},{width:390,height:844},{width:320,height:720}];
const counts=[12,120,600];
function percentile(values,p){
  if(!values.length)return null;
  const sorted=[...values].sort((a,b)=>a-b);
  return sorted[Math.max(0,Math.ceil(sorted.length*p)-1)];
}
function summarize(records){
  const summary=[];
  for(const phase of ['before','after'])for(const viewport of dimensions)for(const count of counts)for(const cache of ['cold','warm']){
    const rows=records.filter(row=>row.phase===phase&&row.viewport.width===viewport.width&&row.count===count&&row.cache===cache);
    if(!rows.length)continue;
    const metrics={};
    const fields={
      lcp:r=>r.initial.lcp,cls:r=>r.final.cls,firstVisibleMs:r=>r.initial.firstVisibleMs,
      firstImageLoadCallbackMs:r=>r.initial.firstImageLoadCallbackMs,
      serverRequests:r=>r.serverImageRequests.length,duplicateRequests:r=>r.duplicateServerRequests,
      criticalImageStartMs:r=>{
        const starts=r.initial.resources.filter(row=>new URL(row.name).searchParams.get('asset')==='0').map(row=>row.startTime);
        return starts.length?Math.min(...starts):null;
      },
      domCount:r=>r.final.domCount,
    };
    for(const [name,get] of Object.entries(fields)){
      const values=rows.map(get).filter(Number.isFinite);
      metrics[name]={measuredRuns:values.length,median:percentile(values,.5),p95:percentile(values,.95)};
    }
    summary.push({phase,viewport,count,cache,metrics});
  }
  return summary;
}

// This code belongs to the synthetic page. No browser evaluation can mutate the app.
async function measure(config,status,send){
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function wait(test,label){
    const deadline=performance.now()+16000;
    while(!test()){
      if(performance.now()>deadline)throw Error(label);
      await delay(40);
    }
  }
  for(const [index,job] of config.jobs.entries()){
    const {phase,viewport,count,run,cache,key}=job;
    status.textContent=[index+1,'/',config.jobs.length,phase,viewport.width,count,cache].join(' ');
    const frame=document.createElement('iframe');
    frame.width=viewport.width;
    frame.height=viewport.height;
    frame.title='本地合成图像测量';
    const src='/'+phase+'.html?count='+count+'&run='+key;
    await send({begin:index});
    frame.src=src;
    document.querySelector('section').replaceChildren(frame);
    await wait(()=>frame.contentDocument?.querySelector('main img')&&frame.contentWindow.readFixtureMetrics,'合成图加载超时');
    const win=frame.contentWindow,doc=frame.contentDocument;
    if(win.innerWidth!==viewport.width||win.innerHeight!==viewport.height)throw Error('测量视口不符');
    const read=()=>win.readFixtureMetrics();
    await wait(()=>doc.querySelector('main img').naturalWidth>0,'首张图未完成解码');
    // The initial sample follows 500 ms of local image-network inactivity.
    let prior=-1,last=performance.now();
    await wait(()=>{
      const complete=[...doc.querySelectorAll('main img')].filter(img=>img.complete).length;
      if(complete!==prior){prior=complete;last=performance.now();}
      return performance.now()-last>500;
    },'初次加载未稳定');
    const initial=read();
    for(let y=0;y<doc.documentElement.scrollHeight;y+=Math.max(200,win.innerHeight-100)){
      win.scrollTo(0,y);
      await delay(40);
    }
    await delay(500);
    const scrolled=read();
    for(const id of ['identity-swap','identity-swap','source-swap','source-swap']){
      doc.getElementById(id).click();
      await delay(50);
    }
    await delay(300);
    const final=read();
    const remote=win.performance.getEntriesByType('resource').filter(r=>new URL(r.name).origin!==location.origin).map(r=>r.name);
    if(remote.length||final.errors.length||final.imgCount!==count||final.altCount!==count)throw Error('合成图片数量、替代文字、请求或运行状态异常');
    await send({index,phase,viewport,count,run,cache,initial,scrolled,final,remote,browserVersion:navigator.userAgent});
  }
  return await send({finish:true});
}

async function main(){
  const base=loopback(process.argv[2]||'http://127.0.0.1:8316');
  const output=process.argv[3];
  if(!output||!path.isAbsolute(output))throw Error('请提供本机临时目录中的绝对 JSON 文件路径');
  const quick=process.argv.includes('--smoke');
  const runs=quick?1:5;
  const jobs=[];
  for(const phase of ['before','after'])for(const viewport of quick?dimensions.slice(0,1):dimensions)
    for(const count of quick?[12]:counts)for(let run=0;run<runs;run++){
      const key=randomUUID();
      for(const cache of ['cold','warm'])jobs.push({phase,viewport,count,run,cache,key});
    }
  const report={createdAt:new Date().toISOString(),settings:{dimensions:quick?dimensions.slice(0,1):dimensions,
    counts:quick?[12]:counts,runs,sourceQuality:'same 800×600 SVG, 120 ms server delay, four identities per source',
    browser:'Codex 内置浏览器，标注的是内嵌视口。冷暖样本共用一个图像地址，每对使用独立地址。浏览器会话不重置。'},
    state:'not-run',records:[],browserVersion:null};
  const response=await preview(base,'/__stats');
  if(!response.ok||!Array.isArray((await response.json()).requests))throw Error('需要现有的 performance-server.py 合成服务');
  save(output,report);
  let current=null;
  const journal=output+'.ndjson';
  const fs=require('node:fs');
  fs.writeFileSync(journal,'');
  await start({
    title:'合成图片访问测量',run:measure,config:{jobs},
    async receive(receipt){
      if(receipt.status==='failed'){
        report.state=report.records.length?'partial':'not-run';
        report.reason=receipt.error;
        report.summary=summarize(report.records);
        save(output,report);
        console.error(report.reason);
        return;
      }
      if(receipt.finish){
        if(current!==null||report.records.length!==jobs.length)throw Error('缺少样本');
        report.summary=summarize(report.records);
        report.state=quick?'smoke':'measured';
        save(output,report);
        console.log(JSON.stringify({state:report.state,count:report.records.length,output}));
        return {status:'passed',state:report.state,records:report.records.length,cells:report.summary.length};
      }
      if(receipt.begin!==undefined){
        if(current!==null||receipt.begin!==report.records.length||!jobs[receipt.begin])throw Error('样本顺序错误');
        const reset=await preview(base,'/__reset');
        if(!reset.ok)throw Error('合成图片请求计数未清空');
        current=receipt.begin;
        return;
      }
      const job=jobs[current];
      if(!job||receipt.index!==current||['phase','count','run','cache'].some(k=>job[k]!==receipt[k])||
        receipt.viewport.width!==job.viewport.width||receipt.viewport.height!==job.viewport.height)throw Error('样本与计划不一致');
      const stats=await (await preview(base,'/__stats')).json();
      const requests=stats.requests.filter(row=>new URL(row.path,base).searchParams.get('run')===job.key);
      report.browserVersion=receipt.browserVersion;
      const row={...receipt,serverImageRequests:requests,duplicateServerRequests:requests.length-new Set(requests.map(entry=>entry.path)).size};
      report.records.push(row);
      fs.appendFileSync(journal,JSON.stringify(row)+'\n');
      current=null;
      if(report.records.length%10===0)console.log(report.records.length+'/'+jobs.length);
    },
    async route({url,reply}){
      if(!['/before.html','/after.html','/before.js','/after.js','/fixture.css','/synthetic-image.svg'].includes(url.pathname)){
        return reply('Only the synthetic preview is exposed',undefined,404);
      }
      const res=await preview(base,url.pathname+url.search);
      const cache=url.pathname==='/synthetic-image.svg'?res.headers.get('cache-control'):'no-store';
      reply(Buffer.from(await res.arrayBuffer()),res.headers.get('content-type'),res.status,cache);
    },
  });
}
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=2;});
exports.summarize=summarize;
