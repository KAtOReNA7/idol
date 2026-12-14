import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import '@/app/globals.css';
import {PublicAccessProvider} from '@/components/public-access';
import {ImageRecoveryProvider} from '@/components/reliable-image';
import {MusicNavigation} from '@/components/music-shell';
import {WorkDetail} from '@/components/catalog/work-detail';
import {workExperience} from '@/lib/idol/work-experience';
import '@/app/music-experience.css';
import '@/app/candidate-experience.css';
import '@/app/work-experience.css';
import '@/app/work-theme-tokens.css';
import {measure,checkOverlap} from './cover-geometry-measure.cjs';
import {contrast} from './player-status-measure.cjs';

if(location.protocol!=='http:'||location.hostname!=='127.0.0.1')throw Error('仅限本机验收');
const samples=JSON.parse(document.querySelector('#sample').textContent);
const noop=()=>{};
const root=createRoot(document.querySelector('#root'));
let attempts=0;
window.open=()=>{attempts++;return null;};
window.fetch=()=>{attempts++;return Promise.reject(Error('本机无数据接口'));};
for(const type of ['click','auxclick','submit','dragstart']){
  document.addEventListener(type,event=>{
    if(event.target.closest('a,button,form,img,video,input,textarea,select')){
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },true);
}
const assert=(value,message)=>{if(!value)throw Error(message);};
async function read(sample,version,result){
  const {work,group}=sample;
  const {view,asset,intent}=version;
  const data={mode:'live',groups:[group],members:[],works:[work],ratings:[]};
  const theme=workExperience(data,{work:work.id});
  assert(theme.slug===sample.slug&&theme.className===sample.className&&work.id!=='rec28ldfRTrLku'&&
    !/BILLIONAIRE/i.test(work.song)&&version.id!=='Gz_yRl6703c','作品或主题不符');
  const before=attempts;
  flushSync(()=>root.render(<PublicAccessProvider canEdit={false}><ImageRecoveryProvider>
    <div className={'work-experience '+theme.className} data-work-theme={theme.slug}>
      <MusicNavigation active="works" onNavigate={noop} onSearch={noop} canEdit={false}/>
      <main><div data-browse-content=""><WorkDetail key={work.id+view} work={work} initialView={view} data={data}
        onSaved={noop} onMember={noop} onBack={noop} onVersion={noop} onGroup={noop}/></div></main>
    </div>
  </ImageRecoveryProvider></PublicAccessProvider>));
  const panel=document.querySelector('#work-video-panel');
  assert(panel?.getAttribute('aria-labelledby')===view+'-tab','版本不符');
  const stage=panel.querySelector('.video-stage');
  const image=stage?.querySelector('img');
  assert(stage,'未找到视频区域');
  result.coverSrc=image?.getAttribute('data-src')||image?.getAttribute('src')||null;
  const issues=result.issues;
  if((asset.src??null)!==result.coverSrc)issues.push('wrong-cover');
  stage.scrollIntoView({block:'center',behavior:'instant'});
  if(image){
    try{await image.decode();}
    catch{issues.push('decode-failure');}
  }
  await document.fonts.ready;
  const buttons=[...panel.querySelectorAll('.video-play')].filter(button=>!button.closest('dialog'));
  const button=buttons[0];
  const wanted=intent==='embed'||intent==='external';
  result.actions=buttons.length;
  result.frames=document.querySelectorAll('iframe,video,audio').length;
  result.opens=attempts-before;
  result.unavailable=!!panel.querySelector('.video-unavailable');
  result.noStage=!!panel.querySelector('.stage-empty');
  const links=[...panel.querySelectorAll('a[href]')].filter(a=>a.origin!==location.origin);
  const caption=panel.querySelector('.video-caption a')?.getAttribute('href')??null;
  result.links={caption,other:links.filter(link=>!link.closest('.video-caption,.caption-help,.stage-supplements')).length,
    supplement:links.filter(link=>link.closest('.stage-supplements')).length,
    inPlayer:links.filter(link=>stage.contains(link)).length};
  if(caption!==version.caption||caption&&caption!==version.source)issues.push('source-link');
  if(button?.dataset.provider&&button.dataset.provider!==version.provider)issues.push('provider');
  if(result.actions!==Number(wanted))issues.push('action-count');
  if(result.frames||result.opens||result.links.inPlayer)issues.push('unexpected-media');
  if(result.noStage!==(intent==='no-stage')||result.unavailable!==(intent==='unavailable'))issues.push('action-policy');
  if(button){
    // Keep both the visible control and image in the viewport where possible.
    const a=stage.getBoundingClientRect(),b=button.getBoundingClientRect();
    if(b.bottom>innerHeight||b.top<0){
      const center=(Math.min(a.top,b.top)+Math.max(a.bottom,b.bottom))/2;
      window.scrollBy({top:center-innerHeight/2,behavior:'instant'});
    }
  }
  result.clientWidth=document.documentElement.clientWidth;
  Object.assign(result,measure(panel,stage,image,button,asset.sourceCrop));
  checkOverlap(result);
  if(result.button){
    result.button.paint=contrast(button.querySelector('span')||button);
    if(!result.button.paint.pass)issues.push(result.button.paint.manual?'check-play-color':'play-contrast');
    if(!result.button.painted)issues.push('check-unpainted-control');
    if(!result.button.clickable)issues.push('missed-center');
    if(!result.button.keyboard)issues.push('not-focusable');
    if(!result.button.name)issues.push('missing-name');
    if(!result.button.at24)issues.push('small-target');
  }
  if(!result.noStage&&!result.image?.area)issues.push('no-image');
  if(result.image&&(result.image.width!==asset.width||result.image.height!==asset.height))issues.push('image-size');
  if(result.overflow)issues.push('horizontal-overflow');
}
window.readCoverGeometry=async(workId,view)=>{
  const sample=samples.find(s=>s.work.id===workId);
  const version=sample?.versions.find(v=>v.view===view);
  assert(version,'无此公开样例');
  const row={workId,view,width:innerWidth,issues:[]};
  try{await read(sample,version,row);}
  catch(error){row.error=error.message;row.issues.push('incomplete');}
  return row;
};
