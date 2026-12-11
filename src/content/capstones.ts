import intro from './capstones/intro.ts';
import cap1 from './capstones/cap1.ts';
import cap2 from './capstones/cap2.ts';
import cap3 from './capstones/cap3.ts';
import cap4 from './capstones/cap4.ts';
import cap5 from './capstones/cap5.ts';
import cap6 from './capstones/cap6.ts';

const parts = [intro, cap1, cap2, cap3, cap4, cap5, cap6];
type Part = (typeof parts)[number];
/** Every key that at least one part declares. */
type PartKey = Part extends infer P ? (P extends Part ? keyof P : never) : never;
/** The element type of the arrays the parts hold under key K. */
type PartItem<K extends PartKey> = Part extends infer P
  ? P extends Partial<Record<K, readonly (infer E)[]>>
    ? E
    : never
  : never;
// Not every part has every key, so the implementation reads the parts through the common optional shape;
// the overload gives each call the element type of the key it asks for.
function cat<K extends PartKey>(k: K): PartItem<K>[];
function cat(k: string): unknown[] {
  return parts.flatMap((p: Partial<Record<string, unknown[]>>) => p[k] || []);
}

export default {
  id: 'capstones',
  title: 'Capstone Projects',
  track: 'competition',
  requires: ['esp32', 'protocols'],
  tagline: 'Six integrative projects where you design, build, debug, analyse and secure a whole system on your own.',
  labsTitle: 'Capstones',
  intro: `These are not exercises with one right answer. Each capstone hands you a brief — requirements, a method, scaffolding, a test plan and a rubric — and asks you to pull the whole course together into a working, defensible system. You get the engineering milestones, the design questions worth arguing about, and the tests that decide whether you are done. You do not get a finished solution: the point is to prove you can produce one.

Work in order if you can. Capstone 1 integrates a device; 2 and 3 add real communication and real-time behaviour; 4 and 5 are the two halves of security — build the defences, then analyse something that lacks them; 6 is the final integrative project, modelled on the shape of MITRE eCTF work and explicitly not an official challenge. Nothing here was run on physical hardware; firmware is written against the vendor SDKs, every attack targets this course's own simulations or hardware you own, and every claim is something you verify, not something you take on trust.`,
  skills: cat('skills'),
  lessons: cat('lessons'),
  labs: cat('labs'),
  glossary: cat('glossary'),
  troubleshooting: cat('troubleshooting'),
  refs: cat('refs'),
};
