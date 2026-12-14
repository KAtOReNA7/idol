// Run from apps/idol-site alongside a local production preview. Open the printed URL in Codex.
// Only the anonymous GET surface of the loopback Worker is exposed. No browser is launched.
const http = require('node:http');
const {randomUUID} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {buildSync} = require('esbuild');
const Module = require('node:module');
const registry = require('../../data/artist-timeline-registry.json');
const snapshot = require('../../data/snapshot.json');
const root = path.resolve(__dirname, '../..');
const port = Number(process.argv[2] || 8873);
const workerPort = Number(process.argv[3] || 8872);
// Simulate slow client scripts separately from a slow catalog or player.
// Use the generated manifest so a new build cannot silently skip this fault.
const slowStart=process.argv.includes('--slow-start');
const coldRequests=slowStart||process.argv.includes('--no-cache');
const delayedScripts=slowStart?new Set(Object.entries(require('../../dist/client/.vite/manifest.json'))
  .filter(([key])=>key.startsWith('virtual:vinext-client-reference-module/'))
  .map(([,item])=>'/'+item.file)):null;
if(slowStart&&!delayedScripts.size)throw Error('Build the client references before testing a slow start.');
// Serial browser checks only. Arm one scoped public read per document, never
// a production request. A retry in the same document gets the normal payload.
const readFaults=process.argv.includes('--fail-artist-once') ? new Set() : null;
const playerOnce=process.argv.includes('--fail-editorial-player-once');
const playerUntilReload=process.argv.includes('--fail-editorial-player-until-reload');
if(playerOnce && playerUntilReload)throw Error('Select a single editorial player failure mode.');
const playerFault=playerOnce || playerUntilReload;
const playerAsset=playerFault && require('../../dist/client/.vite/manifest.json')['components/work-video-player.tsx']?.file;
if(playerFault && !playerAsset)throw Error('Build the on-demand player before testing its recovery.');
let playerFailures=0,playerDocument='',playerRecovered=false;
// Opt in only for the release-photo walk. Keep both the default catalogue
// run and its performance measurements completely free of external requests.
const portraitReview = process.argv.includes('--reviewed-portraits')
  ? require('./portrait-targets.cjs')() : null;
if (![port,workerPort].every(n => Number.isInteger(n) && n > 0 && n < 65536) || port === workerPort) throw Error('Use two distinct loopback ports.');
const origin = 'http://127.0.0.1:' + port;
const output = fs.mkdtempSync(path.join(os.tmpdir(), 'idol-journeys-'));
const session = randomUUID();
// A preload and the actual import may issue separate requests. One failed
// response tests automatic recovery. Holding the fault until a new document
// tests the explicit reload and back controls. Use a fresh port for each case.
const untilReload = process.argv.includes('--fail-detail-until-reload');
const persistentFailure = process.argv.includes('--fail-detail-always');
const failDetail = persistentFailure || untilReload || process.argv.includes('--fail-detail-once');
if ([untilReload, persistentFailure, process.argv.includes('--fail-detail-once')].filter(Boolean).length > 1) throw Error('Select a single detail failure mode.');
const detailAsset = failDetail && require('../../dist/client/.vite/manifest.json')['components/catalog/work-detail.tsx']?.file;
if (failDetail && !detailAsset) throw Error('Build the application before testing detail reload.');
// Exercise the late-loaded stylesheet, after scrolling down the actual library.
const failStyle = process.argv.includes('--fail-style-once');
const styleAsset = failStyle && Object.values(require('../../dist/client/.vite/manifest.json'))
  .find(row => /(?:^|\/)app\/kiof-experience\.css$/.test(row.src?.replaceAll('\\','/')))?.file;
if (failStyle && (!styleAsset || failDetail)) throw Error('Build KISS OF LIFE styles and select only --fail-style-once.');
let styleFailures = 0;
let detailFailures = 0;
let recovered = false;
const built = buildSync({stdin:{contents:[
  "export {F} from './lib/idol/fields'",
  "export {projectCatalog} from './lib/idol/catalog'",
  "export {projectBrowserCatalog,withoutStageCandidates} from './lib/idol/browser-catalog'",
  "export {projectArtistCatalog} from './lib/idol/artist-catalog'",
  "export {findDetailWork,projectWorkCatalog} from './lib/idol/work-catalog'",
  "export {catalogAccessHeader,preferredDetailWork} from './lib/idol/work-catalog-request'",
  "export {projectPublicCatalog} from './lib/idol/public-catalog'",
].join('\n'),resolveDir:root}, platform:'node',format:'cjs',bundle:true,write:false,
  external:['cloudflare:workers','server-only'],logLevel:'silent'});
const mod = new Module(__filename);
mod.require = key => key === 'cloudflare:workers' ? {env:{}} : key === 'server-only' ? {} : require(key);
mod._compile(built.outputFiles[0].text, __filename);
const api = mod.exports;
// The original snapshot is still the default for before/after comparisons.
// Include the two approved later releases only in this process, never in D1.
function reviewedCatalogTables(tables) {
  const {works:f} = api.F;
  const records = [...tables.works.records];
  for (const item of require('../../data/reviewed-editorial-work-imports.json')) {
    if (records.some(r=>r.recordId===item.workId) || !registry.some(g=>g.groupId===item.groupId && g.name===item.group)) {
      throw Error('Check the reviewed import against the snapshot and group registry.');
    }
    records.push({recordId:item.workId,fields:{
      [f.name]:item.group+' · '+item.song, [f.song]:item.song, [f.groups]:[item.groupId],
      [f.url]:'https://www.youtube.com/watch?v='+item.videoId, [f.channel]:item.channel,
      [f.videoType]:item.videoType, [f.version]:item.version, [f.officialTitle]:item.officialTitle,
      [f.releaseDate]:item.releaseDate, [f.source]:item.source,
    }});
  }
  return {...tables, works:{...tables.works,records}};
}
const tables=process.argv.includes('--reviewed-imports') ? reviewedCatalogTables(snapshot.tables) : snapshot.tables;
const data = api.projectCatalog(tables,'live',snapshot.capturedAt);
// Only identities and public content are needed to navigate. Do not serve personal observations.
for (const row of [...data.groups,...data.members,...data.works,...data.ratings]) {
  for (const field of ['note','memory','watched']) if (field in row) row[field]='';
  for (const field of ['score','stageScore','stylingScore','average']) if (field in row) row[field]=null;
  if ('favorite' in row) row.favorite=null;
  if ('ratedCount' in row) row.ratedCount=0;
}
data.counts.ratedWorks=0;
data.counts.scoreSum=0;
const payloads = new Map();
const rows = [];
const progress = new Map();
const mediaOrder = require('../fixtures/artist-media-order.cjs');
const nativeHomeVideo = {
  ifeye: '.video-section .work-card[data-work-key*="-mv-"]',
  izna: '.home-films .film[data-video-key*="-mv-"]',
  udtt: '[data-home-module="mv"] .ud-film-card',
};
function qaPage(title,runner) {
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>'+title+'</title><style>body{font:16px system-ui;margin:12px}iframe{display:block;border:0;margin-top:8px;height:820px}output{margin:1em}</style><h1>'+title+'</h1><button id="run" type="button">开始本批测试</button><output>等待开始</output><iframe title="按实际宽度浏览正式构建"></iframe><script type="module" src="/__qa/'+runner+'"></script></html>';
}
function speedTargets(){
  return registry.map(g=>({slug:g.slug,path:g.path||'/artists/'+g.slug,
    home:mediaOrder.get(g.slug)?.hero?.video||mediaOrder.get(g.slug)?.homeVideo||nativeHomeVideo[g.slug],
    works:mediaOrder.get(g.slug)?.worksVideo}));
}
function catalog(slug, omitCandidates, work) {
  const key = (omitCandidates ? 'display:' : 'full:') + (slug || work?.id || '');
  if (!payloads.has(key)) {
    const scoped = slug ? api.projectArtistCatalog(data,registry.find(g=>g.slug===slug).groupId) : work ? api.projectWorkCatalog(data, work) : data;
    const view = api.projectPublicCatalog(api.projectBrowserCatalog(scoped));
    payloads.set(key, JSON.stringify(omitCandidates ? api.withoutStageCandidates(view) : view));
  }
  return payloads.get(key);
}
function inventory(libraryOnly) {
  const helpers = libraryOnly ? null : require('../fixtures/artist-journey-routes.cjs');
  return registry.map(g=>({...g, routes:helpers?[...helpers.artistJourneys(g.slug),...helpers.nativeMemberJourneys(g.slug)]:[],
    members:data.members.filter(m=>[...m.groupIds,...(m.formerGroupIds||[])].includes(g.groupId)).map(m=>m.id),
    works:data.works.filter(w=>w.groupIds.includes(g.groupId)).map(w=>({id:w.id,title:w.song||w.name,mv:!!w.url&&!w.placeholder,stage:!!w.stage}))}));
}
const server = http.createServer(async (req,res)=>{
  try {
    if(req.headers.host !== '127.0.0.1:'+port) { res.writeHead(403).end(); return; }
    const url = new URL(req.url, origin);
    const send = (type,body) => {res.setHeader('Content-Type',type);res.end(body);};
    if(url.pathname==='/__qa/report' && req.method==='POST' && req.headers.origin===origin) {
      if(req.headers['x-qa-session']!==undefined && req.headers['x-qa-session']!==session) {
        res.writeHead(409).end('QA server restarted');
        return;
      }
      let bytes=0,body='';
      for await(const part of req) {bytes+=part.length;if(bytes>1048576) throw Error('oversized receipt');body+=part;}
      const items=JSON.parse(body);
      if(!Array.isArray(items)||items.length>1024) throw Error('invalid batch');
      for(const row of items) {
        if(!registry.some(g=>g.slug===row.slug) || typeof row.kind!=='string' || typeof row.ok!=='boolean') throw Error('invalid row');
        rows.push(row);progress.set(row.slug,row.kind);
      }
      fs.appendFileSync(path.join(output,'rows.ndjson'),items.map(r=>JSON.stringify(r)+'\n').join(''));
      return send('text/plain','OK');
    }
    if(req.method!=='GET') {res.writeHead(405).end();return;}
    // Inspect the return address without starting an actual sign-in.
    if(slowStart && url.pathname==='/signin-with-chatgpt') {
      res.setHeader('Cache-Control','no-store');
      return send('text/plain; charset=utf-8','本机登录返回地址检查');
    }
    if(url.pathname==='/__qa/') return send('text/html; charset=utf-8',fs.readFileSync(path.join(__dirname,'journeys.html')));
    if(url.pathname==='/__qa/runner.js'){
      res.setHeader('Cache-Control','no-store');
      return send('text/javascript; charset=utf-8',fs.readFileSync(path.join(__dirname,'journeys.js')));
    }
    if(url.pathname==='/__qa/speed') return send('text/html; charset=utf-8',qaPage('团页访问测量','catalog-speed.js'));
    if(url.pathname==='/__qa/error-states' && persistentFailure) return send('text/html; charset=utf-8',qaPage('作品加载失败时的可读性','error-states.js'));
    if(url.pathname==='/__qa/widths') return send('text/html; charset=utf-8',qaPage('团页在两档宽度之间的显示','artist-responsive.mjs'));
    if(url.pathname==='/__qa/interactions') return send('text/html; charset=utf-8',qaPage('团页操作与顺序','group-interaction.js'));
    if (portraitReview && url.pathname==='/__qa/portraits') return send('text/html; charset=utf-8',qaPage('核对作品成员图、历史和返回','portrait-review.js'));
    if (portraitReview && url.pathname==='/__qa/portrait-targets') return send('application/json',JSON.stringify(portraitReview.works));
    if (portraitReview && url.pathname==='/__qa/portrait-review.js') {
      res.setHeader('Cache-Control','no-store');
      return send('text/javascript; charset=utf-8',fs.readFileSync(path.join(__dirname,'portrait-review.js')));
    }
    if(url.pathname==='/__qa/speed-targets') return send('application/json',JSON.stringify(speedTargets()));
    if(url.pathname==='/__qa/alternatives')return send('application/json',JSON.stringify(require('../fixtures/alternative-viewing.cjs')));
    if(url.pathname==='/__qa/mixed-media-routes') return send('application/json',JSON.stringify(require('../fixtures/mixed-media-routes.cjs')));
    if(['/__qa/catalog-speed.js','/__qa/catalog-speed-targets.mjs','/__qa/group-interaction.js','/__qa/qa-journeys.mjs','/__qa/artist-responsive.mjs','/__qa/error-states.js'].includes(url.pathname)) {
      res.setHeader('Cache-Control','no-store');
      return send('text/javascript; charset=utf-8',fs.readFileSync(path.join(__dirname,path.basename(url.pathname))));
    }
    if(url.pathname==='/__qa/inventory') return send('application/json',JSON.stringify(inventory(url.searchParams.get('mode')==='library')));
    if(url.pathname==='/__qa/progress') {
      res.setHeader('Cache-Control','no-store');
      return send('application/json',JSON.stringify({session,rows:rows.length,failed:rows.filter(r=>!r.ok).length,latest:Object.fromEntries(progress),failedDetail:detailFailures>0,detailFailures,recovered}));
    }
    if(readFaults && req.headers['sec-fetch-dest']==='document') {
      const group=registry.find(g=>url.pathname===(g.path||'/artists/'+g.slug));
      if(group)readFaults.add(group.slug);
    }
    if(playerUntilReload && req.headers['sec-fetch-dest']==='document' && url.pathname.startsWith('/artists/')) {
      const next=url.pathname+url.search;
      playerRecovered=playerFailures>0 && playerDocument===next;
      playerDocument=next;
      playerFailures=0;
    }
    if(delayedScripts?.has(url.pathname)){
      fs.appendFileSync(path.join(output,'slow-start.ndjson'),JSON.stringify({file:url.pathname,delayMs:1600})+'\n');
      await new Promise(resolve=>setTimeout(resolve,1600));
    }
    if(playerFault && url.pathname==='/'+playerAsset && (playerOnce ? playerFailures===0 : !playerRecovered)) {
      playerFailures++;
      res.writeHead(playerOnce?503:404,{'Cache-Control':'no-store'}).end();
      return;
    }
    if (untilReload && detailFailures && !recovered && url.pathname==='/' &&
        (['document','iframe'].includes(req.headers['sec-fetch-dest']) || req.headers.accept?.includes('text/html'))) recovered=true;
    if (failStyle && styleFailures===0 && url.pathname==='/'+styleAsset) {
      styleFailures++;
      res.writeHead(503,{'Cache-Control':'no-store'}).end();
      return;
    }
    if (failDetail && !recovered && url.pathname==='/'+detailAsset) {
      detailFailures++;
      if(!untilReload && !persistentFailure)recovered=true;
      res.writeHead(503,{'Cache-Control':'no-store'}).end();
      return;
    }
    if(url.pathname==='/api/catalog') {
      const slug=url.searchParams.get('artist')||'';
      if(slug&&!registry.some(g=>g.slug===slug)) {res.writeHead(404).end();return;}
      if(readFaults && slug) {
        const fail=readFaults.delete(slug);
        if(fail)await new Promise(resolve=>setTimeout(resolve,850));
        fs.appendFileSync(path.join(output,'artist-reads.ndjson'),JSON.stringify({slug,status:fail?503:200})+'\n');
        if(fail) {
          res.writeHead(503,{'Cache-Control':'no-store','Content-Type':'application/json'}).end('{"error":"资料暂时无法读取。"}');
          return;
        }
      }
      const omitCandidates = url.searchParams.get('shape')==='display-v1' && req.headers.prefer?.split(',').some(item=>item.trim()==='omit-stage-candidates');
      const work = !slug && url.searchParams.get('shape')==='display-v1' ? api.findDetailWork(data,api.preferredDetailWork(req.headers.prefer)) : null;
      // Parser-started reads check the access scope before React accepts a response.
      if (url.searchParams.get('shape')==='display-v1') res.setHeader(api.catalogAccessHeader,'public');
      res.setHeader('Vary','Prefer');
      res.setHeader('Cache-Control','private, no-store');
      const applied = [omitCandidates && 'omit-stage-candidates', work && 'work-detail='+work.id].filter(Boolean);
      if(applied.length)res.setHeader('Preference-Applied',applied.join(', '));
      return send('application/json; charset=utf-8',catalog(slug,omitCandidates,work));
    }
    const proxy=http.request({hostname:'127.0.0.1',port:workerPort,path:url.pathname+url.search,method:'GET',headers:{accept:req.headers.accept||'*/*'}},upstream=>{
      res.statusCode=upstream.statusCode;
      for(const key of ['content-type','content-encoding','cache-control','content-length']) if(upstream.headers[key])res.setHeader(key,upstream.headers[key]);
      if(coldRequests)res.setHeader('Cache-Control','no-store');
      // Only the requested work can load its checked publisher images. There
      // is no external fetch proxy and no third-party frame or player.
      const photoPolicy = url.pathname==='/' ? portraitReview?.policies.get(url.searchParams.get('work'))
        : url.pathname==='/artists/xg' ? portraitReview?.xgPolicy : null;
      res.setHeader('Content-Security-Policy',"default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; form-action 'none'" + (photoPolicy || ''));
      upstream.pipe(res);
    });
    proxy.on('error',()=>res.writeHead(502).end());proxy.end();
  }catch(error){if(!res.headersSent)res.writeHead(500);res.end(String(error.message));}
});
server.listen(port,'127.0.0.1',()=>console.log(origin+'/__qa/\n'+output));
