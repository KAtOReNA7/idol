'use client';
import {ArtistLibraryFilters} from '@/components/artist-library-filters';
import {libraryResultLabel} from '@/lib/idol/artist-library-format';
import {artistMvHref} from '@/lib/idol/artist-mv-link';
import {ScopedMemberCareerFacts} from '@/components/member-career-facts';
import {MemberPublicCredits} from '@/components/public-work-credits';
import {artistWorkUrl} from '@/lib/idol/artist-preview';
import {routeUrl} from '@/lib/idol/journey';
import {publicVideoCover,cachedVideoPreview} from '@/lib/idol/mv-public-covers';
import {PhotoLightbox} from '@/components/photo-lightbox';
import {ArtistInformation} from '@/components/artist-information';

import {createContext,useContext,useEffect,useLayoutEffect,useMemo,useRef,useState,useSyncExternalStore,type MouseEvent,type ReactNode} from 'react';
import archive from '@/data/genblue-bluecut.json';
import {useCatalogRequest} from '@/components/use-artist-page-catalog';
import {artistCatalogHeaders,readCatalogBody} from '@/lib/idol/catalog-read-deadline';
import {GENBLUE_PATH,genblueMediaEvidence,genblueMemberMedia,genblueMediaMembers,genblueDefaultRoute,genblueTimelineEntries,isGenblueCatalog,genblueReturnPath,readGenblueLinkFocus,genblueHref,genblueMemberHref,genblueMemberRecordHref,genblueMediaHref,genblueMediaMatches,genblueRecordHref,genblueReleaseHref,genblueScoreLabel,readGenblueRoute,resolveGenblueMedia,type GenblueMedia,type GenblueRelease} from '@/lib/idol/genblue-bluecut';
import {newArtistHistoryState} from '@/lib/idol/timeline/history-state';
import {useArtistTimelineHostOptions} from '@/components/artist-timeline-host';
import {useArtistScroll} from '@/components/use-artist-scroll';
import {ReliableImage,ImageRecoveryProvider,ImageRecoveryControls} from '@/components/reliable-image';
import './bluecut.css';

const nav=[['overview','首页'],['members','成员'],['works','作品'],['updates','时间轴']] as const;
const queues=[['all','全部影像'],['tonight','待看'],['unrated','看过待评分'],['rewatch','高分重温']] as const;
function subscribe(listener:()=>void){addEventListener('popstate',listener);addEventListener('artist-location-change',listener);return()=>{removeEventListener('popstate',listener);removeEventListener('artist-location-change',listener);};}
function canLeave(){
  if(document.querySelector('[aria-modal="true"],dialog[open]'))return false;
  if(document.querySelector('[data-navigation-blocked="true"]')){window.alert('本次保存还未确认，请留在当前作品等待或核对保存结果。');return false;}
  return !document.querySelector('[data-dirty="true"]')||window.confirm('还有未保存的评分或备注。确定离开吗？');
}
function Picture({src,alt,identity,priority=false,className='',style}:{src:string;alt:string;identity:string;priority?:boolean;className?:string;style?:React.CSSProperties}){
  return <ReliableImage className={className} src={src} alt={alt} identityKey={identity} priority={priority} style={style} errorFallback={<div className="gb-image-error">图片暂时无法加载，可在图片恢复中重试</div>}/>;
}
function Heading({index,title,subtitle}:{index:string;title:string;subtitle?:string}){return <><header className={`gb-page-heading gb-heading-${index}${index==='02'||index==='04'?' is-directory':''}`}><p className="gb-kicker">{index} / GENBLUE</p><h1>{title}</h1><div className="gb-heading-divider"/></header>{subtitle&&<p className="gb-subtitle">{subtitle}</p>}</>;}
function linkFocusTarget(url:string){
  const saved=readGenblueLinkFocus(history.state?.genblueLinkFocus,url);
  if(!saved)return null;
  return [...document.querySelectorAll<HTMLAnchorElement>('[data-genblue-link-trigger]')].find(node=>node.dataset.genblueLinkTrigger===saved.key&&node.getAttribute('href')===saved.href&&node.getAttribute('aria-disabled')!=='true'&&!node.closest('[inert]'))??null;
}
/** Keep return focus through a late catalog render, but relinquish it on user input or another focus target. */
export function useGenblueLinkReturnFocus(url:string){
  const previous=useRef<string|null>(null);
  const ownership=useRef<{path:string;href:string;key:string;node:HTMLAnchorElement|null}|null>(null);
  useLayoutEffect(()=>{
    if(previous.current!==url){
      previous.current=url;
      const saved=readGenblueLinkFocus(history.state?.genblueLinkFocus,url);
      ownership.current=saved?{...saved,node:null}:null;
    }
    const saved=ownership.current;
    if(!saved)return;
    const frame=requestAnimationFrame(()=>{
      if(ownership.current!==saved||document.querySelector('[aria-modal="true"],dialog[open]'))return;
      // A same-route rerender may replace nested links after catalog loading. Do not steal existing focus.
      if(saved.node&&(saved.node.isConnected||document.activeElement!==document.body))return;
      const current=readGenblueLinkFocus(history.state?.genblueLinkFocus,url);
      if(!current||current.key!==saved.key||current.href!==saved.href){ownership.current=null;return;}
      const target=linkFocusTarget(url);
      if(target){saved.node=target;target.focus({preventScroll:true});}
    });
    return()=>cancelAnimationFrame(frame);
  });
  useLayoutEffect(()=>{
    const cancel=()=>{ownership.current=null;};
    const focus=(event:FocusEvent)=>{
      const saved=ownership.current;
      if(!saved||event.target===saved.node)return;
      // Removing the old node may move focus to BODY; that is the one automatic move we repair.
      if(event.target===document.body&&saved.node&&!saved.node.isConnected)return;
      cancel();
    };
    const events=['pointerdown','keydown','wheel','touchstart'];
    events.forEach(name=>document.addEventListener(name,cancel,true));document.addEventListener('focusin',focus,true);
    return()=>{events.forEach(name=>document.removeEventListener(name,cancel,true));document.removeEventListener('focusin',focus,true);ownership.current=null;previous.current=null;};
  },[]);
}

function OriginalMemberCard({portrait,name}:{portrait:string;name:string}) {
 const [open,setOpen]=useState(false);
 return <>
   <button className="gb-button gb-quiet" onClick={()=>setOpen(true)}>查看完整资料卡 ↗</button>
   {open&&<PhotoLightbox src={portrait.replace(/-display\.jpg$/,'-original.jpg')} label={name+' · 公司完整资料卡'} onClose={()=>setOpen(false)}/>}
 </>;
}

async function readGenblueCatalog(signal:AbortSignal,canEdit:boolean){
  const response=await fetch('/api/catalog?artist=genblue&shape=display-v1',{headers:artistCatalogHeaders,cache:'no-store',signal});
  if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw new Error('资料库暂时未能连接。');
  const data=await readCatalogBody(response,canEdit);
  if(!isGenblueCatalog(data))throw new Error('资料库尚未读取完整。');
  return data;
}

function useBluecutPage(initialSearch:string){
  const host=useArtistTimelineHostOptions();
  const url=useSyncExternalStore(subscribe,()=>location.pathname+location.search+location.hash,()=>host.serverRoute??(GENBLUE_PATH+initialSearch));
  const route=useMemo(()=>readGenblueRoute(url),[url]);
  const returnTo=genblueHref(route),rememberScroll=useArtistScroll(true,url);
  useGenblueLinkReturnFocus(url);
  // Focus only the committed destination. A delayed frame can run after Back,
  // when focusing the main element would cancel the original link's return.
  const focusMainFor=useRef<string|null>(null);
  useLayoutEffect(()=>{
    const destination=focusMainFor.current;
    focusMainFor.current=null;
    if(destination===url)document.getElementById('genblue-main')?.focus({preventScroll:true});
  },[url]);
  useEffect(()=>{if(route.section==='updates'&&route.event&&!linkFocusTarget(url)){const frame=requestAnimationFrame(()=>{const target=document.getElementById(route.event!);target?.scrollIntoView({block:'start',behavior:'instant'});target?.focus({preventScroll:true});});return()=>cancelAnimationFrame(frame);}},[route.section,route.event,route.year,url]);
  const {catalog:data,loading,error,onRetry:retry}=useCatalogRequest(host,readGenblueCatalog,'资料库暂时不可用。');
  const state={data,loading,error};
  function navigate(href:string,replace=false,scroll=true,focusKey?:string){
    if(!canLeave())return;
    if(href===location.pathname+location.search)return;
    rememberScroll();
    const source={...history.state};delete source.genblueLinkFocus;
    const focus=readGenblueLinkFocus({path:returnTo,href,key:focusKey},returnTo);
    if(focus)source.genblueLinkFocus=focus;
    history.replaceState(source,'',location.href);
    focusMainFor.current=scroll?href:null;
    const next=newArtistHistoryState(source);delete next.genblueOrigin;delete next.genblueLinkFocus;const target=readGenblueRoute(href);if(!replace&&target.valid&&(target.member||target.release||target.media))next.genblueOrigin={path:href,from:returnTo};history[replace?'replaceState':'pushState'](next,'',href);dispatchEvent(new Event('artist-location-change'));
    if(scroll)window.scrollTo({top:0,behavior:'instant'});
  }
  function localLink(event:MouseEvent<HTMLAnchorElement>,href:string,focusKey?:string){if(href.startsWith('/?')){rememberScroll();return;}if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();navigate(href,false,true,focusKey);}
  return {url,route,returnTo,state,rememberScroll,navigate,localLink,retry};
}

// Catalog changes must update existing links and images in place, including a focused card or failed photo.
const BluecutContext=createContext<ReturnType<typeof useBluecutPage>|null>(null);
function useBluecut(){
  const page=useContext(BluecutContext);
  if(!page)throw new Error('Missing GENBLUE page');
  return page;
}

function Link({href,children,className='',label,memberId,focusKey}:{href:string;children:ReactNode;className?:string;label?:string;memberId?:string;focusKey?:string}){
  const {localLink}=useBluecut();
  return <a href={href} className={className} aria-label={label} data-artist-member-trigger={memberId} data-genblue-link-trigger={focusKey} onClick={e=>localLink(e,href,focusKey)}>{children}</a>;
}

function BackLink({fallback,label}:{fallback:string;label:string}) {
  const {url,rememberScroll,navigate}=useBluecut();
  const origin=typeof history!=='undefined'?genblueReturnPath(history.state?.genblueOrigin,url):null;
  const destination=origin?readGenblueRoute(origin):null;
  const text=destination?.section==='updates'?'返回时间轴':destination?.release?'返回发行':label;
  return <div className="gb-return"><a className="gb-button gb-quiet gb-back" href={origin??fallback} onClick={event=>{
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();if(!canLeave())return;
    if(origin&&genblueReturnPath(history.state?.genblueOrigin,location.pathname+location.search)===origin&&history.length>1){rememberScroll();history.back();}else navigate(fallback);
  }}>← {text}</a></div>;
}

function RecordLink({media}:{media:GenblueMedia}){
  const {state,returnTo,rememberScroll}=useBluecut();
  const href=genblueRecordHref(state.data,media,returnTo), binding=resolveGenblueMedia(state.data,media);
  const sourceOnly=!href && !state.loading && !state.error;
  return <div className="gb-record">{href&&<a className="gb-button" data-film-primary="onsite" href={href} onClick={event=>{
    const current=genblueRecordHref(state.data,media,genblueHref(readGenblueRoute(location.pathname+location.search)));
    if(!href||current!==href||genblueHref(readGenblueRoute(location.pathname+location.search))!==returnTo||!canLeave()){event.preventDefault();return;}
    rememberScroll();
  }}>站内观看与评分</a>}
    <a className={sourceOnly?'gb-button':'gb-muted'} data-film-primary={sourceOnly?'source':undefined}
      href={media.url} target="_blank" rel="noopener noreferrer">{sourceOnly?'在 YouTube 观看原片 ↗':'YouTube 原片出处 ↗'}</a>
    {binding?<p className="gb-muted">我的{media.kind==='stage'?'舞台':' MV '}分 · {genblueScoreLabel(binding.score)}{state.data?.mode==='snapshot'?'（存档）':''}</p>:<p className="gb-muted">{state.loading?'正在读取作品记录…':state.error?'暂时无法读取站内观看与评分入口。':'此版本暂无站内播放或评分。'}</p>}</div>;
}

function MemberCard({member}:{member:typeof archive.members[number]}){
  const {route}=useBluecut();
  return <Link href={genblueMemberHref(member.id,route)} memberId={member.id} className="gb-member-card"><Picture src={`/artist/genblue/portraits/${member.stageName.toLowerCase()}.webp`} alt={`${member.cnName} / ${member.stageName} 公司档案人像`} identity={'genblue-member:'+member.id}/><div className="gb-member-names"><h3>{member.cnName}</h3><span>{member.stageName.toUpperCase()}</span></div><p>成员资料卡</p></Link>;
}

function Roster(){
  const {route,navigate}=useBluecut();
  const query=route.section==='members'?route.search.trim().toLowerCase():'';const members=archive.members.filter(m=>`${m.cnName} ${m.stageName}`.toLowerCase().includes(query));return <div className="gb-roster">{members.map(m=><MemberCard key={m.id} member={m}/>)}{!members.length&&<div className="gb-empty">没有匹配的成员。<button onClick={()=>navigate(genblueHref({search:''},route),true,false)}>清除搜索</button></div>}</div>;
}

function ReleaseRow({release,small=false}:{release:GenblueRelease;small?:boolean}){
  const {route}=useBluecut();
  return <Link href={genblueReleaseHref(release.key,route)} focusKey={'release:'+release.key} className={'gb-release-row'+(small?' is-small':'')}><Picture src={release.cover} alt={`${release.title} ${release.historical?'历史九人版本':'发行'}封面`} identity={'genblue-release:'+release.key}/><div><h3>{release.title}</h3>{release.date&&<time>{release.date}</time>}<span className="gb-text-link">查看发行 ↗</span></div></Link>;
}

function VideoRow({media}:{media:GenblueMedia}){
  const {route,state,returnTo}=useBluecut();
  const evidence=displayMediaEvidence(media);return <Link href={(media.kind==='mv'?(state.data?genblueRecordHref(state.data,media,returnTo):artistMvHref(null,archive.groupId,media.url,returnTo,media.workId)):null)??genblueMediaHref(media,route)} focusKey={'media:'+media.key} className={"gb-video-row"+(evidence?" has-preview":"")}>{evidence?<Picture className="gb-video-thumb" src={evidence.image.src} alt={evidence.image.alt} identity={"genblue-video:"+media.videoId}/>:<span className="gb-video-kind">{media.kind.toUpperCase()}</span>}<div><h3>{media.title}</h3><p>{media.typeLabel}</p>{media.date&&<time>{media.date}</time>}{!evidence&&<p>视频预览暂缺</p>}</div></Link>;
}

function Timeline({compact=false}:{compact?:boolean}){
  const {route}=useBluecut();
  return <ol className="gb-timeline">{genblueTimelineEntries(compact?genblueDefaultRoute:route).slice(0,compact?2:undefined).map(event=>{const release=archive.releases.find(r=>r.key===event.releaseKey);return <li key={event.id} id={event.id} tabIndex={-1}><time>{event.date}</time><h3>{event.title}</h3>{!compact&&archive.media.filter(m=>event.workIds.some(id=>id===m.workId)&&m.releaseKey===event.releaseKey).map(m=><Link key={m.key} className="gb-event-media" focusKey={'event-media:'+event.id+':'+m.key} href={genblueMediaHref(m)}>{m.title} · {m.typeLabel}</Link>)}{release&&<Link className="gb-button gb-quiet" focusKey={'event-release:'+event.id} href={genblueReleaseHref(release.key)}>{release.title} ↗</Link>}</li>;})}</ol>;
}

function Home(){
  const {state}=useBluecut();
  const focus=archive.releases.find(r=>r.key==='genblue-cococo-korea')!;return <>
<section className="gb-hero"><div className="gb-hero-type"><h1>GEN<br/>BLUE</h1><h2>幻蓝小熊</h2><p>{archive.company}</p><Link className="gb-button" href={genblueHref({section:'members'})}>认识成员 ↗</Link></div><Picture priority src={archive.hero} alt="GENBLUE 官方团体资料图，完整构图" identity="genblue-hero"/></section>
<ArtistInformation slug="genblue" catalog={state.data}/>
<section className="gb-section"><h2>成员</h2><Roster/></section>
<section className="gb-section"><h2>影像</h2><div className="gb-video-list">{archive.media.slice(0,2).map(m=><VideoRow key={m.key} media={m}/>)}</div></section>
<section className="gb-section"><h2>发行作品</h2><div className="gb-release-focus"><div className="gb-feature-release"><Link href={genblueReleaseHref(focus.key)} focusKey={'feature-cover:'+focus.key}><Picture src={focus.cover} alt="COCOCO 发行封面" identity="genblue-release:genblue-cococo-korea"/></Link><h3>COCOCO</h3><time>{focus.date}</time><Link className="gb-button" href={genblueReleaseHref(focus.key)} focusKey={'feature-action:'+focus.key}>查看发行 ↗</Link></div><div className="gb-focus-list">{archive.releases.filter(r=>r.key!==focus.key).map(r=><ReleaseRow key={r.key} release={r} small/>)}</div></div></section>
<section className="gb-section"><h2>时间轴</h2><Timeline compact/><Link className="gb-button gb-quiet" href={genblueHref({section:'updates'})}>完整时间轴 ↗</Link></section>
</>;
}

function MemberDetail(){
  const {route,returnTo,state,rememberScroll}=useBluecut();
  const m=archive.members.find(m=>m.id===route.member);if(!m)return <div className="gb-empty">这个成员不在本团档案中。</div>;const record=genblueMemberRecordHref(state.data,m.id,returnTo),works=genblueMemberMedia(state.data,m.id);return <>
  <BackLink fallback={genblueHref({section:'members',search:route.search})} label="返回成员"/><Heading index="03" title={m.cnName} subtitle={m.stageName.toUpperCase()}/>
  <section className="gb-member-detail" data-member-layout="ordered-v1" data-member-id={m.id} data-member-module="identity"><Picture priority src={`/artist/genblue/portraits/${m.stageName.toLowerCase()}.webp`} alt={`${m.cnName} / ${m.stageName} 公司档案人像`} identity={'genblue-member:'+m.id}/><div className="gb-member-bio" data-member-module="basic">{m.role&&<h2>{m.role}</h2>}<p>{m.profile}</p>{m.country&&<p className="gb-fact">国籍　{m.country}</p>}{m.birthDate&&<p className="gb-fact">出生日期　{m.birthDate}</p>}<OriginalMemberCard key={m.id} portrait={m.portrait} name={m.stageName}/>{record&&<a className="gb-text-link" href={record} onClick={e=>{if(genblueMemberRecordHref(state.data,m.id,genblueHref(readGenblueRoute(location.pathname+location.search)))!==record||genblueHref(readGenblueRoute(location.pathname+location.search))!==returnTo||!canLeave())e.preventDefault();else rememberScroll();}}>个人档案与记录 ↗</a>}</div></section>
  {works.length>0&&<section className="gb-section"><h2>参与的 MV</h2><div className="gb-video-list" data-member-module="works">{works.map(({media,record})=><div key={media.key}><VideoRow media={media}/>{record?<p className="gb-muted">表现 {genblueScoreLabel(record.performance)} · 造型 {genblueScoreLabel(record.styling)}</p>:<p className="gb-muted">成员参与信息来自 MV 报道，尚无个人评分记录。</p>}</div>)}</div></section>}
  <section className="gb-section"><h2>继续认识成员</h2><Link className="gb-button gb-quiet" href={genblueHref({section:'members'})}>全部成员 ↗</Link></section>


{state.data&&<MemberPublicCredits memberId={m.id} data={state.data} renderLink={(work,label)=><a href={artistWorkUrl(work,false,returnTo)}>{label}</a>}/>}
<ScopedMemberCareerFacts data={state.data} memberId={m.id} groupId="rec28ldfRTiCKv" part="history"/>

<ScopedMemberCareerFacts data={state.data} memberId={m.id} groupId="rec28ldfRTiCKv" part="sources"/>
<div className="gb-next-members">{archive.members.filter(member=>member.id!==m.id).slice(0,2).map(member=><Link key={member.id} href={genblueMemberHref(member.id,route)}>{member.cnName} / {member.stageName}</Link>)}</div>
</>;
}

function Library() {
  const {route,state,navigate,localLink}=useBluecut();
  const showVideos = route.format !== 'release';
  const waitingForQueue = showVideos && route.queue !== 'all' && !state.data;
  const showReleases = route.format === 'release' || (route.format === 'all' && route.queue === 'all');
  const query = route.search.trim().toLowerCase();
  const releases = showReleases ? archive.releases.filter(row => row.title.toLowerCase().includes(query)) : [];
  const media = showVideos ? archive.media.filter(row => genblueMediaMatches(state.data, row, route)) : [];
  return <>
    <Heading index="04" title="作品"/>
    <ArtistLibraryFilters className="gb-library-tabs" selected={route.format} onNavigate={localLink}
      hrefFor={format => genblueHref({format, queue:format === 'release' ? 'all' : route.queue, media:null, release:null}, route)}/>
    <div className="gb-library-tools">
      <label htmlFor="gb-work-search">{route.format === 'release' ? '寻找发行' : '寻找发行或影像'}</label>
      <input id="gb-work-search" value={route.search} maxLength={200} placeholder={route.format === 'release' ? '搜索发行名称' : '搜索歌曲或版本'}
        onChange={e => navigate(genblueHref({search:e.target.value}, route), true, false)}/>
      {route.search && <Link className="gb-text-link" href={genblueHref({search:''}, route)}>清除搜索</Link>}
    </div>
    {waitingForQueue ? (state.loading && <p className="gb-muted" role="status">正在读取观看记录…</p>) :
      <p className="gb-muted" role="status">{showReleases ? libraryResultLabel(route.format, media.length, releases.length) : `${media.length} 个影像`}</p>}
    {showVideos && <section className="gb-section">
      <h2>{route.format === 'all' ? 'MV 与舞台' : route.format === 'mv' ? 'MV' : '舞台'}</h2>
      <div className="gb-queues" aria-label="观看队列">{queues.map(([queue,label]) =>
        <button key={queue} aria-pressed={route.queue === queue} onClick={() => navigate(genblueHref({queue}, route), true, false)}>{label}</button>
      )}</div>
      {route.queue !== 'all' && <p className="gb-muted">按当前影像类型的评分筛选；观看标记沿用整首作品的共同记录。</p>}
      <div className="gb-video-list">{media.map(row => <VideoRow key={row.key} media={row}/>)}</div>
      {!waitingForQueue && !media.length && <p className="gb-empty">没有符合条件的影像。</p>}
    </section>}
    {showReleases && <div className="gb-release-index">
      {releases.map(row => <ReleaseRow key={row.key} release={row}/>)}
      {!releases.length && <p className="gb-empty">没有符合条件的发行。</p>}
    </div>}
  </>;
}

function ReleaseDetail(){
  const {route}=useBluecut();
  const release=archive.releases.find(r=>r.key===route.release);if(!release)return <p className="gb-empty">未找到这个发行档案。</p>;const related=archive.media.filter(m=>m.releaseKey===release.key);return <><BackLink fallback={genblueHref({section:'works',format:route.format,search:route.search})} label="返回作品"/><Heading index="05" title={release.title}/><section className="gb-release-detail"><Picture priority src={release.cover} alt={`${release.title} ${release.historical?'历史九人版本':'发行'}封面`} identity={'genblue-release:'+release.key} style={{maxWidth:release.maxWidth}}/><div><p className="gb-release-date">{release.date||'发行日期尚未确认'}</p>{related.length>0&&<Link className="gb-button" href={genblueMediaHref(related[0])} focusKey={'release-primary:'+release.key}>查看关联作品与评分 ↗</Link>}{release.historical&&<p className="gb-muted">《For You》封面为九人时期照片。</p>}<a className="gb-text-link" href={release.sourceUrl} target="_blank" rel="noopener noreferrer">发行资料来源 ↗</a></div></section><section className="gb-section"><h2>相关影像</h2><div className="gb-video-list">{related.map(m=><VideoRow key={m.key} media={m}/>)}</div>{!related.length&&<p className="gb-muted">暂无相关 MV 或舞台。</p>}</section></>;
}

function MediaDetail(){
  const {route,state}=useBluecut();
  const media=archive.media.find(m=>m.key===route.media&&m.kind===route.format);if(!media)return <p className="gb-empty">未找到这个影像版本。</p>;const release=archive.releases.find(r=>r.key===media.releaseKey),evidence=displayMediaEvidence(media);return <><BackLink fallback={genblueHref({section:'works',format:route.format,search:route.search,queue:route.queue})} label="返回作品"/><Heading index={media.kind==='stage'?'07':'06'} title={media.title}/><p className="gb-media-type">{media.typeLabel}</p>{media.date&&<time className="gb-muted">{media.date}</time>}<section className="gb-video-panel">{evidence?<figure className="gb-video-photo"><a href={evidence.image.src} target="_blank" rel="noopener noreferrer" aria-label="查看完整图片"><Picture src={evidence.image.src} alt={evidence.image.alt} identity={"genblue-video:"+media.videoId}/></a><figcaption>{evidence.image.caption} {evidence.sourceUrl!==media.url&&<a href={evidence.sourceUrl} target="_blank" rel="noopener noreferrer">图片来源 ↗</a>}</figcaption></figure>:<p>视频预览暂缺</p>}<RecordLink media={media}/></section>{media.kind==='mv'&&<section className="gb-section"><h2>本 MV 成员</h2><div className="gb-next-members">{genblueMediaMembers(state.data,media).map(member=>{const profile=archive.members.find(m=>m.id===member.id)!;return <Link key={member.id} memberId={member.id} href={genblueMemberHref(member.id)}>{profile.cnName} / {profile.stageName}</Link>;})}</div>{!genblueMediaMembers(state.data,media).length&&<p className="gb-muted">{state.loading?'正在读取本 MV 成员…':!state.data||state.error?'暂时无法读取本 MV 成员。':'暂无已关联的本 MV 成员。'}</p>}</section>}<section className="gb-section"><h2>所属发行</h2>{release?<ReleaseRow release={release}/>:<p className="gb-muted">所属发行尚未精确确认。</p>}</section></>;
}

export default function GenblueBluecutExperience({initialSearch=''}:{initialSearch?:string}={}){
  const page=useBluecutPage(initialSearch);
  const {route,state,navigate,localLink,retry}=page;
  return <BluecutContext.Provider value={page}><ImageRecoveryProvider><div className="genblue-bluecut" data-genblue-native="bluecut"><a className="gb-skip" href="#genblue-main" onClick={event=>{event.preventDefault();const main=document.getElementById('genblue-main');main?.focus({preventScroll:true});main?.scrollIntoView({block:'start',behavior:'instant'});}}>跳到内容</a><aside className="gb-navigation"><Link className="gb-brand" href={GENBLUE_PATH}><img src="/artist/genblue/portraits/company-wordmark.png" width={400} height={65} alt="GENBLUE"/></Link><nav aria-label="GENBLUE 导航">{nav.map(([key,label])=><a key={key} href={genblueHref({section:key})} aria-current={route.section===key?'page':undefined} onClick={e=>localLink(e,genblueHref({section:key}))}>{label}</a>)}</nav></aside><main className="gb-main" id="genblue-main" tabIndex={-1}>
    {!route.valid?<div className="gb-empty"><h1>这个链接暂不可用</h1><Link className="gb-button" href={GENBLUE_PATH}>返回 GENBLUE 首页</Link></div>:route.member?<MemberDetail/>:route.release?<ReleaseDetail/>:route.media?<MediaDetail/>:route.section==='members'?<><Heading index="02" title="成员"/><label className="gb-search-label" htmlFor="gb-member-search">中文名或艺名</label><input id="gb-member-search" className="gb-member-search" placeholder="寻找成员" value={route.search} onChange={e=>navigate(genblueHref({search:e.target.value},route),true,false)}/><Roster/></>:route.section==='works'?<Library/>:route.section==='updates'?<><Heading index="08" title="时间轴"/><Timeline/></>:<Home/>}
    {state.error&&<aside className="gb-read-error" role="status"><p>{state.error} 仍可浏览团体档案。重新加载后可查看评分。</p><button className="gb-button gb-quiet" onClick={retry}>重新读取资料库</button></aside>}
    <footer className="gb-footer"><Link href={GENBLUE_PATH}>GENBLUE</Link><p>成员 / 作品 / 时间轴</p><div className="gb-site-links"><a href={routeUrl({nav:'groups',work:null,member:null,video:'mv'})} onClick={e=>{if(!canLeave())e.preventDefault();}}>返回团体索引 ↗</a><a href={archive.sourceUrl} target="_blank" rel="noopener noreferrer">团体资料来源 ↗</a><span>公开可读，只有本人可编辑</span></div></footer><ImageRecoveryControls/></main></div></ImageRecoveryProvider></BluecutContext.Provider>;
}

function displayMediaEvidence(media:GenblueMedia){
 const editorial=genblueMediaEvidence(media);
 if(editorial)return editorial;
 const src=publicVideoCover(media.videoId)?.src??(media.sourceKey===media.videoId?cachedVideoPreview(media.videoId):null);
 if(!src)return null;
 return {sourceUrl:media.url,image:{src,alt:media.title+' · 对应视频封面',caption:'对应视频封面'}};
}
