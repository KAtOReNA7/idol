// Reuse the CSS selectors from mixed-media-routes.cjs in the local frame and in
// a Codex in-app browser tab on the real site. The observer only reads the page.
function observeGroupOrder(anchor, spec, frameView) {
  const root = anchor.getRootNode();
  const visible = element => {
    const rect = element.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0) || element.closest('[hidden]')) return false;
    const style = element.ownerDocument.defaultView?.getComputedStyle?.(element);
    return !style || (style.visibility === 'visible' && style.display !== 'none');
  };
  const matches = selector => Array.from(root.querySelectorAll(selector)).filter(visible);
  const rect = element => {
    if (!element) return null;
    const r = element.getBoundingClientRect();
    return {x:Math.round(r.left + (frameView?.x ?? scrollX)),y:Math.round(r.top + (frameView?.y ?? scrollY)),
      bottom:Math.round(r.bottom + (frameView?.y ?? scrollY))};
  };
  const byPosition = (a,b) => Math.abs(a.y-b.y) <= 1 ? a.x-b.x : a.y-b.y;
  const earliest = cards => cards.map(rect).sort(byPosition)[0] || null;
  const videoCards = matches(spec.video);
  const albumCards = matches(spec.album);
  const mv = earliest(videoCards);
  const album = earliest(albumCards);
  const cards = matches(spec.video + ', ' + spec.album);
  const docOrder = mv && album ? cards.indexOf(videoCards[0]) < cards.indexOf(albumCards[0]) : null;
  const focusSelector = 'a[href],button,[role="link"][tabindex],[role="button"][tabindex]';
  const canFocus = control => Boolean(control && visible(control) && control.matches(focusSelector) &&
    !control.closest('[inert],[aria-hidden="true"],[aria-disabled="true"],[disabled]') &&
    Number(control.getAttribute('tabindex')) >= 0);
  const focusTarget = element => element && (element.closest(focusSelector) ||
    Array.from(element.querySelectorAll(focusSelector)).find(visible));
  const controls = Array.from(root.querySelectorAll(focusSelector));
  const beforeByKeyboard = (first, second) => {
    if (!canFocus(first) || !canFocus(second)) return null;
    const a = Number(first.getAttribute('tabindex'));
    const b = Number(second.getAttribute('tabindex'));
    return a === b ? controls.indexOf(first) < controls.indexOf(second) : a > 0 && (!b || a < b);
  };
  const mvFocus = focusTarget(videoCards[0]);
  const albumFocus = focusTarget(albumCards[0]);
  const focusOrder = beforeByKeyboard(mvFocus, albumFocus);
  // Seven home designs list a featured action before a second selector for
  // their main grid. The grid cannot stand in for a missing featured action.
  const hasLead = selector => spec.view !== 'home' || !selector.includes(', ') ||
    matches(selector.split(', ')[0]).some(el => canFocus(focusTarget(el)));
  const firstActions = (spec.mode === 'album' || (canFocus(mvFocus) && hasLead(spec.video))) &&
    (spec.mode === 'video' || (canFocus(albumFocus) && hasLead(spec.album)));
  // An absent menu must not count as a passing pair. These are the designs
  // with separate MV and release links, including native and one-kind views.
  const navRequired = spec.view === 'home'
    ? ['atheart','cherrybullet','everglow','fromis9','hitgs','ifeye','izone','rocketpunch','udtt','vcha','vvup','weeekly'].includes(spec.slug)
    : ['adya','bewave','billlie','candyshop','geenius','genblue','ifeye','izna','newjeans','oddyouth','spia','tracer','udtt','witchx','youngposse'].includes(spec.slug) ||
      (spec.view === 'works' && ['illit','ive','madein','purplekiss','qwer','rescene','triples','wooah'].includes(spec.slug));
  const nav = [];
  for (const menu of root.querySelectorAll('nav,.work-tabs,.bf-tabs,.sr-row-links,.nj-library-nav')) {
    const links = Array.from(menu.querySelectorAll('a,button')).filter(visible);
    const labels = links.map(el => el.textContent.trim().replace(/\s*(?:\d+|↓|↗)$/, ''));
    const v = labels.findIndex(text => /^(?:MV(?: 与舞台)?|影像)$/.test(text));
    const a = labels.findIndex(text => /^(?:音乐|发行|发行作品|唱片发行)$/.test(text));
    if (v >= 0 && a >= 0) nav.push(v < a && beforeByKeyboard(links[v],links[a]) === true);
  }
  const actualMode = mv && album ? 'mixed' : mv ? 'video' : album ? 'album' : 'empty';
  const visual = mv && album ? byPosition(mv,album) < 0 : null;
  // A directory URL can first serve home markup. GENBLUE, WOOAH, MEOVV
  // and i-dle reuse several of the same card selectors on both pages.
  const homePending = spec.view !== 'home' && Array.from(root.querySelectorAll('nav [aria-current="page"],nav [aria-current="true"]'))
    .some(item => /首页|概览/.test(item.textContent));
  const ready = !homePending && actualMode === spec.mode && firstActions && (!navRequired || nav.length > 0);
  return {slug:spec.slug,view:spec.view,path:spec.path,mode:actualMode,
    width:frameView?.width ?? document.documentElement.clientWidth,mv,album,docOrder,visual,focusOrder,firstActions,navRequired,nav,homePending,ready,
    ok:ready && (spec.mode !== 'mixed' || (docOrder && visual && focusOrder === true)) && nav.every(Boolean)};
}

// Native hosts have boxes while their stylesheet is loading, but they are
// visibility:hidden. Wait only for prerequisites, never retry a bad order.
export async function waitForGroupOrder(read, timeout = 14000) {
  const deadline = performance.now() + timeout;
  let last;
  do {
    last = await read();
    if (last?.ready) return last;
    if (performance.now() >= deadline) break;
    await new Promise(resolve => setTimeout(resolve, 80));
  } while (performance.now() < deadline);
  if (!last) throw Error('页面未显示对应卡片');
  const error = last.homePending ? '目录仍显示首页' : !last.firstActions ? '首项未显示或不能聚焦' :
    last.navRequired && !last.nav.length ? '缺少 MV 和发行导航' : '未显示预期的卡片类型';
  return {...last, ok:false, error};
}

async function checkGroupOrder(tab, origin, spec) {
  await tab.goto(new URL(spec.path,origin).href);
  const anchorSelector = spec.mode === 'album' ? spec.album : spec.video;
  const anchor = tab.playwright.locator(anchorSelector).filter({visible:true}).first();
  await anchor.waitFor({state:'visible',timeoutMs:14000});
  if (spec.mode === 'mixed') {
    await tab.playwright.locator(spec.album).filter({visible:true}).first().waitFor({state:'visible',timeoutMs:14000});
  }
  return waitForGroupOrder(() => anchor.evaluate(observeGroupOrder,spec));
}

async function runGroupOrderBatch(tabs, origin, specs) {
  const results = [];
  for (let index=0; index<specs.length; index+=tabs.length) {
    const batch = specs.slice(index,index+tabs.length);
    const checked = await Promise.allSettled(batch.map((spec,i) => checkGroupOrder(tabs[i],origin,spec)));
    checked.forEach((item,i) => results.push(item.status === 'fulfilled' ? item.value
      : {slug:batch[i].slug,view:batch[i].view,path:batch[i].path,ok:false,error:String(item.reason).slice(0,180)}));
  }
  return results;
}

export function matchesGroupPath(spec, current) {
  const requested=new URL(spec.path,current.origin);
  if(current.pathname!==requested.pathname)return false;
  if(current.search===requested.search)return true;
  // The ifeye host materializes its default video tab after hydration.
  return spec.slug==='ifeye'&&spec.view==='works'&&requested.search==='?section=works'&&
    current.search==='?section=works&format=mv';
}

function connectLocalRunner() {
  const run = document.getElementById('run');
  const status = document.querySelector('output');
  const frame = document.querySelector('iframe');
  if (!run || !status || !frame) return;
  const params = new URLSearchParams(location.search);
  const width = Number(params.get('width')) || 390;
  frame.style.width = width + 'px';
  async function observeFrame(spec) {
    const previous = frame.contentDocument;
    frame.src = spec.path;
    const required = spec.mode === 'album' ? spec.album : spec.video;
    return waitForGroupOrder(() => {
      const page = frame.contentDocument;
      if (!page || page === previous || !matchesGroupPath(spec,frame.contentWindow.location)) return null;
      const roots = [page];
      for (const host of page.querySelectorAll('[data-ifeye-native-host]>div,[data-izna-native-host]>div,[data-udtt-native-host]>div')) {
        if (host.shadowRoot) roots.push(host.shadowRoot);
      }
      for (const root of roots) {
        const anchor = root.querySelector(required);
        if (!anchor) continue;
        return observeGroupOrder(anchor,spec,{
          x:frame.contentWindow.scrollX,y:frame.contentWindow.scrollY,width:page.documentElement.clientWidth,
        });
      }
      return null;
    });
  }
  run.addEventListener('click',async () => {
    run.disabled = true;
    let passed = 0;
    try {
      const response = await fetch('/__qa/mixed-media-routes');
      if (!response.ok) throw Error('读取测试入口失败');
      const specs = (await response.json()).filter(row=>
        row.slug!==params.get('exclude') &&
        (!params.has('slug') || row.slug === params.get('slug')) &&
        (!params.has('view') || row.view === params.get('view')));
      if(!specs.length)throw Error('没有匹配的首页或目录');
      for (const [i,spec] of specs.entries()) {
        status.textContent = (i+1)+'/'+specs.length+' · '+spec.slug+' · '+spec.view;
        let result;
        try {result=await observeFrame(spec);} catch (error) {
          result={slug:spec.slug,view:spec.view,path:spec.path,ok:false,error:String(error)};
        }
        const saved=await fetch('/__qa/report',{method:'POST',body:JSON.stringify([{...result,kind:'media-order',viewport:width,run:params.get('run')||''}])});
        if (!saved.ok) throw Error('保存本地测试结果失败');
        if (result.ok) passed++;
      }
      status.textContent = '已完成 '+specs.length+' 个入口，'+passed+' 个通过。';
    } catch (error) {status.textContent=String(error);}
    finally {run.disabled=false;}
  });
}

if (typeof document !== 'undefined' && location.pathname === '/__qa/interactions') connectLocalRunner();

export {observeGroupOrder,checkGroupOrder,runGroupOrderBatch};
