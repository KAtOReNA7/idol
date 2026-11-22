const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const content=slug=>JSON.parse(fs.readFileSync('data/'+slug+'-artist.json'));
function render(slug,url='/artists/'+slug,updateData=()=>{}){const c=content(slug),g={id:c.groupId,name:c.profile.name},m={id:'recM',name:c.profile.members[0],stageName:c.profile.members[0],groupIds:[g.id],cnName:'中文成员名',profile:'数据库介绍唯一',officialUrl:'https://example.com/member',country:'',birthDate:'',status:'在团',role:'',social:[{platform:'instagram',url:'https://www.instagram.com/example/',countLabel:'10.2万',observedAt:'2026-10-11T08:00:00Z'}]},w={id:'recMusic',name:'Exact',song:'Exact',groupIds:[g.id],score:0,stageScore:null,note:'',watched:'已观看',version:'原版',videoType:'官方MV',releaseDate:'2026-01-01',url:'https://youtube.com/watch?v=abcdefghijk',stage:null,stageSupplement:null};
const data={groups:[g],members:[m],works:[w],ratings:[{id:'recR',memberIds:[m.id],workIds:[w.id],score:0,stylingScore:8,photo:null,recognition:'',note:'',memory:''}]};
updateData(data);
const cache={},mockReact={...React,useEffect:()=>{},useMemo:fn=>fn(),useSyncExternalStore:()=>url};let calls=0;mockReact.useState=initial=>[!++calls?initial:calls===1?data:calls===3?false:initial,()=>{}];
function load(file){if(cache[file])return cache[file];const out={};cache[file]=out;const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;vm.runInNewContext('(function(require,exports){'+js+'})',{URL,URLSearchParams,Date})(name=>{const imageModule=require('./helpers/image-dependency-loader.cjs').imageDependency(name);if(imageModule!==undefined)return imageModule;const timelineModule=require('./helpers/timeline-dependency-loader.cjs').timelineDependency(name);if(timelineModule!==undefined)return timelineModule;if(name==='@/components/member-physical-facts')return require('./helpers/member-physical-loader.cjs');if(name==='@/components/member-career-facts')return require('./helpers/member-career-loader.cjs');if(name==='react')return mockReact;if(name==='./use-artist-scroll')return {useArtistScroll:()=>()=>{}};if(name==='./photo-lightbox')return {PhotoLightbox:()=>null};if(name.startsWith('@/'))return load(name.slice(2)+'.ts');if(name.startsWith('./'))return load(require('node:path').join(require('node:path').dirname(file),name)+'.ts');return require(name);},out);return out;}return renderToStaticMarkup(React.createElement(load('components/expanded-artist.tsx').default,{slug,content:c}));}
for(const slug of ['xg','aespa']){
 test(slug+' guest collection keeps the scoped return and hides personal scores',()=>{const s=render(slug,'/artists/'+slug+'?section=works');assert.doesNotMatch(s,/nx-directory-score/);assert.ok(s.includes('returnTo=%2Fartists%2F'+slug));assert.doesNotMatch(s,/全网最高|实时粉丝|开发|核验流程/);});
 test(slug+' personal summary keeps zero and never borrows an unbound profile portrait',()=>{const s=render(slug,'/artists/'+slug+'?section=members&member=recM');assert.match(s,/作品综合分/);assert.match(s,/>4\.0<\/strong>/);assert.match(s,/data-member-work-identity="missing"/);assert.match(s,/认人图待补/);assert.equal((s.match(/<img /g)||[]).length,1);assert.match(s,/1 支作品已评/);});
 test(slug+' official named roster, social precision and optimized image hashes are complete',()=>{const c=content(slug);assert.deepEqual(Object.keys(c.memberVisuals),c.profile.members);assert.equal(new Set(Object.values(c.memberVisuals).map(v=>v.setId)).size,1);for(const v of Object.values(c.memberVisuals)){assert.equal(v.isMvScreenshot,false);assert.ok(fs.existsSync('public'+v.image));assert.equal(require('node:crypto').createHash('sha256').update(fs.readFileSync('public'+v.image)).digest('hex'),v.imageSha256);}assert.equal(c.social.length,3);for(const s of c.social){assert.equal(s.exactCount,null);assert.equal(s.precision,'public_rounded');assert.match(s.observedAt,/^2026-10-14T/);}assert.doesNotMatch(JSON.stringify(c),/file_token|tenant_access_token|FEISHU_APP_SECRET|"(?:stylingScore|recordId|journal)"/);});
}
test('aespa sales reconcile unique edition/year data and separate Hanteo, with unknowns preserved',()=>{const c=content('aespa'),keys=new Set();let total=0;for(const r of c.releases.filter(r=>r.circle)){assert.equal(r.circle.copies,r.circle.components.reduce((n,x)=>n+x.copies,0));for(const x of r.circle.components){const k=x.albumId+'|'+x.year;assert.ok(!keys.has(k));keys.add(k);}assert.equal(r.circle.cumulativeComplete,false);total+=r.circle.copies;}assert.equal(total,12152029);assert.equal(keys.size,33);assert.equal(c.releases.flatMap(r=>r.circle?.missingPeriods??[]).length,25);assert.equal(c.releases.filter(r=>r.hanteoFirstWeek).length,8);assert.equal(c.releases.find(r=>r.title==='Girls').hanteoFirstWeek,null);});
test('aespa wins enumerate 52 group plus one featured collaboration, not solo or all global awards',()=>{const c=content('aespa');assert.equal(c.wins.length,53);assert.equal(c.wins.filter(w=>w.creditScope==='group_only').length,52);const s=render('aespa','/artists/aespa?section=records');assert.match(s,/52<em/);assert.match(s,/另有 1 次合作曲一位/);assert.equal((s.match(/<tr>/g)||[]).length,54);assert.match(s,/2026/);});
test('XG cannot fabricate cross-unit career sales or music-show zeros',()=>{const c=content('xg');assert.equal(c.wins,null);assert.equal(c.salesCoverage.total,null);assert.equal(c.releases.length,23);assert.equal(c.upcoming.length,1);assert.ok(!c.releases.some(r=>r.title==='DEPENDS'));const s=render('xg','/artists/xg?section=records');assert.match(s,/42,264 张/);assert.match(s,/4,145 次下载/);assert.match(s,/1,807 次下载/);assert.doesNotMatch(s,/0 次|累计总销量|音乐节目一位/);});
test('expanded routes whitelist remains fixed and original editor/source logic unchanged',()=>{const n=fs.readFileSync('lib/idol/artist-navigation.ts','utf8');assert.match(n,/XG_PATH='\/artists\/xg'/);assert.match(n,/AESPA_PATH='\/artists\/aespa'/);const ui=fs.readFileSync('components/expanded-artist.tsx','utf8');assert.match(ui,/\/api\/catalog\?artist=/);assert.doesNotMatch(ui,/method:'POST'|localStorage|sessionStorage|api\/save|stageScore:/);const root=fs.readFileSync('app/page.tsx','utf8'),work=root.slice(root.indexOf('function WorkDetail'),root.indexOf('function MemberWorkCard'));assert.doesNotMatch(work,/artistVisuals|memberVisuals/);assert.match(work,/<section hidden=\{view==='stage'\}/);assert.match(work,/stageSourceKey\(stage\)/);});
test('group CSS stays scoped, full photos contained and mobile editors readable',()=>{for(const f of ['app/artists/expanded-artist.css','app/expanded-experience.css']){const s=fs.readFileSync(f,'utf8');assert.doesNotMatch(s,/(?:^|\})\s*(?:body|html|:root|\.header|\.work-card)\s*\{/);assert.match(s,/object-fit:contain/);assert.match(s,/prefers-reduced-motion/);}assert.match(fs.readFileSync('app/expanded-experience.css','utf8'),/font-size:16px/);const v=JSON.parse(fs.readFileSync('data/artist-visuals.json'));assert.equal(Object.keys(v).length,7);assert.ok(fs.statSync('data/artist-visuals.json').size<20000);});
test('expanded work heading respects the same cross-group theme priority as the page',()=>{const s=fs.readFileSync('app/page.tsx','utf8');assert.match(s,/!work\.groupIds\.includes\(BABYMONSTER_GROUP_ID\)&&!work\.groupIds\.includes\(ILLIT_GROUP_ID\)&&\(work\.groupIds\.includes\(XG_GROUP_ID\)\|\|work\.groupIds\.includes\(AESPA_GROUP_ID\)\)&&<div className="expanded-work-heading"/);});
test('XG first-full-album pre-release tracks are singles rather than separate studio albums',()=>{const d=content('xg');for(const name of ['4 SEASONS','GALA']){const r=d.releases.find(r=>r.title===name);assert.equal(r.type,'PRE-RELEASE SINGLE');assert.equal(r.category,'pre_release_single');}assert.equal(d.releases.filter(r=>r.category==='studio_album').length,1);});

test('themed member pages retain captured social counts and dates without calling them live',()=>{
 const {parse}=require('next/dist/compiled/node-html-parser');
 for(const slug of ['xg','aespa']){
  let account;
  const page=parse(render(slug,'/artists/'+slug+'?section=members&member=recM',data=>{account=data.members[0].social[0];}));
  const link=page.querySelectorAll('[data-member-module="basic"] a[href]').find(node=>node.getAttribute('href')===account.url);
  assert.match(link.text,/Instagram/);
  assert.match(link.text,/10万 粉丝/);
  assert.match(link.text,/更新于 2026-10-11/);
  assert.doesNotMatch(link.text,/实时粉丝/);
  assert.equal(account.countLabel,'10.2万');
  assert.equal(account.observedAt,'2026-10-11T08:00:00Z');
 }
});

test('expanded member labels and score links keep the original member/work identifiers',()=>{
 for(const slug of ['xg','aespa']){
  const roster=render(slug,'/artists/'+slug+'?section=members');
  assert.match(roster,/中文成员名/);assert.match(roster,/data-artist-member-trigger="recM"/);
  const member=render(slug,'/artists/'+slug+'?section=members&member=recM');
  assert.match(member,/中文成员名/);assert.match(member,/data-member-work-trigger="recMusic"/);
  assert.match(member,/>0\.0<\/strong>/);assert.match(member,/>8\.0<\/strong>/);
  assert.match(member,/member=recM/);assert.match(member,/work=recMusic/);
 }
});

test('custom artist member detail renders database introduction/link exactly once before score summary',()=>{for(const slug of ['xg','aespa']){const s=render(slug,'/artists/'+slug+'?section=members&member=recM');assert.equal((s.match(/数据库介绍唯一/g)||[]).length,1);assert.equal((s.match(/相关官方页面/g)||[]).length,1);assert.ok(s.indexOf('数据库介绍唯一')<s.indexOf('作品综合分'));}});

test('XG approved originals preserve native aspect, private primary index and qualified reference beside existing work links',()=>{
 const update=data=>{data.mode='live';const r=data.ratings[0];r.personalPhotoEligible=true;r.photo={table:'ratings',recordId:r.id,fieldId:'photos',index:4,sourceKind:'mv_look_photo'};r.referencePhoto={...r.photo,index:0,sourceKind:'mv_still',kind:'本 MV 截图'};};
 const url='/artists/xg?section=members&member=recM',s=render('xg',url,update);
 assert.match(s,/nx-member-look member-mv-look mv-look-native/);assert.match(s,/本MV同造型照片/);assert.match(s,/原MV截图/);
 assert.match(s,/src="\/api\/media\?table=ratings&amp;record=recR&amp;index=4"/);assert.doesNotMatch(s,/src="[^\"]*index=0/);
 assert.match(s,/data-member-work-trigger="recMusic"/);assert.match(s,/>0\.0<\/strong>/);assert.match(s,/>8\.0<\/strong>/);
 assert.doesNotMatch(render('xg',url,data=>{update(data);data.ratings[0].photo.sourceKind='mv_still';}),/mv-look-native|本MV同造型照片|原MV截图/);
 assert.doesNotMatch(render('xg',url,data=>{update(data);data.ratings[0].referencePhoto.recordId='another';}),/原MV截图/);
});
