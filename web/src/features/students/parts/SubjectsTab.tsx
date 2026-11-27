import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { SubjectGroupDto } from '@/api/dto/students';
import { useGetStudentSubjectsQuery, useSaveStudentSubjectsMutation } from '@/api/endpoints/students';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Card, Checkbox, Select, useToast } from '@/components/ui';
import styles from '../students.module.css';

interface SubjectsTabProps {
  schoolId: string;
  studentId: string;
}

/** Flow 9, screen 6: compulsory subjects and the elective each group needs, so the timetable, attendance and exams use the right group. */
export function SubjectsTab({ schoolId, studentId }: SubjectsTabProps) {
  const toast = useToast();
  const { data, isLoading, error, refetch } = useGetStudentSubjectsQuery({ schoolId, studentId });
  const [save, { isLoading: saving }] = useSaveStudentSubjectsMutation();
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const value = (g: SubjectGroupDto): string[] => picked[g.groupId] ?? g.chosen;
  const dirty = (data?.groups ?? []).some((g) => picked[g.groupId] !== undefined && picked[g.groupId]?.slice().sort().join() !== g.chosen.slice().sort().join());

  const onSave = async () => {
    if (!data) return;
    setFormError(null);
    const next: Record<string, string> = {};
    for (const g of data.groups) if (value(g).length !== g.chooseN) next[g.groupId] = `Choose ${g.chooseN} of ${g.options.length}`;
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    try {
      const result = await save({ schoolId, studentId, body: { choices: data.groups.map((g) => ({ groupId: g.groupId, subjectIds: value(g) })) } }).unwrap();
      setPicked({});
      toast(result.warning ? 'Saved. The division timetable may need a re-check.' : 'Saved');
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  return (
    <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={5}>
      {data && (
        <div className={styles.stack}>
          {data.reason && !data.can.edit && <Alert tone="info">{data.reason}</Alert>}
          {formError && <Alert tone="danger">{formError}</Alert>}
          {data.warning && <Alert tone="warning">{data.warning}</Alert>}
          {data.classLabel === null && <Alert tone="info">This student is not enrolled in a class this year, so there are no subjects to show.</Alert>}
          {data.notChosen > 0 && data.groups.length > 0 && (
            <Alert tone="warning" title="Not chosen yet">
              {data.notChosen} elective {data.notChosen === 1 ? 'group has' : 'groups have'} no choice. The timetable and exams need it.
            </Alert>
          )}

          <Card title="Compulsory subjects">
            {data.compulsory.length === 0 ? (
              <p className={styles.muted}>No compulsory subjects are set for this class yet.</p>
            ) : (
              <ul className={styles.bullets}>
                {data.compulsory.map((c) => (
                  <li key={c.id}>{c.name}</li>
                ))}
              </ul>
            )}
          </Card>

          {data.groups.length === 0 ? (
            data.classLabel !== null && <p className={styles.muted}>This class has no elective groups.</p>
          ) : (
            <>
              <p className={styles.muted}>Pick the elective for each group</p>
              <div className={styles.subjectGrid}>
                {data.groups.map((g) => (
                  <Card key={g.groupId} title={g.name}>
                    <div className={styles.stack}>
                      <p className={styles.muted}>
                        Choose {g.chooseN} of {g.options.length}
                      </p>
                      {g.chooseN === 1 ? (
                        <Select
                          label={`Elective for ${g.name}`}
                          hideLabel
                          value={value(g)[0] ?? ''}
                          disabled={!data.can.edit}
                          error={errors[g.groupId]}
                          onChange={(e) => setPicked((p) => ({ ...p, [g.groupId]: e.target.value ? [e.target.value] : [] }))}
                          options={[{ value: '', label: 'Not chosen' }, ...g.options.map((o) => ({ value: o.id, label: o.name }))]}
                        />
                      ) : (
                        <fieldset className={styles.fieldset}>
                          <legend className="sr-only">{`Electives for ${g.name}`}</legend>
                          {g.options.map((o) => (
                            <Checkbox
                              key={o.id}
                              label={o.name}
                              checked={value(g).includes(o.id)}
                              disabled={!data.can.edit}
                              onChange={(e) =>
                                setPicked((p) => {
                                  const have = p[g.groupId] ?? g.chosen;
                                  return { ...p, [g.groupId]: e.target.checked ? [...have, o.id] : have.filter((x) => x !== o.id) };
                                })
                              }
                            />
                          ))}
                          {errors[g.groupId] && (
                            <p role="alert" className={styles.small}>
                              {errors[g.groupId]}
                            </p>
                          )}
                        </fieldset>
                      )}
                    </div>
                  </Card>
                ))}
              </div>
              <div>
                <Button onClick={() => void onSave()} loading={saving} disabled={!data.can.edit || !dirty} title={data.can.edit ? undefined : (data.reason ?? undefined)}>
                  Save
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </QueryState>
  );
}
