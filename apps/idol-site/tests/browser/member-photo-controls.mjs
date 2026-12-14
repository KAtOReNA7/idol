// Import this module in the Codex browser session. The optional groups list
// limits one attempt. Each page's result is saved immediately for resumption.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {localOrigin,withTab,saveResult,verify,waitFor} from './codex-controls.mjs';
const selector='button[data-member-work-identity="available"],button[data-member-work-photo-button],'+
  'article:has([data-member-work-trigger]) figure[data-mv-identity="available"] > button.mv-identity-frame';
const imageDialog='.photo-lightbox[role="dialog"]';
async function json(directory,file,fallback){
  try{return JSON.parse(await readFile(join(directory,file),'utf8'));}
  catch(error){if(error.code==='ENOENT'&&fallback!==undefined)return fallback;throw error;}
}
export async function run(iab,directory,{groups,resume=false}={}){
  const {origin,targets}=await json(directory,'targets.json');
  const base=localOrigin(origin);
  const selected=groups?targets.filter(target=>groups.includes(target.slug)):targets;
  verify(selected.length&&(!groups||new Set(groups).size===selected.length),'团体不在本次原图清单中');
  const empty={base,scope:'本机匿名目录，每团首位有关联的成员，核对公开作品图数量和一张可用的本机原图',
    groups:targets.map(t=>t.slug),checks:[],issues:[],pageErrors:[],resourceFailures:[]};
  const report=resume?await json(directory,'verification.json',empty):empty;
  verify(report.base===base,'服务地址有变化，请创建新的核验记录');
  await withTab(iab,async({tab,locator,read,resize,screenshot})=>{
    for(const width of [390,1440]){
      await resize(width,1000);
      for(const {slug,path,memberId,expected} of selected){
        const url=new URL(path,base);
        verify(url.origin===base&&url.pathname==='/artists/'+slug&&url.searchParams.get('member')===memberId,'成员路径不匹配');
        const same=row=>row.slug===slug&&row.width===width;
        if(resume&&report.checks.some(same))continue;
        report.issues=report.issues.filter(row=>!same(row));
        report.pageErrors=report.pageErrors.filter(row=>!same(row));
        const entry={slug,width,memberId,url:url.href,expected:expected.length};
        try{
          await tab.goto(url.href);
          const slots=locator(selector);
          await slots.first().waitFor({state:'visible',timeoutMs:14000});
          const available=await slots.count();
          verify(available===expected.length,'原图按钮数量 '+available+' / '+expected.length);
          const details=await tab.playwright.evaluate(rule=>[...document.querySelectorAll(rule)].map((node,index)=>({
            campaign:node.matches('button.mv-identity-frame')?node.closest('article').querySelector('[data-member-work-trigger]').getAttribute('data-member-work-trigger'):null,
            index,label:node.getAttribute('aria-label'),src:node.querySelector('img')?.getAttribute('src'),
            crop:node.querySelector('[data-identity-crop]')?.getAttribute('data-identity-crop'),
            sourceKind:node.getAttribute('data-identity-source'),className:node.className,
            frame:{width:node.getBoundingClientRect().width,height:node.getBoundingClientRect().height},
          })),selector);
          const campaign=details.filter(item=>item.campaign);
          if(slug==='kiiikiii'){
            verify(campaign.length===1,'缺少唯一的出道作品原图入口');
            const debut=expected.find(photo=>photo.workId===campaign[0].campaign);
            verify(debut?.src===campaign[0].src&&debut.label&&campaign[0].label.includes(debut.label),'出道作品与首发图不匹配');
          }
          const candidates=details.filter(item=>item.frame.width&&item.frame.height&&item.label?.includes('原图')).map(item=>{
            const matches=expected.filter(photo=>photo.local&&item.label.includes(photo.label)&&
              (!item.campaign||item.campaign===photo.workId)&&
              (item.src?item.src===photo.src:item.label.includes(photo.song)));
            return {item,matches};
          }).filter(row=>row.matches.length).sort((a,b)=>Number(!!b.item.campaign)-Number(!!a.item.campaign)||Number(!!b.item.crop)-Number(!!a.item.crop));
          verify(candidates.length,'没有与公开作品、成员、图注及本机预览同时匹配的原图入口');
          const {item:shown,matches}=candidates[0];
          if(slug==='kiiikiii')verify(shown.campaign,'未能核对出道作品的原图');
          const link=slots.nth(shown.index);
          const headings=await read(()=>[...document.querySelectorAll('h1,h2')].filter(node=>node.getBoundingClientRect().height).map(node=>node.innerText.trim()).filter(Boolean));
          verify(headings.length,'成员页缺少可见标题');
          // Native focus or pointer activation, including the browser's own scrolling.
          if(width===390)await link.press('Enter');else await link.click();
          await locator(imageDialog).waitFor({state:'visible',timeoutMs:8500});
          const image=await waitFor(()=>read(()=>{
            const dialog=document.querySelector('.photo-lightbox[role="dialog"]');
            const img=dialog?.querySelector('img');
            return img?.complete&&img.naturalWidth>0?{src:img.getAttribute('src'),caption:dialog.innerText,
              width:img.naturalWidth,height:img.naturalHeight}:null;
          }),'本机原图解码',12000);
          const bound=matches.find(photo=>photo.original===image.src&&image.caption.includes(photo.label));
          verify(bound,'原图来源或图注不属于本人的对应作品');
          verify(bound.width===image.width&&bound.height===image.height,'原图宽高与源文件不符');
          await tab.ax.pressKey(null,'Escape');
          await waitFor(async()=>await locator(imageDialog).count()===0&&await link.evaluate(node=>node===document.activeElement),'关闭原图恢复焦点');
          if(shown.src){
            shown.image=await waitFor(()=>link.evaluate(node=>{
              const img=node.querySelector('img');
              return img?.complete&&img.naturalWidth?{width:img.naturalWidth,height:img.naturalHeight}:null;
            }),'预览图加载',6000);
          }
          await screenshot(directory,slug+'-'+width);
          const scroll=await read(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));
          verify(scroll.width===width&&scroll.scroll<=scroll.width+1,'成员页横向溢出');
          verify(await locator('[data-member-work-trigger]').count()>0,'缺少关联作品入口');
          const errors=await read(()=>[...document.querySelectorAll('[data-qa-error]')].map(node=>node.textContent));
          for(const message of errors)report.pageErrors.push({slug,width,message});
          verify(!errors.length,'页面出现运行错误');
          report.checks.push({...entry,headings,available,shown,workId:bound.workId,videoId:bound.videoId,original:image.src,
            natural:{width:image.width,height:image.height},scroll});
        }catch(error){report.issues.push({...entry,error:String(error).slice(0,550)});}
        report.resourceFailures=await json(directory,'resource-failures.json',[]);
        await saveResult(directory,'verification.json',report);
      }
    }
  });
  return {status:report.issues.length||report.pageErrors.length?'failed':report.checks.length===2*targets.length?'passed':'partial',
    checks:report.checks.length,issues:report.issues,pageErrors:report.pageErrors,resourceFailures:report.resourceFailures.length};
}
