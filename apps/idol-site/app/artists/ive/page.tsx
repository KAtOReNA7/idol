import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import type {ArtistPageSearchParams} from '@/lib/idol/home-image-preload';
import {ArtistRecognition} from '@/components/artist-recognition';
import SevenArtist from '@/components/seven-redesign/artist';
import {EditorialViewer} from '@/components/editorial-film';
import {editorialViewing} from '@/lib/idol/editorial-viewing';
import '@/components/seven-redesign/artist.css';
import './love-dive.css';

export default async function Page({searchParams}: {searchParams: Promise<ArtistPageSearchParams>}) {
  const initialSearch = artistRequestSearch(await searchParams ?? {});
  // SevenArtist also requires the current card to match this exact upload.
  const film = editorialViewing('ive','ive-stage-heya-music-bank','https://www.youtube.com/watch?v=jeukvabu44Y');
  const readOnly = film ? {
    slug:film.slug, key:film.key, url:film.url, kind:film.kind,
    button:<EditorialViewer film={film} className="sr-cta sr-watch"/>,
  } : undefined;
  return <ArtistRecognition slug="ive"><SevenArtist slug="ive" initialSearch={initialSearch} readOnly={readOnly}/></ArtistRecognition>;
}
