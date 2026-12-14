'use strict';
const {materialOverlap,subpixelOverlap,checkOverlap}=require('./cover-geometry-measure.cjs');
const widths=[320,390,1440];
const keyOf=({width,workId,view})=>[width,workId,view].join('/');
const count=(rows,criterion)=>rows.filter(criterion).length;
const tally=values=>values.reduce((stats,value)=>{stats[value]=(stats[value]??0)+1;return stats;},{});
function distribution(values){
  if(!values.length)return null;
  const sorted=values.toSorted((a,b)=>a-b);
  const n=sorted.length,mid=Math.floor(n/2);
  const median=n%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
  const round=value=>Math.round(value*1000+Number.EPSILON*Math.abs(value*1000))/1000;
  return {n,min:round(sorted[0]),median:round(median),p95:round(sorted[Math.ceil(n*.95)-1]),max:round(sorted.at(-1))};
}
function stats(rows){
  const active=rows.filter(row=>row.button&&row.image?.area>0);
  const checks=rows.map(row=>row.image?.cropCheck).filter(Boolean);
  const deltas=key=>distribution(checks.map(check=>Math.max(...Object.values(check[key]).map(Math.abs))));
  return {completed:rows.length,issues:count(rows,row=>row.issues.length),reasons:tally(rows.flatMap(r=>r.issues)),
    intent:tally(rows.map(r=>r.intent)),assets:tally(rows.map(r=>r.asset.kind)),providers:tally(rows.map(r=>r.provider??'no-stage')),
    decoded:count(rows,r=>r.image?.area>0),missing:count(rows,r=>r.intent!=='no-stage'&&!r.image?.area),
    reference:count(rows,r=>r.reference),externalLinks:count(rows,r=>r.links?.caption),
    extraLinks:count(rows,r=>r.links?.other>0),extraMedia:count(rows,r=>r.frames||r.opens||r.links?.inPlayer),
    controls:count(rows,r=>r.button),under24:count(rows,r=>r.button&&!r.button.at24),under44:count(rows,r=>r.button&&!r.button.at44),
    missed:count(rows,r=>r.button&&!r.button.clickable),keyboard:count(rows,r=>r.button?.keyboard),
    contrast:distribution(rows.flatMap(r=>r.button?.paint?[r.button.paint.ratio]:[])),
    colorReview:count(rows,r=>r.button?.paint?.manual),lowContrast:count(rows,r=>r.button?.paint?.pass===false&&!r.button.paint.manual),
    unnamed:count(rows,r=>r.button&&!r.button.name),layoutCrop:count(rows,r=>r.image?.layoutCropPct>.01),
    sourceInset:count(rows,r=>r.image?.sourceInsetPct>.01),measured:active.length,overlap:count(active,r=>r.image.overlap>0),
    materialOverlap:count(active,r=>materialOverlap(r.image)),subpixelOverlap:count(active,r=>subpixelOverlap(r.image)),
    reviewedCrops:checks.length,sourceDeltaPx:deltas('sourceDelta'),effectiveDeltaPx:deltas('effectiveDelta'),
    center:count(active,r=>r.image.atCenter),allNine:count(active,r=>r.image.hot.allSame),
    overlapPx2:distribution(active.map(r=>r.image.overlap)),overlapPct:distribution(active.map(r=>r.image.overlapPct))};
}
function select(rows,params){
  const filtered=rows.filter(r=>['view','width','theme','workId','provider','intent'].every(k=>!params.has(k)||params.get(k)===String(r[k]))&&
    (!params.has('issues')||r.issues.length)&&(!params.has('overlap')||r.image?.overlap>0)&&(!params.has('crop')||r.image?.layoutCropPct>.01)&&
    (!params.has('materialOverlap')||materialOverlap(r.image))&&(!params.has('subpixelOverlap')||subpixelOverlap(r.image))&&
    (!params.has('reviewedCrop')||r.image?.cropCheck));
  if(params.get('sort')==='overlap')filtered.sort((a,b)=>(b.image?.overlapPct??-1)-(a.image?.overlapPct??-1));
  return filtered;
}
function createResults(samples){
  const expected=new Map(),done=new Map();
  for(const {work,slug,versions} of samples)for(const {view,...version} of versions)for(const width of widths){
    const identity={workId:work.id,song:work.song,theme:slug,width,view,...version};
    expected.set(keyOf(identity),identity);
  }
  function accept(rows){
    if(!Array.isArray(rows)||!rows.length||rows.length>24)throw Error('无效分段');
    for(const row of rows){
      const key=keyOf(row),known=expected.get(key);
      if(!known||known.width!==row.width||!Array.isArray(row.issues)||!row.issues.every(v=>typeof v==='string')||
         row.image&&!row.image.hot||Object.keys(row).some(name=>![
           'width','clientWidth','view','workId','issues','error','coverSrc','actions','frames','opens','unavailable','noStage',
           'links','stage','button','image','overflow',
         ].includes(name)))throw Error('拒绝未知入口或字段');
    }
    for(const row of rows){
      const receipt={...row,...expected.get(keyOf(row)),issues:[...row.issues]};
      checkOverlap(receipt);
      done.set(keyOf(row),receipt);
    }
    return {completed:done.size,total:expected.size};
  }
  function read(params,detail=false){
    const rows=select([...done.values()],params);
    if(detail){
      const offset=Math.max(0,Number(params.get('offset'))||0);
      const limit=Math.max(1,Math.min(200,Number(params.get('limit'))||40));
      return {total:rows.length,offset,limit,rows:rows.slice(offset,offset+limit)};
    }
    return {total:expected.size,completed:done.size,summary:stats(rows),
      widths:Object.fromEntries(widths.map(width=>[width,Object.fromEntries(['mv','stage'].map(view=>
        [view,stats(rows.filter(row=>row.width===width&&row.view===view))]))]))};
  }
  return {accept,read,done};
}
module.exports={keyOf,widths,createResults,stats,distribution};
