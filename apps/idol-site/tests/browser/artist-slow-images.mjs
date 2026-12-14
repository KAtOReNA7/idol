// Measure the same anonymous page before and after its local artwork arrives.
// The optional release-sources pass only observes the page, including lazy images.
import {localDestination,releaseReturnPlan} from './qa-journeys.mjs';

const frame=globalThis.document?.querySelector('iframe');
const button=globalThis.document?.querySelector('button');
const output=globalThis.document?.querySelector('output');
const args=new URLSearchParams(globalThis.location?.search);
const local=path=>localDestination(path,location.origin);
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const read=async path=>{
  const reply=await fetch(local(path));
  if(!reply.ok)throw Error('不能读取测试配置');
  return reply.json();
};
const round=n=>Math.round(n*100)/100;
const detail=args.has('detail');
const releaseSources=args.get('mode')==='release-sources';

export function releaseSourcePlan(groups,{slugs=[],part=0,parts=1}={}){
  if(!Number.isSafeInteger(part)||!Number.isSafeInteger(parts)||part<0||part>=parts)throw Error('检查分片');
  const selected=slugs.length?groups.filter(g=>slugs.includes(g.slug)):groups;
  return ['directory','filtered'].flatMap(scope=>
    releaseReturnPlan(selected,{mode:scope,part,parts}).map(item=>{
      // Do not accept a detail URL, cross-group redirect or a private query from a stale inventory.
      const path='/artists/'+item.slug;
      const query=item.section==='overview'?'':'?section='+item.section;
      const expected=path+query+(scope==='filtered'?'&format=release':'');
      if(!/^[a-z0-9-]+$/.test(item.slug)||item.source!==path||item.url!==expected)throw Error('发行来源页地址不匹配');
      return {...item,scope};
    }));
}

const sharedNames=new WeakMap();
function localArtwork(img,origin,doc){
  let url;
  try{url=new URL(img.currentSrc||img.src,origin);}catch{return;}
  if(url.origin!==origin||url.username||url.password||!/^\/(artist|design-review)\//.test(url.pathname))return;
  if(/\/udtt(?:\/|$)/i.test(url.pathname))return;
  if(!url.pathname.startsWith('/design-review/sol15/assets/'))return url.pathname;
  // Hide shared SOL15 filenames. Keep identities distinct even when an earlier
  // image disappears or changes source between the two observations.
  if(!sharedNames.has(doc))sharedNames.set(doc,new Map());
  const names=sharedNames.get(doc);
  if(!names.has(url.pathname))names.set(url.pathname,'sol15-shared-'+(names.size+1));
  return names.get(url.pathname);
}

// Coordinates are relative to the document, including content below the fold.
// Report controls by ordinal only. Never collect their text, href or dataset.
export function measureSourceImages(doc,origin){
  const win=doc.defaultView;
  const box=el=>{
    if(!el)return null;
    const r=el.getBoundingClientRect();
    return {tag:el.tagName,x:round(r.left+win.scrollX),top:round(r.top+win.scrollY),w:round(r.width),h:round(r.height)};
  };
  const images=[],count=new Map();
  const roots=[doc];
  for(const host of doc.querySelectorAll('[data-izna-native-host] div,[data-ifeye-native-host] div')){
    if(host.shadowRoot)roots.push(host.shadowRoot);
  }
  let ordinal=0;
  for(const root of roots){
    const nodes=Array.from(root.querySelectorAll('img[src],a[href],button'));
    const controls=new Map();
    for(const node of nodes){
      if(node.tagName==='IMG')continue;
      const b=box(node);
      if(b.w&&b.h&&win.getComputedStyle(node).visibility==='visible')controls.set(node,{...b,index:ordinal});
      ordinal++;
    }
    const following=new Map();
    let next;
    for(let i=nodes.length-1;i>=0;i--){
      const node=nodes[i];
      if(controls.has(node))next=controls.get(node);
      if(node.tagName==='IMG')following.set(node,next);
    }
    let previous;
    for(const img of nodes){
      if(controls.has(img))previous=controls.get(img);
      if(img.tagName!=='IMG')continue;
      const file=localArtwork(img,origin,doc);
      if(!file)continue;
      const order=count.get(file)||0;
      count.set(file,order+1);
      const rect=box(img),style=win.getComputedStyle(img);
      const hidden=!img.getClientRects().length||style.visibility!=='visible'||style.opacity==='0';
      const owner=controls.get(img.closest('a[href],button'));
      images.push({file,order,...rect,hidden,lazy:img.loading==='lazy',pending:!img.complete,
        loaded:img.complete&&img.naturalWidth>0,parent:box(img.parentElement),
        link:owner||previous||null,next:following.get(img)||null});
    }
  }
  const html=doc.documentElement;
  return {images,body:html.clientWidth,overflow:html.scrollWidth-html.clientWidth,height:html.scrollHeight};
}

export function compareSourceImages(before,after){
  const key=x=>x.file+'#'+x.order;
  const latest=new Map(after.images.map(x=>[key(x),x]));
  const pairs=[],unpaired=[],unmeasured=[];
  const coordinates=x=>[x.w,x.h,x.top];
  const around=x=>({parent:x.parent,link:x.link,next:x.next});
  function missing(x,reason){
    unmeasured.push({file:x.file,order:x.order,reason,lazy:x.lazy,pending:x.pending,hidden:x.hidden,
      rect:coordinates(x),...around(x)});
  }
  for(const a of before.images){
    const b=latest.get(key(a));
    latest.delete(key(a));
    if(a.pending&&(!b?.loaded||a.hidden||b.hidden||!b.w||!b.h))unpaired.push(a.file);
    if(!b){missing(a,'removed');continue;}
    if(b.hidden||a.hidden){missing(b,b.hidden?'hidden':'hidden-before');continue;}
    if(b.pending){missing(b,b.lazy?'lazy-pending':'pending');continue;}
    if(!b.loaded){missing(b,'failed');continue;}
    if(!b.w||!b.h){missing(b,'zero-size');continue;}
    if(!a.pending){missing(b,a.loaded?'already-loaded':'retry');continue;}
    pairs.push({file:a.file,order:a.order,was:coordinates(a),now:coordinates(b),
      before:around(a),after:around(b)});
  }
  for(const x of latest.values())missing(x,'added');
  const shifted=(p,kind)=>{
    const a=p.before[kind],b=p.after[kind];
    return a&&b&&a.index===b.index&&a.tag===b.tag&&Math.abs(a.top-b.top)>1;
  };
  return {body:after.body,overflow:[before.overflow,after.overflow],height:[before.height,after.height],
    pairs,unpaired,unmeasured,
    changed:pairs.filter(x=>x.was.slice(0,2).some((v,i)=>Math.abs(v-x.now[i])>1)).length,
    parentChanged:pairs.filter(p=>p.before.parent&&p.after.parent&&Math.abs(p.before.parent.h-p.after.parent.h)>1).length,
    linkMoved:pairs.filter(p=>shifted(p,'link')||shifted(p,'next')).length};
}

function geometry(img){
  const win=img.ownerDocument.defaultView;
  const box=img.getBoundingClientRect();
  const next=[];
  let bg,element=img;
  for(let level=0;element&&level<8;level++,element=element.parentElement){
    const color=win.getComputedStyle(element).backgroundColor;
    if(!bg&&color.startsWith('rgb('))bg=color;
    const el=element.nextElementSibling;
    if(!el)continue;
    const r=el.getBoundingClientRect();
    if(r.height&&r.width)next.push([level,el.tagName+'.'+String(el.className).slice(0,48),round(r.top)]);
  }
  return {x:round(box.left),bg,angle:win.getComputedStyle(img).transform,
    width:img.offsetWidth,height:img.offsetHeight,next};
}

function inspect(){
  const doc=frame.contentDocument;
  const native=Array.from(doc.querySelectorAll('[data-izna-native-host] div,[data-ifeye-native-host] div')).find(el=>el.shadowRoot)?.shadowRoot;
  const root=native||doc;
  if(releaseSources&&!native&&doc.querySelector('[data-izna-native-host],[data-ifeye-native-host]'))return;
  const text=releaseSources&&native?native.querySelector('main')?.innerText||native.textContent:doc.body.innerText;
  if(!root.querySelector('main, h1, h2')||/正在打开|正在读取手帐关联|正在加载音乐资料/.test(text.slice(0,140)))return;
  if(releaseSources)return measureSourceImages(doc,location.origin);
  const images=[],count=new Map();
  for(const img of root.querySelectorAll('img[src]')){
    const src=new URL(img.currentSrc||img.src);
    if(src.origin!==location.origin||!src.pathname.startsWith('/artist/'))continue;
    const order=count.get(src.pathname)||0;
    count.set(src.pathname,order+1);
    const rect=img.getBoundingClientRect();
    if((!detail&&rect.top>1640)||rect.bottom<0||(!rect.width&&!rect.height&&!img.parentElement?.getClientRects().length))continue;
    images.push({file:src.pathname,order,top:round(rect.top),w:round(rect.width),h:round(rect.height),
      loaded:img.complete&&img.naturalWidth>0,pending:!img.complete,...(detail&&{geometry:geometry(img)})});
  }
  return {images,body:doc.documentElement.clientWidth,overflow:doc.documentElement.scrollWidth-doc.documentElement.clientWidth};
}

async function sample(group,width){
  const target=local(releaseSources?group.url:group.path);
  if(!target.pathname.startsWith('/artists/'))throw Error('页面不是团页');
  frame.style.width=width+'px';
  frame.src=target.href;
  const deadline=Date.now()+12000;
  let before,after,start,sourceDocument;
  do{
    await pause(releaseSources&&before?160:40);
    const href=frame.contentWindow.location.href;
    const normalized=releaseSources&&group.url==='/artists/ifeye?section=works'&&href===target.href+'&format=mv';
    const atSource=href===target.href||normalized;
    if(releaseSources&&sourceDocument&&(!atSource||frame.contentDocument!==sourceDocument))throw Error('测量中页面已更换');
    if(!atSource||!frame.contentDocument?.body)continue;
    const value=inspect();
    if(!value)continue;
    sourceDocument=frame.contentDocument;
    start??=Date.now();
    const ms=Date.now()-start;
    if(!before&&ms>=(detail?430:160)&&frame.contentDocument.fonts.status==='loaded')before=value;
    if(!before&&ms>650)before=value;
    after=value;
    if(before&&ms>=2850&&!value.images.some(x=>x.pending&&
      (releaseSources?!x.hidden&&(!x.lazy||x.top<820):x.top<820)))break;
    if(ms>=5900)break;
  }while(Date.now()<deadline);
  if(!before||!after||(releaseSources&&before===after))throw Error('没有取得同一团页的两次读数');
  if(releaseSources)return compareSourceImages(before,after);
  const pairs=[],unpaired=[];
  for(const a of before.images.filter(x=>x.pending&&x.top<=1640)){
    const b=after.images.find(x=>x.file===a.file&&x.order===a.order&&x.loaded);
    if(!b){unpaired.push(a.file);continue;}
    pairs.push({file:a.file,order:a.order,was:[a.w,a.h,a.top],now:[b.w,b.h,b.top],
      ...(detail&&{before:a.geometry,after:b.geometry})});
  }
  return {body:after.body,overflow:[before.overflow,after.overflow],pairs,unpaired,
    changed:pairs.filter(x=>x.was.slice(0,2).some((v,i)=>Math.abs(v-x.now[i])>1)).length};
}

if(button)button.onclick=async()=>{
  button.disabled=true;
  try{
    const width=Number(args.get('width')||390),part=Number(args.get('part')||0),parts=Number(args.get('parts')||1);
    if(![320,390,1440].includes(width)||!Number.isInteger(part)||!Number.isInteger(parts)||part<0||part>=parts)throw Error('检查宽度和分片');
    const {session}=await read('/__qa/progress');
    const inventory=await read('/__qa/inventory');
    const slugs=args.getAll('slug');
    const groups=releaseSources?releaseSourcePlan(inventory,{slugs,part,parts}):
      inventory.filter(x=>x.slug!=='udtt'&&(!slugs.length||slugs.includes(x.slug))).filter((_,i)=>i%parts===part);
    if(!groups.length)throw Error('没有对应团页');
    let changed=0,failed=0,unmeasured=0;
    for(const [i,group]of groups.entries()){
      const row={kind:'artist:slow-images',detail,width,part,parts,slug:group.slug,ok:false};
      if(releaseSources)Object.assign(row,group,{mode:'release-sources',pageIndex:i});
      output.textContent=(i+1)+' / '+groups.length+' · '+(releaseSources?group.url:group.slug);
      try{
        Object.assign(row,await sample(group,width));
        row.ok=true;
        changed+=row.changed;
        unmeasured+=row.unmeasured?.length||0;
      }catch(e){row.error=e.message;failed++;}
      const response=await fetch(local('/__qa/report'),{method:'POST',headers:{'Content-Type':'application/json','x-qa-session':session},body:JSON.stringify([row])});
      if(!response.ok)throw Error('未能写入本机回执');
    }
    output.textContent='完成 '+groups.length+' 页，尺寸变化 '+changed+' 处，缺页 '+failed+
      (releaseSources?'，未配对 '+unmeasured+' 张':'');
  }catch(e){output.textContent='中断 · '+e.message;}
  finally{button.disabled=false;}
};
