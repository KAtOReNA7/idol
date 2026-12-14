const assert = require('node:assert/strict');
const test = require('node:test');
const {compileFunction} = require('node:vm');
const {buildSync} = require('esbuild');
const {parseHTML} = require('linkedom');
const {act,createElement} = require('react');
const registry = require('../data/artist-timeline-registry.json');

const collection = [['待看','tonight'],['高分重温','rewatch'],['看过待评分','unrated']];
const actions = {
  babymonster:[['我的待看','tonight'],['待看 1 支','tonight'],['再看一遍喜欢的 MV','rewatch']],
  xg:collection, aespa:collection, kissoflife:[['接着发现','tonight']],
};
const queues = ['tonight','unrated','rewatch'];
const bundle = buildSync({
  stdin:{resolveDir:process.cwd(),loader:'tsx',contents:[
    ...Object.keys(actions).map(slug => 'export {default as '+slug+'} from "./app/artists/'+slug+'/page";'),
    'export {PublicAccessProvider as Access} from "./components/public-access";',
    'export {projectPublicCatalog} from "./lib/idol/public-catalog";',
  ].join('\n')},
  bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',metafile:true,
  external:['react','react/*','react-dom','react-dom/*'],loader:{'.css':'empty'},
});
assert.ok(!Object.keys(bundle.metafile.inputs).some(file => file.endsWith('snapshot.json')));
const pages = {exports:{}};
compileFunction(bundle.outputFiles[0].text,['module','exports','require'])(pages,pages.exports,require);
const api = pages.exports;

// One real destination per queue. No saved user records, media or network.
function catalog(slug) {
  const {groupId,name} = registry.find(group => group.slug===slug);
  const works = queues.map((queue,index) => ({
    id:'rec'+queue,groupIds:[groupId],song:queue,name:queue,officialTitle:queue,
    videoType:'官方MV',url:'https://www.youtube.com/watch?v=abcdefghij'+index,
    watched:queue==='tonight'?'未观看':'已观看',score:queue==='rewatch'?9:null,
    stageScore:null,stage:null,version:'',releaseDate:'2025-01-01',ratingIds:[],
  }));
  return {mode:'live',scope:{type:'artist',groupId},works,members:[],ratings:[],
    groups:[{id:groupId,name,memberIds:[],workIds:works.map(work => work.id)}]};
}

async function open(t,slug,owner,query={}) {
  // React warns about server-only inline scripts in this client-only mount.
  const report=console.error;
  t.mock.method(console,'error',(...args)=>{
    if(!String(args[0]).startsWith('Encountered a script tag while rendering React component.'))report(...args);
  });
  const {window} = parseHTML('<html><body><div id="root"></div></body></html>');
  const {document} = window;
  const path = '/artists/'+slug;
  const location = new URL(path+'?'+new URLSearchParams(query),'https://site.invalid');
  const history = {state:null,replaceState(state,_,url) {
    this.state=state;
    if(url)location.href=new URL(url,location).href;
  }};
  history.pushState=history.replaceState;
  const data=catalog(slug),requests=[];
  const noop=()=>{};
  const globals = {
    window,document,history,location,Element:window.Element,HTMLElement:window.HTMLElement,Event:window.Event,
    IS_REACT_ACT_ENVIRONMENT:true,addEventListener:window.addEventListener.bind(window),
    removeEventListener:window.removeEventListener.bind(window),scrollTo:noop,scrollY:0,
    requestAnimationFrame:fn=>setImmediate(fn),cancelAnimationFrame:clearImmediate,
    matchMedia:()=>({matches:false,addEventListener:noop,removeEventListener:noop}),
    getComputedStyle:()=>({getPropertyValue:()=>''}),sessionStorage:{getItem:()=>null,setItem:noop},
    async fetch(url,options={}) {
      requests.push([options.method??'GET',url]);
      return Response.json(owner?data:api.projectPublicCatalog(data));
    },
  };
  const saved=new Map(Object.keys(globals).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  Object.assign(globalThis,globals);
  window.HTMLElement.prototype.scrollIntoView=noop;
  window.HTMLElement.prototype.getBoundingClientRect=()=>({top:0});
  const container=document.getElementById('root');
  const root=require('react-dom/client').createRoot(container);
  t.after(async()=>{
    try{await act(async()=>root.unmount());}
    finally{
      for(const [key,original] of saved){
        if(original)Object.defineProperty(globalThis,key,original);
        else delete globalThis[key];
      }
    }
    assert.deepEqual(requests,[['GET','/api/catalog?artist='+slug+'&shape=display-v1']]);
  });
  const page=await api[slug]({searchParams:Promise.resolve(query)});
  await act(async()=>root.render(createElement(api.Access,{canEdit:owner},page)));
  const controls=()=>[...container.querySelectorAll('button,a[href]')].filter(el=>!el.closest('[hidden],[inert]'));
  const find=label=>controls().find(el=>el.textContent.trim().startsWith(label));
  const targets=key=>[...new Set(controls().filter(el=>el.hasAttribute('href'))
    .map(el=>new URL(el.getAttribute('href'),location).searchParams.get(key)).filter(Boolean))];
  return {container,location,find,targets};
}

for(const [slug,buttons] of Object.entries(actions)) {
  test(slug+' visitors can open public works without seeing private queue actions',async t=>{
    const {find,targets}=await open(t,slug,false);
    assert.ok(queues.some(queue=>targets('work').includes('rec'+queue)),'missing public MV');
    assert.deepEqual(targets('queue'),[]);
    assert.deepEqual(buttons.filter(([label])=>find(label)).map(([label])=>label),[]);
  });
  test(slug+' visitors following a private queue link can return to all public works',async t=>{
    const {container,location,find,targets}=await open(t,slug,false,{section:'works',queue:'tonight'});
    assert.deepEqual(targets('work'),[]);
    assert.match(container.textContent,/个人观看记录仅本人可见/);
    const reset=find('查看全部作品');
    assert.equal(reset?.getAttribute('href'),'/artists/'+slug+'?section=works');
    const click=Object.assign(new Event('click',{bubbles:true,cancelable:true}),{button:0});
    await act(async()=>reset.dispatchEvent(click));
    assert.equal(location.searchParams.get('queue'),null);
    assert.deepEqual(targets('work').sort(),['recrewatch','rectonight','recunrated']);
  });
  for(const [label,queue] of buttons) {
    test(slug+' owner opens '+label+' and gets the matching work',async t=>{
      const {find,location,targets}=await open(t,slug,true);
      const control=find(label);
      assert.ok(control&&!control.disabled,label);
      await act(async()=>control.click());
      assert.equal(location.searchParams.get('section'),'works');
      assert.equal(location.searchParams.get('queue'),queue);
      assert.deepEqual(targets('work'),['rec'+queue]);
    });
  }
}
