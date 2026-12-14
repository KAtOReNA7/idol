import WeeeklyDesign from '@/components/candidate/weeekly-design';
import content from '@/data/weeekly-artist.json';
import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import type {ArtistPageSearchParams} from '@/lib/idol/home-image-preload';
import './weeekly-artist.css';

export default async function WeeeklyArtistPage({searchParams}: {searchParams: Promise<ArtistPageSearchParams>}) {
  const initialSearch = artistRequestSearch(await searchParams ?? {});
  return <WeeeklyDesign content={content} useHomePreviews initialSearch={initialSearch}/>;
}
