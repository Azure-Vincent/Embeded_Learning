import a from './rtos/part-a.ts';
import b from './rtos/part-b.ts';
import c from './rtos/part-c.ts';
import d from './rtos/part-d.ts';
import type { Section } from '../core/types.ts';
import type { SectionPart } from './part.ts';

const parts: SectionPart[] = [a, b, c, d];
// Not every part has every list, so the implementation reads the parts through the common optional shape;
// the overload gives each call the list type of the key it asks for.
function cat<K extends keyof SectionPart>(k: K): NonNullable<SectionPart[K]>;
function cat(k: keyof SectionPart): unknown[] {
  return parts.flatMap((p: Partial<Record<keyof SectionPart, unknown[]>>) => p[k] || []);
}

const section: Section = {
  id: 'rtos',
  title: 'Real-Time Systems',
  track: 'programming',
  requires: ['embedded-c', 'esp32'],
  tagline:
    'We go from a superloop to a multitasking design you can measure: scheduling, interrupts, shared state, and how you prove that deadlines are met.',
  intro: `A microcontroller has one processor (sometimes two) and many things to do, and some of those things can't wait. This section is about how you decide what runs when.

We start with what you can do with no operating system at all. Then we open up FreeRTOS, the kernel that ESP-IDF builds on, far enough that you can predict a schedule on paper, find a race condition by reading the code, and explain a deadlock from the order in which locks are taken.

The code examples are ESP-IDF flavoured FreeRTOS. They're written against the documentation and haven't been run on a board here. The simulators let you step through schedules and interleavings that are hard to catch on real hardware.`,
  skills: cat('skills'),
  lessons: cat('lessons'),
  labs: cat('labs'),
  glossary: cat('glossary'),
  troubleshooting: cat('troubleshooting'),
  refs: cat('refs'),
};
export default section;
