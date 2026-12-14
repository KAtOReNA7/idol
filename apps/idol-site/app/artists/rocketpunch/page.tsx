import Design from '@/components/candidate/rocketpunch-design';
import content from '@/data/rocketpunch-artist.json';
import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import type {ArtistPageSearchParams} from '@/lib/idol/home-image-preload';
import './rocketpunch-artist.css';

export default async function Page({searchParams}: {searchParams: Promise<ArtistPageSearchParams>}) {
  const initialSearch = artistRequestSearch(await searchParams ?? {});
  return <Design content={content} useHomePreviews initialSearch={initialSearch}/>;
}
