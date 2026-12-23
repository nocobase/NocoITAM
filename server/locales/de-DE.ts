import type { AppServerResource } from './en-US.js';

const deDE: AppServerResource = {
  notifications: {
    approvalRequested: 'Freigabe angefordert: {{title}}',
    commentMentioned: '{{actor}} hat Sie in {{title}} erwähnt',
    commentReplied: '{{actor}} hat in {{title}} geantwortet',
    approvalApproved: 'Freigegeben: {{title}}',
    approvalRejected: 'Abgelehnt: {{title}}',
    approvalBody: 'Eine Anfrage wartet auf Ihre Entscheidung',
    approvalNoComment: 'Kein Kommentar der genehmigenden Person',
    auditStarted: 'Inventur gestartet: {{name}}',
    auditStartedBody: 'Geplant bis {{date}}',
    loanOverdue: 'Verleih überfällig: {{deviceNo}}',
    loanOverdueBody: 'Rückgabe erwartet am {{date}}',
    leaverRecovery: 'Rücknahme von {{name}}',
    leaverRecoveryBody: 'Sie klären {{count}} der Zuweisungen dieser Person',
  },
  scheduler: {
    deviceSync: {
      title: 'Gerätesynchronisierung',
      description:
        'Ruft die Geräteliste der verbundenen MDM-Plattformen (Intune, Jamf Pro) ab, aktualisiert die MDM-Angaben und verknüpft Geräte im Bestand anhand der Seriennummer. Ohne verbundene Plattform geschieht nichts.',
    },
    leavers: {
      title: 'Beschäftigungsstatus aktualisieren',
      description:
        'Setzt neue Mitarbeitende ab ihrem ersten Tag auf aktiv und Personen ab ihrem Austrittsdatum auf ausgeschieden. Läuft vor der täglichen Wartung, damit die Erinnerungen des Tages zeigen, was Ausgeschiedene noch besitzen.',
    },
    daily: {
      title: 'Tägliche Bestandswartung',
      description:
        'Verschiebt die Enddaten automatisch verlängerter Abonnements, gibt abgelaufene Reservierungen frei und aktualisiert die Erinnerungen unter „Braucht Aufmerksamkeit“ im Arbeitsbereich.',
    },
    monthly: {
      title: 'Monatliche Abschreibung',
      description:
        'Berechnet Buchwert und kumulierte Abschreibung jedes Geräts nach seiner Abschreibungsmethode neu.',
    },
    prune: {
      title: 'Übermittlungsbelege bereinigen',
      description:
        'Löscht abgelaufene Belege, die doppelte Übermittlungen verhindern.',
    },
  },
};

export default deDE;
