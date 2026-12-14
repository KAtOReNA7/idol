'use client';
import {useCanEdit} from '@/components/public-access';
import {followerAccountLabel} from '@/lib/idol/follower-count.mjs';
import {MemberWorkIdentityPhoto} from '@/components/member-work-identity-photo';
import {publicVideoCover} from '@/lib/idol/mv-public-media';
import {ArtistInformation} from '@/components/artist-information';
import {publicCustomArtistText,publicCustomArtistCaption} from '@/lib/idol/custom-artist-copy';
import {newArtistHistoryState,focusLinkedRelease} from '@/lib/idol/timeline/history-state';
import {MemberPublicCredits} from '@/components/public-work-credits';
import {MemberCareerFacts} from '@/components/member-career-facts';
import {MemberPhysicalFacts} from '@/components/member-physical-facts';
import {useArtistCollectionCatalog} from '@/components/use-artist-page-catalog';
import {memberDisplayName} from '@/lib/idol/member-display-name';
import {useMemo,useState,useSyncExternalStore,type ComponentProps} from 'react';
import {ArrowLeft,ArrowUpRight,ChevronRight,ImageIcon,Play} from 'lucide-react';
import type {Member,Work} from '@/lib/idol/types';
import {artistCollection,artistMemberUrl,artistRoute,artistRouteUrl,artistWorkUrl,artistWorkScoreLabel,artistSalesTotals,type ArtistSection,type ArtistSalesRelease} from '@/lib/idol/artist-preview';
import {memberWorks,memberWorkSummary} from '@/lib/idol/member-works';
import {safeGroupLink} from '@/lib/idol/group-detail';
import {videoId} from '@/lib/idol/values';
import {PhotoLightbox} from './photo-lightbox';
import {OriginalPhotoLink} from './original-photo-link';
import {ArtistRosterMemberLink,returnToArtistRoster} from './artist-roster-link';
import {XgMemberDirectory,xgRosterHref} from './xg-member-directory';
import {MvPhotoReference} from './mv-photo-reference';
import {ReliableImage,ImageRecoveryProvider,ImageRecoveryControls} from './reliable-image';
import {useArtistScroll} from './use-artist-scroll';
import {ArtistTimelineHost,useArtistTimelineHostOptions} from './artist-timeline-host';
import {ExpandedWorkDirectory} from './expanded-work-directory';
import type {DirectoryWork} from '@/lib/idol/expanded-work-directory';
import type {SharedArtistMember} from '@/lib/idol/shared-artist-member';

export type ExpandedArtistContent={
 asOf:string;groupId:string;profile:{name:string;company:string;members:string[];debutDate:string;summary:string;sourceUrl:string;expandedName?:string;fandom?:string};
 hero:{image:string;caption:string;date:string};portraitSet:{label:string;date:string;copyright:string;sourceUrl?:string};memberVisuals:Record<string,{image:string;label:string;date:string;sourceImageUrl?:string}>;
 social:{platform:string;url:string;display:string|null;metric:string;handle:string;observedAt:string}[];
 updates:{id:string;date:string;title:string;summary:string;url:string;image:string;publisher:string}[];
 releases:(ArtistSalesRelease&{id:string;type:string;sourceUrl:string;image:string|null;circle:(NonNullable<ArtistSalesRelease['circle']>&{coverageLabel?:string;sourceUrl:string})|null;hanteoFirstWeek:{copies:number;sourceUrl:string;periodStart?:string;periodEnd?:string}|null})[];
 memberSoloReleases?:ExpandedArtistContent['releases'];videoReleases?:ExpandedArtistContent['releases'];
 upcoming:{title:string;date:string;sourceUrl:string}[];
 wins:{id:string;song:string;date:string;show:string;creditScope:string;creditedArtists:string[];sourceUrl:string}[]|null;
 winsCoverage:{label?:string;scope?:string;status?:string;note?:string};salesCoverage:{label:string;scope:string;latestPeriod?:string};
 achievements?:{id:string;title:string;label:string;display:string;metric:string;sourceUrl:string;chartDate?:string|null;periodLabel?:string;periodStart?:string;periodEnd?:string;date?:string;scopeNote:string}[];
 salesMetrics?:{release:string;metric:string;value:number;unit:string;periodStart:string;periodEnd:string;sourceUrl:string}[];
};
const sections:[ArtistSection,string][]=[['overview','概览'],['works','作品与舞台'],['members','成员'],['updates','大事时间轴'],['records','成绩']];
const number=(value:number|null)=>value===null?'待评':value.toFixed(1);
const external=(url:string)=>safeGroupLink(url)??undefined;
function subscribe(callback:()=>void){window.addEventListener('popstate',callback);window.addEventListener('artist-location-change',callback);return()=>{window.removeEventListener('popstate',callback);window.removeEventListener('artist-location-change',callback);};}
function A({href,children,...props}:ComponentProps<'a'>){return href?<a href={href} {...props}>{children}</a>:<span>{children}</span>;}
function Picture({src,alt,priority=false,identityKey}:{src?:string|null;alt:string;priority?:boolean;identityKey?:string}){return <ReliableImage src={src} identityKey={identityKey} alt={alt} referrerPolicy="no-referrer" priority={priority} fallback={<div className="nx-empty-photo"><ImageIcon size={24}/><span>{src?'图片暂未加载':'本 MV 个人造型图暂缺'}</span></div>}/>;}
function Wave(){return <svg className="nx-wave" viewBox="0 0 700 80" aria-hidden="true"><path d="M0 40C100-30 250 100 350 40S600-30 700 40"/><ellipse cx="350" cy="40" rx="105" ry="25"/></svg>;}
function Heading({title,label,onMore,primary=false}:{title:string;label?:string;onMore?:()=>void;primary?:boolean}){const Title=primary?'h1':'h2';return <div className="nx-heading"><div>{label&&<small>{label}</small>}<Title>{title}</Title></div>{onMore&&<button onClick={onMore}>查看全部<ArrowUpRight size={15}/></button>}</div>;}
function Thumb({work}:{work:Work}){const id=videoId(work.url);return <div className="nx-thumb"><ReliableImage src={id?(publicVideoCover(id)?.src??`https://i.ytimg.com/vi/${id}/hqdefault.jpg`):null} identityKey={`work:${work.id}:thumbnail`} alt={`${work.song||work.name} 视频封面`} referrerPolicy="no-referrer" loading="lazy" fallback={<div className="nx-text-cover"><Wave/><strong>{work.song||work.name}</strong><Play size={22}/></div>}/></div>;}
function WorkCard({work,returnTo}:{work:Work;returnTo:string}){
 const canEdit=useCanEdit();
 return <article className="nx-work"><A href={artistWorkUrl(work,false,returnTo)}><Thumb work={work}/><div className="nx-work-copy"><small>{work.videoType||'MV'} · {work.releaseDate}</small><h3>{work.song||work.name}</h3><p>{work.version||work.videoType}</p><span>{canEdit?'我的 MV 分':'MV 分'} <strong>{artistWorkScoreLabel(work.score)}{work.score===null?'':' / 10'}</strong></span></div></A><div className="nx-work-actions"><A href={artistWorkUrl(work,false,returnTo)}><Play size={14}/>{canEdit?'观看与评分':'观看 MV'}</A>{!!(work.stage||work.stageSupplement?.alternatives.length)&&<A href={artistWorkUrl(work,true,returnTo)}>{work.stage?'看舞台':'其他现场'}<ArrowUpRight size={13}/></A>}</div></article>;}
type ExpandedArtistProps={slug:'xg'|'aespa';content:ExpandedArtistContent;releaseDetailPaths?:Record<string,string>;initialSearch?:string;initialWorks?:DirectoryWork[];initialRoster?:readonly SharedArtistMember[]};
export default function ExpandedArtist(props:ExpandedArtistProps){return <ExpandedArtistSession key={props.slug} {...props}/>;}
function ExpandedArtistSession({slug,content,releaseDetailPaths,initialSearch='',initialWorks,initialRoster}:ExpandedArtistProps){
 const canEdit=useCanEdit();
 const xg=slug==='xg',name=content.profile.name,path='/artists/'+slug;
 const timelineOptions=useArtistTimelineHostOptions();
 const {data,loading,error,retry}=useArtistCollectionCatalog(slug,timelineOptions);
 const [year,setYear]=useState('all'),[lightbox,setLightbox]=useState<{src:string;label:string}|null>(null);
 const url=useSyncExternalStore(subscribe,()=>window.location.href,()=>timelineOptions.serverRoute??path+initialSearch),route=useMemo(()=>artistRoute(url),[url]),returnTo=artistRouteUrl(route,path);
 const xgRoster=xg&&route.section==='members'&&!route.member&&!!initialRoster?.length;
 const aespaRoster=!xg&&route.section==='members'&&!route.member&&(!!initialRoster?.length||!!data);
 const rosterHref=xg?xgRosterHref:artistRouteUrl({...route,section:'members',member:null},path);
 const rememberScroll=useArtistScroll(!!data||xgRoster||aespaRoster,url);
 function navigate(patch:Partial<ReturnType<typeof artistRoute>>,replace=false){rememberScroll();window.history[replace?'replaceState':'pushState'](newArtistHistoryState(window.history.state),'',artistRouteUrl({...route,...patch},path));window.dispatchEvent(new Event('artist-location-change'));if(!replace)document.getElementById('artist-content')?.scrollIntoView({block:'start'});}
 const collection=useMemo(()=>data?artistCollection(data,content.groupId):null,[data,content.groupId]),member=collection?.members.find(m=>m.id===route.member);
 const representative=collection?.works.find(w=>w.song.toLowerCase()===(xg?'woke up':'armageddon')&&w.videoType==='官方MV')??collection?.works.find(w=>!!w.url);
 const featured=collection?[representative,...collection.works.filter(w=>w.id!==representative?.id&&w.videoType==='官方MV')].filter((w):w is Work=>!!w).slice(0,xg?4:3):[];
 const members=collection?[...collection.members].sort((a,b)=>content.profile.members.indexOf(a.stageName)-content.profile.members.indexOf(b.stageName)):[];
 const select=(section:ArtistSection)=>navigate({section,member:null}),pending=()=>navigate({section:'works',member:null,queue:'tonight',search:''});
 const sharedMember=!data?initialRoster?.find(m=>m.id===route.member&&m.groupIds.includes(content.groupId)):undefined;
 const visual=(m:Pick<Member,'stageName'>)=>content.memberVisuals[m.stageName];
 const renderSocial=()=> <section className="nx-social" aria-label="官方账号与粉丝数"><Heading title={xg?'FOLLOW THE SIGNAL':'官方账号'} label={'更新于 '+content.asOf}/><div>{content.social.map(s=><A key={s.platform} href={external(s.url)} target="_blank" rel="noopener noreferrer"><span>{s.platform}<ArrowUpRight size={15}/></span><strong>{s.display?`约 ${s.display}`:'暂无公开数字'}</strong><small>{s.metric} · {s.handle}</small><time>{s.observedAt.slice(0,10)}</time></A>)}</div></section>;
 function renderRoster(people:readonly SharedArtistMember[]=members){
  return <>
   <div className="nx-roster">{people.map(m=>{
    const card=<><div><Picture identityKey={`member:${m.id}:portrait`} src={visual(m)?.image} alt={m.stageName+' · '+content.portraitSet.label}/></div><strong><span className="member-display-name">{memberDisplayName(m)}</span><ArrowUpRight size={14}/></strong><small>{m.status}</small></>;
    return aespaRoster
     ?<ArtistRosterMemberLink key={m.id} memberId={m.id} anchorId={'member-'+m.id}
        href={artistRouteUrl({...route,section:'members',member:m.id},path)}>{card}</ArtistRosterMemberLink>
     :<button key={m.id} data-artist-member-trigger={m.id} onClick={()=>navigate({section:'members',member:m.id})}>{card}</button>;
   })}</div>
   <p className="nx-credit">{publicCustomArtistCaption(content.portraitSet.label,content.portraitSet.date)} · © {content.portraitSet.copyright}</p>
  </>;
 }
 const renderNews=()=> <div className="nx-news">{content.updates.map(u=><A key={u.id} href={external(u.url)} target="_blank" rel="noopener noreferrer"><div className="nx-news-image"><Picture identityKey={`update:${u.id}:image`} src={u.image} alt={u.title}/></div><time>{publicCustomArtistText(u.date)} · {u.publisher}</time><h3>{u.title}</h3><p>{publicCustomArtistText(u.summary)}</p><span>阅读官方动态<ArrowUpRight size={14}/></span></A>)}</div>;
 const renderCollectionSummary=()=>collection&&<div className="nx-my-collection">
  {canEdit&&<>
   <button onClick={pending}><small>待看</small><strong>{collection.pending.length} 支</strong><ChevronRight size={15}/></button><button onClick={()=>navigate({section:'works',queue:'rewatch',search:'',member:null})}><small>高分重温</small><span>回到最喜欢的作品</span><ChevronRight size={15}/></button><button onClick={()=>navigate({section:'works',queue:'unrated',search:'',member:null})}><small>看过待评分</small><span>留下这次的感受</span><ChevronRight size={15}/></button>
  </>}
  <div><small>{canEdit?'我的 MV 均分':'MV 均分'}</small><strong>{number(collection.mv.mean)}</strong><span>{collection.mv.count} 支已评</span></div><div><small>{canEdit?'我的舞台均分':'舞台均分'}</small><strong>{number(collection.stage.mean)}</strong><span>{collection.stage.count} 支已评</span></div></div>;
 const renderReleases=(items=content.releases)=> <div className="nx-releases">{[...items].sort((a,b)=>b.date.localeCompare(a.date)).map(r=>{
  const detail=releaseDetailPaths?.[r.id];
  return <A key={r.id} href={detail??external(r.sourceUrl)}
   {...(detail?{id:r.id,'data-member-work-trigger':'release:'+r.id,ref:focusLinkedRelease}:{target:'_blank',rel:'noopener noreferrer'})}>
   <div>{r.image?<Picture identityKey={`release:${r.id}:cover`} src={r.image} alt={r.title+' 发行封面'}/>:<span className="nx-album-title">{r.title}</span>}</div>
   <small>{r.type}</small><h3>{r.title}</h3><time>{r.date}</time>
  </A>;
 })}</div>;
 function renderRecords(compact=false){if(xg)return <div className="nx-records nx-xg-records"><div className="nx-achievements">{(content.achievements??[]).map(a=><A key={a.id} href={external(a.sourceUrl)} target="_blank" rel="noopener noreferrer"><small>{a.title}</small><strong>{a.display}</strong><h3>{a.label}<ArrowUpRight size={13}/></h3><time>{a.chartDate||a.periodLabel||a.date||[a.periodStart,a.periodEnd].filter(Boolean).join(' — ')}</time></A>)}</div><div className="nx-sales-metrics">{(content.salesMetrics??[]).map(s=><A key={s.release+s.metric} href={external(s.sourceUrl)} target="_blank" rel="noopener noreferrer"><h3>{s.release}</h3><strong>{s.value.toLocaleString('zh-CN')} {s.unit==='copies'?'张':'次下载'}</strong><p>Billboard Japan · {s.unit==='copies'?'实体销量':'数字专辑下载'}</p><time>{s.periodStart} — {s.periodEnd}</time></A>)}</div><p className="nx-scope">以上是对应榜单、统计周与巡演记录。实体销量与下载量分别展示；暂未收录完整累计销量。更新于 {content.asOf}。</p></div>;
 const releases=content.releases.filter(r=>r.circle&&(year==='all'||r.date.startsWith(year))),sales=artistSalesTotals(releases,year),wins=(content.wins??[]).filter(w=>year==='all'||w.date.startsWith(year));
 return <div className="nx-records"><div className="nx-pills" aria-label="成绩年份">{['all',...new Set([...content.releases.map(r=>r.date.slice(0,4)),...(content.wins??[]).map(w=>w.date.slice(0,4))].sort().reverse())].map(y=><button key={y} aria-pressed={year===y} onClick={()=>setYear(y)}>{y==='all'?'全部':y}</button>)}</div><div className="nx-record-total"><div><small>Circle 已公开数据合计</small><strong>{sales.copies===null?'暂无数据':sales.copies.toLocaleString('zh-CN')}<em> 张</em></strong><p>{year==='all'?'已收录发行':year+' 年发行'} · {sales.knownCount} 张韩国实体发行 · 最新月榜 {content.salesCoverage.latestPeriod}</p></div><div><small>韩国音乐节目一位 · 收录记录</small><strong>{wins.filter(w=>w.creditScope==='group_only').length}<em> 次</em></strong><p>另有 {wins.filter(w=>w.creditScope!=='group_only').length} 次合作曲一位</p></div></div><p className="nx-scope">韩国实体发行的已公开销量合计；部分版本与年份尚无完整数据。日本发行、数字单曲及成员个人作品不计入，Hanteo 首周另列。各发行截止期可能不同；更新于 {content.asOf}。</p><div className="nx-record-columns"><section><h3>发行成绩</h3>{(compact?releases.slice(-3):releases).map(r=><article className="nx-release-result" key={r.id}><Picture identityKey={`release:${r.id}:cover`} src={r.image} alt={r.title+' 专辑封面'}/><div><h4>{r.title}</h4><time>{r.date}</time><strong>{r.circle!.copies?.toLocaleString('zh-CN')} 张</strong><small>Circle 公开累计</small><small>{publicCustomArtistText(r.circle!.coverageLabel)}</small><div><A href={external(r.circle!.sourceUrl)} target="_blank" rel="noopener noreferrer">Circle<ArrowUpRight size={12}/></A>{r.hanteoFirstWeek&&<A href={external(r.hanteoFirstWeek.sourceUrl)} target="_blank" rel="noopener noreferrer">Hanteo 首周 {r.hanteoFirstWeek.copies.toLocaleString('zh-CN')} 张<ArrowUpRight size={12}/></A>}</div></div></article>)}</section><section><h3>音乐节目一位</h3><p className="nx-scope">韩国六档音乐节目的一位记录，收录至 {content.asOf}。团体歌曲与合作曲分开显示，成员个人作品不计入团体合计。</p><div className="nx-win-table"><table><thead><tr><th>日期</th><th>歌曲</th><th>节目</th></tr></thead><tbody>{[...wins].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,compact?6:undefined).map(w=><tr key={w.id}><td>{w.date}</td><td>{w.song}{w.creditScope!=='group_only'&&<small>合作 · {w.creditedArtists.join(' / ')}</small>}</td><td><A href={external(w.sourceUrl)} target="_blank" rel="noopener noreferrer">{w.show}<ArrowUpRight size={12}/></A></td></tr>)}</tbody></table></div>{!wins.length&&<p>这个年份暂无收录一位记录。</p>}</section></div></div>;}
 function renderMemberIdentity(m:SharedArtistMember,social:Member['social']=[]){
  const photo=visual(m),label=memberDisplayName(m);
  const original=xg&&photo?.sourceImageUrl?external(photo.sourceImageUrl):undefined;
  const portrait=<Picture identityKey={`member:${m.id}:portrait`} src={photo?.image} alt={m.stageName+' · '+content.portraitSet.label} priority/>;
  return <>
   <a className="nx-back" href={rosterHref+'#member-'+m.id} onClick={returnToArtistRoster}><ArrowLeft size={16}/>{name} · 全部成员</a>
   <section className="nx-member-hero" data-member-layout="ordered-v1" data-member-id={m.id} data-member-module="identity">
    <figure>
     {original?<OriginalPhotoLink className="xg-directory-profile-original" href={original} aria-label={'查看'+label+'原图'}
       onOpen={src=>setLightbox({src,label:label+' · '+content.portraitSet.label})}>{portrait}</OriginalPhotoLink>:portrait}
     <figcaption>{publicCustomArtistCaption(content.portraitSet.label,content.portraitSet.date)}</figcaption>
    </figure>
    <div data-member-module="basic">
     <small className="nx-eyebrow">{name} / MEMBER</small><h1><span className="member-display-name">{label}</span></h1>
     <MemberPhysicalFacts member={m}/><MemberCareerFacts member={m} part="intro"/>
     <p>{[m.stageName,m.country,m.birthDate,m.status].filter(Boolean).join(' · ')}</p>{m.role&&<p>{m.role}</p>}
     <A className="nx-button" href={artistMemberUrl(m.id,returnTo)}>个人档案与记录<ArrowUpRight size={15}/></A>
     <div className="nx-member-social">{(social??[]).map(s=><A key={s.platform} href={external(s.url)} target="_blank" rel="noopener noreferrer">
      <span>{s.platform==='instagram'?'Instagram':s.platform==='youtube'?'YouTube':s.platform==='x'?'X':'TikTok'}<ArrowUpRight size={12}/></span>
      {s.countLabel&&<strong>{followerAccountLabel(s)}</strong>}<small>{s.observedAt?'更新于 '+s.observedAt.slice(0,10):'粉丝数暂未收录'}</small>
     </A>)}</div>
    </div>
   </section>
  </>;
 }
 function renderMember(m:Member){if(!data)return null;const items=memberWorks(data,m.id),summary=memberWorkSummary(items);return <>{renderMemberIdentity(m,m.social)}
<div className="nx-member-summary" data-member-module="scores"><div className="nx-composite"><small>作品综合分</small><strong>{number(summary.composite)}</strong><span>{summary.ratedWorks} 支作品已评</span></div><div className="nx-dimensions">{[['表现均分',summary.performanceMean,summary.performanceCount],['造型均分',summary.stylingMean,summary.stylingCount]].map(([label,mean,count])=><div key={label}><small>{label}</small><strong>{number(mean as number|null)}</strong><span>{count} 支已评</span></div>)}</div>{summary.composite===null&&<p>表现和造型都有评分后，显示作品综合分。</p>}</div>
<Heading title={xg?'LOOK. REMEMBER. REPLAY.':'认识她的不同侧面'} label="认人参考与作品评分"/><div className="nx-member-works" data-member-module="works">{items.map(x=><article key={x.work.id}><MemberWorkIdentityPhoto work={x.work} memberId={m.id} label={memberDisplayName(m)+' · '+x.work.song} photo={x.photo} live={data.mode==='live'} className={'nx-member-look member-mv-look'+(x.photo?.sourceKind==='mv_look_photo'?' mv-look-native':'')} showMissing onOpen={setLightbox}/><MvPhotoReference photo={x.photo} referencePhoto={x.referencePhoto} label={memberDisplayName(m)+' · '+x.work.song} live={data.mode==='live'}/><A data-member-work-trigger={x.work.id} href={artistWorkUrl(x.work,false,returnTo)}><h3>{x.work.song||x.work.name}<ArrowUpRight size={14}/></h3><p>{x.work.version||x.work.videoType}</p><div><span>表现 <strong>{number(x.performance)}</strong></span><span>造型 <strong>{number(x.styling)}</strong></span></div></A></article>)}</div>
<MemberPublicCredits memberId={m.id} data={data} renderLink={(work,label)=><A href={artistWorkUrl(work,false,returnTo)}>{label}</A>}/>
<MemberCareerFacts member={m} part="history"/>
<MemberCareerFacts member={m} part="sources"/>
</>;}
 if(xgRoster&&initialRoster&&content.portraitSet.sourceUrl)return <ImageRecoveryProvider>
   <XgMemberDirectory members={initialRoster} visuals={content.memberVisuals} sourceUrl={content.portraitSet.sourceUrl}/>
   <ImageRecoveryControls/>
 </ImageRecoveryProvider>;
 if(route.section==='works'&&!route.member)return <ImageRecoveryProvider>
   <ExpandedWorkDirectory slug={slug} name={name} route={route} initial={initialWorks}
     live={collection?.works} loading={loading} error={error} retry={retry} navigate={navigate}/>
   <ImageRecoveryControls/>
 </ImageRecoveryProvider>;
 const heroCopy=<div className="nx-about"><small className="nx-eyebrow">{content.profile.company} · {xg?'X-POP':'에스파'}</small>{xg?<><h1>XG</h1><h2>XTRAORDINARY GENES</h2></>:<h2>SM Entertainment</h2>}<p data-home-introduction={slug}><span className="group-intro-label">团体介绍</span>{publicCustomArtistText(content.profile.summary)}</p><div className="nx-facts"><div><small>出道</small><strong>{content.profile.debutDate}</strong></div><div><small>成员</small><strong>{content.profile.members.length} 位</strong></div><div><small>{xg?'厂牌':'日本出道'}</small><strong>{xg?'XGALX':'2024.07.03'}</strong></div></div><div className="nx-actions">{representative&&<A className="nx-button primary" href={artistWorkUrl(representative,false,returnTo)}><Play size={15}/>从 {representative.song} 开始</A>}<A className="nx-button" href={external(content.profile.sourceUrl)} target="_blank" rel="noopener noreferrer">官方网站<ArrowUpRight size={14}/></A></div></div>;
 const heroPhoto=<figure className="nx-hero-photo"><Picture identityKey={`${slug}:hero`} src={content.hero.image} alt={publicCustomArtistText(content.hero.caption)} priority/><figcaption>{publicCustomArtistCaption(content.hero.caption,content.hero.date)}</figcaption></figure>;
 return <ImageRecoveryProvider><div className={'expanded-artist '+slug+'-artist'}><header className="nx-header"><A className="nx-brand" href="/">STAGE</A><nav aria-label="网站导航"><A href="/">我的放映室</A><A href="/?view=works">作品库</A><A href="/?view=members">成员档案</A><A href="/?view=groups">团体索引</A><A href="/?view=insights">偏好手帐</A></nav><small>公开可读，只有本人可编辑</small></header>{!route.member&&<>
 {(xg || route.section === 'overview') && <section className="nx-hero"><A className="nx-crumb" href="/?view=groups"><ArrowLeft size={14}/>团体索引</A>{!xg&&<h1 className="nx-masthead">aespa</h1>}<div className="nx-hero-grid">{xg?<>{heroCopy}{heroPhoto}</>:<>{heroPhoto}{heroCopy}</>}</div></section>}
 {xg&&route.section!=='overview'&&renderSocial()}<nav className="nx-tabs" aria-label="团体内容">{sections.map(([key,label])=><button key={key} aria-current={route.section===key?'page':undefined} onClick={()=>select(key)}>{label}</button>)}</nav></>}
 <main className="nx-content" id="artist-content">
 {sharedMember&&renderMemberIdentity(sharedMember)}
 {aespaRoster&&<section><Heading primary title="aespa 成员" label="认识每一位成员"/>{renderRoster(data?members:initialRoster)}</section>}
 {aespaRoster&&!error?null:loading&&!data?<div className="nx-empty" role="status">{sharedMember?'正在加载成员影像与评分…':route.member?'正在查找成员…':`正在加载 ${name} 的作品…`}</div>:error?<div className="nx-empty" role="alert"><p>{error}</p><button className="nx-button" onClick={retry}>重新加载</button></div>:!collection?<div className="nx-empty">暂未找到团体资料。<A href="/?view=groups">返回团体索引</A></div>:route.member?(member?renderMember(member):<div className="nx-empty">这个成员不在 {name} 档案中。<button onClick={()=>navigate({member:null,section:'members'})}>查看成员</button></div>):<>
 {route.section==='overview'&&<>
<ArtistInformation slug={slug} catalog={data}/>
<section><Heading title={xg?'XG MEMBERS':'成员'} label="认识每一位成员" onMore={()=>select('members')}/>{renderRoster()}</section>
<section><Heading title={xg?'PLAY. RATE. REPLAY.':'作品，从这一首开始'} label={canEdit?'我的 MV 与舞台收藏':'MV 与舞台'} onMore={()=>select('works')}/>{renderCollectionSummary()}<div className="nx-works-grid">{featured.map(w=><WorkCard key={w.id} work={w} returnTo={returnTo}/>)}</div></section>
<section data-home-module="albums"><Heading title="专辑" label="DISCOGRAPHY" onMore={()=>select('records')}/>{renderReleases(content.releases.slice(0,3))}</section>
{xg&&<section><Heading title="大事时间轴" label="TIMELINE" onMore={()=>select('updates')}/><ArtistTimelineHost groupId={content.groupId} catalog={data} loading={loading} error={error} onRetry={retry} background={renderNews()}/></section>}
{!xg&&<section><Heading title="大事时间轴" label="TIMELINE" onMore={()=>select('updates')}/><ArtistTimelineHost groupId={content.groupId} catalog={data} loading={loading} error={error} onRetry={retry} background={renderNews()}/></section>}
{!!content.upcoming.length&&<div className="nx-upcoming">{content.upcoming.map(u=><A key={u.title} href={external(u.sourceUrl)} target="_blank" rel="noopener noreferrer"><small>即将发行</small><strong>{u.title}</strong><time>{publicCustomArtistText(u.date)}</time><ArrowUpRight size={16}/></A>)}</div>}
<section><Heading title={xg?'BEYOND THE STAGE':'成绩与销量'} label={xg?'榜单 · 发行 · 巡演':'按年份查看发行与音乐节目记录'} onMore={()=>select('records')}/>{renderRecords(true)}</section>
</>}
 {xg&&route.section==='members'&&<section><Heading title="XG MEMBERS" label="认识每一位成员"/>{renderRoster()}</section>}
 {route.section==='updates'&&<section><Heading primary={!xg} title="大事时间轴" label="TIMELINE"/><ArtistTimelineHost groupId={content.groupId} catalog={data} loading={loading} error={error} onRetry={retry} background={renderNews()}/></section>}
 {route.section==='records'&&<><section><Heading primary={!xg} title={xg?'BEYOND THE STAGE':'成绩与销量'}/>{renderRecords()}</section><section><Heading title={xg?'ON THE RECORD':'发行相册'} label="官方发行目录"/>{renderReleases(xg?content.releases.filter(r=>!/REMIX|ORCHESTRA VERSION|LIVE ALBUM/.test(r.type)):content.releases)}</section>{xg&&<><section><Heading title="特别版本与混音" label="REMIXES & VERSIONS"/>{renderReleases(content.releases.filter(r=>/REMIX|ORCHESTRA VERSION/.test(r.type)))}</section><section><Heading title="现场专辑" label="LIVE ALBUMS"/>{renderReleases(content.releases.filter(r=>/LIVE ALBUM/.test(r.type)))}</section>{!!content.memberSoloReleases?.length&&<section><Heading title="成员个人发行" label="MEMBER SOLO"/>{renderReleases(content.memberSoloReleases)}</section>}{!!content.videoReleases?.length&&<section><Heading title="演唱会影像" label="CONCERT FILMS"/>{renderReleases(content.videoReleases)}</section>}</>}</>}
 </>}</main>{!xg&&<Wave/>}<footer className="nx-footer"><strong>{xg?'KEEP YOUR SIGNAL.':'aespa'}</strong><A href="/?view=groups">返回团体索引<ArrowUpRight size={14}/></A><small>STAGE · 私人观看与评分手帐</small></footer>{lightbox&&<PhotoLightbox {...lightbox} onClose={()=>setLightbox(null)}/>}</div><ImageRecoveryControls/></ImageRecoveryProvider>;
}
