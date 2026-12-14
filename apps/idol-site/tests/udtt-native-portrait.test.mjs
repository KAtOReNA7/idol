import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {webcrypto} from 'node:crypto';
import {prepareNativePortrait,preparePublicNativePortrait,withNativePortrait,validatePrivateViewer,createPrivateHelpers,createPrivateImageQueue,nativePortraitSourceAllowed} from '../lib/idol/design-review/sol15-runtime/private-images.mjs';
import {fixture} from './helpers/udtt-private-fixture.mjs';import {artist,render} from '../lib/idol/design-review/sol15-runtime/groups/udtt/index.js';
const id='recvxAPQCF66Sl',sha='b80720a772b8000518fad7d71e0b3c5867a8dbef7b4c2219dcaf2ec58dba8ca9',url='/api/media?table=members&record='+id+'&index=0',bytes=process.env.UDTT_NATIVE_ORIGINAL?fs.readFileSync(process.env.UDTT_NATIVE_ORIGINAL):null,requiresOriginal={skip:bytes?false:'Set UDTT_NATIVE_ORIGINAL to the independently verified original'};
const catalog=()=>({scope:{type:'artist',groupId:'rec28ldfRTiDPs'},groups:[{id:'rec28ldfRTiDPs'}],members:[{id,groupIds:['rec28ldfRTiDPs'],photo:{table:'members',recordId:id,fieldId:'fldTMEUgHF',index:0}}]});
function env(body=bytes,o={}){const timers=new Map(),calls=[],revoked=[],created=[];let seq=0;const scheduler={location:{origin:'https://same.test'},crypto:webcrypto,performance:{now:()=>0},setTimeout(fn){timers.set(++seq,fn);return seq;},clearTimeout(n){timers.delete(n);},URL:{createObjectURL(blob){created.push(blob);return 'blob:https://same.test/verified';},revokeObjectURL(x){revoked.push(x);}},async fetch(u,opts){calls.push({u,opts});const r=new Response(body,{status:o.status??200,headers:{'content-type':o.mime??'image/jpeg'}});Object.defineProperty(r,'url',{value:o.url??'https://same.test'+url});Object.defineProperty(r,'redirected',{value:!!o.redirected});return r;}};return {scheduler,timers,calls,revoked,created};}
const prepare=e=>prepareNativePortrait({catalog:catalog(),scheduler:e.scheduler});
// These rejection paths exercise the actual admission checks without an
// original. All original-dependent cases below retain their separate gate.
test('public portrait requests reject foreign identity, field and binding before any read',async()=>{
 const change=[
  c=>{c.scope.groupId='other';},
  c=>{c.members[0].id='other';},
  c=>{c.members[0].photo.recordId='other';},
  c=>{c.members[0].photo.fieldId='fldTMEUgHF';},
  c=>{c.members[0].photo.index=1;},
  c=>{delete c.members[0].photo.publicBinding;},
  c=>{c.members[0].photo.publicBinding='other';},
 ];
 for(const mutate of change){
  const c=catalog(),e=env(null);
  Object.assign(c.members[0].photo,{fieldId:'',publicBinding:'member-primary-v1'});
  mutate(c);
  await assert.rejects(preparePublicNativePortrait({catalog:c,scheduler:e.scheduler}),/原生照片未通过核验/);
  assert.equal(e.calls.length,0);
  assert.equal(e.created.length,0);
 }
});
test('both portrait bindings reject status, redirect, foreign URL, query and MIME before reading bytes',async()=>{
 for(const publicView of [false,true])for(const response of [
  {status:401},{redirected:true},{url:'https://other.invalid'+url},
  {url:'https://same.test'+url+'&other=1'},{mime:'text/html'},
 ]){
  const c=catalog(),e=env('invalid response',response);
  if(publicView)Object.assign(c.members[0].photo,{fieldId:'',publicBinding:'member-primary-v1'});
  const fetch=e.scheduler.fetch;
  let cancelled=0;
  e.scheduler.fetch=async(...args)=>{
   const result=await fetch(...args);
   const cancel=result.body.cancel.bind(result.body);
   result.body.cancel=()=>{cancelled++;return cancel();};
   result.body.getReader=()=>assert.fail('Rejected response body was read');
   return result;
  };
  const read=publicView?preparePublicNativePortrait:prepareNativePortrait;
  await assert.rejects(read({catalog:c,scheduler:e.scheduler}),/原生照片未通过核验/);
  assert.equal(cancelled,1);
  assert.deepEqual(e.calls.map(call=>call.u),[url]);
  assert.equal(e.calls[0].opts.credentials,'same-origin');
  assert.equal(e.calls[0].opts.redirect,'error');
  assert.equal(e.calls[0].opts.cache,'no-store');
  assert.equal(e.created.length,0);
  assert.equal(e.timers.size,0);
 }
});
test('short, oversized and same-length invalid payloads never receive a native image URL',async()=>{
 for(const length of [22100,22102,22101]){
  const e=env(Buffer.alloc(length));
  const digests=[];
  e.scheduler.crypto={subtle:{digest(algorithm,data){
   digests.push([algorithm,data.length]);
   return webcrypto.subtle.digest(algorithm,data);
  }}};
  await assert.rejects(prepare(e),/原生照片未通过核验/);
  assert.deepEqual(digests,length===22101?[['SHA-256',22101]]:[]);
  assert.equal(e.created.length,0);
  assert.equal(e.timers.size,0);
 }
});
test('artist remount waits for a pending native read and abandons cancelled waiters',async()=>{
 const e=env();let requests=0,release;
 e.scheduler.fetch=()=>{requests++;return new Promise((_,reject)=>{release=reject;});};
 const previous=prepare(e);
 const controller=new AbortController();
 const read=signal=>prepareNativePortrait({catalog:catalog(),scheduler:e.scheduler,signal,waitForPrevious:true});
 const cancelled=read(controller.signal),replacement=read();
 controller.abort();
 await assert.rejects(cancelled);
 assert.equal(requests,1);
 release(Error('previous read ended'));
 await assert.rejects(previous);
 await Promise.resolve();
 assert.equal(requests,2);
 release(Error('second read ended'));
 await assert.rejects(replacement);
 assert.equal(e.timers.size,0);
});
test('exact catalog identity rejects 9 foreign/malformed bindings before network',async()=>{for(const mutate of [c=>c.members.push(c.members[0]),c=>c.members[0].id='foreign',c=>c.scope.groupId='foreign',c=>c.members[0].groupIds=[],c=>c.members[0].photo.index=1,c=>c.members[0].photo.table='ratings',c=>c.members[0].photo.fieldId='wrong',c=>c.members[0].photo.recordId='foreign',c=>c.members[0].photo=null]){const e=env(),c=catalog();mutate(c);await assert.rejects(prepareNativePortrait({catalog:c,scheduler:e.scheduler}));assert.equal(e.calls.length,0);}});
test('legacy validator unchanged and forged native proof rejected',()=>{const v=fixture();v.entries[0].readUrl=url;assert.throws(()=>validatePrivateViewer(v));assert.throws(()=>withNativePortrait(validatePrivateViewer(fixture()),{}));});
test('exact GET and immutable v3; only member display switches640x800 and historical source',requiresOriginal,async()=>{const e=env(),before=JSON.stringify(artist),legacy=validatePrivateViewer(fixture()),binding=await prepare(e),refs=withNativePortrait(legacy,binding),h=createPrivateHelpers(refs);assert.deepEqual(e.calls.map(c=>c.u),[url]);assert.equal(e.calls[0].opts.redirect,'error');assert.equal(e.calls[0].opts.credentials,'same-origin');assert.equal(e.created.length,1);for(const row of refs.entries)if(row.assetId!=='udtt-woojung')assert.strictEqual(row,legacy.entries.find(x=>x.assetId===row.assetId));assert.equal(legacy.entries.find(x=>x.assetId==='udtt-woojung').width,200);const display=h.memberPresentation(artist.members.find(m=>m.id===id));assert.deepEqual([display.image.width,display.image.height,display.image.sha256],[640,800,sha]);const html=render({route:{slug:'udtt',page:'member',key:id,query:new URLSearchParams()},helpers:h});assert.match(html,/ud-historical-photo/);assert.doesNotMatch(html,/ud-catalog-photo/);assert.match(html,/非 v3 图片清单/);assert.equal(JSON.stringify(artist),before);const identity={slug:'udtt',groupId:'rec28ldfRTiDPs',entityType:'member',entityId:id,sourceUrl:display.image.sourceUrl};assert.equal(nativePortraitSourceAllowed(binding,identity),true);assert.equal(nativePortraitSourceAllowed(binding,{...identity,entityId:'foreign'}),false);assert.equal(nativePortraitSourceAllowed(binding,{...identity,sourceUrl:'https://evil.test'}),false);binding.destroy();binding.destroy();assert.equal(e.revoked.length,1);assert.throws(()=>withNativePortrait(legacy,binding));});
test('401/redirect/extra query/MIME/wrongSHA/short/oversize reject without Blob',requiresOriginal,async()=>{for(const [b,o] of [[bytes,{status:401}],[bytes,{redirected:true}],[bytes,{url:'https://evil.test'+url}],[bytes,{url:'https://same.test'+url+'&x=1'}],[bytes,{mime:'text/html'}],[Buffer.alloc(22101),{}],[bytes.subarray(1),{}],[Buffer.concat([bytes,Buffer.from([0])]),{}]]){const e=env(b,o);await assert.rejects(prepare(e));assert.equal(e.created.length,0);}});
test('abort and20s timeout keep cross-mount lease until actual promise settles',async()=>{for(const timeout of [false,true]){const e=env();let reject,requestSignal;e.scheduler.fetch=(u,o)=>{requestSignal=o.signal;return new Promise((a,b)=>{reject=b;});};const controller=new AbortController(),p=prepareNativePortrait({catalog:catalog(),scheduler:e.scheduler,signal:controller.signal});if(timeout)[...e.timers.values()][0]();else controller.abort();assert.equal(requestSignal.aborted,true);await assert.rejects(prepare(e));reject(Error('settled'));await assert.rejects(p);assert.equal(e.created.length,0);e.scheduler.fetch=async()=>{throw Error('new request reached');};await assert.rejects(prepare(e),/new request reached/);}});
class Node extends EventTarget{constructor(){super();this.attrs=new Map();this.naturalWidth=640;this.naturalHeight=800;this.decode=()=>Promise.resolve();}setAttribute(k,v){this.attrs.set(k,String(v));}getAttribute(k){return this.attrs.get(k)??null;}hasAttribute(k){return this.attrs.has(k);}removeAttribute(k){this.attrs.delete(k);}get attributes(){return [...this.attrs].map(([name,value])=>({name,value}));}}
async function queue(){const e=env(),binding=await prepare(e),refs=withNativePortrait(validatePrivateViewer(fixture()),binding),node=new Node();node.setAttribute('data-private-asset-id','udtt-woojung');node.setAttribute('data-private-sha256',sha);const q=createPrivateImageQueue({references:refs,parking:{append(){}},scheduler:e.scheduler});q.attach({querySelectorAll:()=>[node]});return {...e,binding,refs,node,q};}
test('active IMG survives host destroy; Blob revoked only on settle; remount blocked',requiresOriginal,async()=>{const h=await queue();h.q.destroy();h.binding.destroy();assert.equal(h.revoked.length,0);await assert.rejects(prepare(h));h.node.dispatchEvent(new Event('load'));assert.equal(h.revoked.length,1);});
test('natural dimensions mismatch fails without old/static fallback',requiresOriginal,async()=>{const h=await queue();h.node.naturalWidth=200;h.node.dispatchEvent(new Event('load'));for(let i=0;i<5;i++)await Promise.resolve();assert.equal(h.q.report().entries.find(e=>e.assetId==='udtt-woojung').error,'decoded-dimensions-mismatch');assert.match(h.node.getAttribute('src'),/^blob:/);h.q.destroy();h.binding.destroy();assert.equal(h.revoked.length,1);});
test('viewer close retains native lease and Blob until pending viewer IMG settles',requiresOriginal,async()=>{const h=await queue();h.node.dispatchEvent(new Event('load'));for(let i=0;i<5;i++)await Promise.resolve();const image=new Node(),entry=h.refs.entries.find(e=>e.assetId==='udtt-woojung');let callbacks=0;const cancel=h.q.requestViewer(image,{src:entry.readUrl,privateAssetId:entry.assetId,sha256:entry.sha256,width:640,height:800},{onLoad:()=>callbacks++,onError:()=>callbacks++});cancel();h.q.destroy();h.binding.destroy();assert.equal(h.revoked.length,0);image.dispatchEvent(new Event('error'));assert.equal(h.revoked.length,1);assert.equal(callbacks,0);});
test('abort during SHA digest creates no Blob and releases only after digest settles',requiresOriginal,async()=>{const e=env();let finish;e.scheduler.crypto={subtle:{digest:()=>new Promise(resolve=>{finish=resolve;})}};const controller=new AbortController(),p=prepareNativePortrait({catalog:catalog(),scheduler:e.scheduler,signal:controller.signal});while(!finish)await new Promise(r=>setImmediate(r));controller.abort();await assert.rejects(prepare(e));finish(await webcrypto.subtle.digest('SHA-256',bytes));await assert.rejects(p);assert.equal(e.created.length,0);});

// Exercises real createMediaViewer, not only direct queue calls. Explicit model DOM, not browser layout.
import {createMediaViewer} from '../lib/idol/design-review/sol15-runtime/shared/media-viewer.js';
import {createScope} from '../lib/idol/design-review/sol15-runtime/shared/lifecycle.js';
import {documentFor,rootFor} from './media-viewer-upstream/runtime-dom-harness.mjs';
async function actualViewer(){
 const e=env(),binding=await prepare(e),refs=withNativePortrait(validatePrivateViewer(fixture()),binding),doc=documentFor(),win=Object.assign(new EventTarget(),e.scheduler),frames=new Map();let next=0;
 Object.assign(win,{innerWidth:1440,innerHeight:900,requestAnimationFrame(fn){frames.set(++next,fn);return next;},cancelAnimationFrame(n){frames.delete(n);},getComputedStyle:()=>({overflow:'visible'})});doc.defaultView=win;
 const created=[],originalCreate=doc.createElement.bind(doc);doc.createElement=tag=>{const n=originalCreate(tag);n.nodeType=1;n.getBoundingClientRect=()=>({left:0,top:0,width:640,height:n.tagName==='H2'?24:40,right:640,bottom:40});if(tag==='img'){created.push(n);n.naturalWidth=640;n.naturalHeight=800;n.decode=()=>Promise.resolve();}return n;};
 const root=rootFor(doc);root.getBoundingClientRect=()=>({left:0,top:0,width:900,height:800,right:900,bottom:800});const opener=doc.createElement('button');root.append(opener);
 const q=createPrivateImageQueue({references:refs,parking:doc.createElement('div'),scheduler:e.scheduler}),h=createPrivateHelpers(refs,(image,asset,callbacks)=>q.requestViewer(image,asset,callbacks)),display=h.memberPresentation(artist.members.find(m=>m.id===id)),asset=h.resolveMediaAsset(display.image),scope=createScope({scheduler:win});
 const viewer=createMediaViewer({root,scope,asset,title:'陆雨婷',entityKey:null,imageTransport:h.mediaImageTransport});return {...e,binding,refs,q,h,asset,scope,viewer,root,opener,created,doc};
}
test('native viewer descriptor cannot be forged and generic blob URL remains rejected',requiresOriginal,async()=>{const h=await actualViewer();assert.equal(h.asset.src,url);assert.equal(h.h.safeUrl('blob:https://same.test/verified'),null);assert.throws(()=>h.h.mediaImageTransport(new Node(),{...h.asset},{onLoad(){},onError(){}}));assert.throws(()=>h.h.mediaImageTransport(new Node(),{...h.asset,src:url+'&extra=1'},{onLoad(){},onError(){}}));h.scope.destroy();h.q.destroy();h.binding.destroy();});
test('actual viewer opens640x800 through verified Blob, closes/restores focus, reopens without GET',requiresOriginal,async()=>{const h=await actualViewer();assert.equal(h.viewer.open(h.opener).status,'opened');const first=h.created[0];assert.ok(first);assert.match(first.getAttribute('src'),/^blob:/);assert.equal(first.getAttribute('width'),'640');assert.equal(first.getAttribute('height'),'800');first.dispatchEvent(new Event('load'));for(let i=0;i<6;i++)await Promise.resolve();assert.equal(h.calls.length,1);h.viewer.close();assert.equal(h.doc.activeElement,h.opener);assert.equal(h.viewer.open(h.opener).status,'opened');const second=h.created[1];assert.equal(second.getAttribute('src'),first.getAttribute('src'));assert.equal(h.calls.length,1);h.scope.destroy();h.q.destroy();h.binding.destroy();assert.equal(h.revoked.length,0);second.dispatchEvent(new Event('error'));assert.equal(h.revoked.length,1);assert.equal(h.viewer.dialog,null);});
test('actual viewer error is visible and keyboard Escape restores opener focus',requiresOriginal,async()=>{const h=await actualViewer();h.viewer.open(h.opener);const dialog=h.viewer.dialog;h.created[0].dispatchEvent(new Event('error'));assert.equal(h.created[0].hidden,true);assert.equal(dialog.querySelector('[role="status"]').getAttribute('aria-hidden'),'false');const event=new Event('keydown',{cancelable:true});Object.defineProperty(event,'key',{value:'Escape'});dialog.dispatchEvent(event);assert.equal(h.viewer.dialog,null);assert.equal(h.doc.activeElement,h.opener);h.q.destroy();h.binding.destroy();h.scope.destroy();});

import {actionIdentity} from '../lib/idol/design-review/sol15-runtime/shared/identity.js';
test('member dialog controls resolve member identity, never a work-key masquerade',requiresOriginal,async()=>{const h=await actualViewer();const opened=h.viewer.open(h.opener);opened.dialog.setAttribute('data-member-id',id);assert.equal(opened.dialog.hasAttribute('data-work-key'),false);const close=opened.dialog.querySelector('[data-action="media-preview-close"]');assert.equal(actionIdentity(close,{artist,route:{page:'member',key:id,query:new URLSearchParams()}}).entityId,id);h.scope.destroy();h.q.destroy();h.binding.destroy();h.created[0].dispatchEvent(new Event('error'));});
test('all five member descriptors retain their exact tuple; only verified native portrait differs',requiresOriginal,async()=>{const h=await actualViewer();for(const member of artist.members){const display=h.h.memberPresentation(member),asset=h.h.resolveMediaAsset(display.image);assert.ok(asset.privateAssetId);if(member.id===id){assert.deepEqual([asset.width,asset.height],[640,800]);assert.equal(asset.src,url);}else{assert.deepEqual([asset.width,asset.height,asset.sha256],[member.image.width,member.image.height,member.image.sha256]);assert.match(asset.src,/^\/api\/editorial-assets\?/);}}h.scope.destroy();h.q.destroy();h.binding.destroy();});

test('waiting presentation uses real loading/decoding/loaded/failed queue states and cancellation never fabricates loaded',requiresOriginal,async()=>{
 const h=await queue();h.node.setAttribute('alt','陆雨婷历史成员照片');
 assert.equal(h.node.getAttribute('data-private-image-state'),'loading');
 const waiting=new Node(),entry=h.refs.entries.find(e=>e.assetId==='udtt-woojung');let callbacks=0;
 const cancel=h.q.requestViewer(waiting,{src:entry.readUrl,privateAssetId:entry.assetId,sha256:entry.sha256,width:640,height:800},{onLoad:()=>callbacks++,onError:()=>callbacks++});
 assert.equal(waiting.hasAttribute('src'),false);cancel();
 h.node.dispatchEvent(new Event('load'));assert.equal(h.node.getAttribute('data-private-image-state'),'decoding');
 for(let i=0;i<6;i++)await Promise.resolve();assert.equal(h.node.getAttribute('data-private-image-state'),'loaded');
 assert.equal(waiting.hasAttribute('src'),false);assert.equal(callbacks,0);assert.equal(h.node.getAttribute('alt'),'陆雨婷历史成员照片');h.q.destroy();h.binding.destroy();
 const f=await queue();f.node.setAttribute('alt','陆雨婷历史成员照片');f.node.dispatchEvent(new Event('error'));
 assert.equal(f.node.getAttribute('data-private-image-state'),'failed');assert.equal(f.node.getAttribute('data-private-image-error'),'img-error');assert.match(f.node.getAttribute('title'),/加载失败/);assert.equal(f.node.getAttribute('alt'),'陆雨婷历史成员照片');f.q.destroy();f.binding.destroy();
});
