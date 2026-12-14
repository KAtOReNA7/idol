import registry from '@/data/artist-timeline-registry.json';
import ive from '@/data/ive-artist.json';
import illit from '@/data/illit-artist.json';
import {safeArtistReturn} from '@/lib/idol/artist-navigation';
import type {Member} from '@/lib/idol/types';
import direction from './art-direction.json';
import type {SevenDesign, SevenSlug} from './catalog';

// Keep journal portraits independent of the seven complete film and release catalogs.
const fallback: Record<SevenSlug, SevenDesign['memberVisuals']> = {
  ive: ive.memberVisuals, illit: illit.memberVisuals,
  madein: undefined, qwer: undefined, purplekiss: undefined, triples: undefined, rescene: undefined,
};

export function sevenJournalSlug(member: Pick<Member, 'groupIds' | 'formerGroupIds'>, returnTo?: string | null) {
  const safe = safeArtistReturn(returnTo);
  if (!safe) return null;
  const pathname = new URL(safe, 'https://site.invalid').pathname;
  const group = registry.find(row => row.path === pathname);
  if (!group || !Object.hasOwn(fallback, group.slug)) return null;
  if (!member.groupIds.includes(group.groupId) && !member.formerGroupIds?.includes(group.groupId)) return null;
  return group.slug as SevenSlug;
}

export function sevenJournalPortrait(member: Member, returnTo?: string | null) {
  const slug = sevenJournalSlug(member, returnTo);
  if (!slug) return null;
  const art = (direction as Record<string, {portraits?: SevenDesign['memberVisuals']}>)[slug];
  const named = art?.portraits?.[member.id] ?? art?.portraits?.[member.stageName] ?? fallback[slug]?.[member.stageName];
  return named ? {...named, date: ''} : null;
}
