import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {PublicAccessProvider} from '@/components/public-access';
import {ImageRecoveryProvider} from '@/components/reliable-image';
import {WorkDetail} from '@/components/catalog/work-detail';
import {applyReviewedWorkMetadata} from '@/lib/idol/reviewed-work-metadata';
import {youtubeEmbedUrl} from '@/lib/idol/stage-source';
import {sourceFor} from './player-status-media.cjs';

if(location.protocol!=='http:'||location.hostname!=='127.0.0.1')throw Error('仅限本机验收');
const samples=JSON.parse(document.querySelector('#samples').textContent);
const manual=samples.length===1&&new URLSearchParams(location.search).has('manual');
const root=createRoot(document.querySelector('#root'));
const editor=document.querySelector('#focus-probe');
const output=document.querySelector('#results');
const report={status:'running',runs:[]};
const noop=()=>{};
const assert=(ok,reason)=>{if(!ok)throw Error(reason);};
const tick=()=>new Promise(resolve=>setTimeout(resolve,16));
async function until(check,reason){
  const end=performance.now()+4000;
  while(!check()){
    assert(performance.now()<end,reason);
    await tick();
  }
}
window.open=()=>null;
window.fetch=()=>Promise.reject(Error('本机验证无数据接口'));
for(const type of ['click','auxclick','submit']){
  document.addEventListener(type,event=>{
    if(type==='click'&&event.target.closest('button[aria-haspopup="dialog"],dialog button,#focus-probe'))return;
    if(event.target.closest('a,button,form,input,textarea,select')){
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },true);
}
const theme=document.createElement('link');
theme.rel='stylesheet';
document.head.append(theme);
async function exercise(sample,row){
  const {view,group,alternative}=sample;
  const work=applyReviewedWorkMetadata(sample.work);
  const data={mode:'live',groups:[group],members:[],works:[work],ratings:[]};
  theme.href=sample.css;
  await until(()=>theme.sheet?.href===theme.href,'团体样式未载入');
  flushSync(()=>root.render(<PublicAccessProvider canEdit={false}><ImageRecoveryProvider>
    <main className={'work-experience '+sample.className} data-work-theme={sample.slug}>
      <WorkDetail key={work.id} work={work} initialView={view} data={data} onSaved={noop}
        onMember={noop} onVersion={noop} onBack={noop} onGroup={noop}/>
    </main>
  </ImageRecoveryProvider></PublicAccessProvider>));
  const dialog=document.querySelector('dialog.alternative-viewer');
  const trigger=dialog?.previousElementSibling;
  assert(document.querySelectorAll('dialog').length===1&&trigger?.matches('button[aria-haspopup="dialog"]'),'需唯一补充观看入口');
  assert(!document.querySelector('#root :is(input,textarea,form,iframe,audio,video)'),'页面载入了编辑器或媒体');
  const close=dialog.querySelector('.alternative-viewer-header button');
  const frame=()=>dialog.querySelector('iframe');
  const focus=node=>{node.focus({preventScroll:true});assert(document.activeElement===node,'目标无法获得焦点');};
  const open=()=>{focus(trigger);trigger.click();};
  const checkFrame=()=>{
    const node=frame();
    assert(dialog.open&&node&&document.querySelectorAll('iframe').length===1,'播放器未打开或出现多个实例');
    const url=new URL(node.src);
    assert(url.origin===location.origin&&url.pathname==='/__player/blank'&&sourceFor(node)===youtubeEmbedUrl(alternative),'片源不匹配或未隔离');
    return node;
  };
  trigger.scrollIntoView({block:'center',behavior:'instant'});
  row.trigger=trigger.getAttribute('aria-label');
  if(manual){focus(trigger);return;}
  // Observe native events. Neither showModal() nor close() is patched.
  const closes=[];
  dialog.addEventListener('close',event=>closes.push({trusted:event.isTrusted,open:dialog.open,frame:!!frame()}));
  row.closes=closes;
  open();
  await until(frame,'未打开补充视频');
  const first=checkFrame();
  assert(typeof dialog.requestClose==='function','当前内置浏览器不支持原生 requestClose');
  let vetoed=false;
  dialog.addEventListener('cancel',event=>{event.preventDefault();vetoed=event.defaultPrevented;},{once:true});
  dialog.requestClose();
  await tick();
  assert(vetoed&&checkFrame()===first&&!closes.length,'取消被拦截仍关闭了窗口');
  row.veto=true;

  focus(close);
  close.click();
  await until(()=>closes.length===1,'按钮关闭后未收到原生 close');
  assert(!closes[0].open&&!closes[0].frame&&!frame()&&document.activeElement===trigger,'关闭未立即卸载或未回焦');
  row.buttonClose=true;
  open();
  await until(frame,'再次打开失败');
  let previous=checkFrame();
  for(const failed of [false,true]){
    if(failed){
      previous.dispatchEvent(new Event('error'));
      await until(()=>!frame()&&dialog.querySelector('[role=status]'),'未进入播放器失败状态');
    }
    const count=closes.length;
    if(failed)dialog.close();else dialog.requestClose();
    assert(!dialog.open&&closes.length===count,'关闭和通知没有分离');
    open();
    await until(()=>closes.length>count&&frame()&&frame()!==previous,'重开未替换播放器或旧通知破坏新窗口');
    await tick();
    assert(!previous.isConnected&&closes[count].open&&!dialog.querySelector('[role=status]')&&
      dialog.contains(document.activeElement),'旧故障或旧焦点留在新窗口');
    previous=checkFrame();
    row[failed?'reopenedAfterFailure':'reopenedWhilePlaying']=true;
  }
  const count=closes.length;
  dialog.close();
  focus(editor);
  assert(closes.length===count,'输入框未能在通知前获得焦点');
  await until(()=>closes.length>count&&!frame(),'程序关闭后未卸载');
  await tick();
  assert(document.activeElement===editor,'迟到的关闭通知抢走输入焦点');
  assert(closes.length===4&&closes.every(event=>event.trusted),'原生关闭通知的数量或来源不符');
  row.keptEditor=true;
  row.passed=true;
}
for(const sample of samples){
  const row={view:sample.view,workId:sample.work.id,song:sample.work.song,
    primary:sample.view==='mv'?sample.videoId:sample.work.stage.videoId,alternative:sample.alternative};
  report.runs.push(row);
  try{await exercise(sample,row);}
  catch(error){row.error=error.message;}
  finally{if(!manual)flushSync(()=>root.render(null));}
}
report.status=report.runs.some(row=>row.error)?'failed':manual?'manual':'passed';
document.title=report.status+' · 补充观看';
output.textContent=JSON.stringify(report);
