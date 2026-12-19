// ITAM's own copy for the administration pages of 设置 (client/pages/settings/):
// what it adds to NocoBase 3's prepared Users page (inviting, the pending
// invitations, a password reset, deletion; accounts/), API keys and
// Scheduled tasks, the page grants' titles in the role editor, and the
// titles authorization shows for ITAM's resources. The prepared Users and
// Roles pages and the permission editor read the template's copy instead
// (client/locales/system/settings-*.ts, 2026-10-24). English first, Chinese
// second; `adminIn` picks one.
export const adminWording = {
  common: {
    loading: ['Loading', '加载中'],
    retry: ['Retry', '重试'],
    signInAgain: ['Sign in again', '重新登录'],
    loadFailed: ['Could not load {{what}}.', '无法加载{{what}}。'],
    forbidden: [
      'You do not have access to {{what}}.',
      '你没有权限查看{{what}}。',
    ],
    sessionEnded: ['Your session has ended.', '你的登录已过期。'],
    notFound: [
      'This record does not exist or has been deleted.',
      '记录不存在或已被删除。',
    ],
    backToList: ['Back to the list', '返回列表'],
    cancel: ['Cancel', '取消'],
    save: ['Save', '保存'],
    create: ['Create', '创建'],
    done: ['Done', '完成'],
    actions: ['Actions', '操作'],
    actionsFor: ['Actions for "{{name}}"', '“{{name}}”的操作'],
    refresh: ['Refresh', '刷新'],
    loadMore: ['Load more', '加载更多'],
    copy: ['Copy', '复制'],
    copied: ['Copied', '已复制'],
    failed: ['Something went wrong. Try again.', '操作没有成功，请重试。'],
    network: [
      'The server could not be reached. Check the connection and try again.',
      '无法连接服务器，请检查网络后重试。',
    ],
  },
  users: {
    what: ['the users', '用户'],
    invite: ['Invite users', '邀请用户'],
    managedRole: ['Managed by the application', '由应用管理'],
    actions: {
      password: ['Reset password', '重置密码'],
      delete: ['Delete', '删除'],
    },
    dialogs: {
      passwordTitle: ['Reset password', '重置密码'],
      passwordDescription: [
        'A new password for "{{name}}". Their other sessions stay signed in; sign them out everywhere as well if the old password leaked.',
        '为“{{name}}”设置新密码。对方已登录的会话不受影响；如果旧密码泄露，请同时让对方退出所有登录。',
      ],
      inviteTitle: ['Invite users', '邀请用户'],
      inviteDescription: [
        'Each address gets a link to create an account, valid for seven days.',
        '每个地址会收到一个创建账号的链接，七天内有效。',
      ],
    },
    fields: {
      newPassword: ['New password', '新密码'],
      confirmPassword: ['Confirm password', '确认密码'],
      roles: ['Roles', '角色'],
      emails: ['Email addresses', '邮箱地址'],
    },
    hints: {
      password: ['At least 8 characters.', '至少 8 位。'],
      emails: [
        'One per line, or separated by commas, semicolons or spaces.',
        '每行一个，或用逗号、分号、空格分隔。',
      ],
      rolesDefault: [
        'Every signed-in user also gets the default access, whatever their roles.',
        '无论角色如何，每个登录用户都有默认权限。',
      ],
    },
    errors: {
      name: ['Enter a name', '请输入姓名'],
      emailFormat: ['The email address is invalid', '邮箱格式不正确'],
      username: [
        'A username uses letters, digits, dots, hyphens and underscores',
        '用户名只能包含字母、数字、点、连字符和下划线',
      ],
      password: ['The password needs at least 8 characters', '密码至少 8 位'],
      mismatch: ['The passwords do not match', '两次输入的密码不一致'],
      roles: ['Choose at least one role', '至少选择一个角色'],
      emailTaken: ['This email address is already in use', '这个邮箱已被使用'],
      usernameTaken: ['This username is already in use', '这个用户名已被使用'],
      lastAdministrator: [
        'The last administrator cannot lose the role.',
        '最后一位管理员不能失去这个角色。',
      ],
      self: ['You cannot delete yourself.', '不能删除自己。'],
      holdsRecords: [
        'This user is still responsible for records (as the owner of an asset or an open request, the onboarding owner of a joiner, or the approver of a pending request), so the account can’t be deleted. Hand those over to someone else first, or disable the account instead.',
        '该用户仍负责一些记录（资产或未结单据的负责人、新员工的入职负责人，或待审批请求的审批人），不能删除。请先交接给其他人，或改为停用账号。',
      ],
      personHoldsAssets: [
        'The person linked to this user still holds devices, accessories or licenses, so the account can’t be deleted. Take those back first on the person’s “In their name” tab, or disable the account instead.',
        '与该用户关联的人员名下仍有设备、配件或许可，不能删除。请先在该人员的“归属”页收回，或改为停用账号。',
      ],
      emailsRequired: ['Enter at least one address', '请至少输入一个地址'],
      emailsInvalid: [
        'These addresses are invalid: {{list}}',
        '这些地址无效：{{list}}',
      ],
      emailsTooMany: [
        'Invite at most {{max}} addresses at a time',
        '每次最多邀请 {{max}} 个地址',
      ],
    },
    toasts: {
      password: ['Reset the password of "{{name}}"', '已重置“{{name}}”的密码'],
      deleted: ['Deleted user "{{name}}"', '已删除用户“{{name}}”'],
    },
    confirm: {
      deleteTitle: ['Delete user "{{name}}"?', '删除用户“{{name}}”？'],
      deleteBody: [
        'This cannot be undone. Someone who still answers for records cannot be deleted; disable them instead.',
        '删除后无法恢复。仍是记录负责人的用户不能删除，请改为停用。',
      ],
    },
  },
  invitations: {
    title: ['Pending invitations', '待接受的邀请'],
    description: [
      'Invitations not yet accepted; a link works once, for seven days.',
      '还没有被接受的邀请；每个链接只能用一次，七天内有效。',
    ],
    invitedBy: [
      'Invited by {{name}} · expires {{date}}',
      '邀请人 {{name}} · {{date}} 过期',
    ],
    pending: ['Pending', '待接受'],
    expired: ['Expired', '已过期'],
    resend: ['Resend', '重新发送'],
    copyLink: ['Copy link', '复制链接'],
    revoke: ['Revoke', '撤销'],
    send: ['Send', '发送'],
    sent: ['Invitation sent', '邀请已发送'],
    linkOnly: [
      'Invitation created; copy the link to send it yourself',
      '邀请已创建，请复制链接自行发送',
    ],
    existing: ['Already has an account', '已有账号'],
    resultsTitle: ['Invitations', '邀请结果'],
    revokeTitle: [
      'Revoke the invitation to {{email}}?',
      '撤销给 {{email}} 的邀请？',
    ],
    revokeBody: ['The invitation link stops working.', '邀请链接将失效。'],
    revoked: [
      'Revoked the invitation to {{email}}',
      '已撤销给 {{email}} 的邀请',
    ],
    resent: [
      'Sent the invitation to {{email}} again',
      '已重新发送给 {{email}} 的邀请',
    ],
    resentLink: [
      'A new link was created; copy it to send it yourself',
      '已生成新链接，请复制后自行发送',
    ],
    what: ['the invitations', '邀请'],
  },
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
  permissionCheck: {
    someFields: [
      '{{count}} of {{total}} fields',
      '{{total}} 个字段中的 {{count}} 个',
    ],
    fieldsTitle: ['Fields this user reads', '此用户可读取的字段'],
    noFields: ['No fields', '没有字段'],
  },
  pages: {
    itamSettings: [
      'Settings: General, MDM, Flows, Receiving from delivery notes, Demo data; Business guidance',
      '设置：通用、MDM、流程、按送货单入库、演示数据；业务指导',
    ],
  },
  authz: {
    settings: ['ITAM settings', 'ITAM 设置'],
    settingsActions: { read: ['View', '查看'], update: ['Edit', '编辑'] },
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
