'use client';
import {publicCustomArtistText} from '@/lib/idol/custom-artist-copy';
import {OriginalPhotoLink} from '@/components/original-photo-link';
import {ArtistStageDirectoryCard} from '@/components/artist-stage-directory-card';
import {ArtistInformation} from '@/components/artist-information';
import {useEffect,useMemo,useState,useSyncExternalStore} from 'react';
import {ArrowLeft,ArrowUpRight,Search,Play} from 'lucide-react';
import type {CatalogView,Member,Work} from '@/lib/idol/types';
import type {CandidateContent} from '@/lib/idol/candidate/types';
import releases from '@/data/vvup-releases.json';
import indexArtwork from '@/data/music-index-artwork.json';
import editorial from '@/data/vvup-review-editorial.json';
import supplements from '@/data/vvup-review-supplements.json';
import {approvedVideoPoster} from '@/lib/idol/approved-video-poster';
import {publicVideoPreview} from '@/lib/idol/mv-public-covers';
import {artistCollection,artistRoute,artistRouteUrl,artistWorkRows,artistWorkUrl,artistMemberUrl,type ArtistSection} from '@/lib/idol/artist-preview';
import {memberChineseName,memberDisplayName} from '@/lib/idol/member-display-name';
import {memberWorks} from '@/lib/idol/member-works';
import {useCanEdit} from '@/components/public-access';
import {artistCatalogHeaders,catalogReadWithDeadline,readCatalogBody} from '@/lib/idol/catalog-read-deadline';
import {isDisplayCatalog} from '@/lib/idol/catalog-shape';
import {routeUrl} from '@/lib/idol/journey';
import {newArtistHistoryState} from '@/lib/idol/timeline/history-state';
import {videoId} from '@/lib/idol/values';
import {ArtistTimelineHost,useArtistTimelineHostOptions} from './artist-timeline-host';
import {ArtistTimeline} from './artist-timeline';
import {stageKindLabel} from '@/lib/idol/stage-display';
import {PhotoLightbox} from './photo-lightbox';
import {ReliableImage,ImageRecoveryProvider,ImageRecoveryControls} from './reliable-image';
import {MemberPublicCredits} from '@/components/public-work-credits';
import {MemberCareerFacts} from './member-career-facts';
import {MemberPhysicalFacts} from './member-physical-facts';
import {useArtistScroll} from './use-artist-scroll';
import {useArtistNavigationScroll} from './use-artist-navigation-scroll';

const path='/artists/vvup';
const homePhoto=indexArtwork.find(group=>group.slug==='vvup')!;
const officialIds=new Set(editorial.members.filter(m=>m.roster==='official').map(m=>m.id));
type RosterMember=Pick<Member,'id'|'name'|'stageName'|'cnName'|'groupIds'>;
const publicMembers=editorial.members.map(person=>({...person,name:person.stageName,groupIds:[editorial.group.id]}));
const publicStages=editorial.works.flatMap(work=>work.stage?[{...work,stage:work.stage}]:[])
 .sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
const timelineIdentities={
 groups:[{slug:'vvup',groupId:editorial.group.id}],
 members:publicMembers,
 works:editorial.works.map(work=>({id:work.id,groupIds:[editorial.group.id]})),
};
const firstMemberLabels=Object.fromEntries(publicMembers.map(member=>[member.id,memberChineseName(member)||memberDisplayName(member)]));
const firstWorkLabels=Object.fromEntries(editorial.works.map(work=>[work.id,work.title]));
const historicalPortrait=supplements.assets.find(a=>a.kind==='member');
const sections:[ArtistSection,string][]=[['overview','首页'],['members','成员'],['works','影像'],['records','发行'],['updates','时间轴']];
const subscribe=(f:()=>void)=>{window.addEventListener('popstate',f);window.addEventListener('artist-location-change',f);return()=>{window.removeEventListener('popstate',f);window.removeEventListener('artist-location-change',f);};};
const score=(v:number|null)=>v===null?'未评分':v.toFixed(1);
function Photo({src,alt,priority=false}:{src?:string|null;alt:string;priority?:boolean}){return <ReliableImage src={src} identityKey={src??alt} alt={alt} priority={priority} missing={<div className="vu-missing">照片暂未收录</div>} errorFallback={<div className="vu-missing">图片暂时无法加载</div>}/>;}
function Chapter({title,label,onMore,primary=false}:{title:string;label?:string;onMore?:()=>void;primary?:boolean}){const Heading=primary?'h1':'h2';return <div className="vu-chapter-heading"><Heading>{title}</Heading>{onMore&&<button onClick={onMore}>{label??'查看全部'} <ArrowUpRight size={18}/></button>}</div>;}
function VideoCard({work,returnTo}:{work:Work;returnTo:string}){
 const title=work.song||work.name;
 const poster=approvedVideoPoster(work.id,videoId(work.url),'mv');
 return <article className="vu-video">
  <div className="vu-card-actions"><a className="vu-watch" href={artistWorkUrl(work,false,returnTo)}>
   <div className={poster?'vu-video-preview':'vu-video-preview vu-video-no-cover'}>
    {poster&&<Photo src={poster.src} alt={title+' · '+(work.version||work.videoType||'MV')}/>}
   </div><h3>{title}</h3>
   <span className="vu-play"><Play aria-hidden="true" size={16}/>观看与评分</span>
  </a>
   {!!(work.stage||work.stageSupplement?.alternatives.length)&&<a className="vu-stage-link" href={artistWorkUrl(work,true,returnTo)}>看舞台 <ArrowUpRight size={16}/></a>}
  </div>
  <div className="vu-video-links"><p>{[work.version||work.videoType,work.releaseDate].filter(Boolean).join(' · ')}</p><span>{score(work.score)}</span></div>
 </article>;
}

function PublicStageCard({work,returnTo}:{work:(typeof publicStages)[number];returnTo:string}) {
 const {stage}=work, poster=approvedVideoPoster(work.id,stage.videoId,'stage')?.src??publicVideoPreview(stage.url,'');
 return <article className="vu-video" data-artist-stage-card="" data-work-id={work.id}>
  <a className="stage-directory-primary" href={artistWorkUrl(work,true,returnTo)} data-member-work-trigger={'work-stage:'+work.id}>
   <div className="stage-directory-image">{poster&&<span className="artist-work-preview"><Photo src={poster} alt={work.title+' · '+stage.channel}/></span>}</div>
   <div className="stage-directory-copy"><span className="stage-directory-kind">{stageKindLabel(stage.kind)}</span><h3>{work.title}</h3>
    <p className="stage-directory-source">{stage.title}</p><p className="stage-directory-credit">{stage.channel} · <time dateTime={stage.publishedDate}>{stage.publishedDate}</time></p>
    <span className="stage-directory-action"><Play size={14} aria-hidden="true"/>观看舞台</span></div>
  </a>
  <a className="stage-directory-related" href={artistWorkUrl(work,false,returnTo)} data-member-work-trigger={'work-mv:'+work.id} aria-label={'观看《'+work.title+'》MV'}>MV <ArrowUpRight size={14}/></a>
 </article>;
}

export default function VvupArtist({content,initialSearch='',initialTimeline}:{content:CandidateContent;initialSearch?:string;initialTimeline?:unknown}){
 const host=useArtistTimelineHostOptions();
 const [attempt,setAttempt]=useState(0);
 const local=host.catalog===undefined;
 const canEdit=useCanEdit();
 // Keep scroll restoration within one continuous access period. A quick
 // owner → public → owner round trip must not revive the first result.
 const access=useMemo(()=>({canEdit}),[canEdit]);
 const request=useMemo(()=>({local,attempt,access}),[local,attempt,access]);
 const [fetched,setFetched]=useState<{request:typeof request;data:CatalogView|null;error:string}|null>(null);
 const state=host.catalog!==undefined?{data:host.catalog,error:host.error??'',loading:host.loading??false}:{
  data:fetched?.request.access===access?fetched.data:null,
  error:fetched?.request===request?fetched.error:'',loading:fetched?.request!==request,
 };
 const [lightbox,setLightbox]=useState<{src:string;label:string}|null>(null);
 const url=useSyncExternalStore(subscribe,()=>window.location.href,()=>host.serverRoute??path+initialSearch);
 const route=useMemo(()=>artistRoute(url),[url]);
 const params=new URL(url,'https://stage.invalid').searchParams;
 const releaseId=params.get('release');
 const historical=params.get('roster')==='history';
 const remember=useArtistScroll(!!state.data,url);
 const scroll=useArtistNavigationScroll(!!state.data,url);
 useEffect(()=>{
  if(!request.local)return;
  const controller=new AbortController();
  void catalogReadWithDeadline(async signal=>{
   const response=await fetch('/api/catalog?artist=vvup&shape=display-v1',{headers:artistCatalogHeaders,cache:'no-store',signal});
   if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw new Error('暂时没有连上资料库。');
   const data=await readCatalogBody(response,request.access.canEdit);
   if(!isDisplayCatalog(data))throw new Error('资料暂时没有加载完整。');
   return data;
  },controller.signal).then(data=>{if(!controller.signal.aborted)setFetched({request,data,error:''});},error=>{if(!controller.signal.aborted)setFetched({request,data:null,error:error instanceof Error?error.message:'资料读取失败。'});});
  return()=>controller.abort();
 },[request]);
 const routeHref=(next=route,history=historical)=>{
  const u=new URL(artistRouteUrl(next,path),'https://stage.invalid');
  if(history&&next.section==='members')u.searchParams.set('roster','history');
  return u.pathname+u.search;
 };
 function navigate(patch:Partial<typeof route>,replace=false,history=historical){
  remember();const href=routeHref({...route,...patch},history);
  window.history[replace?'replaceState':'pushState'](newArtistHistoryState(window.history.state),'',href);
  window.dispatchEvent(new Event('artist-location-change'));
  if(!replace)scroll(window.location.href);
 }
 const select=(section:ArtistSection)=>navigate({section,member:null,search:'',queue:'all',format:'all'},false,false);
 const collection=useMemo(()=>state.data?artistCollection(state.data,content.groupId):null,[state.data,content.groupId]);
 const publicDirectory=state.loading&&!state.data&&!state.error&&!route.member&&['members','works','updates'].includes(route.section);
 const allMembers=collection?.members??[];
 const rosterMembers:RosterMember[]=publicDirectory?publicMembers:allMembers;
 const official=editorial.members.filter(m=>officialIds.has(m.id)).map(m=>rosterMembers.find(row=>row.id===m.id)).filter((m):m is RosterMember=>!!m);
 const archive=rosterMembers.filter(m=>!officialIds.has(m.id));
 const member=allMembers.find(m=>m.id===route.member);
 const needle=route.search.trim().toLocaleLowerCase();
 const matchesMember=(m:RosterMember)=>[memberDisplayName(m),m.stageName].some(s=>s.toLocaleLowerCase().includes(needle));
 const returnTo=routeHref();
 const works=collection?.works??[];
 const related=(id:string)=>{const r=releases.entries.find(r=>r.id===id);return works.filter(w=>r?.videoIds.includes(videoId(w.url)??''));};
 const releaseHref=(id:string)=>`${path}?section=records${route.section==='records'&&route.search?'&q='+encodeURIComponent(route.search):''}&release=${encodeURIComponent(id)}`;
 const releaseList=artistRouteUrl({...route,section:'records',member:null,queue:'all',format:'all'},path);
 const shownWorks=artistWorkRows(works,route.queue,route.search).filter(w=>route.format==='stage'?!!(w.stage||w.stageSupplement?.alternatives.length):route.format==='mv'?w.videoType==='官方MV':true);
 const pendingStages=publicDirectory&&route.section==='works'&&route.format==='stage'&&route.queue==='all'
  ?publicStages.filter(work=>[work.title,work.version,work.videoType,work.officialTitle].join(' ').toLocaleLowerCase().includes(needle)):null;
 function portraitOriginal(m:Member){if(m.id===historicalPortrait?.memberId)return historicalPortrait.url;const p=content.portraits[m.id];return p?`/artist/vvup/batch-b-20261016/${p.stageName.toLowerCase()}-original.jpg`:null;}
 function roster(items:RosterMember[]){return <div className="vu-roster">{items.map(m=>{
  const withHistory=!officialIds.has(m.id)||historical;
  const memberRoute={section:'members' as const,member:m.id};
  return <a key={m.id} data-artist-member-trigger={m.id} href={routeHref({...route,...memberRoute},withHistory)} onClick={event=>{
    if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    event.preventDefault();navigate(memberRoute,false,withHistory);
  }}><span className="vu-portrait-frame"><Photo src={content.portraits[m.id]?.image??(m.id===historicalPortrait?.memberId?historicalPortrait.url:null)} alt={memberDisplayName(m)+' · 官方资料照'}/></span><strong>{memberChineseName(m)||m.stageName}</strong>{memberChineseName(m)&&memberChineseName(m)!==m.stageName&&<span>{m.stageName}</span>}{!officialIds.has(m.id)&&<small>历史成员</small>}</a>;
 })}</div>;}
 function releaseGrid(entries= releases.entries){return <div className="vu-releases">{entries.map(r=><a key={r.id} href={releaseHref(r.id)} data-artist-release-trigger={r.id}><div className="vu-cover">{r.image?<Photo src={r.image} alt={r.title+' · 发行封面'}/>:<div className="vu-cover-missing"><strong>{r.title}</strong><span>发行封面暂缺</span></div>}</div><h3>{r.title}</h3><p>{r.date||'发行日期不详'} · {r.type}</p></a>)}</div>;}
 function timeline(){
  if(route.section==='updates'&&initialTimeline&&(publicDirectory||host.timelineLoading)&&!host.timelineError){
   return <ArtistTimeline input={initialTimeline} context={timelineIdentities} showTitle={false} memberLabels={firstMemberLabels} workLabels={firstWorkLabels}/>;
  }
  return <ArtistTimelineHost groupId={content.groupId} catalog={state.data} loading={state.loading} error={state.error} onRetry={retry}/>;}
 function retry(){if(host.onRetry)host.onRetry();else setAttempt(x=>x+1);}
 function memberPage(m:Member){
  const items=state.data?memberWorks(state.data,m.id):[],original=portraitOriginal(m);
  return <><Chapter title="成员档案"/><button className="vu-back" onClick={()=>navigate({section:'members',member:null})}><ArrowLeft size={16}/>返回成员</button><section className="vu-member-detail" data-member-layout="ordered-v1" data-member-id={m.id} data-member-module="identity"><figure><Photo src={content.portraits[m.id]?.image??(m.id===historicalPortrait?.memberId?historicalPortrait.url:null)} alt={memberDisplayName(m)+' · 资料照'} priority/></figure><div><h1>{memberChineseName(m)||m.stageName}</h1>{memberChineseName(m)&&memberChineseName(m)!==m.stageName&&<p className="vu-stage-name">{m.stageName}</p>}{!officialIds.has(m.id)&&<p>历史成员 · 已结束本团活动</p>}<p>{m.country}{m.birthDate?' · '+m.birthDate:''}</p>{!officialIds.has(m.id)&&<p>2024《Ain’t Nobody》官方历史概念照 · 活动结束的独立生效日期未确认。</p>}{original&&<OriginalPhotoLink className="vu-original-action" href={original} aria-label={'查看'+memberDisplayName(m)+'原图'} onOpen={src=>setLightbox({src,label:memberDisplayName(m)+' · 官方资料图'})}>查看原图 <ArrowUpRight size={16}/></OriginalPhotoLink>}<MemberPhysicalFacts member={m}/><MemberCareerFacts member={m} part="intro"/><a className="vu-outline" href={artistMemberUrl(m.id,returnTo)}>个人档案与记录 <ArrowUpRight size={16}/></a>{original?<a href={content.portraits[m.id]?.sourceUrl??historicalPortrait?.sourceUrl} target="_blank" rel="noopener noreferrer">官方资料与图片来源 ↗</a>:<p>活动结束的独立生效日期未确认。</p>}</div></section><section><Chapter title="她的作品"/><div className="vu-videos" data-member-module="works">{items.map(item=><VideoCard key={item.work.id} work={item.work} returnTo={returnTo}/>)}</div>{!items.length&&<p className="vu-empty">尚无已关联的作品记录。</p>}</section>
{state.data&&<MemberPublicCredits memberId={m.id} data={state.data} renderLink={(work,label)=><a href={artistWorkUrl(work,false,returnTo)}>{label}</a>}/>}
<MemberCareerFacts member={m} part="history"/>
<MemberCareerFacts member={m} part="sources"/>

</>;
 }
 function releasePage(){
  const r=releases.entries.find(r=>r.id===releaseId);
  const note=publicCustomArtistText(r?.note);
  if(releaseId&&!r)return <div className="vu-empty"><h1>未找到这项发行</h1><a href={releaseList}>返回发行目录</a></div>;
  if(r)return <><h1 className="vu-record-title">{r.title}</h1><a className="vu-back" href={releaseList}><ArrowLeft size={16}/>返回发行目录</a><section className="vu-release-detail"><div className="vu-cover">{r.image?<button aria-label={'查看 '+r.title+' 封面'} onClick={()=>setLightbox({src:r.image,label:r.title+' · 发行封面'})}><Photo src={r.image} alt={r.title+' · 发行封面'} priority/></button>:<div className="vu-cover-missing"><strong>{r.title}</strong><span>发行封面暂缺</span></div>}</div><div><h2>{r.type}</h2><p>{r.date||'实际发行日期不详'}</p>{note&&<p>{note}</p>}{r.id==='4-life'&&<figure className="vu-period-mark"><img src="/artist/vvup/identity/official-mark.jpg" alt="VVUP 雪地字标" width={58} height={58} style={{display:'inline-block',verticalAlign:'middle',width:58,height:58}}/><figcaption><a href="https://web.archive.org/web/20241229091100/https://twitter.com/vvup_official" target="_blank" rel="noopener noreferrer">2024 年 12 月官方头像</a></figcaption></figure>}<a className="vu-outline" href={r.sourceUrl} target="_blank" rel="noopener noreferrer">发行来源 <ArrowUpRight size={16}/></a></div></section><section><Chapter title="相关影像"/><div className="vu-videos">{related(r.id).map(w=><VideoCard key={w.id} work={w} returnTo={releaseHref(r.id)}/>)}</div>{!related(r.id).length&&<p className="vu-empty">尚未收录对应影像。</p>}</section></>;
  const filtered=releases.entries.filter(r=>[r.title,r.date,r.type].some(v=>v.toLocaleLowerCase().includes(needle)));
  return <section><Chapter title="发行档案"/><SearchBox label="搜索发行" value={route.search} change={q=>navigate({search:q},true)}/><p className="vu-count" role="status">{filtered.length} 项发行</p>{releaseGrid(filtered)}{!filtered.length&&<EmptyResult clear={()=>navigate({search:''},true)}/>}</section>;
 }
 return <ImageRecoveryProvider><div className="vvup-artist" data-design-source="figma-802-1096"><header className="vu-header"><a className="vu-logo" href={path}>VVUP</a><nav aria-label="团体内容">{sections.map(([key,label])=><button key={key} aria-current={!route.member&&route.section===key?'page':undefined} onClick={()=>select(key)}>{label}</button>)}</nav></header>
 {!route.member&&route.section==='overview'&&<section className="vu-hero">
  <div className="vu-title"><h1>VVUP</h1><span>2024.04.01 DEBUT</span></div>
  <figure className="vu-group-photo">
   <button type="button" aria-label="查看 VVUP《Super Model》团体照原图" onClick={()=>setLightbox({src:homePhoto.image,label:'VVUP · 《Super Model》四人团体照'})}>
    <Photo alt="VVUP · 《Super Model》四人团体照" src={homePhoto.image} priority/>
   </button>
   <figcaption><a href={homePhoto.sourceUrl} target="_blank" rel="noopener noreferrer">《Super Model》发行团照 · Genie ↗</a></figcaption>
  </figure>
 </section>}
 <main id="artist-content" className={route.section==='overview'&&!route.member?'vu-home':'vu-content'}>{state.loading&&!publicDirectory&&!state.error?<p className="vu-empty" role="status">正在打开 VVUP 档案…</p>:state.error?<div className="vu-empty" role="alert"><p>{state.error}</p><button onClick={retry}>重新加载</button></div>:!collection&&!publicDirectory?<div className="vu-empty">暂未找到团体资料。</div>:route.member?(member?memberPage(member):<div className="vu-empty">未找到这位成员。<button onClick={()=>select('members')}>返回成员</button></div>):<>
 {route.section==='overview'&&<>
<ArtistInformation slug="vvup" catalog={state.data}/>
<div className="vu-acid-band"><h2>成员</h2><button onClick={()=>select('members')}>全部成员 <ArrowUpRight size={18}/></button></div>
<section className="vu-home-roster">{roster(official)}</section>
<section><Chapter title="影像" label="全部影像" onMore={()=>select('works')}/><div className="vu-videos">{works.slice(0,2).map(w=><VideoCard key={w.id} work={w} returnTo={returnTo}/>)}</div></section>
<section><Chapter title="发行作品" label="全部发行" onMore={()=>select('records')}/>{releaseGrid(releases.entries.slice(0,3))}</section>
<section><Chapter title="时间轴" label="完整时间轴" onMore={()=>select('updates')}/>{timeline()}</section>
</>}
 {route.section==='members'&&<section><Chapter title="成员档案" primary/><div className="vu-pills" aria-label="成员范围"><button aria-pressed={!historical} onClick={()=>navigate({member:null},false,false)}>官方列示成员</button><button aria-pressed={historical} onClick={()=>navigate({member:null},false,true)}>含历史成员</button></div><SearchBox label="搜索成员" value={route.search} change={q=>navigate({search:q},true)}/><p className="vu-count" role="status">{[...official,...(historical?archive:[])].filter(matchesMember).length} 份档案</p>{roster(official.filter(matchesMember))}{historical&&archive.some(matchesMember)&&<><h2 className="vu-archive-title">历史成员</h2>{roster(archive.filter(matchesMember))}</>}{![...official,...(historical?archive:[])].some(matchesMember)&&<EmptyResult clear={()=>navigate({search:''},true)}/>}<p className="vu-muted">官网列出四位成员。</p></section>}
 {route.section==='records'&&releasePage()}
 {route.section==='works'&&<section><Chapter title="作品与舞台" primary/><SearchBox label="搜索本团作品" value={route.search} change={q=>navigate({search:q},true)}/><div className="vu-pills" aria-label="播放内容">{[['all','全部影像'],['mv','MV'],['stage','可看舞台']].map(([key,label])=><button key={key} aria-pressed={route.format===key} onClick={()=>navigate({format:key})}>{label}</button>)}</div><div className="vu-pills" aria-label="观看状态">{[['all','全部记录'],['tonight','待看'],['rewatch','高分重温'],['unrated','看过待评分']].map(([key,label])=><button key={key} aria-pressed={route.queue===key} onClick={()=>navigate({queue:key})}>{label}</button>)}</div>{publicDirectory&&!pendingStages?.length?<p className="vu-count" role="status">正在读取作品记录…</p>:<>
  <p className="vu-count" role="status">{pendingStages?.length??shownWorks.length} 支影像</p>
  <div className="vu-videos">{pendingStages?pendingStages.map(w=><PublicStageCard key={w.id} work={w} returnTo={returnTo}/>):shownWorks.map(w=>route.format==='stage'?<ArtistStageDirectoryCard key={w.id} className="vu-video" work={w} returnTo={returnTo}/>:<VideoCard key={w.id} work={w} returnTo={returnTo}/>)}</div>
  {!publicDirectory&&!shownWorks.length&&<EmptyResult clear={()=>navigate({search:'',queue:'all',format:'all'})}/>}
 </>}</section>}
 {route.section==='updates'&&<section><Chapter title="时间轴" primary/>{timeline()}</section>}
 </>}</main><footer className="vu-footer"><a className="vu-logo" href={path}>VVUP</a><a href={routeUrl({nav:'groups',member:null,work:null,video:'mv'})}>团体索引 <ArrowUpRight size={16}/></a><button onClick={()=>select('updates')}>时间轴 <ArrowUpRight size={16}/></button></footer>{lightbox&&<PhotoLightbox {...lightbox} onClose={()=>setLightbox(null)}/>}</div><ImageRecoveryControls/></ImageRecoveryProvider>;
}
function SearchBox({label,value,change}:{label:string;value:string;change:(v:string)=>void}){return <label className="vu-search"><Search size={18}/><input aria-label={label} placeholder={label} value={value} onChange={e=>change(e.target.value)}/></label>;}
function EmptyResult({clear}:{clear:()=>void}){return <div className="vu-empty"><p>没有符合条件的结果。</p><button className="vu-outline" onClick={clear}>查看全部</button></div>;}
