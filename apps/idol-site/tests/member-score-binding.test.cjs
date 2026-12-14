const test=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {readFileSync,readdirSync}=require('node:fs');
const {compileFunction}=require('node:vm');
const {buildSync}=require('esbuild');
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {parseHTML}=require('linkedom');

const build=buildSync({
 stdin:{contents:[
  "export {saveRecord} from './lib/idol/save';",
  "export {nativeRevision} from './lib/idol/native-save';",
  "export {hash} from './lib/idol/hash';",
  "export {F} from './lib/idol/fields';",
  "export {PublicAccessProvider} from './components/public-access';",
  "export {WorkDetail} from './components/catalog/work-detail';",
 ].join('\n'),resolveDir:process.cwd()},
 write:false,bundle:true,platform:'node',format:'cjs',jsx:'automatic',metafile:true,
 external:['react','react/*','react-dom','react-dom/*','cloudflare:workers','./feishu','./catalog','./durable-catalog'],
 loader:{'.css':'empty'},
});
assert.ok(!Object.keys(build.metafile.inputs).some(path=>path.endsWith('snapshot.json')));
const load=compileFunction(build.outputFiles[0].text,['module','exports','require']);
const work={id:'recWork',url:'https://youtu.be/abcdefghijk',name:'Synthetic',song:'Synthetic',groupIds:[],score:null,stageScore:null};
const member={id:'recMember',name:'Test',stageName:'Test',groupIds:[],photo:null};
const links={workIds:[work.id],memberIds:[member.id]};
const invalid=[
 {workIds:[]},{memberIds:[]},{workIds:[work.id,'recOtherWork']},{memberIds:[member.id,'recOther']},
 {workIds:[work.id,work.id]},{memberIds:[member.id,member.id]},
 {workIds:['recGone']},{memberIds:['recGone']},
].map(change=>({...links,...change}));
const history={score:0,stylingScore:7.5,note:'旧备注',memory:'旧记忆点'};

function harness(t,mode){
 const sql=new DatabaseSync(':memory:');
 t.after(()=>sql.close());
 for(const file of readdirSync('drizzle').filter(name=>name.endsWith('.sql')).sort())sql.exec(readFileSync('drizzle/'+file,'utf8'));
 const db={
  prepare(query){
   const stmt=sql.prepare(query);let args=[];
   return {bind(...values){args=values;return this;},first(){return stmt.get(...args)??null;},run(){return stmt.run(...args);}};
  },
  async batch(stmts){
   sql.exec('BEGIN');
   try{const results=stmts.map(s=>s.run());sql.exec('COMMIT');return results;}
   catch(error){sql.exec('ROLLBACK');throw error;}
  },
 };
 class AppError extends Error{constructor(code,message,status){super(message);this.code=code;this.status=status;}}
 const rows=new Map(),writes=[],fields={};
 const feishu={
  TABLES:{ratings:1,works:2,members:3,groups:4},AppError,isTable:table=>Object.hasOwn(feishu.TABLES,table),
  listFields:async table=>fields[table],
  async getRecord(table,id){
   assert.equal(mode,'feishu');
   const row=rows.get(table+':'+id);
   if(!row)throw new AppError('RECORD_NOT_FOUND','missing',404);
   return structuredClone(row);
  },
  async updateRecord(table,id,patch){
   assert.equal(mode,'feishu');writes.push({table,id,patch});Object.assign(rows.get(table+':'+id).fields,patch);
  },
 };
 const mod={exports:{}};
 const mock={'./feishu':feishu,'./catalog':{invalidateCatalog(){}},'./durable-catalog':{async invalidateDurableCatalog(){}},'cloudflare:workers':{env:{DB:db}}};
 load(mod,mod.exports,name=>mock[name]??require(name));
 const api=mod.exports,{F}=api;
 fields.ratings=Object.entries({works:18,members:18,score:1,stylingScore:2,note:1,memory:1})
  .map(([key,type])=>({field_id:F.ratings[key],field_name:key,type}));
 fields.works=Object.entries({url:15,song:1,groups:18,score:2,stageScore:2,note:1})
  .map(([key,type])=>({field_id:F.works[key],field_name:key,type}));
 if(mode==='native'){
  sql.exec("INSERT INTO idol_storage_control VALUES ('main','owner','native',1,'snap',NULL,0)");
  sql.prepare('INSERT INTO idol_native_fields VALUES (?,?,?,?)').run('snap:ratings','snap','ratings',JSON.stringify(fields.ratings));
  sql.prepare('INSERT INTO idol_native_fields VALUES (?,?,?,?)').run('snap:works','snap','works',JSON.stringify(fields.works));
 }
 async function seed(table,id,values){
  if(mode==='feishu'){
   rows.set(table+':'+id,{record_id:id,fields:values});
   return api.hash(values);
  }
  const raw=Object.fromEntries(Object.entries(values).map(([key,value])=>[F[table][key],value]));
  const revision=await api.nativeRevision('snap',table,id,1,raw);
  sql.prepare('INSERT INTO idol_native_records(key,snapshot_id,table_key,record_id,fields_json,revision,version,updated_at) VALUES(?,?,?,?,?,?,1,0) ON CONFLICT(key) DO UPDATE SET fields_json=excluded.fields_json, revision=excluded.revision')
   .run('snap:'+table+':'+id,'snap',table,id,JSON.stringify(raw),revision);
  return revision;
 }
 async function rating(id,link){
  const values={...history,score:'0',works:[{record_ids:link.workIds}],members:[{record_ids:link.memberIds}]};
  const revision=await seed('ratings',id,values);
  return {table:'ratings',recordId:id,revision,operationId:crypto.randomUUID()};
 }
 const stored=id=>mode==='native'?sql.prepare('SELECT fields_json,revision,version FROM idol_native_records WHERE record_id=?').get(id):structuredClone(rows.get('ratings:'+id));
 return {api,sql,db,seed,rating,stored,writes,feishu};
}

for(const mode of ['native','feishu']){
 for(const table of ['works','ratings']){
  test(mode+' '+table+' verifies the MV before the first score write and replays only its exact receipt',async t=>{
   const h=harness(t,mode),mvVideoId='abcdefghijk';
   const revision=await h.seed('works',work.id,{url:work.url,score:6,note:''});
   await h.seed('members',member.id,{});
   const request=table==='works'?{table,recordId:work.id,revision,operationId:crypto.randomUUID()}:await h.rating('recRating',links);
   const values=table==='works'?{score:0,note:'MV'}:{stylingScore:0,note:'造型'};
   const body={...request,values,mvVideoId};
   for(const wrong of ['BBBBBBBBBBB',null,'',false,[],{id:mvVideoId}]){
    await assert.rejects(h.api.saveRecord('owner',{...body,mvVideoId:wrong}),e=>e.status===409&&e.code==='MV_SOURCE_CHANGED');
   }
   assert.equal(h.writes.length,0);
   assert.equal(h.sql.prepare('SELECT count(*) n FROM idol_saves').get().n,0);
   const receipt=await h.api.saveRecord('owner',body);
   assert.equal(receipt.saved,true);
   assert.equal(receipt.verified,true);
   assert.equal(receipt.values[table==='works'?'score':'stylingScore'],0);
   const {operationId,...expected}=body;
   assert.equal(h.sql.prepare('SELECT request_hash FROM idol_saves WHERE id=?').get(operationId).request_hash,await h.api.hash(expected));
   await h.seed('works',work.id,{url:'https://youtu.be/BBBBBBBBBBB'});
   assert.deepEqual(await h.api.saveRecord('owner',body),receipt);
   for(const wrong of ['BBBBBBBBBBB',undefined,null]){
    await assert.rejects(h.api.saveRecord('owner',{...body,mvVideoId:wrong}),e=>e.code==='IDEMPOTENCY_CONFLICT');
   }
   assert.equal(h.writes.length,mode==='native'?0:1);
   assert.equal(h.sql.prepare('SELECT count(*) n FROM idol_saves').get().n,1);
  });
  test(mode+' '+table+' uses the reviewed HURRICANE URL only for its exact empty source',async t=>{
   const h=harness(t,mode),id='rec28ldfRTrEng',mvVideoId='00tUzCOPI6g';
   const source={url:'',groups:[{record_ids:['rec28ldfRTiD0h']}],song:'HURRICANE',score:6};
   await h.seed('members',member.id,{});
   const rating=await h.rating('recRating',{...links,workIds:[id]});
   async function save(row,expected){
    const revision=await h.seed('works',id,row);
    const request=table==='works'?{table,recordId:id,revision,operationId:crypto.randomUUID()}:rating;
    return h.api.saveRecord('owner',{...request,values:{score:null},mvVideoId:expected});
   }
   for(const input of [{...source,song:'HURRICANE remix'},{...source,groups:[]},{...source,url:'https://youtu.be/BBBBBBBBBBB'}]){
    await assert.rejects(save(input,mvVideoId),e=>e.code==='MV_SOURCE_CHANGED');
   }
   await assert.rejects(save(source,null),e=>e.code==='MV_SOURCE_CHANGED');
   assert.equal((await save(source,mvVideoId)).values.score,null);
  });
 }
 test(mode+' honors explicit missing MV identity and preserves older unbound hashes and text-only changes',async t=>{
  const h=harness(t,mode),revision=await h.seed('works',work.id,{url:'',score:6,note:''});
  await h.seed('members',member.id,{});
  for(const [id,values,mvVideoId] of [['recEmpty',{score:null},null],['recLegacy',{score:1},undefined],['recTextOnly',{note:'仅文字'},'BBBBBBBBBBB']]){
   const body={...await h.rating(id,links),values};
   const result=await h.api.saveRecord('owner',{...body,mvVideoId});
   assert.equal(result.saved,true);
   const {operationId,...legacy}=body;
   const expected=mvVideoId===null?{...legacy,mvVideoId}:legacy;
   assert.equal(h.sql.prepare('SELECT request_hash FROM idol_saves WHERE id=?').get(operationId).request_hash,await h.api.hash(expected));
   assert.deepEqual(await h.api.saveRecord('owner',{...legacy,operationId,...(mvVideoId===null?{mvVideoId}: {})}),result);
  }
  const note={table:'works',recordId:work.id,revision,values:{note:'仅点评'},operationId:crypto.randomUUID()};
  const result=await h.api.saveRecord('owner',{...note,mvVideoId:'BBBBBBBBBBB'});
  assert.deepEqual(await h.api.saveRecord('owner',note),result);
 });
 test(mode+' rejects the first attempt after a linked work changed between lookup and write',async t=>{
  const h=harness(t,mode);
  await h.seed('works',work.id,{url:work.url});
  await h.seed('members',member.id,{});
  const request={...await h.rating('recRating',links),values:{score:8.5},mvVideoId:'abcdefghijk'};
  const before=h.stored(request.recordId);
  const replace=()=>h.seed('works',work.id,{url:'https://youtu.be/BBBBBBBBBBB'});
  if(mode==='native'){
   const batch=h.db.batch;
   h.db.batch=async stmts=>{await replace();return batch(stmts);};
  }else{
   const get=h.feishu.getRecord;
   let reads=0;
   h.feishu.getRecord=async(table,id)=>{
    if(table==='ratings'&&++reads===2)await replace();
    return get(table,id);
   };
  }
  await assert.rejects(h.api.saveRecord('owner',request),e=>['EDIT_CONFLICT','MV_SOURCE_CHANGED'].includes(e.code));
  assert.deepEqual(h.stored(request.recordId),before);
  assert.equal(h.writes.length,0);
  assert.equal(h.sql.prepare("SELECT count(*) n FROM idol_saves WHERE status='done'").get().n,0);
  assert.equal(h.sql.prepare('SELECT count(*) n FROM idol_record_locks').get().n,0);
 });
 test(mode+' blocks mixed YouTube IDs before journaling a score, but allows notes and the independent stage',async t=>{
  const h=harness(t,mode),id='rec28ldfRTrzDX';
  const url='https://www.youtube.com/embed/BBBBBBBBBBB?v=AAAAAAAAAAA';
  const revision=await h.seed('works',id,{url:{link:url},score:7,stageScore:null,note:''});
  await h.seed('members',member.id,{});
  const mv={table:'works',recordId:id,revision,operationId:crypto.randomUUID()};
  const rating=await h.rating('recRating',{...links,workIds:[id]});
  const rejects=(request,values)=>assert.rejects(
   h.api.saveRecord('owner',{...request,values}),error=>error.status===409&&error.code==='MV_SOURCE_CHANGED');
  await rejects(mv,{score:0,note:'should not partially save'});
  await rejects(mv,{score:null});
  await rejects({...mv,mvVideoId:null},{score:0});
  await rejects(rating,{score:0});
  await rejects({...rating,mvVideoId:null},{stylingScore:0});
  await rejects(rating,{stylingScore:null,memory:'should not partially save'});
  assert.equal(h.writes.length,0);
  for(const table of ['idol_saves','idol_record_locks'])assert.equal(h.sql.prepare('SELECT COUNT(*) n FROM '+table).get().n,0);
  const note=await h.api.saveRecord('owner',{...rating,values:{note:'keep'}});
  assert.equal(note.values.note,'keep');
  const stage=require('../data/stage-videos.json')[id];
  const stageRequest={...mv,values:{stageScore:0,note:'ok'},stageVideoId:stage.videoId};
  const saved=await h.api.saveRecord('owner',{...stageRequest,mvVideoId:'BBBBBBBBBBB'});
  assert.deepEqual(await h.api.saveRecord('owner',stageRequest),saved);
  assert.equal(saved.values.score,7);
  assert.equal(saved.values.stageScore,0);
  assert.equal(saved.values.note,'ok');
 });
 test(mode+' rejects empty, repeated, multiple and missing links before saving or journaling',async t=>{
  const h=harness(t,mode);
  await h.seed('works',work.id,{url:work.url});await h.seed('members',member.id,{});
  await h.seed('works','recOtherWork',{url:'https://youtu.be/zyxwvutsrqp'});await h.seed('members','recOther',{});
  for(const [i,link] of invalid.entries()){
   const request=await h.rating('recInvalid'+i,link),before=h.stored(request.recordId);
   for(const values of [{score:0},{stylingScore:null},{score:null,note:'不能部分保存'},{stylingScore:5,memory:'不能部分保存'}]){
    await assert.rejects(h.api.saveRecord('owner',{...request,...links,values}),e=>e.status===409&&e.code==='MEMBER_SCORE_BINDING');
   }
   assert.deepEqual(h.stored(request.recordId),before);
  }
  assert.equal(h.writes.length,0);
  for(const table of ['idol_saves','idol_record_locks'])assert.equal(h.sql.prepare('SELECT COUNT(*) n FROM '+table).get().n,0);
  const saved=await h.api.saveRecord('owner',{...await h.rating('recText',invalid[0]),values:{note:'仅改文字',memory:''}});
  assert.deepEqual(saved.values,{...history,note:'仅改文字',memory:''});
 });
 test(mode+' preserves 0, clearing, text and idempotent retries on an exact member/work pair',async t=>{
  const h=harness(t,mode);
  await h.seed('works',work.id,{url:work.url});await h.seed('members',member.id,{});
  let request=await h.rating('recRating',links);
  for(const values of [{score:null,stylingScore:0},{score:0,stylingScore:null}]){
   const input={...request,values},receipt=await h.api.saveRecord('owner',input);
   assert.deepEqual(receipt.values,{...history,...values});
   assert.deepEqual(await h.api.saveRecord('owner',input),receipt);
   request={...request,revision:receipt.revision,operationId:crypto.randomUUID()};
  }
  assert.equal(h.sql.prepare("SELECT COUNT(*) n FROM idol_saves WHERE status='done'").get().n,2);
  assert.equal(h.writes.length,mode==='native'?0:2);
 });
}

test('an unavailable member read stops before a write, and a fresh read can retry safely',async t=>{
 const h=harness(t,'feishu');
 await h.seed('works',work.id,{url:work.url});await h.seed('members',member.id,{});
 const input={...await h.rating('recRating',links),values:{stylingScore:0}};
 const get=h.feishu.getRecord;
 h.feishu.getRecord=async(table,id)=>{
  if(table==='members')throw new Error('synthetic read failure');
  return get(table,id);
 };
 await assert.rejects(h.api.saveRecord('owner',input),e=>e.status===503&&e.code==='PREFLIGHT_FAILED');
 assert.equal(h.writes.length,0);
 for(const table of ['idol_saves','idol_record_locks'])assert.equal(h.sql.prepare('SELECT COUNT(*) n FROM '+table).get().n,0);
 h.feishu.getRecord=get;
 assert.equal((await h.api.saveRecord('owner',input)).values.stylingScore,0);
 assert.equal(h.writes.length,1);
});

test('owner cast cards never select a first person or expose an editor for ambiguous history',t=>{
 const {api}=harness(t,'native');
 function render(link,members=[member,{...member,id:'recOther',name:'Other'}]){
  const row={id:'recRating',name:'原记录',photo:null,...history,...link};
  const data={mode:'live',members,groups:[],works:[work],ratings:[row]};
  const page=React.createElement(api.PublicAccessProvider,{canEdit:true},React.createElement(api.WorkDetail,{work,data}));
  return parseHTML('<html><body>'+renderToStaticMarkup(page)+'</body></html>').document.querySelector('.cast-card');
 }
 const normal=render(links);
 assert.equal(normal.getAttribute('data-photo-member'),member.id);
 assert.equal(normal.getAttribute('data-native-score-record'),'recRating');
 assert.ok(normal.querySelector('.mv-photo-score .editor-open'));
 function readonly(card){
  assert.equal(card.querySelector('.editor-open,.editor,.mv-photo-score'),null);
  assert.equal(card.getAttribute('data-photo-member'),null);
  assert.equal(card.getAttribute('data-native-score-record'),null);
  assert.ok(card.querySelector('.member-name[disabled]'));
  assert.ok(card.querySelector('.readonly-note'));
  assert.match(card.textContent,/原记录.*表现 0.*造型 7\.5.*旧记忆点.*旧备注/);
 }
 for(const link of invalid){
  const card=render(link);
  if(link.workIds.includes(work.id))readonly(card);
  else assert.equal(card,null);
 }
 readonly(render(links,[member,member]));
});

test('an open native editor cannot survive a catalog refresh with an ambiguous pair',async t=>{
 const {api}=harness(t,'native');
 const {window}=parseHTML('<html><body><div id="root"></div></body></html>');
 const calls=[];
 const env={
  window,document:window.document,Element:window.Element,HTMLElement:window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true,
  location:new URL('https://site.invalid/?view=works'),history:{state:null},
  addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window),
  fetch:async(url,options)=>{
   calls.push({url,options});
   const query=new URL(url,location);
   if(query.pathname!=='/api/records')throw Error('unexpected operation');
   const table=query.searchParams.get('table');
   const values=table==='works'?{score:null,stageScore:null,note:'',watched:''}:history;
   return Response.json({table,recordId:query.searchParams.get('id'),revision:'a'.repeat(64),values,watchedOptions:[]});
  },
 };
 const previous=Object.fromEntries(Object.keys(env).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 Object.assign(globalThis,env);
 const {createRoot}=require('react-dom/client');
 const container=document.getElementById('root'),root=createRoot(container);
 t.after(async()=>{
  await React.act(async()=>root.unmount());
  for(const [key,descriptor] of Object.entries(previous)){
   if(descriptor)Object.defineProperty(globalThis,key,descriptor);
   else delete globalThis[key];
  }
 });
 const credit=require('../data/public-work-credits.json').records.find(c=>c.workId==='recvxIZFknJ2Rq');
 const knownWork={...work,id:credit.workId,url:'https://www.youtube.com/watch?v='+credit.videoId,groupIds:[credit.groupId]};
 const knownMember={...member,id:credit.memberIds[0],groupIds:[credit.groupId]};
 const render=async (memberIds,url=knownWork.url)=>{
  const selected={...knownWork,url};
  const row={id:'recRating',name:'原记录',photo:null,...history,workIds:[knownWork.id],memberIds};
  const data={mode:'live',members:[knownMember],groups:[],works:[selected],ratings:[row]};
  await React.act(async()=>root.render(React.createElement(api.PublicAccessProvider,{canEdit:true},
   React.createElement(api.WorkDetail,{work:selected,data}))));
 };
 await render([knownMember.id]);
 const native='[data-score-record="recRating"]';
 assert.equal(container.querySelectorAll(native).length,2);
 await React.act(async()=>container.querySelector(native+' button').click());
 const input=container.querySelector(native+' .editor input');
 assert.ok(input);
 await render([knownMember.id],knownWork.url+'&v=BBBBBBBBBBB');
 assert.ok(container.querySelector('.video-missing'));
 assert.ok(!container.querySelector('.credit-score-action'));
 assert.ok(input===container.querySelector('.cast-card .editor input'),'preserve the current form and its draft while the URL is unresolved');
 assert.equal(input.disabled,true);
 await render([knownMember.id]);
 assert.ok(input===container.querySelector(native+' .editor input'),'restoring the same clip reuses the same form');
 assert.equal(input.disabled,false);
 const oldSlot=container.querySelector(native+' [data-score-placement]');
 await render([knownMember.id,'recOther']);
 assert.equal(container.querySelector(native),null);
 assert.equal(oldSlot.querySelector('.editor'),null);
 assert.ok(container.querySelector('.cast-card .readonly-note'));
 assert.equal(calls.filter(r=>r.url.includes('table=ratings')).length,1);
 assert.ok(calls.every(r=>r.url.startsWith('/api/records?')));
});

test('a confirmed rejection keeps the draft editable and does not ask to reconcile a nonexistent write',async()=>{
 const {harness:editor,Runner,find,text,tick}=require('./helpers/read-recovery-harness.cjs');
 for(const code of ['MEMBER_SCORE_BINDING','MV_HAS_NO_MEMBERS','MV_SOURCE_CHANGED']){
  const h=editor(),r=new Runner(h.exports.Editor);
  r.render({table:'ratings',id:'recRating',mode:'live',initiallyOpen:true});
  await tick();h.reply(0);await tick();r.render();
  const score=()=>find(r.tree,n=>n.props['aria-label']==='表现分');
  score().props.onChange({target:{value:'0'}});r.render();
  const pending=find(r.tree,n=>n.type==='button'&&text(n)==='保存此条记录').props.onClick();
  h.requests[1].resolve(Response.json({error:code},{status:409}));await pending;r.render();
  assert.equal(score().props.value,0);
  assert.equal(score().props.disabled,false);
  assert.match(text(r.tree),/重新载入/);
  assert.doesNotMatch(text(r.tree),/核对上次保存/);
  r.unmount();
 }
});
