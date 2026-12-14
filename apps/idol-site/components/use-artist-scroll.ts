'use client';
import {useCallback,useEffect,useLayoutEffect,useRef,type MouseEvent} from 'react';

import {useMemberWorkFocus} from './use-member-work-focus';
import {useArtistRosterReturn} from './use-artist-roster-return';
import {installArtistWorkReturn} from './artist-work-return';
import {artistEntryIndex,hasReleaseNavigation,installArtistReleaseReturn,restoreArtistRelease} from './artist-release-return';
import {nativeTimelineLinkFocus, openTimelineWorkDocument, recordLeavingTimelineDetail, restoreNativeTimelineLink, returnedFromTimelineWorkDocument} from './native-timeline-link-focus';
import {tryArtistHistoryChange} from '../lib/idol/timeline/history-state';

const currentPath = () => location.pathname + location.search;
const scrollWriteInterval = 500;

// Same-tab navigation position only. Never persists catalog data or drafts.
export function useArtistScroll(ready:boolean,routeKey:string){
 const navigationReady=ready||hasReleaseNavigation();
 useEffect(installArtistWorkReturn,[]);
 useEffect(installArtistReleaseReturn,[]);
 useMemberWorkFocus(ready,routeKey);
 const restoring=useRef(true);
 const previousEntry=useRef<{path:string; origin:unknown; releaseOrigin:unknown; index?:number}|null>(null);
 useLayoutEffect(() => {
  if (!navigationReady) return;
  const path = currentPath();
  const from = previousEntry.current;
  previousEntry.current = {path, origin:history.state?.artistTimelineOrigin,
    releaseOrigin:history.state?.artistReleaseOrigin, index:artistEntryIndex()};
  const saved = history.state?.artistTimelineLink;
  if (!saved) return from && from.path !== path ? restoreArtistRelease(from) : undefined;
  if (typeof saved?.entry !== 'string' || saved.path !== path || typeof saved.href !== 'string') return;
  if (from !== null) {
   if (from.path !== saved.href || from.origin !== saved.entry) return;
  } else if ((performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type !== 'back_forward'
      || !returnedFromTimelineWorkDocument(saved)) return;
  return restoreNativeTimelineLink(saved);
 }, [navigationReady, routeKey]);
 useEffect(() => {
  if (!navigationReady) return;
  let cancel: (() => void) | undefined;
  const resume = (event: PageTransitionEvent) => {
   if (!event.persisted) return;
   const saved = history.state?.artistTimelineLink;
   if (saved?.path === currentPath() && typeof saved.entry === 'string' && typeof saved.href === 'string' && returnedFromTimelineWorkDocument(saved)) {
    cancel = restoreNativeTimelineLink(saved);
   }
  };
  const stopRecording = recordLeavingTimelineDetail();
  addEventListener('pageshow', resume);
  return () => { stopRecording(); removeEventListener('pageshow', resume); cancel?.(); };
 }, [navigationReady]);
 const remember = useCallback((departure = false, source?: Element) => {
  const path = currentPath();
  const state = history.state;
  const y = window.scrollY;
  const moved = navigationReady && !restoring.current && (state?.artistScroll?.path !== path || state.artistScroll.y !== y);
  const clearTimeline = departure && state?.timelineReturn?.path === path;
  const nativeLink = source && nativeTimelineLinkFocus(source, path);
  const clearNativeLink = departure && state?.artistTimelineLink?.path === path;
  const clickedWorkKey = source?.closest<HTMLElement>('[data-member-work-trigger]')?.dataset.memberWorkTrigger;
  const clearWork = departure && state?.memberWorkFocus?.path === path && state.memberWorkFocus.key !== clickedWorkKey;
  if (!moved && !clearTimeline && !nativeLink && !clearNativeLink && !clearWork) return;
  const next = {...state};
  if (moved) next.artistScroll = {path, y};
  if (clearTimeline) delete next.timelineReturn;
  if (nativeLink) {
   next.artistTimelineLink = nativeLink;
   delete next.artistReleaseLink;
  }
  else if (clearNativeLink) delete next.artistTimelineLink;
  if (clearWork) delete next.memberWorkFocus;
  const applied = tryArtistHistoryChange(() => history.replaceState(next, '', location.href));
  if (applied && nativeLink && history.state?.artistTimelineLink?.entry === nativeLink.entry) openTimelineWorkDocument(nativeLink);
 }, [navigationReady]);
 useEffect(() => {
  if (!navigationReady) return;
  const path = currentPath();
  let timer = 0;
  let nextWrite = 0;
  function save() {
   timer = 0;
   if (restoring.current || currentPath() !== path) return;
   nextWrite = performance.now() + scrollWriteInterval;
   remember();
  }
  function scroll() {
   if (timer || restoring.current || currentPath() !== path) return;
   const delay = nextWrite - performance.now();
   if (delay > 0) timer = window.setTimeout(save, delay);
   else save();
  }
  function flush() {
   window.clearTimeout(timer);
   save();
  }
  addEventListener('scroll', scroll, {passive: true});
  addEventListener('scrollend', flush);
  addEventListener('pagehide', flush);
  return () => {
   removeEventListener('scroll', scroll);
   removeEventListener('scrollend', flush);
   removeEventListener('pagehide', flush);
   window.clearTimeout(timer);
  };
 }, [navigationReady, remember, routeKey]);
 useLayoutEffect(()=>{if(!navigationReady)return;
 // The timeline owns return focus and geometry once its real data/CSS gate opens.
 // Do not start a second ResizeObserver that races its restored target.
 if(history.state?.timelineReturn?.path===location.pathname+location.search&&document.querySelector('[data-timeline-host]')){
  restoring.current=true;
  const release=()=>{
   restoring.current=false;
   if(history.state?.timelineReturn?.path===currentPath()){const next={...history.state};delete next.timelineReturn;tryArtistHistoryChange(()=>history.replaceState(next,'',location.href));}
  };
  const events=['wheel','touchstart','pointerdown','keydown'];events.forEach(e=>addEventListener(e,release,{passive:true}));
  return()=>{events.forEach(e=>removeEventListener(e,release));restoring.current=false;};
 }
 const path=currentPath(),saved=history.state?.artistScroll;
 if(saved?.path!==path||!Number.isFinite(saved.y)||saved.y<0){restoring.current=false;return;}
 const y=saved.y;
 restoring.current=true;
 let active=true,frame=0;
 const events=['wheel','touchstart','pointerdown','keydown'];
 const observer=new ResizeObserver(schedule);
 function stop(){
  if(!active)return;
  active=false;
  restoring.current=false;
  observer.disconnect();
  cancelAnimationFrame(frame);
  events.forEach(e=>removeEventListener(e,stop));
  document.removeEventListener('click',stop,true);
 }
 function apply(){
  if(!active)return;
  const current=history.state?.artistScroll;
  if(currentPath()!==path||current?.path!==path||current.y!==y)return stop();
  window.scrollTo({top:y,behavior:'instant'});
  // Only a page that is still too short needs another layout pass. Once
  // reached, the old offset must not replace a later click's pagehide save.
  if(Math.abs(window.scrollY-y)<=2)stop();
 }
 function schedule(){
  if(!active||frame)return;
  frame=requestAnimationFrame(()=>{frame=0;apply();});
 }
 observer.observe(document.querySelector('main')??document.body);
 events.forEach(e=>addEventListener(e,stop,{passive:true}));
 // Assistive activation can click while the first layout is still pending.
 document.addEventListener('click',stop,true);
 schedule();
 return stop;
 },[navigationReady,routeKey]);
 useArtistRosterReturn(ready,routeKey);
 const rememberNavigation = useCallback((event?: MouseEvent<HTMLElement>) => {
  restoring.current = false;
  remember(true, event?.currentTarget);
 }, [remember]);
 return rememberNavigation;
}
