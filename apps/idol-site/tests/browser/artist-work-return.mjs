// Import from the Codex in-app browser session. This walks real artist links
// and returns through the shared detail button. No playback or private writes.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {localOrigin,saveResult,verify,waitFor,withTab} from './codex-controls.mjs';
const registry=new URL('../../data/artist-timeline-registry.json',import.meta.url);
const reserved='rec28ldfRTrLku';
const version=4;

export function selectLink(path,links,preferStage=false){
  const targets=[];
  for(const row of links){
    if(!/^\/\?[a-z0-9%&=_+.-]+$/i.test(row.href)||row.target!=null||row.download)continue;
    const u=new URL(row.href,'http://localhost');
    const q=u.searchParams,work=q.get('work'),back=q.get('returnTo')||'';
    if(q.get('view')!=='works'||!/^rec[a-z0-9]+$/i.test(work)||work===reserved||
      ['work','view','returnTo'].some(k=>q.getAll(k).length!==1)||q.getAll('video').length>1||back.split('#')[0]!==path||
      ![null,'mv','stage'].includes(q.get('video')))continue;
    const stage=q.get('video')==='stage';
    targets.push({...row,work,stage,
      index:targets.filter(t=>t.href===row.href).length});
  }
  // Prefer the second link to the same destination, when present. Restoring
  // the first card or an arbitrary link with the right ID would fail this case.
  const pool=targets.filter(t=>t.stage===preferStage);
  const options=preferStage||pool.length?pool:targets;
  const best=options.find(t=>t.index===1&&!t.marked)||options.find(t=>t.index===1)||
    options.find(t=>!t.marked)||options[0];
  return best&&{...best,matches:targets.filter(t=>t.href===best.href).length,total:targets.length};
}

export function failures(before,after){
  const issues=[];
  if(!after.focused)issues.push('焦点离开原链接');
  if(!after.inView)issues.push('返回后原链接不在视口');
  if(Math.abs(before.scroll-after.scroll)>4)issues.push('页面滚动位置改变');
  if(Math.abs(before.top-after.top)>4)issues.push('原链接位置改变');
  if(before.href!==after.href||before.index!==after.index)issues.push('原链接或次序改变');
  return issues;
}

async function readPage(c) {
  return c.read(()=>{
    const root=[...document.querySelectorAll('[data-ifeye-native-host]>div,[data-izna-native-host]>div,[data-udtt-native-host]>div')]
      .find(n=>n.shadowRoot)?.shadowRoot||document;
    const links=[...root.querySelectorAll('a[href]')].filter(a=>a.getClientRects().length&&
      getComputedStyle(a).visibility==='visible'&&!a.closest('[inert],[hidden],[aria-hidden=true],dialog')&&
      a.getAttribute('href').startsWith('/?')&&a.getAttribute('href').includes('work=')).map(a=>({
        href:a.getAttribute('href'),target:a.getAttribute('target'),download:a.hasAttribute('download'),
        marked:a.hasAttribute('data-member-work-trigger')}));
    return {path:location.pathname+location.search,body:document.documentElement.clientWidth,links};
  });
}

async function stable(read,label,quiet=460){
  let last='',since=Date.now();
  return waitFor(async()=>{
    const value=await read(),now=JSON.stringify(value);
    if(last!==now){last=now;since=Date.now();}
    return value&&Date.now()-since>=quiet&&value;
  },label,6800);
}

function position(link){
  return link.evaluate(el=>{
    const r=el.getBoundingClientRect(),x=Math.round((r.left+r.right)/2),y=Math.round((r.top+r.bottom)/2);
    const root=el.getRootNode(),front=root.elementFromPoint?.(x,y);
    const href=el.getAttribute('href'),active=root.activeElement;
    const same=[...root.querySelectorAll('a[href]')].filter(a=>a.getAttribute('href')===href&&!a.hasAttribute('target')&&!a.hasAttribute('download')&&
      a.getClientRects().length&&getComputedStyle(a).visibility==='visible'&&!a.closest('[inert],[hidden],[aria-hidden=true],dialog'));
    return {href,index:same.indexOf(el),top:Math.round(r.top),scroll:Math.round(scrollY),x,y,shadow:root!==document,
      max:Math.max(0,document.documentElement.scrollHeight-innerHeight),focused:active===el,
      active:active?.tagName,hit:x>0&&x<innerWidth&&y>0&&y<innerHeight&&(!front||el.contains(front)),
      inView:r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth};
  });
}

async function walk(c,base,r){
  await c.tab.goto(base+r.path);
  const item=await stable(async()=>{
    const page=await readPage(c);
    if(page.path!==r.path&&!(r.path==='/artists/ifeye?section=works'&&page.path===r.path+'&format=mv'))return;
    const target=selectLink(page.path,page.links,r.preferStage);
    if(target)return {path:page.path,body:page.body,target};
  },'等待团内作品入口',260);
  const {target}=item;
  Object.assign(r,item);
  const selector='a[href="'+target.href+'"]:not([target]):not([download]):not([inert] *,[hidden] *,[aria-hidden=true] *,dialog *)';
  const link=c.locator(selector).filter({visible:true}).nth(target.index);
  await link.waitFor({state:'visible',timeoutMs:6000});
  if(r.method==='keyboard')await link.press('Shift');
  let before=await stable(()=>position(link),'等待原链接停稳');
  const scroll=async pixels=>{
    if(typeof c.tab.cua?.scroll==='function')await c.tab.cua.scroll({x:Math.round(r.width/2),y:450,scrollX:0,scrollY:pixels});
    else if(typeof c.tab.ax?.scroll==='function'&&Math.abs(pixels)>430)
      await c.tab.ax.scroll([Math.round(r.width/2),450],pixels<0?'up':'down',Math.min(4,Math.max(1,Math.round(Math.abs(pixels)/800))));
    else await c.key(pixels<0?'ArrowUp':'ArrowDown');
    before=await stable(()=>position(link),'滚动停止');
  };
  for(let n=0;!before.hit&&n<12;n++){
    const last=before.scroll;
    await scroll(before.y-450);
    if(last===before.scroll)break;
  }
  // Arrow keys can activate a different control in a native embed. Preserve
  // its real keyboard position and use the independent pointer pass as well.
  if(!before.shadow&&Math.abs(before.y-450)<24&&before.max>84)await scroll(before.scroll>72?-64:64);
  r.before=before;
  verify((r.method==='pointer'||before.focused)&&before.inView&&before.index===target.index&&before.href===target.href,'离开前链接或焦点不符');
  if(r.method==='pointer'){
    verify(before.hit,'坐标不在原链接内');
    if(typeof c.tab.ax?.click==='function')await c.tab.ax.click([before.x,before.y]);
    else await c.tab.cua.click({x:before.x,y:before.y});
  }else await c.key('Enter');
  const back=c.locator('.detail[data-work-id="'+target.work+'"] > button.back');
  try{await back.waitFor({state:'visible',timeoutMs:8000});}catch(error){
    const u=new URL(await c.tab.url());
    r.opened=u.origin===base?u.pathname+u.search:'离开本机';
    throw error;
  }
  const detail=new URL(await c.tab.url());
  verify(detail.origin===base&&detail.pathname==='/'&&detail.searchParams.get('work')===target.work&&
    (detail.searchParams.get('video')||'mv')===(target.stage?'stage':'mv')&&
    detail.searchParams.get('returnTo')===new URL(target.href,base).searchParams.get('returnTo'),'作品、版本或返回地址不符');
  r.detail=detail.pathname+detail.search;
  await back.click();
  await waitFor(async()=>{
    const u=new URL(await c.tab.url());
    return u.origin===base&&u.pathname+u.search===item.path;
  },'返回原目录');
  await link.waitFor({state:'visible',timeoutMs:6800});
  const start=Date.now();
  r.after=await stable(async()=>{
    const p=await position(link);
    if(!failures(before,p).length||Date.now()-start>=2500)return p;
  },'返回后原链接、焦点和滚动停稳',530);
  r.issues=failures(before,r.after);
}

export async function run(iab,directory,{origin,slugs,paths=['','?section=works'],widths=[390],method='keyboard',resume=true,preferStage=false}={}){
  const base=localOrigin(origin),groups=JSON.parse(await readFile(registry,'utf8')).map(g=>g.slug);
  const chosen=slugs??groups.filter(s=>s!=='udtt');
  verify(chosen.length>0&&chosen.every(s=>groups.includes(s))&&['keyboard','pointer'].includes(method),'检查范围无效');
  verify(paths.length&&paths.every(s=>/^(\?section=works(&format=(mv|stage))?)?$/.test(s))&&
    widths.length&&widths.every(w=>Number.isInteger(w)&&w>=320&&w<=2560),'只支持团体首页和作品目录');
  const results=[];
  await withTab(iab,async c=>{
    await c.tab.goto(base+'/__qa/progress');
    const session=await c.read(()=>JSON.parse(document.querySelector('pre')?.textContent||document.body.innerText).session);
    verify(/^[0-9a-f-]{36}$/i.test(session),'只允许本机匿名验收服务');
    for(const width of widths){
      await c.resize(width,900);
      for(const slug of chosen)for(const suffix of paths){
        const requested='/artists/'+slug+suffix;
        const name=[slug,suffix.split('=').pop()||'home',width,method,preferStage?'stage':'mv'].join('-')+'.json';
        const row={version,session,slug,base,requested,width,method,preferStage};
        if(resume){
          let old;
          try{old=JSON.parse(await readFile(join(directory,name),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
          if(old){
            verify(Object.keys(row).every(k=>old[k]===row[k]),'服务或请求变化，请另选输出目录');
            if(old.after&&!old.issues.length){results.push(old);continue;}
          }
        }
        const result={...row,path:requested};
        try{await walk(c,base,result);}catch(e){result.issues=[String(e?.message||e).slice(0,350)];}
        await saveResult(directory,name,result);results.push(result);
      }
    }
  });
  return {complete:results.length,passed:results.filter(r=>!r.issues.length).length,
    failures:results.filter(r=>r.issues.length).map(r=>[r.width,r.requested,r.issues])};
}
