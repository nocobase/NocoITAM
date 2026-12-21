// ITAM's own copy for the administration pages: the page grants' titles in the
// role editor, the titles authorization shows for ITAM's resources and the
// notification templates' variables. The users pages are the Users plugin's
// since template 3.0.0-beta.11. English first, Chinese second; `adminIn`
// picks one.
export const adminWording = {
  // How a permission set's 权限 drawer names this application's Collections
  // and their operations: server/providers/itam/authz-resources.ts registers
  // these keys as the titles (`authzTitle`), worded as the pages word the
  // actions. Every Collection and operation needs one —
  // tests/logic/authz-titles.test.ts checks it.
  // The page grant the role editor names that no menu entry of its own
  // titles (client/pages/settings/page-permission-titles.ts): ITAM's settings
  // tabs and the business guidance page, which check the one grant.
  // What the permission check (System settings → Roles & permissions →
  // Permission check, client/pages/settings/permission-check/) adds to the
  // plugin's: the fields a field-limited read reaches.
  pages: {
    itamSettings: [
      'Settings: General, MDM, Flows, Receiving from delivery notes, Demo data; Business guidance',
      '设置：通用、MDM、流程、按送货单入库、演示数据；业务指导',
    ],
  },
  authz: {
    collections: {
      manufacturers: ['Manufacturers', '制造商'],
      vendors: ['Vendors', '供应商'],
      categories: ['Categories', '分类'],
      models: ['Models', '型号'],
      softwareProducts: ['Software products', '软件产品'],
      locations: ['Locations', '位置'],
      departments: ['Departments', '部门'],
      onboardingKits: ['Onboarding kits', '入职配置'],
      people: ['People', '人员'],
      devices: ['Devices', '设备'],
      stockItems: ['Stock items', '库存物品'],
      entitlements: ['Entitlements', '授权'],
      purchaseOrders: ['Purchase orders', '采购单'],
      approvals: ['Approvals', '审批'],
      attachmentLinks: ['Attachments', '附件'],
      repairs: ['Repairs', '维修单'],
      auditTasks: ['Audit tasks', '盘点任务'],
      disposals: ['Disposals', '报废单'],
      purchaseOrderLines: ['Purchase order lines', '采购明细'],
      purchaseReceipts: ['Purchase receipts', '到货记录'],
      stockHoldings: ['Stock holdings', '库存持有'],
      stockMovements: ['Stock movements', '库存流水'],
      entitlementSeats: ['Entitlement seats', '授权席位'],
      auditItems: ['Audit items', '盘点明细'],
      disposalDevices: ['Disposal devices', '报废清单'],
      historyEvents: ['History', '历史'],
      changeLogs: ['Change logs', '变更记录'],
      allocations: ['Allocations', '分配记录'],
      reminders: ['Reminders', '提醒'],
    },
    operations: {
      people: { markLeft: ['Mark as left', '标记离职'] },
      devices: {
        assign: ['Assign', '分配'],
        return: ['Return', '归还'],
        transfer: ['Transfer', '调拨'],
        loan: ['Loan', '借出'],
        // Cancelling a reservation is the same grant.
        reserve: ['Reserve', '预留'],
        correctStatus: ['Correct status', '修正状态'],
        export: ['Export', '导出'],
      },
      stockItems: {
        // Taking back (and uninstalling) is the same grant.
        issue: ['Issue and take back', '发放与收回'],
        stockIn: ['Stock in', '入库'],
        export: ['Export', '导出'],
      },
      entitlements: {
        // Reclaiming a seat and setting a seat's key are the same grant.
        assignSeat: ['Assign and reclaim seats', '分配和回收席位'],
        viewKey: ['Show key', '查看密钥'],
        export: ['Export', '导出'],
      },
      purchaseOrders: {
        // Withdrawing is the same grant.
        submit: ['Submit for approval', '提交审批'],
        approve: ['Approve or reject', '审批'],
        order: ['Mark as ordered', '标记已下单'],
        receive: ['Receive', '到货入库'],
        export: ['Export', '导出'],
      },
      approvals: { decide: ['Approve or reject', '审批'] },
      repairs: { complete: ['Complete repair', '完成维修'] },
      auditTasks: {
        start: ['Start audit', '开始盘点'],
        // Registering a device found off the books is the same grant.
        count: ['Record count results', '登记盘点结果'],
        finish: ['Finish count', '完成盘点'],
        resolve: ['Resolve differences', '处理差异'],
        cancel: ['Cancel count', '取消盘点'],
        export: ['Export', '导出'],
      },
      disposals: {
        submit: ['Submit for approval', '提交审批'],
        approve: ['Approve or reject', '审批'],
        execute: ['Execute disposal', '执行报废'],
        export: ['Export', '导出'],
      },
    },
  },
  // ITAM's notifications as the Notification plugin's pages show them: the
  // category, name, trigger, recipients, rule and variables of each, which
  // server/providers/itam/notification-templates.ts registers by these keys
  // (`admin.notificationTemplates.*`, the English there the fallback).
  notificationTemplates: {
    categories: {
      devices: ['Devices', '设备'],
      people: ['People', '人员'],
      comments: ['Comments', '评论'],
    },
    itamLanguage: [
      "In the application's default language, whatever the recipient's interface language; a comment's own words appear as written.",
      '使用应用的默认语言，不随收件人的界面语言变化；评论原话按原样显示。',
    ],
    items: {
      loanOverdue: {
        name: ['Loan overdue', '借出逾期'],
        trigger: [
          'The nightly check finds a device on loan past its expected return date.',
          '每晚的检查发现借出的设备已过预计归还日期。',
        ],
        recipients: ["The device's owner.", '设备负责人。'],
        rule: [
          'Once per device and expected return date; a loan that stays overdue is not announced again.',
          '同一设备、同一预计归还日期只通知一次，持续逾期不会重复提醒。',
        ],
        variables: {
          deviceNo: ["The device's number.", '设备编号。'],
          date: ['The expected return date.', '预计归还日期。'],
        },
      },
      leaverRecovery: {
        name: ['Leaver recovery', '离职回收'],
        trigger: [
          'The nightly job prepares the recovery for a person marked as left who still holds devices, stock or seats.',
          '每晚的任务为已标记离职、仍持有设备、库存或授权席位的人员准备回收。',
        ],
        recipients: [
          'Each owner of some of those holdings, told only their own share.',
          '这些资产的各位负责人，每人只收到自己负责的部分。',
        ],
        rule: [
          'Once per leaver and owner.',
          '同一离职人员、同一负责人只通知一次。',
        ],
        variables: {
          name: ["The leaver's name.", '离职人员姓名。'],
          count: [
            "How many of their holdings are the recipient's to settle.",
            '其中由收件人负责处理的数量。',
          ],
        },
      },
      commentMentioned: {
        name: ['Mentioned in a comment', '评论中提到你'],
        trigger: [
          'A comment on a record @-mentions a colleague.',
          '记录上的评论 @ 了同事。',
        ],
        recipients: ['Each colleague mentioned.', '被 @ 到的同事。'],
        rule: ['Once per comment and person.', '同一条评论，每人只通知一次。'],
        variables: {
          actor: ["The comment's author.", '评论人。'],
          title: ['The record commented on.', '被评论的记录。'],
          text: [
            "The comment, shortened, in its author's own words.",
            '评论内容（截短），保留评论人的原话。',
          ],
        },
      },
      commentReplied: {
        name: ['Reply in a comment thread', '评论有新回复'],
        trigger: [
          'Someone comments on a record others have commented on.',
          '有人在别人评论过的记录上发表了评论。',
        ],
        recipients: [
          'Everyone who has written in the thread; those the comment @-mentions are told of the mention instead.',
          '参与过该讨论的人；评论里被 @ 到的人改为收到“评论中提到你”。',
        ],
        rule: ['Once per comment and person.', '同一条评论，每人只通知一次。'],
        variables: {
          actor: ["The comment's author.", '评论人。'],
          title: ['The record commented on.', '被评论的记录。'],
          text: [
            "The comment, shortened, in its author's own words.",
            '评论内容（截短），保留评论人的原话。',
          ],
        },
      },
    },
  },
} as const;

type Wording = { readonly [key: string]: Wording | readonly [string, string] };
/** The settings pages' copy in one language, the shape a locale file's `admin` takes. */
export type AdminResource = Picked<typeof adminWording>;

type Picked<T> = {
  -readonly [K in keyof T]: T[K] extends readonly [string, string]
    ? string
    : Picked<T[K]>;
};

/** The wording in one language: 0 English, 1 Chinese. */
export function adminIn<T extends Wording>(tree: T, index: 0 | 1): Picked<T> {
  return Object.fromEntries(
    Object.entries(tree).map(([key, value]) => [
      key,
      Array.isArray(value)
        ? (value as readonly [string, string])[index]
        : adminIn(value as Wording, index),
    ]),
  ) as Picked<T>;
}
