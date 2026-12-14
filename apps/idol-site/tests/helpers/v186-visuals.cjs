'use strict';
// This is the first exact Sites import. Verify the 2026-10-16 adoption in its
// own edition. Later captions and higher-resolution replacements are checked
// against today's index separately, never copied back into the old manifest.
const {execFileSync} = require('node:child_process');
const {resolve} = require('node:path');
const edition = 'f24075fc98893793e82adbc92cadc9e58257728f';
const root = resolve(__dirname, '../..');
const cache = new Map();
function atImport(file) {
  if (!/^data\/[a-z0-9-]+\.json$/.test(file)) throw Error('Unknown visual data path');
  if (!cache.has(file)) cache.set(file, JSON.parse(execFileSync('git',
    ['show', edition + ':apps/idol-site/' + file], {cwd:root,maxBuffer:8*1024*1024})));
  return structuredClone(cache.get(file));
}
module.exports = {atImport};
