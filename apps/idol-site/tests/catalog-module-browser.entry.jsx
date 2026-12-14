// Real dynamic imports, controlled delays and synthetic responses only.
import {newEntry} from '../lib/idol/journey';
import {
  assert,button,checks,delay,dialogs,focusCard,frames,groups,input,mockCatalog,
  mount,navigate,recordField,requests,runFixture,scenario,takeover,until,
} from './browser/catalog-fixture';
const fixtureGroups=Array.from({length:36},(_,i)=>({id:'recFixtureG'+i,name:'Fixture Group '+i,currentName:'',generation:'第四代',company:'Fixture Agency',country:'',note:'synthetic group note',debut:'2000-01-01',memberIds:[],workIds:[],average:null,ratedCount:0}));
const work={id:'recFixtureW',name:'Fixture Work',song:'Fixture Work',officialTitle:'',groupIds:[fixtureGroups[0].id],url:'',score:8,stageScore:null,note:'synthetic original',watched:'未观看',videoType:'MV',version:'Studio',releaseDate:'2000-01-01',ratingIds:[],source:'',verification:'',channel:'',stage:null,stageResearch:{status:'pending',reason:'synthetic',checkedAt:null}};
const catalog={mode:'live',capturedAt:'2000-01-01',loadedAt:'2000-01-01',warning:null,groups:fixtureGroups,members:[],works:[work],ratings:[],counts:{groups:fixtureGroups.length,members:0,works:1,ratings:0,ratedWorks:1,scoreSum:8}};
const nativeFixtureFetch=window.fetch.bind(window);

let catalogReadCompleted=false;
mockCatalog(async()=>{
  if(scenario==='parallel-index')await delay(2000);
  catalogReadCompleted=true;
  return catalog;
});
const moduleRequests=()=>performance.getEntriesByType('resource')
  .filter(e=>/catalog-group-views-[^/]+\.js/.test(e.name))
  .map(e=>({name:new URL(e.name).pathname,duration:e.duration}));
const pending=()=>document.querySelector('[data-module-status]');
const home=()=>document.querySelector('main .music-home');
const detail=()=>document.querySelector('main .group-detail');
const loaded=()=>groups().length===36;
const extra=()=>({moduleRequests:moduleRequests()});

runFixture(async()=>{
  let url='/?view=home';
  if(['direct-groups','import-error','timeout','parallel-index'].includes(scenario))url='/?view=groups';
  if(['direct-detail','mixed-ids'].includes(scenario))url='/?view=groups&group=recFixtureG3'+(scenario==='mixed-ids'?'&work=recMissing':'');
  if(scenario==='guards')url='/?view=works&work=recFixtureW';
  const saved=newEntry(url);
  if(scenario==='direct-groups'){
    saved.scrollY=660;
    saved.groupIndexFocus='group-recFixtureG25';
    saved.lists.groups.search='Fixture';
  }
  const reloaded=document.documentElement.dataset.fixtureReloaded==='true';
  if(!reloaded)history.replaceState({idolBrowse:saved},'',url);
  mount();
  if(reloaded){
    await until(loaded,'重新加载后的团体目录');
    assert(location.search==='?view=groups','重载保留请求地址');
    assert(moduleRequests().length===1,'新文档只加载一次团体模块');
    assert(!pending(),'重新加载可恢复团体页面');
  }else if(scenario==='parallel-index'){
    await until(()=>moduleRequests().length===1,'读取目录期间并行加载团体模块');
    assert(!catalogReadCompleted,'团体模块与目录请求并行');
    assert(document.querySelector('.loading-screen'),'目录尚未完成时显示加载状态');
    await until(loaded,'并行加载后的团体索引');
    assert(moduleRequests().length===1,'团体模块只请求一次');
  }else if(scenario==='home'){
    await until(home,'发现首页');
    await delay(200);
    assert(!moduleRequests().length,'首页不加载团体模块');
    for(const label of ['作品','成员','偏好统计','搜索记录'])await navigate(label);
    await until(recordField,'访客公开记录搜索');
    await input(recordField(),'synthetic');
    await until(()=>document.querySelector('main article'),'记录结果');
    await navigate('偏好统计');
    await navigate('搜索记录');
    await until(recordField,'返回搜索记录');
    assert(recordField().value==='synthetic','站内导航保留记录搜索词');
    assert(!JSON.stringify(history.state).includes('synthetic'),'记录搜索词不写入历史状态');
    assert(!moduleRequests().length,'作品、成员、偏好统计和搜索记录不加载团体模块');
  }else if(scenario==='direct-groups'){
    await until(pending,'团体目录加载状态');
    assert(pending().getBoundingClientRect().height>0&&!groups().length,'可见加载状态且没有未完成的团卡');
    assert(history.state.idolBrowse.scrollY===660&&document.activeElement?.dataset.browseAnchor!==saved.groupIndexFocus,'等待期间保留滚动位置和待恢复焦点');
    window.dispatchEvent(new Event('scroll'));
    await frames();
    assert(history.state.idolBrowse.scrollY===660,'加载时滚动不覆盖历史位置');
    await until(()=>loaded()&&document.activeElement?.dataset.browseAnchor===saved.groupIndexFocus,'恢复目标团卡');
    assert(Math.abs(scrollY-660)<3,'团卡加载后恢复保存位置');
    assert(document.querySelector('main input[aria-label="搜索团体或公司"]').value==='Fixture','恢复团体搜索');
    const target=document.activeElement,{key,y}=await focusCard(target);
    target.click();
    await until(detail,'团体详情');
    button('返回 团体').click();
    await until(()=>loaded()&&document.activeElement?.dataset.browseAnchor===key,'返回团体原卡片');
    assert(Math.abs(scrollY-y)<3,'返回团体原滚动位置');
    assert(moduleRequests().length===1,'团体索引与详情复用同一模块');
  }else if(['direct-detail','mixed-ids'].includes(scenario)){
    await until(pending,'直达团体详情的加载状态');
    assert(pending().textContent.includes('团体主页'),'标明正在加载的目标');
    await until(detail,'直达团体详情');
    assert(detail().querySelector('h1').textContent==='Fixture Group 3','直达正确的团体');
    button('返回团体索引').click();
    await until(loaded,'直达详情后返回团体目录');
    assert(moduleRequests().length===1,'详情与返回目录共用一次模块请求');
  }else if(scenario==='import-error'||scenario==='timeout'){
    await until(pending,'团体目录加载状态');
    const before=structuredClone(history.state.idolBrowse);
    await until(()=>button('重新加载页面'),'提示手动重新加载',scenario==='timeout'?35000:9000);
    assert(history.state.idolBrowse.scrollY===before.scrollY&&!groups().length,'错误时保留滚动位置且不显示未加载的目录');
    const main=document.querySelector('main'),href=location.href;
    await delay(150);
    assert(document.querySelector('main')===main&&location.href===href,'没有自动重新加载或卸载应用');
    assert(requests.filter(r=>r.url.startsWith('/api/catalog')).length===1,'未重复读取目录');
    assert(!button('重试团体页面'),'没有无法生效的同文档重试');
    assert(main.textContent.includes('临时关键词'),'重新加载前明确提示临时关键词会清空');
    const draft=document.createElement('input');
    draft.value='synthetic unsaved input';
    draft.dataset.dirty='true';
    main.append(draft);
    button('重新加载页面').click();
    await frames();
    assert(dialogs.confirms===1&&document.querySelector('main')===main&&draft.value==='synthetic unsaved input','取消重新加载保留原输入');
    delete draft.dataset.dirty;
    draft.dataset.navigationBlocked='true';
    button('重新加载页面').click();
    await frames();
    assert(dialogs.alerts===1&&document.querySelector('main')===main&&location.href===href,'保存结果未定时阻止重新加载');
    delete draft.dataset.navigationBlocked;
    draft.dataset.dirty='true';
    window.confirm=()=>true;
    const run=document.documentElement.dataset.fixtureRun;
    const moduleTransport=await nativeFixtureFetch('/fixture-transport?run='+run).then(response=>response.json());
    assert(moduleTransport.length===1,'服务端仅收到一次模块请求');
    const beforeReload={moduleTransport,scenario,checks:[...checks],requests:[...requests],...extra(),url:location.pathname+location.search};
    window.parent.postMessage({type:'catalog-before-reload',result:beforeReload},location.origin);
    takeover(button('重新加载页面'));
    button('重新加载页面').click();
    return new Promise(()=>{}); // Completion belongs to the explicitly reloaded document.
  }else if(scenario==='back-pending'){
    await until(home,'发现首页');
    await navigate('团体');
    await until(pending,'团体目录加载状态');
    history.back();
    await until(home,'模块尚未加载时返回首页');
    await delay(2200);
    assert(home()&&!groups().length,'迟到的模块未替换已返回的首页');
    history.forward();
    await until(loaded,'前进到已加载的团体目录');
    assert(moduleRequests().length===1,'浏览器前进后退复用已加载模块');
  }else if(scenario==='guards'){
    const score=()=>document.querySelector('main input[aria-label="MV 分数"]');
    await until(score,'本人评分编辑器');
    const field=score();
    await input(field,'9');
    await navigate('团体');
    assert(dialogs.confirms===1&&location.search.includes('work=recFixtureW'),'取消离开后保留作品草稿');
    assert(!moduleRequests().length,'被取消的跳转没有加载团体模块');
    document.querySelector('main .editor-actions button').click();
    await until(()=>document.querySelector('[data-navigation-blocked="true"]')&&button('核对上次保存'),'模拟保存结果未确认');
    await navigate('团体');
    assert(dialogs.alerts===1&&location.search.includes('work=recFixtureW'),'结果未定时阻止团体跳转');
    assert(score()===field&&field.value==='9','保留同一输入框和分数');
    assert(!moduleRequests().length,'保存结果未定时不加载团体模块');
    assert(requests.filter(row=>row.method==='POST').length===1,'仅在内存模拟一次保存，无重复提交');
  }else throw Error('Unknown scenario '+scenario);
},extra);
