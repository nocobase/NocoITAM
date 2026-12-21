import type { LocaleResource } from '@nocobase/i18n';
import type settingsEnUS from './settings-en-US.js';

// The template's Settings copy (client/locales/system/settings-en-US.ts) in ja-JP.
const settings: LocaleResource<typeof settingsEnUS> = {
  defaultAccess: { title: '既定のデータ範囲' },
  listChanged: '一覧が変更されました。もう一度お試しください。',
  setup: {
    title: '機能の前提条件',
    checking: '現在の設定を確認しています…',
    checkAgain: '再確認',
    ready: '確認した前提条件はすべて整っています。',
    missing: '以下の設定項目を確認してください。',
    manageMembers: 'メンバーを管理',
    manageMembersFor: '「{{role}}」のメンバーを管理',
    unavailable: '現在確認できません。もう一度お試しください。',
    signIn:
      'セッションの有効期限が切れました。再ログインして設定を確認してください。',
    forbidden: 'この設定を確認する権限がありません。管理者に連絡してください。',
    invalid:
      'この前提条件を検証できませんでした。アプリケーションの管理者に設定の確認を依頼してください。',
  },
  permissionManagement: '権限管理',

  identityConflict:
    'このメールアドレスまたはユーザー名はすでに使用されています。',
  signInAgain: '再ログイン',

  title: 'システム設定',
  back: '戻る',
  navigation: '設定ナビゲーション',
  personal: {
    title: '個人設定',
    navigation: '個人設定ナビゲーション',
    empty: '個人設定はまだありません。',
    appearance: {
      title: '環境設定',
      description:
        'アカウントメニューの「言語」と「テーマ」と同じ設定です。このブラウザーでのみ適用されます。',
      pageDescription:
        '自分の表示言語、カラーモード、テーマを選択します。変更はこのアカウントにのみ適用されます。',
      languageSection: '言語',
      language: '表示言語',
      appearanceSection: 'カラーモードとテーマ',
      preset: 'テーマ',
    },
  },
  home: {
    empty: '管理できる設定はまだありません。',
  },
  permissionManagementDescription:
    '各ロールが開けるページ、実行できる操作、見られるデータを設定します。',
  users: 'ユーザー',
  roles: 'ロールと権限',

  newUser: '新規ユーザー',

  newRole: '新規ロール',
  editRole: 'ロールを編集',
  name: '名前',

  enabled: '有効',
  disabled: '無効',

  cancel: 'キャンセル',
  saving: '保存中…',
  confirm: '確認',

  discardTitle: '変更を破棄しますか？',
  discardHint: '未保存の変更は失われます。',
  failed: 'リクエストを完了できませんでした。もう一度お試しください。',
  invalidRequest:
    '一部の値が無効です。入力内容またはフィルターを確認して、もう一度お試しください。',
  retry: '再試行',
  loading: '読み込み中',
  denied: 'アクセス権がありません。管理者にお問い合わせください。',
  missing: 'このレコードは存在しないか、削除されています。',
  conflict:
    'リクエストが現在のデータと競合しています。最新のレコードを確認してから再試行してください。',
  sessionEnded: 'セッションが終了しました。再ログインしてください。',

  access: 'アクセス',

  open: 'システム設定を開く',
  leave: 'システム設定を閉じる',
  search: '設定を検索',
  clearSearch: '検索をクリア',
  noMatches: '一致する設定がありません',
};

export default settings;
