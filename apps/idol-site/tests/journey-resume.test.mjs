import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {buildSync} from 'esbuild';
import pages from './fixtures/current-artist-pages.cjs';
import qaNavigation from './browser/qa-navigation.cjs';
import journeys from './fixtures/artist-journey-routes.cjs';
import videos from './fixtures/alternative-viewing.cjs';
import load from './helpers/public-artist-loader.cjs';
import renderers from './helpers/timeline-production-renderers.cjs';
import {homeTimingTarget, matchesSampleMv, speedSample} from './browser/catalog-speed-targets.mjs';
import {journeyOptions, journeyPlan, localDestination, releaseReturnPlan, releaseDestination, matchesImportedVideo, matchesScoreScope, ReceiptError, ResumeError, startJourney} from './browser/qa-journeys.mjs';

const options = search => journeyOptions(new URLSearchParams(search));
const inventory = pages.registry.map(group => {
  const data = pages.artistCatalog(group);
  const belongs = row => row.groupIds.includes(group.groupId) || row.formerGroupIds?.includes(group.groupId);
  return {
    ...group,
    members:data.members.filter(belongs).map(m => m.id),
    works:data.works.filter(belongs).map(w => ({id:w.id, title:w.song || w.name, mv:!!w.url && !w.placeholder, stage:!!w.stage})),
    routes:[...journeys.artistJourneys(group.slug), ...journeys.nativeMemberJourneys(group.slug)],
  };
});
function planFor(search, groups = inventory) {
  const settings = options(search);
  if (settings.inventoryMode === 'library') groups = groups.map(g => ({...g, routes:[]}));
  return journeyPlan(groups, settings, videos);
}

test('anonymous navigation preserves the RSC variant for Forward while excluding identity and write headers',()=>{
  const route={accept:'text/x-component',rsc:'1','x-vinext-rsc-state-fingerprint':'from-list','next-router-state-tree':'artist'};
  const excluded={cookie:'test',authorization:'test','x-vinext-revalidate':'test','next-action':'test','x-user-id':'test'};
  assert.deepEqual(qaNavigation.publicRequestHeaders({...route,...excluded}),route);
  assert.deepEqual(qaNavigation.publicRequestHeaders({...excluded,...route,rsc:'0'}),{accept:route.accept});
  assert.deepEqual(qaNavigation.publicRequestHeaders(excluded),{accept:'*/*'});
  const variant={'content-type':route.accept,vary:'RSC','x-vinext-rsc-build-id':'sample'};
  assert.deepEqual(qaNavigation.publicResponseHeaders({...variant,'set-cookie':['test'],location:'/',...excluded}),variant);
});

test('release returns split 135 ordinary pages and eleven release filters without changing their origins',()=>{
  const plan=(mode,params={})=>releaseReturnPlan(inventory,{part:0,parts:1,mode,...params});
  for(const [mode,count] of [['directory',135],['filtered',11]]){
    const all=plan(mode);
    const parts=Array.from({length:4},(_,part)=>plan(mode,{part,parts:4})).flat();
    assert.equal(new Set(all.map(r=>r.url)).size,count);
    assert.equal(parts.length,count);
    assert.deepEqual(new Set(parts.map(r=>r.url)),new Set(all.map(r=>r.url)));
    for(const row of all){
      assert.notEqual(row.slug,'udtt');
      assert.equal(row.source,'/artists/'+row.slug);
      assert.equal(row.url.includes('format=release'),mode==='filtered');
    }
  }
  assert.equal(plan('directory',{slug:'unis'}).length,2);
  assert.throws(()=>plan('other'),/模式/);
});

test('release return checks reject other artists, fragments, ambiguous releases and media links',()=>{
  const origin='http://127.0.0.1:8873', base='/artists/ive';
  const release=base+'?section=works&release=love-dive';
  const accepts=path=>releaseDestination(base,new URL(path,origin),origin);
  assert.equal(accepts(release),true);
  assert.equal(accepts(base+'/releases/love-dive?from=overview'),true);
  for(const wrong of [release+'#track',release+'&release=b',release+'&media=b',release+'&member=x',
    release+'&work=w',release+'&track=2',release.replace('ive','idle'),'https://example.org'+release,
    base+'/releases/',base+'/releases/detail/path',base+'?section=works&release=']){
    assert.equal(accepts(wrong),false,wrong);
  }
});

test('each timing target is a specific MV in the public group inventory',()=>{
  const expected={
    ive:['Y8JFxS1HlDo','rNGPgQB4Be8'],
    adya:['v08zVNXb4is','v08zVNXb4is'],
    cherrybullet:['85h-tVHNasg','85h-tVHNasg'],
  };
  assert.deepEqual(pages.registry.filter(g=>speedSample(g.slug)).map(g=>g.slug).sort(),Object.keys(expected).sort());
  for(const [slug, videos] of Object.entries(expected)){
    const group=pages.registry.find(g=>g.slug===slug);
    const {works}=pages.artistCatalog(group);
    const sample=speedSample(slug);
    const targets=[sample.home, sample.works].map(id=>works.find(w=>w.id===id&&w.groupIds.includes(group.groupId)));
    assert.deepEqual(targets.map(w=>new URL(w.url).searchParams.get('v')),videos);
    if(slug==='cherrybullet')assert.equal(targets[1].stage.videoId,'qtf3k5V1Y5M');
  }
});

test('UDTT fallback never counts as the native video control during regular runs',()=>{
  const native={slug:'udtt',home:'[data-home-module="mv"] .ud-film-card'};
  const choose=(s,g=native)=>homeTimingTarget(g,new URLSearchParams(s));
  for (const s of ['', 'udtt=public', 'scope=all', 'scope=all&udtt=native']) {
    assert.equal(choose(s),native);
  }
  const explicit='scope=all&udtt=public';
  const alternative=choose(explicit);
  assert.match(alternative.home,/UDTT 团体与作品/);
  assert.equal(alternative.publicFallback,'rec28ldfRTrPxZ');
  assert.equal(native.publicFallback,undefined);
  const other={slug:'ifeye',home:'.work-card'};
  assert.equal(choose(explicit,other),other);
});

test('do not time a stage, another cut or an old home link as the directory MV',()=>{
  const origin='http://127.0.0.1:8873';
  const home='/artists/cherrybullet';
  const back=home+'?section=works';
  const id=speedSample('cherrybullet').works;
  const target='/?view=works&work='+id+'&returnTo='+encodeURIComponent(back);
  const matches=href=>matchesSampleMv(href,origin,id,back);
  assert.ok(matches(target));
  assert.ok(matches(origin+target+'&video=mv'));
  for(const href of [null, target+'&video=stage', target+'&video=mv&video=stage',
    target+'&work='+id, target+'&returnTo='+home, target+'&part=2', target+'#stage',
    target.replace(encodeURIComponent(back),home), target.replace(id,speedSample('ive').works),
    'https://example.org'+target, target.replace('/?',home+'?')]){
    assert.equal(matches(href),false,href);
  }
});

test('the rated album audio and the read-only official MV cannot trade score scopes',()=>{
  const works=inventory.find(g=>g.slug==='everglow').works;
  const audio=works.find(w=>w.id==='recvxyH5pzrXIE');
  const ordinary=works.find(w=>w.id==='recvxyH5pznMiW');
  const track={members:6,tab:'音源 / MV',scope:'作品与本曲成员评分',audio:'专辑音源 · EVERGLOW - Topic',companion:'观看官方 MV'};
  const mv={members:6,tab:'MV',scope:'MV 与本曲成员评分',audio:'',companion:''};
  assert.equal(matchesScoreScope('everglow',audio,track),true);
  for (const change of [{members:5},{tab:'MV'},{scope:mv.scope},{audio:''},{companion:''}]) {
    assert.equal(matchesScoreScope('everglow',audio,{...track,...change}),false);
  }
  assert.equal(matchesScoreScope('everglow',audio,mv),false);
  assert.equal(matchesScoreScope('everglow',ordinary,track),false);
  assert.equal(matchesScoreScope('everglow',ordinary,mv),true);
  assert.equal(matchesScoreScope('everglow',ordinary,{...mv,members:0}),false);
  assert.equal(matchesScoreScope('everglow',ordinary,{...mv,members:0,scope:'MV 整体评分'}),true);
});

test('old imported links require the final work, source and return path without changing sibling cuts', () => {
  for (const [slug,video,sibling] of [['witchx','DYigxyW8Oiw','blala-moving-mix'],['atheart','b6bSGu1YdRM','atheart:I5-ZVMQVJsQ']]) {
    const group = inventory.find(g => g.slug === slug);
    const workId = 'recNativeMv'+video;
    const updated = {...group, works:[...group.works, {id:workId, mv:true}]};
    const routes = planFor({mode:'media'},[updated]).groups[0].routes;
    const targets = routes.filter(r => r.targetWork);
    assert.equal(targets.length,1);
    assert.equal(routes.find(r=>r.id===sibling).targetWork,undefined);
    const {targetWork:target,url:intermediate} = targets[0];
    const url = 'http://127.0.0.1:8873/?'+new URLSearchParams({view:'works',work:workId,returnTo:group.path+'?section=works&format=mv'});
    const source = 'https://www.youtube.com/watch?v='+video;
    const fields = slug==='atheart'? [undefined,'/artist/atheart/review-originals/video-b6bSGu1YdRM.jpg','播放视频（官方 X）'] : [source];
    assert.ok(matchesImportedVideo(target,url,workId,...fields));
    for (const other of ['http://127.0.0.1:8873'+intermediate,url+'&video=stage',url.replace('returnTo','missing'),url.replace(workId,'wrong')]) {
      assert.equal(matchesImportedVideo(target,other,workId,...fields),false);
    }
    assert.equal(matchesImportedVideo(target,url,'wrong',...fields),false);
    assert.equal(matchesImportedVideo(target,url,workId,undefined,'wrong','播放视频（官方 X）'),false);
    assert.equal(matchesImportedVideo(target,url,workId,source.replace(video,'6dYelUvJA3A')),false);
    assert.equal(planFor({mode:'media'},[group]).groups[0].routes.some(r=>r.targetWork),false);
  }
});

test('counts only groups with actual selected targets in the 51-group inventory', () => {
  for (const [mode, groups, checks] of [
    ['section',51,349], ['event',14,81], ['release',40,388], ['media',24,228],
    ['alternatives',9,11], ['member',51,338], ['artist-member',51,338],
  ]) {
    const plan = planFor({mode});
    assert.equal(plan.groups.length, groups, mode);
    assert.equal(plan.skipped.length, 51 - groups, mode);
    assert.equal(plan.groups.reduce((n,t) => n + t.checks.length, 0), checks, mode);
    assert.ok(plan.groups.every(t => t.checks.length > 0));
  }
  const all = planFor({mode:'all'});
  assert.equal(all.groups.length, 51);
  assert.ok(all.groups.every(t => t.library && t.routes.length && !t.alternatives.length));
  for (const {group,checks} of all.groups) {
    for (const {id,mv,stage} of group.works) {
      assert.equal(checks.includes('stage:'+id),Boolean(mv&&stage));
      assert.equal(checks.includes('no-stage:'+id),Boolean(mv&&!stage));
    }
  }
  assert.deepEqual(planFor({mode:'alternatives',slug:'udtt'}), {groups:[],skipped:['udtt']});
  assert.throws(() => planFor({slug:'ive',exclude:'ive'}), /没有匹配的团体/);
});

test('native member journeys retain every exact member, heading and UDTT fragment once', () => {
  for (const group of inventory.filter(g => pages.nativeSlugs.has(g.slug))) {
    const {slug} = group;
    for (const mode of ['all', 'artist-member', 'artist']) {
      const [target] = planFor({mode, slug}).groups;
      const routes = target.routes.filter(r => r.kind === 'artist-member');
      assert.deepEqual(routes, journeys.nativeMemberJourneys(slug));
      assert.equal(routes.length, group.members.length);
      for (const r of routes) {
        assert.ok(r.expectedHeading);
        assert.ok(r.url.endsWith((slug === 'udtt' ? '#/udtt/member/' : '?section=members&member=') + r.id));
      }
    }
    assert.throws(() => planFor({mode:'artist-member'}, [{...group, routes:group.routes.slice(0,-1)}]), /名单不一致/);
    assert.ok(planFor({mode:'member', slug}).groups[0].routes.every(r => r.url === '/?view=members&member=' + r.id));
  }
});

test('a direct no-stage walk matches the library, omitting placeholders and works with a main stage', () => {
  const plan = planFor({mode:'no-stage'});
  const fromLibrary=planFor({mode:'library'}).groups.flatMap(g=>g.checks.filter(key=>key.startsWith('no-stage:')));
  assert.ok(fromLibrary.length);
  assert.deepEqual(plan.groups.flatMap(g=>g.checks),fromLibrary);
  assert.equal(plan.skipped.length+plan.groups.length,inventory.length);
  for(const {group,missingStages,checks,library,routes,alternatives} of plan.groups) {
    assert.deepEqual(missingStages,group.works.filter(w=>w.mv&&!w.stage));
    assert.deepEqual(checks,missingStages.map(w=>'no-stage:'+w.id));
    assert.ok(!library&&!routes.length&&!alternatives.length);
  }
});

test('the 18 production native member pages expose both the expected title and the exact member ID', () => {
  const {tree, find, text, mountAstra} = renderers;
  function renderer(slug) {
    if (slug === 'udtt') {
      const {render} = load('lib/idol/udtt-native/presentation.mjs');
      const {helpers} = load('lib/idol/udtt-native/model.mjs');
      return key => render({route:{slug, page:'member', key, query:new URLSearchParams()}, helpers});
    }
    const runtime = {...load('lib/idol/izna-runtime/runtime.mjs'), ...load('lib/idol/' + slug + '-runtime/' + slug + '.mjs')};
    const design = JSON.parse(readFileSync('data/' + slug + '-editorial.json', 'utf8'));
    return key => mountAstra(runtime, slug, design, '#/person/' + key);
  }
  let count = 0;
  for (const slug of pages.nativeSlugs) {
    const render = renderer(slug);
    for (const entry of journeys.nativeMemberJourneys(slug)) {
      const page = tree(render(entry.id));
      const headings = find(page, node => node.tag === 'h1' || node.tag === 'h2').map(text);
      const identity = find(page, node => node.attrs['data-member-layout']).map(node => node.attrs['data-member-id']);
      assert.ok(headings.some(title => title.includes(entry.expectedHeading)), entry.url);
      assert.deepEqual(identity, [entry.id], entry.url);
      count++;
    }
  }
  assert.equal(count, 18);
});

test('shards keep registry indices even after excluding groups or filtering empty targets', () => {
  const slugs = [];
  for (let part = 0; part < 4; part++) {
    const plan = planFor({mode:'alternatives', parts:4, part, exclude:'ive'});
    for (const {group} of plan.groups) {
      assert.equal(inventory.findIndex(g => g.slug === group.slug) % 4, part);
      slugs.push(group.slug);
    }
  }
  assert.deepEqual(slugs.sort(), planFor({mode:'alternatives', exclude:'ive'}).groups.map(t => t.group.slug).sort());
  assert.equal(planFor({mode:'artist-member', slug:'ive', parts:99, part:98}).groups.length, 1);
});

test('only the selected local service and valid mode, width and shard parameters are accepted', () => {
  const origin = 'http://127.0.0.1:8873';
  assert.equal(localDestination('/artists/ive', origin).href, origin + '/artists/ive');
  for (const path of ['//example.org/', 'http://127.0.0.1:8872/', 'https://127.0.0.1:8873/', 'javascript:void(0)', 'http://a@127.0.0.1:8873/']) {
    assert.throws(() => localDestination(path, origin), /本机/);
  }
  assert.throws(() => localDestination('/artists/ive', 'http://example.org'), /本机/);
  for (const query of ['part=-1', 'width=279', 'width=5001', 'part=1&parts=1', 'parts=2.5',
    'mode=events', 'resume', 'batch=unknown', 'resume&run=a&batch=']) assert.throws(() => options(query), Error);
  assert.equal(options('width=280').width, 280);
  assert.equal(options('width=5000&input=pointer').input, 'pointer');
});

function setup() {
  const session = crypto.randomUUID();
  const data = new Map(), rows = [];
  const storage = {
    getItem:key => data.get(key) ?? null,
    setItem:(key, value) => data.set(key, String(value)),
  };
  const send = async (items, token) => {
    assert.equal(token, session);
    rows.push(...items);
    return true;
  };
  function start(search, overrides = {}) {
    return startJourney({session, storage, send, options:options(search), plan:planFor(search), ...overrides});
  }
  return {data, start, rows, storage};
}

const query = 'run=shared&mode=alternatives&width=390';
const [one, two] = planFor(query).groups;
const report = (target, ok = true) => record => {
  for (const {id} of target.alternatives) record('alternative', id, ok);
};

test('a second tab keeps acknowledged passes and retries only failed or interrupted groups', async () => {
  const {start, rows} = setup();
  const first = await start(query);
  await first.check(one, report(one));
  await first.check(two, report(two, false));
  assert.deepEqual(first.stats, {restored:0, checked:2, failed:1, failedGroups:1});
  const next = await start(query + '&resume');
  assert.equal(next.batchId, first.batchId);
  assert.notEqual(next.attemptId, first.attemptId);
  assert.deepEqual([...next.passed], [one.group.slug]);
  await next.check(one, () => assert.fail('already passed'));
  await next.check(two, report(two));
  assert.deepEqual(next.stats, {restored:1, checked:1, failed:0, failedGroups:0});
  assert.equal(rows.length, 3);
  assert.ok(rows.every(r => r.batchId === first.batchId && r.mode === 'alternatives' && r.run === 'shared' &&
    r.width === 390 && r.part === 0 && r.parts === 1 && r.input === 'click'));
  assert.equal(rows[2].attemptId, next.attemptId);
  assert.equal((await start(query + '&resume')).stats.restored, 2);
});

test('same name always starts fresh and an explicit batch cannot move the latest pointer', async () => {
  const {start} = setup();
  const first = await start(query);
  await first.check(one, report(one));
  const second = await start(query);
  assert.notEqual(second.batchId, first.batchId);
  assert.equal(second.passed.size, 0);
  await second.check(two, report(two));
  const exact = await start(query + '&resume&batch=' + first.batchId);
  assert.deepEqual([...exact.passed], [one.group.slug]);
  assert.deepEqual([...(await start(query + '&resume')).passed], [two.group.slug]);
  const anonymous = await start('mode=alternatives');
  await anonymous.check(one, report(one));
  assert.equal((await start('mode=alternatives&resume&batch=' + anonymous.batchId)).passed.size, 1);
});

test('service restart, changed controls, different input or changed targets cannot import a pass', async () => {
  const {start, data} = setup();
  const first = await start(query);
  await first.check(one, report(one));
  const exact = query + '&resume&batch=' + first.batchId;
  for (const [before, after] of [['390','1280'], ['shared','new'], ['alternatives','member']]) {
    await assert.rejects(start(exact.replace(before, after)), ResumeError);
  }
  for (const extra of ['&input=pointer', '&slug=ive', '&exclude=udtt', '&parts=2&part=0']) {
    await assert.rejects(start(exact + extra), ResumeError);
  }
  await assert.rejects(start(query + '&resume', {session:crypto.randomUUID()}), ResumeError);
  await assert.rejects(start(exact, {session:crypto.randomUUID()}), ResumeError);
  const plan = planFor(query);
  plan.groups[0].alternatives[0].video = 'replacement';
  await assert.rejects(start(exact, {plan}), ResumeError);
  const key = [...data.keys()].find(k => k.endsWith('/' + one.group.slug));
  data.set(key, 'corrupt');
  assert.equal((await start(exact)).passed.size, 0);
  await assert.rejects(start('mode=alternatives&slug=udtt'), /未执行测试/);
});

test('empty, partial, duplicate and unacknowledged checks never advance the group', async () => {
  const {start} = setup();
  const target = planFor(query).groups.find(t => t.alternatives.length > 1);
  const first = await start(query);
  await first.check(target, () => {});
  await first.check(target, record => record('alternative', target.alternatives[0].id, true));
  await first.check(target, record => { report(target)(record); report(target)(record); });
  assert.equal(first.stats.failedGroups, 3);
  assert.equal(first.passed.size, 0);
  for (const send of [async () => false, async () => { throw Error('disconnected'); }]) {
    const interrupted = await start(query + '&resume', {send});
    await assert.rejects(interrupted.check(one, report(one)), ReceiptError);
    assert.equal((await start(query + '&resume')).passed.size, 0);
  }
  const retry = await start(query + '&resume');
  await retry.check(one, report(one));
  assert.equal(retry.passed.size, 1);
});

test('a partial receipt before interruption and two concurrent tabs cannot erase or invent passes', async () => {
  const {start} = setup();
  const name = 'mode=artist-member&run=roster';
  const [first, second] = planFor(name).groups.filter(t => t.routes.length > 8);
  const a = await start(name), b = await start(name + '&resume');
  function details(routes) {
    return record => routes.forEach(r => record(r.kind, r.id, true, {url:r.url}));
  }
  await assert.rejects(a.check(first, async (record, flush) => {
    details(first.routes.slice(0,8))(record);
    await flush();
    throw Error('interrupted');
  }), /interrupted/);
  assert.equal((await start(name + '&resume')).passed.size, 0);
  await Promise.all([a.check(first, details(first.routes)), b.check(second, details(second.routes))]);
  assert.deepEqual((await start(name + '&resume')).passed, new Set([first.group.slug,second.group.slug]));
});

test('ADYA RIZZ requires both versions and a library pass includes search, stage and return', async () => {
  const {start} = setup();
  const name = 'mode=media&slug=adya&run=adya';
  const [target] = planFor(name).groups;
  const versions = target.routes.filter(r => r.id === 'rizz-video');
  assert.equal(versions.length, 2);
  const batch = await start(name);
  for (const wrong of [true, false]) {
    await batch.check(target, record => {
      for (const r of target.routes) {
        record(r.kind, r.id, true, {url:wrong && r.id === 'rizz-video' ? versions[0].url : r.url});
      }
    });
    assert.equal(batch.passed.size, wrong ? 0 : 1);
  }
  const library = 'mode=library&slug=ive&run=library';
  const [ive] = planFor(library).groups;
  const run = await start(library);
  await run.check(ive, record => record('library', 'return-and-paging', true));
  assert.equal(run.passed.size, 0);
  await run.check(ive, record => {
    record('search', 'empty-and-restore', true);
    for (const w of ive.group.works) {
      if (!w.mv) record('placeholder', w.id, true);
      else {
        record('mv', w.id, true);
        record(w.stage ? 'stage' : 'no-stage', w.id, true);
        record('return', w.id, true);
      }
    }
    record('library', 'return-and-paging', true);
  });
  assert.equal(run.passed.size, 1);
});

test('runner updates the URL, allows retry after a rejected receipt and recovers the exact batch in another tab', async () => {
  // Run the real button handler against an isolated in-memory fixture, with
  // no browser, HTTP requests, owner data, or external players.
  const script = buildSync({
    entryPoints:['tests/browser/journeys.js'], bundle:true, write:false, format:'iife', platform:'browser',
  }).outputFiles[0].text;
  const {storage} = setup();
  const session = crypto.randomUUID();
  const group = inventory.find(g => g.slug === 'udtt');
  const native = journeys.nativeMemberJourneys(group.slug);
  const origin = 'http://127.0.0.1:8873';
  const attempts = [], warnings = [];
  function tab(address) {
    const location = new URL(address, origin);
    const button = {}, status = {};
    const active = () => native.find(r => frame.contentWindow.location.href === origin + r.url);
    const frame = {
      style:{}, contentWindow:{location:new URL('about:blank')},
      set src(value) { this.contentWindow.location = new URL(value); this.onload(); },
      contentDocument:{
        documentElement:{clientWidth:375, scrollWidth:375},
        querySelectorAll(selector) {
          if (selector === '[data-review-root]') return [{}];
          if (selector.startsWith('[data-member-layout]')) return [{dataset:{memberId:active().id}}];
          if (selector.startsWith('h1')) return [{textContent:active().expectedHeading, getBoundingClientRect:() => ({height:18})}];
          return [];
        },
      },
    };
    async function fetch(path, init) {
      assert.equal(init.mode, 'same-origin');
      if (path === '/__qa/progress') return Response.json({session});
      if (path === '/__qa/inventory?mode=artist-member' || path === '/__qa/inventory?mode=library') return Response.json([group]);
      if (path === '/__qa/alternatives') return Response.json(videos);
      assert.equal(path, '/__qa/report');
      assert.equal(init.headers['X-QA-Session'], session);
      attempts.push(JSON.parse(init.body));
      if (attempts.length === 1) return new Response('do not log', {status:500});
      if (attempts.length === 2) throw new DOMException('do not log', 'TimeoutError');
      if (attempts.length === 3) return new Response('do not log');
      if (attempts.length === 4) throw new TypeError('do not log');
      return new Response('OK');
    }
    const document = {querySelector:selector => ({iframe:frame, output:status, '#run':button})[selector]};
    const history = {replaceState:(_state, _title, url) => { location.href = url.href; }};
    runInNewContext(script, {
      location, history, document, fetch, localStorage:storage, URL, URLSearchParams, AbortSignal,
      crypto, performance, TextEncoder, setTimeout, clearTimeout, console:{warn:(...args) => warnings.push(args.join(' '))},
    });
    return {location, button, status};
  }
  const page = tab('/__qa/?mode=artist-member&slug=udtt&width=390&run=local');
  await page.button.onclick();
  assert.match(page.status.value, /回执保存失败.*本批中断/);
  assert.equal(page.button.disabled, false);
  assert.match(page.button.textContent, /重试/);
  const resumeAddress = page.location.href;
  assert.equal(page.location.searchParams.get('batch'), attempts[0][0].batchId);
  assert.ok(page.location.searchParams.has('resume'));
  for (let i=0; i<3; i++) {
    await page.button.onclick();
    assert.match(page.status.value, /本批中断.*0\/1 团通过/);
    assert.equal(page.location.href, resumeAddress);
  }
  assert.deepEqual(warnings,['本机测试回执 HTTP 500','本机测试回执超时','本机测试回执缺少确认','本机测试回执连接中断']);
  await page.button.onclick();
  assert.match(page.status.value, /1\/1 团通过.*本次检查 5 项.*失败 0 项/);
  assert.equal(new Set(attempts.map(batch=>batch[0].batchId)).size,1);
  assert.equal(new Set(attempts.map(batch=>batch[0].attemptId)).size,5);
  const other = tab(resumeAddress);
  await other.button.onclick();
  assert.match(other.status.value, /已恢复 1 团.*本次检查 0 项/);
  assert.equal(attempts.length, 5);
  assert.match(other.button.textContent, /新建/);
  await other.button.onclick();
  assert.notEqual(attempts.at(-1)[0].batchId, attempts[0][0].batchId);
  const empty = tab('/__qa/?mode=alternatives&slug=udtt');
  await empty.button.onclick();
  assert.match(empty.status.value, /1 团均无对应项，未执行测试/);
  assert.equal(attempts.length, 6);
});
