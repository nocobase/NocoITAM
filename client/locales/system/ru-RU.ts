import settings from './settings-ru-RU.js';
import type { SystemResource } from './en-US.js';
import deviceApprovalRuRU from '#extensions/nocobase-device-approval/locales/ru-RU';

/** The Russian copy of what the template ships; see `./en-US.ts`. */
const systemRuRU: SystemResource = {
  'network.offline': 'Нет подключения к сети. Проверьте сетевое соединение.',
  'network.unstable':
    'Сетевое соединение нестабильно, поэтому страницы пока не обновляются автоматически. Повторное подключение…',
  'network.retry': 'Повторить сейчас',
  'network.showMore': 'Показать уведомление полностью',
  'network.showLess': 'Свернуть',
  'navigation.contentFailed': 'Не удалось загрузить эту навигацию.',
  databaseExplorer: {
    title: 'Обозреватель баз данных',
    description:
      'Просмотр подключений к базам данных, таблиц и полей приложения.',
    connection: 'Подключение',
    chooseConnection: 'Выберите подключение',
    defaultConnection: 'По умолчанию',
    schemaManagement: {
      managed: 'Управляется приложением',
      external: 'Управляется извне',
    },
    tables: 'Таблицы',
    tablesIn: 'Таблицы в {{connection}}',
    searchTables: 'Поиск по имени или заголовку таблицы',
    clearSearch: 'Очистить поиск',
    tableCount_one: '{{count}} таблица',
    tableCount_few: '{{count}} таблицы',
    tableCount_many: '{{count}} таблиц',
    tableCount_other: '{{count}} таблицы',
    tablesMatched_one: 'Совпадений: {{count}} из {{total}}',
    tablesMatched_few: 'Совпадений: {{count}} из {{total}}',
    tablesMatched_many: 'Совпадений: {{count}} из {{total}}',
    tablesMatched_other: 'Совпадений: {{count}} из {{total}}',
    loadingTables_one: 'Загрузка таблиц… прочитано: {{count}}',
    loadingTables_few: 'Загрузка таблиц… прочитано: {{count}}',
    loadingTables_many: 'Загрузка таблиц… прочитано: {{count}}',
    loadingTables_other: 'Загрузка таблиц… прочитано: {{count}}',
    truncated_one:
      'Показана только первая {{count}} таблица; поиск охватывает только её.',
    truncated_few:
      'Показаны только первые {{count}} таблицы; поиск охватывает только эти таблицы.',
    truncated_many:
      'Показаны только первые {{count}} таблиц; поиск охватывает только эти таблицы.',
    truncated_other:
      'Показаны только первые {{count}} таблицы; поиск охватывает только эти таблицы.',
    partial_one:
      'Загрузка прервана после {{count}} таблицы; поиск охватывает только загруженные таблицы.',
    partial_few:
      'Загрузка прервана после {{count}} таблиц; поиск охватывает только загруженные таблицы.',
    partial_many:
      'Загрузка прервана после {{count}} таблиц; поиск охватывает только загруженные таблицы.',
    partial_other:
      'Загрузка прервана после {{count}} таблицы; поиск охватывает только загруженные таблицы.',
    selectedHidden: 'Открытая таблица «{{table}}» не соответствует поиску.',
    kind: {
      table: 'Таблица',
      view: 'Представление',
      materializedView: 'Материализованное представление',
    },
    kindLabel: 'Вид',
    collectionName: 'Имя',
    tableName: 'Таблица',
    schema: 'Схема',
    fields: 'Поля',
    fieldsOf: 'Поля таблицы {{table}}',
    searchFields: 'Поиск по имени, заголовку или типу поля',
    fieldCount_one: '{{count}} поле',
    fieldCount_few: '{{count}} поля',
    fieldCount_many: '{{count}} полей',
    fieldCount_other: '{{count}} поля',
    fieldsMatched_one: 'Совпадений: {{count}} из {{total}}',
    fieldsMatched_few: 'Совпадений: {{count}} из {{total}}',
    fieldsMatched_many: 'Совпадений: {{count}} из {{total}}',
    fieldsMatched_other: 'Совпадений: {{count}} из {{total}}',
    column: {
      field: 'Поле',
      type: 'Тип',
      nullable: 'Допускает NULL',
      references: 'Ссылается на',
    },
    primaryKey: 'Первичный ключ',
    yes: 'Да',
    no: 'Нет',
    notReported: 'Не указано',
    notApplicable: 'Неприменимо',
    relationNullable: 'Связь, а не столбец',
    nullableTag: {
      yes: 'Допускает NULL',
      no: 'Не допускает NULL',
      unknown: 'Допустимость NULL не указана',
    },
    none: 'Нет',
    warnings_one: '{{count}} замечание проверки',
    warnings_few: '{{count}} замечания проверки',
    warnings_many: '{{count}} замечаний проверки',
    warnings_other: '{{count}} замечания проверки',
    warningDescription: 'Некоторые сведения могут быть неполными.',
    backToTables: 'Все таблицы',
    selectTable: 'Выберите таблицу, чтобы увидеть её поля.',
    loading: 'Загрузка',
    signIn: 'Войти',
    retry: 'Повторить',
    notice: {
      unauthenticated: 'Сеанс истёк',
      forbidden: 'У вас нет разрешения на просмотр баз данных',
      connectionNotFound: 'Такого подключения не существует',
      tableNotFound: 'В этом подключении нет такой таблицы',
      unavailable: 'База данных сейчас недоступна',
      failed: 'Не удалось загрузить сведения о базе данных',
      noConnections: 'Подключения к базам данных не настроены',
      noTables: 'В этом подключении нет таблиц',
      noFields: 'В этой таблице нет полей',
      unresolvable:
        'Сохранённое определение этой таблицы не совпадает с базой данных, поэтому её нельзя показать. Попросите администратора согласовать их.',
      nameConflict:
        'Имя одной из таблиц не соответствует правилам именования подключения, или две таблицы получают по ним одно и то же имя, поэтому список таблиц показать нельзя. Переименуйте таблицу или измените настройки именования подключения.',
      tableNameConflict:
        'Имя этой таблицы не соответствует правилам именования подключения или совпадает по ним с именем другой таблицы, поэтому показать сведения о ней нельзя. Переименуйте таблицу или измените настройки именования подключения.',
      readDenied: 'Учётной записи базы данных не разрешено читать эту схему',
      invalidRequest: 'База данных отклонила этот запрос',
      timeout: 'База данных не ответила вовремя',
    },
    hint: {
      noConnections:
        'Добавьте подключение в database.connections файла config.yml и перезапустите приложение.',
      noTables:
        'Таблицы появятся здесь, когда будут созданы в этой базе данных.',
      noFields: 'Поля появятся здесь, когда будут добавлены в эту таблицу.',
    },
    refresh: 'Обновить',
    tableComment: 'Комментарий:',
    structureView: 'Вид структуры',
    view: {
      logical: 'Логическое определение',
      physical: 'Физическая структура',
    },
    attribute: {
      default: 'По умолчанию: {{value}}',
      autoIncrement: 'Автоинкремент',
      unique: 'Уникальное',
      length: 'Длина {{value}}',
      precision: 'Точность {{value}}',
      values_one: '{{count}} вариант',
      values_other: '{{count}} варианта',
      values_few: '{{count}} варианта',
      values_many: '{{count}} вариантов',
    },
    relation: {
      belongsTo: 'Многие к одному',
      hasOne: 'Один к одному',
      hasMany: 'Один ко многим',
      belongsToMany: 'Многие ко многим',
    },
    indexes: 'Индексы',
    constraints: 'Ограничения',
    itemCount_one: '{{count}} элемент',
    itemCount_other: '{{count}} элемента',
    index: {
      partial: 'Частичный',
      valid: 'Действителен',
      invalid: 'Недействителен',
    },
    sql: {
      viewDefinition: 'Определение представления (SQL только для чтения)',
      copy: 'Копировать SQL',
      copied: 'SQL скопирован',
      copyFailed: 'Не удалось скопировать SQL',
      expand: 'Показать всё',
      collapse: 'Свернуть',
    },
    physical: {
      loading: 'Чтение физической структуры',
      columns: 'Столбцы',
      foreignKeys: 'Внешние ключи',
      indexes: 'Индексы',
      constraints: 'Ограничения уникальности и проверки',
      noDefault: 'Без значения по умолчанию',
    },
    warning: {
      partial: 'Прочитано лишь частично: {{aspect}}.',
      incomplete: 'Прочитано лишь частично: {{aspect}}.',
      unsupported: 'Эта база данных не предоставляет сведения: {{aspect}}.',
      jsonDefault:
        'Значение по умолчанию поля JSON не является допустимым JSON; оно показано так, как записано в базе данных.',
    },
    aspect: {
      columns: 'столбцы',
      primaryKey: 'первичный ключ',
      uniqueConstraints: 'ограничения уникальности',
      indexes: 'индексы',
      foreignKeys: 'внешние ключи',
      checkConstraints: 'ограничения проверки',
      comments: 'комментарии',
      viewDefinition: 'определение представления',
      unknown: 'структура',
    },
    itemCount_few: '{{count}} элемента',
    itemCount_many: '{{count}} элементов',
  },
  pendingFeedback: {
    working: 'Выполняется…',
    longWait:
      'Это занимает больше времени, чем обычно. Можно продолжить ожидание.',
  },
  taskProgress: {
    queued: 'Ожидает запуска',
    running: 'Выполняется',
    completed: 'Завершено',
    failed: 'Ошибка',
    canceled: 'Отменено',
    count: '{{processed}} из {{total}}',
    processed: 'Обработано: {{processed}}',
    background: 'Задача продолжит выполняться, если вы покинете эту страницу.',
  },
  listFeedback: {
    loading: 'Загрузка',
    forbidden: 'Доступ запрещён',
    unauthenticated: 'Сеанс истёк',
    refreshFailed: 'Не удалось обновить; показаны прежние данные',
    retry: 'Повторить',
    retrying: 'Повтор…',
    clear: 'Сбросить фильтры',
    signIn: 'Войти',
  },
  flowDiagram: {
    controls: 'Управление схемой',
    fitView: 'Вписать в экран',
    fullscreen: 'Во весь экран',
    exitFullscreen: 'Выйти из полноэкранного режима',
    escapeHint: 'Нажмите Escape, чтобы выйти',
    leavesTo: 'Переходит в',
    arrivesFrom: 'Приходит из',
    otherRoutes: 'Другие переходы',
    minimap: 'Обзор схемы',

    configure: 'Настроить',
    overview: 'Обзор схемы',
    actualSize: 'Фактический размер',
    states: 'Состояния',
    transitions: 'Переходы',
    configurable: 'Параметры',
    current: 'Текущее',
    visited: 'Пройдено',
    initial: 'Начальное',
    final: 'Конечное',
    state: 'Состояние',
    zoomOut: 'Уменьшить',
    zoomIn: 'Увеличить',
    fit: 'Вписать в экран',

    empty: 'Нет состояний для отображения.',
    loading: 'Построение схемы…',
    failed: 'Не удалось построить эту схему.',
    nodeHelp: 'Нажмите Enter или Пробел, чтобы выбрать состояние.',
    edgeHelp: 'Нажмите Enter или Пробел, чтобы выбрать переход.',
  },
  settings,

  'auth.passwordResetSuccess': 'Пароль сброшен. Войдите с новым паролем.',
  'auth.requestNewResetLink': 'Запросить новую ссылку',

  // The UI Library block of the `/device` page; the keys below may reword it.
  ...deviceApprovalRuRU,
  'auth.welcome': 'С возвращением',
  'auth.loginDescription':
    'Войдите, указав имя пользователя или адрес электронной почты и пароль.',
  'auth.registerTitle': 'Создание учётной записи',
  'auth.registerDescription': 'Создайте учётную запись, чтобы начать работу.',
  'auth.registrationAccepted': 'Запрос на регистрацию отправлен',
  'auth.registrationGuidance':
    'Попробуйте войти с указанными именем пользователя и паролем. Если для этого адреса эл. почты уже есть учётная запись, новые данные не вступят в силу. Войдите с исходной учётной записью или восстановите пароль. Перед входом выполните инструкции по подтверждению, если приложение их предоставило.',
  'auth.forgotTitle': 'Восстановление пароля',
  'auth.forgotDescription':
    'Введите адрес электронной почты. Если учётная запись существует, мы отправим ссылку для сброса пароля.',
  'auth.passwordResetUnavailable':
    'Самостоятельный сброс пароля не включён. Чтобы сбросить пароль, обратитесь к администратору.',
  'auth.capabilityLoadFailed':
    'Не удалось проверить, доступен ли сброс пароля.',
  'auth.retry': 'Повторить',
  'auth.loading': 'Загрузка',
  'auth.resetDescription': 'Задайте новый пароль для своей учётной записи.',
  'auth.resetTitle': 'Сброс пароля',
  'auth.identifier': 'Имя пользователя или эл. почта',
  'auth.password': 'Пароль',
  'auth.signIn': 'Войти',
  'auth.signingIn': 'Выполняется вход…',
  'auth.hidePassword': 'Скрыть пароль',
  'auth.showPassword': 'Показать пароль',
  'auth.forgotLink': 'Забыли пароль?',
  'auth.noAccount': 'Нет учётной записи?',
  'auth.signUp': 'Зарегистрироваться',
  'auth.createAccount': 'Создать учётную запись',
  'auth.creatingAccount': 'Создание учётной записи…',
  'auth.name': 'Имя',
  'auth.username': 'Имя пользователя',
  'auth.email': 'Эл. почта',
  'auth.confirmPassword': 'Подтверждение пароля',
  'auth.existingAccount': 'Уже есть учётная запись?',
  'auth.passwordMismatch': 'Пароли не совпадают.',
  'auth.resetting': 'Сброс…',
  'auth.newPassword': 'Новый пароль',
  'auth.confirmNewPassword': 'Подтверждение нового пароля',
  'auth.invalidResetLink':
    'Ссылка для сброса пароля недействительна или срок её действия истёк.',
  'auth.backToSignIn': 'Вернуться ко входу',
  'auth.sendResetLink': 'Отправить ссылку',
  'auth.sending': 'Отправка…',
  'auth.resetSent':
    'Если учётная запись существует, ссылка для сброса пароля отправлена.',
  'auth.rememberPassword': 'Вспомнили пароль?',
  'auth.methods': 'Способы входа',
  'auth.or': 'Или продолжите с помощью',
  'auth.continueWith': 'Продолжить с {provider}',
  'auth.about': 'О приложении',
  'auth.platform': 'ИИ-нативная платформа приложений',
  'auth.marketingTitleFirst': 'AI + NocoBase',
  'auth.marketingTitleSecond': 'Build reliable business systems',
  'auth.marketingDescription':
    'ИИ получает гибкий фронтенд-фреймворк, чтобы создавать любой интерфейс, а NocoBase защищает данные, права доступа и управление под ним.',
  'auth.frontend': 'ИИ-нативный фронтенд',
  'auth.frontendDescription':
    'Свободно собирайте интерфейсы на гибком фреймворке.',
  'auth.foundation': 'Основа NocoBase',
  'auth.foundationDescription':
    'Надёжные данные, контроль доступа и управление.',
  'auth.extensible': 'Расширяемость',
  'auth.extensibleDescription':
    'Настраивайте через конфигурацию, точки расширения, плагины или перенос отдельных частей исходного кода.',
  'auth.marketingFooter': 'Свобода сверху. Уверенность в основе.',
  'status.loading': 'Загрузка',
  'status.refreshing': 'Обновление',
  'status.loadingPage': 'Загрузка страницы',
  'status.denied': 'Доступ запрещён',
  'status.pageFailed': 'Не удалось загрузить страницу',
  'status.retry': 'Повторить',
  'status.reloadPage': 'Перезагрузить страницу',
  'status.retryFailedDescription':
    'Загрузить по-прежнему не удаётся. Может помочь перезагрузка всей страницы; несохранённые изменения на этой странице могут быть потеряны.',
  'navigation.brandHome': 'Главная NocoBase',
  'routeOverlay.close': 'Закрыть',
  'routeOverlay.discardTitle': 'Отменить изменения?',
  'routeOverlay.discardDescription': 'Изменения не сохранены и будут потеряны.',
  'routeOverlay.keepEditing': 'Продолжить редактирование',
  'routeOverlay.discard': 'Отменить изменения',
  'status.deniedDescription': 'У вас нет разрешения на доступ к {{label}}.',
  'status.deniedPage': 'У вас нет разрешения на доступ к этой странице.',
  'status.routeFailedDescription':
    'Не удалось загрузить маршрут {{label}} из {{packageName}}.',
  shell: {
    basedOnTemplate: 'На основе шаблона {{name}} v{{version}}',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'Build reliable business systems',
  },
  home: {
    platform: 'NocoBase · ИИ-нативная платформа приложений',
    title: 'Опишите задачу — агент её реализует',
    description:
      'Это приложение разрабатывается в диалоге с агентом для программирования. Расскажите простыми словами, что нужно бизнесу, и агент напишет в этом проекте страницы, модели данных, API и бизнес-процессы.',
    steps: {
      describe: {
        title: 'Опишите потребность',
        description:
          'Расскажите, кто будет пользоваться, какие данные хранить и что должно происходить.',
      },
      build: {
        title: 'Агент строит',
        description:
          'Он изучает этот проект и его встроенные возможности, а затем пишет код.',
      },
      review: {
        title: 'Проверьте и доработайте',
        description:
          'Обновите страницу, чтобы попробовать, и так же попросите внести изменения.',
      },
    },
    example: {
      title: 'Попробуйте такой запрос',
      text: 'Создай приложение для заявок на закупку.\n\nУ заявки есть номер, позиция, заявитель, сумма и статус согласования. Заявители создают заявки и видят только свои; согласующие видят все ожидающие заявки и согласуют или отклоняют их.\nПосле решения уведоми заявителя во «Входящих» со ссылкой на заявку.',
      hint: 'Вставьте его в Claude Code, Codex, Cursor или любой другой агент для программирования, открытый в этом проекте.',
    },
    capabilitiesTitle: 'Встроенные возможности',
    capabilitiesDescription:
      'Агент использует их напрямую, а не создаёт с нуля. Откройте любую, чтобы получить промпт, который можно изменить и скопировать.',
    capabilitiesDescriptionWithNotEnabled:
      'Эти функции поставляются с приложением, и агент использует их при разработке. Отмеченные «Не включено» уже установлены: откройте, чтобы узнать, как включить.',
    notEnabled: 'Не включено',
    notEnabledLabel: '{{title}}, не включено. Как включить',
    prompt: {
      copy: 'Копировать',
      copiedShort: 'Скопировано',
      copied: 'Промпт скопирован',
      copyFailed:
        'Не удалось скопировать. Выделите текст и скопируйте его вручную.',
    },
    capabilities: {
      auth: {
        title: 'Аутентификация',
        description:
          'Вход, регистрация, сброс пароля и корпоративный единый вход.',
      },

      authorization: {
        title: 'Разрешения',
        description:
          'Определяйте, кто может открывать какие страницы, выполнять какие действия и видеть какие записи.',
      },
      workflow: {
        title: 'Рабочие процессы',
        description:
          'Проводите бизнес-записи по этапам с ожиданием, тайм-аутами, повторами и историей того, кто что сделал.',
      },
      approvals: {
        title: 'Согласования',
        description:
          'Отправляйте и обрабатывайте согласования, просматривайте записи и управляйте версиями процессов.',
      },
      scheduler: {
        title: 'Запланированные задачи',
        description:
          'Выполняйте бизнес-задачи в заданное время и смотрите следующий запуск и его результаты.',
      },
      notification: {
        title: 'Уведомления',
        description:
          'Отправляйте сообщения в приложении, письма или сообщения групповых ботов, когда что-то происходит.',
      },
      mail: {
        title: 'Почта',
        description:
          'Подключайте личные почтовые ящики, читайте рабочую почту, отвечайте и отправляйте письма.',
      },
      file: {
        title: 'Файлы',
        description:
          'Загружайте файлы, прикрепляйте их к записям, просматривайте и скачивайте.',
      },

      agents: {
        title: 'AI Agent',
        description:
          'Встроенный помощник для общения с навыками, выбором модели и учётом использования.',
      },
      knowledge: {
        title: 'База знаний',
        description:
          'Упорядочивайте документы и правила команды, ищите их по смыслу и передавайте AI Agent в качестве контекста.',
      },
      users: {
        title: 'Пользователи',
        description:
          'Приглашайте участников, управляйте учётными записями и отделами.',
      },
      apiKeys: {
        title: 'Ключи API',
        description:
          'Выпускайте ключи для интеграций и скриптов, просматривайте и отзывайте их в любое время.',
      },
      databaseExplorer: {
        title: 'Обозреватель базы данных',
        description:
          'Просматривайте таблицы, поля, индексы и ограничения баз данных приложения в режиме только для чтения.',
      },
      appearance: {
        title: 'Внешний вид и язык',
        description:
          'Переключайте тему, светлый или тёмный режим и язык интерфейса.',
      },
    },
  },

  appearance: {
    title: 'Тема',
    mode: 'Цветовой режим',
    preset: 'Тема',
    light: 'Светлая',
    dark: 'Тёмная',
    system: 'Как в системе',
    themes: { default: 'Просторная', compact: 'Компактная' },
    saveFailed: 'Не удалось сохранить настройку. Повторите попытку.',
  },
  app: {
    title: 'NocoBase',
  },
  actions: {
    close: 'Закрыть',
    done: 'Готово',
    save: 'Сохранить',
    cancel: 'Отмена',
    confirm: 'Подтвердить',
    language: 'Язык',
  },
  notices: {
    serverLocaleFallback:
      'Сервер не поддерживает этот язык, поэтому его сообщения будут на английском.',
    languageChangeFailed: 'Не удалось сменить язык. Повторите попытку.',
  },
  account: {
    signOutFailed: 'Не удалось выйти. Повторите попытку.',
    openMenu: 'Открыть меню учётной записи',
    fallback: 'Учётная запись',
    signOut: 'Выйти',
    signingOut: 'Выполняется выход…',
  },
  navigation: {
    resources: 'Ресурсы',
    home: 'Главная',
    open: 'Открыть навигацию',
    close: 'Закрыть навигацию',
    expand: 'Развернуть навигацию',
    collapse: 'Свернуть навигацию',
    toggle: 'Развернуть или свернуть навигацию',
    label: 'Навигация по приложению',
    description: 'Перейти на страницу этого приложения.',
    breadcrumb: 'Навигационная цепочка',
    breadcrumbMore: 'Показать промежуточные уровни',
    moreActions: 'Другие действия',
    back: 'Назад',
    backTo: 'Назад: {{label}}',
  },
  dataTable: {
    noResults: 'Нет результатов',
    sortAscending: 'По возр.',
    sortDescending: 'По убыв.',
    sort: 'Сортировка',
    sortBy: 'Сортировать по',
    filters: 'Фильтры',
    filtersApplied: 'Фильтры ({{count}})',
    selectPage: 'Выбрать все на этой странице',
    hideColumn: 'Скрыть',
    view: 'Вид',
    toggleColumns: 'Столбцы',
    selectedCount: 'Выбрано строк: {{selected}} из {{total}}.',
    rowsPerPage: 'Строк на странице',
    pageOf: 'Страница {{page}} из {{pageCount}}',
    firstPage: 'На первую страницу',
    previousPage: 'На предыдущую страницу',
    nextPage: 'На следующую страницу',
    lastPage: 'На последнюю страницу',
    filter: 'Фильтр',
    conditionField: 'Поле',
    conditionOp: 'Условие',
    conditionValue: 'Значение',
    addCondition: 'Добавить фильтр',
    removeCondition: 'Удалить {{condition}}',
    ops: {
      eq: 'равно',
      ne: 'не равно',
      contains: 'содержит',
      gte: 'не меньше',
      lte: 'не больше',
      empty: 'пусто',
      notEmpty: 'не пусто',
    },
    resizeColumn:
      'Перетащите, чтобы изменить ширину; двойной щелчок подгоняет её под содержимое',
  },
  datePicker: {
    placeholder: 'Выберите дату',
    rangePlaceholder: 'Выберите период',
    clear: 'Очистить',
  },
};

export default systemRuRU;
