// Synthetic SSR, navigation and byte-integrity checks. Browser geometry is not claimed.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const {createRequire} = require('node:module');
const root = path.resolve(process.env.DESIGN_REVIEW_SOURCE_ROOT || path.resolve(__dirname, '../..'));
const overlay = path.resolve(process.env.DESIGN_REVIEW_OVERLAY_ROOT || root);
const req = createRequire(path.join(root, 'package.json'));
const ts = req('typescript');
const React = req('react');
const {renderToStaticMarkup} = req('react-dom/server');
const file = relative => fs.existsSync(path.join(overlay, relative)) ? path.join(overlay, relative) : path.join(root, relative);
const read = relative => fs.readFileSync(file(relative), 'utf8');
const json = relative => JSON.parse(read(relative));
const hash = filename => crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex');
const fixture = json('tests/fixtures/candidate37.synthetic.json');
const identities = [['recvxyICzHSB1r','YUJIN','崔有真'],['recvxyICzHvcNv','XIAOTING','沈小婷'],['recvxyICzHCOwh','CHAEHYUN','金采炫'],['recvxyICzHkiWq','DAYEON','金多娟'],['recvxyICzHOon2','HIKARU','江崎光'],['recvxyICzHvPnL','HUENING BAHIYYIH','休宁巴伊叶'],['rec28ldbniBgam','MASHIRO','坂本舞白'],['rec28ldbniBgvC','YESEO','姜睿序'],['recvxyICzHHBnl','YOUNGEUN','徐永恩']];
function scene(group) {
  const content = json(`data/${group}-artist.json`);
  const member = fixture.members.find(row => row.groupIds.includes(content.groupId));
  const seed = fixture.works.find(row => row.groupIds.includes(content.groupId));
  const names = ['玹洙','娜娜','洁莉','琴子','允夏','艾莉西亚','允娥','瑞院'];
  const members = group === 'unis'
    ? Object.entries(content.portraits).map(([id, image], i) => ({...member, id, stageName: image.stageName, cnName: names[i], groupIds: [content.groupId], photo: null}))
    : identities.map(([id,stageName,cnName], i) => ({...member,id,stageName,cnName,groupIds:i<6?[content.groupId]:i<8?['rec28ldfRTiCzI']:[],formerGroupIds:i<6?[]:[content.groupId],photo:null,profile:'',officialUrl:'',birthDate:'',status:''}));
  const inventory = json('data/stages/inventory.json'), stages = json('data/stage-videos.json');
  const works = inventory.works.filter(row => row.groupIds.includes(content.groupId)).map(row => ({...seed,id:row.recordId,name:row.name,song:row.song,groupIds:row.groupIds,url:row.mv.url,videoType:row.mv.videoType,releaseDate:row.mv.releaseDate||'',stage:stages[row.recordId]||null,score:null,stageScore:null,watched:'',stageSupplement:null}));
  return {...fixture, mode:'live', groups:[...fixture.groups.filter(row => row.id===content.groupId),{...fixture.groups[0],id:'rec28ldfRTiCzI',name:'MADEIN'}],members,works,ratings:[]};
}

// Reuse the compiled source while keeping all exports, request data and React
// context providers local to the individual renderer.
const compiled=new Map();
function compile(relative){
  if(!compiled.has(relative)){
    const code=ts.transpileModule(read(relative),{compilerOptions:{
      module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,
    }}).outputText;
    compiled.set(relative,new vm.Script('(function(require,exports){'+code+'\n})',{filename:relative}));
  }
  return compiled.get(relative);
}
function renderer(group, data, url=`/design-review/${group}`, state={}) {
  const cache = new Map(), navigation=[];
  const options = {catalog:data, input:json(`data/artist-timelines/${group}.json`), serverRoute:url, styleReady:true, ...state};
  const requests=[];
  const window={
    history:{state:{},pushState:(_state,_title,destination)=>navigation.push(destination),
      replaceState:(_state,_title,destination)=>navigation.push(destination)},
    location:new URL(url,'https://test.invalid'),addEventListener(){},removeEventListener(){},dispatchEvent(){},scrollTo(){},
  };
  const document={documentElement:{clientWidth:1024},getElementById:()=>({scrollIntoView(){}})};
  class ResizeObserver {observe(){} disconnect(){}}
  // This fetch never sends a request. The actual page and hook decide when to
  // call it, the URL, method, access level and which shape is requested.
  async function fetch(target,init={}){
    requests.push({target,method:init.method??'GET',cache:init.cache,prefer:new Headers(init.headers).get('Prefer')});
    return Response.json(scene(group),{headers:{'X-Catalog-Access':'public'}});
  }
  const context=vm.createContext({URL,URLSearchParams,Date,AbortController,DOMException,Event,
    window,document,ResizeObserver,fetch,setTimeout,clearTimeout,setInterval,clearInterval});
  function load(relative) {
    relative=path.normalize(relative);
    if(relative.endsWith('.css'))return {};
    if(relative.endsWith('.json'))return {default:json(relative)};
    if(cache.has(relative))return cache.get(relative);
    const exports={};cache.set(relative,exports);
    compile(relative).runInContext(context)(name=>{
      if(name==='@/components/use-artist-scroll'||name==='./use-artist-scroll')return {useArtistScroll:()=>()=>{}};
      if(name.startsWith('@/')||name.startsWith('.')){
        const target=name.startsWith('@/')?name.slice(2):path.join(path.dirname(relative),name);
        const match=['','.ts','.tsx','.mjs'].map(ext=>target+ext).find(candidate=>fs.existsSync(file(candidate))&&fs.statSync(file(candidate)).isFile());
        if(!match)throw Error(`Missing ${name} from ${relative}`);
        return load(match);
      }
      return req(name);
    },exports);
    return exports;
  }
  let page;
  async function production(){
    const params=window.location.searchParams;
    const query=Object.fromEntries([...params.keys()].map(key=>{
      const all=params.getAll(key);
      return [key,all.length===1?all[0]:all];
    }));
    const Page=load('app/artists/'+group+'/page.tsx').default;
    page=await Page({searchParams:Promise.resolve(query)});
    return {...api,page};
  }
  function view(){
    if(page)return page;
    const Component=load('components/design-review/'+group+'-design-review.tsx').default;
    return React.createElement(Component,{content:json('data/'+group+'-artist.json')});
  }
  let captured;
  function Capture(){
    // Capture the original handlers inside the renderer's hook dispatcher.
    // The component itself still reads the real access and timeline contexts.
    const {type:Component,props}=view();
    captured=Component(props);
    return null;
  }
  function host(child){
    const {ArtistTimelineHostProvider}=load('components/artist-timeline-host.tsx');
    return React.createElement(ArtistTimelineHostProvider,{value:options},child);
  }
  function tree(){
    renderToStaticMarkup(host(React.createElement(Capture)));
    return captured;
  }
  async function clientRequests(){
    const {window:dom}=req('linkedom').parseHTML('<html><body><div id="root"></div></body></html>');
    const env={window:dom,document:dom.document,IS_REACT_ACT_ENVIRONMENT:true};
    const saved=Object.keys(env).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]);
    Object.assign(globalThis,env);
    let root;
    try{
      root=req('react-dom/client').createRoot(dom.document.getElementById('root'));
      await React.act(async()=>root.render(host(React.createElement(Capture))));
      assert.equal(nodes(captured,n=>['alert','status'].includes(n.props?.role)).length,0,'catalog did not settle');
      return requests;
    }finally{
      try{if(root)await React.act(async()=>root.unmount());}
      finally{
        for(const [key,descriptor] of saved){
          if(descriptor)Object.defineProperty(globalThis,key,descriptor);
          else delete globalThis[key];
        }
      }
    }
  }
  const api={load,navigation,tree,clientRequests,render:()=>renderToStaticMarkup(host(view()))};
  return {...api,production};
}
function links(html){return [...html.matchAll(/href="([^"]+)"/g)].map(match=>new URL(match[1].replaceAll('&amp;','&'),'https://test.invalid'));}
function nodes(tree,predicate){if(!tree)return [];if(Array.isArray(tree))return tree.flatMap(value=>nodes(value,predicate));if(typeof tree!=='object')return [];return [...(predicate(tree)?[tree]:[]),...nodes(tree.props?.children,predicate)];}
function label(node){if(Array.isArray(node))return node.map(label).join('');if(typeof node==='string'||typeof node==='number')return String(node);return node&&typeof node==='object'?label(node.props?.children):'';}

async function assertCatalogRead(group){
  const runtime=['components/design-review/'+group+'-design-review.tsx',
    'components/use-artist-page-catalog.ts','lib/idol/catalog-read-deadline.ts'];
  for(const name of runtime){
    assert.doesNotMatch(read(name),/method\s*:\s*['"](?:POST|PATCH|PUT|DELETE)|localStorage|sessionStorage|CandidateArtistExperience/,name);
  }
  const requests=await renderer(group,undefined).clientRequests();
  assert.deepEqual(requests,[{target:'/api/catalog?artist='+group+'&shape=display-v1',
    method:'GET',cache:'no-store',prefer:'omit-stage-candidates'}]);
  assert.deepEqual(await renderer(group,scene(group)).clientRequests(),[],'host data must not issue an extra read');
}
module.exports={root,overlay,req,ts,React,renderToStaticMarkup,file,read,json,hash,scene,renderer,links,nodes,label,assertCatalogRead};
