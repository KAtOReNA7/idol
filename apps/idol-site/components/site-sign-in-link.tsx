'use client';
import {useSyncExternalStore,type ReactNode} from 'react';

function signInPath(returnTo:string){
 const safe=returnTo.startsWith('/')&&!returnTo.startsWith('//')?returnTo:'/';
 return `/signin-with-chatgpt?return_to=${encodeURIComponent(safe)}`;
}
function currentSignInPath(){return signInPath(window.location.pathname+window.location.search+window.location.hash);}
function subscribe(listener:()=>void){
 window.addEventListener('popstate',listener);
 window.addEventListener('hashchange',listener);
 return()=>{
  window.removeEventListener('popstate',listener);
  window.removeEventListener('hashchange',listener);
 };
}

/** A native top-level navigation is required by Sites sign-in. */
export function SiteSignInLink({children,returnTo='/',className}:{children:ReactNode;returnTo?:string;className?:string}){
 const href=useSyncExternalStore(subscribe,currentSignInPath,()=>signInPath(returnTo));
 return <a href={href} data-site-sign-in="" suppressHydrationWarning target="_top" className={className} onClick={event=>{event.currentTarget.href=currentSignInPath();}}>{children}</a>;
}
