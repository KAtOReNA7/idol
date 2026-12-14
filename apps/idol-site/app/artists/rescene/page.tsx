import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import type {ArtistPageSearchParams} from '@/lib/idol/home-image-preload';
import {ArtistRecognition} from '@/components/artist-recognition';
import SevenArtist from '@/components/seven-redesign/artist';
import '@/components/seven-redesign/artist.css';

export default async function Page({searchParams}: {searchParams: Promise<ArtistPageSearchParams>}) {
  const initialSearch = artistRequestSearch(await searchParams ?? {});
  return <ArtistRecognition slug="rescene"><SevenArtist slug="rescene" initialSearch={initialSearch}/></ArtistRecognition>;
}
