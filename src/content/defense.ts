import p0 from './defense/intro.ts';
import pa from './defense/part-a.ts';
import pb from './defense/part-b.ts';
import pc from './defense/part-c.ts';
import pd from './defense/part-d.ts';
import pe from './defense/part-e.ts';

const parts = [p0, pa, pb, pc, pd, pe];
const cat = (k) => parts.flatMap((p) => p[k] || []);
export default {
  id: 'defense',
  title: 'Defense in Depth',
  track: 'security',
  requires: ['security', 'rtos'],
  tagline: 'Roots of trust, operating systems, networks, supply chain, detection and response.',
  intro: `Embedded Security taught the weaknesses and controls inside one firmware image. This section widens the view to the whole device and its life in the field: the hardware it trusts, the operating system that separates its parts, the links it talks over, the supply chain that produced it, and what you do when something goes wrong. Every attack technique is explained far enough to recognise and stop it, against simulated devices or hardware you own.`,
  skills: cat('skills'),
  lessons: cat('lessons'),
  labs: cat('labs'),
  glossary: cat('glossary'),
  troubleshooting: cat('troubleshooting'),
  refs: cat('refs'),
};
