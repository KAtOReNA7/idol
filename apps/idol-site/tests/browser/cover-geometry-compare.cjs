'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {loopback,preview}=require('./qa-host.cjs');
const {keyOf,stats,widths}=require('./cover-geometry-results.cjs');
const {materialOverlap}=require('./cover-geometry-measure.cjs');

function index(rows){
  const items=new Map();
  for(const row of rows){
    const key=keyOf(row);
    assert.ok(!items.has(key)&&widths.includes(row.width)&&['mv','stage'].includes(row.view)&&
      /^rec[A-Za-z0-9]+$/.test(row.workId)&&row.workId!=='rec28ldfRTrLku'&&row.id!=='Gz_yRl6703c'&&
      row.asset?.kind&&Array.isArray(row.issues),'无效或重复的封面回执 '+key);
    items.set(key,row);
  }
  return items;
}
async function readBatch(url){
  const origin=loopback(url);
  const read=async route=>{
    const response=await preview(origin,route);
    assert.ok(response.ok&&response.headers.get('content-type')?.includes('application/json'),'未收到本机封面回执');
    return response.json();
  };
  const {total,completed}=await read('/results');
  assert.ok(Number.isSafeInteger(total)&&total>0&&total===completed,'批次仍未跑完，可继续在 /results 查看进度');
  const rows=[];
  for(let offset=0;offset<total;offset+=200){
    const page=await read('/rows?limit=200&offset='+offset);
    assert.ok(page.total===total&&page.offset===offset&&page.rows.length===Math.min(200,total-offset),'分段回执不完整');
    rows.push(...page.rows);
  }
  index(rows);
  return {total,rows};
}
function mismatch(a,b){
  if(!a||!b)return 'missing-row';
  if(a.theme!==b.theme||a.id!==b.id||a.sourceKey!==b.sourceKey||a.source!==b.source||a.provider!==b.provider||
    a.intent!==b.intent||a.reference!==b.reference)return 'source-changed';
  if(a.asset.kind!==b.asset.kind||a.asset.src!==b.asset.src||a.asset.width!==b.asset.width||
    a.asset.height!==b.asset.height||a.coverSrc!==b.coverSrc||a.asset.bytes!==b.asset.bytes)return 'asset-changed';
  if(a.clientWidth!==b.clientWidth)return 'viewport-changed';
  if(a.error||b.error||!a.clientWidth)return 'incomplete';
  if(['no-stage','unavailable'].includes(a.intent))return a.intent;
  if(!a.button||!b.button||!a.image?.area||!b.image?.area)return 'unmeasured';
  if(a.image.width!==b.image.width||a.image.height!==b.image.height)return 'decoded-size-changed';
  return null;
}
function compare(before,after){
  const old=index(before.rows),current=index(after.rows);
  const pairs=[],excluded={},changed=[];
  for(const key of new Set([...old.keys(),...current.keys()])){
    const a=old.get(key),b=current.get(key),reason=mismatch(a,b);
    if(reason){
      excluded[reason]=(excluded[reason]??0)+1;
      if(!['no-stage','unavailable'].includes(reason))changed.push({key,reason});
    }else pairs.push([a,b]);
  }
  function matched(rows){
    const pick=items=>{
      const s=stats(items);
      return {overlap:s.overlap,materialOverlap:s.materialOverlap,subpixelOverlap:s.subpixelOverlap,
        reviewedCrops:s.reviewedCrops,sourceDeltaPx:s.sourceDeltaPx,effectiveDeltaPx:s.effectiveDeltaPx,
        center:s.center,overlapPct:s.overlapPct,allNine:s.allNine,keyboard:s.keyboard,missed:s.missed,
        under44:s.under44,unnamed:s.unnamed,layoutCrop:s.layoutCrop,issues:s.issues};
    };
    const count=condition=>rows.filter(([a,b])=>condition(a,b)).length;
    return {pairs:rows.length,before:pick(rows.map(pair=>pair[0])),after:pick(rows.map(pair=>pair[1])),
      removed:count((a,b)=>a.image.overlap>0&&b.image.overlap===0),
      materialRemoved:count((a,b)=>materialOverlap(a.image)&&!materialOverlap(b.image)),
      materialAdded:count((a,b)=>!materialOverlap(a.image)&&materialOverlap(b.image)),
      increased:count((a,b)=>a.image.overlapPct<b.image.overlapPct),
      reducedImageArea:count((a,b)=>a.image.area>b.image.area+1),
      lostKeyboard:count((a,b)=>a.button.keyboard&&!b.button.keyboard),
      lostClick:count((a,b)=>a.button.clickable&&!b.button.clickable)};
  }
  return {before:stats(before.rows),after:stats(after.rows),excluded,changed,matched:matched(pairs),
    widths:Object.fromEntries(widths.map(width=>[width,Object.fromEntries(['mv','stage'].map(view=>
      [view,matched(pairs.filter(([a])=>a.width===width&&a.view===view))]))]))};
}
async function main([command,first,second]){
  if(command==='read'&&first&&second){
    const batch=await readBatch(first);
    fs.writeFileSync(second,JSON.stringify(batch)+'\n',{flag:'wx'});
    console.log(JSON.stringify({total:batch.total,summary:stats(batch.rows)}));
  }else if(command==='compare'&&first&&second){
    const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
    console.log(JSON.stringify(compare(read(first),read(second)),null,2));
  }else throw Error('使用 read 回环地址 新文件名，或 compare 前一批.json 后一批.json');
}
if(require.main===module)main(process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports={readBatch,compare};
