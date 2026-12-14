import type {CatalogView} from './types';
import {isDisplayCatalog} from './catalog-shape';

// Client-side, read-only catalog requests. Never wrap save or mutation requests.
export const CATALOG_READ_TIMEOUT_MS=30000;
export const catalogAccessHeader='X-Catalog-Access';
export const catalogRoleChanged='登录状态已变化，请刷新页面后重新打开团体资料。';
// Artist views show the selected stage, while comparison candidates belong to the research data.
export const artistCatalogHeaders = {Prefer: 'omit-stage-candidates'} as const;
export async function readCatalogBody(response:Response,canEdit:boolean):Promise<unknown>{
  // Another tab can sign in or out between rendering the page and retrying.
  // A missing access header remains compatible with earlier catalog responses.
  const access=response.headers.get(catalogAccessHeader);
  if(access!=null&&access!==(canEdit?'owner':'public')){
    void response.body?.cancel().catch(()=>{});
    throw new Error(catalogRoleChanged);
  }
  return response.json().catch(()=>null);
}

export async function catalogReadWithDeadline<T>(read:(signal:AbortSignal)=>Promise<T>,signal:AbortSignal,timeoutMs=CATALOG_READ_TIMEOUT_MS):Promise<T>{
 if(signal.aborted)throw new DOMException('Catalog read cancelled','AbortError');
 const controller=new AbortController();
 let timer:ReturnType<typeof setTimeout>|undefined;
 let cancel:()=>void=()=>{};
 const stopped=new Promise<never>((_,reject)=>{
  cancel=()=>{reject(new DOMException('Catalog read cancelled','AbortError'));controller.abort();};
  signal.addEventListener('abort',cancel,{once:true});
  timer=setTimeout(()=>{reject(new Error('资料读取用时较长，请重新加载。'));controller.abort();},timeoutMs);
 });
 try{
  // Promise.race observes late rejection too; a transport ignoring abort cannot
  // keep the UI waiting or cause an unhandled rejection after cancellation.
  return await Promise.race([Promise.resolve().then(()=>{if(controller.signal.aborted)throw new DOMException('Catalog read cancelled','AbortError');return read(controller.signal);}),stopped]);
 }finally{
  clearTimeout(timer);
  signal.removeEventListener('abort',cancel);
 }
}

export async function fetchArtistCatalog(artist:string, requestSignal:AbortSignal, canEdit:boolean):Promise<CatalogView>{
  const query = new URLSearchParams({artist, shape: 'display-v1'});
  const response = await fetch('/api/catalog?' + query, {cache: 'no-store', signal: requestSignal, headers: artistCatalogHeaders});
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
   throw new Error('暂时没有连上你的资料库，请重试。');
  }
  const catalog = await readCatalogBody(response,canEdit);
  if (!isDisplayCatalog(catalog)) {
   throw new Error('资料暂时没有加载完整，请重试。');
  }
  return catalog;
}

// Older standalone previews run outside the shared React reader.
export function readArtistCatalog(artist:string,signal:AbortSignal,canEdit=false):Promise<CatalogView>{
  return catalogReadWithDeadline(requestSignal=>fetchArtistCatalog(artist,requestSignal,canEdit),signal);
}
