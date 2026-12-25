import { AuditProvider } from '@nocobase/audit/runtime';
import type { Application } from '@nocobase/app-server/application';
import { DatabaseProvider } from '@nocobase/app-server/database';
import { I18nProvider, i18nHttpMiddleware } from '@nocobase/app-server/i18n';
import { CachingProvider } from '@nocobase/app-server/caching';
import { DriveProvider } from '@nocobase/app-server/drive';
import { IdGeneratorProvider } from '@nocobase/app-server/id-generator';
import {
  LoggingProvider,
  requestLoggingMiddleware,
} from '@nocobase/app-server/logging';
import { QueueServiceProvider } from '@nocobase/app-server/queue';
import { RuntimeModulesProvider } from '@nocobase/app-server/runtime-modules';
import { SecretsProvider } from '@nocobase/app-server/secrets';
import { JobExecutorServiceProvider } from '@nocobase/app-server/jobs';
import { MessageBrokerServiceProvider } from '@nocobase/app-server/message-broker';
import {
  SessionProvider,
  sessionHttpMiddleware,
} from '@nocobase/app-server/session';
import { healthCheckApiRoutes } from '@nocobase/app-server/router';
import {
  createAppFromRuntime,
  type AppRuntimeContext,
} from '@nocobase/app-server/runtime';
import { spaRootRoutes } from '@nocobase/app-server/spa';
import { demoEffectsGuard } from '@nocobase/app-plugin-demo-mode/server';

import { itamChangesHttpMiddleware } from './itam-changes.js';
import { securityHeadersHttpMiddleware } from './security-headers.js';

export function createApp(runtime: AppRuntimeContext): Application {
  const app = createAppFromRuntime(runtime);

  app.addServiceProvider(DatabaseProvider);
  app.addServiceProvider(I18nProvider);
  app.addServiceProvider(LoggingProvider);
  app.addServiceProvider(CachingProvider);
  app.addServiceProvider(IdGeneratorProvider);
  app.addServiceProvider(SecretsProvider);
  app.addServiceProvider(SessionProvider);
  app.addServiceProvider(DriveProvider);
  app.addServiceProvider(QueueServiceProvider, {
    nodeEnv: runtime.env.NODE_ENV,
  });
  app.addServiceProvider(JobExecutorServiceProvider, {
    nodeEnv: runtime.env.NODE_ENV,
  });
  app.addServiceProvider(MessageBrokerServiceProvider);
  // Compiles front-end code plugins hold as data, such as approval node pages, against this application's build.
  app.addServiceProvider(RuntimeModulesProvider);
  app.addHttpMiddleware(securityHeadersHttpMiddleware);
  app.addHttpMiddleware(requestLoggingMiddleware);
  app.addHttpMiddleware(sessionHttpMiddleware);
  app.addHttpMiddleware(i18nHttpMiddleware);
  // Application change (ITAM): signals the pages showing live to-dos after
  // every successful ITAM write (`server/itam-changes.ts`).
  app.addHttpMiddleware(itamChangesHttpMiddleware);
  // Application change (ITAM): the plugin's SQL guard cannot stop outbound
  // calls or deferred work. Its request guard owns refusals; ITAM owns scope.
  app.addHttpMiddleware(
    demoEffectsGuard({
      paths: [
        '/api/itam/*',
        '/api/assistant/*',
        '/api/agents/*',
        // Sends mail where a sender is configured, and writes only `verification`,
        // which the SQL guard allows for sign-in.
        '/api/auth/request-password-reset',
        '/api/importExport/imports/*',
        '/api/files/*',
        '/api/itamAttachments/uploadOne',
        '/api/itamAttachments/uploadMany',
        '/api/itamAttachments/deleteOne',
        '/api/mail/*',
        '/api/scheduler/*',
      ],
    }),
  );
  app.addRoutes(healthCheckApiRoutes);
  app.addRuntimeContributions(runtime);
  app.addRoutes(spaRootRoutes);
  app.addServiceProvider(AuditProvider);

  return app;
}
