'use strict';

// Run node tests/browser/photo-import-server.cjs from apps/idol-site.
// Two fresh loopback ports isolate retry and unmount. Stop to discard both.
const http = require('node:http');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {build} = require('esbuild');
const sharp = require('sharp');

const endpoint = '/api/manage/photos';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const width = 96, height = 128;
const policy = "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src blob: data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

async function bundle() {
  const result = await build({
    absWorkingDir:path.resolve(__dirname, '../..'), entryPoints:['tests/browser/photo-import-app.jsx'],
    outdir:'test-photo', write:false, platform:'browser', format:'esm', bundle:true, jsx:'automatic',
    minify:true, external:['/fonts/*','/artist/*'], define:{'process.env.NODE_ENV':'"production"'},
    plugins:[{name:'synthetic-only', setup(build) {
      // The preview component can look up public video thumbnails. There are
      // none in this batch. Do not package the actual table or any site data.
      build.onLoad({filter:/[\\/]data[\\/]runtime[\\/](?:mv-public-covers|stage-video-previews)\.json$/}, () => ({contents:'[]', loader:'json'}));
      build.onLoad({filter:/[\\/](?:app[\\/]api|data|private)[\\/]/}, () => { throw Error('Unexpected data dependency'); });
    }}],
  });
  return new Map(result.outputFiles.map(file => ['/' + path.basename(file.path), file.contents]));
}

async function start(files, pngs, leave) {
  const candidates = pngs.map((png, index) => {
    const id = index ? 'B' : 'A';
    return {id, memberName:'测试成员 ' + id, song:'合成作品', version:'本机测试', kindLabel:'纯色图',
      sourceUrl:'#' + id, sourceName:'内存生成', fileName:id + '.png', sha256:hash(png),
      byteLength:png.length, width, height, state:'ready', message:'', revision:hash(id),
      operationId:null, workUrl:'#' + id};
  });
  const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>补充造型图 · 本机合成验收</title><link rel="icon" href="data:,">
    <link rel="stylesheet" href="/photo-import-app.css">
    <body data-png="${pngs.map(png => png.toString('base64')).join(',')}">
    <aside style="padding:8px">仅本机 · ${leave ? '暂扣首张准备回执' : '第二张首次回读未完成'}
      <span id="choose"><button id="select">选取两张合成 PNG</button> <button id="leave">卸载导入组件</button></span>
      <button id="inspect">查看请求</button> <button id="release">放行回执</button>
      <div id="trace"></div></aside><div id="page"></div><script type="module" src="/photo-import-app.js"></script></body></html>`;
  const requests = [];
  let release, aborted = 0, rejected = 0;
  const server = http.createServer(async (req, res) => {
    const origin = 'http://127.0.0.1:' + server.address().port;
    const send = (value, type = 'application/json', code = 200) => {
      res.writeHead(code, {'Content-Type':type + '; charset=utf-8', 'Content-Security-Policy':policy,
        'Cache-Control':'no-store', 'Cross-Origin-Resource-Policy':'same-origin', 'X-Content-Type-Options':'nosniff'});
      res.end(type === 'application/json' ? JSON.stringify(value) : value);
    };
    const reject = () => { rejected++; send({error:'SYNTHETIC_ONLY'}, 'application/json', 403); };
    const hold = value => {
      res.once('close', () => { if (!res.writableEnded) aborted++; });
      release = () => { release = undefined; if (!res.destroyed) send(value); };
    };
    try {
      const {url, method, headers} = req;
      if ('http://' + headers.host !== origin || headers.authorization || headers.cookie ||
          (headers.origin && headers.origin !== origin) || (method !== 'GET' && headers.origin !== origin)) return reject();
      if (method === 'GET') {
        if (url === '/manage/photos' || url === '/manage') return send(html, 'text/html');
        if (files.has(url)) return send(files.get(url), url.endsWith('.js') ? 'text/javascript' : 'text/css');
        if (url === endpoint) {
          requests.push('读取');
          return send({ready:true, batch:'synthetic', candidates});
        }
      }
      if ((method === 'GET' && url === '/trace') || (method === 'POST' && url === '/release')) {
        if (method === 'POST') release?.();
        return send({requests, held:!!release, aborted, rejected});
      }
      if (!['POST','PUT'].includes(method) || Number(headers['content-length']) > 4096) return reject();
      const parts = [];
      let length = 0;
      for await (const chunk of req) {
        length += chunk.length;
        if (length > 4096) return reject();
        parts.push(chunk);
      }
      const body = Buffer.concat(parts);
      if (method === 'POST' && url === endpoint && headers['content-type'] === 'application/json') {
        const {candidateId, revision, operationId} = JSON.parse(body.toString());
        const c = candidates.find(item => item.id === candidateId);
        if (!c || c.revision !== revision || c.state !== 'ready' || !/^[a-f0-9-]{36}$/.test(operationId) ||
            candidates.some(item => item.operationId === operationId)) return reject();
        requests.push('准备' + c.id);
        Object.assign(c, {state:'pending', operationId});
        const prepared = {saved:false, status:'prepared', operationId};
        return leave && c.id === 'A' ? hold(prepared) : send(prepared);
      }
      if (method !== 'PUT' || headers['content-type'] !== 'application/octet-stream') return reject();
      const index = candidates.findIndex(c => c.operationId && url === endpoint + '?operation=' + c.operationId);
      const c = candidates[index];
      if (!c || c.state !== 'pending' || !body.equals(pngs[index])) return reject();
      const firstB = c.id === 'B' && !requests.includes('上传B');
      requests.push('上传' + c.id);
      const downloadUrl = endpoint + '?download=' + c.operationId;
      const receipt = {saved:true, verified:true, status:'done', operationId:c.operationId, candidateId:c.id,
        sha256:c.sha256, byteLength:c.byteLength, revision:c.revision, downloadUrl};
      if (!leave && firstB) return hold(receipt);
      Object.assign(c, {state:'done', downloadUrl});
      return send(receipt);
    } catch { return reject(); }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return server;
}

async function main() {
  const files = await bundle();
  const pngs = await Promise.all(['#31706a','#b95476'].map(background =>
    sharp({create:{width, height, channels:3, background}}).png().toBuffer()));
  const servers = [];
  const stop = () => servers.forEach(server => { server.close(); server.closeAllConnections(); });
  try {
    for (const leave of [false, true]) {
      const server = await start(files, pngs, leave);
      servers.push(server);
      console.log(leave ? '离开' : '续传', 'http://127.0.0.1:' + server.address().port + '/manage/photos');
    }
    process.stdin.once('data', () => { process.stdin.pause(); stop(); });
    process.once('SIGINT', stop);
  } catch (error) { stop(); throw error; }
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
