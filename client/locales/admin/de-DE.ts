import type { AdminResource } from './index.js';

/** The settings pages' copy in German; see `./index.ts`. */
const adminDeDE: AdminResource = {
  pages: {
    itamSettings:
      'Einstellungen: Allgemein, MDM, Abläufe, Wareneingang per Lieferschein, Demodaten; Fachliche Anleitung',
  },
  authz: {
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
