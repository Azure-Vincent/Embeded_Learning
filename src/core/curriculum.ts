// Assembles section modules into one curriculum and derives progress, prerequisites and skills.
import foundations from '../content/foundations.ts';
import electronics from '../content/electronics.ts';
import mcu from '../content/mcu-architecture.ts';
import esp32 from '../content/esp32.ts';
import embeddedC from '../content/embedded-c.ts';
import protocols from '../content/protocols.ts';
import rtos from '../content/rtos.ts';
import debugging from '../content/debugging.ts';
import firmware from '../content/firmware-eng.ts';
import security from '../content/security.ts';
import defense from '../content/defense.ts';
import ectf from '../content/ectf.ts';
import capstones from '../content/capstones.ts';
import implications from '../content/defense/implications.ts';
import { store, PASS } from './store.ts';
import { blockKeys, isPractice, questionId } from './keys.ts';
import type {
  CalloutBlock,
  GlossaryTerm,
  Implication,
  Lab,
  Lesson,
  PracticeBlock,
  QuizQuestion,
  Reference,
  Section,
  Skill,
  Track,
  TroubleshootingEntry,
} from './types.ts';

/** A lesson or lab found by id, with the section that holds it and the link that opens it. */
export type UnitHit =
  { sec: Section; unit: Lesson; isLab: false; href: string } | { sec: Section; unit: Lab; isLab: true; href: string };
export interface SectionProgress {
  lessons: number;
  mastered: number;
  labs: number;
  labsDone: number;
  /** Fraction 0..1 of lessons mastered and labs done. */
  pct: number;
}
/** A skill with the section that defines it. */
export interface SkillEntry extends Skill {
  section: string;
  sectionTitle: string;
}
/** An interactive block of a lesson that counts as practice, with its saved-progress key. */
export interface PracticeItem {
  b: PracticeBlock;
  key: string;
}
/** What the learner should open next: a lesson, or a lab once a section's lessons are mastered. */
export type NextUp = { sec: Section; lesson: Lesson; lab?: undefined } | { sec: Section; lab: Lab; lesson?: undefined };
export interface GlossaryEntry extends GlossaryTerm {
  /** The sections that define the term. */
  sections: Section[];
}
export interface ReviewCard {
  qid: string;
  q: QuizQuestion;
  lesson: Lesson;
  sec: Section;
  box: number;
  due: number;
}
export interface TroubleshootingItem extends TroubleshootingEntry {
  section: string;
  sectionTitle: string;
}
export interface ReferenceItem extends Reference {
  /** Title of the section that cites the source. */
  section: string;
}

// Typed here, where the section modules meet, so that content which does not fit the schema is a type error.
export const sections: Section[] = [
  foundations,
  electronics,
  mcu,
  esp32,
  embeddedC,
  protocols,
  rtos,
  debugging,
  firmware,
  security,
  defense,
  ectf,
  capstones,
];
export const TRACKS: Record<Track, string> = {
  foundations: 'Foundations',
  hardware: 'Hardware',
  programming: 'Programming',
  security: 'Security',
  competition: 'Competition',
};
export const section = (id: string): Section | undefined => sections.find((x) => x.id === id);
export const lessonOf = (sid: string, lid: string): Lesson | undefined =>
  (section(sid)?.lessons || []).find((l) => l.id === lid);
export const labOf = (sid: string, lid: string): Lab | undefined =>
  (section(sid)?.labs || []).find((l) => l.id === lid);

/** Find a lesson or lab anywhere in the course by id. Returns { sec, unit, isLab, href } or null. */
export function findUnit(id: string): UnitHit | null {
  for (const sec of sections) {
    const l = (sec.lessons || []).find((x) => x.id === id);
    if (l) return { sec, unit: l, isLab: false, href: `#/lesson/${sec.id}/${l.id}` };
    const lab = (sec.labs || []).find((x) => x.id === id);
    if (lab) return { sec, unit: lab, isLab: true, href: `#/lab/${sec.id}/${lab.id}` };
  }
  return null;
}

// Attach the "Security implication" notes (content/defense/implications.js) to their fundamentals lessons.
// The note goes before a trailing sources block so that it reads as part of the lesson.
const notes: Record<string, Implication> = implications;
for (const [id, imp] of Object.entries(notes)) {
  const hit = findUnit(id);
  if (!hit || hit.isLab) continue;
  const links = (imp.see || [])
    .map(findUnit)
    .filter((u) => u !== null)
    .map((u) => `[${u.unit.title}](${u.href})`);
  const block: CalloutBlock = {
    t: 'callout',
    kind: 'security',
    title: 'Security implication',
    md: imp.md + (links.length ? `\n\nTaught in: ${links.join(' · ')}.` : ''),
  };
  const blocks = hit.unit.blocks,
    last = blocks[blocks.length - 1];
  if (last && typeof last === 'object' && last.t === 'refs') blocks.splice(blocks.length - 1, 0, block);
  else blocks.push(block);
}

export const lessonMastered = (l: Lesson): boolean => (store.s.lessons[l.id]?.best || 0) >= PASS;
export const labDone = (lab: Lab): boolean => !!store.s.labs[lab.id]?.done;

export function sectionProgress(sec: Section): SectionProgress {
  const ls = sec.lessons || [],
    labs = sec.labs || [];
  const m = ls.filter(lessonMastered).length,
    d = labs.filter(labDone).length;
  const total = ls.length + labs.length;
  return { lessons: ls.length, mastered: m, labs: labs.length, labsDone: d, pct: total ? (m + d) / total : 0 };
}
/** A section counts as passed when 80% of its lessons are mastered, or its checkpoint test was passed. */
export function sectionPassed(sec: Section): boolean {
  if ((store.s.checkpoints[sec.id] || 0) >= PASS) return true;
  const ls = sec.lessons || [];
  return ls.length > 0 && ls.filter(lessonMastered).length / ls.length >= PASS;
}
export function missingPrereqs(sec: Section): Section[] {
  return (sec.requires || []).map(section).filter((r): r is Section => !!r && !sectionPassed(r));
}
export const isLocked = (sec: Section): boolean => !store.s.settings.review && missingPrereqs(sec).length > 0;

// ---- Skills matrix -------------------------------------------------------
export const LEVELS = ['Not yet shown', 'Explained', 'Practised', 'Built in a lab', 'Verified on hardware'];
export function allSkills(): SkillEntry[] {
  const out: SkillEntry[] = [];
  for (const sec of sections)
    for (const sk of sec.skills || [])
      out.push({ ...sk, section: sec.id, sectionTitle: sec.title, track: sk.track || sec.track });
  return out;
}
export function skillLevel(skill: SkillEntry): number {
  const sec = section(skill.section)!; // a SkillEntry names the section it was read from

  const ls = (sec.lessons || []).filter((l) => (l.skills || []).includes(skill.id));
  const labs = (sec.labs || []).filter((l) => (l.skills || []).includes(skill.id));
  // labs in other sections may also exercise this skill
  for (const o of sections)
    if (o !== sec) for (const lab of o.labs || []) if ((lab.skills || []).includes(skill.id)) labs.push(lab);
  if (labs.some((l) => labDone(l) && store.s.labs[l.id].mode === 'hardware')) return 4;
  if (labs.some(labDone)) return 3;
  const mastered = ls.filter(lessonMastered);
  if (ls.length && mastered.length === ls.length && ls.every(practiceComplete)) return 2;
  if (mastered.length) return 1;
  return 0;
}
/** Keys of the interactive items in a lesson that count as practice (exercises, C exercises, tool challenges). */
export function practiceItems(lesson: Lesson): PracticeItem[] {
  const keys = blockKeys(lesson.id, lesson.blocks);
  return (lesson.blocks || []).map((b, i) => ({ b, key: keys[i] })).filter((x): x is PracticeItem => isPractice(x.b));
}
export const practiceKeys = (lesson: Lesson): string[] => practiceItems(lesson).map((x) => x.key);
export const practiceComplete = (lesson: Lesson): boolean => practiceKeys(lesson).every((k) => store.isDone(k));

/** Average demonstrated skill level 0..1 of each track. */
export function trackProficiency(): Record<Track, number> {
  const acc: Partial<Record<Track, number[]>> = {};
  for (const sk of allSkills()) {
    (acc[sk.track] ||= []).push(skillLevel(sk) / 4);
  }
  const out: Record<Track, number> = { foundations: 0, hardware: 0, programming: 0, security: 0, competition: 0 };
  for (const t of Object.keys(TRACKS) as Track[]) {
    const levels = acc[t];
    out[t] = levels?.length ? levels.reduce((a, b) => a + b, 0) / levels.length : 0;
  }
  return out;
}
export function competitionReadiness(): number {
  // the three ids below are sections of this course
  const p = (id: string): number => sectionProgress(section(id)!).pct;
  const caps = section('capstones')?.labs || [];
  const late = caps.slice(-3); // firmware security lab, reverse engineering, eCTF-style system
  const capPct = late.length ? late.filter(labDone).length / late.length : 0;
  return 0.35 * p('ectf') + 0.25 * p('security') + 0.15 * p('debugging') + 0.25 * capPct;
}
export function nextUp(): NextUp | null {
  for (const sec of sections) {
    if (isLocked(sec)) continue;
    for (const l of sec.lessons || []) if (!lessonMastered(l)) return { sec, lesson: l };
    for (const lab of sec.labs || []) if (!labDone(lab)) return { sec, lab };
  }
  return null;
}
/** Glossary merged across sections: one entry per term, keeping the fullest definition and listing where it is taught. */
export function glossary(): GlossaryEntry[] {
  const by = new Map<string, GlossaryEntry>();
  for (const sec of sections)
    for (const g of sec.glossary || []) {
      const k = g.term.trim().toLowerCase();
      const e = by.get(k);
      if (!e) by.set(k, { ...g, sections: [sec] });
      else {
        if (!e.sections.includes(sec)) e.sections.push(sec);
        if ((g.def || '').length > (e.def || '').length) e.def = g.def;
      }
    }
  return [...by.values()].sort((a, b) => a.term.localeCompare(b.term));
}
export function glossaryLookup(term: string): GlossaryEntry | undefined {
  const k = term.trim().toLowerCase(),
    all = glossary();
  return (
    all.find((g) => g.term.toLowerCase() === k) ||
    all.find((g) => g.term.toLowerCase().replace(/s$/, '') === k.replace(/s$/, '')) ||
    all.find((g) => g.term.toLowerCase().startsWith(k) || k.startsWith(g.term.toLowerCase()))
  );
}

// ---- Spaced review ---------------------------------------------------------
/** Put every question of a mastered lesson into the review deck (idempotent). */
export function enrollLesson(sec: Section, lesson: Lesson): void {
  let added = 0;
  for (const q of lesson.quiz || []) if (store.enroll(questionId(lesson.id, q), lesson.id, sec.id)) added++;
  if (added) store.commit();
}
/** Review cards whose question still exists: [{ qid, q, lesson, sec, box, due }]. */
export function reviewDeck(): ReviewCard[] {
  const out: ReviewCard[] = [];
  for (const sec of sections)
    for (const l of sec.lessons || [])
      for (const q of l.quiz || []) {
        const qid = questionId(l.id, q),
          r = store.s.review[qid];
        if (r) out.push({ qid, q, lesson: l, sec, box: r.box, due: r.due });
      }
  return out;
}
export const reviewDue = (now = Date.now()): ReviewCard[] => reviewDeck().filter((c) => c.due <= now);

/** Checkpoint questions: at least one from every lesson, then filled to a target size. */
export function checkpointQuestions(sec: Section): QuizQuestion[] {
  const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
  const lessons = (sec.lessons || []).filter((l) => l.quiz?.length);
  const chosen = new Set(lessons.map((l) => pick(l.quiz)));
  const rest = lessons
    .flatMap((l) => l.quiz)
    .filter((q) => !chosen.has(q))
    .sort(() => Math.random() - 0.5);
  const target = Math.min(lessons.flatMap((l) => l.quiz).length, Math.max(12, lessons.length + 6));
  while (chosen.size < target && rest.length) chosen.add(rest.pop()!);
  return [...chosen].sort(() => Math.random() - 0.5);
}
export const troubleshooting = (): TroubleshootingItem[] =>
  sections.flatMap((x) => (x.troubleshooting || []).map((g) => ({ ...g, section: x.id, sectionTitle: x.title })));
export const references = (): ReferenceItem[] =>
  sections.flatMap((x) => (x.refs || []).map((g) => ({ ...g, section: x.title })));
