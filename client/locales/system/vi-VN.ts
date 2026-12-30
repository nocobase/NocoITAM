import settings from './settings-vi-VN.js';
import type { SystemResource } from './en-US.js';
import deviceApprovalViVN from '#extensions/nocobase-device-approval/locales/vi-VN';

/** The Vietnamese copy of what the template ships; see `./en-US.ts`. */
const systemViVN: SystemResource = {
  'network.offline': 'Bạn đang ngoại tuyến. Hãy kiểm tra kết nối mạng.',
  'network.unstable':
    'Kết nối mạng không ổn định nên các trang tạm thời không thể tự động cập nhật. Đang kết nối lại…',
  'network.retry': 'Thử lại ngay',
  'network.showMore': 'Hiện toàn bộ thông báo',
  'network.showLess': 'Thu gọn',
  'navigation.contentFailed': 'Không thể tải điều hướng này.',
  databaseExplorer: {
    title: 'Trình duyệt cơ sở dữ liệu',
    description: 'Xem các kết nối cơ sở dữ liệu, bảng và trường của ứng dụng.',
    connection: 'Kết nối',
    chooseConnection: 'Chọn kết nối',
    defaultConnection: 'Mặc định',
    schemaManagement: {
      managed: 'Do ứng dụng quản lý',
      external: 'Được quản lý bên ngoài',
    },
    tables: 'Bảng',
    tablesIn: 'Các bảng trong {{connection}}',
    searchTables: 'Tìm theo tên bảng hoặc tiêu đề',
    clearSearch: 'Xóa tìm kiếm',
    tableCount_one: '{{count}} bảng',
    tableCount_other: '{{count}} bảng',
    tablesMatched_one: '{{count}}/{{total}} bảng khớp',
    tablesMatched_other: '{{count}}/{{total}} bảng khớp',
    loadingTables_one: 'Đang tải bảng… đã đọc {{count}}',
    loadingTables_other: 'Đang tải bảng… đã đọc {{count}}',
    truncated_one:
      'Chỉ liệt kê {{count}} bảng đầu tiên; tìm kiếm chỉ áp dụng cho bảng này.',
    truncated_other:
      'Chỉ liệt kê {{count}} bảng đầu tiên; tìm kiếm chỉ áp dụng cho các bảng này.',
    partial_one:
      'Quá trình tải dừng sau {{count}} bảng; tìm kiếm chỉ áp dụng cho các bảng đã tải.',
    partial_other:
      'Quá trình tải dừng sau {{count}} bảng; tìm kiếm chỉ áp dụng cho các bảng đã tải.',
    selectedHidden: 'Bảng đang mở “{{table}}” không khớp với tìm kiếm.',
    kind: {
      table: 'Bảng',
      view: 'View',
      materializedView: 'Materialized view',
    },
    kindLabel: 'Loại',
    collectionName: 'Tên',
    tableName: 'Bảng',
    schema: 'Schema',
    fields: 'Trường',
    fieldsOf: 'Các trường của {{table}}',
    searchFields: 'Tìm theo tên trường, tiêu đề hoặc kiểu',
    fieldCount_one: '{{count}} trường',
    fieldCount_other: '{{count}} trường',
    fieldsMatched_one: '{{count}}/{{total}} trường khớp',
    fieldsMatched_other: '{{count}}/{{total}} trường khớp',
    column: {
      field: 'Trường',
      type: 'Kiểu',
      nullable: 'Cho phép null',
      references: 'Tham chiếu',
    },
    primaryKey: 'Khóa chính',
    yes: 'Có',
    no: 'Không',
    notReported: 'Không có thông tin',
    notApplicable: 'Không áp dụng',
    relationNullable: 'Quan hệ, không phải cột',
    nullableTag: {
      yes: 'Cho phép null',
      no: 'Không cho phép null',
      unknown: 'Không rõ có cho phép null',
    },
    none: 'Không có',
    warnings_one: '{{count}} ghi chú kiểm tra',
    warnings_other: '{{count}} ghi chú kiểm tra',
    warningDescription: 'Một số thông tin có thể chưa đầy đủ.',
    backToTables: 'Tất cả bảng',
    selectTable: 'Chọn một bảng để xem các trường.',
    loading: 'Đang tải',
    signIn: 'Đăng nhập',
    retry: 'Thử lại',
    notice: {
      unauthenticated: 'Phiên đã hết hạn',
      forbidden: 'Bạn không có quyền xem cơ sở dữ liệu',
      connectionNotFound: 'Kết nối này không tồn tại',
      tableNotFound: 'Bảng này không tồn tại trong kết nối',
      unavailable: 'Cơ sở dữ liệu hiện không khả dụng',
      failed: 'Không thể tải thông tin cơ sở dữ liệu',
      noConnections: 'Chưa cấu hình kết nối cơ sở dữ liệu nào',
      noTables: 'Kết nối này không có bảng nào',
      noFields: 'Bảng này không có trường nào',
      unresolvable:
        'Định nghĩa đã lưu của bảng này không khớp với cơ sở dữ liệu nên không thể hiển thị. Hãy nhờ quản trị viên đối chiếu.',
      nameConflict:
        'Tên của một bảng không theo quy tắc đặt tên của kết nối, hoặc hai bảng có cùng tên theo quy tắc đó, nên không thể liệt kê các bảng. Hãy đổi tên bảng hoặc thay đổi cài đặt đặt tên của kết nối.',
      tableNameConflict:
        'Tên của bảng này không theo quy tắc đặt tên của kết nối hoặc trùng tên với một bảng khác theo quy tắc đó, nên không thể hiển thị chi tiết. Hãy đổi tên bảng hoặc thay đổi cài đặt đặt tên của kết nối.',
      readDenied: 'Tài khoản cơ sở dữ liệu không được phép đọc schema này',
      invalidRequest: 'Cơ sở dữ liệu đã từ chối yêu cầu này',
      timeout: 'Cơ sở dữ liệu không phản hồi kịp thời',
    },
    hint: {
      noConnections:
        'Thêm kết nối trong database.connections của config.yml rồi khởi động lại ứng dụng.',
      noTables:
        'Bảng sẽ hiển thị tại đây sau khi được tạo trong cơ sở dữ liệu này.',
      noFields: 'Trường sẽ hiển thị tại đây sau khi được thêm vào bảng này.',
    },
    refresh: 'Làm mới',
    tableComment: 'Chú thích:',
    structureView: 'Chế độ xem cấu trúc',
    view: { logical: 'Định nghĩa logic', physical: 'Cấu trúc vật lý' },
    attribute: {
      default: 'Mặc định {{value}}',
      autoIncrement: 'Tự tăng',
      unique: 'Duy nhất',
      length: 'Độ dài {{value}}',
      precision: 'Độ chính xác {{value}}',
      values_one: '{{count}} tùy chọn',
      values_other: '{{count}} tùy chọn',
    },
    relation: {
      belongsTo: 'Nhiều - một',
      hasOne: 'Một - một',
      hasMany: 'Một - nhiều',
      belongsToMany: 'Nhiều - nhiều',
    },
    indexes: 'Chỉ mục',
    constraints: 'Ràng buộc',
    itemCount_one: '{{count}} mục',
    itemCount_other: '{{count}} mục',
    index: { partial: 'Một phần', valid: 'Hợp lệ', invalid: 'Không hợp lệ' },
    sql: {
      viewDefinition: 'Định nghĩa khung nhìn (SQL chỉ đọc)',
      copy: 'Sao chép SQL',
      copied: 'Đã sao chép SQL',
      copyFailed: 'Không thể sao chép SQL',
      expand: 'Hiện tất cả',
      collapse: 'Thu gọn',
    },
    physical: {
      loading: 'Đang đọc cấu trúc vật lý',
      columns: 'Cột',
      foreignKeys: 'Khóa ngoại',
      indexes: 'Chỉ mục',
      constraints: 'Ràng buộc duy nhất và kiểm tra',
      noDefault: 'Không có giá trị mặc định',
    },
    warning: {
      partial: 'Chỉ đọc được một phần {{aspect}}.',
      incomplete: 'Chỉ đọc được một phần {{aspect}}.',
      unsupported: 'Cơ sở dữ liệu này không cung cấp {{aspect}}.',
      jsonDefault:
        'Giá trị mặc định của một trường JSON không phải là JSON hợp lệ; giá trị được hiển thị đúng như cơ sở dữ liệu đã ghi.',
    },
    aspect: {
      columns: 'cột',
      primaryKey: 'khóa chính',
      uniqueConstraints: 'ràng buộc duy nhất',
      indexes: 'chỉ mục',
      foreignKeys: 'khóa ngoại',
      checkConstraints: 'ràng buộc kiểm tra',
      comments: 'chú thích',
      viewDefinition: 'định nghĩa khung nhìn',
      unknown: 'cấu trúc',
    },
  },
  pendingFeedback: {
    working: 'Đang xử lý…',
    longWait: 'Quá trình này lâu hơn bình thường. Bạn có thể tiếp tục chờ.',
  },
  taskProgress: {
    queued: 'Đang chờ bắt đầu',
    running: 'Đang thực hiện',
    completed: 'Đã hoàn tất',
    failed: 'Thất bại',
    canceled: 'Đã hủy',
    count: '{{processed}}/{{total}}',
    processed: 'Đã xử lý {{processed}}',
    background: 'Tác vụ vẫn tiếp tục chạy nếu bạn rời khỏi trang này.',
  },
  listFeedback: {
    loading: 'Đang tải',
    forbidden: 'Truy cập bị từ chối',
    unauthenticated: 'Phiên đã hết hạn',
    refreshFailed: 'Làm mới thất bại; đang hiển thị dữ liệu trước đó',
    retry: 'Thử lại',
    retrying: 'Đang thử lại…',
    clear: 'Xóa bộ lọc',
    signIn: 'Đăng nhập',
  },
  flowDiagram: {
    controls: 'Điều khiển sơ đồ',
    fitView: 'Vừa khung nhìn',
    fullscreen: 'Toàn màn hình',
    exitFullscreen: 'Thoát toàn màn hình',
    escapeHint: 'Nhấn Escape để thoát',
    leavesTo: 'Chuyển đến',
    arrivesFrom: 'Đến từ',
    otherRoutes: 'Các luồng khác',
    minimap: 'Tổng quan sơ đồ',

    configure: 'Cấu hình',
    overview: 'Tổng quan sơ đồ',
    actualSize: 'Kích thước thực',
    states: 'Trạng thái',
    transitions: 'Chuyển trạng thái',
    configurable: 'Tham số',
    current: 'Hiện tại',
    visited: 'Đã qua',
    initial: 'Trạng thái đầu',
    final: 'Trạng thái cuối',
    state: 'Trạng thái',
    zoomOut: 'Thu nhỏ',
    zoomIn: 'Phóng to',
    fit: 'Vừa khung nhìn',

    empty: 'Không có trạng thái nào để hiển thị.',
    loading: 'Đang bố trí sơ đồ…',
    failed: 'Không thể bố trí sơ đồ này.',
    nodeHelp: 'Nhấn Enter hoặc phím cách để chọn một trạng thái.',
    edgeHelp: 'Nhấn Enter hoặc phím cách để chọn một chuyển trạng thái.',
  },
  settings,

  'auth.passwordResetSuccess':
    'Mật khẩu của bạn đã được đặt lại. Hãy đăng nhập bằng mật khẩu mới.',
  'auth.requestNewResetLink': 'Yêu cầu liên kết đặt lại mới',

  // The UI Library block of the `/device` page; the keys below may reword it.
  ...deviceApprovalViVN,
  'auth.welcome': 'Chào mừng bạn trở lại',
  'auth.loginDescription':
    'Đăng nhập bằng tên người dùng hoặc email và mật khẩu.',
  'auth.registerTitle': 'Tạo tài khoản',
  'auth.registerDescription': 'Tạo tài khoản để bắt đầu.',
  'auth.registrationAccepted': 'Đã gửi yêu cầu đăng ký',
  'auth.registrationGuidance':
    'Hãy thử đăng nhập bằng tên người dùng và mật khẩu bạn vừa gửi. Nếu email này đã có tài khoản, thông tin mới sẽ không có hiệu lực. Hãy đăng nhập bằng tài khoản ban đầu hoặc khôi phục mật khẩu. Nếu ứng dụng có hướng dẫn xác minh, hãy làm theo trước khi đăng nhập.',
  'auth.forgotTitle': 'Quên mật khẩu',
  'auth.forgotDescription':
    'Nhập email của bạn, chúng tôi sẽ gửi liên kết đặt lại nếu tài khoản tồn tại.',
  'auth.passwordResetUnavailable':
    'Chưa bật tính năng tự đặt lại mật khẩu. Hãy liên hệ quản trị viên để đặt lại mật khẩu.',
  'auth.capabilityLoadFailed':
    'Không thể kiểm tra tính năng đặt lại mật khẩu có khả dụng hay không.',
  'auth.retry': 'Thử lại',
  'auth.loading': 'Đang tải',
  'auth.resetDescription': 'Chọn mật khẩu mới cho tài khoản của bạn.',
  'auth.resetTitle': 'Đặt lại mật khẩu',
  'auth.identifier': 'Tên người dùng hoặc email',
  'auth.password': 'Mật khẩu',
  'auth.signIn': 'Đăng nhập',
  'auth.signingIn': 'Đang đăng nhập…',
  'auth.hidePassword': 'Ẩn mật khẩu',
  'auth.showPassword': 'Hiện mật khẩu',
  'auth.forgotLink': 'Quên mật khẩu?',
  'auth.noAccount': 'Chưa có tài khoản?',
  'auth.signUp': 'Đăng ký',
  'auth.createAccount': 'Tạo tài khoản',
  'auth.creatingAccount': 'Đang tạo tài khoản…',
  'auth.name': 'Họ tên',
  'auth.username': 'Tên người dùng',
  'auth.email': 'Email',
  'auth.confirmPassword': 'Xác nhận mật khẩu',
  'auth.existingAccount': 'Đã có tài khoản?',
  'auth.passwordMismatch': 'Mật khẩu không khớp.',
  'auth.resetting': 'Đang đặt lại…',
  'auth.newPassword': 'Mật khẩu mới',
  'auth.confirmNewPassword': 'Xác nhận mật khẩu mới',
  'auth.invalidResetLink':
    'Liên kết đặt lại mật khẩu này không hợp lệ hoặc đã hết hạn.',
  'auth.backToSignIn': 'Quay lại đăng nhập',
  'auth.sendResetLink': 'Gửi liên kết đặt lại',
  'auth.sending': 'Đang gửi…',
  'auth.resetSent': 'Nếu tài khoản tồn tại, liên kết đặt lại đã được gửi.',
  'auth.rememberPassword': 'Bạn nhớ mật khẩu?',
  'auth.methods': 'Phương thức đăng nhập',
  'auth.or': 'Hoặc tiếp tục với',
  'auth.continueWith': 'Tiếp tục với {provider}',
  'auth.about': 'Về ứng dụng này',
  'auth.platform': 'Nền tảng ứng dụng thuần AI',
  'auth.marketingTitleFirst': 'AI + NocoBase',
  'auth.marketingTitleSecond': 'Build reliable business systems',
  'auth.marketingDescription':
    'Trao cho AI một framework giao diện linh hoạt để định hình từng trải nghiệm, trong khi NocoBase bảo vệ dữ liệu, quyền hạn và việc quản trị bên dưới.',
  'auth.frontend': 'Giao diện thuần AI',
  'auth.frontendDescription':
    'Tự do kết hợp giao diện trên một framework linh hoạt.',
  'auth.foundation': 'Nền móng NocoBase',
  'auth.foundationDescription':
    'Dữ liệu, kiểm soát truy cập và quản trị đáng tin cậy.',
  'auth.extensible': 'Khả năng mở rộng',
  'auth.extensibleDescription':
    'Tùy chỉnh qua cấu hình, điểm mở rộng, plugin hoặc tiếp quản từng phần mã nguồn.',
  'auth.marketingFooter': 'Tự do ở bên trên. Vững tin ở bên dưới.',
  'status.loading': 'Đang tải',
  'status.refreshing': 'Đang làm mới',
  'status.loadingPage': 'Đang tải trang',
  'status.denied': 'Không có quyền truy cập',
  'status.pageFailed': 'Không thể tải trang',
  'status.retry': 'Thử lại',
  'status.reloadPage': 'Tải lại trang',
  'status.retryFailedDescription':
    'Vẫn không thể tải. Tải lại toàn bộ trang có thể giúp ích; các thay đổi chưa lưu trên trang này có thể bị mất.',
  'navigation.brandHome': 'Trang chủ NocoBase',
  'routeOverlay.close': 'Đóng',
  'routeOverlay.discardTitle': 'Hủy các thay đổi?',
  'routeOverlay.discardDescription':
    'Các thay đổi của bạn chưa được lưu và sẽ bị mất.',
  'routeOverlay.keepEditing': 'Tiếp tục chỉnh sửa',
  'routeOverlay.discard': 'Hủy thay đổi',
  'status.deniedDescription': 'Bạn không có quyền truy cập {{label}}.',
  'status.deniedPage': 'Bạn không có quyền truy cập trang này.',
  'status.routeFailedDescription':
    'Không thể tải route {{label}} từ {{packageName}}.',
  shell: {
    basedOnTemplate: 'Dựa trên mẫu {{name}} v{{version}}',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'Build reliable business systems',
  },
  home: {
    platform: 'NocoBase · Nền tảng ứng dụng thuần AI',
    title: 'Hãy mô tả, tác tử của bạn sẽ xây dựng',
    description:
      'Ứng dụng này được phát triển bằng cách trò chuyện với tác tử lập trình của bạn. Hãy nói nhu cầu nghiệp vụ bằng lời thường, tác tử sẽ viết trang, mô hình dữ liệu, API và quy trình nghiệp vụ trong dự án này.',
    steps: {
      describe: {
        title: 'Mô tả nhu cầu',
        description: 'Nói rõ ai sử dụng, lưu dữ liệu gì và điều gì cần xảy ra.',
      },
      build: {
        title: 'Để tác tử xây dựng',
        description:
          'Tác tử đọc dự án này cùng các tính năng có sẵn, rồi viết mã.',
      },
      review: {
        title: 'Kiểm tra và tinh chỉnh',
        description:
          'Làm mới trang để dùng thử, rồi yêu cầu thay đổi theo cách tương tự.',
      },
    },
    example: {
      title: 'Hãy thử một yêu cầu như sau',
      text: 'Xây dựng ứng dụng đơn mua hàng.\n\nMỗi đơn có số đơn, mặt hàng, người đề nghị, số tiền và trạng thái phê duyệt. Người đề nghị tạo đơn và chỉ thấy đơn của mình; người duyệt thấy mọi đơn đang chờ và phê duyệt hoặc từ chối.\nSau khi có quyết định, thông báo cho người đề nghị trong hộp thư đến kèm liên kết đến đơn.',
      hint: 'Dán vào Claude Code, Codex, Cursor hoặc bất kỳ tác tử lập trình nào được mở trong dự án này.',
    },
    capabilitiesTitle: 'Tính năng có sẵn',
    capabilitiesDescription:
      'Tác tử của bạn dùng trực tiếp các tính năng này thay vì tự xây từ đầu. Mở một mục để lấy câu lệnh có thể sửa và sao chép.',
    capabilitiesDescriptionWithNotEnabled:
      'Các tính năng này đi kèm ứng dụng và được tác tử dùng lại khi xây dựng. Những mục ghi Chưa bật đã được cài sẵn: mở một mục để xem cách bật.',
    notEnabled: 'Chưa bật',
    notEnabledLabel: '{{title}}, chưa bật. Xem cách bật',
    prompt: {
      copy: 'Sao chép',
      copiedShort: 'Đã sao chép',
      copied: 'Đã sao chép câu lệnh',
      copyFailed: 'Không thể sao chép. Hãy chọn văn bản và sao chép thủ công.',
    },
    capabilities: {
      auth: {
        title: 'Xác thực',
        description:
          'Đăng nhập, đăng ký, đặt lại mật khẩu và đăng nhập một lần của công ty.',
      },

      authorization: {
        title: 'Phân quyền',
        description:
          'Kiểm soát ai được mở trang nào, thực hiện thao tác nào và xem hồ sơ nào.',
      },
      workflow: {
        title: 'Quy trình',
        description:
          'Đưa hồ sơ nghiệp vụ qua các giai đoạn, có chờ đợi, hết hạn, thử lại và lịch sử ai đã làm gì.',
      },
      approvals: {
        title: 'Phê duyệt',
        description:
          'Gửi và xử lý phê duyệt, xem hồ sơ và quản lý các quy trình có phiên bản.',
      },
      scheduler: {
        title: 'Tác vụ định kỳ',
        description:
          'Chạy công việc nghiệp vụ vào thời điểm định sẵn, và xem lần chạy tiếp theo cùng kết quả.',
      },
      notification: {
        title: 'Thông báo',
        description:
          'Gửi tin nhắn trong ứng dụng, email hoặc tin nhắn bot nhóm khi có sự kiện xảy ra.',
      },
      mail: {
        title: 'Thư điện tử',
        description:
          'Kết nối hộp thư cá nhân, rồi đọc, trả lời và gửi email nghiệp vụ.',
      },
      file: {
        title: 'Tệp',
        description:
          'Tải tệp lên, đính kèm vào hồ sơ, và xem trước hoặc tải xuống.',
      },

      agents: {
        title: 'AI Agent',
        description:
          'Trợ lý trò chuyện tích hợp sẵn, có kỹ năng, lựa chọn mô hình và theo dõi mức sử dụng.',
      },
      knowledge: {
        title: 'Cơ sở tri thức',
        description:
          'Sắp xếp tài liệu và quy định của nhóm, tìm kiếm theo ngữ nghĩa và cung cấp cho AI Agent làm ngữ cảnh.',
      },
      users: {
        title: 'Người dùng',
        description: 'Mời thành viên, quản lý tài khoản và phòng ban.',
      },
      apiKeys: {
        title: 'Khóa API',
        description:
          'Cấp khóa cho các tích hợp và tập lệnh, xem lại hoặc thu hồi bất cứ lúc nào.',
      },
      databaseExplorer: {
        title: 'Trình khám phá cơ sở dữ liệu',
        description:
          'Xem ở chế độ chỉ đọc các bảng, trường, chỉ mục và ràng buộc trong cơ sở dữ liệu của ứng dụng.',
      },
      appearance: {
        title: 'Giao diện và ngôn ngữ',
        description:
          'Chuyển đổi chủ đề, chế độ sáng hoặc tối và ngôn ngữ giao diện.',
      },
    },
  },

  appearance: {
    title: 'Chủ đề',
    mode: 'Chế độ màu',
    preset: 'Chủ đề',
    light: 'Sáng',
    dark: 'Tối',
    system: 'Theo hệ thống',
    themes: { default: 'Thoáng', compact: 'Gọn' },
    saveFailed: 'Không thể lưu tùy chọn của bạn. Vui lòng thử lại.',
  },
  app: {
    title: 'NocoBase',
  },
  actions: {
    close: 'Đóng',
    done: 'Xong',
    save: 'Lưu',
    cancel: 'Hủy',
    confirm: 'Xác nhận',
    language: 'Ngôn ngữ',
  },
  notices: {
    serverLocaleFallback:
      'Máy chủ không hỗ trợ ngôn ngữ này, nên thông điệp của máy chủ sẽ dùng tiếng Anh.',
    languageChangeFailed:
      'Không thể hoàn tất việc đổi ngôn ngữ. Vui lòng thử lại.',
  },
  account: {
    signOutFailed: 'Không thể đăng xuất. Vui lòng thử lại.',
    openMenu: 'Mở menu tài khoản',
    fallback: 'Tài khoản',
    signOut: 'Đăng xuất',
    signingOut: 'Đang đăng xuất…',
  },
  navigation: {
    resources: 'Tài nguyên',
    home: 'Trang chủ',
    open: 'Mở điều hướng',
    close: 'Đóng điều hướng',
    expand: 'Mở rộng điều hướng',
    collapse: 'Thu gọn điều hướng',
    toggle: 'Mở rộng hoặc thu gọn điều hướng',
    label: 'Điều hướng ứng dụng',
    description: 'Đi đến một trang của ứng dụng này.',
    breadcrumb: 'Đường dẫn',
    breadcrumbMore: 'Hiện các cấp ở giữa',
    moreActions: 'Thao tác khác',
    back: 'Quay lại',
    backTo: 'Quay lại {{label}}',
  },
  dataTable: {
    noResults: 'Không có kết quả',
    sortAscending: 'Tăng dần',
    sortDescending: 'Giảm dần',
    sort: 'Sắp xếp',
    sortBy: 'Sắp xếp theo',
    filters: 'Bộ lọc',
    filtersApplied: 'Bộ lọc ({{count}})',
    selectPage: 'Chọn tất cả trên trang này',
    hideColumn: 'Ẩn',
    view: 'Hiển thị',
    toggleColumns: 'Ẩn/hiện cột',
    selectedCount: 'Đã chọn {{selected}} / {{total}} dòng.',
    rowsPerPage: 'Số dòng mỗi trang',
    pageOf: 'Trang {{page}} / {{pageCount}}',
    firstPage: 'Đến trang đầu',
    previousPage: 'Đến trang trước',
    nextPage: 'Đến trang sau',
    lastPage: 'Đến trang cuối',
    filter: 'Lọc',
    conditionField: 'Trường',
    conditionOp: 'Điều kiện',
    conditionValue: 'Giá trị',
    addCondition: 'Thêm bộ lọc',
    removeCondition: 'Xóa {{condition}}',
    ops: {
      eq: 'bằng',
      ne: 'khác',
      contains: 'chứa',
      gte: 'ít nhất',
      lte: 'nhiều nhất',
      empty: 'trống',
      notEmpty: 'không trống',
    },
    resizeColumn: 'Kéo để đổi độ rộng; nhấp đúp để vừa với nội dung',
  },
  datePicker: {
    placeholder: 'Chọn ngày',
    rangePlaceholder: 'Chọn khoảng ngày',
    clear: 'Xóa',
  },
};

export default systemViVN;
