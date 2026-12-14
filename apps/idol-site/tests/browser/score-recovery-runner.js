// Open the printed URL in a Codex tab. Optional ?all&theme=ive&width=320.
const status = document.querySelector('output');
const results = document.querySelector('#results');
const query = new URLSearchParams(location.search);
const select = (key,list) => list.filter(value=>!query.has(key) || query.get(key)===String(value));
const all = query.has('all');
const extended = query.has('extended');
const themes = select('theme',all || query.has('theme') ? status.dataset.themes.split(',') : ['ive','lesserafim','loona']);
const widths = select('width',[320,390,1440]);
const cases = ['stage','mv','member','both','receipt'];
if (all || query.has('credit')) cases.push('credit');
const report = {status:'running', passed:0, failed:0, total:themes.length*widths.length*cases.length,
  measurement:'border-box-v2', nativeSpinnerDeducted:false, runs:[]};

function supplemental() {
  const details=report.runs.flatMap(run=>run.rows.map(row=>row.extended));
  const targets=list=>({total:list.length,under24:list.filter(x=>!x.at24).length,under44:list.filter(x=>!x.at44).length});
  const visibility=list=>({total:list.length,clipped:list.filter(x=>!x.fits).length,
    suffixIntrusion:list.filter(x=>x.suffixIntrusion>0).length,suffixOverText:list.filter(x=>x.suffixOverText).length});
  const contrast=list=>({total:list.length,under45:list.filter(x=>x.ratio<4.5).length,
    manual:list.filter(x=>x.manual).length,min:list.length?Math.min(...list.map(x=>x.ratio)):null});
  return {
    incomplete:details.filter(x=>!x?.save || !x?.editor || x.errors?.length).length,
    save:targets(details.flatMap(x=>x?.save?[x.save]:[])),
    adjust:targets(details.flatMap(x=>x?.adjust??[])),
    restore:targets(details.flatMap(x=>x?.restore??[])),
    initial:visibility(details.flatMap(x=>x?.initial??[])),
    empty:visibility(details.flatMap(x=>x?.initial?.filter(input=>input.empty)??[])),
    numbers:visibility(details.flatMap(x=>x?.inputs??[])),
    labels:contrast(details.flatMap(x=>x?.labels??[])),
    unsaved:contrast(details.flatMap(x=>x?.unsaved?[x.unsaved]:[])),
    saved:contrast(details.flatMap(x=>x?.saved?[x.saved]:[])),
  };
}

async function run(theme,width) {
  status.textContent = (report.passed+report.failed)+' / '+report.total+' · '+theme+' · '+width+' px';
  const frame = document.createElement('iframe');
  frame.width=width;
  frame.height=1600;
  let timer;
  const loaded = new Promise((resolve,reject)=>{
    timer=setTimeout(()=>reject(Error('本机编辑器本组检查超时')),45000);
    frame.onload=async()=>{
      try {resolve(await frame.contentWindow.runRecovery(cases,extended));}
      catch (error) {reject(error);}
    };
    frame.onerror=()=>reject(Error('本机编辑器未能载入'));
  });
  frame.src='/'+theme;
  document.querySelector('section').replaceChildren(frame);
  try {
    const rows = await loaded;
    if (rows.length!==cases.length) throw Error('场景返回不全');
    report.runs.push({theme,width,rows});
    for (const row of rows) {
      if (row.width!==width) {
        row.passed=false;
        row.error=[row.error,'实际视口宽度不符'].filter(Boolean).join('，');
      }
      if (row.passed) report.passed++;
      else report.failed++;
    }
  } catch (error) {
    report.runs.push({theme,width,rows:cases.map(name=>({name,passed:false,error:error.message,
      width:frame.contentWindow?.innerWidth,clientWidth:frame.contentDocument?.documentElement.clientWidth}))});
    report.failed+=cases.length;
  } finally {
    clearTimeout(timer);
    frame.remove();
  }
  results.textContent=JSON.stringify(extended ?
    {status:report.status,total:report.total,passed:report.passed,failed:report.failed} : report);
}

try {
  for (const width of widths) for (const theme of themes) await run(theme,width);
  if (!report.runs.length) throw Error('请核对主题与宽度');
  report.status=report.failed?'failed':'passed';
} catch (error) {
  report.status='failed';
  report.error=String(error.message);
}
document.title=status.textContent=report.status+' · '+report.passed+' 通过，'+report.failed+' 失败';
if (extended) report.extended=supplemental();
results.textContent=JSON.stringify(report);
