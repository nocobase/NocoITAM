import type { AdminResource } from './index.js';

/** The settings pages' copy in Vietnamese; see `./index.ts`. */
const adminViVN: AdminResource = {
  common: {
    loading: 'Đang tải',
    retry: 'Thử lại',
    signInAgain: 'Đăng nhập lại',
    loadFailed: 'Không thể tải {{what}}.',
    forbidden: 'Bạn không có quyền truy cập {{what}}.',
    sessionEnded: 'Phiên làm việc của bạn đã kết thúc.',
    notFound: 'Hồ sơ này không tồn tại hoặc đã bị xóa.',
    backToList: 'Quay lại danh sách',
    cancel: 'Hủy',
    save: 'Lưu',
    create: 'Tạo',
    done: 'Xong',
    actions: 'Thao tác',
    actionsFor: 'Thao tác cho "{{name}}"',
    refresh: 'Làm mới',
    loadMore: 'Tải thêm',
    copy: 'Sao chép',
    copied: 'Đã sao chép',
    failed: 'Đã xảy ra lỗi. Hãy thử lại.',
    network: 'Không thể kết nối đến máy chủ. Hãy kiểm tra kết nối và thử lại.',
  },
  users: {
    what: 'danh sách người dùng',
    invite: 'Mời người dùng',
    managedRole: 'Do ứng dụng quản lý',
    actions: {
      password: 'Đặt lại mật khẩu',
      delete: 'Xóa',
    },
    dialogs: {
      passwordTitle: 'Đặt lại mật khẩu',
      passwordDescription:
        'Mật khẩu mới cho "{{name}}". Các phiên khác của người này vẫn giữ đăng nhập; nếu mật khẩu cũ bị lộ, hãy đăng xuất họ khỏi mọi nơi.',
      inviteTitle: 'Mời người dùng',
      inviteDescription:
        'Mỗi địa chỉ nhận một liên kết để tạo tài khoản, có hiệu lực trong bảy ngày.',
    },
    fields: {
      newPassword: 'Mật khẩu mới',
      confirmPassword: 'Xác nhận mật khẩu',
      roles: 'Vai trò',
      emails: 'Địa chỉ email',
    },
    hints: {
      password: 'Ít nhất 8 ký tự.',
      emails:
        'Mỗi dòng một địa chỉ, hoặc phân tách bằng dấu phẩy, dấu chấm phẩy hay khoảng trắng.',
      rolesDefault:
        'Mọi người dùng đã đăng nhập đều có quyền truy cập mặc định, bất kể vai trò.',
    },
    errors: {
      name: 'Hãy nhập họ tên',
      emailFormat: 'Địa chỉ email không hợp lệ',
      username:
        'Tên người dùng chỉ gồm chữ cái, chữ số, dấu chấm, dấu gạch ngang và dấu gạch dưới',
      password: 'Mật khẩu cần ít nhất 8 ký tự',
      mismatch: 'Mật khẩu không khớp',
      roles: 'Hãy chọn ít nhất một vai trò',
      emailTaken: 'Địa chỉ email này đã được sử dụng',
      usernameTaken: 'Tên người dùng này đã được sử dụng',
      lastAdministrator: 'Quản trị viên cuối cùng không thể mất vai trò này.',
      self: 'Bạn không thể xóa chính mình.',
      holdsRecords:
        'Người dùng này vẫn đang phụ trách hồ sơ (người phụ trách tài sản hoặc yêu cầu đang mở, người phụ trách tiếp nhận nhân viên, hoặc người phê duyệt yêu cầu đang chờ), nên không thể xóa. Hãy bàn giao cho người khác trước, hoặc vô hiệu hóa tài khoản.',
      personHoldsAssets:
        'Người được liên kết với người dùng này vẫn đang giữ thiết bị, phụ kiện hoặc giấy phép, nên không thể xóa tài khoản. Hãy thu hồi trước, hoặc vô hiệu hóa tài khoản.',
      emailsRequired: 'Hãy nhập ít nhất một địa chỉ',
      emailsInvalid: 'Các địa chỉ này không hợp lệ: {{list}}',
      emailsTooMany: 'Mỗi lần chỉ mời tối đa {{max}} địa chỉ',
    },
    toasts: {
      password: 'Đã đặt lại mật khẩu của "{{name}}"',
      deleted: 'Đã xóa người dùng "{{name}}"',
    },
    confirm: {
      deleteTitle: 'Xóa người dùng "{{name}}"?',
      deleteBody:
        'Không thể hoàn tác. Người vẫn đang phụ trách hồ sơ thì không thể xóa; hãy vô hiệu hóa thay vì xóa.',
    },
  },
  invitations: {
    title: 'Lời mời đang chờ',
    description:
      'Các lời mời chưa được chấp nhận; mỗi liên kết chỉ dùng được một lần, trong bảy ngày.',
    invitedBy: 'Do {{name}} mời · hết hạn {{date}}',
    pending: 'Đang chờ',
    expired: 'Đã hết hạn',
    resend: 'Gửi lại',
    copyLink: 'Sao chép liên kết',
    revoke: 'Thu hồi',
    send: 'Gửi',
    sent: 'Đã gửi lời mời',
    linkOnly: 'Đã tạo lời mời; hãy sao chép liên kết để tự gửi',
    existing: 'Đã có tài khoản',
    resultsTitle: 'Lời mời',
    revokeTitle: 'Thu hồi lời mời gửi {{email}}?',
    revokeBody: 'Liên kết mời sẽ không còn hoạt động.',
    revoked: 'Đã thu hồi lời mời gửi {{email}}',
    resent: 'Đã gửi lại lời mời cho {{email}}',
    resentLink: 'Đã tạo liên kết mới; hãy sao chép để tự gửi',
    what: 'các lời mời',
  },
  // How a permission set's permissions drawer names this application's Collections
  // and their operations; see `./index.ts`.
  permissionCheck: {
    someFields: '{{count}} / {{total}} trường',
    fieldsTitle: 'Các trường người dùng này đọc được',
    noFields: 'Không có trường nào',
  },
  pages: {
    itamSettings:
      'Cài đặt: Chung, MDM, Quy trình, Nhận hàng từ phiếu giao hàng, Dữ liệu demo; Hướng dẫn nghiệp vụ',
  },
  authz: {
    settings: 'Cài đặt ITAM',
    settingsActions: { read: 'Xem', update: 'Sửa' },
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
    },
  },
};

export default adminViVN;
