import p0 from './esp32/lessons.ts';
import p1 from './esp32/labs-a.ts';
import p2 from './esp32/labs-b.ts';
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
  id: 'esp32',
  title: 'ESP32 Development',
  track: 'programming',
  requires: ['mcu-architecture'],
  tagline: 'Lessons and ten build projects on the ESP32 with ESP-IDF, from one LED to a multi-peripheral device.',
  labsTitle: 'Projects',
  intro: `The ESP32 is this course’s first real board: cheap, well documented and capable enough to carry you through GPIO, timers, buses, radios and FreeRTOS. Lessons use ESP-IDF in C, and show the Arduino equivalent where that helps you read other people’s code. The projects are where the learning happens — build them on a real board if you possibly can.`,
  skills: cat('skills'),
  lessons: cat('lessons'),
  labs: cat('labs'),
  glossary: cat('glossary'),
  troubleshooting: cat('troubleshooting'),
  refs: cat('refs'),
};
export default section;
