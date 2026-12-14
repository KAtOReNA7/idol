import GenblueBluecutExperience from '@/components/genblue/bluecut-experience';
import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import type {ArtistPageSearchParams} from '@/lib/idol/home-image-preload';

export default async function Page({searchParams}: {searchParams: Promise<ArtistPageSearchParams>}) {
  const initialSearch = artistRequestSearch(await searchParams ?? {});
  return <GenblueBluecutExperience initialSearch={initialSearch}/>;
}
