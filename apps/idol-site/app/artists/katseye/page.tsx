import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import type {ArtistPageSearchParams} from '@/lib/idol/home-image-preload';
import KatseyeArtist from '@/components/katseye-artist';
import content from '@/data/katseye-artist.json';
import './katseye-artist.css';

export default async function Page({searchParams}: {searchParams: Promise<ArtistPageSearchParams>}) {
  const initialSearch = artistRequestSearch(await searchParams ?? {});
  return <KatseyeArtist content={content} initialSearch={initialSearch}/>;
}
