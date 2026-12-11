// The plugin's public client surface. The default export is the registration factory an application lists in
// its client/plugins.ts.
export { default } from './plugin.js';
export {
  GLOBAL_SEARCH_SHORTCUT,
  GlobalSearchDialog,
  GlobalSearchProvider,
  matchesSearch,
  useGlobalSearch,
  type GlobalSearchAnswerProps,
  type GlobalSearchAsk,
  type GlobalSearchDialogProps,
  type GlobalSearchIcon,
  type GlobalSearchItem,
  type GlobalSearchProviderProps,
  type GlobalSearchRecent,
  type GlobalSearchRecordGroup,
  type GlobalSearchRow,
  type GlobalSearchSource,
  type GlobalSearchState,
} from './components/global-search.js';
