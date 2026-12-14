const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const cache={};function load(file){if(cache[file])return cache[file];const e={};cache[file]=e;const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;vm.runInNewContext('(function(require,exports){'+code+'})',{URL,URLSearchParams})(name=>require('./helpers/timeline-dependency-loader.cjs').timelineDependency(name)??load('lib/idol/'+name.slice(2)+'.ts'),e);return e;}
const {artistRoute,artistRouteUrl,artistCollection,artistWorkRows,artistWorkUrl,artistMemberUrl,artistWorkScoreLabel,SAMPLE_GROUP_ID}=load('lib/idol/artist-preview.ts');
test('artist preview routes are isolated and roundtrip without arbitrary URL navigation',()=>{const r=artistRoute('https://site.test/preview/babymonster?section=works&queue=unrated&q=DRIP&member=recA');assert.equal(artistRouteUrl(r),'/preview/babymonster?section=works&member=recA&queue=unrated&q=DRIP');assert.equal(artistRoute('https://site.test/?section=unknown&member=https://evil.example&queue=unknown').member,null);assert.equal(artistRoute('https://site.test/?section=unknown').section,'overview');assert.equal(artistRoute('https://site.test/?q='+('a'.repeat(201))).search.length,200);});
test('sample selects only the existing exact group, stable IDs and distinct real works',()=>{const w={id:'recOne',groupIds:[SAMPLE_GROUP_ID],score:0,stageScore:null,watched:'',url:'url',releaseDate:'2026-01-01'},data={groups:[{id:SAMPLE_GROUP_ID}],members:[{id:'recM',groupIds:[SAMPLE_GROUP_ID]},{id:'recOther',groupIds:['recElse']}],works:[w,w,{...w,id:'recOther',groupIds:['recElse'],score:10},{...w,id:'recPlaceholder',placeholder:{}}]};const before=JSON.stringify(data),c=artistCollection(data);assert.equal(c.works.length,1);assert.equal(c.mv.mean,0);assert.equal(c.mv.count,1);assert.equal(c.members.length,1);assert.equal(JSON.stringify(data),before);assert.equal(artistCollection({...data,groups:[]}),null);});
test('queue predicates preserve existing watched and zero-score semantics',()=>{const w={id:'recOne',song:'DRIP',name:'DRIP',version:'原版',videoType:'官方MV',officialTitle:'DRIP M/V',score:0,stageScore:null,watched:'已观看',url:'url'};assert.equal(artistWorkRows([w],'unrated','').length,0);assert.equal(artistWorkRows([{...w,score:null}],'unrated','DRIP').length,1);assert.equal(artistWorkRows([w],'rewatch','').length,0);});
test('all player and editing destinations use the existing supported application routes',()=>{assert.equal(artistWorkUrl({id:'recABC'}),'/?view=works&work=recABC');assert.equal(artistWorkUrl({id:'recABC'},true),'/?view=works&work=recABC&video=stage');assert.equal(artistMemberUrl('recXYZ'),'/?view=members&member=recXYZ');});
test('sample has no save path, uses authenticated catalog, and cannot alter source binding',()=>{const s=fs.readFileSync('components/artist-sample.tsx','utf8');assert.match(s,/useArtistCollectionCatalog\('babymonster',timelineOptions\)/);assert.doesNotMatch(s,/method\s*:\s*['"](?:POST|PUT|DELETE|PATCH)/);assert.doesNotMatch(s,/localStorage|sessionStorage|\/api\/save|\/api\/manage/);assert.match(s,/memberWorks\(data,m.id\)/);assert.match(s,/memberWorkSummary\(items\)/);assert.match(s,/collection\?\.members.find\(m=>m.id===route.member\)/);assert.match(s,/personal|暂无对应造型图/);});
test('public artist facts have real source links and local image assets, never private catalog fields', () => {
  const {directory, ...facts} = JSON.parse(fs.readFileSync('data/babymonster-artist.json', 'utf8'));
  for (const item of [facts.hero, ...facts.updates, ...facts.releases]) {
    assert.match(item.image, /^\/artist\/babymonster\/[a-zA-Z0-9._-]+$/);
    assert.ok(fs.existsSync('public' + item.image));
  }
  for (const update of facts.updates) {
    assert.match(update.date, /^2026-10-\d\d$/);
    assert.equal(new URL(update.url).hostname, 'yg-life.com');
  }
  for (const win of facts.wins) {
    assert.ok(/^https:\/\//.test(win.sourceUrl));
    assert.ok(win.date && win.song && win.show);
  }

  const privateFields = /\brec[A-Za-z0-9]{8,}|file_token|stageScore|stylingScore|FEISHU_APP_SECRET/;
  assert.doesNotMatch(JSON.stringify(facts), privateFields);
  const {artistCatalog, registry} = require('./fixtures/current-artist-pages.cjs');
  const group = registry.find(row => row.slug === 'babymonster');
  const catalog = artistCatalog(group);
  const directoryFields = {
    members: ['stageName', 'cnName', 'status'],
    works: ['name', 'song', 'version', 'videoType', 'officialTitle', 'releaseDate', 'videoId', 'stageAction'],
  };
  assert.deepEqual(Object.keys(directory).sort(), ['members', 'works']);
  assert.equal(directory.members.length, 7);
  assert.equal(directory.works.length, 19);
  for (const [kind, fields] of Object.entries(directoryFields)) {
    const visible = catalog[kind].filter(record => record.groupIds.includes(group.groupId));
    assert.deepEqual(directory[kind].map(record => record.id).sort(), visible.map(record => record.id).sort());
    for (const {id, ...publicFacts} of directory[kind]) {
      assert.deepEqual(Object.keys(publicFacts).sort(), [...fields].sort(), id);
      assert.doesNotMatch(JSON.stringify(publicFacts), privateFields);
    }
  }
});
test('styles are scoped to the standalone sample and preserve full mobile group image and individual photo containment',()=>{const s=fs.readFileSync('app/preview/babymonster/artist.css','utf8');assert.doesNotMatch(s,/(?:^|\})\s*(?:body|html|:root|\.header|\.work-card)\s*\{/);assert.match(s,/\.as-hero-image img\{object-fit:contain!important/);assert.match(s,/\.as-member-look>img[^}]+object-fit:contain/);assert.match(s,/\.as-tabs button[^}]+min-height:60px/);assert.match(s,/prefers-reduced-motion/);});
test('sample local filters do not synthesize framework history navigation events',()=>{const s=fs.readFileSync('components/artist-sample.tsx','utf8');assert.match(s,/new Event\('artist-location-change'\)/);assert.doesNotMatch(s,/new PopStateEvent/);assert.match(s,/addEventListener\('popstate',callback\)/);});

test('cross-page links use normal anchors and public images omit private referrer',()=>{const s=fs.readFileSync('components/artist-sample.tsx','utf8');assert.doesNotMatch(s,/from 'next\/link'/);assert.match(s,/<a href=\{href\} \{\.\.\.props\}>/);assert.match(s,/referrerPolicy="no-referrer"/);assert.doesNotMatch(s,/ARTIST 007/);});

test('video cover failure uses a titled play fallback rather than unrelated member or album imagery',()=>{const s=fs.readFileSync('components/artist-sample.tsx','utf8'),part=s.slice(s.indexOf('function VideoThumb('),s.indexOf('function WorkRow'));assert.match(part,/<ReliableImage/);assert.match(fs.readFileSync('components/reliable-image.tsx','utf8'),/onError=\{event =>.*commit\(state.generation, 'error'/);assert.match(part,/文字作品封面/);assert.match(part,/work.song\|\|work.name/);assert.doesNotMatch(part,/Picture|memberVisuals|content.hero|content.releases/);});

test('every collection row keeps the existing work score visible including zero and empty states',()=>{assert.equal(artistWorkScoreLabel(0),'0.0');assert.equal(artistWorkScoreLabel(8.5),'8.5');assert.equal(artistWorkScoreLabel(null),'未评分');const css=fs.readFileSync('app/preview/babymonster/artist.css','utf8');assert.match(css,/\.as-row-score-mobile\{display:flex/);assert.match(css,/\.as-row-score-desktop\{display:none/);assert.doesNotMatch(css,/\.as-row-score\{display:none/);const component=fs.readFileSync('components/artist-sample.tsx','utf8');assert.match(component,/artistWorkScoreLabel\(work.score\)/);});

test('cumulative sales totals count each release once, preserve zero, and never mix first weeks or unknown values',()=>{const {artistSalesTotals}=load('lib/idol/artist-preview.ts');const a={id:'a',title:'A',date:'2024-01-01',circle:{copies:100,asOf:'2026-09-30',cumulativeComplete:true},hanteoFirstWeek:{copies:80}},b={id:'b',title:'B',date:'2026-01-01',circle:{copies:200,asOf:'2026-09-30',cumulativeComplete:false}};assert.deepEqual(JSON.parse(JSON.stringify(artistSalesTotals([a,a,b]))),{copies:300,releaseCount:2,knownCount:2,partial:true});assert.equal(artistSalesTotals([a,b],'2026').copies,200);assert.equal(artistSalesTotals([{...a,circle:{...a.circle,copies:0}}]).copies,0);assert.equal(artistSalesTotals([{...a,circle:null}]).copies,null);assert.equal(artistSalesTotals([a,{...b,circle:null}]).knownCount,1);assert.equal(artistSalesTotals([a,{...a,circle:{...a.circle,copies:120}}]).copies,null);});

test('published sales seed reconciles all 15 nonoverlapping components and retains unknown periods',()=>{const d=JSON.parse(fs.readFileSync('data/babymonster-artist.json','utf8'));const keys=new Set();let total=0;for(const r of d.releases){assert.ok(r.id);assert.equal(r.circle.copies,r.circle.components.reduce((n,c)=>n+c.copies,0));for(const c of r.circle.components){const key=c.albumId+'|'+c.year;assert.ok(!keys.has(key));keys.add(key);assert.equal(new URL(c.sourceUrl).hostname,'circlechart.kr');}total+=r.circle.copies;}assert.equal(keys.size,15);assert.equal(total,3560526);assert.equal(d.salesCoverage.total,total);assert.equal(d.releases.flatMap(r=>r.circle.missingPeriods).length,3);assert.equal(d.salesCoverage.completeLifetimeTotal,false);});
