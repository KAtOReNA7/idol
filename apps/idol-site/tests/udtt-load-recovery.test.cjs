const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {transformSync} = require('esbuild');
const {Runner, React, jsxRuntime, find, all, text, tick} = require('./helpers/read-recovery-harness.cjs');
const load = require('./helpers/public-artist-loader.cjs');
const source = fs.readFileSync(path.join(__dirname, '../components/candidate/udtt-native-design.tsx'), 'utf8');
const compiled = transformSync(source, {loader:'tsx', format:'cjs', jsx:'automatic', target:'es2022'}).code;

test('UDTT reports a visible image failure once and exposes the page reload button', async () => {
  const {documentFor, rootFor} = await import('./media-viewer-upstream/runtime-dom-harness.mjs');
  const {createImageRecovery} = await import('../lib/idol/udtt-native/image-recovery.mjs');
  const document = documentFor(), root = rootFor(document), picture = document.createElement('img');
  picture.setAttribute('data-private-asset-id','udtt-hero');
  root.append(picture);
  let reloaded = 0;
  const recovery = createImageRecovery({document,root,onReload:()=>{reloaded++;}});
  const status = recovery.element.querySelector('[role="status"]'), button = recovery.element.querySelector('button');
  recovery.update({entries:[{assetId:'udtt-hero',status:'failed'}]});
  assert.equal(recovery.element.hidden,false);
  assert.equal(status.textContent,'部分图片加载失败。');
  assert.equal(button.textContent,'重新载入本页');
  button.dispatchEvent(new Event('click'));
  assert.equal(reloaded,1);
  recovery.update({entries:[{assetId:'udtt-hero',status:'loaded'}]});
  assert.equal(recovery.element.hidden,true);
  assert.equal(button.disabled,true);
  recovery.destroy();
});
const fixture = require('./fixtures/udtt-review-catalog.json');
const catalog = {...fixture, works:[
  {...fixture.works[0], song:'未公开作品', placeholder:true},
  {...fixture.works[1], song:'REALLY REALLY'},
  {...fixture.works[1], id:'recForeign', song:'其他团作品', groupIds:['recForeignGroup']},
]};

function mount(initialFailure, {owner=false, catalogGate, access}={}) {
  let failure = initialFailure;
  const requests = [], decoded = [];
  const window = {location:new URL('https://site.invalid/artists/udtt?section=works')};
  const unexpected = () => { throw Error('failed internal transport'); };
  const ports = {
    react:React,
    'react/jsx-runtime':jsxRuntime,
    '@/components/public-access':{useCanEdit:() => owner},
    '@/data/artist-home-introductions.json':require('../data/artist-home-introductions.json'),
    '@/lib/idol/journey':load('lib/idol/journey.ts'),
    '@/lib/idol/artist-navigation':load('lib/idol/artist-navigation.ts'),
    '@/lib/idol/stage-source':load('lib/idol/stage-source.ts'),
    '@/lib/idol/catalog-read-deadline':load('lib/idol/catalog-read-deadline.ts'),
    '@/lib/idol/udtt-native/host.mjs':{
      catalogBelongs:load('lib/idol/udtt-native/model.mjs').catalogBelongs,
      async prepareUdttNativePortrait() {
        if (failure === 'portrait') unexpected();
        return {destroy() {}};
      },
      createUdttNative({onStatus}) {
        if (failure === 'page') unexpected();
        onStatus('UDTT · 资料已载入');
        return {ready:Promise.resolve(), destroy() {}};
      },
    },
  };
  async function fetch(url) {
    requests.push(url);
    if (url.startsWith('/api/catalog?')) {
      const role=access;
      await catalogGate;
      if (failure === 'catalog') unexpected();
      const response = Response.json(failure === 'identity' ? {...catalog, groups:[]} : catalog,
        {headers:role ? {'X-Catalog-Access':role} : {}});
      const read=response.json.bind(response);
      response.json=()=>{decoded.push(role);return read();};
      return response;
    }
    assert.equal(url, owner?'/api/manage/editorial-assets/viewer':'/api/editorial-assets/viewer');
    if (failure === 'viewer') unexpected();
    return Response.json({entries:Array(owner?11:10).fill(null)});
  }
  const modulePort = {exports:{}};
  vm.runInNewContext('(function(require,module,exports){' + compiled + '})', {window, fetch, AbortController})(
    name => {assert.ok(Object.hasOwn(ports, name), name); return ports[name];}, modulePort, modulePort.exports);
  const runner = new Runner(modulePort.exports.default);
  function render() {
    const tree = runner.render();
    find(tree, node => node.type === 'div' && node.props.ref).props.ref.current = {};
    return tree;
  }
  render();
  return {render,requests,decoded,
    changeRole(next,nextAccess,gate){owner=next;access=nextAccess;catalogGate=gate;return render();},
    recover(){failure=null;},unmount(){runner.unmount();}};
}

for(const owner of [false,true]){
  test('UDTT rejects mismatched '+(owner?'public':'owner')+' data before parsing or creating work links',async()=>{
    const page=mount(null,{owner,access:owner?'public':'owner'});
    try{
      await tick();
      const tree=page.render();
      assert.deepEqual(page.decoded,[]);
      assert.match(text(find(tree,n=>n.props.role==='status')),/登录状态已变化/);
      assert.deepEqual(all(tree,n=>n.type==='a').map(text),['浏览作品库']);
    }finally{page.unmount();}
  });
}

test('UDTT drops the image failure list and native host on role change, ignoring a superseded load',async()=>{
  const page=mount('viewer',{owner:true,access:'owner'});
  const pending=Promise.withResolvers();
  try{
    await tick();
    const before=page.render();
    const hostKey=tree=>find(tree,n=>n.type==='div'&&n.props.ref).key;
    assert.deepEqual(all(before,n=>n.type==='a').map(text),['REALLY REALLY','浏览作品库']);
    page.recover();
    const during=page.changeRole(false,'public',pending.promise);
    assert.notEqual(hostKey(before),hostKey(during));
    assert.equal(text(find(during,n=>n.props.role==='status')),'正在读取 UDTT 资料…');
    assert.equal(all(during,n=>n.type==='a').length,0);
    await tick();
    const again=page.changeRole(true,'owner');
    assert.equal(all(again,n=>n.type==='a').length,0);
    await tick();
    pending.resolve();
    await tick();
    const result=page.render();
    assert.equal(text(find(result,n=>n.props.role==='status')),'UDTT · 资料已载入');
    assert.equal(all(result,n=>n.type==='a').length,0);
  }finally{pending.resolve();page.unmount();}
});

for(const owner of [false,true]){
  test('UDTT starts the '+(owner?'owner':'public')+' photo index while the catalog is pending',async()=>{
    let release;
    const catalogGate=new Promise(resolve=>{release=resolve;});
    const page=mount(null,{owner,catalogGate});
    try{
      await tick();
      assert.deepEqual(page.requests,[
        '/api/catalog?artist=udtt&shape=display-v1',
        owner?'/api/manage/editorial-assets/viewer':'/api/editorial-assets/viewer',
      ]);
      assert.equal(text(find(page.render(),node=>node.props.role==='status')),'正在读取 UDTT 资料…');
      release();
      await tick();
      assert.equal(text(find(page.render(),node=>node.props.role==='status')),'UDTT · 资料已载入');
    }finally{
      release();
      page.unmount();
    }
  });
}

for (const [stage, message, hasWork] of [
  ['catalog', '暂时无法读取 UDTT 资料。', false],
  ['identity', '暂时无法读取 UDTT 资料。', false],
  ['viewer', 'UDTT 图片暂时无法加载。', true],
  ['portrait', 'UDTT 图片暂时无法加载。', true],
  ['page', 'UDTT 页面暂时无法加载。', true],
]) {
  test('UDTT explains a ' + stage + ' failure and reloads from the current group', async () => {
    const page = mount(stage);
    try {
      await tick();
      const tree = page.render();
      const status = find(tree, node => node.props.role === 'status');
      assert.equal(text(status), message + ' 重新读取');
      const introduction = find(tree, node => node.props['data-home-introduction'] === 'udtt');
      assert.equal(text(introduction), '团体介绍' + require('../data/artist-home-introductions.json').udtt.text);
      const links = all(tree, node => node.type === 'a');
      assert.deepEqual(links.map(link => text(link)), hasWork ? ['REALLY REALLY', '浏览作品库'] : ['浏览作品库']);
      assert.equal(links.at(-1).props.href,'/?view=works');
      if (hasWork) {
        const url = new URL(links[0].props.href, 'https://site.invalid');
        assert.equal(url.searchParams.get('work'), fixture.works[1].id);
        assert.equal(url.searchParams.get('returnTo'), '/artists/udtt?section=works');
      }
      page.recover();
      find(status, node => node.type === 'button').props.onClick();
      page.render();
      await tick();
      const recovered = page.render();
      assert.equal(text(find(recovered, node => node.props.role === 'status')), 'UDTT · 资料已载入');
      assert.equal(all(recovered, node => node.type === 'button' || node.type === 'a').length, 0);
      assert.equal(all(recovered, node => node.props['data-home-introduction'] === 'udtt').length, 0);
      assert.equal(page.requests.filter(url => url.startsWith('/api/catalog?')).length, 2);
    } finally {
      page.unmount();
    }
  });
}
