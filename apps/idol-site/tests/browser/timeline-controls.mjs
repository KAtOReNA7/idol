export async function run(iab,origin,output){
  const {withTab,waitFor,verify,saveResult,localOrigin}=await import('./codex-controls.mjs');
  const base=localOrigin(origin);
  const results={scope:'合成时间轴、回调与目标焦点，未访问实际用户记录',checks:[],consoleErrors:[],blockedExternalRequests:[]};
  const pass=name=>results.checks.push({name,passed:true});
  try{
    await withTab(iab,async({tab,locator,read,resize,screenshot})=>{
      const ready=group=>locator('[data-timeline-host="recFixtureGroup'+group+'"][data-timeline-ready="true"]')
        .waitFor({state:'visible',timeoutMs:12000});
      const select=(name,value)=>locator('select[aria-label="'+name+'"]').selectOption(value);
      const target='[data-timeline-event-trigger="fixture-multi-target"][data-timeline-target-id="recFixtureMemberA2"]';
      const first='[data-timeline-event-trigger="fixture-multi-target"][data-timeline-target-id="recFixtureMemberA"]';
      await tab.goto(base+'/artists/fixture-a?section=updates');
      await ready('A');
      for(const width of [320,390,1280]){
        await resize(width);
        const info=await read(()=>{
          const timeline=document.querySelector('.artist-timeline');
          const ids=[...timeline.querySelectorAll('[data-timeline-event-id]')].map(node=>node.dataset.timelineEventId);
          return {overflow:document.documentElement.scrollWidth>innerWidth+1,ids,
            lists:timeline.querySelectorAll('ol.at-list').length,
            controls:timeline.querySelectorAll('button[aria-pressed],select,details.at-sources').length,
            pending:timeline.textContent.includes('NEVER_RENDER_HELD_ASSERTION')};
        });
        verify(!info.overflow,'时间轴横向溢出 '+width);
        verify(info.lists===1&&!info.controls&&!info.pending,'时间轴应只有一条只读主轴，隐藏待核资料');
        verify(info.ids.length===11&&info.ids.includes('fixture-release')&&info.ids.includes('fixture-release-mv')&&
          info.ids.indexOf('fixture-multi-target')<info.ids.indexOf('fixture-agency'),'已确认的不同事件按时间排序');
        await screenshot(output,'host-'+width,true);
        pass('layout-'+width);
      }
      const prior=await tab.url();
      await select('合成团','recFixtureGroupB');
      await ready('B');
      await tab.back();
      await ready('A');
      verify(await tab.url()===prior,'跨团浏览器返回原地址');
      pass('browser-A-B-A');
      await select('资料状态','error');
      await locator('.artist-timeline [role="alert"] button').click();
      await ready('A');
      await select('资料状态','loading');
      await locator('.artist-timeline [role="status"]').waitFor({state:'visible'});
      await select('资料状态','ready');
      await ready('A');
      pass('loading-error-retry');
      for(const mode of ['dirty','uncertain']){
        await select('宿主模拟守卫',mode);
        await locator(first).click();
        verify(await locator('[aria-label="模拟目标页"]').count()===0,'保护期间不能离开时间轴');
      }
      await select('宿主模拟守卫','clean');
      await locator(target).press('Enter');
      await locator('[aria-label="模拟目标页"]').waitFor({state:'visible'});
      verify(await read(()=>document.querySelector('[aria-label="模拟目标页"]').textContent.includes('recFixtureMemberA2')),'键盘打开正确成员');
      await locator('[aria-label="模拟目标页"] button').click();
      await ready('A');
      await waitFor(()=>read(()=>document.activeElement?.dataset.timelineTargetId==='recFixtureMemberA2'),'恢复原成员按钮焦点');
      pass('host-guard-keyboard-and-exact-target-back');
      const diagnostics=await read(()=>document.querySelector('#qa-errors').textContent);
      verify(diagnostics==='','浏览器报错或拦截外部请求 '+diagnostics);
    });
    results.status='passed';
  }catch(e){results.status='failed';results.error=String(e);}
  await saveResult(output,'RESULTS.json',results);
  return results;
}
