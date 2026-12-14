import WooahEditorial from '@/components/wooah/editorial';
import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import type {ArtistPageSearchParams} from '@/lib/idol/home-image-preload';

export default async function WooahArtistPage({searchParams}: {searchParams: Promise<ArtistPageSearchParams>}) {
  const initialSearch = artistRequestSearch(await searchParams ?? {});
  return <WooahEditorial initialSearch={initialSearch}/>;
}
