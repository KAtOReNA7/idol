const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {candidateExperienceStylesheet:style}=require('./helpers/experience-styles-loader.cjs');
const visuals=JSON.parse(fs.readFileSync('data/candidate-index-visuals.json'));
test('all37 candidate experience classes select exactly one stylesheet',()=>{const found=new Set();for(const v of Object.values(visuals)){const href=style('candidate-experience candidate-'+v.slug+'-experience');assert.ok(href);assert.ok(href.endsWith(v.slug+'-experience.css'));found.add(href);}assert.equal(found.size,37);for(const value of [undefined,'','nmixx-experience','bm-experience','candidate-meovv-experience','candidate-experience candidate-meovv-experience extra'])assert.equal(style(value),undefined);});
const {registry,legacy,assertTheme,style:routeStyle}=require('./helpers/artist-view-contracts.cjs');
test('all 51 artist styles resolve lazily, only shared styles are static and the style gate remains active',()=>{
  const s=fs.readFileSync('app/page.tsx','utf8');
  const imports=[...s.matchAll(/import '\.\/(.*?-experience\.css)';/g)].map(x=>x[1]);
  assert.deepEqual(imports,['music-experience.css','candidate-experience.css','work-experience.css']);
  assert.equal(registry.length,51);
  for(const group of registry)assertTheme({works:[{id:'work',groupIds:[group.groupId]}]},{work:'work'},group.slug);
  assert.equal(routeStyle('candidate-experience candidate-invalid-experience'),undefined);
  assert.match(s,/useBrowseJourney\(!!available, r=>workExperienceStylesheet\(workExperience\(available,r\)\?\.className\)/);
  assert.match(s,/data-browse-content inert=\{!!data&&!journey\.styleReady\}/);
  assert.doesNotMatch(s,/precedence="candidate-experience"/);
});
test('direct collaborations use registry priority, validated returns can select only a credited group',()=>{
  assert.deepEqual(registry.slice(37).map(group=>group.slug),legacy);
  const idle=registry.find(group=>group.slug==='idle');
  for(const slug of legacy){
    const group=registry.find(g=>g.slug===slug);
    const data={works:[{id:'joint',groupIds:[group.groupId,idle.groupId]}]};
    assertTheme(data,{work:'joint'},'idle');
    assertTheme(data,{work:'joint',artistReturn:group.path},slug);
    assertTheme(data,{work:'joint',artistReturn:'/artists/billlie'},'idle');
  }
});
