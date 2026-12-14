// Browser actions exercise the production React controls. The runner never
// posts a score itself. Only the editor can send the save request.
if (location.protocol !== 'http:' || location.hostname !== '127.0.0.1') throw Error('仅供本机验收');
const frame = document.querySelector('iframe');
const status = document.querySelector('#status');
const results = document.querySelector('#results');
const width = Number(new URLSearchParams(location.search).get('width') || 1280);
const roster = document.documentElement.dataset.fixture === 'witchx';
const size = roster ? 5 : 7;
const videoId = roster ? 'DYigxyW8Oiw' : 'b6bSGu1YdRM';
const workId = 'recNativeMv' + videoId;
const prompt = roster ? '请在“添加成员评分”中选择本人，核对官网资料照后评分。' : '请点击照片下的“个人评分”。';
const doc = () => frame.contentDocument;
const picker = () => doc().querySelector('.personal-mv-picker select');
const cards = () => [...doc().querySelectorAll(roster ? '[data-roster-score-member]' : '[data-photo-member]')];
const memberId = card => roster ? card.dataset.rosterScoreMember : card.dataset.photoMember;
const firstTarget = () => roster ? picker() : cards()[0];
const dirty = () => doc().querySelector('[data-dirty="true"],[data-navigation-blocked="true"]');
const label = value => value === null ? '未评分' : String(value);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let busy = false;

async function until(probe, description) {
  const end = performance.now() + 12000;
  do {
    const value = probe();
    if (value) return value;
    await sleep(40);
  } while (performance.now() < end);
  throw Error(description);
}
function check(condition, message) {
  if (!condition) throw Error(message);
}
async function state(action = 'state') {
  const init = {credentials:'omit', mode:'same-origin', redirect:'error', cache:'no-store', signal:AbortSignal.timeout(10000)};
  if (action !== 'state') Object.assign(init, {method:'POST', headers:{'Content-Type':'application/json'}, body:'{}'});
  const response = await fetch('/score/' + action, init);
  check(response.ok, '本机服务暂时不可用，请核对服务后重试。');
  const data = await response.json();
  const {catalog, attempts, writes, fault} = data;
  const saved = catalog.personalMvRatings.entries.filter(r => r.score !== null || r.stylingScore !== null);
  const names = new Map(catalog.members.map(m => [m.id, m.stageName]));
  results.value = [
    '已评分 ' + saved.length + '/' + size + ' 人', '保存请求 ' + attempts + ' 次', '实际写入 ' + writes + ' 笔',
    fault === 'fail' ? '下次写入回滚' : fault === 'lose' ? '下次回执丢失' : '',
    ...saved.map(row => names.get(row.memberId) + ' 表现 ' + label(row.score) + ' / 造型 ' + label(row.stylingScore)),
  ].filter(Boolean).join(' · ');
  return data;
}

function scrollToCard(element) {
  const win = frame.contentWindow;
  win.scrollTo({top:win.scrollY + element.getBoundingClientRect().top - 12, behavior:'instant'});
}
async function openPage() {
  const previous = doc();
  if (frame.hasAttribute('src')) frame.contentWindow.location.reload();
  else frame.src = '/score/';
  await until(() => doc() && doc() !== previous && (roster ? picker() : cards().length === size),
    roster ? '未找到成员名册，请重载读回。' : '未找到完整的七张成员照片，请重载读回。');
  check(doc().querySelector('.detail')?.dataset.workId === workId, '作品身份错误');
  check(doc().querySelector('.detail h1')?.textContent === (roster ? 'BLALA' : '3!4!'), '作品片名错误');
  const data = await state();
  if (roster) {
    const options = [...picker().options].filter(option => option.value);
    check(options.length === size && data.catalog.members.every(member =>
      options.some(o => o.value === member.id && o.textContent === member.cnName + ' · ' + member.stageName)),
    'W!TCHX 五人名册不一致');
    check(doc().querySelector('.music-work-title > p')?.textContent==='歌词影像 · Official Lyric Video', '没有标明歌词版');
    check(cards().length === data.catalog.personalMvRatings.entries.length, '读回的成员卡片数量与评分记录不一致');
  }
  for (const element of doc().querySelectorAll('.work-aside,.video-stage,.detail-return')) element.inert = true;
  scrollToCard(firstTarget());
  return data;
}
function geometry() {
  const viewport = doc().documentElement;
  return '设定 ' + width + ' px，页面可用 ' + viewport.clientWidth + ' px，横向超出 ' +
    Math.max(0, viewport.scrollWidth - viewport.clientWidth) + ' px';
}
function cardFor(id) {
  const card = cards().find(node => memberId(node) === id);
  const score = card?.querySelector('[data-score-member]');
  check(score?.dataset.scoreMember === id && score.dataset.scoreKind === 'personal', '成员与照片不一致');
  return {card, score};
}
async function chooseMember(member) {
  const select = picker();
  const before = new Set(cards().map(memberId));
  scrollToCard(select);
  select.focus({preventScroll:true});
  select.value = member.id;
  check(select.value === member.id, member.stageName + ' 不在名册中');
  select.dispatchEvent(new (frame.contentWindow.Event)('change', {bubbles:true}));
  await until(() => cards().some(card => memberId(card) === member.id), member.stageName + ' 未显示成员资料照');
  before.add(member.id);
  check(cards().length === before.size && cards().every(card => before.has(memberId(card))) &&
    new Set(cards().map(memberId)).size === before.size, '选择成员时丢失或重复了已有卡片');
  const {card} = cardFor(member.id);
  check(card.querySelector('.cast-copy strong')?.textContent === member.cnName + ' · ' + member.stageName,
    member.stageName + ' 的照片署名与所选成员不一致');
}
function fill(input, value) {
  const win = frame.contentWindow;
  Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value').set.call(input, String(value));
  input.dispatchEvent(new win.Event('input', {bubbles:true}));
}
function verifySaved(data, expected) {
  const {catalog, writes} = data;
  const entries = catalog.personalMvRatings.entries;
  check(writes === expected.size && entries.length === expected.size, '实际写入或评分人数不一致');
  for (const [id, [score, styling]] of expected) {
    const row = entries.find(r => r.memberId === id);
    check(row?.workId === workId && catalog.works[0].id === workId && row.videoId === videoId && row.revision === 1 &&
      row.score === score && row.stylingScore === styling, '有一项写入不属于对应作品、本人或原始版本');
  }
}
async function verifyMembers() {
  const initial = await state();
  check(!initial.writes && !initial.attempts && !initial.fault && !dirty(), '逐人验证需要空白模拟分数，请先核对当前结果，再清空本机模拟分数。');
  check(initial.catalog.members.length === size && new Set(initial.catalog.members.map(m => m.id)).size === size, '待验成员名册不完整');
  const expected = new Map();
  for (const [index, member] of initial.catalog.members.entries()) {
    const name = member.stageName;
    status.value = (index + 1) + '/' + size + ' · ' + name + ' · 核对本人照片、输入与保存';
    if (roster) await chooseMember(member);
    const {card, score} = cardFor(member.id);
    scrollToCard(card);
    const image = await until(() => {
      const img = card.querySelector('img');
      return img?.complete && img.naturalWidth && img;
    }, name + ' 照片未载入');
    check(image.src === new URL(initial.photos[member.id], location.origin).href, name + ' 的照片与已核对的认人照不一致');
    const button = score.querySelector('.credit-score-action');
    const photo = image.closest(roster ? '.photo' : '.mv-identity-frame');
    check(photo && photo.nextElementSibling?.contains(button), name + ' 的评分入口未紧跟本人照片');
    const buttonBox = button.getBoundingClientRect(), photoBox = photo.getBoundingClientRect();
    check(buttonBox.width > 0 && photoBox.width > 0 && buttonBox.top >= photoBox.bottom - 1 &&
      Math.min(buttonBox.right, photoBox.right) > Math.max(buttonBox.left, photoBox.left), name + ' 的评分按钮不在照片下方');
    if (button.getAttribute('aria-expanded') !== 'true') button.click();
    const form = await until(() => score.querySelector('fieldset'), name + ' 的表单未展开');
    const fields = [...form.querySelectorAll('input[type=number]')];
    check(form.querySelector('legend')?.textContent === member.cnName + ' · ' + name &&
      fields.length === 2 && fields.every(field => field.value === '' &&
      field.getAttribute('aria-label')?.startsWith(form.querySelector('legend').textContent + '的')), name + ' 的表单串入其他分数');
    const values = [index === 0 ? 0 : index + 0.5, 8.5 - index * 0.5];
    fields.forEach((field, i) => fill(field, values[i]));
    const save = await until(() => form.querySelector('.editor-actions button:not(:disabled)'), name + ' 无法保存');
    const simulate = index === 1 ? 'fail' : index === 2 ? 'lose' : '';
    if (simulate) await state(simulate);
    save.click();
    if (simulate) {
      await until(() => save.textContent.trim() === '核对上次保存' && !save.disabled, name + ' 未出现重试入口');
      check(fields.every((field, i) => field.disabled && field.value === String(values[i])), name + ' 的重试输入没有保留');
      check(form.dataset.navigationBlocked === 'true', name + ' 未阻止未确认时离开');
      const intermediate = await state();
      const interimExpected = new Map(expected);
      if (simulate === 'lose') interimExpected.set(member.id, values);
      verifySaved(intermediate, interimExpected);
      save.click();
    }
    await until(() => form.querySelector('.save-message')?.textContent === '已保存' &&
      score.querySelector('.mv-inline-summary')?.textContent === '表现 ' + values[0] + ' · 造型 ' + values[1] &&
      !dirty(), name + ' 保存后未读回准确分数');
    expected.set(member.id, values);
    verifySaved(await state(), expected);
    check(doc().documentElement.scrollWidth <= doc().documentElement.clientWidth, name + ' 的评分表单横向溢出');
  }
  const reloaded = await openPage();
  verifySaved(reloaded, expected);
  check(reloaded.attempts === size + 2, '保存与两次重试的请求数有误');
  for (const [id, [score, styling]] of expected) {
    const slot = cardFor(id).score;
    check(slot.querySelector('.mv-inline-summary')?.textContent === '表现 ' + score + ' · 造型 ' + styling,
      '重载后照片下方显示的分数不一致');
    if (roster) {
      slot.querySelector('.credit-score-action').click();
      const form = await until(() => slot.querySelector('fieldset'), '重载后未展开本人的评分');
      const fields = form.querySelectorAll('input[type=number]');
      check(fields[0]?.value === String(score) && fields[1]?.value === String(styling) && !dirty(),
        '重载后重新展开的评分与本人保存结果不一致');
    }
  }
  return size + '/' + size + ' 人通过 · 零分、小数、回滚、丢回执、重试与页面重载均已核对 · ' + geometry();
}

async function run(action) {
  if (busy) return;
  busy = true;
  const buttons = document.querySelectorAll('button');
  buttons.forEach(button => { button.disabled = true; });
  try {
    if (action === 'open') {
      check(Number.isInteger(width) && width >= 280 && width <= 5000, '请输入 280 至 5000 的整数宽度');
      frame.style.width = width + 'px';
    }
    if (action === 'run') status.value = await verifyMembers();
    else if (['fail','lose','cancel'].includes(action)) {
      await state(action);
      status.value = action === 'cancel' ? '已取消模拟。' : '仅下次保存生效，提交后在本人照片下点击“核对上次保存”。';
    } else if (action === 'jump') {
      scrollToCard(firstTarget());
      status.value = geometry();
    } else {
      if (action !== 'open') check(!dirty(), '请先保存或核对照片下尚未确认的输入。');
      if (action === 'reset') await state('reset');
      await openPage();
      status.value = (action === 'reload' ? '已重载并读回。' : prompt) + geometry();
    }
  } catch (error) {
    status.value = error.message;
  } finally {
    busy = false;
    buttons.forEach(button => { button.disabled = false; });
  }
}

window.addEventListener('message', event => {
  if (busy || event.origin !== location.origin || event.source !== frame.contentWindow || event.data?.fixture !== 'score') return;
  if (event.data.message === 'unavailable') status.value = '本机仅验收成员评分。' + prompt;
  if (event.data.message === 'error') status.value = '读回失败，请确认本机服务后重载。';
  if (['attempt','saved'].includes(event.data.message)) {
    state().then(() => { if (event.data.message === 'saved') status.value = '已保存并读回本机分数。' + geometry(); })
      .catch(error => { status.value = error.message; });
  }
});
for (const button of document.querySelectorAll('button')) button.onclick = () => run(button.id);
void run('open');
