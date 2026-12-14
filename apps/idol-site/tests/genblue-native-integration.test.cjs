const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const esbuild=require('esbuild'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const archive=require('../data/genblue-bluecut.json');
// Actual modules, with only Cloudflare's environment stubbed. No network or DB.
const source=esbuild.buildSync({stdin:{contents:`export * from './lib/idol/genblue-bluecut'; export {projectCatalog} from './lib/idol/catalog'; export {projectArtistCatalog} from './lib/idol/artist-catalog'; export {memberWorks} from './lib/idol/member-works'; export {default as Page} from './components/genblue/bluecut-experience'; export {ArtistTimelineHostProvider} from './components/artist-timeline-host';`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',loader:{'.css':'empty'},external:['react','react/*','react-dom','react-dom/*','cloudflare:workers','server-only'],logLevel:'silent'}).outputFiles[0].text;
const mod={exports:{}};
vm.runInThisContext('(function(require,module,exports){'+source+'\n})')((name)=>name==='cloudflare:workers'?{env:{}}:name==='server-only'?{}:require(name),mod,mod.exports);
const api=mod.exports;
const snapshot=require('../data/snapshot.json');
const actual=api.projectArtistCatalog(api.projectCatalog(snapshot.tables,'snapshot',snapshot.capturedAt),archive.groupId);
const synthetic=JSON.parse(fs.readFileSync('../../handoffs/codex-20261022/combined-integration/tests/fixtures/genblue.synthetic-catalog.json','utf8'));

test('all six stable member IDs and eight exact video bindings match the existing snapshot without mutation',()=>{
  const before=JSON.stringify(actual);
  assert.equal(api.isGenblueCatalog(actual),true);
  for(const member of archive.members){assert.ok(api.resolveGenblueMember(actual,member.id));assert.ok(api.memberWorks(actual,member.id).length>0,'Missing member relation: '+member.id);}
  for(const media of archive.media){assert.ok(api.resolveGenblueMedia(actual,media),'Unbound video: '+media.key);const href=api.genblueRecordHref(actual,media,api.genblueMediaHref(media));assert.ok(href);const url=new URL(href,'https://test.invalid');assert.equal(url.searchParams.get('work'),media.workId);assert.equal(url.searchParams.get('video'),media.kind==='stage'?'stage':null);assert.equal(url.searchParams.get('returnTo'),api.genblueMediaHref(media));}
  assert.equal(JSON.stringify(actual),before);
});

test('watch actions can shrink below 320px inside the padded MV and stage panel',()=>{
  const css=require('postcss').parse(fs.readFileSync('components/genblue/bluecut.css','utf8'));
  function property(selector,key){
    let value;
    css.walkRules(rule=>{
      if(rule.selectors.includes(selector))rule.walkDecls(key,decl=>{value=decl.value.replace(/\s+/g,'');});
    });
    return value;
  }
  for(const selector of ['.gb-video-panel','.gb-video-panel .gb-record']){
    assert.equal(property(selector,'grid-template-columns'),'minmax(0,1fr)');
  }
  assert.equal(property('.gb-video-panel .gb-button','width'),'min(320px,100%)');
  assert.equal(property('.gb-video-panel .gb-button','box-sizing'),'border-box');
});

test('MV cast uses singleton records or exact named evidence; stage never borrows the MV cast',()=>{
  const knownCounts={rec28ldfRTrCU6:6,rec28ldfRTrCYg:6,rec28ldfRTrQJ1:6,recvxIZLjZmGMf:6};
  for(const media of archive.media){const members=api.genblueMediaMembers(actual,media);assert.equal(members.length,media.kind==='mv'?knownCounts[media.workId]:0);for(const member of members)assert.ok(api.memberWorks(actual,member.id).some(item=>item.work.id===media.workId)||api.genblueMediaEvidence(media)?.memberIds.includes(member.id));}
  const c=structuredClone(actual),media=archive.media[0],memberId=archive.members[0].id;
  c.ratings=[{id:'synthetic-mixed',workIds:[media.workId,'recOther'],memberIds:[memberId]}];assert.equal(api.genblueMediaMembers(c,media).length,0);
  c.ratings=[{id:'synthetic-mixed',workIds:[media.workId],memberIds:[memberId,archive.members[1].id]}];assert.equal(api.genblueMediaMembers(c,media).length,0);
});

test('wrong videos, duplicate IDs, foreign groups and unbound stage scores fail closed; zero remains a valid score',()=>{
  const media=archive.media[0],copy=()=>structuredClone(actual);
  for(const mutate of [c=>c.works.push({...c.works.find(w=>w.id===media.workId)}),c=>c.works.find(w=>w.id===media.workId).url='https://www.youtube.com/watch?v=wrongwrong1',c=>c.works.find(w=>w.id===media.workId).groupIds=['foreign']]){const c=copy();mutate(c);assert.equal(api.resolveGenblueMedia(c,media),null);assert.equal(api.genblueRecordHref(c,media,api.genblueMediaHref(media)),null);}
  const c=copy(),work=c.works.find(w=>w.id===media.workId);work.score=0;assert.equal(api.resolveGenblueMedia(c,media).score,0);work.score=null;assert.equal(api.resolveGenblueMedia(c,media).score,null);
  const stage=archive.media.find(m=>m.kind==='stage'),sw=c.works.find(w=>w.id===stage.workId);sw.stage={...sw.stage,scoreBinding:null};assert.equal(api.resolveGenblueMedia(c,stage),null);
});

test('member, release, media and record return routes preserve finite identity and reject foreign destinations',()=>{
  for(const m of archive.members)assert.equal(api.readGenblueRoute(api.genblueMemberHref(m.id)).member,m.id);
  for(const r of archive.releases)assert.equal(api.readGenblueRoute(api.genblueReleaseHref(r.key)).release,r.key);
  for(const m of archive.media)assert.equal(api.readGenblueRoute(api.genblueMediaHref(m)).media,m.key);
  for(const url of ['https://evil.example/','//evil.example/','/artists/wooah','/artists/genblue?section=members&member=recUnknown','/artists/genblue?section=works&format=stage&media='+archive.media[0].key])assert.equal(api.readGenblueRoute(url).valid,false);
});

const routes=['/artists/genblue','/artists/genblue?section=members','/artists/genblue?section=works','/artists/genblue?section=updates',...archive.members.map(m=>api.genblueMemberHref(m.id)),...archive.releases.map(r=>api.genblueReleaseHref(r.key)),...archive.media.map(m=>api.genblueMediaHref(m))];
test('real React renders homepage, directories, six member pages, eight releases, eight videos and timeline with synthetic read state',()=>{
  for(const route of routes){const html=renderToStaticMarkup(React.createElement(api.ArtistTimelineHostProvider,{value:{catalog:synthetic,loading:false,serverRoute:route}},React.createElement(api.Page)));assert.match(html,/data-genblue-native="bluecut"/);assert.doesNotMatch(html,/这个链接暂不可用|未找到这个/);if(route==='/artists/genblue')for(const m of archive.members)assert.ok(html.includes(m.cnName));}
  assert.equal(routes.length,26);
});

function genblueDom(t,overrides={}){
  const {parseHTML}=require('linkedom');
  const {window}=parseHTML('<html><body><div id="root"></div></body></html>');
  const {document}=window;
  const env={
    window,document,Element:window.Element,HTMLElement:window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true,
    location:new URL(api.GENBLUE_PATH,'https://site.invalid'),history:{state:null,replaceState(state){this.state=state;}},
    addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window),
    requestAnimationFrame:callback=>setTimeout(callback,1),cancelAnimationFrame:clearTimeout,
    fetch:()=>assert.fail('The injected catalog must not make requests'),
    ...overrides,
  };
  const saved=Object.fromEntries(Object.keys(env).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  Object.assign(globalThis,env);
  t.after(()=>{
    for(const [key,descriptor] of Object.entries(saved)){
      if(descriptor)Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  });
  const {createRoot}=require('react-dom/client');
  const container=document.getElementById('root');
  // LinkeDOM fires focus events but has no native document.activeElement.
  let focused;
  Object.defineProperty(document,'activeElement',{get:()=>focused?.isConnected?focused:document.body});
  document.addEventListener('focusin',event=>{focused=event.target;});
  function focus(target){
    target.addEventListener('focus',()=>{focused=target;});
    target.focus();
    assert.equal(document.activeElement,target);
  }
  return {window,document,container,createRoot,focus};
}

test('GENBLUE Back before the detail frame keeps the exact release link through Forward and Back',async t=>{
  const frames=new Map(),entries=[];
  let serial=0;
  const {Event}=require('linkedom');
  const {window,document,container,createRoot}=genblueDom(t,{
    Event,dispatchEvent:event=>window.dispatchEvent(event),
    requestAnimationFrame:fn=>{frames.set(++serial,fn);return serial;},
    cancelAnimationFrame:id=>frames.delete(id),
    ResizeObserver:class{observe(){} disconnect(){}},
  });
  window.scrollY=4585;
  window.scrollTo=({top})=>{window.scrollY=top;};
  history.pushState=function(state,_,href){
    entries.push({url:location.href,state:this.state},{url:new URL(href,location).href,state});
    this.state=state;
    location.href=entries[1].url;
  };
  const {createElement:h,act}=React;
  const root=createRoot(container);
  const paint=()=>{
    for(const node of container.querySelectorAll('main,a')){
      node.focus=options=>{
        assert.equal(options.preventScroll,true);
        node.dispatchEvent(new Event('focusin',{bubbles:true}));
      };
    }
    for(const [id,fn] of [...frames])if(frames.delete(id))fn();
  };
  const traverse=async (index,beforePaint)=>{
    location.href=entries[index].url;
    history.state=entries[index].state;
    await act(async()=>window.dispatchEvent(new Event('popstate')));
    beforePaint?.();
    paint();
  };
  try{
    await act(async()=>root.render(h(api.ArtistTimelineHostProvider,{value:{catalog:synthetic}},h(api.Page))));
    paint();
    const selector='[data-genblue-link-trigger="feature-cover:genblue-cococo-korea"]';
    const link=container.querySelector(selector);
    link.focus({preventScroll:true});
    await act(async()=>link.dispatchEvent(Object.assign(new Event('click',{bubbles:true,cancelable:true}),{button:0})));
    assert.equal(location.search,'?section=works&release=genblue-cococo-korea');
    assert.equal(document.activeElement.id,'genblue-main');
    // A background frame can still be queued when the user presses Back.
    await traverse(0);
    assert.equal(document.activeElement===container.querySelector(selector),true,'first Back: '+document.activeElement.tagName);
    assert.equal(window.scrollY,4585);
    await traverse(1);
    await traverse(0);
    assert.equal(document.activeElement===container.querySelector(selector),true);
    assert.equal(window.scrollY,4585);
    await traverse(1);
    const brand=container.querySelector('.gb-brand');
    await traverse(0,()=>brand.focus({preventScroll:true}));
    assert.equal(document.activeElement===brand,true,'a new keyboard target cancels pending restoration');
  }finally{
    await act(async()=>root.unmount());
  }
});

test('native navigation, focus and photos survive catalog errors and recovery across every GENBLUE page',async t=>{
  const {window,document,container,createRoot,focus}=genblueDom(t);
  const {createElement:h,act}=React;
  for(const url of routes){
    location.href=new URL(url,location).href;
    history.state=null;
    const root=createRoot(container);
    const show=value=>act(async()=>root.render(h(api.ArtistTimelineHostProvider,{value:{catalog:null,...value}},h(api.Page))));
    try{
      await show({loading:true});
      const menu=container.querySelector('.gb-brand');
      const target=container.querySelector('.gb-member-card,.gb-video-row,.gb-event-media,.gb-back')??menu;
      focus(target);
      const images=Array.from(container.querySelectorAll('img'));
      const failed=container.querySelector('.gb-member-card img');
      if(failed){
        failed.getBoundingClientRect=()=>({width:300,height:400});
        await act(async()=>failed.dispatchEvent(new window.Event('error')));
        assert.ok(target.querySelector('[data-image-status="error"]'));
      }
      const retry=container.querySelector('.ri-retry');
      if(failed)assert.ok(retry);
      const unchanged=()=>{
        assert.ok(menu.isConnected,url+' removed navigation');
        assert.ok(document.activeElement===target,url+' lost focus');
        assert.ok(images.every(image=>image===failed||image.isConnected),url+' recreated existing images');
        if(failed){
          assert.ok(retry.isConnected,url+' lost the image retry');
          assert.ok(!target.querySelector('img'),url+' retried without permission');
        }
      };
      await show({error:'合成读取失败'});
      assert.ok(container.querySelector('.gb-read-error'));
      unchanged();
      await show({loading:true});
      unchanged();
      await show({catalog:synthetic});
      assert.equal(container.querySelector('.gb-read-error'),null);
      unchanged();
      if(failed){
        await act(async()=>retry.click());
        const replacement=target.querySelector('img');
        assert.ok(replacement!==failed);
        assert.equal(replacement.getAttribute('src'),failed.getAttribute('src'));
        await act(async()=>replacement.dispatchEvent(new window.Event('load')));
        assert.equal(container.querySelector('.ri-retry'),null);
        assert.equal(document.activeElement,target);
      }
    }finally{
      await act(async()=>root.unmount());
    }
  }
});

test('a standalone GENBLUE page retries a failed catalog read without retrying unrelated photos or reusing stale records',async t=>{
  const {window,document,container,createRoot,focus}=genblueDom(t);
  const {createElement:h,act}=React;
  const requests=[];
  globalThis.fetch=(url,{signal})=>{
    const {promise,resolve}=Promise.withResolvers();
    requests.push({url,signal,resolve});
    return promise;
  };
  const root=createRoot(container);
  const show=value=>act(async()=>root.render(h(api.ArtistTimelineHostProvider,{value},h(api.Page))));
  const media=archive.media[0];
  location.href=new URL(api.genblueMediaHref(media),location).href;
  try{
    await show({});
    assert.equal(requests.length,1);
    assert.equal(requests[0].url,'/api/catalog?artist=genblue&shape=display-v1');
    const cover=container.querySelector('.gb-release-row img');
    const link=cover.closest('a');
    focus(link);
    cover.getBoundingClientRect=()=>({width:240,height:240});
    await act(async()=>cover.dispatchEvent(new window.Event('error')));
    const retry=container.querySelector('.ri-retry');
    assert.ok(retry);
    await act(async()=>requests[0].resolve(new Response(null,{status:503})));
    const readAgain=container.querySelector('.gb-read-error button');
    assert.ok(readAgain);
    await act(async()=>readAgain.click());
    assert.equal(requests.length,2);
    assert.equal(container.querySelector('.gb-read-error'),null);
    assert.match(container.querySelector('.gb-record').textContent,/正在读取/);
    await act(async()=>requests[1].resolve(Response.json(synthetic)));
    const record=container.querySelector('[data-film-primary="onsite"]');
    assert.equal(record.getAttribute('href'),api.genblueRecordHref(synthetic,media,api.genblueMediaHref(media)));
    assert.ok(document.activeElement===link);
    assert.ok(retry.isConnected);
    assert.equal(link.querySelector('img'),null);
    await show({catalog:null,loading:true});
    assert.equal(requests.length,2);
    await show({});
    assert.equal(requests.length,3);
    assert.equal(container.querySelector('[data-film-primary="onsite"]'),null);
    assert.match(container.querySelector('.gb-record').textContent,/正在读取/);
    await show({catalog:null,error:'合成读取失败'});
    assert.equal(requests[2].signal.aborted,true);
    await act(async()=>requests[2].resolve(Response.json(synthetic)));
    assert.equal(container.querySelector('[data-film-primary="onsite"]'),null);
    assert.ok(retry.isConnected);
  }finally{
    await act(async()=>root.unmount());
  }
});

test('night market MV evidence adds bidirectional browsing without inventing personal ratings or stage images',()=>{
  const media=archive.media.find(m=>m.videoId==='o5EdYwk8k9o');
  const before=JSON.stringify(actual),evidence=api.genblueMediaEvidence(media);
  assert.equal(evidence.kind,'mv');
  assert.equal(new Set(evidence.memberIds).size,6);
  const photo=fs.readFileSync('public'+evidence.image.src);
  assert.equal(photo.length,evidence.image.bytes);
  assert.equal(require('node:crypto').createHash('sha256').update(photo).digest('hex'),evidence.image.sha256);
  for(const id of evidence.memberIds){
    const relation=api.genblueMemberMedia(actual,id).find(r=>r.media.key===media.key);
    assert.ok(relation);assert.equal(relation.record,null);
    assert.equal(api.memberWorks(actual,id).some(r=>r.work.id===media.workId),false);
  }
  assert.equal(api.genblueMediaEvidence({...media,videoId:'_FJCv4my4eI'}),null);
  assert.equal(api.genblueMediaEvidence({...media,url:'https://example.com'}),null);
  for(const stage of archive.media.filter(m=>m.kind==='stage')){
    assert.equal(api.genblueMediaEvidence(stage),null);assert.equal(api.genblueMediaMembers(actual,stage).length,0);
  }
  const html=renderToStaticMarkup(React.createElement(api.ArtistTimelineHostProvider,{value:{catalog:actual,loading:false,serverRoute:api.genblueMediaHref(media)}},React.createElement(api.Page)));
  assert.ok(html.includes(evidence.image.src));assert.ok(html.includes(evidence.sourceUrl.replaceAll('&','&amp;')));
  assert.match(html,/MV 宣传照/);assert.doesNotMatch(html,/视频预览暂缺/);
  for(const m of archive.members)assert.ok(html.includes(m.cnName));
  assert.equal(JSON.stringify(actual),before);
});
