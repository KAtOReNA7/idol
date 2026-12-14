'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const {origin,page,tick} = require('./helpers/artist-return-browser.cjs');

const url='/artists/ive?section=works&format=release&q=LOVE';
const id='ive-release-love-dive';
const target='/artists/ive?section=works&release='+id;
const button=(doc,action)=>doc.add(action,{button:true,to:null,attrs:{'data-artist-release':id,'data-release-action':action}});
const anchor=(doc,label,attrs={},to=target)=>doc.add(label,{to,attrs});
function activate(doc,path=target,step=1,type='traverse'){
  doc.window.navigation={
    activation:{navigationType:type,entry:{key:'source'},from:{index:3+step,url:new URL(path,origin).href}},
    currentEntry:{index:3,key:'source'},
  };
}

function documentClick(index=1){
  const doc=page({url});
  const mounted=doc.mountScroll(true);
  const actions=['cover','title','details'].map(key=>anchor(doc,key));
  const event=doc.click(actions[index].firstChild,{detail:0});
  assert.equal(event.defaultPrevented,false);
  const state=doc.history.state;
  assert.equal(state.artistReleaseLink.index,index);
  assert.equal(state.artistReleaseLink.count,3);
  assert.equal(state.artistTimelineLink,undefined);
  assert.equal(state.artistTimelineOrigin,undefined);
  assert.equal(doc.storage.size,0);
  mounted.unmount();
  return state;
}

test('a release remembers the exact button, even across another Forward and Back',async()=>{
  for(const chosen of ['cover','title']){
    const doc=page({url});
    doc.window.navigation={currentEntry:{index:3}};
    const mounted=doc.mountScroll(true);
    const controls=['cover','title'].map(action=>button(doc,action));
    controls.forEach(el=>el.addEventListener('click',()=>mounted.remember()));
    doc.click(controls.find(el=>el.id===chosen).firstChild);
    const source=doc.history.state;
    assert.deepEqual(source.artistScroll,{path:url,y:637});
    assert.equal(source.artistReleaseLink.action,chosen);
    const next=doc.api.newArtistHistoryState(source);
    assert.equal(next.artistReleaseLink,undefined);
    assert.equal(next.unrelated,7);
    mounted.unmount();
    for(let round=0;round<2;round++){
      doc.main.replaceChildren();
      doc.location.href=origin+target;
      doc.history.state=next;
      doc.window.navigation.currentEntry.index=4;
      doc.mountScroll(true).unmount();
      doc.location.href=origin+url;
      doc.history.state=source;
      doc.window.navigation.currentEntry.index=3;
      doc.window.scrollY=0;
      // Different positions, same stable actions. A first-match fallback would fail.
      ['title','cover'].forEach(action=>button(doc,action));
      const back=doc.mountScroll(true);
      await doc.paint();
      assert.equal(doc.document.activeElement.id,chosen);
      assert.equal(doc.window.scrollY,637);
      back.unmount();
    }
    assert.deepEqual(doc.focused,[chosen,chosen]);
  }
});

test('public release controls restore before a failed or delayed catalog, then respect a new scroll',async()=>{
  for(const slug of ['vcha','hitgs','atheart']){
    const list='/artists/'+slug+'?section=records';
    const detail='/artists/'+slug+'?section=works&release='+id;
    const doc=page({url:list});
    doc.window.navigation={currentEntry:{index:3}};
    const mount=doc.mountScroll(false);
    const card=button(doc,'cover');
    doc.window.scrollY=1150;
    doc.click(card);
    const source=doc.history.state;
    doc.main.replaceChildren();
    doc.location.href=origin+detail;
    doc.history.state=doc.api.newArtistHistoryState(source);
    doc.window.navigation.currentEntry.index=4;
    mount.refresh(false,doc.location.href);
    doc.window.scrollY=0;
    doc.location.href=origin+list;
    doc.window.navigation.currentEntry.index=3;
    doc.history.state=source;
    const back=button(doc,'cover');
    mount.refresh(false,doc.location.href);
    await doc.paint();
    assert.ok(doc.document.activeElement===back,slug);
    assert.equal(doc.window.scrollY,1150,slug);
    doc.emit('wheel');
    doc.window.scrollY=2410;
    mount.refresh(true,doc.location.href);
    doc.resize();
    await doc.paint();
    assert.equal(doc.window.scrollY,2410,slug);
    mount.unmount();
  }
});

test('a cross-document return honors a manual scroll made before the catalog arrives',async()=>{
  const doc=page({url,state:documentClick(2),type:'back_forward'});
  activate(doc);
  const mount=doc.mountScroll(false);
  ['cover','title','details'].forEach(key=>anchor(doc,key));
  await doc.paint();
  assert.deepEqual(doc.focused,['details']);
  doc.emit('touchstart');
  doc.window.scrollY=450;
  mount.refresh(true,doc.location.href);
  await doc.paint();
  assert.equal(doc.window.scrollY,450);
  mount.unmount();
});

test('a second release keeps its own scroll through late resizes, activation and pagehide',async()=>{
  for(const [slug,firstId,nextId] of [
    ['everglow','everglow-bugs-20238330','everglow-bugs-20528390'],
    ['idle','idle-release-cube-2195','idle-release-cube-2120'],
  ])for(const timing of ['before-click','queued','after-click','without-focus']){
    const list='/artists/'+slug+'?section=records';
    const first=list+'&release='+firstId,next=list+'&release='+nextId;
    const source=page({url:list});
    const start=source.mountScroll(true);
    source.window.scrollY=2025;
    source.click(anchor(source,'first',{},first));
    start.unmount();
    function returning(state,from) {
      const doc=page({url:list,state,type:'back_forward'});
      activate(doc,from);
      const mount=doc.mountScroll(true);
      const cards=[anchor(doc,'first',{},first),anchor(doc,'next',{},next)];
      return {doc,mount,cards};
    }
    const {doc,mount,cards}=returning(source.history.state,first);
    await doc.paint();
    assert.ok(doc.document.activeElement===cards[0]);
    assert.equal(doc.window.scrollY,2025);
    // A reader or programmatic activation need not send any pointer or key event.
    doc.window.scrollY=2451;
    if(timing!=='without-focus')doc.takeFocus(cards[1]);
    if(timing==='before-click'){doc.resize();await doc.paint();}
    if(timing==='queued')doc.resize();
    doc.click(cards[1],{detail:0});
    assert.equal(doc.history.state.artistScroll.y,2451,slug+' '+timing);
    if(timing==='after-click'||timing==='without-focus')doc.resize();
    await doc.paint();
    doc.emit('pagehide');
    assert.equal(doc.history.state.artistScroll.y,2451,slug+' '+timing);
    mount.unmount();
    const back=returning(doc.history.state,next);
    await back.doc.paint();
    assert.ok(back.doc.document.activeElement===back.cards[1]);
    assert.equal(back.doc.window.scrollY,2451);
    back.mount.unmount();
  }
});

test('an incomplete layout retries until reachable, unless a click takes over the pending return',async()=>{
  for(const takeover of [false,true]){
    const doc=page({url,state:documentClick(0),type:'back_forward'});
    activate(doc);
    let limit=210;
    doc.window.scrollTo=({top})=>{doc.window.scrollY=Math.min(top,limit);};
    const mount=doc.mountScroll(true);
    const cards=['cover','title','details'].map(key=>anchor(doc,key));
    await doc.paint();
    assert.equal(doc.window.scrollY,210);
    doc.emit('scroll');
    assert.equal(doc.history.state.artistScroll.y,637);
    limit=900;
    doc.resize();
    if(takeover)doc.click(cards[2],{detail:0});
    await doc.paint();
    doc.emit('pagehide');
    assert.equal(doc.window.scrollY,takeover?210:637);
    assert.equal(doc.history.state.artistScroll.y,takeover?210:637);
    mount.unmount();
  }
});

test('scrolling without a pointer after a return survives a late layout and still writes the final position',async()=>{
  const doc=page({url,state:documentClick(0),type:'back_forward'});
  activate(doc);
  const mount=doc.mountScroll(true);
  ['cover','title','details'].forEach(key=>anchor(doc,key));
  await doc.paint();
  doc.window.scrollY=920;
  doc.emit('scroll');
  doc.window.scrollY=1120;
  doc.emit('scroll');
  doc.resize();
  await doc.paint();
  doc.emit('scrollend');
  assert.equal(doc.window.scrollY,1120);
  assert.equal(doc.history.state.artistScroll.y,1120);
  mount.unmount();
});

test('without a navigation index two visits to the same release still have distinct origins',async()=>{
  const doc=page({url});
  const mount=doc.mountScroll(true);
  const visit=(path,state)=>{
    doc.main.replaceChildren();
    doc.location.href=origin+path;
    doc.history.state=state;
    if(path===url){button(doc,'cover');button(doc,'title');}
    mount.refresh(true,doc.location.href);
  };
  doc.click(button(doc,'cover'));
  const a=doc.history.state;
  const first=doc.api.newArtistHistoryState(a);
  visit(target,first);
  visit(url,doc.api.newArtistHistoryState(first));
  doc.click(doc.document.getElementById('title'));
  const b=doc.history.state;
  visit(target,doc.api.newArtistHistoryState(b));
  visit(url,b);
  await doc.paint();
  assert.deepEqual(doc.focused,['title']);
  visit(target,first);
  visit(url,b); // Forward from the earlier visit must not replay the later Back.
  await doc.paint();
  assert.deepEqual(doc.focused,['title']);
  visit(target,first);
  visit(url,a);
  await doc.paint();
  assert.deepEqual(doc.focused,['title','cover']);
  mount.unmount();
});

test('the exact cover, title or detail link returns after a new document or a persisted page',async()=>{
  for(const persisted of [false,true])for(const chosen of [0,1,2]){
    const state=documentClick(chosen);
    const back=page({url,state,type:'back_forward'});
    if(!persisted)activate(back);
    const mount=back.mountScroll(true);
    if(persisted){activate(back);back.emit('pageshow',{persisted:true});}
    const cards=['cover','title','details'].map(key=>anchor(back,key));
    await back.paint();
    assert.ok(back.document.activeElement===cards[chosen]);
    cards[chosen].remove();
    const replacement=anchor(back,'replacement');
    if(chosen<2)back.main.insertBefore(replacement,cards[chosen+1]);
    await back.paint();
    assert.ok(back.document.activeElement===replacement);
    mount.unmount();
  }
});

test('a cross-document return survives hydration replacing the relative route with its absolute URL',async()=>{
  const doc=page({url,state:documentClick(1),type:'back_forward'});
  activate(doc);
  const mounted=doc.mountScroll(true,url);
  mounted.refresh(true,doc.location.href);
  ['cover','title','details'].forEach(key=>anchor(doc,key));
  await doc.paint();
  assert.deepEqual(doc.focused,['title']);
  mounted.unmount();
});

function weeeklyReturn() {
  const list='/artists/weeekly?section=records',detail=list+'&release=weeekly-bugs-997593';
  const source=page({url:list});
  const start=source.mountScroll(true);
  source.window.scrollY=927.3333129882812;
  source.click(anchor(source,'We can',{},detail));
  start.unmount();
  const doc=page({url:list,state:source.history.state,type:'back_forward'});
  doc.main.id='wk-main';
  activate(doc,detail);
  const card=anchor(doc,'We can',{},detail);
  const mount=doc.mountScroll(false);
  return {doc,card,mount};
}

for(const timing of ['arrival-popstate','late-css','first-focus-ignored']){
  test('Weeekly keeps the current history entry and retries a cold release return after '+timing,async()=>{
    const {doc,card,mount}=weeeklyReturn();
    if(timing==='arrival-popstate'){
      doc.emit('pageshow',{persisted:false});
      doc.emit('popstate',{state:doc.history.state});
    }
    const rects=card.getClientRects,focus=card.focus;
    if(timing==='late-css')card.getClientRects=()=>[];
    if(timing==='first-focus-ignored')card.focus=()=>{};
    await doc.paint();
    if(timing!=='arrival-popstate')assert.deepEqual(doc.focused,[]);
    if(timing==='late-css')await doc.paint();
    // CSS or focus readiness alone need not cause a body mutation.
    card.getClientRects=rects;
    card.focus=focus;
    for(const ms of [16,100,300,600]){doc.advance(ms);await doc.paint();}
    assert.deepEqual(doc.focused,['We can']);
    assert.equal(doc.window.scrollY,927.3333129882812);
    mount.unmount();
  });
}

test('a pending release return yields to another entry, a rapid Tab, a reader click or a modal',async()=>{
  for(const cause of ['other-entry','silent-entry','tab','reader','route','modal','unmount']){
    const {doc,card,mount}=weeeklyReturn();
    const focus=card.focus;
    card.focus=()=>{};
    if(cause!=='other-entry')await doc.paint();
    if(cause==='other-entry'||cause==='silent-entry')doc.window.navigation.currentEntry.key='other';
    if(cause==='other-entry')doc.emit('popstate',{state:doc.history.state});
    if(cause==='tab')doc.emit('keydown',{key:'Tab'});
    if(cause==='reader')doc.click(doc.main,{detail:0});
    if(cause==='route')doc.location.search='?section=members';
    if(cause==='modal')doc.main.setAttribute('aria-modal','true');
    if(cause==='unmount')mount.unmount();
    card.focus=focus;
    doc.resize();
    doc.main.setAttribute('class','ready');
    for(const ms of [16,100,300,600]){doc.advance(ms);await doc.paint();}
    assert.deepEqual(doc.focused,[],cause);
    if(cause!=='unmount')mount.unmount();
  }
});

test('a permanently unfocusable release does not start an endless animation loop',async()=>{
  const {doc,card,mount}=weeeklyReturn();
  let attempts=0;
  card.focus=()=>{attempts++;};
  for(let i=0;i<30;i++){doc.advance(100);await doc.paint();}
  assert.ok(attempts>1&&attempts<=5,'unexpected focus attempts: '+attempts);
  mount.unmount();
});

test('a rapid keyboard activation before the browser finishes scrolling saves the visible position',()=>{
  for(const [top,expected] of [[2100,1680],[-200,1680],[300,637]]){
    const doc=page({url});
    doc.window.innerHeight=884;
    const mount=doc.mountScroll(true);
    const el=button(doc,'featured');
    el.getClientRects=()=>[{top,bottom:top+44}];
    el.scrollIntoView=({block,behavior})=>{
      assert.equal(block,'center');assert.equal(behavior,'instant');
      doc.window.scrollY=1680;
    };
    doc.takeFocus(el);
    el.addEventListener('click',()=>mount.remember());
    doc.click(el,{detail:0});
    assert.equal(doc.history.state.artistScroll.y,expected);
    mount.unmount();
  }
});

test('a partial catalog waits for the right count and yields to the visitor or a modal',async()=>{
  const state=documentClick(2);
  for(const cause of ['none','keydown','wheel','pointerdown','touchstart','focusin','popstate','pagehide','modal','timeout','extra']){
    const doc=page({url,state});
    activate(doc);
    const mount=doc.mountScroll(true);
    anchor(doc,'cover');anchor(doc,'title');
    await doc.paint();
    assert.deepEqual(doc.focused,[]);
    if(cause==='timeout')doc.advance(12000);
    else if(cause==='modal')doc.main.setAttribute('aria-modal','true');
    else if(cause==='extra')anchor(doc,'extra');
    else if(cause!=='none')doc.emit(cause,{target:doc.main.firstChild});
    anchor(doc,'details');
    await doc.paint();
    assert.deepEqual(doc.focused,cause==='none'?['details']:[],cause);
    mount.unmount();
  }
});

test('old, forward, changed, direct and unrelated visits never restore the release source',async()=>{
  const state=documentClick();
  for(const change of ['forward','jump','direct','reload','push','id','group','origin','filters','fragment','format','malformed','entry']){
    const doc=page({url,state});
    activate(doc);
    const activation=doc.window.navigation.activation;
    if(change==='forward')activate(doc,target,-1);
    if(change==='jump')activate(doc,target,2);
    if(change==='direct')delete doc.window.navigation;
    if(['reload','push'].includes(change))activation.navigationType=change;
    if(change==='id')activate(doc,target+'-jp');
    if(change==='group')activate(doc,target.replace('/ive?','/adya?'));
    if(change==='origin')activate(doc,'https://elsewhere.invalid'+target);
    if(change==='filters')doc.location.search='?section=works';
    if(change==='fragment')activate(doc,target+'#track');
    if(change==='format')activate(doc,target+'&format=mv');
    if(change==='malformed')doc.history.state.artistReleaseLink.index=-1;
    if(change==='entry')activation.entry.key='unrelated';
    ['cover','title','details'].forEach(key=>anchor(doc,key));
    const mount=doc.mountScroll(true);
    await doc.paint();
    assert.deepEqual(doc.focused,[],change);
    mount.unmount();
  }
});

test('the release capture does not take over other components, modified clicks or rejected navigation',async()=>{
  const doc=page({url});
  const mount=doc.mountScroll(true);
  const check=()=>assert.deepEqual(doc.history.state,{unrelated:7});
  const link=anchor(doc,'chosen');
  for(const key of ['metaKey','ctrlKey','shiftKey','altKey','button','defaultPrevented']){
    doc.click(link,{[key]:key==='button'?1:true});check();
  }
  for(const attrs of [{download:''},{target:'_blank'},{hidden:''},{inert:''},{'aria-disabled':'true'},{'aria-hidden':'true'},
    {role:'dialog'},{'data-artist-timeline':''},{'data-timeline-host':''},{'data-genblue-link-trigger':'x'},{'data-wooah-link-trigger':'x'}]){
    doc.click(anchor(doc,'skip',attrs));check();
  }
  for(const to of [target+'&release='+id,target+'&member=a',target+'&media=b',target+'&work=c',target+'&track=2',target+'#track',
    '/artists/adya?section=works&release=adya','https://elsewhere.invalid'+target]){
    doc.click(anchor(doc,'skip',{},to));check();
  }
  link.addEventListener('click',event=>event.preventDefault());
  doc.click(link);
  await tick();
  check();
  mount.unmount();
  const denied=page({url,denyHistory:true});
  const off=denied.api.installArtistReleaseReturn();
  assert.equal(denied.click(button(denied,'title')).defaultPrevented,false);
  assert.deepEqual(denied.history.state,{unrelated:7});
  off();
});
