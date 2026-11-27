import type { Board, ClassKey } from './school';

/**
 * Flow 6 starter lists: subjects and periods per week by board and class, and the streams of
 * Classes 11 and 12. Research values (brief section 4). Every list is **a starter list: confirm
 * with a school before launch**. Board codes are only the ones the brief confirms; "verify" ones
 * are left blank. Nothing here is read by pages: the mock server loads it into a school.
 */

export const SUBJECT_TYPES = ['scholastic', 'language', 'co_scholastic'] as const;
export type SubjectType = (typeof SUBJECT_TYPES)[number];
export const SUBJECT_TYPE_LABELS: Record<SubjectType, string> = { scholastic: 'Scholastic', language: 'Language', co_scholastic: 'Co-scholastic' };

export const STARTER_NOTE = "Starter values. Confirm with your school's bell schedule.";
export const PACK_NOTE = 'Starter list. Confirm with a school before launch.';

export interface CatalogSubject {
  code: string;
  name: string;
  type: SubjectType;
  /** CBSE code of the Class 10 paper, or the one code the brief confirms. Blank when not confirmed. */
  boardCode: string;
}

const S = (code: string, name: string, type: SubjectType, boardCode = ''): [string, CatalogSubject] => [code, { code, name, type, boardCode }];

export const SUBJECT_CATALOG: Record<string, CatalogSubject> = Object.fromEntries([
  S('ENG', 'English', 'language', '184'),
  S('HIN', 'Hindi', 'language', '002'),
  S('GUJ', 'Gujarati', 'language'),
  S('SAN', 'Sanskrit', 'language', '122'),
  S('MAT', 'Mathematics', 'scholastic', '041'),
  S('SCI', 'Science', 'scholastic', '086'),
  S('SST', 'Social Science', 'scholastic', '087'),
  S('EVS', 'Environmental Studies', 'scholastic'),
  S('COM', 'Computer', 'scholastic'),
  S('IT', 'Information Technology', 'scholastic', '402'),
  S('ART', 'Art and Craft', 'co_scholastic'),
  S('PE', 'Physical Education', 'co_scholastic', '048'),
  S('GK', 'General Knowledge', 'co_scholastic'),
  S('PHY', 'Physics', 'scholastic', '042'),
  S('CHE', 'Chemistry', 'scholastic', '043'),
  S('BIO', 'Biology', 'scholastic', '044'),
  S('CS', 'Computer Science', 'scholastic', '083'),
  S('IP', 'Informatics Practices', 'scholastic', '065'),
  S('ECO', 'Economics', 'scholastic', '030'),
  S('BST', 'Business Studies', 'scholastic', '054'),
  S('ACC', 'Accountancy', 'scholastic', '055'),
  S('HIS', 'History', 'scholastic', '027'),
  S('POL', 'Political Science', 'scholastic', '028'),
  S('GEO', 'Geography', 'scholastic', '029'),
  S('PSY', 'Psychology', 'scholastic', '037'),
  S('SOC', 'Sociology', 'scholastic', '039'),
  S('HCG', 'History, Civics and Geography', 'scholastic'),
  S('BMG', 'Business Management', 'scholastic'),
  S('STA', 'Statistics', 'scholastic'),
  S('LAN', 'Language', 'language'),
  S('NUM', 'Numeracy', 'scholastic'),
  S('PLY', 'Play and Activity', 'co_scholastic'),
]);

/* ---------- streams of Classes 11 and 12 ---------- */

export interface StreamDef {
  key: string;
  label: string;
}

const CBSE_STREAMS: StreamDef[] = [
  { key: 'science_pcm', label: 'Science (PCM)' },
  { key: 'science_pcb', label: 'Science (PCB)' },
  { key: 'commerce', label: 'Commerce' },
  { key: 'humanities', label: 'Humanities' },
];

const GSEB_STREAMS: StreamDef[] = [
  { key: 'science_a', label: 'Science (Group A)' },
  { key: 'science_b', label: 'Science (Group B)' },
  { key: 'general_commerce', label: 'General (Commerce)' },
  { key: 'general_arts', label: 'General (Arts)' },
];

/** Streams a board offers in Classes 11 and 12 (ICSE follows the CBSE names). */
export const streamsOf = (board: Board): StreamDef[] => (board === 'GSEB' ? GSEB_STREAMS : board === 'NONE' ? [] : CBSE_STREAMS);

export const streamLabel = (board: Board, key: string): string => streamsOf(board).find((s) => s.key === key)?.label ?? '';

/** Classes 11 and 12 are split by stream. */
export const hasStreams = (key: ClassKey): boolean => key === '11' || key === '12';

/* ---------- starter periods per week ---------- */

export interface StarterRow {
  code: string;
  periods: number;
  /** Class-specific board code when it differs from the subject's default. */
  boardCode?: string;
}

type Level = 'pre' | 'primary' | 'middle' | 'secondary' | 'senior';

const levelOf = (key: ClassKey): Level => {
  if (key === 'nursery' || key === 'jr_kg' || key === 'sr_kg') return 'pre';
  const n = Number(key);
  return n <= 5 ? 'primary' : n <= 8 ? 'middle' : n <= 10 ? 'secondary' : 'senior';
};

const rows = (...pairs: [string, number][]): StarterRow[] => pairs.map(([code, periods]) => ({ code, periods }));

// Pre-primary is activity based but has a short subject list (user, 2026-10-17). Starter periods are drafts.
const PRE_PRIMARY = rows(['LAN', 6], ['NUM', 5], ['ART', 3], ['PLY', 6]);

// Class 3 of the SRS example is the base of the primary list: 40 periods.
const PRIMARY_CBSE = rows(['ENG', 8], ['GUJ', 6], ['HIN', 5], ['MAT', 8], ['EVS', 6], ['COM', 2], ['ART', 2], ['PE', 3]);
const PRIMARY_GSEB = rows(['GUJ', 8], ['HIN', 4], ['ENG', 6], ['MAT', 8], ['EVS', 6], ['ART', 2], ['PE', 3], ['COM', 2]);
const MIDDLE_CBSE = rows(['ENG', 6], ['HIN', 5], ['GUJ', 5], ['MAT', 7], ['SCI', 6], ['SST', 6], ['SAN', 2], ['COM', 2], ['ART', 1], ['PE', 2], ['GK', 1]);
const MIDDLE_GSEB = rows(['GUJ', 6], ['HIN', 5], ['ENG', 6], ['MAT', 7], ['SCI', 6], ['SST', 6], ['SAN', 2], ['COM', 2], ['ART', 1], ['PE', 2]);
const SECONDARY_CBSE = rows(['ENG', 6], ['HIN', 5], ['GUJ', 4], ['MAT', 8], ['SCI', 8], ['SST', 7], ['IT', 3], ['PE', 2]);
const SECONDARY_GSEB = rows(['GUJ', 6], ['HIN', 5], ['ENG', 5], ['MAT', 8], ['SCI', 8], ['SST', 7], ['SAN', 2], ['COM', 2], ['PE', 2]);
const SECONDARY_ICSE = rows(['ENG', 6], ['HIN', 5], ['HCG', 6], ['MAT', 8], ['PHY', 4], ['CHE', 4], ['BIO', 4], ['COM', 4], ['ART', 2], ['PE', 2]);

const PRIMARY_ICSE = PRIMARY_CBSE;
const MIDDLE_ICSE = MIDDLE_CBSE;

const SENIOR: Record<string, StarterRow[]> = {
  science_pcm: rows(['ENG', 6], ['PHY', 8], ['CHE', 8], ['MAT', 8], ['PE', 3]),
  science_pcb: rows(['ENG', 6], ['PHY', 8], ['CHE', 8], ['BIO', 8], ['GUJ', 4], ['PE', 3]),
  commerce: rows(['ENG', 6], ['ACC', 8], ['BST', 8], ['ECO', 8], ['MAT', 6], ['PE', 3]),
  humanities: rows(['ENG', 6], ['HIS', 8], ['POL', 8], ['GEO', 8], ['PSY', 8], ['PE', 3]),
  science_a: rows(['ENG', 5], ['GUJ', 5], ['PHY', 8], ['CHE', 8], ['MAT', 8], ['COM', 3]),
  science_b: rows(['ENG', 5], ['GUJ', 5], ['PHY', 8], ['CHE', 8], ['BIO', 8], ['COM', 3]),
  general_commerce: rows(['ENG', 5], ['GUJ', 5], ['ACC', 8], ['BMG', 8], ['ECO', 8], ['STA', 6]),
  general_arts: rows(['ENG', 5], ['GUJ', 6], ['HIS', 7], ['GEO', 7], ['PSY', 7], ['POL', 7]),
};

/** Where the CBSE Class 12 paper has another code than the Class 10 one (brief section 4). */
const CBSE_CLASS_12_CODE: Record<string, string> = { ENG: '301' };

/**
 * The starter subjects of one class. For Classes 11 and 12 pass the stream key; without it the
 * first stream of the board is used (to count subjects). Pre-primary gets four activity subjects whatever the board.
 */
export function starterPack(board: Board, key: ClassKey, stream?: string): StarterRow[] {
  const level = levelOf(key);
  if (level === 'pre') return PRE_PRIMARY;
  if (board === 'NONE') return [];
  if (level === 'senior') {
    const streamKey = stream || streamsOf(board)[0]?.key || '';
    const list = SENIOR[streamKey] ?? [];
    if (board === 'CBSE' && key === '12') return list.map((r) => (CBSE_CLASS_12_CODE[r.code] ? { ...r, boardCode: CBSE_CLASS_12_CODE[r.code] } : r));
    return list;
  }
  if (board === 'GSEB') return level === 'primary' ? PRIMARY_GSEB : level === 'middle' ? MIDDLE_GSEB : SECONDARY_GSEB;
  if (board === 'ICSE') return level === 'primary' ? PRIMARY_ICSE : level === 'middle' ? MIDDLE_ICSE : SECONDARY_ICSE;
  return level === 'primary' ? PRIMARY_CBSE : level === 'middle' ? MIDDLE_CBSE : SECONDARY_CBSE;
}

/** How many subjects a class gets from its board pack. */
export const subjectsPerClass = (board: Board, key: ClassKey): number => starterPack(board, key).length;

export interface StarterElective {
  stream: string;
  name: string;
  codes: string[];
  periods: number;
}

/** Elective groups a CBSE or ICSE class gets with its starter subjects (a fifth subject to choose from). GSEB has none. */
export function starterElectives(board: Board, key: ClassKey): StarterElective[] {
  if ((board !== 'CBSE' && board !== 'ICSE') || !hasStreams(key)) return [];
  return [
    { stream: 'science_pcm', name: 'Fifth subject', codes: ['CS', 'IP'], periods: 6 },
    { stream: 'commerce', name: 'Optional subject', codes: ['IP', 'CS'], periods: 6 },
  ];
}

/** The subject codes a board pack uses anywhere in the given classes (what is loaded into a school). */
export function packCodes(entries: readonly { board: Board; key: ClassKey }[]): string[] {
  const codes = new Set<string>();
  for (const { board, key } of entries) {
    if (hasStreams(key)) {
      for (const s of streamsOf(board)) for (const r of starterPack(board, key, s.key)) codes.add(r.code);
      for (const e of starterElectives(board, key)) for (const c of e.codes) codes.add(c);
    } else {
      for (const r of starterPack(board, key)) codes.add(r.code);
    }
  }
  return Object.keys(SUBJECT_CATALOG).filter((c) => codes.has(c));
}

export const SUBJECT_CODE_ERROR = 'Use 2-4 letters';
export const SUBJECT_CODE_TAKEN = 'Code already used';
export const BOARD_CODE_MAX = 6;
export const SUBJECT_NAME_MAX = 60;
export const PERIODS_MAX = 12;
export const PERIODS_ERROR = 'Between 0 and 12';
