'use strict';
// Derive only the public work / video / member triples. No snapshot, private
// record IDs, scores, browser credentials or reviewer exports enter this page.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {imageSize}=require('image-size');
const {previewBatches,positionKey,checkPosition}=require('../../scripts/portrait-preview-batches.mjs');
const load=require('../helpers/public-artist-loader.cjs');
const {imageDependency,expectedPublicPortrait}=require('../helpers/image-dependency-loader.cjs');
const {publicMvPortrait,mvRecognitionEdition,mvMemberAbsence}=imageDependency('@/lib/idol/mv-public-media');
const {publicWorkRecognition,publicRecognitionEdition}=load('lib/idol/public-work-recognition.ts');
const {publicGroupRecognitionForWork}=load('lib/idol/public-group-recognition.ts');
const {memberDisplayName}=load('lib/idol/member-display-name.ts');
const {videoId}=load('lib/idol/values.ts');
const previews=require('../../data/mv-portrait-previews.json');
const registry=require('../../data/artist-timeline-registry.json');
const root=path.resolve(__dirname,'../../public');

module.exports=function previewTargets(catalog,{cohort='all'}={}){
  const works=[],files=new Map(),originals=new Set();
  const review=previewBatches(cohort),pending=new Map(review.positions);
  const routes={mv:'作品成员',group:'团体资料参考',credit:'作品公开署名'};
  if(cohort==='all')assert.deepEqual(new Set(Object.keys(previews)),review.sources);
  const people=new Map(catalog.members.map(m=>[m.id,m]));
  function asset(src){
    assert.match(src,/^\/artist\/[\w./-]+\.(webp|jpe?g|png)$/i);
    const file=path.resolve(root,'.'+src);
    assert.ok(file.startsWith(root+path.sep)&&!src.includes('..'));
    return file;
  }
  for(const work of catalog.works){
    const id=videoId(work.url);
    if(!id)continue;
    const group=publicGroupRecognitionForWork(work);
    const native=mvMemberAbsence(work)?[]:catalog.ratings.filter(r=>r.workIds.includes(work.id))
      .map(r=>publicMvPortrait(work,r.memberIds[0])).filter(p=>p&&!mvRecognitionEdition(p));
    const other=group?group.portraits.filter(({memberId})=>{
      const member=people.get(memberId);
      return member&&[...member.groupIds,...(member.formerGroupIds||[])].includes(group.groupId);
    }):publicWorkRecognition(work).filter(p=>!publicRecognitionEdition({workId:work.id,memberId:p.memberId,videoId:id}));
    const members=[...native,...other].filter(p=>review.sources.has(p.src)).map(p=>{
      const key=positionKey({workId:work.id,videoId:id,memberId:p.memberId});
      const expected=pending.get(key);
      assert.ok(expected,'未审核或重复的预览位置 '+key);
      pending.delete(key);
      const kind=native.includes(p)?'mv':group?'group':'credit';
      const {src}=expectedPublicPortrait(p);
      const original=p.originalSrc||p.src;
      const name=memberDisplayName(people.get(p.memberId));
      if(!files.has(src)){
        const bytes=fs.readFileSync(asset(src));
        const {width,height,type}=imageSize(bytes);
        assert.equal(type,'webp');
        files.set(src,{width,height,bytes:bytes.length});
      }
      const size=files.get(src);
      const originalBytes=fs.statSync(asset(original)).size;
      checkPosition(expected,{before:original,after:src,oldBytes:originalBytes,newBytes:size.bytes,
        width:p.width,height:p.height,previewWidth:size.width,previewHeight:size.height,
        sourceUrl:p.sourceUrl,route:routes[kind],crop:p.sourceCrop});
      assert.ok(size.bytes<originalBytes&&size.width<p.width&&size.height<p.height,src);
      originals.add(original);
      return {memberId:p.memberId,kind,name,src,...size,original,originalBytes,
        originalWidth:p.width,originalHeight:p.height,sourceUrl:p.sourceUrl,crop:p.sourceCrop??null};
    });
    if(!members.length)continue;
    assert.equal(new Set(members.map(m=>m.memberId)).size,members.length,'重复成员 '+work.id);
    assert.equal(new Set(members.map(m=>m.src)).size,members.length,'同一作品重复预览 '+work.id);
    const {slug}=registry.find(row=>row.groupId===work.groupIds[0]);
    works.push({slug,workId:work.id,videoId:id,title:work.song||work.name,members});
  }
  // One large local example per distinct detail path. Opening every original
  // would hide unwanted prefetches and force gigabytes of unrelated transfers.
  assert.equal(pending.size,0,'匿名目录缺少预览位置 '+pending.keys().next().value);
  assert.deepEqual(originals,review.sources);
  assert.deepEqual(new Set(files.keys()),review.files);
  const examples=[];
  const samples={
    first:[['tracer','credit'],['illit','mv'],['fromis9','group']],
    second:[['triples','mv','6q8UMVXhXsE'],['loona','credit','lLug6h74acE'],['stayc','mv','b8yjHGQ4hA4']],
  };
  for(const {id} of review.batches)for(const [slug,kind,video] of samples[id]??[]){
    const candidates=works.filter(w=>w.slug===slug&&(!video||w.videoId===video))
      .flatMap(w=>w.members.filter(m=>m.kind===kind&&review.positions.get(positionKey({...w,memberId:m.memberId})).cohort===id));
    const sample=candidates.sort((a,b)=>b.originalBytes-a.originalBytes)[0];
    assert.ok(sample,slug+' 缺少代表作品');
    sample.lightbox=true;
    examples.push(works.find(w=>w.members.includes(sample)));
  }
  assert.equal(new Set(examples).size,examples.length,'每页只抽取一次原图');
  return [...examples,...works.filter(w=>!examples.includes(w))];
};
