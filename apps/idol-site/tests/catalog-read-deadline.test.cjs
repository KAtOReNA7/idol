const assert=require('node:assert/strict');
const {harness:mountArtist,tick,jsonHeaders}=require('./helpers/artist-read-deadline-harness.cjs');
const deferred=()=>Promise.withResolvers();
for(const artist of ['itzy','lesserafim','ive','kissoflife','stayc','nmixx','hearts2hearts','kiiikiii','katseye','saymyname','babymonster','illit']){
 const test=(name,fn)=>require('node:test')(artist+': '+name,fn);
const harness=props=>mountArtist(artist,props);
const catalog=()=>({groups:[],members:[],works:[],ratings:[]});
test('default 30-second fetch deadline exits loading with retry message and can recover',async()=>{
 const h=harness();h.render();await tick();assert.equal(h.helper.CATALOG_READ_TIMEOUT_MS,30000);assert.equal([...h.timers.values()][0].ms,30000);
 assert.equal(h.requests[0].options.headers.Prefer,'omit-stage-candidates');
 await h.advance(29999);assert.equal(h.loading(),true);await h.advance(1);assert.equal(h.loading(),false);assert.match(h.error(),/读取用时较长.*重新加载/);assert.equal(h.data(),null);assert.ok(h.requests[0].options.signal.aborted);assert.equal(h.timers.size,0);
 const retry=h.retry();await tick();const d=catalog();h.reply(1,d);await retry;await tick();assert.equal(h.data(),d);assert.equal(h.error(),'');assert.equal(h.loading(),false);assert.equal(h.timers.size,0);
 h.requests[0].reject(Error('late failure'));await tick();assert.equal(h.data(),d);assert.equal(h.error(),'');
 assert.ok(h.requests.every(r=>r.url==='/api/catalog?artist='+artist+'&shape=display-v1'&&r.options.cache==='no-store'&&!r.options.method&&!r.options.body));
});
test('JSON body hanging after successful headers is also bounded',async()=>{
 const h=harness();h.render();await tick();const body=deferred();h.requests[0].resolve({ok:true,headers:jsonHeaders(),json:()=>body.promise});await tick();await h.advance(30000);
 assert.equal(h.loading(),false);assert.match(h.error(),/读取用时较长/);assert.ok(h.requests[0].options.signal.aborted);body.reject(Error('late body rejection'));await tick();assert.match(h.error(),/读取用时较长/);assert.equal(h.timers.size,0);
});
test('rapid retries cancel earlier requests and late success cannot overwrite newest data',async()=>{
 const h=harness();h.render();await tick();const a=h.retry();await tick();const b=h.retry();await tick();
 assert.ok(h.requests[0].options.signal.aborted);assert.ok(h.requests[1].options.signal.aborted);assert.equal(h.requests[2].options.signal.aborted,false);
 await tick();assert.equal(h.loading(),true);assert.equal(h.error(),'');
 const newest=catalog();h.reply(2,newest);await Promise.all([a,b]);h.reply(0,{...catalog(),old:true});h.reply(1,{...catalog(),old:true});await tick();assert.equal(h.data(),newest);assert.equal(h.error(),'');assert.equal(h.timers.size,0);
});
test('unmount aborts silently with no subsequent state writes, even for late completion',async()=>{
 const h=harness();h.render();await tick();h.unmount();await tick();assert.ok(h.requests[0].options.signal.aborted);assert.equal(h.timers.size,0);h.reply(0,catalog());await tick();assert.equal(h.afterUnmount(),0);assert.equal(h.error(),'');assert.equal(h.data(),null);
});
test('short injected deadline and already-aborted caller clean up without starting a read',async()=>{
 const h=harness(),controller=new AbortController();let started=0;
 controller.abort();await assert.rejects(h.helper.catalogReadWithDeadline(async()=>{started++;},controller.signal),e=>e.name==='AbortError');assert.equal(started,0);assert.equal(h.timers.size,0);
 const c=new AbortController(),p=h.helper.catalogReadWithDeadline(()=>new Promise(()=>{}),c.signal,5);const check=assert.rejects(p,/读取用时较长/);await h.advance(5);await check;assert.equal(h.timers.size,0);
});
test('HTTP and malformed catalog failures keep the original validation and never look like empty success',async()=>{
 for(const malformed of [false,{groups:[]},{groups:[],members:[],works:[]}]){const h=harness();h.render();await tick();if(malformed)h.reply(0,malformed);else h.requests[0].resolve({ok:false,headers:jsonHeaders()});await tick();assert.equal(h.data(),null);assert.equal(h.loading(),false);assert.match(h.error(),malformed?/加载完整/:/没有连上/);assert.equal(h.timers.size,0);}
});

test('Strict Mode style effect cleanup and setup protects the replacement request',async()=>{
 const h=harness();h.render();await tick();h.strictReplay();await tick();
 assert.equal(h.requests.length,2);assert.ok(h.requests[0].options.signal.aborted);assert.equal(h.loading(),true);assert.equal(h.error(),'');
 h.requests[0].reject(Error('cancelled old setup'));await tick();assert.equal(h.loading(),true);assert.equal(h.error(),'');
 const d=catalog();h.reply(1,d);await tick();assert.equal(h.data(),d);assert.equal(h.loading(),false);assert.equal(h.timers.size,0);
});
test('helper removes caller abort listener on success, timeout and cancellation',async()=>{
 for(const outcome of ['success','timeout','cancel']){
  const h=harness(),controller=new AbortController(),signal=controller.signal;let added=0,removed=0;
  const add=signal.addEventListener.bind(signal),remove=signal.removeEventListener.bind(signal);
  signal.addEventListener=(...args)=>{added++;return add(...args);};signal.removeEventListener=(...args)=>{removed++;return remove(...args);};
  const p=h.helper.catalogReadWithDeadline(()=>outcome==='success'?Promise.resolve(42):new Promise(()=>{}),signal,5);
  if(outcome==='success')assert.equal(await p,42);else{const check=assert.rejects(p,outcome==='timeout'?/读取用时较长/:{name:'AbortError'});if(outcome==='timeout')await h.advance(5);else controller.abort();await check;}
  assert.equal(added,1);assert.equal(removed,1);assert.equal(h.timers.size,0);
 }
});
test('immediate unmount suppresses the queued initial read entirely',async()=>{
 const h=harness();h.render();h.unmount();await tick();assert.equal(h.requests.length,0);assert.equal(h.timers.size,0);assert.equal(h.afterUnmount(),0);
});
test('immediate Strict Mode replay starts only the surviving queued read',async()=>{
 const h=harness();h.render();h.strictReplay();await tick();assert.equal(h.requests.length,1);assert.equal(h.requests[0].options.signal.aborted,false);
 const d=catalog();h.reply(0,d);await tick();assert.equal(h.data(),d);assert.equal(h.error(),'');assert.equal(h.loading(),false);assert.equal(h.timers.size,0);
});

test('timeout renders explicit retry UI and recovery preserves catalog values',async()=>{
 const walk=n=>Array.isArray(n)?n.flatMap(walk):!n||typeof n!=='object'?[]:[n,...walk(n.props?.children)];
 const text=n=>Array.isArray(n)?n.map(text).join(''):n&&typeof n==='object'?text(n.props?.children):n==null||typeof n==='boolean'?'':String(n);
 const h=harness();h.render();await tick();await h.advance(30000);let tree=h.render();
 const alert=walk(tree).find(n=>n.props?.role==='alert');assert.ok(alert);assert.match(text(alert),/读取用时较长/);assert.doesNotMatch(text(tree),/暂未找到团体资料/);
 const retry=walk(alert).find(n=>n.type==='button'&&text(n)===(artist==='ive'?'重新加载记录':'重新加载'));assert.ok(retry);retry.props.onClick();tree=h.render();assert.ok(walk(tree).some(n=>n.props?.role==='status'));assert.ok(!walk(tree).some(n=>n.props?.role==='alert'));await tick();
 const content=require('../data/artist-timeline-registry.json').find(row=>row.slug===artist);
 assert.ok(content?.groupId,'the recovered group must use its real catalog ID');
 const d={...catalog(),groups:[{id:content.groupId,name:'Recovered Group'}],works:[{id:'recPreserved',name:'Preserved Song',song:'Preserved Song',groupIds:[content.groupId],url:'https://www.youtube.com/watch?v=abcdefghijk',releaseDate:'2026-01-01',score:0,stageScore:null,note:'保留备注',watched:'已观看',version:'原版',videoType:'官方MV',stage:null}]};
 const before=JSON.stringify(d);h.reply(1,d);await tick();tree=h.render();assert.equal(h.data(),d);assert.equal(JSON.stringify(d),before);assert.ok(!walk(tree).some(n=>n.props?.role==='alert'));assert.doesNotMatch(text(tree),/暂未找到团体资料/);
 assert.ok(h.requests.every(r=>r.url.startsWith('/api/catalog?')&&!r.options.method&&!r.options.body));
});

if (artist === 'itzy' || artist === 'lesserafim') {
 test('the named identity stays present through a delayed read, an actual retry and a recovered zero score', async () => {
  const {registry,artistCatalog} = require('./fixtures/current-artist-pages.cjs');
  const group = registry.find(group => group.slug === artist);
  const known = require('../data/shared-artist-member-identities.json')[group.groupId];
  const person = artist === 'itzy' ? known[0] : known.find(m => m.stageName === 'KIM GARAM');
  const initialSearch = '?section=members&member=' + person.id;
  const h = harness({initialSearch,initialMember:person});
  const walk = n => Array.isArray(n) ? n.flatMap(walk) : !n || typeof n !== 'object' ? [] : [n,...walk(n.props?.children)];
  const find = (tree, fn) => walk(tree).find(fn);
  const text = n => Array.isArray(n) ? n.map(text).join('') : n && typeof n === 'object'
   ? text(n.props?.children) : n == null || typeof n === 'boolean' ? '' : String(n);
  function identity(tree) {
   const hero = find(tree, n => n.props?.['data-member-module'] === 'identity');
   assert.equal(hero?.props['data-member-id'], person.id);
   const title = find(hero, n => n.type === 'h1');
   assert.equal(title.props.children.props.children, person.cnName+' · '+person.stageName);
  }
  identity(h.render());
  await tick();
  await h.advance(29999);
  let tree = h.render();
  identity(tree);
  assert.ok(find(tree,n => n.props?.role === 'status'));
  assert.equal(find(tree,n => n.props?.['data-member-module'] === 'scores'), undefined);
  await h.advance(1);
  tree = h.render();
  identity(tree);
  const alert = find(tree,n => n.props?.role === 'alert');
  const retry = find(alert,n => n.type === 'button' && n.props.children === '重新加载');
  retry.props.onClick();
  identity(h.render());
  await tick();
  const catalog = artistCatalog(group);
  const rated = catalog.ratings.find(row => row.memberIds.length === 1 && row.memberIds[0] === person.id
   && row.workIds.length === 1 && catalog.works.some(work => work.id === row.workIds[0] && !work.placeholder));
  assert.ok(rated);
  const loaded = {...catalog, ratings:[{...rated,score:0,stylingScore:8}]};
  h.reply(1,loaded);
  await tick();
  tree = h.render();
  identity(tree);
  assert.equal(find(tree,n => n.props?.role === 'alert'), undefined);
  const scores = find(tree,n => n.props?.['data-member-module'] === 'scores');
  assert.match(text(scores), /表现均分0\.0/);
  assert.match(text(scores), /造型均分8\.0/);
  assert.ok(find(tree,n => n.props?.['data-member-module'] === 'works'));
  assert.equal(h.requests.length, 2);
  h.unmount();
 });
}

}
