const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const tick=()=>new Promise(r=>setImmediate(r));
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}};
const source=fs.readFileSync('components/candidate/madein-design.tsx','utf8');
const {Runner,React}=require('./helpers/read-recovery-harness.cjs');
const load=require('./helpers/public-artist-loader.cjs');
assert.match(source,/useArtistPageCatalog\('madein',options\)/);
const compile=file=>ts.transpileModule(fs.readFileSync(file,'utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText;
const catalog=()=>({groups:[],members:[],works:[{id:'recTestWork',groupIds:[],song:'Demo',score:0,stageScore:null,note:'synthetic only'}],ratings:[]});
function harness(){
 let writes=0,setup,cleanup,now=0,next=0;
 const requests=[],timers=new Map(),deadline={},reader={};
 const globals={AbortController,DOMException,Error,URLSearchParams,
  setTimeout:(f,ms)=>{timers.set(++next,{f,ms,due:now+ms});return next},
  clearTimeout:id=>timers.delete(id),
  fetch:(url,options)=>{const d=deferred();requests.push({...d,url,options});return d.promise;}
 };
 vm.runInNewContext(compile('lib/idol/catalog-read-deadline.ts'),{
  exports:deadline,require:require('./helpers/catalog-read-dependency.cjs'),...globals,
 });
 const hooks={...React,
  useEffect(fn,deps){React.useEffect(()=>{setup=fn;cleanup=fn();return ()=>cleanup?.()},deps)},
  useState(initial){
   const [value,set]=React.useState(initial);
   return [value,v=>{if(v?.request)writes++;set(v)}];
  }
 };
 const ports={react:hooks,'../lib/idol/catalog-read-deadline':deadline,'../lib/idol/catalog-shape':load('lib/idol/catalog-shape.ts'),
  '@/components/public-access':{useCanEdit:()=>false}};
 vm.runInNewContext(compile('components/use-artist-page-catalog.ts'),{
  exports:reader,require:name=>{assert.ok(Object.hasOwn(ports,name),name);return ports[name]},...globals,
 });
 const runner=new Runner(host=>reader.useArtistPageCatalog('madein',host));
 const render=host=>{const {catalog:data,...state}=runner.render(host);return {data,...state}};
 render({});
 return {requests,timers,state:render,writes:()=>writes,unmount:()=>runner.unmount(),
  replay(){cleanup();cleanup=setup()},
  reply(index,data){requests[index].resolve({ok:true,headers:new Headers({'content-type':'application/json'}),json:async()=>data})},
  async advance(ms){now+=ms;for(const [id,t] of timers)if(t.due<=now){timers.delete(id);t.f()}await tick()}};
}
for(const phase of ['fetch','json'])test('independent MADEIN '+phase+' hangs end after 30 seconds; late completion cannot replace error',async()=>{
 const h=harness();await tick();let body;
 assert.equal([...h.timers.values()][0].ms,30000);
 if(phase==='json'){body=deferred();h.requests[0].resolve({ok:true,headers:new Headers({'content-type':'application/json'}),json:()=>body.promise});await tick()}
 await h.advance(29999);assert.equal(h.state().loading,true);await h.advance(1);
 assert.equal(h.state().loading,false);assert.equal(h.state().data,null);assert.match(h.state().error,/读取用时较长/);assert.ok(h.requests[0].options.signal.aborted);assert.equal(h.timers.size,0);
 const after=h.state();if(body)body.resolve(catalog());else h.reply(0,catalog());await tick();assert.equal(h.state().error,after.error);assert.equal(h.state().data,null);assert.equal(h.writes(),1);h.unmount();
});
test('independent MADEIN reload recovery obtains intact catalog and clears deadline',async()=>{
 const old=harness();await tick();await old.advance(30000);old.unmount();
 assert.match(source,/function retry\(\)\{onRetry\?\.\(\);\}/);
 const fresh=harness();await tick();const data=catalog();fresh.reply(0,data);await tick();assert.equal(fresh.state().data,data);assert.equal(fresh.state().data.works[0].score,0);assert.equal(fresh.state().error,'');assert.equal(fresh.state().loading,false);assert.equal(fresh.timers.size,0);
 assert.equal(fresh.requests[0].url,'/api/catalog?artist=madein&shape=display-v1');assert.equal(fresh.requests[0].options.cache,'no-store');assert.equal(fresh.requests[0].options.method,undefined);assert.equal(fresh.requests[0].options.body,undefined);fresh.unmount();
});
for(const phase of ['fetch','json'])test('independent MADEIN unmount during '+phase+' consumes late rejection without writes',async()=>{
 const h=harness();await tick();let body;if(phase==='json'){body=deferred();h.requests[0].resolve({ok:true,headers:new Headers({'content-type':'application/json'}),json:()=>body.promise});await tick()}
 h.unmount();(body??h.requests[0]).reject(Error('late'));await tick();assert.equal(h.writes(),0);assert.ok(h.requests[0].options.signal.aborted);assert.equal(h.timers.size,0);
});
test('independent MADEIN immediate cleanup and Strict replay start only surviving GET',async()=>{
 const abandoned=harness();abandoned.unmount();await tick();assert.equal(abandoned.requests.length,0);assert.equal(abandoned.writes(),0);
 const h=harness();h.replay();await tick();assert.equal(h.requests.length,1);const data=catalog();h.reply(0,data);await tick();assert.equal(h.state().data,data);assert.equal(h.writes(),1);h.unmount();
});
test('independent MADEIN replay rejects an older success after replacement succeeds',async()=>{
 const h=harness();await tick();h.replay();await tick();assert.ok(h.requests[0].options.signal.aborted);const latest=catalog();h.reply(1,latest);await tick();h.reply(0,catalog());await tick();assert.equal(h.state().data,latest);assert.equal(h.writes(),1);h.unmount();
});
test('independent MADEIN HTTP, content type, malformed body and shape failures exit loading',async()=>{
 for(const failure of ['http','html','json','shape']){const h=harness();await tick();h.requests[0].resolve({ok:failure!=='http',headers:new Headers({'content-type':failure==='html'?'text/html':'application/json'}),json:async()=>{if(failure==='json')throw Error('bad json');return {}}});await tick();assert.equal(h.state().loading,false,failure);assert.equal(h.state().data,null);assert.ok(h.state().error);assert.equal(h.timers.size,0);h.unmount()}
});
test('MADEIN retries in the same view and never shows an earlier local read after leaving a host',async()=>{
 const h=harness();await tick();await h.advance(30000);
 const first=h.state();assert.ok(first.error);first.onRetry();
 const retry=h.state();assert.equal(retry.loading,true);assert.equal(retry.error,'');assert.equal(retry.data,null);
 await tick();assert.equal(h.requests.length,2);const data=catalog();h.reply(1,data);await tick();
 assert.equal(h.state().data,data);
 let retried=0;
 const owned=h.state({catalog:null,error:'离线',onRetry:()=>retried++});
 assert.equal(owned.data,null);assert.equal(owned.error,'离线');owned.onRetry();assert.equal(retried,1);
 const back=h.state({});assert.equal(back.loading,true);assert.equal(back.data,null);
 await tick();assert.equal(h.requests.length,3);
 h.reply(2,{...catalog(),works:[{id:'recBroken',groupIds:[],song:'Demo'}]});await tick();
 assert.ok(h.state().error);assert.equal(h.state().data,null);h.unmount();
});
