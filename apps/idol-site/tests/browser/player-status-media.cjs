'use strict';
// JSX runtime used for WorkVideoPlayer only. Leave its code, props, event
// handlers, DOM and provider checks intact. The final <img> and <iframe>
// network destinations never point outside this read-only loopback origin.
const runtime=require('react/jsx-runtime');
const destinations=[];
function isolate(type,props){
  if(!['img','iframe'].includes(type)||!props.src)return props;
  const original=props.src;
  let id=destinations.indexOf(original);
  if(id<0)id=destinations.push(original)-1;
  const path=type==='img'?'/__player/broken.jpg':'/__player/blank';
  return {...props,src:path+'?id='+id};
}
const wrap=render=>(type,props,key)=>render(type,isolate(type,props),key);
function sourceFor(node){
  return destinations[Number(new URL(node.src).searchParams.get('id'))];
}
module.exports={jsx:wrap(runtime.jsx),jsxs:wrap(runtime.jsxs),Fragment:runtime.Fragment,isolate,sourceFor};
