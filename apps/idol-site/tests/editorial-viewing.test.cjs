'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./helpers/public-artist-loader.cjs');
const {editorialViewing} = load('lib/idol/editorial-viewing.ts');
const {artistMvWorkId} = load('lib/idol/artist-mv-link.ts');
const {reviewedMvUrl} = load('lib/idol/reviewed-mv-url.ts');
const imports = require('../data/reviewed-editorial-work-imports.json');
const groups = require('../data/artist-timeline-registry.json');
const stages = require('../data/stage-videos.json');
const supplements = require('../data/stages/supplements.json').works;
const expected = {adya:1, atheart:20, bewave:1, candyshop:1, idle:1, oddyouth:6, spia:2, witchx:5};
const youtube = 'https://www.youtube.com/watch?v=';

function cards(slug) {
  if (slug === 'idle') return require('../data/runtime/idle-design-public.json').media.map(m => ({
    key:m.id, url:m.sourceUrl, sourceId:new URL(m.sourceUrl).searchParams.get('v'),
    kind:m.kind, title:m.title, channel:m.platform, workId:m.kind === 'mv' ? m.id : '',
  }));
  if (slug === 'atheart') return require('../data/atheart-review-editorial.json').videos.map(v => ({
    key:v.key, url:v.sources.find(s => s.startsWith(youtube)), sourceId:v.videoId,
    kind:v.type, title:v.title, channel:'AtHeart', workId:v.workId, version:v.chapter,
  }));
  return require('../data/'+slug+'-native-design.json').works.map(v => ({
    key:v.key, url:v.url, sourceId:v.videoId, kind:v.type.toLowerCase(), title:v.title,
    channel:v.channel, workId:v.id === 'browse-christmas-eve' ? '' : v.id, version:v.label,
  }));
}

const eligible = [];
for (const [slug,count] of Object.entries(expected)) {
  const films = cards(slug);
  const unbound = films.filter(f => !f.workId && !imports.some(w => w.videoId === f.sourceId));
  eligible.push(...unbound.map(f => ({...f,slug})));
  test(slug+' uses only the exact unbound public cards ('+count+')', () => {
    assert.equal(unbound.length,count);
    for (const card of films) {
      const {key,sourceId,url,kind} = card;
      const result = editorialViewing(slug,key,url);
      if (!unbound.includes(card)) {
        assert.equal(result,null,key);
        continue;
      }
      assert.equal(url,youtube+sourceId);
      assert.ok(result,key);
      assert.ok(result.title.includes(card.title.replace(' (Remixes)','')),key);
      assert.ok(result.channel.trim(),key);
      if (card.channel) assert.equal(result.channel,card.channel,key);
      assert.deepEqual(result,{
        slug,key,title:result.title,channel:result.channel,sourceId,url,kind,scorePolicy:'view_only',
      });
    }
  });
}

test('all 37 uploads have distinct titles and none overlap a local scoring slot', () => {
  const originals = require('../data/stages/inventory.json').works.map(w => {
    const work = {id:w.recordId, groupIds:w.groupIds, song:w.song, url:w.mv.url ?? ''};
    return {...work,url:reviewedMvUrl(work)};
  });
  const reserved = new Set([
    ...originals.map(w => w.url),
    ...imports.map(w => youtube+w.videoId),
    ...Object.values(stages).flatMap(stage => [stage.url,youtube+stage.videoId]),
    ...Object.values(require('../data/verified-work-players.json')).map(p => youtube+p.original),
  ]);
  assert.equal(new Set(eligible.map(f => f.sourceId)).size,37);
  assert.equal(eligible.filter(f => f.kind === 'mv').length,21);
  assert.equal(eligible.filter(f => f.kind === 'stage').length,16);
  const titles = new Set();
  for (const {slug,key,url} of eligible) {
    assert.equal(reserved.has(url),false,key);
    for (const {groupId} of groups) assert.equal(artistMvWorkId(null,groupId,url),null,key);
    const artist = groups.find(g => g.slug === slug);
    assert.equal(artistMvWorkId({works:originals},artist.groupId,url),null,key);
    titles.add(editorialViewing(slug,key,url).title);
  }
  assert.equal(titles.size,37);
});

test('alternate cameras, remixes and performances keep the version of their own card', () => {
  for (const {slug,key,url,version} of eligible) {
    if (!version) continue;
    const {title} = editorialViewing(slug,key,url);
    const variants = version.split(' · ');
    for (const label of variants) {
      if (['Warner Music Korea','English performance video','Official Performance Video','240604'].includes(label)) continue;
      assert.ok(title.includes(label),key+' → '+label);
    }
    if (version.includes('Remix')) assert.match(title,/English ver\./);
    if (version === 'English performance video') assert.match(title,/English ver\..*Performance Video/);
    if (version === 'Official Performance Video') assert.match(title,/出道前表演版/);
    if (version.includes('240604')) assert.match(title,/2024-06-04/);
  }
});

test('existing scored imports and alternate edits stay separate', () => {
  for (const [slug,key,id] of [
    ['atheart','atheart:b6bSGu1YdRM','b6bSGu1YdRM'],
    ['witchx','blala-lyric','DYigxyW8Oiw'],
  ]) {
    assert.ok(imports.some(w => w.videoId === id && w.workId));
    assert.equal(editorialViewing(slug,key,youtube+id),null);
  }
  const concert = editorialViewing('idle','idle-stage-kbs-music-bank-20220318-tomboy',youtube+'hWaTFNFnttU');
  assert.match(concert.title,/Music Bank.*2022-03-18/);
  assert.notEqual(concert.sourceId,stages.recvxyOz5XuYef.videoId);
  const overlaps = Object.values(supplements).flatMap(w => w.alternatives)
    .filter(a => eligible.some(f => f.sourceId === a.sourceId));
  assert.equal(overlaps.length,1);
  const [clip] = overlaps;
  assert.equal(clip.sourceId,'r1H2CzwNETU');
  assert.equal(clip.scorePolicy,'view_only');
  assert.equal(clip.version.match,'unconfirmed');
  const live = editorialViewing('oddyouth','video-r1H2CzwNETU',clip.url);
  assert.equal(live.channel,clip.channel);
  assert.match(live.title,/Live Clip.*语种待核/);
  assert.doesNotMatch(live.title,/English/i);
});

test('mismatched groups, keys and noncanonical URLs never fall back to a video ID', () => {
  for (const {slug,key,url,sourceId} of eligible) {
    for (const bad of ['',null,undefined,'constructor','__proto__',slug.toUpperCase(),key+' ',sourceId]) {
      assert.equal(editorialViewing(bad,key,url),null);
      assert.equal(editorialViewing(slug,bad,url),null);
    }
    for (const other of eligible) {
      if (other.slug !== slug) assert.equal(editorialViewing(other.slug,key,url),null);
      if (other.key !== key) assert.equal(editorialViewing(slug,other.key,url),null);
      if (other.url !== url) assert.equal(editorialViewing(slug,key,other.url),null);
    }
    for (const bad of [
      null,undefined,'',url+' ',url+'#t=20',url+'&t=1',url+'&v='+sourceId,url+'&v=Jh4QFaPmdss',
      url.replace('https:','http:'),url.replace('youtube.com','youtube.com.example.org'),
      url.replace('watch?v=','embed/'),'https://youtu.be/'+sourceId,new URL(url),
    ]) assert.equal(editorialViewing(slug,key,bad),null);
  }
});

// Render the actual anonymous editorial pages without personal records. A
// source-only film stays watchable whether the journal read resolves or not.
test('all 37 existing editions keep one read-only action throughout a catalog request',async()=>{
  const {artistCatalog,renderArtist}=require('./fixtures/current-artist-pages.cjs');
  const {projectPublicCatalog}=load('lib/idol/public-catalog.ts');
  const {parse}=require('next/dist/compiled/node-html-parser');
  const targets=new Set();
  const catalogs=new Map();
  for(const film of eligible){
    const group=groups.find(g=>g.slug===film.slug);
    if(!catalogs.has(group.slug)){
      const ready=projectPublicCatalog(artistCatalog(group));
      for(const w of imports.filter(w=>w.groupId===group.groupId)){
        if(!ready.works.some(work=>work.id===w.workId)) ready.works.push({
          id:w.workId,song:w.song,groupIds:[w.groupId],url:youtube+w.videoId,stage:null,
        });
      }
      catalogs.set(group.slug,ready);
    }
    const query={section:'works',...(film.slug==='idle'?{}:{format:film.kind}),media:film.key};
    for(const [data,state] of [[null,{loading:true}],[null,{error:'未能连接'}],[null,{}],[catalogs.get(group.slug),{}]]){
      const doc=parse(await renderArtist(group,query,data,{...state,canEdit:false}));
      const main=doc.querySelector('main');
      const buttons=main.querySelectorAll('[data-film-primary="view-only"]');
      assert.equal(buttons.length,1,film.key);
      const [button]=buttons;
      assert.equal(button.tagName,'BUTTON');
      assert.equal(button.getAttribute('aria-haspopup'),'dialog');
      assert.equal(button.getAttribute('data-film-video'),film.sourceId);
      assert.ok(button.getAttribute('aria-label').includes('在本站观看'));
      assert.equal(button.hasAttribute('data-member-work-trigger'),false);
      assert.equal(button.hasAttribute('href'),false);
      assert.equal(main.querySelectorAll('iframe,[data-film-primary="onsite"],[data-film-primary="source"]').length,0);
      const sources=main.querySelectorAll('a').filter(a=>a.getAttribute('href')===film.url);
      assert.equal(sources.length,1,film.key);
      assert.equal(sources[0].getAttribute('target'),'_blank');
      assert.match(sources[0].text,/原片出处/);
      const modal=main.querySelector('dialog.editorial-viewer');
      assert.ok(modal&&!modal.hasAttribute('open'));
      const details=editorialViewing(film.slug,film.key,film.url);
      assert.equal(modal.querySelector('h3').text,details.title);
      assert.ok(modal.text.includes(details.channel));
      assert.match(modal.text,/仅供观看/);
      assert.equal(modal.querySelectorAll('a,input,textarea,form').length,0);
      targets.add(film.sourceId);
    }
  }
  assert.equal(targets.size,37);
});
