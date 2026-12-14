'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {compileFunction} = require('node:vm');
const {buildSync} = require('esbuild');
const {parseHTML} = require('linkedom');
const {act,createElement:h} = require('react');
const {scoreFixture} = require('./browser/score-fixture.cjs');

// Real React portals and the isolated personal-score store. No network or browser.
const bundle = buildSync({
  stdin:{resolveDir:process.cwd(),contents:[
    "export {PublicAccessProvider} from './components/public-access';",
    "export {WorkDetail} from './components/catalog/work-detail';",
  ].join('\n')},
  write:false,bundle:true,platform:'node',format:'cjs',jsx:'automatic',metafile:true,
  external:['react','react/*','react-dom','react-dom/*'],loader:{'.css':'empty'},
});
assert.ok(!Object.keys(bundle.metafile.inputs).some(name=>name.endsWith('snapshot.json')));
const compiled = {exports:{}};
compileFunction(bundle.outputFiles[0].text,['module','exports','require'])(compiled,compiled.exports,require);
const {PublicAccessProvider,WorkDetail} = compiled.exports;
const otherVideo = 'BBBBBBBBBBB';
const otherUrl = 'https://youtu.be/'+otherVideo;

async function mount(t,slug='atheart',native=false){
  const fixture=scoreFixture(slug);
  const {catalog}=await fixture.read();
  const [work]=catalog.works, [member]=catalog.members;
  const videoId=new URL(work.url).searchParams.get('v');
  const rating={id:'recSyntheticRating',name:'Synthetic',photo:null,workIds:[work.id],memberIds:[member.id],
    score:null,stylingScore:null,memory:'',note:'',verification:''};
  const {window}=parseHTML('<html><body><div id="root"></div></body></html>');
  const {document}=window;
  const posts=[],replies=[],reads=[],refreshes=[],nativePosts=[];
  const env={
    window,document,Element:window.Element,HTMLElement:window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true,
    location:new URL('https://site.invalid/?view=works'),history:{state:null},
    addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window),
    requestAnimationFrame:fn=>fn(),
    fetch(url,options={}){
      if(url==='/api/records?table=works&id='+work.id&&!options.method){
        reads.push(url);
        return Promise.resolve(Response.json({table:'works',recordId:work.id,revision:'a'.repeat(64),
          values:{score:null,stageScore:null,note:'',watched:''},watchedOptions:[]}));
      }
      if(native&&url==='/api/records?table=ratings&id='+rating.id&&!options.method){
        reads.push(url);
        return Promise.resolve(Response.json({table:'ratings',recordId:rating.id,revision:'a'.repeat(64),
          values:{score:null,stylingScore:null,memory:'',note:''},watchedOptions:[]}));
      }
      if(native&&url==='/api/save'&&options.method==='POST'){
        const pending=Promise.withResolvers();
        nativePosts.push({...pending,body:JSON.parse(options.body)});
        return pending.promise;
      }
      assert.equal(url,'/api/personal-mv-ratings');
      assert.equal(options.method,'POST');
      const body=JSON.parse(options.body);
      const response=Promise.resolve(replies.shift()??fixture.save(body))
        .then(([status,result])=>Response.json(result,{status}));
      posts.push({body,raw:options.body,response});
      return response;
    },
  };
  const saved=Object.fromEntries(Object.keys(env).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  Object.assign(globalThis,env);
  document.oninput=null;
  const container=document.getElementById('root');
  const root=require('react-dom/client').createRoot(container);
  const interruptNative=()=>act(async()=>{
    for(const pending of nativePosts)pending.resolve(Response.json({error:'SAVE_UNRESOLVED'},{status:503}));
    await new Promise(resolve=>setImmediate(resolve));
  });
  t.after(async()=>{
    try{await interruptNative();await act(async()=>root.unmount());}
    finally{
      fixture.close();
      for(const [key,descriptor] of Object.entries(saved)){
        if(descriptor)Object.defineProperty(globalThis,key,descriptor);
        else delete globalThis[key];
      }
    }
  });
  const find=selector=>container.querySelector(selector);
  const form=()=>find('.personal-score-form');
  const fields=()=>[...form().querySelectorAll('input')];
  const action=()=>form().querySelector('.editor-actions button');
  const render=({url=work.url,access=true,writable=true,scope=catalog.personalMvRatings.scope,mode='live',view='mv',person=member.id}={})=>act(async()=>{
    const selected={...work,url,ratingIds:native?[rating.id]:[]};
    const data={...catalog,works:[selected],mode,ratings:native?[{...rating,memberIds:[person]}]:[],
      personalMvRatings:{...catalog.personalMvRatings,scope,writable}};
    root.render(h(PublicAccessProvider,{canEdit:access},
      h(WorkDetail,{work:selected,data,initialView:view,onSaved:()=>refreshes.push(true)})));
  });
  const click=async button=>{
    assert.ok(button);
    assert.equal(button.disabled,false);
    await act(async()=>{
      const start=posts.length;
      button.click();
      await Promise.all(posts.slice(start).map(p=>p.response));
      await new Promise(resolve=>setImmediate(resolve));
    });
  };
  const open=async()=>{
    const select=find('.personal-mv-picker select');
    if(select){
      assert.ok([...select.querySelectorAll('option')].some(o=>o.value===member.id));
      await act(async()=>{
        select.querySelector('option[value="'+member.id+'"]').selected=true;
        select.dispatchEvent(new window.Event('change',{bubbles:true}));
      });
    }else{
      await click(find('[data-score-member="'+member.id+'"] .credit-score-action'));
    }
    assert.ok(form());
    assert.equal(form().id,'personal-mv-'+work.id+'-'+member.id);
  };
  const type=async(input,value)=>{
    assert.equal(input.disabled,false);
    await act(async()=>{
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,value);
      input.dispatchEvent(new window.Event('input',{bubbles:true}));
    });
    assert.equal(input.value,value);
  };
  const edit=(index,value)=>type(fields()[index],value);
  const fill=async()=>{
    await open();
    await edit(0,'0');
    await edit(1,'8.4');
    assert.equal(form().getAttribute('data-dirty'),'true');
  };
  const block=(status,error)=>replies.push([status,{error,message:'合成响应'}]);
  const delaySave=async()=>{
    const pending=Promise.withResolvers();
    replies.push(pending.promise);
    await act(async()=>action().click());
    assert.equal(posts.length,1);
    assert.equal(action().disabled,true);
    return async result=>act(async()=>{
      pending.resolve(result);
      await posts[0].response;
      await new Promise(resolve=>setImmediate(resolve));
    });
  };
  const pending=()=>{
    assert.equal(action().textContent,'核对上次保存');
    assert.equal(form().getAttribute('data-navigation-blocked'),'true');
    assert.ok(fields().every(input=>input.disabled));
    assert.deepEqual(fields().map(input=>input.value),['0','8.4']);
  };
  await render();
  return {fixture,work,member,otherMember:catalog.members[1],videoId,posts,reads,refreshes,nativePosts,interruptNative,
    find,form,fields,action,click,open,type,edit,fill,render,block,pending,delaySave};
}

for(const slug of ['atheart','witchx']){
  for(const outcome of ['accepted','conflict']){
    test(slug+' ignores a late '+outcome+' on the previous notebook',async t=>{
      const p=await mount(t,slug);
      await p.fill();
      const answer=await p.delaySave();
      const body=p.posts[0].body;
      await p.render({scope:'c'.repeat(64)});
      assert.ok(!p.form());
      await p.open();
      await p.edit(0,'2.1');
      await answer(outcome==='accepted'?[200,{...body,saved:true,verified:true,revision:body.revision+1}]
        :[409,{error:'EDIT_CONFLICT'}]);
      assert.deepEqual(p.fields().map(field=>field.value),['2.1','']);
      assert.equal(p.refreshes.length,0);
      assert.equal(p.posts.length,1);
    });
  }
  for(const phase of ['in flight','unconfirmed']){
    test(slug+' never exposes '+phase+' operations in a new notebook',async t=>{
      const p=await mount(t,slug,true);
      await p.click(p.find('[data-score-kind="native"] button,.cast-card .editor-open'));
      await p.type(p.find('.work-aside .editor input'),'9.2');
      await p.type(p.find('.cast-section .editor input'),'0');
      await p.click(p.find('.work-aside .editor-actions button'));
      await p.click(p.find('.cast-section .editor-actions button'));
      assert.deepEqual(p.nativePosts.map(row=>row.body.table),['works','ratings']);
      if(phase==='unconfirmed')await p.interruptNative();
      for(const section of ['.work-aside','.cast-section']){
        assert.ok(p.find(section+' .editor[data-navigation-blocked="true"]'));
        const submit=p.find(section+' .editor-actions button');
        assert.equal(submit.disabled,phase==='in flight');
        assert.equal(submit.textContent.includes('核对上次保存'),phase==='unconfirmed');
      }
      await p.render({scope:'c'.repeat(64)});
      if(phase==='in flight')await act(async()=>{
        for(const {resolve,body} of p.nativePosts){
          const values=body.table==='works'?{score:null,stageScore:null,note:'',watched:''}
            :{score:null,stylingScore:null,memory:'',note:''};
          resolve(Response.json({...body,values:{...values,...body.values},revision:'b'.repeat(64),saved:true,verified:true}));
        }
      });
      await p.interruptNative();
      assert.equal(p.refreshes.length,0);
      assert.ok(!p.find('[data-dirty="true"],[data-navigation-blocked="true"],.cast-section .editor input'));
      assert.equal(p.find('.work-aside .editor input').value,'');
      assert.equal(p.find('.work-aside .editor-actions button').disabled,true);
      assert.doesNotMatch(p.find('.watch-save-context').textContent,/待核对|请先等待|有 \d+ 条未保存/);
      assert.equal(p.nativePosts.length,2);
    });
  }
  test(slug+' changing the notebook cannot reuse the work or historical member editor',async t=>{
    const p=await mount(t,slug,true);
    const workInput=()=>p.find('.work-aside .editor input');
    const memberInput=()=>p.find('.cast-section .editor input');
    const openMember=()=>p.click(p.find('[data-score-kind="native"] button,.cast-card .editor-open'));
    await openMember();
    await p.type(workInput(),'9.2');
    await p.type(memberInput(),'0');
    const work=workInput(),member=memberInput();
    await p.render({scope:'c'.repeat(64)});
    assert.ok(!p.find('[data-dirty="true"],[data-navigation-blocked="true"]'));
    assert.ok(workInput()!==work);
    assert.equal(workInput().value,'');
    assert.ok(!memberInput());
    await openMember();
    assert.ok(memberInput()!==member);
    assert.equal(memberInput().value,'');
    assert.equal(p.posts.length,0);
    assert.equal(p.reads.length,4);
  });
}

// A history-only row can gain a public photo credit after the next read.
// The inline editor must not be exchanged for a fresh portal in that render.
for (const slug of ['atheart','witchx']) {
  for (const url of [otherUrl,'']) for (const phase of ['draft','saving','unconfirmed']) {
    test(slug+' retains an inline '+phase+' when the '+(url?'alternate':'empty')+' video regains credits',async t=>{
      const p=await mount(t,slug,true);
      await p.render({url});
      await p.click(p.find('.cast-card .editor-open'));
      const editor=()=>p.find('.cast-card .editor');
      const previous=editor();
      const fields=()=>[...editor().querySelectorAll('input')];
      const save=()=>editor().querySelector('.editor-actions button');
      await p.type(fields()[0],'0');
      await p.type(fields()[1],'8.4');
      if (phase!=='draft') await p.click(save());
      if (phase==='unconfirmed') await p.interruptNative();
      const reads=p.reads.length;
      await p.render();
      assert.ok(editor()===previous,'history editor was replaced');
      assert.deepEqual(fields().map(n=>n.value),['0','8.4']);
      assert.equal(previous.dataset.dirty,'true');
      assert.equal(previous.dataset.navigationBlocked==='true',phase!=='draft');
      if (slug==='atheart') {
        const card=p.find('.cast-card');
        let scrolled=false,focused=false;
        card.scrollIntoView=()=>{scrolled=true;};
        const target=phase==='draft'?p.find('.cast-card .score-recovery button'):phase==='saving'?card:save();
        assert.ok(target);
        target.focus=()=>{focused=true;};
        await p.click(p.find('[data-score-member="'+p.member.id+'"] button.credit-score-action'));
        assert.ok(scrolled&&focused,'the other photo must lead to the existing editor');
        assert.ok(editor()===previous);
        assert.equal(p.reads.length,reads);
        assert.equal(p.find('.cast-section').querySelectorAll('.editor').length,1);
      }
      if (phase==='draft') {
        assert.ok(save().disabled);
        assert.ok(p.find('.cast-card .score-recovery'));
        assert.equal(p.nativePosts.length,0);
        await p.render({url});
        assert.ok(editor()===previous);
        assert.deepEqual(fields().map(n=>n.value),['0','8.4']);
        await p.click(save());
      } else {
        assert.equal(save().disabled,phase==='saving');
        if (phase==='saving') await p.interruptNative();
        assert.equal(save().textContent,'核对上次保存');
        await p.click(save());
        assert.equal(p.nativePosts.length,2);
        assert.deepEqual(p.nativePosts[1].body,p.nativePosts[0].body);
      }
      const {body}=p.nativePosts[0];
      assert.equal(body.recordId,'recSyntheticRating');
      assert.equal(body.mvVideoId,url?otherVideo:null);
      assert.deepEqual(body.values,{score:0,stylingScore:8.4});
      await p.render({scope:'d'.repeat(64)});
      assert.ok(!p.find('[data-dirty="true"],[data-navigation-blocked="true"],.cast-section .editor input'));
      assert.equal(p.posts.length,0);
    });
  }
}

test('a reassigned ordinary history row must not display the previous member draft',async t=>{
  const p=await mount(t,'witchx',true);
  await p.click(p.find('.cast-card .editor-open'));
  await p.type(p.find('.cast-card .editor input'),'0');
  await p.render({person:p.otherMember.id});
  assert.ok(p.find('[data-native-score-record="recSyntheticRating"][data-photo-member="'+p.otherMember.id+'"]'));
  assert.ok(!p.find('.cast-card .editor input'));
  assert.ok(!p.find('[data-dirty="true"]'));
  assert.equal(p.posts.length,0);
});

for(const slug of ['atheart','witchx']){
  test(slug+' reconciles one saved operation after session and storage errors on the previous MV',async t=>{
    const p=await mount(t,slug);
    await p.fill();
    const initial=p.form();
    assert.ok(p.fixture.arm('lose'));
    await p.click(p.action());
    p.pending();
    assert.equal((await p.fixture.read()).writes,1);
    await p.render({url:otherUrl});
    assert.ok(p.form()===initial);
    for(const [status,error] of [[401,'AUTH_REQUIRED'],[403,'OWNER_ONLY'],[403,'ORIGIN_REJECTED'],[409,'STORAGE_CHANGING'],[409,'SAVE_UNRESOLVED']]){
      p.block(status,error);
      await p.click(p.action());
      p.pending();
      assert.equal(p.form().getAttribute('data-original-mv-score'),p.videoId);
      assert.equal(p.posts.at(-1).raw,p.posts[0].raw);
      assert.equal(p.refreshes.length,0);
    }
    await p.render();
    p.pending();
    await p.click(p.action());
    assert.equal(p.posts.length,7);
    assert.equal(new Set(p.posts.map(x=>x.raw)).size,1);
    assert.equal(p.refreshes.length,1);
    assert.ok(!p.find('[data-navigation-blocked="true"],[data-dirty="true"]'));
    const result=await p.fixture.read();
    assert.equal(result.attempts,2);
    assert.equal(result.writes,1);
    assert.deepEqual(result.catalog.personalMvRatings.entries.map(row=>({...row})),
      [{workId:p.work.id,videoId:p.videoId,memberId:p.member.id,revision:1,score:0,stylingScore:8.4}]);
  });

  test(slug+' preserves an unsaved zero across an unresolved, empty, replaced and restored MV',async t=>{
    const p=await mount(t,slug);
    await p.fill();
    const initial=p.form();
    for(const url of [p.work.url+'&v='+otherVideo,'',otherUrl]){
      await p.render({url});
      assert.ok(p.form()===initial);
      assert.equal(p.form().getAttribute('data-original-mv-score'),p.videoId);
      assert.ok(p.fields().every(field=>field.disabled));
      assert.deepEqual(p.fields().map(field=>field.value),['0','8.4']);
      assert.equal(p.action().textContent,'还原成员评分');
      assert.equal(p.posts.length,0);
    }
    await p.render();
    assert.ok(p.form()===initial);
    assert.equal(p.form().hasAttribute('data-original-mv-score'),false);
    assert.ok(p.fields().every(field=>!field.disabled));
    await p.edit(1,'8.9');
    await p.click(p.action());
    const {body}=p.posts[0];
    assert.deepEqual([body.memberId,body.workId,body.videoId,body.score,body.stylingScore],
      [p.member.id,p.work.id,p.videoId,0,8.9]);
    assert.equal((await p.fixture.read()).writes,1);
  });

  test(slug+' explicitly restoring a stale draft releases the member picker without submitting',async t=>{
    const p=await mount(t,slug);
    await p.fill();
    await p.render({url:otherUrl});
    await p.click(p.action());
    assert.ok(!p.find('[data-dirty="true"],[data-original-mv-score]'));
    assert.equal(p.posts.length,0);
    await p.open();
    assert.deepEqual(p.fields().map(input=>input.value),['','']);
    await p.edit(0,'5');
    await p.render();
    assert.equal(p.form().getAttribute('data-original-mv-score'),otherVideo);
    assert.equal(p.action().textContent,'还原成员评分');
    await p.click(p.action());
    await p.fill();
    await p.click(p.action());
    assert.equal(p.posts.length,1);
    assert.equal(p.posts[0].body.videoId,p.videoId);
    assert.equal((await p.fixture.read()).writes,1);
  });
}

for(const error of ['MV_SOURCE_CHANGED','EDIT_CONFLICT']){
  test(error+' unlocks a rejected operation without erasing its values',async t=>{
    const p=await mount(t);
    await p.fill();
    assert.ok(p.fixture.arm('fail'));
    await p.click(p.action());
    p.pending();
    p.block(409,error);
    await p.click(p.action());
    assert.equal(p.posts[0].raw,p.posts[1].raw);
    assert.equal((await p.fixture.read()).writes,0);
    assert.equal(p.form().hasAttribute('data-navigation-blocked'),false);
    assert.equal(p.form().getAttribute('data-dirty'),'true');
    assert.equal(p.action().textContent,'保存成员评分');
    assert.deepEqual(p.fields().map(input=>input.value),['0','8.4']);
    await p.edit(1,'7.5');
    await p.click(p.action());
    assert.notEqual(p.posts[2].body.operationId,p.posts[0].body.operationId);
    assert.equal((await p.fixture.read()).writes,1);
  });
}

for(const [label,changes] of [
  ['another notebook',{scope:'c'.repeat(64)}],['visitor',{access:false}],
  ['read-only notebook',{writable:false}],['offline snapshot',{mode:'snapshot'}],
]){
  test('an unresolved previous score never reappears after switching to '+label,async t=>{
    const p=await mount(t);
    await p.fill();
    assert.ok(p.fixture.arm('fail'));
    await p.click(p.action());
    p.pending();
    await p.render({url:otherUrl});
    await p.render(changes);
    assert.ok(!p.form());
    assert.ok(!p.find('[data-dirty="true"],[data-navigation-blocked="true"],[data-original-mv-score]'));
    if(!changes.scope)assert.ok(!p.find('[data-score-kind="personal"] .credit-score-action'));
    await p.render();
    assert.ok(!p.form());
    await p.open();
    assert.deepEqual(p.fields().map(input=>input.value),['','']);
    assert.equal(p.action().disabled,true);
    assert.equal(p.posts.length,1);
    assert.equal((await p.fixture.read()).writes,0);
  });
}
