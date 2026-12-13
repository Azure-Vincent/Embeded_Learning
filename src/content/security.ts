import p0 from './security/part-a.ts';
import p1 from './security/part-b.ts';
import type { Section } from '../core/types.ts';
import type { SectionPart } from './part.ts';

const parts: SectionPart[] = [p0, p1];
// Not every part has every list, so the implementation reads the parts through the common optional shape;
// the overload gives each call the list type of the key it asks for.
function cat<K extends keyof SectionPart>(k: K): NonNullable<SectionPart[K]>;
function cat(k: keyof SectionPart): unknown[] {
  return parts.flatMap((p: Partial<Record<keyof SectionPart, unknown[]>>) => p[k] || []);
}

const section: Section = {
  id: 'security',
  title: 'Embedded Security',
  track: 'security',
  requires: ['debugging', 'firmware-eng'],
  tagline: 'How embedded devices get attacked and how you defend them, from threat models to glitching.',
  intro: `We'll take every topic in this section through the same six questions: what it is, how it works in hardware or firmware, how an attacker uses it, how you detect it, how you defend against it, and how you verify that the defence works. Every attack you run here is against a simulated device in this app or against hardware you own. Attacking equipment you do not own or have written permission to test is illegal in most places, and it is not what this course is for.`,
  skills: cat('skills'),
  lessons: cat('lessons'),
  labs: cat('labs'),
  glossary: cat('glossary'),
  troubleshooting: cat('troubleshooting'),
  refs: cat('refs'),
};
export default section;
