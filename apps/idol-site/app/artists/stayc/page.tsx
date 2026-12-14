import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import type {ArtistPageSearchParams} from '@/lib/idol/home-image-preload';
import {ArtistRecognition} from '@/components/artist-recognition';
import StaycArtist from '@/components/stayc-artist';
import content from '@/data/stayc-artist.json';
import './stayc-artist.css';

export default async function Page({searchParams}: {searchParams: Promise<ArtistPageSearchParams>}) {
  const initialSearch = artistRequestSearch(await searchParams ?? {});
  return <ArtistRecognition slug="stayc"><StaycArtist content={content} initialSearch={initialSearch}/></ArtistRecognition>;
}
