export function asText(v:unknown):string{if(v===null||v===undefined)return '';if(typeof v==='string')return v;if(typeof v==='number')return String(v);if(Array.isArray(v))return v.map(asText).join('');if(typeof v==='object'){const o=v as Record<string,unknown>;return asText(o.text??o.name??o.link??o.url??o.value??'');}return '';}
export function asNumber(v:unknown):number|null{const t=asText(v).trim();if(!t)return null;const n=Number(t);return Number.isFinite(n)?n:null;}
export function asIds(v:unknown):string[]{if(!v)return [];if(typeof v==='string')return /^rec[A-Za-z0-9]+$/.test(v)?[v]:[];if(Array.isArray(v))return v.flatMap(asIds);if(typeof v==='object'){const o=v as Record<string,unknown>;return asIds(o.recordIds??o.record_ids??o.recordId??o.record_id??o.link_record_ids??[]);}return [];}
export function asUrl(v:unknown):string{if(Array.isArray(v))return v.map(asUrl).find(Boolean)??'';const t=typeof v==='object'&&v&&!Array.isArray(v)?String((v as Record<string,unknown>).link??(v as Record<string,unknown>).url??''):asText(v);try{const u=new URL(t);return u.protocol==='https:'||u.protocol==='http:'?u.href:'';}catch{return '';}}
// Keep an unknown external source distinct from two different YouTube IDs.
// Time offsets and range validation belong to the selected stage/clip.
const conflictingIds=Symbol('conflicting YouTube IDs');
const youtubeId=/^[A-Za-z0-9_-]{11}$/;
function youtubeIdentity(value:string){
 let url:URL;
 try{url=new URL(value);}catch{return null;}
 const short=url.hostname==='youtu.be';
 if(!short&&!['youtube.com','www.youtube.com','m.youtube.com'].includes(url.hostname))return null;
 const pathId=short?url.pathname.slice(1):url.pathname.match(/^\/(?:shorts|embed)\/([^/]+)/)?.[1];
 const queryIds=url.searchParams.getAll('v');
 // Compare the actual path segment even when it was percent-encoded. Keep
 // legacy URL recognition below unchanged for links with no conflicting ID.
 let pathClaim=short?pathId?.replace(/\/$/,''):pathId;
 if(pathClaim?.includes('%')){
  try{pathClaim=decodeURIComponent(pathClaim);}catch{pathClaim=undefined;}
 }
 let known=pathClaim&&youtubeId.test(pathClaim)?pathClaim:null;
 for(const queryId of queryIds){
  if(!youtubeId.test(queryId))continue;
  if(known&&queryId!==known)return conflictingIds;
  known=queryId;
 }
 const id=short?pathId:queryIds[0]??pathId;
 return id&&youtubeId.test(id)?id:null;
}
export function videoId(value:string):string|null{
 const id=youtubeIdentity(value);
 return id===conflictingIds?null:id;
}
export function hasConflictingVideoIds(value:string){return youtubeIdentity(value)===conflictingIds;}

// Plain-text editors retain hyperlink targets, matching the legacy GET view.
// Display text remains asText; untouched raw segments stay in storage.
export function asEditableText(v:unknown):string{if(Array.isArray(v))return v.map(asEditableText).join('');if(v&&typeof v==='object'){const o=v as Record<string,unknown>;if(o.type==='url'&&typeof o.link==='string')return o.link;}return asText(v);}
