'use client';

import {useEffect,useRef,useState} from 'react';
import {Play, RotateCcw} from 'lucide-react';

type PlayerProps = {
 workId:string;
 albumAudio?:boolean;
 view:'mv'|'stage';
 platform?:'youtube'|'bilibili'|'x';
 sourceKey?:string|null;
 url:string;
 videoId:string|null;
 embedUrl:string|null;
 title:string;
 // Only a separate, user-opened viewing dialog starts on mount.
 startOnMount?:boolean;
 playbackCredit?:string;
 playbackLabel?:string;
 posterSrc?:string;
 posterLabel?:string;
 posterIsReference?:boolean;
 posterFit?:'contain'|'cover';
 posterViewBox?:string;
 posterSize?:{width:number;height:number};
};

export function WorkVideoPlayer(props:PlayerProps){
 // Reset only the media session. The surrounding scoring editors stay mounted.
 // Include the full source URL and embed range, even when the video ID is reused.
 const sessionKey=JSON.stringify([props.workId,props.view,props.url,props.videoId,props.embedUrl,props.posterSrc,props.platform,props.sourceKey]);
 return <VideoSession key={sessionKey} {...props}/>;
}

function ownsFocus(node:HTMLElement|null){
 return !!node&&node.ownerDocument?.activeElement===node;
}

function VideoSession({view,albumAudio=false,url,videoId,embedUrl,title,platform='youtube',sourceKey,playbackCredit,playbackLabel,posterSrc,posterLabel,posterIsReference,posterFit,posterSize,posterViewBox,startOnMount=false}:PlayerProps){
 const rangedStage=view==='stage'&&((sourceKey&&sourceKey!==videoId)||/[?&#](?:t|start|end|time_continue)=/.test(url+' '+(embedUrl??'')));
 const wholeVideo=platform==='youtube'&&videoId&&!rangedStage;
 const externalBili=platform==='bilibili'&&!embedUrl;
 const okPlayer=embedUrl?.startsWith('https://ok.ru/videoembed/');
 const officialPost=embedUrl?.startsWith('https://platform.twitter.com/embed/Tweet.html?');
 const coverSrc=posterSrc||(wholeVideo?`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`:undefined);
 const playControl=useRef<HTMLButtonElement>(null);
 const reloadControl=useRef<HTMLButtonElement>(null);
 const frameRef=useRef<HTMLIFrameElement>(null);
 const focusOnStart=useRef(false);
 const [attempt,setAttempt]=useState(startOnMount?1:0);
 const [failedAttempt,setFailedAttempt]=useState<number|null>(null);
 const [waitingAttempt,setWaitingAttempt]=useState<number|null>(null);
 const [coverFailed,setCoverFailed]=useState(false);
 const [coverRetried,setCoverRetried]=useState(false);
 const failed=failedAttempt===attempt;
 useEffect(()=>{
  if(!attempt||failed||!embedUrl?.startsWith('https://rutube.ru/play/embed/'))return;
  const frame=frameRef.current;
  if(!frame)return;
  let awaitingStart=true,requestedPlay=false,previousTime=0;
  const timer=window.setTimeout(()=>{
   if(awaitingStart&&frameRef.current===frame)setWaitingAttempt(attempt);
  },8000);
  function onPlayerMessage(event:MessageEvent){
   if(!frame?.contentWindow||frameRef.current!==frame||event.origin!=='https://rutube.ru'||event.source!==frame.contentWindow)return;
   let message=event.data;
   if(typeof message==='string'){
    try{message=JSON.parse(message);}catch{return;}
   }
   if(message?.type==='player:error'){
    awaitingStart=false;
    window.clearTimeout(timer);
    if(ownsFocus(frame))reloadControl.current?.focus({preventScroll:true});
    setFailedAttempt(attempt);
    return;
   }
   if(!awaitingStart)return;
   // The player may announce a start or quality before its clock advances.
   if(message?.type==='player:changeState'&&(message.data?.state==='paused'||message.data?.state==='stopped'))previousTime=0;
   if(message?.type==='player:currentTime'){
    const time=message.data?.time;
    if(typeof time==='number'&&Number.isFinite(time)){
     if(previousTime>0&&time>previousTime){
      awaitingStart=false;
      window.clearTimeout(timer);
      setWaitingAttempt(null);
     }
     previousTime=time;
    }
    return;
   }
   if(message?.type==='player:ready'&&!requestedPlay){
    requestedPlay=true;
    frame.contentWindow.postMessage(JSON.stringify({type:'player:play',data:{}}),event.origin);
   }
  }
  window.addEventListener('message',onPlayerMessage);
  return ()=>{
   awaitingStart=false;
   window.clearTimeout(timer);
   window.removeEventListener('message',onPlayerMessage);
  };
 },[attempt,embedUrl,failed]);
 // Some providers render their own error document without firing an iframe error.
 // Retrying always reopens the exact selected edit and leaves the editors mounted.
 if(attempt>0&&embedUrl)return <>
  <div className="video-stage" style={officialPost&&!failed?{aspectRatio:'auto',width:'min(100%, 650px)',height:'clamp(520px, 118vw, 660px)',marginInline:'auto'}:undefined}>
   {failed?<p className="video-cover-fallback" role="status">视频暂时无法播放。请稍后重试。</p>:
    <iframe key={attempt} src={officialPost?embedUrl+'&origin='+encodeURIComponent(window.location.origin):embedUrl} title={title} referrerPolicy="strict-origin-when-cross-origin"
     allow={okPlayer?"autoplay 'none'; encrypted-media; picture-in-picture; fullscreen":"autoplay; encrypted-media; picture-in-picture; fullscreen"} allowFullScreen
     onErrorCapture={event=>{
      const frame=event.currentTarget;
      if(frame!==frameRef.current)return;
      if(ownsFocus(frame))reloadControl.current?.focus({preventScroll:true});
      setFailedAttempt(attempt);
     }}
     ref={frame=>{frameRef.current=frame;if(frame&&focusOnStart.current){focusOnStart.current=false;frame.focus({preventScroll:true});}}}/>}
  </div>
  {!failed&&waitingAttempt===attempt&&<p className="video-start-notice" role="status">如果仍未出画，可以继续等待或重新加载视频。</p>}
  {playbackCredit&&<small className="video-source-credit">{playbackCredit}</small>}
  {okPlayer&&!failed&&<p className="video-start-notice">视频默认静音。打开设置，进入「Качество（画质）」→「Другое（其他）」，选择最高可用画质。</p>}
  <button ref={reloadControl} type="button" className="video-reload" onClick={()=>{
   focusOnStart.current=ownsFocus(reloadControl.current);
   setAttempt(n=>n+1);
  }}>
   <RotateCcw aria-hidden="true" size={16}/>重新加载视频
  </button>
 </>;
 const coverHint=!coverSrc?(embedUrl?albumAudio?'可直接播放音源':'可直接播放视频':'在原站观看此视频')
  :coverRetried?(embedUrl?albumAudio?'封面仍未加载，可直接播放音源':'封面仍未加载，可直接播放视频':'封面仍未加载，可在原站观看')
  :'封面暂时打不开';
 return <><div className="video-stage">
  {coverSrc&&!coverFailed?<img src={coverSrc} alt={posterLabel?title+' · '+posterLabel:title+' 视频封面'}
   style={posterFit?{position:'absolute',inset:0,width:'100%',height:'100%',maxWidth:posterSize?.width??'100%',maxHeight:posterSize?.height??'100%',
    margin:posterSize?'auto':undefined,objectFit:posterFit,objectViewBox:posterViewBox}:undefined}
   referrerPolicy="no-referrer" onError={()=>setCoverFailed(true)}/>
   :<div className="video-cover-fallback"><span>{title}</span>{!externalBili&&<small role="status">{coverHint}</small>}</div>}
  {coverSrc&&!coverFailed&&posterIsReference&&<small className="work-preview-label">{posterLabel}</small>}
  {externalBili?<span className="video-unavailable">此舞台暂无站内高清片源</span>:<button ref={playControl} type="button" className="video-play" data-provider={playbackLabel} onClick={()=>{
   if(!embedUrl){window.open(url,'_blank','noopener,noreferrer');return;}
   focusOnStart.current=ownsFocus(playControl.current);
   setAttempt(1);
  }}><Play aria-hidden="true" fill="currentColor" size={25}/><span>{!embedUrl&&platform==='x'?'在 X 观看':view==='stage'?'播放舞台视频':albumAudio?'播放音源':'播放视频'}{playbackLabel&&`（${playbackLabel}）`}</span></button>}
  {coverSrc&&coverFailed&&!coverRetried&&<button type="button" className="video-cover-retry" onClick={event=>{
   if(ownsFocus(event.currentTarget))playControl.current?.focus({preventScroll:true});
   setCoverRetried(true);
   setCoverFailed(false);
  }}>重试封面</button>}
 </div>{playbackCredit&&<small className="video-source-credit">{playbackCredit}</small>}</>;
}
