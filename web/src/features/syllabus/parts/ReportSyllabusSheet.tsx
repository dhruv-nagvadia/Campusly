import { Download, Printer } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { SyllabusDetailDto } from '@/api/dto/syllabus';
import { useExportSyllabusSheetMutation } from '@/api/endpoints/syllabusProgress';
import { Button, useToast } from '@/components/ui';
import { downloadText } from '@/features/staff/importFile';
import { id } from '@/lib/ids';
import { CSV_BOM } from '../progressUi';
import { subjectTitle } from '../syllabusUi';
import styles from '../report.module.css';

/** The two ways to take the syllabus sheet out: a CSV (the server writes the text and the audit event) and the print page (audit event, then print). */
export function useSyllabusSheet(schoolId: string, syllabusId: string | null) {
  const toast = useToast();
  const [exportSheet, { isLoading }] = useExportSyllabusSheetMutation();
  const [which, setWhich] = useState<'csv' | 'print' | null>(null);

  const run = async (format: 'csv' | 'print') => {
    if (!syllabusId) return;
    setWhich(format);
    try {
      const res = await exportSheet({ schoolId, syllabusId, body: { format, clientRequestId: id('sht') } }).unwrap();
      if (format === 'csv') {
        if (res.csv !== null) downloadText(res.fileName, CSV_BOM + res.csv);
        toast(res.message);
      }
    } catch (e) {
      if (format === 'csv') {
        toast(errorMessage(e), 'danger');
        return;
      }
      // The sheet is still printed; the person is told it was not logged.
      toast(`${errorMessage(e)} The print was not logged.`, 'warning');
    } finally {
      setWhich(null);
    }
    if (format === 'print') setTimeout(() => window.print(), 0);
  };

  return { csv: () => void run('csv'), print: () => void run('print'), busy: isLoading, csvBusy: isLoading && which === 'csv', printBusy: isLoading && which === 'print' };
}

/** Header buttons of the syllabus editor (c2): the syllabus sheet as a file and on paper. */
export function SyllabusSheetButtons({ schoolId, detail }: { schoolId: string; detail: SyllabusDetailDto }) {
  const sheet = useSyllabusSheet(schoolId, detail.id);
  return (
    <>
      <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={sheet.csvBusy} disabled={sheet.busy} onClick={sheet.csv}>
        Syllabus sheet (CSV)
      </Button>
      <Button variant="secondary" iconLeft={<Printer size={16} aria-hidden="true" />} loading={sheet.printBusy} disabled={sheet.busy} onClick={sheet.print}>
        Print syllabus sheet
      </Button>
    </>
  );
}

/** The A4 syllabus sheet: every unit, chapter (periods), topic and outcome of the saved syllabus. Hidden on screen, shown on paper. */
export function SyllabusSheetPrint({ detail }: { detail: SyllabusDetailDto }) {
  const title = `${detail.classLabel} ${subjectTitle(detail)}`;
  const dropped = detail.units.reduce((n, u) => n + u.chapters.filter((c) => c.status === 'dropped').length, 0);
  return (
    <article className={`${styles.sheet} ${styles.syllabusPrint}`} aria-label={`Syllabus sheet, ${title}`}>
      <div className={styles.school}>
        <h2 className={styles.title}>{`Syllabus: ${title}`}</h2>
      </div>
      <dl className={styles.facts}>
        <div className={styles.fact}>
          <dt>Board</dt>
          <dd>{detail.board}</dd>
        </div>
        <div className={styles.fact}>
          <dt>Academic year</dt>
          <dd>{detail.yearLabel}</dd>
        </div>
        <div className={styles.fact}>
          <dt>Status</dt>
          <dd>{detail.status === 'published' ? `Published, version ${detail.version}` : 'Draft'}</dd>
        </div>
        <div className={styles.fact}>
          <dt>Totals</dt>
          <dd>{`${detail.totals.units} units, ${detail.totals.chapters} chapters, ${detail.totals.topics} topics, ${detail.totals.periods} periods`}</dd>
        </div>
      </dl>
      {detail.units.map((u) => {
        const chapters = u.chapters.filter((c) => c.status === 'active');
        if (chapters.length === 0) return null;
        return (
          <section key={u.id} className={styles.unitBlock} aria-label={u.name}>
            <h3 className={styles.heading}>{`Unit ${u.number}: ${u.name}`}</h3>
            <ul className={styles.chapterList}>
              {chapters.map((c) => (
                <li key={c.id} className={styles.chapterItem}>
                  <span className={styles.chapterTitle}>
                    <span>{`${c.number}. ${c.name}`}</span>
                    <span>{c.periods === null ? 'Periods not set' : `${c.periods} ${c.periods === 1 ? 'period' : 'periods'}`}</span>
                  </span>
                  {c.topics.some((t) => t.status === 'active') && (
                    <ul className={styles.inner} aria-label={`Topics of ${c.name}`}>
                      {c.topics
                        .filter((t) => t.status === 'active')
                        .map((t) => (
                          <li key={t.id}>{t.name}</li>
                        ))}
                    </ul>
                  )}
                  {c.outcomes.length > 0 && (
                    <ul className={styles.inner} aria-label={`Learning outcomes of ${c.name}`}>
                      {c.outcomes.map((o) => (
                        <li key={o.id}>{`${o.code}: ${o.text}`}</li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {dropped > 0 && <p className={styles.small}>{`${dropped} dropped ${dropped === 1 ? 'chapter is' : 'chapters are'} not listed.`}</p>}
      <p className={styles.foot}>Printed from Campusly</p>
    </article>
  );
}
