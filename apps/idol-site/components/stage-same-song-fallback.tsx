import type {StageVideo} from '@/lib/idol/types';
import {validSameSongFallback} from '@/lib/idol/stage-source';

// Keep the reviewed differences in the source record. A different video,
// excerpt or uncertain recording still needs its own version information.
function performanceDescription(stage:StageVideo){
 const fallback=stage.sameSongFallback!;
 if(fallback.completeness!=='full'||fallback.version!=='different')return null;
 switch(fallback.targetWorkId+'/'+stage.videoId){
  case 'recvxyOz5XmMQe/IOKMx1jeCjY':
   return '英文版 MV 使用 ZEPETO 动画。这里是 ITZY 真人表演的韩语原版全曲。';
  case 'recvxyOz5XKzE5/NnTEZCxhxF4':
   return '这里是《UNFORGIVEN》的韩语原版完整表演，不含日语版中 Ado 的客串。';
  default:return null;
 }
}

export function StageSameSongFallback({stage}:{stage:StageVideo}){
 if(!validSameSongFallback(stage))return null;
 const fallback=stage.sameSongFallback!;
 const description=performanceDescription(stage);
 return <div className="stage-version-note" aria-label="同曲后备说明" data-stage-same-song-fallback={fallback.targetWorkId}>
  <p><strong>同曲后备{fallback.completeness==='excerpt'?' · 节选':''}{fallback.version==='different'?' · 不同版本':fallback.version==='unconfirmed'?' · 版本未核':''}</strong></p>
  <p>{description??fallback.differences.map((text,index)=>index&&!/[。！？；.!?]$/.test(fallback.differences[index-1].trim())?'；'+text:text).join('')}</p>
  <p>{description?'当前评分仅对应这支视频。':fallback.version==='unconfirmed'?'当前表演与目标作品是否使用同一录音尚未核实，当前评分仅对应这支视频。':'原目标版本的完整演出尚未取得，当前评分仅对应这支视频。'}</p>
 </div>;
}
