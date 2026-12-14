// Import in the Codex browser session. The only page actions are navigation,
// search, filters, opening an album cover, and changing the video tab.
// No external links, player activation, score controls or owner session.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {localOrigin, saveResult, verify, waitFor, withTab} from './codex-controls.mjs';

const defaultOrigin = 'http://127.0.0.1:8901';
const planFile = new URL('../../../../docs/codex/evidence/20261214-portraits/design-followup.csv', import.meta.url);
const roster = {
  nmixx: [
    ['recvxyICzHsxMe','LILY','朴珍'], ['recvxyICzHcw9e','HAEWON','吴海嫄'],
    ['recvxyICzH9IoY','SULLYOON','薛仑娥'], ['recvxyICzHKyEb','BAE','裴真率'],
    ['recvxyICzHbCfX','JIWOO','金智佑'], ['recvxyICzHwrX4','KYUJIN','张圭珍'],
  ],
  kiiikiii: [
    ['rec28ldbniB8oY','JIYU','徐知裕'], ['rec28ldbniB8wf','LEESOL','李修旻'],
    ['rec28ldbniB8Oo','SUI','李守彬'], ['rec28ldbniB8WR','HAUM','郭河音'], ['rec28ldbniB94X','KYA','朴祉禹'],
  ],
  aespa: [
    ['recvxyICzH9h49','KARINA','刘知珉'], ['recvxyICzHaPe7','GISELLE','内永枝利'],
    ['recvxyICzHT9Ft','WINTER','金旼炡'], ['recvxyICzHE7ST','NINGNING','宁艺卓'],
  ],
};
const jinni = ['recvxyICzHyM9P','JINNI','崔允珍'];
const historyPhoto = '/artist/mv-identity-20261025/identities/3GWscde8rM8-recvxyICzHyM9P-15c615b083.jpg';
const stageInfo = {
  4: ['hAEfi_SKTEU','1theK Originals','2025-02-27','Performance'],
  5: ['fqBAzCH4-9g','NMIXX','2023-07-05','Performance Video'],
  6: ['gMe1c4UegBY','SBSKPOP X INKIGAYO','2020-11-15','inkigayo'],
  8: ['y438mzlXS4c','Mnet K-POP','2025-05-01','EP.886'],
  16: ['tGMy0z1akLs','STUDIO CHOOM','2025-07-16','STUDIO CHOOM ORIGINAL'],
  17: ['8WQZzvE4fJg','TOP MEDIA','2024-11-07','Performance Video'],
  18: ['dVeuGA5KtAY','Mnet K-POP','2023-09-07','EP.813'],
};
const releaseVideos = [
  ['rec28ldfRTrIFM','GROUNDWORK','8NpCghW0Hkw','2025-04-24'],
  ['rec28ldfRTrAmQ','BTG','hnCd1RyTaOA','2025-03-24'],
  ['rec28ldfRTrAfx','DEBUT SONG','UAdxlj4Cgjw','2025-02-23'],
  ['rec28ldfRTrAb0','I DO ME','hAEfi_SKTEU','2025-02-16'],
];
const stageReferences = ['nrcuK_sRJmY','1PE6SQGcow4','ZzJSQqGFBxE','r1H2CzwNETU'];
const workSearch = 'input[aria-label="搜索本团作品"]';
const memberSearch = 'input[aria-label="搜索成员"]';
const releaseSearch = 'input[aria-label="搜索发行"]';
const memberTrigger = '[data-artist-member-trigger]';
const memberButton = id => '[data-artist-member-trigger="' + id + '"]';
const formatControl = n => 'main [aria-label="播放内容"] button:nth-child(' + n + ')';
const cardLink = 'main :is(.kk-work-grid,.nx-work-grid,.sc-work-grid) > article > a:first-child';
const selectedStage = id => 'a.stage-directory-primary[data-member-work-trigger="work-stage:' + id + '"]';
const timelineRoot = '[data-timeline-host][data-timeline-ready="true"]';
const albumDialog = '.photo-lightbox[role="dialog"]';
const normal = text => (text || '').replace(/\s+/g,' ').trim();
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const fileName = (id,width) => (id===0?'source-atheart':'scene-' + String(id).padStart(2,'0')) + '-' + width;

function publicRoute(base,value) {
  const url = new URL(value,base);
  verify(url.origin === base && !url.username && !url.password, '只允许当前匿名服务内的链接');
  url.searchParams.sort();
  return url.pathname + url.search + url.hash;
}
function youtubeId(value) {
  if (!value) return null;
  const url = new URL(value);
  if (url.hostname === 'youtu.be') return url.pathname.slice(1);
  return /^(www\.)?youtube\.com$/.test(url.hostname) ? url.searchParams.get('v') : null;
}

// ArtistTimeline validates the evidence for every event. Its visible links are
// related members and works. TimelineReportedRecords separately publishes the
// source links for reports whose effective date remains unknown.
async function timelineBaseline(slug,count,sourceCount,held=0) {
  const readData = async name => JSON.parse(await readFile(new URL('../../data/'+name+'.json',import.meta.url),'utf8'));
  const input=await readData('artist-timelines/'+slug);
  const events=input.events.filter(e=>e.reviewStatus==='ready');
  verify(input.slug===slug && input.groupId && input.events.length===count+held &&
    input.events.filter(e=>e.reviewStatus==='hold').length===held &&
    events.length===count && new Set(events.map(e=>e.id)).size===count,
    '时间轴事件数量或身份不符 '+slug);
  const evidence={};
  for (const event of events) {
    verify(event.groupId===input.groupId && event.sources.length &&
      new Set(event.sources.map(s=>s.id)).size===event.sources.length && event.sources.every(s=>{
        const url=new URL(s.url);
        return s.id && s.publisher?.trim() && s.title?.trim() && s.checkedAt &&
          ['https:','http:'].includes(url.protocol) && !url.username && !url.password;
      }),'事件缺少可核对的来源 '+event.id);
    evidence[event.id]=event.sources.map(({id,publisher,title,url,checkedAt})=>({id,publisher,title,url,checkedAt}));
  }
  verify(Object.values(evidence).flat().length===sourceCount,'事件来源条数变化 '+slug);
  const reports=(await readData('timeline-reported-records')).records
    .filter(row=>row.slug===slug && row.groupId===input.groupId && row.eventDate===null);
  return {groupId:input.groupId,events,ids:events.map(e=>e.id).sort(),evidence,sourceCount,reports};
}

// The review sheet contains one complete CSV record per line. Preserve quoted commas.
export async function plan() {
  const lines = (await readFile(planFile,'utf8')).trim().split(/\r?\n/);
  const columns = lines.shift().split(',');
  const tasks = lines.slice(0,18).map((line,index) => {
    const values = line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
    verify(values.length === columns.length, '场景 CSV 列数异常');
    const row = Object.fromEntries(columns.map((name,i) => [name,values[i].replace(/^"|"$/g,'').replaceAll('""','"')]));
    const id = index + 1, slug = row.slug, path = row.站内入口, work = row['作品 ID'], video = row['视频 ID'];
    const expected = id <= 3 ? '成员名录' : id <= 6 ? '作品目录' : id <= 8 ? '发行详情' : id <= 15 ? '时间轴' : '舞台详情';
    verify(Number(row.建议顺序) === id && expected === row.页面类别 && /^[a-z0-9]+$/.test(slug) &&
      path.startsWith('/artists/' + slug + '?section='), '场景顺序、团体或入口变化 ' + id);
    const candidate = row.候选场景;
    const song = [...candidate.matchAll(/《([^》]+)》/g)].at(-1)?.[1];
    if (id > 3) verify(/^rec[A-Za-z0-9]+$/.test(work) && /^[\w-]{11}$/.test(video) && song, '缺少作品或视频标识 ' + id);
    return {id,slug,path,work,video,song,candidate,kind:expected,event:row['事件 ID']};
  });
  verify(tasks.length === 18,'前 18 个验收场景不完整');
  for (const task of tasks.filter(t => t.event)) {
    const count = [7,13,21,22,18,26,25][task.id-9];
    const baseline=await timelineBaseline(task.slug,count,[14,24,23,24,38,30,64][task.id-9]);
    const event=baseline.events.find(e=>e.id===task.event);
    verify(event?.workIds.includes(task.work) &&
      event.title === task.candidate.split('→')[0].trim() && event.status === 'confirmed' && event.eventDate?.value,
      '时间轴基准不匹配 ' + task.slug);
    task.timeline = {...baseline,count,title:event.title,date:event.eventDate.value,sources:baseline.evidence[event.id]};
  }
  return tasks;
}

// Use browser-visible navigation only. Confirm that this is the read-only journey
// server. The session id bounds resume receipts to the same local build process.
async function anonymousSession({tab,read},base) {
  await tab.goto(base + '/__qa/progress');
  const session = await read(() => {
    try { return JSON.parse(document.querySelector('pre')?.textContent || document.body.innerText).session; }
    catch { return null; }
  });
  verify(/^[0-9a-f-]{36}$/i.test(session),'请先启动本机匿名 journey-server 服务');
  return session;
}

async function geometry(node) {
  return node.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return {top:Math.round(rect.top),height:Math.round(rect.height),scrollY:Math.round(scrollY),
      maxScrollY:Math.max(0,document.documentElement.scrollHeight-innerHeight),
      viewport:innerHeight,offset:Math.round((rect.top+rect.bottom-innerHeight)/2),
      inView:rect.bottom>0 && rect.top<innerHeight && rect.right>0 && rect.left<innerWidth,
      focused:el === (el.getRootNode()?.activeElement ?? document.activeElement)};
  });
}

function returnTrace() {
  const start=Date.now(),changes=[];
  let last;
  return {changes,observe(state) {
    if (!same(last,state)) {
      if (changes.length>=24) changes.splice(1,1);
      changes.push({ms:Date.now()-start,...state});
      last=state;
    }
  }};
}

async function checkScene(controls,base,task,result,directory) {
  const {tab,locator,read,screenshot,key} = controls;
  const {id,slug,song,work,video} = task;
  const path = value => publicRoute(base,value);
  const step = label => { result.step = label; };
  const note = (name,details) => { result.checks.push({name,...details}); };
  const issue = (ok,reason) => { if (!ok) result.failures.push({step:result.step,reason}); };
  const shot = async label => {
    if (directory) await screenshot(directory,fileName(id,result.width)+'-'+label);
  };
  const visible = async (selector,timeoutMs=12000) => {
    const node = locator(selector);
    await node.first().waitFor({state:'visible',timeoutMs});
    return node;
  };
  const unique = async selector => {
    const node = await visible(selector);
    const count=await node.count();
    verify(count===1,'需要唯一目标，实际匹配 '+count+' 个 ' + selector);
    return node;
  };
  const waitRoute = async expected => {
    const route = path(expected);
    await waitFor(async () => path(await tab.url()) === route, '返回或打开 ' + route, 9000);
  };
  const inspectPage = async label => {
    const info = await read(() => ({
      width:innerWidth,scrollWidth:document.documentElement.scrollWidth,
      scrollY:Math.round(scrollY),maxScrollY:Math.max(0,document.documentElement.scrollHeight-innerHeight),
      activeMedia:document.querySelectorAll('iframe[src*="youtube"],iframe[src*="bilibili"],.detail video[autoplay]').length,
      editable:document.querySelectorAll('.detail .editor,.detail .work-aside form,.detail textarea').length,
    }));
    verify(!info.activeMedia && !info.editable,'意外出现播放器或可写评分控件');
    issue(info.width === result.width && info.scrollWidth <= info.width + 1, label + ' 视口宽度不符或横向溢出');
    note(label,{path:path(await tab.url()),...info});
  };
  // Quick mode deliberately adds no pause or extra browser call before Back.
  // The comparison waits for observed geometry, never a fixed sleep.
  const beforeReturn = async () => {
    if (id>6 || result.returnTiming==='quick') return;
    const trace=returnTrace();
    let last,stable=0;
    try {
      await waitFor(async()=>{
        const state=await read(()=>({scrollY:Math.round(scrollY),maxScrollY:Math.max(0,document.documentElement.scrollHeight-innerHeight),
          top:Math.round(document.querySelector('main')?.getBoundingClientRect().top??0)}));
        trace.observe(state);
        stable=same(last,state)?stable+1:0;
        last=state;
        return stable>=4;
      },'详情页滚动和布局停稳',4800);
    } finally {
      note('详情页停稳后返回',{changes:trace.changes,stableReadings:stable});
    }
  };
  const activate = async (node,method='click') => {
    const action = await node.evaluate(el => ({
      tag:el.tagName,href:el.getAttribute('href'),target:el.getAttribute('target'),
      unsafe:!!el.closest('.video-stage,.editor,form[action],.work-aside,.cast-section'),
    }));
    verify(!action.unsafe && !action.target && ['A','BUTTON'].includes(action.tag),'不能点击播放器、编辑器或站外内容');
    if (action.tag === 'A') {
      verify(action.href,'链接没有目的地址');
      const dest = new URL(path(action.href),base);
      verify(dest.pathname === '/artists/'+slug || (dest.pathname === '/' && dest.searchParams.get('view') === 'works' &&
        dest.searchParams.get('work') === work),'目的地址不属于当前团体或作品');
    }
    if (method === 'focused') {
      verify((await geometry(node)).focused,'回车前焦点不在原入口');
      await key('Enter');
    } else if (method === 'pointer') {
      const point=await node.evaluate(el=>{
        const r=el.getBoundingClientRect();
        const x=Math.round((r.left+r.right)/2),y=Math.round((r.top+r.bottom)/2);
        const front=el.getRootNode()?.elementFromPoint?.(x,y);
        return {x,y,visible:x>0 && x<innerWidth && y>0 && y<innerHeight && (!front || el.contains(front))};
      });
      verify(point.visible,'原卡中心被遮挡或位于视口外');
      if (typeof tab.ax?.click==='function') await tab.ax.click([point.x,point.y]);
      else {
        verify(typeof tab.cua?.click==='function','浏览器未提供可用的视口坐标点击接口');
        await tab.cua.click({x:point.x,y:point.y});
      }
    } else if (method === 'keyboard') await node.press('Enter');
    else await node.click();
  };
  const fill = async (selector,value) => {
    const input = await unique(selector);
    await input.fill(value);
    await waitFor(async () => (await input.evaluate(n => n.value)) === value &&
      (new URL(await tab.url()).searchParams.get('q') ?? '') === value, '搜索词同步 ' + value);
  };
  const image = async (node,src,alt) => {
    const inspect = () => node.evaluate(el => {
      const img = el.matches('img') ? el : el.querySelector('img');
      return img && {src:img.getAttribute('src'),alt:img.alt,width:img.naturalWidth,height:img.naturalHeight,
        shown:img.getBoundingClientRect().width>0 && img.getBoundingClientRect().height>0 && getComputedStyle(img).visibility!=='hidden'};
    });
    let img = await inspect();
    if (img && (!img.width || !img.height)) {
      try { img = await waitFor(async () => {const r=await inspect();return r?.width && r.height && r;},'图片解码',4800); }
      catch { img = await inspect(); }
    }
    const ok = img?.src === src && img?.width>0 && img?.height>0 && img.shown && (!alt || img.alt.includes(alt));
    issue(ok,'图片、尺寸或说明不符 ' + src);
    return img;
  };
  const scrollViewport = async (before,pixels) => {
    const x=Math.round(result.width/2),y=Math.round(before.viewport/2);
    if (typeof tab.cua?.scroll==='function') {
      await tab.cua.scroll({x,y,scrollX:0,scrollY:pixels});
    } else if (Math.abs(pixels)<before.viewport/2) {
      // A whole AX page would hide the card during a small off-centre adjustment.
      await key(pixels<0?'ArrowUp':'ArrowDown');
    } else if (typeof tab.ax?.scroll==='function') {
      await tab.ax.scroll([x,y],pixels<0?'up':'down',1);
    } else await key(pixels<0?'PageUp':'PageDown');
  };
  // Focusing with a modifier alone lets the browser scroll a real control into
  // view before recording its position, without programmatic DOM changes.
  const prepare = async (node,focus=true) => {
    if (focus) await node.press('Shift');
    // Native focus, page navigation and PageDown may each start a smooth scroll.
    // Wait for the *end* of one motion before choosing the next direction. A
    // transient first intersection can otherwise queue a second full page.
    const positions=[];
    const settled = async () => {
      // On a freshly filtered KiiiKiii roster, native focus started scrolling
      // 240 ms after the first unchanged frame. Measure the departure only
      // after a quiet window, with the same viewport and document height.
      let anchor=await geometry(node),quietSince=Date.now(),stable=0;
      return waitFor(async () => {
        const now=await geometry(node);
        if (Math.abs(now.scrollY-anchor.scrollY)>1 || Math.abs(now.top-anchor.top)>1 ||
            now.maxScrollY!==anchor.maxScrollY || now.viewport!==anchor.viewport) {
          anchor=now;
          stable=0;
          quietSince=Date.now();
        } else stable++;
        return stable>=3 && Date.now()-quietSince>=350 && now;
      },'等待页面滚动停止',4800);
    };
    for (let n=0; n<12; n++) {
      const before=await settled();
      positions.push(before);
      if (before.inView && Math.abs(before.offset)<=before.viewport*0.46) return before;
      if (before.inView && positions.length>1 && positions.at(-2).scrollY===before.scrollY) return before;
      await scrollViewport(before,before.offset);
    }
    note('滚动定位失败',{positions});
    throw Error('原卡未稳定进入视口');
  };
  const restored = async (selector,before,strict=true) => {
    const node=await unique(selector);
    const trace=returnTrace();
    let after,stable=0;
    const checkGeometry=id>=9 && id<=17;
    try {
      after=await waitFor(async () => {
        const state=await geometry(node);
        trace.observe(state);
        const inPlace=state.inView && (!strict || (state.focused && Math.abs(state.scrollY-before.scrollY)<=4 &&
          (!checkGeometry || Math.abs(state.top-before.top)<=4)));
        stable=inPlace?stable+1:0;
        return stable>=(checkGeometry?4:id<=6?3:1) && state;
      },'原入口焦点和位置',strict?3800:1500);
    } catch { after=await geometry(node); }
    trace.observe(after);
    note('返回原入口',{selector,before,after,strict,stableReadings:stable,changes:trace.changes});
    if (strict) {
      issue(after.focused,'返回时焦点未落回原入口');
      issue(after.inView && Math.abs(after.scrollY-before.scrollY)<=4,'返回后原入口不在视口或滚动位置偏移超过 4 像素');
      if (id<=6) issue(stable>=3,'目录入口未连续三次恢复焦点和位置');
      if (checkGeometry) {
        issue(Math.abs(after.top-before.top)<=4,'原入口顶边偏移超过 4 像素');
        if (after.focused && after.inView && Math.abs(after.scrollY-before.scrollY)<=4 &&
          Math.abs(after.top-before.top)<=4) issue(stable>=4,'未连续四次确认原入口焦点和位置');
      }
    }
  };
  // Browser Back can update the URL before the filtered roster is mounted.
  // Count, focus and geometry must describe the same DOM observation.
  const restoredMember = async (selector,before) => {
    let pending=0,stable=0,last;
    const trace=returnTrace();
    const sample = async () => {
      const state=await tab.playwright.evaluate(rule=>{
        const nodes=document.querySelectorAll(rule);
        const page={count:nodes.length,scrollY:Math.round(scrollY),maxScrollY:Math.max(0,document.documentElement.scrollHeight-innerHeight)};
        if (nodes.length!==1) return page;
        const node=nodes[0],rect=node.getBoundingClientRect();
        return {...page,top:Math.round(rect.top),height:Math.round(rect.height),
          viewport:innerHeight,offset:Math.round((rect.top+rect.bottom-innerHeight)/2),
          inView:rect.width>0 && rect.height>0 && rect.bottom>0 && rect.top<innerHeight && rect.right>0 &&
            rect.left<innerWidth && getComputedStyle(node).visibility==='visible',
          focused:node===document.activeElement,rosterSize:document.querySelectorAll('[data-artist-member-trigger]').length};
      },selector);
      last=state;
      trace.observe(state);
      if (!state.count) pending++;
      verify(state.count<=1,'返回时成员入口重复，实际匹配 '+state.count+' 个 '+selector);
      return state;
    };
    try {
      await waitFor(async()=>(await sample()).count===1,'成员原卡出现 '+selector);
      await waitFor(async()=>{
        const state=await sample();
        const exact=state.count===1 && state.inView && state.focused && Math.abs(state.scrollY-before.scrollY)<=4 &&
          (id!==2 || state.rosterSize===1);
        stable=exact?stable+1:0;
        return stable>=3;
      },'唯一成员原卡连续三次恢复焦点和滚动位置',3800);
    } finally {
      note('返回原入口',{selector,before,after:last,strict:true,stableReadings:stable,missingReadings:pending,changes:trace.changes});
    }
  };
  const detail = async (mode,targetVideo) => {
    step('核对' + (mode==='stage'?'舞台':'MV') + '版本和评分对象');
    await unique('.detail[data-work-id="'+work+'"] #'+mode+'-tab[aria-selected="true"]');
    await visible('.detail .work-score');
    const state = await read(() => {
      const detail=document.querySelector('.detail');
      const text=sel=>detail.querySelector(sel)?.textContent.trim() ?? '';
      const members=detail.querySelector('.cast-section');
      return {title:text('.music-work-title h1'),heading:text('.music-work-title p'),
        caption:text('.video-caption span'),source:detail.querySelector('.video-caption a')?.getAttribute('href') || '',
        channel:text('.stage-source p'),score:text('.work-score span'),value:text('.work-score strong'),
        scope:text('.work-score small'),poster:detail.querySelector('.video-stage img')?.getAttribute('src') || '',
        members:members && !members.hidden && members.getBoundingClientRect().height>0 ?
          [...members.querySelectorAll('[data-photo-member]')].map(card=>card.dataset.photoMember):[]};
    });
    const url = new URL(await tab.url());
    note('站内作品详情',{mode,work,targetVideo,...state});
    verify(url.origin===base && url.pathname==='/' && url.searchParams.get('work')===work &&
      (url.searchParams.get('video') || 'mv')===mode && normal(state.title)===song,'打开了其他作品或版本');
    const sourceId = youtubeId(state.source);
    issue(sourceId ? sourceId === targetVideo : state.poster.includes(targetVideo),'视频 ID 和对照不一致');
    issue(state.poster.includes(targetVideo),'详情封面与视频 ID 不符');
    if (mode==='stage') {
      const [,channel,date,title] = stageInfo[id];
      issue(state.channel.includes(channel) && state.caption.includes(title) && state.heading.includes(date),
        '舞台频道、标题或日期不符');
      issue(state.score==='整体舞台分' && state.value==='未评分' && state.scope==='对应当前舞台视频' && !state.members.length,
        '未正确显示当前舞台的整体分或错误露出成员评分');
      if (id===18) issue(/엠카운트다운|M COUNTDOWN/i.test(state.caption) && state.caption.includes('230907'),
        'M COUNTDOWN 节目或场次不符');
    } else {
      issue(state.score==='MV 分数' && state.value==='未评分','MV 评分对象或匿名状态不符');
      if (id===16 || id===18) {
        issue(state.members.length===6 && new Set(state.members).size===6,'切回 MV 后没有恢复六名成员');
      }
    }
    await inspectPage('作品页');
    await shot(mode);
    return url;
  };
  const openWork = async (selector,mode,targetVideo,{toggle=false,focus=false,keyboard=false}={}) => {
    step('从原入口打开 ' + song);
    const node = await unique(selector), origin = await tab.url();
    const stageReturn=id===16 || id===17;
    const timelineReturn=id>=9 && id<=15;
    const checkGeometry=stageReturn || timelineReturn;
    let before = await prepare(node);
    if (checkGeometry && Math.abs(before.offset)<24 && (stageReturn || before.maxScrollY>=64)) {
      // Starting at the center makes a forced recenter undetectable.
      await scrollViewport(before,before.scrollY>=72?-64:64);
      before=await prepare(node,false);
    }
    if (checkGeometry) verify(before.focused && (Math.abs(before.offset)>=24 || (timelineReturn && before.maxScrollY<64)),'需从真实焦点位置打开作品，长页原入口须偏离中心');
    const href = await node.evaluate(n=>n.getAttribute('href'));
    if (href) {
      const target=new URL(path(href),base);
      verify(target.searchParams.get('work')===work && (target.searchParams.get('video') || 'mv')===mode &&
        path(target.searchParams.get('returnTo'))===path(origin),'原入口的作品、版本或返回地址不符');
    }
    // Locator.press may recenter an already focused timeline link just
    // before dispatch. Keep it as an explicit reproduction option.
    const method=stageReturn?result.stageActivation:timelineReturn?result.timelineActivation:
      id<=6 && result.directoryActivation!=='original'?result.directoryActivation:keyboard?'keyboard':'click';
    await shot(mode+'-entry');
    if (checkGeometry) {
      const atActivation=await geometry(node);
      verify(atActivation.focused && Math.abs(atActivation.top-before.top)<=4 && Math.abs(atActivation.scrollY-before.scrollY)<=4,
        '截取原入口期间位置或焦点变化');
      before=atActivation;
    }
    note('离开原入口',{selector,origin:path(origin),href,before,method});
    await activate(node,method);
    const url=await detail(mode,targetVideo);
    issue(path(url.searchParams.get('returnTo'))===path(origin),'作品页返回地址丢失');
    if (toggle) {
      step('切回 MV 并核对成员区');
      await activate(await unique('.detail #mv-tab'));
      await detail('mv',stageInfo[id][0]);
    }
    step('返回 ' + path(origin));
    await beforeReturn();
    await activate(await unique('.detail > button.back'));
    await waitRoute(origin);
    await restored(selector,before,focus);
    await inspectPage('返回后');
  };

  async function rosterJourney() {
    step('核对成员名录和中文姓名');
    await visible(memberTrigger);
    const members = roster[slug];
    const expectedIds = members.map(m=>m[0]).concat(id===1?[jinni[0]]:[]);
    const currentIds = () => read(() => [...document.querySelectorAll('[data-artist-member-trigger]')]
      .map(n => n.dataset.artistMemberTrigger));
    const initial = await currentIds();
    verify(same([...initial].sort(),[...expectedIds].sort()),'在团和历史成员名单与核对记录不符');
    const photo = ([,stage]) => stage==='JINNI' ? historyPhoto : slug==='kiiikiii' ?
      '/artist/kiiikiii/portraits/'+stage.toLowerCase()+'.jpg' : '/artist/'+slug+'/'+stage.toLowerCase()+'.webp';
    const evidence=[];
    for (const person of members) {
      const [member,stage,cn] = person;
      const node = await unique(memberButton(member));
      const row = await node.evaluate(n=>({name:n.innerText,alt:n.querySelector('img')?.alt,
        active:!!n.closest('.nx-roster,.kk-roster')}));
      issue(row.name.includes(stage) && row.name.includes(cn) && row.name.includes('在团') && row.active,
        '缺少现役身份或姓名 ' + stage);
      if (id===3) issue(row.alt?.includes('日本官网'),'日本官网出处不符 '+stage);
      if (!(await geometry(node)).inView) await prepare(node);
      evidence.push({member,stage,cn,...row,image:await image(node,photo(person),stage)});
    }
    if (id===1) {
      const former = await unique(memberButton(jinni[0]));
      const separate = await former.evaluate(n=>!n.closest('.nx-roster') && n.innerText.includes('历史档案'));
      issue(separate,'历史成员未与六位在团成员分开');
    }
    note('成员名单',{ids:initial,photos:evidence});
    if (id===2) {
      step('按 LEESOL 搜索成员');
      await fill(memberSearch,'LEESOL');
      await waitFor(async()=>same(await currentIds(),[members[1][0]]),'只保留 LEESOL');
    }
    for (const person of id===1?[members[0],jinni]:[members[id===2?1:0]]) {
      const [member,stage,cn] = person;
      step('打开 '+stage+' 的照片与资料');
      const selector = memberButton(member);
      const card = await unique(selector), before = await prepare(card), origin = await tab.url();
      const method=result.directoryActivation!=='original'?result.directoryActivation:id===3?'keyboard':'click';
      note('离开成员名录',{selector,origin:path(origin),before,method});
      await activate(card,method);
      const destination = new URL(origin);
      destination.searchParams.set('member',member);
      await waitRoute(destination);
      await visible('main [data-member-module="identity"], main [data-member-layout]');
      const detail = await read(()=>({
        name:document.querySelector('main h1')?.textContent,
        text:document.querySelector('main')?.innerText.slice(0,520),
        profile:document.querySelector('main a[href*="view=members"]')?.getAttribute('href'),
      }));
      const img = await image(locator('main figure img').first(),photo(person),stage);
      const identity = stage==='JINNI' ? '已离团' : '在团';
      issue(detail.name?.includes(cn) && detail.text?.includes(stage) && detail.text.includes(identity) &&
        new URL(detail.profile,base).searchParams.get('member')===member,'成员姓名、身份或个人档案链接不符 '+stage);
      if (stage==='JINNI') issue(detail.text?.includes('历史成员') && detail.text.includes('O.O'),'历史时期影像未标明');
      note('本人信息',{member,stage,identity,heading:detail.name,profile:detail.profile,img});
      await inspectPage('成员详情');
      await shot(stage);
      step('浏览器返回 '+stage+' 原卡');
      await beforeReturn();
      await tab.back();
      await waitRoute(origin);
      await restoredMember(selector,before);
    }
    if (id===2) {
      step('无结果及清空后恢复五人');
      issue(await (await unique(memberSearch)).evaluate(n=>n.value==='LEESOL'),'返回后丢失成员搜索词');
      await fill(memberSearch,'no-such-idol-408');
      const empty = await unique('main .kk-empty button');
      verify((await currentIds()).length===0 && await read(()=>document.querySelector('.kk-empty')
        .innerText.includes('没有符合条件的成员')),'成员空结果不明确');
      await shot('no-results');
      await activate(empty);
      await waitFor(async()=>same(await currentIds(),initial),'恢复完整五人名单');
      issue(await (await unique(memberSearch)).evaluate(n=>!n.value) &&
        !new URL(await tab.url()).searchParams.has('q'),'没有清空搜索词');
      note('清空名单搜索',{restored:initial.length});
    }
  }

  async function directoryJourney() {
    const search = await unique(workSearch);
    const links = () => tab.playwright.evaluate(rule=>[...document.querySelectorAll(rule)].map(a=>({
      href:a.getAttribute('href'),title:a.querySelector('h3')?.textContent,photo:a.querySelector('img')?.getAttribute('src'),
    })),cardLink);
    const inventory = rows => rows.map(row=>new URL(row.href,base).searchParams.get('work'));
    const rank = async (format,index) => {
      step('选择目录筛选 '+format);
      const button = await unique(formatControl(index));
      await activate(button);
      await waitFor(async()=>await button.evaluate(n=>n.getAttribute('aria-pressed')==='true') &&
        (new URL(await tab.url()).searchParams.get('format') || 'all')===format,'筛选地址 '+format);
    };
    const original = await links();
    verify(original.length>1 && (await search.evaluate(n=>!n.value)) &&
      await (await unique(formatControl(1))).evaluate(n=>n.getAttribute('aria-pressed')==='true'),'默认目录缺少作品或带入了筛选');
    const first = new URL(original[0].href,base);
    issue(first.origin===base && first.searchParams.get('view')==='works' && !first.searchParams.get('video') &&
      path(first.searchParams.get('returnTo'))===path(task.path),'默认第一张卡片未指向同团 MV');
    note('默认目录',{count:original.length,first:original[0]});
    const checkCard = async (mode,targetVideo) => {
      step('检查 '+mode+' 搜索首卡');
      const rows = await links();
      const first = rows[0];
      verify(rows.length===1 && inventory(rows)[0]===work,'搜索后首张卡片与作品不符');
      const target = new URL(first.href,base);
      const entry = await unique(cardLink);
      const source = mode==='mv'?'/artist/mv-identity-20261025/covers/'+targetVideo+'.jpg':
        '/artist/stage-video-previews/'+targetVideo+'.webp';
      const cover = await image(entry,source);
      const hasSong = await entry.evaluate(n=>n.innerText);
      issue(target.origin===base && target.searchParams.get('view')==='works' &&
        (target.searchParams.get('video')||'mv')===mode && path(target.searchParams.get('returnTo'))===path(await tab.url()) &&
        hasSong.includes(song),'首链接、歌曲或返回地址不符');
      note('搜索与首卡',{mode,first,cover});
    };
    await rank('mv',2);
    await fill(workSearch,song);
    await checkCard('mv',stageInfo[id][0]);
    await fill(workSearch,'');
    await rank('stage',3);
    const unfiltered = inventory(await links());
    verify(unfiltered.includes(work),'完整舞台目录缺少目标作品');
    await fill(workSearch,song);
    await checkCard('stage',video);
    await openWork(selectedStage(work),'stage',video,{focus:true,keyboard:true});
    step('检查舞台筛选、搜索词及清空结果');
    issue(await (await unique(workSearch)).evaluate(n=>n.value)===song &&
      await (await unique(formatControl(3))).evaluate(n=>n.getAttribute('aria-pressed')==='true'),'舞台筛选或搜索词没有恢复');
    await fill(workSearch,'');
    await waitFor(async()=>same(inventory(await links()),unfiltered),'清空搜索后恢复舞台目录');
    await rank('all',1);
    await waitFor(async()=>same(inventory(await links()),inventory(original)),'清空筛选后恢复完整原目录');
    note('恢复目录',{stages:unfiltered.length,all:original.length});
  }

  async function releaseJourney() {
    const debut = id===7;
    const title = debut?'UNCUT GEM':'Things we love : H';
    const date = debut?'2025-03-24':'2025-04-28';
    const cover = debut?'/artist/kiiikiii/cover-uncut-gem.webp':'/artist/hitgs/review-20261024/album-4118440.jpg';
    const selector = debut?'[data-artist-release-trigger="uncut-gem"]':'button.hg-release:has(img[src="'+cover+'"])';
    const cardRule = debut?'[data-artist-release-trigger]':'button.hg-release';
    const listCount = await (await visible(cardRule)).count();
    if (debut) {
      step('搜索 UNCUT');
      await fill(releaseSearch,'UNCUT');
      verify(await locator(cardRule).count()===1,'发行筛选未定位唯一 UNCUT GEM');
    }
    step('打开 '+title);
    const list = await tab.url(), card = await unique(selector);
    const cardText=await card.evaluate(n=>n.innerText);
    verify(cardText.includes(title) && cardText.includes(date),'发行卡标题或日期不符');
    await prepare(card);
    note('发行卡片',{title,date,listCount,image:await image(card,cover)});
    await activate(card);
    const release = debut?'.kk-release-detail':'.hg-release-detail';
    const section = await unique(release);
    const facts = await section.evaluate(n=>({title:n.querySelector('h1')?.textContent,text:n.innerText}));
    const current = new URL(await tab.url());
    verify(current.searchParams.get('release')===(debut?'uncut-gem':'hitgs:things-we-love-h') &&
      facts.title===title && facts.text.includes(date),'发行明细标题、日期或地址不符');
    if (debut) issue(current.searchParams.get('q')==='UNCUT','发行详情丢失搜索词');
    const zoom = await unique(debut?'button.kk-cover-zoom':'button[aria-label="查看发行封面原图"]');
    note('发行详情',{title,date,path:path(current),cover:await image(zoom,cover,title)});
    await inspectPage('发行页');
    if (debut) {
      step('对照四个 MV 的封面、作品和公开日期');
      const links=await visible(cardLink);
      verify(await links.count()===releaseVideos.length,'发行页相关影像不等于四支');
      for (const [sourceWork,songName,mv,published] of releaseVideos) {
        const card=await unique('article.kk-work > a[href*="work='+sourceWork+'"]:first-child');
        const ref=await card.evaluate(n=>({text:n.innerText,href:n.getAttribute('href')}));
        const route=new URL(path(ref.href),base);
        issue(route.searchParams.get('work')===sourceWork && !route.searchParams.get('video') &&
          path(route.searchParams.get('returnTo'))===path(current) && ref.text.includes(songName) &&
          ref.text.includes(published),'MV 来源、名称或公开日期不符 '+songName);
        await prepare(card);
        note('关联 MV',{sourceWork,song:songName,published,mv,href:ref.href,
          cover:await image(card,'/artist/mv-identity-20261025/covers/'+mv+'.jpg')});
      }
      await openWork('article.kk-work > a[href*="work='+work+'"]:first-child','mv',video);
      step('发行详情返回搜索结果');
      await activate(await unique('main a.kk-back'));
      await waitRoute(list);
      await unique(selector);
      issue(await locator(cardRule).count()===1 && await (await unique(releaseSearch)).evaluate(n=>n.value==='UNCUT'),
        '返回后没有恢复 UNCUT 搜索结果');
      await fill(releaseSearch,'');
    } else {
      step('检查两首曲目与封面原图');
      const tracks=await read(()=>[...document.querySelectorAll('.hg-tracklist li')].map(n=>n.textContent.trim()));
      issue(same(tracks,['SOURPATCH','Never Be Me']),'曲目或顺序不符');
      await activate(zoom);
      const dialog=await unique(albumDialog);
      const full=await image(dialog,cover);
      issue(await dialog.evaluate(n=>n.innerText.includes('Things we love : H')),'原图图注不符');
      note('封面原图和曲目',{tracks,full});
      await shot('cover');
      await key('Escape');
      await waitFor(async()=>!await locator(albumDialog).count(),'关闭发行封面原图');
      for (const [mode,target] of [['mv',video],['stage','u3JdjjRWKjM']]) {
        const link='a.hg-video[data-video-id="'+target+'"]';
        const entry=await unique(link);
        await prepare(entry);
        note('关联影像',{mode,target,cover:await image(entry,'/artist/hitgs/review-20261024/video-'+target+'.jpg')});
        await openWork(link,mode,target);
        await unique(release);
      }
      step('返回 HITGS 发行目录');
      await activate(await unique('main button.hg-back'));
      await waitRoute(list);
    }
    await waitFor(async()=>await locator(cardRule).count()===listCount,'恢复完整发行目录');
    note('返回发行目录',{listCount});
  }

  async function timelineJourney() {
    step('时间轴日期、标题、出处与换行');
    const expected=task.timeline;
    const host=await unique(timelineRoot);
    verify(await host.evaluate(n=>n.dataset.timelineHost)===expected.groupId,'时间轴团体身份不符');
    for (const report of expected.reports) {
      const selector='[data-reported-timeline="'+slug+'"] [data-reported-record="'+report.eventId+'"]';
      const article=await unique(selector);
      const links=locator(selector+' .at-references a[href]');
      verify(await links.count()===report.sources.length,'报道来源数量不符 '+report.eventId);
      for (let i=0;i<report.sources.length;i++) {
        const link=links.nth(i);
        const position=await prepare(link);
        const actual=await link.evaluate(a=>({href:a.getAttribute('href'),label:a.innerText.trim(),
          visible:getComputedStyle(a).visibility==='visible' && a.getBoundingClientRect().width>0,
          safe:a.target==='_blank' && a.relList.contains('noopener') && a.relList.contains('noreferrer')}));
        const source=report.sources[i];
        issue(actual.href===source.url && actual.label===source.label+' ↗' && actual.safe &&
          actual.visible && position.inView && position.focused,'报道来源地址、名称、焦点或安全属性不符 '+report.eventId);
        note('报道来源',{event:report.eventId,...actual,position});
      }
      const detail=await article.evaluate(n=>({date:n.querySelector('time')?.getAttribute('datetime')??null,
        title:n.querySelector('h3')?.textContent}));
      issue(detail.date===report.recordDate && detail.title===report.title,'报道日期或标题不符 '+report.eventId);
      await shot('reported-sources');
    }
    const layout=await read(()=>{
      const axis=document.querySelector('[data-timeline-host][data-timeline-ready="true"] .artist-timeline');
      const rows=[...axis.querySelectorAll('[data-timeline-event-id]')];
      const standard=rows.filter(row=>!row.hasAttribute('data-reported-record'));
      const wraps=[],clipped=[];
      for (const el of rows) {
        for (const item of el.querySelectorAll('h3,.at-references > *,a[href^="http"]')) {
          const r=item.getBoundingClientRect();
          const text=item.textContent.trim();
          if (r.width<=0 || r.height<=0 || getComputedStyle(item).visibility!=='visible' ||
            r.left < -1 || r.right > innerWidth+1 || (item.clientWidth && item.scrollWidth>item.clientWidth+1) ||
            (item.clientHeight && item.scrollHeight>item.clientHeight+1)) clipped.push(text);
          if (r.height>Number.parseFloat(getComputedStyle(item).lineHeight)*1.7) wraps.push(text);
        }
      }
      return {events:standard.map(n=>n.dataset.timelineEventId).sort(),wraps,clipped,
        reports:rows.filter(n=>n.hasAttribute('data-reported-record')).map(n=>n.dataset.reportedRecord),
        controls:axis.querySelectorAll('details,.at-sources,.at-filters,select,button[aria-pressed]').length,
        links:standard.flatMap(n=>[...n.querySelectorAll('a[href^="http"]')].map(a=>({
          event:n.dataset.timelineEventId,href:a.getAttribute('href'),visible:a.getBoundingClientRect().height>0})))};
    });
    issue(same(layout.events,expected.ids),'时间轴事件数量或身份变化');
    issue(same(layout.reports,expected.reports.map(row=>row.eventId)),'报道与目录记录缺失或身份不符');
    issue(!layout.controls,'单轴页面出现旧核验区、分类或排序控件');
    issue(!layout.clipped.length,'存在长标题、来源或关联链接截断');
    issue(layout.links.every(link=>link.visible && expected.evidence[link.event]?.some(s=>s.url===link.href)),
      '事件卡出现隐藏或不属于该事件的外部链接');
    note('时间轴来源范围',{canonicalEvents:layout.events.length,sourceRecords:expected.sourceCount,
      externalLinks:layout.links.length,reportedEvents:layout.reports,reportedSources:expected.reports.flatMap(r=>r.sources).length,
      wrapped:layout.wraps,clipped:layout.clipped,controls:layout.controls});
    if (id===0) return;
    const event=await unique('.at-event[data-timeline-event-id="'+task.event+'"]');
    const row=await event.evaluate(n=>({
      date:n.querySelector('time')?.getAttribute('datetime') || n.querySelector('time')?.getAttribute('dateTime'),
      title:n.querySelector('h3')?.textContent,
    }));
    issue(row.title===expected.title && row.date===expected.date,'事件标题或日期不匹配');
    const links=layout.links.filter(link=>link.event===task.event);
    note('时间轴对照',{event:task.event,count:layout.events.length,...row,links,references:expected.sources,
      sourceDisplay:links.length?'事件卡可见来源':'普通事件卡仅展示日期、事件与关联，来源核对本地记录',
      wrapped:layout.wraps,clipped:layout.clipped});
    const selector='[data-timeline-event-trigger="'+task.event+'"][data-timeline-target-kind="work"]'+
      '[data-timeline-target-id="'+work+'"]';
    const trigger=await unique(selector);
    verify(normal(await trigger.evaluate(n=>n.textContent))===song,'事件指向错误的作品');
    await openWork(selector,'mv',video,{focus:true,keyboard:true});
    await visible(timelineRoot);
  }

  async function stageJourney() {
    if (id===16) {
      const selector='[data-work-key="'+work+'-stage-'+video+'"] > a[href*="video=stage"]';
      const entry=await unique(selector);
      const label=await entry.evaluate(a=>a.innerText);
      issue(label.includes(song),'ifeye 舞台卡名与版本不符');
      note('ifeye 舞台卡',{label});
      await openWork(selector,'stage',video,{toggle:true,focus:true});
    } else if (id===17) {
      const primary='.oy-film a[data-film-primary="onsite"]';
      const photo='/artist/oddyouth/review-20261024/video-'+video+'.jpg';
      const button=await unique(primary);
      const identity=await read(()=>({title:document.querySelector('main h1')?.textContent,
        version:document.querySelector('main')?.innerText,source:document.querySelector('.oy-film-links a')?.getAttribute('href')}));
      issue(identity.title===song && identity.version.includes('官方 Performance Video') &&
        identity.version.includes('2024-11-07') && youtubeId(identity.source)===video,'团内影像版本不符');
      note('团内表演版',{title:identity.title,source:identity.source,image:await image(button,photo)});
      await openWork(primary,'stage',video,{focus:true});
      await shot('media-restored');
      await unique(primary);
      step('返回原影像并检查四条纯资料演出');
      await activate(await unique('a.oy-back'));
      const list='/artists/oddyouth?section=works&format=stage';
      await waitRoute(list);
      verify(await (await visible('article.oy-video > a.oy-video-image')).count()===6,'舞台合集数量变化');
      for (const ref of stageReferences) {
        const link=await unique('article.oy-video > a.oy-video-image[href*="media=video-'+ref+'"]');
        await activate(link);
        await waitRoute(list+'&media=video-'+ref);
        const source=await unique('.oy-film [data-film-primary]');
        const mode=await source.evaluate(a=>({kind:a.dataset.filmPrimary,video:a.dataset.filmVideo,
          dialog:a.getAttribute('aria-haspopup'),href:document.querySelector('.oy-film-links a[href*="youtube.com/watch"]')?.getAttribute('href')}));
        const extra=await read(()=>({
          rating:document.querySelectorAll('main [data-film-primary="onsite"],main a[href*="view=works"],main form,main textarea').length,
          text:document.querySelector('main')?.innerText,
        }));
        note('纯资料演出',{ref,...mode,internalActions:extra.rating});
        issue(mode.kind==='view-only' && mode.dialog==='dialog' && mode.video===ref && youtubeId(mode.href)===ref && !extra.rating &&
          extra.text.includes('仅供观看，不计入评分') && !extra.text.includes('舞台评分：'),
          '纯资料演出出现站内评分或原片不符 '+ref);
        await activate(await unique('a.oy-back'));
        await waitRoute(list);
      }
    } else {
      const selector=selectedStage(work);
      const entry=await unique(selector);
      const text=await entry.evaluate(n=>n.innerText);
      issue(text.includes('Mnet') && text.includes('EP.813') && text.includes('2023-09-07'),'节目名、场次或日期不符');
      await prepare(entry);
      note('M COUNTDOWN EP.813',{text,cover:await image(entry,'/artist/stage-video-previews/'+video+'.webp')});
      await openWork(selector,'stage',video,{toggle:true});
    }
  }

  step('打开 '+task.path);
  await tab.goto(new URL(path(task.path),base).href);
  await waitRoute(task.path);
  if (id===0) await timelineJourney();
  else if (id<=3) await rosterJourney();
  else if (id<=6) await directoryJourney();
  else if (id<=8) await releaseJourney();
  else if (id<=15) await timelineJourney();
  else await stageJourney();
  step('检查最终页面');
  await inspectPage('完成操作');
  await shot('return');
}

async function failureEvidence(controls,base,directory,result,error) {
  result.failures.push({step:result.step,reason:String(error?.message ?? error).slice(0,650)});
  try {
    result.path=publicRoute(base,await controls.tab.url());
    result.page=await controls.read(()=>({
      width:innerWidth,height:innerHeight,scrollY:Math.round(scrollY),scrollWidth:document.documentElement.scrollWidth,
      headings:[...document.querySelectorAll('h1,h2')].slice(0,6).map(n=>n.textContent.trim().slice(0,90)),
      focus:{tag:document.activeElement?.tagName,role:document.activeElement?.getAttribute('role'),
        label:document.activeElement?.getAttribute('aria-label') || document.activeElement?.innerText?.slice(0,85)},
      alerts:[...document.querySelectorAll('[role="alert"]')].map(n=>n.textContent.trim().slice(0,130)).slice(0,4),
    }));
    await controls.screenshot(directory,fileName(result.id,result.width)+'-failure');
  } catch (diagnostic) { result.diagnosticError=String(diagnostic).slice(0,200); }
}

export async function run(iab,directory,options={}) {
  return runTasks(iab,directory,await plan(),options);
}

// Positive control for actual source links, separate from the 18 design cases.
export async function runSourceCheck(iab,directory,options={}) {
  const timeline=await timelineBaseline('atheart',9,21,1);
  verify(timeline.reports.length===1 && timeline.reports[0].eventId==='e-atheart-aurora-second-hiatus-announcement' &&
    timeline.reports[0].sources.length===2,'AtHeart 双来源对照记录变化');
  return runTasks(iab,directory,[{id:0,slug:'atheart',kind:'报道与目录记录',candidate:'Aurora 官方公告及转载报道',
    path:'/artists/atheart?section=updates',timeline}],{...options,scenes:[0]});
}

async function runTasks(iab,directory,tasks,{origin=defaultOrigin,scenes,widths=[390,1440],height=900,resume=false,
  stageActivation='focused',directoryActivation='focused',timelineActivation='focused',returnTiming='quick'}) {
  verify(typeof directory==='string' && directory.trim(),'请提供独立的本地验收输出目录');
  const base=localOrigin(origin);
  verify(['focused','pointer','locator'].includes(stageActivation),'舞台入口仅支持 focused、pointer 或 locator');
  verify(['original','focused','pointer'].includes(directoryActivation),'目录入口仅支持 original、focused 或 pointer');
  verify(['keyboard','focused','pointer'].includes(timelineActivation),'时间轴入口仅支持 keyboard、focused 或 pointer');
  verify(['quick','settled'].includes(returnTiming),'返回方式仅支持 quick 或 settled');
  const selected=scenes ?? tasks.map(t=>t.id);
  verify(Array.isArray(selected) && selected.length && new Set(selected).size===selected.length &&
    selected.every(n=>Number.isSafeInteger(n) && tasks.some(t=>t.id===n)),'场景号应为 1 到 18 的不重复整数数组');
  verify(Array.isArray(widths) && widths.length && new Set(widths).size===widths.length &&
    widths.every(n=>Number.isSafeInteger(n) && n>=280 && n<=5000) &&
    Number.isSafeInteger(height) && height>=500 && height<=3000,'视口宽高无效');
  const cases=[];
  const report={base,directory,version:6,scenes:selected,widths,height,stageActivation,directoryActivation,timelineActivation,returnTiming,total:selected.length*widths.length,
    scope:'本机匿名页面、公开资料及实际导航，不播放视频，不输入评分',cases};
  const update=async()=>{
    report.completed=cases.length;
    report.passed=cases.filter(row=>row.status==='passed').length;
    report.failed=cases.filter(row=>row.status==='failed').length;
    report.partial=cases.filter(row=>row.status==='partial').length;
    report.status=report.fatal?'failed':report.completed<report.total?'running':report.failed?'failed':report.partial?'partial':'passed';
    await saveResult(directory,selected[0]===0?'timeline-source-results.json':'artist-screen-results.json',report);
  };
  try {
    await withTab(iab,async controls=>{
      report.session=await anonymousSession(controls,base);
      for (const width of widths) {
        await controls.resize(width,height);
        for (const id of selected) {
          const task=tasks.find(t=>t.id===id);
          const name=fileName(id,width)+'.json';
          const result={id,slug:task.slug,kind:task.kind,candidate:task.candidate,width,height,
            version:report.version,base,session:report.session,stageActivation,directoryActivation,timelineActivation,returnTiming,checks:[],failures:[],unavailable:[]};
          if (resume) {
            let prior;
            try { prior=JSON.parse(await readFile(join(directory,name),'utf8')); }
            catch(error) { if (error.code!=='ENOENT') throw error; }
            if (prior) {
              verify(['id','slug','candidate','width','height','version','base','session','stageActivation','directoryActivation','timelineActivation','returnTiming'].every(k=>prior[k]===result[k]),
                '匿名服务、场景或视口已变化，请使用独立目录');
              if (prior.status==='passed' && prior.checks?.length && !prior.failures.length && !prior.unavailable.length) {
                cases.push({...prior,resumed:true});
                await update();
                continue;
              }
            }
          }
          result.step='打开场景';
          try { await checkScene(controls,base,task,result,directory); }
          catch(error) { await failureEvidence(controls,base,directory,result,error); }
          result.status=result.failures.length?'failed':result.unavailable.length?'partial':'passed';
          await saveResult(directory,name,result);
          cases.push(result);
          await update();
        }
      }
    });
  } catch(error) {
    report.fatal=String(error?.message ?? error).slice(0,650);
  }
  await update();
  const {cases:rows,...summary}=report;
  return {...summary,issues:rows.filter(r=>r.status!=='passed').map(({id,width,failures,unavailable})=>
    ({id,width,failures,unavailable}))};
}
