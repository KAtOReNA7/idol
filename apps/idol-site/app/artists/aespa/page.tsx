import {ArtistRecognition} from '@/components/artist-recognition';
import ExpandedArtist from '@/components/expanded-artist';
import content from '@/data/aespa-artist.json';
import {armageddonReleaseId} from '@/lib/idol/aespa-armageddon';
import {AESPA_ARMAGEDDON_PATH} from '@/lib/idol/artist-navigation';
import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import {sharedArtistMembers} from '@/lib/idol/shared-artist-member';
import type {ArtistPageSearchParams} from '@/lib/idol/home-image-preload';
import '../expanded-artist.css';
import '../expanded-work-directory.css';

export default async function Page({searchParams}:{searchParams:Promise<ArtistPageSearchParams>}) {
  const query=await searchParams ?? {};
  const share=query.section==='works'&&!query.member;
  const memberShare=query.section==='members'||!!query.member;
  const initial=share?(await import('@/data/aespa-work-directory.json')).default:undefined;
  return <ArtistRecognition slug="aespa"><ExpandedArtist slug="aespa" content={content} initialWorks={initial}
    initialRoster={memberShare?sharedArtistMembers(content.groupId):undefined}
    initialSearch={artistRequestSearch(query)} releaseDetailPaths={{[armageddonReleaseId]:AESPA_ARMAGEDDON_PATH}}/></ArtistRecognition>;
}
