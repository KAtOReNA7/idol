const test = require('node:test');
const assert = require('node:assert/strict');
const {parseHTML, Event: DomEvent} = require('linkedom');
const load = require('./helpers/public-artist-loader.cjs');

// Exercise the actual shadow host, including its click, history and popstate handlers.
async function home(t, slug) {
  const {document} = parseHTML('<html><body><div></div></body></html>');
  const host = document.querySelector('div');
  const url = '/artists/' + slug, location = new URL(url,'https://test.invalid');
  const frames = new Map();
  let serial = 0, focused = null, previous, next;
  const win = Object.assign(new EventTarget(), {
    document, location, innerWidth:390, getComputedStyle:() => ({}),
    ResizeObserver:class { observe() {} disconnect() {} },
    history:{
      state:{other:'preserved'},
      replaceState(state) { this.state = state; },
      pushState(state, _title, path) {
        previous = structuredClone(this.state);
        this.state = state;
        location.href = new URL(path,location).href;
      },
    },
    scrollY:0, scrollTo({top}) { this.scrollY = top; },
    requestAnimationFrame(fn) { frames.set(++serial,fn); return serial; },
    cancelAnimationFrame:id => frames.delete(id), setTimeout:() => 0, clearTimeout() {},
  });
  Object.defineProperty(document, 'defaultView', {value:win});
  const {design} = load('lib/idol/' + slug + '-native.ts');
  const api = load('lib/idol/' + slug + '-runtime/host.mjs');
  const {savedPosition} = load('lib/idol/' + slug + '-runtime/model.mjs');
  const handle = (api.mountIfeyeEditorial ?? api.mountIznaEditorial)({host, data:design});
  t.after(() => handle.destroy());
  const {root, shadow} = handle;
  shadow.querySelector('link[data-astra-owned]').onload();
  await handle.ready;
  Object.defineProperty(document, 'activeElement', {get:() => focused ? host : null});
  Object.defineProperty(shadow, 'activeElement', {get:() => focused});
  function paint() {
    for (const node of root.querySelectorAll('main,a')) {
      node.focus = options => { assert.equal(options.preventScroll,true); focused = node; };
    }
    // A nested requestAnimationFrame belongs to the next paint.
    for (const [id,fn] of [...frames]) if (frames.delete(id)) fn();
  }
  function settle() {
    do { paint(); } while (frames.size);
  }
  settle();
  return {
    root, win, paint, settle, active:() => focused, read:() => (api.readIfeyeNavigationFocus ?? api.readIznaNavigationFocus)(root),
    saved:() => savedPosition(win.history.state,url),
    restore:key => (api.restoreIfeyeNavigationFocus ?? api.restoreIznaNavigationFocus)(root,key),
    releases:() => [...root.querySelectorAll('a[href*="&release="]')],
    back(defer = false) {
      assert.equal(previous.other,'preserved');
      next = {url:location.href, state:win.history.state};
      location.href = new URL(url,location).href;
      win.history.state = previous;
      win.dispatchEvent(new Event('popstate'));
      if (!defer) settle();
      return savedPosition(previous,url).focus;
    },
    forward() {
      previous = structuredClone(win.history.state);
      location.href = next.url;
      win.history.state = next.state;
      win.dispatchEvent(new Event('popstate'));
      settle();
    },
  };
}

for (const slug of ['ifeye','izna']) {
  test(slug + ' restores the release link on the first list paint even with throttled frames', async t => {
    const page = await home(t,slug);
    page.win.innerWidth = 320;
    page.win.scrollY = 3115;
    const link = page.releases().at(-1);
    link.focus({preventScroll:true});
    link.dispatchEvent(Object.assign(new DomEvent('click',{bubbles:true,cancelable:true}),{button:0}));
    page.settle();
    assert.equal(page.active().tagName,'MAIN');
    page.back(true);
    page.paint();
    assert.equal(page.active() === page.releases().at(-1),true,'first list paint: ' + page.active()?.tagName);
    assert.equal(page.win.scrollY,3115);
  });

  test(slug + ' returning scroll events cannot replace a saved release with the detail position on Forward and Back', async t => {
    const page = await home(t,slug);
    page.win.innerWidth = 320;
    page.win.scrollY = 3304;
    page.releases().at(-1).dispatchEvent(Object.assign(new DomEvent('click',{bubbles:true,cancelable:true}),{button:0}));
    page.settle();
    page.back(true);
    // During popstate the browser can still be reporting the shorter detail's y.
    page.win.scrollY = 1432;
    page.win.dispatchEvent(new Event('scroll'));
    page.settle();
    assert.equal(page.win.scrollY,3304);
    assert.equal(page.active() === page.releases().at(-1),true);
    page.forward();
    page.back();
    assert.equal(page.win.scrollY,3304);
    assert.equal(page.active() === page.releases().at(-1),true);
  });

  test(slug + ' drops a queued detail scroll on Back but accepts a new manual scroll', async t => {
    const page = await home(t,slug);
    page.win.scrollY = 2325;
    page.releases()[0].dispatchEvent(Object.assign(new DomEvent('click',{bubbles:true,cancelable:true}),{button:0}));
    page.settle();
    const scrollTo = y => {
      page.win.dispatchEvent(new Event('wheel'));
      page.win.scrollY = y;
      page.win.dispatchEvent(new Event('scroll'));
    };
    scrollTo(225);
    page.back();
    page.forward();
    page.back();
    assert.equal(page.win.scrollY,2325);
    assert.equal(page.active() === page.releases()[0],true);

    page.forward();
    page.back(true);
    scrollTo(518);
    scrollTo(734);
    page.settle();
    assert.equal(page.win.scrollY,734);
    assert.equal(page.saved().y,734);
  });

  test(slug + ' returns to each homepage release card and timeline link even when a tap left focus elsewhere', async t => {
    const page = await home(t,slug);
    const repeated = page.releases().filter(a => a.closest('[data-event-key]')).map(a => a.getAttribute('href'));
    assert.equal(repeated.length,2);
    for (const value of repeated) {
      const links = () => page.releases().filter(a => a.getAttribute('href') === value);
      for (const index of [1,0]) {
        const entries = links();
        assert.equal(entries.length,2);
        entries[1-index].focus({preventScroll:true});
        page.win.scrollY = 4873;
        const link = entries[index];
        const event = Object.assign(new DomEvent('click',{bubbles:true,cancelable:true}),{button:0});
        (link.firstElementChild ?? link).dispatchEvent(event);
        assert.equal(page.win.location.pathname + page.win.location.search,value);
        page.win.scrollY = 0;
        const key = page.back();
        assert.equal(page.win.scrollY,4873);
        assert.equal(page.active() === links()[index],true);
        assert.deepEqual(page.read(),key);
      }
    }
  });

  test(slug + ' rejects ambiguous release returns after a count change and keeps other link behavior', async t => {
    const page = await home(t,slug);
    const first = page.releases()[0], value = first.getAttribute('href');
    const main = page.root.querySelector('main');
    first.focus({preventScroll:true});
    const single = page.read();
    assert.deepEqual(single,{kind:'href',value});
    const extra = first.cloneNode(true);
    first.after(extra);
    const pair = page.read();
    page.restore(single);
    assert.equal(page.active() === main,true);
    for (const invalid of [
      {...pair,releaseIndex:-1},{...pair,releaseIndex:0.5},{...pair,releaseIndex:2},
      {...pair,releaseIndex:undefined},{...pair,releaseCount:'2'},{...pair,releaseCount:undefined},
    ]) {
      first.focus({preventScroll:true});
      page.restore(invalid);
      assert.equal(page.active() === main,true);
    }
    const third = first.cloneNode(true);
    extra.after(third);
    page.settle();
    third.focus({preventScroll:true});
    const triple = page.read();
    page.restore(pair);
    assert.equal(page.active() === main,true);
    page.restore(triple);
    assert.equal(page.active() === third,true);
    third.setAttribute('href',value + '&q=other');
    page.restore(pair);
    assert.equal(page.active() === first,true);
    extra.checkVisibility = () => false;
    page.restore(pair);
    assert.equal(page.active() === main,true);
    delete extra.checkVisibility;
    extra.setAttribute('inert','');
    first.focus({preventScroll:true});
    page.restore(pair);
    assert.equal(page.active() === main,true);
    extra.remove();
    page.restore(single);
    assert.equal(page.active() === first,true);
    page.restore(pair);
    assert.equal(page.active() === main,true);
    const other = page.root.querySelector('a[href*="section=members"]');
    other.after(other.cloneNode(true));
    page.restore({kind:'href',value:other.getAttribute('href')});
    assert.equal(page.active() === other,true);
  });
}
