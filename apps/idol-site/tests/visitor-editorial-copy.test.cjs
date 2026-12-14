'use strict';

// Exercise actual production routes offline. See the pre-change audit in
// docs/codex/evidence/20261213-review/visitor-actions.csv. The CSV is a receipt,
// not a fixture. New releases and current/former members come from the project.
const assert = require('node:assert/strict');
const test = require('node:test');
const {compileFunction} = require('node:vm');
const {buildSync} = require('esbuild');
const {parseHTML} = require('linkedom');
const {createElement:h} = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const {registry, artistCatalog, renderArtist} = require('./fixtures/current-artist-pages.cjs');

const build = buildSync({
  stdin:{resolveDir:process.cwd(), loader:'tsx', contents:[
    'export {MemberDetail} from "./components/catalog/member-detail";',
    'export {WorkDetail} from "./components/catalog/work-detail";',
    'export {PublicAccessProvider as Access} from "./components/public-access";',
    'export {projectPublicCatalog} from "./lib/idol/public-catalog";',
  ].join('\n')},
  bundle:true, write:false, platform:'node', format:'cjs', jsx:'automatic',
  external:['react','react/*','react-dom','react-dom/*'], loader:{'.css':'empty'},
});
const pages = {exports:{}};
compileFunction(build.outputFiles[0].text,['module','exports','require'])(pages,pages.exports,require);
const {MemberDetail, WorkDetail, Access, projectPublicCatalog} = pages.exports;

// Keep the approved fixture's public identities, works and associations. Replace
// journal values before rendering either access level. No network or writes.
const catalogs = new Map();
const members = new Map();
for (const group of registry) {
  const original = artistCatalog(group);
  const data = projectPublicCatalog({
    ...original, mode:'live',
    counts:{...original.counts, ratedWorks:0, scoreSum:0},
    groups:original.groups.map(row=>({...row, note:'', average:null, ratedCount:0})),
    members:original.members.map(row=>({...row, note:'', favorite:null})),
    works:original.works.map(row=>({...row, note:'', watched:'', score:null, stageScore:null})),
    ratings:original.ratings.map(row=>({...row, note:'', memory:'', score:null, stylingScore:null})),
  });
  catalogs.set(group.slug,{group,data});
  for (const member of data.members) {
    if (member.groupIds.includes(group.groupId) || member.formerGroupIds?.includes(group.groupId))
      members.set(member.id,{member,data});
  }
}
function body(html) {
  const {document} = parseHTML('<html><body>'+html+'</body></html>');
  for (const el of document.querySelectorAll('script,style,template,[hidden],[inert]')) el.remove();
  return document.body;
}
async function artist(slug,query={},canEdit=false,data=catalogs.get(slug).data) {
  return body(await renderArtist(catalogs.get(slug).group,query,data,{canEdit}));
}
function detail(data,item,canEdit=false,initialView='mv') {
  const page = item.stageName!==undefined
    ? h(MemberDetail,{member:item,data})
    : h(WorkDetail,{work:item,data,initialView});
  return body(renderToStaticMarkup(h(Access,{canEdit},page)));
}
const plain = s=>s.replace(/\s+/g,' ').trim();
const urlOf = link=>new URL(link.getAttribute('href'),'https://site.invalid');
const links = root=>[...root.querySelectorAll('a[href]')];
const hasSource = (root,href)=>links(root).some(link=>link.getAttribute('href')===href);
const editor = '.editor-open,.editor,.credit-score-action,[data-native-score-trigger],textarea,input[type="number"]';
function rejectCopy(root,pattern) {
  // Include accessible names and closed disclosures. Avoid full HTML or data
  // dumps in test reports, especially on pages containing the whole roster.
  const labels = ['alt','title','aria-label','aria-description','placeholder'];
  const check = (field,text)=>{
    const match = plain(text).match(pattern);
    if (match) assert.fail(field+' contains '+match[0]);
  };
  check('text',root.textContent);
  for (const el of root.querySelectorAll(labels.map(attr=>'['+attr+']').join(',')))
    for (const attr of labels) if (el.hasAttribute(attr)) check(attr,el.getAttribute(attr));
}

// Fail once per behavior with all affected counts and one route per distinct error.
async function checkAll(rows,check) {
  assert.ok(rows.length);
  const failures = new Map();
  for (const [key,...args] of rows) {
    try { await check(...args); }
    catch (error) {
      const reason = error.message.split('\n')[0].slice(0,140);
      const entry = failures.get(reason) ?? {key,n:0};
      entry.n++;
      failures.set(reason,entry);
    }
  }
  if (failures.size) assert.fail([...failures].map(([msg,{key,n}])=>n+' × '+msg+' — '+key).join('\n'));
}

const loona = catalogs.get('loona').data;
const roster = require('./fixtures/loona-public-identities.json');
const routeFor = member=>({section:'members',member:member.id});
const jumpLabels = /选择作品后评分|查看关联作品/;
for (const canEdit of [false,true]) {
  test('LOONA linked works and exact member cards stay reachable for '+(canEdit?'the owner':'visitors'),async()=>{
    const action = canEdit?'选择作品后评分':'查看关联作品';
    const cards = new Map();
    assert.equal(roster.length,12);
    await checkAll(roster.map(m=>[m.stageName,m]),async m=>{
      const page = await artist('loona',routeFor(m),canEdit);
      assert.equal(page.querySelector('[data-member-layout]')?.getAttribute('data-member-id'),m.id);
      const rows = links(page.querySelector('#loona-member-works')).filter(a=>{
        const p = urlOf(a).searchParams;
        return p.has('work') && !p.has('video') && a.hasAttribute('data-member-work-trigger');
      });
      const expected = new Set(loona.ratings.filter(r=>r.memberIds.includes(m.id)).flatMap(r=>r.workIds));
      assert.ok(expected.size);
      assert.deepEqual(new Set(rows.map(a=>urlOf(a).searchParams.get('work'))),expected);
      for (const a of rows) {
        const target = urlOf(a), id = target.searchParams.get('work');
        assert.equal(target.searchParams.get('returnTo'),'/artists/loona?section=members&member='+m.id);
        if (!cards.has(id)) cards.set(id,detail(loona,loona.works.find(w=>w.id===id),canEdit));
        const card = cards.get(id).querySelector('[data-photo-member="'+m.id+'"]');
        assert.ok(card,'wrong member on '+id);
        assert.equal(Boolean(card.querySelector('.mv-photo-stack .editor-open')),canEdit,id);
      }
      const actions = [...page.querySelectorAll('button:not([disabled]),a[href]')].filter(el=>jumpLabels.test(el.textContent));
      assert.deepEqual(actions.map(el=>plain(el.textContent)),[action],'expected one '+action);
      if (!canEdit) rejectCopy(page,/选择作品后评分/);
    });
  });
}
test('LOONA does not offer an empty member-work jump to either role',async()=>{
  const empty = {...loona,ratings:[],works:[]};
  await checkAll([['visitor',false],['owner',true]],async canEdit=>{
    const page = await artist('loona',routeFor(roster[0]),canEdit,empty);
    assert.equal(page.querySelector('[data-member-layout]')?.getAttribute('data-member-id'),roster[0].id);
    assert.match(page.textContent,/尚无|暂无|还没有/);
    rejectCopy(page,jumpLabels);
    assert.ok(!page.querySelector('[href="#loona-member-works"]'));
  });
});

test('a visitor with just one zero score can read both dimensions without being asked to rate',async()=>{
  assert.equal(catalogs.size,51);
  const rows = [];
  for (const [id,{member,data}] of members) {
    if (!data.ratings.some(r=>r.memberIds.includes(id)&&r.workIds.some(w=>data.works.some(x=>x.id===w&&!x.placeholder)))) continue;
    for (const key of ['score','stylingScore']) rows.push([id+'/'+key,member,data,key]);
  }
  await checkAll(rows,(member,data,key)=>{
    const simulated = {...data,ratings:data.ratings.map(r=>({...r,[key]:0}))};
    const page = detail(simulated,member);
    const summary = page.querySelector('[data-member-module="scores"]');
    assert.ok(!page.querySelector(editor));
    const values = [...summary.querySelectorAll('.member-work-metric strong')].map(el=>el.textContent);
    assert.deepEqual(values,key==='score'?['0.0','待评']:['待评','0.0']);
    assert.equal(summary.querySelector('.member-work-summary__value').getAttribute('data-unrated'),'true');
    rejectCopy(page,/再评另一项|请补[齐充].{0,8}评分|选择作品后评分/);
  });
});
test('a member can still be scored by the owner and two zeroes make a valid composite',()=>{
  const m = loona.members.find(row=>row.id===roster[0].id);
  const partial = {...loona,ratings:loona.ratings.map(r=>({...r,score:0}))};
  const page = detail(partial,m,true);
  const id = page.querySelector('button[data-member-work-trigger]').getAttribute('data-member-work-trigger');
  const work = detail(partial,partial.works.find(w=>w.id===id),true);
  assert.ok(work.querySelector('[data-photo-member="'+m.id+'"] .mv-photo-stack .editor-open'));
  const complete = detail({...partial,ratings:partial.ratings.map(r=>({...r,stylingScore:0}))},m);
  assert.equal(complete.querySelector('.member-work-summary__value').textContent,'0.0');
  rejectCopy(complete,/再评另一项/);
});

const portraitAudit = /原艺名大小写|不改当前成员关系|仅证明此资料页|不能据六人列示|不构成核验日|仅绑定已有|单列为来源字段|不替未具名|不据此更新体格|CDN\s*路径|资料集合不等于同次拍摄|官网路径标识|具名来源与原图核对|发布日期未另核|核于\s*\d{4}|[0-9]{4}-\d\d-\d\d\s*核验/;
test('direct member portraits keep internal identity and file checks out of captions and accessible labels',async()=>{
  await checkAll([...members],({member,data})=>{
    const page = detail(data,member);
    assert.equal(page.querySelector('[data-member-layout]')?.getAttribute('data-member-id'),member.id);
    rejectCopy(page,portraitAudit);
  });
});

test('direct portraits retain the person, original image, source, relevant period and real biographical dates',async()=>{
  const artwork = require('../data/music-member-artwork.json');
  const examples = [
    ['recvxyICzHkFju',/Universal/i,/2021/],
    ['recvxyICzHDN27',/Weverse/i],
    ['recvxyICzHzhWr',/Singles/i,/2024/],
    ['recvxyICzHHBnl',/Kstyle/i,/2025/],
    ['recvxAPQCFyiww',/Candy Shop/i,/2024/],
    ['recvxAPQCFRRHa',/Edaily/i,/2024/],
    ['rec28ldbniBbbO',/日本官网/],
  ];
  await checkAll(examples.map(row=>[row[0],...row]),(id,source,period)=>{
    const {member,data} = members.get(id);
    const page = detail(data,member);
    const portrait = page.querySelector('.music-portrait-original');
    const image = portrait.querySelector('img');
    const groups = member.groupIds.length?member.groupIds:member.formerGroupIds;
    const original = artwork.find(row=>groups.includes(row.groupId) && (!row.memberId||row.memberId===id) && row.stageName===member.stageName);
    assert.equal(image.getAttribute('src'),original.image);
    assert.ok(image.getAttribute('alt').includes(member.stageName));
    assert.ok(portrait.querySelector('button:not([disabled]),a[href]'));
    assert.match(portrait.textContent,source);
    if (period) assert.match(portrait.textContent,period);
    if (id==='recvxyICzHHBnl') {
      assert.match(page.textContent,/2004\s*年\s*12\s*月\s*27\s*日/);
      assert.match(page.textContent,/2026\s*年\s*3\s*月\s*6\s*日/);
    }
  });
});

const releaseAudit = /发行日(?:期)?与\s*(?:视频|MV)\s*(?:公开|上线)日(?:期)?分别(?:展示|保留)|发行资料与对应\s*MV\s*分别保存|视频公开日独立保留|既有影像记录的公开日|二者不混用/;
const releases = [];
for (const slug of ['rocketpunch','cherrybullet','weeekly','kiiikiii','saymyname','vvup']) {
  const source = ['kiiikiii','saymyname'].includes(slug) ? 'artist' : 'public';
  const group = slug==='vvup' ? {releases:require('../data/vvup-releases.json').entries}
    : require('../data/'+slug+'-'+source+'.json');
  for (const release of group.releases) releases.push([slug+'/'+release.id,slug,release,group.releaseVideoIds]);
}
test('release pages retain actual dates, tracks, sources and playable versions without storage rules',async()=>{
  await checkAll(releases,async(slug,r,videoIds)=>{
    const page = await artist(slug,{section:'records',release:r.id});
    assert.equal(plain(page.querySelector('h1').textContent),plain(r.title));
    assert.ok(hasSource(page,r.sourceUrl),'release source');
    if (r.date) assert.ok(page.textContent.replaceAll('.','-').includes(r.date),'missing release date');
    for (const track of r.tracks??[]) assert.ok(page.textContent.includes(track),'missing track');
    const videos = videoIds?.[r.id]??r.videoIds;
    if (videos) {
      const works = catalogs.get(slug).data.works;
      const ids = links(page).map(a=>urlOf(a).searchParams.get('work'));
      for (const video of videos) {
        const work = works.find(w=>w.url.includes(video));
        assert.ok(work&&ids.includes(work.id),'lost exact release video '+video);
      }
    } else if (videoIds) {
      assert.match(page.textContent,/未收录|暂无|还没有/);
    }
    if (r.id==='doo-doom-chit') assert.match(page.textContent,/3\s*月\s*12\s*日|03[-.]12/);
    if (r.id==='4-life') assert.match(page.textContent,/日期不详|日期未确定|发行日待核|发行日未确认/);
    rejectCopy(page,releaseAudit);
  });
});

test('GENBLUE keeps all linked videos and shows one empty state only on releases without media',async()=>{
  const archive = require('../data/genblue-bluecut.json');
  await checkAll(archive.releases.map(r=>[r.key,r]),async r=>{
    const page = await artist('genblue',{section:'works',release:r.key});
    const related = archive.media.filter(m=>m.releaseKey===r.key);
    assert.ok(hasSource(page,r.sourceUrl));
    assert.equal(page.querySelector('h1').textContent,r.title);
    assert.ok(page.querySelector('img[src="'+r.cover+'"]'));
    if (r.date) assert.ok(page.textContent.includes(r.date));
    if (r.historical) assert.match(page.textContent,/九人|9\s*人/);
    for (const m of related) assert.ok(links(page).some(a=>{
      const q = urlOf(a).searchParams;
      return q.get('media')===m.key || (q.get('work')===m.workId && (q.get('video')==='stage')===(m.kind==='stage'));
    }),'lost '+m.key);
    assert.equal(page.textContent.split('暂无相关 MV 或舞台。').length-1,related.length?0:1);
    rejectCopy(page,/暂无可评分的作品|发行档案不是独立评分记录|请进入对应\s*MV\s*或舞台|200\s*[×x]\s*200|仅作小尺寸预览/);
  });
});

const directoryAudit = /各项记录按统计口径分别展示|成员档案按手帐已有关系展示|历史档案及原有作品关系独立保留|成员与历史档案分开展示|照片注明来源与时期|历史时期与现行活动分开保留|照片按实际时期标注|按各自作品身份浏览/;
test('rosters, record directories and work filters retain the content without implementation instructions',async()=>{
  const rows = [];
  for (const slug of ['xg','aespa','saymyname','fromis9','everglow','rocketpunch','cherrybullet','weeekly'])
    rows.push([slug+'/records',slug,{section:'records'}]);
  for (const slug of ['triples','vvup','fromis9','everglow','cherrybullet'])
    rows.push([slug+'/members',slug,{section:'members'}]);
  for (const format of ['', 'mv', 'stage'])
    rows.push(['wooah/'+(format||'works'),'wooah',format?{section:'works',format}:{section:'works'}]);
  await checkAll(rows,async(slug,query)=>{
    const page = await artist(slug,query);
    assert.ok(page.querySelector('h1,h2'),'empty destination');
    if (query.section==='members') {
      assert.ok(page.querySelector('img[src]'),'missing member photos');
      if (slug==='everglow'||slug==='fromis9') {
        const counts = slug==='everglow'?[4,6]:[5,9];
        assert.equal(page.querySelectorAll('[data-member-id]').length,counts[0]);
        const history = await artist(slug,{...query,roster:'history'});
        assert.equal(history.querySelectorAll('[data-member-id]').length,counts[1]);
        rejectCopy(history,directoryAudit);
      }
    }
    if (slug==='wooah') assert.ok(links(page).some(link=>{
      const params = urlOf(link).searchParams;
      return query.format==='stage' ? params.get('media')?.startsWith('wooah:stage:') : params.has('work');
    }));
    if (slug==='aespa') assert.match(page.textContent,/Circle/);
    if (slug==='xg') assert.match(page.textContent,/Billboard|Circle|Oricon/i);
    rejectCopy(page,directoryAudit);
    rejectCopy(page,releaseAudit);
  });
});
test('TRACER keeps its distinct performance and band versions, dates, sources and targets',async()=>{
  const {works} = require('../data/tracer-native-design.json');
  await checkAll(works.map(w=>[w.key,w]),async w=>{
    const format = w.type.toLowerCase();
    const page = await artist('tracer',{section:'works',format,media:w.key});
    assert.equal(page.querySelector('h1').textContent,w.title);
    assert.ok(page.textContent.includes(w.date));
    assert.match(page.textContent,format==='mv'?/Part\.\s*1/i:/Band LIVE/i);
    assert.ok(hasSource(page,w.url));
    const target = links(page).map(urlOf).find(u=>u.searchParams.get('work')===w.id);
    assert.ok(target,'missing player');
    assert.equal(target.searchParams.get('video'),format==='stage'?'stage':null);
    rejectCopy(page,/不作为另一首歌曲|分开的舞台评分|现场编曲不等于另一语种发行/);
  });
});

// Different display titles or absent primary stages can be intentional. Check
// the actual source and record, not just title equality or the first video.
test('LOONA album artwork names the release and reaches its credited track on all five surfaces',async()=>{
  for (const query of [{},{section:'works'},{section:'records'},{section:'works',format:'mv'},{section:'works',format:'stage'}]) {
    const page = await artist('loona',query);
    const album = links(page).find(a=>a.querySelector('h3')?.textContent==='[X X]');
    assert.ok(album);
    assert.match(album.textContent,/Butterfly/);
    assert.match(album.querySelector('img').getAttribute('alt'),/\[X X\].*封面/);
    assert.equal(urlOf(album).searchParams.get('work'),'recvxyOz5X7G95');
    assert.equal(urlOf(album).searchParams.has('video'),false);
  }
});
test('Billlie retains the Korean title for the selected live version of remembrance candy',async()=>{
  const work = catalogs.get('billlie').data.works.find(w=>w.id==='recvxyH5pzS9p4');
  assert.equal(work.song,'remembrance candy');
  assert.equal(work.stage.videoId,'ZRtumeuZtSU');
  for (const query of [{section:'works'},{section:'works',format:'stage'}]) {
    const page = await artist('billlie',query);
    const link = links(page).find(a=>a.textContent.includes(work.stage.title));
    assert.equal(urlOf(link).searchParams.get('work'),work.id);
    assert.equal(urlOf(link).searchParams.get('video'),'stage');
  }
});
test('aespa keeps the view-only K-909 performance reachable without assigning it a main-stage score',async()=>{
  const {data} = catalogs.get('aespa');
  const work = data.works.find(w=>w.id==='recvxyHuKMDFye');
  const alternative = work.stageSupplement.alternatives.find(a=>a.sourceId==='0TeYnotdeoE');
  assert.equal(alternative.scorePolicy,'view_only');
  const page = await artist('aespa',{section:'works',format:'stage'});
  const link = links(page).find(a=>a.querySelector('img[src*="0TeYnotdeoE"]'));
  assert.equal(urlOf(link).searchParams.get('work'),work.id);
  assert.equal(urlOf(link).searchParams.get('video'),'stage');
  const stage = detail(data,work,false,'stage');
  const other = stage.querySelector('#other-performances');
  assert.ok(other.textContent.includes(alternative.title));
  assert.match(other.textContent,/仅供观看/);
  assert.ok(!stage.querySelector(editor));
});
