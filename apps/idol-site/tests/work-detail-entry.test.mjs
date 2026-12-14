import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import {compileFunction} from 'node:vm';
import {parseHTML} from 'linkedom';
import React, {act, Suspense, useState} from 'react';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const tick = () => new Promise(resolve => setImmediate(resolve));

function compile(file, dependencies = {}) {
  const source = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
  const code = ts.transpileModule(source, {
    fileName: file,
    compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX},
  }).outputText;
  const exports = {};
  compileFunction(code, ['exports', 'require'])(exports, id => dependencies[id]?.() ?? require(id));
  return exports;
}

async function mount(t, failures = 0) {
  const {window} = parseHTML('<html><body><main></main></body></html>');
  const original = {window: globalThis.window, document: globalThis.document, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT};
  Object.assign(globalThis, {window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true});
  const {createRoot} = await import('react-dom/client');
  const container = window.document.querySelector('main');
  const root = createRoot(container);
  t.after(async () => {
    await act(async () => root.unmount());
    Object.assign(globalThis, original);
  });
  let requests = 0;
  function Detail({work}) {
    const [draft, setDraft] = useState('');
    return React.createElement('button', {onClick: () => setDraft('未保存')}, work.id + draft);
  }
  const entry = compile('components/catalog/work-detail-entry.tsx', {
    '@/lib/idol/deferred-module': () => compile('lib/idol/deferred-module.ts'),
    './work-detail': () => {
      requests++;
      if (requests <= failures) throw Error('first import unavailable');
      return {WorkDetail: Detail};
    },
  });
  const render = (id, actions = {}) => root.render(React.createElement(Suspense, {fallback: 'suspended'},
    React.createElement(entry.WorkDetail, {key: id, work: {id}, ...actions})));
  return {entry, container, render, requests: () => requests};
}

test('resolved detail mounts immediately, keeps the current edit on data refresh and resets it only for a new work', async t => {
  const {entry, container, render, requests} = await mount(t);
  assert.equal(requests(), 0);
  entry.loadWorkDetailModule();
  entry.loadWorkDetailModule();
  await tick();
  assert.equal(requests(), 1);
  act(() => render('A'));
  assert.equal(container.textContent, 'A');
  const button = container.querySelector('button');
  act(() => button.click());
  act(() => render('A'));
  assert.equal(container.querySelector('button'), button);
  assert.equal(container.textContent, 'A未保存');
  act(() => render('B'));
  assert.equal(container.textContent, 'B');
  assert.equal(requests(), 1);
});

test('when data arrives first, show the existing status until the module is ready and render the latest work', async t => {
  const {container, render, requests} = await mount(t);
  act(() => render('A'));
  assert.equal(container.textContent, '正在打开页面…');
  await act(async () => {render('B'); await tick();});
  assert.equal(container.textContent, 'B');
  assert.equal(requests(), 1);
});

test('a failed early import retries on opening the detail and retains the recovered editor', async t => {
  const {entry, container, render, requests} = await mount(t, 1);
  entry.loadWorkDetailModule();
  await tick();
  assert.equal(requests(), 1);
  await act(async () => {render('C'); await tick();});
  assert.equal(container.textContent, 'C');
  act(() => container.querySelector('button').click());
  act(() => render('C'));
  assert.equal(container.textContent, 'C未保存');
  assert.equal(requests(), 2);
});

test('two rejected imports stop and preserve the page reload guard and original back action', async t => {
  const {entry, container, render, requests} = await mount(t, 2);
  const actions = [];
  entry.loadWorkDetailModule();
  await tick();
  await act(async () => {
    render('D', {onReload: () => actions.push('guarded reload'), onBack: () => actions.push('back'), backLabel: '返回团页'});
    await tick();
  });
  assert.equal(requests(), 2);
  const [reload, back] = container.querySelectorAll('button');
  // The generic .button style inherits dark/light artist colors incompatible
  // with the recovery surface. Keep it out of both actions.
  assert.equal(container.querySelector('.work-load-error .button'), null);
  assert.equal(container.querySelector('.work-load-retry'), reload);
  assert.equal(container.querySelector('.work-load-back'), back);
  assert.equal(container.querySelector('[aria-labelledby="work-load-title"] h2').id, 'work-load-title');
  assert.equal(reload.textContent, '重新加载页面');
  assert.equal(back.textContent, '返回团页');
  act(() => reload.click());
  act(() => back.click());
  assert.deepEqual(actions, ['guarded reload', 'back']);
  assert.equal(requests(), 2);
});
