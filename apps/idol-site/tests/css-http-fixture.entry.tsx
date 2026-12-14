// Synthetic visual specimen; actual production stylesheet hook and compiled CSS.
import {useLayoutEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {useExperienceStyles} from '../components/use-experience-styles';
type Theme={slug:string;className:string;href:string};
type RequestRow={path:string;scenario?:string;attempt?:number;delaySeconds?:number;status:number|null;finishedAt?:string};
type FixtureLog={requests:RequestRow[];scenarioCounts:Record<string,number>};
type Result={name:string;status:'pass'|'fail';detail?:unknown;error?:string};
const manifest:{artists:Theme[];themes:{slug:string;href:string}[];fontPaths:string[]}=await fetch('/manifest.json').then(r=>r.json());
const readLog=async():Promise<FixtureLog>=>fetch('/fixture-log.json').then(r=>r.json());
const findLink=(href:string)=>[...document.querySelectorAll<HTMLLinkElement>('link[rel=stylesheet]')].find(x=>x.getAttribute('href')===href);
let api:ReturnType<typeof useExperienceStyles>&{href?:string;theme:Theme|null;select:(theme:Theme|null,href?:string)=>void};
const results:Result[]=[];
let running=false;
const pause=(ms:number)=>new Promise(r=>setTimeout(r,ms));
async function until(fn:()=>boolean,label:string,ms=6000){const start=performance.now();while(!fn()){if(performance.now()-start>ms)throw Error('Timeout: '+label);await pause(25);}await pause(60);}
function check(ok:unknown,label:string){if(!ok)throw Error(label);}
function report(){const value={status:running?'running':results.some(x=>x.status==='fail')?'fail':results.length?'pass':'idle',viewport:{width:innerWidth,height:innerHeight},results};Object.assign(window,{__cssHttpResults:value});document.title=value.status.toUpperCase()+' · HTTP CSS fixture';document.querySelector('#http-results')!.textContent=JSON.stringify(value,null,2);}
async function select(theme:Theme|null,href=theme?.href){api.select(theme,href);await until(()=>api.href===href&&api.theme?.slug===theme?.slug,'selection');}
function App(){
 const [theme,setTheme]=useState<Theme|null>(null),[href,setHref]=useState<string|undefined>();
 const {phase,retry}=useExperienceStyles(href);
 useLayoutEffect(()=>{
   api={phase,href,theme,retry,select(next,url){setTheme(next);setHref(url);}};
 },[phase,href,theme,retry]);
 const klass=theme?'work-experience '+theme.className:'music-experience';
 return <><aside className="qa-controls"><h1>真实 HTTP CSS 验收</h1>
 <p>使用合成数据、生产样式加载器、构建后的 CSS 和字体。无生产 API、图片或视频。</p>
 <label>主题 <select aria-label="验收主题" value={theme?.slug??'home'} onChange={e=>{
   const next=manifest.artists.find(artist=>artist.slug===e.target.value)??null;
   api.select(next,next?.href);
 }}>
 <option value="home">首页（无需作品样式）</option>
 {manifest.artists.map(artist=><option key={artist.slug} value={artist.slug}>{artist.slug}</option>)}
 </select></label>
 <p id="http-phase" aria-live="polite">{phase} · {href??'无需作品样式'}</p>
 <button onClick={()=>void run()}>运行全部真实 HTTP 检查（约 30 秒）</button>
 <button onClick={retry} disabled={!href}>仅重试当前样式</button>
 <details><summary>逐项结果与路径</summary><pre id="http-results"/></details></aside>
 <div className={klass} data-selected-theme={theme?.slug??'home'}><header className="header"><span className="brand">stage.</span><nav>仅本地合成主题样本</nav></header><main>
 {phase==='loading'||phase==='error'?<div role="status" className="qa-status">{phase==='error'?'真实CSS请求失败或超时，可重试。':'等待真实CSS加载…'}<button onClick={retry}>重试</button></div>:null}
 <div data-browse-content inert={phase==='loading'||phase==='error'} style={{visibility:phase==='loading'||phase==='error'?'hidden':'visible'}}><section className="detail"><button className="back">返回合成作品库</button><div className="work-detail-top"><div><div className="video-stage"><span>无媒体请求 · Synthetic video placeholder</span></div><p className="video-caption">此处不放 iframe，不调用生产媒体</p></div><aside className="work-aside"><span className="eyebrow">SYNTHETIC MUSIC VIDEO</span><h1>Theme sample 示例作品</h1><div className="tags"><span>{theme?.slug??'home'}</span><span>合成数据</span></div><div className="work-score"><span>展示分数</span><strong>8.5</strong></div><div className="editor"><div className="editor-heading">仅显示布局，不保存</div><div className="editor-fields"><label><span>合成分数</span><input aria-label="合成分数" defaultValue="8.5"/></label><label className="wide"><span>合成备注</span><textarea aria-label="合成备注" defaultValue="字体、布局与换主题可见性检查。"/></label></div></div></aside></div><section className="section"><h2>字体与响应式检查</h2><p>ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789 女团作品记录。This specimen is not a full artist-page visual acceptance.</p></section></section></div></main></div></>;
}
createRoot(document.querySelector('#root')!).render(<App/>);
async function caseOf(name:string,fn:()=>Promise<unknown>){try{const detail=await fn();results.push({name,status:'pass',detail});}catch(e){results.push({name,status:'fail',error:String(e)});}report();}
async function run(){if(running)return;running=true;results.length=0;report();const id=Date.now()+'-'+Math.random().toString(16).slice(2);const [a,b]=manifest.artists;
 await caseOf('native 404 → same URL retry → actual compiled CSS success',async()=>{const href='/fault/once404/'+a.href.split('/').at(-1)+'?case='+id;await select(a,href);await until(()=>api.phase==='error','native 404');api.retry();await until(()=>api.phase==='ready','404 retry');return {href,phase:api.phase};});
 await caseOf('real 15s deadline → new retry link → switch B before late A response → return A ready',async()=>{
 const href='/fault/timeout/'+a.href.split('/').at(-1)+'?case='+id;const start=performance.now();await select(a,href);
 const original=findLink(href);check(original?.isConnected,'missing first timeout link');
 await until(()=>api.phase==='error','15-second timeout',17000);const elapsed=performance.now()-start;check(elapsed>=14500&&elapsed<17000,'deadline not approximately15s: '+elapsed);check(!original?.isConnected,'timed-out original link remains attached');
 api.retry();await until(()=>api.phase==='loading','retry starts while original HTTP still in flight');
 const retryLink=findLink(href);
 if(!retryLink||retryLink===original)throw Error('retry must create a new link');
 await select(b);await until(()=>api.phase==='ready','B ready before late A');const switchedAt=Date.now();
 await pause(Math.max(0,19500-(performance.now()-start)));check(api.href===b.href&&api.phase==='ready','late A response changed B');
 const log=await readLog();const initial=log.requests.find(x=>x.path.includes('case='+id)&&x.scenario?.startsWith('timeout/')&&x.attempt===1);
 if(initial?.status!==200||!initial.finishedAt||!(Date.parse(initial.finishedAt)>switchedAt))throw Error('A response did not actually finish after B switch');
 await select(a,href);await until(()=>api.phase==='ready','return A uses completed retry asset');check(retryLink.sheet,'retry link has no native loaded sheet');
 return {href,elapsedMs:Math.round(elapsed),switchedAt,initialFinishedAt:initial.finishedAt,newLink:true,oldDetached:true,returnedReady:true,transport:'same-URL requests may be coalesced by the browser'};
 });
 await caseOf('real delayed A → B → A uses same pending asset',async()=>{const href='/fault/delay/'+a.href.split('/').at(-1)+'?case='+id;await select(a,href);check(api.phase==='loading','A must be pending');await select(b);await until(()=>api.phase==='ready','B cached');await select(a,href);await until(()=>api.phase==='ready','A completes');return {href};});
 await caseOf('Every group uses its production work class and compiled stylesheet',async()=>{
   const loaded=[];
   for(const theme of manifest.artists){
     await select(theme);await until(()=>api.phase==='ready',theme.slug+' stylesheet');
     const link=findLink(theme.href);
     if(!link?.sheet)throw Error('missing CSSStyleSheet '+theme.slug);
     const selected=document.querySelector<HTMLElement>('[data-selected-theme]');
     check(selected?.dataset.selectedTheme===theme.slug&&selected.className==='work-experience '+theme.className,'wrong group or class '+theme.slug);
     loaded.push({slug:theme.slug,href:theme.href,rules:link.sheet.cssRules.length});
   }
   const files=new Set(loaded.map(row=>row.href));
   check(loaded.length===manifest.artists.length&&manifest.themes.every(asset=>files.has(asset.href)),'incomplete theme inventory');
   return loaded;
 });
 await caseOf('all compiled local font resources return bytes and decode as FontFace',async()=>{const loaded=[];for(const [i,path] of manifest.fontPaths.entries()){const response=await fetch(path);check(response.ok,'font HTTP '+path);const bytes=await response.arrayBuffer();check(bytes.byteLength>0,'font empty '+path);const face=new FontFace('FixtureFont'+i,bytes);await face.load();check(face.status==='loaded','font decode '+path);loaded.push({path,bytes:bytes.byteLength,status:face.status});}return loaded;});
 await caseOf('Home requires no work stylesheet',async()=>{
   const count=document.querySelectorAll('link[rel=stylesheet]').length;
   await select(null);check(api.phase==='not-required','home waits for work CSS');
   check(document.querySelectorAll('link[rel=stylesheet]').length===count,'home created an extra stylesheet');
   return {home:true};
 });
 await caseOf('server confirms actual first404, slow response, retry and paths',async()=>{
 const log=await readLog();
 const requests=log.requests.filter(x=>x.path.includes('case='+id));
 const fault=requests.filter(x=>x.scenario?.startsWith('once404/'));
 check(fault.some(x=>x.attempt===1&&x.status===404),'missing real first404');
 check(fault.some(x=>x.attempt===2&&x.status===200),'missing actual404 retry200');
 const slow=requests.filter(x=>x.scenario?.startsWith('timeout/'));
 check(slow.some(x=>x.attempt===1&&x.delaySeconds===18),'missing actual18s request');
 check(slow.some(x=>x.status===200),'missing actual timeout-path200 completion');
 check(slow.length===1||slow.some(x=>x.attempt===2&&x.status===200),'unexpected retry transport failure');
 check(requests.filter(x=>x.scenario?.startsWith('delay/')).length===1,'A-B-A issued duplicate delayed request');
 return {requests,scenarioCounts:log.scenarioCounts};
 });
 running=false;report();
}
