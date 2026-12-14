'use strict';
const {scoreTarget,scoreFixture}=require('./score-fixture.cjs');
const {targets,createNativeFixture}=require('./native-score-fixture.cjs');

// Public data only. A single score in the selected synthetic member's row is
// the entire write surface. The other members let WorkDetail lay out the
// original credit grid, ordinary cards and picker.
const publicTarget=slug=>{
  const target=scoreTarget(slug);
  return {...target,members:target.catalog.members,group:target.catalog.groups[0],videoId:target.release.videoId};
};
const atheart=publicTarget('atheart');
const stayc=targets.get('stayc');
// WorkDetail keeps the historical native card when no edition can supply an
// MV photo. Include only these two groups' public profile fallbacks, too.
const atheartPhotos=require('../../data/atheart-member-portraits.json');
const staycPhotos=require('../../data/artist-visuals.json').stayc.members;
const entries=new Map([
  ['native',{native:true,target:atheart,fallbacks:atheart.members.map(m=>atheartPhotos.find(photo=>photo.id===m.id).image)}],
  ['card',{native:true,target:stayc,fallbacks:stayc.members.map(m=>staycPhotos[m.stageName].image)}],
  ['personal',{native:false,target:atheart}],
  ['roster',{native:false,target:publicTarget('witchx')}],
]);

async function createDraftFixture(entry,scenario,reverse=false){
  if(reverse&&(entry!=='native'||!['draft','saving','retry'].includes(scenario)))throw Error('无效的反向切换场景');
  const {native,target:source,fallbacks}=entries.get(entry);
  // Start with a real historical row but no matching public credit. Seed the
  // synthetic upload into SQLite too, so the real save policy checks its ID.
  const other='BBBBBBBBBBB';
  const target=reverse?{...source,videoId:other,work:{...source.work,url:'https://www.youtube.com/watch?v='+other}}:source;
  const {work,videoId,members,slug}=target;
  const fixture=native?await createNativeFixture(target):scoreFixture(slug);
  const endpoint=native?'/api/save':'/api/personal-mv-ratings';
  const memberId=members[0].id;
  const ratingId=native?fixture.catalog.ratings[0].id:null;
  const photo=reverse?fallbacks[0]:native&&entry==='card'?target.portraits[0].src:target.photos[memberId];
  const credit=reverse?{videoId:source.videoId,url:source.work.url,photo:source.photos[memberId]}:undefined;
  let lost=false;
  const requests=[];
  async function state(){
    const {catalog,writes,attempts}=await (native?fixture.state():fixture.read());
    return {entry,scenario,slug,workId:work.id,videoId,memberId,ratingId,photo,credit,endpoint,catalog,
      attempts,writes:native?writes.length:writes,lost,requests:requests.length,
      identical:requests.length>0&&new Set(requests).size===1};
  }
  async function read(url){
    if(url==='/draft/state')return [200,await state()];
    if(url==='/api/records?table=works&id='+work.id)return [200,native?await fixture.read('works',work.id):{
      table:'works',recordId:work.id,revision:'a'.repeat(64),watchedOptions:[],
      values:{score:null,stageScore:null,watched:'',note:''},
    }];
    if(native&&url==='/api/records?table=ratings&id='+ratingId)return [200,await fixture.read('ratings',ratingId)];
    return [404,{error:'OUT_OF_SCOPE'}];
  }
  async function save(url,raw){
    if(url!==endpoint)return [403,{error:'OUT_OF_SCOPE'}];
    requests.push(raw);
    let body;
    try{body=JSON.parse(raw);}catch{return [400,{error:'BAD_JSON'}];}
    if(native?body?.recordId!==ratingId||body.mvVideoId!==videoId:body?.memberId!==memberId||body.videoId!==videoId){
      return [403,{error:'OUT_OF_SCOPE'}];
    }
    const response=await fixture.save(body);
    // Lose the response only after the real in-memory save succeeds, and
    // pass replay through the backend's own operation journal.
    if(response[0]===200&&scenario!=='draft'&&scenario!=='saving'&&!lost){
      lost=true;
      return [503,{error:'SAVE_UNRESOLVED',message:'本机模拟回执丢失，请核对上次保存。'}];
    }
    return response;
  }
  return {state,read,save,get busy(){return fixture.busy;},close:()=>fixture.close()};
}
module.exports={entries,createDraftFixture};
