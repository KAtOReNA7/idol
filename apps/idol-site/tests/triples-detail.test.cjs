const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {assertWorkDrafts,currentDetail,turn,input,posts} = require('./helpers/current-work-detail.cjs');
function harness(){
 const prefix=fs.readFileSync(path.join(__dirname,'editor-flow.test.cjs'),'utf8').split('(async()=>{')[0].replace('export {Editor,WorkDetail};','export {Editor,WorkDetail,LoonaScoreInput,triplesDetailMedia};');
 return vm.runInNewContext('(function(require,__dirname){'+prefix+`
 return {settle,wp,find,walk,txt,requests,editor:()=>et,tree:()=>wt,renderWork:()=>w.render(wp),media:exportsObj.triplesDetailMedia,fail(){saveFailure={error:'EDIT_CONFLICT'};}};
})`,{console,crypto:globalThis.crypto,URL,URLSearchParams,Date,AbortController,setTimeout,clearTimeout,setImmediate,structuredClone})(require,__dirname);
}
const original={id:'rec28ldfRTrCjG',groupIds:['rec28ldfRTiCtw'],url:'https://www.youtube.com/watch?v=2tda_TCjz8w'};
test('tripleS exact record and URL identity gates approved media; stage identity is separate',()=>{
 const h=harness();const stage={videoId:'y2Zx2JpmUU8',url:'https://www.youtube.com/watch?v=y2Zx2JpmUU8'};
 const m=h.media({...original,stage});assert.match(m.poster,/mv-girls-never-die.jpg$/);assert.match(m.releaseCover,/release-assemble24.jpg$/);assert.match(m.stagePoster,/stage-girls-never-die-mcountdown-843.jpg$/);
 assert.equal(h.media({...original,id:'girls-never-die'}),null);assert.equal(h.media({...original,url:'https://www.youtube.com/watch?v=OTHER'}),null);assert.equal(h.media({...original,groupIds:[]}),null);
 assert.equal(h.media({...original,stage:{...stage,videoId:'different'}}).stagePoster,undefined);
 assert.equal(h.media({...original,stage:{...stage,clip:{startSeconds:10,endSeconds:20}}}).stagePoster,undefined);
 assert.equal(m.publicationDate,'2024-05-08');
});
test('tripleS scope opts into decimal editor and never adds a research lineup',async()=>{
 const h=currentDetail(original.id);
 await h.settle();
 const header=h.find(h.tree(),n=>n.props.className==='music-work-title');
 assert.equal(h.txt(h.find(header,n=>n.type==='h1')),'Girls Never Die');
 assert.equal(h.find(h.tree(),n=>n.props.table==='ratings').props.triples,true);
 assert.equal(input(h,'MV 分数').props.step,'0.1');
 const cards=()=>h.walk(h.tree()).filter(({node})=>node.props.className==='cast-card');
 assert.deepEqual(Array.from(cards(),({node})=>node.props['data-native-score-record']),[h.wp.data.ratings[0].id]);
 await turn(h,'stage');
 assert.equal(h.find(h.tree(),n=>n.props.className==='section cast-section').props.hidden,true);
 assert.equal(input(h,'作品整体舞台分').props.step,'0.1');
 assert.equal(posts(h).length,0);
});
test('tripleS typed zero survives failed save, and MV/stage keep the same editor',
  () => assertWorkDrafts(original.id));
test('tripleS header and release navigation use the guarded artist route callback',()=>{
 const {groupArtistUrl,safeArtistReturn}=require('./helpers/public-artist-loader.cjs')('lib/idol/artist-navigation.ts');
 const h=currentDetail(original.id);
 let target;
 h.wp.onArtistNavigate=url=>{target=safeArtistReturn(url);};
 h.wp.onGroup=id=>h.wp.onArtistNavigate(groupArtistUrl(id));
 const t=h.renderWork();
 const header=h.find(t,n=>n.props.className==='music-work-title');
 const group=h.find(header,n=>n.type?.name==='GroupLinks');
 h.find(group.type(group.props),n=>n.type==='button').props.onClick();
 assert.equal(target,'/artists/triples');
 const release=h.find(t,n=>n.props.className==='triples-associated-release');
 h.find(release,n=>n.type==='button').props.onClick();
 assert.equal(target,'/artists/triples?section=works&release=assemble24');
 const page=fs.readFileSync('app/page.tsx','utf8');
 assert.match(page,/onArtistNavigate=\{journey.leaveTo\}/);
 assert.match(page,/function openGroup\(.+?groupArtistUrl\(id\).+?journey\.leaveTo\(artist\)/);
 assert.equal(posts(h).length,0);
});
