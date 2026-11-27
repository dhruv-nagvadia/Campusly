import { Pencil, Plus, Power } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { NoteCategory } from '@/api/dto/diary';
import type { NoteLanguage, NoteTemplateDto } from '@/api/dto/diaryNotes';
import { useGetNoteTemplatesQuery, useEditNoteTemplateMutation } from '@/api/endpoints/diaryNotes';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, EmptyState, Select, useToast } from '@/components/ui';
import { cn } from '@/lib/cn';
import styles from '../noteExtras.module.css';
import { CATEGORY_LABEL, LANG_ATTR, LANGUAGE_LABEL, NOTE_CATEGORIES } from './noteHelpers';
import { NoteTemplateDrawer } from './NoteTemplateDrawer';

const READ_ONLY_FALLBACK = 'Only the Coordinator or the Principal can change templates.';
const LANGUAGES: readonly NoteLanguage[] = ['en', 'gu', 'hi'];

/**
 * Flow 14b-II, screen b15 (templates half): the note templates by category and language, with Add, Edit, Activate and Deactivate.
 * A template is never deleted. Roles without edit see the list and a line that says why the buttons are locked.
 */
export function NoteTemplatesCard({ schoolId }: { schoolId: string }) {
  const toast = useToast();
  const { data, isLoading, isFetching, error, refetch } = useGetNoteTemplatesQuery({ schoolId });
  const [edit, { isLoading: toggling }] = useEditNoteTemplateMutation();
  const [category, setCategory] = useState<'all' | NoteCategory>('all');
  const [language, setLanguage] = useState<'all' | NoteLanguage>('all');
  const [drawer, setDrawer] = useState<NoteTemplateDto | 'new' | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const canEdit = data?.can.edit === true;
  const reason = data && !canEdit ? (data.readOnlyReason ?? READ_ONLY_FALLBACK) : null;
  const shown = (data?.items ?? []).filter((t) => (category === 'all' || t.category === category) && (language === 'all' || t.language === language));
  const filtered = category !== 'all' || language !== 'all';

  const toggle = async (t: NoteTemplateDto) => {
    setProblem(null);
    setBusyId(t.id);
    try {
      await edit({ schoolId, templateId: t.id, body: { category: t.category, language: t.language, text: t.text, active: !t.active } }).unwrap();
      toast(t.active ? 'Template switched off' : 'Template switched on');
    } catch (e) {
      setProblem(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card
      title="Note templates"
      actions={
        data && (
          <Button size="sm" iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => setDrawer('new')} disabled={!canEdit} title={reason ?? undefined}>
            Add template
          </Button>
        )
      }
    >
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={4}>
        {data && (
          <div className={cn(styles.stack, isFetching && !toggling && styles.busy)} aria-busy={isFetching}>
            <p className={styles.muted}>Teachers pick a template when they write a note and can change the words. Write {'{n}'} where the child&apos;s first name should go.</p>
            {reason && <Alert tone="info">{reason}</Alert>}
            {problem && <Alert tone="danger">{problem}</Alert>}
            {data.items.length === 0 ? (
              <EmptyState title="No templates yet.">{canEdit ? 'Add a template to give teachers ready words for a note.' : 'Templates added by the Coordinator or the Principal show here.'}</EmptyState>
            ) : (
              <>
                <div className={styles.filters}>
                  <Select
                    label="Category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as typeof category)}
                    options={[{ value: 'all', label: 'All categories' }, ...NOTE_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))]}
                  />
                  <Select
                    label="Language"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as typeof language)}
                    options={[{ value: 'all', label: 'All languages' }, ...LANGUAGES.map((l) => ({ value: l, label: LANGUAGE_LABEL[l] }))]}
                  />
                </div>
                {shown.length === 0 ? (
                  <EmptyState title="No template matches.">
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setCategory('all');
                        setLanguage('all');
                      }}
                    >
                      Clear filters
                    </Button>
                  </EmptyState>
                ) : (
                  NOTE_CATEGORIES.map((c) => {
                    const rows = shown.filter((t) => t.category === c);
                    if (rows.length === 0) return null;
                    return (
                      <section key={c} className={styles.group} aria-label={CATEGORY_LABEL[c]}>
                        <h3 className={styles.groupTitle}>{`${CATEGORY_LABEL[c]} (${rows.length})`}</h3>
                        <ul className={styles.plain}>
                          {rows.map((t) => (
                            <li key={t.id} className={cn(styles.row, !t.active && styles.rowInactive)}>
                              <div className={styles.rowMain}>
                                <ul className={styles.tags} aria-label="Template details">
                                  <li>
                                    <Badge tone="neutral">{LANGUAGE_LABEL[t.language]}</Badge>
                                  </li>
                                  <li>
                                    <Badge tone={t.active ? 'success' : 'warning'}>{t.active ? 'Active' : 'Inactive'}</Badge>
                                  </li>
                                </ul>
                                <p className={styles.rowText} lang={LANG_ATTR[t.language]}>
                                  {t.text}
                                </p>
                                {t.updatedBy && <p className={styles.small}>{`Changed by ${t.updatedBy}`}</p>}
                              </div>
                              {canEdit && (
                                <div className={styles.rowActions}>
                                  <Button size="sm" variant="ghost" iconLeft={<Pencil size={16} aria-hidden="true" />} onClick={() => setDrawer(t)}>
                                    Edit
                                    <span className="sr-only">{` ${CATEGORY_LABEL[t.category]} template in ${LANGUAGE_LABEL[t.language]}`}</span>
                                  </Button>
                                  <Button size="sm" variant="ghost" iconLeft={<Power size={16} aria-hidden="true" />} loading={busyId === t.id} disabled={toggling && busyId !== t.id} onClick={() => void toggle(t)}>
                                    {t.active ? 'Deactivate' : 'Activate'}
                                    <span className="sr-only">{` ${CATEGORY_LABEL[t.category]} template in ${LANGUAGE_LABEL[t.language]}`}</span>
                                  </Button>
                                </div>
                              )}
                            </li>
                          ))}
                        </ul>
                      </section>
                    );
                  })
                )}
                {filtered && shown.length > 0 && <p className={styles.small}>{`Showing ${shown.length} of ${data.items.length} templates.`}</p>}
                <p className={styles.small}>A template is never deleted. Deactivate it to take it off the list teachers see.</p>
              </>
            )}
          </div>
        )}
      </QueryState>
      {drawer && data && <NoteTemplateDrawer key={drawer === 'new' ? 'new' : drawer.id} schoolId={schoolId} template={drawer === 'new' ? null : drawer} min={data.limits.templateMin} max={data.limits.templateMax} onClose={() => setDrawer(null)} />}
    </Card>
  );
}
