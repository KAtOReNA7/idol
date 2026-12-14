'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import type {CatalogView as Catalog} from '@/lib/idol/types';
import {ArrowLeft,Check,ChevronDown,Download,LockKeyhole,LoaderCircle} from 'lucide-react';
import './manage.css';

type Facts={cnName:string;country:string[];birthDate:string;role:string[];status:string};
type Detail={ready:true;recordId:string;revision:string;name:string;values:Facts;options:{country:string[];role:string[];status:string[]}};
type Draft={detail:Detail;draft:Facts};
type Operation={recordId:string;revision:string;operationId:string;values:Partial<Facts>};
type Backup={ready:false}|{ready:true;capturedAt:string;parts:{part:number;bytes:number;url:string}[]};
const factLabels:Record<string,string>={cnName:'中文名',country:'国籍',birthDate:'生日',role:'定位',status:'活动状态'};
const links=[['home','我的放映室'],['works','作品库'],['members','成员档案'],['groups','团体索引'],['insights','偏好手帐']];
const homeHref='/';
const interrupted='连接暂时中断，请稍后重试。';
const unconfirmed='保存响应暂未读到，输入已保留。请核对上次保存。';
const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const strings=(value:unknown):value is string[]=>Array.isArray(value)&&value.every(v=>typeof v==='string');
const revision=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
function facts(value:unknown):value is Facts{
 return record(value)&&Object.keys(value).length===5&&typeof value.cnName==='string'&&strings(value.country)
  &&typeof value.birthDate==='string'&&strings(value.role)&&typeof value.status==='string';
}
function memberDetails(value:unknown,id:string):value is Detail{
 return record(value)&&value.ready===true&&value.recordId===id&&revision(value.revision)
  &&typeof value.name==='string'&&facts(value.values)&&record(value.options)
  &&strings(value.options.country)&&strings(value.options.role)&&strings(value.options.status);
}
function confirmed(value:unknown,request:Operation,draft:Facts):value is {revision:string;values:Facts}{
 if(!record(value)||value.saved!==true||value.verified!==true||value.recordId!==request.recordId
   ||value.operationId!==request.operationId||!revision(value.revision)||value.revision===request.revision||!facts(value.values))return false;
 const received=value.values;
 return (Object.keys(draft) as (keyof Facts)[]).every(key=>JSON.stringify(received[key])===JSON.stringify(draft[key]));
}
async function reply(r:Response):Promise<unknown>{
 if(!r.headers.get('content-type')?.includes('application/json'))throw new Error(interrupted);
 const d:unknown=await r.json();
 if(!r.ok)throw new Error(record(d)&&typeof d.message==='string'?d.message:'操作暂未完成，修改已保留。');
 return d;
}
function Multiple({label,value,options,existing,onChange,disabled}:{label:string;value:string[];options:string[];existing:string[];onChange:(v:string[])=>void;disabled:boolean}){const all=[...new Set([...options,...existing,...value])];return <fieldset className="fact-multi"><legend>{label}</legend><details><summary aria-label={label}>{value.join('、')||'请选择，可多选'}<ChevronDown size={15}/></summary><div className="fact-options">{all.map(o=><label key={o}><input type="checkbox" checked={value.includes(o)} disabled={disabled} onChange={e=>onChange(e.target.checked?[...value,o]:value.filter(x=>x!==o))}/>{o}</label>)}</div></details><small>可选择多个{label}。</small></fieldset>}
// Only offer the complete, ordered set of parts returned by backupOptions.
// A previous visit's URLs must never survive a failed or superseded read.
function backupDirectory(value:unknown):value is Backup{
 if(!record(value))return false;
 if(value.ready===false)return true;
 if(value.ready!==true||typeof value.capturedAt!=='string'||!Number.isFinite(Date.parse(value.capturedAt))
   ||!Array.isArray(value.parts)||!value.parts.length)return false;
 let snapshot:string|undefined;
 return value.parts.every((part,index)=>{
  if(!record(part)||part.part!==index+1||typeof part.bytes!=='number'||!Number.isSafeInteger(part.bytes)
    ||part.bytes<=0||typeof part.url!=='string')return false;
  const match=/^(\/api\/manage\/backup\?snapshot=[a-f0-9-]{36}&manifest=[a-f0-9]{64})&part=([1-9]\d*)$/.exec(part.url);
  if(!match||match[2]!==String(part.part))return false;
  snapshot??=match[1];
  return match[1]===snapshot;
 });
}
function BackupActions(){
 const [directory,setDirectory]=useState<Backup|'loading'|'error'>('loading');
 useEffect(()=>{
  if(directory!=='loading')return;
  const controller=new AbortController();
  let active=true;
  const timer=setTimeout(()=>{controller.abort();if(active)setDirectory('error');},20000);
  void fetch('/api/manage/backup',{cache:'no-store',signal:controller.signal}).then(reply).then(value=>{
   if(active&&!controller.signal.aborted)setDirectory(backupDirectory(value)?value:'error');
  }).catch(()=>{if(active)setDirectory('error');}).finally(()=>clearTimeout(timer));
  return()=>{active=false;clearTimeout(timer);controller.abort();};
 },[directory]);
 if(typeof directory==='object'&&directory.ready)return <>
  <p className="manage-notice">资料截至 {new Date(directory.capturedAt).toLocaleString('zh-CN')}。之后的修改不会自动加入这份备份。</p>
  <div className="backup-parts">{directory.parts.map(p=><a key={p.part} className="button primary" href={p.url}><Download size={16}/>下载第 {p.part} 份 <small>{(p.bytes/1000000).toFixed(1)} MB</small></a>)}</div>
  <p className="subtle">共 {directory.parts.length} 份 ZIP，请全部下载并解压到同一文件夹。照片也包含在内。</p>
 </>;
 const loading=directory==='loading',failed=directory==='error';
 return <>
  <p className="manage-notice" role={failed?'alert':'status'}>{loading?'正在读取备份目录…':failed?'备份目录未能打开，请重试。':'正在准备照片，请稍后再来'}</p>
  <button type="button" className={loading?'button':'button primary'} disabled={loading} onClick={()=>setDirectory('loading')}>
   {loading?<><Download size={16}/>下载资料备份</>:failed?'重新加载备份':'刷新备份状态'}
  </button>
  <p className="subtle">照片较多时，会分成几份下载，请全部保存。</p>
 </>;
}
export default function Manage(){
 const [tab,setTab]=useState<'members'|'backup'>('members'),[data,setData]=useState<Catalog|null>(null),[search,setSearch]=useState(''),[group,setGroup]=useState('all'),[selected,setSelected]=useState(''),[choose,setChoose]=useState(true),[detail,setDetail]=useState<Detail|{ready:false;name?:never}|null>(null),[draft,setDraft]=useState<Facts|null>(null),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[uncertain,setUncertain]=useState(false),[catalogError,setCatalogError]=useState(''),[catalogLoading,setCatalogLoading]=useState(false),[reviewKeys,setReviewKeys]=useState<string[]>([]),[paused,setPaused]=useState(false),[dateError,setDateError]=useState('');
 const pending=useRef<Operation|null>(null),saving=useRef(false);
 const loadAbort=useRef<AbortController|null>(null),catalogAbort=useRef<AbortController|null>(null),birthdayInput=useRef<HTMLInputElement|null>(null);
 const dirty=!!detail?.ready&&JSON.stringify(draft)!==JSON.stringify(detail.values),guarded=dirty||busy||uncertain;
 async function loadCatalog(){
  catalogAbort.current?.abort();
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
  catalogAbort.current=controller;
  setCatalogLoading(true);
  setCatalogError('');
  try{
   const data=await reply(await fetch('/api/catalog?shape=display-v1',{cache:'no-store',signal:controller.signal}));
   if(catalogAbort.current!==controller)return;
   if(controller.signal.aborted||!record(data)||!Array.isArray(data.members)||!Array.isArray(data.groups))throw new Error(interrupted);
   setData(data as Catalog);
  }catch{if(catalogAbort.current===controller)setCatalogError('成员列表暂时没能打开，请重试。');}
  finally{
   clearTimeout(timer);
   if(catalogAbort.current===controller){catalogAbort.current=null;setCatalogLoading(false);}
  }
 }
 useEffect(()=>{
  let active=true;
  void Promise.resolve().then(()=>{
   if(!active)return;
   void loadCatalog();
   const p=new URLSearchParams(window.location.search),id=p.get('member');
   if(id){setSelected(id);setChoose(false);}
   if(p.get('tab')==='backup')setTab('backup');
  });
  return()=>{
   active=false;
   catalogAbort.current?.abort();
   catalogAbort.current=null;
   loadAbort.current?.abort();
   loadAbort.current=null;
  };
 },[]);
 useEffect(()=>{if(!guarded)return;const leave=(e:BeforeUnloadEvent)=>e.preventDefault();window.addEventListener('beforeunload',leave);return()=>window.removeEventListener('beforeunload',leave)},[guarded]);
 function cancelLoad(){loadAbort.current?.abort();loadAbort.current=null;setLoading(false);}
 function permit(){
  if(saving.current||busy||uncertain){setError('请先等待或核对这次保存，再离开当前成员。');return false;}
  if(!dirty||!detail?.ready){cancelLoad();return true;}
  if(!window.confirm('有未保存的修改。放弃修改并离开吗？'))return false;
  cancelLoad();setDraft(detail.values);setReviewKeys([]);setError('');setMessage('');return true;
 }
 function leave(e:React.MouseEvent<HTMLAnchorElement>){if(!permit())e.preventDefault();}
 const members=useMemo(()=>data?.members.filter(m=>(group==='all'||m.groupIds.includes(group))&&[m.name,m.stageName,m.cnName].join(' ').toLowerCase().includes(search.toLowerCase()))??[],[data,group,search]);
 const groupText=(ids:string[])=>ids.map(id=>data?.groups.find(g=>g.id===id)?.name).filter(Boolean).join(' / ');
 const member=data?.members.find(m=>m.id===selected);
 async function load(id:string,keep?:Draft){
  if(saving.current||pending.current)return;
  loadAbort.current?.abort();
  const controller=new AbortController();
  loadAbort.current=controller;
  const timer=setTimeout(()=>controller.abort(),15000);
  const previous=keep?.detail.values;
  const changes=keep&&keep.detail.recordId===id
   ?Object.fromEntries(Object.entries(keep.draft).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(previous?.[k as keyof Facts]))):{};
  setLoading(true);setError('');setMessage('');
  try{
   const d=await reply(await fetch('/api/manage/members?id='+encodeURIComponent(id),{cache:'no-store',signal:controller.signal}));
   if(loadAbort.current!==controller)return;
   if(controller.signal.aborted)throw new Error(interrupted);
   if(record(d)&&d.ready===false&&(d.recordId===undefined||d.recordId===id)){
    setPaused(true);
    if(keep)setError('资料正在整理，输入已保留。稍后刷新即可继续。');
    else{setDetail({ready:false});setDraft(null);setReviewKeys([]);}
    return;
   }
   if(!memberDetails(d,id))throw new Error(interrupted);
   setPaused(false);
   setDetail(d);
   setDraft({...d.values,...changes});
   setReviewKeys(Object.keys(changes).filter(k=>JSON.stringify(d.values[k as keyof Facts])!==JSON.stringify(previous?.[k as keyof Facts])&&JSON.stringify(d.values[k as keyof Facts])!==JSON.stringify(changes[k])));
   if(keep)setMessage('资料已刷新，你的输入仍保留。');
  }catch(e){
   if(loadAbort.current===controller)setError(controller.signal.aborted?'加载时间较长，请重试。未保存的输入仍保留。':(e as Error).message);
  }finally{
   clearTimeout(timer);
   if(loadAbort.current===controller){loadAbort.current=null;setLoading(false);}
  }
 }
 useEffect(()=>{
  if(!selected||tab!=='members')return;
  let active=true;
  void Promise.resolve().then(()=>{if(active)void load(selected);});
  return()=>{active=false;};
 },[selected,tab]);
 function reload(){return load(selected,dirty&&draft&&detail?.ready?{detail,draft}:undefined);}
 function select(id:string){
  if(id===selected){setChoose(false);if(!busy&&!uncertain&&(!detail||paused||error))void reload();return;}
  if(!permit())return;
  setDetail(null);setDraft(null);setReviewKeys([]);setSelected(id);setChoose(false);setError('');setDateError('');setMessage('');
 }
 useEffect(()=>{if(dateError&&!busy&&!uncertain)birthdayInput.current?.focus();},[dateError,busy,uncertain]);
 async function save(){
  if(!detail?.ready||selected!==detail.recordId||!draft||busy||loading||paused||saving.current||(!dirty&&!pending.current))return;
  if(!pending.current&&birthdayInput.current&&!birthdayInput.current.checkValidity()){
   setDateError('请填写有效的完整日期，或清空后留待补充。');birthdayInput.current.reportValidity();return;
  }
  if(!pending.current&&reviewKeys.length&&!window.confirm('这些资料刚刚有其他修改：'+reviewKeys.map(k=>factLabels[k]).join('、')+'。确认保留并保存你当前输入的内容吗？'))return;
  const request=pending.current??{
   recordId:selected,revision:detail.revision,operationId:crypto.randomUUID(),
   values:Object.fromEntries(Object.entries(draft).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(detail.values[k as keyof Facts]))),
  };
  pending.current=request;
  saving.current=true;
  setBusy(true);setError('');setDateError('');setMessage('');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
  try{
   const r=await fetch('/api/manage/members',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),signal:controller.signal});
   if(!r.headers.get('content-type')?.includes('application/json'))throw new Error('连接暂时中断，输入已保留。请核对上次保存。');
   const d:unknown=await r.json().catch(()=>{throw new Error(unconfirmed);});
   if(controller.signal.aborted||!record(d))throw new Error(unconfirmed);
   if(!r.ok){
    const code=d.error,message=typeof d.message==='string'?d.message:'';
    if(code==='INVALID_FACT_DATE')setDateError(message||'请填写有效的完整日期。');
    if(typeof code==='string'&&(['EDIT_CONFLICT','INVALID_FACTS','INVALID_FACT_DATE','FIELD_NOT_ALLOWED','SCHEMA_CHANGED'].includes(code)||code==='STORAGE_CHANGING'&&!uncertain)){
     pending.current=null;setUncertain(false);
    }
    throw new Error(message||'暂时没能保存，修改还在这里。');
   }
   if(!confirmed(d,request,draft))throw new Error(unconfirmed);
   setDetail({...detail,revision:d.revision,values:d.values});
   setDraft(d.values);pending.current=null;setUncertain(false);setReviewKeys([]);setMessage('已保存');
  }catch(e){
   if(pending.current)setUncertain(true);
   setError(controller.signal.aborted?'保存响应等待较久，输入已保留。请核对上次保存。':(e as Error).message);
  }finally{clearTimeout(timer);saving.current=false;setBusy(false);}
 }
 return <><header className="header manage-header"><a href={homeHref} className="brand" onClick={leave}>stage.</a><nav>{links.map(([id,label])=><a key={id} href={id==='home'?homeHref:'/?view='+id} onClick={leave}>{label}</a>)}</nav><span className="private-pill"><LockKeyhole size={13}/>管理页仅本人可见</span></header><main className="manage-shell"><a className="text-button" href={homeHref} onClick={leave}><ArrowLeft size={15}/>返回手帐</a><div className="manage-heading"><h1>管理资料</h1><p>补充成员资料，也为收藏留一份备份。</p></div><p><a className="text-button" href="/manage/photos" onClick={leave}>补充 MV 造型图 →</a> · <a className="text-button" href="/manage/careers" onClick={leave}>更新成员职业资料 →</a></p><div className="manage-tabs">{(['members','backup'] as const).map(t=><button key={t} className={'manage-tab '+(tab===t?'active':'')} onClick={()=>{if(t!==tab&&permit())setTab(t)}}>{t==='members'?'成员资料':'资料备份'}</button>)}</div>
 {tab==='members'?<div className="manage-members"><aside className={'panel manage-picker '+(!choose&&selected?'mobile-collapsed':'')}><div className="mobile-member-summary"><small>正在编辑</small><strong>{member?.stageName||member?.name||detail?.name}</strong><span>{member&&groupText(member.groupIds)}</span><button className="text-button" onClick={()=>{if(permit())setChoose(true)}}>更换成员</button></div><div className="picker-contents"><h2>选择成员</h2>{catalogLoading&&<p>正在打开成员列表…</p>}{catalogError&&<p role="alert">{catalogError}<button className="text-button" disabled={catalogLoading} onClick={()=>void loadCatalog()}>重新加载列表</button></p>}<label>搜索成员<input placeholder="搜索艺名或中文名" value={search} onChange={e=>setSearch(e.target.value)}/></label><label>按团体查找<select value={group} onChange={e=>setGroup(e.target.value)}><option value="all">全部团体</option>{data?.groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label><div className="manage-member-list">{members.map(m=><button key={m.id} className={selected===m.id?'active':''} onClick={()=>select(m.id)}><span>{m.stageName||m.name}<small>{groupText(m.groupIds)}</small></span>{selected===m.id&&<Check size={15}/>}</button>)}{data&&!members.length&&<p>没有找到成员，试试其他名字。</p>}</div></div></aside>
 <section className="panel manage-editor"><div className="manage-editor-title"><h2>{detail?.name||member?.stageName||member?.name||'成员资料'}</h2><p>{member?groupText(member.groupIds)+' · 成员资料':'先从列表中选择一位成员。'}</p></div>{loading?<p className="manage-notice"><LoaderCircle className="spin" size={18}/>正在打开成员资料…</p>:detail&&!detail.ready?<p className="manage-notice">资料正在整理，暂时不能编辑。你可以继续浏览成员档案。</p>:detail?.ready&&draft?<><div className="manage-facts"><label>中文名<input value={draft.cnName} disabled={busy||uncertain||paused} maxLength={200} placeholder="暂未填写" onChange={e=>setDraft({...draft,cnName:e.target.value})}/></label><Multiple label="国籍" value={draft.country} options={detail.options.country} existing={detail.values.country} disabled={busy||uncertain||paused} onChange={country=>setDraft({...draft,country})}/><label>生日<input ref={birthdayInput} type="date" min="1900-01-01" max={new Date().toISOString().slice(0,10)} value={draft.birthDate} disabled={busy||uncertain||paused} onChange={e=>setDraft({...draft,birthDate:e.target.value})}/>{dateError&&<small className="error" role="alert">{dateError}</small>}<small>不确定完整日期时，可以先留空。</small></label><Multiple label="定位" value={draft.role} options={detail.options.role} existing={detail.values.role} disabled={busy||uncertain||paused} onChange={role=>setDraft({...draft,role})}/><label>活动状态<select value={draft.status} disabled={busy||uncertain||paused} onChange={e=>setDraft({...draft,status:e.target.value})}><option value="">暂未填写</option>{[...new Set([...detail.options.status,...(detail.values.status?[detail.values.status]:[]),...(draft.status?[draft.status]:[])])].map(s=><option key={s}>{s}</option>)}</select></label></div>{reviewKeys.length>0&&<div className="manage-notice" role="status"><div><strong>请确认刚刚更新的资料</strong>{reviewKeys.map(k=><p key={k}>{factLabels[k]}当前保存为：{Array.isArray(detail.values[k as keyof Facts])?(detail.values[k as keyof Facts] as string[]).join('、'):detail.values[k as keyof Facts]||'未填写'}。你的输入保留在上方。</p>)}</div></div>}<p className="subtle">这些修改会更新成员档案。</p><div className="manage-save"><button className="button primary" disabled={busy||paused||(!dirty&&!uncertain)} onClick={save}>{busy?<LoaderCircle size={15} className="spin"/>:<Check size={15}/>}{busy?'正在保存…':uncertain?'核对上次保存':'保存成员资料'}</button><button className="button" disabled={busy||uncertain||!dirty} onClick={()=>{if(window.confirm('放弃这次尚未保存的修改吗？')){cancelLoad();setDraft(detail.values);setReviewKeys([]);setDateError('');setError('');setMessage('');}}}>取消修改</button>{dirty&&<small className="unsaved">有未保存修改</small>}</div></>:null}{selected&&!loading&&!busy&&!uncertain&&(!detail||paused)&&<p className="manage-notice">{paused?'资料暂时不能编辑，未保存的输入仍保留。':'成员资料暂未打开。'}<button className="text-button" onClick={()=>void reload()}>重新打开资料</button></p>}{error&&<p className="save-message error" role="alert">{error}{selected&&!uncertain&&!busy&&<button className="text-button" onClick={()=>void reload()}>刷新资料并保留输入</button>}</p>}{message&&(!dirty||message!=='已保存')&&<p className="save-message" role="status">{message}</p>}</section></div>:<div className="manage-backup"><section className="panel"><h2>给收藏留一份备份</h2><p>把资料、评分和照片一起保存到自己的设备。</p><ol><li><strong>团体、作品与成员</strong><small>完整资料与作品关联</small></li><li><strong>评分与手帐内容</strong><small>保留每次观看留下的记录</small></li><li><strong>成员照片与认人图</strong><small>保存已收录的照片</small></li></ol><BackupActions/></section><aside><h2>为自己留存</h2><p>备份包含你的私人记录。下载后请妥善保管。</p></aside></div>}
 </main><footer><span className="footer-brand">stage.</span><p>私人女团手帐</p></footer></>;
}
