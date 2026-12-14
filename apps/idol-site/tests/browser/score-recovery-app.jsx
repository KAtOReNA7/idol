import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {PublicAccessProvider} from '@/components/public-access';
import {Editor} from '@/components/catalog/record-editor';
import '@/app/globals.css';
import '@/app/music-experience.css';
import '@/app/candidate-experience.css';
import '@/app/work-experience.css';
import '@/app/work-theme-tokens.css';
// WorkDetail brings these in via PublicWorkCredits and MvIdentityPhoto. In
// particular, an open LOONA editor spans the card, not the avatar column.
import '@/components/public-work-credits.css';
import '@/components/mv-photo-reference.css';
import '@/components/mv-identity-photo.css';
import {fixture, clip, revision} from './score-recovery-fixture.cjs';
import {readLayout,readSubmit,scoreFields} from './score-recovery-measure.cjs';

if (location.protocol !== 'http:' || location.hostname !== '127.0.0.1') throw Error('仅限本机验收');
const theme = location.pathname.slice(1);
const loona = theme === 'loona';
const triples = theme === 'triples';
const themeClass = document.querySelector('#root').dataset.class;
const root = createRoot(document.querySelector('#root'));
const one = selector => document.querySelector(selector);
const field = name => one('.editor [aria-label="' + name + '"]');
const submit = () => one('.editor-actions button.primary');
const stage = '作品整体舞台分';
const assert = (ok, message) => { if (!ok) throw Error(message); };
const tick = () => new Promise(done => setTimeout(done, 0));
async function until(check, message) {
  const end = performance.now() + 5000;
  while (!check()) {
    assert(performance.now() < end, message);
    await new Promise(done => setTimeout(done, 12));
  }
}
async function change(name, value) {
  const control = field(name);
  assert(control && !control.disabled, name + ' 无法输入');
  control.focus();
  const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control),'value');
  descriptor.set.call(control, value);
  control.dispatchEvent(new Event('input', {bubbles:true}));
  control.blur();
  await tick();
  assert(control.value === value || (control.type === 'number' && control.valueAsNumber === Number(value)), name + ' 输入丢失');
}

// Use the painted solid background, not the theme's nominal color variables.
function contrast(node) {
  const rgb = text => {
    assert(/^rgba?\(/.test(text), '颜色格式无法核对 ' + text);
    return text.match(/[\d.]+/g).map(Number);
  };
  const composite = ([r,g,b,a=1], under) => [r,g,b].map((v,i) => v*a + under[i]*(1-a));
  const luminance = c => c.map(x => x/255).map(x => x<=0.04045 ? x/12.92 : ((x+0.055)/1.055)**2.4)
    .reduce((sum,x,i) => sum+x*[0.2126,0.7152,0.0722][i],0);
  const layers = [];
  let uncertain = false;
  for (let el=node; el; el=el.parentElement) {
    const style = getComputedStyle(el);
    if (style.backgroundImage !== 'none' || style.opacity !== '1') uncertain=true;
    const layer = rgb(style.backgroundColor);
    layers.push(layer);
    if ((layer[3] ?? 1) === 1) break;
  }
  const bg = layers.reduceRight((under, layer) => composite(layer,under), [255,255,255]);
  const fg = composite(rgb(getComputedStyle(node).color), bg);
  const a=luminance(fg), b=luminance(bg);
  const ratio=(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
  const rect=node.getBoundingClientRect();
  return {fg:fg.map(Math.round),bg:bg.map(Math.round),font:parseFloat(getComputedStyle(node).fontSize),
    width:Math.round(rect.width),height:Math.round(rect.height),ratio:Number(ratio.toFixed(3)),
    pass:!uncertain && ratio>=4.5,...(uncertain?{manual:'存在透明层或渐变背景'}:{})};
}

function inspect(row) {
  const editor = one('.editor');
  const width = document.documentElement.clientWidth;
  const buttons = [...editor.querySelectorAll('.score-recovery button.text-button')];
  const checks = buttons.length ? buttons : [submit()];
  const box = editor.getBoundingClientRect();
  row.outside = [...editor.querySelectorAll('.score-recovery, .score-recovery p, button, input, select, textarea, .loona-score-stepper')].flatMap(el => {
    const rect = el.getBoundingClientRect();
    const outside = rect.left < box.left-1 || rect.right > box.right+1 || (el.matches('p,button') && el.scrollWidth > el.clientWidth+1);
    return outside ? [{tag:el.localName,name:el.getAttribute('aria-label')||el.textContent.trim().slice(0,30),
      width:Math.round(rect.width),left:Math.round(rect.left-box.left),scrollWidth:el.scrollWidth}] : [];
  });
  // A vertical scrollbar consumes content width but does not change the
  // viewport under test. Still measure overflow against the smaller value.
  row.width = innerWidth;
  row.clientWidth = width;
  row.editorWidth = Math.round(box.width);
  row.editorScroll = editor.scrollWidth;
  row.pageScroll = document.documentElement.scrollWidth;
  const card = editor.closest('.cast-card, .public-recognition-grid li, .work-aside');
  if (card) row.cardWidth = Math.round(card.getBoundingClientRect().width);
  const fields = row.extended?.inputs ?? scoreFields(editor);
  row.numbers = fields.map(({name:label,value,font,width,clientWidth,contentWidth,clientMinusContent,clientMinusPaddingBox,
    available,textWidth,measuredTextWidth,suffixIntrusion,suffixOverText,fits})=>({
    label,value,font,width,clientWidth,contentWidth,clientMinusContent,clientMinusPaddingBox,
    available,textWidth,measuredTextWidth,suffixIntrusion,suffixOverText,clipped:!fits,
  }));
  row.overflow = row.outside.length>0 || row.pageScroll>width+1 || editor.scrollWidth>editor.clientWidth+1;
  row.controls = checks.map(button => {
    const message = button.closest('.score-recovery')?.querySelector('p[role=status]') || one('.save-message.error[role=status]');
    const hint = message ? contrast(message) : null;
    return {name:button.textContent.trim(),height:button.getBoundingClientRect().height,
      hint, action:contrast(button)};
  });
  row.visualErrors = [];
  if (row.overflow) row.visualErrors.push('编辑区横向溢出');
  if (row.numbers.some(x=>x.clipped)) row.visualErrors.push('评分输入框放不下当前分数');
  if (row.name!=='credit' && row.controls.some(x=>!x.hint?.height)) row.visualErrors.push('未显示恢复提示');
  if (row.controls.some(x=>x.hint?.manual || x.action.manual)) row.visualErrors.push('颜色存在透明层或渐变，待复核');
  if (row.controls.some(x=>x.hint && x.hint.ratio<4.5 || x.action.ratio<4.5)) row.visualErrors.push('提示或按钮对比度低于 4.5');
  if (buttons.length && row.controls.some(x=>x.height<44)) row.visualErrors.push('还原按钮高度不足 44 px');
}

async function runCase(row, manual) {
  const {name} = row;
  const credit = name === 'credit';
  const member = name === 'member' || credit, retry = name === 'receipt';
  const extra = (label,read) => {
    if (!row.extended) return;
    try { Object.assign(row.extended, read()); }
    catch (error) { (row.extended.errors??=[]).push(label+' '+error.message); }
  };
  const {table,id,trace,fetch,onSaved} = fixture(member,retry);
  window.fetch = fetch;
  const props = {table,id,onSaved,mode:'live',initiallyOpen:true,compact:member,loona:loona&&member,triples:triples&&member,
    workView:member ? undefined : name === 'mv' ? 'mv' : 'stage', ...clip};
  function render(changes = {}) {
    Object.assign(props,changes);
    const editor = <Editor {...props}/>;
    const isStage = props.workView === 'stage';
    flushSync(() => root.render(<PublicAccessProvider canEdit>
      <div className={'work-experience '+themeClass} data-work-theme={theme}>
        <main><div data-browse-content=""><div key={name} className={'detail '+(isStage?'stage-view':'')}>
          {credit ? <section className="section cast-section" aria-label="成员与评分">
            <section className="public-work-credits" data-credit-work="recSyntheticWork">
              <ul className="public-recognition-grid"><li data-photo-member="recSyntheticMember">
                <figure className="mv-identity-photo" data-mv-identity="available">
                  <button className="mv-identity-frame" type="button" disabled aria-label="合成照片占位"/>
                  <div className="mv-photo-score"><div className="mv-inline-score" data-score-kind="native"
                    data-score-record={id} data-score-member="recSyntheticMember">
                    <button type="button" className="credit-score-action" aria-expanded="true" disabled>个人评分</button>
                    <div data-score-placement="credit"><div>{editor}</div></div>
                  </div></div>
                </figure><button type="button" disabled>合成成员 ↗</button>
              </li></ul>
            </section>
          </section> : member ? <section className="section cast-section" aria-label="成员与评分"><div className="cast-grid">
            <article className="cast-card" data-native-score-record={id} data-photo-member="recSyntheticMember" tabIndex={-1}>
              <div className="mv-photo-stack"><figure className="mv-identity-photo" data-mv-identity="missing">
                <button className="mv-identity-frame" type="button" disabled><span className="mv-identity-missing">认人图待补</span></button>
                <div className="mv-photo-score">{editor}</div>
              </figure></div>
              <div className="cast-copy">
                <button className="member-name" disabled><strong><span className="member-display-name">合成成员</span></strong></button>
                <div className="cast-scores"><span>表现 <b>0.0</b></span><span>造型 <b>未评分</b></span></div>
              </div>
            </article>
          </div></section> : <div className="work-detail-top"><div/><aside className={'work-aside '+(isStage?'stage-aside':'')}>{editor}</aside></div>}
        </div></div></main>
      </div>
    </PublicAccessProvider>));
  }
  render();
  await until(() => one('.editor textarea'), '未能载入模拟记录');
  if (row.extended) {
    await document.fonts.ready;
    extra('初始分数',()=>({initial:scoreFields(one('.editor'),contrast)}));
  }
  const note = member ? '我的备注' : '我的点评';
  const values = member ? {note:'本机成员备注',memory:'本机记忆点'} : {note:'本机保留的作品点评'};
  await change(note,values.note);
  if (member) {
    await change('记忆点',values.memory);
    if (loona || triples) {
      for (const label of ['表现分增加 0.1','表现分增加 0.1','表现分减少 0.1']) {
        const button = field(label);
        assert(button && !button.disabled, label+' 不可用');
        button.click();
        await tick();
      }
      assert(field('表现分').valueAsNumber===0.1, '加减按钮结果错误');
      row.stepper = true;
    }
    await change('表现分','10');
    await change('造型喜欢','8.4');
    // Public credits disappear when the MV is no longer verifiable. Check the
    // real narrow native editor while it is still on the public credit card.
    if (credit) Object.assign(values,{score:10,stylingScore:8.4});
    else render({mvConflict:true});
  } else {
    if (name !== 'mv') await change(stage,'0');
    if (name === 'both') render({workView:'mv'});
    if (name === 'both' || name === 'mv') await change('MV 分数',name==='both'?'9.5':'10');
    if (retry) {
      submit().click();
      await until(() => submit()?.textContent.trim()==='核对上次保存', '未出现核对入口');
      render({stageVideoId:'BBBBBBBBBBB',sourceKey:'BBBBBBBBBBB'});
      assert(!one('.score-recovery') && field(stage).disabled && field(note).disabled && one('[data-navigation-blocked=true]'),
        '待核对时未锁定原操作');
      values.stageScore = 0;
    } else render({stageVideoId:null,sourceKey:null,mvConflict:name!=='stage'});
  }
  await document.fonts.ready;
  await tick();
  extra('编辑区',()=>readLayout(one('.editor'),contrast));
  inspect(row);
  if (manual) return;
  async function restore(label) {
    const button = [...document.querySelectorAll('.score-recovery button.text-button')].find(el=>el.textContent.trim()===label);
    assert(button && !button.disabled && submit().disabled, label+' 不可用或可误交');
    button.focus();
    assert(document.activeElement===button, label+' 无法聚焦');
    button.click();
    await tick();
    row.focus = document.activeElement?.getAttribute('aria-label');
    assert(document.activeElement===field(member?'记忆点':note), '还原后焦点离开文字输入框');
    assert(trace.bodies.length===0 && field(note).value===values.note, '还原自动提交或清空文字');
  }
  if (credit) {
    assert(field('表现分').valueAsNumber===10 && field('造型喜欢').valueAsNumber===8.4, '原生署名卡分数错误');
  } else if (member) {
    await restore('还原成员评分');
    assert(field('表现分').valueAsNumber===0 && field('造型喜欢').value==='' && field('表现分').disabled &&
      field('造型喜欢').disabled && field('记忆点').value===values.memory, '成员双分或记忆点恢复错误');
  } else if (!retry) {
    if (name !== 'stage') {
      await restore('还原 MV 分数');
      assert(field('MV 分数').valueAsNumber===7, 'MV 分数未还原');
    }
    if (name === 'both') {
      assert(submit().disabled, '另一个冲突仍未解决却可提交');
      render({workView:'stage'});
      assert(field(stage).valueAsNumber===0, '还原 MV 分数覆盖了舞台草稿');
    }
    if (name !== 'mv') {
      await restore('还原舞台分');
      assert(field(stage).valueAsNumber===6 && field(stage).disabled, '失去舞台来源后分数恢复错误');
    }
  }
  assert(!submit().disabled && !one('.score-recovery'), '核对或单独保存入口不可用');
  extra('可用提交按钮',()=>({save:readSubmit(submit(),contrast)}));
  submit().click();
  await until(() => trace.confirmed===1 && !one('.editor[data-dirty],.editor[data-navigation-blocked]'), '保存未确认');
  extra('保存反馈',()=>({saved:contrast(one('.editor .save-message[role=status]'))}));
  const request = JSON.parse(trace.bodies[0]);
  assert(trace.reads===1 && trace.writes===1 && !trace.rejected && trace.bodies.length===(retry?2:1), '请求或模拟写入次数不符');
  assert(Object.keys(request.values).length===Object.keys(values).length &&
    Object.entries(values).every(([key,value])=>request.values[key]===value), '保存包含意外内容');
  if (retry) {
    assert(trace.bodies[0]===trace.bodies[1] && request.revision===revision && request.stageVideoId===clip.stageVideoId &&
      request.stageSourceKey===clip.sourceKey, '核对时改写了原请求');
    row.identicalRetry=true;
  } else assert(!('stageVideoId' in request || 'stageSourceKey' in request), '文字保存夹带了来源');
  Object.assign(row,{fields:Object.keys(request.values),requests:trace.bodies.length,writes:trace.writes});
  assert(!row.visualErrors.length,row.visualErrors.join('，'));
}

const cases = ['stage','mv','member','both','receipt','credit'];
window.runRecovery = async (selection=cases,extended=false) => {
  const rows=[];
  for (const name of selection) {
    const row={name,passed:false,width:innerWidth,clientWidth:document.documentElement.clientWidth};
    if (extended) row.extended={};
    try { await runCase(row,false); row.passed=true; }
    catch (error) {
      row.error=String(error.message);
      if (!row.controls && one('.editor')) {
        try {inspect(row);} catch (inspection) {row.measureError=String(inspection.message);}
      }
    }
    rows.push(row);
    flushSync(()=>root.render(null));
  }
  return rows;
};
const inspectCase = new URLSearchParams(location.search).get('inspect');
if (cases.includes(inspectCase)) runCase({name:inspectCase},true).catch(error=>{
  const status=document.createElement('output');
  status.textContent=error.message;
  document.body.append(status);
});
