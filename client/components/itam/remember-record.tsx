import { useRememberRecord } from '@/lib/itam/search';

/**
 * Notes the record page the reader is on as opened lately, for the global
 * search. Its own chunk (2026-12-19): the search's page table and the
 * record titles it reads load on a record's page, not with every page.
 */
export default function RememberRecord({ to }: { readonly to: string }): null {
  useRememberRecord(to);
  return null;
}
