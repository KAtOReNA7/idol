const assert = require('node:assert/strict');
const {test} = require('node:test');
const {compileFunction} = require('node:vm');
const {buildSync} = require('esbuild');
const {parseHTML} = require('linkedom');
const {act,createElement:h,Profiler} = require('react');

const source = [
  "export {default as Page} from './app/artists/wooah/page';",
  "export {ArtistTimelineHostProvider as Host} from './components/artist-timeline-host';",
  "export {design,wooahRecordHref} from './lib/idol/wooah-editorial';",
].join('\n');
const bundle = buildSync({
  stdin:{contents:source,resolveDir:process.cwd(),loader:'tsx'},
  bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',
  external:['react','react/*','react-dom','react-dom/*'],loader:{'.css':'empty'},
});
const route = {exports:{}};
compileFunction(bundle.outputFiles[0].text,['module','exports','require'])(route,route.exports,require);
const {Page,Host,design,wooahRecordHref} = route.exports;
const video = design.videos.find(v=>v.kind==='mv');
const member = design.members.find(m=>!m.historical);
const catalog = {
  groups:[{id:design.groupId,name:'WOOAH'}],
  members:[{id:member.id,groupIds:[design.groupId],name:member.name,stageName:member.name,cnName:member.displayName}],
  works:[{id:video.workId,song:video.title,url:video.url,groupIds:[design.groupId],score:0,stageScore:null,watched:''}],
  ratings:[{id:'recSynthetic',memberIds:[member.id],workIds:[video.workId],score:null,stylingScore:null}],
};

async function mount(t,query=''){
  const {window}=parseHTML('<html><body><div id="root"></div></body></html>');
  const {document}=window;
  const requests=[];
  const env={
    window,document,Element:window.Element,HTMLElement:window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true,
    location:new URL(design.path+query,'https://site.invalid'),history:{state:null,replaceState(state){this.state=state;}},
    addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window),
    getComputedStyle:()=>({getPropertyValue:()=>''}),
    requestAnimationFrame:callback=>setTimeout(callback,1),cancelAnimationFrame:clearTimeout,
    fetch:(url,options)=>{
      const {promise,resolve}=Promise.withResolvers();
      requests.push({url,options,resolve});
      return promise;
    },
  };
  const saved=Object.fromEntries(Object.keys(env).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  Object.assign(globalThis,env);
  // LinkeDOM provides focus events but does not track document.activeElement.
  let active;
  Object.defineProperty(document,'activeElement',{get:()=>active?.isConnected?active:document.body});
  document.oninput=null;
  const root=require('react-dom/client').createRoot(document.getElementById('root'));
  t.after(async()=>{
    try{await act(async()=>root.unmount());}
    finally{
      for(const [key,descriptor] of Object.entries(saved)){
        if(descriptor)Object.defineProperty(globalThis,key,descriptor);
        else delete globalThis[key];
      }
    }
  });
  const find=selector=>document.querySelector(selector);
  const commits=[];
  const record=()=>commits.push({status:find('.wa-catalog-status')?.getAttribute('role'),link:find('.wa-video-hit')?.textContent});
  const page=await Page({searchParams:Promise.resolve(Object.fromEntries(env.location.searchParams))});
  const show=value=>act(async()=>root.render(h(Host,{value},h(Profiler,{id:'wooah',onRender:record},page))));
  const visit=search=>act(async()=>{
    location.search=search;
    window.dispatchEvent(new window.Event('popstate'));
  });
  function track(selector){
    const link=find(selector);
    assert.ok(link);
    link.addEventListener('focus',()=>{active=link;});
    link.focus();
    assert.ok(document.activeElement===link);
    const images=[...document.querySelectorAll('img')];
    return (except)=>{
      assert.ok(document.activeElement===link,'catalog update removed the focused link');
      assert.ok(find(selector)===link);
      assert.ok(images.every(image=>image===except||image.isConnected),'catalog update recreated an existing image');
    };
  }
  return {window,requests,show,find,track,commits,visit};
}

test('WOOAH home keeps MV focus and failed cover through catalog failure, retry and recovery',async t=>{
  const {window,requests,show,find,track}=await mount(t);
  await show({});
  assert.equal(requests.length,1);
  assert.equal(requests[0].url,'/api/catalog?artist=wooah&shape=display-v1');
  assert.equal(requests[0].options.credentials,'same-origin');
  assert.equal(requests[0].options.cache,'no-store');
  assert.equal(requests[0].options.headers.Prefer,'omit-stage-candidates');
  assert.equal(find('.wa-footer a:last-child').getAttribute('href'),'/?view=groups');
  const unchanged=track('.wa-video-hit');
  const link=find('.wa-video-hit');
  const failed=link.querySelector('img');
  failed.getBoundingClientRect=()=>({width:320,height:180});
  await act(async()=>failed.dispatchEvent(new window.Event('error')));
  const retryCover=find('.ri-retry');
  assert.ok(retryCover);
  await act(async()=>requests[0].resolve(new Response(null,{status:503})));
  unchanged(failed);
  assert.ok(retryCover.isConnected);
  await act(async()=>find('.wa-catalog-status[role="alert"] button').click());
  assert.equal(requests.length,2);
  assert.ok(find('.wa-catalog-status[role="status"]'));
  unchanged(failed);
  await act(async()=>requests[1].resolve(Response.json(catalog)));
  assert.ok(!find('.wa-catalog-status'));
  unchanged(failed);
  assert.match(find('.wa-video-hit').textContent,/评分 0\.0/);
  assert.equal(find('.wa-video-hit').getAttribute('href'),wooahRecordHref(catalog,video,design.path));
  assert.ok(retryCover.isConnected);
  assert.ok(!link.querySelector('img'));
  await act(async()=>retryCover.click());
  const replacement=link.querySelector('img');
  assert.equal(replacement.getAttribute('src'),failed.getAttribute('src'));
  await act(async()=>replacement.dispatchEvent(new window.Event('load')));
  assert.ok(!find('.ri-retry'));
  unchanged(failed);
});

for(const [label,query,selector] of [
  ['work directory','?section=works','.wa-video-hit'],
  ['member MV','?section=members&member='+member.id,'.wa-member-videos a'],
  ['MV participant','?section=works&format=mv&media='+video.key,'.wa-mv-members a'],
])test('WOOAH '+label+' keeps its focused link when timeline loading changes',async t=>{
  const {show,find,track,requests}=await mount(t,query);
  await show({catalog,timelineLoading:true});
  const unchanged=track(selector);
  const href=find(selector).getAttribute('href');
  await show({catalog,timelineLoading:false});
  unchanged();
  assert.equal(find(selector).getAttribute('href'),href);
  assert.equal(requests.length,0);
});

test('WOOAH rejects incomplete data and cancels standalone reads when host records take over',async t=>{
  const {show,find,requests}=await mount(t);
  await show({});
  await act(async()=>requests[0].resolve(Response.json({...catalog,ratings:undefined})));
  assert.ok(find('.wa-catalog-status[role="alert"]'));
  await act(async()=>find('.wa-catalog-status button').click());
  await show({catalog});
  assert.equal(requests[1].options.signal.aborted,true);
  await act(async()=>requests[1].resolve(new Response(null,{status:503})));
  assert.ok(!find('.wa-catalog-status'));
  assert.match(find('.wa-video-hit').textContent,/评分 0\.0/);
  await show({});
  assert.equal(requests.length,3);
  assert.ok(find('.wa-catalog-status[role="status"]'));
  assert.doesNotMatch(find('.wa-video-hit').textContent,/评分/);
});

test('WOOAH does not briefly show a previous standalone score on a new read',async t=>{
  const {show,requests,commits}=await mount(t);
  await show({});
  await act(async()=>requests[0].resolve(Response.json(catalog)));
  assert.match(commits.at(-1).link,/评分 0\.0/);
  await show({catalog:null,loading:true});
  const before=commits.length;
  await show({});
  assert.equal(requests.length,2);
  assert.ok(commits.length>before);
  for(const snapshot of commits.slice(before)){
    assert.doesNotMatch(snapshot.link,/评分/);
    assert.equal(snapshot.status,'status');
  }
});

test('WOOAH preserves draft searches across filters, follows history and closes the original image on navigation',async t=>{
  const {window,show,find,visit}=await mount(t,'?section=works&q=BLUSH');
  await show({catalog});
  const input=find('#wooah-work-query');
  assert.equal(input.value,'BLUSH');
  await act(async()=>{
    const {set}=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value');
    set.call(input,'POM');
    input.dispatchEvent(new window.Event('input',{bubbles:true}));
  });
  await visit('?section=works&q=BLUSH&format=mv');
  assert.equal(find('#wooah-work-query').value,'POM');
  await visit('?section=works&q=UNFRAMED');
  assert.equal(find('#wooah-work-query').value,'UNFRAMED');
  await visit('?section=works');
  assert.equal(find('#wooah-work-query').value,'');
  const rects=Object.getOwnPropertyDescriptor(window.HTMLElement.prototype,'getClientRects');
  window.HTMLElement.prototype.getClientRects=()=>[{}];
  t.after(()=>{
    if(rects)Object.defineProperty(window.HTMLElement.prototype,'getClientRects',rects);
    else delete window.HTMLElement.prototype.getClientRects;
  });
  document.body.style.getPropertyPriority=()=>'';
  const original=find('.wa-image-open');
  await act(async()=>original.dispatchEvent(new window.Event('stage-original-photo-open',{cancelable:true})));
  assert.equal(find('[role="dialog"] img').getAttribute('src'),original.getAttribute('href'));
  await visit('?section=members');
  assert.ok(!find('[role="dialog"]'));
  await visit('?section=works');
  assert.ok(!find('[role="dialog"]'));
});
