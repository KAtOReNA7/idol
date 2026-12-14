'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const sharp = require('sharp');
const {parse} = require('next/dist/compiled/node-html-parser');
const {registry,renderArtist} = require('./fixtures/current-artist-pages.cjs');

// Check the first HTML response, before React and the image decoder run.
const brand='.sr-home > .sr-header > .sr-brand > img';
const slots = {
  geenius:['.ge-home-portrait img','.ge-home-mv img'],
  candyshop:['.cs-japan-opening img.cs-japan-photo'],
  hitgs:['.hg-hero-art img'],
  katseye:['.ke-hero > img'],
  adya:['.idol-adya-group img.idol-adya-photo'],
  spia:['.sp-marquee-photo img.sp-photo'],
  atheart:['.ah-hero-art img'],
  bewave:['[data-bw-native] .masthead .wordmark img','[data-bw-native] .footer-name img'],
  ive:[brand,'.ive-artist-opening .ive-artist-name > img'],
  qwer:[brand,'.sr-qwer-hero > .sr-hero-photo > img'],
  triples:[brand],
  illit:['.sr-illit-window > .sr-hero-photo > img'],
  madein:[brand],
  purplekiss:[brand,'.sr-purple-scene > .sr-hero-photo > img','.sr-purple-poster > img'],
  rescene:[brand],
};

async function imageRatio(src){
  if(src.endsWith('.svg')){
    // sharp rounds SVG dimensions to whole pixels. Use the original viewBox.
    const svg=parse(fs.readFileSync('public'+src,'utf8')).querySelector('svg');
    const [, ,width,height]=svg.getAttribute('viewBox').trim().split(/[ ,]+/).map(Number);
    return width/height;
  }
  const {width,height}=await sharp('public'+src).metadata();
  return width/height;
}
for(const [slug,selectors] of Object.entries(slots)){
  test(slug+' reserves the original home artwork proportions while loading',async()=>{
    const group=registry.find(g=>g.slug===slug);
    const doc=parse(await renderArtist(group,{},null,{loading:true,canEdit:false}));
    for(const selector of selectors){
      const images=doc.querySelectorAll(selector);
      assert.ok(images.length,selector);
      for(const img of images){
        const src=img.getAttribute('src');
        assert.ok(src.startsWith('/artist/'+slug+'/'),src);
        const ratio=await imageRatio(src);
        const w=Number(img.getAttribute('width')),h=Number(img.getAttribute('height'));
        assert.ok(Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0,selector+' · '+src);
        assert.ok(Math.abs(w/h-ratio)<1e-8,selector+' · '+src);
      }
    }
  });
}

async function assertOriginalSize(img,src){
  assert.equal(img.getAttribute('src'),src);
  const {width,height}=await sharp('public'+src).metadata();
  assert.deepEqual([img.getAttribute('width'),img.getAttribute('height')],[String(width),String(height)],src);
}

test('KiiiKiii reserves all three home release covers when the catalog arrives',async()=>{
  const group=registry.find(g=>g.slug==='kiiikiii');
  const doc=parse(await renderArtist(group,{},undefined,{canEdit:false}));
  const covers=doc.querySelectorAll('.kk-release-grid a > img');
  const releases=require('../data/kiiikiii-artist.json').releases.slice(0,3);
  assert.equal(covers.length,3);
  for(const [index,img] of covers.entries()){
    assert.equal(img.getAttribute('loading'),'lazy');
    await assertOriginalSize(img,releases[index].image);
  }
});

test('VCHA reserves the Only One home visual even when the catalog is offline',async()=>{
  const group=registry.find(g=>g.slug==='vcha');
  const doc=parse(await renderArtist(group,{},null,{error:'资料库暂时无法读取。',canEdit:false}));
  const hero=doc.querySelector('.vc-hero-art > img');
  assert.ok(hero);
  assert.equal(hero.getAttribute('loading'),'eager');
  await assertOriginalSize(hero,'/design-review/sol15/vcha/assets/only-one-release-visual.jpg');
});

test('ODD YOUTH reserves the square release links on both timelines before the covers load',async()=>{
  const group=registry.find(g=>g.slug==='oddyouth');
  const {events,releases}=require('../data/oddyouth-native-design.json');
  for(const query of [{},{section:'updates'}]){
    const doc=parse(await renderArtist(group,query,undefined,{canEdit:false}));
    const links=doc.querySelectorAll('.oy-timeline a.oy-event-cover');
    assert.equal(links.length,5);
    for(const [index,link] of links.entries()){
      const release=releases.find(item=>item.key===events[index].releaseKey);
      const href=new URL(link.getAttribute('href'),'https://site.invalid');
      assert.equal(href.searchParams.get('release'),release.key);
      const image=link.querySelector('img.oy-cover');
      assert.ok(image,(query.section??'overview')+' · '+release.title);
      assert.equal(image.getAttribute('src'),release.cover);
      assert.equal(await imageRatio(release.cover),1);
    }
  }
});

test('ILLIT reserves the official footer mark on the home, works and records pages before SVG decode',async()=>{
  const group=registry.find(g=>g.slug==='illit');
  for(const query of [{},{section:'works'},{section:'records'}]){
    const doc=parse(await renderArtist(group,query,undefined,{canEdit:false}));
    const link=doc.querySelector('footer a.sr-footer-mark');
    assert.equal(link.getAttribute('href'),group.path);
    await assertOriginalSize(link.querySelector('img'),'/artist/illit/redesign-20261025/official-mark.svg');
  }
});
