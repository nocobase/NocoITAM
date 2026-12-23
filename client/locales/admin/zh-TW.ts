// The settings pages' copy in Traditional Chinese (Taiwan); the English and
// Simplified Chinese wording is in `./index.ts`.
import type { AdminResource } from './index.js';

const adminZhTW: AdminResource = {
  pages: {
    itamSettings: '設定：一般、MDM、依送貨單入庫、示範資料；業務指引',
  },
  authz: {
    collections: {
      manufacturers: '製造商',
      vendors: '供應商',
      categories: '分類',
      models: '型號',
      softwareProducts: '軟體產品',
      locations: '位置',
      departments: '部門',
      onboardingKits: '入職配置',
      people: '人員',
      devices: '設備',
      stockItems: '庫存品項',
      entitlements: '授權',
      purchaseOrders: '採購單',
      approvals: '簽核',
      attachmentLinks: '附件',
      repairs: '維修單',
      auditTasks: '盤點任務',
      disposals: '報廢單',
      purchaseOrderLines: '採購明細',
      purchaseReceipts: '到貨記錄',
      stockHoldings: '庫存持有',
      stockMovements: '庫存異動',
      entitlementSeats: '授權席位',
      auditItems: '盤點明細',
      disposalDevices: '報廢清單',
      historyEvents: '歷程',
      changeLogs: '變更記錄',
      allocations: '分配記錄',
      reminders: '提醒',
    },
    operations: {
      people: { markLeft: '標記離職' },
      devices: {
        assign: '分配',
        return: '歸還',
        transfer: '調撥',
        loan: '借出',
        reserve: '預留',
        correctStatus: '修正狀態',
        export: '匯出',
      },
      stockItems: {
        issue: '發放與收回',
        stockIn: '入庫',
        export: '匯出',
      },
      entitlements: {
        assignSeat: '分配和收回席位',
        viewKey: '檢視金鑰',
        export: '匯出',
      },
      purchaseOrders: {
        submit: '送出簽核',
        approve: '核准或駁回',
        order: '標記已下單',
        receive: '到貨入庫',
        export: '匯出',
      },
      approvals: { decide: '核准或駁回' },
      repairs: { complete: '完成維修' },
      auditTasks: {
        start: '開始盤點',
        count: '登錄盤點結果',
        finish: '完成盤點',
        resolve: '處理差異',
        cancel: '取消盤點',
        export: '匯出',
      },
      disposals: {
        submit: '送出簽核',
        approve: '核准或駁回',
        execute: '執行報廢',
        export: '匯出',
      },
    },
  },
  notificationTemplates: {
    categories: {
      devices: '設備',
      people: '人員',
      comments: '評論',
      purchases: '採購',
      disposals: '報廢',
      audits: '盤點',
    },
    itamLanguage:
      '使用應用程式的預設語言，不隨收件人的介面語言變化；評論原話照原樣顯示。',
    items: {
      loanOverdue: {
        name: '借出逾期',
        trigger: '每晚的檢查發現借出的設備已過預計歸還日期。',
        recipients: '設備負責人。',
        rule: '同一設備、同一預計歸還日期只通知一次，持續逾期不會重複提醒。',
        variables: {
          deviceNo: '設備編號。',
          date: '預計歸還日期。',
        },
      },
      leaverRecovery: {
        name: '離職回收',
        trigger:
          '每晚的工作為已標記離職、仍持有設備、庫存或授權席位的人員準備回收。',
        recipients: '這些資產的各位負責人，每人只收到自己負責的部分。',
        rule: '同一離職人員、同一負責人只通知一次。',
        variables: {
          name: '離職人員姓名。',
          count: '其中由收件人負責處理的數量。',
        },
      },
      commentMentioned: {
        name: '評論中提到你',
        trigger: '記錄上的評論 @ 了同事。',
        recipients: '被 @ 到的同事。',
        rule: '同一則評論，每人只通知一次。',
        variables: {
          actor: '評論人。',
          title: '被評論的記錄。',
          text: '評論內容（截短），保留評論人的原話。',
        },
      },
      commentReplied: {
        name: '評論有新回覆',
        trigger: '有人在別人評論過的記錄上發表了評論。',
        recipients:
          '參與過該討論的人；回覆裡被 @ 到的人改為收到「評論中提到你」。',
        rule: '同一則評論，每人只通知一次。',
        variables: {
          actor: '評論人。',
          title: '被評論的記錄。',
          text: '評論內容（截短），保留評論人的原話。',
        },
      },
      approvalRequested: {
        trigger: '單據送出簽核。',
        recipients: '送出時選擇的簽核人。',
        rule: '每次送出通知一次。',
        variables: { title: '單據的編號和說明。' },
      },
      approvalApproved: {
        trigger: '簽核人核准了單據。',
        recipients: '單據負責人；由本人簽核的不通知。',
        rule: '每次簽核通知一次。',
        variables: {
          title: '單據的編號和說明。',
          comment: '簽核意見，保留簽核人的原話。',
        },
      },
      approvalRejected: {
        trigger: '簽核人駁回了單據。',
        recipients: '單據負責人；由本人簽核的不通知。',
        rule: '每次簽核通知一次。',
        variables: {
          title: '單據的編號和說明。',
          comment: '簽核意見，保留簽核人的原話。',
        },
      },
      purchaseRequested: { name: '採購待簽核' },
      purchaseApproved: { name: '採購已核准' },
      purchaseRejected: { name: '採購已駁回' },
      disposalRequested: { name: '報廢待簽核' },
      disposalApproved: { name: '報廢已核准' },
      disposalRejected: { name: '報廢已駁回' },
      auditStarted: {
        name: '盤點開始',
        trigger: '盤點開始。',
        recipients: '盤點執行人；開始盤點的人除外。',
        rule: '同一盤點，每人只通知一次。',
        variables: { name: '盤點名稱。', date: '計劃結束日期。' },
      },
    },
  },
};

export default adminZhTW;
