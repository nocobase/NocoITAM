import { useAppLocale } from '@nocobase/app-plugin-i18n/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Languages } from 'lucide-react';
import type { ReactElement } from 'react';

import {
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '#components/ui/dropdown-menu';
import { cn } from 'cn';

import { useLocaleChange } from './use-locale-change.js';

/**
 * Application change (ITAM, 2026-10-23): the two Chinese variants are named
 * by script, as Chinese readers look for them, rather than by the region
 * `Intl.DisplayNames` gives (中文（中国） / 中文（台灣）). `@nocobase/i18n`
 * takes no label of its own, so the picker substitutes these.
 */
const LOCALE_LABELS: Readonly<Record<string, string>> = {
  'zh-CN': '中文（简体）',
  'zh-TW': '中文（繁體）',
};

function localeLabel(definition: {
  readonly locale: string;
  readonly label: string;
}): string {
  return LOCALE_LABELS[definition.locale] ?? definition.label;
}

export interface LanguageSwitcherProps {
  readonly className?: string;
}

/** Account-menu language choices; the plugin owns persistence and resource loading. */
export function LanguageSwitcher({
  className,
}: LanguageSwitcherProps): ReactElement | null {
  const { locale, locales, switching } = useAppLocale();
  const { t } = useTranslation();
  const handleLocaleChange = useLocaleChange();

  // With one language there is nothing to choose.
  if (locales.length < 2) return null;

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger
        className={cn('gap-2', className)}
        disabled={switching}
      >
        <Languages aria-hidden='true' className='size-4' />
        <span className='flex-1'>
          {t('actions.language', { defaultValue: 'Language' })}
        </span>
        <span className='text-muted-foreground'>
          {(() => {
            const current = locales.find(
              (definition) => definition.locale === locale,
            );
            return current ? localeLabel(current) : locale;
          })()}
        </span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <DropdownMenuRadioGroup
          value={locale}
          onValueChange={handleLocaleChange}
        >
          {locales.map((definition) => (
            <DropdownMenuRadioItem
              closeOnClick
              key={definition.locale}
              value={definition.locale}
              disabled={switching}
            >
              {localeLabel(definition)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
