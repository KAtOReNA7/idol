const {test}=require('node:test');
const assert=require('node:assert/strict');
const {compileFunction}=require('node:vm');
const {buildSync}=require('esbuild');
const {parseHTML}=require('linkedom');
const {act,createElement:h,Profiler}=require('react');

const artists=['ifeye','izna'];
const hosts=artists.map(slug=>'@/lib/idol/'+slug+'-runtime/host.mjs');
const bundle=buildSync({
  stdin:{contents:[
    ...artists.map(slug=>"export {default as "+slug+"} from './components/"+slug+"/editorial';"),
    "export {ArtistTimelineHostProvider as Host} from './components/artist-timeline-host';",
  ].join('\n'),resolveDir:process.cwd(),loader:'tsx'},
  bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',supported:{'dynamic-import':false},
  external:['react','react/*','react-dom','react-dom/*',...hosts],loader:{'.css':'empty'},
}).outputFiles[0].text;

function sample(slug){
  const design=require('../data/'+slug+'-editorial.json');
  const groupId=design.group.id;
  const first=design.works.find(row=>row.type==='MV');
  const work={id:first.id,url:first.url,videoType:first.videoType,groupIds:[groupId],score:0,stageScore:null,stage:null,watched:''};
  return {scope:{type:'artist',groupId},groups:[{id:groupId}],members:[],works:[work],ratings:[]};
}

// Keep the real React page, reader, account projection, and video bindings.
// Only the separately loaded Shadow DOM renderer and the network are controlled.
async function mount(t,slug,{failMount=false}={}){
  const {window}=parseHTML('<html><body><div id="root"></div></body></html>');
  const {document}=window,container=document.getElementById('root');
  const reads=[],renders=[],updates=[],commits=[];
  const env={window,document,IS_REACT_ACT_ENVIRONMENT:true,fetch(url,options){
    const {promise,resolve}=Promise.withResolvers();
    reads.push({url,options,resolve});
    return promise;
  }};
  const saved=Object.fromEntries(Object.keys(env).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  Object.assign(globalThis,env);
  let root;
  t.after(async()=>{
    try{if(root)await act(async()=>root.unmount());}
    finally{
      for(const [key,prior] of Object.entries(saved)){
        if(prior)Object.defineProperty(globalThis,key,prior);
        else delete globalThis[key];
      }
    }
  });
  function mountRenderer({host,data,native,onStatus}){
    const handle={
      root:host,destroyed:0,destroy(){this.destroyed++;},
      updateCatalog(accounts,services){updates.push({accounts,services,handle:this});},
      ready:Promise.resolve().then(()=>{
        if(failMount&&renders.length===1)throw Error('合成打开故障');
        onStatus('');
      }),
    };
    renders.push(handle);
    handle.updateCatalog(data.publicAccounts,native);
    return handle;
  }
  const mod={exports:{}};
  compileFunction(bundle,['module','exports','require'])(mod,mod.exports,name=>{
    if(hosts.includes(name))return {mountIfeyeEditorial:mountRenderer,mountIznaEditorial:mountRenderer};
    return require(name);
  });
  const api=mod.exports;
  root=require('react-dom/client').createRoot(container);
  const show=async value=>act(async()=>root.render(
    h(Profiler,{id:slug,onRender:()=>commits.push(container.textContent)},
      h(api.Host,{value},h(api[slug])))));
  const respond=async data=>act(async()=>reads.at(-1).resolve(data instanceof Response?data:Response.json(data)));
  const button=label=>[...container.querySelectorAll('button')].find(b=>b.textContent===label);
  const click=async label=>act(async()=>button(label).click());
  await show({});
  assert.equal(renders.length,1);
  assert.equal(reads.length,1);
  assert.equal(reads[0].url,'/api/catalog?artist='+slug+'&shape=display-v1');
  assert.equal(reads[0].options.credentials,'same-origin');
  assert.equal(reads[0].options.cache,'no-store');
  return {container,show,respond,button,click,reads,renders,updates,commits};
}

for(const slug of artists){
  test(slug+' discards prior associations before starting a new local read',async t=>{
    const {show,respond,reads,updates,renders,container}=await mount(t,slug);
    const data=sample(slug);
    await respond(data);
    assert.equal(updates.at(-1).services.bindings[0].workId,data.works[0].id);
    await show({catalog:{...data,works:[]}});
    assert.deepEqual(updates.at(-1).services.bindings,[]);
    updates.length=0;
    await show({});
    assert.equal(reads.length,2);
    assert.match(container.textContent,/正在读取/);
    assert.ok(updates.every(({services})=>services.bindings.length===0));
    assert.equal(typeof updates.at(-1).services.pendingMvHref,'function');
    await show({catalog:data});
    assert.equal(reads[1].options.signal.aborted,true);
    await respond(Response.json({}, {status:503}));
    assert.equal(updates.at(-1).services.bindings[0].workId,data.works[0].id);
    assert.equal(container.querySelector('[role="alert"]'),null);
    assert.equal(renders.length,1);
  });

  test(slug+' malformed official accounts can be retried without replacing the public page',async t=>{
    const {show,respond,click,reads,renders,updates,container}=await mount(t,slug);
    const data=sample(slug);
    for(const social of [[null],{}]){
      await respond({...data,groups:[{...data.groups[0],social}]});
      assert.match(container.querySelector('[role="alert"]').textContent,/公开资料仍可浏览/);
      assert.deepEqual(updates.at(-1).services.bindings,[]);
      await click('重新读取');
      assert.match(container.textContent,/正在读取/);
    }
    const account={platform:'x',url:'https://x.com/synthetic',subjectName:'Synthetic',countLabel:null,observedAt:null};
    await respond({...data,groups:[{...data.groups[0],social:[account]}]});
    assert.equal(container.querySelector('[role="alert"]'),null);
    assert.deepEqual(updates.at(-1).accounts,[account]);
    assert.equal(updates.at(-1).services.bindings[0].workId,data.works[0].id);
    let retry=0;
    await show({catalog:{...data,groups:[{...data.groups[0],social:[null]}]},onRetry:()=>retry++});
    await click('重新读取');
    assert.equal(retry,1);
    assert.equal(reads.length,3);
    assert.equal(renders.length,1);
  });

  test(slug+' a failed read, broken JSON and another group never supply video bindings',async t=>{
    const {respond,click,reads,renders,updates,container}=await mount(t,slug);
    for(const response of [
      Response.json({}, {status:503}),
      new Response('{',{headers:{'content-type':'application/json'}}),
      sample(slug==='ifeye'?'izna':'ifeye'),
    ]){
      await respond(response);
      assert.match(container.querySelector('[role="alert"]').textContent,/暂时无法读取/);
      assert.deepEqual(updates.at(-1).services.bindings,[]);
      await click('重新读取');
    }
    const data=sample(slug);
    await respond(data);
    assert.equal(container.querySelector('[role="alert"]'),null);
    assert.equal(updates.at(-1).services.bindings[0].workId,data.works[0].id);
    assert.equal(reads.length,4);
    assert.equal(renders.length,1);
  });

  test(slug+' a renderer failure releases ownership and a new attempt immediately clears its error',async t=>{
    const {respond,click,reads,renders,commits,updates,container}=await mount(t,slug,{failMount:true});
    assert.match(container.textContent,/合成打开故障/);
    assert.equal(container.querySelector('a').getAttribute('href'),'/?view=groups');
    assert.equal(renders[0].destroyed,1);
    updates.length=0;
    await respond(sample(slug));
    assert.equal(updates.length,0);
    commits.length=0;
    await click('重新打开');
    assert.ok(commits.length>0);
    assert.ok(commits.every(text=>!text.includes('合成打开故障')));
    assert.equal(renders[0].destroyed,1);
    assert.equal(renders.length,2);
    assert.equal(reads.length,1);
    assert.equal(updates.at(-1).services.bindings[0].workId,sample(slug).works[0].id);
  });
}
