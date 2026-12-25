import { answerApi, renderWithApp } from '@nocobase/app-testing/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { QuoteAdvice } from '../../client/components/itam/repair-quote.js';
import enUS from '../../client/locales/en-US.js';

it('says why going on with the repair was not saved', async () => {
  await renderWithApp(
    <QueryClientProvider client={new QueryClient()}>
      <QuoteAdvice
        repair={{
          id: 'r1',
          deviceId: 'd1',
          quoteAmount: 80,
          result: 'inProgress',
        }}
        canDecide
      />
    </QueryClientProvider>,
    {
      namespace: 'itam',
      namespaces: { itam: enUS },
      fetch: answerApi(({ method }) =>
        method === 'PATCH'
          ? Response.json(
              { error: { message: 'The repair is closed' } },
              { status: 422 },
            )
          : { data: { id: 'd1' } },
      ),
    },
  );
  fireEvent.click(
    screen.getByRole('button', { name: enUS.repairs.quote.keepRepairing }),
  );
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'The repair is closed',
  );
});
