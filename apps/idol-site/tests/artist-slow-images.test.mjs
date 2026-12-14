import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compareSourceImages,measureSourceImages,releaseSourcePlan} from './browser/artist-slow-images.mjs';
import {releaseImageSelector,releaseReturnPlan} from './browser/qa-journeys.mjs';

const origin='http://127.0.0.1:8873';
const json=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const headings=json('./fixtures/artist-journey-headings.json');
// Use the pinned public section headings without loading any records or bundling pages.
const inventory=json('../data/artist-timeline-registry.json').map(({slug,path})=>({
  slug,path,routes:Object.keys(headings[slug].section).map(key=>{
    const [section,format]=key.split('/');
    const url=path+(section==='overview'?'':'?section='+section)+(format?'&format='+format:'');
    return {kind:'section',section,format,url};
  }),
}));

test('release source image checks cover all 135 directories and 11 filtered pages once across shards',()=>{
  const all=releaseSourcePlan(inventory);
  const shards=[0,1,2,3].flatMap(part=>releaseSourcePlan(inventory,{part,parts:4}));
  assert.equal(all.filter(x=>x.scope==='directory').length,135);
  assert.equal(all.filter(x=>x.scope==='filtered'&&x.url.endsWith('&format=release')).length,11);
  assert.equal(new Set(all.map(x=>x.url)).size,146);
  assert.equal(shards.length,146);
  assert.deepEqual(new Set(shards.map(x=>x.url)),new Set(all.map(x=>x.url)));
  assert.deepEqual(releaseSourcePlan(inventory,{slugs:['kiiikiii','vcha','udtt']}),
    all.filter(x=>['kiiikiii','vcha'].includes(x.slug)));
  assert.ok(all.every(x=>x.slug!=='udtt'&&x.source==='/artists/'+x.slug));
});

test('late return checks require the actual delayed artwork on the correct source page',()=>{
  const config={mode:'directory',part:0,parts:1,awaitImages:true};
  const paths=options=>releaseReturnPlan(inventory,{...config,...options}).map(r=>r.url).sort();
  assert.deepEqual(paths(),['/artists/itzy?section=records','/artists/kiiikiii','/artists/vcha']);
  assert.deepEqual(paths({slug:'vcha'}),['/artists/vcha']);
  assert.deepEqual(paths({mode:'filtered'}),[]);
  assert.equal(releaseImageSelector('/artists/vcha?section=records'),undefined);
  assert.equal(releaseImageSelector('/artists/kiiikiii'),'.kk-release-grid img');
  assert.equal(paths({awaitImages:false}).length,135);
});

test('invalid shards and destinations cannot be used to visit a detail, another group or a private URL',()=>{
  for(const options of [{parts:0},{part:-1},{part:1,parts:1},{parts:1.5}]){
    assert.throws(()=>releaseSourcePlan(inventory,options),/分片/);
  }
  for(const url of ['/artists/other','/artists/vcha?release=test','/artists/vcha?token=secret','https://example.org/']){
    const routes=[{kind:'section',section:'overview',url}];
    assert.throws(()=>releaseSourcePlan([{slug:'vcha',path:'/artists/vcha',routes}]),/地址/);
  }
});

function node(tagName,top,height,options={}){
  return {tagName,top,height,
    getBoundingClientRect(){return {left:10,top:this.top,width:265,height:this.height};},
    getClientRects(){return this.hidden?[]:[this.getBoundingClientRect()];},
    closest(){return this.owner;},...options};
}
function image(file,options={}){
  return node('IMG',3700,0,{src:new URL(file,origin).href,complete:false,naturalWidth:0,
    loading:'lazy',parentElement:node('ARTICLE',3700,45),...options});
}
function page(nodes,shadow=[]){
  return {
    defaultView:{scrollX:0,scrollY:500,getComputedStyle:()=>({visibility:'visible',opacity:'1'})},
    documentElement:{clientWidth:305,scrollWidth:305,scrollHeight:5600},
    querySelectorAll(selector){
      if(selector.includes('native-host'))return shadow.length?[{shadowRoot:{querySelectorAll:()=>shadow}}]:[];
      return nodes;
    },
  };
}

test('below-fold artwork records parent height and actual document positions of nearby controls',()=>{
  const owner=node('A',3700,45,{href:'/private?token=secret',innerText:'private title'});
  const next=node('BUTTON',3745,45);
  const img=image('/artist/kiiikiii/cover-delulu-pack.webp?token=secret',{owner});
  const doc=page([owner,img,next]);
  const before=measureSourceImages(doc,origin);
  Object.assign(img,{complete:true,naturalWidth:1200,height:265});
  owner.height=img.parentElement.height=310;
  next.top+=265;
  doc.documentElement.scrollHeight+=265;
  const result=compareSourceImages(before,measureSourceImages(doc,origin));
  assert.deepEqual(result.height,[5600,5865]);
  assert.equal(result.changed,1);
  assert.equal(result.parentChanged,1);
  assert.equal(result.linkMoved,1);
  const [pair]=result.pairs;
  assert.deepEqual(pair.was,[265,0,4200]);
  assert.deepEqual(pair.now,[265,265,4200]);
  assert.equal(pair.before.parent.h,45);
  assert.equal(pair.after.parent.h,310);
  assert.equal(pair.after.link.top,4200);
  assert.equal(pair.before.next.top,4245);
  assert.equal(pair.after.next.top,4510);
  assert.doesNotMatch(JSON.stringify(result),/private|token|secret/);
});

test('same-origin VCHA and shadow images match by occurrence without retaining sensitive addresses',()=>{
  const visual='/design-review/sol15/vcha/assets/only-one-release-visual.jpg';
  const nodes=[image(visual),image(visual+'?nonce=secret'),
    image('/design-review/sol15/assets/secret.jpg'),image('https://outside.invalid/artist/sample.jpg'),
    image('/artist/udtt/secret.jpg'),image('/api/photos?token=secret')];
  const shadow=[image('/artist/ifeye/cover.webp')];
  const doc=page(nodes,shadow);
  const before=measureSourceImages(doc,origin);
  for(const img of [...nodes,...shadow])Object.assign(img,{complete:true,naturalWidth:960,height:176});
  const result=compareSourceImages(before,measureSourceImages(doc,origin));
  assert.deepEqual(result.pairs.map(x=>[x.file,x.order]),[
    [visual,0],[visual,1],['sol15-shared-1',0],['/artist/ifeye/cover.webp',0],
  ]);
  assert.doesNotMatch(JSON.stringify(result),/secret|outside|token|udtt/);
  nodes[2].src=origin+'/design-review/sol15/assets/another-secret.jpg';
  const swapped=compareSourceImages(before,measureSourceImages(doc,origin));
  assert.deepEqual(swapped.unmeasured.map(x=>[x.file,x.reason]),
    [['sol15-shared-1','removed'],['sol15-shared-2','added']]);
  assert.doesNotMatch(JSON.stringify(swapped),/secret/);
});

test('hidden, still lazy, missing, failed and already loaded observations are not counted as stable pairs',()=>{
  const done={complete:true,naturalWidth:96,height:96};
  const nodes=[image('/artist/a/hidden.jpg',{hidden:true}),image('/artist/a/lazy.jpg'),
    image('/artist/a/loading.jpg',{loading:'eager'}),image('/artist/a/failed.jpg'),
    image('/artist/a/loaded.jpg',done),image('/artist/a/removed.jpg')];
  const doc=page(nodes);
  const before=measureSourceImages(doc,origin);
  nodes[3].complete=true;
  nodes.pop();
  nodes.push(image('/artist/a/added.jpg',done));
  const result=compareSourceImages(before,measureSourceImages(doc,origin));
  assert.deepEqual(result.pairs,[]);
  assert.equal(result.unpaired.length,5);
  assert.deepEqual(result.unmeasured.map(x=>x.reason),
    ['hidden','lazy-pending','pending','failed','already-loaded','removed','added']);
  assert.equal(result.unmeasured[1].pending,true);
  assert.equal(result.unmeasured[1].rect[2],4200);
});
