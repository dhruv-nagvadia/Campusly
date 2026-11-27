import type { BadgeTone } from '@/components/ui';
import type { SyllabusCountsDto, SyllabusSource, SyllabusState } from '@/api/dto/syllabus';

export const STATE_LABEL: Record<SyllabusState, string> = { none: 'No syllabus', draft: 'Draft', published: 'Published' };
export const STATE_TONE: Record<SyllabusState, BadgeTone> = { none: 'neutral', draft: 'warning', published: 'success' };

export const plural = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;

/** "3 units, 12 chapters, 38 topics" */
export const countsText = (c: SyllabusCountsDto): string => `${plural(c.units, 'unit')}, ${plural(c.chapters, 'chapter')}, ${plural(c.topics, 'topic')}`;

/** "Typed in by hand", "Imported from maths-7.xlsx" ... from the server's source and `sourceName`. */
export function sourceText(source: SyllabusSource | null, name: string | null): string {
  switch (source) {
    case 'import':
      return name ? `Imported from ${name}` : 'Imported from a file';
    case 'template':
      return name ? `Board template: ${name}` : 'Board template';
    case 'copy':
      return name ? `Copied from ${name}` : 'Copied from another syllabus';
    case 'manual':
      return 'Typed in by hand';
    default:
      return '';
  }
}

const base = (schoolId: string) => `/schools/${schoolId}/syllabus`;
const withStream = (path: string, stream: string): string => (stream ? `${path}?stream=${encodeURIComponent(stream)}` : path);

export const plannerPath = (schoolId: string): string => `${base(schoolId)}/planner`;
export const editorPath = (schoolId: string, classId: string, subjectId: string, stream: string): string => withStream(`${plannerPath(schoolId)}/${classId}/${subjectId}`, stream);
export const importPath = (schoolId: string, classId: string, subjectId: string, stream: string): string => {
  const q = new URLSearchParams({ classId, subjectId });
  if (stream) q.set('stream', stream);
  return `${base(schoolId)}/import?${q.toString()}`;
};
export const datesPath = (schoolId: string, divisionId: string, subjectId: string): string => `${base(schoolId)}/dates/${divisionId}/${subjectId}`;
export const requestsPath = (schoolId: string): string => `${base(schoolId)}/requests`;
export const settingsPath = (schoolId: string): string => `${base(schoolId)}/settings`;

/** The class, stream and subject a syllabus lives in: what the start and import screens work on. */
export interface SyllabusTarget {
  classId: string;
  classLabel: string;
  board: string;
  stream: string;
  streamLabel: string | null;
  subjectId: string;
  subjectName: string;
}

/** "Mathematics (Science)" */
export const subjectTitle = (t: Pick<SyllabusTarget, 'subjectName' | 'streamLabel'>): string => (t.streamLabel ? `${t.subjectName} (${t.streamLabel})` : t.subjectName);
