const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const ts=require('typescript');const vm=require('node:vm');const {DatabaseSync}=require('node:sqlite');
const root=path.resolve(__dirname,'..');const mods=new Map();const stubs=new Map();
function load(file){file=path.resolve(root,file);if(mods.has(file))return mods.get(file);const exports={};mods.set(file,exports);const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;const requireLocal=(name)=>{const imageModule=require('./helpers/image-dependency-loader.cjs').imageDependency(name);if(imageModule!==undefined)return imageModule;const timelineModule=require('./helpers/timeline-dependency-loader.cjs').timelineDependency(name);if(timelineModule!==undefined)return timelineModule;if(stubs.has(name))return stubs.get(name);if(name.startsWith('.')||name.startsWith('@/')){let f=name.startsWith('@/')?path.join(root,name.slice(2)):path.resolve(path.dirname(file),name);if(f.endsWith('.json'))return JSON.parse(fs.readFileSync(f));if(!path.extname(f))f+='.ts';return load(f);}return require(name);};vm.runInNewContext(`(function(require,exports,module){${code}\n})`,{console,crypto:globalThis.crypto,fetch,Response,Request,URL,TextEncoder,Uint8Array,AbortSignal,Date,Map,Set,setTimeout})(requireLocal,exports,{exports});return exports;}
class AppError extends Error{constructor(code,msg,status=502){super(msg);this.code=code;this.status=status;}}
const TABLES={groups:'tbl5uwKCLEq7buNy',members:'tbl7AstbUbwIsGN5',works:'tbl4094oMWoPJQl7',ratings:'tbl4ngn1PQGWabVK'};
let remote;let sent=0;let mode='ok';let readCount=0;
const feishu={TABLES,AppError,configured:()=>false,isTable:v=>Object.hasOwn(TABLES,v),listFields:async()=>liveFields,getRecord:async()=>{readCount++;if(mode==='late-conflict'&&readCount===2)remote.fields['点评']='new external note';return structuredClone(remote)},updateRecord:async(t,id,p)=>{sent++;if(mode==='uncertain')throw Error('network');Object.assign(remote.fields,p);return {record:remote}},listAll:async()=>[]};
stubs.set('./feishu',feishu);stubs.set('@/lib/idol/feishu',feishu);
const {F}=load('lib/idol/fields.ts');const liveFields=[{field_id:F.works.score,field_name:'MV分数',type:2},{field_id:F.works.stageScore,field_name:'舞台分数',type:2},{field_id:F.works.note,field_name:'点评',type:1},{field_id:F.works.watched,field_name:'观看状态',type:3,property:{options:[{name:'已观看'},{name:'未观看'}]}}];
const {asNumber,asIds,asUrl,videoId}=load('lib/idol/values.ts');const {projectCatalog}=load('lib/idol/catalog.ts');const {inQueue}=load('lib/idol/queues.ts');const snapshot=JSON.parse(fs.readFileSync(path.join(root,'data/snapshot.json')));const cat=projectCatalog(snapshot.tables,'snapshot',snapshot.capturedAt);
const {validatePatch}=load('lib/idol/live.ts');const {hash}=load('lib/idol/hash.ts');
function d1(){const sql=new DatabaseSync(':memory:');for(const f of fs.readdirSync(path.join(root,'drizzle')).filter(f=>f.endsWith('.sql')))sql.exec(fs.readFileSync(path.join(root,'drizzle',f),'utf8'));const prep=q=>{let args=[];return {bind(...a){args=a;return this},async first(){return sql.prepare(q).get(...args)??null},async run(){return sql.prepare(q).run(...args)}}};return {prepare:prep,async batch(stmts){sql.exec('BEGIN');try{const r=[];for(const s of stmts)r.push(await s.run());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};}
const env={DB:d1()};stubs.set('cloudflare:workers',{env});const {saveRecord}=load('lib/idol/save.ts');
function reset(){env.DB=d1();remote={record_id:'recTEST123',fields:{'MV分数':8,'舞台分数':null,'点评':'original private note','观看状态':'未观看'}};sent=0;readCount=0;mode='ok';}
async function input(values={score:9}){return {table:'works',recordId:'recTEST123',revision:await hash(remote.fields),operationId:crypto.randomUUID(),values};}
test('snapshot counts and scores are exact',()=>{assert.deepEqual(JSON.parse(JSON.stringify(cat.counts)),{groups:51,members:338,works:614,ratings:2828,ratedWorks:83,scoreSum:692.5});});
test('all current queues match verified source',()=>{for(const [k,n] of [['high',33],['surprise',4],['tonight',522],['rewatch',35]])assert.equal(cat.works.filter(w=>inQueue(w,k,cat.groups)).length,n,k)});
test('source gaps are preserved except the exact reviewed display repair; no private relationships are invented',()=>{
 const {asText}=load('lib/idol/values.ts'),rawWorks=snapshot.tables.works.records;
 const rawMissingUrl=rawWorks.filter(r=>!asUrl(r.fields[F.works.url])).map(r=>r.recordId).sort();
 const repaired=cat.works.filter(w=>rawMissingUrl.includes(w.id)&&w.url);
 assert.deepEqual(Array.from(repaired,w=>w.id),['rec28ldfRTrEng']);
 assert.equal(repaired[0].song,'HURRICANE');assert.equal(repaired[0].url,'https://www.youtube.com/watch?v=00tUzCOPI6g');
 assert.deepEqual(Array.from(repaired[0].groupIds),['rec28ldfRTiD0h']);assert.equal(repaired[0].version,'Music Video');
 assert.deepEqual(Array.from(cat.works.filter(w=>!w.url),w=>w.id).sort(),rawMissingUrl.filter(id=>id!==repaired[0].id));
 const rawMissingVersion=rawWorks.filter(r=>!asText(r.fields[F.works.version])).map(r=>r.recordId).sort();
 assert.deepEqual(Array.from(cat.works.filter(w=>!w.version),w=>w.id).sort(),rawMissingVersion.filter(id=>id!==repaired[0].id));
 for(const work of cat.works){
  const ids=snapshot.tables.ratings.records.filter(r=>asIds(r.fields[F.ratings.works]).includes(work.id)).map(r=>r.recordId);
  assert.deepEqual(Array.from(work.ratingIds),ids,work.id);
 }
 assert.ok(cat.works.some(w=>!w.ratingIds.length),'unlinked works remain unlinked');
 for(const member of cat.members){const raw=snapshot.tables.members.records.find(r=>r.recordId===member.id);assert.equal(!!member.photo,Array.isArray(raw.fields[F.members.photo])&&raw.fields[F.members.photo].length>0,member.id);}
 assert.deepEqual(snapshot,JSON.parse(fs.readFileSync(path.join(root,'data/snapshot.json'))),'projection must not rewrite raw source gaps');
 const {applyReviewedWorkMetadata}=load('lib/idol/reviewed-work-metadata.ts');
 for(const patch of [{id:'recUnreviewed'},{groupIds:['recOther']},{song:'Another song'}]){
  const work={...repaired[0],url:'',version:'',...patch};assert.equal(applyReviewedWorkMetadata(work).url,'');
 }
});
test('work rating links retain row order, repeated record IDs and separate arrays for repeated works', () => {
 const work = recordId => ({recordId, fields: {}});
 const rating = (recordId, workIds) => ({recordId, fields: {[F.ratings.works]: workIds}});
 const tables = {
  groups: {records: []},
  members: {records: []},
  works: {records: ['recA', 'recA', 'recB', 'recC'].map(work)},
  ratings: {records: [
   rating('recLater', ['recA', 'recA', 'recB']),
   rating('recEarlier', ['recB', 'recA']),
   rating('recLater', ['recA']),
   rating('recOrphan', ['recMissing']),
   rating('recEmpty', []),
  ]},
 };
 const projected = projectCatalog(tables, 'live', 'test-capture');
 const links = Array.from(projected.works, entry => Array.from(entry.ratingIds));
 const expectedA = ['recLater', 'recEarlier', 'recLater'];
 assert.deepEqual(links, [expectedA, expectedA, ['recLater', 'recEarlier'], []]);
 assert.notStrictEqual(projected.works[0].ratingIds, projected.works[1].ratingIds);
 assert.deepEqual(Array.from(projected.ratings[0].workIds), ['recA', 'recA', 'recB']);
});
test('empty numbers remain null, zero is zero',()=>{assert.equal(asNumber(null),null);assert.equal(asNumber(''),null);assert.equal(asNumber('0'),0);assert.equal(asNumber('bad'),null);});
test('snapshot and API relations preserve ids',()=>{assert.equal(asIds([{recordId:'recABC',text:'Label'}])[0],'recABC');assert.equal(asIds({link_record_ids:['recABC']})[0],'recABC');});
test('URLs and exact video IDs are bounded',()=>{assert.equal(asUrl([{url:'https://www.youtube.com/watch?v=5sT20edl02I',text:'label'}]),'https://www.youtube.com/watch?v=5sT20edl02I');assert.equal(videoId('https://evil.test/watch?v=5sT20edl02I'),null);assert.equal(videoId('https://www.youtube.com/watch?v=5sT20edl02I'),'5sT20edl02I');assert.equal(asUrl('javascript:alert(1)'),'');});
test('field policy rejects extra fields and malformed scores',()=>{assert.throws(()=>validatePatch('works',{name:'overwrite'},liveFields));assert.throws(()=>validatePatch('works',{score:11},liveFields));assert.throws(()=>validatePatch('works',{watched:'new choice'},liveFields));assert.throws(()=>validatePatch('works',{score:9},liveFields.map(f=>({...f,type:1}))));});
test('verified save preserves unrelated notes and null scores',async()=>{reset();const r=await saveRecord('owner',await input());assert.equal(r.verified,true);assert.equal(sent,1);assert.equal(remote.fields['点评'],'original private note');assert.equal(remote.fields['舞台分数'],null);});
test('same operation retries return readback, no duplicate write',async()=>{reset();const i=await input();const one=await saveRecord('owner',i);const two=await saveRecord('owner',i);assert.equal(sent,1);assert.equal(two.operationId,one.operationId);});
test('same id with different payload is rejected',async()=>{reset();const i=await input();await saveRecord('owner',i);await assert.rejects(()=>saveRecord('owner',{...i,values:{score:10}}),e=>e.code==='IDEMPOTENCY_CONFLICT');assert.equal(sent,1);});
test('preimage conflict never overwrites fresh native edits',async()=>{reset();const i=await input();remote.fields['点评']='updated outside';await assert.rejects(()=>saveRecord('owner',i),e=>e.code==='EDIT_CONFLICT');assert.equal(sent,0);});
test('second preimage check catches change after lock',async()=>{reset();mode='late-conflict';const i=await input();await assert.rejects(()=>saveRecord('owner',i),e=>e.code==='EDIT_CONFLICT');assert.equal(sent,0);});
test('unknown mutation response is never sent again',async()=>{reset();mode='uncertain';const i=await input();await assert.rejects(()=>saveRecord('owner',i),e=>e.code==='SAVE_UNCERTAIN');await assert.rejects(()=>saveRecord('owner',i),e=>e.code==='SAVE_UNRESOLVED');await assert.rejects(()=>saveRecord('owner',{...i,operationId:crypto.randomUUID()}),e=>e.code==='SAVE_BUSY');assert.equal(sent,1);});
test('no browser/public snapshot or secret files',()=>{
 for(const file of fs.readdirSync(path.join(root,'public')))assert.doesNotMatch(file,/json|secret|snapshot|backup/i);
 const ui=require('./helpers/catalog-view-source.cjs')();assert.doesNotMatch(ui,/FEISHU_APP_SECRET|tenant_access_token/);
 const ast=ts.createSourceFile('page.tsx',ui,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const publicImports=ast.statements.filter(ts.isImportDeclaration).map(n=>n.moduleSpecifier.text).filter(n=>n.startsWith('@/data/')).sort();
 const reviewedPublicData=['@/data/artist-timeline-registry.json','@/data/artist-visuals.json','@/data/music-member-artwork.json'];
 assert.deepEqual(publicImports,reviewedPublicData,'new direct browser data imports require an explicit public-data review');
 for(const source of publicImports){
  const facts=fs.readFileSync(path.join(root,source.slice(2)),'utf8');
  assert.doesNotMatch(facts,/file_token|FEISHU_APP_SECRET|tenant_access_token|\"(?:stageScore|stylingScore|recordId|journal)\"/);
 }
 const bundle=require('esbuild').buildSync({absWorkingDir:root,entryPoints:['app/page.tsx'],bundle:true,write:false,outdir:'unused-test-output',platform:'browser',format:'esm',packages:'external',loader:{'.css':'empty'},metafile:true,logLevel:'silent'});
 const inputs=Object.keys(bundle.metafile.inputs);assert.ok(inputs.includes('app/page.tsx'));
 assert.ok(inputs.includes('data/music-member-artwork.json'));assert.ok(inputs.includes('data/artist-timeline-registry.json'));
 for(const input of inputs){
  assert.doesNotMatch(input,/(?:^|\/)(?:snapshot(?:-fallback)?|feishu|native-storage|save)\.(?:ts|tsx|json|mjs|cjs)$|(?:^|\/)\.env(?:\.|$)/i,'server-only dependency in browser: '+input);
  if(input.endsWith('.json'))assert.doesNotMatch(fs.readFileSync(path.join(root,input),'utf8'),/file_token|FEISHU_APP_SECRET|tenant_access_token|\"(?:stageScore|stylingScore|journal)\"/,'private data in browser JSON: '+input);
 }
 const inspect=dir=>{for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())inspect(file);else{
  assert.doesNotMatch(entry.name,/^(?:snapshot|backup|secrets?)(?:[._-]|$)|^\.env(?:\.|$)|\.(?:sqlite|sqlite3|db|bak)$/i,file);
  if(/\.(?:json|html?|txt|csv|js|mjs)$/i.test(entry.name))assert.doesNotMatch(fs.readFileSync(file,'utf8'),/FEISHU_APP_SECRET|tenant_access_token|\"file_token\"/,file);
 }}};inspect(path.join(root,'public'));
});
const {stageForWork,stageScoreIsBound}=load('lib/idol/stage.ts');
const stageId='rec28ldfRTrArg';
test('verified stage source is exact and fixed, unknown works stay empty',()=>{const stage=stageForWork(stageId);assert.equal(stage.videoId,'B17yoLxkbPA');assert.equal(stage.likes.value,911156);assert.equal(stage.candidateCount,4);assert.equal(stageScoreIsBound(stage),true);assert.equal(stageForWork('recUNKNOWN'),null);assert.equal(stageScoreIsBound({...stage,scoreBinding:{...stage.scoreBinding,videoId:'wrong'}}),false);assert.equal(cat.works.filter(w=>w.stage).length,Object.keys(JSON.parse(fs.readFileSync(path.join(root,'data/stage-videos.json')))).length);});
test('stage score saves only bound video and preserves MV score and notes',async()=>{reset();remote.record_id=stageId;const i={...await input({stageScore:8}),recordId:stageId,stageVideoId:'B17yoLxkbPA'};const r=await saveRecord('owner',i);assert.equal(r.verified,true);assert.equal(sent,1);assert.equal(remote.fields['舞台分数'],8);assert.equal(remote.fields['MV分数'],8);assert.equal(remote.fields['点评'],'original private note');await saveRecord('owner',i);assert.equal(sent,1);});
test('stage score without exact binding cannot dispatch a write',async()=>{for(const stageVideoId of [undefined,'kmwrN2HDgJs']){reset();remote.record_id=stageId;const i={...await input({stageScore:8}),recordId:stageId,stageVideoId};await assert.rejects(()=>saveRecord('owner',i),e=>e.code==='STAGE_SOURCE_CHANGED');assert.equal(sent,0);}reset();const unknown={...await input({stageScore:8}),stageVideoId:'B17yoLxkbPA'};await assert.rejects(()=>saveRecord('owner',unknown),e=>e.code==='STAGE_SOURCE_CHANGED');assert.equal(sent,0);});
test('UI keeps member editor mounted and does not give stage its own member scores',async()=>{
 const h=require('./helpers/core-ui-harness.cjs')(load('lib/idol/stage-source.ts'));await h.settle();
 const identities=()=>Array.from(h.walk(h.tree()).filter(x=>x.node.type===h.Editor),x=>[x.path,x.node.key,x.node.props.table,x.node.props.id]);
 const before=identities();assert.equal(before.filter(x=>x[2]==='works').length,1);assert.equal(before.filter(x=>x[2]==='ratings').length,1);
 // The React key also scopes the editor to its notebook. Check the actual
 // data binding here and keep comparing the full key across both tab changes.
 const workEditor=before.find(x=>x[2]==='works');
 assert.equal(workEditor[3],h.wp.work.id);
 assert.equal(workEditor[1].split(':')[0],h.wp.work.id);
 h.click(h.find(h.memberEditor(),n=>n.type==='button'));await h.settle();
 h.find(h.memberEditor(),n=>n.props['aria-label']==='表现分').props.onChange({target:{value:'9.5'}});
 h.find(h.editor(),n=>n.props['aria-label']==='MV 分数').props.onChange({target:{value:'9'}});await h.settle();
 h.click(h.find(h.tree(),n=>n.props.id==='stage-tab'));await h.settle();
 assert.deepEqual(identities(),before);assert.equal(h.find(h.tree(),n=>n.props.className==='section cast-section').props.hidden,true);
 assert.equal(h.find(h.memberEditor(),n=>n.props['aria-label']==='表现分').props.value,9.5);assert.equal(h.memberEditor().props['data-dirty'],'true');
 assert.deepEqual(Array.from(h.all(h.editor(),n=>n.type==='input'),n=>n.props['aria-label']),['作品整体舞台分']);
 assert.match(h.txt(h.editor()),/另一个视频页有未保存评分/);assert.ok(h.listeners.get('beforeunload')?.size);
 assert.equal(h.requests.filter(r=>r.url==='/api/save').length,0);
 assert.equal(h.requests.filter(r=>r.url.startsWith('/api/records?')&&r.url.includes('table=works')).length,1);
 h.find(h.editor(),n=>n.props['aria-label']==='作品整体舞台分').props.onChange({target:{value:'8.5'}});await h.settle();
 h.click(h.find(h.tree(),n=>n.props.id==='mv-tab'));await h.settle();assert.deepEqual(identities(),before);
 assert.equal(h.find(h.editor(),n=>n.props['aria-label']==='MV 分数').props.value,9);
 await h.click(h.footer());await h.settle();
 const posts=h.requests.filter(r=>r.url==='/api/save');assert.equal(posts.length,1);const payload=JSON.parse(posts[0].body);
 assert.deepEqual(payload.values,{score:9,stageScore:8.5});assert.equal(payload.table,'works');assert.equal(payload.recordId,h.wp.work.id);
 assert.equal(payload.mvVideoId,videoId(h.wp.work.url));
 assert.equal(payload.stageVideoId,h.wp.work.stage.videoId);assert.equal(payload.stageSourceKey,load('lib/idol/stage-source.ts').stageSourceKey(h.wp.work.stage));
 assert.equal(h.records.ratings.score,7);assert.equal(h.memberEditor().props['data-dirty'],'true');
});
const {stageResearchForWork}=load('lib/idol/stage.ts');const {stageMatches,stageStatusLabel}=load('lib/idol/stage-display.ts');
test('every current work has a truthful research state and new works fall back to pending',()=>{assert.equal(cat.works.every(w=>w.stageResearch&&w.stageResearch.reason),true);assert.equal(stageResearchForWork('recNEWUNSEARCHED').status,'pending');assert.equal(stageResearchForWork('recNEWUNSEARCHED').checkedAt,null);assert.equal(stageResearchForWork('rec28ldfRTrHT6').status,'missing_song_identity');assert.equal(stageForWork('rec28ldfRTrHT6'),null);});
test('stage filters partition current work scope without touching ratings',()=>{const before=JSON.stringify(cat.works.map(w=>[w.id,w.score,w.stageScore,w.note]));const ready=cat.works.filter(w=>stageMatches(w,'ready')),pending=cat.works.filter(w=>stageMatches(w,'pending')),alternatives=cat.works.filter(w=>stageMatches(w,'alternative'));assert.equal(ready.length+pending.length+alternatives.length,cat.works.length);assert.equal(new Set([...ready,...pending,...alternatives].map(w=>w.id)).size,cat.works.length);assert.ok(ready.some(w=>w.id===stageId));assert.equal(before,JSON.stringify(cat.works.map(w=>[w.id,w.score,w.stageScore,w.note])));assert.equal(stageStatusLabel(cat.works.find(w=>w.id===stageId)),'有舞台');const no={...cat.works[0],stage:null,stageSupplement:null,stageResearch:{status:'blocked',reason:'访问受限，需稍后核查',checkedAt:null}};assert.equal(stageStatusLabel(no),'暂无舞台');});
test('legacy nonempty unbound score cannot acquire a new video binding through UI',()=>{const src=require('./helpers/catalog-view-source.cjs')();assert.ok(src.includes('对应视频还未确认'));assert.equal(stageScoreIsBound({...stageForWork(stageId),scoreBinding:null}),false);});
test('stage drafts retain the source ID from their first edit across metadata refresh',async()=>{
 const source=load('lib/idol/stage-source.ts'),h=require('./helpers/core-ui-harness.cjs')(source);await h.settle();
 h.click(h.find(h.tree(),n=>n.props.id==='stage-tab'));await h.settle();
 const input=()=>h.find(h.editor(),n=>n.props['aria-label']==='作品整体舞台分');
 input().props.onChange({target:{value:'8'}});await h.settle();assert.equal(h.footer().props.disabled,false);
 const original=h.wp.work.stage,newVideo='NEWstage_01';
 h.wp.work={...h.wp.work,stage:{...original,videoId:newVideo,url:'https://www.youtube.com/watch?v='+newVideo,scoreBinding:{...original.scoreBinding,videoId:newVideo}}};
 await h.settle();assert.equal(input().props.value,8);assert.equal(h.footer().props.disabled,true);assert.match(h.txt(h.editor()),/舞台来源已变化。还原舞台分后，可保存其他修改。/);
 assert.equal(h.click(h.footer()),false);assert.equal(h.requests.filter(r=>r.url==='/api/save').length,0);
 input().props.onChange({target:{value:'9'}});await h.settle();assert.equal(h.footer().props.disabled,true,'editing an already dirty score cannot rebind it');
 input().props.onChange({target:{value:''}});await h.settle();input().props.onChange({target:{value:'9'}});await h.settle();assert.equal(h.footer().props.disabled,false);
 h.wp.work={...h.wp.work,stage:{...h.wp.work.stage,clip:{startSeconds:100,endSeconds:200,sourceDurationSeconds:1000,evidence:{note:'synthetic clip',urls:['https://www.youtube.com/watch?v='+newVideo]}},likesScope:'whole_video',scoreBinding:{...h.wp.work.stage.scoreBinding,sourceKey:newVideo+'@100-200'}}};
 await h.settle();assert.equal(input().props.value,9);assert.equal(h.footer().props.disabled,true,'same video with new clip bounds is a new scoring source');
 assert.equal(h.click(h.footer()),false);assert.equal(h.requests.filter(r=>r.url==='/api/save').length,0);
 input().props.onChange({target:{value:''}});await h.settle();input().props.onChange({target:{value:'8.5'}});await h.settle();assert.equal(h.footer().props.disabled,false);
 await h.click(h.footer());await h.settle();const posts=h.requests.filter(r=>r.url==='/api/save');assert.equal(posts.length,1);const payload=JSON.parse(posts[0].body);
 assert.equal(payload.stageVideoId,newVideo);assert.equal(payload.stageSourceKey,source.stageSourceKey(h.wp.work.stage));assert.equal(payload.stageSourceKey,newVideo+'@100-200');assert.deepEqual(payload.values,{stageScore:8.5});
 h.wp.data={...h.wp.data,works:[h.wp.work]};h.setCanEdit(false);await h.settle();assert.equal(h.find(h.editor(),n=>n.type==='input'),undefined,'non-owner cannot acquire an editor');
 assert.equal(h.requests.filter(r=>r.url==='/api/save').length,1);
});
test('retired GOLD video draft is rejected after unscored source upgrade, without any PUT',async()=>{reset();const id='recvxyOz5Xm7MH';const gold=stageForWork(id);assert.equal(gold.videoId,'H5ySkWolCGE');assert.equal(gold.previousSources.at(-1).videoId,'ew5ObLvl8mA');remote.record_id=id;const i={...await input({stageScore:8}),recordId:id,stageVideoId:'ew5ObLvl8mA'};await assert.rejects(()=>saveRecord('owner',i),e=>e.code==='STAGE_SOURCE_CHANGED');assert.equal(sent,0);assert.equal(remote.fields['舞台分数'],null);});
const {groupPlaceholderFor,isEmptyPlaceholderValue}=load('lib/idol/placeholders.ts');
const {validStageAlternative,validStageSearchReview,stageSupplementForWork,safePublicStageUrl}=load('lib/idol/supplements.ts');
test('only nine explicit original placeholders leave the named-work denominator; raw records are retained',()=>{const placeholders=cat.works.filter(w=>w.placeholder);assert.equal(placeholders.length,9);assert.equal(cat.works.filter(w=>!w.placeholder).length,605);assert.equal(cat.works.length,614);assert.equal(cat.works.filter(w=>!w.placeholder&&!w.stage).length,605-cat.works.filter(w=>!w.placeholder&&w.stage).length);assert.equal(cat.works.filter(w=>w.placeholder).every(w=>w.ratingIds.length===0&&w.stage===null),true);});
test('placeholder display classification restores visibility on any new identity, relation, or user value including zero',()=>{const base=snapshot.tables.works.records.find(r=>r.recordId==='rec28ldfRTrHmu');assert.ok(groupPlaceholderFor(base,[]));for(const key of [F.works.song,F.works.url,F.works.officialTitle,F.works.note,F.works.watched,F.works.version,F.works.source]){const row=structuredClone(base);row.fields[key]='new value';assert.equal(groupPlaceholderFor(row,[]),null,key);}for(const key of [F.works.score,F.works.stageScore]){const row=structuredClone(base);row.fields[key]=0;assert.equal(groupPlaceholderFor(row,[]),null,key);}assert.equal(groupPlaceholderFor({...base,recordId:'recUNKNOWNEMPTY'},[]),null);assert.equal(groupPlaceholderFor(base,['recNEWLINK']),null);assert.equal(isEmptyPlaceholderValue(0),false);assert.equal(isEmptyPlaceholderValue(false),false);});
function alternative(){const e={note:'Test-only public source evidence',urls:['https://www.youtube.com/watch?v=B17yoLxkbPA']};return {id:'test-only',sourceId:'B17yoLxkbPA',sourceClass:'official',performerScope:'full_group',completeness:'full',platform:'youtube',url:e.urls[0],title:'Test official full performance',channel:'Test channel',performanceType:'concert_stage',kind:'完整舞台',checkedAt:'2026-10-11T11:14:44Z',scorePolicy:'view_only',sourceEvidence:e,sameSongEvidence:e,version:{match:'different',differences:['测试：不同语言'],evidence:e}};}
test('read-only alternative schema cannot imply score binding or accept MV and practice substitutes',()=>{const a=alternative();assert.equal(validStageAlternative(a),true);for(const patch of [{scorePolicy:'score'},{scoreBinding:{videoId:a.sourceId}},{title:'Official Music Video'},{title:'Dance Practice'},{title:'Relay Dance'},{sameSongEvidence:{note:'',urls:[]}},{url:'javascript:alert(1)'},{sourceId:'wrong'}])assert.equal(validStageAlternative({...a,...patch}),false,JSON.stringify(patch));assert.equal(stageSupplementForWork('recUNKNOWNEMPTY'),null);assert.equal(safePublicStageUrl('https://127.0.0.1/video'),false);assert.equal(safePublicStageUrl('https://[::1]/video'),false);assert.equal(safePublicStageUrl('https://user:pass@example.com/video'),false);});
test('nonofficial alternatives need original full-group event evidence; excerpts are clearly separate',()=>{const a={...alternative(),sourceClass:'audience_original'};assert.equal(validStageAlternative(a),false);const complete={...a,originalPerformerScope:'full_group',performerNames:['Test original group'],originalPerformerNames:['Test original group'],performerEvidence:a.sourceEvidence,eventDate:'2026-10-01',eventEvidence:a.sourceEvidence};assert.equal(validStageAlternative(complete),true);assert.equal(validStageAlternative({...complete,platform:'official_site',url:'https://fan.example.com/stage'}),false);assert.equal(validStageAlternative({...complete,performerScope:'solo'}),false);assert.equal(validStageAlternative({...complete,performerScope:'subunit',originalPerformerScope:'subunit',performerNames:['Member A','Member B'],originalPerformerNames:['Member A','Member B']}),true);assert.equal(validStageAlternative({...complete,performerScope:'solo',originalPerformerScope:'solo',performerNames:['Member A'],originalPerformerNames:['Member A']}),true);assert.equal(validStageAlternative({...complete,completeness:'excerpt',durationSeconds:85}),false);assert.equal(validStageAlternative({...alternative(),completeness:'excerpt'}),false);assert.equal(validStageAlternative({...alternative(),completeness:'excerpt',durationSeconds:85}),true);});
test('documented absence requires bounded scope and cannot be inferred from access failure',()=>{const review={checkedAt:'2026-10-11T12:00:00Z',accessLimited:false,outcome:'not_found_in_scope',summary:'Within the listed source only',scope:[{label:'Official source',url:'https://www.youtube.com/'}],excluded:[],limitations:['Not an exhaustive search of the internet']};assert.equal(validStageSearchReview(review),true);assert.equal(validStageSearchReview({...review,accessLimited:true}),false);assert.equal(validStageSearchReview({...review,scope:[]}),false);assert.equal(validStageSearchReview({...review,outcome:'verification_limited',accessLimited:true}),true);});
test('supplement cards use the YouTube viewer or safe external links without a score binding or editor',()=>{const ui=require('./helpers/catalog-view-source.cjs')();const component=ui.slice(ui.indexOf('function StageSupplements('),ui.indexOf('function PageTitle('));assert.ok(component.includes("a.platform==='youtube'"));assert.ok(component.includes('<AlternativeViewing '));assert.ok(component.includes('target="_blank"'));assert.ok(component.includes('noopener noreferrer'));assert.ok(component.includes('不用于本条舞台评分'));assert.ok(!component.includes('<Editor'));assert.ok(!component.includes('stageVideoId='));assert.ok(!component.includes('onSaved='));});
test('reactivated known placeholders invalidate obsolete missing-song conclusions',()=>{const tables=structuredClone(snapshot.tables);const row=tables.works.records.find(r=>r.recordId==='rec28ldfRTrHmu');row.fields[F.works.song]='Voyage';const updated=projectCatalog(tables,'snapshot',snapshot.capturedAt).works.find(w=>w.id===row.recordId);assert.equal(updated.placeholder,null);assert.equal(updated.stageResearch.status,'pending');assert.equal(updated.stageResearch.checkedAt,null);assert.ok(updated.stageResearch.reason.includes('资料已变化'));});
test('alternative labels always expose performer scope and never call audience links official',()=>{const ui=require('./helpers/catalog-view-source.cjs')();const component=ui.slice(ui.indexOf('function StageSupplements('),ui.indexOf('function PageTitle('));const helpers=fs.readFileSync(path.join(root,'lib/idol/product-copy.ts'),'utf8');assert.ok(component.includes('performerLabel(a.performerScope)'));assert.ok(component.includes('performanceLabel(a)'));assert.ok(helpers.includes('观众现场录像（非官方）'));assert.ok(component.includes('前往原媒体观看'));assert.ok(!component.includes('其他官方平台 · 同曲版本已核'));});

const {stageSourceKey,stageHasValidBinding,stageEmbedUrl,stageWatchUrl}=load('lib/idol/stage-source.ts');
function clipFixture(){const full=stageForWork(stageId);const clip={startSeconds:100,endSeconds:280,sourceDurationSeconds:1000,evidence:{note:'Unit-test chapter bounds, not a research source',urls:['https://www.youtube.com/watch?v=B17yoLxkbPA']}};return {...full,clip,likesScope:'whole_video',scoreBinding:{...full.scoreBinding,sourceKey:'B17yoLxkbPA@100-280'}};}
test('clip source key, embed bounds and watch timestamp are stable and legacy full-video binding remains valid',()=>{const c=clipFixture();assert.equal(stageSourceKey(c),'B17yoLxkbPA@100-280');assert.equal(stageHasValidBinding(c),true);assert.equal(stageHasValidBinding({...c,scoreBinding:{...c.scoreBinding,sourceKey:undefined}}),false);assert.equal(stageSourceKey({...c,clip:{...c.clip,endSeconds:100}}),null);assert.equal(stageSourceKey({...c,clip:{...c.clip,startSeconds:-1}}),null);assert.equal(stageSourceKey({...c,clip:{...c.clip,startSeconds:1.5}}),null);assert.equal(stageSourceKey({...c,clip:{...c.clip,sourceDurationSeconds:279}}),null);assert.equal(stageSourceKey({...c,clip:{...c.clip,sourceDurationSeconds:undefined}}),null);assert.equal(stageHasValidBinding(stageForWork(stageId)),true);const url=new URL(stageEmbedUrl(c));assert.equal(url.searchParams.get('start'),'100');assert.equal(url.searchParams.get('end'),'280');assert.equal(new URL(stageWatchUrl(c)).searchParams.get('t'),'100');});
test('same-video stale or missing clip scope cannot dispatch; successful mock saves journal the exact source key',async()=>{const actual=stageForWork(stageId);const prior=structuredClone(actual);try{Object.assign(actual,clipFixture());for(const sourceKey of [undefined,'B17yoLxkbPA','B17yoLxkbPA@100-281']){reset();remote.record_id=stageId;const i={...await input({stageScore:8}),recordId:stageId,stageVideoId:actual.videoId,...(sourceKey===undefined?{}:{stageSourceKey:sourceKey})};await assert.rejects(()=>saveRecord('owner',i),e=>e.code==='STAGE_SOURCE_CHANGED');assert.equal(sent,0);assert.equal(readCount,0);}reset();remote.record_id=stageId;const i={...await input({stageScore:8}),recordId:stageId,stageVideoId:actual.videoId,stageSourceKey:'B17yoLxkbPA@100-280'};const r=await saveRecord('owner',i);assert.equal(sent,1);assert.equal(r.stageSource.sourceKey,i.stageSourceKey);assert.equal(r.stageSource.startSeconds,100);const journal=await env.DB.prepare('SELECT before_json FROM idol_saves WHERE id = ?').bind(i.operationId).first();assert.equal(JSON.parse(journal.before_json).siteSourceBinding.sourceKey,i.stageSourceKey);await saveRecord('owner',i);assert.equal(sent,1);await assert.rejects(()=>saveRecord('owner',{...i,stageSourceKey:'B17yoLxkbPA@100-281'}),e=>e.code==='IDEMPOTENCY_CONFLICT');assert.equal(sent,1);}finally{for(const k of Object.keys(actual))delete actual[k];Object.assign(actual,prior);}});

test('runtime rejects explicitly view-only, nonofficial and excerpt metadata even with a matching score binding',()=>{const s=stageForWork(stageId);for(const patch of [{scorePolicy:'view_only'},{sourceClass:'audience_original'},{completeness:'excerpt'},{platform:'official_site'}])assert.equal(stageHasValidBinding({...s,...patch}),false);});

test('viewing options take precedence while research stays backstage and scores stay unchanged',()=>{const {stageStatusLabel,stageStatusDescription,stageMatches}=load('lib/idol/stage-display.ts');const w={stage:null,stageResearch:{status:'blocked',reason:'internal audit text'},stageSupplement:{alternatives:[],searchReview:{summary:'research details'}},stageScore:7,note:'synthetic protected note'};const before=JSON.stringify(w);assert.equal(stageStatusLabel(w),'暂无舞台');assert.doesNotMatch(stageStatusDescription(w),/research|audit/);const alt={...w,stageSupplement:{...w.stageSupplement,alternatives:[{}]}};assert.equal(stageStatusLabel(alt),'其他现场');assert.equal(stageMatches(alt,'alternative'),true);assert.equal(stageMatches(alt,'ready'),false);const formal={...alt,stage:{kind:'音乐节目舞台'}};assert.equal(stageStatusLabel(formal),'有舞台');assert.equal(stageStatusDescription(formal),'音乐节目舞台');assert.equal(JSON.stringify(w),before);});

test('bounded reviews retain dated limitations and only approved source notes reach the public display',()=>{
 const raw=JSON.parse(fs.readFileSync(path.join(root,'data/stages/supplements.json'),'utf8'));
 const reviewed=Object.entries(raw.works).filter(([,entry])=>entry.searchReview);
 assert.ok(reviewed.length>=68);
 const works=reviewed.map(([id,{searchReview:review}])=>{
  assert.ok(validStageSearchReview(review),id);
  assert.ok(Number.isFinite(Date.parse(review.checkedAt)),id);
  assert.ok(review.limitations.length&&review.limitations.every(limit=>limit.trim()),id);
  assert.ok(review.scope.length>0&&review.excluded.every(entry=>entry.url.startsWith('https://')),id);
  assert.ok(!(review.accessLimited&&review.outcome==='not_found_in_scope'),id);
  return {id,videoType:'',stageSupplement:{alternatives:[],searchReview:review,researchNote:review.publicNote}};
 });
 const catalog={works,groups:[],members:[],ratings:[]};
 const display=load('lib/idol/browser-catalog.ts').projectBrowserCatalog(catalog);
 const visible=load('lib/idol/public-catalog.ts').projectPublicCatalog(display);
 for(const [i,work] of visible.works.entries()){
  const supplement=work.stageSupplement,original=works[i].stageSupplement;
  assert.equal(supplement.searchReview,undefined,work.id);
  if(original.researchNote){
   assert.equal(supplement.researchNote.summary,'节目与发行资料');
   assert.deepEqual(Array.from(supplement.researchNote.sources,s=>[s.label,s.url]),original.researchNote.sources.map(s=>[s.label,s.url]));
  }else assert.equal(supplement.researchNote,undefined,work.id);
 }
 assert.doesNotMatch(JSON.stringify(visible.works),/父级|本审核|代理未独立|worker|browser|CacheMiss|InternalError|web工具|\/workspace\/|evidenceFile|stage-catalog/i);
});

test('durable cache fence failure before dispatch sends no mutation and releases only its own lock',async()=>{reset();const original=env.DB.prepare;env.DB.prepare=q=>{const stmt=original(q);if(q.startsWith('UPDATE idol_catalog_state'))stmt.run=async()=>{throw Error('Synthetic cache fence failure')};return stmt};try{const i=await input();await assert.rejects(()=>saveRecord('owner',i),e=>e.code==='PREFLIGHT_FAILED');assert.equal(sent,0);const row=await env.DB.prepare('SELECT status FROM idol_saves WHERE id = ?').bind(i.operationId).first();assert.equal(row.status,'preflight_failed');assert.equal(await env.DB.prepare('SELECT * FROM idol_record_locks WHERE key = ?').bind('works:'+i.recordId).first(),null);}finally{env.DB.prepare=original;}});
test('cache invalidation failure after upstream acknowledgement retries readback only, never repeats mutation',async()=>{reset();const original=env.DB.prepare;let fences=0;env.DB.prepare=q=>{const stmt=original(q);if(q.startsWith('UPDATE idol_catalog_state')){const run=stmt.run.bind(stmt);stmt.run=async()=>{fences++;if(fences===2)throw Error('Synthetic post-write cache fence failure');return run()}}return stmt};const i=await input();try{await assert.rejects(()=>saveRecord('owner',i),/post-write cache fence/);assert.equal(sent,1);const row=await env.DB.prepare('SELECT status FROM idol_saves WHERE id = ?').bind(i.operationId).first();assert.equal(row.status,'acknowledged');env.DB.prepare=original;const result=await saveRecord('owner',i);assert.equal(result.verified,true);assert.equal(sent,1);const done=await env.DB.prepare('SELECT status FROM idol_saves WHERE id = ?').bind(i.operationId).first();assert.equal(done.status,'done');}finally{env.DB.prepare=original;}});

test('delayed duplicate readback cannot change the terminal journal after conditional freeze',async()=>{reset();const i=await input();await saveRecord('owner',i);await env.DB.prepare("INSERT INTO idol_storage_control (id,owner_id,mode,epoch,updated_at) VALUES ('main','owner','feishu',0,1)").run();await env.DB.prepare("UPDATE idol_saves SET status='acknowledged',result_json=NULL WHERE id=?").bind(i.operationId).run();await env.DB.prepare('INSERT INTO idol_record_locks VALUES (?,?,?)').bind('works:recTEST123',i.operationId,1).run();const old=feishu.getRecord;let reads=0,release;const gate=new Promise(r=>release=r);feishu.getRecord=async()=>{if(++reads===2)await gate;return structuredClone(remote)};try{const recover=load('lib/idol/save.ts').recoverRecordSave;const first=recover('owner','works','recTEST123'),second=recover('owner','works','recTEST123');await first;const before=await env.DB.prepare('SELECT * FROM idol_saves WHERE id=?').bind(i.operationId).first();await env.DB.prepare("UPDATE idol_storage_control SET mode='frozen',epoch=1 WHERE id='main' AND NOT EXISTS(SELECT 1 FROM idol_record_locks) AND NOT EXISTS(SELECT 1 FROM idol_saves WHERE status NOT IN ('done','conflict','preflight_failed'))").run();release();await second;assert.deepEqual(await env.DB.prepare('SELECT * FROM idol_saves WHERE id=?').bind(i.operationId).first(),before);assert.equal((await env.DB.prepare('SELECT mode FROM idol_storage_control').first()).mode,'frozen');assert.equal((await env.DB.prepare('SELECT count(*) n FROM idol_record_locks').first()).n,0);assert.equal(sent,1);await assert.rejects(env.DB.prepare('UPDATE idol_saves SET updated_at=? WHERE id=?').bind(999,i.operationId).run(),/native_storage_cutover/);}finally{feishu.getRecord=old;release?.();}});
