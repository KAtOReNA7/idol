'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {compileFunction}=require('node:vm');
const {readFileSync}=require('node:fs');
const {startDraftServer}=require('./browser/mv-draft-server.cjs');
const {entries}=require('./browser/mv-draft-fixture.cjs');
const {createNativeFixture}=require('./browser/native-score-fixture.cjs');

test('reverse browser runs are opt-in and leave the four-entry 36-run matrix unchanged',async()=>{
  const runner=readFileSync(require.resolve('./browser/mv-draft-runner.js'),'utf8');
  const run=compileFunction('return (async()=>{'+runner+'})()',['document','location']);
  async function matrix(search){
    const pages=[],output={dataset:{entries:[...entries.keys()].join(',')}},results={};
    const section={replaceChildren(frame){
      const url=new URL(frame.src,'http://127.0.0.1/');
      pages.push(frame.src);
      frame.contentWindow={runDraft:async()=>({
        width:Number(url.searchParams.get('width')),entry:url.pathname.slice(1),scenario:url.searchParams.get('scenario'),
        reverse:url.searchParams.get('reverse')==='1',passed:true,
      })};
      frame.onload();
    }};
    await run({querySelector:name=>({output,section,'#results':results})[name],createElement:()=>({remove(){}})},{search});
    const report=JSON.parse(results.textContent);
    assert.equal(report.status,'passed');
    assert.equal(report.passed,new Set(pages).size);
    return pages;
  }
  const widths=[320,390,1440];
  assert.deepEqual(await matrix(''),widths.flatMap(width=>[...entries.keys()].flatMap(entry=>
    ['draft','retryA','retryB'].map(scenario=>'/'+entry+'?scenario='+scenario+'&width='+width))));
  assert.deepEqual(await matrix('?reverse=1'),widths.flatMap(width=>
    ['draft','saving','retry'].map(scenario=>'/native?scenario='+scenario+'&width='+width+'&reverse=1')));
  assert.deepEqual(await matrix('?reverse=1&width=390&scenario=saving&pause=credit'),
    ['/native?scenario=saving&width=390&reverse=1&pause=credit']);
});

test('native fixture accepts the existing body and the matching MV identity only',async t=>{
  const {target}=entries.get('native');
  const fixture=await createNativeFixture(target);
  t.after(()=>fixture.close());
  const [first,second]=fixture.catalog.ratings;
  const make=async recordId=>({table:'ratings',recordId,operationId:randomUUID(),
    revision:(await fixture.read('ratings',recordId)).revision,values:{score:0,stylingScore:8.4}});
  const legacy=await make(first.id);
  const bound={...await make(second.id),mvVideoId:target.videoId};
  for(const invalid of [{...bound,mvVideoId:null},{...bound,mvVideoId:'BBBBBBBBBBB'},{...bound,extra:1}]){
    assert.equal((await fixture.save(invalid))[0],403);
  }
  assert.equal((await fixture.state()).attempts,0);
  for(const valid of [legacy,bound]){
    const [status,receipt]=await fixture.save(valid);
    assert.equal(status,200);
    assert.equal(receipt.verified,true);
    assert.equal(receipt.values.score,0);
  }
});

test('loopback serves only approved assets and isolates four member entry points with real replay and a lost response',async t=>{
  const server=await startDraftServer();
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  assert.equal(server.address().address,'127.0.0.1');
  const origin='http://127.0.0.1:'+server.address().port;
  async function send(key,url,{body,expected=200,headers={}}={}){
    const response=await fetch(origin+url,{
      method:body===undefined?'GET':'POST',redirect:'error',
      headers:{origin,'x-mv-draft':key,'content-type':'application/json',...headers},
      body:body===undefined?undefined:typeof body==='string'?body:JSON.stringify(body),
    });
    assert.equal(response.status,expected,key+' '+url);
    assert.match(response.headers.get('content-security-policy'),/connect-src 'self'.*frame-src 'self'.*media-src 'none'/);
    return response.headers.get('content-type').startsWith('application/json')?response.json():response.arrayBuffer();
  }
  for(const url of ['/','/mv-draft-runner.js','/mv-draft-app.js','/mv-draft-app.css']){
    assert.ok((await send('none',url)).byteLength);
  }
  const key='native-retryB-320';
  await send('unknown-retryB-320','/draft/start',{body:{},expected:403});
  for(const bad of ['reverse-personal-draft-320','reverse-native-retryB-320','native-saving-390','reverse-native-saving-392']){
    await send(bad,'/draft/start',{body:{},expected:403});
  }
  for(const headers of [{origin:'http://127.0.0.1:1'},{cookie:'test'},{authorization:'test'},{'content-type':'text/plain'}]){
    await send(key,'/draft/start',{body:{},headers,expected:403});
  }
  await send(key,'/draft/start',{body:'x'.repeat(8193),expected:413});
  assert.deepEqual([...entries.keys()],['native','card','personal','roster']);
  for(const [entry,{native,target,fallbacks=[]}] of entries){
    const key=entry+'-retryB-320';
    const initial=await send(key,'/draft/start',{body:{}});
    const {workId,memberId,videoId,ratingId,endpoint,catalog}=initial;
    assert.equal(initial.attempts,0);
    assert.equal(initial.writes,0);
    assert.equal(catalog.works.length,1);
    assert.equal(workId,target.work.id);
    assert.equal(memberId,target.members[0].id);
    assert.equal(videoId,target.videoId);
    assert.equal(!!ratingId,native);
    for(const src of ['/'+entry,initial.photo,...fallbacks]){
      assert.ok((await send(key,src)).byteLength);
    }
    const work=await send(key,'/api/records?table=works&id='+workId);
    assert.equal(work.recordId,workId);
    assert.equal(work.values.score,null);
    assert.match(work.revision,/^[a-f0-9]{64}$/);
    for(const url of ['/api/export','/api/media','/api/records?table=ratings&id=missing','/data/snapshot.json']){
      await send(key,url,{expected:404});
    }
    const values={score:0,stylingScore:8.4};
    const operationId=randomUUID();
    const body=native?{table:'ratings',recordId:ratingId,values:{...values,memory:'本机核对'},operationId,mvVideoId:videoId,
      revision:(await send(key,'/api/records?table=ratings&id='+ratingId)).revision}:
      {scope:catalog.personalMvRatings.scope,memberId,workId,videoId,revision:0,operationId,...values};
    const first=await send(key,endpoint,{body,expected:503});
    assert.equal(first.error,'SAVE_UNRESOLVED');
    const lost=await send(key,'/draft/state');
    assert.equal(lost.lost,true);
    assert.equal(lost.writes,1);
    assert.equal(lost.attempts,1);
    const result=await send(key,endpoint,{body});
    assert.equal(result.saved,true);
    assert.equal(result.verified,true);
    assert.equal(result.operationId,operationId);
    const final=await send(key,'/draft/state');
    assert.equal(final.writes,1);
    assert.equal(final.attempts,2);
    assert.equal(final.requests,2);
    assert.equal(final.identical,true);
    const rows=native?final.catalog.ratings.filter(row=>row.score!==null):final.catalog.personalMvRatings.entries;
    assert.equal(rows.length,1);
    assert.equal(rows[0].score,0);
    assert.equal(rows[0].stylingScore,8.4);
    if(native)assert.equal(rows[0].id,ratingId);
    else assert.deepEqual([rows[0].memberId,rows[0].videoId,rows[0].revision],[memberId,videoId,1]);
    for(const change of native?[{recordId:catalog.ratings[1].id},{mvVideoId:'BBBBBBBBBBB'}]:
      [{memberId:catalog.members[1].id},{videoId:'BBBBBBBBBBB'}]){
      await send(key,endpoint,{body:{...body,...change},expected:403});
    }
    await send(key,'/api/other',{body,expected:403});
    assert.equal((await send(key,'/draft/state')).writes,1);
    const blank=await send(entry+'-draft-390','/draft/start',{body:{}});
    assert.equal(blank.writes,0);
    assert.equal((await send(key,'/draft/state')).writes,1);
    assert.equal((await send(key,'/draft/start',{body:{}})).writes,0);
  }
  const {target,fallbacks}=entries.get('native');
  const base=await send('native-draft-390','/draft/state');
  for(const scenario of ['draft','saving','retry']){
    const key='reverse-native-'+scenario+'-390';
    const initial=await send(key,'/draft/start',{body:{}});
    const {catalog,credit,videoId,memberId,ratingId,endpoint}=initial;
    assert.equal(initial.workId,target.work.id);
    assert.notEqual(ratingId,base.ratingId);
    assert.equal(videoId,'BBBBBBBBBBB');
    assert.equal(new URL(catalog.works[0].url).searchParams.get('v'),videoId);
    assert.equal(initial.photo,fallbacks[0]);
    assert.deepEqual(credit,{videoId:target.videoId,url:target.work.url,photo:target.photos[memberId]});
    assert.equal((await send(key,credit.photo)).byteLength>0,true);
    const detail=await send(key,'/api/records?table=ratings&id='+ratingId);
    const body={table:'ratings',recordId:ratingId,revision:detail.revision,operationId:randomUUID(),
      mvVideoId:videoId,values:{score:0,stylingScore:8.4,memory:'本机核对'}};
    if(scenario==='retry'){
      assert.equal((await send(key,endpoint,{body,expected:503})).error,'SAVE_UNRESOLVED');
      assert.equal((await send(key,'/draft/state')).writes,1);
    }
    const result=await send(key,endpoint,{body});
    assert.equal(result.verified,true);
    assert.equal(result.operationId,body.operationId);
    const state=await send(key,'/draft/state');
    assert.equal(state.lost,scenario==='retry');
    assert.equal(state.requests,scenario==='retry'?2:1);
    assert.equal(state.attempts,state.requests);
    assert.equal(state.identical,true);
    assert.equal(state.writes,1);
    assert.deepEqual(state.catalog.ratings.filter(r=>r.score!==null).map(r=>[r.id,r.score,r.stylingScore,r.memory]),
      [[ratingId,0,8.4,'本机核对']]);
    await send(key,endpoint,{body:{...body,mvVideoId:credit.videoId},expected:403});
    await send(key,endpoint,{body:{...body,recordId:base.ratingId},expected:403});
    assert.equal((await send(key,'/draft/state')).writes,1);
    assert.deepEqual(await send('native-draft-390','/draft/state'),base);
  }
});
