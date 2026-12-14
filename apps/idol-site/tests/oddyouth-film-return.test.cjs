'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {compileFunction} = require('node:vm');
const {buildSync} = require('esbuild');
const {parseHTML} = require('linkedom');
const {act, createElement: h} = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const content = require('../data/oddyouth-artist.json');
const design = require('../data/oddyouth-native-design.json');
const reviewed = require('../data/oddyouth-review-editorial.json');
const stages = design.works.filter(v => v.type === 'STAGE');
const catalog = {groups:[{id:content.groupId, name:'ODD YOUTH'}],members:[],ratings:[],mode:'live',
  works:reviewed.works.map(w=>({...w,groupIds:[content.groupId],song:w.title,score:null,stageScore:null}))};
const route = v => '/artists/oddyouth?section=works&format=stage&media=' + v.key;
const code = buildSync({
  stdin:{contents:[
    "export {default as Artist} from './components/oddyouth-artist';",
    "export {ArtistTimelineHostProvider as Host} from './components/artist-timeline-host';",
    "export {PublicAccessProvider as Public} from './components/public-access';",
  ].join('\n'),resolveDir:process.cwd(),loader:'tsx'},
  bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',
  external:['react','react/*','react-dom','react-dom/*'],loader:{'.css':'empty'},
}).outputFiles[0].text;

function renderer(globals={}) {
  const mod={exports:{}};
  compileFunction(code,['module','exports','require',...Object.keys(globals)])(mod,mod.exports,require,...Object.values(globals));
  const {Artist,Host,Public}=mod.exports;
  return (video,data=catalog)=>h(Public,{canEdit:false},
    h(Host,{value:{catalog:data,loading:!data,serverRoute:route(video)}},h(Artist,{content})));
}

test('ODD YOUTH assigns stable focus keys only to the two bound stage actions',()=>{
  const render=renderer();
  assert.equal(stages.length,6);
  assert.equal(stages.filter(v=>v.id).length,2);
  for(const row of stages){
    const action=data=>parseHTML(renderToStaticMarkup(render(row,data))).document.querySelector('.oy-film-screen');
    const link=action(catalog);
    if(!row.id){
      assert.equal(link.tagName,'BUTTON');
      assert.equal(link.getAttribute('data-film-primary'),'view-only');
      assert.equal(link.getAttribute('data-film-video'),row.videoId);
      assert.equal(link.hasAttribute('href'),false);
      assert.equal(link.getAttribute('aria-haspopup'),'dialog');
      assert.equal(link.hasAttribute('data-member-work-trigger'),false);
      continue;
    }
    assert.equal(link.getAttribute('data-film-primary'),'onsite');
    assert.equal(link.getAttribute('data-member-work-trigger'),'artist-media:'+row.key);
    const url=new URL(link.getAttribute('href'),'https://test.invalid');
    assert.equal(url.searchParams.get('returnTo'),route(row));
    assert.equal(url.searchParams.get('work'),row.id);
    assert.equal(url.searchParams.get('video'),'stage');
    const waiting=action(null);
    assert.equal(waiting.getAttribute('data-film-primary'),'pending');
    assert.equal(waiting.hasAttribute('data-member-work-trigger'),false);
    const other=action({...catalog,works:catalog.works.filter(w=>w.id!==row.id)});
    assert.equal(other.hasAttribute('data-member-work-trigger'),false);
  }
});

test('ODD YOUTH restores the actual clicked film after a delayed catalog, without centering it',t=>{
  const row=stages.find(v=>v.videoId==='vTgOwzJcTXA');
  const {window}=parseHTML('<html><body><div id="test"></div></body></html>');
  const {document}=window, base='https://test.invalid';
  const location=new URL(route(row),base);
  const history={state:{other:'unchanged'},replaceState(next){this.state=next;}};
  const focused=[],moves=[],frames=new Map();
  let token=0;
  const raf=fn=>{frames.set(++token,fn);return token;};
  const flush=()=>{for(const [id,fn] of [...frames]){frames.delete(id);fn();}};
  Object.assign(window,{location,history,scrollY:114,scrollTo({top}){moves.push(top);window.scrollY=top;}});
  window.HTMLElement.prototype.focus=function(options){focused.push({key:this.dataset.memberWorkTrigger,options});};
  const old=[global.window,global.document,global.IS_REACT_ACT_ENVIRONMENT];
  Object.assign(global,{window,document,IS_REACT_ACT_ENVIRONMENT:true});
  const render=renderer({window,document,location,history,Element:window.Element,
    requestAnimationFrame:raf,cancelAnimationFrame:id=>frames.delete(id),
    addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window),
    ResizeObserver:class{observe(){} disconnect(){}}});
  const root=require('react-dom/client').createRoot(document.getElementById('test'));
  t.after(()=>{
    try{act(()=>root.unmount());}
    finally{[global.window,global.document,global.IS_REACT_ACT_ENVIRONMENT]=old;}
  });
  const paint=next=>act(()=>{root.render(next);});
  paint(render(row));
  flush();
  const expected={path:route(row),key:'artist-media:'+row.key};
  const click=Object.assign(new window.Event('click',{bubbles:true,cancelable:true}),{button:0});
  act(()=>document.querySelector('a.oy-film-screen img').dispatchEvent(click));
  assert.deepEqual(history.state.memberWorkFocus,expected);
  assert.deepEqual(history.state.artistScroll,{path:route(row),y:114});
  assert.equal(history.state.other,'unchanged');
  paint(null);
  window.scrollY=0;
  paint(render(row,null));
  flush();
  assert.equal(focused.length,0);
  assert.ok(document.querySelector('[data-film-primary="pending"]'));
  paint(render(row));
  flush();
  assert.deepEqual(focused,[{key:expected.key,options:{preventScroll:true}}]);
  assert.equal(window.scrollY,114);
  assert(moves.every(y=>y===114));
});
