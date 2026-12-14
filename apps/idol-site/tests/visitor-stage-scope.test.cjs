'use strict';

// Render both production tabs per public work, including works with only
// credit photos. No network, player, database, owner session or local bundle.
const assert = require('node:assert/strict');
const test = require('node:test');
const {compileFunction} = require('node:vm');
const {buildSync} = require('esbuild');
const {parseHTML} = require('linkedom');
const {createElement:h} = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const snapshot = require('../data/snapshot.json');
const imports = require('../data/reviewed-editorial-work-imports.json');
const registry = require('../data/artist-timeline-registry.json');
const sources = require('../data/stage-videos.json');
const appearances = require('../data/mv-member-appearance.json').entries;

const build = buildSync({
  stdin:{resolveDir:process.cwd(),loader:'tsx',contents:[
    'export {WorkDetail} from "./components/catalog/work-detail";',
    'export {PublicAccessProvider as Access} from "./components/public-access";',
    'export {F} from "./lib/idol/fields";',
    'export {projectCatalog} from "./lib/idol/catalog";',
    'export {projectWorkCatalog} from "./lib/idol/work-catalog";',
    'export {projectBrowserCatalog,withoutStageCandidates} from "./lib/idol/browser-catalog";',
    'export {projectPublicCatalog} from "./lib/idol/public-catalog";',
    'export {stageSourceKey,stageHasValidBinding,stageWatchUrl,stageMatchesAlternative} from "./lib/idol/stage-source";',
    'export {workPlayback} from "./lib/idol/work-playback";',
    'export {videoId} from "./lib/idol/values";',
  ].join('\n')},
  bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',loader:{'.css':'empty'},
  external:['react','react/*','react-dom','react-dom/*','cloudflare:workers','server-only'],
});
const mod = {exports:{}};
const localRequire = id=>id==='cloudflare:workers'?{env:{}}:id==='server-only'?{}:require(id);
compileFunction(build.outputFiles[0].text,['module','exports','require'])(mod,mod.exports,localRequire);
const api = mod.exports;

// Apply the same two reviewed additions as journey-server --reviewed-imports
// in memory. Clear journal fields before any rendering or error reporting.
function catalog() {
  const {tables,capturedAt} = snapshot;
  const f = api.F.works;
  const records = [...tables.works.records];
  for (const row of imports) {
    assert.ok(registry.some(g=>g.groupId===row.groupId && g.name===row.group));
    assert.ok(!records.some(r=>r.recordId===row.workId));
    records.push({recordId:row.workId,fields:{
      [f.name]:row.group+' · '+row.song,[f.song]:row.song,[f.groups]:[row.groupId],
      [f.url]:'https://www.youtube.com/watch?v='+row.videoId,[f.channel]:row.channel,
      [f.videoType]:row.videoType,[f.version]:row.version,[f.officialTitle]:row.officialTitle,
      [f.releaseDate]:row.releaseDate,[f.source]:row.source,
    }});
  }
  const data = api.projectCatalog({...tables,works:{...tables.works,records}},'live',capturedAt);
  for (const row of data.groups) Object.assign(row,{note:'',average:null,ratedCount:0});
  for (const row of data.members) Object.assign(row,{note:'',favorite:null});
  for (const row of data.works) Object.assign(row,{note:'',watched:'',score:null,stageScore:null});
  for (const row of data.ratings) Object.assign(row,{note:'',memory:'',score:null,stylingScore:null});
  Object.assign(data.counts,{ratedWorks:0,scoreSum:0});
  return data;
}
function render(data,work,initialView) {
  const html = renderToStaticMarkup(h(api.Access,{canEdit:false},h(api.WorkDetail,{work,data,initialView})));
  const {document} = parseHTML('<html><body>'+html+'</body></html>');
  for (const el of document.querySelectorAll('script,style,template,[hidden],[inert],[aria-hidden="true"]')) el.remove();
  return document.body;
}
const data = catalog();
const works = data.works.filter(w=>!w.placeholder);
const checks = [];
function check(label,run) {
  const errors = [];
  checks.push({run,errors});
  test(label,()=>{
    assert.equal(errors.length,0,errors.length+' affected works\n'+errors.slice(0,5).join('\n'));
  });
}
const text = node=>node?.textContent.replace(/\s+/g,' ').trim()??'';
const editor = '.editor-open,.editor,.credit-score-action,[data-native-score-trigger],textarea,input[type="number"]';

check('only an original work with a visible member rating section is described as having member ratings',({mv,stage,work})=>{
  const cast = mv.querySelector('.cast-section');
  const absent = appearances.find(row=>row.workId===work.id && row.videoId===api.videoId(work.url) && row.status==='confirmed-no-members');
  const count = absent?0:data.ratings.filter(row=>row.workIds.includes(work.id)).length;
  assert.equal(!!mv.querySelector('.mv-no-members'),!!absent);
  assert.equal(mv.querySelectorAll('.cast-card').length,count);
  assert.equal(!!cast,count>0);
  const audio = work.id==='recvxyH5pzrXIE' && api.videoId(work.url)==='ZO-runC5VTM';
  assert.equal(text(mv.querySelector('#mv-tab')),audio?'音源 / MV':'MV');
  const subject = audio?'作品':'MV ';
  assert.equal(text(mv.querySelector('[role="tablist"]')?.nextElementSibling),subject+(cast?'与本曲成员评分':'整体评分'));
  if (cast) assert.match(text(cast.querySelector('h2')),/成员与评分/);
  const notice = stage.querySelector('.stage-overall-note');
  if (work.stage) {
    assert.match(text(notice),/整体评分/);
    if (cast) assert.ok(text(notice).includes(audio?'音源 / MV 页':'MV 页'));
  }
  else assert.ok(!notice);
  const refersToRatings = /(?:成员|个人).{0,8}(?:评分|分数).{0,20}MV|MV.{0,20}(?:成员|个人).{0,8}(?:评分|分数)/i;
  assert.equal(refersToRatings.test(text(notice)),!!work.stage && !!cast,'stage guidance must match the visible MV ratings');
});

check('visitors can read both tabs and return from missing stages without opening a score editor',({mv,stage,work})=>{
  for (const [id,page] of [['mv',mv],['stage',stage]]) {
    assert.equal(page.querySelector('#'+id+'-tab')?.getAttribute('aria-selected'),'true');
    assert.ok(!page.querySelector(editor));
    assert.ok(page.querySelector('#work-video-panel'));
  }
  assert.ok(!stage.querySelector('.cast-section,.cast-card'));
  assert.equal(stage.querySelectorAll('.stage-empty').length,work.stage?0:1);
  if (!work.stage) {
    assert.ok(!stage.querySelector('.work-score,.stage-aside'),'no empty records region on a clean anonymous page');
    assert.ok([...stage.querySelectorAll('.stage-empty button:not([disabled])')].some(b=>/返回\s*MV/.test(text(b))));
  }
});

test('an empty stage keeps historical zero, notes, viewing state and the owner controls separate',()=>{
  const original=works.find(w=>!w.stage);
  assert.ok(original);
  const scoped=api.projectWorkCatalog(data,original);
  const view=api.projectPublicCatalog(api.withoutStageCandidates(api.projectBrowserCatalog(scoped)));
  const work=view.works.find(w=>w.id===original.id);
  for(const [input,expected] of [[{stageScore:0},'0.0'],[{note:'公开样例'},'公开样例'],[{watched:'已观看'},'已观看']]){
    const page=render(view,{...work,...input},'stage');
    const aside=page.querySelector('.stage-aside');
    assert.ok(text(aside).includes(expected));
    assert.equal(aside.getAttribute('aria-label'),input.stageScore===0?'舞台评分与记录':'作品记录');
    assert.equal(!!aside.querySelector('.work-score'),input.stageScore===0);
    assert.ok(!page.querySelector(editor));
  }
  const html=renderToStaticMarkup(h(api.Access,{canEdit:true},h(api.WorkDetail,{work:original,data:scoped,initialView:'stage'})));
  const {document}=parseHTML('<html><body>'+html+'</body></html>');
  assert.ok(document.querySelector('.stage-aside'));
  assert.ok(!document.querySelector('.stage-aside .work-score'));
  assert.equal(original.stageScore,null);
});

check('the canonical MV and exact stage edition keep their original link or reviewed playback credit and score binding',({work,mv,stage,original})=>{
  const published = sources[work.id];
  assert.equal(work.url,original.url);
  assert.equal(!!work.stage,!!published);
  for (const [view,page] of [['mv',mv],['stage',stage]]) {
    if (view==='stage' && !published) continue;
    const id = view==='stage'?published.videoId:api.videoId(original.url);
    assert.ok(id);
    const player = api.workPlayback(work.id,id,view,published);
    const caption = page.querySelector('.video-caption');
    const link = caption?.querySelector('a');
    assert.ok(caption);
    if (player) {
      assert.ok(!link);
      assert.equal(page.querySelector('.video-source-credit')?.textContent,player.credit);
    } else {
      assert.equal(link?.getAttribute('href'),view==='stage'?api.stageWatchUrl(published):original.url);
    }
  }
  if (!published) return;
  assert.ok(api.stageHasValidBinding(work.stage));
  assert.equal(api.stageSourceKey(work.stage),published.scoreBinding.sourceKey??published.scoreBinding.videoId);
  assert.equal(work.stage.videoId,published.videoId);
  assert.equal(work.stage.url,published.url);
  assert.equal(stage.querySelector('.video-caption span')?.textContent,published.title);
  assert.match(text(stage.querySelector('.work-score small')),published.clip?/当前舞台片段/:/当前舞台视频/);
});

check('additional performances and related programmes remain watchable and view-only',({work,stage})=>{
  const supplement = work.stageSupplement;
  const alternatives = (supplement?.alternatives??[]).filter(a=>!work.stage||!api.stageMatchesAlternative(work.stage,a));
  const leads = supplement?.watchLeads??[];
  const cards = [...stage.querySelectorAll('.alternative-card')];
  assert.equal(cards.length,alternatives.length+leads.length);
  if (cards.length) assert.match(text(stage.querySelector('.stage-supplements .subtle')),/仅供观看.*不用于.*评分/);
  for (const item of [...alternatives,...leads]) {
    assert.equal(item.scorePolicy,'view_only');
    assert.ok(!item.scoreBinding);
    const card = cards.find(c=>c.querySelector('h3')?.textContent===item.title);
    assert.ok(card);
    if (item.platform==='youtube' && alternatives.includes(item)) {
      assert.ok(card.querySelector('button[aria-haspopup="dialog"]:not([disabled])'));
    } else assert.equal(card.querySelector('a')?.getAttribute('href'),item.url);
  }
});

check('programme references retain their links and exact Bilibili part and clip times',({work,stage,original})=>{
  const links = [...stage.querySelectorAll('.stage-research-note a')];
  const refs = original.stageSupplement?.researchNote?.sources??[];
  assert.deepEqual(links.map(a=>a.getAttribute('href')),refs.map(r=>r.url));
  for (const link of links) assert.ok(text(link));
  if (work.id==='rec28ldfRTrOnV' || work.id==='recvxyH5pzoMAf') {
    const link=links.find(a=>new URL(a.getAttribute('href')).searchParams.get('p')==='1');
    assert.ok(link);
    assert.match(text(link),/B 站转载.*第 1 段/);
    assert.match(text(link),work.id==='recvxyH5pzoMAf'?/日语原版.*18:05–21:13/:/Password.*PLAYLIST/);
    assert.match(text(stage.querySelector('.stage-source')),/第\s*1\s*段|P\s*1/i);
    if (work.id==='recvxyH5pzoMAf') assert.match(text(stage.querySelector('.stage-source')),/18:05.*21:13/);
  }
});

check('source captions and accessible names omit the internal verification process',({stage})=>{
  const note = stage.querySelector('.stage-research-note');
  if (!note) return;
  const audit = /人工已确认|已核精确分\s*P|已确认内容及精确分\s*P/i;
  assert.doesNotMatch(text(note),audit);
  for (const el of note.querySelectorAll('[title],[aria-label],[aria-description]')) {
    for (const name of ['title','aria-label','aria-description']) assert.doesNotMatch(el.getAttribute(name)??'',audit);
  }
});

check('same-song notes keep the actual version, uncertainty, guests and excerpt duration',({stage,work})=>{
  const fallback = work.stage?.sameSongFallback;
  const note = stage.querySelector('[data-stage-same-song-fallback]');
  assert.equal(!!note,!!fallback);
  if (!fallback) return;
  assert.equal(note.getAttribute('data-stage-same-song-fallback'),work.id);
  const copy = text(note);
  assert.match(copy,/评分.{0,10}(?:对应|仅限|针对).{0,10}(?:视频|演出|表演|舞台)/);
  if (fallback.version==='unconfirmed') assert.match(copy,/录音.{0,12}(?:未核|不确定|未确认|不详|不明确)/);
  if (fallback.version==='different') assert.match(copy,/不同版本/);
  if (fallback.completeness==='excerpt') assert.match(copy,/节选|片段/);
  if (work.id==='recvxyOz5XkyEY') assert.match(copy,/2:49.*3:41/);
  if (work.id==='recvxyOz5XmMQe') for (const fact of [/韩语|韩文/,/英文|英语/,/ZEPETO/,/真人/]) assert.match(copy,fact);
  if (work.id==='recvxyOz5XKzE5') for (const fact of [/韩语|韩文/,/日语|日文/,/Ado/]) assert.match(copy,fact);
});

check('multiple version differences read as sentences without duplicated punctuation or identity instructions',({stage})=>{
  const note = stage.querySelector('[data-stage-same-song-fallback]');
  if (!note) return;
  assert.doesNotMatch(text(note),/[。；]\s*[。；]|不把动画角色等同于真人MV出镜/);
});

test('a zero stage score stays on the selected performance even with another read-only version',()=>{
  const original = works.find(w=>w.stage && w.stageSupplement?.alternatives.some(a=>!api.stageMatchesAlternative(w.stage,a)));
  assert.ok(original);
  const scoped = api.projectWorkCatalog(data,original);
  const view = api.projectPublicCatalog(api.withoutStageCandidates(api.projectBrowserCatalog(scoped)));
  const work = view.works.find(w=>w.id===original.id);
  Object.assign(work,{score:8.5,stageScore:0});
  const mv = render(view,work,'mv'), stage = render(view,work,'stage');
  assert.equal(text(mv.querySelector('.work-score strong')),'8.5');
  assert.equal(text(stage.querySelector('.work-score strong')),'0.0');
  assert.ok(stage.querySelector('.alternative-card'));
  assert.ok(!stage.querySelector('.alternative-card .work-score'));
  assert.ok(!stage.querySelector(editor));
  assert.equal(original.stageScore,null);
});

// One pass, two renders per work. Retain counts and short failure summaries,
// not thousands of DOM trees. Derive coverage from the public snapshot.
test.before(()=>{
  const counts = {withScores:0,creditsOnly:0,absent:0,other:0,noStage:0};
  for (const original of works) {
    const scoped = api.projectWorkCatalog(data,original);
    const view = api.projectPublicCatalog(api.withoutStageCandidates(api.projectBrowserCatalog(scoped)));
    const work = view.works.find(row=>row.id===original.id);
    const mv = render(view,work,'mv'), stage = render(view,work,'stage');
    const bucket = !work.stage?'noStage':mv.querySelector('.cast-section')?'withScores':
      mv.querySelector('.mv-no-members')?'absent':mv.querySelector('[data-credit-work]')?'creditsOnly':'other';
    counts[bucket]++;
    for (const {run,errors} of checks) {
      try { run({mv,stage,work,original}); }
      catch (error) { errors.push(work.id+' ('+bucket+') '+error.message.slice(0,200)); }
    }
  }
  assert.ok(works.length>=607);
  assert.equal(new Set(works.map(w=>w.id)).size,works.length);
  assert.equal(registry.filter(g=>works.some(w=>w.groupIds.includes(g.groupId))).length,51);
  for (const [name,count] of Object.entries(counts)) assert.ok(count>0,name);
});
