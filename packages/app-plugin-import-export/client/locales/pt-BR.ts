import type { ImportExportResource } from './en-US.js';

const ptBR: ImportExportResource = {
  truncated: 'Apenas os primeiros 5.000 registros foram exportados.',
  rowLimit:
    'O limite é de 5.000 linhas de dados por arquivo. Divida o arquivo.',
  export: 'Exportar CSV',
  exportVisible_one: 'Coluna visível ({{count}})',
  exportVisible_other: 'Colunas visíveis ({{count}})',
  exportAll: 'Todos os campos',
  exportLines: 'Por item (uma linha por item)',
  import: 'Importar CSV',
  importExport: 'Importar / exportar',
  importTitle: 'Importar {{object}}',
  step1:
    'A primeira linha traz os nomes das colunas; em seguida você as associa aos campos.',
  step2: 'Mapeie as colunas e valide; nada é gravado até você importar.',
  step3: 'As linhas foram gravadas.',
  file: 'Arquivo CSV',
  fileLoaded: '{{name}} · {{rows}} linhas',
  chooseFile: 'Escolher um arquivo CSV',
  dropHint: 'Clique para escolher ou solte um arquivo aqui',
  replaceFile: 'Clique para escolher outro arquivo',
  readFailed:
    'Não foi possível ler o arquivo. Escolha-o novamente ou outro arquivo.',
  mapping: 'Mapeamento de colunas',
  mappingField: 'Campo',
  mappingColumn: 'Coluna no arquivo',
  groupedRows:
    'Linhas com o mesmo "{{field}}" formam um registro, e cada linha é uma linha do documento. Cada campo do documento usa o primeiro valor informado por uma linha do grupo; as linhas seguintes podem deixá-lo vazio ou repeti-lo, mas não alterá-lo. Sem essa coluna, cada linha é um registro próprio.',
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
    conflict: 'Os identificadores correspondem a registros diferentes.',
    writeFailed:
      'O banco de dados não conseguiu salvar esta linha. Confira os valores.',
    required: '{{field}} é obrigatório',
    notANumber: '{{field}}: "{{value}}" não é um número',
    notADate: '{{field}}: "{{value}}" não é uma data (YYYY-MM-DD)',
    notAnOption: '{{field}}: "{{value}}" não está entre {{options}}',
    unknownItems: '{{field}}: desconhecido: {{value}}',
    noMatch: '{{field}}: nenhum {{collection}} chamado "{{value}}"',
    ambiguous:
      '{{field}}: há mais de um {{collection}} chamado "{{value}}"; use o ID',
    duplicate: '{{field}}: "{{value}}" também aparece na linha {{line}}',
    differs: '{{field}} difere da linha {{line}} de "{{group}}"',
    groupFailed: '"{{group}}" não importado: a linha {{line}} tem um erro',
    exists: 'Este registro já existe',
    cannotCreate: 'Esta importação só atualiza registros existentes',
  },
};

export default ptBR;
