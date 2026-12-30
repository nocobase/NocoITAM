import settings from './settings-fr-FR.js';
import type { SystemResource } from './en-US.js';
import deviceApprovalFrFR from '#extensions/nocobase-device-approval/locales/fr-FR';

/** The French copy of what the template ships; see `./en-US.ts`. */
const systemFrFR: SystemResource = {
  'network.offline': 'Vous êtes hors ligne. Vérifiez votre connexion réseau.',
  'network.unstable':
    'La connexion réseau est instable ; les pages ne peuvent pas se mettre à jour automatiquement pour le moment. Reconnexion…',
  'network.retry': 'Réessayer maintenant',
  'network.showMore': 'Afficher l’avis complet',
  'network.showLess': 'Réduire',
  'navigation.contentFailed': 'Impossible de charger cette navigation.',
  databaseExplorer: {
    title: 'Explorateur de base de données',
    description:
      'Parcourir les connexions de base de données, les tables et les champs de l’application.',
    connection: 'Connexion',
    chooseConnection: 'Choisir une connexion',
    defaultConnection: 'Par défaut',
    schemaManagement: {
      managed: 'Géré par l’application',
      external: 'Géré en externe',
    },
    tables: 'Tables',
    tablesIn: 'Tables de {{connection}}',
    searchTables: 'Rechercher par nom ou titre de table',
    clearSearch: 'Effacer la recherche',
    tableCount_one: '{{count}} table',
    tableCount_other: '{{count}} tables',
    tablesMatched_one: '{{count}} table sur {{total}} correspond',
    tablesMatched_other: '{{count}} tables sur {{total}} correspondent',
    loadingTables_one: 'Chargement des tables… {{count}} lue pour l’instant',
    loadingTables_other: 'Chargement des tables… {{count}} lues pour l’instant',
    truncated_one:
      'Seule {{count}} table est listée ; la recherche ne porte que sur elle.',
    truncated_other:
      'Seules les {{count}} premières tables sont listées ; la recherche ne porte que sur ces tables.',
    partial_one:
      'Chargement interrompu après {{count}} table ; la recherche ne porte que sur celle-ci.',
    partial_other:
      'Chargement interrompu après {{count}} tables ; la recherche ne porte que sur ces tables.',
    selectedHidden:
      'La table ouverte « {{table}} » ne correspond pas à la recherche.',
    kind: { table: 'Table', view: 'Vue', materializedView: 'Vue matérialisée' },
    kindLabel: 'Type',
    collectionName: 'Nom',
    tableName: 'Table',
    schema: 'Schéma',
    fields: 'Champs',
    fieldsOf: 'Champs de {{table}}',
    searchFields: 'Rechercher par nom, titre ou type de champ',
    fieldCount_one: '{{count}} champ',
    fieldCount_other: '{{count}} champs',
    fieldsMatched_one: '{{count}} champ sur {{total}} correspond',
    fieldsMatched_other: '{{count}} champs sur {{total}} correspondent',
    column: {
      field: 'Champ',
      type: 'Type',
      nullable: 'Valeur nulle',
      references: 'Références',
    },
    primaryKey: 'Clé primaire',
    yes: 'Oui',
    no: 'Non',
    notReported: 'Non indiqué',
    notApplicable: 'Sans objet',
    relationNullable: 'Relation, pas une colonne',
    nullableTag: {
      yes: 'Valeur nulle autorisée',
      no: 'Non nul',
      unknown: 'Valeur nulle : non indiqué',
    },
    none: 'Aucune',
    warnings_one: '{{count}} remarque d’inspection',
    warnings_other: '{{count}} remarques d’inspection',
    warningDescription: 'Certaines informations peuvent être incomplètes.',
    backToTables: 'Toutes les tables',
    selectTable: 'Sélectionnez une table pour afficher ses champs.',
    loading: 'Chargement',
    signIn: 'Se connecter',
    retry: 'Réessayer',
    notice: {
      unauthenticated: 'Session expirée',
      forbidden:
        'Vous n’avez pas l’autorisation de parcourir les bases de données',
      connectionNotFound: 'Cette connexion n’existe pas',
      tableNotFound: 'Cette table n’existe pas sur la connexion',
      unavailable: 'La base de données est indisponible pour le moment',
      failed: 'Impossible de charger les informations de la base de données',
      noConnections: 'Aucune connexion de base de données n’est configurée',
      noTables: 'Cette connexion ne contient aucune table',
      noFields: 'Cette table ne contient aucun champ',
      unresolvable:
        'La définition enregistrée de cette table ne correspond pas à la base de données ; elle ne peut donc pas être affichée. Demandez à un administrateur de les rapprocher.',
      nameConflict:
        'Le nom d’une table ne respecte pas les règles de nommage de la connexion, ou deux tables obtiennent le même nom selon ces règles ; les tables ne peuvent donc pas être listées. Renommez la table ou modifiez les paramètres de nommage de la connexion.',
      tableNameConflict:
        'Le nom de cette table ne respecte pas les règles de nommage de la connexion ou donne le même nom qu’une autre table ; ses détails ne peuvent donc pas être affichés. Renommez la table ou modifiez les paramètres de nommage de la connexion.',
      readDenied:
        'Le compte de base de données n’est pas autorisé à lire ce schéma',
      invalidRequest: 'La base de données a refusé cette requête',
      timeout: 'La base de données n’a pas répondu à temps',
    },
    hint: {
      noConnections:
        'Ajoutez-en une sous database.connections dans config.yml, puis redémarrez l’application.',
      noTables:
        'Les tables apparaîtront ici une fois créées dans cette base de données.',
      noFields: 'Les champs apparaîtront ici une fois ajoutés à cette table.',
    },
    refresh: 'Actualiser',
    tableComment: 'Commentaire :',
    structureView: 'Vue de la structure',
    view: { logical: 'Définition logique', physical: 'Structure physique' },
    attribute: {
      default: 'Par défaut {{value}}',
      autoIncrement: 'Auto-incrémenté',
      unique: 'Unique',
      length: 'Longueur {{value}}',
      precision: 'Précision {{value}}',
      values_one: '{{count}} option',
      values_other: '{{count}} options',
    },
    relation: {
      belongsTo: 'Plusieurs à un',
      hasOne: 'Un à un',
      hasMany: 'Un à plusieurs',
      belongsToMany: 'Plusieurs à plusieurs',
    },
    indexes: 'Index',
    constraints: 'Contraintes',
    itemCount_one: '{{count}} élément',
    itemCount_other: '{{count}} éléments',
    index: { partial: 'Partiel', valid: 'Valide', invalid: 'Non valide' },
    sql: {
      viewDefinition: 'Définition de la vue (SQL en lecture seule)',
      copy: 'Copier le SQL',
      copied: 'SQL copié',
      copyFailed: 'Impossible de copier le SQL',
      expand: 'Tout afficher',
      collapse: 'Réduire',
    },
    physical: {
      loading: 'Lecture de la structure physique',
      columns: 'Colonnes',
      foreignKeys: 'Clés étrangères',
      indexes: 'Index',
      constraints: 'Contraintes d’unicité et de vérification',
      noDefault: 'Aucune valeur par défaut',
    },
    warning: {
      partial: 'Lecture partielle seulement : {{aspect}}.',
      incomplete: 'Lecture partielle seulement : {{aspect}}.',
      unsupported:
        'Cette base de données ne fournit pas cette information : {{aspect}}.',
      jsonDefault:
        'La valeur par défaut d’un champ JSON n’est pas un JSON valide ; elle est affichée telle que la base de données l’a écrite.',
    },
    aspect: {
      columns: 'colonnes',
      primaryKey: 'clé primaire',
      uniqueConstraints: 'contraintes d’unicité',
      indexes: 'index',
      foreignKeys: 'clés étrangères',
      checkConstraints: 'contraintes de vérification',
      comments: 'commentaires',
      viewDefinition: 'définition de la vue',
      unknown: 'structure',
    },
  },
  pendingFeedback: {
    working: 'Traitement en cours…',
    longWait:
      'Cela prend plus de temps que d’habitude. Vous pouvez continuer à patienter.',
  },
  taskProgress: {
    queued: 'En attente de démarrage',
    running: 'En cours',
    completed: 'Terminée',
    failed: 'Échec',
    canceled: 'Annulée',
    count: '{{processed}} sur {{total}}',
    processed: '{{processed}} traités',
    background: 'La tâche continue si vous quittez cette page.',
  },
  listFeedback: {
    loading: 'Chargement',
    forbidden: 'Accès refusé',
    unauthenticated: 'Session expirée',
    refreshFailed:
      'Échec de l’actualisation ; affichage des données précédentes',
    retry: 'Réessayer',
    retrying: 'Nouvelle tentative…',
    clear: 'Effacer les filtres',
    signIn: 'Se connecter',
  },
  flowDiagram: {
    controls: 'Commandes du diagramme',
    fitView: 'Ajuster à la vue',
    fullscreen: 'Plein écran',
    exitFullscreen: 'Quitter le plein écran',
    escapeHint: 'Appuyez sur Échap pour quitter',
    leavesTo: 'Mène à',
    arrivesFrom: 'Vient de',
    otherRoutes: 'Autres transitions',
    minimap: 'Vue d’ensemble du diagramme',

    configure: 'Configurer',
    overview: 'Vue d’ensemble du diagramme',
    actualSize: 'Taille réelle',
    states: 'États',
    transitions: 'Transitions',
    configurable: 'Paramètres',
    current: 'Actuel',
    visited: 'Parcouru',
    initial: 'Initial',
    final: 'Final',
    state: 'État',
    zoomOut: 'Zoom arrière',
    zoomIn: 'Zoom avant',
    fit: 'Ajuster à la vue',

    empty: 'Aucun état à afficher.',
    loading: 'Mise en page du diagramme…',
    failed: 'Impossible de mettre en page ce diagramme.',
    nodeHelp: 'Appuyez sur Entrée ou Espace pour sélectionner un état.',
    edgeHelp: 'Appuyez sur Entrée ou Espace pour sélectionner une transition.',
  },
  settings,

  'auth.passwordResetSuccess':
    'Votre mot de passe a été réinitialisé. Connectez-vous avec votre nouveau mot de passe.',
  'auth.requestNewResetLink': 'Demander un nouveau lien de réinitialisation',

  // The UI Library block of the `/device` page; the keys below may reword it.
  ...deviceApprovalFrFR,
  'auth.welcome': 'Bon retour parmi nous',
  'auth.loginDescription':
    'Connectez-vous avec votre identifiant ou votre e-mail et votre mot de passe.',
  'auth.registerTitle': 'Créer un compte',
  'auth.registerDescription': 'Créez un compte pour commencer.',
  'auth.registrationAccepted': 'Demande d’inscription envoyée',
  'auth.registrationGuidance':
    'Essayez de vous connecter avec le nom d’utilisateur et le mot de passe que vous avez saisis. Si cette adresse e-mail possède déjà un compte, les nouvelles informations ne seront pas prises en compte. Connectez-vous avec votre compte d’origine ou récupérez votre mot de passe. Avant de vous connecter, suivez les éventuelles instructions de vérification fournies par l’application.',
  'auth.forgotTitle': 'Mot de passe oublié',
  'auth.forgotDescription':
    'Saisissez votre e-mail ; nous vous enverrons un lien de réinitialisation si le compte existe.',
  'auth.passwordResetUnavailable':
    'La réinitialisation du mot de passe en libre-service n’est pas activée. Contactez un administrateur pour réinitialiser votre mot de passe.',
  'auth.capabilityLoadFailed':
    'Impossible de vérifier si la réinitialisation du mot de passe est disponible.',
  'auth.retry': 'Réessayer',
  'auth.loading': 'Chargement',
  'auth.resetDescription':
    'Choisissez un nouveau mot de passe pour votre compte.',
  'auth.resetTitle': 'Réinitialiser le mot de passe',
  'auth.identifier': 'Identifiant ou e-mail',
  'auth.password': 'Mot de passe',
  'auth.signIn': 'Se connecter',
  'auth.signingIn': 'Connexion…',
  'auth.hidePassword': 'Masquer le mot de passe',
  'auth.showPassword': 'Afficher le mot de passe',
  'auth.forgotLink': 'Mot de passe oublié ?',
  'auth.noAccount': 'Vous n’avez pas de compte ?',
  'auth.signUp': 'S’inscrire',
  'auth.createAccount': 'Créer le compte',
  'auth.creatingAccount': 'Création du compte…',
  'auth.name': 'Nom',
  'auth.username': 'Identifiant',
  'auth.email': 'E-mail',
  'auth.confirmPassword': 'Confirmer le mot de passe',
  'auth.existingAccount': 'Vous avez déjà un compte ?',
  'auth.passwordMismatch': 'Les mots de passe ne correspondent pas.',
  'auth.resetting': 'Réinitialisation…',
  'auth.newPassword': 'Nouveau mot de passe',
  'auth.confirmNewPassword': 'Confirmer le nouveau mot de passe',
  'auth.invalidResetLink':
    'Ce lien de réinitialisation est invalide ou a expiré.',
  'auth.backToSignIn': 'Retour à la connexion',
  'auth.sendResetLink': 'Envoyer le lien de réinitialisation',
  'auth.sending': 'Envoi…',
  'auth.resetSent':
    'Si le compte existe, un lien de réinitialisation a été envoyé.',
  'auth.rememberPassword': 'Vous vous souvenez de votre mot de passe ?',
  'auth.methods': 'Méthodes d’authentification',
  'auth.or': 'Ou continuer avec',
  'auth.continueWith': 'Continuer avec {provider}',
  'auth.about': 'À propos de cette application',
  'auth.platform': 'Plateforme d’applications nativement IA',
  'auth.marketingTitleFirst': 'AI + NocoBase',
  'auth.marketingTitleSecond': 'Build reliable business systems',
  'auth.marketingDescription':
    'Donnez à l’IA un framework frontend flexible pour façonner chaque expérience, pendant que NocoBase sécurise en dessous les données, les permissions et la gouvernance.',
  'auth.frontend': 'Frontend nativement IA',
  'auth.frontendDescription':
    'Composez librement des interfaces sur un framework flexible.',
  'auth.foundation': 'Socle NocoBase',
  'auth.foundationDescription':
    'Données fiables, contrôle d’accès et gouvernance.',
  'auth.extensible': 'Extensible',
  'auth.extensibleDescription':
    'Personnalisez par la configuration, les points d’extension, les plugins ou la reprise de certaines parties du code.',
  'auth.marketingFooter': 'Liberté au-dessus. Confiance en dessous.',
  'status.loading': 'Chargement',
  'status.refreshing': 'Actualisation',
  'status.loadingPage': 'Chargement de la page',
  'status.denied': 'Accès refusé',
  'status.pageFailed': 'Impossible de charger la page',
  'status.retry': 'Réessayer',
  'status.reloadPage': 'Recharger la page',
  'status.retryFailedDescription':
    'Le chargement échoue toujours. Recharger toute la page peut aider ; les modifications non enregistrées sur cette page risquent d’être perdues.',
  'navigation.brandHome': 'Accueil NocoBase',
  'routeOverlay.close': 'Fermer',
  'routeOverlay.discardTitle': 'Abandonner les modifications ?',
  'routeOverlay.discardDescription':
    'Vos modifications n’ont pas été enregistrées et seront perdues.',
  'routeOverlay.keepEditing': 'Continuer la modification',
  'routeOverlay.discard': 'Abandonner',
  'status.deniedDescription':
    'Vous n’avez pas la permission d’accéder à {{label}}.',
  'status.deniedPage': 'Vous n’êtes pas autorisé à accéder à cette page.',
  'status.routeFailedDescription':
    'La route {{label}} de {{packageName}} n’a pas pu être chargée.',
  shell: {
    basedOnTemplate: 'Basé sur le modèle {{name}} v{{version}}',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'Build reliable business systems',
  },
  home: {
    platform: 'NocoBase · Plateforme d’applications nativement IA',
    title: 'Décrivez-le, votre agent le construit',
    description:
      'Cette application se développe en dialoguant avec votre agent de code. Dites-lui avec des mots simples ce dont le métier a besoin, et il écrit les pages, les modèles de données, les API et les processus métier de ce projet.',
    steps: {
      describe: {
        title: 'Décrivez le besoin',
        description:
          'Dites qui l’utilise, quelles données il conservez et ce qui doit se passer.',
      },
      build: {
        title: 'Laissez l’agent construire',
        description:
          'Il lit ce projet et ses capacités intégrées, puis écrit le code.',
      },
      review: {
        title: 'Vérifiez et affinez',
        description:
          'Actualisez la page pour l’essayer, puis demandez des modifications de la même manière.',
      },
    },
    example: {
      title: 'Essayez une demande comme celle-ci',
      text: 'Construisez une application de bons de commande.\n\nUn bon de commande a un numéro, un article, un demandeur, un montant et un statut d’approbation. Les demandeurs créent des bons de commande et ne voient que les leurs ; les vérificateurs voient tous les bons en attente et les approuvent ou les rejettent.\nAprès une décision, notifiez le demandeur dans la boîte de réception avec un lien vers le bon de commande.',
      hint: 'Collez-la dans Claude Code, Codex, Cursor ou tout agent de code ouvert dans ce projet.',
    },
    capabilitiesTitle: 'Capacités intégrées',
    capabilitiesDescription:
      'Votre agent les utilise directement au lieu de les construire de zéro. Ouvrez-en une pour obtenir une invite que vous pouvez modifier et copier.',
    capabilitiesDescriptionWithNotEnabled:
      'Ces fonctions sont fournies avec l’application et votre agent les réutilise pour développer. Celles marquées Non activée sont préinstallées : ouvrez-en une pour voir comment l’activer.',
    notEnabled: 'Non activée',
    notEnabledLabel: '{{title}}, non activée. Voir comment l’activer',
    prompt: {
      copy: 'Copier',
      copiedShort: 'Copié',
      copied: 'Invite copiée',
      copyFailed:
        'Copie impossible. Sélectionnez le texte et copiez-le manuellement.',
    },
    capabilities: {
      auth: {
        title: 'Authentification',
        description:
          'Connexion, inscription, réinitialisation du mot de passe et authentification unique de l’entreprise.',
      },

      authorization: {
        title: 'Permissions',
        description:
          'Déterminez qui peut ouvrir quelles pages, exécuter quelles actions et voir quelles fiches.',
      },
      workflow: {
        title: 'Workflows',
        description:
          'Faites passer les fiches métier par des étapes, avec attente, délais, nouvelles tentatives et un historique de qui a fait quoi.',
      },
      approvals: {
        title: 'Approbations',
        description:
          'Soumettre et traiter les approbations, consulter leurs dossiers et gérer des circuits versionnés.',
      },
      scheduler: {
        title: 'Tâches planifiées',
        description:
          'Exécutez des travaux métier à heures fixes, et voyez la prochaine exécution et ses résultats.',
      },
      notification: {
        title: 'Notifications',
        description:
          'Envoyez des messages dans l’application, des e-mails ou des messages de bot de groupe lorsqu’un événement survient.',
      },
      mail: {
        title: 'Messagerie',
        description:
          'Connectez des boîtes aux lettres personnelles, puis lisez, répondez à et envoyez des e-mails professionnels.',
      },
      file: {
        title: 'Fichiers',
        description:
          'Téléversez des fichiers, joignez-les à des fiches, et prévisualisez-les ou téléchargez-les.',
      },

      agents: {
        title: 'AI Agent',
        description:
          'L’assistant de discussion intégré, avec compétences, choix du modèle et suivi de l’utilisation.',
      },
      knowledge: {
        title: 'Base de connaissances',
        description:
          'Organisez les documents et les règles d’équipe, recherchez-les par le sens et donnez-les à l’AI Agent comme contexte.',
      },
      users: {
        title: 'Utilisateurs',
        description:
          'Invitez des membres et gérez les comptes et les services.',
      },
      apiKeys: {
        title: 'Clés API',
        description:
          'Émettez des clés pour les intégrations et les scripts, consultez-les ou révoquez-les à tout moment.',
      },
      databaseExplorer: {
        title: 'Explorateur de base de données',
        description:
          'Parcourez en lecture seule les tables, champs, index et contraintes des bases de données de l’application.',
      },
      appearance: {
        title: 'Apparence et langue',
        description:
          'Changez de thème, de mode clair ou sombre et de langue d’interface.',
      },
    },
  },

  appearance: {
    title: 'Thème',
    mode: 'Mode de couleur',
    preset: 'Thème',
    light: 'Clair',
    dark: 'Sombre',
    system: 'Système',
    themes: { default: 'Aéré', compact: 'Compact' },
    saveFailed:
      'Impossible d’enregistrer votre préférence. Veuillez réessayer.',
  },
  app: {
    title: 'NocoBase',
  },
  actions: {
    close: 'Fermer',
    done: 'Terminé',
    save: 'Enregistrer',
    cancel: 'Annuler',
    confirm: 'Confirmer',
    language: 'Langue',
  },
  notices: {
    serverLocaleFallback:
      'Le serveur ne prend pas en charge cette langue ; les messages du serveur seront en anglais.',
    languageChangeFailed:
      'Impossible de changer de langue. Veuillez réessayer.',
  },
  account: {
    signOutFailed: 'Impossible de se déconnecter. Veuillez réessayer.',
    openMenu: 'Ouvrir le menu du compte',
    fallback: 'Compte',
    signOut: 'Se déconnecter',
    signingOut: 'Déconnexion…',
  },
  navigation: {
    resources: 'Ressources',
    home: 'Accueil',
    open: 'Ouvrir la navigation',
    close: 'Fermer la navigation',
    expand: 'Déplier la navigation',
    collapse: 'Replier la navigation',
    toggle: 'Déplier ou replier la navigation',
    label: 'Navigation de l’application',
    description: 'Aller à une page de cette application.',
    breadcrumb: 'Fil d’Ariane',
    breadcrumbMore: 'Afficher les niveaux intermédiaires',
    moreActions: 'Plus d’actions',
    back: 'Retour',
    backTo: 'Retour à {{label}}',
  },
  dataTable: {
    noResults: 'Aucun résultat',
    sortAscending: 'Croissant',
    sortDescending: 'Décroissant',
    sort: 'Trier',
    sortBy: 'Trier par',
    filters: 'Filtres',
    filtersApplied: 'Filtres ({{count}})',
    selectPage: 'Tout sélectionner sur cette page',
    hideColumn: 'Masquer',
    view: 'Affichage',
    toggleColumns: 'Afficher/masquer les colonnes',
    selectedCount: '{{selected}} ligne(s) sélectionnée(s) sur {{total}}.',
    rowsPerPage: 'Lignes par page',
    pageOf: 'Page {{page}} sur {{pageCount}}',
    firstPage: 'Aller à la première page',
    previousPage: 'Aller à la page précédente',
    nextPage: 'Aller à la page suivante',
    lastPage: 'Aller à la dernière page',
    filter: 'Filtrer',
    conditionField: 'Champ',
    conditionOp: 'Condition',
    conditionValue: 'Valeur',
    addCondition: 'Ajouter un filtre',
    removeCondition: 'Retirer {{condition}}',
    ops: {
      eq: 'est',
      ne: 'n’est pas',
      contains: 'contient',
      gte: 'est au moins',
      lte: 'est au plus',
      empty: 'est vide',
      notEmpty: 'n’est pas vide',
    },
    resizeColumn:
      'Faites glisser pour redimensionner ; double-cliquez pour ajuster au contenu',
  },
  datePicker: {
    placeholder: 'Choisir une date',
    rangePlaceholder: 'Choisir une période',
    clear: 'Effacer',
  },
};

export default systemFrFR;
