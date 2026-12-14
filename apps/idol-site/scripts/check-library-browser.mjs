// Run against tests/browser/journey-server.cjs, which excludes private fields
// and outbound requests. The current Codex session supplies the browser.
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {localOrigin,saveResult,verify,waitFor,withTab} from '../tests/browser/codex-controls.mjs';

export async function run(iab,origin,output){
  const base=localOrigin(origin),results=[];
  await withTab(iab,async({tab,locator,resize,read,screenshot})=>{
    for(const width of [320,390,1440]){
      const row={width,errors:[]};
      results.push(row);
      try{
        await resize(width);
        await tab.goto(base+'/?view=works');
        const card=locator('main [data-lb-work-id] .work-card').first();
        await card.waitFor({state:'visible',timeoutMs:15000});
        const layout=await read(()=>{
          const first=document.querySelector('main [data-lb-work-id] .work-card');
          const title=first.querySelector('h3').getBoundingClientRect();
          return {cardTop:first.getBoundingClientRect().top,titleTop:title.top,titleBottom:title.bottom,
            bottomNavTop:document.querySelector('.music-bottom-nav').getBoundingClientRect().top,
            overflow:document.documentElement.scrollWidth>innerWidth,anchor:first.dataset.browseAnchor};
        });
        Object.assign(row,layout);
        verify(!layout.overflow,'作品库横向溢出');
        await screenshot(output,'library-'+width);
        await card.click();
        await locator('main button.back').first().click({timeoutMs:15000});
        await waitFor(async()=>await read(()=>document.activeElement?.dataset.browseAnchor)===layout.anchor,'恢复原作品卡焦点');
        row.detailFocusRestored=true;
        const toggle=locator('.lb-secondary-toggle');
        const sort=locator('main select[data-library-focus=sort]');
        if(width<=390){
          verify(layout.titleBottom<layout.bottomNavTop,'首张作品标题被底栏遮挡');
          verify(!(await sort.isVisible()),'小屏默认折叠排序');
          const {chips,more}=await read(()=>{
            const rect=node=>{const {left,right,top,bottom,width,height}=node.getBoundingClientRect();return {left,right,top,bottom,width,height};};
            return {chips:[...document.querySelectorAll('.lb-stage-options button')].map(rect),more:rect(document.querySelector('.lb-secondary-toggle'))};
          });
          verify(chips.length===4&&[more,...chips].every(el=>el.width>=44&&el.height>=44),'五个筛选按钮需达到 44 px');
          verify(chips.every(chip=>more.top>=chip.bottom)&&chips[1].left>=chips[0].right&&chips[3].top>=chips[1].bottom,'筛选按钮重叠');
          row.touchTargets={count:5,minimumHeight:Math.min(more.height,...chips.map(el=>el.height)),overlap:false};
          await toggle.click();
          await sort.waitFor({state:'visible'});
          await screenshot(output,'filters-expanded-'+width);
        }
        await sort.selectOption('release-desc');
        if(width<=390){
          await toggle.click();
          verify(!(await sort.isVisible()),'收起后排序仍可见');
        }
        await waitFor(()=>read(()=>document.querySelector('.lb-active-conditions')?.innerText.includes('新到旧')),'新到旧条件');
        await locator('.lb-active-conditions button[aria-label^="撤销"]').first().click();
        const ready=locator('.lb-stage-options button').filter({hasText:'有舞台'});
        await ready.click();
        verify(await ready.getAttribute('aria-pressed')==='true','有舞台条件未生效');
        await locator('.lb-active-conditions button').filter({hasText:'重置全部条件'}).click();
        verify(await locator('.lb-stage-options button').first().getAttribute('aria-pressed')==='true','全部条件重置失败');
        row.filterAndReset=true;
        const search=locator('main .lb-filters input[data-library-focus="search"]');
        await search.fill('CRUSH');
        await waitFor(()=>read(()=>[...document.querySelectorAll('.lb-results .work-card h3')].some(title=>title.innerText.toUpperCase().includes('CRUSH'))),'CRUSH 搜索');
        await search.fill('no-matching-work-20261121');
        await waitFor(()=>read(()=>!document.querySelector('.lb-results .work-card')&&!!document.querySelector('.lb-results-empty')),'空结果');
        await search.fill('');
        const first=()=>read(()=>document.querySelector('.lb-results .work-card')?.dataset.browseAnchor);
        await waitFor(async()=>await first()===layout.anchor,'清空恢复首支作品');
        await locator('.lb-results-paging button').filter({hasText:'下一页'}).click();
        await waitFor(async()=>{const value=await first();return value&&value!==layout.anchor;},'下一页');
        await locator('.lb-results-paging button').filter({hasText:'上一页'}).click();
        await waitFor(async()=>await first()===layout.anchor,'上一页');
        row.searchAndPagination=true;
        if(width<=390){
          await locator('button.music-menu').click();
          await locator('dialog[open] button.music-menu-close').waitFor({state:'visible'});
          await screenshot(output,'navigation-'+width);
          for(const chord of ['Tab','Shift+Tab']){
            for(let step=0;step<17;step++){
              await tab.ax.pressKey(null,chord);
              verify(await read(()=>document.querySelector('dialog[open]')?.contains(document.activeElement)),'焦点逃出移动导航');
            }
          }
          await tab.ax.pressKey(null,'Escape');
          await waitFor(()=>read(()=>!document.querySelector('dialog[open]')&&document.querySelector('button.music-menu')?.getAttribute('aria-expanded')==='false'&&document.activeElement===document.querySelector('button.music-menu')),'Escape 关闭并恢复原焦点');
          row.keyboard={containedSteps:34,escapeClosed:true,triggerRestored:true};
        }
        row.errors.push(...await read(()=>[...document.querySelectorAll('[data-qa-error]')].map(el=>el.innerText)));
      }catch(error){row.errors.push(String(error));}
      await saveResult(output,'library-check.json',results);
    }
  });
  return {status:results.every(row=>!row.errors.length)?'passed':'failed',results};
}

if(typeof process!=='undefined'&&process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const base=localOrigin(process.argv[2]||'http://127.0.0.1:8873');
  const {start,appResponse,showScriptErrors,requireAnonymous}=(await import('../tests/browser/qa-host.cjs')).default;
  await requireAnonymous(base);
  const {origin}=await start({
    async route(context){
      const {type,body,status}=await appResponse(base,context,{observer:showScriptErrors});
      context.reply(body,type,status);
    },
  });
  const out=process.argv[3]?resolve(process.argv[3]):undefined;
  console.log(origin+'/?view=works');
  console.log('nodeRepl.write(await (await import('+JSON.stringify(import.meta.url)+')).run(iab,'+JSON.stringify(origin)+','+JSON.stringify(out)+'))');
}
