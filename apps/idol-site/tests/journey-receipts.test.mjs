import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {journeyPlan, startJourney} from './browser/qa-journeys.mjs';
import journeys from './fixtures/artist-journey-routes.cjs';
import {checkReceipts, describeReport, parseLog, receiptOptions} from '../scripts/check-journey-receipts.mjs';

const batch = randomUUID();
const url = 'http://127.0.0.1:8873/__qa/?mode=release&width=320&run=phone&resume=1&batch=' + batch;
const options = receiptOptions(url);
const catalog = ['first', 'second'].map(slug => ({
  slug, groupId: slug, works: [], members: [],
  routes: [1, 2].map(i => ({kind: 'release', id: 'same:id', url: '/artists/' + slug + '?release=' + i})),
}));
const plan = journeyPlan(catalog, options);
const make = (slug, attemptId = randomUUID()) => catalog.find(g => g.slug === slug).routes.map(r => ({
  ...r, slug, batchId: batch, attemptId, run: 'phone', mode: 'release',
  input: 'click', width: 320, part: 0, parts: 1, ok: true,
}));
const check = rows => checkReceipts(rows, options, plan);

test('the report needs one exact local batch, never a remote URL or only a job name', () => {
  for (const input of [
    url.replace('127.0.0.1', 'example.com'), url.replace('http:', 'https:'),
    url.replace('127.0.0.1', 'user@127.0.0.1'), url.replace('/__qa/', '/__qa/releases'),
    url.replace('&resume=1', ''), url.split('&batch=')[0], url + '&batch=' + randomUUID(),
    url + '&width=390', url + '&inspect=/artists/first', url + '#ignored', url + '&input=typo',
  ]) assert.throws(() => receiptOptions(input));
  assert.equal(receiptOptions(url).batch, batch);
});

test('on recovery only a complete single attempt counts for each group, including duplicate ids on different pages', async () => {
  const actual = [...make('first'), make('second')[0], ...make('second')];
  const report = await check([...actual, ...make('first').map(row => ({...row, batchId: randomUUID()}))]);
  assert.equal(report.complete, true);
  assert.equal(report.expected, 4);
  assert.equal(report.received, 5);
  assert.equal(report.accepted, 4);
  assert.equal(report.superseded, 1);
  assert.deepEqual(report.groups[1].attempts.map(v => [v.rows, v.missing.length]), [[1, 1], [2, 0]]);
  assert.match(describeReport(report), /second/);
  assert.match(describeReport(report), /旧尝试.*1/);
});

test('never combine halves across retries, keep failures and do not accept duplicate successes', async () => {
  const a = make('first'), b = make('first');
  for (const group of [[a[0], b[1]], [...a, b[0]], [a[0], a[0]], [...a, a[0]],
    [a[0], {...a[1], ok: false}], [a[0], {...a[1], url: '/other'}], [a[0], b[0], a[1]]]) {
    const report = await check([...group, ...make('second')]);
    assert.equal(report.complete, false);
    assert.equal(report.accepted, 2);
    assert.equal(report.groups[0].complete, false);
  }
  const after = await check([{...a[0], ok:false}, a[1], ...b, ...make('second')]);
  assert.equal(after.complete, true);
  assert.equal(after.groups[0].attempts[0].failed, 1);
  assert.equal(after.superseded, 2);
});

test('absent groups and log damage cannot silently certify the batch or disclose log contents', async () => {
  assert.equal((await check([])).complete, false);
  assert.equal((await check(make('first'))).groups[1].attempts.length, 0);
  const data = 'sensitive-monkey-303';
  for (const mismatch of [{width:390},{input:'pointer'},{part:1},{parts:4},{run:'other'},
    {mode:'member'},{slug:data},{ok:'true'},{attemptId:'invalid'}]) {
    const group = make('first');
    Object.assign(group[0], mismatch);
    await assert.rejects(check([...group,...make('second')]), e => !e.message.includes(data));
  }
  const group = make('first');
  Object.assign(group[1], {id:data, url:data, error:data, note:data, ok:false});
  const report = await check([...group, ...make('second')]);
  assert.equal(report.complete, false);
  assert.ok(!JSON.stringify(report).includes(data));
  assert.ok(!describeReport(report).includes(data));
  await assert.rejects(checkReceipts([],options,{groups:[], skipped:[]}));
});

test('a real visit, interruption and resume reconcile to the original plan even if the browser lost a reply', async () => {
  const saved = new Map(), rows = [];
  const storage = {getItem:key => saved.get(key) ?? null, setItem:(key,value) => saved.set(key, value)};
  const base = {...options, resume:false, batch:null};
  const session = randomUUID();
  const send = async chunk => {rows.push(...chunk);return true;};
  const first = await startJourney({session, options:base, plan, storage, send});
  const visit = target => record => {
    for (const {kind,id,url} of target.routes) record(kind,id,true,{url});
  };
  await first.check(plan.groups[0], visit(plan.groups[0]));
  const settings = {...options, batch:first.batchId};
  const retry = await startJourney({session, options:settings, plan, storage, send:async chunk => {
    await send(chunk); throw new Error('response interrupted');
  }});
  await assert.rejects(retry.check(plan.groups[1],visit(plan.groups[1])),/未送达/);
  const final = await startJourney({session, options:settings, plan, storage, send});
  assert.equal(final.stats.restored, 1);
  await final.check(plan.groups[1],visit(plan.groups[1]));
  const report = await checkReceipts(rows,settings,plan);
  assert.equal(report.complete, true);
  assert.equal(report.received,6);
  assert.equal(report.accepted,4);
  assert.equal(report.superseded,2);
  assert.equal(report.groups[1].attempts.length,2);
});

test('a truncated receipt lists the line without echoing data and Windows line endings are read', () => {
  const row = make('first')[0];
  assert.deepEqual(parseLog('\uFEFF' + JSON.stringify(row) + '\r\n\r\n'), [row]);
  for (const broken of ['[1]', 'null', '1', '{"private":"unpublished']) {
    assert.throws(() => parseLog('{}\r\n' + broken), e => e.message.includes('第 2 行') && !e.message.includes('unpublished'));
  }
});

test('report the exact failing route, duplicate and missing checks from the plan', async () => {
  const [a,b] = make('first');
  const report = await check([{...a,ok:false}, a, ...make('second')]);
  const detail = report.groups[0].attempts[0];
  assert.equal(detail.duplicate,1);
  assert.equal(detail.failed,1);
  assert.ok(describeReport(report).includes('失败 release:same:id:' + a.url));
  assert.ok(describeReport(report).includes('重复 release:same:id:' + a.url));
  assert.ok(describeReport(report).includes('缺少 release:same:id:' + b.url));
  const forged = {...b, id:b.id + ':' + b.url};
  delete forged.url;
  const different = await check([a,forged,...make('second')]);
  assert.equal(different.complete,false);
  assert.equal(different.groups[0].attempts[0].unexpected,1);
});

test('a previously interleaved group needs a full, separate retry before it can count again', async () => {
  const a = make('first'), b = make('first');
  const mixed = [a[0],b[0],b[1],a[1],...make('second')];
  assert.equal((await check(mixed)).complete,false);
  const report = await check([...mixed,...make('first')]);
  assert.equal(report.complete,true);
  assert.equal(report.groups[0].previousOverlap,true);
  assert.equal(report.superseded,4);
});

test('re-use the browser plan signature and reject a smaller selection, a different goal or a partly stripped log', async () => {
  const rows = [];
  const active = await startJourney({
    options:{...options,resume:false,batch:null},plan,session:randomUUID(),
    storage:{setItem() {}},send:async items => {rows.push(...items);return true;},
  });
  await active.check(plan.groups[0],record => {
    for (const {kind,id,url} of plan.groups[0].routes) record(kind,id,true,{url});
  });
  const details = {...options,batch:active.batchId};
  assert.equal(rows[0].planSignature.length,64);
  const report = await checkReceipts(rows,details,plan);
  assert.equal(report.complete,false);
  assert.equal(report.planMatched,true);
  assert.equal((await check(make('first'))).planMatched,false);
  for (const smaller of [{...details,slug:'first'}, {...details,exclude:'second'}, {...details,design:true}]) {
    await assert.rejects(checkReceipts(rows,smaller,journeyPlan(catalog,smaller)), /原始测试清单/);
  }
  const altered=structuredClone(plan);
  altered.groups[0].routes[0].title='Another cut';
  await assert.rejects(checkReceipts(rows,details,altered), /原始测试清单/);
  const modified = structuredClone(rows);
  delete modified[0].planSignature;
  await assert.rejects(checkReceipts(modified,details,plan), /原始测试清单/);
});

test('legacy receipts distinguish an old editorial link from a rewritten destination with the same address', async () => {
  const settings = receiptOptions(url.replace('mode=release','mode=media'));
  const target = {kind:'media', format:'mv', id:'blala-lyric', url:'/artists/witchx?section=works&format=mv&media=blala-lyric'};
  const original = {slug:'witchx',path:'/artists/witchx',groupId:'one',members:[],works:[],routes:[target]};
  const imported = {...original,works:[{id:'recNativeMvDYigxyW8Oiw',mv:true}]};
  const source = {...make('first')[0],...target,slug:original.slug,mode:'media',identity:'heading'};
  const updated = {...source,identity:'work-and-video',video:'DYigxyW8Oiw',
    destination:'/?view=works&work=recNativeMvDYigxyW8Oiw&returnTo=%2Fartists%2Fwitchx%3Fsection%3Dworks%26format%3Dmv'};
  const audit = async (record,group) => (await checkReceipts([record],settings,journeyPlan([group],settings))).complete;
  assert.equal(await audit(source,original),true);
  assert.equal(await audit(updated,imported),true);
  assert.equal(await audit(source,imported),false);
  assert.equal(await audit(updated,original),false);
  for (const destination of ['/wrong','https://example.com/',updated.destination+'&video=stage',
    updated.destination+'&work=else',updated.destination+'&video=mv&video=stage',updated.destination+'#other',
    updated.destination.replace('recNativeMv','other'),updated.destination.replace('works%26','else%26')]) {
    assert.equal(await audit({...updated,destination},imported),false);
  }
  assert.equal(await audit({...updated,video:'wrong'},imported),false);
  assert.equal(await audit({...updated,identity:'heading'},imported),false);
  assert.equal(await audit({...updated,destination:updated.destination+'&video=mv'},imported),true);
});

test('legacy design and alternative rows still need their requested measurements and exact video', async () => {
  const item = {...catalog[0], works:[{id:'example',mv:true,stage:false}]};
  const base = {...make('first')[0],id:'example'};
  delete base.url;
  for (const [mode,kind,good,bad] of [
    ['alternatives','alternative',{video:'correct'},{video:'other'}],
    ['no-stage','no-stage',{design:{content:280}},{}],
  ]) {
    const settings = {...options,mode,design:mode==='no-stage'};
    const selection = journeyPlan([item],settings,{example:'correct'});
    const report = row => checkReceipts([{...base,mode,kind,...row}],settings,selection);
    assert.equal((await report(bad)).complete,false);
    assert.equal((await report(good)).complete,true);
  }
});

test('the command returns 0 for a full plan, 1 for a partial batch and 2 on invalid parameters or data', t => {
  const script = fileURLToPath(new URL('../scripts/check-journey-receipts.mjs',import.meta.url));
  const exec = (...args) => spawnSync(process.execPath, [script,...args], {encoding:'utf8',windowsHide:true});
  const file = join(tmpdir(),'idol-journey-test-' + randomUUID() + '.ndjson');
  const address = url.replace('mode=release','mode=artist-member&slug=udtt');
  const attemptId = randomUUID();
  const rows = journeys.nativeMemberJourneys('udtt').map(({kind,id,url}) =>
    JSON.stringify({...make('first',attemptId)[0],slug:'udtt',mode:'artist-member',kind,id,url}));
  assert.equal(rows.length,5);
  assert.equal(exec().status,2);
  const unknown = exec('--invalid-private-value');
  assert.equal(unknown.status,2);
  assert.doesNotMatch(unknown.stderr,/invalid-private-value/);
  writeFileSync(file,rows.join('\n'),{flag:'wx'});
  t.after(() => rmSync(file));
  const full = exec(file,address,'--reviewed-imports','--json');
  assert.equal(full.status,0,full.stderr);
  assert.equal(JSON.parse(full.stdout).accepted,5);
  writeFileSync(file,rows.slice(1).join('\n'));
  const partial = exec(file,address);
  assert.equal(partial.status,1,partial.stderr);
  assert.match(partial.stdout,/缺少 artist-member/);
  assert.match(partial.stdout,/旧回执/);
  writeFileSync(file,'{}\n{"test":"private-value');
  const broken = exec(file,address);
  assert.equal(broken.status,2);
  assert.match(broken.stderr,/第 2 行/);
  assert.doesNotMatch(broken.stderr,/private-value/);
});
