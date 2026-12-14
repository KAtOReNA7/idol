import test from 'node:test';
import assert from 'node:assert/strict';
import {selectLink, failures, run} from './browser/artist-work-return.mjs';

const page='/artists/newjeans?section=works';
const mv='/?view=works&work=recvxyOz5X4MBp&returnTo='+encodeURIComponent(page);
const stage=mv+'&video=stage';

test('artist return samples prefer the second card with exactly the same link',()=>{
  const row=selectLink(page,[{href:mv,marked:true},{href:stage},{href:mv,marked:true},{href:mv+'&video=mv'}]);
  assert.deepEqual(row,{href:mv,marked:true,work:'recvxyOz5X4MBp',stage:false,index:1,matches:2,total:4});
  assert.equal(selectLink(page,[{href:mv},{href:stage}],true).href,stage);
  assert.equal(selectLink(page,[{href:stage}]).stage,true);
  assert.equal(selectLink(page,[{href:mv}],true),undefined);
});

test('artist return samples exclude unrelated pages, downloads, reserved and ambiguous destinations',()=>{
  const links=[
    {href:mv,download:true},{href:mv,target:'_blank'},
    ...[mv.replace('recvxyOz5X4MBp','rec28ldfRTrLku'),mv.replace('newjeans','ive'),
      mv.replace('view=works','view=members'),mv.replace('work=rec','work='),
      mv+'&work=recOther',mv+'&view=works',mv+'&returnTo='+encodeURIComponent(page),
      stage+'&video=mv',mv+'&video=audio','https://example.org'+mv].map(href=>({href})),
  ];
  assert.equal(selectLink(page,links),undefined);
  assert.equal(selectLink(page,[...links,{href:mv}]).total,1);
});

test('scroll, card position, focus and the exact caller are checked independently',()=>{
  const before={href:mv,index:1,scroll:412,top:207,focused:true,inView:true};
  assert.deepEqual(failures(before,{...before,scroll:416,top:203}),[]);
  assert.deepEqual(failures(before,{...before,index:0}),['原链接或次序改变']);
  assert.deepEqual(failures(before,{...before,href:stage}),['原链接或次序改变']);
  assert.deepEqual(failures(before,{...before,top:202,scroll:417,focused:false,inView:false}),
    ['焦点离开原链接','返回后原链接不在视口','页面滚动位置改变','原链接位置改变']);
});

test('artist return batches reject a public site or an out-of-scope route before opening a tab',async()=>{
  const local={origin:'http://127.0.0.1:8873',slugs:['newjeans']};
  await assert.rejects(run(null,null,{...local,origin:'https://example.org'}),/本机匿名/);
  await assert.rejects(run(null,null,{...local,paths:['?section=members']}),/只支持团体首页和作品目录/);
  await assert.rejects(run(null,null,{...local,slugs:['missing']}),/检查范围无效/);
});
