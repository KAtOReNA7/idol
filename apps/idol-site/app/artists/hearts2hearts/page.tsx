import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import type {ArtistPageSearchParams} from '@/lib/idol/home-image-preload';
import {ArtistRecognition} from '@/components/artist-recognition';
import Hearts2HeartsArtist from '@/components/hearts2hearts-artist';
import content from '@/data/hearts2hearts-artist.json';
import './hearts2hearts-artist.css';

export default async function Page({searchParams}: {searchParams: Promise<ArtistPageSearchParams>}) {
  const initialSearch = artistRequestSearch(await searchParams ?? {});
  return <ArtistRecognition slug="hearts2hearts"><Hearts2HeartsArtist content={content} initialSearch={initialSearch}/></ArtistRecognition>;
}
