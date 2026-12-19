import type { AdminResource } from './index.js';

/** The settings pages' copy in Japanese; `./index.ts` holds the English and Chinese. */
const adminJaJP: AdminResource = {
  common: {
    loading: '読み込み中',
    retry: '再試行',
    signInAgain: 'もう一度サインイン',
    loadFailed: '{{what}}を読み込めませんでした。',
    forbidden: '{{what}}にアクセスする権限がありません。',
    sessionEnded: 'セッションが終了しました。',
    notFound: 'このレコードは存在しないか、削除されています。',
    backToList: '一覧に戻る',
    cancel: 'キャンセル',
    save: '保存',
    create: '作成',
    done: '完了',
    actions: '操作',
    actionsFor: '「{{name}}」の操作',
    refresh: '更新',
    loadMore: 'さらに読み込む',
    copy: 'コピー',
    copied: 'コピーしました',
    failed: '問題が発生しました。もう一度お試しください。',
    network:
      'サーバーに接続できませんでした。接続を確認して、もう一度お試しください。',
  },
  users: {
    what: 'ユーザー',
    invite: 'ユーザーを招待',
    managedRole: 'アプリケーションが管理',
    actions: {
      password: 'パスワードをリセット',
      delete: '削除',
    },
    dialogs: {
      passwordTitle: 'パスワードをリセット',
      passwordDescription:
        '「{{name}}」の新しいパスワードを設定します。ほかのセッションはサインインしたままです。古いパスワードが漏れた場合は、すべての端末からサインアウトもさせてください。',
      inviteTitle: 'ユーザーを招待',
      inviteDescription:
        '各アドレスにアカウント作成用のリンクが届きます。リンクの有効期間は 7 日間です。',
    },
    fields: {
      newPassword: '新しいパスワード',
      confirmPassword: 'パスワード (確認)',
      roles: 'ロール',
      emails: 'メールアドレス',
    },
    hints: {
      password: '8 文字以上。',
      emails: '1 行に 1 つ、またはカンマ、セミコロン、スペースで区切ります。',
      rolesDefault:
        'サインインしたユーザーには、ロールにかかわらずデフォルトのアクセスも与えられます。',
    },
    errors: {
      name: '名前を入力してください',
      emailFormat: 'メールアドレスが無効です',
      username:
        'ユーザー名には英字、数字、ピリオド、ハイフン、アンダースコアを使います',
      password: 'パスワードは 8 文字以上必要です',
      mismatch: 'パスワードが一致しません',
      roles: 'ロールを 1 つ以上選んでください',
      emailTaken: 'このメールアドレスはすでに使われています',
      usernameTaken: 'このユーザー名はすでに使われています',
      lastAdministrator: '最後の管理者からこのロールを外すことはできません。',
      self: '自分自身は削除できません。',
      holdsRecords:
        'このユーザーはまだレコードを担当しているため（資産や未完了の申請の担当者、入社対応の担当者、保留中の承認の承認者）、削除できません。先に他の人へ引き継ぐか、代わりにアカウントを無効にしてください。',
      personHoldsAssets:
        'このユーザーに紐づく人員がまだデバイス、アクセサリ、ライセンスを保有しているため、削除できません。先に回収するか、代わりにアカウントを無効にしてください。',
      emailsRequired: 'アドレスを 1 つ以上入力してください',
      emailsInvalid: '次のアドレスは無効です：{{list}}',
      emailsTooMany: '一度に招待できるのは {{max}} 件までです',
    },
    toasts: {
      password: '「{{name}}」のパスワードをリセットしました',
      deleted: 'ユーザー「{{name}}」を削除しました',
    },
    confirm: {
      deleteTitle: 'ユーザー「{{name}}」を削除しますか？',
      deleteBody:
        '元に戻すことはできません。まだレコードの担当者であるユーザーは削除できないため、無効にしてください。',
    },
  },
  invitations: {
    title: '保留中の招待',
    description:
      'まだ承諾されていない招待です。リンクは 7 日間、1 回だけ使えます。',
    invitedBy: '招待者 {{name}} · {{date}} に期限切れ',
    pending: '保留中',
    expired: '期限切れ',
    resend: '再送信',
    copyLink: 'リンクをコピー',
    revoke: '取り消す',
    send: '送信',
    sent: '招待を送信しました',
    linkOnly: '招待を作成しました。リンクをコピーしてご自身で送ってください',
    existing: 'アカウントあり',
    resultsTitle: '招待',
    revokeTitle: '{{email}} への招待を取り消しますか？',
    revokeBody: '招待リンクは使えなくなります。',
    revoked: '{{email}} への招待を取り消しました',
    resent: '{{email}} に招待を再送信しました',
    resentLink: '新しいリンクを作成しました。コピーしてご自身で送ってください',
    what: '招待',
  },
  permissionCheck: {
    someFields: '{{total}} 項目中 {{count}} 項目',
    fieldsTitle: 'このユーザーが読み取れる項目',
    noFields: '項目なし',
  },
  pages: {
    itamSettings:
      '設定：一般、MDM、フロー、納品書からの入荷、デモデータ；業務ガイド',
  },
  authz: {
    settings: 'ITAM の設定',
    settingsActions: { read: '表示', update: '編集' },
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
    },
  },
};

export default adminJaJP;
