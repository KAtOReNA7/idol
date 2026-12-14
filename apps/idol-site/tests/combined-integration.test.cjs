const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const page=fs.readFileSync('app/page.tsx','utf8');
test('combined App isolates private search from public text, navigation and the work editor',async()=>{
  const {assertWorkDrafts}=require('./helpers/current-work-detail.cjs');
  const {indexPersonalRecords,searchPersonalRecords}=require('./helpers/public-artist-loader.cjs')('lib/idol/personal-record-search.ts');
  const record={id:'work',song:'Public title',note:'Private needle',groupIds:[],score:0};
  const data={groups:[],works:[record],members:[],ratings:[]};
  const before=structuredClone(data);
  const index=indexPersonalRecords(data);
  assert.deepEqual(searchPersonalRecords(index,'Public title'),[]);
  assert.deepEqual(searchPersonalRecords(index,'needle'),[{
    id:'work',kind:'work',works:[{id:'work',name:'Public title'}],members:[],groups:[],
    matches:[{label:'作品点评',excerpt:'Private needle'}],
  }]);
  assert.deepEqual(data,before);
  assert.match(page,/recordSearchActive\?data:null/);
  for(const line of page.split('\n').filter(line=>line.includes('recordQuery'))){
    assert.doesNotMatch(line,/localStorage|sessionStorage|location\.|history\.|fetch\(|journey\.navigate/);
  }
  await assertWorkDrafts('recvxDMFHNyJoh');
});
test('combined group fallback stays inside stable image provider and separate style gate',()=>{
 const ast=ts.createSourceFile('page.tsx',page,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),app=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='App');
 const result=app.body.statements.find(ts.isReturnStatement).expression;
 assert.equal(result.openingElement.tagName.getText(ast),'ImageRecoveryProvider');
 assert.match(page,/data-browse-content inert=\{!!data&&!journey.styleReady\}/);
 assert.match(page,/GroupIndex\?<GroupIndex[\s\S]*?:groupViewsFallback\(\)/);
 assert.match(page,/onClick=\{journey.reloadPage\}/);
 const journey=fs.readFileSync('components/use-browse-journey.ts','utf8');assert.match(journey,/function reloadPage\(\)\{if\(!mayLeave\(\)\)return false;capture\(\);window.location.reload\(\)/);
 const recovery=fs.readFileSync('components/reliable-image.tsx','utf8');assert.doesNotMatch(recovery,/location\.|reloadPage|journey\./);assert.match(recovery,/event.preventDefault\(\); event.stopPropagation\(\);/);
});
