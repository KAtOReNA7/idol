const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),path=require('node:path');
const cache={};function load(name){if(cache[name])return cache[name];const out={};cache[name]=out;const code=ts.transpileModule(fs.readFileSync('lib/idol/'+name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;vm.runInNewContext('(function(exports,require){'+code+'})',{crypto:require('node:crypto').webcrypto,URL,URLSearchParams})(out,s=>require('./helpers/timeline-dependency-loader.cjs').timelineDependency(s)??load(s==='./candidate/registry'?'candidate/registry':s==='./personal-insights/view-state'?'personal-insights/view-state':path.basename(s)));return out;}
const data=require('./library-fixture.cjs')(),{defaultFilters,newEntry,nextEntry,readEntry}=load('journey'),{matchesWorkScope,matchesWatch,makeWatchSequence,nextInSequence}=load('watch-sequence');
const filter=patch=>data.works.filter(w=>matchesWorkScope(w,{...defaultFilters(),...patch},data.groups));
test('an older list with a null records tab keeps its search, page, focus and scroll position',()=>{
 const url='/?view=works',entry=newEntry(url);
 entry.lists.works={...defaultFilters(),search:'Ginga',page:3,pageSize:24,limit:72};
 entry.scrollY=840;
 entry.libraryFocus='work-recDemoLibrary70';
 delete entry.listScroll.records;
 entry.lists.records=null;
 const recovered=readEntry({idolBrowse:entry},url);
 assert.equal(recovered.lists.works.search,'Ginga');
 assert.equal(recovered.lists.works.page,3);
 assert.equal(recovered.lists.works.pageSize,24);
 assert.equal(recovered.scrollY,840);
 assert.equal(recovered.libraryFocus,entry.libraryFocus);
 assert.equal(recovered.listScroll.records,0);
 assert.equal(recovered.lists.records.search,'');
 assert.equal(entry.lists.records,null);
});
test('obsolete list keys are ignored and malformed active filters fall back safely',()=>{
 const url='/?view=works',entry=newEntry(url);
 entry.lists.works.page=2;
 entry.lists.retired=null;
 entry.listScroll.retired=100;
 const recovered=readEntry({idolBrowse:entry},url);
 assert.equal(recovered.lists.works.page,2);
 assert.ok(!Object.hasOwn(recovered.lists,'retired'));
 assert.ok(!Object.hasOwn(recovered.listScroll,'retired'));
 for(const bad of [null,[],false,{},'invalid',{...defaultFilters(),page:0}]){
  assert.equal(readEntry({idolBrowse:{...entry,lists:{...entry.lists,works:bad}}},url),null);
 }
});
test('invalid history addresses are rejected before URL conversion and do not override the active location',()=>{
 const url='/?view=works&work=recDemoLibrary70',entry=newEntry(url);
 for(const patch of [
  {artistReturn:7},{artistReturn:{}},{artistReturn:'https://elsewhere.invalid/'},
  {work:{toString:null}},{member:[]},{groupId:{}},{nav:{toString:null}},
 ]){
  const state={idolBrowse:{...entry,route:{...entry.route,...patch}}};
  assert.equal(readEntry(state,url),null);
  const current=readEntry(state,url)??newEntry(url);
  assert.equal(current.route.work,'recDemoLibrary70');
 }
});
test('198 synthetic works preserve zero, null and all watch states without mutations',()=>{assert.equal(data.works.length,198);const before=JSON.stringify(data);for(const watch of ['all','watched','unwatched','unmarked'])filter({watch});assert.equal(JSON.stringify(data),before);assert.ok(data.works.every(w=>w.id.startsWith('recDemo')));});
test('search supports trimmed, mixed case, fullwidth and multiple words across fields',()=>{assert.equal(filter({search:'  ＬＩＢＲＡＲＹ   ＳＯＮＧ  000   studio  BABYMONSTER '}).length,1);assert.equal(filter({search:' \t\n '}).length,198);assert.equal(filter({search:'不存在的作品'}).length,0);assert.equal(filter({search:'synthetic title 179'})[0].id,'recDemoLibrary179');});
test('watch status never infers a rating or a watched flag from zero',()=>{assert.equal(matchesWatch({...data.works[0],score:0,watched:'未观看'},'unwatched'),true);assert.equal(filter({watch:'watched',queue:'unrated'}).length,1);assert.ok(filter({watch:'watched'}).some(w=>w.score===0));assert.ok(filter({watch:'unmarked'}).every(w=>w.watched===''));const w={...data.works[0],score:null,watched:'已观看'};assert.equal(matchesWorkScope(w,{...defaultFilters(),queue:'unrated',watch:'watched'},data.groups),true);});
test('search, group, generation, queue and watch intersect; sequence retains scope',()=>{const f={...defaultFilters(),search:'library studio',group:data.groups[0].id,generation:'测试分组',watch:'unwatched',queue:'tonight'};const rows=filter(f);assert.equal(rows.length,15);assert.equal(filter({...f,generation:'不存在'}).length,0);const seq=makeWatchSequence(rows,'测试队列',f);assert.equal(seq.filters.watch,'unwatched');assert.ok(nextInSequence(seq,rows[0].id,data));const changed=structuredClone(data);for(const w of changed.works)w.watched='已观看';assert.equal(nextInSequence(seq,rows[0].id,changed),null);});
test('history accepts old filters, validates watch/focus, and preserves expanded list state',()=>{const e=newEntry('/?view=works');e.lists.works={...defaultFilters(),search:'library',watch:'watched',limit:72};e.scrollY=1700;e.libraryFocus='work-recDemoLibrary70';assert.equal(readEntry({idolBrowse:e},'/?view=works').libraryFocus,e.libraryFocus);const detail=nextEntry(e,{work:'recDemoLibrary70'},'作品库');assert.equal(detail.lists.works.limit,72);assert.equal(detail.lists.works.watch,'watched');delete e.lists.works.watch;assert.ok(readEntry({idolBrowse:e},'/?view=works'));e.lists.works.watch='invalid';assert.equal(readEntry({idolBrowse:e},'/?view=works'),null);e.lists.works.watch='all';e.libraryFocus={};assert.equal(readEntry({idolBrowse:e},'/?view=works'),null);});
