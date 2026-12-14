const assert=require('node:assert/strict'),fs=require('node:fs');
const {harness:mountArtist,tick,jsonHeaders}=require('./helpers/artist-read-deadline-harness.cjs');
const deferred=()=>Promise.withResolvers();
for(const artist of ['xg','aespa']){
 const test=(name,fn)=>require('node:test')(artist+': '+name,fn);
const harness=props=>mountArtist(artist,props);
const catalog=()=>({groups:[],members:[],works:[],ratings:[]});
test('default 30-second fetch deadline exits loading with retry message and can recover',async()=>{
 const h=harness();h.render();await tick();assert.equal(h.helper.CATALOG_READ_TIMEOUT_MS,30000);assert.equal([...h.timers.values()][0].ms,30000);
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
 for(const malformed of [false,true]){const h=harness();h.render();await tick();if(malformed)h.reply(0,{groups:[]});else h.requests[0].resolve({ok:false,headers:jsonHeaders()});await tick();assert.equal(h.data(),null);assert.equal(h.loading(),false);assert.match(h.error(),malformed?/加载完整/:/没有连上/);assert.equal(h.timers.size,0);}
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
 const retry=walk(alert).find(n=>n.type==='button'&&text(n)==='重新加载');assert.ok(retry);retry.props.onClick();tree=h.render();assert.ok(walk(tree).some(n=>n.props?.role==='status'));assert.ok(!walk(tree).some(n=>n.props?.role==='alert'));await tick();
 const content=JSON.parse(fs.readFileSync('data/'+artist+'-artist.json'));
 const d={...catalog(),groups:[{id:content.groupId,name:'Recovered Group'}],works:[{id:'recPreserved',name:'Preserved Song',song:'Preserved Song',groupIds:[content.groupId],url:'https://www.youtube.com/watch?v=abcdefghijk',releaseDate:'2026-01-01',score:0,stageScore:null,note:'保留备注',watched:'已观看',version:'原版',videoType:'官方MV',stage:null}]};
 const before=JSON.stringify(d);h.reply(1,d);await tick();tree=h.render();assert.equal(h.data(),d);assert.equal(JSON.stringify(d),before);assert.ok(!walk(tree).some(n=>n.props?.role==='alert'));assert.doesNotMatch(text(tree),/暂未找到团体资料/);
 assert.ok(h.requests.every(r=>r.url.startsWith('/api/catalog?')&&!r.options.method&&!r.options.body));
});

test('keyed slug sessions isolate first frame, old retry, media state and return visits',async()=>{
 const walk=n=>Array.isArray(n)?n.flatMap(walk):!n||typeof n!=='object'?[]:[n,...walk(n.props?.children)];
 const h=harness(),other=artist==='xg'?'aespa':'xg';
 h.render();await tick();h.requests[0].reject(Error('first failure'));await tick();
 const pending=h.retry();await tick();
 // The previous session may have an open photo viewer and selected records year.
 h.year.value='2025';h.photo.value={src:'old-group-photo',label:'old-group'};
 const first=h.render(other);
 assert.equal(h.data(),null);assert.equal(h.loading(),true);assert.equal(h.error(),'');
 assert.equal(h.year.value,'all');assert.equal(h.photo.value,null);
 assert.ok(walk(first).some(n=>n.props?.role==='status'));
 assert.ok(!JSON.stringify(first).includes('old-group-photo'));
 assert.ok(h.requests[1].options.signal.aborted);await tick();
 const group=JSON.parse(fs.readFileSync('data/'+other+'-artist.json')).groupId;
 const newest={...catalog(),probe:other,groups:[{id:group,name:other}],works:[{id:'new-group-work',name:'New Song',song:'New Song',groupIds:[group],score:0,stageScore:null,note:'原备注',watched:'已观看',videoType:'官方MV',url:'https://youtube.com/watch?v=abcdefghijk',stage:null}]};
 const snapshot=JSON.stringify(newest);h.reply(2,newest);await tick();
 h.reply(1,{...catalog(),probe:'stale-retry'});await pending;await tick();
 assert.equal(h.data(),newest);assert.equal(h.afterUnmount(),0);
 const current=h.render();const card=walk(current).find(n=>n.props?.work?.id==='new-group-work');assert.ok(card);assert.equal(card.props.work.url,newest.works[0].url);assert.equal(card.props.work.score,0);assert.ok(card.props.returnTo.startsWith('/artists/'+other));assert.equal(JSON.stringify(newest),snapshot);
 const returning=h.render(artist);assert.equal(h.data(),null);assert.equal(h.loading(),true);
 assert.ok(walk(returning).some(n=>n.props?.role==='status'));await tick();
 assert.equal(h.requests[3].url,'/api/catalog?artist='+artist+'&shape=display-v1');
 const restored={...catalog(),probe:'return'};h.reply(3,restored);await tick();assert.equal(h.data(),restored);
 h.unmount();assert.equal(h.timers.size,0);
});
test('switching while initial load is pending cancels it and ignores late rejection',async()=>{
 const h=harness(),other=artist==='xg'?'aespa':'xg';h.render();await tick();h.render(other);
 assert.equal(h.data(),null);assert.equal(h.loading(),true);assert.ok(h.requests[0].options.signal.aborted);await tick();
 h.requests[0].reject(Error('late old slug'));await tick();assert.equal(h.error(),'');assert.equal(h.loading(),true);
 const d=catalog();h.reply(1,d);await tick();assert.equal(h.data(),d);assert.equal(h.afterUnmount(),0);h.unmount();
});

}
