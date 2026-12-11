// Defense in Depth, part A: hardware security. Roots of trust, isolation between worlds, and the board as attack surface.
// Lesson files live in ./a/.
import { skills, glossary, troubleshooting, refs } from './a/meta.ts';
import l1 from './a/l1.ts';
import l2 from './a/l2.ts';
import l3 from './a/l3.ts';
import type { SectionPart } from '../part.ts';

export default { skills, lessons: [l1, l2, l3], labs: [], glossary, troubleshooting, refs } satisfies SectionPart;
