import {
  ServiceProvider,
  type ServiceContainer,
} from '@nocobase/service-provider';

import { registerGlobalSearchTool } from '../agent-tool.js';
import { createGlobalSearchRegistry } from '../registry.js';
import { globalSearchToken } from '../tokens.js';

export interface GlobalSearchProviderApplication {
  readonly container: ServiceContainer;
}

/**
 * Holds the groups the application registers from its own providers'
 * `boot`, and gives an agent the same search.
 */
export class GlobalSearchProvider extends ServiceProvider<GlobalSearchProviderApplication> {
  public readonly name: string = '@nocobase/app-plugin-global-search';

  public override register(): void {
    this.app.container.singleton(globalSearchToken, () =>
      createGlobalSearchRegistry(),
    );
  }

  /** Offers the search to the Agents plugin's native conversations, when it is registered. */
  public override async boot(): Promise<void> {
    await registerGlobalSearchTool(this.app.container);
  }
}
