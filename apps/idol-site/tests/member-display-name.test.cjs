const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const out={};vm.runInNewContext('(function(exports){'+ts.transpileModule(fs.readFileSync('lib/idol/member-display-name.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText+'})') (out);
const members=JSON.parse(fs.readFileSync('data/snapshot.json')).tables.members.records.map(r=>({id:r.recordId,name:r.fields.fldkWtH5Dl||'',stageName:r.fields.fld1jPwSAP||'',cnName:r.fields.fld3ZUEOW4||'',groupIds:(r.fields.fld6bhQOdO||[]).map(g=>g.recordId)}));
test('existing Chinese names are visible first and footnotes are display-only',()=>{const m=members.find(m=>m.stageName==='YEJI'),before=JSON.stringify(m);assert.equal(out.memberDisplayName(m),'黄礼志 · YEJI');assert.equal(JSON.stringify(m),before);assert.equal(out.cleanChineseName('春奈（艺名音译）'),'春奈');assert.equal(out.cleanChineseName('丁夏妍（音译；本名为丁하연）'),'丁夏妍');assert.equal(out.cleanChineseName('Pirada Bunraksa（中文本名未核）'),'');assert.equal(out.cleanChineseName('Pirada Bunraksa（中文本名未核） '),'');assert.equal(out.cleanChineseName('金某（别名）'),'金某（别名）');});
test('known identity mapping never leaks across repeated stage names or wrong groups',()=>{const m={id:'recSynthetic',name:'TEST',stageName:'TEST',cnName:'',groupIds:['recGroup']};out.reviewedChineseNames.recSynthetic={name:'测试',stageName:'TEST',groupIds:['recGroup'],source:'fixture'};assert.equal(out.memberDisplayName(m),'测试 · TEST');assert.equal(out.memberDisplayName({...m,id:'recOther'}),'TEST');assert.equal(out.memberDisplayName({...m,stageName:'OTHER'}),'OTHER');assert.equal(out.memberDisplayName({...m,groupIds:['recOther']}),'TEST');delete out.reviewedChineseNames.recSynthetic;});
const {parse}=require('next/dist/compiled/node-html-parser');
const {registry,nativeSlugs,artistCatalog,renderArtist,bundlePages}=require('./fixtures/current-artist-pages.cjs');
const load=require('./helpers/public-artist-loader.cjs');
const {indexMemberNames,matchingMembers}=load('lib/idol/member-index.ts');
const {defaultFilters}=load('lib/idol/journey.ts');
const {members:tracer}=require('../data/tracer-native-design.json');
const {members:geenius}=require('../data/geenius-native-design.json');
const {mountAstra}=require('./helpers/timeline-production-renderers.cjs');
const normalize=s=>s.toLowerCase().replace(/[\s\-.’'·]/g,'');

function nativePages(slug){
 if(slug==='udtt'){
  const {render}=require('../lib/idol/design-review/sol15-runtime/groups/udtt/index.js');
  const {helpers}=require('../lib/idol/design-review/sol15-runtime/model.mjs');
  const page=(page,key=null)=>parse(render({route:{slug,page,key,query:new URLSearchParams()},helpers}));
  const directory=page('members');
  return {link:id=>directory.querySelector('a[href="#/udtt/member/'+id+'"]'),detail:id=>page('member',id)};
 }
 const runtime={...load('lib/idol/izna-runtime/runtime.mjs'),...load('lib/idol/'+slug+'-runtime/'+slug+'.mjs')};
 const design=require('../data/'+slug+'-editorial.json');
 const page=route=>parse(mountAstra(runtime,slug,design,route));
 const directory=page('#/members');
 return {link:id=>directory.querySelector('a[href^="#/person/'+id+'?"]'),detail:id=>page('#/person/'+id)};
}

test('all 51 rosters and member pages keep Chinese and stage names searchable by the same ID',async()=>{
 const snapshot=require('../data/snapshot.json');
 const {projectCatalog,projectBrowserCatalog}=bundlePages();
 const all=projectBrowserCatalog(projectCatalog(snapshot.tables,'snapshot',snapshot.capturedAt));
 const index=indexMemberNames(all.members,all.groups);
 const missing=[],ids=new Set();
 let profiles=0;
 for(const group of registry){
  const {slug,groupId}=group, data=artistCatalog(group);
  const native=nativeSlugs.has(slug)?nativePages(slug):null;
  const route=async member=>parse(await renderArtist(group,{section:'members',...(member?{member}:{})},data));
  const directory=native?null:await route();
  const roster=data.members.filter(m=>m.groupIds.includes(groupId)||m.formerGroupIds?.includes(groupId));
  assert.ok(roster.length,slug);
  const cards=directory?.querySelectorAll('[data-artist-member-trigger],[data-wooah-link-trigger^="member:"]')??[];
  const key=card=>card.getAttribute('data-artist-member-trigger')??card.getAttribute('data-wooah-link-trigger').slice(7);
  if(!native)assert.ok(cards.length,slug);
  for(const card of cards)assert.ok(roster.some(m=>m.id===key(card)),slug+' links to a foreign member');
  for(const member of roster){
   const {id,stageName}=member;
   // The two editorial rosters have reviewed short names or different Chinese transliterations.
   const editorial=slug==='tracer'?tracer:slug==='geenius'?geenius:null;
   const name=editorial?editorial.find(row=>row.id===id).cnName:out.memberChineseName(member);
   const page=native?native.detail(id):await route(id);
   if(!native){
    const identity=page.querySelector('[data-member-module="identity"]');
    assert.equal(identity.closest('[data-member-id]')?.getAttribute('data-member-id'),id,slug+' / '+id);
   }
   const text=(page.querySelector('main')??page).text;
   assert.ok(text.includes(name),slug+' / '+name);
   assert.ok(normalize(text).includes(normalize(stageName)),slug+' / '+stageName);
   const entries=native?[native.link(id)]:cards.filter(card=>key(card)===id);
   // Some former members live under a separate historical roster.
   if(entries.length){
    const labels=entries.map(card=>card.parentNode.text).join(' ');
    assert.ok(labels.includes(name),slug+' roster / '+name);
    assert.ok(normalize(labels).includes(normalize(stageName)),slug+' roster / '+stageName);
   }
   for(const search of [name,stageName]){
    if(!matchingMembers(index,{...defaultFilters(),search}).some(row=>row.id===id))missing.push([slug,id,search]);
   }
   profiles++;
   ids.add(id);
  }
 }
 assert.equal(registry.length,51);
 assert.equal(profiles,338);
 assert.equal(ids.size,331); // Seven identities have a second group history.
 assert.deepEqual(missing,[]);
});

test('TRACER roster spellings retain old search terms without leaking into another identity',()=>{
 const group=registry.find(g=>g.slug==='tracer');
 const data=artistCatalog(group);
 const hits=(member,search)=>matchingMembers(indexMemberNames([member],data.groups),{...defaultFilters(),search});
 const sharedNames=['熙珍','素恩','恩菲','世正'];
 assert.equal(tracer.length,4);
 for(const [i,person] of tracer.entries()){
  const member=data.members.find(row=>row.id===person.id);
  const before=structuredClone(member);
  assert.equal(out.memberChineseName(member),sharedNames[i]);
  for(const term of [person.cnName,person.stageName,sharedNames[i]]){
   assert.deepEqual(hits(member,term).map(m=>m.id),[person.id]);
  }
  for(const change of [{id:'foreign'},{stageName:'Other'},{groupIds:['another-group']}]){
   assert.deepEqual(hits({...member,...change},person.cnName),[]);
  }
  assert.deepEqual(member,before);
 }
});

test('all 338 archived member identities across 51 groups have a Chinese display name',()=>{assert.equal(members.length,338);for(const m of members){const before=JSON.stringify(m),cn=out.memberChineseName(m);assert.match(cn,/[\u3400-\u9fff]/,m.id+' '+m.name);assert.ok(!/音译|本名未核|转写/.test(cn),m.name);assert.ok(out.memberDisplayName(m).startsWith(cn));assert.equal(JSON.stringify(m),before);}const groups=JSON.parse(fs.readFileSync('data/snapshot.json')).tables.groups.records;assert.equal(groups.length,51);});
test('every reviewed fallback has exact stable identity and recorded provenance',()=>{const evidence=JSON.parse(fs.readFileSync('data/member-chinese-name-evidence.json')).entries;assert.equal(evidence.length,123);assert.equal(new Set(evidence.map(r=>r.memberId)).size,evidence.length);for(const e of evidence){const m=members.find(m=>m.id===e.memberId);assert.ok(m);assert.equal(m.stageName,e.stageName);assert.deepEqual(m.groupIds,e.groupIds);assert.ok(e.sourceUrls.every(u=>/^https:\/\//.test(u)));assert.equal(out.memberChineseName(m),e.displayName);assert.ok(e.reason);}});
test('unlinked archived member uses exact record label and never crosses groups or same stage names',()=>{const m=members.find(m=>m.id==='recvxBx4sCcESJ');assert.deepEqual(m.groupIds,[]);assert.equal(out.memberChineseName(m),'裴珠泫');assert.equal(out.memberChineseName({...m,name:'OTHER · IRENE'}),'');assert.equal(out.memberChineseName({...m,groupIds:['recOther']}),'');assert.equal(out.memberChineseName({...m,id:'recOther'}),'');const jisoo=members.find(m=>m.id==='recvxBx4sC03ue');assert.ok(out.memberChineseName(jisoo));assert.equal(out.memberChineseName({...jisoo,name:'BLACKPINK · JISOO'}),'');});
