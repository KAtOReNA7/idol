// Synthetic hook-model tests of the actual client page; not browser evidence.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),crypto=require('node:crypto');
const text=n=>Array.isArray(n)?n.map(text).join(''):n&&typeof n==='object'?text(n.props?.children):n==null||typeof n==='boolean'?'':String(n),walk=n=>Array.isArray(n)?n.flatMap(walk):n&&typeof n==='object'?[n,...walk(n.props?.children)]:[];
const bytes=Buffer.from('synthetic-poster'),digest=crypto.createHash('sha256').update(bytes).digest('hex'),version='test-v1';
const base={candidateId:'posterA',label:'Exact MV',workId:'recA',videoId:'abcdefghijk',sha256:digest,byteLength:bytes.length,mime:'image/jpeg',width:20,height:10,status:'missing',readUrl:'/api/posters?candidate=posterA&version='+version,uploadUrl:'/api/manage/posters?candidate=posterA&version='+version};
const file={name:'unrelated-name.jpg',size:bytes.length,arrayBuffer:async()=>Uint8Array.from(bytes).buffer};
const manifest=(candidates=[base],extra={})=>({manifestVersion:version,candidates,budget:{maxCandidates:10,maxBytes:8000000,maxFileBytes:3000000,approvedBytes:candidates.reduce((n,c)=>n+c.byteLength,0),accountRemainingBytes:null},...extra});
const response=(data,status=200)=>({ok:status<400,status,headers:{get:()=> 'application/json'},json:async()=>data});
function harness(){const states=[],refs=[],effects=[],requests=[],queue=[],revoked=[];let index=0,root,rendered,objectId=0,unmounted=false;
 const jsx=(type,props,key)=>({type,props:props||{},key});
 const React={useState(initial){const i=index++;if(!states[i])states[i]={value:typeof initial==='function'?initial():initial};return [states[i].value,v=>{assert.equal(unmounted,false,'no late state update');states[i].value=typeof v==='function'?v(states[i].value):v}]},useRef(v){const i=index++;return refs[i]??(refs[i]={current:v})},useEffect(fn,deps){const i=index++,old=effects[i];if(!old||deps.some((d,n)=>d!==old.deps[n]))effects[i]={deps,fn,dirty:true,cleanup:old?.cleanup};}};
 React.useEffectEvent=callback=>callback;
 const fetch=async(url,opts={})=>{requests.push({url,...opts});assert.ok(queue.length,'missing synthetic response '+url);const item=queue.shift();return typeof item==='function'?item(url,opts):item};
 class LocalURL extends URL{static createObjectURL(){return 'blob:synthetic-'+(++objectId)}static revokeObjectURL(url){revoked.push(url)}}
 const out={},js=ts.transpileModule(fs.readFileSync('app/manage/posters/page.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 vm.runInNewContext('(function(require,exports){'+js+'})',{fetch,crypto:globalThis.crypto,Uint8Array,AbortController,URL:LocalURL,Image:class{naturalWidth=20;naturalHeight=10;async decode(){}},window:{location:{origin:'https://stage.test'},addEventListener(){},removeEventListener(){}},setTimeout:()=>1,clearTimeout(){},encodeURIComponent})(n=>n==='react'?React:n==='react/jsx-runtime'?{jsx,jsxs:jsx,Fragment:'fragment'}:n==='lucide-react'?new Proxy({},{get:(_,k)=>k}):n.endsWith('.css')?{}:n==='../import-header'?require('./helpers/public-artist-loader.cjs')('app/manage/import-header.tsx'):n==='@/components/photo-lightbox'?{PhotoLightbox:()=>null}:(()=>{throw Error(n)})(),out);
 root=out.default;
 function render(){if(unmounted)return;index=0;rendered=root();for(const n of walk(rendered))if(n.type==='input'&&n.props.ref)n.props.ref.current={value:''};for(const e of effects)if(e?.dirty){e.dirty=false;e.cleanup?.();e.cleanup=e.fn();}}
 async function settle(){for(let i=0;i<8;i++){render();await new Promise(setImmediate);}render();}
 const find=p=>walk(rendered).find(p),button=name=>find(n=>n.type==='button'&&text(n).trim()===name),click=name=>{const n=button(name);assert.ok(n,'missing '+name);assert.equal(n.props.disabled,false,'disabled '+name);return n.props.onClick()};
 async function start(data=manifest()){queue.push(response(data));await settle();}
 async function choose(files=[file]){find(n=>n.type==='input').props.onChange({target:{files}});const deadline=Date.now()+3000;do{await settle();if(button('加入已选封面'))return;await new Promise(resolve=>setTimeout(resolve,1));}while(Date.now()<deadline);assert.fail('local file verification did not settle');}
 function unmount(){for(const e of effects)e?.cleanup?.();unmounted=true;}
 return{requests,queue,revoked,start,choose,click,settle,button,find,unmount,get allText(){return text(rendered)}};
}
test('empty production manifest is read-only and never claims ten candidates',async()=>{const h=harness();await h.start(manifest([]));assert.match(h.allText,/本批 0 张封面/);assert.match(h.allText,/无本批待加入/);assert.equal(h.button('加入已选封面').props.disabled,true);assert.equal(h.find(n=>n.type==='input').props.disabled,true);assert.equal(h.requests.length,1);});
test('matching uses bytes/hash rather than filename; raw original PUT requires subsequent GET verification',async()=>{const h=harness();await h.start();await h.choose();assert.match(h.allText,/已选择 1 张/);h.queue.push(response(manifest()),response({...base,status:'verified'}),response(manifest([{...base,status:'verified'}])));h.click('加入已选封面');await h.settle();assert.deepEqual(h.requests.map(r=>r.method||'GET'),['GET','GET','PUT','GET']);const put=h.requests[2];assert.equal(put.body,file);assert.equal(put.headers['Content-Type'],'application/octet-stream');assert.equal(put.redirect,'error');assert.match(h.allText,/本次已核验加入 1 张/);assert.equal(h.button('加入已选封面').props.disabled,true);assert.equal(h.find(n=>n.type==='img').props.style.objectFit,'contain');});
test('same filename wrong bytes and oversize files cannot join',async()=>{const h=harness();await h.start();let reads=0;await h.choose([{...file,arrayBuffer:async()=>new Uint8Array(bytes.length).buffer},{name:file.name,size:3000001,arrayBuffer:async()=>{reads++;return new ArrayBuffer(0)}}]);assert.match(h.allText,/已匹配 0 张/);assert.equal(reads,0);assert.equal(h.button('加入已选封面').props.disabled,true);});
test('external, path-normalized, duplicate-query, credential and extra-query upload targets fail closed',async()=>{for(const uploadUrl of ['https://evil.test/api/manage/posters?candidate=posterA&version=test-v1','/other/../api/manage/posters?candidate=posterA&version=test-v1','/api/manage/posters?candidate=posterA&version=test-v1&version=test-v1','https://user@stage.test/api/manage/posters?candidate=posterA&version=test-v1','/api/manage/posters?candidate=posterA&version=test-v1&extra=1']){const h=harness();await h.start(manifest([{...base,uploadUrl}]));assert.match(h.allText,/上传目标不符合/);assert.equal(h.button('加入已选封面').props.disabled,true);}});
test('unknown/conflict cannot be selected or uploaded; explicit status check restores missing eligibility',async()=>{for(const status of ['unknown','conflict']){const h=harness();await h.start(manifest([{...base,status}]));await h.choose();assert.equal(h.button('加入已选封面').props.disabled,true);h.queue.push(response(manifest()));h.click('核对当前状态');await h.settle();await h.choose();assert.equal(h.button('加入已选封面').props.disabled,false);}});
test('lost response stops queue, preserves selection, requires explicit GET and same original-byte retry',async()=>{const b={...base,candidateId:'posterB',uploadUrl:'/api/manage/posters?candidate=posterB&version='+version};const h=harness();await h.start(manifest([base,b]));await h.choose();h.queue.push(response(manifest([base,b])),()=>{throw Error('network outcome unknown')});h.click('加入已选封面');await h.settle();assert.equal(h.requests.filter(r=>r.method==='PUT').length,1);assert.match(h.allText,/已选择 1 张/);assert.equal(h.button('加入已选封面').props.disabled,true);h.queue.push(response(manifest()));h.click('核对当前状态');await h.settle();h.queue.push(response(manifest()),response({...base,status:'verified'}),response(manifest([{...base,status:'verified'}])));h.click('加入已选封面');await h.settle();assert.equal(h.requests.filter(r=>r.method==='PUT').length,2);assert.equal(h.requests.filter(r=>r.method==='PUT')[1].body,file);});
test('PUT verified without GET verification never counts completion',async()=>{const h=harness();await h.start();await h.choose();h.queue.push(response(manifest()),response({...base,status:'verified'}),response(manifest([{...base,status:'unknown'}])));h.click('加入已选封面');await h.settle();assert.doesNotMatch(h.allText,/本次已核验加入/);assert.match(h.allText,/已停止/);assert.equal(h.button('加入已选封面').props.disabled,true);});
test('quota and nonverified PUT halt without an automatic retry',async()=>{for(const failure of [response({...base,status:'missing',storageBlocked:true,message:'quota'}),response({...base,status:'conflict'}),response({message:'source changed'},409)]){const h=harness();await h.start();await h.choose();h.queue.push(response(manifest()),failure);h.click('加入已选封面');await h.settle();assert.equal(h.requests.filter(r=>r.method==='PUT').length,1);assert.equal(h.requests.length,3);assert.equal(h.button('加入已选封面').props.disabled,true);}});
test('double click starts one queue; unmount cancels request and ignores late status',async()=>{const h=harness();await h.start();await h.choose();let release;h.queue.push(()=>new Promise(r=>release=r));const click=h.button('加入已选封面').props.onClick;click();click();await h.settle();assert.equal(h.requests.length,2);h.unmount();assert.equal(h.requests[1].signal.aborted,true);release(response(manifest()));await h.settle();assert.equal(h.requests.filter(r=>r.method==='PUT').length,0);assert.deepEqual(h.revoked,['blob:synthetic-1']);});
test('replacing local selection releases old object URL and unmount releases current',async()=>{const h=harness();await h.start();await h.choose();await h.choose();assert.deepEqual(h.revoked,['blob:synthetic-1']);h.unmount();assert.deepEqual(h.revoked,['blob:synthetic-1','blob:synthetic-2']);});
test('already verified status on preflight is never reuploaded',async()=>{const h=harness();await h.start();await h.choose();h.queue.push(response(manifest([{...base,status:'verified'}])));h.click('加入已选封面');await h.settle();assert.equal(h.requests.filter(r=>r.method==='PUT').length,0);assert.match(h.allText,/无需重复上传/);});
test('oversized candidate batch and failed status reads keep writes disabled',async()=>{const h=harness();await h.start(manifest(Array.from({length:11},(_,i)=>({...base,candidateId:'p'+i,uploadUrl:'/api/manage/posters?candidate=p'+i+'&version='+version}))));assert.equal(h.button('加入已选封面').props.disabled,true);h.queue.push(response({message:'unavailable'},503));h.click('核对当前状态');await h.settle();assert.match(h.allText,/unavailable/);assert.equal(h.button('加入已选封面').props.disabled,true);});
test('two selected originals upload strictly serially with a GET between PUTs; first failure stops the second',async()=>{
 const bytesB=Buffer.from('different-poster'),fileB={name:'also-unrelated.jpg',size:bytesB.length,arrayBuffer:async()=>Uint8Array.from(bytesB).buffer},b={...base,candidateId:'posterB',sha256:crypto.createHash('sha256').update(bytesB).digest('hex'),byteLength:bytesB.length,uploadUrl:'/api/manage/posters?candidate=posterB&version='+version};
 for(const fail of [false,true]){const h=harness();await h.start(manifest([base,b]));await h.choose([file,fileB]);assert.match(h.allText,/已选择 2 张/);h.queue.push(response(manifest([base,b])));if(fail)h.queue.push(response({...base,status:'unknown'}));else h.queue.push(response({...base,status:'verified'}),response(manifest([{...base,status:'verified'},b])),response({...b,status:'verified'}),response(manifest([{...base,status:'verified'},{...b,status:'verified'}])));h.click('加入已选封面');await h.settle();assert.deepEqual(h.requests.map(r=>r.method||'GET'),fail?['GET','GET','PUT']:['GET','GET','PUT','GET','PUT','GET']);if(fail){assert.match(h.allText,/已选择 2 张/);assert.doesNotMatch(h.allText,/本次已核验加入/);}else assert.match(h.allText,/本次已核验加入 2 张/);}
});
test('explicit remaining quota gate stops before writing and changed manifest identity cannot reuse selection',async()=>{for(const next of [manifest([base],{budget:{...manifest().budget,accountRemainingBytes:0}}),manifest([base],{manifestVersion:'changed'})]){const h=harness();await h.start();await h.choose();h.queue.push(response(next));h.click('加入已选封面');await h.settle();assert.equal(h.requests.filter(r=>r.method==='PUT').length,0);assert.equal(h.button('加入已选封面').props.disabled,true);}});
test('a manual check cannot reuse a selected poster for a changed work, video, image or version',async()=>{
 for(const change of [{workId:'recOther'},{videoId:'aaaaaaaaaaa'},{width:99},{height:99},{mime:'image/png'},
   {sha256:'a'.repeat(64)},{byteLength:bytes.length+1},{version:'test-v2'}]){
  const h=harness();await h.start();await h.choose();
  const next=change.version??version;
  const candidate={...base,...change,uploadUrl:'/api/manage/posters?candidate=posterA&version='+next};
  h.queue.push(response(manifest([candidate],{manifestVersion:next})));
  h.click('核对当前状态');await h.settle();
  assert.equal(h.button('加入已选封面').props.disabled,true);
  assert.equal(h.find(node=>node.type==='img'),undefined);
  assert.deepEqual(h.revoked,['blob:synthetic-1']);
  assert.match(h.allText,/已选择 0 张/);
  assert.doesNotMatch(h.allText,/已保留本地选择|已重新核对当前状态/);
  assert.equal(h.requests.filter(r=>r.method==='PUT').length,0);
  h.unmount();assert.equal(h.revoked.length,1);
 }
});
test('an acknowledgement or readback from another video never confirms this poster',async()=>{
 for(const step of ['acknowledgement','readback']){
  for(const change of [{workId:'recOther'},{videoId:'aaaaaaaaaaa'},{width:99},{height:99},{mime:'image/png'}]){
   const h=harness();await h.start();await h.choose();
   const verified={...base,status:'verified'},other={...verified,...change};
   h.queue.push(response(manifest()),response(step==='acknowledgement'?other:verified),
    response(manifest([step==='readback'?other:verified])));
   h.click('加入已选封面');await h.settle();
   assert.equal(h.requests.filter(r=>r.method==='PUT').length,1);
   assert.equal(h.requests.length,step==='acknowledgement'?3:4);
   assert.match(h.allText,/还未全部完成/);
   assert.doesNotMatch(h.allText,/本次已核验加入/);
   assert.equal(h.button('加入已选封面').props.disabled,true);
  }
 }
});
test('a changed target releases just that selection and permits another explicit selection',async()=>{
 const bytesB=Buffer.from('second-synthetic-poster');
 const fileB={...file,size:bytesB.length,arrayBuffer:async()=>Uint8Array.from(bytesB).buffer};
 const b={...base,candidateId:'posterB',sha256:crypto.createHash('sha256').update(bytesB).digest('hex'),
   byteLength:bytesB.length,uploadUrl:'/api/manage/posters?candidate=posterB&version='+version};
 const h=harness();await h.start(manifest([base,b]));await h.choose([file,fileB]);
 const next={...base,videoId:'aaaaaaaaaaa'};
 h.queue.push(response(manifest([next,b])));
 h.click('核对当前状态');await h.settle();
 assert.match(h.allText,/已选择 1 张/);
 assert.deepEqual(h.revoked,['blob:synthetic-1']);
 assert.equal(h.find(node=>node.type==='img').props.src,'blob:synthetic-2');
 await h.choose();
 assert.match(h.allText,/已选择 2 张/);
 h.unmount();assert.deepEqual(h.revoked,['blob:synthetic-1','blob:synthetic-2','blob:synthetic-3']);
});
test('null, arrays and primitive JSON responses fail closed on initial reads and upload acknowledgements',async()=>{
 for(const body of [null,[],[base],'verified',42,true]){
  const read=harness();await read.start(body);assert.match(read.allText,/响应格式未确认/);assert.equal(read.button('加入已选封面').props.disabled,true);
  const upload=harness();await upload.start();await upload.choose();upload.queue.push(response(manifest()),response(body));upload.click('加入已选封面');await upload.settle();assert.match(upload.allText,/响应格式未确认/);assert.doesNotMatch(upload.allText,/本次已核验加入/);assert.equal(upload.requests.length,3);assert.equal(upload.button('加入已选封面').props.disabled,true);
 }
});
test('malformed error JSON and nonstring messages never escape typed fallback handling',async()=>{
 for(const body of [null,[],{message:null},{message:{nested:'unsafe'}},{message:['unsafe']},{}]){
  const h=harness();h.queue.push(response(body,503));await h.settle();assert.match(h.allText,/响应格式未确认|请求未完成/);assert.doesNotMatch(h.allText,/\[object Object\]|unsafe|Cannot read/);assert.equal(h.button('加入已选封面').props.disabled,true);
 }
 const h=harness();await h.start();await h.choose();h.queue.push(response(manifest()),response({...base,status:'unknown',message:{nested:'unsafe'}}));h.click('加入已选封面');await h.settle();assert.match(h.allText,/上传结果尚未确认/);assert.doesNotMatch(h.allText,/\[object Object\]|unsafe/);
});
