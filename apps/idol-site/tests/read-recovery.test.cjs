const {harness,Runner,find,all,text,tick,assert}=require('./helpers/read-recovery-harness.cjs');const test=require('node:test');
const {photoHarness}=require('./helpers/image-hooks-harness.cjs');
test('a nested render that throws cannot redirect later hooks to the wrong test instance',()=>{
 const {React}=require('./helpers/read-recovery-harness.cjs');
 const child=new Runner(()=>{React.useState('child');throw Error('nested failure');});
 const parent=new Runner(()=>{
   React.useState('before');
   assert.throws(()=>child.render(),/nested failure/);
   return React.useState('after')[0];
 });
 assert.equal(parent.render(),'after');
 assert.deepEqual(parent.hooks.map(h=>h.value),['before','after']);
 assert.deepEqual(child.hooks.map(h=>h.value),['child']);
});
const props={table:'ratings',id:'recSynthetic',mode:'live',onSaved(){throw Error('Unexpected save callback')}};
async function open(h,overrides={}){const r=new Runner(h.exports.Editor);r.render({...props,...overrides});if(overrides.table!=='works')find(r.tree,n=>n.type==='button').props.onClick();r.render();await tick();r.render();return r;}
const retry=r=>find(r.tree,n=>n.type==='button'&&text(n)==='重新载入');
const spin=r=>find(r.tree,n=>n.type==='LoaderCircle'&&n.props.className==='spin');
const field=(r,label)=>find(r.tree,n=>n.props['aria-label']===label);
function readCallback(r){return r.hooks.find(h=>typeof h?.value==='function'&&String(h.value).includes('/api/records?')).value;}
test('malformed records never become editable or lock the editor and a clean reread recovers',async t=>{
 const h=harness(),r=await open(h);
 t.after(()=>r.unmount());
 const values={score:0,stylingScore:null,memory:'',note:''};
 const detail={table:props.table,recordId:props.id,revision:'a'.repeat(64),values,watchedOptions:[]};
 for(const invalid of [
  {revision:''},{revision:'b'.repeat(63)},{revision:'G'.repeat(64)},
  {recordId:undefined},{recordId:'recOther'},{table:undefined},{table:'works'},
  {values:{...values,memory:undefined}},{pendingSave:{}},{pendingSave:'pending'},
  {pendingSave:{status:'uncertain',operationId:'invalid'}},{pendingSave:{status:'unknown',operationId:crypto.randomUUID()}},
 ]){
  h.requests.at(-1).resolve(Response.json({...detail,...invalid}));await tick();r.render();
  assert.equal(field(r,'表现分'),undefined,JSON.stringify(invalid));
  assert.equal(r.tree.props['data-navigation-blocked'],undefined);
  assert.match(text(r.tree),/未能完整读取/);
  retry(r).props.onClick();r.render();
 }
 h.requests.at(-1).resolve(Response.json(detail));await tick();r.render();
 assert.equal(field(r,'表现分').props.value,0);
 assert.equal(field(r,'表现分').props.disabled,false);
 assert.ok(h.requests.every(q=>q.url===h.requests[0].url));
 assert.equal(h.timers.size,0);
});
test('record reads and writes recover from network errors with the same zero draft and save operation',async()=>{
 const h=harness(),r=await open(h);
 h.requests[0].reject(new TypeError('Failed to fetch'));await tick();r.render();
 assert.match(text(r.tree),/未能连接手帐.*重新载入/);assert.doesNotMatch(text(r.tree),/Failed to fetch/);
 retry(r).props.onClick();h.reply(1);await tick();r.render();
 field(r,'表现分').props.onChange({target:{value:'0'}});r.render();
 const action=()=>find(r.tree,n=>n.type==='button'&&n.props.ref!==undefined)||find(r.tree,n=>n.type==='button'&&/保存此条记录|核对上次保存/.test(text(n)));
 const first=action().props.onClick();h.requests[2].reject(new TypeError('Failed to fetch'));await first;r.render();
 assert.match(text(r.tree),/恢复网络后核对上次保存/);assert.equal(field(r,'表现分').props.value,0);
 const next=action().props.onClick();assert.equal(h.requests[3].options.body,h.requests[2].options.body);
 h.requests[3].resolve(Response.json({error:'EDIT_CONFLICT'},{status:409}));await next;r.render();
 assert.match(text(r.tree),/EDIT_CONFLICT/);assert.equal(field(r,'表现分').props.value,0);assert.equal(field(r,'表现分').props.disabled,false);
 r.unmount();
});
test('personal score fields retain inputs, check the same operation after disconnect and timeout, and display the server conflict',async()=>{
 const h=harness({personal:true}),r=new Runner(h.exports.ScoreForm);
 r.render({scope:'scope',workId:'recW',videoId:'abcdefghijk',member:{id:'recM',name:'Test'},onDirty(){},onBlocked(){},onSaved(){}});
 field(r,'Test的表现分').props.onChange({target:{value:'0'}});r.render();
 field(r,'Test的造型分').props.onChange({target:{value:'8.5'}});r.render();
 const click=()=>find(r.tree,n=>n.type==='button').props.onClick();
 click();h.requests[0].reject(new TypeError('Failed to fetch'));await tick();r.render();
 assert.match(text(r.tree),/恢复网络后核对上次保存/);assert.doesNotMatch(text(r.tree),/Failed to fetch/);
 assert.equal(field(r,'Test的表现分').props.value,'0');assert.equal(field(r,'Test的造型分').props.value,'8.5');
 click();assert.equal(h.requests[1].options.body,h.requests[0].options.body);
 await h.advance(30000);r.render();assert.match(text(r.tree),/未及时收到保存结果/);
 click();assert.equal(h.requests[2].options.body,h.requests[0].options.body);
 h.requests[2].resolve(Response.json({error:'EDIT_CONFLICT',message:'评分或成员资料已更新，请重新载入后核对。'},{status:409}));
 await tick();r.render();assert.match(text(r.tree),/评分或成员资料已更新/);
 assert.equal(field(r,'Test的表现分').props.disabled,false);assert.equal(field(r,'Test的造型分').props.value,'8.5');r.unmount();
});
test('closing a newly mounted work editor cancels its queued first read',async()=>{
 const h=harness(),r=new Runner(h.exports.Editor);
 r.render({...props,table:'works'});
 r.unmount();
 await tick();
 assert.equal(h.requests.length,0);
 assert.equal(h.timers.size,0);
});
test('30-second timeout exits spinner, retry loads same record, no automatic saves',async()=>{const h=harness(),r=await open(h);assert.equal(h.requests.length,1);assert.ok(h.requests[0].options.signal);assert.ok(spin(r));await h.advance(29999);r.render();assert.ok(spin(r));await h.advance(1);r.render();assert.ok(!spin(r));assert.match(text(r.tree),/读取用时较长/);assert.ok(retry(r));retry(r).props.onClick();r.render();assert.equal(h.requests.length,2);assert.equal(h.requests[0].url,h.requests[1].url);assert.ok(spin(r));h.reply(1);await tick();r.render();assert.ok(!spin(r));assert.equal(field(r,'表现分').props.value,1);assert.equal(h.timers.size,0);assert.ok(h.requests.every(q=>q.url.startsWith('/api/records?')));r.unmount();});
test('late old success and failure cannot overwrite latest response or spinner state',async()=>{const h=harness({respectAbort:false}),r=await open(h);const load=readCallback(r);const p=load();r.render();assert.ok(h.requests[0].options.signal.aborted);h.reply(1,{score:9,stylingScore:null,memory:'new',note:'new'});await p;r.render();assert.equal(field(r,'表现分').props.value,9);h.reply(0,{score:1,stylingScore:null,memory:'old',note:'old'});await tick();r.render();assert.equal(field(r,'表现分').props.value,9);const p2=load(),p3=load();r.render();h.requests[2].reject(Error('stale failure'));await p2;r.render();assert.ok(spin(r));assert.doesNotMatch(text(r.tree),/stale failure/);h.reply(3,{score:8,stylingScore:null,memory:'latest',note:'latest'});await p3;r.render();assert.equal(field(r,'表现分').props.value,8);assert.equal(h.timers.size,0);r.unmount();});
test('unmount aborts network, clears timer, and ignores late resolution',async()=>{const h=harness({respectAbort:false}),r=await open(h);const before=r.hooks.map(h=>h?.value);r.unmount();assert.ok(h.requests[0].options.signal.aborted);h.reply(0);await tick();assert.equal(h.timers.size,0);for(let i=0;i<before.length;i++)if(before[i]!==undefined)assert.equal(r.hooks[i]?.value,before[i]);});
test('dirty draft survives failed reload/timeout; fields disabled only while reading; rejected confirm does not reload',async()=>{const h=harness(),r=await open(h);h.reply(0);await tick();r.render();field(r,'表现分').props.onChange({target:{value:'9.5'}});r.render();field(r,'我的备注').props.onChange({target:{value:'keep this draft'}});r.render();assert.equal(r.tree.props['data-dirty'],'true');const p=readCallback(r)();r.render();for(const n of all(r.tree,n=>n.type==='input'||n.type==='textarea'||n.type==='select'))assert.equal(n.props.disabled,true);await h.advance(30000);await p;r.render();assert.equal(field(r,'表现分').props.value,9.5);assert.equal(field(r,'我的备注').props.value,'keep this draft');assert.equal(r.tree.props['data-dirty'],'true');assert.equal(field(r,'我的备注').props.disabled,false);let confirmation=0;h.window.confirm=()=>{confirmation++;return false;};retry(r).props.onClick();r.render();assert.equal(confirmation,1);assert.equal(h.requests.length,2);assert.ok(h.requests.every(q=>q.url.startsWith('/api/records?')));r.unmount();});
test('work selector and text fields stay disabled during reload',async()=>{const h=harness(),r=await open(h,{table:'works'});h.reply(0,{score:8,stageScore:null,note:'existing',watched:'未观看'});await tick();r.render();const p=readCallback(r)();r.render();for(const n of all(r.tree,n=>['input','textarea','select'].includes(n.type)))assert.equal(n.props.disabled,true);h.reply(1,{score:8,stageScore:null,note:'existing',watched:'未观看'});await p;r.unmount();});
test('photo failure is explicitly retryable, cache-busted, and never sends save/read fetches',()=>{const h=photoHarness(),r=h.r,photo={table:'ratings',recordId:'recPhoto',index:0};r.render({photo,label:'Synthetic'});r.render();const first=find(r.tree,n=>n.type==='img').props.src;find(r.tree,n=>n.type==='img').props.onError();r.render();assert.match(text(r.tree),/图片暂时无法加载/);const button=find(r.tree,n=>n.type==='button');assert.ok(button);let stopped=0;button.props.onClick({stopPropagation(){stopped++}});r.render();assert.equal(stopped,1);assert.equal(find(r.tree,n=>n.type==='img').props.src,first+'&retry=1');assert.ok(!find(r.tree,n=>n.type==='button'));find(r.tree,n=>n.type==='img').props.onError();r.render();assert.equal(find(r.tree,n=>n.type==='button').props.disabled,true);h.advance(800);assert.equal(find(r.tree,n=>n.type==='button').props.disabled,false);find(r.tree,n=>n.type==='button').props.onClick({stopPropagation(){}});r.render();assert.equal(find(r.tree,n=>n.type==='img').props.src,first+'&retry=2');assert.equal(h.requests.length,0);});
test('photo failure clears for changed identity; missing/read-only/outer-button photos offer no invalid retry',()=>{const h=photoHarness(),r=h.r,p={table:'ratings',recordId:'recPhoto',index:0};const render=props=>{r.render(props);r.render();};render({photo:p,label:'Synthetic'});find(r.tree,n=>n.type==='img').props.onError();r.render();assert.ok(find(r.tree,n=>n.type==='button'));render({photo:{...p,index:1},label:'Synthetic'});assert.ok(find(r.tree,n=>n.type==='img'));render({photo:{...p,table:'members'},label:'Synthetic',retryable:false});find(r.tree,n=>n.type==='img').props.onError();r.render();assert.ok(!find(r.tree,n=>n.type==='button'));render({photo:null,label:'Synthetic',retryable:true});assert.ok(!find(r.tree,n=>n.type==='button'));render({photo:p,label:'Synthetic',live:false,retryable:true});assert.ok(!find(r.tree,n=>n.type==='button'));render({photo:{...p,table:'members'},label:'Synthetic',retryable:true});find(r.tree,n=>n.type==='img').props.onError();r.render();assert.ok(find(r.tree,n=>n.type==='button'));assert.equal(h.requests.length,0);});
