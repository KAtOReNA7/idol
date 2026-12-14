// Local, read-only run. Enable it with --reviewed-portraits on journey-server.cjs.
const query = new URLSearchParams(location.search);
const frame = document.querySelector('iframe');
const runButton = document.querySelector('#run');
const status = document.querySelector('output');
const width = Math.max(320,Math.min(2560,Number(query.get('width')) || 390));
const run = (query.get('run') || 'portraits').slice(0,64);
frame.style.width = width + 'px';
const delay = ms => new Promise(resolve => setTimeout(resolve,ms));
async function wait(read, issue, timeout=10000) {
  const end = performance.now()+timeout;
  do {
    const state = read();
    if (state) return state;
    await delay(35);
  } while (performance.now()<end);
  throw Error(issue);
}
function ensure(ok, message) {
  if (!ok) throw Error(message);
}
const loaded = img => img?.complete && img.naturalWidth>0 && img.naturalHeight>0;

async function checkLightbox(doc, button, source, escape) {
  ensure(button && !button.disabled && button.clientHeight, '没有对应的可见原图入口');
  button.focus({preventScroll:true});
  button.click();
  const dialog = await wait(()=>doc.querySelector('.photo-lightbox[role="dialog"]'),'没有显示原图');
  const close = dialog.querySelector('.photo-lightbox-close');
  let retried = false;
  try {
    await wait(()=>doc.activeElement===close,'打开后焦点未到关闭按钮');
    const img = await wait(()=>{
      const image = dialog.querySelector('img');
      if (loaded(image)) return image;
      const retry = dialog.querySelector('.photo-lightbox-retry:not([disabled])');
      if (retry) {
        if (retried) throw Error('原图重试后仍不可用');
        retried = true;
        retry.click();
      }
    },'等待解码原图超时',25000);
    ensure(img.getAttribute('src')===source,'原图地址与本人的出处不符');
    return {size:[img.naturalWidth,img.naturalHeight],retried};
  } finally {
    if (escape) {
      doc.dispatchEvent(new frame.contentWindow.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
    } else close.click();
    await wait(()=>!dialog.isConnected && doc.activeElement===button,'关闭原图未回到本人的入口');
  }
}

async function inspect(doc, person) {
  // While the theme finishes loading the detail stays mounted but hidden.
  const card = await wait(()=>{
    const current = doc.querySelector('.cast-card[data-photo-member="'+person.memberId+'"]');
    return current?.clientWidth>0 && !current.closest('[hidden],[inert]') && current;
  },'成员卡在样式加载后仍不可见');
  const view = card.querySelector('.mv-identity-frame');
  view.scrollIntoView({block:'center',behavior:'instant'});
  const thumb = await wait(()=>{
    const img = view.querySelector('img');
    return loaded(img) && img;
  },'预览未完成解码');
  const name = await wait(()=>{
    const current = card.querySelector('.member-display-name');
    return current?.getBoundingClientRect().height && current.innerText.trim() && current;
  },'成员姓名未显示');
  const label = name.textContent.trim();
  ensure(name.innerText.trim().toLowerCase()===label.toLowerCase(),'姓名显示与原文不符');
  ensure(label && view.getAttribute('aria-label')?.includes(label),'原图入口与姓名不符');
  const fig = view.closest('figure');
  const caption = fig.querySelector('figcaption');
  ensure(caption?.querySelector('a')?.getAttribute('href')===person.sourceUrl,'图注出处不符');
  if (person.preview) {
    ensure(thumb.getAttribute('src')===person.preview && thumb.naturalWidth===480 && thumb.naturalHeight===640,'预览版本或尺寸不符');
    ensure(caption.innerText.includes(person.label),'版本图注不符');
  }
  const history = [...fig.querySelectorAll('.mv-identity-history')];
  ensure(person.history.length===history.length,'历史图数量不符');
  ensure(card.scrollWidth<=card.clientWidth+1 && doc.documentElement.scrollWidth<=doc.documentElement.clientWidth,'内容横向溢出');
  const result = {body:doc.documentElement.clientWidth, card:card.clientWidth, frame:view.clientWidth,
    preview:[thumb.naturalWidth,thumb.naturalHeight], checkedPreview:Boolean(person.preview), history:[]};
  if (query.has('previews')) return result;
  result.original = await checkLightbox(doc,view,person.original,true);
  for (const [index,row] of history.entries()) {
    const target = person.history[index];
    ensure(row.querySelector('a')?.getAttribute('href')===target.sourceUrl,'旧图原出处不符');
    const button = row.querySelector('button');
    ensure(button?.getAttribute('aria-label')?.includes(label),'旧图与姓名不符');
    result.history.push(await checkLightbox(doc,button,target.original,false));
  }
  return result;
}

runButton.onclick = async () => {
  runButton.disabled = true;
  let seen = 0, passed = 0;
  try {
    const response = await fetch('/__qa/portrait-targets');
    ensure(response.ok,'无法获取检查清单');
    const works = (await response.json()).filter(work=>!query.has('work') || query.get('work')===work.workId);
    const total = works.reduce((n,work)=>n+work.members.filter(m=>!query.has('member') || m.memberId===query.get('member')).length,0);
    ensure(total,'未匹配任何成员');
    for (const work of works) {
      if (query.has('member') && !work.members.some(person=>person.memberId===query.get('member'))) continue;
      frame.src = '/?view=works&video=mv&work='+encodeURIComponent(work.workId);
      const doc = await wait(()=>{
        const doc = frame.contentDocument;
        const view = doc?.querySelector('.detail[data-work-id="'+work.workId+'"]');
        return doc?.readyState==='complete' && view?.querySelectorAll('.cast-card[data-photo-member]').length===work.members.length && doc;
      },work.title+' 的成员人数不符',15000);
      await wait(()=>[...doc.querySelectorAll('link[rel="stylesheet"]')].every(style=>style.sheet),'作品页样式未完成');
      await doc.fonts.ready;
      for (const person of work.members) {
        if (query.has('member') && person.memberId!==query.get('member')) continue;
        status.textContent = (++seen)+'/'+total+' · '+work.title;
        const row = {run,slug:work.slug,kind:'portrait',id:work.workId,member:person.memberId,width,ok:false};
        try {
          Object.assign(row,await inspect(doc, person));
          row.ok = true;
          passed++;
        } catch (error) { row.error = error.message; }
        const saved = await fetch('/__qa/report',{method:'POST',body:JSON.stringify([row])});
        ensure(saved.ok,'未能保存检查结果');
      }
    }
    status.textContent='已完成 '+seen+' 个成员位置，'+passed+' 个通过。';
  } catch (error) { status.textContent=String(error); }
  finally { runButton.disabled=false; }
};
