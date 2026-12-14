const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {Miniflare, convertV4MiniflareOptions} = require('miniflare');
const {build} = require('esbuild');
const {currentDetail, turn, input, change, posts} = require('./helpers/current-work-detail.cjs');
const load = require('./helpers/public-artist-loader.cjs');
const {EDITABLE, F} = load('lib/idol/fields.ts');
const {hash} = load('lib/idol/hash.ts');
const root = path.join(__dirname, '..');
const snapshot = 'detail-test';
const records = [
  ['The Chase', 'rec28ldfRTrzDX'], ['RING X RING', 'recvxyH5pzBi6D'],
  ['TOMBOY', 'recvxyOz5XuYef'], ['Attention', 'recvxyOz5X2J0A'],
  ['Butterfly', 'recvxyOz5X7G95'], ['Girls Never Die', 'rec28ldfRTrCjG'],
];
let runtime, db;

before(async () => {
  // Only this ephemeral D1 is bound. The local worker uses a synthetic owner.
  const ownerEmail = fs.readFileSync(path.join(root, 'lib/idol/http.ts'), 'utf8').match(/toLowerCase\(\)!=='([^']+)'/)[1];
  const bundle = await build({
    stdin: {resolveDir: root, contents: `
      import {env,withEnv} from 'cloudflare:workers';
      import {GET as readRecord} from './app/api/records/route';
      import {nativeExportSnapshot} from './lib/idol/native-storage';
      import {saveNativeRecord} from './lib/idol/native-save';
      import {GET as readCatalog} from './app/api/catalog/route';
      import {GET as previewWorks, POST as importWorks} from './app/api/manage/works/reviewed/route';
      import {POST as personalRating} from './app/api/personal-mv-ratings/route';
      import {AppError} from './lib/idol/feishu';
      const logError = console.error.bind(console);
      console.error = (...args) => {
        if (env.TEST_CATALOG_TRACE && args.length===1 && typeof args[0]==='string') {
          const event=JSON.parse(args[0]);
          if(event.event==='idol_catalog_read_failed'){env.TEST_CATALOG_TRACE.push(event);return;}
        }
        logError(...args);
      };
      export default {async fetch(request) {
        const url = new URL(request.url);
        try {
          if (url.pathname === '/api/manage/works/reviewed') {
            return withEnv({DB:env.DB, TEST_PUBLIC:request.headers.has('X-Test-Public')},
              () => request.method === 'GET' ? previewWorks() : importWorks(request));
          }
          if (url.pathname === '/api/personal-mv-ratings') return personalRating(request);
          if (url.pathname === '/test/native-export') return Response.json(await nativeExportSnapshot('test-owner'));
          if (url.pathname === '/test/leave-catalog') {
            // End this real workerd invocation while its native cold read still has request-owned I/O.
            let markStarted;
            const started = new Promise(resolve => { markStarted = resolve; });
            const db = env.DB;
            const tracked = {prepare(sql) {
              const statement = db.prepare(sql);
              if (!sql.includes('FROM idol_native_records')) return statement;
              return {bind(...params) {
                const bound = statement.bind(...params);
                return {async all() {
                  const rows = await bound.all();
                  markStarted();
                  await scheduler.wait(30000);
                  return rows;
                }};
              }};
            }};
            const reading = withEnv({DB: tracked}, () => readCatalog(request));
            await Promise.race([started, reading.then(() => { throw Error('Cold table read did not start'); })]);
            return new Response(null, {status: 204});
          }
          if (url.pathname === '/api/catalog' && request.method === 'GET') {
            const fault=request.headers.get('X-Test-Fault');
            if (!fault && !request.headers.has('X-Test-Queries')) return readCatalog(request);
            const db=env.DB, statements=[];
            const events=[];
            let checks=0, failures=0;
            const tracked={prepare(sql){
              statements.push(sql);
              const point=sql.includes('AS catalog_generation') ? ['source-generation','cache-generation','response-generation'][checks++]
                : sql.includes('FROM idol_native_snapshots') ? 'snapshot'
                : sql.includes('FROM idol_native_fields') ? 'table-schema'
                : sql.includes('FROM idol_native_records') ? 'table-rows'
                : sql.includes('FROM idol_personal_mv_ratings') ? 'personal-ratings'
                : sql.includes('FROM idol_storage_control') ? 'public-control' : null;
              const warmFence=fault==='warm-final'&&point==='cache-generation';
              if(fault==='table-decode'&&point==='table-schema'){
                failures++;
                return db.prepare(sql.replace('table_key,fields_json',"table_key,'{' AS fields_json"));
              }
              if(fault && (point===fault||warmFence)){failures++;throw Error('synthetic opaque failure; private-marker');}
              return db.prepare(sql);
            }};
            const result=await withEnv({DB:tracked,TEST_CATALOG_TRACE:events,TEST_PUBLIC:request.headers.has('X-Test-Public')},()=>readCatalog(request));
            result.headers.set('X-Test-Queries',JSON.stringify(statements));
            if(fault){result.headers.set('X-Test-Events',JSON.stringify(events));result.headers.set('X-Test-Failures',String(failures));}
            return result;
          }
          if (url.pathname === '/api/records' && request.method === 'GET') {
            let queries = 0;
            const db = env.DB;
            const tracked = {prepare(sql) { queries++; return db.prepare(sql); }};
            const result = await withEnv({DB: tracked}, () => readRecord(request));
            result.headers.set('X-Test-Queries', String(queries));
            return result;
          }
          if (url.pathname === '/api/save' && request.method === 'POST') {
            return Response.json(await saveNativeRecord('test-owner', await request.json()));
          }
          return new Response(null, {status: 404});
        } catch (e) {
          if (e instanceof AppError) return Response.json({error: e.code}, {status: e.status});
          throw e;
        }
      }};
    `},
    bundle: true, write: false, format: 'esm', platform: 'browser',
    external: ['cloudflare:workers'], logLevel: 'silent',
    plugins: [{name: 'isolated-catalog-reader', setup(build) {
      build.onResolve({filter: /^(server-only|@\/app\/chatgpt-auth)$/}, args => ({path: args.path, namespace: 'local-test'}));
      build.onLoad({filter: /.*/, namespace: 'local-test'}, args => ({contents: args.path === 'server-only' ? '' :
        'import {env} from "cloudflare:workers"; export const getChatGPTUser=async()=>env.TEST_PUBLIC?null:('+JSON.stringify({userId:'test-owner',email:ownerEmail})+');'}));
    }}],
  });
  runtime = new Miniflare(convertV4MiniflareOptions({
    modules: true, script:bundle.outputFiles[0].text, host: '127.0.0.1', port: 0, cf: false,
    compatibilityDate: '2026-11-01', d1Databases: {DB: 'work-detail-tests'}, d1Persist: false,
  }));
  db = await runtime.getD1Database('DB');
  const migrations = fs.readdirSync(path.join(root, 'drizzle')).filter(f => f.endsWith('.sql')).sort();
  for (const file of migrations) {
    const statements = fs.readFileSync(path.join(root, 'drizzle', file), 'utf8').split('--> statement-breakpoint');
    await db.batch(statements.map(sql => db.prepare(sql.trim())));
  }
  await db.prepare("INSERT INTO idol_storage_control VALUES ('main', 'test-owner', 'native', 1, ?, NULL, 0)").bind(snapshot).run();
  await db.prepare("INSERT INTO idol_catalog_state (user_id,generation) VALUES ('test-owner',0)").run();
  await db.prepare("INSERT INTO idol_native_snapshots VALUES (?, 'test-owner', 'complete', '2026-11-22', 'test', '{}', 0)").bind(snapshot).run();
  for(const table of ['groups','members']) {
    await db.prepare("INSERT INTO idol_native_fields VALUES (?,?,?,'[]')").bind(snapshot+':'+table,snapshot,table).run();
  }
  await seed('groups','recGroup',{[F.groups.name]:'Synthetic group'});
  await seed('members','recMember',{[F.members.name]:'Synthetic member',[F.members.groups]:['recGroup']});
  for (const table of ['works', 'ratings']) {
    const fields = Object.entries(EDITABLE[table]).map(([name, def]) => ({
      field_id: def.id, field_name: name, type: def.types[0],
      ...(def.type === 'select' ? {property: {options: [{id: 'unwatched', name: '未观看'}]}} : {}),
    }));
    await db.prepare('INSERT INTO idol_native_fields VALUES (?,?,?,?)')
      .bind(snapshot + ':' + table, snapshot, table, JSON.stringify(fields)).run();
  }
});

after(async () => { if (runtime) await runtime.dispose(); });

async function seed(table, id, values) {
  const revision = await hash({snapshotId: snapshot, table, id, version: 1, fields: values});
  await db.prepare('INSERT INTO idol_native_records (key,snapshot_id,table_key,record_id,fields_json,revision,version,updated_at) VALUES (?,?,?,?,?,?,1,0)')
    .bind([snapshot, table, id].join(':'), snapshot, table, id, JSON.stringify(values), revision).run();
}

const read = (table, id) => runtime.dispatchFetch('http://localhost/api/records?table=' + table + '&id=' + id);
const post = body => runtime.dispatchFetch('http://localhost/api/save', {method: 'POST', body});
test('opening an owner score editor reads its row and field definitions in one database call', async () => {
  await seed('works', 'recEditorRead', {[F.works.score]: 0});
  const result = await read('works', 'recEditorRead');
  assert.equal(result.status, 200);
  const record = await result.json();
  assert.equal(record.values.score, 0);
  assert.deepEqual(record.watchedOptions, ['未观看']);
  assert.ok(record.revision);
  assert.equal(result.headers.get('X-Test-Queries'), '4');
  for (const [id, status, error] of [['recAbsent', 404, 'RECORD_NOT_FOUND'], ['bad', 400, 'INVALID_RECORD']]) {
    const failure = await read('works', id);
    assert.equal(failure.status, status);
    assert.equal((await failure.json()).error, error);
  }
});
const catalogFor = id => runtime.dispatchFetch('http://localhost/api/catalog?shape=display-v1&refresh=1', {
  headers:{Prefer:'omit-stage-candidates, work-detail='+id},
});

test('owner detail GET reads fresh private scores between two generation checks, with one extra check to publish a cold catalog',async()=>{
  const workId='recCatalogDetail',videoId='abcdefghijk',memberId='recMember';
  await seed('works',workId,{[F.works.groups]:['recGroup'],[F.works.song]:'Synthetic MV',[F.works.url]:'https://youtu.be/'+videoId});
  await db.prepare('INSERT INTO idol_personal_mv_ratings (id,owner_id,snapshot_id,work_id,video_id,member_id,score,styling_score,revision) VALUES (?,?,?,?,?,?,0,NULL,1)')
    .bind('test-private-score','test-owner',snapshot,workId,videoId,memberId).run();
  async function checkQueries(tables,score,revision){
    const response=await runtime.dispatchFetch('http://localhost/api/catalog?shape=display-v1',{
      headers:{Prefer:'omit-stage-candidates, work-detail='+workId,'X-Test-Queries':'1'},
    });
    assert.equal(response.status,200);
    const queries=JSON.parse(response.headers.get('X-Test-Queries'));
    assert.deepEqual(queries.map(sql=>sql.match(/FROM (idol_[a-z_]+)/i)[1]),tables);
    for(const sql of queries.filter(sql=>sql.includes('FROM idol_storage_control')))assert.match(sql,/JOIN idol_catalog_state/);
    assert.match(queries.find(sql=>sql.includes('FROM idol_personal_mv_ratings')),/owner_id=\? AND snapshot_id=\? AND work_id=\?/);
    const value=await response.json();
    assert.deepEqual(value.scope,{type:'work',workId});
    assert.deepEqual(value.personalMvRatings.entries,[{workId,videoId,memberId,score,stylingScore:null,revision}]);
  }
  const control='idol_storage_control',personal='idol_personal_mv_ratings';
  await checkQueries([control,'idol_native_snapshots','idol_native_fields','idol_native_records',control,personal,control],0,1);
  await db.prepare('UPDATE idol_personal_mv_ratings SET score=8,revision=2 WHERE id=?').bind('test-private-score').run();
  await checkQueries([control,personal,control],8,2);
});

test('opaque owner read failures identify their native operation without retrying or exposing data',async()=>{
  const workId='recOpaqueProbe';
  await seed('works',workId,{[F.works.groups]:['recGroup'],[F.works.song]:'Synthetic probe',[F.works.url]:'https://youtu.be/abcdefghijk'});
  const headers={Prefer:'omit-stage-candidates, work-detail='+workId};
  for(const [point,step] of [
    ['source-generation','source-generation'],['snapshot','snapshot'],['table-schema','table-schema'],
    ['table-rows','table-rows'],['table-decode','table-decode'],['cache-generation','cache-generation'],['response-generation','response-generation'],
    ['personal-ratings',null],['public-control',null],
  ]){
    await db.prepare("UPDATE idol_catalog_state SET generation=generation+1 WHERE user_id='test-owner'").run();
    const response=await runtime.dispatchFetch('http://localhost/api/catalog?shape=display-v1',{
      headers:{...headers,'X-Test-Fault':point,...(point==='public-control'&&{'X-Test-Public':'1'})},
    });
    assert.equal(response.status,502,point);
    assert.equal(response.headers.get('X-Test-Failures'),'1',point);
    assert.equal(response.headers.get('Server-Timing'),null,point);
    const body=await response.json();
    assert.equal(body.error,'REQUEST_FAILED');
    assert.doesNotMatch(JSON.stringify(body),/private-marker|test-owner|recOpaqueProbe/);
    const phase=point==='public-control'?'public-read':point==='personal-ratings'?'member-ratings':'native-read';
    const event={event:'idol_catalog_read_failed',phase,kind:point==='table-decode'?'data':'unknown',status:502,retried:false,cancelled:false};
    if(step)event.nativeStep=step;
    if(step&&point!=='source-generation')event.nativeCache='miss';
    assert.deepEqual(JSON.parse(response.headers.get('X-Test-Events')),[event],point);
  }
  const recovered=await runtime.dispatchFetch('http://localhost/api/catalog?shape=display-v1',{headers});
  assert.equal(recovered.status,200);
  assert.equal(recovered.headers.get('X-Catalog-Access'),'owner');
  assert.deepEqual((await recovered.json()).scope,{type:'work',workId});
  const warm=await runtime.dispatchFetch('http://localhost/api/catalog?shape=display-v1',{headers:{...headers,'X-Test-Fault':'warm-final'}});
  assert.equal(warm.status,502);
  assert.equal(warm.headers.get('X-Test-Failures'),'1');
  assert.deepEqual(JSON.parse(warm.headers.get('X-Test-Events')),[
    {event:'idol_catalog_read_failed',phase:'native-read',kind:'unknown',nativeStep:'response-generation',nativeCache:'hit',status:502,retried:false,cancelled:false},
  ]);
  const publicRead=await runtime.dispatchFetch('http://localhost/api/catalog?shape=display-v1',{
    headers:{...headers,'X-Test-Public':'1','X-Test-Queries':'1'},
  });
  assert.equal(publicRead.status,200);
  assert.equal(publicRead.headers.get('X-Catalog-Access'),'public');
  const publicData=await publicRead.json();
  assert.deepEqual(publicData.scope,{type:'work',workId});
  assert.equal(Object.hasOwn(publicData,'personalMvRatings'),false);
  const publicSql=JSON.parse(publicRead.headers.get('X-Test-Queries'));
  assert.equal(publicSql.some(sql=>sql.includes('idol_personal_mv_ratings')),false);
  assert.equal(publicSql.filter(sql=>sql.includes('SELECT generation FROM idol_catalog_state')).length,2);
});

test('after a request ends during the cold D1 read, the next HTTP request opens the work without a retry', async () => {
  const workId = 'recDepartedRead';
  await seed('works',workId,{[F.works.groups]:['recGroup'],[F.works.song]:'Synthetic work',[F.works.url]:'https://youtu.be/abcdefghijk'});
  for (const access of ['owner','public']) {
    await db.prepare("UPDATE idol_catalog_state SET generation=generation+1 WHERE user_id='test-owner'").run();
    const departed = await runtime.dispatchFetch('http://localhost/test/leave-catalog?shape=display-v1');
    assert.equal(departed.status,204);
    const headers = {Prefer:'omit-stage-candidates, work-detail='+workId,'X-Test-Queries':'1'};
    if (access === 'public') headers['X-Test-Public']='1';
    for (const expectedTableReads of [1,0]) {
      const response = await runtime.dispatchFetch('http://localhost/api/catalog?shape=display-v1',{headers});
      assert.equal(response.status,200,access);
      assert.equal(response.headers.get('X-Catalog-Access'),access);
      assert.equal(response.headers.get('Server-Timing'),null);
      const sql = JSON.parse(response.headers.get('X-Test-Queries'));
      assert.equal(sql.filter(statement=>statement.includes('FROM idol_native_records')).length,expectedTableReads);
      assert.equal(sql.some(statement=>statement.includes('FROM idol_personal_mv_ratings')),access==='owner');
      const data = await response.json();
      assert.deepEqual(data.scope,{type:'work',workId});
      assert.equal(Object.hasOwn(data,'personalMvRatings'),access==='owner');
    }
  }
});

for (const [title, id] of records) {
  test(title + ' reads back the correct work and member after a lost D1 save response', async () => {
    const h = currentDetail(id);
    const group = h.wp.data.groups[0];
    const memberId = 'recTestMember' + id;
    const ratingId = 'recTestRating' + id;
    h.wp.data.members[0].id = memberId;
    h.wp.data.ratings[0].memberIds = [memberId];
    h.wp.data.ratings[0].id = ratingId;
    const workFields = F.works, memberFields = F.ratings;
    await seed('groups', group.id, {[F.groups.name]: group.name});
    await seed('members', memberId, {[F.members.name]: 'Synthetic member', [F.members.groups]: [group.id]});
    await seed('works', id, {
      [workFields.url]: h.wp.work.url, [workFields.score]: 8, [workFields.stageScore]: null,
      [workFields.groups]: [group.id], [workFields.song]: title,
      [workFields.note]: 'test work note', [workFields.watched]: '未观看',
    });
    await seed('ratings', ratingId, {
      [memberFields.works]: [{recordId: id}], [memberFields.members]: [{recordId: memberId}],
      [memberFields.score]: '7', [memberFields.stylingScore]: null, [memberFields.memory]: '', [memberFields.note]: 'test member note',
    });
    // Resolve Worker/D1 reads before inspecting a render; setImmediate alone can finish too early.
    const pendingReads = [];
    h.setReadTransport(url => {
      const request = runtime.dispatchFetch('http://localhost' + url).then(async response =>
        new Response(await response.arrayBuffer(), {status: response.status, headers: response.headers}));
      pendingReads.push(request);
      return request;
    });
    const settleReads = async () => {
      await h.settle();
      await Promise.all(pendingReads);
      await h.settle();
    };
    await settleReads();
    const original = input(h, 'MV 分数');
    const mvVideoId = h.player().props.videoId;
    assert.match(mvVideoId, /^[a-zA-Z0-9_-]{11}$/);
    assert.ok(original, h.txt(h.editor()));
    assert.equal(original.props.value, 8);
    change(input(h, 'MV 分数'), '0');
    await h.settle();
    await turn(h, 'stage');
    change(input(h, '作品整体舞台分'), '9.1');
    await h.settle();
    await turn(h, 'mv');
    assert.equal(input(h, 'MV 分数').props.value, 0);
    assert.equal(posts(h).length, 0);
    let dropReply = true;
    h.setSaveTransport(async ({body}) => {
      const result = await post(body);
      assert.equal(result.status, 200);
      if (dropReply) {
        dropReply = false;
        await result.arrayBuffer();
        throw new TypeError('Synthetic loss after commit');
      }
      return result;
    });
    await h.footer().props.onClick();
    await h.settle();
    assert.equal(h.editor().props['data-dirty'], 'true');
    assert.equal(input(h, 'MV 分数').props.value, 0);
    assert.match(h.txt(h.footer()), /核对上次保存/);
    await h.footer().props.onClick();
    await h.settle();
    assert.equal(posts(h).length, 2);
    assert.equal(posts(h)[0].body, posts(h)[1].body);
    assert.equal(JSON.parse(posts(h)[1].body).mvVideoId, mvVideoId);
    assert.equal(h.editor().props['data-dirty'], undefined);
    assert.equal(h.editor().props['data-navigation-blocked'], undefined);
    assert.match(h.txt(h.editor()), /已保存/);
    const savedWork = await (await read('works', id)).json();
    assert.equal(savedWork.values.score, 0);
    assert.equal(savedWork.values.stageScore, 9.1);
    assert.equal(savedWork.values.note, 'test work note');
    const journals = await db.prepare('SELECT result_json FROM idol_saves WHERE record_id = ?').bind(id).all();
    assert.equal(journals.results.length, 1);
    const receipt = JSON.parse(journals.results[0].result_json);
    assert.equal(receipt.operationId, JSON.parse(posts(h)[0].body).operationId);
    assert.equal(receipt.recordId, id);
    assert.equal(receipt.stageSource.sourceKey, h.wp.work.stage.videoId);

    const card = h.find(h.tree(), n => n.props.id === 'mv-cast-' + ratingId);
    assert.equal(h.find(card, n => n.props.table === 'ratings').props.id, ratingId);
    h.find(h.member(), n => n.type === 'button').props.onClick();
    await settleReads();
    const performance = () => input(h, '表现分', h.member());
    change(performance(), '0');
    await h.settle();
    await turn(h, 'stage');
    let focused = false;
    card.props.ref({querySelector: () => ({scrollIntoView() {}, focus() { focused = true; }})});
    h.find(h.tree(), n => n.type === 'button' && h.txt(n).includes('去保存成员评分')).props.onClick();
    await h.settle();
    assert.equal(focused, true);
    assert.match(String(performance().props.value), /^0(?:\.0)?$/);
    await h.find(h.member(), n => n.type === 'button' && h.txt(n).includes('保存此条记录')).props.onClick();
    await h.settle();
    const memberRequest = JSON.parse(posts(h).at(-1).body);
    assert.equal(memberRequest.recordId, ratingId);
    assert.equal(memberRequest.mvVideoId, mvVideoId);
    assert.equal(h.member().props['data-dirty'], undefined);
    assert.match(h.txt(h.member()), /已保存/);
    const savedRating = await (await read('ratings', ratingId)).json();
    assert.equal(savedRating.values.score, 0);
    assert.equal(savedRating.values.stylingScore, null);
    assert.equal(savedRating.values.note, 'test member note');
    const response = await catalogFor(id);
    assert.equal(response.status,200);
    assert.match(response.headers.get('Preference-Applied'),/work-detail=/);
    const refreshed = await response.json();
    assert.deepEqual(refreshed.scope,{type:'work',workId:id});
    const refreshedWork = refreshed.works.find(work => work.id === id);
    assert.deepEqual(refreshedWork.groupIds, [group.id]);
    assert.equal(refreshedWork.score, 0);
    assert.equal(refreshedWork.stageScore, 9.1);
    const refreshedRating = refreshed.ratings.find(rating => rating.id === ratingId);
    assert.deepEqual(refreshedRating.memberIds, [memberId]);
    assert.deepEqual(refreshedRating.workIds, [id]);
    assert.equal(refreshedRating.score, 0);
    assert.ok(refreshed.members.some(member => member.id === memberId));
    assert.equal(refreshed.personalMvRatings.writable,true);
    change(input(h, 'MV 分数'), '');
    await h.settle();
    await h.footer().props.onClick();
    await h.settle();
    const clearedWork = await (await read('works', id)).json();
    assert.equal(clearedWork.values.score, null);
    assert.equal(clearedWork.values.stageScore, 9.1);
    assert.equal((await (await read('ratings', ratingId)).json()).values.score, 0);
  });
}

test('reviewed editorial MVs import into their own empty records and retain scores after a retried save', async () => {
  const entries = require('../data/reviewed-editorial-work-imports.json');
  const atheart = entries.find(entry => entry.group === 'AtHeart');
  const member = require('../data/atheart-review-editorial.json').members[0];
  const schemaRow = await db.prepare("SELECT fields_json FROM idol_native_fields WHERE snapshot_id=? AND table_key='works'").bind(snapshot).first();
  const fields = JSON.parse(schemaRow.fields_json);
  for (const name of ['name','song','url','groups','videoType','version','releaseDate','officialTitle','channel','source']) {
    fields.push({field_id: F.works[name], field_name: name, type: name === 'groups' ? 18 : name === 'url' ? 15 : 1});
  }
  await db.prepare("UPDATE idol_native_fields SET fields_json=? WHERE snapshot_id=? AND table_key='works'")
    .bind(JSON.stringify(fields), snapshot).run();
  for (const entry of entries) {
    const nearby = 'recExisting' + entry.videoId;
    const groupWorks = entry === atheart ? {link_record_ids:[nearby]} : [nearby];
    await seed('groups', entry.groupId, {[F.groups.name]: entry.group, [F.groups.works]: groupWorks, [F.groups.note]:'isolated original'});
    await seed('works', nearby, {[F.works.groups]:[entry.groupId], [F.works.song]:entry.song, [F.works.score]:7,
      [F.works.url]:'https://www.youtube.com/watch?v=' + (entry === atheart ? 'I5-ZVMQVJsQ' : '6dYelUvJA3A')});
  }
  await seed('members', member.id, {[F.members.name]: member.stageName, [F.members.groups]:[atheart.groupId]});

  const origin = 'http://localhost';
  const path = origin + '/api/manage/works/reviewed';
  const operationId = crypto.randomUUID();
  const apply = (id = operationId, headers = {}, originHeader = origin) => runtime.dispatchFetch(path, {
    method:'POST', headers:{Origin:originHeader, 'Idempotency-Key':id, ...headers},
  });
  const status = await runtime.dispatchFetch(path);
  const before = await status.json();
  assert.equal(status.status, 200, JSON.stringify(before));
  assert.ok(before.works.every(work => !work.present));
  assert.equal((await apply(operationId, {'X-Test-Public':'1'})).status, 401);
  assert.equal((await apply(operationId, {}, 'https://unrelated.invalid')).status, 403);
  assert.equal((await apply('invalid')).status, 400);
  const invalidHeaders = {Origin:origin, 'Idempotency-Key':operationId};
  for (const [suffix, body] of [['?work=unreviewed', undefined], ['', '{}']]) {
    assert.equal((await runtime.dispatchFetch(path+suffix,{method:'POST',headers:invalidHeaders,body})).status,400);
  }

  const conflictId = 'recOtherOwnerVersion';
  await seed('works', conflictId, {[F.works.groups]:[atheart.groupId], [F.works.url]:'https://youtu.be/' + atheart.videoId});
  const duplicate = await apply();
  assert.equal(duplicate.status, 409, JSON.stringify(await duplicate.json()));
  await db.prepare("DELETE FROM idol_native_records WHERE snapshot_id=? AND record_id=?").bind(snapshot, conflictId).run();

  const created = await apply();
  const result = await created.json();
  assert.equal(created.status, 200, JSON.stringify(result));
  assert.deepEqual(result.added, entries.map(entry => entry.workId));
  assert.deepEqual(await (await apply()).json(), result);
  assert.deepEqual((await (await apply(crypto.randomUUID())).json()).added, []);
  const after = await (await runtime.dispatchFetch(path)).json();
  assert.ok(after.works.every(work => work.present));

  for (const entry of entries) {
    const details = await (await read('works', entry.workId)).json();
    assert.equal(details.values.score, null);
    assert.equal(details.values.stageScore, null);
    const current = await (await catalogFor(entry.workId)).json();
    assert.equal(current.works[0].url, 'https://www.youtube.com/watch?v=' + entry.videoId);
    assert.equal(current.works[0].placeholder, null);
    assert.equal(current.works[0].releaseDate, entry.releaseDate ?? '');
    const group = await db.prepare("SELECT fields_json FROM idol_native_records WHERE snapshot_id=? AND record_id=?")
      .bind(snapshot, entry.groupId).first();
    const raw = JSON.parse(group.fields_json);
    assert.equal(raw[F.groups.note], 'isolated original');
    const nearby = 'recExisting' + entry.videoId;
    if (entry === atheart) {
      assert.deepEqual(raw[F.groups.works], {link_record_ids:[nearby, entry.workId]});
    } else {
      assert.equal(raw[F.groups.works].length, 2);
      assert.equal(raw[F.groups.works][0],nearby);
      assert.equal(raw[F.groups.works][1].recordId, entry.workId);
    }

    const body = JSON.stringify({table:'works', recordId:entry.workId, revision:details.revision,
      operationId:crypto.randomUUID(), values:{score:0}});
    const saved = await (await post(body)).json();
    assert.equal(saved.values.score, 0);
    assert.deepEqual(await (await post(body)).json(), saved);
    assert.equal((await (await read('works', entry.workId)).json()).values.score, 0);
    assert.equal((await (await read('works','recExisting'+entry.videoId)).json()).values.score, 7);
  }

  const view = await (await catalogFor(atheart.workId)).json();
  const edit = {workId:atheart.workId, videoId:atheart.videoId, memberId:member.id, scope:view.personalMvRatings.scope,
    operationId:crypto.randomUUID(), revision:0, score:0, stylingScore:8.5};
  const save = body => runtime.dispatchFetch(origin + '/api/personal-mv-ratings', {
    method:'POST', headers:{Origin:origin,'Content-Type':'application/json'}, body:JSON.stringify(body),
  });
  assert.equal((await save({...edit, videoId:'I5-ZVMQVJsQ'})).status, 409);
  const rating = await save(edit);
  assert.equal(rating.status, 200);
  const receipt = await rating.json();
  assert.deepEqual(await (await save(edit)).json(), receipt);
  const reloaded = await (await catalogFor(atheart.workId)).json();
  assert.deepEqual(reloaded.personalMvRatings.entries, [{workId:edit.workId, videoId:edit.videoId,
    memberId:edit.memberId, revision:1, score:0, stylingScore:8.5}]);
  const exported = await (await runtime.dispatchFetch(origin+'/test/native-export')).json();
  assert.deepEqual(exported.tables.works.records.filter(row => result.added.includes(row.recordId))
    .map(row => [row.recordId,row.fields[F.works.score]]).sort(), result.added.map(id=>[id,0]).sort());
  assert.equal(exported.journal.filter(row=>row.id===operationId && row.status==='done').length,1);
  assert.equal(exported.personalMvRatings.filter(row=>row.work_id===edit.workId && row.video_id===edit.videoId &&
    row.member_id===edit.memberId && row.score===0 && row.styling_score===8.5).length,1);
});
