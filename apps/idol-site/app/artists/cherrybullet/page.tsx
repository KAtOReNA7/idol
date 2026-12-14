import CherryBulletDesign from '@/components/candidate/cherrybullet-design';
import content from '@/data/cherrybullet-artist.json';
import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import type {ArtistPageSearchParams} from '@/lib/idol/home-image-preload';
import './cherrybullet-artist.css';

export default async function CherryBulletArtistPage({searchParams}: {searchParams: Promise<ArtistPageSearchParams>}) {
  const initialSearch = artistRequestSearch(await searchParams ?? {});
  return <CherryBulletDesign content={content} useHomePreviews initialSearch={initialSearch}/>;
}
