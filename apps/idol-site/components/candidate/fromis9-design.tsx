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
import {editorialFilmWorkId} from '../../lib/idol/editorial-film-link';
import {useArtistPageCatalog} from '../use-artist-page-catalog';
import {routeUrl} from '../../lib/idol/journey';
import {safeArtistReturn} from '../../lib/idol/artist-navigation';
import type {CandidateContent} from '../../lib/idol/candidate/types';
import data from '../../data/fromis9-public.json';
type Person=typeof data.members[number];type Release=typeof data.releases[number];type Film=typeof data.media[number];
const portraitCredits: Record<string, {era: string; description: string; publisher: string}> = {
 'https://fromis9.jp/profile': {
   era:'PLEDIS 时期资料照', description:'PLEDIS 时期的 fromis_9 日本官网刊登的具名肖像，拍摄日期未注明。', publisher:'PLEDIS 时期日本官网',
 },
 'https://fromis9.fanpla.jp/news/2/': {
   era:'', description:'日本官方 Fanclub 具名成员资料照，拍摄日期未注明。', publisher:'日本官方 Fanclub',
 },
 'https://isplus.com/article/view/isp202204220223': {
   era:'PLEDIS 时期新闻照', description:'PLEDIS 供图，Ilgan Sports 刊登。', publisher:'Ilgan Sports 新闻原文',
 },
};
const base='/artists/fromis9',groupId=data.group.id;
const href=(section='overview',extra:Record<string,string>={})=>base+'?'+new URLSearchParams({section,...extra});
function subscribe(fn:()=>void){window.addEventListener('popstate',fn);window.addEventListener('artist-location-change',fn);return()=>{window.removeEventListener('popstate',fn);window.removeEventListener('artist-location-change',fn);};}
function Link({to,children,external=false,rosterBack=false}:{to:string;children:ReactNode;external?:boolean;rosterBack?:boolean}){return <a className="f9-link" href={to} onClick={rosterBack?returnToArtistRoster:undefined} {...(external?{target:'_blank',rel:'noopener noreferrer'}:{})}>{children}<span aria-hidden="true">{external?'↗':'→'}</span></a>;}
function Picture({item,alt,priority=false}:{item:{image:string;width:number;height:number};alt:string;priority?:boolean}){return <ReliableImage className="f9-image" src={item.image||undefined} width={item.width} height={item.height} alt={alt} identityKey={item.image} priority={priority}/>;}
function Heading({number,en,children}:{number?:string;en:string;children:ReactNode}){return <div className="f9-heading"><p>{number&&<span>{number} / </span>}{en}</p><h2>{children}</h2></div>;}
function OfficialHero({onOriginal}:{onOriginal:()=>void}){return <section className="f9-hero"><h1 className="f9-visually-hidden">fromis_9</h1><Picture item={data.hero} alt="fromis_9 · 日本官网五人团照" priority/><div className="f9-hero-caption"><p>fromis_9</p><OriginalPhotoLink className="f9-link" href={data.hero.image} onOpen={onOriginal}>查看原图 ↗</OriginalPhotoLink></div></section>;}
function Search({query,label}:{query:string;label:string}){function change(q:string){const u=new URL(location.href);if(q)u.searchParams.set('q',q);else u.searchParams.delete('q');history.replaceState(history.state,'',u.pathname+u.search);window.dispatchEvent(new Event('artist-location-change'));}return <label className="f9-search"><span>{label}</span><input value={query} type="search" maxLength={200} placeholder="输入中文名、名称或关键词" onChange={e=>change(e.target.value)}/>{query&&<button onClick={()=>change('')} type="button">清除</button>}</label>;}
function PersonCard({person,index,query='',historicalRoster=false}:{person:Person;index:number;query?:string;historicalRoster?:boolean}){return <article className="f9-person" data-member-id={person.id}><ArtistRosterMemberLink memberId={person.id} href={href('members',{member:person.id,...(query?{q:query}:{}),...(person.historical||historicalRoster?{roster:'history'}:{})})} aria-label={person.cnName+' · 成员详情'}><div className="f9-print"><Picture item={person} alt={person.cnName+' · '+person.photoLabel}/></div><div className="f9-caption"><span className="f9-ordinal">{String(index+1).padStart(2,'0')}</span><div><h3>{person.cnName}</h3><p>{person.stageName}</p></div><span aria-hidden="true">↗</span></div></ArtistRosterMemberLink></article>;}
function ReleaseCard({release,index,query=''}:{release:Release;index:number;query?:string}){return <article className="f9-release" data-release-id={release.id}><a href={href('records',{release:release.id,...(query?{q:query}:{})})}><Picture item={release} alt={release.title+' 发行封面'}/><div><p className="f9-kicker">{String(index+1).padStart(2,'0')} / {release.type}</p><h3>{release.title}</h3><p>{release.date.replaceAll('-','.')}<br/>{release.credit}</p><span className="f9-text-link">发行详情 →</span></div></a></article>;}
function FilmCard({film,matched,returnTo}:{film:Film;matched:string|null;returnTo:string}){
 const to=matched?artistWorkUrl({id:matched},film.kind==='stage',returnTo):film.url;
 return <article className="f9-film" data-media-id={film.id}><a href={to} {...(!matched?{target:'_blank',rel:'noopener noreferrer'}:{})}><Picture item={film} alt={film.title+(film.kind==='mv'?' MV':' 舞台')+' 视频缩略图'}/></a><div><p className="f9-kicker">{film.kind==='mv'?'MUSIC VIDEO':'LIVE / PERFORMANCE'}</p><h3>{film.title}</h3><p>{film.date?'视频记录日期 · '+film.date:'日期未收录'}</p><p className="f9-version">{film.version}</p><Link to={to} external={!matched}>{matched?'观看与评分':'打开来源视频'}</Link></div></article>;}
export default function Fromis9Design({initialSearch='',content}:{initialSearch?:string;content:CandidateContent}){
 const host=useArtistTimelineHostOptions();
 const {catalog,loading,error,onRetry}=useArtistPageCatalog('fromis9',host);
 const location=useSyncExternalStore(subscribe,()=>window.location.href,()=>host.serverRoute??(base+initialSearch)),params=new URL(location,'https://site.invalid').searchParams,section=params.get('section')??'overview',query=(params.get('q')??'').slice(0,200),returnTo=safeArtistReturn(base+new URL(location,'https://site.invalid').search)??base;
 const person=data.members.find(p=>p.id===params.get('member')),release=data.releases.find(r=>r.id===params.get('release')),active=person?'members':release?'records':section;
 const [lightbox,setLightbox]=useState<{src:string;label:string}|null>(null);
 const original=(item:{image:string},label:string)=><OriginalPhotoLink className="f9-link" href={item.image} aria-label={'查看'+label+'原图'} onOpen={src=>setLightbox({src,label:label+' · 原图'})}>查看原图 <span aria-hidden="true">↗</span></OriginalPhotoLink>;
 const match=(s:string)=>s.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
 const related=person?catalog?.works.filter(w=>w.groupIds.includes(groupId)&&catalog.ratings.some(r=>r.memberIds.length===1&&r.memberIds[0]===person.id&&r.workIds.length===1&&r.workIds[0]===w.id))??[]:[];
 const queue=['tonight','rewatch','unrated'].includes(params.get('queue')??'')?params.get('queue')!:'all',format=['mv','stage'].includes(params.get('format')??'')?params.get('format')!:'all';
 const staticFilms=!person&&(!!release||section==='overview'||(section==='works'&&queue==='all'));
 const remember=useArtistScroll(!!catalog||section==='members'||staticFilms,location);
 const selected=artistWorkRows(catalog?.works.filter(w=>w.groupIds.includes(groupId))??[],queue,query),selectedIds=new Set(selected.map(w=>w.id)),films=data.media.filter(f=>(format==='all'||f.kind===format)&&match(f.title+' '+f.version)&&(queue==='all'||selectedIds.has(f.workId)));
 const photoCredit = person && portraitCredits[person.sourceUrl];
 const historical=params.get('roster')==='history';
 const visibleMembers=data.members.filter(p=>(historical||!p.historical)&&match(p.cnName+' '+p.stageName));
 const memberList=(all=false)=><div className="f9-people-grid">{(all?data.members.filter(p=>!p.historical):visibleMembers).map(p=><PersonCard key={p.id} person={p} index={data.members.indexOf(p)} query={all?'':query} historicalRoster={!all&&historical}/>)}</div>;
 const releases=(items:Release[])=><div className="f9-releases">{items.map(r=><ReleaseCard key={r.id} release={r} index={data.releases.indexOf(r)} query={query}/>)}</div>;
 const filmList=(items:Film[])=><div className="f9-films">{items.map(f=><FilmCard key={f.id} film={f} matched={editorialFilmWorkId(catalog??(loading||error?null:undefined),groupId,f)} returnTo={returnTo}/>)}</div>;
 return <ArtistTimelineHostProvider value={{...host,catalog}}><ImageRecoveryProvider><div className="fromis9-archive" onClickCapture={e=>{if((e.target as Element).closest('a'))remember();}}><a className="f9-skip" href="#f9-main">跳到内容</a>
 <header className="f9-header"><a className="f9-brand" href={base} aria-label="fromis_9 首页"><img src={data.branding.logo} width="500" height="229" alt="fromis_9"/></a><nav aria-label="fromis_9 导航">{[['overview','首页'],['members','成员'],['works','影像'],['records','发行'],['updates','时间轴']].map(([key,label])=><a key={key} href={href(key)} aria-current={key===active?'page':undefined}>{label}</a>)}</nav></header>
 <main id="f9-main" className="f9-main" tabIndex={-1}>{params.has('member')&&!person||params.has('release')&&!release?<section className="f9-section"><h1>未找到此内容</h1><Link to={base}>返回 fromis_9 首页</Link></section>:person?<>
 <section className="f9-section"><div className="f9-page-top"><p className="f9-kicker">MEMBER PROFILE</p><Link rosterBack to={href('members',{...(query?{q:query}:{}),...(person.historical||historical?{roster:'history'}:{})})}>返回成员目录</Link></div><div className="f9-person-detail" data-member-layout="ordered-v1" data-member-id={person.id} data-member-module="identity"><div className="f9-print"><Picture item={person} alt={person.cnName+' · '+person.photoLabel} priority/>{person.image&&original(person,person.cnName)}
  <PhotoSourceDisclosure className="f9-portrait-credit">
    <p>{photoCredit?.description ?? person.photoLabel}{person.photoDate && <span> 公开日期 · <time dateTime={person.photoDate}>{person.photoDate}</time></span>}</p>
    <Link to={person.sourceUrl} external>{photoCredit?.publisher ?? "照片原文"}</Link>
  </PhotoSourceDisclosure>
</div><div className="f9-identity" data-member-module="basic"><span className="f9-large-number">{String(data.members.indexOf(person)+1).padStart(2,'0')}</span><h1>{person.cnName}</h1><h2>{person.stageName}</h2><p>{person.country} · {person.historical?'历史成员档案':'官网现行名册'}</p>{(photoCredit?.era ?? person.photoLabel) && <p>{photoCredit?.era ?? person.photoLabel}</p>}{catalog?.members.some(m=>m.id===person.id)&&<Link to={artistMemberUrl(person.id,returnTo)}>作品与评分</Link>}<ScopedMemberCareerFacts data={catalog} memberId={person.id} groupId="recvxyEBDZcosR" part="intro"/></div></div></section>
 <section className="f9-section"><Heading en="RELATED FILMS">已关联作品</Heading>{related.length?filmList(data.media.filter(f=>f.kind==='mv'&&related.some(w=>w.id===f.workId))):catalog&&!loading&&!error&&<p>暂未收录关联作品。</p>}<Link to={href('members',{member:data.members[(data.members.indexOf(person)+1)%data.members.length].id,roster:'history'})}>下一位 · {data.members[(data.members.indexOf(person)+1)%data.members.length].cnName}</Link></section>


{catalog&&<MemberPublicCredits memberId={person.id} data={catalog} renderLink={(work,label)=><a href={artistWorkUrl(work,false,returnTo)}>{label}</a>}/>}
<ScopedMemberCareerFacts data={catalog} memberId={person.id} groupId="recvxyEBDZcosR" part="history"/>

<ScopedMemberCareerFacts data={catalog} memberId={person.id} groupId="recvxyEBDZcosR" part="sources"/>

</>:release?<><section className="f9-section"><div className="f9-page-top"><p className="f9-kicker">RECORD / {release.type}</p><Link to={href('records',query?{q:query}:{})}>返回发行目录</Link></div><div className="f9-release-detail"><div className="f9-print"><Picture item={release} alt={release.title+' 发行封面'} priority/>{original(release,release.title)}</div><div className="f9-identity"><h1>{release.title}</h1><p>{release.credit}</p><p>{release.type} · {release.dateLabel}<br/>{release.date.replaceAll('-','.')}</p>{release.note&&<p>{release.note}</p>}<Link to={release.sourceUrl} external>发行来源 · Bugs</Link></div></div></section><section className="f9-section"><Heading en="TRACKLIST">{release.scope==='compilation'?'本团收录曲目':'曲目'}</Heading><ol className="f9-tracks">{release.tracks.map((track,i)=><li key={i}><span>{String(i+1).padStart(2,'0')}</span>{track}</li>)}</ol>{data.media.some(f=>f.releaseId===release.id)&&<><Heading en="RELATED FILMS">相关影像</Heading>{filmList(data.media.filter(f=>f.releaseId===release.id))}</>}</section></>:section==='members'?<section className="f9-section"><Heading en="MEMBERS">成员档案</Heading><div className="f9-roster-tabs"><a aria-current={!historical?'page':undefined} href={href('members')}>官网五人</a><a aria-current={historical?'page':undefined} href={href('members',{roster:'history'})}>历来九人</a></div><Search query={query} label="搜索成员"/>{memberList()}{!visibleMembers.length&&<p role="status">没有符合条件的成员。</p>}</section>:section==='records'?<section className="f9-section"><Heading en="DISCOGRAPHY">发行目录</Heading><Search query={query} label="搜索发行"/>{[['korea','韩国发行'],['japan','日本发行'],['collaboration','合作 / OST'],['compilation','节目合辑']].map(([scope,label])=>{const rows=data.releases.filter(r=>r.scope===scope&&match(r.title+' '+r.credit+' '+r.tracks.join(' ')));return rows.length?<section key={scope} className="f9-release-group"><h3>{label}</h3>{releases(rows)}</section>:null;})}{!data.releases.some(r=>match(r.title+' '+r.credit+' '+r.tracks.join(' ')))&&<p role="status">没有符合条件的发行。</p>}</section>:section==='works'?<section className="f9-section"><Heading en="FILMS & LIVE">影像与舞台</Heading><Search query={query} label="搜索影像"/><form className="f9-filters" onSubmit={e=>{e.preventDefault();const form=new FormData(e.currentTarget);history.pushState(null,'',href('works',{...(query?{q:query}:{}),...(form.get('queue')!=='all'?{queue:String(form.get('queue'))}:{}),...(form.get('format')!=='all'?{format:String(form.get('format'))}:{})}));window.dispatchEvent(new Event('artist-location-change'));}}><label>内容<select name="format" key={format} defaultValue={format}><option value="all">全部影像</option><option value="mv">MV</option><option value="stage">舞台</option></select></label><label>观看队列<select name="queue" key={queue} defaultValue={queue}><option value="all">全部作品</option><option value="tonight">待看</option><option value="rewatch">高分重温</option><option value="unrated">看过待评分</option></select></label><button className="f9-link" type="submit">筛选 →</button></form>{filmList(films)}{!films.length&&(queue==='all'||(catalog&&!loading&&!error))&&<p role="status">没有符合条件的影像。</p>}</section>:section==='updates'?<section className="f9-section f9-timeline"><Heading en="CHRONOLOGY">时间轴</Heading><ArtistTimelineHost groupId={content.groupId} catalog={catalog} loading={loading} error={error}/></section>:<>
<OfficialHero onOriginal={()=>setLightbox({src:data.hero.image,label:'fromis_9 · 官网团照原图'})}/>
<ArtistInformation slug="fromis9" catalog={catalog}/>
<section className="f9-section"><Heading number="01" en="MEMBERS">成员档案</Heading>{memberList(true)}<Link to={href('members')}>成员目录与搜索</Link></section>
<section className="f9-section"><Heading number="02" en="ON SCREEN">影像选集</Heading>{filmList(data.media.filter(f=>f.kind==='mv'&&['Vitamin ME','LIKE YOU BETTER'].includes(f.title)))}<Link to={href('works')}>全部影像与舞台</Link></section>
<section className="f9-section"><Heading number="03" en="DISCOGRAPHY">发行选集</Heading>{releases(data.releases.filter(r=>r.scope!=='compilation').slice(0,4))}<Link to={href('records')}>全部 {data.releases.length} 项发行与版本</Link></section>
<ArtistHomeTimeline slug="fromis9" catalog={catalog}/>
</>}{loading&&<p className="f9-status" role="status">正在读取观看记录…</p>}{error&&<div className="f9-status" role="alert">{error}<button className="f9-link" onClick={onRetry}>重新读取</button></div>}</main>
 <footer className="f9-footer"><div><img src={data.branding.logo} width={500} height={229} alt="fromis_9"/><p>fromis_9 · 作品与成员</p></div><div><a href={data.sources.profile} target="_blank" rel="noopener noreferrer">官方成员资料 ↗</a><a href={data.sources.photos} target="_blank" rel="noopener noreferrer">日本官方网站 ↗</a><a href={routeUrl({nav:'groups',member:null,work:null,video:'mv'})}>返回团体索引 →</a></div></footer></div>{lightbox&&<PhotoLightbox {...lightbox} onClose={()=>setLightbox(null)}/>}<ImageRecoveryControls/></ImageRecoveryProvider></ArtistTimelineHostProvider>;
}
