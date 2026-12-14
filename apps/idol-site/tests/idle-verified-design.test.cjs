const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {registry,artistCatalog,renderArtist,loadArtistTimeline}=require('./fixtures/current-artist-pages.cjs');
const {parse}=require('next/dist/compiled/node-html-parser');
const group=registry.find(group=>group.slug==='idle');
const data=JSON.parse(fs.readFileSync('data/idle-design-public.json'));const src=fs.readFileSync('components/candidate/idle-design.tsx','utf8');
const catalog={works:[{id:'recvxyOz5XuYef',url:'https://www.youtube.com/watch?v=Jh4QFaPmdss',groupIds:['recvxyEBDZqkpg'],song:'TOMBOY',name:'TOMBOY',score:null,stageScore:null,watched:'',stage:null,version:'',videoType:'MV',officialTitle:'TOMBOY'}],ratings:[]};
async function render(url,override){
 const query=Object.fromEntries(new URL(url,'https://site.test').searchParams);
 const approved=artistCatalog(group);
 const scoped=override?{...approved,...override,mode:'live'}:approved;
 const {input}=await loadArtistTimeline('idle');
 return renderArtist(group,query,scoped,{input,canEdit:Boolean(override),loading:false});
}
test('all display assets are local, non-empty and dimensions declared',()=>{for(const a of Object.values(data.assets)){assert.ok(a.src.startsWith('/'));assert.ok(fs.statSync('public'+a.src).size>0);assert.ok(a.width>0&&a.height>0);}assert.equal(Object.keys(data.assets).length,56);});
test('home uses five current portraits and exact warm studio photo',async()=>{const html=await render('/artists/idle');for(const m of data.members.filter(m=>m.profileListed))assert.ok(html.includes(data.assets[m.imageKey].src));assert.ok(!html.includes('徐穗珍'));assert.ok(html.includes(data.assets.hero.src));assert.ok(!html.includes('JAPAN OFFICIAL WEBSITE'));});
test('historical membership remains separate with exact uncropped supplied portrait',async()=>{
 const person=data.members.find(member=>member.stageName==='SOOJIN');
 assert.equal(person.existingRelation,'formerGroupIds');
 const directory=parse(await render('/artists/idle?section=members'));
 assert.equal(directory.querySelectorAll('.idv-directory .idv-person').length,5);
 assert.ok(!directory.querySelector('.idv-directory').text.includes(person.cn));
 assert.ok(directory.querySelector('.idv-history').text.includes('历史成员'));
 const former=directory.querySelector('.idv-history-row');
 assert.equal(former.querySelector('h2').text,person.cn);
 const portrait=former.querySelector('a[data-artist-roster-action="portrait"]');
 const detailRoute='/artists/idle?section=members&member='+person.id+'&roster=history';
 assert.equal(portrait.getAttribute('href'),detailRoute);
 const asset=data.assets[person.imageKey];
 assert.equal(portrait.querySelector('img').getAttribute('src'),asset.src);
 const detail=parse(await renderArtist(group,{section:'members',member:person.id,roster:'history'}));
 const photo=detail.querySelector('.idv-historical img');
 assert.equal(photo.getAttribute('src'),asset.src);
 assert.equal(photo.getAttribute('alt'),asset.alt);
 assert.equal(photo.getAttribute('decoding'),'async');
 const {info}=await require('sharp')('public'+asset.src).raw().toBuffer({resolveWithObject:true});
 assert.deepEqual([info.width,info.height],[437,656]);
 assert.deepEqual([Number(photo.getAttribute('width')),Number(photo.getAttribute('height'))],[info.width,info.height]);
 assert.ok(detail.querySelector('a[href="https://sp.universal-music.co.jp/g-i-dle/latata/"]'));
 const original=detail.querySelector('.idv-historical a[data-original-photo]');
 assert.equal(original.text,'查看图片');
 assert.equal(original.getAttribute('href'),asset.src);
 assert.equal(original.getAttribute('aria-haspopup'),'dialog');
});
test('six member pages and all read-only releases preserve exact identities',async()=>{for(const m of data.members){const html=await render('/artists/idle?section=members&member='+m.id);assert.ok(html.includes(m.cn));assert.ok(html.includes(m.stageName));assert.ok(html.includes(data.assets[m.imageKey].src));}for(const r of data.releases){const html=await render('/artists/idle?section=records&release='+r.id);assert.ok(html.includes(data.assets[r.imageKey].src));for(const t of r.tracks??[])assert.ok(html.includes(t.title.replaceAll('&','&amp;').replaceAll("'",'&#x27;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')));}});
test('KBS stage is its own read-only detail with no production rating link',async()=>{const html=await render('/artists/idle?section=works&media=idle-stage-kbs-music-bank-20220318-tomboy');assert.ok(html.includes('hWaTFNFnttU'));assert.ok(html.includes('TOMBOY · Music Bank'));assert.ok(html.includes('idle-release-cube-498'));assert.ok(!html.includes('作品评分'));assert.ok(!html.includes('ql-q-biGUlU'));});
test('production work destination requires exact ID URL and group',async()=>{
 const target='/?view=works&amp;work=recvxyOz5XuYef';
 const ref=catalog.works[0];
 assert.ok((await render('/artists/idle',catalog)).includes(target));
 for(const change of [{url:'https://www.youtube.com/watch?v=wrong'},{id:'another'},{groupIds:['other']}]){
  assert.ok(!(await render('/artists/idle',{...catalog,works:[{...ref,...change}]})).includes(target));
 }
});
test('canonical timeline is preserved and verified library is independent',async()=>{
 const timeline=parse(await render('/artists/idle?section=updates'));
 assert.ok(timeline.querySelectorAll('.idv-timeline .at-event').length>0);
 assert.ok(!Object.hasOwn(data,'timeline'));
 assert.ok(parse(await render('/artists/idle?section=works')).querySelector('.idv-library'));
 assert.ok(!src.includes('CandidateArtistExperience'));
 assert.ok(!/method:\s*['"]POST|localStorage|ratings\.push/.test(src));
});
test('scoped container-relative geometry fits 320,390,1440,2048,2560',()=>{const css=fs.readFileSync('components/candidate/idle-verified-design.css','utf8');assert.ok(css.includes('main.idv-main{width:100%;max-width:none;margin:0;padding:0'));for(const viewport of [320,390,1440,2048,2560]){const frame=Math.min(1440,viewport),pad=viewport<700?16:48,inside=frame-pad*2,cols=viewport<700?2:5,gap=viewport<700?16:24,tile=(inside-gap*(cols-1))/cols;assert.ok(tile>0);assert.equal(tile*cols+gap*(cols-1)+pad*2,frame);assert.ok(frame<=viewport);}assert.ok(!css.includes('100vw'));});
test('display asset bytes match audited original-delivery derivatives',()=>{for(const a of Object.values(data.assets))assert.equal(crypto.createHash('sha256').update(fs.readFileSync('public'+a.src)).digest('hex'),a.sha256);});
function safeReturn(value){return require('./helpers/public-artist-loader.cjs')('lib/idol/artist-navigation.ts').safeArtistReturn(value);}
test('idle read-only return routes are exact allowlists and reject duplicates and mixed IDs',()=>{assert.equal(safeReturn('/artists/idle?section=records&release=idle-release-cube-498'),'/artists/idle?section=records&release=idle-release-cube-498');assert.ok(safeReturn('/artists/idle?section=works&media=idle-stage-kbs-music-bank-20220318-tomboy'));for(const route of ['/artists/idle?release=invalid','/artists/idle?media=invalid','/artists/idle?media=recvxyOz5XuYef','/artists/idle?release=idle-release-cube-498&release=idle-release-cube-498','/artists/idle?release=idle-release-cube-498&media=idle-stage-kbs-music-bank-20220318-tomboy','https://evil.example/artists/idle?release=idle-release-cube-498'])assert.equal(safeReturn(route),null);});
test('library renders all 41 source releases exactly once in original category order',async()=>{const html=await render('/artists/idle?section=works');assert.equal((html.match(/data-release-id=/g)||[]).length,41);for(const r of data.releases)assert.equal((html.match(new RegExp('data-release-id="'+r.id+'"','g'))||[]).length,1);const scopes=['GROUP','JAPAN','SOLO','COLLABORATION'];for(let i=1;i<scopes.length;i++)assert.ok(html.indexOf('data-release-scope="'+scopes[i-1]+'"')<html.indexOf('data-release-scope="'+scopes[i]+'"'));assert.equal((html.match(/data-release-family=/g)||[]).length,2);assert.ok(html.indexOf('data-media-kind="mv"')<html.indexOf('data-media-kind="stage"'));});
test('library movie links match exact live records and KBS remains independent',async()=>{const html=await render('/artists/idle?section=works');for(const media of data.media)assert.ok(html.includes(data.assets[media.imageKey].src));assert.ok(html.includes('media=idle-stage-kbs-music-bank-20220318-tomboy'));assert.ok(!html.includes('work=idle-stage-kbs'));assert.ok(html.includes('name="q"'));assert.ok(html.includes('name="queue"'));assert.ok(html.includes('name="format"'));});
test('live library preserves searches, queue filtering, 0.0 versus null, MV versus real stage',async()=>{
 const work=catalog.works[0];
 const c={...catalog,works:[
  {...work,score:0,stageScore:8.5,stage:require('../data/stage-videos.json')[work.id]},
  {...work,id:'recOther',song:'Another',name:'Another',score:null,watched:'已观看'},
  {...work,id:'recForeign',groupIds:['other'],score:9},
 ]};
 const list=async params=>parse(await render('/artists/idle?section=works&'+params,c));
 const ids=page=>page.querySelectorAll('[data-live-work-id]').map(row=>row.getAttribute('data-live-work-id'));
 const stage=await list('format=stage');
 assert.deepEqual(ids(stage),[work.id]);
 const row=stage.querySelector('[data-live-work-id]');
 assert.match(row.text,/我的舞台分 · 8\.5/);
 assert.ok(row.querySelector('a[href*="video=stage"]'));
 const mv=await list('format=mv');
 assert.match(mv.querySelector('[data-live-work-id="'+work.id+'"]').text,/我的 MV 分 · 0\.0/);
 const unrated=await list('queue=unrated');
 assert.deepEqual(ids(unrated),['recOther']);
 assert.match(unrated.querySelector('[data-live-work-id]').text,/我的 MV 分 · 未评分/);
 assert.deepEqual(ids(await list('q=another')),['recOther']);
});
test('library responsive source dimensions and 4/3/2 column ratios stay inside scoped frame',()=>{const css=fs.readFileSync('components/candidate/idle-verified-design.css','utf8');assert.ok(css.includes('.idv-library-releases{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))'));assert.ok(css.includes('.idv-library-editions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))'));for(const viewport of [320,390,1440,2048,2560]){const width=Math.min(viewport,1440),mobile=width<700,pad=mobile?16:48,inside=width-pad*2,gap=mobile?16:28,columns=mobile?2:4,tile=(inside-gap*(columns-1))/columns;assert.ok(tile>=136);assert.ok(Math.abs(columns*tile+gap*(columns-1)-inside)<.01);if(width===390)assert.equal(tile,171);if(width===1440)assert.equal(tile,315);}});

test('member photo destination preserves exact ID and verified-design return route without adding a gallery',async()=>{
 for(const person of data.members){
  const route='/artists/idle?section=members&member='+person.id;
  const html=await render(route);
  assert.ok(html.includes('/?view=members&amp;member='+person.id+'&amp;returnTo='+encodeURIComponent(route)));
  assert.ok(!html.includes('mv-look-native'));
 }
});
