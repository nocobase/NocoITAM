import type { Application } from '@nocobase/app-server/application';
import { demoDataToken } from '@nocobase/app-plugin-demo-mode/server/tokens';
import { ServiceProvider } from '@nocobase/service-provider';
import {
  DEMO_LANGUAGES,
  DEMO_STAFF,
  DEMO_TIME_ZONES,
  demoAccountsIn,
  demoServiceToken,
  type DemoLanguage,
} from './itam/demo.js';

/**
 * The demo story as a Demo Mode dataset: the plugin owns its lifecycle,
 * identities and resets, and generates it with the same `generate` an
 * ordinary installation's sample data uses (`itam-sample-data.ts`). The
 * plugin's grouped summary of what `generate` tracks gives the counts, so the
 * dataset defines no `counts`, which would read every tracked record on each
 * status request.
 */
export default class ItamDemoModeProvider extends ServiceProvider<Application> {
  public readonly name = 'itam/demo-mode';

  public override async boot(): Promise<void> {
    const data = this.app.container.resolve(demoDataToken);
    const demo = this.app.container.resolve(demoServiceToken);
    data.register({
      id: 'itam',
      languages: DEMO_LANGUAGES,
      accounts: (language) =>
        demoAccountsIn(language as DemoLanguage).map((account) => ({
          ...account,
          role:
            DEMO_STAFF[language as DemoLanguage].find(
              (spec) => spec.username === account.username,
            )?.position ?? DEMO_STAFF[language as DemoLanguage][2].position,
        })),
      timeZone: (language) =>
        DEMO_TIME_ZONES[language as DemoLanguage] ?? DEMO_TIME_ZONES['en-US'],
      generate: async (context) => {
        await demo.generate(context.actorId, context.language as DemoLanguage, {
          createAccount: (spec) =>
            context.createAccount({
              username: spec.username,
              name: spec.name,
              email: spec.email,
              password: spec.password,
              roleScopes: { app: [spec.permissionSet] },
            }),
          progress: (fraction) => context.progress(fraction),
          track: (collection, id) => context.track(collection, id),
        });
      },
      clear: async (context) => {
        await demo.clear(context.actorId, { allBusiness: true });
      },
    });
  }
}
