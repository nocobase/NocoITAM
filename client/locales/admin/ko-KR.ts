import type { AdminResource } from './index.js';

/** The settings pages' copy in Korean; `./index.ts` holds the English and Chinese. */
const adminKoKR: AdminResource = {
  pages: {
    itamSettings: '설정: 일반, MDM, 납품서 기반 입고, 데모 데이터, 업무 가이드',
  },
  authz: {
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
      purchases: '구매',
      disposals: '폐기',
      audits: '재고 실사',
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
      approvalRequested: {
        trigger: '요청이 승인을 위해 제출되었을 때.',
        recipients: '제출할 때 선택한 승인자.',
        rule: '제출할 때마다 한 번만.',
        variables: { title: '요청의 번호와 설명.' },
      },
      approvalApproved: {
        trigger: '승인자가 요청을 승인했을 때.',
        recipients: '요청 담당자. 본인이 결정한 경우에는 알리지 않습니다.',
        rule: '결정할 때마다 한 번만.',
        variables: {
          title: '요청의 번호와 설명.',
          comment: '승인자가 작성한 그대로의 의견.',
        },
      },
      approvalRejected: {
        trigger: '승인자가 요청을 반려했을 때.',
        recipients: '요청 담당자. 본인이 결정한 경우에는 알리지 않습니다.',
        rule: '결정할 때마다 한 번만.',
        variables: {
          title: '요청의 번호와 설명.',
          comment: '승인자가 작성한 그대로의 의견.',
        },
      },
      purchaseRequested: { name: '구매 주문 승인 대기' },
      purchaseApproved: { name: '구매 주문 승인됨' },
      purchaseRejected: { name: '구매 주문 반려됨' },
      disposalRequested: { name: '폐기 승인 대기' },
      disposalApproved: { name: '폐기 승인됨' },
      disposalRejected: { name: '폐기 반려됨' },
      auditStarted: {
        name: '재고 실사 시작',
        trigger: '재고 실사가 시작되었을 때.',
        recipients: '실사 담당자. 시작한 사람은 제외합니다.',
        rule: '같은 재고 실사에 대해 한 사람당 한 번만.',
        variables: { name: '재고 실사 이름.', date: '예정 종료일.' },
      },
    },
  },
};

export default adminKoKR;
