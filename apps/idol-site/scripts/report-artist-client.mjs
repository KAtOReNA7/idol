// After npm run build: node scripts/report-artist-client.mjs [app directory]
// Static JavaScript only. Per-file gzip is a comparison metric, not network timing.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import ts from 'typescript';

const root = path.resolve(process.argv[2] ?? fileURLToPath(new URL('../', import.meta.url)));
const read = file => readFileSync(path.join(root, file), 'utf8');
const manifest = JSON.parse(read('dist/client/.vite/manifest.json'));
const references = JSON.parse(read('dist/client/.vite/vinext-client-reference-sources.json'));
const server = JSON.parse(read('dist/server/__vite_rsc_assets_manifest.js')
  .replace(/^export\s+default\s+/, '').replace(/;\s*$/, ''));
const keyFor = new Map(Object.entries(manifest).map(([key, row]) => [row.file, key]));
const sizes = new Map();
const bootstrap = 'virtual:vinext-app-browser-entry';

function filesFor(entries) {
  const files = new Set();
  function visit(key) {
    assert.ok(manifest[key], 'Missing build entry ' + key);
    const {file, imports} = manifest[key];
    if (files.has(file)) return;
    assert.ok(file.endsWith('.js'), file);
    files.add(file);
    imports?.forEach(visit);
  }
  entries.forEach(visit);
  return files;
}

// Cross-check every client reference against the preload list emitted for SSR.
function verify(entries, preloads) {
  const expected = new Set(preloads.map(file => file.replace(/^\//, '')));
  assert.deepEqual(filesFor(entries), expected, entries.join(', '));
}
verify([bootstrap], server.clientEntryDeps.js);
for (const file of Object.values(references)) {
  const key = keyFor.get(file);
  const id = key?.match(/^virtual:vinext-client-reference-module\/([^/]+)\//)?.[1];
  assert.ok(id && server.clientReferenceDeps[id], 'Unknown client reference ' + file);
  verify([bootstrap, key], server.clientReferenceDeps[id].js);
}

function measure(entries) {
  const files = filesFor(entries);
  let bytes = 0, gzipBytes = 0;
  for (const file of files) {
    if (!sizes.has(file)) {
      const data = readFileSync(path.join(root, 'dist/client', file));
      sizes.set(file, {bytes: data.length, gzipBytes: gzipSync(data, {level: 6}).length});
    }
    const size = sizes.get(file);
    bytes += size.bytes;
    gzipBytes += size.gzipBytes;
  }
  return {js: files.size, bytes, gzipBytes};
}

function importsOf(route) {
  const doc = ts.createSourceFile(route, read(route), ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);
  const imports = doc.statements.filter(node => ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly)
    .map(node => node.moduleSpecifier.text)
    .map(source => source.startsWith('.') ? path.posix.join(path.posix.dirname(route), source) : source.replace(/^@\//, ''));
  return {imports, entries: imports.map(source => references[source + '.tsx'] ?? references[source + '.ts'])
    .filter(Boolean).map(file => keyFor.get(file))};
}

const layout = [bootstrap, ...importsOf('app/layout.tsx').entries];
const artistLayout = [...layout, ...importsOf('app/artists/layout.tsx').entries];
const recognition = importsOf('components/artist-recognition.tsx').entries;
function summarize(entries, shared) {
  assert.ok(entries.length, 'Missing page component');
  return {direct: measure(entries), withLayout: measure([...shared, ...entries])};
}
const pages = {};
for (const {slug} of JSON.parse(read('data/artist-timeline-registry.json'))) {
  const {entries, imports} = importsOf('app/artists/' + slug + '/page.tsx');
  // Include the declared server wrapper's client provider in the layout estimate.
  const wrapped = imports.includes('components/artist-recognition');
  pages[slug] = summarize(entries, wrapped ? [...artistLayout, ...recognition] : artistLayout);
}
const home = keyFor.get(references['app/page.tsx']);
const main = {
  home: summarize([home], layout),
  work: summarize([home, 'components/catalog/work-detail.tsx'], layout),
  member: summarize([home, 'components/catalog/member-detail.tsx'], layout),
};
console.log(JSON.stringify({gzipLevel: 6, verifiedReferences: Object.keys(references).length, main, pages}, null, 2));
