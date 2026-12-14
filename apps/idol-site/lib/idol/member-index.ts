import {publicGroupNames} from './public-group-names';
import type {Group,Member} from './types';
import type {BrowseFilters} from './journey';
import {memberChineseName} from './member-display-name';
import {indexNameFields,matchesNameFields,nameSearchQuery} from './name-search';

// Search the reviewed roster spellings from tracer-native-design.json without
// importing the entire artist page or changing the shared profile name.
const tracerNames = new Map([
  ['recvxAPQCFokd7', {stageName:'Heejin', name:'希真'}],
  ['recvxAPQCFRulc', {stageName:'Soeun', name:'昭垠'}],
  ['recvxAPQCFwi0K', {stageName:'Eunbi', name:'恩妃'}],
  ['recvxAPQCFHRQT', {stageName:'Sejeong', name:'世贞'}],
]);

function rosterName(member: Member) {
 const entry = tracerNames.get(member.id);
 return entry && entry.stageName === member.stageName && member.groupIds.includes('rec28ldfRTiDBG')
  ? entry.name : undefined;
}

export function indexMemberNames(members:Member[],groups:Group[]){
 const groupMap=new Map(groups.map(group=>[group.id,group]));
 return members.map(member=>{
  const linked=member.groupIds.flatMap(id=>groupMap.get(id)??[]);
  return {member,groups:linked,fields:indexNameFields([
   member.name,member.cnName,memberChineseName(member),rosterName(member),member.stageName,
   ...linked.flatMap(publicGroupNames),
  ])};
 });
}
export function matchingMembers(index:ReturnType<typeof indexMemberNames>,filters:BrowseFilters):Member[]{
 const query=nameSearchQuery(filters.search);
 return index.filter(({member,groups,fields})=>(filters.group==='all'||member.groupIds.includes(filters.group))
  &&(filters.generation==='all'||groups.some(group=>group.generation===filters.generation))
  &&matchesNameFields(fields,query)).map(row=>row.member);
}
