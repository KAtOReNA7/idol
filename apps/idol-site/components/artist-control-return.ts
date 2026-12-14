export function visibleArtistControl(el:HTMLElement){
  return !el.matches(':disabled,[download],[target]')&&
    !el.closest('[inert],[hidden],[aria-hidden="true"],[aria-disabled="true"],[role="dialog"],dialog,[data-artist-timeline],[data-timeline-host]')&&
    el.getClientRects?.().length&&getComputedStyle(el).visibility==='visible';
}

// CSS can become ready and the browser can start accepting focus without
// another DOM mutation. After success only a replacement needs attention.
const retryDelays=[0,80,220,480];
export function restoreArtistControl(path:string, find:()=>HTMLElement|undefined){
  const navigation=(window as Window & {navigation?:{currentEntry?:NavigationHistoryEntry;activation?:NavigationActivation}}).navigation;
  const entry=navigation?.currentEntry?.key;
  const sameEntry=()=>location.pathname+location.search===path&&(!entry||navigation?.currentEntry?.key===entry);
  let arrival=!!entry&&navigation?.activation?.navigationType==='traverse'&&navigation.activation.entry?.key===entry;
  let listening=true,frame=0,retryTimer=0,retries=0,focused:HTMLElement|undefined;
  const takeover=['keydown','pointerdown','touchstart','wheel','focusin','pagehide','popstate'] as const;
  const stop=(event?:Event)=>{
    // A cold traversal can deliver its own popstate after hydration, before
    // the first animation frame. Never excuse a second event or another entry.
    if(event?.type==='popstate'&&arrival&&sameEntry()){arrival=false;return;}
    if(event?.type==='focusin'&&(focused?event.target===focused:event.target===document.getElementById('artist-content')))return;
    listening=false;
    observer.disconnect();
    window.clearTimeout(timer);
    window.clearTimeout(retryTimer);
    cancelAnimationFrame(frame);
    document.removeEventListener('click',stop,true);
    for(const name of takeover)removeEventListener(name,stop,true);
  };
  const attempt=()=>{
    frame=0;
    arrival=false;
    const active=document.activeElement;
    if(!listening||!sameEntry()||document.querySelector('[aria-modal="true"],dialog[open]'))return stop();
    if(focused?.isConnected)return;
    if(active&&active!==focused&&active!==document.body&&active!==document.documentElement&&active!==document.getElementById('artist-content'))return stop();
    focused=find();
    if(focused){
      focused.focus({preventScroll:true});
      if(document.activeElement===focused){
        window.clearTimeout(retryTimer);
        retryTimer=0;
        return;
      }
      focused=undefined;
    }
    if(!listening||retryTimer||retries>=retryDelays.length)return;
    const delay=retryDelays[retries++];
    if(!delay)schedule();
    else retryTimer=window.setTimeout(()=>{retryTimer=0;schedule();},delay);
  };
  // Cold routes can show a home skeleton and add the real catalog later.
  const schedule=()=>{if(listening&&!frame)frame=requestAnimationFrame(attempt);};
  const observer=new MutationObserver(schedule);
  const timer=window.setTimeout(stop,12000);
  observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['href','data-artist-work-href','data-artist-release','data-release-action','hidden','inert','class','aria-hidden','disabled','aria-disabled','style','aria-modal','open']});
  document.addEventListener('click',stop,true);
  for(const name of takeover)addEventListener(name,stop,{capture:true,passive:true});
  schedule();
  return stop;
}
