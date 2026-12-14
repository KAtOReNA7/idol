import type {CatalogView} from './types';

type Row = Record<string,unknown>;
const object = (value:unknown):value is Row =>
  value!==null && typeof value==='object' && !Array.isArray(value);
const ids = (value:unknown) => Array.isArray(value) && value.every(id=>typeof id==='string');
const rows = (value:unknown, check:(row:Row)=>boolean) =>
  Array.isArray(value) && value.every(row=>object(row) && check(row));
const identified = (row:Row) => typeof row.id==='string' && row.id.length>0;
const grouped = (row:Row) => identified(row) && ids(row.groupIds);
const textOrAbsent = (value:unknown) => value==null || typeof value==='string';
// The MV and rating formatters use null for an unrated score. Passing an
// omitted score to them would call toFixed on undefined.
const score = (value:unknown) => value===null || Number.isFinite(value);
const numberOrAbsent = (value:unknown) => value===undefined || score(value);

// Older accounts may have a link but no observed follower count or date.
export function isDisplaySocial(value:unknown):boolean {
  return value==null || rows(value,row=>typeof row.platform==='string' && typeof row.url==='string'
    && textOrAbsent(row.subjectName) && textOrAbsent(row.observedAt)
    && (textOrAbsent(row.countLabel) || Number.isFinite(row.countLabel)));
}

function stageSupplement(value:unknown):boolean {
  return value==null || (object(value)
    && rows(value.alternatives,row=>object(row.version) && typeof row.version.match==='string')
    && (value.watchLeads==null || (Array.isArray(value.watchLeads) && value.watchLeads.every(object))));
}

// Check the relationships used by display pages. Empty arrays are valid, including
// historical members without a current group and works without any ratings.
export function isDisplayCatalog(value:unknown):value is CatalogView {
  if (!object(value)) return false;
  const personal=value.personalMvRatings;
  return rows(value.groups,row=>identified(row) && textOrAbsent(row.name)
      && numberOrAbsent(row.average) && isDisplaySocial(row.social))
    && rows(value.members,row=>grouped(row) && typeof row.stageName==='string'
      && textOrAbsent(row.name) && textOrAbsent(row.cnName) && numberOrAbsent(row.favorite)
      && (row.formerGroupIds==null || ids(row.formerGroupIds)) && isDisplaySocial(row.social))
    && rows(value.works,row=>grouped(row) && typeof row.song==='string' && textOrAbsent(row.name)
      && textOrAbsent(row.releaseDate) && score(row.score)
      // Abbreviated rows may omit both fields. A full row needs an explicit
      // score, even when the video is unavailable and only a past score remains.
      && (score(row.stageScore) || (row.stage===undefined && row.stageScore===undefined))
      && stageSupplement(row.stageSupplement))
    && rows(value.ratings,row=>ids(row.memberIds) && ids(row.workIds) && score(row.score) && score(row.stylingScore))
    && (personal==null || (object(personal) && rows(personal.entries,row=>
      numberOrAbsent(row.score) && numberOrAbsent(row.stylingScore)
      && typeof row.memberId==='string' && typeof row.workId==='string' && typeof row.videoId==='string')));
}
