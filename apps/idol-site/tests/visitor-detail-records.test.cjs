const assert = require('node:assert/strict');
const test = require('node:test');
const {compileFunction} = require('node:vm');
const {buildSync} = require('esbuild');
const {parseHTML} = require('linkedom');
const {createElement:h} = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const groups = require('../data/artist-timeline-registry.json');
const periods = Object.values(require('../data/runtime/member-careers/periods.json').periods);
const fixture = require('./fixtures/catalog.synthetic.json');

const bundle = buildSync({
  stdin:{resolveDir:process.cwd(),loader:'tsx',contents:[
    'export {WorkDetail} from "./components/catalog/work-detail";',
    'export {MemberDetail} from "./components/catalog/member-detail";',
    'export {PublicAccessProvider as Access} from "./components/public-access";',
    'export {projectPublicCatalog} from "./lib/idol/public-catalog";',
  ].join('\n')},
  bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',metafile:true,
  external:['react','react/*','react-dom','react-dom/*'],loader:{'.css':'empty'},
});
assert.ok(!Object.keys(bundle.metafile.inputs).some(file=>file.endsWith('snapshot.json')));
const pages={exports:{}};
compileFunction(bundle.outputFiles[0].text,['module','exports','require'])(pages,pages.exports,require);
const {WorkDetail,MemberDetail,Access,projectPublicCatalog}=pages.exports;

// Use public group and member IDs to exercise real identity lookups. The
// work and ratings are synthetic and imply no participation in a real MV.
function catalog({slug,groupId,name}) {
  const memberId=periods.find(row=>row.groupId===groupId)?.memberId
    ??require('../data/'+slug+(slug==='wooah'?'-editorial':'-review-editorial')+'.json').members[0].id;
  assert.match(memberId,/^rec[a-zA-Z0-9]+$/);
  const member={...fixture.members[0],id:memberId,groupIds:[groupId],photo:null,social:[],note:'成员备注样本'};
  const work={...fixture.works[0],id:'recDemoWork',groupIds:[groupId],name:'DEMO',song:'DEMO',score:0,
    stage:null,stageScore:null,stageSupplement:null,note:'作品点评样本',watched:'已观看',ratingIds:['recDemoRating']};
  const group={...fixture.groups[0],id:groupId,name,memberIds:[memberId],workIds:[work.id]};
  const rating={...fixture.ratings[0],id:'recDemoRating',name:'保留的历史记录',memberIds:[memberId],
    workIds:[work.id],score:0,stylingScore:8.5,memory:'记忆点样本',note:'评分备注样本',photo:null};
  return {mode:'live',groups:[group],members:[member],works:[work],ratings:[rating]};
}

function render(catalog,view,canEdit=false) {
  const data=canEdit?catalog:projectPublicCatalog(catalog);
  const page=view==='member'?h(MemberDetail,{data,member:data.members[0]})
    :h(WorkDetail,{data,work:data.works[0],initialView:view});
  const html=renderToStaticMarkup(h(Access,{canEdit},page));
  const {document}=parseHTML('<html><body>'+html+'</body></html>');
  for(const el of document.querySelectorAll('script,style,[hidden],[inert],[aria-hidden="true"]'))el.remove();
  return document.body;
}

function everyGroup(label,check) {
  test(label,()=>{
    assert.equal(new Set(groups.map(group=>group.groupId)).size,51);
    const failures=[];
    for(const group of groups){
      try{check(catalog(group));}
      catch(error){failures.push(group.slug+' — '+error.message.slice(0,180));}
    }
    assert.equal(failures.length,0,failures.length+' of '+groups.length+' failed\n'+failures.slice(0,3).join('\n'));
  });
}
const occurrences=(node,text)=>node.textContent.split(text).length-1;
function readOnly(node) {
  assert.ok(!node.querySelector('.editor-open,.editor,textarea,input[type="number"],[data-native-score-trigger]'));
}

everyGroup('visitors see each MV rating, memory and note once, including zero',data=>{
  const body=render(data,'mv');
  const card=body.querySelector('.cast-card');
  assert.equal(card?.getAttribute('data-photo-member'),data.members[0].id);
  readOnly(body);
  assert.equal(occurrences(body,data.works[0].note),1);
  assert.equal(body.querySelector('.work-score strong')?.textContent,'0.0');
  assert.equal(occurrences(card,data.ratings[0].memory),1,'the memory must appear exactly once');
  assert.equal(occurrences(card,data.ratings[0].note),1,'the rating note must appear exactly once');
  assert.deepEqual([...card.querySelectorAll('.cast-scores b')].map(n=>n.textContent),['0.0','8.5']);
  assert.equal(occurrences(card,'8.5'),1);
  assert.doesNotMatch(card.textContent,/表现分[：:]\s*0/);
});

everyGroup('visitors see a saved member note exactly once',data=>{
  const body=render(data,'member');
  readOnly(body);
  assert.equal(body.querySelector('[data-member-layout]')?.getAttribute('data-member-id'),data.members[0].id);
  assert.equal(occurrences(body,data.members[0].note),1,'the member note must appear exactly once');
  const note=body.querySelector('[data-member-module="personal"]');
  assert.equal(occurrences(note,data.members[0].note),1);
});

everyGroup('a missing stage has one empty state with a return to the MV',data=>{
  const body=render(data,'stage');
  const empty=body.querySelector('.stage-empty');
  assert.ok(empty);
  assert.ok([...empty.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent.includes('返回 MV')));
  assert.equal(occurrences(body,data.works[0].note),1);
  assert.ok(!body.querySelector('.cast-card'));
  const elsewhere=body.cloneNode(true);
  elsewhere.querySelector('.stage-empty').remove();
  assert.doesNotMatch(elsewhere.textContent,/暂无舞台|暂无可评分视频|没有可用舞台/);
  readOnly(body);
});

everyGroup('a bound stage retains its playable source, version, date and zero score',data=>{
  const stage=fixture.works[0].stage;
  Object.assign(data.works[0],{stage,stageScore:0});
  const body=render(data,'stage');
  readOnly(body);
  assert.ok(!body.querySelector('.stage-empty,.cast-card'));
  assert.equal(body.querySelector('#stage-tab')?.getAttribute('aria-selected'),'true');
  assert.equal(body.querySelector('.video-caption a')?.getAttribute('href'),stage.url);
  assert.ok(body.querySelector('.video-caption').textContent.includes(stage.title));
  assert.ok(body.querySelector('.stage-source').textContent.includes(stage.channel));
  assert.match(body.querySelector('.stage-source').textContent,/录音棚现场/);
  assert.ok(body.querySelector('.music-work-title').textContent.includes(stage.publishedDate));
  assert.equal(body.querySelector('.work-score strong')?.textContent,'0.0');
  assert.equal(occurrences(body,data.works[0].note),1);
});

test('unrated performance and styling are distinct from an actual zero',()=>{
  const data=catalog(groups[0]);
  Object.assign(data.ratings[0],{score:null,stylingScore:null,memory:'',note:''});
  const card=render(data,'mv').querySelector('.cast-card');
  readOnly(card);
  assert.equal(occurrences(card,'未评分'),2);
  assert.doesNotMatch(card.textContent,/0\.0/);
});

test('a historical zero stays visible without assigning it to a missing or unbound stage',()=>{
  for(const stage of [null,{...fixture.works[0].stage,scoreBinding:null}]){
    const data=catalog(groups[0]);
    Object.assign(data.works[0],{stage,stageScore:0});
    const body=render(data,'stage');
    readOnly(body);
    assert.equal(body.querySelector('.work-score strong')?.textContent,'0.0');
    assert.match(body.textContent,/原有分数|原有舞台分/);
    assert.doesNotMatch(body.textContent,/对应当前舞台视频/);
  }
});

test('an alternative is still reachable and marked for viewing only without a main stage',()=>{
  const data=catalog(groups[0]),stage=fixture.works[0].stage;
  data.works[0].stageSupplement={alternatives:[{
    id:'demoAlternative',platform:'youtube',sourceId:stage.videoId,title:stage.title,url:stage.url,
    channel:stage.channel,sourceClass:'official',performerScope:'full_group',completeness:'full',
    performanceType:'broadcast_stage',version:{match:'exact'},scorePolicy:'view_only',
  }]};
  const body=render(data,'stage');
  readOnly(body);
  assert.ok([...body.querySelectorAll('.stage-empty button')].some(n=>!n.disabled&&n.textContent.includes('其他表演')));
  const other=body.querySelector('#other-performances');
  assert.ok(other?.textContent.includes(stage.title));
  assert.match(other.textContent,/仅供观看/);
});

test('an owner can edit a single bound member only, with ambiguous records still readable',()=>{
  const data=catalog(groups[0]);
  const original=data.ratings[0];
  const linked=render(data,'mv',true).querySelector('.cast-card');
  assert.ok(linked.querySelector('.mv-photo-stack .editor-open'));
  for(const patch of [
    {memberIds:[]},
    {memberIds:['recMissing']},
    {memberIds:[...original.memberIds,'recOther']},
    {workIds:[...original.workIds,'recOtherWork']},
  ]){
    const card=render({...data,ratings:[{...original,...patch}]},'mv',true).querySelector('.cast-card');
    readOnly(card);
    assert.ok(card.querySelector('.member-name')?.disabled);
    assert.ok(card.textContent.includes(original.name));
    assert.equal(occurrences(card,original.memory),1);
    assert.equal(occurrences(card,original.note),1);
  }
});
