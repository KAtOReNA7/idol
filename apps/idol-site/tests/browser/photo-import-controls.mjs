import {localOrigin, verify, waitFor} from './codex-controls.mjs';

// Use only the two URLs printed by photo-import-server.cjs. Keep the current
// viewport and avoid writing any files, including screenshots.
export async function run(iab, retryUrl, leaveUrl, emitImage) {
  const retry = localOrigin(retryUrl), leave = localOrigin(leaveUrl);
  verify(retry !== leave && iab?.tabs?.new, '需要两个独立的本机端口和 Codex 内置浏览器');
  const tab = await iab.tabs.new();
  const read = () => tab.playwright.evaluate(() => {
    const text = selector => document.querySelector(selector)?.textContent.trim() ?? '';
    const disabled = selector => document.querySelector(selector)?.disabled;
    return {
      width:innerWidth, height:innerHeight, title:document.title, heading:text('main h1'),
      progress:text('.photo-pick small'), notice:text('[role=status]'), error:text('[role=alert]'),
      rows:Array.from(document.querySelectorAll('.photo-import-state > span'), el => el.textContent.trim()),
      previews:Array.from(document.querySelectorAll('.photo-import-preview img'), img =>
        [img.naturalWidth, img.naturalHeight].join('×')),
      pick:disabled('input[type=file]'), check:disabled('.photo-import-actions button:not(.primary)'),
      submit:disabled('.photo-import-actions .primary'), label:text('.photo-import-actions .primary'),
      summary:text('.photo-import-actions small'), trace:text('#trace'), mounted:!!document.querySelector('main'),
    };
  });
  const click = selector => tab.playwright.locator(selector).click({timeoutMs:4000});
  const until = (predicate, label) => waitFor(async () => {
    const state = await read();
    return predicate(state) && state;
  }, label, 6000);
  const checkTrace = async (sequence, suffix = '没有等待中的回执 · 中止 0 · 拒绝 0') => {
    await click('#inspect');
    return until(s => s.trace === sequence + ' · ' + suffix, sequence);
  };
  const start = async base => {
    const url = base + '/manage/photos';
    await tab.goto(url);
    const ready = await until(s => s.rows.join() === '待加入,待加入' && !s.pick, '两张图片可选');
    verify(ready.title === '补充造型图 · 本机合成验收' && ready.heading === '补充造型图' &&
      await tab.url() === url && ready.submit && !ready.error, '确认本机测试页面和初始状态');
    await click('#select');
    await until(s => s.previews.join() === '96×128,96×128' && s.notice === '已匹配 2 张图片。' &&
      s.progress === '已选择 2 张' && !s.submit && !s.check, '解码预览两张合成图');
    await click('.photo-import-actions .primary');
  };
  const capture = async () => { if (emitImage) await emitImage(await tab.screenshot({fullPage:true})); };
  try {
    await start(retry);
    const first = '读取 → 读取 → 准备A → 上传A → 读取 → 准备B → 上传B';
    const held = '回执等待放行 · 中止 0 · 拒绝 0';
    await waitFor(async () => {
      await click('#inspect');
      return (await read()).trace.endsWith(held);
    }, '首张已完成，第二张回执仍等待放行', 6000);
    const busy = await checkTrace(first, held);
    verify(busy.rows.join() === '已加入,正在加入…' && busy.pick && busy.check && busy.submit, '上传中的逐张进度及互斥');
    await click('#release');
    await until(s => s.label === '核对并继续' && !s.submit, '未完成时提供续传');
    const pending = await checkTrace(first + ' → 读取');
    verify(pending.rows.join() === '已加入,未完成' && pending.progress === '已加入 1 张 · 已选择 1 张' &&
      pending.error.includes('尚未确认加入结果，请核对后继续。') && !pending.notice &&
      !pending.summary.includes('全部加入') && !pending.check, '首张保留，次张不误报成功');
    await capture();
    await click('.photo-import-actions .primary');
    await until(s => s.rows.join() === '已加入,已加入' && !s.check, '续传成功');
    const both = first + ' → 读取 → 读取 → 上传B → 读取';
    const done = await checkTrace(both);
    verify(done.progress === '已加入 2 张 · 已选择 0 张' && done.summary === '本批造型图已全部加入。' &&
      !done.error && done.pick && done.submit && done.notice === '已加入 1 张造型图。', '仅补入第二张');
    await capture();
    await click('.photo-import-actions button:not(.primary)');
    await until(s => !s.notice && !s.check, '手动复核清空旧提示');
    const checked = await checkTrace(both + ' → 读取');
    verify(checked.progress === done.progress && !checked.error, '手动核对不重复上传');
    await start(leave);
    const startSequence = '读取 → 读取 → 准备A';
    await waitFor(async () => {
      await click('#inspect');
      const s = await read();
      return s.trace === startSequence + ' · ' + held && s.rows[0] === '正在加入…' && s.submit;
    }, '首张等待准备回执', 6000);
    await click('#leave');
    await waitFor(async () => {
      await click('#inspect');
      const s = await read();
      return !s.mounted && s.trace.includes('中止 1');
    }, '离开组件后准备请求已中止', 6000);
    await click('#release');
    const left = await checkTrace(startSequence, '没有等待中的回执 · 中止 1 · 拒绝 0');
    const logs = await tab.dev.logs({levels:['error','warn','warning']});
    return {busy, pending, done, checked:checked.trace, left:left.trace, logs};
  } catch (error) {
    const state = await read();
    await capture();
    if (state.mounted && state.title === '补充造型图 · 本机合成验收') await click('#leave');
    throw Error(error.message + ' ' + JSON.stringify(state));
  } finally { await tab.close(); }
}
