import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import type {ArtistPageSearchParams} from '@/lib/idol/home-image-preload';
import UnisDesignReview from '@/components/design-review/unis-design-review';
import content from '@/data/unis-artist.json';
import '@/components/design-review/unis-design-review.css';

export default async function UnisArtistPage({searchParams}: {searchParams: Promise<ArtistPageSearchParams>}) {
  const initialSearch = artistRequestSearch(await searchParams ?? {});
  return <UnisDesignReview content={content} basePath="/artists/unis" initialSearch={initialSearch}/>;
}
