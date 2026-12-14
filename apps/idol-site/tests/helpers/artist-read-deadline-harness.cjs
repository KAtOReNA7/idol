const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const {imageDependency} = require('./image-dependency-loader.cjs');
const {timelineDependency} = require('./timeline-dependency-loader.cjs');

const tick = () => new Promise(resolve => setImmediate(resolve));
const equal = (a,b) => a && b && a.length === b.length && a.every((v,i) => Object.is(v,b[i]));
const jsonHeaders = () => new Headers({'content-type':'application/json'});
const compiled = new Map();
function compile(file) {
  if (!compiled.has(file)) {
    const js = ts.transpileModule(fs.readFileSync(file,'utf8'), {compilerOptions:{
      module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022, jsx:ts.JsxEmit.ReactJSX,
    }}).outputText;
    compiled.set(file, new vm.Script('(function(require,exports){' + js + '})', {filename:file}));
  }
  return compiled.get(file);
}

// The real page and its catalog hook share one simulated clock, network, and
// lifecycle. Only the two archived standalone previews still own their state.
function harness(artist, memberProps = {}) {
  const expanded = artist === 'xg' || artist === 'aespa';
  const legacy = artist === 'ive' || artist === 'illit';
  let now = 0, next = 0, cursor = 0, unmounted = false, afterUnmount = 0;
  let effects = [], hooks = [], stateSlots = [], currentArtist = artist, key, current;
  const requests = [], timers = new Map(), cache = new Map();
  const globals = {
    URL, URLSearchParams, Date, Error, AbortController, DOMException,
    setTimeout(fn,ms) {
      timers.set(++next,{fn,due:now+ms,ms});
      return next;
    },
    clearTimeout(id) { timers.delete(id); },
    fetch(url,options) {
      const request = Promise.withResolvers();
      requests.push({...request,url,options});
      return request.promise;
    },
  };
  const mockReact = {
    ...React,
    useState(initial) {
      const i = cursor++;
      if (!hooks[i]) {
        hooks[i] = {value:initial};
        stateSlots.push(hooks[i]);
      }
      const state = hooks[i];
      return [state.value, value => {
        if (unmounted || state.retired) afterUnmount++;
        state.value = typeof value === 'function' ? value(state.value) : value;
      }];
    },
    useRef(value) {
      const i = cursor++;
      return hooks[i] ?? (hooks[i] = {current:value});
    },
    useMemo(fn,deps) {
      const i = cursor++;
      if (!equal(hooks[i]?.deps,deps)) hooks[i] = {deps,value:fn()};
      return hooks[i].value;
    },
    useCallback(fn,deps) { return mockReact.useMemo(() => fn,deps); },
    useEffect(fn,deps) {
      const i = cursor++, old = hooks[i];
      if (!equal(old?.deps,deps)) {
        hooks[i] = {deps,setup:fn,cleanup:old?.cleanup};
        effects.push(() => { hooks[i].cleanup?.(); hooks[i].cleanup = fn(); });
      }
    },
    useSyncExternalStore() {
      return '/artists/' + currentArtist + (memberProps.initialSearch ?? (artist === 'ive' ? '?section=works' : ''));
    },
  };
  function load(file) {
    file = path.normalize(file);
    if (cache.has(file)) return cache.get(file);
    const output = {};
    cache.set(file,output);
    compile(file).runInNewContext(globals)(name => {
      if (name === '@/components/use-artist-page-catalog') {
        const reader = load('components/use-artist-page-catalog.ts');
        return {useArtistCollectionCatalog(...args) {
          current = reader.useArtistCollectionCatalog(...args);
          return current;
        }};
      }
      const port = imageDependency(name) ?? timelineDependency(name);
      if (port !== undefined) return port;
      if (name === '@/components/member-physical-facts') return require('./member-physical-loader.cjs');
      if (name === '@/components/member-career-facts') return require('./member-career-loader.cjs');
      if (name === 'react') return mockReact;
      if (name === '@/components/public-access') return {useCanEdit:() => false};
      if (name === './katseye-review-enhancements.css') return {};
      if (name === './use-artist-navigation-scroll') return {useArtistNavigationScroll:() => () => {}};
      if (name === './use-artist-scroll') return {useArtistScroll:() => () => {}};
      if (name === './photo-lightbox') return {PhotoLightbox:() => null};
      if (name.endsWith('.json')) return {default:JSON.parse(fs.readFileSync(name.replace('@/','')))};
      if (name.startsWith('@/')) return load(name.slice(2) + '.ts');
      if (name.startsWith('.')) return load(path.join(path.dirname(file),name) + '.ts');
      return require(name);
    }, output);
    return output;
  }
  const name = expanded ? 'expanded-artist' : artist === 'babymonster' ? 'artist-sample'
    : (artist === 'kissoflife' ? 'kiof' : artist) + '-artist';
  const Artist = load('components/' + name + '.tsx').default;
  function render(nextArtist = currentArtist) {
    currentArtist = nextArtist;
    const content = JSON.parse(fs.readFileSync('data/' + currentArtist + '-artist.json'));
    const session = expanded ? Artist({slug:currentArtist,content}) : null;
    if (expanded) {
      assert.equal(session.key,currentArtist);
      if (key !== session.key) {
        for (const h of hooks) { h?.cleanup?.(); if (h) h.retired = true; }
        hooks = [];
        stateSlots = [];
        key = session.key;
      }
    }
    cursor = 0;
    effects = [];
    const tree = expanded ? session.type(session.props) : Artist({content,...memberProps});
    for (const effect of effects) effect();
    return tree;
  }
  function state() {
    if (legacy) return {data:stateSlots[0].value,error:stateSlots[1].value,loading:stateSlots[2].value};
    if (!unmounted) render();
    return current;
  }
  return {
    requests,timers,render,helper:load('lib/idol/catalog-read-deadline.ts'),
    data:() => state().data, error:() => state().error, loading:() => state().loading,
    get year() { return stateSlots.at(-2); },
    get photo() { return stateSlots.at(-1); },
    retry() {
      if (legacy) return hooks.find(h => typeof h?.value === 'function' && /readArtistCatalog/.test(String(h.value))).value();
      current.retry();
      render();
    },
    unmount() { unmounted = true; for (const h of hooks) h?.cleanup?.(); },
    afterUnmount:() => afterUnmount,
    strictReplay() {
      for (const h of hooks) h?.cleanup?.();
      for (const h of hooks) if (h?.setup) h.cleanup = h.setup();
    },
    async advance(ms) {
      now += ms;
      for (const [id,t] of timers) if (t.due <= now) { timers.delete(id); t.fn(); }
      await tick();
    },
    reply(i,data) { requests[i].resolve({ok:true,headers:jsonHeaders(),json:async() => data}); },
  };
}
module.exports = {harness,tick,jsonHeaders};
