/* eslint-disable react-refresh/only-export-components -- a module of re-exports: the hook, helpers and shortcut ship with their components */
// The search box as one module: the provider, its hook and shortcut, and the
// dialog. The provider and the dialog live in modules of their own
// (`global-search-provider`, `global-search-dialog`), so an application can
// mount the provider at once and load the dialog when the box first opens;
// this entry keeps every name it has always exported.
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
} from './global-search-provider.js';
export {
  GlobalSearchDialog,
  type GlobalSearchDialogProps,
} from './global-search-dialog.js';
