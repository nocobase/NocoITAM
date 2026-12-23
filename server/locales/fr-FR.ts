import type { AppServerResource } from './en-US.js';

const frFR: AppServerResource = {
  notifications: {
    approvalRequested: 'Approbation demandée : {{title}}',
    commentMentioned: '{{actor}} vous a mentionné dans {{title}}',
    commentReplied: '{{actor}} a répondu dans {{title}}',
    approvalApproved: 'Approuvé : {{title}}',
    approvalRejected: 'Rejeté : {{title}}',
    approvalBody: 'Une demande attend votre décision',
    approvalNoComment: 'L’approbateur n’a laissé aucun commentaire',
    auditStarted: 'Inventaire commencé : {{name}}',
    auditStartedBody: 'Prévu jusqu’au {{date}}',
    loanOverdue: 'Prêt en retard : {{deviceNo}}',
    loanOverdueBody: 'Retour prévu le {{date}}',
    leaverRecovery: 'À récupérer auprès de {{name}}',
    leaverRecoveryBody: '{{count}} de ses éléments sont à régler par vous',
  },
  scheduler: {
    deviceSync: {
      title: 'Synchronisation des appareils',
      description:
        'Récupère la liste des appareils depuis les plateformes MDM connectées (Intune, Jamf Pro), met à jour leurs informations MDM et les associe au registre par numéro de série. Ne fait rien si aucune plateforme n’est connectée.',
    },
    leavers: {
      title: 'Mise à jour du statut d’emploi',
      description:
        'Passe les nouveaux arrivants en actif dès leur premier jour et les partants en parti dès leur date de départ. S’exécute avant la maintenance quotidienne, afin que les rappels du jour indiquent ce que les partants détiennent encore.',
    },
    daily: {
      title: 'Maintenance quotidienne des actifs',
      description:
        'Reporte la date de fin des abonnements à renouvellement automatique, libère les réservations expirées et actualise les rappels « À surveiller » de l’espace de travail.',
    },
    monthly: {
      title: 'Amortissement mensuel des actifs',
      description:
        'Recalcule la valeur comptable et l’amortissement cumulé de chaque appareil selon sa méthode d’amortissement.',
    },
    prune: {
      title: 'Nettoyer les reçus d’envoi',
      description:
        'Supprime les reçus expirés qui évitent les envois en double.',
    },
  },
};

export default frFR;
