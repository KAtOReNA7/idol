// Local, anonymous QA only. The same plan drives page visits and the checks
// required before a group can be skipped on a later attempt.
const modes = new Set(['all', 'library', 'artist', 'member', 'artist-member',
  'section', 'release', 'media', 'event', 'alternatives', 'no-stage']);
const native = new Set(['udtt', 'ifeye', 'izna']);
export const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function localDestination(path, origin) {
  const url = new URL(path, origin);
  if (url.origin !== origin || url.protocol !== 'http:' || url.hostname !== '127.0.0.1' ||
      url.username || url.password) throw Error('只能检查本机测试服务的页面');
  return url;
}

// Preserve each real release control. The same release can be linked by a
// featured cover, title and several cards on one page.
// The slow-image experiment checks specific artwork only on the page where
// it appears. Other directories still belong to the unfiltered return sweep.
const delayedArtwork=new Map([
  ['/artists/itzy?section=records','.iz-discography img'],
  ['/artists/kiiikiii','.kk-release-grid img'],
  ['/artists/vcha','.vc-hero-art img'],
]);
export const releaseImageSelector=url=>delayedArtwork.get(url);

export function releaseReturnPlan(groups,{mode,slug,part,parts,awaitImages=false}){
  if(!['directory','filtered'].includes(mode))throw Error('未知的发行检查模式');
  return groups.filter((g,i)=>g.slug!=='udtt'&&(slug?slug===g.slug:i%parts===part)).flatMap(g=>g.routes
    .filter(r=>r.kind==='section'&&['overview','works','records'].includes(r.section)&&
      (mode==='filtered'?r.format==='release':!r.format))
    .filter(r=>!awaitImages||releaseImageSelector(r.url))
    .map(r=>({url:r.url,section:r.section,slug:g.slug,source:g.path})));
}

export function releaseDestination(source,url,origin){
  if(url.origin!==origin||url.hash||!/^\/artists\/[a-z0-9-]+$/.test(source))return false;
  if(url.pathname===source){
    return url.searchParams.getAll('release').length===1 && !!url.searchParams.get('release')
      && !['media','member','track','work'].some(key=>url.searchParams.has(key));
  }
  const prefix=source+'/releases/';
  return url.pathname.startsWith(prefix)&&!!url.pathname.slice(prefix.length)&&!url.pathname.slice(prefix.length).includes('/');
}

export function journeyOptions(params) {
  const mode = params.get('mode') || 'all';
  const width = Number(params.get('width') || 1280);
  const part = Number(params.get('part') || 0);
  const parts = Number(params.get('parts') || 1);
  if (!modes.has(mode)) throw Error('未知的测试模式 ' + mode);
  if (!Number.isSafeInteger(width) || width < 280 || width > 5000 ||
      !Number.isSafeInteger(part) || !Number.isSafeInteger(parts) || part < 0 || part >= parts) {
    throw Error('宽度或分片编号无效');
  }
  const run = params.get('run') || '';
  const resume = params.has('resume');
  const batch = params.get('batch');
  if (batch !== null && (!resume || !uuid.test(batch))) throw Error('指定批次时需要 resume 和有效的 batch 编号');
  if (resume && !run && !batch) throw Error('恢复测试时需要指定原来的 run 批次名或 batch 编号');
  return {
    mode, width, run, part, parts, resume, batch, design:params.has('design'),
    slug: params.get('slug'), exclude: params.get('exclude'),
    input: params.get('input') === 'pointer' ? 'pointer' : 'click',
    inventoryMode: ['library', 'member', 'alternatives', 'no-stage'].includes(mode) ? 'library' : mode,
  };
}

// The album recording retains its own score. Verify the separately reviewed
// video without accepting a generic "work" caption on any other MV.
export function matchesScoreScope(slug,work,{members,tab,scope,audio,companion}) {
  if (work.id==='recvxyH5pzrXIE') {
    return slug==='everglow' && work.title==='Bon Bon Chocolat' && members===6 &&
      tab==='音源 / MV' && scope==='作品与本曲成员评分' &&
      audio==='专辑音源 · EVERGLOW - Topic' && companion==='观看官方 MV';
  }
  return !audio && !companion && tab==='MV' &&
    scope===(members?'MV 与本曲成员评分':'MV 整体评分');
}

// These two old directory links navigate after hydration. Their intermediate
// heading also exists on other cuts. Wait for the exact final work and source.
const importedVideos = [
  ['witchx', 'blala-lyric', 'recNativeMvDYigxyW8Oiw', 'DYigxyW8Oiw'],
  ['atheart', 'atheart:b6bSGu1YdRM', 'recNativeMvb6bSGu1YdRM', 'b6bSGu1YdRM',
    '/artist/atheart/review-originals/video-b6bSGu1YdRM.jpg'],
];

export function matchesImportedLocation(target, url) {
  const query = url.searchParams;
  return url.pathname === '/' && !url.hash &&
    [...query.keys()].every(key => ['view','work','video','returnTo'].includes(key) && query.getAll(key).length === 1) &&
    query.get('view') === 'works' && query.get('work') === target.workId && (query.get('video') ?? 'mv') === 'mv' &&
    query.get('returnTo') === target.back;
}

export function matchesImportedVideo(target, location, id, source, poster, control) {
  if (!target || id !== target.workId) return false;
  return matchesImportedLocation(target, new URL(location)) &&
    (target.poster ? poster === target.poster && control === '播放视频（官方 X）'
      : source === 'https://www.youtube.com/watch?v=' + target.video);
}

function groupRoutes(group, mode) {
  if (mode === 'library' || mode === 'alternatives' || mode === 'no-stage') return [];
  const routes = group.routes.filter(r => mode === 'all' || mode === 'artist' || mode === r.kind);
  for (const [slug, key, workId, video, poster] of importedVideos) {
    if (group.slug !== slug || !group.works.some(w => w.id === workId && w.mv)) continue;
    const i = routes.findIndex(r => r.kind === 'media' && r.format === 'mv' && r.id === key);
    if (i >= 0) routes[i] = {...routes[i], targetWork:{workId, video, poster, back:group.path+'?section=works&format=mv'}};
  }
  if (mode === 'all' || mode === 'member') {
    for (const id of group.members) routes.push({kind:'member', id, url:'/?view=members&member=' + encodeURIComponent(id)});
  }
  if (native.has(group.slug) && ['all', 'artist', 'artist-member'].includes(mode)) {
    // UDTT uses fragments and the other two native designs use their own
    // reviewed headings. Missing routes must not become "no targets".
    const ids = routes.filter(r => r.kind === 'artist-member').map(r => r.id);
    if (!ids.length || ids.length !== group.members.length || new Set(ids).size !== ids.length ||
        group.members.some(id => !ids.includes(id))) throw Error(group.slug + ' 原生成员路由与名单不一致');
  } else if (mode === 'all' || mode === 'artist-member') {
    for (const id of group.members) routes.push({
      kind:'artist-member', id, url:group.path + '?section=members&member=' + encodeURIComponent(id),
    });
  }
  return routes;
}

function libraryChecks(works) {
  const checks = ['library:return-and-paging'];
  if (works.some(w => w.mv)) checks.push('search:empty-and-restore');
  for (const {id, mv, stage} of works) {
    if (!mv) checks.push('placeholder:' + id);
    else {
      checks.push('mv:' + id, 'return:' + id);
      checks.push((stage ? 'stage:' : 'no-stage:') + id);
    }
  }
  return checks;
}

// ADYA's RIZZ uses the same media ID for its MV and stage. Each has its own URL.
export const checkKey = (kind, id, url) => kind + ':' + id + (url ? ':' + url : '');

export function journeyPlan(inventory, options, videos = {}) {
  const {mode, slug, exclude, part, parts} = options;
  const groups = [], skipped = [];
  // Preserve original indices so a failed shard can be rerun on its own.
  for (const [index, group] of inventory.entries()) {
    if (group.slug === exclude || (slug !== null ? group.slug !== slug : index % parts !== part)) continue;
    const routes = groupRoutes(group, mode);
    const library = mode === 'all' || mode === 'library';
    const alternatives = mode === 'alternatives'
      ? group.works.filter(w => Object.hasOwn(videos, w.id)).map(w => ({id:w.id, video:videos[w.id]})) : [];
    const missingStages = mode === 'no-stage' ? group.works.filter(w=>w.mv && !w.stage) : [];
    const checks = [
      ...(library ? libraryChecks(group.works) : []),
      ...routes.map(r => checkKey(r.kind, r.id || r.url, r.url)),
      ...alternatives.map(w => 'alternative:' + w.id),
      ...missingStages.map(w => 'no-stage:' + w.id),
    ];
    if (new Set(checks).size !== checks.length) throw Error(group.slug + ' 测试清单存在重复项');
    if (checks.length) groups.push({group, library, routes, alternatives, missingStages, checks});
    else skipped.push(group.slug);
  }
  if (!groups.length && !skipped.length) throw Error('没有匹配的团体');
  return {groups, skipped};
}

// Keep only a compact signature, the batch ID and per-group passing counts.
// A raw plan would otherwise copy every page URL into each localStorage key.
export async function planSignature(options, plan) {
  const {mode, run, input, width, slug, exclude, part, parts} = options;
  const targets = plan.groups.map(({group, library, routes, alternatives, checks}) =>
    [group.slug, group.groupId, (library || mode==='no-stage') && group.works, routes, alternatives, checks]);
  const selection = [mode, run, input, width, slug, exclude, part, parts, plan.skipped, targets];
  if (options.design) selection.push('design');
  const data = JSON.stringify(selection);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
}

export class ReceiptError extends Error {}
export class ResumeError extends Error {}

export async function startJourney({options, plan, session, storage, send}) {
  if (!uuid.test(session)) throw Error('无法确认本机测试服务，请重启服务并重新打开测试页');
  if (!plan.groups.length) throw Error('没有符合本模式的检查项，未执行测试');
  const {run, mode, input, width, part, parts, resume, batch} = options;
  const signature = await planSignature(options, plan);
  const prefix = 'idol-journeys/v2/' + session + '/';
  const latest = prefix + 'latest/' + signature;
  const batchId = resume ? batch || storage.getItem(latest) : crypto.randomUUID();
  const key = prefix + batchId;
  if (resume) {
    if (!uuid.test(batchId) || storage.getItem(key) !== signature) {
      throw new ResumeError('没有找到本机服务中条件一致的批次，请核对原地址或新建测试');
    }
  } else {
    storage.setItem(key, signature);
    if (run) storage.setItem(latest, batchId);
  }
  const attemptId = crypto.randomUUID();
  const metadata = {batchId, attemptId, run, mode, input, width, part, parts, planSignature:signature};
  const passed = new Set();
  if (resume) for (const {group, checks} of plan.groups) {
    if (storage.getItem(key + '/' + group.slug) === String(checks.length)) passed.add(group.slug);
  }
  const stats = {restored:passed.size, checked:0, failed:0, failedGroups:0};
  async function check(target, visit) {
    const {group:{slug}, checks} = target;
    if (passed.has(slug)) return;
    const pending = [], missing = new Set(checks);
    const previousFailures = stats.failed;
    function record(kind, id, ok, detail = {}) {
      const expected = missing.delete(checkKey(kind, id, detail.url));
      if (ok && !expected) detail = {...detail, error:'重复检查或检查项不在清单中'};
      ok = expected && ok === true;
      stats.checked++;
      if (!ok) stats.failed++;
      pending.push({...detail, ...metadata, slug, kind, id, ok});
    }
    async function flush(force = false) {
      if (!pending.length || (!force && pending.length < 8)) return;
      const rows = pending.slice();
      let saved;
      try { saved = await send(rows, session); }
      catch { throw new ReceiptError('测试回执未送达，请检查本机服务后重试'); }
      if (!saved) throw new ReceiptError('测试回执保存失败，请检查本机服务后重试');
      pending.splice(0, rows.length);
    }
    await visit(record, flush);
    await flush(true);
    if (missing.size || stats.failed !== previousFailures) {
      stats.failedGroups++;
      return;
    }
    // One independent key per group prevents parallel tabs overwriting other
    // groups. Never advance before all receipts have been acknowledged.
    storage.setItem(key + '/' + slug, String(checks.length));
    passed.add(slug);
  }
  return {batchId, attemptId, passed, stats, check};
}
