'use client';

import {useEffect,useMemo,useState} from 'react';
import {useCanEdit} from '@/components/public-access';
import {artistCatalogHeaders,catalogReadWithDeadline,fetchArtistCatalog,readCatalogBody} from '../lib/idol/catalog-read-deadline';
import {isDisplayCatalog} from '../lib/idol/catalog-shape';
import type {CatalogView} from '../lib/idol/types';
import type {ArtistTimelineHostOptions} from './artist-timeline-host';
import type {SevenSlug} from './seven-redesign/catalog';

type ArchiveSlug='madein'|'cherrybullet'|'everglow'|'fromis9'|'izone'|'weeekly'|'rocketpunch'|'idle'|'billlie';
type Host=Pick<ArtistTimelineHostOptions,'catalog'|'error'|'loading'|'onRetry'>;
type Artist=ArchiveSlug|SevenSlug;
const archiveCopy={offline:'暂时没有连上资料库。',incomplete:'资料暂时没有加载完整。'};
const billlieCopy={...archiveCopy,offline:'暂时没有连上你的资料库。'};
const sevenCopy={offline:'资料库暂未连接，请重试。',incomplete:'资料未加载完整。'};
const score=(value:unknown)=>value===null || (typeof value==='number' && Number.isFinite(value));

function validRecords(value:unknown,showScores:boolean,showRoster:boolean):value is CatalogView {
  if(!isDisplayCatalog(value))return false;
  // These pages format names and scores directly. Other archives only read the links.
  if(showRoster && value.members.some(member=>typeof member.stageName!=='string'
    || (member.cnName!=null && typeof member.cnName!=='string')))return false;
  if(showScores && value.works.some(work=>!score(work.score) || !score(work.stageScore)
    || typeof (work.song||work.name)!=='string'
    || (work.releaseDate!=null && typeof work.releaseDate!=='string')
    || (work.stageSupplement!=null && !Array.isArray(work.stageSupplement.alternatives))))return false;
  if(showRoster && value.personalMvRatings?.entries.some(row=>!score(row.score)||!score(row.stylingScore)))return false;
  return true;
}

type Reader=(signal:AbortSignal,canEdit:boolean)=>Promise<CatalogView>;

function requestCatalog(slug:string,signal:AbortSignal){
  const query=new URLSearchParams({artist:slug,shape:'display-v1'});
  return fetch('/api/catalog?'+query,{headers:artistCatalogHeaders,cache:'no-store',signal});
}

// Pass a module-level or memoized reader. A different reader starts a fresh request.
export function useCatalogRequest(host:Host,read:Reader,offline:string){
  const [attempt,setAttempt]=useState(0);
  const canEdit=useCanEdit();
  const local=host.catalog===undefined;
  const request=useMemo(()=>({
    read:(signal:AbortSignal)=>read(signal,canEdit),local,attempt,
  }),[read,canEdit,local,attempt]);
  const [result,setResult]=useState<{request:typeof request;catalog:CatalogView|null;error:string}|null>(null);

  useEffect(()=>{
    if(!request.local)return;
    const controller=new AbortController();
    void catalogReadWithDeadline(request.read,controller.signal).then(catalog=>{
      if(!controller.signal.aborted)setResult({request,catalog,error:''});
    },error=>{
      if(!controller.signal.aborted)setResult({request,catalog:null,error:error instanceof Error?error.message:offline});
    });
    return()=>controller.abort();
  },[request,offline]);

  // Supplied null means the host owns the current read or error. A later local
  // request must never reuse a previous result, even for the same artist.
  if(host.catalog!==undefined)return {
    catalog:host.catalog,loading:host.loading??false,error:host.error??'',onRetry:host.onRetry,
  };
  const current=result?.request===request?result:null;
  return {
    catalog:current?.catalog??null,loading:!current,error:current?.error??'',
    onRetry:host.onRetry??(()=>setAttempt(n=>n+1)),
  };
}

export function useArtistPageCatalog(slug:Artist,host:Host,layout:'archive'|'seven'='archive'){
  const seven=layout==='seven';
  const copy=seven?sevenCopy:(slug==='billlie'||slug==='madein')?billlieCopy:archiveCopy;
  const read=useMemo<Reader>(()=>async (signal,canEdit)=>{
    const response=await requestCatalog(slug,signal).catch(()=>null);
    if(!response?.ok)throw new Error(copy.offline);
    if(!response.headers.get('content-type')?.includes('application/json'))throw new Error(copy.incomplete);
    const data=await readCatalogBody(response,canEdit);
    if(!validRecords(data,seven||slug==='idle',seven))throw new Error(copy.incomplete);
    return data;
  },[slug,seven,copy]);
  return useCatalogRequest(host,read,copy.offline);
}

type CollectionSlug='babymonster'|'xg'|'aespa'|'kissoflife'|'stayc'|'nmixx'|'hearts2hearts'
  |'kiiikiii'|'itzy'|'lesserafim'|'saymyname'|'katseye';

// These directories keep their own filters, open photos and navigation state.
// The host may supply loading or error independently of the catalog itself.
export function useArtistCollectionCatalog(slug:CollectionSlug,host:Host){
  const read=useMemo<Reader>(()=>(signal,canEdit)=>fetchArtistCatalog(slug,signal,canEdit),[slug]);
  const {catalog,loading,error,onRetry}=useCatalogRequest(host,read,'暂时没有连上你的资料库，请重试。');
  return {data:catalog,loading:host.loading??loading,error:host.error??error,retry:()=>onRetry?.()};
}

// These six designs render from the same display shape. Their own controls
// still decide whether to retry the request or reload the whole document.
export function useCandidateCatalog(slug:string,host:Host){
  const offline=slug==='badvillain'?'资料库暂时无法读取。'
    :slug==='newjeans'?'资料暂时无法读取。':billlieCopy.offline;
  const read=useMemo<Reader>(()=>async (signal,canEdit)=>{
    const response=await requestCatalog(slug,signal).catch(()=>null);
    if(!response?.ok||!response.headers.get('content-type')?.includes('application/json'))throw new Error(offline);
    const data=await readCatalogBody(response,canEdit);
    if(!isDisplayCatalog(data))throw new Error(archiveCopy.incomplete);
    return data;
  },[slug,offline]);
  const {catalog,loading,error,onRetry}=useCatalogRequest(host,read,offline);
  return {data:catalog,loading,error,onRetry};
}

// These two editorial renderers keep their own exact group and video checks.
export function useNativeEditorialCatalog(
  slug:'ifeye'|'izna',host:Host,valid:(value:unknown)=>value is CatalogView,
){
  const offline='暂时无法读取手帐记录。';
  const read=useMemo<Reader>(()=>async (signal,canEdit)=>{
    const query=new URLSearchParams({artist:slug,shape:'display-v1'});
    const response=await fetch('/api/catalog?'+query,{
      headers:artistCatalogHeaders,cache:'no-store',credentials:'same-origin',signal,
    });
    if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw new Error(offline);
    const data=await readCatalogBody(response,canEdit);
    if(!valid(data))throw new Error('暂时无法读取此版本的记录。');
    return data;
  },[slug,valid]);
  const current=useCatalogRequest(host,read,offline);
  if(host.catalog!=null&&!valid(host.catalog)){
    return {...current,catalog:null,error:current.error||'暂时无法读取本团记录。'};
  }
  return current;
}

type RecordSlug='adya'|'bewave'|'candyshop'|'geenius'|'oddyouth'|'spia'|'tracer'|'witchx'|'youngposse';
type ScopedSlug='atheart'|'hitgs'|'vcha';

// These pages render public information independently of the visitor's records.
// The final three require a catalog scoped to their exact editorial group ID.
export function useArtistRecords(...args:[RecordSlug,Host]|[ScopedSlug,Host,string]){
  const [slug,host,groupId]=args;
  const scoped=args.length===3;
  const offline=scoped?'资料库暂时无法读取。':'记录暂时无法读取';
  const read=useMemo<Reader>(()=>async (signal,canEdit)=>{
    const response=await requestCatalog(slug,signal);
    if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw new Error(offline);
    const data=await readCatalogBody(response,canEdit);
    if(!isDisplayCatalog(data))throw new Error(scoped?'暂时无法读取本团记录。':'记录尚未加载完整');
    if(scoped&&(!groupId||data.scope?.type!=='artist'||data.scope.groupId!==groupId||
       data.groups.filter(group=>group.id===groupId).length!==1))throw new Error('暂时无法读取本团记录。');
    return data;
  },[slug,scoped,groupId,offline]);
  const {catalog,loading,error,onRetry}=useCatalogRequest(host,read,offline);
  return {
    data:catalog,
    loading:scoped?host.loading??loading:loading,
    error:scoped?host.error??error:error,
    retry:()=>onRetry?.(),
  };
}
