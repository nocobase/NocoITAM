// The plugin's public client surface. The default export is the registration factory an application lists in
// its client/plugins.ts.
export { default } from './plugin.js';
export {
  GLOBAL_SEARCH_SHORTCUT,
  GlobalSearchProvider,
  matchesSearch,
  useGlobalSearch,
  type GlobalSearchAnswerProps,
  type GlobalSearchAsk,
  type GlobalSearchIcon,
  type GlobalSearchItem,
  type GlobalSearchProviderProps,
  type GlobalSearchRecent,
  type GlobalSearchRecordGroup,
  type GlobalSearchRow,
  type GlobalSearchSource,
  type GlobalSearchState,
} from './components/global-search.js';
// The dialog is a module of its own, so an application can load it when the
// box first opens (`import('@nocobase/app-plugin-global-search/client/components/global-search-dialog')`).
export {
  GlobalSearchDialog,
  type GlobalSearchDialogProps,
} from './components/global-search-dialog.js';
