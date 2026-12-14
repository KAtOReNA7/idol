const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const data=JSON.parse(fs.readFileSync('data/newjeans-design.json')),manifest=JSON.parse(fs.readFileSync('data/newjeans-image-sources.json'));
const source=fs.readFileSync('components/candidate/newjeans-design.tsx','utf8');
const cache={};function load(file){file=path.resolve(file);if(cache[file])return cache[file];if(file.endsWith('.json'))return JSON.parse(fs.readFileSync(file));const out={};cache[file]=out;const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;vm.runInNewContext('(function(require,exports){'+js+'})',{URL,URLSearchParams})(n=>{const dep=require('./helpers/timeline-dependency-loader.cjs').timelineDependency(n);if(dep)return dep;if(n.endsWith('/feishu')||n==='./feishu')return {AppError:class extends Error{}};const p=n.startsWith('@/')?path.resolve(n.slice(2)):path.resolve(path.dirname(file),n);return load(/\.(json|ts)$/.test(p)?p:p+'.ts');},out);return out;}
const preview=load('lib/idol/artist-preview.ts'),affiliation=load('lib/idol/member-affiliation.ts'),{projectArtistCatalog}=load('lib/idol/artist-catalog.ts');
function fixture(){return {groups:[{id:data.groupId,name:'NewJeans'}],members:data.members.map(m=>({id:m.id,name:m.cn,cnName:m.cn,stageName:m.stageName,groupIds:m.existingRelation==='groupIds'?[data.groupId]:[],formerGroupIds:m.existingRelation==='formerGroupIds'?[data.groupId]:[],country:'',birthDate:'',role:'',status:'',photo:null})),works:[],ratings:[],counts:{}};}
function component(url,catalog){const out={};const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;vm.runInNewContext('(function(require,exports){'+code+'})',{URL,URLSearchParams})(name=>{
 const image=require('./helpers/image-dependency-loader.cjs').imageDependency(name);if(image!==undefined)return image;
 if(name==='react')return {...React,useEffect:()=>{},useSyncExternalStore:()=>url};
 if(name==='react/jsx-runtime')return require('react/jsx-runtime');
 if(name.endsWith('.json'))return data;
 if(name.endsWith('artist-preview'))return preview;
 if(name.endsWith('artist-mv-link'))return require('./helpers/public-artist-loader.cjs')('lib/idol/artist-mv-link.ts');
 if(name.endsWith('original-photo-link'))return require('./helpers/public-artist-loader.cjs')('components/original-photo-link.tsx');
 if(name.endsWith('member-affiliation'))return affiliation;
 if(name.endsWith('artist-navigation'))return load('lib/idol/artist-navigation.ts');
 if(name.endsWith('/values'))return load('lib/idol/values.ts');
 if(name==='@/components/use-artist-page-catalog')return require('./helpers/timeline-dependency-loader.cjs').timelineDependency(name);
 if(name.endsWith('artist-timeline-host'))return {useArtistTimelineHostOptions:()=>({catalog}),ArtistTimelineHost:()=>React.createElement('div',{'data-full-timeline':'true'})};
 if(name.endsWith('reliable-image'))return {ReliableImage:({src,alt,style,width,height})=>React.createElement('img',{src,alt,style,width,height}),ImageRecoveryProvider:({children})=>children,ImageRecoveryControls:()=>null};
 if(name.endsWith('use-artist-scroll'))return {useArtistScroll:()=>()=>{}};
 if(name.endsWith('member-works'))return load('lib/idol/member-works.ts');
 return new Proxy({}, {get:()=>()=>null});
 },out);return {html:renderToStaticMarkup(React.createElement(out.default,{content:{groupId:data.groupId}})),returnUrl:out.newjeansReturnUrl};}
function render(url,catalog=fixture()){return component(url,catalog).html;}
test('23 exact asset bindings retain verified original and actual displayed bytes',()=>{assert.equal(manifest.assets.length,23);for(const row of manifest.assets){for(const kind of ['original','display','figmaDisplay']){const a=row[kind],b=fs.readFileSync(a.path);assert.ok(b.length);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),a.sha256);assert.ok(a.width>0&&a.height>0);}const a=data.assets.find(a=>a.key===row.key);assert.equal(a.displayPath,row.display.path);}});
test('projection retains Danielle history without changing four current members or source records',()=>{const catalog=fixture(),before=JSON.stringify(catalog);const projected=projectArtistCatalog(catalog,data.groupId);assert.equal(projected.members.length,5);assert.equal(projected.members.filter(m=>m.groupIds.includes(data.groupId)).length,4);assert.ok(projected.members.find(m=>m.id==='recvxyICzHLSfX').formerGroupIds.includes(data.groupId));assert.equal(JSON.stringify(catalog),before);});
test('home has all current Chinese names and photos, with separately labelled history',()=>{
 const html=render('/artists/newjeans');
 for(const member of data.members){
  const card=html.split('data-member-id="'+member.id+'"')[1]?.split('</article>')[0];
  assert.ok(card?.includes(member.cn),member.stageName);
  assert.ok(card.includes('/artist/newjeans/how-sweet/'+member.stageName.toLowerCase()+'.webp'),member.stageName);
 }
 assert.ok(html.includes('历史成员'));
 assert.ok(html.includes('查看丹妮尔'));
 assert.ok(!source.includes('CandidateArtistExperience'));
 assert.ok(!html.includes('TO KEEP'));
});
test('all five exact-ID profiles work including direct history links without roster query',()=>{for(const m of data.members){const html=render('/artists/newjeans?section=members&member='+m.id);assert.ok(html.includes(m.cn));assert.ok(html.includes(m.stageName));assert.ok(html.includes('个人资料与记录'));}assert.ok(render('/artists/newjeans?section=members&member=recvxyICzHLSfX').includes('历史成员 · 曾属 NewJeans'));});
test('home and member directory credit the photos they actually contain', () => {
 const home = render('/artists/newjeans');
 const directory = render('/artists/newjeans?section=members');
 const groupPhoto = home.match(/<figure class="nj-hero-photo">([\s\S]*?)<\/figure>/)?.[1];
 assert.ok(groupPhoto);
 assert.match(groupPhoto, /<a [^>]*href="\/artist\/newjeans\/debut\/five-original\.jpg"[^>]*>/);
 assert.ok(groupPhoto.includes('aria-haspopup="dialog"'));
 assert.match(groupPhoto, /src="\/artist\/newjeans\/debut\/group\.webp"/);
 assert.ok(groupPhoto.includes('2022 年 7 月 · 出道五人团照'));
 assert.ok(groupPhoto.includes('https://web.archive.org/web/20220724172456/https://newjeans.kr/'));
 assert.match(home, /<h1 id="nj-debut-name"><img[^>]*identity\.webp" alt="NewJeans"/);
 assert.doesNotMatch(directory, /出道五人团照|debut\/group\.webp/);
 const live=fixture();
 live.works=[{id:'recvxyOz5X2J0A',groupIds:[data.groupId],song:'Attention',url:'https://www.youtube.com/watch?v=js1CtxSY38I'}];
 const watch = render('/artists/newjeans',live).match(/<a class="nj-debut-watch"[^>]+>/)?.[0];
 assert.ok(watch?.includes('work=recvxyOz5X2J0A') && watch?.includes('returnTo=%2Fartists%2Fnewjeans'));
 live.works[0].url='https://www.youtube.com/watch?v=jj-pXlyKrSs';
 assert.doesNotMatch(render('/artists/newjeans',live), /class="nj-debut-watch"/);
 for (const html of [home, directory]) {
  const roster = html.match(/<figure class="nj-roster-photos">([\s\S]*?)<\/figure>/)?.[1];
  assert.ok(roster);
  assert.match(roster, /^<figcaption [^>]*><a href="https:\/\/www\.newjeans\.jp\/news\/eefrjs"[^>]*>《How Sweet》日本 HMV 特典小卡 · 2024<\/a><\/figcaption><div class="nj-roster/);
  assert.deepEqual([...roster.matchAll(/\/how-sweet\/(\w+)\.webp/g)].map(match => match[1]).sort(), ['haerin', 'hanni', 'hyein', 'minji']);
  assert.match(html.slice(html.indexOf('id="newjeans-history"')), /\/how-sweet\/danielle\.webp/);
 }
 const historyOnly = fixture();
 historyOnly.members = historyOnly.members.filter(person => person.formerGroupIds.includes(data.groupId));
 const historicalDirectory = render('/artists/newjeans?section=members', historyOnly);
 assert.doesNotMatch(historicalDirectory, /HMV 特典小卡/);
 assert.match(historicalDirectory, /\/how-sweet\/danielle\.webp/);
});
test('public images never manufacture live membership relations',()=>{const catalog=fixture();catalog.members=catalog.members.filter(m=>m.id!=='recvxyICzHhlFz');assert.ok(!render('/artists/newjeans',catalog).includes('data-member-id="recvxyICzHhlFz"'));});
test('seven releases are read-only separate IDs and the full production timeline stays in place',()=>{const html=render('/artists/newjeans?section=works');for(const r of data.releases){assert.ok(html.includes('data-release-id="'+r.id+'"'));assert.ok(html.includes('release='+r.id));}assert.ok(render('/artists/newjeans?section=updates').includes('data-full-timeline'));assert.ok(!Object.hasOwn(data,'timeline'));assert.doesNotMatch(source,/method:\s*['"](?:POST|PATCH|PUT)|localStorage|sessionStorage/);});
test('exact media identity binds production detail only with matching official video',()=>{const c=fixture(),m=data.media[0];const w={id:m.id,groupIds:[data.groupId],song:m.title,name:m.title,url:m.sourceUrl,releaseDate:m.date,score:0,stageScore:null,watched:'未观看'};c.works=[w];assert.ok(render('/artists/newjeans',c).includes('观看与评分'));c.works=[{...w,url:'https://youtube.com/watch?v=wrong000000'}];assert.ok(!render('/artists/newjeans',c).includes('观看与评分'));});
test('legacy filter queries and exact artist return context survive',()=>{const u='/artists/newjeans?section=works&queue=unrated&q=Super&format=mv';assert.equal(component(u,fixture()).returnUrl(u),u);const h=render(u);assert.ok(h.includes('value="Super"'));assert.ok(h.includes('看过待评分'));const member='/artists/newjeans?section=members&member=recvxyICzHLSfX&roster=history';assert.equal(component(member,fixture()).returnUrl(member),member);assert.ok(source.includes('useArtistScroll'));assert.ok(source.includes('data-member-work-trigger'));});
test('NewJeans uses licensed self-hosted Nunito Sans without runtime external font requests', () => {
 const family = "font-family:'NewJeans Nunito Sans'";
 const sources = "src:url('/fonts/NunitoSans-Variable.woff2') format('woff2'),url('/fonts/NunitoSans-Variable.ttf') format('truetype')";
 for (const file of ['components/candidate/newjeans-design.css', 'app/newjeans-experience.css', 'components/candidate-index-fonts.css', 'app/work-theme-tokens.css']) {
  const styles = fs.readFileSync(file, 'utf8');
  const face = styles.match(/@font-face\s*\{[^}]*\}/g)?.find(rule => rule.includes(family));
  assert.ok(face?.includes(sources), file);
  assert.ok(face.includes('font-weight:200 1000') && face.includes('font-stretch:75% 125%'), file);
 }
 const ttf = fs.statSync('public/fonts/NunitoSans-Variable.ttf');
 const woff2 = fs.readFileSync('public/fonts/NunitoSans-Variable.woff2');
 assert.ok(ttf.size > 100000);
 assert.equal(woff2.subarray(0, 4).toString(), 'wOF2');
 assert.ok(woff2.length < ttf.size);
 assert.match(fs.readFileSync('public/fonts/nunitosans-OFL.txt', 'utf8'), /SIL OPEN FONT LICENSE/);
 const css = fs.readFileSync('components/candidate/newjeans-design.css', 'utf8');
 assert.doesNotMatch(css, /@import|url\(['"]?https?:/);
 assert.match(css, /'PingFang SC','Microsoft YaHei'/);
});

test('seven public release details retain exact cover, credits, dates, sources and track titles',()=>{for(const r of data.releases){for(const section of ['works','records']){const html=render(`/artists/newjeans?section=${section}&release=${r.id}`);assert.ok(html.includes('data-public-release-id="'+r.id+'"'));assert.ok(html.includes(r.title));assert.ok(html.includes(r.date));assert.ok(html.includes(r.sourceUrl));assert.ok(html.includes(data.assets.find(a=>a.key===r.imageKey).figmaDisplayPath.replace('public','')));for(const t of r.tracks??[])assert.ok(html.includes(t.title));}}});
test('SBS 2023-08-06 detail remains read-only and cannot score the different KBS production stage',()=>{const c=fixture();c.works=[{id:'recvxyOz5XdFJL',groupIds:[data.groupId],song:'Super Shy',name:'Super Shy',url:'https://www.youtube.com/watch?v=ArmDp-zijuc',releaseDate:'2023-07-07',score:null,stageScore:9,watched:'未观看',stage:{url:'https://www.youtube.com/watch?v=P14lg1Nlwa0'}}];const html=render('/artists/newjeans?section=works&media=newjeans-stage-super-shy-inkigayo-20230806',c);assert.ok(html.includes('data-public-media-id="newjeans-stage-super-shy-inkigayo-20230806"'));assert.ok(html.includes('OC466811493'));assert.ok(html.includes('2023-08-06'));assert.ok(html.includes('release=newjeans-release-get-up'));assert.ok(!html.includes('为这条舞台评分'));assert.ok(!html.includes('P14lg1Nlwa0'));assert.ok(!html.includes('9.0'));});
test('public detail links fail closed for unknown, duplicated, conflicting or member-scoped keys',()=>{for(const query of ['section=works&release=nope','section=works&release=newjeans-release-supernatural&release=newjeans-release-get-up','section=works&media=newjeans-stage-super-shy-inkigayo-20230806&release=newjeans-release-get-up','section=members&release=newjeans-release-get-up','section=works&release=newjeans-release-get-up&member=recvxyICzHGklh']){const html=render('/artists/newjeans?'+query);assert.ok(html.includes('未找到这条公开资料'));assert.ok(!html.includes('data-public-release-id'));assert.ok(!html.includes('data-public-media-id'));}});
test('release and public stage return URLs preserve exact query without changing full timeline data',()=>{for(const query of ['section=works&release=newjeans-release-get-up','section=records&release=newjeans-release-supernatural','section=works&media=newjeans-stage-super-shy-inkigayo-20230806']){const url='/artists/newjeans?'+query;assert.equal(component(url,fixture()).returnUrl(url),url);}const html=render('/artists/newjeans?section=updates');assert.ok(html.includes('nj-timeline-shell'));assert.ok(html.includes('data-full-timeline'));assert.ok(html.includes('最早在先'));assert.ok(!Object.hasOwn(data,'timeline'));assert.ok(source.includes('exactUrl&&safeArtistReturn(exactUrl)?exactUrl'));});

test('newjeans approved member looks retain private primary and qualified reference without promoting legacy',()=>{
 const d=fixture();d.mode='live';const m=d.members[0];const w={...(d.works[0]||{}),id:'recLookWork',name:'Synthetic look',song:'Synthetic look',groupIds:m.groupIds,url:'https://www.youtube.com/watch?v=abcdefghijk',score:0,stageScore:null,stage:null};d.works.push(w);
 const r={id:'recLookRating',memberIds:[m.id],workIds:[w.id],score:0,stylingScore:null,photo:{table:'ratings',recordId:'recLookRating',fieldId:'photos',index:4,sourceKind:'mv_look_photo',approvedLookIdentity:{sameLook:true,memberId:m.id,workId:w.id,videoId:'abcdefghijk'}}};
 r.referencePhoto={...r.photo,index:0,sourceKind:'mv_still',kind:'本 MV 截图'};d.ratings.push(r);
 const url='/artists/newjeans?section=members&member='+m.id,before=JSON.stringify(d),html=render(url,d);
 assert.match(html,/mv-look-native/);assert.match(html,/本MV同造型照片/);assert.match(html,/原MV截图/);assert.match(html,/record=recLookRating&amp;index=4/);assert.doesNotMatch(html,/<img[^>]+record=recLookRating[^>]+index=0/);assert.equal(JSON.stringify(d),before);
 r.referencePhoto.kind='本 MV 合照拼图';assert.doesNotMatch(render(url,d),/原MV截图/);
 r.photo.sourceKind='mv_still';r.photo.kind='本 MV 截图';r.photo.nativeIdentity={memberId:m.id,workId:w.id};const legacy=render(url,d);assert.match(legacy,/record=recLookRating&amp;index=4/);assert.doesNotMatch(legacy,/mv-look-native|本MV同造型照片|原MV截图/);
 r.photo=null;assert.doesNotMatch(render(url,d),/record=recLookRating|原MV截图/);
});
