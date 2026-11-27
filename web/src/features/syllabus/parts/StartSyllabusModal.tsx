import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { StartSyllabusInputDto } from '@/api/dto/syllabus';
import { useGetBoardTemplatesQuery, useGetCopySourcesQuery, useStartSyllabusMutation } from '@/api/endpoints/syllabus';
import { Alert, Button, ButtonLink, Modal, Radio, RadioGroup, Skeleton, useToast } from '@/components/ui';
import { id } from '@/lib/ids';
import { countsText, editorPath, importPath, plural, subjectTitle, type SyllabusTarget } from '../syllabusUi';
import { TemplatePickerModal } from './TemplatePickerModal';
import styles from './Start.module.css';

type Choice = 'manual' | 'import' | 'template' | 'copy';
type Shown = 'start' | 'template';

interface Props {
  schoolId: string;
  target: SyllabusTarget;
  onClose: () => void;
}

/** Flow 14c-1, screen c3: the four ways to start a syllabus. Import goes to c4, a template opens c5, copy picks a source here. */
export function StartSyllabusModal({ schoolId, target, onClose }: Props) {
  const navigate = useNavigate();
  const toast = useToast();
  const [start, { isLoading }] = useStartSyllabusMutation();
  const templates = useGetBoardTemplatesQuery({ schoolId, classId: target.classId, subjectId: target.subjectId });
  const sources = useGetCopySourcesQuery({ schoolId, classId: target.classId, subjectId: target.subjectId, stream: target.stream });
  const [choice, setChoice] = useState<Choice>('manual');
  const [shown, setShown] = useState<Shown>('start');
  const [picked, setPicked] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [exists, setExists] = useState(false);
  const requestId = useRef(id('syl'));

  const noTemplate = !templates.isLoading && (templates.error !== undefined || (templates.data?.items.length ?? 0) === 0);
  const templateReason = templates.error ? errorMessage(templates.error) : (templates.data?.reason ?? `No board template for ${target.board} ${target.classLabel} ${subjectTitle(target)} yet.`);
  const sourceItems = sources.data?.items ?? [];
  const noSource = !sources.isLoading && (sources.error !== undefined || sourceItems.length === 0);
  const sourceReason = sources.error ? errorMessage(sources.error) : (sources.data?.reason ?? 'There is no earlier syllabus to copy.');
  // The same class and subject of the earlier year comes first and is chosen until the person picks another.
  const firstId = sourceItems.find((s) => s.sameSlot)?.syllabusId ?? sourceItems[0]?.syllabusId ?? '';
  const copyId = sourceItems.some((s) => s.syllabusId === picked) ? picked : firstId;

  const run = async (extra: Pick<StartSyllabusInputDto, 'source' | 'fromSyllabusId' | 'templateId'>) => {
    setError(null);
    setExists(false);
    try {
      const done = await start({
        schoolId,
        body: { classId: target.classId, stream: target.stream, subjectId: target.subjectId, clientRequestId: requestId.current, ...extra },
      }).unwrap();
      toast(done.message);
      onClose();
      navigate(editorPath(schoolId, target.classId, target.subjectId, target.stream));
    } catch (e) {
      requestId.current = id('syl');
      if (errorCode(e) === 'SYLLABUS_EXISTS') setExists(true);
      setError(errorMessage(e));
    }
  };

  const go = () => {
    if (choice === 'manual') void run({ source: 'manual' });
    else if (choice === 'copy' && copyId) void run({ source: 'copy', fromSyllabusId: copyId });
    else if (choice === 'template') setShown('template');
  };

  if (shown === 'template') {
    return (
      <TemplatePickerModal
        schoolId={schoolId}
        target={target}
        loading={isLoading}
        error={error}
        onUse={(templateId) => void run({ source: 'template', templateId })}
        onBack={() => {
          setError(null);
          setShown('start');
        }}
        onClose={onClose}
      />
    );
  }

  const ready = choice === 'manual' || (choice === 'template' && !noTemplate && !templates.isLoading) || (choice === 'copy' && !!copyId);

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      size="md"
      title={`Start the syllabus of ${target.classLabel} ${subjectTitle(target)}`}
      description="Choose how to begin. The result is a Draft that teachers do not see until you publish."
      footer={
        <div className={styles.footer}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          {choice === 'import' ? (
            <ButtonLink to={importPath(schoolId, target.classId, target.subjectId, target.stream)} onClick={onClose}>
              Continue
            </ButtonLink>
          ) : (
            <Button loading={isLoading} disabled={!ready} onClick={go}>
              {choice === 'manual' ? 'Start' : choice === 'template' ? 'Continue' : 'Copy and start'}
            </Button>
          )}
        </div>
      }
    >
      <div className={styles.stack}>
        {error && (
          <Alert
            tone="danger"
            action={
              exists ? (
                <ButtonLink size="sm" variant="secondary" to={editorPath(schoolId, target.classId, target.subjectId, target.stream)} onClick={onClose}>
                  Open
                </ButtonLink>
              ) : undefined
            }
          >
            {exists ? 'A syllabus for this subject was just started. Open it.' : error}
          </Alert>
        )}
        <RadioGroup legend="How do you want to start?">
          <Radio name="start" label="Add by hand" helper="Start with an empty Draft and type the units, chapters and topics." checked={choice === 'manual'} onChange={() => setChoice('manual')} />
          <Radio name="start" label="Import from Excel" helper="Upload the school's own sheet. You see a check before anything is saved." checked={choice === 'import'} onChange={() => setChoice('import')} />
          <Radio
            name="start"
            label="Use a board template"
            helper={templates.isLoading ? 'Looking for templates...' : noTemplate ? templateReason : 'A starter list for the board, class and subject. You can change everything.'}
            checked={choice === 'template'}
            onChange={() => setChoice('template')}
            disabled={templates.isLoading || noTemplate}
          />
          <div className={styles.option}>
            <Radio
              name="start"
              label="Copy from another year or class"
              helper={sources.isLoading ? 'Looking for syllabi...' : noSource ? sourceReason : 'Copy the units, chapters and topics of a syllabus the school already has.'}
              checked={choice === 'copy'}
              onChange={() => setChoice('copy')}
              disabled={sources.isLoading || noSource}
            />
            {choice === 'copy' && (
              <div className={styles.nested}>
                {sources.isLoading ? (
                  <Skeleton lines={3} />
                ) : (
                  <ul className={styles.sources}>
                    {sourceItems.map((s) => (
                      <li key={s.syllabusId}>
                        <Radio
                          name="source"
                          label={`${s.yearLabel}, ${s.classLabel} ${s.subjectName}${s.streamLabel ? ` (${s.streamLabel})` : ''}${s.sameSlot ? ', same class and subject' : ''}`}
                          helper={`${s.status === 'draft' ? 'Draft' : 'Published'}. ${countsText(s.counts)}.${s.droppedLeftOut > 0 ? ` ${plural(s.droppedLeftOut, 'dropped chapter')} ${s.droppedLeftOut === 1 ? 'is' : 'are'} not copied.` : ''}`}
                          checked={copyId === s.syllabusId}
                          onChange={() => setPicked(s.syllabusId)}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </RadioGroup>
        <p className={styles.small}>Copy and templates never carry dates or progress.</p>
      </div>
    </Modal>
  );
}
