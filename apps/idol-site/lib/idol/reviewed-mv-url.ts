import type {Work} from './types';

// Owner chose the original score's exact MV on 2026-10-25. This repairs only
// the known empty display metadata; raw source rows and personal values stay intact.
export function reviewedMvUrl(work:Pick<Work,'id'|'groupIds'|'song'|'url'>):string{
 if(work.id==='rec28ldfRTrEng'&&work.groupIds.length===1&&work.groupIds[0]==='rec28ldfRTiD0h'&&work.song==='HURRICANE'&&!work.url.trim())return 'https://www.youtube.com/watch?v=00tUzCOPI6g';
 return work.url;
}
