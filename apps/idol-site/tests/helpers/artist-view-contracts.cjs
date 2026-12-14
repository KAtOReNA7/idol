// Exercise the runtime theme selector, lazy stylesheet map and the real detail
// header together. A return route may only select another credited artist.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const {currentDetail, turn, posts} = require('./current-work-detail.cjs');
const {workExperience} = require('./public-artist-loader.cjs')('lib/idol/work-experience.ts');
const registry = require('../../data/artist-timeline-registry.json');
const legacy = ['babymonster','illit','xg','aespa','ive','kissoflife','stayc','nmixx',
  'hearts2hearts','kiiikiii','itzy','lesserafim','saymyname','katseye'];

function loadStyles() {
  const source = fs.readFileSync('lib/idol/work-experience-styles.ts', 'utf8');
  const js = ts.transpileModule(source, {compilerOptions: {
    module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2022,
  }}).outputText;
  const out = {};
  vm.runInNewContext('(function(require,exports){'+js+'})')(name => {
    if (name === './candidate/experience-styles') return require('./experience-styles-loader.cjs');
    assert.match(name, /^@\/app\/[\w-]+\.css\?url$/);
    return '/test-assets/'+name.slice(6,-4);
  }, out);
  return out.workExperienceStylesheet;
}
const style = loadStyles();

function assertTheme(data, route, expected) {
  const group = registry.find(g => g.slug === expected);
  const result = workExperience(data, route);
  assert.equal(result.groupId, group.groupId);
  assert.equal(result.slug, expected);
  assert.equal(result.path, group.path);
  const special = {xg:'expanded', aespa:'expanded', kissoflife:'kiof'};
  const file = (special[expected] ?? expected)+'-experience.css';
  assert.equal(style(result.className), '/test-assets/'+file);
  assert.ok(fs.existsSync('app/'+file));
}

function assertCollaboration(...slugs) {
  const groups = slugs.map(slug => registry.find(group => group.slug === slug));
  const groupIds = groups.map(group => group.groupId);
  const h = currentDetail('recvxDMFHNyJoh');
  const work = {...h.wp.work, id:'synthetic-collaboration', song:'Collaboration', groupIds:[...groupIds].reverse()};
  h.wp.work = work;
  h.wp.data.groups = groups.map(group => ({id:group.groupId,name:group.name}));
  h.wp.data.works = [work];
  assertTheme(h.wp.data, {work:work.id}, slugs[0]);
  assertTheme(h.wp.data, {work:work.id,artistReturn:'/artists/idle'}, slugs[0]);
  for (const group of groups) {
    assertTheme(h.wp.data,{work:work.id,artistReturn:group.path+'?section=works'},group.slug);
  }

  const tree = h.renderWork();
  const headings = h.walk(tree).filter(({node}) => node.type === 'header' && node.props.className === 'music-work-title');
  assert.equal(headings.length,1);
  const header = headings[0].node;
  assert.equal(h.txt(h.find(header, n => n.type === 'h1')),work.song);
  const links = h.find(header, n => n.type?.name === 'GroupLinks');
  assert.deepEqual(links.props.ids, work.groupIds);
  assert.equal(h.find(tree,n=>n.props.workId===work.id&&'embedUrl' in n.props).props.view,'mv');
  assert.equal(h.find(tree,n=>n.props.table==='works').props.id,work.id);
  assert.equal(posts(h).length,0);
}

async function assertVideoBinding(slug) {
  const group = registry.find(g => g.slug === slug);
  const inventory = require('../../data/stages/inventory.json').works;
  const stages = require('../../data/stage-videos.json');
  const work = inventory.find(row => row.groupIds.length === 1 && row.groupIds[0] === group.groupId
    && row.mv && stages[row.recordId]?.scoreBinding && stages[row.recordId].url.startsWith('https://www.youtube.com/watch?v='));
  assert.ok(work,slug);
  const h = currentDetail(work.recordId);
  await h.settle();
  assertTheme(h.wp.data, {work:work.recordId}, slug);
  const cast = () => h.find(h.tree(), n => n.props.className === 'section cast-section');
  assert.equal(cast().props.hidden, false);
  assert.equal(h.player().props.url, work.mv.url);
  assert.equal(h.player().props.sourceKey, null);
  const binding = stages[work.recordId].scoreBinding;
  await turn(h,'stage');
  assert.equal(cast().props.hidden,true);
  assert.equal(h.player().props.videoId,binding.videoId);
  assert.equal(h.player().props.sourceKey,binding.sourceKey ?? binding.videoId);
  const editor = h.find(h.tree(), n => n.props.table === 'works');
  assert.equal(editor.props.id,work.recordId);
  assert.equal(editor.props.sourceKey,h.player().props.sourceKey);
  await turn(h,'mv');
  assert.equal(cast().props.hidden,false);
  assert.equal(posts(h).length,0);
}
module.exports = {assertTheme, assertCollaboration, assertVideoBinding, legacy, style, registry};
