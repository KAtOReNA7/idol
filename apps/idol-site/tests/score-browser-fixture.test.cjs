const assert = require('node:assert/strict');
const {test} = require('node:test');
const {randomUUID} = require('node:crypto');
const {createRequire} = require('node:module');
const vm = require('node:vm');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const {parse} = require('next/dist/compiled/node-html-parser');
const {buildSync} = require('esbuild');
const {startScoreServer} = require('./browser/score-server.cjs');
const {harness} = require('./helpers/personal-mv-ratings.cjs');
const credits = require('../data/imported-work-credits-and-portraits.json');

async function local(t, slug) {
  const service = await startScoreServer(0, slug);
  t.after(() => new Promise(resolve => service.close(resolve)));
  assert.equal(service.address().address, '127.0.0.1');
  const origin = 'http://127.0.0.1:' + service.address().port;
  const get = (path, init) => fetch(origin + path, {redirect:'error', ...init});
  const post = (path, value = {}, headers = {}) => get(path, {
    method:'POST', headers:{origin, 'content-type':'application/json', ...headers},
    body:typeof value === 'string' ? value : JSON.stringify(value),
  });
  const save = (body, headers) => post('/api/personal-mv-ratings', body, headers);
  const read = async () => {
    const response = await get('/score/state');
    assert.equal(response.status, 200);
    return response.json();
  };
  const {catalog} = await read();
  const input = (index = 0, values = {}) => ({
    scope:catalog.personalMvRatings.scope, workId:catalog.works[0].id, videoId:new URL(catalog.works[0].url).searchParams.get('v'),
    memberId:catalog.members[index].id, revision:0, score:0, stylingScore:8.5, operationId:randomUUID(), ...values,
  });
  return {get, post, save, read, input, catalog};
}

test('isolated SQLite helper exports only the required operations with no preloaded records', t => {
  const {api, sql} = harness({scoreOnly:true});
  t.after(() => sql.close());
  assert.deepEqual(Object.keys(api).sort(), ['F', 'ownControl', 'personalMvRatingsForOwner', 'savePersonalMvRating']);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM idol_native_records').get().n, 0);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM idol_saves').get().n, 0);
});

test('loopback serves the actual editor, approved AtHeart photos and synthetic blanks only', async t => {
  const {get, catalog, read} = await local(t);
  const [work] = catalog.works;
  assert.equal(catalog.works.length, 1);
  assert.deepEqual([work.id,work.song,work.url], ['recNativeMvb6bSGu1YdRM','3!4!','https://www.youtube.com/watch?v=b6bSGu1YdRM']);
  assert.equal(catalog.members.length, 7);
  assert.ok(catalog.members.every(m => m.note === '' && m.favorite === null && m.photo === null));
  assert.deepEqual([work.score,work.stageScore,work.watched,work.note], [null,null,'','']);
  assert.deepEqual(catalog.ratings, []);
  assert.deepEqual(catalog.personalMvRatings.entries, []);
  for (const path of ['/?width=390','/?width=1440','/score/','/score-runner.js','/score-app.js','/score-app.css']) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('referrer-policy'), 'same-origin');
    assert.match(response.headers.get('content-security-policy'), /connect-src 'self'.*media-src 'none'/);
    assert.ok((await response.arrayBuffer()).byteLength > 0);
  }
  const record = await (await get('/api/records?table=works&id=' + work.id)).json();
  assert.deepEqual(record.values, {score:null,stageScore:null,watched:'',note:''});

  const page = renderDetail(catalog);
  assert.equal(page.querySelector('.detail h1').text, '3!4!');
  assert.equal(page.querySelectorAll('[data-photo-member]').length, 7);
  const rows = credits.recognition.find(r => r.workId === work.id).portraits;
  assert.deepEqual((await read()).photos, Object.fromEntries(rows.map(r => [r.memberId, r.src])));
  for (const {memberId, src} of rows) {
    const card = page.querySelector('[data-photo-member="' + memberId + '"]');
    assert.equal(card.querySelector('.mv-identity-frame img').getAttribute('src'), src);
    const action = card.querySelector('.mv-identity-frame + .mv-photo-score [data-score-member]');
    assert.equal(action.getAttribute('data-score-member'), memberId);
    assert.equal(action.querySelector('button').text, '个人评分');
    const image = await get(src);
    assert.equal(image.headers.get('content-type'), 'image/webp');
    assert.equal(Buffer.from(await image.arrayBuffer()).toString('ascii', 8, 12), 'WEBP');
  }
});

// Build the real components independently for SSR without the catalog
// fallback, API routes, or any real owner data.
let components;
function buildComponents() {
  const bundle = buildSync({
    stdin:{contents:[
      "export {WorkDetail} from './components/catalog/work-detail';",
      "export {PublicAccessProvider} from './components/public-access';",
    ].join('\n'), resolveDir:process.cwd()},
    bundle:true, write:false, platform:'node', format:'cjs', jsx:'automatic', loader:{'.css':'empty'},
    external:['react','react/*','react-dom','react-dom/*'],
  });
  const compiled = {exports:{}};
  vm.runInNewContext(bundle.outputFiles[0].text, {module:compiled, require:createRequire(__filename), URL, URLSearchParams});
  return compiled.exports;
}
function renderDetail(catalog) {
  const {PublicAccessProvider, WorkDetail} = components ??= buildComponents();
  const noop = () => {};
  return parse(renderToStaticMarkup(React.createElement(PublicAccessProvider, {canEdit:true},
    React.createElement(WorkDetail, {work:catalog.works[0], data:catalog, onBack:noop, onSaved:noop, onGroup:noop, onMember:noop, onVersion:noop}))));
}

test('BLALA lyric version starts with the five-member picker and restores each saved score under the correct official portrait', async t => {
  const {catalog, get, post, read, save, input} = await local(t, 'witchx');
  const [work] = catalog.works;
  assert.equal(work.id, 'recNativeMvDYigxyW8Oiw');
  assert.equal(work.url, 'https://www.youtube.com/watch?v=DYigxyW8Oiw');
  assert.equal(work.videoType, '歌词影像');
  assert.equal(work.version, 'Official Lyric Video');
  assert.equal(work.releaseDate, null);
  assert.deepEqual(catalog.members.map(m => m.stageName), ['Lucia','Mago','Mari','Niaa','Mew']);
  assert.deepEqual(catalog.personalMvRatings.entries, []);
  assert.deepEqual(catalog.ratings, []);
  const page = renderDetail(catalog);
  assert.equal(page.querySelector('.detail h1').text, 'BLALA');
  assert.equal(page.querySelectorAll('.detail h1').length,1);
  assert.equal(page.querySelector('.music-work-title > p').text,'歌词影像 · Official Lyric Video');
  assert.equal(page.querySelector('.work-aside .tags'),null);
  assert.equal(page.querySelector('[data-credit-work],[data-photo-member],[data-roster-score-member]'), null);
  assert.equal(page.querySelector('.personal-mv-picker label').text, '添加成员评分');
  const options = page.querySelectorAll('.personal-mv-picker option[value]').filter(o => o.getAttribute('value'));
  assert.deepEqual(options.map(o => [o.getAttribute('value'),o.text]),
    catalog.members.map(m => [m.id, m.cnName + ' · ' + m.stageName]));
  const portraits = require('../data/witchx-artist.json').portraits;
  const values = new Map();
  for (const [index, member] of catalog.members.entries()) {
    const data = input(index, {score:index ? index + 0.5 : 0, stylingScore:8.5 - index * 0.5});
    if (index === 1 || index === 2) {
      await post(index === 1 ? '/score/fail' : '/score/lose');
      assert.equal((await save(data)).status, 503);
      assert.equal((await read()).writes, index === 1 ? 1 : 3);
    }
    const saved = await save(data);
    assert.equal(saved.status, 200);
    assert.deepEqual(await saved.json(), {...data, revision:1, saved:true, verified:true});
    values.set(member.id, data);
    const result = await read();
    assert.equal(result.writes, values.size);
    assert.deepEqual(new Set(result.catalog.personalMvRatings.entries.map(r => r.memberId)), new Set(values.keys()));
  }
  const restored = await read();
  assert.equal(restored.attempts, 7);
  const reloaded = renderDetail(restored.catalog);
  assert.equal(reloaded.querySelectorAll('[data-roster-score-member]').length, 5);
  for (const {id, stageName, cnName} of catalog.members) {
    const card = reloaded.querySelector('[data-roster-score-member="' + id + '"]');
    const src = card.querySelector('.photo img').getAttribute('src');
    assert.equal(src, portraits[id].image);
    assert.equal(src, restored.photos[id]);
    assert.equal(card.querySelector('.cast-copy strong').text, cnName + ' · ' + stageName);
    const action = card.querySelector('.photo + .mv-photo-score [data-score-member]');
    assert.equal(action.getAttribute('data-score-member'), id);
    assert.equal(action.querySelector('button').text, '个人评分');
    const {score, stylingScore} = values.get(id);
    assert.equal(action.querySelector('.mv-inline-summary').text, '表现 ' + score + ' · 造型 ' + stylingScore);
    assert.equal((await get(src)).headers.get('content-type'), 'image/webp');
  }
});

test('the two loopback fixtures never share targets, asset lists, write permissions or reset state', async t => {
  const first = await local(t);
  const second = await local(t, 'witchx');
  assert.match(await (await first.get('/')).text(), /逐人验证七位成员/);
  assert.match(await (await second.get('/')).text(), /逐人验证五位成员/);
  assert.equal((await first.get(Object.values((await second.read()).photos)[0])).status, 404);
  assert.equal((await second.get(Object.values((await first.read()).photos)[0])).status, 404);
  for (const [here, other] of [[first, second], [second, first]]) {
    assert.equal((await here.save(other.input())).status, 400);
    assert.equal((await here.save(here.input(0, {memberId:other.input().memberId}))).status, 400);
    assert.equal((await here.save(here.input(0, {videoId:other.input().videoId}))).status, 400);
    assert.equal((await here.get('/api/records?table=works&id=' + other.input().workId)).status, 404);
    assert.equal((await here.read()).attempts, 0);
    assert.equal((await here.save(here.input())).status, 200);
  }
  await second.post('/score/reset');
  assert.equal((await first.read()).writes, 1);
  assert.equal((await second.read()).writes, 0);
  assert.equal((await second.read()).catalog.works[0].song, 'BLALA');
  await assert.rejects(startScoreServer(0, 'unknown'), /已核对的测试作品/);
});

test('7 independent scores survive reload, a transaction rollback and a lost reply with only 7 journal writes', async t => {
  const {post, save, input, read} = await local(t);
  const expected = [];
  for (let i = 0; i < 7; i++) {
    const body = input(i, {score:i === 0 ? 0 : i + 0.5, stylingScore:8.5 - i * 0.5});
    if (i === 1 || i === 2) {
      const failure = i === 1 ? 'fail' : 'lose';
      assert.equal((await post('/score/' + failure)).status, 200);
      const result = await save(body);
      assert.equal(result.status, 503);
      assert.equal((await result.json()).error, 'SAVE_UNRESOLVED');
      const interim = await read();
      const writes = i === 1 ? i : i + 1;
      assert.equal(interim.writes, writes);
      assert.equal(interim.catalog.personalMvRatings.entries.length, writes);
      assert.equal(interim.fault, null);
    }
    const result = await save(body);
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), {...body, revision:1, saved:true, verified:true});
    const {workId, memberId, videoId, score, stylingScore} = body;
    expected.push({workId, memberId, videoId, score, stylingScore, revision:1});
    const fresh = await read();
    assert.equal(fresh.writes, i + 1);
    assert.deepEqual(fresh.catalog.personalMvRatings.entries, [...expected].sort((a,b) => a.memberId < b.memberId ? -1 : 1));
  }
  assert.equal((await read()).attempts, 9);
  assert.equal((await save(input())).status, 409);
  assert.equal((await read()).writes, 7);
  const other = input(0, {revision:1, score:null, stylingScore:null});
  assert.equal((await save(other)).status, 200);
  const reloaded = await read();
  const zero = reloaded.catalog.personalMvRatings.entries.find(row => row.memberId === other.memberId);
  assert.deepEqual([zero.score,zero.stylingScore,zero.revision], [null,null,2]);
  assert.equal(reloaded.catalog.personalMvRatings.entries.filter(row => row.score !== null).length, 6);
});

test('an unrelated identity, source, origin, cookie or URL cannot read private data or write scores', async t => {
  const {get, post, save, input, read} = await local(t);
  for (const patch of [{workId:'recOther'}, {videoId:'OtherVideo1'}, {memberId:'recOther'}, {owner:'unexpected'},
    {userId:'unexpected'}, {note:'synthetic'}, {watched:'synthetic'}, {score:'0'}, {stylingScore:11}, {score:-0.1}]) {
    assert.equal((await save(input(0, patch))).status, 400);
  }
  for (const headers of [{origin:'https://example.invalid'}, {authorization:'synthetic'}, {cookie:'synthetic=1'},
    {'content-type':'text/plain'}]) assert.equal((await save(input(), headers)).status, 403);
  assert.equal((await save('{')).status, 400);
  assert.equal((await save(' '.repeat(4097))).status, 413);
  assert.equal((await post('/api/records', input())).status, 404);
  assert.equal((await post('/score/reset', {user:'unexpected'})).status, 400);
  for (const path of ['/api/catalog','/api/export','/api/media','/api/records?table=ratings&id=recOther',
    '/score/state?owner=unexpected','/data/snapshot.json','/artist/atheart/unlisted.png','/score-server.cjs']) {
    assert.equal((await get(path)).status, 404);
  }
  assert.equal((await get('/score/state', {headers:{cookie:'synthetic=1'}})).status, 403);
  assert.equal((await get('/score/state', {method:'PUT'})).status, 405);
  assert.equal((await read()).writes, 0);
});

test('a fresh test scope rejects an old tab while an explicit cancellation preserves the next save', async t => {
  const {post, save, input, read} = await local(t);
  const original = input(0);
  await post('/score/fail');
  await post('/score/cancel');
  assert.equal((await save(original)).status, 200);
  assert.equal((await save({...original, score:9})).status, 409);
  assert.equal((await read()).writes, 1);
  assert.equal((await post('/score/reset')).status, 200);
  const next = await read();
  assert.equal(next.writes, 0);
  assert.equal(next.attempts, 0);
  assert.notEqual(next.catalog.personalMvRatings.scope, original.scope);
  assert.equal((await save(original)).status, 409);
  assert.deepEqual((await read()).catalog.personalMvRatings.entries, []);
});
