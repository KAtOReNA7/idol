'use strict';
// Compare the same visible photos in two anonymous production builds. Only the
// fourteen selected image requests count. No clicks, image mocks or player actions.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {loopback, preview, requireAnonymous, appResponse, start, save} = require('./qa-host.cjs');
const targets = require('./mv-preview-targets.cjs');
const walk = require('./mv-preview-walk.cjs');

const widths = [390, 1440];
const reference = [['tracer', '924WxkHMdxU', 4], ['illit', 'negtrQu5mTA', 5], ['fromis9', 'peoZYyEvY-k', 5]];
const sum = (rows, key) => rows.reduce((n, r) => n + r[key], 0);

// The early anonymous fixture retained a member preference field. Strip it on
// both sides, including scoped reads. Never downgrade an owner response.
function sanitized(data) {
  for (const member of data.members) member.favorite = null;
  return data;
}

async function anonymousCatalog(base) {
  const response = await preview(base, '/api/catalog?shape=display-v1');
  assert(response.ok && response.headers.get('x-catalog-access') === 'public', '仅接受公开目录');
  const body = JSON.stringify(sanitized(await response.json()));
  const progress = await (await preview(base, '/__qa/progress')).json();
  // Validate the normalized payload through the shared anonymous-only gate.
  // The temporary listener has no general proxy or application routes.
  const server = http.createServer((req, res) => {
    if (req.method !== 'GET' || req.headers.host !== '127.0.0.1:' + server.address().port) {
      return res.writeHead(403).end();
    }
    if (req.url === '/__qa/progress') return res.end(JSON.stringify({session: progress.session}));
    if (req.url !== '/api/catalog?shape=display-v1') return res.writeHead(404).end();
    res.setHeader('X-Catalog-Access', 'public');
    res.end(body);
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  try {
    const catalog = await requireAnonymous('http://127.0.0.1:' + server.address().port);
    return {catalog, session: progress.session};
  } finally {
    server.close();
  }
}

function selected(catalog) {
  const works = targets(catalog, {cohort: 'first'}).slice(0, 3);
  assert.deepEqual(works.map(w => [w.slug, w.videoId, w.members.length]), reference);
  return works.map(w => {
    const {version, videoType, releaseDate, officialTitle, groupIds} = catalog.works.find(r => r.id === w.workId);
    return {...w, version, videoType, releaseDate, officialTitle, groupIds};
  });
}

// Inspect the assets served by each running worker. A historical WebP can also
// occur on an unrelated artist page, so look for the map keyed by original URL.
async function verifyBuild(base, works, current) {
  const members = works.flatMap(w => w.members);
  const html = await (await preview(base, '/?view=works&video=mv&work=' + works[0].workId)).text();
  const chunks = code => new Set(code.match(/_next\/static\/chunks\/[\w-]+\.js/g));
  const entry = chunks(html), dependencies = new Set();
  const present = new Set(), mapped = new Set();
  let previewFolder = false;
  async function inspect(list) {
    const queue = list.values();
    await Promise.all([1, 2, 3, 4].map(async () => {
      for (const file of queue) {
        const res = await preview(base, '/' + file);
        assert(res.ok, '脚本不可读 ' + file);
        const text = await res.text();
        if (list === entry && text.includes('work-detail=')) {
          for (const nested of chunks(text)) if (!entry.has(nested)) dependencies.add(nested);
        }
        if (text.includes('/artist/portrait-previews/')) previewFolder = true;
        for (const m of members) {
          if (!text.includes(m.original)) continue;
          if (text.includes(m.memberId)) present.add(m.original);
          if (text.includes(JSON.stringify(m.original) + ':')) mapped.add(m.original);
        }
      }
    }));
  }
  await inspect(entry);
  await inspect(dependencies);
  assert.equal(present.size, 14, '构建缺少目标人物或源图');
  assert.equal(mapped.size, current ? 14 : 0, '构建中的预览映射不符，核对基线和新版端口');
  assert.equal(previewFolder, current, '构建预览目录不符');
  return {originals: present.size, mappings: mapped.size, previewFolder};
}

async function preflight(bases) {
  const checks = {}, sessions = {};
  let works;
  for (const [side, base] of Object.entries(bases)) {
    const {catalog, session} = await anonymousCatalog(base);
    sessions[side] = session;
    const selectedWorks = selected(catalog);
    if (works) assert.deepEqual(selectedWorks, works, '作品版本、成员、裁切或身份不符');
    works = selectedWorks;
    checks[side] = {works: catalog.works.length, ...await verifyBuild(base, works, side === 'after')};
  }
  assert.notEqual(sessions.before, sessions.after, '请分别指定两个构建');
  return {checks, sessions, works};
}

// The shared walker checks that the alternate source is never requested.
// In the old build the whole frame is the thumbnail, so forbid the new URL.
function makeJobs(works) {
  return widths.flatMap(width => ['before', 'after'].flatMap(side => works.map(w => ({
    side, width, slug: w.slug, title: w.title, workId: w.workId, videoId: w.videoId,
    members: w.members.map(m => side === 'after' ? {...m, lightbox: false} : {
      ...m, lightbox: false, src: m.original, original: m.src, bytes: m.originalBytes,
      width: m.originalWidth, height: m.originalHeight,
    }),
  }))));
}

function validate(job, row, responses, blocked) {
  assert.equal(row.workId, job.workId);
  assert.equal(row.width, job.width);
  Object.assign(row, {side: job.side, slug: job.slug, videoId: job.videoId, responses, blocked});
  for (const [i, slot] of row.slots.entries()) {
    const member = job.members[i];
    assert.equal(slot.memberId, member.memberId);
    if (slot.error) continue;
    const hits = responses.filter(r => r.src === member.src);
    const [timing] = slot.resources ?? [];
    if (slot.src !== member.src || slot.width !== member.width || slot.height !== member.height ||
        !(slot.cropError < 1) || slot.original) slot.error = '图源、解码或裁切不符';
    else if (hits.length !== 1 || hits[0].status !== 200 || hits[0].bytes !== member.bytes) {
      slot.error = '代理未收到唯一完整图片响应';
    } else if (slot.resources?.length !== 1 || !(timing.transferSize >= member.bytes) ||
               timing.encodedBodySize !== member.bytes) slot.error = '传输记录缺失、重复、命中缓存或字节不符';
  }
  row.ok = !row.error && !blocked.length && responses.length === job.members.length &&
    row.slots.length === job.members.length && row.slots.every(s => !s.error);
  return row;
}

function summary(rows, count) {
  const failures = rows.filter(r => !r.ok).map(r => ({
    side: r.side, width: r.width, workId: r.workId, error: r.error, blocked: r.blocked,
    slots: r.slots.filter(s => s.error).map(s => [s.memberId, s.error]),
  }));
  const byWidth = {};
  for (const width of widths) {
    const pages = rows.filter(r => r.width === width);
    if (pages.length !== 6 || pages.some(r => !r.ok)) continue;
    const pairs = [];
    for (const before of pages.filter(r => r.side === 'before')) {
      const after = pages.find(r => r.side === 'after' && r.workId === before.workId);
      const measure = row => {
        const timings = row.slots.map(slot => slot.resources[0]);
        return {transferBytes: sum(timings, 'transferSize'), encodedBodyBytes: sum(timings, 'encodedBodySize'),
          proxyBodyBytes: sum(row.responses, 'bytes'), maxCropError: Math.max(...row.slots.map(s => s.cropError))};
      };
      const changes = before.slots.filter((s, i) => {
        const now = after.slots[i];
        return s.memberId !== now.memberId || s.fit !== now.fit || s.box.some((n, j) => Math.abs(n - now.box[j]) > 1);
      });
      if (changes.length) {
        failures.push({width, workId: before.workId, error: '两端成员位置或画框尺寸不符', members: changes.map(s => s.memberId)});
      }
      pairs.push({slug: before.slug, videoId: before.videoId, workId: before.workId,
        positions: before.slots.length, before: measure(before), after: measure(after)});
    }
    const aggregate = side => {
      const ms = pairs.map(p => p[side]);
      return {transferBytes: sum(ms, 'transferBytes'), encodedBodyBytes: sum(ms, 'encodedBodyBytes'),
        proxyBodyBytes: sum(ms, 'proxyBodyBytes'), maxCropError: Math.max(...ms.map(m => m.maxCropError))};
    };
    const before = aggregate('before'), after = aggregate('after');
    byWidth[width] = {positions: sum(pairs, 'positions'), before, after,
      savedTransferBytes: before.transferBytes - after.transferBytes,
      reductionPercent: Number((100 * (1 - after.transferBytes / before.transferBytes)).toFixed(3)), pairs};
  }
  const status = failures.length ? 'failed' : rows.length === count ? 'passed' : 'running';
  return {status, pages: rows.length, total: count, byWidth, failures};
}

async function main() {
  const [before, after, directory, option] = process.argv.slice(2);
  assert(before && after && directory && (!option || option === '--prepare-only'),
    'node tests/browser/mv-preview-comparison.cjs http://127.0.0.1:8873 http://127.0.0.1:8901 输出目录 [--prepare-only]');
  const bases = {before: loopback(before), after: loopback(after)};
  const out = path.resolve(directory);
  assert(!fs.existsSync(path.join(out, 'summary.json')), '已有测量回执，请另选输出目录');
  const {checks, works, sessions} = await preflight(bases);
  const jobs = makeJobs(works);
  const plan = {checks, works, widths, height: 900, cache: 'no-store', openOriginal: false};
  save(path.join(out, 'targets.json'), plan);
  console.log(JSON.stringify({checks, pages: jobs.length, positionsPerBuildPerWidth: 14, out}));
  if (option) return;
  const rows = [];
  let active;
  const persist = () => {
    const result = summary(rows, jobs.length);
    save(path.join(out, 'summary.json'), result);
    return result;
  };
  const checkSession = async side => {
    const progress = await (await preview(bases[side], '/__qa/progress')).json();
    assert.equal(progress.session, sessions[side], '匿名服务已重启，请重新测量');
  };
  await start({
    title: '同版作品照片传输对照', run: walk, config: {jobs},
    async receive(message) {
      if (message.status === 'failed') {
        const failure = {...summary(rows, jobs.length), status: 'failed', error: message.error};
        save(path.join(out, 'summary.json'), failure);
        return failure;
      }
      if (message.finish) {
        assert.equal(rows.length, jobs.length);
        assert(!active);
        const result = persist();
        console.log(JSON.stringify(result));
        return result;
      }
      if (message.begin !== undefined) {
        const job = jobs[message.begin];
        assert(!active && job && rows.length === message.begin);
        await checkSession(job.side);
        active = {job, responses: [], blocked: []};
        return;
      }
      assert(active && message.index === rows.length && message.open === undefined);
      const {job, responses, blocked} = active;
      await checkSession(job.side);
      const row = validate(job, message.row, responses, blocked);
      save(path.join(out, 'pages', [job.width, job.side, job.slug].join('-') + '.json'), row);
      rows.push(row);
      active = null;
      persist();
      console.log([rows.length + '/' + jobs.length, row.side, row.width, row.slug, row.ok ? '通过' : '失败'].join(' '));
    },
    async route(context) {
      const batch = active;
      const {url, reply} = context;
      if (!batch) return reply('等待下一项', undefined, 409);
      const {job, responses, blocked} = batch;
      const src = url.pathname;
      if (job.members.some(m => m.original === src)) {
        blocked.push(src);
        return reply('禁止载入另一组的图片', undefined, 409);
      }
      const {body, type, status} = await appResponse(bases[job.side], context, {
        catalog: sanitized, observer: () => performance.setResourceTimingBufferSize?.(1000),
      });
      if (job.members.some(m => m.src === src)) responses.push({src, status, bytes: body.length});
      reply(body, type, status, 'no-store');
    },
  });
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = {makeJobs, validate, summary};
