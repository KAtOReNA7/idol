'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {existsSync,readFileSync,readdirSync}=require('node:fs');
const path=require('node:path');

const root=path.resolve(__dirname,'../../..');
const read=file=>readFileSync(path.resolve(root,file),'utf8').replace(/^\uFEFF/,'');
const docs='docs/codex/';
const status=docs+'STATUS.md';
const start=['README.md',...['CODEX-START','CODEX-FIRST-RUN','RESUME','NEXT-COMPUTER-HANDOFF'].map(k=>docs+k+'.md')];
const engineering='apps/idol-site/README.md';
const current=[...start,engineering,'AGENTS.md',status,...['PRD','ACCEPTANCE','AGENTS-MULTI-MACHINE',
  'PROJECT-AUDIT-AND-ROADMAP-20261121','STAGE-OWNER-PREFLIGHT'].map(k=>docs+k+'.md')];
function localLinks(file){
  const links=[...read(file).matchAll(/\]\(([^)\n]+)\)/g)].map(m=>m[1].split('#')[0]);
  return links.filter(url=>url&&!/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url))
    .map(url=>path.resolve(root,path.dirname(file),decodeURIComponent(url)));
}

test('handoffs use one current status page instead of a pinned live version or an obsolete task',()=>{
  for(const file of start){
    assert.ok(localLinks(file).includes(path.resolve(root,status)),file+' must link to '+status);
    assert.doesNotMatch(read(file),/正式站(?:为|是|版本|已到|当前)?\s*[:：]?\s*v\d+|site\/v\d+|codex\/izna-native-integration|等待(?:新版\s*)?IZ\*ONE\s*网页确认/,file);
  }
});

test('the two old playbooks identify their historical scope before any dated instructions',()=>{
  for(const file of ['docs/design-requirements.md','docs/collaboration-playbook.md']){
    const intro=read(file).split(/^## /m,1)[0];
    assert.match(intro,/历史记录/,file);
    for(const dest of ['STATUS','PRD','STAGE-OWNER-PREFLIGHT']){
      assert.ok(intro.includes('(codex/'+dest+'.md)'),file+' → '+dest);
    }
  }
});

test('old model handoffs and the migration snapshot direct readers to the current requirements',()=>{
  for(const date of ['20261029','20261030','20261101']){
    const file=docs+'RESUME-PROMPT-'+date+'.txt';
    const intro=read(file).split('\n',1)[0];
    assert.match(intro,/历史记录/,file);
    for(const name of ['STATUS','PRD','NEXT-COMPUTER-HANDOFF'])assert.ok(intro.includes(docs+name+'.md'),file);
  }
  for(const name of ['ASTRA-HANDOFF','SOL-HANDOFF','CURRENT-STATE']){
    const file=docs+name+'.md';
    const intro=read(file).split(/^## /m,1)[0];
    assert.match(intro,/历史资料|历史记录|已归档/,file);
    for(const target of ['STATUS.md','PRD.md'])assert.ok(intro.includes('('+target+')'),file+' → '+target);
  }
});

test('a new machine checks out the same development branch as the current handoff',()=>{
  const line=read(status).split('\n').find(row=>/^\|\s*开发分支\s*\|/.test(row));
  const branch=line?.match(/`([^`\s]+)`/)?.[1];
  assert.ok(branch && branch!=='main','expected a distinct development branch in STATUS');
  const handoff=docs+'NEXT-COMPUTER-HANDOFF.md';
  for(const file of [handoff,docs+'AGENTS-MULTI-MACHINE.md','AGENTS.md']){
    for(const value of read(file).matchAll(/(?:--branch\s+|\bHEAD\.\.\.origin\/|`)(codex\/[a-zA-Z0-9_./-]+)(?=\s|`|$)/gm)){
      assert.equal(value[1],branch,file);
    }
  }
  const clone=read(handoff).match(/^git clone .+$/m)?.[0];
  assert.ok(clone,handoff);
  assert.equal(clone.match(/--branch\s+(\S+)/)?.[1],branch,handoff);
  assert.ok(localLinks(docs+'CODEX-FIRST-RUN.md').includes(path.resolve(root,handoff)));
  assert.match(clone,/ -c core\.autocrlf=false\b/);
  assert.doesNotMatch(clone,/ --(?:depth|shallow-since|shallow-exclude)\b/);
});

test('delivery guidance covers the current manifests and each original source revision',()=>{
  const guide=read('AGENTS.md');
  const dir='apps/idol-site/data/';
  let total=0;
  for(const name of readdirSync(path.resolve(root,dir)).filter(file=>file.endsWith('-asset-delivery.json'))){
    const file=dir+name;
    const {assets,publicRef}=JSON.parse(read(file));
    const count=assets.filter(entry=>entry.delivery==='remote').length;
    if(!count)continue;
    const row=guide.split('\n').find(line=>line.includes('('+file+')'));
    assert.ok(row?.includes(publicRef),file+' · publicRef');
    assert.ok(row.includes('| '+count.toLocaleString('en-US')+' |'),file+' · remote');
    total+=count;
  }
  assert.ok(total>0 && guide.includes('共 '+total.toLocaleString('en-US')+' 条'),'AGENTS.md · remote total');
});

test('the publication line points to the latest successful formal deployment in evidence',()=>{
  const base=docs+'evidence/';
  const releases=[];
  for(const entry of readdirSync(path.resolve(root,base),{withFileTypes:true})){
    if(!entry.isDirectory())continue;
    const file=base+entry.name+'/publication.json';
    if(!existsSync(path.resolve(root,file)))continue;
    const item=JSON.parse(read(file));
    if(item.status!=='succeeded'||item.projectId!=='appgprj_6acb4fa532b88191ae2588c24b724b17'||
      !Number.isInteger(item.version)||!item.formalUrl)continue;
    releases.push({...item,file,stamp:Date.parse(item.deployedAt)||0});
  }
  const latest=releases.sort((a,b)=>b.stamp-a.stamp||b.version-a.version)[0];
  assert.ok(latest,'expected a recorded successful publication');
  const live=read(status).split('\n').find(line=>/^\|\s*正式站\s*\|/.test(line))||'';
  assert.ok(live.includes('[v'+latest.version+']('+latest.formalUrl+')'),status+' · '+latest.formalUrl+' · v'+latest.version);
  assert.ok(live.includes('('+latest.file.slice(docs.length)+')'),status+' · '+latest.file);
  if(latest.applicationCommit)assert.ok(live.includes(latest.applicationCommit.slice(0,8)),status+' · application commit');
});

test('the current guidance points to existing local files and real production commands',()=>{
  const missing=[];
  for(const file of current)for(const dest of localLinks(file))if(!existsSync(dest))missing.push(file+' → '+path.relative(root,dest));
  assert.deepEqual(missing,[]);
  const {scripts}=require('../package.json');
  const run=[...read(engineering).matchAll(/\bnpm (?:run ([\w:-]+)|(start|test))\b/g)].map(m=>m[1]||m[2]);
  for(const cmd of run)assert.ok(Object.hasOwn(scripts,cmd),engineering+' · '+cmd);
  for(const cmd of ['install:ci','verify','test','preview:synthetic'])assert.ok(run.includes(cmd),engineering+' · '+cmd);
  for(const [,name] of read(engineering).matchAll(/\bnode ((?:scripts|tests)\/[\w./-]+\.[cm]js)\b/g)){
    assert.ok(existsSync(path.resolve(__dirname,'..',name)),engineering+' · '+name);
  }
});
