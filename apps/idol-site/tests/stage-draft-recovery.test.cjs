'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {harness, Runner, find, text, tick} = require('./helpers/read-recovery-harness.cjs');

const original = {stageVideoId:'AAAAAAAAAAA', sourceKey:'AAAAAAAAAAA@8-96'};
const other = {stageVideoId:'BBBBBBBBBBB', sourceKey:'BBBBBBBBBBB'};
const unbound = {stageVideoId:null, sourceKey:null};
const revision = 'a'.repeat(64);
const defaults = {score:7, stageScore:6, note:'原点评', watched:'未观看'};
const stage = '作品整体舞台分';

async function open(t, values = defaults, overrides = {}) {
  const h = harness(), r = new Runner(h.exports.Editor);
  const saved = [], available = [];
  t.after(() => r.unmount());
  const render = changes => r.render({...r.props, ...changes});
  render({table:'works', id:'recSynthetic', mode:'live', workView:'stage', initiallyOpen:true, ...original,
    onSaved:() => saved.push(true), onSaveAvailabilityChange:(enabled, retry) => available.push({enabled, retry}),
    ...overrides});
  await tick();
  h.requests[0].resolve(Response.json({table:r.props.table, recordId:r.props.id, values, revision, watchedOptions:['未观看','已观看']}));
  await tick();
  render();
  const field = label => find(r.tree, n => n.props['aria-label'] === label);
  const button = pattern => find(r.tree, n => n.type === 'button' && pattern.test(text(n)));
  const submit = () => button(/保存作品修改|保存此条记录|核对上次保存/);
  const change = (label, value) => {
    assert.equal(field(label).props.disabled, false, label);
    field(label).props.onChange({target:{value}});
    render();
  };
  function confirm(index, changes = {}) {
    const req = h.requests[index], body = JSON.parse(req.options.body);
    req.resolve(Response.json({...body, saved:true, verified:true, revision:'b'.repeat(64),
      values:{...values, ...body.values}, ...(body.stageVideoId ? {stageSource:{videoId:body.stageVideoId, sourceKey:body.stageSourceKey}} : {}), ...changes}));
  }
  function restore(label) {
    const control = button(new RegExp('^' + label + '$'));
    assert.ok(control, label);
    assert.equal(control.props.type, 'button');
    assert.equal(control.props.className, 'text-button');
    assert.ok(!control.props.disabled);
    const count = h.requests.length;
    let focused = false;
    const target = {focus() { focused = true; }};
    control.props.onClick({currentTarget:{closest:() => ({querySelector:() => target})}});
    render();
    assert.equal(focused, true, 'keyboard focus remains inside the editor');
    assert.equal(h.requests.length, count, 'restoring a score does not submit or reload');
  }
  return {h, r, saved, available, render, field, button, submit, change, confirm, restore};
}

for (const [name, changes] of [
  ['explicit save failure', {saved:false}], ['missing saved flag', {saved:undefined}],
  ['empty revision', {revision:''}], ['short revision', {revision:'b'.repeat(63)}],
  ['non-hex revision', {revision:'g'.repeat(64)}], ['stale revision', {revision}],
  ['missing stage', {stageSource:undefined}], ['empty stage', {stageSource:null}],
  ['different video', {stageSource:{videoId:other.stageVideoId, sourceKey:original.sourceKey}}],
  ['different clip', {stageSource:{videoId:original.stageVideoId, sourceKey:'AAAAAAAAAAA@8-95'}}],
]) {
  test('refuse ' + name + ' and reconcile the original zero-score save exactly once', async t => {
    const {h, r, saved, render, field, submit, change, confirm} = await open(t);
    change(stage, '0');
    change('我的点评', '待核对');
    const attempt = submit().props.onClick();
    confirm(1, changes);
    await attempt;
    render(other);
    assert.equal(saved.length, 0);
    assert.equal(text(submit()), '核对上次保存');
    assert.equal(r.tree.props['data-dirty'], 'true');
    assert.equal(r.tree.props['data-navigation-blocked'], 'true');
    assert.equal(field(stage).props.value, 0);
    assert.equal(field('我的点评').props.value, '待核对');
    assert.equal(field('我的点评').props.disabled, true);
    const check = submit().props.onClick();
    assert.equal(h.requests[2].options.body, h.requests[1].options.body);
    confirm(2);
    await check;
    render();
    assert.equal(saved.length, 1);
    assert.equal(r.tree.props['data-dirty'], undefined);
    assert.equal(r.tree.props['data-navigation-blocked'], undefined);
  });
}

for (const [table, label] of [['works','MV 分数'], ['ratings','表现分'], ['ratings','造型喜欢']]) {
  const values = table === 'works' ? defaults : {score:2, stylingScore:7, memory:'', note:''};
  const first = 'DDDDDDDDDDD', second = 'EEEEEEEEEEE';
  test(label + ' belongs to the MV selected on the first score edit, even across a retry', async t => {
    const {h, r, saved, render, field, submit, change, confirm, restore} =
      await open(t, values, {table, workView:'mv', mvVideoId:null});
    change(table === 'works' ? '我的点评' : '我的备注', '文字不绑定视频');
    render({mvVideoId:first});
    change(label, '0');
    if (table === 'ratings') change(label === '表现分' ? '造型喜欢' : '表现分', '8.5');
    for (const mvVideoId of [second, null]) {
      render({mvVideoId});
      assert.equal(field(label).props.value, 0);
      assert.equal(submit().props.disabled, true);
      await submit().props.onClick();
      assert.equal(h.requests.length, 1);
    }
    render({mvVideoId:first});
    assert.equal(submit().props.disabled, false);
    render({mvVideoId:second});
    restore(table === 'works' ? '还原 MV 分数' : '还原成员评分');
    change(label, '0');
    const attempt = submit().props.onClick();
    const body = JSON.parse(h.requests[1].options.body);
    assert.equal(body.mvVideoId, second);
    assert.equal(body.values.note, '文字不绑定视频');
    assert.equal(body.values[label === '造型喜欢' ? 'stylingScore' : 'score'], 0);
    h.requests[1].reject(Error('synthetic disconnect'));
    await attempt;
    render({mvVideoId:first});
    assert.equal(text(submit()), '核对上次保存');
    const check = submit().props.onClick();
    assert.equal(h.requests[2].options.body, h.requests[1].options.body);
    confirm(2);
    await check;
    render();
    assert.equal(saved.length, 1);
    assert.equal(r.tree.props['data-dirty'], undefined);
  });
}

for (const [table, values] of [
  ['works', defaults], ['ratings', {score:0, stylingScore:null, note:'', memory:''}],
  ['members', {favorite:0, note:''}], ['groups', {note:''}],
]) {
  test(table + ' notes require a confirmation and a fresh revision without requiring stage metadata', async t => {
    const {h, r, saved, submit, change, confirm, render} =
      await open(t, values, {table, workView:undefined, mvVideoId:'DDDDDDDDDDD'});
    change(table==='works'?'我的点评':'我的备注', '核对点评');
    for (const [i, overrides] of [{saved:false},{revision},{verified:false},{}].entries()) {
      const checking=submit().props.onClick();
      const {body}=h.requests[i+1].options;
      assert.equal(body,h.requests[1].options.body);
      const request=JSON.parse(body);
      assert.deepEqual(request.values,{note:'核对点评'});
      assert.ok(!('stageVideoId' in request) && !('stageSourceKey' in request) && !('mvVideoId' in request));
      confirm(i+1,overrides);
      await checking;
      render();
      if(i<3){
        assert.equal(saved.length,0);
        assert.equal(text(submit()),'核对上次保存');
        assert.equal(r.tree.props['data-dirty'],'true');
      }
    }
    assert.equal(saved.length,1);
    assert.equal(r.tree.props['data-dirty'],undefined);
  });
}

test('a missing source is distinct from an older editor that supplied no MV binding', async t => {
  for (const mvVideoId of [null, undefined]) {
    const {h, submit, change, confirm} = await open(t, defaults, {workView:'mv', mvVideoId});
    change('MV 分数', '');
    const attempt = submit().props.onClick();
    const body = JSON.parse(h.requests[1].options.body);
    assert.equal(body.values.score, null);
    assert.equal(body.mvVideoId, mvVideoId);
    assert.equal(Object.hasOwn(body,'mvVideoId'), mvVideoId !== undefined);
    confirm(1);
    await attempt;
  }
});

test('notes and stage-only changes never send the MV binding', async t => {
  const {h, saved, submit, change, confirm, render} = await open(t, defaults, {mvVideoId:'DDDDDDDDDDD'});
  change(stage, '0');
  change('我的点评', '仅舞台');
  render({mvVideoId:'EEEEEEEEEEE'});
  const attempt = submit().props.onClick();
  assert.equal(Object.hasOwn(JSON.parse(h.requests[1].options.body),'mvVideoId'), false);
  confirm(1);
  await attempt;
  assert.equal(saved.length, 1);
});

for (const [name, next] of [
  ['another video', other], ['different clip bounds', {...original, sourceKey:'AAAAAAAAAAA@8-95'}],
  ['no bound stage', unbound], ['the original clip', original],
]) {
  test('a lost receipt still checks only the original operation after refresh to ' + name, async t => {
    const {h, r, saved, available, render, field, submit, change, confirm} = await open(t);
    change(stage, '0');
    change('我的点评', '保留点评');
    const first = submit().props.onClick();
    await h.advance(30000);
    await first;
    render(next);
    assert.equal(text(submit()), '核对上次保存');
    assert.equal(submit().props.disabled, false);
    assert.deepEqual(available.at(-1), {enabled:true, retry:true});
    assert.equal(field(stage).props.disabled, true);
    assert.equal(field('我的点评').props.disabled, true);
    assert.equal(r.tree.props['data-navigation-blocked'], 'true');
    assert.doesNotMatch(text(r.tree), /恢复为原值|还原舞台分/);
    const retry = submit().props.onClick;
    const checking = retry();
    await retry();
    assert.equal(h.requests.length, 3, 'one read plus two identical posts');
    assert.equal(h.requests[2].options.body, h.requests[1].options.body);
    const body = JSON.parse(h.requests[2].options.body);
    assert.deepEqual(body.values, {stageScore:0, note:'保留点评'});
    assert.equal(body.revision, revision);
    assert.equal(body.stageVideoId, original.stageVideoId);
    assert.equal(body.stageSourceKey, original.sourceKey);
    confirm(2);
    await checking;
    const stale = retry();
    assert.equal(h.requests.length, 3, 'a stale retry click cannot start a new operation');
    await stale;
    render();
    assert.equal(saved.length, 1);
    assert.equal(submit().props.disabled, true);
    assert.equal(r.tree.props['data-navigation-blocked'], undefined);
    assert.equal(r.tree.props['data-dirty'], undefined);
  });
}

test('a confirmed oversized request keeps the zero and lets a shorter note start a new save', async t => {
  const {h, r, saved, render, field, submit, change, confirm} = await open(t);
  change(stage,'0');
  const longNote = '字'.repeat(90000);
  change('我的点评',longNote);
  const first = submit().props.onClick();
  const body = h.requests[1].options.body;
  assert.ok(body.length>90000);
  h.requests[1].resolve(Response.json({error:'REQUEST_TOO_LARGE'}, {status:413}));
  await first;
  render();
  assert.equal(field('我的点评').props.disabled,false);
  assert.equal(field('我的点评').props.value,longNote);
  assert.equal(field(stage).props.value,0);
  assert.equal(r.tree.props['data-dirty'],'true');
  assert.equal(r.tree.props['data-navigation-blocked'],undefined);
  assert.match(text(r.tree),/INVALID_TEXT/); // The harness exposes the selected message key.
  assert.equal(saved.length,0);
  change('我的点评','缩短后的点评');
  assert.equal(h.requests.length,2);
  const second = submit().props.onClick();
  const revised = JSON.parse(h.requests[2].options.body);
  assert.notEqual(revised.operationId,JSON.parse(body).operationId);
  assert.equal(revised.revision,revision);
  assert.equal(revised.stageSourceKey,original.sourceKey);
  assert.deepEqual(revised.values,{stageScore:0,note:'缩短后的点评'});
  confirm(2);
  await second;
  render();
  assert.equal(saved.length,1);
  assert.equal(r.tree.props['data-dirty'],undefined);
});

test('a bare 413, wrong code or unexpected status cannot release an unconfirmed save', async t => {
  const {h, r, saved, render, field, submit, change} = await open(t);
  change(stage,'0');
  change('我的点评','字'.repeat(90000));
  for (const response of [
    new Response('Request Entity Too Large',{status:413}),
    Response.json({error:'UNKNOWN'},{status:413}),
    Response.json({error:'INVALID_TEXT'},{status:413}),
    Response.json({error:'REQUEST_TOO_LARGE'},{status:503}),
  ]) {
    const attempt = submit().props.onClick();
    const current = h.requests.at(-1);
    assert.equal(current.options.body,h.requests[1].options.body);
    current.resolve(response);
    await attempt;
    render();
    assert.equal(text(submit()),'核对上次保存');
    assert.equal(field('我的点评').props.disabled,true);
    assert.equal(field(stage).props.value,0);
    assert.equal(r.tree.props['data-navigation-blocked'],'true');
  }
  const retry = submit().props.onClick();
  assert.equal(h.requests.at(-1).options.body,h.requests[1].options.body);
  h.requests.at(-1).resolve(Response.json({error:'REQUEST_TOO_LARGE'},{status:413}));
  await retry;
  render();
  assert.equal(saved.length,0);
  assert.equal(field('我的点评').props.disabled,false);
  assert.equal(field(stage).props.value,0);
  assert.equal(r.tree.props['data-navigation-blocked'],undefined);
});

test('a definite source change releases the retry lock without rebinding the stage draft', async t => {
  const {h, r, saved, render, field, submit, change} = await open(t);
  change(stage, '0');
  change('我的点评', '保留点评');
  const save = submit().props.onClick();
  h.requests[1].reject(Error('synthetic disconnect'));
  await save;
  render(other);
  assert.equal(submit().props.disabled, false);
  const retry = submit().props.onClick();
  h.requests[2].resolve(Response.json({error:'STAGE_SOURCE_CHANGED'}, {status:409}));
  await retry;
  render();
  assert.equal(field(stage).props.value, 0);
  assert.equal(field('我的点评').props.value, '保留点评');
  assert.equal(r.tree.props['data-navigation-blocked'], undefined);
  assert.equal(submit().props.disabled, true);
  assert.equal(saved.length, 0);
  await submit().props.onClick();
  assert.equal(h.requests.length, 3);
  render(original);
  assert.equal(submit().props.disabled, false);
  assert.equal(h.requests.length, 3, 'restoring the original stage never posts automatically');
});

for (const [prior, input] of [[null, '0'], [0, ''], [8.3, '0']]) {
  test('losing a stage restores ' + prior + ' only on request and preserves other fields', async t => {
    const {h, r, render, field, submit, change, confirm, restore} = await open(t, {...defaults, stageScore:prior});
    change(stage, input);
    change('我的点评', '单独保存点评');
    find(r.tree, n => n.type === 'select').props.onChange({target:{value:'已观看'}});
    render(unbound);
    assert.equal(field(stage).props.value, input === '' ? '' : Number(input));
    assert.equal(submit().props.disabled, true);
    assert.match(text(r.tree), /舞台来源已变化/);
    await submit().props.onClick();
    assert.equal(h.requests.length, 1);
    restore('还原舞台分');
    assert.equal(field(stage).props.value, prior ?? '');
    assert.equal(field(stage).props.disabled, true, 'unbound stage never accepts a new score');
    assert.equal(field('我的点评').props.value, '单独保存点评');
    assert.doesNotMatch(text(r.tree), /还原舞台分/);
    assert.equal(submit().props.disabled, false);
    const save = submit().props.onClick();
    const body = JSON.parse(h.requests[1].options.body);
    assert.deepEqual(body.values, {note:'单独保存点评', watched:'已观看'});
    assert.ok(!('stageVideoId' in body) && !('stageSourceKey' in body));
    confirm(1);
    await save;
  });
}

test('a restored score binds to the new clip only after an explicit new edit', async t => {
  const {h, r, render, field, submit, change, confirm, restore} = await open(t);
  change(stage, '0');
  render(other);
  assert.equal(submit().props.disabled, true);
  render(original);
  assert.equal(field(stage).props.value, 0);
  assert.equal(submit().props.disabled, false);
  assert.doesNotMatch(text(r.tree), /还原舞台分/);
  render(other);
  restore('还原舞台分');
  assert.equal(r.tree.props['data-dirty'], undefined);
  assert.equal(submit().props.disabled, true);
  change(stage, '8.5');
  const save = submit().props.onClick();
  const body = JSON.parse(h.requests[1].options.body);
  assert.equal(body.stageVideoId, other.stageVideoId);
  assert.equal(body.stageSourceKey, other.sourceKey);
  assert.deepEqual(body.values, {stageScore:8.5});
  confirm(1);
  await save;
});

for (const stageFirst of [true, false]) {
  test('overlapping MV and stage changes remain independent, ' + (stageFirst ? 'stage' : 'MV') + ' first', async t => {
    const {h, r, render, field, submit, change, restore, confirm} = await open(t);
    change(stage, '0');
    render({workView:'mv'});
    change('MV 分数', '9');
    change('我的点评', '两处冲突都保留的文字');
    render({...other, mvConflict:true});
    assert.equal(submit().props.disabled, true);
    assert.doesNotMatch(text(r.tree), /将随本次作品修改一并保存/);
    restore(stageFirst ? '还原舞台分' : '还原 MV 分数');
    assert.equal(submit().props.disabled, true);
    assert.equal(field('MV 分数').props.value, stageFirst ? 9 : 7);
    render({workView:'stage'});
    assert.equal(field(stage).props.value, stageFirst ? 6 : 0);
    restore(stageFirst ? '还原 MV 分数' : '还原舞台分');
    assert.equal(submit().props.disabled, false);
    const save = submit().props.onClick();
    assert.deepEqual(JSON.parse(h.requests[1].options.body).values, {note:'两处冲突都保留的文字'});
    confirm(1);
    await save;
  });
}

for (const changes of [['表现分'], ['造型喜欢'], ['表现分','造型喜欢']]) {
  test('restore only the affected member scores and preserve both notes for ' + changes.join(' + '), async t => {
    const {h, r, render, field, submit, change, restore, confirm} =
      await open(t, {score:0, stylingScore:null, note:'', memory:''}, {table:'ratings', workView:undefined});
    for (const label of changes) change(label, '9.5');
    change('我的备注', '成员备注');
    change('记忆点', '成员记忆点');
    render({mvConflict:true});
    assert.equal(submit().props.disabled, true);
    assert.match(text(r.tree), /这支 MV 的版本尚未确认/);
    restore('还原成员评分');
    assert.equal(field('表现分').props.value, 0);
    assert.equal(field('造型喜欢').props.value, '');
    assert.ok(field('表现分').props.disabled && field('造型喜欢').props.disabled);
    const save = submit().props.onClick();
    assert.deepEqual(JSON.parse(h.requests[1].options.body).values, {note:'成员备注', memory:'成员记忆点'});
    confirm(1);
    await save;
  });
}

test('an in-flight or uncertain save cannot expose restore or a second submission', async t => {
  const {h, r, render, field, submit, change, button} = await open(t);
  change(stage, '0');
  render({workView:'mv'});
  change('MV 分数', '9');
  const save = submit().props.onClick();
  render({...other, mvConflict:true});
  assert.equal(submit().props.disabled, true);
  assert.equal(button(/还原/), undefined);
  assert.equal(field('MV 分数').props.disabled, true);
  h.requests[1].reject(Error('synthetic disconnect'));
  await save;
  render();
  assert.equal(button(/还原/), undefined);
  assert.equal(text(submit()), '核对上次保存');
  render({mode:'snapshot'});
  assert.equal(button(/还原|保存|核对/), undefined);
  assert.equal(h.requests.length, 2);
  assert.match(text(r.tree), /只能浏览/);
});
