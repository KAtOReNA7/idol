import {sevenDesigns} from './catalog';
import {sevenJournalSlug} from './journal-portrait';
import type {Member} from '@/lib/idol/types';

export {sevenJournalPortrait} from './journal-portrait';

export function sevenJournalContext(member: Pick<Member, 'groupIds' | 'formerGroupIds'>, returnTo?: string | null) {
  const slug = sevenJournalSlug(member, returnTo);
  return slug ? sevenDesigns[slug] : null;
}
