'use strict';

// Use the border box for all layouts. The embedded browser can report an
// input clientWidth that already excludes padding. Keep it for diagnostics.
function horizontalBox(width,clientWidth,padding,border) {
  const paddingBox = width - border[1] - border[3];
  const contentWidth = Math.max(0,paddingBox - padding[1] - padding[3]);
  return {width,clientWidth,padding,border,contentWidth,
    clientMinusContent:clientWidth-contentWidth,clientMinusPaddingBox:clientWidth-paddingBox};
}

function visibleText({left,right,suffix=Infinity,align,textWidth}) {
  const start = align==='center' ? (left+right-textWidth)/2 :
    ['right','end'].includes(align) ? right-textWidth : left;
  const end = Math.min(right,suffix);
  const suffixOverText = start+textWidth > suffix+0.5;
  return {available:Math.max(0,end-left),textWidth:Math.ceil(textWidth),
    measuredTextWidth:textWidth,suffixIntrusion:Math.max(0,right-Math.max(suffix,left)),suffixOverText,
    fits:end>left && start>=left-0.5 && start+textWidth<=right+0.5 && !suffixOverText};
}

function targetSize({width,height}) {
  return {width,height,at24:width>=24 && height>=24,at44:width>=44 && height>=44};
}

function geometry(node) {
  const style=getComputedStyle(node);
  const sides=['Top','Right','Bottom','Left'];
  const padding=sides.map(side=>parseFloat(style['padding'+side]));
  const border=sides.map(side=>parseFloat(style['border'+side+'Width']));
  return horizontalBox(node.getBoundingClientRect().width,node.clientWidth,padding,border);
}

function paint(node, contrast) {
  const style=getComputedStyle(node);
  const {fg,bg,font,manual}=contrast(node);
  return {fg,bg,font,fill:style.webkitTextFillColor || style.color,rawBg:style.backgroundColor,
    ...(manual ? {opacity:style.opacity,manual} : {})};
}

function scoreFields(editor,contrast) {
  const ctx=document.createElement('canvas').getContext('2d');
  return [...editor.querySelectorAll('input[type=number]')].map(input=>{
    const empty=input.value==='';
    const value=empty ? input.placeholder : input.value;
    const style=getComputedStyle(input);
    const fontStyle=empty ? getComputedStyle(input,'::placeholder') : style;
    const box=geometry(input);
    const rect=input.getBoundingClientRect();
    const left=rect.left+box.border[3]+box.padding[3];
    const unit=input.closest('.score-input')?.querySelector('small');
    const suffix=unit?.getBoundingClientRect();
    ctx.font=[fontStyle.fontStyle,fontStyle.fontWeight,fontStyle.fontSize,fontStyle.fontFamily].join(' ');
    const spacing=parseFloat(fontStyle.letterSpacing) || 0;
    const textWidth=ctx.measureText(value).width+spacing*value.length;
    const overlaps=suffix && suffix.width>0 && suffix.right>left && suffix.top<rect.bottom && suffix.bottom>rect.top &&
      getComputedStyle(unit).visibility!=='hidden' && getComputedStyle(unit).opacity!=='0';
    const bounds=visibleText({left,right:left+box.contentWidth,align:style.textAlign,textWidth,
      suffix:overlaps ? suffix.left : undefined});
    return {name:input.getAttribute('aria-label'),value,empty,...box,...bounds,
      ...(contrast ? paint(input,contrast) : {font:parseFloat(style.fontSize)}),
      ...(empty ? {placeholderColor:fontStyle.color,placeholderFont:parseFloat(fontStyle.fontSize)} : {})};
  });
}

function touch(button) {
  return {name:button.getAttribute('aria-label') || button.textContent.trim(),
    ...targetSize(button.getBoundingClientRect()),disabled:button.disabled};
}

function readLayout(editor,contrast) {
  const style=getComputedStyle(editor);
  const fields=editor.querySelector('.editor-fields');
  const tracks=getComputedStyle(fields).gridTemplateColumns;
  // WOOAH uses flex on phones. A declared grid template can still have a
  // computed string there, including spaces inside minmax(0px, 1fr).
  const positions=[...fields.querySelectorAll(':scope > label')].map(el=>Math.round(el.getBoundingClientRect().left));
  const vars=Object.fromEntries(['ink','white','paper','line','rose','work-on-accent'].map(name=>
    [name,style.getPropertyValue('--'+name).trim()]));
  return {
    vars,editor:{...geometry(editor),...paint(editor,contrast)},
    fields:{width:fields.getBoundingClientRect().width,tracks,columns:new Set(positions).size},
    labels:[...fields.querySelectorAll('label > span')].map(el=>contrast(el)),
    unsaved:contrast(editor.querySelector('.unsaved')),
    inputs:scoreFields(editor,contrast),
    adjust:[...editor.querySelectorAll('.loona-score-stepper button')].map(touch),
    restore:[...editor.querySelectorAll('.score-recovery button')].map(touch),
  };
}

function readSubmit(button,contrast) {
  return {...touch(button),...paint(button,contrast)};
}

module.exports = {readLayout,readSubmit,scoreFields,horizontalBox,visibleText,targetSize};
