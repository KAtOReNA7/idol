import {restoreArtistControl,visibleArtistControl} from './artist-control-return';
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
  hrefOf(el)===href&&visibleArtistControl(el));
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
 for(const k of ['memberWorkFocus','artistRosterFocus','artistTimelineLink','timelineReturn','artistReleaseLink']){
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
 return restoreArtistControl(saved.path,()=>{
  const all=matches(saved.href);
  if(all.length===saved.count)return all[saved.index];
 });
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
