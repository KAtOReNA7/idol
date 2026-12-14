import evidence from '../../data/mv-member-appearance.json';
import {videoId} from './values';
import type {Rating,Work} from './types';

/** Repeated links also leave a rating ambiguous. Keep the original row intact. */
export function memberScorePair({workIds,memberIds}:Pick<Rating,'workIds'|'memberIds'>){
 if(workIds.length!==1||memberIds.length!==1||!workIds[0]||!memberIds[0])return null;
 return {workId:workIds[0],memberId:memberIds[0]};
}

/** Missing pictures/relationships never imply that the members do not appear. */
export function mvMemberAbsence(work:Pick<Work,'id'|'url'>){
 const id=videoId(work.url);
 return id?evidence.entries.find(row=>row.workId===work.id&&row.videoId===id&&row.status==='confirmed-no-members')??null:null;
}
