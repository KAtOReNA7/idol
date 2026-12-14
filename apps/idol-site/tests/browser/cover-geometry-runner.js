const config=JSON.parse(document.querySelector('#plan').textContent);
const params=new URLSearchParams(location.search);
const status=document.querySelector('output'),results=document.querySelector('#results');
const done=new Set(config.done);
const selected=(name,value)=>!params.has(name)||params.get(name)===String(value);
const jobs=[];
let selectedCount=0,skipped=0,completed=0,issues=0;
for(const [theme,ids] of Object.entries(config.groups))for(const width of config.widths){
  if(!selected('theme',theme)||!selected('width',width))continue;
  const targets=[];
  for(const workId of ids)for(const view of ['mv','stage']){
    if(!selected('workId',workId)||!selected('view',view))continue;
    selectedCount++;
    if(!params.has('again')&&!params.has('inspect')&&done.has([width,workId,view].join('/'))){skipped++;continue;}
    targets.push({workId,view,width});
  }
  if(targets.length)jobs.push({theme,width,targets});
}
async function bounded(action,ms){
  let timer;
  try{return await Promise.race([action,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('本机检查超时')),ms);})]);}
  finally{clearTimeout(timer);}
}
function progress(label){
  document.title=status.textContent=(skipped+completed)+' / '+selectedCount+' · '+issues+' 待查 · '+label;
}
async function save(rows){
  const response=await fetch(config.submit,{method:'POST',headers:{'content-type':'application/json'},
    credentials:'omit',body:JSON.stringify(rows),signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error('本机回执未保存，请保留服务并刷新续跑');
  completed+=rows.length;
  issues+=rows.filter(row=>row.issues.length).length;
}
async function run({theme,width,targets}){
  let frame;
  async function start(){
    frame=document.createElement('iframe');
    frame.width=width;
    frame.height=width===1440?900:844;
    const ready=new Promise((resolve,reject)=>{
      frame.onload=resolve;
      frame.onerror=()=>reject(Error('主题未载入'));
    });
    frame.src='/theme/'+theme;
    document.querySelector('section').replaceChildren(frame);
    await bounded(ready,30000);
    if(typeof frame.contentWindow.readCoverGeometry!=='function')throw Error('主题验收脚本未载入');
  }
  progress(theme+' · '+width);
  try{
    await start();
    let batch=[];
    for(const target of targets){
      let row;
      try{
        row=await bounded(frame.contentWindow.readCoverGeometry(target.workId,target.view),10000);
        if(row.width!==width||row.workId!==target.workId||row.view!==target.view)throw Error('实测宽度或版本错误');
      }catch(error){
        row={...target,error:error.message,issues:['incomplete']};
        await start();
      }
      batch.push(row);
      if(batch.length===12||target===targets.at(-1)){
        await save(batch);
        batch=[];
        progress(theme+' · '+width);
      }
    }
  }finally{if(!params.has('inspect'))frame?.remove();}
}
try{
  if(!selectedCount||params.has('inspect')&&selectedCount!==1)throw Error('样例范围为空，停留时需指定唯一作品、版本和宽度');
  for(const job of jobs)await run(job);
  const response=await fetch('/results'+location.search,{credentials:'omit'});
  const report=await response.json();
  // Also account for stored failures when resuming an unfinished batch.
  const outcome=report.summary.issues||report.summary.completed!==selectedCount?'failed':'passed';
  progress(outcome==='passed'?'已通过':'本批未通过');
  results.textContent=JSON.stringify({status:outcome,selectedCount,skipped,completed,issues,report});
}catch(error){
  progress(error.message);
  results.textContent=JSON.stringify({status:'failed',selectedCount,skipped,completed,issues,error:error.message});
}
