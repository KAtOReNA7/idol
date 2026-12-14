'use strict';

// Only the editor inside the disposable frame sees this replacement for fetch.
// A lost response is simulated AFTER the operation has been recorded.
const clip = {stageVideoId:'AAAAAAAAAAA', sourceKey:'AAAAAAAAAAA@8-96'};
const revision = 'a'.repeat(64);
function fixture(member = false, loseResponse = false) {
  const table = member ? 'ratings' : 'works';
  const id = member ? 'recSyntheticRating' : 'recSyntheticWork';
  const original = member ? {score:0, stylingScore:null, memory:'', note:''}
    : {score:7, stageScore:6, watched:'未观看', note:'原点评'};
  const trace = {reads:0, bodies:[], writes:0, confirmed:0, rejected:0};
  let receipt;
  function reject() {
    trace.rejected++;
    throw Error('仅限本机模拟数据');
  }
  async function fetch(url, init = {}) {
    if (init.method === undefined && url === '/api/records?table=' + table + '&id=' + id) {
      trace.reads++;
      return Response.json({table,recordId:id,mode:'live',pendingSave:null,values:receipt?.values??original,
        revision:receipt?.revision??revision,watchedOptions:member?[]:['未观看','已观看']});
    }
    if (url !== '/api/save' || init.method !== 'POST' || typeof init.body !== 'string') return reject();
    const body = JSON.parse(init.body);
    if (body.table !== table || body.recordId !== id || body.revision !== revision || !/^[a-f0-9-]{36}$/.test(body.operationId) ||
        !body.values || !Object.keys(body.values).every(key => Object.hasOwn(original, key))) return reject();
    trace.bodies.push(init.body);
    if (receipt) {
      if (init.body !== trace.bodies[0]) return reject();
      return Response.json(receipt);
    }
    const stage = Object.hasOwn(body.values,'stageScore');
    if (stage ? body.stageVideoId!==clip.stageVideoId || body.stageSourceKey!==clip.sourceKey
      : 'stageVideoId' in body || 'stageSourceKey' in body) return reject();
    trace.writes++;
    receipt = {saved:true, verified:true, operationId:body.operationId, table, recordId:id, revision:'b'.repeat(64),
      values:{...original,...body.values}, savedAt:new Date().toISOString(),
      ...(stage ? {stageSource:{videoId:body.stageVideoId,sourceKey:body.stageSourceKey,startSeconds:8,endSeconds:96}} : {})};
    if (loseResponse) throw Error('模拟保存后回执中断');
    return Response.json(receipt);
  }
  return {table, id, trace, fetch, onSaved:() => trace.confirmed++};
}

module.exports = {fixture, clip, revision};
