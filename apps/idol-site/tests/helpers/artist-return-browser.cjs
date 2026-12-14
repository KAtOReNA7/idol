'use strict';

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
    "export {installArtistReleaseReturn,restoreArtistRelease} from './components/artist-release-return';",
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
    for (const fn of captures) fn({target,get defaultPrevented() {return event.defaultPrevented;},button:0,...fields});
    target.dispatchEvent(event);
    return event;
  }
  function add(id, {to = href, button = false, parent = main, attrs = {}} = {}) {
    const node = document.createElement(button ? 'button' : 'a');
    node.id = id;
    if (to !== null) node.setAttribute(button ? 'data-artist-work-href' : 'href',to);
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
  const effects = [], layouts = [], refs = [];
  let ref = 0;
  const hooks = {
    useCallback:fn => fn, useRef:current => refs[ref++] ??= {current},
    useEffect:fn => effects.push(fn),useLayoutEffect:(fn,deps) => layouts.push({fn,deps}),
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
  function mountScroll(ready,routeKey=location.href) {
    ref = 0;
    const remember = api.useArtistScroll(ready,routeKey);
    const applyLayouts=(prior=[])=>layouts.splice(0).map(({fn,deps},i)=>{
      const old=prior[i];
      if(old?.deps&&deps&&old.deps.length===deps.length&&deps.every((v,k)=>Object.is(v,old.deps[k])))return old;
      old?.cleanup?.();
      return {deps,cleanup:fn()};
    });
    let layout = applyLayouts();
    const listeners = effects.splice(0).map(fn => fn());
    return {remember,
      refresh(isReady,url) {
        // The initial client snapshot can replace the server route before
        // first paint. Mount-only click and pageshow listeners stay installed.
        ref=0;
        api.useArtistScroll(isReady,url);
        layout=applyLayouts(layout);
        effects.length=0;
      },
      unmount() { for (const cleanup of [...layout.map(item=>item.cleanup),...listeners]) cleanup?.(); }};
  }
  return {window,document,main,history,location,api,storage,emit,add,click,mountScroll,paint,advance,focused,
    resize() { for (const callback of resizes) callback(); },
    takeFocus(node) { active = node; emit('focusin',{target:node}); }};
}

module.exports = {origin,sourcePath,workId,workHref,href,tick,page};
