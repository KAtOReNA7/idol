const assert = require('node:assert/strict');
const python = require('../scripts/python-command.cjs');
const {spawnSync} = require('node:child_process');
const test = require('node:test');
const load = require('./helpers/public-artist-loader.cjs');
const source = load('lib/idol/stage-source.ts');
const {workPlayback} = load('lib/idol/work-playback.ts');
const {projectPublicCatalog} = load('lib/idol/public-catalog.ts');
const stages = require('../data/stage-videos.json');

// Exercise the actual importer, including python -O, without any database or network.
function importKeys(rows, optimized = false) {
  const script = [
    'import sys, json',
    'sys.path.insert(0, "scripts")',
    'from stage_source_identity import checked_identity',
    'keys = []',
    'for row in json.load(sys.stdin):',
    '    try:',
    '        keys.append(checked_identity(row))',
    '    except (ValueError, AssertionError):',
    '        keys.append(None)',
    'print(json.dumps(keys))',
  ].join('\n');
  const input = rows.map(({platform, videoId, url, clip, bilibili, xMedia}) =>
    ({platform, videoId, url, clip, bilibili, xMedia}));
  const result = spawnSync(python,
    ['-B', ...(optimized ? ['-O'] : []), '-c', script], {
      input: JSON.stringify(input), encoding:'utf8',
      env: {...process.env, PYTHONIOENCODING:'utf-8'},
    });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test('an ambiguous YouTube URL cannot play or receive the score of a reviewed clip', () => {
  const stage = stages.recvxyHuKMEruy;
  assert.equal(source.stageSourceKey(stage), 'qPoTrGxOOEA@1981-2188');
  const id = stage.videoId, watch = 'https://www.youtube.com/watch?v='+id;
  const cases = [
    watch+'&v=TestStage01', watch+'&v='+id, 'https://www.youtube.com/embed/TestStage01?v='+id,
    'https://youtu.be/'+id+'?v=TestStage01', 'https://www.youtube.com/not-a-video?v='+id,
    watch+'&t=0s', watch+'&t=1981&t=12', watch+'&start=1980', watch+'&end=2189',
    watch+'&time_continue=1982', watch+'#t=10s',
  ].map(url => ({...stage, url}));
  const whole = stages.rec28ldfRTrArg;
  const invalid = [...cases, ...[
    whole.url+'&t=99', whole.url+'&end=12', whole.url+'&time_continue=42',
    whole.url+'&start=23&t=0', whole.url+'&t=', whole.url.replace('www.', 'invalid.'),
    whole.url.replace('https:', 'http:'), whole.url.replace('www.', 'user@www.'),
    whole.url.replace('.com/', '.com:8443/'),
  ].map(url => ({...whole, url}))];
  for (const row of invalid) {
    assert.equal(source.stageSourceMatchesUrl(row), false, row.url);
    assert.equal(source.stageHasValidBinding(row), false, row.url);
    assert.equal(source.stageWatchUrl(row), '', row.url);
    assert.equal(source.stageEmbedUrl(row), null, row.url);
  }
  for (const optimized of [false, true]) {
    assert.deepEqual(importKeys(invalid, optimized), invalid.map(() => null));
  }
});

test('watch, share, Shorts and embed links resolve only one matching video and one clip', () => {
  const stage = stages.recvxyHuKMEruy;
  const id = stage.videoId;
  const valid = [
    'https://www.youtube.com/watch?v='+id+'&hl=en&t=1981s',
    'https://m.youtube.com/watch?v='+id+'&t=33m01s',
    'https://youtube.com/watch?v='+id+'&time_continue=1981',
    'https://youtu.be/'+id+'?si=sample&t=1981',
    'https://www.youtube.com/shorts/'+id,
    'https://www.youtube.com/embed/'+id+'?start=1981&end=2188',
  ].map(url => ({...stage, url}));
  const keys = valid.map(row => {
    assert.ok(source.stageHasValidBinding(row), row.url);
    assert.ok(source.stageSourceMatchesUrl(row), row.url);
    const embed = new URL(source.stageEmbedUrl(row));
    assert.equal(embed.pathname, '/embed/'+id);
    assert.equal(embed.searchParams.get('start'), '1981');
    assert.equal(embed.searchParams.get('end'), '2188');
    assert.equal(embed.searchParams.get('mute'), '1');
    const watch = new URL(source.stageWatchUrl(row));
    assert.equal(watch.searchParams.get('t'), '1981');
    assert.ok(source.stageSourceMatchesUrl({...row, url:watch.href}), watch.href);
    return source.stageSourceKey(row);
  });
  assert.deepEqual(importKeys(valid), keys);
});

test('every published stage retains its exact import identity, score, range and route in public views', () => {
  const works = Object.entries(stages).map(([id, stage]) => ({id, stage}));
  const publicWorks = projectPublicCatalog({works, members:[], ratings:[], groups:[]}).works;
  const keys = importKeys(works.map(work => work.stage));
  assert.equal(publicWorks.length, works.length);
  for (const [index, {id, stage}] of publicWorks.entries()) {
    const original = stages[id];
    assert.equal(source.stageHasValidBinding(stage), true, id);
    const key = source.stageSourceKey(stage);
    assert.equal(key, keys[index], id);
    assert.equal(key, original.scoreBinding.sourceKey ?? original.scoreBinding.videoId, id);
    const watch = new URL(source.stageWatchUrl(stage));
    const embed = source.stageEmbedUrl(stage);
    const selected = workPlayback(id, stage.videoId, 'stage', stage);
    if (stage.platform === 'bilibili' || stage.platform === 'x') {
      assert.equal(embed, null, id);
      assert.equal(selected, null, id);
    }
    if (stage.platform === 'bilibili') {
      assert.equal(watch.searchParams.get('cid'), original.bilibili.cid);
      assert.equal(watch.searchParams.get('p'), String(original.bilibili.page));
      assert.equal(watch.searchParams.get('t'), original.clip ? String(original.clip.startSeconds) : null);
    } else if (stage.platform === 'x') {
      assert.ok(watch.pathname.endsWith('/status/'+original.videoId+'/video/'+original.xMedia.videoIndex));
    } else {
      const embedded = new URL(embed);
      assert.equal(embedded.pathname, '/embed/'+original.videoId);
      assert.equal(embedded.searchParams.get('start'), original.clip ? String(original.clip.startSeconds) : null);
      assert.equal(embedded.searchParams.get('end'), original.clip ? String(original.clip.endSeconds) : null);
      if (selected) {
        assert.equal(original.reusesOriginalVideo, true);
        assert.equal(key, original.videoId);
        assert.deepEqual(selected, workPlayback(id, original.videoId, 'mv', null));
      }
    }
  }
});

test('every selected MV player matches its approved work after display repairs and editorial imports', () => {
  const {reviewedMvUrl} = load('lib/idol/reviewed-work-metadata.ts');
  const {videoId} = load('lib/idol/values.ts');
  const inventory = require('../data/stages/inventory.json').works;
  const imports = require('../data/reviewed-editorial-work-imports.json');
  const identities = new Map(inventory.map(({recordId:id, song, groupIds, mv}) => [
    id, videoId(reviewedMvUrl({id, song, groupIds, url:mv.url ?? ''})),
  ]));
  for (const row of imports) {
    if (identities.has(row.workId)) assert.equal(identities.get(row.workId), row.videoId);
    identities.set(row.workId, row.videoId);
  }
  const mappings = require('../data/verified-work-players.json');
  for (const [id, player] of Object.entries(mappings)) {
    assert.equal(identities.get(id), player.original, id);
    assert.ok(workPlayback(id, player.original, 'mv', null)?.embedUrl, id);
  }
  for (const [id, video] of identities) {
    const selected = workPlayback(id, video, 'mv', null);
    if (!video || !mappings[id]) assert.equal(selected, null, id);
    if (video && !selected) {
      const url = new URL(source.youtubeEmbedUrl(video));
      assert.equal(url.pathname, '/embed/'+video);
      assert.equal(url.searchParams.get('mute'), '1');
    }
  }
});
