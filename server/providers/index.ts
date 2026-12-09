import NotificationManagementProvider from './notification-management.js';
import SubmissionProvider from './submission.js';
import type { ApplicationServiceProviderConstructor } from '@nocobase/app-server/application';

import ItamProvider from './itam/index.js';
import ItamDemoModeProvider from './itam-demo-mode.js';
import ItamSampleDataProvider from './itam-sample-data.js';
import ItamSchedulesProvider from './itam-schedules.js';
import ItamAgentsProvider from './itam-agents/index.js';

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
  importServiceToken,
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
  NotificationManagementProvider,
  ItamProvider,
  ItamDemoModeProvider,
  ItamSampleDataProvider,
  ItamSchedulesProvider,
  ItamAgentsProvider,
];

export default serviceProviders;
