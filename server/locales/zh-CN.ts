import type { AppServerResource } from './en-US.js';

const zhCN: AppServerResource = {
  notifications: {
    approvalRequested: '待你审批：{{title}}',
    commentMentioned: '{{actor}} 在 {{title}} 中提到了你',
    commentReplied: '{{actor}} 在 {{title}} 中回复了评论',
    approvalApproved: '已通过：{{title}}',
    approvalRejected: '已驳回：{{title}}',
    approvalBody: '有一条申请在等你的决定',
    approvalNoComment: '审批人没有填写意见',
    auditStarted: '盘点已开始：{{name}}',
    auditStartedBody: '计划截止 {{date}}',
    loanOverdue: '借出逾期：{{deviceNo}}',
    loanOverdueBody: '预计归还日期 {{date}}',
    leaverRecovery: '待回收：{{name}} 的资产',
    leaverRecoveryBody: '其中 {{count}} 项由你负责',
  },
  scheduler: {
    deviceSync: {
      title: '设备同步',
      description:
        '从已连接的 MDM 平台（Intune、Jamf Pro）拉取设备清单，更新设备的 MDM 信息，并按序列号关联台账设备。没有连接平台时不执行任何操作。',
    },
    leavers: {
      title: '人员在职状态更新',
      description:
        '入职日期已到的待入职人员改为在职，离职日期已到的改为已离职。在每日维护之前运行，当天的提醒就能列出离职人员仍持有的资产。',
    },
    daily: {
      title: '资产每日维护',
      description:
        '顺延自动续订订阅的到期日，释放过期预留，更新工作台「需要关注」的提醒。',
    },
    monthly: {
      title: '资产月度折旧',
      description: '按每台设备的折旧方式重新计算账面价值和累计折旧。',
    },
    prune: {
      title: '清理提交回执',
      description: '删除用于防止重复提交的过期回执。',
    },
  },
};

export default zhCN;
