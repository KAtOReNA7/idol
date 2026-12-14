// Imported by the Codex browser session. Only the list pager and group expansion
// can be clicked. The DOM probes are read-only, including for lazy-loaded covers.
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {localOrigin,verify,waitFor,withTab} from './codex-controls.mjs';

const excluded='rec28ldfRTrLku';
const pageSize=24;
const json=async path=>JSON.parse((await readFile(path,'utf8')).replace(/^\uFEFF/,''));
const round=x=>Math.round(x*1000)/1000;
const unique=list=>[...new Set(list)];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const tally=list=>Object.fromEntries(unique(list).map(value=>[value,list.filter(v=>v===value).length]));
const staticOnly=r=>r.work===excluded||r.video==='Gz_yRl6703c'||/BILLIONAIRE/i.test(r.song);

export async function inventory(){
  const data=name=>json(new URL('../../data/'+name+'.json',import.meta.url));
  const [source,extra,registry,covers]=await Promise.all([
    data('stages/inventory'),data('reviewed-editorial-work-imports'),data('artist-timeline-registry'),data('runtime/mv-public-covers'),
  ]);
  const groups=registry.map(r=>({id:r.groupId,slug:r.slug,ids:[]}));
  const index=new Map();
  function add(record){
    const group=groups.find(g=>g.id===record.groupId);
    verify(group&&record.src&&record.video&&record.group&&record.song&&/^rec[A-Za-z0-9]+$/.test(record.work)&&
      !index.has(record.work),'重复或缺少已核对资料的作品 '+record.work);
    group.ids.push(record.work);
    index.set(record.work,{...record,slug:group.slug});
  }
  for(const {recordId:work,groupIds,groups:names,song,name,mv} of source.works){
    // Same approved source correction as reviewed-mv-url.ts. The remaining
    // empty inventory records are placeholders, with no public work card.
    const video=mv.videoId||(!mv.url&&work==='rec28ldfRTrEng'&&song==='HURRICANE'&&groupIds[0]==='rec28ldfRTiD0h'?'00tUzCOPI6g':null);
    if(!video)continue;
    const src=covers.find(c=>c.workId===work&&c.videoId===video)?.src;
    verify(groupIds.length===1,'作品有多个团体 '+work);
    add({work,video,src,groupId:groupIds[0],group:names[0],song:song||name});
  }
  for(const {workId:work,videoId:video,poster:src,groupId,group,song} of extra)add({work,video,src,groupId,group,song});
  verify(index.size===607&&groups.length===51&&groups.every(g=>g.ids.length)&&unique(groups.map(g=>g.slug)).length===groups.length&&
    index.get(excluded)?.video==='Gz_yRl6703c'&&[...index.values()].filter(staticOnly).length===1,'公开目录版本已变更');
  return {index,groups};
}
// Every geometry read is bound to the actual work ID. A wrapped library card
// also has a second identifier; both must agree even when the title repeats.
export function pageState(scope){
  const library=scope==='library';
  const entries=[...document.querySelectorAll(library?'[data-lb-results-grid] [data-lb-work-id]':'#group-works .work-grid .work-card')];
  const cards=entries.map(item=>{
    const card=library?item.querySelector('.work-card'):item;
    const anchor=card?.getAttribute('data-browse-anchor')||'';
    const id=library?item.getAttribute('data-lb-work-id'):anchor.replace(/^work-/,'');
    const img=card?.querySelector('.work-art img');
    return {id,ok:!!card&&anchor==='work-'+id,loaded:!!(img?.naturalWidth&&img.naturalHeight),
      staticOnly:/BILLIONAIRE/i.test(card?.querySelector('h3')?.textContent||'')};
  });
  const pager=document.querySelector('.lb-results-paging');
  const summary=document.querySelector('.lb-results-summary')?.textContent||'';
  const label=pager?.querySelector('[aria-current=page]')?.textContent||'';
  const nums=label.match(/\d+/g)||[];
  const button=pager?.querySelector('button:nth-of-type(2)');
  const more=document.querySelector('#group-works > .more button');
  return {width:innerWidth,height:innerHeight,clientWidth:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,
    headingFocus:document.activeElement?.classList?.contains('lb-results-heading')||false,
    summary,page:Number(nums[0]||0),pages:Number(nums[1]||0),size:Number(pager?.querySelector('select')?.value||0),
    busy:document.querySelector('.lb-results')?.getAttribute('aria-busy')==='true',
    next:button?.textContent?.trim()==='下一页'&&!button.disabled,more:more?.textContent?.trim()==='继续浏览'&&!more.disabled,
    media:document.querySelectorAll('iframe,video,audio,.video-stage,#work-video-panel').length,
    editable:document.querySelectorAll('textarea,.editor,.work-aside form,[data-native-score-trigger]').length,
    cards,loaded:cards.filter(x=>x.loaded).length};
}
// Keep the browser-side reads small. No Range, elementFromPoint, canvas,
// document mutations, stored state, network calls or injected script tags.
export function readCards({scope,offset,size}){
  const selector=scope==='library'?'[data-lb-results-grid] [data-lb-work-id] .work-card':'#group-works .work-grid .work-card';
  const n=v=>Math.round(v*1000)/1000;
  const client=document.documentElement.clientWidth;
  const list=[...document.querySelectorAll(selector)].slice(offset,offset+size);
  return list.map((card,i)=>{
    const anchor=card.getAttribute('data-browse-anchor')||'';
    const id=anchor.replace(/^work-/,'');
    const outer=card.closest('[data-lb-work-id]');
    const bounds=card.getBoundingClientRect();
    const local=node=>{
      if(!node)return null;
      const r=node.getBoundingClientRect();
      return [n(r.left-bounds.left),n(r.top-bounds.top),n(r.width),n(r.height)];
    };
    const text=node=>node?.textContent?.replace(/\s+/g,' ').trim()||'';
    const art=card.querySelector('.work-art'),img=art?.querySelector('img');
    const imageStyle=img?getComputedStyle(img):null;
    const badge=card.querySelector('.video-badge');
    const icon=badge?.querySelector('svg')||card.querySelector('.play-circle');
    const selected=[];
    function record(key,node){
      if(!node||selected.some(r=>r.node===node))return;
      selected.push({key,node});
    }
    // Measure the text next to the play icon, not the surrounding flex row.
    record('badge',card.querySelector('.video-badge > span')||badge);
    record('song',card.querySelector('h3'));
    record('group',card.querySelector('.work-card-copy small'));
    record('score',card.querySelector('.rating-number'));
    record('date',card.querySelector('.work-meta > :first-child'));
    record('watch',card.querySelector('.work-meta > :nth-child(2)'));
    record('stage',card.querySelector('.stage-card-status strong'));
    for(const child of card.querySelectorAll('*')){
      if(child.closest('svg,script,style')||!text(child)||child.children.length)continue;
      if(!selected.some(e=>e.node===child||e.node.contains(child)))record('other-'+selected.length,child);
    }
    const fields=selected.map(({key,node})=>{
      const r=node.getBoundingClientRect(),css=getComputedStyle(node);
      const clippedBy=[],hiddenBy=[];
      const dx=node.clientWidth?node.scrollWidth-node.clientWidth:0;
      const dy=node.clientHeight?node.scrollHeight-node.clientHeight:0;
      const cutX=dx>1&&css.overflowX!=='visible',cutY=dy>1&&css.overflowY!=='visible';
      for(let current=node;current;current=current.parentElement){
        const s=getComputedStyle(current),container=current.getBoundingClientRect();
        const name=current.className||current.tagName;
        if(s.display==='none'||s.visibility==='hidden'||s.visibility==='collapse'||Number(s.opacity)===0||current.hidden)hiddenBy.push(name);
        if(node!==current&&((s.overflowX!=='visible'&&(r.left<container.left-1||r.right>container.right+1))||
          (s.overflowY!=='visible'&&(r.top<container.top-1||r.bottom>container.bottom+1))))clippedBy.push(name);
        if(current===card)break;
      }
      const offCard=r.left<bounds.left-1||r.right>bounds.right+1||r.top<bounds.top-1||r.bottom>bounds.bottom+1;
      const px=v=>Number((v||'').replace(/px$/,''));
      const line=px(css.lineHeight);
      return {key,text:text(node),rect:local(node),visible:r.width>0&&r.height>0&&!hiddenBy.length,hiddenBy,clippedBy,offCard,
        offPage:r.left< -1||r.right>client+1,client:[node.clientWidth,node.clientHeight],scroll:[node.scrollWidth,node.scrollHeight],
        cutX,cutY,overflowX:dx>1,overflowY:dy>1,clip:[css.overflowX,css.overflowY],ellipsis:css.textOverflow==='ellipsis',
        clamp:css.webkitLineClamp||null,wrap:css.whiteSpace,font:css.fontSize,lineHeight:css.lineHeight,lines:line?Math.max(1,Math.round((r.height-px(css.paddingTop)-px(css.paddingBottom))/line)):null,
        fg:css.color,bg:css.backgroundColor,pointer:css.pointerEvents};
    });
    const style=getComputedStyle(card);
    const disabled=!!card.disabled||!!card.closest('[inert],[aria-disabled=true],[aria-hidden=true],[hidden]');
    const shown=bounds.width>0&&bounds.height>0&&style.display!=='none'&&style.visibility==='visible'&&Number(style.opacity)>0;
    const tag=card.tagName;
    return {work:id,wrapper:outer?.getAttribute('data-lb-work-id')||null,index:offset+i,anchor,
      bounds:[n(bounds.left),n(bounds.top+scrollY),n(bounds.width),n(bounds.height)],shown,keyboard:shown&&!disabled&&card.tabIndex>=0,
      tabIndex:card.tabIndex,tag,disabled,accessible:card.getAttribute('aria-label')||text(card),imageAlt:img?.getAttribute('alt')||'',
      art:local(art),icon:local(icon),iconInBadge:!!icon&&!!badge?.contains(icon),iconPaint:icon?getComputedStyle(icon).opacity:null,
      image:{box:local(img),src:img?.getAttribute('data-src')||img?.getAttribute('src')||'',w:img?.naturalWidth||0,h:img?.naturalHeight||0,
        fit:imageStyle?.objectFit||'',position:imageStyle?.objectPosition||'',inset:imageStyle?.objectViewBox||'none',
        state:img?(img.naturalWidth&&img.naturalHeight?'loaded':img.complete?'failed':'pending'):'absent'},
      fields};
  });
}

// Codex's browser REPL only imports ESM JavaScript. Keep the projection
// local and test it against the project's CommonJS geometry implementation.
function intersection(a,b){
  if(!a||!b)return [0,0,0,0];
  const x=Math.max(a[0],b[0]),y=Math.max(a[1],b[1]);
  return [x,y,Math.max(0,Math.min(a[0]+a[2],b[0]+b[2])-x),Math.max(0,Math.min(a[1]+a[3],b[1]+b[3])-y)];
}
const area=r=>r?r[2]*r[3]:0;
const overlap=(a,b)=>round(area(intersection(a,b)));
function axis(s,length){
  if(s==='center')return length/2;
  if(s==='right'||s==='bottom')return length;
  if(s==='left'||s==='top')return 0;
  if(!/^-?(?:\d+\.?\d*|\.\d+)(?:px|%)?$/.test(s))throw Error('未知封面定位 '+s);
  return Number(s.replace(/(?:px|%)$/,''))*(s.endsWith('%')?length/100:1);
}
function bitmap(card){
  const {box,w,h,fit,inset='none',position='50% 50%'}=card.image;
  if(!box||!w||!h||!card.art)return null;
  let width=w,height=h;
  if(inset!=='none'){
    const values=inset.match(/^inset\(([^)]+)\)$/)?.[1].trim().split(/\s+/);
    if(!values||values.length>4)return null;
    const [top,right=top,bottom=top,left=right]=values;
    width-=axis(left,w)+axis(right,w);height-=axis(top,h)+axis(bottom,h);
  }
  if(!(width>0&&height>0))return null;
  const sx=box[2]/width,sy=box[3]/height;
  const scale={contain:Math.min(sx,sy),cover:Math.max(sx,sy),none:1,'scale-down':Math.min(1,sx,sy)}[fit];
  if(fit!=='fill'&&!Number.isFinite(scale))return null;
  const rw=fit==='fill'?box[2]:width*scale,rh=fit==='fill'?box[3]:height*scale;
  const [x='50%',y='50%',unsupported]=position.trim().split(/\s+/);
  if(unsupported)return null;
  const dx=axis(x,box[2]-rw),dy=axis(y,box[3]-rh);
  return intersection(intersection([box[0]+dx,box[1]+dy,rw,rh],box),card.art).map(round);
}
export function classify(card,{page,width,clientWidth,scope},expected,focus){
  const fields=card.fields;
  const imageRect=bitmap(card),imageArea=area(imageRect);
  const text=k=>fields.find(v=>v.key===k)?.text||'';
  const problems=[];
  if(!card.shown)problems.push('hidden-card');
  if(!card.keyboard)problems.push('keyboard-entry');
  if(focus===false)problems.push('focus-failed');
  if(card.bounds[0]<-1||card.bounds[0]+card.bounds[2]>clientWidth+1)problems.push('card-overflow');
  if(card.image.state!=='loaded')problems.push('image-'+card.image.state);
  else if(!imageArea)problems.push('image-unmeasured');
  if(card.image.src&&card.image.src!==expected.src)problems.push('wrong-cover');
  if(text('song')!==expected.song||text('group')!==expected.group)problems.push('wrong-work');
  if(!card.iconInBadge||!area(card.icon)||!(Number(card.iconPaint)>0))problems.push('play-icon-missing-in-badge');
  if(overlap(card.icon,card.art)>=1)problems.push('icon-over-art');
  const required=['badge','song','group','score','watch','stage'];
  for(const k of required)if(!text(k))problems.push(k+'-missing');
  for(const field of fields){
    const {key,rect,visible}=field;
    field.truncated=!!field.text&&(field.cutX||field.cutY||field.clippedBy.length>0);
    field.overArt=visible?overlap(rect,card.art):0;
    field.overImage=imageArea&&visible?overlap(rect,imageRect):imageArea?0:null;
    field.imagePct=imageArea?round(100*field.overImage/imageArea):null;
    field.blockers=[];
    if(visible&&field.text){
      const iconHit=intersection(rect,card.icon);
      if(Number(card.iconPaint)>0&&iconHit[2]>1&&iconHit[3]>1)field.blockers.push('play-icon');
      for(const other of fields){
        if(other===field||!other.visible||!other.text)continue;
        const common=intersection(rect,other.rect);
        if(common[2]>1&&common[3]>1)field.blockers.push(other.key);
      }
    }
    if(field.text&&!visible)problems.push(key+'-hidden');
    if(field.truncated)problems.push(key+'-truncated');
    if(field.text&&(field.offCard||field.offPage))problems.push(key+'-overflow');
    if(field.blockers.length)problems.push(key+'-collision');
    if(field.overImage>=1)problems.push(key+'-over-image');
    else if(field.overArt>=1)problems.push(key+'-over-art');
  }
  return {...card,page,width,clientWidth,scope,focus,slug:expected.slug,video:expected.video,
    group:text('group'),song:text('song'),badge:text('badge'),date:text('date'),score:text('score'),watch:text('watch'),stage:text('stage'),
    image:{...card.image,visible:imageRect,area:round(imageArea),iconOverlap:card.icon&&imageArea?overlap(card.icon,imageRect):null},
    issues:unique(problems)};
}
export function summarize(rows){
  const detail=rows.flatMap(r=>r.fields);
  const count=(items,fn)=>items.filter(fn).length;
  const keys=unique(detail.map(r=>r.key));
  const byField=Object.fromEntries(keys.map(key=>{
    const sample=detail.filter(r=>r.key===key);
    return [key,{n:sample.length,visible:count(sample,r=>r.visible),blank:count(sample,r=>!r.text),
      hidden:count(sample,r=>r.text&&!r.visible),truncated:count(sample,r=>r.truncated),ellipsis:count(sample,r=>r.truncated&&r.ellipsis),
      clippedByParent:count(sample,r=>r.clippedBy.length),collision:count(sample,r=>r.blockers.length),overImage:count(sample,r=>r.overImage>=1),
      overArt:count(sample,r=>r.overArt>=1),overflow:count(sample,r=>r.offPage||r.offCard),sizes:tally(sample.map(r=>r.font))}];
  }));
  return {cards:rows.length,uniqueWorkIds:unique(rows.map(r=>r.work)).length,clientWidths:tally(rows.map(r=>r.clientWidth)),
    imageStates:tally(rows.map(r=>r.image.state)),imageMeasured:count(rows,r=>r.image.area>0),
    keyboard:count(rows,r=>r.keyboard),focusChecked:count(rows,r=>typeof r.focus==='boolean'),focusPassed:count(rows,r=>r.focus===true),
    staticOnly:count(rows,r=>r.work===excluded),withIssues:count(rows,r=>r.issues.length>0),issues:tally(rows.flatMap(r=>r.issues)),byField};
}
export function compare(before,after){
  function index(report){
    verify(report.rows?.length,'没有可配对的作品');
    const map=new Map();
    for(const row of report.rows){
      const key=[row.scope,row.width,row.work].join('/');
      verify(!map.has(key),'重复作品 '+key);
      map.set(key,row);
    }
    return map;
  }
  const a=index(before),b=index(after),changes=[],paired=[];
  for(const key of unique([...a.keys(),...b.keys()])){
    const old=a.get(key),next=b.get(key);
    if(!old||!next){changes.push({key,reason:'missing-id'});continue;}
    if(!old.image.area||!next.image.area){changes.push({key,reason:'unmeasured'});continue;}
    if(old.video!==next.video||old.clientWidth!==next.clientWidth||old.slug!==next.slug||
      old.image.src!==next.image.src||old.image.w!==next.image.w||old.image.h!==next.image.h){
      changes.push({key,reason:'different-source-or-viewport'});continue;
    }
    const changedText=['song','group','date','badge','watch','stage','score'].filter(k=>old[k]!==next[k]);
    if(changedText.length||old.page!==next.page)changes.push({key,changedText,pageChanged:old.page!==next.page});
    paired.push([old,next]);
  }
  return {pairs:paired.length,changes,before:summarize(paired.map(r=>r[0])),after:summarize(paired.map(r=>r[1])),
    lostKeyboard:paired.filter(([x,y])=>x.keyboard&&!y.keyboard).map(([,y])=>y.work),
    newIssues:paired.flatMap(([x,y])=>y.issues.filter(i=>!x.issues.includes(i)).map(issue=>({work:y.work,issue})))};
}
export async function compareFiles(before,after){return compare(await json(before),await json(after));}

async function session(tab,base){
  await tab.goto(base+'/__qa/progress');
  const value=await tab.playwright.evaluate(()=>{
    try{return JSON.parse(document.querySelector('pre')?.textContent||document.body.innerText).session;}catch{return null;}
  });
  verify(await tab.url()===base+'/__qa/progress'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value),
    '请先启动本机匿名 journey-server 服务');
  return value;
}

// Store a complete replacement at checkpoints. A failed or interrupted write
// leaves the previous receipt available. The final file also serves compareFiles.
async function checkpoint(path,report){
  const pending=path+'.pending';
  await writeFile(pending,JSON.stringify(report)+'\n','utf8');
  await rename(pending,path);
}

async function readPrevious(path,conditions,meta,plan){
  let saved;
  try{saved=await json(path);}catch(error){if(error.code==='ENOENT')return null;throw error;}
  for(const [key,value] of Object.entries(conditions))verify(same(saved[key],value),'恢复条件变化 '+key);
  const keys=saved.pages.map(p=>p.key);
  verify(unique(keys).length===keys.length&&saved.rows.length===saved.pages.reduce((n,p)=>n+p.ids.length,0),'续跑回执页数或明细异常');
  for(const p of saved.pages){
    const rows=saved.rows.filter(r=>r.page===p.page);
    const task=plan[p.page-1];
    verify(task&&task.key===p.key&&task.size===rows.length&&same(rows.map(r=>r.work),p.ids)&&
      rows.every(r=>{
        const actual=meta.index.get(r.work);
        return actual&&actual.slug===r.slug&&actual.video===r.video&&r.scope===conditions.scope&&r.width===conditions.width&&
          (!task.group||task.group.ids.includes(r.work))&&(!staticOnly(actual)||r.focus===null);
      }),'续跑回执与清单不符 '+p.key);
  }
  return saved;
}

async function runWidth(controls,meta,opt,width,scope){
  const {tab,locator,resize}=controls;
  const {base,session,directory,groups}=opt;
  const path=join(directory,'work-card-'+scope+'-'+width+'.json');
  const library=scope==='library';
  const expectedIds=library?[...meta.index.keys()]:groups.flatMap(g=>g.ids);
  const plan=library?Array.from({length:Math.ceil(expectedIds.length/pageSize)},(_,i)=>({
    key:String(i+1),size:Math.min(pageSize,expectedIds.length-i*pageSize),
  })):groups.map(group=>({key:group.slug,size:group.ids.length,group}));
  verify(plan.length&&expectedIds.length,'没有待检查的作品');
  const conditions={version:1,base,session,width,scope,groups:library?[]:groups.map(g=>g.slug),
    height:opt.height??(width===1440?900:844),planned:plan.length,expected:expectedIds.length};
  const saved=opt.resume&&await readPrevious(path,conditions,meta,plan);
  const report={...conditions,status:'running',pages:saved?.pages??[],rows:saved?.rows??[]};
  const prior=new Map(report.pages.map(p=>[p.key,p]));
  const retry=new Set(report.rows.filter(r=>!r.image.area||r.image.state!=='loaded'||r.focus===false).map(r=>r.page));
  const pending=plan.filter((task,i)=>!prior.has(task.key)||retry.has(i+1));
  const benchmark=async()=>{
    const state=await tab.playwright.evaluate(pageState,scope);
    verify(!state.media&&!state.editable,'意外出现播放或编辑组件，停止当前批次');
    verify(state.width===width&&state.height===conditions.height&&state.clientWidth>0,'实际视口与请求不符 '+state.width+' × '+state.height);
    return state;
  };
  const evaluate=async(from,size)=>{
    const data=await tab.playwright.evaluate(readCards,{scope,offset:from,size});
    verify(Array.isArray(data)&&data.length===size,'卡片几何读取不完整');
    return data;
  };
  const byPage=async page=>waitFor(async()=>{
    const state=await benchmark();
    return !state.busy&&state.page===page&&state.pages===plan.length&&state.size===pageSize&&
      state.cards.length===plan[page-1].size&&state;
  },'作品库第 '+page+' 页',15000);
  const guardIds=state=>{
    verify(state.cards.length&&state.cards.every(c=>c.ok&&meta.index.has(c.id)&&(!c.staticOnly||staticOnly(meta.index.get(c.id)))),'卡片与作品编号不符');
    const ids=state.cards.map(c=>c.id);
    verify(unique(ids).length===ids.length,'本页存在相同作品的重复入口');
    return ids;
  };
  const checkRoute=async group=>{
    const location=new URL(await tab.url());
    verify(location.origin===base&&location.pathname==='/'&&!location.searchParams.has('work')&&
      location.searchParams.get('view')===(group?'groups':'works')&&(!group||location.searchParams.get('group')===group.id),
      '意外离开匿名作品列表');
  };
  const clickPaging=async selector=>{
    const node=locator(selector);
    verify(await node.count()===1,'分页入口不唯一');
    const allowed=await node.evaluate(el=>el.tagName==='BUTTON'&&!el.disabled&&!el.closest('.work-card,.video-stage,form')&&
      ((el.closest('.lb-results-paging')&&el.textContent.trim()==='下一页')||
       (el.closest('#group-works > .more')&&el.textContent.trim()==='继续浏览')));
    verify(allowed,'拒绝无关的页面操作');
    await node.click({timeoutMs:8500});
  };
  const commit=async(final)=>{
    report.pages.sort((a,b)=>a.page-b.page);
    report.rows.sort((a,b)=>a.page-b.page||a.index-b.index);
    const seen=new Set(),duplicates=new Set();
    for(const row of report.rows){
      if(seen.has(row.work))duplicates.add(row.work);
      seen.add(row.work);
    }
    report.missing=expectedIds.filter(id=>!seen.has(id));
    report.duplicates=[...duplicates];
    report.summary=summarize(report.rows);
    report.transitions={pages:report.pages.length,next:report.pages.filter(p=>p.via==='next').length,
      notFocused:report.pages.filter(p=>p.via==='next'&&!p.headingFocus).map(p=>p.key),
      overflows:report.pages.filter(p=>p.scrollWidth>p.clientWidth+1).map(p=>p.key)};
    if(final){
      const {summary,transitions}=report;
      const incomplete=report.missing.length||report.pages.length!==plan.length||summary.imageMeasured!==expectedIds.length;
      const failed=report.error||report.duplicates.length||transitions.notFocused.length||transitions.overflows.length||
        summary.issues['image-absent']||summary.issues['image-failed'];
      report.status=failed?'failed':incomplete?'partial':summary.withIssues||
        summary.focusPassed+summary.staticOnly!==expectedIds.length?'failed':'passed';
    }
    await checkpoint(path,report);
  };
  const take=async(state,key,page,via,group,events,elapsed)=>{
    const ids=guardIds(state);
    await checkRoute(group);
    if(group)verify(ids.length===group.ids.length&&ids.every(id=>group.ids.includes(id)),'团体复用页与清单不符 '+group.slug);
    if(prior.has(key)){
      verify(same(prior.get(key).ids,ids),'续跑时作品顺序变化 '+key);
      if(!retry.has(page))return;
    }
    const focuses=new Map();
    const focusErrors=[];
    const allowed=id=>!staticOnly(meta.index.get(id));
    const focusCard=async id=>{
      if(!allowed(id))return;
      const selector=(group?'#group-works .work-grid ':'[data-lb-results-grid] [data-lb-work-id="'+id+'"] ')+
        'button.work-card[data-browse-anchor="work-'+id+'"]';
      const node=locator(selector);
      try{
        // A lone modifier moves focus via the browser without pressing a card action.
        await node.press('Shift',{timeoutMs:4200});
        focuses.set(id,await node.evaluate(el=>el===(el.getRootNode()?.activeElement??document.activeElement)));
      }catch(error){
        focuses.set(id,false);
        focusErrors.push({work:id,error:String(error).slice(0,200)});
        if(focusErrors.length>=3)throw Error('连续无法核验键盘焦点 '+focusErrors.at(-1).error);
      }
    }
    // A new page can mount at the old scroll position. Bring the first allowed
    // card into view and let the first row begin loading before scanning the rest.
    const first=ids.find(allowed);
    if(first)await focusCard(first);
    try{
      await waitFor(async()=>{const cur=await benchmark();return cur.cards.slice(0,width===1440?3:2).every(c=>c.loaded);},'首行封面',2300);
    }catch(error){if(!String(error).includes('等待超时'))throw error;}
    for(const id of ids)if(id!==first)await focusCard(id);
    let settled=await benchmark();
    for(let pass=0;settled.loaded<ids.length&&pass<4;pass++){
      const waiting=settled.cards.filter(c=>!c.loaded);
      if(pass>0){
        const candidate=waiting[Math.floor((pass-1)*waiting.length/3)];
        const near=ids.indexOf(candidate.id);
        const target=[candidate.id,ids[near+1],ids[near-1]].find(id=>id&&allowed(id));
        if(target)await focusCard(target);
        events.push({retry:pass,pending:waiting.map(c=>c.id),focused:target??null});
      }
      try{settled=await waitFor(async()=>{const cur=await benchmark();return cur.loaded===ids.length&&cur;},'本页封面',pass?1650:420);}
      catch(error){if(!String(error).includes('等待超时'))throw error;settled=await benchmark();}
    }
    verify(same(guardIds(settled),ids),'检查过程中作品顺序变化');
    const pageInfo={key,page,via,ids,width,scope,clientWidth:settled.clientWidth,height:settled.height,scrollWidth:settled.scrollWidth,
      headingFocus:state.headingFocus,summary:state.summary,loaded:settled.loaded,elapsed,events,focusErrors};
    const measured=[];
    for(let offset=0;offset<ids.length;offset+=6){
      const cards=await evaluate(offset,Math.min(6,ids.length-offset));
      for(const card of cards){
        verify(card.work===ids[measured.length]&&(group||card.wrapper===card.work),'读取结果与作品编号不符');
        measured.push(classify(card,pageInfo,meta.index.get(card.work),focuses.get(card.work)??null));
      }
    }
    if(prior.has(key)){
      const previous=report.rows.filter(row=>row.page===page);
      verify(previous.every((r,i)=>r.clientWidth===measured[i].clientWidth&&(!r.image.src||r.image.src===measured[i].image.src)),
        '补测前后可用宽度或封面来源不同 '+key);
      report.rows=report.rows.filter(r=>r.page!==page);
      report.pages=report.pages.filter(p=>p.key!==key);
    }
    report.rows.push(...measured);
    report.pages.push(pageInfo);
    if(++finished%4===0&&finished<pending.length)await commit(false);
    if(opt.progress)await opt.progress({scope,width,page:key,cards:report.rows.length,expected:report.expected,
      checked:finished,remaining:pending.length-finished,loaded:pageInfo.loaded});
  };
  let finished=0;
  try{
    if(pending.length)await resize(width,conditions.height);
    if(library&&pending.length){
      let started=Date.now();
      await tab.goto(base+'/?view=works');
      let state=await byPage(1);
      const last=Number(pending.at(-1).key);
      for(let page=1;page<=last;page++){
        await take(state,String(page),page,page===1?'open':'next',null,[],Date.now()-started);
        if(page===last)break;
        verify(state.next,'作品库没有下一页 '+page);
        const old=guardIds(state);
        started=Date.now();
        await clickPaging('.lb-results-paging > button:nth-of-type(2)');
        state=await byPage(page+1);
        verify(!guardIds(state).some(id=>old.includes(id)),'相邻分页作品重复');
      }
    }else if(!library){
      for(const [index,group] of groups.entries()){
        if(prior.has(group.slug)&&!retry.has(index+1))continue;
        const started=Date.now();
        await tab.goto(base+'/?view=groups&group='+group.id);
        let state=await waitFor(async()=>{const cur=await benchmark();return cur.cards.length&&cur;},'团体复用页 '+group.slug,11500);
        const events=[];
        while(state.more){
          const previous=guardIds(state);
          verify(previous.length<group.ids.length,'不应有更多团体卡片');
          await clickPaging('#group-works > .more button');
          state=await waitFor(async()=>{const cur=await benchmark();return cur.cards.length>previous.length&&cur;},'继续浏览 '+group.slug,6500);
          const next=guardIds(state);
          verify(previous.every((id,i)=>id===next[i]),'团体追加的作品顺序错误');
          events.push({before:previous.length,after:next.length});
        }
        await take(state,group.slug,index+1,'group',group,events,Date.now()-started);
      }
    }
  }catch(error){
    report.error=String(error).slice(0,700);
  }
  await commit(true);
  return {path,status:report.status,scope,width,pages:report.pages.length,checked:finished,remaining:pending.length-finished,
    missing:report.missing.length,duplicates:report.duplicates.length,error:report.error,summary:report.summary,transitions:report.transitions};
}

export async function run(iab,directory,{origin,scope='both',widths=[320,390,1440],height,groups,resume=false,progress}={}){
  verify(typeof directory==='string'&&directory.trim(),'请提供独立的本地验收输出目录');
  const base=localOrigin(origin);
  verify(['library','groups','both'].includes(scope),'未知检查范围');
  verify(Array.isArray(widths)&&widths.length&&unique(widths).length===widths.length&&
    widths.every(n=>Number.isSafeInteger(n)&&n>=280&&n<=5000)&&
    (height===undefined||Number.isSafeInteger(height)&&height>=500&&height<=3000),'视口宽高无效');
  const meta=await inventory();
  verify(groups===undefined||scope==='groups'&&Array.isArray(groups)&&groups.length&&unique(groups).length===groups.length&&
    groups.every(slug=>meta.groups.some(g=>g.slug===slug)),'团体列表仅可在 groups 范围中指定且需非空、不重复');
  const selected=meta.groups.filter(g=>!groups||groups.includes(g.slug));
  const scopes=scope==='both'?['library','groups']:[scope];
  const results=[];
  await withTab(iab,async controls=>{
    const id=await session(controls.tab,base);
    await mkdir(directory,{recursive:true});
    const opt={base,session:id,directory,height,resume,progress,groups:selected};
    for(const kind of scopes)for(const width of widths){
      const result=await runWidth(controls,meta,opt,width,kind);
      results.push(result);
      if(result.error)return;
    }
  });
  return results;
}
