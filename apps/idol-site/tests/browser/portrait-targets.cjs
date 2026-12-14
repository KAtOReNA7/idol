'use strict';

// These are public image references only. Keep the fixture's rating keys,
// record order and all private fields out of the browser response.
const assert = require('node:assert/strict');
const rows = require('../../data/mv-public-media.json').portraits;
const editions = require('../../data/mv-recognition-editions.json');
const review = require('../fixtures/mv-editions-20261214.json');

module.exports = function portraitTargets() {
  const policies = new Map();
  const works = review.works.map(({slug, title, workId, videoId, ratings, series}) => {
    const edition = editions[series];
    const binding = edition.works.find(work => work.workId === workId && work.videoId === videoId);
    const allowed = new Set();
    const members = ratings.map(({memberId}) => {
      const photo = rows.find(row => row.memberId === memberId && row.videoId === videoId && row.workId === workId);
      assert.ok(photo && binding);
      const portrait = binding.memberIds.includes(memberId) && edition.portraits[memberId];
      const original = portrait ? portrait.original : photo.src;
      if (!original.startsWith('/artist/')) {
        assert.match(original, /^https:\/\/pbs\.twimg\.com\/media\/[\w-]+\.jpg\?name=orig$/);
        allowed.add(original.split('?')[0]);
      }
      const history = [];
      if (portrait?.previousEdition) history.push(portrait.previousEdition);
      if (portrait && ![original, portrait.previousEdition?.original].includes(photo.src)) {
        history.push({original:photo.src,sourceUrl:photo.sourceUrl});
      }
      assert.ok(history.every(item => item.original.startsWith('/artist/')));
      return {memberId, original, preview:portrait ? portrait.preview : null,
        label:portrait ? portrait.label ?? binding.label ?? edition.label : null,
        sourceUrl:portrait ? portrait.sourceUrl : photo.sourceUrl,
        history:history.map(({original,sourceUrl}) => ({original,sourceUrl}))};
    });
    if (allowed.size) policies.set(workId, "; img-src 'self' data: blob: " + Array.from(allowed).join(' '));
    return {slug,title,workId,members};
  });
  const xg = Object.values(require('../../data/xg-artist.json').memberVisuals).map(({sourceImageUrl})=>{
    assert.match(sourceImageUrl,/^https:\/\/shop\.xgalx\.com\/cdn\/shop\/files\/[\w-]+\.jpg\?v=\d+$/);
    return sourceImageUrl.split('?')[0];
  });
  assert.equal(new Set(xg).size,7);
  return {policies,works,xgPolicy:"; img-src 'self' data: blob: " + xg.join(' ')};
};
