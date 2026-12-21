import type { AdminResource } from './index.js';

/** The settings pages' copy in Russian; `./index.ts` holds the English and Chinese. */
const adminRuRU: AdminResource = {
  pages: {
    itamSettings:
      'Настройки: общие, MDM, процессы, приёмка по накладным, демо-данные; бизнес-руководство',
  },
  authz: {
    collections: {
      manufacturers: 'Производители',
      vendors: 'Поставщики',
      categories: 'Категории',
      models: 'Модели',
      softwareProducts: 'Программные продукты',
      locations: 'Местоположения',
      departments: 'Подразделения',
      onboardingKits: 'Комплекты онбординга',
      people: 'Сотрудники',
      devices: 'Устройства',
      stockItems: 'Позиции запасов',
      entitlements: 'Лицензии',
      purchaseOrders: 'Заказы на закупку',
      approvals: 'Согласования',
      attachmentLinks: 'Вложения',
      repairs: 'Ремонты',
      auditTasks: 'Задачи инвентаризации',
      disposals: 'Списания',
      purchaseOrderLines: 'Позиции заказов на закупку',
      purchaseReceipts: 'Поступления',
      stockHoldings: 'Остатки запасов',
      stockMovements: 'Движения запасов',
      entitlementSeats: 'Места лицензий',
      auditItems: 'Позиции инвентаризации',
      disposalDevices: 'Устройства к списанию',
      historyEvents: 'История',
      changeLogs: 'Журналы изменений',
      allocations: 'Выдачи',
      reminders: 'Напоминания',
    },
    operations: {
      people: { markLeft: 'Отметить уволенным' },
      devices: {
        assign: 'Выдать',
        return: 'Вернуть',
        transfer: 'Передать',
        loan: 'Выдать во временное пользование',
        reserve: 'Зарезервировать',
        correctStatus: 'Исправить статус',
        export: 'Экспорт',
      },
      stockItems: {
        issue: 'Выдача и возврат',
        stockIn: 'Оприходование',
        export: 'Экспорт',
      },
      entitlements: {
        assignSeat: 'Назначение и освобождение мест',
        viewKey: 'Показать ключ',
        export: 'Экспорт',
      },
      purchaseOrders: {
        submit: 'Отправить на согласование',
        approve: 'Согласовать или отклонить',
        order: 'Отметить заказанным',
        receive: 'Принять',
        export: 'Экспорт',
      },
      approvals: { decide: 'Согласовать или отклонить' },
      repairs: { complete: 'Завершить ремонт' },
      auditTasks: {
        start: 'Начать инвентаризацию',
        count: 'Записать результаты пересчёта',
        finish: 'Завершить пересчёт',
        resolve: 'Устранить расхождения',
        cancel: 'Отменить пересчёт',
        export: 'Экспорт',
      },
      disposals: {
        submit: 'Отправить на согласование',
        approve: 'Согласовать или отклонить',
        execute: 'Провести списание',
        export: 'Экспорт',
      },
    },
  },
  notificationTemplates: {
    categories: {
      devices: 'Устройства',
      people: 'Сотрудники',
      comments: 'Комментарии',
    },
    itamLanguage:
      'На языке приложения по умолчанию, независимо от языка интерфейса получателя; текст комментария показывается так, как он написан.',
    items: {
      loanOverdue: {
        name: 'Просрочен возврат',
        trigger:
          'Ночная проверка находит выданное устройство, у которого прошла ожидаемая дата возврата.',
        recipients: 'Ответственный за устройство.',
        rule: 'Один раз на устройство и ожидаемую дату возврата; продолжающаяся просрочка повторно не сообщается.',
        variables: {
          deviceNo: 'Номер устройства.',
          date: 'Ожидаемая дата возврата.',
        },
      },
      leaverRecovery: {
        name: 'Возврат при увольнении',
        trigger:
          'Ночная задача готовит возврат для сотрудника, отмеченного как уволенный, у которого ещё есть устройства, запасы или лицензионные места.',
        recipients:
          'Каждый ответственный за часть этого имущества, только о своей части.',
        rule: 'Один раз на уволенного и ответственного.',
        variables: {
          name: 'Имя уволенного сотрудника.',
          count: 'Сколько его позиций должен закрыть получатель.',
        },
      },
      commentMentioned: {
        name: 'Упоминание в комментарии',
        trigger: 'Комментарий к записи упоминает коллегу через @.',
        recipients: 'Каждый упомянутый коллега.',
        rule: 'Один раз на комментарий и человека.',
        variables: {
          actor: 'Автор комментария.',
          title: 'Запись, к которой оставлен комментарий.',
          text: 'Комментарий, сокращённый, словами автора.',
        },
      },
      commentReplied: {
        name: 'Ответ в обсуждении комментария',
        trigger:
          'Кто-то комментирует запись, которую уже комментировали другие.',
        recipients:
          'Все, кто писал в обсуждении; те, кого ответ упоминает через @, вместо этого получают уведомление об упоминании.',
        rule: 'Один раз на комментарий и человека.',
        variables: {
          actor: 'Автор комментария.',
          title: 'Запись, к которой оставлен комментарий.',
          text: 'Комментарий, сокращённый, словами автора.',
        },
      },
    },
  },
};

export default adminRuRU;
