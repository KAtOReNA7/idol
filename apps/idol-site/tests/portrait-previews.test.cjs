'use strict';
const {test, before} = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const sharp = require('sharp');
const {imageSize} = require('image-size');
const {parseHTML} = require('linkedom');
const {act, createElement: h} = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const {previewBatches, positionKey, reviewSheet, checkPosition} = require('../scripts/portrait-preview-batches.mjs');
const browserTargets = require('./browser/mv-preview-targets.cjs');
const {MvIdentityPhoto, PublicCreditRecognitionPhoto, MemberWorkIdentityPhoto, publicPortraitCard} =
  require('./helpers/image-dependency-loader.cjs').imageDependency('@/components/mv-identity-photo');

let inputs, prepare, candidates, changed, catalog, review;
before(async () => {
  const {readPortraitInputs, preparePortraitPreviews} = await import('../scripts/prepare-portrait-previews.mjs');
  const {reviewedPositions} = await import('../scripts/audit-portrait-previews.mjs');
  prepare = preparePortraitPreviews;
  inputs = await readPortraitInputs();
  review = previewBatches();
  candidates = review.batches.flatMap(batch => batch.candidates);
  catalog = reviewedPositions();
  changed = catalog.positions.filter(({row}) => Object.hasOwn(inputs.plan, row.预览路径));
});

test('approved full-frame previews cover the reviewed crops, preserve source bindings and exclude UDTT', () => {
  const {root, plan, sources, restricted} = inputs;
  const banned = new Set(restricted.flatMap(file => [file.path, file.sha256]));
  const generated = new Set(), owners = new Map(), previews = new Map();
  assert.deepEqual(Object.keys(plan).sort(), candidates.map(r => r.原文件路径).sort());
  assert.deepEqual(new Set(changed.map(p => positionKey(p.row))), new Set(review.positions.keys()));
  for (const record of candidates) {
    const src = record.原文件路径, entry = plan[src], alias = record.同字节另一路径参照;
    const source = sources.get(src);
    assert.equal(source.delivery, 'remote');
    assert(!banned.has(src) && !banned.has(source.sha256));
    assert.doesNotMatch(src, /udtt/i);
    assert.equal(fs.statSync(path.join(root, src)).size, source.bytes);
    const minimum = [Number(record.保留全幅最小参考宽), Number(record.保留全幅最小参考高)];
    const target = '/artist/portrait-previews/' + path.posix.basename(alias || src) + '.webp';
    let file;
    if (Array.isArray(entry)) {
      assert.deepEqual(entry, minimum, src);
      generated.add(target);
      file = target;
    } else if (alias) {
      assert.equal(source.sha256, sources.get(alias).sha256);
      assert.equal(entry, target);
      file = entry;
    } else {
      assert.equal(entry, record.现成候选, src);
      const existing = sources.get(entry);
      assert.equal(existing.delivery, 'remote');
      assert(!banned.has(entry) && !banned.has(existing.sha256));
      file = entry;
    }
    assert.equal(publicPortraitCard(src).src, file);
    assert(!owners.has(file) || owners.get(file) === record.memberId, file);
    owners.set(file, record.memberId);
    const buffer = fs.readFileSync(path.join(root, file));
    const {width, height, type} = imageSize(buffer);
    const [w, h] = record.原像素.split('×').map(Number);
    assert.equal(type, 'webp');
    assert(width >= minimum[0] && height >= minimum[1] && width <= w && height <= h, file);
    assert(Math.abs(width * h - height * w) / Math.max(w, h) <= 1, file);
    assert(buffer.length < source.bytes, file);
    previews.set(src, {file, width, height, bytes: buffer.length});
  }
  const directory = '/artist/portrait-previews/';
  assert.deepEqual(new Set(fs.readdirSync(path.join(root, directory)).map(file => directory + file)), generated);
  assert.deepEqual(new Set(owners.keys()), review.files);
  for (const batch of review.batches) {
    const generatedFiles = batch.candidates.filter(c => Array.isArray(plan[c.原文件路径]));
    assert.equal(generatedFiles.length, batch.generated, batch.id);
    const bytes = generatedFiles.reduce((total, c) => total + previews.get(c.原文件路径).bytes, 0);
    if (batch.maxBytes) assert(bytes <= batch.maxBytes, batch.id);
  }
  for (const {row, selected} of changed) {
    const src = row.预览路径;
    const {width, height, sourceCrop: crop} = selected.publicImage;
    const preview = previews.get(src);
    checkPosition(review.positions.get(positionKey(row)), {before: src, after: preview.file, width, height, crop,
      sourceUrl: row.图注来源, route: row.页面入口, oldBytes: sources.get(src).bytes, newBytes: preview.bytes,
      previewWidth: preview.width, previewHeight: preview.height});
    assert.equal(selected.original, src);
    assert.equal(owners.get(preview.file), row.memberId);
    assert.equal(width + '×' + height, row.预览像素);
    assert(preview.width * (crop?.width ?? width) / width >= 480, src);
    assert(preview.height * (crop?.height ?? height) / height >= 640, src);
    if (row.页面入口 === '作品成员') assert.equal(selected.src, preview.file);
  }
  for (const src of ['/api/media?table=ratings', '__proto__', 'constructor', ...restricted.map(r => r.path)]) {
    assert.equal(publicPortraitCard(src), null, src);
  }
});

test('batch two covers only the post-batch-one pages over 5 MiB and reuse of those same originals', () => {
  const first = previewBatches('first'), second = previewBatches('second');
  const works = new Map();
  for (const {row} of catalog.positions) {
    const item = works.get(row.workId) ?? {slug: row.slug, before: 0, after: 0, originals: new Set()};
    const id = positionKey(row);
    const retained = first.positions.get(id);
    const originalBytes = Number(retained?.预览字节 ?? row.预览字节);
    item.before += originalBytes;
    item.after += Number(second.positions.get(id)?.预览字节 ?? originalBytes);
    if (!retained) item.originals.add(row.预览路径);
    works.set(row.workId, item);
  }
  const heavy = [...works.values()].filter(w => w.before > 5 * 1048576 && w.slug !== 'udtt');
  assert.equal(heavy.length, 8);
  assert.deepEqual(new Set(heavy.flatMap(w => [...w.originals])), second.sources);
  const report = reviewSheet('preview-works-2.csv');
  assert.deepEqual(new Set(report.map(w => w.workId)), new Set([...second.positions.values()].map(w => w.workId)));
  for (const row of report) {
    const work = works.get(row.workId);
    assert.equal(Number(row.首批后全页字节), work.before, row.作品);
    assert.equal(Number(row.两批后全页字节), work.after, row.作品);
    assert(work.after < work.before && work.after <= 5 * 1048576, row.作品);
  }
  assert.deepEqual([...works.values()].filter(w => w.after > 5 * 1048576).map(w => w.slug), ['udtt']);
});

test('browser checks keep the original comparison, isolate batches on a shared page and reject missing targets', () => {
  const first = browserTargets(catalog, {cohort: 'first'});
  const second = browserTargets(catalog, {cohort: 'second'});
  const all = browserTargets(catalog);
  const summarize = works => [works.length, works.flatMap(w => w.members).length,
    works.find(w => w.videoId === 'pTycfmVzdl8').members.length];
  assert.deepEqual(summarize(first), [199, 628, 2]);
  assert.deepEqual(summarize(second), [18, 181, 22]);
  assert.deepEqual(summarize(all), [new Set([...review.positions.values()].map(w => w.workId)).size, review.positions.size, 24]);
  assert.deepEqual(first.slice(0, 3), all.slice(0, 3));
  assert.deepEqual(first.slice(0, 3).map(w => [w.videoId, w.members.length]),
    [['924WxkHMdxU', 4], ['negtrQu5mTA', 5], ['peoZYyEvY-k', 5]]);
  assert.deepEqual(second.slice(0, 3).map(w => [w.videoId, w.members.length]),
    [['6q8UMVXhXsE', 24], ['lLug6h74acE', 11], ['b8yjHGQ4hA4', 6]]);
  assert.equal(all.flatMap(w => w.members).filter(m => m.lightbox).length, 6);
  assert.throws(() => browserTargets(catalog, {cohort: 'unknown'}), /未知预览批次/);
  const withoutOne = catalog.works.filter(w => w.id !== second[0].workId);
  assert.throws(() => browserTargets({...catalog, works: withoutOne}, {cohort: 'second'}), /匿名目录缺少预览位置/);
});

test('works, credits and group references open the original, with the same crop in member views', t => {
  const {window} = parseHTML('<html><body><main></main></body></html>');
  const {document} = window;
  const prior = [global.window, global.document, global.IS_REACT_ACT_ENVIRONMENT, global.getComputedStyle];
  Object.assign(global, {window, document, IS_REACT_ACT_ENVIRONMENT: true, getComputedStyle: () => ({})});
  document.body.style.getPropertyPriority = () => '';
  window.HTMLElement.prototype.getClientRects ??= () => [];
  const root = require('react-dom/client').createRoot(document.querySelector('main'));
  t.after(() => {
    try { act(() => root.unmount()); }
    finally { [global.window, global.document, global.IS_REACT_ACT_ENVIRONMENT, global.getComputedStyle] = prior; }
  });
  for (const {row, work, selected} of changed) {
    const src = row.预览路径;
    const props = {work, memberId: row.memberId, label: row.成员};
    const member = row.页面入口 === '作品成员';
    const preview = publicPortraitCard(src).src;
    if (member) {
      const profile = renderToStaticMarkup(h(MvIdentityPhoto, {...props, profilePortrait: true}));
      assert(profile.includes('href="' + src + '"') && profile.includes('src="' + preview + '"'), src);
      assert(!profile.includes('src="' + src + '"'), src);
    }
    const component = member ? h(MvIdentityPhoto, props) : h(PublicCreditRecognitionPhoto, {...props, reference: selected.publicImage});
    act(() => root.render(component));
    assert.equal(document.querySelector('.mv-identity-frame img').getAttribute('src'), preview);
    assert.equal(document.querySelector('[role=dialog]'), null);
    act(() => document.querySelector('button.mv-identity-frame').click());
    assert.equal(document.querySelector('[role=dialog] img').getAttribute('src'), src);
    act(() => document.querySelector('.photo-lightbox-close').click());
    assert.equal(document.querySelector('[role=dialog]'), null);
    if (member) {
      let opened;
      act(() => root.render(h(MemberWorkIdentityPhoto, {...props, live: false, className: 'member',
        onOpen: image => { opened = image.src; }})));
      const crop = selected.publicImage.sourceCrop;
      const expected = crop ? [crop.x, crop.y, crop.width, crop.height].join(',') : null;
      assert.equal(document.querySelector('[data-identity-crop]')?.getAttribute('data-identity-crop') ?? null, expected);
      assert.equal(document.querySelector('.member img').getAttribute('src'), preview);
      act(() => document.querySelector('button.member').click());
      assert.equal(opened, src);
    }
  }
  assert.equal(new Set(changed.map(item => item.row.页面入口)).size, 3);
});

test('isolated creation is idempotent and rejects wrong images, broken reuses and restricted copies', async t => {
  const temp = path.resolve(os.tmpdir());
  const root = fs.mkdtempSync(path.join(temp, 'idol-preview-test-'));
  t.after(() => {
    assert.equal(path.dirname(fs.realpathSync(root)), fs.realpathSync(temp));
    assert(path.basename(root).startsWith('idol-preview-test-'));
    fs.rmSync(root, {recursive: true, force: true});
  });
  const src = '/artist/source.png', alias = '/artist/copy.png';
  const dest = '/artist/portrait-previews/source.png.webp';
  const local = file => path.join(root, file);
  const plan = {[src]: [48, 64], [alias]: dest};
  const sources = new Map();
  const run = (changes = {}, write = false) => prepare({root, plan, sources, restricted: [], ...changes}, {write});
  const record = (file, raw) => ({path: file, bytes: raw.length, delivery: 'remote',
    sha256: createHash('sha256').update(raw).digest('hex')});
  const sample = async (swap = false) => {
    const data = Buffer.alloc(96 * 128 * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = swap ? 25 : 223;
      data[i + 1] = (i / 4) % 126;
      data[i + 2] = swap ? 223 : 25;
      data[i + 3] = i < data.length / 4 ? 0 : 255;
    }
    return sharp(data, {raw: {width: 96, height: 128, channels: 4}}).png({compressionLevel: 0}).toBuffer();
  };
  const raw = await sample();
  fs.mkdirSync(local('/artist'));
  for (const file of [src, alias]) {
    sources.set(file, record(file, raw));
    fs.writeFileSync(local(file), raw);
  }
  const originalTimes = [src, alias].map(file => fs.statSync(local(file), {bigint: true}).mtimeNs);
  await assert.rejects(run(), {code: 'ENOENT'});
  assert(!fs.existsSync(local(dest)));
  const first = await run({}, true);
  assert.equal(first.totals.created, 1);
  assert.equal(first.rows[0].hasTransparency, true);
  const preview = fs.readFileSync(local(dest));
  const stamp = fs.statSync(local(dest), {bigint: true}).mtimeNs;
  assert.equal((await run({}, true)).totals.created, 0);
  assert.equal(fs.statSync(local(dest), {bigint: true}).mtimeNs, stamp);
  assert.deepEqual(fs.readFileSync(local(dest)), preview);
  for (const file of [src, alias]) assert.deepEqual(fs.readFileSync(local(file)), raw);
  assert.deepEqual([src, alias].map(file => fs.statSync(local(file), {bigint: true}).mtimeNs), originalTimes);

  const wrong = await sample(true);
  for (const [buffer, reason] of [
    [await sharp(wrong).resize(48, 64).webp().toBuffer(), /differs from original/],
    [await sharp(raw).resize(48, 64).flatten().webp().toBuffer(), /transparency/],
    [await sharp(raw).resize(48, 66).webp().toBuffer(), /Invalid preview/],
    [await sharp(raw).resize(30, 40).webp().toBuffer(), /Invalid preview/],
  ]) {
    fs.writeFileSync(local(dest), buffer);
    await assert.rejects(run({}, true), reason);
    assert.deepEqual(fs.readFileSync(local(dest)), buffer, 'invalid previews must not be silently overwritten');
  }
  fs.writeFileSync(local(dest), preview);
  fs.writeFileSync(local(alias), wrong);
  await assert.rejects(run(), /delivery manifest/);
  sources.set(alias, record(alias, wrong));
  await assert.rejects(run(), /Nonidentical originals/);
  await assert.rejects(run({restricted: [{path: '/other', sha256: sources.get(src).sha256}]}), /Unexpected source/);
  const blocked = '/artist/UDTT-original.png';
  sources.set(blocked, record(blocked, raw));
  await assert.rejects(run({plan: {[blocked]: [48, 64]}}), /Unexpected source/);
  const existing = '/artist/approved.webp';
  const large = await sharp(raw).resize(600, 800).png({compressionLevel: 0}).toBuffer();
  const approved = await sharp(large).resize(480, 640).webp().toBuffer();
  fs.writeFileSync(local(src), large);
  sources.set(src, record(src, large));
  sources.set(existing, record(existing, approved));
  const reuse = {plan: {[src]: existing}};
  await assert.rejects(run(reuse, true), {code: 'ENOENT'});
  assert(!fs.existsSync(local(existing)), 'reused deliveries cannot be synthesized');
  fs.writeFileSync(local(existing), wrong);
  await assert.rejects(run(reuse), /delivery manifest/);
  fs.writeFileSync(local(existing), approved);
  assert.equal((await run(reuse)).totals.reused, 1);
  await assert.rejects(run({...reuse, restricted: [sources.get(existing)]}), /Unapproved existing preview/);
  const misplaced = await sharp(wrong).resize(480, 640).webp().toBuffer();
  fs.writeFileSync(local(existing), misplaced);
  sources.set(existing, record(existing, misplaced));
  await assert.rejects(run(reuse), /differs from original/);
});
