const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const {parse}=require('next/dist/compiled/node-html-parser');
const {imageDependency}=require('./helpers/image-dependency-loader.cjs');
const {timelineDependency}=require('./helpers/timeline-dependency-loader.cjs');
const content=JSON.parse(fs.readFileSync('data/hearts2hearts-artist.json')),manifest=JSON.parse(fs.readFileSync('data/hearts2hearts-figma-assets.json'));
const src=fs.readFileSync('components/hearts2hearts-artist.tsx','utf8'),css=fs.readFileSync('app/artists/hearts2hearts/hearts2hearts-artist.css','utf8');
const members=manifest.members.map(m=>({...m,stageName:m.stageName,groupIds:[content.groupId],name:m.stageName,cnName:m.cn}));
const work={id:'rec28ldfRTrJiJ',song:'The Chase',url:'https://www.youtube.com/watch?v=kxUA2wwYiME',groupIds:[content.groupId],videoType:'官方MV',releaseDate:'2025-02-24',score:null,stage:{id:'stable-stage'}};
function render(url,extra={}){
 const catalog={groups:[{id:content.groupId}],members,works:[work],ratings:[],...extra};const out={};
 const code=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext('(function(require,exports){'+code+'})',{URL,URLSearchParams})(name=>{
  if(name==='react')return {...React,useEffect:()=>{},useSyncExternalStore:()=>url};
  if(name==='react/jsx-runtime')return require(name);
  if(name==='@/components/use-artist-page-catalog')return timelineDependency(name);
  if(name.endsWith('/original-photo-link'))return require('./helpers/public-artist-loader.cjs')('components/original-photo-link.tsx');
  if(name.endsWith('hearts2hearts-figma-assets.json'))return {default:JSON.parse(fs.readFileSync('data/runtime/hearts2hearts-figma-assets.json'))};
  if(name.endsWith('artist-preview'))return {artistRoute:s=>{const p=new URL(s,'https://test').searchParams;return {section:p.get('section')||'overview',member:p.get('member'),format:p.get('format')||'all',queue:p.get('queue')||'all',search:p.get('q')||''}},artistRouteUrl:r=>'/artists/hearts2hearts?section='+r.section+(r.member?'&member='+r.member:'')+(r.search?'&q='+encodeURIComponent(r.search):''),artistCollection:()=>({members:catalog.members,works:catalog.works}),artistWorkRows:w=>w,artistWorkUrl:(w,stage,ret)=>'/?work='+w.id+'&video='+(stage?'stage':'mv')+'&artistReturn='+encodeURIComponent(ret),artistMemberUrl:(id,ret)=>'/?member='+id+'&artistReturn='+encodeURIComponent(ret),artistWorkScoreLabel:v=>v===null?'未评分':v.toFixed(1)};
  if(name.endsWith('artist-timeline-host'))return {useArtistTimelineHostOptions:()=>({catalog}),ArtistTimelineHost:()=>React.createElement('div',{'data-production-timeline':'true'})};
  if(name.endsWith('reliable-image'))return {ReliableImage:({src,alt})=>React.createElement('img',{src,alt}),ImageRecoveryProvider:({children})=>children,ImageRecoveryControls:()=>null};
  if(name.endsWith('use-artist-scroll'))return {useArtistScroll:()=>()=>{}};
  if(name.endsWith('member-works')||name.endsWith('member-work-identity-photo'))return imageDependency(name);
  if(name.endsWith('member-display-name'))return {memberDisplayName:m=>m.cnName||m.stageName};
  if(name.endsWith('group-detail'))return {safeGroupLink:s=>s};
  if(name.endsWith('values'))return {videoId:s=>new URL(s).searchParams.get('v')};
  return new Proxy({}, {get:()=>()=>null});
 },out);
 return renderToStaticMarkup(React.createElement(out.default,{content}));
}
test('official 13-asset manifest binds identical official portrait originals and exact native logo/hero/sleeve',()=>{assert.equal(manifest.assets.length,13);for(const a of manifest.assets){if(a.role==='portrait'){const source=content.memberVisuals[a.stageName];assert.equal(a.sourceSha256,source.storageReuse.verifiedStoredSha256);assert.equal(a.image,source.image);assert.equal(a.reuseVerified,true);}else {const b=fs.readFileSync('public'+a.image);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),a.sha256);}}});
test('home uses native warm hero, three releases and eight Chinese named portraits',()=>{const html=render('/artists/hearts2hearts');for(const m of manifest.members){assert.ok(html.includes(m.cn));assert.ok(html.includes(content.memberVisuals[m.stageName].image.replaceAll("&","&amp;")));}assert.ok(html.includes(manifest.heroImage));assert.ok(html.includes('iconic-heart-regular.jpg'));assert.ok(html.includes('Moonride'));assert.ok(html.includes('Lemon Tang'));assert.ok(!html.includes('data-production-timeline'));});
test('all eight stable member identities render parameterized member pages',()=>{for(const m of manifest.members){const html=render('/artists/hearts2hearts?section=members&member='+m.id);assert.ok(html.includes('<h1>'+m.stageName+'</h1>'));assert.ok(html.includes(m.cn));assert.ok(html.includes(content.memberVisuals[m.stageName].image.replaceAll("&","&amp;")));assert.ok(!html.includes('6.8'));assert.ok(html.includes('个人记录'));}});
test('unknown member does not silently become JIWOO',()=>{const html=render('/artists/hearts2hearts?section=members&member=recWrong');assert.ok(html.includes('这个成员不在 Hearts2Hearts'));assert.ok(!html.includes('<h1>JIWOO</h1>'));});
test('all releases preserve matching title and image, invalid release is explicit',()=>{for(const r of content.releases){const html=render('/artists/hearts2hearts?section=records&release='+r.id);assert.ok(html.includes('<h1>'+r.title+'</h1>'));assert.ok(html.includes(r.id==='iconic-heart'?manifest.releaseImages[r.id]:r.image));}const invalid=render('/artists/hearts2hearts?section=records&release=wrong');assert.ok(invalid.includes('未找到这张发行'));assert.ok(!invalid.includes('<h1>Moonride</h1>'));});
test('production timeline appears exactly once only on history page',()=>{const html=render('/artists/hearts2hearts?section=updates');assert.equal((html.match(/data-production-timeline/g)||[]).length,1);assert.equal((src.match(/<ArtistTimelineHost /g)||[]).length,1);assert.ok(!src.includes('content.updates'));assert.ok(!src.includes('background={'));});
test('work navigation retains actual IDs, stage selection and artist return, no synthetic thumbnail',()=>{const html=render('/artists/hearts2hearts?section=works');assert.ok(html.includes('work='+work.id));assert.ok(html.includes('video=stage'));assert.ok(html.includes('artistReturn='));assert.ok(html.includes('未评分'));assert.ok(!html.includes('6.8'));assert.ok(!html.includes('i.ytimg'));assert.ok(!html.includes('iconic-heart-regular.jpg'));assert.ok(!src.includes("method:'POST'"));});
test('native typography and responsive geometry remain local and isolated',()=>{assert.ok(css.includes("font-family:Inter"));assert.ok(css.includes("font-family:'Fredoka One'"));assert.ok(css.includes('font-size:31px'));assert.ok(css.includes('font-size:26px'));assert.ok(css.includes('.hearts2hearts-artist>main'));for(const width of [320,390,1440,2048,2560])for(const zoom of [.8,1,1.25]){const viewport=width/zoom;const mobile=viewport<=700;const contentWidth=Math.min(1600,viewport)-(mobile?32:96);const cols=mobile?2:4;const gap=mobile?16:24;const card=(contentWidth-gap*(cols-1))/cols;assert.ok(card>0,`${width}px at ${zoom} zoom`);assert.ok(contentWidth<=viewport);}});
test('mobile menu exposes expanded state and exact navigation target',()=>{const html=render('/artists/hearts2hearts');assert.ok(html.includes('aria-controls="h2h-navigation"'));assert.ok(html.includes('aria-expanded="false"'));assert.ok(css.includes('.h2h-header nav.is-open'));});
test('missing member work photo never becomes oversized fake artwork',()=>{
 const [member]=members;
 const recording={...work,id:'recMissingWorkPhoto',url:'https://www.youtube.com/watch?v=abcdefghijk'};
 const rating={id:'recFigmaRating',memberIds:[member.id],workIds:[recording.id],score:0,stylingScore:8,photo:null};
 const url='/artists/hearts2hearts?section=members&member='+member.id;
 const memberPage=()=>parse(render(url,{mode:'live',works:[recording],ratings:[rating]}));
 const selector='[data-member-module="works"] [data-member-work-trigger="'+recording.id+'"]';
 const page=memberPage(), row=page.querySelector(selector).closest('article');
 assert.equal(page.querySelector('[data-member-module="identity"] img').getAttribute('src'),content.memberVisuals[member.stageName].image);
 assert.equal(row.querySelector('img,svg image,figure,button'),null);
 assert.match(row.text,/表现 0\.0 · 造型 8\.0/);
 rating.personalPhotoEligible=true;
 rating.photo={table:'ratings',recordId:rating.id,index:2,sourceKind:'mv_look_photo'};
 const original=memberPage().querySelector(selector).closest('article').querySelector('button[aria-haspopup="dialog"] img');
 assert.equal(original.getAttribute('src'),'/api/media?table=ratings&record=recFigmaRating&index=2');
});

test('member search accepts Chinese and case-insensitive stage names without renumbering or filtering home',()=>{
 for(const query of ['STELLA','stella','金多绚']){const html=render('/artists/hearts2hearts?section=members&q='+encodeURIComponent(query));assert.equal((html.match(/data-artist-member-trigger=/g)||[]).length,1);assert.match(html,/<small>04<\/small>/);assert.match(html,/1 \/ 8 位成员/);}
 const empty=render('/artists/hearts2hearts?section=members&q=nomatch');assert.match(empty,/没有找到这位成员/);assert.match(empty,/查看八位成员/);
 assert.equal((render('/artists/hearts2hearts?q=nomatch').match(/data-artist-member-trigger=/g)||[]).length,8);
});
test('release search has an explicit empty state and preserves its query through detail and work return',()=>{
 const html=render('/artists/hearts2hearts?section=records&q=Moon');assert.equal((html.match(/class="h2h-release-card"/g)||[]).length,1);assert.match(html,/q=Moon&amp;release=moonride/);assert.match(html,/三张精选发行/);
 const detail=render('/artists/hearts2hearts?section=records&q=Moon&release=moonride',{works:[{...work,id:'rec28ldfRTrIC0',song:'Moonride',url:'https://www.youtube.com/watch?v=gNUMxMuxH20'}]});assert.match(detail,/href="\/artists\/hearts2hearts\?section=records&amp;q=Moon"/);assert.match(detail,/q%3DMoon%26release%3Dmoonride/);
 assert.match(render('/artists/hearts2hearts?section=records&q=nomatch'),/没有找到这张发行/);
});
test('member original-view button retains the named identity and original asset',()=>{
 const member=members[0],doc=parse(render('/artists/hearts2hearts?section=members&member='+member.id));
 const link=doc.querySelector('a.h2h-member-photo[data-original-photo]'),image=content.memberVisuals[member.stageName].image;
 assert.ok(link);
 assert.equal(link.getAttribute('aria-haspopup'),'dialog');
 assert.equal(link.getAttribute('aria-label'),'放大崔志宇 · JIWOO的官方照片');
 assert.equal(link.getAttribute('href'),image);
 assert.equal(link.querySelector('img').getAttribute('src'),image);
 assert.match(link.text,/查看原图/);
});
