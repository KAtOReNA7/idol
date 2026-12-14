const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');const root=require('node:path').resolve(__dirname,'..'),ts=require(root+'/node_modules/typescript');
const {beforeMemberScoreBinding}=require('./helpers/before-member-score-binding.cjs');
const emit=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function tracer(){let now=1000;const logs=[],e={};vm.runInNewContext('(function(exports){'+emit(fs.readFileSync(root+'/lib/idol/read-diagnostics.ts','utf8'))+'})',{Date:{now:()=>now},console:{warn:s=>logs.push(JSON.parse(s))}})(e);return{...e,logs,advance:ms=>now+=ms};}
function route(kind,{native=false,failStage=null}={}){const t=tracer(),calls=[];class AppError extends Error{constructor(code,message,status=502){super(message);this.code=code;this.status=status;}}const wait=async(name,result,ms=11)=>{calls.push(name);t.advance(ms);if(failStage===name)throw new AppError('MEDIA_HTTP_403','do-not-log-private-error-message');return result};const stubs={
'@/lib/idol/native-storage':{ownControl:()=>wait('storage',{mode:'feishu'}),assertSourceUnchanged:()=>wait('fence',null)},
'@/lib/idol/public-access':{ownerForRequest:()=>wait('auth',{userId:'do-not-log-user'})},
'@/lib/idol/public-reader':{readPublicMedia:()=>assert.fail('Owner fixture reached the public media reader')},
'@/lib/idol/native-reader':{readNativeDetail:()=>wait('nativeDetail',native?{values:{note:'do-not-log-native-comment'}}:null),readNativeMedia:()=>wait('nativeMedia',native?new Response('synthetic'):null)},
'@/lib/idol/feishu':{AppError,isTable:v=>['works','members','ratings','groups'].includes(v),getRecord:()=>wait('record',{fields:{note:'do-not-log-private-comment'}}),mediaBytes:()=>wait('mediaHeaders',new Response('synthetic-image',{headers:{'Content-Type':'image/png'}}),4100)},
'@/lib/idol/live':{schema:async(...args)=>{assert.deepEqual(args,['ratings']);return wait('schema',[],3100)},editableValues:()=>({note:'do-not-log-private-comment'}),byId:()=>({photo:[{file_token:'do-not-log-attachment-token'}]})},
'@/lib/idol/save':{recoverRecordSave:()=>wait('pendingSaveCheck',null)},'@/lib/idol/hash':{hash:async()=> 'synthetic-revision'},'@/lib/idol/read-diagnostics':t,'@/lib/idol/fields':{F:{ratings:{photo:'photo'},members:{photo:'photo'}}},
'@/lib/idol/http':{requireUser:()=>wait('auth',{userId:'do-not-log-user'}),json:d=>Response.json(d),failure:e=>Response.json({error:e.code},{status:e.status??502})}};
const e={};vm.runInNewContext('(function(require,exports){'+emit(fs.readFileSync(root+'/app/api/'+kind+'/route.ts','utf8'))+'})',{URL,Response})(n=>{const timelineModule=require('./helpers/timeline-dependency-loader.cjs').timelineDependency(n);if(timelineModule!==undefined)return timelineModule;assert.ok(Object.hasOwn(stubs,n),'unexpected module '+n);return stubs[n]},e);return{...e,...t,calls};}
test('records route uses existing nonforced schema, preserves fresh record/fence, safe stage trace only',async()=>{const h=route('records'),r=await h.GET(new Request('https://synthetic.test/api/records?table=ratings&id=recSynthetic'));assert.equal(r.status,200);assert.deepEqual(h.calls,['auth','storage','nativeDetail','pendingSaveCheck','schema','record','fence']);assert.equal(h.logs.length,1);const l=h.logs[0];assert.equal(l.route,'records');assert.equal(l.table,'ratings');assert.equal(l.recordId,'recSynthetic');assert.equal(l.stages.schema,3100);assert.equal(l.stages.record,11);assert.equal(l.status,200);assert.doesNotMatch(JSON.stringify(l),/do-not-log|synthetic.test|note|fields|revision/);});
test('media route retains source fence and logs header phase plus safe HTTP code, no token/body',async()=>{const h=route('media'),r=await h.GET(new Request('https://synthetic.test/api/media?table=ratings&record=recSynthetic'));assert.equal(r.status,200);assert.deepEqual(h.calls,['auth','storage','nativeMedia','schema','record','mediaHeaders','fence']);assert.equal(h.logs[0].stages.mediaHeaders,4100);assert.doesNotMatch(JSON.stringify(h.logs),/do-not-log|synthetic.test|token|note|fields/);const failed=route('media',{failStage:'mediaHeaders'}),response=await failed.GET(new Request('https://synthetic.test/api/media?table=ratings&record=recSynthetic'));assert.equal(response.status,502);assert.equal(failed.logs[0].errorCode,'MEDIA_HTTP_403');assert.doesNotMatch(JSON.stringify(failed.logs),/do-not-log/);});
test('native routes do not fall back to Feishu or schema, and still fence',async()=>{for(const kind of ['records','media']){const h=route(kind,{native:true}),r=await h.GET(new Request('https://synthetic.test/api/'+kind+'?table=ratings&id=recSynthetic&record=recSynthetic'));assert.equal(r.status,200);assert.deepEqual(h.calls,['auth','storage',kind==='media'?'nativeMedia':'nativeDetail','fence']);assert.equal(h.logs.length,0);}});
test('trace suppresses fast success, keeps errors, sanitizes malformed identifiers/error strings',()=>{const h=tracer();h.readTrace('records','ratings','recSynthetic').finish(200);assert.equal(h.logs.length,0);const t=h.readTrace('media','ratings?private=x','not-valid\nprivate');h.advance(21);t.mark('record');t.finish(502,'token?private-content');assert.equal(h.logs.length,1);assert.equal(h.logs[0].table,'invalid');assert.equal(h.logs[0].recordId,'invalid');assert.equal(h.logs[0].errorCode,'UNKNOWN');assert.doesNotMatch(JSON.stringify(h.logs),/private/);});
test('save freshness, OCC and single-shot PUT still match the read-only contract',()=>{
 const {execFileSync}=require('node:child_process');
 // A staged edit must not make this check pass. Anchor it to the actual
 // pre-upgrade code and also exercise the running source below.
 for(const file of ['lib/idol/save.ts','lib/idol/native-save.ts','app/api/save/route.ts']){
  const reference=execFileSync('git',['show','c0864a0004833aca7269e6ba58397cdb18ab2548:apps/idol-site/'+file],{cwd:root});
  const bytes=fs.readFileSync(root+'/'+file);
  assert.deepEqual(beforeMemberScoreBinding(file,bytes),reference,file);
  const windows=Buffer.from(bytes.toString().replace(/\r?\n/g,'\r\n'));
  assert.deepEqual(beforeMemberScoreBinding(file,windows),reference,file+' CRLF checkout');
  for(const extra of [' ','\t','\r','// synthetic edit\r\n']){
   const changed=Buffer.concat([Buffer.from(extra),windows]);
   assert.notDeepEqual(beforeMemberScoreBinding(file,changed),reference,file+' keeps other whitespace and edits');
  }
  if(file.startsWith('lib/idol/')){
   assert.throws(()=>beforeMemberScoreBinding(file,reference),/reviewed rating guard/);
   const changed=Buffer.from(bytes.toString().replace('memberId:member.record_id','memberId:work.record_id'));
   assert.throws(()=>beforeMemberScoreBinding(file,changed),/reviewed rating guard/);
   const wrongMember=Buffer.from(windows.toString().replace('memberId:member.record_id','memberId:work.record_id'));
   assert.throws(()=>beforeMemberScoreBinding(file,wrongMember),/reviewed rating guard/);
   const wrongField=Buffer.from(bytes.toString().replace("Object.hasOwn(values,'score'))assertMvScoreSource","Object.hasOwn(values,'note'))assertMvScoreSource"));
   assert.throws(()=>beforeMemberScoreBinding(file,wrongField),/reviewed rating guard/);
   const omittedImport=Buffer.from(bytes.toString().replace(',assertMvScoreSource}', '}'));
   assert.throws(()=>beforeMemberScoreBinding(file,omittedImport),/reviewed rating guard import/);
   const omittedVideo=Buffer.from(bytes.toString().replace('...(mvVideoId!==undefined?{mvVideoId}:{}),',''));
   assert.throws(()=>beforeMemberScoreBinding(file,omittedVideo),/reviewed rating guard request identity/);
   const noRecheck=Buffer.from(bytes.toString().replace(file.endsWith('native-save.ts')?'w.revision = ?':'await recheckRatingMv?.();',''));
   assert.throws(()=>beforeMemberScoreBinding(file,noRecheck),/reviewed rating guard (transaction|locked read)/);
   const unsafeSignature=Buffer.from(bytes.toString().replace('input:Record<string,unknown>','input:any'));
   assert.throws(()=>beforeMemberScoreBinding(file,unsafeSignature),/narrow the unvalidated input/);
   const unrelated=Buffer.concat([bytes,Buffer.from('\n// additional edit')]);
   assert.notDeepEqual(beforeMemberScoreBinding(file,unrelated),reference);
  }
 }
 const save=fs.readFileSync(root+'/lib/idol/save.ts','utf8'),api=fs.readFileSync(root+'/lib/idol/feishu.ts','utf8');
 assert.match(save,/schema\(table,true\)/);
 assert.match(save,/hash\(before.fields\)!==revision/);
 assert.match(api,/readOnly=method==='GET'\|\|isFixedSearch\(path,body,method\)/);
 assert.match(api,/attempts=readOnly\?3:1/);
});
test('source checkout handling leaves original bytes and unrelated source files untouched',()=>{
 const bytes=Buffer.from([0xff,0x0d,0x0a,0x20,0x00]);
 for(const path of ['public/example.png','data/example.json','lib/idol/public-access.ts','example/save.ts']){
  assert.strictEqual(beforeMemberScoreBinding(path,bytes),bytes);
 }
});
