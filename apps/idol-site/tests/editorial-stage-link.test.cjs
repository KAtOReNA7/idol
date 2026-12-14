'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {buildSync} = require('esbuild');
const load = require('./helpers/public-artist-loader.cjs');
const {editorialStageWorkId} = load('lib/idol/editorial-stage-link.ts');
const {artistWorkUrl} = load('lib/idol/artist-preview.ts');
const {projectPublicCatalog} = load('lib/idol/public-catalog.ts');
const inventory = require('../data/stages/inventory.json').works;
const stages = require('../data/stage-videos.json');
const status = require('../data/stages/status.json').works;
const batches = [
  require('../data/stages/evidence/catalog-all-614-20261011-v2.json'),
  require('../data/stages/evidence/round2-increment-001-v3-formal.json'),
  require('../data/stages/evidence/round2-increment-003-formal-v2.json'),
];
const selections = batches.flatMap(batch => batch.items.filter(item => item.selected));
const counts = {izone:7,fromis9:15,everglow:9,rocketpunch:9,cherrybullet:7,weeekly:10};

function fixture(slug) {
  const design = require('../data/'+slug+'-public.json');
  const groupId = design.group.id;
  const films = design.media.filter(f => f.kind==='stage');
  const works = inventory.filter(w => w.groupIds.includes(groupId)).map(w => ({
    id:w.recordId,groupIds:w.groupIds,song:w.song,version:w.version,url:w.mv.url,
    stage:stages[w.recordId]??null,stageResearch:status[w.recordId],stageScore:0,
  }));
  const data = {scope:{type:'artist',groupId},groups:[{id:groupId}],members:[],ratings:[],works};
  return {groupId,films,data,publicData:projectPublicCatalog(data)};
}

for (const [slug,count] of Object.entries(counts)) {
  test(slug+' stage cards retain their reviewed upload, score binding and full return path',() => {
    const {groupId,films,data,publicData} = fixture(slug);
    assert.equal(films.length,count);
    const before = structuredClone(data);
    for (const film of films) {
      const {workId,videoId} = film;
      const stage = stages[workId];
      const selected = selections.filter(row => row.recordId===workId && row.selected.videoId===videoId);
      assert.equal(selected.length,1,film.id);
      const {status,selected:evidence} = selected[0];
      assert.equal(status,'verified');
      assert.equal(evidence.versionMatch,true);
      assert.equal(evidence.title,stage.title);
      assert.equal(evidence.label,stage.kind);
      assert.equal(evidence.channel,stage.channel);
      assert.equal(evidence.publishedAt.slice(0,10),film.date);
      assert.equal(evidence.url,film.url);
      assert.equal(evidence.sourceUrl,stage.sourceUrl);
      assert.equal(evidence.checkedAt,stage.checkedAt);
      assert.equal(Object.values(stages).filter(s => s.videoId===videoId).length,1);
      assert.ok(!inventory.some(w => w.mv?.videoId===videoId));
      if (['izone','rocketpunch','weeekly'].includes(slug)) {
        assert.ok(evidence.channelId && evidence.languageVersionEvidence);
        assert.equal(evidence.reusesExistingVideo,false);
      } else {
        assert.equal(evidence.completeness,'full');
        assert.equal(evidence.sourceClass,'official');
        assert.equal(evidence.platform,'youtube');
      }
      for (const catalog of [null,data,publicData]) {
        const id = editorialStageWorkId(catalog,groupId,film);
        assert.equal(id,workId,film.id);
        const from = '/artists/'+slug+'?'+new URLSearchParams({section:'works',format:'stage',q:film.title});
        const target = new URL(artistWorkUrl({id},true,from),'https://idol.test');
        assert.equal(target.pathname,'/');
        assert.equal(target.searchParams.get('work'),workId);
        assert.equal(target.searchParams.get('video'),'stage');
        const back = new URL(target.searchParams.get('returnTo'),target);
        assert.equal(back.origin,target.origin);
        assert.equal(back.pathname,'/artists/'+slug);
        assert.deepEqual([...back.searchParams].sort(),[...new URL(from,target).searchParams].sort());
      }
    }
    assert.deepEqual(data,before);
  });
}

test('only the precise public card is recognized before or after the catalog arrives',() => {
  const {groupId,films:[film,other],publicData} = fixture('fromis9');
  for (const catalog of [null,publicData]) {
    for (const patch of [
      {id:other.id},{kind:'mv'},{workId:other.workId},{workId:'__proto__'},{videoId:other.videoId},
      {title:other.title},{date:other.date},{version:other.version},{url:other.url},
      {url:film.url+'&v='+other.videoId},{url:film.url+'&t=15'},{url:film.url+'&p=2'},
      {url:film.url.replace('youtube.com','example.org')},{url:film.url+'#t=15'},
      {clip:{startSeconds:0,endSeconds:100}},{bilibili:{cid:'12',page:2}},{xMedia:{videoIndex:2}},
      {scorePolicy:'view_only'},{platform:'bilibili'},{sourceClass:'reupload'},{channel:'another channel'},
      {completeness:'excerpt'},{sameSongFallback:{}},{memberVersionFallback:{}},{audioEquivalence:{}},
    ]) assert.equal(editorialStageWorkId(catalog,groupId,{...film,...patch}),null,JSON.stringify(patch));
    for (const id of ['','__proto__',fixture('izone').groupId]) assert.equal(editorialStageWorkId(catalog,id,film),null);
    assert.equal(editorialStageWorkId(catalog,groupId,null),null);
  }
});

test('failed, empty, ambiguous or stale catalogs never activate the loading shortcut',() => {
  const {groupId,films:[film,other],publicData} = fixture('everglow');
  const work = publicData.works.find(w => w.id===film.workId);
  const otherWork = publicData.works.find(w => w.id===other.workId);
  for (const data of [
    undefined,{}, {works:null},{works:[]},{works:[otherWork]},
    {...publicData,scope:{type:'artist',groupId:'other'}},
    {...publicData,scope:{type:'work',workId:film.workId}},
    {works:[work,{...work,stage:null}]},{works:[work,{...otherWork,stage:work.stage}]},
    {works:[work,{...otherWork,url:'https://youtu.be/'+film.videoId}]},
  ]) assert.equal(editorialStageWorkId(data,groupId,film),null);
  for (const patch of [
    {stage:null},{placeholder:{}},{groupIds:[]},{groupIds:[groupId,'other']},{groupIds:['other']},
    {url:otherWork.url},{song:otherWork.song},{version:'别的版本'},{stage:otherWork.stage},
    {stageResearch:{...work.stageResearch,status:'blocked'}},
    {stageResearch:{...work.stageResearch,checkedAt:'2020-01-01T00:00:00Z'}},
  ]) assert.equal(editorialStageWorkId({works:[{...work,...patch}]},groupId,film),null,JSON.stringify(patch));
});

test('a replacement, excerpt, part, read-only supplement or changed binding cannot inherit this link',() => {
  for (const slug of ['izone','everglow']) {
    const {groupId,films:[film,other],publicData} = fixture(slug);
    const work = publicData.works.find(w => w.id===film.workId);
    const {stage} = work;
    const clip = {startSeconds:0,endSeconds:120,sourceDurationSeconds:180,evidence:{note:'',urls:[]}};
    for (const patch of [
      {videoId:other.videoId},{url:other.url},{sourceUrl:other.url},{url:film.url+'&start=10'},
      {title:other.version},{channel:'another channel'},{publishedDate:other.date},{kind:'另一场节目'},
      {checkedAt:''},{checkedAt:'2010-01-01'},{platform:'bilibili'},{sourceClass:'reupload'},
      {completeness:'excerpt'},{reusesOriginalVideo:true},{memberVersionFallback:{}},{sameSongFallback:{}},
      {audioEquivalence:{}},{bilibili:{cid:'123',page:1}},{xMedia:{videoIndex:2}},
      {clip,scoreBinding:{...stage.scoreBinding,sourceKey:stage.videoId+'@0-120'}},
      {scoreBinding:null},{scorePolicy:'view_only'},
      ...['videoId','sourceKey','initializedAt','initialScore'].map(field => ({
        scoreBinding:{...stage.scoreBinding,[field]:field==='initialScore'?0:'invalid'},
      })),
      ...(slug==='everglow'?[{platform:undefined},{sourceClass:undefined},{completeness:undefined}]:[]),
    ]) {
      const changed = {...work,stage:{...stage,...patch}};
      assert.equal(editorialStageWorkId({works:[changed]},groupId,film),null,JSON.stringify(patch));
    }
  }
});

test('same-title acoustic and language editions stay on their own original work IDs',() => {
  for (const [slug,song] of [['rocketpunch','Ring Ring'],['weeekly','Stranger']]) {
    const {groupId,films,publicData} = fixture(slug);
    const pair = films.filter(f => f.title===song);
    assert.equal(pair.length,2);
    for (const [film,other] of [pair,pair.toReversed()]) {
      assert.notEqual(film.workId,other.workId);
      const swapped = {...other,id:film.id,workId:film.workId};
      for (const data of [null,publicData]) assert.equal(editorialStageWorkId(data,groupId,swapped),null);
    }
  }
});

test('the browser resolver does not bundle the stage inventory, evidence or other groups’ data',() => {
  const bundle = buildSync({entryPoints:[path.resolve(__dirname,'../lib/idol/editorial-stage-link.ts')],
    bundle:true,write:false,platform:'browser',metafile:true});
  assert.deepEqual(Object.keys(bundle.metafile.inputs).filter(file => file.endsWith('.json')),[]);
});
