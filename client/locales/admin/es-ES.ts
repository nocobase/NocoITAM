import type { AdminResource } from './index.js';

/** The settings pages' copy in Spanish (Spain); see `./index.ts`. */
const adminEsES: AdminResource = {
  pages: {
    itamSettings:
      'Configuración: General, MDM, Recepción desde albaranes, Datos de demostración; Guía de negocio',
  },
  authz: {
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
      purchases: 'Compras',
      disposals: 'Bajas',
      audits: 'Inventarios',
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
      approvalRequested: {
        trigger: 'Se envía una solicitud para su aprobación.',
        recipients: 'El aprobador elegido al enviarla.',
        rule: 'Una vez por envío.',
        variables: { title: 'El número y la descripción de la solicitud.' },
      },
      approvalApproved: {
        trigger: 'El aprobador aprueba la solicitud.',
        recipients:
          'El responsable de la solicitud, salvo que la haya decidido él mismo.',
        rule: 'Una vez por decisión.',
        variables: {
          title: 'El número y la descripción de la solicitud.',
          comment: 'El comentario del aprobador, con sus propias palabras.',
        },
      },
      approvalRejected: {
        trigger: 'El aprobador rechaza la solicitud.',
        recipients:
          'El responsable de la solicitud, salvo que la haya decidido él mismo.',
        rule: 'Una vez por decisión.',
        variables: {
          title: 'El número y la descripción de la solicitud.',
          comment: 'El comentario del aprobador, con sus propias palabras.',
        },
      },
      purchaseRequested: { name: 'Orden de compra pendiente de aprobación' },
      purchaseApproved: { name: 'Orden de compra aprobada' },
      purchaseRejected: { name: 'Orden de compra rechazada' },
      disposalRequested: { name: 'Baja pendiente de aprobación' },
      disposalApproved: { name: 'Baja aprobada' },
      disposalRejected: { name: 'Baja rechazada' },
      auditStarted: {
        name: 'Inventario iniciado',
        trigger: 'Se inicia un inventario.',
        recipients:
          'Las personas que hacen el recuento, salvo quien lo inició.',
        rule: 'Una vez por inventario y persona.',
        variables: {
          name: 'El nombre del inventario.',
          date: 'La fecha de fin prevista.',
        },
      },
    },
  },
};

export default adminEsES;
