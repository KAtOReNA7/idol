'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtemp,readFile,rm}=require('node:fs/promises');
const {tmpdir}=require('node:os');
const {dirname,basename,join,resolve}=require('node:path');
const {runInNewContext}=require('node:vm');
const {parseHTML}=require('linkedom');
const {classify,compare,compareFiles,inventory,pageState,readCards,run}=require('./browser/work-card-journeys.mjs');
const {project,rect}=require('./browser/cover-geometry-measure.cjs');

const origin='http://127.0.0.1:8873';
const excluded='rec28ldfRTrLku';
const meta=inventory();
const fixture={song:'Side A',group:'团体',video:'abcdefghijk',src:'/cover.jpg',slug:'band'};
const page={page:1,width:320,clientWidth:305,scope:'library'};

// Use the same serialised closures as the browser. A limited DOM bridge cannot
// call parseFloat, modify the page, or access any module-level bindings.
function measure({old=false,truncate=false,hide=false,displace=false}={}){
  const badge=old?'<span class="video-badge">MV · 版本</span><span class="play-circle"></span>':
    '<div class="video-badge"><svg aria-hidden="true"></svg><span>MV · <span>版本</span></span></div>';
  const {document}=parseHTML('<html><body><div data-lb-results-grid><div data-lb-work-id="recA">'+
    '<button class="work-card" tabindex="0" data-browse-anchor="work-recA"><div class="work-art">'+
    '<img src="/cover.jpg">'+(old?badge:'')+'</div><div class="work-card-copy"><small>团体</small>'+
    '<span class="rating-number">0.0</span></div><h3>Side A</h3>'+(old?'':badge)+
    '<div class="work-meta"><span></span><span>未标记</span></div><div class="stage-card-status"><strong>有舞台</strong></div>'+
    '</button></div></div></body></html>');
  Object.defineProperties(document.documentElement,{clientWidth:{value:305},scrollWidth:{value:305}});
  // Linkedom reports -1 for a native button even with tabindex="0".
  Object.defineProperty(document.querySelector('button'),'tabIndex',{value:0});
  const boxes={
    '.work-card':[0,0,140,220],'.work-art,img':[0,0,140,80],'.play-circle':[98,50,23,23],
    'small':[0,88,65,18],'.rating-number':[100,88,30,18],h3:[0,107,135,20],
    '.video-badge':old?[4,50,70,18]:[0,130,138,18],'.video-badge > span':[18,130,120,18],
    svg:[displace?20:0,133,12,12],'.work-meta > span':[0,154,52,18],strong:[0,176,60,18],
  };
  for(const node of document.querySelectorAll('body *')){
    const [left,top,width,height]=boxes[Object.keys(boxes).find(s=>node.matches(s))]||boxes['.work-card'];
    node.getBoundingClientRect=()=>({left,top,width,height,right:left+width,bottom:top+height});
    if(node.matches('img'))Object.defineProperties(node,{naturalWidth:{value:1280},naturalHeight:{value:720}});
    Object.defineProperties(node,{clientWidth:{value:width},clientHeight:{value:height},scrollHeight:{value:height},
      scrollWidth:{value:width+(truncate&&node.matches(old?'.video-badge':'.video-badge > span')?45:0)}});
  }
  const context={document,parseFloat:undefined,innerWidth:320,innerHeight:844,scrollY:0,getComputedStyle:node=>({
    display:'block',fontSize:'12px',lineHeight:'16px',paddingTop:'0px',paddingBottom:'0px',visibility:'visible',
    opacity:hide&&node.matches('.work-card-copy')?'0':'1',overflowX:'hidden',overflowY:'visible',objectFit:'contain',
    objectPosition:'50% 50%',textOverflow:'ellipsis',
  })};
  const state=runInNewContext('('+pageState+')("library")',context);
  assert.ok(state.cards[0].ok&&state.cards[0].loaded);
  const [card]=runInNewContext('('+readCards+')({scope:"library",offset:0,size:6})',context);
  return classify(structuredClone(card),page,fixture,true);
}

test('封面、版本文字和图标分开测量，零分与未知日期不能误判',()=>{
  const current=measure();
  assert.deepEqual(current.issues,[]);
  assert.equal(current.badge,'MV · 版本');
  assert.equal(current.date,'');
  assert.equal(current.score,'0.0');
  assert.equal(current.image.iconOverlap,0);
  const before=measure({old:true,truncate:true});
  assert.ok(before.issues.includes('badge-truncated')&&before.issues.includes('badge-over-image'));
  assert.ok(before.image.iconOverlap>0);
  assert.ok(measure({displace:true}).issues.includes('badge-collision'));
  assert.ok(measure({truncate:true}).issues.includes('badge-truncated'));
  assert.ok(measure({hide:true}).issues.includes('score-hidden'));
  for(const required of ['score','watch','group','song','stage','badge']){
    const copy=structuredClone(current);
    copy.fields=copy.fields.filter(f=>f.key!==required);
    assert.ok(classify(copy,page,fixture,true).issues.includes(required+'-missing'));
  }
});

test('按入口、实际宽度、作品和同一来源配对，单列缺失、重复及未加载',()=>{
  const row=measure();
  const rows=[row,{...row,scope:'groups'},{...row,width:390,clientWidth:375}];
  assert.equal(compare({rows},{rows:[...rows].reverse()}).pairs,3);
  const comparison=compare({rows},{rows:[{...row,clientWidth:304},
    {...rows[1],image:{...row.image,area:0,state:'pending'}}]});
  assert.equal(comparison.pairs,0);
  assert.deepEqual(comparison.changes.map(x=>x.reason),['different-source-or-viewport','unmeasured','missing-id']);
  assert.equal(compare({rows:[row]},{rows:[{...row,image:{...row.image,src:'/other.jpg'}}]}).pairs,0);
  assert.throws(()=>compare({rows},{rows:[row,row]}),/重复作品/);
  assert.throws(()=>compare({rows:[]},{rows:[]}),/没有可配对/);
});

test('浏览器入口只导入可用的 JS 模块，封面留白、裁切及定位与详情页测量一致',async()=>{
  const script=await readFile(join(__dirname,'browser/work-card-journeys.mjs'),'utf8');
  assert.doesNotMatch(script,/\b(?:from|import)\s*\(?['"][^'"]*\.cjs['"]/);
  const card=measure();
  for(const [fit,position,inset] of [
    ['contain','50% 50%','none'],['cover','25% 75%','inset(8% 0)'],
    ['contain','left bottom','inset(2px 6% 10% 0px)'],['scale-down','center center','inset(4% 4% 0)'],
  ]){
    const {box,w:width,h:height}=card.image;
    const {visible}=project({width,height,fit,position,viewBox:inset,content:rect(...box),clip:rect(...card.art)});
    const {image}=classify({...card,image:{...card.image,fit,position,inset}},page,fixture,true);
    assert.deepEqual(image.visible,[visible.x,visible.y,visible.w,visible.h].map(n=>Math.round(n*1000)/1000));
  }
});

async function temporary(t){
  const parent=resolve(tmpdir());
  const path=await mkdtemp(join(parent,'idol-work-card-'));
  t.after(async()=>{
    assert.equal(dirname(resolve(path)),parent);
    assert.match(basename(path),/^idol-work-card-[a-zA-Z0-9]+$/);
    await rm(path,{recursive:true,force:true});
  });
  return path;
}

// The mock only exposes the two allowed controls and Shift. No browser process,
// preview server, private snapshot or previously generated receipt is needed.
async function browser(){
  const {index,groups}=await meta;
  const ids=[...index.keys()];
  let url,width,height,number,group,limit;
  const log={visits:[],focus:[],measured:[],next:0,more:0,closed:0,reset:0,
    session:'11111111-1111-4111-8111-111111111111'};
  const visible=()=>group?group.ids.slice(0,limit):ids.slice(24*(number-1),24*number);
  function card(work,i){
    const {song,group:name,src}=index.get(work);
    const pending=log.pending===work;
    const fields=Object.entries({song,group:name,badge:'MV',score:'—',watch:'未标记',stage:'舞台'}).map(([key,text],j)=>
      ({key,text,rect:[16,90+18*j,112,16],visible:true,clippedBy:[]}));
    const art=[0,0,140,80];
    return {work,wrapper:group?null:work,index:i,fields,art,shown:true,keyboard:true,bounds:[0,0,140,220],
      iconInBadge:true,icon:[0,126,12,12],iconPaint:'1',
      image:{box:art,src,w:pending?0:1280,h:pending?0:720,state:pending?'pending':'loaded',fit:'contain'}};
  }
  const tab={
    async goto(value){
      const target=new URL(value);
      assert.equal(target.origin,origin);
      url=value;
      if(target.pathname==='/__qa/progress')return;
      group=groups.find(g=>g.id===target.searchParams.get('group'));
      assert.equal(value,origin+(group?'/?view=groups&group='+group.id:'/?view=works'));
      number=1;limit=24;
      log.visits.push(group?.slug||'library');
    },
    async close(){log.closed++;},async url(){return url;},
    playwright:{
      async evaluate(fn,arg){
        if(String(fn).includes('()=>innerWidth'))return width;
        if(url.endsWith('/__qa/progress'))return log.session;
        const current=visible();
        if(fn===pageState){
          return {width,height,clientWidth:width-15,scrollWidth:width-15,page:number,pages:26,size:24,media:log.media,
            next:number<26,more:group&&group.ids.length>limit,headingFocus:number>1,
            cards:current.map(id=>({id,ok:true,loaded:true})),loaded:current.length};
        }
        assert.equal(fn,readCards);
        assert.ok(arg.size>0&&arg.size<=6);
        const measured=current.slice(arg.offset,arg.offset+arg.size);
        log.measured.push(...measured);
        return measured.map((id,i)=>card(id,arg.offset+i));
      },
      locator(selector){
        return {async count(){return 1;},async evaluate(){return true;},
          async click(){
            if(group){assert.equal(selector,'#group-works > .more button');log.more++;limit+=24;}
            else{assert.equal(selector,'.lb-results-paging > button:nth-of-type(2)');log.next++;number++;}
          },
          async press(key){
            const work=selector.match(/button\.work-card\[data-browse-anchor="work-(\w+)"\]$/)?.[1];
            log.focus.push(work);
            assert.equal(key,'Shift');
            assert.ok(visible().includes(work)&&work!==excluded);
          }};
      },
    },
  };
  const viewport={async set(size){({width,height}=size);},async reset(){log.reset++;}};
  return {log,iab:{tabs:{async new(){return tab;}},capabilities:{async get(){return viewport;}}}};
}
const options={origin,widths:[320]};
test('607 张作品库卡片遍历 26 页，51 团逐团展开，完成后续跑不再聚焦',async t=>{
  const {groups,index}=await meta;
  assert.equal(index.size,607);
  assert.equal(groups.length,51);
  assert.equal(index.get('rec28ldfRTrEng').video,'00tUzCOPI6g');
  const directory=await temporary(t);
  const {iab,log}=await browser();
  const results=await run(iab,directory,options);
  assert.deepEqual(results.map(r=>[r.scope,r.pages,r.status,r.error]),[['library',26,'passed',undefined],['groups',51,'passed',undefined]]);
  for(const result of results){
    const {summary}=result;
    assert.equal(summary.uniqueWorkIds,607);
    assert.equal(summary.imageMeasured,607);
    assert.equal(summary.focusPassed,606);
    assert.equal(summary.staticOnly,1);
    const saved=JSON.parse(await readFile(result.path,'utf8'));
    assert.equal(saved.rows.find(r=>r.work===excluded).focus,null);
    assert.equal(saved.missing.length+saved.duplicates.length,0);
  }
  assert.equal(log.next,25);
  assert.equal(log.more,groups.reduce((n,g)=>n+Math.ceil(g.ids.length/24)-1,0));
  assert.ok(log.more>0&&!log.focus.includes(excluded));
  assert.equal(log.visits.length,52);
  const restored=await run(iab,directory,{...options,resume:true});
  assert.ok(restored.every(row=>row.status==='passed'&&row.checked===0&&row.remaining===0));
  assert.equal(log.focus.length,1212);
  assert.equal(log.measured.length,1214);
  assert.equal(log.visits.length,52);
  assert.equal(log.closed,2);
  assert.equal(log.reset,2);
  assert.equal((await compareFiles(results[0].path,results[1].path)).pairs,0);
});

test('加载未完成时仅重测相关页，保留断点，拒绝切换匿名服务后复用',async t=>{
  const directory=await temporary(t);
  const {groups}=await meta;
  const {iab,log}=await browser();
  const subset={...options,scope:'groups',groups:groups.slice(0,3).map(g=>g.slug)};
  log.pending=groups[1].ids[0];
  const [partial]=await run(iab,directory,subset);
  assert.equal(partial.status,'partial');
  assert.equal(partial.summary.imageStates.pending,1);
  log.pending=null;
  const [repaired]=await run(iab,directory,{...subset,resume:true});
  assert.equal(repaired.status,'passed');
  assert.equal(repaired.checked,1);
  assert.deepEqual(log.visits,[...subset.groups,groups[1].slug]);
  log.session='22222222-2222-4222-8222-222222222222';
  await assert.rejects(run(iab,directory,{...subset,resume:true}),/恢复条件变化 session/);
  const [interrupted]=await run(iab,directory,{...subset,progress(){throw Error('模拟中断');}});
  assert.equal(interrupted.status,'failed');
  assert.equal(interrupted.remaining,2);
  const [done]=await run(iab,directory,{...subset,resume:true});
  assert.equal(done.status,'passed');
  assert.equal(done.checked,2);
  assert.deepEqual(log.visits.slice(-3),subset.groups);
});

test('拒绝空范围、外站、非匿名服务与含播放器的页面，失败时关闭测试标签',async t=>{
  const directory=await temporary(t);
  for(const args of [{widths:[]},{widths:[320,320]},{scope:'groups',groups:[]},{scope:'groups',groups:['unknown']},
    {origin:'https://example.com'},{origin:'http://name:pass@localhost:8873'}]){
    await assert.rejects(run(null,directory,{...options,...args}),/视口|团体列表|只接受本机/);
  }
  const {iab,log}=await browser();
  const id=log.session;
  log.session=null;
  await assert.rejects(run(iab,directory,options),/匿名 journey-server/);
  log.session=id;log.media=1;
  const [blocked]=await run(iab,directory,options);
  assert.equal(blocked.status,'failed');
  assert.match(blocked.error,/播放或编辑/);
  assert.equal(log.focus.length,0);
  assert.equal(log.reset,2);
  assert.equal(log.closed,2);
});
