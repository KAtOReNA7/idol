import observations from '@/data/social-facts.json';
import type {Catalog,SocialAccount} from './types';
import type {Tables} from './catalog';
type SocialObservation={
 platform:string;
 url:string;
 subjectName:string;
 countLabel:string|null;
 observedAt:string|null;
 guard:{
  sourceFieldIds:string[];
  sourceHash:string;
  identityEvidenceGuard?:{fieldId:string;sourceValueSha256:string};
 };
};
function canonical(v:unknown):string{if(v===null||typeof v!=='object')return JSON.stringify(v)??'null';if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';return '{'+Object.keys(v as object).sort().map(k=>JSON.stringify(k)+':'+canonical((v as Record<string,unknown>)[k])).join(',')+'}';}
async function digest(v:unknown){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(v))))].map(n=>n.toString(16).padStart(2,'0')).join('');}
export function socialUrl(platform:string,value:string){try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password)return null;const hosts:Record<string,string[]>={instagram:['instagram.com','www.instagram.com'],x:['x.com','www.x.com','twitter.com','www.twitter.com'],youtube:['youtube.com','www.youtube.com'],tiktok:['tiktok.com','www.tiktok.com']};if(!hosts[platform]?.includes(u.hostname.toLowerCase()))return null;const path=u.pathname;if(platform==='instagram'&&!/^\/[\w.]+\/?$/.test(path)||platform==='x'&&!/^\/[A-Za-z0-9_]+\/?$/.test(path)||platform==='youtube'&&!/^\/(?:@[\w.-]+|channel\/UC[\w-]+|c\/[\w-]+)(?:\/videos)?\/?$/.test(path)||platform==='tiktok'&&!/^\/@[\w.]+\/?$/.test(path))return null;u.hash='';return u.href;}catch{return null;}}
export async function socialForRow(table:'groups'|'members',recordId:string,fields:Record<string,unknown>):Promise<SocialAccount[]>{
 const entries=(observations[table] as Record<string,SocialObservation[]>)[recordId]??[];const hashes=new Map<string,Promise<string>>();const cachedHash=(value:unknown)=>{const key=canonical(value);if(!hashes.has(key))hashes.set(key,digest(value));return hashes.get(key)!;};
 const result=await Promise.all(entries.map(async e=>{const url=socialUrl(e.platform,e.url);if(!url)return null;const values=Object.fromEntries(e.guard.sourceFieldIds.map((id:string)=>[id,fields[id]??null]));if(await cachedHash(values)!==e.guard.sourceHash)return null;const identity=e.guard.identityEvidenceGuard;if(identity&&await cachedHash(fields[identity.fieldId]??null)!==identity.sourceValueSha256)return null;const dated=e.observedAt&&Number.isFinite(Date.parse(e.observedAt));return {platform:e.platform,url,subjectName:e.subjectName,countLabel:dated?e.countLabel:null,observedAt:dated?e.observedAt:null} as SocialAccount;}));
 return result.filter((a):a is SocialAccount=>a!==null);
}
export async function withSocialFacts(catalog:Catalog,tables:Tables){const out={...catalog,groups:catalog.groups.map(x=>({...x})),members:catalog.members.map(x=>({...x}))};await Promise.all((['groups','members'] as const).flatMap(table=>out[table].map(async item=>{const row=tables[table].records.find(r=>r.recordId===item.id);if(row)item.social=await socialForRow(table,item.id,row.fields);})));return out;}
