// Run the published i-dle route with and without the browser catalogue.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {parse} = require('next/dist/compiled/node-html-parser');
const {registry,artistCatalog,renderArtist,loadArtistTimeline} = require('./fixtures/current-artist-pages.cjs');
const {safeArtistReturn} = require('./helpers/public-artist-loader.cjs')('lib/idol/artist-navigation.ts');
const group = registry.find(row=>row.slug==='idle');
const catalog = artistCatalog(group);
const pending = {loading:true, timelineLoading:true, input:null};

async function route(query={},ready=true) {
  const options = ready ? {input:(await loadArtistTimeline('idle')).input} : pending;
  return parse(await renderArtist(group,query,ready?catalog:null,options));
}
function chapters(page) {
  const nav = page.querySelector('nav[aria-label="i-dle 导航"]');
  return nav.querySelectorAll('a[href]').map(link=>[link.text,link.getAttribute('href')]);
}

test('i-dle chapters use supported route destinations without async-only fragment targets',async()=>{
  const links = chapters(await route());
  for(const [,link] of links) assert.equal(safeArtistReturn(link),link);
  assert.deepEqual(links.map(([,link])=>link),['overview','members','works','updates'].map(section=>group.path+'?section='+section));
});
test('i-dle chapter route survives loading, refresh and section entry with correct content',async()=>{
  const before = structuredClone(catalog);
  for(const [section,marker] of [['members','.idv-directory'],['works','.idv-library'],['updates','.idv-timeline']]){
    const cold = await route({section},false), ready = await route({section});
    assert.ok(cold.querySelector(marker),section);
    assert.ok(ready.querySelector(marker),section);
    assert.deepEqual(chapters(cold),chapters(ready));
    const current='nav a[aria-current="page"]';
    for(const page of [cold,ready,await route({section})]){
      assert.equal(page.querySelectorAll(current).length,1);
      assert.equal(page.querySelector(current).getAttribute('href'),group.path+'?section='+section);
    }
    if(section==='updates'){
      assert.match(cold.querySelector(marker).text,/正在读取时间轴/);
      assert.ok(ready.querySelector('.artist-timeline .at-event'));
    }
  }
  assert.deepEqual(catalog,before);
});
test('chapter labels describe their destinations and existing overview sections remain',async()=>{
  const home = await route();
  assert.deepEqual(chapters(home).map(([label])=>label),['首页','成员','作品','时间轴']);
  const main = home.querySelector('main');
  for(const marker of ['.idv-people-grid','.idv-film-grid','.idv-release-grid','.artist-timeline'])assert.ok(main.querySelector(marker),marker);
  assert.ok(main.outerHTML.indexOf('idv-film-grid') < main.outerHTML.indexOf('idv-release-grid'));
});
test('all 37 designs and the native UDTT composition reject unsupported literal routes',()=>{
  const files = fs.readdirSync('components/candidate').filter(f=>f.endsWith('-design.tsx'));
  const expected = Object.values(require('../data/candidate-index-visuals.json')).map(row=>row.slug+'-design.tsx');
  assert.equal(expected.length,37);
  assert.deepEqual(files.sort(),[...expected,'udtt-native-design.tsx'].sort());
  for(const file of files){
    const source = fs.readFileSync('components/candidate/'+file,'utf8');
    for(const match of source.matchAll(/href="(\/artists\/[^" ]+)"/g))assert.equal(safeArtistReturn(match[1]),match[1],file+': '+match[1]);
  }
});
