import {readInsightsViewState, type InsightsViewState} from './personal-insights/view-state';
import {safeArtistReturn} from './artist-navigation';
import {newHomeRotation,validHomeRotation,type HomeRotation} from './home-rotation';
export type Nav='home'|'works'|'members'|'groups'|'insights'|'records';
export type Route={nav:Nav;work:string|null;member:string|null;video:'mv'|'stage';groupId?:string|null;artistReturn?:string|null};
export type WorkSort='default'|'release-desc'|'release-asc'|'score-desc';
export type BrowseFilters={search:string;group:string;generation:string;queue:string;stageFilter:string;limit:number;page?:number;pageSize?:24|48;company?:string;watch?:string;sort?:WorkSort};
export type WatchSequence={ids:string[];label:string;filters:BrowseFilters;memberId?:string};
export type BrowseEntry={version:1;insights?:InsightsViewState;home?:HomeRotation;groupLists?:Record<string,BrowseFilters>;position:number;route:Route;lists:Record<Nav,BrowseFilters>;listScroll:Record<Nav,number>;scrollY:number;sequence?:WatchSequence;groupIndexFocus?:string;libraryFocus?:string;anchor?:{id:string;offset:number};from?:{position:number;label:string}};
export const defaultFilters=():BrowseFilters=>({sort:'default',watch:'all',search:'',group:'all',generation:'all',queue:'all',stageFilter:'all',limit:24});
const navs:Nav[]=['home','works','members','groups','insights','records'];
export function readRoute(url:string):Route{const p=new URL(url,'https://site.invalid').searchParams;return {nav:navs.includes(p.get('view') as Nav)?p.get('view') as Nav:'home',work:p.get('work'),member:p.get('member'),groupId:/^rec[A-Za-z0-9]+$/.test(p.get('group')??'')?p.get('group'):null,video:p.get('video')==='stage'?'stage':'mv',...(safeArtistReturn(p.get('returnTo'))?{artistReturn:safeArtistReturn(p.get('returnTo'))}:{})};}
export function sectionUrl(nav:Nav){return routeUrl({nav,work:null,member:null,video:'mv'});}
export function routeUrl(route:Route){const p=new URLSearchParams();if(route.nav!=='home')p.set('view',route.nav);if(route.work)p.set('work',route.work);if(route.member)p.set('member',route.member);if(route.groupId&&!route.work&&!route.member)p.set('group',route.groupId);if(route.work&&route.video==='stage')p.set('video','stage');if((route.work||route.member)&&safeArtistReturn(route.artistReturn))p.set('returnTo',safeArtistReturn(route.artistReturn)!);return '/'+(p.size?'?'+p.toString():'');}
export function newEntry(url:string,position=0):BrowseEntry{return {version:1,position,route:readRoute(url),lists:Object.fromEntries(navs.map(n=>[n,defaultFilters()])) as BrowseEntry['lists'],listScroll:Object.fromEntries(navs.map(n=>[n,0])) as Record<Nav,number>,scrollY:0};}
function historyObject(value:unknown):value is Record<string,unknown>{
 return !!value&&typeof value==='object'&&!Array.isArray(value);
}
function validFilters(f:unknown,requireLimit=true){
 if(!historyObject(f))return false;
 for(const key of ['search','group','generation','queue','stageFilter']){
  const text=f[key];
  if(typeof text!=='string'||text.length>1000)return false;
 }
 if(requireLimit&&(typeof f.limit!=='number'||!Number.isInteger(f.limit)||f.limit<24||f.limit>10000))return false;
 if(f.page!==undefined&&(typeof f.page!=='number'||!Number.isSafeInteger(f.page)||f.page<1||f.page>10000))return false;
 if(f.pageSize!==undefined&&f.pageSize!==24&&f.pageSize!==48)return false;
 if(f.watch!==undefined&&(typeof f.watch!=='string'||!['all','watched','unwatched','unmarked'].includes(f.watch)))return false;
 if(f.sort!==undefined&&(typeof f.sort!=='string'||!['default','release-desc','release-asc','score-desc'].includes(f.sort)))return false;
 return true;
}
export function readEntry(value:unknown,url:string):BrowseEntry|null{
 if(!historyObject(value)||!historyObject(value.idolBrowse))return null;
 const e=value.idolBrowse as Partial<BrowseEntry>;
 if(e.version!==1||typeof e.position!=='number'||!Number.isSafeInteger(e.position)||e.position<0||
    typeof e.scrollY!=='number'||!Number.isFinite(e.scrollY)||e.scrollY<0)return null;
 const route=e.route;
 if(!historyObject(route)||!navs.includes(route.nav)||!['mv','stage'].includes(route.video))return null;
 // Never pass an untrusted object to URLSearchParams or the artist return parser.
 if([route.work,route.member,route.groupId].some(id=>id!=null&&typeof id!=='string'))return null;
 if(route.artistReturn!=null&&(typeof route.artistReturn!=='string'||(route.artistReturn&&!safeArtistReturn(route.artistReturn))))return null;
 if(routeUrl(route)!==routeUrl(readRoute(url)))return null;

 if(!historyObject(e.lists)||!historyObject(e.listScroll))return null;
 // Keep entries from before the records tab existed, and discard retired lists.
 const lists={} as BrowseEntry['lists'],listScroll={} as BrowseEntry['listScroll'];
 for(const n of navs){
  const f=e.lists[n],y=e.listScroll[n];
  if(n==='records'&&f==null&&y===undefined){
   lists[n]=defaultFilters();listScroll[n]=0;
   continue;
  }
  if(!validFilters(f)||!Number.isFinite(y)||y<0)return null;
  lists[n]=f;listScroll[n]=y;
 }
 const s=e.sequence;
 if(s&&(!Array.isArray(s.ids)||s.ids.length>10000||!s.ids.every(id=>typeof id==='string'&&/^rec[A-Za-z0-9]+$/.test(id))||
    new Set(s.ids).size!==s.ids.length||typeof s.label!=='string'||s.label.length>200||!validFilters(s.filters,false)||
    s.memberId!==undefined&&(typeof s.memberId!=='string'||!/^rec[A-Za-z0-9]+$/.test(s.memberId))))return null;
 if(e.groupLists&&(!historyObject(e.groupLists)||Object.keys(e.groupLists).length>100||
    Object.entries(e.groupLists).some(([id,f])=>!/^rec[A-Za-z0-9]+$/.test(id)||!validFilters(f))))return null;
 if(e.groupIndexFocus!==undefined&&(typeof e.groupIndexFocus!=='string'||!/^group-rec[A-Za-z0-9]+$/.test(e.groupIndexFocus)))return null;
 if(lists.groups.company!==undefined&&(typeof lists.groups.company!=='string'||lists.groups.company.length>1000))return null;
 if(e.libraryFocus!==undefined&&(typeof e.libraryFocus!=='string'||e.libraryFocus.length>200))return null;
 if(e.anchor&&(typeof e.anchor.id!=='string'||e.anchor.id.length>200||!Number.isFinite(e.anchor.offset)))return null;
 if(e.from&&(!Number.isSafeInteger(e.from.position)||e.from.position>=e.position||typeof e.from.label!=='string'))return null;
 if(e.home!==undefined&&!validHomeRotation(e.home))return null;
 return {...e,version:1,position:e.position,scrollY:e.scrollY,route,insights:readInsightsViewState(e.insights),lists,listScroll};
}
export function nextEntry(current:BrowseEntry,next:Partial<Route>,label:string,patch?:Partial<BrowseFilters>,sequence?:WatchSequence):BrowseEntry{
 const route={...current.route,...next};if(next.work||next.member||next.nav&&next.groupId===undefined)route.groupId=null;if(next.groupId){route.work=null;route.member=null;route.video='mv';}if(next.work!==undefined&&next.work!==current.route.work&&next.video===undefined)route.video='mv';
 if(!route.work&&!route.member)delete route.artistReturn;
 const lists={...current.lists},listScroll={...current.listScroll};if(patch)listScroll[route.nav]=0;if(patch)lists[route.nav]={...lists[route.nav],...patch};
 return {version:1,insights:readInsightsViewState(current.insights),position:current.position+1,route,lists,listScroll,...(current.groupIndexFocus?{groupIndexFocus:current.groupIndexFocus}:{}),...(current.groupLists?{groupLists:current.groupLists}:{}),home:route.nav==='home'&&!route.work&&!route.member&&!route.groupId?newHomeRotation(current.home):current.home,...(sequence?{sequence}:{}),scrollY:route.work||route.member||route.groupId?0:(listScroll[route.nav]??0),...(route.work||route.member||route.groupId?{from:{position:current.position,label}}:{})};
}
