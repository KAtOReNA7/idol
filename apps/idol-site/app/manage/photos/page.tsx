'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowUpRight,Check,ImagePlus,LoaderCircle} from 'lucide-react';
import {ImportHeader} from '../import-header';
import {PhotoLightbox} from '@/components/photo-lightbox';
import '../manage.css';
import './photos.css';

type Candidate={
 id:string;memberName:string;song:string;version:string;kindLabel:string;sourceUrl:string;sourceName:string;
 fileName:string;sha256:string;byteLength:number;width:number;height:number;
 state:'ready'|'pending'|'done'|'unavailable';message:string;revision:string|null;operationId:string|null;
 workUrl:string;downloadUrl?:string;
};
type List={batch:string;candidates:Candidate[]};
type Selected={file:File;url:string;candidate:Candidate};
const endpoint='/api/manage/photos';
const unconfirmed='尚未确认加入结果，请核对后继续。';
const changed='这条资料已更新，请重新核对。';
const disconnected='连接暂时中断，请核对后继续。';
const download=(id:string)=>endpoint+'?download='+encodeURIComponent(id);
const validId=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v);
const validHash=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const positive=(v:number)=>Number.isSafeInteger(v)&&v>0;
const matches=(a:Candidate,b:Candidate)=>a.id===b.id&&a.memberName===b.memberName&&a.workUrl===b.workUrl&&a.song===b.song&&
 a.version===b.version&&a.sourceUrl===b.sourceUrl&&a.sourceName===b.sourceName&&a.kindLabel===b.kindLabel&&
 a.fileName===b.fileName&&a.sha256===b.sha256&&a.byteLength===b.byteLength&&a.width===b.width&&a.height===b.height;
function sameTarget(list:List,original:Candidate){
 const c=list.candidates.find(c=>c.id===original.id);
 if(!c||!matches(c,original))throw new Error(changed);
 return c;
}
function verifyReceipt(value:Record<string,unknown>,c:Candidate,expected?:string){
 const id=value.operationId;
 if(value.saved!==true||value.verified!==true||value.status!=='done'||!validId(id)||(expected&&id!==expected)||
    value.candidateId!==c.id||value.sha256!==c.sha256||value.byteLength!==c.byteLength||
    !validHash(value.revision)||value.downloadUrl!==download(id))throw new Error(unconfirmed);
 return id;
}
async function request(signal:AbortSignal,options:RequestInit={},path=endpoint):Promise<Record<string,unknown>>{
 signal.throwIfAborted();
 const controller=new AbortController(),abort=()=>controller.abort(),timer=setTimeout(abort,30000);
 signal.addEventListener('abort',abort,{once:true});
 try{
  const r=await fetch(path,{...options,cache:'no-store',credentials:'same-origin',redirect:'error',signal:controller.signal});
  controller.signal.throwIfAborted();
  if(!r.headers.get('content-type')?.includes('application/json'))throw new Error(disconnected);
  const data:unknown=await r.json();
  controller.signal.throwIfAborted();
  if(!data||typeof data!=='object'||Array.isArray(data))throw new Error(disconnected);
  const value=data as Record<string,unknown>;
  if(!r.ok)throw new Error(typeof value.message==='string'&&value.message?value.message:'这张图片尚未加入，请核对后继续。');
  return value;
 }catch(e){
  if(controller.signal.aborted)throw new Error('等待较久，图片仍保留。请核对后继续。');
  throw e;
 }finally{
  clearTimeout(timer);
  signal.removeEventListener('abort',abort);
 }
}
async function readList(signal:AbortSignal):Promise<List>{
 const data=await request(signal),invalid='造型图片列表暂未打开，请重试。';
 if(data.ready!==true||typeof data.batch!=='string'||!data.batch||!Array.isArray(data.candidates))throw new Error(invalid);
 const candidates=data.candidates as Candidate[],ids=new Set<string>(),operations=new Set<string>();
 for(const c of candidates){
  if(!c||typeof c.id!=='string'||!c.id||ids.has(c.id)||!validHash(c.sha256)||
     !positive(c.byteLength)||!positive(c.width)||!positive(c.height)||
     ![c.memberName,c.song,c.version,c.fileName,c.sourceUrl,c.sourceName,c.kindLabel,c.message,c.workUrl].every(x=>typeof x==='string')||
     !['ready','pending','done','unavailable'].includes(c.state)||
     (c.operationId!==null&&(!validId(c.operationId)||operations.has(c.operationId)))||
     (c.state==='ready'&&c.operationId!==null)||(c.state==='pending'&&!c.operationId)||
     (c.state==='done'&&(!c.operationId||c.downloadUrl!==download(c.operationId)))||
     ((c.state==='ready'||c.state==='pending')&&!validHash(c.revision)))throw new Error(invalid);
  ids.add(c.id);
  if(c.operationId)operations.add(c.operationId);
 }
 return {candidates,batch:data.batch};
}
async function fileHash(file:File,signal:AbortSignal){
 const bytes=await file.arrayBuffer();
 signal.throwIfAborted();
 return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
}

export default function PhotoImport(){
 const [list,setList]=useState<List|null>(null),[selected,setSelected]=useState<Record<string,Selected>>({});
 const [operations,setOperations]=useState(new Map<string,string>());
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[current,setCurrent]=useState('');
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[lightbox,setLightbox]=useState<{src:string;label:string}|null>(null);
 const session=useRef<AbortController|null>(null),running=useRef(false),urls=useRef(new Set<string>()),fileInput=useRef<HTMLInputElement|null>(null);
 const candidates=list?.candidates??[];
 useEffect(()=>{
  const controller=new AbortController(),activeUrls=urls.current;
  session.current=controller;
  void readList(controller.signal).then(
   data=>{if(!controller.signal.aborted)setList(data)},
   e=>{if(!controller.signal.aborted)setError(e.message)}
  ).finally(()=>{if(!controller.signal.aborted)setLoading(false)});
  return ()=>{
   controller.abort();
   running.current=false;
   for(const url of activeUrls)URL.revokeObjectURL(url);
   activeUrls.clear();
  };
 },[]);
 useEffect(()=>{
  if(!busy)return;
  const guard=(e:BeforeUnloadEvent)=>e.preventDefault();
  window.addEventListener('beforeunload',guard);
  return()=>window.removeEventListener('beforeunload',guard);
 },[busy]);

 function begin(){
  const signal=session.current?.signal;
  if(!signal||signal.aborted||running.current||loading)return;
  running.current=true;
  setError('');
  setNotice('');
  return signal;
 }
 function release(url:string){
  if(urls.current.delete(url))URL.revokeObjectURL(url);
 }
 async function check(){
  const signal=begin();
  if(!signal)return;
  setLoading(true);
  try{
   const latest=await readList(signal);
   if(signal.aborted)return;
   const kept={...selected},retry=new Map(operations);
   for(const [id,local] of Object.entries(selected)){
    const c=latest.candidates.find(x=>x.id===id);
    if(list?.batch!==latest.batch||!c||!matches(c,local.candidate)){
     release(local.url);
     delete kept[id];
     retry.delete(id);
     setError(changed);
    }
   }
   for(const c of latest.candidates)if(c.state!=='ready')retry.delete(c.id);
   setOperations(retry);
   setSelected(kept);
   setList(latest);
  }catch(e){if(!signal.aborted)setError((e as Error).message)}
  finally{if(!signal.aborted){running.current=false;setLoading(false)}}
 }
 async function choose(files:FileList|null){
  if(!files||!list)return;
  const signal=begin();
  if(!signal)return;
  setLoading(true);
  const next={...selected},matched=new Set<string>();
  let missed=0;
  try{
   for(const file of Array.from(files)){
    const possible=candidates.filter(c=>c.byteLength===file.size&&(c.state==='ready'||c.state==='pending'));
    if(!possible.length||file.size>3_000_000){missed++;continue}
    const digest=await fileHash(file,signal);
    if(signal.aborted)return;
    const candidate=possible.find(c=>c.sha256===digest);
    if(!candidate){missed++;continue}
    const url=URL.createObjectURL(file);
    urls.current.add(url);
    try{
     const img=new Image();img.src=url;
     await img.decode();
     if(signal.aborted)return;
     if(img.naturalWidth!==candidate.width||img.naturalHeight!==candidate.height){release(url);missed++;continue}
    }catch(e){release(url);throw e}
    const previous=next[candidate.id];
    if(previous)release(previous.url);
    next[candidate.id]={file,url,candidate};
    matched.add(candidate.id);
   }
   setNotice('已匹配 '+matched.size+' 张图片。'+(missed?'有 '+missed+' 个文件不属于本批待加入图片，未选择。':''));
  }catch{if(!signal.aborted)setError('有图片暂时无法打开，请选择原始文件。')}
  finally{
   if(!signal.aborted){
    setSelected(next);
    if(fileInput.current)fileInput.current.value='';
    running.current=false;
    setLoading(false);
   }
  }
 }
 async function importSelected(resume=false){
  if(!list)return;
  const signal=begin();
  if(!signal)return;
  setBusy(true);
  const queue=candidates.filter(c=>(c.state==='ready'||c.state==='pending')&&(selected[c.id]||(resume&&c.state==='pending')));
  const retry=new Map(operations),confirmed=new Map<string,string>();
  let joined=0,recover:Candidate|undefined;
  const read=async()=>{
   const latest=await readList(signal);
   signal.throwIfAborted();
   if(latest.batch!==list.batch)throw new Error(changed);
   for(const original of queue){
    const c=sameTarget(latest,original),local=selected[c.id],prior=confirmed.get(c.id);
    if((local&&!matches(c,local.candidate))||(original.operationId&&c.operationId!==original.operationId))throw new Error(changed);
    if(prior&&(c.state!=='done'||c.operationId!==prior))throw new Error(unconfirmed);
   }
   return latest;
  };
  try{
   let latest=await read();
   signal.throwIfAborted();
   setList(latest);
   for(const original of queue){
    const c=sameTarget(latest,original);
    if(c.state==='done'){retry.delete(c.id);continue}
    if(c.state==='unavailable')throw new Error(c.message||changed);
    setCurrent(c.id);
    let operationId=c.operationId??retry.get(c.id)??crypto.randomUUID();
    retry.set(c.id,operationId);
    let saved=false;
    if(c.state==='ready'){
     recover=c;
     const prepared=await request(signal,{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({candidateId:c.id,revision:c.revision,operationId})
     });
     signal.throwIfAborted();
     if(prepared.saved===true){
      operationId=verifyReceipt(prepared,c);
      saved=true;
     }else{
      if(prepared.saved!==false||prepared.status!=='prepared'||!validId(prepared.operationId)||
         (prepared.candidateId!==undefined&&prepared.candidateId!==c.id)||
         (prepared.sha256!==undefined&&prepared.sha256!==c.sha256)||
         (prepared.byteLength!==undefined&&prepared.byteLength!==c.byteLength)||
         (prepared.verified!==undefined&&prepared.verified!==false))throw new Error(unconfirmed);
      if(prepared.operationId!==operationId){
       // A concurrent prepare may reuse an older job. The unsaved receipt has no candidate ID.
       recover=undefined;
       latest=await read();
       signal.throwIfAborted();
       const bound=sameTarget(latest,c);
       if(bound.operationId!==prepared.operationId||(bound.state!=='pending'&&bound.state!=='done'))throw new Error(unconfirmed);
       operationId=prepared.operationId;
       setList(latest);
       if(bound.state==='done'){retry.delete(c.id);continue}
      }
     }
     retry.set(c.id,operationId);
    }
    if(!saved){
     recover=c;
     const result=await request(signal,{
      method:'PUT',headers:{'Content-Type':'application/octet-stream'},
      body:selected[c.id]?.file??new Uint8Array(0)
     },endpoint+'?operation='+encodeURIComponent(operationId));
     signal.throwIfAborted();
     verifyReceipt(result,c,operationId);
    }
    // The commit can change a rating revision. Bind readback to the immutable image and operation.
    recover=undefined;
    latest=await read();
    signal.throwIfAborted();
    const after=sameTarget(latest,c);
    if(after.operationId!==operationId)throw new Error(unconfirmed);
    setList(latest);
    if(after.state!=='done')throw new Error(unconfirmed);
    confirmed.set(c.id,operationId);
    retry.delete(c.id);
    joined++;
   }
   setNotice(joined?'已加入 '+joined+' 张造型图。':'已核对当前图片状态。');
  }catch(e){
   if(signal.aborted)return;
   setError((e as Error).message||unconfirmed);
   // If a mutation lost its acknowledgement, expose resumable progress without claiming a save.
   if(recover){
    try{
     const latest=await read();
     const c=sameTarget(latest,recover);
     if(!signal.aborted&&c.state!=='done')setList(latest);
    }catch{/* A manual check or retry can reconcile a lost response. */}
   }
  }finally{
   if(!signal.aborted){
    setOperations(retry);
    running.current=false;
    setBusy(false);
    setCurrent('');
   }
  }
 }
 const chosen=candidates.filter(c=>selected[c.id]&&(c.state==='ready'||c.state==='pending'));
 const done=candidates.filter(c=>c.state==='done').length;
 const pending=candidates.some(c=>c.state==='pending'||(c.state==='ready'&&operations.has(c.id)));
 return <><ImportHeader/><main className="manage-shell photo-import-shell"><a className="text-button" href="/manage"><ArrowLeft size={15}/>管理资料</a><div className="manage-heading"><h1>补充造型图</h1><p>为每位成员补上这支 MV 里的样子。</p></div>
 <section className="panel photo-pick"><div><h2>{list?'本批 '+candidates.length+' 张造型图':'本批造型图'}</h2><p>选择本地图片，可一次选择多张。匹配后先预览，再加入。</p><small>{done?`已加入 ${done} 张 · `:''}已选择 {chosen.length} 张</small></div><input ref={fileInput} type="file" multiple accept="image/jpeg,image/png,image/webp" aria-label="选择本地图片" disabled={busy||loading||!candidates.some(c=>c.state==='ready'||c.state==='pending')} onChange={e=>void choose(e.target.files)}/></section>
 {error&&<div className="photo-import-notice error" role="alert"><strong>还未全部完成</strong><p>{error}</p></div>}{notice&&<p className="photo-import-notice" role="status">{notice}</p>}
 <section className="panel photo-review"><div className="photo-review-heading"><div><h2>核对造型图片</h2><p>成员、作品和来源已填好。点击已选图片可以放大。</p></div><small>{chosen.length} 张待加入</small></div>{loading&&!candidates.length?<p role="status">正在打开造型图片…</p>:<div className="photo-import-list">{candidates.map(c=><article key={c.id} className="photo-import-row"><button className="photo-import-preview" disabled={!selected[c.id]} onClick={()=>selected[c.id]&&setLightbox({src:selected[c.id].url,label:c.memberName+' · '+c.song+' · '+c.kindLabel})} aria-label={'放大 '+c.memberName+' '+c.song}>{selected[c.id]?<img src={selected[c.id].url} alt={c.memberName+' · '+c.song}/>:<span><ImagePlus size={22}/>{c.state==='done'?'图片已加入':'选择原图预览'}</span>}</button><div className="photo-import-member"><strong>{c.memberName}</strong><span>{c.song}</span><small>{c.version}</small></div><div className="photo-import-source"><span>{c.kindLabel}</span><a href={c.sourceUrl} target="_blank" rel="noopener noreferrer">{c.sourceName}<ArrowUpRight size={12}/></a></div><div className="photo-import-state"><span data-state={c.state}>{current===c.id?<><LoaderCircle size={14} className="spin"/>正在加入…</>:c.state==='done'?<><Check size={14}/>已加入</>:c.state==='pending'?'未完成':c.state==='unavailable'?'需重新核对':'待加入'}</span>{c.message&&<small>{c.message}</small>}{c.state==='done'&&<div><a href={c.workUrl}>查看作品</a>{c.downloadUrl&&<a href={c.downloadUrl}>下载原图</a>}</div>}</div></article>)}</div>}
 <div className="photo-import-actions"><small>{busy?'正在逐张加入，请保留此页面。':done===candidates.length&&done?'本批造型图已全部加入。':'只加入本批已匹配图片。'}</small><button className="button" disabled={busy||loading} onClick={()=>void check()}>核对当前状态</button><button className="button primary" disabled={busy||loading||!chosen.length&&!pending} onClick={()=>void importSelected(pending)}>{busy?<LoaderCircle className="spin" size={16}/>:<Check size={16}/>} {busy?'正在加入…':pending?'核对并继续':'加入已选图片'}</button></div></section><p className="subtle">如果重新打开页面后图片预览消失，请重新选择相同原文件。</p></main><footer><span className="footer-brand">stage.</span><p>私人女团手帐</p></footer>{lightbox&&<PhotoLightbox {...lightbox} onClose={()=>setLightbox(null)}/>}</>;
}
