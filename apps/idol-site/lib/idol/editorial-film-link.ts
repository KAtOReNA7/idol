import {artistMvWorkId} from './artist-mv-link';
import {editorialStageWorkId} from './editorial-stage-link';
import {videoId} from './values';

// A public card may arrive before its catalog. Only use its reviewed identity
// during that interval. An empty, failed or conflicting read cannot confirm it.
export function editorialFilmWorkId(
  catalog: Parameters<typeof editorialStageWorkId>[0],
  groupId: string,
  film: Parameters<typeof editorialStageWorkId>[2],
): string | null {
  if (catalog === undefined) return null;
  if (film.kind === 'stage') return editorialStageWorkId(catalog, groupId, film);
  if (film.kind !== 'mv' || film.id !== film.workId+'-mv' || videoId(film.url) !== film.videoId) return null;
  return artistMvWorkId(catalog, groupId, film.url, film.workId);
}
