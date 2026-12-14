'use client';
import {OriginalPhotoLink} from '@/components/original-photo-link';
import {ArtistInformation} from '@/components/artist-information';
import {ArtistWorkPreview} from '@/components/app-image-presentation';

import {useMemo,useState,useSyncExternalStore,type ReactNode,type CSSProperties} from 'react';
import {ArtistTimelineHost,useArtistTimelineHostOptions} from '@/components/artist-timeline-host';
import {MemberPublicCredits} from '@/components/public-work-credits';
import {MemberCareerFacts} from '@/components/member-career-facts';
import {MemberPhysicalFacts} from '@/components/member-physical-facts';
import {PhotoLightbox} from '@/components/photo-lightbox';
import {ReliableImage,ImageRecoveryProvider,ImageRecoveryControls} from '@/components/reliable-image';
import {useArtistScroll} from '@/components/use-artist-scroll';
import {newArtistHistoryState} from '@/lib/idol/timeline/history-state';
import {useCandidateCatalog} from '@/components/use-artist-page-catalog';
import {routeUrl} from '@/lib/idol/journey';
import {candidatePortrait} from '@/lib/idol/candidate/portrait';
import {memberChineseName,memberDisplayName} from '@/lib/idol/member-display-name';
import {memberAffiliationLabel,historicalRosterMembers} from '@/lib/idol/member-affiliation';
import {artistCollection,artistMemberUrl,artistWorkRows,artistWorkScoreLabel,artistWorkUrl} from '@/lib/idol/artist-preview';
import {memberWorks} from '@/lib/idol/member-works';
import {safeGroupLink} from '@/lib/idol/group-detail';
import {kep1erEditorialReleases,kep1erMemberEditionCovers,type Kep1erEditorialRelease} from '@/lib/idol/kep1er-editorial';
import type {Member,Work} from '@/lib/idol/types';
import type {CandidateContent} from '@/lib/idol/candidate/types';
import {NativeControl,ResponsiveArt,ResponsiveStretch,type ArtVariants} from './kep1er-native-art';
import './kep1er-figma-design.css';
import {NativeRectClip,nativeRectClipNodes} from './kep1er-native-rect-clip';

import {reviewArtistRoute as artistRoute, artistExperienceRouteUrl as artistRouteUrl, productionReturn} from '@/lib/idol/design-review/artist-route';

const tabs=[['overview','首页'],['members','成员'],['works','作品与影像'],['updates','时间轴']] as const;
const queues=[['all','全部作品'],['tonight','待看'],['rewatch','高分重温'],['unrated','看过待评分']] as const;
const portraitOrder=['recvxyICzHSB1r','recvxyICzHvcNv','recvxyICzHCOwh','recvxyICzHkiWq','recvxyICzHOon2','recvxyICzHvPnL','rec28ldbniBgam','rec28ldbniBgvC','recvxyICzHHBnl'];
const knownNames:Record<string,string>={recvxyICzHSB1r:'崔有真',recvxyICzHvcNv:'沈小婷',recvxyICzHCOwh:'金采炫',recvxyICzHkiWq:'金多娟',recvxyICzHOon2:'江崎光',recvxyICzHvPnL:'休宁巴伊叶',rec28ldbniBgam:'坂本舞白',rec28ldbniBgvC:'姜睿序',recvxyICzHHBnl:'徐永恩'};
function subscribeViewport(listener:()=>void){window.addEventListener('resize',listener);const observer=new ResizeObserver(listener);observer.observe(document.documentElement);return()=>{window.removeEventListener('resize',listener);observer.disconnect();};}
function subscribe(listener:()=>void){window.addEventListener('popstate',listener);window.addEventListener('artist-location-change',listener);return()=>{window.removeEventListener('popstate',listener);window.removeEventListener('artist-location-change',listener);};}
function Picture({src,alt,priority=false}:{src?:string|null;alt:string;priority?:boolean}){return <ReliableImage src={src} alt={alt} identityKey={src||alt} priority={priority} missing={<span className="kf-image-state">照片暂缺</span>} errorFallback={<span className="kf-image-state">图片暂时无法加载</span>}/>;}
function Heading({eyebrow,children,art}:{eyebrow:string;children:ReactNode;art?:ArtVariants}){return <header className="kf-page-heading"><p className="kf-italic">{art?<ResponsiveArt nodes={art} label={eyebrow}/>:eyebrow}</p><h1>{children}</h1><ResponsiveStretch className="kf-heading-rule" nodes={{compact:'663:8662',phone:'663:3561',desktop:'663:4407'}}/></header>;}
function SectionTitle({title,note,art,noteArt}:{title:string;note?:string;art?:ArtVariants;noteArt?:ArtVariants}){return <div className="kf-section-title"><h2>{art?<ResponsiveArt nodes={art} label={title}/>:title}</h2>{note&&<p className="kf-italic">{noteArt?<ResponsiveArt nodes={noteArt} label={note}/>:note}</p>}</div>;}
function Source({href,children}:{href?:string|null;children:ReactNode}){const safe=safeGroupLink(href??undefined);return safe?<a href={safe} target="_blank" rel="noopener noreferrer">{children}</a>:null;}
function dateLabel(value:string|undefined){return value?.replaceAll('-','.')||'';}
function orderedMembers(list:Member[]){return [...list].sort((a,b)=>{const ai=portraitOrder.indexOf(a.id),bi=portraitOrder.indexOf(b.id);return (ai<0?999:ai)-(bi<0?999:bi)||a.id.localeCompare(b.id);});}
/** Eligibility follows the existing work relationship; artwork is never a video poster. */
export function kep1erFilteredWorks(works:Work[],queue:string,search:string,format:string){return artistWorkRows(works,queue,search).filter(work=>format==='stage'?!!(work.stage||work.stageSupplement?.alternatives.length):format==='mv'?!!work.url:true);}

export default function Kep1erDesignReview({initialSearch='',content,basePath='/design-review/kep1er'}:{initialSearch?:string;content:CandidateContent;basePath?:'/artists/kep1er'|'/design-review/kep1er'}){
 const options=useArtistTimelineHostOptions();
 const viewport=useSyncExternalStore(subscribeViewport,()=>Math.min(document.documentElement.clientWidth,2560),()=>null);
 const state=useCandidateCatalog('kep1er',options);
 const url=useSyncExternalStore(subscribe,()=>window.location.href,()=>options.serverRoute??(basePath+initialSearch));
 const route=useMemo(()=>artistRoute(url),[url]);
 const returnTo=productionReturn(artistRouteUrl(route,basePath));
 const rememberScroll=useArtistScroll(!!state.data,url);
 const [lightbox,setLightbox]=useState<{src:string;label:string}|null>(null);
 const [menuOpen,setMenuOpen]=useState(false);
 function navigate(patch:Partial<ReturnType<typeof artistRoute>>,replace=false){rememberScroll();setMenuOpen(false);window.history[replace?'replaceState':'pushState'](newArtistHistoryState(window.history.state),'',artistRouteUrl({...route,...patch},basePath));window.dispatchEvent(new Event('artist-location-change'));if(!replace)document.getElementById('artist-content')?.scrollIntoView({block:'start'});}
 const home=()=>navigate({section:'overview',member:null,search:'',queue:'all',format:'all',roster:undefined,timeline:null});
 const collection=useMemo(()=>state.data?artistCollection(state.data,content.groupId):null,[state.data,content.groupId]);
 const allMembers=orderedMembers(state.data?historicalRosterMembers(state.data.members,content.groupId,true):[]);
 const currentMembers=allMembers.filter(member=>member.groupIds.includes(content.groupId));
 const formerMembers=allMembers.filter(member=>!member.groupIds.includes(content.groupId)&&(member.formerGroupIds??[]).includes(content.groupId));
 const member=allMembers.find(item=>item.id===route.member);
 const works=collection?.works??[];
 const rows=kep1erFilteredWorks(works,route.queue,route.search,route.format);
 const shootingStar=works.find(work=>work.id==='recvxyOz5XcICu');
 const coveredReleases=kep1erEditorialReleases.filter(release=>release.cover);
 const libraryReleases=[...coveredReleases].sort((a,b)=>['kep1going-on-cover','crack-code-cover','bubble-gum-cover'].indexOf(a.cover!.assetKey)-['kep1going-on-cover','crack-code-cover','bubble-gum-cover'].indexOf(b.cover!.assetKey));
 const selectedRelease=coveredReleases.find(release=>release.releaseKey==='kep1er:crack-code:music_release')??coveredReleases.at(-1);
 const onHome=!route.member&&route.section==='overview';
 const logoArt:ArtVariants=onHome?{compact:'663:8484',phone:'663:8076',desktop:'663:4371'}:route.member?{compact:'663:8647',phone:'663:8647',desktop:'663:4482'}:route.section==='updates'?{phone:'663:8866',desktop:'663:5240'}:route.section==='works'||route.section==='records'?{phone:rows.length?'663:3725':'771:1097',desktop:'663:4577'}:{phone:'663:3533',desktop:'663:4371'};
 const footerArt:ArtVariants=onHome?{compact:'663:8632',phone:'663:8224',desktop:'663:8055',wide:'663:7181'}:route.member?{phone:'663:8719',desktop:'663:4562'}:route.section==='updates'?{phone:'663:8992',desktop:'663:5340'}:route.section==='works'||route.section==='records'?{phone:rows.length?'663:4048':'771:1182',desktop:'663:4892'}:{phone:'663:3621',desktop:'663:4467'};
 const footerControl:ArtVariants=onHome?{compact:'663:8639',phone:'663:8231',desktop:'663:8062',wide:'663:7188'}:route.member?{phone:'663:8726',desktop:'663:4569'}:route.section==='updates'?{phone:'663:8999',desktop:'663:5347'}:route.section==='works'||route.section==='records'?{phone:rows.length?'663:4055':'771:1189',desktop:'663:4899'}:{phone:'663:3628',desktop:'663:4474'};
 const backgroundArt:ArtVariants=onHome?{compact:'663:8476',phone:'663:8068',desktop:'663:7874',wide:'663:7000'}:route.member?{phone:'663:8645',desktop:'663:4480'}:route.section==='updates'?{phone:'663:8863',desktop:'663:5237'}:route.section==='works'||route.section==='records'?{phone:rows.length?'663:3723':'771:1095',desktop:'663:4575'}:{phone:route.roster==='history'?'663:6329':'663:3531',desktop:'663:4369'};
 const phoneMenuNode=onHome?'663:8087':route.member?'663:8658':route.section==='updates'?'663:8877':route.section==='works'||route.section==='records'?(rows.length?'663:3736':'771:1108'):route.roster==='history'?'663:6342':'663:3544';
 const name=(m:Member)=>memberChineseName(m)||knownNames[m.id]||memberDisplayName(m);
 const portrait=(m:Member)=>candidatePortrait(m,content.portraits);
 const goMembers=()=>navigate({section:'members',member:null});
 const goLibrary=()=>navigate({section:'works',member:null,format:'all'});
 const goTimeline=()=>navigate({section:'updates',member:null});
 const timeline=<ArtistTimelineHost groupId={content.groupId} catalog={state.data} loading={state.loading} error={state.error} onRetry={options.onRetry}/>;
 function memberCard(m:Member,index:number){const p=portrait(m);return <button type="button" className={`kf-member-card${!onHome&&m.id==='recvxyICzHvPnL'?' kf-has-native-control':''}`} key={m.id} data-artist-member-trigger={m.id} onClick={()=>navigate({section:'members',member:m.id,roster:m.groupIds.includes(content.groupId)?undefined:'history'})}>{!onHome&&m.id==='recvxyICzHvPnL'&&<NativeControl nodes={{phone:'663:3607',desktop:'663:4453'}}/>}<span className="kf-portrait"><NativeRectClip nodes={nativeRectClipNodes(onHome?'home':route.roster==='history'?'history':'members',index+(onHome?2:0))}><Picture src={p?.image} alt={`${name(m)} ${m.stageName} ${p?.official?'资料照':'档案照片'}`}/></NativeRectClip></span><strong className="member-display-name">{name(m)}</strong><small>{m.stageName}</small>{!m.groupIds.includes(content.groupId)&&<span className="kf-affiliation">{memberAffiliationLabel(m,content.groupId)}</span>}</button>;}
 function releaseCard(release:Kep1erEditorialRelease,index:number){const source=release.cover?.sourceUrl??release.sources[0]?.url;return <article key={release.releaseKey} className="kf-release-card kf-has-native-control" data-editorial-release={release.releaseKey}>{!onHome&&index<3&&<NativeControl nodes={{phone:['663:3799','663:3808','663:3817'][index],desktop:['663:4643','663:4652','663:4661'][index]}}/>}<Source href={source}><span className="kf-cover"><NativeRectClip nodes={nativeRectClipNodes(onHome?'home':'library',index+(onHome?8:0))}><Picture src={release.cover?.image} alt={`${release.title} 发行封面`}/></NativeRectClip></span><time>{dateLabel(release.eventDate?.value)}</time><h3>{release.title}</h3></Source></article>;}
 function workRow(work: Work) {
  const hasStage = Boolean(work.stage || work.stageSupplement?.alternatives.length);
  const showStage = route.format === 'stage' || !work.url;
  if (showStage && !hasStage) return null;
  const title = work.song || work.name;
  const kind = showStage ? '舞台' : 'MV';
  const date = showStage ? work.stage?.publishedDate : work.releaseDate;
  return <article className="kf-work-row" key={work.id} data-work-id={work.id}>
   <a className="kf-work-main" href={artistWorkUrl(work,showStage,returnTo)} aria-label={`${title} · ${kind}`}>
    <span className="kf-work-photo"><ArtistWorkPreview work={work} stage={showStage}/></span>
    <div className="kf-work-title">
     {date&&<time dateTime={date}>{showStage?'视频发布 ':''}{dateLabel(date)}</time>}
     <h3>{title}</h3>
     <span className="kf-work-kind">{kind} <span aria-hidden="true">→</span></span>
    </div>
   </a>
   {!showStage && hasStage && route.format !== 'mv' && <a className="kf-work-stage" href={artistWorkUrl(work,true,returnTo)} aria-label={`${title} · 舞台`}>舞台 <span aria-hidden="true">→</span></a>}
  </article>;
 }
 function person(m:Member){const p=portrait(m);
 const original=p?.image.replace(/^(\/artist\/kep1er\/batch-c-20261016\/[^/]+)\.display\.webp$/, '$1.original.jpg');
 const items=state.data?memberWorks(state.data,m.id):[],editions=kep1erMemberEditionCovers.filter(asset=>asset.memberId===m.id),currentGroups=m.groupIds.map(id=>state.data?.groups.find(group=>group.id===id)?.name).filter(Boolean);return <><button type="button" className="kf-button kf-back kf-has-native-control" onClick={goMembers}><NativeControl nodes={{phone:'663:8663',desktop:'663:4506'}}/>返回成员</button><section className="kf-person" data-member-layout="ordered-v1" data-member-id={m.id} data-member-module="identity"><header className="kf-person-heading"><p className="kf-italic"><ResponsiveArt nodes={{phone:'663:8667',desktop:'663:4515'}} label="Portrait / Member"/></p><h1 className="member-display-name">{name(m)}</h1><h2>{m.id==='recvxyICzHvPnL'&&m.stageName==='HUENING BAHIYYIH'?<span className="kf-bahiyyih-title"><ResponsiveArt nodes={{phone:'663:8684',desktop:'663:4532'}} label="HUENING"/><ResponsiveArt nodes={{phone:'663:8692',desktop:'663:4540'}} label="BAHIYYIH"/></span>:m.stageName}</h2></header><figure className="kf-person-portrait"><OriginalPhotoLink className="kf-portrait" href={original} aria-label={`放大${name(m)}的照片`} onOpen={src=>setLightbox({src,label:`${name(m)} · ${p?.credit??'成员档案照片'}`})}><NativeRectClip nodes={nativeRectClipNodes('profile')}><Picture src={p?.image} alt={`${name(m)} ${m.stageName} ${p?.official?'资料照':'档案照片'}`} priority/></NativeRectClip></OriginalPhotoLink><figcaption>{p?.credit||'成员档案照片暂缺'}{p?.sourceUrl&&<Source href={p.sourceUrl}>图片来源</Source>}</figcaption></figure><div className="kf-person-links"><ResponsiveStretch className="kf-person-rule" nodes={{phone:'663:8707',desktop:'663:4550'}}/><p>{m.groupIds.includes(content.groupId)?'Kep1er':memberAffiliationLabel(m,content.groupId)}</p>{!m.groupIds.includes(content.groupId)&&!!currentGroups.length&&<p>档案当前所属：{currentGroups.join(' / ')}</p>}<button className="kf-button kf-primary kf-has-native-control" onClick={goLibrary}><NativeControl nodes={{phone:'663:8709',desktop:'663:4551'}}/>浏览团体作品</button><button className="kf-button kf-has-native-control" onClick={goTimeline}><NativeControl nodes={{phone:'663:8714',desktop:'663:4556'}}/>阅读大事时间轴</button><a className="kf-button" href={artistMemberUrl(m.id,returnTo)}>个人档案与记录</a></div></section><section className="kf-member-facts"><MemberPhysicalFacts member={m}/><MemberCareerFacts member={m} part="intro"/></section>{items.length>0&&<section className="kf-section kf-related" data-member-module="works"><SectionTitle title="IN VIDEO" note="Her records"/>{items.map(item=><a key={item.work.id} data-member-work-trigger={item.work.id} href={artistWorkUrl(item.work,false,returnTo)}><h3>{item.work.song||item.work.name}</h3><p>表现 {artistWorkScoreLabel(item.performance)} · 造型 {artistWorkScoreLabel(item.styling)}</p></a>)}</section>}{editions.length>0&&<section className="kf-section kf-editions"><SectionTitle title="EDITION ARTWORK"/><p>以下为历史发行个人封面。</p><div className="kf-release-grid">{editions.map(asset=><figure key={asset.assetKey}><Source href={asset.sourceUrl}><span className="kf-cover"><Picture src={asset.image} alt={`${name(m)} · ${asset.editionLabel}`}/></span><figcaption>{asset.editionLabel}</figcaption></Source></figure>)}</div></section>}
{state.data&&<MemberPublicCredits memberId={m.id} data={state.data} renderLink={(work,label)=><a href={artistWorkUrl(work,false,returnTo)}>{label}</a>}/>}
<MemberCareerFacts member={m} part="history"/>
<MemberCareerFacts member={m} part="sources"/>

</>;}
 const library=<><Heading eyebrow="02 / Music / Video" art={{phone:rows.length?'663:3741':'771:1113',desktop:'663:4601'}}>发行与影像</Heading><div className="kf-tools"><label className="kf-search kf-has-native-control"><NativeControl nodes={{phone:rows.length?'663:3758':'771:1130',desktop:'663:4618'}}/><span className="kf-visually-hidden">搜索本团作品</span><input type="search" aria-label="搜索本团作品" placeholder="搜索歌曲或版本" value={route.search} onChange={event=>navigate({search:event.target.value},true)}/></label><div className="kf-format" aria-label="播放内容">{([['all','全部'],['mv','MV'],['stage','舞台']] as const).map(([format,label])=><button className="kf-has-native-control" key={format} aria-pressed={route.format===format} onClick={()=>navigate({format})}><NativeControl nodes={{phone:route.format===format?'663:3762':'663:3766',desktop:route.format===format?'663:4620':'663:4622'}}/>{label}</button>)}</div><div className="kf-queues" aria-label="观看队列">{queues.map(([queue,label])=><button className="kf-has-native-control" key={queue} aria-pressed={route.queue===queue} onClick={()=>navigate({queue})}><NativeControl nodes={{phone:route.queue===queue?'663:3774':'663:3778',desktop:route.queue===queue?'663:4626':'663:4628'}}/>{label}</button>)}</div></div><p className="kf-result-count" aria-live="polite">{rows.length} 支作品</p>{!rows.length?<div className="kf-zero" role="status"><h2>没有符合条件的作品</h2><p>试试其他关键词，或清除搜索与筛选。</p><button className="kf-button kf-has-native-control" onClick={()=>navigate({search:'',queue:'all',format:'all'})}><NativeControl nodes={{phone:'771:1177'}}/>清除搜索与筛选</button></div>:<><section className="kf-video-index"><p className="kf-italic"><ResponsiveArt nodes={{phone:'663:3827',desktop:'663:4671'}} label="Video index"/></p><div>{rows.map(workRow)}</div></section>{!route.search&&route.queue==='all'&&route.format==='all'&&<section className="kf-library-releases"><p className="kf-italic"><ResponsiveArt nodes={{phone:'663:3790',desktop:'663:4634'}} label="Releases"/></p><div className="kf-release-grid">{libraryReleases.map(releaseCard)}</div><details className="kf-release-index"><summary>查看全部发行 · {kep1erEditorialReleases.length} 张</summary>{kep1erEditorialReleases.map(release=><div key={release.releaseKey}><time>{dateLabel(release.eventDate?.value)}</time><Source href={release.sources[0]?.url}>{release.title}</Source></div>)}</details></section>}</>}</>;
 const stageHome=routeUrl({nav:'home',member:null,work:null,video:'mv'});
 return <ImageRecoveryProvider><div className={`kep1er-figma${onHome?' kf-home':''}`} style={viewport===null?undefined:{'--kf-viewport':viewport} as CSSProperties}><ResponsiveStretch className="kf-native-page-background" nodes={backgroundArt} axis="xy"/><header className="kf-header"><button className="kf-logo" onClick={home} aria-label="Kep1er 首页"><ResponsiveArt nodes={logoArt} label="Kep1er"/></button>{onHome&&<a className="kf-stage-home" href={stageHome}>STAGE</a>}<nav className="kf-desktop-nav" aria-label="Kep1er 导航">{tabs.map(([section,label])=><button className="kf-has-native-control" key={section} aria-current={route.section===section?'page':undefined} onClick={()=>navigate({section,member:null,format:'all',roster:undefined})}><NativeControl nodes={{desktop:onHome?(section==='members'?'663:7892':'663:7897'):{overview:'663:4378',members:'663:4382',works:'663:4386',updates:'663:4390'}[section],wide:onHome?(section==='members'?'663:7018':'663:7023'):undefined}}/>{label}</button>)}</nav><div className="kf-mobile-nav"><button className="kf-has-native-control" onClick={goLibrary}><NativeControl nodes={{compact:onHome?'663:8491':'663:8654',phone:onHome?'663:8083':'663:3540'}}/>作品</button><button aria-label={menuOpen?'关闭导航':'打开导航'} aria-expanded={menuOpen} aria-controls="kep1er-menu" onClick={()=>setMenuOpen(open=>!open)}><span className="kf-visually-hidden">{menuOpen?'关闭':'菜单'}</span><ResponsiveArt nodes={{compact:onHome?'663:8495':'663:8658',phone:phoneMenuNode}}/></button></div>{menuOpen&&<nav id="kep1er-menu" className="kf-menu" aria-label="Kep1er 手机导航">{tabs.map(([section,label])=><button key={section} onClick={()=>navigate({section,member:null,format:'all',roster:undefined})}>{label}</button>)}<a href={routeUrl({nav:'groups',member:null,work:null,video:'mv'})}>团体索引</a></nav>}{!onHome&&<ResponsiveStretch className="kf-header-rule" nodes={{compact:'663:8662',phone:'663:3548',desktop:'663:4394'}}/>}</header><main id="artist-content" className="kf-main">{state.loading?<div className="kf-state" role="status">正在打开 Kep1er 档案…</div>:state.error?<div className="kf-state" role="alert"><p>{state.error}</p><button className="kf-button" onClick={()=>options.onRetry?options.onRetry():window.location.reload()}>重新加载</button></div>:!collection?<div className="kf-state">暂未找到团体资料。<a href={routeUrl({nav:'groups',member:null,work:null,video:'mv'})}>返回团体索引</a></div>:route.member?member?person(member):<div className="kf-state">这个成员不在本团档案中。<button className="kf-button" onClick={goMembers}>查看成员</button></div>:<>{onHome&&<>
<section className="kf-home-hero"><div className="kf-hero-visual"><ResponsiveStretch className="kf-native-hero-background" nodes={{compact:'663:8478',phone:'663:8070',desktop:'663:7876',wide:'663:7002'}} axis="xy"/><ResponsiveStretch className="kf-hero-header-rule" nodes={{compact:'663:8499',phone:'663:8091',desktop:'663:7896',wide:'663:7022'}}/><NativeRectClip nodes={nativeRectClipNodes('home')} className="kf-hero-rect-clip"><Picture src={content.hero.image} alt="Kep1er · WAKEONE 官网团体照" priority/></NativeRectClip><h1 className="kf-visually-hidden">Kep1er</h1><ResponsiveArt className="kf-home-wordmark" nodes={{compact:'663:8500',phone:'663:8092',desktop:'663:7882',wide:'663:7008'}}/><div className="kf-hero-copy"><p>MEMBERS / MUSIC / VIDEO</p></div><button className="kf-button kf-hero-members kf-has-native-control" onClick={goMembers}><NativeControl nodes={{compact:'663:8508',phone:'663:8100',desktop:'663:7944',wide:'663:7070'}}/>认识成员</button></div></section>
<ArtistInformation slug="kep1er" catalog={state.data}/>
<section className="kf-section kf-home-members"><SectionTitle title="MEMBERS" note="Portraits" art={{compact:'663:8548',phone:'663:8140',desktop:'663:7948',wide:'663:7074'}} noteArt={{compact:'663:8556',phone:'663:8148',desktop:'663:7956',wide:'663:7082'}}/><div className="kf-roster">{currentMembers.map(memberCard)}</div><button className="kf-button kf-bottom kf-has-native-control" onClick={goMembers}><NativeControl nodes={{compact:'663:8608',phone:'663:8200',desktop:'663:8008',wide:'663:7134'}}/>查看成员目录</button></section>
<section className="kf-section kf-home-music"><SectionTitle title="MUSIC / VIDEO"/><div className="kf-works">{works.filter(w=>w.url).slice(0,3).map(workRow)}</div></section>
{selectedRelease&&<section className="kf-section kf-home-releases" data-home-module="albums" aria-labelledby="kf-selected-heading">
 <div className="kf-selected">
  <h2 id="kf-selected-heading" className="kf-release-heading">RELEASES</h2>
  <div className="kf-selected-release">
   <Source href={selectedRelease.cover?.sourceUrl??selectedRelease.sources[0]?.url}><span className="kf-cover"><Picture src={selectedRelease.cover?.image} alt={`${selectedRelease.title} 发行封面`}/></span></Source>
   <div className="kf-selected-copy">
    <time dateTime={selectedRelease.eventDate?.value}>{dateLabel(selectedRelease.eventDate?.value)}</time>
    <h3>{selectedRelease.title}</h3>
    <button className="kf-release-browse kf-primary" onClick={goLibrary}>浏览发行与影像 <span aria-hidden="true">→</span></button>
   </div>
  </div>
  {shootingStar&&<a className="kf-release-track" href={artistWorkUrl(shootingStar,false,returnTo)}>代表 MV · Shooting Star <span aria-hidden="true">→</span></a>}
 </div>
</section>}
<section className="kf-section kf-home-timeline"><SectionTitle title="TIMELINE" art={{compact:'663:8612',phone:'663:8204'}}/>{timeline}<button className="kf-button kf-has-native-control" onClick={goTimeline}><NativeControl nodes={{compact:'663:8627',phone:'663:8219'}}/>沿时间轴阅读</button></section>
</>}{route.section==='members'&&<><Heading eyebrow="01 / Members" art={{phone:'663:3549',desktop:'663:4395'}}>成员</Heading><div className="kf-roster-switch"><button className="kf-button kf-outline kf-has-native-control" aria-pressed={route.roster!=='history'} onClick={()=>navigate({roster:undefined})}><NativeControl nodes={{phone:route.roster==='history'?'663:6360':'663:3562',desktop:route.roster==='history'?'663:4413':'663:4408'}}/>成员</button><button className="kf-button kf-outline kf-has-native-control" aria-pressed={route.roster==='history'} onClick={()=>navigate({roster:'history'})}><NativeControl nodes={{phone:route.roster==='history'?'663:6365':'663:3567',desktop:route.roster==='history'?'663:4408':'663:4413'}}/>曾经同行</button></div><div className="kf-roster">{(route.roster==='history'?formerMembers:currentMembers).map(memberCard)}</div>{!(route.roster==='history'?formerMembers:currentMembers).length&&<p className="kf-state">尚无关联的成员记录。</p>}<p className="kf-roster-scope">{route.roster==='history'?'曾经同行的成员':'成员目录'}</p><button className="kf-button kf-bottom kf-has-native-control" onClick={goLibrary}><NativeControl nodes={{phone:'663:3616',desktop:'663:4462'}}/>去作品与影像</button></>}{(route.section==='works'||route.section==='records')&&library}{route.section==='updates'&&<><button className="kf-button kf-back kf-has-native-control" onClick={home}><NativeControl nodes={{phone:'663:8882',desktop:'663:5264'}}/>返回首页</button><Heading eyebrow="03 / Timeline" art={{phone:'663:8886',desktop:'663:5268'}}>大事时间轴</Heading><div className="kf-timeline" data-native-css-markers="663:8904 663:8959"><ResponsiveStretch className="kf-timeline-native-axis" nodes={{phone:'663:8865',desktop:'663:5239'}} axis="xy"/>{timeline}</div></>}</>}</main><footer className="kf-footer"><ResponsiveStretch className="kf-footer-rule" nodes={{compact:'663:8631',phone:'663:8223',desktop:'663:8054',wide:'663:7180'}}/><strong><ResponsiveArt nodes={footerArt} label="Kep1er"/></strong><button className="kf-button kf-has-native-control" onClick={home}><NativeControl nodes={footerControl}/>返回首页</button><a className="kf-stage" href={stageHome}>STAGE</a></footer>{lightbox&&<PhotoLightbox {...lightbox} onClose={()=>setLightbox(null)}/>}</div><ImageRecoveryControls/></ImageRecoveryProvider>;
}
