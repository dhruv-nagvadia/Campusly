import { Mic, X } from 'lucide-react';
import { useState } from 'react';
import type { NoteVoiceDto } from '@/api/dto/diaryNotes';
import { Button, IconButton, TextField } from '@/components/ui';
import { checkVoiceSeconds } from './noteHelpers';
import { lengthText } from './HomeworkUi';
import styles from './note.module.css';

interface Props {
  voice: NoteVoiceDto | null;
  onChange: (voice: NoteVoiceDto | null) => void;
  maxSec: number;
  disabled?: boolean;
  /** A message from the server about the voice note. */
  error?: string | undefined;
}

/** A voice note by its length in seconds (simulated: the demo keeps the length, never the sound). One only. */
export function NoteVoiceField({ voice, onChange, maxSec, disabled, error }: Props) {
  const [seconds, setSeconds] = useState('');
  const [problem, setProblem] = useState<string | undefined>();
  const add = () => {
    const found = checkVoiceSeconds(seconds, maxSec);
    setProblem(found ?? undefined);
    if (found) return;
    onChange({ name: 'Voice note', durationSec: Number(seconds.trim()) });
    setSeconds('');
  };
  return (
    <div className={styles.group}>
      {voice ? (
        <div className={styles.voiceRow}>
          <Mic size={16} aria-hidden="true" />
          <span className={styles.body}>{`Voice note, ${lengthText(voice.durationSec)}`}</span>
          <IconButton
            label="Remove the voice note"
            icon={<X size={16} />}
            size="sm"
            disabled={disabled}
            onClick={() => onChange(null)}
          />
        </div>
      ) : (
        <div className={styles.inline}>
          <TextField
            label="Voice note (optional)"
            value={seconds}
            onChange={(e) => {
              setSeconds(e.target.value.replace(/[^\d]/g, ''));
              setProblem(undefined);
            }}
            inputMode="numeric"
            autoComplete="off"
            placeholder="Length in seconds"
            disabled={disabled}
            helper={`Up to ${maxSec} seconds. The demo keeps the length, not the sound.`}
          />
          <div>
            <Button variant="secondary" onClick={add} disabled={disabled || seconds === ''}>
              Add voice note
            </Button>
          </div>
        </div>
      )}
      {voice && (
        <p className={styles.small}>
          One voice note is attached. The demo keeps the length, not the sound.
        </p>
      )}
      {(problem ?? error) && (
        <p role="alert" className={styles.fieldError}>
          {problem ?? error}
        </p>
      )}
    </div>
  );
}
