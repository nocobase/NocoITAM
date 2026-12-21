import type { LocaleResource } from '@nocobase/i18n';
import type settingsEnUS from './settings-en-US.js';

// The template's Settings copy (client/locales/system/settings-en-US.ts) in ko-KR.
const settings: LocaleResource<typeof settingsEnUS> = {
  defaultAccess: { title: '기본 데이터 범위' },
  listChanged: '목록이 변경되었습니다. 다시 시도하세요.',
  setup: {
    title: '기능 사전 요건',
    checking: '현재 구성을 확인하는 중…',
    checkAgain: '다시 확인',
    ready: '확인한 사전 요건이 모두 준비되었습니다.',
    missing: '아래 구성 항목을 검토하십시오.',
    manageMembers: '구성원 관리',
    manageMembersFor: '{{role}} 구성원 관리',
    unavailable: '지금은 확인할 수 없습니다. 다시 시도하십시오.',
    signIn: '세션이 만료되었습니다. 다시 로그인하여 구성을 확인하십시오.',
    forbidden: '이 구성을 확인할 권한이 없습니다. 관리자에게 문의하십시오.',
    invalid:
      '이 사전 요건을 확인할 수 없습니다. 애플리케이션 관리자에게 구성 확인을 요청하십시오.',
  },
  permissionManagement: '권한 관리',

  identityConflict: '이미 사용 중인 이메일 또는 사용자 이름입니다.',
  signInAgain: '다시 로그인',

  title: '시스템 설정',
  back: '뒤로',
  navigation: '설정 탐색',
  personal: {
    title: '개인 설정',
    navigation: '개인 설정 탐색',
    empty: '아직 개인 설정이 없습니다.',
    appearance: {
      title: '환경설정',
      description:
        '계정 메뉴의 언어 및 테마와 같은 설정이며, 이 브라우저에서 본인에게만 적용됩니다.',
      pageDescription:
        '나만의 인터페이스 언어, 색상 모드, 테마를 선택합니다. 변경 사항은 내 계정에만 적용됩니다.',
      languageSection: '언어',
      language: '인터페이스 언어',
      appearanceSection: '색상 모드 및 테마',
      preset: '테마',
    },
  },
  home: {
    empty: '아직 관리할 수 있는 설정이 없습니다.',
  },
  permissionManagementDescription:
    '각 역할이 열 수 있는 페이지, 수행할 수 있는 작업, 볼 수 있는 데이터를 설정합니다.',
  users: '사용자',
  roles: '역할 및 권한',

  newUser: '새 사용자',

  newRole: '새 역할',
  editRole: '역할 편집',
  name: '이름',

  enabled: '사용',
  disabled: '사용 안 함',

  cancel: '취소',
  saving: '저장하는 중…',
  confirm: '확인',

  discardTitle: '변경 사항을 버리시겠습니까?',
  discardHint: '저장하지 않은 변경 사항이 사라집니다.',
  failed: '요청을 완료할 수 없습니다. 다시 시도하십시오.',
  invalidRequest:
    '일부 값이 올바르지 않습니다. 입력 내용이나 필터를 확인하고 다시 시도하십시오.',
  retry: '다시 시도',
  loading: '불러오는 중',
  denied: '접근 권한이 없습니다. 관리자에게 문의하십시오.',
  missing: '이 레코드가 존재하지 않거나 삭제되었습니다.',
  conflict:
    '요청이 현재 데이터와 충돌합니다. 최신 레코드를 확인한 후 다시 시도하십시오.',
  sessionEnded: '세션이 종료되었습니다. 다시 로그인하십시오.',

  access: '접근 권한',

  open: '시스템 설정 열기',
  leave: '시스템 설정 나가기',
  search: '설정 검색',
  clearSearch: '검색 지우기',
  noMatches: '일치하는 설정이 없습니다',
};

export default settings;
