'use client';
import {useCanEdit} from '@/components/public-access';
import {useEffect, useState, useCallback, useRef, type RefObject} from 'react';
import {Check, LockKeyhole, ChevronRight, Star, LoaderCircle} from 'lucide-react';
import type {CatalogView as Catalog} from '@/lib/idol/types';
import {requestMessage} from '@/lib/idol/product-copy';
import {readResponse} from './presentation';

type EditorValues = Record<string,string|number|null>;
type EditorDetail = {revision:string; values:EditorValues; watchedOptions:string[]; pendingSave?:unknown};
type PendingEdit = {table:string; recordId:string; operationId:string; revision:string; values:EditorValues; mvVideoId?:string|null; stageVideoId?:string|null; stageSourceKey?:string|null};

function isEditorRevision(value:unknown):value is string {
 return typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
}

function isEditorObject(value:unknown):value is Record<string,unknown> {
 return !!value&&typeof value==='object'&&!Array.isArray(value);
}

function isEditorValues(input:unknown,table:string):input is EditorValues {
 if (!isEditorObject(input)) return false;
 const required=table==='works'?['score','stageScore','note','watched']:table==='ratings'?['score','stylingScore','memory','note']:['note'];
 if(!required.every(key=>Object.hasOwn(input,key)))return false;
 return Object.entries(input).every(([key,value]) =>
  ['score','stageScore','stylingScore','favorite'].includes(key)
   ? value===null || (typeof value==='number' && Number.isFinite(value))
   : value===null || typeof value==='string');
}

function LoonaScoreInput({value,onChange,disabled,label}:{value:number|null;onChange:(value:number|null)=>void;disabled:boolean;label:string}){
 const [focused,setFocused]=useState(false);
 const adjust=(delta:number)=>onChange(Math.max(0,Math.min(10,Math.round(((value??0)+delta)*10)/10)));
 return <div className="loona-score-control">
  <div className="loona-score-stepper">
   <button type="button" aria-label={label+'减少 0.1'} disabled={disabled||value===null||value<=0} onClick={()=>adjust(-.1)}>−</button>
   <div className="score-input"><input aria-label={label} inputMode="decimal" type="number" min="0" max="10" step="0.1" placeholder="未评分" disabled={disabled} value={value===null?'':focused?value:value.toFixed(1)} onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)} onChange={event=>{const text=event.target.value;if(text==='')onChange(null);else if(Number.isFinite(Number(text)))onChange(Math.round(Number(text)*10)/10);}}/><small>/ 10</small></div>
   <button type="button" aria-label={label+'增加 0.1'} disabled={disabled||(value!==null&&value>=10)} onClick={()=>adjust(.1)}>+</button>
  </div>
  <button type="button" className="loona-score-clear" aria-label={label+'清除评分'} disabled={disabled||value===null} onClick={()=>onChange(null)}>清除评分</button>
  <small>0–10 分，每次调整 0.1。未评分与 0.0 分开记录。</small>
 </div>;
}

export function Editor({publicCatalog,albumAudio=false,mvConflict=false,mvVideoId,table,id,mode,onSaved,compact=false,initiallyOpen=false,scoreMemberName,loona=false,triples=false,madein=false,editorial=false,workView,stageVideoId,sourceKey,onDirtyChange,onNavigationBlockedChange,saveButtonRef,onSaveAvailabilityChange}:{publicCatalog?:Catalog;albumAudio?:boolean;mvConflict?:boolean;mvVideoId?:string|null;table:'works'|'members'|'ratings'|'groups';id:string;mode:Catalog['mode'];onSaved:()=>void;compact?:boolean;initiallyOpen?:boolean;scoreMemberName?:string;loona?:boolean;triples?:boolean;madein?:boolean;editorial?:boolean;workView?:'mv'|'stage';stageVideoId?:string|null;sourceKey?:string|null;onDirtyChange?:(key:string,dirty:boolean)=>void;onNavigationBlockedChange?:(key:string,blocked:boolean)=>void;saveButtonRef?:RefObject<HTMLButtonElement|null>;onSaveAvailabilityChange?:(enabled:boolean,retry:boolean)=>void}){
 const canEdit=useCanEdit();
 const [open,setOpen]=useState(initiallyOpen||table==='works');
 const [detail,setDetail]=useState<EditorDetail|null>(null);
 const [draft,setDraft]=useState<EditorValues>({});
 const [state,setState]=useState<'idle'|'loading'|'saving'|'saved'|'error'>('idle');
 const [message,setMessage]=useState('');
 const pendingSave=useRef<PendingEdit|null>(null);
 const [pendingRetry,setPendingRetry]=useState(false);
 const [stageDraftVideoId,setStageDraftVideoId]=useState<string|null>(stageVideoId??null);
 const [stageDraftSourceKey,setStageDraftSourceKey]=useState<string|null>(sourceKey??stageVideoId??null);
 const [mvDraftVideoId,setMvDraftVideoId]=useState(mvVideoId);
 const saving=useRef(false);
 // A dispatched write may still finish after a notebook switch. Its
 // receipt belongs to this editor and must not refresh the next one.
 const mounted=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const readAbort=useRef<AbortController|null>(null);
 const load=useCallback(async()=>{
  if(!canEdit||mode!=='live')return;
  readAbort.current?.abort();
  const controller=new AbortController();
  readAbort.current=controller;
  const timeout=setTimeout(()=>controller.abort(),30000);
  const stopTimer=()=>clearTimeout(timeout);
  controller.signal.addEventListener('abort',stopTimer,{once:true});
  setState('loading');
  setMessage('');
  try{
   const response=await fetch(`/api/records?table=${table}&id=${id}`,{cache:'no-store',signal:controller.signal})
    .catch(()=>{throw new Error('未能连接手帐，请检查网络后重新载入。当前输入已保留。');});
   const record=await readResponse(response);
   if(readAbort.current!==controller)return;
   if(controller.signal.aborted)throw new Error('读取用时较长，请重试。输入会保留。');
   if(!response.ok)throw new Error(requestMessage(record&&typeof record==='object'&&'error' in record?record.error:null));
   if(!isEditorObject(record)||!isEditorValues(record.values,table)||!isEditorRevision(record.revision)||
      record.table!==table||record.recordId!==id||
      !Array.isArray(record.watchedOptions)||!record.watchedOptions.every(item=>typeof item==='string')){
    throw new Error('这条记录未能完整读取，请重试。');
   }
   const pending=record.pendingSave;
   if(pending!=null&&(!isEditorObject(pending)||typeof pending.operationId!=='string'||!/^[a-f0-9-]{36}$/.test(pending.operationId)||
      typeof pending.status!=='string'||!['prepared','dispatching','uncertain','acknowledged'].includes(pending.status))){
    throw new Error('这条记录未能完整读取，请重试。');
   }
   setDetail({revision:record.revision,values:record.values,watchedOptions:record.watchedOptions,pendingSave:pending});
   setDraft(record.values);
   pendingSave.current=null;
   setPendingRetry(false);
   setState('idle');
   if(pending)setMessage('上次保存结果还未确认，请让助手处理后再继续。');
  }catch(error){
   if(readAbort.current!==controller)return;
   setState('error');
   setMessage(controller.signal.aborted?'读取用时较长，请重试。输入会保留。':error instanceof Error?error.message:'记录暂时未能读取。');
  }finally{
   stopTimer();
   controller.signal.removeEventListener('abort',stopTimer);
   if(readAbort.current===controller)readAbort.current=null;
  }
 },[table,id,mode,canEdit]);
 useEffect(()=>{
  let active=true;
  if(open)void Promise.resolve().then(()=>{if(active)void load();});
  return()=>{active=false;readAbort.current?.abort();readAbort.current=null;};
 },[open,load]);
 const dirty=!!detail&&JSON.stringify(draft)!==JSON.stringify(detail.values);
 useEffect(()=>{onDirtyChange?.(table+':'+id,dirty);return()=>onDirtyChange?.(table+':'+id,false);},[dirty,table,id,onDirtyChange]);
 const navigationBlocked=state==='saving'||pendingRetry||!!detail?.pendingSave;
 useEffect(()=>{onNavigationBlockedChange?.(table+':'+id,navigationBlocked);return()=>onNavigationBlockedChange?.(table+':'+id,false);},[navigationBlocked,table,id,onNavigationBlockedChange]);
 // A retry replays the original operation, including the old video and clip.
 // Both save backends check that operation before authorizing a new write.
 const stageSourceMismatch=!pendingRetry&&table==='works'&&!!detail&&draft.stageScore!==detail.values.stageScore&&(stageDraftVideoId!==(stageVideoId??null)||stageDraftSourceKey!==(sourceKey??stageVideoId??null));
 // An in-progress score can be restored to its original value. Notes and
 // a separately bound stage score stay editable even if the MV link conflicts.
 const isMvScore=(key:string)=>key==='score'||key==='stylingScore';
 const mvScoreDirty=!!detail&&Object.keys(draft).some(key=>isMvScore(key)&&draft[key]!==detail.values[key]);
 const mvSourceChanged=mvScoreDirty&&mvDraftVideoId!==mvVideoId;
 const scoreDisabled=(key:string)=>state==='saving'||state==='loading'||pendingRetry||(key==='stageScore'&&!stageVideoId)||
  (isMvScore(key)&&(mvSourceChanged||(mvConflict&&draft[key]===detail?.values[key])));
 function changeScore(key:string,value:number|null){
  if(!detail||scoreDisabled(key))return;
  if(key==='stageScore'&&draft.stageScore===detail.values.stageScore){
   setStageDraftVideoId(stageVideoId??null);
   setStageDraftSourceKey(sourceKey??stageVideoId??null);
  }
  // Performance and styling are a single MV draft. Changing the second
  // field must not rebind the first one after a background catalog refresh.
  if(isMvScore(key)&&!mvScoreDirty)setMvDraftVideoId(mvVideoId);
  setDraft({...draft,[key]:value});
 }
 // A retry uses the held request verbatim. The server reads its receipt or
 // checks the current URL again before it can start a new journal entry.
 const mvScoreMismatch=!pendingRetry&&mvScoreDirty&&(mvConflict||mvSourceChanged);
 const canSave=canEdit&&!stageSourceMismatch&&!mvScoreMismatch&&mode==='live'&&!detail?.pendingSave&&(dirty||pendingRetry)&&state!=='saving'&&state!=='loading';
 useEffect(()=>{onSaveAvailabilityChange?.(canSave,pendingRetry);},[canSave,pendingRetry,onSaveAvailabilityChange]);
 const hiddenWorkScoreDirty=table==='works'&&workView&&detail&&!stageSourceMismatch&&!mvScoreMismatch&&!navigationBlocked&&
  draft[workView==='stage'?'score':'stageScore']!==detail.values[workView==='stage'?'score':'stageScore'];
 useEffect(()=>{if(!dirty&&!navigationBlocked)return;const h=(e:BeforeUnloadEvent)=>e.preventDefault();window.addEventListener('beforeunload',h);return()=>window.removeEventListener('beforeunload',h);},[dirty,navigationBlocked]);
 const fields=table==='works'?[['score',albumAudio?'作品分数':'MV 分数','score'],['stageScore','舞台分数','score'],['watched','观看状态','select'],['note','我的点评','text']]:table==='members'?[['note','我的备注','text']]:table==='ratings'?[['score','表现分','score'],['stylingScore','造型喜欢','score'],['memory','记忆点','text'],['note','我的备注','text']]:[['note','我的备注','text']];
 async function save(){
  if(!canSave||!detail||saving.current||(pendingRetry&&!pendingSave.current))return;
  saving.current=true;
  setState('saving');
  setMessage('');
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),30000);
  try{
   if(!pendingSave.current){
    const values=Object.fromEntries(Object.entries(draft).filter(([key,value])=>value!==detail.values[key]));
    pendingSave.current={table,recordId:id,revision:detail.revision,operationId:crypto.randomUUID(),values,
     ...(mvScoreDirty&&mvDraftVideoId!==undefined?{mvVideoId:mvDraftVideoId}:{}),
     ...(table==='works'&&Object.hasOwn(values,'stageScore')?{stageVideoId:stageDraftVideoId,stageSourceKey:stageDraftSourceKey}:{})};
   }
   const response=await fetch('/api/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(pendingSave.current),signal:controller.signal})
    .catch(()=>{throw new Error('未能连接手帐。当前输入已保留，请恢复网络后核对上次保存。');});
   const result=await readResponse(response);
   if(!mounted.current)return;
   if(!response.ok){
    const errorCode=isEditorObject(result)?result.error:null;
    // Only our route's explicit 413 happens before saveRecord. A proxy's
    // response must leave the original operation available for verification.
    const code=response.status===413?(errorCode==='REQUEST_TOO_LARGE'?'INVALID_TEXT':null):errorCode;
    if(typeof code==='string'&&['EDIT_CONFLICT','SCHEMA_CHANGED','INVALID_SCORE','INVALID_TEXT','INVALID_STATUS','FIELD_NOT_ALLOWED','PREFLIGHT_FAILED','STAGE_SOURCE_CHANGED','MV_SOURCE_CHANGED','MEMBER_SCORE_BINDING','MV_HAS_NO_MEMBERS'].includes(code)){
     pendingSave.current=null;
    }
    throw new Error(requestMessage(code));
   }
   const request=pendingSave.current;
   if(!isEditorObject(result)||!isEditorRevision(result.revision)||result.revision===request.revision||
      !isEditorValues(result.values,table)||result.saved!==true||result.verified!==true||
      result.operationId!==request.operationId||result.table!==request.table||result.recordId!==request.recordId){
    throw new Error('保存结果尚未确认，请核对上次保存。');
   }
   // Reconcile the submitted clip, even if the page now shows a new one.
   if(Object.hasOwn(request.values,'stageScore')&&
      (!isEditorObject(result.stageSource)||result.stageSource.videoId!==request.stageVideoId||result.stageSource.sourceKey!==request.stageSourceKey)){
    throw new Error('保存结果尚未确认，请核对上次保存。');
   }
   const savedValues=result.values;
   if(Object.keys(detail.values).some(key=>!Object.hasOwn(savedValues,key))||
      Object.entries(request.values).some(([key,value])=>savedValues[key]!==value)){
    throw new Error('保存结果尚未确认，请核对上次保存。');
   }
   pendingSave.current=null;
   setPendingRetry(false);
   setDetail({...detail,revision:result.revision,values:result.values});
   setDraft({...result.values});
   setState('saved');
   setMessage('已保存');
   onSaved();
  }catch(error){
   if(!mounted.current)return;
   setPendingRetry(!!pendingSave.current);
   setState('error');
   setMessage(controller.signal.aborted?'未及时收到保存结果，请核对上次保存。':error instanceof Error?error.message:'连接暂时中断，请核对上次保存。');
  }finally{
   clearTimeout(timeout);
   saving.current=false;
  }
 }
 function scoreRecovery(kind:'mv'|'stage'){
  if(!detail||navigationBlocked||state==='loading')return null;
  const stage=kind==='stage';
  const action=stage?'还原舞台分':table==='ratings'?'还原成员评分':albumAudio?'还原作品分数':'还原 MV 分数';
  const keys=stage?['stageScore']:table==='ratings'?['score','stylingScore']:['score'];
  return <div className="score-recovery">
   <p role="status">{stage?'舞台来源已变化。':albumAudio?'作品版本尚未确认。':'这支 MV 的版本尚未确认。'}{action}后，可保存其他修改。</p>
   <button type="button" className="text-button" onClick={event=>{
    if(saving.current||pendingSave.current)return;
    setDraft(previous=>{
     const next={...previous};
     for(const key of keys)if(previous[key]!==detail.values[key])next[key]=detail.values[key];
     return next;
    });
    setState('idle');
    setMessage('');
    event.currentTarget.closest('.editor')?.querySelector('textarea')?.focus();
   }}>{action}</button>
  </div>;
 }
 if(!canEdit){const record=publicCatalog?.[table].find(row=>row.id===id) as unknown as Record<string,unknown>|undefined;return <div className="public-record" aria-label="公开记录，只读">{fields.filter(([key])=>table!=='works'||!workView||(key!=='score'||workView==='mv')&&(key!=='stageScore'||workView==='stage')).map(([key,label,type])=><p key={key}><span>{label}：</span><span style={{whiteSpace:'pre-wrap'}}>{record?.[key]===null||record?.[key]===undefined?type==='score'?'未评分':'—':String(record[key])||'—'}</span></p>)}</div>;}
 if(mode==='snapshot')return <div className="readonly-note"><LockKeyhole size={14}/>暂时只能浏览，评分保存暂不可用</div>;
 if(!open)return <button className="text-button editor-open" aria-label={scoreMemberName?(mvConflict?'查看'+scoreMemberName+'的记录':'给'+scoreMemberName+'评分'):undefined} onClick={()=>setOpen(true)}><Star size={14}/>{mvConflict?'查看记录':scoreMemberName?'个人评分':table==='members'?'我的备注':table==='groups'?'我的团体笔记':'评分与备注'}<ChevronRight size={14}/></button>;
 return <div data-navigation-blocked={navigationBlocked?'true':undefined} data-dirty={dirty?'true':undefined} className={'editor '+(compact?'compact ':'')+(workView==='stage'?'stage-editor':'')}><div className="editor-heading"><span>{table==='works'?'我的作品记录':'记录这一刻'}</span>{state==='loading'&&<LoaderCircle size={14} className="spin"/>}</div>{detail&&<div className="editor-fields">{fields.filter(([key])=>table!=='works'||!workView||(key!=='score'||workView==='mv')&&(key!=='stageScore'||workView==='stage')).map(([key,label,type])=><label key={key} className={type==='text'?'wide':''}><span>{table==='works'&&workView==='stage'?(key==='stageScore'?'作品整体舞台分':key==='note'?(albumAudio?'作品点评（与音源共用）':'作品点评（与 MV 共用）'):key==='watched'?(albumAudio?'作品观看状态（与音源共用）':'作品观看状态（与 MV 共用）'):label):label}</span>{type==='score'?(loona||triples||madein||editorial)?<LoonaScoreInput value={typeof draft[key]==='number'?draft[key]:null} label={key==='stageScore'?'作品整体舞台分':label} disabled={scoreDisabled(key)} onChange={value=>changeScore(key,value)}/>:<div className="score-input"><input disabled={scoreDisabled(key)} aria-label={key==='stageScore'?'作品整体舞台分':label} type="number" min="0" max="10" step="0.1" placeholder="—" value={draft[key]??''} onChange={e=>changeScore(key,e.target.value===''?null:Number(e.target.value))}/><small>/ 10</small></div>:type==='select'?<select disabled={state==='saving'||state==='loading'||pendingRetry} value={draft[key]??''} onChange={e=>setDraft({...draft,[key]:e.target.value})}><option value="" disabled>选择状态</option>{detail.watchedOptions.map((s:string)=><option key={s}>{s}</option>)}</select>:<textarea disabled={state==='saving'||state==='loading'||pendingRetry} aria-label={label} value={draft[key]??''} rows={key==='memory'?2:3} placeholder={key==='memory'?'留下一个记忆点':'写下打动你的细节…'} onChange={e=>setDraft({...draft,[key]:e.target.value})}/>}</label>)}</div>}<div className="editor-actions"><button ref={saveButtonRef} className="button small primary" disabled={!canSave} onClick={save}>{state==='saving'?<LoaderCircle className="spin" size={14}/>:<Check size={14}/>}{pendingRetry?'核对上次保存':table==='works'?'保存作品修改':'保存此条记录'}</button>{state==='error'&&!pendingRetry&&<button className="text-button" onClick={()=>{if(!dirty||window.confirm('重新载入会清空尚未保存的输入，继续吗？'))void load();}}>重新载入</button>}</div>
 {stageSourceMismatch&&scoreRecovery('stage')}
 {mvScoreMismatch&&scoreRecovery('mv')}
 {hiddenWorkScoreDirty&&<p className="save-message">另一个视频页有未保存评分，将随本次作品修改一并保存。</p>}{table==='works'&&workView==='stage'&&!stageVideoId&&<p className="save-message">{detail&&detail.values.stageScore!==null?'原有舞台分已保留，但对应视频还未确认。':'暂无可评分的舞台视频。'}{albumAudio?'可以先听音源或看下方其他现场。':'可以先看 MV 或下方其他现场。'}</p>}{message&&(state!=='saved'||!dirty)&&<p className={'save-message '+(state==='error'?'error':'')} role="status">{message}</p>}{dirty&&state!=='saving'&&<small className="unsaved">有未保存修改</small>}</div>;
}
