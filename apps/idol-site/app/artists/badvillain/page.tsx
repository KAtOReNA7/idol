import Design from '@/components/candidate/badvillain-design';
import content from '@/data/badvillain-artist.json';
import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import type {ArtistPageSearchParams} from '@/lib/idol/home-image-preload';
import './badvillain-artist.css';

export default async function ArtistPage({searchParams}: {searchParams: Promise<ArtistPageSearchParams>}) {
  const initialSearch = artistRequestSearch(await searchParams ?? {});
  return <Design content={content} initialSearch={initialSearch}/>;
}
