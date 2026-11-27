import { useRef, useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { ParentHomeworkItemDto, SubmissionFileDto } from '@/api/dto/diary';
import { useSubmitHomeworkMutation } from '@/api/endpoints/diary';
import { Alert, Button, Drawer, useToast } from '@/components/ui';
import { checkSubmissionFiles, MSG } from '@/domain/diary';
import { id as newId } from '@/lib/ids';
import styles from '../parentDiary.module.css';
import { FilesPicker } from './FilesPicker';
import { pickedKind } from './helpers';

interface SubmitDrawerProps {
  item: ParentHomeworkItemDto;
  studentId: string;
  childName: string;
  limits: { photos: number; pdfs: number; fileMb: number };
  onClose: () => void;
}

/** Flow 14b-I screen b7: a parent sends photos or a PDF of the child's homework. The files are checked here with the same function the server uses. */
export function SubmitDrawer({ item, studentId, childName, limits, onClose }: SubmitDrawerProps) {
  const [files, setFiles] = useState<SubmissionFileDto[]>([]);
  const [refused, setRefused] = useState<string | null>(null);
  const requestId = useRef(newId('sub'));
  const [submit, { isLoading }] = useSubmitHomeworkMutation();
  const toast = useToast();

  const problem = files.length > 0 ? (checkSubmissionFiles(files)?.message ?? null) : null;
  const reason = files.length === 0 ? MSG.noFiles : problem;
  const before = item.submission;

  const pick = (picked: File[]) => {
    setRefused(null);
    setFiles((cur) => {
      const next = [...cur];
      for (const f of picked) {
        if (!next.some((n) => n.name === f.name && n.size === f.size)) next.push({ name: f.name, size: f.size, kind: pickedKind(f.name) });
      }
      return next;
    });
  };

  const send = async () => {
    if (reason) return;
    setRefused(null);
    try {
      const res = await submit({ homeworkId: item.id, body: { studentId, files, clientRequestId: requestId.current } }).unwrap();
      toast(res.message);
      onClose();
    } catch (e) {
      // A refusal is a final answer for this try: a new request id for the next one. A lost connection keeps the id, so a retry cannot double send.
      if (isApiError(e)) requestId.current = newId('sub');
      setRefused(errorMessage(e));
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      locked={isLoading}
      title="Submit work"
      subtitle={`${item.title} · ${item.subjectName}`}
      footer={
        <div className={styles.footerWrap}>
          {files.length === 0 && <p className={styles.small}>{MSG.noFiles}</p>}
          <div className={styles.footerButtons}>
            <Button variant="secondary" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button onClick={() => void send()} loading={isLoading} disabled={!!reason}>
              Submit
            </Button>
          </div>
        </div>
      }
    >
      <p className={styles.muted}>{childName}</p>
      {item.dueState === 'past' && <Alert tone="warning">The due date has passed. Your work will be marked late.</Alert>}
      {before?.status === 'redo' && before.remark && <Alert tone="info">{`Teacher’s remark: ${before.remark}`}</Alert>}
      {before && <Alert tone="info">Uploading again replaces the files you sent. The teacher still keeps the earlier ones.</Alert>}
      {refused && <Alert tone="danger">{refused}</Alert>}
      <FilesPicker
        files={files}
        onPick={pick}
        onRemove={(i) => {
          setRefused(null);
          setFiles((cur) => cur.filter((_, idx) => idx !== i));
        }}
        error={problem}
        helper={`Up to ${limits.photos} photos or ${limits.pdfs} PDF, ${limits.fileMb} MB each. The demo keeps the file names, not the pictures.`}
        disabled={isLoading}
      />
    </Drawer>
  );
}
