'use client';
import {useCallback,useEffect,useRef,useState} from 'react';

type Pair={
 memberName:string;song:string;memberId:string;workId:string;videoId:string;
 recordId:string|null;revision:string|null;
};
type Preview={token:string;pairs:Pair[];missing:number};
type Batch={endpoint:string;batch:string;count:number;countText:string;description:string};
type Pending={body:{operationId:string;token:string};preview:Preview};
const failure='关联操作未完成。';
const isRecord=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==='string'&&/^rec[A-Za-z0-9]+$/.test(v);
const digest=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
function validPairs(value:unknown,count:number):value is Pair[]{
 if(!Array.isArray(value)||value.length!==count)return false;
 const members=new Set<string>(),records=new Set<string>();
 for(const row of value){
  if(!isRecord(row)||typeof row.memberName!=='string'||!row.memberName||typeof row.song!=='string'||!row.song
    ||!id(row.memberId)||!id(row.workId)||typeof row.videoId!=='string'||!/^[A-Za-z0-9_-]{11}$/.test(row.videoId))return false;
  if(members.has(row.memberId))return false;
  members.add(row.memberId);
  if(row.recordId===null&&row.revision===null)continue;
  if(!id(row.recordId)||!digest(row.revision)||records.has(row.recordId))return false;
  records.add(row.recordId);
 }
 return true;
}
function sameTargets(expected:Pair[],actual:Pair[]){
 return expected.every(p=>actual.some(other=>p.memberId===other.memberId&&p.workId===other.workId&&p.videoId===other.videoId
   &&p.memberName===other.memberName&&p.song===other.song&&(!p.recordId||other.recordId===p.recordId)));
}
async function call(endpoint:string,controller:AbortController,body?:Pending['body']){
 const timer=setTimeout(()=>controller.abort(),30000);
 try{
  const r=await fetch(endpoint,{cache:'no-store',signal:controller.signal,...(body?{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
  }:{})});
  if(!r.headers.get('content-type')?.includes('application/json'))throw new Error(failure);
  const d:unknown=await r.json();
  if(controller.signal.aborted||!isRecord(d))throw new Error(failure);
  if(!r.ok)throw new Error(typeof d.message==='string'?d.message:failure);
  return d;
 }finally{clearTimeout(timer);}
}
async function readPreview(endpoint:string,controller:AbortController,batch:string,count:number):Promise<Preview>{
 const d=await call(endpoint,controller);
 if(d.batch!==batch||!digest(d.token)||!validPairs(d.pairs,count))throw new Error(failure);
 const missing=d.pairs.filter(p=>!p.recordId).length;
 if(d.missing!==missing)throw new Error(failure);
 return {token:d.token,pairs:d.pairs,missing};
}

export function RelationBatch({endpoint,batch,count,countText,description}:Batch){
 const [preview,setPreview]=useState<Preview|null>(null),[pending,setPending]=useState<Pending|null>(null);
 const [busy,setBusy]=useState(false),[checking,setChecking]=useState(false);
 const [error,setError]=useState(''),[confirmed,setConfirmed]=useState(false);
 const active=useRef<AbortController|null>(null),saving=useRef(false);
 const refresh=useCallback(async()=>{
  if(saving.current)return;
  active.current?.abort();
  const controller=new AbortController();
  active.current=controller;
  setError('');setConfirmed(false);setChecking(true);
  try{
   const latest=await readPreview(endpoint,controller,batch,count);
   if(active.current===controller)setPreview(latest);
  }catch(e){
   if(active.current===controller){
    setPreview(null);
    setError(controller.signal.aborted?failure:(e as Error).message);
   }
  }finally{
   if(active.current===controller){active.current=null;setChecking(false);}
  }
 },[endpoint,batch,count]);
 useEffect(()=>{
  let mounted=true;
  void Promise.resolve().then(()=>{if(mounted)void refresh();});
  return()=>{mounted=false;active.current?.abort();active.current=null;};
 },[refresh]);
 async function apply(){
  if(saving.current||active.current||(!pending&&preview?.missing!==count))return;
  const operation=pending??(preview?{preview,body:{operationId:crypto.randomUUID(),token:preview.token}}:null);
  if(!operation)return;
  const controller=new AbortController();
  active.current=controller;saving.current=true;
  setBusy(true);setError('');setConfirmed(false);setPending(operation);
  try{
   const d=await call(endpoint,controller,operation.body);
   if(active.current!==controller)return;
   if(d.saved!==true||d.verified!==true||d.batch!==batch||d.operationId!==operation.body.operationId
     ||!validPairs(d.pairs,count)||d.pairs.some(p=>!p.recordId)||!sameTargets(operation.preview.pairs,d.pairs))throw new Error(failure);
   // A retried receipt can be older than a later edit to the same record.
   const latest=await readPreview(endpoint,controller,batch,count);
   if(active.current!==controller)return;
   setPreview(latest);
   if(latest.missing||!sameTargets(d.pairs,latest.pairs))throw new Error(failure);
   setPending(null);setConfirmed(true);
  }catch(e){
   if(active.current===controller)setError(controller.signal.aborted?failure:(e as Error).message);
  }finally{
   saving.current=false;
   if(active.current===controller){active.current=null;setBusy(false);}
  }
 }
 return <main className="manage-shell">
  <a href="/manage">返回管理资料</a>
  <h1>{'补建'+countText+'条成员关联'}</h1>
  <p>{description}</p>
  {error&&<p role="alert">{error}</p>}
  {confirmed&&<p role="status">{countText+'条关联已保存并回读核验。'}</p>}
  <ul>{(preview?.pairs??[]).map(p=><li key={p.memberId}>
   <strong>{p.memberName} · {p.song}</strong>
   <p>记录：{p.recordId??'尚未创建'}</p>
   {p.revision&&<p>版本：{p.revision}</p>}
  </li>)}</ul>
  <button disabled={busy} onClick={()=>void refresh()}>核对当前状态</button>{' '}
  <button disabled={busy||checking||!pending&&preview?.missing!==count} onClick={()=>void apply()}>
   {busy?'正在保存…':pending?'重试同一次操作':'新增这'+countText+'条空白关联'}
  </button>
  {pending&&!busy&&<p>重试会核对同一次操作。若已确认是资料冲突，请刷新页面后重新预览。</p>}
 </main>;
}
