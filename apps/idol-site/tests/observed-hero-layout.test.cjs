const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const cases = [
 ['genblue', 'genblue-coordinates'],
 ['unis', 'unis-ticket-stub'], ['spia', 'spia-cover-index'],
 ['kep1er', 'kep1er-flight-record'],
];
for (const [slug, shell] of cases) {
 test(`${slug}: absent legacy facts leave no empty shell; supplied source is preserved`, () => {
  const code = ts.transpileModule(fs.readFileSync(`components/candidate/${slug}-design.tsx`, 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX}}).outputText;
  let composition;
  const exports = {};
  vm.runInNewContext('(function(require,exports){'+code+'\n})')((name) => {
   if (name === 'react/jsx-runtime') return require(name);
   if (name === '@/components/candidate-artist-experience') return {CandidateArtistExperience: props => {composition = props.composition; return null;}};
   throw new Error(`Unexpected dependency: ${name}`);
  }, exports);
  renderToStaticMarkup(React.createElement(exports.default, {content:{}}));
  const slots = Object.fromEntries(['title','intro','image','actions'].map(k=>[k,React.createElement('span',{'data-slot':k},k)]));
  const empty = renderToStaticMarkup(composition.hero({...slots,facts:null}));
  assert.ok(empty.includes('has-no-facts'));
  assert.ok(!empty.includes(`class="${shell}"`));
  for (const slot of Object.keys(slots)) assert.equal((empty.match(new RegExp(`data-slot="${slot}"`, 'g'))||[]).length, 1);
  const filled = renderToStaticMarkup(composition.hero({...slots,facts:React.createElement('a',{href:'https://example.com/source'},'source')}));
  assert.ok(filled.includes(`class="${shell}"`));
  assert.ok(filled.includes('https://example.com/source'));
  assert.ok(!filled.includes('has-no-facts'));
 });
}
// These three groups have independent layouts. Their public hero, identity
// and sources must work even when the private catalogue has not returned.
const artists = require('./fixtures/current-artist-pages.cjs');
const approvedHeroes = require('./fixtures/approved-artist-heroes.json');
const {parse} = require('next/dist/compiled/node-html-parser');
for(const [slug,account,oldShell] of [
 ['badvillain','https://www.instagram.com/badvillain_bpm','bv-dossier'],
 ['izone','https://www.instagram.com/official_izone/','izone-spine'],
 ['rocketpunch','https://www.instagram.com/official_rcpc_/','rocket-ticket-stub'],
]){
 test(slug+': public introduction, hero and official account are present with or without a catalogue',async()=>{
  const group=artists.registry.find(row=>row.slug===slug);
  const catalog=artists.artistCatalog(group);
  for(const data of [null,catalog]){
   const page=parse(await artists.renderArtist(group,{},data,{loading:!data}));
   const main=page.querySelector('main');
   assert.equal(main.querySelector('.'+oldShell),null);
   const facts=main.querySelectorAll('.group-information');
   assert.equal(facts.length,1);
   assert.ok(facts[0].text.includes(group.name));
   assert.ok(facts[0].querySelector('a[href="'+account+'"]'));
   const original=main.querySelectorAll('a[data-original-photo][href="'+approvedHeroes[slug]+'"]');
   assert.equal(original.length,1);
   assert.equal(original[0].getAttribute('aria-haspopup'),'dialog');
  }
 });
}
test('portrait stays complete and the BADVILLAIN heading fits its approved mobile widths',async()=>{
 const kep = fs.readFileSync('app/artists/kep1er/kep1er-artist.css','utf8');
 assert.match(kep,/\.kep1er-viewfinder \.ca-image>img\{width:100%;height:auto;max-height:440px;object-fit:contain\}/);
 const bv = fs.readFileSync('app/artists/badvillain/badvillain-artist.css','utf8');
 const group=artists.registry.find(row=>row.slug==='badvillain');
 const title=parse(await artists.renderArtist(group,{})).querySelector('.group-poster>h1.display');
 assert.equal(title.text,'BADVILLAIN');
 assert.match(bv,/font-family:'BV Oswald';src:url\('\/fonts\/Oswald-Variable\.ttf'\)/);
 const rules=new Map();
 require('postcss').parse(bv).walkRules(rule=>{
   if(rule.selector!=='.bv-design .group-poster>.display')return;
   const size=rule.nodes.find(n=>n.prop==='font-size');
   if(size)rules.set(rule.parent.params,size.value);
 });
 assert.equal(rules.get('(max-width:700px)'),'57px');
 assert.equal(rules.get('(max-width:340px)'),'45px');
 // 4.851 em is the sum of advance widths in the supplied Oswald at weight
 // 700, without kerning. These title boxes were measured in the hosted page.
 for(const [limit,box] of [[340,249],[700,311]]){
   const px=parseFloat(rules.get('(max-width:'+limit+'px)'));
   assert.ok(4.851*px<box);
 }
});

test('GENBLUE source-free introduction aligns with the photograph top on desktop',()=>{
 const css = fs.readFileSync('app/artists/genblue/genblue-artist.css','utf8');
 assert.match(css,/\.genblue-horizon\.has-no-facts \.genblue-route\{grid-column:2;grid-row:2;display:block;align-self:start;/);
});
