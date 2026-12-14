'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const {compileFunction} = require('node:vm');
const {build} = require('esbuild');
const {createElement:h} = require('react');
const {parseHTML} = require('linkedom');
const {markup} = require('./helpers/timeline-production-renderers.cjs');
const artist = require('../data/everglow-public.json');
const inventory = require('../data/stages/inventory.json').works;
const stages = require('../data/stage-videos.json');

const workId = 'recvxyH5pzrXIE';
const codeId = 'recvxyH5pznMiW';
const track = 'https://www.youtube.com/watch?v=ZO-runC5VTM';
const mv = 'https://www.youtube.com/watch?v=HvGql8HwOIM';
const stage = 'https://www.youtube.com/watch?v=8i4h7xyp9tA';
const base = '/artists/everglow';
const noop = () => {};
let api;

test.before(async () => {
  // Exercise the real list card without adding a test export to the Next page.
  const result = await build({
    stdin:{resolveDir:path.resolve(__dirname,'..'), loader:'tsx', contents:[
      'export {WorkCard} from "./app/page";',
      'export {default as Artist} from "./app/artists/everglow/page";',
      'export {ArtistTimelineHostProvider as Host} from "./components/artist-timeline-host";',
      'export {PublicAccessProvider as Access} from "./components/public-access";',
      'export {GroupDetail} from "./components/group-detail";',
      'export {MemberDetail} from "./components/catalog/member-detail";',
      'export {WorkDetail} from "./components/catalog/work-detail";',
      'export {defaultFilters} from "./lib/idol/journey";',
      'export {projectBrowserCatalog} from "./lib/idol/browser-catalog";',
      'export {projectPublicCatalog} from "./lib/idol/public-catalog";',
    ].join('\n')},
    bundle:true, write:false, platform:'node', format:'cjs', jsx:'automatic', loader:{'.css':'empty'},
    external:['react','react/*','react-dom','react-dom/*','cloudflare:workers','server-only'],
    plugins:[{name:'public-cards', setup(b) {
      b.onLoad({filter:/[\\/]app[\\/]page\.tsx$/}, ({path}) => ({
        contents:readFileSync(path,'utf8')+'\nexport {WorkCard};', loader:'tsx',
      }));
      b.onLoad({filter:/[\\/]snapshot\.json$/}, () => { throw Error('Use public inventory only'); });
    }}],
  });
  const mod = {exports:{}};
  compileFunction(result.outputFiles[0].text,['module','exports','require'])(mod,mod.exports,
    name => name==='cloudflare:workers' ? {env:{}} : name==='server-only' ? {} : require(name));
  api = mod.exports;
});

// Keep the catalog's original title, type and video, with synthetic ratings only.
function catalog(patch = {}) {
  const groupId = artist.group.id;
  const members = artist.members.map(m => ({
    id:m.id, name:m.cnName, cnName:m.cnName, stageName:m.stageName, country:m.country, birthDate:m.birthDate,
    groupIds:m.historical?[]:[groupId], formerGroupIds:m.historical?[groupId]:[], status:m.historical?'已离团':'现役',
    photo:null, favorite:null, note:'', profile:'', role:'', officialUrl:'', social:[],
  }));
  const ratings = members.map((m,i) => ({
    id:'recSynthetic'+i, name:m.cnName, memberIds:[m.id], workIds:[workId],
    score:null, stylingScore:null, memory:'', note:'', photo:null, verification:'', source:'', recognition:'',
  }));
  const works = [workId,codeId].map(id => {
    const row = inventory.find(r => r.recordId===id);
    return {id, name:row.name, song:row.song, groupIds:row.groupIds, version:row.version, ...row.mv,
      watched:'', note:'', score:null, stageScore:null, verification:'', stage:stages[id]??null,
      ratingIds:ratings.filter(r => r.workIds.includes(id)).map(r => r.id), ...(id===workId?patch:{})};
  });
  const group = {...artist.group, memberIds:members.map(m => m.id), workIds:works.map(w => w.id),
    generation:'', country:'', note:'', social:[], average:null, ratedCount:0};
  return api.projectPublicCatalog(api.projectBrowserCatalog({
    mode:'live', scope:{type:'artist',groupId}, groups:[group], members, works, ratings,
    counts:{groups:1,members:members.length,works:works.length,ratings:ratings.length,ratedWorks:0,scoreSum:0},
  }));
}

async function render(node, data, serverRoute=base, canEdit=false) {
  const value = {catalog:data, loading:!data, serverRoute, input:null};
  const html = await markup(h(api.Access,{canEdit},h(api.Host,{value},node)));
  const {document} = parseHTML('<html><body>'+html+'</body></html>');
  for (const hidden of document.querySelectorAll('dialog:not([open]),[hidden]')) hidden.remove();
  return document;
}

async function artistCard(query, data, kind='mv') {
  const route = base+'?'+new URLSearchParams(query);
  const doc = await render(h(api.Artist,{searchParams:Promise.resolve(query)}),data,route);
  const card = doc.querySelector('[data-media-id="'+workId+'-'+kind+'"]');
  assert.ok(card,route);
  return {card,route};
}

function checkLinks({card,route}, kind='mv') {
  const links = [...card.querySelectorAll('a[href]')];
  assert.ok(links.some(a => a.querySelector('img')),route);
  assert.ok(links.some(a => !a.querySelector('img') && a.textContent.trim()),route);
  for (const link of links) {
    const url = new URL(link.getAttribute('href'),'https://idol.test');
    assert.equal(url.origin+url.pathname,'https://idol.test/',route);
    assert.ok(!link.target || link.target==='_self',route);
    assert.equal(url.searchParams.get('view'),'works',route);
    assert.deepEqual(url.searchParams.getAll('work'),[workId],route);
    assert.equal(url.searchParams.get('video')??'mv',kind,route);
    assert.deepEqual(url.searchParams.getAll('returnTo'),[route],route);
  }
}

function checkAudio(card) {
  assert.match(card.textContent,/音源/);
  assert.doesNotMatch(card.textContent,/官方\s*MV\s*·\s*韩文原版|MUSIC VIDEO|Bon Bon Chocolat\)?\s*MV/i);
  for (const img of card.querySelectorAll('img[alt]')) assert.doesNotMatch(img.alt,/MV/i);
}

test('catalog and group cards identify the track, keep 0 distinct from unrated and leave CODE as an MV',async () => {
  for (const score of [null,0]) {
    const data = catalog({score});
    const renderWork = work => h(api.WorkCard,{key:work.id,work,data,onOpen:noop});
    const doc = await render(h(api.GroupDetail,{group:data.groups[0],data,filters:api.defaultFilters(),
      onFilters:noop,onBack:noop,onMember:noop,onWork:noop,renderPhoto:()=>null,renderWork}),data);
    const card = doc.querySelector('[data-browse-anchor="work-'+workId+'"]');
    checkAudio(card);
    assert.equal(card.querySelector('img')?.getAttribute('alt'),'Bon Bon Chocolat 专辑音源封面');
    const labels = [...card.querySelectorAll('[aria-label]')].map(n => n.getAttribute('aria-label')).join(' ');
    assert.match(labels,score===null ? /作品.*未评/ : /作品.*0(?:\.0)?\s*分/);
    const control = doc.querySelector('[data-browse-anchor="work-'+codeId+'"]');
    assert.match(control.textContent,/官方\s*MV/i);
    assert.doesNotMatch(control.textContent,/音源/);
  }
});

test('the six current and former members keep the same track from their work list and artist profile',async () => {
  const data = catalog();
  assert.equal(data.members.length,6);
  for (const member of data.members) {
    const doc = await render(h(api.MemberDetail,{member,data,onWork:noop,onBack:noop,onSaved:noop,onGroup:noop}),data);
    checkAudio(doc.querySelector('[data-member-work-trigger="'+workId+'"]'));
    const profile = await artistCard({section:'members',member:member.id,
      ...(member.formerGroupIds.length ? {roster:'history'} : {})},data);
    checkLinks(profile);
    checkAudio(profile.card);
  }
});

for (const loading of [true,false]) {
  test('artist image and text open the original track with the complete return route '+(loading?'during loading':'after loading'),async () => {
    const data = loading ? null : catalog();
    for (const query of [{section:'works',format:'mv'},{section:'works',q:'Bon Bon Chocolat'},
      {section:'records',release:'everglow-bugs-20238330'}]) {
      const result = await artistCard(query,data);
      checkLinks(result);
      checkAudio(result.card);
    }
  });
}

function detail(data,initialView='mv',canEdit=false) {
  return render(h(api.WorkDetail,{work:data.works[0],data,initialView,onBack:noop,onMember:noop,
    onSaved:noop,onVersion:noop,onGroup:noop,onViewChange:noop}),data,base,canEdit);
}

test('the original work owns the score, with a separate read-only official MV for visitors and owners',async () => {
  for (const canEdit of [false,true]) {
    const data = catalog({score:0});
    const doc = await detail(data,'mv',canEdit);
    const work = doc.querySelector('[data-work-id="'+workId+'"]');
    assert.ok(work.querySelector('a[href="'+track+'"]'));
    assert.match(work.textContent,/音源/);
    assert.match(work.textContent,/STONE MUSIC/i);
    assert.match(work.textContent,/仅供观看|只读/);
    assert.ok([...work.querySelectorAll('button[aria-haspopup="dialog"]')].some(b => /官方\s*MV/i.test(b.textContent)));
    assert.equal(work.querySelectorAll('[data-native-score-record]').length,6);
    const records = work.querySelector('aside');
    assert.match(records.textContent,/作品\s*(?:评)?分(?:数)?\s*0(?:\.0)?/);
    assert.doesNotMatch(records.getAttribute('aria-label')+' '+work.textContent,/MV\s*(?:与本曲成员|整体)?(?:评)?分/i);
    assert.equal(data.works[0].url,track);
  }
});

test('stage cards and the stage tab retain the M COUNTDOWN performance and its own score',async () => {
  const data = catalog({score:0,stageScore:8.5});
  const result = await artistCard({section:'works',format:'stage'},data,'stage');
  checkLinks(result,'stage');
  assert.match(result.card.textContent,/M COUNTDOWN/);
  const doc = await detail(data,'stage');
  assert.ok(doc.querySelector('a[href="'+stage+'"]'));
  assert.match(doc.querySelector('aside').textContent,/整体舞台分\s*8\.5/);
  assert.doesNotMatch(doc.querySelector('[role="tabpanel"]').textContent,/专辑音源|观看官方\s*MV/);
});

test('a loaded catalog with a different video, conflicting URL or other group cannot inherit the track shortcut',async () => {
  for (const patch of [{url:mv},{url:track+'&v=HvGql8HwOIM'},{groupIds:['another-group']}]) {
    const data = catalog(patch);
    const {card} = await artistCard({section:'works',format:'mv'},data);
    for (const a of card.querySelectorAll('a[href]')) {
      assert.ok(!new URL(a.getAttribute('href'),'https://idol.test').searchParams.has('work'));
    }
    const list = await render(h(api.WorkCard,{work:data.works[0],data,onOpen:noop}),data);
    assert.doesNotMatch(list.body.textContent,/音源/);
    const doc = await detail(data);
    assert.doesNotMatch(doc.body.textContent,/专辑音源|观看官方\s*MV/);
  }
});
