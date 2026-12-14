'use client';

import {useEffect, useState, useSyncExternalStore, type ComponentProps, type ReactNode} from 'react';
import {RotateCcw} from 'lucide-react';
import {createDeferredModule} from '@/lib/idol/deferred-module';
import {editorialViewing} from '@/lib/idol/editorial-viewing';
import {ViewOnlyVideo} from './view-only-video';
import './editorial-viewing.css';

type Movie = ReturnType<typeof editorialViewing>;
type PlayerProps = ComponentProps<typeof import('./work-video-player').WorkVideoPlayer>;
const makePlayer = () => createDeferredModule(() => import('./work-video-player'));

function LoadingVideo() {
  return <>
    <div className="video-stage">
      <p className="video-cover-fallback" role="status">正在加载视频…</p>
    </div>
    <button className="video-reload" type="button" disabled><RotateCcw aria-hidden="true" size={16}/>重新加载视频</button>
  </>;
}

// This component mounts only after showModal(). An import can finish after
// dismissal, but the obsolete session has no subscriber and no media element.
function EditorialPlayer(props:PlayerProps) {
  const [{player,retried},setAttempt] = useState(() => ({player:makePlayer(),retried:false}));
  const [blocked,setBlocked] = useState('');
  const state = useSyncExternalStore(player.subscribe,player.getSnapshot,player.getServerSnapshot);
  useEffect(() => { player.load(); },[player]);
  if (state.phase === 'ready') return <state.value.WorkVideoPlayer {...props}/>;
  if (state.phase !== 'error') return <LoadingVideo/>;
  const message = blocked || (retried ? '播放器仍未加载。请重新加载页面。' : '视频暂时无法播放。请稍后重试。');
  return <>
    <div className="video-stage">
      <p className="video-cover-fallback" role="status">{message}</p>
    </div>
    <button className="video-reload" type="button" onClick={event=>{
      const retry = event.currentTarget;
      const doc = retry.ownerDocument;
      const dialog = retry.closest('dialog');
      if (blocked) {
        dialog?.close();
        return;
      }
      // A stale document can keep asking for a script removed by a release.
      // Never refresh automatically or discard a pending save behind the dialog.
      if (retried) {
        if (doc.querySelector('[data-navigation-blocked="true"]')) setBlocked('保存结果待确认。请先关闭视频核对。');
        else if (doc.querySelector('[data-dirty="true"]')) setBlocked('有未保存的修改。请先关闭视频保存。');
        else doc.location.reload();
        return;
      }
      if (doc.activeElement === retry) {
        dialog?.querySelector<HTMLButtonElement>('.alternative-viewer-header button')?.focus({preventScroll:true});
      }
      setAttempt({player:makePlayer(),retried:true});
    }}>{blocked?'关闭视频':<><RotateCcw aria-hidden="true" size={16}/>{retried?'重新加载页面':'重新加载视频'}</>}</button>
  </>;
}

export function EditorialViewer({film,className,children}: {
  film: NonNullable<Movie>; className:string; children?:ReactNode;
}) {
  const checked=editorialViewing(film.slug,film.key,film.url);
  if(!checked || checked.sourceId!==film.sourceId || film.scorePolicy!=='view_only')return null;
  return <ViewOnlyVideo key={checked.sourceId} Player={EditorialPlayer} editorial pending={<LoadingVideo/>} workId={'editorial:'+checked.slug+':'+checked.key}
    kind={checked.kind} sourceId={checked.sourceId} url={checked.url} title={checked.title}
    credit={checked.channel} label="在本站观看" triggerClass={className}>{children}</ViewOnlyVideo>;
}

export function editorialFilm(slug:string, key:string, url:string) {
  const film = editorialViewing(slug,key,url);
  if (!film) return null;
  return {url:film.url, render:(className:string,children?:ReactNode) =>
    <EditorialViewer film={film} className={className}>{children}</EditorialViewer>};
}
