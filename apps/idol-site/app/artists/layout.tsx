import {artistIndexReturnScript} from '@/components/artist-index-return';
import {ArtistTimelineProduction} from '@/components/artist-timeline-production';
export default function ArtistsLayout({children}:{children:React.ReactNode}) {
  return <>
    <script dangerouslySetInnerHTML={{__html:artistIndexReturnScript}}/>
    <ArtistTimelineProduction>{children}</ArtistTimelineProduction>
  </>;
}
