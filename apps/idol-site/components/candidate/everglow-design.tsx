'use client';
import {PhotoSourceDisclosure} from '@/components/photo-source-disclosure';
import {ArtistRosterMemberLink,returnToArtistRoster} from '../artist-roster-link';
import {OriginalPhotoLink} from '@/components/original-photo-link';
import {ScopedMemberCareerFacts} from '@/components/member-career-facts';
import {MemberPublicCredits} from '@/components/public-work-credits';
import {ArtistInformation,ArtistHomeTimeline} from '@/components/artist-information';
import {useState,useSyncExternalStore,type ReactNode} from 'react';
import {ArtistTimelineHost,ArtistTimelineHostProvider,useArtistTimelineHostOptions} from '../artist-timeline-host';
import {ReliableImage,ImageRecoveryProvider,ImageRecoveryControls} from '../reliable-image';
import {PhotoLightbox} from '../photo-lightbox';
import {useArtistScroll} from '../use-artist-scroll';
import {artistMemberUrl,artistWorkUrl,artistWorkRows} from '../../lib/idol/artist-preview';
import {artistMvHref} from '../../lib/idol/artist-mv-link';
import {isAlbumAudioCard} from '../../lib/idol/album-audio';
import {editorialFilmWorkId} from '../../lib/idol/editorial-film-link';
import {useArtistPageCatalog} from '../use-artist-page-catalog';
import {routeUrl} from '../../lib/idol/journey';
import {safeArtistReturn} from '../../lib/idol/artist-navigation';
import type {CandidateContent} from '../../lib/idol/candidate/types';
import type {CatalogView} from '../../lib/idol/types';
import data from '../../data/everglow-public.json';
type Person=typeof data.members[number];type Release=typeof data.releases[number];type Film=typeof data.media[number];
const base='/artists/everglow',groupId=data.group.id;
const href=(section='overview',extra:Record<string,string>={})=>base+'?'+new URLSearchParams({section,...extra});
function subscribe(fn:()=>void){window.addEventListener('popstate',fn);window.addEventListener('artist-location-change',fn);return()=>{window.removeEventListener('popstate',fn);window.removeEventListener('artist-location-change',fn);};}
function Arrow({external=false}:{external?:boolean}){return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d={external?'M6 18 18 6M6 6h12v12':'M4 12h16M14 6l6 6-6 6'} stroke="currentColor" strokeWidth="1.5"/></svg>;}
function Link({to,children,external=false,rosterBack=false}:{to:string;children:ReactNode;external?:boolean;rosterBack?:boolean}){return <a className="eg-link" href={to} onClick={rosterBack?returnToArtistRoster:undefined} {...(external?{target:'_blank',rel:'noopener noreferrer'}:{})}>{children}<Arrow external={external}/></a>;}
function Picture({item,alt,priority=false}:{item:{image:string;width:number;height:number};alt:string;priority?:boolean}){return <ReliableImage className="eg-image" src={item.image||undefined} width={item.width} height={item.height} alt={alt} identityKey={item.image} priority={priority}/>;}
function Heading({number,en,children}:{number?:string;en:string;children:ReactNode}){return <div className="eg-heading"><p>{number&&<span>{number} / </span>}{en}</p><h2>{children}</h2></div>;}
function OfficialHero({onOriginal,catalog,returnTo}:{onOriginal:(src:string)=>void;catalog:CatalogView|null;returnTo:string}){
 const release=data.releases.find(item=>item.title==='CODE')!;
 const mv=data.media.find(film=>film.releaseId===release.id&&film.kind==='mv'&&film.videoId==='pe3EWBY7SIc');
 const watch=mv&&artistMvHref(catalog,groupId,mv.url,returnTo);
 return <section className="eg-hero">
  <OriginalPhotoLink className="eg-hero-photo" href={data.communityPhoto.image} onOpen={onOriginal} aria-label="查看 EVERGLOW 四人团照原图">
   <Picture item={data.communityPhoto.preview} alt="EVERGLOW 官方社区的四人团照" priority/>
  </OriginalPhotoLink>
  <div className="eg-hero-copy">
   <h1><img className="eg-hero-logo" src={data.branding.logo} alt="EVERGLOW" width="2516" height="371"/></h1>
   <nav aria-label="EVERGLOW 精选作品">
    {mv&&<Link to={watch??mv.url} external={!watch}>{mv.title} 官方 MV</Link>}
    <Link to={href('records',{release:release.id})}>CODE 发行详情</Link>
   </nav>
  </div>
 </section>;
}
function Search({query,label}:{query:string;label:string}){function change(q:string){const u=new URL(location.href);if(q)u.searchParams.set('q',q);else u.searchParams.delete('q');history.replaceState(history.state,'',u.pathname+u.search);window.dispatchEvent(new Event('artist-location-change'));}return <label className="eg-search"><span>{label}</span><input value={query} type="search" maxLength={200} placeholder="输入中文名、名称或关键词" onChange={e=>change(e.target.value)}/>{query&&<button onClick={()=>change('')} type="button">清除</button>}</label>;}
function PersonCard({person,index,query='',historicalRoster=false}:{person:Person;index:number;query?:string;historicalRoster?:boolean}){return <article className="eg-person" data-member-id={person.id}><ArtistRosterMemberLink memberId={person.id} href={href('members',{member:person.id,...(query?{q:query}:{}),...(person.historical||historicalRoster?{roster:'history'}:{})})} aria-label={person.cnName+' · 成员详情'}><div className="eg-print"><Picture item={person} alt={person.cnName+' · '+person.photoLabel}/></div><div className="eg-caption"><span className="eg-ordinal">{String(index+1).padStart(2,'0')}</span><div><h3>{person.cnName}</h3><p>{person.stageName}</p></div><Arrow external/></div></ArtistRosterMemberLink></article>;}
function ReleaseCard({release,index,query=''}:{release:Release;index:number;query?:string}){return <article className="eg-release" data-release-id={release.id}><a href={href('records',{release:release.id,...(query?{q:query}:{})})}><Picture item={release} alt={release.title+' 发行封面'}/><div><p className="eg-kicker">{String(index+1).padStart(2,'0')} / {release.type}</p><h3>{release.title}</h3><p>{release.date.replaceAll('-','.')}<br/>{release.credit}</p><span className="eg-text-link">发行详情 →</span></div></a></article>;}
function FilmCard({film,matched,returnTo}:{film:Film;matched:string|null;returnTo:string}){
 const to=matched?artistWorkUrl({id:matched},film.kind==='stage',returnTo):film.url;
 const audio=isAlbumAudioCard(groupId,film);
 return <article className="eg-film" data-media-id={film.id}><a href={to} {...(!matched?{target:'_blank',rel:'noopener noreferrer'}:{})}><Picture item={film} alt={film.title+(audio?' 专辑音源封面':film.kind==='mv'?' MV 视频缩略图':' 舞台 视频缩略图')}/></a><div><p className="eg-kicker">{audio?'ALBUM AUDIO':film.kind==='mv'?'MUSIC VIDEO':'LIVE / PERFORMANCE'}</p><h3>{film.title}</h3><p>{film.date?(audio?'音源发布日期 · ':'视频记录日期 · ')+film.date:'日期未收录'}</p><p className="eg-version">{audio?'专辑音源 · EVERGLOW - Topic':film.version}</p><Link to={to} external={!matched}>{audio?(matched?'收听与评分':'打开音源出处'):matched?'观看与评分':'打开来源视频'}</Link></div></article>;}
export default function EverglowDesign({initialSearch='',content}:{initialSearch?:string;content:CandidateContent}){
 const host=useArtistTimelineHostOptions();
 const {catalog,loading,error,onRetry}=useArtistPageCatalog('everglow',host);
 const location=useSyncExternalStore(subscribe,()=>window.location.href,()=>host.serverRoute??(base+initialSearch)),params=new URL(location,'https://site.invalid').searchParams,section=params.get('section')??'overview',query=(params.get('q')??'').slice(0,200),returnTo=safeArtistReturn(base+new URL(location,'https://site.invalid').search)??base;
 const person=data.members.find(p=>p.id===params.get('member')),release=data.releases.find(r=>r.id===params.get('release')),active=person?'members':release?'records':section;
 const [lightbox,setLightbox]=useState<{src:string;label:string}|null>(null);
 const original=(item:{image:string},label:string)=><OriginalPhotoLink className="eg-link" href={item.image} aria-label={'查看'+label+'原图'} onOpen={src=>setLightbox({src,label:label+' · 原图'})}>查看原图 <Arrow external/></OriginalPhotoLink>;
 const match=(s:string)=>s.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
 const related=person?catalog?.works.filter(w=>w.groupIds.includes(groupId)&&catalog.ratings.some(r=>r.memberIds.length===1&&r.memberIds[0]===person.id&&r.workIds.length===1&&r.workIds[0]===w.id))??[]:[];
 const queue=['tonight','rewatch','unrated'].includes(params.get('queue')??'')?params.get('queue')!:'all',format=['mv','stage'].includes(params.get('format')??'')?params.get('format')!:'all';
 const staticFilms=!person&&(!!release||section==='overview'||(section==='works'&&queue==='all'));
 const remember=useArtistScroll(!!catalog||section==='members'||staticFilms,location);
 const selected=artistWorkRows(catalog?.works.filter(w=>w.groupIds.includes(groupId))??[],queue,query),selectedIds=new Set(selected.map(w=>w.id)),films=data.media.filter(f=>(format==='all'||f.kind===format)&&match(f.title+' '+f.version)&&(queue==='all'||selectedIds.has(f.workId)));
 const historical=params.get('roster')==='history';
 const visibleMembers=data.members.filter(p=>(historical||!p.historical)&&match(p.cnName+' '+p.stageName));
 const memberList=(all=false)=><div className="eg-people-grid">{(all?data.members.filter(p=>!p.historical):visibleMembers).map(p=><PersonCard key={p.id} person={p} index={data.members.indexOf(p)} query={all?'':query} historicalRoster={!all&&historical}/>)}</div>;
 const releases=(items:Release[])=><div className="eg-releases">{items.map(r=><ReleaseCard key={r.id} release={r} index={data.releases.indexOf(r)} query={query}/>)}</div>;
 const filmList=(items:Film[])=><div className="eg-films">{items.map(f=><FilmCard key={f.id} film={f} matched={editorialFilmWorkId(catalog??(loading||error?null:undefined),groupId,f)} returnTo={returnTo}/>)}</div>;
 return <ArtistTimelineHostProvider value={{...host,catalog}}><ImageRecoveryProvider><div className="everglow-archive" onClickCapture={e=>{if((e.target as Element).closest('a'))remember();}}><a className="eg-skip" href="#eg-main">跳到内容</a>
 <header className="eg-header"><a className="eg-brand" href={base} aria-label="EVERGLOW 首页"><img src={data.branding.logo} width={2516} height={371} alt="EVERGLOW"/></a><nav aria-label="EVERGLOW 导航">{[['overview','首页'],['members','成员'],['works','影像'],['records','发行'],['updates','时间轴']].map(([key,label])=><a key={key} href={href(key)} aria-current={key===active?'page':undefined}>{label}</a>)}</nav></header>
 <main id="eg-main" className="eg-main" tabIndex={-1}>{params.has('member')&&!person||params.has('release')&&!release?<section className="eg-section"><h1>未找到此内容</h1><Link to={base}>返回 EVERGLOW 首页</Link></section>:person?<>
 <section className="eg-section"><div className="eg-page-top"><p className="eg-kicker">MEMBER PROFILE</p><Link rosterBack to={href('members',{...(query?{q:query}:{}),...(person.historical||historical?{roster:'history'}:{})})}>返回成员目录</Link></div><div className="eg-person-detail" data-member-layout="ordered-v1" data-member-id={person.id} data-member-module="identity"><div className="eg-print"><Picture item={person} alt={person.cnName+' · '+person.photoLabel} priority/>{person.image&&original(person,person.cnName)}
  <PhotoSourceDisclosure className="eg-portrait-credit">
    <p>EVERGLOW 的 Weverse 旧社区刊登的具名资料照，拍摄日期未注明。</p>
    <Link to={person.sourceUrl} external>Weverse 社区资料</Link>
  </PhotoSourceDisclosure>
</div><div className="eg-identity" data-member-module="basic"><span className="eg-large-number">{String(data.members.indexOf(person)+1).padStart(2,'0')}</span><h1>{person.cnName}</h1><h2>{person.stageName}</h2><p>{person.country} · {person.historical?'历史成员档案':'官网现行名册'}</p><p>旧 Weverse 资料照</p>{catalog?.members.some(m=>m.id===person.id)&&<Link to={artistMemberUrl(person.id,returnTo)}>作品与评分</Link>}<ScopedMemberCareerFacts data={catalog} memberId={person.id} groupId="recvxyEBDZ9Jl3" part="intro"/></div></div></section>
 <section className="eg-section"><Heading en="RELATED FILMS">已关联作品</Heading>{related.length?filmList(data.media.filter(f=>f.kind==='mv'&&related.some(w=>w.id===f.workId))):catalog&&!loading&&!error&&<p>暂未收录关联作品。</p>}<Link to={href('members',{member:data.members[(data.members.indexOf(person)+1)%data.members.length].id,roster:'history'})}>下一位 · {data.members[(data.members.indexOf(person)+1)%data.members.length].cnName}</Link></section>


{catalog&&<MemberPublicCredits memberId={person.id} data={catalog} renderLink={(work,label)=><a href={artistWorkUrl(work,false,returnTo)}>{label}</a>}/>}
<ScopedMemberCareerFacts data={catalog} memberId={person.id} groupId="recvxyEBDZ9Jl3" part="history"/>

<ScopedMemberCareerFacts data={catalog} memberId={person.id} groupId="recvxyEBDZ9Jl3" part="sources"/>

</>:release?<><section className="eg-section"><div className="eg-page-top"><p className="eg-kicker">RECORD / {release.type}</p><Link to={href('records',query?{q:query}:{})}>返回发行目录</Link></div><div className="eg-release-detail"><div className="eg-print"><Picture item={release} alt={release.title+' 发行封面'} priority/>{original(release,release.title)}</div><div className="eg-identity"><h1>{release.title}</h1><p>{release.credit}</p><p>{release.type} · {release.dateLabel}<br/>{release.date.replaceAll('-','.')}</p>{release.note&&<p>{release.note}</p>}<Link to={release.sourceUrl} external>发行来源 · Bugs</Link></div></div></section><section className="eg-section"><Heading en="TRACKLIST">{release.scope==='compilation'?'本团收录曲目':'曲目'}</Heading><ol className="eg-tracks">{release.tracks.map((track,i)=><li key={i}><span>{String(i+1).padStart(2,'0')}</span>{track}</li>)}</ol>{data.media.some(f=>f.releaseId===release.id)&&<><Heading en="RELATED FILMS">相关影像</Heading>{filmList(data.media.filter(f=>f.releaseId===release.id))}</>}</section></>:section==='members'?<section className="eg-section"><Heading en="MEMBERS">成员档案</Heading><div className="eg-roster-tabs"><a aria-current={!historical?'page':undefined} href={href('members')}>官网四人</a><a aria-current={historical?'page':undefined} href={href('members',{roster:'history'})}>历来六人</a></div><Search query={query} label="搜索成员"/>{memberList()}{!visibleMembers.length&&<p role="status">没有符合条件的成员。</p>}</section>:section==='records'?<section className="eg-section"><Heading en="DISCOGRAPHY">发行目录</Heading><Search query={query} label="搜索发行"/>{[['korea','韩国发行'],['japan','日本发行'],['collaboration','合作 / OST'],['compilation','节目合辑']].map(([scope,label])=>{const rows=data.releases.filter(r=>r.scope===scope&&match(r.title+' '+r.credit+' '+r.tracks.join(' ')));return rows.length?<section key={scope} className="eg-release-group"><h3>{label}</h3>{releases(rows)}</section>:null;})}{!data.releases.some(r=>match(r.title+' '+r.credit+' '+r.tracks.join(' ')))&&<p role="status">没有符合条件的发行。</p>}</section>:section==='works'?<section className="eg-section"><Heading en="FILMS & LIVE">影像与舞台</Heading><Search query={query} label="搜索影像"/><form className="eg-filters" onSubmit={e=>{e.preventDefault();const form=new FormData(e.currentTarget);history.pushState(null,'',href('works',{...(query?{q:query}:{}),...(form.get('queue')!=='all'?{queue:String(form.get('queue'))}:{}),...(form.get('format')!=='all'?{format:String(form.get('format'))}:{})}));window.dispatchEvent(new Event('artist-location-change'));}}><label>内容<select name="format" key={format} defaultValue={format}><option value="all">全部影像</option><option value="mv">MV</option><option value="stage">舞台</option></select></label><label>观看队列<select name="queue" key={queue} defaultValue={queue}><option value="all">全部作品</option><option value="tonight">待看</option><option value="rewatch">高分重温</option><option value="unrated">看过待评分</option></select></label><button className="eg-link" type="submit">筛选 →</button></form>{filmList(films)}{!films.length&&(queue==='all'||(catalog&&!loading&&!error))&&<p role="status">没有符合条件的影像。</p>}</section>:section==='updates'?<section className="eg-section eg-timeline"><Heading en="CHRONOLOGY">时间轴</Heading><ArtistTimelineHost groupId={content.groupId} catalog={catalog} loading={loading} error={error}/></section>:<>
<OfficialHero catalog={catalog} returnTo={returnTo} onOriginal={src=>setLightbox({src,label:'EVERGLOW · 官方社区团照'})}/>
<ArtistInformation slug="everglow" catalog={catalog}/>
<section className="eg-section"><Heading number="01" en="MEMBERS">成员档案</Heading>{memberList(true)}<div className="eg-member-links"><Link to={href('members')}>成员目录与搜索</Link><OriginalPhotoLink className="eg-link" href={data.hero.image} onOpen={src=>setLightbox({src,label:'CHXXTA 四人资料照'})}>CHXXTA 四人资料照 <Arrow external/></OriginalPhotoLink></div></section>
<section className="eg-section"><Heading number="02" en="ON SCREEN">影像选集</Heading>{filmList(data.media.filter(f=>f.kind==='mv'&&['CODE','ZOMBIE'].includes(f.title)))}<Link to={href('works')}>全部影像与舞台</Link></section>
<section className="eg-section"><Heading number="03" en="DISCOGRAPHY">发行选集</Heading>{releases(data.releases.filter(r=>r.scope==='korea').slice(0,4))}<Link to={href('records')}>全部 {data.releases.length} 项发行与版本</Link></section>
<ArtistHomeTimeline slug="everglow" catalog={catalog}/>
</>}{loading&&<p className="eg-status" role="status">正在读取观看记录…</p>}{error&&<div className="eg-status" role="alert">{error}<button className="eg-link" onClick={onRetry}>重新读取</button></div>}</main>
 <footer className="eg-footer"><div><img src={data.branding.logo} width={2516} height={371} alt="EVERGLOW"/><p>EVERGLOW · 作品与成员</p></div><div><a href={data.sources.profile} target="_blank" rel="noopener noreferrer">公司艺人页 ↗</a><a href={data.sources.photos} target="_blank" rel="noopener noreferrer">官方社区 ↗</a><a href={routeUrl({nav:'groups',member:null,work:null,video:'mv'})}>返回团体索引 →</a></div></footer></div>{lightbox&&<PhotoLightbox {...lightbox} onClose={()=>setLightbox(null)}/>}<ImageRecoveryControls/></ImageRecoveryProvider></ArtistTimelineHostProvider>;
}
