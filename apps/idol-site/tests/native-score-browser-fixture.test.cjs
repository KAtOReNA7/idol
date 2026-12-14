'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {compileFunction}=require('node:vm');
const {buildSync}=require('esbuild');
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {parseHTML}=require('linkedom');
const {startNativeScoreServer}=require('./browser/native-score-server.cjs');
const {targets,syntheticCatalog}=require('./browser/native-score-fixture.cjs');

test('all 31 public photos belong to the exact work, video, member and synthetic rating under both access modes',()=>{
  const bundle=buildSync({stdin:{contents:[
    "export {WorkDetail} from './components/catalog/work-detail';",
    "export {PublicAccessProvider} from './components/public-access';",
    "export {workExperience} from './lib/idol/work-experience';",
  ].join('\n'),resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',
  loader:{'.css':'empty'},metafile:true,external:['react','react/*','react-dom','react-dom/*']});
  assert.ok(!Object.keys(bundle.metafile.inputs).some(file=>file.includes('snapshot')));
  const mod={exports:{}};
  compileFunction(bundle.outputFiles[0].text,['module','exports','require'])(mod,mod.exports,require);
  const {WorkDetail,PublicAccessProvider,workExperience}=mod.exports;
  let count=0;
  for(const [slug,t] of targets){
    const data=syntheticCatalog(t),[work]=data.works;
    const theme=workExperience(data,{work:work.id});
    assert.equal(theme.slug,slug);
    function render(canEdit,initialView='mv'){
      const markup=renderToStaticMarkup(React.createElement(PublicAccessProvider,{canEdit},
        React.createElement(WorkDetail,{data,work,initialView})));
      const {document}=parseHTML(markup);
      for(const image of document.querySelectorAll('img'))assert.ok(t.assets.includes(image.getAttribute('src')));
      return document;
    }
    for(const owner of [true,false]){
      const page=render(owner),cards=page.querySelectorAll('.cast-card[data-photo-member]');
      assert.equal(cards.length,t.portraits.length);
      assert.equal(page.querySelector('.detail').dataset.workId,work.id);
      assert.equal(page.querySelector('.music-work-title h1').textContent,work.song);
      for(const [index,{memberId,name,src}] of t.portraits.entries()){
        const card=cards[index],rating=data.ratings[index];
        assert.equal(card.dataset.photoMember,memberId);
        assert.equal(card.dataset.nativeScoreRecord,rating.id);
        assert.match(rating.id,/^recTest[a-f0-9]+$/);
        assert.deepEqual(rating.memberIds,[memberId]);assert.deepEqual(rating.workIds,[work.id]);
        assert.equal(card.querySelector('.mv-identity-frame img').getAttribute('src'),src);
        assert.equal(card.querySelector('.member-display-name').textContent,name);
        if(owner){
          assert.ok(card.querySelector('.mv-identity-frame + .mv-photo-score .editor-open')?.getAttribute('aria-label')?.includes(name));
          count++;
        }else assert.equal(card.querySelector('.mv-photo-score,.editor-open,.editor,textarea,input,select'),null);
      }
    }
    if(slug==='itzy')assert.match(render(true,'stage').querySelector('.stage-source').textContent,/ITZY/);
  }
  assert.equal(count,31);
});

test('six local native editors use isolated SQLite readback, rollback and exactly one saved operation',async t=>{
  const server=await startNativeScoreServer(0);
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  assert.equal(server.address().address,'127.0.0.1');
  const origin='http://127.0.0.1:'+server.address().port;
  async function request(slug,url,{scope='390',body,headers={},expected=200}={}){
    const response=await fetch(origin+url,{method:body?'POST':'GET',redirect:'error',
      headers:{origin,'X-Score-Fixture':slug+'-'+scope,'content-type':'application/json',...headers},
      body:body?JSON.stringify(body):undefined});
    assert.equal(response.status,expected,slug+' '+url);
    assert.match(response.headers.get('content-security-policy'),/connect-src 'self'.*media-src 'none'/);
    return response.headers.get('content-type').startsWith('application/json')?response.json():response.arrayBuffer();
  }
  for(const src of ['/','/run?width=320','/native-score-app.js','/native-score-app.css','/native-score-runner.js']){
    assert.ok((await request('none',src)).byteLength);
  }
  let assets=0;
  for(const [slug,target] of targets){
    for(const src of ['/'+slug,'/'+slug+'?open','/'+slug+'?guest','/theme-'+slug+'.css',...target.assets]){
      assert.ok((await request(slug,src)).byteLength);
    }
    assets+=target.assets.length;
    await request(slug,'/score/reset',{body:{}});
    const {catalog}=await request(slug,'/score/state');
    const [work]=catalog.works,[rating]=catalog.ratings;
    const read='/api/records?table=ratings&id='+rating.id;
    const {revision,values}=await request(slug,read);
    assert.deepEqual(values,{score:null,stylingScore:null,memory:'',note:''});
    await request(slug,read,{scope:'guest',expected:403});
    const body={table:'ratings',recordId:rating.id,revision,operationId:crypto.randomUUID(),
      values:{score:0,stylingScore:8.7,note:'本机测试'}};
    for(const scope of ['guest','manual'])await request(slug,'/api/save',{body,scope,expected:403});
    await request(slug,'/api/save',{body:{...body,recordId:work.id,table:'works'},expected:403});
    for(const headers of [{cookie:'test'},{origin:'http://127.0.0.1:1'}]){
      await request(slug,'/api/save',{body,headers,expected:403});
    }
    if(slug==='lesserafim'){
      await request(slug,'/score/fail',{body:{}});
      await request(slug,'/api/save',{body,expected:503});
      const check=await request(slug,'/score/state');
      assert.equal(check.attempts,1);assert.deepEqual(check.writes,[]);assert.deepEqual(check.catalog,catalog);
    }
    const saved=await request(slug,'/api/save',{body});
    assert.equal(saved.verified,true);
    assert.deepEqual(saved,await request(slug,'/api/save',{body}));
    assert.deepEqual((await request(slug,read)).values,{...values,...body.values});
    const after=await request(slug,'/score/state');
    assert.deepEqual(after.writes,[{recordId:rating.id}]);
    assert.deepEqual(after.catalog.ratings,catalog.ratings.map(r=>r===rating?{...r,...body.values}:r));
    assert.deepEqual(after.catalog.works,catalog.works);
    await request(slug,'/score/reset',{body:{}});
    await request(slug,'/api/save',{body,expected:403});
  }
  assert.equal(assets,38);
  for(const url of ['/api/editorial-assets/viewer','/design-review/sol15/assets/blocked.jpg','/api/export','/api/media']){
    await request('udtt',url,{expected:404});
  }
  await request('unknown','/score/state',{expected:403});
});
