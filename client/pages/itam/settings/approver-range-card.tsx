import { useTranslation } from '@nocobase/i18n/client';
import { useState, type ReactElement } from 'react';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { apiErrorBody } from '@/lib/itam/api';
import { errorMessage, formatDate } from '@/lib/itam/format';
import {
  newRequestId,
  useApproverRange,
  useSaveApproverRange,
  type ApproverRange,
} from '@/lib/itam/lifecycle';
import { useReferenceNames } from '@/lib/itam/references';
import { roleTitle } from '@/lib/itam/user-roles';

/**
 * Whom a submitter may ask to approve one kind of request, a card of
 * 设置 → 基本设置 (2026-12-22, the 流程 tab's until then).
 */
export function ApproverRangeCard({
  path,
  title,
}: {
  readonly path: string;
  readonly title: string;
}): ReactElement {
  const range = useApproverRange(path);
  if (range.data)
    return <ApproverRangeForm path={path} title={title} range={range.data} />;
  if (range.error)
    return (
      <p role='alert' className='text-sm text-destructive'>
        {errorMessage(range.error)}
      </p>
    );
  return <Skeleton className='h-40 w-full' />;
}

/**
 * 谁可以审批, laid out as NocoCRM's approver card (2026-10-19): the save in
 * the header, live only once something changed; the roles and the people,
 * any one of them enough; whom that offers now; and whose version it is.
 * Choosing nothing is everyone who may approve that kind of request.
 */
function ApproverRangeForm({
  path,
  title,
  range,
}: {
  readonly path: string;
  readonly title: string;
  readonly range: ApproverRange;
}): ReactElement {
  const { t, i18n } = useTranslation();
  const save = useSaveApproverRange(path);
  const [roles, setRoles] = useState<ReadonlySet<string>>(
    () => new Set(range.roles),
  );
  const [users, setUsers] = useState<ReadonlySet<string>>(
    () => new Set(range.users),
  );
  // One key per save of these values, kept for its retries.
  const [requestId, setRequestId] = useState(newRequestId);
  const changed = () => setRequestId(newRequestId());
  const choose =
    (set: (next: ReadonlySet<string>) => void) => (next: readonly string[]) => {
      set(new Set(next));
      changed();
    };
  const same = (chosen: ReadonlySet<string>, saved: readonly string[]) =>
    chosen.size === saved.length && saved.every((key) => chosen.has(key));
  const dirty = !same(roles, range.roles) || !same(users, range.users);
  const conflict = apiErrorBody(save.error)?.rule === 'CONFLICT';
  const names = useReferenceNames([
    { collection: 'users', ids: range.updatedById ? [range.updatedById] : [] },
  ]);
  // The enumeration comma in Chinese and Japanese, a comma elsewhere.
  const separator = /^(zh|ja)/.test(i18n.language) ? '、' : ', ';
  const byDefault = !range.updatedById || range.updatedById === 'system';
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{t('settings.approvers.hint')}</CardDescription>
      </CardHeader>
      <CardContent className='space-y-4'>
        {save.error && !conflict ? (
          <p role='alert' className='text-sm text-destructive'>
            {apiErrorBody(save.error)?.message ?? errorMessage(save.error)}
          </p>
        ) : null}
        {/* The save closes the row it saves, after 人员 (2026-10-19). */}
        <div className='grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end'>
          <ChoiceSelect
            id={`${path}-approver-roles`}
            title={t('settings.approvers.byRole')}
            options={range.roleOptions.map((role) => ({
              key: role.key,
              label: roleTitle(role, t),
            }))}
            chosen={roles}
            onChange={choose(setRoles)}
          />
          <ChoiceSelect
            id={`${path}-approver-users`}
            title={t('settings.approvers.byPerson')}
            options={range.userOptions.map((person) => ({
              key: person.id,
              label: person.name,
            }))}
            chosen={users}
            onChange={choose(setUsers)}
          />
          <Button
            disabled={!dirty || save.isPending}
            // Against the version shown now: after a conflict the page has
            // loaded the newer one and keeps what was being written, so saving
            // again is a deliberate choice to replace it. A failed save takes
            // a new key, since the same key with other input is refused.
            onClick={() =>
              save.mutate(
                {
                  anyone: roles.size === 0 && users.size === 0,
                  roles: [...roles],
                  users: [...users],
                  revision: range.revision,
                  requestId,
                },
                { onError: changed },
              )
            }
          >
            {t('actions.save')}
          </Button>
        </div>
        {/* The saved range can be left with nobody when the permission sets
            change afterwards; saving refuses that, the sets cannot. */}
        {conflict ? (
          <p className='text-sm text-muted-foreground'>
            {t('settings.approvers.conflict')}
          </p>
        ) : range.approvers.length === 0 ? (
          <p role='alert' className='text-sm text-destructive'>
            {t('settings.approvers.nobodyLeft')}
          </p>
        ) : (
          <p className='text-sm'>
            {t('settings.approvers.current', {
              names: range.approvers
                .map((person) => person.name)
                .join(separator),
            })}
          </p>
        )}
        <p className='text-xs text-muted-foreground'>
          {byDefault
            ? t('settings.approvers.byDefault')
            : t('settings.approvers.version', {
                revision: range.revision,
                name:
                  names.users?.get(range.updatedById ?? '') ??
                  range.updatedById,
                time: formatDate(range.updatedAt, true),
              })}
        </p>
      </CardContent>
    </Card>
  );
}

/** Several of a short list, picked in a dropdown (2026-10-19). */
function ChoiceSelect({
  id,
  title,
  options,
  chosen,
  onChange,
}: {
  readonly id: string;
  readonly title: string;
  readonly options: readonly { readonly key: string; readonly label: string }[];
  readonly chosen: ReadonlySet<string>;
  readonly onChange: (next: readonly string[]) => void;
}): ReactElement {
  const { t } = useTranslation();
  const labelOf = (key: string) =>
    options.find((option) => option.key === key)?.label ?? key;
  return (
    <div className='grid content-start gap-1.5'>
      <Label htmlFor={id}>{title}</Label>
      <Select
        multiple
        value={[...chosen]}
        onValueChange={(next) => onChange(next)}
      >
        <SelectTrigger id={id} className='w-full'>
          <SelectValue>
            {(value: string[]) =>
              value.length > 0 ? (
                <span className='truncate'>
                  {value.map(labelOf).join('、')}
                </span>
              ) : (
                <span className='text-muted-foreground'>
                  {t('settings.approvers.choose')}
                </span>
              )
            }
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {[...chosen]
            .filter((key) => !options.some((option) => option.key === key))
            .map((key) => (
              <SelectItem key={key} value={key}>
                {key}
              </SelectItem>
            ))}
          {options.map((option) => (
            <SelectItem key={option.key} value={option.key}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
