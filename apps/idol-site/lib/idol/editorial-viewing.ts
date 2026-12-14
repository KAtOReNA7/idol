type ReviewedFilm = readonly [
  slug: string, key: string, sourceId: string, kind: 'mv' | 'stage', title: string, channel: string,
];

// Each row names a single public upload. Keep the artist's card key separate
// from the source ID, even when the existing card key contains that ID.
const films: readonly ReviewedFilm[] = [
  ['ive', 'ive-stage-heya-music-bank', 'jeukvabu44Y', 'stage', 'HEYA · Music Bank · 2024-05-03', 'KBS WORLD TV'],
  ['billlie', 'snap-moon-sua-siyoon', '0Xw6kkgNbZ8', 'mv', 'MOON SUA X SIYOON · SNAP (feat. sokodomo)', 'Billlie'],
  ['adya', 'dazzling-day-ost-video', 'cs4HFl7pFuo', 'mv', '눈부신 날 (A Dazzling Day) · OST MV', '워너뮤직코리아 (Warner Music Korea)'],

  ['atheart', 'atheart:I5-ZVMQVJsQ', 'I5-ZVMQVJsQ', 'stage', '3!4! · Performance · Moving ver.', 'AtHeart'],
  ['atheart', 'atheart:RXkM6j2k9bw', 'RXkM6j2k9bw', 'stage', '3!4! · Performance · Fix ver.', 'AtHeart'],
  ['atheart', 'atheart:DnzoM6Ylgoo', 'DnzoM6Ylgoo', 'mv', '내 마음 한 조각 · 合作 MV', 'AtHeart'],
  ['atheart', 'atheart:7tAqTZATR84', '7tAqTZATR84', 'mv', 'Say It · Official MV', 'AtHeart'],
  ['atheart', 'atheart:nbtk-lFd__U', 'nbtk-lFd__U', 'stage', 'Say It · Performance · Moving ver.', 'AtHeart'],
  ['atheart', 'atheart:ckwOwPET4WY', 'ckwOwPET4WY', 'stage', 'Say It · Performance · Fix ver.', 'AtHeart'],
  ['atheart', 'atheart:6KBsaQAMy7c', '6KBsaQAMy7c', 'stage', 'Say It · Live Clip · with can’t be blue', 'AtHeart'],
  ['atheart', 'atheart:2vIsVkzbvW8', '2vIsVkzbvW8', 'mv', 'Butterfly Doors · Lyric Video', 'AtHeart'],
  ['atheart', 'atheart:AxhuFror-X4', 'AxhuFror-X4', 'stage', 'Butterfly Doors · Live Session', 'AtHeart'],
  ['atheart', 'atheart:LD6jMlUC18k', 'LD6jMlUC18k', 'mv', 'Shut Up · Official MV', 'AtHeart'],
  ['atheart', 'atheart:Ay59twwS4no', 'Ay59twwS4no', 'mv', 'Shut Up · Lyric Video', 'AtHeart'],
  ['atheart', 'atheart:mJwm5LpvY8E', 'mJwm5LpvY8E', 'mv', 'Plot Twist (English ver.) · Cat Dealers Remix · Visualizer', 'AtHeart'],
  ['atheart', 'atheart:RGSV3Yflq2U', 'RGSV3Yflq2U', 'mv', 'Plot Twist (English ver.) · Tsu Nami Remix · Visualizer', 'AtHeart'],
  ['atheart', 'atheart:8QpLOQQXLTA', '8QpLOQQXLTA', 'mv', 'Plot Twist (English ver.) · Cat Dealers Remix · Motion Artwork', 'AtHeart'],
  ['atheart', 'atheart:ZCxRMUsWdvY', 'ZCxRMUsWdvY', 'mv', 'Plot Twist (English ver.) · Tsu Nami Remix · Motion Artwork', 'AtHeart'],
  ['atheart', 'atheart:TKWGtsiGbPg', 'TKWGtsiGbPg', 'mv', 'Plot Twist (English ver.) · Lyric Video', 'AtHeart'],
  ['atheart', 'atheart:QzeLxVSSykg', 'QzeLxVSSykg', 'stage', 'Push Back · Performance Video', 'AtHeart'],
  ['atheart', 'atheart:-wF5tv5by64', '-wF5tv5by64', 'mv', 'The Prelude to Plot Twist · Music Collage Film', 'AtHeart'],
  ['atheart', 'atheart:Gim17pWLWRs', 'Gim17pWLWRs', 'mv', 'Good Girl (AtHeart) · 出道前影像', 'AtHeart'],
  ['atheart', 'atheart:AVfji3MHY6c', 'AVfji3MHY6c', 'stage', 'Good Girl (AtHeart) · 出道前表演版', 'AtHeart'],

  ['bewave', 'christmas-eve-special-clip', 'ArzJgb9gJZk', 'mv', 'Christmas Eve · 知言 & 允瑟 · Special Clip', 'BEWAVE'],

  ['candyshop', 'tumbler-special-clip', 'rSaTAyy8Ia4', 'mv', 'Tumbler (Hot & Cold) · Special Clip', 'Candy Shop'],

  ['idle', 'idle-stage-kbs-music-bank-20220318-tomboy', 'hWaTFNFnttU', 'stage', 'TOMBOY · Music Bank · 2022-03-18', 'KBS WORLD TV'],

  ['oddyouth', 'video-nrcuK_sRJmY', 'nrcuK_sRJmY', 'stage', 'Best Friendz (English ver.) · Performance Video', 'TOP MEDIA'],
  ['oddyouth', 'video-1PE6SQGcow4', '1PE6SQGcow4', 'stage', 'I Like You · Dance Practice', 'ODD YOUTH (오드유스)'],
  ['oddyouth', 'video-ZzJSQqGFBxE', 'ZzJSQqGFBxE', 'stage', 'I Like You · LIVE Practice', 'ODD YOUTH (오드유스)'],
  ['oddyouth', 'video-o62jpBdWeBM', 'o62jpBdWeBM', 'mv', 'Babyface · MV', 'TOP MEDIA'],
  ['oddyouth', 'video-hYRsfjuM0c8', 'hYRsfjuM0c8', 'mv', 'can\'t go back · MV', 'TOP MEDIA'],
  ['oddyouth', 'video-r1H2CzwNETU', 'r1H2CzwNETU', 'stage', 'Best Friendz · Live Clip · 演唱语种待核', 'TOP MEDIA'],

  ['spia', 'deeeep-mv', 'hD1SF0Kvnzc', 'mv', 'Deeeep · Music Video', '1theK (원더케이)'],
  ['spia', 'deeeep-the-show', 'qJ_YiTwk0Vg', 'stage', 'Deeeep · THE SHOW · 2024-06-04', 'THE K-POP'],

  ['witchx', 'blala-moving-mix', '6dYelUvJA3A', 'mv', 'BLALA · Moving Mix 4K', 'WITCHX [ 위치스 ]'],
  ['witchx', 'beautiful-mv', 'c9iEm5o3e9k', 'mv', 'Beautiful Story (Highlight) · Music Video', 'WITCHX [ 위치스 ]'],
  ['witchx', 'run-choreography', 'x5l-FKp3Hpk', 'mv', 'Run Baby Run · Choreography · RUN ver.', 'WITCHX [ 위치스 ]'],
  ['witchx', 'run-show-champion', '3quvkEPPVM8', 'stage', 'Run Baby Run · Show Champion · EP.569', 'ALL THE K-POP'],
  ['witchx', 'blala-simply-kpop', 'oQs7cIuiPk4', 'stage', 'BLALA · Simply K-Pop CON-TOUR · EP.640', 'ARIRANG K-POP'],
];

export function editorialViewing(slug: string, mediaKey: string, url: string) {
  const film = films.find(([group, key]) => group === slug && key === mediaKey);
  if (!film) return null;
  const [, key, sourceId, kind, title, channel] = film;
  if (url !== 'https://www.youtube.com/watch?v=' + sourceId) return null;
  return {slug, key, title, channel, sourceId, url, kind, scorePolicy: 'view_only'} as const;
}
