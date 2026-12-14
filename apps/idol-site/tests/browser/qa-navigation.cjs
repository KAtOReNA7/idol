'use strict';

// A Back or Forward can request a React server component for the same URL.
// Removing its selectors makes the Worker return HTML and forces a reload.
// Forward only navigation metadata. Never copy cookies or owner identity.
const requestKeys = [
  'rsc', 'next-router-state-tree', 'next-router-prefetch', 'next-router-segment-prefetch', 'next-url',
  'x-vinext-rsc-state-fingerprint', 'x-vinext-rsc-render-mode', 'x-vinext-mounted-slots',
  'x-vinext-mounted-layouts', 'x-vinext-interception-context', 'x-vinext-interception-id', 'x-deployment-id',
];
const responseKeys = [
  'content-type', 'content-encoding', 'cache-control', 'content-length', 'vary',
  'x-vinext-rsc-build-id', 'x-vinext-rsc-compatibility-id', 'x-vinext-rendered-path-and-search',
  'x-vinext-rsc-completion-metadata', 'x-nextjs-deployment-id',
];
const pick = (headers,keys) => Object.fromEntries(keys.filter(key=>typeof headers[key]==='string')
  .map(key=>[key,headers[key]]));
function publicRequestHeaders(headers){
  const base={accept:headers.accept||'*/*'};
  return headers.rsc==='1'?{...base,...pick(headers,requestKeys)}:base;
}
module.exports={publicRequestHeaders,publicResponseHeaders:headers=>pick(headers,responseKeys)};
