import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import '@/app/globals.css';
import {PublicAccessProvider} from '@/components/public-access';
import {ImageRecoveryProvider} from '@/components/reliable-image';
import {WorkDetail} from '@/components/catalog/work-detail';
import {workExperience} from '@/lib/idol/work-experience';
import {memberDisplayName} from '@/lib/idol/member-display-name';
import {videoId,hasConflictingVideoIds} from '@/lib/idol/values';
import '@/app/music-experience.css';
import '@/app/candidate-experience.css';
import '@/app/work-experience.css';
import '@/app/work-theme-tokens.css';
import {scoreFields,targetSize} from './score-recovery-measure.cjs';

if(location.protocol!=='http:'||location.hostname!=='127.0.0.1')throw Error('仅限本机验收');
const root=createRoot(document.querySelector('#root'));
const localFetch=window.fetch.bind(window);
const entry=location.pathname.slice(1);
const params=new URLSearchParams(location.search);
const scenario=params.get('scenario');
const pause=params.get('pause');
const reverse=params.get('reverse')==='1';
const key=(reverse?'reverse-':'')+[entry,scenario,params.get('width')].join('-');
const one=(selector,node=document)=>node?.querySelector(selector);
const all=(selector,node=document)=>[...node.querySelectorAll(selector)];
const noop=()=>{};
const assert=(ok,message)=>{if(!ok)throw Error(message);};
const tick=()=>new Promise(done=>setTimeout(done,0));
const errors=[];
window.addEventListener('error',()=>errors.push('页面运行错误'));
window.addEventListener('unhandledrejection',()=>errors.push('异步错误'));
async function until(check,message){
  const end=performance.now()+6000;
  while(!check()){
    assert(!errors.length,errors[0]);
    assert(performance.now()<end,message);
    await new Promise(done=>setTimeout(done,16));
  }
}
async function change(control,value){
  assert(control&&!control.matches(':disabled'),'控件无法输入');
  control.focus({preventScroll:true});
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control),'value').set.call(control,value);
  control.dispatchEvent(new Event(control.localName==='select'?'change':'input',{bubbles:true}));
  control.blur();
  await tick();
}
const touch=node=>({name:node.getAttribute('aria-label')||node.textContent.trim(),...targetSize(node.getBoundingClientRect())});
const fields=editor=>all('input[type="number"]',editor);
const submit=editor=>one('.editor-actions button.primary',editor);
const retry=editor=>all('button',editor).find(button=>button.textContent.trim()==='核对上次保存');
const restore=editor=>all('button',editor).find(button=>button.textContent.trim()==='还原成员评分');
function measure(row,point,editor){
  editor.scrollIntoView({block:'center',behavior:'instant'});
  const viewport=document.documentElement;
  const card=editor.closest('.cast-card,.public-recognition-grid li,[data-original-mv-score]');
  row.layout[point]={inputs:scoreFields(editor),buttons:all('button',editor).map(touch),
    targets:fields(editor).map(touch),editorWidth:editor.getBoundingClientRect().width,
    cardWidth:card?.getBoundingClientRect().width,pageWidth:viewport.scrollWidth,clientWidth:viewport.clientWidth,
    overflow:viewport.scrollWidth>viewport.clientWidth+1||editor.scrollWidth>editor.clientWidth+1};
}
// No links, playback or general editing. All app requests must come from the
// actual editors. The fixture transport only initializes or reads the journal.
for(const name of ['click','auxclick','submit']){
  document.addEventListener(name,event=>{
    const control=event.target.closest?.('a,button,form,video,input,textarea,select');
    if(!control)return;
    if(name==='click'&&!control.matches('a,video,form')&&
      control.closest('.mv-photo-score,.personal-mv-picker,[data-original-mv-score]'))return;
    event.preventDefault();
    event.stopImmediatePropagation();
  },true);
}
function local(url,init={}){
  const headers=new Headers(init.headers);
  headers.set('X-MV-Draft',key);
  return localFetch(url,{...init,headers,credentials:'omit',mode:'same-origin',redirect:'error',cache:'no-store'});
}
async function read(start=false){
  const response=await local(start?'/draft/start':'/draft/state',start?{
    method:'POST',headers:{'Content-Type':'application/json'},body:'{}',
  }:{});
  assert(response.ok,'本机模拟记录不可用 '+response.status);
  return response.json();
}

async function run(row){
  const initial=await read(true);
  const {memberId,ratingId,workId,videoId:a,endpoint}=initial;
  const personal=!ratingId,roster=entry==='roster',pending=scenario!=='draft';
  const ordinary=entry==='card'||reverse;
  const saving=reverse&&scenario==='saving';
  const other=reverse?initial.credit?.videoId:'BBBBBBBBBBB';
  let catalog=initial.catalog;
  const member=catalog.members.find(item=>item.id===memberId);
  const name=memberDisplayName(member);
  const scope=catalog.personalMvRatings?.scope;
  const original=catalog.works[0].url;
  const urls={original,conflict:original+'&v='+other,empty:'',other:'https://www.youtube.com/watch?v='+other,back:original};
  if(reverse){
    urls.credit=initial.credit?.url;
    assert(entry==='native'&&ratingId&&a==='BBBBBBBBBBB'&&other&&videoId(urls.credit)===other,'反向切换的初始视频或署名不匹配');
    row.creditVideo=other;
  }
  assert(a!==other&&videoId(original)===a&&!videoId(urls.conflict)&&hasConflictingVideoIds(urls.conflict)&&
    !videoId(urls.empty)&&videoId(urls.other)===other,'测试视频身份错误');
  assert(initial.entry===entry&&initial.scenario===scenario&&initial.attempts===0&&initial.writes===0,'测试范围不一致');
  Object.assign(row,{workId,videoId:a,memberId,name,slug:initial.slug,song:catalog.works[0].song});
  const reads=new Set(['/api/records?table=works&id='+workId]);
  if(ratingId)reads.add('/api/records?table=ratings&id='+ratingId);
  const requests=[];
  let resumeDelivery;
  window.fetch=(url,init={})=>{
    if((init.method??'GET')==='GET'&&reads.has(url))return local(url,init);
    if(init.method==='POST'&&url===endpoint){
      requests.push(init.body);
      const response=local(url,init);
      // The store really commits. Only delivery to the mounted editor waits
      // until both catalog renders have completed, without a timing race.
      if(saving&&requests.length===1)return response.then(reply=>{
        if(!reply.ok)return reply;
        return new Promise(resolve=>{resumeDelivery=()=>resolve(reply);});
      });
      return response;
    }
    errors.push('出现范围外请求');
    return Promise.reject(Error(errors.at(-1)));
  };
  let mode='original',confirmed=0,refreshed=false;
  async function onSaved(){
    confirmed++;
    catalog=(await read()).catalog;
    render(mode);
    refreshed=true;
  }
  function render(next){
    mode=next;
    // Changing only works[0].url preserves member relations, editable scope,
    // stable work ID, editor key and the mounted WorkDetail instance.
    const work={...catalog.works[0],url:urls[next]};
    const data={...catalog,works:[work]};
    const theme=workExperience(data,{work:work.id});
    assert(theme.slug===initial.slug&&work.id===workId&&data.personalMvRatings?.scope===scope,'目录或身份发生变化');
    flushSync(()=>root.render(<PublicAccessProvider canEdit><ImageRecoveryProvider>
      <div className={'work-experience '+theme.className} data-work-theme={theme.slug}>
        <main><div data-browse-content=""><WorkDetail key={work.id} work={work} data={data}
          onSaved={onSaved} onMember={noop} onBack={noop} onVersion={noop} onGroup={noop}/></div></main>
      </div>
    </ImageRecoveryProvider></PublicAccessProvider>));
    assert(one('.detail')?.dataset.workId===workId&&one('.detail h1')?.textContent===row.song,'作品身份改变');
    assert(!!one('.video-stage.video-missing')===['conflict','empty'].includes(next),'视频缺失状态不匹配');
    assert(!one('iframe,video'),'测试不得启播');
  }
  const creditSelector='.public-recognition-grid [data-photo-member="'+memberId+'"]';
  const selector=roster?'.personal-roster-card[data-roster-score-member="'+memberId+'"]':
    ordinary?'.cast-card[data-native-score-record="'+ratingId+'"][data-photo-member="'+memberId+'"]':creditSelector;
  const form=()=>one(personal?'.personal-score-form':'.editor.compact',one(selector));
  async function open(first){
    if(roster&&!one(selector)){
      const picker=one('.personal-mv-picker select');
      assert(picker&&[...picker.options].some(option=>option.value===memberId),'名册中没有该成员');
      if(first)row.picker=touch(picker);
      await change(picker,memberId);
    }
    const card=one(selector);
    assert(card,'找不到本人照片卡');
    const slot=ordinary?one('.mv-photo-score',card):
      one('[data-score-member="'+memberId+'"][data-score-kind="'+(personal?'personal':'native')+'"]',card);
    assert(slot,'成员与入口类型不一致');
    if(first){
      const button=one(ordinary?'button.editor-open':'button.credit-score-action',slot);
      const photo=one(roster||reverse?'.photo':'.mv-identity-frame',card);
      assert(button&&photo?.nextElementSibling?.contains(button),'入口不在本人照片正下方');
      assert(one('img',photo)?.getAttribute('src')===initial.photo,'评分卡照片身份不一致');
      button.scrollIntoView({block:'center',behavior:'instant'});
      await document.fonts.ready;
      row.entryTarget=touch(button);
      const rect=button.getBoundingClientRect(),image=photo.getBoundingClientRect();
      row.belowPhoto=rect.top>=image.bottom-1&&Math.min(rect.right,image.right)>Math.max(rect.left,image.left);
    }
    if(!form())one('button.editor-open,button.credit-score-action',slot)?.click();
    await until(()=>form()&&fields(form()).length===2,'未能展开本人的两个评分输入框');
    return form();
  }
  const isPaused=point=>{if(pause!==point)return false;row.paused=point;return true;};
  const exact=editor=>{
    const inputs=fields(editor);
    assert(inputs.length===2&&inputs[0].value==='0'&&inputs[1].value==='8.4','原始 0 分或造型分丢失');
    if(!personal)assert(one('textarea[aria-label="记忆点"]',editor)?.value==='本机核对','记忆点丢失');
    return inputs;
  };
  render('original');
  await until(()=>one('.work-aside .editor textarea'),'作品评分记录未就绪');
  if(reverse)assert(!one(creditSelector),'普通历史卡已匹配到公开署名');
  const editor=await open(true);
  const [score,style]=fields(editor);
  assert(!score.value&&!style.value,'初始评分不为空');
  if(personal)assert(fields(editor).every(input=>input.placeholder==='未评分'),'缺少未评分占位');
  await document.fonts.ready;
  measure(row,'initial',editor);
  if(isPaused('initial'))return;
  await change(score,'10.0');
  await change(style,'8.4');
  assert(score.valueAsNumber===10&&style.value==='8.4'&&(!personal||score.value==='10.0'),'10.0 或 8.4 未正常输入');
  measure(row,'ten',editor);
  if(isPaused('ten'))return;
  await change(score,'0');
  if(!personal)await change(one('textarea[aria-label="记忆点"]',editor),'本机核对');
  exact(editor);
  assert(editor.dataset.dirty==='true'&&submit(editor)&&!submit(editor).disabled,'0 分未生效');
  measure(row,'zero',editor);
  if(isPaused('zero'))return;
  if(pending){
    if(saving)row.confirmTarget=touch(submit(editor));
    submit(editor).click();
    if(saving)await until(()=>resumeDelivery&&editor.dataset.navigationBlocked==='true','未能暂缓保存回执');
    else await until(()=>retry(editor)&&!retry(editor).disabled,'受理后丢失回执，核对入口未出现');
    const state=await read();
    assert(state.lost===!saving&&state.writes===1&&state.requests===1&&state.attempts===1&&!confirmed,'首次保存状态不一致');
  }
  for(const next of reverse?['credit']:['conflict','empty','other']){
    row.point=next;
    render(next);
    await tick();
    const drafts=all('.editor[data-dirty="true"],.editor[data-navigation-blocked="true"]');
    assert(drafts.length===1,'草稿丢失或重复');
    const active=drafts[0];
    assert(active.getBoundingClientRect().height>0,'原编辑器不可见');
    const group=active.closest('[data-original-mv-score]');
    if(personal){
      assert(group?.dataset.originalMvScore===a&&group.textContent.includes('原 MV 的成员评分')&&
        group.textContent.includes(name),'恢复区未标明原 MV 或本人');
      assert(!all('.personal-score-form').some(node=>node!==active&&fields(node).some(input=>input.value!=='')),'原评分误出现在其他个人卡');
    }else assert(active.closest('[data-native-score-record]')?.dataset.nativeScoreRecord===ratingId,'原编辑器未留在本人历史卡');
    assert(exact(active).every(input=>input.matches(':disabled')),'换片后原评分仍可编辑');
    if(saving)assert(active.dataset.navigationBlocked==='true'&&submit(active)?.disabled&&!retry(active)&&!restore(active),'保存中仍可操作');
    else if(pending)assert(active.dataset.navigationBlocked==='true'&&retry(active)&&!retry(active).disabled,'原请求待核对状态丢失');
    else {
      const action=restore(group??active);
      assert(action&&!action.disabled,'缺少原评分还原入口');
      assert(!submit(active)||submit(active).matches(':disabled')||submit(active)===action,'换片后仍可提交原分数');
    }
    if(reverse){
      const card=one(selector);
      const credit=one(creditSelector);
      const photo=one('.mv-identity-frame',credit);
      const button=one('[data-score-kind="native"][data-score-member="'+memberId+'"][data-score-record="'+ratingId+'"] button.credit-score-action',credit);
      assert(active===editor&&form()===editor&&card===editor.closest('.cast-card'),'恢复署名后更换了历史表单');
      assert(button&&!button.disabled&&photo?.nextElementSibling?.contains(button)&&
        one('img',photo)?.getAttribute('src')===initial.credit.photo,'缺少对应署名照下的本人入口');
      const focus=saving?card:pending?retry(editor):restore(editor);
      button.scrollIntoView({block:'center',behavior:'instant'});
      button.focus({preventScroll:true});
      row.creditTarget=touch(button);
      button.click();
      await tick();
      assert(document.activeElement===focus,'署名入口未定位到原历史卡的可用操作');
      assert(form()===editor&&all('.cast-section .editor').length===1&&exact(editor).every(input=>input.disabled),
        '署名入口重复展开表单或解锁了原评分');
      row.focus=saving?'card':pending?'retry':'restore';
    }
    const state=await read();
    assert(requests.length===Number(pending)&&state.requests===Number(pending)&&!confirmed,'换片自动提交或确认了原请求');
    row.transitions.push({point:next,requests:state.requests,writes:state.writes,locked:true,
      original:group?.dataset.originalMvScore,action:saving?undefined:touch(pending?retry(active):restore(group??active))});
    measure(row,next,active);
    if(isPaused(next))return;
  }
  const verifyAtB=scenario==='retryB';
  if(!verifyAtB){
    row.point='back';
    render('back');
    await tick();
    assert(form()&&!one('[data-original-mv-score]'),'回到原视频后编辑器或入口未还原');
    if(reverse)assert(!one(creditSelector)&&form()===editor&&all('.cast-section .editor').length===1,'返回后未保留唯一历史表单');
    assert(exact(form()).every(input=>input.matches(':disabled')===pending),'返回后输入锁定状态错误');
    measure(row,'back',form());
    if(isPaused('back'))return;
  }
  row.point=verifyAtB?'confirmB':'confirmA';
  if(saving){
    assert(editor.dataset.navigationBlocked==='true'&&submit(editor)?.disabled&&!retry(editor),'原保存请求提前解锁');
    resumeDelivery();
  }else{
    const target=verifyAtB?one('.editor[data-navigation-blocked="true"]'):form();
    const confirm=pending?retry(target):submit(target);
    assert(confirm&&!confirm.matches(':disabled'),'不能继续原保存');
    row.confirmTarget=touch(confirm);
    confirm.click();
  }
  await until(()=>refreshed,'未收到完整回执或页面未读回');
  await tick();
  assert(!one('[data-navigation-blocked="true"],[data-dirty="true"]'),'确认后仍有待核对请求或未保存修改');
  const final=await read();
  const count=pending&&!saving?2:1;
  assert(confirmed===1&&requests.length===count&&new Set(requests).size===1&&
    final.attempts===count&&final.writes===1&&final.requests===count&&final.identical,'重试改变了请求或出现重复写入');
  const body=JSON.parse(requests[0]);
  const saved=personal?final.catalog.personalMvRatings.entries:final.catalog.ratings.filter(item=>item.score!==null||item.stylingScore!==null);
  assert(saved.length===1&&saved[0].score===0&&saved[0].stylingScore===8.4,'实际保存的成员评分错误');
  if(personal){
    assert(body.videoId===a&&body.scope===scope&&body.memberId===memberId&&body.workId===workId&&
      saved[0].videoId===a&&saved[0].memberId===memberId&&saved[0].workId===workId&&saved[0].revision===1,
      '个人评分写错视频、成员或手帐');
    if(verifyAtB)assert(!one('[data-original-mv-score],.mv-inline-summary'),'核对 A 后 B 上出现原评分');
  }else assert(body.mvVideoId===a&&body.recordId===ratingId&&saved[0].id===ratingId&&
    saved[0].memberIds[0]===memberId&&saved[0].workIds[0]===workId&&saved[0].memory==='本机核对','原生评分写错记录');
  if(verifyAtB)render('back');
  row.point='readback';
  const returned=await open(false);
  exact(returned);
  assert(!submit(returned)||submit(returned).disabled,'已确认的原提交仍可重复操作');
  if(personal)assert(one('.mv-inline-summary',one(selector))?.textContent==='表现 0 · 造型 8.4','本人卡片未回填 0 分');
  assert(!errors.length,errors[0]);
  Object.assign(row,{requests:count,writes:final.writes,confirmed,identical:final.identical,
    targetVideo:personal?body.videoId:body.mvVideoId,readback:[0,8.4],passed:true});
}

window.runDraft=async()=>{
  const row={entry,scenario,width:innerWidth,clientWidth:document.documentElement.clientWidth,
    passed:false,point:'open',transitions:[],layout:{}};
  if(reverse)row.reverse=true;
  try{await run(row);}
  catch(error){row.error=error.message;row.errors=errors;}
  return row;
};
