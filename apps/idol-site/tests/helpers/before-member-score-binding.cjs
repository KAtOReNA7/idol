'use strict';

const assert = require('node:assert/strict');

// The October/November receipts cover the entire original save implementations.
// Invert only the reviewed member/MV guards and type annotations. The caller then
// verifies every byte against its existing receipt. Never discard arbitrary
// code between a pair of markers or treat an older implementation as current.
const changes = new Map([
  ['lib/idol/native-save.ts', {
    reviewed: ` const raw=JSON.parse(before.fields_json);
 if(table==='works'&&values&&Object.hasOwn(values,'score'))assertMvScoreSource(mvScoreUrl(recordId,raw),mvVideoId);
 let ratingWork:NativeRow|undefined;
 if(table==='ratings'){
  const links={workIds:asIds(raw[F.ratings.works]),memberIds:asIds(raw[F.ratings.members])};
  await assertMemberScoreAllowed(values,links,async (workId,memberId)=>{
   const [work,member]=await Promise.all([nativeRow(snapshot,'works',workId),nativeRow(snapshot,'members',memberId)]);
   if(mvVideoId!==undefined)ratingWork=work;
   return {id:work.record_id,url:mvScoreUrl(work.record_id,JSON.parse(work.fields_json)),memberId:member.record_id};
  },mvVideoId);
 }
 const next=patchById(raw,fields,patch),version=before.version+1,nextRevision=await nativeRevision(snapshot,table,recordId,version,next),now=Date.now();`,
    previous: ` if(table==='ratings')await assertMemberScoreAllowed(values,asIds(JSON.parse(before.fields_json)[F.ratings.works]),async id=>({id,url:asUrl(JSON.parse((await nativeRow(snapshot,'works',id)).fields_json)[F.works.url])}));
 const raw=JSON.parse(before.fields_json),next=patchById(raw,fields,patch),version=before.version+1,nextRevision=await nativeRevision(snapshot,table,recordId,version,next),now=Date.now();`,
  }],
  ['lib/idol/save.ts', {
    reviewed: ` if(await hash(before.fields)!==revision)throw new AppError('EDIT_CONFLICT','这条记录已在别处更新。本次未覆盖，请重新读取后再保存。',409);
 if(table==='works'&&values&&Object.hasOwn(values,'score'))assertMvScoreSource(mvScoreUrl(recordId,byId(before,fields)),mvVideoId);
 let recheckRatingMv:(()=>Promise<void>)|undefined;
 if(table==='ratings'){
  const raw=byId(before,fields);
  const links={workIds:asIds(raw[F.ratings.works]),memberIds:asIds(raw[F.ratings.members])};
  await assertMemberScoreAllowed(values,links,async (workId,memberId)=>{
   const [work,member,workFields]=await Promise.all([getRecord('works',workId),getRecord('members',memberId),schema('works')]);
   if(mvVideoId!==undefined)recheckRatingMv=async()=>{
    const current=await getRecord('works',workId);
    if(current.record_id!==workId)throw new AppError('MV_SOURCE_CHANGED','无法确认这支 MV 的版本，本次未保存。',409);
    assertMvScoreSource(mvScoreUrl(workId,byId(current,workFields)),mvVideoId);
   };
   return {id:work.record_id,url:mvScoreUrl(work.record_id,byId(work,workFields)),memberId:member.record_id};
  },mvVideoId);
 }`,
    previous: ` if(table==='ratings')await assertMemberScoreAllowed(values,asIds(byId(before,fields)[F.ratings.works]),async id=>({id,url:asUrl(byId(await getRecord('works',id),await schema('works'))[F.works.url])}));
 if(await hash(before.fields)!==revision)throw new AppError('EDIT_CONFLICT','这条记录已在别处更新。本次未覆盖，请重新读取后再保存。',409);`,
  }],
]);

function beforeMemberScoreBinding(name, bytes) {
  const change = changes.get(name);
  // Only these three text sources are compared with LF Git blobs. Data,
  // originals and every other historical receipt retain their exact bytes.
  if (!change && name !== 'app/api/save/route.ts') return bytes;
  let text = bytes.toString('utf8').replace(/\r\n/g, '\n');
  if (!change) return Buffer.from(text);
  const replaceOnce = (reviewed, previous, label) => {
    const parts = text.split(reviewed);
    assert.equal(parts.length, 2, name + ' must contain the reviewed rating guard ' + label + ' exactly once');
    text = parts.join(previous);
  };
  replaceOnce(change.reviewed, change.previous, 'body');
  replaceOnce("import {mvScoreBinding,mvScoreUrl,assertMemberScoreAllowed,assertMvScoreSource} from './member-score-policy';",
    "import {assertMemberScoreAllowed} from './member-score-policy';", 'import');
  replaceOnce("import {asIds} from './values';", "import {asIds,asUrl} from './values';", 'import');
  replaceOnce(' const mvVideoId=mvScoreBinding(table,values,input.mvVideoId);\n', '', 'MV binding');
  replaceOnce('...(mvVideoId!==undefined?{mvVideoId}:{}),', '', 'request identity');
  if(name === 'lib/idol/native-save.ts') {
    replaceOnce('\n    AND (? IS NULL OR EXISTS (SELECT 1 FROM idol_native_records w WHERE w.key = ? AND w.revision = ?))', '', 'transaction');
    replaceOnce(',ratingWork?.key??null,ratingWork?.key??null,ratingWork?.revision??null', '', 'transaction arguments');
  } else {
    replaceOnce(`let fresh;
 try{
  fresh=await getRecord(table,recordId);
  await recheckRatingMv?.();
 }catch(error){
  await db.batch`, 'let fresh;try{fresh=await getRecord(table,recordId);}catch(e){await db.batch', 'locked read');
    replaceOnce(`operationId)]);
  if(error instanceof AppError&&error.code==='MV_SOURCE_CHANGED')throw error;
  throw new AppError('PREFLIGHT_FAILED','提交前读取失败，本次未发出保存。请重新读取后再试。',503);
 }`, "operationId)]);throw new AppError('PREFLIGHT_FAILED','提交前读取失败，本次未发出保存。请重新读取后再试。',503);}", 'locked read failure');
  }
  const fn = name === 'lib/idol/save.ts' ? 'saveRecord' : 'saveNativeRecord';
  const signature = 'export async function ' + fn + '(userId:string,input:Record<string,unknown>){';
  const files = text.split(signature);
  assert.equal(files.length, 2, name + ' must narrow the unvalidated input fields exactly once');
  return Buffer.from(files.join('export async function ' + fn + '(userId:string,input:any){'));
}

module.exports = {beforeMemberScoreBinding};
