const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const {assertCollaboration}=require('./helpers/artist-view-contracts.cjs');
const postcss=require('postcss');
function checkPalette(slug,colors) {
  const css=fs.readFileSync('app/'+slug+'-experience.css','utf8');
  const tokens=fs.readFileSync('app/work-theme-tokens.css','utf8');
  // The detail bridge and the artist-specific file must agree for this group.
  for (const [source,selector] of [[css,'.'+slug+'-experience'],[tokens,'body .work-experience[data-work-theme="'+slug+'"]']]) {
    const rule=postcss.parse(source).nodes.find(r=>r.selector===selector);
    assert.ok(rule,selector);
    const declarations=Object.fromEntries(rule.nodes.filter(n=>n.type==='decl').map(n=>[n.prop,n.value]));
    for(const [key,color] of Object.entries(colors))assert.equal(declarations['--'+key],color,key);
  }
  assert.match(css,/object-fit:contain/);
  assert.match(css,/focus-visible/);
  assert.match(css,/prefers-reduced-motion/);
  assert.doesNotMatch(css,/(?:^|\})\s*(?:body|html|:root)\s*\{/);
}
const cache={};function load(name){if(cache[name])return cache[name];const e={};cache[name]=e;const js=ts.transpileModule(fs.readFileSync('lib/idol/'+name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;vm.runInNewContext('(function(require,exports){'+js+'})',{URL,URLSearchParams})(n=>require('./helpers/timeline-dependency-loader.cjs').timelineDependency(n)??(n==='./feishu'?{AppError:class extends Error{}}:load(n.slice(2))),e);return e;}
const nav=load('artist-navigation'),preview=load('artist-preview'),catalog=load('artist-catalog');
test('all eight artist entry points coexist in shared group, member and catalog routing',()=>{const groups=['BABYMONSTER','ILLIT','XG','AESPA','IVE','KIOF','STAYC','NMIXX'];assert.equal(new Set(groups.map(g=>nav[g+'_PATH'])).size,8);for(const g of groups){const id=nav[g+'_GROUP_ID'],path=nav[g+'_PATH'];assert.equal(nav.groupArtistUrl(id),path);assert.equal(nav.memberArtistUrl({id:'recSynthetic',groupIds:[id]}),path+'?section=members&member=recSynthetic');assert.equal(catalog.requestedArtist(new URLSearchParams({artist:path.split('/').pop()})),id);assert.equal(nav.safeArtistReturn(path),path)}});
test('both new artist filters, member return and format survive shared route roundtrips',()=>{for(const slug of ['stayc','nmixx']){const path='/artists/'+slug,url=path+'?section=members&member=recSynthetic&queue=rewatch&q=sample&format=stage';assert.equal(preview.artistRouteUrl(preview.artistRoute(url),path),url);assert.equal(nav.safeArtistReturn(url),url);assert.equal(nav.artistReturnLabel(url),slug.toUpperCase());assert.equal(nav.safeArtistReturn('https://example.com'+url),null);assert.equal(nav.safeArtistReturn(path+'?format=wrong'),null);assert.equal(nav.safeArtistReturn(path+'?member=recA&member=recB'),null)}});
test('shared work themes keep one heading for STAYC/NMIXX collaborations in theme priority',()=>{
  assertCollaboration('stayc','nmixx');
  assertCollaboration('kissoflife','stayc','nmixx');
  assert.match(fs.readFileSync('app/page.tsx','utf8'),/GroupIndex/);
});
test('ten artist routes and authenticated catalog projections coexist after H2H and KiiiKiii merge',()=>{const groups=['BABYMONSTER','ILLIT','XG','AESPA','IVE','KIOF','STAYC','NMIXX','HEARTS2HEARTS','KIIIKIII'];assert.equal(new Set(groups.map(g=>nav[g+'_PATH'])).size,10);for(const g of groups){const id=nav[g+'_GROUP_ID'],path=nav[g+'_PATH'];assert.equal(nav.groupArtistUrl(id),path);assert.equal(nav.memberArtistUrl({id:'recSynthetic',groupIds:[id]}),path+'?section=members&member=recSynthetic');assert.equal(catalog.requestedArtist(new URLSearchParams({artist:path.split('/').pop()})),id)}});
test('new pair retains member search queue format and rejects unsafe return routes',()=>{for(const [slug,label] of [['hearts2hearts','Hearts2Hearts'],['kiiikiii','KiiiKiii']]){const path='/artists/'+slug,url=path+'?section=members&member=recSynthetic&queue=rewatch&q=sample&format=mv';assert.equal(preview.artistRouteUrl(preview.artistRoute(url),path),url);assert.equal(nav.safeArtistReturn(url),url);assert.equal(nav.artistReturnLabel(url),label);assert.equal(nav.safeArtistReturn('https://evil.example'+url),null);assert.equal(nav.safeArtistReturn(path+'?format=bogus'),null)}});
test('new pair themes and headings respect all established artist priorities',()=>{
  assertCollaboration('nmixx','hearts2hearts','kiiikiii');
  assertCollaboration('hearts2hearts','kiiikiii');
});

test('twelve artist routes retain distinct IDs and authenticated projections',()=>{const groups=['BABYMONSTER','ILLIT','XG','AESPA','IVE','KIOF','STAYC','NMIXX','HEARTS2HEARTS','KIIIKIII','ITZY','LESSERAFIM'];assert.equal(new Set(groups.map(g=>nav[g+'_PATH'])).size,12);assert.equal(new Set(groups.map(g=>nav[g+'_GROUP_ID'])).size,12);for(const g of groups){const id=nav[g+'_GROUP_ID'],path=nav[g+'_PATH'];assert.equal(nav.groupArtistUrl(id),path);assert.equal(nav.memberArtistUrl({id:'recSynthetic',groupIds:[id]}),path+'?section=members&member=recSynthetic');assert.equal(catalog.requestedArtist(new URLSearchParams({artist:path.split('/').pop()})),id);assert.equal(nav.safeArtistReturn(path),path)}});
test('ITZY and LE SSERAFIM preserve member queue search and format with strict return fencing',()=>{for(const [slug,label] of [['itzy','ITZY'],['lesserafim','LE SSERAFIM']]){const path='/artists/'+slug;for(const format of ['mv','stage']){const url=path+'?section=members&member=recSynthetic&queue=rewatch&q=sample&format='+format;assert.equal(preview.artistRouteUrl(preview.artistRoute(url),path),url);assert.equal(nav.safeArtistReturn(url),url);assert.equal(nav.artistReturnLabel(url),label);}for(const url of ['https://evil.example'+path,path+'?format=other',path+'?format=mv&format=stage',path+'?member=recA&member=recB',path+'#bad',path+'?unknown=x'])assert.equal(nav.safeArtistReturn(url),null)}});
test('new themes and headings preserve established collaboration precedence',()=>{
  assertCollaboration('kiiikiii','itzy','lesserafim');
  assertCollaboration('itzy','lesserafim');
  for(const slug of ['itzy','lesserafim']) {
    const css=fs.readFileSync('app/'+slug+'-experience.css','utf8');
    assert.match(css,/object-fit:contain/);
    assert.match(css,/prefers-reduced-motion/);
    assert.match(css,/focus-visible/);
    assert.doesNotMatch(css,/(?:^|\})\s*(?:body|html|:root)\s*\{/);
  }
  assert.match(fs.readFileSync('app/page.tsx','utf8'),/useBrowseJourney/);
});

test('fourteen candidate artist routes retain distinct IDs and authenticated projections',()=>{const groups=['BABYMONSTER','ILLIT','XG','AESPA','IVE','KIOF','STAYC','NMIXX','HEARTS2HEARTS','KIIIKIII','ITZY','LESSERAFIM','SAYMYNAME','KATSEYE'];assert.equal(new Set(groups.map(g=>nav[g+'_PATH'])).size,14);assert.equal(new Set(groups.map(g=>nav[g+'_GROUP_ID'])).size,14);for(const g of groups){const id=nav[g+'_GROUP_ID'],path=nav[g+'_PATH'];assert.equal(nav.groupArtistUrl(id),path);assert.equal(nav.memberArtistUrl({id:'recSynthetic',groupIds:[id]}),path+'?section=members&member=recSynthetic');assert.equal(catalog.requestedArtist(new URLSearchParams({artist:path.split('/').pop()})),id);assert.equal(nav.safeArtistReturn(path),path)}});
test('SAY MY NAME and KATSEYE retain bounded member queue search and format context',()=>{for(const [slug,label] of [['saymyname','SAY MY NAME'],['katseye','KATSEYE']]){const path='/artists/'+slug;for(const format of ['mv','stage']){const url=path+'?section=members&member=recSynthetic&queue=rewatch&q=sample&format='+format;assert.equal(preview.artistRouteUrl(preview.artistRoute(url),path),url);assert.equal(nav.safeArtistReturn(url),url);assert.equal(nav.artistReturnLabel(url),label);}for(const url of ['https://evil.example'+path,path+'?format=other',path+'?format=mv&format=stage',path+'?member=recA&member=recB',path+'#bad',path+'?unknown=x'])assert.equal(nav.safeArtistReturn(url),null)}});

test('SAY MY NAME candidate uses scoped Figma tokens across member and viewing detail',()=>{
  assertCollaboration('lesserafim','saymyname');
  checkPalette('saymyname',{paper:'#fffcfd',ink:'#3e2946',rose:'#80619d',blush:'#faeaf2'});
});

test('KATSEYE candidate keeps actual Figma palette, scoped selectors and theme precedence',()=>{
  assertCollaboration('saymyname','katseye');
  checkPalette('katseye',{paper:'#F3F1E8',white:'#F3F1E8',ink:'#142B27',muted:'#53635a',line:'#b9c0b6',rose:'#142B27',blush:'#DEED77'});
  assert.ok(fs.existsSync('public/fonts/Katseye-NimbusSansNarrow-Bold.otf'));
});
