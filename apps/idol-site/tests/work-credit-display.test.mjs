import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {compileFunction} from 'node:vm';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {build} from 'vite';
import {workCreditDisplay} from '../build/work-credit-display.mjs';

const require = createRequire(import.meta.url);
const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const memberPath = '@/components/public-work-credits';
const workPath = '@/components/public-work-detail-credits';
async function compile(component, display) {
  const entry = path.resolve(root, component.replace(/^@\//, '') + '.tsx');
  const plugins = display ? [workCreditDisplay()] : [];
  const [result] = await build({
    root, configFile: false, logLevel: 'error', plugins, resolve: {alias: {'@': root}},
    build: {
      write: false, minify: true, lib: {entry, formats: ['cjs']},
      rollupOptions: {external: [/^react(?:-dom)?(?:\/|$)/, 'lucide-react']},
    },
  });
  const chunks = result.output.filter(item => item.type === 'chunk');
  assert.equal(chunks.length, 1);
  const [chunk] = chunks;
  const exports = {};
  compileFunction(chunk.code, ['exports', 'require'])(exports, require);
  return {api: exports, modules: Object.keys(chunk.modules), code: chunk.code};
}

const imported = require('../data/imported-work-credits-and-portraits.json');
const credits = [...require('../data/public-work-credits.json').records, ...imported.credits];
const generic = require('../data/public-group-recognition.json');
const toWork = row => ({id: row.workId, groupIds: [row.groupId], url: 'https://youtu.be/' + row.videoId, song: row.workId});
const render = (component, props) => renderToStaticMarkup(React.createElement(component, props));

test('artist credit links keep exact labels, targets and private-record suppression without any work-detail images', async () => {
  const [full, display] = await Promise.all([compile(memberPath, false), compile(memberPath, true)]);
  assert.equal(workCreditDisplay().applyToEnvironment({name: 'rsc'}), false);
  assert.equal(workCreditDisplay().applyToEnvironment({name: 'ssr'}), false);
  assert.ok(display.modules.some(id => id.startsWith('\0idol:work-credit-display/public-work-credits/')));
  assert.ok(!display.modules.some(id => /mv-public-media|member-portrait|public-work-recognition|public-group-recognition|public-work-detail-credits/.test(id)));
  assert.ok(display.code.length < full.code.length);
  const data = {works: credits.map(toWork), ratings: []};
  for (const memberId of new Set(credits.flatMap(row => row.memberIds))) {
    const props = {memberId, data, renderLink: (work, label) => React.createElement('a', {key: work.id, href: work.url}, label)};
    const html = render(display.api.MemberPublicCredits, props);
    assert.ok(html.includes('data-credit-member="' + memberId + '"'), memberId);
    assert.equal(html, render(full.api.MemberPublicCredits, props), memberId);
  }
  const row = credits[0], memberId = row.memberIds[0], work = toWork(row);
  const rating = {memberIds: [memberId], workIds: [work.id], score: 0, note: 'private-note'};
  const saved = {memberId, workId: work.id, videoId: row.videoId, score: 0};
  for (const journal of [{ratings: [rating]}, {ratings: [], personalMvRatings: {entries: [saved]}}]) {
    const props = {memberId, data: {works: [work], ...journal}, onWork() {}};
    assert.equal(render(display.api.MemberPublicCredits, props), '');
    assert.equal(render(full.api.MemberPublicCredits, props), '');
  }
});

test('all public credits and generic references retain source links, crops, labels and exact score members in the browser build', async () => {
  const [full, display] = await Promise.all([compile(workPath, false), compile(workPath, true)]);
  assert.equal(display.modules.filter(id => id.startsWith('\0idol:work-credit-display/public-')).length, 5);
  assert.ok(display.code.length < full.code.length);
  for (const row of [...credits, ...generic.works]) {
    const work = toWork(row);
    const ids = row.memberIds ?? generic.groups.find(group => group.groupId === row.groupId).portraits.map(p => p.memberId);
    const members = ids.map(id => ({id, stageName: id, groupIds: row.memberIds ? [row.groupId] : [], formerGroupIds: [row.groupId]}));
    const data = {members, works: [work], ratings: []};
    const props = {work, data, onMember() {}, renderScore: m => React.createElement('button', {key: m.id, 'data-member': m.id}, '0')};
    const html = render(display.api.PublicWorkCredits, props);
    assert.ok(html.includes(work.id), work.id);
    assert.equal(html, render(full.api.PublicWorkCredits, props), work.id);
    assert.deepEqual([...display.api.publicScoreMembers(work, data)], [...full.api.publicScoreMembers(work, data)], work.id);
    for (const mismatch of [{id: 'other'}, {url: 'https://youtu.be/zzzzzzzzzzz'}, {groupIds: ['other']}, {placeholder: true}]) {
      const other = {...work, ...mismatch};
      assert.equal(render(display.api.PublicWorkCredits, {...props, work: other}), '');
      assert.equal(display.api.publicScoreMembers(other, data).size, 0);
    }
  }
});

test('journal photos match all artist catalogs, return contexts, former members and mismatched identities', async () => {
  const entry = '@/components/catalog/member-portrait';
  const [full, display] = await Promise.all([compile(entry, false), compile(entry, true)]);
  const {registry, artistCatalog} = require('./fixtures/current-artist-pages.cjs');
  const load = require('./helpers/public-artist-loader.cjs');
  const {sevenDesigns} = load('components/seven-redesign/catalog.ts');
  const {sevenJournalContext, sevenJournalPortrait} = load('components/seven-redesign/journal.ts');
  const art = require('../components/seven-redesign/art-direction.json');
  assert.equal(registry.length, 51);
  assert.equal(display.modules.filter(id => id.startsWith('\0idol:work-credit-display/')).length, 15);
  assert.ok(!display.modules.some(id => /seven-redesign[/\\]catalog\.ts$/.test(id)));
  assert.ok(display.code.length < full.code.length);
  for (const group of registry) {
    const {members} = artistCatalog(group);
    assert.ok(members.length, group.slug);
    for (const member of members) {
      const key = group.slug + '/' + member.id;
      const former = {...member, groupIds: [], formerGroupIds: [group.groupId]};
      const mismatch = {...member, groupIds: ['other'], formerGroupIds: []};
      for (const [person, route] of [
        [member, undefined], [member, group.path], [former, group.path], [mismatch, group.path],
        [{...member, stageName: 'unknown'}, group.path], [member, 'https://example.invalid' + group.path],
      ]) {
        const portrait = full.api.musicMemberPortrait(person, route);
        assert.deepEqual(display.api.musicMemberPortrait(person, route), portrait, key);
      }
      const props = {member, live: false};
      assert.equal(render(display.api.MusicMemberPhoto, props), render(full.api.MusicMemberPhoto, props), key);
      const design = sevenDesigns[group.slug];
      if (!design) continue;
      assert.equal(design.groupId, group.groupId, key);
      assert.deepEqual(sevenJournalContext(former, group.path), design, key);
      assert.equal(sevenJournalContext(mismatch, group.path), null, key);
      const portraits = art[group.slug]?.portraits;
      const expected = portraits?.[member.id] ?? portraits?.[member.stageName] ?? design.memberVisuals?.[member.stageName];
      assert.deepEqual(sevenJournalPortrait(former, group.path), expected ? {...expected, date: ''} : null, key);
    }
  }
});
