# Registering a collection

Read this when registering a collection with the import-export plugin or changing what one imports or exports.

## The contract

`ImportExportCollection<Access>` (`@nocobase/app-plugin-import-export/server/tokens`):

| Member                                                         | What it does                                                                                                                                                                                                                                                                                                                                                                |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`                                                         | The collection's path segment, camelCase; registered once until `register()`'s returned `release()` runs.                                                                                                                                                                                                                                                                   |
| `authorize(request, action)`                                   | Runs on every request after sign-in and before the body or filter is read. Throws to refuse; returns `Access`, handed to every other hook.                                                                                                                                                                                                                                  |
| `import.fields`                                                | The fields a row may fill, in the order the mapping step shows them.                                                                                                                                                                                                                                                                                                        |
| `import.match`                                                 | Fields unique in the file; an existing record with the same value is updated. Requires `existing`.                                                                                                                                                                                                                                                                          |
| `import.defaults`                                              | Initial values for new records only; in a grouped import they fill only what no row of the document states.                                                                                                                                                                                                                                                                 |
| `import.group`                                                 | `{ by, lines }`: rows sharing the `by` value make one record, and a file that leaves `by` unmapped makes one per row; a row with an empty `by` fails as `required`; a document field may be stated on any row of its group, and rows stating different values fail as `differs`; `lines` maps row fields to line keys. Requires `createGroup`; such an import only creates. |
| `import.lookup(collection, access)`                            | The records a `reference` field may name: `{ id, names }`. Names compare without case, spaces or punctuation, in any script; an id matches as written (an exported file's UUIDs) first, otherwise a name or id compared normalised must name exactly one record, and a cell that names several fails as `ambiguous`. Each collection is looked up once per import.          |
| `import.existing(match, access)`                               | The existing records' ids and `match` values.                                                                                                                                                                                                                                                                                                                               |
| `import.check(values, access, id?)`                            | The application's rules for a row the plugin found well formed, when validating; `id` is the matched record. Answers `{ message, field? }[]`; writes nothing.                                                                                                                                                                                                               |
| `import.checkGroup(header, lines, access)`                     | `check` for one document; an issue's `line` is the index of the line it concerns.                                                                                                                                                                                                                                                                                           |
| `import.create(values, access)` / `update(id, values, access)` | Write one row through the application's service. A thrown error fails that row. Other rows continue.                                                                                                                                                                                                                                                                        |
| `import.createGroup(header, lines, access)`                    | Write one document and its lines in one transaction, or nothing.                                                                                                                                                                                                                                                                                                            |
| `import.writeIssue(error)`                                     | Optional for create, update and grouped writes. Return a public `{ message, field? }` for a known business refusal (`rejected`). Return `undefined` for other errors. Without a public issue the plugin reports `writeFailed` and hides the exception.                                                                                                                      |
| `export.rows(request, columns, access)`                        | The filtered records and only the readable columns, references as names; the client labels the values.                                                                                                                                                                                                                                                                      |
| `export.lines(request, access)`                                | One row per line of each document the filter selects, in the columns its grouped import reads; offered when the client passes `lineExport`.                                                                                                                                                                                                                                 |
| `export.fileName`                                              | The download's name without `.csv`.                                                                                                                                                                                                                                                                                                                                         |

Cells are read by type: numbers drop thousands separators, booleans accept `1`, `true`, `yes`, `y`, `是` and the labels the client sent for `true` and `false`, dates are `YYYY-MM-DD` or `YYYY/M/D`, an `enum` or `list` option is the option or its label, a `list` splits on `;`, `|` or `,`. Each problem has a `code`, the `field`, the `params` its wording names and an English `message` such as `price: not a number (abc)`; the client words it.

`check` and `checkGroup` run on validate only: at commit the writes check themselves. A row the plugin already refused is not checked, nor is a group with a failed line. An application whose rules live inside its writes can check by writing in a transaction it rolls back, which also returns any number the write allocated.

## Example

```ts
import { ApiError } from '@nocobase/app-server/router';
import { importExportToken } from '@nocobase/app-plugin-import-export/server/tokens';
import { ServiceProvider } from '@nocobase/service-provider';

export default class ProductsImportExportProvider extends ServiceProvider<Application> {
  public readonly name = 'app/products-import-export';

  private release: (() => void) | undefined;

  public override boot(): void {
    const products = this.app.container.resolve(productServiceToken);
    this.release = this.app.container.resolve(importExportToken).register({
      name: 'products',
      authorize: async (request, action) => {
        const scope = await products.scopeFor(
          request,
          action === 'import' ? 'create' : 'read',
        );
        if (!scope)
          throw new ApiError({
            status: 'PERMISSION_DENIED',
            reason: 'FORBIDDEN',
            domain: 'products',
            message: `You may not ${action} products.`,
          });
        return scope;
      },
      import: {
        fields: [
          { key: 'code', type: 'text', required: true, aliases: ['sku'] },
          { key: 'name', type: 'text', required: true },
          {
            key: 'categoryId',
            type: 'reference',
            reference: 'categories',
            aliases: ['category'],
          },
        ],
        match: ['code'],
        lookup: (collection, scope) => products.namesOf(collection, scope),
        existing: (match, scope) =>
          products.listFields(['id', ...match], scope),
        // The service's rules, without writing: validation reports a row
        // the service would refuse.
        check: (values, scope, id) =>
          id ? Promise.resolve([]) : products.problemsOf(values, scope),
        create: (values, scope) => products.create(values, scope),
        update: (id, values, scope) => products.update(id, values, scope),
      },
      export: {
        rows: (request, columns, scope) =>
          products.exportTable(request, columns, scope),
      },
    });
  }

  public override shutdown(): void {
    this.release?.();
    this.release = undefined;
  }
}
```

An application in the same repository that wants to see a complete registration can read NocoITAM's `server/providers/itam/import-export.ts` and `imports.ts`, which register every list for export, the importable ones for import with checks, and purchase orders as a grouped import written in one transaction; its `client/components/itam/import-export.tsx` passes the labels.
