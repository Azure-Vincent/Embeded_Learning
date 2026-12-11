// Defense in Depth, part c: communication and network security.
// Lesson files live in ./c/. Add an import here only after the file exists.
import { skills, glossary, troubleshooting, refs } from './c/meta.ts';
import l1 from './c/l1.ts';
import l2 from './c/l2.ts';
import l3 from './c/l3.ts';
import l4 from './c/l4.ts';
import type { SectionPart } from '../part.ts';

export default { skills, lessons: [l1, l2, l3, l4], labs: [], glossary, troubleshooting, refs } satisfies SectionPart;
