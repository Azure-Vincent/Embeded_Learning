// Embedded C: the language as it meets the machine. Content lives in ./embedded-c/*.js.
import lessonsA from './embedded-c/lessons-a.ts';
import lessonsB from './embedded-c/lessons-b.ts';
import lessonsC from './embedded-c/lessons-c.ts';
import labs from './embedded-c/lab.ts';
import { intro, skills, glossary, troubleshooting, refs } from './embedded-c/meta.ts';
import type { Section } from '../core/types.ts';

const section: Section = {
  id: 'embedded-c',
  title: 'Embedded C',
  track: 'programming',
  requires: ['mcu-architecture'],
  tagline:
    `C the way you'll use it on a microcontroller: types, pointers, bits, registers, volatile, interrupts, and the habits that keep your firmware correct.`,
  intro,
  skills,
  lessons: [...lessonsA, ...lessonsB, ...lessonsC],
  labs,
  glossary,
  troubleshooting,
  refs,
};
export default section;
