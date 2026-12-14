// Offline reconciliation of the local /__qa/ runner. Use only the printed
// log and the exact resume address. Never load the URL or echo arbitrary rows.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {checkKey, journeyOptions, journeyPlan, matchesImportedLocation, planSignature, uuid} from '../tests/browser/qa-journeys.mjs';

const fields = ['width', 'mode', 'input', 'run', 'part', 'parts'];
const parameters = new Set([...fields, 'slug', 'exclude', 'resume', 'batch', 'design']);

export function receiptOptions(address) {
  let url;
  try { url = new URL(address); } catch { throw Error('需要复制开始测试后的完整本机地址'); }
  const p = url.searchParams;
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || url.username || url.password ||
      url.pathname !== '/__qa/' || url.hash || !p.get('batch') || p.get('resume') !== '1' ||
      [...p.keys()].some(key => !parameters.has(key) || p.getAll(key).length !== 1) ||
      (p.has('input') && !['pointer','click'].includes(p.get('input')))) {
    throw Error('请使用团页测试的原始恢复链接，保留 resume=1 和 batch 编号');
  }
  try { return journeyOptions(p); } catch { throw Error('测试模式、宽度、分片或批次编号无效'); }
}

function matchesDestination(row, target) {
  if (!target) return row.destination === undefined;
  if (typeof row.destination !== 'string' || !row.destination.startsWith('/?')) return false;
  return row.video === target.video && row.identity === (target.poster ? 'work-poster-and-control' : 'work-and-video') &&
    matchesImportedLocation(target, new URL(row.destination, 'http://127.0.0.1'));
}

function summarizeAttempt(rows, {checks, routes, alternatives}, design) {
  const missing = new Set(checks), expected = new Set(checks);
  const routeKeys = new Map(routes.map(r => [checkKey(r.kind,r.id || r.url,r.url), r]));
  const videos = new Map(alternatives.map(work => [work.id, work.video]));
  const failedChecks = new Set(), repeatedChecks = new Set();
  let failed = 0, unexpected = 0, duplicate = 0;
  const seen = new Set();
  for (const row of rows) {
    const key = checkKey(row.kind, row.id, row.url);
    if (!row.ok) failed++;
    // A route ID may contain colons. Do not accept a concatenated ID in
    // place of the actual page and the corresponding work or member.
    const route = routeKeys.get(key);
    const matches = route
      ? row.kind === route.kind && row.id === (route.id || route.url) && row.url === route.url
      : row.url === undefined && !row.kind.includes(':');
    if (!matches || !expected.has(key) || (row.ok && (
      (row.kind === 'media' && !matchesDestination(row,route?.targetWork)) ||
      (row.kind === 'alternative' && row.video !== videos.get(row.id)) ||
      (row.kind === 'no-stage' && design && (!row.design || typeof row.design !== 'object' || Array.isArray(row.design)))
    ))) { unexpected++; continue; }
    if (!row.ok) failedChecks.add(key);
    if (seen.has(key)) { duplicate++; repeatedChecks.add(key); }
    else missing.delete(key);
    seen.add(key);
  }
  return {rows:rows.length, missing:[...missing], failed, unexpected, duplicate,
    failedChecks:[...failedChecks], repeatedChecks:[...repeatedChecks]};
}

export async function checkReceipts(rows, options, plan) {
  if (!plan.groups.length || !uuid.test(options.batch)) throw Error('没有可核对的团体或批次编号');
  const records = new Map(plan.groups.map(({group}) => [group.slug, new Map()]));
  const signature = await planSignature(options, plan);
  let planMatched;
  let received = 0, expected = 0, accepted = 0, superseded = 0;
  for (const row of rows) {
    if (row.batchId !== options.batch) continue;
    const signed = Object.hasOwn(row, 'planSignature');
    if ((signed && row.planSignature !== signature) || (planMatched !== undefined && planMatched !== signed)) {
      throw Error('回执与原始测试清单不一致，请核对原链接、补录参数和代码版本');
    }
    planMatched = signed;
    const attempts = records.get(row.slug);
    if (!attempts || fields.some(field => row[field] !== options[field]) ||
        typeof row.attemptId !== 'string' || !uuid.test(row.attemptId) ||
        typeof row.ok !== 'boolean' || typeof row.kind !== 'string' || typeof row.id !== 'string' ||
        (row.url !== undefined && typeof row.url !== 'string')) {
      throw Error('回执字段或检查范围不符，请核对原链接、补录参数和代码版本');
    }
    if (!attempts.has(row.attemptId)) attempts.set(row.attemptId, []);
    attempts.get(row.attemptId).push({row, line:++received});
  }
  const groups = plan.groups.map(target => {
    const {group, checks} = target;
    expected += checks.length;
    // A retry replaces an entire group. A partial last retry must not inherit
    // earlier rows. Concurrent attempts interleaved within a group are ambiguous.
    const runs = [...records.get(group.slug).values()];
    const previous = runs.slice(0,-1);
    const interleaved = previous.some(run => run.at(-1).line > runs.at(-1)[0].line);
    const previousOverlap = previous.some((run,i) => i > 0 && previous[i-1].at(-1).line > run[0].line);
    const attempts = runs.map(items => summarizeAttempt(items.map(item => item.row), target, options.design));
    const last = attempts.at(-1);
    const complete = !!last && !interleaved && !last.missing.length &&
      !last.failed && !last.duplicate && !last.unexpected;
    if (complete) accepted += checks.length;
    if (!interleaved) superseded += attempts.slice(0,-1).reduce((total, item) => total + item.rows, 0);
    return {slug:group.slug, expected:checks.length, complete, interleaved, previousOverlap, attempts};
  });
  return {complete:groups.every(g => g.complete), planMatched:!!planMatched, received, expected, accepted, superseded, groups};
}

export function describeReport(report) {
  const {groups, complete, accepted, expected, superseded, received} = report;
  const passed = groups.filter(g => g.complete).length;
  const lines = [
    (complete ? '回执齐全' : '回执待复核') + ' · ' + passed + '/' + groups.length + ' 团 · 完整通过 ' + accepted + '/' + expected + ' 项',
    '本批原始记录 ' + received + ' 条 · 单列旧尝试 ' + superseded + ' 条',
    !received ? '没有收到该批回执，请核对批次编号及文件' : report.planMatched ? '与原始测试清单一致' :
      '旧回执未带原清单标记，仅按所给链接和当前目录核对',
  ];
  for (const group of groups) {
    const state = group.interleaved ? '尝试交错，请新建独立批次重跑' : group.complete ? '齐全' :
      group.attempts.length ? '待复核' : '未收到';
    lines.push(group.slug + ' · ' + state + ' · 应有 ' + group.expected + ' 项');
    if (group.previousOverlap) lines.push('  早先有交错记录，已单列');
    if (group.complete && group.attempts.length === 1) continue;
    group.attempts.forEach((r,i) => {
      lines.push('  第 ' + (i+1) + ' 次 · ' + r.rows + ' 条 · 缺 ' + r.missing.length +
        ' · 失败 ' + r.failed + ' · 重复 ' + r.duplicate + ' · 计划外 ' + r.unexpected);
      for (const [label, keys] of [['失败',r.failedChecks],['重复',r.repeatedChecks],['缺少',r.missing]]) {
        if (!keys.length || (label === '缺少' && i < group.attempts.length - 1)) continue;
        lines.push('  ' + label + ' ' + keys.slice(0,3).join('、') + (keys.length>3 ? ' 等，完整清单见 --json' : ''));
      }
    });
  }
  return lines.join('\n');
}

export function parseLog(text) {
  const rows = [];
  for (const [i,line] of text.replace(/^\uFEFF/,'').split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    try {
      const row = JSON.parse(line);
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw Error();
      rows.push(row);
    } catch { throw Error('第 ' + (i+1) + ' 行不是有效回执，请等待写入完成再核对'); }
  }
  return rows;
}

async function main() {
  const {values, positionals} = parseArgs({
    allowPositionals:true, options:{'reviewed-imports':{type:'boolean'}, json:{type:'boolean'}},
  });
  if (positionals.length !== 2) throw Error('需要 rows.ndjson 路径和完整恢复链接');
  const [file,address] = positionals;
  const options = receiptOptions(address);
  let contents;
  try { contents = readFileSync(file,'utf8'); } catch { throw Error('无法读取指定的本机回执文件'); }
  const rows = parseLog(contents);
  const {default:catalog} = await import('../tests/browser/qa-inventory.cjs');
  const {inventory} = catalog.createJourneyCatalog(values['reviewed-imports']);
  const videos = options.mode === 'alternatives' ? (await import('../tests/fixtures/alternative-viewing.cjs')).default : {};
  const plan = journeyPlan(inventory(options.inventoryMode === 'library'), options, videos);
  const report = await checkReceipts(rows, options, plan);
  console.log(values.json ? JSON.stringify(report,null,2) : describeReport(report));
  if (!report.complete) process.exitCode = 1;
}

if (import.meta.main ?? (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)) main().catch(error => {
  console.error(error.code?.startsWith('ERR_PARSE_ARGS') ? '命令参数无效，请核对运行说明' : error.message);
  process.exitCode = 2;
});
