import intro from './capstones/intro.ts';
import cap1 from './capstones/cap1.ts';
import cap2 from './capstones/cap2.ts';
import cap3 from './capstones/cap3.ts';
import cap4 from './capstones/cap4.ts';
import cap5 from './capstones/cap5.ts';
import cap6 from './capstones/cap6.ts';
import type { Section } from '../core/types.ts';
import type { SectionPart } from './part.ts';

const parts: SectionPart[] = [intro, cap1, cap2, cap3, cap4, cap5, cap6];
// Not every part has every list, so the implementation reads the parts through the common optional shape;
// the overload gives each call the list type of the key it asks for.
function cat<K extends keyof SectionPart>(k: K): NonNullable<SectionPart[K]>;
function cat(k: keyof SectionPart): unknown[] {
  return parts.flatMap((p: Partial<Record<keyof SectionPart, unknown[]>>) => p[k] || []);
}

const section: Section = {
  id: 'capstones',
  title: 'Capstone Projects',
  track: 'competition',
  requires: ['esp32', 'protocols'],
  tagline:
    'Six projects that pull the course together: in each one you design, build, debug, analyse and secure a whole system on your own.',
  labsTitle: 'Capstones',
  intro: `Up to now, most of what you've done had one right answer you could check against. The capstones don't. Each one hands you a brief (requirements, a method, scaffolding, a test plan and a rubric) and asks you to pull the whole course together into a working system that you can defend.

Here's what you get: the engineering milestones, the design questions worth arguing about, and the tests that decide whether you're done. What you don't get is a finished solution, because the point is to prove you can produce one.

Work through them in order if you can, since each builds on the last. Capstone 1 integrates a device. Capstones 2 and 3 add real communication and real-time behaviour. Capstones 4 and 5 are the two halves of security: first you build the defences, then you analyse something that lacks them. Capstone 6 is the final integrative project. It's modelled on the shape of MITRE eCTF work, and it is explicitly not an official challenge.

One thing to keep in mind throughout: nothing here was run on physical hardware. The firmware is written against the vendor SDKs, every attack targets this course's own simulations or hardware you own, and every claim is something you verify yourself. Don't take any of it on trust.`,
  skills: cat('skills'),
  lessons: cat('lessons'),
  labs: cat('labs'),
  glossary: cat('glossary'),
  troubleshooting: cat('troubleshooting'),
  refs: cat('refs'),
};
export default section;
