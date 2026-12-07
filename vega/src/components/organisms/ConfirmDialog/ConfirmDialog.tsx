import React, { useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import { T } from '../../atoms/T/T';
import { Button } from '../../atoms/Button/Button';
import { DialogPanel } from '../../molecules/DialogPanel/DialogPanel';
import { colors } from '../../../theme';

/** Modal question with two buttons; "keep" is focused first so a stray OK never destroys anything. */
export function ConfirmDialog({ eyebrow, title, lines, confirmLabel, keepLabel = 'Keep it', onConfirm, onKeep }: { eyebrow: string; title: string; lines: string[]; confirmLabel: string; keepLabel?: string; onConfirm: () => Promise<void>; onKeep: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (!busy) onKeep(); return true; });
    return () => sub.remove();
  }, [onKeep, busy]);
  const go = async () => {
    setBusy(true);
    setError(null);
    try { await onConfirm(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); setBusy(false); }
  };
  return (
    <DialogPanel eyebrow={eyebrow} title={title} lines={lines}>
      <Button preferred label={keepLabel} onPress={onKeep} />
      <Button danger label={busy ? 'Working…' : confirmLabel} onPress={busy ? () => {} : go} />
      {error ? <T size={17} color={colors.errorText}>{`Failed: ${error}`}</T> : null}
    </DialogPanel>
  );
}
