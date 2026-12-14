const assert=require('node:assert/strict');
const source=require('node:fs').readFileSync('components/candidate/loona-design.tsx','utf8');
assert.match(source,/useCandidateCatalog\('loona',\s*options\)/);
assert.ok(source.includes('options.onRetry ? options.onRetry() : window.location.reload()'));
require('./helpers/candidate-read-cases.cjs')('loona');
