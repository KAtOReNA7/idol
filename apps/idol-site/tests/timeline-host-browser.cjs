'use strict';
// Build the timeline with tests/timeline-host-preview.cjs, then run this command.
// The printed call uses the existing Codex tab API and native keyboard actions.
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {pathToFileURL}=require('node:url');

function serve(){
  const directory=path.resolve(process.argv[2]||'.timeline-host-preview');
  const output=path.resolve(process.argv[3]||'.timeline-host-browser-results');
  const index=fs.readFileSync(path.join(directory,'index.html'),'utf8');
  const html=index.replace('<div id="root">','<output id="qa-errors"></output><script>for(const type of ["error","unhandledrejection","securitypolicyviolation"])window.addEventListener(type,event=>{document.querySelector("#qa-errors").textContent+=event.message||event.reason||event.blockedURI||type});</script><div id="root">');
  const server=http.createServer((request,response)=>{
    const url=new URL(request.url,'http://fixture.invalid');
    const file=/^\/artists\/fixture-[abc]$/.test(url.pathname)||url.pathname==='/'?'index.html':url.pathname.slice(1);
    if(request.method!=='GET'||!['index.html','preview.js','preview.css'].includes(file)){response.writeHead(404).end();return;}
    response.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; form-action 'none'; frame-ancestors 'self'");
    response.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html; charset=utf-8');
    response.end(file==='index.html'?html:fs.readFileSync(path.join(directory,file)));
  });
  server.listen(0,'127.0.0.1',()=>{
    const origin='http://127.0.0.1:'+server.address().port;
    console.log(origin+'/artists/fixture-a?section=updates');
    console.log('nodeRepl.write(await (await import('+JSON.stringify(pathToFileURL(path.join(__dirname,'browser/timeline-controls.mjs')).href)+')).run(iab,'+JSON.stringify(origin)+','+JSON.stringify(output)+'))');
  });
}
if(require.main===module)serve();
exports.run=(...args)=>import('./browser/timeline-controls.mjs').then(module=>module.run(...args));
