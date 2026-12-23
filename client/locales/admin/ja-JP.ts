import type { AdminResource } from './index.js';

/** The settings pages' copy in Japanese; `./index.ts` holds the English and Chinese. */
const adminJaJP: AdminResource = {
  pages: {
    itamSettings: '設定：一般、MDM、納品書からの入荷、デモデータ；業務ガイド',
  },
  authz: {
    collections: {
      manufacturers: 'メーカー',
      vendors: '仕入先',
      categories: 'カテゴリ',
      models: 'モデル',
      softwareProducts: 'ソフトウェア製品',
      locations: '場所',
      departments: '部署',
      onboardingKits: '入社キット',
      people: '従業員',
      devices: 'デバイス',
      stockItems: '在庫品目',
      entitlements: '利用権',
      purchaseOrders: '発注書',
      approvals: '承認',
      attachmentLinks: '添付ファイル',
      repairs: '修理',
      auditTasks: '棚卸タスク',
      disposals: '廃棄',
      purchaseOrderLines: '発注明細',
      purchaseReceipts: '入荷記録',
      stockHoldings: '在庫の保有',
      stockMovements: '入出庫履歴',
      entitlementSeats: '利用権のシート',
      auditItems: '棚卸明細',
      disposalDevices: '廃棄対象デバイス',
      historyEvents: '履歴',
      changeLogs: '変更ログ',
      allocations: '割り当て記録',
      reminders: 'リマインダー',
    },
    operations: {
      people: { markLeft: '退職済みにする' },
      devices: {
        assign: '割り当て',
        return: '返却',
        transfer: '移管',
        loan: '貸出',
        reserve: '予約',
        correctStatus: 'ステータスを修正',
        export: 'エクスポート',
      },
      stockItems: {
        issue: '払い出しと回収',
        stockIn: '入庫',
        export: 'エクスポート',
      },
      entitlements: {
        assignSeat: 'シートの割り当てと回収',
        viewKey: 'キーを表示',
        export: 'エクスポート',
      },
      purchaseOrders: {
        submit: '承認を申請',
        approve: '承認または却下',
        order: '発注済みにする',
        receive: '入荷',
        export: 'エクスポート',
      },
      approvals: { decide: '承認または却下' },
      repairs: { complete: '修理を完了' },
      auditTasks: {
        start: '棚卸を開始',
        count: '棚卸結果を記録',
        finish: '棚卸を完了',
        resolve: '差異を処理',
        cancel: '棚卸を取り消す',
        export: 'エクスポート',
      },
      disposals: {
        submit: '承認を申請',
        approve: '承認または却下',
        execute: '廃棄を実行',
        export: 'エクスポート',
      },
    },
  },
  notificationTemplates: {
    categories: {
      devices: 'デバイス',
      people: '人員',
      comments: 'コメント',
      purchases: '調達',
      disposals: '廃棄',
      audits: '棚卸',
    },
    itamLanguage:
      'アプリケーションの既定の言語で送られ、受信者の表示言語には左右されません。コメントの本文は書かれたとおりに表示されます。',
    items: {
      loanOverdue: {
        name: '貸出期限超過',
        trigger:
          '夜間のチェックで、返却予定日を過ぎた貸出中のデバイスが見つかったとき。',
        recipients: 'デバイスの責任者。',
        rule: 'デバイスと返却予定日ごとに一度だけ。期限超過が続いても再通知しません。',
        variables: {
          deviceNo: 'デバイス番号。',
          date: '返却予定日。',
        },
      },
      leaverRecovery: {
        name: '退職者の回収',
        trigger:
          '夜間のジョブが、退職済みとされながらデバイス・在庫・ライセンス席をまだ保有している人の回収を準備したとき。',
        recipients: 'それらの資産の各責任者。自分の担当分だけが知らされます。',
        rule: '退職者と責任者ごとに一度だけ。',
        variables: {
          name: '退職者の氏名。',
          count: '受信者が処理する資産の数。',
        },
      },
      commentMentioned: {
        name: 'コメントでのメンション',
        trigger: 'レコードへのコメントで同僚が @ メンションされたとき。',
        recipients: 'メンションされた各同僚。',
        rule: '同じコメントにつき、1 人 1 回のみ。',
        variables: {
          actor: 'コメントの投稿者。',
          title: 'コメントされたレコード。',
          text: 'コメント本文（短縮）。投稿者の言葉のままです。',
        },
      },
      commentReplied: {
        name: 'コメントスレッドへの返信',
        trigger: 'ほかの人がコメントしたレコードに誰かがコメントしたとき。',
        recipients:
          'スレッドに書き込んだ全員。返信で @メンションされた人には、代わりにメンションの通知が届きます。',
        rule: '同じコメントにつき、1 人 1 回のみ。',
        variables: {
          actor: 'コメントの投稿者。',
          title: 'コメントされたレコード。',
          text: 'コメント本文（短縮）。投稿者の言葉のままです。',
        },
      },
      approvalRequested: {
        trigger: '申請が承認に提出されたとき。',
        recipients: '提出時に選ばれた承認者。',
        rule: '提出ごとに一度だけ。',
        variables: { title: '申請の番号と説明。' },
      },
      approvalApproved: {
        trigger: '承認者が申請を承認したとき。',
        recipients: '申請の担当者。本人が判断した場合は通知しません。',
        rule: '判断ごとに一度だけ。',
        variables: {
          title: '申請の番号と説明。',
          comment: '承認者のコメント。書かれたとおりに表示されます。',
        },
      },
      approvalRejected: {
        trigger: '承認者が申請を却下したとき。',
        recipients: '申請の担当者。本人が判断した場合は通知しません。',
        rule: '判断ごとに一度だけ。',
        variables: {
          title: '申請の番号と説明。',
          comment: '承認者のコメント。書かれたとおりに表示されます。',
        },
      },
      purchaseRequested: { name: '発注書の承認待ち' },
      purchaseApproved: { name: '発注書の承認' },
      purchaseRejected: { name: '発注書の却下' },
      disposalRequested: { name: '廃棄の承認待ち' },
      disposalApproved: { name: '廃棄の承認' },
      disposalRejected: { name: '廃棄の却下' },
      auditStarted: {
        name: '棚卸の開始',
        trigger: '棚卸が開始されたとき。',
        recipients: '棚卸の実施者。開始した本人を除きます。',
        rule: '同じ棚卸につき、1 人 1 回のみ。',
        variables: { name: '棚卸の名前。', date: '終了予定日。' },
      },
    },
  },
};

export default adminJaJP;
