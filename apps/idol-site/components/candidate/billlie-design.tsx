'use client';
import {EditorialViewer} from '@/components/editorial-film';
import {editorialViewing} from '@/lib/idol/editorial-viewing';
import {OriginalPhotoLink} from '@/components/original-photo-link';
import {ArtistWorkPreview} from '@/components/app-image-presentation';
import {ArtistInformation} from '@/components/artist-information';
import {useMemo,useState,useSyncExternalStore,type ReactNode} from 'react';
import {ArrowUpRight} from 'lucide-react';
import {ArtistTimelineHost,useArtistTimelineHostOptions} from '@/components/artist-timeline-host';
import {MemberPublicCredits} from '@/components/public-work-credits';
import {MemberCareerFacts} from '@/components/member-career-facts';
import {MemberPhysicalFacts} from '@/components/member-physical-facts';
import {PhotoLightbox} from '@/components/photo-lightbox';
import {ReliableImage,ImageRecoveryProvider,ImageRecoveryControls} from '@/components/reliable-image';
import {useArtistScroll} from '@/components/use-artist-scroll';
import {newArtistHistoryState} from '@/lib/idol/timeline/history-state';
import {useArtistPageCatalog} from '../use-artist-page-catalog';
import {routeUrl} from '@/lib/idol/journey';
import {memberDisplayName} from '@/lib/idol/member-display-name';
import {artistCollection,artistMemberUrl,artistRoute,artistRouteUrl,artistWorkScoreLabel,artistWorkUrl} from '@/lib/idol/artist-preview';
import {billlieEventReleases,harunaActivity,billlieExternalVideo} from '@/lib/idol/billlie-public-context';
import {readTimelineReturnState} from '@/lib/idol/timeline/return-state';
import {billlieStageScore} from '@/lib/idol/billlie-stage';
import {billlieCatalog} from '@/lib/idol/billlie-catalog';
import {memberWorks} from '@/lib/idol/member-works';
import {safeGroupLink} from '@/lib/idol/group-detail';
import design from '@/data/runtime/billlie-figma-catalog.json';
import type {Member,Work} from '@/lib/idol/types';
import type {CandidateContent} from '@/lib/idol/candidate/types';
import './billlie-figma-design.css';

const path='/artists/billlie';
const tabs=[['overview','首页'],['members','成员'],['works','作品'],['updates','大事']] as const;
const queues=[['all','全部'],['tonight','待看'],['rewatch','高分重温'],['unrated','看过待评分']];
function subscribe(fn:()=>void){window.addEventListener('popstate',fn);window.addEventListener('artist-location-change',fn);return()=>{window.removeEventListener('popstate',fn);window.removeEventListener('artist-location-change',fn);};}
function Picture({src,alt,priority=false}:{src?:string|null;alt:string;priority?:boolean}){return <ReliableImage src={src} alt={alt} identityKey={src||alt} priority={priority} missing={<span>图片暂缺</span>} errorFallback={<span>图片暂时无法加载</span>}/>;}
function External({href,children}:{href:string;children:ReactNode}){const safe=safeGroupLink(href);return safe?<a className="bf-button" href={safe} target="_blank" rel="noopener noreferrer">{children}<ArrowUpRight size={14}/></a>:null;}
function Title({en,children}:{en:string;children:ReactNode}){return <div className="bf-title"><h2>{en}</h2><p>{children}</p></div>;}
// A still is valid only for the exact work AND video, never for an alternate cut.
export function billlieVideoArt(work:Work,stage=false){const entry=design.works.find(row=>row.id===work.id),video=stage?entry?.stage:entry?.mv;if(!video)return null;const url=stage?work.stage?.url:work.url;if(!url)return null;try{const parsed=new URL(url);const id=parsed.hostname==='youtu.be'?parsed.pathname.slice(1):parsed.searchParams.get('v');if(id!==video.id||stage&&(work.stage?.videoId!==video.id||work.stage?.clip))return null;return video.src;}catch{return null;}}
function WorkCard({work,stage=false,returnTo}:{work:Work;stage?:boolean;returnTo:string}){const src=billlieVideoArt(work,stage),stageScore=billlieStageScore(work);return <article className="bf-work" data-work-id={work.id} data-video-kind={stage?'stage':'mv'}><a href={artistWorkUrl(work,stage,returnTo)}>{(src||stage||work.url)&&<div className="bf-video-image">{src?<Picture src={src} alt={`${work.song||work.name} ${stage?'舞台':'MV'}`}/>:<ArtistWorkPreview work={work} stage={stage}/>}</div>}<h3>{stage?work.stage?.title||work.song:work.song||work.name}</h3><p>{stage?'舞台':work.videoType||'MV'} · {(stage?work.stage?.publishedDate:work.releaseDate)?.slice(0,10)}</p><p>{stage?'舞台':'作品'}评分 {stage&&!stageScore.valid?'此版本暂无可显示的评分':artistWorkScoreLabel(stage?stageScore.score:work.score)} <ArrowUpRight size={14}/></p></a></article>;}
export default function BilllieDesign({initialSearch='',content}:{initialSearch?:string;content:CandidateContent}){
 const options=useArtistTimelineHostOptions();
 const {catalog:data,loading,error,onRetry}=useArtistPageCatalog('billlie',options);
 const url=useSyncExternalStore(subscribe,()=>window.location.href,()=>options.serverRoute??(path+initialSearch));
 const route=useMemo(()=>artistRoute(url),[url]);
 const releaseKey=new URL(url,'https://site.invalid').searchParams.get('release');
 const release=design.releases.find(row=>row.id===releaseKey);
 const baseReturn=artistRouteUrl(route,path);
 const returnTo=baseReturn+(release?(baseReturn.includes('?')?'&':'?')+'release='+encodeURIComponent(release.id):'');
 const rememberScroll=useArtistScroll(!!data,url);
 const [lightbox,setLightbox]=useState<{src:string;label:string}|null>(null);
 function navigate(patch:Partial<ReturnType<typeof artistRoute>>,nextRelease:string|null=null,replace=false){rememberScroll();let target=artistRouteUrl({...route,...patch},path);if(nextRelease)target+=(target.includes('?')?'&':'?')+'release='+encodeURIComponent(nextRelease);const nextState=newArtistHistoryState(window.history.state);delete nextState.billlieTimelineOrigin;window.history[replace?'replaceState':'pushState'](nextState,'',target);window.dispatchEvent(new Event('artist-location-change'));if(!replace)document.getElementById('artist-content')?.scrollIntoView({block:'start'});}
 const collection=useMemo(()=>data?artistCollection(data,content.groupId):null,[data,content.groupId]);
 const members=collection?.members??[],works=collection?.works??[];
 const member=members.find(row=>row.id===route.member);
 const orderedMembers=[...members].sort((a,b)=>design.members.findIndex(x=>x.id===a.id)-design.members.findIndex(x=>x.id===b.id));
 const onHome=route.section==='overview'&&!route.member&&!releaseKey;
 const catalog=billlieCatalog(design.releases,works,route.format,route.search,route.queue);
 const compact=route.format==='all'&&!!route.search.trim()&&catalog.total>0&&catalog.releases.length<=1&&catalog.mv.length<=1&&catalog.stage.length<=1;
 const [query,setQuery]=useState(route.search);
 const [previous,setPrevious]=useState({url,search:route.search});
 if(previous.url!==url){
  setPrevious({url,search:route.search});
  if(previous.search!==route.search)setQuery(route.search);
  if(lightbox)setLightbox(null);
 }
 const portrait=(m:Member)=>design.members.find(row=>row.id===m.id);
 const label=(m:Member)=>portrait(m)?.cn||memberDisplayName(m);
 const releaseTargets=Object.fromEntries(Object.entries(billlieEventReleases).flatMap(([eventId,id])=>{const item=design.releases.find(r=>r.id===id);return item?[[eventId,{id,label:`查看发行 · ${item.title}`}]]:[];}));
 function openTimelineRelease(request:{eventId:string;releaseId:string;returnTo:string},beforeLeave:()=>boolean){
  if(billlieEventReleases[request.eventId]!==request.releaseId||!releaseTargets[request.eventId])return;
  rememberScroll();if(!beforeLeave())return;
  const saved=readTimelineReturnState(window.history.state?.timelineReturn,request.returnTo);if(!saved)return;
  const base=artistRouteUrl({...route,member:null},path);const target=base+(base.includes('?')?'&':'?')+'release='+encodeURIComponent(request.releaseId);
  window.history.pushState({...newArtistHistoryState(window.history.state),billlieTimelineOrigin:saved},'',target);
  window.dispatchEvent(new Event('artist-location-change'));document.getElementById('artist-content')?.scrollIntoView({block:'start'});
 }
 const timelineOrigin=useSyncExternalStore(subscribe,()=>window.history.state?.billlieTimelineOrigin??null,()=>null);
 const releaseReturn=timelineOrigin&&typeof timelineOrigin.path==='string'?readTimelineReturnState(timelineOrigin,timelineOrigin.path):null;
 const canReturnTimeline=releaseReturn?.identity.kind==='release'&&releaseReturn.identity.targetId===release?.id;
 const timeline=<ArtistTimelineHost groupId={content.groupId} catalog={data} loading={loading} error={error} onRetry={onRetry} releaseTargets={onHome||route.section==='updates'?releaseTargets:undefined} onRelease={openTimelineRelease}/>;
 function roster(list:Member[]=orderedMembers){return <div className="bf-roster">{list.map(m=><button key={m.id} data-artist-member-trigger={m.id} onClick={()=>navigate({section:'members',member:m.id})}><span className="bf-square"><Picture src={portrait(m)?.src} alt={`${label(m)} ${m.stageName}`}/></span><strong className="member-display-name">{label(m)}</strong><small>{m.stageName}</small></button>)}</div>;}
 function releases(list=design.releases){return <div className="bf-release-grid">{list.map(r=><article key={r.id} data-design-release={r.id}><button data-artist-release={r.id} data-release-action="row" onClick={()=>navigate({section:'works',member:null},r.id)}><span className="bf-square"><Picture src={r.src} alt={`${r.title} 发行封面`}/></span><h3>{r.title}</h3><p>{r.kind} · {r.date}</p></button></article>)}</div>;}
 function memberClip(m:Member) {
  const clip=billlieExternalVideo;
  if(!(clip.memberIds as readonly string[]).includes(m.id))return null;
  const film=editorialViewing('billlie','snap-moon-sua-siyoon',clip.url);
  if(!film||film.sourceId!==clip.videoId||film.title!==clip.title||clip.recordId!==null)return null;
  return <section className="bf-section bf-panel" data-external-video={clip.videoId}>
   <h2 className="bf-heading">官方影像</h2><h3>{clip.title}</h3><p>{clip.sourceLabel} · 仅供观看</p>
   <div style={{display:'grid',gap:10,marginTop:15}}>
    <EditorialViewer film={film} className="bf-button bf-primary"/>
    <External href={clip.url}>YouTube 原片出处</External>
   </div>
  </section>;
 }
 function person(m:Member){const p=portrait(m),items=data?memberWorks(data,m.id):[];return <><section className="bf-section bf-person" data-member-layout="ordered-v1" data-member-id={m.id} data-member-module="identity"><OriginalPhotoLink className="bf-square" href={p?.originalSrc} aria-label={`放大${label(m)}的照片`} onOpen={src=>setLightbox({src,label:label(m)})}><Picture src={p?.src} alt={`${label(m)} ${m.stageName}`} priority/></OriginalPhotoLink><div className="bf-person-copy"><h1 className="member-display-name">{label(m)}</h1><h2>{m.stageName}</h2><p>Billlie</p><a className="bf-button bf-primary" href={artistMemberUrl(m.id,returnTo)}>个人记录 <ArrowUpRight size={14}/></a><button className="bf-button" onClick={()=>navigate({section:'works',member:null,format:'mv'})}>浏览团体作品</button>{(m.id===harunaActivity.memberId?harunaActivity.profile:m.profile)&&<p>{m.id===harunaActivity.memberId?harunaActivity.profile:m.profile}</p>}{m.id===harunaActivity.memberId&&<><p>活动安排：{harunaActivity.displayStatus} · 实际恢复日期未确认</p>{harunaActivity.sources.map((href,i)=><External key={href} href={href}>公告来源 {i+1}</External>)}</>}<MemberPhysicalFacts member={m}/></div></section><section className="bf-section bf-panel"><h2 className="bf-heading">成员经历</h2><MemberCareerFacts member={m} part="intro"/></section>{items.length>0&&<section className="bf-section"><h2 className="bf-heading">关联作品</h2><div className="bf-related" data-member-module="works">{items.map(item=><a key={item.work.id} data-member-work-trigger={item.work.id} href={artistWorkUrl(item.work,false,returnTo)}><h3>{item.work.song||item.work.name}</h3><p>表现 {artistWorkScoreLabel(item.performance)} · 造型 {artistWorkScoreLabel(item.styling)}</p></a>)}</div></section>}{memberClip(m)}<section className="bf-section"><h2 className="bf-heading">其他成员</h2>{roster(orderedMembers.filter(row=>row.id!==m.id))}<button className="bf-button bf-bottom" onClick={()=>navigate({section:'members',member:null})}>返回成员目录</button></section>
{data&&<MemberPublicCredits memberId={m.id} data={data} renderLink={(work,label)=><a href={artistWorkUrl(work,false,returnTo)}>{label}</a>}/>}
<MemberCareerFacts member={m} part="history"/>
<MemberCareerFacts member={m} part="sources"/>

</>;}
 const latest=design.releases[0];
 const featuredMv=works.find(work=>work.id===design.works[0]?.id&&work.url);
 return <ImageRecoveryProvider><div className="billlie-figma"><header className="bf-header"><button className="bf-logo" onClick={()=>navigate({section:'overview',member:null,format:'all'})}><img src="/artist/billlie/identity/official-mark.svg" alt="Billlie" width={67} height={44} style={{display:'inline-block',verticalAlign:'middle',width:67,height:44}}/></button><nav aria-label="Billlie 导航">{tabs.map(([key,text])=><button key={key} aria-current={route.section===key?'page':undefined} onClick={()=>navigate({section:key,member:null,format:'all'})}>{text}</button>)}</nav></header><main id="artist-content" className="bf-main">{loading?<div className="bf-section" role="status">正在打开 Billlie 档案…</div>:error?<div className="bf-section" role="alert"><p>{error}</p><button className="bf-button" onClick={onRetry??(()=>window.location.reload())}>重新加载</button></div>:!collection?<p className="bf-section">暂未找到团体资料。</p>:route.member?member?person(member):<p className="bf-section">这个成员不在本团档案中。<button onClick={()=>navigate({section:'members',member:null})}>查看成员</button></p>:releaseKey?release?<><section className="bf-section bf-release-detail"><button className="bf-square" aria-label={`放大 ${release.title} 封面`} aria-haspopup="dialog" onClick={()=>setLightbox({src:release.src,label:release.title})}><Picture src={release.src} alt={release.title} priority/></button><div><p>{release.kind} · {release.date}</p><h1>{release.title}</h1>{release.artistCredit&&release.artistCredit!=='See official title'&&<p>{release.artistCredit}</p>}{release.tracks!==null&&<p>{release.tracks}首歌曲</p>}<External href={release.source}>在音乐平台查看</External><button className="bf-button" onClick={()=>canReturnTimeline?window.history.back():navigate({section:'works',member:null})}>{canReturnTimeline?'返回时间轴原事件':'返回作品库'}</button></div></section><section className="bf-section bf-panel"><h2 className="bf-heading">其他发行</h2>{releases(design.releases.filter(row=>row.id!==release.id).slice(0,3))}</section></>:<div className="bf-section">未找到这张发行。<button className="bf-button" onClick={()=>navigate({section:'works',member:null})}>返回作品库</button></div>:<>{onHome&&<>
<section className="bf-section bf-hero">
  <div className="bf-hero-intro"><h1>BILLLIE</h1>{featuredMv&&<a className="bf-button bf-hero-mv" href={artistWorkUrl(featuredMv,false,returnTo)}><ArtistWorkPreview work={featuredMv}/><span>看 MV · {featuredMv.song||featuredMv.name}</span></a>}</div>
  <div><p>{latest.kind} · {latest.date}</p><h2>{latest.title}</h2><button className="bf-button bf-primary" data-artist-release={latest.id} data-release-action="featured" onClick={()=>navigate({section:'works',member:null,format:'all'},latest.id)}>查看发行</button></div>
  <button className="bf-square" data-artist-release={latest.id} data-release-action="cover" onClick={()=>navigate({section:'works',member:null,format:'all'},latest.id)}><Picture src={latest.src} alt={latest.title} priority/></button>
</section>
<ArtistInformation slug="billlie" catalog={data}/>
<section className="bf-section bf-crimson"><Title en="Members">成员</Title>{roster()}<button className="bf-button bf-bottom" onClick={()=>navigate({section:'members',member:null})}>成员与经历</button></section>
<section className="bf-section bf-panel"><Title en="In motion">音乐影像</Title><div className="bf-video-grid">{design.works.slice(0,2).flatMap(entry=>{const work=works.find(w=>w.id===entry.id);return work?[<WorkCard key={work.id} work={work} returnTo={returnTo}/>]:[];})}</div></section>
<section className="bf-section"><Title en="Releases">音乐发行</Title>{releases(design.releases.slice(0,3))}<button className="bf-button bf-bottom" onClick={()=>navigate({section:'works',member:null,format:'all'})}>全部作品</button></section>
<section className="bf-section"><Title en="Timeline">大事时间轴</Title>{timeline}</section>
</>}{route.section==='members'&&<><section className="bf-section"><Title en="Members">成员</Title></section><section className="bf-section bf-crimson">{roster()}</section><section className="bf-section"><h2 className="bf-heading">成员经历</h2>{timeline}</section></>}{(route.section==='works'||route.section==='records')&&<section className="bf-section bf-catalog"><Title en="Works">作品</Title><div className="bf-tabs">{[['all','全部'],['mv','MV'],['release','发行'],['stage','舞台']].map(([format,text])=><button key={format} aria-pressed={route.format===format} onClick={()=>navigate({section:'works',member:null,format})}>{text}</button>)}</div>
 <form className="bf-search" role="search" onSubmit={event=>{event.preventDefault();navigate({search:query.slice(0,200)});}}><label htmlFor="billlie-query">搜索作品</label><div><input id="billlie-query" type="search" maxLength={200} placeholder="作品名" value={query} onChange={event=>setQuery(event.target.value)}/><button className="bf-button bf-primary" type="submit">搜索</button></div></form>
 <p className="bf-count" role="status" aria-live="polite">{catalog.total} 项作品{route.search&&<> · “{route.search}” <button className="bf-clear" onClick={()=>navigate({search:''})}>清空搜索</button></>}</p>
 {route.format!=='release'&&<div className="bf-queue-tools"><div className="bf-queues" aria-label="影像记录筛选">{queues.map(([queue,text])=><button key={queue} aria-pressed={queue===route.queue} onClick={()=>navigate({queue})}>{text}</button>)}</div>{route.queue!=='all'&&route.format==='all'&&<p className="bf-queue-note">筛选仅用于 MV 和舞台。</p>}</div>}
 {catalog.total===0?<div className="bf-empty"><h3>没有找到符合条件的作品</h3><p>试试更短的作品名，或查看全部作品。</p><button className="bf-button bf-primary" onClick={()=>navigate({search:'',queue:'all',format:'all'})}>查看全部作品</button></div>:<div className={`bf-catalog-groups${compact?' bf-compact-results':''}`}>
 {catalog.mv.length>0&&<section className="bf-catalog-group bf-catalog-mv">{route.format==='all'&&<h3>音乐影像 · MV</h3>}<div className="bf-video-grid">{catalog.mv.map(work=><WorkCard key={work.id} work={work} returnTo={returnTo}/>)}</div></section>}
 {catalog.releases.length>0&&<section className="bf-catalog-group bf-catalog-releases">{route.format==='all'&&<h3>发行</h3>}{releases(catalog.releases)}</section>}
 {catalog.stage.length>0&&<section className="bf-catalog-group bf-catalog-stage">{route.format==='all'&&<h3>舞台与现场</h3>}<div className="bf-video-grid">{catalog.stage.map(work=><WorkCard key={work.id} work={work} stage returnTo={returnTo}/>)}</div></section>}
 </div>}</section>}{route.section==='updates'&&<section className="bf-section"><Title en="Timeline">大事时间轴</Title>{timeline}</section>}</>}</main><footer className="bf-footer"><strong>Billlie</strong><a href={routeUrl({nav:'groups',member:null,work:null,video:'mv'})}>成员 / 作品 / 时间轴 · 返回团体索引</a></footer>{lightbox&&<PhotoLightbox {...lightbox} onClose={()=>setLightbox(null)}/>}</div><ImageRecoveryControls/></ImageRecoveryProvider>;
}
