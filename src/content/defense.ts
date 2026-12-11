import p0 from './defense/intro.ts';
import pa from './defense/part-a.ts';
import pb from './defense/part-b.ts';
import pc from './defense/part-c.ts';
import pd from './defense/part-d.ts';
import pe from './defense/part-e.ts';

const parts = [p0, pa, pb, pc, pd, pe];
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
