import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import '@/app/globals.css';
import {PublicAccessProvider} from '@/components/public-access';
import {ImageRecoveryProvider} from '@/components/reliable-image';
import {MusicNavigation} from '@/components/music-shell';
import {WorkDetail} from '@/components/catalog/work-detail';
import {workExperience} from '@/lib/idol/work-experience';
import {workPlayback} from '@/lib/idol/work-playback';
import {applyReviewedWorkMetadata} from '@/lib/idol/reviewed-work-metadata';
import {videoId} from '@/lib/idol/values';
import '@/app/music-experience.css';
import '@/app/candidate-experience.css';
import '@/app/work-experience.css';
import '@/app/work-theme-tokens.css';
import {readStatus,readTheme} from './player-status-measure.cjs';
import {sourceFor} from './player-status-media.cjs';

if(location.protocol!=='http:'||location.hostname!=='127.0.0.1')throw Error('仅限本机验收');
const sample=JSON.parse(document.querySelector('#sample').textContent);
const {view,slug,group}=sample;
const work=applyReviewedWorkMetadata(sample.work);
const clip=view==='mv'?videoId(work.url):work.stage?.videoId;
const provider=workPlayback(work.id,clip,view,work.stage)?.label??'YouTube';
const params=new URLSearchParams(location.search);
const inspect=params.get('inspect');
const realtime=params.has('realtime');
const noop=()=>{};
const root=createRoot(document.querySelector('#root'));
const errors=[],attempts=[];
const one=selector=>document.querySelector('#work-video-panel '+selector);
const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
const tick=()=>new Promise(resolve=>setTimeout(resolve,10));
async function until(check,message,timeout=4500){
  const end=performance.now()+timeout;
  while(!check()){
    assert(!errors.length,errors[0]);
    assert(performance.now()<end,message);
    await tick();
  }
}
window.addEventListener('error',event=>{if(event.error)errors.push('页面脚本错误');});
window.addEventListener('unhandledrejection',()=>errors.push('页面异步操作失败'));
document.addEventListener('error',event=>{
  if(event.target.matches?.('#work-video-panel .video-stage img'))attempts.push(sourceFor(event.target));
},true);
window.open=()=>{errors.push('试图打开站外页面');return null;};
window.fetch=()=>{errors.push('试图发起额外请求');return Promise.reject(Error('本机检查没有数据接口'));};
for(const type of ['click','auxclick','submit']){
  document.addEventListener(type,event=>{
    if(type==='click'&&event.target.closest?.('#work-video-panel :is(.video-play,.video-reload,.video-cover-retry)'))return;
    if(event.target.closest?.('a,button,form,input,video,textarea,select')){
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },true);
}
// Advance only the existing eight-second signal in batch mode. The timer
// callback and the state machine are always the ones from WorkVideoPlayer.
const deadlines=new Map();
if(!realtime){
  const schedule=window.setTimeout.bind(window);
  const cancel=window.clearTimeout.bind(window);
  let next=0;
  window.setTimeout=(fn,delay,...args)=>{
    if(delay!==8000)return schedule(fn,delay,...args);
    const id=--next;
    deadlines.set(id,()=>fn(...args));
    return id;
  };
  window.clearTimeout=id=>{if(!deadlines.delete(id))cancel(id);};
}
function activate(control){
  assert(control&&!control.disabled,'缺少可操作的按钮');
  control.focus({preventScroll:true});
  assert(document.activeElement===control,'按钮不能获得键盘焦点');
  control.click();
}
function assertLocalFrame(frame){
  const target=new URL(frame.src);
  assert(target.origin===location.origin&&target.pathname==='/__player/blank','媒体地址未隔离');
  assert(frame.title&&document.querySelectorAll('iframe').length===1&&!document.querySelector('video,audio'),'媒体实例或名称不符');
  assert(!!sourceFor(frame),'未能核对原播放地址');
}
function currentFocus(){
  const node=document.activeElement;
  if(node?.matches('.video-stage iframe'))return 'frame';
  if(node?.matches('.video-reload'))return 'reload';
  if(node?.matches('.video-play'))return 'play';
  return node?.id||node?.localName||'none';
}
function ownsFrame(frame){
  // Record natural focus separately. A preceding failure must not prevent
  // testing the case in which the user explicitly focused the player.
  if(document.activeElement!==frame)frame.focus({preventScroll:true});
  return document.activeElement===frame;
}
async function failFrame(frame,providerError=false){
  assertLocalFrame(frame);
  if(providerError){
    assert(provider==='RUTUBE','实际线路没有此故障消息');
    window.dispatchEvent(new MessageEvent('message',{origin:'https://rutube.ru',source:frame.contentWindow,
      data:JSON.stringify({type:'player:error'})}));
  }else frame.dispatchEvent(new Event('error'));
  await until(()=>one('.video-cover-fallback[role=status]')&&!one('iframe'),'未切到播放器失败状态');
  await tick();
}
async function checkFocus(row,second){
  const focus=row.focus;
  let frame=second;
  if(provider==='RUTUBE'){
    focus.providerOwned=ownsFrame(frame);
    await failFrame(frame,true);
    focus.providerErrorTarget=currentFocus();
    focus.providerErrorToReload=document.activeElement===one('.video-reload');
    activate(one('.video-reload'));
    await until(()=>one('iframe')&&!one('.video-cover-fallback'),'提供方报错后没有重载');
    frame=one('iframe');
    await tick();
    assertLocalFrame(frame);
    focus.providerReloadToFrame=document.activeElement===frame;
    focus.providerSameSource=frame!==second&&!second.isConnected&&sourceFor(frame)===sourceFor(second);
  }
  // A real tab outside the player remains mounted across the failure. Focus
  // it without changing tabs, without inserting an input into the page.
  const tab=document.getElementById(view+'-tab');
  assert(tab?.getAttribute('aria-selected')==='true','未找到正在查看的版本标签');
  tab.focus({preventScroll:true});
  focus.movedToTab=document.activeElement===tab;
  await failFrame(frame,provider==='RUTUBE');
  focus.afterMoveTarget=currentFocus();
  focus.keptTab=document.activeElement===tab&&tab.isConnected;
  focus.singleReload=panelButtons('.video-reload')===1&&!one('.video-cover-retry')&&!one('.video-play');
  focus.problems=Object.entries(focus).filter(([,value])=>value===false).map(([name])=>name);
  focus.complete=true;
  focus.passed=focus.problems.length===0;
}
function panelButtons(selector){
  return document.querySelectorAll('#work-video-panel '+selector).length;
}
async function exercise(row){
  const data={mode:'live',groups:[group],members:[],works:[work],ratings:[]};
  const theme=workExperience(data,{work:work.id});
  assert(theme.slug===slug&&theme.className===sample.className&&videoId(work.url)===sample.videoId&&
    !!clip&&clip!=='Gz_yRl6703c'&&work.id!=='rec28ldfRTrLku'&&!/BILLIONAIRE/i.test(work.song),'样例身份不符');
  flushSync(()=>root.render(<PublicAccessProvider canEdit={false}><ImageRecoveryProvider>
    <div className={'work-experience '+theme.className} data-work-theme={theme.slug}>
      <MusicNavigation active="works" onNavigate={noop} onSearch={noop} canEdit={false}/>
      <main><div data-browse-content=""><WorkDetail work={work} initialView={view} data={data}
        onSaved={noop} onMember={noop} onBack={noop} onVersion={noop} onGroup={noop}/></div></main>
    </div>
  </ImageRecoveryProvider></PublicAccessProvider>));
  const panel=document.querySelector('#work-video-panel');
  assert(panel?.getAttribute('aria-labelledby')===view+'-tab','未进入所选视频版本');
  async function inspectState(state){
    row.point=state;
    const stage=one('.video-stage');
    stage.scrollIntoView({block:'center',behavior:'instant'});
    await document.fonts.ready;
    await tick();
    stage.scrollIntoView({block:'center',behavior:'instant'});
    row.theme??=readTheme(panel);
    const item=readStatus(panel,state,work.song);
    row.states.push(item);
    assert(!errors.length,errors[0]);
    if(inspect===state){row.paused=state;return true;}
    return false;
  }
  await until(()=>one('.video-cover-retry')&&attempts.length,'初次封面故障没有实际重试按钮');
  assert(attempts[0]&&(!sample.poster||view==='stage'||attempts[0]===sample.poster),'封面与作品身份不符');
  assert(!one('iframe')&&!one('.video-reload'),'封面错误触发了播放');
  row.poster=attempts[0];
  if(await inspectState('cover'))return;
  activate(one('.video-cover-retry'));
  await until(()=>attempts.length>=2&&one('.video-cover-fallback'),'重试后没有再次进入封面故障状态');
  assert(attempts.length===2&&attempts[0]===attempts[1]&&!one('iframe'),'重试封面更换了来源或误启播');
  row.coverRetry={attempts:attempts.length,sameSource:true,focusOnPlay:document.activeElement===one('.video-play')};
  if(await inspectState('again'))return;
  activate(one('.video-play'));
  await until(()=>one('iframe')&&one('.video-reload'),'播放器或重载入口未出现');
  const first=one('iframe');
  assertLocalFrame(first);
  row.focus={coverRetryToPlay:row.coverRetry.focusOnPlay,playToFrame:document.activeElement===first};
  if(provider==='RUTUBE'){
    if(!realtime){
      await until(()=>deadlines.size===1,'未安排 RUTUBE 原生等待提示');
      for(const [id,callback] of deadlines){deadlines.delete(id);callback();}
    }
    await until(()=>one('.video-start-notice[role=status]'),'等待提示未出现',realtime?11500:4500);
    if(await inspectState('waiting'))return;
  }else{
    assert(!deadlines.size&&!one('.video-start-notice[role=status]'),'此线路不应出现 RUTUBE 等待提示');
    assert(inspect!=='waiting','此线路没有 RUTUBE 等待状态');
  }
  // An iframe error event exercises the actual onErrorCapture. No fake
  // failure message, replacement buttons or simulated provider UI.
  row.focus.ownedBeforeError=ownsFrame(first);
  await failFrame(first);
  row.focus.errorTarget=currentFocus();
  row.focus.errorToReload=document.activeElement===one('.video-reload');
  assert(!one('.video-start-notice[role=status]'),'失败后仍保留等待提示');
  if(await inspectState('error'))return;
  activate(one('.video-reload'));
  await until(()=>one('iframe')&&!one('.video-cover-fallback'),'重载没有打开新的本机媒体框');
  const second=one('iframe');
  assertLocalFrame(second);
  row.focus.reloadTarget=currentFocus();
  row.focus.reloadToFrame=document.activeElement===second;
  assert(first!==second&&!first.isConnected&&second.src===first.src&&sourceFor(second)===sourceFor(first),'重载改变了原始播放目标');
  assert(!one('.video-start-notice[role=status]'),'重试残留旧等待提示');
  row.reload={sameSource:true,frames:document.querySelectorAll('iframe').length,oldRemoved:true};
  if(await inspectState('reload'))return;
  assert(!inspect||inspect==='focus','未知的停留点');
  assert(!errors.length,errors[0]);
  row.complete=true;
  // Keep focus failures outside the pre-existing visual denominator.
  try{await checkFocus(row,second);}
  catch(error){Object.assign(row.focus,{complete:false,passed:false,error:error.message});}
  if(inspect==='focus')row.paused='focus';
}
window.runPlayerStatus=async()=>{
  const row={slug,key:sample.key,view,workId:work.id,song:work.song,clip,provider,point:'open',
    width:innerWidth,clientWidth:document.documentElement.clientWidth,states:[],realtime,complete:false};
  try{await exercise(row);}
  catch(error){row.error=error.message;}
  return row;
};
if(window===window.top){
  window.runPlayerStatus().then(result=>{
    window.playerStatusResult=result;
    document.title=result.error??(result.paused||'完成')+' · '+work.song;
  });
}
