// Defense in Depth, part B: embedded operating system security (RTOS isolation, embedded Linux hardening,
// kernel, drivers and privilege escalation prevention). Lesson files live in ./b/.
import { skills, glossary, troubleshooting, refs } from './b/meta.ts';
import l1 from './b/l1.ts';
import l2 from './b/l2.ts';
import l3 from './b/l3.ts';
import type { SectionPart } from '../part.ts';

export default { skills, lessons: [l1, l2, l3], labs: [], glossary, troubleshooting, refs } satisfies SectionPart;
