import { ClientApplication, toasterToken } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import {
  inboxRenderersToken,
  inboxSourcesToken,
} from '@nocobase/app-plugin-notification-in-app/client';
import { ServiceProvider } from '@nocobase/service-provider';

import {
  itamInboxSource,
  itamNoticeRenderer,
} from './components/itam/inbox-notices.js';
import { createToaster } from './lib/toaster.js';

export class DefaultClientServiceProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = 'itam/client';
  private previousDocumentTitle: string | undefined;

  public override register(): void {
    // What plugins and pages report through useToaster() reaches the Toaster in client/react-providers.ts from here.
    this.app.container.instance(toasterToken, createToaster());
  }

  public override boot(): Promise<void> {
    // A notification ITAM sent shows the record it is about in the inbox.
    this.app.container
      .resolve(inboxRenderersToken)
      .register(itamNoticeRenderer);
    this.app.container.resolve(inboxSourcesToken).register(itamInboxSource);
    const configuredTitle = this.app.config.get<unknown>('app.title');
    const title =
      typeof configuredTitle === 'string' && configuredTitle.trim()
        ? configuredTitle.trim()
        : 'NocoITAM';
    this.previousDocumentTitle = document.title;
    document.title = title;
    return Promise.resolve();
  }

  public override shutdown(): Promise<void> {
    if (this.previousDocumentTitle !== undefined) {
      document.title = this.previousDocumentTitle;
    }
    return Promise.resolve();
  }
}

const serviceProviders: readonly ClientServiceProviderConstructor[] = [
  DefaultClientServiceProvider,
];

export default serviceProviders;
