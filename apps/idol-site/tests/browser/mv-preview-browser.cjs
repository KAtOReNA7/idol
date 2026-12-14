'use strict';
// Start journey-server.cjs against a local production build with --reviewed-imports.
// Open only the printed loopback URL in Codex. No external media or player actions.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {loopback,requireAnonymous,start,appResponse,preview,save}=require('./qa-host.cjs');
const targets=require('./mv-preview-targets.cjs');
const walk=require('./mv-preview-walk.cjs');

function summary(rows,total){
  const byWidth={};
  const failures=[];
  for(const row of rows){
    const m=byWidth[row.width]??={pages:0,slots:0,passed:0,samples:0,networkEntries:0,
      measuredSlots:0,transferEntries:0,encodedEntries:0,transferBytes:null,encodedBodyBytes:null,
      proxyBodyBytes:0,originalBodyBytes:0};
    m.pages++;
    m.slots+=row.expected;
    if(!row.ok)failures.push({workId:row.workId,width:row.width,slug:row.slug,
      error:row.error,blocked:row.blocked,slots:row.slots.filter(s=>s.error).map(s=>[s.memberId,s.error])});
    for(const slot of row.slots){
      if(!slot.error)m.passed++;
      if(slot.original?.focusRestored)m.samples++;
      if(slot.resources?.length)m.measuredSlots++;
      for(const entry of slot.resources||[]){
        m.networkEntries++;
        if(Number.isFinite(entry.transferSize)){
          m.transferEntries++;m.transferBytes=(m.transferBytes??0)+entry.transferSize;
        }
        if(Number.isFinite(entry.encodedBodySize)){
          m.encodedEntries++;m.encodedBodyBytes=(m.encodedBodyBytes??0)+entry.encodedBodySize;
        }
      }
    }
    for(const r of row.responses)m[r.original?'originalBodyBytes':'proxyBodyBytes']+=r.bytes;
  }
  return {status:rows.length<total?'running':failures.length?'failed':'passed',pages:rows.length,total,byWidth,failures};
}

async function main(){
  const [url,directory,...flags]=process.argv.slice(2);
  assert.ok(url&&directory,'node tests/browser/mv-preview-browser.cjs http://127.0.0.1:8901 输出目录 [--cohort=all|first|second] [--smoke] [--widths=390] [--batch=1/3] [--resume] [--prepare-only]');
  const base=loopback(url),out=path.resolve(directory);
  const flag=name=>flags.find(f=>f.startsWith('--'+name+'='))?.split('=')[1];
  const widths=(flag('widths')||'320,390,1440').split(',').map(Number);
  const [part,count]=(flag('batch')||'1/1').split('/').map(Number);
  assert.ok(widths.every(n=>[320,390,1440].includes(n))&&new Set(widths).size===widths.length);
  const cohort=flag('cohort')??'all';
  const works=targets(await requireAnonymous(base),{cohort});
  const pool=flags.includes('--smoke')?works.slice(0,3):works;
  assert.ok(Number.isInteger(part)&&Number.isInteger(count)&&part>0&&part<=count&&count<=pool.length);
  const {session}=await (await preview(base,'/__qa/progress')).json();
  const plan=path.join(out,'targets.json');
  const scope=cohort==='first'?{version:1,base,session,works}:{version:2,base,session,cohort,works};
  if(fs.existsSync(plan)){
    assert.ok(flags.includes('--resume'),'复用本批记录需加 --resume，更新构建请换目录');
    assert.deepEqual(JSON.parse(fs.readFileSync(plan,'utf8')),scope,'匿名目录、目标或服务已变化，请换目录');
  }else save(plan,scope);
  const selected=pool.filter((_,i)=>i%count===part-1);
  assert.ok(selected.length,'本批未匹配任何作品');
  const all=widths.flatMap(width=>selected.map(work=>({...work,width})));
  console.log(JSON.stringify({pages:all.length,slots:all.reduce((n,w)=>n+w.members.length,0),out}));
  if(flags.includes('--prepare-only'))return;
  const originals=new Set(Object.keys(require('../../data/mv-portrait-previews.json')));
  const receipt=job=>path.join(out,'pages',job.width+'-'+job.workId+'.json');
  const rows=[],jobs=[];
  for(const job of all){
    const prior=flags.includes('--resume')&&fs.existsSync(receipt(job))&&JSON.parse(fs.readFileSync(receipt(job),'utf8'));
    if(prior?.ok&&prior.width===job.width&&prior.workId===job.workId&&prior.slots.length===job.members.length)rows.push(prior);
    else jobs.push(job);
  }
  const write=()=>{
    const result=summary(rows,all.length);
    save(path.join(out,'summary.json'),result);
    return result;
  };
  const initial=write();
  if(!jobs.length){console.log(JSON.stringify(initial));return;}
  let next=0,active;
  await start({
    title:'作品图预览与原图',run:walk,config:{jobs},
    receive(message){
      if(message.status==='failed'){console.error(message.error);return write();}
      if(message.finish){
        assert.equal(next,jobs.length);
        const final=write();
        console.log(JSON.stringify(final));return final;
      }
      if(message.begin!==undefined){
        assert.ok(!active&&message.begin===next&&jobs[next]);
        active={job:jobs[next],responses:[],blocked:[]};
        return;
      }
      const {job,responses,blocked}=active;
      if(message.open!==undefined){
        assert.equal(message.open,next);
        const member=job.members.find(m=>m.lightbox&&m.memberId===message.memberId);
        assert.ok(member&&!active.allowed);
        active.allowed=member.original;
        return;
      }
      const {index,row}=message;
      assert.ok(index===next&&row.workId===job.workId&&row.width===job.width);
      Object.assign(row,{slug:job.slug,videoId:job.videoId,expected:job.members.length,responses,blocked});
      for(const [i,slot] of row.slots.entries()){
        const m=job.members[i];
        assert.equal(slot.memberId,m.memberId);
        if(slot.error)continue;
        if(slot.src!==m.src||slot.width!==m.width||slot.height!==m.height||
          !responses.some(r=>r.src===m.src&&r.status===200&&r.bytes===m.bytes))slot.error='预览响应或解码与原清单不符';
        if(m.lightbox&&(!slot.original?.focusRestored||slot.original.src!==m.original||
          !responses.some(r=>r.src===m.original&&r.status===200&&r.bytes===m.originalBytes)))slot.error='原图响应或关闭回焦未通过';
      }
      row.ok=!row.error&&!blocked.length&&row.slots.length===job.members.length&&row.slots.every(s=>!s.error);
      save(receipt(job),row);rows.push(row);next++;active=null;
      if(!row.ok||next%10===0||next===jobs.length){
        write();
        console.log((row.ok?'':'失败 '+row.workId+' ')+rows.length+'/'+all.length);
      }
    },
    async route(context){
      const current=active,{url,reply}=context;
      if(!current)return reply('等待下一项',undefined,409);
      const src=url.pathname,original=originals.has(src);
      if(original&&current.allowed!==src){
        current.blocked.push(src);
        return reply('点开前不得下载原图',undefined,409);
      }
      const {type,status,body}=await appResponse(base,context,{observer:()=>performance.setResourceTimingBufferSize?.(1000)});
      if(original||current.job.members.some(m=>m.src===src)){
        current.responses.push({src,status,bytes:body.length,original});
      }
      const reusable=status===200&&/\.(?:m?js|css|woff2?|ttf|otf)$/i.test(src);
      reply(body,type,status,reusable?'private, max-age=900':'no-store');
    },
  });
}
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={summary};
