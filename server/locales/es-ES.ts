import type { AppServerResource } from './en-US.js';

const esES: AppServerResource = {
  notifications: {
    approvalRequested: 'Aprobación solicitada: {{title}}',
    commentMentioned: '{{actor}} le ha mencionado en {{title}}',
    commentReplied: '{{actor}} ha respondido en {{title}}',
    approvalApproved: 'Aprobada: {{title}}',
    approvalRejected: 'Rechazada: {{title}}',
    approvalBody: 'Hay una solicitud pendiente de su decisión',
    approvalNoComment: 'La persona que aprueba no dejó ningún comentario',
    auditStarted: 'Inventario iniciado: {{name}}',
    auditStartedBody: 'Previsto hasta el {{date}}',
    loanOverdue: 'Préstamo vencido: {{deviceNo}}',
    loanOverdueBody: 'Devolución prevista el {{date}}',
    leaverRecovery: 'Recuperar los activos de {{name}}',
    leaverRecoveryBody:
      'Le corresponde resolver {{count}} de los elementos a su nombre',
  },
  scheduler: {
    deviceSync: {
      title: 'Sincronización de dispositivos',
      description:
        'Obtiene la lista de dispositivos de las plataformas MDM conectadas (Intune, Jamf Pro), actualiza sus datos de MDM y los vincula con el registro por número de serie. No hace nada si no hay ninguna plataforma conectada.',
    },
    leavers: {
      title: 'Actualización de la situación laboral',
      description:
        'Marca como activas a las personas cuyo primer día ha llegado y como dadas de baja a las que alcanzan su fecha de salida. Se ejecuta antes del mantenimiento diario, para que los avisos del día muestren lo que aún conservan quienes se han ido.',
    },
    daily: {
      title: 'Mantenimiento diario de activos',
      description:
        'Prorroga la fecha de fin de las suscripciones con renovación automática, libera las reservas vencidas y actualiza los avisos de «Necesita atención» en el espacio de trabajo.',
    },
    monthly: {
      title: 'Amortización mensual de activos',
      description:
        'Recalcula el valor contable y la amortización acumulada de cada dispositivo según su método de amortización.',
    },
    prune: {
      title: 'Limpiar los registros de envío',
      description:
        'Elimina los registros caducados que evitan envíos duplicados.',
    },
  },
};

export default esES;
