import {
  defineAppConfig,
  type AppConfigFactory,
} from '@nocobase/app-server/config';

export interface SecurityConfig {
  frameAncestors: string[];
}

function isFrameSource(source: unknown): boolean {
  if (source === 'self' || source === "'self'") return true;
  if (
    typeof source !== 'string' ||
    !/^https?:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(source)
  )
    return false;
  return URL.canParse(source);
}

const security: AppConfigFactory<SecurityConfig> =
  defineAppConfig<SecurityConfig>({
    defaults: { frameAncestors: [] },
    validate({ frameAncestors }, context) {
      if (frameAncestors == null) return;
      if (
        !Array.isArray(frameAncestors) ||
        !frameAncestors.every(isFrameSource)
      )
        context.error(
          'frameAncestors',
          'Use a list of HTTP(S) origins or self.',
        );
    },
  });

export default security;
