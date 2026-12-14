import type {Work} from './types';

// The Topic upload owns the existing record. The publisher's music video
// is a separate viewing option and can never be a rating target.
const group = 'recvxyEBDZ9Jl3';
const record = 'recvxyH5pzrXIE';
const song = 'Bon Bon Chocolat';
const audio = 'ZO-runC5VTM';
const source = 'https://www.youtube.com/watch?v='+audio;
const stoneMusicMv = {
  platform:'youtube', scorePolicy:'view_only', completeness:'full',
  title:'EVERGLOW (에버글로우) - 봉봉쇼콜라 (Bon Bon Chocolat) MV',
  sourceId:'HvGql8HwOIM', url:'https://www.youtube.com/watch?v=HvGql8HwOIM', channel:'STONE MUSIC',
} as const;

export function companionMv(work: Work) {
  if (work.id!==record || work.groupIds.length!==1 || work.groupIds[0]!==group ||
      work.song!==song || work.url!==source || work.placeholder ||
      work.officialTitle!==stoneMusicMv.title || work.videoType!=='官方MV') return null;
  return stoneMusicMv;
}

// The public card can render before the catalog arrives. Its label describes
// its own upload, even when a newer catalog no longer matches that record.
export function isAlbumAudioCard(groupId:string,film:{
  kind:string; id:string; workId:string; title:string; url:string; videoId:string;
}) {
  return groupId===group && film.kind==='mv' && film.id===record+'-mv' &&
    film.workId===record && film.title===song && film.url===source && film.videoId===audio;
}
