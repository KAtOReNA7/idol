const status=document.querySelector('output');
const results=document.querySelector('#results');
const query=new URLSearchParams(location.search);
const selected=(name,items)=>items.filter(item=>!query.has(name)||query.get(name)===String(item));
const views=query.get('view')==='all'?['mv','stage']:selected('view',query.has('view')?['mv','stage']:['mv']);
const widths=selected('width',[320,390,1440]);
const inspect=query.get('inspect');
const realtime=query.has('realtime');
const cases=views.flatMap(view=>{
  const keys=query.get('theme')==='drip'?['drip']:selected('theme',status.dataset[view].split(','));
  return widths.flatMap(width=>keys.map(key=>({view,width,key})));
});
const report={status:'running',total:cases.length,passed:0,failed:0,completed:0,realtime,runs:[]};
const count=list=>Object.fromEntries([...new Set(list)].map(value=>[value,list.filter(x=>x===value).length]));
function focusSummary(runs){
  const rows=runs.filter(row=>row.complete&&!row.paused&&row.focus).map(row=>row.focus);
  return {total:rows.length,completed:rows.filter(row=>row.complete).length,passed:rows.filter(row=>row.passed).length,
    failed:rows.filter(row=>!row.passed).length,issues:count(rows.flatMap(row=>row.problems??['incomplete'])),
    initialError:count(rows.map(row=>row.errorTarget)),afterReload:count(rows.map(row=>row.reloadTarget)),
    providerError:count(rows.flatMap(row=>row.providerErrorTarget?[row.providerErrorTarget]:[])),
    afterMove:count(rows.flatMap(row=>row.afterMoveTarget?[row.afterMoveTarget]:[]))};
}
function summary(runs){
  const states=runs.flatMap(row=>row.states);
  const texts=states.flatMap(item=>item.texts);
  const buttons=states.flatMap(item=>item.buttons);
  const paint=[...texts,...buttons].map(item=>item.paint);
  return {rows:runs.length,complete:runs.filter(row=>row.complete).length,providers:count(runs.map(row=>row.provider)),
    states:count(states.map(item=>item.state)),issues:count(states.flatMap(item=>item.problems)),
    manual:states.filter(item=>item.manual.length).length,checks:paint.length,
    lowContrast:paint.filter(item=>item.ratio<item.threshold&&!item.manual).length,
    buttons:buttons.length,under24:buttons.filter(item=>!item.at24).length,under44:buttons.filter(item=>!item.at44).length,
    unnamedObject:buttons.filter(item=>!item.objectNamed).length,missedCenter:buttons.filter(item=>!item.hitCenter).length,
    misplacedFocus:runs.filter(row=>row.coverRetry&&!row.coverRetry.focusOnPlay).length,
    wrongButtonCount:states.filter(item=>item.problems.includes('button-count')).length,
    pageOverflow:states.filter(item=>item.pageWidth>item.clientWidth+1).length};
}
async function run({view,key,width}){
  document.title=status.textContent=report.runs.length+' / '+report.total+' · '+view+' · '+key+' · '+width+' px';
  const frame=document.createElement('iframe');
  frame.width=width;
  frame.height=width===1440?900:844;
  let timer;
  try{
    const row=await new Promise((resolve,reject)=>{
      timer=setTimeout(()=>reject(Error('本机播放器检查超时')),realtime?40000:23000);
      frame.onload=async()=>{
        try{resolve(await frame.contentWindow.runPlayerStatus());}catch(error){reject(error);}
      };
      frame.onerror=()=>reject(Error('作品页未能载入'));
      const params=new URLSearchParams();
      if(inspect)params.set('inspect',inspect);
      if(realtime)params.set('realtime','1');
      frame.src='/'+view+'/'+key+'?'+params;
      document.querySelector('section').replaceChildren(frame);
    });
    if(row.width!==width||row.key!==key||row.view!==view)row.error='实测范围与指定入口或宽度不一致';
    if(row.complete)report.completed++;
    row.passed=!!row.complete&&!row.error&&!row.states.some(item=>item.problems.length||item.manual.length);
    report.runs.push(row);
    if(row.passed)report.passed++;
    else if(!row.paused||row.error)report.failed++;
  }catch(error){
    report.runs.push({view,key,width,complete:false,passed:false,states:[],error:error.message});
    report.failed++;
  }finally{
    clearTimeout(timer);
    if(!inspect)frame.remove();
  }
  results.textContent=JSON.stringify({...report,runs:undefined});
}
try{
  if(!report.total||inspect&&report.total!==1)throw Error('请核对样例、页面和宽度。停留查看需要指定唯一入口。');
  for(const item of cases)await run(item);
  report.status=report.failed?'failed':report.runs.some(row=>row.paused)?'paused':'passed';
}catch(error){report.status='failed';report.error=error.message;}
report.summary=summary(report.runs);
report.focus=focusSummary(report.runs);
report.widths=Object.fromEntries(widths.map(width=>[width,summary(report.runs.filter(row=>row.width===width))]));
document.title=status.textContent=report.status+' · '+report.completed+' 已跑完，'+report.passed+' 通过，'+report.failed+' 待查';
results.textContent=JSON.stringify(report);
