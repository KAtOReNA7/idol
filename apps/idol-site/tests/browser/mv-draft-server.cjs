'use strict';
// node tests/browser/mv-draft-server.cjs
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {build}=require('esbuild');
const {themeMap}=require('./score-recovery-server.cjs');
const {entries,createDraftFixture}=require('./mv-draft-fixture.cjs');
const root=path.resolve(__dirname,'../..');
const json='application/json; charset=utf-8';
const types={js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',woff2:'font/woff2',woff:'font/woff',
  ttf:'font/ttf',otf:'font/otf',webp:'image/webp',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg'};
const policy="default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; frame-src 'self'; media-src 'none'; frame-ancestors 'self'; form-action 'none'; base-uri 'none'";
const head='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><title>本机 MV 成员评分验收</title>';

async function buildClient(){
  const files=new Map();
  const result=await build({
    absWorkingDir:root,entryPoints:['tests/browser/mv-draft-app.jsx'],outdir:'mv-draft',write:false,
    platform:'browser',format:'esm',bundle:true,jsx:'automatic',minify:true,metafile:true,
    define:{'process.env.NODE_ENV':'"production"'},external:['/fonts/*','/artist/*'],logLevel:'silent',
    plugins:[{name:'public-only',setup(builder){
      builder.onLoad({filter:/[\\/](?:data[\\/]snapshot|private[\\/]|app[\\/](?:api[\\/]|chatgpt-auth)|lib[\\/]idol[\\/](?:catalog|native-storage|snapshot-fallback|http|feishu)\.)/},
        ()=>{throw Error('禁止读取私人数据、鉴权及生产存储依赖');});
    }}],
  });
  for(const output of result.outputFiles)files.set('/'+path.basename(output.path),output.contents);
  const themes=themeMap();
  for(const [name,{target,fallbacks=[]}] of entries){
    const {css}=themes.find(theme=>theme.slug===target.slug);
    files.set(css,fs.readFileSync(path.join(root,'app',css)));
    files.set('/'+name,head+'<link rel="stylesheet" href="/mv-draft-app.css"><link rel="stylesheet" href="'+css+'">'+
      '<div id="root">本机模拟记录载入中</div><script type="module" src="/mv-draft-app.js"></script></html>');
    if(fallbacks.some(src=>!/^\/artist\/(?:atheart|stayc)\/[\w/-]+\.(?:png|webp)$/.test(src)))throw Error('未允许的成员资料图');
    for(const src of [...target.assets,...fallbacks]){
      if(!files.has(src))files.set(src,fs.readFileSync(path.join(root,'public',src)));
    }
  }
  for(const [url,content] of files){
    if(!url.endsWith('.css'))continue;
    for(const [,src] of Buffer.from(content).toString('utf8').matchAll(/url\(["']?(\/(?:fonts|artist)\/[\w/-]+\.(?:woff2?|ttf|otf))["']?\)/g)){
      const file=path.join(root,'public',src);
      if(fs.existsSync(file))files.set(src,fs.readFileSync(file));
    }
  }
  files.set('/mv-draft-runner.js',fs.readFileSync(path.join(__dirname,'mv-draft-runner.js')));
  files.set('/',head+'<style>body{font:15px system-ui;margin:8px}iframe{display:block;border:0}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style>'+
    '<output data-entries="'+[...entries.keys()].join(',')+'">准备中</output><section></section><pre id="results">running</pre><script type="module" src="/mv-draft-runner.js"></script></html>');
  return files;
}
async function startDraftServer(port=0){
  const files=await buildClient();
  const sessions=new Map();
  const server=http.createServer(async(req,res)=>{
    const send=(status,body={error:'FIXTURE_ONLY'},type=json)=>{
      const cache=/^(?:image|font)\//.test(type)?'private, max-age=300':'no-store';
      res.writeHead(status,{'Content-Type':type,'Content-Security-Policy':policy,'Cache-Control':cache,
        'Referrer-Policy':'same-origin','Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff'});
      res.end(type===json?JSON.stringify(body):body);
    };
    try{
      const host='127.0.0.1:'+server.address().port,origin='http://'+host;
      if(req.headers.host!==host||!req.url.startsWith('/')||req.url.startsWith('//')||
        req.headers.authorization||req.headers.origin&&req.headers.origin!==origin)return send(403);
      const url=new URL(req.url,origin);
      if(url.origin!==origin)return send(403);
      if(req.method==='GET'&&files.has(url.pathname)){
        const type=types[path.extname(url.pathname).slice(1)]||'text/html; charset=utf-8';
        return send(200,files.get(url.pathname),type);
      }
      const key=req.headers['x-mv-draft'];
      const reverse=key?.startsWith('reverse-')??false;
      const pattern=reverse?/^reverse-(native)-(draft|saving|retry)-(320|390|1440)$/:/^([a-z]+)-(draft|retryA|retryB)-(320|390|1440)$/;
      const [,entry,scenario]=pattern.exec(key)||[];
      if(req.headers.cookie||!entries.has(entry))return send(403);
      const fixture=await sessions.get(key);
      if(req.method==='GET')return fixture?send(...await fixture.read(req.url)):send(404);
      if(req.method!=='POST')return send(405);
      if(req.headers.origin!==origin||req.headers['content-type']?.split(';')[0].trim()!=='application/json')return send(403);
      const chunks=[];let length=0;
      for await(const chunk of req){
        length+=chunk.length;
        if(length>8192)return send(413);
        chunks.push(chunk);
      }
      const raw=Buffer.concat(chunks).toString('utf8');
      if(req.url==='/draft/start'&&raw==='{}'){
        if(fixture?.busy)return send(409);
        if(sessions.has(key)&&await sessions.get(key)!==fixture)return send(409);
        fixture?.close();
        const pending=createDraftFixture(entry,scenario,reverse);
        sessions.set(key,pending);
        return send(200,await (await pending).state());
      }
      return fixture?send(...await fixture.save(req.url,raw)):send(403);
    }catch{
      if(!res.headersSent)return send(500,{error:'FIXTURE_ERROR'});
      res.end();
    }
  });
  server.once('close',()=>{for(const fixture of sessions.values())fixture.then(value=>value.close());});
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
  return server;
}
if(require.main===module)startDraftServer(Number(process.argv[2]??0)).then(server=>{
  console.log('本机作品详情页验收 http://127.0.0.1:'+server.address().port+'/');
}).catch(error=>{console.error(error);process.exitCode=1;});
module.exports={startDraftServer};
