'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {runInNewContext}=require('node:vm');
const {buildSync}=require('esbuild');
const {Runner,React,tick}=require('./read-recovery-harness.cjs');

// Exercise the exported reader with its actual response, shape and time guards.
// Its transport can deliberately ignore abort and reply out of order.
const code=buildSync({
  entryPoints:['components/use-artist-page-catalog.ts'],bundle:true,write:false,format:'cjs',platform:'node',
  external:['react','@/components/public-access'],
}).outputFiles[0].text;
const sample=()=>({groups:[],members:[],works:[{id:'recTestWork',groupIds:[],song:'',score:0,note:'synthetic only'}],ratings:[]});
const response=(value,headers={})=>({ok:true,headers:new Headers({'content-type':'application/json',...headers}),json:async()=>value});

function mount(slug){
  let role=false,now=0,serial=0,writes=0,setup,cleanup;
  const requests=[],timers=new Map();
  const hooks={...React,
    useState(initial){
      const [v,set]=React.useState(initial);
      return [v,val=>{writes++;set(val);}];
    },
    useEffect(fn,deps){
      React.useEffect(()=>{
        setup=fn;
        cleanup=setup();
        return ()=>cleanup?.();
      },deps);
    },
  };
  const port={exports:{}};
  runInNewContext(code,{module:port,exports:port.exports,AbortController,DOMException,Error,URLSearchParams,
    require(name){
      if(name==='react')return hooks;
      if(name==='@/components/public-access')return {useCanEdit:()=>role};
      throw new Error('Unexpected reader dependency '+name);
    },
    fetch(url,options){
      const req=Promise.withResolvers();
      requests.push({...req,url,options});
      return req.promise;
    },
    setTimeout(f,ms){timers.set(++serial,{f,ms,due:now+ms});return serial;},
    clearTimeout(id){timers.delete(id);},
  });
  const runner=new Runner(host=>port.exports.useCandidateCatalog(slug,host));
  runner.render({});
  return {requests,timers,writes:()=>writes,state:()=>runner.render(),unmount:()=>runner.unmount(),
    show(canEdit,host={}){role=canEdit;return runner.render(host);},
    replay(){cleanup();cleanup=setup();},
    reply(index,data){requests[index].resolve(response(data));},
    async advance(ms){
      now+=ms;
      for(const [id,t] of timers)if(t.due<=now){timers.delete(id);t.f();}
      await tick();
    },
  };
}

module.exports=function checkCandidateReads(slug){
  for(const phase of ['fetch','json']){
    async function hang(h){
      await tick();
      assert.equal([...h.timers.values()][0].ms,30000);
      if(phase==='fetch')return h.requests[0];
      const body=Promise.withResolvers();
      h.requests[0].resolve({...response(null),json:()=>body.promise});
      await tick();
      return body;
    }
    test(slug+' times out a stalled '+phase+' and rejects a late result',async()=>{
      const h=mount(slug),gate=await hang(h);
      await h.advance(29999);
      assert.equal(h.state().loading,true);
      await h.advance(1);
      const after=h.state();
      assert.equal(after.loading,false);
      assert.equal(after.data,null);
      assert.match(after.error,/读取用时较长/);
      assert.ok(h.requests[0].options.signal.aborted);
      assert.equal(h.timers.size,0);
      const written=h.writes();
      gate.resolve(phase==='json'?sample():response(sample()));
      await tick();
      assert.equal(h.writes(),written);
      assert.equal(h.state().error,after.error);
      h.unmount();
    });
    test(slug+' consumes late '+phase+' rejection after unmount',async()=>{
      const h=mount(slug),gate=await hang(h);
      h.unmount();
      gate.reject(Error('late'));
      await tick();
      assert.equal(h.writes(),0);
      assert.ok(h.requests[0].options.signal.aborted);
      assert.equal(h.timers.size,0);
    });
  }
  test(slug+' retries the exact read, preserving zero and the supplied host',async()=>{
    const h=mount(slug);
    await tick();
    await h.advance(30000);
    assert.match(h.state().error,/读取用时较长/);
    h.state().onRetry();
    assert.equal(h.state().loading,true);
    await tick();
    const {url,options}=h.requests[1];
    assert.equal(url,'/api/catalog?artist='+slug+'&shape=display-v1');
    assert.equal(options.headers.Prefer,'omit-stage-candidates');
    assert.equal(options.cache,'no-store');
    assert.equal(options.method,undefined);
    assert.equal(options.body,undefined);
    const data=sample();
    h.reply(1,data);
    await tick();
    assert.equal(h.state().data,data);
    assert.equal(h.state().data.works[0].score,0);
    assert.equal(h.state().error,'');
    assert.equal(h.state().loading,false);
    assert.equal(h.timers.size,0);
    let calls=0;
    const injected=sample();
    const view=h.show(false,{catalog:injected,onRetry:()=>calls++});
    assert.equal(view.data,injected);
    view.onRetry();
    assert.equal(calls,1);
    assert.equal(h.requests.length,2);
    h.unmount();
  });
  test(slug+' immediately cancelled and replayed effects issue only the surviving GET',async()=>{
    const gone=mount(slug);
    gone.unmount();
    await tick();
    assert.equal(gone.requests.length,0);
    assert.equal(gone.writes(),0);
    const h=mount(slug);
    h.replay();
    await tick();
    assert.equal(h.requests.length,1);
    const data=sample();
    h.reply(0,data);
    await tick();
    assert.equal(h.state().data,data);
    assert.equal(h.writes(),1);
    h.unmount();
  });
  test(slug+' replay ignores the older reply',async()=>{
    const h=mount(slug);
    await tick();
    h.replay();
    await tick();
    assert.ok(h.requests[0].options.signal.aborted);
    const latest=sample();
    h.reply(1,latest);
    await tick();
    h.reply(0,sample());
    await tick();
    assert.equal(h.state().data,latest);
    assert.equal(h.writes(),1);
    h.unmount();
  });
  test(slug+' leaves loading on HTTP, HTML, JSON and display schema errors',async()=>{
    for(const failure of ['http','html','json','shape']){
      const h=mount(slug);
      await tick();
      h.requests[0].resolve({
        ...response(failure==='shape'?{}:sample(),failure==='html'?{'content-type':'text/html'}:{}),
        ok:failure!=='http',
        ...(failure==='json'?{json:async()=>{throw Error('bad json');}}:{}),
      });
      await tick();
      assert.equal(h.state().loading,false,failure);
      assert.equal(h.state().data,null);
      assert.ok(h.state().error);
      assert.equal(h.timers.size,0);
      h.unmount();
    }
  });
  test(slug+' discards a completed owner catalog and a late owner body on role changes',async()=>{
    const h=mount(slug);
    h.show(true);
    await tick();
    const privateView=sample();
    h.requests[0].resolve(response(privateView,{'X-Catalog-Access':'owner'}));
    await tick();
    assert.equal(h.state().data,privateView);
    assert.equal(h.show(false).data,null);
    await tick();
    h.show(true);
    await tick();
    const body=Promise.withResolvers();
    h.requests[2].resolve({...response(null,{'X-Catalog-Access':'owner'}),json:()=>body.promise});
    await tick();
    assert.equal(h.show(false).data,null);
    await tick();
    const publicView=sample();
    h.requests[3].resolve(response(publicView,{'X-Catalog-Access':'public'}));
    await tick();
    body.resolve(privateView);
    await tick();
    assert.equal(h.state().data,publicView);
    assert.equal(h.timers.size,0);
    h.unmount();
  });
};
