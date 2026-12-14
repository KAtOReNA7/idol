const assert=require('node:assert/strict');
const {test}=require('node:test');
const {compileFunction}=require('node:vm');
const {buildSync}=require('esbuild');
const {parseHTML}=require('linkedom');
const {act,createElement:h}=require('react');
const {renderToString}=require('react-dom/server');
const fixture=require('./fixtures/candidate37.synthetic.json');

const code=buildSync({
  stdin:{resolveDir:process.cwd(),contents:[
    "export {default} from './app/page';",
    "export {PublicAccessProvider} from './components/public-access';",
  ].join('\n')},bundle:true,platform:'node',format:'cjs',jsx:'automatic',write:false,
  external:['react','react/*','react-dom','react-dom/*'],loader:{'.css':'empty'},logLevel:'silent',
}).outputFiles[0].text;
const route={exports:{}};
compileFunction(code,['module','exports','require'])(route,route.exports,require);
const App=route.exports.default;
const catalog={
  ...fixture,groups:[fixture.groups[0]],members:[],ratings:[],
  works:Array.from({length:51},(_,i)=>({
    ...fixture.works[0],stage:null,groupIds:[fixture.groups[0].id],id:'recSynthetic'+(i+1),
    song:(i<5?'Special':'Ordinary')+' Song '+(i+1),name:'Record '+(i+1),ratingIds:[],
  })),
};

async function mount(t,url='/?view=works',owner=false,beforeHydration){
  const {window}=parseHTML('<html><head></head><body><div id="root"></div></body></html>');
  const {document}=window;
  const calls=[],entries=[];
  let position=0;
  const history={
    get state(){return entries[position]?.state??null;},
    replaceState(state,title,href){
      if(href)location.href=new URL(href,location).href;
      entries[position]={href:location.href,state:structuredClone(state)};
    },
    pushState(state,title,href){entries.length=++position;this.replaceState(state,title,href);},
    go(step){
      position+=step;
      assert.ok(entries[position]);
      location.href=entries[position].href;
      window.dispatchEvent(new window.Event('popstate'));
    },
  };
  const env={
    window,document,history,location:new URL(url,'https://site.invalid/'),
    Element:window.Element,HTMLElement:window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true,
    addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window),
    matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}}),
    ResizeObserver:class{observe(){} disconnect(){}},scrollY:0,innerHeight:800,scrollTo(){},
    requestAnimationFrame:fn=>setTimeout(fn,1),cancelAnimationFrame:clearTimeout,
    fetch:(url,options)=>{
      if(url==='/api/status')return Promise.resolve(Response.json({source:'native'}));
      const {promise,resolve}=Promise.withResolvers();
      calls.push({url,options,resolve});
      return promise;
    },
  };
  const saved=Object.fromEntries(Object.keys(env).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  Object.assign(globalThis,env);
  let root;
  t.after(async()=>{
    try{if(root)await act(async()=>root.unmount());}
    finally{
      for(const [key,prior] of Object.entries(saved)){
        if(prior)Object.defineProperty(globalThis,key,prior);
        else delete globalThis[key];
      }
    }
  });
  document.oninput=null;
  const container=document.getElementById('root');
  const page=canEdit=>h(route.exports.PublicAccessProvider,{canEdit},h(App));
  // LinkeDOM preserves mixed-case names, unlike HTML's case-insensitive attributes.
  container.innerHTML=renderToString(page(owner)).replaceAll('maxLength=','maxlength=');
  for(const input of container.querySelectorAll('input')){
    for(const method of ['getAttribute','hasAttribute']){
      const read=input[method].bind(input);
      input[method]=key=>read(key.toLowerCase());
    }
  }
  if(beforeHydration){
    const script=container.querySelector('script[data-music-entry]');
    if(script){
      document.currentScript=script;
      compileFunction(script.textContent,['window','document','location'])(window,document,location);
      document.currentScript=null;
    }
    beforeHydration(container,window);
  }
  await act(async()=>{root=require('react-dom/client').hydrateRoot(container,page(owner));});
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,'/api/catalog?shape=display-v1');
  const reply=data=>act(async()=>calls.at(-1).resolve(data instanceof Response?data:Response.json(data)));
  const find=selector=>container.querySelector(selector);
  const click=selector=>act(async()=>find(selector).click());
  const submit=selector=>act(async()=>find(selector).dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
  const type=(selector,value)=>act(async()=>{
    const input=find(selector);
    const area=input.localName==='textarea';
    if(!area&&!input.type)input.type='text';
    const element=area?window.HTMLTextAreaElement:window.HTMLInputElement;
    Object.getOwnPropertyDescriptor(element.prototype,'value').set.call(input,value);
    input.dispatchEvent(new window.Event('input',{bubbles:true}));
  });
  const changeRole=canEdit=>act(async()=>root.render(page(canEdit)));
  return {window,container,calls,reply,find,click,type,submit,changeRole};
}

for(const source of [
  '/?view=works&work=recSynthetic1&video=stage&returnTo='+encodeURIComponent('/artists/ive?section=works'),
  '/?view=members&member=recSynthetic','/?view=groups','/',
])test('initial catalog failure keeps the login destination '+source,async t=>{
  const {container,calls,reply}=await mount(t,source);
  await reply(Response.json({error:'synthetic failure'},{status:503}));
  const links=[...container.querySelectorAll('a[href*="signin-with-chatgpt"]')];
  assert.equal(links.length,2);
  for(const link of links){
    const url=new URL(link.getAttribute('href'),location);
    assert.equal(url.origin,location.origin);
    assert.equal(url.pathname,'/signin-with-chatgpt');
    assert.equal(link.target,'_top');
    assert.equal(url.searchParams.get('return_to'),source);
  }
  assert.equal(calls.length,1);
});

for(const [path,origin,label]of [
  ['work=recNativeMvb6bSGu1YdRM','/artists/atheart?section=works&q=3%214%21&format=mv','AtHeart'],
  ['work=recNativeMvDYigxyW8Oiw','/artists/witchx?section=works&q=BLALA&format=mv','W!TCHX'],
  ['member=recMissingMember','/artists/ive?section=members','IVE'],
  ['work=recMissingWork','/artists/itzy/releases/kill-my-doubt','《KILL MY DOUBT》'],
])test('missing detail retains its validated artist and filters · '+label,async t=>{
  const view=path.startsWith('work=')?'works':'members';
  const {window,reply,find,click}=await mount(t,'/?view='+view+'&'+path+'&returnTo='+encodeURIComponent(origin));
  const assigned=[];
  window.location.assign=href=>assigned.push(href);
  await reply(catalog);
  assert.equal(find('main .empty button').textContent,'返回 '+label);
  assert.equal(find('main .empty input,main .empty textarea,main iframe'),null);
  await click('main .empty button');
  assert.deepEqual(assigned,[origin]);
});

for(const [query,nav,label]of [
  ['work=recMissingWork','works','作品库'],
  ['member=recMissingMember','members','成员档案'],
  ['group=recMissingGroup','groups','团体索引'],
  ['work=recMissingWork&returnTo='+encodeURIComponent('https://example.invalid/'),'works','作品库'],
])test('missing detail with no usable return link offers the correct catalog · '+query,async t=>{
  const {window,reply,find,click}=await mount(t,'/?'+query);
  window.location.assign=()=>assert.fail('unexpected document navigation');
  await reply(catalog);
  assert.equal(find('main .empty button').textContent,'返回'+label);
  await click('main .empty button');
  assert.equal(location.pathname+location.search,'/?view='+nav);
});

test('copied login links follow fragment changes even when no click handler runs',async t=>{
  const {window,container,reply}=await mount(t,'/?view=groups');
  await reply(Response.json({error:'synthetic failure'},{status:503}));
  const links=[...container.querySelectorAll('a[href*="signin-with-chatgpt"]')];
  assert.equal(links.length,2);
  for(const hash of ['#member-list','']){
    await act(async()=>{
      location.hash=hash;
      window.dispatchEvent(new window.Event('hashchange'));
    });
    for(const link of links){
      const target=new URL(link.getAttribute('href'),location);
      assert.equal(target.searchParams.get('return_to'),'/?view=groups'+hash);
    }
  }
});

const jump='.lb-results-jump input',search='[data-library-focus="search"]';
const notebook=(key='a')=>({
  ...catalog,mode:'live',personalMvRatings:{scope:key.repeat(64),entries:[],writable:true},
  works:catalog.works.map(w=>({...w,note:'同一关键词 '+key})),
  members:[{...fixture.members[0],groupIds:[catalog.groups[0].id],note:'',photo:null}],
});
const update='.source-status button';

test('an early search survives restoring a work URL in canonical order and leaves exactly one Back step',async t=>{
  const source='/?work=recSynthetic1&view=works&returnTo=%2Fartists%2Five';
  const {reply,find,calls,window:pageWindow}=await mount(t,source,false,(container,window)=>{
    const form=container.querySelector('form.music-search');
    form.querySelector('input').value='Special';
    const submit=new window.Event('submit',{bubbles:true,cancelable:true});
    form.dispatchEvent(submit);
    assert.ok(submit.defaultPrevented);
  });
  assert.equal(location.search,'?view=works');
  assert.equal(history.state.idolBrowse.position,1);
  assert.equal(calls[0].options.headers.Prefer,'omit-stage-candidates');
  await reply(catalog);
  assert.equal(find(search).value,'Special');
  assert.match(find('.lb-results-summary').textContent,/共 5 项/);
  await act(async()=>history.go(-1));
  assert.equal(location.search,'?view=works&work=recSynthetic1&returnTo=%2Fartists%2Five');
  assert.equal(history.state.idolBrowse.position,0);
  await act(async()=>{
    for(const sheet of pageWindow.document.head.querySelectorAll('link[rel="stylesheet"]')){
      sheet.dispatchEvent(new pageWindow.Event('load'));
    }
  });
  assert.equal(find('[data-browse-content]').hasAttribute('hidden'),false);
});
for(const guard of ['dirty','navigation-blocked']){
  test('early navigation respects the existing '+guard+' guard and never retries after dismissal',async t=>{
    const notices=[];
    let marker;
    const {reply,click}=await mount(t,'/?view=records',true,(container,window)=>{
      const key=guard==='dirty'?'confirm':'alert';
      const previous=Object.getOwnPropertyDescriptor(globalThis,key);
      t.after(()=>{if(previous)Object.defineProperty(globalThis,key,previous);else delete globalThis[key];});
      window[key]=message=>{notices.push(message);return false;};
      marker=window.document.createElement('div');
      marker.setAttribute('data-'+guard,'true');
      window.document.body.appendChild(marker);
      container.querySelector('.music-bottom-nav [data-music-nav="works"]').click();
    });
    assert.equal(notices.length,1);
    assert.match(notices[0],guard==='dirty'?/未保存/:/核对保存结果/);
    assert.equal(location.search,'?view=records');
    marker.remove();
    await reply(notebook());
    assert.equal(history.state.idolBrowse.position,0);
    await click('.music-bottom-nav [data-music-nav="works"]');
    assert.equal(location.search,'?view=works');
    assert.equal(history.state.idolBrowse.position,1);
    assert.equal(notices.length,1);
  });
}

test('a work removed on refresh returns to the previous search instead of opening a new list',async t=>{
  const {window,reply,find,type,click}=await mount(t);
  await reply(catalog);
  await type(search,'Special');
  await click('[data-browse-anchor="work-recSynthetic1"]');
  assert.equal(location.search.includes('work=recSynthetic1'),true);
  await act(async()=>{
    for(const sheet of window.document.head.querySelectorAll('link[rel="stylesheet"]')){
      sheet.dispatchEvent(new window.Event('load'));
    }
  });
  assert.equal(find('[data-browse-content]').hasAttribute('hidden'),false);
  await click(update);
  await reply({...catalog,works:catalog.works.slice(1)});
  assert.equal(find('main .empty button').textContent,'返回上一页');
  await click('main .empty button');
  assert.equal(location.search,'?view=works');
  assert.equal(find(search).value,'Special');
  assert.equal(find('[data-browse-anchor="work-recSynthetic1"]'),null);
  assert.ok(find('[data-browse-anchor="work-recSynthetic2"]'));
});

test('manual refresh can recover a missing record in place',async t=>{
  const {reply,find,click,calls}=await mount(t,'/?view=members&member='+fixture.members[0].id);
  await reply(catalog);
  assert.equal(find('main .empty button').textContent,'返回成员档案');
  await click(update);
  await reply({...catalog,members:notebook().members});
  assert.equal(find('main .empty button'),null);
  assert.equal(location.search,'?view=members&member='+fixture.members[0].id);
  assert.ok(calls.every(request=>request.url.startsWith('/api/catalog?')));
});

for(const [table,path] of [
  ['groups','/?view=groups&group='+catalog.groups[0].id],
  ['members','/?view=members&member='+fixture.members[0].id],
]){
  for(const phase of ['dirty','saving','unconfirmed']){
    test(table+' drops '+phase+' notes only when switching notebooks',async t=>{
      const {calls,reply,find,click,type}=await mount(t,path,true);
      const recordId=notebook()[table][0].id;
      const open=async note=>{
        assert.ok(find('.editor-open'));
        await click('.editor-open');
        assert.equal(calls.at(-1).url,'/api/records?table='+table+'&id='+recordId);
        await reply({table,recordId,values:{note},watchedOptions:[],revision:'a'.repeat(64)});
        // LinkeDOM does not reflect a textarea's defaultValue into value on mount.
        assert.equal(find('.editor textarea').defaultValue,note);
      };
      await reply(notebook());
      await open('甲的已保存笔记');
      const input=find('.editor textarea');
      await type('.editor textarea','只属于甲的草稿');
      assert.ok(find('.editor[data-dirty="true"]'));
      const save=phase!=='dirty';
      if(save)await click('.editor-actions button');
      const request=calls.at(-1);
      if(save){
        assert.equal(request.url,'/api/save');
        t.after(()=>request.resolve(Response.json({error:'SAVE_UNRESOLVED'},{status:503})));
        assert.deepEqual(JSON.parse(request.options.body).values,{note:'只属于甲的草稿'});
        if(phase==='unconfirmed')await reply(Response.json({error:'SAVE_UNRESOLVED'},{status:503}));
        assert.ok(find('.editor[data-navigation-blocked="true"]'));
      }
      await click(update);
      await reply(notebook());
      assert.ok(input===find('.editor textarea'));
      assert.equal(input.value,'只属于甲的草稿');
      await click(update);
      await reply(notebook('b'));
      assert.ok(!find('.editor textarea,[data-navigation-blocked="true"],[data-dirty="true"]'));
      await open('乙的已保存笔记');
      if(phase==='saving'){
        const count=calls.length;
        await act(async()=>request.resolve(Response.json({...JSON.parse(request.options.body),
          revision:'b'.repeat(64),saved:true,verified:true})));
        assert.equal(calls.length,count,'an old response must not refresh the next notebook');
      }
      assert.equal(find('.editor textarea').defaultValue,'乙的已保存笔记');
      assert.equal(calls.filter(call=>call.url==='/api/save').length,Number(save));
    });
  }
}

for(const next of ['notebook','visitor','snapshot','read-only']){
  test('record search survives a refresh and clears before switching to '+next,async t=>{
    const {container,changeRole,reply,find,click,type}=await mount(t,'/?view=records',true);
    const field='main '+search,results=()=>container.querySelectorAll('article.section').length;
    await reply(notebook());
    await type(field,'同一关键词');
    assert.equal(results(),24);
    await click('.more button');
    await click(update);
    await reply(notebook());
    assert.equal(results(),48);
    assert.equal(find(field).value,'同一关键词');
    if(next==='visitor'){
      await changeRole(false);
      await reply({...notebook(),personalMvRatings:undefined});
      assert.ok(find('input[aria-label="搜索公开记录"]'));
    }else{
      const data=notebook(next==='notebook'?'b':'a');
      if(next==='snapshot')data.mode='snapshot';
      if(next==='read-only')data.personalMvRatings.writable=false;
      await click(update);
      await reply(data);
    }
    assert.equal(find(field).value,'');
    assert.equal(results(),0);
    if(next==='visitor')await changeRole(true);
    else await click(update);
    await reply(notebook());
    assert.equal(find(field).value,'');
    await type(field,'同一关键词');
    assert.equal(results(),24);
    assert.ok(!JSON.stringify(history.state).includes('同一关键词'));
  });
}

test('clearing a search releases an obsolete jump error and permits the new second page',async t=>{
  const {reply,find,click,type,submit}=await mount(t);
  await reply(catalog);
  await type(search,'Special');
  await type(jump,'2');
  await submit('.lb-results-jump');
  assert.match(find('.lb-results-error').textContent,/1 至 1/);
  assert.equal(find(jump).getAttribute('aria-invalid'),'true');
  await click('.lb-active-conditions button');
  assert.equal(find(search).value,'');
  assert.match(find('.lb-results-summary').textContent,/1 \/ 3 页/);
  assert.ok(!find('.lb-results-error'));
  assert.equal(find(jump).getAttribute('aria-invalid'),'false');
  assert.ok(!find(jump).hasAttribute('aria-describedby'));
  await type(jump,'2');
  await submit('.lb-results-jump');
  assert.match(find('.lb-results-summary').textContent,/2 \/ 3 页/);
  assert.equal(history.state.idolBrowse.lists.works.page,2);
});

test('zero stays invalid, an empty result cannot submit, and returning to the list drops the old range',async t=>{
  const {reply,find,click,type,submit}=await mount(t);
  await reply(catalog);
  await type(jump,'0');
  await submit('.lb-results-jump');
  assert.match(find('.lb-results-error').textContent,/1 至 3/);
  await type(search,'not a match');
  assert.equal(find('.lb-results-summary').textContent,'共 0 项作品');
  assert.ok(find(jump).disabled);
  assert.ok(!find('.lb-results-error'));
  await submit('.lb-results-jump');
  assert.ok(!find('.lb-results-error'));
  await click('.lb-active-conditions button');
  assert.equal(find(jump).value,'1');
  assert.ok(!find(jump).disabled);
  assert.ok(!find('.lb-results-error'));
});

test('history restores the current query and page without stale jump input from a different search',async t=>{
  const {reply,find,type,submit}=await mount(t);
  await reply(catalog);
  const nav='.music-sidebar .music-search';
  await type(nav+' input','Special');
  await submit(nav);
  assert.equal(find(search).value,'Special');
  await type(jump,'2');
  await submit('.lb-results-jump');
  assert.ok(find('.lb-results-error'));
  await act(async()=>history.go(-1));
  assert.equal(find(search).value,'');
  assert.equal(find(jump).value,'1');
  assert.ok(!find('.lb-results-error'));
  await act(async()=>history.go(1));
  assert.equal(find(search).value,'Special');
  assert.ok(!find('.lb-results-error'));
  assert.match(find('.lb-results-summary').textContent,/1 \/ 1 页/);
});
