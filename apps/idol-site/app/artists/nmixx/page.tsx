import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import type {ArtistPageSearchParams} from '@/lib/idol/home-image-preload';
import NmixxArtist from '@/components/nmixx-artist';
import content from '@/data/nmixx-artist.json';
import editions from '@/data/mv-recognition-editions.json';
import './nmixx-artist.css';

export default async function Page({searchParams}: {searchParams: Promise<ArtistPageSearchParams>}) {
  const initialSearch = artistRequestSearch(await searchParams ?? {});
  return <NmixxArtist content={content} portraitEditions={[editions['nmixx-admare-mix-202202'],editions['roller-coaster-2023']]} initialSearch={initialSearch}/>;
}
