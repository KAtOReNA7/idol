import manifest from '../../data/mv-public-media.json';
import previews from '../../data/mv-portrait-previews.json';
import {videoId} from './values';
import {publicCustomArtistText} from './custom-artist-copy';
import type {Work} from './types';

export * from './mv-public-covers';
export type MvPublicPortrait={workId:string;videoId:string;memberId:string;src:string;originalSrc?:string;width:number;height:number;label:string;sourceUrl:string;photoKind?:'concept_photo'|'jacket_photo'|'portrait_photo';photoSetId?:string;objectPosition?:string;sourceCrop?:{x:number;y:number;width:number;height:number}};
const graduationOriginals = '/artist/mv-identity-batch-t-20261027/identities/qwer-';
const graduationCards = new Map([
 [graduationOriginals + 'e59760baf9ac15.jpg', 'chodan'],
 [graduationOriginals + 'ac3d7ced3fd1c3.jpg', 'magenta'],
 [graduationOriginals + '8a2f108b3959a8.jpg', 'hina'],
 [graduationOriginals + '1f0cd33d343abd.jpg', 'siyeon'],
]);
const fullFramePreviews:Record<string,string|number[]>=previews;
/** Resolve only the thumbnail. Crops, sources, and the lightbox use original coordinates and URLs. */
export function publicPortraitCard(src:string):{src:string;label?:string}|null {
 const member = graduationCards.get(src);
 if(member)return {src:'/artist/recognition-editions/qwer/ceremony-graduation-'+member+'.card.webp',label:'CEREMONY · Graduation 概念照 · 认人参考'};
 if(!Object.hasOwn(fullFramePreviews,src))return null;
 const target=fullFramePreviews[src];
 return {src:typeof target==='string'?target:'/artist/portrait-previews/'+src.slice(src.lastIndexOf('/')+1)+'.webp'};
}
const portraits=new Map((manifest.portraits as MvPublicPortrait[]).map(row=>[[row.workId,row.videoId,row.memberId].join(':'),{...row,label:publicCustomArtistText(row.label)}]));
export function publicMvPortrait(work:Pick<Work,'id'|'url'>,memberId:string){
 const id=videoId(work.url);
 return id?portraits.get([work.id,id,memberId].join(':'))??null:null;
}
