import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import type {ArtistPageSearchParams} from '@/lib/idol/home-image-preload';
import {ArtistRecognition} from '@/components/artist-recognition';
import SaymynameArtist from '@/components/saymyname-artist';
import content from '@/data/saymyname-artist.json';
import './saymyname-artist.css';

export default async function Page({searchParams}: {searchParams: Promise<ArtistPageSearchParams>}) {
  const initialSearch = artistRequestSearch(await searchParams ?? {});
  return <ArtistRecognition slug="saymyname"><SaymynameArtist content={content} initialSearch={initialSearch}/></ArtistRecognition>;
}
