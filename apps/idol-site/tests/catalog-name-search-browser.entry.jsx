// The same public display projection is used in both name and note searches.
import {
  assert,button,focusCard,groups as groupCards,input,mockCatalog,mount,navigate,
  recordField,requests,runFixture,select,until,
} from './browser/catalog-fixture';
const group=(id,name,company)=>({id,name,currentName:'',generation:'第四代',company,country:'',note:'privategroupneedle',debut:'2000-01-01',memberIds:[],workIds:[],average:9,ratedCount:2});
const groups=[group('recSyntheticLe','LE SSERAFIM','SOURCE MUSIC'),{...group('recSyntheticIdle','(G)I-DLE','CUBE'),currentName:'i-dle'}];
const works=Array.from({length:30},(_,i)=>({id:'recSyntheticW'+i,name:'Synthetic work '+i,song:'Eve-Psyche '+i,officialTitle:'Synthetic Official Video',groupIds:[groups[0].id],url:'',score:i===1?9:null,stageScore:null,note:'privateworkneedle',watched:i===1?'已观看':'未观看',videoType:'MV',version:'Studio Version',releaseDate:'2000-01-01',ratingIds:[],source:'',verification:'',channel:'',stage:null,stageResearch:{status:'pending',reason:'synthetic',checkedAt:null}}));
const members=Array.from({length:30},(_,i)=>({id:'recSyntheticM'+i,name:'Synthetic member '+i,stageName:'KIM CHAE-WON '+i,cnName:'金采源 '+i,groupIds:[groups[0].id],photo:null,favorite:i===0?0:null,note:'privatememberneedle',profile:'',status:'',country:'',role:'',officialUrl:'',birthDate:''}));
const catalog={mode:'live',capturedAt:'2000-01-01',loadedAt:'2000-01-01',warning:null,groups,members,works,ratings:[],counts:{groups:2,members:30,works:30,ratings:0,ratedWorks:1,scoreSum:9}};
let response=catalog;

mockCatalog(()=>response);
const cards=()=>document.querySelectorAll('main [data-lb-work-id] button[data-browse-anchor]');
const workSearch=()=>document.querySelector('main .lb-filters input[data-library-focus="search"]');
const memberSearch=()=>document.querySelector('main input[aria-label="搜索"]');
const groupSearch=()=>document.querySelector('main input[aria-label="搜索团体或公司"]');
const memberCards=()=>document.querySelectorAll('main .member-tile');
const workQuery='ＥＶＥＰＳＹＣＨＥ lesserafim';

runFixture(async()=>{
  history.replaceState(null,'','/?view=works');
  mount();
  await until(()=>cards().length===24,'作品库首页');
  const initial=requests.length;
  await input(workSearch(),workQuery);
  assert(cards().length===24,'全角作品名与团名组合搜索，第一页 24 项');
  assert(document.querySelector('.lb-results-summary').textContent.includes('共 30 项'),'共匹配 30 项');
  assert(requests.length===initial,'公开名称检索无需额外请求');
  assert(history.state.idolBrowse.lists.works.search===workQuery,'公开搜索原词留在浏览历史');
  button('下一页').click();
  await until(()=>cards().length===6,'作品库第二页');
  const target=cards()[1],{key,y}=await focusCard(target);
  target.click();
  await until(()=>button('返回 作品'),'进入作品详情');
  button('返回 作品').click();
  await until(()=>cards().length===6&&document.activeElement?.dataset.browseAnchor===key,'恢复第二页和原作品按钮焦点');
  assert(history.state.idolBrowse.lists.works.page===2&&workSearch().value===workQuery,'返回保留页码和搜索词');
  assert(Math.abs(scrollY-y)<4,'返回恢复作品位置');

  for(const query of ['---','💗','privateworkneedle']){
    await input(workSearch(),query);
    assert(cards().length===0,'作品名称搜索排除标点、表情或点评 · '+query);
  }
  await input(workSearch(),'evepsyche');
  assert(cards().length===24&&history.state.idolBrowse.lists.works.page===1,'变更查询回到第一页');
  await select('观看状态','watched');
  assert(cards().length===1,'观看状态与关键词同时生效');
  await select('作品排序','score-desc');
  assert(cards()[0].textContent.includes('9.0'),'按 MV 分数排序');
  button('重置全部条件').click();
  await until(()=>cards().length===24&&!workSearch().value,'重置全部条件');

  await navigate('成员');
  await until(()=>memberCards().length===24,'成员目录');
  await input(memberSearch(),'金采源 chaewon lesserafim');
  assert(memberCards().length===24,'成员中文名、分隔艺名和团名组合检索');
  button('再看 24 条').click();
  await until(()=>memberCards().length===30,'展开全部 30 名成员');
  for(const query of ['privatememberneedle','💗']){
    await input(memberSearch(),query);
    assert(memberCards().length===0,'成员名称检索排除备注或表情 · '+query);
  }
  await navigate('团体');
  await until(groupSearch,'团体搜索');
  await input(groupSearch(),'ＧＩＤＬＥ cube');
  assert(groupCards().length===1&&groupCards()[0].querySelector('h3').textContent==='(G)I-DLE','历史团名匹配全角和标点，保留显示名称');
  await input(groupSearch(),'idle');
  assert(groupCards().length===1,'现名可检索');
  await input(groupSearch(),'lesserafim source');
  assert(groupCards().length===1,'团名与公司组合检索');
  const groupTarget=groupCards()[0];
  await focusCard(groupTarget);
  groupTarget.click();
  await until(()=>button('返回 团体'),'团体详情');
  button('返回 团体').click();
  await until(()=>groupSearch()&&document.activeElement?.dataset.browseAnchor==='group-recSyntheticLe','团体详情返回后恢复原卡片焦点');
  assert(groupSearch().value==='lesserafim source','团体详情返回后保留关键词');
  await input(groupSearch(),'---');
  assert(groupCards().length===0,'纯标点不匹配团体');
  button('清除团体搜索').click();
  await until(()=>groupCards().length===2&&document.activeElement===groupSearch(),'清空后恢复全部团体及输入焦点');

  response=structuredClone(catalog);
  response.groups[0].name='Renamed Group';
  response.works[0].song='New-Title';
  response.works[0].score=0;
  response.works[0].watched='已观看';
  response.members[0].cnName='新名字';
  button('更新内容').click();
  await until(()=>[...groupCards()].some(card=>card.querySelector('h3').textContent==='Renamed Group'),'重新载入团名');
  await input(groupSearch(),'renamedgroup');
  assert(groupCards().length===1,'更新后重建团名索引');
  await navigate('成员');
  await until(memberSearch,'更新后的成员目录');
  await input(memberSearch(),'新名字 renamedgroup');
  assert(memberCards().length===1,'更新后重建成员及关联团名索引');
  await navigate('作品');
  await until(workSearch,'更新后的作品库');
  await input(workSearch(),'newtitle renamedgroup');
  assert(cards().length===1&&cards()[0].textContent.includes('0.0'),'更新后使用新作品名和真实零分');
  await select('观看队列','tonight');
  assert(cards().length===0,'已看且评分为零的作品移出待看');
  await navigate('搜索记录');
  await until(recordField,'访客公开记录搜索');
  await input(recordField(),'privateworkneedle');
  await until(()=>document.querySelectorAll('main article').length===24,'作品点评检索结果');
  assert(!JSON.stringify(history.state).includes('privateworkneedle')&&!location.href.includes('privateworkneedle'),'记录搜索词不进入历史或网址');
  assert(requests.every(({url,method})=>url.startsWith('/api/catalog?')&&method==='GET'),'访客只读取合成公开目录');
});
