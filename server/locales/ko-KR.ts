import type { AppServerResource } from './en-US.js';

const koKR: AppServerResource = {
  notifications: {
    approvalRequested: '승인 요청: {{title}}',
    commentMentioned: '{{actor}}님이 {{title}}에서 회원님을 멘션했습니다',
    commentReplied: '{{actor}}님이 {{title}}에 답글을 남겼습니다',
    approvalApproved: '승인됨: {{title}}',
    approvalRejected: '반려됨: {{title}}',
    approvalBody: '회원님의 결정을 기다리는 요청이 있습니다',
    approvalNoComment: '승인자가 의견을 남기지 않았습니다',
    auditStarted: '재고 실사 시작: {{name}}',
    auditStartedBody: '{{date}}까지 예정',
    loanOverdue: '대여 기한 초과: {{deviceNo}}',
    loanOverdueBody: '반납 예정일: {{date}}',
    leaverRecovery: '{{name}}님 보유 자산 회수',
    leaverRecoveryBody: '보유 항목 중 {{count}}건을 회원님이 처리해야 합니다',
  },
  scheduler: {
    deviceSync: {
      title: '장치 동기화',
      description:
        '연결된 MDM 플랫폼(Intune, Jamf Pro)에서 장치 목록을 가져와 MDM 정보를 업데이트하고 일련번호로 대장의 장치와 연결합니다. 연결된 플랫폼이 없으면 아무 작업도 하지 않습니다.',
    },
    leavers: {
      title: '재직 상태 업데이트',
      description:
        '입사일이 된 입사 예정자를 재직 중으로, 퇴사일이 된 사람을 퇴사로 변경합니다. 일일 유지 관리 전에 실행되므로 당일 알림에 퇴사자가 아직 보유한 자산이 표시됩니다.',
    },
    daily: {
      title: '자산 일일 유지 관리',
      description:
        "자동 갱신 구독의 종료일을 연장하고, 만료된 예약을 해제하고, 워크벤치의 '확인 필요' 알림을 업데이트합니다.",
    },
    monthly: {
      title: '자산 월별 감가상각',
      description:
        '각 장치의 감가상각 방법에 따라 장부가액과 감가상각 누계액을 다시 계산합니다.',
    },
    prune: {
      title: '제출 기록 정리',
      description: '중복 제출을 막기 위해 쓰인 만료된 기록을 삭제합니다.',
    },
  },
};

export default koKR;
