'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {useCanEdit} from '@/components/public-access';
import {udtt as introduction} from '@/data/artist-home-introductions.json';
import {artistCatalogHeaders,catalogReadWithDeadline,catalogRoleChanged,readCatalogBody} from '@/lib/idol/catalog-read-deadline';
import {routeUrl} from '@/lib/idol/journey';
import {safeArtistReturn} from '@/lib/idol/artist-navigation';
import {stageSourceKey,stageHasValidBinding} from '@/lib/idol/stage-source';
import {createUdttNative,catalogBelongs,prepareUdttNativePortrait,type NativePortraitBinding} from '@/lib/idol/udtt-native/host.mjs';
import type {CatalogView} from '@/lib/idol/types';
const production={routeUrl,safeArtistReturn,stageSourceKey,stageHasValidBinding};
type PublicWork={id:string;title:string};
/** Native artist presentation. Reads the existing catalog; edits remain in the existing owner-enforced editor. */
export default function UdttNativeDesign(){
  const canEdit=useCanEdit();
  const host=useRef<HTMLDivElement>(null);
  const [attempt,setAttempt]=useState(0);
  const request=useMemo(()=>({canEdit,attempt}),[canEdit,attempt]);
  const [result,setResult]=useState<{request:typeof request;status:string;fallback?:PublicWork[]}|null>(null);
  const current=result?.request===request?result:null;
  const status=current?.status??'正在读取 UDTT 资料…';
  const failed=!!current?.fallback;
  const publicWorks=current?.fallback??[];
  const artistReturn=failed&&typeof window!=='undefined'
    ? safeArtistReturn(window.location.pathname+window.location.search)??'/artists/udtt'
    : '/artists/udtt';
  useEffect(()=>{
    const controller=new AbortController();let mounted:ReturnType<typeof createUdttNative>|null=null;let nativePortrait:NativePortraitBinding|null=null;
    let failureMessage='暂时无法读取 UDTT 资料。';
    let fallback:PublicWork[]=[];
    void catalogReadWithDeadline(async signal=>{
      async function readCatalog(){
        const response=await fetch('/api/catalog?artist=udtt&shape=display-v1',{headers:artistCatalogHeaders,cache:'no-store',signal});
        if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw new Error('资料库暂时无法读取。');
        const catalog=await readCatalogBody(response,canEdit) as CatalogView|null;
        if(!catalog||!catalogBelongs(catalog)||catalog.scope?.type!=='artist')throw new Error('资料所属团体未能核验。');
        const groupId=catalog.scope.groupId;
        if(!signal.aborted){
          const links=catalog.works.filter(work=>!work.placeholder&&work.groupIds.includes(groupId))
            .map(work=>({id:work.id,title:work.song||work.name}));
          if(links.some(link=>typeof link.id!=='string'||typeof link.title!=='string'))throw new Error('作品资料不完整。');
          fallback=links;
          failureMessage='UDTT 图片暂时无法加载。';
        }
        return catalog;
      }
      async function readViewer(){
        const response=await fetch(canEdit?'/api/manage/editorial-assets/viewer':'/api/editorial-assets/viewer',{cache:'no-store',credentials:'same-origin',signal});
        if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw new Error('图片暂不可用。');
        const viewer:unknown=await response.json();
        const entries=viewer&&typeof viewer==='object'&&'entries' in viewer?viewer.entries:null;
        if(!Array.isArray(entries)||entries.length!==(canEdit?11:10))throw new Error('图片尚未全部发布。');
        return viewer;
      }
      const [catalog,viewer]=await Promise.allSettled([readCatalog(),readViewer()]);
      if(catalog.status==='rejected')throw catalog.reason;
      if(viewer.status==='rejected')throw viewer.reason;
      return {catalog:catalog.value,viewer:viewer.value};
    },controller.signal).then(async ({catalog,viewer})=>{
      if(controller.signal.aborted||!host.current)return;
      nativePortrait=await prepareUdttNativePortrait({catalog,viewer,production,window,publicMode:!canEdit,signal:controller.signal});
      if(controller.signal.aborted||!host.current){nativePortrait.destroy();return;}
      failureMessage='UDTT 页面暂时无法加载。';
      mounted=createUdttNative({host:host.current,catalog,viewer,production,canEdit,nativePortrait,onStatus:(message:string)=>{if(!controller.signal.aborted)setResult({request,status:message});}});
      await mounted.ready;
    }).catch(error=>{
      if(controller.signal.aborted)return;
      mounted?.destroy();
      nativePortrait?.destroy();
      setResult({request,status:error?.message===catalogRoleChanged?catalogRoleChanged:failureMessage,fallback});
    });
    return()=>{controller.abort();mounted?.destroy();nativePortrait?.destroy();};
  },[request,canEdit]);
  return <div data-udtt-native-host="true">
    <link rel="preload" as="style" href="/artist/udtt/figma-native.css"/>
    <link rel="stylesheet" href="/fonts/udtt/fonts.css"/>
    <div role="status" aria-live="polite" style={status==='UDTT · 资料已载入'?{position:'absolute',width:1,height:1,overflow:'hidden',clipPath:'inset(50%)'}:{padding:'12px 20px',font:'14px/1.6 Arial, sans-serif',background:'#f4f3eb',color:'#162c32'}}>{status}{failed&&<> <button type="button" onClick={()=>setAttempt(value=>value+1)}>重新读取</button></>}</div>
    {failed&&<section aria-label="UDTT 团体与作品" style={{padding:'20px',background:'#f4f3eb',color:'#162c32',fontFamily:'UdttNotoSansSC, sans-serif'}}>
      <h1>UDTT</h1>
      <p data-home-introduction="udtt" style={{maxWidth:'42em',lineHeight:1.8}}><span className="group-intro-label" style={{display:'block',fontWeight:600}}>团体介绍</span>{introduction.text}</p>
      {publicWorks.length>0&&<ul>{publicWorks.map(work=><li key={work.id}><a href={routeUrl({nav:'works',work:work.id,video:'mv',member:null,artistReturn})}>{work.title}</a></li>)}</ul>}
      <a href={routeUrl({nav:'works',work:null,member:null,video:'mv'})}>浏览作品库</a>
    </section>}
    <div key={canEdit?'owner':'public'} ref={host}/>
  </div>;
}
