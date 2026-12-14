'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const path=require('node:path');const fs=require('node:fs');const os=require('node:os');
const React=require('react');const {renderToStaticMarkup}=require('react-dom/server');const {build}=require('./fixtures/image-reliability/build.cjs');
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'reliable-image-react-'));let component;
test.before(async()=>{const output=path.join(directory,'core.cjs');await build({entry:'core-entry.tsx',outfile:output});component=require(output);});
test.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
function render(props){return renderToStaticMarkup(React.createElement(component.ReliableImage,{src:'/image-fixture/success.png',alt:'合成完整图',...props}));}
test('actual React emits exact SSR image source, alt, dimensions and native loading hints',()=>{
 const url='https://image-fixture.example/full.png?Signature=A%2BB&expires=2000';
 const html=render({src:url,identityKey:'fixture:A',width:400,height:600,style:{objectFit:'contain'},referrerPolicy:'no-referrer'});
 assert.match(html,/src="https:\/\/image-fixture\.example\/full\.png\?Signature=A%2BB&amp;expires=2000"/);
 assert.match(html,/alt="合成完整图"/);assert.match(html,/loading="lazy"/);assert.match(html,/fetchPriority="auto"/);assert.match(html,/decoding="async"/);assert.match(html,/width="400"/);assert.match(html,/height="600"/);assert.match(html,/object-fit:contain/);assert.match(html,/referrerPolicy="no-referrer"/);
 assert.doesNotMatch(html,/<button|blob:|src=""/);
});
test('critical image alone uses eager/high while host-provided explicit native hints remain meaningful',()=>{
 const hero=render({priority:true,loading:'lazy',fetchPriority:'low'});assert.match(hero,/loading="eager"/);assert.match(hero,/fetchPriority="high"/);
 const other=render({loading:'eager',fetchPriority:'low',decoding:'sync'});assert.match(other,/loading="eager"/);assert.match(other,/fetchPriority="low"/);assert.match(other,/decoding="sync"/);
});
test('missing input renders the host placeholder without an empty image request or retry announcement',()=>{
 for(const src of [null,undefined,'',' ']){
  const html=render({src,missing:React.createElement('div',{className:'host-empty'},'合成缺图'),fallback:React.createElement('div',null,'备用')});
  assert.match(html,/data-image-status="missing"/);assert.match(html,/host-empty/);assert.match(html,/合成缺图/);
  assert.match(html,/role="img"/);assert.match(html,/aria-label="合成完整图 · 暂无对应图片"/);
  assert.doesNotMatch(html,/<img|<button|role="(?:alert|status)"/);
 }
});
test('a native parent button or link retains its single interaction and original child image structure in SSR',()=>{
 for(const tag of ['button','a']){
  const html=renderToStaticMarkup(React.createElement(tag,tag==='a'?{href:'/fixture-target'}:{type:'button'},React.createElement(component.ReliableImage,{src:'/image-fixture/success.png',alt:'父级目标图',retryMode:'inline'})));
  assert.equal((html.match(new RegExp('<'+tag+'\\b','g'))||[]).length,1);assert.match(html,/<img/);
  assert.equal((html.match(/<button\b/g)||[]).length,tag==='button'?1:0,'no retry control is inserted into the parent interaction');
 }
});
test('real retry control event ports stop parent activation and preserve modal Tab/Escape propagation',()=>{
 let retries=0;const state={status:'error',attempt:0,generation:'fixture:0',src:'/image-fixture/error.png',canRetry:true,retry(){retries++;return true;}};
 const button=component.ImageRetryControl({state,label:'重试合成图'});assert.equal(button.type,'button');
 const click={prevented:false,stopped:false,preventDefault(){this.prevented=true;},stopPropagation(){this.stopped=true;}};
 button.props.onClick(click);assert.equal(retries,1);assert.equal(click.prevented,true);assert.equal(click.stopped,true);
 for(const key of ['Enter',' ']){const event={key,stopped:false,stopPropagation(){this.stopped=true;}};button.props.onKeyDown(event);assert.equal(event.stopped,true,key);}
 for(const key of ['Tab','Escape','ArrowRight']){const event={key,stopped:false,stopPropagation(){this.stopped=true;}};button.props.onKeyDown(event);assert.equal(event.stopped,false,key);}
 assert.equal(component.ImageRetryControl({state:{...state,status:'loaded'}}),null);
 assert.equal(component.ImageRetryControl({state:null}),null);
 // These are the production handler functions with finite event ports, not browser bubbling.
});
test('disabled retry state and default provider do not advertise background or bulk requests',()=>{
 const state={status:'error',attempt:1,generation:'fixture:1',src:'/image-fixture/error.png',canRetry:false,retry(){throw new Error('must not call during SSR');}};
 const html=renderToStaticMarkup(React.createElement(component.ImageRetryControl,{state}));assert.match(html,/disabled=""/);
 const empty=renderToStaticMarkup(React.createElement(component.ImageRecoveryProvider,null,React.createElement(component.ImageRecoveryControls)));
 assert.equal(empty,'');
});

async function mountImage(t) {
 const {window}=require('linkedom').parseHTML('<html><body><main></main></body></html>');
 const original={window:globalThis.window,document:globalThis.document,IS_REACT_ACT_ENVIRONMENT:globalThis.IS_REACT_ACT_ENVIRONMENT};
 Object.assign(globalThis,{window,document:window.document,IS_REACT_ACT_ENVIRONMENT:true});
 const main=window.document.querySelector('main');
 const root=require('react-dom/client').createRoot(main);
 t.after(async()=>{
  await React.act(async()=>root.unmount());
  Object.assign(globalThis,original);
 });
 function render(props,after=null,insideCard=false) {
  const image=React.createElement(component.ReliableImage,{src:'/image-fixture/synthetic.png',alt:'测试图',retryMode:'inline',...props});
  const content=insideCard?React.createElement('button',{type:'button'},image):image;
  root.render(React.createElement(React.StrictMode,null,React.createElement(React.Suspense,{fallback:'正在更新'},content,after)));
 }
 function dispatch(type) {
  const image=main.querySelector('img');
  image.getBoundingClientRect=()=>({width:320,height:480});
  image.dispatchEvent(new window.Event(type));
 }
 return {render,dispatch,main};
}

test('Strict Mode settles cached images once, measures failures only and leaves a parent card as the sole button',async t=>{
 const {render,main}=await mountImage(t);
 let measures=0;
 const settled=[];
 for(const width of [600,0]){
  React.act(()=>render({attemptKey:width,onStateChange:state=>{
   if(state.status!=='loading')settled.push(state.status);
  }},null,true));
  const image=main.querySelector('button > img');
  Object.defineProperties(image,{complete:{value:true},naturalWidth:{value:width}});
  image.getBoundingClientRect=()=>{measures++;return {width:320,height:480};};
  await React.act(async()=>{await Promise.resolve();});
  assert.equal(main.querySelectorAll('button').length,1);
  assert.equal(measures,width===0?1:0);
  if(width===0)assert.ok(main.querySelector('button > [data-image-status="error"]'));
  else assert.equal(main.querySelector('img'),image);
 }
 assert.deepEqual(settled,['loaded','error']);
});

test('a suspended update cannot replace the visible image callbacks or disable its retry',async t=>{
 const {render,dispatch,main}=await mountImage(t);
 const received=[];
 const states=[];
 const active={onError:()=>received.push('visible'),onStateChange:state=>states.push(state)};
 await React.act(async()=>render(active));
 const visible=main.querySelector('img');
 const pending=new Promise(()=>{});
 let suspended=false;
 function Pending(){suspended=true;throw pending;}
 await React.act(async()=>React.startTransition(()=>render({
  retryMode:'none',onError:()=>received.push('pending'),onStateChange:()=>received.push('uncommitted state'),
 },React.createElement(Pending))));
 assert.equal(suspended,true);
 assert.equal(main.querySelector('img'),visible);
 await React.act(async()=>dispatch('error'));
 assert.deepEqual(received,['visible']);
 const failed=states.at(-1);
 assert.equal(failed.status,'error');
 assert.equal(failed.canRetry,true);
 await React.act(async()=>{assert.equal(failed.retry(),true);});
 assert.ok(main.querySelector('img'));
 assert.equal(failed.retry(),false);
});

test('the same image respects cooldown, committed retry policy, late failure and explicit new attempts',async t=>{
 const {render,dispatch,main}=await mountImage(t);
 t.mock.timers.enable({apis:['Date','setTimeout'],now:1000});
 const states=[];
 const src='/api/media?table=ratings&record=recFixture&index=0';
 const props={src,attemptKey:'original',onStateChange:state=>states.push(state)};
 await React.act(async()=>render(props));
 assert.equal(main.querySelector('img').hasAttribute('attemptkey'),false);
 await React.act(async()=>dispatch('error'));
 const first=states.at(-1);
 assert.equal(main.querySelector('[data-image-status="error"]').style.aspectRatio,String(320/480));
 assert.equal(main.querySelector('button').disabled,false);
 await React.act(async()=>render({...props,retryMode:'none'}));
 assert.equal(main.querySelector('button'),null);
 assert.equal(first.retry(),false);
 await React.act(async()=>render(props));
 await React.act(async()=>main.querySelector('button').click());
 assert.equal(main.querySelector('img').getAttribute('src'),src+'&retry=1');
 await React.act(async()=>dispatch('error'));
 const second=states.at(-1);
 assert.equal(second.canRetry,false);
 assert.equal(main.querySelector('button').disabled,true);
 await React.act(async()=>t.mock.timers.tick(799));
 assert.equal(second.retry(),false);
 assert.equal(main.querySelector('button').disabled,true);
 await React.act(async()=>t.mock.timers.tick(1));
 assert.equal(main.querySelector('button').disabled,false);
 await React.act(async()=>main.querySelector('button').click());
 assert.equal(main.querySelector('img').getAttribute('src'),src+'&retry=2');
 await React.act(async()=>t.mock.timers.tick(850));
 await React.act(async()=>dispatch('error'));
 assert.equal(main.querySelector('button').disabled,false);
 const last=states.at(-1);
 await React.act(async()=>render({...props,attemptKey:'reset'}));
 assert.equal(last.retry(),false);
 assert.equal(main.querySelector('img').getAttribute('src'),src);
 await React.act(async()=>dispatch('load'));
 assert.equal(states.at(-1).status,'loaded');
 assert.equal(states.at(-1).attempt,0);
});

test('original photo links retain their file URL and enhance an unmodified activation with focus and a dialog',()=>{
 const calls=[];
 const link=component.OriginalPhotoLink({href:'/artist/example/original.jpg',children:'查看原图',onOpen(src){assert.equal(src,'/artist/example/original.jpg');calls.push('open');}});
 assert.match(renderToStaticMarkup(link),/<a[^>]*href="\/artist\/example\/original\.jpg"[^>]*aria-haspopup="dialog"[^>]*>查看原图<\/a>/);
 const target={focus(options){assert.deepEqual(options,{preventScroll:true});calls.push('focus');},click(){calls.push('click');}};
 const event={button:0,currentTarget:target,preventDefault(){calls.push('prevent');}};
 link.props.onClick(event);
 assert.deepEqual(calls,['prevent','focus','open']);
 calls.length=0;
 for(const native of [{defaultPrevented:true},{button:1},{altKey:true},{ctrlKey:true},{metaKey:true},{shiftKey:true}]) {
  link.props.onClick({...event,...native});
 }
 for(const key of [{key:'Enter'},{key:'Tab'},{key:'Escape'},{key:' ',shiftKey:true},{key:' ',defaultPrevented:true}]) {
  link.props.onKeyDown({...event,...key});
 }
 assert.deepEqual(calls,[]);
 link.props.onKeyDown({...event,key:' '});
 link.props.onKeyDown({...event,key:' ',repeat:true});
 assert.deepEqual(calls,['prevent','click','prevent']);
});
test('dot App adapters preserve photo identity, snapshot placeholders and exact YouTube choice without owning save state',()=>{
 const photo={table:'ratings',recordId:'recFixtureRating',fieldId:'fixtureField',index:3};
 const live=renderToStaticMarkup(React.createElement(component.CatalogPhotoImage,{photo,label:'合成个人图',fit:'contain'}));
 assert.match(live,/src="\/api\/media\?table=ratings&amp;record=recFixtureRating&amp;index=3"/);assert.match(live,/object-fit:contain/);
 const missing=renderToStaticMarkup(React.createElement(component.CatalogPhotoImage,{photo,live:false,label:'合成个人图',missing:'快照缺图'}));assert.doesNotMatch(missing,/<img/);assert.match(missing,/快照缺图/);
 const cover=renderToStaticMarkup(React.createElement(component.WorkCoverImage,{work:{id:'recFixtureWork',url:'https://www.youtube.com/watch?v=FixtUrE0001',song:'合成曲',name:'合成名'}}));
 assert.match(cover,/https:\/\/i\.ytimg\.com\/vi\/FixtUrE0001\/hqdefault\.jpg/);
 const concept=renderToStaticMarkup(React.createElement(component.ConceptPhotoImage,{src:'/image-fixture/concept.png',memberId:'recFixtureMember',label:'合成成员概念照'}));assert.match(concept,/loading="eager"/);assert.match(concept,/fetchPriority="high"/);
});
