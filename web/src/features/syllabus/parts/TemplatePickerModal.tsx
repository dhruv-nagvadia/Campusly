import { useState } from 'react';
import type { BoardTemplateRowDto } from '@/api/dto/syllabus';
import { useGetBoardTemplateQuery, useGetBoardTemplatesQuery } from '@/api/endpoints/syllabus';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Modal, Radio, RadioGroup, Skeleton } from '@/components/ui';
import { countsText, subjectTitle, type SyllabusTarget } from '../syllabusUi';
import { TreePreview } from './TreePreview';
import styles from './Start.module.css';

interface Props {
  schoolId: string;
  target: SyllabusTarget;
  loading: boolean;
  error: string | null;
  onUse: (templateId: string) => void;
  onBack: () => void;
  onClose: () => void;
}

/** Flow 14c-1, screen c5: the board templates for the class and subject, a read-only preview, and "Use this template". */
export function TemplatePickerModal({ schoolId, target, loading, error, onUse, onBack, onClose }: Props) {
  const list = useGetBoardTemplatesQuery({ schoolId, classId: target.classId, subjectId: target.subjectId });
  const [picked, setPicked] = useState('');
  const [preview, setPreview] = useState(false);
  const items = list.data?.items ?? [];
  const selected: BoardTemplateRowDto | undefined = items.find((t) => t.id === picked) ?? (items.length === 1 ? items[0] : undefined);
  const detail = useGetBoardTemplateQuery({ schoolId, templateId: selected?.id ?? '' }, { skip: !selected || !preview });

  return (
    <Modal
      open
      onClose={onClose}
      locked={loading}
      size="md"
      title="Use a board template"
      description={`${target.classLabel} ${subjectTitle(target)}. The template is copied into a Draft; you can change everything before you publish.`}
      footer={
        <div className={styles.footer}>
          <Button variant="secondary" onClick={onBack} disabled={loading}>
            Back
          </Button>
          <Button loading={loading} disabled={!selected} onClick={() => selected && onUse(selected.id)}>
            Use this template
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        <QueryState loading={list.isLoading} error={list.error} retry={() => void list.refetch()} lines={4}>
          {items.length === 0 ? (
            <Alert tone="info">{list.data?.reason ?? `No board template for ${target.board} ${target.classLabel} ${subjectTitle(target)} yet.`}</Alert>
          ) : (
            <>
              <RadioGroup legend="Templates">
                {items.map((t) => (
                  <Radio
                    key={t.id}
                    name="template"
                    label={`${t.title}, edition ${t.edition}`}
                    helper={`${countsText(t.counts)}. ${t.sourceNote}`}
                    checked={selected?.id === t.id}
                    onChange={() => {
                      setPicked(t.id);
                      setPreview(false);
                    }}
                  />
                ))}
              </RadioGroup>
              {selected && (
                <div className={styles.preview}>
                  {!preview ? (
                    <Button variant="secondary" size="sm" onClick={() => setPreview(true)}>
                      Preview
                    </Button>
                  ) : detail.isLoading || detail.isFetching ? (
                    <Skeleton lines={4} />
                  ) : detail.error ? (
                    <Alert
                      tone="danger"
                      action={
                        <Button size="sm" variant="secondary" onClick={() => void detail.refetch()}>
                          Try again
                        </Button>
                      }
                    >
                      We could not read this template.
                    </Alert>
                  ) : (
                    detail.data && <TreePreview units={detail.data.units} label={`${selected.title}, preview`} />
                  )}
                </div>
              )}
            </>
          )}
        </QueryState>
      </div>
    </Modal>
  );
}
