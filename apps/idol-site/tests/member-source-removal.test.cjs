const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
test('member source disclosure and dedicated client/route are absent',()=>{
 const page=fs.readFileSync(path.join(root,'app/page.tsx'),'utf8');
 assert.doesNotMatch(page,/MemberSourceDisclosure|资料来源与核验说明|\/api\/member-source/);
 assert.doesNotMatch(fs.readFileSync(path.join(root,'app/globals.css'),'utf8'),/\.member-source/);
 for(const f of ['app/api/member-source/route.ts','components/member-source-disclosure.tsx','lib/idol/source-links.ts'])assert.equal(fs.existsSync(path.join(root,f)),false,f);
});
test('original member links, personal notes and score editor remain available',()=>{
 const page=fs.readFileSync(path.join(root,'components/catalog/member-detail.tsx'),'utf8');
 const parts=[...page.matchAll(/<MemberCareerFacts member=\{careerMember\} part="(\w+)"\/>/g)].map(m=>m[1]);
 assert.deepEqual(parts,['intro','history','sources']);
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
 const {MemberCareerFacts}=require('./helpers/member-career-loader.cjs');
 const member={id:'synthetic',groupIds:[],profile:'source profile',officialUrl:'https://example.com/member'};
 const rendered=parts.map(part=>renderToStaticMarkup(React.createElement(MemberCareerFacts,{member,part}))).join('');
 assert.equal((rendered.match(/href="https:\/\/example.com\/member"/g)||[]).length,1);
 assert.equal((rendered.match(/source profile/g)||[]).length,1);
 assert.match(rendered,/相关官方页面/);
 assert.match(page,/<Editor table="members" id=\{m\.id\}/);
 assert.match(page,/m\.note/);
});
