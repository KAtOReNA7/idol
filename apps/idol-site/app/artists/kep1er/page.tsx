import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import type {ArtistPageSearchParams} from '@/lib/idol/home-image-preload';
import Kep1erDesignReview from '@/components/design-review/kep1er-design-review';
import content from '@/data/kep1er-artist.json';

export default async function Kep1erArtistPage({searchParams}: {searchParams: Promise<ArtistPageSearchParams>}) {
  const initialSearch = artistRequestSearch(await searchParams ?? {});
  return <Kep1erDesignReview content={content} basePath="/artists/kep1er" initialSearch={initialSearch}/>;
}
