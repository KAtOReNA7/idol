import detailCovers from '../../data/mv-detail-covers.json';
import crushPosters from '../../data/stage-crush-poster-20261121.json';
import qwerPosters from '../../data/stage-qwer-poster-20261121.json';
import broadcastPosters from '../../data/stage-broadcast-posters-20261121.json';
import posters from '../../data/saymyname-video-posters.json';
import nightPosters from '../../data/night-mv-video-posters.json';
import day19Posters from '../../data/day19-mv-video-posters.json';
import nextDay19Posters from '../../data/day19-next-mv-video-posters.json';
import unisKep1erPosters from '../../data/day19-unis-kep1er-video-posters.json';
import kconStagePhotos from '../../data/day19-kcon-stage-photos.json';
import udttPosters from '../../data/udtt-video-posters.json';
import vchaPosters from '../../data/vcha-video-posters.json';
import iznaPosters from '../../data/izna-video-posters.json';
import geeniusPosters from '../../data/geenius-video-posters.json';
import spiaPosters from '../../data/spia-video-posters.json';
import tracerPosters from '../../data/tracer-video-posters.json';
import newjeansPosters from '../../data/newjeans-video-posters.json';
import vvupPosters from '../../data/vvup-video-posters.json';
import stageSelectionPosters from '../../data/stage-selection-posters-20261027.json';
import biliPosters from '../../data/stage-bilibili-posters-20261029.json';
import gnarlyPosters from '../../data/stage-gnarly-poster-20261101.json';
import type {StageVideo,Work} from './types';
import {stageSourceKey,stageSourceMatchesUrl} from './stage-source';
import {cachedVideoPreview,publicMvCover,publicCoverViewBox,wholePreviewVideoId} from './mv-public-covers';
import {videoId} from './values';
import importedWorks from '../../data/reviewed-editorial-work-imports.json';

export type VideoPoster = {
 src:string;
 label:string;
 intrinsicSize?:{width:number;height:number};
 fit?:'cover'|'contain';
 viewBox?:string;
 workReference?:boolean;
};

// SAY MY NAME entries are publisher illustrations. These retained assets
// have separate, exact-video provenance and keep their own truthful labels.
const retainedVideoPosters=[
 {"workId": "recvxyOz5X93Kc", "videoId": "fCO7f0SmrDc", "view": "mv", "src": "/artist/idle/display/media-recvxyOz5X93Kc--media-recvxyOz5X93Kc.jpg","label":"官方 MV 视频封面"},
 {"workId": "recvxyOz5XuYef", "videoId": "Jh4QFaPmdss", "view": "mv", "src": "/artist/idle/display/media-recvxyOz5XuYef--media-recvxyOz5XuYef.jpg","label":"官方 MV 视频封面"},
 {"workId": "rec28ldfRTrCjG", "videoId": "2tda_TCjz8w", "view": "mv", "src": "/artist/triples/approved-design/mv-girls-never-die.jpg","label":"官方 MV 视频封面"},
 {workId:'recvxyOz5XdFJL',videoId:'ArmDp-zijuc',view:'mv',src:'/artist/newjeans/figma-display/media-recvxyOz5XdFJL-ec9a05cc78.jpg',label:'MV 预览图（Bugs 来源）'},
 {workId:'recvxyOz5XEvYC',videoId:'7HDeem-JaSY',view:'mv',src:'/artist/idle/display/media-recvxyOz5XEvYC--media-recvxyOz5XEvYC.jpg',label:'官方 MV 视频封面'},
 {workId:'recvxyOz5XYOoF',videoId:'_ZAgIHmHLdc',view:'mv',src:'/artist/newjeans/figma-display/media-recvxyOz5XYOoF-342d3e0f6c.jpg',label:'MV 预览图（Bugs 来源）'},
 {workId:'recvxyH5pzL7oj',videoId:'RknLOnO6ZtI',view:'mv',src:'/artist/billlie/display/billlie-recvxyH5pzL7oj-mv-RknLOnO6ZtI.jpg',label:'MV 预览图'},
 {workId:'recvxyOz5XJ7W3',videoId:'HM6UpQZvbhY',view:'mv',src:'/artist/fromis9/video-posters/recvxyOz5XJ7W3-mv-HM6UpQZvbhY-bugs-original.jpg',label:'MV 预览图（Bugs 来源）'},
 {workId:'recvxyOz5XKR8M',videoId:'0LiQp7y8Wwc',view:'mv',src:'/artist/fromis9/video-posters/recvxyOz5XKR8M-mv-0LiQp7y8Wwc-bugs-original.jpg',label:'MV 预览图（Bugs 来源）'},
] as const;
// Display-only: exact persistent work + active video + view must all agree.
// Stage support is bounded to explicitly reviewed tuples; the caller also rejects clips.
export function approvedVideoPoster(workId:string,videoId:string|null,view:'mv'|'stage',target:'player'|'card'='player'):VideoPoster|null{
 if(!videoId)return null;
 const imported=view==='mv'&&importedWorks.find(row=>row.workId===workId&&row.videoId===videoId);
 if(imported)return {src:imported.poster,label:imported.version==='Official Lyric Video'?'官方歌词影像封面':'官方 MV 视频封面',fit:'contain'};
 const stageSelection=view==='stage'?[...stageSelectionPosters.entries,...gnarlyPosters.entries].find(item=>item.workId===workId&&item.videoId===videoId&&item.view===view):null;
 if(stageSelection)return {src:stageSelection.src,label:stageSelection.label,intrinsicSize:stageSelection.intrinsicSize,fit:'contain'};
 const refreshed=view==='mv'?publicMvCover(workId,videoId):null;
 if(refreshed){
  // Keep list downloads small. A replacement is bound to both IDs and
  // already excludes the black bars of the older 640 × 480 thumbnail.
  const hd=target==='player'&&detailCovers.find(r=>r.workId===workId&&r.videoId===videoId);
  if(hd)return {src:hd.src,label:refreshed.label,fit:'contain'};
  const viewBox=publicCoverViewBox(refreshed.src);
  return {src:refreshed.src,label:refreshed.label,fit:viewBox&&target==='player'?'contain':'cover',viewBox};
 }
 const vvup=vvupPosters.entries.find(item=>item.workId===workId&&item.videoId===videoId&&item.view===view);
 if(vvup)return vvup;
 const newjeans=newjeansPosters.entries.find(item=>item.workId===workId&&item.videoId===videoId&&item.view===view);
 if(newjeans)return newjeans;
 const spia=spiaPosters.entries.find(item=>item.workId===workId&&item.videoId===videoId&&item.view===view);
 if(spia)return spia;
 const tracer=tracerPosters.entries.find(item=>item.workId===workId&&item.videoId===videoId&&item.view===view);
 if(tracer)return tracer;
 const geenius=geeniusPosters.entries.find(item=>item.workId===workId&&item.videoId===videoId&&item.view===view);
 if(geenius)return geenius;
 const izna=iznaPosters.entries.find(item=>item.workId===workId&&item.videoId===videoId&&item.view===view);
 if(izna)return izna;
 const udtt=udttPosters.entries.find(item=>item.workId===workId&&item.videoId===videoId&&item.view===view);
 if(udtt)return udtt;
 const vcha=vchaPosters.entries.find(item=>item.workId===workId&&item.videoId===videoId&&item.view===view);
 if(vcha)return vcha;
 if(view==='stage')return unisKep1erPosters.entries.find(item=>item.workId===workId&&item.videoId===videoId&&item.view===view)??kconStagePhotos.entries.find(item=>item.workId===workId&&item.videoId===videoId&&item.view===view)??null;
 return posters.entries.find(item=>item.workId===workId&&item.videoId===videoId&&item.view===view)??retainedVideoPosters.find(item=>item.workId===workId&&item.videoId===videoId&&item.view===view)??nightPosters.entries.find(item=>item.workId===workId&&item.videoId===videoId&&item.view===view)??day19Posters.entries.find(item=>item.workId===workId&&item.videoId===videoId&&item.view===view)??nextDay19Posters.entries.find(item=>item.workId===workId&&item.videoId===videoId&&item.view===view)??unisKep1erPosters.entries.find(item=>item.workId===workId&&item.videoId===videoId&&item.view===view)??null;
}

const exactStagePosters=[...biliPosters.entries,...crushPosters.entries,...qwerPosters.entries,...broadcastPosters.entries];
// A post or multipart upload may contain multiple media and cover identities.
export function approvedStagePoster(workId:string,stage:StageVideo):VideoPoster|null{
 const key=stageSourceKey(stage);if(!key||!stageSourceMatchesUrl(stage))return null;
 // New multipart/interval posters must prove the complete source identity.
 const exact=exactStagePosters.find(p=>p.workId===workId&&p.videoId===stage.videoId&&p.view==='stage'&&p.sourceKey===key);
 if(exact)return {src:exact.src,label:exact.label,intrinsicSize:exact.intrinsicSize,fit:'contain'};
 if(stage.platform==='x')return null;
 if(stage.clip)return null;
 if(stage.platform!=='bilibili')return approvedVideoPoster(workId,stage.videoId,'stage');
 const entry=(stageSelectionPosters.entries as {workId:string;videoId:string;view:string;sourceKey?:string;src:string;label:string;intrinsicSize?:{width:number;height:number}}[]).find(p=>p.workId===workId&&p.view==='stage'&&p.videoId===stage.videoId&&p.sourceKey===key);
 return entry?{src:entry.src,label:entry.label,intrinsicSize:entry.intrinsicSize,fit:'contain'}:null;
}

export function workReferencePoster(work:Pick<Work,'id'|'url'>):VideoPoster|null{
 const mv=publicMvCover(work.id,videoId(work.url));
 return mv?{src:mv.src,label:'关联作品 MV 封面',fit:'contain',viewBox:publicCoverViewBox(mv.src),workReference:true}:null;
}

/** After exact editorial art, an uncut upload can use its own publisher thumbnail.
 * A bounded performance without dedicated art can only use a labelled work reference. */
export function stagePreviewFallback(work:Pick<Work,'id'|'url'>,stage:StageVideo,allowRemote=false):VideoPoster|null{
 if(!stageSourceKey(stage)||!stageSourceMatchesUrl(stage))return null;
 if(!stage.clip&&(stage.platform??'youtube')==='youtube'&&wholePreviewVideoId(stage.url)===stage.videoId){
  const src=cachedVideoPreview(stage.videoId)??(allowRemote?`https://i.ytimg.com/vi/${stage.videoId}/hqdefault.jpg`:null);
  return src?{src,label:'对应舞台视频封面',fit:'contain',viewBox:publicCoverViewBox(src)}:null;
 }
 return workReferencePoster(work);
}
