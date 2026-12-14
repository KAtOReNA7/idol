// Run once as a visitor and once as a synthetic owner. No real API calls.
import {
  assert,button,dialogs,focusCard,frames,input,mockCatalog,mount,navigate,
  owner,recordField,requests,runFixture,until,
} from './browser/catalog-fixture';
const work={id:'recW',song:'Synthetic song',name:'Synthetic song',groupIds:[],url:'',score:0,stageScore:null,note:'private needle '+'长备注'.repeat(200),watched:'已观看',videoType:'MV',version:'',releaseDate:'2000-01-01',verification:'',officialTitle:'',channel:'',ratingIds:[],source:'',stage:null,stageResearch:{status:'pending',reason:'synthetic',checkedAt:null}};
const member={id:'recM',name:'Synthetic member',stageName:'Synthetic member',cnName:'',groupIds:[],photo:null,favorite:0,note:'private needle member',profile:'',status:'',country:'',role:'',officialUrl:'',birthDate:''};
const catalog={mode:'live',capturedAt:'2000-01-01',loadedAt:'2000-01-01',warning:null,groups:[],members:[member],works:Array.from({length:30},(_,i)=>({...work,id:'recW'+i})),ratings:[{id:"recSyntheticRating",name:"Synthetic rating",memberIds:[member.id],workIds:["recW0"],score:0,stylingScore:8.5,memory:"搜表演记忆",note:"搜评分备注"}],counts:{groups:0,members:1,works:30,ratings:1,ratedWorks:30,scoreSum:0}};

mockCatalog(()=>catalog);
const query='private needle';
const articles=()=>document.querySelectorAll('main article');
const back=()=>button('返回 搜索记录');
const targetFor=id=>[...document.querySelectorAll('main article button[data-browse-anchor]')]
  .find(node=>node.dataset.browseAnchor.endsWith('-'+id));

runFixture(async()=>{
  history.replaceState(null,'','/?view=records');
  const root=mount();
  await until(recordField,'搜索记录');
  assert(document.querySelector('main h1')?.textContent.includes('搜索记录'),'搜索记录标题与导航一致');
  assert(!articles().length&&!document.querySelector('main').textContent.includes(query),'未输入时隐藏摘录');
  const initial=requests.length;
  for(const [term,count] of [['已观看',0],['8.5',0],['搜表演记忆',1],['搜评分备注',1],['搜',1]]){
    await input(recordField(),term);
    assert(articles().length===count,'只查四类文字，同条评分去重 · '+term);
  }
  await input(recordField(),query);
  await until(()=>articles().length===24,'第一页记录');
  assert(requests.length===initial,'输入不发起额外请求');
  assert(!JSON.stringify(history.state).includes(query)&&!location.href.includes('private'),'记录搜索词不进入历史或网址');
  button('再看 24 条').click();
  await until(()=>articles().length===31,'展开全部记录');
  const target=targetFor('recW25'),{key,y}=await focusCard(target);
  target.click();
  await until(back,'作品详情返回按钮');
  assert(new URL(location.href).searchParams.get('work')==='recW25','打开选中的作品');
  back().click();
  await until(()=>recordField()&&document.activeElement?.dataset.browseAnchor===key,'返回原作品结果焦点');
  assert(recordField().value===query&&articles().length===31,'返回保留查询和已展开的结果');
  assert(Math.abs(scrollY-y)<4,'返回恢复结果位置');
  const member=targetFor('recM');
  await focusCard(member);
  member.click();
  await until(back,'成员详情返回按钮');
  assert(new URL(location.href).searchParams.get('member')==='recM','打开正确的成员详情');
  back().click();
  await until(()=>recordField()&&document.activeElement===targetFor('recM'),'返回原成员结果焦点');

  if(owner){
    targetFor('recW0').click();
    await until(()=>back()&&document.querySelector('main input[aria-label="MV 分数"]'),'本人评分编辑器');
    const field=document.querySelector('main input[aria-label="MV 分数"]');
    await input(field,'7.5');
    const before=location.href;
    back().click();
    await frames();
    assert(dialogs.confirms===1&&location.href===before&&field.value==='7.5','取消离开后仍显示当前分数草稿');
    await input(field,'0');
    await until(()=>!document.querySelector('[data-dirty="true"]'),'撤回未保存修改');
    // The separate guards case reaches the same blocked state through a mock save.
    const pending=document.createElement('div');
    pending.dataset.navigationBlocked='true';
    document.body.append(pending);
    await navigate('搜索记录');
    assert(dialogs.alerts===1&&location.href===before,'保存结果未定时禁止通过导航离开');
    pending.remove();
    back().click();
    await until(recordField,'保存保护解除后返回');
  }else{
    assert(requests.every(({url})=>url.startsWith('/api/catalog?')),'访客详情未访问本人接口');
  }
  button('清除记录搜索').click();
  await frames();
  assert(!articles().length&&document.activeElement===recordField(),'清空后移除摘录并恢复输入焦点');
  await input(recordField(),query);
  root.unmount();
  mount();
  await until(recordField,'重新挂载搜索页');
  assert(recordField().value===''&&!articles().length,'重新挂载后清空临时关键词');
  assert(requests.every(({method})=>method==='GET'),'全程只读');
});
