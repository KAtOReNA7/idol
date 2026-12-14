// Read-only local audit. Render the catalog with empty scores, no private photos,
// and no network requests. Compare each batch against the approved public sheets.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {statSync} from 'node:fs';
import {compileFunction} from 'node:vm';
import path from 'node:path';
import {buildSync} from 'esbuild';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {preparePortraitPreviews, readPortraitInputs} from './prepare-portrait-previews.mjs';

import {previewBatches, positionKey as key, checkPosition, reviewSheet} from './portrait-preview-batches.mjs';
export {reviewSheet};

const require = createRequire(import.meta.url);
const {parse} = require('next/dist/compiled/node-html-parser');
const app = fileURLToPath(new URL('../', import.meta.url));
function catalogApi() {
  const entries = ['components/catalog/work-detail', 'components/public-access', 'lib/idol/fields',
    'lib/idol/values', 'lib/idol/reviewed-work-metadata', 'lib/idol/member-work-photo',
    'lib/idol/mv-recognition-edition', 'lib/idol/public-work-recognition', 'lib/idol/public-group-recognition'];
  const bundle = buildSync({
    stdin: {contents: entries.map(name => "export * from './" + name + "';").join('\n'), resolveDir: app, loader: 'tsx'},
    write: false, bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic',
    external: ['react', 'react/*', 'react-dom', 'react-dom/*'], loader: {'.css': 'empty'},
  });
  const mod = {exports: {}};
  compileFunction(bundle.outputFiles[0].text, ['module', 'exports', 'require'])(mod, mod.exports, require);
  return mod.exports;
}

function publicCatalog({F, asIds, asText, asUrl, applyReviewedWorkMetadata, videoId}) {
  const {tables} = require('../data/snapshot.json');
  const works = tables.works.records.map(({recordId: id, fields: f}) => applyReviewedWorkMetadata({
    id, name: asText(f[F.works.name]), song: asText(f[F.works.song]), groupIds: asIds(f[F.works.groups]),
    url: asUrl(f[F.works.url]), version: asText(f[F.works.version]), score: null, stageScore: null,
  })).filter(work => videoId(work.url));
  for (const w of require('../data/reviewed-editorial-work-imports.json')) {
    works.push({id: w.workId, name: w.group + ' · ' + w.song, song: w.song, groupIds: [w.groupId],
      url: 'https://youtu.be/' + w.videoId, version: w.version, score: null, stageScore: null});
  }
  const members = tables.members.records.map(({recordId: id, fields: f}) => ({
    id, name: asText(f[F.members.stageName]), stageName: asText(f[F.members.stageName]),
    groupIds: asIds(f[F.members.groups]), formerGroupIds: asIds(f[F.members.formerGroups]), photo: null,
  }));
  const ratings = tables.ratings.records.map(({fields: f}, i) => ({
    id: 'recSynthetic' + i, workIds: asIds(f[F.ratings.works]), memberIds: asIds(f[F.ratings.members]),
    score: null, stylingScore: null, note: '', memory: '', photo: null,
  }));
  return {works, members, ratings};
}

function selection(api, work, row) {
  const {workId, videoId, memberId} = row;
  if (row.页面入口 === '作品成员') {
    return api.memberWorkPhoto(work, memberId, null, false, api.mvRecognitionEdition);
  }
  const credit = row.页面入口 === '作品公开署名';
  const portraits = credit ? api.publicWorkRecognition(work) : api.publicGroupRecognitionForWork(work)?.portraits;
  const publicImage = portraits?.find(p => p.memberId === memberId);
  const edition = credit ? api.publicRecognitionEdition({workId, videoId, memberId}) : null;
  return {publicImage, edition, original: edition?.original ?? publicImage?.originalSrc ?? publicImage?.src};
}

export function reviewedPositions() {
  const api = catalogApi();
  const {works, members, ratings} = publicCatalog(api);
  const byWork = new Map(works.map(w => [w.id, w]));
  const positions = reviewSheet('binding-review.csv').map(row => {
    const work = byWork.get(row.workId);
    assert.equal(api.videoId(work?.url), row.videoId, row.workId);
    const selected = selection(api, work, row);
    const original = row.大图路径或URL === '同预览' ? row.预览路径 : row.大图路径或URL;
    assert.equal(selected?.original, original, [row.workId, row.memberId].join('/'));
    return {work, row, selected};
  });
  return {api, works, members, ratings, positions};
}

const sum = (rows, field) => rows.reduce((acc, row) => acc + row[field], 0);
const unique = (rows, field) => new Set(rows.map(row => row[field])).size;

function batchSummary(review, rows, files, positions) {
  const byWork = new Map();
  for (const {row} of positions) {
    const work = byWork.get(row.workId) ?? {slug: row.slug, title: row.作品, videoId: row.videoId, bytes: 0};
    work.bytes += Number(row.预览字节);
    byWork.set(row.workId, work);
  }
  const batches = {};
  for (const batch of review.batches) {
    const affected = rows.filter(row => review.positions.get(key(row)).cohort === batch.id);
    const targets = new Set(affected.map(row => row.after));
    const generated = files.filter(f => targets.has(f.file) && f.generate);
    const generatedBytes = sum(generated, 'bytes');
    assert.equal(generated.length, batch.generated, batch.id);
    if (batch.maxBytes) assert(generatedBytes <= batch.maxBytes, 'Exceeded preview budget ' + batch.id);
    for (const row of affected) byWork.get(row.workId).bytes += row.newBytes - row.oldBytes;
    const works = [...byWork.values()];
    batches[batch.id] = {
      positions: affected.length, works: unique(affected, 'workId'), groups: unique(affected, 'slug'),
      members: unique(affected, 'memberId'), sources: unique(affected, 'before'), previews: targets.size,
      generated: generated.length, generatedBytes, before: sum(affected, 'oldBytes'), after: sum(affected, 'newBytes'),
      allAfter: sum(works, 'bytes'), above5MiB: works.filter(w => w.bytes > 5 * 1048576).map(w => ({...w})),
    };
  }
  return batches;
}

async function audit() {
  const inputs = await readPortraitInputs();
  const {totals, rows: files} = await preparePortraitPreviews(inputs);
  const previews = new Map(files.flatMap(file => [file.src, ...file.aliases].map(src => [src, file])));
  const review = previewBatches();
  assert.deepEqual(new Set(previews.keys()), review.sources);
  const {api, works, members, ratings, positions} = reviewedPositions();
  const expected = new Map(positions.map(p => [key(p.row), p]));
  assert.equal(expected.size, positions.length);
  assert.equal(works.length, reviewSheet('binding-works.csv').length);
  const rows = [], retained = [];
  let allBefore = 0, allAfter = 0;
  for (const work of works) {
    const data = {mode: 'live', members, groups: [], works: [work], ratings: ratings.filter(r => r.workIds.includes(work.id))};
    const html = renderToStaticMarkup(React.createElement(api.PublicAccessProvider, {canEdit: false},
      React.createElement(api.WorkDetail, {work, data})));
    const tree = parse(html);
    for (const [i, item] of tree.querySelectorAll('[data-photo-member]').entries()) {
      const memberId = item.getAttribute('data-photo-member');
      const id = key({workId: work.id, videoId: api.videoId(work.url), memberId});
      assert(expected.has(id), 'Unexpected photo ' + id);
      const {row, selected} = expected.get(id);
      expected.delete(id);
      const before = row.预览路径, planned = previews.get(before);
      const img = item.querySelector('.mv-identity-frame img');
      const after = img?.getAttribute('src');
      assert.equal(after, planned?.file ?? before, id);
      assert.equal(item.querySelector('figcaption a')?.getAttribute('href'), row.图注来源, id);
      assert.equal(item.querySelector('figcaption')?.firstChild?.text, row.当前图注, id);
      assert.equal(i + 1, Number(row.图序), id);
      assert(!img.getAttribute('srcset') && !item.querySelector('source[srcset]'), id);
      const oldBytes = Number(row.预览字节);
      const newBytes = statSync(path.join(inputs.root, after)).size;
      allBefore += oldBytes;
      allAfter += newBytes;
      if (!planned) {
        assert.equal(newBytes, oldBytes, id);
        if (newBytes > 1048576) {
          assert.equal(row.slug, 'udtt', id);
          retained.push({slug: row.slug, title: row.作品, member: row.成员, bytes: newBytes});
        }
        continue;
      }
      const {width, height, sourceCrop: crop} = selected.publicImage;
      assert.equal(selected.original, before, id);
      assert.equal(item.querySelectorAll('.mv-identity-history').length, 0, id);
      assert.equal(inputs.sources.get(before).bytes, oldBytes, id);
      assert.equal(width + '×' + height, row.预览像素, id);
      if (crop) {
        assert(crop.x >= 0 && crop.y >= 0 && crop.x + crop.width <= width && crop.y + crop.height <= height, id);
      }
      const visibleWidth = planned.width * (crop?.width ?? width) / width;
      const visibleHeight = planned.height * (crop?.height ?? height) / height;
      assert(visibleWidth >= 480 && visibleHeight >= 640, 'Insufficient resolution ' + id);
      assert(review.positions.has(id), 'Unreviewed portrait ' + id);
      checkPosition(review.positions.get(id), {before, after, oldBytes, newBytes, width, height, crop,
        previewWidth: planned.width, previewHeight: planned.height, route: row.页面入口, sourceUrl: row.图注来源});
      rows.push({slug: row.slug, title: row.作品, workId: work.id, videoId: row.videoId, memberId, member: row.成员,
        route: row.页面入口, before, after, oldBytes, newBytes, width, height, crop, visibleWidth, visibleHeight,
        mode: planned.src !== before ? '同原件复用' : planned.generate ? '等比另存' : '沿用既有 WebP'});
    }
  }
  assert.equal(expected.size, 0, 'Missing catalog photos');
  assert.equal(unique(rows, 'before'), previews.size, 'Unused portrait previews');
  assert.equal(rows.length, review.positions.size, 'Missing reviewed portrait positions');
  const batches = batchSummary(review, rows, files, positions);
  assert.equal(Object.values(batches).at(-1).allAfter, allAfter);
  const summary = {catalog: works.length, checked: positions.length, changed: rows.length, groups: unique(rows, 'slug'),
    works: unique(rows, 'workId'), members: unique(rows, 'memberId'), sources: previews.size, previews: totals.unique,
    changedBefore: sum(rows, 'oldBytes'), changedAfter: sum(rows, 'newBytes'), allBefore, allAfter,
    pathsBefore: [...previews.keys()].reduce((n, src) => n + inputs.sources.get(src).bytes, 0), pathsAfter: totals.uniqueBytes,
    minVisibleWidth: Math.min(...rows.map(r => r.visibleWidth)), minVisibleHeight: Math.min(...rows.map(r => r.visibleHeight)),
    maxRatioError: Math.max(...files.map(r => r.ratioError)), maxRGBError: Math.max(...files.map(r => r.rgbError)),
    maxAlphaError: Math.max(...files.map(r => r.alphaError)), alphaChannels: files.filter(f => f.sourceAlpha).length,
    transparent: files.filter(f => f.hasTransparency).length, retained, batches};
  console.log(JSON.stringify(process.argv.includes('--details') ? {summary, files, rows} : summary));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await audit();
