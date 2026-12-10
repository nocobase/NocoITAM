import type { ImportExportResource } from './en-US.js';

const ptBR: ImportExportResource = {
  export: 'Exportar CSV',
  import: 'Importar CSV',
  importTitle: 'Importar {{object}}',
  step1: 'Escolha um arquivo CSV.',
  step2: 'Mapeie as colunas e valide; nada é gravado até você importar.',
  step3: 'As linhas foram gravadas.',
  file: 'Arquivo CSV',
  fileLoaded: '{{name}} · {{rows}} linhas',
  mapping: 'Mapeamento de colunas',
  groupedRows:
    'Linhas com o mesmo "{{field}}" formam um registro: a primeira linha descreve o documento, cada linha é uma linha do documento.',
  byName: 'associado pelo nome em {{collection}}',
  notMapped: 'Não mapeado',
  creates_one: '{{count}} a criar',
  creates_other: '{{count}} a criar',
  updates_one: '{{count}} a atualizar',
  updates_other: '{{count}} a atualizar',
  errors_one: '{{count}} linha com erros',
  errors_other: '{{count}} linhas com erros',
  downloadErrors: 'Baixar linhas com erro',
  line: 'Linha',
  problem: 'Problema',
  committed: 'Importação concluída.',
  validate: 'Validar',
  commit_one: 'Importar {{count}} registro',
  commit_other: 'Importar {{count}} registros',
  close: 'Fechar',
  cancel: 'Cancelar',
  problems: {
    required: '{{field}} é obrigatório',
    notANumber: '{{field}}: "{{value}}" não é um número',
    notADate: '{{field}}: "{{value}}" não é uma data (YYYY-MM-DD)',
    notAnOption: '{{field}}: "{{value}}" não está entre {{options}}',
    unknownItems: '{{field}}: desconhecido: {{value}}',
    noMatch: '{{field}}: nenhum {{collection}} chamado "{{value}}"',
    duplicate: '{{field}}: "{{value}}" também aparece na linha {{line}}',
    differs:
      '{{field}} difere da primeira linha de "{{group}}" (linha {{line}})',
    groupFailed: '"{{group}}" não importado: a linha {{line}} tem um erro',
    exists: 'Este registro já existe',
    cannotCreate: 'Esta importação só atualiza registros existentes',
  },
};

export default ptBR;
