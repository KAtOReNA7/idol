'use strict';
// Only an empty catalog and in-memory backup listings. No download or account.
const path=require('node:path');
const {buildSync}=require('esbuild');
const {start}=require('./qa-host.cjs');
const bundle=buildSync({
  stdin:{resolveDir:path.resolve(__dirname,'../..'),loader:'jsx',contents:`
    import {createRoot} from 'react-dom/client';
    import './app/globals.css';
    import Manage from './app/manage/page';
    const menu=letter=>({ready:true,capturedAt:'2026-10-11T01:02:03Z',parts:[1,2].map(part=>({
      part,bytes:1000000*part,url:'/api/manage/backup?snapshot=00000000-0000-4000-8000-000000000000&manifest='+letter.repeat(64)+'&part='+part}))});
    const responses=[menu('a'),null,{ready:false},menu('b')];
    window.fetch=async (url,options={})=>{
      if(options.method && options.method!=='GET')throw Error('只读');
      if(url==='/api/catalog?shape=display-v1')return Response.json({members:[],groups:[]});
      if(url!=='/api/manage/backup'||!responses.length)throw Error('仅限合成目录');
      const next=responses.shift();
      if(next===null){
        await new Promise(resolve=>setTimeout(resolve,900));
        return Response.json({},{status:503});
      }
      return Response.json(next);
    };
    createRoot(document.getElementById('root')).render(<Manage/>);`},
  outdir:'backup-check',write:false,platform:'browser',format:'esm',bundle:true,jsx:'automatic',
  minify:true,metafile:true,external:['/fonts/*','/artist/*'],define:{'process.env.NODE_ENV':'"production"'},
});
if(Object.keys(bundle.metafile.inputs).some(file=>/^(?:app\/api|data|private|lib\/idol)\//.test(file)))throw Error('不应包含任何站点数据');
const files=new Map(bundle.outputFiles.map(file=>['/'+path.basename(file.path),file.contents]));
const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<title>本机合成备份目录</title><link rel="icon" href="data:,"><link rel="stylesheet" href="/stdin.css">'+
  '<div id="root"></div><script type="module" src="/stdin.js"></script></html>';
start({route({url,reply}){
  if(url.pathname==='/')return reply(html,'text/html; charset=utf-8');
  if(files.has(url.pathname))return reply(files.get(url.pathname),url.pathname.endsWith('.js')?'text/javascript':'text/css');
  return reply('不提供真实目录或下载',undefined,404);
}}).catch(e=>{console.error(e);process.exitCode=1;});
