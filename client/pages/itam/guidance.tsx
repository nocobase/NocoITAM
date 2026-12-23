import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { MarkdownView } from '#components/markdown-view';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { ConfirmDialog } from '@/components/itam/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  apiErrorBody,
  useDefaultGuidance,
  useItamSettings,
  type ItamSettings,
} from '@/lib/itam/api';
import { isDemoReadOnlyError } from '@/lib/itam/demo-errors';
import { errorMessage } from '@/lib/itam/format';

import { useCanSetUpAi } from './agents/lib.js';
import { useSave } from './settings/use-settings-save.js';

/**
 * 业务指导, under 系统设置 → AI (`/settings/guidance`; on the Agents page until
 * 2026-12-22): what Asset Steward reads at the start of every conversation
 * and every work agent's run — the organisation, its standard equipment, its
 * purchasing and approval rules. It is the `ai.businessNotes` setting, saved
 * on its own. It reads laid out; its Markdown shows only while edited. Left
 * empty, the agents get none, so the shipped text is saved when restored.
 */
export default function GuidancePage(): ReactElement {
  const { t } = useTranslation();
  const settings = useItamSettings();
  if (!settings.data)
    return (
      <PageContainer>
        <PageHeader title={t('guidance.title')} />
        {settings.error ? (
          <p className='text-sm text-destructive'>{settings.error.message}</p>
        ) : (
          <Skeleton className='h-96 w-full rounded-lg' />
        )}
      </PageContainer>
    );
  return <Guidance ai={settings.data.ai} />;
}

function Guidance({ ai }: { readonly ai: ItamSettings['ai'] }): ReactElement {
  const { t } = useTranslation();
  const canEdit = useCanSetUpAi();
  const shipped = useDefaultGuidance(canEdit);
  const save = useSave('ai');
  // What is typed while editing; null while it is read.
  const [draft, setDraft] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const current = ai.businessNotes;
  const store = (businessNotes: string, done: () => void): void =>
    save.mutate(
      { ...ai, businessNotes },
      {
        onSuccess: done,
        // Demo Mode reports its own refusal, so the dialog simply closes.
        onError: (error) => {
          if (isDemoReadOnlyError(error)) setRestoring(false);
        },
      },
    );
  const failure =
    save.error && !restoring && !isDemoReadOnlyError(save.error)
      ? (apiErrorBody(save.error)?.message ?? errorMessage(save.error))
      : undefined;
  return (
    <PageContainer>
      <PageHeader
        title={t('guidance.title')}
        description={t('guidance.description')}
        actions={
          draft !== null ? (
            <>
              <Button
                variant='outline'
                disabled={save.isPending}
                onClick={() => {
                  save.reset();
                  setDraft(null);
                }}
              >
                {t('actions.cancel')}
              </Button>
              <Button
                disabled={save.isPending}
                onClick={() => store(draft, () => setDraft(null))}
              >
                {t(save.isPending ? 'guidance.saving' : 'guidance.save')}
              </Button>
            </>
          ) : canEdit ? (
            <>
              <Button
                variant='outline'
                disabled={
                  save.isPending ||
                  shipped.data === undefined ||
                  current.trim() === shipped.data.trim()
                }
                onClick={() => {
                  // An earlier failure is not this restore's reason.
                  save.reset();
                  setRestoring(true);
                }}
              >
                {t('guidance.restore')}
              </Button>
              <Button
                disabled={save.isPending}
                onClick={() => {
                  save.reset();
                  setDraft(current);
                }}
              >
                {t('actions.edit')}
              </Button>
            </>
          ) : undefined
        }
      />
      {failure ? (
        <p role='alert' className='text-sm text-destructive'>
          {failure}
        </p>
      ) : save.isSuccess && draft === null ? (
        <p role='status' className='rounded-lg bg-primary/10 p-3 text-sm'>
          {t('guidance.saved')}
        </p>
      ) : null}
      {draft === null ? (
        <div className='rounded-lg border bg-card px-6 py-4 text-sm break-words'>
          {current.trim() ? (
            <MarkdownView content={current} />
          ) : (
            <p className='text-muted-foreground'>{t('guidance.empty')}</p>
          )}
        </div>
      ) : (
        <div className='space-y-3'>
          <Textarea
            aria-label={t('guidance.title')}
            autoFocus
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={t('guidance.placeholder')}
            maxLength={20_000}
            // Grows with the text up to most of the screen, then scrolls.
            className='max-h-[70vh] min-h-96 overflow-y-auto bg-card font-mono text-xs leading-relaxed md:text-xs'
          />
          <p className='text-xs text-muted-foreground'>{t('guidance.hint')}</p>
        </div>
      )}
      <ConfirmDialog
        open={restoring}
        onOpenChange={(open) => {
          if (!open) save.reset();
          setRestoring(open);
        }}
        title={t('guidance.restoreTitle')}
        description={t('guidance.restoreHint')}
        confirmLabel={t('guidance.restore')}
        busy={save.isPending}
        error={save.error}
        onConfirm={() => store(shipped.data ?? '', () => setRestoring(false))}
      />
    </PageContainer>
  );
}
