import {spawnSync} from 'node:child_process';
import python from './python-command.cjs';
import {mkdtempSync, readdirSync, rmSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const env = {...process.env, NODE_PATH: [path.join(root, 'node_modules'), process.env.NODE_PATH].filter(Boolean).join(path.delimiter)};
const current = [
  'project-guidance', 'score-browser-fixture', 'native-score-browser-fixture', 'score-recovery-browser', 'mv-draft-browser', 'personal-mv-draft',
  'genblue-native-integration', 'unis-editorial', 'artist-initial-route',
  'wooah-reader', 'wooah-pending-links', 'visitor-detail-records', 'visitor-home-actions', 'visitor-editorial-copy', 'visitor-stage-scope',
  'udtt-public-actions', 'oddyouth-film-return',
  'browse-recovery', 'music-navigation-entry', 'native-editorial-recovery', 'editorial-player-recovery',
  'artist-page-catalog', 'artist-catalog-access', 'catalog-shape-integration',
  'candidate-catalog-access', 'editorial-catalog-access', 'loona-read-deadline', 'meovv-read-deadline', 'udtt-load-recovery',
  'manage-recovery', 'manage-flow', 'manage-ssr', 'relation-maintenance', 'member-career-flow', 'photo-import-flow',
  'member-score-binding', 'mv-member-policy', 'mv-link-identity', 'stage-draft-recovery', 'product-copy', 'read-route-diagnostics',
  'stage-owner-preflight', 'crush-prepared-20261101', 'crush-adoption-20261101',
  'gnarly-adoption-20261101', 'gnarly-prepared-20261101', 'research-closeout-20261101',
  'same-song-stage-adoption-20261030', 'same-song-stage-fallback', 'mcp-protocol',
  'native-storage', 'personal-mv-ratings', 'x-stage-source', 'project-optimization',
  'stage-import-policy', 'stage-multiplatform-import', 'source-normalizer', 'read-recovery', 'mv-recognition-editions', 'public-asset-delivery',
  'journey', 'image-app-integration', 'photo-priority', 'sign-in-entry', 'stage-playback-identity',
  'catalog-read-deadline', 'expanded-read-deadline', 'timeline-navigation', 'timeline-return',
  'artist-media-order', 'artist-index-return', 'artist-responsive-ranges', 'artist-logo-size', 'artist-home-photo-size', 'artist-video-detail-actions', 'css-readiness-hook', 'public-work-metadata-completion',
  'member-display-name', 'directory-native-search-return', 'artist-work-return', 'artist-release-return', 'editorial-release-focus', 'editorial-mv-focus', 'editorial-stage-link', 'everglow-audio-presentation', 'alternative-viewing', 'timeline-reported-records',
  'mv-look-selection', 'mv-look-successor-policy', 'photo-soldelta5-registry', 'archive-transfer',
  'image-host-matrix', 'timeline-host-matrix', 'image-fixture-boundaries', 'portrait-previews',
  'work-video-player', 'browser-catalog', 'player-status-browser', 'cover-geometry-browser', 'work-card-journeys',
  'babymonster-share-directories', 'kiof-share-directories', 'itzy-kill-my-doubt-release', 'artist-member-shares',
  'babymonster-drip-release',
  'artist-roster-return', 'native-timeline-link-focus', 'artist-library-filters', 'artist-film-primary', 'editorial-viewing', 'editorial-bookmarks', 'editorial-work-handoff', 'artist-mv-card-targets', 'witchx-portrait-credit', 'artist-brand-portraits', 'three-group-public-bridge', 'home-read-deadline',
  'artist-migration', 'public-artist-copy', 'image-group-index', 'unused-unis-font-build-assets',
  'editorial-fonts-woff2', 'font-woff2', 'candidate-font-woff2',
  'member-layout-order', 'group-index', 'ifeye-native-integration', 'izna-native-integration',
  'editor-flow', 'ive-badvillain-detail', 'meovv-detail', 'private-note-render', 'native-save-order', 'native-loading-recovery',
].map(name => `tests/${name}.test.cjs`).concat(
  [
    'stage-selection-policy', 'prune-unused-display-assets', 'unused-ifeye-original-build-assets',
    'youngposse-retention-audit', 'group-information-display', 'work-credit-display', 'framework-build',
    'work-detail-entry', 'journey-resume', 'journey-receipts', 'maintenance-dependencies', 'prepare-verified-portraits',
    'rocketpunch-reader', 'ci-asset-copy', 'artist-work-return-runner', 'artist-slow-images',
  ]
    .map(name => `tests/${name}.test.mjs`),
);
const isolated = 'tests/artist-runtime-data.test.cjs';
function run(args, executable = process.execPath, environment = env) {
  const child = spawnSync(executable, args, {cwd: root, env: environment, stdio: 'inherit'});
  if (child.error) throw child.error;
  if (child.status !== 0) process.exitCode = 1;
}
if (process.argv.includes('--built')) {
  run(['--test', 'tests/udtt-private-build-assets.test.mjs']);
  const directory = mkdtempSync(path.join(os.tmpdir(), 'idol-css-check-'));
  try {
    run(['tests/css-readiness-browser.mjs', '--build-only', path.join(directory, 'react')]);
    run(['tests/css-http-fixture-build.mjs', directory]);
    run(['tests/css-http-fixture-server.test.py'], python, {...env, CSS_HTTP_FIXTURE_ROOT: directory});
  } finally {
    rmSync(directory, {recursive: true, force: true});
  }
} else if (process.argv.includes('--current')) {
  run(['--test', '--test-concurrency=4', ...current]);
  run(['--test', 'tests/stage-owner-preflight.test.cjs', 'tests/source-normalizer.test.cjs'], process.execPath, {...env, PYTHONOPTIMIZE: '1'});
} else {
  const files = readdirSync(path.join(root, 'tests'), {recursive: true})
    .map(name => 'tests/' + name.replaceAll('\\', '/'))
    .filter(name => /\.test\.(?:cjs|mjs)$/.test(name) && name !== isolated).sort();
  run(['--test', '--test-concurrency=4', '--test-reporter=tap', ...files]);
  run(['--test', '--test-concurrency=1', '--test-reporter=tap', isolated]);
  run(['tests/personal-insights/run-tests.mjs']);
}
if (!process.argv.includes('--built')) {
  // Two offline safeguards live beside their source, outside tests/.
  run(['--test', 'research/member-careers/guard.test.mjs', '../../docs/codex/qa/priority-mv-playback.test.mjs']);
  for (const flags of [[], ['-O']]) run([...flags, 'tests/stage-batch-files.test.py'], python);
}
