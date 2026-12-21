import type { AdminResource } from './index.js';

/** The settings pages' copy in Brazilian Portuguese; see `./index.ts`. */
const adminPtBR: AdminResource = {
  pages: {
    itamSettings:
      'Configurações: Geral, MDM, Fluxos, Recebimento por notas de entrega, Dados de demonstração; Orientações de negócio',
  },
  authz: {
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
