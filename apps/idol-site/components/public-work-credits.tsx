'use client';
import type {ReactNode} from 'react';
import type {CatalogView,Work} from '@/lib/idol/types';
import {creditHeading,publicCreditsForMember} from '@/lib/idol/public-work-credits';
import './public-work-credits.css';

// Keep the artist and member directories independent of the work-only portrait and score UI.
export function MemberPublicCredits({memberId,data,onWork,renderLink}:{memberId:string;data:CatalogView;onWork?:(id:string)=>void;renderLink?:(work:Work,label:string)=>ReactNode}){
 const rows=publicCreditsForMember(data,memberId);
 if(!rows.length||!onWork&&!renderLink)return null;
 return <section className="public-work-credits" aria-label="公开作品资料" data-credit-member={memberId} data-member-module="public">
  <h2>公开作品资料</h2>
  <ul>{rows.map(({work,credit})=><li key={work.id}>{renderLink?renderLink(work,(work.song||work.name)+' ↗'):<button type="button" onClick={()=>onWork?.(work.id)}>{work.song||work.name} ↗</button>}<span>{creditHeading(credit)}</span></li>)}</ul>
 </section>;
}
