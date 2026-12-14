const assert = require('node:assert/strict');
const test = require('node:test');
const {parse} = require('next/dist/compiled/node-html-parser');
const {registry, nativeSlugs, renderArtist} = require('./fixtures/current-artist-pages.cjs');
const groups = require('./fixtures/artist-media-order.cjs');

function cardOrder(document, videoSelector, releaseSelector, route) {
  const cards = document.querySelectorAll(videoSelector + (releaseSelector ? ', ' + releaseSelector : ''));
  const videos = document.querySelectorAll(videoSelector);
  assert.ok(videos.length, route + ' video card ' + videoSelector);
  if (releaseSelector) {
    const releases = document.querySelectorAll(releaseSelector);
    assert.ok(releases.length, route + ' release card ' + releaseSelector);
    assert.equal(cards[0], videos[0], route + ' must present its first MV before its first release');
  }
}

function navigationOrder(document, route) {
  const menus = document.querySelectorAll('nav,.sr-row-links,.nj-library-nav,.bf-tabs');
  for (const menu of menus) {
    const labels = menu.querySelectorAll('a,button').map(link=>link.text.trim());
    const video = labels.findIndex(label=>/^(?:MV(?: 与舞台)?|影像)(?:\s*(?:\d+|↓))?$/.test(label));
    const release = labels.findIndex(label=>/^(?:音乐|发行|唱片发行)(?:\s*(?:\d+|↓))?$/.test(label));
    if (video >= 0 && release >= 0) assert.ok(video < release, route + ' navigation ' + labels.join(' / '));
  }
}

const reactGroups = registry.filter(group=>!nativeSlugs.has(group.slug));
test('the MV order fixtures cover every React group design', () => {
  assert.deepEqual([...groups.keys()].sort(), reactGroups.map(group=>group.slug).sort());
});

for (const group of reactGroups) {
  test(group.slug + ' presents MV cards before releases on its home and works pages', async () => {
    const scope = groups.get(group.slug);
    for (const [query, video, release] of [
      [{}, scope.homeVideo, scope.homeRelease],
      [{section:'works'}, scope.worksVideo, scope.worksRelease],
      ...(scope.recordsVideo ? [[{section:'records'}, scope.recordsVideo, scope.recordsRelease]] : []),
    ]) {
      const document = parse(await renderArtist(group, query));
      const route = group.path + (query.section ? '?section=' + query.section : '');
      cardOrder(document, video, release, route);
      navigationOrder(document, route);
    }
  });
}

const cases = require('../../../docs/codex/evidence/20261122-v211/react-featured-mv-targets.json').cards;

const heroWorks = [
  ['ive', 'LOVE DIVE', 'recvxyHuKMaCIP', 'ive-release-love-dive'],
  ['geenius', 'Voyage', 'rec28ldfRTrPmh', 'voyage'],
  ['spia', 'Daddy’s Little Girl', 'rec28ldfRTrPua', 'deeeep'],
  ['everglow', 'CODE', 'recvxyH5pznMiW', 'everglow-bugs-4141746'],
  ['rocketpunch', 'BOOM', 'recvxyH5pzPAfy', 'rocketpunch-bugs-4090900'],
  ['cherrybullet', 'P.O.W! (Play On the World)', 'recvxyH5pza4kq', 'cherrybullet-bugs-4084323'],
  ['weeekly', 'LIGHTS ON', 'recvxyH5pzCrq5', 'weeekly-bugs-4104137'],
];

test('home hero links open the exact MV before the original release in reading and tab order', async () => {
  for (const [slug, title, workId, releaseId] of heroWorks) {
    const group = reactGroups.find(item=>item.slug===slug);
    const hero = groups.get(slug).hero;
    const query = {section:'overview'};
    const pages = [await renderArtist(group,query,null,{loading:true}),await renderArtist(group,query)];
    for (const [index,html] of pages.entries()) {
      const document = parse(html);
      const mv = document.querySelector(hero.video);
      const release = document.querySelector(hero.release);
      const loadingArtistProfile=slug==='ive'&&index===0;
      assert.ok(mv,slug+' must offer its featured video');
      if(loadingArtistProfile){
        assert.equal(document.querySelector('.ive-artist-name h1').text,'IVE');
        assert.equal(release,null,'period navigation loads below the artist and members');
      }else assert.ok(release,slug+' must offer its release destination');
      const firstWork = document.querySelector('main').querySelectorAll('a[href]').find(link=>{
        const url = new URL(link.getAttribute('href'),'https://site.invalid');
        return ['work','media','release'].some(key=>url.searchParams.has(key));
      });
      assert.equal(firstWork,mv,slug+' first individual work or release action');
      const links = document.querySelectorAll('a[href],button');
      assert.ok(links.indexOf(mv) >= 0 && (loadingArtistProfile||links.indexOf(mv) < links.indexOf(release)), slug+' hero order');
      for (const link of [mv,release].filter(Boolean)) {
        assert.equal(link.tagName,'A');
        assert.equal(link.getAttribute('target'),undefined);
        assert.equal(link.getAttribute('tabindex'),undefined);
      }
      assert.ok(mv.text.includes(title) && mv.text.includes('MV'), slug+' identifies its video');
      if(slug==='geenius'){
        const source=require('../data/geenius-native-design.json').works.find(video=>video.type==='MV'&&video.id===workId);
        assert.equal(source.videoId,'KnoZi2E7RDw');
        const art=mv.querySelector('img');
        assert.equal(art.getAttribute('src'),source.preview);
        assert.match(art.getAttribute('alt'),/Voyage.*MV/);
        assert.notEqual(source.preview,require('../data/geenius-native-design.json').releases.find(item=>item.key===releaseId).cover);
      }else assert.equal(mv.querySelector('img'),null, slug+' keeps the album art on the release');
      const watch = new URL(mv.getAttribute('href'),'https://site.invalid');
      assert.equal(watch.origin,'https://site.invalid');
      assert.equal(watch.pathname,'/');
      assert.equal(watch.searchParams.get('work'),workId);
      assert.equal(watch.searchParams.get('returnTo'),group.path+'?section=overview');
      if(loadingArtistProfile)continue;
      const album = new URL(release.getAttribute('href'),'https://site.invalid');
      assert.equal(album.pathname,group.path);
      assert.equal(album.searchParams.get('release'),releaseId);
    }
  }
});

function primaryAction(document, card) {
  if (card.slug === 'idle') return document.querySelector('.idv-hero-mv');
  const selector = card.origin === 'external-before-catalog'
    ? '[data-media-id="' + card.card + '"]'
    : ['data-video-key','data-media-key','data-artist-media'].map(attr=>'[' + attr + '="' + card.card + '"]')
      .concat('[data-genblue-link-trigger="media:' + card.card + '"]').join(', ');
  const item = document.querySelector(selector);
  return item?.getAttribute('href') || item?.tagName === 'BUTTON' ? item : item?.querySelector('a');
}

test('featured MV actions match the exact version present in each catalog, including newly imported works', async () => {
  const imports = require('../data/reviewed-editorial-work-imports.json');
  const {artistCatalog} = require('./fixtures/current-artist-pages.cjs');
  for (const group of reactGroups) {
    const affected = cases.filter(card=>card.slug === group.slug);
    if (!affected.length) continue;
    const catalog = artistCatalog(group);
    const entry = imports.find(item => item.groupId === group.groupId);
    const states = [null, catalog];
    if (entry) states.push({...catalog, works: [...catalog.works, {
      id: entry.workId, groupIds: [group.groupId], song: entry.song, url: 'https://www.youtube.com/watch?v=' + entry.videoId,
      placeholder: null, ratingIds: [], stage: null,
    }]});
    for (const data of states) {
      const document = parse(await renderArtist(group, {}, data, {loading: !data}));
      for (const card of affected) {
        const action = primaryAction(document, card);
        assert.ok(action, group.slug + ' ' + card.sourceVideoId);
        const url = new URL(action.getAttribute('href') || '', 'https://example.invalid');
        const imported = entry?.videoId === card.sourceVideoId && (!data || data.works.some(work => work.id === entry.workId));
        const expected = imported ? entry.workId : card.workId;
        assert.equal(url.searchParams.get('work'), expected, group.slug + ' ' + card.sourceVideoId);
        if (expected) {
          assert.equal(url.pathname, '/');
          assert.equal(url.origin, 'https://example.invalid');
          assert.equal(url.searchParams.get('returnTo'), group.path);
        } else if (card.slug === 'atheart' || card.slug === 'witchx') {
          assert.equal(action.tagName, 'A', group.slug + ' ' + card.card + ' can be opened before hydration');
          assert.equal(url.origin, 'https://example.invalid');
          assert.equal(url.pathname, group.path);
          assert.equal(url.searchParams.get('section'), 'works');
          assert.equal(url.searchParams.get('format'), 'mv');
          assert.equal(url.searchParams.get('media'), card.card);
        }
      }
    }
  }
});

test('ambiguous or outdated public MV sources keep their original destination', async () => {
  const group = reactGroups.find(group=>group.slug === 'cherrybullet');
  const {artistCatalog} = require('./fixtures/current-artist-pages.cjs');
  const card = cases.find(card=>card.slug === group.slug);
  const catalog = artistCatalog(group);
  const approved = catalog.works.find(work=>work.id === card.workId);
  assert.ok(approved);
  for (const works of [
    catalog.works.filter(work=>work.id !== card.workId),
    [...catalog.works, {...approved, id:'ambiguous-fixture-id'}],
    catalog.works.map(work=>work.id === card.workId ? {...work, groupIds:[]} : work),
  ]) {
    const document = parse(await renderArtist(group, {}, {...catalog, works}));
    const href = primaryAction(document, card).getAttribute('href');
    assert.equal(new URL(href).searchParams.get('v'), card.sourceVideoId);
  }
});

test('IZ*ONE Panorama hero and film card share the verified work and source fallback', async () => {
  const group = reactGroups.find(item => item.slug === 'izone');
  const panorama = cases.find(card => card.slug === 'izone' && card.sourceVideoId === 'G8GaQdW2wHc');
  const {artistCatalog} = require('./fixtures/current-artist-pages.cjs');
  const catalog = artistCatalog(group);
  const work = catalog.works.find(item => item.id === panorama.workId);
  const source = require('../data/izone-public.json').media.find(film => film.id === panorama.card).url;
  for (const [data, expected] of [
    [null, panorama.initial],
    [catalog, panorama.ready],
    [{...catalog, works: catalog.works.filter(item => item.id !== work.id)}, source],
    [{...catalog, works: [...catalog.works, {...work, id: 'recDuplicate'}]}, source],
  ]) {
    const document = parse(await renderArtist(group, {}, data, {loading: data === null}));
    const hero = document.querySelector('.iz-screen-rail a');
    const card = primaryAction(document, panorama);
    for (const link of [hero, card]) {
      assert.equal(link.getAttribute('href'), expected);
      assert.equal(link.getAttribute('target'), expected === source ? '_blank' : undefined);
    }
  }
});

const {parseHTML} = require('linkedom');
const {observeGroupOrder, matchesGroupPath, waitForGroupOrder} = require('./browser/group-interaction.js');
const orderSpecs = require('./fixtures/mixed-media-routes.cjs');

// Exercise the browser observer with actual controls and document order. Boxes
// here are synthetic. Only the separate browser run measures CSS on screen.
function observeOrder(html, spec) {
  const {document} = parseHTML(html);
  Object.defineProperty(document, 'defaultView', {value:{
    getComputedStyle:node => ({visibility:node.closest('[style*="visibility:hidden"]') ? 'hidden' : 'visible'}),
  }});
  for (const [index, node] of document.querySelectorAll('*').entries()) {
    const top = Number(node.getAttribute('data-top') ?? index * 20);
    node.getBoundingClientRect = () => ({left:0, top, width:100, height:18, bottom:top + 18});
  }
  return observeGroupOrder(document.querySelector('*'), spec, {x:0,y:0,width:375});
}

function nativeOrderHtml({slug, path}) {
  const load = require('./helpers/public-artist-loader.cjs');
  if (slug === 'udtt') {
    const {render} = load('lib/idol/udtt-native/presentation.mjs');
    const {readReviewUrl, helpers} = load('lib/idol/udtt-native/model.mjs');
    return render({route:readReviewUrl(path), helpers});
  }
  const {mountAstra} = require('./helpers/timeline-production-renderers.cjs');
  const product = {...load('lib/idol/izna-runtime/runtime.mjs'), ...load('lib/idol/' + slug + '-runtime/' + slug + '.mjs')};
  const {readReviewUrl} = load('lib/idol/' + slug + '-runtime/model.mjs');
  const design = require('../data/' + slug + '-editorial.json');
  return mountAstra(product, slug, design, readReviewUrl(design, path));
}

test('browser selectors find the first keyboard actions and required menus on all 100 group routes', async () => {
  assert.equal(new Set(orderSpecs.map(row => row.path)).size, 100);
  assert.equal(new Set(orderSpecs.map(row => row.slug)).size, 51);
  let mixed = 0, menus = 0;
  const homes = new Map();
  for (const spec of orderSpecs) {
    const group = registry.find(row => row.slug === spec.slug);
    const html = nativeSlugs.has(spec.slug) ? nativeOrderHtml(spec)
      : await renderArtist(group, spec.view === 'home' ? {} : {section:spec.view});
    if (spec.view === 'home') homes.set(spec.slug, html);
    else assert.equal(observeOrder(homes.get(spec.slug), spec).ok, false, spec.path + ' cannot pass on home markup');
    const result = observeOrder(html, spec);
    assert.equal(result.ready, true, JSON.stringify(result));
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.equal(result.firstActions, true, spec.path);
    assert.equal(result.focusOrder, spec.mode === 'mixed' ? true : null, spec.path);
    assert.equal(result.navRequired, result.nav.length > 0, spec.path);
    if (result.focusOrder) mixed++;
    if (result.navRequired) menus++;
  }
  assert.equal(mixed, 96);
  assert.equal(menus, 50);
});

test('the browser waits for visible native controls and the actual directory, but never retries a wrong order', async () => {
  const spec = {slug:'genblue', view:'records', video:'.mv', album:'.release', mode:'mixed'};
  const cards = '<button class="mv">MV</button><button class="release">Album</button>';
  const menu = '<nav><a href="#mv">MV</a><a href="#release">发行</a></nav>';
  const hidden = observeOrder('<div style="visibility:hidden">' + menu + cards + '</div>', spec);
  const home = observeOrder('<nav><a href="/" aria-current="page">首页</a></nav>' + cards, spec);
  const missing = observeOrder(cards, spec);
  const ready = observeOrder(menu + cards, spec);
  assert.equal(hidden.mode, 'empty');
  assert.equal(home.mode, 'mixed');
  assert.equal(home.homePending, true);
  const pending = [hidden, home, missing, ready];
  assert.equal(await waitForGroupOrder(() => pending.shift()), ready);
  for (const row of [hidden, home, missing]) {
    const timeout = await waitForGroupOrder(() => row, 0);
    assert.equal(timeout.ok, false);
    assert.ok(timeout.error);
  }
  await assert.rejects(waitForGroupOrder(() => null, 0), /未显示对应卡片/);
  const reversed = observeOrder(menu + cards.replace('class="release"', 'class="release" tabindex="1"'), spec);
  let checks = 0;
  const failure = await waitForGroupOrder(() => ++checks === 1 ? reversed : ready);
  assert.equal(failure.ok, false);
  assert.equal(checks, 1);
});

test('missing, disabled, hidden or out-of-order controls never count as a successful mixed page', () => {
  const spec = {slug:'sample', view:'home', video:'.mv', album:'.release', mode:'mixed'};
  const mv = '<article class="mv"><a href="/mv">MV</a></article>';
  const album = '<button class="release">Album</button>';
  assert.equal(observeOrder(mv + album, spec).ok, true);
  for (const broken of ['<span>MV</span>', '<button disabled>MV</button>', '<a href="/mv" tabindex="-2">MV</a>',
    '<button hidden>MV</button>', '<button aria-disabled="true">MV</button>', '<div inert><button>MV</button></div>']) {
    const result = observeOrder('<article class="mv">' + broken + '</article>' + album, spec);
    assert.equal(result.mode, 'mixed');
    assert.equal(result.focusOrder, null, broken);
    assert.equal(result.ok, false, broken);
  }
  for (const html of [mv, album, album + mv, mv + album.replace('button ', 'button tabindex="1" '),
    mv.replace('article ', 'article data-top="200" ') + album]) {
    assert.equal(observeOrder(html, spec).ok, false, html);
  }
  const featured = {...spec, video:'.featured-mv, .mv', album:'.featured-release, .release'};
  const first = '<a class="featured-mv" href="/first">MV</a>';
  const release = '<button class="featured-release">Release</button>';
  assert.equal(observeOrder(first + release + mv + album, featured).ok, true);
  assert.equal(observeOrder(mv + album, featured).ok, false);
  assert.equal(observeOrder(first + mv + album, featured).ok, false);
});

test('the native shortcuts, keyboard order and single-kind controls are independently required', () => {
  const spec = {slug:'ifeye', view:'home', video:'.mv', album:'.release', mode:'mixed'};
  const mv = '<a class="mv" href="/mv">MV</a>';
  const album = '<a class="release" href="/album">Album</a>';
  const videoLink = '<a href="#mv"><span>MV</span><span aria-hidden="true">↗</span></a>';
  const releaseLink = '<a href="#release">发行作品↗</a>';
  const nav = contents => '<nav>' + contents + '</nav>';
  const both = nav(videoLink + releaseLink);
  assert.deepEqual(observeOrder(both + mv + album, spec).nav, [true]);
  for (const links of ['', videoLink, releaseLink, releaseLink + videoLink,
    videoLink.replace('href', 'hidden href') + releaseLink, videoLink + releaseLink.replace('href','tabindex="1" href')]) {
    assert.equal(observeOrder(nav(links) + mv + album, spec).ok, false, links);
  }
  const one = {...spec, view:'works', path:'/artists/ifeye?section=works', mode:'video'};
  const single = observeOrder(both + mv, one);
  assert.equal(single.ok, true);
  assert.equal(single.focusOrder, null);
  assert.equal(observeOrder(both + mv.replace('href','tabindex="-1" href'), one).ok, false);
  const location = suffix => new URL('http://127.0.0.1:8873' + one.path + suffix);
  assert.equal(matchesGroupPath(one, location('&format=mv')), true);
  assert.equal(matchesGroupPath(one, location('&format=stage')), false);
  assert.equal(matchesGroupPath(one, location('&format=mv&member=other')), false);
});
