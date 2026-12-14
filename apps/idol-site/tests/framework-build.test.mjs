import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {test} from 'node:test';

// Exercise argument forwarding in a clean checkout without building the main app
// or requiring a Linux shell on developer machines.
function runner(t, profile) {
  const root = mkdtempSync(path.join(tmpdir(), 'idol-framework-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  function put(file, data) {
    const target = path.join(root, file);
    mkdirSync(path.dirname(target), {recursive: true});
    writeFileSync(target, data);
  }
  if (profile) put('.sites-runtime/execution-profile.json', JSON.stringify({executionProfile: profile}));
  mkdirSync(path.join(root, 'scripts'));
  for (const script of ['run-framework.mjs', 'execution-profile.mjs']) {
    copyFileSync(new URL('../scripts/' + script, import.meta.url), path.join(root, 'scripts', script));
  }
  for (const [tool, file] of [['vite', 'vite/bin/vite.js'], ['vinext', 'vinext/dist/cli.js']]) {
    put('node_modules/' + file, 'console.log(JSON.stringify({tool: "' + tool + '", args: process.argv.slice(2), timeout: process.env.SITES_BUILD_TIMEOUT}));');
  }
  put('capture-shell.mjs', [
    'import child from "node:child_process";',
    'import {syncBuiltinESMExports} from "node:module";',
    'child.spawnSync = (tool, args) => {',
    '  console.log(JSON.stringify({tool, args, timeout: process.env.SITES_BUILD_TIMEOUT}));',
    '  return {status: 0};',
    '};',
    'syncBuiltinESMExports();',
  ].join('\n'));
  return (...args) => {
    const result = spawnSync(process.execPath, ['--import', './capture-shell.mjs', 'scripts/run-framework.mjs', ...args], {
      cwd: root, encoding: 'utf8', env: {SITES_BUILD_TIMEOUT: '91s'},
    });
    assert.equal(result.status, 0, result.stderr);
    const output = JSON.parse(result.stdout);
    assert.equal(output.timeout, '91s');
    return output;
  };
}

test('a clean checkout uses native Vite config for builds and preserves explicit loader choices', t => {
  const run = runner(t);
  const build = run('build', '--mode', 'production');
  assert.equal(build.tool, 'vite');
  assert.deepEqual(build.args, ['build', '--configLoader', 'native', '--mode', 'production']);
  for (const choice of [['--configLoader', 'runner'], ['--configLoader=bundle']]) {
    assert.deepEqual(run('build', ...choice).args, ['build', ...choice]);
  }
});

test('portable dev retains Vinext and the starter port', t => {
  const dev = runner(t, 'portable')('dev', '--host', '127.0.0.1');
  assert.equal(dev.tool, 'vinext');
  assert.deepEqual(dev.args, ['dev', '--port', '5173', '--host', '127.0.0.1']);
});

test('managed Linux retains the bounded shell build and its development CLI', t => {
  const run = runner(t, 'managed-linux');
  const build = run('build');
  assert.equal(build.tool, 'bash');
  assert.equal(path.basename(build.args[0]), 'build-verified.sh');
  const dev = run('dev');
  assert.equal(dev.tool, 'vite');
  assert.deepEqual(dev.args, ['dev']);
});
