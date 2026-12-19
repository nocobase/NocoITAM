import type { AdminResource } from './index.js';

/** The settings pages' copy in Brazilian Portuguese; see `./index.ts`. */
const adminPtBR: AdminResource = {
  common: {
    loading: 'Carregando',
    retry: 'Tentar novamente',
    signInAgain: 'Entrar novamente',
    loadFailed: 'Não foi possível carregar {{what}}.',
    forbidden: 'Você não tem acesso a {{what}}.',
    sessionEnded: 'Sua sessão terminou.',
    notFound: 'Este registro não existe ou foi excluído.',
    backToList: 'Voltar à lista',
    cancel: 'Cancelar',
    save: 'Salvar',
    create: 'Criar',
    done: 'Concluído',
    actions: 'Ações',
    actionsFor: 'Ações de "{{name}}"',
    refresh: 'Atualizar',
    loadMore: 'Carregar mais',
    copy: 'Copiar',
    copied: 'Copiado',
    failed: 'Algo deu errado. Tente novamente.',
    network:
      'Não foi possível acessar o servidor. Verifique a conexão e tente novamente.',
  },
  users: {
    what: 'os usuários',
    invite: 'Convidar usuários',
    managedRole: 'Gerenciado pelo aplicativo',
    actions: {
      password: 'Redefinir senha',
      delete: 'Excluir',
    },
    dialogs: {
      passwordTitle: 'Redefinir senha',
      passwordDescription:
        'Uma nova senha para "{{name}}". As outras sessões continuam abertas; encerre também todas as sessões se a senha antiga vazou.',
      inviteTitle: 'Convidar usuários',
      inviteDescription:
        'Cada endereço recebe um link para criar uma conta, válido por sete dias.',
    },
    fields: {
      newPassword: 'Nova senha',
      confirmPassword: 'Confirmar senha',
      roles: 'Funções',
      emails: 'Endereços de e-mail',
    },
    hints: {
      password: 'Pelo menos 8 caracteres.',
      emails:
        'Um por linha, ou separados por vírgulas, ponto e vírgula ou espaços.',
      rolesDefault:
        'Todo usuário conectado também recebe o acesso padrão, sejam quais forem suas funções.',
    },
    errors: {
      name: 'Informe um nome',
      emailFormat: 'O endereço de e-mail é inválido',
      username:
        'Um nome de usuário usa letras, dígitos, pontos, hífens e sublinhados',
      password: 'A senha precisa de pelo menos 8 caracteres',
      mismatch: 'As senhas não coincidem',
      roles: 'Escolha pelo menos uma função',
      emailTaken: 'Este endereço de e-mail já está em uso',
      usernameTaken: 'Este nome de usuário já está em uso',
      lastAdministrator: 'O último administrador não pode perder a função.',
      self: 'Você não pode excluir a si mesmo.',
      holdsRecords:
        'Este usuário ainda responde por registros (como responsável por um ativo ou solicitação aberta, responsável por uma integração ou aprovador de uma solicitação pendente), por isso não pode ser excluído. Transfira-os primeiro para outra pessoa ou desative a conta em vez disso.',
      personHoldsAssets:
        'A pessoa vinculada a este usuário ainda tem dispositivos, acessórios ou licenças, por isso a conta não pode ser excluída. Recolha-os primeiro ou desative a conta em vez disso.',
      emailsRequired: 'Informe pelo menos um endereço',
      emailsInvalid: 'Estes endereços são inválidos: {{list}}',
      emailsTooMany: 'Convide no máximo {{max}} endereços por vez',
    },
    toasts: {
      password: 'Senha de "{{name}}" redefinida',
      deleted: 'Usuário "{{name}}" excluído',
    },
    confirm: {
      deleteTitle: 'Excluir o usuário "{{name}}"?',
      deleteBody:
        'Esta ação não pode ser desfeita. Quem ainda responde por registros não pode ser excluído; desative-o em vez disso.',
    },
  },
  invitations: {
    title: 'Convites pendentes',
    description:
      'Convites ainda não aceitos; um link funciona uma única vez, por sete dias.',
    invitedBy: 'Convidado por {{name}} · expira em {{date}}',
    pending: 'Pendente',
    expired: 'Expirado',
    resend: 'Reenviar',
    copyLink: 'Copiar link',
    revoke: 'Revogar',
    send: 'Enviar',
    sent: 'Convite enviado',
    linkOnly: 'Convite criado; copie o link para enviá-lo você mesmo',
    existing: 'Já tem uma conta',
    resultsTitle: 'Convites',
    revokeTitle: 'Revogar o convite para {{email}}?',
    revokeBody: 'O link do convite deixa de funcionar.',
    revoked: 'Convite para {{email}} revogado',
    resent: 'Convite para {{email}} enviado novamente',
    resentLink: 'Um novo link foi criado; copie-o para enviá-lo você mesmo',
    what: 'os convites',
  },
  permissionCheck: {
    someFields: '{{count}} de {{total}} campos',
    fieldsTitle: 'Campos que este usuário lê',
    noFields: 'Nenhum campo',
  },
  pages: {
    itamSettings:
      'Configurações: Geral, MDM, Fluxos, Recebimento por notas de entrega, Dados de demonstração; Orientações de negócio',
  },
  authz: {
    settings: 'Configurações do ITAM',
    settingsActions: {
      read: 'Ver',
      update: 'Editar',
    },
    collections: {
      manufacturers: 'Fabricantes',
      vendors: 'Fornecedores',
      categories: 'Categorias',
      models: 'Modelos',
      softwareProducts: 'Produtos de software',
      locations: 'Locais',
      departments: 'Departamentos',
      onboardingKits: 'Kits de admissão',
      people: 'Pessoas',
      devices: 'Dispositivos',
      stockItems: 'Itens de estoque',
      entitlements: 'Direitos de uso',
      purchaseOrders: 'Pedidos de compra',
      approvals: 'Aprovações',
      attachmentLinks: 'Anexos',
      repairs: 'Reparos',
      auditTasks: 'Tarefas de inventário',
      disposals: 'Baixas',
      purchaseOrderLines: 'Linhas de pedido de compra',
      purchaseReceipts: 'Recebimentos',
      stockHoldings: 'Posses de estoque',
      stockMovements: 'Movimentações de estoque',
      entitlementSeats: 'Assentos de direitos de uso',
      auditItems: 'Itens de inventário',
      disposalDevices: 'Dispositivos da baixa',
      historyEvents: 'Histórico',
      changeLogs: 'Registros de alterações',
      allocations: 'Alocações',
      reminders: 'Lembretes',
    },
    operations: {
      people: {
        markLeft: 'Marcar como desligado',
      },
      devices: {
        assign: 'Atribuir',
        return: 'Devolver',
        transfer: 'Transferir',
        loan: 'Emprestar',
        reserve: 'Reservar',
        correctStatus: 'Corrigir status',
        export: 'Exportar',
      },
      stockItems: {
        issue: 'Entregar e recolher',
        stockIn: 'Dar entrada',
        export: 'Exportar',
      },
      entitlements: {
        assignSeat: 'Atribuir e recuperar assentos',
        viewKey: 'Mostrar chave',
        export: 'Exportar',
      },
      purchaseOrders: {
        submit: 'Enviar para aprovação',
        approve: 'Aprovar ou rejeitar',
        order: 'Marcar como pedido feito',
        receive: 'Receber',
        export: 'Exportar',
      },
      approvals: {
        decide: 'Aprovar ou rejeitar',
      },
      repairs: {
        complete: 'Concluir reparo',
      },
      auditTasks: {
        start: 'Iniciar inventário',
        count: 'Registrar resultados da contagem',
        finish: 'Concluir contagem',
        resolve: 'Resolver diferenças',
        cancel: 'Cancelar contagem',
        export: 'Exportar',
      },
      disposals: {
        submit: 'Enviar para aprovação',
        approve: 'Aprovar ou rejeitar',
        execute: 'Executar baixa',
        export: 'Exportar',
      },
    },
  },
  notificationTemplates: {
    categories: {
      devices: 'Dispositivos',
      people: 'Pessoas',
      comments: 'Comentários',
    },
    itamLanguage:
      'No idioma padrão do aplicativo, qualquer que seja o idioma da interface do destinatário; o texto de um comentário aparece como foi escrito.',
    items: {
      loanOverdue: {
        name: 'Empréstimo atrasado',
        trigger:
          'A verificação noturna encontra um dispositivo emprestado após a data de devolução prevista.',
        recipients: 'O responsável pelo dispositivo.',
        rule: 'Uma vez por dispositivo e data de devolução prevista; um empréstimo que continua atrasado não é avisado de novo.',
        variables: {
          deviceNo: 'O número do dispositivo.',
          date: 'A data de devolução prevista.',
        },
      },
      leaverRecovery: {
        name: 'Recolhimento de desligado',
        trigger:
          'A tarefa noturna prepara o recolhimento para uma pessoa marcada como desligada que ainda tem dispositivos, estoque ou licenças.',
        recipients:
          'Cada responsável por parte desses itens, informado apenas da sua parte.',
        rule: 'Uma vez por pessoa desligada e responsável.',
        variables: {
          name: 'O nome da pessoa desligada.',
          count: 'Quantos dos itens dela cabem ao destinatário resolver.',
        },
      },
      commentMentioned: {
        name: 'Mencionado em um comentário',
        trigger: 'Um comentário em um registro menciona um colega com @.',
        recipients: 'Cada colega mencionado.',
        rule: 'Uma vez por comentário e pessoa.',
        variables: {
          actor: 'O autor do comentário.',
          title: 'O registro comentado.',
          text: 'O comentário, resumido, nas palavras do próprio autor.',
        },
      },
      commentReplied: {
        name: 'Resposta em uma conversa de comentários',
        trigger: 'Alguém comenta um registro que outros já comentaram.',
        recipients:
          'Todos que escreveram na conversa; quem a resposta menciona com @ recebe o aviso de menção no lugar.',
        rule: 'Uma vez por comentário e pessoa.',
        variables: {
          actor: 'O autor do comentário.',
          title: 'O registro comentado.',
          text: 'O comentário, resumido, nas palavras do próprio autor.',
        },
      },
    },
  },
};

export default adminPtBR;
