'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {compileFunction} = require('node:vm');
const {buildSync} = require('esbuild');
const load = require('./helpers/public-artist-loader.cjs');
const {projectPublicCatalog} = load('lib/idol/public-catalog.ts');
const {stageSourceKey,stageSourceMatchesUrl,stageHasValidBinding} = load('lib/idol/stage-source.ts');
const design = require('../data/wooah-editorial.json');
const navigation = require('../data/wooah-native-navigation.json');
const inventory = require('../data/stages/inventory.json').works;
const stages = require('../data/stage-videos.json');
const evidence = require('../data/stages/evidence/catalog-all-614-20261011-v2.json').items;
const groupId = design.groupId;
const videos = design.videos;
const mvs = videos.filter(v => v.kind==='mv');
const performances = videos.filter(v => v.kind==='stage');
const works = inventory.filter(w => w.groupIds.includes(groupId));

// Keep the public link resolver separate from the test-only source catalog.
const bundle = buildSync({
  entryPoints:[path.resolve(__dirname,'../lib/idol/wooah-editorial.ts')],
  bundle:true,write:false,platform:'node',format:'cjs',metafile:true,
});
function createApi() {
  const mod = {exports:{}};
  compileFunction(bundle.outputFiles[0].text,['module','exports','require'])(mod,mod.exports,require);
  return mod.exports;
}
const api = createApi();
const detail = (v,patch={}) => api.wooahRouteUrl({...api.emptyWooahRoute,
  section:'works',format:v.kind,media:v.key,...patch});
const pending = api.wooahPendingRecordHref;
const data = projectPublicCatalog({
  scope:{type:'artist',groupId},groups:[{id:groupId}],members:[],ratings:[],
  works:works.map(w => ({id:w.recordId,song:w.song,groupIds:w.groupIds,version:w.version,url:w.mv.url,
    score:0,stageScore:0,watched:'',stage:stages[w.recordId]??null})),
});

test('WOOAH pending links use the published identities without bundling stage research or private data',() => {
  const inputs = Object.keys(bundle.metafile.inputs).map(file => file.replaceAll('\\','/'));
  assert.deepEqual(inputs.filter(p => /\/(?:stages\/|stage-videos\.json|snapshot\.json)/.test(p)),[]);
  assert.equal(mvs.length,14);
  assert.equal(performances.length,10);
  assert.equal(works.length,14);
  assert.equal(new Set(videos.map(v => v.videoId)).size,24);
  assert.deepEqual(new Set(performances.map(v => v.workId)),
    new Set(works.filter(w => stages[w.recordId]).map(w => w.recordId)));
  for (const v of videos) {
    const work = works.filter(w => w.recordId===v.workId);
    assert.equal(work.length,1);
    assert.deepEqual(work[0].groupIds,[groupId]);
    assert.equal(v.title,work[0].song);
    assert.equal(v.version,work[0].version);
    assert.deepEqual(navigation.media.filter(m => m.key===v.key),[{key:v.key,kind:v.kind}]);
    assert.equal(v.url,'https://www.youtube.com/watch?v='+v.videoId);
    if (v.kind==='mv') {
      const original = work[0].mv;
      assert.equal(v.key,v.workId);
      assert.equal(v.source,v.url);
      assert.equal(v.url,original.url);
      assert.equal(v.videoId,original.videoId);
      assert.equal(v.channel,original.channel);
      assert.equal(v.officialTitle,original.officialTitle);
      continue;
    }
    const s = stages[v.workId];
    const selected = evidence.find(row => row.recordId===v.workId && row.status==='verified')?.selected;
    assert.equal(selected?.versionMatch,true);
    assert.equal(v.key,'wooah:stage:'+v.workId+':'+v.videoId);
    assert.equal(v.source,v.url+'&hl=en');
    assert.equal(v.source,s.sourceUrl);
    assert.equal(v.source,selected.sourceUrl);
    assert.equal(v.url,s.url);
    assert.equal(v.url,selected.url);
    assert.equal(v.videoId,selected.videoId);
    assert.equal(v.officialTitle,s.title);
    assert.equal(v.channel,s.channel);
    assert.equal(v.channel,selected.channel);
    assert.equal(v.date,s.publishedDate);
    assert.equal(v.date,selected.publishedAt.slice(0,10));
    assert.equal(s.sameSongFallback,undefined);
    assert.equal(s.memberVersionFallback,undefined);
    assert.equal(s.clip,undefined);
    assert.equal(s.bilibili,undefined);
    assert.equal(s.xMedia,undefined);
    assert.equal(stageSourceKey(s),v.videoId);
    assert.ok(stageSourceMatchesUrl(s) && stageHasValidBinding(s));
  }
});

test('all 24 pending detail URLs agree with ready links including queues, Unicode search and the active version',() => {
  const before = structuredClone(data);
  for (const v of videos) {
    for (const from of [detail(v),detail(v,{queue:'tonight',search:v.title+' + 舞台 #1'}),
      design.path+'?media='+v.key+'&format='+v.kind+'&q=woo%21ah%21&section=works&queue=rewatch']) {
      const href = pending({...v},from);
      assert.ok(href,from);
      assert.equal(href,api.wooahRecordHref(data,v,from));
      const target = new URL(href,'https://idol.test');
      assert.equal(target.origin+target.pathname,'https://idol.test/');
      assert.equal(target.searchParams.get('view'),'works');
      assert.deepEqual(target.searchParams.getAll('work'),[v.workId]);
      assert.deepEqual(target.searchParams.getAll('video'),v.kind==='stage'?['stage']:[]);
      const back = target.searchParams.get('returnTo');
      assert.deepEqual(api.readWooahRoute(back),api.readWooahRoute(from));
    }
    // The pending link never grants access to a work, score, member or queue.
    assert.equal(api.wooahRecordHref(null,v,detail(v)),null);
    assert.equal(api.boundWooahWork(null,v),null);
    assert.equal(api.wooahVideoScore(null,v),null);
    assert.deepEqual(api.wooahVideoMembers(null,v),[]);
    assert.equal(api.wooahVideoInQueue(null,v,'rewatch'),false);
    assert.equal(api.wooahVideoScore(data,v),0);
  }
  assert.deepEqual(data,before);
});

test('foreign, mismatched, duplicated and malformed return parameters do not open a detail',() => {
  for (const v of [mvs[0],performances[0]]) {
    const from = detail(v);
    for (const invalid of [null,{},'',design.path,design.path+'?section=works',detail(mvs[1]),detail(performances[1]),
      'https://example.test'+from,'//example.test'+from,from.replace('/wooah','/izna'),from+'#section',
      from+'&media='+encodeURIComponent(v.key),from+'&format='+v.kind,from+'&q=x&q=y',from+'&returnTo=/',
      from+'&queue=invalid',from+'&q='+'x'.repeat(201),from.replace('format='+v.kind,'format=all')]) {
      assert.equal(pending(v,invalid),null,String(invalid));
    }
  }
});

test('only the exact public payload can identify the upload, with no ranges or additional claim',() => {
  for (const v of [mvs[0],performances[0]]) {
    const from = detail(v);
    for (const invalid of [null,[],{},Object.create(v),...Object.keys(v).map(key => ({...v,[key]:'wrong'}))])
      assert.equal(pending(invalid,from),null);
    for (const patch of [
      {url:v.url+'&v='+v.videoId},{url:v.url+'&t=10'},{source:v.source+'&end=36'},
      {url:v.url.replace('youtube.com','example.org')},{source:v.source.replace('youtube.com','example.org')},
      {clip:{startSeconds:0,endSeconds:90}},{bilibili:{page:2,cid:'123'}},{scoreBinding:{}},
      {scorePolicy:'view_only'},{score:0},{groupId:'other'},{platform:'x'},{completeness:'excerpt'},
    ]) assert.equal(pending({...v,...patch},from),null,JSON.stringify(patch));
  }
});

test('duplicate public keys, uploads and slots fail closed even if the original still exists',() => {
  const local = createApi();
  const [v,other] = local.design.videos.filter(item => item.kind==='stage');
  for (const duplicate of [{...other,key:v.key},{...other,videoId:v.videoId},
    {...other,url:v.url},{...other,workId:v.workId}]) {
    local.design.videos.push(duplicate);
    assert.equal(local.wooahPendingRecordHref(v,detail(v)),null);
    local.design.videos.pop();
  }
  assert.ok(local.wooahPendingRecordHref(v,detail(v)));
});

test('loaded stage records keep their own validation and score checks',() => {
  const v = performances[0];
  const from = detail(v);
  const copy = structuredClone(data);
  const work = copy.works.find(w => w.id===v.workId);
  assert.ok(pending(v,from));
  work.stage.scoreBinding = null;
  assert.equal(api.wooahVideoScore(copy,v),null);
  assert.equal(api.wooahVideoInQueue(copy,v,'rewatch'),false);
  // The existing reader can still show an unscored whole video.
  assert.equal(api.wooahRecordHref(copy,v,from),api.wooahRecordHref(data,v,from));
  work.stage.clip = {startSeconds:0,endSeconds:90,sourceDurationSeconds:120};
  assert.equal(api.wooahRecordHref(copy,v,from),null);
  assert.equal(api.boundWooahWork(copy,v),null);
  for (const invalid of [{...data,scope:{type:'artist',groupId:'other'}},
    {...data,works:data.works.concat(data.works.find(w => w.id===v.workId))}]) {
    assert.equal(api.wooahRecordHref(invalid,v,from),null);
    assert.equal(api.wooahVideoScore(invalid,v),null);
  }
});
