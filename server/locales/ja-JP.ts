import type { AppServerResource } from './en-US.js';

const jaJP: AppServerResource = {
  notifications: {
    approvalRequested: '承認依頼：{{title}}',
    commentMentioned: '{{actor}} さんが {{title}} であなたをメンションしました',
    commentReplied: '{{actor}} さんが {{title}} に返信しました',
    approvalApproved: '承認されました：{{title}}',
    approvalRejected: '却下されました：{{title}}',
    approvalBody: 'あなたの判断を待っている申請があります',
    approvalNoComment: '承認者のコメントはありません',
    auditStarted: '棚卸を開始しました：{{name}}',
    auditStartedBody: '{{date}} までの予定です',
    loanOverdue: '貸出期限超過：{{deviceNo}}',
    loanOverdueBody: '返却予定日は {{date}} です',
    leaverRecovery: '{{name}} さんからの回収',
    leaverRecoveryBody: '保有品のうち {{count}} 件をあなたが処理します',
  },
  scheduler: {
    deviceSync: {
      title: 'デバイス同期',
      description:
        '接続済みの MDM プラットフォーム（Intune、Jamf Pro）からデバイス一覧を取得し、MDM 情報を更新して、シリアル番号で台帳のデバイスに関連付けます。接続がない場合は何も行いません。',
    },
    leavers: {
      title: '在籍状況の更新',
      description:
        '入社日を迎えた入社予定者を在籍中に、退職日を迎えた人を退職済みに変更します。毎日のメンテナンスより前に実行されるため、当日のリマインダーに退職者が保有する資産が表示されます。',
    },
    daily: {
      title: '資産の日次メンテナンス',
      description:
        '自動更新サブスクリプションの終了日を繰り越し、期限切れの予約を解除し、ワークベンチの「要注意」のリマインダーを更新します。',
    },
    monthly: {
      title: '資産の月次減価償却',
      description:
        '各デバイスの減価償却方法に従って、帳簿価額と減価償却累計額を再計算します。',
    },
    prune: {
      title: '送信記録のクリーンアップ',
      description: '重複送信の防止に使う期限切れの記録を削除します。',
    },
  },
};

export default jaJP;
