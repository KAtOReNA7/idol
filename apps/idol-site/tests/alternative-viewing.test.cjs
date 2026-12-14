'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const {parseHTML} = require('linkedom');
const {sharedJournalDependency} = require('./helpers/shared-journal-dependency-loader.cjs');
const {AlternativeViewing,companionMv} = sharedJournalDependency('@/components/catalog/alternative-viewing');
const {currentDetail, turn, input, change, posts} = require('./helpers/current-work-detail.cjs');
const load = require('./helpers/public-artist-loader.cjs');
const {stageSupplementForWork, stageSupplementMetadata} = load('lib/idol/supplements.ts');
const {stageMatchesAlternative, youtubeEmbedUrl} = load('lib/idol/stage-source.ts');
const stages = require('../data/stage-videos.json');
const reviewed = require('./fixtures/alternative-viewing.cjs');
const entries = Object.keys(stageSupplementMetadata.works).flatMap(workId=>{
  const alternatives=stageSupplementForWork(workId)?.alternatives??[];
  return alternatives.filter(a=>a.platform==='youtube'&&(!stages[workId]||!stageMatchesAlternative(stages[workId],a)))
    .map(alternative=>({workId,alternative}));
});
const viewer = props => React.createElement(AlternativeViewing,{onOpen(){},...props});

test('EVERGLOW album track and its official MV have distinct video identities and no new save target',async()=>{
  const h=currentDetail('recvxyH5pzrXIE');
  const work=h.wp.work;
  const before=structuredClone(work);
  await h.settle();
  const extra=companionMv(work);
  assert.equal(extra.sourceId,'HvGql8HwOIM');
  assert.equal(extra.scorePolicy,'view_only');
  assert.equal(h.player().props.videoId,'ZO-runC5VTM');
  assert.match(h.player().props.title,/专辑音源/);
  const findMv=()=>h.find(h.tree(),n=>n.props.kind==='official-mv');
  const offer=findMv();
  const html=renderToStaticMarkup(viewer(offer.props));
  assert.match(html,/观看官方 MV/);
  assert.match(html,/STONE MUSIC · 仅供观看/);
  assert.doesNotMatch(html,/<iframe|<input|<textarea|<form/);
  const session=h.player().key;
  offer.props.onOpen();
  await h.settle();
  assert.notEqual(h.player().key,session);
  assert.equal(h.player().props.videoId,'ZO-runC5VTM');
  await turn(h,'stage');
  assert.ok(!findMv());
  assert.equal(h.player().props.videoId,'8i4h7xyp9tA');
  await turn(h,'mv');
  assert.equal(h.player().props.videoId,'ZO-runC5VTM');
  assert.equal(posts(h).length,0);
  assert.deepEqual(structuredClone(work),before);
  for(const patch of [
    {id:'other'},{song:'Another song'},{groupIds:[]},{groupIds:work.groupIds.concat('other')},
    {officialTitle:'changed'},{placeholder:{}},{videoType:'表演视频'},{url:extra.url},{url:work.url+'&t=20'},
  ]){
    const changed={...work,...patch};
    assert.equal(companionMv(changed),null);
    assert.equal(renderToStaticMarkup(viewer({kind:'official-mv',work:changed})),'');
  }
});

test('every distinct reviewed YouTube performance starts as a read-only local control without loading an iframe',()=>{
  assert.deepEqual(Object.fromEntries(entries.map(r=>[r.workId,r.alternative.sourceId])),reviewed);
  assert.equal(entries.length,Object.keys(reviewed).length);
  assert.equal(entries.filter(r=>r.alternative.completeness==='excerpt').length,2);
  for(const entry of entries){
    const before=structuredClone(entry);
    const html=renderToStaticMarkup(viewer(entry));
    assert.match(html,/aria-haspopup="dialog"/);
    assert.match(html,/在本站观看/);
    assert.match(html,/仅供观看/);
    assert.doesNotMatch(html,/<iframe|<a |<input|<form|<textarea|<dialog[^>]+ open|保存/);
    assert.equal(html.includes('· 节选'),entry.alternative.completeness==='excerpt');
    assert.deepEqual(entry,before);
  }
});

test('mismatched videos, unverified program leads, foreign sources and scoring records cannot open the viewer',()=>{
  const {workId,alternative}=entries[0];
  for(const patch of [
    {platform:'x'},{scorePolicy:'editable'},{scoreBinding:null},{completeness:'unconfirmed'},
    {sourceId:'WrongStage1'},{url:'https://example.test/watch?v='+alternative.sourceId},
    {url:alternative.url+'&v='+alternative.sourceId},{url:alternative.url+'&t=20'},
  ]) assert.equal(renderToStaticMarkup(viewer({workId,alternative:{...alternative,...patch}})),'');
});

test('the dialog retries just the selected video, returns focus, stops media and unmounts on navigation',async t=>{
  const {window}=parseHTML('<html><body><div id="app"></div></body></html>');
  const {document}=window;
  const prior=[global.window,global.document,global.IS_REACT_ACT_ENVIRONMENT];
  Object.assign(global,{window,document,IS_REACT_ACT_ENVIRONMENT:true});
  const {createRoot}=require('react-dom/client');
  const {act}=React;
  const root=createRoot(document.querySelector('#app'));
  t.after(async()=>{
    await act(async()=>root.unmount());
    [global.window,global.document,global.IS_REACT_ACT_ENVIRONMENT]=prior;
  });
  let opens=0;
  const click=node=>act(()=>node.click());
  for(const entry of entries){
    act(()=>root.render(viewer({...entry,key:entry.workId,onOpen:()=>opens++})));
    const button=document.querySelector('button[aria-haspopup="dialog"]');
    const dialog=document.querySelector('dialog');
    let focused=false;
    button.focus=()=>{focused=true;};
    dialog.showModal=()=>{dialog.open=true;};
    dialog.close=()=>{dialog.open=false;dialog.dispatchEvent(new window.Event('close'));};
    const source=youtubeEmbedUrl(entry.alternative.sourceId);
    assert.equal(document.querySelector('iframe'),null);
    click(button);
    const first=dialog.querySelector('iframe');
    assert.equal(first.getAttribute('src'),source);
    assert.equal(new URL(source).searchParams.get('mute'),'1');
    act(()=>{first.dispatchEvent(new window.Event('error',{bubbles:true}));});
    assert.match(dialog.querySelector('[role="status"]').textContent,/重试/);
    click(dialog.querySelector('.video-reload'));
    const retry=dialog.querySelector('iframe');
    assert.notEqual(first,retry);
    assert.equal(retry.getAttribute('src'),source);
    click(dialog.querySelector('.alternative-viewer-header button'));
    assert.equal(document.querySelector('iframe'),null);
    assert.ok(focused);
    click(button);
    assert.equal(document.querySelectorAll('iframe').length,1);
    act(()=>root.render(null));
    assert.equal(document.querySelector('iframe'),null);
  }
  assert.equal(opens,entries.length*2);
});

function delayedViewer(t,props){
  const {window}=parseHTML('<html><body><div id="app"></div><textarea></textarea></body></html>');
  const {document}=window;
  const prior=[global.window,global.document,global.IS_REACT_ACT_ENVIRONMENT];
  Object.assign(global,{window,document,IS_REACT_ACT_ENVIRONMENT:true});
  const {createRoot}=require('react-dom/client');
  const {act}=React;
  const root=createRoot(document.querySelector('#app'));
  t.after(async()=>{
    await act(async()=>root.unmount());
    [global.window,global.document,global.IS_REACT_ACT_ENVIRONMENT]=prior;
  });
  const pending=[];
  let active=document.body,opens=0;
  Object.defineProperty(document,'activeElement',{get:()=>active.isConnected?active:document.body});
  act(()=>root.render(React.createElement(React.StrictMode,null,viewer({...props,onOpen:()=>opens++}))));
  const button=document.querySelector('button[aria-haspopup="dialog"]');
  const dialog=document.querySelector('dialog');
  const closeButton=dialog.querySelector('.alternative-viewer-header button');
  const editor=document.querySelector('textarea');
  button.focus=()=>{active=button;};
  editor.focus=()=>{active=editor;};
  dialog.showModal=()=>{dialog.open=true;active=closeButton;};
  // Native close() clears open before the browser dispatches the close event.
  dialog.close=()=>{
    if(!dialog.open)return;
    dialog.open=false;
    active=document.body;
    pending.push(()=>dialog.dispatchEvent(new window.Event('close')));
  };
  const escape=()=>{
    const cancel=new window.Event('cancel',{cancelable:true});
    dialog.dispatchEvent(cancel);
    if(!cancel.defaultPrevented)dialog.close();
  };
  return {document,dialog,button,editor,closeButton,escape,opens:()=>opens,
    frame:()=>dialog.querySelector('iframe'),open:()=>act(()=>button.click()),
    notify:()=>act(()=>{pending.shift()();}),leave:()=>act(()=>root.render(null))};
}

test('closing and immediately reopening the official MV replaces both playing and failed sessions',t=>{
  const {act}=React;
  const h=delayedViewer(t,{kind:'official-mv',work:currentDetail('recvxyH5pzrXIE').wp.work});
  h.open();
  const first=h.frame();
  assert.equal(first.getAttribute('src'),youtubeEmbedUrl('HvGql8HwOIM'));
  act(()=>h.closeButton.click());
  assert.ok(!h.frame(),'closed dialog must remove iframe');
  assert.ok(h.document.activeElement===h.button,'expected focus on button');
  h.open();
  const second=h.frame();
  assert.ok(second&&second!==first);
  h.notify();
  assert.ok(h.frame()===second,'expected second iframe');
  assert.ok(h.document.activeElement===h.closeButton,'expected focus on closeButton');
  act(()=>{second.dispatchEvent(new window.Event('error',{bubbles:true}));});
  assert.ok(h.dialog.querySelector('[role="status"]'));
  // A script or the browser can close the dialog without using our button.
  act(()=>{h.dialog.close();h.button.click();});
  const third=h.frame();
  assert.ok(third);
  assert.equal(third.getAttribute('src'),first.getAttribute('src'));
  assert.ok(!h.dialog.querySelector('[role="status"]'));
  h.notify();
  assert.ok(h.frame()===third,'expected third iframe');
  assert.equal(h.opens(),3);
  act(()=>h.dialog.close());
  h.editor.focus();
  h.notify();
  assert.ok(!h.frame(),'closed dialog must remove iframe');
  assert.ok(h.document.activeElement===h.editor,'expected focus on editor');
});

test('Esc respects a later veto, delayed close, immediate reopen and leaving a stage dialog',async t=>{
  const {act}=React;
  const h=delayedViewer(t,entries[0]);
  h.open();
  const first=h.frame();
  h.dialog.addEventListener('cancel',event=>event.preventDefault(),{once:true});
  await act(async()=>h.escape());
  assert.ok(h.dialog.open);
  assert.ok(h.frame()===first,'expected first iframe');
  assert.ok(h.document.activeElement===h.closeButton,'expected focus on closeButton');
  await act(async()=>{h.escape();h.button.click();});
  const second=h.frame();
  assert.ok(second&&second!==first);
  h.notify();
  assert.ok(h.frame()===second,'expected second iframe');
  assert.ok(h.document.activeElement===h.closeButton,'expected focus on closeButton');
  await act(async()=>h.escape());
  assert.equal(h.dialog.open,false);
  assert.ok(!h.frame(),'closed dialog must remove iframe');
  assert.ok(h.document.activeElement===h.button,'expected focus on button');
  h.editor.focus();
  h.notify();
  assert.ok(h.document.activeElement===h.editor,'expected focus on editor');
  h.open();
  act(()=>h.dialog.close());
  h.leave();
  h.editor.focus();
  h.notify();
  assert.equal(h.document.querySelector('iframe'),null);
  assert.ok(h.document.activeElement===h.editor,'expected focus on editor');
  assert.equal(h.opens(),3);
});

test('watching another performance preserves a zero draft and sends only the rated source to the isolated editor',async()=>{
  const {workId}=entries.find(r=>r.workId==='recvxyOz5XHEju');
  const h=currentDetail(workId);
  h.wp.work.stageSupplement=stageSupplementForWork(workId);
  await h.settle();
  await turn(h,'stage');
  change(input(h,'作品整体舞台分'),'0');
  await h.settle();
  const main=h.player();
  const control=h.find(h.tree(),n=>n.type?.name==='StageSupplements');
  control.props.onOpen();
  await h.settle();
  assert.notEqual(h.player().key,main.key);
  assert.equal(h.player().props.videoId,stages[workId].videoId);
  assert.equal(input(h,'作品整体舞台分').props.value,0);
  assert.equal(posts(h).length,0);
  await h.footer().props.onClick();
  await h.settle();
  const saved=JSON.parse(posts(h).at(-1).body);
  assert.equal(saved.recordId,workId);
  assert.equal(saved.stageVideoId,stages[workId].videoId);
  assert.notEqual(saved.stageVideoId,reviewed[workId]);
  assert.deepEqual(saved.values,{stageScore:0});
});
