import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {pathToFileURL} from 'node:url';
import {deliverySources} from '../scripts/asset-delivery-sources.mjs';

const sources=deliverySources.map(([name])=>name);
const hash=(data,algorithm='sha256')=>createHash(algorithm).update(data).digest('hex');

// Real files in an isolated checkout. Git returns only the original fixture
// tables and object IDs, even when a test changes the working copies.
async function fixture(t) {
  const root=fs.mkdtempSync(path.join(tmpdir(),'idol-ci-assets-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const out=path.join(root,'dist/client');
  fs.mkdirSync(out,{recursive:true});
  const put=(file,data)=>{
    const dest=path.join(root,file);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.writeFileSync(dest,data);
  };
  for(const file of ['ci-asset-copy.mjs','asset-delivery-sources.mjs']){
    put('scripts/'+file,fs.readFileSync(new URL('../scripts/'+file,import.meta.url)));
  }
  const tables=new Map(),objects=new Map();
  for(const name of sources) {
    const file='data/'+name+'-asset-delivery.json',ref=hash(name,'sha1');
    const data=Buffer.from('remote-'+name);
    const row={path:'/artist/'+name+'.jpg',bytes:data.length,sha256:hash(data),delivery:'remote'};
    const other={path:'/preview/'+name+'.jpg',bytes:5,sha256:hash('local'),delivery:'local'};
    const table={assets:[row,other],publicRef:ref,baseUrl:'https://raw.githubusercontent.com/KAtOReNA7/idol/'+ref+'/apps/idol-site/public'};
    const blob=hash(Buffer.concat([Buffer.from('blob '+data.length+'\0'),data]),'sha1');
    tables.set(file,JSON.stringify(table));
    objects.set(ref,'100644 blob '+blob+'\tpublic'+row.path+'\0');
    put(file,tables.get(file));
    put('public'+row.path,data);
    put('public'+other.path,'local');
  }
  t.mock.method(childProcess,'execFileSync',(command,args,options)=>{
    assert.equal(command,'git');
    assert.equal(path.resolve(options.cwd),root);
    if(args[0]==='cat-file') {
      assert.equal(args[1],'blob');
      assert.match(args[2],/^HEAD:apps\/idol-site\/data\//);
      return tables.get(args[2].slice('HEAD:apps/idol-site/'.length));
    }
    assert.deepEqual(args,['ls-tree','-r','-z',args[3],'--','public']);
    assert.ok(objects.has(args[3]));
    return objects.get(args[3]);
  });
  put('public/extra.webp','other');
  put('public/protected.jpg','protected');
  const policy='scripts/udtt-private-build-assets-manifest.json';
  put(policy,JSON.stringify({files:[{path:'/protected.jpg',sha256:hash('protected')}],retainedShared:[]}));
  const reports=[];
  const plugin=(await import(pathToFileURL(path.join(root,'scripts/ci-asset-copy.mjs')))).ciAssetCopy(line=>reports.push(line));
  const edit=(name,mutate)=>{
    const file='data/'+name+'-asset-delivery.json',table=JSON.parse(tables.get(file));
    mutate(table.assets[0],table);
    put(file,JSON.stringify(table));
  };
  return {root,out,policy,plugin,put,edit,reports,copy:()=>plugin.writeBundle({dir:out})};
}

test('the approved delivery tables cover every current manifest once with distinct report keys',()=>{
  const names=fs.readdirSync(new URL('../data/',import.meta.url)).filter(s=>s.endsWith('-asset-delivery.json'));
  assert.deepEqual(sources.map(name=>name+'-asset-delivery.json').sort(),names.sort());
  assert.equal(new Set(deliverySources.map(([,key])=>key)).size,sources.length);
});

test('CI copies all unlisted and local files, including protected files for the existing checks',async t=>{
  const f=await fixture(t);
  f.copy();
  const bytes=sources.reduce((size,name)=>size+Buffer.byteLength('remote-'+name),0);
  assert.deepEqual(f.reports,['[ci-assets] verified '+sources.length+' originals ('+bytes+' bytes), copied '+(sources.length+2)+' public files']);
  for(const name of sources) {
    assert.equal(fs.existsSync(path.join(f.out,'artist',name+'.jpg')),false);
    assert.equal(fs.readFileSync(path.join(f.out,'preview',name+'.jpg'),'utf8'),'local');
    assert.equal(fs.readFileSync(path.join(f.root,'public/artist',name+'.jpg'),'utf8'),'remote-'+name);
  }
  assert.equal(fs.readFileSync(path.join(f.out,'extra.webp'),'utf8'),'other');
  assert.equal(fs.readFileSync(path.join(f.out,'protected.jpg'),'utf8'),'protected');
  assert.throws(f.copy,/output collision/);
  assert.equal(f.reports.length,1);
});

test('CI refuses to reassign the WOOAH and aespa originals to previews or a different revision',async t=>{
  const f=await fixture(t);
  f.edit('wooah-aespa-portrait',(row,table)=>{row.delivery='local';table.assets[1].delivery='remote';});
  assert.throws(f.copy,/changed delivery membership/);
  f.edit('wooah-aespa-portrait',(_,table)=>{table.publicRef='0'.repeat(40);});
  assert.throws(f.copy,/unreviewed source/);
  assert.deepEqual(fs.readdirSync(f.out),[]);
});

test('CI refuses unexpected Vite roots and limits output to the client',async t=>{
  const {plugin,root}=await fixture(t);
  for(const name of ['client','server','ssr','rsc'])assert.equal(plugin.applyToEnvironment({name}),name==='client');
  const start=(publicDir,copyPublicDir)=>plugin.buildStart.call({environment:{config:{publicDir,build:{copyPublicDir}}}});
  start(path.join(root,'public').replaceAll('\\','/'),false);
  assert.throws(()=>start(root,false),/unexpected public directory/);
  assert.throws(()=>start(path.join(root,'public'),true),/unexpected public directory/);
  assert.throws(()=>plugin.writeBundle({dir:path.join(root,'public')}),/unexpected output directory/);
});

for(const file of ['','/../x','a.jpg','/a/../b','//server/file','/a/.','/a//b','/a\\b',
  '/a/%2E%2E/b','/a#b','/a?x','/a/CON.jpg','/a/lpt1.png','/a/foo.','/C:/foo','/\0','/a/\t',null]) {
  test('CI rejects unsafe delivery path '+JSON.stringify(file),async t=>{
    const f=await fixture(t);
    f.edit('production',row=>{row.path=file;});
    assert.throws(f.copy,/unsafe path/);
    assert.deepEqual(fs.readdirSync(f.out),[]);
  });
}

for(const [title,change,expected] of [
  ['unknown delivery',r=>{r.delivery='unknown';},/unknown delivery/],
  ['wrong source',(_,m)=>{m.publicRef='0'.repeat(40);},/unreviewed source/],
  ['wrong URL',(_,m)=>{m.baseUrl='https://example.invalid/';},/unreviewed source/],
  ['missing row',(_,m)=>{m.assets.pop();},/incomplete table/],
  ['duplicate row',(r,m)=>{m.assets[1]=r;},/duplicate path/],
  ['ambiguous path',(r,m)=>{m.assets[1].path=r.path.toUpperCase();},/duplicate path/],
  ['reassigned copies',(r,m)=>{m.assets[1].delivery='remote';r.delivery='local';},/changed delivery membership/],
  ['bad size',r=>{r.bytes++;},/source mismatch/],
  ['bad digest',r=>{r.sha256='0'.repeat(64);},/source mismatch/],
  ['zero length',r=>{r.bytes=0;},/invalid size/],
  ['invalid digest',r=>{r.sha256='x';},/invalid size or digest/],
  ['duplicate across tables',r=>{r.path='/artist/production.jpg';},/duplicate path/],
]) {
  test('CI rejects '+title+' before copying any assets',async t=>{
    const f=await fixture(t);
    f.edit('kissoflife-portrait',change);
    assert.throws(f.copy,expected);
    assert.deepEqual(fs.readdirSync(f.out),[]);
  });
}

for(const [title,change,expected] of [
  ['missing original',(f,file)=>fs.unlinkSync(path.join(f.root,file)),/missing or linked source/],
  ['wrong bytes',(f,file,data)=>f.put(file,data),/source mismatch/],
  ['forged digest',(f,file,data)=>{
    f.put(file,data);
    f.edit('production',row=>{row.sha256=hash(data);});
  },/Git source mismatch/],
  ['protected duplicate',f=>f.put(f.policy,JSON.stringify({files:[{path:'/protected.jpg',sha256:hash('remote-production')}],retainedShared:[]})),/protected path/],
  ['directory link',f=>{
    const link=path.join(f.root,'public/alias');
    fs.symlinkSync(path.join(f.root,'public/preview'),link,process.platform==='win32'?'junction':'dir');
  },/linked or ambiguous source/],
]) {
  test('CI stops on '+title,async t=>{
    const f=await fixture(t);
    change(f,'public/artist/production.jpg','edited-production');
    assert.throws(f.copy,expected);
    assert.deepEqual(fs.readdirSync(f.out),[]);
  });
}
