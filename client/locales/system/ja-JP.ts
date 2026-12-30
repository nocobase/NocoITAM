import settings from './settings-ja-JP.js';
import type { SystemResource } from './en-US.js';
import deviceApprovalJaJP from '#extensions/nocobase-device-approval/locales/ja-JP';

/** The Japanese copy of what the template ships; see `./en-US.ts`. */
const systemJaJP: SystemResource = {
  'network.offline': 'オフラインです。ネットワーク接続を確認してください。',
  'network.unstable':
    'ネットワーク接続が不安定なため、ページを自動更新できません。再接続しています…',
  'network.retry': '今すぐ再試行',
  'network.showMore': '通知をすべて表示',
  'network.showLess': '折りたたむ',
  'navigation.contentFailed': 'このナビゲーションを読み込めませんでした。',
  databaseExplorer: {
    title: 'データベースエクスプローラー',
    description:
      'アプリケーションのデータベース接続、テーブル、フィールドを閲覧します。',
    connection: '接続',
    chooseConnection: '接続を選択',
    defaultConnection: 'デフォルト',
    schemaManagement: {
      managed: 'アプリケーションが管理',
      external: '外部で管理',
    },
    tables: 'テーブル',
    tablesIn: '{{connection}} のテーブル',
    searchTables: 'テーブル名またはタイトルで検索',
    clearSearch: '検索をクリア',
    tableCount_one: 'テーブル {{count}} 件',
    tableCount_other: 'テーブル {{count}} 件',
    tablesMatched_one: '{{total}} 件中 {{count}} 件のテーブルが一致',
    tablesMatched_other: '{{total}} 件中 {{count}} 件のテーブルが一致',
    loadingTables_one: 'テーブルを読み込み中…これまでに {{count}} 件',
    loadingTables_other: 'テーブルを読み込み中…これまでに {{count}} 件',
    truncated_one:
      '最初の {{count}} 件のテーブルのみ表示しています。検索の対象はこれらのテーブルだけです。',
    truncated_other:
      '最初の {{count}} 件のテーブルのみ表示しています。検索の対象はこれらのテーブルだけです。',
    partial_one:
      '{{count}} 件目で読み込みが中断されました。検索の対象は読み込み済みのテーブルだけです。',
    partial_other:
      '{{count}} 件目で読み込みが中断されました。検索の対象は読み込み済みのテーブルだけです。',
    selectedHidden:
      '開いているテーブル「{{table}}」は検索結果に含まれていません。',
    kind: {
      table: 'テーブル',
      view: 'ビュー',
      materializedView: 'マテリアライズドビュー',
    },
    kindLabel: '種類',
    collectionName: '名前',
    tableName: 'テーブル名',
    schema: 'スキーマ',
    fields: 'フィールド',
    fieldsOf: '{{table}} のフィールド',
    searchFields: 'フィールド名、タイトル、型で検索',
    fieldCount_one: 'フィールド {{count}} 件',
    fieldCount_other: 'フィールド {{count}} 件',
    fieldsMatched_one: '{{total}} 件中 {{count}} 件のフィールドが一致',
    fieldsMatched_other: '{{total}} 件中 {{count}} 件のフィールドが一致',
    column: {
      field: 'フィールド',
      type: '型',
      nullable: 'NULL 許可',
      references: '参照先',
    },
    primaryKey: '主キー',
    yes: 'はい',
    no: 'いいえ',
    notReported: '情報なし',
    notApplicable: '該当なし',
    relationNullable: 'リレーション（列ではありません）',
    nullableTag: {
      yes: 'NULL 許可',
      no: 'NULL 不可',
      unknown: 'NULL 許可の情報なし',
    },
    none: 'なし',
    warnings_one: '確認事項 {{count}} 件',
    warnings_other: '確認事項 {{count}} 件',
    warningDescription: '一部の情報が不完全な可能性があります。',
    backToTables: 'すべてのテーブル',
    selectTable: 'テーブルを選択するとフィールドが表示されます。',
    loading: '読み込み中',
    signIn: 'サインイン',
    retry: '再試行',
    notice: {
      unauthenticated: 'セッションの有効期限が切れました',
      forbidden: 'データベースを閲覧する権限がありません',
      connectionNotFound: 'この接続は存在しません',
      tableNotFound: 'この接続にこのテーブルは存在しません',
      unavailable: '現在データベースを利用できません',
      failed: 'データベース情報を読み込めません',
      noConnections: 'データベース接続が設定されていません',
      noTables: 'この接続にはテーブルがありません',
      noFields: 'このテーブルにはフィールドがありません',
      unresolvable:
        'このテーブルの保存済みの定義がデータベースと一致しないため、表示できません。管理者に確認を依頼してください。',
      nameConflict:
        '接続の命名規則に合わない名前のテーブルがあるか、規則を適用すると同じ名前になるテーブルが 2 つあるため、テーブルを一覧表示できません。テーブル名を変更するか、接続の命名設定を変更してください。',
      tableNameConflict:
        'このテーブルの名前が接続の命名規則に合わないか、規則を適用すると別のテーブルと同じ名前になるため、詳細を表示できません。テーブル名を変更するか、接続の命名設定を変更してください。',
      readDenied:
        'データベースアカウントにこのスキーマを読み取る権限がありません',
      invalidRequest: 'データベースがこのリクエストを拒否しました',
      timeout: 'データベースが時間内に応答しませんでした',
    },
    hint: {
      noConnections:
        'config.yml の database.connections に接続を追加し、アプリを再起動してください。',
      noTables: 'このデータベースにテーブルを作成すると、ここに表示されます。',
      noFields: 'このテーブルにフィールドを追加すると、ここに表示されます。',
    },
    refresh: '更新',
    tableComment: 'コメント：',
    structureView: '構造の表示',
    view: { logical: '論理定義', physical: '物理構造' },
    attribute: {
      default: '既定値 {{value}}',
      autoIncrement: '自動採番',
      unique: '一意',
      length: '長さ {{value}}',
      precision: '精度 {{value}}',
      values_one: '選択肢 {{count}} 件',
      values_other: '選択肢 {{count}} 件',
    },
    relation: {
      belongsTo: '多対一',
      hasOne: '一対一',
      hasMany: '一対多',
      belongsToMany: '多対多',
    },
    indexes: 'インデックス',
    constraints: '制約',
    itemCount_one: '{{count}} 件',
    itemCount_other: '{{count}} 件',
    index: { partial: '部分インデックス', valid: '有効', invalid: '無効' },
    sql: {
      viewDefinition: 'ビュー定義（読み取り専用 SQL）',
      copy: 'SQL をコピー',
      copied: 'SQL をコピーしました',
      copyFailed: 'SQL をコピーできませんでした',
      expand: 'すべて表示',
      collapse: '折りたたむ',
    },
    physical: {
      loading: '物理構造を読み取り中',
      columns: '物理カラム',
      foreignKeys: '物理外部キー',
      indexes: '物理インデックス',
      constraints: '一意制約と検査制約',
      noDefault: '既定値なし',
    },
    warning: {
      partial: '{{aspect}}は一部しか読み取れませんでした。',
      incomplete: '{{aspect}}は一部しか読み取れませんでした。',
      unsupported: 'このデータベースは{{aspect}}を提供しません。',
      jsonDefault:
        'JSON フィールドの既定値が有効な JSON ではないため、データベースの記述のまま表示しています。',
    },
    aspect: {
      columns: 'カラム',
      primaryKey: '主キー',
      uniqueConstraints: '一意制約',
      indexes: 'インデックス',
      foreignKeys: '外部キー',
      checkConstraints: '検査制約',
      comments: 'コメント',
      viewDefinition: 'ビュー定義',
      unknown: '構造の一部',
    },
  },
  pendingFeedback: {
    working: '処理中…',
    longWait: '通常より時間がかかっています。このままお待ちいただけます。',
  },
  taskProgress: {
    queued: '開始待ち',
    running: '進行中',
    completed: '完了',
    failed: '失敗',
    canceled: 'キャンセル済み',
    count: '{{processed}} / {{total}}',
    processed: '{{processed}} 件処理済み',
    background: 'このページを離れても処理は続行されます。',
  },
  listFeedback: {
    loading: '読み込み中',
    forbidden: 'アクセスが拒否されました',
    unauthenticated: 'セッションの有効期限が切れました',
    refreshFailed: '更新に失敗しました。以前のデータを表示しています',
    retry: '再試行',
    retrying: '再試行中…',
    clear: 'フィルターをクリア',
    signIn: 'サインイン',
  },
  flowDiagram: {
    controls: 'フロー図の操作',
    fitView: '全体を表示',
    fullscreen: '全画面表示',
    exitFullscreen: '全画面表示を終了',
    escapeHint: 'Escape キーで終了',
    leavesTo: '遷移先',
    arrivesFrom: '遷移元',
    otherRoutes: 'その他の遷移',
    minimap: 'フロー図の概観',

    configure: '設定',
    overview: 'フロー図の概観',
    actualSize: '実際のサイズ',
    states: '状態',
    transitions: '遷移',
    configurable: 'パラメーター',
    current: '現在',
    visited: '経由済み',
    initial: '初期状態',
    final: '終了状態',
    state: '状態',
    zoomOut: '縮小',
    zoomIn: '拡大',
    fit: '全体を表示',

    empty: '表示できる状態はありません。',
    loading: 'フロー図をレイアウトしています…',
    failed: 'このフロー図をレイアウトできませんでした。',
    nodeHelp: 'Enter キーまたは Space キーで状態を選択します。',
    edgeHelp: 'Enter キーまたは Space キーで遷移を選択します。',
  },
  settings,

  'auth.passwordResetSuccess':
    'パスワードをリセットしました。新しいパスワードでサインインしてください。',
  'auth.requestNewResetLink': 'リセット用のリンクを再発行',

  // The UI Library block of the `/device` page; the keys below may reword it.
  ...deviceApprovalJaJP,
  'auth.welcome': 'おかえりなさい',
  'auth.loginDescription':
    'ユーザー名またはメールアドレスとパスワードでサインインしてください。',
  'auth.registerTitle': 'アカウントを作成',
  'auth.registerDescription': 'アカウントを作成して始めましょう。',
  'auth.registrationAccepted': '登録リクエストを送信しました',
  'auth.registrationGuidance':
    '入力したユーザー名とパスワードでサインインしてみてください。このメールアドレスにすでにアカウントがある場合、新しい情報は反映されません。元のアカウントでサインインするか、パスワードを再設定してください。アプリケーションから確認の案内がある場合は、サインインする前にその手順に従ってください。',
  'auth.forgotTitle': 'パスワードをお忘れの場合',
  'auth.forgotDescription':
    'メールアドレスを入力してください。アカウントが存在する場合は、リセット用のリンクを送信します。',
  'auth.passwordResetUnavailable':
    'セルフサービスのパスワードリセットは有効になっていません。パスワードのリセットは管理者に依頼してください。',
  'auth.capabilityLoadFailed':
    'パスワードリセットが利用できるか確認できませんでした。',
  'auth.retry': '再試行',
  'auth.loading': '読み込み中',
  'auth.resetDescription': 'アカウントの新しいパスワードを設定してください。',
  'auth.resetTitle': 'パスワードをリセット',
  'auth.identifier': 'ユーザー名またはメールアドレス',
  'auth.password': 'パスワード',
  'auth.signIn': 'サインイン',
  'auth.signingIn': 'サインインしています…',
  'auth.hidePassword': 'パスワードを隠す',
  'auth.showPassword': 'パスワードを表示',
  'auth.forgotLink': 'パスワードをお忘れですか？',
  'auth.noAccount': 'アカウントをお持ちでないですか？',
  'auth.signUp': '新規登録',
  'auth.createAccount': 'アカウントを作成',
  'auth.creatingAccount': 'アカウントを作成しています…',
  'auth.name': '氏名',
  'auth.username': 'ユーザー名',
  'auth.email': 'メールアドレス',
  'auth.confirmPassword': 'パスワード (確認)',
  'auth.existingAccount': 'アカウントをお持ちですか？',
  'auth.passwordMismatch': 'パスワードが一致しません。',
  'auth.resetting': 'リセットしています…',
  'auth.newPassword': '新しいパスワード',
  'auth.confirmNewPassword': '新しいパスワード (確認)',
  'auth.invalidResetLink':
    'このパスワードリセット用のリンクは無効か、期限が切れています。',
  'auth.backToSignIn': 'サインインに戻る',
  'auth.sendResetLink': 'リセット用のリンクを送信',
  'auth.sending': '送信しています…',
  'auth.resetSent':
    'アカウントが存在する場合は、リセット用のリンクを送信しました。',
  'auth.rememberPassword': 'パスワードを思い出しましたか？',
  'auth.methods': 'サインイン方法',
  'auth.or': 'または次の方法で続行',
  'auth.continueWith': '{provider} で続行',
  'auth.about': 'このアプリケーションについて',
  'auth.platform': 'AI ネイティブなアプリケーションプラットフォーム',
  'auth.marketingTitleFirst': 'AI + NocoBase',
  'auth.marketingTitleSecond': 'Build reliable business systems',
  'auth.marketingDescription':
    'AI には柔軟なフロントエンドフレームワークで体験を形づくらせ、その土台となるデータ、権限、ガバナンスは NocoBase が守ります。',
  'auth.frontend': 'AI ネイティブなフロントエンド',
  'auth.frontendDescription':
    '柔軟なフレームワークの上で自由に画面を構築できます。',
  'auth.foundation': 'NocoBase の基盤',
  'auth.foundationDescription': '信頼できるデータ、アクセス制御、ガバナンス。',
  'auth.extensible': '拡張性',
  'auth.extensibleDescription':
    '設定、拡張ポイント、プラグイン、ソースの部分的な引き取りで必要に応じてカスタマイズできます。',
  'auth.marketingFooter': '上には自由を。下には安心を。',
  'status.loading': '読み込み中',
  'status.refreshing': '更新中',
  'status.loadingPage': 'ページを読み込み中',
  'status.denied': 'アクセスが拒否されました',
  'status.pageFailed': 'ページを読み込めませんでした',
  'status.retry': '再試行',
  'status.reloadPage': 'ページを再読み込み',
  'status.retryFailedDescription':
    'まだ読み込めません。ページ全体を再読み込みすると解決する場合がありますが、このページの未保存の変更は失われる可能性があります。',
  'navigation.brandHome': 'NocoBase ホーム',
  'routeOverlay.close': '閉じる',
  'routeOverlay.discardTitle': '変更を破棄しますか？',
  'routeOverlay.discardDescription': '変更は保存されておらず、失われます。',
  'routeOverlay.keepEditing': '編集を続ける',
  'routeOverlay.discard': '破棄',
  'status.deniedDescription': '{{label}} にアクセスする権限がありません。',
  'status.deniedPage': 'このページにアクセスする権限がありません。',
  'status.routeFailedDescription':
    '{{packageName}} のルート {{label}} を読み込めませんでした。',
  shell: {
    basedOnTemplate: '{{name}} テンプレート v{{version}} ベース',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'Build reliable business systems',
  },
  home: {
    platform: 'NocoBase · AI ネイティブなアプリケーションプラットフォーム',
    title: '説明するだけで、エージェントが構築します',
    description:
      'このアプリケーションは、コーディングエージェントとの対話で開発します。業務に必要なことを普段の言葉で伝えると、エージェントがこのプロジェクトにページ、データモデル、API、業務フローを書き込みます。',
    steps: {
      describe: {
        title: '必要なことを説明',
        description:
          '誰が使うのか、どんなデータを扱うのか、何が起きるべきかを伝えます。',
      },
      build: {
        title: 'エージェントが構築',
        description:
          'このプロジェクトと組み込み機能を読み取り、コードを書きます。',
      },
      review: {
        title: '確認して改善',
        description: 'ページを再読み込みして試し、同じように変更を依頼します。',
      },
    },
    example: {
      title: 'たとえばこのように依頼します',
      text: '購買申請のアプリケーションを作ってください。\n\n申請には番号、品目、申請者、金額、承認ステータスがあります。申請者は申請を作成し、自分の申請だけを見られます。承認者は承認待ちのすべての申請を見て、承認または却下します。\n判断が出たら、申請へのリンクを付けて申請者の受信トレイに通知してください。',
      hint: 'このプロジェクトで開いた Claude Code、Codex、Cursor などのコーディングエージェントに貼り付けてください。',
    },
    capabilitiesTitle: '組み込み機能',
    capabilitiesDescription:
      'エージェントはこれらを一から作らず、そのまま使います。開くと、編集してコピーできるプロンプトが表示されます。',
    capabilitiesDescriptionWithNotEnabled:
      'これらの機能はアプリに付属し、エージェントが業務を開発するときにも再利用されます。「未有効」の機能はプリインストール済みです。開くと有効にする方法を確認できます。',
    notEnabled: '未有効',
    notEnabledLabel: '{{title}}、未有効。有効にする方法を見る',
    prompt: {
      copy: 'コピー',
      copiedShort: 'コピーしました',
      copied: 'プロンプトをコピーしました',
      copyFailed:
        'コピーできませんでした。テキストを選択して手動でコピーしてください。',
    },
    capabilities: {
      auth: {
        title: '認証',
        description:
          'サインイン、新規登録、パスワードリセット、社内シングルサインオン。',
      },

      authorization: {
        title: '権限',
        description:
          '誰がどのページを開き、どの操作を実行し、どのレコードを見られるかを制御します。',
      },
      workflow: {
        title: 'ワークフロー',
        description:
          '業務レコードを段階ごとに進め、待機、タイムアウト、再試行、誰が何をしたかの履歴を扱います。',
      },
      approvals: {
        title: '承認',
        description:
          '承認の申請と処理、承認記録の確認、バージョン付き承認フローの管理ができます。',
      },
      scheduler: {
        title: 'スケジュールタスク',
        description:
          '決まった時刻に業務を実行し、次回の実行とその結果を確認します。',
      },
      notification: {
        title: '通知',
        description:
          '何かが起きたときに、アプリ内メッセージ、メール、グループボットのメッセージを送ります。',
      },
      mail: {
        title: 'メール',
        description:
          '個人のメールボックスを接続し、業務メールを読み、返信し、送信します。',
      },
      file: {
        title: 'ファイル',
        description:
          'ファイルをアップロードしてレコードに添付し、プレビューやダウンロードを行います。',
      },

      agents: {
        title: 'AI Agent',
        description:
          'アプリに組み込まれた対話アシスタント。スキルの追加、モデルの選択、使用量の確認ができます。',
      },
      knowledge: {
        title: 'ナレッジベース',
        description:
          '文書やチームのガイドラインを整理し、意味で検索して、AI Agent のコンテキストとして利用できます。',
      },
      users: {
        title: 'ユーザー',
        description: 'メンバーを招待し、アカウントと部門を管理します。',
      },
      apiKeys: {
        title: 'API キー',
        description:
          '連携やスクリプト用のキーを発行し、いつでも確認・失効できます。',
      },
      databaseExplorer: {
        title: 'データベースエクスプローラー',
        description:
          'アプリのデータベースにあるテーブル、フィールド、インデックス、制約を読み取り専用で閲覧します。',
      },
      appearance: {
        title: '外観と言語',
        description: 'テーマ、ライト/ダークモード、表示言語を切り替えます。',
      },
    },
  },

  appearance: {
    title: 'テーマ',
    mode: 'カラーモード',
    preset: 'テーマ',
    light: 'ライト',
    dark: 'ダーク',
    system: 'システムに合わせる',
    themes: { default: 'ゆったり', compact: 'コンパクト' },
    saveFailed: '設定を保存できませんでした。もう一度お試しください。',
  },
  app: {
    title: 'NocoBase',
  },
  actions: {
    close: '閉じる',
    done: '完了',
    save: '保存',
    cancel: 'キャンセル',
    confirm: '確認',
    language: '言語',
  },
  notices: {
    serverLocaleFallback:
      'サーバーはこの言語に対応していないため、サーバーからのメッセージは英語で表示されます。',
    languageChangeFailed:
      '言語を切り替えられませんでした。もう一度お試しください。',
  },
  account: {
    signOutFailed: 'サインアウトできませんでした。もう一度お試しください。',
    openMenu: 'アカウントメニューを開く',
    fallback: 'アカウント',
    signOut: 'サインアウト',
    signingOut: 'サインアウトしています…',
  },
  navigation: {
    resources: 'リソース',
    home: 'ホーム',
    open: 'ナビゲーションを開く',
    close: 'ナビゲーションを閉じる',
    expand: 'ナビゲーションを展開',
    collapse: 'ナビゲーションを折りたたむ',
    toggle: 'ナビゲーションを展開または折りたたむ',
    label: 'アプリケーションナビゲーション',
    description: 'このアプリケーションのページに移動します。',
    breadcrumb: 'パンくずリスト',
    breadcrumbMore: '中間の階層を表示',
    moreActions: 'その他の操作',
    back: '戻る',
    backTo: '{{label}} に戻る',
  },
  dataTable: {
    noResults: '結果がありません',
    sortAscending: '昇順',
    sortDescending: '降順',
    sort: '並べ替え',
    sortBy: '並べ替え基準',
    filters: 'フィルター',
    filtersApplied: 'フィルター ({{count}})',
    selectPage: 'このページをすべて選択',
    hideColumn: '隠す',
    view: '表示',
    toggleColumns: '列の表示切り替え',
    selectedCount: '{{total}} 行中 {{selected}} 行を選択中。',
    rowsPerPage: '1 ページの行数',
    pageOf: '{{page}} / {{pageCount}} ページ',
    firstPage: '最初のページへ',
    previousPage: '前のページへ',
    nextPage: '次のページへ',
    lastPage: '最後のページへ',
    filter: '絞り込み',
    conditionField: '項目',
    conditionOp: '条件',
    conditionValue: '値',
    addCondition: '条件を追加',
    removeCondition: '{{condition}} を削除',
    ops: {
      eq: '等しい',
      ne: '等しくない',
      contains: '含む',
      gte: '以上',
      lte: '以下',
      empty: '空',
      notEmpty: '空でない',
    },
    resizeColumn: 'ドラッグで列幅を変更、ダブルクリックで内容に合わせます',
  },
  datePicker: {
    placeholder: '日付を選択',
    rangePlaceholder: '期間を選択',
    clear: 'クリア',
  },
};

export default systemJaJP;
