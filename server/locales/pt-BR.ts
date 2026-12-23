import type { AppServerResource } from './en-US.js';

const ptBR: AppServerResource = {
  notifications: {
    approvalRequested: 'Aprovação solicitada: {{title}}',
    commentMentioned: '{{actor}} mencionou você em {{title}}',
    commentReplied: '{{actor}} respondeu em {{title}}',
    approvalApproved: 'Aprovado: {{title}}',
    approvalRejected: 'Rejeitado: {{title}}',
    approvalBody: 'Uma solicitação aguarda a sua decisão',
    approvalNoComment: 'O aprovador não deixou comentário',
    auditStarted: 'Inventário iniciado: {{name}}',
    auditStartedBody: 'Previsto até {{date}}',
    loanOverdue: 'Empréstimo atrasado: {{deviceNo}}',
    loanOverdueBody: 'Devolução prevista em {{date}}',
    leaverRecovery: 'Recolher de {{name}}',
    leaverRecoveryBody: '{{count}} dos itens em seu nome cabem a você resolver',
  },
  scheduler: {
    deviceSync: {
      title: 'Sincronização de dispositivos',
      description:
        'Obtém a lista de dispositivos das plataformas de MDM conectadas (Intune, Jamf Pro), atualiza os dados de MDM e vincula os dispositivos do cadastro pelo número de série. Não faz nada se nenhuma plataforma estiver conectada.',
    },
    leavers: {
      title: 'Atualização da situação de emprego',
      description:
        'Marca como ativas as pessoas cujo primeiro dia chegou e como desligadas as que atingiram a data de saída. Executa antes da manutenção diária, para que os lembretes do dia mostrem o que quem saiu ainda possui.',
    },
    daily: {
      title: 'Manutenção diária de ativos',
      description:
        'Prorroga a data de término das assinaturas com renovação automática, libera reservas vencidas e atualiza os lembretes de “Precisa de atenção” na área de trabalho.',
    },
    monthly: {
      title: 'Depreciação mensal de ativos',
      description:
        'Recalcula o valor contábil e a depreciação acumulada de cada dispositivo conforme seu método de depreciação.',
    },
    prune: {
      title: 'Limpar registros de envio',
      description:
        'Exclui os registros expirados usados para evitar envios duplicados.',
    },
  },
};

export default ptBR;
