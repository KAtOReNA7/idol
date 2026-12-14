import {AppError} from './feishu';
import {nativeDb} from './native-storage';

type Target={workId:string;memberId:string;song:string;memberName:string;recordId:string|null};

// A native relation covers the member and work across uploads. Even a cleared
// personal score has a revision and must remain accessible to its owner.
const conflicts=`SELECT target.key AS position FROM json_each(?) target
 WHERE EXISTS(SELECT 1 FROM idol_personal_mv_ratings p
  WHERE p.owner_id=? AND p.snapshot_id=?
   AND p.work_id=json_extract(target.value,'$.workId')
   AND p.member_id=json_extract(target.value,'$.memberId'))`;

export async function checkPersonalRelationScores(userId:string,snapshot:string,pairs:readonly Target[]){
 const missing=pairs.filter(p=>p.recordId===null);
 const args=[JSON.stringify(missing.map(({workId,memberId})=>({workId,memberId}))),userId,snapshot] as const;
 if(missing.length){
  const {results}=await nativeDb().prepare(conflicts).bind(...args).all<{position:number}>();
  if(results.length){
   const names=results.map(({position})=>missing[position]).map(p=>`《${p.song}》${p.memberName}`).join('、');
   throw new AppError('EDIT_CONFLICT',`${names} 已有个人评分记录，请单独核对。未新增关联。`,409);
  }
 }
 // A personal save does not change the native catalog generation. Reuse the
 // same predicate inside the journal insert that gates the entire batch.
 return {condition:`NOT EXISTS(${conflicts})`,args};
}
