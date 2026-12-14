const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {assertWorkDrafts,currentDetail,turn,input,posts} = require('./helpers/current-work-detail.cjs');
function harness(){
 const prefix=fs.readFileSync(path.join(__dirname,'editor-flow.test.cjs'),'utf8').split('(async()=>{')[0].replace('export {Editor,WorkDetail};','export {Editor,WorkDetail,LoonaScoreInput};');
 return vm.runInNewContext('(function(require,__dirname){'+prefix+`
 return {settle,wp,find,walk,txt,requests,editor:()=>et,tree:()=>wt,renderWork:()=>w.render(wp),fail(){saveFailure={error:'EDIT_CONFLICT'};},score(props){return new Runner(exportsObj.LoonaScoreInput).render(props);}};
})`,{console,crypto:globalThis.crypto,URL,URLSearchParams,Date,AbortController,setTimeout,clearTimeout,setImmediate,structuredClone})(require,__dirname);
}
test('LOONA score control keeps null distinct from 0.0 and supports clear plus bounded decimal steps',()=>{
 const h=harness();let value=null;const render=()=>h.score({value,label:'表现分',disabled:false,onChange:v=>value=v});
 let t=render();assert.equal(h.find(t,n=>n.type==='input').props.value,'');assert.equal(h.find(t,n=>n.type==='input').props.step,'0.1');
 h.find(t,n=>n.props['aria-label']==='表现分增加 0.1').props.onClick();assert.equal(value,.1);
 t=render();h.find(t,n=>n.props['aria-label']==='表现分减少 0.1').props.onClick();assert.equal(value,0);
 t=render();assert.equal(h.find(t,n=>n.type==='input').props.value,'0.0');assert.equal(h.find(t,n=>n.props['aria-label']==='表现分减少 0.1').props.disabled,true);
 h.find(t,n=>n.props.className==='loona-score-clear').props.onClick();assert.equal(value,null);
 value=9.9;t=render();h.find(t,n=>n.props['aria-label']==='表现分增加 0.1').props.onClick();assert.equal(value,10);assert.equal(h.find(render(),n=>n.props['aria-label']==='表现分增加 0.1').props.disabled,true);
});
test('shared score precision preserves LOONA control and exact Butterfly image identity',async()=>{
 const h=currentDetail('recvxyOz5X7G95');
 await h.settle();
 assert.equal(input(h,'MV 分数').props.step,'0.1');
 const header=h.find(h.tree(),n=>n.props.className==='music-work-title');
 assert.equal(h.txt(h.find(header,n=>n.type==='h1')),'Butterfly');
 const release=h.find(h.tree(),n=>n.props.className==='loona-associated-release');
 assert.equal(h.find(release,n=>n.type==='img').props.src,'/artist/loona/approved-home/butterfly-album.jpg');
 assert.equal(h.player().props.videoId,'XEOCbFJjRw0');
 assert.equal(h.player().props.posterSrc,'/artist/mv-identity-20261025/covers/XEOCbFJjRw0.jpg');
 assert.equal(h.find(h.tree(),n=>n.props.table==='ratings').props.loona,true);

 // Keep the pre-registry fallback scoped to this one song.
 const fallback=harness();
 fallback.wp.work={...fallback.wp.work,id:'recvxyOz5X7G95',song:'Butterfly',groupIds:['recvxyEBDZJAXm']};
 assert.equal(fallback.find(fallback.renderWork(),n=>n.props.posterSrc).props.posterSrc,'/artist/loona/approved-home/butterfly.jpg');
 fallback.wp.work={...fallback.wp.work,song:'different work'};
 assert.equal(fallback.find(fallback.renderWork(),n=>n.props.posterSrc),undefined);
});
test('LOONA stage ticket uses actual metadata and retains MV/stage editor identity',async()=>{
 const h=currentDetail('recvxyOz5X7G95');
 await h.settle();
 const editor=()=>h.find(h.tree(),n=>n.props.table==='works');
 const mv=editor(), stage=h.wp.work.stage;
 await turn(h,'stage');
 const caption=h.find(h.tree(),n=>n.props.className==='video-caption');
 const source=h.find(h.tree(),n=>n.props.className==='stage-source');
 assert.ok(h.txt(caption).includes(stage.title));
 assert.ok(h.txt(source).includes(stage.channel));
 assert.equal(h.player().props.videoId,stage.videoId);
 assert.equal(h.player().props.title,stage.title);
 assert.equal(editor().key,mv.key);
 assert.equal(editor().props.stageVideoId,stage.videoId);
 h.wp.work={...h.wp.work,stage:{...stage,title:'Alternative programme title'}};
 const custom=h.find(h.renderWork(),n=>n.props.className==='video-caption');
 assert.match(h.txt(custom),/Alternative programme title/);
 assert.doesNotMatch(h.txt(custom),/EP\.607/);
 assert.equal(posts(h).length,0);
});
test('LOONA failed save keeps typed zero and draft; score widget never writes by itself',
  () => assertWorkDrafts('recvxyOz5X7G95'));
