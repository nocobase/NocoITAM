import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';
import { Link } from 'react-router';
import { cn } from 'cn';

import { brandImageSrc } from '#lib/brand-image';
import { useShellConfig } from '#lib/shell-config';
import { NocoItamLogo } from '#components/brand-logo';
import {
  BRAND_MARK_PATH,
  BRAND_MARK_TRANSLATE,
  BRAND_MARK_VIEW_BOX,
} from '#components/brand-mark-geometry';

export interface AppBrandProps {
  readonly compact?: boolean;
  /** Application change (ITAM): a size smaller on a phone (below `sm`), as the header draws it there. */
  readonly small?: boolean;
}

/**
 * The sidebar's brand, linking home: the full logo, or in the collapsed sidebar the square mark, each in its light and
 * dark variant (`client.app.logo`). A logo that fails to load gives way to the application's title, or its initial.
 *
 * Application change (ITAM, 2026-10-19, as NocoCRM's): with no logo configured, the official NocoBase lockup with the
 * application's name, "Noco" heavy and "ITAM" light (components/brand-logo.tsx), in place of the NocoBase logo;
 * collapsed, the mark alone. Both fill with the text colour, so one drawing serves light and dark. The lockup keeps its
 * height and draws smaller where it has less width than it needs, as in a phone's header beside the Demo Mode entry in
 * a long language (2026-11-03).
 */
export function AppBrand(inputProps: AppBrandProps): ReactElement {
  const { t } = useTranslation();
  const { compact = false, small = false } = inputProps;
  const { brand } = useShellConfig();
  const { logo, title } = brand;

  return (
    <Link
      aria-label={t('navigation.brandHome', {
        defaultValue: '{{title}} home',
        title,
      })}
      className='flex min-w-0 items-center text-foreground'
      to='/'
    >
      {!brand.customLogo ? (
        compact ? (
          <svg
            aria-hidden='true'
            className='h-6 w-auto shrink-0'
            fill='currentColor'
            viewBox={BRAND_MARK_VIEW_BOX}
          >
            <path transform={BRAND_MARK_TRANSLATE} d={BRAND_MARK_PATH} />
          </svg>
        ) : (
          <NocoItamLogo
            aria-hidden='true'
            className={`${small ? 'h-4 sm:h-5' : 'h-5'} w-auto max-w-full min-w-0`}
          />
        )
      ) : compact ? (
        <span className='size-9 shrink-0 overflow-hidden'>
          <ThemedLogo
            alt=''
            className='size-full object-contain'
            dark={logo.markDark}
            fallback={
              <span className='flex size-full items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground'>
                {initial(title)}
              </span>
            }
            light={logo.mark}
          />
        </span>
      ) : (
        <span
          className={cn(
            'min-w-0 overflow-hidden',
            small ? 'h-6 sm:h-8' : 'h-8',
          )}
        >
          <ThemedLogo
            alt={title}
            className='h-full w-auto object-contain'
            dark={logo.dark}
            fallback={
              <span className='flex h-full items-center truncate font-heading text-lg font-semibold'>
                {title}
              </span>
            }
            light={logo.light}
          />
        </span>
      )}
    </Link>
  );
}

/**
 * One image per color scheme, switched by the `dark` class so the right one is on screen from the first paint. When
 * the image in use fails to load, `fallback` takes its place.
 */
export function ThemedLogo({
  alt,
  className,
  dark,
  fallback,
  light,
}: {
  readonly alt: string;
  readonly className?: string;
  readonly dark: string;
  readonly fallback: ReactElement;
  readonly light: string;
}): ReactElement {
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());
  const fail = (src: string) => () =>
    setFailed((current) => new Set(current).add(src));
  if (light === dark)
    return failed.has(light) ? (
      fallback
    ) : (
      <img
        alt={alt}
        className={className}
        onError={fail(light)}
        src={brandImageSrc(light)}
      />
    );
  return (
    <>
      {failed.has(light) ? (
        <span className='contents dark:hidden'>{fallback}</span>
      ) : (
        <img
          alt={alt}
          className={cn(className, 'dark:hidden')}
          onError={fail(light)}
          src={brandImageSrc(light)}
        />
      )}
      {failed.has(dark) ? (
        <span className='hidden dark:contents'>{fallback}</span>
      ) : (
        <img
          alt={alt}
          className={cn(className, 'hidden dark:block')}
          onError={fail(dark)}
          src={brandImageSrc(dark)}
        />
      )}
    </>
  );
}

function initial(title: string): string {
  return Array.from(title.trim())[0]?.toUpperCase() ?? '';
}
