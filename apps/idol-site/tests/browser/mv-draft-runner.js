const status=document.querySelector('output');
const results=document.querySelector('#results');
const query=new URLSearchParams(location.search);
const select=(key,list)=>list.filter(value=>!query.has(key)||query.get(key)===String(value));
// /?reverse=1 exercises the history-to-credit direction separately from the 36 standard runs.
const reverse=query.get('reverse')==='1';
const entries=select('entry',reverse?['native']:status.dataset.entries.split(','));
const widths=select('width',[320,390,1440]);
const scenarios=select('scenario',reverse?['draft','saving','retry']:['draft','retryA','retryB']);
const pause=query.get('pause');
const report={status:'running',passed:0,failed:0,total:entries.length*widths.length*scenarios.length,
  measurement:'border-box-v2',nativeSpinnerDeducted:false,runs:[]};
if(reverse)report.reverse=true;
function metrics(){
  const controls=nodes=>({count:nodes.length,under24:nodes.filter(item=>!item.at24).length,
    under44:nodes.filter(item=>!item.at44).length});
  const visibility=inputs=>({count:inputs.length,clipped:inputs.filter(input=>!input.fits).length,
    suffixOverlap:inputs.filter(input=>input.suffixOverText).length});
  const rows=report.runs.flatMap(row=>Object.values(row.layout??{}));
  const inputs=rows.flatMap(row=>row.inputs);
  const personal=report.runs.filter(row=>row.entry==='personal'||row.entry==='roster');
  const samples=personal.flatMap(row=>['initial','ten','zero'].flatMap(point=>row.layout?.[point]?.inputs??[]));
  return {screens:rows.length,overflow:rows.filter(row=>row.overflow).length,
    inputs:inputs.length,clipped:inputs.filter(input=>!input.fits).length,
    suffixOverlap:inputs.filter(input=>input.suffixOverText).length,
    personal:Object.fromEntries(['未评分','10.0','0','8.4'].map(value=>[value,visibility(samples.filter(input=>input.value===value))])),
    picker:controls(report.runs.flatMap(row=>row.picker?[row.picker]:[])),
    confirm:controls(report.runs.flatMap(row=>row.confirmTarget?[row.confirmTarget]:[])),
    recovery:controls(report.runs.flatMap(row=>row.transitions?.map(step=>step.action).filter(Boolean)??[])),
    ...(reverse?{credit:controls(report.runs.flatMap(row=>row.creditTarget?[row.creditTarget]:[]))}:{}),
    misplaced:report.runs.filter(row=>row.belowPhoto===false).length,
    entry:controls(report.runs.flatMap(row=>row.entryTarget?[row.entryTarget]:[])),
    numbers:controls(rows.flatMap(row=>row.targets)),actions:controls(rows.flatMap(row=>row.buttons))};
}
async function run(width,entry,scenario){
  document.title=status.textContent=report.runs.length+' / '+report.total+' · '+entry+' · '+scenario+' · '+width+' px';
  const frame=document.createElement('iframe');
  frame.width=width;
  frame.height=1250;
  let timer;
  try{
    const row=await new Promise((resolve,reject)=>{
      timer=setTimeout(()=>reject(Error('本机作品详情验收超时')),35000);
      frame.onload=async()=>{
        try{resolve(await frame.contentWindow.runDraft());}catch(error){reject(error);}
      };
      frame.onerror=()=>reject(Error('作品详情未能载入'));
      const params=new URLSearchParams({scenario,width});
      if(reverse)params.set('reverse','1');
      if(pause)params.set('pause',pause);
      frame.src='/'+entry+'?'+params;
      document.querySelector('section').replaceChildren(frame);
    });
    if(row.width!==width||row.entry!==entry||row.scenario!==scenario||!!row.reverse!==reverse){
      row.passed=false;
      row.error='当前浏览宽度或测试范围与设定不一致';
    }
    report.runs.push(row);
    if(row.passed)report.passed++;
    else if(!row.paused)report.failed++;
  }catch(error){
    report.runs.push({entry,width,scenario,passed:false,error:error.message});
    report.failed++;
  }finally{
    clearTimeout(timer);
    if(!pause)frame.remove();
  }
  results.textContent=JSON.stringify({...report,runs:undefined});
}
try{
  if(!report.total||pause&&report.total!==1)throw Error('请核对入口、场景、宽度。停留查看时需指定唯一场景。');
  for(const width of widths)for(const entry of entries)for(const scenario of scenarios)await run(width,entry,scenario);
  report.status=report.failed?'failed':report.runs.some(row=>row.paused)?'paused':'passed';
}catch(error){report.status='failed';report.error=error.message;}
report.metrics=metrics();
document.title=status.textContent=report.status+' · '+report.passed+' 通过，'+report.failed+' 失败';
results.textContent=JSON.stringify(report);
