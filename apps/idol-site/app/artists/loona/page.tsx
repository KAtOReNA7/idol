import {artistRequestSearch} from '@/lib/idol/artist-request-search';
import {ArtistRecognition} from '@/components/artist-recognition';
import Design from '@/components/candidate/loona-design';
import content from '@/data/loona-artist.json';
import {loonaHomeAsset} from '@/lib/idol/loona-home';
import {isPlainArtistHomepage, type ArtistPageSearchParams} from '@/lib/idol/home-image-preload';
import './loona-artist.css';
import './loona-inner.css';

export default async function Page({searchParams}: {searchParams: Promise<ArtistPageSearchParams>}) {
  const query = await searchParams ?? {};
  const initialSearch = artistRequestSearch(query);
 const home = isPlainArtistHomepage(query);
 return <>{home && <link rel="preload" as="image" href={loonaHomeAsset('hero.jpg')} fetchPriority="high" referrerPolicy="no-referrer"/>}<ArtistRecognition slug="loona"><Design content={content} initialSearch={initialSearch}/></ArtistRecognition></>;
}
