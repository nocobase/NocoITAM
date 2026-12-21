import type { LocaleResource } from '@nocobase/i18n';
import type settingsEnUS from './settings-en-US.js';

// The template's Settings copy (client/locales/system/settings-en-US.ts) in zh-TW.
const settings: LocaleResource<typeof settingsEnUS> = {
  defaultAccess: { title: '預設資料範圍' },
  listChanged: '清單已變更，請重試。',
  setup: {
    title: '功能前置條件',
    checking: '正在檢查目前設定…',
    checkAgain: '重新檢查',
    ready: '已檢查的前置條件都已就緒。',
    missing: '請檢查下列設定項目。',
    manageMembers: '管理成員',
    manageMembersFor: '管理「{{role}}」成員',
    unavailable: '目前無法檢查，請稍後再試。',
    signIn: '登入工作階段已過期，請重新登入後再檢查設定。',
    forbidden: '你沒有檢查此設定的權限，請聯絡管理員。',
    invalid: '無法驗證此前置條件，請應用程式維護者檢查其設定。',
  },
  permissionManagement: '權限管理',

  identityConflict: '此電子郵件或使用者名稱已被使用。',
  signInAgain: '重新登入',

  title: '系統設定',
  back: '返回',
  navigation: '設定導覽',
  personal: {
    title: '個人設定',
    navigation: '個人設定導覽',
    empty: '目前沒有個人設定。',
    appearance: {
      title: '偏好設定',
      description:
        '與帳號選單中的「語言」和「主題」是同一設定，只對你在這個瀏覽器中生效。',
      pageDescription:
        '選擇個人的介面語言、色彩模式和主題。變更只對目前帳號生效。',
      languageSection: '語言',
      language: '介面語言',
      appearanceSection: '色彩模式與主題',
      preset: '主題',
    },
  },
  home: {
    empty: '目前沒有你可以管理的設定。',
  },
  permissionManagementDescription:
    '設定每個角色可以開啟的頁面、可以執行的操作和可以看到的資料。',
  users: '使用者',
  roles: '角色與權限',

  newUser: '新增使用者',

  newRole: '新增角色',
  editRole: '編輯角色',
  name: '姓名',

  enabled: '已啟用',
  disabled: '已停用',

  cancel: '取消',
  saving: '正在儲存…',
  confirm: '確認',

  discardTitle: '捨棄變更？',
  discardHint: '尚未儲存的變更將會遺失。',
  failed: '無法完成請求，請再試一次。',
  invalidRequest: '部分值無效，請檢查輸入內容或篩選條件後再試。',
  retry: '重試',
  loading: '載入中',
  denied: '你沒有存取權限，請聯絡管理員。',
  missing: '此記錄不存在或已被刪除。',
  conflict: '請求與目前資料衝突，請查看最新記錄後再試。',
  sessionEnded: '你的工作階段已結束，請重新登入。',

  access: '存取',

  open: '開啟系統設定',
  leave: '離開系統設定',
  search: '搜尋設定',
  clearSearch: '清除搜尋',
  noMatches: '沒有符合的設定',
};

export default settings;
