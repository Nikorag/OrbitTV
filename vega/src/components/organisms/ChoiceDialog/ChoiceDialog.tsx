import React, { useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import { T } from '../../atoms/T/T';
import { Button } from '../../atoms/Button/Button';
import { colors } from '../../../theme';
import { DialogPanel } from '../../molecules/DialogPanel/DialogPanel';

export type DialogChoice = { label: string; danger?: boolean; run: () => void | Promise<void> };

/** Modal with a short message and a list of choices; the first is focused, Back runs `onBack`. */
export function ChoiceDialog({ eyebrow, title, lines, choices, onBack }: { eyebrow: string; title: string; lines: string[]; choices: DialogChoice[]; onBack: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (!busy) onBack(); return true; });
    return () => sub.remove();
  }, [onBack, busy]);
  return (
    <DialogPanel eyebrow={eyebrow} title={title} lines={lines}>
      {choices.map((c, i) => (
        <Button key={c.label} preferred={i === 0} danger={c.danger} label={busy ? 'Working…' : c.label} onPress={busy ? () => {} : async () => { setBusy(true); setError(null); try { await c.run(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); } }} />
      ))}
      {error ? <T size={17} color={colors.errorText}>{`Failed: ${error}`}</T> : null}
    </DialogPanel>
  );
}
