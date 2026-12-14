const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {atImport}=require('./helpers/v186-visuals.cjs');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),assets=read('docs/batch-c-assets-20261016.json').assets,idx=atImport('data/candidate-index-visuals.json'),snapshot=read('data/snapshot.json');
test('Batch C uses exactly 33 reviewed pairs with original/display hashes and stable identities',()=>{assert.equal(assets.length,33);assert.equal(new Set(assets.map(a=>a.assetId)).size,33);for(const a of assets){assert.ok(!a.assetId.includes('kendall'));const d=atImport(`data/${a.groupSlug}-artist.json`);assert.equal(d.groupId,a.groupId);for(const f of Object.values(a.files)){assert.match(f.path,/^public\/artist\/[a-z0-9-]+\/batch-c-20261016\//);const b=fs.readFileSync(f.path);assert.equal(b.length,f.bytes);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),f.sha256);}const url='/'+a.files.display.path.slice('public/'.length);if(a.memberRecordId){const r=snapshot.tables.members.records.find(r=>r.recordId===a.memberRecordId);assert.ok(r);assert.equal(r.fields.fld1jPwSAP,a.stageName);assert.ok([...(r.fields.fld6bhQOdO||[]),...(r.fields.fldf1alCIu||[])].some(x=>x.recordId===a.groupId));assert.equal(d.portraits[a.memberRecordId].image,url);assert.equal(d.portraits[a.memberRecordId].stageName,a.stageName);assert.equal(d.portraits[a.memberRecordId].sourceUrl,a.sourcePageUrl);}else assert.equal(d.hero.image,url);assert.deepEqual(idx[a.groupId].hero,d.hero);assert.deepEqual(idx[a.groupId].portraits,d.portraits);}});
test('formal debut is a separate direct izna fact; Kep1er publication is not an effective or contract date',()=>{const i=read('data/izna-artist.json');assert.equal(i.facts.find(f=>f.label==='正式出道日').value,'2024-11-25');assert.ok(i.facts.find(f=>f.label==='首张 EP'));assert.ok(!i.gaps.some(x=>x.includes('出道日直接声明仍待补')));const k=read('data/kep1er-artist.json');for(const f of k.facts.slice(0,2)){assert.match(f.scope,/公告发布日期/);assert.match(f.scope,/独立生效日与个人合同结束日期未载明/);}assert.match(k.activityNote,/个人合约未明确/);});
test('LOONA existing CHUU identity and historical relation remain; 11 is an association count',()=>{const d=read('data/loona-artist.json');const members=snapshot.tables.members.records,linked=key=>members.filter(r=>(r.fields[key]||[]).some(g=>g.recordId===d.groupId));assert.equal(linked('fld6bhQOdO').length,11);const all=new Set([...linked('fld6bhQOdO'),...linked('fldf1alCIu')].map(r=>r.recordId));assert.equal(all.size,12);assert.ok(all.has('recvxyICzHTm4b'));assert.match(d.rosterNote,/历史十二人记录并未缺失/);assert.match(d.rosterNote,/不等于当前实际活动/);assert.ok(!d.gaps.some(x=>x.includes('缺项需补录真实记录关系')));});
test('media portraits retain source attribution without generic official-photo claims',()=>{const k=read('data/kep1er-artist.json').portraits.recvxyICzHHBnl;assert.match(k.credit,/Kstyle/);assert.match(k.credit,/历史/);for(const p of ['components/candidate-artist-experience.tsx','components/candidate-index-card.tsx'])assert.ok(!fs.readFileSync(p,'utf8').includes("?'官方资料照'"));assert.match(read('data/izna-artist.json').portraits.rec28ldbniBgRb.credit,/SPOTV/);});

test('the current index keeps all Batch C identities, sources and reviewed higher-resolution replacements',()=>{
 const now=read('data/candidate-index-visuals.json');
 const replacements=[];
 for (const a of assets){
  const group=read(`data/${a.groupSlug}-artist.json`);
  const entry=now[a.groupId];
  assert.equal(entry.slug,a.groupSlug);
  assert.equal(group.groupId,a.groupId);
  const active=a.memberRecordId?group.portraits[a.memberRecordId]:group.hero;
  const display='/'+a.files.display.path.slice(7);
  if(a.memberRecordId){
   assert.deepEqual(entry.portraits[a.memberRecordId],active);
   assert.equal(active.stageName,a.stageName);
   if(active.image!==display){
    replacements.push(a.groupSlug);
    const replacement=a.groupSlug==='adya'
      ?'/artist/adya/review-20261024/'+a.stageName.toLowerCase()+'.original.jpg'
      :'/'+a.files.original.path.slice(7);
    assert.equal(active.image,replacement);
   }
  }else{
   assert.equal(active.image,display);
   assert.equal(entry.hero.image,display);
   assert.equal(entry.hero.sourceUrl,a.sourcePageUrl);
   assert.ok(entry.hero.caption.includes(entry.name));
  }
  assert.equal(active.sourceUrl,a.sourcePageUrl);
  assert.ok(fs.statSync('public'+active.image).size>0);
 }
 assert.deepEqual(replacements.sort(),['adya','adya',...Array(6).fill('everglow')]);
});
