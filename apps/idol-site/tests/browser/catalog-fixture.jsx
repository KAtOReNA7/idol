// Exercise the real route, styles, access context and menus. Never read account data.
import {createRoot} from 'react-dom/client';
import '../../app/globals.css';
import App from '../../app/page';
import {PublicAccessProvider} from '../../components/public-access';
import {projectPublicCatalog} from '../../lib/idol/public-catalog';
import {catalogAccessHeader} from '../../lib/idol/work-catalog-request';

export const scenario=document.documentElement.dataset.fixtureScenario;
export const owner=scenario==='guards'||scenario==='records-owner';
export const recordField=()=>document.querySelector(owner
  ? 'main input[aria-label="搜索我的已保存记录"]'
  : 'main input[aria-label="搜索公开记录"]');
export const groups=()=>document.querySelectorAll('#group-index-results button[data-browse-anchor]');
export const frames=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
export const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export const requests=[];
export const checks=[];
export const dialogs={confirms:0,alerts:0};
window.confirm=()=>{dialogs.confirms++;return false;};
window.alert=()=>{dialogs.alerts++;};

export function mount(){
  const root=createRoot(document.querySelector('#fixture'));
  root.render(<PublicAccessProvider canEdit={owner}><App/></PublicAccessProvider>);
  return root;
}

export function mockCatalog(read){
  window.fetch=async(input,options={})=>{
    const url=String(input),method=options.method??'GET';
    requests.push({url,method});
    if(method==='GET'&&url.startsWith('/api/catalog?')){
      const data=await read();
      return Response.json(owner?data:projectPublicCatalog(data),{headers:{[catalogAccessHeader]:owner?'owner':'public'}});
    }
    if(owner&&method==='GET'&&url==='/api/status')return Response.json({source:'feishu'});
    if(owner&&method==='GET'&&url.startsWith('/api/records?')){
      const params=new URL(url,location.href).searchParams;
      const table=params.get('table'),recordId=params.get('id');
      const row=(await read())[table]?.find(item=>item.id===recordId);
      if(!row)throw Error('Unknown synthetic record '+recordId);
      const {note='',score=null,stageScore=null,watched='',stylingScore=null,memory='',favorite=null}=row;
      const values=table==='works'?{note,score,stageScore,watched}:table==='ratings'?{note,score,stylingScore,memory}:
        table==='members'?{note,favorite}:{note};
      return Response.json({table,recordId,values,revision:'a'.repeat(64),watchedOptions:table==='works'?['未观看','已观看']:[]});
    }
    if(scenario==='guards'&&url==='/api/save'&&method==='POST'){
      return Response.json({error:'SAVE_UNCERTAIN'},{status:503});
    }
    throw Error('Blocked fixture request '+method+' '+url);
  };
}

export async function until(fn,label,timeout=9000){
  const start=performance.now();
  while(!fn()){
    if(performance.now()-start>timeout)throw Error('等待超时 · '+label);
    await delay(25);
  }
  await frames();
}
export function assert(ok,label){
  if(!ok)throw Error(label);
  checks.push(label);
}
export function report(status,error,extra={}){
  const result={status,scenario,owner,width:innerWidth,checks,requests,...extra,error:error?.stack??error};
  document.querySelector('#results').textContent=JSON.stringify(result);
  document.title=status+' · '+scenario;
}
export function runFixture(run,extra=()=>({})){
  const fail=error=>report('failed',error,extra());
  window.addEventListener('error',event=>{if(event.error)fail(event.error);});
  window.addEventListener('unhandledrejection',event=>fail(event.reason));
  run().then(()=>{
    if(document.querySelector('#results').textContent==='running')report('passed',undefined,extra());
  }).catch(fail);
}

const visible=node=>node?.getClientRects().length>0&&!node.closest('[hidden],[inert],dialog:not([open])');
export function button(label,root=document.querySelector('main')){
  return [...root.querySelectorAll('button')].find(node=>visible(node)&&
    (node.getAttribute('aria-label')===label||node.textContent.trim()===label));
}
export async function navigate(label){
  let nav=document.querySelector('#music-sidebar nav[aria-label="主导航"]');
  if(!visible(nav)){
    const quick=button(label,document.querySelector('nav[aria-label="快捷导航"]'));
    if(quick){quick.click();await frames();return;}
    button('打开导航',document).click();
    await until(()=>document.querySelector('dialog[open] nav[aria-label="主导航"]'),'手机导航');
    nav=document.querySelector('dialog[open] nav[aria-label="主导航"]');
  }
  const destination=button(label,nav);
  if(!destination)throw Error('未找到可见导航 · '+label);
  destination.click();
  await frames();
}
export function takeover(node){
  node.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
}
export async function focusCard(node){
  takeover(node);
  node.scrollIntoView({behavior:'instant',block:'center'});
  node.focus({preventScroll:true});
  window.dispatchEvent(new Event('scroll'));
  await frames();
  return {key:node.dataset.browseAnchor,y:scrollY};
}
export async function input(node,value){
  if(!visible(node))throw Error('没有可见输入框 · '+value);
  takeover(node);
  node.focus({preventScroll:true});
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(node,value);
  node.dispatchEvent(new Event('input',{bubbles:true}));
  await frames();
}
export async function select(label,value){
  const node=document.querySelector('main select[aria-label="'+label+'"]');
  if(!visible(node)){
    button('更多筛选').click();
    await until(()=>visible(node),'显示筛选 · '+label);
  }
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(node,value);
  node.dispatchEvent(new Event('change',{bubbles:true}));
  await frames();
}
