import type { AdminResource } from './index.js';

/** The settings pages' copy in Korean; `./index.ts` holds the English and Chinese. */
const adminKoKR: AdminResource = {
  common: {
    loading: '불러오는 중',
    retry: '다시 시도',
    signInAgain: '다시 로그인',
    loadFailed: '{{what}}을(를) 불러올 수 없습니다.',
    forbidden: '{{what}}에 접근할 권한이 없습니다.',
    sessionEnded: '세션이 종료되었습니다.',
    notFound: '이 레코드가 존재하지 않거나 삭제되었습니다.',
    backToList: '목록으로 돌아가기',
    cancel: '취소',
    save: '저장',
    create: '만들기',
    done: '완료',
    actions: '작업',
    actionsFor: '"{{name}}" 작업',
    refresh: '새로 고침',
    loadMore: '더 불러오기',
    copy: '복사',
    copied: '복사했습니다',
    failed: '문제가 발생했습니다. 다시 시도하십시오.',
    network: '서버에 연결할 수 없습니다. 연결을 확인하고 다시 시도하십시오.',
  },
  users: {
    what: '사용자',
    invite: '사용자 초대',
    managedRole: '애플리케이션에서 관리',
    actions: {
      password: '비밀번호 재설정',
      delete: '삭제',
    },
    dialogs: {
      passwordTitle: '비밀번호 재설정',
      passwordDescription:
        '"{{name}}"의 새 비밀번호를 설정합니다. 다른 세션은 로그인 상태가 유지됩니다. 이전 비밀번호가 유출되었다면 모든 기기에서 로그아웃시키십시오.',
      inviteTitle: '사용자 초대',
      inviteDescription:
        '각 주소로 계정을 만드는 링크가 발송됩니다. 링크는 7일 동안 유효합니다.',
    },
    fields: {
      newPassword: '새 비밀번호',
      confirmPassword: '비밀번호 확인',
      roles: '역할',
      emails: '이메일 주소',
    },
    hints: {
      password: '8자 이상.',
      emails: '한 줄에 하나씩, 또는 쉼표, 세미콜론, 공백으로 구분합니다.',
      rolesDefault:
        '로그인한 모든 사용자는 역할과 관계없이 기본 접근 권한도 받습니다.',
    },
    errors: {
      name: '이름을 입력하십시오',
      emailFormat: '이메일 주소가 올바르지 않습니다',
      username:
        '사용자 이름에는 영문자, 숫자, 마침표, 하이픈, 밑줄만 사용할 수 있습니다',
      password: '비밀번호는 8자 이상이어야 합니다',
      mismatch: '비밀번호가 일치하지 않습니다',
      roles: '역할을 하나 이상 선택하십시오',
      emailTaken: '이미 사용 중인 이메일 주소입니다',
      usernameTaken: '이미 사용 중인 사용자 이름입니다',
      lastAdministrator: '마지막 관리자에게서 이 역할을 제거할 수 없습니다.',
      self: '자기 자신은 삭제할 수 없습니다.',
      holdsRecords:
        '이 사용자는 아직 레코드를 맡고 있어(자산 또는 진행 중인 요청의 담당자, 입사 담당자, 대기 중인 승인의 승인자) 삭제할 수 없습니다. 먼저 다른 사람에게 인계하거나 계정을 비활성화하십시오.',
      personHoldsAssets:
        '이 사용자와 연결된 인원이 아직 장치, 액세서리 또는 라이선스를 보유하고 있어 삭제할 수 없습니다. 먼저 회수하거나 계정을 비활성화하십시오.',
      emailsRequired: '주소를 하나 이상 입력하십시오',
      emailsInvalid: '다음 주소가 올바르지 않습니다: {{list}}',
      emailsTooMany: '한 번에 최대 {{max}}개 주소까지 초대할 수 있습니다',
    },
    toasts: {
      password: '"{{name}}"의 비밀번호를 재설정했습니다',
      deleted: '사용자 "{{name}}"을(를) 삭제했습니다',
    },
    confirm: {
      deleteTitle: '사용자 "{{name}}"을(를) 삭제하시겠습니까?',
      deleteBody:
        '되돌릴 수 없습니다. 아직 레코드의 담당자인 사용자는 삭제할 수 없으므로 비활성화하십시오.',
    },
  },
  invitations: {
    title: '대기 중인 초대',
    description:
      '아직 수락되지 않은 초대입니다. 링크는 7일 동안 한 번만 사용할 수 있습니다.',
    invitedBy: '초대한 사람 {{name}} · {{date}} 만료',
    pending: '대기 중',
    expired: '만료됨',
    resend: '다시 보내기',
    copyLink: '링크 복사',
    revoke: '취소',
    send: '보내기',
    sent: '초대를 보냈습니다',
    linkOnly: '초대를 만들었습니다. 링크를 복사해 직접 보내십시오',
    existing: '계정 있음',
    resultsTitle: '초대',
    revokeTitle: '{{email}}에 대한 초대를 취소하시겠습니까?',
    revokeBody: '초대 링크를 더 이상 사용할 수 없습니다.',
    revoked: '{{email}}에 대한 초대를 취소했습니다',
    resent: '{{email}}에 초대를 다시 보냈습니다',
    resentLink: '새 링크를 만들었습니다. 복사해 직접 보내십시오',
    what: '초대',
  },
  permissionCheck: {
    someFields: '{{total}}개 필드 중 {{count}}개',
    fieldsTitle: '이 사용자가 읽을 수 있는 필드',
    noFields: '필드 없음',
  },
  pages: {
    itamSettings:
      '설정: 일반, MDM, 흐름, 납품서 기반 입고, 데모 데이터, 업무 가이드',
  },
  authz: {
    settings: 'ITAM 설정',
    settingsActions: { read: '보기', update: '편집' },
    collections: {
      manufacturers: '제조사',
      vendors: '공급업체',
      categories: '카테고리',
      models: '모델',
      softwareProducts: '소프트웨어 제품',
      locations: '위치',
      departments: '부서',
      onboardingKits: '온보딩 키트',
      people: '직원',
      devices: '기기',
      stockItems: '재고 품목',
      entitlements: '라이선스',
      purchaseOrders: '구매 주문',
      approvals: '승인',
      attachmentLinks: '첨부 파일',
      repairs: '수리',
      auditTasks: '재고 실사 작업',
      disposals: '폐기',
      purchaseOrderLines: '구매 주문 품목',
      purchaseReceipts: '입고 기록',
      stockHoldings: '재고 보유',
      stockMovements: '재고 입출고 내역',
      entitlementSeats: '라이선스 시트',
      auditItems: '재고 실사 품목',
      disposalDevices: '폐기 대상 기기',
      historyEvents: '이력',
      changeLogs: '변경 로그',
      allocations: '할당 기록',
      reminders: '리마인더',
    },
    operations: {
      people: { markLeft: '퇴사 처리' },
      devices: {
        assign: '할당',
        return: '반납',
        transfer: '이관',
        loan: '대여',
        reserve: '예약',
        correctStatus: '상태 수정',
        export: '내보내기',
      },
      stockItems: {
        issue: '지급 및 회수',
        stockIn: '입고',
        export: '내보내기',
      },
      entitlements: {
        assignSeat: '시트 할당 및 회수',
        viewKey: '키 보기',
        export: '내보내기',
      },
      purchaseOrders: {
        submit: '승인 요청',
        approve: '승인 또는 반려',
        order: '주문 완료로 표시',
        receive: '입고',
        export: '내보내기',
      },
      approvals: { decide: '승인 또는 반려' },
      repairs: { complete: '수리 완료' },
      auditTasks: {
        start: '재고 실사 시작',
        count: '실사 결과 기록',
        finish: '재고 실사 완료',
        resolve: '차이 처리',
        cancel: '재고 실사 취소',
        export: '내보내기',
      },
      disposals: {
        submit: '승인 요청',
        approve: '승인 또는 반려',
        execute: '폐기 실행',
        export: '내보내기',
      },
    },
  },
  notificationTemplates: {
    categories: {
      devices: '기기',
      people: '인원',
      comments: '댓글',
    },
    itamLanguage:
      '수신자의 인터페이스 언어와 관계없이 애플리케이션의 기본 언어로 보냅니다. 댓글 본문은 작성된 그대로 표시됩니다.',
    items: {
      loanOverdue: {
        name: '대여 기한 초과',
        trigger: '야간 점검에서 반납 예정일이 지난 대여 중 기기를 발견했을 때.',
        recipients: '기기 담당자.',
        rule: '기기와 반납 예정일마다 한 번만 보냅니다. 기한 초과가 계속되어도 다시 알리지 않습니다.',
        variables: {
          deviceNo: '기기 번호.',
          date: '반납 예정일.',
        },
      },
      leaverRecovery: {
        name: '퇴사자 회수',
        trigger:
          '야간 작업이 퇴사로 표시되었지만 아직 기기, 재고 또는 라이선스 좌석을 보유한 사람의 회수를 준비했을 때.',
        recipients: '해당 자산의 각 담당자. 자신이 맡은 부분만 안내받습니다.',
        rule: '퇴사자와 담당자마다 한 번만.',
        variables: {
          name: '퇴사자 이름.',
          count: '수신자가 처리해야 할 자산 수.',
        },
      },
      commentMentioned: {
        name: '댓글에서 멘션됨',
        trigger: '레코드의 댓글에서 동료를 @로 언급했을 때.',
        recipients: '언급된 각 동료.',
        rule: '같은 댓글에 대해 한 사람당 한 번만 알립니다.',
        variables: {
          actor: '댓글 작성자.',
          title: '댓글이 달린 레코드.',
          text: '작성자의 말 그대로 줄인 댓글 내용.',
        },
      },
      commentReplied: {
        name: '댓글 스레드의 답글',
        trigger: '다른 사람이 댓글을 단 레코드에 누군가 댓글을 달았을 때.',
        recipients:
          '스레드에 글을 쓴 모든 사람. 답글에서 @멘션된 사람은 대신 멘션 알림을 받습니다.',
        rule: '같은 댓글에 대해 한 사람당 한 번만 알립니다.',
        variables: {
          actor: '댓글 작성자.',
          title: '댓글이 달린 레코드.',
          text: '작성자의 말 그대로 줄인 댓글 내용.',
        },
      },
    },
  },
};

export default adminKoKR;
