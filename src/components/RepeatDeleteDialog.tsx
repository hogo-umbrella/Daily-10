import { notifyChanged, repo } from '@/data';
import { ConfirmDialog } from './ConfirmDialog';
import { OkidoImage } from './Okido';

export type RepeatDeleteAsk = { id: string; name: string; sentence: string };

/**
 * Deleting a repeating task asks which (App-Task-Sheet, third phone):
 * "Only today's" deletes this copy, "Stop repeating" ends the rule on this copy's day (earlier
 * days keep theirs, later ones go) and removes this copy, "Cancel" keeps everything. A question, so no Undo.
 * Okido 12: the flat alert Okido before the title and one line of explanation.
 */
export function RepeatDeleteDialog({
  ask,
  today,
  onClose,
}: {
  ask: RepeatDeleteAsk | null;
  today: string;
  onClose: () => void;
}) {
  return (
    <ConfirmDialog
      visible={!!ask}
      title={ask ? `Delete “${ask.name}”?` : ''}
      icon={<OkidoImage mood="alert" size={34} decorative />}
      text="Stopping removes every future one."
      extra={{
        label: 'Only today’s',
        onPress: () => {
          if (ask) repo.deleteOnlyThisCopy(ask.id);
          onClose();
          notifyChanged();
        },
      }}
      confirmLabel="Stop repeating"
      onConfirm={() => {
        if (ask) repo.stopRepeatingTask(ask.id, today);
        onClose();
        notifyChanged();
      }}
      onCancel={onClose}
    />
  );
}
