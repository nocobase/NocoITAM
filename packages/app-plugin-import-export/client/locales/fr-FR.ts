import type { ImportExportResource } from './en-US.js';

const frFR: ImportExportResource = {
  truncated: 'Seuls les 5 000 premiers enregistrements ont été exportés.',
  rowLimit:
    'Limite de 5 000 lignes de données par fichier. Scindez le fichier.',
  export: 'Exporter en CSV',
  exportVisible_one: 'Colonne visible ({{count}})',
  exportVisible_other: 'Colonnes visibles ({{count}})',
  exportAll: 'Tous les champs',
  exportLines: 'Par ligne de détail (une ligne par article)',
  import: 'Importer un CSV',
  importExport: 'Importer / exporter',
  importTitle: 'Importer : {{object}}',
  step1:
    'La première ligne contient les noms de colonnes ; vous les associez ensuite aux champs.',
  step2: 'Associez les colonnes et validez ; rien n’est écrit avant l’import.',
  step3: 'Les lignes ont été écrites.',
  file: 'Fichier CSV',
  fileLoaded: '{{name}} · {{rows}} lignes',
  chooseFile: 'Choisir un fichier CSV',
  dropHint: 'Cliquez pour choisir ou déposez un fichier ici',
  replaceFile: 'Cliquez pour choisir un autre fichier',
  readFailed:
    'Impossible de lire le fichier. Choisissez-le à nouveau ou un autre fichier.',
  mapping: 'Correspondance des colonnes',
  mappingField: 'Champ',
  mappingColumn: 'Colonne du fichier',
  groupedRows:
    'Les lignes partageant une valeur « {{field}} » forment une seule fiche, chaque ligne en est une ligne. Chaque champ du document prend la première valeur qu’une ligne du groupe indique ; les lignes suivantes peuvent le laisser vide ou le répéter, mais pas le changer. Sans cette colonne, chaque ligne est une fiche à part.',
  byName: 'rapproché par nom de {{collection}}',
  notMapped: 'Non associé',
  creates_one: '{{count}} à créer',
  creates_other: '{{count}} à créer',
  updates_one: '{{count}} à mettre à jour',
  updates_other: '{{count}} à mettre à jour',
  errors_one: '{{count}} ligne en erreur',
  errors_other: '{{count}} lignes en erreur',
  downloadErrors: 'Télécharger les lignes en erreur',
  line: 'Ligne',
  problem: 'Problème',
  committed: 'Import terminé.',
  validate: 'Valider',
  commit_one: 'Importer {{count}} enregistrement',
  commit_other: 'Importer {{count}} enregistrements',
  close: 'Fermer',
  cancel: 'Annuler',
  problems: {
    conflict:
      'Les identifiants correspondent à des enregistrements différents.',
    writeFailed:
      'La base de données n’a pas pu enregistrer cette ligne. Vérifiez les valeurs.',
    required: '{{field}} est obligatoire',
    notANumber: '{{field}} : « {{value}} » n’est pas un nombre',
    notADate: '{{field}} : « {{value}} » n’est pas une date (YYYY-MM-DD)',
    notAnOption: '{{field}} : « {{value}} » ne fait pas partie de {{options}}',
    unknownItems: '{{field}} : inconnu : {{value}}',
    noMatch: '{{field}} : aucun élément de {{collection}} nommé « {{value}} »',
    ambiguous:
      '{{field}} : plusieurs éléments de {{collection}} s’appellent « {{value}} » ; indiquez son ID',
    duplicate: '{{field}} : « {{value}} » figure aussi à la ligne {{line}}',
    differs: '{{field}} diffère de la ligne {{line}} de « {{group}} »',
    groupFailed: '« {{group}} » non importé : la ligne {{line}} est en erreur',
    exists: 'Cet enregistrement existe déjà',
    cannotCreate:
      'Cette importation ne met à jour que des enregistrements existants',
  },
};

export default frFR;
