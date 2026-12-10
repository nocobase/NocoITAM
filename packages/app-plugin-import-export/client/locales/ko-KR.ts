import type { ImportExportResource } from './en-US.js';

const koKR: ImportExportResource = {
  export: 'CSV 내보내기',
  exportVisible_one: '표시된 열({{count}}개)',
  exportVisible_other: '표시된 열({{count}}개)',
  exportAll: '모든 필드',
  exportLines: '명세별(명세 1건당 1행)',
  import: 'CSV 가져오기',
  importTitle: '{{object}} 가져오기',
  step1: 'CSV 파일을 선택합니다.',
  step2:
    '열을 매핑하고 검증합니다. 가져오기 전까지는 데이터가 기록되지 않습니다.',
  step3: '데이터를 기록했습니다.',
  file: 'CSV 파일',
  fileLoaded: '{{name}} · {{rows}}행',
  mapping: '열 매핑',
  groupedRows:
    '"{{field}}" 값이 같은 행은 하나의 레코드가 됩니다. 첫 행이 문서 본문이고, 각 행이 품목입니다.',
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
    duplicate: '{{field}}: "{{value}}"이(가) {{line}}행과 중복됩니다',
    differs: '{{field}}이(가) "{{group}}"의 첫 행({{line}}행)과 다릅니다',
    groupFailed:
      '"{{group}}"을(를) 가져오지 않았습니다: {{line}}행에 오류가 있습니다',
    exists: '이 레코드는 이미 있습니다',
    cannotCreate: '이 가져오기는 기존 레코드만 업데이트할 수 있습니다',
  },
};

export default koKR;
