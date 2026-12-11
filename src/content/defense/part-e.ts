// Defense in Depth, part e: monitoring, detection and incident response.
// Part files live in ./e/. Add an import here only after the file exists.
import { skills, glossary, troubleshooting, refs } from './e/meta.ts';
import l1 from './e/l1.ts';
import l2 from './e/l2.ts';
import l3 from './e/l3.ts';
import lab from './e/lab.ts';
import type { SectionPart } from '../part.ts';

export default { skills, lessons: [l1, l2, l3], labs: [lab], glossary, troubleshooting, refs } satisfies SectionPart;
