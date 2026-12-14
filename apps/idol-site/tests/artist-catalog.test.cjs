const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),vm=require('node:vm');
class AppError extends Error{constructor(code,message,status){super(message);Object.assign(this,{code,status});}}
const cache={};function load(file){if(cache[file])return cache[file];const out={};cache[file]=out;const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;vm.runInNewContext('(function(require,exports){'+js+'})',{URL,URLSearchParams})(n=>require('./helpers/timeline-dependency-loader.cjs').timelineDependency(n)??(n==='./feishu'?{AppError}:load('lib/idol/'+n.slice(2)+'.ts')),out);return out;}
const {requestedArtist,projectArtistCatalog}=load('lib/idol/artist-catalog.ts'),{groupCollection}=load('lib/idol/group-detail.ts'),{memberWorks,memberWorkSummary}=load('lib/idol/member-works.ts');
const group='rec28ldfRTiBON';
const w=(id,groupIds,score)=>({id,groupIds,score,stageScore:null,song:id,name:id,version:'',videoType:'官方MV',releaseDate:'2026-01-01',officialTitle:id,watched:'未观看',url:'https://youtube.com/watch?v=abcdefghijk',stage:{scoreBinding:{videoId:'abcdefghijk'}},note:'private:'+id});
const r=(id,memberIds,workIds,score,stylingScore)=>({id,memberIds,workIds,score,stylingScore,photo:null,note:'note:'+id,memory:'memory:'+id,recognition:''});
function sample(){return {mode:'live',capturedAt:'source time',loadedAt:'read time',warning:null,cache:{source:'live',refreshRecommended:false},groups:[{id:group},{id:'recOld'},{id:'recOther'},{id:'recUnrelated'}],members:[{id:'recM',groupIds:[group,'recOld']},{id:'recPeer',groupIds:[group]},{id:'recGuest',groupIds:['recOther']},{id:'recUnrelated',groupIds:['recUnrelated']}],works:[w('recGroup',[group],0),w('recSolo',['recOld'],null),w('recCollab',['recOther'],8),w('recHidden',['recUnrelated'],9)],ratings:[r('recR1',['recM'],['recGroup'],0,8),r('recR2',['recM'],['recSolo'],8,null),r('recR3',['recM','recGuest'],['recCollab'],9,9),r('recR4',['recGuest'],['recGroup'],3,4),r('recUnrelated',['recUnrelated'],['recHidden'],10,10)],counts:{groups:4,members:4,works:4,ratings:5,ratedWorks:3,scoreSum:17}};}
const plain=x=>JSON.parse(JSON.stringify(x));

test('public collaboration projection retains exact credited guest members without creating ratings',()=>{
 const d=sample(),id='rec28ldfRTrLNM';d.works.push({...w(id,[group],null),url:'https://www.youtube.com/watch?v=jGvihirVVQg'});
 d.members.push({id:'recvxBx4sC03ue',groupIds:['recOther']},{id:'recvxBx4sCxpTo',groupIds:['recOther']});
 const before=JSON.stringify(d),x=projectArtistCatalog(d,group);
 assert.ok(x.members.some(m=>m.id==='recvxBx4sC03ue'));assert.ok(x.members.some(m=>m.id==='recvxBx4sCxpTo'));
 assert.equal(x.ratings.some(r=>r.workIds.includes(id)),false);assert.equal(x.counts.ratings,4);assert.equal(JSON.stringify(d),before);
 d.works.at(-1).url='https://www.youtube.com/watch?v=abcdefghijk';const changed=projectArtistCatalog(d,group);
 assert.equal(changed.members.some(m=>m.id==='recvxBx4sC03ue'),false);
});
test('artist query permits only published slugs and never accepts arbitrary IDs or duplicate scope',()=>{assert.equal(requestedArtist(new URLSearchParams()),null);assert.equal(requestedArtist(new URLSearchParams('artist=illit')),group);for(const p of ['artist=','artist=rec28ldfRTiBON','artist=other','artist=__proto__','artist=constructor','artist=toString','artist=illit&artist=babymonster','artist=https://evil.test'])assert.throws(()=>requestedArtist(new URLSearchParams(p)),e=>e.status===400);});
test('artist projection retains cross-group personal works, full row values and original order',()=>{const d=sample(),before=JSON.stringify(d),x=projectArtistCatalog(d,group);assert.deepEqual(x.works.map(w=>w.id),['recGroup','recSolo','recCollab']);assert.deepEqual(x.members.map(m=>m.id),['recM','recPeer','recGuest']);assert.deepEqual(x.groups.map(g=>g.id),[group,'recOld','recOther']);assert.equal(x.ratings.length,4);for(const row of x.works)assert.strictEqual(row,d.works.find(w=>w.id===row.id));for(const row of x.ratings)assert.strictEqual(row,d.ratings.find(r=>r.id===row.id));assert.equal(JSON.stringify(d),before);assert.equal(x.capturedAt,d.capturedAt);assert.equal(x.loadedAt,d.loadedAt);assert.equal(x.cache,d.cache);});
test('roster members personal calculations are equal before and after narrow response',()=>{const d=sample(),x=projectArtistCatalog(d,group);for(const m of d.members.filter(m=>m.groupIds.includes(group))){assert.deepEqual(plain(memberWorks(x,m.id)),plain(memberWorks(d,m.id)));assert.deepEqual(plain(memberWorkSummary(memberWorks(x,m.id))),plain(memberWorkSummary(memberWorks(d,m.id))));}assert.deepEqual(plain(groupCollection(x,d.groups[0])),plain(groupCollection(d,d.groups[0])));});
test('zero remains scored, null stays unscored, scoped counts cannot claim global coverage',()=>{const x=projectArtistCatalog(sample(),group);assert.equal(x.scope.type,'artist');assert.equal(x.scope.groupId,group);assert.equal(x.counts.works,3);assert.equal(x.counts.ratedWorks,2);assert.equal(x.counts.scoreSum,8);assert.equal(x.works[0].score,0);assert.equal(x.works[1].score,null);assert.throws(()=>projectArtistCatalog(sample(),'recMissing'),e=>e.status===404);});
test('owner check and source fence precede response projection; refresh and full catalog untouched',()=>{
 const source=fs.readFileSync('app/api/catalog/route.ts','utf8').replace(/\s+/g,'');
 const ordered=['awaitownerForRequest()','requestedArtist(params)','withNativeCatalog(user.userId,force,',
  'awaitpersonalMvRatingsForOwner(user.userId,control,result,work?.id)','awaitgetReadableCatalog(user.userId,force)',
  'awaitassertSourceUnchanged(user.userId,native.state)','artist?projectArtistCatalog(result,artist,personal?.entries):work?projectWorkCatalog(result,work,personal?.entries):result'];
 let previous=-1;
 for(const call of ordered){
  const position=source.indexOf(call);
  assert.ok(position>previous,call);
  previous=position;
 }
 assert.ok(source.includes('if(!browserView)returnjson(scoped)'));
 assert.doesNotMatch(fs.readFileSync('lib/idol/artist-catalog.ts','utf8'),/INSERT |UPDATE |DELETE |localStorage|sessionStorage|fetch\(/);
 assert.match(fs.readFileSync('app/page.tsx','utf8'),/read\(workCatalogUrl/);
 assert.equal(require('./helpers/shared-journal-dependency-loader.cjs').sharedJournalDependency('@/lib/idol/work-catalog-request').workCatalogUrl,'/api/catalog?shape=display-v1');
 assert.match(fs.readFileSync('components/artist-sample.tsx','utf8'),/useArtistCollectionCatalog\('babymonster',timelineOptions\)/);
 assert.match(fs.readFileSync('components/illit-artist.tsx','utf8'),/readArtistCatalog\('illit', controller\.signal\)/);
});
test('version navigation never exposes links outside the final artist projection or mutates shared catalog',()=>{const d=sample();d.works[0].versionDisplay={tags:['韩语'],links:[{workId:'recSolo',title:'solo',labels:['其他语种'],categories:['其他版本']},{workId:'recHidden',title:'outside scope',labels:['混音版'],categories:['其他版本']}]};d.works[1].versionDisplay={tags:[],links:[{workId:'recHidden',title:'outside scope',labels:['混音版'],categories:['其他版本']}]};const before=JSON.stringify(d),x=projectArtistCatalog(d,group);assert.deepEqual(x.works[0].versionDisplay.links.map(link=>link.workId),['recSolo']);assert.equal(x.works[1].versionDisplay,undefined);assert.equal(JSON.stringify(d),before);assert.equal(x.works[0].score,d.works[0].score);assert.equal(x.works[0].stage,d.works[0].stage)});
