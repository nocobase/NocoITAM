import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement, ReactNode } from 'react';
import { ErrorBoundary } from 'react-error-boundary';

import { Button } from '#components/ui/button';
import { cn } from 'cn';

/**
 * Around a chunk loaded after the first page (`lazyChunk`): one that still
 * fails after the one reload shows what happened and a way out where it
 * would have been, instead of unmounting the whole application to a blank
 * page (2026-12-18). `quiet` shows nothing, for a part the page does
 * without, such as the assistant's dock; `floating` stands in for a dialog
 * that could not load, over the page, with `onClose` to dismiss it.
 */
export function ChunkBoundary({
  children,
  variant = 'inline',
  onClose,
}: {
  readonly children: ReactNode;
  readonly variant?: 'fullscreen' | 'inline' | 'floating' | 'quiet';
  readonly onClose?: () => void;
}): ReactElement {
  return (
    <ErrorBoundary
      fallbackRender={() =>
        variant === 'quiet' ? null : (
          <ChunkError variant={variant} onClose={onClose} />
        )
      }
    >
      {children}
    </ErrorBoundary>
  );
}

function ChunkError({
  variant,
  onClose,
}: {
  readonly variant: 'fullscreen' | 'inline' | 'floating';
  readonly onClose?: () => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div
      role='alert'
      className={cn(
        'flex flex-col items-center justify-center gap-3 p-6 text-center',
        variant === 'fullscreen' && 'min-h-svh',
        variant === 'floating' &&
          'fixed inset-x-4 top-24 z-50 mx-auto max-w-md rounded-lg border bg-popover text-popover-foreground shadow-lg',
      )}
    >
      <p className='text-sm font-medium text-foreground'>
        {t('status.pageFailed', { defaultValue: 'Unable to load page' })}
      </p>
      <p className='max-w-sm text-sm text-muted-foreground'>
        {t('status.retryFailedDescription', {
          defaultValue:
            'It still could not be loaded. Reloading the whole page may help; unsaved changes on this page may be lost.',
        })}
      </p>
      <div className='flex gap-2'>
        {onClose ? (
          <Button variant='ghost' onClick={onClose}>
            {t('routeOverlay.close', { defaultValue: 'Close' })}
          </Button>
        ) : null}
        <Button variant='outline' onClick={() => window.location.reload()}>
          {t('status.reloadPage', { defaultValue: 'Reload page' })}
        </Button>
      </div>
    </div>
  );
}
