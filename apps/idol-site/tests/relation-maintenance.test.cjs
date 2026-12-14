const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript'),{DatabaseSync}=require('node:sqlite');
const root=path.resolve(__dirname,'..');
async function harness(billlie=false){const sql=new DatabaseSync(':memory:');for(const f of fs.readdirSync(path.join(root,'drizzle')).filter(x=>x.endsWith('.sql')))sql.exec(fs.readFileSync(path.join(root,'drizzle',f),'utf8'));let fail=-1,lost=false,hook=null;const db={prepare(q){let args=[];return{bind(...a){args=a;return this},async first(){return sql.prepare(q).get(...args)||null},async all(){return{results:sql.prepare(q).all(...args)}},async run(){return q.trimStart().startsWith('SELECT')?{results:sql.prepare(q).all(...args)}:{results:[],meta:sql.prepare(q).run(...args)}}}},async batch(stmts){if(hook){const h=hook;hook=null;await h();}sql.exec('BEGIN');const results=[];try{for(let i=0;i<stmts.length;i++){if(i===fail)throw Error('injected');results.push(await stmts[i].run());}sql.exec('COMMIT');}catch(e){sql.exec('ROLLBACK');throw e;}if(lost){lost=false;throw Error('lost response');}return results;}};const cache=new Map();function load(file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file);const exports={};cache.set(file,exports);const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;function req(n){if(n==='cloudflare:workers')return{env:{DB:db}};if(n.startsWith('.')||n.startsWith('@/')){let f=n.startsWith('@/')?path.join(root,n.slice(2)):path.resolve(path.dirname(file),n);if(f.endsWith('.mjs'))return require(f);if(f.endsWith('.json'))return JSON.parse(fs.readFileSync(f));if(!path.extname(f))f+='.ts';return load(f);}return require(n);}vm.runInNewContext(`(function(require,exports){${js}})`,{crypto,console,TextEncoder,TextDecoder,Date,Map,Set,Uint8Array,Response,Request,URL,AbortSignal,fetch,setTimeout})(req,exports);return exports;}
 const originalApi=load(billlie?'lib/idol/billlie-zap-relations.ts':'lib/idol/relation-maintenance.ts'),api=billlie?{relationPairs:originalApi.billlieZapPairs,relationPreview:originalApi.billlieZapPreview,applyRelations:originalApi.applyBilllieZapRelations}:originalApi,F=load('lib/idol/fields.ts').F,rev=load('lib/idol/native-save.ts').nativeRevision;
 sql.prepare("INSERT INTO idol_storage_control VALUES ('main','owner','native',1,'snap',NULL,1)").run();sql.prepare("INSERT INTO idol_catalog_state(user_id,generation) VALUES ('owner',10)").run();
 for(const table of ['groups','members','works','ratings']){const fields=table==='ratings'?[{field_id:F.ratings.name,field_name:'名称',type:1},{field_id:F.ratings.members,field_name:'成员',type:18},{field_id:F.ratings.works,field_name:'作品',type:21}]:[];sql.prepare('INSERT INTO idol_native_fields VALUES (?,?,?,?)').run('snap:'+table,'snap',table,JSON.stringify(fields));}
 async function insert(table,id,raw){const fields=JSON.stringify(raw),revision=await rev('snap',table,id,1,raw);sql.prepare('INSERT INTO idol_native_records (key,snapshot_id,table_key,record_id,fields_json,revision,version,updated_at) VALUES (?,?,?,?,?,?,1,1)').run('snap:'+table+':'+id,'snap',table,id,fields,revision);}
 for(const p of api.relationPairs){await insert('members',p.memberId,{[F.members.name]:p.memberName,[F.members.note]:'synthetic untouched',[F.members.favorite]:0});if(!sql.prepare('SELECT 1 FROM idol_native_records WHERE record_id=?').get(p.workId))await insert('works',p.workId,{[F.works.url]:'https://youtu.be/'+p.videoId,[F.works.score]:0,[F.works.note]:'synthetic private',[F.works.watched]:'已观看'});}
 return{sql,api,F,insert,load,input:async()=>({operationId:crypto.randomUUID(),token:(await api.relationPreview('owner')).token}),set fail(v){fail=v},set lost(v){lost=v},set hook(v){hook=v}};
}
const count=(h,t)=>h.sql.prepare('SELECT count(*) n FROM '+t).get().n;
const generation=h=>h.sql.prepare('SELECT generation FROM idol_catalog_state').get().generation;
test('exact five creates native IDs, untouched existing rows, empty private fields, journal and replay',async()=>{const h=await harness(),before=h.sql.prepare('SELECT * FROM idol_native_records ORDER BY key').all(),i=await h.input(),r=await h.api.applyRelations('owner',i);assert.equal(r.pairs.length,5);const audit=JSON.parse(h.sql.prepare('SELECT patch_json FROM idol_saves').get().patch_json);assert.equal(audit.reviewedEvidenceSha256,'591e14ff5a2fa21de0f47e201885021802b0a65c2fb2c949f5df60db6e98753b');assert.equal(audit.approvalMessageId,'Sentinel_5424410f55d48191a46860c0d0d8ef14');assert.equal(count(h,'idol_saves'),1);assert.equal(generation(h),11);for(const p of r.pairs){assert.match(p.recordId,/^recNative[a-f0-9]{32}$/);const row=h.sql.prepare('SELECT * FROM idol_native_records WHERE record_id=?').get(p.recordId),raw=JSON.parse(row.fields_json);assert.deepEqual(Object.keys(raw).sort(),[h.F.ratings.name,h.F.ratings.members,h.F.ratings.works].sort());assert.equal(row.version,1);}assert.deepEqual(h.sql.prepare("SELECT * FROM idol_native_records WHERE table_key<>'ratings' ORDER BY key").all(),before);assert.equal(JSON.stringify(await h.api.applyRelations('owner',i)),JSON.stringify(r));assert.equal(generation(h),11);assert.equal((await h.api.relationPreview('owner')).missing,0);const data=await h.load('lib/idol/native-storage.ts').nativeExportSnapshot('owner');h.load('lib/idol/native-format.ts').validateArchive({formatVersion:'idol.native-archive.v1',capturedAt:new Date().toISOString(),source:'native',tables:{...data.tables,members:{...data.tables.members,records:[]},works:{...data.tables.works,records:[]}},journal:data.journal,locks:[],siteMetadata:{}});});
test('owner, shape, stale token, frozen mode reject without writes',async()=>{const h=await harness(),i=await h.input();await assert.rejects(h.api.applyRelations('other',i));await assert.rejects(h.api.applyRelations('owner',{...i,pairs:[]}));await assert.rejects(h.api.applyRelations('owner',{...i,token:'0'.repeat(64)}));h.sql.prepare("UPDATE idol_storage_control SET mode='frozen'").run();await assert.rejects(h.api.applyRelations('owner',i));assert.equal(count(h,'idol_saves'),0);});
for(let n=0;n<7;n++)test('transaction rollback '+n,async()=>{const h=await harness(),i=await h.input();h.fail=n;await assert.rejects(h.api.applyRelations('owner',i));assert.equal(count(h,'idol_saves'),0);assert.equal(generation(h),10);assert.equal(h.sql.prepare("SELECT count(*) n FROM idol_native_records WHERE table_key='ratings'").get().n,0);h.fail=-1;await h.api.applyRelations('owner',i);});
test('lost response reconciles; replay after freeze works; changed token conflicts',async()=>{const h=await harness(),i=await h.input();h.lost=true;const r=await h.api.applyRelations('owner',i);h.sql.prepare("UPDATE idol_storage_control SET mode='frozen',epoch=epoch+1").run();assert.equal(JSON.stringify(await h.api.applyRelations('owner',i)),JSON.stringify(r));await assert.rejects(h.api.applyRelations('owner',{...i,token:'0'.repeat(64)}));});
test('concurrent requests create once',async()=>{const h=await harness(),i=await h.input();const r=await Promise.allSettled([h.api.applyRelations('owner',i),h.api.applyRelations('owner',{...i,operationId:crypto.randomUUID()})]);assert.equal(r.filter(x=>x.status==='fulfilled').length,1);assert.equal(count(h,'idol_saves'),1);assert.equal(generation(h),11);});
test('existing pair unchanged; duplicate and multilink fail closed',async()=>{for(const mode of ['single','duplicate','multi']){const h=await harness(),p=h.api.relationPairs[0],raw={[h.F.ratings.members]:[p.memberId,...mode==='multi'?['recOther']:[]],[h.F.ratings.works]:[p.workId],[h.F.ratings.score]:'9'};await h.insert('ratings','recExisting',raw);if(mode==='duplicate')await h.insert('ratings','recDuplicate',raw);if(mode==='single'){const i=await h.input();await assert.rejects(h.api.applyRelations('owner',i));}else await assert.rejects(h.api.relationPreview('owner'));assert.equal(count(h,'idol_saves'),0);}});
for(const mutation of ['epoch','schema','target','ratings','generation'])test('commit guard '+mutation,async()=>{const h=await harness(),i=await h.input();h.hook=()=>{if(mutation==='epoch')h.sql.prepare('UPDATE idol_storage_control SET epoch=2').run();if(mutation==='schema')h.sql.prepare("UPDATE idol_native_fields SET fields_json='[]' WHERE table_key='ratings'").run();if(mutation==='target')h.sql.prepare("UPDATE idol_native_records SET fields_json='{}' WHERE table_key='works'").run();if(mutation==='ratings')h.sql.prepare("INSERT INTO idol_native_records VALUES ('snap:ratings:recOther','snap','ratings','recOther','{}','revision',1,1,0)").run();if(mutation==='generation')h.sql.prepare('UPDATE idol_catalog_state SET generation=12').run();};await assert.rejects(h.api.applyRelations('owner',i));assert.equal(count(h,'idol_saves'),0);});
test('deleted committed rows never recreated under same or new operation',async()=>{const h=await harness(),i=await h.input();await h.api.applyRelations('owner',i);h.sql.prepare("DELETE FROM idol_native_records WHERE table_key='ratings'").run();await assert.rejects(h.api.applyRelations('owner',i));await assert.rejects(h.api.applyRelations('owner',await h.input()));assert.equal(count(h,'idol_saves'),1);assert.equal(h.sql.prepare("SELECT count(*) n FROM idol_native_records WHERE table_key='ratings'").get().n,0);});
test('route owner/origin gates, bounded stream and no photo writes',()=>{const s=fs.readFileSync('app/api/manage/relations/route.ts','utf8'),lib=fs.readFileSync('lib/idol/relation-maintenance.ts','utf8');assert.equal((s.match(/requireUser\(\)/g)||[]).length,2);assert.match(s,/sameOrigin\(request\)/);assert.match(s,/size>1024/);assert.doesNotMatch(lib,/UPDATE idol_native_records|DELETE FROM|BUCKET|fetch\(/);});

test('overlapping same operation ID creates exactly five rows once',async()=>{const h=await harness(),i=await h.input();const r=await Promise.all([h.api.applyRelations('owner',i),h.api.applyRelations('owner',i)]);assert.equal(JSON.stringify(r[0]),JSON.stringify(r[1]));assert.equal(h.sql.prepare("SELECT count(*) n FROM idol_native_records WHERE table_key='ratings'").get().n,5);assert.equal(count(h,'idol_saves'),1);assert.equal(generation(h),11);});

const BILL_DIGEST='07cd3c5b1e0377c5f0684e96f53c9143aba44d5e59379af2b613883e6164154a';
test('Billlie exact seven empty native relations and distinct evidence audit',async()=>{const h=await harness(true),before=h.sql.prepare('SELECT * FROM idol_native_records ORDER BY key').all(),i=await h.input(),r=await h.api.applyRelations('owner',i);assert.equal(r.pairs.length,7);assert.equal(r.batch,'reviewed-billlie-zap-seven-relations-20261018');assert.equal(generation(h),11);for(const p of r.pairs){assert.match(p.recordId,/^recNative[a-f0-9]{32}$/);assert.equal(p.workId,'recvxyH5pz722q');assert.equal(p.videoId,'iqCx5RfI6Tw');const raw=JSON.parse(h.sql.prepare('SELECT fields_json FROM idol_native_records WHERE record_id=?').get(p.recordId).fields_json);assert.deepEqual(Object.keys(raw).sort(),[h.F.ratings.name,h.F.ratings.members,h.F.ratings.works].sort());}assert.deepEqual(h.sql.prepare("SELECT * FROM idol_native_records WHERE table_key<>'ratings' ORDER BY key").all(),before);const audit=JSON.parse(h.sql.prepare('SELECT patch_json FROM idol_saves').get().patch_json);assert.equal(audit.reviewedEvidenceSha256,BILL_DIGEST);assert.equal(audit.approvalMessageId,'Sentinel_e53732638034819180406bee0ef5c287');assert.equal((await h.api.relationPreview('owner')).missing,0);});
test('Billlie overlapping same operation creates seven once; lost reply and frozen retry reconcile',async()=>{const h=await harness(true),i=await h.input();h.lost=true;const r=await Promise.all([h.api.applyRelations('owner',i),h.api.applyRelations('owner',i)]);assert.equal(JSON.stringify(r[0]),JSON.stringify(r[1]));assert.equal(count(h,'idol_saves'),1);assert.equal(h.sql.prepare("SELECT count(*) n FROM idol_native_records WHERE table_key='ratings'").get().n,7);assert.equal(generation(h),11);h.sql.prepare("UPDATE idol_storage_control SET mode='frozen',epoch=2").run();assert.equal(JSON.stringify(await h.api.applyRelations('owner',i)),JSON.stringify(r[0]));});
for(let n=0;n<9;n++)test('Billlie atomic rollback '+n,async()=>{const h=await harness(true),i=await h.input();h.fail=n;await assert.rejects(h.api.applyRelations('owner',i));assert.equal(count(h,'idol_saves'),0);assert.equal(generation(h),10);assert.equal(h.sql.prepare("SELECT count(*) n FROM idol_native_records WHERE table_key='ratings'").get().n,0);});
test('Billlie deleted committed relation is not recreated',async()=>{const h=await harness(true),i=await h.input();await h.api.applyRelations('owner',i);h.sql.prepare("DELETE FROM idol_native_records WHERE table_key='ratings'").run();await assert.rejects(h.api.applyRelations('owner',i));await assert.rejects(h.api.applyRelations('owner',await h.input()));assert.equal(count(h,'idol_saves'),1);assert.equal(generation(h),11);});
test('both batches isolated; completed old five retry remains identical after new seven',async()=>{const h=await harness(),oldInput=await h.input(),old=await h.api.applyRelations('owner',oldInput),oldRows=h.sql.prepare("SELECT * FROM idol_native_records WHERE table_key='ratings' ORDER BY key").all(),next=h.load('lib/idol/billlie-zap-relations.ts');for(const p of next.billlieZapPairs)await h.insert('members',p.memberId,{[h.F.members.name]:p.memberName});await h.insert('works','recvxyH5pz722q',{[h.F.works.url]:'https://youtu.be/iqCx5RfI6Tw'});const preview=await next.billlieZapPreview('owner');assert.equal(preview.missing,7);await assert.rejects(next.applyBilllieZapRelations('owner',oldInput));const newInput={operationId:crypto.randomUUID(),token:preview.token};await assert.rejects(h.api.applyRelations('owner',newInput));const fresh=await next.applyBilllieZapRelations('owner',newInput);assert.equal(fresh.pairs.length,7);assert.equal(generation(h),12);assert.equal(count(h,'idol_saves'),2);assert.equal(JSON.stringify(await h.api.applyRelations('owner',oldInput)),JSON.stringify(old));for(const row of oldRows)assert.deepEqual(h.sql.prepare('SELECT * FROM idol_native_records WHERE key=?').get(row.key),row);const audits=h.sql.prepare('SELECT patch_json FROM idol_saves ORDER BY created_at').all().map(r=>JSON.parse(r.patch_json));assert.equal(audits[0].reviewedEvidenceSha256,'591e14ff5a2fa21de0f47e201885021802b0a65c2fb2c949f5df60db6e98753b');assert.equal(audits[1].reviewedEvidenceSha256,BILL_DIGEST);});
test('Billlie fixed route owner/origin/body guards and existing pair fail closed',async()=>{
 const h=await harness(true),p=h.api.relationPairs[0];
 await h.insert('ratings','recExisting',{[h.F.ratings.members]:[p.memberId],[h.F.ratings.works]:[p.workId]});
 await assert.rejects(h.api.applyRelations('owner',await h.input()));
 const route=fs.readFileSync('app/api/manage/relations/billlie-zap/route.ts','utf8');
 const page=fs.readFileSync('app/manage/relations/billlie-zap/page.tsx','utf8');
 const shared=fs.readFileSync('app/manage/relations/relation-batch.tsx','utf8');
 assert.equal((route.match(/requireUser\(\)/g)||[]).length,2);
 assert.match(route,/sameOrigin\(request\)/);
 assert.match(route,/size>1024/);
 assert.match(page,/<RelationBatch[^>]+count=\{7\}/);
 assert.match(shared,/!pending&&preview\?\.missing!==count/);
 assert.equal(count(h,'idol_saves'),0);
});

// Give one synthetic member and their work the same group, so the real
// personal-score service can write to this very same in-memory database.
async function personalWriter(h,p){
 const groupIds=['recFixtureGroup'];
 const {nativeRevision}=h.load('lib/idol/native-save.ts');
 for(const [table,id] of [['works',p.workId],['members',p.memberId]]){
  const key='snap:'+table+':'+id;
  const raw=JSON.parse(h.sql.prepare('SELECT fields_json FROM idol_native_records WHERE key=?').get(key).fields_json);
  raw[h.F[table].groups]=groupIds;
  const revision=await nativeRevision('snap',table,id,1,raw);
  h.sql.prepare('UPDATE idol_native_records SET fields_json=?,revision=? WHERE key=?').run(JSON.stringify(raw),revision,key);
 }
 const {personalMvRatingsForOwner,savePersonalMvRating}=h.load('lib/idol/personal-mv-ratings.ts');
 const control=await h.load('lib/idol/native-storage.ts').ownControl('owner');
 const catalog={works:[{id:p.workId,url:'https://youtu.be/'+p.videoId,groupIds}],members:[{id:p.memberId,groupIds}]};
 const {scope}=await personalMvRatingsForOwner('owner',control,catalog,p.workId);
 return (score,stylingScore,revision=0)=>savePersonalMvRating('owner',{
  scope,workId:p.workId,videoId:p.videoId,memberId:p.memberId,operationId:crypto.randomUUID(),score,stylingScore,revision,
 });
}
function historicalPersonal(h,p,{owner='owner',snapshot='snap',work=p.workId,video=p.videoId,member=p.memberId}={}){
 h.sql.prepare('INSERT INTO idol_personal_mv_ratings VALUES(?,?,?,?,?,?,0,NULL,1)')
  .run(crypto.randomUUID(),owner,snapshot,work,video,member);
}
function assertNoRelations(h){
 assert.equal(h.sql.prepare("SELECT count(*) n FROM idol_native_records WHERE table_key='ratings'").get().n,0);
 assert.equal(h.sql.prepare("SELECT count(*) n FROM idol_saves WHERE table_key='ratings'").get().n,0);
 assert.equal(generation(h),10);
}
const conflict=e=>e.code==='EDIT_CONFLICT'&&e.status===409;
for(const billlie of [false,true]){
 const label=billlie?'ZAP':'Touch and SWICY';
 async function fixture(t){
  const h=await harness(billlie);
  t.after(()=>h.sql.close());
  return h;
 }
 for(const kind of ['zero','styling','cleared']){
  test(label+' protects a '+kind+' personal score at preview and on a stale submission',async t=>{
   const h=await fixture(t),p=h.api.relationPairs.at(-1),save=await personalWriter(h,p);
   const old=await h.input();
   const saved=kind==='styling'?await save(null,8.4):await save(0,null);
   assert.equal(saved.verified,true);
   if(kind==='cleared')assert.equal((await save(null,null,1)).revision,2);
   const before=h.sql.prepare('SELECT * FROM idol_personal_mv_ratings').get();
   const named=e=>conflict(e)&&e.message.includes(p.memberName)&&e.message.includes(p.song)&&e.message.includes('单独核对');
   await assert.rejects(h.api.relationPreview('owner'),named);
   await assert.rejects(h.api.applyRelations('owner',old),named);
   assertNoRelations(h);
   assert.deepEqual(h.sql.prepare('SELECT * FROM idol_personal_mv_ratings').get(),before);
   assert.equal(count(h,'idol_saves'),kind==='cleared'?2:1);
  });
 }
 test(label+' detects each matching missing person only once across videos',async t=>{
  const h=await fixture(t),a=h.api.relationPairs[0],b=h.api.relationPairs.at(-1);
  historicalPersonal(h,a,{video:'AAAAAAAAAAA'});
  historicalPersonal(h,a,{video:'BBBBBBBBBBB'});
  historicalPersonal(h,b);
  await assert.rejects(h.api.relationPreview('owner'),e=>conflict(e)&&[a,b].every(p=>
    e.message.split(p.memberName).length===2&&e.message.includes(p.song)));
  assertNoRelations(h);
 });
 test(label+' rejects a personal score committed between the relation check and transaction',async t=>{
  const h=await fixture(t),save=await personalWriter(h,h.api.relationPairs[0]);
  const input=await h.input();
  h.hook=async()=>assert.equal((await save(0,8.4)).verified,true);
  await assert.rejects(h.api.applyRelations('owner',input),conflict);
  assertNoRelations(h);
  assert.equal(count(h,'idol_saves'),1);
  assert.equal(h.sql.prepare('SELECT score FROM idol_personal_mv_ratings').get().score,0);
 });
 test(label+' keeps the reciprocal check when the native relation commits first',async t=>{
  const h=await fixture(t),save=await personalWriter(h,h.api.relationPairs[0]);
  const input=await h.input();
  h.hook=async()=>assert.equal((await h.api.applyRelations('owner',input)).verified,true);
  await assert.rejects(save(0,8.4),conflict);
  assert.equal(count(h,'idol_personal_mv_ratings'),0);
  assert.equal(count(h,'idol_saves'),1);
  assert.equal((await h.api.relationPreview('owner')).missing,0);
 });
 test(label+' allows unrelated scores and preserves old native reads and replay',async t=>{
  const h=await fixture(t),p=h.api.relationPairs[0];
  for(const change of [{owner:'other'},{snapshot:'other'},{work:'recOther'},{member:'recOther'}])historicalPersonal(h,p,change);
  const input=await h.input(),done=await h.api.applyRelations('owner',input);
  historicalPersonal(h,p);
  assert.equal((await h.api.relationPreview('owner')).missing,0);
  assert.equal(JSON.stringify(await h.api.applyRelations('owner',input)),JSON.stringify(done));
  assert.equal(count(h,'idol_saves'),1);
  assert.equal(count(h,'idol_personal_mv_ratings'),5);
  assert.equal(generation(h),11);
 });
 test(label+' leaves already linked people out of the missing-target check',async t=>{
  const h=await fixture(t),p=h.api.relationPairs[0];
  await h.insert('ratings','recExisting',{[h.F.ratings.members]:[p.memberId],[h.F.ratings.works]:[p.workId]});
  historicalPersonal(h,p);
  const preview=await h.api.relationPreview('owner');
  assert.equal(preview.missing,h.api.relationPairs.length-1);
  assert.equal(preview.pairs[0].recordId,'recExisting');
  await assert.rejects(h.api.applyRelations('owner',await h.input()),e=>e.code==='RELATION_ALREADY_PRESENT');
  assert.equal(count(h,'idol_saves'),0);
 });
}
