// Keep each approved set independently reproducible. Counts alone cannot catch
// the wrong work, video, member, crop or original being substituted.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const evidence = fileURLToPath(new URL('../../../docs/codex/evidence/20261214-portraits/', import.meta.url));
const releases = [
  {id: 'first', suffix: '', works: 199, positions: 628, sources: 396, previews: 391, generated: 374},
  {id: 'second', suffix: '-2', works: 18, positions: 181, sources: 69, previews: 69, generated: 58, maxBytes: 5.5 * 1048576},
];

export function reviewSheet(file) {
  // The fixed review sheets have one record per line. Some song titles and URLs contain commas.
  const lines = readFileSync(path.join(evidence, file), 'utf8').trim().split(/\r?\n/);
  const columns = lines.shift().split(',');
  return lines.map(line => {
    const cells = line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
    assert.equal(cells.length, columns.length, file);
    return Object.fromEntries(cells.map((cell, i) => [columns[i], cell.replace(/^"|"$/g, '').replaceAll('""', '"')]));
  });
}

export const positionKey = row => [row.workId, row.videoId, row.memberId].join('/');

export function previewBatches(cohort = 'all') {
  const batches = releases.filter(b => cohort === 'all' || cohort === b.id).map(b => ({...b}));
  assert(batches.length, '未知预览批次 ' + cohort);
  const positions = new Map(), sources = new Set(), files = new Set();
  for (const b of batches) {
    const candidates = reviewSheet('binding-lightweight' + b.suffix + '.csv');
    b.candidates = candidates;
    const rows = reviewSheet('preview-review' + b.suffix + '.csv');
    const originals = new Set(rows.map(row => row.原图路径));
    const paths = new Set(rows.map(row => row.预览路径));
    assert.equal(rows.length, b.positions, b.id);
    assert.equal(new Set(rows.map(row => row.workId)).size, b.works, b.id);
    assert.equal(originals.size, b.sources, b.id);
    assert.equal(paths.size, b.previews, b.id);
    assert.equal(candidates.length, b.sources, b.id);
    assert.deepEqual(new Set(candidates.map(r => r.原文件路径)), originals, b.id);
    assert.equal([...paths].filter(p => p.startsWith('/artist/portrait-previews/')).length, b.generated, b.id);
    for (const original of originals) {
      assert(!sources.has(original), '同一原图重复入批 ' + original);
      sources.add(original);
    }
    for (const file of paths) files.add(file);
    for (const row of rows) {
      const key = positionKey(row);
      assert(!positions.has(key), '同一位置重复入批 ' + key);
      positions.set(key, {...row, cohort: b.id});
    }
  }
  return {batches, positions, sources, files};
}

export function checkPosition(expected, actual) {
  const id = positionKey(expected);
  const crop = actual.crop;
  assert.equal(actual.before, expected.原图路径, id);
  assert.equal(actual.after, expected.预览路径, id);
  assert.equal(actual.route, expected.入口, id);
  assert.equal(actual.sourceUrl, expected.图注来源, id);
  assert.equal(actual.oldBytes, Number(expected.原图字节), id);
  assert.equal(actual.newBytes, Number(expected.预览字节), id);
  assert.equal(actual.width + '×' + actual.height, expected.原图像素, id);
  assert.equal(actual.previewWidth + '×' + actual.previewHeight, expected.预览像素, id);
  assert.equal(crop ? [crop.x, crop.y, crop.width, crop.height].join(' ') : '未指定选区', expected.选区左上宽高, id);
}
