import ConversationSharingProvider from './conversation-sharing.js';
import SubmissionProvider from './submission.js';
import type { ApplicationServiceProviderConstructor } from '@nocobase/app-server/application';

import ItamProvider from './itam/index.js';
import ItamDemoModeProvider from './itam-demo-mode.js';
import ItamSampleDataProvider from './itam-sample-data.js';
import ItamSchedulesProvider from './itam-schedules.js';
import ItamAgentsProvider from './itam-agents/index.js';
import TestDataProvider from '../test-data/provider.js';

export {
  approvalServiceToken,
  deviceServiceToken,
  deviceConnectionsServiceToken,
  deviceSyncServiceToken,
  deviceReviewServiceToken,
  attachmentServiceToken,
  auditServiceToken,
  commentServiceToken,
  disposalServiceToken,
  repairServiceToken,
  demoServiceToken,
  historyServiceToken,
  maintenanceServiceToken,
  procurementServiceToken,
  documentReaderToken,
  receiptRunServiceToken,
  reportServiceToken,
  entitlementServiceToken,
  stockServiceToken,
  masterDataServiceToken,
  numberingServiceToken,
  settingsServiceToken,
  workbenchServiceToken,
} from './itam/index.js';

const serviceProviders: readonly ApplicationServiceProviderConstructor[] = [
  SubmissionProvider,
  ConversationSharingProvider,
  // Not the template's CliActionGateProvider (2.0.0-beta.13): the Agents
  // plugin keeps one gate, ITAM's, which adds the template's actions
  // (itam-agents/gate.ts, `heldCliActions`).
  ItamProvider,
  ItamDemoModeProvider,
  ItamSampleDataProvider,
  ItamSchedulesProvider,
  ItamAgentsProvider,
  // Application change (ITAM, 2026-12-17): the quality test dataset, built
  // only when an isolated test instance sets APP_TEST_DATA (server/test-data/).
  TestDataProvider,
];

export default serviceProviders;
