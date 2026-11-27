import { useEffect, useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { PaperSyllabusDto } from '@/api/dto/examSheet';
import { useAcceptPaperSyllabusMutation, useGetPaperSyllabusQuery, useSavePaperSyllabusMutation, useSuggestPaperSyllabusMutation } from '@/api/endpoints/examSheet';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Checkbox, Drawer, TextArea, useToast } from '@/components/ui';
import { syllabusText } from '@/domain/examSchedule';
import styles from '../sheet.module.css';

interface SyllabusDrawerProps {
  schoolId: string;
  examId: string;
  paperId: string | null;
  onClose: () => void;
}

/**
 * a9: the syllabus of one paper. The exam cell picks chapters of the published syllabus (taught ones first) and may add words; after Send a save is a
 * change notice to the families. The subject teacher of the paper suggests instead, and the exam cell accepts the suggestion with one tap.
 */
export function SyllabusDrawer({ schoolId, examId, paperId, onClose }: SyllabusDrawerProps) {
  const { data, isLoading, error, refetch } = useGetPaperSyllabusQuery({ schoolId, examId, paperId: paperId ?? '' }, { skip: !paperId });
  return (
    <Drawer open={paperId !== null} onClose={onClose} title={data ? `Syllabus: ${data.subjectName}` : 'Syllabus'} subtitle={data?.classLabel} size="md">
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        {data && paperId && <SyllabusForm key={`${paperId}-${data.selected.join(',')}-${data.text}`} schoolId={schoolId} examId={examId} paperId={paperId} data={data} onClose={onClose} />}
      </QueryState>
    </Drawer>
  );
}

function SyllabusForm({ schoolId, examId, paperId, data, onClose }: { schoolId: string; examId: string; paperId: string; data: PaperSyllabusDto; onClose: () => void }) {
  const toast = useToast();
  const [picked, setPicked] = useState<string[]>(data.selected);
  const [text, setText] = useState(data.text);
  const [problem, setProblem] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [save, saving] = useSavePaperSyllabusMutation();
  const [suggest, suggesting] = useSuggestPaperSyllabusMutation();
  const [accept, accepting] = useAcceptPaperSyllabusMutation();
  const busy = saving.isLoading || suggesting.isLoading || accepting.isLoading;
  const canWrite = data.can.edit || data.can.suggest;
  const names = data.chapters.filter((c) => picked.includes(c.id));
  useEffect(() => setProblem(null), [picked, text]);

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((v) => v !== id) : [...p, id]));
  const run = async (action: 'save' | 'suggest') => {
    setProblem(null);
    setFieldError(null);
    try {
      const body = { chapterIds: picked, text };
      const res = action === 'save' ? await save({ schoolId, examId, paperId, body }).unwrap() : await suggest({ schoolId, examId, paperId, body }).unwrap();
      toast(res.message);
      onClose();
    } catch (e) {
      if (isApiError(e) && e.data.fields) setFieldError(Object.values(e.data.fields)[0] ?? null);
      else setProblem(errorMessage(e));
    }
  };
  const takeSuggestion = async () => {
    setProblem(null);
    try {
      const res = await accept({ schoolId, examId, paperId }).unwrap();
      toast(res.message);
      onClose();
    } catch (e) {
      setProblem(errorMessage(e));
    }
  };

  return (
    <div className={styles.dialog}>
      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
      {data.suggestion && (
        <Alert
          tone="info"
          title={`Suggested by ${data.suggestion.by}`}
          action={
            data.can.accept ? (
              <Button size="sm" loading={accepting.isLoading} disabled={busy} onClick={() => void takeSuggestion()}>
                Use this suggestion
              </Button>
            ) : undefined
          }
        >
          {syllabusText({ chapters: data.suggestion.chapters, text: data.suggestion.text }) || 'No words were written.'}
        </Alert>
      )}
      {!data.hasSyllabus && <Alert tone="warning">The class has no published syllabus for this subject yet. Write a few words below.</Alert>}
      {data.hasSyllabus && (
        <fieldset className={styles.dialog} aria-describedby="syllabus-help">
          <legend className={styles.strong}>Chapters</legend>
          <p id="syllabus-help" className={styles.small}>
            Chapters already taught are listed first.
          </p>
          <ul className={styles.chapters}>
            {data.chapters.map((c) => (
              <li key={c.id} className={styles.chapterRow}>
                <Checkbox label={`${c.name} (${c.unit})`} checked={picked.includes(c.id)} disabled={!canWrite} onChange={() => toggle(c.id)} />
                {c.taught && <Badge tone="success">Taught</Badge>}
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      <div>
        <TextArea
          label="Other words for the families"
          value={text}
          maxLength={data.textMax}
          rows={4}
          disabled={!canWrite}
          error={fieldError ?? undefined}
          helper={canWrite ? undefined : (data.readOnlyReason ?? 'Only the exam cell can change this.')}
          onChange={(e) => setText(e.target.value)}
        />
        <p className={styles.counter}>{`${text.length} of ${data.textMax}`}</p>
      </div>
      {names.length > 0 && <p className={styles.small}>{`${names.length} ${names.length === 1 ? 'chapter' : 'chapters'} chosen.`}</p>}
      {problem && <Alert tone="danger">{problem}</Alert>}
      <div className={styles.saveButtons}>
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        {data.can.edit && (
          <Button loading={saving.isLoading} disabled={busy} onClick={() => void run('save')}>
            Save syllabus
          </Button>
        )}
        {data.can.suggest && (
          <Button loading={suggesting.isLoading} disabled={busy || (picked.length === 0 && text.trim() === '')} onClick={() => void run('suggest')}>
            Send suggestion
          </Button>
        )}
      </div>
    </div>
  );
}
