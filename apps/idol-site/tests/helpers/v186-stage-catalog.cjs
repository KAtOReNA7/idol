'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const manifest = require('../../../../docs/codex/SOURCE-MANIFEST.json');
const { beforePostV200Stages, beforePostV200StageStatuses } = require('./post-v200-stages.cjs');
const beforeHeyGabbyReview = require('./heygabby-review-baseline.cjs');
const initial = require('../../data/stages/evidence/catalog-all-614-20261011-v2.json');
const four = require('../../../../docs/codex/evidence/20261027-category-resolution/stages/formal-four-adoption.json');
const viewing = require('../../../../docs/codex/evidence/20261027-category-resolution/stages/viewing-supplements-adoption.json');
const practices = require('../../../../docs/codex/evidence/20261028-stage-fill/adoption.json');
const replacements = require('../../../../docs/codex/evidence/20261028-continuous/stage-replacement-adoption.json');
const corrections = require('../../../../docs/codex/evidence/20261028-continuation/editorial-corrections.json');
const newOptions = require('../../../../docs/codex/evidence/20261028-continuous/stage-viewing-adoption.json');

function checkedArchive(path, data) {
  const entry = manifest.files.find(file => file.path === path);
  const bytes = Buffer.from(JSON.stringify(data, null, 2) + '\n');
  assert.equal(bytes.length, entry.bytes, path);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256, path);
  return data;
}

// Recover the independent Sites handoff, also in shallow checkouts. All edits
// below happen on clones. The four outputs must match the original file bytes.
function v186StageCatalog() {
  const stages = beforePostV200Stages(require('../../data/stage-videos.json'));
  const statuses = beforePostV200StageStatuses(require('../../data/stages/status.json'));
  for (const item of replacements.items) {
    assert.equal(stages[item.recordId].videoId, item.newVideoId);
    stages[item.recordId] = structuredClone(item.before);
    statuses.works[item.recordId] = structuredClone(item.beforeStatus);
  }
  for (const { recordId, videoId } of [...four.items, ...practices.items]) {
    assert.equal(stages[recordId].videoId, videoId);
    assert.equal(statuses.works[recordId].status, 'verified');
    delete stages[recordId];
    const { status, reason, checkedAt } = initial.items.find(row => row.recordId === recordId);
    statuses.works[recordId] = { status, reason, checkedAt };
  }
  Object.assign(statuses, four.preservation.statusHeader);

  const supplements = beforeHeyGabbyReview(require('../../data/stages/supplements.json'));
  for (const { workId } of newOptions.adopted) {
    assert.equal(Object.hasOwn(newOptions.oldRows, workId), false);
    delete supplements.works[workId];
  }
  assert.equal(supplements.reviewedInputFiles.pop(), '20261028-continuous/stage-replacements-normalized.json');
  for (const row of Object.values(supplements.works)) {
    row.alternatives = row.alternatives.filter(a => a.sourceId !== corrections.newViewOnlyCandidate.sourceId);
    for (const a of [...row.alternatives, ...(row.watchLeads ?? [])]) delete a.selection;
  }
  for (const { workId, sourceId, before, after } of corrections.corrections) {
    const alternatives = supplements.works[workId].alternatives;
    const index = alternatives.findIndex(a => a.sourceId === sourceId);
    assert.deepEqual(alternatives[index], after);
    alternatives[index] = structuredClone(before);
  }
  for (const { workId, videoId } of viewing.adopted) {
    assert.equal(supplements.works[workId].alternatives.pop().sourceId, videoId);
  }
  supplements.updatedAt = require('../../data/stages/evidence/final58-search-reviews-v4.json').updatedAt;
  return {
    stages: checkedArchive('data/stage-videos.json', stages),
    statuses: checkedArchive('data/stages/status.json', statuses),
    supplements: checkedArchive('data/stages/supplements.json', supplements),
    inventory: checkedArchive('data/stages/inventory.json', require('../../data/stages/inventory.json')),
  };
}

module.exports = { v186StageCatalog };
