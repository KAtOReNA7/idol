import {editorialRequest,bindEditorialLinks,presentEditorialStageAction,presentEditorialMvAction,editorialMvFocus,restoreEditorialMvFocus,editorialReleaseFocus,restoreEditorialReleaseFocus,updateEditorialAccounts} from '../editorial-mv-links.mjs';
import {createAstraRuntime} from './runtime.mjs';
import {createIznaModule} from './izna.mjs';
import {groups,reviewPath,validRoute,readReviewUrl,artistUrl,nativeHref,reviewState,savedPosition,publicPosition,routeCategory} from './model.mjs';
import {deepActiveElement,focusKey,restoreFocus} from './focus.mjs';

const owners=new WeakMap();
const nativeActions=new Set(['open-member','open-work','open-rating']);
export function readIznaNavigationFocus(root){
  const active=deepActiveElement(root.ownerDocument),action=active?.dataset?.iznaNativeFocus;
  if(!root.contains(active))return null;
  return nativeActions.has(action)?{kind:'native',value:action}:editorialMvFocus(root,active)??editorialReleaseFocus(root,active)??focusKey(root);
}
export function restoreIznaNavigationFocus(root,key){
  if(key?.kind==='native'&&nativeActions.has(key.value)){
    const controls=[...root.querySelectorAll('[data-izna-native-focus]')];
    const button=controls.find(n=>n.dataset.iznaNativeFocus===key.value)
      ?? (key.value==='open-rating' && controls.find(n=>n.dataset.editorialStageOpen==='true'||n.dataset.editorialMvOpen==='true'));
    if(button&&!button.disabled&&!button.closest('[hidden],[inert],[aria-hidden="true"]')){button.focus({preventScroll:true});return true;}
    restoreFocus(root,null);return false;
  }
  if(!restoreEditorialReleaseFocus(root,key)&&!restoreEditorialMvFocus(root,key))restoreFocus(root,key?.occurrence===undefined?key:null);
  return true;
}
const reset=`:host{all:initial;display:block;min-width:0;isolation:isolate;color-scheme:light}
[data-astra-review-root]{display:block;min-width:0;direction:ltr;text-align:start;line-height:normal;letter-spacing:normal;font-size:16px}
[data-astra-review-root] *,[data-astra-review-root] *::before,[data-astra-review-root] *::after{box-sizing:border-box}
[data-astra-review-root] .astra-native-pending{margin:24px;padding:16px;border:1px solid currentColor;font:14px/1.6 Arial,sans-serif}
[data-astra-review-root] .astra-native-pending button{font:inherit;padding:8px}.astra-native-pending button:disabled{cursor:not-allowed}
[data-astra-review-root="izna"][data-astra-max-width~="767"] .home-hero-nav{flex-wrap:wrap}
/* Bebas Neue's zero advances 400 of 1000 units. Match it during font swap. */
[data-astra-review-root="izna"][data-astra-max-width~="767"] .home-hero-nav>a>span[lang="en"]{font-size-adjust:ch-width .4}
@media(prefers-reduced-motion:reduce){[data-astra-review-root] *,[data-astra-review-root] *::before,[data-astra-review-root] *::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}`;

/** Mount the accepted pages in an owned ShadowRoot; never reads a catalog/API.
 * The injected synchronous resolver must return an exact identity binding or null.
 */
export function mountIznaEditorial({host,data,resolveAsset,native,onStatus=()=>{},onHomeChange=()=>{}}) {
  const slug=data?.group?.slug,group=groups[slug],doc=host?.ownerDocument,win=doc?.defaultView;
  if(!win||!group||group.id!==data?.group?.id)throw new TypeError('Exact izna public input and host required');
  let lastAccounts=data.publicAccounts;
  data={...data,publicAccounts:[...(lastAccounts??[])]};
  owners.get(host)?.destroy();
  const shadow=host.shadowRoot??host.attachShadow({mode:'open'});
  if(shadow.childNodes.length)throw new Error('Refusing to overwrite an unowned ShadowRoot');
  const style=doc.createElement('style');style.textContent=reset;
  const root=doc.createElement('div');root.dataset.astraReviewRoot=slug;root.style.visibility='hidden';
  const informationStyle=doc.createElement('link');informationStyle.rel='stylesheet';informationStyle.href='/artist/group-information.css';
  shadow.append(style,informationStyle,root);
  const runtime=createAstraRuntime(win),editorial=createIznaModule(runtime);
  const path=reviewPath(slug),baseUrl=new URL(path+'/',win.location.origin).href;
  let handle=null,dead=false,mountedUrl=null,mountedRoute=null,replaying=false,settleStyles=null,deferredNativeFocus=null;
  let memberDirectory=null;
  let scrollFrame=null,restoreObserver=null,restoreTimer=null,restoreEpoch=0,restorePending=false;
  const frames=new Set(),off=[];
  const currentUrl=()=>win.location.pathname+win.location.search+win.location.hash;
  const navigationFocus=()=>readIznaNavigationFocus(root)??deferredNativeFocus;
  const restoreNavigationFocus=key=>{
    // A fresh native page mounts public content before its catalog response.
    // Retain only this finite key across that remount; new user input cancels it.
    deferredNativeFocus=restoreIznaNavigationFocus(root,key)?null:key;
  };
  const storageKey='izna.public-navigation.v1';
  const stored=()=>{try{const raw=win.sessionStorage.getItem(storageKey);return raw&&raw.length<=10000?publicPosition(data,JSON.parse(raw),currentUrl()):null;}catch{return null;}};
  const persist=(focus=navigationFocus())=>{if(dead||!mountedUrl||currentUrl()!==mountedUrl)return;const value=publicPosition(data,{url:mountedUrl,route:mountedRoute,y:win.scrollY,focus},mountedUrl);if(value)try{win.sessionStorage.setItem(storageKey,JSON.stringify(value));}catch{}};
  const listen=(node,type,fn,options)=>{if(dead)return;node.addEventListener(type,fn,options);off.push(()=>node.removeEventListener(type,fn,options));};
  const frame=fn=>{const id=win.requestAnimationFrame(()=>{frames.delete(id);if(!dead)fn();});frames.add(id);return id;};
  const remember=(focus=navigationFocus())=>{
    if(dead||!mountedUrl||currentUrl()!==mountedUrl)return;
    win.history.replaceState({...reviewState(win.history.state,mountedUrl,win.scrollY,focus),iznaRendererRoute:mountedRoute},'',mountedUrl);
  };
  const cancelRestore=()=>{restoreEpoch++;restorePending=false;restoreObserver?.disconnect();restoreObserver=null;if(restoreTimer!==null)win.clearTimeout(restoreTimer);restoreTimer=null;};
  const restore=saved=>{
    cancelRestore();const url=mountedUrl,epoch=restoreEpoch;
    // Drop a queued save from the outgoing page. Repeated wheel events on
    // the same page must still coalesce into one save of the final position.
    if(scrollFrame!==null){
      win.cancelAnimationFrame(scrollFrame);
      frames.delete(scrollFrame);
      scrollFrame=null;
    }
    // The renderer has already queued its own page work. Restore on the same
    // paint, then let ResizeObserver handle late changes in content height.
    restorePending=true;
    frame(()=>{
      if(epoch!==restoreEpoch)return;
      restorePending=false;
      if(currentUrl()!==url)return;
      const route=readReviewUrl(data,url),eventKey=route?.startsWith('#/timeline?')?new URLSearchParams(route.split('?')[1]).get('event'):null;
      const eventTarget=eventKey?[...root.querySelectorAll('[data-event-key]')].find(n=>n.dataset.eventKey===eventKey):null;
      restoreNavigationFocus(saved?.focus??(eventTarget?{kind:'event',value:eventKey}:null));
      const apply=()=>{if(!dead&&epoch===restoreEpoch&&mountedUrl===url&&currentUrl()===url)win.scrollTo({top:saved?.y??(eventTarget?Math.max(0,eventTarget.getBoundingClientRect().top+win.scrollY-20):0),behavior:'instant'});};
      apply();
      if(win.ResizeObserver){restoreObserver=new win.ResizeObserver(apply);restoreObserver.observe(root);}
      restoreTimer=win.setTimeout(cancelRestore,1500);
    });
  };
  const canRequest=request=>!dead&&currentUrl()===mountedUrl&&typeof native?.open==='function'&&!!nativeHref(data,request,native);
  const nativeRequest=(hash=mountedRoute,returnTo=hash)=>editorialRequest(data,hash,returnTo,routeCategory);
  const requestNative=(request,focus=navigationFocus())=>{
    if(!canRequest(request))return false;
    remember(focus);persist(focus);const href=nativeHref(data,request,native);
    const opened=native.open(Object.freeze({...request}),Object.freeze({href,resume:()=>{if(!dead)navigate(request.returnTo);}}))===true;
    if(!opened)try{win.sessionStorage.removeItem(storageKey);}catch{}
    return opened;
  };
  const pending=()=>{
    onHomeChange(mountedRoute==='#/home');
    bindEditorialLinks({root,data,origin:mountedRoute,artistUrl,nativeRequest,nativeHref,native});
    for(const input of root.querySelectorAll('input[type="search"]'))input.maxLength=200;
    for(const row of root.querySelectorAll('[data-event-key]')){
      const links=[...row.querySelectorAll('[data-izna-route]')].filter(a=>a.dataset.iznaRoute.includes('kind=MV')||a.dataset.iznaRoute.includes('kind=STAGE'));
      if(links.length&&!row.querySelector('[data-related-video-label]')){const label=doc.createElement('span');label.dataset.relatedVideoLabel='true';label.textContent='相关影像（各视频日期见详情）';links[0].before(label);}
    }
    root.querySelector('.astra-native-pending')?.remove();
    const request=nativeRequest();if(!request)return;
    const allowed=canRequest(request),section=doc.createElement('section');section.className='astra-native-pending';
    let button=root.querySelector('[data-open-work],[data-open-release]');
    if(!button){button=doc.createElement('button');button.type='button';button.dataset.astraNativeOpen='true';button.className='action';section.append(button);}
    button.textContent=request.action==='open-member'?'查看成员手帐 ↗':request.action==='open-release'?'查看发行记录 ↗':'查看作品手帐 ↗';
    if(request.slotType==='STAGE'){
      const stage=data.works.find(row=>row.type==='STAGE' && row.id===request.workId && row.videoId===request.videoId);
      presentEditorialStageAction(root,button,stage?.url);
    }
    button.dataset.iznaNativeFocus=request.action;
    button.disabled=!allowed;button.removeAttribute('aria-describedby');
    const mv=request.slotType==='MV';
    const ratingAllowed=mv&&allowed&&canRequest({...request,action:'open-rating'});
    if(mv){
      const film=data.works.find(row=>row.type==='MV'&&row.id===request.workId&&row.videoId===request.videoId);
      presentEditorialMvAction(root,button,film?.url,ratingAllowed);
    }
    if(!allowed||mv&&!ratingAllowed){
      const reason=doc.createElement('p');
      reason.id=root.getAttribute('data-astra-instance')+'--native-pending';
      reason.textContent=mv?(allowed?'此版本暂无可显示的评分。':'暂时无法打开这支 MV，请返回作品目录。')
        :request.slotType==='STAGE'?'本场暂时无法播放，可返回作品目录选择其他舞台。'
        :request.action==='open-release'?'发行资料可浏览，目前没有对应的手帐记录。':'暂无对应的手帐记录，仍可浏览本页资料。';
      button.setAttribute('aria-describedby',reason.id);section.append(reason);
    }
    if(section.childNodes.length)(request.action==='open-member'?root.querySelector('[data-member-native-slot]'):root.querySelector('main'))?.append(section);
  };
  function onNavigate(detail) {
    if(dead)return;
    if(!validRoute(data,detail.route))throw new Error('Unsupported review route');
    const previousRoute=mountedRoute;
    mountedRoute=detail.route;
    if(!replaying) {
      const target=artistUrl(data,detail.route);
      const backToMember=previousRoute?.startsWith('#/person/')&&memberDirectory?.url===target?memberDirectory:null;
      if(currentUrl()!==target)win.history.pushState({...reviewState(win.history.state,target,backToMember?.y??0,backToMember?.focus??null),iznaRendererRoute:detail.route},'',target);
      mountedUrl=target;pending();restore(backToMember);
      if(!detail.route.startsWith('#/person/'))memberDirectory=null;
    }else pending();
  }
  function updateCatalog(accounts,services) {
    if(dead)return;
    native=services;
    if(accounts!==lastAccounts){lastAccounts=accounts;updateEditorialAccounts(root,data,accounts);}
    if(mountedUrl&&currentUrl()===mountedUrl){
      const focus=navigationFocus();pending();
      if(focus?.kind==='native')restoreNavigationFocus(focus);
    }
  }
  const owner={destroy,inspect:()=>runtime.inspect()};owners.set(host,owner);
  function destroy() {
    if(dead)return;
    // A history/security failure must not retain this mount's resources.
    try{remember();}catch{}dead=true;settleStyles?.();cancelRestore();
    for(const id of frames)win.cancelAnimationFrame(id);frames.clear();
    for(const remove of off.splice(0))remove();
    try{handle?.destroy();}finally{
      handle=null;
      try{editorial.destroy();}finally{
        root.remove();style.remove();informationStyle.remove();
        if(owners.get(host)===owner)owners.delete(host);
      }
    }
  }
  const readInitial=readReviewUrl(data,currentUrl()),storedInitial=stored();
  if(storedInitial)try{win.sessionStorage.removeItem(storageKey);}catch{}
  const initial=validRoute(data,win.history.state?.iznaRendererRoute)&&artistUrl(data,win.history.state.iznaRendererRoute)===currentUrl()?win.history.state.iznaRendererRoute:storedInitial?.route??readInitial;
  const ready=(async()=>{
    try {
      if(!initial)throw new Error('页面地址无效，请从 izna 首页进入。');
      mountedRoute=initial;mountedUrl=artistUrl(data,initial);
      // Normalize the empty hash once, without dropping another history field.
      const saved=savedPosition(win.history.state,mountedUrl)??storedInitial;
      if(saved?.focus?.kind==='native'&&nativeActions.has(saved.focus.value))deferredNativeFocus=saved.focus;
      win.history.replaceState({...reviewState(win.history.state,mountedUrl,saved?.y??win.scrollY,saved?.focus??null),iznaRendererRoute:initial},'',mountedUrl);
      handle=editorial.mount({element:root,data,baseUrl,cssUrl:new URL('/artist/izna/native-v3/izna.css',win.location.origin).href,
        initialRoute:initial,syncHash:false,requireHostCapabilities:true,
        // ALWAYS supply a resolver: no localSrc, public URL or network fallback.
        resolveAsset:(asset,context)=>typeof resolveAsset==='function'?resolveAsset(asset,context):null,
        canRequest,onRequest:requestNative,onNavigate});
      pending();
      const link=[...shadow.querySelectorAll('link[data-astra-owned]')].find(n=>n.dataset.astraOwned===root.getAttribute('data-astra-instance'));
      if(!link)throw new Error('Owned stylesheet is missing');
      await new Promise((resolve,reject)=>{
        let timer=null,done=false;
        const settle=error=>{
          if(done)return;
          done=true;
          if(timer!==null)win.clearTimeout(timer);
          link.onload=null;link.onerror=null;settleStyles=null;
          if(error)reject(error);else resolve();
        };
        settleStyles=()=>settle();link.onload=()=>settle();link.onerror=()=>settle(new Error('本团样式未能载入，请重新进入。'));
        timer=win.setTimeout(()=>settle(new Error('本团样式加载超时，请重新进入。')),15000);
        if(link.sheet)settle();
      });
      if(dead)return {status:'destroyed'};
      root.style.removeProperty('visibility');
      onStatus('');
      if(saved)restore(saved);
      return {status:'mounted'};
    }catch(error){destroy();throw error;}
  })();
  function navigate(hash,source) {
    if(dead||!validRoute(data,hash)||currentUrl()!==mountedUrl)return false;
    if(mountedRoute?.split('?')[0]==='#/members'&&hash.startsWith('#/person/')){
      memberDirectory={url:mountedUrl,y:win.scrollY,focus:{kind:'href',value:artistUrl(data,hash)}};
    }
    remember(editorialReleaseFocus(root,source));handle?.navigate(hash);return true;
  }
  const changed=()=>{
    if(dead||currentUrl()===mountedUrl)return;
    const queryRoute=readReviewUrl(data,currentUrl());
    const hash=validRoute(data,win.history.state?.iznaRendererRoute)&&artistUrl(data,win.history.state.iznaRendererRoute)===currentUrl()?win.history.state.iznaRendererRoute:queryRoute;
    if(!hash){destroy();onStatus('已离开本团审阅。');return;}
    mountedUrl=currentUrl();mountedRoute=hash;const saved=savedPosition(win.history.state,mountedUrl);
    replaying=true;try{handle?.navigate(hash);pending();}finally{replaying=false;}
    restore(saved);
  };
  listen(win,'popstate',changed);listen(win,'hashchange',changed);listen(win,'artist-location-change',changed);
  listen(win,'pagehide',()=>remember());
  listen(win,'pageshow',event=>{if(event.persisted&&!dead)restore(savedPosition(win.history.state,mountedUrl));});
  listen(win,'scroll',()=>{
    if(scrollFrame!==null||restorePending||restoreObserver)return;
    scrollFrame=frame(()=>{scrollFrame=null;remember();});
  },{passive:true});
  for(const name of ['wheel','touchstart','pointerdown','keydown'])listen(win,name,()=>{deferredNativeFocus=null;cancelRestore();},{passive:true});
  listen(root,'click',event=>{
    const nativeControl=event.target.closest?.('[data-astra-native-open]');
    if(nativeControl){event.preventDefault();const request=nativeRequest();if(request&&!nativeControl.disabled)requestNative(nativeControl.dataset.astraNativeOpen==='open-rating'?{...request,action:'open-rating'}:request);return;}
    const a=event.target.closest?.('a[href]');if(!a)return;
    const href=a.getAttribute('href');
    if(a.dataset.editorialFocusHref){
      const focus=editorialMvFocus(root,a);
      if(event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){
        const request=nativeRequest(a.dataset.iznaRoute,mountedRoute);
        if(request&&canRequest(request)){
          event.preventDefault();
          if(!requestNative(request,focus))navigate(a.dataset.iznaRoute);
        }else{remember(focus);persist(focus);}
      }
      event.stopImmediatePropagation();return;
    }
    if(a.dataset.iznaRoute){
      if(event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){
        event.preventDefault();event.stopImmediatePropagation();navigate(a.dataset.iznaRoute,a);
      }else remember({kind:'href',value:href});
      return;
    }
    if(href?.startsWith('#/')&&!validRoute(data,href)){event.preventDefault();event.stopImmediatePropagation();return;}
    remember({kind:'href',value:href});
  },true);
  listen(root,'submit',()=>remember(),true);
  return Object.freeze({ready,root,shadow,navigate,updateCatalog,destroy,inspect:owner.inspect});
}
