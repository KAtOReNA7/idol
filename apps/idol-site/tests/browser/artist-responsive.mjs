// Only used by the anonymous loopback journey server. Check the CSS width the
// child actually got. Integer pixels on the outer display can produce a
// fractional CSS viewport in the child, or round a requested sample away.
import {journeyPlan,localDestination} from './qa-journeys.mjs';

const frame=document.querySelector('iframe');
const output=document.querySelector('output');
const button=document.querySelector('button');
const args=new URLSearchParams(location.search);
const survey=args.get('mode')==='survey';
const run=crypto.randomUUID();
const sizes=[320,390,600,700,768,820,912,1024,1051,1152,1201,1280,1440];
const edges={
  unis:[389,699,1799],meovv:[800],badvillain:[700],genblue:[760],babymonster:[720],
  xg:[700,760],aespa:[700],kissoflife:[700],kep1er:[760],newjeans:[767],
  vvup:[760],adya:[760],kiiikiii:[760,1020],
};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const local=path=>localDestination(path,location.origin);
const get=async path=>{
  const reply=await fetch(local(path));
  if(!reply.ok)throw Error('不能读取测试配置');
  return reply.json();
};

function casesFor(group){
  const {slug,path,members,routes}=group;
  const sections=routes.filter(r=>r.kind==='section'&&['members','works','updates'].includes(r.section));
  const pages=[{page:'home',url:path},...sections.map(r=>({page:r.section,url:r.url}))];
  if(['unis','meovv','genblue','badvillain','kep1er'].includes(slug)){
    for(const id of members)pages.push({page:'member',url:path+'?section=members&member='+encodeURIComponent(id)});
  }
  if(['unis','genblue','badvillain','newjeans'].includes(slug)){
    for(const r of routes.filter(r=>r.kind==='release'))pages.push({page:'release',url:r.url});
  }
  return pages;
}

async function visit(url){
  const target=local(url);
  if(!target.pathname.startsWith('/artists/'))throw Error('不是团页');
  const loaded=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('页面未打开')),12000);
    frame.onload=()=>{clearTimeout(timer);resolve();};
  });
  frame.src=target.href;
  await loaded;
  const until=Date.now()+7500;
  const doc=frame.contentDocument;
  function ready(){
    const host=doc.querySelector('[data-izna-native-host],[data-ifeye-native-host]');
    const native=host&&Array.from(host.querySelectorAll('div')).find(el=>el.shadowRoot)?.shadowRoot;
    const text=native?.querySelector('main')?.innerText||doc.body?.innerText||'';
    return text.trim().length>=4&&(!host||native)&&!/正在打开|正在读取手帐关联|正在加载音乐资料/.test(text.slice(0,210))&&
      !!(native||doc).querySelector('h1,h2,[role="heading"],main button,main a');
  }
  while(!ready()){
    if(Date.now()>until)throw Error('团页仍未就绪');
    await sleep(40);
  }
  await Promise.race([doc.fonts.ready,sleep(2000)]);
  await sleep(60);
  const actual=frame.contentWindow.location.href;
  // ifeye normalizes the works tab to its explicit MV filter on first load.
  if(actual!==target.href&&!(url==='/artists/ifeye?section=works'&&actual===target.href+'&format=mv')){
    throw Error('入口已跳转');
  }
}

async function setWidth(edge,slot){
  const win=frame.contentWindow;
  const inside=()=>win.matchMedia('('+edge+'px < width < '+(edge+1)+'px)').matches;
  const tries=slot==='between'?[0.5,0.33,0.67,0.15,0.85]:[slot==='sample'?0:slot==='below'?-1:2];
  for(const step of tries){
    frame.style.width=(edge+step)+'px';
    await sleep(22);
    if(slot!=='between'||inside())break;
  }
  const valid=slot==='sample'?Math.abs(win.innerWidth-edge)<=1:slot==='between'?inside():
    win.matchMedia(slot==='below'?'(width <= '+edge+'px)':'(width >= '+(edge+1)+'px)').matches;
  let lo=edge-3,hi=edge+4;
  for(let n=0;n<12;n++){
    const mid=(lo+hi)/2;
    if(win.matchMedia('(min-width:'+mid+'px)').matches)lo=mid;else hi=mid;
  }
  return {slot,edge,valid,width:Math.round(lo*100)/100};
}

function measure(slug,page){
  const doc=frame.contentDocument,win=doc.defaultView;
  const native=Array.from(doc.querySelectorAll('[data-izna-native-host] div,[data-ifeye-native-host] div')).find(el=>el.shadowRoot)?.shadowRoot;
  const all=selector=>Array.from((native||doc).querySelectorAll(selector));
  const rect=el=>el.getBoundingClientRect();
  const visible=el=>rect(el).width>1&&rect(el).height>1&&win.getComputedStyle(el).visibility==='visible';
  const body=doc.documentElement.clientWidth,overflow=doc.documentElement.scrollWidth-body;
  const failures=[],checks={};
  if(overflow>1)failures.push('页面横向溢出');
  function readable(selector){
    const nodes=all(selector);
    const widths=nodes.map(el=>Math.round(rect(el).width));
    checks[selector]=widths;
    if(!nodes.length||widths.some(n=>n<64))failures.push(selector);
  }
  const narrow=all('main a[href],main button,main h1,main h2').filter(el=>{
    const r=rect(el);
    return !el.closest('[hidden],[aria-hidden="true"],[inert]')&&el.innerText?.trim()&&
      r.width<2&&r.height>=20&&win.getComputedStyle(el).visibility==='visible';
  });
  if(narrow.length){
    checks.zeroWidth=narrow.slice(0,5).map(n=>[n.tagName,n.className]);
    failures.push('零宽度');
  }
  if(slug==='unis'){
    const variants=all('.uf-native-label').map(el=>Array.from(el.querySelectorAll('.uf-native-variant')).filter(visible).length);
    checks.glyphs=variants;
    if(!variants.length||variants.some(n=>n!==1))failures.push('字标或标题');
    if(page==='member')readable('.uf-person-copy');
    if(page==='release')readable('.uf-release-detail > div');
    if(page==='home')readable('.uf-featured-release > div');
  }
  if(slug==='meovv'&&page==='member'){
    const back=all('.mf-profile-return,.mf-person-return,.mf-person-breadcrumb,.mf-member>.mf-back');
    checks.back=back.filter(visible).map(n=>n.className);
    if(!checks.back.length)failures.push('返回成员库');
  }
  if(slug==='badvillain'){
    if(page==='member')readable('.member-info');
    if(page==='release')readable('.release-info');
  }
  if(slug==='genblue'){
    if(page==='home')readable('.gb-hero-type');
    if(page==='member')readable('.gb-member-bio');
    for(const box of all('.gb-hero-type,.gb-member-bio,.gb-release-detail>div')){
      if(box.scrollWidth-box.clientWidth>1)failures.push('栏内溢出');
    }
    if(page==='release')readable('.gb-release-detail > :last-child');
  }
  if(slug==='babymonster'&&page==='home')readable('.as-intro-grid .as-row-main>span:last-child');
  const grids=['.bm-directory-roster','.nx-directory-grid','.kf-work-grid','.xg-roster-grid','.nj-roster','.at-event','.kf-person','.cast-grid'];
  for(const selector of grids){
    const grid=all(selector).find(visible);
    if(grid)checks[selector]=win.getComputedStyle(grid).gridTemplateColumns;
  }
  return {body,overflow,checks,failures};
}

button.onclick=async()=>{
  button.disabled=true;
  try{
    const {session}=await get('/__qa/progress');
    const inventory=await get('/__qa/inventory');
    const slugFilter=args.get('slug');
    const plans=survey
      ?journeyPlan(inventory,{mode:'all',part:0,parts:1,slug:slugFilter,exclude:'udtt'}).groups.flatMap(({group,routes})=>routes
        .filter(r=>['section','release','artist-member'].includes(r.kind))
        .map(r=>({url:r.url,slug:group.slug,page:r.kind==='section'?(r.section==='overview'?'home':r.section):r.kind==='artist-member'?'member':r.kind})))
      :inventory.filter(g=>edges[g.slug]&&(!slugFilter||g.slug===slugFilter)).flatMap(group=>casesFor(group).map(test=>({...test,slug:group.slug})));
    if(!plans.length)throw Error('没有适用的页面');
    const offset=Number(args.get('from')||0);
    if(!Number.isInteger(offset)||offset<0||offset>=plans.length)throw Error('续测位置无效');
    let count=0,failed=0,missed=0;
    for(const [i,{url,page,slug}] of plans.entries()){
      if(i<offset)continue;
      output.textContent=(i+1)+' / '+plans.length+' · '+slug+' · '+page;
      const rows=[];
      let issue='';
      try{await visit(url);}catch(error){issue=error.message;}
      for(const edge of survey?sizes:edges[slug])for(const slot of survey?['sample']:['below','between','above']){
        const sample=issue?{edge,slot,valid:false}:await setWidth(edge,slot);
        const state=sample.valid?measure(slug,page):{failures:[issue||'未取得目标宽度']};
        const ok=!state.failures.length;
        if(!sample.valid)missed++;
        else if(!ok)failed++;
        rows.push({kind:survey?'artist:survey':'artist:width',index:i,run,slug,page,url,...sample,...state,ok});
      }
      const result=await fetch(local('/__qa/report'),{method:'POST',headers:{'Content-Type':'application/json','x-qa-session':session},body:JSON.stringify(rows)});
      if(!result.ok)throw Error('保存检查结果失败');
      count+=rows.length;
    }
    output.textContent='完成 '+count+' 项，异常 '+failed+' 项，未测得 '+missed+' 项';
  }catch(error){output.textContent='中断 · '+error.message;}
  finally{button.disabled=false;}
};
