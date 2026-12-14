// Build only. Start the loopback server printed below, then use the Codex browser.
import python from '../scripts/python-command.cjs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const tests=path.dirname(fileURLToPath(import.meta.url));
const cases=['names','records-public','records-owner','home','guards','direct-groups','direct-detail','mixed-ids','parallel-index','back-pending','import-error','timeout'];
export async function buildCatalogFixtures(defaultCase='all'){
  const directory=process.argv.slice(2).find(arg=>!arg.startsWith('--'));
  const out=directory?path.resolve(directory):await fs.mkdtemp(path.join(os.tmpdir(),'idol-qa-'));
  const bundle=await build({
    absWorkingDir:path.dirname(tests),
    entryPoints:{fixture:'tests/catalog-module-browser.entry.jsx',records:'tests/personal-record-search-browser.entry.jsx',names:'tests/catalog-name-search-browser.entry.jsx'},
    outdir:out,bundle:true,platform:'browser',format:'esm',splitting:true,chunkNames:'chunks/[name]-[hash]',
    jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},metafile:true,minify:true,write:false,
    external:['/fonts/*','/artist/*','/images/*'],
    plugins:[{name:'unused-artist-themes',setup(b){
      b.onResolve({filter:/\.css\?url$/},a=>({path:a.path,namespace:'theme-url'}));
      b.onLoad({filter:/.*/,namespace:'theme-url'},()=>({contents:'export default undefined'}));
    }}],
  });
  const invalid=Object.keys(bundle.metafile.inputs).filter(name=>
    /^(?:data\/snapshot|app\/(?:api\/|chatgpt-auth)|lib\/idol\/(?:catalog|native-storage|snapshot-fallback|http|feishu)\.)/.test(name));
  if(invalid.length)throw Error('Unexpected fixture dependency '+invalid.join(', '));
  await fs.mkdir(path.join(out,'chunks'),{recursive:true});
  for(const file of bundle.outputFiles)await fs.writeFile(file.path,file.contents);
  // The real home page and shared stylesheet use exactly these three public files.
  for(const name of [
    'fonts/hearts2hearts/Inter-Latin-Variable.woff2',
    'artist/ive/love-dive/starship-april.webp',
    'artist/illit/redesign-20261025/real-me-41.jpg',
  ]){
    await fs.mkdir(path.dirname(path.join(out,name)),{recursive:true});
    await fs.copyFile(path.join(tests,'../public',name),path.join(out,name));
  }
  await fs.copyFile(path.join(tests,'catalog-module-browser-server.py'),path.join(out,'server.py'));
  const head='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,">';
  await fs.writeFile(path.join(out,'index.html'),head+`
<title>本机目录验收</title>
<pre id="results" hidden>running</pre><div id="fixture"></div>
<script type="module">
  // The frame identifies its own run even after the app replaces the URL and reloads.
  const holder=window.frameElement;
  const scenario=holder?.dataset.scenario||${JSON.stringify(defaultCase==='all'?'home':defaultCase)};
  const run=holder?.dataset.run||crypto.randomUUID();
  if(!${JSON.stringify(cases)}.includes(scenario)||!/^[a-f0-9-]{36}$/.test(run))throw Error('Invalid fixture');
  const data=document.documentElement.dataset;
  data.fixtureScenario=scenario;
  data.fixtureRun=run;
  data.fixtureReloaded=String(location.pathname==='/'&&location.search==='?view=groups');
  const entry=scenario==='names'?'names':scenario.startsWith('records-')?'records':'fixture';
  const base='/cases/'+scenario+'/'+run+'/'+entry;
  const style=document.createElement('link');
  style.rel='stylesheet';
  style.href=base+'.css';
  const loaded=new Promise((resolve,reject)=>{style.onload=resolve;style.onerror=reject;});
  document.head.append(style);
  try{await loaded;await import(base+'.js');}
  catch(error){document.querySelector('#results').textContent=JSON.stringify({scenario,status:'failed',error:String(error)});}
</script></html>`);
  for(const width of [390,1280]){
    await fs.writeFile(path.join(out,'viewer-'+width+'.html'),head+`
<title>本机目录验收 ${width}</title>
<style>body{margin:0;background:#eee;font:14px system-ui}iframe{border:0;background:white;display:block}pre{white-space:pre-wrap;overflow-wrap:anywhere}h1{font-size:18px}</style>
<h1 id="summary">正在运行</h1><section></section><pre id="results">running</pre>
<script type="module">
  const all=${JSON.stringify(cases)};
  const selection=new URLSearchParams(location.search).get('case')||${JSON.stringify(defaultCase)};
  const queue=selection==='all'?all:selection==='search'?all.slice(0,5):[selection];
  const results=[];
  const summary=document.querySelector('#summary');
  const output=document.querySelector('#results');
  for(const scenario of queue){
    if(!all.includes(scenario))throw Error('Unknown case');
    const frame=document.createElement('iframe');
    frame.width=${width};
    frame.height=900;
    frame.title='合成数据 · '+scenario;
    frame.dataset.scenario=scenario;
    frame.dataset.run=crypto.randomUUID();
    frame.src='/cases/'+scenario+'/'+frame.dataset.run+'/';
    let beforeReload;
    function before(event){
      if(event.origin===location.origin&&event.source===frame.contentWindow&&event.data?.type==='catalog-before-reload')beforeReload=event.data.result;
    }
    addEventListener('message',before);
    document.querySelector('section').replaceChildren(frame);
    summary.textContent='正在检查 '+scenario+'（'+(results.length+1)+' / '+queue.length+'）';
    const start=performance.now();
    let result;
    while(performance.now()-start<55000){
      await new Promise(resolve=>setTimeout(resolve,100));
      const text=frame.contentDocument?.querySelector('#results')?.textContent;
      if(text&&text!=='running'){result=JSON.parse(text);break;}
    }
    removeEventListener('message',before);
    if(!result)result={scenario,status:'failed',error:'验收页超时'};
    if(beforeReload){
      result.beforeReload=beforeReload;
      result.sameModuleUrl=beforeReload.moduleTransport[0]?.path===result.moduleRequests?.[0]?.name;
      if(!result.sameModuleUrl){result.status='failed';result.error='重载后模块地址发生变化';}
    }else if(['import-error','timeout'].includes(scenario)&&result.status==='passed'){
      result.status='failed';result.error='缺少重新加载前的验收结果';
    }
    results.push(result);
    output.textContent=JSON.stringify({status:'running',width:${width},results});
  }
  const status=results.every(row=>row.status==='passed')?'passed':'failed';
  const final=results.length===1?results[0]:{status,width:${width},results};
  output.textContent=JSON.stringify(final,null,2);
  document.title=status+' · '+selection+' ${width}';
  summary.textContent='通过 '+results.filter(row=>row.status==='passed').length+' / '+results.length+' · ${width} × 900';
</script></html>`);
  }
  console.log(python+' "'+path.join(out,'server.py')+'" --directory "'+out+'" --port 4173');
  console.log('http://127.0.0.1:4173/viewer-390.html  http://127.0.0.1:4173/viewer-1280.html');
}
if(path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await buildCatalogFixtures();
