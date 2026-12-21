import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement, ReactNode } from 'react';

import { AuthSplitLayout } from '#extensions/nocobase-auth-split-layout/auth-split-layout';
import { useShellConfig } from '#lib/shell-config';

import { ThemedLogo } from '../../layouts/components/app-brand.js';

import { ActivityPanel } from './activity-panel.js';
import './auth-page.css';

export interface AuthPageProps {
  readonly title: ReactNode;
  readonly description: ReactNode;
  readonly children: ReactNode;
}

/**
 * The frame every sign-in, sign-up and password page shares: the form on the left, and on wide screens ITAM at work
 * on the right (`ActivityPanel`, 2026-10-16: a joiner's laptop from request to in use, as NocoCRM's sign-in page shows
 * a deal), in place of the template's NocoBase brand panel.
 */
export function AuthPage({
  children,
  description,
  title,
}: AuthPageProps): ReactElement {
  const { t } = useTranslation();
  // The square mark and the title of `client.app`, as in the collapsed sidebar.
  const { brand } = useShellConfig();
  return (
    <AuthSplitLayout
      aside={<ActivityPanel />}
      asideLabel={t('auth.about')}
      className='auth-page'
      description={description}
      // Application change (ITAM, 2026-10-19): the full NocoITAM logo
      // in place of the boxed mark and the title, unless another logo is set
      // (`client.app.logo`), which shows with its title. The image has room
      // above and below its letters, which the margin takes back.
      logo={
        brand.customLogo ? (
          <ThemedLogo
            alt=''
            dark={brand.logo.markDark}
            fallback={<span aria-hidden />}
            light={brand.logo.mark}
          />
        ) : undefined
      }
      name={
        brand.customLogo ? (
          brand.title
        ) : (
          <ThemedLogo
            alt={t('app.title')}
            className='-my-[0.45rem] h-[2.4rem] w-auto'
            dark={brand.logo.dark}
            fallback={<>{brand.title}</>}
            light={brand.logo.light}
          />
        )
      }
      title={title}
    >
      {children}
    </AuthSplitLayout>
  );
}
