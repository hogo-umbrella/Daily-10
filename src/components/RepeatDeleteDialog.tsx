import { notifyChanged, repo } from '@/data';
import { ConfirmDialog } from './ConfirmDialog';

export type RepeatDeleteAsk = { id: string; name: string; sentence: string };

/**
 * Deleting a repeating task asks which (App-Task-Sheet, third phone):
 * "Only today's" deletes this copy, "Stop repeating" ends the rule the day before and
 * removes this copy, "Cancel" keeps everything. A question, so no Undo.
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
  const sentence = ask ? ask.sentence.charAt(0).toLowerCase() + ask.sentence.slice(1) : '';
  return (
    <ConfirmDialog
      visible={!!ask}
      title={ask ? `Delete “${ask.name}”?` : ''}
      text={ask ? `It repeats ${sentence}.` : ''}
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
