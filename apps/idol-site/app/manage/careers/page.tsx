'use client';
import {useEffect,useRef,useState} from 'react';
import {runCareerChunks,type CareerStatus} from './flow';
import '../manage.css';
type Preview={expected:{snapshot:string;epoch:number;schemaHash:string;batchHash:string};operationId:string;memberCount:number;claimCount:number;applied:number;revisions:Record<string,string>;rows:{memberId:string;name:string;changes:{field:string;before:string;after:string|string[]}[]}[]};
type Status=CareerStatus;
const storageKey='career-batch-review-v1';
const labels:Record<string,string>={profile:'职业简介',role:'定位',officialUrl:'官方链接'};
const failure='操作暂未完成，请核对状态。';
const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const count=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
const digest=(value:unknown)=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
function storedOperation(){
 const stored:unknown=JSON.parse(localStorage.getItem(storageKey)??'null');
 if(stored===null)return null;
 if(!record(stored)||typeof stored.operationId!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(stored.operationId))throw new Error(failure);
 return stored.operationId;
}
function isPreview(d:Record<string,unknown>):d is Record<string,unknown>&Preview{
 const {expected,revisions,rows}=d;
 if(!record(expected)||typeof expected.snapshot!=='string'||!count(expected.epoch)||!digest(expected.schemaHash)||!digest(expected.batchHash)
   ||!count(d.memberCount)||!count(d.claimCount)||!count(d.applied)||d.applied>d.memberCount||!record(revisions)
   ||Object.keys(revisions).length!==d.memberCount||!Object.values(revisions).every(digest)||!Array.isArray(rows))return false;
 const seen=new Set<string>();
 for(const row of rows){
  if(!record(row)||typeof row.memberId!=='string'||!Object.hasOwn(revisions,row.memberId)||seen.has(row.memberId)
   ||typeof row.name!=='string'||!Array.isArray(row.changes))return false;
  seen.add(row.memberId);
  for(const change of row.changes){
   if(!record(change)||typeof change.field!=='string'||!Object.hasOwn(labels,change.field)||typeof change.before!=='string')return false;
   if(typeof change.after!=='string'&&!(Array.isArray(change.after)&&change.after.every(v=>typeof v==='string')))return false;
  }
 }
 return true;
}
function isStatus(d:Record<string,unknown>):d is Record<string,unknown>&Status{
 if(!count(d.total)||!count(d.recorded)||!count(d.applied)||!Array.isArray(d.rows)||d.rows.length!==d.total
    ||typeof d.complete!=='boolean'||(d.interrupted!==undefined&&typeof d.interrupted!=='boolean'))return false;
 const members=new Set<string>();
 let applied=0,recorded=0;
 for(const row of d.rows){
  if(!record(row)||typeof row.memberId!=='string'||members.has(row.memberId)||typeof row.state!=='string'
    ||!['pending','verified','conflict','rolled_back'].includes(row.state)||typeof row.rollbackEligible!=='boolean'
    ||!(row.conflictReason===null||typeof row.conflictReason==='string'))return false;
  members.add(row.memberId);
  if(row.state==='verified')applied++;
  if(row.state!=='pending')recorded++;
 }
 return applied===d.applied&&recorded===d.recorded&&d.complete===(applied===d.total);
}
export default function Careers(){const [preview,setPreview]=useState<Preview|null>(null),[operationId,setOperationId]=useState(''),[status,setStatus]=useState<Status|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[uncertain,setUncertain]=useState(false);const lock=useRef(false),controller=useRef<AbortController|null>(null),mounted=useRef(true);
 useEffect(()=>{
  mounted.current=true;
  let active=true;
  void Promise.resolve().then(()=>{
   if(!active)return;
   let previous=null;
   try{previous=storedOperation();}catch{/* A read-only preview still works without browser storage. */}
   setOperationId(previous??crypto.randomUUID());
   setUncertain(!!previous);
  });
  return()=>{active=false;mounted.current=false;controller.current?.abort();};
 },[]);
 async function act(action:'preview'|'apply'|'rollback'|'status'){
  if(lock.current)return;
  if(action==='apply'&&!window.confirm('将更新预览中的职业简介、定位和官方链接。确认保存整批资料吗？'))return;
  if(action==='rollback'&&!window.confirm('恢复本次更新的公开字段？之后修改过的字段会暂停恢复，其他资料保持当前内容。'))return;
  const writing=action==='apply'||action==='rollback';
  if(writing){
   // Keep the recovery key before dispatch. Preview and status never replace it.
   try{
    const current=storedOperation();
    if(current&&current!==operationId){
     setOperationId(current);setUncertain(true);setPreview(null);setStatus(null);setError('');
     return;
    }
    localStorage.setItem(storageKey,JSON.stringify({operationId}));
    if(storedOperation()!==operationId)throw new Error(failure);
   }catch{setError(failure);return;}
  }
  lock.current=true;setBusy(true);setError('');
  const abort=new AbortController();
  controller.current=abort;
  const send=async()=>{
   const timer=setTimeout(()=>abort.abort(),60000);
   try{
    const r=await fetch(action==='status'?'/api/manage/careers?operationId='+encodeURIComponent(operationId):'/api/manage/careers',{
     signal:abort.signal,method:action==='status'?'GET':'POST',cache:'no-store',
     ...(action==='status'?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify({
      action,operationId,...(action==='apply'?{revisions:preview?.revisions,expected:preview?.expected}:{}),
     })}),
    });
    if(!r.headers.get('content-type')?.includes('application/json'))throw new Error(failure);
    const d:unknown=await r.json();
    if(abort.signal.aborted||!record(d))throw new Error(failure);
    if(!r.ok)throw new Error(typeof d.message==='string'?d.message:failure);
    if(d.operationId!==operationId)throw new Error(failure);
    return d;
   }finally{clearTimeout(timer);}
  };
  const readStatus=async()=>{
   const d=await send();
   if(!isStatus(d))throw new Error(failure);
   return d;
  };
  try{
   if(action==='apply'||action==='rollback'){
    await runCareerChunks(action,readStatus,d=>{if(mounted.current){setStatus(d);setUncertain(!!d.interrupted);}},abort.signal);
   }else if(action==='preview'){
    const d=await send();
    if(!isPreview(d))throw new Error(failure);
    setPreview(d);setStatus(null);setUncertain(false);
   }else{
    const d=await readStatus();
    setStatus(d);setUncertain(!!d.interrupted);
   }
  }catch(e){
   if(mounted.current){
    setError(abort.signal.aborted?'响应等待较久，请核对本次状态后再继续。':(e as Error).message);
    if(action==='preview')setPreview(null);
    if(writing)setUncertain(true);
   }
  }finally{lock.current=false;if(mounted.current)setBusy(false);}
 }
 return <main className="manage-shell"><a className="text-button" href="/manage">← 管理资料</a><div className="manage-heading"><h1>更新成员职业资料</h1><p>先查看已审核的简介、定位和官方链接，再确认保存。</p></div><section className="panel"><div className="manage-save"><button className="button" disabled={busy||!operationId||uncertain} onClick={()=>void act('preview')}>预览本批资料</button><button className="button primary" disabled={busy||!preview||uncertain||status?.complete||status?.rows.some(r=>['conflict','rolled_back'].includes(r.state))} onClick={()=>void act('apply')}>{status?.applied?'继续本次更新':'确认更新预览资料'}</button><button className="button" disabled={busy||!operationId} onClick={()=>void act('status')}>核对本次状态</button><button className="button" disabled={busy||!status?.rows.some(r=>r.rollbackEligible)||status?.rows.some(r=>r.state==='conflict'&&!r.rollbackEligible)||uncertain} onClick={()=>void act('rollback')}>恢复本次更新</button></div>{busy&&<p role="status">正在处理，请稍候…</p>}{error&&<p role="alert">{error}</p>}{uncertain&&<p>请先核对本次状态，再继续操作。</p>}{status&&<p role="status">已核对保存 {status.applied} / {status.total} 位成员。{status.complete?'本批更新完成。':status.rows.some(r=>r.state==='conflict'&&!r.rollbackEligible)?'本次更新的字段或存储发生变化，请先核对。':status.rows.some(r=>r.conflictReason==='untouched_fields_changed')?'其他资料后来有修改；恢复本次更新会保留这些修改。':status.rows.some(r=>r.state==='rolled_back')?'已恢复的记录不会再次更新。':'可以继续预览或恢复本次已保存的内容。'}</p>}{preview&&<p>本批 {preview.claimCount} 项资料，涉及 {preview.memberCount} 位成员；本次已更新 {preview.applied} 位。</p>}</section>{preview?.rows.map(row=><section className="panel" key={row.memberId} style={{marginTop:16}}><h2>{row.name||row.memberId}</h2>{row.changes.map(c=><div key={c.field}><h3>{labels[c.field]}</h3><p><small>当前</small><br/>{c.before||'尚未填写'}</p><p><small>更新为</small><br/>{Array.isArray(c.after)?c.after.join('、'):c.after}</p></div>)}</section>)}</main>;
}
