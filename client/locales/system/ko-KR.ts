import settings from './settings-ko-KR.js';
import type { SystemResource } from './en-US.js';
import deviceApprovalKoKR from '#extensions/nocobase-device-approval/locales/ko-KR';

/** The Korean copy of what the template ships; see `./en-US.ts`. */
const systemKoKR: SystemResource = {
  'network.offline': '오프라인 상태입니다. 네트워크 연결을 확인하세요.',
  'network.unstable':
    '네트워크 연결이 불안정하여 페이지가 당분간 자동으로 업데이트되지 않습니다. 다시 연결하는 중…',
  'network.retry': '지금 다시 시도',
  'network.showMore': '전체 알림 보기',
  'network.showLess': '접기',
  'navigation.contentFailed': '이 탐색 메뉴를 불러올 수 없습니다.',
  databaseExplorer: {
    title: '데이터베이스 탐색기',
    description: '애플리케이션의 데이터베이스 연결, 테이블, 필드를 살펴봅니다.',
    connection: '연결',
    chooseConnection: '연결 선택',
    defaultConnection: '기본',
    schemaManagement: {
      managed: '애플리케이션에서 관리',
      external: '외부에서 관리',
    },
    tables: '테이블',
    tablesIn: '{{connection}}의 테이블',
    searchTables: '테이블 이름 또는 제목으로 검색',
    clearSearch: '검색 지우기',
    tableCount_one: '테이블 {{count}}개',
    tableCount_other: '테이블 {{count}}개',
    tablesMatched_one: '테이블 {{total}}개 중 {{count}}개 일치',
    tablesMatched_other: '테이블 {{total}}개 중 {{count}}개 일치',
    loadingTables_one: '테이블을 불러오는 중… 지금까지 {{count}}개 읽음',
    loadingTables_other: '테이블을 불러오는 중… 지금까지 {{count}}개 읽음',
    truncated_one:
      '처음 {{count}}개 테이블만 표시됩니다. 검색은 이 테이블만 대상으로 합니다.',
    truncated_other:
      '처음 {{count}}개 테이블만 표시됩니다. 검색은 이 테이블들만 대상으로 합니다.',
    partial_one:
      '테이블 {{count}}개를 불러온 뒤 중단되었습니다. 검색은 불러온 테이블만 대상으로 합니다.',
    partial_other:
      '테이블 {{count}}개를 불러온 뒤 중단되었습니다. 검색은 불러온 테이블만 대상으로 합니다.',
    selectedHidden: '열려 있는 테이블 “{{table}}”이(가) 검색 결과에 없습니다.',
    kind: { table: '테이블', view: '뷰', materializedView: '구체화된 뷰' },
    kindLabel: '종류',
    collectionName: '이름',
    tableName: '테이블',
    schema: '스키마',
    fields: '필드',
    fieldsOf: '{{table}}의 필드',
    searchFields: '필드 이름, 제목 또는 유형으로 검색',
    fieldCount_one: '필드 {{count}}개',
    fieldCount_other: '필드 {{count}}개',
    fieldsMatched_one: '필드 {{total}}개 중 {{count}}개 일치',
    fieldsMatched_other: '필드 {{total}}개 중 {{count}}개 일치',
    column: {
      field: '필드',
      type: '유형',
      nullable: 'NULL 허용',
      references: '참조',
    },
    primaryKey: '기본 키',
    yes: '예',
    no: '아니요',
    notReported: '정보 없음',
    notApplicable: '해당 없음',
    relationNullable: '관계 필드이며 열이 아님',
    nullableTag: {
      yes: 'NULL 허용',
      no: 'NULL 불가',
      unknown: 'NULL 허용 여부 정보 없음',
    },
    none: '없음',
    warnings_one: '검사 참고 사항 {{count}}개',
    warnings_other: '검사 참고 사항 {{count}}개',
    warningDescription: '일부 정보가 불완전할 수 있습니다.',
    backToTables: '모든 테이블',
    selectTable: '필드를 보려면 테이블을 선택하십시오.',
    loading: '불러오는 중',
    signIn: '로그인',
    retry: '다시 시도',
    notice: {
      unauthenticated: '세션이 만료되었습니다',
      forbidden: '데이터베이스를 탐색할 권한이 없습니다',
      connectionNotFound: '이 연결이 존재하지 않습니다',
      tableNotFound: '이 연결에 해당 테이블이 존재하지 않습니다',
      unavailable: '지금은 데이터베이스를 사용할 수 없습니다',
      failed: '데이터베이스 정보를 불러올 수 없습니다',
      noConnections: '구성된 데이터베이스 연결이 없습니다',
      noTables: '이 연결에 테이블이 없습니다',
      noFields: '이 테이블에 필드가 없습니다',
      unresolvable:
        '이 테이블의 저장된 정의가 데이터베이스와 일치하지 않아 표시할 수 없습니다. 관리자에게 확인을 요청하세요.',
      nameConflict:
        '연결의 이름 규칙에 맞지 않는 테이블이 있거나 규칙을 적용하면 이름이 같아지는 테이블이 두 개 있어 테이블을 나열할 수 없습니다. 테이블 이름을 바꾸거나 연결의 이름 설정을 변경하세요.',
      tableNameConflict:
        '이 테이블의 이름이 연결의 이름 규칙에 맞지 않거나 규칙을 적용하면 다른 테이블과 이름이 같아져 세부 정보를 표시할 수 없습니다. 테이블 이름을 바꾸거나 연결의 이름 설정을 변경하세요.',
      readDenied: '데이터베이스 계정에 이 스키마를 읽을 권한이 없습니다',
      invalidRequest: '데이터베이스가 이 요청을 거부했습니다',
      timeout: '데이터베이스가 제시간에 응답하지 않았습니다',
    },
    hint: {
      noConnections:
        'config.yml의 database.connections에 연결을 추가하고 애플리케이션을 다시 시작하세요.',
      noTables: '이 데이터베이스에 테이블을 만들면 여기에 표시됩니다.',
      noFields: '이 테이블에 필드를 추가하면 여기에 표시됩니다.',
    },
    refresh: '새로 고침',
    tableComment: '설명:',
    structureView: '구조 보기',
    view: { logical: '논리 정의', physical: '물리 구조' },
    attribute: {
      default: '기본값 {{value}}',
      autoIncrement: '자동 증가',
      unique: '고유',
      length: '길이 {{value}}',
      precision: '정밀도 {{value}}',
      values_one: '옵션 {{count}}개',
      values_other: '옵션 {{count}}개',
    },
    relation: {
      belongsTo: '다대일',
      hasOne: '일대일',
      hasMany: '일대다',
      belongsToMany: '다대다',
    },
    indexes: '인덱스',
    constraints: '제약 조건',
    itemCount_one: '{{count}}개',
    itemCount_other: '{{count}}개',
    index: { partial: '부분 인덱스', valid: '유효', invalid: '무효' },
    sql: {
      viewDefinition: '뷰 정의(읽기 전용 SQL)',
      copy: 'SQL 복사',
      copied: 'SQL을 복사했습니다',
      copyFailed: 'SQL을 복사하지 못했습니다',
      expand: '모두 보기',
      collapse: '접기',
    },
    physical: {
      loading: '물리 구조를 읽는 중',
      columns: '물리 열',
      foreignKeys: '물리 외래 키',
      indexes: '물리 인덱스',
      constraints: '고유 및 검사 제약 조건',
      noDefault: '기본값 없음',
    },
    warning: {
      partial: '일부만 읽었습니다: {{aspect}}.',
      incomplete: '일부만 읽었습니다: {{aspect}}.',
      unsupported: '이 데이터베이스에서 제공하지 않는 정보입니다: {{aspect}}.',
      jsonDefault:
        'JSON 필드의 기본값이 올바른 JSON이 아니어서 데이터베이스에 기록된 그대로 표시합니다.',
    },
    aspect: {
      columns: '열',
      primaryKey: '기본 키',
      uniqueConstraints: '고유 제약 조건',
      indexes: '인덱스',
      foreignKeys: '외래 키',
      checkConstraints: '검사 제약 조건',
      comments: '설명',
      viewDefinition: '뷰 정의',
      unknown: '일부 구조',
    },
  },
  pendingFeedback: {
    working: '처리하는 중…',
    longWait: '평소보다 오래 걸리고 있습니다. 계속 기다리셔도 됩니다.',
  },
  taskProgress: {
    queued: '시작 대기 중',
    running: '진행 중',
    completed: '완료됨',
    failed: '실패',
    canceled: '취소됨',
    count: '{{processed}} / {{total}}',
    processed: '{{processed}}개 처리됨',
    background: '이 페이지를 떠나도 계속 실행됩니다.',
  },
  listFeedback: {
    loading: '불러오는 중',
    forbidden: '접근이 거부되었습니다',
    unauthenticated: '세션이 만료되었습니다',
    refreshFailed: '새로 고치지 못했습니다. 이전 데이터를 표시합니다',
    retry: '다시 시도',
    retrying: '다시 시도하는 중…',
    clear: '필터 지우기',
    signIn: '로그인',
  },
  flowDiagram: {
    controls: '흐름도 조작',
    fitView: '화면에 맞추기',
    fullscreen: '전체 화면',
    exitFullscreen: '전체 화면 종료',
    escapeHint: 'Esc 키를 눌러 종료',
    leavesTo: '다음 상태',
    arrivesFrom: '이전 상태',
    otherRoutes: '기타 전환',
    minimap: '흐름도 개요',

    configure: '설정',
    overview: '흐름도 개요',
    actualSize: '실제 크기',
    states: '상태',
    transitions: '전환',
    configurable: '매개변수',
    current: '현재',
    visited: '거쳐 온 상태',
    initial: '초기 상태',
    final: '최종 상태',
    state: '상태',
    zoomOut: '축소',
    zoomIn: '확대',
    fit: '화면에 맞추기',

    empty: '표시할 상태가 없습니다.',
    loading: '흐름도를 배치하는 중…',
    failed: '이 흐름도를 배치할 수 없습니다.',
    nodeHelp: 'Enter 또는 Space 키를 눌러 상태를 선택합니다.',
    edgeHelp: 'Enter 또는 Space 키를 눌러 전환을 선택합니다.',
  },
  settings,

  'auth.passwordResetSuccess':
    '비밀번호가 재설정되었습니다. 새 비밀번호로 로그인하십시오.',
  'auth.requestNewResetLink': '재설정 링크 다시 요청',

  // The UI Library block of the `/device` page; the keys below may reword it.
  ...deviceApprovalKoKR,
  'auth.welcome': '다시 오신 것을 환영합니다',
  'auth.loginDescription':
    '사용자 이름 또는 이메일과 비밀번호로 로그인하십시오.',
  'auth.registerTitle': '계정 만들기',
  'auth.registerDescription': '계정을 만들어 시작하십시오.',
  'auth.registrationAccepted': '등록 요청이 제출되었습니다',
  'auth.registrationGuidance':
    '제출한 사용자 이름과 비밀번호로 로그인해 보십시오. 이 이메일에 이미 계정이 있으면 새 정보는 적용되지 않습니다. 기존 계정으로 로그인하거나 비밀번호를 복구하십시오. 애플리케이션에서 인증 안내를 제공한 경우 로그인하기 전에 그 안내를 따르십시오.',
  'auth.forgotTitle': '비밀번호 찾기',
  'auth.forgotDescription':
    '이메일을 입력하십시오. 계정이 있으면 재설정 링크를 보내 드립니다.',
  'auth.passwordResetUnavailable':
    '셀프 서비스 비밀번호 재설정이 활성화되어 있지 않습니다. 관리자에게 비밀번호 재설정을 요청하십시오.',
  'auth.capabilityLoadFailed':
    '비밀번호 재설정을 사용할 수 있는지 확인할 수 없습니다.',
  'auth.retry': '다시 시도',
  'auth.loading': '불러오는 중',
  'auth.resetDescription': '계정의 새 비밀번호를 설정하십시오.',
  'auth.resetTitle': '비밀번호 재설정',
  'auth.identifier': '사용자 이름 또는 이메일',
  'auth.password': '비밀번호',
  'auth.signIn': '로그인',
  'auth.signingIn': '로그인하는 중…',
  'auth.hidePassword': '비밀번호 숨기기',
  'auth.showPassword': '비밀번호 표시',
  'auth.forgotLink': '비밀번호를 잊으셨습니까?',
  'auth.noAccount': '계정이 없으십니까?',
  'auth.signUp': '회원 가입',
  'auth.createAccount': '계정 만들기',
  'auth.creatingAccount': '계정을 만드는 중…',
  'auth.name': '이름',
  'auth.username': '사용자 이름',
  'auth.email': '이메일',
  'auth.confirmPassword': '비밀번호 확인',
  'auth.existingAccount': '이미 계정이 있으십니까?',
  'auth.passwordMismatch': '비밀번호가 일치하지 않습니다.',
  'auth.resetting': '재설정하는 중…',
  'auth.newPassword': '새 비밀번호',
  'auth.confirmNewPassword': '새 비밀번호 확인',
  'auth.invalidResetLink':
    '이 비밀번호 재설정 링크는 유효하지 않거나 만료되었습니다.',
  'auth.backToSignIn': '로그인으로 돌아가기',
  'auth.sendResetLink': '재설정 링크 보내기',
  'auth.sending': '보내는 중…',
  'auth.resetSent': '계정이 있으면 재설정 링크를 보냈습니다.',
  'auth.rememberPassword': '비밀번호가 기억나셨습니까?',
  'auth.methods': '로그인 방법',
  'auth.or': '또는 다음으로 계속',
  'auth.continueWith': '{provider}(으)로 계속',
  'auth.about': '이 애플리케이션 정보',
  'auth.platform': 'AI 네이티브 애플리케이션 플랫폼',
  'auth.marketingTitleFirst': 'AI + NocoBase',
  'auth.marketingTitleSecond': 'Build reliable business systems',
  'auth.marketingDescription':
    'AI는 유연한 프런트엔드 프레임워크로 각 경험을 만들고, NocoBase는 그 아래의 데이터, 권한, 거버넌스를 지킵니다.',
  'auth.frontend': 'AI 네이티브 프런트엔드',
  'auth.frontendDescription':
    '유연한 프레임워크 위에서 자유롭게 화면을 구성합니다.',
  'auth.foundation': 'NocoBase 기반',
  'auth.foundationDescription': '신뢰할 수 있는 데이터, 접근 제어, 거버넌스.',
  'auth.extensible': '확장성',
  'auth.extensibleDescription':
    '설정, 확장 지점, 플러그인 또는 소스 일부를 직접 가져와 필요에 맞게 맞춤 설정합니다.',
  'auth.marketingFooter': '위에는 자유를, 아래에는 안심을.',
  'status.loading': '불러오는 중',
  'status.refreshing': '새로 고치는 중',
  'status.loadingPage': '페이지를 불러오는 중',
  'status.denied': '접근이 거부되었습니다',
  'status.pageFailed': '페이지를 불러올 수 없습니다',
  'status.retry': '다시 시도',
  'status.reloadPage': '페이지 다시 불러오기',
  'status.retryFailedDescription':
    '여전히 불러올 수 없습니다. 전체 페이지를 다시 불러오면 해결될 수 있지만, 이 페이지에서 저장하지 않은 변경 사항은 사라질 수 있습니다.',
  'navigation.brandHome': 'NocoBase 홈',
  'routeOverlay.close': '닫기',
  'routeOverlay.discardTitle': '변경 사항을 버릴까요?',
  'routeOverlay.discardDescription':
    '변경 사항이 저장되지 않았으며 사라집니다.',
  'routeOverlay.keepEditing': '계속 편집',
  'routeOverlay.discard': '버리기',
  'status.deniedDescription': '{{label}}에 접근할 권한이 없습니다.',
  'status.deniedPage': '이 페이지에 접근할 권한이 없습니다.',
  'status.routeFailedDescription':
    '{{packageName}}의 라우트 {{label}}을(를) 불러올 수 없습니다.',
  shell: {
    basedOnTemplate: '{{name}} 템플릿 v{{version}} 기반',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'Build reliable business systems',
  },
  home: {
    platform: 'NocoBase · AI 네이티브 애플리케이션 플랫폼',
    title: '설명하면 에이전트가 만듭니다',
    description:
      '이 애플리케이션은 코딩 에이전트와 대화하며 개발합니다. 업무에 필요한 것을 평소 말로 알려 주면, 에이전트가 이 프로젝트에 페이지, 데이터 모델, API, 업무 프로세스를 작성합니다.',
    steps: {
      describe: {
        title: '필요한 것 설명',
        description:
          '누가 사용하는지, 어떤 데이터를 다루는지, 무엇이 일어나야 하는지 알려 줍니다.',
      },
      build: {
        title: '에이전트가 구축',
        description: '이 프로젝트와 내장 기능을 읽은 다음 코드를 작성합니다.',
      },
      review: {
        title: '확인하고 다듬기',
        description:
          '페이지를 새로 고쳐 사용해 보고, 같은 방식으로 변경을 요청합니다.',
      },
    },
    example: {
      title: '이렇게 요청해 보십시오',
      text: '구매 주문 애플리케이션을 만들어 주세요.\n\n주문에는 번호, 품목, 신청자, 금액, 승인 상태가 있습니다. 신청자는 주문을 만들고 자신의 주문만 볼 수 있습니다. 검토자는 승인 대기 중인 모든 주문을 보고 승인하거나 반려합니다.\n결정이 나면 주문 링크와 함께 신청자의 수신함으로 알려 주세요.',
      hint: '이 프로젝트에서 연 Claude Code, Codex, Cursor 등 코딩 에이전트에 붙여 넣으십시오.',
    },
    capabilitiesTitle: '내장 기능',
    capabilitiesDescription:
      '에이전트는 이 기능들을 처음부터 만들지 않고 그대로 사용합니다. 하나를 열면 편집하고 복사할 수 있는 프롬프트가 표시됩니다.',
    capabilitiesDescriptionWithNotEnabled:
      '이 기능들은 애플리케이션과 함께 제공되며 에이전트가 업무를 개발할 때도 재사용합니다. 사용 안 함으로 표시된 기능은 미리 설치되어 있으며, 열면 사용 설정 방법을 볼 수 있습니다.',
    notEnabled: '사용 안 함',
    notEnabledLabel: '{{title}}, 사용 안 함. 사용 설정 방법 보기',
    prompt: {
      copy: '복사',
      copiedShort: '복사됨',
      copied: '프롬프트를 복사했습니다',
      copyFailed: '복사할 수 없습니다. 텍스트를 선택하여 직접 복사하십시오.',
    },
    capabilities: {
      auth: {
        title: '인증',
        description: '로그인, 회원 가입, 비밀번호 재설정, 사내 통합 로그인.',
      },

      authorization: {
        title: '권한',
        description:
          '누가 어떤 페이지를 열고, 어떤 작업을 실행하고, 어떤 레코드를 볼 수 있는지 제어합니다.',
      },
      workflow: {
        title: '워크플로',
        description:
          '업무 레코드를 단계별로 진행하며 대기, 시간 초과, 재시도, 누가 무엇을 했는지의 이력을 다룹니다.',
      },
      approvals: {
        title: '승인',
        description:
          '승인을 제출하고 처리하며, 승인 기록을 확인하고 버전별 승인 흐름을 관리합니다.',
      },
      scheduler: {
        title: '예약 작업',
        description:
          '정해진 시각에 업무를 실행하고, 다음 실행과 그 결과를 확인합니다.',
      },
      notification: {
        title: '알림',
        description:
          '어떤 일이 일어나면 앱 내 메시지, 이메일, 그룹 봇 메시지를 보냅니다.',
      },
      mail: {
        title: '메일',
        description:
          '개인 메일함을 연결하고 업무 메일을 읽고, 답장하고, 보냅니다.',
      },
      file: {
        title: '파일',
        description:
          '파일을 업로드하여 레코드에 첨부하고, 미리 보거나 다운로드합니다.',
      },

      agents: {
        title: 'AI Agent',
        description:
          '스킬, 모델 선택, 사용량 집계를 갖춘 앱 내장 대화 도우미입니다.',
      },
      knowledge: {
        title: '지식 베이스',
        description:
          '문서와 팀 가이드라인을 정리하고 의미로 검색하며 AI Agent의 컨텍스트로 제공합니다.',
      },
      users: {
        title: '사용자',
        description: '구성원을 초대하고 계정과 부서를 관리합니다.',
      },
      apiKeys: {
        title: 'API 키',
        description:
          '연동과 스크립트용 키를 발급하고 언제든지 검토하거나 취소합니다.',
      },
      databaseExplorer: {
        title: '데이터베이스 탐색기',
        description:
          '앱 데이터베이스의 테이블, 필드, 인덱스, 제약 조건을 읽기 전용으로 살펴봅니다.',
      },
      appearance: {
        title: '모양 및 언어',
        description: '테마, 라이트/다크 모드, 인터페이스 언어를 전환합니다.',
      },
    },
  },

  appearance: {
    title: '테마',
    mode: '색상 모드',
    preset: '테마',
    light: '라이트',
    dark: '다크',
    system: '시스템 설정',
    themes: { default: '여유 있게', compact: '컴팩트' },
    saveFailed: '환경설정을 저장하지 못했습니다. 다시 시도하세요.',
  },
  app: {
    title: 'NocoBase',
  },
  actions: {
    close: '닫기',
    done: '완료',
    save: '저장',
    cancel: '취소',
    confirm: '확인',
    language: '언어',
  },
  notices: {
    serverLocaleFallback:
      '서버가 이 언어를 지원하지 않으므로 서버 메시지는 영어로 표시됩니다.',
    languageChangeFailed: '언어를 변경할 수 없습니다. 다시 시도하십시오.',
  },
  account: {
    signOutFailed: '로그아웃할 수 없습니다. 다시 시도하십시오.',
    openMenu: '계정 메뉴 열기',
    fallback: '계정',
    signOut: '로그아웃',
    signingOut: '로그아웃하는 중…',
  },
  navigation: {
    resources: '리소스',
    home: '홈',
    open: '내비게이션 열기',
    close: '내비게이션 닫기',
    expand: '내비게이션 펼치기',
    collapse: '내비게이션 접기',
    toggle: '내비게이션 펼치기/접기',
    label: '애플리케이션 내비게이션',
    description: '이 애플리케이션의 페이지로 이동합니다.',
    breadcrumb: '이동 경로',
    breadcrumbMore: '중간 단계 표시',
    moreActions: '더 많은 작업',
    back: '뒤로',
    backTo: '{{label}}(으)로 돌아가기',
  },
  dataTable: {
    noResults: '결과가 없습니다',
    sortAscending: '오름차순',
    sortDescending: '내림차순',
    sort: '정렬',
    sortBy: '정렬 기준',
    filters: '필터',
    filtersApplied: '필터 ({{count}})',
    selectPage: '이 페이지 모두 선택',
    hideColumn: '숨기기',
    view: '보기',
    toggleColumns: '열 표시 전환',
    selectedCount: '{{total}}행 중 {{selected}}행 선택됨.',
    rowsPerPage: '페이지당 행 수',
    pageOf: '{{page}} / {{pageCount}} 페이지',
    firstPage: '첫 페이지로 이동',
    previousPage: '이전 페이지로 이동',
    nextPage: '다음 페이지로 이동',
    lastPage: '마지막 페이지로 이동',
    filter: '필터',
    conditionField: '필드',
    conditionOp: '조건',
    conditionValue: '값',
    addCondition: '필터 추가',
    removeCondition: '{{condition}} 제거',
    ops: {
      eq: '같음',
      ne: '같지 않음',
      contains: '포함',
      gte: '이상',
      lte: '이하',
      empty: '비어 있음',
      notEmpty: '비어 있지 않음',
    },
    resizeColumn: '드래그하여 너비 조정, 더블클릭하면 내용에 맞춥니다',
  },
  datePicker: {
    placeholder: '날짜 선택',
    rangePlaceholder: '기간 선택',
    clear: '지우기',
  },
};

export default systemKoKR;
