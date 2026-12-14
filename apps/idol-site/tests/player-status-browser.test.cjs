'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {buildSync}=require('esbuild');
const {createElement:h}=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {parseHTML}=require('linkedom');
const {buildCases,buildAlternativeCases}=require('./browser/player-status-cases.cjs');
const {startPlayerStatus}=require('./browser/player-status-server.cjs');
const {compose,ratio,overlaps,outside,labelInfo}=require('./browser/player-status-measure.cjs');
const {isolate,sourceFor}=require('./browser/player-status-media.cjs');

test('the text actually assigned to every accent background reaches 4.5:1',()=>{
  const css=fs.readFileSync('app/work-theme-tokens.css','utf8');
  const rgb=hex=>Buffer.from(hex.length===4?[...hex.slice(1)].map(c=>c+c).join(''):hex.slice(1),'hex');
  const themes=require('../data/work-theme-tokens.json').groups;
  assert.equal(themes.length,51);
  for(const group of themes){
    const line=css.split('\n').find(row=>row.includes('data-work-theme="'+group.slug+'"'));
    const fg=line.match(/--work-on-accent:(#[\da-f]+);/i)[1];
    assert.ok(ratio([...rgb(fg)],[...rgb(group.accent)])>=4.5,group.slug+' '+fg+' on '+group.accent);
  }
});

function publicWorkComponents(){
  const bundle=buildSync({stdin:{contents:[
    "export {WorkDetail} from './components/catalog/work-detail';",
    "export {PublicAccessProvider} from './components/public-access';",
    "export {applyReviewedWorkMetadata} from './lib/idol/reviewed-work-metadata';",
    "export {workExperience} from './lib/idol/work-experience';",
    "export {workPlayback} from './lib/idol/work-playback';",
  ].join('\n'),resolveDir:process.cwd()},bundle:true,write:false,format:'cjs',platform:'node',jsx:'automatic',
    external:['react','react/*','react-dom','react-dom/*'],metafile:true,loader:{'.css':'empty'}});
  assert.ok(!Object.keys(bundle.metafile.inputs).some(file=>/snapshot|native-reader|feishu/.test(file)));
  const mod={exports:{}};
  vm.compileFunction(bundle.outputFiles[0].text,['module','exports','require'])(mod,mod.exports,require);
  return mod.exports;
}
const {WorkDetail,PublicAccessProvider,applyReviewedWorkMetadata,workExperience,workPlayback}=publicWorkComponents();
test('real WorkDetail opens 51 MV and 50 full stage examples plus two DRIP views with no player mounted',()=>{
  const mv=buildCases('mv'),stage=buildCases('stage');
  assert.equal(mv.length,52);
  assert.equal(stage.length,51);
  assert.deepEqual(mv.filter(item=>!stage.some(s=>s.key===item.key)).map(row=>row.slug),['witchx']);
  const providers=new Set();
  for(const item of mv.concat(stage)){
    const {view,slug,group,key}=item;
    const work=applyReviewedWorkMetadata(item.work);
    const clip=view==='stage'?work.stage.videoId:item.videoId;
    assert.ok(group.name&&work.name&&work.id&&clip,slug);
    assert.doesNotMatch(JSON.stringify(item),/Gz_yRl6703c|rec28ldfRTrLku|BILLIONAIRE/i);
    assert.deepEqual([work.note,work.watched,work.score,work.stageScore],['','',null,null]);
    const data={mode:'live',groups:[group],members:[],works:[work],ratings:[]};
    assert.equal(workExperience(data,{work:work.id}).slug,slug);
    const page=h(PublicAccessProvider,{canEdit:false},h(WorkDetail,{work,data,initialView:view}));
    const {document}=parseHTML(renderToStaticMarkup(page));
    const panel=document.querySelector('#work-video-panel');
    assert.equal(panel.getAttribute('aria-labelledby'),view+'-tab');
    assert.equal(panel.querySelectorAll('.video-stage .video-play').length,1,key);
    assert.equal(document.querySelector('iframe,video,audio,.video-reload,.video-cover-retry'),null,key);
    const cover=panel.querySelector('.video-stage img')?.getAttribute('src');
    // UDTT and VCHA retain historical stage poster paths. Only compare the
    // reference here. No poster bytes, old design files or viewer are served.
    if(view==='stage'&&['udtt','vcha'].includes(slug))assert.match(cover,/^\/design-review\/sol15\//);
    else assert.ok(cover?.startsWith('/artist/'),key);
    if(view==='mv')assert.equal(cover,item.poster,key);
    const provider=workPlayback(work.id,clip,view,work.stage)?.label??'YouTube';
    if(view==='mv')providers.add(provider);
    if(provider!=='YouTube')assert.ok(panel.querySelector('.video-play').textContent.includes(provider));
  }
  assert.deepEqual([...providers].sort(),['OK Video','RUTUBE','Vimeo','YouTube','官方 X'].sort());
});

test('two isolated dialog pages retain the original primary videos and a single distinct read-only viewer',()=>{
  const samples=buildAlternativeCases();
  assert.deepEqual(samples.map(({view,work,alternative,videoId})=>[view,work.id,view==='mv'?videoId:work.stage.videoId,alternative]),[
    ['mv','recvxyH5pzrXIE','ZO-runC5VTM','HvGql8HwOIM'],
    ['stage','recvxyOz5XHEju','y4Tr8LE5yV4','7XhRd6cVIyI'],
  ]);
  for(const {view,work:original,group} of samples){
    const work=applyReviewedWorkMetadata(original);
    const data={mode:'live',groups:[group],members:[],works:[work],ratings:[]};
    const page=h(PublicAccessProvider,{canEdit:false},h(WorkDetail,{work,data,initialView:view}));
    const {document}=parseHTML(renderToStaticMarkup(page));
    assert.equal(document.querySelectorAll('dialog').length,1);
    const dialog=document.querySelector('dialog.alternative-viewer');
    assert.ok(dialog.previousElementSibling.matches('button[aria-haspopup="dialog"]'));
    assert.match(dialog.textContent,view==='mv'?/STONE MUSIC · 仅供观看/:/KBS WORLD TV · 仅供观看/);
    assert.equal(document.querySelectorAll('input,textarea,form,iframe,audio,video,dialog[open]').length,0);
    assert.deepEqual([work.note,work.watched,work.score,work.stageScore],['','',null,null]);
  }
});

test('JSX interception only localizes the media src and keeps the same player and callbacks on retry',()=>{
  for(const tag of ['iframe','img']){
    const remote='https://example.invalid/player?v=same&clip=4';
    const original={src:remote,onError(){},ref(){},title:'测试',className:'content'};
    const props=isolate(tag,original);
    const local=new URL(props.src,'http://127.0.0.1:9000');
    assert.equal(local.origin,'http://127.0.0.1:9000');
    assert.equal(sourceFor({src:local.href}),remote);
    assert.equal(isolate(tag,original).src,props.src);
    assert.notEqual(isolate(tag,{...original,src:remote+'0'}).src,props.src);
    assert.deepEqual({...props,src:remote},original);
    assert.equal(isolate('button',original),original);
  }
});

test('status measurements flag pale inherited text, opacity, collisions and an unnamed retry object',()=>{
  const white=[255,255,255],ink=[62,41,70],pink=[250,234,242];
  assert.equal(ratio(white,pink).toFixed(2),'1.16');
  assert.equal(ratio([217,212,223],pink).toFixed(2),'1.26');
  assert.equal(ratio(ink,pink).toFixed(2),'11.25');
  assert.equal(ratio(white,[0,0,0]),21);
  const layers=[{bg:[0,0,0,.5],opacity:.5},{bg:white}];
  const mixed=compose([0,0,0],layers);
  assert.deepEqual(mixed.fg,[128,128,128]);
  assert.deepEqual(mixed.bg,[191,191,191]);
  assert.ok(mixed.ratio<4.5);
  const rect={left:0,right:100,top:0,bottom:40};
  assert.ok(outside({...rect,right:102},rect));
  assert.ok(!outside({...rect,right:100.4},rect));
  assert.ok(!overlaps(rect,{...rect,left:100}));
  assert.ok(overlaps(rect,{...rect,left:94}));
  assert.equal(labelInfo('重试','cover','歌曲').objectNamed,false);
  assert.equal(labelInfo('重试封面','cover','歌曲').objectNamed,true);
  assert.equal(labelInfo('重新加载视频','reload','歌曲').objectNamed,true);
  assert.equal(labelInfo('播放舞台视频','play','歌曲').objectNamed,true);
  assert.equal(labelInfo('重新加载《歌曲》视频','reload','歌曲').songNamed,true);
});

test('anonymous read-only host isolates broken covers and empty frames, loading the required styles for every theme',async t=>{
  const {origin,server}=await startPlayerStatus();
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  assert.equal(server.address().address,'127.0.0.1');
  const get=url=>fetch(origin+url,{redirect:'error'});
  const root=await get('/');
  assert.match(root.headers.get('content-security-policy'),/connect-src 'self'/);
  const index=await root.text();
  for(const view of ['mv','stage']){
    const list=buildCases(view);
    const keys=list.map(r=>r.key).filter(key=>key!=='drip');
    assert.ok(index.includes('data-'+view+'="'+keys.join(',')+'"'));
    for(const item of list){
      const page=await (await get('/'+view+'/'+item.key)).text();
      assert.ok(page.includes('href="'+item.css+'"')&&page.includes(item.videoId));
      assert.match(page,/connect-src 'none'.*frame-src 'self'.*media-src 'none'/);
      assert.doesNotMatch(page,/Gz_yRl6703c|BILLIONAIRE/i);
      if(view==='mv'){
        const text=await (await get(item.css)).text();
        assert.equal(text,fs.readFileSync(path.join(__dirname,'../app',item.css),'utf8'));
      }
    }
  }
  assert.match(await (await get('/player-status-app.js')).text(),/runPlayerStatus/);
  assert.match(await (await get('/player-status-app.css')).text(),/video-cover-retry/);
  assert.match(await (await get('/player-status-runner.js')).text(),/runPlayerStatus/);
  assert.match(await (await get('/player-status-alternative.js')).text(),/requestClose/);
  for(const route of ['/alternative','/alternative/mv?manual','/alternative/stage?manual']){
    const page=await (await get(route)).text();
    assert.match(page,/connect-src 'none'.*frame-src 'self'.*media-src 'none'/);
    const {document}=parseHTML(page);
    const samples=JSON.parse(document.querySelector('#samples').textContent);
    assert.deepEqual(samples,buildAlternativeCases().filter(row=>route==='/alternative'||route.includes('/'+row.view+'?')));
    assert.match(page,/src="\/player-status-alternative\.js"/);
    assert.equal(document.querySelectorAll('#focus-probe').length,1);
  }
  const blank=await get('/__player/blank?id=0');
  assert.doesNotMatch(await blank.text(),/script|iframe|video|<img|http:/);
  const broken=await get('/__player/broken.jpg?id=0');
  assert.match(broken.headers.get('content-type'),/image\/jpeg/);
  assert.equal(await broken.text(),'invalid local image');
  for(const url of ['/api/save','/api/media','/api/catalog','/api/editorial-assets/viewer',
    '/design-review/sol15/assets/blocked.jpg','/data/snapshot.json','/stage/witchx','/mv/unknown','/alternative/other']){
    assert.equal((await get(url)).status,404);
  }
  assert.equal((await fetch(origin+'/api/save',{method:'POST',body:'{}'})).status,405);
});

// Only exercise the orchestration, without claiming any browser measurements.
async function plan(search,failOne=false){
  const source=fs.readFileSync(path.join(__dirname,'browser/player-status-runner.js'),'utf8');
  const dataset=Object.fromEntries(['mv','stage'].map(view=>[view,buildCases(view).map(t=>t.key).filter(k=>k!=='drip').join(',')]));
  const results={},output={dataset};
  let removed=0;
  const section={replaceChildren(frame){
    const [,view,file]=frame.src.split('/'),key=file.split('?')[0];
    frame.contentWindow={runPlayerStatus(){return {view,key,width:frame.width,complete:true,states:[]};}};
    queueMicrotask(()=>failOne&&removed===0?frame.onerror():frame.onload());
  }};
  const document={querySelector:key=>({output,'#results':results,section})[key],createElement:()=>({remove(){removed++;}})};
  await vm.runInNewContext('(async()=>{'+source+'\n})()',{document,location:{search},URLSearchParams,setTimeout,clearTimeout});
  const report=JSON.parse(results.textContent);
  assert.equal(removed,report.runs.length);
  return report;
}
test('the three widths account for every selected page and a failed row leaves the next case runnable',async()=>{
  const mv=await plan(''),stage=await plan('?view=stage'),both=await plan('?view=all',true);
  assert.deepEqual([mv.total,stage.total,both.total,both.completed,both.failed],[153,150,303,302,1]);
  assert.deepEqual(Object.keys(mv.widths),['320','390','1440']);
  assert.equal((await plan('?theme=drip&width=390')).total,1);
  assert.equal((await plan('?theme=witchx&view=stage')).status,'failed');
});
