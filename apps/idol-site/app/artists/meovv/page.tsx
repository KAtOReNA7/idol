import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import type {ArtistPageSearchParams} from '@/lib/idol/home-image-preload';
import MeovvDesign from '@/components/candidate/meovv-design';
import content from '@/data/meovv-artist.json';
import './meovv-artist.css';

export default async function Page({searchParams}: {searchParams: Promise<ArtistPageSearchParams>}) {
  const initialSearch = artistRequestSearch(await searchParams ?? {});
  return <MeovvDesign content={content} initialSearch={initialSearch}/>;
}
