import settings from './settings-de-DE.js';
import type { SystemResource } from './en-US.js';
import deviceApprovalDeDE from '#extensions/nocobase-device-approval/locales/de-DE';

/** The German copy of what the template ships; see `./en-US.ts`. */
const systemDeDE: SystemResource = {
  'network.offline': 'Sie sind offline. Prüfen Sie Ihre Netzwerkverbindung.',
  'network.unstable':
    'Die Netzwerkverbindung ist instabil, daher werden Seiten vorübergehend nicht automatisch aktualisiert. Verbindung wird wiederhergestellt…',
  'network.retry': 'Jetzt erneut versuchen',
  'network.showMore': 'Vollständigen Hinweis anzeigen',
  'network.showLess': 'Weniger anzeigen',
  'navigation.contentFailed': 'Diese Navigation kann nicht geladen werden.',
  databaseExplorer: {
    title: 'Datenbank-Explorer',
    description:
      'Datenbankverbindungen, Tabellen und Felder der Anwendung durchsuchen.',
    connection: 'Verbindung',
    chooseConnection: 'Verbindung wählen',
    defaultConnection: 'Standard',
    schemaManagement: {
      managed: 'Von der Anwendung verwaltet',
      external: 'Extern verwaltet',
    },
    tables: 'Tabellen',
    tablesIn: 'Tabellen in {{connection}}',
    searchTables: 'Nach Tabellenname oder Titel suchen',
    clearSearch: 'Suche löschen',
    tableCount_one: '{{count}} Tabelle',
    tableCount_other: '{{count}} Tabellen',
    tablesMatched_one: '{{count}} von {{total}} Tabellen passt',
    tablesMatched_other: '{{count}} von {{total}} Tabellen passen',
    loadingTables_one: 'Tabellen werden geladen… bisher {{count}} gelesen',
    loadingTables_other: 'Tabellen werden geladen… bisher {{count}} gelesen',
    truncated_one:
      'Nur die erste Tabelle ({{count}}) wird aufgeführt; die Suche umfasst nur diese.',
    truncated_other:
      'Nur die ersten {{count}} Tabellen werden aufgeführt; die Suche umfasst nur diese Tabellen.',
    partial_one:
      'Das Laden wurde nach {{count}} Tabelle abgebrochen; die Suche umfasst nur diese Tabelle.',
    partial_other:
      'Das Laden wurde nach {{count}} Tabellen abgebrochen; die Suche umfasst nur diese Tabellen.',
    selectedHidden:
      'Die geöffnete Tabelle „{{table}}“ entspricht nicht der Suche.',
    kind: {
      table: 'Tabelle',
      view: 'Ansicht',
      materializedView: 'Materialisierte Ansicht',
    },
    kindLabel: 'Art',
    collectionName: 'Name',
    tableName: 'Tabelle',
    schema: 'Schema',
    fields: 'Felder',
    fieldsOf: 'Felder von {{table}}',
    searchFields: 'Nach Feldname, Titel oder Typ suchen',
    fieldCount_one: '{{count}} Feld',
    fieldCount_other: '{{count}} Felder',
    fieldsMatched_one: '{{count}} von {{total}} Feldern passt',
    fieldsMatched_other: '{{count}} von {{total}} Feldern passen',
    column: {
      field: 'Feld',
      type: 'Typ',
      nullable: 'Nullwerte zulässig',
      references: 'Verweist auf',
    },
    primaryKey: 'Primärschlüssel',
    yes: 'Ja',
    no: 'Nein',
    notReported: 'Nicht angegeben',
    notApplicable: 'Nicht zutreffend',
    relationNullable: 'Beziehung, keine Spalte',
    nullableTag: {
      yes: 'Nullwerte zulässig',
      no: 'Nicht null',
      unknown: 'Nullwerte: keine Angabe',
    },
    none: 'Keine',
    warnings_one: '{{count}} Prüfhinweis',
    warnings_other: '{{count}} Prüfhinweise',
    warningDescription: 'Einige Angaben sind möglicherweise unvollständig.',
    backToTables: 'Alle Tabellen',
    selectTable: 'Wählen Sie eine Tabelle, um ihre Felder anzuzeigen.',
    loading: 'Wird geladen',
    signIn: 'Anmelden',
    retry: 'Erneut versuchen',
    notice: {
      unauthenticated: 'Sitzung abgelaufen',
      forbidden: 'Sie haben keine Berechtigung, Datenbanken zu durchsuchen',
      connectionNotFound: 'Diese Verbindung existiert nicht',
      tableNotFound: 'Diese Tabelle existiert in der Verbindung nicht',
      unavailable: 'Die Datenbank ist derzeit nicht verfügbar',
      failed: 'Datenbankinformationen konnten nicht geladen werden',
      noConnections: 'Es sind keine Datenbankverbindungen konfiguriert',
      noTables: 'Diese Verbindung hat keine Tabellen',
      noFields: 'Diese Tabelle hat keine Felder',
      unresolvable:
        'Die gespeicherte Definition dieser Tabelle stimmt nicht mit der Datenbank überein, daher kann sie nicht angezeigt werden. Bitten Sie einen Administrator, beide abzugleichen.',
      nameConflict:
        'Der Name einer Tabelle entspricht nicht den Namensregeln der Verbindung, oder zwei Tabellen erhalten danach denselben Namen. Daher können die Tabellen nicht aufgeführt werden. Benennen Sie die Tabelle um oder ändern Sie die Namenseinstellungen der Verbindung.',
      tableNameConflict:
        'Der Name dieser Tabelle entspricht nicht den Namensregeln der Verbindung oder ergibt denselben Namen wie eine andere Tabelle. Daher können ihre Details nicht angezeigt werden. Benennen Sie die Tabelle um oder ändern Sie die Namenseinstellungen der Verbindung.',
      readDenied: 'Das Datenbankkonto darf dieses Schema nicht lesen',
      invalidRequest: 'Die Datenbank hat diese Anfrage abgelehnt',
      timeout: 'Die Datenbank hat nicht rechtzeitig geantwortet',
    },
    hint: {
      noConnections:
        'Fügen Sie in config.yml unter database.connections eine hinzu und starten Sie die Anwendung neu.',
      noTables:
        'Tabellen erscheinen hier, sobald sie in dieser Datenbank angelegt sind.',
      noFields:
        'Felder erscheinen hier, sobald sie dieser Tabelle hinzugefügt sind.',
    },
    refresh: 'Aktualisieren',
    tableComment: 'Kommentar:',
    structureView: 'Strukturansicht',
    view: { logical: 'Logische Definition', physical: 'Physische Struktur' },
    attribute: {
      default: 'Standard: {{value}}',
      autoIncrement: 'Automatisch hochgezählt',
      unique: 'Eindeutig',
      length: 'Länge {{value}}',
      precision: 'Genauigkeit {{value}}',
      values_one: '{{count}} Option',
      values_other: '{{count}} Optionen',
    },
    relation: {
      belongsTo: 'Viele zu eins',
      hasOne: 'Eins zu eins',
      hasMany: 'Eins zu viele',
      belongsToMany: 'Viele zu viele',
    },
    indexes: 'Indizes',
    constraints: 'Constraints',
    itemCount_one: '{{count}} Eintrag',
    itemCount_other: '{{count}} Einträge',
    index: { partial: 'Partiell', valid: 'Gültig', invalid: 'Ungültig' },
    sql: {
      viewDefinition: 'Definition der Ansicht (schreibgeschütztes SQL)',
      copy: 'SQL kopieren',
      copied: 'SQL kopiert',
      copyFailed: 'SQL konnte nicht kopiert werden',
      expand: 'Alles anzeigen',
      collapse: 'Weniger anzeigen',
    },
    physical: {
      loading: 'Physische Struktur wird gelesen',
      columns: 'Spalten',
      foreignKeys: 'Fremdschlüssel',
      indexes: 'Indizes',
      constraints: 'Unique- und Check-Constraints',
      noDefault: 'Kein Standardwert',
    },
    warning: {
      partial: 'Nur teilweise lesbar: {{aspect}}.',
      incomplete: 'Nur teilweise lesbar: {{aspect}}.',
      unsupported: 'Diese Datenbank liefert dazu keine Angaben: {{aspect}}.',
      jsonDefault:
        'Der Standardwert eines JSON-Felds ist kein gültiges JSON; er wird so angezeigt, wie ihn die Datenbank gespeichert hat.',
    },
    aspect: {
      columns: 'Spalten',
      primaryKey: 'Primärschlüssel',
      uniqueConstraints: 'Unique-Constraints',
      indexes: 'Indizes',
      foreignKeys: 'Fremdschlüssel',
      checkConstraints: 'Check-Constraints',
      comments: 'Kommentare',
      viewDefinition: 'Definition der Ansicht',
      unknown: 'Struktur',
    },
  },
  pendingFeedback: {
    working: 'Wird bearbeitet…',
    longWait: 'Das dauert länger als üblich. Sie können weiter warten.',
  },
  taskProgress: {
    queued: 'Wartet auf Start',
    running: 'In Bearbeitung',
    completed: 'Abgeschlossen',
    failed: 'Fehlgeschlagen',
    canceled: 'Abgebrochen',
    count: '{{processed}} von {{total}}',
    processed: '{{processed}} verarbeitet',
    background: 'Die Aufgabe läuft weiter, wenn Sie diese Seite verlassen.',
  },
  listFeedback: {
    loading: 'Wird geladen',
    forbidden: 'Zugriff verweigert',
    unauthenticated: 'Sitzung abgelaufen',
    refreshFailed:
      'Aktualisierung fehlgeschlagen; vorherige Daten werden angezeigt',
    retry: 'Erneut versuchen',
    retrying: 'Wird erneut versucht…',
    clear: 'Filter zurücksetzen',
    signIn: 'Anmelden',
  },
  flowDiagram: {
    controls: 'Diagrammsteuerung',
    fitView: 'An Ansicht anpassen',
    fullscreen: 'Vollbild',
    exitFullscreen: 'Vollbild beenden',
    escapeHint: 'Zum Beenden Escape drücken',
    leavesTo: 'Führt zu',
    arrivesFrom: 'Kommt von',
    otherRoutes: 'Weitere Übergänge',
    minimap: 'Diagrammübersicht',

    configure: 'Konfigurieren',
    overview: 'Diagrammübersicht',
    actualSize: 'Originalgröße',
    states: 'Zustände',
    transitions: 'Übergänge',
    configurable: 'Parameter',
    current: 'Aktuell',
    visited: 'Durchlaufen',
    initial: 'Anfangszustand',
    final: 'Endzustand',
    state: 'Zustand',
    zoomOut: 'Verkleinern',
    zoomIn: 'Vergrößern',
    fit: 'An Ansicht anpassen',

    empty: 'Keine Zustände zum Anzeigen.',
    loading: 'Diagramm wird angeordnet…',
    failed: 'Dieses Diagramm kann nicht angeordnet werden.',
    nodeHelp:
      'Drücken Sie Enter oder die Leertaste, um einen Zustand auszuwählen.',
    edgeHelp:
      'Drücken Sie Enter oder die Leertaste, um einen Übergang auszuwählen.',
  },
  settings,

  'auth.passwordResetSuccess':
    'Ihr Passwort wurde zurückgesetzt. Melden Sie sich mit Ihrem neuen Passwort an.',
  'auth.requestNewResetLink': 'Neuen Link zum Zurücksetzen anfordern',

  // The UI Library block of the `/device` page; the keys below may reword it.
  ...deviceApprovalDeDE,
  'auth.welcome': 'Willkommen zurück',
  'auth.loginDescription':
    'Melden Sie sich mit Benutzername oder E-Mail-Adresse und Passwort an.',
  'auth.registerTitle': 'Konto erstellen',
  'auth.registerDescription': 'Erstellen Sie ein Konto, um loszulegen.',
  'auth.registrationAccepted': 'Registrierungsanfrage gesendet',
  'auth.registrationGuidance':
    'Versuchen Sie, sich mit dem angegebenen Benutzernamen und Passwort anzumelden. Wenn für diese E-Mail-Adresse bereits ein Konto besteht, werden die neuen Angaben nicht übernommen. Melden Sie sich mit Ihrem bisherigen Konto an oder setzen Sie Ihr Passwort zurück. Befolgen Sie vor der Anmeldung die Verifizierungsanweisungen der Anwendung, falls vorhanden.',
  'auth.forgotTitle': 'Passwort vergessen',
  'auth.forgotDescription':
    'Geben Sie Ihre E-Mail-Adresse ein; wenn das Konto existiert, senden wir Ihnen einen Link zum Zurücksetzen.',
  'auth.passwordResetUnavailable':
    'Das Zurücksetzen des Passworts per Selbstbedienung ist nicht aktiviert. Wenden Sie sich an eine Administratorin oder einen Administrator.',
  'auth.capabilityLoadFailed':
    'Die Verfügbarkeit des Zurücksetzens konnte nicht geprüft werden.',
  'auth.retry': 'Erneut versuchen',
  'auth.loading': 'Wird geladen',
  'auth.resetDescription': 'Wählen Sie ein neues Passwort für Ihr Konto.',
  'auth.resetTitle': 'Passwort zurücksetzen',
  'auth.identifier': 'Benutzername oder E-Mail-Adresse',
  'auth.password': 'Passwort',
  'auth.signIn': 'Anmelden',
  'auth.signingIn': 'Anmeldung läuft…',
  'auth.hidePassword': 'Passwort verbergen',
  'auth.showPassword': 'Passwort anzeigen',
  'auth.forgotLink': 'Passwort vergessen?',
  'auth.noAccount': 'Noch kein Konto?',
  'auth.signUp': 'Registrieren',
  'auth.createAccount': 'Konto erstellen',
  'auth.creatingAccount': 'Konto wird erstellt…',
  'auth.name': 'Name',
  'auth.username': 'Benutzername',
  'auth.email': 'E-Mail-Adresse',
  'auth.confirmPassword': 'Passwort bestätigen',
  'auth.existingAccount': 'Sie haben bereits ein Konto?',
  'auth.passwordMismatch': 'Die Passwörter stimmen nicht überein.',
  'auth.resetting': 'Wird zurückgesetzt…',
  'auth.newPassword': 'Neues Passwort',
  'auth.confirmNewPassword': 'Neues Passwort bestätigen',
  'auth.invalidResetLink':
    'Dieser Link zum Zurücksetzen des Passworts ist ungültig oder abgelaufen.',
  'auth.backToSignIn': 'Zurück zur Anmeldung',
  'auth.sendResetLink': 'Link zum Zurücksetzen senden',
  'auth.sending': 'Wird gesendet…',
  'auth.resetSent':
    'Wenn das Konto existiert, wurde ein Link zum Zurücksetzen gesendet.',
  'auth.rememberPassword': 'Passwort wieder eingefallen?',
  'auth.methods': 'Anmeldemethoden',
  'auth.or': 'Oder weiter mit',
  'auth.continueWith': 'Weiter mit {provider}',
  'auth.about': 'Über diese Anwendung',
  'auth.platform': 'KI-native Anwendungsplattform',
  'auth.marketingTitleFirst': 'AI + NocoBase',
  'auth.marketingTitleSecond': 'Build reliable business systems',
  'auth.marketingDescription':
    'Geben Sie der KI ein flexibles Frontend-Framework, um jede Oberfläche zu gestalten, während NocoBase darunter Daten, Berechtigungen und Governance absichert.',
  'auth.frontend': 'KI-natives Frontend',
  'auth.frontendDescription':
    'Oberflächen frei auf einem flexiblen Framework zusammenstellen.',
  'auth.foundation': 'NocoBase-Fundament',
  'auth.foundationDescription':
    'Verlässliche Daten, Zugriffskontrolle und Governance.',
  'auth.extensible': 'Erweiterbar',
  'auth.extensibleDescription':
    'Über Konfiguration, Erweiterungspunkte, Plugins oder das Übernehmen einzelner Quelldateien anpassen.',
  'auth.marketingFooter': 'Oben Freiheit. Unten Verlässlichkeit.',
  'status.loading': 'Wird geladen',
  'status.refreshing': 'Wird aktualisiert',
  'status.loadingPage': 'Seite wird geladen',
  'status.denied': 'Zugriff verweigert',
  'status.pageFailed': 'Seite kann nicht geladen werden',
  'status.retry': 'Erneut versuchen',
  'status.reloadPage': 'Seite neu laden',
  'status.retryFailedDescription':
    'Die Seite konnte weiterhin nicht geladen werden. Das Neuladen der ganzen Seite kann helfen; nicht gespeicherte Änderungen auf dieser Seite können verloren gehen.',
  'navigation.brandHome': 'NocoBase-Startseite',
  'routeOverlay.close': 'Schließen',
  'routeOverlay.discardTitle': 'Änderungen verwerfen?',
  'routeOverlay.discardDescription':
    'Ihre Änderungen wurden nicht gespeichert und gehen verloren.',
  'routeOverlay.keepEditing': 'Weiter bearbeiten',
  'routeOverlay.discard': 'Verwerfen',
  'status.deniedDescription':
    'Sie haben keine Berechtigung für den Zugriff auf {{label}}.',
  'status.deniedPage':
    'Sie haben keine Berechtigung, auf diese Seite zuzugreifen.',
  'status.routeFailedDescription':
    'Die Route {{label}} aus {{packageName}} konnte nicht geladen werden.',
  shell: {
    basedOnTemplate: 'Basiert auf der Vorlage {{name}} v{{version}}',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'Build reliable business systems',
  },
  home: {
    platform: 'NocoBase · KI-native Anwendungsplattform',
    title: 'Beschreiben Sie es, und Ihr Agent baut es',
    description:
      'Diese Anwendung entsteht im Gespräch mit Ihrem Coding-Agenten. Sagen Sie ihm in einfachen Worten, was das Geschäft braucht, und er schreibt die Seiten, Datenmodelle, APIs und Geschäftsabläufe in diesem Projekt.',
    steps: {
      describe: {
        title: 'Bedarf beschreiben',
        description:
          'Sagen Sie, wer es nutzt, welche Daten es speichert und was passieren soll.',
      },
      build: {
        title: 'Den Agenten bauen lassen',
        description:
          'Er liest dieses Projekt und seine integrierten Funktionen und schreibt dann den Code.',
      },
      review: {
        title: 'Prüfen und verfeinern',
        description:
          'Laden Sie die Seite neu, um es auszuprobieren, und bitten Sie auf dieselbe Weise um Änderungen.',
      },
    },
    example: {
      title: 'Probieren Sie eine Anfrage wie diese',
      text: 'Baue eine Anwendung für Bestellungen.\n\nEine Bestellung hat eine Nummer, einen Artikel, eine antragstellende Person, einen Betrag und einen Freigabestatus. Antragstellende legen Bestellungen an und sehen nur ihre eigenen; Prüfende sehen alle offenen Bestellungen und geben sie frei oder lehnen sie ab.\nBenachrichtige die antragstellende Person nach der Entscheidung im Posteingang mit einem Link zur Bestellung.',
      hint: 'Fügen Sie es in Claude Code, Codex, Cursor oder einen anderen Coding-Agenten ein, der in diesem Projekt geöffnet ist.',
    },
    capabilitiesTitle: 'Integrierte Funktionen',
    capabilitiesDescription:
      'Ihr Agent nutzt diese direkt, statt sie von Grund auf zu bauen. Öffnen Sie eine, um einen Prompt zu erhalten, den Sie bearbeiten und kopieren können.',
    capabilitiesDescriptionWithNotEnabled:
      'Diese Funktionen gehören zur Anwendung, und Ihr Agent nutzt sie beim Entwickeln. Die mit „Nicht aktiviert“ markierten sind vorinstalliert: Öffnen Sie eine, um zu sehen, wie sie aktiviert wird.',
    notEnabled: 'Nicht aktiviert',
    notEnabledLabel:
      '{{title}}, nicht aktiviert. Anleitung zum Aktivieren ansehen',
    prompt: {
      copy: 'Kopieren',
      copiedShort: 'Kopiert',
      copied: 'Prompt kopiert',
      copyFailed:
        'Kopieren nicht möglich. Markieren Sie den Text und kopieren Sie ihn manuell.',
    },
    capabilities: {
      auth: {
        title: 'Authentifizierung',
        description:
          'Anmeldung, Registrierung, Zurücksetzen des Passworts und Single Sign-on des Unternehmens.',
      },

      authorization: {
        title: 'Berechtigungen',
        description:
          'Steuern, wer welche Seiten öffnen, welche Aktionen ausführen und welche Datensätze sehen darf.',
      },
      workflow: {
        title: 'Workflows',
        description:
          'Geschäftsdatensätze durch Phasen führen, mit Warten, Zeitlimits, Wiederholungen und einem Verlauf, wer was getan hat.',
      },
      approvals: {
        title: 'Genehmigungen',
        description:
          'Genehmigungen einreichen und bearbeiten, Vorgänge einsehen und versionierte Abläufe verwalten.',
      },
      scheduler: {
        title: 'Geplante Aufgaben',
        description:
          'Geschäftsarbeit zu festen Zeiten ausführen und den nächsten Lauf und seine Ergebnisse sehen.',
      },
      notification: {
        title: 'Benachrichtigungen',
        description:
          'In-App-Nachrichten, E-Mails oder Nachrichten von Gruppen-Bots senden, wenn etwas passiert.',
      },
      mail: {
        title: 'E-Mail',
        description:
          'Persönliche Postfächer verbinden und dann geschäftliche E-Mails lesen, beantworten und senden.',
      },
      file: {
        title: 'Dateien',
        description:
          'Dateien hochladen, an Datensätze anhängen und in der Vorschau ansehen oder herunterladen.',
      },

      agents: {
        title: 'AI Agent',
        description:
          'Der integrierte Chat-Assistent mit Skills, Modellauswahl und Nutzungsübersicht.',
      },
      knowledge: {
        title: 'Wissensdatenbank',
        description:
          'Dokumente und Teamrichtlinien ordnen, nach Bedeutung durchsuchen und dem AI Agent als Kontext geben.',
      },
      users: {
        title: 'Benutzer',
        description:
          'Mitglieder einladen sowie Konten und Abteilungen verwalten.',
      },
      apiKeys: {
        title: 'API-Schlüssel',
        description:
          'Schlüssel für Integrationen und Skripte ausstellen und jederzeit prüfen oder widerrufen.',
      },
      databaseExplorer: {
        title: 'Datenbank-Explorer',
        description:
          'Tabellen, Felder, Indizes und Constraints der Anwendungsdatenbanken schreibgeschützt durchsuchen.',
      },
      appearance: {
        title: 'Darstellung und Sprache',
        description:
          'Design, Hell- oder Dunkelmodus und Oberflächensprache wechseln.',
      },
    },
  },

  appearance: {
    title: 'Design',
    mode: 'Farbmodus',
    preset: 'Design',
    light: 'Hell',
    dark: 'Dunkel',
    system: 'System',
    themes: { default: 'Großzügig', compact: 'Kompakt' },
    saveFailed:
      'Ihre Einstellung konnte nicht gespeichert werden. Bitte versuchen Sie es erneut.',
  },
  app: {
    title: 'NocoBase',
  },
  actions: {
    close: 'Schließen',
    done: 'Fertig',
    save: 'Speichern',
    cancel: 'Abbrechen',
    confirm: 'Bestätigen',
    language: 'Sprache',
  },
  notices: {
    serverLocaleFallback:
      'Der Server unterstützt diese Sprache nicht, daher erscheinen Servermeldungen auf Englisch.',
    languageChangeFailed:
      'Die Sprache konnte nicht gewechselt werden. Bitte versuchen Sie es erneut.',
  },
  account: {
    signOutFailed: 'Abmeldung fehlgeschlagen. Bitte versuchen Sie es erneut.',
    openMenu: 'Kontomenü öffnen',
    fallback: 'Konto',
    signOut: 'Abmelden',
    signingOut: 'Abmeldung läuft…',
  },
  navigation: {
    resources: 'Ressourcen',
    home: 'Startseite',
    open: 'Navigation öffnen',
    close: 'Navigation schließen',
    expand: 'Navigation ausklappen',
    collapse: 'Navigation einklappen',
    toggle: 'Navigation aus- oder einklappen',
    label: 'Anwendungsnavigation',
    description: 'Zu einer Seite dieser Anwendung wechseln.',
    breadcrumb: 'Brotkrümelnavigation',
    breadcrumbMore: 'Zwischenebenen anzeigen',
    moreActions: 'Weitere Aktionen',
    back: 'Zurück',
    backTo: 'Zurück zu {{label}}',
  },
  dataTable: {
    noResults: 'Keine Ergebnisse',
    sortAscending: 'Aufst.',
    sortDescending: 'Abst.',
    sort: 'Sortieren',
    sortBy: 'Sortieren nach',
    filters: 'Filter',
    filtersApplied: 'Filter ({{count}})',
    selectPage: 'Alle auf dieser Seite auswählen',
    hideColumn: 'Ausblenden',
    view: 'Ansicht',
    toggleColumns: 'Spalten ein-/ausblenden',
    selectedCount: '{{selected}} von {{total}} Zeile(n) ausgewählt.',
    rowsPerPage: 'Zeilen pro Seite',
    pageOf: 'Seite {{page}} von {{pageCount}}',
    firstPage: 'Zur ersten Seite',
    previousPage: 'Zur vorherigen Seite',
    nextPage: 'Zur nächsten Seite',
    lastPage: 'Zur letzten Seite',
    filter: 'Filter',
    conditionField: 'Feld',
    conditionOp: 'Bedingung',
    conditionValue: 'Wert',
    addCondition: 'Filter hinzufügen',
    removeCondition: '{{condition}} entfernen',
    ops: {
      eq: 'ist',
      ne: 'ist nicht',
      contains: 'enthält',
      gte: 'ist mindestens',
      lte: 'ist höchstens',
      empty: 'ist leer',
      notEmpty: 'ist nicht leer',
    },
    resizeColumn:
      'Ziehen, um die Breite zu ändern; Doppelklick passt sie an den Inhalt an',
  },
  datePicker: {
    placeholder: 'Datum wählen',
    rangePlaceholder: 'Zeitraum wählen',
    clear: 'Leeren',
  },
};

export default systemDeDE;
