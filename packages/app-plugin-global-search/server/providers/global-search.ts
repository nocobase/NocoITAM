import {
  ServiceProvider,
  type ServiceContainer,
} from '@nocobase/service-provider';

import { createGlobalSearchRegistry } from '../registry.js';
import { globalSearchToken } from '../tokens.js';

export interface GlobalSearchProviderApplication {
  readonly container: ServiceContainer;
}

/** Holds the groups the application registers from its own providers' `boot`. */
export class GlobalSearchProvider extends ServiceProvider<GlobalSearchProviderApplication> {
  public readonly name: string = '@nocobase/app-plugin-global-search';

  public override register(): void {
    this.app.container.singleton(globalSearchToken, () =>
      createGlobalSearchRegistry(),
    );
  }
}
