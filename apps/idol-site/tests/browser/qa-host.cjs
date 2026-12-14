'use strict';
// These pages run only inside a locally opened Codex tab. They never forward
// browser credentials, non-GET methods, redirects or external media requests.
const http=require('node:http');
const {randomUUID}=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const loopback=value=>{
  const url=new URL(value);
  if(url.protocol!=='http:'||!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||
     !url.port||url.username||url.password)throw Error('只能使用本机匿名预览');
  return url.origin;
};
const save=(filename,result)=>{
  if(!filename)return;
  fs.mkdirSync(path.dirname(filename),{recursive:true});
  const temporary=filename+'.'+randomUUID()+'.tmp';
  fs.writeFileSync(temporary,JSON.stringify(result,null,2)+'\n');
  // Windows file viewers and indexers briefly hold an open destination
  // handle. Keep the previous complete receipt until its replacement succeeds.
  for(let attempt=0;;attempt++){
    try{fs.renameSync(temporary,filename);break;}
    catch(error){
      if(!['EBUSY','EPERM','EACCES'].includes(error.code)||attempt===7)throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,15*2**attempt);
    }
  }
};
const policy="default-src 'self' data: blob:; connect-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; form-action 'none'; frame-ancestors 'self'; base-uri 'none'";
async function preview(base,route,headers={}){
  const origin=loopback(base),url=new URL(route,origin);
  if(url.origin!==origin||url.username||url.password)throw Error('本地预览地址无效');
  return fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(40000)});
}
async function requireAnonymous(base){
  const status=await preview(base,'/__qa/progress');
  if(!status.ok||!(await status.json()).session)throw Error('请先启动匿名测试服务 tests/browser/journey-server.cjs');
  const response=await preview(base,'/api/catalog?shape=display-v1');
  if(!response.ok||response.headers.get('x-catalog-access')==='owner')throw Error('需要匿名目录');
  const catalog=await response.json();
  for(const table of ['groups','members','works','ratings']){
    if(!Array.isArray(catalog[table])||catalog[table].some(row=>
      ['note','memory','watched'].some(key=>row[key])||
      ['score','stageScore','stylingScore','favorite','average'].some(key=>row[key]!=null))){
      throw Error('预览数据应清空个人记录');
    }
  }
  return catalog;
}

function start({title,run,config,receive,route}){
  const token=randomUUID(),id='/__codex/'+token;
  let origin;
  const server=http.createServer(async(req,res)=>{
    const reply=(body,type='text/plain; charset=utf-8',status=200,cache='no-store')=>{
      res.writeHead(status,{'Content-Type':type,'Content-Security-Policy':policy,'Cache-Control':cache,'X-Content-Type-Options':'nosniff'});
      res.end(body);
    };
    try{
      if(req.headers.host!==new URL(origin).host)return reply('Invalid host',undefined,403);
      const url=new URL(req.url,origin);
      if(url.origin!==origin)return reply('Invalid origin',undefined,403);
      if(run&&req.method==='GET'&&url.pathname===id){
        const parameters=JSON.stringify(config).replaceAll('<','\\u003c');
        const page='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>'+title+'</title><link rel="icon" href="data:,">'+
          '<style>body{font:15px system-ui;margin:8px}iframe{border:0;display:block}pre{white-space:pre-wrap;overflow-wrap:anywhere}h1{font-size:17px}</style>'+
          '<h1>'+title+'</h1><output id="status">准备中</output><section></section><pre id="results">running</pre><script type="module">'+
          'const status=document.querySelector("output"),results=document.querySelector("pre");'+
          'const send=async(row)=>{const res=await fetch(location.pathname,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(row)});if(!res.ok)throw Error(await res.text());return res.json();};'+
          'try{const result=await ('+run.toString()+')('+parameters+',status,send);results.textContent=JSON.stringify(result,null,2);status.textContent=result.status;document.title=result.status+" · "+document.title;}'+
          'catch(error){const failure={status:"failed",error:String(error)};results.textContent=JSON.stringify(failure);status.textContent=failure.error;document.title="failed · "+document.title;await send(failure);}</script></html>';
        return reply(page,'text/html; charset=utf-8');
      }
      if(receive&&req.method==='POST'&&url.pathname===id&&req.headers.origin===origin&&req.headers['content-type']==='application/json'){
        const pieces=[];
        let length=0;
        for await(const chunk of req){
          length+=chunk.length;
          if(length>4000000)throw Error('单次验收回执过长');
          pieces.push(chunk);
        }
        const row=JSON.parse(Buffer.concat(pieces).toString('utf8'));
        const receipt=await receive(row);
        // Batch runners finish only after the last browser result reaches disk.
        // Interactive keyboard/screenshot drivers keep the local host until closed.
        if(run&&(row.finish===true||row.status==='failed')){
          if(row.status==='failed'||receipt?.status!=='passed')process.exitCode=1;
          res.once('finish',()=>server.close());
        }
        return reply(JSON.stringify(receipt??{ok:true}),'application/json');
      }
      if(req.method!=='GET')return reply('Read-only fixture',undefined,405);
      if(url.pathname==='/favicon.ico')return reply('',undefined,204);
      await route({url,req,res,reply});
    }catch(error){
      if(!res.headersSent)reply(String(error),undefined,500);
      else res.destroy();
    }
  });
  return new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(0,'127.0.0.1',()=>{
      origin='http://127.0.0.1:'+server.address().port;
      const url=origin+(run?id:'');
      console.log(url);
      resolve({origin,url,server});
    });
  });
}
// Preserve the existing public GET surface without ever acting as a general
// network proxy. UDTT's restricted viewer is deliberately unavailable here.
async function appResponse(base,{url,req,res},{catalog,observer='',fallback=false}={}){
  const name=url.pathname;
  const allowed=name==='/'||name.startsWith('/artists/')||name==='/api/catalog'||
    /^\/api\/(?:media|posters|build-assets)\//.test(name)||
    !name.startsWith('/api/')&&/\.(?:m?js|css|woff2?|ttf|otf|svg|webp|png|jpe?g|avif|ico|json)$/i.test(name);
  if(!allowed)return {status:fallback&&name==='/api/editorial-assets/viewer'?503:404,
    type:'text/plain',body:Buffer.from('Public fixture only')};
  const headers={accept:req.headers.accept||'*/*'};
  if(req.headers.prefer)headers.prefer=req.headers.prefer;
  const response=await preview(base,url.pathname+url.search,headers);
  const type=response.headers.get('content-type')||'application/octet-stream';
  let body=Buffer.from(await response.arrayBuffer());
  if(name==='/api/catalog'){
    if(response.headers.get('x-catalog-access')==='owner')throw Error('拒绝本人目录');
    res.setHeader('X-Catalog-Access','public');
    if(response.ok&&catalog)body=Buffer.from(JSON.stringify(catalog(JSON.parse(body))));
  }
  if(type.startsWith('text/html')&&observer){
    const script='<script>window.qaErrors=[];addEventListener("error",event=>{if(event.error)window.qaErrors.push("error")});addEventListener("unhandledrejection",()=>window.qaErrors.push("unhandledrejection"));('+observer.toString()+')();</script>';
    body=Buffer.from(body.toString('utf8').replace(/<head\b[^>]*>/i,match=>match+script));
  }
  return {type,status:response.status,body};
}
// Put failures in the visible fixture document. Never collect user text,
// component arguments, request bodies, console histories or stack traces.
function showScriptErrors(){
  function report(event){
    if(event.type==='error'&&!event.error)return;
    const show=()=>{
      const node=document.createElement('output');
      node.setAttribute('data-qa-error','');
      node.textContent=event.type==='error'?'本机脚本执行失败':'本机异步操作失败';
      document.body.append(node);
    };
    if(document.body)show();
    else document.addEventListener('DOMContentLoaded',show,{once:true});
  }
  addEventListener('error',report);
  addEventListener('unhandledrejection',report);
}
module.exports={loopback,save,preview,requireAnonymous,start,appResponse,showScriptErrors,policy};
