'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {compileFunction} = require('node:vm');
const {buildSync} = require('esbuild');
const {createElement:h} = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const {parseHTML} = require('linkedom');

const build = buildSync({
  stdin:{resolveDir:process.cwd(),loader:'tsx',contents:[
    'export * from "./lib/idol/values";',
    'export {WorkDetail} from "./components/catalog/work-detail";',
    'export {PublicAccessProvider as Access} from "./components/public-access";',
    'export {artistMvWorkId} from "./lib/idol/artist-mv-link";',
    'export {mvMemberAbsence} from "./lib/idol/mv-member-appearance";',
    'export {publicMvPortrait} from "./lib/idol/mv-public-media";',
    'export {memberWorks} from "./lib/idol/member-works";',
    'export {reviewedMvUrl} from "./lib/idol/reviewed-work-metadata";',
  ].join('\n')},
  bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',metafile:true,
  external:['react','react/*','react-dom','react-dom/*'],loader:{'.css':'empty'},
});
assert.ok(!Object.keys(build.metafile.inputs).some(file=>file.endsWith('snapshot.json')));
const mod = {exports:{}};
compileFunction(build.outputFiles[0].text,['module','exports','require'])(mod,mod.exports,require);
const api = mod.exports;
const id = 'C3GouGa0noM', other = 'BBBBBBBBBBB', watch = 'https://www.youtube.com/watch?v='+id;
const conflicts = [
  watch+'&v='+other, watch+'&%76='+other,
  'https://www.youtube.com/embed/'+other+'?v='+id,
  'https://m.youtube.com/shorts/'+other+'/?v='+id,
  'https://youtu.be/'+id+'?v='+other,
  'https://youtu.be/'+id+'/?v='+other,
  'https://www.youtube.com/embed/%42BBBBBBBBBB?v='+id,
];
const synthetic = require('./fixtures/catalog.synthetic.json');

function render(work,view='mv',owner=false,ratings=[]) {
  const data = {...synthetic,mode:'live',works:[work],ratings};
  const page = h(api.Access,{canEdit:owner},h(api.WorkDetail,{work,data,initialView:view}));
  const {document} = parseHTML('<html><body>'+renderToStaticMarkup(page)+'</body></html>');
  for(const hidden of document.querySelectorAll('script,style,[inert],[hidden]')) hidden.remove();
  return document.body;
}

test('conflicting YouTube IDs cannot choose a clip, typed artist link or no-cast declaration',()=>{
  for(const url of conflicts) {
    const work = {...synthetic.works[0],url,id:'recvxyOz5XqKXj',groupIds:['recGroup'],placeholder:null};
    assert.equal(api.videoId(url),null,url);
    assert.equal(api.hasConflictingVideoIds(url),true);
    assert.equal(api.mvMemberAbsence(work),null);
    assert.equal(api.artistMvWorkId({works:[work]},'recGroup',watch,work.id),null);
    assert.equal(api.artistMvWorkId({works:[{...work,url:watch}]},'recGroup',url,work.id),null);
  }
});

test('a mixed URL has no player, original launch or identity photos while history and the stage remain available',()=>{
  const portrait = require('../data/mv-public-media.json').portraits[0];
  const work = {...synthetic.works[0],id:portrait.workId,score:0,stageScore:0,url:'https://www.youtube.com/embed/'+other+'?v='+portrait.videoId};
  const member = {...synthetic.members[0],id:portrait.memberId};
  const rating = {id:'recOldRating',name:'History',memberIds:[member.id],workIds:[work.id],score:0,stylingScore:8,
    memory:'keep this memory',note:'keep this note',personalPhotoEligible:true,
    photo:{table:'ratings',recordId:'recOldRating',index:0,kind:'本 MV 截图'}};
  const data = {...synthetic,mode:'live',works:[work],members:[member],ratings:[rating]};
  for(const owner of [false,true]) {
    const page = h(api.Access,{canEdit:owner},h(api.WorkDetail,{work,data}));
    const {document} = parseHTML('<html><body>'+renderToStaticMarkup(page)+'</body></html>');
    assert.ok(document.querySelector('.video-missing'));
    assert.ok(!document.querySelector('.video-play,.video-caption a,iframe,.video-stage img,.mv-identity-frame img,.credit-score-action'));
    assert.match(document.querySelector('.cast-card').textContent,/keep this memory.*keep this note/);
    assert.equal(document.querySelector('.work-score strong').textContent,'0.0');
  }
  assert.equal(api.publicMvPortrait(work,member.id),null);
  const [item] = api.memberWorks(data,member.id);
  assert.equal(item.photo,null);
  assert.equal(item.performance,0);
  const stage = render(work,'stage');
  assert.ok(stage.querySelector('.video-play'));
  assert.equal(stage.querySelector('.video-caption a').getAttribute('href'),work.stage.url);
});

test('existing watch, short, embed, shared timestamp and external references retain their meaning',()=>{
  for(const url of [watch,watch+'&v='+id,watch+'&t=33m01s',watch+'&time_continue=1981',
    'https://youtu.be/'+id+'?si=example#t=99','https://m.youtube.com/shorts/'+id,
    'https://youtube.com/embed/'+id+'?start=1981&end=2188','http://youtube.com/watch?v='+id]) {
    assert.equal(api.videoId(url),id,url);
    assert.equal(api.hasConflictingVideoIds(url),false);
  }
  for(const url of ['','invalid','https://example.org/?v='+id+'&v='+other,
    'https://x.com/artist/status/123/video/1','https://www.bilibili.com/video/BV1JctKeyEgw/?p=2&cid=25864110751']) {
    assert.equal(api.videoId(url),null);
    assert.equal(api.hasConflictingVideoIds(url),false);
    if(url.startsWith('https:')) {
      const page = render({...synthetic.works[0],url});
      assert.equal(page.querySelector('.video-caption a').getAttribute('href'),url);
    }
  }
});

test('the public inventory and later reviewed additions keep 607 identities and nine unassigned rows',()=>{
  const inventory = require('../data/stages/inventory.json').works;
  const reviewed = require('../data/reviewed-editorial-work-imports.json');
  const rows = inventory.map(({recordId:id,song,groupIds,mv})=>({
    id,url:api.reviewedMvUrl({id,song,groupIds,url:mv.url??''}),
    expected:id==='rec28ldfRTrEng'?'00tUzCOPI6g':mv.videoId??null,
  }));
  rows.push(...reviewed.map(r=>({id:r.workId,url:'https://www.youtube.com/watch?v='+r.videoId,expected:r.videoId})));
  for(const {id,url,expected} of rows) {
    assert.equal(api.videoId(url),expected,id);
    assert.equal(api.hasConflictingVideoIds(url),false,id);
  }
  assert.equal(rows.filter(row=>row.expected).length,607);
  assert.equal(rows.filter(row=>!row.expected).length,9);
});

test('neither conflicting ID can create a personal score or save journal entry',async t=>{
  const {harness} = require('./helpers/personal-mv-ratings.cjs');
  const {api,sql,seed} = harness({scoreOnly:true});
  t.after(()=>sql.close());
  const work = {id:'recWork',url:conflicts[2],groupIds:['recGroup']};
  const member = {id:'recMember',groupIds:work.groupIds};
  seed('works',work.id,{[api.F.works.url]:work.url,[api.F.works.groups]:work.groupIds});
  seed('members',member.id,{[api.F.members.groups]:member.groupIds});
  const catalog = {works:[work],members:[member],groups:[],ratings:[]};
  const {scope} = await api.personalMvRatingsForOwner('owner',await api.ownControl('owner'),catalog);
  for (const videoId of [id,other]) {
    const body = {workId:work.id,memberId:member.id,scope,videoId,score:0,stylingScore:null,revision:0,operationId:crypto.randomUUID()};
    await assert.rejects(api.savePersonalMvRating('owner',body),e=>e.status===409&&e.code==='MV_SOURCE_CHANGED');
  }
  for (const table of ['idol_saves','idol_personal_mv_ratings']) {
    assert.equal(sql.prepare('SELECT COUNT(*) n FROM '+table).get().n,0);
  }
});

test('a conflicting refresh keeps the unsaved draft, refuses mixed writes and still permits independent changes',async()=>{
  const {harness,Runner,find,text,tick} = require('./helpers/read-recovery-harness.cjs');
  for(const table of ['works','ratings']) {
    const form = harness(),r = new Runner(form.exports.Editor);
    const props = {table,id:'recOld',mode:'live',workView:'mv',initiallyOpen:true,stageVideoId:'ABCDEFGHIJK'};
    const score = ()=>find(r.tree,n=>n.props['aria-label']===(table==='works'?'MV 分数':'表现分'));
    const save = ()=>find(r.tree,n=>n.type==='button'&&/保存作品修改|保存此条记录/.test(text(n)));
    r.render(props);
    await tick();
    form.reply(0,table==='works'?{score:7,stageScore:6,watched:'',note:'old'}:{score:7,stylingScore:3,memory:'',note:'old'});
    await tick();
    r.render();
    score().props.onChange({target:{value:'0'}});
    r.render({...props,mvConflict:true});
    assert.equal(score().props.value,0);
    assert.ok(save().props.disabled);
    await save().props.onClick();
    assert.equal(form.requests.length,1);
    assert.ok(!score().props.disabled);
    score().props.onChange({target:{value:'7'}});
    r.render();
    assert.ok(score().props.disabled);
    find(r.tree,n=>n.type==='textarea'&&n.props.value==='old').props.onChange({target:{value:'new note'}});
    r.render();
    assert.ok(!save().props.disabled);
    if(table==='works') {
      r.render({...props,workView:'stage',mvConflict:true});
      assert.ok(!find(r.tree,n=>n.props['aria-label']==='作品整体舞台分').props.disabled);
    }
    r.unmount();
  }
});

test('a lost response can still be reconciled with exactly the existing operation after a conflicting refresh',async()=>{
  const {harness,Runner,find,text,tick} = require('./helpers/read-recovery-harness.cjs');
  const form = harness(),r = new Runner(form.exports.Editor);
  let receipts = 0;
  const props = {table:'works',id:'recLost',mode:'live',workView:'mv',onSaved:()=>receipts++};
  const submit = ()=>find(r.tree,n=>n.type==='button'&&/保存作品修改|核对上次保存/.test(text(n)));
  r.render(props);
  await tick();
  form.reply(0,{score:7,stageScore:null,watched:'',note:'old'});
  await tick();
  r.render();
  find(r.tree,n=>n.props['aria-label']==='MV 分数').props.onChange({target:{value:'0'}});
  r.render();
  const first = submit().props.onClick();
  form.requests[1].reject(new Error('simulated connection loss'));
  await first;
  r.render({...props,mvConflict:true});
  assert.equal(text(submit()),'核对上次保存');
  assert.equal(submit().props.disabled,false);
  const second = submit().props.onClick();
  assert.equal(form.requests[2].options.body,form.requests[1].options.body);
  const request = JSON.parse(form.requests[2].options.body);
  form.requests[2].resolve(Response.json({...request,saved:true,verified:true,revision:'b'.repeat(64),values:{score:0,stageScore:null,watched:'',note:'old'}}));
  await second;
  r.render();
  assert.match(text(r.tree),/已保存/);
  assert.equal(receipts,1);
  assert.equal(submit().props.disabled,true);
  r.unmount();
});
