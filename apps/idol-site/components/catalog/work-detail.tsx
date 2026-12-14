'use client';
import {useCanEdit} from '@/components/public-access';
import {SequencePreview} from '@/components/library-browser';
import type {WatchSequence} from '@/lib/idol/journey';
import {PublicWorkCredits, PublicProductionCredits, publicScoreMembers} from '@/components/public-work-detail-credits';
import {memberDisplayName} from '@/lib/idol/member-display-name';
import {publicCollaboratorIds} from '@/lib/idol/public-work-credits';
import {useState, useCallback, useRef} from 'react';
import {ArrowUpRight, ArrowLeft, Check, ChevronRight, Music2, Disc3} from 'lucide-react';
import type {CatalogView as Catalog, Member, Work} from '@/lib/idol/types';
import {hasConflictingVideoIds,videoId} from '@/lib/idol/values';
import {BEWAVE_GROUP_ID,bewaveFilmVersion} from '@/lib/idol/bewave-film-version';
import {approvedVideoPoster, approvedStagePoster, stagePreviewFallback} from '@/lib/idol/approved-video-poster';
import {MvPhotoReference} from '@/components/mv-photo-reference';
import {mvRecognitionEdition} from '@/lib/idol/mv-recognition-edition';
import {MvIdentityPhoto} from '@/components/mv-identity-photo';
import {memberScorePair,mvMemberAbsence} from '@/lib/idol/mv-member-appearance';
import {katseyeVideoPoster} from '@/components/app-image-presentation';
import {workPlayback} from '@/lib/idol/work-playback';
import {WorkVideoPlayer} from '@/components/work-video-player';
import {AlternativeViewing, companionMv} from './alternative-viewing';
import {personalMvPhoto} from '@/lib/idol/member-works';
import {stageMatchesAlternative, stageSourceKey, stageHasValidBinding, stageEmbedUrl, stageWatchUrl, formatStageTime, youtubeEmbedUrl} from '@/lib/idol/stage-source';
import {stageStatusLabel, stageStatusDescription, stageKindLabel, stageViewingNote} from '@/lib/idol/stage-display';
import {validStageResearchNote} from '@/lib/idol/stage-public-research';
import {performanceLabel, performerLabel, mvVersionWarning, castWarning, alternativeViewingNote, programmeLinkLabel} from '@/lib/idol/product-copy';
import {StageSameSongFallback} from '@/components/stage-same-song-fallback';
import {names, score, GroupLinks} from './presentation';
import {Editor} from './record-editor';
import {MusicMemberPhoto} from './member-portrait';
import {PersonalMvRatingsPanel,PersonalMvScore,PersonalScorePortal,NativeScoreButton,NativeScorePortal,type NativeScoreLocation,type PersonalScoreLocation} from './personal-mv-ratings';

// Public design-media lookup. Research keys never become record IDs or cast lists.
// Sources: approved tripleS handoff works-research.json, matched to the existing catalog.
function triplesDetailMedia(work:Work){
 if(!work.groupIds.includes('rec28ldfRTiCtw'))return null;
 const rows:readonly (readonly string[])[] = [
 [
  "rec28ldfRTrOP3",
  "https://www.youtube.com/watch?v=6q8UMVXhXsE",
  "mv-baby-flower",
  "2026-06-01",
  "love-and-pop-pt1",
  "<LOVE&POP> pt.1"
 ],
 [
  "rec28ldfRTrOKC",
  "https://www.youtube.com/watch?v=TvmLPQ7iBLQ",
  "mv-official-video-TvmLPQ7iBLQ",
  "2025-11-24",
  "beyond-beauty",
  "msnz <Beyond Beauty>"
 ],
 [
  "rec28ldfRTrOGv",
  "https://www.youtube.com/watch?v=vpXtzSpyV_8",
  "mv-official-video-vpXtzSpyV_8",
  "2025-11-24",
  "beyond-beauty",
  "msnz <Beyond Beauty>"
 ],
 [
  "rec28ldfRTrOs2",
  "https://www.youtube.com/watch?v=LfS0-022cq8",
  "mv-official-video-LfS0-022cq8",
  "2025-11-24",
  "beyond-beauty",
  "msnz <Beyond Beauty>"
 ],
 [
  "rec28ldfRTrOyh",
  "https://www.youtube.com/watch?v=With0YDpuWQ",
  "mv-official-video-With0YDpuWQ",
  "2025-11-24",
  "beyond-beauty",
  "msnz <Beyond Beauty>"
 ],
 [
  "rec28ldfRTrOnV",
  "https://www.youtube.com/watch?v=m25wQkLg1jc",
  "mv-password",
  "2025-09-17",
  "secrethimitsubimil",
  "tripleS ∞! ＜SecretHimitsuBimil＞"
 ],
 [
  "rec28ldfRTrOhH",
  "https://www.youtube.com/watch?v=pTycfmVzdl8",
  "mv-are-you-alive",
  "2025-05-12",
  "assemble25",
  "ASSEMBLE25"
 ],
 [
  "rec28ldfRTrCrz",
  "https://www.youtube.com/watch?v=2EtFv4apgvo",
  "mv-untitled",
  "2024-11-18",
  "untitled",
  "tripleS ∞! ＜アンタイトル＞"
 ],
 [
  "rec28ldfRTrCnq",
  "https://www.youtube.com/watch?v=aKyt6Ahxwss",
  "mv-hit-the-floor",
  "2024-10-23",
  "performante",
  "Visionary Vision <Performante>"
 ],
 [
  "rec28ldfRTrCjG",
  "https://www.youtube.com/watch?v=2tda_TCjz8w",
  "mv-girls-never-die",
  "2024-05-08",
  "assemble24",
  "ASSEMBLE24"
 ],
 [
  "rec28ldfRTrCeB",
  "https://www.youtube.com/watch?v=PqKZctzEW1o",
  "mv-door",
  "2024-01-15",
  "aria-structure-of-sadness",
  "Aria  <Structure Of Sadness>"
 ],
 [
  "rec28ldfRTrCaw",
  "https://www.youtube.com/watch?v=KMythzAnNK0",
  "mv-invincible",
  "2023-10-11",
  "evolution",
  "EVOLution <⟡>"
 ],
 [
  "rec28ldfRTrC6f",
  "https://www.youtube.com/watch?v=OvtoY0lfYJ8",
  "mv-girls-capitalism",
  "2023-08-17",
  "lovelution",
  "LOVElution <ↀ>"
 ],
 [
  "rec28ldfRTrC1G",
  "https://www.youtube.com/watch?v=xYXqVV4biGY",
  "mv-touch-plus",
  "2023-06-22",
  "krystal-eyes-touch",
  "+(KR) ystal Eyes <Touch+>"
 ],
 [
  "rec28ldfRTrBXp",
  "https://www.youtube.com/watch?v=uE_T_t6s_Go",
  "mv-cherry-talk",
  "2023-05-05",
  "krystal-eyes-aesthetic",
  "+(KR) ystal Eyes <AESTHETIC>"
 ],
 [
  "rec28ldfRTrBTi",
  "https://www.youtube.com/watch?v=3TQd2ahq6oU",
  "mv-rising",
  "2023-02-13",
  "assemble",
  "ASSEMBLE"
 ],
 [
  "rec28ldfRTrBOX",
  "https://www.youtube.com/watch?v=0cZ7o0Wn_dc",
  "mv-generation",
  "2022-10-28",
  "acid-angel-from-asia-access",
  "Acid Angel from Asia <ACCESS>"
 ]
];
 const match=rows.find(row=>row[0]===work.id&&row[1]===work.url);
 if(!match)return null;
 const base='/artist/triples/approved-design/';
 const exactStage=work.id==='rec28ldfRTrCjG'&&work.stage?.videoId==='y2Zx2JpmUU8'&&work.stage.url==='https://www.youtube.com/watch?v=y2Zx2JpmUU8'&&!work.stage.clip;
 return {poster:base+match[2]+'.jpg',publicationDate:match[3],releaseKey:match[4],releaseTitle:match[5],releaseCover:match[4]?base+'release-'+match[4]+'.jpg':null,stagePoster:exactStage?base+'stage-girls-never-die-mcountdown-843.jpg':undefined};
}

const platformLabel={x:'X',youtube:'YouTube',bilibili:'bilibili',naver:'NAVER TV',weverse:'Weverse',official_site:'官方网站'};
function StageSupplements({work,onOpen}:{work:Work;onOpen:()=>void}){
 const original=work.stageSupplement;
 const supplement=original&&work.stage&&!work.stage.clip?{...original,alternatives:original.alternatives.filter(a=>!stageMatchesAlternative(work.stage!,a))}:original;
 const researchNote=supplement?.researchNote&&validStageResearchNote(supplement.researchNote)?supplement.researchNote:null;
 if(!supplement||(!supplement.alternatives.length&&!supplement.watchLeads?.length&&!researchNote))return null;
 return <section id="other-performances" className="stage-supplements" aria-label="其他观看选择" tabIndex={-1}>
  {Boolean(supplement.alternatives.length||supplement.watchLeads?.length)&&<p className="subtle">以下视频仅供观看，不用于本条舞台评分。</p>}
  {!!supplement.alternatives.length&&<><h2>其他观看选择</h2><div className="alternative-grid">{supplement.alternatives.map(a=><article className="alternative-card" key={a.id}>
   <div className="alternative-source-class">{performanceLabel(a)} · {performerLabel(a.performerScope)}{a.completeness==='excerpt'?' · 短版表演':''}</div>
   <h3>{a.title}</h3>
   {!!a.performerNames?.length&&a.performerScope!=='full_group'&&<p className="alternative-performers">{a.performerNames.join(' / ')}</p>}
   {alternativeViewingNote(work,a)&&<p className="alternative-differences">{alternativeViewingNote(work,a)}</p>}
   <small>{platformLabel[a.platform]} · {a.channel}{a.sourceClass==='reupload'?' · 转载':a.sourceClass==='third_party'?' · 第三方上传':''}</small>
   {a.durationScope==='whole_video'&&a.durationSeconds&&<small>整段视频 {formatStageTime(a.durationSeconds)}，不代表单曲时长。</small>}
   {a.platform==='youtube'
    ?<AlternativeViewing key={a.sourceId} workId={work.id} alternative={a} onOpen={onOpen}/>
    :<a className="button" href={a.url} target="_blank" rel="noopener noreferrer">{a.performanceType==='press_concert_recording'?'前往原媒体观看':`在 ${platformLabel[a.platform]} 观看`}<ArrowUpRight size={15}/></a>}
  </article>)}</div></>}
  {!!supplement.watchLeads?.length&&<><h2>相关演出</h2><p className="subtle">这些节目或合集有这首歌的相关资料，暂未提供完整单曲片段。</p><div className="alternative-grid">{supplement.watchLeads.map(a=><article className="alternative-card" key={a.id}>
   <div className="alternative-source-class">{a.sourceClass==='official'?'官方整场或合集':a.sourceClass==='reupload'?'转载节目线索':'第三方节目线索'} · {performerLabel(a.performerScope)}</div><h3>{a.title}</h3>
   {a.leadTimeSeconds!==undefined&&<p>可从 {formatStageTime(a.leadTimeSeconds)} 附近开始寻找歌曲；不是完整片段。</p>}
   <small>{platformLabel[a.platform]} · {a.channel}{a.sourceClass==='reupload'?' · 转载':a.sourceClass==='third_party'?' · 第三方上传':''}</small><a className="button" href={a.url} target="_blank" rel="noopener noreferrer">打开相关演出<ArrowUpRight size={15}/></a>
  </article>)}</div></>}
  {researchNote?<details className="caption-help stage-research-note"><summary>节目与发行资料</summary>{supplement.viewingNote&&<p>{supplement.viewingNote}</p>}<ul>{researchNote.sources.map(source=><li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{programmeLinkLabel(source)}<ArrowUpRight size={13}/></a></li>)}</ul></details>:null}
 </section>;
}

function CaptionHelp(){return <details className="caption-help"><summary>字幕与中文翻译</summary><p>字幕可选语言由视频提供，播放后可在设置中切换。</p><ol><li>点击视频内的齿轮 → 字幕。</li><li>优先选择中文；若只有韩语或英语，选择“自动翻译 → 中文（简体）”。</li><li>若嵌入菜单没有此选项，可打开上方 YouTube 原视频尝试。</li></ol><p>没有可用字幕时，自动翻译也无法生成歌词。机器翻译仅供理解，可能不准确。</p><p>若翻译插件提示会员过期，可先暂停该插件，再按上方步骤使用 YouTube 字幕。</p><a href="https://support.google.com/youtube/answer/100078?hl=zh-Hans" target="_blank" rel="noopener noreferrer">YouTube 字幕帮助 ↗</a></details>;}
// Exact production identity: design-only media must never become a score target.
export function WorkDetail({work,data,sequence,onBack,onMember,onGroup,onSaved,onVersion,onArtistNavigate,backLabel='返回作品库',initialView='mv',onViewChange,nextWork=null,onNext,sequenceLabel,sequencePosition=0,sequenceTotal=0}:{sequence?:WatchSequence;nextWork?:Work|null;onNext?:()=>void;sequenceLabel?:string;sequencePosition?:number;sequenceTotal?:number;work:Work;data:Catalog;onArtistNavigate?:(url:string)=>void;onVersion:(id:string)=>void;onBack:()=>void;onMember:(id:string)=>void;onGroup?:(id:string)=>void;onSaved:()=>void;backLabel?:string;initialView?:'mv'|'stage';onViewChange?:(view:'mv'|'stage')=>void}){
 const canEdit=useCanEdit();
 const triples=work.groupIds.includes('rec28ldfRTiCtw');
 const triplesMedia=triplesDetailMedia(work);
 const loona=work.groupIds.includes('recvxyEBDZJAXm');
 const loonaButterfly=loona&&work.id==='recvxyOz5X7G95'&&work.song==='Butterfly';
 const [selection,setSelection]=useState({workId:work.id,initialView,view:initialView});
 const [playerSession,setPlayerSession]=useState(0);
 const view=selection.workId===work.id&&selection.initialView===initialView?selection.view:initialView;
 const [dirtyKeys,setDirtyKeys]=useState<string[]>([]);const [navigationBlockedKeys,setNavigationBlockedKeys]=useState<string[]>([]);const [workSaveEnabled,setWorkSaveEnabled]=useState(false);
 const [retryWorkSave,setRetryWorkSave]=useState(false);
 const onWorkSaveState=useCallback((enabled:boolean,retry:boolean)=>{setWorkSaveEnabled(enabled);setRetryWorkSave(retry);},[]);
 const workSaveButton=useRef<HTMLButtonElement>(null);const memberCards=useRef<Record<string,HTMLElement|null>>({});
 const markNavigationBlocked=useCallback((key:string,blocked:boolean)=>setNavigationBlockedKeys(old=>blocked?(old.includes(key)?old:[...old,key]):old.includes(key)?old.filter(k=>k!==key):old),[]);
 const markDirty=useCallback((key:string,dirty:boolean)=>setDirtyKeys(old=>dirty?(old.includes(key)?old:[...old,key]):old.includes(key)?old.filter(k=>k!==key):old),[]);
 // Browser Back can change the video tab of an already mounted work.
 if(selection.workId!==work.id || selection.initialView!==initialView){
  setSelection({workId:work.id,initialView,view:initialView});
 }
 const versionLinks=work.versionDisplay?.links??[];
 const versionGroups=[...new Set(versionLinks.map(link=>link.categories.join(' / ')))];
 const stage=work.stage;const stageBound=stageHasValidBinding(stage);
 const mvVideo=videoId(work.url);
 const mvConflict=!mvVideo&&!!work.url&&hasConflictingVideoIds(work.url);
 const mvWarning=mvVersionWarning(mvConflict?'版本未确认':work.verification);
 const filmVersion=work.groupIds.includes(BEWAVE_GROUP_ID)?bewaveFilmVersion(work.id,view==='stage'?stageSourceKey(stage):mvVideo,view==='stage'):null;
 const companion=companionMv(work);
 const officialMv=view==='mv'?companion:null;
 const originalLabel=companion?'音源 / MV':'MV';
 const videoType=officialMv?'官方 MV / 专辑音源':filmVersion?.label??work.videoType;
 const stageKind=filmVersion?.label??(stage?stageKindLabel(stage.kind):'');
 const videoDate=filmVersion?.date??(view==='stage'?stage?.publishedDate:work.releaseDate);
 const versionTags=[...new Set(work.versionDisplay?.tags??[])].filter(tag=>![videoType,videoDate,work.videoType||'视频',work.version,work.releaseDate,work.name,work.song,work.officialTitle,work.channel].includes(tag));
 const headingDetails = view === 'mv' ? [videoType, work.version, videoDate]
  : stage ? [stageKind, videoDate && `视频发布于 ${videoDate}`]
  : [];
 const stageScore=work.stageScore??null;
 const showScore=view==='mv'||!!stage||stageScore!==null;
 const showRecords=showScore||canEdit||!!work.watched||!!work.note;
 const stageNote=stage?.verificationNote&&!stage.sameSongFallback?stageViewingNote(work.id,stageSourceKey(stage)):null;
 const activeUrl=view==='stage'?(stage?stageWatchUrl(stage):''):mvConflict?'':work.url;const vid=view==='stage'?stage?.videoId??null:mvVideo;const activePlatform=view==='stage'?stage?.platform??'youtube':'youtube';const activePlatformLabel=activePlatform==='bilibili'?'B站':activePlatform==='x'?'X':'YouTube';const title=view==='stage'?stage?.title??'':officialMv?'Bon Bon Chocolat · 专辑音源':work.officialTitle||work.name;
 const playback=workPlayback(work.id,vid,view,stage);
 const approvedPoster=view==='stage'?(stage?approvedStagePoster(work.id,stage)??(activePlatform==='youtube'&&!stage.clip?katseyeVideoPoster(work.id,vid,view):null)??(triplesMedia?.stagePoster?null:stagePreviewFallback(work,stage)):null):approvedVideoPoster(work.id,vid,view)??katseyeVideoPoster(work.id,vid,view);
 const absence=mvMemberAbsence(work);
 const ownerRatings=canEdit&&data.mode==='live'?data.personalMvRatings:undefined;
 const personal=!absence&&mvVideo?ownerRatings:undefined;
 // Never move an owner form to another work, account or snapshot.
 const scoreScope=canEdit&&data.mode==='live'?[work.id,ownerRatings?.scope,ownerRatings?.writable].join(':'):'';
 const [mountedScope,setMountedScope]=useState(scoreScope);
 const [nativeLocations,setNativeLocations]=useState<Record<string,NativeScoreLocation>>({});
 const [personalLocations,setPersonalLocations]=useState<Record<string,PersonalScoreLocation>>({});
 if(scoreScope!==mountedScope){
  setMountedScope(scoreScope);
  // Drop the old action bar before the first paint of the new notebook.
  setDirtyKeys([]);setNavigationBlockedKeys([]);setWorkSaveEnabled(false);setRetryWorkSave(false);
  setNativeLocations({});
  setPersonalLocations({});
 }
 const collaborators=personal?publicCollaboratorIds(work):[];
 const roster=personal?data.members.filter(m=>collaborators.includes(m.id)||work.groupIds.some(id=>m.groupIds.includes(id)||m.formerGroupIds?.includes(id))):[];
 const people=absence?[]:data.ratings.filter(r=>r.workIds.includes(work.id));const memberDrafts=dirtyKeys.filter(k=>k.startsWith('ratings:'));const hasMemberDraft=memberDrafts.length>0;
 // Keep ambiguous history visible, without assigning it to the first matching person.
 const scoreMembers=new Map<(typeof people)[number],Member>();
 for(const row of people){
  const pair=memberScorePair(row);
  if(pair?.workId!==work.id)continue;
  const matches=data.members.filter(m=>m.id===pair.memberId);
  if(matches.length===1)scoreMembers.set(row,matches[0]);
 }
 const existingMembers=new Set(people.flatMap(row=>row.memberIds));
 const represented=canEdit&&data.mode==='live'&&mvVideo&&!absence?publicScoreMembers(work,data):new Set<string>();
 const personalSlots:Record<string,PersonalScoreLocation>={};
 const personalEditors=ownerRatings?.writable&&scoreScope===mountedScope?Object.values(personalLocations).flatMap(slot=>{
  const {memberId,videoId:originalVideo}=slot;
  if(existingMembers.has(memberId))return [];
  const matches=data.members.filter(m=>m.id===memberId);
  if(matches.length!==1)return [];
  const member=matches[0];
  const previous=mvVideo!==originalVideo;
  if(previous){
   const draftKey='ratings:personal-mv-'+work.id+'-'+memberId;
   if(!dirtyKeys.includes(draftKey)&&!navigationBlockedKeys.includes(draftKey))return [];
   // A guest can belong to the old credit only. Revalidate that work and
   // member without presenting an old credit as part of the new video.
   if(!work.groupIds.some(id=>member.groupIds.includes(id)||member.formerGroupIds?.includes(id))&&
      !publicCollaboratorIds({...work,url:'https://www.youtube.com/watch?v='+originalVideo}).includes(memberId))return [];
  }else if(!roster.some(m=>m.id===memberId))return [];
  personalSlots[memberId]=slot;
  return [<PersonalScorePortal key={memberId+':'+originalVideo} slot={slot} member={member} ratings={ownerRatings}
    workId={work.id} videoId={mvVideo} onDirty={markDirty} onBlocked={markNavigationBlocked} onSaved={onSaved}/>];
 }):[];
 const otherMembers=roster.filter(m=>!existingMembers.has(m.id)&&!represented.has(m.id)&&
  (!personalSlots[m.id]||personalSlots[m.id].videoId===mvVideo));
 const hasPersonalScore=(m:Member)=>Boolean(personal&&(personal.writable||personal.entries.some(r=>r.workId===work.id&&r.videoId===mvVideo&&r.memberId===m.id)));
 const hasPersonal=otherMembers.some(hasPersonalScore);
 const hasMemberScores=people.length>0||roster.some(hasPersonalScore);
 function openPersonal(member:Member){
  if(!personal?.writable||!mvVideo||personalSlots[member.id])return;
  const slot={host:document.createElement('div'),videoId:mvVideo,memberId:member.id};
  setPersonalLocations(previous=>({...previous,[member.id]:slot}));
 }
 const personalProps=personal&&mvVideo?{ratings:personal,workId:work.id,videoId:mvVideo,onDirty:markDirty,onBlocked:markNavigationBlocked,onSaved,
  placement:{slots:personalSlots,open:openPersonal}}:null;
 function boundLocation(id:string,member?:Member){
  const slot=nativeLocations[id];
  return slot&&scoreScope===mountedScope&&slot.memberId===member?.id?slot:undefined;
 }
 // The photo credit may appear after an inline history editor has started a
 // draft. Keep that editor mounted until the user finishes the original edit.
 function editingHistory(id:string,member:Member){
  const key='ratings:'+id;
  return scoreScope===mountedScope&&!boundLocation(id,member)&&
   (dirtyKeys.includes(key)||navigationBlockedKeys.includes(key));
 }
 function nativeScore(id:string,member:Member,placement:string){
  const location=boundLocation(id,member);
  // A different or missing video can remove its public credit. An existing
  // editor then belongs on the same person's history card, never a new credit.
  const changed=!!location&&location.videoId!==mvVideo;
  const active=!!location&&((changed||!represented.has(member.id))?placement==='cast':location.placement===placement);
  return <NativeScoreButton memberId={member.id} name={memberDisplayName(member)} recordId={id} placement={placement} active={active}
   host={active?location.host:undefined} unavailable={!mvVideo||changed}
   onOpen={slot=>{
    if(!mvVideo)return;
    if(editingHistory(id,member)){
     const card=memberCards.current[id];
     if(!card||card.dataset.photoMember!==member.id)return;
     const target=card.querySelector<HTMLElement>('.score-recovery button:not(:disabled),.editor-actions button:not(:disabled)');
     card.scrollIntoView({block:'center'});
     (target??card).focus({preventScroll:true});
     return;
    }
    const host=location?.host??document.createElement('div');
    if(host.parentElement!==slot)slot.appendChild(host);
    if(!location||location.placement!==placement)setNativeLocations(previous=>({...previous,[id]:{host,placement,memberId:member.id,videoId:mvVideo}}));
    host.querySelector('input')?.focus({preventScroll:true});
   }}/>;
 }
 function scoreForPhoto(member:Member){
  if(!canEdit||data.mode!=='live'||absence||!mvVideo)return null;
  const matches=people.filter(row=>row.memberIds.includes(member.id));
  if(matches.length===1&&scoreMembers.get(matches[0])?.id===member.id)return nativeScore(matches[0].id,member,'credit');
  if(matches.length||!personalProps||!roster.some(m=>m.id===member.id))return null;
  if(!hasPersonalScore(member))return null;
  return <PersonalMvScore key={[work.id,mvVideo,personalProps.ratings.scope,member.id].join(':')} {...personalProps} member={member}/>;
 }
 const credits=<PublicWorkCredits work={work} data={data} onMember={onMember} renderScore={scoreForPhoto} inScoringSection={hasMemberScores}/>;
 const switchView=(next:'mv'|'stage')=>{setSelection({workId:work.id,initialView,view:next});onViewChange?.(next);};
 function jumpToMemberDraft(){const id=memberDrafts[0]?.slice('ratings:'.length);if(!id)return;if(view==='stage')switchView('mv');window.requestAnimationFrame(()=>{const card=nativeLocations[id]?.host??memberCards.current[id]??document.getElementById(id);const button=card?.querySelector<HTMLButtonElement>('.editor-actions button:not(:disabled)');(button??card)?.scrollIntoView({block:'center',behavior:'smooth'});button?.focus({preventScroll:true});});}
 return <div className={'detail '+(view==='stage'?'stage-view':'')} data-work-id={work.id}><button className="back text-button" onClick={onBack}><ArrowLeft size={16}/>{backLabel}</button>
 <header className="music-work-title"><GroupLinks data={data} ids={work.groupIds} onGroup={onGroup}/><h1>{work.song||work.name}</h1>{headingDetails.length>0&&<p>{headingDetails.filter(Boolean).join(' · ')}</p>}</header>
 {sequence&&<SequencePreview sequence={sequence} currentId={work.id} catalog={data} onNext={onNext} nextDisabled={navigationBlockedKeys.length>0}/>}
 {sequenceLabel&&<div className="watch-context"><span>{sequenceLabel}</span><small>第 {sequencePosition} / {sequenceTotal} 首</small></div>}
 <div className="video-mode-row"><div className="video-mode-tabs" role="tablist" aria-label="视频版本" onFocus={event=>{for(const tab of event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'))tab.tabIndex=tab===(event.target as EventTarget)?0:-1;}} onKeyDown={event=>{
  if(event.altKey||event.ctrlKey||event.metaKey||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  const tabs=[...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')].filter(tab=>!tab.disabled&&!tab.hidden&&tab.getClientRects().length>0);
  const current=tabs.findIndex(tab=>tab===event.target);if(current<0||!tabs.length)return;
  const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(current+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
  event.preventDefault();tabs[next].focus();
 }}><button role="tab" id="mv-tab" tabIndex={view==='mv'?0:-1} aria-selected={view==='mv'} aria-controls="work-video-panel" onClick={()=>switchView('mv')}>{originalLabel}</button><button role="tab" id="stage-tab" tabIndex={view==='stage'?0:-1} aria-selected={view==='stage'} aria-controls="work-video-panel" onClick={()=>switchView('stage')}>舞台</button></div>{showScore&&<span>{view==='stage'?'舞台整体评分':officialMv?(hasMemberScores?'作品与本曲成员评分':'作品整体评分'):hasMemberScores?'MV 与本曲成员评分':'MV 整体评分'}</span>}</div>
 <div className="work-detail-top" id="work-video-panel" role="tabpanel" aria-labelledby={view==='stage'?'stage-tab':'mv-tab'}><div>
 {officialMv&&<>
  <section className="alternative-card track-mv" aria-label="官方 MV">
   <div><strong>官方 MV · {officialMv.channel}</strong><p>MV 仅供观看，评分仍记在原条目。</p></div>
   <AlternativeViewing key={work.id} kind="official-mv" work={work} onOpen={()=>setPlayerSession(n=>n+1)}/>
  </section>
  <p className="track-source-label">专辑音源 · EVERGLOW - Topic</p>
 </>}
 {!activeUrl?<div className="video-stage video-missing"><div className="stage-empty"><Disc3 size={44}/><h2>{view==='stage'?stageStatusLabel(work):'暂无视频'}</h2>{view!=='stage'?<p>暂时没有可播放的视频。</p>:!!work.stageSupplement?.watchLeads?.length&&!work.stageSupplement.alternatives.length&&<p>{stageStatusDescription(work)}</p>}
 {view==='stage'&&<div className="stage-empty-actions">
  {(work.stageSupplement?.alternatives.length||work.stageSupplement?.watchLeads?.length)
   ?<button type="button" className="button primary" aria-controls="other-performances" onClick={event=>{
    const other=event.currentTarget.closest('.detail')?.querySelector<HTMLElement>('#other-performances');
    other?.focus({preventScroll:true});
    other?.scrollIntoView({block:'start'});
   }}>看看其他表演</button>
   :work.stageSupplement?.researchNote&&validStageResearchNote(work.stageSupplement.researchNote)&&<button type="button" className="button primary" aria-controls="other-performances" onClick={event=>{
    const details=event.currentTarget.closest('.detail')?.querySelector<HTMLDetailsElement>('.stage-research-note');
    if(!details)return;
    details.open=true;
    details.querySelector('summary')?.focus({preventScroll:true});
    details.scrollIntoView({block:'center'});
   }}>查看资料与来源</button>}
  <button type="button" className="button" onClick={event=>{
   event.currentTarget.closest('.detail')?.querySelector<HTMLButtonElement>('#mv-tab')?.focus();
   switchView('mv');
  }}>返回 {originalLabel}</button>
 </div>}</div></div>:<WorkVideoPlayer key={playerSession} albumAudio={!!officialMv} playbackLabel={playback?.label} playbackCredit={playback?.credit} posterSrc={approvedPoster?.src??(loonaButterfly&&view==='mv'?'/artist/loona/approved-home/butterfly.jpg':triplesMedia&&activePlatform==='youtube'?(view==='mv'?triplesMedia.poster:triplesMedia.stagePoster):undefined)} posterLabel={approvedPoster?.label} posterIsReference={approvedPoster?.workReference} posterFit={approvedPoster?.fit??(approvedPoster?'contain':undefined)} posterSize={approvedPoster?.intrinsicSize} posterViewBox={approvedPoster?.viewBox} workId={work.id} view={view} platform={activePlatform} sourceKey={view==='stage'&&stage?stageSourceKey(stage):null} url={activeUrl} videoId={vid} embedUrl={playback?.embedUrl??(view==='stage'&&stage?stageEmbedUrl(stage):vid?youtubeEmbedUrl(vid):null)} title={title}/>}
 {activeUrl&&<div className="video-caption"><span>{title}</span>{!playback&&<a href={activeUrl} target="_blank" rel="noopener noreferrer">{activePlatformLabel} {officialMv?'音源':'原视频'}<ArrowUpRight size={13}/></a>}</div>}
 {loonaButterfly&&<div className="loona-associated-release"><img src="/artist/loona/approved-home/butterfly-album.jpg" width="96" height="96" alt="关联发行《X X》封面"/><div><strong>关联发行《X X》</strong><span>发行封面</span></div></div>}
 {!playback&&vid&&activePlatform==='youtube'&&<CaptionHelp/>}
 {view==='stage'&&stage&&<div className="stage-source">{stage.sameSongFallback&&<StageSameSongFallback stage={stage}/>}<p>{stage.channel} · {stageKind}{stage.sourceClass==='reupload'?' · 转载':stage.sourceClass==='third_party'?' · 第三方上传':''}</p>{stageNote&&<p className="stage-version-note">{stageNote}</p>}{stage.clip&&<p className="stage-reuse-note">整场中的单曲片段 · {formatStageTime(stage.clip.startSeconds)}–{formatStageTime(stage.clip.endSeconds)}<br/>{stage.platform==='bilibili'?'在 B 站原页选择最高画质，观看标注的区间。':'站内播放此片段；打开原视频会从起点开始，需自行在终点停止。'}</p>}{stage.reusesOriginalVideo&&<p className="stage-reuse-note">与 MV 页为同一支表演视频。</p>}{stage.higherCandidate&&<p className="stage-reuse-note">另有更高赞舞台可看，当前评分仍对应这支视频。<a href={stage.higherCandidate.url} target="_blank" rel="noopener noreferrer">观看另一版 ↗</a></p>}{!stageBound&&stageScore!==null&&<p className="stage-version-note">原有舞台分已保留，但对应的视频还未确认；暂不为这支视频改分。</p>}</div>}

 {view==='stage'&&<StageSupplements key={work.id} work={work} onOpen={()=>setPlayerSession(n=>n+1)}/>}
 </div>{showRecords&&<aside className={'work-aside '+(view==='stage'?'stage-aside':'')} aria-label={view==='mv'?(officialMv?'作品评分与记录':'MV 评分与记录'):showScore?'舞台评分与记录':'作品记录'}>
 {view==='mv'&&versionTags.length>0&&<div className="tags">{versionTags.map(tag=><span key={tag}>{tag}</span>)}</div>}
 {view==='mv'&&versionLinks.length>0&&<nav className="work-version-links" aria-label="作品版本与关联">{versionGroups.map(category=><div className="work-version-group" key={category}><span className="work-version-category">{category}</span><div>{versionLinks.filter(link=>link.categories.join(' / ')===category).map(link=><button type="button" key={link.workId} data-browse-anchor={'version-'+work.id+'-'+link.workId} data-member-work-trigger={'version:'+work.id+':'+link.workId} disabled={navigationBlockedKeys.length>0} onClick={event=>{event.currentTarget.focus({preventScroll:true});onVersion(link.workId);}}><span>{link.title}</span>{link.labels.length>0&&<small>{link.labels.join(' · ')}</small>}<ChevronRight size={14}/></button>)}</div></div>)}</nav>}
 {view==='mv'&&mvWarning&&<p className="verification">{mvWarning}</p>}

 {showScore&&<div className="work-score">
  <span>{view==='stage'?(canEdit?'我的整体舞台分':'整体舞台分'):officialMv?(canEdit?'我的作品分数':'作品分数'):(canEdit?'我的 MV 分数':'MV 分数')}</span>
  <strong>{score(view==='stage'?stageScore:work.score)}</strong>
  <small>{view==='stage'?(!stageBound&&stageScore!==null?'原有分数，对应视频未确认':stageBound?(stage?.clip?'对应当前舞台片段':'对应当前舞台视频'):'暂无可评分视频'):(work.watched||'观看状态未标记')}</small>
 </div>}
 {view==='stage'&&!canEdit&&work.watched&&<p className="work-viewing">作品观看状态　{work.watched}</p>}
 {work.note&&(view==='mv'||!canEdit)&&<>
   {view==='stage'&&<span className="work-note-label">作品点评</span>}
   <p className="my-note">{work.note}</p>
 </>}
 {canEdit&&<Editor key={scoreScope} albumAudio={!!companion} mvConflict={mvConflict} mvVideoId={mvVideo} table="works" id={work.id} mode={data.mode} publicCatalog={data} onSaved={onSaved} workView={view} stageVideoId={stageBound?stage?.videoId:null} sourceKey={stageBound?stageSourceKey(stage):null} onDirtyChange={markDirty} onNavigationBlockedChange={markNavigationBlocked} saveButtonRef={workSaveButton} onSaveAvailabilityChange={onWorkSaveState}/>}
 {view==='stage'&&!!stage&&<div className="stage-overall-note"><Music2 size={18}/><p>舞台只做整体评分。{hasMemberScores&&<><br/>成员个人评分保留在 {originalLabel} 页。</>}</p></div>}
 </aside>}</div>
 {triples&&<section className="triples-detail-connections">{view==='mv'&&triplesMedia?.releaseCover&&<div className="triples-associated-release"><h2>来自这张发行</h2><button type="button" onClick={()=>onArtistNavigate?.('/artists/triples?section=works&release='+encodeURIComponent(triplesMedia.releaseKey))}><img src={triplesMedia.releaseCover} width="136" height="136" alt={triplesMedia.releaseTitle+' · 发行封面'}/><span>{triplesMedia.releaseTitle}<small>发行封面</small></span><ChevronRight size={18}/></button></div>}<div className="triples-other-video"><h2>{view==='stage'?'回到音乐影像':'到舞台上再听一次'}</h2>{view==='mv'&&triplesMedia?.stagePoster&&<img src={triplesMedia.stagePoster} width="880" height="495" alt="Girls Never Die · M COUNTDOWN EP.843 舞台封面"/>}{view==='mv'&&stage&&<p>{stage.title}</p>}<button type="button" className="button" onClick={()=>{switchView(view==='stage'?'mv':'stage');document.getElementById('work-video-panel')?.scrollIntoView({block:'start'});}}>{view==='stage'?'查看 MV':'进入舞台'}<ChevronRight size={16}/></button></div></section>}
 {view==='mv'&&absence&&<section className="mv-no-members" aria-label="无成员出镜"><h2>本MV无成员真人出镜</h2><p>{absence.reason}</p><a href={absence.sources[0]} target="_blank" rel="noopener noreferrer">查看作品资料 ↗</a></section>}
 {personalEditors.length>0&&<div hidden={view==='stage'}>{personalEditors}</div>}
 {!hasMemberScores&&view==='mv'&&credits}
 {!absence&&<section hidden={view==='stage'||!hasMemberScores} className="section cast-section" aria-label="成员与评分">
  {hasMemberScores&&<>
   <div className="section-heading"><div><h2>成员与评分</h2></div></div>
   {credits}
  </>}
  {personalProps&&hasPersonal&&<PersonalMvRatingsPanel key={[work.id,mvVideo,personalProps.ratings.scope].join(':')} {...personalProps} roster={otherMembers}/>}
  <div className="cast-grid">{people.map(r=>{
   const member=scoreMembers.get(r);
   const label=member?memberDisplayName(member):r.name;
   const editable=canEdit&&data.mode==='live'&&!!member;
   const scoreControl=!canEdit?null:!member
    ?<div className="readonly-note">成员或作品尚未确认，暂时不能修改评分。</div>
    :editable&&!editingHistory(r.id,member)&&((mvVideo&&represented.has(member.id))||boundLocation(r.id,member))
    ?nativeScore(r.id,member,'cast')
    :<Editor key={scoreScope+':'+member?.id} mvConflict={mvConflict} mvVideoId={mvVideo} loona={loona} triples={triples} table="ratings" id={r.id} mode={data.mode} publicCatalog={data} onSaved={onSaved}
      onDirtyChange={markDirty} onNavigationBlockedChange={markNavigationBlocked} scoreMemberName={label} compact/>;
   return <article key={r.id} className="cast-card" id={'mv-cast-'+r.id} tabIndex={-1} aria-label={label+(officialMv?' · 本曲成员卡片':' · 本支 MV 成员卡片')}
    data-native-score-record={member?r.id:undefined} data-photo-member={member?.id} data-browse-anchor={'cast-'+r.id}
    ref={node=>{memberCards.current[r.id]=node;}}>
    <div className="mv-photo-stack">
     <MvIdentityPhoto work={work} memberId={member?.id??''} label={label} selectEdition={mvRecognitionEdition} live={data.mode==='live'}
      photo={member&&!mvConflict?personalMvPhoto(r,member.id,work.id):null}
      fallback={editable&&!mvConflict&&member?<MusicMemberPhoto member={member} live/>:undefined}>{editable&&scoreControl}</MvIdentityPhoto>
     {!mvConflict&&<MvPhotoReference photo={r.photo} referencePhoto={r.referencePhoto} label={label} live={data.mode==='live'}/>}
    </div>
    <div className="cast-copy">
     <button className="member-name" disabled={!member} onClick={()=>member&&onMember(member.id)}>
      <strong><span className="member-display-name">{label}</span></strong><ArrowUpRight size={15}/>
     </button>
     {castWarning(r.verification)&&<small className="cast-verification">{castWarning(r.verification)}</small>}
     <div className="cast-scores"><span>表现 <b>{score(r.score)}</b></span><span>造型 <b>{score(r.stylingScore)}</b></span></div>
     {!editable&&scoreControl}
     {r.memory&&<><small className="cast-field-label">记忆点</small><p className="memory">{r.memory}</p></>}
     {r.note&&<><small className="cast-field-label">评分备注</small><p className="cast-note">{r.note}</p></>}
    </div>
   </article>;
  })}</div>
 </section>}
 {view==='mv'&&<PublicProductionCredits work={work}/>}
 {canEdit&&data.mode==='live'&&!absence&&people.map(r=>boundLocation(r.id,scoreMembers.get(r))&&<NativeScorePortal key={r.id} location={nativeLocations[r.id]}>
  <Editor mvConflict={mvConflict} mvVideoId={mvVideo} loona={loona} triples={triples} table="ratings" id={r.id} mode={data.mode} publicCatalog={data} onSaved={onSaved} onDirtyChange={markDirty} onNavigationBlockedChange={markNavigationBlocked} compact initiallyOpen/>
 </NativeScorePortal>)}
 {sequenceLabel&&<section className="watch-next" aria-label="继续观看"><div><span className="eyebrow">KEEP WATCHING</span><h2>{nextWork?'接着看下一首':'这组暂时没有下一首 MV'}</h2>{nextWork?<p>{names(data,nextWork.groupIds)} · {nextWork.song||nextWork.name}</p>:<p>回到列表，换一支想看的作品。</p>}</div>{nextWork?<button className="button primary" disabled={navigationBlockedKeys.length>0} onClick={onNext}>下一首 MV<ChevronRight size={17}/></button>:<button className="button" onClick={onBack}>{backLabel}<ArrowLeft size={16}/></button>}</section>}
 <div className="detail-return"><span className="watch-save-context">{sequenceLabel&&<strong>{sequenceLabel} · 第 {sequencePosition} / {sequenceTotal} 首</strong>}{canEdit&&<span>{navigationBlockedKeys.length?'请先等待或核对本次保存结果，再继续下一首':dirtyKeys.length?`有 ${dirtyKeys.length} 条未保存修改，切换不会自动保存`:'切换视频不会清空未保存的输入'}</span>}</span><div>{canEdit&&<button className="button primary" disabled={!workSaveEnabled} onClick={()=>workSaveButton.current?.click()}>{retryWorkSave?'核对上次保存':'保存作品修改'}<Check size={15}/></button>}{hasMemberDraft&&<button className={"text-button member-draft-link "+(!workSaveEnabled?"primary":"")} onClick={jumpToMemberDraft}>去保存成员评分（{memberDrafts.length}）<ArrowUpRight size={15}/></button>}<button className="button detail-back" onClick={onBack}>{backLabel}<ArrowLeft size={16}/></button>{nextWork&&<button className="button next-work-button" title={"下一首 MV · "+(nextWork.song||nextWork.name)} aria-label={"下一首 MV · "+(nextWork.song||nextWork.name)} disabled={navigationBlockedKeys.length>0} onClick={onNext}><span>下一首 MV<small>{nextWork.song||nextWork.name}</small></span><ChevronRight size={17}/></button>}</div></div></div>;
}
