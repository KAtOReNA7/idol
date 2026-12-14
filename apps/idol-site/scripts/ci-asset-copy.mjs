// Opt-in GitHub Actions build. Public URLs and normal Vite builds stay unchanged.
import childProcess from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deliverySources } from './asset-delivery-sources.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const input = path.resolve(root, 'public');
const target = path.resolve(root, 'dist/client');

function check(ok, reason) {
  if (!ok) throw Error('CI asset verification failed: ' + reason);
}
function safePath(name) {
  return typeof name === 'string' && /^(?:\/[-A-Za-z0-9_.]+)+$/.test(name)
    && name.slice(1).split('/').every(part => !part.endsWith('.')
      && !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part));
}
function read(name) {
  return JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));
}
function git(args) {
  return childProcess.execFileSync('git', args, {
    cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, windowsHide: true,
  });
}
function gitObjects(ref) {
  const tree = git(['ls-tree', '-r', '-z', ref, '--', 'public']);
  const objects = new Map();
  for (const line of tree.split('\0')) {
    const entry = /^100(?:644|755) blob ([a-f0-9]{40})\tpublic(\/.*)$/.exec(line);
    if (entry) objects.set(entry[2], entry[1]);
  }
  return objects;
}

function inventory() {
  const files = new Map(), names = new Set(), dirs = [];
  function walk(folder) {
    check(fs.lstatSync(folder).isDirectory(), 'invalid source directory ' + folder);
    for (const entry of fs.readdirSync(folder, {withFileTypes: true})) {
      const file = path.join(folder, entry.name);
      const name = '/' + path.relative(input, file).split(path.sep).join('/');
      check(!entry.isSymbolicLink() && !names.has(name.toLowerCase()), 'linked or ambiguous source ' + name);
      names.add(name.toLowerCase());
      if (entry.isDirectory()) {
        dirs.push(name);
        walk(file);
      } else {
        check(entry.isFile(), 'invalid source ' + name);
        files.set(name, file);
      }
    }
  }
  walk(input);
  return {files, dirs};
}

// Compare with the tables in this checkout, then check each remote asset
// against the actual Git blob at its table's immutable public reference.
function prepareCopy() {
  const {files, dirs} = inventory();
  const names = new Set(), remote = new Set();
  const policy = read('scripts/udtt-private-build-assets-manifest.json');
  const blocked = new Set([...policy.files, ...policy.retainedShared].map(r => r.path));
  const restricted = new Set(policy.files.map(r => r.sha256));
  blocked.add('/artist/udtt/batch-b-20261016/group.display.jpg');
  let bytes = 0;
  for (const [name] of deliverySources) {
    const fileName = 'data/' + name + '-asset-delivery.json';
    const table = read(fileName);
    const checkedIn = JSON.parse(git(['cat-file', 'blob', 'HEAD:apps/idol-site/' + fileName]));
    const accepted = new Map(checkedIn.assets.map(r => [r.path, r.delivery]));
    const ref = table.publicRef;
    check(typeof ref === 'string' && /^[a-f0-9]{40}$/.test(ref) && ref === checkedIn.publicRef &&
      table.baseUrl === 'https://raw.githubusercontent.com/KAtOReNA7/idol/' + ref + '/apps/idol-site/public',
      'unreviewed source ' + name);
    check(Array.isArray(table.assets) && table.assets.length > 0 && table.assets.length === accepted.size,
      'incomplete table ' + name);
    const objects = gitObjects(ref);
    for (const row of table.assets) {
      check(safePath(row?.path), 'unsafe path');
      check(!names.has(row.path.toLowerCase()), 'duplicate path ' + row.path);
      names.add(row.path.toLowerCase());
      check(row.delivery === 'local' || row.delivery === 'remote', 'unknown delivery ' + row.path);
      check(accepted.get(row.path) === row.delivery, 'changed delivery membership ' + row.path);
      check(Number.isSafeInteger(row.bytes) && row.bytes > 0 && /^[a-f0-9]{64}$/.test(row.sha256),
        'invalid size or digest ' + row.path);
      const file = files.get(row.path);
      check(file && fs.lstatSync(file).isFile(), 'missing or linked source ' + row.path);
      const data = fs.readFileSync(file);
      check(data.length === row.bytes && createHash('sha256').update(data).digest('hex') === row.sha256,
        'source mismatch ' + row.path);
      if (row.delivery === 'local') continue;
      check(!blocked.has(row.path) && !restricted.has(row.sha256), 'protected path ' + row.path);
      const blob = createHash('sha1').update('blob ' + data.length + '\0').update(data).digest('hex');
      check(objects.get(row.path) === blob, 'Git source mismatch ' + row.path);
      bytes += row.bytes;
      remote.add(row.path);
    }
  }
  return {files, dirs, remote, bytes};
}

function copyPublic({files, dirs, remote, bytes}, report) {
  for (const name of dirs) {
    const dest = path.join(target, name);
    if (!fs.existsSync(dest)) fs.mkdirSync(dest);
    check(fs.lstatSync(dest).isDirectory(), 'invalid output directory ' + name);
  }
  for (const name of files.keys()) {
    check(!fs.lstatSync(path.join(target, name), {throwIfNoEntry: false}), 'asset output collision ' + name);
  }
  for (const [name, file] of files) {
    if (!remote.has(name)) fs.copyFileSync(file, path.join(target, name), fs.constants.COPYFILE_EXCL);
  }
  report('[ci-assets] verified ' + remote.size + ' originals (' + bytes + ' bytes), copied ' +
    (files.size - remote.size) + ' public files');
}

export function ciAssetCopy(report = console.log) {
  return {
    name: 'idol-ci-verified-assets',
    applyToEnvironment: env => env.name === 'client',
    buildStart() {
      const config = this.environment.config;
      check(path.resolve(config.publicDir) === input && !config.build.copyPublicDir,
        'unexpected public directory or Vite copy mode');
    },
    writeBundle(output) {
      check(output.dir && path.resolve(output.dir) === target && fs.lstatSync(target).isDirectory(),
        'unexpected output directory');
      copyPublic(prepareCopy(), report);
    },
  };
}
