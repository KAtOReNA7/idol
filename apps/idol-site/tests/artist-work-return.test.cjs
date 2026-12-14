'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {webcrypto} = require('node:crypto');
const {buildSync} = require('esbuild');
const {parseHTML} = require('linkedom');

const origin = 'https://stage.invalid';
const sourcePath = '/artists/genblue?section=works&format=mv';
const workId = 'rec28ldfRTrCU6';
function workHref(back = sourcePath, id = workId, stage = false) {
  return '/?' + new URLSearchParams({view:'works',work:id,...(stage ? {video:'stage'} : {}),returnTo:back});
}
const href = workHref();

// Use the actual source listener, work-document transfer and entry cleanup.
// Every document gets its own globals. Only its tab's sessionStorage survives.
const bundle = buildSync({
  stdin:{resolveDir:process.cwd(),contents:[
    "export {installArtistWorkReturn} from './components/artist-work-return';",
    "export {useArtistScroll} from './components/use-artist-scroll';",
    "export {trackTimelineWorkDocument} from './components/native-timeline-link-focus';",
    "export {newArtistHistoryState} from './lib/idol/timeline/history-state';",
  ].join('\n')},
  bundle:true,write:false,platform:'node',format:'cjs',external:['react'],
});
const script = new vm.Script('(function(module,exports,require){' + bundle.outputFiles[0].text + '\n})');
const tick = () => new Promise(resolve => setImmediate(resolve));

function page({url = sourcePath, type = 'navigate', state = {unrelated:7}, storage = new Map(),
  denyHistory = false, denyStorage = false} = {}) {
  const {document,window:dom} = parseHTML('<html><body><main id="artist-content"></main></body></html>');
  const main = document.querySelector('main');
  const location = new URL(url,origin);
  const history = {
    state:structuredClone(state),
    replaceState(next, _, address) {
      if (denyHistory) throw new DOMException('History unavailable','SecurityError');
      this.state = structuredClone(next);
      if (address) location.href = new URL(address,location).href;
    },
  };
  const sessionStorage = {
    getItem(key) { if (denyStorage) throw Error('Storage unavailable'); return storage.get(key) ?? null; },
    setItem(key,value) { if (denyStorage) throw Error('Storage unavailable'); storage.set(key,value); },
    removeItem(key) { if (denyStorage) throw Error('Storage unavailable'); storage.delete(key); },
  };
  let seq = 0, now = 0, active = document.body;
  const listeners = new Map(), timers = new Map(), frames = new Map(), resizes = new Set(), focused = [];
  function on(name,fn) {
    if (!listeners.has(name)) listeners.set(name,new Set());
    listeners.get(name).add(fn);
  }
  function off(name,fn) { listeners.get(name)?.delete(fn); }
  function emit(name,fields = {}) {
    for (const fn of [...listeners.get(name) ?? []]) fn({type:name,...fields});
  }
  function setTimer(fn,ms) { timers.set(++seq,{fn,at:now+ms}); return seq; }
  function clearTimer(id) { timers.delete(id); }
  function advance(ms) {
    now += ms;
    for (const [id,timer] of timers) if (timer.at <= now) { timers.delete(id); timer.fn(); }
  }
  async function paint() {
    await tick(); // Flush the mount microtask and real DOM mutation notifications.
    for (const [id,fn] of [...frames]) if (frames.delete(id)) fn(now);
  }
  const window = {
    location,history,document,sessionStorage,scrollY:637,
    scrollTo({top}) { this.scrollY = top; },
    addEventListener:on,removeEventListener:off,setTimeout:setTimer,clearTimeout:clearTimer,
    requestAnimationFrame(fn) { frames.set(++seq,fn); return seq; },
    cancelAnimationFrame(id) { frames.delete(id); },
    getComputedStyle:node => ({visibility:node.style.visibility || 'visible'}),
  };
  Object.defineProperty(document,'activeElement',{get:() => active?.isConnected ? active : document.body});
  // LinkeDOM dispatches all document listeners in registration order. Run the
  // legacy capture phase first and leave real target/bubble handling intact.
  const captures = new Set();
  const listen = document.addEventListener.bind(document), unlisten = document.removeEventListener.bind(document);
  document.addEventListener = (name,fn,options) => {
    if (name === 'click' && (options === true || options?.capture)) captures.add(fn);
    else listen(name,fn,options);
  };
  document.removeEventListener = (name,fn,options) => {
    captures.delete(fn);
    unlisten(name,fn,options);
  };
  function click(target,fields = {}) {
    const event = Object.assign(new dom.Event('click',{bubbles:true,cancelable:true}),
      {button:0,detail:1,...fields});
    for (const fn of captures) fn({target,button:0,defaultPrevented:false,...fields});
    target.dispatchEvent(event);
    return event;
  }
  function add(id, {to = href, button = false, parent = main, attrs = {}} = {}) {
    const node = document.createElement(button ? 'button' : 'a');
    node.id = id;
    node.setAttribute(button ? 'data-artist-work-href' : 'href',to);
    for (const [name,value] of Object.entries(attrs)) node.setAttribute(name,value);
    node.append(document.createElement('span'));
    node.getClientRects = () => node.isConnected && node.style.display !== 'none' ? [{}] : [];
    node.focus = options => {
      assert.equal(options.preventScroll,true,'focus must not move the restored page');
      assert.ok(node.isConnected,'detached target');
      active = node;
      focused.push(id);
      emit('focusin',{target:node});
    };
    parent.append(node);
    return node;
  }
  const effects = [], layouts = [];
  const hooks = {
    useCallback:fn => fn, useRef:current => ({current}),
    useEffect:fn => effects.push(fn),useLayoutEffect:fn => layouts.push(fn),
  };
  const mod = {exports:{}};
  script.runInNewContext({
    ...window,window,URL,URLSearchParams,crypto:webcrypto,Element:dom.Element,HTMLElement:dom.HTMLElement,
    MutationObserver:dom.MutationObserver,ResizeObserver:class {
      constructor(callback) { this.callback = callback; }
      observe() { resizes.add(this.callback); }
      disconnect() { resizes.delete(this.callback); }
    },
    performance:{getEntriesByType:() => [{type}],now:() => now},
  })(mod,mod.exports,name => { assert.equal(name,'react'); return hooks; });
  const api = mod.exports;
  function mountScroll(ready) {
    const remember = api.useArtistScroll(ready,location.href);
    const cleanups = [...layouts.splice(0),...effects.splice(0)].map(fn => fn());
    return {remember,unmount() { for (const cleanup of cleanups) cleanup?.(); }};
  }
  return {window,document,main,history,location,api,storage,emit,add,click,mountScroll,paint,advance,focused,
    resize() { for (const callback of resizes) callback(); },
    takeFocus(node) { active = node; emit('focusin',{target:node}); }};
}

function openDetail(source, target = href, type = 'navigate') {
  source.emit('pagehide');
  const detail = page({url:target,type,storage:source.storage});
  const cleanup = detail.api.trackTimelineWorkDocument();
  return {detail,leave() { detail.emit('pagehide'); cleanup(); }};
}

function returning(source,options = {}) {
  return page({url:source.location.href,type:'back_forward',state:source.history.state,storage:source.storage,...options});
}

function departed(button = false) {
  const source = page();
  const dispose = source.api.installArtistWorkReturn();
  source.click(source.add('cover',{button}));
  const visit = openDetail(source);
  visit.leave();
  dispose();
  return source;
}

test('a nested GENBLUE click survives the page handler, cold mount and the real document token handoff',async () => {
  const source = page();
  const {remember,unmount} = source.mountScroll(false);
  const cover = source.add('cover', {attrs:{'data-genblue-link-trigger':'media:cococo'}});
  cover.addEventListener('click',() => remember()); // GENBLUE's localLink owns the scroll only.
  const click = source.click(cover.firstChild);
  assert.equal(click.defaultPrevented,false);
  const {artistWorkLink:saved,artistScroll:scroll} = source.history.state;
  assert.equal(saved.path,sourcePath);
  assert.equal(saved.href,href);
  assert.equal(saved.index,0);
  assert.equal(saved.count,1);
  assert.ok(saved.entry);
  assert.deepEqual(scroll,{path:sourcePath,y:637});
  assert.equal(source.location.href,origin+sourcePath);
  const {detail,leave} = openDetail(source);
  assert.equal(detail.history.state.artistTimelineOrigin,saved.entry);
  leave();
  unmount();
  const back = returning(source);
  back.window.scrollY = 0;
  const actual = back.add('cover');
  const mounted = back.mountScroll(true);
  await back.paint();
  assert.equal(back.document.activeElement,actual);
  assert.deepEqual(back.focused,['cover']);
  assert.equal(back.window.scrollY,637);
  assert.equal(back.history.state.unrelated,7);
  assert.equal(back.history.state.artistWorkLink,undefined);
  assert.equal(back.storage.size,0);
  mounted.unmount();
});

// Read the scroll gate and actual final card from each design, then exercise
// its source and return documents with the real hook above. No private catalog.
const archives = ['izone','fromis9','everglow','rocketpunch','cherrybullet','weeekly'];
function archiveRenderer() {
  const {createElement:h} = require('react');
  const {renderToStaticMarkup} = require('react-dom/server');
  const built = buildSync({
    stdin:{resolveDir:process.cwd(),contents:[
      ...archives.map(slug => "export {default as "+slug+"} from './components/candidate/"+slug+"-design';"),
      "export {ArtistTimelineHostProvider as Host} from './components/artist-timeline-host';",
    ].join('\n')},
    bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',loader:{'.css':'empty'},
    external:['react','react/*','react-dom','react-dom/*','*/use-artist-scroll'],
  });
  const mod = {exports:{}};
  let gate;
  vm.compileFunction(built.outputFiles[0].text,['module','exports','require'])(mod,mod.exports,name =>
    name.endsWith('/use-artist-scroll')
      ? {useArtistScroll(ready,url) { gate = {ready,url}; return () => {}; }}
      : require(name));
  return (slug,url,state) => {
    gate = undefined;
    const {group} = require('../data/'+slug+'-public.json');
    const markup = renderToStaticMarkup(h(mod.exports.Host,{value:{serverRoute:url,...state}},
      h(mod.exports[slug],{content:{groupId:group.id}})));
    assert.equal(gate?.url,url);
    const {document} = parseHTML('<html><body>'+markup+'</body></html>');
    const cards = [...document.querySelectorAll('article[data-media-id]')];
    const actions = [...cards.at(-1)?.querySelectorAll('a') ?? []];
    const links = actions.map(a => a.getAttribute('href'));
    if (!links.length) return {ready:gate.ready,links};
    const peers = [...document.querySelectorAll('a[href]:not([target])')].filter(a=>a.getAttribute('href')===links[0]);
    return {ready:gate.ready,links,count:peers.length,positions:actions.map(a=>peers.indexOf(a))};
  };
}

const archivePage = archiveRenderer();
for (const slug of archives) {
  test(slug+' restores the last public cover and text action without waiting for the notebook',async () => {
    const base = '/artists/'+slug;
    const {group,media,releases} = require('../data/'+slug+'-public.json');
    const film = media.find(f=>f.kind==='mv');
    const paths = [base,base+'?section=works',base+'?section=works&format=mv',base+'?section=works&format=stage',
      base+'?'+new URLSearchParams({section:'works',q:film.title,format:'mv'}),
      ...releases.filter(r=>media.some(f=>f.releaseId===r.id)).map(r=>base+'?section=records&release='+r.id)];
    const pending = {catalog:null,loading:true}, failed = {catalog:null,error:'读取失败'};
    for (const url of paths) {
      const first = archivePage(slug,url,pending);
      const error = archivePage(slug,url,failed);
      const retry = archivePage(slug,url,{loading:true});
      const [to] = first.links;
      assert.equal(new URL(to,origin).searchParams.get('returnTo'),url);
      assert.deepEqual(first.links,[to,to],url);
      assert.deepEqual(error,first,url);
      assert.deepEqual(retry,first,url);
      const controls = (doc,row) => Array.from({length:row.count},(_,i)=>doc.add('link-'+i,{to}));
      for (const [index,after] of [error,retry].entries()) {
        const source = page({url});
        const start = source.mountScroll(error.ready);
        source.click(controls(source,error)[error.positions[index]]);
        openDetail(source,to).leave();
        start.unmount();
        const back = returning(source);
        back.window.scrollY = 0;
        const target = controls(back,after)[after.positions[index]];
        const mounted = back.mountScroll(after.ready);
        await back.paint();
        assert.equal(back.location.href,origin+url);
        assert.equal(back.document.activeElement,target,url);
        assert.equal(back.window.scrollY,637,url);
        back.emit('touchstart');
        back.window.scrollY = 271;
        back.resize();
        await back.paint();
        assert.equal(back.window.scrollY,271,'late layout must respect touch scrolling on '+url);
        mounted.unmount();
      }
    }
    for (const queue of ['tonight','rewatch','unrated']) {
      const path = base+'?section=works&queue='+queue;
      for (const state of [pending,failed]) assert.deepEqual(archivePage(slug,path,state),{ready:false,links:[]},path);
    }
    assert.equal(archivePage(slug,base+'?section=updates',failed).ready,false);
    assert.equal(archivePage(slug,base+'?section=members',failed).ready,true);
    const url = base+'?section=works&format=mv&queue=unrated';
    const work = {id:film.workId,groupIds:[group.id],song:film.title,url:film.url,watched:'已观看'};
    for (const score of [0,null]) {
      const {ready,links} = archivePage(slug,url,{catalog:{works:[{...work,score}],members:[],groups:[],ratings:[]}});
      assert.equal(ready,true);
      assert.equal(links.length,score===null?2:0);
    }
  });
}

for (const button of [false,true]) {
  test((button ? 'two IVE-style buttons' : 'a cover and a text link') + ' restore the exact occurrence and video slot',async () => {
    for (const index of [0,1]) {
      const path = button ? '/artists/ive?section=works' : '/artists/badvillain?section=works&format=mv';
      const to = workHref(path);
      function controls(doc) {
        doc.add('stage',{button,to:workHref(path,workId,true)});
        doc.add('another cut',{button,to:workHref(path,'recDifferentVersion')});
        doc.add('offscreen copy',{button,to,attrs:{hidden:''}});
        return [doc.add('cover',{button,to}),doc.add('text',{button,to})];
      }
      const source = page({url:path});
      const dispose = source.api.installArtistWorkReturn();
      const target = controls(source)[index];
      const assignments = [];
      if (button) target.addEventListener('click',() => assignments.push(target.dataset.artistWorkHref));
      const click = source.click(target.firstChild,{detail:index === 0 ? 1 : 0});
      assert.equal(click.defaultPrevented,false);
      if (button) assert.deepEqual(assignments,[to]);
      assert.equal(source.history.state.artistWorkLink.index,index);
      assert.equal(source.history.state.artistWorkLink.count,2);
      openDetail(source,to).leave();
      dispose();
      const back = returning(source);
      const expected = controls(back)[index];
      const close = back.api.installArtistWorkReturn();
      await back.paint();
      assert.equal(back.document.activeElement,expected);
      assert.equal(back.focused.length,1);
      close();
    }
  });
}

test('duplicate member keys yield to the exact control while a unique member link retains the old owner',async () => {
  for (const duplicate of [false,true]) {
    const source = page();
    const attrs = {'data-member-work-trigger':workId};
    const controls = doc => {
      if (duplicate) doc.add('first',{attrs});
      return doc.add('second',{attrs});
    };
    const {remember,unmount} = source.mountScroll(true);
    const link = controls(source);
    link.addEventListener('click',remember);
    source.click(link.firstChild);
    if (duplicate) {
      assert.equal(source.history.state.memberWorkFocus,undefined);
      assert.equal(source.history.state.artistWorkLink.index,1);
    } else {
      assert.deepEqual(source.history.state.memberWorkFocus,{path:sourcePath,key:workId});
      assert.equal(source.history.state.artistWorkLink,undefined);
    }
    openDetail(source).leave();
    unmount();
    const back = returning(source);
    controls(back);
    const mounted = back.mountScroll(true);
    await back.paint();
    assert.deepEqual(back.focused,['second']);
    mounted.unmount();
  }
});

test('only an uncancelled, unmodified same-tab activation is eligible',() => {
  const source = page();
  const dispose = source.api.installArtistWorkReturn();
  const link = source.add('record');
  for (const fields of [{button:1},{button:2},{ctrlKey:true},{metaKey:true},{altKey:true},{shiftKey:true}]) {
    assert.equal(source.click(link,fields).defaultPrevented,false);
  }
  const cancel = e => e.preventDefault();
  source.main.addEventListener('click',cancel);
  assert.equal(source.click(link.firstChild).defaultPrevented,true);
  source.main.removeEventListener('click',cancel);
  assert.deepEqual(source.history.state,{unrelated:7});
  assert.equal(source.storage.size,0);
  dispose();
  source.click(link);
  assert.equal(source.storage.size,0);
});

test('different filters, other origins, fragments, member targets and ambiguous bindings are left alone',() => {
  const source = page();
  const dispose = source.api.installArtistWorkReturn();
  const targets = [
    workHref('/artists/other'), workHref('/artists/genblue?section=works&format=stage'),
    workHref(sourcePath+'#song'), workHref('https://other.invalid'+sourcePath),
    'https://other.invalid'+href, '//other.invalid'+href, '/artists/genblue?section=works',
    href.replace('view=works','view=members'), href.replace(workId,'bad-id'), href+'&work=recOther',
    href+'&returnTo='+encodeURIComponent(sourcePath), '/?view=works&work='+workId,
  ];
  for (const [i,to] of targets.entries()) {
    source.click(source.add('target'+i,{to}));
    assert.equal(source.history.state.artistWorkLink,undefined,to);
  }
  assert.equal(source.storage.size,0);
  dispose();
});

test('the original GET order and escaped search survive an equivalent canonical return address',async () => {
  const url = '/artists/genblue?section=works&format=mv&q=A%26B+C';
  const to = workHref('/artists/genblue?section=works&q=A%26B+C&format=mv');
  const source = page({url});
  const dispose = source.api.installArtistWorkReturn();
  source.click(source.add('song',{to}));
  assert.equal(source.history.state.artistWorkLink.path,url);
  assert.equal(source.location.href,origin+url);
  openDetail(source,to).leave();
  dispose();
  const back = returning(source);
  back.add('song',{to});
  const cleanup = back.api.installArtistWorkReturn();
  await back.paint();
  assert.deepEqual(back.focused,['song']);
  assert.equal(back.location.href,origin+url);
  cleanup();
});

test('disabled, hidden, noninteractive, external-tab and timeline controls keep their existing behavior',() => {
  const source = page();
  const dispose = source.api.installArtistWorkReturn();
  for (const [key,value] of [['disabled',''],['hidden',''],['aria-hidden','true'],['aria-disabled','true'],
    ['inert',''],['download',''],['target','_blank'],['data-artist-timeline',''],['data-timeline-host',''],['role','dialog']]) {
    const node = source.add(key,{button:key === 'disabled',attrs:{[key]:value}});
    source.click(node);
    assert.equal(source.history.state.artistWorkLink,undefined,key);
  }
  const hidden = source.add('css');
  hidden.style.visibility = 'hidden';
  source.click(hidden);
  hidden.style.visibility = 'visible';
  hidden.style.display = 'none';
  source.click(hidden);
  assert.equal(source.storage.size,0);
  dispose();
});

test('a late catalog replacing the focused public card keeps the visitor on the same work',async () => {
  const back = returning(departed());
  const early = back.add('early');
  const dispose = back.api.installArtistWorkReturn();
  await back.paint();
  assert.deepEqual(back.focused,['early']);
  early.remove();
  back.add('catalog');
  await back.paint();
  assert.deepEqual(back.focused,['early','catalog']);
  back.add('unrelated',{to:workHref(sourcePath,'recOther')});
  await back.paint();
  assert.deepEqual(back.focused,['early','catalog']);
  dispose();
});

for (const [name,value] of [['disabled',''],['aria-disabled','true'],['style','visibility:hidden']]) {
  test('a delayed button becomes available after only '+name+' changes',async () => {
    const back = returning(departed(true));
    const button = back.add('button',{button:true,attrs:{[name]:value}});
    const dispose = back.api.installArtistWorkReturn();
    await back.paint();
    assert.deepEqual(back.focused,[]);
    button.removeAttribute(name);
    await back.paint();
    assert.deepEqual(back.focused,['button']);
    dispose();
  });
}

test('a real work page must accept the matching opening and signal its own departure',async () => {
  for (const [name,destination,type] of [
    ['opening only'],['a stage of the same work',workHref(sourcePath,workId,true),'navigate'],
    ['a different record',workHref(sourcePath,'recOther'),'navigate'],
    ['a reload of the work',href,'reload'],['history into the work',href,'back_forward'],
  ]) {
    const source = page();
    const dispose = source.api.installArtistWorkReturn();
    source.click(source.add('first'));
    if (destination) {
      const visit = openDetail(source,destination,type);
      assert.equal(visit.detail.history.state.artistTimelineOrigin,undefined,name);
      visit.leave();
    }
    dispose();
    const back = returning(source);
    back.add('wrong');
    const close = back.api.installArtistWorkReturn();
    await back.paint();
    assert.deepEqual(back.focused,[],name);
    close();
  }
});

test('an exact source URL still needs the same entry, tab and history traversal',async () => {
  const first = departed(), second = departed();
  assert.notEqual(first.history.state.artistWorkLink.entry,second.history.state.artistWorkLink.entry);
  for (const [name,overrides] of [
    ['different entry',{storage:second.storage}],['different tab',{storage:new Map()}],
    ['new page',{type:'navigate'}],['refresh',{type:'reload'}],
    ['different filter',{url:sourcePath.replace('=mv','=stage')}],
  ]) {
    const back = returning(first,{storage:new Map(first.storage),...overrides});
    back.add('song');
    const dispose = back.api.installArtistWorkReturn();
    await back.paint();
    assert.deepEqual(back.focused,[],name);
    dispose();
  }
});

test('mount probes and pageshow cannot consume a valid return twice',async () => {
  const source = departed();
  const back = returning(source);
  back.add('song');
  back.api.installArtistWorkReturn()(); // Strict Mode's first effect is immediately cleaned up.
  const dispose = back.api.installArtistWorkReturn();
  await back.paint();
  back.emit('pageshow',{persisted:true});
  await back.paint();
  assert.deepEqual(back.focused,['song']);
  dispose();
  const replay = returning(source);
  replay.add('song');
  const close = replay.api.installArtistWorkReturn();
  await replay.paint();
  assert.deepEqual(replay.focused,[]);
  close();
});

test('back-forward cache resumes the existing artist document only for persisted pageshow',async () => {
  const source = page();
  const {unmount} = source.mountScroll(true);
  source.click(source.add('song'));
  openDetail(source).leave();
  source.emit('pageshow',{persisted:false});
  await source.paint();
  assert.deepEqual(source.focused,[]);
  source.emit('pageshow',{persisted:true});
  await source.paint();
  assert.deepEqual(source.focused,['song']);
  assert.equal(source.history.state.artistWorkLink,undefined);
  assert.equal(source.storage.size,0);
  unmount();
});

test('invalid saved positions and stale return addresses cannot select the first link',async () => {
  const source = departed();
  const old = source.history.state;
  for (const bad of [{index:-1},{index:1},{index:0.5},{count:0},{count:1.5},{count:'1'},
    {href:workHref('/artists/other')},{entry:null},{href:null}]) {
    const state = {...old,artistWorkLink:{...old.artistWorkLink,...bad}};
    const back = returning(source,{state,storage:new Map(source.storage)});
    back.add('first');
    const dispose = back.api.installArtistWorkReturn();
    await back.paint();
    assert.deepEqual(back.focused,[],JSON.stringify(bad));
    dispose();
  }
});

test('a new navigation drops return identities, preserves unrelated state and leaves the old entry intact',() => {
  const source = departed();
  const old = {...source.history.state,artistTimelineOrigin:'prior',artistRosterOrigin:'prior',
    artistTimelineLink:{entry:'timeline',href},memberWorkFocus:{key:workId},artistRosterFocus:{key:workId},
    timelineReturn:{path:sourcePath},timelineOverviewFilters:{year:2024}};
  const original = structuredClone(old);
  const fresh = source.api.newArtistHistoryState(old);
  assert.deepEqual({...fresh},{unrelated:7});
  assert.deepEqual({...source.api.newArtistHistoryState(old,href)},{unrelated:7,artistTimelineOrigin:'timeline'});
  assert.deepEqual(old,original);
});

test('a new click supersedes competing focus only on its own path',() => {
  for (const path of [sourcePath,'/artists/other']) {
    const keys = ['memberWorkFocus','artistRosterFocus','artistTimelineLink','timelineReturn'];
    const state = Object.fromEntries(keys.map(key => [key,{path,key:'prior'}]));
    const source = page({state});
    const dispose = source.api.installArtistWorkReturn();
    source.click(source.add('new'));
    assert.equal(source.history.state.artistWorkLink.path,sourcePath);
    for (const key of keys) {
      assert.deepEqual(source.history.state[key],path === sourcePath ? undefined : state[key],key);
    }
    dispose();
  }
});

test('browser restrictions leave normal navigation intact without a false return',async () => {
  for (const denied of [{denyHistory:true},{denyStorage:true}]) {
    const source = page(denied);
    const dispose = source.api.installArtistWorkReturn();
    assert.equal(source.click(source.add('song')).defaultPrevented,false);
    openDetail(source).leave();
    dispose();
    const back = returning(source);
    back.add('song');
    const close = back.api.installArtistWorkReturn();
    await back.paint();
    assert.deepEqual(back.focused,[]);
    close();
  }
});

test('a partial result list waits for the original number of matches and the original version',async () => {
  const source = page();
  const dispose = source.api.installArtistWorkReturn();
  source.add('first');
  source.click(source.add('second'));
  openDetail(source).leave();
  dispose();
  const back = returning(source);
  const close = back.api.installArtistWorkReturn();
  await back.paint();
  back.add('first');
  const later = back.add('second',{to:workHref(sourcePath,workId,true)});
  await back.paint();
  assert.deepEqual(back.focused,[]);
  later.setAttribute('href',href);
  await back.paint();
  assert.deepEqual(back.focused,['second']);
  close();
});

test('a single original control must not resolve to an ambiguous replacement',async () => {
  const back = returning(departed());
  const duplicate = back.add('duplicate');
  back.add('original');
  const dispose = back.api.installArtistWorkReturn();
  await back.paint();
  assert.deepEqual(back.focused,[]);
  duplicate.remove();
  await back.paint();
  assert.deepEqual(back.focused,['original']);
  dispose();
});

test('user activity or another navigation cancels pending focus before and after a provisional card',async () => {
  for (const event of ['keydown','pointerdown','touchstart','wheel','focusin','popstate','pagehide']) {
    for (const hasEarly of [false,true]) {
      const back = returning(departed());
      const early = hasEarly && back.add('early');
      const search = back.document.createElement('input');
      back.main.append(search);
      const dispose = back.api.installArtistWorkReturn();
      await back.paint();
      const expected = hasEarly ? ['early'] : [];
      assert.deepEqual(back.focused,expected,event);
      if (event === 'focusin') {
        back.takeFocus(search);
        search.remove(); // Even a transient focus change must be respected.
      } else back.emit(event);
      if (early) early.remove();
      back.add('catalog');
      await back.paint();
      assert.deepEqual(back.focused,expected,event);
      dispose();
    }
  }
});

test('an existing focus, a dialog or a changed location wins over delayed restoration',async () => {
  for (const kind of ['focused','aria-modal','dialog','route']) {
    const back = returning(departed());
    if (kind === 'focused') {
      const input = back.document.createElement('input');
      back.main.append(input);
      back.takeFocus(input);
    }
    const dispose = back.api.installArtistWorkReturn();
    await tick();
    if (kind === 'aria-modal') back.main.setAttribute('aria-modal','true');
    if (kind === 'dialog') {
      const dialog = back.document.createElement('dialog');
      dialog.setAttribute('open','');
      back.main.append(dialog);
    }
    if (kind === 'route') back.location.search = '?section=members';
    back.add('catalog');
    await back.paint();
    assert.deepEqual(back.focused,[],kind);
    dispose();
  }
});

test('unmount and the return deadline both stop a delayed catalog from stealing focus',async () => {
  for (const end of ['unmount','timeout']) {
    const back = returning(departed());
    const dispose = back.api.installArtistWorkReturn();
    await back.paint();
    if (end === 'unmount') dispose();
    else back.advance(12000);
    back.add('late');
    await back.paint();
    assert.deepEqual(back.focused,[],end);
    if (end === 'timeout') dispose();
  }
});
