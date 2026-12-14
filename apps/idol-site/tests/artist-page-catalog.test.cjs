const assert=require('node:assert/strict');
const {test}=require('node:test');
const {compileFunction}=require('node:vm');
const {buildSync}=require('esbuild');
const {parseHTML}=require('linkedom');
const {act,createElement:h,Profiler}=require('react');
const registry=require('../data/artist-timeline-registry.json');
const fixture=require('./fixtures/candidate37.synthetic.json');
const editorial=['cherrybullet','everglow','fromis9','izone','weeekly','rocketpunch','idle'];
const artists=[...editorial,'billlie','ive','illit','madein','purplekiss','qwer','rescene','triples'];
const source=[
  ...artists.map(slug=>"export {default as "+slug+"} from './app/artists/"+slug+"/page';"),
  "export {ArtistTimelineHostProvider as Host} from './components/artist-timeline-host';",
  "export {projectPublicCatalog} from './lib/idol/public-catalog';",
  "export {isDisplayCatalog} from './lib/idol/catalog-shape';",
].join('\n');
const bundle=buildSync({
  stdin:{contents:source,resolveDir:process.cwd(),loader:'tsx'},
  bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',
  external:['react','react/*','react-dom','react-dom/*'],loader:{'.css':'empty'},
});
const routes={exports:{}};
compileFunction(bundle.outputFiles[0].text,['module','exports','require'])(routes,routes.exports,require);
const api=routes.exports;

function sample(slug){
  const {groupId,name}=registry.find(g=>g.slug===slug);
  // The editorial pages use their public roster. The other seven use catalog IDs.
  const profile=slug==='idle'?require('../data/runtime/idle-design-public.json').members[0]
    :slug==='billlie'?require('../data/runtime/billlie-figma-catalog.json').members[0]
    :editorial.includes(slug)?require('../data/'+slug+'-public.json').members[0]:null;
  const member={...fixture.members[0],id:profile?.id??'recSyntheticMember',groupIds:[groupId],photo:null};
  const work={...fixture.works[0],groupIds:[groupId],score:0,stageScore:null,stage:null};
  const rating={...fixture.ratings[0],memberIds:[member.id],workIds:[work.id],score:0,stylingScore:null,photo:null};
  const group={...fixture.groups[0],id:groupId,name,memberIds:[member.id],workIds:[work.id]};
  return api.projectPublicCatalog({
    scope:{type:'artist',groupId},groups:[group],members:[member],works:[work],ratings:[rating],
  });
}

async function mount(t,slug){
  const catalog=sample(slug);
  const member=catalog.members[0].id;
  const query={section:'members',member};
  const {window}=parseHTML('<html><body><div id="root"></div></body></html>');
  const {document}=window;
  const calls=[];
  const env={
    window,document,Element:window.Element,HTMLElement:window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true,
    location:new URL('/artists/'+slug+'?'+new URLSearchParams(query),'https://site.invalid'),
    history:{state:null,replaceState(state){this.state=state;}},
    addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window),
    getComputedStyle:()=>({getPropertyValue:()=>''}),
    requestAnimationFrame:callback=>setTimeout(callback,1),cancelAnimationFrame:clearTimeout,
    fetch:(url,options)=>{
      const {promise,resolve,reject}=Promise.withResolvers();
      calls.push({url,options,resolve,reject});
      return promise;
    },
  };
  const saved=Object.fromEntries(Object.keys(env).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  Object.assign(globalThis,env);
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
  const page=await api[slug]({searchParams:Promise.resolve(query)});
  const commits=[];
  const record=()=>commits.push({query:find('#billlie-query')?.value,profile:!!profile()});
  const show=value=>act(async()=>root.render(h(api.Host,{value},
    slug==='billlie'?h(Profiler,{id:slug,onRender:record},page):page)));
  const find=selector=>document.querySelector(selector);
  const profile=()=>find('[data-member-id="'+member+'"]');
  const respond=data=>act(async()=>calls.at(-1).resolve(data instanceof Response?data:Response.json(data)));
  const retry=async()=>{
    const button=find('[role="alert"] button');
    assert.ok(button,'the public route must retain a retry action');
    await act(async()=>button.click());
  };
  await show({});
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,'/api/catalog?artist='+slug+'&shape=display-v1');
  assert.equal(calls[0].options.headers.Prefer,'omit-stage-candidates');
  assert.equal(calls[0].options.cache,'no-store');
  return {window,catalog,calls,show,find,profile,respond,retry,commits};
}

test('display catalogs allow empty relationships, former groups and zero scores without accepting broken IDs',()=>{
  const empty={groups:[],members:[],works:[],ratings:[]};
  assert.ok(api.isDisplayCatalog(empty));
  const catalog=sample('ive');
  const member={...catalog.members[0],groupIds:[],formerGroupIds:catalog.members[0].groupIds};
  const personal={memberId:member.id,workId:catalog.works[0].id,videoId:'DEMOvideo01',score:0,stylingScore:null};
  assert.ok(api.isDisplayCatalog({...catalog,members:[member],personalMvRatings:{entries:[personal]}}));
  for(const bad of [
    null,[],{groups:[null]},{members:[{...member,formerGroupIds:'wrong'}]},
    {works:[{...catalog.works[0],id:''}]},{ratings:[{memberIds:[{}],workIds:[]}]},
    {personalMvRatings:{entries:[null]}},{personalMvRatings:{entries:[{...personal,workId:[]}]}}
  ])assert.equal(api.isDisplayCatalog(bad===null||Array.isArray(bad)?bad:{...catalog,...bad}),false);
});

for(const slug of artists){
  test(slug+' member page retries missing ratings, malformed rows and connection failure without losing the route',async t=>{
    const {window,catalog,calls,find,profile,respond,retry}=await mount(t,slug);
    const profileBefore=profile();
    const initial=location.href;
    const failures=[
      {...catalog,ratings:undefined},
      {...catalog,groups:undefined},
      {...catalog,ratings:[null]},
      {...catalog,ratings:[{...catalog.ratings[0],workIds:null}]},
      {...catalog,members:[{...catalog.members[0],groupIds:null}]},
      {...catalog,works:[{...catalog.works[0],groupIds:null}]},
      new Response(null,{status:503}),
    ];
    for(const [index,bad] of failures.entries()){
      await respond(bad);
      const alert=find('[role="alert"]');
      assert.ok(alert);
      if(index===failures.length-1)assert.match(alert.textContent,/没有连上(你的)?资料库|资料库暂未连接/);
      else assert.match(alert.textContent,/加载完整/);
      if(profileBefore)assert.ok(profileBefore.isConnected);
      await retry();
      assert.equal(calls.length,index+2);
      assert.ok(!find('[role="alert"]'));
    }
    await respond(catalog);
    assert.ok(!find('[role="alert"]'));
    assert.ok(profile());
    assert.equal(location.href,initial);
    const index=find('a[href="/?view=groups"]');
    assert.ok(index);
    for(const ctrlKey of [false,true]){
      const click=Object.assign(new window.Event('click',{bubbles:true,cancelable:true}),{button:0,ctrlKey});
      await act(async()=>index.dispatchEvent(click));
      assert.ok(!click.defaultPrevented,'the browser must handle group index links');
    }
    assert.equal(calls.length,failures.length+1);
  });
}

test('Billlie never renders a previous profile when a new local read starts',async t=>{
  const {catalog,show,respond,calls,commits,profile}=await mount(t,'billlie');
  await respond(catalog);
  assert.ok(profile());
  await show({catalog:null,loading:true});
  commits.length=0;
  await show({});
  assert.equal(calls.length,2);
  assert.ok(commits.length>0&&commits.every(row=>!row.profile));
  await respond(catalog);
  assert.ok(profile());
});

test('Billlie closes the current profile portrait when history leaves the member page',async t=>{
  const {window,catalog,respond,find}=await mount(t,'billlie');
  await respond(catalog);
  const rects=Object.getOwnPropertyDescriptor(window.HTMLElement.prototype,'getClientRects');
  window.HTMLElement.prototype.getClientRects=()=>[{}];
  t.after(()=>{
    if(rects)Object.defineProperty(window.HTMLElement.prototype,'getClientRects',rects);
    else delete window.HTMLElement.prototype.getClientRects;
  });
  document.body.style.getPropertyPriority=()=>'';
  const original=find('.bf-person a.bf-square');
  assert.ok(original);
  await act(async()=>original.dispatchEvent(new window.Event('stage-original-photo-open',{cancelable:true})));
  assert.equal(find('[role="dialog"] img').getAttribute('src'),original.getAttribute('href'));
  await act(async()=>{
    location.search='?section=works';
    window.dispatchEvent(new window.Event('popstate'));
  });
  assert.ok(!find('[role="dialog"]'));
});

test('Billlie history restores the search at the first commit and retains unsent text across filters',async t=>{
  const {window,catalog,respond,commits,find}=await mount(t,'billlie');
  await respond(catalog);
  const visit=async query=>act(async()=>{
    location.search=query;
    window.dispatchEvent(new window.Event('popstate'));
  });
  await visit('?section=works&q=EUNOIA');
  const input=find('#billlie-query');
  assert.equal(input.value,'EUNOIA');
  await act(async()=>{
    const {set}=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value');
    set.call(input,'Ginga');
    input.dispatchEvent(new window.Event('input',{bubbles:true}));
  });
  await visit('?section=works&q=EUNOIA&format=mv');
  assert.equal(find('#billlie-query').value,'Ginga');
  for(const term of ['RING','']){
    commits.length=0;
    await visit('?section=works&q='+term);
    assert.equal(commits[0].query,term);
    assert.equal(find('#billlie-query').value,term);
  }
});

test('IVE rejects invalid JSON, unusable names, scores and stage lists, then accepts a real zero',async t=>{
  const {catalog,calls,find,profile,respond,retry}=await mount(t,'ive');
  const work=catalog.works[0];
  const invalid=[
    new Response(JSON.stringify(catalog),{headers:{'Content-Type':'text/html'}}),
    new Response('{',{headers:{'Content-Type':'application/json'}}),
    {...catalog,works:[{...work,score:'0'}]},
    {...catalog,works:[{...work,stageSupplement:{alternatives:null}}]},
    {...catalog,members:[{...catalog.members[0],stageName:[]}]},
  ];
  for(const data of invalid){
    await respond(data);
    assert.match(find('[role="alert"]').textContent,/资料未加载完整/);
    await retry();
  }
  await respond(catalog);
  assert.ok(profile());
  assert.match(find('.sr-member-works .sr-work-copy').textContent,/表现 0\.0 · 造型 未评分/);
  assert.equal(calls.length,invalid.length+1);
});

test('IVE cancels a pending load on refresh and allows recovery after a network failure',async t=>{
  const {catalog,calls,find,profile,respond,retry}=await mount(t,'ive');
  await act(async()=>find('.sr-state[role="status"] button').click());
  assert.equal(calls.length,2);
  assert.ok(calls[0].options.signal.aborted);
  await act(async()=>calls[1].reject(new TypeError('offline transport')));
  assert.match(find('[role="alert"]').textContent,/资料库暂未连接/);
  await retry();
  await respond(catalog);
  const current=profile();
  assert.ok(current);
  await act(async()=>calls[0].resolve(Response.json({ratings:[]})));
  assert.ok(current.isConnected);
  assert.ok(!find('[role="alert"]'));
  assert.equal(calls.length,3);
});

for(const slug of ['cherrybullet','rocketpunch','idle','ive']){
  test(slug+' lets the host own loading and retry and ignores late local results',async t=>{
    const {catalog,calls,show,profile,find,respond,retry}=await mount(t,slug);
    let retries=0;
    await show({catalog:null,error:'合成读取失败',onRetry:()=>{retries++;}});
    assert.equal(calls[0].options.signal.aborted,true);
    await respond(catalog);
    assert.match(find('[role="alert"]').textContent,/合成读取失败/);
    await retry();
    assert.equal(retries,1);
    assert.equal(calls.length,1);
    await show({catalog});
    assert.ok(profile());
    await show({});
    assert.equal(calls.length,2);
    await respond(catalog);
    assert.ok(profile());
    assert.ok(!find('[role="alert"]'));
  });
}
