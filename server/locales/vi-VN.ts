import type { AppServerResource } from './en-US.js';

const viVN: AppServerResource = {
  notifications: {
    approvalRequested: 'Yêu cầu phê duyệt: {{title}}',
    commentMentioned: '{{actor}} đã nhắc đến bạn trong {{title}}',
    commentReplied: '{{actor}} đã phản hồi trong {{title}}',
    approvalApproved: 'Đã phê duyệt: {{title}}',
    approvalRejected: 'Bị từ chối: {{title}}',
    approvalBody: 'Có một yêu cầu đang chờ bạn quyết định',
    approvalNoComment: 'Người phê duyệt không để lại ý kiến',
    auditStarted: 'Đã bắt đầu kiểm kê: {{name}}',
    auditStartedBody: 'Dự kiến đến {{date}}',
    loanOverdue: 'Quá hạn trả: {{deviceNo}}',
    loanOverdueBody: 'Dự kiến trả vào {{date}}',
    leaverRecovery: 'Thu hồi từ {{name}}',
    leaverRecoveryBody: '{{count}} tài sản người này đứng tên do bạn xử lý',
  },
  scheduler: {
    deviceSync: {
      title: 'Đồng bộ thiết bị',
      description:
        'Lấy danh sách thiết bị từ các nền tảng MDM đã kết nối (Intune, Jamf Pro), cập nhật thông tin MDM và liên kết thiết bị trong sổ theo số sê-ri. Không làm gì nếu chưa kết nối nền tảng nào.',
    },
    leavers: {
      title: 'Cập nhật trạng thái làm việc',
      description:
        'Chuyển nhân viên mới sang đang làm việc khi đến ngày đầu tiên và chuyển người đến ngày nghỉ việc sang đã nghỉ. Chạy trước bảo trì hằng ngày để nhắc nhở trong ngày liệt kê tài sản họ còn giữ.',
    },
    daily: {
      title: 'Bảo trì tài sản hằng ngày',
      description:
        'Gia hạn ngày kết thúc của các đăng ký tự động gia hạn, giải phóng các đặt trước đã hết hạn và cập nhật nhắc nhở “Cần chú ý” trên bàn làm việc.',
    },
    monthly: {
      title: 'Khấu hao tài sản hằng tháng',
      description:
        'Tính lại giá trị sổ sách và khấu hao lũy kế của từng thiết bị theo phương pháp khấu hao.',
    },
    prune: {
      title: 'Dọn dẹp biên nhận gửi',
      description: 'Xóa các biên nhận đã hết hạn dùng để ngăn gửi trùng lặp.',
    },
  },
};

export default viVN;
