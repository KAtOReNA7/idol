'use client';
import {publicCustomArtistText} from '@/lib/idol/custom-artist-copy';
import {ArtistRosterMemberLink,returnToArtistRoster} from '../artist-roster-link';
import {ScopedMemberCareerFacts} from '@/components/member-career-facts';
import {MemberPublicCredits} from '@/components/public-work-credits';
import {ArtistInformation,ArtistHomeTimeline} from '@/components/artist-information';
import {useState,useSyncExternalStore,type ReactNode} from 'react';
import {ArtistTimelineHost,ArtistTimelineHostProvider,useArtistTimelineHostOptions} from '../artist-timeline-host';
import {ReliableImage,ImageRecoveryProvider,ImageRecoveryControls} from '../reliable-image';
import {PhotoLightbox} from '../photo-lightbox';
import {OriginalPhotoLink} from '../original-photo-link';
import {useArtistScroll} from '../use-artist-scroll';
import {artistMemberUrl,artistWorkUrl,artistWorkRows} from '../../lib/idol/artist-preview';
import {artistMvHref} from '../../lib/idol/artist-mv-link';
import {editorialFilmWorkId} from '../../lib/idol/editorial-film-link';
import {useArtistPageCatalog} from '../use-artist-page-catalog';
import {routeUrl} from '../../lib/idol/journey';
import {safeArtistReturn} from '../../lib/idol/artist-navigation';
import type {CandidateContent} from '../../lib/idol/candidate/types';
import type {CatalogView} from '../../lib/idol/types';
import data from '../../data/weeekly-public.json';
import currentTimeline from '../../data/weeekly-timeline-public.json';
type Person=typeof data.members[number];type Release=typeof data.releases[number];type Film=typeof data.media[number];
const base='/artists/weeekly',groupId=data.group.id;
const href=(section='overview',extra:Record<string,string>={})=>base+'?'+new URLSearchParams({section,...extra});
function subscribe(fn:()=>void){window.addEventListener('popstate',fn);window.addEventListener('artist-location-change',fn);return()=>{window.removeEventListener('popstate',fn);window.removeEventListener('artist-location-change',fn);};}
function Arrow({external=false}:{external?:boolean}){return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d={external?'M6 18 18 6M6 6h12v12':'M4 12h16M14 6l6 6-6 6'} stroke="currentColor" strokeWidth="1.5"/></svg>;}
function Link({to,children,external=false,rosterBack=false}:{to:string;children:ReactNode;external?:boolean;rosterBack?:boolean}){return <a className="wk-link" href={to} onClick={rosterBack?returnToArtistRoster:undefined} {...(external?{target:'_blank',rel:'noopener noreferrer'}:{})}>{children}<Arrow external={external}/></a>;}
function Picture({item,alt,priority=false}:{item:{image:string;width:number;height:number};alt:string;priority?:boolean}){return <ReliableImage className="wk-image" src={item.image||undefined} width={item.width} height={item.height} alt={alt} identityKey={item.image} priority={priority}/>;}
function Heading({en,children,description}:{number?:string;en:string;children:ReactNode;description?:string}){return <div className="wk-heading"><h2><span lang="en">{en}</span><span aria-hidden="true"> / </span>{children}</h2>{description&&<p>{description}</p>}</div>;}
function OfficialHero({onOriginal,catalog,returnTo,useHomePreviews}:{onOriginal:()=>void;catalog:CatalogView|null;returnTo:string;useHomePreviews:boolean}){
 const photo=(useHomePreviews && data.hero.preview) || data.hero;
 const mv=data.media.find(film=>film.releaseId===data.hero.releaseId&&film.kind==='mv'&&film.videoId==='WPGkYxm8xps');
 const watch=mv&&artistMvHref(catalog,groupId,mv.url,returnTo);
 return <section className="wk-hero">
  <div className="wk-hero-photo">
   <OriginalPhotoLink className="wk-group-original" href={data.hero.image} onOpen={onOriginal} aria-label="查看 Weeekly 六人团照原图"><Picture item={photo} alt="Weeekly · Bliss ON 六人官方概念照" priority/></OriginalPhotoLink>
   <div className="wk-hero-caption"><div className="wk-hero-title"><h1><img src="/artist/weeekly/identity/official-mark.png" alt="Weeekly" width={580} height={144}/></h1><p>《Bliss》ON 概念照 · 2024</p></div><nav aria-label="Weeekly 精选作品">
    {mv&&<Link to={watch??mv.url} external={!watch}>{mv.title} 韩文原版 MV</Link>}
    <Link to={href('records',{release:data.hero.releaseId})}>Bliss 发行详情</Link>
   </nav></div>
  </div>
 </section>;
}
function Search({query,label}:{query:string;label:string}){function change(q:string){const u=new URL(location.href);if(q)u.searchParams.set('q',q);else u.searchParams.delete('q');history.replaceState(history.state,'',u.pathname+u.search);window.dispatchEvent(new Event('artist-location-change'));}return <label className="wk-search"><span>{label}</span><input value={query} type="search" maxLength={200} placeholder="输入中文名、名称或关键词" onChange={e=>change(e.target.value)}/>{query&&<button onClick={()=>change('')} type="button">清除</button>}</label>;}
function PersonCard({person,query='',historicalRoster=false}:{person:Person;index:number;query?:string;historicalRoster?:boolean}){return <article className="wk-person" data-member-id={person.id}><ArtistRosterMemberLink memberId={person.id} href={href('members',{member:person.id,...(query?{q:query}:{}),...(historicalRoster?{roster:'history'}:{})})} aria-label={person.cnName+' · 成员详情'}><div className="wk-print"><Picture item={person} alt={person.cnName+' · '+person.photoLabel}/></div><h3>{person.cnName}</h3><p>{person.stageName}</p></ArtistRosterMemberLink></article>;}
function ReleaseCard({release,query=''}:{release:Release;index:number;query?:string}){return <article className="wk-release" data-release-id={release.id}><a href={href('records',{release:release.id,...(query?{q:query}:{})})}><Picture item={release} alt={release.title+' 发行封面'}/><h3>{release.title}</h3><p>{release.date.replaceAll('-','.')} · {release.type}</p></a></article>;}
function FilmCard({film,matched,returnTo}:{film:Film;matched:string|null;returnTo:string}){
 const to=matched?artistWorkUrl({id:matched},film.kind==='stage',returnTo):film.url;
 return <article className="wk-film" data-media-id={film.id}><a href={to} {...(!matched?{target:'_blank',rel:'noopener noreferrer'}:{})}><Picture item={film} alt={film.title+(film.kind==='mv'?' MV':' 舞台')+' 视频缩略图'}/></a><div><p className="wk-kicker">{film.kind==='mv'?'MUSIC VIDEO':'LIVE / PERFORMANCE'}</p><h3>{film.title}</h3><p>{film.date?'视频记录日期 · '+film.date:'日期未收录'}</p><p className="wk-version">{film.version}</p><Link to={to} external={!matched}>{matched?'观看与评分':'打开来源视频'}</Link></div></article>;}
export default function WeeeklyDesign({initialSearch='',content,useHomePreviews=false}:{initialSearch?:string;content:CandidateContent;useHomePreviews?:boolean}){
 const host=useArtistTimelineHostOptions();
 const {catalog,loading,error,onRetry}=useArtistPageCatalog('weeekly',host);
 const location=useSyncExternalStore(subscribe,()=>window.location.href,()=>host.serverRoute??(base+initialSearch)),params=new URL(location,'https://site.invalid').searchParams,section=params.get('section')??'overview',query=(params.get('q')??'').slice(0,200),returnTo=safeArtistReturn(base+new URL(location,'https://site.invalid').search)??base;
 const person=data.members.find(p=>p.id===params.get('member')),release=data.releases.find(r=>r.id===params.get('release')),active=person?'members':release?'records':section;
 const [lightbox,setLightbox]=useState<{src:string;label:string}|null>(null);
 const original=(item:{image:string},label:string)=><OriginalPhotoLink className="wk-link" href={item.image} aria-label={'查看'+label+'原图'} onOpen={src=>setLightbox({src,label:label+' · 原图'})}>查看原图 <Arrow external/></OriginalPhotoLink>;
 const match=(s:string)=>s.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
 const related=person?catalog?.works.filter(w=>w.groupIds.includes(groupId)&&catalog.ratings.some(r=>r.memberIds.length===1&&r.memberIds[0]===person.id&&r.workIds.length===1&&r.workIds[0]===w.id))??[]:[];
 const queue=['tonight','rewatch','unrated'].includes(params.get('queue')??'')?params.get('queue')!:'all',format=['mv','stage'].includes(params.get('format')??'')?params.get('format')!:'all';
 const staticFilms=!person&&(!!release||section==='overview'||(section==='works'&&queue==='all'));
 const remember=useArtistScroll(!!catalog||section==='members'||staticFilms,location);
 const selected=artistWorkRows(catalog?.works.filter(w=>w.groupIds.includes(groupId))??[],queue,query),selectedIds=new Set(selected.map(w=>w.id)),films=data.media.filter(f=>(format==='all'||f.kind===format)&&match(f.title+' '+f.version)&&(queue==='all'||selectedIds.has(f.workId)));
 const historical=params.get('roster')==='history';
 const visibleMembers=data.members.filter(p=>(historical||!p.earlyOnly)&&match(p.cnName+' '+p.stageName));
 const memberList=(all=false)=><div className="wk-people-grid">{(all?data.members.filter(p=>!p.earlyOnly):visibleMembers).map(p=><PersonCard key={p.id} person={p} index={data.members.indexOf(p)} query={all?'':query} historicalRoster={!all&&historical}/>)}</div>;
 const releases=(items:Release[])=><div className="wk-releases">{items.map(r=><ReleaseCard key={r.id} release={r} index={data.releases.indexOf(r)} query={query}/>)}</div>;
 const filmList=(items:Film[])=><div className="wk-films">{items.map(f=><FilmCard key={f.id} film={f} matched={editorialFilmWorkId(catalog??(loading||error?null:undefined),groupId,f)} returnTo={returnTo}/>)}</div>;
 return <ArtistTimelineHostProvider value={{...host,catalog,input:host.input??currentTimeline}}><ImageRecoveryProvider><div className="weeekly-site" onClickCapture={e=>{if((e.target as Element).closest('a'))remember();}}><a className="wk-skip" href="#wk-main">跳到内容</a>
 <header className="wk-header"><div className="wk-masthead"><a className="wk-brand" href={base} aria-label="Weeekly 首页"><img src="/artist/weeekly/identity/official-mark.png" alt="Weeekly" width={113} height={28} style={{display:'inline-block',verticalAlign:'middle'}}/></a><Link to="/?view=groups">团体索引</Link></div><nav aria-label="WEEEKLY 导航">{[['overview','首页'],['members','成员'],['works','影像'],['records','发行'],['updates','时间轴']].map(([key,label])=><a key={key} href={href(key)} aria-current={key===active?'page':undefined}>{label}</a>)}</nav></header>
 <main id="wk-main" className="wk-main" tabIndex={-1}>{params.has('member')&&!person||params.has('release')&&!release?<section className="wk-section"><h1>未找到此内容</h1><Link to={base}>返回 WEEEKLY 首页</Link></section>:person?<>
 <section className="wk-section"><div className="wk-page-top"><p className="wk-kicker">MEMBER PROFILE</p><Link rosterBack to={href('members',{...(query?{q:query}:{}),...(historical?{roster:'history'}:{})})}>返回成员目录</Link></div><div className="wk-person-detail" data-member-layout="ordered-v1" data-member-id={person.id} data-member-module="identity"><div className="wk-print"><Picture item={person} alt={person.cnName+' · '+person.photoLabel} priority/>{person.image&&original(person,person.cnName)}</div><div className="wk-identity" data-member-module="basic"><h1>{person.cnName}</h1><h2>{person.stageName}</h2><p>{person.country} · {person.earlyOnly?'早期七人时期':'早期七人、后期六人时期'}</p><p>{person.photoLabel}<br/>{person.photoDate?'照片公开日 · '+person.photoDate:'拍摄日期未载'}</p>{catalog?.members.some(m=>m.id===person.id)&&<Link to={artistMemberUrl(person.id,returnTo)}>作品与评分</Link>}<ScopedMemberCareerFacts data={catalog} memberId={person.id} groupId="recvxyEBDZPbu5" part="intro"/></div></div></section>
 <section className="wk-section"><Heading en="Related films">已关联作品</Heading>{related.length?filmList(data.media.filter(f=>f.kind==='mv'&&related.some(w=>w.id===f.workId))):catalog&&!loading&&!error&&<p>暂未收录关联作品。</p>}<Link to={href('members',{member:data.members[(data.members.indexOf(person)+1)%data.members.length].id,roster:'history'})}>下一位 · {data.members[(data.members.indexOf(person)+1)%data.members.length].cnName}</Link></section>


{catalog&&<MemberPublicCredits memberId={person.id} data={catalog} renderLink={(work,label)=><a href={artistWorkUrl(work,false,returnTo)}>{label}</a>}/>}
<ScopedMemberCareerFacts data={catalog} memberId={person.id} groupId="recvxyEBDZPbu5" part="history"/>
<section className="member-profile-sources" data-member-module="sources"><Link to={person.sourceUrl} external>照片来源</Link></section>
<ScopedMemberCareerFacts data={catalog} memberId={person.id} groupId="recvxyEBDZPbu5" part="sources"/>

</>:release?<><section className="wk-section"><div className="wk-page-top"><p className="wk-kicker">RECORD / {release.type}</p><Link to={href('records',query?{q:query}:{})}>返回发行目录</Link></div><div className="wk-release-detail"><div className="wk-print"><Picture item={release} alt={release.title+' 发行封面'} priority/>{original(release,release.title)}</div><div className="wk-identity"><h1>{release.title}</h1><p>{release.credit}</p><p>{release.type} · {release.dateLabel}<br/>{release.date.replaceAll('-','.')}</p>{publicCustomArtistText(release.note)&&<p>{publicCustomArtistText(release.note)}</p>}<Link to={release.sourceUrl} external>发行来源 · Bugs</Link></div></div>{release.id===data.hero.releaseId&&<OriginalPhotoLink className="wk-release-banner" href={data.banner.image} onOpen={src=>setLightbox({src,label:'Bliss 第六张迷你专辑官方横幅'})} aria-label="查看 Bliss 官方发行横幅原图"><Picture item={data.banner.preview} alt="Bliss 第六张迷你专辑官方横幅"/></OriginalPhotoLink>}</section><section className="wk-section"><Heading en="Track list">{release.scope==='compilation'?'本团收录曲目':'曲目'}</Heading><ol className="wk-tracks">{release.tracks.map((track,i)=><li key={i}><span>{String(i+1).padStart(2,'0')}</span>{track}</li>)}</ol>{data.media.some(f=>f.releaseId===release.id)&&<><Heading en="RELATED FILMS">相关影像</Heading>{filmList(data.media.filter(f=>f.releaseId===release.id))}</>}</section></>:section==='members'?<section className="wk-section"><Heading en="Members">成员档案</Heading><p className="wk-intro">六位《Bliss》时期成员；申智阭保留在完整七人档案。</p><div className="wk-roster" aria-label="成员时期"><a href={href('members',query?{q:query}:{})} aria-current={!historical?'page':undefined}>Bliss 六人时期</a><a href={href('members',{roster:'history',...(query?{q:query}:{})})} aria-current={historical?'page':undefined}>完整七人档案</a></div><Search query={query} label="搜索成员"/>{memberList()}{!visibleMembers.length&&<p role="status">没有符合条件的成员。</p>}</section>:section==='records'?<section className="wk-section"><Heading en="Discography">发行目录</Heading><Search query={query} label="搜索发行"/>{[['korea','专辑与单曲'],['ost','原声与合作'],['compilation','节目与合辑']].map(([scope,label])=>{const rows=data.releases.filter(r=>r.scope===scope&&match(r.title+' '+r.credit+' '+r.tracks.join(' ')));return rows.length?<section key={scope} className="wk-release-group"><h3>{label}</h3>{releases(rows)}</section>:null;})}{!data.releases.some(r=>match(r.title+' '+r.credit+' '+r.tracks.join(' ')))&&<p role="status">没有符合条件的发行。</p>}</section>:section==='works'?<section className="wk-section"><Heading en="Films & live">影像与舞台</Heading><Search query={query} label="搜索影像"/><form className="wk-filters" onSubmit={e=>{e.preventDefault();const form=new FormData(e.currentTarget);history.pushState(null,'',href('works',{...(query?{q:query}:{}),...(form.get('queue')!=='all'?{queue:String(form.get('queue'))}:{}),...(form.get('format')!=='all'?{format:String(form.get('format'))}:{})}));window.dispatchEvent(new Event('artist-location-change'));}}><label>内容<select name="format" key={format} defaultValue={format}><option value="all">全部影像</option><option value="mv">MV</option><option value="stage">舞台</option></select></label><label>观看队列<select name="queue" key={queue} defaultValue={queue}><option value="all">全部作品</option><option value="tonight">待看</option><option value="rewatch">高分重温</option><option value="unrated">看过待评分</option></select></label><button className="wk-link" type="submit">筛选 →</button></form>{filmList(films)}{!films.length&&(queue==='all'||(catalog&&!loading&&!error))&&<p role="status">没有符合条件的影像。</p>}</section>:section==='updates'?<section className="wk-section wk-timeline"><Heading en="Timeline">时间轴</Heading><ArtistTimelineHost groupId={content.groupId} catalog={catalog} loading={loading} error={error}/></section>:<>
<OfficialHero catalog={catalog} returnTo={returnTo} useHomePreviews={useHomePreviews} onOriginal={()=>setLightbox({src:data.hero.image,label:'Weeekly · Bliss ON 官方团照原图'})}/>
<ArtistInformation slug="weeekly" catalog={catalog}/>
<section className="wk-section"><Heading en="MEMBERS" description="Bliss 六人时期">成员</Heading>{memberList(true)}<div className="wk-section-end"><Link to={href('members',{roster:'history'})}>完整七人档案</Link></div></section>
<section className="wk-section"><Heading en="Video">影像</Heading>{filmList(data.media.filter(f=>f.kind==='mv').slice(0,2))}<Link to={href('works')}>全部影像与舞台</Link></section>
<section className="wk-section"><Heading en="DISCOGRAPHY">发行</Heading>{releases(data.releases.filter(r=>r.scope==='korea').slice(0,3))}<Link to={href('records')}>全部 {data.releases.length} 项发行与版本</Link></section>
<ArtistHomeTimeline slug="weeekly" catalog={catalog}/>
</>}{loading&&<p className="wk-status" role="status">正在读取观看记录…</p>}{error&&<div className="wk-status" role="alert">{error}<button className="wk-link" onClick={onRetry}>重新读取</button></div>}</main>
 <footer className="wk-footer"><div><strong>WEEEKLY</strong><p>WEEEKLY · 作品与成员</p></div><div><a href={data.sources.profile} target="_blank" rel="noopener noreferrer">官方 Weverse ↗</a><a href={data.sources.photos} target="_blank" rel="noopener noreferrer">Genie 官方发行专题 ↗</a><a href={routeUrl({nav:'groups',member:null,work:null,video:'mv'})}>返回团体索引 →</a></div></footer></div>{lightbox&&<PhotoLightbox {...lightbox} onClose={()=>setLightbox(null)}/>}<ImageRecoveryControls/></ImageRecoveryProvider></ArtistTimelineHostProvider>;
}
