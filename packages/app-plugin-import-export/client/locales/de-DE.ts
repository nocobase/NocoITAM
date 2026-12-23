import type { ImportExportResource } from './en-US.js';

const deDE: ImportExportResource = {
  truncated: 'Nur die ersten 5.000 Datensätze wurden exportiert.',
  rowLimit:
    'Pro Datei sind höchstens 5.000 Datenzeilen zulässig. Teilen Sie die Datei auf.',
  export: 'CSV exportieren',
  exportVisible_one: 'Sichtbare Spalte ({{count}})',
  exportVisible_other: 'Sichtbare Spalten ({{count}})',
  exportAll: 'Alle Felder',
  exportLines: 'Nach Positionen (eine Zeile je Position)',
  import: 'CSV importieren',
  importExport: 'Importieren / Exportieren',
  importTitle: '{{object}} importieren',
  step1:
    'Die erste Zeile enthält die Spaltennamen; im nächsten Schritt ordnen Sie sie Feldern zu.',
  step2: 'Spalten zuordnen und prüfen; geschrieben wird erst beim Import.',
  step3: 'Zeilen wurden geschrieben.',
  file: 'CSV-Datei',
  fileLoaded: '{{name}} · {{rows}} Zeilen',
  chooseFile: 'CSV-Datei auswählen',
  dropHint: 'Klicken zum Auswählen oder Datei hierher ziehen',
  replaceFile: 'Klicken, um eine andere Datei zu wählen',
  readFailed:
    'Die Datei konnte nicht gelesen werden. Wählen Sie sie erneut oder eine andere Datei.',
  mapping: 'Spaltenzuordnung',
  mappingField: 'Feld',
  mappingColumn: 'Spalte in der Datei',
  groupedRows:
    'Zeilen mit gleichem Wert in „{{field}}“ bilden einen Datensatz, jede Zeile ist eine Position. Jedes Belegfeld übernimmt den ersten Wert, den eine Zeile der Gruppe angibt; spätere Zeilen dürfen es leer lassen oder wiederholen, aber nicht ändern. Ohne diese Spalte ist jede Zeile ein eigener Datensatz.',
  byName: 'über den Namen ({{collection}}) zugeordnet',
  notMapped: 'Nicht zugeordnet',
  creates_one: '{{count}} anzulegen',
  creates_other: '{{count}} anzulegen',
  updates_one: '{{count}} zu aktualisieren',
  updates_other: '{{count}} zu aktualisieren',
  errors_one: '{{count}} Zeile mit Fehlern',
  errors_other: '{{count}} Zeilen mit Fehlern',
  downloadErrors: 'Fehlerzeilen herunterladen',
  line: 'Zeile',
  problem: 'Problem',
  committed: 'Import abgeschlossen.',
  validate: 'Prüfen',
  commit_one: '{{count}} Datensatz importieren',
  commit_other: '{{count}} Datensätze importieren',
  close: 'Schließen',
  cancel: 'Abbrechen',
  problems: {
    conflict: 'Die Kennungen verweisen auf verschiedene Datensätze.',
    writeFailed:
      'Die Datenbank konnte diese Zeile nicht speichern. Prüfen Sie die Werte.',
    required: '{{field}} ist erforderlich',
    notANumber: '{{field}}: „{{value}}“ ist keine Zahl',
    notADate: '{{field}}: „{{value}}“ ist kein Datum (YYYY-MM-DD)',
    notAnOption: '{{field}}: „{{value}}“ ist keiner der Werte {{options}}',
    unknownItems: '{{field}}: unbekannt: {{value}}',
    noMatch: '{{field}}: kein Eintrag in {{collection}} namens „{{value}}“',
    ambiguous:
      '{{field}}: mehrere Einträge in {{collection}} heißen „{{value}}“; bitte die ID angeben',
    duplicate: '{{field}}: „{{value}}“ steht auch in Zeile {{line}}',
    differs: '{{field}} weicht von Zeile {{line}} von „{{group}}“ ab',
    groupFailed:
      '„{{group}}“ nicht importiert: Zeile {{line}} hat einen Fehler',
    exists: 'Dieser Datensatz existiert bereits',
    cannotCreate: 'Dieser Import aktualisiert nur vorhandene Datensätze',
  },
};

export default deDE;
