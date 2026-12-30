import settings from './settings-es-ES.js';
import type { SystemResource } from './en-US.js';
import deviceApprovalEsES from '#extensions/nocobase-device-approval/locales/es-ES';

/** The Spanish (Spain) copy of what the template ships; see `./en-US.ts`. */
const systemEsES: SystemResource = {
  'network.offline': 'No tiene conexión. Compruebe la conexión de red.',
  'network.unstable':
    'La conexión de red es inestable, por lo que las páginas no pueden actualizarse automáticamente por ahora. Reconectando…',
  'network.retry': 'Reintentar ahora',
  'network.showMore': 'Mostrar el aviso completo',
  'network.showLess': 'Mostrar menos',
  'navigation.contentFailed': 'No se pudo cargar esta navegación.',
  databaseExplorer: {
    title: 'Explorador de bases de datos',
    description:
      'Consulte las conexiones de base de datos, las tablas y los campos de la aplicación.',
    connection: 'Conexión',
    chooseConnection: 'Elija una conexión',
    defaultConnection: 'Predeterminada',
    schemaManagement: {
      managed: 'Gestionado por la aplicación',
      external: 'Gestionado externamente',
    },
    tables: 'Tablas',
    tablesIn: 'Tablas de {{connection}}',
    searchTables: 'Buscar por nombre o título de la tabla',
    clearSearch: 'Borrar búsqueda',
    tableCount_one: '{{count}} tabla',
    tableCount_other: '{{count}} tablas',
    tablesMatched_one: '{{count}} de {{total}} tablas coincide',
    tablesMatched_other: '{{count}} de {{total}} tablas coinciden',
    loadingTables_one: 'Cargando tablas… {{count}} leída hasta ahora',
    loadingTables_other: 'Cargando tablas… {{count}} leídas hasta ahora',
    truncated_one:
      'Solo se muestra {{count}} tabla; la búsqueda solo abarca esa tabla.',
    truncated_other:
      'Solo se muestran las primeras {{count}} tablas; la búsqueda solo abarca estas tablas.',
    partial_one:
      'La carga se detuvo tras {{count}} tabla; la búsqueda solo abarca esa tabla.',
    partial_other:
      'La carga se detuvo tras {{count}} tablas; la búsqueda solo abarca estas tablas.',
    selectedHidden: 'La tabla abierta «{{table}}» no coincide con la búsqueda.',
    kind: {
      table: 'Tabla',
      view: 'Vista',
      materializedView: 'Vista materializada',
    },
    kindLabel: 'Tipo',
    collectionName: 'Nombre',
    tableName: 'Tabla',
    schema: 'Esquema',
    fields: 'Campos',
    fieldsOf: 'Campos de {{table}}',
    searchFields: 'Buscar por nombre, título o tipo del campo',
    fieldCount_one: '{{count}} campo',
    fieldCount_other: '{{count}} campos',
    fieldsMatched_one: '{{count}} de {{total}} campos coincide',
    fieldsMatched_other: '{{count}} de {{total}} campos coinciden',
    column: {
      field: 'Campo',
      type: 'Tipo',
      nullable: 'Admite nulos',
      references: 'Referencias',
    },
    primaryKey: 'Clave primaria',
    yes: 'Sí',
    no: 'No',
    notReported: 'No indicado',
    notApplicable: 'No aplicable',
    relationNullable: 'Relación, no una columna',
    nullableTag: {
      yes: 'Admite nulos',
      no: 'No nulo',
      unknown: 'No se indica si admite nulos',
    },
    none: 'Ninguna',
    warnings_one: '{{count}} nota de inspección',
    warnings_other: '{{count}} notas de inspección',
    warningDescription: 'Algunos datos pueden estar incompletos.',
    backToTables: 'Todas las tablas',
    selectTable: 'Seleccione una tabla para ver sus campos.',
    loading: 'Cargando',
    signIn: 'Iniciar sesión',
    retry: 'Reintentar',
    notice: {
      unauthenticated: 'La sesión ha caducado',
      forbidden: 'No tiene permiso para consultar las bases de datos',
      connectionNotFound: 'Esta conexión no existe',
      tableNotFound: 'Esta tabla no existe en la conexión',
      unavailable: 'La base de datos no está disponible en este momento',
      failed: 'No se pudo cargar la información de la base de datos',
      noConnections: 'No hay conexiones de base de datos configuradas',
      noTables: 'Esta conexión no tiene tablas',
      noFields: 'Esta tabla no tiene campos',
      unresolvable:
        'La definición guardada de esta tabla no coincide con la base de datos, por lo que no se puede mostrar. Pida a un administrador que las concilie.',
      nameConflict:
        'El nombre de una tabla no cumple las reglas de nomenclatura de la conexión, o dos tablas reciben el mismo nombre según ellas, por lo que no se pueden listar las tablas. Cambie el nombre de la tabla o los ajustes de nomenclatura de la conexión.',
      tableNameConflict:
        'El nombre de esta tabla no cumple las reglas de nomenclatura de la conexión o da el mismo nombre que otra tabla, por lo que no se pueden mostrar sus detalles. Cambie el nombre de la tabla o los ajustes de nomenclatura de la conexión.',
      readDenied:
        'La cuenta de la base de datos no tiene permiso para leer este esquema',
      invalidRequest: 'La base de datos rechazó esta solicitud',
      timeout: 'La base de datos no respondió a tiempo',
    },
    hint: {
      noConnections:
        'Añada una en database.connections de config.yml y reinicie la aplicación.',
      noTables:
        'Las tablas aparecerán aquí cuando se creen en esta base de datos.',
      noFields: 'Los campos aparecerán aquí cuando se añadan a esta tabla.',
    },
    refresh: 'Actualizar',
    tableComment: 'Comentario:',
    structureView: 'Vista de la estructura',
    view: { logical: 'Definición lógica', physical: 'Estructura física' },
    attribute: {
      default: 'Predeterminado: {{value}}',
      autoIncrement: 'Autoincremental',
      unique: 'Único',
      length: 'Longitud {{value}}',
      precision: 'Precisión {{value}}',
      values_one: '{{count}} opción',
      values_other: '{{count}} opciones',
    },
    relation: {
      belongsTo: 'Muchos a uno',
      hasOne: 'Uno a uno',
      hasMany: 'Uno a muchos',
      belongsToMany: 'Muchos a muchos',
    },
    indexes: 'Índices',
    constraints: 'Restricciones',
    itemCount_one: '{{count}} elemento',
    itemCount_other: '{{count}} elementos',
    index: { partial: 'Parcial', valid: 'Válido', invalid: 'No válido' },
    sql: {
      viewDefinition: 'Definición de la vista (SQL de solo lectura)',
      copy: 'Copiar SQL',
      copied: 'SQL copiado',
      copyFailed: 'No se pudo copiar el SQL',
      expand: 'Mostrar todo',
      collapse: 'Mostrar menos',
    },
    physical: {
      loading: 'Leyendo la estructura física',
      columns: 'Columnas',
      foreignKeys: 'Claves foráneas',
      indexes: 'Índices',
      constraints: 'Restricciones de unicidad y de comprobación',
      noDefault: 'Sin valor predeterminado',
    },
    warning: {
      partial: 'Solo se pudo leer una parte: {{aspect}}.',
      incomplete: 'Solo se pudo leer una parte: {{aspect}}.',
      unsupported: 'Esta base de datos no ofrece esta información: {{aspect}}.',
      jsonDefault:
        'El valor predeterminado de un campo JSON no es un JSON válido; se muestra tal como lo escribió la base de datos.',
    },
    aspect: {
      columns: 'columnas',
      primaryKey: 'clave primaria',
      uniqueConstraints: 'restricciones de unicidad',
      indexes: 'índices',
      foreignKeys: 'claves foráneas',
      checkConstraints: 'restricciones de comprobación',
      comments: 'comentarios',
      viewDefinition: 'definición de la vista',
      unknown: 'estructura',
    },
  },
  pendingFeedback: {
    working: 'Procesando…',
    longWait: 'Está tardando más de lo habitual. Puede seguir esperando.',
  },
  taskProgress: {
    queued: 'Pendiente de inicio',
    running: 'En curso',
    completed: 'Completada',
    failed: 'Fallida',
    canceled: 'Cancelada',
    count: '{{processed}} de {{total}}',
    processed: '{{processed}} procesados',
    background: 'Sigue ejecutándose aunque salga de esta página.',
  },
  listFeedback: {
    loading: 'Cargando',
    forbidden: 'Acceso denegado',
    unauthenticated: 'La sesión ha caducado',
    refreshFailed: 'Error al actualizar; se muestran los datos anteriores',
    retry: 'Reintentar',
    retrying: 'Reintentando…',
    clear: 'Borrar filtros',
    signIn: 'Iniciar sesión',
  },
  flowDiagram: {
    controls: 'Controles del diagrama',
    fitView: 'Ajustar a la vista',
    fullscreen: 'Pantalla completa',
    exitFullscreen: 'Salir de la pantalla completa',
    escapeHint: 'Pulse Escape para salir',
    leavesTo: 'Pasa a',
    arrivesFrom: 'Llega desde',
    otherRoutes: 'Otras transiciones',
    minimap: 'Vista general del diagrama',

    configure: 'Configurar',
    overview: 'Vista general del diagrama',
    actualSize: 'Tamaño real',
    states: 'Estados',
    transitions: 'Transiciones',
    configurable: 'Parámetros',
    current: 'Actual',
    visited: 'Recorrido',
    initial: 'Inicial',
    final: 'Final',
    state: 'Estado',
    zoomOut: 'Alejar',
    zoomIn: 'Acercar',
    fit: 'Ajustar a la vista',

    empty: 'No hay estados que mostrar.',
    loading: 'Distribuyendo el diagrama…',
    failed: 'No se ha podido distribuir este diagrama.',
    nodeHelp: 'Pulse Intro o la barra espaciadora para seleccionar un estado.',
    edgeHelp:
      'Pulse Intro o la barra espaciadora para seleccionar una transición.',
  },
  settings,

  'auth.passwordResetSuccess':
    'Se ha restablecido su contraseña. Inicie sesión con la nueva contraseña.',
  'auth.requestNewResetLink': 'Solicitar un nuevo enlace de restablecimiento',

  // The UI Library block of the `/device` page; the keys below may reword it.
  ...deviceApprovalEsES,
  'auth.welcome': 'Le damos de nuevo la bienvenida',
  'auth.loginDescription':
    'Inicie sesión con su nombre de usuario o correo electrónico y su contraseña.',
  'auth.registerTitle': 'Crear una cuenta',
  'auth.registerDescription': 'Cree una cuenta para empezar.',
  'auth.registrationAccepted': 'Solicitud de registro enviada',
  'auth.registrationGuidance':
    'Intente iniciar sesión con el nombre de usuario y la contraseña que envió. Si este correo electrónico ya tiene una cuenta, los nuevos datos no se aplicarán. Inicie sesión con su cuenta original o recupere su contraseña. Antes de iniciar sesión, siga las instrucciones de verificación que proporcione la aplicación.',
  'auth.forgotTitle': 'Contraseña olvidada',
  'auth.forgotDescription':
    'Introduzca su correo electrónico y, si la cuenta existe, le enviaremos un enlace de restablecimiento.',
  'auth.passwordResetUnavailable':
    'El restablecimiento de contraseña por cuenta propia no está habilitado. Póngase en contacto con un administrador para restablecer su contraseña.',
  'auth.capabilityLoadFailed':
    'No se ha podido comprobar si el restablecimiento de contraseña está disponible.',
  'auth.retry': 'Reintentar',
  'auth.loading': 'Cargando',
  'auth.resetDescription': 'Elija una nueva contraseña para su cuenta.',
  'auth.resetTitle': 'Restablecer la contraseña',
  'auth.identifier': 'Nombre de usuario o correo electrónico',
  'auth.password': 'Contraseña',
  'auth.signIn': 'Iniciar sesión',
  'auth.signingIn': 'Iniciando sesión…',
  'auth.hidePassword': 'Ocultar la contraseña',
  'auth.showPassword': 'Mostrar la contraseña',
  'auth.forgotLink': '¿Ha olvidado su contraseña?',
  'auth.noAccount': '¿No tiene una cuenta?',
  'auth.signUp': 'Registrarse',
  'auth.createAccount': 'Crear la cuenta',
  'auth.creatingAccount': 'Creando la cuenta…',
  'auth.name': 'Nombre',
  'auth.username': 'Nombre de usuario',
  'auth.email': 'Correo electrónico',
  'auth.confirmPassword': 'Confirmar la contraseña',
  'auth.existingAccount': '¿Ya tiene una cuenta?',
  'auth.passwordMismatch': 'Las contraseñas no coinciden.',
  'auth.resetting': 'Restableciendo…',
  'auth.newPassword': 'Nueva contraseña',
  'auth.confirmNewPassword': 'Confirmar la nueva contraseña',
  'auth.invalidResetLink':
    'Este enlace de restablecimiento de contraseña no es válido o ha caducado.',
  'auth.backToSignIn': 'Volver al inicio de sesión',
  'auth.sendResetLink': 'Enviar el enlace de restablecimiento',
  'auth.sending': 'Enviando…',
  'auth.resetSent':
    'Si la cuenta existe, se ha enviado un enlace de restablecimiento.',
  'auth.rememberPassword': '¿Recuerda su contraseña?',
  'auth.methods': 'Métodos de inicio de sesión',
  'auth.or': 'O continúe con',
  'auth.continueWith': 'Continuar con {provider}',
  'auth.about': 'Acerca de esta aplicación',
  'auth.platform': 'Plataforma de aplicaciones nativa de IA',
  'auth.marketingTitleFirst': 'AI + NocoBase',
  'auth.marketingTitleSecond': 'Build reliable business systems',
  'auth.marketingDescription':
    'Dé a la IA un framework de frontend flexible para dar forma a cada experiencia, mientras NocoBase protege por debajo los datos, los permisos y la gobernanza.',
  'auth.frontend': 'Frontend nativo de IA',
  'auth.frontendDescription':
    'Componga interfaces con libertad sobre un framework flexible.',
  'auth.foundation': 'Base de NocoBase',
  'auth.foundationDescription':
    'Datos, control de acceso y gobernanza fiables.',
  'auth.extensible': 'Extensible',
  'auth.extensibleDescription':
    'Personalice con configuración, puntos de extensión, plugins o tomando el control de partes del código.',
  'auth.marketingFooter': 'Libertad arriba. Confianza abajo.',
  'status.loading': 'Cargando',
  'status.refreshing': 'Actualizando',
  'status.loadingPage': 'Cargando la página',
  'status.denied': 'Acceso denegado',
  'status.pageFailed': 'No se ha podido cargar la página',
  'status.retry': 'Reintentar',
  'status.reloadPage': 'Volver a cargar la página',
  'status.retryFailedDescription':
    'Sigue sin poder cargarse. Volver a cargar toda la página puede ayudar; es posible que se pierdan los cambios no guardados de esta página.',
  'navigation.brandHome': 'Inicio de NocoBase',
  'routeOverlay.close': 'Cerrar',
  'routeOverlay.discardTitle': '¿Descartar los cambios?',
  'routeOverlay.discardDescription':
    'Tus cambios no se han guardado y se perderán.',
  'routeOverlay.keepEditing': 'Seguir editando',
  'routeOverlay.discard': 'Descartar',
  'status.deniedDescription': 'No tiene permiso para acceder a {{label}}.',
  'status.deniedPage': 'No tiene permiso para acceder a esta página.',
  'status.routeFailedDescription':
    'No se ha podido cargar la ruta {{label}} de {{packageName}}.',
  shell: {
    basedOnTemplate: 'Basado en la plantilla {{name}} v{{version}}',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'Build reliable business systems',
  },
  home: {
    platform: 'NocoBase · Plataforma de aplicaciones nativa de IA',
    title: 'Descríbalo y su agente lo construye',
    description:
      'Esta aplicación se desarrolla conversando con su agente de programación. Cuéntele con palabras sencillas lo que necesita el negocio y él escribirá las páginas, los modelos de datos, las API y los procesos de negocio de este proyecto.',
    steps: {
      describe: {
        title: 'Describa la necesidad',
        description: 'Diga quién lo usa, qué datos guarda y qué debe ocurrir.',
      },
      build: {
        title: 'Deje que el agente lo construya',
        description:
          'Lee este proyecto y sus capacidades integradas y, después, escribe el código.',
      },
      review: {
        title: 'Compruebe y ajuste',
        description:
          'Actualice la página para probarlo y, después, pida cambios de la misma manera.',
      },
    },
    example: {
      title: 'Pruebe con una petición como esta',
      text: 'Construye una aplicación de órdenes de compra.\n\nUna orden tiene número, artículo, solicitante, importe y estado de aprobación. Los solicitantes crean órdenes y solo ven las suyas; los revisores ven todas las órdenes pendientes y las aprueban o rechazan.\nTras una decisión, avisa al solicitante en la bandeja de entrada con un enlace a la orden.',
      hint: 'Péguela en Claude Code, Codex, Cursor o cualquier agente de programación abierto en este proyecto.',
    },
    capabilitiesTitle: 'Capacidades integradas',
    capabilitiesDescription:
      'Su agente las usa directamente en lugar de construirlas desde cero. Abra una para obtener una indicación que puede editar y copiar.',
    capabilitiesDescriptionWithNotEnabled:
      'Estas funciones vienen con la aplicación y su agente las reutiliza al desarrollar. Las marcadas como No activada están preinstaladas: abra una para ver cómo activarla.',
    notEnabled: 'No activada',
    notEnabledLabel: '{{title}}, no activada. Ver cómo activarla',
    prompt: {
      copy: 'Copiar',
      copiedShort: 'Copiado',
      copied: 'Indicación copiada',
      copyFailed:
        'No se ha podido copiar. Seleccione el texto y cópielo manualmente.',
    },
    capabilities: {
      auth: {
        title: 'Autenticación',
        description:
          'Inicio de sesión, registro, restablecimiento de contraseña e inicio de sesión único de la empresa.',
      },

      authorization: {
        title: 'Permisos',
        description:
          'Controle quién puede abrir qué páginas, ejecutar qué acciones y ver qué registros.',
      },
      workflow: {
        title: 'Flujos de trabajo',
        description:
          'Haga avanzar los registros de negocio por etapas, con esperas, tiempos de espera, reintentos y un historial de quién hizo qué.',
      },
      approvals: {
        title: 'Aprobaciones',
        description:
          'Envía y gestiona aprobaciones, consulta sus registros y administra flujos con versiones.',
      },
      scheduler: {
        title: 'Tareas programadas',
        description:
          'Ejecute trabajo de negocio a horas fijas y vea la próxima ejecución y sus resultados.',
      },
      notification: {
        title: 'Notificaciones',
        description:
          'Envíe mensajes en la aplicación, correos electrónicos o mensajes de bots de grupo cuando ocurra algo.',
      },
      mail: {
        title: 'Correo',
        description:
          'Conecte buzones personales y, después, lea, responda y envíe correo de negocio.',
      },
      file: {
        title: 'Archivos',
        description:
          'Suba archivos, adjúntelos a registros y obtenga una vista previa o descárguelos.',
      },

      agents: {
        title: 'AI Agent',
        description:
          'El asistente de chat integrado, con habilidades, elección de modelo y seguimiento del uso.',
      },
      knowledge: {
        title: 'Base de conocimientos',
        description:
          'Organice documentos y normas del equipo, búsquelos por significado y entréguelos al AI Agent como contexto.',
      },
      users: {
        title: 'Usuarios',
        description: 'Invite a miembros y gestione cuentas y departamentos.',
      },
      apiKeys: {
        title: 'Claves de API',
        description:
          'Emita claves para integraciones y scripts, y revíselas o revóquelas en cualquier momento.',
      },
      databaseExplorer: {
        title: 'Explorador de bases de datos',
        description:
          'Explore en modo de solo lectura las tablas, los campos, los índices y las restricciones de las bases de datos de la aplicación.',
      },
      appearance: {
        title: 'Apariencia e idioma',
        description:
          'Cambie el tema, el modo claro u oscuro y el idioma de la interfaz.',
      },
    },
  },

  appearance: {
    title: 'Tema',
    mode: 'Modo de color',
    preset: 'Tema',
    light: 'Claro',
    dark: 'Oscuro',
    system: 'Sistema',
    themes: { default: 'Amplio', compact: 'Compacto' },
    saveFailed: 'No se pudo guardar su preferencia. Inténtelo de nuevo.',
  },
  app: {
    title: 'NocoBase',
  },
  actions: {
    close: 'Cerrar',
    done: 'Listo',
    save: 'Guardar',
    cancel: 'Cancelar',
    confirm: 'Confirmar',
    language: 'Idioma',
  },
  notices: {
    serverLocaleFallback:
      'El servidor no admite este idioma, así que los mensajes del servidor se mostrarán en inglés.',
    languageChangeFailed:
      'No se ha podido completar el cambio de idioma. Inténtelo de nuevo.',
  },
  account: {
    signOutFailed: 'No se ha podido cerrar la sesión. Inténtelo de nuevo.',
    openMenu: 'Abrir el menú de la cuenta',
    fallback: 'Cuenta',
    signOut: 'Cerrar sesión',
    signingOut: 'Cerrando sesión…',
  },
  navigation: {
    resources: 'Recursos',
    home: 'Inicio',
    open: 'Abrir la navegación',
    close: 'Cerrar la navegación',
    expand: 'Expandir la navegación',
    collapse: 'Contraer la navegación',
    toggle: 'Expandir o contraer la navegación',
    label: 'Navegación de la aplicación',
    description: 'Vaya a una página de esta aplicación.',
    breadcrumb: 'Ruta de navegación',
    breadcrumbMore: 'Mostrar los niveles intermedios',
    moreActions: 'Más acciones',
    back: 'Volver',
    backTo: 'Volver a {{label}}',
  },
  dataTable: {
    noResults: 'Sin resultados',
    sortAscending: 'Asc.',
    sortDescending: 'Desc.',
    sort: 'Ordenar',
    sortBy: 'Ordenar por',
    filters: 'Filtros',
    filtersApplied: 'Filtros ({{count}})',
    selectPage: 'Seleccionar todo en esta página',
    hideColumn: 'Ocultar',
    view: 'Vista',
    toggleColumns: 'Mostrar u ocultar columnas',
    selectedCount: '{{selected}} de {{total}} fila(s) seleccionada(s).',
    rowsPerPage: 'Filas por página',
    pageOf: 'Página {{page}} de {{pageCount}}',
    firstPage: 'Ir a la primera página',
    previousPage: 'Ir a la página anterior',
    nextPage: 'Ir a la página siguiente',
    lastPage: 'Ir a la última página',
    filter: 'Filtrar',
    conditionField: 'Campo',
    conditionOp: 'Condición',
    conditionValue: 'Valor',
    addCondition: 'Añadir filtro',
    removeCondition: 'Quitar {{condition}}',
    ops: {
      eq: 'es',
      ne: 'no es',
      contains: 'contiene',
      gte: 'es al menos',
      lte: 'es como máximo',
      empty: 'está vacío',
      notEmpty: 'no está vacío',
    },
    resizeColumn:
      'Arrastra para cambiar el ancho; doble clic para ajustarlo al contenido',
  },
  datePicker: {
    placeholder: 'Elija una fecha',
    rangePlaceholder: 'Elija un intervalo de fechas',
    clear: 'Borrar',
  },
};

export default systemEsES;
