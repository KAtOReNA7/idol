// Exercise the actual client in a hook model. All files, operations and responses are synthetic.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),crypto=require('node:crypto');
const text=n=>Array.isArray(n)?n.map(text).join(''):n&&typeof n==='object'?text(n.props?.children):n==null||typeof n==='boolean'?'':String(n);
const walk=n=>Array.isArray(n)?n.flatMap(walk):n&&typeof n==='object'?[n,...walk(n.props?.children)]:[];
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const localFile=bytes=>({name:'photo.jpg',size:bytes.length,arrayBuffer:async()=>Uint8Array.from(bytes).buffer});
const bytes=Buffer.from('synthetic-image'),otherBytes=Buffer.from('synthetic-b');
const file=localFile(bytes),otherFile=localFile(otherBytes);
const base={id:'recA',memberName:'A',song:'Exact MV',version:'原版',kindLabel:'本 MV 截图',sourceUrl:'https://example.com',sourceName:'Source',fileName:'photo.jpg',sha256:hash(bytes),byteLength:bytes.length,width:1,height:1,state:'ready',message:'',revision:'a'.repeat(64),operationId:null,workUrl:'/?view=works&work=recW'};
const other={...base,id:'recB',memberName:'B',sha256:hash(otherBytes),byteLength:otherBytes.length};
const op='11111111-1111-4111-8111-111111111111',opB='22222222-2222-4222-8222-222222222222';
const response=(data,status=200)=>({ok:status<400,status,headers:{get:()=> 'application/json'},json:async()=>data});
const list=(...candidates)=>response({ready:true,batch:'synthetic',candidates});
const download=id=>'/api/manage/photos?download='+id;
const pending=(c=base,operationId=op)=>({...c,state:'pending',operationId});
const done=(c=base,operationId=op)=>({...c,state:'done',operationId,downloadUrl:download(operationId),revision:'b'.repeat(64)});
const prepared=(id=op)=>response({operationId:id,status:'prepared',saved:false});
const receipt=(c=base,operationId=op)=>({saved:true,verified:true,status:'done',operationId,candidateId:c.id,revision:'b'.repeat(64),sha256:c.sha256,byteLength:c.byteLength,savedAt:'2026-12-13T01:00:00.000Z',downloadUrl:download(operationId)});
const js=ts.transpileModule(fs.readFileSync('app/manage/photos/page.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
function harness(initialCandidate=base,pickedFile=file){
 const states=[],refs=[],effects=[],requests=[],queue=[],events=new Map(),revoked=[],created=[],decodes=[];
 let index=0,rendered,unmounted=false,lateUpdates=0,opIndex=0;
 const jsx=(type,props,key)=>({type,props:props||{},key});
 const React={
  useState(initial){const i=index++;if(!states[i])states[i]={value:typeof initial==='function'?initial():initial};return [states[i].value,v=>{if(unmounted)lateUpdates++;states[i].value=typeof v==='function'?v(states[i].value):v}]},
  useRef(v){const i=index++;return refs[i]??(refs[i]={current:v})},
  useEffect(fn,deps){const i=index++,old=effects[i];if(!old||deps.some((d,n)=>d!==old.deps[n]))effects[i]={deps,fn,dirty:true,cleanup:old?.cleanup}},
 };
 const fetch=async(url,opts={})=>{
  requests.push({url,...opts});if(!queue.length)throw Error('No synthetic response '+url);
  const item=queue.shift();return typeof item==='function'?item(url,opts):item;
 };
 const out={};
 const localURL={createObjectURL(){const url='blob:synthetic-'+created.length;created.push(url);return url},revokeObjectURL(url){revoked.push(url)}};
 const localCrypto={subtle:globalThis.crypto.subtle,randomUUID:()=>[op,opB][opIndex++]??crypto.randomUUID()};
 const globals={fetch,crypto:localCrypto,Uint8Array,Date,AbortController,URL:localURL,Image:class{
  naturalWidth=initialCandidate.width;naturalHeight=initialCandidate.height;
  async decode(){if(decodes.length)await decodes.shift()(this)}
 },window:{addEventListener:(k,v)=>events.set(k,v),removeEventListener:k=>events.delete(k)},setTimeout:()=>1,clearTimeout:()=>{},encodeURIComponent};
 vm.runInNewContext('(function(require,exports){'+js+'})',globals)(n=>n==='react'?React:n==='react/jsx-runtime'?{jsx,jsxs:jsx,Fragment:'fragment'}:n==='lucide-react'?new Proxy({},{get:(_,k)=>k}):n.endsWith('.css')?{}:n==='../import-header'?require('./helpers/public-artist-loader.cjs')('app/manage/import-header.tsx'):n==='@/components/photo-lightbox'?{PhotoLightbox:()=>null}:(()=>{throw Error(n)})(),out);
 function render(){
  if(unmounted)return;
  index=0;rendered=out.default();
  for(const n of walk(rendered))if(n.type==='input'&&n.props.ref)n.props.ref.current={value:''};
  for(const e of effects)if(e?.dirty){e.dirty=false;e.cleanup?.();e.cleanup=e.fn()}
 }
 async function settle(){for(let i=0;i<6;i++){render();await new Promise(setImmediate)}render()}
 async function until(condition){const deadline=Date.now()+3000;do{await settle();if(condition())return;await new Promise(resolve=>setTimeout(resolve,1))}while(Date.now()<deadline);assert.fail('synthetic flow did not settle')}
 const find=p=>walk(rendered).find(p),button=name=>find(n=>n.type==='button'&&text(n).trim()===name);
 const click=name=>{const n=button(name);assert.ok(n,'missing '+name);assert.equal(n.props.disabled,false,'disabled '+name);return n.props.onClick()};
 async function start(...candidates){queue.push(list(...(candidates.length?candidates:[initialCandidate])));await settle()}
 function pick(files){find(n=>n.type==='input'&&n.props.type==='file').props.onChange({target:{files}})}
 async function choose(files=[pickedFile],expected=1){pick(files);await until(()=>text(rendered).includes('已选择 '+expected+' 张')&&text(rendered).includes('已匹配 '))}
 function unmount(){unmounted=true;for(const e of effects)e?.cleanup?.()}
 return {requests,queue,events,start,pick,choose,click,settle,until,button,render,find,unmount,revoked,created,decodes,
  get allText(){return text(rendered)},get lateUpdates(){return lateUpdates},get methods(){return requests.map(r=>r.method||'GET')}};
}
async function selectedPage(){const h=harness();await h.start();await h.choose();return h}
function assertUnconfirmed(h){
 assert.doesNotMatch(h.allText,/已加入 \d+ 张造型图|本批造型图已全部加入/);
 assert.match(h.allText,/还未全部完成/);
}
test('matched file is prepared, sent once, then shown added only after verified acknowledgement and readback',async()=>{
 const h=await selectedPage();assert.match(h.allText,/已选择 1 张/);
 h.queue.push(list(base),prepared(),response(receipt()),list(done()));
 h.click('加入已选图片');await h.settle();
 assert.deepEqual(h.methods,['GET','GET','POST','PUT','GET']);
 assert.deepEqual(JSON.parse(h.requests[2].body),{candidateId:base.id,revision:base.revision,operationId:op});
 assert.equal(h.requests[3].body,file);assert.equal(h.requests[3].url,'/api/manage/photos?operation='+op);
 assert.match(h.allText,/已加入 1 张造型图/);assert.match(h.allText,/本批造型图已全部加入/);
 assert.equal(h.button('加入已选图片').props.disabled,true);
});
test('lost upload response retains pending operation, refresh + retry uses same op without another prepare',async()=>{
 const h=await selectedPage();
 h.queue.push(list(base),prepared(),()=>{throw Error('lost response')},list(pending()));
 h.click('加入已选图片');await h.settle();
 assertUnconfirmed(h);assert.match(h.allText,/核对并继续/);
 h.queue.push(list(pending()),response(receipt()),list(done()));
 h.click('核对并继续');await h.settle();
 assert.equal(h.requests.filter(r=>r.method==='POST').length,1);
 assert.deepEqual(h.requests.filter(r=>r.method==='PUT').map(r=>r.url),Array(2).fill('/api/manage/photos?operation='+op));
 assert.match(h.allText,/本批造型图已全部加入/);
});
test('unverified acknowledgement never shows a successful addition',async()=>{
 const h=await selectedPage();h.queue.push(list(base),prepared(),response({...receipt(),verified:false}),list(pending()));
 h.click('加入已选图片');await h.settle();
 assert.match(h.allText,/尚未确认加入结果/);assertUnconfirmed(h);
});
test('double click while initial refresh is pending cannot launch a second mutation loop',async()=>{
 const h=await selectedPage(),gate=Promise.withResolvers();
 h.queue.push(()=>gate.promise);assert.equal(h.button('加入已选图片').props.disabled,false);
 const callback=h.button('加入已选图片').props.onClick;callback();callback();await h.settle();
 assert.deepEqual(h.methods,['GET','GET']);assert.ok(h.events.has('beforeunload'));
 h.queue.push(prepared(),response(receipt()),list(done()));gate.resolve(list(base));await h.settle();
 assert.equal(h.requests.filter(r=>r.method==='PUT').length,1);assert.equal(h.events.has('beforeunload'),false);
});
test('new page recovers a prepared operation without a locally retained file',async()=>{
 const h=harness();await h.start(pending());
 h.queue.push(list(pending()),response(receipt()),list(done()));
 h.click('核对并继续');await h.settle();
 assert.equal(h.requests.filter(r=>r.method==='POST').length,0);
 assert.equal(h.requests.find(r=>r.method==='PUT').body.byteLength,0);assert.match(h.allText,/本批造型图已全部加入/);
});

test("file picker permits the exact approved JPEG PNG and WebP formats",()=>{assert.match(fs.readFileSync("app/manage/photos/page.tsx","utf8"),/accept="image\/jpeg,image\/png,image\/webp"/);});
test('NINGNING 2162265-byte original is selectable with exact server hash, size and dimensions',async()=>{
 const b=Buffer.alloc(2162265,42),c={...base,id:'recNingning',memberName:'NINGNING',sha256:crypto.createHash('sha256').update(b).digest('hex'),byteLength:b.length,width:1365,height:2048},f={name:'ningning-original.jpg',size:b.length,arrayBuffer:async()=>Uint8Array.from(b).buffer},h=harness(c,f);await h.start();await h.choose();assert.match(h.allText,/已选择 1 张/);assert.match(h.allText,/已匹配 1 张图片/);assert.equal(h.button('加入已选图片').props.disabled,false);
});
test('picker never reads a file over the bounded server maximum or the 3 MB hard ceiling',async()=>{
 for(const [registeredSize,fileSize]of [[2162265,2162266],[3000001,3000001]]){let reads=0;const c={...base,byteLength:registeredSize},f={name:'too-large.jpg',size:fileSize,arrayBuffer:async()=>{reads++;return new ArrayBuffer(0);}},h=harness(c,f);await h.start();h.find(n=>n.type==='input'&&n.props.type==='file').props.onChange({target:{files:[f]}});await h.settle();assert.equal(reads,0);assert.match(h.allText,/已选择 0 张/);assert.match(h.allText,/已匹配 0 张图片/);}
});

for(const [step,patch] of [
 ['POST',{verified:false}],['POST',{candidateId:other.id}],['POST',{sha256:other.sha256}],
 ['PUT',{candidateId:other.id}],['PUT',{operationId:opB}],['PUT',{sha256:other.sha256}],
 ['PUT',{byteLength:bytes.length+1}],['PUT',{verified:'true'}],['PUT',{saved:1}],['PUT',{status:'prepared'}],
])test(step+' rejects mismatched completion '+JSON.stringify(patch),async()=>{
 const h=await selectedPage();
 h.queue.push(list(base),...(step==='PUT'?[prepared()]:[]),response({...receipt(),...patch}),list(pending()));
 h.click('加入已选图片');await h.settle();assertUnconfirmed(h);
 assert.equal(h.requests.filter(r=>r.method==='PUT').length,step==='PUT'?1:0);
});
for(const [name,after] of [
 ['pending',[pending()]],['missing',[]],['wrong operation',[done(base,opB)]],['wrong member',[done({...base,memberName:'B'})]],
 ['wrong work',[done({...base,workUrl:other.workUrl+'2'})]],['wrong file',[done({...base,sha256:other.sha256})]],
 ['wrong original link',[{...done(),downloadUrl:download(opB)}]],['duplicated candidate',[done(),done()]],
])test('final GET must confirm the same completed image, rejecting '+name,async()=>{
 const h=await selectedPage();
 h.queue.push(list(base),prepared(),response(receipt()),list(...after));
 h.click('加入已选图片');await h.settle();assertUnconfirmed(h);
 assert.deepEqual(h.methods,['GET','GET','POST','PUT','GET']);
});
test('no optimistic success while final readback is still in flight',async()=>{
 const h=await selectedPage(),gate=Promise.withResolvers();
 h.queue.push(list(base),prepared(),response(receipt()),()=>gate.promise);
 h.click('加入已选图片');await h.settle();
 assert.doesNotMatch(h.allText,/已加入 1 张|本批造型图已全部加入/);
 gate.resolve(list(done()));await h.settle();assert.match(h.allText,/已加入 1 张造型图/);
});
test('a failed readback retains a retry path and manual refresh clears outdated notice',async()=>{
 const h=await selectedPage();
 h.queue.push(list(base),prepared(),response(receipt()),()=>{throw Error('offline')});
 h.click('加入已选图片');await h.settle();assertUnconfirmed(h);assert.match(h.allText,/核对并继续/);
 h.queue.push(list(done()));h.click('核对当前状态');await h.settle();
 assert.doesNotMatch(h.allText,/还未全部完成|已加入 1 张造型图/);
 assert.match(h.allText,/本批造型图已全部加入/);assert.deepEqual(h.methods,['GET','GET','POST','PUT','GET','GET']);
});
test('manual refresh retires the previous success text when subsequent status is pending',async()=>{
 const h=await selectedPage();
 h.queue.push(list(base),prepared(),response(receipt()),list(done()));h.click('加入已选图片');await h.settle();
 assert.match(h.allText,/已加入 1 张造型图/);
 h.queue.push(list(pending()));h.click('核对当前状态');await h.settle();
 assert.doesNotMatch(h.allText,/已加入 1 张造型图|本批造型图已全部加入/);assert.match(h.allText,/未完成/);
});
test('already saved POST for the same candidate is read back with the existing operation, without a PUT',async()=>{
 const h=await selectedPage();
 h.queue.push(list(base),response(receipt(base,opB)),list(done(base,opB)));
 h.click('加入已选图片');await h.settle();
 assert.deepEqual(h.methods,['GET','GET','POST','GET']);assert.match(h.allText,/已加入 1 张造型图/);
});
test('the server can reuse a concurrent same-candidate operation after binding verification',async()=>{
 const h=await selectedPage();
 h.queue.push(list(base),prepared(opB),list(pending(base,opB)),response(receipt(base,opB)),list(done(base,opB)));
 h.click('加入已选图片');await h.settle();
 assert.deepEqual(h.methods,['GET','GET','POST','GET','PUT','GET']);
 assert.equal(h.requests[4].url,'/api/manage/photos?operation='+opB);assert.match(h.allText,/已加入 1 张造型图/);
});
test('a replacement operation belonging to another candidate is never sent local bytes',async()=>{
 const h=await selectedPage();h.queue.push(list(base),prepared(opB),list(base,pending(other,opB)));
 h.click('加入已选图片');await h.settle();assertUnconfirmed(h);assert.deepEqual(h.methods,['GET','GET','POST','GET']);
});
for(const patch of [{operationId:'not-an-operation'},{status:'storage-blocked'},{saved:'false'},{candidateId:other.id},{sha256:other.sha256},{byteLength:other.byteLength},{verified:true}]){
 test('invalid prepare response cannot start an upload '+JSON.stringify(patch),async()=>{
  const h=await selectedPage();
  h.queue.push(list(base),response({saved:false,status:'prepared',operationId:op,...patch}),list(base));
  h.click('加入已选图片');await h.settle();assertUnconfirmed(h);assert.deepEqual(h.methods,['GET','GET','POST','GET']);
 });
}
for(const [field,patch] of [
 ['removed',null],['member',{memberName:'B'}],['work',{workUrl:'/?view=works&work=recB'}],['hash',{sha256:other.sha256}],
 ['bytes',{byteLength:bytes.length+1}],['dimensions',{width:2}],['version',{version:'live'}],['unavailable',{state:'unavailable'}],
])test('preflight rejects selected target change before a write, '+field,async()=>{
 const h=await selectedPage();h.queue.push(patch?list({...base,...patch}):list());
 h.click('加入已选图片');await h.settle();assertUnconfirmed(h);assert.deepEqual(h.methods,['GET','GET']);
});
test('skips images that were already completed elsewhere, without claiming a new save',async()=>{
 const h=await selectedPage();h.queue.push(list(done()));
 h.click('加入已选图片');await h.settle();
 assert.deepEqual(h.methods,['GET','GET']);assert.match(h.allText,/已核对当前图片状态/);assert.doesNotMatch(h.allText,/已加入 1 张造型图|还未全部完成/);
});
test('lost preparation plus offline status check preserves the exact retry key',async()=>{
 const h=await selectedPage();
 h.queue.push(list(base),()=>{throw Error('lost prepare')},()=>{throw Error('offline')});
 h.click('加入已选图片');await h.settle();assertUnconfirmed(h);assert.match(h.allText,/核对并继续/);
 h.queue.push(list(base),prepared(),response(receipt()),list(done()));
 h.click('核对并继续');await h.settle();
 assert.deepEqual(h.requests.filter(r=>r.method==='POST').map(r=>JSON.parse(r.body).operationId),[op,op]);
 assert.match(h.allText,/已加入 1 张造型图/);
});
test('partial failure stops at the unconfirmed image and retries only that image',async()=>{
 const h=harness();await h.start(base,other);await h.choose([file,otherFile],2);
 h.queue.push(list(base,other),prepared(),response(receipt()),list(done(),other),prepared(opB),response(receipt(other,opB)),list(done(),pending(other,opB)));
 h.click('加入已选图片');await h.settle();
 assertUnconfirmed(h);assert.match(h.allText,/已加入 1 张 · 已选择 1 张/);assert.match(h.allText,/核对并继续/);
 h.queue.push(list(done(),pending(other,opB)),response(receipt(other,opB)),list(done(),done(other,opB)));
 h.click('核对并继续');await h.settle();
 assert.deepEqual(h.requests.filter(r=>r.method==='POST').map(r=>JSON.parse(r.body).candidateId),[base.id,other.id]);
 assert.deepEqual(h.requests.filter(r=>r.method==='PUT').map(r=>r.body),[file,otherFile,otherFile]);
 assert.match(h.allText,/本批造型图已全部加入/);assert.match(h.allText,/已加入 1 张造型图/);
});
for(const [phase,prior,late] of [
 ['preflight',[],list(base)],['prepare',[list(base)],prepared()],['upload',[list(base),prepared()],response(receipt())],
 ['readback',[list(base),prepared(),response(receipt())],list(done())],
])test('unmount aborts '+phase+' and a late response cannot send another request or update state',async()=>{
 const h=await selectedPage(),gate=Promise.withResolvers();
 h.queue.push(...prior,()=>gate.promise);h.click('加入已选图片');await h.settle();
 assert.equal(h.requests.length,prior.length+2);const request=h.requests.at(-1);
 h.unmount();gate.resolve(late);await h.settle();
 assert.deepEqual({aborted:request.signal.aborted,lateRequests:h.requests.length-prior.length-2,lateUpdates:h.lateUpdates},{aborted:true,lateRequests:0,lateUpdates:0});
 assert.deepEqual(h.revoked,h.created);assert.equal(h.events.size,0);
});
test('a prepare response body parsed after unmount cannot send PUT',async()=>{
 const h=await selectedPage(),gate=Promise.withResolvers();
 h.queue.push(list(base),{...prepared(),json:()=>gate.promise});h.click('加入已选图片');await h.settle();
 h.unmount();gate.resolve(await prepared().json());await h.settle();
 assert.deepEqual(h.methods,['GET','GET','POST']);assert.equal(h.requests[2].signal.aborted,true);assert.equal(h.lateUpdates,0);
});
test('unmount during file read never creates a late preview URL',async()=>{
 const h=harness(),gate=Promise.withResolvers();await h.start();
 h.pick([{...file,arrayBuffer:()=>gate.promise}]);h.unmount();gate.resolve(await file.arrayBuffer());
 await h.settle();await crypto.webcrypto.subtle.digest('SHA-256',bytes);await h.settle();
 assert.deepEqual(h.created,[]);assert.equal(h.lateUpdates,0);
});
test('unmount during decode revokes the active preview and skips the next image',async()=>{
 const h=harness(),gate=Promise.withResolvers();await h.start(base,other);
 h.decodes.push(()=>gate.promise);h.pick([file,otherFile]);await h.until(()=>h.created.length===1);
 h.unmount();gate.resolve();await h.settle();await crypto.webcrypto.subtle.digest('SHA-256',bytes);await h.settle();
 assert.equal(h.created.length,1);assert.deepEqual(h.revoked,h.created);assert.equal(h.lateUpdates,0);
});
test('replacing a selection releases its previous preview, mismatched dimensions do not leak URLs',async()=>{
 const h=await selectedPage();await h.choose();assert.deepEqual(h.revoked,[h.created[0]]);
 h.decodes.push(img=>{img.naturalWidth=2});h.pick([file]);await h.until(()=>h.allText.includes('已匹配 0 张图片'));
 assert.deepEqual(h.revoked,[h.created[0],h.created[2]]);assert.match(h.allText,/已选择 1 张/);
 h.unmount();assert.deepEqual(h.revoked.toSorted(),h.created.toSorted());
});

test('empty response reports the actual count and cannot start importing',async()=>{
 const h=harness();h.queue.push(list());await h.settle();
 assert.match(h.allText,/本批 0 张造型图/);assert.equal(h.button('加入已选图片').props.disabled,true);
 assert.equal(h.find(n=>n.type==='input').props.disabled,true);
});
test('local registry fields with synthetic statuses include empty versions, completed null revisions and unavailable rows',async()=>{
 const legacy=JSON.parse(fs.readFileSync('data/photo-import-candidates.json','utf8'));
 const compiled=ts.transpileModule(fs.readFileSync('lib/idol/photo-append-candidates.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const registry={};vm.runInNewContext(compiled,{exports:registry});
 const options=[...legacy.candidates,...registry.appendPhotoCandidates].map(a=>({
  ...base,id:a.id,memberName:a.memberName,song:a.song,version:a.version,sourceUrl:a.sourcePageUrl,
  sourceName:a.sourceName??'Vogue Singapore',kindLabel:a.kind==='mv_still'?'本 MV 截图':'MV 同造型照片',
  fileName:a.fileName,sha256:a.sha256,byteLength:a.byteLength,width:a.width,height:a.height,
  workUrl:'/?view=works&work='+encodeURIComponent(a.workId),
 }));
 options[0]={...done(options[0]),revision:null};
 options[1]={...options[1],state:'unavailable',revision:null};
 options[2]=pending(options[2],opB);
 const h=harness();await h.start(...options);
 assert.ok(h.allText.includes('本批 '+options.length+' 张造型图'));
 assert.doesNotMatch(h.allText,/还未全部完成/);assert.match(h.allText,/已加入 1 张 · 已选择 0 张/);
 assert.match(h.allText,/核对并继续/);assert.deepEqual(h.methods,['GET']);
});
test('a changed batch never receives the previously selected bytes',async()=>{
 const h=await selectedPage();
 h.queue.push(response({ready:true,batch:'next',candidates:[base]}));
 h.click('加入已选图片');await h.settle();assertUnconfirmed(h);assert.deepEqual(h.methods,['GET','GET']);
});
test('a GET pairing one operation with two images cannot enable resume',async()=>{
 const h=harness();await h.start(pending(),pending(other));
 assertUnconfirmed(h);assert.equal(h.button('加入已选图片').props.disabled,true);
});
test('manual status check discards an outdated preview and allows a fresh selection',async()=>{
 const h=await selectedPage();
 const replacement={...other,id:base.id};
 h.queue.push(list(replacement));h.click('核对当前状态');await h.settle();
 assertUnconfirmed(h);assert.deepEqual(h.revoked,h.created);assert.match(h.allText,/已选择 0 张/);
 assert.equal(h.button('加入已选图片').props.disabled,true);
 await h.choose([otherFile]);assert.equal(h.button('加入已选图片').props.disabled,false);
 assert.doesNotMatch(h.allText,/还未全部完成/);assert.deepEqual(h.methods,['GET','GET']);
});
test('status check and file verification hold the same lock as importing',async()=>{
 const h=await selectedPage(),gate=Promise.withResolvers();
 const startImport=h.button('加入已选图片').props.onClick,startCheck=h.button('核对当前状态').props.onClick;
 h.queue.push(()=>gate.promise);startCheck();startCheck();startImport();await h.settle();
 assert.deepEqual(h.methods,['GET','GET']);gate.resolve(list(base));await h.settle();
 const local=Promise.withResolvers();h.pick([{...file,arrayBuffer:()=>local.promise}]);startImport();startCheck();await h.settle();
 assert.deepEqual(h.methods,['GET','GET']);local.resolve(await file.arrayBuffer());await h.until(()=>h.allText.includes('已匹配 1 张图片'));
 assert.equal(h.button('加入已选图片').props.disabled,false);
});
test('a new page can be asked for missing bytes, reselect the original and resume the same operation',async()=>{
 const h=harness();await h.start(pending());
 h.queue.push(list(pending()),response({message:'尚未收到图片，请重新选择原文件。'},400),list(pending()));
 h.click('核对并继续');await h.settle();
 assertUnconfirmed(h);assert.match(h.allText,/尚未收到图片，请重新选择原文件/);
 await h.choose();h.queue.push(list(pending()),response(receipt()),list(done()));
 h.click('核对并继续');await h.settle();
 const puts=h.requests.filter(r=>r.method==='PUT');
 assert.equal(puts.length,2);assert.equal(puts[0].body.byteLength,0);assert.equal(puts[1].body,file);
 assert.equal(puts[0].url,puts[1].url);assert.equal(h.methods.includes('POST'),false);
 assert.match(h.allText,/已加入 1 张造型图/);
});
test('a later rating revision does not invalidate the same completed photo operation',async()=>{
 const h=await selectedPage();
 h.queue.push(list({...base,revision:'c'.repeat(64)}),prepared(),response(receipt()),list({...done(),revision:'d'.repeat(64)}));
 h.click('加入已选图片');await h.settle();
 assert.equal(JSON.parse(h.requests[2].body).revision,'c'.repeat(64));
 assert.match(h.allText,/已加入 1 张造型图/);
});
test('one invalid image does not discard earlier matches, and the broken preview is released',async()=>{
 const h=harness();await h.start(base,other);
 h.decodes.push(()=>{},()=>{throw Error('broken')});
 h.pick([file,otherFile]);await h.until(()=>h.allText.includes('有图片暂时无法打开'));
 assert.match(h.allText,/已选择 1 张/);assert.deepEqual(h.revoked,[h.created[1]]);
 assert.equal(h.button('加入已选图片').props.disabled,false);
});
test('unmount cancels opening the list and late JSON does not update the page',async()=>{
 const h=harness(),gate=Promise.withResolvers();
 h.queue.push(()=>gate.promise);await h.settle();
 assert.doesNotMatch(h.allText,/本批 \d+ 张造型图/);
 h.unmount();gate.resolve(list(base));await h.settle();
 assert.equal(h.requests[0].signal.aborted,true);assert.equal(h.lateUpdates,0);assert.deepEqual(h.methods,['GET']);
});
