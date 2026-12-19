import type { AdminResource } from './index.js';

/** The settings pages' copy in Spanish (Spain); see `./index.ts`. */
const adminEsES: AdminResource = {
  common: {
    loading: 'Cargando',
    retry: 'Reintentar',
    signInAgain: 'Volver a iniciar sesión',
    loadFailed: 'Error al cargar {{what}}.',
    forbidden: 'No tiene acceso a {{what}}.',
    sessionEnded: 'Su sesión ha terminado.',
    notFound: 'Este registro no existe o se ha eliminado.',
    backToList: 'Volver a la lista',
    cancel: 'Cancelar',
    save: 'Guardar',
    create: 'Crear',
    done: 'Hecho',
    actions: 'Acciones',
    actionsFor: 'Acciones de «{{name}}»',
    refresh: 'Actualizar',
    loadMore: 'Cargar más',
    copy: 'Copiar',
    copied: 'Copiado',
    failed: 'Algo ha salido mal. Inténtelo de nuevo.',
    network:
      'No se ha podido conectar con el servidor. Compruebe la conexión e inténtelo de nuevo.',
  },
  users: {
    what: 'los usuarios',
    invite: 'Invitar usuarios',
    managedRole: 'Gestionado por la aplicación',
    actions: {
      password: 'Restablecer la contraseña',
      delete: 'Eliminar',
    },
    dialogs: {
      passwordTitle: 'Restablecer la contraseña',
      passwordDescription:
        'Una nueva contraseña para «{{name}}». Sus demás sesiones siguen abiertas; si la contraseña anterior se ha filtrado, cierre también todas sus sesiones.',
      inviteTitle: 'Invitar usuarios',
      inviteDescription:
        'Cada dirección recibe un enlace para crear una cuenta, válido durante siete días.',
    },
    fields: {
      newPassword: 'Nueva contraseña',
      confirmPassword: 'Confirmar la contraseña',
      roles: 'Roles',
      emails: 'Direcciones de correo electrónico',
    },
    hints: {
      password: 'Al menos 8 caracteres.',
      emails:
        'Una por línea, o separadas por comas, puntos y comas o espacios.',
      rolesDefault:
        'Todo usuario que inicia sesión recibe también el acceso predeterminado, tenga los roles que tenga.',
    },
    errors: {
      name: 'Introduzca un nombre',
      emailFormat: 'La dirección de correo electrónico no es válida',
      username:
        'Un nombre de usuario usa letras, dígitos, puntos, guiones y guiones bajos',
      password: 'La contraseña necesita al menos 8 caracteres',
      mismatch: 'Las contraseñas no coinciden',
      roles: 'Elija al menos un rol',
      emailTaken: 'Esta dirección de correo electrónico ya está en uso',
      usernameTaken: 'Este nombre de usuario ya está en uso',
      lastAdministrator: 'El último administrador no puede perder el rol.',
      self: 'No puede eliminarse a sí mismo.',
      holdsRecords:
        'Este usuario sigue a cargo de registros (como responsable de un activo o de una solicitud abierta, responsable de una incorporación o aprobador de una solicitud pendiente), por lo que no se puede eliminar. Traspáselos primero a otra persona o desactive la cuenta en su lugar.',
      personHoldsAssets:
        'La persona vinculada a este usuario aún tiene dispositivos, accesorios o licencias, por lo que no se puede eliminar. Recupérelos primero o desactive la cuenta en su lugar.',
      emailsRequired: 'Introduzca al menos una dirección',
      emailsInvalid: 'Estas direcciones no son válidas: {{list}}',
      emailsTooMany: 'Invite como máximo {{max}} direcciones a la vez',
    },
    toasts: {
      password: 'Se ha restablecido la contraseña de «{{name}}»',
      deleted: 'Se ha eliminado el usuario «{{name}}»',
    },
    confirm: {
      deleteTitle: '¿Eliminar el usuario «{{name}}»?',
      deleteBody:
        'Esta acción no se puede deshacer. Quien sigue siendo responsable de registros no se puede eliminar; desactívelo en su lugar.',
    },
  },
  invitations: {
    title: 'Invitaciones pendientes',
    description:
      'Invitaciones aún no aceptadas; cada enlace funciona una sola vez, durante siete días.',
    invitedBy: 'Invitado por {{name}} · caduca el {{date}}',
    pending: 'Pendiente',
    expired: 'Caducada',
    resend: 'Reenviar',
    copyLink: 'Copiar el enlace',
    revoke: 'Revocar',
    send: 'Enviar',
    sent: 'Invitación enviada',
    linkOnly: 'Invitación creada; copie el enlace para enviarlo usted mismo',
    existing: 'Ya tiene una cuenta',
    resultsTitle: 'Invitaciones',
    revokeTitle: '¿Revocar la invitación a {{email}}?',
    revokeBody: 'El enlace de invitación deja de funcionar.',
    revoked: 'Se ha revocado la invitación a {{email}}',
    resent: 'Se ha vuelto a enviar la invitación a {{email}}',
    resentLink:
      'Se ha creado un nuevo enlace; cópielo para enviarlo usted mismo',
    what: 'las invitaciones',
  },
  permissionCheck: {
    someFields: '{{count}} de {{total}} campos',
    fieldsTitle: 'Campos que lee este usuario',
    noFields: 'Ningún campo',
  },
  pages: {
    itamSettings:
      'Configuración: General, MDM, Flujos, Recepción desde albaranes, Datos de demostración; Guía de negocio',
  },
  authz: {
    settings: 'Configuración de ITAM',
    settingsActions: { read: 'Ver', update: 'Editar' },
    collections: {
      manufacturers: 'Fabricantes',
      vendors: 'Proveedores',
      categories: 'Categorías',
      models: 'Modelos',
      softwareProducts: 'Productos de software',
      locations: 'Ubicaciones',
      departments: 'Departamentos',
      onboardingKits: 'Kits de incorporación',
      people: 'Personas',
      devices: 'Dispositivos',
      stockItems: 'Artículos en existencias',
      entitlements: 'Licencias',
      purchaseOrders: 'Órdenes de compra',
      approvals: 'Aprobaciones',
      attachmentLinks: 'Adjuntos',
      repairs: 'Reparaciones',
      auditTasks: 'Inventarios',
      disposals: 'Bajas',
      purchaseOrderLines: 'Líneas de órdenes de compra',
      purchaseReceipts: 'Recepciones de compras',
      stockHoldings: 'Tenencias de existencias',
      stockMovements: 'Movimientos de existencias',
      entitlementSeats: 'Puestos de licencias',
      auditItems: 'Elementos del inventario',
      disposalDevices: 'Dispositivos dados de baja',
      historyEvents: 'Historial',
      changeLogs: 'Registros de cambios',
      allocations: 'Asignaciones',
      reminders: 'Recordatorios',
    },
    operations: {
      people: { markLeft: 'Marcar como salida' },
      devices: {
        assign: 'Asignar',
        return: 'Devolver',
        transfer: 'Transferir',
        loan: 'Prestar',
        reserve: 'Reservar',
        correctStatus: 'Corregir el estado',
        export: 'Exportar',
      },
      stockItems: {
        issue: 'Entregar y recuperar',
        stockIn: 'Dar entrada',
        export: 'Exportar',
      },
      entitlements: {
        assignSeat: 'Asignar y recuperar puestos',
        viewKey: 'Mostrar la clave',
        export: 'Exportar',
      },
      purchaseOrders: {
        submit: 'Enviar para aprobación',
        approve: 'Aprobar o rechazar',
        order: 'Marcar como pedida',
        receive: 'Recibir',
        export: 'Exportar',
      },
      approvals: { decide: 'Aprobar o rechazar' },
      repairs: { complete: 'Completar la reparación' },
      auditTasks: {
        start: 'Iniciar el inventario',
        count: 'Registrar los resultados del recuento',
        finish: 'Terminar el recuento',
        resolve: 'Resolver las diferencias',
        cancel: 'Cancelar el recuento',
        export: 'Exportar',
      },
      disposals: {
        submit: 'Enviar para aprobación',
        approve: 'Aprobar o rechazar',
        execute: 'Ejecutar la baja',
        export: 'Exportar',
      },
    },
  },
  notificationTemplates: {
    categories: {
      devices: 'Dispositivos',
      people: 'Personas',
      comments: 'Comentarios',
    },
    itamLanguage:
      'En el idioma predeterminado de la aplicación, sea cual sea el idioma de la interfaz del destinatario; el texto de un comentario aparece tal como se escribió.',
    items: {
      loanOverdue: {
        name: 'Préstamo vencido',
        trigger:
          'La comprobación nocturna encuentra un dispositivo prestado que ha superado su fecha de devolución prevista.',
        recipients: 'El responsable del dispositivo.',
        rule: 'Una vez por dispositivo y fecha de devolución prevista; un préstamo que sigue vencido no se vuelve a avisar.',
        variables: {
          deviceNo: 'El número del dispositivo.',
          date: 'La fecha de devolución prevista.',
        },
      },
      leaverRecovery: {
        name: 'Recuperación por baja',
        trigger:
          'La tarea nocturna prepara la recuperación de una persona marcada como baja que aún tiene dispositivos, existencias o licencias asignadas.',
        recipients:
          'Cada responsable de parte de esos bienes, informado solo de su parte.',
        rule: 'Una vez por persona de baja y responsable.',
        variables: {
          name: 'El nombre de la persona de baja.',
          count: 'Cuántos de sus bienes debe resolver el destinatario.',
        },
      },
      commentMentioned: {
        name: 'Mención en un comentario',
        trigger: 'Un comentario en un registro menciona a un compañero con @.',
        recipients: 'Cada compañero mencionado.',
        rule: 'Una vez por comentario y persona.',
        variables: {
          actor: 'El autor del comentario.',
          title: 'El registro comentado.',
          text: 'El comentario, abreviado, con las palabras de su autor.',
        },
      },
      commentReplied: {
        name: 'Respuesta en un hilo de comentarios',
        trigger: 'Alguien comenta un registro que otros ya han comentado.',
        recipients:
          'Todos los que han escrito en el hilo; a quienes la respuesta menciona con @ se les avisa de la mención en su lugar.',
        rule: 'Una vez por comentario y persona.',
        variables: {
          actor: 'El autor del comentario.',
          title: 'El registro comentado.',
          text: 'El comentario, abreviado, con las palabras de su autor.',
        },
      },
    },
  },
};

export default adminEsES;
