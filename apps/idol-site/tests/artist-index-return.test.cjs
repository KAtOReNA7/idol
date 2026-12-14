'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const ts=require('typescript');
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const postcss=require('postcss');
const registry=require('../data/artist-timeline-registry.json');
const origin='https://idol.test', indexUrl=origin+'/?view=groups';

// Run exactly what the browser sees before any React effect. The timeline
// provider is a transparent wrapper for this isolated server render.
function load(file,deps={}){
  const code=ts.transpileModule(readFileSync(file,'utf8'),{fileName:file,compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,
  }}).outputText;
  const exports={};
  vm.runInNewContext(code,{exports,require:key=>{assert.ok(Object.hasOwn(deps,key),key);return deps[key];}});
  return exports;
}
const layout=load('app/artists/layout.tsx',{
  '@/components/artist-index-return':load('components/artist-index-return.ts'),
  '@/components/artist-timeline-production':{ArtistTimelineProduction:({children})=>children},
  'react/jsx-runtime':require('react/jsx-runtime'),
}).default;
const html=renderToStaticMarkup(React.createElement(layout,{},React.createElement('a',{href:'/?view=groups'},'团体索引')));
const script=html.match(/^<script>([\s\S]*?)<\/script><a href="\/\?view=groups">/)?.[1];
assert.ok(script,'install before the index link');

function visit(path='/artists/ive',referrer=indexUrl){
  const calls=[],listeners=new Map(),decisions=[],windowEvents={};
  const location={origin,pathname:path,search:'',hash:'',assign:url=>calls.push('assign '+url)};
  const from={key:'index-key',index:1,url:indexUrl};
  const entry={key:'artist-key',index:2,url:origin+path,sameDocument:true};
  const navigation={
    canGoBack:true,activation:{navigationType:'push',entry,from},currentEntry:{...entry},
    entries:()=>[null,from,entry],
    traverseTo(key){calls.push(key);return {committed:Promise.resolve(),finished:Promise.resolve()};},
  };
  const window={
    navigation,approve:false,
    confirm(){decisions.push('confirm');return this.approve;},
    alert(){decisions.push('alert');},
    addEventListener(type,fn){windowEvents[type]=fn;},
  };
  function root(){
    return {gate:'',querySelector(selector){return this.gate&&selector.includes(this.gate)?{}:null;}};
  }
  const document={
    ...root(),referrer,hidden:false,readyState:'interactive',
    addEventListener(type,fn,capture=false){assert.equal(type,'click');listeners.set(fn,capture);},
    removeEventListener(type,fn,capture){assert.equal(type,'click');assert.equal(listeners.get(fn),capture);listeners.delete(fn);},
  };
  class Anchor {
    href=indexUrl;
    raw='/?view=groups';
    skip='';
    parent='';
    isConnected=true;
    root=document;
    getRootNode(){return this.root;}
    getAttribute(key){return key==='href'?this.raw:null;}
    matches(selector){return !!this.skip&&selector.includes(this.skip);}
    closest(selector){return this.parent&&selector.includes(this.parent)?{}:null;}
  }
  const install=()=>vm.runInNewContext(script,{location,window,document,HTMLAnchorElement:Anchor});
  install();
  const anchor=new Anchor();
  const click=(values={})=>{
    const event={
      defaultPrevented:false,button:0,cancelable:true,target:anchor,composedPath:()=>[anchor,document,window],
      preventDefault(){this.defaultPrevented=true;},...values,
    };
    for(const [listener,capture] of listeners)if(capture||!values.stopAtRoot)listener(event);
    return event.defaultPrevented;
  };
  return {location,document,window,navigation,from,entry,anchor,click,calls,decisions,install,root,listeners,windowEvents};
}

test('all 51 production artist home paths can use the original index without transferring search or scores',()=>{
  assert.equal(registry.length,51);
  assert.doesNotMatch(script,/localStorage|sessionStorage|history\.state|document\.cookie|pushState|replaceState/);
  for(const {path} of registry){
    const h=visit(path);
    h.install();
    assert.equal(h.listeners.size,1);
    assert.equal(h.click(),true,path);
    assert.deepEqual(h.calls,['index-key'],path);
    assert.equal(h.anchor.href,indexUrl);
  }
});

test('a root that stops bubbling does not lose a click before or after the load event',()=>{
  const h=visit();
  assert.equal(h.click({stopAtRoot:true}),true);
  assert.deepEqual(h.calls,['index-key']);
  h.document.readyState='complete';
  h.windowEvents.load?.();
  h.windowEvents.pageshow();
  assert.equal(h.listeners.size,1);
  assert.equal(h.click({defaultPrevented:true}),true);
  assert.deepEqual(h.calls,['index-key']);
  assert.equal(h.click({stopAtRoot:true}),true);
  assert.deepEqual(h.calls,['index-key','index-key']);
  assert.doesNotMatch(script,/stop(?:Immediate)?Propagation/);
});

test('keyboard and shadow-root activation use the actual link and tolerate a repeated click and a Back restore',()=>{
  const h=visit('/artists/izna');
  const host={},path=[{},h.anchor,{},host,h.document,h.window];
  h.anchor.root=h.root();
  const click=detail=>h.click({target:host,detail,composedPath:()=>path});
  assert.equal(click(0),true);
  assert.equal(click(1),true);
  assert.deepEqual(h.calls,['index-key']);
  h.windowEvents.pageshow();
  assert.equal(click(1),true);
  assert.deepEqual(h.calls,['index-key','index-key']);
});

test('leave other links, modified clicks, downloads and canceled actions to the existing controls',()=>{
  const h=visit();
  for(const event of [{button:1},{button:2},{metaKey:true},{ctrlKey:true},{shiftKey:true},{altKey:true},
    {cancelable:false},{composedPath:()=>[{},h.document]}])assert.equal(h.click(event),false);
  h.click({defaultPrevented:true});
  for(const skip of ['[target]','[download]','[aria-disabled="true"]']){
    h.anchor.skip=skip;
    assert.equal(h.click(),false);
  }
  h.anchor.skip='';
  h.anchor.raw='/?view=works';
  assert.equal(h.click(),false);
  h.anchor.raw='/?view=groups';
  h.anchor.href='https://elsewhere.test/?view=groups';
  assert.equal(h.click(),false);
  assert.deepEqual(h.calls,[]);
});

test('modal, dirty and pending saves stop native navigation too, including in the link shadow root',()=>{
  for(const shadow of [false,true]){
    const h=visit();
    if(shadow)h.anchor.root=h.root();
    for(const gate of ['[aria-modal="true"]','dialog[open]','[data-navigation-blocked="true"]','[data-dirty="true"]']){
      h.anchor.root.gate=gate;
      assert.equal(h.click(),true,gate);
    }
    assert.deepEqual(h.calls,[]);
    assert.deepEqual(h.decisions,['alert','confirm']);
    h.window.approve=true;
    assert.equal(h.click(),true);
    assert.deepEqual(h.calls,['index-key']);
  }
  const h=visit();
  for(const parent of ['[hidden]','[inert]','dialog','[role="dialog"]']){
    h.anchor.parent=parent;
    assert.equal(h.click(),false,parent);
  }
  assert.deepEqual(h.calls,[]);
});

test('direct visits, unrelated origins and unverified URL changes do not jump back',()=>{
  for(const referrer of ['','https://elsewhere.test/?view=groups',origin+'/',indexUrl+'&q=x']){
    const h=visit('/artists/ive',referrer);
    assert.equal(h.click(),false);
    assert.deepEqual(h.calls,[]);
  }
  for(const path of ['/','/artists','/artists/ive/inside','/manage'])assert.equal(visit(path).listeners.size,0);
  for(const patch of [{search:'?section=members'},{hash:'#record'},{pathname:'/artists/adya'}]){
    const h=visit();
    Object.assign(h.location,patch);
    assert.equal(h.click(),false);
    assert.deepEqual(h.calls,[]);
  }
});

test('member lists and profiles can return through the same artist document after replaceState',()=>{
  const h=visit();
  const list={...h.entry,index:3,key:'list',url:h.entry.url+'?section=members'};
  const profile={...h.entry,index:4,key:'profile',url:list.url+'&member=artist-a'};
  h.navigation.activation.entry={...h.entry,index:-1};
  h.navigation.entries=()=>[null,h.from,h.entry,list,profile];
  h.navigation.currentEntry=profile;
  h.location.search='?section=members&member=artist-a';
  assert.equal(h.click({detail:0}),true);
  assert.deepEqual(h.calls,['index-key']);
});

test('the index shortcut cannot jump over another artist, a fresh document or a direct profile visit',()=>{
  for(const invalid of ['other-group','prefix','different-document','missing-entry','direct','different-index','url-changed']){
    const h=visit();
    const list={...h.entry,index:3,key:'list',url:h.entry.url+'?section=members'};
    const profile={...h.entry,index:4,key:'profile',url:list.url+'&member=artist-a'};
    h.navigation.entries=()=>[null,h.from,h.entry,list,profile];
    h.navigation.currentEntry=profile;
    h.location.search='?section=members&member=artist-a';
    if(invalid==='other-group')list.url=origin+'/artists/adya';
    if(invalid==='prefix')list.url=h.entry.url+'-another';
    if(invalid==='different-document')list.sameDocument=false;
    if(invalid==='missing-entry')h.navigation.activation.entry={...h.entry,key:'older'};
    if(invalid==='direct')h.navigation.activation.entry=profile;
    if(invalid==='different-index')h.navigation.entries=()=>[null,{...h.from,key:'other'},h.entry,list,profile];
    if(invalid==='url-changed')h.location.search='?section=works';
    assert.equal(h.click(),false,invalid);
    assert.deepEqual(h.calls,[],invalid);
  }
});

test('Back from a work only reuses a verified adjacent index with the original artist key',()=>{
  for(const valid of [true,false]){
    const h=visit();
    h.navigation.activation.navigationType='traverse';
    h.navigation.activation.from={key:'work',index:3,url:origin+'/?view=works'};
    if(!valid)h.navigation.entries=()=>[h.from,{key:'other',url:origin+'/',index:1},h.entry];
    assert.equal(h.click(),valid);
    assert.deepEqual(h.calls,valid?['index-key']:[]);
  }
});

test('missing, replaced or stale history entries and unavailable navigation still follow the original href',()=>{
  for(const change of [
    h=>{delete h.window.navigation;},h=>{h.navigation.canGoBack=false;},
    h=>{h.navigation.activation=null;},h=>{h.navigation.activation.from=null;},
    h=>{h.navigation.activation.navigationType='reload';},h=>{h.navigation.activation.navigationType='traverse';h.navigation.entries=()=>[];},
    h=>{h.from.url=origin+'/?view=works';},h=>{h.from.url=null;},
    h=>{h.from.key=null;},h=>{h.from.index=5;},h=>{h.from.index=-1;h.navigation.currentEntry.index=0;},
    h=>{h.navigation.currentEntry=null;},h=>{h.navigation.currentEntry.key='new-entry';},
    h=>{h.navigation.traverseTo=()=>{throw new Error('gone');};},
  ]){
    const h=visit();
    change(h);
    assert.equal(h.click(),false,String(change));
    assert.deepEqual(h.calls,[]);
    assert.equal(h.anchor.href,indexUrl);
  }
});

test('a missing history key follows the original href only while the same visible, unedited page is current',async()=>{
  for(const change of [null,'navigating','dirty','blocked','hidden','detached','cancel']){
    const h=visit();
    h.navigation.traverseTo=()=>{
      const problem=new DOMException('mock traversal',change==='cancel'?'AbortError':'InvalidStateError');
      return {committed:Promise.reject(problem),finished:Promise.reject(problem)};
    };
    assert.equal(h.click(),true);
    if(change==='navigating')h.navigation.currentEntry.key='later';
    if(change==='dirty')h.document.gate='[data-dirty="true"]';
    if(change==='blocked')h.document.gate='[data-navigation-blocked="true"]';
    if(change==='hidden')h.document.hidden=true;
    if(change==='detached')h.anchor.isConnected=false;
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(h.calls,change?[]:['assign '+indexUrl],change);
  }
});

test('a rejected finish after a successful commit cannot trigger a second navigation',async()=>{
  const h=visit();
  h.navigation.traverseTo=()=>({committed:Promise.resolve(),finished:Promise.reject(new Error('cancelled'))});
  assert.equal(h.click(),true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(h.calls,[]);
});

test('KISS OF LIFE breadcrumb stays above the heading and UNIS footer controls reserve their own space',()=>{
  function declarations(file,selector){
    const values={};
    postcss.parse(readFileSync(file,'utf8')).walkRules(rule=>{
      if(rule.selector===selector)rule.walkDecls(d=>{values[d.prop]=d.value;});
    });
    return values;
  }
  const crumb=declarations('app/artists/kissoflife/kiof-artist.css','.kf-hero > .kf-crumb');
  assert.equal(crumb.position,'relative');
  assert.ok(Number(crumb['z-index'])>0);
  const file='components/design-review/unis-design-review.css';
  assert.equal(declarations(file,'.unis-figma .uf-footer')['flex-wrap'],'wrap');
  const logo=declarations(file,'.unis-figma .uf-footer .uf-logo');
  assert.notEqual(logo.position,'absolute');
  assert.equal(logo.flex,'0 0 104px');
  const links=declarations(file,'.unis-figma .uf-footer>div');
  assert.equal(links.width,'auto');
  assert.equal(links['flex-direction'],'row');
  assert.equal(links['flex-wrap'],'wrap');
});
