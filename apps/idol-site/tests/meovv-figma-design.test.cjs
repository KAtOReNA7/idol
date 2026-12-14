const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const harness=fs.readFileSync('tests/candidate-density.test.cjs','utf8').split("for(const [slug,count]")[0];
const context={require,URL,URLSearchParams,AbortController,DOMException,setTimeout,clearTimeout};
vm.runInNewContext(harness+';globalThis.renderCandidate=renderer;globalThis.makeScenario=scenario;',context);
function scene(){const {c,data}=context.makeScenario('meovv',5),seed=data.works[0],member=data.members[0],stages=JSON.parse(fs.readFileSync('data/stage-videos.json','utf8'));const names=['金粹仁','李嘉元','田中杏奈','罗潾','埃拉·麦肯齐·格罗斯'];data.members=Object.entries(c.portraits).map(([id,p],i)=>({...member,id,stageName:p.stageName,cnName:names[i],profile:'具名成员简介',photo:null}));data.works=JSON.parse(fs.readFileSync('data/stages/inventory.json','utf8')).works.filter(w=>w.groupIds.includes(c.groupId)).map(w=>({...seed,id:w.recordId,name:w.name,song:w.song,groupIds:w.groupIds,url:w.mv.url,videoType:w.mv.videoType,channel:w.mv.channel,releaseDate:w.mv.releaseDate??'',stage:stages[w.recordId]??null,score:null,stageScore:null}));data.ratings=[];return {c,data};}
const render=(c,data,url='/artists/meovv')=>context.renderCandidate(data,url).render(c);
test('the MEOVV wordmark is a named homepage heading and still navigates home',()=>{
 const {c,data}=scene();
 const {document}=require('linkedom').parseHTML(render(c,data));
 assert.equal(document.querySelectorAll('h1').length,1);
 const link=document.querySelector('header h1[aria-label="MEOVV"] button[aria-label="MEOVV 首页"]');
 assert.ok(link);
 assert.equal(link.querySelector('img').alt,'MEOVV');
});
test('actual design homepage uses city hero, official logo, all five releases and five authentic square portraits',()=>{const {c,data}=scene(),html=render(c,data);assert.match(html,/group-spotify-hero.jpg/);assert.match(html,/meovv-logo-white.png/);for(const n of ['MEOW','TOXIC','HANDS UP','BURNING UP','BITE NOW'])assert.ok(html.includes(n));for(const p of Object.values(c.portraits))assert.ok(html.includes(p.image.replace('.jpg','-roster.webp')));for(const m of data.members)assert.ok(html.includes(m.cnName));assert.deepEqual([...html.matchAll(/data-work-id="([^"]+)"/g)].map(m=>m[1]),['rec28ldfRTrB45','rec28ldfRTrJ3E','rec28ldfRTrJgk']);assert.doesNotMatch(html,/SHARP|SOFT|留给自己的|从这三支/);});
test('complete real works and nine formal stages retain original work links and safe return paths',()=>{const {c,data}=scene(),html=render(c,data,'/artists/meovv?section=works');for(const w of data.works)assert.ok(html.includes(`work=${w.id}`),w.id);assert.equal((html.match(/data-video-kind="stage"/g)||[]).length,data.works.filter(w=>w.stage).length);for(const href of [...html.matchAll(/href="([^"]+)"/g)].map(m=>m[1].replaceAll('&amp;','&')).filter(x=>x.includes('work='))){const u=new URL(href,'https://test.invalid');assert.equal(u.pathname,'/');assert.equal(u.searchParams.get('returnTo'),'/artists/meovv?section=works');assert.ok(!u.searchParams.has('score'));}assert.match(html,/搜索本团作品/);assert.match(html,/高分重温/);});
test('art matches exact canonical work and video, never replaces missing images or different stages',()=>{const {data}=scene(),{meovvVideoArt}=context.renderCandidate(data,'/artists/meovv').load('lib/idol/candidate/meovv-figma-assets.ts');for(const w of data.works){const art=meovvVideoArt(w);if(['rec28ldfRTrJne','rec28ldfRTrJzg'].includes(w.id))assert.equal(art,null);else assert.ok(art,w.song);assert.equal(meovvVideoArt({...w,id:'recWrong'}),null);assert.equal(meovvVideoArt({...w,url:'https://www.youtube.com/watch?v=wrong'}),null);if(w.stage&&!['rec28ldfRTrB45','rec28ldfRTrJ7M','rec28ldfRTrLsE'].includes(w.id))assert.equal(meovvVideoArt(w,true),null,w.song);if(w.stage){assert.equal(meovvVideoArt({...w,stage:{...w.stage,videoId:'wrong'}},true),null);assert.equal(meovvVideoArt({...w,stage:{...w.stage,url:'https://www.youtube.com/watch?v=wrong'}},true),null);assert.equal(meovvVideoArt({...w,stage:{...w.stage,clip:{startSeconds:1,endSeconds:20}}},true),null);}}});
test('work cards use the exact video preview when the design supplied no image and omit empty media',()=>{
 const {c,data}=scene(),page='/artists/meovv?section=works';
 const card=(html,id)=>html.match(new RegExp(`<article[^>]*data-work-id="${id}"[^>]*data-video-kind="work"[^>]*>([\\s\\S]*?)</article>`))[1];
 const covers=require('../data/runtime/mv-public-covers.json'),html=render(c,data,page);
 for(const id of ['rec28ldfRTrJne','rec28ldfRTrJzg']){
  const work=data.works.find(row=>row.id===id),videoId=new URL(work.url).searchParams.get('v');
  const cover=covers.find(row=>row.videoId===videoId&&row.workId===id);
  assert.ok(card(html,id).includes('src="'+cover.src+'"'));
 }
 const id='rec28ldfRTrJne',missing={...data,works:data.works.map(work=>work.id===id?{...work,url:'',stage:null}:work)};
 assert.doesNotMatch(card(render(c,missing,page),id),/<img|mf-work-image/);
});
test('member pages retain real names and facts, lightbox hook and existing personal-record route without fabricated relationships',()=>{const {c,data}=scene();for(const m of data.members){const html=render(c,data,'/artists/meovv?section=members&member='+m.id);assert.ok(html.includes(m.cnName));assert.ok(html.includes(m.stageName));assert.ok(html.includes(c.portraits[m.id].image));assert.match(html,/aria-haspopup="dialog"/);assert.match(html,/个人记录/);assert.doesNotMatch(html,/关联作品|暂无关联作品|作品综合分/);}assert.match(render(c,data,'/artists/meovv?section=members&member=recForeign'),/这个成员不在本团档案中/);});
test('related works preserve genuine zero scores versus missing scores, data remains untouched',()=>{const {c,data}=scene(),m=data.members[0],w=data.works[0];data.ratings=[{id:'recTestRating',memberIds:[m.id],workIds:[w.id],score:0,stylingScore:null,photo:null,note:'',memory:''}];const before=JSON.stringify(data),html=render(c,data,'/artists/meovv?section=members&member='+m.id);assert.match(html,/表现 0\.0/);assert.match(html,/造型 未评分/);assert.match(html,/关联作品/);assert.equal(JSON.stringify(data),before);});
test('full canonical oldest-first timeline and safe history machinery are retained',()=>{const {c,data}=scene();for(const section of ['overview','updates'])assert.match(render(c,data,'/artists/meovv?section='+section),/artist-timeline/);const source=fs.readFileSync('components/candidate/meovv-design.tsx','utf8');assert.match(source,/<ArtistTimelineHost groupId=\{content.groupId\}/);assert.match(source,/newArtistHistoryState\(window.history.state\)/);assert.match(source,/aria-expanded=\{menuOpen\}/);assert.match(source,/event.key==='Escape'/);assert.doesNotMatch(source,/method:\s*['"](?:POST|PATCH|PUT|DELETE)/);});
test('every new runtime asset has exact approved bytes and responsive slot geometry',()=>{const manifest=JSON.parse(fs.readFileSync('data/meovv-figma-asset-manifest.json','utf8'));assert.equal(manifest.length,14);for(const row of manifest){const bytes=fs.readFileSync('public'+row.runtime);assert.ok(bytes.length);assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),row.sha256);}const css=fs.readFileSync('components/candidate/meovv-figma-design.css','utf8');assert.match(css,/aspect-ratio:2660\/1140/);assert.match(css,/\.mf-roster-photo\{[^}]*aspect-ratio:1/);assert.match(css,/\.mf-work-image\{[^}]*aspect-ratio:16\/9/);assert.match(css,/@media\(max-width:359px\)/);assert.match(css,/\.mf-work-image:has\(>\.ri-fallback\)\{aspect-ratio:auto/);});

test('reviewed member biography appears once and Chinese heading does not duplicate the stage subtitle',()=>{const {c,data}=scene(),m=data.members[0];const html=render(c,data,'/artists/meovv?section=members&member='+m.id);assert.equal(html.split(m.profile).length-1,1);assert.ok(html.includes('<h1 class="member-display-name">'+m.cnName+'</h1><p>'+m.stageName+'</p>'));const source=fs.readFileSync('components/candidate/meovv-design.tsx','utf8');assert.match(source,/if\(!replace\)window.requestAnimationFrame\(/);});
test('active Figma timeline applies a CJK-first title font for Chinese brackets',()=>{const css=fs.readFileSync('components/candidate/meovv-figma-design.css','utf8');assert.match(css,/\.meovv-figma \.mf-timeline \.at-event h3\{font-family:"Noto Sans CJK SC","PingFang SC","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif\}/);});

test('MEOVV roster names and portrait alternatives include each name only once',()=>{
 const {c,data}=scene(),before=JSON.stringify(data);
 for(const url of ['/artists/meovv','/artists/meovv?section=members']){
  const html=render(c,data,url);
  for(const m of data.members){
   assert.ok(html.includes(`<strong class="member-display-name">${m.cnName}</strong><small>${m.stageName}</small>`));
   assert.ok(html.includes(`alt="${m.cnName} · ${m.stageName}"`));
   assert.ok(!html.includes(`${m.cnName} · ${m.stageName} ${m.stageName}`));
  }
 }
 assert.equal(JSON.stringify(data),before);
 const m=data.members[0];m.cnName='';m.stageName='UNREVIEWED';m.photo={table:'members',recordId:m.id,index:0};
 const html=render(c,data,'/artists/meovv?section=members');
 assert.ok(html.includes('<strong class="member-display-name">UNREVIEWED</strong></span>'));
 assert.ok(!html.includes('<small>UNREVIEWED</small>'));
 assert.ok(html.includes('alt="UNREVIEWED"'));
 m.cnName='同名';m.stageName='同名';
 assert.ok(render(c,data,'/artists/meovv?section=members').includes('<strong class="member-display-name">同名</strong></span>'));
 const detail=render(c,data,'/artists/meovv?section=members&member='+m.id);
 assert.ok(detail.includes('<h1 class="member-display-name">同名</h1></div>'));
 assert.ok(!detail.includes('alt="同名 同名"'));
});
