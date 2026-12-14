const assert = require('node:assert/strict');
const test = require('node:test');
const React = require('react');
const {renderToReadableStream} = require('react-dom/server');
const {parse} = require('next/dist/compiled/node-html-parser');
const {registry, artistCatalog, renderArtist, bundlePages} = require('./fixtures/current-artist-pages.cjs');
const identities = require('../data/shared-artist-member-identities.json');
const renderer = bundlePages();

async function firstResponse(slug, searchParams) {
  const page = React.createElement(renderer.pages[slug], {searchParams: Promise.resolve(searchParams)});
  const stream = await renderToReadableStream(page);
  await stream.allReady;
  return parse(await new Response(stream).text());
}

for (const slug of ['itzy', 'lesserafim']) {
  const group = registry.find(item => item.slug === slug);
  const roster = identities[group.groupId];
  const content = require('../data/' + slug + '-artist.json');

  test(slug + ' sends the selected public identity, exact original and native return in the first route response', async () => {
    const live = artistCatalog(group);
    const actual = live.members.filter(m => m.groupIds.includes(group.groupId) || m.formerGroupIds?.includes(group.groupId));
    assert.deepEqual(roster.map(m => m.id).sort(), actual.map(m => m.id).sort());
    for (const person of roster) {
      const query = {section: 'members', member: person.id};
      const doc = await firstResponse(slug, query);
      const main = doc.querySelector('main');
      const identity = main.querySelector('[data-member-module="identity"]');
      assert.equal(identity.getAttribute('data-member-id'), person.id);
      assert.equal(main.querySelectorAll('h1').length, 1);
      assert.equal(identity.querySelector('h1').text, person.cnName + ' · ' + person.stageName);
      assert.ok(identity.text.includes(person.birthDate));
      assert.equal(doc.querySelector('.iz-hero, .lf-hero'), null);
      assert.match(main.querySelector('[role="status"]').text, /正在加载成员影像与评分/);
      assert.equal(main.querySelector('[data-member-module="scores"], [data-member-module="works"]'), null);
      const back = main.querySelector('.iz-back, .lf-back');
      assert.equal(back.getAttribute('href'), group.path + '?section=members#member-' + person.id);
      const personal = identity.querySelector('a[href*="view=members"]');
      const destination = new URL(personal.getAttribute('href'), 'https://stage.test');
      assert.equal(destination.searchParams.get('member'), person.id);
      assert.equal(destination.searchParams.get('returnTo'), group.path + '?section=members&member=' + person.id);

      const photo = content.memberVisuals[person.stageName];
      if (photo) {
        const expected = content.portraitPreviews?.[photo.image] ?? photo.image;
        assert.equal(identity.querySelector('figure img').getAttribute('src'), expected);
        const links = identity.querySelectorAll('figure a[data-original-photo]');
        assert.deepEqual(links.map(a => a.getAttribute('href')), [photo.image, photo.image]);
        assert.ok(identity.querySelectorAll('figure details a').some(a => a.getAttribute('href') === photo.identitySourceUrl));
      } else {
        assert.equal(person.stageName, 'KIM GARAM');
        assert.match(identity.text, /历史成员/);
        assert.match(identity.text, /FEARLESS · Black Petrol/);
        const old = require('../data/mv-recognition-editions.json')['lsf-fearless'].portraits[person.id];
        assert.equal(identity.querySelector('figure img').getAttribute('src'), old.preview);
        assert.equal(identity.querySelector('a[data-original-photo]').getAttribute('href'), old.original);
        assert.ok(identity.querySelectorAll('figure a').some(a => a.getAttribute('href') === old.sourceUrl));
        assert.doesNotMatch(identity.text, /日本官网成员照/);
      }
    }
  });

  test(slug + ' resolves unknown and other-group links without presenting another identity', async () => {
    const other = Object.entries(identities).find(([groupId]) => groupId !== group.groupId)[1][0];
    for (const id of ['recNotInThisBand', other.id]) {
      const query = {section: 'members', member: id};
      const initial = await firstResponse(slug, query);
      assert.equal(initial.querySelector('[data-member-module="identity"]'), null);
      assert.match(initial.querySelector('main').text, /正在查找成员/);
      const ready = parse(await renderArtist(group, query));
      assert.equal(ready.querySelector('[data-member-module="identity"]'), null);
      assert.match(ready.querySelector('main').text, /这个成员不在/);
      assert.equal(ready.querySelector('main a').getAttribute('href'), group.path + '?section=members');
    }
  });

  test(slug + ' preserves the query and provides a focusable roster link for every current or historical profile', async () => {
    const query = {section:'members', q:'return'};
    const directory = parse(await renderArtist(group, query));
    for (const person of roster) {
      const card = directory.querySelector('#member-' + person.id);
      assert.equal(card.tagName, 'A');
      assert.equal(card.getAttribute('data-artist-member-trigger'), person.id);
      const url = new URL(card.getAttribute('href'), 'https://stage.test');
      assert.equal(url.searchParams.get('member'), person.id);
      assert.equal(url.searchParams.get('q'), 'return');
      const shared = await firstResponse(slug, {...query, member: person.id});
      assert.equal(shared.querySelector('.iz-back, .lf-back').getAttribute('href'), group.path + '?section=members&q=return#member-' + person.id);
    }
  });
}

test('the first-response identity list contains only approved public profile fields', () => {
  const fields = ['id','name','cnName','stageName','groupIds','formerGroupIds','status','birthDate','country','role','profile','officialUrl'].sort();
  for (const member of Object.values(identities).flat()) {
    assert.deepEqual(Object.keys(member).sort(), fields);
  }
});

test('XG renders the verified seven covers and real member links in the first roster response', async () => {
  const group = registry.find(item => item.slug === 'xg');
  const content = require('../data/xg-artist.json');
  const people = identities[group.groupId];
  const expectedChineseNames = ['浅谷珠琳', '近藤千彩', '希娜塔', '哈维瑛美', '上田纯利亚', '玛雅', '秋山心响'];
  const page = await firstResponse('xg', {section: 'members'});
  const cards = page.querySelectorAll('.xg-roster-card');
  assert.deepEqual(people.map(m => m.stageName), content.profile.members);
  assert.deepEqual(people.map(m => m.id).sort(), artistCatalog(group).members
    .filter(m => m.groupIds.includes(group.groupId)).map(m => m.id).sort());
  assert.equal(page.querySelector('h1').text, '成员名录');
  assert.equal(page.querySelector('[aria-current="page"]').text, '成员');
  assert.equal(page.querySelector('.xg-roster-brand img').getAttribute('src'), '/artist/xg/official-profile-mark.svg');
  assert.equal(page.querySelector('.xg-roster-source').getAttribute('href'), content.portraitSet.sourceUrl);
  assert.equal(cards.length, 7);
  for (const [i, person] of people.entries()) {
    const card = cards[i];
    assert.equal(card.tagName, 'A');
    assert.equal(card.id, 'member-' + person.id);
    assert.equal(card.getAttribute('href'), group.path + '?section=members&member=' + person.id);
    assert.equal(card.querySelector('img').getAttribute('src'), content.memberVisuals[person.stageName].image);
    assert.equal(card.querySelector('.xg-roster-name strong').text, person.stageName);
    assert.equal(card.querySelector('.xg-roster-name span').text, expectedChineseNames[i]);
  }
});

test('all seven XG shared profiles show the selected portrait, original and return before the catalog loads', async () => {
  const group = registry.find(item => item.slug === 'xg');
  const content = require('../data/xg-artist.json');
  for (const person of identities[group.groupId]) {
    const page = await firstResponse('xg', {section: 'members', member: person.id});
    const identity = page.querySelector('[data-member-module="identity"]');
    const visual = content.memberVisuals[person.stageName];
    assert.equal(identity.getAttribute('data-member-id'), person.id);
    assert.match(identity.querySelector('h1').text, new RegExp(person.stageName + '$'));
    assert.equal(identity.querySelector('figure img').getAttribute('src'), visual.image);
    assert.equal(identity.querySelector('figure [data-original-photo]').getAttribute('href'), visual.sourceImageUrl);
    assert.equal(page.querySelector('.nx-back').getAttribute('href'), group.path + '?section=members#member-' + person.id);
    assert.match(page.querySelector('main [role="status"]').text, /正在加载成员影像与评分/);
    assert.equal(page.querySelector('[data-member-module="scores"]'), null);
  }
  const wrongGroup = Object.entries(identities).find(([groupId]) => groupId !== group.groupId)[1][0].id;
  const page = await firstResponse('xg', {section: 'members', member: wrongGroup});
  assert.equal(page.querySelector('[data-member-module="identity"]'), null);
});

test('aespa shares open four real member links in the initial directory and preserve the selected card', async () => {
  const group = registry.find(row => row.slug === 'aespa');
  const content = require('../data/aespa-artist.json');
  const people = identities[group.groupId];
  const directory = await firstResponse('aespa', {section:'members', q:'return'});
  assert.equal(directory.querySelector('h1').text, 'aespa 成员');
  assert.equal(directory.querySelector('.nx-hero'), null);
  assert.equal(directory.querySelectorAll('.nx-roster a').length, 4);
  assert.deepEqual(people.map(m => m.stageName), content.profile.members);
  const released = artistCatalog(group).members.filter(m => m.groupIds.includes(group.groupId));
  assert.deepEqual(people.map(m => m.id).sort(), released.map(m => m.id).sort());
  for (const person of people) {
    const projected = released.find(m => m.id === person.id);
    for (const key of Object.keys(person)) assert.deepEqual(person[key], projected[key]);
    const card = directory.querySelector('#member-'+person.id);
    assert.equal(card.getAttribute('data-artist-member-trigger'), person.id);
    const destination = new URL(card.getAttribute('href'), 'https://stage.test');
    assert.equal(destination.pathname, group.path);
    assert.equal(destination.searchParams.get('q'), 'return');
    assert.equal(destination.searchParams.get('member'), person.id);
    const doc = await firstResponse('aespa', Object.fromEntries(destination.searchParams));
    const identity = doc.querySelector('[data-member-module="identity"]');
    assert.equal(identity.getAttribute('data-member-id'), person.id);
    assert.equal(doc.querySelector('h1').text, person.cnName+' · '+person.stageName);
    assert.equal(doc.querySelector('.nx-back').getAttribute('href'), group.path+'?section=members&q=return#member-'+person.id);
    assert.equal(identity.querySelector('figure img').getAttribute('src'), content.memberVisuals[person.stageName].image);
    assert.equal(identity.querySelector('figure img').getAttribute('src'), card.querySelector('img').getAttribute('src'));
    assert.equal(doc.querySelector('[data-member-module="scores"],[data-member-module="works"],.nx-hero'), null);
    assert.match(doc.querySelector('main [role="status"]').text, /正在加载成员影像与评分/);
    const ready = parse(await renderArtist(group, Object.fromEntries(destination.searchParams)));
    assert.equal(ready.querySelector('[data-member-module="identity"]').getAttribute('data-member-id'), person.id);
    assert.ok(ready.querySelector('[data-member-module="scores"]'));
  }
  const wrong = Object.entries(identities).find(([key]) => key !== group.groupId)[1][0];
  const empty = await firstResponse('aespa', {section:'members', member:wrong.id});
  assert.equal(empty.querySelector('.nx-hero,[data-member-id]'), null);
  assert.match(empty.querySelector('[role="status"]').text, /查找成员/);
});

for (const slug of ['aespa', 'xg']) {
  test(slug+' marks the requested section before its timeline or statistics arrive', async () => {
    for (const [section, label] of [['updates','大事时间轴'], ['records','成绩']]) {
      const page = await firstResponse(slug, {section});
      assert.equal(page.querySelector('.nx-tabs [aria-current="page"]').text, label);
      assert.equal(page.querySelector('[data-member-module="identity"]'), null);
      assert.ok(page.querySelector('[role="status"]'));
    }
  });
}
