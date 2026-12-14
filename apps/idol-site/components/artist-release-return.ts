import {tryArtistHistoryChange} from '../lib/idol/timeline/history-state';
import {restoreArtistControl,visibleArtistControl} from './artist-control-return';

// A release can have separate cover, title, featured and list controls.
// Keep the identity on the source history entry, including its filters.
type Source = {
 path:string; release:string; href?:string; action?:string; index:number; count:number; entry?:string;
};
const selector='a[href*="release="],button[data-artist-release]';
const current=()=>location.pathname+location.search;

function releaseId(path:string){
 if(!path.startsWith(location.pathname+'?')||path.includes('#'))return;
 const q=new URLSearchParams(path.slice(path.indexOf('?')+1));
 if(!['works','records'].includes(q.get('section')??'')||q.getAll('release').length!==1||
    q.has('member')||q.has('media')||q.has('work')||q.has('track'))return;
 return q.get('release')||undefined;
}

// Static releases are usable even when the personal catalog is unavailable.
// Start observing on Back, so late data cannot restart a user's own scroll.
export function hasReleaseNavigation(){
 if(typeof location==='undefined'||typeof history==='undefined')return false;
 const path=current();
 return history.state?.artistReleaseLink?.path===path||!!releaseId(path);
}

function matches({release,href,action}:Pick<Source,'release'|'href'|'action'>){
 return [...document.querySelectorAll<HTMLElement>(selector)].filter(el=>
  (href ? el.getAttribute('href')===href : el.dataset.artistRelease===release)&&
  el.dataset.releaseAction===action&&
  !el.matches('[data-wooah-link-trigger],[data-genblue-link-trigger],[data-member-work-trigger]')&&
  visibleArtistControl(el));
}

// Capture before a same-document handler pushes the detail. Keep the existing
// navigation in charge of cancellation, link activation and scrolling.
function capture(event:MouseEvent){
 if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
 const el=event.target instanceof Element?event.target.closest<HTMLElement>(selector):null;
 if(!el||document.querySelector('[aria-modal="true"],dialog[open]'))return;
 const href=el.getAttribute('href')??undefined;
 const release=href?releaseId(href):el.dataset.artistRelease;
 if(!release)return;
 const source={release,href,action:el.dataset.releaseAction};
 const all=matches(source),index=all.indexOf(el);
 if(index<0)return;
 const path=current();
 // Enter can arrive while the browser is still scrolling to the next Tab
 // stop. Complete that move before the existing scroll hook records its y.
 if(event.detail===0&&document.activeElement===el){
  const box=el.getClientRects()[0];
  if(box&&(box.bottom<=0||box.top>=window.innerHeight)){
   el.scrollIntoView({block:'center',behavior:'instant'});
  }
 }
 const saved:Source={...source,path,index,count:all.length};
 // Older browsers have no entry index. Link this click only to the next
 // detail, so Forward from a prior visit cannot replay another card's Back.
 if(artistEntryIndex()===undefined)saved.entry=crypto.getRandomValues(new Uint32Array(3)).join('-');
 const state=history.state;
 const next={...state,artistReleaseLink:saved,artistScroll:{path,y:window.scrollY}};
 for(const key of ['artistWorkLink','artistTimelineLink','timelineReturn','artistRosterFocus','memberWorkFocus']){
  if(next[key]?.path===path)delete next[key];
 }
 if(!tryArtistHistoryChange(()=>history.replaceState(next,'',location.href)))return;
 // If a guard vetoed this click and no route was pushed, keep the prior entry.
 void Promise.resolve().then(()=>{
  if(event.defaultPrevented&&current()===path&&history.state?.artistReleaseLink?.release===release){
   tryArtistHistoryChange(()=>history.replaceState(state,'',location.href));
  }
 });
}

type Navigation = {activation?:NavigationActivation; currentEntry?:NavigationHistoryEntry};
const navigation=()=>(window as Window & {navigation?:Navigation}).navigation;
export const artistEntryIndex=()=>navigation()?.currentEntry?.index;

// Forward from an older visit to the same release is not a Back from this card.
function previousDocument(){
 const nav=navigation(),activation=nav?.activation;
 if(activation?.navigationType!=='traverse'||!activation.entry?.key||
    activation.entry.key!==nav?.currentEntry?.key||!activation.from?.url)return;
 const url=new URL(activation.from.url);
 if(url.origin===location.origin&&!url.hash)return {path:url.pathname+url.search,index:activation.from.index};
}

export function restoreArtistRelease(from:{path:string;index?:number;releaseOrigin?:unknown}|null){
 const saved=history.state?.artistReleaseLink as Source|undefined;
 if(!saved||saved.path!==current()||!saved.release||typeof saved.release!=='string'||
    !Number.isSafeInteger(saved.index)||saved.index<0||!Number.isSafeInteger(saved.count)||saved.index>=saved.count)return;
 const before=from??previousDocument(), index=artistEntryIndex();
 if(!before||releaseId(before.path)!==saved.release||
    (saved.href!==undefined&&before.path!==saved.href))return;
 if(index===undefined?(!saved.entry||from?.releaseOrigin!==saved.entry):before.index!==index+1)return;
 return restoreArtistControl(saved.path,()=>{
  const all=matches(saved);
  if(all.length===saved.count)return all[saved.index];
 });
}

export function installArtistReleaseReturn(){
 // The same document may switch from a relative server URL to an absolute
 // client URL before first paint. That update must not cancel a Back from
 // another document. Observe its late controls for the lifetime of this mount.
 let cancel=restoreArtistRelease(null);
 const resume=(event:PageTransitionEvent)=>{
  if(event.persisted){cancel?.();cancel=restoreArtistRelease(null);}
 };
 document.addEventListener('click',capture,true);
 addEventListener('pageshow',resume);
 return ()=>{document.removeEventListener('click',capture,true);removeEventListener('pageshow',resume);cancel?.();};
}
