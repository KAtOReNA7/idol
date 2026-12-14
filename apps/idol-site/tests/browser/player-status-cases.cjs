'use strict';
const registry=require('../../data/artist-timeline-registry.json');
const inventory=require('../../data/stages/inventory.json').works;
const imported=require('../../data/reviewed-editorial-work-imports.json');
const players=require('../../data/verified-work-players.json');
const stages=require('../../data/stage-videos.json');
const {themeMap}=require('./score-recovery-server.cjs');
const covers=require('../../data/runtime/mv-public-covers.json');
const excluded=row=>!row?.mv.videoId||row.recordId==='rec28ldfRTrLku'||row.mv.videoId==='Gz_yRl6703c'||/BILLIONAIRE/i.test(row.song);
const preferred={
  saymyname:'LzeUBByxQKo',kissoflife:'IajeQM00yfE',aespa:'nFYwcndNuOY',illit:'Vk5-c_v4gMU',
  xg:'5sT20edl02I',babymonster:'o0oW3lPoOXM',atheart:'b6bSGu1YdRM',witchx:'DYigxyW8Oiw',
  newjeans:'jOTfBlKSQYY',ive:'38xYeot-ciM',
};

function eligibleStage(row){
  const stage=stages[row.recordId];
  return !!stage&&(stage.platform??'youtube')==='youtube'&&!stage.clip&&stage.videoId!=='Gz_yRl6703c';
}
function buildCases(view='mv',workId){
  const themes=themeMap();
  const list=[];
  for(const {slug,name,groupId} of registry){
    const theme=themes.find(item=>item.slug===slug);
    const rows=inventory.filter(row=>row.groupIds.includes(groupId)&&!excluded(row));
    const extra=imported.find(r=>r.groupId===groupId);
    if(extra)rows.push({recordId:extra.workId,song:extra.song,version:extra.version,groupIds:[groupId],name:extra.song,
      mv:{videoId:extra.videoId,url:'https://www.youtube.com/watch?v='+extra.videoId,officialTitle:extra.officialTitle,
        releaseDate:extra.releaseDate,channel:extra.channel,videoType:extra.videoType}});
    function add(row,key){
      if(excluded(row)||row.groupIds.length!==1)throw Error('本机代表作品需重新核对 '+slug);
      const {recordId:id,song,mv}=row,entry=players[id];
      if(entry&&entry.original!==mv.videoId)throw Error('播放器已更换 '+slug);
      const poster=covers.find(item=>item.workId===id&&item.videoId===mv.videoId)?.src??(extra?.workId===id?extra.poster:null);
      const chosen=stages[id];
      // Whitelist only uncut, confirmed YouTube stage fields. No owner data,
      // private score logs, clips, alternate players or Bilibili requests.
      const stage=eligibleStage(row)
        ?Object.fromEntries(['videoId','url','title','channel','kind','publishedDate','reusesOriginalVideo','platform']
          .filter(field=>Object.hasOwn(chosen,field)).map(field=>[field,chosen[field]])):null;
      const work={id,groupIds:[groupId],name:row.name,song,url:mv.url,channel:mv.channel,officialTitle:mv.officialTitle,
        releaseDate:mv.releaseDate,videoType:mv.videoType,version:row.version,stage,
        score:null,stageScore:null,watched:'',note:'',verification:'',ratingIds:[]};
      const group={id:groupId,name:name??row.groups?.[0]??extra?.group,memberIds:[],workIds:[id],note:'',average:null,ratedCount:0};
      list.push({...theme,key,view,work,group,videoId:mv.videoId,poster});
    }
    if(workId){
      const selected=rows.find(row=>row.recordId===workId);
      if(selected)add(selected,slug);
      continue;
    }
    // Keep the named historical examples. Else prefer actual RUTUBE entries
    // so the production eight-second notice is exercised where applicable.
    const row=preferred[slug]?rows.find(r=>r.mv.videoId===preferred[slug]):
      rows.find(r=>players[r.recordId]?.rutube)??rows[0];
    const sample=view==='stage'&&!eligibleStage(row)?rows.find(eligibleStage):row;
    if(sample)add(sample,slug);
    if(slug==='babymonster')add(rows.find(r=>r.mv.videoId==='Zp-Jhuhq0bQ'),'drip');
  }
  return list;
}
function buildAlternativeCases(){
  const {stageSupplementForWork}=require('../helpers/public-artist-loader.cjs')('lib/idol/supplements.ts');
  const [mv]=buildCases('mv','recvxyH5pzrXIE');
  const [stage]=buildCases('stage','recvxyOz5XHEju');
  if(mv?.videoId!=='ZO-runC5VTM'||stage?.work.stage?.videoId!=='y4Tr8LE5yV4')throw Error('补充观看样例的原视频已变更');
  stage.work.stageSupplement={alternatives:stageSupplementForWork(stage.work.id).alternatives};
  return [{...mv,alternative:'HvGql8HwOIM'},{...stage,alternative:'7XhRd6cVIyI'}];
}
module.exports={buildCases,buildAlternativeCases};
