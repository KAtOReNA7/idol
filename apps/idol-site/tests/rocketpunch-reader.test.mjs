import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import {compileFunction} from 'node:vm';
import {buildSync} from 'esbuild';
import {parseHTML} from 'linkedom';
import React, {act} from 'react';

const require = createRequire(import.meta.url);
const source = [
  "export {default as Page} from './app/artists/rocketpunch/page';",
  "export {ArtistTimelineHostProvider as Host} from './components/artist-timeline-host';",
].join('\n');
const bundle = buildSync({
  stdin: {contents: source, resolveDir: process.cwd(), loader: 'tsx'},
  bundle: true, write: false, platform: 'node', format: 'cjs', jsx: 'automatic',
  external: ['react', 'react/*', 'react-dom', 'react-dom/*'], loader: {'.css': 'empty'},
});
const route = {exports: {}};
compileFunction(bundle.outputFiles[0].text, ['module', 'exports', 'require'])(route, route.exports, require);
const {Page, Host} = route.exports;
const work = {id:'recvxyH5pzkslJ', groupIds:['recvxyEBDZB3pz'], song:'JUICY', score:null, url:'https://www.youtube.com/watch?v=CEE7It_C85k'};
const catalog = {groups:[], members:[], ratings:[], works:[work]};

async function mount(t) {
  const {window} = parseHTML('<html><body><div id="root"></div></body></html>');
  const calls = [];
  const env = {
    window, document:window.document, Element:window.Element, IS_REACT_ACT_ENVIRONMENT:true,
    location:new URL('https://site.invalid/artists/rocketpunch?section=works&format=mv&q=JUICY'),
    history:{state:null}, addEventListener:window.addEventListener.bind(window),
    removeEventListener:window.removeEventListener.bind(window),
    fetch:(url,options)=>new Promise(resolve=>calls.push({url,options,resolve})),
  };
  const previous = Object.fromEntries(Object.keys(env).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  Object.assign(globalThis,env);
  const {createRoot} = await import('react-dom/client');
  const container = window.document.getElementById('root');
  const root = createRoot(container);
  t.after(async()=>{
    await act(async()=>root.unmount());
    for(const [key,descriptor] of Object.entries(previous)){
      if(descriptor)Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  });
  const page = await Page({searchParams:Promise.resolve(Object.fromEntries(env.location.searchParams))});
  const commits = [];
  const render = value=>act(async()=>root.render(React.createElement(Host,{value},
    React.createElement(React.Profiler,{id:'rocketpunch',onRender:(_,phase)=>commits.push(phase)},
      page))));
  const settle = (i,data)=>act(async()=>calls[i].resolve(Response.json(data)));
  const find = selector=>container.querySelector(selector);
  const retry = ()=>act(async()=>find('.rp-status button').click());
  return {calls,commits,render,settle,find,retry};
}

test('Rocket Punch reads once, replaces a partial response with retry and keeps the native index link',async t=>{
  const h=await mount(t);
  await h.render({});
  assert.equal(h.calls.length,1);
  assert.deepEqual(h.commits,['mount']);
  assert.equal(h.calls[0].url,'/api/catalog?artist=rocketpunch&shape=display-v1');
  assert.equal(h.calls[0].options.headers.Prefer,'omit-stage-candidates');
  assert.equal(h.calls[0].options.cache,'no-store');
  assert.match(h.find('.rp-status').textContent,/正在读取/);
  assert.equal(h.find('.rp-footer a:last-child').getAttribute('href'),'/?view=groups');
  await h.settle(0,{groups:[],members:[],works:[work]});
  assert.match(h.find('[role="alert"]').textContent,/资料暂时没有加载完整/);
  await h.retry();
  assert.equal(h.calls.length,2);
  assert.ok(h.find('[role="alert"]')===null,'the previous alert should clear on retry');
  assert.match(h.find('.rp-status').textContent,/正在读取/);
  await h.settle(1,catalog);
  assert.ok(h.find('.rp-status')===null,'the retry should load the catalog');
  const link = new URL(h.find('.rp-film a').getAttribute('href'),location);
  assert.equal(link.searchParams.get('work'),work.id);
  assert.equal(new URL(link.searchParams.get('returnTo'),location).searchParams.get('q'),'JUICY');
});

test('a Rocket Punch host owns retry, cancels pending reads and cannot be overwritten by late responses',async t=>{
  const h=await mount(t);
  await h.render({});
  let retries=0;
  await h.render({catalog:null,error:'宿主加载失败',onRetry:()=>{retries++;}});
  assert.equal(h.calls[0].options.signal.aborted,true);
  await h.settle(0,catalog);
  assert.match(h.find('[role="alert"]').textContent,/宿主加载失败/);
  await h.retry();
  assert.equal(retries,1);
  assert.equal(h.calls.length,1);
  await h.render({catalog});
  assert.ok(h.find('.rp-status')===null,'the host catalog should replace the previous error');
  await h.render({});
  assert.equal(h.calls.length,2);
  assert.match(h.find('.rp-status').textContent,/正在读取/);
  await h.settle(1,catalog);
  assert.ok(h.find('.rp-status')===null,'the new local read should finish');
});
