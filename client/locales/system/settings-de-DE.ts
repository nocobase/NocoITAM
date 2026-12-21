import type { LocaleResource } from '@nocobase/i18n';
import type settingsEnUS from './settings-en-US.js';

// The template's Settings copy (client/locales/system/settings-en-US.ts) in de-DE.
const settings: LocaleResource<typeof settingsEnUS> = {
  defaultAccess: { title: 'Standard-Datenbereiche' },
  listChanged: 'Die Liste hat sich geändert. Bitte erneut versuchen.',
  setup: {
    title: 'Voraussetzungen der Funktion',
    checking: 'Aktuelle Konfiguration wird geprüft…',
    checkAgain: 'Erneut prüfen',
    ready: 'Die geprüften Voraussetzungen sind erfüllt.',
    missing: 'Prüfen Sie die folgenden Konfigurationspunkte.',
    manageMembers: 'Mitglieder verwalten',
    manageMembersFor: 'Mitglieder von {{role}} verwalten',
    unavailable:
      'Die Prüfung ist gerade nicht möglich. Versuchen Sie es erneut.',
    signIn:
      'Ihre Sitzung ist abgelaufen. Melden Sie sich erneut an, um die Konfiguration zu prüfen.',
    forbidden:
      'Sie haben keinen Zugriff, um diese Konfiguration zu prüfen. Wenden Sie sich an einen Administrator.',
    invalid:
      'Diese Voraussetzung konnte nicht überprüft werden. Bitten Sie die Betreuer der Anwendung, ihre Konfiguration zu prüfen.',
  },
  permissionManagement: 'Berechtigungsverwaltung',

  identityConflict:
    'Diese E-Mail-Adresse oder dieser Benutzername wird bereits verwendet.',
  signInAgain: 'Erneut anmelden',

  title: 'Systemeinstellungen',
  back: 'Zurück',
  navigation: 'Einstellungsnavigation',
  personal: {
    title: 'Persönliche Einstellungen',
    navigation: 'Navigation der persönlichen Einstellungen',
    empty: 'Es gibt noch keine persönlichen Einstellungen.',
    appearance: {
      title: 'Präferenzen',
      description:
        'Dieselben Optionen wie Sprache und Design im Kontomenü; sie gelten für Sie in diesem Browser.',
      pageDescription:
        'Wählen Sie Ihre eigene Oberflächensprache, den Farbmodus und das Design. Änderungen gelten nur für Ihr Konto.',
      languageSection: 'Sprache',
      language: 'Oberflächensprache',
      appearanceSection: 'Farbmodus und Design',
      preset: 'Design',
    },
  },
  home: {
    empty: 'Ihnen stehen noch keine Einstellungen zur Verfügung.',
  },
  permissionManagementDescription:
    'Festlegen, was jede Rolle öffnen und tun kann und welche Daten sie sieht.',
  users: 'Benutzer',
  roles: 'Rollen und Berechtigungen',

  newUser: 'Neuer Benutzer',

  newRole: 'Neue Rolle',
  editRole: 'Rolle bearbeiten',
  name: 'Name',

  enabled: 'Aktiviert',
  disabled: 'Deaktiviert',

  cancel: 'Abbrechen',
  saving: 'Wird gespeichert…',
  confirm: 'Bestätigen',

  discardTitle: 'Änderungen verwerfen?',
  discardHint: 'Ihre ungespeicherten Änderungen gehen verloren.',
  failed:
    'Die Anfrage konnte nicht abgeschlossen werden. Versuchen Sie es erneut.',
  invalidRequest:
    'Einige Werte sind ungültig. Prüfen Sie Ihre Eingaben oder Filter und versuchen Sie es erneut.',
  retry: 'Erneut versuchen',
  loading: 'Wird geladen',
  denied: 'Sie haben keinen Zugriff. Wenden Sie sich an einen Administrator.',
  missing: 'Dieser Datensatz existiert nicht oder wurde gelöscht.',
  conflict:
    'Die Anfrage steht im Konflikt mit den aktuellen Daten. Prüfen Sie den neuesten Stand, bevor Sie es erneut versuchen.',
  sessionEnded: 'Ihre Sitzung ist abgelaufen. Melden Sie sich erneut an.',

  access: 'Zugriff',

  open: 'Systemeinstellungen öffnen',
  leave: 'Systemeinstellungen verlassen',
  search: 'Einstellungen durchsuchen',
  clearSearch: 'Suche löschen',
  noMatches: 'Keine passenden Einstellungen',
};

export default settings;
