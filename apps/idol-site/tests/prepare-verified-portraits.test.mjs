import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,statSync,unlinkSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';

const script=fileURLToPath(new URL('../scripts/prepare-verified-portraits.cjs',import.meta.url));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const old=Buffer.from('approved earlier display');
async function fixture(t){
  const root=mkdtempSync(path.join(tmpdir(),'idol-portrait-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const file=asset=>path.join(root,'public',asset);
  const json=(name,value)=>writeFileSync(path.join(root,name),JSON.stringify(value));
  mkdirSync(path.join(root,'docs'));mkdirSync(path.join(root,'data'));
  const rows=[], files=[];
  for(const group of ['qwer','unis']){
    const folder='/artist/'+group+'/verified-20261016/';
    mkdirSync(file(folder),{recursive:true});
    const groupId='recGroup'+group, portraits={};
    const bytes=await sharp({create:{width:12,height:16,channels:3,background:group==='qwer'?'#416183':'#163125'}})
      .toFormat(group==='qwer'?'jpeg':'png').toBuffer();
    const display=await sharp(bytes).rotate().resize({width:1000,withoutEnlargement:true}).webp({quality:86,effort:5}).toBuffer();
    for(let i=0;i<(group==='qwer'?4:8);i++){
      const memberId='recMember'+group+i, snapshotStageName='Example '+i;
      const originalAsset=folder+'member'+i+(group==='qwer'?'.jpg':'.png');
      const displayAsset=folder+'member'+i+'.webp';
      rows.push({memberId,group,snapshotStageName,groupId,originalAsset,displayAsset,sha256:hash(bytes),displaySha256:hash(display)});
      portraits[memberId]={stageName:snapshotStageName,image:displayAsset};
      const source=file(originalAsset),output=file(displayAsset);
      files.push({source,output,bytes,display});
      writeFileSync(source,bytes);writeFileSync(output,old);
    }
    json('data/'+group+'-artist.json',{slug:group,groupId,portraits});
  }
  function launch(args=[]){
    json('docs/portrait-sources-20261016.json',rows);
    return spawnSync(process.execPath,[...args,script],{cwd:root,encoding:'utf8',timeout:30000});
  }
  function verify(changed=false,absent=null){
    for(const {source,output,bytes,display} of files){
      assert.deepEqual(readFileSync(source),bytes,'original '+path.basename(source));
      if(output===absent)assert.equal(existsSync(output),false);
      else assert.deepEqual(readFileSync(output),changed?display:old,'display '+path.basename(output));
    }
    const names=readdirSync(path.join(root,'public'),{recursive:true});
    assert.equal(names.filter(name=>name.includes('.tmp')).length,0);
  }
  return {root,files,rows,launch,verify};
}

test('verified portraits retain the default directories, restore missing displays and leave correct files untouched',async t=>{
  const {files,launch,verify}=await fixture(t);
  unlinkSync(files.at(-1).output);
  const first=launch();assert.equal(first.status,0,first.stderr);verify(true);
  const times=files.map(({output})=>statSync(output,{bigint:true}).mtimeNs);
  const again=launch();assert.equal(again.status,0,again.stderr);verify(true);
  assert.deepEqual(files.map(({output})=>statSync(output,{bigint:true}).mtimeNs),times);
});

for(const [name,change] of [
  ['wrong middle derivative', rows=>{rows[5].displaySha256='a'.repeat(64);}],
  ['wrong final original', rows=>{rows.at(-1).sha256='b'.repeat(64);}],
  ['missing member', rows=>rows.pop()],
  ['duplicate member and destination', rows=>{rows[7]=rows[6];}],
  ['another member’s destination', rows=>{rows[7].displayAsset=rows[6].displayAsset;}],
  ['unknown group', rows=>{rows[7].group='other';}],
  ['unknown display path', rows=>{rows[7].displayAsset='/artist/unis/verified-20261016/other.webp';}],
  ['path outside public', rows=>{rows[7].displayAsset='/../outside.webp';}],
  ['output would replace original', rows=>{rows[7].displayAsset=rows[7].originalAsset;}],
]){
  test('verified portraits preserve the entire batch on '+name,async t=>{
    const {root,rows,launch,verify}=await fixture(t);
    const outside=path.join(root,'outside.webp');writeFileSync(outside,old);
    change(rows);
    const failure=launch();assert.equal(failure.status,1,failure.stderr);
    verify();assert.deepEqual(readFileSync(outside),old);
    assert.equal(readdirSync(path.join(root,'public/artist/unis/verified-20261016')).includes('other.webp'),false);
  });
}
test('a failed replacement restores earlier files, removes new outputs and clears staged bytes',async t=>{
  const {root,launch,files,verify}=await fixture(t);
  const missing=files[1].output;
  unlinkSync(missing);
  const hook=path.join(root,'io-failure.cjs');
  writeFileSync(hook,"const fs=require('node:fs');const move=fs.renameSync;let calls=0;fs.renameSync=(from,to)=>{if(++calls===4)throw Error('synthetic rename failure');move(from,to);};");
  const failure=launch(['--require',hook]);
  assert.equal(failure.status,1,failure.stderr);assert.match(failure.stderr,/synthetic rename failure/);
  verify(false,missing);
});
