import type { AdminResource } from './index.js';

/** The French copy of the settings pages; see `./index.ts`. */
const adminFrFR: AdminResource = {
  common: {
    loading: 'Chargement',
    retry: 'Réessayer',
    signInAgain: 'Se reconnecter',
    loadFailed: 'Impossible de charger {{what}}.',
    forbidden: 'Vous n’avez pas accès à {{what}}.',
    sessionEnded: 'Votre session a pris fin.',
    notFound: 'Cette fiche n’existe pas ou a été supprimée.',
    backToList: 'Retour à la liste',
    cancel: 'Annuler',
    save: 'Enregistrer',
    create: 'Créer',
    done: 'Terminé',
    actions: 'Actions',
    actionsFor: 'Actions pour « {{name}} »',
    refresh: 'Actualiser',
    loadMore: 'Charger plus',
    copy: 'Copier',
    copied: 'Copié',
    failed: 'Une erreur est survenue. Réessayez.',
    network: 'Le serveur est injoignable. Vérifiez la connexion et réessayez.',
  },
  users: {
    what: 'les utilisateurs',
    invite: 'Inviter des utilisateurs',
    managedRole: 'Géré par l’application',
    actions: {
      password: 'Réinitialiser le mot de passe',
      delete: 'Supprimer',
    },
    dialogs: {
      passwordTitle: 'Réinitialiser le mot de passe',
      passwordDescription:
        'Un nouveau mot de passe pour « {{name}} ». Ses autres sessions restent connectées ; déconnectez-le aussi partout si l’ancien mot de passe a fuité.',
      inviteTitle: 'Inviter des utilisateurs',
      inviteDescription:
        'Chaque adresse reçoit un lien pour créer un compte, valable sept jours.',
    },
    fields: {
      newPassword: 'Nouveau mot de passe',
      confirmPassword: 'Confirmer le mot de passe',
      roles: 'Rôles',
      emails: 'Adresses e-mail',
    },
    hints: {
      password: 'Au moins 8 caractères.',
      emails:
        'Une par ligne, ou séparées par des virgules, des points-virgules ou des espaces.',
      rolesDefault:
        'Chaque utilisateur connecté reçoit aussi l’accès par défaut, quels que soient ses rôles.',
    },
    errors: {
      name: 'Saisissez un nom',
      emailFormat: 'L’adresse e-mail n’est pas valide',
      username:
        'Un identifiant utilise des lettres, des chiffres, des points, des traits d’union et des tirets bas',
      password: 'Le mot de passe doit comporter au moins 8 caractères',
      mismatch: 'Les mots de passe ne correspondent pas',
      roles: 'Choisissez au moins un rôle',
      emailTaken: 'Cette adresse e-mail est déjà utilisée',
      usernameTaken: 'Cet identifiant est déjà utilisé',
      lastAdministrator:
        'Le dernier administrateur ne peut pas perdre ce rôle.',
      self: 'Vous ne pouvez pas vous supprimer vous-même.',
      holdsRecords:
        'Cet utilisateur est encore chargé de fiches (responsable d’un actif ou d’une demande ouverte, responsable d’une intégration ou approbateur d’une demande en attente) et ne peut donc pas être supprimé. Transférez-les d’abord à quelqu’un d’autre, ou désactivez plutôt le compte.',
      personHoldsAssets:
        'La personne liée à cet utilisateur détient encore des appareils, accessoires ou licences ; le compte ne peut donc pas être supprimé. Récupérez-les d’abord, ou désactivez plutôt le compte.',
      emailsRequired: 'Saisissez au moins une adresse',
      emailsInvalid: 'Ces adresses ne sont pas valides : {{list}}',
      emailsTooMany: 'Invitez au plus {{max}} adresses à la fois',
    },
    toasts: {
      password: 'Mot de passe de « {{name}} » réinitialisé',
      deleted: 'Utilisateur « {{name}} » supprimé',
    },
    confirm: {
      deleteTitle: 'Supprimer l’utilisateur « {{name}} » ?',
      deleteBody:
        'Cette action est irréversible. Une personne encore responsable de fiches ne peut pas être supprimée ; désactivez-la plutôt.',
    },
  },
  invitations: {
    title: 'Invitations en attente',
    description:
      'Invitations pas encore acceptées ; un lien ne sert qu’une fois, pendant sept jours.',
    invitedBy: 'Invité par {{name}} · expire le {{date}}',
    pending: 'En attente',
    expired: 'Expirée',
    resend: 'Renvoyer',
    copyLink: 'Copier le lien',
    revoke: 'Révoquer',
    send: 'Envoyer',
    sent: 'Invitation envoyée',
    linkOnly: 'Invitation créée ; copiez le lien pour l’envoyer vous-même',
    existing: 'A déjà un compte',
    resultsTitle: 'Invitations',
    revokeTitle: 'Révoquer l’invitation envoyée à {{email}} ?',
    revokeBody: 'Le lien d’invitation cesse de fonctionner.',
    revoked: 'Invitation envoyée à {{email}} révoquée',
    resent: 'Invitation renvoyée à {{email}}',
    resentLink:
      'Un nouveau lien a été créé ; copiez-le pour l’envoyer vous-même',
    what: 'les invitations',
  },
  permissionCheck: {
    someFields: '{{count}} champs sur {{total}}',
    fieldsTitle: 'Champs lus par cet utilisateur',
    noFields: 'Aucun champ',
  },
  pages: {
    itamSettings:
      'Paramètres : général, MDM, processus, réception d’après les bons de livraison, données de démonstration ; repères métier',
  },
  authz: {
    settings: 'Paramètres ITAM',
    settingsActions: { read: 'Voir', update: 'Modifier' },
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
    },
  },
};

export default adminFrFR;
