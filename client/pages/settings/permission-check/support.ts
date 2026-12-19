// What the permission check (./content.tsx) needs from the Authorization plugin that the plugin does not export:
// copied from @nocobase/app-plugin-authorization@1.0.0-beta.46 (client/settings/localized-text.ts, data-rule-kinds.ts
// and the `DataRule` type of default-access-model.ts), only the parts the check uses. ./feedback.tsx holds its
// shared.tsx components.
import type { LocalizedText } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';

/** Translates a title that names its own namespace, or the plugin's when it names none. */
export function useLocalizedText(): (value: LocalizedText) => string {
  const { t } = useTranslation('@nocobase/app-plugin-authorization');
  return (value) =>
    typeof value === 'string'
      ? value
      : t(value.key, {
          ns: value.ns,
          defaultValue: value.defaultValue ?? value.key,
        });
}

/** A kind of data rule: a rule plugin's `/api/authorization/<path>` surface. */
export interface DataRuleKind {
  /** The rule tab's key and the `?rule=` value, such as `sharing-rules`. */
  readonly key: string;
  /** The route prefix under `/api/authorization`, such as `sharingRules`. */
  readonly path: string;
  /** The locale block under `settings.` holding this kind's own texts. */
  readonly texts: 'defaultAccess' | 'sharingRules' | 'restrictionRules';
  /** The rule names the people it applies to. */
  readonly subjects: boolean;
}

export const RULE_KINDS: readonly DataRuleKind[] = [
  {
    key: 'default-access',
    path: 'defaultAccess',
    texts: 'defaultAccess',
    subjects: false,
  },
  {
    key: 'sharing-rules',
    path: 'sharingRules',
    texts: 'sharingRules',
    subjects: true,
  },
  {
    key: 'restriction-rules',
    path: 'restrictionRules',
    texts: 'restrictionRules',
    subjects: true,
  },
];

/** A data rule of any kind, as far as the check reads one. */
export interface DataRule {
  readonly key: string;
  readonly resource: { readonly type: string; readonly id: string };
  readonly actions: readonly { readonly action: string }[];
  readonly title?: string | { readonly key: string; readonly ns: string };
  readonly subjects?: readonly { readonly type: string; readonly id: string }[];
}
