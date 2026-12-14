'use strict';

// From apps/idol-site run node tests/browser/score-server.cjs 8876.
// For the W!TCHX roster run node tests/browser/score-server.cjs 8878 --witchx.
// No worker, account, network proxy or persistent database is needed.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {buildSync} = require('esbuild');
const {scoreFixture, scoreTarget} = require('./score-fixture.cjs');

const root = path.resolve(__dirname, '../..');
const json = 'application/json; charset=utf-8';
const html = 'text/html; charset=utf-8';
const javascript = 'text/javascript; charset=utf-8';
const policy = "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; frame-src 'self'; media-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'";
const files = new Map();
function clientFiles({slug, assets}) {
  if (files.has(slug)) return files.get(slug);
  const roster = slug === 'witchx';
  const title = roster ? 'W!TCHX《BLALA》歌词版' : 'AtHeart《3!4!》';
  const result = buildSync({
    absWorkingDir:root, entryPoints:['tests/browser/score-app.jsx'], outdir:'test-score', write:false,
    platform:'browser', format:'esm', bundle:true, jsx:'automatic', minify:true, metafile:true,
    alias:{'score-theme':path.join(root, 'app', slug + '-experience.css')},
    define:{'process.env.NODE_ENV':'"production"'}, external:['/fonts/*','/artist/*'], logLevel:'silent',
  });
  const unexpected = Object.keys(result.metafile.inputs).find(name =>
    /^(?:data\/snapshot|app\/(?:api\/|chatgpt-auth)|lib\/idol\/(?:catalog|native-storage|snapshot-fallback|http|feishu)\.)/.test(name));
  if (unexpected) throw Error('Unexpected score client dependency ' + unexpected);
  const runner = fs.readFileSync(path.join(__dirname, 'score-runner.html'), 'utf8')
    .replaceAll('{{title}}', title).replaceAll('{{slug}}', slug)
    .replace('{{count}}', roster ? '五' : '七').replace('{{jump}}', roster ? '定位成员名册' : '定位成员照片');
  const map = new Map([
    ['/', [html, runner]],
    ['/score-runner.js', [javascript, fs.readFileSync(path.join(__dirname, 'score-runner.js'))]],
    ['/score/', [html, '<!doctype html><html lang="zh-CN" data-fixture="' + slug + '"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + '本机成员评分</title><link rel="stylesheet" href="/score-app.css"><div id="root">正在载入本机测试数据…</div><script type="module" src="/score-app.js"></script></html>']],
  ]);
  for (const file of result.outputFiles) {
    const name = path.basename(file.path);
    if (!['score-app.js','score-app.css'].includes(name)) throw Error('Unexpected client output');
    map.set('/' + name, [name.endsWith('.js') ? javascript : 'text/css; charset=utf-8', file.contents]);
  }
  for (const src of assets) {
    map.set(src, [src.endsWith('.jpg') ? 'image/jpeg' : 'image/webp', fs.readFileSync(path.join(root, 'public', src))]);
  }
  const fonts = roster
    ? [...[0,1,2,3].flatMap(i => ['Rajdhani-' + i + '.woff2','Rajdhani-' + i + '.ttf']),
      ...[0,1,2].map(i => 'Orbitron-' + i + '.ttf')].map(name => '/fonts/witchx/' + name)
    : ['/fonts/BodoniModa-Variable.ttf'];
  for (const font of fonts) {
    const file = path.join(root, 'public', font);
    if (fs.existsSync(file)) map.set(font, [font.endsWith('.woff2') ? 'font/woff2' : 'font/ttf', fs.readFileSync(file)]);
  }
  files.set(slug, map);
  return map;
}

async function readBody(req) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 4096) return {status:413};
    chunks.push(chunk);
  }
  try { return {value:JSON.parse(Buffer.concat(chunks).toString('utf8'))}; }
  catch { return {status:400}; }
}

async function startScoreServer(port = 8876, slug = 'atheart') {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('本机端口无效');
  const target = scoreTarget(slug);
  const {work} = target;
  const staticFiles = clientFiles(target);
  let fixture = scoreFixture(slug);
  const server = http.createServer(async (req, res) => {
    res.setHeader('Content-Security-Policy', policy);
    res.setHeader('Cache-Control', 'no-store');
    // Same-origin POST must keep its Origin for the loopback write guard.
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const send = (status, body = {error:'FIXTURE_ONLY'}, type = json) => {
      res.writeHead(status, {'Content-Type':type});
      res.end(type === json ? JSON.stringify(body) : body);
    };
    try {
      const host = '127.0.0.1:' + server.address().port;
      const origin = 'http://' + host;
      if (req.headers.host !== host || !req.url.startsWith('/') || req.url.startsWith('//') ||
          req.headers.authorization || (req.headers.origin && req.headers.origin !== origin)) return send(403);
      const url = new URL(req.url, origin);
      if (url.origin !== origin) return send(403);
      if (req.method === 'GET') {
        const file = staticFiles.get(url.pathname);
        if (file) return send(200, file[1], file[0]);
        if (req.headers.cookie) return send(403);
        if (req.url === '/score/state') return send(200, await fixture.read());
        // WorkDetail also mounts its overall editor. It receives a blank read
        // only. No work, note, viewing or native rating writes are available.
        if (req.url === '/api/records?table=works&id=' + work.id) return send(200, {
          table:'works', recordId:work.id, revision:'a'.repeat(64), watchedOptions:[],
          values:{score:null, stageScore:null, watched:'', note:''},
        });
        return send(404);
      }
      if (req.method !== 'POST') return send(405);
      if (req.headers.cookie || req.headers.origin !== origin ||
          req.headers['content-type']?.split(';')[0].trim() !== 'application/json') return send(403);
      const parsed = await readBody(req);
      if (parsed.status) return send(parsed.status);
      if (req.url === '/api/personal-mv-ratings') return send(...await fixture.save(parsed.value));
      if (!['/score/fail','/score/lose','/score/cancel','/score/reset'].includes(req.url)) return send(404);
      if (JSON.stringify(parsed.value) !== '{}') return send(400);
      if (fixture.busy) return send(409);
      if (req.url === '/score/reset') {
        const old = fixture;
        fixture = scoreFixture(slug);
        old.close();
      } else if (!fixture.arm(req.url.slice('/score/'.length))) return send(409);
      return send(200, await fixture.read());
    } catch {
      if (!res.headersSent) return send(500, {error:'LOCAL_ERROR'});
      res.end();
    }
  });
  server.once('close', () => fixture.close());
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  }).catch(error => { fixture.close(); throw error; });
  return server;
}

if (require.main === module) {
  const roster = process.argv.includes('--witchx');
  const port = process.argv.slice(2).find(arg => arg !== '--witchx');
  startScoreServer(Number(port ?? (roster ? 8878 : 8876)), roster ? 'witchx' : 'atheart').then(server => {
    const url = 'http://127.0.0.1:' + server.address().port + '/';
    console.log((roster ? 'W!TCHX《BLALA》歌词版' : 'AtHeart《3!4!》') + '本机成员评分 · 停止服务即清空模拟分数');
    console.log(url + '?width=1440\n' + url + '?width=390');
  }).catch(error => { console.error(error.message); process.exitCode = 1; });
}

module.exports = {startScoreServer};
