import {createRoot} from 'react-dom/client';
import {useEffect} from 'react';
import '@/app/globals.css';
import {MusicNavigation} from '@/components/music-shell';
import {PublicAccessProvider} from '@/components/public-access';
import {ImageRecoveryProvider} from '@/components/reliable-image';
import '@/app/music-experience.css';
import '@/app/candidate-experience.css';
import '@/app/work-experience.css';
import '@/app/work-theme-tokens.css';
import {workExperience} from '@/lib/idol/work-experience';
import {WorkDetail} from '@/components/catalog/work-detail';

if(location.protocol!=='http:'||location.hostname!=='127.0.0.1')throw Error('仅供本机验收');
const params=new URLSearchParams(location.search);
const slug=location.pathname.slice(1);
const canEdit=!params.has('guest');
const scope=!canEdit?'guest':params.get('batch')||'manual';
const localFetch=window.fetch.bind(window);
const root=createRoot(document.querySelector('#root'));
const noop=()=>{};
const allowed=new Set(['GET /score/state']);
const issue=()=>{
  const output=document.createElement('output');
  output.setAttribute('data-test-error','');
  output.textContent='本机评分验收出现错误';
  document.body.prepend(output);
};
window.addEventListener('error',issue);
window.addEventListener('unhandledrejection',issue);
window.fetch=(input,init={})=>{
  if(!allowed.has((init.method??'GET')+' '+input)){
    issue();return Promise.reject(Error('仅可访问本机合成评分'));
  }
  const headers=new Headers(init.headers);
  headers.set('X-Score-Fixture',slug+'-'+scope);
  return localFetch(input,{...init,headers,mode:'same-origin',credentials:'omit',redirect:'error',cache:'no-store'});
};
// Keep production theme, navigation and card geometry. Links, playback, work
// fields, external photos and all other API operations are outside this run.
for(const name of ['click','auxclick','submit']){
  document.addEventListener(name,event=>{
    const control=event.target.closest?.('a,button,form,video,input,textarea,select');
    if(!control)return;
    if(slug==='itzy'&&control.matches('#mv-tab,#stage-tab'))return;
    if(canEdit&&!control.matches('a')&&control.closest('.cast-card .mv-photo-score'))return;
    event.preventDefault();
    event.stopImmediatePropagation();
  },true);
}

function Fixture({state}){
  const {catalog:data,portraits}=state;
  const [work]=data.works;
  const theme=workExperience(data,{work:work.id});
  const memberId=portraits[0].memberId;
  useEffect(()=>{
    const card=document.querySelector('.cast-card[data-photo-member="'+memberId+'"]');
    if(!card||theme.slug!==slug){issue();return;}
    const reveal=()=>{
      if(!card.isConnected)return;
      const heading=document.querySelector('.music-mobile-header');
      const offset=heading?.getBoundingClientRect().height||0;
      window.scrollTo({top:window.scrollY+card.getBoundingClientRect().top-offset-12,behavior:'instant'});
    };
    reveal();
    document.fonts.ready.then(reveal);
    if(canEdit&&params.has('open'))card.querySelector('.mv-photo-score .editor-open')?.click();
  },[memberId,theme.slug]);
  return <PublicAccessProvider canEdit={canEdit}><ImageRecoveryProvider>
    <div className={'work-experience '+theme.className} data-work-theme={theme.slug}>
      <MusicNavigation active="works" onNavigate={noop} onSearch={noop} canEdit={canEdit}/>
      <main><div data-browse-content="">
        <WorkDetail work={work} data={data} onSaved={refresh} onMember={noop} onBack={noop} onVersion={noop} onGroup={noop}/>
      </div></main>
    </div>
  </ImageRecoveryProvider></PublicAccessProvider>;
}
let generation=0;
async function refresh(){
  const current=++generation;
  try{
    const response=await fetch('/score/state');
    if(!response.ok)throw Error();
    const state=await response.json();
    if(generation!==current)return;
    const {catalog,portraits}=state;
    if(catalog.works.length!==1||catalog.members.length!==portraits.length||catalog.ratings.length!==portraits.length)throw Error();
    if(canEdit){
      allowed.add('GET /api/records?table=works&id='+catalog.works[0].id);
      for(const row of catalog.ratings)allowed.add('GET /api/records?table=ratings&id='+row.id);
      allowed.add('POST /api/save');
    }
    root.render(<Fixture state={state}/>);
  }catch{issue();}
}
void refresh();
