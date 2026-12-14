'use strict';
const round=v=>{
  const value=Math.round(v*1000)/1000;
  return value===0?0:value;
};
const rect=(x,y,w,h)=>({x,y,w:Math.max(0,w),h:Math.max(0,h)});
const raw=node=>{const b=node.getBoundingClientRect();return rect(b.x,b.y,b.width,b.height);};
const box=b=>Object.fromEntries(Object.entries(b).map(([key,value])=>[key,round(value)]));
// Old batches stored the rounded value only. Never apply the threshold to a
// rounded value when a measurement at full precision is available.
const overlapArea=image=>image?.overlapRaw??image?.overlap??0;
const materialOverlap=image=>overlapArea(image)>=1;
const subpixelOverlap=image=>overlapArea(image)>0&&overlapArea(image)<1;
function checkOverlap(row){
  if(materialOverlap(row.image)&&!row.issues.includes('cover-overlap'))row.issues.push('cover-overlap');
}
function intersect(...boxes){
  const x=Math.max(...boxes.map(b=>b.x)),y=Math.max(...boxes.map(b=>b.y));
  return rect(x,y,Math.min(...boxes.map(b=>b.x+b.w))-x,Math.min(...boxes.map(b=>b.y+b.h))-y);
}
function length(value,size){
  if(value==='center')return size/2;
  if(['left','top'].includes(value))return 0;
  if(['right','bottom'].includes(value))return size;
  if(!/^-?(?:\d+\.?\d*|\.\d+)(?:px|%)?$/.test(value))throw Error('未知长度 '+value);
  return parseFloat(value)*(value.endsWith('%')?size/100:1);
}
// The CSS content box includes letterboxing for contain. Only intersect the
// visible bitmap. Keep encoded-border removal separate from layout cropping.
function project({width,height,fit,position='50% 50%',viewBox='none',content,clip}){
  if(!(width>0&&height>0))throw Error('图片没有可核对的尺寸');
  let source=rect(0,0,width,height);
  if(viewBox&&viewBox!=='none'){
    const values=viewBox.match(/^inset\(([^)]+)\)$/)?.[1]?.trim().split(/\s+/);
    if(!values||values.length>4)throw Error('未知原图选区 '+viewBox);
    const [top,right=top,bottom=top,left=right]=values;
    const x=length(left,width),y=length(top,height);
    source=rect(x,y,width-x-length(right,width),height-y-length(bottom,height));
    if(!source.w||!source.h)throw Error('原图选区为空');
  }
  const sx=content.w/source.w,sy=content.h/source.h;
  const scale={cover:Math.max(sx,sy),contain:Math.min(sx,sy),none:1,'scale-down':Math.min(1,sx,sy)}[fit];
  if(fit!=='fill'&&scale===undefined)throw Error('未知缩放方式 '+fit);
  const w=scale===undefined?content.w:source.w*scale,h=scale===undefined?content.h:source.h*scale;
  const [px,py='50%',extra]=position.split(/\s+/);
  if(extra)throw Error('未知图片定位 '+position);
  const painted=rect(content.x+length(px,content.w-w),content.y+length(py,content.h-h),w,h);
  const visible=intersect(painted,content,clip);
  const fraction=w*h?visible.w*visible.h/(w*h):0;
  // Reverse the object-fit transform in each axis. The displayed source can
  // be smaller than the declared inset, even when its aspect ratio is close.
  const dx=w?source.w/w:0,dy=h?source.h/h:0;
  const effectiveSource=rect(source.x+Math.min(w,visible.x-painted.x)*dx,source.y+Math.min(h,visible.y-painted.y)*dy,
    visible.w*dx,visible.h*dy);
  return {source,effectiveSource,painted,visible,sourceInset:1-source.w*source.h/(width*height),layoutCrop:1-fraction,
    totalCrop:1-fraction*source.w*source.h/(width*height)};
}
function sourceGeometry(projection,width,height,expected){
  const asSource=r=>box({x:r.x,y:r.y,width:r.w,height:r.h});
  const insets=r=>({top:r.y,right:width-r.x-r.w,bottom:height-r.y-r.h,left:r.x});
  const declared=insets(projection.source),effective=insets(projection.effectiveSource);
  const result={sourceRect:asSource(projection.source),effectiveSource:asSource(projection.effectiveSource),
    sourceInsets:box(declared),effectiveInsets:box(effective)};
  if(expected){
    const reviewed=insets(rect(expected.x,expected.y,expected.width,expected.height));
    const diff=actual=>box(Object.fromEntries(Object.keys(reviewed).map(edge=>[edge,actual[edge]-reviewed[edge]])));
    result.cropCheck={expected:box(reviewed),sourceDelta:diff(declared),effectiveDelta:diff(effective)};
  }
  return result;
}
function normalizedRadii(b,values){
  const corners=values.map(text=>{
    const [x,y=x]=text.split(/\s+/);
    return [length(x,b.w),length(y,b.h)];
  });
  const [tl,tr,br,bl]=corners;
  const factor=Math.min(1,b.w/(tl[0]+tr[0]||1),b.w/(bl[0]+br[0]||1),b.h/(tl[1]+bl[1]||1),b.h/(tr[1]+br[1]||1));
  return corners.map(([x,y])=>[x*factor,y*factor]);
}
function cornerInset([rx,ry],distance){
  if(!rx||!ry||distance>=ry)return 0;
  return rx*(1-Math.sqrt(Math.max(0,1-(1-distance/ry)**2)));
}
// Intersect rounded, axis-aligned painted borders. Midpoint integration in
// CSS pixels with <= 1/8 px vertical slices. Transparent pseudo-targets have
// no painted border and never contribute to this area.
function roundedArea(bounds,shapes=[]){
  const rounded=shapes.filter(s=>s.corners.some(([x,y])=>x>0&&y>0));
  const b=intersect(bounds,...shapes.map(shape=>shape.box));
  if(!b.w||!b.h||!rounded.length)return b.w*b.h;
  const count=Math.ceil(b.h*8),step=b.h/count;
  let area=0;
  for(let i=0;i<count;i++){
    const y=b.y+(i+.5)*step;
    let left=b.x,right=b.x+b.w;
    for(const {box:r,corners:[tl,tr,br,bl]} of rounded){
      const top=y-r.y,bottom=r.y+r.h-y;
      left=Math.max(left,r.x+Math.max(cornerInset(tl,top),cornerInset(bl,bottom)));
      right=Math.min(right,r.x+r.w-Math.max(cornerInset(tr,top),cornerInset(br,bottom)));
    }
    area+=Math.max(0,right-left)*step;
  }
  return area;
}
function shape(node){
  const css=getComputedStyle(node),b=raw(node);
  return {box:b,corners:normalizedRadii(b,['TopLeft','TopRight','BottomRight','BottomLeft'].map(k=>css['border'+k+'Radius']))};
}
function inner(node,padded){
  const css=getComputedStyle(node),b=raw(node);
  const [t,r,d,l]=['Top','Right','Bottom','Left'].map(k=>parseFloat(css['border'+k+'Width'])+(padded?parseFloat(css['padding'+k]):0));
  return rect(b.x+l,b.y+t,b.w-l-r,b.h-t-d);
}
function nameOf(node){
  const from=node.getAttribute('aria-labelledby')?.split(/\s+/).map(id=>document.getElementById(id)?.textContent??'').join(' ').trim();
  const text=node.cloneNode(true);
  for(const ignored of text.querySelectorAll('[aria-hidden=true],[hidden]'))ignored.remove();
  return from||node.getAttribute('aria-label')?.trim()||text.textContent.replace(/\s+/g,' ').trim()||node.title||'';
}
function painted(node){
  const css=getComputedStyle(node);
  return css.backgroundImage!=='none'||!['transparent','rgba(0, 0, 0, 0)'].includes(css.backgroundColor)||
    ['Top','Right','Bottom','Left'].some(k=>parseFloat(css['border'+k+'Width'])>0&&!['transparent','rgba(0, 0, 0, 0)'].includes(css['border'+k+'Color']));
}
function visible(node){
  if(!node||!node.getClientRects().length)return false;
  if(node.checkVisibility)return node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true});
  return getComputedStyle(node).visibility==='visible'&&Number(getComputedStyle(node).opacity)>0;
}
const hit=(x,y)=>document.elementFromPoint(x,y)?.closest('button,a[href],[role=button]')??null;
function controlInfo(node){
  const touch=raw(node);
  const target=painted(node)?node:[...node.querySelectorAll('*')].find(child=>visible(child)&&painted(child))??node;
  const border=shape(target);
  const b=border.box;
  const hitCenter=hit(b.x+b.w/2,b.y+b.h/2)===node;
  const enabled=visible(node)&&!node.matches(':disabled')&&!node.closest('[inert],[aria-disabled=true],[aria-hidden=true]');
  if(enabled)node.focus({preventScroll:true});
  const focused=document.activeElement===node;
  const keyboard=enabled&&node.tabIndex>=0&&focused;
  if(focused)node.blur();
  return {border,info:{name:nameOf(node),touch:box(touch),visibleBorder:box(b),painted:visible(target)&&painted(target),
    at24:touch.w>=24&&touch.h>=24,at44:touch.w>=44&&touch.h>=44,hitCenter,keyboard,clickable:enabled&&hitCenter}};
}
function hotArea(b,button){
  // Pseudo-elements can legitimately extend the hit target over the image.
  // Probe the bitmap at nine points without dispatching any pointer event.
  let same=0,other=0,tested=0;
  for(const y of [.12,.5,.88])for(const x of [.12,.5,.88]){
    const px=b.x+x*b.w,py=b.y+y*b.h;
    if(px<0||py<0||px>=innerWidth||py>=innerHeight)continue;
    tested++;
    const target=hit(px,py);
    if(target&&target===button)same++;
    else if(target)other++;
  }
  return {tested,same,other,allSame:tested===9&&same===9};
}
function measure(panel,stage,img,button,expectedCrop){
  const result={stage:box(raw(stage))};
  const control=button?controlInfo(button):null;
  if(control)result.button=control.info;
  if(!img||!img.naturalWidth||!visible(img))return result;
  const css=getComputedStyle(img);
  const content=inner(img,true);
  const clip=inner(stage,false);
  const fit=css.objectFit,position=css.objectPosition,viewBox=css.objectViewBox||'none';
  const p=project({width:img.naturalWidth,height:img.naturalHeight,fit,position,viewBox,content,clip});
  const edges=[shape(stage),shape(img)];
  const area=roundedArea(p.visible,edges);
  const overlap=control?.info.painted?roundedArea(p.visible,[...edges,control.border]):0;
  const center=p.visible.x+p.visible.w/2,middle=p.visible.y+p.visible.h/2;
  const atCenter=!!control?.info.painted&&roundedArea(rect(center-.5,middle-.5,1,1),[control.border])>.5;
  result.image={width:img.naturalWidth,height:img.naturalHeight,fit,position,viewBox,visible:box(p.visible),
    ...sourceGeometry(p,img.naturalWidth,img.naturalHeight,expectedCrop),
    area:round(area),sourceInsetPct:round(100*p.sourceInset),layoutCropPct:round(100*p.layoutCrop),totalCropPct:round(100*p.totalCrop),
    overlapRaw:overlap,overlap:round(overlap),overlapPct:area?round(100*overlap/area):null,atCenter,hot:hotArea(p.visible,button)};
  result.overflow=raw(panel).w>document.documentElement.clientWidth+1||document.documentElement.scrollWidth>document.documentElement.clientWidth+1;
  return result;
}
module.exports={rect,intersect,project,sourceGeometry,normalizedRadii,roundedArea,measure,
  overlapArea,materialOverlap,subpixelOverlap,checkOverlap};
