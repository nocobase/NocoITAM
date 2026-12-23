import type { AdminResource } from './index.js';

/** The French copy of the settings pages; see `./index.ts`. */
const adminFrFR: AdminResource = {
  pages: {
    itamSettings:
      'Paramètres : général, MDM, réception d’après les bons de livraison, données de démonstration ; repères métier',
  },
  authz: {
    collections: {
      manufacturers: 'Fabricants',
      vendors: 'Fournisseurs',
      categories: 'Catégories',
      models: 'Modèles',
      softwareProducts: 'Produits logiciels',
      locations: 'Emplacements',
      departments: 'Services',
      onboardingKits: 'Kits d’arrivée',
      people: 'Personnes',
      devices: 'Appareils',
      stockItems: 'Articles en stock',
      entitlements: 'Droits d’utilisation',
      purchaseOrders: 'Bons de commande',
      approvals: 'Approbations',
      attachmentLinks: 'Pièces jointes',
      repairs: 'Réparations',
      auditTasks: 'Inventaires',
      disposals: 'Mises au rebut',
      purchaseOrderLines: 'Lignes de bons de commande',
      purchaseReceipts: 'Réceptions d’achat',
      stockHoldings: 'Détentions de stock',
      stockMovements: 'Mouvements de stock',
      entitlementSeats: 'Sièges de droits d’utilisation',
      auditItems: 'Éléments d’inventaire',
      disposalDevices: 'Appareils mis au rebut',
      historyEvents: 'Historique',
      changeLogs: 'Journaux des modifications',
      allocations: 'Attributions',
      reminders: 'Rappels',
    },
    operations: {
      people: { markLeft: 'Marquer comme parti' },
      devices: {
        assign: 'Attribuer',
        return: 'Restituer',
        transfer: 'Transférer',
        loan: 'Prêter',
        reserve: 'Réserver',
        correctStatus: 'Corriger le statut',
        export: 'Exporter',
      },
      stockItems: {
        issue: 'Remettre et récupérer',
        stockIn: 'Entrée en stock',
        export: 'Exporter',
      },
      entitlements: {
        assignSeat: 'Attribuer et récupérer des sièges',
        viewKey: 'Afficher la clé',
        export: 'Exporter',
      },
      purchaseOrders: {
        submit: 'Soumettre pour approbation',
        approve: 'Approuver ou rejeter',
        order: 'Marquer comme commandé',
        receive: 'Réceptionner',
        export: 'Exporter',
      },
      approvals: { decide: 'Approuver ou rejeter' },
      repairs: { complete: 'Terminer la réparation' },
      auditTasks: {
        start: 'Commencer l’inventaire',
        count: 'Enregistrer les résultats du comptage',
        finish: 'Terminer le comptage',
        resolve: 'Traiter les écarts',
        cancel: 'Annuler le comptage',
        export: 'Exporter',
      },
      disposals: {
        submit: 'Soumettre pour approbation',
        approve: 'Approuver ou rejeter',
        execute: 'Exécuter la mise au rebut',
        export: 'Exporter',
      },
    },
  },
  notificationTemplates: {
    categories: {
      devices: 'Appareils',
      people: 'Personnes',
      comments: 'Commentaires',
      purchases: 'Achats',
      disposals: 'Mises au rebut',
      audits: 'Inventaires',
    },
    itamLanguage:
      'Dans la langue par défaut de l’application, quelle que soit la langue d’interface du destinataire ; le texte d’un commentaire apparaît tel qu’il a été écrit.',
    items: {
      loanOverdue: {
        name: 'Prêt en retard',
        trigger:
          'La vérification nocturne trouve un appareil prêté dont la date de retour prévue est dépassée.',
        recipients: 'Le responsable de l’appareil.',
        rule: 'Une fois par appareil et par date de retour prévue ; un prêt qui reste en retard n’est pas signalé à nouveau.',
        variables: {
          deviceNo: 'Le numéro de l’appareil.',
          date: 'La date de retour prévue.',
        },
      },
      leaverRecovery: {
        name: 'Récupération au départ',
        trigger:
          'La tâche nocturne prépare la récupération pour une personne marquée comme partie qui détient encore des appareils, du stock ou des licences.',
        recipients:
          'Chaque responsable d’une partie de ces biens, informé de sa seule part.',
        rule: 'Une fois par personne partie et par responsable.',
        variables: {
          name: 'Le nom de la personne partie.',
          count: 'Combien de ses biens le destinataire doit régler.',
        },
      },
      commentMentioned: {
        name: 'Mentionné dans un commentaire',
        trigger:
          'Un commentaire sur un enregistrement mentionne un collègue avec @.',
        recipients: 'Chaque collègue mentionné.',
        rule: 'Une fois par commentaire et par personne.',
        variables: {
          actor: 'L’auteur du commentaire.',
          title: 'L’enregistrement commenté.',
          text: 'Le commentaire, abrégé, dans les mots de son auteur.',
        },
      },
      commentReplied: {
        name: 'Réponse dans un fil de commentaires',
        trigger:
          'Quelqu’un commente un enregistrement que d’autres ont déjà commenté.',
        recipients:
          'Toutes les personnes ayant écrit dans le fil ; celles que la réponse mentionne avec @ sont plutôt prévenues de la mention.',
        rule: 'Une fois par commentaire et par personne.',
        variables: {
          actor: 'L’auteur du commentaire.',
          title: 'L’enregistrement commenté.',
          text: 'Le commentaire, abrégé, dans les mots de son auteur.',
        },
      },
      approvalRequested: {
        trigger: 'Une demande est soumise pour approbation.',
        recipients: 'L’approbateur choisi lors de la soumission.',
        rule: 'Une fois par soumission.',
        variables: { title: 'Le numéro et la description de la demande.' },
      },
      approvalApproved: {
        trigger: 'L’approbateur approuve la demande.',
        recipients:
          'Le responsable de la demande, sauf s’il a décidé lui-même.',
        rule: 'Une fois par décision.',
        variables: {
          title: 'Le numéro et la description de la demande.',
          comment: 'Le commentaire de l’approbateur, tel qu’il l’a écrit.',
        },
      },
      approvalRejected: {
        trigger: 'L’approbateur rejette la demande.',
        recipients:
          'Le responsable de la demande, sauf s’il a décidé lui-même.',
        rule: 'Une fois par décision.',
        variables: {
          title: 'Le numéro et la description de la demande.',
          comment: 'Le commentaire de l’approbateur, tel qu’il l’a écrit.',
        },
      },
      purchaseRequested: { name: 'Bon de commande en attente d’approbation' },
      purchaseApproved: { name: 'Bon de commande approuvé' },
      purchaseRejected: { name: 'Bon de commande rejeté' },
      disposalRequested: { name: 'Mise au rebut en attente d’approbation' },
      disposalApproved: { name: 'Mise au rebut approuvée' },
      disposalRejected: { name: 'Mise au rebut rejetée' },
      auditStarted: {
        name: 'Inventaire commencé',
        trigger: 'Un inventaire commence.',
        recipients: 'Les personnes qui comptent, sauf celle qui l’a commencé.',
        rule: 'Une fois par inventaire et par personne.',
        variables: {
          name: 'Le nom de l’inventaire.',
          date: 'La date de fin prévue.',
        },
      },
    },
  },
};

export default adminFrFR;
