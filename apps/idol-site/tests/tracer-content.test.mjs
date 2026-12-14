import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import {createHash} from 'node:crypto';import {build} from 'esbuild';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)));
const design=read('data/tracer-native-design.json'),content=read('data/tracer-artist.json'),editorial=read('data/tracer-review-editorial.json');
const compiled=await build({stdin:{contents:"export {tracerOriginalPhoto as original} from './lib/idol/tracer-photos';export {tracerNativeBinding as binding} from './lib/idol/candidate/tracer-native';export {safeArtistReturn as safe} from './lib/idol/artist-navigation';export {approvedVideoPoster as poster} from './lib/idol/approved-video-poster';",resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs',logLevel:'silent'});
const m={exports:{}};vm.runInNewContext(compiled.outputFiles[0].text,{module:m,exports:m.exports,URL,URLSearchParams});const {original,binding,safe,poster}=m.exports;
test('shared member portraits require both the verified member and TRACER group',async()=>{const r=await build({stdin:{contents:"export {tracerMemberPortrait} from './lib/idol/tracer-photos';",resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs',logLevel:'silent'});const compiledModule={exports:{}};vm.runInNewContext(r.outputFiles[0].text,{module: compiledModule,exports:compiledModule.exports});const get=compiledModule.exports.tracerMemberPortrait;for(const member of design.members){assert.equal(get({id:member.id,groupIds:[editorial.group.id]}).image,content.portraits[member.id].image);assert.equal(get({id:member.id,groupIds:['recOther']}),null);}assert.equal(get({id:'recOther',groupIds:[editorial.group.id]}),null);});
test('originals remain byte-identical and all member images retain explicit identity evidence',()=>{const assets=read('data/tracer-review-assets.json').assets;for(const a of assets){const b=fs.readFileSync(new URL('../public'+a.url,import.meta.url));assert.equal(b.length,a.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),a.sha256);}assert.equal(design.members.length,4);for(const person of design.members){const a=assets.find(a=>a.url===original(content.portraits[person.id].image));assert.equal(a.recordId,person.id);assert.ok(a.identityProof);assert.ok(assets.some(a=>a.url===person.profileCard&&a.recordId===person.id));}assert.equal(original('/artist/other.jpg'),'/artist/other.jpg');});
test('one release stays separate from performance and band-live publication dates',()=>{assert.equal(design.releases.length,1);assert.equal(design.releases[0].date,'2024-11-05');assert.deepEqual(design.releases[0].tracks,['365','365 (Inst.)']);assert.equal(design.works.find(v=>v.videoId==='924WxkHMdxU').date,'2025-01-06');assert.equal(design.works.find(v=>v.videoId==='vno_QqLrhK0').date,'2024-12-27');assert.deepEqual(design.events.map(e=>e.date),[...design.events.map(e=>e.date)].sort());assert.equal(editorial.works.length,1);assert.ok(!editorial.works.some(w=>w.id==='rec28ldfRTrHrQ'));});
test('native handoffs bind record, group and exact video; zero differs from no score',()=>{
 const archive=read('data/tracer-video-posters.json').entries;
 const covers=read('data/mv-public-media.json').covers;
 for(const video of design.works){
  const base=editorial.works[0], view=video.type.toLowerCase();
  const work={...base,groupIds:[editorial.group.id],score:0,stageScore:0,stage:{...base.stage,
   scoreBinding:{videoId:base.stage.videoId,initializedAt:'2026-01-01T00:00:00Z',initialScore:null}}};
  assert.equal(binding(video,[work]).score,0);
  assert.equal(binding(video,[{...work,score:null,stageScore:null}]).score,null);
  assert.equal(binding({...video,videoId:'wrongVideo1'},[work]),null);
  assert.equal(binding(video,[{...work,groupIds:['recOther']}]),null);
  if(view==='stage'){
   const invalid=binding(video,[{...work,stage:{...work.stage,scoreBinding:null}}]);
   assert.equal(invalid.score,null);
   assert.equal(invalid.scoreBindingValid,false);
  }
  const sameVideo=entry=>entry.workId===video.id&&entry.videoId===video.videoId;
  const retained=archive.find(entry=>sameVideo(entry)&&entry.view===view);
  assert.equal(retained.src,video.preview);
  const current=view==='mv'?covers.find(sameVideo):retained;
  assert.equal(poster(video.id,video.videoId,view).src,current.src);
  assert.ok(fs.statSync(new URL('../public'+current.src,import.meta.url)).size>0);
  assert.equal(poster(video.id,'wrongVideo1',view),null);
  assert.equal(poster('wrongWork',video.videoId,view),null);
  assert.equal(poster(video.id,video.videoId,view==='stage'?'mv':'stage'),null);
 }
});
test('safe return keeps exact search and entity, rejecting cross-version or unknown identities',()=>{for(const v of design.works){const u='/artists/tracer?section=works&q=365&format='+v.type.toLowerCase()+'&media='+v.key;assert.equal(safe(u),u);}for(const p of design.members){const u='/artists/tracer?section=members&member='+p.id+'&q='+encodeURIComponent(p.cnName);assert.equal(safe(u),u);}for(const u of ['/artists/tracer?section=works&release=unknown','/artists/tracer?section=works&format=stage&media=365-performance','/artists/tracer?section=members&member=recOther','https://other.invalid/artists/tracer','/artists/tracer?section=works&release=365&format=mv'])assert.equal(safe(u),null);});
