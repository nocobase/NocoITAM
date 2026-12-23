import type { AppServerResource } from './en-US.js';

const zhTW: AppServerResource = {
  notifications: {
    approvalRequested: '待你簽核：{{title}}',
    commentMentioned: '{{actor}} 在 {{title}} 中提及了你',
    commentReplied: '{{actor}} 在 {{title}} 中回覆了留言',
    approvalApproved: '已核准：{{title}}',
    approvalRejected: '已駁回：{{title}}',
    approvalBody: '有一份申請在等你決定',
    approvalNoComment: '簽核人沒有填寫意見',
    auditStarted: '盤點已開始：{{name}}',
    auditStartedBody: '預計截止 {{date}}',
    loanOverdue: '借出逾期：{{deviceNo}}',
    loanOverdueBody: '預計歸還日期 {{date}}',
    leaverRecovery: '待收回：{{name}} 的資產',
    leaverRecoveryBody: '其中 {{count}} 項由你處理',
  },
  scheduler: {
    deviceSync: {
      title: '裝置同步',
      description:
        '從已連接的 MDM 平台（Intune、Jamf Pro）取得裝置清單，更新裝置的 MDM 資訊，並依序號關聯台帳裝置。未連接平台時不執行任何操作。',
    },
    leavers: {
      title: '人員在職狀態更新',
      description:
        '到職日期已到的待到職人員改為在職，離職日期已到的改為已離職。在每日維護之前執行，當天的提醒就能列出離職人員仍持有的資產。',
    },
    daily: {
      title: '資產每日維護',
      description:
        '順延自動續訂訂閱的到期日，釋放逾期預留，更新工作台「需要關注」的提醒。',
    },
    monthly: {
      title: '資產每月折舊',
      description: '依每台裝置的折舊方式重新計算帳面價值和累計折舊。',
    },
    prune: {
      title: '清理提交回執',
      description: '刪除用於防止重複提交的過期回執。',
    },
  },
};

export default zhTW;
