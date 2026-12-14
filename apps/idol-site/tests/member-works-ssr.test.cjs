const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const path=require('node:path'),Module=require('node:module'),esbuild=require('esbuild');
const code=esbuild.buildSync({stdin:{contents:require('./helpers/catalog-view-source.cjs')()+'\nexport {MemberDetail};',resolveDir:path.resolve('app'),loader:'tsx'},bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',external:['react','react/*','react-dom','react-dom/*'],loader:{'.css':'empty'},logLevel:'silent'}).outputFiles[0].text;
const compiled=new Module(path.resolve('tests/.member-ssr.cjs'),module);compiled.paths=module.paths;compiled._compile(code,path.resolve('tests/.member-ssr.cjs'));const {MemberDetail}=compiled.exports;
const member={id:'m',name:'MEMBER',stageName:'MEMBER',cnName:'',groupIds:['g'],photo:null,favorite:2,note:'my note',status:'',country:'',role:'',profile:'数据库介绍唯一',officialUrl:'https://example.com/member'};
const work={id:'w',song:'Exact MV',name:'Exact MV',groupIds:['g'],score:10,version:'韩文原版',videoType:'官方MV'};
function render(recognition='本MV截图 · 具名图注'){const rating={id:'r',memberIds:['m'],workIds:['w'],score:8,stylingScore:9,recognition,photo:{table:'ratings',recordId:'r',index:0},note:'',memory:''};return renderToStaticMarkup(React.createElement(MemberDetail,{member,data:{mode:'live',works:[work],ratings:[rating],members:[member],groups:[{id:'g',name:'GROUP'}]},onBack(){},onWork(){},onSaved(){}}));}
// Actual React SSR, with synthetic inputs. No DOM/browser/hydration or production writes.
test('member React render presents derived composite and two personal score dimensions',()=>{const html=render();assert.match(html,/作品综合分/);assert.match(html,/>8\.5<\/strong>/);assert.match(html,/个人表现/);assert.match(html,/个人造型/);assert.match(html,/>8\.0<\/strong>/);assert.match(html,/>9\.0<\/strong>/);assert.doesNotMatch(html,/我的个人喜爱分|>10\.0<|>2\.0</);assert.match(html,/my note/);assert.match(html,/table=ratings&amp;record=r/);assert.doesNotMatch(html,/i\.ytimg/);});
test('collage is not mislabeled as a personal styling image',()=>{const html=render('本MV具名全员拼图');assert.match(html,/认人图待补/);assert.doesNotMatch(html,/table=ratings/);});
test('work card separates photo enlargement from work navigation without nested buttons',()=>{const html=render();assert.match(html,/data-browse-anchor="work-w"/);const card=html.slice(html.indexOf('<article data-browse-anchor="work-w"'),html.indexOf('</article>')+10);assert.equal((card.match(/<button/g)||[]).length,2);assert.doesNotMatch(card,/<a /);assert.match(card,/查看作品/);assert.match(card,/查看MEMBER的本MV认人图原图/);assert.doesNotMatch(card,/<button[^>]*>[\s\S]*?<button[\s\S]*?<\/button>[\s\S]*?<\/button>/);});
test('ordinary member detail archive image is fully contained without changing source or retry behavior',()=>{const m={...member,photo:{table:'members',recordId:'m',index:0}};const html=renderToStaticMarkup(React.createElement(MemberDetail,{member:m,data:{mode:'live',works:[],ratings:[],members:[m],groups:[]},onBack(){},onWork(){},onSaved(){}}));const image=html.match(/<img[^>]+>/)?.[0]??'';assert.match(image,/src="\/api\/media\?table=members&amp;record=m&amp;index=0"/);assert.match(image,/style="object-fit:contain"/);assert.match(html,/档案资料照/);});
test('full framing is opt-in at the member-detail callsite, not a global photo or video crop change',()=>{const source=require('./helpers/catalog-view-source.cjs')();assert.equal((source.match(/fit="contain"/g)||[]).length,1);assert.match(source,/<PhotoView photo=\{m.photo\}[^>]+fit="contain"/);const artist=fs.readFileSync('components/candidate-artist-experience.tsx','utf8');assert.equal((artist.match(/complete=\{!!(?:portrait\(m\)|selected)\?\.official\}/g)||[]).length,3);assert.match(artist,/style=\{complete\?\{objectFit:'contain'\}:undefined\}/);});

test('root member detail renders database introduction and official link exactly once',()=>{const s=render();assert.equal((s.match(/数据库介绍唯一/g)||[]).length,1);assert.equal((s.match(/相关官方页面/g)||[]).length,1);});

test('shared profile has real ordered modules and keeps private notes after both scored and public work lists',()=>{
 const record=JSON.parse(fs.readFileSync('data/public-work-credits.json')).records.find(r=>r.workId==='recvxIZFknJ2Rq');
 const m={...member,id:record.memberIds[0],groupIds:[record.groupId],formerGroupIds:[],note:'ordered-private-note'};
 const scored={...work,id:'recLayoutScored',groupIds:[record.groupId]},reference={...work,id:record.workId,song:'Reference credited work',groupIds:[record.groupId],url:'https://www.youtube.com/watch?v='+record.videoId};
 const data={mode:'live',members:[m],groups:[{id:record.groupId,name:'GROUP'}],works:[scored,reference],ratings:[{id:'recLayoutRating',memberIds:[m.id],workIds:[scored.id],score:0,stylingScore:0,note:'',memory:'',photo:null}]};
 const before=JSON.stringify(data),html=renderToStaticMarkup(React.createElement(MemberDetail,{member:m,data,onBack(){},onWork(){},onSaved(){}}));
 const modules=[...html.matchAll(/data-member-module="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(modules,['identity','basic','scores','works','public','career','personal','sources']);
 assert.equal((html.match(/数据库介绍唯一/g)||[]).length,1);assert.equal((html.match(/相关官方页面/g)||[]).length,1);
 assert.ok(html.indexOf('ordered-private-note')>html.indexOf('data-credit-member='));assert.match(html,/>0\.0<\/strong>/);
 assert.match(html,/公开作品资料/);assert.doesNotMatch(html,/这里的条目不生成个人评分/);assert.equal(JSON.stringify(data),before);
});
