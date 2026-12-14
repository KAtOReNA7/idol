import IdleDesign from '@/components/candidate/idle-design';
import content from '@/data/idle-artist.json';
import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import type {ArtistPageSearchParams} from '@/lib/idol/home-image-preload';
import './idle-artist.css';

export default async function IdleArtistPage({searchParams}: {searchParams: Promise<ArtistPageSearchParams>}) {
  const initialSearch = artistRequestSearch(await searchParams ?? {});
  return <IdleDesign content={content} initialSearch={initialSearch}/>;
}
