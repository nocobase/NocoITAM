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
} from './components/global-search-provider.js';
// The provider and the dialog are modules of their own, so an application can
// load the dialog when the box first opens; `./client/components/global-search`
// still exports both.
export {
  GlobalSearchDialog,
  type GlobalSearchDialogProps,
} from './components/global-search-dialog.js';
