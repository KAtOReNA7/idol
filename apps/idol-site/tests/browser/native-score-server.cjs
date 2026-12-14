'use strict';
// node tests/browser/native-score-server.cjs 8898
// No upstream HTTP, browser launch, credentials, private records or disk DB.
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {buildSync}=require('esbuild');
const {targets,syntheticCatalog,createNativeFixture}=require('./native-score-fixture.cjs');
const root=path.resolve(__dirname,'../..');
const json='application/json; charset=utf-8',html='text/html; charset=utf-8';
const types={js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',woff2:'font/woff2',woff:'font/woff',
  ttf:'font/ttf',otf:'font/otf',webp:'image/webp',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg'};
const policy="default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; frame-src 'self'; media-src 'none'; frame-ancestors 'self'; form-action 'none'; base-uri 'none'";
const page=title=>'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><title>本机模拟评分 · '+title+'</title>';

function buildClient(){
  const files=new Map();
  const result=buildSync({
    absWorkingDir:root,entryPoints:['tests/browser/native-score-app.jsx'],outdir:'native-score',write:false,
    platform:'browser',format:'esm',bundle:true,jsx:'automatic',minify:true,metafile:true,
    define:{'process.env.NODE_ENV':'"production"'},external:['/fonts/*','/artist/*'],logLevel:'silent',
  });
  if(Object.keys(result.metafile.inputs).some(f=>/^(?:data\/snapshot|app\/(?:api\/|chatgpt-auth)|lib\/idol\/(?:catalog|native-storage|snapshot-fallback|http|feishu)\.)/.test(f))){
    throw Error('出现非公开目录依赖');
  }
  for(const output of result.outputFiles)files.set('/'+path.basename(output.path),output.contents);
  for(const [slug,target] of targets){
    const theme=slug==='xg'?'expanded':slug==='kissoflife'?'kiof':slug;
    const css='/theme-'+slug+'.css';
    files.set(css,fs.readFileSync(path.join(root,'app',theme+'-experience.css')));
    files.set('/'+slug,page(target.group.name+' · '+target.work.song)+
      '<link rel="stylesheet" href="/native-score-app.css"><link rel="stylesheet" href="'+css+'">'+
      '<div id="root">正在读取本机模拟数据…</div><script type="module" src="/native-score-app.js"></script></html>');
    for(const src of target.assets)files.set(src,fs.readFileSync(path.join(root,'public',src)));
  }
  // Serve only locally referenced fonts and the exact public assets above.
  for(const [url,content] of files){
    if(!url.endsWith('.css'))continue;
    const css=Buffer.from(content).toString('utf8');
    for(const [,src] of css.matchAll(/url\(["']?(\/fonts\/[\w/-]+\.(?:woff2?|ttf|otf))["']?\)/g)){
      const file=path.join(root,'public',src);
      if(fs.existsSync(file))files.set(src,fs.readFileSync(file));
    }
  }
  files.set('/native-score-runner.js',fs.readFileSync(path.join(__dirname,'native-score-runner.js')));
  files.set('/run',page('六首作品')+
    '<style>body{font:15px system-ui;margin:10px}iframe{display:block;border:0}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style>'+
    '<output>准备中</output><section></section><pre id="results">running</pre><script type="module" src="/native-score-runner.js"></script></html>');
  files.set('/',page('目录')+'<h1>本机成员评分</h1><p>仅供测试。成员评分与备注只写入本机内存。播放、外部链接与作品保存均未开放。</p>'+
    [...targets].map(([slug,t])=>'<p>'+t.group.name+' · '+t.work.song+' · '+t.portraits[0].name+
      '　<a href="/'+slug+'">定位照片</a>　<a href="/'+slug+'?open">展开评分</a>　<a href="/'+slug+'?guest">只读访客</a></p>').join('')+
    [320,390,1440].map(width=>'<p><a href="/run?width='+width+'">'+width+' px 批量验收</a></p>').join('')+'</html>');
  return files;
}

async function startNativeScoreServer(port=8898){
  const files=buildClient();
  const sessions=new Map();
  const server=http.createServer(async(req,res)=>{
    const send=(status,body={error:'FIXTURE_ONLY'},type=json)=>{
      res.writeHead(status,{'Content-Type':type,'Content-Security-Policy':policy,
        'Cache-Control':'no-store','Referrer-Policy':'same-origin','Cross-Origin-Resource-Policy':'same-origin',
        'X-Content-Type-Options':'nosniff'});
      res.end(type===json?JSON.stringify(body):body);
    };
    try{
      const host='127.0.0.1:'+server.address().port,origin='http://'+host;
      if(req.headers.host!==host||!req.url.startsWith('/')||req.url.startsWith('//')||
        req.headers.authorization||req.headers.origin&&req.headers.origin!==origin)return send(403);
      const url=new URL(req.url,origin);
      if(url.origin!==origin)return send(403);
      if(req.method==='GET'&&files.has(url.pathname)){
        const type=types[path.extname(url.pathname).slice(1)]||html;
        return send(200,files.get(url.pathname),type);
      }
      const key=req.headers['x-score-fixture'];
      const [,slug,scope]=/^([a-z]+)-(320|390|1440|manual|guest)$/.exec(key)||[];
      const target=targets.get(slug);
      if(req.headers.cookie||!target)return send(403);
      const info={videoId:target.videoId,portraits:target.portraits};
      if(scope==='guest'){
        if(req.method==='GET'&&req.url==='/score/state')return send(200,{...info,catalog:syntheticCatalog(target)});
        return send(403);
      }
      if(!sessions.has(key))sessions.set(key,createNativeFixture(target));
      const fixture=await sessions.get(key);
      if(req.method==='GET'){
        if(req.url==='/score/state')return send(200,{...info,...await fixture.state()});
        if(req.url==='/api/records?table=works&id='+target.work.id)return send(200,await fixture.read('works',target.work.id));
        const rating=fixture.catalog.ratings.find(r=>req.url==='/api/records?table=ratings&id='+r.id);
        return rating?send(200,await fixture.read('ratings',rating.id)):send(404);
      }
      if(req.method!=='POST')return send(405);
      if(req.headers.origin!==origin||req.headers['content-type']?.split(';')[0].trim()!=='application/json')return send(403);
      const chunks=[];let length=0;
      for await(const chunk of req){
        length+=chunk.length;
        if(length>8192)return send(413);
        chunks.push(chunk);
      }
      let input;
      try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}
      catch{return send(400);}
      if(req.url==='/api/save')return send(...await fixture.save(input));
      if(JSON.stringify(input)!=='{}'||scope==='manual')return send(403);
      if(fixture.busy)return send(409);
      if(req.url==='/score/reset'){
        sessions.set(key,createNativeFixture(target));
        fixture.close();await sessions.get(key);
      }else if(req.url==='/score/fail'&&slug==='lesserafim')fixture.arm();
      else return send(404);
      return send(200,{ok:true});
    }catch{
      if(!res.headersSent)return send(500,{error:'FIXTURE_ERROR'});
      res.end();
    }
  });
  server.once('close',()=>{for(const fixture of sessions.values())fixture.then(value=>value.close());});
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
  return server;
}

if(require.main===module){
  startNativeScoreServer(Number(process.argv[2]??8898)).then(server=>{
    const url='http://127.0.0.1:'+server.address().port+'/';
    console.log('本机目录 '+url+'\n'+[...targets.keys()].map(slug=>url+slug+'?open').join('\n'));
    console.log([320,390,1440].map(width=>url+'run?width='+width).join('\n'));
  }).catch(error=>{console.error(error);process.exitCode=1;});
}
module.exports={startNativeScoreServer};
