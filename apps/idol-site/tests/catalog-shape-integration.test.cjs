const test = require('node:test');
const assert = require('node:assert/strict');
const {compileFunction} = require('node:vm');
const {buildSync} = require('esbuild');
const {parseHTML} = require('linkedom');
const {createElement, act} = require('react');
const registry = require('../data/artist-timeline-registry.json');
const periods = Object.values(require('../data/runtime/member-careers/periods.json').periods);

// The shape and recovery scenarios below have page-specific UI expectations.
// The access tests use the full registry, including the other 14 archive pages.
const shared = ['babymonster','xg','aespa','kissoflife','stayc','nmixx','hearts2hearts','kiiikiii','itzy','lesserafim','saymyname','katseye'];
const reload = ['meovv','loona','kep1er','newjeans'];
const recordPages = [...reload,'billlie'];
const editorial = ['youngposse','bewave','candyshop','oddyouth','adya','geenius','tracer','witchx','spia'];
const dedicated = ['izna','ifeye','genblue','wooah','udtt'];
const slugs = [...shared,...recordPages,...editorial,...dedicated,'unis','vvup','badvillain','atheart','vcha','hitgs'];
const artists = new Map(slugs.map(slug => [slug, registry.find(row => row.slug === slug)]));
assert.equal(artists.size, 37);
assert.equal(registry.length, 51);
assert.equal(new Set(registry.map(row => row.slug)).size, 51);

// Compile real page entry points once. No HTTP server, client script execution,
// private snapshot, CSS download, saved record or media is needed for this test.
function bundlePages() {
  const imports = registry.map(artist => {
    assert.ok(artist.path, artist.slug);
    return 'export {default as ' + artist.slug + '} from "./app' + artist.path + '/page";';
  });
  const result = buildSync({
    stdin: {contents: [...imports,
      'export {default as App} from "./app/page";',
      'export {PublicAccessProvider as Access} from "./components/public-access";',
    ].join('\n'), resolveDir: process.cwd(), loader: 'tsx'},
    bundle: true, write: false, platform: 'node', format: 'cjs', jsx: 'automatic', metafile: true,
    external: ['react','react/*','react-dom','react-dom/*','cloudflare:workers','server-only'],
    loader: {'.css':'empty'}, logLevel: 'silent',
  });
  assert.ok(!Object.keys(result.metafile.inputs).some(file => file.endsWith('snapshot.json')));
  const mod = {exports:{}};
  compileFunction(result.outputFiles[0].text, ['module','exports','require'])(mod, mod.exports, name => {
    if (name === 'cloudflare:workers') return {env:{}};
    if (name === 'server-only') return {};
    return require(name);
  });
  return mod.exports;
}

const {window: dom} = parseHTML('<html><head></head><body><div id="root"></div></body></html>');
const container = dom.document.getElementById('root');
const location = new URL('https://site.invalid/');
const history = {state:null, replaceState(state, _, next) {
  this.state = state;
  if (next) location.href = new URL(next, location).href;
}};
history.pushState = history.replaceState;
const pending = [], unexpected = [], reloads = [];
location.reload = () => reloads.push(location.href);
const noop = () => {};
class Observer {observe() {} unobserve() {} disconnect() {}}
const storage = {getItem:() => null, setItem:noop, removeItem:noop};
const environment = {
  window:dom, document:dom.document, Element:dom.Element, HTMLElement:dom.HTMLElement,
  HTMLInputElement:dom.HTMLInputElement, HTMLAnchorElement:dom.HTMLAnchorElement, Event:dom.Event, CustomEvent:dom.CustomEvent,
  IS_REACT_ACT_ENVIRONMENT:true, location, history,
  addEventListener:dom.addEventListener.bind(dom), removeEventListener:dom.removeEventListener.bind(dom),
  scrollTo:noop, scrollBy:noop, scrollY:0, scrollX:0, innerWidth:1100, innerHeight:800,
  matchMedia:() => ({matches:false, addEventListener:noop, removeEventListener:noop, addListener:noop, removeListener:noop}),
  requestAnimationFrame:fn => setImmediate(() => fn(performance.now())), cancelAnimationFrame:clearImmediate,
  sessionStorage:storage, localStorage:storage, ResizeObserver:Observer, IntersectionObserver:Observer,
  getComputedStyle:() => ({display:'block', getPropertyValue:() => ''}),
  fetch(url, options = {}) {
    if ((options.method ?? 'GET') === 'GET') {
      if (url.startsWith('/api/catalog?')) return new Promise(resolve => pending.push({url, options, resolve}));
      if (url === '/api/status') return Promise.resolve(Response.json({source:'feishu'}));
      if (url === '/api/editorial-assets/viewer' || url === '/api/manage/editorial-assets/viewer') {
        return Promise.resolve(Response.json({}, {status:404}));
      }
    }
    unexpected.push([options.method, url]);
    return Promise.reject(new Error('unexpected request'));
  },
};
const previous = new Map();
const report = console.error;
let pages, createRoot;
test.before(() => {
  // Client-only mounts cannot run the pages' server-rendered inline scripts.
  // Forward every other React diagnostic, including warnings from effects.
  console.error = (...args) => {
    if (String(args[0]).startsWith('Encountered a script tag while rendering React component.')) return;
    report(...args);
  };
  for (const [key, value] of Object.entries(environment)) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis,key));
    Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
  }
  dom.HTMLElement.prototype.scrollIntoView = noop;
  dom.HTMLElement.prototype.getClientRects = () => [];
  dom.HTMLElement.prototype.getBoundingClientRect = () => ({top:0,bottom:0,x:0,y:0,width:100,height:100});
  createRoot = require('react-dom/client').createRoot;
  pages = bundlePages();
});
test.after(() => {
  console.error = report;
  for (const [key, descriptor] of previous) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
});

const memberKey = 'recSyntheticMember', workKey = 'recSyntheticWork', song = 'SYNTHETIC TEST SONG';
function catalog(artist, memberId = memberKey) {
  const id = artist.groupId;
  return {
    mode:'live', scope:{type:'artist', groupId:id},
    groups:[{id, name:'Test group', company:'test', memberIds:[memberId], workIds:[workKey], note:''}],
    members:[{id:memberId, name:'Test member', stageName:'Test', groupIds:[id], formerGroupIds:[], favorite:null, note:'', photo:null}],
    works:[{id:workKey, name:'Test work', song, groupIds:[id], url:'https://www.youtube.com/watch?v=abcdefghijk',
      score:null, stageScore:null, stage:null, ratingIds:['recSyntheticRating'], videoType:'MV', releaseDate:'2021-01-01',
      version:'', verification:'', officialTitle:'Test work', channel:'', note:'', watched:'', placeholder:null}],
    ratings:[{id:'recSyntheticRating', memberIds:[memberId], workIds:[workKey], score:null, stylingScore:null,
      note:'', memory:'', verification:'', name:'Test rating', photo:null}],
    counts:{groups:1,members:1,works:1,ratings:1,ratedWorks:0,scoreSum:0},
  };
}

const artistQuery = {section:'works',format:'mv'};
const retry = /重试|重新加载|重新读取/;
const button = pattern => [...container.querySelectorAll('button')].find(node => pattern.test(node.textContent));
const text = () => container.textContent.trim();
const tick = () => new Promise(resolve => setImmediate(resolve));
async function visit(artist, params, check, owner = false) {
  pending.length = unexpected.length = reloads.length = 0;
  history.state = null;
  location.href = new URL((artist?.path ?? '/') + '?' + new URLSearchParams(params), location).href;
  const view = artist ? await pages[artist.slug]({searchParams:Promise.resolve(params)}) : createElement(pages.App);
  const faults = [];
  const fail = error => faults.push(error.message);
  const root = createRoot(container, {onUncaughtError:fail, onCaughtError:fail, onRecoverableError:fail});
  async function actAndCheck(fn) {
    await act(async () => { fn(); await tick(); });
    if (!artist) {
      // The journal caches its own CSS load deadline beyond an individual mount.
      await act(async () => {
        for (const link of dom.document.head.querySelectorAll('link[rel="stylesheet"]')) link.dispatchEvent(new dom.Event('load'));
        await tick();
      });
    }
    assert.deepEqual(faults, []);
    assert.deepEqual(unexpected, []);
    assert.ok(text(), 'blank page');
    assert.doesNotMatch(text(), /Cannot read properties|is not a function|TypeError/);
  }
  async function click(pattern) {
    const control = button(pattern);
    assert.ok(control && !control.disabled, 'missing enabled button ' + pattern);
    await actAndCheck(() => control.click());
  }
  let index = 0;
  async function respond(response, refresh = '') {
    assert.equal(pending.length, index + 1, 'expected one outstanding read');
    const {url, options, resolve} = pending[index++];
    assert.equal(url, '/api/catalog?' + (artist ? 'artist=' + artist.slug + '&' : '') + 'shape=display-v1' + refresh);
    assert.equal(options.cache, 'no-store');
    assert.equal(options.signal.aborted, false);
    assert.equal(new Headers(options.headers).get('Prefer'), 'omit-stage-candidates' +
      (params.work ? ', work-detail=' + params.work : ''));
    await actAndCheck(() => resolve(response));
  }
  const reply = (data, refresh = '', access = owner ? 'owner' : 'public') =>
    respond(Response.json(data, {headers:{'X-Catalog-Access':access}}), refresh);
  const show = canEdit => actAndCheck(() => root.render(createElement(pages.Access,{canEdit},view)));
  try {
    await show(owner);
    await check({reply, respond, show, click});
    assert.equal(pending.length, index, 'unexpected extra catalog read');
  } finally {
    await act(async () => {root.unmount(); await tick();});
    assert.deepEqual(unexpected, []);
  }
}

for (const artist of registry) {
  test(artist.slug + ' checks both catalog roles before reading a response body on the production route', async () => {
    await visit(artist, artistQuery, async ({respond, show}) => {
      for (const access of ['owner', 'public']) {
        // Same mounted page. The second request must follow the context change.
        if (access === 'public') await show(true);
        const response = Response.json(catalog(artist), {headers:{'X-Catalog-Access':access}});
        let decoded = false;
        const decode = response.json.bind(response);
        response.json = () => { decoded = true; return decode(); };
        await respond(response);
        assert.equal(decoded, false, 'decoded a mismatched ' + access + ' catalog');
        assert.equal(response.bodyUsed, true, 'the mismatched response was not cancelled');
        assert.ok(!text().includes(song));
      }
    });
  });
}

const dynamicWorks = [...recordPages,'unis','babymonster','xg','aespa','kissoflife','stayc','nmixx','itzy','lesserafim'];
function assertPublicLinks() {
  assert.ok(container.querySelector('a[href*="work=rec"], a[href*="media="]'), 'public works disappeared');
}
function assertRecovered(slug) {
  // Simulate an unavailable protected viewer, even after the UDTT catalog recovers.
  if (slug === 'udtt') {
    assert.match(text(), /图片暂时无法加载/);
    assert.ok(container.querySelector('a[href*="' + workKey + '"]'));
  } else {
    assert.ok(!button(retry), 'catalog retry still shown');
  }
  if (dynamicWorks.includes(slug)) assert.ok(text().includes(song), 'new catalog was not displayed');
  if (editorial.includes(slug)) assertPublicLinks();
}

for (const [slug, artist] of artists) {
  test(slug + ' works survive a null work and accept a complete catalog on retry or reopen', async () => {
    const broken = catalog(artist);
    broken.works.unshift(null);
    await visit(artist, artistQuery, async ({reply, click}) => {
      await reply(broken);
      assert.ok(!text().includes(song), 'did not reject the incomplete catalog');
      if (editorial.includes(slug)) {
        // These public directories link directly to works even without records.
        assertPublicLinks();
        return;
      }
      if (slug === 'udtt') assert.match(text(), /暂时无法读取 UDTT 资料/);
      const current = location.href;
      await click(retry);
      if (reload.includes(slug)) {
        assert.deepEqual(reloads, [current]);
        return;
      }
      assert.deepEqual(reloads, []);
      await reply(catalog(artist));
      assertRecovered(slug);
    });
    if (reload.includes(slug) || editorial.includes(slug)) {
      await visit(artist, artistQuery, async ({reply}) => {
        await reply(catalog(artist));
        assertRecovered(slug);
      });
    }
  });
}

for (const field of ['groups','members']) {
  test('null ' + field + ' rows do not break artist directories', async () => {
    for (const [slug, artist] of artists) {
      if (dedicated.includes(slug)) continue;
      const broken = catalog(artist);
      broken[field].unshift(null);
      await visit(artist, artistQuery, async ({reply}) => {
        await reply(broken);
        if (editorial.includes(slug)) assertPublicLinks();
        else assert.ok(button(retry), slug);
      });
    }
  });
}

// Use a public route identifier to open the real member view. The member,
// work, rating and all displayed record fields are synthetic.
for (const slug of [...shared,...recordPages,'unis','badvillain','vvup','vcha','youngposse','bewave','candyshop','adya']) {
  test(slug + ' member view survives a null rating', async () => {
    const artist = artists.get(slug);
    const member = periods.find(row => row.groupId === artist.groupId).memberId;
    const broken = catalog(artist,member);
    broken.ratings.unshift(null);
    const query = {section:'members',member};
    await visit(artist, query, async ({reply,click}) => {
      await reply(broken);
      assert.ok(!text().includes(song));
      if (['youngposse','bewave'].includes(slug)) {
        assert.ok(container.querySelector('a[href*="member="]'));
      } else {
        assert.ok(button(retry));
        if (['candyshop','adya','stayc','vcha'].includes(slug)) {
          await click(retry);
          await reply(catalog(artist,member));
          assert.ok(text().includes(song));
        }
      }
    });
  });
}

for (const slug of ['xg','aespa']) {
  test(slug + ' member with a null social list keeps their profile and works', async () => {
    const artist = artists.get(slug);
    const member = periods.find(row => row.groupId === artist.groupId).memberId;
    const data = catalog(artist,member);
    data.members[0].social = null;
    await visit(artist,{section:'members',member},async ({reply}) => {
      await reply(data);
      assert.equal(container.querySelector('.nx-member-hero')?.getAttribute('data-member-id'),member);
      assert.equal(container.querySelectorAll('.nx-member-social a').length,0);
      assert.ok(text().includes(song));
    });
  });
}

for (const slug of ['billlie','newjeans','atheart','vcha','hitgs']) {
  test(slug + ' handles a JSON null without showing a runtime error', async () => {
    await visit(artists.get(slug), artistQuery, async ({reply}) => {
      await reply(null);
      assert.ok(button(retry));
    });
  });
}
test('NewJeans handles missing groups', async () => {
  const artist = artists.get('newjeans'), broken = catalog(artist);
  delete broken.groups;
  await visit(artist, artistQuery, async ({reply}) => {
    await reply(broken);
    assert.ok(button(retry));
  });
});

test('UDTT image fallback waits for a usable work title, then restores its catalog link', async () => {
  const artist = artists.get('udtt');
  await visit(artist, artistQuery, async ({reply,click}) => {
    for (const labels of [{song:{}},{song:'',name:{}}]) {
      const broken = catalog(artist);
      Object.assign(broken.works[0], labels);
      await reply(broken);
      assert.match(text(), /暂时无法读取 UDTT 资料/);
      assert.ok(!container.querySelector('a[href*="' + workKey + '"]'));
      await click(retry);
    }
    await reply(catalog(artist));
    assertRecovered('udtt');
  });
});

function journal(detail = false) {
  const data = catalog(artists.get('stayc'));
  if (detail) data.scope = {type:'work',workId:workKey};
  else delete data.scope;
  return data;
}
const detailQuery = {view:'works',work:workKey};
const update = /更新内容/;
test('stage detail preserves a zero on a missing stage score and accepts explicit null on retry', async () => {
  await visit(null, {...detailQuery,video:'stage'}, async ({reply,click}) => {
    const current = location.href;
    const zero = journal(true);
    zero.works[0].stageScore = 0;
    await reply(zero);
    assert.equal(container.querySelector('.work-score strong')?.textContent, '0.0');
    assert.match(text(), /原有分数，对应视频未确认/);
    await click(update);
    const broken = journal(true);
    delete broken.works[0].stageScore;
    await reply(broken);
    assert.match(text(), /仍可浏览已有内容/);
    assert.equal(container.querySelector('.work-score strong')?.textContent, '0.0');
    await click(update);
    await reply(journal(true));
    assert.equal(location.href, current);
    assert.doesNotMatch(text(), /仍可浏览已有内容|原有分数/);
    assert.equal(container.querySelector('.work-score'), null);
    assert.match(text(), /暂无舞台/);
  });
});

test('stage detail rejects a video without a stage score and recovers on the same clip', async () => {
  const data = journal(true);
  data.works[0].stage = {videoId:'AAAAAAAAAAA',url:'https://www.youtube.com/watch?v=AAAAAAAAAAA',
    title:'Synthetic stage',channel:'Synthetic channel',kind:'other',scoreBinding:null};
  const broken = structuredClone(data);
  delete broken.works[0].stageScore;
  await visit(null, {...detailQuery,video:'stage'}, async ({reply,click}) => {
    const current = location.href;
    await reply(broken);
    assert.match(text(), /暂时没能打开手帐/);
    await click(/重新载入/);
    await reply(data);
    assert.equal(location.href, current);
    assert.equal(container.querySelector('.work-score strong')?.textContent, '未评分');
    assert.doesNotMatch(text(), /原有分数|原有舞台分/);
    assert.equal(container.querySelector('.editor'), null);
  });
});

test('an abbreviated catalog without stage fields opens the stage tab without inventing a historical score', async () => {
  const data = journal(true);
  delete data.works[0].stage;
  delete data.works[0].stageScore;
  await visit(null, detailQuery, async ({reply,click}) => {
    await reply(data);
    await click(/^舞台$/);
    assert.equal(container.querySelector('.work-score'), null);
    assert.match(text(), /暂无舞台/);
    assert.doesNotMatch(text(), /原有分数|原有舞台分/);
  });
});

test('a former member with empty stage name, undated account and zero scores keeps their profile and work', async () => {
  const data = journal();
  const member = data.members[0];
  Object.assign(member, {stageName:'',cnName:null,formerGroupIds:member.groupIds,groupIds:[],favorite:0,
    social:[{platform:'instagram',url:'https://www.instagram.com/example/',countLabel:null,observedAt:null}]});
  data.groups[0].social = null;
  Object.assign(data.works[0], {song:'',score:0});
  Object.assign(data.ratings[0], {score:0,stylingScore:0});
  await visit(null,{view:'members',member:memberKey},async ({reply}) => {
    await reply(data);
    assert.equal(container.querySelector('h1')?.textContent, member.name);
    assert.match(text(), /Instagram打开主页粉丝数暂未收录/);
    assert.ok(text().includes(data.works[0].name));
    assert.match(text(), /个人表现0\.0个人造型0\.0/);
  });
});

for (const [label,stageSupplement] of Object.entries({
  'missing alternatives': {},
  'null alternative': {alternatives:[null]},
  'missing alternative version': {alternatives:[{id:'test'}]},
  'null watch lead': {alternatives:[],watchLeads:[null]},
})) {
  test('stage detail rejects ' + label + ' and retries on the same work', async () => {
    const broken = journal(true);
    broken.works[0].stageSupplement = stageSupplement;
    await visit(null,{...detailQuery,video:'stage'},async ({reply,click}) => {
      const current = location.href;
      await reply(broken);
      assert.match(text(), /暂时没能打开手帐/);
      await click(/重新载入/);
      const good = journal(true);
      good.works[0].stageSupplement = {alternatives:[],watchLeads:[]};
      await reply(good);
      assert.equal(location.href,current);
      assert.equal(container.querySelector('h1')?.textContent,song);
      assert.match(text(),/暂无舞台/);
    });
  });
}

test('member directory accepts missing or null favorites and keeps an actual zero through a failed refresh', async () => {
  await visit(null,{view:'members'},async ({reply,click})=>{
    const first=journal();
    delete first.members[0].favorite;
    await reply(first);
    assert.ok(container.querySelector('.member-tile'));
    assert.equal(container.querySelector('.member-score'),null);
    await click(update);
    const zero=journal();
    zero.members[0].favorite=0;
    await reply(zero);
    assert.equal(container.querySelector('.member-score')?.textContent.trim(),'0.0');
    await click(update);
    const bad=journal();
    bad.members[0].favorite=false;
    await reply(bad);
    assert.match(text(),/仍可浏览已有内容/);
    assert.equal(container.querySelector('.member-score')?.textContent.trim(),'0.0');
    await click(update);
    await reply(journal());
    assert.doesNotMatch(text(),/仍可浏览已有内容/);
    assert.equal(container.querySelector('.member-score'),null);
  });
});
test('a zero score and an empty journal are valid, including after a failed refresh', async () => {
  await visit(null, {view:'works'}, async ({reply,click}) => {
    const data = journal();
    data.works[0].score = 0;
    data.counts.ratedWorks = 1;
    await reply(data);
    assert.equal(container.querySelector('.rating-number')?.textContent, '0.0');
    await click(update);
    await reply(null);
    assert.equal(container.querySelector('.rating-number')?.textContent, '0.0');
    assert.match(text(), /仍可浏览已有内容/);
    await click(update);
    await reply({mode:'live', groups:[], members:[], works:[], ratings:[],
      counts:{groups:0, members:0, works:0, ratings:0, ratedWorks:0, scoreSum:0}});
    assert.match(text(), /作品库暂无作品/);
    assert.doesNotMatch(text(), /仍可浏览已有内容/);
    assert.equal(container.querySelector('.rating-number'), null);
  });
});

test('initial journal read fails visibly and retries the original work without gaining edit access', async () => {
  const broken = journal(true);
  delete broken.works;
  await visit(null, detailQuery, async ({reply,click}) => {
    await reply(broken);
    assert.match(text(), /暂时没能打开手帐/);
    await click(/重新载入/);
    await reply(journal(true));
    assert.equal(container.querySelector('h1')?.textContent, song);
    assert.equal(container.querySelector('.editor-open'), null);
  });
});

const corruptions = {
  'missing works': data => delete data.works,
  'missing ratings': data => delete data.ratings,
  'null group': data => data.groups.unshift(null),
  'null member': data => data.members.unshift(null),
  'null work': data => data.works.unshift(null),
  'null rating': data => data.ratings.unshift(null),
  'invalid member groups': data => { data.members[0].groupIds = null; },
  'invalid work groups': data => { data.works[0].groupIds = null; },
  'invalid rating relationship': data => { data.ratings[0].workIds = null; },
  'invalid personal entry': data => { data.personalMvRatings = {entries:[null]}; },
  'boolean in favorite score': data => { data.members[0].favorite = false; },
  'non-numeric group average': data => { data.groups[0].average = '8'; },
  'non-numeric MV score': data => { data.works[0].score = {}; },
  'non-numeric stage score': data => { data.works[0].stageScore = ''; },
  'non-numeric styling score': data => { data.ratings[0].stylingScore = true; },
  'missing MV score': data => delete data.works[0].score,
  'missing stage score': data => delete data.works[0].stageScore,
  'missing performance score': data => delete data.ratings[0].score,
  'missing styling score': data => delete data.ratings[0].stylingScore,
  'null stage name': data => { data.members[0].stageName = null; },
  'numeric stage name': data => { data.members[0].stageName = 5; },
  'invalid Chinese name': data => { data.members[0].cnName = {}; },
  'invalid group name': data => { data.groups[0].name = {}; },
  'missing song': data => delete data.works[0].song,
  'invalid song': data => { data.works[0].song = {}; },
  'invalid release date': data => { data.works[0].releaseDate = 2026; },
  'null group social account': data => { data.groups[0].social = [null]; },
  'invalid member account list': data => { data.members[0].social = {}; },
  'invalid social account date': data => {
    data.members[0].social = [{platform:'instagram',url:'https://www.instagram.com/example/',observedAt:2025}];
  },
  'wrong work scope': data => { data.scope.workId = 'recOtherWork'; },
};
for (const [label, corrupt] of Object.entries(corruptions)) {
  test('journal detail keeps its last usable catalog on ' + label + ' and recovers', async () => {
    await visit(null, detailQuery, async ({reply,click}) => {
      await reply(journal(true));
      assert.equal(container.querySelector('h1')?.textContent, song);
      await click(update);
      const broken = journal(true);
      corrupt(broken);
      await reply(broken);
      assert.equal(container.querySelector('h1')?.textContent, song);
      assert.match(container.querySelector('[role="alert"]')?.textContent ?? '', /仍可浏览已有内容/);
      await click(update);
      const complete = journal(true);
      complete.works[0].song = 'UPDATED SONG';
      await reply(complete);
      assert.equal(container.querySelector('h1')?.textContent, 'UPDATED SONG');
      assert.doesNotMatch(text(), /仍可浏览已有内容/);
    });
  });
}

for (const owner of [false,true]) {
  test((owner ? 'owner' : 'visitor') + ' refresh privileges stay unchanged and access changes discard old data', async () => {
    await visit(null,{view:'works'},async ({reply,click}) => {
      const data = journal();
      data.cache = {refreshRecommended:true};
      await reply(data);
      assert.ok(text().includes(song));
      if (!owner) await click(update);
      const broken = journal();
      broken.ratings.unshift(null);
      await reply(broken,owner ? '&refresh=background' : '');
      assert.ok(text().includes(song));
      assert.match(text(), /仍可浏览已有内容/);
      await click(update);
      const recovered = journal();
      recovered.works[0].song = 'UPDATED SONG';
      await reply(recovered,owner ? '&refresh=1' : '');
      assert.ok(text().includes('UPDATED SONG'));
      assert.doesNotMatch(text(), /仍可浏览已有内容/);
      await click(update);
      await reply(broken,owner ? '&refresh=1' : '',owner ? 'public' : 'owner');
      assert.doesNotMatch(text(), /UPDATED SONG|仍可浏览已有内容/);
      assert.match(text(), /登录状态已变化/);
      assert.ok(button(/刷新页面/));
    },owner);
  });
}

const scopedRecords = ['atheart', 'hitgs', 'vcha'];
test('record pages leave plain clicks and new-tab clicks on the group index to the browser', async () => {
  for (const slug of [...editorial, ...scopedRecords, ...recordPages, 'unis', 'badvillain', 'vvup']) {
    const artist = artists.get(slug);
    await visit(artist, artistQuery, async ({reply}) => {
      await reply(catalog(artist));
      if (slug === 'kep1er') await act(async () => container.querySelector('button[aria-controls="kep1er-menu"]').click());
      const link = container.querySelector('a[href="/?view=groups"]');
      assert.ok(link, slug);
      const current = location.href;
      for (const keys of [{}, {ctrlKey:true}, {metaKey:true}]) {
        const event = Object.assign(new dom.Event('click', {bubbles:true, cancelable:true}), {button:0, ...keys});
        await act(async () => link.dispatchEvent(event));
        assert.equal(event.defaultPrevented, false, slug);
        assert.equal(link.getAttribute('href'), '/?view=groups', slug);
        assert.equal(location.href, current, slug);
      }
    });
  }
});

for (const slug of scopedRecords) {
  test(slug + ' rejects a foreign or ambiguous group and retries without changing the URL', async () => {
    const artist = artists.get(slug);
    await visit(artist, artistQuery, async ({reply, click}) => {
      const current = location.href;
      const foreign = catalog(artist);
      foreign.scope.groupId = 'recDifferentGroup';
      const duplicate = catalog(artist);
      duplicate.groups.push({...duplicate.groups[0]});
      for (const bad of [foreign, duplicate]) {
        await reply(bad);
        assert.match(text(), /暂时无法读取本团记录/);
        await click(retry);
        assert.match(text(), /正在读取已有手帐关联/);
      }
      await reply(catalog(artist));
      assertRecovered(slug);
      assert.equal(location.href, current);
    });
  });
}
