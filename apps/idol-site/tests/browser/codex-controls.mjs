// Imported by the Codex browser session. No browser binary, installed path or
// private runtime handle is read here. All DOM evaluations are read-only.
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

export async function withTab(iab,job){
  if(!iab?.tabs?.new)throw Error('需要传入 Codex 内置浏览器 iab');
  const viewport=await iab.capabilities.get('viewport');
  const tab=await iab.tabs.new();
  const controls={
    tab,read:fn=>tab.playwright.evaluate(fn),
    locator:selector=>tab.playwright.locator(selector),
    key:chord=>tab.ax.pressKey(null,chord),
    async resize(width,height=900){
      await viewport.set({width,height});
      await waitFor(async()=>await tab.playwright.evaluate(()=>innerWidth)===width,'实际浏览宽度 '+width);
    },
    async screenshot(directory,file,fullPage=false){
      if(!directory)return;
      const bytes=await tab.screenshot({fullPage});
      const extension=bytes[0]===0xff?'jpg':'png';
      await mkdir(directory,{recursive:true});
      await writeFile(join(directory,file+'.'+extension),bytes);
    },
  };
  try{return await job(controls);}
  finally{try{await viewport.reset();}finally{await tab.close();}}
}

export async function waitFor(read,label,ms=12000){
  const start=Date.now();
  do{
    const value=await read();
    if(value)return value;
    await new Promise(resolve=>setTimeout(resolve,80));
  }while(Date.now()-start<ms);
  throw Error('等待超时 · '+label);
}

export async function saveResult(directory,name,result){
  if(!directory)return;
  await mkdir(directory,{recursive:true});
  await writeFile(join(directory,name),JSON.stringify(result,null,2)+'\n');
}
export function verify(condition,label){
  if(!condition)throw Error(label);
}
export function localOrigin(value){
  const url=new URL(value);
  if(url.protocol!=='http:'||!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||
    !url.port||url.username||url.password)throw Error('只接受本机匿名验收页');
  return url.origin;
}
