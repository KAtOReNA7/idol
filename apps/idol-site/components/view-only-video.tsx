'use client';

import {useCallback, useId, useRef, useState, type ReactNode} from 'react';
import type {WorkVideoPlayer} from '@/components/work-video-player';
import {youtubeEmbedUrl, youtubeStageVideoId} from '@/lib/idol/stage-source';

type Props = {
  Player:typeof WorkVideoPlayer;
  workId:string;
  kind:'mv'|'stage';
  sourceId:string;
  url:string;
  title:string;
  credit:string;
  label:string;
  editorial?:boolean;
  pending?:ReactNode;
  triggerClass?:string;
  children?:ReactNode;
  onOpen?:()=>void;
};

// The caller checks the editorial or work identity. This component owns just
// the player lifetime and its opener. There is no scoring or journal action.
export function ViewOnlyVideo({
  Player,workId,kind,sourceId,url,title,credit,label,editorial,pending,triggerClass='button',children,onOpen,
}:Props) {
  const dialog=useRef<HTMLDialogElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const nextSession=useRef(0);
  const activeSession=useRef<number|null>(null);
  const [session,setSession]=useState<number|null>(null);
  const titleId=useId();
  const detailId=useId();
  const viewerId=editorial?titleId+'-viewer':undefined;
  const startSession=useCallback(()=>{
    activeSession.current=++nextSession.current;
    setSession(activeSession.current);
    onOpen?.();
  },[onOpen]);
  // A visitor can open the server-rendered dialog before React arrives.
  // Adopt only a still-open dialog. Esc or Close must cancel that intent.
  const attachDialog=useCallback((node:HTMLDialogElement|null)=>{
    dialog.current=node;
    if(editorial&&node?.open&&activeSession.current===null)startSession();
  },[editorial,startSession]);
  const embedUrl=youtubeEmbedUrl(sourceId);
  if(!embedUrl||youtubeStageVideoId(url)!==sourceId)return null;
  // close() clears open synchronously, but its event may arrive after a reopen.
  function finishClose(node:HTMLDialogElement,previous:number|null) {
    if(node!==dialog.current||node.open||previous===null||previous!==activeSession.current)return;
    activeSession.current=null;
    setSession(null);
    const {activeElement,body,documentElement}=node.ownerDocument;
    if(!activeElement||activeElement===body||activeElement===documentElement||node.contains(activeElement)){
      trigger.current?.focus({preventScroll:true});
    }
  }
  return <>
    <button type="button" ref={trigger} className={triggerClass} aria-haspopup="dialog"
      {...(editorial&&{command:'show-modal',commandfor:viewerId})}
      data-film-primary={editorial?'view-only':undefined} data-film-video={editorial?sourceId:undefined}
      aria-label={label+' · '+title} onClick={event=>{
        if(editorial)event.preventDefault();
        if(!dialog.current||dialog.current.open)return;
        dialog.current.showModal();
        startSession();
      }}>{children??label}</button>
    <dialog ref={attachDialog} id={viewerId} suppressHydrationWarning={editorial}
      className={editorial?'editorial-viewer':'alternative-viewer'} aria-labelledby={titleId} aria-describedby={detailId}
      onCancel={event=>{
        const {currentTarget,nativeEvent}=event;
        const previous=activeSession.current;
        // A later listener can veto Esc. Leave its default action to the browser.
        queueMicrotask(()=>{
          if(!nativeEvent.defaultPrevented)finishClose(currentTarget,previous);
        });
      }}
      onClose={event=>finishClose(event.currentTarget,activeSession.current)}>
      <div className="alternative-viewer-header">
        <span id={detailId}>{credit} · 仅供观看</span>
        <button type="button" {...(editorial&&{command:'close',commandfor:viewerId})} onClick={event=>{
          if(editorial)event.preventDefault();
          const node=dialog.current;
          if(!node)return;
          const previous=activeSession.current;
          node.close();
          finishClose(node,previous);
        }}>关闭</button>
      </div>
      <h3 id={titleId}>{title}</h3>
      {session===null?pending:<Player key={session} workId={workId} view={kind} platform="youtube" startOnMount
        videoId={sourceId} url={url} embedUrl={embedUrl} title={title}/>}
    </dialog>
  </>;
}
