// The printed page runs in the Codex browser against an anonymous preview.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import host from '../tests/browser/qa-host.cjs';
const {loopback,requireAnonymous,start,appResponse,save}=host;
const require=createRequire(import.meta.url);
const registry=require('../data/artist-timeline-registry.json');
const base=loopback(process.argv[2]||'http://127.0.0.1:8873'),output=process.argv[3];
const catalog=await requireAnonymous(base);
const historical=new Map([
  ['recvxyEBDZJAXm','BlockBerryCreative（历史）'],
  ['recvxyEBDZB3pz','Woollim Entertainment（历史）'],
  ['recvxyEBDZPbu5','IST Entertainment（历史）'],
]);
const featured=new Set(['ive','illit','triples','badvillain','katseye']);
const groups=registry.map(({slug,path,groupId})=>{
  const group=catalog.groups.find(row=>row.id===groupId);
  assert.ok(group&&path==='/artists/'+slug,slug);
  return {slug,path,groupId,company:group.company?.trim()||historical.get(groupId)||'公司未收录',featured:featured.has(slug)};
});
assert.equal(new Set(groups.map(g=>g.slug)).size,51);
const plan=[390,1440].flatMap(width=>[
  ...groups.map(({slug,path})=>({slug,width,path})),
  ...[null,0,7.5].flatMap(average=>['groups','home'].map(view=>({view,width,average,path:'/?view='+view}))),
]);

async function inspect({groups,jobs},status,send){
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const visible=node=>!!node?.getBoundingClientRect().height&&!node.closest('[hidden],[inert]')&&
    node.ownerDocument.defaultView.getComputedStyle(node).visibility==='visible';
  const check=(ok,label)=>{if(!ok)throw Error(label);};
  for(const [index,job] of jobs.entries()){
    status.textContent=[index+1,'/',jobs.length,job.width,job.slug||job.view].join(' ');
    const frame=document.createElement('iframe');
    frame.width=job.width;frame.height=900;frame.title=job.slug||job.view;
    const row={...job,pageErrors:[]};
    row.status=(await send({begin:index})).status;
    try{
      check(row.status===200,'页面响应 '+row.status);
      frame.src=job.path;
      document.querySelector('section').replaceChildren(frame);
      const deadline=performance.now()+18000;
      let ready=false;
      while(!ready&&performance.now()<deadline){
        await delay(45);
        const doc=frame.contentDocument;
        if(!doc?.body||!frame.contentWindow.qaErrors)continue;
        if(job.view){
          const cards=[...doc.querySelectorAll(job.view==='groups'?'#group-index-results .music-group-card':'.music-group-rail .music-group-card')];
          const expected=groups.filter(group=>job.view==='groups'||group.featured);
          if(cards.length!==expected.length)continue;
          await doc.fonts.ready;
          const keys=new Set(cards.map(card=>card.dataset.browseAnchor));
          check(keys.size===expected.length,'重复团卡');
          for(const group of expected){
            const card=cards.find(node=>node.dataset.browseAnchor==='group-'+group.groupId);
            check(card,group.slug+' 缺少团卡');
            check(card.querySelector('p')?.textContent.trim()===group.company,group.slug+' 所属公司或历史署名不符');
            check(!card.textContent.includes('我的 MV 均分'),group.slug+' 不应回退为个人均分');
            check(card.scrollWidth<=card.clientWidth+1,group.slug+' 团卡横向溢出');
          }
          row.checked=cards.length;row.visible=cards.filter(visible).length;ready=true;
        }else if(job.slug==='udtt'){
          // The restricted viewer is never exposed to this proxy.
          const region=doc.querySelector('[aria-label="UDTT 团体与作品"]');
          if(!visible(region))continue;
          const links=[...region.querySelectorAll('a[href*="work="]')];
          check(links.length>0,'没有保留公开作品');
          check(links.every(link=>new URL(link.href).searchParams.get('returnTo')===job.path),'作品缺少 UDTT 返回路径');
          check([...doc.querySelectorAll('[data-udtt-native-host] button')].some(btn=>visible(btn)&&btn.textContent.trim()==='重新读取'),'没有可操作的重读入口');
          row.publicWorks=links.length;row.view='public works fallback';ready=true;
        }else if(['izna','ifeye'].includes(job.slug)){
          ready=[...doc.querySelectorAll('[data-ifeye-native-host] > div,[data-izna-native-host] > div')]
            .some(host=>host.shadowRoot&&[...host.shadowRoot.querySelectorAll('a,button')].some(el=>visible(el)&&el.textContent.trim()));
          row.view='shadow layout';
        }else{
          ready=[...doc.querySelectorAll('h1,h2')].some(node=>visible(node)&&node.innerText.trim())&&doc.body.innerText.trim().length>45;
          row.view='React layout';
        }
      }
      check(ready,'未看到可用团页或预期数量的团卡');
      const win=frame.contentWindow;
      await win.document.fonts.ready;
      check(win.innerWidth===job.width,'内嵌页面宽度不符');
      row.overflow=win.document.documentElement.scrollWidth>win.innerWidth;
      row.pageErrors=win.qaErrors;
      check(!row.overflow,'横向溢出');
      check(!row.pageErrors.length,'页面报错');
    }catch(error){row.failure=String(error);}
    await send({index,row});
    frame.remove();
  }
  return await send({finish:true});
}

const results=[],groupCardScores=[];
const previous=process.argv.includes('--resume')
  ?[...JSON.parse(readFileSync(output,'utf8')),...JSON.parse(readFileSync(output+'.cards.json','utf8'))]:[];
const jobs=plan.filter(job=>{
  const prior=previous.find(row=>!row.failure&&row.status===200&&!row.overflow&&row.pageErrors?.length===0&&
    Object.keys(job).every(key=>row[key]===job[key]));
  if(!prior)return true;
  (job.slug?results:groupCardScores).push(prior);
  return false;
});
let next=0,active=null,documentResponse;
function write(){
  save(output,results);
  if(output)save(output+'.cards.json',groupCardScores);
}
await start({
  title:'51 团首页和团卡公司',config:{groups,jobs},run:inspect,
  async receive(receipt){
    if(receipt.status==='failed'){console.error(receipt.error);write();return;}
    if(receipt.finish){
      assert.equal(next,jobs.length);
      results.sort((a,b)=>a.width-b.width||a.slug.localeCompare(b.slug));
      const failures=[...results,...groupCardScores].filter(row=>row.failure);
      const summary={status:failures.length?'failed':'passed',checked:results.length,failures,groupCardScores};
      write();console.log(JSON.stringify(summary));return summary;
    }
    if(receipt.begin!==undefined){
      assert.ok(!active&&receipt.begin===next&&jobs[next]);
      active=jobs[next];
      const context={url:new URL(active.path,base),req:{headers:{accept:'text/html'}}};
      documentResponse=await appResponse(base,context,{observer:()=>{}});
      return {status:documentResponse.status};
    }
    assert.ok(active&&receipt.index===next&&Object.keys(active).every(key=>receipt.row[key]===active[key]));
    (active.slug?results:groupCardScores).push(receipt.row);
    active=null;next++;
    write();
    if(next%10===0)console.log(next+'/'+jobs.length);
  },
  async route(context){
    const job=active;
    if(!job)return context.reply('等待下一项',undefined,409);
    const page=context.url.pathname+context.url.search===job.path;
    const {body,type,status}=page?documentResponse:await appResponse(base,context,{
      fallback:true,
      catalog:job.view?data=>({...data,groups:data.groups.map(group=>({...group,average:job.average}))}):undefined,
    });
    context.reply(body,type,status);
  },
});
