import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import python from '../scripts/python-command.cjs';

const read = name => JSON.parse(readFileSync(new URL('../' + name, import.meta.url), 'utf8'));
const tool = (name,args=[],env={}) => spawnSync(process.execPath,['scripts/'+name+'.cjs',...args],{
  cwd:new URL('../',import.meta.url),encoding:'utf8',env:{...process.env,...env},
});

test('verification lints maintained build sources and ignores generated output',async()=>{
  const {ESLint}=await import('eslint');
  const cwd=fileURLToPath(new URL('../',import.meta.url));
  const lint=new ESLint({cwd});
  const reports=await lint.lintFiles(['build']);
  const checked=new Set(reports.map(result=>path.basename(result.filePath)));
  for(const file of [
    'connector-preview-plugin.mjs','connector-preview-worker.mjs','group-information-display.mjs',
    'sites-vite-plugin.ts','sites-worker.ts','work-credit-display.mjs',
  ])assert.ok(checked.has(file),file);
  for(const dir of ['dist','.next','.sites-runtime','.vinext','.wrangler','.personal-insights-tests-a9ZyZ0']){
    assert.equal(await lint.isPathIgnored(dir+'/generated.ts'),true,dir);
  }
  assert.equal(await lint.isPathIgnored('.personal-insights-tests-a9ZyZ0/tests/personal-insights/model.test.js'),true);
  assert.equal(await lint.isPathIgnored('tests/personal-insights/run-tests.mjs'),false);
  assert.equal(await lint.isPathIgnored('tests/personal-insights/model.test.ts'),false);
  const [sample]=await lint.lintText('export const invalid: any = 1;', {filePath:'build/check.ts'});
  assert.ok(sample.messages.some(m=>m.ruleId==='@typescript-eslint/no-explicit-any'&&m.severity===2));
  const steps=read('package.json').scripts.verify.split('&&').map(step=>step.trim());
  assert.ok(steps.includes('npm run lint')&&steps.indexOf('npm run lint')<steps.indexOf('npm run build'));
});

const careerScript = 'scripts/build-member-career-display.py';
const careerOutput = 'data/member-careers/periods.json';
const research = 'research/member-careers/data/';
const interviewId = 'source:c3227224debd4745';

function careerFixture(t) {
  const root = mkdtempSync(path.join(tmpdir(), 'idol-career-build-'));
  t.after(() => rmSync(root, {recursive:true, force:true}));
  const file = name => path.join(root, name);
  const put = (name, data) => {
    mkdirSync(path.dirname(file(name)), {recursive:true});
    writeFileSync(file(name), data);
  };
  for (const name of [careerScript, ...['canonical.json','adoption-ledger.json','source-index.json'].map(f=>research+f)]) {
    put(name, readFileSync(new URL('../'+name, import.meta.url)));
  }
  const run = (...args) => spawnSync(python, ['-B','-O','-X','utf8=0',careerScript,...args], {
    cwd:root, encoding:'utf8', env:{...process.env,PYTHONIOENCODING:'utf-8'},
  });
  return {file, put, run, out:file(careerOutput)};
}

test('career projections are read-only by default and regenerate every reviewed period and source in isolation', t => {
  const {run, out, put} = careerFixture(t);
  const expected = readFileSync(new URL('../'+careerOutput, import.meta.url),'utf8').replaceAll('\r\n','\n');
  for (const args of [[], ['--check'], ['--check','--write'], ['--wri']]) {
    assert.equal(run(...args).status,args.length>1 || args.includes('--wri') ? 2 : 1);
    assert.equal(existsSync(path.dirname(out)),false);
  }
  const built = run('--write');
  assert.equal(built.status,0,built.stderr);
  assert.equal(readFileSync(out,'utf8'),expected);
  const {periods,sources} = JSON.parse(expected);
  assert.deepEqual([periods.length,sources.length],[368,120]);
  const lu = periods.find(p=>p.memberId==='recvxAPQCF66Sl' && p.groupId==='rec28ldfRTiDPs');
  assert.deepEqual([lu.startDate,lu.startPrecision,lu.startDateBasis],[null,null,null]);
  assert.deepEqual(lu.sourceIds,[interviewId]);
  assert.deepEqual(lu.events,[{date:'2025-05-08',precision:'day',label:'UDTT · 以新成员身份接受专访（精确入团日未公开）'}]);
  assert.equal(sources.find(s=>s.sourceId===interviewId).url,
    'https://www.hellokpop.com/interview/udtt-talks-debut-dreams-and-the-making-of-school-rush-in-exclusive-interview/');
  const windows = expected.replaceAll('\n','\r\n');
  put(careerOutput,windows);
  for (const args of [[],['--check'],['--write']]) {
    const result=run(...args);
    assert.equal(result.status,0,result.stderr);
    assert.match(result.stdout,/matched/);
    assert.equal(readFileSync(out,'utf8'),windows);
  }
  put(careerOutput,'{}');
  assert.equal(run('--check').status,1);
  assert.equal(readFileSync(out,'utf8'),'{}');
  assert.equal(run('--write').status,0);
  assert.equal(readFileSync(out,'utf8'),expected);
});

test('a partial ledger, an unreviewed change or a mismatched interview never overwrites the existing projection', t => {
  const {run, out, put} = careerFixture(t);
  put(careerOutput,'unchanged');
  for (const [name,change,reason] of [
    ['adoption-ledger.json', d => d.records.pop(), /inventory/],
    ['canonical.json', d => d.memberPeriods.push(d.memberPeriods[0]), /Duplicate/],
    ['canonical.json', d => {d.memberPeriods[0].startDate = '2030-01-01';}, /Unreviewed/],
    ['source-index.json', (_,article) => {article.publishedAt='2025-04-29';}, /interview/],
    ['source-index.json', (_,article) => {article.url='https://example.invalid/';}, /interview/],
    ['source-index.json', (_,article) => {article.supports=[];}, /interview/],
    ['source-index.json', d => {d.sources=d.sources.filter(s=>s.sourceId!==interviewId);}, /source:c3227224/],
  ]) {
    const input=research+name;
    const doc=read(input);
    change(doc,doc.sources?.find(s=>s.sourceId===interviewId));
    put(input,JSON.stringify(doc));
    const result=run('--write');
    assert.equal(result.status,1,result.stderr);
    assert.match(result.stderr,reason);
    assert.equal(readFileSync(out,'utf8'),'unchanged');
    put(input,readFileSync(new URL('../'+input,import.meta.url)));
  }
});

test('a linked career output directory cannot redirect an explicit regeneration', t => {
  const {file, put, run} = careerFixture(t);
  put('elsewhere/periods.json','untouched');
  mkdirSync(file('data'));
  symlinkSync(file('elsewhere'),file('data/member-careers'),process.platform==='win32'?'junction':'dir');
  const result=run('--write');
  assert.equal(result.status,1);
  assert.match(result.stderr,/linked output/);
  assert.equal(readFileSync(file('elsewhere/periods.json'),'utf8'),'untouched');
});

test('career rebuild keeps concurrent edits and cleans staging files after replacement errors', t => {
  const {file, put, out} = careerFixture(t);
  put(careerOutput,'concurrent edit');
  const fixture = [
    'import runpy, sys',
    'from unittest.mock import patch',
    'update = runpy.run_path(sys.argv[1])["update"]',
    'with patch("pathlib.Path.replace", side_effect=PermissionError("file busy")):',
    '    update(b"new", sys.argv[2].encode())',
  ].join('\n');
  for (const [previous,reason] of [['older version',/changed during regeneration/],['concurrent edit',/file busy/]]) {
    const result=spawnSync(python,['-B','-c',fixture,careerScript,previous],{cwd:file('.'),encoding:'utf8'});
    assert.equal(result.status,1);
    assert.match(result.stderr,reason);
    assert.equal(readFileSync(out,'utf8'),'concurrent edit');
    assert.deepEqual(readdirSync(path.dirname(out)),['periods.json']);
  }
});

test('stage audit checks every group, shared recordings and the corresponding work links',()=>{
  const result=tool('audit-artist-stage-cards');
  assert.equal(result.status,0,result.stderr || result.stdout);
  const rows=JSON.parse(result.stdout);
  assert.deepEqual(rows.map(row=>row.slug),read('data/artist-timeline-registry.json').map(row=>row.slug));
  for(const row of rows){
    assert.ok(!row.wrongTarget&&(!row.stageFilter||row.targets>0),row.slug);
    if(!['aespa','xg'].includes(row.slug))continue;
    const related=read('data/'+row.slug+'-work-directory.json').filter(work=>work.stage);
    assert.equal(row.targets,new Set(related.map(work=>work.stage.key)).size);
    assert.equal(row.directStage,row.targets);
    assert.equal(row.relatedWorks,related.length);
  }
});

test('tripleS style check respects an explicit source, including an invalid one',t=>{
  const temp=mkdtempSync(path.join(tmpdir(),'idol-style-audit-'));
  t.after(()=>rmSync(temp,{recursive:true,force:true}));
  const source=path.join(temp,'sample'),output=path.join(temp,'result');
  const graphics=path.join(source,'visual-v1/graphics');
  mkdirSync(graphics,{recursive:true});
  writeFileSync(path.join(source,'triples.css'),':root{--size:16px}.fixture{font-size:var(--size)}');
  writeFileSync(path.join(source,'triples-visual.css'),'@keyframes pulse{from{opacity:0}to{opacity:1}}.fixture{animation:pulse 1s}');
  for(const file of ['material-screen.svg','registration-corners.svg','sequence-ruler.svg'])
    writeFileSync(path.join(graphics,file),'<svg><!--'+file+'--></svg>');
  const check=(args,envSource=source)=>tool('check-triples-review-styles',[
    '--host','.','--output',output,...args,
  ],{TRIPLES_REVIEW_SOURCE:envSource});
  const missing=path.join(temp,'absent');
  const write=check(['--write','--source',source],missing);
  assert.equal(write.status,0,write.stderr);
  const verified=check(['--check']);
  assert.equal(verified.status,0,verified.stderr);
  assert.deepEqual(JSON.parse(verified.stdout),{...JSON.parse(write.stdout),mode:'check'});
  const absent=check(['--check','--source',missing]);
  assert.equal(absent.status,1);assert.match(absent.stderr,/Missing reviewed source.*absent/);
  const noPath=check(['--check','--source']);
  assert.equal(noPath.status,1);assert.match(noPath.stderr,/Expected a directory after --source/);
});

test('maintenance and integration tools are direct dependencies of the production project', () => {
  const manifest = read('package.json');
  const {packages} = read('package-lock.json');
  for (const name of ['esbuild', 'image-size', 'miniflare', 'sharp']) {
    const declared = manifest.devDependencies[name];
    assert.ok(declared, name + ' must not depend on another tool installing it');
    assert.equal(packages[''].devDependencies[name], declared, name);
    assert.ok(packages['node_modules/' + name]?.version, name + ' is missing from the lockfile');
  }
});

test('portrait maintenance commands load and read original dimensions without editing any files', async () => {
  const {planIdentityBatch} = await import('../scripts/import-mv-identity-batch.mjs');
  const {planIdentityAlternativePromotions} = await import('../scripts/promote-mv-identity-alternatives.mjs');
  const {planIdentityQualityReplacements} = await import('../scripts/replace-mv-identity-quality.mjs');
  for (const plan of [planIdentityBatch, planIdentityAlternativePromotions, planIdentityQualityReplacements]) {
    assert.equal(typeof plan, 'function');
  }
  const {default: sharp} = await import('sharp');
  const {imageSize} = await import('image-size');
  for (const format of ['jpeg', 'png', 'webp']) {
    const bytes = await sharp({create: {width: 12, height: 16, channels: 3, background: '#13416e'}})
      .toFormat(format).toBuffer();
    const {width, height} = imageSize(bytes);
    assert.deepEqual([width, height], [12, 16], format);
  }
  assert.throws(() => imageSize(new Uint8Array(0)));
});

test('the test bundle and local D1 runtime resolve without starting a server', async () => {
  const {build} = await import('esbuild');
  const {Miniflare, convertV4MiniflareOptions} = await import('miniflare');
  assert.equal(typeof Miniflare, 'function');
  assert.equal(typeof convertV4MiniflareOptions, 'function');
  const result = await build({stdin: {contents: 'export const rating: number = 0', loader: 'ts'}, write: false});
  assert.match(result.outputFiles[0].text, /rating\s*=\s*0/);
});
