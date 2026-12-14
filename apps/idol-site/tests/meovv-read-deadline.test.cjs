const assert=require('node:assert/strict');
const source=require('node:fs').readFileSync('components/candidate/meovv-design.tsx','utf8');
assert.match(source,/useCandidateCatalog\(content\.slug,\s*timelineHostOptions\)/);
assert.match(source,/onClick=\{\(\)=>timelineHostOptions\.onRetry\?timelineHostOptions\.onRetry\(\):window\.location\.reload\(\)\}>重新加载/);
require('./helpers/candidate-read-cases.cjs')('meovv');
