const test = require('node:test');
const assert = require('node:assert/strict');
const {parseHTML, Event: DomEvent} = require('linkedom');
const load = require('./helpers/public-artist-loader.cjs');
const {safeArtistReturn} = load('lib/idol/artist-navigation.ts');
const {routeUrl} = load('lib/idol/journey.ts');

// Mount the actual owned root and dispatch through the host's capture listener.
// Linkedom supplies markup and events. Only visibility, focus and scheduling
// are simulated here. No catalog snapshot, playback or network is needed.
async function home(t, slug, mode, {storage = new Map(), state, pending = false} = {}) {
  const {document} = parseHTML('<html><head></head><body><div></div></body></html>');
  const host = document.querySelector('div');
  const location = new URL('https://test.invalid/artists/' + slug);
  const frames = new Map(), opened = [];
  let serial = 0, focused = null;
  const win = Object.assign(new EventTarget(), {
    document, location, innerWidth:390, getComputedStyle:() => ({}),
    sessionStorage:{getItem:k => storage.get(k), setItem:(k,v) => storage.set(k,v), removeItem:k => storage.delete(k)},
    history:{state, replaceState(value) { this.state = value; }},
    scrollY:0, scrollTo({top}) { this.scrollY = top; },
    requestAnimationFrame(fn) { frames.set(++serial,fn); return serial; },
    cancelAnimationFrame:id => frames.delete(id), setTimeout:() => 0, clearTimeout() {},
  });
  Object.defineProperty(document, 'defaultView', {value:win});
  const {design} = load('lib/idol/' + slug + '-native.ts');
  const model = load('lib/idol/' + slug + '-runtime/model.mjs');
  const {mountIfeyeEditorial, mountIznaEditorial} = load('lib/idol/' + slug + '-runtime/host.mjs');
  const bindings = design.works.map(w => ({
    kind:'video', groupId:design.group.id, workId:w.id, videoId:w.videoId, videoType:w.videoType,
    slotType:w.type, sourceKey:w.videoId, clip:null, parentWorkIds:[w.id], evidence:'public test identity',
  }));
  const native = {bindings, safeArtistReturn, routeUrl, open(_request, context) { opened.push(context.href); return true; }};
  const mount = mountIfeyeEditorial ?? mountIznaEditorial;
  const handle = mount({host, data:design, native:pending ? {...native,bindings:[]} : native});
  t.after(() => handle.destroy());
  const {root, shadow} = handle;
  shadow.querySelector('link[data-astra-owned]')?.onload();
  await handle.ready;
  Object.defineProperty(document, 'activeElement', {get:() => focused ? host : null});
  Object.defineProperty(shadow, 'activeElement', {get:() => focused});
  const links = [...root.querySelectorAll('a[data-' + slug + '-route]')];
  const address = link => link.dataset.editorialFocusHref ?? link.getAttribute('href');
  const first = links.find(link => address(link).includes('&format=' + mode + '&media='));
  const value = address(first);
  let second = links.find(link => link !== first && address(link) === value);
  if (slug === 'ifeye') {
    assert.match(value, /media=rec28ldfRTrCQ2-/);
    assert.ok(first.closest('.video-section') && second.closest('.timeline-section'));
  } else {
    // izna currently has a single home link for each identity.
    second = first.cloneNode(true);
    root.querySelector('main').append(second);
  }
  const invisible = first.cloneNode(true), inert = first.cloneNode(true);
  invisible.checkVisibility = () => false;
  inert.setAttribute('inert','');
  first.before(invisible, inert);
  for (const node of root.querySelectorAll('main,a')) {
    node.focus = options => { assert.equal(options.preventScroll,true); focused = node; };
  }
  for (const [id,fn] of frames) { frames.delete(id); fn(); }
  return {win, storage, root, handle, native, model, design, opened, value, first, second,
    active:() => focused, url:location.pathname};
}

for (const slug of ['ifeye','izna']) {
  for (const mode of ['mv','stage']) {
    test(slug + ' restores the second visible ' + mode + ' entry from the exact same local video route', async t => {
      const before = await home(t,slug,mode);
      const {win,storage,second,first,model,design,url,value} = before;
      const href = second.getAttribute('href');
      assert.equal(href,first.getAttribute('href'));
      assert.equal(new URL(href,win.location).searchParams.get('video') ?? 'mv',mode);
      win.scrollY = 4946;
      const event = Object.assign(new DomEvent('click',{bubbles:true,cancelable:true}),{button:0});
      (second.firstElementChild ?? second).dispatchEvent(event);
      assert.deepEqual(before.opened,[href]);
      const focus = {kind:'href',value,occurrence:1};
      assert.deepEqual(model.savedPosition(win.history.state,url).focus,focus);
      const position = JSON.parse(storage.get(slug + '.public-navigation.v1'));
      assert.deepEqual(position,{url,route:'#/home',y:4946,focus});

      // Pagehide re-reads the focused anchor across the shadow boundary.
      second.focus({preventScroll:true});
      win.dispatchEvent(new Event('pagehide'));
      assert.deepEqual(model.savedPosition(win.history.state,url).focus,focus);
      const back = await home(t,slug,mode,{state:win.history.state});
      assert.equal(back.active(),back.second);
      assert.equal(back.win.scrollY,4946);

      // A fresh document can restore before the verified services rebind hrefs.
      const fresh = await home(t,slug,mode,{storage,pending:true});
      assert.equal(fresh.active(),fresh.second);
      assert.equal(fresh.win.scrollY,4946);
      assert.equal(storage.size,0);
      fresh.win.dispatchEvent(new Event('pagehide'));
      assert.deepEqual(model.savedPosition(fresh.win.history.state,url).focus,focus);
      fresh.handle.updateCatalog(design.publicAccounts ?? [],fresh.native);
      assert.equal(fresh.active(),fresh.second);
      assert.equal(fresh.second.getAttribute('href'),href);
    });
  }

  test(slug + ' preserves legacy first-link returns and rejects invalid or vanished occurrences', async t => {
    const page = await home(t,slug,'mv');
    const {win,first,second,value,model,design,url} = page;
    const focus = {kind:'href',value};
    first.focus({preventScroll:true});
    win.dispatchEvent(new Event('pagehide'));
    assert.deepEqual(model.savedPosition(win.history.state,url).focus,focus);
    const back = await home(t,slug,'mv',{state:win.history.state});
    assert.equal(back.active(),back.first);
    const position = f => model.publicPosition(design,{url,route:'#/home',y:20,focus:f},url);
    for (const occurrence of [-1,1.5,'1',Number.MAX_SAFE_INTEGER + 1]) {
      assert.equal(position({...focus,occurrence}).focus,null);
    }
    assert.equal(position({...focus,value:'https://other.invalid/',occurrence:1}).focus,null);
    assert.equal(position({...focus,value:url,occurrence:1}).focus,null);
    assert.deepEqual(position({...focus,occurrence:1,note:'ignored'}).focus,{...focus,occurrence:1});
    second.setAttribute('hidden','');
    const restore = load('lib/idol/' + slug + '-runtime/host.mjs');
    (restore.restoreIfeyeNavigationFocus ?? restore.restoreIznaNavigationFocus)(page.root,{...focus,occurrence:1});
    assert.equal(page.active(),page.root.querySelector('main'));
  });
}
