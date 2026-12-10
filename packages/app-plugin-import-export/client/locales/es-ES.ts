import type { ImportExportResource } from './en-US.js';

const esES: ImportExportResource = {
  export: 'Exportar CSV',
  import: 'Importar CSV',
  importTitle: 'Importar {{object}}',
  step1: 'Elija un archivo CSV.',
  step2: 'Asigne las columnas y valide; no se escribe nada hasta que importe.',
  step3: 'Se han escrito las filas.',
  file: 'Archivo CSV',
  fileLoaded: '{{name}} · {{rows}} filas',
  mapping: 'Asignación de columnas',
  groupedRows:
    'Las filas que comparten «{{field}}» forman un registro: la primera fila indica el documento y cada fila es una línea.',
  byName: 'asociado por nombre de {{collection}}',
  notMapped: 'Sin asignar',
  creates_one: '{{count}} por crear',
  creates_other: '{{count}} por crear',
  updates_one: '{{count}} por actualizar',
  updates_other: '{{count}} por actualizar',
  errors_one: '{{count}} fila con errores',
  errors_other: '{{count}} filas con errores',
  downloadErrors: 'Descargar las filas con errores',
  line: 'Línea',
  problem: 'Problema',
  committed: 'Importación terminada.',
  validate: 'Validar',
  commit_one: 'Importar {{count}} registro',
  commit_other: 'Importar {{count}} registros',
  close: 'Cerrar',
  cancel: 'Cancelar',
  problems: {
    required: '{{field}} es obligatorio',
    notANumber: '{{field}}: «{{value}}» no es un número',
    notADate: '{{field}}: «{{value}}» no es una fecha (YYYY-MM-DD)',
    notAnOption: '{{field}}: «{{value}}» no es uno de {{options}}',
    unknownItems: '{{field}}: desconocido: {{value}}',
    noMatch: '{{field}}: no hay {{collection}} llamado «{{value}}»',
    duplicate: '{{field}}: «{{value}}» también aparece en la línea {{line}}',
    differs:
      '{{field}} difiere de la primera fila de «{{group}}» (línea {{line}})',
    groupFailed: '«{{group}}» no importado: la línea {{line}} tiene un error',
    exists: 'Este registro ya existe',
    cannotCreate: 'Esta importación solo actualiza registros existentes',
  },
};

export default esES;
