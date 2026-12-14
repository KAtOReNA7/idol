import coverRecords from '../../data/runtime/mv-public-covers.json';
import {stageVideoPreview} from './stage-video-preview.mjs';
import {videoId} from './values';
export type MvPublicCover={workId?:string;videoId:string;src:string;width:number;height:number;label:string;sourceCrop?:{x:number;y:number;width:number;height:number}};
const covers=new Map((coverRecords as MvPublicCover[]).map(row=>[row.videoId,row]));
const coverSources=new Map((coverRecords as MvPublicCover[]).map(row=>[row.src,row]));
// Keep the full delivery manifest out of the client bundle. The tests compare
// this immutable public root with the original delivery table.
const pinnedCoverRoot='https://raw.githubusercontent.com/KAtOReNA7/idol/b8eac29b77eebf12103f0f5174d41c73744a3ba3/apps/idol-site/public';
/** CSS inset() uses the image height for top/bottom and width for right/left. */
export function publicCoverViewBox(source:string|null|undefined){
 if(!source)return;
 const local=source.startsWith(pinnedCoverRoot+'/')?source.slice(pinnedCoverRoot.length):source;
 if(!local.startsWith('/artist/mv-identity-20261025/covers/'))return;
 const row=coverSources.get(local.split(/[?#]/,1)[0]);
 if(!row?.sourceCrop)return;
 const {width:w,height:h,sourceCrop:{x,y,width,height}}=row;
 if(![w,h,x,y,width,height].every(Number.isSafeInteger)||x<0||y<0||width<=0||height<=0||x+width>w||y+height>h)return;
 if(width===w&&height===h)return;
 const percent=(pixels:number,axis:number)=>Number((100*pixels/axis).toFixed(6))+'%';
 return `inset(${percent(y,h)} ${percent(w-x-width,w)} ${percent(h-y-height,h)} ${percent(x,w)})` as const;
}
/** Editorial video slots use the same exact-video cover without a rating binding. */
export function publicVideoCover(id:string|null){return id?covers.get(id)??null:null;}
export function cachedVideoPreview(id:string|null){
 if(!id)return null;
 return publicVideoCover(id)?.src??stageVideoPreview(id);
}
export function wholePreviewVideoId(url:string){
 const id=videoId(url);
 if(!id)return null;
 const location=new URL(url);
 return ['t','start','end','time_continue'].some(key=>location.searchParams.has(key))||/^#t=/.test(location.hash)?null:id;
}
export function publicVideoPreview(url:string,fallback:string){
 const id=wholePreviewVideoId(url);
 if(!id)return fallback;
 return publicVideoCover(id)?.src??(fallback||cachedVideoPreview(id)||'');
}
export function publicMvCover(workId:string,id:string|null){
 const item=id?covers.get(id):null;
 return item&&(!item.workId||item.workId===workId)?item:null;
}
