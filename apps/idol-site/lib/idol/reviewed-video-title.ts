import type {Work} from './types';

// Public metadata checked 2026-12-13. Only replace these two URL placeholders.
// Keep the small title table separate from the server's full evidence catalog.
const titles = [
  {workId:'recvxyH5pzZ4x9', song:'Bubble Up!', videoId:'XQX8bttrfpc', title:'Rocket Punch "Bubble Up！" M/V'},
  {workId:'recvxyH5pzkslJ', song:'JUICY', videoId:'CEE7It_C85k', title:"로켓펀치(Rocket Punch) 'JUICY' MV"},
];

export function reviewedMvTitle(work:Pick<Work,'id'|'song'|'groupIds'|'url'|'officialTitle'>):string {
  if (work.groupIds.length !== 1 || work.groupIds[0] !== 'recvxyEBDZB3pz') return work.officialTitle;
  const match = titles.find(row => row.workId === work.id && row.song === work.song);
  if (!match || work.url !== 'https://www.youtube.com/watch?v=' + match.videoId ||
      work.officialTitle !== '- YouTube (' + work.url + ')') return work.officialTitle;
  return match.title;
}

type Film = {id:string; workId:string; kind:string; title:string; videoId:string; url:string; version:string};
export function withReviewedFilmTitle<T extends Film>(groupId:string, film:T):T {
  if (film.kind !== 'mv' || film.id !== film.workId + '-mv' ||
      film.url !== 'https://www.youtube.com/watch?v=' + film.videoId) return film;
  const version = reviewedMvTitle({
    id:film.workId, song:film.title, groupIds:[groupId], url:film.url, officialTitle:film.version,
  });
  return version === film.version ? film : {...film, version};
}
