const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {atImport}=require('./helpers/v186-visuals.cjs');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const manifest=read('docs/three-group-hero-assets-20261016.json'),index=atImport('data/candidate-index-visuals.json'),backup='docs/three-group-hero-backup-20261016/';
const identities={badvillain:'rec28ldfRTiD0h',witchx:'rec28ldfRTiDFM',tracer:'rec28ldfRTiDBG'};
test('three approved source-bound heroes retain exact original and display bytes',()=>{assert.equal(manifest.assets.length,3);assert.deepEqual(manifest.assets.map(a=>a.groupSlug).sort(),Object.keys(identities).sort());for(const a of manifest.assets){assert.equal(a.groupId,identities[a.groupSlug]);assert.equal(a.memberRecordId,null);assert.equal(a.adoptionStatus,'approved-reference-image');assert.equal(a.photoTakenAt,null);assert.equal(a.sourcePublishedAt,null);const d=atImport(`data/${a.groupSlug}-artist.json`);assert.equal(d.groupId,a.groupId);for(const [role,f] of Object.entries(a.files)){assert.match(f.path,new RegExp(`^public/artist/${a.groupSlug}/dot-three-hero-20261016/group\\.${role}\\.`));const bytes=fs.readFileSync(f.path);assert.equal(bytes.length,f.bytes);assert.equal(hash(bytes),f.sha256);assert.ok(f.width>0&&f.height>0);}assert.notEqual(a.files.original.sha256,a.files.display.sha256);assert.equal(d.hero.image,'/'+a.files.display.path.slice('public/'.length));assert.equal(d.hero.sourceUrl,a.sourcePageUrl);assert.deepEqual(index[a.groupId].hero,d.hero);assert.match(d.hero.caption,/不作当前阵容证明/);assert.match(d.hero.caption,/拍摄时期/);assert.match(d.hero.scopeLabel,/时期未明/);assert.ok(d.hero.scopeLabel.length<25);if(a.groupSlug!=='tracer'){assert.match(d.hero.sourceUrl,/^https:\/\/music.bugs.co.kr\/artist\/\d+$/);assert.match(d.hero.caption,/Bugs 艺人资料合照/);assert.doesNotMatch(d.hero.caption,/官方/);assert.equal(a.sourceTier,'music-platform-reference');}}const t=manifest.assets.find(a=>a.groupSlug==='tracer');assert.equal(t.files.original.bytes,25354489);assert.equal(t.files.original.sha256,'050000ba29ab64d13ecec793c49f24dc2f214cc7bb74868e47b9f1f834e8da47');});
test('recoverable backup hashes and non-photo data stay unchanged',()=>{for(const f of read(backup+'manifest.json').files)assert.equal(hash(f.backupPath.endsWith('.bak')?fs.readFileSync(f.backupPath,'utf8').replaceAll('\r\n','\n'):fs.readFileSync(f.backupPath)),f.sha256);for(const slug of Object.keys(identities)){const old=read(backup+`data/${slug}-artist.json`),next=atImport(`data/${slug}-artist.json`);assert.equal(old.hero.image,null);delete old.hero;delete next.hero;delete old.gaps;delete next.gaps;assert.deepEqual(next,old);}const old=read(backup+'data/candidate-index-visuals.json'),next=structuredClone(index);for(const id of Object.values(identities))next[id].hero=old[id].hero;assert.deepEqual(next,old);});
test('source link is confined to image caption, uses existing safe external link, leaves timeline untouched',()=>{const p='components/candidate-artist-experience.tsx',s=fs.readFileSync(p,'utf8'),old=fs.readFileSync(backup+p+'.bak','utf8');const addition='{content.hero.image&&content.hero.sourceUrl&&<> · <Link href={content.hero.sourceUrl} external>图片来源<ArrowUpRight size={12}/></Link></>}';assert.equal(s.split(addition).length,2);assert.ok(old.includes('content.hero.image'));assert.ok(s.includes('content.hero.image'));assert.doesNotMatch(s,/content\.hero\.scopeLabel/);assert.match(s,/<figcaption>[\s\S]*?图片来源[\s\S]*?<\/figcaption>/);assert.match(s,/external\?safeGroupLink/);});

test('current three group pages still credit the same photos; index uses BADVILLAIN original',()=>{
 const current=read('data/candidate-index-visuals.json');
 for(const a of manifest.assets){
  const d=read('data/'+a.groupSlug+'-artist.json');
  const entry=current[a.groupId];
  assert.equal(d.groupId,a.groupId);
  assert.equal(entry.slug,a.groupSlug);
  assert.equal(d.hero.image,'/'+a.files.display.path.slice(7));
  assert.equal(d.hero.sourceUrl,a.sourcePageUrl);
  assert.equal(entry.hero.image,'/'+a.files[a.groupSlug==='badvillain'?'original':'display'].path.slice(7));
  assert.match(entry.hero.caption,a.groupSlug==='tracer'?/GLEAMMEDIA/:/Bugs 艺人资料合照/);
  assert.deepEqual(entry.portraits,d.portraits);
 }
});
