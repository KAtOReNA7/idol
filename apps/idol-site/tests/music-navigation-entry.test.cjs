'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require('typescript');
const {parseHTML}=require('linkedom');
const React=require('react');
const {renderToString}=require('react-dom/server');

function load(name){
  const source=fs.readFileSync('components/'+name+'.tsx','utf8');
  const js=ts.transpileModule(source,{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,
  }}).outputText;
  const api={};
  vm.compileFunction(js,['exports','require'])(api,key=>key==='./site-sign-in-link'?load('site-sign-in-link'):require(key));
  return api;
}
const {MusicNavigation}=load('music-shell');
const path='/?view=works&work=recTest&returnTo=%2Fartists%2Five#mv-tab';

async function mount(t,owner=false){
  const {window}=parseHTML('<html><body><div id="root"></div></body></html>');
  const {document}=window;
  const location=new URL(path,'https://site.invalid');
  const env={window,document,location,IS_REACT_ACT_ENVIRONMENT:true,
    matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
  const previous=Object.fromEntries(Object.keys(env).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  Object.assign(globalThis,env);
  let root,menuOpens=0;
  t.after(async()=>{
    try{if(root)await React.act(async()=>root.unmount());}
    finally{
      for(const [key,original] of Object.entries(previous)){
        if(original)Object.defineProperty(globalThis,key,original);
        else delete globalThis[key];
      }
    }
  });
  const actions=[];
  const container=document.getElementById('root');
  const find=selector=>container.querySelector(selector);
  const page=(ready,canEdit=owner)=>React.createElement(React.StrictMode,null,React.createElement(MusicNavigation,{
    active:'home',ready,canEdit,onNavigate:id=>actions.push(['nav',id]),onSearch:query=>actions.push(['search',query]),
  }));
  document.oninput=null;
  container.innerHTML=renderToString(page(false)).replaceAll('maxLength=','maxlength=');
  const form=find('form.music-search');
  const input=form.querySelector('input');
  for(const method of ['getAttribute','hasAttribute']){
    const original=input[method].bind(input);
    input[method]=key=>original(key.toLowerCase());
  }
  const dialog=find('dialog');
  dialog.showModal=()=>{dialog.open=true;menuOpens++;};
  dialog.close=()=>{dialog.open=false;};
  find('.music-menu').getClientRects=()=>[{}];
  for(const script of container.querySelectorAll('script')){
    document.currentScript=script;
    vm.runInNewContext(script.textContent,{window,document,location,URL});
  }
  document.currentScript=null;
  const render=(ready=true,canEdit=owner)=>React.act(async()=>{
    if(root)root.render(page(ready,canEdit));
    else root=require('react-dom/client').hydrateRoot(container,page(ready,canEdit));
  });
  function fire(node,type){
    const event=new window.Event(type,{bubbles:true,cancelable:true});
    node.dispatchEvent(event);
    return event;
  }
  const submit=value=>{input.value=value;fire(input,'input');return fire(form,'submit');};
  return {find,render,actions,location,submit,input,window,document,fire,menuOpens:()=>menuOpens};
}

for(const [selector,expected] of [['#music-sidebar nav button:nth-child(1)','home'],['.music-bottom-nav button:nth-child(3)','works']]){
  test('first '+selector+' activation reaches existing navigation exactly once after route readiness',async t=>{
    const p=await mount(t);
    p.find(selector).click();
    await p.render(false);
    assert.deepEqual(p.actions,[]);
    await p.render();
    await p.render();
    assert.deepEqual(p.actions,[['nav',expected]]);
    await React.act(async()=>p.find(selector).click());
    assert.deepEqual(p.actions,[['nav',expected],['nav',expected]]);
  });
}
test('a desktop search cannot submit a native GET while the current work is opening',async t=>{
  const p=await mount(t,true);
  const words='IVE 作品 & 其他';
  assert.ok(p.submit(words).defaultPrevented);
  await p.render(false);
  assert.deepEqual(p.actions,[]);
  await p.render();
  assert.deepEqual(p.actions,[['search',words]]);
  assert.equal(p.input.value,words);
  assert.equal(p.location.pathname+p.location.search+p.location.hash,path);
});
test('typing before React preserves the query without triggering a search',async t=>{
  const p=await mount(t);
  p.input.value='IVE';
  p.fire(p.input,'input');
  await p.render();
  await p.render();
  assert.equal(p.input.value,'IVE');
  assert.deepEqual(p.actions,[]);
  await React.act(async()=>p.fire(p.find('form.music-search'),'submit'));
  assert.deepEqual(p.actions,[['search','IVE']]);
});
test('only the last deliberate action runs, including presses during route setup',async t=>{
  const p=await mount(t);
  p.submit('NewJeans');
  await p.render(false);
  await React.act(async()=>p.find('.music-bottom-nav button:nth-child(2)').click());
  assert.deepEqual(p.actions,[]);
  await p.render();
  assert.deepEqual(p.actions,[['nav','groups']]);
});
test('early mobile menu click opens the original dialog once',async t=>{
  const p=await mount(t);
  p.find('.music-menu').click();
  await p.render();
  await p.render();
  assert.equal(p.menuOpens(),1);
  assert.equal(p.find('.music-menu').getAttribute('aria-expanded'),'true');
});
test('a submit between React mounting and restoring the initial route runs once',async t=>{
  const p=await mount(t);
  await p.render(false);
  await React.act(async()=>{assert.ok(p.submit('Special').defaultPrevented);});
  assert.deepEqual(p.actions,[]);
  await p.render();
  assert.deepEqual(p.actions,[['search','Special']]);
});
test('the menu also waits for the initial route after mounting',async t=>{
  const p=await mount(t);
  await p.render(false);
  await React.act(async()=>p.find('.music-menu').click());
  assert.equal(p.menuOpens(),0);
  await p.render();
  assert.equal(p.menuOpens(),1);
});
test('native sign-in retains the current work and return path before React',async t=>{
  const p=await mount(t);
  const login=p.find('.music-access a');
  p.submit('temporary');
  assert.equal(p.fire(login,'click').defaultPrevented,false);
  assert.equal(login.getAttribute('target'),'_top');
  assert.equal(new URL(login.getAttribute('href'),p.location).searchParams.get('return_to'),path);
  await p.render();
  assert.deepEqual(p.actions,[]);
});
for(const reason of ['pagehide','popstate','hashchange','visibilitychange','route','identity']){
  test('discard an early search on '+reason,async t=>{
    const p=await mount(t);
    p.submit('temporary');
    if(reason==='route')p.location.search='?view=members';
    else if(reason==='visibilitychange'){
      p.document.hidden=true;p.fire(p.document,reason);p.document.hidden=false;
    }else if(reason==='identity')await p.render(false);
    else p.fire(p.window,reason);
    await p.render(true,reason==='identity');
    assert.deepEqual(p.actions,[]);
    await React.act(async()=>p.find('.music-bottom-nav button:nth-child(4)').click());
    assert.deepEqual(p.actions,[['nav','members']]);
  });
}
