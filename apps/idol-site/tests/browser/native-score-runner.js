// Read and reset only the isolated batch partition. A score can be submitted
// exclusively via the actual editor in the rendered work page.
if(location.protocol!=='http:'||location.hostname!=='127.0.0.1')throw Error('仅供本机验收');
const params=new URLSearchParams(location.search);
const width=Number(params.get('width')||390);
const cases=[
  ['stayc','recvxyH5pzZo3m','gMe1c4UegBY','recvxyICzHiov0',6,{score:0}],
  ['itzy','recvxyOz5XDQVh','fE2h3lGlOsk','recvxyICzHbJGN',5,{score:8.5,stylingScore:9.1}],
  ['lesserafim','recvxyOz5XnR7U','pyf8cbqyfPs','recvxyICzHKBAo',5,{score:7.6,stylingScore:8.8}],
  ['xg','recvxDMFHNx0Zj','5sT20edl02I','recvxDM2kSglhG',7,{score:0}],
  ['kissoflife','rec28ldfRTrBpe','IajeQM00yfE','rec28ldbniBaWW',4,{score:8.2,stylingScore:9.3,note:'本机验收 · 原版副歌'}],
  ['udtt','rec28ldfRTrPxZ','aKRY80dEkJw','recvxAPQCFRlmM',4,{score:6.5,stylingScore:7.5}],
].filter(([slug])=>!params.has('group')||params.get('group')===slug);
const status=document.querySelector('output'),results=document.querySelector('#results');
const check=(ok,message)=>{if(!ok)throw Error(message);};
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const formatScore=n=>n===null?'未评分':n.toFixed(1);
async function until(read,description){
  const end=performance.now()+12000;
  do{
    const value=read();
    if(value)return value;
    await delay(30);
  }while(performance.now()<end);
  throw Error(description);
}
async function fixture(slug,action='state'){
  const init={credentials:'omit',mode:'same-origin',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000),
    headers:{'X-Score-Fixture':slug+'-'+width}};
  if(action!=='state'){
    init.method='POST';init.body='{}';init.headers['content-type']='application/json';
  }
  const response=await fetch('/score/'+action,init);
  check(response.ok,'本机验收服务不可用 '+action+' '+response.status);
  return response.json();
}
async function open(slug,guest=false){
  const frame=document.createElement('iframe');
  frame.title=slug+' 评分';frame.width=width;frame.height=980;
  frame.sandbox='allow-scripts allow-same-origin';
  frame.src='/'+slug+(guest?'?guest':'?batch='+width);
  document.querySelector('section').replaceChildren(frame);
  const doc=await until(()=>{
    const d=frame.contentDocument;
    check(!d?.querySelector('[data-test-error]'),'本机评分页面执行错误');
    return d?.querySelector('.cast-card .mv-identity-frame')?.clientWidth&&d;
  },'页面未显示成员');
  await doc.fonts.ready;
  check(doc.defaultView.innerWidth===width,'页面宽度不符');
  return doc;
}
function fill(input,value){
  const win=input.ownerDocument.defaultView;
  const prototype=input.matches('textarea')?win.HTMLTextAreaElement.prototype:win.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype,'value').set.call(input,String(value));
  input.dispatchEvent(new win.Event('input',{bubbles:true}));
}
const cardFor=(doc,id)=>doc.querySelector('.cast-card[data-photo-member="'+id+'"]');
const editorFields=editor=>{
  const [score,stylingScore]=editor.querySelectorAll('input[type=number]');
  const [memory,note]=editor.querySelectorAll('textarea');
  return {score,stylingScore,memory,note};
};
const inputMatches=(editor,values)=>Object.entries(editorFields(editor)).every(([key,control])=>control&&control.value===String(values[key]??''));
const renderedScore=(card,values)=>[...card.querySelectorAll('.cast-scores b')].map(b=>b.textContent.trim()).join('|')===
  [formatScore(values.score),formatScore(values.stylingScore)].join('|');
const visible=node=>node?.getBoundingClientRect().height>0&&!node.closest('[hidden],[inert]');
function reachable(control){
  control.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
  const rect=control.getBoundingClientRect();
  const hit=control.ownerDocument.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2);
  return hit&&control.contains(hit);
}
function measure(row,doc,card,phase){
  const page=doc.documentElement;
  const editor=card.querySelector('.editor');
  const rect=card.getBoundingClientRect();
  const outside=[...(editor?.querySelectorAll('input,textarea,button')||[])].some(node=>{
    const area=node.getBoundingClientRect();
    return area.left<rect.left-1||area.right>rect.right+1;
  });
  const button=card.querySelector('.editor-actions button,.editor-open');
  const stats={phase,viewport:page.clientWidth,overflow:page.scrollWidth-page.clientWidth,card:rect.width,
    editor:editor?.getBoundingClientRect().width,buttonHeight:button?.getBoundingClientRect().height,outside};
  row.measurements.push(stats);
  if(stats.overflow>1||outside)row.layout.push(phase+' 横向溢出');
}
async function expand(card){
  const button=card.querySelector('.mv-photo-score .editor-open');
  check(visible(button),'本人评分按钮未显示');
  button.scrollIntoView({block:'center',behavior:'instant'});button.click();
  return until(()=>{
    const editor=card.querySelector('.mv-photo-score .editor');
    return editor?.querySelector('textarea')&&editor;
  },'表单未打开或读取失败');
}
async function verify([slug,workId,videoId,memberId,count,patch],row){
  await fixture(slug,'reset');
  const initial=await fixture(slug);
  const {catalog,portraits}=initial,[work]=catalog.works;
  const expected={score:null,stylingScore:null,memory:'',note:'',...patch};
  const target=catalog.ratings.find(r=>r.memberIds[0]===memberId);
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  check(work.id===workId&&work.url.endsWith('v='+videoId)&&initial.videoId===videoId&&
    portraits.length===count&&catalog.ratings.length===count&&!initial.attempts&&!initial.writes.length,'作品、视频或初值错误');
  const doc=await open(slug);
  check(doc.querySelector('.detail')?.dataset.workId===workId&&
    doc.querySelector('.music-work-title h1')?.textContent===work.song,'页内作品与片名不符');
  const cards=doc.querySelectorAll('.cast-card[data-photo-member]');
  check(cards.length===count,'成员数量不符');
  for(const {memberId:id,name,src} of portraits){
    const card=cardFor(doc,id);
    const rating=catalog.ratings.find(r=>r.id===card?.dataset.nativeScoreRecord);
    check(same(rating?.memberIds,[id])&&same(rating.workIds,[workId]),name+' 记录未绑定本人与本作');
    const photo=card.querySelector('.mv-identity-frame');
    photo.scrollIntoView({block:'center',behavior:'instant'});
    const img=await until(()=>{
      const image=photo.querySelector('img');return image?.complete&&image.naturalWidth&&image;
    },name+' 照片读取失败');
    check(img.currentSrc===new URL(src,location.origin).href&&card.querySelector('.member-display-name')?.textContent===name,
      name+' 照片或署名不符');
    const button=card.querySelector('.mv-photo-score .editor-open');
    check(visible(button)&&button.getAttribute('aria-label')?.includes(name)&&photo.nextElementSibling?.contains(button),
      name+' 评分按钮没有紧跟本人照片');
    const a=photo.getBoundingClientRect(),b=button.getBoundingClientRect();
    if(b.top<a.bottom-1||Math.min(a.right,b.right)<=Math.max(a.left,b.left))row.layout.push(name+' 入口位置不符');
    if(!reachable(button))row.layout.push(name+' 入口被遮挡');
    row.cards++;
  }
  const card=cardFor(doc,memberId);
  measure(row,doc,card,'展开前');
  const editor=await expand(card);
  check(inputMatches(editor,{}),'已有非空输入');
  measure(row,doc,card,'展开后');
  const fields=editorFields(editor);
  for(const [key,value] of Object.entries(patch)){
    if(!reachable(fields[key]))row.layout.push(key+' 输入框被遮挡');
    fill(fields[key],value);
  }
  const save=await until(()=>editor.querySelector('.editor-actions button:not(:disabled)'),'没有可用的保存按钮');
  check(inputMatches(editor,expected),'输入未完整保留');
  if(slug==='itzy'){
    doc.querySelector('#stage-tab').click();
    await until(()=>doc.querySelector('.detail.stage-view .stage-overall-note')&&!visible(editor),'舞台仍显示成员表单');
    check(doc.querySelector('.stage-source')?.textContent.includes('ITZY')&&
      doc.querySelector('.stage-editor input')?.value===''&&!doc.querySelector('iframe,video'),'舞台串入 MV 数据或开始播放');
    doc.querySelector('#mv-tab').click();
    await until(()=>visible(editor)&&inputMatches(editor,expected)&&!save.disabled,'返回 MV 后草稿未保留');
    row.stageReturn=true;
  }
  if(slug==='lesserafim')await fixture(slug,'fail');
  if(!reachable(save))row.layout.push('保存按钮被遮挡');
  save.click();
  if(slug==='lesserafim'){
    await until(()=>!save.disabled&&save.textContent.includes('核对上次保存'),'未出现重试入口');
    const interim=await fixture(slug);
    check(interim.attempts===1&&interim.writes.length===0&&same(interim.catalog.ratings,catalog.ratings)&&
      inputMatches(editor,expected)&&Object.values(fields).every(field=>field.disabled)&&
      editor.dataset.navigationBlocked==='true','失败后已写入、丢失或允许误改草稿');
    measure(row,doc,card,'保存失败');
    if(!reachable(save))row.layout.push('重试按钮被遮挡');
    row.rolledBack=true;save.click();
  }
  await until(()=>editor.querySelector('.save-message')?.textContent.includes('已保存')&&
    !editor.hasAttribute('data-dirty')&&renderedScore(card,expected),'未显示已保存状态及本人成绩');
  const after=await fixture(slug);
  check(after.writes.length===1&&after.writes[0].recordId===target.id&&after.sameOperation&&
    after.attempts===(slug==='lesserafim'?2:1),'保存次数、日志归属或重试标识错误');
  const expectedRows=catalog.ratings.map(r=>r.id===target.id?{...r,...expected}:r);
  check(same(after.catalog.ratings,expectedRows)&&same(after.catalog.works,catalog.works),'其他成员、作品或原记录内容发生变化');
  Object.assign(row,{attempts:after.attempts,writes:after.writes.length,otherMembersUnchanged:count-1});
  measure(row,doc,card,'已保存');
  check(!doc.querySelector('[data-test-error],iframe,video'),'报错或发起播放');
  const fresh=await open(slug),again=cardFor(fresh,memberId);
  check(renderedScore(again,expected)&&inputMatches(await expand(again),expected),'重开后分数或备注不符');
  measure(row,fresh,again,'重开');
  row.reopened=true;
  const guest=await open(slug,true);
  check(guest.querySelectorAll('.cast-card[data-photo-member]').length===count&&
    !guest.querySelector('.detail :is(.editor,.editor-open,.credit-score-action,.mv-photo-score,input,textarea,select)')&&
    !guest.querySelector('[data-test-error]'),'访客看到可编辑记录或页面异常');
  row.readOnly=true;
}
async function run(){
  check([320,390,1440].includes(width)&&cases.length,'请选择 320、390、1440 之一和清单内的团名');
  const rows=[];
  for(const entry of cases){
    const [slug,workId,videoId,memberId]=entry;
    status.textContent=width+' px · '+(rows.length+1)+' / '+cases.length+' · '+slug;
    const row={slug,workId,videoId,memberId,cards:0,measurements:[],layout:[]};
    try{await verify(entry,row);}catch(error){row.error=String(error);}
    finally{document.querySelector('section').replaceChildren();}
    row.ok=!row.error&&!row.layout.length;
    rows.push(row);results.textContent=JSON.stringify({width,rows},null,2);
  }
  const passed=rows.filter(r=>r.ok).length;
  status.textContent='通过 '+passed+' / '+rows.length+' · '+width+' px';
  document.title=status.textContent;
}
void run().catch(error=>{status.textContent=String(error);document.title='验收失败';});
