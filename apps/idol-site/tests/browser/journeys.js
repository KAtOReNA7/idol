// Only the loopback proxy's anonymous build. External media and edits are blocked.
import {journeyOptions, journeyPlan, localDestination, matchesImportedVideo, matchesScoreScope, ReceiptError, ResumeError, startJourney} from './qa-journeys.mjs';

const frame = document.querySelector('iframe');
const status = document.querySelector('output');
const params = new URLSearchParams(location.search);
const runButton = document.querySelector('#run');
const doc = () => frame.contentDocument;
const win = () => frame.contentWindow;
const normal = value => (value||'').replace(/\s+/g,' ').trim();
const text = el => normal(el?.textContent);
const headingText = el => text(el)||normal(el?.getAttribute('aria-label'))||
  normal(el?.querySelector('img[alt]')?.alt);
function actionable(el) {
  if(!el||el.disabled||el.closest('[hidden],[inert],[aria-hidden="true"]'))return false;
  const rect=el.getBoundingClientRect();
  return rect.width&&rect.height&&win().getComputedStyle(el).visibility==='visible'?el:false;
}
const delay = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function until(probe, description, timeout=10000) {
  const end = performance.now()+timeout;
  do {const result=probe();if(result)return result;await delay(25);} while(performance.now()<end);
  throw Error(description);
}
function elements(selector,root=doc()) {
  const found=Array.from(root.querySelectorAll(selector));
  for(const node of root.querySelectorAll('[data-ifeye-native-host] > div,[data-izna-native-host] > div,[data-udtt-native-host] > div')) {
    if(node.shadowRoot) found.push(...elements(selector,node.shadowRoot));
  }
  return found;
}
function open(path) {
  const destination=localDestination(path,location.origin);
  const current=new URL(win().location.href);
  if(destination.origin===current.origin && destination.pathname===current.pathname && destination.search===current.search && destination.hash!==current.hash) {
    win().location.hash=destination.hash;
    return until(()=>win().location.href===destination.href,'时间轴定位地址未更新');
  }
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{frame.onload=null;reject(Error('页面打开超时'));},18000);
    frame.onload=()=>{clearTimeout(timer);resolve();};
    frame.src=destination.href;
  });
}
let activeId='';
// Empty video panels inherit styles from the selected artist. Read the rendered
// surface instead of assuming the video background is the artist's page color.
function contrastOf(node) {
  const style=n=>win().getComputedStyle(n);
  function luminance(color) {
    const match=/^rgb\((\d+), (\d+), (\d+)\)$/.exec(color);
    if(!match)return NaN;
    const [r,g,b]=match.slice(1).map(value=>{
      const c=Number(value)/255;
      return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4;
    });
    return .2126*r+.7152*g+.0722*b;
  }
  const ink=style(node).color;
  for(let parent=node;parent;parent=parent.parentElement){
    const css=style(parent), paper=css.backgroundColor;
    if(css.backgroundImage!=='none'||Number(css.opacity)!==1)break;
    if(paper==='rgba(0, 0, 0, 0)')continue;
    const a=luminance(ink),b=luminance(paper);
    const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    return {ink,paper,contrast:Number.isFinite(ratio)?Math.floor(ratio*100)/100:null};
  }
  return {ink,paper:null,contrast:null};
}
async function returnFromEmptyStage(work,record) {
  const {id}=work;
  const panel=doc().querySelector('.detail.stage-view .stage-empty');
  const button=elements('button',panel).find(el=>actionable(el)&&text(el)==='返回 MV');
  if(!button)throw Error('无舞台页的返回 MV 按钮不可用');
  const items=[...panel.querySelectorAll('h2,p,button')].filter(actionable).map(n=>({
    tag:n.tagName,text:text(n),height:Math.round(n.getBoundingClientRect().height),...contrastOf(n),
  }));
  const clientWidth=doc().documentElement.clientWidth;
  const overflow=doc().documentElement.scrollWidth-clientWidth;
  const surface=panel.closest('.video-stage.video-missing');
  if(!surface)throw Error('未找到舞台提示的外层面板');
  const rect=surface.getBoundingClientRect();
  const theme=panel.closest('[data-work-theme]');
  const colors=win().getComputedStyle(panel);
  const design=params.has('design')?{
    theme:theme?.dataset.workTheme,content:Math.round(panel.closest('.work-detail-top').getBoundingClientRect().width),
    x:Math.round(rect.left),right:Math.round(clientWidth-rect.right),
    radius:win().getComputedStyle(surface).borderRadius,
    tokens:['--ink','--white','--line','--blush','--paper','--font-body','--font-editorial'].map(k=>colors.getPropertyValue(k).trim()),
  }:undefined;
  const within=rect.left>=0 && rect.right<=clientWidth+1 && panel.scrollWidth<=panel.clientWidth+1;
  const hiddenCast=!elements('.detail .cast-card').some(actionable);
  const noScore=!elements('.work-aside .work-score,.stage-overall-note').some(actionable);
  const noPlayer=!doc().querySelector('.detail iframe,.detail video');
  const aside=doc().querySelector('.stage-aside');
  const emptyAside=Boolean(aside&&!aside.hidden&&!text(aside));
  const readable=items.some(item=>item.tag==='H2'&&item.text)&&items.every(item=>
    item.contrast>=4.5 && (item.tag!=='BUTTON'||item.height>=44));
  const sameWork=doc().querySelector('.detail')?.dataset.workId===id &&
    text(doc().querySelector('.detail h1'))===normal(work.title);
  const primary=panel.querySelector('.button.primary');
  let supplementFocus=null;
  if(primary){
    primary.click();
    const other=doc().getElementById('other-performances');
    const details=other?.querySelector('details.stage-research-note');
    supplementFocus=Boolean(other&&primary.getAttribute('aria-controls')===other.id&&
      (text(primary)==='查看资料与来源'
        ? details?.open && doc().activeElement===details.querySelector('summary')
        : doc().activeElement===other && other.querySelector('.alternative-card,.watch-lead-card')));
    if(details?.open) details.querySelector('summary').click();
  }
  button.focus({preventScroll:true});
  button.click();
  await until(()=>doc().querySelector('#mv-tab[aria-selected="true"]')&&
    doc().querySelector('.detail')?.dataset.workId===id,'无舞台页无法返回同一支 MV');
  await delay(60);
  const focused=doc().activeElement===doc().querySelector('#mv-tab');
  record('no-stage',id,sameWork&&overflow===0&&within&&hiddenCast&&noScore&&noPlayer&&
    !emptyAside&&readable&&focused&&supplementFocus!==false,{clientWidth,overflow,within,hiddenCast,noScore,noPlayer,supplementFocus,
    emptyAside,readable,items,focused,design,panelWidth:Math.round(rect.width),panelHeight:Math.round(rect.height)});
}
function detailIdentity(work) {
  const detail=doc().querySelector('.detail');
  const visible=selector=>[...detail.querySelectorAll(selector)].filter(actionable);
  const titles=visible('h1');
  const names=visible('.group-links');
  const primary=visible('.music-work-title h1')[0];
  const score=visible('.work-aside .work-score')[0];
  const titleCount=titles.length;
  const groupCount=names.length;
  const scoreY=score?Math.round(score.getBoundingClientRect().top+win().scrollY):null;
  const heading=detail.querySelector('.music-work-title');
  const labels=visible('.work-aside .tags span').map(text);
  const duplicateTags=labels.filter(value=>text(heading?.querySelector('p')).split(' · ').includes(value));
  const overlap=score?[...score.children].some(n=>n.scrollWidth>n.clientWidth+1):false;
  const identityOk=titleCount===1 && primary===titles[0] && text(primary)===normal(work.title)
    && groupCount===1 && heading?.contains(names[0]) && !!score && !overlap && !duplicateTags.length
    && !detail.querySelector('.work-aside .public-record,.work-aside .editor');
  return {identityOk,titleCount,groupCount,scoreY,overlap,duplicateTags};
}
async function library(g,record,flush) {
  await open('/?view=works');
  const select=await until(()=>doc().querySelector('.lb-filters select[aria-label="团体"]'),'团体筛选未出现');
  select.value=g.groupId;
  select.dispatchEvent(new (win().Event)('change',{bubbles:true}));
  const expected=new Map(g.works.filter(w=>w.mv).map(w=>[w.id,w]));
  const cards=()=>Array.from(doc().querySelectorAll('[data-lb-work-id]'));
  await until(()=>expected.size ? cards().length&&cards().every(c=>expected.has(c.dataset.lbWorkId)) : doc().querySelector('.lb-results-empty'),'团体筛选结果错误');
  const seen=new Set();
  const search=doc().querySelector('.lb-filters input[data-library-focus="search"]');
  if(!search)throw Error('作品搜索框未出现');
  if(expected.size) {
    const set=Object.getOwnPropertyDescriptor(win().HTMLInputElement.prototype,'value').set;
    const update=value=>{set.call(search,value);search.dispatchEvent(new (win().Event)('input',{bubbles:true}));};
    update('no-matching-title-2748');
    await until(()=>doc().querySelector('.lb-results-empty'),'无匹配时搜索结果未清空');
    update('');
    await until(()=>cards().length,'清空搜索未恢复作品');
    record('search','empty-and-restore',true);
  }
  while(true) {
    const pageIds=cards().map(c=>c.dataset.lbWorkId);
    for(const id of pageIds) {
      activeId=id;
      if(seen.has(id))throw Error('作品分页重复');
      seen.add(id);
      const work=expected.get(id);
      const button=doc().querySelector('[data-lb-work-id="'+id+'"] button');
      button.scrollIntoView({block:'center',behavior:'instant'});
      await delay(240);
      const top=button.getBoundingClientRect().top;
      if(params.get('input')==='pointer')button.dispatchEvent(new (win().PointerEvent)('pointerdown',{bubbles:true,button:0,pointerType:'mouse'}));
      button.click();
      await until(()=>new URL(win().location.href).searchParams.get('work')===id&&doc().querySelector('.detail')?.dataset.workId===id&&elements('.detail h1').some(h=>actionable(h)&&text(h)===normal(work.title)),'作品详情身份错误或样式未就绪');
      const inlinePlayers=doc().querySelectorAll('.detail iframe').length;
      const overflow=doc().documentElement.scrollWidth-doc().documentElement.clientWidth;
      const mvIdentity=detailIdentity(work);
      const members=elements('.detail .cast-card').filter(actionable).length;
      const cast=actionable(doc().querySelector('.detail .cast-section'));
      const groupHeading=text(cast?.querySelector?.('h2'));
      const ratingSection=members>0 && groupHeading==='成员与评分';
      const context={
        members,tab:text(actionable(doc().querySelector('#mv-tab[aria-selected="true"]'))),
        scope:text(doc().querySelector('.detail [role="tablist"]')?.nextElementSibling),
        audio:text(actionable(doc().querySelector('.detail .track-source-label'))),
        companion:text(actionable(doc().querySelector('.detail .track-mv button[aria-haspopup="dialog"]'))),
      };
      const mvScopeOk=Boolean(cast)===ratingSection && (!members || ratingSection) &&
        matchesScoreScope(g.slug,work,context);
      record('mv',id,inlinePlayers===0&&overflow===0&&mvIdentity.identityOk&&mvScopeOk,
        {inlinePlayers,overflow,...mvIdentity,members,mvScopeOk,...(!mvScopeOk||context.audio?{scoreContext:context}:{})});
      await delay(150);
      doc().querySelector('#stage-tab').click();
      await until(()=>doc().querySelector('#stage-tab[aria-selected="true"]')&&
        doc().querySelector(work.stage?'.detail.stage-view .stage-source':'.detail.stage-view .stage-empty'),
        work.stage?'舞台来源未展开':'没有舞台时缺少返回入口');
      await delay(150);
      const stageOverflow=doc().documentElement.scrollWidth-doc().documentElement.clientWidth;
      const correctWork=doc().querySelector('.detail')?.dataset.workId===id;
      const hiddenCast=!elements('.detail .cast-card').some(actionable);
      if(work.stage) {
        const stageIdentity=detailIdentity(work);
        const note=text(actionable(doc().querySelector('.stage-overall-note')));
        const stageScopeOk=note.includes('整体评分')&&note.includes('成员个人评分')===ratingSection;
        record('stage',id,correctWork&&stageIdentity.identityOk&&stageOverflow===0&&hiddenCast&&stageScopeOk,
          {...stageIdentity,overflow:stageOverflow,hiddenCast,stageScopeOk});
        doc().querySelector('#mv-tab').click();
      } else {
        await returnFromEmptyStage(work,record);
      }
      await until(()=>doc().querySelector('#mv-tab[aria-selected="true"]')&&
        doc().querySelector('.detail')?.dataset.workId===id&&elements('.detail .cast-card').filter(actionable).length===members,
        '切回 MV 后作品或成员未恢复');
      await delay(150);
      doc().querySelector('.detail .back').click();
      await until(()=>doc().querySelector('[data-lb-work-id="'+id+'"]')&&!doc().querySelector('.detail'),'返回列表丢失当前页');
      const backButton=doc().querySelector('[data-lb-work-id="'+id+'"] button');
      const restored=()=>doc().activeElement?.closest('[data-lb-work-id]')?.dataset.lbWorkId===id;
      const delta=()=>Math.round(Math.abs(backButton.getBoundingClientRect().top-top));
      await until(()=>restored()&&delta()<=3,'返回原卡片的焦点或位置有误',1800).catch(()=>{});
      record('return',id,restored()&&delta()<=3,{focused:restored(),delta:delta()});
      await flush();
    }
    const next=Array.from(doc().querySelectorAll('.lb-results-paging button')).find(b=>text(b)==='下一页');
    if(!next||next.disabled)break;
    next.click();
    await until(()=>cards().length&&cards()[0].dataset.lbWorkId!==pageIds[0],'下一页未更新');
  }
  for(const [id,work] of expected) if(!seen.has(id))record(work.mv?'mv':'placeholder',id,false,{error:'目录缺少作品'});
  record('library','return-and-paging',seen.size===expected.size,{seen:seen.size,expected:expected.size});
  for(const work of g.works.filter(w=>!w.mv)) {
    await open('/?view=works&work='+encodeURIComponent(work.id));
    const back=await until(()=>Array.from(doc().querySelectorAll('.empty button')).find(b=>text(b)==='返回作品库'),'占位作品缺少返回入口');
    back.click();
    await until(()=>doc().querySelector('.lb-browser'),'占位页无法返回作品库');
    record('placeholder',work.id,true);
    await flush();
  }
}
async function detail(g,r,record) {
  const href=localDestination(r.url,location.origin);
  const atDestination=()=>matchesImportedVideo(r.targetWork, win().location.href, doc().querySelector('.detail')?.dataset.workId,
    doc().querySelector('.detail .video-caption a')?.href, doc().querySelector('.detail .video-stage img')?.getAttribute('src'),
    text(doc().querySelector('.detail .video-stage .video-play')));
  const matches=()=>r.targetWork?atDestination():win().location.pathname===href.pathname && win().location.hash===href.hash &&
    Array.from(href.searchParams).every(([k,v])=>new URLSearchParams(win().location.search).get(k)===v);
  const link=elements('a[href]').find(el=>el.href===href.href && !el.target && el.getBoundingClientRect().height);
  if(link&&win().location.href!==href.href) {
    link.click();
    await until(matches,'站内链接没有到达目标');
  } else await open(r.url);
  const memberQuery=['member','artist-member'].includes(r.kind)?r.id:href.searchParams.get('member');
  const identity=()=>memberQuery?elements('[data-member-layout][data-member-id], [data-member-native-header], [data-member-layout]').find(el=>el.dataset.memberId===memberQuery||el.closest('[data-member-id]')?.dataset.memberId===memberQuery):null;
  const ready=()=> {
    if(!matches())return false;
    if(g.slug==='udtt'&&r.kind!=='member'&&!elements('[data-review-root]').length)return false;
    const headings=elements('h1,h2').filter(e=>e.getBoundingClientRect().height);
    const heading=headings.map(headingText).join(' ');
    if(!heading||/Application error|Internal Server Error|无法打开这个页面/i.test(heading))return false;
    if(memberQuery) return identity()&&(!r.expectedHeading||heading.includes(normal(r.expectedHeading)));
    const expectedTitle=r.expectedHeading||r.title;
    if(r.kind==='event'&&r.targetSelector) {
      const anchor=elements(r.targetSelector)[0];
      const target=anchor&&(text(anchor)?anchor:anchor.closest('article,li'));
      return target?.getBoundingClientRect().height&&(!expectedTitle||text(target).includes(normal(expectedTitle)));
    }
    if(r.target==='anchor') return elements('[id], [data-event-id], [data-timeline-event-id]').find(el=>el.id===r.id||el.dataset.eventId===r.id||el.dataset.timelineEventId===r.id);
    if(r.targetText&&!elements(r.targetSelector).some(el=>text(el).includes(normal(r.targetText))))return false;
    if(expectedTitle&&!heading.toLowerCase().includes(normal(expectedTitle).toLowerCase()))return false;
    if(r.kind==='section'&&r.format){
      const filter=elements('select[aria-label="筛选影像类型"]')[0];
      if(filter&&filter.value!==r.format)return false;
      if(['itzy','lesserafim'].includes(g.slug)&&!elements('button[aria-pressed="true"]').some(b=>text(b)===(r.format==='mv'?'MV':'可看舞台')))return false;
    }
    return headings;
  };
  await until(ready,'未定位到该页面内容',6500);
  const expandable=elements('details:not([open]) > summary').find(el=>el.getBoundingClientRect().height);
  if(expandable){expandable.click();if(!expandable.parentElement.open)throw Error('详情展开无效');expandable.click();}
  const viewport=doc().documentElement;
  const initialOverflow=Math.max(0,viewport.scrollWidth-viewport.clientWidth);
  if(initialOverflow)await delay(220);
  const overflow=Math.max(0,viewport.scrollWidth-viewport.clientWidth);
  record(r.kind,r.id||r.url,overflow===0,{url:r.url,clientWidth:viewport.clientWidth,initialOverflow,overflow,openedDisclosure:!!expandable,
    ...(r.targetWork ? {destination:win().location.pathname+win().location.search,video:r.targetWork.video} : {}),
    identity:r.targetWork?.poster?'work-poster-and-control':r.targetWork?'work-and-video':memberQuery?'member-id':r.target==='anchor'?'event-id':r.expectedHeading||r.title?'heading':'route-and-content',
    via:link?'page-link':'deep-link',heading:headingText(elements('h1').find(e=>e.getBoundingClientRect().height)).slice(0,100)});
}
// The loopback server blocks third-party media. This checks the in-site flow
// and source binding only. It does not claim external playback or resolution.
async function alternative(id,video,record) {
  await open('/?view=works&work='+encodeURIComponent(id)+'&video=stage');
  const trigger=()=>actionable(doc().querySelector('.detail.stage-view[data-work-id="'+id+'"] .alternative-card button[aria-haspopup="dialog"]'));
  const button=await until(trigger,'未显示其他现场的站内观看按钮');
  const dialog=button.parentElement.querySelector('dialog');
  if(doc().querySelector('.detail iframe'))throw Error('点击前已经加载播放器');
  button.scrollIntoView({block:'center',behavior:'instant'});
  button.focus({preventScroll:true});
  await until(()=>{
    const r=button.getBoundingClientRect();
    return trigger()===button&&doc().activeElement===button&&doc().elementFromPoint(r.left+r.width/2,r.top+r.height/2)===button;
  },'观看入口未就绪或被遮挡');
  const top=button.getBoundingClientRect().top;
  button.click();
  const first=await until(()=>dialog.open&&dialog.querySelector('iframe'),'观看窗口未打开');
  const src=new URL(first.src);
  if(src.origin!=='https://www.youtube.com'||src.pathname!=='/embed/'+video||src.searchParams.get('mute')!=='1')throw Error('只读来源或静音设置错误');
  if(dialog.querySelector('form,input,textarea')||!text(dialog).includes('仅供观看'))throw Error('只读窗口出现评分或缺少说明');
  const close=dialog.querySelector('.alternative-viewer-header button');
  const box=dialog.getBoundingClientRect();
  const withinBounds=dialog.scrollWidth<=dialog.clientWidth;
  const focusedClose=doc().activeElement===close;
  const playerWidth=first.getBoundingClientRect().width;
  dialog.querySelector('.video-reload').click();
  await until(()=>!first.isConnected&&dialog.querySelector('iframe')?.src===src.href,'重试未重新加载同一视频');
  close.click();
  const restored=()=>!dialog.open&&doc().activeElement===button&&!doc().querySelector('.detail iframe');
  await until(restored,'正在等待关闭后回焦',2400).catch(()=>{});
  if(!restored()){
    const focus=doc().activeElement;
    record('alternative',id,false,{error:'关闭后未恢复',closed:!dialog.open,
      remaining:doc().querySelectorAll('.detail iframe').length,attached:button.isConnected,
      focused:focus===button,active:[focus?.tagName,focus?.id,focus?.className],focusedClose,withinBounds,playerWidth});
    return;
  }
  const delta=Math.round(Math.abs(button.getBoundingClientRect().top-top));
  const clientWidth=doc().documentElement.clientWidth;
  record('alternative',id,focusedClose&&box.left>=0&&box.right<=clientWidth+1&&delta<=3&&playerWidth>0&&withinBounds,
    {clientWidth,delta,video,focusedClose,withinBounds,dialogWidth:box.width,playerWidth,closed:true,retried:true,network:'blocked'});
}
async function visit(target, record, flush) {
  const g = target.group;
  if (target.library) {
    activeId = '';
    try { await library(g, record, flush); }
    catch (error) {
      if (error instanceof ReceiptError) throw error;
      record('library', activeId || 'interaction', false, {
        error:error.message, path:win().location.pathname + win().location.search,
        heading:text(doc()?.querySelector('.detail h1')),
        firstCard:doc()?.querySelector('[data-lb-work-id]')?.dataset.lbWorkId || '',
      });
    }
    await flush(true);
  }
  for (const work of target.missingStages) {
    try {
      await open('/?view=works&work='+encodeURIComponent(work.id)+'&video=stage');
      await until(()=>doc().querySelector('.detail')?.dataset.workId===work.id &&
        actionable(doc().querySelector('.detail.stage-view .stage-empty button')),'未显示当前作品的舞台空态');
      await doc().fonts.ready;
      await delay(80);
      await returnFromEmptyStage(work,record);
    } catch (error) { record('no-stage',work.id,false,{error:error.message}); }
    await flush();
  }
  for (const {id, video} of target.alternatives) {
    try { await alternative(id, video, record); }
    catch (error) { record('alternative', id, false, {error:error.message}); }
    await flush();
  }
  for (const route of target.routes) {
    try { await detail(g, route, record); }
    catch (error) {
      record(route.kind, route.id || route.url, false, {
        url:route.url, error:error.message,
        actualPath:win().location.pathname + win().location.search + win().location.hash,
        expected:route.expectedHeading || route.title,
        headings:elements('h1,h2').filter(el => el.getBoundingClientRect().height).map(headingText).slice(0,6),
      });
    }
    await flush();
  }
}

function request(path, init) {
  return fetch(path, {mode:'same-origin', redirect:'error', cache:'no-store', signal:AbortSignal.timeout(30000), ...init});
}

async function read(path) {
  const response = await request(path);
  if (!response.ok) throw Error('本机测试服务读取失败，请查看服务终端');
  return response.json();
}

async function send(rows, session) {
  try {
    const response = await request('/__qa/report', {
      method:'POST', headers:{'Content-Type':'application/json', 'X-QA-Session':session}, body:JSON.stringify(rows),
    });
    if (!response.ok) {
      console.warn('本机测试回执 HTTP', response.status);
      return false;
    }
    if (await response.text() === 'OK') return true;
    console.warn('本机测试回执缺少确认');
    return false;
  } catch (error) {
    console.warn(error?.name === 'TimeoutError' ? '本机测试回执超时' : '本机测试回执连接中断');
    throw error;
  }
}

function progress(plan, batch) {
  const {restored, checked, failed, failedGroups} = batch.stats;
  return [
    batch.passed.size + '/' + plan.groups.length + ' 团通过',
    '无对应项 ' + plan.skipped.length + ' 团',
    '已恢复 ' + restored + ' 团',
    '本次检查 ' + checked + ' 项',
    '失败 ' + failed + ' 项',
    '未通过 ' + failedGroups + ' 团',
  ].join(' · ');
}

let restart = false;
if (params.has('resume')) runButton.textContent = '恢复本批测试';
runButton.onclick = async () => {
  if (runButton.disabled) return;
  runButton.disabled = true;
  let plan, batch;
  try {
    const page = localDestination(location.href, location.origin);
    if (restart) {
      page.searchParams.delete('resume');
      page.searchParams.delete('batch');
    }
    const options = journeyOptions(page.searchParams);
    frame.style.width = options.width + 'px';
    if (params.has('inspect')) {
      const target = localDestination(params.get('inspect'), location.origin);
      if (!target.pathname.startsWith('/artists/')) throw Error('请选择本地团页');
      await open(target.href);
      status.value = '单页检查';
      return;
    }
    status.value = '正在读取本机测试清单';
    const {session} = await read('/__qa/progress');
    const all = await read('/__qa/inventory?mode=' + encodeURIComponent(options.inventoryMode));
    const videos = options.mode === 'alternatives' ? await read('/__qa/alternatives') : {};
    plan = journeyPlan(all, options, videos);
    if (!plan.groups.length) {
      status.value = plan.skipped.length + ' 团均无对应项，未执行测试';
      return;
    }
    batch = await startJourney({options, plan, session, storage:localStorage, send});
    // Copying the URL keeps the exact batch even when the same run name is reused.
    page.searchParams.set('resume', '1');
    page.searchParams.set('batch', batch.batchId);
    history.replaceState(history.state, '', page);
    restart = false;
    for (const [index, target] of plan.groups.entries()) {
      if (batch.passed.has(target.group.slug)) continue;
      const initial = batch.stats.checked;
      const update = () => {
        status.value = (index + 1) + '/' + plan.groups.length + ' · ' + target.group.slug +
          ' · 本团 ' + (batch.stats.checked - initial) + '/' + target.checks.length + ' 项 · ' + progress(plan, batch);
      };
      update();
      await batch.check(target, (record, flush) => visit(target, (...args) => { record(...args); update(); }, flush));
    }
    restart = batch.passed.size === plan.groups.length;
    status.value = '本批已完成 · ' + progress(plan, batch);
  } catch (error) {
    if (error instanceof ResumeError) restart = true;
    status.value = error.message + (batch ? ' · 本批中断 · ' + progress(plan, batch) : '');
  } finally {
    if (restart) runButton.textContent = '新建本批测试';
    else if (batch) runButton.textContent = '重试未通过的团体';
    runButton.disabled = false;
  }
};
