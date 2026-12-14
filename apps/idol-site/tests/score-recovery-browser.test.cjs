'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {randomUUID} = require('node:crypto');
const registry = require('../data/artist-timeline-registry.json');
const {fixture,clip,revision} = require('./browser/score-recovery-fixture.cjs');
const {startRecovery,themeMap} = require('./browser/score-recovery-server.cjs');
const {horizontalBox,visibleText,targetSize} = require('./browser/score-recovery-measure.cjs');

test('synthetic editors only read their own values and a lost receipt cannot create a second write', async () => {
  const work = fixture(false,true), member = fixture(true);
  const read = f => '/api/records?table='+f.table+'&id='+f.id;
  const values = await (await member.fetch(read(member))).json();
  assert.deepEqual(values.values,{score:0,stylingScore:null,memory:'',note:''});
  await assert.rejects(work.fetch(read(member)));
  await assert.rejects(work.fetch('/api/catalog'));
  const body = {operationId:randomUUID(),table:work.table,recordId:work.id,revision,
    values:{stageScore:0,note:'合成点评'},stageVideoId:clip.stageVideoId,stageSourceKey:clip.sourceKey};
  const save = data => work.fetch('/api/save',{method:'POST',body:JSON.stringify(data)});
  await assert.rejects(save(body),/回执中断/);
  await assert.rejects(save({...body,operationId:randomUUID()}));
  await assert.rejects(save({...body,stageSourceKey:'AAAAAAAAAAA@8-95'}));
  const receipt = await (await save(body)).json();
  assert.equal(receipt.values.stageScore,0);
  assert.equal(receipt.operationId,body.operationId);
  assert.deepEqual(receipt.stageSource,{videoId:clip.stageVideoId,sourceKey:clip.sourceKey,startSeconds:8,endSeconds:96});
  assert.ok(!('stageVideoId' in receipt || 'stageSourceKey' in receipt));
  assert.ok(receipt.saved && receipt.verified && Number.isFinite(Date.parse(receipt.savedAt)));
  assert.match(receipt.revision,/^[a-f0-9]{64}$/);
  assert.notEqual(receipt.revision,body.revision);
  assert.deepEqual(await (await save(body)).json(),receipt);
  assert.equal(work.trace.writes,1);
  assert.equal(member.trace.writes,0);
});

test('text-only and native rating saves return a complete new revision without any stage identifiers', async () => {
  for (const member of [false,true]) {
    const page=fixture(member);
    const read=async()=> (await page.fetch('/api/records?table='+page.table+'&id='+page.id)).json();
    const original=await read();
    assert.equal(original.mode,'live');
    assert.match(original.revision,/^[a-f0-9]{64}$/);
    assert.equal(original.pendingSave,null);
    assert.deepEqual(original.watchedOptions,member?[]:['未观看','已观看']);
    const values=member?{score:10,stylingScore:8.4,note:'保留备注',memory:'记忆点'}:{note:'保留点评'};
    const body={table:page.table,recordId:page.id,operationId:randomUUID(),revision:original.revision,values};
    const save=async data=>page.fetch('/api/save',{method:'POST',body:JSON.stringify(data)});
    await assert.rejects(save({...body,stageVideoId:clip.stageVideoId}));
    const receipt=await (await save(body)).json();
    assert.equal(receipt.operationId,body.operationId);
    assert.equal(receipt.saved,true);
    assert.equal(receipt.verified,true);
    assert.ok(!('stageSource' in receipt));
    assert.notEqual(receipt.revision,body.revision);
    assert.deepEqual(receipt.values,{...original.values,...values});
    assert.deepEqual(await read(),{...original,revision:receipt.revision,values:receipt.values});
  }
});

test('score recovery serves the real editor and its styles on loopback with no server save or data routes', async t => {
  const {server,origin} = await startRecovery();
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  assert.equal(server.address().address,'127.0.0.1');
  const get = p => fetch(origin+p,{redirect:'error'});
  const index = await get('/');
  assert.match(index.headers.get('content-security-policy'),/connect-src 'self'/);
  const html=await index.text(),themes=themeMap();
  assert.match(html,/score-recovery-runner\.js/);
  assert.deepEqual(html.match(/data-themes="([^"]+)"/)[1].split(','),registry.map(g=>g.slug));
  assert.equal(themes.length,51);
  assert.equal(new Set(themes.map(t=>t.css)).size,50);
  for (const item of themes) {
    const page=await (await get('/'+item.slug+'?inspect=stage')).text();
    assert.ok(page.includes('data-class="'+item.className+'"') && page.includes('href="'+item.css+'"'),item.slug);
    const style=await get(item.css);
    assert.match(style.headers.get('content-type'),/^text\/css/);
    assert.equal(await style.text(),fs.readFileSync(path.join(__dirname,'../app',item.css),'utf8'));
  }
  const bySlug=Object.fromEntries(themes.map(item=>[item.slug,item]));
  assert.equal(bySlug.aespa.css,bySlug.xg.css);
  assert.notEqual(bySlug.aespa.className,bySlug.xg.className);
  assert.equal(bySlug.kissoflife.css,'/kiof-experience.css');
  const css=await (await get('/score-recovery-app.css')).text();
  assert.match(css,/\.score-recovery/);
  assert.match(css,/data-work-theme/);
  assert.match(css,/\.mv-identity-photo\{margin:0/);
  assert.match(css,/\.detail \.cast-grid>\.cast-card:has\([^)]*\.editor\)\{display:block/);
  assert.match(css,/\.mv-photo-stack\{min-width:0/);
  const js=await (await get('/score-recovery-app.js')).text();
  assert.match(js,/\/api\/records\?table=/);
  assert.match(js,/runRecovery/);
  for (const name of ['/api/records','/data/snapshot.json','/private','/api/save']) assert.equal((await get(name)).status,404);
  assert.equal((await fetch(origin+'/api/save',{method:'POST',body:'{}'})).status,405);
});

test('the production sidebar uses regular inputs while both native rating placements use LOONA and tripleS steps', () => {
  const production=fs.readFileSync(path.join(__dirname,'../components/catalog/work-detail.tsx'),'utf8');
  const sample=fs.readFileSync(path.join(__dirname,'browser/score-recovery-app.jsx'),'utf8');
  const editors=production.match(/<Editor\b[^>]+\/>/g);
  const memberEditors=editors.filter(tag=>tag.includes('table="ratings"'));
  assert.equal(memberEditors.length,2);
  assert.equal(editors.filter(tag=>tag.includes('table="works"')).length,1);
  for (const slug of ['loona','triples']) {
    const {groupId}=registry.find(g=>g.slug===slug);
    assert.ok(production.includes("const "+slug+"=work.groupIds.includes('"+groupId+"')"));
    for (const editor of editors) assert.equal(editor.includes(slug+'={'+slug+'}'),memberEditors.includes(editor));
    assert.ok(sample.includes("const "+slug+" = theme === '"+slug+"'"));
    assert.ok(sample.includes(slug+':'+slug+'&&member'));
  }
});

test('supplemental bounds include centered scores, an overlapping / 10, empty labels and both touch dimensions', () => {
  const centered={left:40,right:100,align:'center',textWidth:42};
  assert.equal(visibleText(centered).fits,true);
  assert.equal(visibleText({...centered,suffix:84}).fits,false);
  assert.equal(visibleText({...centered,left:100,textWidth:0}).fits,false);
  assert.equal(visibleText({...centered,textWidth:62}).fits,false);
  assert.equal(visibleText({...centered,textWidth:60}).fits,true);
  assert.equal(visibleText({...centered,left:70,align:'left',textWidth:48}).fits,false);
  assert.equal(targetSize({width:50,height:23.9}).at24,false);
  assert.equal(targetSize({width:24,height:44}).at24,true);
  assert.equal(targetSize({width:43.9,height:48}).at44,false);
  assert.equal(targetSize({width:44,height:44}).at44,true);
});

test('rect width deducts padding once even when clientWidth already describes only the visible score', () => {
  // 320px MEOVV, including fractional borders from the actual browser.
  const padding=[9,38,9,10],border=[2/3,2/3,2/3,2/3];
  for (const client of [57,105]) {
    const box=horizontalBox(106+1/3,client,padding,border);
    assert.ok(Math.abs(box.contentWidth-57)<1e-8);
    assert.ok(Math.abs(box.clientMinusContent-(client-57))<1e-8);
    assert.ok(Math.abs(box.clientMinusPaddingBox-(client-105))<1e-8);
    for (const textWidth of [18,23,41,48]) {
      const text=visibleText({left:10,right:10+box.contentWidth,suffix:69,align:'left',textWidth});
      assert.equal(text.fits,true);
      assert.equal(text.suffixIntrusion,0);
    }
    const unit=visibleText({left:10,right:67,suffix:55,align:'left',textWidth:23});
    assert.deepEqual([unit.fits,unit.suffixIntrusion,unit.suffixOverText],[true,12,false]);
    const hidden=visibleText({left:10,right:67,suffix:55,align:'center',textWidth:41});
    assert.deepEqual([hidden.fits,hidden.suffixIntrusion,hidden.suffixOverText],[false,12,true]);
  }
  const narrow=horizontalBox(49+1/3,0,padding,border);
  assert.ok(narrow.contentWidth<1e-8);
  assert.equal(visibleText({left:0,right:narrow.contentWidth,textWidth:18,align:'left'}).fits,false);
});

// Test only orchestration and result accounting. No DOM geometry or browser
// success is inferred from these synthetic replies.
async function plan(search,failFirst=false) {
  const source=fs.readFileSync(path.join(__dirname,'browser/score-recovery-runner.js'),'utf8');
  const results={},output={dataset:{themes:registry.map(g=>g.slug).join(',')}};
  let frames=0,removed=0;
  const section={replaceChildren(frame){
    const fail=failFirst && frames++===0;
    frame.contentWindow={innerWidth:frame.width,runRecovery(names,extended){
      return names.map(name=>{
        const member=name==='member'||name==='credit';
        const stepper=member && ['/loona','/triples'].includes(frame.src);
        const extra={editor:{},save:targetSize({width:92,height:41}),
          labels:[{ratio:4.5},{ratio:4.499}],unsaved:{ratio:6.2},saved:{ratio:4.6,manual:'gradient'}};
        if (stepper) {
          extra.initial=[{value:'未评分',empty:true,fits:false}];
          extra.inputs=[{value:'10.0',fits:true},{value:'8.4',fits:true,suffixIntrusion:3}];
          extra.adjust=[23,34,44,46].map(width=>targetSize({width,height:44}));
        }
        return {name,width:frame.width,clientWidth:frame.width-15,passed:true,...(extended?{extended:extra}:{})};
      });
    }};
    frame.contentDocument={documentElement:{clientWidth:frame.width-15}};
    queueMicrotask(()=>fail?frame.onerror():frame.onload());
  }};
  const document={
    querySelector:key=>({'output':output,'#results':results,section})[key],
    createElement:()=>({remove(){removed++;}}),
  };
  await vm.runInNewContext('(async()=>{'+source+'\n})()',{document,location:{search},URLSearchParams,setTimeout,clearTimeout});
  const report=JSON.parse(results.textContent);
  assert.equal(removed,report.runs.length);
  return report;
}

test('the 45-case default and 918-case full plan keep their original pass rules with optional measurements', async () => {
  const quick=await plan('');
  assert.deepEqual([quick.passed,quick.total,quick.runs.length],[45,45,9]);
  const full=await plan('?all');
  const extra=await plan('?all&extended');
  assert.deepEqual([full.passed,extra.passed,extra.total,extra.runs.length],[918,918,918,153]);
  assert.equal(extra.measurement,'border-box-v2');
  assert.equal(extra.nativeSpinnerDeducted,false);
  assert.equal(extra.extended.save.under44,918);
  assert.equal(extra.extended.save.under24,0);
  assert.deepEqual(extra.extended.adjust,{total:48,under24:12,under44:24});
  assert.equal(extra.extended.empty.clipped,12);
  assert.equal(extra.extended.numbers.clipped,0);
  assert.equal(extra.extended.numbers.suffixIntrusion,12);
  assert.equal(extra.extended.numbers.suffixOverText,0);
  assert.deepEqual(extra.extended.labels,{total:1836,under45:918,manual:0,min:4.499});
  assert.deepEqual(extra.extended.unsaved,{total:918,under45:0,manual:0,min:6.2});
  assert.deepEqual(extra.extended.saved,{total:918,under45:0,manual:918,min:4.6});
  assert.deepEqual(extra.runs.map(r=>[r.theme,r.width]),full.runs.map(r=>[r.theme,r.width]));
  const single=await plan('?all&theme=triples&width=320');
  assert.equal(single.passed,6);
  assert.equal(single.runs[0].theme,'triples');
  assert.deepEqual(single.runs[0].rows.map(r=>r.name),['stage','mv','member','both','receipt','credit']);
  assert.equal(single.runs[0].rows[0].clientWidth,305);
  const failure=await plan('?all&theme=ive',true);
  assert.deepEqual([failure.failed,failure.passed,failure.total],[6,12,18]);
  assert.equal(failure.runs[2].width,1440);
});
