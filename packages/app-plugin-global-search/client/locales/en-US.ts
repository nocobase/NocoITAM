import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  label: 'Search',
  placeholder: 'Search records, or jump to a page…',
  searchTab: 'Search',
  askTab: 'Ask AI',
  askPlaceholder: 'Ask in your own words…',
  askAbout: 'Ask AI: {{q}}',
  askHint: 'Ask in your own words; the answer appears here.',
  noResults: 'Nothing matches “{{q}}”',
  recent: 'Recent',
  showAllIn: 'All {{count}} in {{list}}',
  loading: 'Searching…',
  all: 'All',
  filters: 'Show only',
};

/**
 * English is the source of truth for this plugin's locale shape.
 */
export type GlobalSearchResource = LocaleResource<typeof enUS>;

export default enUS;
