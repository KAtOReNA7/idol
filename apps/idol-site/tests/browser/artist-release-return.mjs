// Run exclusively inside the loopback QA page. Exercise the actual controls
// on the source page. A direct visit to a release cannot test its Back target.
import {localDestination,releaseReturnPlan,releaseDestination,releaseImageSelector} from './qa-journeys.mjs';

const frame = document.querySelector('iframe');
const output = document.querySelector('output');
const button = document.querySelector('button');
const args = new URLSearchParams(location.search);
const local = path => localDestination(path,location.origin);
const pause = ms => new Promise(resolve => setTimeout(resolve,ms));
const view = () => frame.contentWindow;
const page = () => frame.contentDocument;
const path = () => view().location.pathname + view().location.search;
const pathOf = url => url.pathname + url.search;
const navigateButtons = [
  '.sr-release > button.sr-cover', '.sr-release h3 button',
  '.uf-featured-release button.uf-button', '.uf-release-row[data-release-key]',
  '.bf-hero button.bf-primary', '.bf-hero button.bf-square', '.bf-release-grid [data-design-release] > button',
  'button.ah-release', 'button.hg-release', 'button.vc-release',
  '.ke-latest-grid button.ke-button', 'button.ke-latest-art', '.ke-related-releases button',
  '.ke-editorial-grid button[data-release-trigger]',
].join(',');

function root(){
  const doc=page();
  const host=doc?.querySelector('[data-izna-native-host],[data-ifeye-native-host]');
  if(!host)return doc;
  return Array.from(host.querySelectorAll('div')).find(el=>el.shadowRoot)?.shadowRoot;
}

function anchor(source,el){
  const href=el.getAttribute('href');
  if(!href?.startsWith('/artists/')||el.matches('[target],[download]'))return;
  const url=local(href);
  return release(source,url) ? pathOf(url) : undefined;
}

function release(source,url){
  return releaseDestination(source,url,location.origin);
}

function targets(source){
  return Array.from(root()?.querySelectorAll('a[href],'+navigateButtons)||[]).filter(el=>
    (el.tagName==='BUTTON'||anchor(source,el)) && !el.matches(':disabled') &&
    !el.closest('[inert],[hidden],[aria-hidden="true"],[aria-disabled="true"],dialog,[role="dialog"],[data-artist-timeline],[data-timeline-host]') &&
    el.getBoundingClientRect().width>2 && el.getBoundingClientRect().height>2 && view().getComputedStyle(el).visibility==='visible');
}

function describe(source,el){
  const link=anchor(source,el);
  const name=(el.getAttribute('aria-label')||el.innerText||el.querySelector('img')?.alt||'').trim().replace(/\s+/g,' ').slice(0,100);
  return {link:link||null,tag:el.tagName,name,image:!!el.querySelector('img')};
}

async function waitUntil(read,label,ms=5500){
  const until=Date.now()+ms;
  do{
    const value=read();
    if(value)return value;
    await pause(24);
  }while(Date.now()<until);
  throw Error(label);
}

const shown=()=>{
  const r=root();
  const text=r?.querySelector('main')?.innerText||r?.textContent?.slice(0,250);
  return text?.trim().length>3 && !/正在打开页面|正在打开档案|正在读取手帐关联|正在加载音乐资料/.test(text.slice(0,220))
    && r?.querySelector('h1,h2,[role="heading"],main a,main button');
};

async function open(source,url){
  const destination=local(url);
  if(destination.pathname!==source||!source.startsWith('/artists/'))throw Error('团页地址不匹配');
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('打开来源页超时')),13000);
    frame.onload=()=>{clearTimeout(timer);frame.onload=null;resolve();};
    frame.src=destination.href;
  });
  await waitUntil(shown,'来源页未就绪',7500);
  await Promise.race([page().fonts.ready,pause(1600)]);
  await pause(140);
  const actual=path();
  if(actual!==url&&!(url==='/artists/ifeye?section=works'&&actual===url+'&format=mv'))throw Error('来源页已跳转');
  return actual;
}

// A restored card can look stable for a few frames and then move when the
// browser decodes an earlier image. Only the opt-in slow-image run waits for
// that second observation. Never replace a failed first check with a late pass.
function artworkStatus(){
  const selector=releaseImageSelector(path());
  if(!selector)throw Error('未配置此团的慢图复验位置');
  const images=Array.from(root().querySelectorAll(selector));
  const visible=images.filter(img=>{
    const box=img.getBoundingClientRect();
    return box.width>0&&box.bottom>=0&&box.top<view().innerHeight;
  });
  const loaded=images.filter(img=>img.complete&&img.naturalWidth>0).length;
  return {images:images.length,loaded,visible:visible.length,
    pending:visible.filter(img=>!img.complete).length,
    failed:images.filter(img=>img.complete&&!img.naturalWidth).length};
}

async function inspect(source,original,expected,index){
  const identify=()=>{
    if(path()!==original||!shown())return;
    const choices=targets(source);
    if(choices.length!==expected.length)return;
    const el=choices[index];
    if(!el||JSON.stringify(describe(source,el))!==JSON.stringify(expected[index]))return;
    return el;
  };
  const el=await waitUntil(identify,'找不到原发行入口');
  el.scrollIntoView({block:'center',behavior:'instant'});
  el.focus({preventScroll:true});
  // A long grid can still be moving from the previous return. Take the
  // reference point only after both the viewport and the card have settled.
  let last,consecutive=0;
  const before=await waitUntil(()=>{
    if(!el.isConnected||root().activeElement!==el)throw Error('未聚焦原入口');
    const point={scroll:Math.round(view().scrollY),top:Math.round(el.getBoundingClientRect().top),body:page().documentElement.clientWidth};
    consecutive=JSON.stringify(last)===JSON.stringify(point)?consecutive+1:0;
    last=point;
    return consecutive>=4&&point;
  },'原入口位置未稳定');
  if(before.top>=view().innerHeight||el.getBoundingClientRect().bottom<0)throw Error('原入口不在视口');
  const declaredKey=el.dataset.artistRelease;
  const old=page();
  const diagnosis={};
  if(args.has('diagnose')){
    // Inspect only public navigation signals in this anonymous loopback frame.
    old.addEventListener('click',()=>{
      const saved=view().history.state?.artistReleaseLink;
      diagnosis.recorded=saved?.path===original;
      diagnosis.recordedY=view().history.state?.artistScroll?.y;
    },{once:true});
  }
  el.click();
  await waitUntil(()=>path()!==original&&shown(),'未进入发行详情');
  const destination=local(path());
  const target=pathOf(destination);
  if(!release(source,destination)||(expected[index].link&&target!==expected[index].link))throw Error('详情地址不匹配');
  await waitUntil(()=>page().readyState==='complete'&&shown(),'详情未就绪');
  await pause(90);
  if(path()!==target||targets(source).includes(el))throw Error('未真正切换到发行详情');
  const documentChanged=page()!==old;
  const key=destination.searchParams.get('release')||destination.pathname;
  if(declaredKey&&declaredKey!==key)throw Error('按钮绑定与实际发行不一致');
  const title=()=>root()?.querySelector('main h1,main h2,h1')?.innerText?.trim()?.slice(0,80);
  const heading=title();
  const back=async()=>{
    const detail=page();
    view().history.back();
    await waitUntil(identify,'后退没有回到原列表');
    const changed=page()!==detail;
    const result=await checkReturn(identify,before,original,destination,key,changed);
    if(args.has('await-images')){
      const first=artworkStatus();
      const start=Date.now();
      let last;
      do{
        await pause(100);
        last=artworkStatus();
      }while(Date.now()-start<7000&&(Date.now()-start<3000||last.pending||!last.loaded));
      const late=await checkReturn(identify,before,original,destination,key,changed);
      result.images={first,last,elapsed:Date.now()-start,late};
      result.ok=result.ok&&late.ok&&last.loaded>0&&!last.pending&&!last.failed;
    }
    return result;
  };
  const result=await back();
  if(args.has('repeat')){
    const list=page();
    // Repeating four history changes for every card can exceed the
    // browser's navigation rate limit. Let each traversal finish first.
    await pause(260);
    view().history.forward();
    await waitUntil(()=>path()===target&&page().readyState==='complete'&&shown()&&title()===heading,
      '再次前进没有打开同一发行详情');
    await pause(340);
    if(path()!==target||title()!==heading)throw Error('再次前进的发行详情发生变化');
    const forwardChanged=page()!==list;
    const again=await back();
    result.again={...again,forwardChanged};
    result.ok=result.ok&&again.ok;
    await pause(260);
  }
  return {target,key,heading,documentChanged,before,...result,
    ...(args.has('diagnose')?{diagnosis:{...diagnosis,...result.diagnosis}}:{})};
}

async function checkReturn(identify,before,original,destination,key,returnChanged){
  let prev,stable=0,after;
  const deadline=Date.now()+1250;
  do{
    await pause(32);
    const current=identify();
    if(!current){stable=0;continue;}
    after={scroll:Math.round(view().scrollY),top:Math.round(current.getBoundingClientRect().top),
      body:page().documentElement.clientWidth,focus:root().activeElement===current,active:root().activeElement?.tagName||''};
    stable=JSON.stringify(after)===JSON.stringify(prev)?stable+1:0;
    prev=after;
    if(stable>=3&&after.focus&&Math.abs(after.top-before.top)<=4&&Math.abs(after.scroll-before.scroll)<=4)break;
  }while(Date.now()<deadline);
  const restored=stable>=3&&!!identify()&&Math.abs(after.top-before.top)<=4&&Math.abs(after.scroll-before.scroll)<=4;
  const diagnosis={};
  if(args.has('diagnose')){
    const win=view(),nav=win.navigation,entry=nav?.currentEntry,arrival=nav?.activation;
    const link=win.history.state?.artistReleaseLink;
    Object.assign(diagnosis,{stored:link?.path===original,matching:link?.release===key,
      activation:arrival?.navigationType,source:arrival?.from?.url===destination.href,
      current:arrival?.entry?.key===entry?.key,direction:arrival?.from?.index-entry?.index,
      count:link?.count,index:link?.index,returnChanged,storedY:win.history.state?.artistScroll?.y});
  }
  return {after,restored,ok:!!(after?.focus&&restored),
    ...(args.has('diagnose')?{diagnosis}:{})};
}

button.onclick=async()=>{
  button.disabled=true;
  const run=crypto.randomUUID();
  try{
    const width=Number(args.get('width')||390),part=Number(args.get('part')||0),parts=Number(args.get('parts')||1);
    const start=Number(args.get('from')||0),slug=args.get('slug');
    if(!Number.isInteger(width)||width<280||width>4000||!Number.isInteger(part)||!Number.isInteger(parts)
       ||part<0||part>=parts||!Number.isInteger(start)||start<0)throw Error('请检查宽度、分片与起始位置');
    frame.style.width=width+'px';
    const read=async path=>{
      const response=await fetch(local(path));
      if(!response.ok)throw Error('读取测试清单失败');
      return response.json();
    };
    const {session}=await read('/__qa/progress');
    const groups=await read('/__qa/inventory');
    const mode=args.get('mode')||'directory';
    const plans=releaseReturnPlan(groups,{mode,slug,part,parts,awaitImages:args.has('await-images')});
    if(!plans.length||start>=plans.length)throw Error('没有匹配的页面');
    let count=0,failed=0,empty=0;
    const save=async row=>{
      const response=await fetch(local('/__qa/report'),{method:'POST',headers:{'Content-Type':'application/json','x-qa-session':session},
        body:JSON.stringify([{run,width,part,parts,mode,repeat:args.has('repeat'),awaitImages:args.has('await-images'),...row}])});
      if(!response.ok)throw Error('写入检查回执失败');
    };
    for(const [pageIndex,item]of plans.entries()){
      if(pageIndex<start)continue;
      const {url,source}=item;
      const where=(pageIndex+1)+'/'+plans.length+' · '+item.slug+' · '+item.section;
      output.textContent=where;
      let original,expected;
      try{
        original=await open(source,url);
        expected=targets(source).map(el=>describe(source,el));
      }catch(error){
        await save({...item,pageIndex,kind:'release-page',ok:false,error:error.message});
        failed++;continue;
      }
      await save({...item,pageIndex,kind:'release-page',original,entries:expected.length,ok:true});
      if(!expected.length)empty++;
      let reopen=false;
      for(const [index,control]of expected.entries()){
        output.textContent=where+' · '+(index+1)+'/'+expected.length+' · 已测 '+count+' · 异常 '+failed;
        let result;
        try{
          if(reopen)await open(source,url);
          result=await inspect(source,original,expected,index);
          reopen=false;
        }catch(error){result={ok:false,error:error.message};reopen=true;}
        await save({...item,pageIndex,index,control,kind:'release-return',...result});
        count++;
        if(!result.ok)failed++;
      }
    }
    output.textContent='完成 '+count+' 次返回，异常 '+failed+' 项，另有 '+empty+' 页无本站发行详情入口';
  }catch(error){output.textContent='中断 · '+error.message;}
  finally{button.disabled=false;}
};
