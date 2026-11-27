import type { NodeStatus, OutcomeInputDto, SyllabusOpDto, UnitDto, UnitInputDto } from '@/api/dto/syllabus';
import { checkStructure } from '@/domain/syllabus';

/**
 * The syllabus tree as the editor holds it (Flow 14c-1, screen c2). Saved nodes keep their server id as their `key`; nodes added on the page get a
 * `new_` key until the server answers. All functions are pure: the page keeps the tree in state and replaces it.
 */

export interface ETopic {
  key: string;
  id?: string;
  name: string;
  status: NodeStatus;
}
export interface EOutcome {
  key: string;
  id?: string;
  code: string;
  text: string;
  /** Keys of topics of the same chapter. */
  topicKeys: string[];
}
export interface EChapter {
  key: string;
  id?: string;
  name: string;
  /** Typed text: '' or digits. */
  periods: string;
  status: NodeStatus;
  dropReason: string | null;
  divisionsWithProgress: number;
  topics: ETopic[];
  outcomes: EOutcome[];
}
export interface EUnit {
  key: string;
  id?: string;
  name: string;
  termId: string;
  chapters: EChapter[];
}
export type ETree = EUnit[];

let counter = 0;
export const newKey = (): string => `new_${(counter += 1)}`;

export const isActive = (n: { status: NodeStatus }): boolean => n.status === 'active';

export const emptyTopic = (): ETopic => ({ key: newKey(), name: '', status: 'active' });
export const emptyOutcome = (): EOutcome => ({ key: newKey(), code: '', text: '', topicKeys: [] });
export const emptyChapter = (): EChapter => ({ key: newKey(), name: '', periods: '', status: 'active', dropReason: null, divisionsWithProgress: 0, topics: [], outcomes: [] });
export const emptyUnit = (): EUnit => ({ key: newKey(), name: '', termId: '', chapters: [] });

/** The tree of a saved syllabus. */
export function toTree(units: readonly UnitDto[]): ETree {
  return units.map((u) => ({
    key: u.id,
    id: u.id,
    name: u.name,
    termId: u.termId ?? '',
    chapters: u.chapters.map((c) => ({
      key: c.id,
      id: c.id,
      name: c.name,
      periods: c.periods === null ? '' : String(c.periods),
      status: c.status,
      dropReason: c.dropReason,
      divisionsWithProgress: c.divisionsWithProgress,
      topics: c.topics.map((t) => ({ key: t.id, id: t.id, name: t.name, status: t.status })),
      outcomes: c.outcomes.map((o) => ({ key: o.id, id: o.id, code: o.code, text: o.text, topicKeys: [...o.topicIds] })),
    })),
  }));
}

/* ---------- counts ---------- */

export interface TreeCounts {
  units: number;
  chapters: number;
  topics: number;
  outcomes: number;
  periods: number;
}

export function countsOf(tree: ETree): TreeCounts {
  let chapters = 0;
  let topics = 0;
  let outcomes = 0;
  let periods = 0;
  for (const u of tree) {
    for (const c of u.chapters.filter(isActive)) {
      chapters += 1;
      topics += c.topics.filter(isActive).length;
      outcomes += c.outcomes.length;
      periods += periodsOf(c.periods) ?? 0;
    }
  }
  return { units: tree.length, chapters, topics, outcomes, periods };
}

/** The periods a typed text means: a number, or null when blank. Anything else is kept as NaN so the check reports it. */
export function periodsOf(text: string): number | null {
  const t = text.trim();
  if (t === '') return null;
  return /^\d+$/.test(t) ? Number(t) : Number.NaN;
}

/* ---------- the payload (a Draft save) and the checks that use it ---------- */

function outcomeInput(o: EOutcome, topics: readonly ETopic[]): OutcomeInputDto {
  const linked = o.topicKeys.map((k) => topics.find((t) => t.key === k)).filter((t): t is ETopic => t !== undefined && isActive(t));
  const topicIds = linked.flatMap((t) => (t.id ? [t.id] : []));
  const topicNames = linked.flatMap((t) => (t.id ? [] : [t.name.trim()]));
  const code = o.code.trim();
  return { ...(o.id ? { id: o.id } : {}), ...(code ? { code } : {}), text: o.text.trim(), topicIds, topicNames };
}

/** Active units, chapters and topics in the shape the server takes. Paths in the checks (`units.0.chapters.2.name`) index this array. */
export function toInput(tree: ETree): UnitInputDto[] {
  return tree.map((u) => ({
    ...(u.id ? { id: u.id } : {}),
    name: u.name.trim(),
    termId: u.termId || null,
    chapters: u.chapters.filter(isActive).map((c) => {
      const topics = c.topics.filter(isActive);
      return {
        ...(c.id ? { id: c.id } : {}),
        name: c.name.trim(),
        periods: periodsOf(c.periods),
        topics: topics.map((t) => ({ ...(t.id ? { id: t.id } : {}), name: t.name.trim() })),
        outcomes: c.outcomes.map((o) => outcomeInput(o, topics)),
      };
    }),
  }));
}

export interface TreeProblems {
  /** Messages keyed by `<node key>.<field>`: name, periods, termId, text, code, topicIds. */
  fields: Record<string, string>;
  limit: string | null;
}

/** Translates a field path of the server's checks (`units.0.chapters.2.topics.1.name`) into `<node key>.name` for this tree. */
export function keyedFields(tree: ETree, fields: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [path, message] of Object.entries(fields)) {
    const m = /^units\.(\d+)(?:\.chapters\.(\d+)(?:\.(topics|outcomes)\.(\d+))?)?\.(\w+)$/.exec(path);
    if (!m) continue;
    const unit = tree[Number(m[1])];
    const chapter = m[2] === undefined ? undefined : unit?.chapters.filter(isActive)[Number(m[2])];
    let node: { key: string } | undefined = chapter ?? unit;
    if (chapter && m[3] === 'topics') node = chapter.topics.filter(isActive)[Number(m[4])];
    if (chapter && m[3] === 'outcomes') node = chapter.outcomes[Number(m[4])];
    if (node) out[`${node.key}.${m[5]}`] = message;
  }
  return out;
}

/** The same checks the server makes (`checkStructure`), with keys. `published` also asks for periods on every chapter. */
export function problemsOf(tree: ETree, termIds: ReadonlySet<string>, published: boolean): TreeProblems {
  const check = checkStructure(toInput(tree), termIds);
  const fields = keyedFields(tree, check.fields);
  if (published) {
    for (const u of tree) for (const c of u.chapters.filter(isActive)) if (periodsOf(c.periods) === null && !fields[`${c.key}.periods`]) fields[`${c.key}.periods`] = 'Enter the periods';
  }
  return { fields, limit: check.limit };
}

/** A problem on a chapter row or inside it (its topics and outcomes), so the row can open itself. */
export function chapterHasProblem(c: EChapter, fields: Record<string, string>): boolean {
  const own = [`${c.key}.name`, `${c.key}.periods`];
  if (own.some((k) => fields[k])) return true;
  return [...c.topics, ...c.outcomes].some((n) => ['name', 'text', 'code', 'topicIds'].some((f) => fields[`${n.key}.${f}`]));
}

/* ---------- small immutable edits ---------- */

export function mapUnit(tree: ETree, key: string, fn: (u: EUnit) => EUnit): ETree {
  return tree.map((u) => (u.key === key ? fn(u) : u));
}

export function mapChapter(tree: ETree, key: string, fn: (c: EChapter) => EChapter): ETree {
  return tree.map((u) => (u.chapters.some((c) => c.key === key) ? { ...u, chapters: u.chapters.map((c) => (c.key === key ? fn(c) : c)) } : u));
}

/** Moves the item one place among the items that are shown (`shown` false items, such as Dropped ones, stay where they are). */
export function moveShown<T extends { key: string }>(list: readonly T[], key: string, dir: -1 | 1, shown: (item: T) => boolean = () => true): T[] {
  const from = list.findIndex((i) => i.key === key);
  if (from < 0) return [...list];
  let to = from + dir;
  while (to >= 0 && to < list.length && !shown(list[to] as T)) to += dir;
  if (to < 0 || to >= list.length) return [...list];
  const next = [...list];
  const a = next[from] as T;
  next[from] = next[to] as T;
  next[to] = a;
  return next;
}

/** Whether the item can move that way: there is a shown item next to it that is already saved (or the tree is a Draft). */
export function canMoveShown<T extends { key: string; id?: string }>(list: readonly T[], key: string, dir: -1 | 1, shown: (item: T) => boolean, draft: boolean): boolean {
  const item = list.find((i) => i.key === key);
  if (!item || (!draft && !item.id)) return false;
  let to = list.indexOf(item) + dir;
  while (to >= 0 && to < list.length && !shown(list[to] as T)) to += dir;
  const other = list[to];
  return other !== undefined && (draft || other.id !== undefined);
}

/** Splits a total of yearly periods over the chapters that have none: equal shares, rounded, at least 1. Returns the new tree and how many were filled. */
export function suggestPeriods(tree: ETree, yearly: number): { tree: ETree; filled: number } {
  const blank = tree.flatMap((u) => u.chapters.filter((c) => isActive(c) && c.periods.trim() === ''));
  if (blank.length === 0) return { tree, filled: 0 };
  const taken = countsOf(tree).periods;
  const share = Math.min(99, Math.max(1, Math.round(Math.max(0, yearly - taken) / blank.length)));
  const keys = new Set(blank.map((c) => c.key));
  return { tree: tree.map((u) => ({ ...u, chapters: u.chapters.map((c) => (keys.has(c.key) ? { ...c, periods: String(share) } : c)) })), filled: blank.length };
}

/* ---------- the reasoned changes of a Published syllabus ---------- */

export interface PlannedChange {
  op: SyllabusOpDto;
  /** The change in words, for the reason box. */
  text: string;
}

export interface DropNote {
  chapterId: string;
  chapterName: string;
  divisions: number;
}

const q = (s: string): string => `"${s.trim()}"`;

function moves(base: readonly string[], target: readonly string[]): { id: string; toIndex: number }[] {
  const working = [...base];
  const out: { id: string; toIndex: number }[] = [];
  target.forEach((id, i) => {
    if (working[i] === id) return;
    working.splice(working.indexOf(id), 1);
    working.splice(i, 0, id);
    out.push({ id, toIndex: i });
  });
  return out;
}

const outcomesJson = (c: EChapter): string => JSON.stringify(c.outcomes.map((o) => outcomeInput(o, c.topics.filter(isActive))));

/**
 * What the person changed in a Published syllabus, as the ops the server takes, in an order that is valid when they run one after the other:
 * new units, renames and moves of saved units, then per saved unit: renames, periods, moves, drops, new topics, outcomes, and last the new chapters
 * (always at the end of their unit, so no index is needed). New nodes cannot be moved before they are saved (the screen keeps them last).
 */
export function diffOps(base: ETree, edited: ETree): PlannedChange[] {
  const out: PlannedChange[] = [];
  for (const u of edited.filter((x) => !x.id)) out.push({ op: { op: 'add_unit', name: u.name.trim(), termId: u.termId || null }, text: `Add the unit ${q(u.name)}` });

  const savedUnits = edited.filter((u) => u.id);
  for (const u of savedUnits) {
    const was = base.find((b) => b.id === u.id);
    if (was && was.name.trim() !== u.name.trim()) out.push({ op: { op: 'rename', target: 'unit', id: u.id as string, name: u.name.trim() }, text: `Rename the unit ${q(was.name)} to ${q(u.name)}` });
  }
  for (const m of moves(base.flatMap((u) => (u.id ? [u.id] : [])), savedUnits.map((u) => u.id as string))) {
    const u = edited.find((x) => x.id === m.id);
    out.push({ op: { op: 'move', target: 'unit', id: m.id, toIndex: m.toIndex }, text: `Move the unit ${q(u?.name ?? '')} to position ${m.toIndex + 1}` });
  }

  for (const u of savedUnits) {
    const bu = base.find((b) => b.id === u.id);
    if (!bu) continue;
    const savedChapters = u.chapters.filter((c) => c.id);
    for (const c of savedChapters) {
      const bc = bu.chapters.find((x) => x.id === c.id);
      if (!bc) continue;
      if (bc.name.trim() !== c.name.trim()) out.push({ op: { op: 'rename', target: 'chapter', id: c.id as string, name: c.name.trim() }, text: `Rename the chapter ${q(bc.name)} to ${q(c.name)}` });
      const was = periodsOf(bc.periods);
      const now = periodsOf(c.periods);
      if (now !== null && now !== was && !Number.isNaN(now)) out.push({ op: { op: 'set_periods', chapterId: c.id as string, periods: now }, text: `Change the periods of ${q(c.name)} from ${was ?? 'none'} to ${now}` });
    }
    for (const m of moves(bu.chapters.flatMap((c) => (c.id ? [c.id] : [])), savedChapters.map((c) => c.id as string))) {
      const c = savedChapters.find((x) => x.id === m.id);
      out.push({ op: { op: 'move', target: 'chapter', id: m.id, toIndex: m.toIndex }, text: `Move the chapter ${q(c?.name ?? '')} to position ${m.toIndex + 1} in ${q(u.name)}` });
    }
    for (const c of savedChapters) {
      const bc = bu.chapters.find((x) => x.id === c.id);
      if (!bc) continue;
      if (bc.status === 'active' && c.status === 'dropped') {
        out.push({ op: { op: 'drop_chapter', chapterId: c.id as string }, text: `Drop the chapter ${q(c.name)}` });
        continue;
      }
      if (c.status !== 'active') continue;
      const savedTopics = c.topics.filter((t) => t.id);
      for (const t of savedTopics) {
        const bt = bc.topics.find((x) => x.id === t.id);
        if (!bt) continue;
        if (bt.name.trim() !== t.name.trim()) out.push({ op: { op: 'rename', target: 'topic', id: t.id as string, name: t.name.trim() }, text: `Rename the topic ${q(bt.name)} to ${q(t.name)}` });
        if (bt.status === 'active' && t.status === 'dropped') out.push({ op: { op: 'drop_topic', topicId: t.id as string }, text: `Drop the topic ${q(t.name)} of ${q(c.name)}` });
      }
      for (const m of moves(bc.topics.flatMap((t) => (t.id ? [t.id] : [])), savedTopics.map((t) => t.id as string))) {
        const t = savedTopics.find((x) => x.id === m.id);
        out.push({ op: { op: 'move', target: 'topic', id: m.id, toIndex: m.toIndex }, text: `Move the topic ${q(t?.name ?? '')} to position ${m.toIndex + 1} in ${q(c.name)}` });
      }
      for (const t of c.topics.filter((x) => !x.id && isActive(x))) out.push({ op: { op: 'add_topic', chapterId: c.id as string, name: t.name.trim() }, text: `Add the topic ${q(t.name)} to ${q(c.name)}` });
      if (outcomesJson(bc) !== outcomesJson(c)) out.push({ op: { op: 'set_outcomes', chapterId: c.id as string, outcomes: c.outcomes.map((o) => outcomeInput(o, c.topics.filter(isActive))) }, text: `Change the learning outcomes of ${q(c.name)}` });
    }
    for (const c of u.chapters.filter((x) => !x.id && isActive(x))) {
      const topics = c.topics.filter(isActive);
      out.push({
        op: {
          op: 'add_chapter',
          unitId: u.id as string,
          name: c.name.trim(),
          periods: periodsOf(c.periods) ?? 0,
          topics: topics.map((t) => t.name.trim()),
          outcomes: c.outcomes.map((o) => outcomeInput(o, topics)),
        },
        text: `Add the chapter ${q(c.name)} to ${q(u.name)}`,
      });
    }
  }
  return out;
}

/** Saved chapters the person dropped in this batch that have progress in some divisions (the "kept in the history" line). */
export function dropNotes(base: ETree, edited: ETree): DropNote[] {
  const out: DropNote[] = [];
  for (const u of edited) {
    for (const c of u.chapters) {
      if (!c.id || c.status !== 'dropped') continue;
      const was = base.flatMap((b) => b.chapters).find((x) => x.id === c.id);
      if (was && was.status === 'active' && was.divisionsWithProgress > 0) out.push({ chapterId: c.id, chapterName: c.name, divisions: was.divisionsWithProgress });
    }
  }
  return out;
}
