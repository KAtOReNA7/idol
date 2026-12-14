'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {parse} = require('next/dist/compiled/node-html-parser');
const {parseHTML} = require('linkedom');
const {registry, artistCatalog, renderArtist} = require('./fixtures/current-artist-pages.cjs');
const {mountAstra} = require('./helpers/timeline-production-renderers.cjs');
const load = require('./helpers/public-artist-loader.cjs');
const {sevenDesigns} = load('components/seven-redesign/catalog.ts');
const {editorialViewing} = load('lib/idol/editorial-viewing.ts');
const {billlieExternalVideo:clip} = load('lib/idol/billlie-public-context.ts');
const {presentEditorialMvAction} = load('lib/idol/editorial-mv-links.mjs');

const base = 'https://idol.test';
const bySlug = slug => registry.find(g=>g.slug===slug);
const view = async (group,query,records=artistCatalog(group),state={}) =>
  parse(await renderArtist(group,query,records,{canEdit:false,...state}));
const queryFor = (slug,f) => ({section:'works',...(slug==='ive'?{}:{format:f.kind}),media:f.id});
function checkTarget(a,group,query,id,slot) {
  const href = new URL(a.getAttribute('href'),base);
  assert.equal(href.origin,base);
  assert.equal(href.pathname,'/');
  assert.equal(a.hasAttribute('target'),false);
  assert.deepEqual(href.searchParams.getAll('work'),[id]);
  assert.deepEqual(href.searchParams.getAll('video'),slot==='stage'?['stage']:[]);
  assert.deepEqual(href.searchParams.getAll('returnTo'),[group.path+'?'+new URLSearchParams(query)]);
}
function checkReadOnly(main,id,title,credit) {
  const button=main.querySelector('button[data-film-primary="view-only"]');
  assert.equal(button?.getAttribute('data-film-video'),id);
  assert.equal(button.getAttribute('aria-haspopup'),'dialog');
  assert.equal(button.getAttribute('aria-label'),'在本站观看 · '+title);
  const dialog=main.querySelector('dialog.editorial-viewer');
  assert.equal(dialog.querySelector('h3').text,title);
  assert.ok(dialog.text.includes(credit+' · 仅供观看'));
  assert.equal(dialog.hasAttribute('open'),false);
  assert.equal(main.querySelector('iframe,textarea,input,form,[data-film-primary="onsite"]'),null);
  assert.equal(main.querySelector('a[href*="view=works&work="]'),null);
  const source=main.querySelector('a[href*="youtube.com/watch"]');
  assert.equal(source.getAttribute('href'),'https://www.youtube.com/watch?v='+id);
  assert.match(source.text,/出处/);
}

for (const [slug,count] of Object.entries({purplekiss:13,triples:18,rescene:10,ive:6})) {
  test(slug+' old media links preserve each unique video, slot, release and exact return',async()=>{
    const group=bySlug(slug);
    const catalog=artistCatalog(group);
    const {films,releases}=sevenDesigns[slug];
    assert.equal(films.length,count);
    for(const f of films) {
      const query=queryFor(slug,f);
      const root=(await view(group,query,catalog)).querySelector('.sr-film-detail');
      assert.ok(root,f.id);
      const img=root.querySelector('.sr-film-art img');
      assert.equal(img.getAttribute('src'),f.image);
      assert.equal(root.querySelectorAll('.sr-film-actions > button.sr-cta:not([data-film-primary])').length,
        Number(releases.some(r=>r.id===f.releaseId)),f.id);
      assert.equal(root.querySelectorAll('[data-film-primary]').length,1,f.id);
      if(f.id==='ive-stage-heya-music-bank') {
        checkReadOnly(root,'jeukvabu44Y','HEYA · Music Bank · 2024-05-03','KBS WORLD TV');
        continue;
      }
      const same=catalog.works.filter(w=>(f.kind==='stage'?w.stage?.url:w.url)===f.sourceUrl);
      assert.equal(same.length,1,f.id);
      const a=root.querySelector('a[data-film-primary="onsite"]');
      checkTarget(a,group,query,same[0].id,f.kind);
      assert.equal(root.querySelectorAll('a[target="_blank"]').length,1);
      assert.equal(root.querySelector('a[target="_blank"]').getAttribute('href'),f.sourceUrl);
      assert.match(root.querySelector('a[target="_blank"]').text,/出处/);
      if(f.title==='DOREMI') {
        assert.match(root.querySelector('small').text,f.sourceUrl.endsWith('os4driLeAiU')?/英文版/:/韩文原版/);
      }
      if(f.kind==='stage')assert.match(root.text,/M COUNTDOWN.*843/);
    }
  });
}

test('old links cannot borrow a missing, duplicated, clipped or unverified edition',async()=>{
  const group=bySlug('triples');
  const films=sevenDesigns.triples.films.filter(f=>f.title==='Girls Never Die');
  assert.equal(films.length,2);
  for(const f of films){
    const query=queryFor('triples',f);
    const data=artistCatalog(group);
    const work=data.works.find(w=>w.id==='rec28ldfRTrCjG');
    const unrelated=data.works.filter(w=>w.id!==work.id);
    const cases=[[],[work,work],[{...work,groupIds:[]}],[{...work,placeholder:{}}]];
    if(f.kind==='mv')cases.push([{...work,url:f.sourceUrl+'&t=60'}]);
    else cases.push([{...work,stage:{...work.stage,scoreBinding:null}}],
      [{...work,stage:{...work.stage,clip:{startSeconds:1,endSeconds:50}}}]);
    for(const versions of cases) {
      const doc=await view(group,query,{...data,works:[...unrelated,...versions]});
      const section=doc.querySelector('.sr-film-detail');
      assert.equal(section.querySelector('[data-film-primary]'),null);
      assert.match(section.text,/暂时无法打开这个版本/);
      assert.match(section.querySelector('a[target="_blank"]').text,/出处/);
    }
  }
});

test('a program and a credited collaboration can never take a score for a namesake song',async()=>{
  for(const [slug,key,u] of [
    ['ive','ive-stage-heya-music-bank','https://www.youtube.com/watch?v=jeukvabu44Y'],
    ['billlie','snap-moon-sua-siyoon',clip.url],
  ]){
    assert.equal(editorialViewing(slug,key,u).scorePolicy,'view_only');
    for(const other of [u+'&t=5',u+'#t=10',u.replace('www.',''),u.replace(/v=.*/,'v=F2Ib564MBFo')]){
      assert.equal(editorialViewing(slug,key,other),null);
    }
    assert.equal(editorialViewing('other',key,u),null);
    assert.equal(editorialViewing(slug,key+' ',u),null);
  }
  const billlie=bySlug('billlie'),data=artistCatalog(billlie);
  const people=data.members.filter(m=>m.groupIds.includes(billlie.groupId));
  assert.equal(people.length,7);
  const listed=[];
  for(const person of people){
    const section=(await view(billlie,{section:'members',member:person.id},data)).querySelector('[data-external-video]');
    if(!section)continue;
    listed.push(person.id);
    checkReadOnly(section,clip.videoId,clip.title,'Billlie');
  }
  assert.deepEqual(listed.sort(),[...clip.memberIds].sort());
  assert.equal(clip.recordId,null);
});

test('BADVILLAIN keeps five MV actions ahead of their photo credits and leaves the SBS program distinct',async()=>{
  const group=bySlug('badvillain'),data=artistCatalog(group);
  const films=require('../data/badvillain-figma-public.json').media;
  assert.equal(films.length,6);
  for (const f of films) {
    const query={section:'works',media:f.id};
    for (const [records,state] of [[null,{loading:true}],[null,{error:'目录暂不可用'}],[data,{}]]) {
      const actions=(await view(group,query,records,state)).querySelectorAll('#badvillain-main .actions a');
      if(f.kind==='stage'){
        assert.equal(actions[0].getAttribute('href'),f.watchUrl);
        assert.equal(actions.some(a=>a.getAttribute('href').includes('view=works')),false);
      } else {
        const w=data.works.find(item=>item.url===f.watchUrl);
        checkTarget(actions[0],group,query,w.id,'mv');
        assert.equal(actions.at(-1).getAttribute('href'),f.watchUrl);
        assert.match(actions.at(-1).text,/出处/);
      }
    }
  }
});

for (const slug of ['ifeye','izna']) {
  test(slug+' old MV actions preserve the photo source and the original control across permission changes',()=>{
    const {design}=load('lib/idol/'+slug+'-native.ts');
    const renderer=load('lib/idol/'+slug+'-runtime/'+slug+'.mjs');
    const runtime=load('lib/idol/izna-runtime/runtime.mjs');
    const videos=design.works.filter(v=>v.type==='MV');
    assert.equal(videos.length,slug==='izna'?9:4);
    const prefix=slug==='izna'?'#/works?kind=MV':'#/works?type=mv';
    for (const f of videos) {
      const html=mountAstra({...runtime,...renderer},slug,design,prefix+'&detail='+encodeURIComponent(f.key));
      const {document:root}=parseHTML('<html><body>'+html+'</body></html>');
      const actions=root.querySelector('.detail-actions'),button=actions.querySelector('[data-open-work]');
      const photo=[...root.querySelectorAll('a[href="'+f.url+'"]')].find(a=>a.textContent.includes('图片来源'));
      const release=actions.querySelector('a:not([target])');
      assert.ok(photo);
      assert.equal(actions.querySelector('a[target="_blank"]').getAttribute('href'),f.url);
      for (const rated of [false,true,true,false]) {
        presentEditorialMvAction(root,button,f.url,rated);
        assert.equal(actions.firstElementChild,button);
        assert.equal(actions.querySelector('a[target="_blank"]'),null);
        assert.ok(photo.isConnected && (!release||release.isConnected));
        assert.equal(button.textContent,rated?'站内观看与评分':'站内观看');
        assert.equal(button.getAttribute('data-open-work'),f.key);
        assert.equal(button.dataset.editorialMvOpen,'true');
      }
    }
  });
}
