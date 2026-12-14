import type {CatalogView} from './types';
import {stageHasValidBinding, youtubeStageVideoId} from './stage-source';

type StageCard = {
  id: string;
  kind: string;
  workId: string;
  videoId: string;
  url: string;
  title: string;
  date: string;
  version: string;
};

type ReviewedStage = readonly [
  video: string, publishedDate: string, channel: string, song: string, title: string,
  originalVideo: string, kind: string, version?: string,
];

// Only the existing single-upload cards of these six groups. Keep the global
// stage catalog, scoring history and research files out of the artist bundles.
// The tests compare each entry with its public card, selection and original work.
const reviewed: Record<string, Record<string, ReviewedStage>> = {
  // izone
  recvxyEBDZ52oG: {
    recvxyGO7qIB31: ["aV87Og9XQnM","2018-11-01","Mnet K-POP","La Vie en Rose","[IZ*ONE - La Vie en Rose] Debut Stage | M COUNTDOWN 181101 EP.594","WZwr2a_lFWY","官方节目/活动完整舞台"],
    recvxyH5pzZyDG: ["SDGWotu_pDY","2019-04-01","M2","Violeta","[최초공개] 아이즈원(IZ*ONE) - 비올레타 (Violeta)｜IZ*ONE COMEBACK SHOW","6eEZ7DJMzuk","官方节目/活动完整舞台"],
    recvxyH5pzMZA0: ["mbdArlIBPHk","2020-02-17","M2","FIESTA","[최초공개] 아이즈원(IZ*ONE) - FIESTA | COMEBACK IZ*ONE BLOOM*IZ","eDEFolvLn0A","官方节目/活动完整舞台"],
    recvxyH5pzprXV: ["fXSXUKXuqu8","2020-06-17","STUDIO CHOOM [스튜디오 춤]","Secret Story of the Swan","[BE ORIGINAL] IZ*ONE '환상동화(Secret Story of the Swan)' (4K)","nnVjsos40qk","官方舞台化DANCE PERFORMANCE"],
    recvxyH5pzBdad: ["-6zExiuIotU","2020-12-07","M2","Panorama","아이즈원 (IZ*ONE) - Panorama (4K) | IZ*ONE One-reeler Premiere","G8GaQdW2wHc","官方节目/活动完整舞台"],
    recvxyH5pzydzY: ["smMRXSbNKpw","2019-04-01","M2","Suki to Iwasetai","[최초공개] 아이즈원(IZ*ONE) - 好きと言わせたい (좋아한다고 말하게 하고 싶어)｜IZ*ONE COMEBACK SHOW","dLymsYC7Kmo","官方节目/活动完整舞台","日文原版"],
    recvxyH5pza6ks: ["7drR1Jm8jr4","2021-08-08","KCON official","Beware","IZ*ONE (아이즈원) - Beware | KCON:TACT season 2","QqsvrV1_XEA","官方节目/活动完整舞台","日文原版"],
  },
  // fromis9
  recvxyEBDZcosR: {
    recvxyOz5XaZIt: ["iRUfkgnWU9E","2026-07-24","KBS Kpop","Vitamin ME","fromis_9 (프로미스나인) - Vitamin ME [더 시즌즈-성시경의 고막남친] | KBS 260724 방송","sLk8zWUuYTA","官方节目完整舞台"],
    recvxyOz5XFKch: ["NB7yh77B-84","2025-12-09","MBC WORLD","White Memories (하얀 그리움)","fromis_9 - White Memories | Show! MusicCore | aired on MBC251206 #Fromis_9","5ZB9JLfIw_Q","官方节目完整舞台"],
    recvxyOz5XJpI9: ["obWbTDuhaVA","2025-06-26","Mnet K-POP","LIKE YOU BETTER","'최초 공개' fromis_9 (프로미스나인) - LIKE YOU BETTER #엠카운트다운 EP.894 | Mnet 250626 방송","r1QapH1SIAI","官方节目完整舞台"],
    recvxyOz5XKR8M: ["c_epdiJWS1g","2024-08-23","it's Live","Supersonic","[4K] fromis_9 - “Supersonic” Band LIVE Concert [it's Live] 现场音乐表演","0LiQp7y8Wwc","官方录音棚现场表演"],
    recvxyOz5XPvp4: ["dQrxgod55Ow","2023-06-09","KBS WORLD TV","#menow","#menow - fromis_9 プロミスナイン [Music Bank] | KBS WORLD TV 230609","QrYIOjs7K8E","官方节目完整舞台"],
    recvxyOz5X5WpO: ["47GbXxUbsq4","2022-07-09","it's Live","Stay This Way","[4K] fromis_9 - “Stay This Way” Band LIVE Concert [it's Live] 现场音乐表演","JC6budcACNE","官方录音棚现场表演"],
    recvxyOz5X6c86: ["3GRAlqUxaFk","2022-02-03","it's Live","DM","[4K] fromis_9 - “DM” Band LIVE Concert [it's Live] 现场音乐表演","4gXmClk8rKI","官方录音棚现场表演"],
    recvxyOz5XiUdX: ["AbP_Rkg9IJM","2021-09-04","STUDIO CHOOM [스튜디오 춤]","Talk & Talk","[BE ORIGINAL] fromis_9 (프로미스나인) 'Talk & Talk' (4K)","BjmmvBMXbSU","官方舞台化表演"],
    recvxyOz5XJ7W3: ["cQemYSXTSR8","2021-05-20","Mnet K-POP","WE GO","[fromis_9 - WE GO] Comeback Stage | #엠카운트다운 | Mnet 210520 방송","HM6UpQZvbhY","官方节目完整舞台"],
    recvxyOz5XbsEM: ["OrCiSrj-jbw","2020-09-17","Mnet K-POP","Feel Good (SECRET CODE)","[fromis_9 - Feel Good(SECRET CODE)] Comeback Stage | M COUNTDOWN 200917 EP.682","jLmJhjCzOTw","官方节目完整舞台"],
    recvxyOz5XQRJ7: ["FwVyPOA9GZI","2019-06-06","Mnet K-POP","FUN!","[fromis_9 - FUN!] Comeback Stage | M COUNTDOWN 190606 EP.622","zsRyyLtcXho","官方节目完整舞台"],
    recvxyOz5XR2zO: ["5Tf9Y6wK24A","2018-10-18","Mnet K-POP","LOVE BOMB","[fromis_9 - LOVE BOMB] KPOP TV Show | M COUNTDOWN 181018 EP.592","-SK6cvkK4c0","官方节目完整舞台"],
    recvxyOz5X3fM9: ["uHZzKjb0XlY","2018-06-07","Mnet K-POP","DKDK","[fromis_9 - DKDK] Comeback Stage | M COUNTDOWN 180607 EP.573","B3KuJqe3Epg","官方节目完整舞台"],
    recvxyOz5X4q4h: ["kUsPVfmvt8U","2018-01-25","Mnet K-POP","To Heart","[fromis_9 - To Heart] Debut Stage | M COUNTDOWN 180125 EP.555","iFUHS1Ei7qw","官方节目完整舞台"],
    recvxyOz5XpBWP: ["KPFhzAtjbUo","2017-12-21","Mnet K-POP","Glass Shoes","[fromis_9 - glass shoes] KPOP TV Show | M COUNTDOWN 171221 EP.551","n2TtQYuFfWw","官方节目完整舞台","出道前官方MV"],
  },
  // everglow
  recvxyEBDZ9Jl3: {
    recvxyH5pznMiW: ["TcgHvftYjRM","2026-03-07","it's Live","CODE","[4K] EVERGLOW “CODE” Band LIVE [it's Live] 现场音乐表演","pe3EWBY7SIc","官方录音棚现场表演"],
    recvxyH5pzPbao: ["fSK5cM0H1WQ","2024-06-13","Mnet K-POP","ZOMBIE","'COMEBACK' EVERGLOW(에버글로우) - ZOMBIE #엠카운트다운 EP.847 | Mnet 240613 방송","srA5cabrz1g","官方节目完整舞台"],
    recvxyH5pzPiQ3: ["B4o97ICGll4","2023-08-21","STUDIO CHOOM [스튜디오 춤]","SLAY","[BE ORIGINAL] EVERGLOW(에버글로우) 'SLAY' (4K)","jI5p2ePoVcc","官方舞台化表演"],
    recvxyH5pzylwl: ["XZPV-kxKrCM","2021-12-05","STONE MUSIC","Pirate","[In The Studio] [4K] EVERGLOW(에버글로우) - Pirate｜Return of The Girl, 인더스튜디오, Stone PERFORMANCE","-2X-pL06628","官方舞台化表演"],
    recvxyH5pzWxvc: ["rm0jp-uh8mI","2021-05-29","EVERGLOW","FIRST","EVERGLOW- 'FIRST' The Performance Stage #01","Z3RA7bi5FUM","官方舞台化表演"],
    recvxyH5pz7Rhj: ["rnVN6UZl6bU","2020-09-28","STUDIO CHOOM [스튜디오 춤]","LA DI DA","[BE ORIGINAL] EVERGLOW(에버글로우) 'LA DI DA' (4K)","jeI992mvlEY","官方舞台化表演"],
    recvxyH5pzGIbw: ["GmzNdVecHXE","2020-02-07","KBS WORLD TV","DUN DUN","EVERGLOW - Dun Dun [Music Bank / 2020.02.07]","NoYKBAajoyo","官方节目完整舞台"],
    recvxyH5pzbYr5: ["Wc5d4sZsMTg","2019-08-22","Mnet K-POP","Adios","[EVERGLOW - Adios] Comeback Stage | M COUNTDOWN 190822 EP.631","4gX_p1VkgA4","官方节目完整舞台"],
    recvxyH5pzrXIE: ["8i4h7xyp9tA","2019-03-21","Mnet K-POP","Bon Bon Chocolat","[EVERGLOW - Bon Bon Chocolat] Debut Stage | M COUNTDOWN 190321 EP.611","ZO-runC5VTM","官方节目完整舞台"],
  },
  // rocketpunch
  recvxyEBDZB3pz: {
    recvxyH5pzPAfy: ["r1mEWXzTXJU","2023-09-07","1theK Originals - 원더케이 오리지널","BOOM","로켓펀치(Rocket Punch) - BOOM | 수트댄스 | Suit Dance | Performance | 4K","D7dzSapaIS4","官方舞台化DANCE PERFORMANCE"],
    recvxyH5pzb37S: ["bMPpZlok6aU","2022-08-29","Rocket Punch - 로켓펀치","FLASH","'FLASH' Special Stage - 로켓펀치(Rocket Punch)","oAbhfMWvcZs","官方节目/活动完整舞台"],
    recvxyH5pzVSjp: ["1c2iWCVULoE","2022-06-29","WowKorea FAN","Fiore","Rocket Punch、日本初のシングルアルバム「fiore」のステージ取材陣の前で初公開！","dTX-6WdiXx8","官方媒体完整现场报道","日文原版"],
    recvxyH5pzEjdb: ["iz9fSTLg5_4","2022-03-17","it's Live","CHIQUITA","[4K] 로켓펀치(Rocket Punch) “CHIQUITA” Band LIVE Concert 켓치 맘에 쏙 들 치키타 밴드라이브🚀[it’s KPOP LIVE 잇츠라이브]","N_2xEKsvkLo","录音棚/节目现场完整表演"],
    recvxyH5pzuYEC: ["efNI3IdtTp4","2022-03-04","KBS CoolFM","Ring Ring","로켓펀치의 'RingRing' 어쿠스틱ver. LIVE🎵| STATION Z | 로켓펀치의 언박싱 | KBS 220305방송","FypWEDYseBY","录音棚/节目现场完整表演","Acoustic Ver."],
    recvxyH5pzoM0k: ["cszwTb-QAwo","2021-05-20","Mnet K-POP","Ring Ring","[Rocket Punch - Ring Ring] Comeback Stage | #엠카운트다운 | Mnet 210520 방송","G_SmwQ06TQE","官方节目/活动完整舞台"],
    recvxyH5pzkslJ: ["GaydymFjdyc","2020-08-06","Mnet K-POP","JUICY","[Rocket Punch - JUICY] Comeback Stage | M COUNTDOWN 200806 EP.677","CEE7It_C85k","官方节目/活动完整舞台"],
    recvxyH5pzEGPV: ["is40cgAIqu0","2020-02-13","Mnet K-POP","BOUNCY","[Rocket Punch - BOUNCY] Comeback Stage | M COUNTDOWN 200213 EP.652","QqggrSpICM0","官方节目/活动完整舞台"],
    recvxyH5pzgOnj: ["yuWi-xJawxY","2019-08-08","Mnet K-POP","BIM BAM BUM","[Rocket Punch - BIM BAM BUM] Debut Stage | M COUNTDOWN 190808 EP.630","0306kjwhO-8","官方节目/活动完整舞台"],
  },
  // cherrybullet
  recvxyEBDZm40w: {
    recvxyH5pza4kq: ["qtf3k5V1Y5M","2023-03-08","1theK Originals - 원더케이 오리지널","P.O.W! (Play On the World)","Cherry Bullet (체리블렛)_P.O.W! (Play On the World) | 스페셜클립 | Special Clip | LIVE | 4K","85h-tVHNasg","官方录音棚现场表演"],
    recvxyH5pzU0qX: ["hWgRUXT2w40","2022-03-07","1theK Originals - 원더케이 오리지널","Love In Space","체리블렛 (Cherry Bullet) _ Love In Space | 스페셜클립 | Special Clip | 퍼포먼스 | Performance | 4K","sXQ3c2TAbH8","官方舞台化表演"],
    recvxyH5pzFkPD: ["6UVCGXKlDcw","2021-02-10","it's Live","Love So Sweet","체리블렛(Cherry Bullet) Love So Sweet Stage Cut │ 체블이들의 달콤한 럽쏘스윗 무대 다시보기! [it's KPOP LIVE 잇츠라이브]","9OZPwJdl_4w","官方录音棚现场表演"],
    recvxyH5pz5pBF: ["MMiVEbE1CDU","2020-08-06","Mnet K-POP","Aloha Oe","[Cherry Bullet - Aloha Oe] Comeback Stage | M COUNTDOWN 200806 EP.677","fFlwNm9wAwQ","官方节目完整舞台"],
    recvxyH5pzTQib: ["_9_98fkxXAQ","2020-02-13","Mnet K-POP","Hands Up","[Cherry Bullet - Hands Up] Comeback Stage | M COUNTDOWN 200213 EP.652","FFSHUWCDK8Q","官方节目完整舞台"],
    recvxyH5pz6mRw: ["A2LvKjSUyUQ","2019-05-23","Mnet K-POP","Really Really","[Cherry Bullet - Really Really] Comeback Stage | M COUNTDOWN 190523 EP.620","uxTBkuo5YyA","官方节目完整舞台"],
    recvxyH5pzpsgI: ["DBKESlZxl9M","2019-01-24","Mnet K-POP","Q&A","[Cherry Bullet - Q&A] Debut Stage | M COUNTDOWN 190124 EP.603","5LCGn9UFNAY","官方节目完整舞台"],
  },
  // weeekly
  recvxyEBDZPbu5: {
    recvxyH5pzCrq5: ["XOBKIUbsBuM","2024-07-11","Mnet K-POP","LIGHTS ON","'최초 공개' Weeekly (위클리) - LIGHTS ON #엠카운트다운 EP.852 | Mnet 240711 방송","WPGkYxm8xps","电视台/媒体完整表演"],
    recvxyH5pzV22X: ["uCJc4NWM1SI","2024-02-04","Weeekly Official Global Channel","Stranger","Weeekly 'Stranger' Live Clip","FY9PFBxxKR8","录音棚现场","英文版"],
    recvxyH5pzr7Nc: ["Qz3GIjxqaqA","2024-01-26","1theK Live - 원더케이 라이브","Stranger","Weeekly(위클리) - Stranger | 스트레인저 | 야외녹음실 | Beyond the Studio","9qRmlYPJB10","录音棚现场"],
    recvxyH5pzACzD: ["8rVoU3ZJvjE","2023-11-02","1theK Originals - 원더케이 오리지널","VROOM VROOM","[LIVE] Weeekly(위클리) _ VROOM VROOM | dancEAR | 댄스이어 | 듣포먼스 | 라이브 퍼포먼스 | Live Performance | 4K","26ETaLtvGPI","官方舞台化表演"],
    recvxyHuKM56Yi: ["_SyZp-P-3tg","2022-03-11","it's Live","Ven para","[4K] 위클리(WEEEKLY) “Ven para” Band LIVE Concert 완전체 위클리의 파워풀 밴드 라이브🔥 [it’s KPOP LIVE 잇츠라이브]","F_sOWEje2mE","录音棚现场"],
    recvxyH5pzj7Wt: ["76_n_Z8loY8","2021-08-05","Weeekly 위클리","Check It Out","Play Game with Weeekly! : Stage #2 Check It Out","NNN9PMnL0yk","电视台/媒体完整表演"],
    recvxyH5pzcuRl: ["7IhlT6cdAPk","2021-08-04","1theK Originals - 원더케이 오리지널","Holiday Party","Weeekly(위클리) _ Holiday Party | 스페셜클립 | 퍼포먼스 | Special Clip | Performance | 이수진 먼데이 지한 신지윤 박소은 조아 이재희","DZEOt4pQXXk","官方舞台化表演"],
    recvxyH5pz9AqF: ["bhxxKLuEyOg","2021-03-18","Mnet K-POP","After School","[Weeekly - After School] Comeback Stage | #엠카운트다운 | M COUNTDOWN EP.702 | Mnet 210318 방송","qfVuRQX0ydQ","电视台/媒体完整表演"],
    recvxyH5pziABU: ["tnl-wmfZdeE","2020-10-15","Mnet K-POP","Zig Zag","[Weeekly - Zig Zag] Comeback Stage |  M COUNTDOWN 201015 EP.686 | Mnet 201015 방송","1FqAoADnId4","电视台/媒体完整表演"],
    recvxyH5pzp3fa: ["Pz1fl5QHseA","2020-07-09","Mnet K-POP","Tag Me (@Me)","[Weeekly - Tag Me(@ME)] KPOP TV Show | M COUNTDOWN 200709 EP.673","Moq0aOiTUOA","电视台/媒体完整表演"],
  },
};

// In the first batch these fields were implicit. The exception is limited to
// the exact uploads above, verified against catalog-all-614-20261011-v2.
const legacyGroups = new Set(['recvxyEBDZ52oG','recvxyEBDZB3pz','recvxyEBDZPbu5']);
const watch = (video: string) => 'https://www.youtube.com/watch?v=' + video;

// A new part, range or version needs its own review, even for the same upload.
function wholeUpload(source: object) {
  return !('clip' in source || 'bilibili' in source || 'xMedia' in source || 'scorePolicy' in source ||
    'sameSongFallback' in source || 'memberVersionFallback' in source || 'audioEquivalence' in source) &&
    (!('platform' in source) || source.platform === 'youtube') &&
    (!('completeness' in source) || source.completeness === 'full') &&
    (!('sourceClass' in source) || source.sourceClass === 'official');
}

/** null means still loading. Failed reads (undefined) and loaded data never fall back. */
export function editorialStageWorkId(
  catalog: Pick<CatalogView,'works'|'scope'> | null | undefined,
  groupId: string,
  film: StageCard,
): string | null {
  if (catalog === undefined || !film || film.kind !== 'stage' ||
      typeof groupId !== 'string' || !Object.hasOwn(reviewed,groupId) ||
      typeof film.workId !== 'string' || !Object.hasOwn(reviewed[groupId],film.workId)) return null;

  const [video,date,channel,song,title,original,kind,version='韩文原版'] = reviewed[groupId][film.workId];
  const caption = groupId === 'recvxyEBDZPbu5' ? title + ' · ' + version : title;
  if (film.id !== film.workId + '-stage' || film.videoId !== video || film.url !== watch(video) ||
      film.date !== date || film.title !== song || film.version !== caption ||
      ('channel' in film && film.channel !== channel) || !wholeUpload(film)) return null;
  if (catalog === null) return film.workId;

  if (!Array.isArray(catalog.works) || (catalog.scope !== undefined &&
      (catalog.scope?.type !== 'artist' || catalog.scope.groupId !== groupId))) return null;
  const matches = catalog.works.filter(work => work?.id === film.workId);
  if (matches.length !== 1) return null;
  const [work] = matches;
  if (work.placeholder || !Array.isArray(work.groupIds) || work.groupIds.length !== 1 ||
      work.groupIds[0] !== groupId || work.url !== watch(original) ||
      work.song !== song || work.version !== version) return null;
  if (catalog.works.some(other => other !== work &&
      (other?.stage?.videoId === video || youtubeStageVideoId(other?.url) === video))) return null;

  const stage = work.stage;
  if (!stage || stage.videoId !== video || stage.url !== film.url ||
      stage.publishedDate !== date || stage.channel !== channel || stage.title !== title || stage.kind !== kind ||
      stage.reusesOriginalVideo || !wholeUpload(stage) || !stageHasValidBinding(stage)) return null;

  if (!legacyGroups.has(groupId) && (!stage.platform || !stage.sourceClass || !stage.completeness)) return null;
  if (stage.sourceUrl && youtubeStageVideoId(stage.sourceUrl) !== video) return null;
  if (typeof stage.checkedAt !== 'string' || !Number.isFinite(Date.parse(stage.checkedAt)) ||
      Date.parse(stage.checkedAt) < Date.parse(date)) return null;
  if (work.stageResearch !== undefined && (work.stageResearch?.status !== 'verified' ||
      work.stageResearch.checkedAt !== stage.checkedAt)) return null;
  return work.id;
}
