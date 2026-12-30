import settings from './settings-pt-BR.js';
import type { SystemResource } from './en-US.js';
import deviceApprovalPtBR from '#extensions/nocobase-device-approval/locales/pt-BR';

/** The Brazilian Portuguese copy of what the template ships; see `./en-US.ts`. */
const systemPtBR: SystemResource = {
  'network.offline': 'Você está offline. Verifique sua conexão de rede.',
  'network.unstable':
    'A conexão de rede está instável, por isso as páginas não podem ser atualizadas automaticamente no momento. Reconectando…',
  'network.retry': 'Tentar novamente agora',
  'network.showMore': 'Mostrar o aviso completo',
  'network.showLess': 'Mostrar menos',
  'navigation.contentFailed': 'Não foi possível carregar esta navegação.',
  databaseExplorer: {
    title: 'Explorador de banco de dados',
    description:
      'Navegue pelas conexões de banco de dados, tabelas e campos do aplicativo.',
    connection: 'Conexão',
    chooseConnection: 'Escolha uma conexão',
    defaultConnection: 'Padrão',
    schemaManagement: {
      managed: 'Gerenciado pelo aplicativo',
      external: 'Gerenciado externamente',
    },
    tables: 'Tabelas',
    tablesIn: 'Tabelas em {{connection}}',
    searchTables: 'Pesquisar por nome ou título da tabela',
    clearSearch: 'Limpar pesquisa',
    tableCount_one: '{{count}} tabela',
    tableCount_other: '{{count}} tabelas',
    tablesMatched_one: '{{count}} de {{total}} tabelas corresponde',
    tablesMatched_other: '{{count}} de {{total}} tabelas correspondem',
    loadingTables_one: 'Carregando tabelas… {{count}} lida até agora',
    loadingTables_other: 'Carregando tabelas… {{count}} lidas até agora',
    truncated_one:
      'Apenas {{count}} tabela é listada; a pesquisa abrange somente ela.',
    truncated_other:
      'Apenas as primeiras {{count}} tabelas são listadas; a pesquisa abrange somente essas tabelas.',
    partial_one:
      'O carregamento parou após {{count}} tabela; a pesquisa abrange somente essa tabela.',
    partial_other:
      'O carregamento parou após {{count}} tabelas; a pesquisa abrange somente essas tabelas.',
    selectedHidden: 'A tabela aberta “{{table}}” não corresponde à pesquisa.',
    kind: {
      table: 'Tabela',
      view: 'Visão',
      materializedView: 'Visão materializada',
    },
    kindLabel: 'Tipo',
    collectionName: 'Nome',
    tableName: 'Tabela',
    schema: 'Esquema',
    fields: 'Campos',
    fieldsOf: 'Campos de {{table}}',
    searchFields: 'Pesquisar por nome, título ou tipo do campo',
    fieldCount_one: '{{count}} campo',
    fieldCount_other: '{{count}} campos',
    fieldsMatched_one: '{{count}} de {{total}} campos corresponde',
    fieldsMatched_other: '{{count}} de {{total}} campos correspondem',
    column: {
      field: 'Campo',
      type: 'Tipo',
      nullable: 'Aceita nulo',
      references: 'Referências',
    },
    primaryKey: 'Chave primária',
    yes: 'Sim',
    no: 'Não',
    notReported: 'Não informado',
    notApplicable: 'Não se aplica',
    relationNullable: 'Relação, não uma coluna',
    nullableTag: {
      yes: 'Aceita nulo',
      no: 'Não nulo',
      unknown: 'Não informado se aceita nulo',
    },
    none: 'Nenhuma',
    warnings_one: '{{count}} observação da inspeção',
    warnings_other: '{{count}} observações da inspeção',
    warningDescription: 'Alguns detalhes podem estar incompletos.',
    backToTables: 'Todas as tabelas',
    selectTable: 'Selecione uma tabela para ver seus campos.',
    loading: 'Carregando',
    signIn: 'Entrar',
    retry: 'Tentar novamente',
    notice: {
      unauthenticated: 'Sessão expirada',
      forbidden: 'Você não tem permissão para navegar pelos bancos de dados',
      connectionNotFound: 'Esta conexão não existe',
      tableNotFound: 'Esta tabela não existe na conexão',
      unavailable: 'O banco de dados está indisponível no momento',
      failed: 'Não foi possível carregar as informações do banco de dados',
      noConnections: 'Nenhuma conexão de banco de dados está configurada',
      noTables: 'Esta conexão não tem tabelas',
      noFields: 'Esta tabela não tem campos',
      unresolvable:
        'A definição salva desta tabela não corresponde ao banco de dados, por isso ela não pode ser exibida. Peça a um administrador para conciliá-las.',
      nameConflict:
        'O nome de uma tabela não segue as regras de nomenclatura da conexão, ou duas tabelas recebem o mesmo nome por essas regras, por isso não é possível listar as tabelas. Renomeie a tabela ou altere as configurações de nomenclatura da conexão.',
      tableNameConflict:
        'O nome desta tabela não segue as regras de nomenclatura da conexão ou resulta no mesmo nome de outra tabela, por isso não é possível exibir os detalhes dela. Renomeie a tabela ou altere as configurações de nomenclatura da conexão.',
      readDenied:
        'A conta do banco de dados não tem permissão para ler este esquema',
      invalidRequest: 'O banco de dados recusou esta solicitação',
      timeout: 'O banco de dados não respondeu a tempo',
    },
    hint: {
      noConnections:
        'Adicione uma em database.connections no config.yml e reinicie o aplicativo.',
      noTables:
        'As tabelas aparecerão aqui depois de criadas neste banco de dados.',
      noFields:
        'Os campos aparecerão aqui depois de adicionados a esta tabela.',
    },
    refresh: 'Atualizar',
    tableComment: 'Comentário:',
    structureView: 'Visualização da estrutura',
    view: { logical: 'Definição lógica', physical: 'Estrutura física' },
    attribute: {
      default: 'Padrão: {{value}}',
      autoIncrement: 'Autoincremento',
      unique: 'Único',
      length: 'Comprimento {{value}}',
      precision: 'Precisão {{value}}',
      values_one: '{{count}} opção',
      values_other: '{{count}} opções',
    },
    relation: {
      belongsTo: 'Muitos para um',
      hasOne: 'Um para um',
      hasMany: 'Um para muitos',
      belongsToMany: 'Muitos para muitos',
    },
    indexes: 'Índices',
    constraints: 'Restrições',
    itemCount_one: '{{count}} item',
    itemCount_other: '{{count}} itens',
    index: { partial: 'Parcial', valid: 'Válido', invalid: 'Inválido' },
    sql: {
      viewDefinition: 'Definição da visão (SQL somente leitura)',
      copy: 'Copiar SQL',
      copied: 'SQL copiado',
      copyFailed: 'Não foi possível copiar o SQL',
      expand: 'Mostrar tudo',
      collapse: 'Mostrar menos',
    },
    physical: {
      loading: 'Lendo a estrutura física',
      columns: 'Colunas',
      foreignKeys: 'Chaves estrangeiras',
      indexes: 'Índices',
      constraints: 'Restrições de unicidade e de verificação',
      noDefault: 'Sem valor padrão',
    },
    warning: {
      partial: 'Só foi possível ler uma parte: {{aspect}}.',
      incomplete: 'Só foi possível ler uma parte: {{aspect}}.',
      unsupported:
        'Este banco de dados não fornece esta informação: {{aspect}}.',
      jsonDefault:
        'O valor padrão de um campo JSON não é um JSON válido; ele é exibido como o banco de dados o gravou.',
    },
    aspect: {
      columns: 'colunas',
      primaryKey: 'chave primária',
      uniqueConstraints: 'restrições de unicidade',
      indexes: 'índices',
      foreignKeys: 'chaves estrangeiras',
      checkConstraints: 'restrições de verificação',
      comments: 'comentários',
      viewDefinition: 'definição da visão',
      unknown: 'estrutura',
    },
  },
  pendingFeedback: {
    working: 'Processando…',
    longWait:
      'Está demorando mais do que o normal. Você pode continuar aguardando.',
  },
  taskProgress: {
    queued: 'Aguardando início',
    running: 'Em andamento',
    completed: 'Concluída',
    failed: 'Falhou',
    canceled: 'Cancelada',
    count: '{{processed}} de {{total}}',
    processed: '{{processed}} processados',
    background: 'Continua em execução se você sair desta página.',
  },
  listFeedback: {
    loading: 'Carregando',
    forbidden: 'Acesso negado',
    unauthenticated: 'Sessão expirada',
    refreshFailed: 'Falha ao atualizar; mostrando os dados anteriores',
    retry: 'Tentar novamente',
    retrying: 'Tentando novamente…',
    clear: 'Limpar filtros',
    signIn: 'Entrar',
  },
  flowDiagram: {
    controls: 'Controles do diagrama',
    fitView: 'Ajustar à tela',
    fullscreen: 'Tela cheia',
    exitFullscreen: 'Sair da tela cheia',
    escapeHint: 'Pressione Esc para sair',
    leavesTo: 'Segue para',
    arrivesFrom: 'Chega de',
    otherRoutes: 'Outras transições',
    minimap: 'Visão geral do diagrama',

    configure: 'Configurar',
    overview: 'Visão geral do diagrama',
    actualSize: 'Tamanho real',
    states: 'Estados',
    transitions: 'Transições',
    configurable: 'Parâmetros',
    current: 'Atual',
    visited: 'Percorrido',
    initial: 'Inicial',
    final: 'Final',
    state: 'Estado',
    zoomOut: 'Diminuir zoom',
    zoomIn: 'Aumentar zoom',
    fit: 'Ajustar à tela',

    empty: 'Nenhum estado para exibir.',
    loading: 'Organizando o diagrama…',
    failed: 'Não foi possível organizar este diagrama.',
    nodeHelp: 'Pressione Enter ou Espaço para selecionar um estado.',
    edgeHelp: 'Pressione Enter ou Espaço para selecionar uma transição.',
  },
  settings,

  'auth.passwordResetSuccess':
    'Sua senha foi redefinida. Entre com a nova senha.',
  'auth.requestNewResetLink': 'Solicitar um novo link de redefinição',

  // The UI Library block of the `/device` page; the keys below may reword it.
  ...deviceApprovalPtBR,
  'auth.welcome': 'Bem-vindo de volta',
  'auth.loginDescription':
    'Entre com seu nome de usuário ou e-mail e sua senha.',
  'auth.registerTitle': 'Criar uma conta',
  'auth.registerDescription': 'Crie uma conta para começar.',
  'auth.registrationAccepted': 'Solicitação de cadastro enviada',
  'auth.registrationGuidance':
    'Tente entrar com o nome de usuário e a senha que você enviou. Se este e-mail já tiver uma conta, os novos dados não terão efeito. Entre com sua conta original ou recupere sua senha. Antes de entrar, siga as instruções de verificação fornecidas pelo aplicativo, se houver.',
  'auth.forgotTitle': 'Esqueci a senha',
  'auth.forgotDescription':
    'Informe seu e-mail e enviaremos um link de redefinição se a conta existir.',
  'auth.passwordResetUnavailable':
    'A redefinição de senha por conta própria não está ativada. Contate um administrador para redefinir sua senha.',
  'auth.capabilityLoadFailed':
    'Não foi possível verificar se a redefinição de senha está disponível.',
  'auth.retry': 'Tentar novamente',
  'auth.loading': 'Carregando',
  'auth.resetDescription': 'Escolha uma nova senha para sua conta.',
  'auth.resetTitle': 'Redefinir senha',
  'auth.identifier': 'Nome de usuário ou e-mail',
  'auth.password': 'Senha',
  'auth.signIn': 'Entrar',
  'auth.signingIn': 'Entrando…',
  'auth.hidePassword': 'Ocultar senha',
  'auth.showPassword': 'Mostrar senha',
  'auth.forgotLink': 'Esqueceu a senha?',
  'auth.noAccount': 'Não tem uma conta?',
  'auth.signUp': 'Cadastrar-se',
  'auth.createAccount': 'Criar conta',
  'auth.creatingAccount': 'Criando conta…',
  'auth.name': 'Nome',
  'auth.username': 'Nome de usuário',
  'auth.email': 'E-mail',
  'auth.confirmPassword': 'Confirmar senha',
  'auth.existingAccount': 'Já tem uma conta?',
  'auth.passwordMismatch': 'As senhas não coincidem.',
  'auth.resetting': 'Redefinindo…',
  'auth.newPassword': 'Nova senha',
  'auth.confirmNewPassword': 'Confirmar nova senha',
  'auth.invalidResetLink':
    'Este link de redefinição de senha é inválido ou expirou.',
  'auth.backToSignIn': 'Voltar para entrar',
  'auth.sendResetLink': 'Enviar link de redefinição',
  'auth.sending': 'Enviando…',
  'auth.resetSent': 'Se a conta existir, um link de redefinição foi enviado.',
  'auth.rememberPassword': 'Lembrou a senha?',
  'auth.methods': 'Formas de entrar',
  'auth.or': 'Ou continue com',
  'auth.continueWith': 'Continuar com {provider}',
  'auth.about': 'Sobre este aplicativo',
  'auth.platform': 'Plataforma de aplicativos nativa em IA',
  'auth.marketingTitleFirst': 'AI + NocoBase',
  'auth.marketingTitleSecond': 'Build reliable business systems',
  'auth.marketingDescription':
    'Dê à IA um framework de frontend flexível para moldar cada experiência, enquanto o NocoBase protege os dados, as permissões e a governança por baixo.',
  'auth.frontend': 'Frontend nativo em IA',
  'auth.frontendDescription':
    'Componha interfaces livremente sobre um framework flexível.',
  'auth.foundation': 'Base NocoBase',
  'auth.foundationDescription':
    'Dados, controle de acesso e governança confiáveis.',
  'auth.extensible': 'Extensível',
  'auth.extensibleDescription':
    'Personalize por configuração, pontos de extensão, plugins ou assumindo partes do código-fonte.',
  'auth.marketingFooter': 'Liberdade em cima. Confiança embaixo.',
  'status.loading': 'Carregando',
  'status.refreshing': 'Atualizando',
  'status.loadingPage': 'Carregando página',
  'status.denied': 'Acesso negado',
  'status.pageFailed': 'Não foi possível carregar a página',
  'status.retry': 'Tentar novamente',
  'status.reloadPage': 'Recarregar página',
  'status.retryFailedDescription':
    'Ainda não foi possível carregar. Recarregar a página inteira pode ajudar; as alterações não salvas nesta página podem ser perdidas.',
  'navigation.brandHome': 'Início do NocoBase',
  'routeOverlay.close': 'Fechar',
  'routeOverlay.discardTitle': 'Descartar alterações?',
  'routeOverlay.discardDescription':
    'Suas alterações não foram salvas e serão perdidas.',
  'routeOverlay.keepEditing': 'Continuar editando',
  'routeOverlay.discard': 'Descartar',
  'status.deniedDescription': 'Você não tem permissão para acessar {{label}}.',
  'status.deniedPage': 'Você não tem permissão para acessar esta página.',
  'status.routeFailedDescription':
    'Não foi possível carregar a rota {{label}} de {{packageName}}.',
  shell: {
    basedOnTemplate: 'Baseado no modelo {{name}} v{{version}}',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'Build reliable business systems',
  },
  home: {
    platform: 'NocoBase · Plataforma de aplicativos nativa em IA',
    title: 'Descreva, e o seu agente constrói',
    description:
      'Este aplicativo é desenvolvido conversando com o seu agente de programação. Diga a ele, em palavras simples, do que o negócio precisa, e ele escreve as páginas, os modelos de dados, as APIs e os processos de negócio neste projeto.',
    steps: {
      describe: {
        title: 'Descreva a necessidade',
        description:
          'Diga quem usa, quais dados guarda e o que deve acontecer.',
      },
      build: {
        title: 'Deixe o agente construir',
        description:
          'Ele lê este projeto e seus recursos integrados e depois escreve o código.',
      },
      review: {
        title: 'Confira e ajuste',
        description:
          'Atualize a página para testar e peça alterações da mesma forma.',
      },
    },
    example: {
      title: 'Experimente um pedido como este',
      text: 'Crie um aplicativo de pedidos de compra.\n\nUm pedido tem número, item, solicitante, valor e status de aprovação. Os solicitantes criam pedidos e veem apenas os seus; os revisores veem todos os pedidos pendentes e os aprovam ou rejeitam.\nDepois de uma decisão, notifique o solicitante na caixa de entrada com um link para o pedido.',
      hint: 'Cole no Claude Code, Codex, Cursor ou em qualquer agente de programação aberto neste projeto.',
    },
    capabilitiesTitle: 'Recursos integrados',
    capabilitiesDescription:
      'O seu agente usa estes recursos diretamente em vez de construí-los do zero. Abra um para obter um prompt que você pode editar e copiar.',
    capabilitiesDescriptionWithNotEnabled:
      'Estes recursos vêm com o aplicativo e seu agente os reutiliza ao desenvolver. Os marcados como Não ativado já estão pré-instalados: abra um para ver como ativá-lo.',
    notEnabled: 'Não ativado',
    notEnabledLabel: '{{title}}, não ativado. Ver como ativar',
    prompt: {
      copy: 'Copiar',
      copiedShort: 'Copiado',
      copied: 'Prompt copiado',
      copyFailed:
        'Não foi possível copiar. Selecione o texto e copie manualmente.',
    },
    capabilities: {
      auth: {
        title: 'Autenticação',
        description:
          'Entrada, cadastro, redefinição de senha e login único da empresa.',
      },

      authorization: {
        title: 'Permissões',
        description:
          'Controle quem pode abrir quais páginas, executar quais ações e ver quais registros.',
      },
      workflow: {
        title: 'Fluxos de trabalho',
        description:
          'Leve os registros de negócio por etapas, com espera, prazos, novas tentativas e um histórico de quem fez o quê.',
      },
      approvals: {
        title: 'Aprovações',
        description:
          'Envie e trate aprovações, consulte os registros e gerencie fluxos com versões.',
      },
      scheduler: {
        title: 'Tarefas agendadas',
        description:
          'Execute trabalhos de negócio em horários definidos e veja a próxima execução e seus resultados.',
      },
      notification: {
        title: 'Notificações',
        description:
          'Envie mensagens no aplicativo, e-mails ou mensagens de bots de grupo quando algo acontecer.',
      },
      mail: {
        title: 'Correio',
        description:
          'Conecte caixas de correio pessoais e depois leia, responda e envie e-mails de negócio.',
      },
      file: {
        title: 'Arquivos',
        description:
          'Envie arquivos, anexe-os a registros e visualize-os ou baixe-os.',
      },

      agents: {
        title: 'AI Agent',
        description:
          'O assistente de chat integrado, com habilidades, escolha de modelo e acompanhamento do uso.',
      },
      knowledge: {
        title: 'Base de conhecimento',
        description:
          'Organize documentos e diretrizes da equipe, pesquise por significado e forneça-os ao AI Agent como contexto.',
      },
      users: {
        title: 'Usuários',
        description: 'Convide membros e gerencie contas e departamentos.',
      },
      apiKeys: {
        title: 'Chaves de API',
        description:
          'Emita chaves para integrações e scripts, e revise-as ou revogue-as a qualquer momento.',
      },
      databaseExplorer: {
        title: 'Explorador de banco de dados',
        description:
          'Navegue, somente para leitura, pelas tabelas, campos, índices e restrições dos bancos de dados do aplicativo.',
      },
      appearance: {
        title: 'Aparência e idioma',
        description:
          'Troque o tema, o modo claro ou escuro e o idioma da interface.',
      },
    },
  },

  appearance: {
    title: 'Tema',
    mode: 'Modo de cor',
    preset: 'Tema',
    light: 'Claro',
    dark: 'Escuro',
    system: 'Sistema',
    themes: { default: 'Espaçoso', compact: 'Compacto' },
    saveFailed: 'Não foi possível salvar sua preferência. Tente novamente.',
  },
  app: {
    title: 'NocoBase',
  },
  actions: {
    close: 'Fechar',
    done: 'Concluído',
    save: 'Salvar',
    cancel: 'Cancelar',
    confirm: 'Confirmar',
    language: 'Idioma',
  },
  notices: {
    serverLocaleFallback:
      'O servidor não oferece este idioma, então as mensagens do servidor usarão o inglês.',
    languageChangeFailed:
      'Não foi possível concluir a troca de idioma. Tente novamente.',
  },
  account: {
    signOutFailed: 'Não foi possível sair. Tente novamente.',
    openMenu: 'Abrir menu da conta',
    fallback: 'Conta',
    signOut: 'Sair',
    signingOut: 'Saindo…',
  },
  navigation: {
    resources: 'Recursos',
    home: 'Início',
    open: 'Abrir navegação',
    close: 'Fechar navegação',
    expand: 'Expandir navegação',
    collapse: 'Recolher navegação',
    toggle: 'Expandir ou recolher navegação',
    label: 'Navegação do aplicativo',
    description: 'Vá para uma página deste aplicativo.',
    breadcrumb: 'Trilha de navegação',
    breadcrumbMore: 'Mostrar os níveis intermediários',
    moreActions: 'Mais ações',
    back: 'Voltar',
    backTo: 'Voltar para {{label}}',
  },
  dataTable: {
    noResults: 'Nenhum resultado',
    sortAscending: 'Crescente',
    sortDescending: 'Decrescente',
    sort: 'Ordenar',
    sortBy: 'Ordenar por',
    filters: 'Filtros',
    filtersApplied: 'Filtros ({{count}})',
    selectPage: 'Selecionar tudo nesta página',
    hideColumn: 'Ocultar',
    view: 'Exibição',
    toggleColumns: 'Mostrar colunas',
    selectedCount: '{{selected}} de {{total}} linha(s) selecionada(s).',
    rowsPerPage: 'Linhas por página',
    pageOf: 'Página {{page}} de {{pageCount}}',
    firstPage: 'Ir para a primeira página',
    previousPage: 'Ir para a página anterior',
    nextPage: 'Ir para a próxima página',
    lastPage: 'Ir para a última página',
    filter: 'Filtrar',
    conditionField: 'Campo',
    conditionOp: 'Condição',
    conditionValue: 'Valor',
    addCondition: 'Adicionar filtro',
    removeCondition: 'Remover {{condition}}',
    ops: {
      eq: 'é',
      ne: 'não é',
      contains: 'contém',
      gte: 'é no mínimo',
      lte: 'é no máximo',
      empty: 'está vazio',
      notEmpty: 'não está vazio',
    },
    resizeColumn:
      'Arraste para redimensionar; clique duas vezes para ajustar ao conteúdo',
  },
  datePicker: {
    placeholder: 'Escolher uma data',
    rangePlaceholder: 'Escolher um intervalo de datas',
    clear: 'Limpar',
  },
};

export default systemPtBR;
