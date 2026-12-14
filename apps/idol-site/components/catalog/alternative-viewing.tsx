'use client';

import {WorkVideoPlayer} from '@/components/work-video-player';
import {ViewOnlyVideo} from '@/components/view-only-video';
import {youtubeStageVideoId} from '@/lib/idol/stage-source';
import type {StageAlternative, Work} from '@/lib/idol/types';

import {companionMv} from '@/lib/idol/album-audio';
export {companionMv};

type ViewingProps = {onOpen:()=>void} & (
  | {kind?:'stage'; workId:string; alternative:StageAlternative}
  | {kind:'official-mv'; work:Work}
);

/** A supplement can open its own video session, but never supplies a rating target. */
export function AlternativeViewing(props:ViewingProps) {
  const a=props.kind==='official-mv'?companionMv(props.work):props.alternative;
  const workId=props.kind==='official-mv'?props.work.id:props.workId;
  const label=props.kind==='official-mv'?'观看官方 MV':'在本站观看';
  if(!a||a.platform!=='youtube'||a.scorePolicy!=='view_only'||'scoreBinding' in a||
      (a.completeness!=='full'&&a.completeness!=='excerpt')||youtubeStageVideoId(a.url)!==a.sourceId)return null;
  return <ViewOnlyVideo key={a.sourceId} Player={WorkVideoPlayer} workId={workId} kind={props.kind==='official-mv'?'mv':'stage'}
    sourceId={a.sourceId} url={a.url} title={a.title} label={label} onOpen={props.onOpen}
    credit={a.channel+(a.completeness==='excerpt'?' · 节选':'')}/>;
}
