'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {compileFunction}=require('node:vm');
const {buildSync}=require('esbuild');
const {parseHTML}=require('linkedom');
const {act,createElement:h,Profiler}=require('react');
const registry=require('../data/artist-timeline-registry.json');
const pages=['genblue','vvup','wooah','kep1er','unis'];
const media={
  genblue:require('../data/genblue-bluecut.json').media.find(item=>item.kind==='mv'),
  wooah:require('../data/wooah-editorial.json').videos.find(item=>item.kind==='mv'),
};

// The two editorial pages only bind scores to exact published video IDs.
// Render the actual routes with synthetic records, no private data or network.
const bundle=buildSync({
  stdin:{resolveDir:process.cwd(),contents:[
    ...pages.map(slug=>'export {default as '+slug+'} from "./app/artists/'+slug+'/page"'),
    'export {PublicAccessProvider as Access} from "./components/public-access"',
    'export {ArtistTimelineHostProvider as Host} from "./components/artist-timeline-host"',
  ].join('\n')},
  bundle:true,write:false,metafile:true,platform:'node',format:'cjs',jsx:'automatic',
  external:['react','react/*','react-dom','react-dom/*'],loader:{'.css':'empty'},
});
assert.ok(!Object.keys(bundle.metafile.inputs).some(file=>file.endsWith('snapshot.json')));
const mod={exports:{}};
compileFunction(bundle.outputFiles[0].text,['module','exports','require'])(mod,mod.exports,require);
const api=mod.exports;

function sample(slug,score){
  const {groupId}=registry.find(group=>group.slug===slug);
  const item=media[slug];
  const id=item?.workId??'recSyntheticWork';
  const song=score===null?'Public song':'Synthetic '+score.toFixed(1);
  return {
    mode:'live',scope:{type:'artist',groupId},
    groups:[{id:groupId,name:slug,memberIds:[],workIds:[id]}],members:[],ratings:[],
    works:[{id,song,name:song,groupIds:[groupId],score,stageScore:null,watched:'',stage:null,
      videoType:'官方MV',ratingIds:[],releaseDate:'2024-03-05',url:item?.url??'https://www.youtube.com/watch?v=abcdefghijk'}],
  };
}

async function mount(t,slug){
  const {window}=parseHTML('<html><head></head><body><div id="root"></div></body></html>');
  const query={section:'works',format:'mv'};
  if(slug==='genblue')query.media=media.genblue.key;
  const location=new URL('https://site.invalid/artists/'+slug+'?'+new URLSearchParams(query));
  const requests=[],commits=[],reloads=[];
  location.reload=()=>reloads.push(location.href);
  const noop=()=>{};
  const env={
    window,document:window.document,Element:window.Element,HTMLElement:window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true,
    location,history:{state:null,replaceState(value){this.state=value;}},
    addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window),
    innerWidth:1024,innerHeight:800,scrollTo:noop,scrollY:0,scrollX:0,
    ResizeObserver:class {observe(){} unobserve(){} disconnect(){}},
    matchMedia:()=>({matches:false,addEventListener:noop,removeEventListener:noop}),
    getComputedStyle:()=>({display:'block',getPropertyValue:()=>''}),
    requestAnimationFrame:fn=>setImmediate(()=>fn(performance.now())),cancelAnimationFrame:clearImmediate,
    fetch(url,options){
      const {promise,resolve}=Promise.withResolvers();
      requests.push({url,options,resolve});
      return promise; // Intentionally ignore abort to exercise late replies.
    },
  };
  const saved=Object.keys(env).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]);
  Object.assign(globalThis,env);
  const container=window.document.getElementById('root');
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
  const view=await api[slug]({searchParams:Promise.resolve(query)});
  const text=()=>container.textContent;
  const show=(canEdit,host={})=>act(async()=>root.render(
    h(api.Access,{canEdit},h(api.Host,{value:host},h(Profiler,{id:slug,onRender:()=>commits.push(text())},view)))));
  const deliver=(i,response)=>act(async()=>{
    const {url,options,resolve}=requests[i];
    assert.equal(url,'/api/catalog?artist='+slug+'&shape=display-v1');
    assert.equal(options.cache,'no-store');
    assert.equal(new Headers(options.headers).get('Prefer'),'omit-stage-candidates');
    resolve(response);
  });
  const reply=(i,score,access)=>deliver(i,Response.json(sample(slug,score),{headers:access?{'X-Catalog-Access':access}:{}}));
  const retry=()=>act(async()=>{
    const button=[...container.querySelectorAll('button')].find(b=>/重新读取|重新加载/.test(b.textContent));
    assert.ok(button,'缺少重试入口 '+slug);
    button.click();
  });
  return {text,show,reply,retry,deliver,requests,commits,reloads};
}

for(const slug of pages){
  test(slug+' clears the previous role on the first commit and ignores both late responses',async t=>{
    const {show,text,reply,requests,commits}=await mount(t,slug);
    await show(true);
    await reply(0,9.7,'owner');
    assert.match(text(),/9\.7/);
    commits.length=0;
    for(const role of [false,true,false]){
      const start=commits.length;
      await show(role);
      assert.ok(commits.length>start);
      assert.doesNotMatch(commits[start],/9\.7/,'旧身份内容仍出现在切换后的第一帧');
    }
    assert.equal(requests.length,4);
    assert.ok(requests[1].options.signal.aborted&&requests[2].options.signal.aborted);
    await reply(3,null,'public');
    assert.match(text(),media[slug]?/未评分/:/Public song/);
    const current=text();
    await reply(2,8.6,'owner');
    await reply(1,7.5,'public');
    assert.equal(text(),current);
    assert.ok(commits.length>=4);
    for(const commit of commits)assert.doesNotMatch(commit,/9\.7|8\.6|7\.5/);
  });

  test(slug+' preserves independent retry and host injection after a role mismatch',async t=>{
    const {show,text,reply,retry,requests,reloads}=await mount(t,slug);
    await show(false);
    await reply(0,9.7,'owner');
    assert.match(text(),/登录状态已变化/);
    assert.doesNotMatch(text(),/9\.7/);
    await retry();
    if(slug==='kep1er'){
      assert.deepEqual(reloads,[location.href]);
      await show(true);
    }else assert.deepEqual(reloads,[]);
    await reply(1,0);
    assert.match(text(),/0\.0/);
    let retried=0;
    await show(false,{catalog:null,error:'合成读取失败',onRetry:()=>retried++});
    assert.match(text(),/合成读取失败/);
    await retry();
    assert.equal(retried,1);
    await show(false,{catalog:sample(slug,null)});
    assert.match(text(),media[slug]?/未评分/:/Public song/);
    assert.equal(requests.length,2);
    await show(true);
    assert.equal(requests.length,3);
    await show(false,{catalog:null,loading:true});
    assert.ok(requests[2].options.signal.aborted);
    await reply(2,8.6,'owner');
    assert.doesNotMatch(text(),/8\.6/);
  });
}

for(const slug of ['genblue','wooah']){
  test(slug+' still rejects a catalog for another editorial group',async t=>{
    const {show,text,deliver}=await mount(t,slug);
    await show(false);
    const data=sample(slug,9.7);
    data.scope.groupId='recOtherGroup';
    await deliver(0,Response.json(data,{headers:{'X-Catalog-Access':'public'}}));
    assert.doesNotMatch(text(),/9\.7/);
    assert.match(text(),slug==='genblue'?/资料库尚未读取完整/:/暂时无法读取本团记录/);
    if(slug==='wooah'){
      await show(false,{catalog:data});
      assert.match(text(),/暂时无法读取本团记录/);
    }
  });
}

test('VVUP retains the scroll restoration state only within the same access period',async t=>{
  const {show,text,reply}=await mount(t,'vvup');
  await show(true);
  await reply(0,9.7,'owner');
  await show(true,{catalog:null,loading:true});
  await show(true);
  assert.match(text(),/正在打开 VVUP 档案/);
  await show(false);
  await show(true);
  assert.doesNotMatch(text(),/正在打开 VVUP 档案|9\.7/);
});
