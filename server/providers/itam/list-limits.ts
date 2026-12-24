import { ValidationError } from './errors.js';

export function pagination(page = 1, pageSize = 20, maxSize = 200) {
  if (!Number.isFinite(page)) throw new ValidationError('Invalid page', 'page');
  if (!Number.isFinite(pageSize))
    throw new ValidationError('Invalid page size', 'pageSize');
  page = Math.max(1, Math.trunc(page));
  pageSize = Math.min(maxSize, Math.max(1, Math.trunc(pageSize)));
  if ((page - 1) * pageSize > 1000000)
    throw new ValidationError('Page offset cannot exceed 1000000', 'page');
  return { page, pageSize };
}

export function checkListBounds(
  ids?: readonly string[],
  filter?: Readonly<Record<string, unknown>>,
) {
  if (ids && ids.length > 10000)
    throw new ValidationError('At most 10000 ids', 'ids');
  for (const [key, value] of Object.entries(filter ?? {})) {
    if (Array.isArray(value) && value.length > 10000)
      throw new ValidationError('At most 10000 filter values', 'filter.' + key);
  }
}
