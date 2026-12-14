import {AppError} from './feishu';
import {memberScorePair,mvMemberAbsence} from './mv-member-appearance';
import {F} from './fields';
import {reviewedMvUrl} from './reviewed-mv-url';
import {asIds,asText,asUrl,hasConflictingVideoIds,videoId} from './values';
import type {Rating} from './types';

function bindingError(){
 return new AppError('MEMBER_SCORE_BINDING','无法确认这条评分对应的作品和成员，本次未保存。请核对原记录。',409);
}

function changedSource(){
 return new AppError('MV_SOURCE_CHANGED','无法确认这支 MV 的版本，本次未保存。',409);
}

function editsMemberScores(values:unknown){
 return !!values&&typeof values==='object'&&(Object.hasOwn(values,'score')||Object.hasOwn(values,'stylingScore'));
}

/** An omitted ID is a legacy operation. Explicit null means no video was identified. */
export function mvScoreBinding(table:string,values:unknown,expected:unknown):string|null|undefined{
 if(expected===undefined||!values||typeof values!=='object')return;
 const editsMv=table==='works'?Object.hasOwn(values,'score'):table==='ratings'&&editsMemberScores(values);
 if(!editsMv)return;
 if(expected!==null&&(typeof expected!=='string'||!/^[A-Za-z0-9_-]{11}$/.test(expected)))throw changedSource();
 return expected;
}

export function mvScoreUrl(id:string,fields:Record<string,unknown>){
 return reviewedMvUrl({id,groupIds:asIds(fields[F.works.groups]),song:asText(fields[F.works.song]),url:asUrl(fields[F.works.url])});
}

export function assertMvScoreSource(url:string,expected?:string|null){
 if(hasConflictingVideoIds(url)||(expected!==undefined&&videoId(url)!==expected))throw changedSource();
}

/** Resolve current source records on the server; browser claims are not authority. */
export async function assertMemberScoreAllowed(
 values:unknown,
 links:Pick<Rating,'workIds'|'memberIds'>,
 loadPair:(workId:string,memberId:string)=>Promise<{id:string;url:string;memberId:string}>,
 expected?:string|null
){
 if(!editsMemberScores(values))return;
 const pair=memberScorePair(links);
 if(!pair)throw bindingError();
 const work=await loadPair(pair.workId,pair.memberId).catch(error=>{
  if(error instanceof AppError&&error.code==='RECORD_NOT_FOUND')throw bindingError();
  // No journal or write has started. A read failure is safe to retry.
  throw new AppError('PREFLIGHT_FAILED','暂时无法核对作品和成员，本次未提交。请稍后重试。',503);
 });
 if(work.id!==pair.workId||work.memberId!==pair.memberId)throw bindingError();
 assertMvScoreSource(work.url,expected);
 if(mvMemberAbsence(work))throw new AppError('MV_HAS_NO_MEMBERS','这支MV没有成员真人出镜，仅可为MV评分；原有成员记录保持不变。',409);
}
