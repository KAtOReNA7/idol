'use strict';

const load = require('./public-artist-loader.cjs');

// The VM provides only transport and timer fakes. Exercise the production
// response guard, just as the browser does.
module.exports = function catalogReadDependency(name) {
  if (name==='./catalog-shape' || name==='@/lib/idol/catalog-shape') return load('lib/idol/catalog-shape.ts');
  throw Error('Unexpected catalog reader dependency: ' + name);
};
