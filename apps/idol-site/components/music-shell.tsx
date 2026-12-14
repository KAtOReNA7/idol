'use client';
import {useEffect,useRef,useState,type KeyboardEvent} from 'react';
import {LayoutGrid,Users,Clapperboard,UserRound,Search,ChartNoAxesColumn,NotebookPen,Menu,X,LockKeyhole} from 'lucide-react';
import type {Nav} from '@/lib/idol/journey';
import {SiteSignInLink} from './site-sign-in-link';

const items=[['home','发现',LayoutGrid],['groups','团体',Users],['works','作品',Clapperboard],['members','成员',UserRound],['records','搜索记录',NotebookPen],['insights','偏好统计',ChartNoAxesColumn]] as const;
type Props={active:Nav;onNavigate:(nav:Nav)=>void;onSearch:(query:string)=>void;canEdit:boolean;ready?:boolean;matchesLocation?:(href:string)=>boolean};
type OpeningAction={href:string;owner:boolean;action:string;query:string};
type OpeningScript=HTMLScriptElement&{takeNavigation?:()=>OpeningAction|null};

// The shell can be visible before its handlers and the current history entry
// are ready. Hold only the last command in this document, never in storage.
const openingNavigation=`(() => {
  const script=document.currentScript, root=script?.parentElement;
  if(!root)return;
  const owner=script.dataset.musicEntry==='owner';
  let pending=null;
  const clear=()=>{pending=null;};
  const events=['click','auxclick','contextmenu','submit','input'];
  const leave=['pagehide','popstate','hashchange'];
  const take=()=>{
    const result=!document.hidden&&script.isConnected?pending:null;
    clear();
    for(const name of events)window.removeEventListener(name,handle,true);
    for(const name of leave)window.removeEventListener(name,clear,true);
    document.removeEventListener('visibilitychange',clear);
    delete script.takeNavigation;
    return result;
  };
  function handle(event){
    if(!script.isConnected){take();return;}
    const node=event.target;
    if(!node?.closest||!root.contains(node)||event.defaultPrevented)return;
    const login=node.closest('.music-access a[data-site-sign-in]');
    if(login){
      clear();
      const path=location.pathname+location.search+location.hash;
      if(path.startsWith('/')&&!path.startsWith('//'))login.setAttribute('href','/signin-with-chatgpt?return_to='+encodeURIComponent(path));
      return;
    }
    const form=node.closest('form.music-search');
    if(form&&(event.type==='submit'||event.type==='input')){
      if(event.type==='submit'){event.preventDefault();event.stopImmediatePropagation();}
      pending={href:location.href,owner,action:event.type,query:form.querySelector('input').value};
      return;
    }
    const button=node.closest('button[data-music-nav]');
    if(event.type!=='click'||event.button!==0||!button||button.disabled)return;
    event.preventDefault();
    event.stopImmediatePropagation();
    pending={href:location.href,owner,action:button.dataset.musicNav,query:''};
  }
  script.takeNavigation=take;
  for(const name of events)window.addEventListener(name,handle,true);
  for(const name of leave)window.addEventListener(name,clear,true);
  document.addEventListener('visibilitychange',clear);
})();`;

export function MusicNavigation({active,onNavigate,onSearch,canEdit,ready=true,matchesLocation}:Props){
 const [open,setOpen]=useState(false);
 const [query,setQuery]=useState('');
 const trigger=useRef<HTMLButtonElement>(null);
 const dialog=useRef<HTMLDialogElement>(null);
 const opening=useRef<OpeningScript>(null);
 function close(){if(dialog.current?.open){setOpen(false);dialog.current.close();}}
 function go(nav:Nav){if(opening.current?.takeNavigation)return;close();onNavigate(nav);}
 function show(){if(opening.current?.takeNavigation)return;dialog.current?.showModal();setOpen(true);}
 useEffect(()=>{
  if(!ready)return;
  const pending=opening.current?.takeNavigation?.();
  if(!pending||pending.owner!==canEdit||pending.href!==window.location.href&&!matchesLocation?.(pending.href))return;
  if(pending.action==='input'||pending.action==='submit'){
   setQuery(pending.query);
   if(pending.action==='submit')onSearch(pending.query);
  }else if(pending.action==='menu'){
   if(trigger.current?.getClientRects().length)show();
  }else{
   const item=items.find(([key])=>key===pending.action);
   if(item)onNavigate(item[0]);
  }
 },[ready,canEdit,matchesLocation,onNavigate,onSearch]);
 useEffect(()=>{
  const script=opening.current;
  const desktop=window.matchMedia('(min-width:761px)');
  function resize(){if(desktop.matches)dialog.current?.close();}
  desktop.addEventListener('change',resize);
  return ()=>{
   desktop.removeEventListener('change',resize);
   // Strict Mode can replay effects while keeping the very same document.
   if(script?.takeNavigation)queueMicrotask(()=>{if(!script.isConnected)script.takeNavigation?.();});
  };
 },[]);
 function keepFocus(event:KeyboardEvent<HTMLDialogElement>){
  if(event.key!=='Tab')return;
  const controls=Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),a[href]')).filter(el=>el.getClientRects().length>0);
  const end=event.shiftKey?controls[0]:controls.at(-1);
  if(end&&document.activeElement===end){
   event.preventDefault();
   (event.shiftKey?controls.at(-1):controls[0])?.focus();
  }
 }
 function contents(mobile:boolean){return <>
  {mobile?<div className="music-drawer-heading"><span className="music-brand">stage.</span><button type="button" className="music-menu-close" aria-label="关闭导航" onClick={close} autoFocus><X size={18}/>关闭导航</button></div>:<button className="music-brand" data-music-nav="home" onClick={()=>go('home')}>stage.</button>}
  <form className="music-search" role="search" onSubmit={event=>{if(opening.current?.takeNavigation)return;event.preventDefault();close();onSearch(query);}}>
   <Search size={16}/><input aria-label="搜索作品或团体" value={query} maxLength={1000} onChange={e=>setQuery(e.target.value)} placeholder="搜索作品或团体"/><button type="submit" aria-label="开始搜索">↵</button>
  </form>
  <nav aria-label="主导航">{items.map(([key,label,Icon],i)=><div key={key}>{i===4&&<p className="music-nav-heading">我的手帐</p>}<button data-music-nav={key} aria-current={active===key?'page':undefined} onClick={()=>go(key)}><Icon size={20}/><span>{label}</span></button></div>)}</nav>
  <p className="music-access"><LockKeyhole size={13}/>{canEdit?'仅本人可编辑':<>只读浏览<SiteSignInLink className="text-button">登录编辑</SiteSignInLink></>}</p>
 </>;}
 return <>
  <script ref={opening} data-music-entry={canEdit?'owner':'public'} dangerouslySetInnerHTML={{__html:openingNavigation}}/>
  <header className="music-mobile-header"><button className="music-brand" data-music-nav="home" onClick={()=>go('home')}>stage.</button><button ref={trigger} data-music-nav="menu" className="music-menu" aria-label="打开导航" aria-expanded={open} aria-controls="music-navigation-dialog" onClick={show}><Menu/></button></header>
  <aside className="music-sidebar" id="music-sidebar">{contents(false)}</aside>
  <dialog ref={dialog} id="music-navigation-dialog" aria-label="网站导航" className="music-navigation-dialog" onKeyDown={keepFocus} onCancel={event=>{event.preventDefault();close();}} onClose={()=>{if(dialog.current?.open)return;setOpen(false);if(trigger.current?.getClientRects().length)trigger.current.focus({preventScroll:true});}}>
   {open&&<div className="music-sidebar is-open">{contents(true)}</div>}
  </dialog>
  <nav className="music-bottom-nav" aria-label="快捷导航">{items.slice(0,4).map(([key,label,Icon])=><button key={key} data-music-nav={key} aria-current={active===key?'page':undefined} onClick={()=>go(key)}><Icon size={21}/><span>{label}</span></button>)}</nav>
 </>;
}
