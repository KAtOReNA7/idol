'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {parseHTML} = require('linkedom');
const {createElement:h, act} = require('react');
const compiled = {exports:{}};
const source = require('esbuild').buildSync({
  stdin:{resolveDir:process.cwd(),contents:[
    "export {default as Manage} from './app/manage/page';",
    "export {default as Relations} from './app/manage/relations/page';",
    "export {default as Zap} from './app/manage/relations/billlie-zap/page';",
    "export {default as Careers} from './app/manage/careers/page';",
    "export {default as Photos} from './app/manage/photos/page';",
    "export {default as Posters} from './app/manage/posters/page';",
  ].join('\n')},
  bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',
  external:['react','react/*','react-dom','react-dom/*','lucide-react'],loader:{'.css':'empty'},
}).outputFiles[0].text;
require('node:vm').compileFunction(source,['module','exports','require'])(compiled,compiled.exports,require);
const {Manage,Relations,Zap,Careers,Photos,Posters}=compiled.exports;

async function mount(t,Page,handle,storage={}) {
  const {window}=parseHTML('<html><body><div id="root"></div></body></html>');
  const {document}=window;
  const requests=[];
  const env={
    window,document,Element:window.Element,HTMLElement:window.HTMLElement,Event:window.Event,
    IS_REACT_ACT_ENVIRONMENT:true,location:new URL('https://site.invalid/manage?member=recTestA'),
    localStorage:storage,confirm:()=>true,
    fetch:async (url,options={})=>{
      const request={url,method:options.method??'GET',body:options.body?JSON.parse(options.body):null,signal:options.signal};
      requests.push(request);
      const result=await handle(request);
      return result instanceof Response ? result : Response.json(result);
    },
  };
  const saved=Object.fromEntries(Object.keys(env).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  Object.assign(globalThis,env);
  const container=document.getElementById('root');
  const root=require('react-dom/client').createRoot(container);
  t.after(async()=>{
    try {await act(async()=>root.unmount());}
    finally {
      for(const [key,descriptor] of Object.entries(saved)){
        if(descriptor)Object.defineProperty(globalThis,key,descriptor);
        else delete globalThis[key];
      }
    }
  });
  await act(async()=>root.render(h(Page)));
  const find=selector=>container.querySelector(selector);
  const button=text=>[...container.querySelectorAll('button')].find(node=>node.textContent===text);
  const click=async text=>{
    const node=button(text);
    assert.ok(node,'No button '+text);
    assert.equal(node.disabled,false,'Disabled button '+text);
    await act(async()=>node.click());
  };
  return {container,find,button,click,requests,window};
}

const original={cnName:'甲',country:['中国'],birthDate:'2000-01-01',role:[],status:'active'};
for(const [Page,path] of [[Photos,'photos'],[Posters,'posters']]){
  test(path+' import preserves its navigation if the batch cannot be loaded',async t=>{
    const {find,requests}=await mount(t,Page,()=>Response.json({}, {status:503}));
    assert.deepEqual(requests.map(r=>[r.method,r.url]),[['GET','/api/manage/'+path]]);
    const header=find('.manage-header');
    assert.deepEqual([...header.querySelectorAll('a')].map(a=>[a.textContent,a.getAttribute('href')]),[
      ['stage.','/'],['我的放映室','/'],['作品库','/?view=works'],['成员档案','/?view=members'],['团体索引','/?view=groups'],
    ]);
    assert.equal(header.querySelector('.private-pill').textContent,'管理页仅本人可见');
    assert.equal(find('a.text-button').getAttribute('href'),'/manage');
  });
}
const member={
  ready:true,recordId:'recTestA',revision:'a'.repeat(64),name:'Test A',values:original,
  options:{country:['中国'],role:[],status:['active','paused']},
};
const savedMember=body=>({
  saved:true,verified:true,operationId:body.operationId,recordId:body.recordId,
  revision:'b'.repeat(64),values:{...original,...body.values},
});
const list={members:[{id:'recTestA',name:'Test A',stageName:'A',cnName:'甲',groupIds:[]}],groups:[]};
const directory=(manifest='a')=>({
  ready:true,capturedAt:'2026-10-11T01:02:03.000Z',
  parts:[1,2].map(part=>({part,bytes:part*1000000,
    url:'/api/manage/backup?snapshot=00000000-0000-4000-8000-000000000000&manifest='+manifest.repeat(64)+'&part='+part})),
});
const backupReader=read=>request=>{
  if(request.url==='/api/manage/backup')return read();
  return manager(()=>member)(request);
};
test('reopening backup drops old download links before the new read and supports retry after failure',async t=>{
  const slow=Promise.withResolvers();
  const replies=[directory(),slow.promise,directory('b')];
  const ui=await mount(t,Manage,backupReader(()=>replies.shift()));
  const links=()=>[...ui.container.querySelectorAll('.backup-parts a')].map(a=>a.getAttribute('href'));
  await ui.click('资料备份');
  assert.deepEqual(links(),directory().parts.map(p=>p.url));
  await ui.click('成员资料');
  await ui.click('资料备份');
  assert.deepEqual(links(),[]);
  assert.match(ui.find('.manage-backup').textContent,/正在读取备份目录/);
  await act(async()=>slow.resolve(Response.json({},{status:503})));
  assert.deepEqual(links(),[]);
  assert.match(ui.find('.manage-backup [role=alert]').textContent,/未能打开/);
  await ui.click('重新加载备份');
  assert.deepEqual(links(),directory('b').parts.map(p=>p.url));
  assert.ok(!ui.find('.manage-backup [role=alert]'));
  assert.ok(ui.requests.every(r=>r.method==='GET' && !r.url.includes('part=')));
});
test('an old backup response cannot replace the latest directory, including while photos are being prepared',async t=>{
  const slow=Promise.withResolvers();
  const replies=[slow.promise,{ready:false},directory('b')];
  const ui=await mount(t,Manage,backupReader(()=>replies.shift()));
  await ui.click('资料备份');
  const first=ui.requests.at(-1);
  await ui.click('成员资料');
  assert.equal(first.signal.aborted,true);
  await ui.click('资料备份');
  assert.ok(!ui.find('.backup-parts'));
  await act(async()=>slow.resolve(directory()));
  assert.ok(!ui.find('.backup-parts'));
  await ui.click('刷新备份状态');
  assert.equal(ui.find('.backup-parts a').getAttribute('href'),directory('b').parts[0].url);
});
test('only a dated and internally consistent set of download parts appears',async t=>{
  const [one,two]=directory().parts;
  const malformed=[{capturedAt:'invalid'},{parts:null},{parts:[]},{parts:[null]},
    {parts:[one,one]},{parts:[two]},{parts:[one,{...two,bytes:-1}]},
    {parts:[one,{...two,url:one.url}]},{parts:[one,directory('b').parts[1]]},
    {parts:[{...one,url:'/api/export'}]}];
  const replies=[...malformed.map(p=>({...directory(),...p})),directory()];
  const ui=await mount(t,Manage,backupReader(()=>replies.shift()));
  await ui.click('资料备份');
  for(let index=0;index<malformed.length;index++){
    assert.ok(!ui.find('.backup-parts'));
    assert.ok(ui.find('.manage-backup [role=alert]'));
    await ui.click('重新加载备份');
  }
  assert.equal(ui.container.querySelectorAll('.backup-parts a').length,2);
});
const manager=(read,post)=>request=>{
  if(request.url==='/api/catalog?shape=display-v1')return list;
  if(request.url==='/api/manage/members?id=recTestA')return read();
  if(request.url==='/api/manage/members'&&request.method==='POST')return post(request.body);
  throw Error('Unexpected request '+request.url);
};
async function editStatus(ui){
  const select=ui.find('.manage-facts select');
  Object.defineProperty(select,'value',{value:'paused',configurable:true});
  ui.find('input[type=date]').checkValidity=()=>true;
  await act(async()=>select.dispatchEvent(new ui.window.Event('change',{bubbles:true})));
  assert.ok(ui.find('.unsaved'));
}

test('member detail rejects another identity, invalid fields and malformed revisions',async t=>{
  const rows=[{...member,recordId:'recTestB'},{...member,revision:'bad'},{...member,values:{...original,role:null}},member];
  const ui=await mount(t,Manage,manager(()=>rows.shift()));
  for(let i=0;i<3;i++){
    assert.ok(!ui.find('.manage-facts'));
    assert.ok(ui.find('.save-message.error'));
    await ui.click('重新打开资料');
  }
  assert.equal(ui.find('.manage-facts input').value,'甲');
});
test('a conflict followed by a wrong-member refresh cannot replace the draft or its owner',async t=>{
  const wrong={...member,recordId:'recTestB',name:'Test B',values:{...original,cnName:'乙'}};
  const newer={...member,revision:'d'.repeat(64),values:{...original,cnName:'甲改'}};
  const rows=[member,wrong,newer];
  const ui=await mount(t,Manage,manager(()=>rows.shift(),()=>Response.json({error:'EDIT_CONFLICT',message:'冲突'},{status:409})));
  await editStatus(ui);
  await ui.click('保存成员资料');
  await ui.click('刷新资料并保留输入');
  assert.equal(ui.find('.manage-facts input').value,'甲');
  assert.ok(ui.find('.unsaved'));
  await ui.click('刷新资料并保留输入');
  assert.equal(ui.find('.manage-facts input').value,'甲改');
  assert.ok(ui.find('.unsaved'));
  const posts=ui.requests.filter(r=>r.method==='POST');
  assert.equal(posts.length,1);
  assert.equal(posts[0].body.recordId,'recTestA');
});
for(const [reason,patch] of Object.entries({
  'wrong member':{recordId:'recTestB',values:{...original,cnName:'乙'}},
  'wrong operation':{operationId:'other'},
  'unverified':{verified:false},
  'unchanged revision':{revision:member.revision},
  'invalid revision':{revision:'unknown'},
  'mismatched value':{values:original},
  'incomplete values':{values:{status:'paused'}},
  'no saved result':{saved:false,values:undefined},
})){
  test('member save keeps the draft and reuses the exact operation on '+reason,async t=>{
    const posts=[];
    const ui=await mount(t,Manage,manager(()=>member,body=>{
      posts.push(body);
      return posts.length===1?{...savedMember(body),...patch}:savedMember(body);
    }));
    await editStatus(ui);
    await ui.click('保存成员资料');
    assert.ok(ui.find('.unsaved'));
    assert.equal(ui.find('.manage-facts input').value,'甲');
    assert.equal(ui.find('.manage-facts select').disabled,true);
    assert.ok(ui.find('.save-message.error'));
    await ui.click('核对上次保存');
    assert.equal(posts.length,2);
    assert.deepEqual(posts[0],posts[1]);
    assert.deepEqual(posts[0].values,{status:'paused'});
    assert.ok(!ui.find('.unsaved'));
    assert.equal(ui.find('.save-message').textContent,'已保存');
    assert.equal(ui.find('.manage-facts select').disabled,false);
  });
}

const batches=[
  [Relations,'reviewed-five-relations-20261018','/api/manage/relations',5,'五'],
  [Zap,'reviewed-billlie-zap-seven-relations-20261018','/api/manage/relations/billlie-zap',7,'七'],
];
for(const [Page,batch,endpoint,count,countText] of batches){
  const action='新增这'+countText+'条空白关联';
  const pairs=Array.from({length:count},(_,i)=>({
    memberId:'recTest'+i,workId:'recWork',memberName:'Test '+i,song:'Synthetic',videoId:'12345678901',
    recordId:'recResult'+i,revision:'b'.repeat(64),
  }));
  const blank={batch,token:'a'.repeat(64),missing:count,pairs:pairs.map(p=>({...p,recordId:null,revision:null}))};
  const live={batch,token:'b'.repeat(64),missing:0,pairs:pairs.map(p=>({...p,revision:'c'.repeat(64)}))};
  const receipt=body=>({batch,saved:true,verified:true,operationId:body.operationId,pairs});
  test(endpoint+' shows who needs a separate check and stops offering a stale empty batch',async t=>{
    const message='《Synthetic》Test 0 已有个人评分记录，请单独核对。未新增关联。';
    const replies=[blank,Response.json({error:'EDIT_CONFLICT',message},{status:409}),live];
    const ui=await mount(t,Page,()=>replies.shift());
    assert.equal(ui.button(action).disabled,false);
    await ui.click('核对当前状态');
    assert.equal(ui.find('[role=alert]').textContent,message);
    assert.ok(!ui.find('li')&&ui.button(action).disabled);
    await act(async()=>ui.button(action).click());
    await ui.click('核对当前状态');
    assert.ok(!ui.find('[role=alert]')&&ui.find('li').textContent.includes('recResult0'));
    assert.ok(ui.button(action).disabled);
    assert.deepEqual(ui.requests.map(r=>r.method),['GET','GET','GET']);
  });
  test(endpoint+' a partially populated batch stays visible but cannot create new records',async t=>{
    const partial={...blank,missing:count-1,pairs:[pairs[0],...blank.pairs.slice(1)]};
    const ui=await mount(t,Page,()=>partial);
    assert.ok(ui.find('li').textContent.includes('recResult0'));
    assert.equal(ui.container.querySelectorAll('li').length,count);
    assert.ok(ui.button(action).disabled);
    await act(async()=>ui.button(action).click());
    assert.ok(ui.requests.every(r=>r.method==='GET'));
  });
  test(endpoint+' shows the latest read, with no stale success after a different record appears',async t=>{
    let reads=0;
    const ui=await mount(t,Page,request=>{
      if(request.method==='POST')return receipt(request.body);
      reads++;
      if(reads===1)return blank;
      if(reads===2)return live;
      return {...live,pairs:live.pairs.map(p=>({...p,recordId:p.recordId+'New',revision:'d'.repeat(64)}))};
    });
    await ui.click(action);
    assert.ok(ui.requests.every(request=>request.url===endpoint));
    assert.ok(ui.find('[role=status]'));
    assert.ok(ui.find('li').textContent.includes('c'.repeat(64)));
    await ui.click('核对当前状态');
    assert.ok(!ui.find('[role=status]'));
    assert.ok(ui.find('li').textContent.includes('d'.repeat(64)));
    assert.ok(ui.button(action).disabled);
  });
  test(endpoint+' ignores a superseded preview and never enables a stale creation',async t=>{
    const slow=Promise.withResolvers();
    let reads=0;
    const ui=await mount(t,Page,()=>++reads===1?slow.promise:live);
    await ui.click('核对当前状态');
    await act(async()=>slow.resolve(blank));
    assert.equal(reads,2);
    assert.ok(ui.button(action).disabled);
    assert.ok(ui.find('li').textContent.includes('recResult0'));
  });
  test(endpoint+' rejects a foreign preview, duplicate identities and inconsistent counts',async t=>{
    const rows=[
      {...blank,batch:'wrong'},
      {...blank,pairs:blank.pairs.map(()=>blank.pairs[0])},
      {...blank,missing:0},
      blank,
    ];
    const ui=await mount(t,Page,()=>rows.shift());
    for(let i=0;i<3;i++){
      assert.ok(ui.button(action).disabled);
      assert.ok(ui.find('[role=alert]'));
      await ui.click('核对当前状态');
    }
    assert.equal(ui.button(action).disabled,false);
  });
  test(endpoint+' preserves operation identity until the receipt and fresh read agree',async t=>{
    const posts=[];
    const failures=[
      {verified:false},{batch:'foreign'},{operationId:'other'},
      {pairs:pairs.map((row,i)=>i?row:{...row,workId:'recOther'})},
      {pairs:pairs.map(row=>({...row,recordId:'recDuplicate'}))},
    ];
    const ui=await mount(t,Page,request=>{
      if(request.method!=='POST')return posts.length===0?blank:live;
      posts.push(request.body);
      return {...receipt(request.body),...failures[posts.length-1]};
    });
    await ui.click(action);
    for(let i=0;i<failures.length;i++){
      assert.ok(!ui.find('[role=status]'));
      assert.ok(ui.find('[role=alert]'));
      await ui.click('重试同一次操作');
    }
    assert.ok(ui.find('[role=status]'));
    assert.equal(posts.length,failures.length+1);
    for(const request of posts)assert.deepEqual(request,posts[0]);
    assert.deepEqual(Object.keys(posts[0]).sort(),['operationId','token']);
  });
  test(endpoint+' a lost response and a failed read never start a new operation',async t=>{
    let posted=0;
    const ui=await mount(t,Page,request=>{
      if(request.method==='POST'){
        if(++posted===1)throw Error('offline');
        return receipt(request.body);
      }
      if(posted===2)throw Error('offline');
      return posted?live:blank;
    });
    await ui.click(action);
    await ui.click('核对当前状态');
    await ui.click('重试同一次操作');
    assert.ok(!ui.find('[role=status]'));
    assert.ok(ui.find('[role=alert]'));
    await ui.click('重试同一次操作');
    assert.ok(ui.find('[role=status]'));
    const requests=ui.requests.filter(r=>r.method==='POST');
    assert.equal(requests.length,3);
    for(const request of requests)assert.deepEqual(request.body,requests[0].body);
  });
  test(endpoint+' only confirms when the fresh records are the ones named in the receipt',async t=>{
    let reads=0;
    const other={...live,pairs:live.pairs.map((p,i)=>i?p:{...p,recordId:'recDifferent'})};
    const ui=await mount(t,Page,request=>{
      if(request.method==='POST')return receipt(request.body);
      return [blank,other,live][reads++];
    });
    await ui.click(action);
    assert.ok(ui.find('[role=alert]'));
    assert.ok(!ui.find('[role=status]'));
    assert.ok(ui.find('li').textContent.includes('recDifferent'));
    await ui.click('重试同一次操作');
    assert.ok(ui.find('[role=status]'));
    assert.ok(ui.find('li').textContent.includes('recResult0'));
    const posts=ui.requests.filter(r=>r.method==='POST');
    assert.deepEqual(posts[0].body,posts[1].body);
  });
}

function careerAnswer({body,url}){
  const operationId=body?.operationId??new URL(url,'https://site.invalid').searchParams.get('operationId');
  if(body?.action==='preview')return {
    operationId,expected:{snapshot:'fixture',epoch:1,schemaHash:'a'.repeat(64),batchHash:'b'.repeat(64)},
    memberCount:1,claimCount:1,applied:0,revisions:{recTestA:'c'.repeat(64)},
    rows:[{memberId:'recTestA',name:'Test A',changes:[{field:'role',before:'',after:['主唱']}]}],
  };
  const applied=body?.action==='apply'?1:0;
  return {operationId,applied,recorded:applied,total:1,complete:!!applied,
    rows:[{memberId:'recTestA',state:applied?'verified':'pending',rollbackEligible:!!applied,conflictReason:null}]};
}
for(const mode of ['denied','quota','not-persisted']){
  test('career preview and status remain readable when storage is '+mode+', writes stay recoverable',async t=>{
    let broken=true,stored=null;
    const storage={
      getItem(){if(broken&&mode==='denied')throw Error('denied');return stored;},
      setItem(_,value){if(broken&&mode==='quota')throw Error('quota');if(!broken)stored=value;},
    };
    const ui=await mount(t,Careers,careerAnswer,storage);
    await ui.click('预览本批资料');
    assert.ok(ui.container.textContent.includes('Test A'));
    await ui.click('核对本次状态');
    assert.ok(ui.find('[role=status]'));
    assert.equal(ui.requests.length,2);
    await ui.click('确认更新预览资料');
    assert.equal(ui.requests.length,2);
    assert.ok(ui.find('[role=alert]'));
    assert.equal(ui.button('预览本批资料').disabled,false);
    broken=false;
    await ui.click('确认更新预览资料');
    assert.equal(ui.requests.length,3);
    assert.deepEqual(JSON.parse(stored),{operationId:ui.requests[0].body.operationId});
    assert.equal(ui.requests[2].body.operationId,ui.requests[0].body.operationId);
    assert.ok(ui.container.textContent.includes('本批更新完成'));
  });
}
test('career status checks a stored operation without writing over it',async t=>{
  const operationId=crypto.randomUUID();
  let writes=0;
  const storage={getItem:()=>JSON.stringify({operationId}),setItem(){writes++;throw Error('quota');}};
  const ui=await mount(t,Careers,careerAnswer,storage);
  assert.ok(ui.button('预览本批资料').disabled);
  await ui.click('核对本次状态');
  assert.equal(writes,0);
  assert.equal(ui.requests[0].method,'GET');
  assert.ok(ui.requests[0].url.endsWith(operationId));
  assert.equal(ui.button('预览本批资料').disabled,false);
});
test('a career operation started in another tab wins over an unsubmitted preview',async t=>{
  let stored=null,writes=0;
  const storage={getItem:()=>stored,setItem(){writes++;}};
  const ui=await mount(t,Careers,careerAnswer,storage);
  await ui.click('预览本批资料');
  const operationId=crypto.randomUUID();
  stored=JSON.stringify({operationId});
  await ui.click('确认更新预览资料');
  assert.equal(writes,0);
  assert.equal(ui.requests.length,1);
  assert.ok(ui.button('预览本批资料').disabled);
  assert.ok(!ui.container.textContent.includes('Test A'));
  await ui.click('核对本次状态');
  assert.ok(ui.requests[1].url.endsWith(operationId));
  assert.equal(ui.button('预览本批资料').disabled,false);
});
test('career status cannot clear a recovery guard for an unrelated or inconsistent response',async t=>{
  const operationId=crypto.randomUUID();
  const storage={getItem:()=>JSON.stringify({operationId})};
  const outcomes=[{operationId:'wrong'},{complete:true},{applied:1},{}];
  const ui=await mount(t,Careers,request=>({...careerAnswer(request),...outcomes.shift()}),storage);
  for(let i=0;i<3;i++){
    await ui.click('核对本次状态');
    assert.ok(ui.find('[role=alert]'));
    assert.ok(ui.button('预览本批资料').disabled);
  }
  await ui.click('核对本次状态');
  assert.equal(ui.button('预览本批资料').disabled,false);
  assert.ok(ui.requests.every(r=>r.method==='GET'));
});
test('an interrupted career write stops and rechecks the persisted identity before resuming',async t=>{
  let stored=null,applies=0;
  const storage={getItem:()=>stored,setItem:(_,value)=>{stored=value;}};
  const ui=await mount(t,Careers,request=>{
    if(request.body?.action==='apply'&&++applies===1)throw Error('offline');
    return careerAnswer(request);
  },storage);
  await ui.click('预览本批资料');
  await ui.click('确认更新预览资料');
  const {operationId}=JSON.parse(stored);
  assert.equal(applies,1);
  assert.ok(ui.button('预览本批资料').disabled);
  assert.ok(ui.button('确认更新预览资料').disabled);
  await ui.click('核对本次状态');
  await ui.click('确认更新预览资料');
  assert.equal(applies,2);
  assert.ok(ui.requests.every(r=>r.body?r.body.operationId===operationId:r.url.endsWith(operationId)));
  assert.ok(ui.container.textContent.includes('本批更新完成'));
});
