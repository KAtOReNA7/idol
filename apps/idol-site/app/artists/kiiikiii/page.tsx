import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import type {ArtistPageSearchParams} from '@/lib/idol/home-image-preload';
import KiiikiiiArtist from '@/components/kiiikiii-artist';
import content from '@/data/kiiikiii-artist.json';
import editions from '@/data/mv-recognition-editions.json';
import './kiiikiii-artist.css';

export default async function Page({searchParams}: {searchParams: Promise<ArtistPageSearchParams>}) {
  const initialSearch = artistRequestSearch(await searchParams ?? {});
  return <KiiikiiiArtist content={content} debutEdition={editions['kiiikiii-uncut-gem-2025']} initialSearch={initialSearch}/>;
}
