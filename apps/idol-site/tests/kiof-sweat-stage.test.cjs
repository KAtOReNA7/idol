const test = require('node:test');
const assert = require('node:assert/strict');
const { v186StageCatalog } = require('./helpers/v186-stage-catalog.cjs');
const { stages, statuses, supplements, inventory } = v186StageCatalog();
const source = require('../data/stage-videos.json');
const status = require('../data/stages/status.json');
const currentOptions = require('../data/stages/supplements.json');
const adoption = require('../data/stages/evidence/kiof-sweat-japanese-20261014.json');
const rid = 'rec28ldfRTrN03', vid = '6bIVPKhafSI';
const evidence = adoption.items[0];

// The Sites commit named by the original test was never part of this Git repo.
// The public research files independently identify the 477 older selections
// and the 614 research states, including the previously unbound Japanese work.
const prior = new Map();
for (const batch of [
  require('../data/stages/evidence/catalog-all-614-20261011-v2.json'),
  require('../data/stages/evidence/round2-increment-001-v3-formal.json'),
  require('../data/stages/evidence/round2-increment-002-formal.json'),
  require('../data/stages/evidence/round2-increment-003-formal-v2.json'),
  require('../data/stages/evidence/round2-increment-004-formal-v2.json'),
  require('../data/stages/evidence/round2-increment-005-formal-v2.json'),
  require('../data/stages/evidence/higher-five-formal.json'),
]) {
  for (const row of batch.items) {
    assert.ok(Date.parse(row.checkedAt) < Date.parse(evidence.checkedAt));
    if (row.expectedCurrentVideoId) assert.equal(prior.get(row.recordId).selectedVideoId, row.expectedCurrentVideoId);
    prior.set(row.recordId, row);
  }
}

test('only the previously unbound Japanese SWEAT work receives a new source', () => {
  assert.equal(adoption.items.length, 1);
  assert.equal(evidence.recordId, rid);
  assert.equal(evidence.selectedVideoId, vid);
  assert.equal(prior.get(rid).status, 'not_found');
  assert.equal(prior.get(rid).selected, null);
  const previous = [...prior.values()].filter(row => row.selected);
  assert.equal(previous.length, 477);
  assert.equal(Object.keys(stages).length, previous.length + 1);
  for (const { recordId, selected } of previous) {
    assert.equal(stages[recordId].videoId, selected.videoId, recordId);
    assert.equal(stages[recordId].scoreBinding.videoId, selected.videoId, recordId);
    assert.ok(Date.parse(stages[recordId].scoreBinding.initializedAt) < Date.parse(evidence.checkedAt), recordId);
  }
  assert.deepEqual(source[rid], stages[rid]);
  assert.equal(source[rid].videoId, vid);
  for (const cohort of [stages, source]) assert.equal(Object.values(cohort).filter(s => s.videoId === vid).length, 1);
});

test('formal Japanese source has exact current evidence and whole-video null-score binding', () => {
  const s = source[rid];
  assert.equal(s.sourceClass, 'official');
  assert.equal(s.completeness, 'full');
  assert.equal(s.platform, 'youtube');
  assert.deepEqual(s.scoreBinding, {videoId:vid, sourceKey:vid, initializedAt:'2026-10-14T15:26:22.394Z', initialScore:null});
  assert.equal(s.candidateCount, 1);
  assert.equal(s.selectionNote, '本次唯一已核合格候选');
  assert.equal(s.likes.value, 5104);
  assert.equal(s.likes.precision, 'exact');
  assert.equal(evidence.selected.durationSeconds, 240);
  assert.equal(evidence.selected.playability.playableInEmbed, true);
  assert.equal(evidence.selected.languageVersionEvidence.sourceMVVideoId, 'dsGK0HZZx1k');
  assert.equal(evidence.candidates[0].versionMatch, true);
  assert.doesNotMatch(s.typeNote, /云端|核验|未完整连续播放/);
  assert.match(evidence.selected.completenessEvidence, /not verified/);
});

test('existing Korean view-only alternative, every other research state and original inventory remain unchanged', () => {
  assert.equal(prior.size, 614);
  assert.deepEqual(new Set(Object.keys(statuses.works)), new Set(prior.keys()));
  assert.deepEqual(new Set(inventory.works.map(w => w.recordId)), new Set(prior.keys()));
  for (const [id, row] of prior) {
    if (id === rid) continue;
    // The original importer normalized group placeholders and froze BATTER UP.
    const expected = {
      status: row.status === 'insufficient_metadata' ? 'missing_song_identity' : row.status,
      reason: id === 'rec28ldfRTrArg' ? '固定来源已核验；保留原视频与评分绑定。' : row.reason,
      checkedAt: row.checkedAt,
    };
    assert.deepEqual(statuses.works[id], expected, id);
  }
  assert.deepEqual(statuses.works[rid], {status:'verified', reason:evidence.reason, checkedAt:evidence.checkedAt});
  assert.deepEqual(status.works[rid], statuses.works[rid]);
  assert.equal(inventory.works.find(w => w.recordId === rid).mv.videoId, 'dsGK0HZZx1k');
  assert.equal(evidence.retainedAlternativeVideoId, 'Iccsdu-GjSU');
  const [original] = supplements.works[rid].alternatives;
  assert.equal(original.sourceId, 'Iccsdu-GjSU');
  assert.equal(original.scorePolicy, 'view_only');
  assert.equal(original.version.match, 'different');
  assert.equal('scoreBinding' in original, false);
  assert.ok(Date.parse(original.checkedAt) < Date.parse(evidence.checkedAt));
  const [{ selection, ...retained }] = currentOptions.works[rid].alternatives;
  assert.equal(selection.occasion, 'unconfirmed');
  assert.deepEqual(retained, original);
});
