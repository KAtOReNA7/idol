'use client';
import './identity.css';
import {useEffect,useMemo,useRef,useState} from 'react';
import {useArtistTimelineHostOptions} from '@/components/artist-timeline-host';
import {useNativeEditorialCatalog} from '@/components/use-artist-page-catalog';
import {safeArtistReturn} from '@/lib/idol/artist-navigation';
import {artistMvHref} from '@/lib/idol/artist-mv-link';
import {routeUrl} from '@/lib/idol/journey';
import {validIznaCatalog,iznaAssetResolver,iznaNativeBindings,prepareIznaDisplayData} from '@/lib/idol/izna-native';
import type {ReviewHandle,NativeServices} from '@/lib/idol/izna-runtime/host.mjs';

export default function IznaEditorial({onNativeOpen,onPresentationMount}:{onNativeOpen?:NativeServices['open'];onPresentationMount?:(root:HTMLElement)=>void|(()=>void)}={}){
 const options=useArtistTimelineHostOptions(),host=useRef<HTMLDivElement>(null);
 const {catalog,loading,error,onRetry}=useNativeEditorialCatalog('izna',options,validIznaCatalog);
 const [isHome,setIsHome]=useState(true);
 const [mountAttempt,setMountAttempt]=useState(0);
 const mount=useMemo(()=>({onPresentationMount,mountAttempt}),[onPresentationMount,mountAttempt]);
 const [notice,setNotice]=useState<{mount:typeof mount;status:string;failed:boolean}|null>(null);
 const active=notice?.mount===mount?notice:null;
 const status=active?.status??'正在打开 izna…',failed=active?.failed??false;
 const display=useMemo(()=>prepareIznaDisplayData(catalog),[catalog]);
 const bindings=useMemo(()=>iznaNativeBindings(catalog),[catalog]);
 const services=useMemo<NativeServices>(()=>({bindings,routeUrl,safeArtistReturn,
  pendingMvHref:loading&&!catalog?(workId,videoId,back)=>artistMvHref(null,display.group.id,'https://www.youtube.com/watch?v='+videoId,back,workId):undefined,
  open:onNativeOpen??((_request,context)=>{window.location.assign(context.href);return true;}),
 }),[bindings,catalog,display.group.id,loading,onNativeOpen]);
 const latest=useRef({display,services}),mounted=useRef<ReviewHandle|null>(null);
 useEffect(()=>{
  latest.current={display,services};
  mounted.current?.updateCatalog(display.publicAccounts,services);
 },[display,services]);
 useEffect(()=>{
  let cancelled=false,handle:ReviewHandle|null=null,detachPresentation:void|(()=>void);
  function release(){
   if(mounted.current===handle)mounted.current=null;
   detachPresentation?.();detachPresentation=undefined;
   handle?.destroy();handle=null;
  }
  void import('@/lib/idol/izna-runtime/host.mjs').then(async renderer=>{
   if(cancelled||!host.current)return;
   const current=latest.current;
   handle=renderer.mountIznaEditorial({host:host.current,data:current.display,resolveAsset:iznaAssetResolver,
    native:current.services,onHomeChange:setIsHome,onStatus:status=>{if(!cancelled)setNotice({mount,status,failed:false});}});
   mounted.current=handle;
   await handle.ready;
   if(!cancelled)detachPresentation=mount.onPresentationMount?.(handle.root);
  }).catch(error=>{
   if(cancelled)return;
   release();
   setNotice({mount,failed:true,status:error instanceof Error?error.message:'页面暂时无法打开。'});
  });
  return()=>{cancelled=true;release();};
 },[mount]);
 return <section data-izna-native-host="true" style={{minWidth:0}}>
  {(!isHome||failed||loading||error)&&<div style={{padding:'12px 20px',font:'14px/1.6 Arial,sans-serif',display:'flex',gap:16,flexWrap:'wrap'}}>{(!isHome||failed)&&<a href={routeUrl({nav:'groups',work:null,member:null,video:'mv'})}>← 团体索引</a>}{loading?<span role="status">正在读取手帐关联…</span>:error?<span role="alert">{error} 公开资料仍可浏览。 <button type="button" onClick={onRetry}>重新读取</button></span>:null}</div>}
  {status&&<div role="status" aria-live="polite" style={{padding:'10px 20px',font:'14px/1.6 Arial,sans-serif'}}>{status}{failed&&<> <button type="button" onClick={()=>setMountAttempt(n=>n+1)}>重新打开</button></>}</div>}
  <div ref={host}/>
 </section>;
}
