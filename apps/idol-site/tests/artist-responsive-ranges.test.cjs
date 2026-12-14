const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const test = require('node:test');
const postcss = require('postcss');

const sheet = file => postcss.parse(readFileSync(join(__dirname, '..', file), 'utf8'), {from: file});
const compare = (a, op, b) => ({'<': a < b, '<=': a <= b, '>': a > b, '>=': a >= b, '=': a === b})[op];

// These layouts use pixel widths. Accept both the classic features and range
// notation, including a two-sided interval such as (390px <= width < 700px).
function matches(params, width) {
  return postcss.list.comma(params).some(branch => {
    const query = branch.toLowerCase().replace(/\b(min|max)-width\s*:/g, (_, side) =>
      side === 'min' ? 'width >=' : 'width <=');
    const bounds = /(?:(\d+(?:\.\d+)?)px\s*([<>]=?)\s*)?\bwidth\b(?:\s*([<>]=?|=)\s*(\d+(?:\.\d+)?)px)?/g;
    for (const [, lower, before, after, upper] of query.matchAll(bounds)) {
      if (before && !compare(Number(lower), before, width)) return false;
      if (after && !compare(width, after, Number(upper))) return false;
    }
    return true;
  });
}

// Sample every interval as well as its endpoints. A fractional max-width
// like 699.98px still leaves a gap before a 700px minimum.
function probes(root, edge) {
  const limits = new Set([edge, edge + 1]);
  root.walkAtRules('media', rule => {
    for (const [, px] of rule.params.matchAll(/(\d+(?:\.\d+)?)px/gi)) {
      if (Number(px) > edge && Number(px) < edge + 1) limits.add(Number(px));
    }
  });
  const sorted = [...limits].sort((a, b) => a - b);
  return sorted.flatMap((x, i) => i ? [(sorted[i - 1] + x) / 2, x] : [x]);
}

function applies(rule, width) {
  for (let parent = rule.parent; parent; parent = parent.parent) {
    if (parent.type === 'atrule' && parent.name === 'media' && !matches(parent.params, width)) return false;
  }
  return true;
}

// Only compare the responsive rules of one component. Other media queries
// in the same file (including older previews) cannot cover its missing layout.
function gaps(root, edge, selector) {
  const rules = [];
  root.walkRules(rule => {
    if (rule.selectors.some(name => selector.test(name)) &&
        rule.nodes.some(node => ['display', 'grid-template-columns', 'flex-wrap'].includes(node.prop))) rules.push(rule);
  });
  assert.ok(rules.length, `No layout rules found for ${selector}`);
  const switching = rules.filter(rule => !applies(rule, edge) || !applies(rule, edge + 1));
  const covered = width => switching.some(rule => applies(rule, width));
  // A single override with an unconditional base layout is already continuous.
  if (!covered(edge) || !covered(edge + 1)) return [];
  return probes(root, edge).filter(width => !covered(width));
}

test('fractional-width guard distinguishes gaps, adjacent ranges and alternatives', () => {
  const check = (small, large) => gaps(postcss.parse(
    `@media ${small}{.row{display:block}} @media ${large}{.row{display:grid}}`
  ), 699, /\.row/);
  assert.deepEqual(check('(max-width: 699px)', '(min-width:700px)'), [699.5]);
  assert.deepEqual(check('(max-width:699.98px)', '(min-width:700px)'), [699.99]);
  assert.deepEqual(check('(width < 699.5px)', '(width > 699.5px)'), [699.5]);
  assert.deepEqual(check('(width < 700px)', '(700px <= width < 1200px)'), []);
  assert.deepEqual(check('(max-width:699px)', '(width > 699px) and (width <= 1199px)'), []);
  assert.deepEqual(check('(width < 390px), (390px <= width < 700px)', '(min-width:700px)'), []);
});

// The production BABYMONSTER route imports its home layout from app/preview.
// The remaining entries target the active artist designs, not legacy themes.
for (const [file, edge, selectors] of [
  ['components/design-review/unis-design-review.css', 699, [/\.uf-person(?![-\w])/, /\.uf-release-detail(?![-\w])/]],
  ['components/candidate/meovv-figma-design.css', 800, [/\.mf-(?:profile-return|person-return|person-breadcrumb)/]],
  ['app/artists/badvillain/badvillain-artist.css', 700, [/\.member-spread/, /\.release-feature/, /\.home-films\s+\.film(?!s)/, /\.lead-record/]],
  ['components/genblue/bluecut.css', 760, [/\.gb-hero(?![-\w])/, /\.gb-member-detail/, /\.gb-release-detail/]],
  ['app/preview/babymonster/artist.css', 720, [/\.as-work-row/]],
  ['app/artists/babymonster/directory.css', 720, [/\.bm-directory-roster/]],
  ['app/artists/expanded-work-directory.css', 700, [/\.nx-directory-grid/]],
  ['app/artists/kissoflife/directory.css', 700, [/\.kf-work-grid/, /\.kf-directory-roster/]],
  ['app/artists/xg/members.css', 760, [/\.xg-roster-grid/]],
]) {
  test(`${file} retains its layout between ${edge} and ${edge + 1}px`, () => {
    const root = sheet(file);
    for (const selector of selectors) {
      assert.deepEqual(gaps(root, edge, selector), [], `Uncovered CSS widths for ${selector}`);
    }
  });
}

// Figma 663:1587, 663:2, 659:18393 and 663:2690 supply the four native sets.
for (const [edge, small, large] of [[389, 'narrow', 'phone'], [699, 'phone', 'desktop'], [1799, 'desktop', 'wide']]) {
  test(`UNIS keeps one artwork set between the ${small} and ${large} layouts`, () => {
    const root = sheet('components/design-review/unis-design-review.css');
    for (const width of probes(root, edge)) {
      const visible = new Set();
      root.walkDecls('display', decl => {
        const rule = decl.parent;
        if (!applies(rule, width)) return;
        for (const [, variant] of rule.selector.matchAll(/\.uf-native-(narrow|phone|desktop|wide)\b/g)) {
          if (decl.value === 'none') visible.delete(variant);
          else visible.add(variant);
        }
      });
      assert.equal(visible.size, 1, `${width}px visible variants: ${[...visible]}`);
      if (width === edge) assert.ok(visible.has(small));
      if (width === edge + 1) assert.ok(visible.has(large));
    }
  });
}
