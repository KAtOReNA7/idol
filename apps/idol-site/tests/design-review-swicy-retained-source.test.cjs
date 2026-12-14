// Synthetic SSR, navigation and byte-integrity checks. Browser geometry is not claimed.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {root,overlay,file,read,json,hash,scene,renderer,links,nodes,label,assertCatalogRead}
  =require('./helpers/design-review-renderer.cjs');

for(const group of ['unis','kep1er']) {
  test(`${group}: home uses live identities and original images without mutations`,()=>{
    const data=scene(group),before=JSON.stringify(data),html=renderer(group,data).render();
    assert.ok(html.includes(json(`data/${group}-artist.json`).hero.image));
    assert.equal((html.match(/data-artist-member-trigger=/g)||[]).length,group==='unis'?8:6);
    assert.doesNotMatch(html,/candidate-artist|演示保存/);
    assert.equal(JSON.stringify(data),before);
  });
  test(`${group}: aliases retain filters and canonical app playback returns`,()=>{
    const data=scene(group);data.works[0].score=0;
    for(const format of ['mv','stage']){
      const html=renderer(group,data,`/design-review/${group}?section=works&format=${format}`).render();
      const workLinks=links(html).filter(url=>url.searchParams.has('work'));assert.ok(workLinks.length);
      for(const link of workLinks){assert.equal(link.pathname,'/');assert.equal(link.searchParams.get('returnTo'),`/artists/${group}?section=works&format=${format}`);assert.equal(link.searchParams.get('video'),format==='stage'?'stage':null);}
    }
    const empty=renderer(group,data,`/design-review/${group}?section=works&q=UNMATCHED_SYNTHETIC_QUERY`).render();
    assert.match(empty,/没有符合条件的作品/);assert.doesNotMatch(empty,/data-work-id=/);
  });
  test(`${group}: member reader retains zero/null scores and existing edit targets`,()=>{
    const data=scene(group),person=data.members[0],work=data.works[0];
    data.ratings=[{id:'recRatingFixture',memberIds:[person.id],workIds:[work.id],score:0,stylingScore:null,photo:null,note:'unchanged',memory:''}];
    const before=JSON.stringify(data),html=renderer(group,data,`/design-review/${group}?section=members&member=${person.id}`).render();
    assert.match(html,/表现 0\.0 · 造型 未评分/);
    const target=links(html).find(url=>url.searchParams.get('member')===person.id);
    assert.equal(target.pathname,'/');assert.equal(target.searchParams.get('returnTo'),`/artists/${group}?section=members&member=${person.id}`);assert.equal(JSON.stringify(data),before);
  });
  test(`${group}: section buttons and empty reset keep navigation in review routes`,()=>{
    const data=scene(group),home=renderer(group,data,`/design-review/${group}`,{captureTree:true});
    const button=nodes(home.tree(),node=>node.type==='button'&&/^成员(?:成员)?$/.test(label(node)))[0];assert.ok(button);button.props.onClick();
    assert.equal(home.navigation.at(-1),`/design-review/${group}?section=members`);
    const empty=renderer(group,data,`/design-review/${group}?section=works&format=mv&q=not_a_song`,{captureTree:true});
    const reset=nodes(empty.tree(),node=>node.type==='button'&&label(node)==='清除搜索与筛选')[0];assert.ok(reset);reset.props.onClick();
    assert.equal(empty.navigation.at(-1),`/design-review/${group}?section=works`);
  });
  test(`${group}: canonical timeline and failure states remain real`,()=>{
    const html=renderer(group,scene(group),`/design-review/${group}?section=updates`).render();
    assert.equal((html.match(/class="artist-timeline"/g)||[]).length,1);assert.match(html,/返回首页/);
    assert.match(renderer(group,null,`/design-review/${group}`,{loading:true}).render(),/正在打开/);
    assert.match(renderer(group,null,`/design-review/${group}`,{error:'读取测试失败'}).render(),/role="alert"/);
  });
}
test('Kep1er history roster and historical reader survive preview aliases',()=>{
  const data=scene('kep1er'),html=renderer('kep1er',data,'/design-review/kep1er?section=members&roster=history').render();
  assert.deepEqual([...html.matchAll(/data-artist-member-trigger="([^"]+)"/g)].map(match=>match[1]),data.members.slice(6).map(member=>member.id));
  const reader=renderer('kep1er',data,'/design-review/kep1er?section=members&roster=history&member=rec28ldbniBgam').render();
  assert.match(reader,/档案当前所属：MADEIN/);
  const capture=renderer('kep1er',data,'/design-review/kep1er?section=members',{captureTree:true});
  nodes(capture.tree(),node=>node.type==='button'&&label(node)==='曾经同行')[0].props.onClick();
  assert.equal(capture.navigation.at(-1),'/design-review/kep1er?section=members&roster=history');
});
test('UNIS all releases open inside preview and editor returns remain allowlisted',()=>{
  const render=renderer('unis',scene('unis'));
  const helpers=render.load('lib/idol/design-review/unis-presentation.ts');
  const adapter=render.load('lib/idol/design-review/artist-route.ts');
  const safe=render.load('lib/idol/artist-navigation.ts').safeArtistReturn;
  const releases=render.load('lib/idol/unis-editorial.ts').unisEditorialReleases;
  assert.equal(releases.length,10);
  for(const release of releases){
    const target=helpers.unisRouteUrl(adapter.reviewArtistRoute('/design-review/unis?section=works'),release.releaseKey);
    assert.ok(target.startsWith('/design-review/unis?section=works&release='));
    const html=renderer('unis',scene('unis'),target).render();assert.ok(html.includes(release.title.replaceAll('&','&amp;')));
    assert.ok(safe(adapter.productionReturn(target)));
  }
  assert.equal(safe('/design-review/unis'),null);
  assert.equal(safe('/design-review/kep1er'),null);
});
test('shared runtime has no writes or old component imports; official routes opt into canonical paths',async()=>{
  for(const group of ['unis','kep1er']){
    await assertCatalogRead(group);
    const page=read(`app/artists/${group}/page.tsx`);
    assert.match(page,new RegExp(`components/design-review/${group}-design-review`));
    assert.ok(page.includes(`basePath="/artists/${group}"`));
    assert.doesNotMatch(page,/components\/candidate\//);
  }
  assert.doesNotMatch(fs.readFileSync(path.join(root,'app/page.tsx'),'utf8'),/design-review/);
});
test('review shell offers true fixed viewport widths and same-origin routes only',()=>{
  const source=read('components/design-review/review-shell.tsx');
  assert.match(source,/\[320, 390, 1440, 2560\]/);assert.match(source,/width=\{width\}/);assert.match(source,/maxWidth: 'none'/);
  assert.match(source,/transform: `scale\(\$\{scale\}\)`/);assert.match(source,/const source = '\/design-review\/' \+ group/);
  assert.doesNotMatch(source,/srcDoc|dangerouslySetInnerHTML|https?:\/\/|screenshot|sandbox=/);
  const layout=read('app/design-review/layout.tsx');assert.match(layout,/设计审阅 · 独立预览/);assert.match(read('app/design-review/review-label.css'),/position:fixed/);
});
test('all 341 native SVGs are exact source bytes, not aggregate page substitutes',()=>{
  const records=json('evidence/design-review/native-svg-checksums.json');
  assert.equal(records.length,341);assert.equal(new Set(records.map(row=>row.path)).size,341);
  for(const row of records)assert.equal(hash(file(row.path)),row.sha256,row.path);
});
test('every included and required asset matches overlay manifest and protected files are unchanged',()=>{
  const manifestPath=process.env.DESIGN_REVIEW_MANIFEST;
  if(!manifestPath)return;
  const manifest=JSON.parse(fs.readFileSync(manifestPath));
  assert.equal(manifest.newOnly,true);assert.equal(manifest.nativeSvgCount,341);
  for(const row of manifest.files){assert.equal(row.preimage,null);assert.equal(hash(path.join(overlay,row.path)),row.sha256);assert.equal(fs.existsSync(path.join(root,row.path)),false);}
  for(const row of [...manifest.reuseExisting,...manifest.protectedPreimages])assert.equal(hash(path.join(root,row.path)),row.sha256,row.path);
});


test('approved SWICY retained source resolves only phone/narrow without desktop changes',()=>{
 const html=renderer('unis',scene('unis'),'/design-review/unis?section=works&release=unis-swicy').render();
 assert.doesNotMatch(html,/data-native-assets-pending=|标题暂时无法显示/);
 const images=[...html.matchAll(/<img[^>]*data-retained-source-component="unis-swicy-phone"[^>]*>/g)].map(x=>x[0]);
 assert.equal(images.length,2);
 for(const img of images){assert.match(img,/data-artwork-provenance="retained-authored-source"/);assert.match(img,/width="166\.96799850463867"/);assert.match(img,/height="41\.310001373291016"/);assert.match(img,/left:0\.7560005187988281px;top:13\.392024993896484px/);assert.doesNotMatch(img,/data-native-node=/);}
 for(const id of ['659:19328','659:19329','659:19330','659:19331','659:19332'])assert.equal((html.match(new RegExp('data-native-node="'+id+'"','g'))||[]).length,2);
});
test('review component SVG is the exact approved retained-source artifact',()=>{
 assert.equal(hash(file('public/artist/unis/retained-source-20261019/swicy-phone.svg')),'8dd3b59808cb4f878a5f0a9c07cb03837e188e68cefe9a6dada42b6bb7c1c4bf');
 const retained=json('data/design-review/unis-retained-source-artwork.json');assert.equal(retained.sourceSha256,'3f2ff9aa6496f7ac994983afd89645265ff5a3dc2ed6cb565902a25a984d2215');
 for(const route of ['/design-review/unis','/design-review/unis?section=members','/design-review/unis?section=works','/design-review/unis?section=updates'])assert.doesNotMatch(renderer('unis',scene('unis'),route).render(),/data-retained-source-component=/);
});
