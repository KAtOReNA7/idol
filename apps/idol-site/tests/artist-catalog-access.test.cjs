const {test}=require('node:test');
const assert=require('node:assert/strict');
const {compileFunction}=require('node:vm');
const {buildSync}=require('esbuild');
const {parseHTML}=require('linkedom');
const {act,createElement:h,Profiler}=require('react');
const registry=require('../data/artist-timeline-registry.json');

// Load the real access context and the shared reader families together. The
// transport below deliberately ignores abort so an old reply can arrive late.
const build=buildSync({
  stdin:{contents:[
    "export * from './components/use-artist-page-catalog'",
    "export {PublicAccessProvider} from './components/public-access'",
    "export {validIfeyeCatalog} from './lib/idol/ifeye-native'",
  ].join('\n'),resolveDir:process.cwd()},
  bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',external:['react','react/*'],
});
const mod={exports:{}};
compileFunction(build.outputFiles[0].text,['module','exports','require'])(mod,mod.exports,require);
const api=mod.exports;
const readers={
  ive:host=>api.useArtistPageCatalog('ive',host,'seven'),
  billlie:host=>api.useArtistPageCatalog('billlie',host),
  // Standalone archive coverage. The live MADEIN route uses the seven layout.
  madein:host=>api.useArtistPageCatalog('madein',host),
  ifeye:host=>api.useNativeEditorialCatalog('ifeye',host,api.validIfeyeCatalog),
  geenius:host=>api.useArtistRecords('geenius',host),
  atheart:(host,groupId)=>api.useArtistRecords('atheart',host,groupId),
};
for(const slug of ['babymonster','xg','aespa','kissoflife','stayc','nmixx','hearts2hearts',
  'kiiikiii','itzy','lesserafim','saymyname','katseye']){
  readers[slug]=host=>api.useArtistCollectionCatalog(slug,host);
}

async function mount(t,slug){
  const {groupId}=registry.find(group=>group.slug===slug);
  const sample=name=>({scope:{type:'artist',groupId},groups:[{id:groupId,name}],members:[],works:[],ratings:[]});
  const {window}=parseHTML('<html><body><div id="root"></div></body></html>');
  const requests=[],commits=[];
  const env={window,document:window.document,IS_REACT_ACT_ENVIRONMENT:true,
    fetch(url,options){
      const {promise,resolve}=Promise.withResolvers();
      requests.push({url,options,resolve});
      return promise;
    },
  };
  const saved=Object.keys(env).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]);
  Object.assign(globalThis,env);
  const container=window.document.querySelector('#root');
  const root=require('react-dom/client').createRoot(container);
  t.after(async()=>{
    try{await act(async()=>root.unmount());}
    finally{
      for(const [key,descriptor] of saved){
        if(descriptor)Object.defineProperty(globalThis,key,descriptor);
        else delete globalThis[key];
      }
    }
  });
  function Probe({host}){
    const result=readers[slug](host,groupId);
    const catalog=result.catalog??result.data;
    return h('button',{onClick:result.onRetry??result.retry},
      catalog?.groups[0].name??(result.loading?'loading':result.error));
  }
  const text=()=>container.textContent;
  const show=(canEdit,host={})=>act(async()=>root.render(
    h(api.PublicAccessProvider,{canEdit},h(Profiler,{id:slug,onRender:()=>commits.push(text())},h(Probe,{host})))));
  const reply=(index,name,access)=>act(async()=>{
    const headers=access===undefined?{}:{'X-Catalog-Access':access};
    requests[index].resolve(Response.json(sample(name),{headers}));
  });
  const retry=()=>act(async()=>container.querySelector('button').click());
  return {show,requests,commits,text,reply,retry,sample};
}

for(const slug of Object.keys(readers)){
  test(slug+' immediately drops the prior catalog on role changes and ignores late results',async t=>{
    const {show,requests,commits,text,reply}=await mount(t,slug);
    await show(true);
    await reply(0,'owner result','owner');
    assert.equal(text(),'owner result');
    commits.length=0;
    await show(false);
    assert.equal(commits[0],'loading');
    assert.equal(requests.length,2);
    await show(true);
    assert.equal(text(),'loading');
    assert.ok(requests[1].options.signal.aborted);
    await show(false);
    assert.ok(requests[2].options.signal.aborted);
    await reply(3,'public result','public');
    await reply(2,'late owner result','owner');
    await reply(1,'old public result','public');
    assert.equal(text(),'public result');
    assert.ok(commits.every(value=>value==='loading'||value==='public result'));
  });

  test(slug+' rejects a different response role before decoding, keeps host injection and headerless reads',async t=>{
    const {show,requests,text,retry,reply,sample}=await mount(t,slug);
    await show(false);
    let decoded=false;
    const response=Response.json(sample('owner result'),{headers:{'X-Catalog-Access':'owner'}});
    const decode=response.json.bind(response);
    response.json=()=>{decoded=true;return decode();};
    await act(async()=>requests[0].resolve(response));
    assert.equal(decoded,false);
    assert.match(text(),/登录状态已变化/);
    await retry();
    await reply(1,'public result','public');
    assert.equal(text(),'public result');
    await show(true);
    await reply(2,'wrong role','public');
    assert.match(text(),/登录状态已变化/);
    await show(true,{catalog:sample('host result')});
    assert.equal(text(),'host result');
    let retries=0;
    await show(false,{catalog:null,loading:true,onRetry:()=>{retries++;}});
    assert.equal(text(),'loading');
    await retry();
    assert.equal(retries,1);
    assert.equal(requests.length,3);
    await show(false);
    await reply(3,'legacy result');
    assert.equal(text(),'legacy result');
  });
}

test('collection host may supply its own pending, error and retry state without replacing the local read',async t=>{
  const {show,requests,text,retry,reply}=await mount(t,'xg');
  let retries=0;
  await show(false,{loading:false,error:'host failure',onRetry:()=>{retries++;}});
  assert.equal(text(),'host failure');
  await retry();
  assert.equal(retries,1);
  await show(false,{loading:true});
  assert.equal(text(),'loading');
  await reply(0,'local result','public');
  await show(false);
  assert.equal(text(),'local result');
  assert.equal(requests.length,1);
});
