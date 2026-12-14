import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import type {ArtistPageSearchParams} from '@/lib/idol/home-image-preload';
import {ArtistRecognition} from '@/components/artist-recognition';
import NewJeansDesign from '@/components/candidate/newjeans-design';
import content from '@/data/newjeans-artist.json';
import './newjeans-artist.css';

export default async function NewJeansArtistPage({searchParams}: {searchParams: Promise<ArtistPageSearchParams>}) {
  const initialSearch = artistRequestSearch(await searchParams ?? {});
  return <ArtistRecognition slug="newjeans"><NewJeansDesign content={content} initialSearch={initialSearch}/></ArtistRecognition>;
}
