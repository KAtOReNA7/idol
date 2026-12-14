import {tryArtistHistoryChange} from '../lib/idol/timeline/history-state';
import {openTimelineWorkDocument,returnedFromTimelineWorkDocument} from './native-timeline-link-focus';

// A single work can be linked from a hero, a thumbnail and several text
// buttons on the same page. Never substitute the first match for the caller.
type Source={path:string;href:string;index:number;count:number;entry:string};
const selector='a[href^="/?"],button[data-artist-work-href]';
const current=()=>location.pathname+location.search;
const hrefOf=(el:HTMLElement)=>el.getAttribute('href')??el.dataset.artistWorkHref;

function returnsHere(href:string,path:string){
 if(!href.startsWith('/?')||!path.startsWith('/artists/'))return false;
 const q=new URL(href,location.origin).searchParams;
 if(q.get('view')!=='works'||!/^rec[a-zA-Z0-9]+$/.test(q.get('work')??'')||
    q.getAll('work').length!==1||q.getAll('returnTo').length!==1)return false;
 const back=q.get('returnTo')!;
 // Fragment-based directory and track-list returns have their own owners.
 if(back.includes('#')||back.split('?')[0]!==location.pathname)return false;
 if(back===path)return true;
 const normalized=(s:string)=>{
  const params=new URL(s,location.origin).searchParams;
  params.sort();
  return params.toString();
 };
 return normalized(back)===normalized(path);
}

function matches(href:string){
 return [...document.querySelectorAll<HTMLElement>(selector)].filter(el=>
  hrefOf(el)===href&&!el.matches(':disabled,[download],[target]')&&
  !el.closest('[inert],[hidden],[aria-hidden="true"],[aria-disabled="true"],[role="dialog"],dialog,[data-artist-timeline],[data-timeline-host]')&&
  el.getClientRects?.().length&&getComputedStyle(el).visibility==='visible');
}

// Run after React has had a chance to cancel the click. Do not intercept the
// navigation. A disabled history or storage API must leave the link usable.
function remember(event:MouseEvent){
 if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
 const control=event.target instanceof Element?event.target.closest<HTMLElement>(selector):null;
 if(!control)return;
 const path=current(),href=hrefOf(control);
 if(!href||!returnsHere(href,path))return;
 const key=control.dataset.memberWorkTrigger;
 if(key&&history.state?.memberWorkFocus?.path===path&&history.state.memberWorkFocus.key===key&&
    ![...document.querySelectorAll<HTMLElement>('[data-member-work-trigger]')].some(el=>el!==control&&el.dataset.memberWorkTrigger===key))return;
 const all=matches(href),index=all.indexOf(control);
 if(index===-1)return;
 const saved:Source={path,href,index,count:all.length,entry:crypto.getRandomValues(new Uint32Array(4)).join('-')};
 const next={...history.state,artistWorkLink:saved,artistScroll:{path,y:window.scrollY}};
 // The legacy key identifies a work, but cannot distinguish these links.
 for(const k of ['memberWorkFocus','artistRosterFocus','artistTimelineLink','timelineReturn']){
  if(next[k]?.path===path)delete next[k];
 }
 if(tryArtistHistoryChange(()=>history.replaceState(next,'',location.href)))openTimelineWorkDocument(saved);
}

function restore(){
 const saved=history.state?.artistWorkLink as Source|undefined;
 if(!saved||saved.path!==current()||typeof saved.href!=='string'||typeof saved.entry!=='string'||
   !Number.isSafeInteger(saved.index)||saved.index<0||!Number.isSafeInteger(saved.count)||
   saved.index>=saved.count||!returnsHere(saved.href,saved.path)||!returnedFromTimelineWorkDocument(saved))return;
 const state={...history.state};
 delete state.artistWorkLink;
 tryArtistHistoryChange(()=>history.replaceState(state,'',location.href));
 let frame=0,focused:HTMLElement|undefined;
 const takeover=['keydown','pointerdown','touchstart','wheel','focusin','pagehide','popstate'] as const;
 const stop=(event?:Event)=>{
  if(event?.type==='focusin'&&event.target===focused)return;
  observer.disconnect();
  window.clearTimeout(timer);
  cancelAnimationFrame(frame);
  for(const name of takeover)removeEventListener(name,stop,true);
 };
 const attempt=()=>{
  frame=0;
  const active=document.activeElement;
  if(current()!==saved.path||document.querySelector('[aria-modal="true"],dialog[open]'))return stop();
  if(focused?.isConnected)return;
  if(active&&active!==focused&&active!==document.body&&active!==document.documentElement&&active!==document.getElementById('artist-content'))return stop();
  const all=matches(saved.href);
  if(all.length!==saved.count)return;
  // A catalog read can replace the first node after a successful focus.
  // Retry only on replacement. Never refocus a still-mounted link.
  focused=all[saved.index];
  focused.focus({preventScroll:true});
  if(document.activeElement!==focused)focused=undefined;
 };
 // Cold routes can show a home skeleton and add the real catalog later.
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(attempt);};
 const observer=new MutationObserver(schedule);
 const timer=window.setTimeout(stop,12000);
 observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['href','data-artist-work-href','hidden','inert','class','aria-hidden','disabled','aria-disabled','style']});
 for(const name of takeover)addEventListener(name,stop,{capture:true,passive:true});
 schedule();
 return stop;
}

export function installArtistWorkReturn(){
 let cancel:(()=>void)|undefined;
 const resume=(event:PageTransitionEvent)=>{if(event.persisted){cancel?.();cancel=restore();}};
 document.addEventListener('click',remember);
 addEventListener('pageshow',resume);
 let mounted=true;
 if(history.state?.artistWorkLink&&(performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined)?.type==='back_forward'){
  // A development Strict Mode probe can unmount and remount this effect.
  void Promise.resolve().then(()=>{if(mounted)cancel=restore();});
 }
 return ()=>{mounted=false;document.removeEventListener('click',remember);removeEventListener('pageshow',resume);cancel?.();};
}
