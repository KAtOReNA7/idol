'use strict';
// node tests/browser/player-status-server.cjs
const fs=require('node:fs');
const path=require('node:path');
const {build}=require('esbuild');
const {start}=require('./qa-host.cjs');
const {buildCases,buildAlternativeCases}=require('./player-status-cases.cjs');
const root=path.resolve(__dirname,'../..');
const html='text/html; charset=utf-8';
const types={js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',woff2:'font/woff2',woff:'font/woff',
  ttf:'font/ttf',otf:'font/otf'};
const header='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; connect-src \'none\'; img-src \'self\' data:; font-src \'self\'; script-src \'self\'; style-src \'self\' \'unsafe-inline\'; frame-src \'self\'; media-src \'none\'; form-action \'none\'; base-uri \'none\'">'+
  '<link rel="icon" href="data:,"><title>本机播放器故障验收</title>';

async function buildClient(){
  const files=new Map();
  const result=await build({
    absWorkingDir:root,entryPoints:['tests/browser/player-status-app.jsx','tests/browser/player-status-alternative.jsx'],outdir:'player-status',
    write:false,platform:'browser',format:'esm',bundle:true,jsx:'automatic',minify:true,metafile:true,
    define:{'process.env.NODE_ENV':'"production"'},external:['/fonts/*','/artist/*'],logLevel:'silent',
    plugins:[{name:'loopback-player-media',setup(builder){
      // Only the JSX runtime changes. Do not patch controls, timing, style,
      // events, route selection or any part of the production component.
      builder.onLoad({filter:/[\\/]components[\\/]work-video-player\.tsx$/},({path:file})=>({
        loader:'tsx',contents:'/** @jsxImportSource loopback-player-media */\n'+fs.readFileSync(file,'utf8'),
      }));
      builder.onResolve({filter:/^loopback-player-media\/jsx-runtime$/},()=>({path:path.join(__dirname,'player-status-media.cjs')}));
      builder.onLoad({filter:/[\\/](?:data[\\/]snapshot|private[\\/]|app[\\/](?:api[\\/]|chatgpt-auth)|lib[\\/]idol[\\/](?:catalog|native-storage|snapshot-fallback|http|feishu)\.)/},
        ()=>{throw Error('禁止读取站点目录、私人记录及存储依赖');});
    }}],
  });
  const inputs=result.metafile.inputs;
  if(!inputs['components/catalog/work-detail.tsx']||
    !inputs['components/work-video-player.tsx']?.imports.some(ref=>ref.path==='tests/browser/player-status-media.cjs')){
    throw Error('本机播放器隔离未生效');
  }
  for(const output of result.outputFiles)files.set('/'+path.basename(output.path),output.contents);
  const keys={};
  for(const view of ['mv','stage']){
    const samples=buildCases(view);
    keys[view]=samples.map(t=>t.key).filter(name=>name!=='drip').join(',');
    for(const sample of samples){
      const {key,css}=sample;
      if(!files.has(css))files.set(css,fs.readFileSync(path.join(root,'app',css)));
      files.set('/'+view+'/'+key,header+'<link rel="stylesheet" href="/player-status-app.css"><link rel="stylesheet" href="'+css+'">'+
        '<div id="root"></div><script type="application/json" id="sample">'+JSON.stringify(sample).replaceAll('<','\\u003c')+
        '</script><script type="module" src="/player-status-app.js"></script></html>');
    }
  }
  const alternatives=buildAlternativeCases();
  for(const view of ['','mv','stage']){
    const samples=alternatives.filter(item=>!view||item.view===view);
    files.set('/alternative'+(view?'/'+view:''),header+'<link rel="stylesheet" href="/player-status-app.css">'+
      '<div id="root"></div><textarea id="focus-probe" aria-label="仅测试焦点，不保存" autocomplete="off"></textarea>'+
      '<pre id="results">running</pre><script type="application/json" id="samples">'+JSON.stringify(samples).replaceAll('<','\\u003c')+
      '</script><script type="module" src="/player-status-alternative.js"></script></html>');
  }
  for(const [url,content] of files){
    if(!url.endsWith('.css'))continue;
    for(const [,src] of Buffer.from(content).toString('utf8').matchAll(/url\(["']?(\/(?:fonts|artist)\/[\w/-]+\.(?:woff2?|ttf|otf))["']?\)/g)){
      const file=path.join(root,'public',src);
      if(fs.existsSync(file)&&!files.has(src))files.set(src,fs.readFileSync(file));
    }
  }
  files.set('/player-status-runner.js',fs.readFileSync(path.join(__dirname,'player-status-runner.js')));
  files.set('/',header+'<style>body{font:15px system-ui;margin:8px}iframe{display:block;border:0}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style>'+
    '<output data-mv="'+keys.mv+'" data-stage="'+keys.stage+'">准备中</output><section></section>'+
    '<pre id="results">running</pre><script type="module" src="/player-status-runner.js"></script></html>');
  return files;
}

async function startPlayerStatus(){
  const files=await buildClient();
  return start({route({url,reply}){
    // A real browser image decode error, then an inert, local document with
    // no player, messages, redirects, scripts, external links or media.
    if(url.pathname==='/__player/broken.jpg')return reply('invalid local image','image/jpeg');
    if(url.pathname==='/__player/blank')return reply('<!doctype html><html lang="zh-CN"><title>本机空文档</title></html>',html);
    if(!files.has(url.pathname))return reply('仅供本机播放器检查',undefined,404);
    const type=types[path.extname(url.pathname).slice(1)]??html;
    return reply(files.get(url.pathname),type,200,type===html?'no-store':'private, max-age=300');
  }});
}
if(require.main===module)startPlayerStatus().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={startPlayerStatus};
