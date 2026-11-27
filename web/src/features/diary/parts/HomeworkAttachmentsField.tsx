import { FileText, Link2, Mic, X } from 'lucide-react';
import { useState } from 'react';
import type { HomeworkAttachmentDto, HomeworkLimitsDto } from '@/api/dto/diary';
import { Button, FileField, IconButton, TextField } from '@/components/ui';
import { checkHomeworkAttachments } from '@/domain/diary';
import { formatFileSize } from '@/lib/format';
import styles from '../postHomework.module.css';
import { kindOfFile } from './postHelpers';
import { lengthText } from './HomeworkUi';

interface Props {
  files: HomeworkAttachmentDto[];
  onChange: (files: HomeworkAttachmentDto[]) => void;
  limits: HomeworkLimitsDto;
  disabled?: boolean;
  /** A message from the server about the attachments (FILE_INVALID, ATTACHMENT_LIMIT). */
  error?: string | undefined;
}

/** Attachments of a homework: photo, PDF, link and a voice note by its length. The demo keeps names, sizes and lengths, never the file. */
export function HomeworkAttachmentsField({ files, onChange, limits, disabled, error }: Props) {
  const [problem, setProblem] = useState<string | undefined>();
  const [link, setLink] = useState('');
  const [seconds, setSeconds] = useState('');
  const rules = {
    maxAttachments: limits.attachments,
    maxFileMb: limits.fileMb,
    maxVoiceSec: limits.voiceSec,
    allowedTypes: limits.allowedTypes,
  };
  const photoOk = limits.allowedTypes.includes('JPG') || limits.allowedTypes.includes('PNG');
  const pdfOk = limits.allowedTypes.includes('PDF');
  const hasVoice = files.some((f) => f.kind === 'voice');
  const full = files.length >= limits.attachments;

  const add = (next: HomeworkAttachmentDto): boolean => {
    const found = checkHomeworkAttachments([...files, next], rules);
    if (found) {
      setProblem(found.message);
      return false;
    }
    setProblem(undefined);
    onChange([...files, next]);
    return true;
  };

  const addFile = (f: File | null) => {
    if (f) add({ kind: kindOfFile(f.name), name: f.name, size: f.size });
  };
  const addLink = () => {
    const url = link.trim();
    if (add({ kind: 'link', name: url, size: 0, url })) setLink('');
  };
  const addVoice = () => {
    const n = Number(seconds.trim());
    if (!/^\d+$/.test(seconds.trim()) || n < 1)
      return setProblem('Enter the length of the voice note in whole seconds.');
    if (add({ kind: 'voice', name: 'Voice note', size: 0, durationSec: n })) setSeconds('');
  };

  return (
    <div className={styles.group}>
      {files.length > 0 && (
        <ul className={styles.files} aria-label="Attached files">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className={styles.fileRow}>
              {f.kind === 'link' ? (
                <Link2 size={16} aria-hidden="true" />
              ) : f.kind === 'voice' ? (
                <Mic size={16} aria-hidden="true" />
              ) : (
                <FileText size={16} aria-hidden="true" />
              )}
              <span className={styles.fileName}>
                {f.kind === 'link' ? (f.url ?? f.name) : f.name}
              </span>
              <span className={styles.small}>
                {f.kind === 'link'
                  ? 'Link'
                  : f.kind === 'voice'
                    ? `Voice note, ${lengthText(f.durationSec ?? 0)}`
                    : formatFileSize(f.size)}
              </span>
              <IconButton
                label={`Remove ${f.kind === 'link' ? (f.url ?? f.name) : f.name}`}
                icon={<X size={16} />}
                size="sm"
                disabled={disabled}
                onClick={() => onChange(files.filter((_, n) => n !== i))}
              />
            </li>
          ))}
        </ul>
      )}
      {full ? (
        <p
          className={styles.small}
        >{`You attached ${limits.attachments} files, the most one homework can carry.`}</p>
      ) : (
        <div className={styles.attachGrid}>
          {photoOk && (
            <FileField
              label="Add photo"
              file={null}
              onFile={addFile}
              accept=".jpg,.jpeg,.png"
              disabled={disabled}
            />
          )}
          {pdfOk && (
            <FileField
              label="Add PDF"
              file={null}
              onFile={addFile}
              accept=".pdf"
              disabled={disabled}
            />
          )}
          <div className={styles.inline}>
            <TextField
              label="Add link"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://"
              inputMode="url"
              autoComplete="off"
              disabled={disabled}
            />
            <Button variant="secondary" onClick={addLink} disabled={disabled || link.trim() === ''}>
              Add link
            </Button>
          </div>
          <div className={styles.inline}>
            <TextField
              label="Record voice note"
              value={seconds}
              onChange={(e) => setSeconds(e.target.value.replace(/[^\d]/g, ''))}
              inputMode="numeric"
              autoComplete="off"
              placeholder="Length in seconds"
              disabled={disabled || hasVoice}
              helper={
                hasVoice
                  ? 'One voice note is attached.'
                  : `Up to ${limits.voiceSec} seconds. The demo keeps the length, not the sound.`
              }
            />
            <Button
              variant="secondary"
              onClick={addVoice}
              disabled={disabled || hasVoice || seconds === ''}
            >
              Add voice note
            </Button>
          </div>
        </div>
      )}
      <p
        className={styles.small}
      >{`Up to ${limits.attachments} files of ${limits.fileMb} MB each. The demo keeps the file names, not the pictures.`}</p>
      {(problem ?? error) && (
        <p role="alert" className={styles.fieldError}>
          {problem ?? error}
        </p>
      )}
    </div>
  );
}
