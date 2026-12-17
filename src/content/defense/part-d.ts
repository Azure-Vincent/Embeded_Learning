// Defense in Depth, part D: secure development and supply chain; threat modelling and defensive analysis.
import { skills, glossary, troubleshooting, refs } from './d/meta.ts';
import l1 from './d/l1.ts';
import l2 from './d/l2.ts';
import l3 from './d/l3.ts';
import l4 from './d/l4.ts';
import l5 from './d/l5.ts';
import type { SectionPart } from '../part.ts';

export default {
  skills,
  lessons: [l1, l2, l3, l4, l5],
  labs: [],
  glossary,
  troubleshooting,
  refs,
} satisfies SectionPart;
