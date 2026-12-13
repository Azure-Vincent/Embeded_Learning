import p0 from './defense/intro.ts';
import pa from './defense/part-a.ts';
import pb from './defense/part-b.ts';
import pc from './defense/part-c.ts';
import pd from './defense/part-d.ts';
import pe from './defense/part-e.ts';
import type { Section } from '../core/types.ts';
import type { SectionPart } from './part.ts';

const parts: SectionPart[] = [p0, pa, pb, pc, pd, pe];
// Not every part has every list, so the implementation reads the parts through the common optional shape;
// the overload gives each call the list type of the key it asks for.
function cat<K extends keyof SectionPart>(k: K): NonNullable<SectionPart[K]>;
function cat(k: keyof SectionPart): unknown[] {
  return parts.flatMap((p: Partial<Record<keyof SectionPart, unknown[]>>) => p[k] || []);
}

const section: Section = {
  id: 'defense',
  title: 'Defense in Depth',
  track: 'security',
  requires: ['security', 'rtos'],
  tagline:
    'Roots of trust, operating systems, networks, the supply chain, and how you detect and respond to an attack.',
  intro: `In Embedded Security you learned the weaknesses and controls inside one firmware image. Here we widen the view to the whole device and its life in the field. That means the hardware it trusts, the operating system that keeps its parts separate, the links it talks over, the supply chain that produced it, and what you do when something goes wrong. I'll explain every attack technique far enough for you to recognise it and stop it, and you'll only ever practise against simulated devices or hardware you own.`,
  skills: cat('skills'),
  lessons: cat('lessons'),
  labs: cat('labs'),
  glossary: cat('glossary'),
  troubleshooting: cat('troubleshooting'),
  refs: cat('refs'),
};
export default section;
