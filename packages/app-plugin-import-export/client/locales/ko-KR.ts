import type { ImportExportResource } from './en-US.js';

const koKR: ImportExportResource = {
  export: 'CSV 내보내기',
  exportVisible_one: '표시된 열({{count}}개)',
  exportVisible_other: '표시된 열({{count}}개)',
  exportAll: '모든 필드',
  exportLines: '명세별(명세 1건당 1행)',
  import: 'CSV 가져오기',
  importExport: '가져오기 / 내보내기',
  importTitle: '{{object}} 가져오기',
  step1: '첫 행은 열 이름입니다. 다음 단계에서 열을 필드에 연결합니다.',
  step2:
    '열을 매핑하고 검증합니다. 가져오기 전까지는 데이터가 기록되지 않습니다.',
  step3: '데이터를 기록했습니다.',
  file: 'CSV 파일',
  fileLoaded: '{{name}} · {{rows}}행',
  chooseFile: 'CSV 파일 선택',
  dropHint: '클릭해 선택하거나 여기로 끌어다 놓으세요',
  replaceFile: '클릭해 다른 파일 선택',
  readFailed:
    '파일을 읽을 수 없습니다. 다시 선택하거나 다른 파일을 선택하세요.',
  mapping: '열 매핑',
  mappingField: '필드',
  mappingColumn: '파일의 열',
  groupedRows:
    '"{{field}}" 값이 같은 행은 하나의 레코드가 되고, 각 행이 품목입니다. 문서 항목은 그룹에서 처음 입력된 값을 사용합니다. 이후 행은 비우거나 같은 값을 쓸 수 있지만 다른 값은 쓸 수 없습니다. 이 열을 연결하지 않으면 각 행이 하나의 레코드가 됩니다.',
  byName: '{{collection}} 이름으로 대조',
  notMapped: '매핑 안 됨',
  creates_one: '신규 {{count}}건',
  creates_other: '신규 {{count}}건',
  updates_one: '업데이트 {{count}}건',
  updates_other: '업데이트 {{count}}건',
  errors_one: '오류가 있는 행 {{count}}개',
  errors_other: '오류가 있는 행 {{count}}개',
  downloadErrors: '오류 행 다운로드',
  line: '행',
  problem: '문제',
  committed: '가져오기가 완료되었습니다.',
  validate: '검증',
  commit_one: '{{count}}건 가져오기',
  commit_other: '{{count}}건 가져오기',
  close: '닫기',
  cancel: '취소',
  problems: {
    required: '{{field}}은(는) 필수입니다',
    notANumber: '{{field}}: "{{value}}"은(는) 숫자가 아닙니다',
    notADate: '{{field}}: "{{value}}"은(는) 날짜가 아닙니다(YYYY-MM-DD)',
    notAnOption: '{{field}}: "{{value}}"은(는) 선택지({{options}})에 없습니다',
    unknownItems: '{{field}}: 알 수 없는 값 {{value}}',
    noMatch: '{{field}}: 이름이 "{{value}}"인 {{collection}}이(가) 없습니다',
    ambiguous:
      '{{field}}: 이름이 "{{value}}"인 {{collection}}이(가) 여러 개입니다. ID를 입력하세요',
    duplicate: '{{field}}: "{{value}}"이(가) {{line}}행과 중복됩니다',
    differs: '{{field}}이(가) "{{group}}"의 {{line}}행 값과 다릅니다',
    groupFailed:
      '"{{group}}"을(를) 가져오지 않았습니다: {{line}}행에 오류가 있습니다',
    exists: '이 레코드는 이미 있습니다',
    cannotCreate: '이 가져오기는 기존 레코드만 업데이트할 수 있습니다',
  },
};

export default koKR;
