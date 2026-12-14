// One work can have an MV and a programme recording. Time the same cut
// even if a stage link becomes usable earlier in a newer build.
const samples = new Map([
  ['ive', {home:'recvxyHuKMaCIP', works:'recvxyHuKMwrIt'}],
  ['adya', {home:'rec28ldfRTrH9V', works:'rec28ldfRTrH9V'}],
  ['cherrybullet', {home:'recvxyH5pza4kq', works:'recvxyH5pza4kq'}],
]);

export function speedSample(slug) {
  return samples.get(slug);
}

// A local checkout may not include UDTT's restricted originals. The
// alternative must be explicitly requested and has its own result category.
export function homeTimingTarget(group, params) {
  if (group.slug==='udtt' && params.get('scope')==='all' && params.get('udtt')==='public') {
    return {...group, home:'[data-udtt-native-host] section[aria-label="UDTT 团体与作品"] li a[href]',
      publicFallback:'rec28ldfRTrPxZ'};
  }
  return group;
}

export function matchesSampleMv(href, origin, workId, returnTo) {
  if (!href || !workId || !returnTo) return false;
  const url = new URL(href, origin);
  if (url.origin !== origin || url.username || url.password || url.pathname !== '/' || url.hash) return false;
  const query = url.searchParams;
  const only = (key, expected) => query.getAll(key).length === 1 && query.get(key) === expected;
  return only('view','works') && only('work',workId) && only('returnTo',returnTo) &&
    (query.has('video') ? query.size === 4 && only('video','mv') : query.size === 3);
}
