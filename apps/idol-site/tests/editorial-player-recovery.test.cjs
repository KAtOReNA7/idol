'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const ts=require('typescript');
const vm=require('node:vm');
const React=require('react');
const {act}=React;
const {parseHTML}=require('linkedom');
const load=require('./helpers/public-artist-loader.cjs');

// Keep the real modal and deferred module. Only the player import misses its
// bundle, as with an old tab whose script is no longer on the server.
function components(player) {
  function compile(file) {
    const exports={};
    const code=ts.transpileModule(readFileSync('components/'+file+'.tsx','utf8'),{compilerOptions:{
      module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,
    }}).outputText;
    vm.runInNewContext('(function(exports,require){'+code+'\n})',{queueMicrotask})(exports,name=>{
      if (name==='./work-video-player') return player();
      if (name==='./view-only-video') return compile('view-only-video');
      if (name.startsWith('@/lib/')) return load(name.slice(2)+'.ts');
      if (name.endsWith('.css')) return {};
      return require(name);
    });
    return exports;
  }
  return compile('editorial-film');
}

async function open(t,recover=false) {
  const {window}=parseHTML('<html><body><main></main><textarea>合成草稿</textarea></body></html>');
  const {document}=window;
  const prior=[global.window,global.document,global.IS_REACT_ACT_ENVIRONMENT];
  Object.assign(global,{window,document,IS_REACT_ACT_ENVIRONMENT:true});
  const root=require('react-dom/client').createRoot(document.querySelector('main'));
  t.after(async()=>{
    await act(async()=>root.unmount());
    [global.window,global.document,global.IS_REACT_ACT_ENVIRONMENT]=prior;
  });
  const state={loads:0,reloads:0,focused:false};
  const {editorialFilm}=components(()=>{
    if (++state.loads===1||!recover) throw Error('missing player script');
    return {WorkVideoPlayer:({videoId})=>React.createElement('output',null,videoId)};
  });
  const film=editorialFilm('witchx','blala-moving-mix','https://www.youtube.com/watch?v=6dYelUvJA3A');
  await act(async()=>root.render(film.render('viewer')));
  const trigger=document.querySelector('[aria-haspopup="dialog"]');
  const dialog=document.querySelector('dialog');
  trigger.focus=()=>{state.focused=true;};
  dialog.showModal=()=>{dialog.open=true;};
  dialog.close=()=>{dialog.open=false;dialog.dispatchEvent(new window.Event('close'));};
  Object.defineProperty(document,'location',{value:{reload(){state.reloads++;}}});
  const action=()=>dialog.querySelector('.video-reload');
  const click=()=>act(async()=>action().click());
  assert.equal(state.loads,0);
  await act(async()=>trigger.click());
  assert.equal(state.loads,1);
  assert.equal(action().textContent,'重新加载视频');
  await click();
  assert.equal(state.loads,2);
  assert.equal(state.reloads,0);
  return {state,click,action,dialog,editor:document.querySelector('textarea')};
}

for(const intent of ['untouched','watch','close','switch']) {
  test('a native film command before hydration is consumed once · '+intent,async t=>{
    const loads=[];
    const {editorialFilm}=components(()=>{
      loads.push('player');
      return {WorkVideoPlayer:({videoId})=>React.createElement('output',null,videoId)};
    });
    const clip=editorialFilm('witchx','blala-moving-mix','https://www.youtube.com/watch?v=6dYelUvJA3A');
    const ui=React.createElement(React.StrictMode,null,clip.render('viewer'));
    const markup=require('react-dom/server').renderToString(ui);
    const {window}=parseHTML('<html><body><main>'+markup+'</main></body></html>');
    const {document}=window;
    const main=document.querySelector('main'),trigger=main.querySelector('button'),dialog=main.querySelector('dialog');
    const close=dialog.querySelector('.alternative-viewer-header button');
    assert.equal(trigger.getAttribute('command'),'show-modal');
    assert.ok(dialog.id);
    assert.equal(trigger.getAttribute('commandfor'),dialog.id);
    assert.equal(close.getAttribute('command'),'close');
    assert.equal(close.getAttribute('commandfor'),dialog.id);
    assert.equal(dialog.querySelector('[role=status]').textContent,'正在加载视频…');
    assert.equal(main.querySelector('iframe,video,output'),null);
    assert.equal(loads.length,0);
    // linkedom has no native dialog actions. Model the state *after* the
    // user's last command, including a dismissal before scripts arrived.
    if(intent!=='untouched')dialog.setAttribute('open','');
    if(intent==='close')dialog.removeAttribute('open');
    const watching=dialog.hasAttribute('open');
    dialog.open=watching;
    let closed=0;
    dialog.close=()=>{dialog.open=false;dialog.removeAttribute('open');closed++;};
    dialog.showModal=()=>assert.fail('no second native open');
    const prior=[global.window,global.document,global.IS_REACT_ACT_ENVIRONMENT];
    Object.assign(global,{window,document,IS_REACT_ACT_ENVIRONMENT:true});
    let root;
    t.after(async()=>{
      if(root)await act(async()=>root.unmount());
      [global.window,global.document,global.IS_REACT_ACT_ENVIRONMENT]=prior;
    });
    const warnings=[];
    await act(async()=>{
      root=require('react-dom/client').hydrateRoot(main,ui,{onRecoverableError:e=>warnings.push(e.message)});
    });
    assert.deepEqual(warnings,[]);
    assert.equal(main.querySelector('dialog'),dialog,'adopt the existing dialog');
    assert.equal(loads.length,watching?1:0);
    assert.equal(dialog.open,watching);
    if(intent==='switch'){
      const next=editorialFilm('witchx','beautiful-mv','https://www.youtube.com/watch?v=c9iEm5o3e9k');
      await act(async()=>root.render(React.createElement(React.StrictMode,null,next.render('viewer'))));
      assert.equal(main.querySelector('output,dialog[open]'),null);
      assert.equal(main.querySelector('[data-film-video]').getAttribute('data-film-video'),'c9iEm5o3e9k');
      assert.equal(loads.length,1);
    }
    if(intent==='watch'){
      assert.equal(dialog.querySelector('output').textContent,'6dYelUvJA3A');
      await act(async()=>close.click());
      assert.equal(closed,1);
      assert.equal(dialog.querySelector('output'),null);
    }
  });
}

test('transient failure retries only the original player in the same dialog',async t=>{
  const {dialog,action}=await open(t,true);
  assert.equal(dialog.querySelector('output').textContent,'6dYelUvJA3A');
  assert.equal(action(),null);
});

test('a stale script offers an explicit page reload after one retry',async t=>{
  const {state,click,action,editor}=await open(t);
  assert.equal(action().textContent,'重新加载页面');
  editor.setAttribute('data-navigation-blocked','false');
  editor.setAttribute('data-dirty','false');
  await click();
  assert.equal(state.reloads,1);
  assert.equal(state.loads,2);
});

for (const pending of [false,true]) {
  test('check '+(pending?'unconfirmed save':'draft')+' again at click time and keep the editor intact',async t=>{
    const {state,click,action,dialog,editor}=await open(t);
    assert.equal(action().textContent,'重新加载页面');
    editor.setAttribute('data-dirty','true');
    if (pending) editor.setAttribute('data-navigation-blocked','true');
    await click();
    assert.match(dialog.querySelector('[role="status"]').textContent,pending?/待确认/:/未保存/);
    assert.equal(action().textContent,'关闭视频');
    await click();
    assert.equal(dialog.open,false);
    assert.equal(state.focused,true);
    assert.equal(state.reloads,0);
    assert.equal(state.loads,2);
    assert.equal(editor.value,'合成草稿');
  });
}
