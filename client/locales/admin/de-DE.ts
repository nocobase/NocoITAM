import type { AdminResource } from './index.js';

/** The settings pages' copy in German; see `./index.ts`. */
const adminDeDE: AdminResource = {
  common: {
    loading: 'Wird geladen',
    retry: 'Erneut versuchen',
    signInAgain: 'Erneut anmelden',
    loadFailed: 'Laden fehlgeschlagen: {{what}}.',
    forbidden: 'Sie haben keinen Zugriff auf {{what}}.',
    sessionEnded: 'Ihre Sitzung ist beendet.',
    notFound: 'Dieser Datensatz existiert nicht oder wurde gelöscht.',
    backToList: 'Zurück zur Liste',
    cancel: 'Abbrechen',
    save: 'Speichern',
    create: 'Erstellen',
    done: 'Fertig',
    actions: 'Aktionen',
    actionsFor: 'Aktionen für „{{name}}“',
    refresh: 'Aktualisieren',
    loadMore: 'Mehr laden',
    copy: 'Kopieren',
    copied: 'Kopiert',
    failed: 'Etwas ist schiefgelaufen. Versuchen Sie es erneut.',
    network:
      'Der Server ist nicht erreichbar. Prüfen Sie die Verbindung und versuchen Sie es erneut.',
  },
  users: {
    what: 'die Benutzer',
    invite: 'Benutzer einladen',
    managedRole: 'Von der Anwendung verwaltet',
    actions: {
      password: 'Passwort zurücksetzen',
      delete: 'Löschen',
    },
    dialogs: {
      passwordTitle: 'Passwort zurücksetzen',
      passwordDescription:
        'Ein neues Passwort für „{{name}}“. Andere Sitzungen bleiben angemeldet; melden Sie die Person zusätzlich überall ab, wenn das alte Passwort bekannt geworden ist.',
      inviteTitle: 'Benutzer einladen',
      inviteDescription:
        'Jede Adresse erhält einen Link zum Erstellen eines Kontos, sieben Tage gültig.',
    },
    fields: {
      newPassword: 'Neues Passwort',
      confirmPassword: 'Passwort bestätigen',
      roles: 'Rollen',
      emails: 'E-Mail-Adressen',
    },
    hints: {
      password: 'Mindestens 8 Zeichen.',
      emails:
        'Eine pro Zeile oder getrennt durch Kommas, Semikolons oder Leerzeichen.',
      rolesDefault:
        'Jeder angemeldete Benutzer erhält unabhängig von seinen Rollen auch den Standardzugriff.',
    },
    errors: {
      name: 'Geben Sie einen Namen ein',
      emailFormat: 'Die E-Mail-Adresse ist ungültig',
      username:
        'Ein Benutzername besteht aus Buchstaben, Ziffern, Punkten, Bindestrichen und Unterstrichen',
      password: 'Das Passwort braucht mindestens 8 Zeichen',
      mismatch: 'Die Passwörter stimmen nicht überein',
      roles: 'Wählen Sie mindestens eine Rolle',
      emailTaken: 'Diese E-Mail-Adresse wird bereits verwendet',
      usernameTaken: 'Dieser Benutzername wird bereits verwendet',
      lastAdministrator:
        'Der letzten Administratorin oder dem letzten Administrator kann die Rolle nicht entzogen werden.',
      self: 'Sie können sich nicht selbst löschen.',
      holdsRecords:
        'Dieser Benutzer ist noch für Datensätze zuständig (als Verantwortlicher eines Assets oder offenen Vorgangs, als Onboarding-Verantwortlicher oder als Genehmiger einer offenen Anfrage) und kann daher nicht gelöscht werden. Übergeben Sie diese zuerst an jemand anderen oder deaktivieren Sie das Konto stattdessen.',
      personHoldsAssets:
        'Die mit diesem Benutzer verknüpfte Person hat noch Geräte, Zubehör oder Lizenzen und kann daher nicht gelöscht werden. Nehmen Sie diese zuerst zurück oder deaktivieren Sie das Konto stattdessen.',
      emailsRequired: 'Geben Sie mindestens eine Adresse ein',
      emailsInvalid: 'Diese Adressen sind ungültig: {{list}}',
      emailsTooMany: 'Laden Sie höchstens {{max}} Adressen auf einmal ein',
    },
    toasts: {
      password: 'Passwort von „{{name}}“ zurückgesetzt',
      deleted: 'Benutzer „{{name}}“ gelöscht',
    },
    confirm: {
      deleteTitle: 'Benutzer „{{name}}“ löschen?',
      deleteBody:
        'Dies kann nicht rückgängig gemacht werden. Wer noch für Datensätze verantwortlich ist, kann nicht gelöscht werden; deaktivieren Sie die Person stattdessen.',
    },
  },
  invitations: {
    title: 'Offene Einladungen',
    description:
      'Noch nicht angenommene Einladungen; ein Link funktioniert einmal, sieben Tage lang.',
    invitedBy: 'Eingeladen von {{name}} · läuft am {{date}} ab',
    pending: 'Offen',
    expired: 'Abgelaufen',
    resend: 'Erneut senden',
    copyLink: 'Link kopieren',
    revoke: 'Widerrufen',
    send: 'Senden',
    sent: 'Einladung gesendet',
    linkOnly:
      'Einladung erstellt; kopieren Sie den Link, um ihn selbst zu versenden',
    existing: 'Hat bereits ein Konto',
    resultsTitle: 'Einladungen',
    revokeTitle: 'Einladung an {{email}} widerrufen?',
    revokeBody: 'Der Einladungslink funktioniert nicht mehr.',
    revoked: 'Einladung an {{email}} widerrufen',
    resent: 'Einladung an {{email}} erneut gesendet',
    resentLink:
      'Ein neuer Link wurde erstellt; kopieren Sie ihn, um ihn selbst zu versenden',
    what: 'die Einladungen',
  },
  permissionCheck: {
    someFields: '{{count}} von {{total}} Feldern',
    fieldsTitle: 'Felder, die dieser Benutzer liest',
    noFields: 'Keine Felder',
  },
  pages: {
    itamSettings:
      'Einstellungen: Allgemein, MDM, Abläufe, Wareneingang per Lieferschein, Demodaten; Fachliche Anleitung',
  },
  authz: {
    settings: 'ITAM-Einstellungen',
    settingsActions: { read: 'Ansehen', update: 'Bearbeiten' },
    collections: {
      manufacturers: 'Hersteller',
      vendors: 'Lieferanten',
      categories: 'Kategorien',
      models: 'Modelle',
      softwareProducts: 'Softwareprodukte',
      locations: 'Standorte',
      departments: 'Abteilungen',
      onboardingKits: 'Onboarding-Pakete',
      people: 'Personen',
      devices: 'Geräte',
      stockItems: 'Bestandsartikel',
      entitlements: 'Nutzungsrechte',
      purchaseOrders: 'Bestellungen',
      approvals: 'Freigaben',
      attachmentLinks: 'Anhänge',
      repairs: 'Reparaturen',
      auditTasks: 'Inventuraufgaben',
      disposals: 'Aussonderungen',
      purchaseOrderLines: 'Bestellpositionen',
      purchaseReceipts: 'Wareneingänge',
      stockHoldings: 'Bestandszuordnungen',
      stockMovements: 'Bestandsbewegungen',
      entitlementSeats: 'Plätze von Nutzungsrechten',
      auditItems: 'Inventurpositionen',
      disposalDevices: 'Aussonderungsgeräte',
      historyEvents: 'Verlauf',
      changeLogs: 'Änderungsprotokolle',
      allocations: 'Zuweisungsdatensätze',
      reminders: 'Erinnerungen',
    },
    operations: {
      people: { markLeft: 'Als ausgeschieden markieren' },
      devices: {
        assign: 'Zuweisen',
        return: 'Zurücknehmen',
        transfer: 'Übertragen',
        loan: 'Verleihen',
        reserve: 'Reservieren',
        correctStatus: 'Status korrigieren',
        export: 'Exportieren',
      },
      stockItems: {
        issue: 'Ausgeben und zurücknehmen',
        stockIn: 'Einlagern',
        export: 'Exportieren',
      },
      entitlements: {
        assignSeat: 'Plätze zuweisen und zurückholen',
        viewKey: 'Schlüssel anzeigen',
        export: 'Exportieren',
      },
      purchaseOrders: {
        submit: 'Zur Freigabe einreichen',
        approve: 'Freigeben oder ablehnen',
        order: 'Als bestellt markieren',
        receive: 'Wareneingang buchen',
        export: 'Exportieren',
      },
      approvals: { decide: 'Freigeben oder ablehnen' },
      repairs: { complete: 'Reparatur abschließen' },
      auditTasks: {
        start: 'Inventur starten',
        count: 'Zählergebnisse erfassen',
        finish: 'Zählung abschließen',
        resolve: 'Abweichungen bearbeiten',
        cancel: 'Zählung abbrechen',
        export: 'Exportieren',
      },
      disposals: {
        submit: 'Zur Freigabe einreichen',
        approve: 'Freigeben oder ablehnen',
        execute: 'Aussonderung durchführen',
        export: 'Exportieren',
      },
    },
  },
  notificationTemplates: {
    categories: {
      devices: 'Geräte',
      people: 'Personen',
      comments: 'Kommentare',
    },
    itamLanguage:
      'In der Standardsprache der Anwendung, unabhängig von der Oberflächensprache des Empfängers; der Text eines Kommentars erscheint so, wie er geschrieben wurde.',
    items: {
      loanOverdue: {
        name: 'Ausleihe überfällig',
        trigger:
          'Die nächtliche Prüfung findet ein ausgeliehenes Gerät, dessen erwartetes Rückgabedatum überschritten ist.',
        recipients: 'Der Verantwortliche des Geräts.',
        rule: 'Einmal pro Gerät und erwartetem Rückgabedatum; eine weiterhin überfällige Ausleihe wird nicht erneut gemeldet.',
        variables: {
          deviceNo: 'Die Gerätenummer.',
          date: 'Das erwartete Rückgabedatum.',
        },
      },
      leaverRecovery: {
        name: 'Rückholung bei Austritt',
        trigger:
          'Der nächtliche Auftrag bereitet die Rückholung für eine als ausgetreten markierte Person vor, die noch Geräte, Bestand oder Lizenzplätze hält.',
        recipients:
          'Jeder Verantwortliche eines Teils davon, informiert nur über seinen eigenen Anteil.',
        rule: 'Einmal pro ausgetretener Person und Verantwortlichem.',
        variables: {
          name: 'Der Name der ausgetretenen Person.',
          count: 'Wie viele ihrer Bestände der Empfänger zu erledigen hat.',
        },
      },
      commentMentioned: {
        name: 'In einem Kommentar erwähnt',
        trigger:
          'Ein Kommentar zu einem Datensatz erwähnt einen Kollegen mit @.',
        recipients: 'Jeder erwähnte Kollege.',
        rule: 'Einmal pro Kommentar und Person.',
        variables: {
          actor: 'Der Verfasser des Kommentars.',
          title: 'Der kommentierte Datensatz.',
          text: 'Der Kommentar, gekürzt, in den eigenen Worten des Verfassers.',
        },
      },
      commentReplied: {
        name: 'Antwort in einem Kommentar-Thread',
        trigger:
          'Jemand kommentiert einen Datensatz, den andere bereits kommentiert haben.',
        recipients:
          'Alle, die im Thread geschrieben haben; wer in der Antwort per @ erwähnt wird, erhält stattdessen die Erwähnung.',
        rule: 'Einmal pro Kommentar und Person.',
        variables: {
          actor: 'Der Verfasser des Kommentars.',
          title: 'Der kommentierte Datensatz.',
          text: 'Der Kommentar, gekürzt, in den eigenen Worten des Verfassers.',
        },
      },
    },
  },
};

export default adminDeDE;
