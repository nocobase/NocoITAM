import {
  ServiceProvider,
  type ServiceContainer,
} from '@nocobase/service-provider';

import { createImportExportRegistry } from '../registry.js';
import { importExportToken } from '../tokens.js';

export interface ImportExportProviderApplication {
  readonly container: ServiceContainer;
}

/** Holds the collections the application registers from its own providers' `boot`. */
export class ImportExportProvider extends ServiceProvider<ImportExportProviderApplication> {
  public readonly name: string = '@nocobase/app-plugin-import-export';

  public override register(): void {
    this.app.container.singleton(importExportToken, () =>
      createImportExportRegistry(),
    );
  }
}
