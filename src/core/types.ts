// The course content schema: what a section module in src/content/ exports and what the renderer, the
// curriculum and tests/validate.ts read. docs/CONTENT_GUIDE.md describes the same shapes for authors.
import type { WidgetName } from '../widgets/registry.ts';

export type Track = 'foundations' | 'hardware' | 'programming' | 'security' | 'competition';

// ---- Questions ---------------------------------------------------------------------------------

/** One answer option. Exactly one option of a question has `ok: true`. `why` is shown when it is picked. */
export interface Choice {
  t: string;
  ok?: boolean;
  why: string;
}
/** The kind of reasoning a question asks for; first-attempt accuracy is reported per kind. */
export type QuestionKind = 'concept' | 'code' | 'circuit' | 'arch' | 'security';
export interface QuizQuestion {
  /** Markdown. Also the question's identity in the review deck, so editing it resets its schedule. */
  q: string;
  kind: QuestionKind;
  choices: Choice[];
  /** Code shown under the question. */
  code?: string;
  /** Language of `code`. Default 'c'. */
  lang?: string;
  /** Fallback explanation for a correct pick whose choice has no `why`. */
  explain?: string;
}

// ---- Blocks ------------------------------------------------------------------------------------

export interface MdBlock {
  t: 'md';
  md: string;
}

/** `safe`: how to try or apply this on real hardware without damaging a part or locking yourself out. */
export type CalloutKind = 'why' | 'warn' | 'mistake' | 'note' | 'security' | 'sim' | 'hw' | 'decision' | 'safe';
export interface CalloutBlock {
  t: 'callout';
  kind: CalloutKind;
  md: string;
  /** Replaces the default heading of the callout kind. */
  title?: string;
}

/** How a code sample was verified. The renderer prints the matching statement under the code. */
export type CodeStatus = 'host-tested' | 'interp' | 'idf-built' | 'idf-checked' | 'reviewed' | 'hw' | 'pseudo';
/** A note on part of a code sample: `lines` such as '3-5', or `what` naming the part when lines do not fit. */
export interface CodeExplain {
  lines?: string;
  what?: string;
  md: string;
}
export interface CodeBlock {
  t: 'code';
  lang: string;
  code: string;
  status: CodeStatus;
  caption?: string;
  explain?: CodeExplain[];
}

/** With `choices` the learner commits to an option and then sees `reveal`; without, they write a prediction. */
export interface PredictBlock {
  t: 'predict';
  /** Markdown. Also the block's identity in saved progress. */
  q: string;
  reveal: string;
  choices?: Choice[];
  code?: string;
  lang?: string;
  /** Older name for `reveal`, used only when `reveal` is empty. */
  explain?: string;
}

export interface NumberAnswer {
  type: 'number';
  value: number;
  /** Accepted distance from `value`. Default 2% of `value`. */
  tol?: number;
  unit?: string;
  /** Shown after a correct answer. */
  why?: string;
}
export interface TextAnswer {
  type: 'text';
  /** Regular expression sources; the whole answer must match one of them, case-insensitively. */
  accept: string[];
  placeholder?: string;
  /** Shown after a wrong answer. */
  nudge?: string;
  /** Shown after a correct answer. */
  why?: string;
}
export type ExerciseAnswer = NumberAnswer | TextAnswer;
export interface ExerciseBlock {
  t: 'exercise';
  /** Markdown. Also the block's identity in saved progress. */
  prompt: string;
  /** Graded hints, shown one at a time. */
  hints: string[];
  solution: string;
  /** Omit for an open-ended exercise, which is answered in a free-text box and not checked. */
  answer?: ExerciseAnswer;
  code?: string;
  lang?: string;
  /** Free-text box only: height in rows, placeholder, and the length that counts as an attempt. */
  rows?: number;
  placeholder?: string;
  minChars?: number;
}

/**
 * The `props` of a widget block. Each widget defines its own props (see docs/WIDGET_GUIDE.md and the Props interface
 * in its file); the fields named here are the ones the app and the validator read, to title a practice item, to give
 * the block a stable identity and to run a C exercise's solution. The whole object is part of that identity, so changing a value resets saved progress.
 */
export interface WidgetProps {
  /** c-lab: the exercise title and task, the code the learner starts from and the reference solution. */
  title?: string;
  prompt?: string;
  starter?: string;
  solution?: string;
  /** A widget with one of these set has a task to solve, so it counts as practice. */
  challenge?: string;
  scenario?: string;
  device?: string;
  capture?: string;
  image?: string;
  [prop: string]: unknown;
}
export interface WidgetBlock {
  t: 'widget';
  name: WidgetName;
  props?: WidgetProps;
  caption?: string;
  /** Replaces the widget's own title in the bar above it. */
  title?: string;
  /** `practice: false` keeps a widget with a task out of the practice total; `challenge: true` puts one in. */
  practice?: boolean;
  challenge?: boolean;
}

/**
 * A short multiple-choice check in the middle of a lesson, placed right after the idea it tests. It does not count
 * toward the practice total or the lesson quiz score, so adding one never changes a learner's saved progress.
 */
export interface CheckBlock {
  t: 'check';
  /** Replaces the default heading "Quick check". */
  title?: string;
  /** One to three questions, written to the same rules as quiz questions. */
  questions: QuizQuestion[];
}

/** One step of a worked example. `ask` is a question the learner answers in their head before revealing `md`. */
export interface WorkedStep {
  ask?: string;
  md: string;
}
/**
 * A worked example revealed one step at a time, so the learner can try each step before seeing it. Not a practice
 * item: it never affects saved progress.
 */
export interface WorkedBlock {
  t: 'worked';
  title: string;
  /** Markdown. The problem, with every number the steps use. */
  problem: string;
  steps: WorkedStep[];
  /** Markdown shown after the last step: the result and what carries over to other problems. */
  takeaway?: string;
  code?: string;
  lang?: string;
}

export interface FigureBlock {
  t: 'figure';
  /** Inline SVG markup with a viewBox. */
  svg: string;
  caption?: string;
}
export interface AsciiBlock {
  t: 'ascii';
  text: string;
  caption?: string;
}
export interface RefItem {
  title: string;
  url: string;
  note?: string;
}
export interface RefsBlock {
  t: 'refs';
  items: RefItem[];
}

export type BlockObject =
  | MdBlock
  | CalloutBlock
  | CodeBlock
  | PredictBlock
  | ExerciseBlock
  | WidgetBlock
  | FigureBlock
  | AsciiBlock
  | RefsBlock
  | CheckBlock
  | WorkedBlock;
/** A block is a Markdown string or one of the objects above, told apart by `t`. */
export type Block = string | BlockObject;
/** The blocks that count toward a lesson's practice total (see isPractice in keys.ts). */
export type PracticeBlock = ExerciseBlock | WidgetBlock;

// ---- Lessons and labs --------------------------------------------------------------------------

export interface Lesson {
  /** Globally unique; saved progress is stored under it. */
  id: string;
  title: string;
  minutes: number;
  summary: string;
  /** Ids of the section skills this lesson teaches. */
  skills: string[];
  blocks: Block[];
  quiz: QuizQuestion[];
}

/** A part of a lab written either as one Markdown string or as blocks. */
export type LabContent = string | Block[];
export interface LabStep {
  title: string;
  md?: string;
  /** Used instead of `md` when present. */
  blocks?: Block[];
  /** Code shown after the step text; `status` is required with it. */
  code?: string;
  lang?: string;
  status?: CodeStatus;
  caption?: string;
  explain?: CodeExplain[];
}
export interface LabTroubleshootingRow {
  symptom: string;
  cause: string;
  fix: string;
}
export interface LabRequirements {
  functional: string[];
  security?: string[];
}
export interface RubricRow {
  criterion: string;
  points: number;
  evidence: string;
}
export interface Lab {
  /** Globally unique; saved progress is stored under it. */
  id: string;
  title: string;
  /** Shown as a label: 'Guided lab', 'Project', 'Scenario', 'Capstone' and so on. */
  kind: string;
  minutes: number;
  summary: string;
  skills: string[];
  /** Section ids that must be demonstrated before this lab opens, beyond those of its own section. */
  requires?: string[];
  objectives: string[];
  hardware: string[];
  software: string[];
  background: LabContent;
  diagramTitle?: string;
  diagram: LabContent;
  steps: LabStep[];
  walkthrough: LabContent;
  testing: LabContent;
  troubleshooting: LabTroubleshootingRow[];
  challenge: LabContent;
  quiz: QuizQuestion[];
  requirements?: LabRequirements;
  rubric?: RubricRow[];
}

// ---- Sections ----------------------------------------------------------------------------------

/** Something a learner can do. Lessons and labs name the skills they exercise by id. */
export interface Skill {
  id: string;
  name: string;
  track: Track;
}
export interface GlossaryTerm {
  term: string;
  /** Markdown. */
  def: string;
}
/** A row of the course-wide troubleshooting page. `causes` and `fix` are Markdown. */
export interface TroubleshootingEntry {
  area: string;
  symptom: string;
  causes: string;
  fix: string;
}
/** A primary source listed on the references page, grouped by `org`. */
export interface Reference {
  org: string;
  title: string;
  url: string;
  note?: string;
}
/** The default export of src/content/<id>.ts. */
export interface Section {
  id: string;
  title: string;
  track: Track;
  /** Ids of the sections that must be demonstrated first. */
  requires: string[];
  tagline: string;
  /** Markdown shown at the top of the section page. */
  intro: string;
  skills: Skill[];
  lessons: Lesson[];
  labs: Lab[];
  /** Heading of the list of labs. Default 'Laboratories'. */
  labsTitle?: string;
  glossary: GlossaryTerm[];
  troubleshooting: TroubleshootingEntry[];
  refs: Reference[];
}

/** An entry of src/content/defense/implications.ts: a security note attached to a fundamentals lesson. */
export interface Implication {
  md: string;
  /** Ids of the lessons or labs that teach the defence. */
  see: string[];
}
