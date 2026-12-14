'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const {compileFunction}=require('node:vm');
const {buildSync}=require('esbuild');
const load=require('../helpers/public-artist-loader.cjs');
const {imageDependency}=require('../helpers/image-dependency-loader.cjs');
const {memberWorkPhoto,mvRecognitionEdition,approvedVideoPoster,approvedStagePoster,stagePreviewFallback}=
  imageDependency('@/lib/idol/mv-public-media');
const {memberDisplayName}=load('lib/idol/member-display-name.ts');
const registry=require('../../data/artist-timeline-registry.json');
const list=require('../fixtures/native-score-public.cjs');
const root=path.resolve(__dirname,'../..');
const blank={score:null,stylingScore:null,memory:'',note:''};

function target({slug,group,id,groupId,videoId,song,channel,version,releaseDate,selectedPhoto,members:users}){
  assert.ok(registry.some(g=>g.slug===slug&&g.groupId===groupId));
  const members=users.map(([id,stageName,cnName])=>({
    id,name:group+' · '+stageName,stageName,cnName,groupIds:[groupId],formerGroupIds:[],photo:null,favorite:null,note:'',
  }));
  const memberIds=members.map(m=>m.id);
  assert.equal(new Set(memberIds).size,members.length);
  const work={id,groupIds:[groupId],url:'https://www.youtube.com/watch?v='+videoId,name:group+' · '+song,
    song,channel,version,releaseDate,videoType:'官方MV',score:null,stageScore:null,note:'',watched:'',verification:'',stage:null};
  const poster=approvedVideoPoster(id,videoId,'mv').src;
  const assets=[poster],portraits=[];
  if(slug==='itzy'){
    const stage=require('../../data/stage-videos.json')[id];
    assert.equal(stage.videoId,'UUUWIGx3hDE');
    work.stage=Object.fromEntries(['videoId','url','title','channel','kind','publishedDate','scoreBinding'].map(k=>[k,stage[k]]));
    assets.push((approvedStagePoster(id,work.stage)??stagePreviewFallback(work,work.stage)).src);
  }
  for(const m of members){
    const photo=memberWorkPhoto(work,m.id,null,false,mvRecognitionEdition);
    assert.equal(photo.publicImage.videoId,videoId);
    assert.equal(photo.publicImage.workId,id);
    assert.equal(photo.publicImage.memberId,m.id);
    if(slug==='udtt')assert.match(photo.src,/^\/artist\/mv-identity-batch-y-20261027\/identities\/udtt-[0-9a-f]+\.jpg$/);
    portraits.push({memberId:m.id,name:memberDisplayName(m),src:photo.src});
    assets.push(photo.src);
  }
  assert.equal(portraits[0].src,selectedPhoto);
  assert.ok(assets.every(src=>/^\/artist\/[\w./-]+\.(?:webp|jpe?g|png)$/i.test(src)&&!src.includes('..')));
  return {slug,videoId,assets,portraits,work,members,group:{id:groupId,name:group,memberIds,workIds:[id],note:'',average:null,ratedCount:0}};
}
const targets=new Map(list.map(row=>[row.slug,target(row)]));
assert.equal(targets.size,6);

function syntheticCatalog(t){
  const prefix='recTest'+randomUUID().replaceAll('-','');
  const ratings=t.members.map((m,i)=>({id:prefix+i,memberIds:[m.id],workIds:[t.work.id],
    name:m.stageName,photo:null,verification:'',...blank}));
  return {mode:'live',groups:[t.group],members:t.members,ratings,
    works:[{...t.work,ratingIds:ratings.map(r=>r.id)}]};
}

// Production native read, validation, transactional save and request replay,
// backed only by :memory:. No authentication, live catalog or Feishu client.
const built=buildSync({
  stdin:{contents:[
    "export {F} from './lib/idol/fields';",
    "export {readNativeDetail} from './lib/idol/native-reader';",
    "export {nativeRevision,saveNativeRecord} from './lib/idol/native-save';",
  ].join('\n'),resolveDir:root},
  write:false,bundle:true,platform:'node',format:'cjs',external:['cloudflare:workers','./catalog','./feishu'],metafile:true,
});
assert.ok(!Object.keys(built.metafile.inputs).some(f=>/^(?:app\/|data\/snapshot|lib\/idol\/(?:http|catalog|feishu)\.)/.test(f)));
const bindNative=compileFunction(built.outputFiles[0].text,['module','exports','require']);
class LocalError extends Error{constructor(code,message,status){super(message);this.code=code;this.status=status;}}
const TABLES={works:1,ratings:2,members:3,groups:4};
async function createNativeFixture(t){
  const sql=new DatabaseSync(':memory:');
  const catalog=syntheticCatalog(t),[work]=catalog.works;
  const attempts=[];
  let busy=false,fail=false;
  const db={
    prepare(query){
      const statement=sql.prepare(query);
      let bound=[];
      return {bind(...values){bound=values;return this;},first(){return statement.get(...bound)??null;},run(){return statement.run(...bound);}};
    },
    async batch(statements){
      sql.exec('BEGIN');
      try{
        const result=statements.map((s,i)=>{
          if(fail&&i===1){fail=false;throw Error('simulated rollback');}
          return s.run();
        });
        sql.exec('COMMIT');return result;
      }catch(error){sql.exec('ROLLBACK');throw error;}
    },
  };
  const mod={exports:{}};
  bindNative(mod,mod.exports,name=>{
    if(name==='cloudflare:workers')return {env:{DB:db}};
    if(name==='./feishu')return {AppError:LocalError,TABLES,isTable:value=>Object.hasOwn(TABLES,value)};
    if(name==='./catalog')return {};
    throw Error('Unexpected native test dependency '+name);
  });
  const {F,readNativeDetail,nativeRevision,saveNativeRecord}=mod.exports;
  for(const file of fs.readdirSync(path.join(root,'drizzle')).filter(f=>f.endsWith('.sql')).sort()){
    sql.exec(fs.readFileSync(path.join(root,'drizzle',file),'utf8'));
  }
  sql.exec("INSERT INTO idol_storage_control VALUES('main','fixture','native',1,'test',NULL,0)");
  for(const [table,types] of Object.entries({
    ratings:{works:18,members:18,score:1,stylingScore:2,note:1,memory:1},
    works:{url:15,score:2,stageScore:2,note:1,watched:3},
  })){
    const fields=Object.entries(types).map(([key,type])=>({field_id:F[table][key],field_name:key,type}));
    sql.prepare('INSERT INTO idol_native_fields VALUES(?,?,?,?)').run('test:'+table,'test',table,JSON.stringify(fields));
  }
  async function seed(table,id,content){
    const fields=Object.fromEntries(Object.entries(content).map(([key,value])=>[F[table][key],value]));
    const rev=await nativeRevision('test',table,id,1,fields);
    sql.prepare('INSERT INTO idol_native_records(key,snapshot_id,table_key,record_id,fields_json,revision,version,updated_at) VALUES(?,?,?,?,?,?,1,0)')
      .run('test:'+table+':'+id,'test',table,id,JSON.stringify(fields),rev);
  }
  await seed('works',work.id,{url:work.url,groups:work.groupIds});
  for(const member of catalog.members)await seed('members',member.id,{groups:member.groupIds});
  for(const r of catalog.ratings)await seed('ratings',r.id,{...blank,works:r.workIds,members:r.memberIds});
  const read=(table,id)=>readNativeDetail('fixture',table,id);
  async function state(){
    const ratings=await Promise.all(catalog.ratings.map(async r=>({...r,...(await read('ratings',r.id)).values})));
    const writes=sql.prepare("SELECT record_id AS recordId FROM idol_saves WHERE status='done'").all();
    return {catalog:{...catalog,ratings},attempts:attempts.length,writes,sameOperation:new Set(attempts).size===1,fail};
  }
  async function save(body){
    if(busy)return [409,{error:'SAVE_BUSY'}];
    const keys=body&&Object.keys(body).sort().join(',');
    if(body?.table!=='ratings'||!catalog.ratings.some(r=>r.id===body.recordId)||
      (keys!=='operationId,recordId,revision,table,values'&&
        !(keys==='mvVideoId,operationId,recordId,revision,table,values'&&body.mvVideoId===t.videoId)))return [403,{error:'OUT_OF_SCOPE'}];
    busy=true;attempts.push(body.operationId);
    try{return [200,await saveNativeRecord('fixture',body)];}
    catch(error){
      if(error.message==='simulated rollback')return [503,{error:'SAVE_UNRESOLVED'}];
      if(error instanceof LocalError)return [error.status,{error:error.code}];
      throw error;
    }finally{busy=false;}
  }
  return {catalog,state,save,read,get busy(){return busy;},arm(){fail=true;},close(){sql.close();}};
}
module.exports={targets,syntheticCatalog,createNativeFixture};
