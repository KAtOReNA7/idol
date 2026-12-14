'use strict';
// node tests/browser/cover-geometry-server.cjs
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {build}=require('esbuild');
const {root,forbidden,buildPlan,coverFile}=require('./cover-geometry-cases.cjs');
const {widths,createResults}=require('./cover-geometry-results.cjs');
const json=value=>JSON.stringify(value).replaceAll('<','\\u003c');
const header='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<title>封面与播放按钮</title><link rel="icon" href="data:,">';
const types={js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',ttf:'font/ttf',otf:'font/otf',woff:'font/woff',woff2:'font/woff2'};
const html='text/html; charset=utf-8';
async function buildClient(rows){
  const output=await build({absWorkingDir:root,entryPoints:['tests/browser/cover-geometry-app.jsx'],outdir:'cover-geometry',
    bundle:true,write:false,jsx:'automatic',platform:'browser',format:'esm',minify:true,metafile:true,logLevel:'silent',
    external:['/fonts/*','/artist/*'],define:{'process.env.NODE_ENV':'"production"'},
    plugins:[{name:'public-components',setup(builder){
      builder.onLoad({filter:forbidden},()=>{throw Error('禁止读取站点目录和私人存储');});
    }}]});
  for(const file of ['components/catalog/work-detail.tsx','components/work-video-player.tsx']){
    if(!output.metafile.inputs[file])throw Error('未加载真实播放器组件');
  }
  const files=new Map(output.outputFiles.map(file=>['/'+path.basename(file.path),file.contents]));
  files.set('/cover-geometry-runner.js',fs.readFileSync(path.join(__dirname,'cover-geometry-runner.js')));
  const groups=Object.groupBy(rows,row=>row.slug);
  for(const [slug,samples] of Object.entries(groups)){
    const css=samples[0].css;
    files.set(css,fs.readFileSync(path.join(root,'app',css)));
    files.set('/theme/'+slug,header+'<link rel="stylesheet" href="/cover-geometry-app.css"><link rel="stylesheet" href="'+css+'">'+
      '<div id="root"></div><script id="sample" type="application/json">'+json(samples)+
      '</script><script src="/cover-geometry-app.js" type="module"></script></html>');
  }
  for(const [url,source] of files){
    if(!url.endsWith('.css'))continue;
    for(const [,name] of Buffer.from(source).toString('utf8').matchAll(/url\(["']?(\/(?:fonts|artist)\/[\w/-]+\.(?:ttf|otf|woff2?))["']?\)/g)){
      const file=path.join(root,'public',name);
      if(fs.existsSync(file)&&!files.has(name))files.set(name,fs.readFileSync(file));
    }
  }
  return {files,groups:Object.fromEntries(Object.entries(groups).map(([slug,items])=>[slug,items.map(row=>row.work.id)]))};
}
async function startCoverGeometry(plan=buildPlan()){
  const {rows,assets}=plan;
  const {files,groups}=await buildClient(rows);
  const {done,read,accept}=createResults(rows);
  const submit='/measure/'+randomUUID();
  let origin;
  const server=http.createServer(async(req,res)=>{
    const reply=(body,type='text/plain; charset=utf-8',status=200,cache=false)=>{
      const parent=req.url==='/'||req.url.startsWith('/?');
      const policy="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; "+
        "form-action 'none'; base-uri 'none'; media-src 'none'; object-src 'none'; frame-ancestors 'self'; "+
        (parent?"frame-src 'self'; connect-src 'self'":"frame-src 'none'; connect-src 'none'");
      res.writeHead(status,{'Content-Type':type,'Content-Security-Policy':policy,'X-Content-Type-Options':'nosniff',
        'Cache-Control':cache?'private, max-age=600':'no-store','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin'});
      res.end(body);
    };
    try{
      const url=new URL(req.url,origin);
      if(req.headers.host!==new URL(origin).host||url.origin!==origin)return reply('来源无效',undefined,403);
      const name=url.pathname;
      if(req.method==='POST'&&name===submit){
        if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return reply('来源无效',undefined,403);
        const data=[];
        let length=0;
        for await(const chunk of req){
          length+=chunk.length;
          if(length>128000)return reply('分段过大',undefined,413);
          data.push(chunk);
        }
        return reply(json(accept(JSON.parse(Buffer.concat(data).toString('utf8')))),'application/json');
      }
      if(req.method!=='GET')return reply('限定本机验收',undefined,405);
      if(name==='/'){
        const config={groups,widths,submit,done:[...done.keys()]};
        return reply(header+'<style>body{font:15px system-ui}iframe{border:0;display:block}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style>'+
          '<output>准备中</output><section></section><pre id="results">running</pre><script id="plan" type="application/json">'+
          json(config)+'</script><script src="/cover-geometry-runner.js" type="module"></script></html>',html);
      }
      if(name==='/results'||name==='/rows')return reply(json(read(url.searchParams,name==='/rows')),'application/json');
      if(files.has(name)){
        const type=types[path.extname(name).slice(1)]??html;
        return reply(files.get(name),type,200,type!==html);
      }
      const asset=assets.get(name);
      if(asset?.kind==='local'){
        const file=coverFile(name);
        if(file)return reply(await fs.promises.readFile(file),asset.mime,200,true);
      }
      if(asset?.kind==='placeholder')return reply('<svg xmlns="http://www.w3.org/2000/svg" width="'+asset.width+'" height="'+asset.height+'"></svg>','image/svg+xml',200,true);
      return reply('无此公开封面或检查路径',undefined,404);
    }catch{return reply('无效的测量请求',undefined,400);}
  });
  return new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(0,'127.0.0.1',()=>{
      origin='http://127.0.0.1:'+server.address().port;
      console.log(origin);
      resolve({origin,server});
    });
  });
}
if(require.main===module)startCoverGeometry().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={startCoverGeometry};
