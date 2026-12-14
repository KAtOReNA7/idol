const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {assertMemberWorkCard} = require('./helpers/member-work-card-contract.cjs');
const content=JSON.parse(fs.readFileSync('data/saymyname-artist.json'));const snapshot=JSON.parse(fs.readFileSync('data/snapshot.json')).tables;const group='rec28ldfRTiChs';
test('SAY MY NAME current eight-person official roster is distinct from historical work membership',()=>{assert.equal(content.groupId,group);assert.deepEqual(content.profile.members,['HITOMI','SHUIE','MEI','KANNY','SOHA','DOHEE','JUNHWI','SEUNGJOO']);assert.equal(content.membershipHistory[0].date,'2025-07-10');assert.equal(content.membershipHistory[0].sourcePublishedAt,'2025-07-11');assert.match(content.historicalWorkPolicy,/真实作品评分关系/);const works=snapshot.works.records.filter(r=>(r.fields.fld2wy1cqw??[]).some(g=>g.recordId===group));assert.equal(works.length,6);for(const [song,count] of [['WaveWay',7],['ShaLala',7],['iLy',8],['UFO (ATTENT!ON)',8]])assert.equal(works.find(r=>r.fields.fld6ahf75U===song).fields.fldkgbJyiR.length,count);});
test('SAY MY NAME portraits retain existing member attachments alongside verified local originals',()=>{assert.deepEqual(Object.keys(content.memberVisuals),content.profile.members);for(const [name,v] of Object.entries(content.memberVisuals)){const id=new URL(v.previousImage,'https://local.invalid').searchParams.get('record');const row=snapshot.members.records.find(r=>r.recordId===id);assert.equal(row.fields.fld1jPwSAP,name);assert.equal(row.fields.fldTMEUgHF.length,1);assert.deepEqual(v.dimensions,[2000,3000]);assert.match(v.previousImage,/^\/api\/media\?table=members&record=rec\w+&index=0$/);assert.equal(v.identitySourceUrl,'https://saymyname.jp/profile/');assert.equal(v.pixelReview,'individually_reviewed_2026-10-23');}});
test('SAY MY NAME unknown sales and wins remain null and solo OST credit is explicit',()=>{assert.equal(content.wins,null);assert.equal(content.releases.length,9);assert.ok(content.releases.every(r=>r.circle===null&&r.hanteoFirstWeek===null));assert.match(content.winsCoverage.scope,/空白不代表零次/);const solo=content.releases.find(r=>r.id==='out-the-door');assert.equal(solo.creditScope,'member-solo');assert.deepEqual(solo.creditedArtists,['SOHA']);assert.equal(content.releases.find(r=>r.id==='our-vibe').date,'2025-12-29');assert.equal(content.releases.find(r=>r.id==='your-scent').date,'2026-06-15');});
test('SAY MY NAME release video links map only to existing six works; Music Story is not relabelled MV',()=>{const ids=snapshot.works.records.filter(r=>(r.fields.fld2wy1cqw??[]).some(g=>g.recordId===group)).map(r=>new URL(r.fields.fldhBWXBZE[0].url).searchParams.get('v'));const listed=Object.values(content.releaseVideoIds).flat();assert.deepEqual([...listed].sort(),[...ids].sort());const story=snapshot.works.records.find(r=>r.fields.fld6ahf75U?.includes('Be a Star'));assert.equal(story.fields.fld1vZ4MUc,'音乐故事');assert.ok(content.featuredReleaseIds.every(id=>content.releases.some(r=>r.id===id)));});
test('SAY MY NAME observed social counts retain exact dates and approximate source labels',()=>{const source=JSON.parse(fs.readFileSync('data/social-facts.json')).groups[group];assert.equal(content.social.length,4);for(const s of content.social){const r=source.find(x=>x.platform===s.platform);assert.equal(s.display,r.countLabel);assert.equal(s.observedAt,r.observedAt);assert.equal(s.url,r.url);}});
test('SAY MY NAME candidate honestly retains image and Figma visual acceptance blockers',()=>{assert.equal(content.hero.image,'/artist/saymyname/hero.webp');assert.equal(content.designReadiness.nativeViewsCreated,true);assert.equal(content.designReadiness.readbackVerified,true);assert.equal(content.designReadiness.visualAccepted,false);assert.equal(content.designReadiness.viewNodeIds.length,8);assert.equal(content.upcoming.length,0);assert.ok(content.updates.every(r=>r.image===''));});
test('SAY MY NAME content has no copied scores, personal notes or mutation instructions',()=>{const forbidden=new Set(['score','stageScore','stylingScore','note','watched','attachmentToken','accessToken','password']);function visit(x){if(!x||typeof x!=='object')return;for(const [k,v] of Object.entries(x)){assert.ok(!forbidden.has(k),k);visit(v);}}visit(content);});

const vm=require('node:vm'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
function fixture(){const m={id:'recM',name:'HITOMI',stageName:'HITOMI',groupIds:[group],cnName:'',country:'',birthDate:'',status:'在团',role:'',social:[{platform:'instagram',url:'https://www.instagram.com/example/',countLabel:'10.2万',observedAt:'2026-10-11'}]};const work=(id,video,score)=>({id,name:id,song:id,groupIds:[group],score,stageScore:null,note:'',watched:'已观看',version:'原版',videoType:'官方MV',releaseDate:'2026-01-01',url:'https://youtube.com/watch?v='+video,stage:null,stageSupplement:null});return {groups:[{id:group,name:'SAY MY NAME'}],members:[m],works:[work('recSticky','LzeUBByxQKo',0),work('recWho','rPEfIvfmCxM',null),work('recSweat','-fPz0KoVwog',8)],ratings:[{id:'recR',memberIds:[m.id],workIds:['recSticky'],score:0,stylingScore:8,photo:null,recognition:'',note:'',memory:''}]};}
function setup(url,data=fixture(),displayContent=content){
 const cache={},mockReact={...React,useEffect:()=>{},useMemo:f=>f(),useSyncExternalStore:()=>url};
 function load(file){if(cache[file])return cache[file];const out={};cache[file]=out;const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;vm.runInNewContext('(function(require,exports){'+js+'})',{URL,URLSearchParams,Date})(name=>{const imageModule=require('./helpers/image-dependency-loader.cjs').imageDependency(name);if(imageModule!==undefined)return imageModule;const timelineModule=require('./helpers/timeline-dependency-loader.cjs').timelineDependency(name,{catalog:data});if(timelineModule!==undefined)return timelineModule;if(name==='@/components/member-physical-facts')return require('./helpers/member-physical-loader.cjs');if(name==='@/components/member-career-facts')return require('./helpers/member-career-loader.cjs');if(name==='react')return mockReact;if(name==='./feishu')return {AppError:class extends Error{}};if(name==='./use-artist-scroll')return {useArtistScroll:()=>()=>{}};if(name==='./photo-lightbox')return {PhotoLightbox:()=>null};if(name.startsWith('@/'))return load(name.slice(2)+'.ts');if(name.startsWith('./'))return load(require('node:path').join(require('node:path').dirname(file),name)+'.ts');return require(name);},out);return out;}return {load,render:()=>renderToStaticMarkup(React.createElement(load('components/saymyname-artist.tsx').default,{content:displayContent}))};
}
test('SAY MY NAME homepage and work filters retain exact zero/null scores and context',()=>{const html=setup('/artists/saymyname').render();assert.match(html,/认识每一位成员/);assert.match(html,/0\.0 \/ 10/);assert.match(html,/未评分/);assert.match(html,/8\.0 \/ 10/);assert.match(html,/data-artist-member-trigger="recM"/);const stage=setup('/artists/saymyname?section=works&format=stage').render();assert.match(stage,/没有符合条件/);assert.match(stage,/全部作品<span>0<\/span>/);});
test('SAY MY NAME MV filter excludes music stories and does not overwrite scores',()=>{const d=fixture();d.works[1].videoType='音乐故事';const html=setup('/artists/saymyname?section=works&format=mv',d).render();assert.equal((html.match(/class="smn-work"/g)||[]).length,2);assert.match(html,/全部作品<span>2<\/span>/);assert.equal(d.works[0].score,0);});
test('SAY MY NAME member summary uses true relationships and exact work photo only', () => {
 const page = assertMemberWorkCard(setup, fixture, 'saymyname', '暂无对应图片');
 assert.ok(page.querySelectorAll('button').some(button => button.text === 'SAY MY NAME · 全部成员'));
});
test('SAY MY NAME uses authenticated read-only catalog and common return lifecycle',()=>{const src=fs.readFileSync('components/saymyname-artist.tsx','utf8');assert.match(src,/useArtistCollectionCatalog\('saymyname',timelineHostOptions\)/);assert.match(src,/useArtistScroll\(!!data,url\)/);assert.match(src,/data-artist-member-trigger=\{m.id\}/);assert.match(src,/memberWorks\(data,m.id\)/);assert.doesNotMatch(src,/method:'POST'|localStorage|sessionStorage|api\/save|api\/manage/);});
test('SAY MY NAME release and score unknown states remain honest on render',()=>{const html=setup('/artists/saymyname?section=records').render();assert.match(html,/音乐节目一位记录尚不完整，暂不展示总计/);assert.match(html,/Circle 与 Hanteo 销量数据暂缺/);assert.match(html,/SOHA · OST Single/);assert.doesNotMatch(html,/0 次|实时粉丝/);});
test('SAY MY NAME native paper/lavender styling protects images and responsive sizing',()=>{const css=fs.readFileSync('app/artists/saymyname/saymyname-artist.css','utf8');assert.match(css,/--smn-paper:#fffcfd/);assert.match(css,/--smn-sky:#faeaf2/);assert.match(css,/--smn-blue:#80619d/);assert.match(css,/object-fit:contain/);assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);assert.match(css,/prefers-reduced-motion/);assert.doesNotMatch(css,/(?:^|\})\s*(?:body|html|:root)\s*\{/);});

test('SAY MY NAME official eight-person hero hash matches local supplied bytes',()=>{const crypto=require('node:crypto');assert.equal(crypto.createHash('sha256').update(fs.readFileSync('public'+content.hero.image)).digest('hex'),content.hero.sha256);assert.deepEqual(content.hero.dimensions,[1920,1256]);assert.match(content.hero.dateMeaning,/具体发布时间未公开/);});

test('SAY MY NAME self-hosts narrow and body fonts within its own themes',()=>{for(const [font,license] of [['Oswald-Variable.ttf','oswald-OFL.txt'],['NunitoSans-Variable.ttf','nunitosans-OFL.txt']]){assert.ok(fs.readFileSync('public/fonts/'+font).length>1000);assert.match(fs.readFileSync('public/fonts/'+license,'utf8'),/SIL OPEN FONT LICENSE/);}for(const f of ['app/artists/saymyname/saymyname-artist.css','app/saymyname-experience.css']){const css=fs.readFileSync(f,'utf8');assert.match(css,/font-family:SmnNarrow/);assert.match(css,/--font-editorial:SmnNarrow/);assert.match(css,/Oswald-Variable\.ttf/);assert.doesNotMatch(css,/SmnPlayfair/);}assert.match(fs.readFileSync('app/artists/saymyname/saymyname-artist.css','utf8'),/font-family:SmnBody/);assert.doesNotMatch(fs.readFileSync('app/globals.css','utf8'),/SmnNarrow|SmnBody/);});

test('member roster and detail render separate Chinese and stage names without renaming identity',()=>{const d=fixture(),m=d.members[0];m.cnName='测试中文名（音译）';const before=JSON.stringify(d);for(const url of ['/artists/saymyname?section=members','/artists/saymyname?section=members&member='+m.id]){const html=setup(url,d).render();assert.match(html,/>测试中文名<\//);assert.ok(html.includes('>'+m.stageName+'</'));assert.ok(html.includes('member-display-name'));assert.ok(!html.includes('测试中文名（音译）'));}assert.equal(JSON.stringify(d),before);});


test('SAY MY NAME native-led homepage orders photography, members, videos, releases and history',()=>{const html=setup('/artists/saymyname').render();const order=['smn-hero','smn-roster','MUSIC &amp; VIDEO','THE MUSIC','smn-lead-release','OUR DAYS'];let previous=-1;for(const marker of order){const at=html.indexOf(marker);assert.ok(at>previous,marker);previous=at;}assert.match(html,/cloud-wordmark\.svg/);assert.match(html,/近期发行/);assert.doesNotMatch(html,/LETTER 0|i\.ytimg\.com/);assert.match(html,/our-vibe-display\.jpg/);assert.match(html,/your-scent-display\.jpg/);});

test('SAY MY NAME all eight Chinese and stage names remain visible with stable identity',()=>{const d=fixture(),base=d.members[0],cn=['本田仁美','杨舒萌','寺田萌衣','纳帕萨南·基和孔','郑玟河','金导熙','徐俊辉','尹升注'];d.members=content.profile.members.map((stageName,i)=>({...base,id:new URL(content.memberVisuals[stageName].previousImage,'https://local.invalid').searchParams.get('record'),name:stageName,stageName,cnName:cn[i]}));const before=JSON.stringify(d),roster=setup('/artists/saymyname?section=members',d).render();for(const m of d.members){assert.ok(roster.includes('>'+m.stageName+'</'));assert.ok(roster.includes('>'+m.cnName+'</'));assert.ok(roster.includes('data-artist-member-trigger="'+m.id+'"'));const detail=setup('/artists/saymyname?section=members&member='+m.id,d).render();assert.ok(detail.includes('>'+m.stageName+'</'));assert.ok(detail.includes('>'+m.cnName+'</'));}assert.equal(JSON.stringify(d),before);});

test('SAY MY NAME chapter layout stays full-width and preserves the shared private lifecycle',()=>{const css=fs.readFileSync('app/artists/saymyname/saymyname-artist.css','utf8'),src=fs.readFileSync('components/saymyname-artist.tsx','utf8');assert.match(css,/max-width:none;width:100%/);assert.match(css,/aspect-ratio:1920\/1256/);assert.match(css,/conic-gradient/);assert.match(css,/max-width:359px/);assert.doesNotMatch(css,/max-width:1440px/);assert.match(src,/ArtistTimelineHost groupId=\{content.groupId\}/);assert.match(src,/artistWorkUrl\(work,false,returnTo\)/);assert.match(src,/artistMemberUrl\(m.id,returnTo\)/);assert.doesNotMatch(src,/method:'POST'|api\/save|api\/manage|localStorage|sessionStorage/);});

test('SAY rows use the exact upload covers, retain publisher originals and leave unknown videos without an image',()=>{
 const {parse}=require('next/dist/compiled/node-html-parser');
 const d=fixture(),entries=JSON.parse(fs.readFileSync('data/saymyname-video-posters.json')).entries,seed=d.works[0];
 assert.equal(entries.length,3);
 const verified=[...entries,{workId:'rec28ldfRTrNcl',videoId:'aNBiA1NKdOg'}];
 d.works=[...verified.map(p=>({...seed,id:p.workId,url:'https://www.youtube.com/watch?v='+p.videoId})),{...seed,id:'unknown'}];
 const before=structuredClone(d);
 const url='/artists/saymyname?section=works';
 const html=setup(url,d).render();
 const links=parse(html).querySelectorAll('.smn-work-thumb');
 assert.equal(links.length,5);
 for(const link of links){
  const href=new URL(link.getAttribute('href'),'https://example.org');
  const id=href.searchParams.get('work'),image=link.querySelector('img');
  assert.equal(href.searchParams.get('returnTo'),url);
  if(id==='unknown'){
   assert.equal(image,null);
   assert.equal(link.classNames,'smn-work-thumb');
   continue;
  }
  const entry=verified.find(row=>row.workId===id);
  assert.ok(entry,id);
  assert.ok(link.classList.contains('smn-work-thumb--verified'));
  assert.equal(image.getAttribute('src'),'/artist/mv-identity-20261025/covers/'+entry.videoId+'.jpg');
  assert.match(image.getAttribute('alt'),/对应视频封面/);
 }
 assert.equal(new Set(links.map(link=>link.getAttribute('href'))).size,5);
 assert.doesNotMatch(html,/Soompi MV 相关报道配图/);
 for(const entry of entries)assert.ok(fs.statSync('public'+entry.src).size>0);
 assert.match(html,/0\.0 \/ 10/);
 assert.deepEqual(d,before);
});

test('member search matches Chinese and stage names and keeps the query on entry',()=>{
 const d=fixture();d.members[0].cnName='本田仁美';
 for(const q of ['hitomi','仁美']){const html=setup('/artists/saymyname?section=members&q='+encodeURIComponent(q),d).render();assert.match(html,/1 位成员/);assert.match(html,/data-artist-member-trigger="recM"/);}
 const empty=setup('/artists/saymyname?section=members&q=no-match',d).render();assert.match(empty,/没有符合条件的成员/);assert.doesNotMatch(empty,/data-artist-member-trigger=/);
});
test('release search, solo credits, language variants and unknown detail remain distinct',()=>{
 const list=setup('/artists/saymyname?section=records&q=OST').render();assert.match(list,/3 张发行/);assert.match(list,/SOHA/);assert.doesNotMatch(list,/data-artist-release-trigger="shalala-japanese"/);
 const detail=setup('/artists/saymyname?section=records&q=ShaLala&release=shalala-japanese').render();assert.match(detail,/ShaLala \(Japanese version\)/);assert.doesNotMatch(detail,/class="smn-work"/);assert.match(detail,/尚未收录这张发行的相关影像/);
 assert.match(setup('/artists/saymyname?section=records&release=unknown').render(),/未找到这张发行/);
});
test('release-to-work navigation retains exact release and search while keeping zero',()=>{
 const html=setup('/artists/saymyname?section=records&q=NAME&release=say-my-name').render();assert.match(html,/returnTo=%2Fartists%2Fsaymyname%3Fsection%3Drecords%26q%3DNAME%26release%3Dsay-my-name/);assert.match(html,/0\.0 \/ 10/);
 const nav=setup('/').load('lib/idol/artist-navigation.ts');
 assert.equal(nav.safeArtistReturn('/artists/saymyname?section=records&q=NAME&release=say-my-name'),'/artists/saymyname?section=records&q=NAME&release=say-my-name');
 for(const url of ['/artists/saymyname?release=unknown','/artists/saymyname?release=say-my-name&release=ily','https://other.invalid/artists/saymyname?release=ily','/artists/kiiikiii?release=say-my-name'])assert.equal(nav.safeArtistReturn(url),null);
});
test('official originals retain exact identity and publication bytes in every portrait binding',()=>{
 const crypto=require('node:crypto'),bindings=JSON.parse(fs.readFileSync('data/saymyname-portraits.json'));
 assert.equal(bindings.length,8);assert.equal(new Set(bindings.map(b=>b.memberId)).size,8);
 for(const b of bindings){const bytes=fs.readFileSync('public'+b.url);assert.equal(bytes.length,b.bytes);assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),b.sha256);assert.deepEqual([b.width,b.height],[2000,3000]);assert.equal(content.memberVisuals[b.stageName].image,b.url);assert.ok(b.identityFragment.includes(b.stageName));assert.ok(b.identityFragment.includes(b.sourceUrl));}
});
