import {memberChineseName, memberDisplayName} from '@/lib/idol/member-display-name';
import type {SharedArtistMember} from '@/lib/idol/shared-artist-member';
import {ArtistRosterMemberLink} from './artist-roster-link';
import {ReliableImage} from './reliable-image';

const artistPath = '/artists/xg';
export const xgRosterHref = artistPath + '?section=members';
const tabs = [
  ['概览', artistPath],
  ['成员', xgRosterHref],
  ['作品与舞台', artistPath + '?section=works'],
  ['大事时间轴', artistPath + '?section=updates'],
  ['成绩', artistPath + '?section=records'],
] as const;

export function XgMemberDirectory({members, visuals, sourceUrl}: {
  members: readonly SharedArtistMember[];
  visuals: Record<string, {image: string}>;
  sourceUrl: string;
}) {
  return <div className="xg-member-directory">
    <header className="xg-roster-header">
      <div className="xg-roster-wrap">
        <a className="xg-roster-brand" href={artistPath}>
          <img src="/artist/xg/official-profile-mark.svg" width={54} height={19.125} alt="XG 团体主页"/>
        </a>
        <a className="xg-roster-home" href={artistPath}>团体主页</a>
        <nav aria-label="团体内容">
          {tabs.map(([label, href]) => <a key={href} href={href} aria-current={href===xgRosterHref?'page':undefined}>{label}</a>)}
        </nav>
      </div>
    </header>
    <main className="xg-roster-wrap xg-roster-content" id="artist-content">
      <header>
        <div className="xg-roster-title"><h1>成员名录</h1><p>{members.length} 位成员</p></div>
        <a className="xg-roster-source" href={sourceUrl} target="_blank" rel="noopener noreferrer">
          《THE CORE - 核》个人版封面 · XGALX
        </a>
      </header>
      <ul className="xg-roster-grid">
        {members.map(member => <li key={member.id}>
          <ArtistRosterMemberLink
            className="xg-roster-card"
            href={xgRosterHref + '&member=' + encodeURIComponent(member.id)}
            memberId={member.id}
            anchorId={'member-' + member.id}
            aria-label={memberDisplayName(member) + '的档案'}
          >
            <div className="xg-roster-photo">
              <ReliableImage src={visuals[member.stageName]?.image} width={168} height={168}
                alt={member.stageName + ' · XGALX 个人版封面'} loading="eager"/>
            </div>
            <div className="xg-roster-name">
              <strong>{member.stageName}</strong>
              <span>{memberChineseName(member)}</span>
            </div>
          </ArtistRosterMemberLink>
        </li>)}
      </ul>
    </main>
  </div>;
}
