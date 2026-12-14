'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const {renderToReadableStream} = require('react-dom/server');
const {parse} = require('next/dist/compiled/node-html-parser');
const {registry, artistCatalog, bundlePages, renderArtist} = require('./fixtures/current-artist-pages.cjs');
const {artistJourneys} = require('./fixtures/artist-journey-routes.cjs');

const slugs = [
  'genblue', 'badvillain', 'vcha', 'hitgs', 'atheart', 'idle', 'izone',
  'fromis9', 'everglow', 'rocketpunch', 'cherrybullet', 'weeekly', 'wooah',
];
const {pages} = bundlePages();
const normalize = text => text.replace(/\s+/g,'').toLowerCase();
const nameKey = text => text.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
const mainText = page => normalize((page.querySelector('main') || page).text);
const identity = '[data-member-layout][data-member-id], [data-member-module="identity"][data-member-id]';
const naheeId = 'recvxAPQCFUlxH'; // SPIA, outside all 13 rosters.

// renderArtist provides an explicit route and catalog. A cold share has neither.
// Give the real page only the query sent with its incoming request.
async function firstResponse(slug, href) {
  const url = new URL(href,'https://stage.invalid');
  assert.equal(url.pathname,'/artists/'+slug);
  const searchParams = Promise.resolve(Object.fromEntries(url.searchParams));
  const stream = await renderToReadableStream(React.createElement(pages[slug],{searchParams}));
  await stream.allReady;
  return parse(await new Response(stream).text());
}

// An unknown catalog is not a known empty collection. An absent request, a
// failed request, a real zero and a ready catalog have different meanings.
const filmGroups = ['izone','fromis9','cherrybullet','rocketpunch','weeekly','everglow','idle'];
const queueGroups = [...filmGroups.filter(s=>s!=='idle'),'genblue','wooah'];
const emptyRelation = /暂未收录.*?作品关联|暂未收录关联作品|尚无可显示的已有作品关联|暂无已确认的成员 MV 关联|暂无已确认的本 MV 成员关联|暂无已关联的本 MV 成员|此视频暂无对应的手帐记录/;
const noResults = /没有符合条件的影像|暂时没有找到|(?:^|\D)0\s*个影像|(?:^|\D)0\s*项结果/;
function records(group,score=null,watched='') {
  const c=structuredClone(artistCatalog(group));
  for (const item of c.groups) Object.assign(item,{average:null,ratedCount:0,note:''});
  for (const member of c.members) Object.assign(member,{favorite:null,note:''});
  for (const rating of c.ratings) Object.assign(rating,{score:null,stylingScore:null,note:'',memory:''});
  for (const w of c.works) Object.assign(w,{watched,score,stageScore:score,note:''});
  return c;
}
async function states(group,query) {
  const cold=await firstResponse(group.slug,group.path+'?'+new URLSearchParams(query));
  const pending=parse(await renderArtist(group,query,null,{loading:true,canEdit:false}));
  const failure=parse(await renderArtist(group,query,null,{loading:false,error:'目录中断',canEdit:false}));
  assert.ok(failure.text.includes('目录中断'),group.slug);
  assert.ok(failure.querySelectorAll('button').some(b=>/重新读取|重试/.test(b.text)),group.slug+' retry');
  return [cold,pending,failure];
}

for (const slug of [...filmGroups,'atheart','hitgs','vcha','wooah']) {
  test(slug+' profiles wait for the actual relationships and keep retry available',async()=>{
    const group=registry.find(g=>g.slug===slug);
    const data=records(group);
    const people=data.members.filter(m=>m.groupIds.includes(group.groupId)||m.formerGroupIds?.includes(group.groupId));
    assert.ok(people.length);
    for (const person of people) {
      const query={section:'members',member:person.id};
      const [cold,pending,failure]=await states(group,query);
      for(const doc of [cold,pending,failure]) {
        assert.ok(!emptyRelation.test(doc.text),person.id+' mislabeled unknown relationships');
        assert.ok(doc.querySelector('[data-member-id="'+person.id+'"]'));
      }
      for(const doc of [cold,pending]) assert.ok(doc.querySelectorAll('[role="status"]').some(p=>p.text.includes('读取')),person.id);
      const ready=parse(await renderArtist(group,query,data,{canEdit:false}));
      if (slug==='atheart' && person.id==='recvxAPQCFJ093') assert.match(ready.text,/暂未收录关联作品/);
      else assert.ok(!emptyRelation.test(ready.text),person.id+' known relationships');
    }
  });
}

for (const slug of ['genblue','wooah']) {
  test(slug+' media pages keep failed member lists separate from a verified empty cast',async()=>{
    const group=registry.find(g=>g.slug===slug);
    const media=artistJourneys(slug).filter(r=>r.kind==='media'&&(slug==='wooah'||r.format==='mv'));
    assert.equal(media.length,slug==='wooah'?24:4);
    let empty=0;
    const data=records(group);
    for(const item of media) {
      const query=Object.fromEntries(new URL(item.url,'https://stage.invalid').searchParams);
      const [cold,pending,failure]=await states(group,query);
      const ready=parse(await renderArtist(group,query,data,{canEdit:false}));
      for(const doc of [cold,pending,failure]) assert.ok(!emptyRelation.test(doc.text),item.url+' unknown relation');
      if(item.format==='mv') assert.ok(failure.text.includes('暂时无法读取本 MV 成员'),item.url);
      if(slug==='wooah') {
        const at=doc=>doc.querySelector('.wa-work-detail .wa-action')?.getAttribute('href');
        const target=at(ready);
        assert.ok(target?.startsWith('/?view=works&'),item.url);
        for(const doc of [cold,pending,failure]) {
          assert.equal(at(doc),target,item.url);
          assert.ok(!doc.text.includes('前往官方视频'));
          assert.ok(!doc.text.includes('观看状态：'));
        }
        assert.ok(failure.text.includes('暂时无法读取评分和观看记录。'));
        if(ready.text.includes('暂无已确认的本 MV 成员关联。')) empty++;
      }
    }
    if(slug==='wooah') assert.equal(empty,3);
  });
}

for (const slug of queueGroups) {
  test(slug+' queue totals wait for records and real empty results remain visible',async()=>{
    const group=registry.find(g=>g.slug===slug);
    for(const queue of ['tonight','unrated','rewatch']) {
      const query={section:'works',queue};
      for(const doc of await states(group,query)) {
        assert.ok(!noResults.test(doc.text),slug+' '+queue+' reported empty before reading records');
      }
      const full=records(group,queue==='rewatch'?9:null,queue==='tonight'?'':'已观看');
      const available=parse(await renderArtist(group,query,full,{canEdit:true}));
      assert.ok(!noResults.test(available.text),slug+' '+queue+' omitted matching records');
      assert.ok(available.querySelector('article[data-media-id],.wa-video-index a,.gb-video-list a'),slug+' '+queue);
      const empty=parse(await renderArtist(group,query,records(group,0,'已观看'),{canEdit:true}));
      assert.ok(noResults.test(empty.text),slug+' '+queue+' hid a real empty result');
    }
    // A plain search can be answered from the public films alone.
    const publicSearch=parse(await renderArtist(group,{section:'works',q:'no-hit-2387'},null,{loading:true}));
    assert.ok(noResults.test(publicSearch.text),slug+' delayed a public search');
  });
}

const profiles = new Set(), directories = new Set();
for (const slug of slugs) {
  const group = registry.find(g => g.slug === slug);
  const people = artistCatalog(group).members.filter(m =>
    m.groupIds.includes(group.groupId) || m.formerGroupIds?.includes(group.groupId));
  const sections = artistJourneys(slug).filter(r => r.kind === 'section' &&
    ['members','works','updates'].includes(r.section) && (!r.format || r.format === 'stage'));
  let homepage;

  for (const {id,stageName} of people) {
    const href = group.path+'?'+new URLSearchParams({section:'members',member:id});
    profiles.add(href);
    test(slug+' / '+stageName+' has the requested identity in the first response',async () => {
      const doc = await firstResponse(slug,href);
      const cards = doc.querySelectorAll(identity);
      assert.deepEqual(cards.map(node => node.getAttribute('data-member-id')),[id],href);
      const card = cards[0];
      assert.ok(!card.closest('[hidden],[inert],[aria-hidden="true"]'),href);
      // GENBLUE puts the English name in the portrait alt. BADVILLAIN places
      // it below the heading. The other profiles show it with the identity.
      const labels = [
        card.text,
        ...card.querySelectorAll('img[alt]').map(img => img.getAttribute('alt')),
        ...doc.querySelectorAll('h1,h2,h1 + p').map(node => node.text),
      ];
      assert.ok(labels.some(text => nameKey(text).includes(nameKey(stageName))),href+' expected '+stageName);
    });
  }

  for (const {section,format,url,expectedHeading} of sections) {
    directories.add(url);
    test(slug+' / '+(format || section)+' opens the requested section in the first response',async () => {
      const doc = await firstResponse(slug,url);
      homepage ??= await firstResponse(slug,group.path);
      // Several homepages already have a subsection with the same heading.
      assert.ok(mainText(doc)!==mainText(homepage),url+' unexpectedly showed the group homepage');
      const headings = doc.querySelectorAll('h1,h2').map(h => normalize(h.text));
      assert.ok(headings.some(t => t.includes(normalize(expectedHeading))),url+' expected '+expectedHeading);
      assert.ok(!doc.querySelector(identity),url);
      if (format === 'stage') {
        const filter = 'option[value="stage"][selected],a[aria-current="page"][href*="format=stage"],button[aria-pressed="true"]';
        assert.ok(doc.querySelectorAll(filter).some(node => /舞台|表演/.test(node.text)),url+' expected the active stage filter');
      }
      if (section === 'members') {
        const localPeople = new Set(people.map(m => m.id));
        const destinations = doc.querySelectorAll('a[href*="member="]').map(a =>
          new URL(a.getAttribute('href'),'https://stage.invalid')).filter(link => link.pathname === group.path);
        assert.ok(destinations.length,url+' expected usable member links');
        for (const link of destinations) assert.ok(localPeople.has(link.searchParams.get('member')),link.href);
        assert.ok(!localPeople.has(naheeId));
        const invalid = await firstResponse(slug,url+'&member='+naheeId);
        assert.ok(!invalid.querySelector(identity),url+' resolved a member of another group');
        assert.match(mainText(invalid),/未找到|暂不可用/,url+' expected an unavailable member message');
      }
    });
  }
}

test('the share sample covers 93 current and historical profiles and 51 directories across 13 groups',() => {
  assert.equal(new Set(slugs).size,13);
  assert.equal(profiles.size,93);
  assert.equal(directories.size,51);
  const spia = registry.find(g => g.slug === 'spia');
  assert.ok(artistCatalog(spia).members.some(m => m.id === naheeId && m.groupIds.includes(spia.groupId)));
});

for (const slug of filmGroups) {
  test(slug+' keeps both the image and caption on the exact site version before and after catalog arrival', async () => {
    const group = registry.find(g => g.slug === slug);
    const {media} = slug === 'idle' ? require('../data/runtime/idle-design-public.json') : require('../data/'+slug+'-public.json');
    const catalog = artistCatalog(group);
    const expected = media.filter(f => slug !== 'idle' || f.kind === 'mv');
    const scope = slug === 'idle' ? '.idv-library-scope[data-media-kind="mv"] .idv-film' : 'article[data-media-id]';
    for (const format of [null, 'mv', 'stage']) {
      const query = {section:'works', ...(format && {format})};
      const from = group.path+'?'+new URLSearchParams(query);
      const visible = expected.filter(f => slug === 'idle' || !format || f.kind === format);
      const initial = await firstResponse(slug,from);
      const loading = parse(await renderArtist(group,query,null,{loading:true}));
      const ready = parse(await renderArtist(group,query,catalog));
      for (const page of [initial,loading,ready]) {
        const cards = page.querySelectorAll(scope);
        assert.equal(cards.length,visible.length,from);
        for (const [i,card] of cards.entries()) {
          const film = slug === 'idle' ? visible[i] : visible.find(f => f.id === card.getAttribute('data-media-id'));
          assert.ok(film,from);
          const work = catalog.works.find(w => w.id === (film.workId || film.id));
          assert.ok(work?.groupIds.includes(group.groupId) && !work.placeholder,film.title);
          assert.equal(film.url || film.sourceUrl, film.kind === 'stage' ? work.stage?.url : work.url,film.title);
          const actions = card.querySelectorAll('a[href]');
          assert.equal(actions.length,2,film.title);
          assert.ok(actions.some(a => a.querySelector('img')) && actions.some(a => a.text.trim()));
          for (const a of actions) {
            assert.equal(a.hasAttribute('target'),false);
            const u = new URL(a.getAttribute('href'),'https://stage.invalid');
            assert.equal(u.origin+u.pathname,'https://stage.invalid/');
            assert.deepEqual(u.searchParams.getAll('work'),[work.id]);
            assert.equal(u.searchParams.get('video') || 'mv',film.kind);
            assert.deepEqual(u.searchParams.getAll('returnTo'),[from]);
          }
        }
      }
    }
  });
}

for (const slug of filmGroups.filter(s => s !== 'idle')) {
  test(slug+' keeps approved film cards on site when a catalog read fails, including home and releases', async () => {
    const group = registry.find(g => g.slug === slug);
    const {media} = require('../data/'+slug+'-public.json');
    const routes = artistJourneys(slug).filter(r => r.kind === 'release' ||
      (r.kind === 'section' && ['overview','records','works'].includes(r.section)));
    const seen = new Set();
    const cards = doc => doc.querySelectorAll('article[data-media-id]').map(card => ({
      id:card.getAttribute('data-media-id'),
      actions:card.querySelectorAll('a[href]').map(a => ({
        href:a.getAttribute('href'), target:a.getAttribute('target'), cover:!!a.querySelector('img'), label:a.text.trim(),
      })),
    }));
    for (const {url} of routes) {
      const query = Object.fromEntries(new URL(url,'https://stage.invalid').searchParams);
      const pending = cards(parse(await renderArtist(group,query,null,{loading:true,canEdit:false})));
      if (!pending.length) continue;
      const failed = parse(await renderArtist(group,query,null,{loading:false,error:'目录中断',canEdit:false}));
      assert.ok(failed.text.includes('目录中断'),url);
      assert.ok(failed.querySelectorAll('button').some(b => /重新读取|重试/.test(b.text)),url);
      assert.deepEqual(cards(failed),pending,url);
      for (const {id,actions} of pending) {
        const film = media.find(f => f.id === id);
        assert.ok(film,id);
        seen.add(film.videoId);
        assert.deepEqual(actions.map(a => a.cover),[true,false],id);
        for (const action of actions) {
          assert.ok(!action.target,id);
          const target = new URL(action.href,'https://stage.invalid');
          assert.equal(target.origin+target.pathname,'https://stage.invalid/');
          assert.equal(target.searchParams.get('work'),film.workId);
          assert.equal(target.searchParams.get('video') || 'mv',film.kind);
          assert.equal(target.searchParams.get('returnTo'),url);
        }
      }
    }
    assert.deepEqual(seen,new Set(media.map(f => f.videoId)));
  });
}
