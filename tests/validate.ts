// Validates all course content. Usage: node tests/validate.ts
import { existsSync } from 'node:fs';
import type { BlockObject, LabContent, QuizQuestion, Section, WidgetProps } from '../src/core/types.ts';

type CInterp = typeof import('../src/sim/cinterp.ts');
/** One test of a C exercise, as the interpreter's runTest() takes it, with the label the c-lab widget shows. */
type CLabTest = NonNullable<Parameters<CInterp['runTest']>[1]> & { name?: string };
const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const ids = [
  'foundations',
  'electronics',
  'mcu-architecture',
  'esp32',
  'embedded-c',
  'protocols',
  'rtos',
  'debugging',
  'firmware-eng',
  'security',
  'defense',
  'ectf',
  'capstones',
];
const only = process.argv.slice(2);
const { WIDGETS } = await import('../src/widgets/registry.ts');
const haveWidget = (n: string): boolean => existsSync(new URL(`../src/widgets/${n}.ts`, import.meta.url));
let cinterp: CInterp | null = null;
try {
  cinterp = await import('../src/sim/cinterp.ts');
} catch {
  /* interpreter not built yet */
}
const errs: string[] = [],
  warns: string[] = [],
  seen = new Set<string>(),
  sectionIds = new Set(ids);
const E = (w: string, m: string): void => {
    errs.push(`${w}: ${m}`);
  },
  W = (w: string, m: string): void => {
    warns.push(`${w}: ${m}`);
  };
// Typed loosely: these lists check values read from content, which may be anything or missing.
const STATUS: unknown[] = ['host-tested', 'interp', 'idf-built', 'idf-checked', 'reviewed', 'hw', 'pseudo'];
const CALL: unknown[] = ['why', 'warn', 'mistake', 'note', 'security', 'sim', 'hw', 'decision', 'safe'];
let nLessons = 0,
  nLabs = 0,
  nQ = 0,
  nCLab = 0,
  nCheck = 0,
  nWorked = 0;

function checkQs(where: string, qs: QuizQuestion[], min: number): void {
  if (!Array.isArray(qs) || qs.length < min)
    return E(where, `needs at least ${min} quiz questions, has ${qs?.length || 0}`);
  qs.forEach((q, i) => {
    nQ++;
    const w = `${where} q${i + 1}`;
    if (!q.q) E(w, 'missing q');
    if (!Array.isArray(q.choices) || q.choices.length < 3 || q.choices.length > 5) return E(w, 'needs 3-5 choices');
    if (q.choices.filter((c) => c.ok).length !== 1) E(w, 'needs exactly one ok choice');
    q.choices.forEach((c, j) => {
      if (!c.t) E(w, `choice ${j + 1} missing t`);
      if (!c.why || c.why.length < 15) E(w, `choice ${j + 1} needs a real "why" explanation`);
    });
  });
}
function checkBlocks(where: string, blocks: LabContent): void {
  if (typeof blocks === 'string') return;
  if (!Array.isArray(blocks)) return E(where, 'expected markdown string or block array');
  blocks.forEach((b, i) => {
    const w = `${where} block ${i}`;
    if (typeof b === 'string') return;
    if (!b || typeof b !== 'object') return E(w, 'bad block');
    switch (b.t) {
      case 'md':
        if (!b.md) E(w, 'md missing');
        break;
      case 'callout':
        if (!CALL.includes(b.kind)) E(w, `bad callout kind ${b.kind}`);
        if (!b.md) E(w, 'callout md missing');
        break;
      case 'code':
        if (!b.code) E(w, 'code missing');
        if (!STATUS.includes(b.status)) E(w, `code status must be one of ${STATUS.join('/')}`);
        break;
      case 'predict':
        if (!b.q || !(b.reveal || b.explain)) E(w, 'predict needs q and reveal');
        if (b.choices && b.choices.filter((c) => c.ok).length !== 1) E(w, 'predict choices need exactly one ok');
        break;
      case 'exercise':
        if (!b.prompt || !b.solution) E(w, 'exercise needs prompt and solution');
        if (b.answer?.type === 'text')
          for (const p of b.answer.accept || []) {
            try {
              new RegExp(p);
            } catch {
              E(w, `bad regex ${p}`);
            }
          }
        if (b.answer?.type === 'number' && typeof b.answer.value !== 'number') E(w, 'numeric answer needs value');
        break;
      case 'widget':
        if (!WIDGETS[b.name]) E(w, `unknown widget "${b.name}"`);
        else if (!haveWidget(b.name)) W(w, `widget file src/widgets/${b.name}.ts not present yet`);
        if (b.name === 'c-lab') checkCLab(w, b.props || {});
        break;
      case 'check':
        if (!Array.isArray(b.questions) || b.questions.length < 1 || b.questions.length > 3)
          E(w, 'check needs 1-3 questions');
        else {
          nCheck += b.questions.length;
          checkQs(w, b.questions, 1);
          nQ -= b.questions.length; // counted as check questions, not quiz questions
        }
        break;
      case 'worked':
        nWorked++;
        if (!b.title || !b.problem) E(w, 'worked example needs title and problem');
        if (!Array.isArray(b.steps) || b.steps.length < 2) E(w, 'worked example needs at least 2 steps');
        else b.steps.forEach((st, j) => !st.md && E(w, `worked step ${j + 1} missing md`));
        break;
      case 'figure':
        if (!b.svg || !/viewBox/.test(b.svg)) E(w, 'figure needs svg with viewBox');
        break;
      case 'ascii':
        if (!b.text) E(w, 'ascii text missing');
        break;
      case 'refs':
        for (const r of b.items || []) if (!/^https:\/\//.test(r.url || '')) E(w, `ref url must be https: ${r.title}`);
        break;
      default:
        // reached only by content that does not follow the schema, which is what this script is for
        E(w, `unknown block type ${(b as BlockObject).t}`);
    }
  });
}
function checkCLab(w: string, p: WidgetProps): void {
  nCLab++;
  for (const k of ['prompt', 'starter', 'solution']) if (!p[k]) E(w, `c-lab missing ${k}`);
  if (!Array.isArray(p.tests) || !p.tests.length) return E(w, 'c-lab needs tests');
  if (!cinterp || !p.solution) return;
  // The props of a widget are declared by the widget. These are run through the interpreter, which defines a test.
  const tests = p.tests as CLabTest[];
  for (const t of tests) {
    let r;
    try {
      r = cinterp.runTest(p.solution, t);
    } catch (e) {
      E(w, `c-lab solution crashed interpreter: ${message(e)}`);
      continue;
    }
    if (!r.pass) E(w, `c-lab solution fails test "${t.name || ''}": ${r.message}`);
    const starter = p.starter;
    if (starter && starter !== p.solution) {
      try {
        if (tests.every((tt) => cinterp.runTest(starter, tt).pass)) W(w, 'c-lab starter already passes every test');
      } catch {
        /* fine */
      }
    }
  }
}
for (const id of ids) {
  if (only.length && !only.includes(id)) continue;
  let sec: Section;
  try {
    sec = (await import(`../src/content/${id}.ts`)).default;
  } catch (e) {
    E(id, `failed to import: ${message(e)}`);
    continue;
  }
  if (sec.id !== id) E(id, 'id mismatch');
  for (const r of sec.requires || []) if (!sectionIds.has(r)) E(id, `unknown prerequisite ${r}`);
  const skillIds = new Set((sec.skills || []).map((s) => s.id)),
    used = new Set<string>();
  for (const s of sec.skills || []) {
    if (seen.has('sk:' + s.id)) E(id, `duplicate skill id ${s.id}`);
    seen.add('sk:' + s.id);
    if (!s.name) E(id, `skill ${s.id} needs name`);
  }
  for (const l of sec.lessons || []) {
    nLessons++;
    const w = `${id}/${l.id}`;
    if (!l.id || seen.has(l.id)) E(w, 'missing or duplicate id');
    seen.add(l.id);
    if (!l.title) E(w, 'no title');
    for (const s of l.skills || []) {
      used.add(s);
      if (!skillIds.has(s)) E(w, `unknown skill ${s}`);
    }
    checkBlocks(w, l.blocks || []);
    const types = (l.blocks || []).map((b) => (typeof b === 'string' ? 'md' : b.t));
    if (!types.includes('predict')) E(w, 'lesson needs a predict block');
    // reinforcement through the lesson (docs/CONTENT_GUIDE.md, Teaching sequence)
    const count = (t: string): number => types.filter((x) => x === t).length;
    if (count('check') < 2) E(w, `lesson needs at least 2 quick checks spread through it, has ${count('check')}`);
    if (count('worked') < 1) E(w, 'lesson needs at least one worked example (t: worked)');
    if (count('figure') < 1) E(w, 'lesson needs at least one figure');
    if (!types.includes('exercise') && !types.includes('widget')) E(w, 'lesson needs an exercise or widget');
    checkQs(w, l.quiz, 5);
  }
  for (const l of sec.labs || []) {
    nLabs++;
    const w = `${id}/${l.id}`;
    if (!l.id || seen.has(l.id)) E(w, 'missing or duplicate id');
    seen.add(l.id);
    for (const s of l.skills || []) {
      used.add(s);
      if (![...seen].includes('sk:' + s) && !skillIds.has(s)) W(w, `skill ${s} not defined (yet)`);
    }
    for (const k of ['objectives', 'hardware', 'software', 'steps', 'troubleshooting'] as const)
      if (!Array.isArray(l[k]) || !l[k].length) E(w, `lab needs non-empty ${k}`);
    for (const k of ['background', 'diagram', 'walkthrough', 'testing', 'challenge'] as const) {
      if (!l[k]) E(w, `lab needs ${k}`);
      else checkBlocks(`${w}.${k}`, l[k]);
    }
    (l.steps || []).forEach((s, i) => {
      if (!s.title) E(w, `step ${i + 1} needs title`);
      if (s.code && !STATUS.includes(s.status)) E(w, `step ${i + 1} code needs status`);
      if (s.blocks) checkBlocks(`${w}.step${i + 1}`, s.blocks);
    });
    for (const t of l.troubleshooting || [])
      if (!t.symptom || !t.cause || !t.fix) E(w, 'troubleshooting rows need symptom, cause, fix');
    for (const r of l.requires || []) if (!sectionIds.has(r)) E(w, `unknown required section ${r}`);
    checkQs(w, l.quiz, 4);
  }
  for (const s of skillIds)
    if (!used.has(s)) W(id, `skill ${s} is not referenced by any lesson or lab in this section`);
  for (const r of sec.refs || []) if (!/^https:\/\//.test(r.url || '')) E(id, `ref url must be https: ${r.title}`);
  for (const g of sec.glossary || []) if (!g.term || !g.def) E(id, 'glossary entries need term and def');
  for (const t of sec.troubleshooting || [])
    if (!t.symptom || !t.causes || !t.fix) E(id, 'troubleshooting entries need symptom, causes, fix');
}
// Answer-length bias: if the keyed answer is usually the longest option, mastery can be gamed without knowledge.
if (!only.length) {
  for (const id of ids) {
    let sec: Section;
    try {
      sec = (await import(`../src/content/${id}.ts`)).default;
    } catch {
      continue;
    }
    let n = 0,
      longest = 0,
      clear = 0;
    const checkQsOf = (bl: LabContent | undefined): QuizQuestion[] =>
      Array.isArray(bl) ? bl.flatMap((b) => (typeof b === 'object' && b.t === 'check' ? b.questions : [])) : [];
    for (const unit of [...(sec.lessons || []), ...(sec.labs || [])])
      for (const q of [
        ...(unit.quiz || []),
        ...checkQsOf('blocks' in unit ? unit.blocks : undefined),
        ...('steps' in unit ? unit.steps.flatMap((st) => checkQsOf(st.blocks)) : []),
      ]) {
        const ok = q.choices.find((c) => c.ok);
        if (!ok) continue;
        const maxO = Math.max(...q.choices.filter((c) => !c.ok).map((c) => c.t.length));
        n++;
        if (ok.t.length > maxO) longest++;
        if (ok.t.length > maxO * 1.3 && ok.t.length - maxO > 15) clear++;
      }
    if (n >= 10 && longest / n > 0.4)
      E(
        id,
        `keyed answer is the longest option in ${Math.round((100 * longest) / n)}% of questions (limit 40%; run node tests/quiz-bias.ts --list ${id})`,
      );
    if (n >= 10 && clear / n > 0.08)
      E(id, `keyed answer is clearly the longest option in ${Math.round((100 * clear) / n)}% of questions (limit 8%)`);
  }
}
for (const w of warns) console.log('warn  ' + w);
for (const e of errs) console.log('ERROR ' + e);
console.log(
  `${nLessons} lessons, ${nLabs} labs, ${nQ} questions, ${nCheck} quick-check questions, ${nWorked} worked examples, ${nCLab} C labs` +
    (cinterp ? '' : ' (C interpreter not present: C lab solutions not executed)'),
);
console.log(errs.length ? `FAILED with ${errs.length} error(s)` : 'OK');
process.exit(errs.length ? 1 : 0);
