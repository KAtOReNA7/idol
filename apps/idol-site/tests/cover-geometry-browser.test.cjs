'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const test=require('node:test');
const {parseHTML}=require('linkedom');
const {rect,project,sourceGeometry,roundedArea,normalizedRadii,measure,checkOverlap}=require('./browser/cover-geometry-measure.cjs');
const {buildPlan,coverFile}=require('./browser/cover-geometry-cases.cjs');
const {startCoverGeometry}=require('./browser/cover-geometry-server.cjs');
const {createResults,distribution,stats}=require('./browser/cover-geometry-results.cjs');
const {readBatch,compare}=require('./browser/cover-geometry-compare.cjs');

test('letterboxing, CSS cover cropping and reviewed encoded-border removal keep separate pixel denominators',()=>{
  const input={width:1600,height:900,content:rect(20,30,400,300),clip:rect(20,30,400,300)};
  const contain=project({...input,fit:'contain'});
  assert.deepEqual(contain.visible,rect(20,67.5,400,225));
  assert.equal(contain.layoutCrop,0);
  assert.equal(contain.sourceInset,0);
  const cover=project({...input,fit:'cover',position:'0% 50%'});
  assert.deepEqual(cover.visible,input.content);
  assert.equal(cover.painted.x,20);
  assert.ok(Math.abs(cover.layoutCrop-.25)<1e-6);
  const framed=project({...input,fit:'cover',viewBox:'inset(5%)'});
  assert.deepEqual(framed.source,rect(80,45,1440,810));
  assert.ok(Math.abs(framed.sourceInset-.19)<1e-6);
  assert.ok(Math.abs(framed.layoutCrop-.25)<1e-6);
  const clipped=project({...input,fit:'contain',clip:rect(20,30,200,300)});
  assert.equal(clipped.visible.w,200);
  assert.equal(clipped.layoutCrop,.5);
  assert.throws(()=>project({...input,fit:'cover',viewBox:'circle(100%)'}),/选区/);
});

test('four independent insets preserve the reviewed rectangle and expose any additional layout crop in original pixels',()=>{
  const bounds=rect(0,0,320,180);
  const input={width:1600,height:900,content:bounds,clip:bounds,fit:'contain',viewBox:'inset(9px 3% 27px 2%)'};
  const crop={x:32,y:9,width:1520,height:864};
  const edges={top:9,right:48,bottom:27,left:32};
  const zero={top:0,right:0,bottom:0,left:0};
  const contained=sourceGeometry(project(input),1600,900,crop);
  assert.deepEqual(contained.sourceRect,crop);
  assert.deepEqual(contained.effectiveSource,crop);
  assert.deepEqual(contained.sourceInsets,edges);
  assert.deepEqual(contained.effectiveInsets,edges);
  assert.deepEqual(contained.cropCheck,{expected:edges,sourceDelta:zero,effectiveDelta:zero});
  const cut=sourceGeometry(project({...input,fit:'fill',clip:rect(80,45,160,90)}),1600,900,crop);
  assert.deepEqual(cut.sourceRect,crop);
  assert.deepEqual(cut.effectiveSource,{x:412,y:225,width:760,height:432});
  assert.deepEqual(cut.effectiveInsets,{top:225,right:428,bottom:243,left:412});
  assert.deepEqual(cut.cropCheck.sourceDelta,zero);
  assert.deepEqual(cut.cropCheck.effectiveDelta,{top:216,right:380,bottom:216,left:380});
  const right=sourceGeometry(project({...input,fit:'cover',content:rect(0,0,240,180),viewBox:'none',position:'100% 50%'}),1600,900);
  assert.deepEqual(right.effectiveSource,{x:400,y:0,width:1200,height:900});
});

test('reviewed cover crops including one-pixel asymmetric margins survive percentage serialization',()=>{
  const covers=require('../data/runtime/mv-public-covers.json').filter(row=>row.sourceCrop&&row.videoId!=='Gz_yRl6703c');
  let unequalX=0,unequalY=0;
  for(const {width,height,sourceCrop:expected} of covers){
    const {x,y,width:w,height:h}=expected;
    const right=width-x-w,bottom=height-y-h;
    if(x!==right)unequalX++;
    if(y!==bottom)unequalY++;
    const percentages=[y/height,right/width,bottom/height,x/width].map(value=>(100*value).toFixed(7)+'%');
    const viewBox='inset('+percentages.join(' ')+')';
    const content=rect(0,0,321,182);
    const result=sourceGeometry(project({width,height,viewBox,content,clip:content,fit:'contain'}),width,height,expected);
    assert.deepEqual(result.sourceRect,expected);
    assert.deepEqual(result.effectiveSource,expected);
    assert.deepEqual(result.sourceInsets,{top:y,right,bottom,left:x});
  }
  assert.ok(unequalX&&unequalY);
});

test('overlap checks use unrounded area, ignore zero, and keep legacy readings and medians intact',()=>{
  const rows=[0,.0001,.021,.9996,1,1.5].map((overlapRaw,i)=>({
    workId:'rec'+i,view:'mv',width:320,clientWidth:320,issues:[],button:{hitCenter:true,clickable:true,keyboard:true},
    asset:{kind:'local'},image:{area:100,overlapRaw,overlap:Math.round(overlapRaw*1000)/1000,
      overlapPct:overlapRaw,atCenter:false,hot:{allSame:true}},
  }));
  for(const row of rows){checkOverlap(row);checkOverlap(row);}
  assert.deepEqual(rows.map(r=>r.issues),[[],[],[],[],['cover-overlap'],['cover-overlap']]);
  const result=stats(rows);
  assert.equal(result.subpixelOverlap,3);
  assert.equal(result.materialOverlap,2);
  assert.equal(result.overlap,4);
  assert.equal(result.issues,2);
  assert.equal(result.allNine,6);
  assert.equal(result.center,0);
  const legacy=structuredClone(rows[5]);
  delete legacy.image.overlapRaw;
  legacy.issues=[];
  const after={...rows[2],workId:legacy.workId};
  const comparison=compare({rows:[legacy]},{rows:[after]});
  assert.equal(comparison.before.materialOverlap,1);
  assert.equal(comparison.after.subpixelOverlap,1);
  assert.equal(comparison.matched.removed,0);
  assert.equal(comparison.matched.materialRemoved,1);
  assert.equal(comparison.matched.materialAdded,0);
  assert.deepEqual(legacy.issues,[]);
  assert.equal(distribution([10,2,6,4]).median,5);
  assert.equal(distribution([.002,.001]).median,.002);
  assert.equal(distribution([1,9,4]).median,4);
  assert.equal(distribution([]),null);
});

test('a round control covers a disc, excluding its corners, and a touching lower edge covers zero pixels',()=>{
  const shape=b=>({box:b,corners:normalizedRadii(b,Array(4).fill('999px'))});
  const image=rect(0,0,400,225);
  const center=shape(rect(150,62.5,100,100));
  assert.ok(Math.abs(roundedArea(image,[center])-Math.PI*2500)<.2);
  assert.ok(Math.abs(roundedArea(image,[shape(rect(150,175,100,100))])-Math.PI*1250)<.2);
  assert.equal(roundedArea(image,[shape(rect(150,225,100,100))]),0);
});

test('a transparent image hit extension never counts as the visible play control',t=>{
  const css={objectFit:'cover',objectPosition:'50% 50%',objectViewBox:'none',backgroundImage:'none',backgroundColor:'rgb(32,32,32)'};
  for(const side of ['Top','Right','Bottom','Left']){
    css['border'+side+'Width']='0px';
    css['padding'+side]='0px';
  }
  for(const pos of ['TopLeft','TopRight','BottomLeft','BottomRight'])css['border'+pos+'Radius']='0px';
  const element=(x,y,width,height)=>({getBoundingClientRect:()=>({x,y,width,height}),getClientRects:()=>[{}],checkVisibility:()=>true});
  const stage=element(0,0,320,180),img={...stage,naturalWidth:1280,naturalHeight:720};
  const control={...element(90,180,140,44),tabIndex:0,matches:()=>false,closest:()=>null,getAttribute:()=>null,
    focus(){document.activeElement=this;},blur(){document.activeElement=null;},
    cloneNode:()=>({textContent:'播放视频',querySelectorAll:()=>[]})};
  const fake={document:{documentElement:{clientWidth:320,scrollWidth:320},elementFromPoint:()=>({closest:()=>control})},
    innerWidth:320,innerHeight:700,getComputedStyle:()=>css};
  const prior=Object.getOwnPropertyDescriptors(global);
  Object.assign(global,fake);
  t.after(()=>{for(const name of Object.keys(fake)){
    if(prior[name])Object.defineProperty(global,name,prior[name]);else delete global[name];
  }});
  const after=measure(stage,stage,img,control);
  assert.equal(after.image.area,57600);
  assert.equal(after.image.overlap,0);
  assert.equal(after.image.atCenter,false);
  assert.equal(after.image.hot.same,9);
  assert.equal(after.image.hot.allSame,true);
  assert.ok(after.button.clickable&&after.button.keyboard&&after.button.at44);
  assert.equal(after.button.name,'播放视频');
  Object.assign(control,element(90,68,140,44));
  const before=measure(stage,stage,img,control);
  assert.equal(before.image.overlap,6160);
  assert.equal(before.image.overlapPct,10.694);
  assert.equal(before.image.atCenter,true);
  Object.assign(control,element(100,179.984375,64,44));
  const edge={...measure(stage,stage,img,control),issues:[]};
  assert.equal(edge.image.overlapRaw,1);
  assert.equal(edge.image.atCenter,false);
  assert.ok(edge.button.hitCenter&&edge.image.hot.allSame);
  checkOverlap(edge);
  assert.deepEqual(edge.issues,['cover-overlap']);
  Object.assign(control,element(100,179.999671875,64,44));
  const fractional={...measure(stage,stage,img,control),issues:[]};
  assert.equal(fractional.image.overlap,.021);
  checkOverlap(fractional);
  assert.deepEqual(fractional.issues,[]);
});

let plan;
const getPlan=()=>plan??=buildPlan();
test('every permitted public work renders both paused tabs, with exact stage ranges and no score data',()=>{
  const {rows,assets}=getPlan();
  assert.equal(rows.length,606);
  assert.equal(new Set(rows.map(row=>row.work.id)).size,606);
  assert.equal(new Set(rows.map(row=>row.slug)).size,51);
  assert.ok(!/Gz_yRl6703c|rec28ldfRTrLku|BILLIONAIRE|scoreBinding|initialScore|personalMvRatings/.test(JSON.stringify(rows)));
  assert.equal(rows.find(item=>item.work.song==='HURRICANE'&&item.work.id==='rec28ldfRTrEng').videoId,'00tUzCOPI6g');
  const all=rows.flatMap(sample=>sample.versions);
  const count=criterion=>all.filter(criterion).length;
  assert.equal(count(r=>r.view==='mv'&&r.intent==='embed'),606);
  assert.equal(count(r=>r.view==='stage'&&r.intent==='embed'),521);
  assert.equal(count(r=>r.intent==='no-stage'&&r.asset.kind==='none'),80);
  assert.equal(count(r=>r.intent==='unavailable'&&r.provider==='bilibili'),4);
  assert.equal(count(r=>r.intent==='external'&&r.provider==='x'),1);
  assert.equal(count(r=>r.reference),2);
  assert.equal(count(r=>r.sourceKey?.includes('@')),3);
  assert.equal(count(r=>r.sourceKey?.includes(':cid:')),4);
  assert.equal(count(r=>r.asset.kind==='local'||r.asset.kind==='placeholder'),1132);
  assert.ok(all.some(r=>r.asset.sourceCrop?.x>0&&r.asset.sourceCrop?.y>0));
  for(const asset of assets.values()){
    assert.ok(asset.width>0&&asset.height>0,asset.src);
    if(asset.kind==='local')assert.ok(coverFile(asset.src));
  }
  for(const {work} of rows)assert.deepEqual([work.note,work.watched,work.score,work.stageScore],['','',null,null]);
  for(const file of require('../scripts/udtt-private-build-assets-manifest.json').files)assert.equal(coverFile(file.path),null);
  assert.equal(coverFile('/artist/../../../data/snapshot.json'),null);
});

test('the loopback host supplies only selected cover bytes, accepts same-origin measurements and serves paged receipts',async t=>{
  const {origin,server}=await startCoverGeometry(getPlan());
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  assert.equal(server.address().address,'127.0.0.1');
  const get=name=>fetch(origin+name,{redirect:'error'});
  async function config(){
    const {document}=parseHTML(await (await get('/')).text());
    return JSON.parse(document.querySelector('#plan').textContent);
  }
  const initial=await config();
  assert.equal(Object.keys(initial.groups).length,51);
  assert.deepEqual(initial.widths,[320,390,1440]);
  assert.equal((await (await get('/results')).json()).total,3636);
  const sample=getPlan().rows.find(r=>r.work.song==='WaveWay');
  const theme=await get('/theme/'+sample.slug);
  assert.match(theme.headers.get('content-security-policy'),/media-src 'none'.*frame-src 'none'; connect-src 'none'/);
  const body=await theme.text();
  assert.ok(body.includes(sample.css)&&body.includes(sample.work.id));
  assert.match(body,/src="\/cover-geometry-app\.js"/);
  assert.ok((await (await get('/cover-geometry-app.js')).text()).includes('readCoverGeometry'));
  assert.match(await (await get('/cover-geometry-app.css')).text(),/video-play/);
  assert.equal(await (await get(sample.css)).text(),fs.readFileSync(path.join(__dirname,'..','app',sample.css),'utf8'));
  const asset=sample.versions[0].asset;
  const poster=await get(asset.src);
  assert.equal(poster.headers.get('content-type'),asset.mime);
  assert.equal((await poster.arrayBuffer()).byteLength,asset.bytes);
  for(const url of ['/data/snapshot.json','/api/catalog','/api/save','/theme/no-such-theme',
    '/api/editorial-assets/viewer',require('../scripts/udtt-private-build-assets-manifest.json').files[0].path]){
    assert.equal((await get(url)).status,404);
  }
  const send=(rows,from=origin)=>fetch(origin+initial.submit,{method:'POST',headers:{origin:from,'content-type':'application/json'},body:JSON.stringify(rows)});
  const item={width:320,workId:sample.work.id,view:'mv',issues:[]};
  assert.equal((await send([item],'https://invalid.example')).status,403);
  assert.equal((await send([{...item,note:'blocked'}])).status,400);
  assert.equal((await send([item,{...item,width:123}])).status,400);
  assert.equal((await config()).done.length,0);
  assert.equal((await send([item,{...item,width:390,issues:['decode-failure']}])).status,200);
  assert.equal((await config()).done.length,2);
  const second=await (await get('/rows?offset=1&limit=1')).json();
  assert.equal(second.total,2);
  assert.equal(second.rows.length,1);
  assert.equal(second.rows[0].width,390);
  assert.equal(second.rows[0].asset.src,asset.src);
  assert.equal((await (await get('/results?width=390')).json()).summary.issues,1);
  assert.equal((await send([{...item,width:390}])).status,200);
  assert.equal((await (await get('/rows?issues')).json()).total,0);
  assert.equal((await (await get('/results')).json()).completed,2);
  const base={...item,button:{hitCenter:true,clickable:true},image:{area:100,hot:{allSame:true},overlapPct:0}};
  const pixel={...base,image:{...base.image,overlap:1,overlapRaw:1}};
  const tiny={...base,width:390,image:{...base.image,overlap:.021,overlapRaw:.021}};
  assert.equal((await send([pixel,tiny])).status,200);
  assert.equal((await (await get('/rows?materialOverlap')).json()).total,1);
  assert.equal((await (await get('/rows?subpixelOverlap')).json()).total,1);
  const failures=await (await get('/rows?issues')).json();
  assert.equal(failures.total,1);
  assert.deepEqual(failures.rows[0].issues,['cover-overlap']);
  assert.equal((await (await get('/results')).json()).summary.reasons['cover-overlap'],1);
  await assert.rejects(()=>readBatch(origin),/未跑完/);
  await assert.rejects(()=>readBatch('https://example.invalid'),/本机匿名/);
  // Exercise pagination on a synthetic run without claiming browser coverage.
  const all=getPlan().rows.flatMap(row=>row.versions.flatMap(({view})=>[320,390,1440].map(width=>({
    width,workId:row.work.id,view,issues:[],clientWidth:width,
  }))));
  for(let offset=0;offset<all.length;offset+=24)assert.equal((await send(all.slice(offset,offset+24))).status,200);
  const complete=await readBatch(origin);
  assert.equal(complete.rows.length,3636);
  assert.equal(new Set(complete.rows.map(r=>[r.workId,r.view,r.width].join('/'))).size,3636);
});

test('matched comparisons disclose changed inputs, missing rows, reduced visible area and interaction regressions',()=>{
  const rows=Array.from({length:8},(_,i)=>({width:390,clientWidth:390,workId:'rec'+i,view:'mv',intent:'embed',
    id:'sample',asset:{kind:'local',src:'/a.jpg'},issues:[],button:{keyboard:true,clickable:true,at24:true,at44:true,name:'播放视频'},
    image:{width:1280,height:720,area:100,overlap:10,overlapPct:10,atCenter:true,hot:{allSame:false}}}));
  const update=structuredClone(rows);
  Object.assign(update[0].image,{area:95,overlap:0,overlapPct:0,atCenter:false,hot:{allSame:true}});
  Object.assign(update[0].button,{keyboard:false,clickable:false});
  update[1].id='another';
  update[2].asset.src='/new.jpg';
  update[3].clientWidth=375;
  update[4].image.width=720;
  rows[5].intent=update[5].intent='unavailable';
  rows[6].intent=update[6].intent='no-stage';
  update.pop();
  const result=compare({rows},{rows:update});
  assert.equal(result.matched.pairs,1);
  assert.equal(result.matched.before.overlap,1);
  assert.equal(result.matched.after.overlap,0);
  assert.equal(result.matched.after.allNine,1);
  assert.equal(result.matched.removed,1);
  assert.equal(result.matched.lostKeyboard,1);
  assert.equal(result.matched.lostClick,1);
  assert.equal(result.matched.reducedImageArea,1);
  assert.equal(result.widths[390].mv.pairs,1);
  assert.equal(result.changed.length,5);
  assert.deepEqual(result.excluded,{'source-changed':1,'asset-changed':1,'viewport-changed':1,
    'decoded-size-changed':1,unavailable:1,'no-stage':1,'missing-row':1});
});

test('the real batch runner resumes partial receipts, retries one work and keeps failures distinct from missing stages',async()=>{
  const {rows}=getPlan();
  const source=fs.readFileSync(path.join(__dirname,'browser/cover-geometry-runner.js'),'utf8');
  const groups=Object.fromEntries(Object.entries(Object.groupBy(rows,r=>r.slug)).map(([slug,samples])=>[slug,samples.map(s=>s.work.id)]));
  const store=createResults(rows);
  let throwOnce=true;
  const broken=rows[0].work.id;
  const run=async search=>{
    const config={groups,widths:[320,390,1440],submit:'/measure',done:[...store.done.keys()]};
    const output={},results={},batches=[];
    const section={replaceChildren(frame){
      frame.contentWindow={readCoverGeometry(workId,view){
        if(workId===broken&&throwOnce){throwOnce=false;throw Error('isolated failure');}
        return {width:frame.width,workId,view,issues:[]};
      }};
      queueMicrotask(()=>frame.onload());
    }};
    const document={querySelector:key=>({'#plan':{textContent:JSON.stringify(config)},output,section,'#results':results})[key],
      createElement:()=>({remove(){}})};
    const fetch=async(url,options)=>{
      if(url==='/measure'){
        const items=JSON.parse(options.body);
        batches.push(items.length);
        store.accept(items);
        return {ok:true};
      }
      return {json:async()=>store.read(new URLSearchParams(search))};
    };
    await vm.runInNewContext('(async()=>{'+source+'\n})()',{document,location:{search},fetch,URLSearchParams,setTimeout,clearTimeout,AbortSignal});
    assert.ok(batches.every(n=>n>0&&n<=12));
    const result=JSON.parse(results.textContent);
    assert.equal(result.error,undefined);
    return result;
  };
  const first=await run('?width=320');
  assert.equal(first.status,'failed');
  assert.equal(first.completed,1212);
  assert.equal(first.issues,1);
  const resume=await run('');
  assert.equal(resume.status,'failed');
  assert.deepEqual([resume.skipped,resume.completed,resume.report.completed],[1212,2424,3636]);
  assert.equal(resume.report.summary.issues,1);
  assert.equal(resume.report.summary.intent['no-stage'],240);
  assert.equal((await run('?again&workId='+broken+'&width=320&view=mv')).completed,1);
  const final=await run('');
  assert.equal(final.status,'passed');
  assert.deepEqual([final.skipped,final.completed,final.report.summary.issues],[3636,0,0]);
});
