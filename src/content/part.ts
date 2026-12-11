// The shape of a section part: a module that contributes some of a section's lists. A section index file
// (src/content/<id>.ts) concatenates its parts into one Section.
import type { Section } from '../core/types.ts';

export type SectionPart = Partial<
  Pick<Section, 'skills' | 'lessons' | 'labs' | 'glossary' | 'troubleshooting' | 'refs'>
>;
