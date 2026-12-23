import { defineApprovalsConfig } from '@nocobase/app-plugin-approvals/server';
import { defineAuditConfig, type AuditConfig } from '@nocobase/audit';
import apiKeys from './api-keys.js';
import mailers from './mailers.js';
import {
  defaultAppConfigs,
  type AppConfigFactory,
} from '@nocobase/app-server/config';
import auth from './auth.js';
import authorization from './authorization.js';
import notification from './notification.js';
import push from './push.js';
import secrets from './secrets.js';
import session from './session.js';
import server from './server.js';
import spa from './spa.js';
import logging from './logging.js';
import drive from './drive.js';
import concurrency from './concurrency.js';
import queue from './queue.js';
import messageBroker from './message-broker.js';
import jobs from './jobs.js';
import scheduler from './scheduler.js';
import caching from './caching.js';
import realtime from './realtime.js';
import i18n from './i18n.js';
import client from './client.js';
import app from './app.js';
import api from './api.js';
import security from './security.js';
import database from './database.js';
import snowflake from './snowflake.js';
import users from './users.js';
import ai from './ai.js';
import agents from './agents.js';
import deviceSync from './device-sync.js';
import demoMode from './demo-mode.js';

const audit = defineAuditConfig();

const approvals: ReturnType<typeof defineApprovalsConfig> =
  defineApprovalsConfig();

const defaultConfigs: AppConfigFactory<{
  apiKeys: ReturnType<typeof apiKeys>;
  mailers: ReturnType<typeof mailers>;
  auth: ReturnType<typeof auth>;
  authorization: ReturnType<typeof authorization>;
  notification: ReturnType<typeof notification>;
  push: ReturnType<typeof push>;
  secrets: ReturnType<typeof secrets>;
  session: ReturnType<typeof session>;
  server: ReturnType<typeof server>;
  spa: ReturnType<typeof spa>;
  logging: ReturnType<typeof logging>;
  drive: ReturnType<typeof drive>;
  concurrency: ReturnType<typeof concurrency>;
  queue: ReturnType<typeof queue>;
  messageBroker: ReturnType<typeof messageBroker>;
  jobs: ReturnType<typeof jobs>;
  scheduler: ReturnType<typeof scheduler>;
  caching: ReturnType<typeof caching>;
  realtime: ReturnType<typeof realtime>;
  i18n: ReturnType<typeof i18n>;
  client: ReturnType<typeof client>;
  app: ReturnType<typeof app>;
  api: ReturnType<typeof api>;
  security: ReturnType<typeof security>;
  audit: AuditConfig;
  database: ReturnType<typeof database>;
  snowflake: ReturnType<typeof snowflake>;
  users: ReturnType<typeof users>;
  // Application sections: ITAM's model services, the Agents plugin's and the
  // device management platforms ITAM reads devices from.
  ai: ReturnType<typeof ai>;
  agents: ReturnType<typeof agents>;
  deviceSync: ReturnType<typeof deviceSync>;
  approvals: ReturnType<typeof approvals>;
  demoMode: ReturnType<typeof demoMode>;
}> = defaultAppConfigs({
  apiKeys,
  mailers,
  auth,
  authorization,
  notification,
  push,
  secrets,
  session,
  server,
  spa,
  logging,
  drive,
  concurrency,
  queue,
  messageBroker,
  jobs,
  scheduler,
  caching,
  realtime,
  i18n,
  client,
  app,
  api,
  security,
  audit,
  database,
  snowflake,
  users,
  ai,
  agents,
  deviceSync,
  approvals,
  demoMode,
});

export default defaultConfigs;
