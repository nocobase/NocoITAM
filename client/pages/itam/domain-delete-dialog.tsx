import { useTranslation } from '@nocobase/i18n/client';
import {
  DeleteDialog,
  type DeleteDialogProps,
} from '#components/itam/delete-dialog';
import {
  apiErrorBody,
  type useDeleteImpact,
  type ItamMutations,
} from '@/lib/itam/api';
import { errorMessage } from '@/lib/itam/format';
import { masterDataByName } from '@/lib/itam/master-data';

interface DomainDeleteDialogProps extends Pick<
  DeleteDialogProps,
  'open' | 'onOpenChange' | 'objectLabel' | 'recordName' | 'onConfirm'
> {
  readonly impact: ReturnType<typeof useDeleteImpact>;
  readonly remove: ItamMutations['remove'];
}
export function DomainDeleteDialog({
  impact,
  remove,
  ...props
}: DomainDeleteDialogProps) {
  const { t } = useTranslation();
  return (
    <DeleteDialog
      {...props}
      impact={impact.data}
      loadingImpact={impact.isLoading}
      deleting={remove.isPending}
      error={
        remove.error
          ? (apiErrorBody(remove.error)?.message ?? errorMessage(remove.error))
          : undefined
      }
      collectionLabel={(name) =>
        t(`references.${name}`, {
          defaultValue: t(`${masterDataByName(name)?.i18n ?? name}.title`, {
            defaultValue: name,
          }),
        })
      }
    />
  );
}
