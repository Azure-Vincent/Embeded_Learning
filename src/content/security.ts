import p0 from './security/part-a.ts';
import p1 from './security/part-b.ts';

const parts = [p0, p1];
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
  id: 'security',
  title: 'Embedded Security',
  track: 'security',
  requires: ['debugging', 'firmware-eng'],
  tagline: 'How embedded devices are attacked and defended, from threat models to glitching.',
  intro: `Every topic here is taught the same way: what it is, how it works in hardware or firmware, how an attacker uses it, how you detect it, how you defend against it and how you verify the defence. Every attack runs against a simulated device in this app or against hardware you own. Attacking equipment you do not own or have written permission to test is illegal in most places and is not what this course is for.`,
  skills: cat('skills'),
  lessons: cat('lessons'),
  labs: cat('labs'),
  glossary: cat('glossary'),
  troubleshooting: cat('troubleshooting'),
  refs: cat('refs'),
};
