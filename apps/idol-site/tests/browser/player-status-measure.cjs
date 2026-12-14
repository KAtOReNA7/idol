'use strict';

const round=value=>Math.round(value*1000)/1000;
const rgb=([r,g,b])=>[r,g,b].map(Math.round);
function over([r,g,b,a=1],background){
  return [r,g,b].map((channel,i)=>channel*a+background[i]*(1-a));
}
function luminance(color){
  return color.map(v=>v/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4)
    .reduce((sum,v,i)=>sum+v*[0.2126,0.7152,0.0722][i],0);
}
function ratio(fg,bg){
  const a=luminance(fg),b=luminance(bg);
  return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
}
// Resolve solid and translucent backgrounds inside each ancestor's opacity
// group. Calculate the text pixel and its background pixel independently.
function compose(text,layers,canvas=[255,255,255]){
  function paint(index,under,ink){
    const {bg,opacity=1}=layers[index];
    const base=over(bg,under);
    const result=index?paint(index-1,base,ink):over(ink,base);
    return over([...result,opacity],under);
  }
  const fg=paint(layers.length-1,canvas,text);
  const bg=paint(layers.length-1,canvas,[0,0,0,0]);
  return {fg:rgb(fg),bg:rgb(bg),ratio:ratio(fg,bg)};
}
function channels(value){
  if(/^rgba?\(/.test(value))return value.match(/[\d.]+/g).map(Number);
  const ctx=document.createElement('canvas').getContext('2d');
  ctx.fillStyle=value;ctx.fillRect(0,0,1,1);
  const [r,g,b,a]=ctx.getImageData(0,0,1,1).data;
  return [r,g,b,a/255];
}
function contrast(node,icon=false){
  const style=getComputedStyle(node);
  const fill=icon?style.color:style.webkitTextFillColor||style.color;
  const layers=[],manual=[];
  let transparentGroup=false;
  for(let current=node;current;current=current.parentElement){
    const css=getComputedStyle(current);
    const bg=channels(css.backgroundColor),opacity=Number(css.opacity);
    if(css.backgroundImage!=='none')manual.push('图片或渐变背景');
    if(css.mixBlendMode!=='normal'||css.filter!=='none')manual.push('滤镜或混合模式');
    for(const pseudo of ['::before','::after']){
      const value=getComputedStyle(current,pseudo);
      if(!['none','normal'].includes(value.content)&&value.display!=='none'&&
        (value.backgroundImage!=='none'||channels(value.backgroundColor)[3]!==0))manual.push('伪元素背景');
    }
    layers.push({bg,opacity});
    if(opacity<1)transparentGroup=true;
    if((bg[3]??1)===1&&!transparentGroup){
      // An opaque child hides ancestor backgrounds but can still inherit
      // group opacity or filters. Keep walking only when needed.
      let affected=false;
      for(let parent=current.parentElement;parent;parent=parent.parentElement){
        const s=getComputedStyle(parent);
        if(Number(s.opacity)!==1||s.filter!=='none'||s.mixBlendMode!=='normal'){affected=true;break;}
      }
      if(!affected)break;
    }
  }
  const painted=compose(channels(fill),layers);
  const font=parseFloat(style.fontSize),weight=parseFloat(style.fontWeight);
  const threshold=icon||font>=24||(font>=18.667&&weight>=700)?3:4.5;
  return {...painted,ratio:round(painted.ratio),threshold,font,weight,fill,
    pass:painted.ratio>=threshold&&!manual.length,...(manual.length?{manual:[...new Set(manual)]}:{})};
}
function overlaps(a,b,tolerance=1){
  return Math.min(a.right,b.right)-Math.max(a.left,b.left)>tolerance&&
    Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>tolerance;
}
function outside(a,b){
  return a.left<b.left-1||a.top<b.top-1||a.right>b.right+1||a.bottom>b.bottom+1;
}
function box(node){
  const {x,y,width,height}=node.getBoundingClientRect();
  return {x:round(x),y:round(y),width:round(width),height:round(height)};
}
function accessibleName(node){
  const labelled=node.getAttribute('aria-labelledby')?.split(/\s+/).map(id=>document.getElementById(id)?.textContent??'').join(' ').trim();
  if(labelled)return labelled;
  const explicit=node.getAttribute('aria-label')?.trim();
  if(explicit)return explicit;
  const copy=node.cloneNode(true);
  for(const hidden of copy.querySelectorAll('[aria-hidden="true"],[hidden]'))hidden.remove();
  return copy.textContent.replace(/\s+/g,' ').trim()||node.title||'';
}
function labelInfo(name,action,song){
  const expected=action==='cover'?/封面|预览图|图片/:/视频|舞台|MV/i;
  return {name,objectNamed:expected.test(name),songNamed:name.toLowerCase().includes(song.toLowerCase())};
}
function textRects(node){
  const range=document.createRange();
  range.selectNodeContents(node);
  return [...range.getClientRects()].filter(rect=>rect.width>1&&rect.height>1);
}
function readTheme(panel){
  const node=panel.querySelector('.video-stage');
  const css=getComputedStyle(node);
  const sides=['Top','Right','Bottom','Left'];
  const vars=Object.fromEntries(['--ink','--paper','--white','--rose','--work-on-accent'].map(name=>
    [name,css.getPropertyValue(name).trim()]));
  const painted=contrast(node);
  return {vars,stage:{background:css.backgroundColor,paintedBackground:painted.bg,backgroundImage:css.backgroundImage,
    border:sides.map(side=>parseFloat(css['border'+side+'Width'])),
    borderColor:sides.map(side=>css['border'+side+'Color']),
    padding:sides.map(side=>parseFloat(css['padding'+side])),manual:painted.manual}};
}
function readStatus(panel,state,song){
  const stage=panel.querySelector('.video-stage');
  const region=stage.parentElement;
  const viewport=document.documentElement;
  const stageRect=stage.getBoundingClientRect();
  const regionRect=region.getBoundingClientRect();
  const nodes=[...region.querySelectorAll('.video-cover-retry,.video-play,.video-reload')];
  const problems=[];
  const manual=[];
  const buttons=nodes.map(control=>{
    const action=control.matches('.video-play')?'play':control.matches('.video-cover-retry')?'cover':'reload';
    const rect=control.getBoundingClientRect();
    const hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
    const name=labelInfo(accessibleName(control),action,song);
    const label=control.querySelector('span');
    const iconOnly=!!label&&label.getBoundingClientRect().width<=1;
    const text=iconOnly?control.querySelector('svg')??control:label??control;
    const paint=contrast(text,iconOnly);
    const enabled=control.matches('button:not(:disabled)')&&control.tabIndex>=0&&
      !control.closest('[inert],[aria-hidden=true],[aria-disabled=true]')&&getComputedStyle(control).visibility==='visible';
    const hitCenter=!!hit&&control.contains(hit);
    const at24=rect.width>=24&&rect.height>=24,at44=rect.width>=44&&rect.height>=44;
    if(!enabled||!hitCenter||!at24)problems.push(action+'-target');
    if(!name.name||!name.objectNamed)problems.push(action+'-name');
    if(outside(rect,action==='reload'?regionRect:stageRect)||rect.left< -1||rect.right>viewport.clientWidth+1||
      control.scrollWidth>control.clientWidth+1||control.scrollHeight>control.clientHeight+1)problems.push(action+'-overflow');
    if(!paint.pass)(paint.manual?manual:problems).push(action+'-contrast');
    return {action,...name,...box(control),enabled,hitCenter,at24,at44,iconOnly,paint};
  });
  for(let i=0;i<nodes.length;i++)for(const other of nodes.slice(i+1)){
    if(overlaps(nodes[i].getBoundingClientRect(),other.getBoundingClientRect()))problems.push('buttons-overlap');
  }
  const checkText=[];
  const fallback=stage.querySelector('.video-cover-fallback');
  if(fallback){
    const inner=[...fallback.querySelectorAll('span,small,p,strong')].filter(el=>!el.querySelector('span,small,p,strong'));
    checkText.push(...(inner.length?inner:[fallback]));
  }
  checkText.push(...region.querySelectorAll('.video-start-notice,.video-source-credit'));
  const texts=checkText.map((node,index)=>{
    const kind=node.matches('.video-source-credit')?'credit':node.matches('.video-start-notice')?'notice':
      node.matches('small')?'hint':node.closest('[role=status]')?'error':'title';
    const paint=contrast(node);
    const rects=textRects(node);
    const bound=node.closest('.video-stage')?stageRect:regionRect;
    const clipped=node.scrollWidth>node.clientWidth+1&&node.clientWidth>0||node.scrollHeight>node.clientHeight+1&&node.clientHeight>0;
    const overflow=!rects.length||rects.some(rect=>outside(rect,bound)||rect.left< -1||rect.right>viewport.clientWidth+1);
    const under=nodes.flatMap((button,i)=>rects.some(rect=>overlaps(rect,button.getBoundingClientRect()))?[buttons[i].action]:[]);
    if(overflow||clipped)problems.push(kind+'-overflow');
    if(under.length)problems.push(kind+'-under-'+under.join('-'));
    if(!paint.pass)(paint.manual?manual:problems).push(kind+'-contrast');
    if(checkText.slice(index+1).some(other=>textRects(other).some(rect=>rects.some(line=>overlaps(rect,line)))))problems.push(kind+'-text-overlap');
    return {kind,text:node.textContent.trim(),...box(node),paint,overflow,clipped,under};
  });
  const counts=Object.fromEntries(['cover','play','reload'].map(action=>[action,buttons.filter(btn=>btn.action===action).length]));
  const expected=state==='cover'?[1,1,0]:state==='again'?[0,1,0]:[0,0,1];
  if(!Object.values(counts).every((value,i)=>value===expected[i]))problems.push('button-count');
  if(stageRect.left< -1||stageRect.right>viewport.clientWidth+1)problems.push('stage-overflow');
  return {state,width:innerWidth,clientWidth:viewport.clientWidth,pageWidth:viewport.scrollWidth,stage:box(stage),
    buttons,counts,texts,problems:[...new Set(problems)],manual:[...new Set(manual)]};
}
module.exports={over,luminance,ratio,compose,contrast,overlaps,outside,labelInfo,readStatus,readTheme};
