const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),postcss=require('postcss');
const rules=new Map();postcss.parse(fs.readFileSync('components/candidate-artist-base.css','utf8')).walkRules(r=>rules.set(r.selector,Object.fromEntries(r.nodes.filter(n=>n.type==='decl').map(n=>[n.prop,n.value]))));
test('shared candidate missing looks use compact opaque explanation without changing enabled photos',()=>{
 assert.deepEqual(rules.get(':where(.candidate-artist) .ca-look:disabled'),{opacity:'1','aspect-ratio':'auto'});
 assert.deepEqual(rules.get(':where(.candidate-artist) .ca-look:disabled>.ca-placeholder'),{height:'auto','min-height':'120px',color:'var(--ca-ink)'});
 assert.equal(rules.get(':where(.candidate-artist) .ca-look')['aspect-ratio'],'4/5');
 assert.equal(rules.get(':where(.candidate-artist) .ca-look>.ca-placeholder').height,'100%');
});
// Reuse the real-component synthetic renderer, without registering its density tests.
const harness=fs.readFileSync('tests/candidate-density.test.cjs','utf8').split("for(const [slug,count]")[0];
const context={require,URL,URLSearchParams,AbortController,DOMException,setTimeout,clearTimeout};vm.runInNewContext(harness+';globalThis.renderCandidate=renderer;globalThis.makeScenario=scenario;',context);
for(const slug of ['qwer','atheart'])test(`${slug}: missing look stays disabled while a verified synthetic photo remains enabled`,()=>{
 const {c,data,last}=context.makeScenario(slug,2),rating=data.ratings[0];
 rating.photo={table:'ratings',recordId:rating.id,index:0,kind:'本 MV 截图',nativeIdentity:{memberId:last.id,workId:rating.workIds[0]}};rating.personalPhotoEligible=true;
 const html=context.renderCandidate(data,`/artists/${slug}?section=members&member=${last.id}`).render(c);
 const buttons=[...html.matchAll(/<button[^>]*class="ca-look"[^>]*>[\s\S]*?<\/button>/g)].map(m=>m[0]);assert.equal(buttons.length,3);
 assert.ok(!buttons[0].includes('disabled=""'));assert.ok(buttons[0].includes('<img'));assert.ok(buttons[0].includes('aria-haspopup="dialog"'));
 for(const b of buttons.slice(1)){assert.ok(b.includes('disabled=""'));assert.ok(b.includes('ca-placeholder'));assert.ok(b.includes('本 MV 个人造型图暂缺'));assert.ok(!b.includes('<img'));}
});
for (const slug of ['badvillain','meovv']) test(slug+' keeps works and scores accessible with missing or mismatched photos',async()=>{
 const {memberLookScenario}=require('./helpers/member-look-scenario.cjs');
 const {data,member,rating,page,returnTo}=memberLookScenario(slug);
 const before=JSON.stringify(data);
 const root=await page();
 assert.equal(root.querySelector('[data-member-module="identity"]').getAttribute('data-member-id'),member.id);
 const cards=root.querySelectorAll('[data-member-module="works"] article');
 assert.equal(cards.length,3);
 for(const [i,card] of cards.entries()){
  const link=card.querySelector('a[data-member-work-trigger]');
  const target=new URL(link.getAttribute('href'),'https://example.invalid');
  assert.equal(link.getAttribute('data-member-work-trigger'),data.works[i].id);
  assert.equal(target.searchParams.get('work'),data.works[i].id);
  assert.equal(target.searchParams.get('returnTo'),returnTo);
  assert.equal(card.querySelector('p').text,'表现 0.0 · 造型 未评分');
 }
 const available=cards[0].querySelector(slug==='meovv'?'button.mf-look-photo[data-member-work-identity="available"]':'[data-mv-identity="available"] button.mv-identity-frame');
 assert.equal(available.hasAttribute('disabled'),false);
 assert.equal(available.getAttribute('aria-haspopup'),'dialog');
 assert.equal(available.querySelector('img').getAttribute('src'),'/api/media?table=ratings&record='+rating.id+'&index=0');
 function missing(card){
  assert.equal(card.querySelector('img,[aria-haspopup="dialog"]'),null);
  if(slug==='meovv')assert.equal(card.querySelector('button,.mf-look-photo,.mv-empty-image'),null);
  else {
   const frame=card.querySelector('[data-mv-identity="missing"] button.mv-identity-frame[disabled]');
   assert.equal(frame.text,'认人图待补');
  }
 }
 cards.slice(1).forEach(missing);
 assert.equal(JSON.stringify(data),before);
 rating.photo.nativeIdentity.memberId='another';
 missing((await page()).querySelector('[data-member-module="works"] article'));
});
