'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {compileFunction}=require('node:vm');
const {buildSync}=require('esbuild');
const {createElement:h}=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {parseHTML}=require('linkedom');
const {imageSize}=require('image-size');
const {themeMap}=require('./score-recovery-server.cjs');
const registry=require('../../data/artist-timeline-registry.json');
const inventory=require('../../data/stages/inventory.json').works;
const imports=require('../../data/reviewed-editorial-work-imports.json');
const stages=require('../../data/stage-videos.json');
const covers=require('../../data/runtime/mv-public-covers.json');
const delivery=new Map(require('../../data/production-asset-delivery.json').assets.map(row=>[row.path,row]));
const restricted=new Set(require('../../scripts/udtt-private-build-assets-manifest.json').files.map(file=>file.path));
const root=path.resolve(__dirname,'../..');
const publicRoot=path.join(root,'public');
const forbidden=/[\\/](?:data[\\/]snapshot|private[\\/]|app[\\/](?:api[\\/]|chatgpt-auth)|lib[\\/]idol[\\/](?:catalog|native-storage|snapshot-fallback|http|feishu)\.)/;

function staticComponents(){
  const bundle=buildSync({stdin:{resolveDir:root,contents:[
    'export {WorkDetail} from "./components/catalog/work-detail";',
    'export {PublicAccessProvider} from "./components/public-access";',
    'export {applyReviewedWorkMetadata} from "./lib/idol/reviewed-work-metadata";',
    'export {videoId} from "./lib/idol/values";',
    'export {stageSourceKey,stageSourceMatchesUrl,stageWatchUrl} from "./lib/idol/stage-source";',
    'export {stageSupplementForWork} from "./lib/idol/supplements";',
    'export {workPlayback} from "./lib/idol/work-playback";',
  ].join('\n')},absWorkingDir:root,bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',
  loader:{'.css':'empty'},metafile:true,external:['react','react/*','react-dom','react-dom/*']});
  if(Object.keys(bundle.metafile.inputs).some(name=>forbidden.test('/'+name)))throw Error('作品组件包含非公开依赖');
  const mod={exports:{}};
  compileFunction(bundle.outputFiles[0].text,['module','exports','require'])(mod,mod.exports,require);
  return mod.exports;
}
const pick=(object,fields)=>Object.fromEntries(fields.filter(field=>Object.hasOwn(object,field)).map(field=>[field,object[field]]));
function publicStage(input,api){
  if(!input)return null;
  const stage=pick(input,['videoId','url','title','channel','kind','publishedDate','platform','reusesOriginalVideo',
    'bilibili','xMedia','sourceClass','sameSongFallback','completeness','versionMatch']);
  if(input.clip)stage.clip={...pick(input.clip,['startSeconds','endSeconds','sourceDurationSeconds']),evidence:{note:'',urls:[]}};
  if(!api.stageSourceKey(stage)||!api.stageSourceMatchesUrl(stage)||api.stageSourceKey(stage)!==api.stageSourceKey(input)){
    throw Error('舞台来源或区间不符 '+input.videoId);
  }
  return stage;
}
function inventoryRows(api){
  const themes=themeMap();
  const rows=inventory.concat(imports.map(row=>({
    recordId:row.workId,groupIds:[row.groupId],name:row.group+' · '+row.song,song:row.song,version:row.version,
    mv:{videoId:row.videoId,url:'https://www.youtube.com/watch?v='+row.videoId,
      ...pick(row,['channel','officialTitle','releaseDate','videoType'])},
  })));
  const result=[];
  for(const {recordId:id,groupIds,name,song,version,mv} of rows){
    if(id==='rec28ldfRTrLku'||mv.videoId==='Gz_yRl6703c'||/BILLIONAIRE/i.test(song))continue;
    const work=api.applyReviewedWorkMetadata({id,name,song,version,groupIds,url:mv.url??'',
      ...pick(mv,['channel','officialTitle','releaseDate','videoType']),score:null,stageScore:null,watched:'',note:'',verification:'',ratingIds:[]});
    const videoId=api.videoId(work.url);
    if(!videoId&& !mv.videoId)continue;
    if(!videoId||mv.videoId&&videoId!==mv.videoId||groupIds.length!==1)throw Error('作品信息需重新核对 '+id);
    const group=registry.find(item=>item.groupId===groupIds[0]);
    const theme=themes.find(item=>item.slug===group?.slug);
    if(!theme)throw Error('未找到作品主题 '+id);
    work.stage=publicStage(stages[id],api);
    const supplement=api.stageSupplementForWork(id);
    if(supplement)work.stageSupplement=pick(supplement,['alternatives','watchLeads','researchNote']);
    result.push({...theme,work,videoId,group:{id:group.groupId,name:group.name,memberIds:[],workIds:[id],note:'',average:null,ratedCount:0}});
  }
  return result;
}

// Only allow reviewed cover paths actually emitted by the paused WorkDetail.
// No arbitrary file route, private build copies, additional gallery or video.
function coverFile(src){
  if(!src||restricted.has(src)||src.includes('..')||
    !/^\/(?:artist|design-review\/sol15\/(?:vcha\/)?assets)\/[\w./-]+\.(?:webp|png|jpe?g|avif)$/i.test(src))return null;
  const file=path.resolve(publicRoot,'.'+src);
  if(!file.startsWith(publicRoot+path.sep)||!fs.existsSync(file))return null;
  const resolved=fs.realpathSync(file);
  return resolved.startsWith(publicRoot+path.sep)&&resolved===file?file:null;
}
function getAsset(src){
  if(!src)return {kind:'none'};
  const item=delivery.get(src),file=coverFile(src);
  const known=covers.find(cover=>cover.src===src);
  const details={src,delivery:item?.delivery??'unlisted',...(known?.sourceCrop?{sourceCrop:known.sourceCrop}:{})};
  if(file){
    const bytes=fs.readFileSync(file);
    const {width,height,type}=imageSize(bytes);
    return {...details,kind:'local',width,height,mime:'image/'+(type==='jpg'?'jpeg':type),bytes:bytes.length};
  }
  if(known?.width&&known?.height)return {...details,kind:'placeholder',width:known.width,height:known.height};
  return {...details,kind:restricted.has(src)?'restricted':'missing'};
}
function posterPlan(api,sample,view,assets){
  const {work,group,videoId}=sample;
  const data={mode:'live',works:[work],groups:[group],members:[],ratings:[]};
  const page=h(api.PublicAccessProvider,{canEdit:false},h(api.WorkDetail,{work,data,initialView:view}));
  const {document}=parseHTML(renderToStaticMarkup(page));
  const panel=document.querySelector('#work-video-panel');
  const player=panel?.querySelector('.video-stage');
  if(!player||panel.getAttribute('aria-labelledby')!==view+'-tab'||document.querySelector('iframe,audio,video')){
    throw Error('无法确认暂停状态 '+work.id+' '+view);
  }
  const stage=view==='stage'?work.stage:null;
  const id=view==='mv'?videoId:stage?.videoId??null;
  const sourceKey=stage?api.stageSourceKey(stage):id;
  const playback=api.workPlayback(work.id,id,view,work.stage);
  const provider=id?playback?.label??stage?.platform??'youtube':null;
  const intent=!id?'no-stage':provider==='bilibili'?'unavailable':provider==='x'?'external':'embed';
  const img=player.querySelector('img');
  const src=img?.getAttribute('data-src')||img?.getAttribute('src')||null;
  if(src&&!assets.has(src))assets.set(src,getAsset(src));
  return {view,id,sourceKey,provider,intent,source:stage?api.stageWatchUrl(stage):id?work.url:null,
    asset:src?assets.get(src):{kind:'none'},label:img?.getAttribute('alt')??null,reference:!!player.querySelector('.work-preview-label'),
    caption:panel.querySelector('.video-caption a')?.getAttribute('href')??null};
}
function buildPlan(){
  const api=staticComponents(),assets=new Map();
  const rows=inventoryRows(api);
  for(const sample of rows)sample.versions=['mv','stage'].map(view=>posterPlan(api,sample,view,assets));
  return {rows,assets};
}
module.exports={root,forbidden,buildPlan,coverFile,getAsset};
