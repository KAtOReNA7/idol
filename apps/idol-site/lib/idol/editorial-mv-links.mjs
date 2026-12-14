import {renderGroupInformation} from './group-information.mjs';

export function editorialRequest(data,hash,returnTo,routeCategory) {
  if(!hash)return null;
  const url=new URL(hash.slice(1),'https://artist.invalid');
  const [,page,id]=url.pathname.split('/');
  const groupId=data.group.id;
  if(page==='person')return {action:'open-member',groupId,memberId:decodeURIComponent(id),returnTo};
  const key=url.searchParams.get('detail');
  if(page!=='works'||!key)return null;
  const category=routeCategory(data,url.searchParams);
  if(category==='release'){
    const release=data.releases.find(row=>row.key===key);
    return {action:'open-release',groupId,releaseKey:key,releaseRecordId:release?.recordId??null,returnTo};
  }
  const video=data.works.find(row=>row.key===key&&row.type===category);
  return video?{action:'open-work',groupId,workId:video.id??null,videoId:video.videoId,
    videoType:video.videoType??null,slotType:video.type,returnTo}:null;
}

/** Keep the public editorial route as the focus key when a video can open its exact player. */
export function bindEditorialLinks({root, data, origin, artistUrl, nativeRequest, nativeHref, native}) {
  const routeKey=data.group.slug+'Route';
  for (const link of root.querySelectorAll('a[href^="#/"],a[data-'+data.group.slug+'-route]')) {
    const route = link.dataset[routeKey]??link.getAttribute('href');
    const local = artistUrl(data, route);
    if (!local) continue;
    link.dataset[routeKey] = route;
    const request = nativeRequest(route, origin);
    let destination = null;
    if (request?.slotType === 'MV' || request?.slotType === 'STAGE') {
      destination = nativeHref(data, request, native);
      if (!destination && request.slotType === 'MV') {
        destination = native?.pendingMvHref?.(request.workId, request.videoId, artistUrl(data, origin));
      }
    }
    if (destination) link.dataset.editorialFocusHref = local;
    else delete link.dataset.editorialFocusHref;
    const href=destination??local;
    if(link.getAttribute('href')!==href)link.setAttribute('href',href);
  }
}

// The cover's attribution and the release may share the video URL. Only
// retire the exact outbound watch action inside this action row.
function presentEditorialAction(root, button, sourceUrl, label) {
  const actions = root.querySelector('.detail-actions');
  const external = Array.from(actions?.querySelectorAll('a[target="_blank"]') ?? [])
    .find(link => link.getAttribute('href') === sourceUrl);
  external?.remove();
  button.textContent = label;
  button.classList.remove('button-outline');
  button.classList.add('primary');
  return actions;
}

export function presentEditorialStageAction(root, button, sourceUrl) {
  presentEditorialAction(root, button, sourceUrl, '站内观看舞台');
  button.dataset.editorialStageOpen = 'true';
}

export function presentEditorialMvAction(root, button, sourceUrl, ratingAllowed) {
  const actions = presentEditorialAction(root, button, sourceUrl, ratingAllowed?'站内观看与评分':'站内观看');
  if (actions && button.parentElement === actions && actions.firstElementChild !== button) actions.prepend(button);
  button.dataset.editorialMvOpen = 'true';
}

export function updateEditorialAccounts(root,data,accounts) {
  data.publicAccounts.splice(0,data.publicAccounts.length,...accounts);
  const current=root.querySelector('[data-home-module="information"]');
  if(!current)return;
  const template=root.ownerDocument.createElement('template');
  template.innerHTML=renderGroupInformation(data.group.slug,{social:accounts});
  const next=template.content.firstElementChild;
  if(!next||next.isEqualNode(current))return;
  const active=root.getRootNode().activeElement;
  const focus=current.contains(active)?active:null;
  const open=current.querySelector('details')?.open;
  const details=next.querySelector('details');
  if(details)details.open=Boolean(open);
  current.replaceWith(next);
  if(focus){
    const link=focus.getAttribute('href');
    const target=link?[...next.querySelectorAll('a[href]')].find(a=>a.getAttribute('href')===link):next.querySelector('summary');
    target?.focus({preventScroll:true});
  }
}

// The public media route stays the same while the host verifies the player.
function editorialMediaRoute(link) {
  if(link.dataset?.editorialFocusHref)return link.dataset.editorialFocusHref;
  if(!link.dataset?.ifeyeRoute&&!link.dataset?.iznaRoute)return null;
  const local=link.getAttribute('href');
  return local?.includes('&media=')?local:null;
}

// A homepage film and a timeline entry can point to the same exact video.
// Count only usable links in the owned root, including offscreen entries.
function editorialLinks(root,value) {
  return [...root.querySelectorAll('[data-editorial-focus-href],a[data-ifeye-route],a[data-izna-route]')].filter(link=>
    editorialMediaRoute(link)===value &&
    !link.closest('[hidden],[inert],[aria-hidden="true"]') &&
    link.checkVisibility?.({visibilityProperty:true})!==false);
}

export function editorialMvFocus(root,link) {
  const value=editorialMediaRoute(link);
  if(!value)return null;
  const occurrence=editorialLinks(root,value).indexOf(link);
  return occurrence>0?{kind:'href',value,occurrence}:{kind:'href',value};
}

export function restoreEditorialMvFocus(root,key) {
  if(key?.kind!=='href'||typeof key.value!=='string')return false;
  const occurrence=key.occurrence??0;
  if(!Number.isSafeInteger(occurrence)||occurrence<0)return false;
  const link=editorialLinks(root,key.value)[occurrence];
  if(!link)return false;
  link.focus({preventScroll:true});return true;
}

// A release card and a timeline entry can share the same public URL. Keep
// their position within the current artist's usable links, not the entire page.
function releaseLinks(root,value) {
  const slug=root.dataset?.astraReviewRoot;
  if(!slug||typeof value!=='string'||!value.startsWith('/artists/'+slug+'?section=works&release='))return null;
  return [...root.querySelectorAll('a[data-ifeye-route],a[data-izna-route]')].filter(link=>
    link.getAttribute('href')===value&&!link.disabled&&
    !link.closest('[hidden],[inert],[aria-hidden="true"]')&&
    link.checkVisibility?.({visibilityProperty:true})!==false);
}

export function editorialReleaseFocus(root,link) {
  const value=link?.getAttribute?.('href'),links=releaseLinks(root,value);
  if(!links)return undefined;
  const releaseIndex=links.indexOf(link);
  if(releaseIndex<0)return null;
  return links.length===1?{kind:'href',value}:{kind:'href',value,releaseIndex,releaseCount:links.length};
}

export function restoreEditorialReleaseFocus(root,key) {
  if(key?.kind!=='href'||key.occurrence!==undefined)return false;
  const links=releaseLinks(root,key.value);
  if(!links)return false;
  const {releaseIndex,releaseCount}=key;
  let target;
  if(releaseIndex===undefined&&releaseCount===undefined&&links.length===1)target=links[0];
  if(releaseCount===links.length&&releaseCount>1&&Number.isSafeInteger(releaseIndex))target=links[releaseIndex];
  // Never let the generic href fallback guess the first card after a change.
  (target??root.querySelector('main'))?.focus({preventScroll:true});
  return true;
}
