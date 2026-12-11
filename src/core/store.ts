// Learner state, persisted in localStorage. Everything lives in this browser only.
import type { QuestionKind } from './types.ts';

export type Theme = 'auto' | 'light' | 'dark';
export type TextSize = 's' | 'm' | 'l' | 'xl';
export interface Settings {
  theme: Theme;
  /** Review mode: every section is open regardless of prerequisites. */
  review: boolean;
  /** Absent means the standard size, 'm'. */
  textSize?: TextSize;
  /** Set once the first-visit introduction on the dashboard has been dismissed. */
  welcomeDone?: boolean;
}
/** Quiz record of a lesson. Scores are fractions 0..1 answered correctly on the first try. */
export interface LessonRecord {
  best: number;
  attempts: number;
  last?: number;
}
/** How a lab was verified: on a physical board, or in simulation or by review only. */
export type LabMode = 'hardware' | 'sim';
export interface LabRecord {
  /** Step index -> ticked. */
  steps: Record<number, boolean>;
  quiz: number;
  mode: LabMode | null;
  done: boolean;
}
export interface Bookmark {
  ref: string;
  title: string;
}
export interface Note {
  id: string;
  /** Last edit, epoch ms. */
  ts: number;
  title: string;
  body: string;
  /** Hash link of the lesson or lab the note was started from, or ''. */
  ref: string;
}
/** A question in the spaced-review deck. */
export interface ReviewRecord {
  /** 1..5, index into INTERVALS. */
  box: number;
  /** Epoch ms. */
  due: number;
  lesson: string;
  section: string;
  last?: number;
}
export interface KindStats {
  n: number;
  ok: number;
}
export interface LastOpened {
  href: string;
  title: string;
}
/** Everything saved for the learner. The records are keyed by lesson, lab, item, section and question id. */
export interface State {
  lessons: Record<string, LessonRecord>;
  labs: Record<string, LabRecord>;
  done: Record<string, true>;
  checkpoints: Record<string, number>;
  bookmarks: Bookmark[];
  notes: Note[];
  review: Record<string, ReviewRecord>;
  kinds: Partial<Record<QuestionKind, KindStats>>;
  last: LastOpened | null;
  settings: Settings;
}
export type Listener = (state: State) => void;

const KEY = 'bench.v1';
const blank = (): State => ({
  lessons: {}, // lessonId -> { best: 0..1, attempts, last }
  labs: {}, // labId -> { steps: {i:true}, quiz: 0..1, mode: 'hardware'|'sim'|null, done: bool }
  done: {}, // interactive item key -> true (exercises, widget challenges)
  checkpoints: {}, // sectionId -> best score 0..1
  bookmarks: [], // [{ref, title}]
  notes: [], // [{id, ts, title, body, ref}]
  review: {}, // questionId -> { box: 1..5, due: epoch ms, lesson, section }
  kinds: {}, // question kind -> { n, ok } over first attempts
  last: null, // { href, title } of the lesson or lab last opened
  settings: { theme: 'auto', review: false },
});
let state = load();
const subs = new Set<Listener>();
function load(): State {
  try {
    return Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<State>);
  } catch {
    return blank();
  }
}
function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable: progress lasts for this page only */
  }
  subs.forEach((f) => f(state));
}
export const store = {
  get s(): State {
    return state;
  },
  subscribe(f: Listener): () => boolean {
    subs.add(f);
    return () => subs.delete(f);
  },
  recordQuiz(lessonId: string, score: number): void {
    const r: LessonRecord = state.lessons[lessonId] || { best: 0, attempts: 0 };
    r.best = Math.max(r.best, score);
    r.attempts++;
    r.last = score;
    state.lessons[lessonId] = r;
    save();
  },
  recordKind(kind: QuestionKind | undefined, ok: boolean): void {
    const k = state.kinds[kind || 'concept'] || (state.kinds[kind || 'concept'] = { n: 0, ok: 0 });
    k.n++;
    if (ok) k.ok++;
    save();
  },
  setLast(href: string, title: string): void {
    state.last = { href, title };
    save();
  },
  enroll(qid: string, lesson: string, section: string): boolean {
    if (!state.review[qid]) {
      state.review[qid] = { box: 1, due: Date.now() + DAY, lesson, section };
      return true;
    }
    return false;
  },
  commit(): void {
    save();
  },
  reviewAnswer(qid: string, ok: boolean): void {
    const r = state.review[qid];
    if (!r) return;
    r.box = ok ? Math.min(r.box + 1, INTERVALS.length - 1) : 1;
    r.due = Date.now() + INTERVALS[r.box] * DAY;
    r.last = Date.now();
    save();
  },
  dropReview(qid: string): void {
    delete state.review[qid];
  },
  markDone(key: string): void {
    if (!state.done[key]) {
      state.done[key] = true;
      save();
    }
  },
  isDone: (key: string): boolean => !!state.done[key],
  lab(id: string): LabRecord {
    return state.labs[id] || (state.labs[id] = { steps: {}, quiz: 0, mode: null, done: false });
  },
  saveLab(): void {
    save();
  },
  recordCheckpoint(sid: string, score: number): void {
    state.checkpoints[sid] = Math.max(state.checkpoints[sid] || 0, score);
    save();
  },
  toggleBookmark(ref: string, title: string): boolean {
    const i = state.bookmarks.findIndex((b) => b.ref === ref);
    if (i >= 0) state.bookmarks.splice(i, 1);
    else state.bookmarks.unshift({ ref, title });
    save();
    return i < 0;
  },
  isBookmarked: (ref: string): boolean => state.bookmarks.some((b) => b.ref === ref),
  addNote(n: Partial<Note>): Note {
    state.notes.unshift({ id: Date.now().toString(36), ts: Date.now(), title: '', body: '', ref: '', ...n });
    save();
    return state.notes[0];
  },
  updateNote(id: string, patch: Partial<Note>): void {
    const n = state.notes.find((x) => x.id === id);
    if (n) {
      Object.assign(n, patch, { ts: Date.now() });
      save();
    }
  },
  deleteNote(id: string): void {
    state.notes = state.notes.filter((x) => x.id !== id);
    save();
  },
  set<K extends keyof Settings>(k: K, v: Settings[K]): void {
    state.settings[k] = v;
    save();
  },
  exportJSON: (): string => JSON.stringify(state, null, 2),
  importJSON(txt: string): void {
    state = Object.assign(blank(), JSON.parse(txt) as Partial<State>);
    save();
  },
  reset(): void {
    state = blank();
    save();
  },
};
export const PASS = 0.8;
export const DAY = 86400000;
/** Days until a question returns, by box. Box 1 is tomorrow; a wrong answer sends it back to box 1. */
export const INTERVALS = [0, 1, 3, 7, 16, 35];
