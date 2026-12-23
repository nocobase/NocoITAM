import type { AdminResource } from './index.js';

/** The settings pages' copy in Vietnamese; see `./index.ts`. */
const adminViVN: AdminResource = {
  // How a permission set's permissions drawer names this application's Collections
  // and their operations; see `./index.ts`.
  pages: {
    itamSettings:
      'Cài đặt: Chung, MDM, Nhận hàng từ phiếu giao hàng, Dữ liệu demo; Hướng dẫn nghiệp vụ',
  },
  authz: {
    collections: {
      manufacturers: 'Nhà sản xuất',
      vendors: 'Nhà cung cấp',
      categories: 'Danh mục',
      models: 'Mẫu',
      softwareProducts: 'Sản phẩm phần mềm',
      locations: 'Vị trí',
      departments: 'Phòng ban',
      onboardingKits: 'Bộ cấp phát nhân viên mới',
      people: 'Nhân sự',
      devices: 'Thiết bị',
      stockItems: 'Mặt hàng tồn kho',
      entitlements: 'Quyền sử dụng',
      purchaseOrders: 'Đơn mua hàng',
      approvals: 'Phê duyệt',
      attachmentLinks: 'Tệp đính kèm',
      repairs: 'Phiếu sửa chữa',
      auditTasks: 'Đợt kiểm kê',
      disposals: 'Phiếu thanh lý',
      purchaseOrderLines: 'Dòng đơn mua hàng',
      purchaseReceipts: 'Phiếu nhận hàng',
      stockHoldings: 'Mục tồn kho đang giữ',
      stockMovements: 'Biến động tồn kho',
      entitlementSeats: 'Suất quyền sử dụng',
      auditItems: 'Mục kiểm kê',
      disposalDevices: 'Thiết bị thanh lý',
      historyEvents: 'Lịch sử',
      changeLogs: 'Nhật ký thay đổi',
      allocations: 'Hồ sơ cấp phát',
      reminders: 'Lời nhắc',
    },
    operations: {
      people: { markLeft: 'Đánh dấu nghỉ việc' },
      devices: {
        assign: 'Cấp phát',
        return: 'Thu hồi',
        transfer: 'Điều chuyển',
        loan: 'Cho mượn',
        // Cancelling a reservation is the same grant.
        reserve: 'Giữ chỗ',
        correctStatus: 'Sửa trạng thái',
        export: 'Xuất CSV',
      },
      stockItems: {
        // Taking back (and uninstalling) is the same grant.
        issue: 'Xuất và thu hồi',
        stockIn: 'Nhập kho',
        export: 'Xuất CSV',
      },
      entitlements: {
        // Reclaiming a seat and setting a seat's key are the same grant.
        assignSeat: 'Giao và thu hồi suất',
        viewKey: 'Hiện khóa',
        export: 'Xuất CSV',
      },
      purchaseOrders: {
        // Withdrawing is the same grant.
        submit: 'Gửi phê duyệt',
        approve: 'Phê duyệt hoặc từ chối',
        order: 'Đánh dấu đã đặt hàng',
        receive: 'Nhận hàng',
        export: 'Xuất CSV',
      },
      approvals: { decide: 'Phê duyệt hoặc từ chối' },
      repairs: { complete: 'Hoàn tất sửa chữa' },
      auditTasks: {
        start: 'Bắt đầu kiểm kê',
        // Registering a device found off the books is the same grant.
        count: 'Ghi kết quả đếm',
        finish: 'Kết thúc đếm',
        resolve: 'Xử lý chênh lệch',
        cancel: 'Hủy đếm',
        export: 'Xuất CSV',
      },
      disposals: {
        submit: 'Gửi phê duyệt',
        approve: 'Phê duyệt hoặc từ chối',
        execute: 'Thực hiện thanh lý',
        export: 'Xuất CSV',
      },
    },
  },
  notificationTemplates: {
    categories: {
      devices: 'Thiết bị',
      people: 'Nhân sự',
      comments: 'Bình luận',
      purchases: 'Mua sắm',
      disposals: 'Thanh lý',
      audits: 'Kiểm kê',
    },
    itamLanguage:
      'Bằng ngôn ngữ mặc định của ứng dụng, bất kể ngôn ngữ giao diện của người nhận; nội dung bình luận hiển thị đúng như khi viết.',
    items: {
      loanOverdue: {
        name: 'Quá hạn trả thiết bị mượn',
        trigger:
          'Lần kiểm tra ban đêm phát hiện thiết bị đang cho mượn đã quá ngày trả dự kiến.',
        recipients: 'Người phụ trách thiết bị.',
        rule: 'Một lần cho mỗi thiết bị và ngày trả dự kiến; khoản mượn vẫn quá hạn sẽ không được báo lại.',
        variables: {
          deviceNo: 'Mã thiết bị.',
          date: 'Ngày trả dự kiến.',
        },
      },
      leaverRecovery: {
        name: 'Thu hồi khi nghỉ việc',
        trigger:
          'Tác vụ ban đêm chuẩn bị thu hồi cho người đã đánh dấu nghỉ việc nhưng vẫn giữ thiết bị, tồn kho hoặc suất giấy phép.',
        recipients:
          'Mỗi người phụ trách một phần tài sản đó, chỉ được báo phần của mình.',
        rule: 'Một lần cho mỗi người nghỉ việc và người phụ trách.',
        variables: {
          name: 'Tên người nghỉ việc.',
          count: 'Số tài sản người nhận cần xử lý.',
        },
      },
      commentMentioned: {
        name: 'Được nhắc đến trong bình luận',
        trigger: 'Bình luận trên một bản ghi nhắc đến đồng nghiệp bằng @.',
        recipients: 'Từng đồng nghiệp được nhắc đến.',
        rule: 'Mỗi người chỉ một lần cho mỗi bình luận.',
        variables: {
          actor: 'Người viết bình luận.',
          title: 'Bản ghi được bình luận.',
          text: 'Nội dung bình luận, rút gọn, giữ nguyên lời người viết.',
        },
      },
      commentReplied: {
        name: 'Trả lời trong chuỗi bình luận',
        trigger: 'Có người bình luận trên bản ghi mà người khác đã bình luận.',
        recipients:
          'Mọi người đã viết trong chuỗi thảo luận; người được @-nhắc đến trong câu trả lời sẽ nhận thông báo nhắc đến thay vào đó.',
        rule: 'Mỗi người chỉ một lần cho mỗi bình luận.',
        variables: {
          actor: 'Người viết bình luận.',
          title: 'Bản ghi được bình luận.',
          text: 'Nội dung bình luận, rút gọn, giữ nguyên lời người viết.',
        },
      },
      approvalRequested: {
        trigger: 'Một yêu cầu được gửi để phê duyệt.',
        recipients: 'Người phê duyệt được chọn khi gửi.',
        rule: 'Một lần cho mỗi lần gửi.',
        variables: { title: 'Mã và mô tả của yêu cầu.' },
      },
      approvalApproved: {
        trigger: 'Người phê duyệt chấp thuận yêu cầu.',
        recipients: 'Người phụ trách yêu cầu, trừ khi chính họ quyết định.',
        rule: 'Một lần cho mỗi quyết định.',
        variables: {
          title: 'Mã và mô tả của yêu cầu.',
          comment: 'Ý kiến của người phê duyệt, giữ nguyên lời.',
        },
      },
      approvalRejected: {
        trigger: 'Người phê duyệt từ chối yêu cầu.',
        recipients: 'Người phụ trách yêu cầu, trừ khi chính họ quyết định.',
        rule: 'Một lần cho mỗi quyết định.',
        variables: {
          title: 'Mã và mô tả của yêu cầu.',
          comment: 'Ý kiến của người phê duyệt, giữ nguyên lời.',
        },
      },
      purchaseRequested: { name: 'Đơn mua hàng chờ phê duyệt' },
      purchaseApproved: { name: 'Đơn mua hàng đã phê duyệt' },
      purchaseRejected: { name: 'Đơn mua hàng bị từ chối' },
      disposalRequested: { name: 'Thanh lý chờ phê duyệt' },
      disposalApproved: { name: 'Thanh lý đã phê duyệt' },
      disposalRejected: { name: 'Thanh lý bị từ chối' },
      auditStarted: {
        name: 'Bắt đầu kiểm kê',
        trigger: 'Một đợt kiểm kê bắt đầu.',
        recipients: 'Những người kiểm kê, trừ người bắt đầu.',
        rule: 'Mỗi người chỉ một lần cho mỗi đợt kiểm kê.',
        variables: { name: 'Tên đợt kiểm kê.', date: 'Ngày kết thúc dự kiến.' },
      },
    },
  },
};

export default adminViVN;
