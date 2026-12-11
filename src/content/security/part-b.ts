// Embedded Security, second half: the catalogue of weakness classes, taught for recognition, prevention and test.
// Part files live in ./b/. Add an import here only after the file exists.
import { skills, glossary, troubleshooting, refs } from './b/meta.ts';
import l1 from './b/l1.ts';
import l2 from './b/l2.ts';
import l3 from './b/l3.ts';
import l4 from './b/l4.ts';
import l5 from './b/l5.ts';
import l6 from './b/l6.ts';
import l7 from './b/l7.ts';
import l8 from './b/l8.ts';
import lab from './b/lab.ts';
import type { SectionPart } from '../part.ts';

export default {
  skills,
  lessons: [l1, l2, l3, l4, l5, l6, l7, l8],
  labs: [lab],
  glossary,
  troubleshooting,
  refs,
} satisfies SectionPart;
