import p0 from './ectf/platforms.ts';
import p1 from './ectf/prep.ts';
import p2 from './ectf/scenarios.ts';
import type { Section } from '../core/types.ts';
import type { SectionPart } from './part.ts';

const parts: SectionPart[] = [p0, p1, p2];
// Not every part has every list, so the implementation reads the parts through the common optional shape;
// the overload gives each call the list type of the key it asks for.
function cat<K extends keyof SectionPart>(k: K): NonNullable<SectionPart[K]>;
function cat(k: keyof SectionPart): unknown[] {
  return parts.flatMap((p: Partial<Record<keyof SectionPart, unknown[]>>) => p[k] || []);
}

const section: Section = {
  id: 'ectf',
  title: 'eCTF Preparation',
  track: 'competition',
  requires: ['security', 'rtos'],
  tagline:
    'The hardware MITRE’s Embedded Capture the Flag has actually used, and the design-then-review workflow it rewards.',
  labsTitle: 'Practice scenarios',
  intro: `MITRE’s eCTF has changed hardware several times. This track names the year for every platform statement, works from MITRE’s public reference repositories and the manufacturers’ SDKs, and is explicit about what could not be verified. The practice scenarios are written for this course: they are modelled on the *shape* of eCTF work — a functional spec, security requirements, an insecure reference design, then a review that finds and fixes its weaknesses — and are not official MITRE challenges.`,
  skills: cat('skills'),
  lessons: cat('lessons'),
  labs: cat('labs'),
  glossary: cat('glossary'),
  troubleshooting: cat('troubleshooting'),
  refs: cat('refs'),
};
export default section;
