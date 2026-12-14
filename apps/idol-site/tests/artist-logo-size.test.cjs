'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const {parse} = require('next/dist/compiled/node-html-parser');
const {registry,renderArtist} = require('./fixtures/current-artist-pages.cjs');

const slots = {
  everglow:['.eg-brand img','.eg-footer img'],
  fromis9:['.f9-footer img'],
  genblue:['.gb-brand img'],
  atheart:['.ah-header .ah-brand img','.ah-footer .ah-brand img'],
  hearts2hearts:['.h2h-brand img','.h2h-masthead h1 img'],
  stayc:['.sc-brand img','.sc-footer-mark img'],
};
for (const [slug,selectors] of Object.entries(slots)) {
  test(slug+' reserves the correct wordmark proportions before the file arrives',async()=>{
    const group=registry.find(g=>g.slug===slug);
    const doc=parse(await renderArtist(group,{},null,{loading:true,canEdit:false}));
    for (const selector of selectors) {
      const img=doc.querySelector(selector);
      assert.ok(img,selector);
      const src=img.getAttribute('src');
      assert.ok(src.startsWith('/artist/'+slug+'/'),src);
      const original=await sharp('public'+src).metadata();
      const w=Number(img.getAttribute('width')),h=Number(img.getAttribute('height'));
      assert.ok(Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0,selector);
      assert.equal(w*original.height,h*original.width,selector+' · '+src);
    }
  });
}
