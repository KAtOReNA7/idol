const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {runInNewContext} = require('node:vm');
const {buildSync} = require('esbuild');
const {parseHTML} = require('linkedom');

// Exercise the public Shadow DOM host, its identity checks and the real route
// adapters. Replace only the image transport. No originals or saved data enter.
const imageModule = '../design-review/sol15-runtime/private-images.mjs';
const {outputFiles, metafile} = buildSync({
  stdin: {resolveDir: path.resolve(__dirname, '..'), contents: [
    "export {createUdttNative} from './lib/idol/udtt-native/host.mjs'",
    "export {group,helpers} from './lib/idol/udtt-native/model.mjs'",
    "export {routeUrl,readRoute} from './lib/idol/journey.ts'",
    "export {safeArtistReturn} from './lib/idol/artist-navigation.ts'",
    "export {stageSourceKey,stageHasValidBinding} from './lib/idol/stage-source.ts'",
  ].join('\n')},
  bundle: true, write: false, metafile: true, format: 'cjs', platform: 'node', external: [imageModule],
});
assert.doesNotMatch(Object.keys(metafile.inputs).join('\n'), /private-images\.mjs|snapshot\.json|^public\//m);
const blocked = () => assert.fail('UDTT action tests must not request images or make network calls');
const imageStub = {
  validatePrivateViewer: () => [], validatePublicViewer: () => [],
  withNativePortrait: rows => rows, withPublicNativePortrait: rows => rows,
  prepareNativePortrait: blocked, preparePublicNativePortrait: blocked, nativePortraitSourceAllowed: () => false,
  createPrivateImageQueue: () => ({park() {}, attach() {}, destroy() {}, report: () => ({entries: []}), requestViewer: blocked}),
  createPrivateHelpers: () => ({
    ...production.helpers,
    image: (_asset, alt, options) => '<img class="' + production.helpers.escape(options.className) +
      '" alt="' + production.helpers.escape(alt) + '">',
  }),
};
const target = {};
runInNewContext(outputFiles[0].text, {
  module: target, require(name) { assert.equal(name, imageModule); return imageStub; },
  fetch: blocked, URL, URLSearchParams, AbortController, structuredClone,
});
const production = target.exports;
const {group} = production;
const mv = group.media.find(row => row.kind === 'mv');
const stage = group.media.find(row => row.kind === 'stage');
const lu = 'recvxAPQCF66Sl';
const cast = ['recvxAPQCFt0cc', 'recvxAPQCFRlmM', 'recvxAPQCFnv3p', 'recvxAPQCF1lfe'];

function syntheticCatalog() {
  const {groupId} = group;
  return {
    mode: 'live', scope: {type: 'artist', groupId}, groups: [{id: groupId}],
    members: [...cast, lu].map(id => ({id, groupIds: [groupId]})),
    works: [{
      id: mv.bindings[0].workId, groupIds: [groupId], videoType: '官方MV', url: mv.bindings[0].url,
      score: 0, stageScore: 0, note: '示例备注', watched: '已观看',
      stage: {
        kind: '官方舞台化表演', videoId: stage.videoId, url: stage.bindings[0].url,
        scoreBinding: {videoId: stage.videoId, initialScore: null, initializedAt: '2026-01-01T00:00:00Z'},
      },
    }], ratings: [],
  };
}

async function mount(t, hash, canEdit = false, catalog = syntheticCatalog()) {
  const {document, window: dom} = parseHTML('<html><body><div data-udtt-native-host><div id="host"></div></div></body></html>');
  const {origin, pathname, search} = new URL('/artists/udtt', 'https://test.invalid');
  const assigned = [], status = [];
  const win = Object.assign(new EventTarget(), {
    location: {origin, pathname, search, hash, assign: href => assigned.push(href)},
    history: {state: null, replaceState(state) { this.state = state; }},
    scrollY: 0, scrollTo() {}, confirm: () => true, alert() {}, setTimeout, clearTimeout,
    requestAnimationFrame: fn => setTimeout(fn, 0), cancelAnimationFrame: clearTimeout, fetch: blocked,
  });
  const page = production.createUdttNative({
    host: document.getElementById('host'), catalog, viewer: {}, nativePortrait: {destroy() {}},
    canEdit, window: win, production, onStatus: message => status.push(message),
  });
  t.after(() => page.destroy());
  page.shadow.querySelector('link').onload();
  await page.ready;
  assert.equal(status.at(-1), 'UDTT · 资料已载入');
  assert.equal(page.root.querySelector('img[src]'), null);
  return {root: page.root, shadow: page.shadow, win, dom, document, assigned, click(node, modifiers = {}) {
    const event = new dom.Event('click', {bubbles: true, cancelable: true});
    Object.assign(event, {button: 0}, modifiers);
    node.dispatchEvent(event);
    return event;
  }};
}

const workPage = media => '#/udtt/work/' + encodeURIComponent(media.key);
const memberPage = id => '#/udtt/member/' + id;

function assertVisitorCopy(root) {
  const labels = [...root.querySelectorAll('[alt],[aria-label],[title]')].flatMap(node =>
    ['alt', 'aria-label', 'title'].map(key => node.getAttribute(key)));
  assert.doesNotMatch([root.textContent, ...labels].join('\n'),
    /沿用原有记录|出演关联仅对应|此处只记录原 MV|不延伸至同曲舞台|不扩展到同曲舞台/);
}

test('UDTT 目录保留四张 School Rush 概念照与陆雨婷资料照各自的年份', async t => {
  const {root} = await mount(t, '#/udtt/members');
  assert.deepEqual([...root.querySelectorAll('.ud-coordinated [data-portrait-member]')].map(a => a.dataset.portraitMember), cast);
  assert.equal(root.querySelector('.ud-historical [data-portrait-member]').dataset.portraitMember, lu);
  assert.match(root.querySelector('.ud-coordinated').textContent, /School Rush · 2025/);
  assert.match(root.querySelector('.ud-historical').textContent, /2024年资料照/);
  assert.equal(root.querySelector('.ud-photo-context p').textContent,
    '四张蓝底个人照来自 2025 年 School Rush 概念照，陆雨婷采用 2024 年资料照。');
});

test('UDTT 五人记录入口保留所属成员、只读与本人状态，以及回到本人页的地址', async t => {
  for (const id of [...cast, lu]) {
    for (const canEdit of [false, true]) {
      const {root, click, assigned} = await mount(t, memberPage(id), canEdit);
      const button = root.querySelector('[data-member-module="records"] [data-native-action="member-records"]');
      assert.equal(button.textContent, canEdit ? '编辑成员记录' : '查看成员记录');
      assert.equal(button.disabled, false);
      assert.equal(button.closest('[data-member-id]').dataset.memberId, id);
      click(button);
      assert.equal(assigned.length, 1);
      const route = production.readRoute(assigned[0]);
      assert.equal(route.member, id);
      assert.equal(route.artistReturn, '/artists/udtt?section=members&member=' + id);
    }
  }
});

test('UDTT 五人和两支影像均不再解释记录迁移或同曲版本匹配规则', async t => {
  for (const hash of [...cast, lu].map(memberPage).concat([mv, stage].map(workPage))) {
    assertVisitorCopy((await mount(t, hash)).root);
  }
});

test('UDTT 原 MV 保留四人出演、特别表演名单暂缺，陆雨婷仅保留专访日期与来源', async t => {
  for (const id of cast) {
    const {root} = await mount(t, memberPage(id));
    assert.match(root.querySelector('[data-member-module="public"]').textContent, /REALLY REALLY官方 MV/);
    assert.ok(root.querySelector('[data-member-module="sources"] a[href^="https:"]'));
  }
  const {root} = await mount(t, memberPage(lu));
  assert.equal(root.querySelector('[data-member-module="public"]'), null);
  assert.match(root.querySelector('[data-member-module="career"]').textContent, /2025\.05\.08 \/ 专访发布.*采访未提及确切入团日期/);
  assert.ok(root.querySelector('[data-member-module="sources"] a[href^="https:"]'));
  const video = await mount(t, workPage(mv));
  assert.deepEqual([...video.root.querySelectorAll('[data-udtt-mv-cast] [data-udtt-related-member]')]
    .map(node => node.dataset.udttRelatedMember).sort(), [...cast].sort());
  const performance = await mount(t, workPage(stage));
  assert.equal(performance.root.querySelector('[data-udtt-mv-cast]'), null);
  assert.match(performance.root.textContent, /此版本的出演名单暂缺/);
  assert.match(performance.root.textContent, /2025\.05\.27 \/ 视频发布日期/);
});

for (const media of [mv, stage]) {
  test('UDTT ' + media.kind + ' 只跳到当前版本，保留零分、备注和返回路径，阻止被改写的目标与重复跳转', async t => {
    const {root, assigned, click} = await mount(t, workPage(media));
    const player = root.querySelector('[data-native-action="play"]');
    const source = root.querySelector('.ud-screen a[target="_blank"]');
    assert.equal(new URL(source.href).searchParams.get('v'), media.videoId);
    assert.equal(click(source).defaultPrevented, false);
    source.href = 'https://test.invalid/other';
    assert.equal(click(source).defaultPrevented, true);
    assert.equal(root.querySelector('.ud-records dd').textContent, '0.0');
    assert.match(root.querySelector('.ud-records').textContent, /已观看.*示例备注/);
    assert.equal(player.dataset.sourceKey, media.videoId);
    player.dataset.sourceKey = 'changed';
    click(player);
    assert.equal(assigned.length, 0);
    player.dataset.sourceKey = media.videoId;
    click(player);
    click(player);
    assert.equal(assigned.length, 1);
    const route = production.readRoute(assigned[0]);
    assert.equal(route.work, mv.bindings[0].workId);
    assert.equal(route.video, media.kind);
    assert.equal(route.artistReturn, '/artists/udtt?section=works&format=' + media.kind);
  });

  for (const canEdit of [false, true]) {
    test('UDTT ' + media.kind + (canEdit ? ' 本人' : ' 访客') + ' 从封面下一处站内入口进入，原链接保留为来源', async t => {
      const {root, assigned, click} = await mount(t, workPage(media), canEdit);
      const article = root.querySelector('.ud-work-detail');
      assert.equal(article.querySelectorAll('[data-native-action]').length, 1);
      const actions = article.querySelector('.ud-screen .ud-video-image').nextElementSibling;
      const [button, link] = actions.querySelectorAll('button,a');
      assert.equal(button.dataset.nativeAction, 'play');
      assert.equal(button.textContent, canEdit ? '站内观看与评分' : '站内观看');
      assert.equal(button.disabled, false);
      assert.equal(link.textContent, 'YouTube 来源 ↗');
      assert.equal(link.href, production.helpers.videoHref(media.videoId));
      assert.equal(link.target, '_blank');
      assert.match(link.rel, /noopener/);
      click(button);
      assert.equal(production.readRoute(assigned[0]).video, media.kind);
    });
  }

  test('UDTT ' + media.kind + ' 视频身份失配时禁用站内入口并明确可用来源', async t => {
    const catalog = syntheticCatalog();
    const work = catalog.works[0];
    (media.kind === 'mv' ? work : work.stage).url = 'https://test.invalid/changed';
    const {root, click, assigned} = await mount(t, workPage(media), true, catalog);
    const player = root.querySelector('[data-native-action="play"]');
    assert.equal(player.disabled, true);
    assert.equal(player.textContent, '暂不可用');
    assert.match(root.querySelector('.ud-screen').textContent, /暂时无法在本站打开这段视频，可查看 YouTube 来源。/);
    assert.equal(click(root.querySelector('.ud-screen a[target="_blank"]')).defaultPrevented, false);
    click(player);
    assert.equal(assigned.length, 0);
    assert.equal(root.querySelector('.ud-records dd'), null);
  });
}

test('UDTT 特别表演仅评分绑定失效时本人仍可站内观看，旧分数不属于此版', async t => {
  for (const binding of [null, {videoId: mv.videoId, initialScore: null, initializedAt: '2026-01-01T00:00:00Z'}]) {
    const catalog = syntheticCatalog();
    catalog.works[0].stage.scoreBinding = binding;
    const {root, click, assigned} = await mount(t, workPage(stage), true, catalog);
    const [button] = root.querySelectorAll('[data-native-action]');
    assert.equal(button.textContent, '站内观看');
    assert.equal(button.disabled, false);
    assert.equal(root.querySelectorAll('[data-native-action]').length, 1);
    assert.equal(root.querySelector('.ud-records dd').textContent, '未评分');
    assert.match(root.querySelector('.ud-records').textContent, /原作品共用记录.*示例备注/);
    click(button);
    assert.equal(production.readRoute(assigned[0]).video, 'stage');
  }
});

test('UDTT 成员身份失配时停用记录入口，保留可操作的说明', async t => {
  const catalog = syntheticCatalog();
  catalog.members = catalog.members.filter(row => row.id !== lu);
  const {root, click, assigned} = await mount(t, memberPage(lu), true, catalog);
  const button = root.querySelector('[data-native-action="member-records"]');
  assert.equal(button.disabled, true);
  assert.match(root.querySelector('[data-member-module="records"]').textContent, /暂时无法打开成员记录，请稍后重试。/);
  click(button);
  assert.equal(assigned.length, 0);
});

const releaseReturn = buildSync({
  entryPoints: [path.join(__dirname, '../components/udtt-release-return.tsx')],
  bundle: true, write: false, format: 'cjs', platform: 'node', external: ['react'],
}).outputFiles[0].text;

// The native host owns rendering, navigation, identity checks and history writes.
// LinkeDOM needs a simulated history stack, composed click and focus/geometry.
async function releaseJourney(t, hash = '') {
  const {root, shadow, win, dom, document, assigned, click} = await mount(t, hash);
  const entries = [{state: win.history.state, url: '/artists/udtt' + hash}];
  const frames = new Map(), scrolls = [], focuses = [];
  let index = 0, serial = 0, cleanup;
  const move = url => {
    const {href, pathname, search, hash} = new URL(url, win.location.origin);
    Object.assign(win.location, {href, pathname, search, hash});
  };
  win.history = {
    get state() { return entries[index].state; },
    replaceState(state, _, url) { entries[index] = {state, url}; move(url); },
    pushState(state, _, url) { entries.splice(++index, Infinity, {state, url}); move(url); },
    go(delta) {
      index += delta;
      move(entries[index].url);
      win.dispatchEvent(new Event('popstate'));
      win.dispatchEvent(new Event('hashchange'));
    },
  };
  win.scrollTo = ({top}) => { scrolls.push(top); win.scrollY = top; };
  Object.defineProperty(shadow, 'activeElement', {get() {
    const active = focuses.at(-1)?.node;
    return active?.isConnected ? active : null;
  }});
  Object.defineProperty(document, 'activeElement', {get: () => shadow.activeElement ? shadow.host : document.body});
  const prototype = dom.HTMLElement.prototype, originalFocus = prototype.focus;
  prototype.focus = function(options) {
    if (this.getRootNode() === shadow) focuses.push({node: this, options});
    originalFocus.call(this, options);
  };
  t.after(() => { cleanup?.(); prototype.focus = originalFocus; });
  const adapter = {};
  runInNewContext(releaseReturn, {
    module: adapter, window: win, document, history: win.history, location: win.location,
    HTMLAnchorElement: dom.HTMLAnchorElement, getComputedStyle: () => ({visibility: 'visible'}),
    requestAnimationFrame(fn) { frames.set(++serial, fn); return serial; },
    cancelAnimationFrame(id) { frames.delete(id); },
    require(name) { assert.equal(name, 'react'); return {useEffect(fn) { cleanup = fn(); }}; },
  });
  adapter.exports.default();
  const settle = async () => { await new Promise(resolve => setImmediate(resolve)); };
  const flush = () => {
    const pending = [...frames.values()];
    frames.clear();
    for (const a of root.querySelectorAll('a[href]')) a.getClientRects ??= () => [{}];
    pending.forEach(fn => fn());
  };
  const open = async (node, modifiers = {}) => {
    const anchor = node.closest('a');
    const event = Object.assign(new Event('click', {cancelable: true}), {
      button: 0, composedPath: () => [node, anchor, root, shadow, shadow.host, document, win],
    }, modifiers);
    win.dispatchEvent(event);
    assert.equal(event.defaultPrevented, false);
    const native = click(node, modifiers);
    await settle();
    flush();
    return native;
  };
  const links = href => [...root.querySelectorAll('article.ud-edition a[href]')].filter(a => a.getAttribute('href') === href);
  return {root, shadow, win, scrolls, focuses, entries, assigned, links, settle, flush, open, cleanup};
}

for (const hash of ['', '#/udtt/works', '#/udtt/works?type=release', '#/udtt/works?type=release&q=VIPER']) {
  test('UDTT 封面、发行名和详情链接分别返回原入口 ' + (hash || '首页'), async t => {
    const h = await releaseJourney(t, hash);
    const hrefs = [...h.root.querySelectorAll('article.ud-edition a.ud-sleeve')].map(a => a.getAttribute('href'));
    assert.equal(hrefs.length, hash.includes('VIPER') ? 1 : 3);
    for (const method of ['history', 'native']) for (const href of hrefs) for (const position of [0, 1, 2]) {
      assert.equal(h.links(href).length, 3);
      const trigger = h.links(href)[position];
      trigger.focus();
      h.win.scrollY = 423;
      await h.open(trigger.querySelector('img') ?? trigger);
      assert.equal(h.win.location.hash, href);
      const oldScrollCount = h.scrolls.length;
      const oldFocusCount = h.focuses.length;
      if (method === 'native') await h.open(h.root.querySelector('a.ud-back'));
      else { h.win.history.go(-1); await h.settle(); h.flush(); }
      assert.equal(h.shadow.activeElement, h.links(href)[position], method + ' ' + href + ' #' + position);
      assert.equal(h.focuses.slice(oldFocusCount).filter(f => f.node === h.shadow.activeElement).length, 1);
      assert.equal(h.focuses.at(-1).options.preventScroll, true);
      assert.deepEqual(h.scrolls.slice(oldScrollCount), [423]);
      assert.deepEqual(Object.keys(h.win.history.state), ['sol15Review']);
    }
  });
}

test('UDTT 前进后再次后退仍回原链接，取消导航不产生记录', async t => {
  const h = await releaseJourney(t);
  const trigger = h.root.querySelector('article.ud-edition .ud-text-link');
  const href = trigger.getAttribute('href');
  await h.open(trigger, {ctrlKey: true});
  assert.equal(h.entries.length, 1);
  const identity = trigger.dataset.actionIdentity;
  trigger.dataset.actionIdentity = '{}';
  await h.open(trigger);
  assert.equal(h.entries.length, 1);
  trigger.dataset.actionIdentity = identity;
  await h.open(trigger);
  for (const delta of [-1, 1, -1]) {
    h.win.history.go(delta); await h.settle(); h.flush();
    if (delta < 0) assert.equal(h.shadow.activeElement, h.links(href)[2]);
    else assert.equal(h.shadow.activeElement.tagName, 'MAIN');
  }
  assert.deepEqual(h.assigned, []);
});

test('UDTT 时间轴的独立发行入口仍由原生页面恢复', async t => {
  const h = await releaseJourney(t, '#/udtt/timeline');
  const link = h.root.querySelector('a[data-udtt-event-release]');
  const href = link.getAttribute('href');
  h.win.scrollY = 214;
  await h.open(link);
  assert.equal(h.win.location.hash, href);
  h.win.history.go(-1); await h.settle();
  const nativeCount = h.focuses.length;
  h.flush();
  assert.equal(h.focuses.length, nativeCount);
  assert.equal(h.shadow.activeElement.getAttribute('href'), href);
  assert.equal(h.win.scrollY, 214);
});

test('UDTT 首页普通目录入口和原 MV 不由发行补焦接管', async t => {
  const h = await releaseJourney(t);
  const href = '#/udtt/works';
  const directory = () => [...h.root.querySelectorAll('a[href]')].filter(a => a.getAttribute('href') === href);
  assert.ok(directory().length > 1);
  await h.open(directory().at(-1));
  h.win.history.go(-1); await h.settle();
  const nativeCount = h.focuses.length;
  h.flush();
  assert.equal(h.focuses.length, nativeCount);
  const link = h.root.querySelector('a[data-udtt-mv]');
  assert.equal((await h.open(link)).defaultPrevented, false);
  const route = production.readRoute(link.getAttribute('href'));
  assert.equal(route.work, mv.bindings[0].workId);
  assert.equal(route.artistReturn, '/artists/udtt');
  assert.equal(h.focuses.length, nativeCount);
});

test('UDTT 其他操作、入口变化、弹窗或页面卸载后不补焦', async t => {
  const h = await releaseJourney(t);
  for (const reason of ['keydown', 'pointerdown', 'wheel', 'touchstart', 'pagehide', 'focus', 'modal', 'hidden', 'count', 'action', 'href', 'index', 'path', 'unmount']) {
    const trigger = h.root.querySelector('article.ud-edition .ud-text-link');
    const href = trigger.getAttribute('href');
    await h.open(trigger);
    h.win.history.go(-1); await h.settle();
    const target = h.links(href)[2];
    const state = h.win.history.state.sol15Review;
    const oldState = {...state};
    if (reason === 'focus') h.root.querySelector('a.ud-brand').focus();
    else if (reason === 'modal') h.root.querySelector('main').setAttribute('aria-modal', 'true');
    else if (reason === 'hidden') target.hidden = true;
    else if (reason === 'count') h.links(href)[1].remove();
    else if (reason === 'action') target.classList.remove('ud-text-link');
    else if (reason === 'href') state.focus = href + '-other';
    else if (reason === 'index') state.index++;
    else if (reason === 'path') state.path += '-other';
    else if (reason === 'unmount') h.cleanup();
    else h.win.dispatchEvent(new Event(reason));
    const before = h.focuses.length;
    h.flush();
    assert.equal(h.focuses.length, before, reason);
    Object.assign(state, oldState);
    if (reason === 'modal') h.root.querySelector('main').removeAttribute('aria-modal');
    h.win.history.go(1); await h.settle(); h.flush();
    h.win.history.go(-1); await h.settle(); h.flush();
  }
});

test('UDTT 连看两张发行，前进再后退仍按每次实际点击返回标题和详情', async t => {
  const h = await releaseJourney(t, '#/udtt/works?type=release');
  const [a, b] = [...h.root.querySelectorAll('article.ud-edition a.ud-sleeve')].map(link => link.getAttribute('href'));
  const go = async delta => { h.win.history.go(delta); await h.settle(); h.flush(); };
  h.win.scrollY = 248;
  await h.open(h.links(a)[1]);
  await h.open(h.root.querySelector('a.ud-back'));
  assert.equal(h.shadow.activeElement, h.links(a)[1]);
  h.win.scrollY = 619;
  await h.open(h.links(b)[2]);
  for (let pass = 0; pass < 2; pass++) {
    await go(-1);
    assert.ok(h.shadow.activeElement === h.links(b)[2], '第二张的详情链接');
    assert.equal(h.win.scrollY, 619);
    await go(-1);
    assert.equal(h.win.location.hash, a);
    await go(-1);
    assert.ok(h.shadow.activeElement === h.links(a)[1], '第一张的标题');
    assert.equal(h.win.scrollY, 248);
    if (!pass) await go(3);
  }
  // Replacing the first visit with a cover discards the previous title.
  await h.open(h.links(a)[0]);
  assert.equal(h.entries.length, 2);
  await go(-1);
  assert.ok(h.shadow.activeElement === h.links(a)[0]);
  assert.deepEqual(h.assigned, []);
});

test('UDTT 在详情中另开团内目录，回到更早的列表仍定位原文字入口', async t => {
  const h = await releaseJourney(t);
  const trigger = h.root.querySelector('article.ud-edition .ud-text-link');
  const href = trigger.getAttribute('href');
  await h.open(trigger);
  const directory = [...h.root.querySelectorAll('a[href]')].find(a => a.getAttribute('href') === '#/udtt/works' && !a.matches('a.ud-back'));
  assert.ok(directory);
  await h.open(directory);
  assert.equal(h.win.location.hash, '#/udtt/works');
  for (let i = 0; i < 2; i++) { h.win.history.go(-1); await h.settle(); h.flush(); }
  assert.ok(h.shadow.activeElement === h.links(href)[2]);
});
