// Embedded C, part C: interrupt-safe programming, memory alignment, defensive C.
import { C, clab, code } from './util.ts';
import { writerLab, copyLab } from './labs-extra.ts';
import type { Lesson } from '../../core/types.ts';

/* ------------------------------------------------------------------ lesson 9 */
const isrSafe: Lesson = {
  id: 'ec-interrupt-safe',
  title: 'Interrupt-safe programming',
  minutes: 75,
  summary:
    'What goes wrong when an interrupt handler and your main program touch the same data, and the handful of patterns that make sharing it safe.',
  skills: ['ec-isr-shared-data', 'ec-ring-buffer'],
  blocks: [
    `## Why data shared with an interrupt needs protection

Interrupts are how a microcontroller receives bytes, counts pulses and keeps time. In each case the handler has to
pass its results to the rest of your program, so almost all firmware ends up with some data that both an interrupt
handler and the main program use. **Interrupt-safe programming** is the set of rules for that shared data.

Why does it need rules at all? Because a C statement is not one indivisible step. The compiler turns it into several
machine instructions, and an interrupt can arrive between any two of them. If you access shared data without
protection, it's sometimes updated wrongly, and whether that happens depends on timing.

Here's what that looks like in practice. Take a flow meter that produces one pulse per millilitre. A pin interrupt
adds each pulse to \`pending_ml\`, and the main loop takes pulses off that counter as it accounts for them. Short bench
tests give matching totals.

In a long test, the device reports less liquid than was actually delivered, by a small and different amount each run.
Yet each line of the source is correct when you read it on its own. To see where the pulses go, we need to look at
what the CPU does underneath the C.

## How an interrupt gets in between your instructions

### An interrupt handler is a function you did not call

When an enabled interrupt becomes pending, the CPU finishes the instruction it's executing, saves its state, and runs
the handler. The full name for the handler is the interrupt service routine, or **ISR**. When the handler returns,
the main program resumes at the next instruction, unaware that anything happened.

That last part is where the trouble starts. Anything the main program had copied into a CPU register *before* the
interrupt is still there afterwards, even if the ISR has changed the variable it was copied from. Main carries on
with a copy that's now out of date.

### Read-modify-write is not atomic

Take \`pending--;\` on a variable in memory. It looks like one step. On a load-store CPU such as Arm or RISC-V it
compiles to three: load the value into a register, subtract one, store the result back. Now put an interrupt in the
middle:`,
    {
      t: 'ascii',
      caption:
        'The main program decrements while the ISR increments. Main stores its stale copy last, so one of the two updates is lost.',
      text: `main:  LOAD   r0 <- pending        (r0 = 5)
                                              <-- interrupt here
ISR:          LOAD r1 <- pending   (r1 = 5)
ISR:          ADD  r1 <- r1 + 1    (r1 = 6)
ISR:          STORE pending <- r1  (pending = 6)
                                              <-- ISR returns
main:  SUB    r0 <- r0 - 1         (r0 = 4)   stale copy
main:  STORE  pending <- r0        (pending = 4)   should be 5: one pulse lost`,
    },
    `We need a word for an operation that can't be split like this. An operation is **atomic** if it cannot be observed
half-done. On the MCUs in this course, a single aligned load or store of a value no wider than the CPU's word is
atomic. A read-modify-write is not, because it's three instructions with gaps between them.

What you saw in the trace is a **race condition**: the result depends on timing. That's also why bugs like this
survive testing. The window is only a few instructions wide, and the interrupt has to land inside it.`,
    {
      t: 'check',
      questions: [
        {
          q: 'On a 32-bit Cortex-M, an ISR uses the same variable as each of these statements in main. Which statement needs no protection?',
          kind: 'code',
          choices: [
            {
              t: '`ready = 1;` on a `uint32_t` that only main writes',
              ok: true,
              why: 'That is a single aligned word store, which is atomic, and with main as the only writer no update can be lost. The ISR sees either the old value or 1.',
            },
            {
              t: '`count += 2;` on a `uint32_t` the ISR also changes',
              why: "This is a load, an add and a store. The ISR can run between the load and the store, and main's store then overwrites the ISR's change.",
            },
            {
              t: '`level--;` on a `uint16_t` that the ISR increments',
              why: 'A 16-bit value is loaded in one instruction, but the decrement is still a read-modify-write, and the increment can land between the read and the write.',
            },
            {
              t: '`total += s;` on a `uint64_t` the ISR also updates',
              why: 'On a 32-bit CPU this takes several loads and stores, and the ISR writes the same variable, so both a lost update and a torn value are possible.',
            },
          ],
        },
      ],
    },
    {
      t: 'widget',
      name: 'race-condition',
      props: { scenario: 'counter' },
      caption:
        'Interleave the load, modify and store steps by hand until you make an update disappear, then protect them and try again.',
    },
    `### Multi-word reads can be torn

So far the problem needed a write on both sides. Is a plain read safe, then? Only if the CPU can do it in one
instruction. When the value is wider than the CPU can load at once, even a read is unsafe. That covers a \`uint32_t\`
on an 8- or 16-bit MCU, a \`uint64_t\` on a 32-bit one, and any struct with several related fields.

In those cases the read takes several instructions, and if the ISR updates the value partway through, the reader
gets part of the old value and part of the new. That's called a **torn read**.

The model below plays the part of an 8-bit CPU reading a 16-bit tick counter one byte at a time, with the timer
interrupt arriving between the two byte reads:`,
    code(
      C`
#include <stdint.h>
#include <stdio.h>

static uint8_t tick_lo = 0xFF, tick_hi = 0x00;      /* a 16-bit counter holding 0x00FF */

static void timer_isr(void)                          /* increments the 16-bit counter   */
{
    tick_lo++;
    if (tick_lo == 0) {
        tick_hi++;
    }
}

int main(void)
{
    uint8_t lo = tick_lo;        /* main reads the low byte ...                 */
    timer_isr();                 /* ... the interrupt fires between the reads   */
    uint8_t hi = tick_hi;        /* ... then main reads the high byte           */

    uint16_t seen = (uint16_t)((hi << 8) | lo);
    printf("before=0x00FF after=0x0100 main saw=0x%04X\n", seen);
    return 0;
}
`,
      'host-tested',
      {
        caption:
          'Prints "before=0x00FF after=0x0100 main saw=0x01FF". Main read the old low byte (0xFF) and the new high byte (0x01), so it saw 0x01FF, a value that never existed and is nearly twice the true count. This is a model on a PC in which the "interrupt" is an ordinary function call placed at the worst moment.',
      },
    ),
    `## Making shared access safe

You now have two ways for shared data to go wrong: a lost update and a torn read. Both come from the ISR running in
the middle of a sequence. There are three standard ways to stop that, and we'll take them in turn.

### 1. Critical sections

The most direct fix is to stop the handler from running while you're in the middle of the sequence. Disable
interrupts, do the short operation, then restore them. A stretch of code protected this way is called a **critical
section**.

While interrupts are disabled (the usual word is **masked**), the handler cannot run, so the sequence is atomic with
respect to it. On Bench-MCU the calls are \`irq_disable()\` and \`irq_enable()\`.

Real code should **save and restore** the previous interrupt state instead of unconditionally re-enabling. The
reason is that your helper might be called from code that already has interrupts off, and that code expects them to
still be off when the helper returns:`,
    code(
      C`
#include <stdint.h>
#include "cmsis_compiler.h"      /* via the device header on a Cortex-M project */

static volatile uint32_t pending_ml;

uint32_t take_pending(void)
{
    uint32_t primask = __get_PRIMASK();   /* remember whether interrupts were enabled */
    __disable_irq();                      /* mask all configurable interrupts         */

    uint32_t n = pending_ml;              /* the protected sequence: keep it short    */
    pending_ml = 0;

    __set_PRIMASK(primask);               /* restore the previous state               */
    return n;
}
`,
      'reviewed',
      {
        caption:
          'This is the Cortex-M form, using the CMSIS-Core functions __get_PRIMASK, __disable_irq and __set_PRIMASK. It was not compiled here (it needs a CMSIS device header) and not run on hardware. Other architectures and RTOSes give you equivalents, such as portENTER_CRITICAL in FreeRTOS-based SDKs.',
      },
    ),
    {
      t: 'figure',
      caption:
        'Illustrative timing, not to scale: a request that arrives while interrupts are masked stays pending and is served as soon as the previous state is restored. The time it waits is the latency that the critical section adds.',
      svg: `<svg viewBox="0 0 680 232" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
<defs><marker id="ec5-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
<g fill="currentColor">
<text x="20" y="62">main</text>
<text x="20" y="125">request</text>
<text x="20" y="180">ISR</text>
</g>
<g fill="var(--muted)" text-anchor="middle" font-size="13">
<text x="300" y="30">save, mask</text>
<text x="450" y="30">restore</text>
</g>
<rect x="130" y="42" width="170" height="30" fill="none" stroke="currentColor"/>
<rect x="300" y="42" width="150" height="30" fill="var(--warn-soft)" stroke="var(--warn)"/>
<rect x="450" y="42" width="70" height="30" fill="none" stroke="var(--muted)" stroke-dasharray="4 4"/>
<rect x="520" y="42" width="140" height="30" fill="none" stroke="currentColor"/>
<text x="375" y="62" text-anchor="middle" fill="currentColor">masked</text>
<polyline points="130,132 340,132 340,110 455,110 455,132 660,132" fill="none" stroke="var(--sig2)" stroke-width="2"/>
<text x="397" y="102" text-anchor="middle" fill="currentColor" font-size="13">pending</text>
<rect x="455" y="160" width="65" height="30" fill="var(--surface)" stroke="var(--copper)" stroke-width="2"/>
<text x="487" y="180" text-anchor="middle" fill="currentColor">ISR</text>
<g stroke="var(--muted)" stroke-dasharray="3 3">
<line x1="340" y1="110" x2="340" y2="208"/>
<line x1="455" y1="110" x2="455" y2="208"/>
</g>
<line x1="344" y1="204" x2="451" y2="204" stroke="currentColor" stroke-width="1.5" marker-start="url(#ec5-arrow)" marker-end="url(#ec5-arrow)"/>
<text x="397" y="226" text-anchor="middle" fill="currentColor" font-size="13">added latency</text>
</svg>`,
    },
    `A critical section isn't free. Its price is **interrupt latency**: an event that occurs while interrupts are masked
has to wait until you unmask them. So keep critical sections to a few statements, and never call anything slow
inside one.

### 2. Make the access atomic by design

The second approach avoids the problem instead of guarding against it. You arrange the data so that no access can
be split in a harmful way:

- Use the hardware's set/clear registers instead of a read-modify-write (RMW) on shared registers, as you saw in the previous lesson.
- Share a single word-sized flag or counter that only **one side writes**. If the ISR is the only writer and main only reads a word-sized value, that read needs no critical section.
- For a multi-word value, read it twice and retry until both reads agree, or copy it inside a critical section.

### 3. A queue with one writer per index

The first two patterns handle a single value. What about a stream, such as received bytes that the ISR has to hand
to the main loop one after another? The standard answer is a **ring buffer** (also called a circular buffer).

A ring buffer is a fixed array with two indices. The producer writes at \`head\`, and the consumer reads at \`tail\`.
Both indices wrap to 0 when they reach the end of the array, which is what makes it a ring.`,
    {
      t: 'ascii',
      caption:
        'An 8-slot ring buffer holding three bytes. It is empty when head == tail. It counts as full when advancing head would make it equal to tail, so one slot always stays unused.',
      text: `index:    0     1     2     3     4     5     6     7
        +-----+-----+-----+-----+-----+-----+-----+-----+
data:   |     |     | 'a' | 'b' | 'c' |     |     |     |
        +-----+-----+-----+-----+-----+-----+-----+-----+
                      ^                 ^
                     tail              head
                 (consumer reads,   (producer writes,
                  then advances)     then advances)

count = (head - tail) mod 8        next(i) = (i + 1) mod 8`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'In the 8-slot ring buffer drawn above, `tail` is 2 and `head` is 5. How many more bytes can the producer add before it finds the buffer full?',
          kind: 'concept',
          choices: [
            {
              t: '4',
              ok: true,
              why: 'The buffer holds `(5 − 2) mod 8 = 3` bytes. One slot always stays unused, so the capacity is 7, and 7 − 3 = 4 more bytes fit.',
            },
            {
              t: '5',
              why: 'That counts every empty slot. Filling the last one would make `head` equal `tail`, which is how the buffer says empty.',
            },
            {
              t: '3',
              why: 'Three is the number of bytes already stored. The question asks how many more fit.',
            },
            {
              t: '7',
              why: 'Seven is the capacity of an empty buffer. Three of those slots are already in use.',
            },
          ],
        },
      ],
    },
    `With exactly **one producer and one consumer** (written **SPSC**, for single-producer, single-consumer), this
needs no critical section on a CPU where storing an index is atomic. Three things make that true:

- Only the producer ever writes \`head\`, and only the consumer ever writes \`tail\`. No variable has two writers, so no update can be lost.
- The producer writes the data byte **first** and publishes it by updating \`head\` **afterwards**, so the consumer never sees a slot that isn't filled yet.
- Each side reads the other's index once. If that value is stale, the buffer only looks slightly fuller or emptier than it really is, which is safe.

The indices must be \`volatile\`, since each side sees the other's index change underneath it.

This reasoning depends on the one-writer rule. With two producers (two ISRs, or an ISR and main both writing) it no
longer holds, and you need a critical section again. On multi-core chips such as the ESP32, lock-free sharing also
depends on memory ordering between cores, so use the RTOS queue primitives there.

## Rules for interrupt handlers`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Do the minimum in the ISR, the rest in main',
      md: `An ISR should capture what's urgent (read the data register, note the time, clear the flag), hand it to the main
program through a flag or a queue, and return. The processing belongs in the main loop or a task, for two reasons:

- While an ISR runs, interrupts of the same or lower priority wait. A long ISR makes every other response late.
- The main program can use functions that an ISR must not.

**Do not call from an ISR:** anything that blocks or waits (delays, polling loops for another peripheral), \`printf\` and
other buffered I/O, \`malloc\`/\`free\`, and in general any function that is not **reentrant**. The next paragraph
explains that word.`,
    },
    `A function is **reentrant** if it can be interrupted in the middle and safely called again before the first call
finishes. For that to work, it has to use only its arguments and locals: no static buffers, no shared hardware state
and no unprotected global data.

\`printf\` and \`malloc\` usually fail all three conditions. They keep internal buffers and free lists. If an ISR
enters them while the main program is halfway through updating those structures, the ISR corrupts them.

Some C library functions with hidden static state, such as \`strtok\` and \`rand\`, are non-reentrant too.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Forgetting to acknowledge the interrupt source',
      md: `Most peripherals keep their interrupt request asserted until the handler clears the status flag (often by writing a 1
to it, called write-1-to-clear) or reads the data register. If your handler returns without doing so, the interrupt
fires again immediately and the main program never runs.

The symptom is a device that appears frozen, while a debugger shows it's always inside the same handler.

There's an opposite mistake too: clearing *all* flags with \`|=\`. That discards events that arrived in the meantime.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Trying interrupt changes on a real board',
      md: `On hardware, interrupt bugs look like a board frozen inside a handler, or one that answers everything late because a
critical section is too long. If the board is driving something, its outputs stay in whatever state they were in when
the firmware stopped responding.

- Make interrupt changes on a development board with a debugger attached, so you can halt it and see which handler it is stuck in.
- Keep outputs that can move or heat something disconnected, or replaced by an LED, until the new code has run cleanly.
- Change one thing at a time (a new handler, a new critical section, a new priority) and test each before adding the next.
- Keep a known-good image that you can flash back if the board stops responding.`,
    },
    {
      t: 'predict',
      q: 'A 32-bit Cortex-M program shares `volatile uint32_t ms_ticks` between a timer ISR, which does `ms_ticks++`, and main, which only reads it with `uint32_t now = ms_ticks;`. Is a critical section needed around the read?',
      choices: [
        {
          t: 'No: one aligned 32-bit load is atomic here and main never writes it',
          ok: true,
          why: "Main gets either the old value or the new one, and both are valid. The ISR's increment can't be disturbed either, because nothing else writes the variable.",
        },
        {
          t: 'Yes: every access to a shared variable needs interrupts disabled',
          why: "The danger is in sequences that an interrupt can split. Think about how many instructions this read takes on a 32-bit CPU, and whether main ever writes the variable. If there's nothing to split and no competing write, masking interrupts only adds latency.",
        },
        {
          t: 'No, because `volatile` makes all accesses to the variable atomic',
          why: "`volatile` only forces each access to be performed. It says nothing about whether an access can be split. Whether this read is safe depends on the variable's size and on who writes it.",
        },
        {
          t: "Yes, because the ISR's `++` is a read-modify-write that main can interrupt",
          why: "It is a read-modify-write, but main can't interrupt an ISR, and main doesn't write the variable. The RMW would matter if main also modified it.",
        },
      ],
      reveal:
        'The answer rests on three conditions, and if you change any one of them it flips. A `uint64_t` counter, an 8-bit MCU, or main also writing the variable would each need protection.',
    },
    {
      t: 'worked',
      title: 'Reading a 16-bit tick count on an 8-bit CPU',
      problem:
        'Take the 8-bit model from earlier in this lesson: the counter is split into `volatile` bytes `tick_hi` and `tick_lo`, it holds `0x00FF`, and the timer ISR increments it. This routine is not allowed to mask interrupts, so it uses the read-twice pattern: read the high byte, the low byte, then the high byte again, and retry if the two high bytes differ. The interrupt fires once, right after the first read of `tick_lo`. Trace the routine.',
      code: C`
uint16_t read_ticks(void)
{
    uint8_t hi1, lo, hi2;
    do {
        hi1 = tick_hi;
        lo  = tick_lo;
        hi2 = tick_hi;
    } while (hi1 != hi2);
    return (uint16_t)((hi2 << 8) | lo);
}`,
      lang: 'c',
      steps: [
        {
          ask: 'What do `hi1` and `lo` hold after the first two reads?',
          md: '`hi1 = 0x00` and `lo = 0xFF`, the two halves of `0x00FF`.',
        },
        {
          ask: 'The ISR runs now. What does the counter become, and what does `hi2` read?',
          md: 'The low byte wraps from `0xFF` to `0x00` and carries into the high byte, so the counter is `0x0100` and `hi2 = 0x01`.',
        },
        {
          ask: 'What does the loop do next, and what does the second pass read?',
          md: '`hi1` (`0x00`) differs from `hi2` (`0x01`), so the loop runs again. With no interrupt this time it reads `hi1 = 0x01`, `lo = 0x00`, `hi2 = 0x01`.',
        },
        {
          ask: 'What does it return, and why can you trust that value?',
          md: "The high bytes now agree, so it returns `(0x01 << 8) | 0x00` = `0x0100`, the real count. If the high byte is the same before and after the low byte is read, no carry happened in between, so `lo` belongs with that high byte. The torn value `0x01FF` from the earlier model can't come out.",
        },
      ],
      takeaway:
        'Read-twice works when the other side is the only writer and the reader can afford to retry. If the reader also writes the value, or a retry is not acceptable, use a critical section.',
    },
    clab({
      title: 'Debug: pulses that go missing',
      prompt: `A timer interrupt stands in for the flow-meter pulse: each one adds to \`produced\` and \`pending\`. The main loop takes pulses off \`pending\` one at a time and counts them in \`handled\`. At the end \`produced - handled\` should be 0.

The decrement is written as three statements to match the load, modify and store instructions a compiler emits for \`pending--\`. Run it and look at \`lost\`: the pulses arrive while main is in the middle of a decrement. Then make the decrement safe with a critical section (\`irq_disable()\` / \`irq_enable()\`). Keep the critical section as short as you can.

Folding the three statements back into \`pending--\` fixes nothing: the simulator, like a real CPU, can take the interrupt between the load and the store inside that one statement. Try it and watch \`lost\` stay above 0.`,
      starter: C`
#include <stdint.h>
#include <stdio.h>

static volatile uint32_t pending;     /* pulses not yet accounted for */
static volatile uint32_t produced;    /* every pulse ever seen        */

static void timer_isr(void)
{
    TIM_STATUS = 1u;                  /* acknowledge (write 1 to clear) */
    produced++;
    pending++;
}

int main(void)
{
    uint32_t handled = 0;

    irq_attach(IRQ_TIMER, timer_isr);
    TIM_LOAD = 7;                     /* pulses arrive faster than main handles them */
    TIM_CTRL = 0x7u;                  /* ENABLE | AUTO_RELOAD | IRQ_EN */

    while (produced < 40) {
        if (pending > 0) {
            uint32_t tmp = pending;   /* load   */
            tmp = tmp - 1;            /* modify */
            pending = tmp;            /* store  */
            handled++;
        }
    }

    TIM_CTRL = 0;                     /* stop the pulses, then drain what is left */
    while (pending > 0) {
        pending = pending - 1;
        handled++;
    }

    printf("lost=%u\n", produced - handled);
    return 0;
}
`,
      solution: C`
#include <stdint.h>
#include <stdio.h>

static volatile uint32_t pending;     /* pulses not yet accounted for */
static volatile uint32_t produced;    /* every pulse ever seen        */

static void timer_isr(void)
{
    TIM_STATUS = 1u;                  /* acknowledge (write 1 to clear) */
    produced++;
    pending++;
}

int main(void)
{
    uint32_t handled = 0;

    irq_attach(IRQ_TIMER, timer_isr);
    TIM_LOAD = 7;                     /* pulses arrive faster than main handles them */
    TIM_CTRL = 0x7u;                  /* ENABLE | AUTO_RELOAD | IRQ_EN */

    while (produced < 40) {
        if (pending > 0) {
            irq_disable();
            uint32_t tmp = pending;   /* load   */
            tmp = tmp - 1;            /* modify */
            pending = tmp;            /* store  */
            irq_enable();
            handled++;
        }
    }

    TIM_CTRL = 0;                     /* stop the pulses, then drain what is left */
    while (pending > 0) {
        pending = pending - 1;
        handled++;
    }

    printf("lost=%u\n", produced - handled);
    return 0;
}
`,
      tests: [{ name: 'no pulse is lost', stdout: 'lost=0\n' }],
      hints: [
        'Suppose `pending` is 5 and the interrupt arrives right after `tmp = pending`. Follow `pending` and `tmp` through the ISR and the two remaining statements. What should `pending` be at the end, and what is it?',
        "A pulse is lost when the ISR runs after `tmp = pending` and before `pending = tmp`: the store puts back a value that does not include the ISR's increment.",
        'Those three statements must not be separated by the interrupt. Mask interrupts just before the load and unmask just after the store. `handled++` is a local of `main` that the ISR never touches, so it stays outside.',
      ],
      explain: `With interrupts masked for three statements, the timer's request simply waits and is served right after \`irq_enable()\`, so nothing is lost and the delay is tiny. \`volatile\` was present all along and did not help: it guarantees the accesses happen, not that they stay together. The decrement was spelled out only to make the window visible: the single statement \`pending--\` has the same three steps, on Bench-MCU and on real hardware, and needs the same critical section.`,
    }),
    clab({
      title: 'Write: a single-producer, single-consumer ring buffer',
      prompt: `Implement the two operations of an 8-slot ring buffer that holds at most 7 bytes.

- \`rb_put(rb, byte)\` (the producer, normally an ISR): if the buffer is full return \`false\` and store nothing. Otherwise write the byte at \`head\`, **then** advance \`head\`, and return \`true\`.
- \`rb_get(rb, &byte)\` (the consumer, normally main): if the buffer is empty return \`false\`. Otherwise read the byte at \`tail\`, advance \`tail\`, and return \`true\`.

\`RB_SIZE\` is a power of two, so an index wraps with \`& (RB_SIZE - 1)\`. \`rb_put\` must never write \`tail\` and \`rb_get\` must never write \`head\`.

\`main\` first tests the two functions on their own. In phase 2 it produces 200 bytes while a timer interrupt consumes them between the statements of your \`rb_put\`. Every byte must arrive, and none may be a stale one.`,
      starter: C`
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>

#define RB_SIZE 8u                      /* power of two; capacity is RB_SIZE - 1 */

typedef struct {
    uint8_t data[RB_SIZE];
    volatile uint32_t head;             /* written only by the producer */
    volatile uint32_t tail;             /* written only by the consumer */
} ring_t;

static bool rb_put(ring_t *rb, uint8_t byte)
{
    /* TODO */
    return false;
}

static bool rb_get(ring_t *rb, uint8_t *out)
{
    /* TODO */
    return false;
}

static ring_t rb;

static volatile uint32_t got;           /* phase 2: bytes the interrupt-side consumer received */
static volatile uint32_t wrong;         /* ... and how many of them were not the byte that was sent */

static void consumer_isr(void)          /* phase 2: the consumer runs as a timer interrupt */
{
    uint8_t c;
    TIM_STATUS = 1u;
    while (rb_get(&rb, &c)) {
        got++;
        if (c != 0x55u) wrong++;
    }
}

static void drain(int max)
{
    uint8_t c;
    while (max > 0 && rb_get(&rb, &c)) {
        putchar(c);
        max--;
    }
    putchar('\n');
}

int main(void)
{
    int accepted = 0;
    for (uint8_t c = 'a'; c <= 'j'; c++) {          /* ten bytes offered */
        if (rb_put(&rb, c)) accepted++;
    }
    printf("accepted %d\n", accepted);

    drain(3);

    accepted = 0;
    for (uint8_t c = 'W'; c <= 'Z'; c++) {          /* four more offered */
        if (rb_put(&rb, c)) accepted++;
    }
    printf("accepted %d\n", accepted);

    drain(100);

    uint8_t c = '?';
    printf("get on empty: %d %c\n", rb_get(&rb, &c), c);

    /* Phase 2: main produces 200 bytes of 0x55 while a timer interrupt consumes them. */
    irq_attach(IRQ_TIMER, consumer_isr);
    TIM_LOAD = 5;
    TIM_CTRL = 0x7u;                                /* ENABLE | AUTO_RELOAD | IRQ_EN */
    for (int i = 0; i < 200; i++) {
        while (!rb_put(&rb, 0x55u)) { }             /* full: wait for the consumer */
    }
    while (got < 200) { }                           /* let the consumer finish */
    TIM_CTRL = 0;
    printf("stream: got %u, wrong %u\n", got, wrong);
    return 0;
}
`,
      solution: C`
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>

#define RB_SIZE 8u                      /* power of two; capacity is RB_SIZE - 1 */

typedef struct {
    uint8_t data[RB_SIZE];
    volatile uint32_t head;             /* written only by the producer */
    volatile uint32_t tail;             /* written only by the consumer */
} ring_t;

static bool rb_put(ring_t *rb, uint8_t byte)
{
    uint32_t head = rb->head;
    uint32_t next = (head + 1u) & (RB_SIZE - 1u);
    if (next == rb->tail) {
        return false;                   /* full */
    }
    rb->data[head] = byte;              /* fill the slot first ...      */
    rb->head = next;                    /* ... then publish it          */
    return true;
}

static bool rb_get(ring_t *rb, uint8_t *out)
{
    uint32_t tail = rb->tail;
    if (tail == rb->head) {
        return false;                   /* empty */
    }
    *out = rb->data[tail];
    rb->tail = (tail + 1u) & (RB_SIZE - 1u);
    return true;
}

static ring_t rb;

static volatile uint32_t got;           /* phase 2: bytes the interrupt-side consumer received */
static volatile uint32_t wrong;         /* ... and how many of them were not the byte that was sent */

static void consumer_isr(void)          /* phase 2: the consumer runs as a timer interrupt */
{
    uint8_t c;
    TIM_STATUS = 1u;
    while (rb_get(&rb, &c)) {
        got++;
        if (c != 0x55u) wrong++;
    }
}

static void drain(int max)
{
    uint8_t c;
    while (max > 0 && rb_get(&rb, &c)) {
        putchar(c);
        max--;
    }
    putchar('\n');
}

int main(void)
{
    int accepted = 0;
    for (uint8_t c = 'a'; c <= 'j'; c++) {          /* ten bytes offered */
        if (rb_put(&rb, c)) accepted++;
    }
    printf("accepted %d\n", accepted);

    drain(3);

    accepted = 0;
    for (uint8_t c = 'W'; c <= 'Z'; c++) {          /* four more offered */
        if (rb_put(&rb, c)) accepted++;
    }
    printf("accepted %d\n", accepted);

    drain(100);

    uint8_t c = '?';
    printf("get on empty: %d %c\n", rb_get(&rb, &c), c);

    /* Phase 2: main produces 200 bytes of 0x55 while a timer interrupt consumes them. */
    irq_attach(IRQ_TIMER, consumer_isr);
    TIM_LOAD = 5;
    TIM_CTRL = 0x7u;                                /* ENABLE | AUTO_RELOAD | IRQ_EN */
    for (int i = 0; i < 200; i++) {
        while (!rb_put(&rb, 0x55u)) { }             /* full: wait for the consumer */
    }
    while (got < 200) { }                           /* let the consumer finish */
    TIM_CTRL = 0;
    printf("stream: got %u, wrong %u\n", got, wrong);
    return 0;
}
`,
      tests: [
        {
          name: 'fill, overflow, wrap-around and empty',
          stdout: 'accepted 7\nabc\naccepted 3\ndefgWXY\nget on empty: 0 ?\nstream: got 200, wrong 0\n',
        },
      ],
      hints: [
        'How do you tell an empty buffer from a full one if all you have is two indices? And in `rb_put`: at which statement does the consumer first become able to see the new slot?',
        'Empty is `head == tail`. Full is `((head + 1) & (RB_SIZE - 1)) == tail`.',
        'In `rb_put`: compute `next`, return `false` if it equals `tail`, otherwise store the byte at `data[head]` and only then assign `head = next`. In `rb_get`: if `tail == head` return `false`; otherwise copy `data[tail]` to `*out` and advance `tail` with the same wrap expression.',
      ],
      explain: `Seven of the ten bytes fit because one slot is kept empty to tell "full" from "empty". After three are read, three more fit, and the second batch wraps past the end of the array to index 0. The order inside \`rb_put\` is the whole safety argument: until \`head\` is updated, the consumer cannot see the slot, so it never reads a byte that has not been written. Each function reads its own index into a local once and writes it once. Phase 2 is the proof: swap the two statements in \`rb_put\` (advance \`head\`, then store) and the interrupt occasionally runs between them, reads the slot before it is filled, and \`wrong\` is no longer 0.`,
    }),
    clab({
      title: 'Modify: receive by interrupt instead of polling',
      prompt: `The ring buffer from the previous exercise is provided, and \`main\` already takes bytes out of it, converts lower-case letters to upper case and transmits them until it sees a newline. Nothing ever puts bytes *in*.

Add the missing half:

1. Write \`uart_rx_isr\`: read the received byte from \`UART_DATA\` (this also clears the request) and \`rb_put\` it. If the buffer is full, count the byte in \`dropped\`.
2. In \`main\`, attach the handler to \`IRQ_UART_RX\` and enable the UART with its receive interrupt (\`UART_CTRL\` bit 0 \`ENABLE\`, bit 1 \`RX_IRQ_EN\`).

The ISR must not transmit or print anything.

The second test sends a burst of 20 bytes while \`main\` is still busy starting up. The ring holds 15, so exactly 5 must be counted as dropped, and the line that arrives later must still get through.`,
      starter: C`
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>

#define RB_SIZE 16u

typedef struct {
    uint8_t data[RB_SIZE];
    volatile uint32_t head;
    volatile uint32_t tail;
} ring_t;

static ring_t rx_ring;
static volatile uint32_t dropped;

static bool rb_put(ring_t *rb, uint8_t byte)
{
    uint32_t head = rb->head;
    uint32_t next = (head + 1u) & (RB_SIZE - 1u);
    if (next == rb->tail) return false;
    rb->data[head] = byte;
    rb->head = next;
    return true;
}

static bool rb_get(ring_t *rb, uint8_t *out)
{
    uint32_t tail = rb->tail;
    if (tail == rb->head) return false;
    *out = rb->data[tail];
    rb->tail = (tail + 1u) & (RB_SIZE - 1u);
    return true;
}

static void uart_putc(uint8_t c)
{
    while ((UART_STATUS & UART_TX_READY) == 0) { }
    UART_DATA = c;
}

static void uart_rx_isr(void)
{
    /* TODO: move one received byte into rx_ring, or count it as dropped */
}

int main(void)
{
    /* TODO: attach the handler and enable the UART with its RX interrupt */
    UART_CTRL = 0x1u;

    /* Start-up work that takes a while. The sender does not wait for it. */
    for (volatile uint32_t i = 0; i < 300; i++) { }

    bool done = false;
    while (!done) {
        uint8_t c;
        if (rb_get(&rx_ring, &c)) {
            if (c >= 'a' && c <= 'z') {
                c = (uint8_t)(c - 'a' + 'A');
            }
            uart_putc(c);
            if (c == '\n') {
                done = true;
            }
        }
    }
    printf("dropped=%u\n", dropped);
    return 0;
}
`,
      solution: C`
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>

#define RB_SIZE 16u

typedef struct {
    uint8_t data[RB_SIZE];
    volatile uint32_t head;
    volatile uint32_t tail;
} ring_t;

static ring_t rx_ring;
static volatile uint32_t dropped;

static bool rb_put(ring_t *rb, uint8_t byte)
{
    uint32_t head = rb->head;
    uint32_t next = (head + 1u) & (RB_SIZE - 1u);
    if (next == rb->tail) return false;
    rb->data[head] = byte;
    rb->head = next;
    return true;
}

static bool rb_get(ring_t *rb, uint8_t *out)
{
    uint32_t tail = rb->tail;
    if (tail == rb->head) return false;
    *out = rb->data[tail];
    rb->tail = (tail + 1u) & (RB_SIZE - 1u);
    return true;
}

static void uart_putc(uint8_t c)
{
    while ((UART_STATUS & UART_TX_READY) == 0) { }
    UART_DATA = c;
}

static void uart_rx_isr(void)
{
    uint8_t byte = (uint8_t)UART_DATA;
    if (!rb_put(&rx_ring, byte)) {
        dropped++;
    }
}

int main(void)
{
    irq_attach(IRQ_UART_RX, uart_rx_isr);
    UART_CTRL = 0x3u;                   /* ENABLE | RX_IRQ_EN */

    /* Start-up work that takes a while. The sender does not wait for it. */
    for (volatile uint32_t i = 0; i < 300; i++) { }

    bool done = false;
    while (!done) {
        uint8_t c;
        if (rb_get(&rx_ring, &c)) {
            if (c >= 'a' && c <= 'z') {
                c = (uint8_t)(c - 'a' + 'A');
            }
            uart_putc(c);
            if (c == '\n') {
                done = true;
            }
        }
    }
    printf("dropped=%u\n", dropped);
    return 0;
}
`,
      tests: [
        {
          name: 'a line is received by interrupt and echoed in upper case',
          uartRx: 'bench mcu\n',
          uartTx: 'BENCH MCU\n',
          stdout: 'dropped=0\n',
        },
        {
          name: 'a 20-byte burst during start-up: 15 kept, 5 counted as dropped',
          uartRx: [
            [0, 'abcdefghijklmnopqrst'],
            [3000, 'done\n'],
          ],
          uartTx: 'ABCDEFGHIJKLMNODONE\n',
          stdout: 'dropped=5\n',
        },
      ],
      hints: [
        "Three things must all be true before a handler runs: it is attached, the peripheral's interrupt enable bit is set, and the request is pending. Which of them does the starter provide? And what makes the request go away again?",
        'The ISR is two statements: read `UART_DATA` into a local, then `rb_put` it (and increment `dropped` if that returns `false`).',
        "`irq_attach(IRQ_UART_RX, uart_rx_isr);` registers the handler. It only runs if the peripheral's interrupt enable bit is also set: `UART_CTRL = 0x3u;` sets both `ENABLE` and `RX_IRQ_EN`.",
      ],
      explain: `The ISR does the one urgent thing, emptying the receiver before the next byte arrives, and defers everything else. The slow part (waiting for \`TX_READY\`) happens in \`main\`, where being interrupted is harmless. The ISR is the only writer of \`head\` and \`main\` the only writer of \`tail\`, so no critical section is needed. Counting dropped bytes instead of silently discarding them gives you a number to check when sizing the buffer. The burst test shows why polling from the main loop is not an alternative: while \`main\` is busy, nobody empties the receiver. Here the interrupt moved 15 bytes to the ring and counted 5 it had no room for; a polling design would have left the bytes in the UART's own small FIFO and lost the overflow without any count.`,
    }),
    {
      t: 'worked',
      title: 'Sizing a receive ring buffer',
      problem:
        'A UART receives at 115 200 baud with 8 data bits, no parity and 1 stop bit, so each byte takes 10 bit times on the wire. The receive ISR puts each byte into a ring buffer like the one in this lesson: its size `RB_SIZE` is a power of two and its capacity is `RB_SIZE - 1`. Suppose the longest time the main loop can go without draining the ring is 5 ms. Choose `RB_SIZE` so that no byte is dropped when data arrives back to back.',
      steps: [
        {
          ask: 'How many bytes per second can arrive?',
          md: '115 200 bits per second ÷ 10 bits per byte = 11 520 bytes per second, which is one byte about every 86.8 µs.',
        },
        {
          ask: 'How many bytes can arrive while main is away?',
          md: '11 520 bytes/s × 0.005 s = 57.6, so up to 58 bytes can arrive before main drains the ring.',
        },
        {
          ask: 'Which `RB_SIZE` holds that many?',
          md: 'A size of 32 gives a capacity of 31, which is too small. A size of 64 gives 63, which holds 58 with 5 to spare.',
        },
        {
          ask: 'How do you check the choice on a running system?',
          md: 'Keep the `dropped` counter from the lab, run a long test at the full data rate, and read it afterwards. Any value above 0 means the 5 ms figure was wrong or the ring is too small. A margin of 5 bytes is thin, so if RAM allows, a size of 128 removes the doubt.',
        },
      ],
      takeaway:
        'Ring size = arrival rate × the longest gap before the consumer runs, rounded up to the next size the design allows. Then confirm it with a drop counter instead of assuming it.',
    },
    {
      t: 'exercise',
      prompt:
        'An ISR updates a `struct { int16_t x, y, z; }` accelerometer sample in a global variable. The main loop copies the struct with `sample_t s = latest;` and computes the vector magnitude. Occasionally the magnitude is implausible. Explain why, and give two different fixes.',
      hints: [
        'Start with the size. How many bytes is the struct, and can a 32-bit CPU copy that many with one instruction?',
        'Suppose the ISR runs in the middle of the copy. Which fields in `s` are from the old sample and which are from the new one?',
        'You have two kinds of fix to choose from: either prevent the ISR from running during the copy, or detect afterwards that it did and copy again.',
      ],
      solution:
        "The struct is 6 bytes, so the copy takes several load/store instructions. If an interrupt lands in the middle, you get, for example, the old `x` with the new `y` and `z`. That's a sample that was never measured, which is why the magnitude is sometimes implausible. Fix 1: put a critical section around the copy (mask interrupts, copy, restore). Fix 2: add a sequence counter that the ISR increments on every update. Main reads the counter, copies the struct, reads the counter again, and retries if it changed. A third option is a ring buffer of whole samples, where the ISR publishes each sample by advancing `head` only after all three fields are written.",
    },
    `## A harder case: the lock that the ISR cannot wait for

You might be tempted to protect shared data with a flag of your own instead of masking interrupts. Let's see why
that fails. Consider a shared log buffer protected like this: \`while (busy) {} busy = true; … busy = false;\`.

Suppose main takes the "lock" and is then interrupted by an ISR that also logs. The ISR finds \`busy\` set and waits
for it to clear. But main can only clear it after the ISR returns, and the ISR can only return after main clears it.
Each is waiting for the other. That's a **deadlock**, and here it leaves interrupts effectively blocked for ever.

The general rule is that an interrupt handler can never wait for the code it interrupted. The safe designs are the
ones in this lesson: mask the interrupt around main's access, or give the ISR its own queue that main drains. (The
flag "lock" also has a race in the test-then-set itself.)

The RTOS section extends this to tasks, where waiting *is* possible and brings its own problems.`,
    {
      t: 'check',
      questions: [
        {
          q: 'Main and a UART ISR both need to add lines to one shared log. Which design can neither deadlock nor lose a line?',
          kind: 'arch',
          choices: [
            {
              t: 'The ISR writes to its own queue, which main drains',
              ok: true,
              why: 'The ISR never waits for anything, and each index of the queue has a single writer. Main moves the queued lines into the log at its own pace.',
            },
            {
              t: 'Both take a `busy` flag and spin until it clears',
              why: 'If the ISR interrupts main while main holds the flag, the ISR spins for ever, because main cannot run again to clear it.',
            },
            {
              t: 'The ISR masks interrupts before writing the log',
              why: "Masking inside the ISR doesn't protect anything from main, which cannot run during the ISR anyway. Main's own writes stay exposed to the ISR.",
            },
            {
              t: 'Both write freely, since each line is a single call',
              why: "A call is many instructions. If the ISR runs in the middle of main's write, their updates to the log's index can interleave and one line is lost.",
            },
          ],
        },
      ],
    },
    {
      t: 'refs',
      items: [
        {
          title: 'Arm CMSIS-Core: core register access (__get_PRIMASK, __set_PRIMASK, __disable_irq)',
          url: 'https://arm-software.github.io/CMSIS_6/latest/Core/group__Core__Register__gr.html',
        },
        {
          title:
            'C11 draft N1570 §5.1.2.3 (program execution; volatile sig_atomic_t and asynchronous interruption), §7.14',
          url: 'https://www.open-std.org/jtc1/sc22/wg14/www/docs/n1570.pdf',
        },
        {
          title: 'SEI CERT C: SIG30-C and CON43-C (asynchronous handlers and data races)',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/SEI+CERT+C+Coding+Standard',
          note: 'these rules are written for signals and threads, but the reasoning carries over to ISRs',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'Main executes `flags |= 0x01;` and an ISR executes `flags |= 0x80;` on the same `volatile uint8_t`. What can go wrong?',
      kind: 'concept',
      choices: [
        {
          t: "If the ISR runs between main's load and store, its update is overwritten",
          ok: true,
          why: "Main loaded the byte into a CPU register before the ISR changed it. When main stores that register back, it writes the old value of bit 7 over the ISR's change.",
        },
        {
          t: 'Nothing: the two statements change different bits of the byte',
          why: "They change different bits of the *same byte*, and each statement rewrites the whole byte. There's no instruction here that writes one bit on its own.",
        },
        {
          t: 'Nothing: the variable is volatile, so each update is complete',
          why: "`volatile` forces the load and the store to happen. It doesn't stop an interrupt from arriving between them.",
        },
        {
          t: "The ISR's write is lost, but only if both run in the same millisecond",
          why: "The window is the few instructions between main's load and its store. That's far narrower than a millisecond, and a millisecond isn't the unit that decides anything here.",
        },
      ],
    },
    {
      q: 'Why should a critical-section helper restore the previous interrupt state instead of always enabling interrupts on exit?',
      kind: 'arch',
      choices: [
        {
          t: 'The caller may already have interrupts disabled, and enabling them would end its protection',
          ok: true,
          why: 'Nested use is common: a helper gets called from code that is already inside a critical section. If the helper enables interrupts unconditionally, it silently ends that outer critical section early.',
        },
        {
          t: 'Enabling interrupts takes much longer than writing back a saved register value',
          why: 'Both are a single short instruction, so speed has nothing to do with it. Think about what the helper should do when it is called with interrupts already off.',
        },
        {
          t: 'Interrupts cannot be re-enabled once disabled without a reset',
          why: 'Masking is fully reversible, and code masks and unmasks interrupts all the time. The only question is which state to return to.',
        },
        {
          t: 'Restoring the saved state also clears any pending interrupt flags',
          why: 'Nothing is cleared. Pending requests are kept, and they are served as soon as interrupts are unmasked.',
        },
      ],
    },
    {
      q: 'In a single-producer, single-consumer ring buffer, why must the producer store the data byte before it advances `head`?',
      kind: 'concept',
      choices: [
        {
          t: 'Advancing `head` is what shows the slot to the consumer, so it must already be filled',
          ok: true,
          why: "If `head` moved first, the consumer could run in between the two stores and read a byte that hasn't been written yet.",
        },
        {
          t: 'Because writing `head` first would overwrite the oldest byte in the buffer',
          why: 'Overwriting is prevented by the full check, which runs before either store. The order of the two stores affects something else: what the other side can see between them.',
        },
        {
          t: 'To keep the time spent inside the interrupt handler as short as possible',
          why: 'Both orders run the same two stores and take the same time. Only one of them is correct.',
        },
        {
          t: 'It makes no difference as long as both index variables are declared volatile',
          why: '`volatile` makes the compiler keep the order you wrote. If that order is wrong, `volatile` faithfully preserves the wrong order.',
        },
      ],
    },
    {
      q: 'Which of these is acceptable inside an interrupt handler?',
      kind: 'code',
      choices: [
        {
          t: 'Copying the data register into a ring buffer and clearing the flag',
          ok: true,
          why: "It's short, it takes a bounded amount of time, and it touches only data that was designed to be shared with the main program.",
        },
        {
          t: '`printf("got byte %02X\\n", b);` to log each byte as it arrives',
          why: '`printf` is slow and usually blocks on the output device. It also uses internal buffers, and the code you interrupted may be in the middle of updating them.',
        },
        {
          t: '`buf = malloc(len);` to get a buffer of exactly the size needed',
          why: "The code that was interrupted may have left the heap's free list half-updated, and the time an allocation takes is unbounded.",
        },
        {
          t: 'A loop that waits 10 ms for a sensor to finish its conversion and then reads it',
          why: 'For those 10 ms, everything of equal or lower priority is blocked, and many missed events can pile up.',
        },
      ],
    },
    {
      q: "A handler returns without clearing its peripheral's interrupt flag. What is the typical symptom?",
      kind: 'arch',
      choices: [
        {
          t: 'The handler is re-entered at once, endlessly; main stops making progress',
          ok: true,
          why: 'The request line is still asserted when the handler returns, so the CPU takes the same interrupt again straight away, and main never gets a turn.',
        },
        {
          t: 'The interrupt never fires again until the device is reset',
          why: "That's the symptom of the opposite problem, such as disabling the source and not re-enabling it. Here the request is still asserted, so think about what the CPU does with a request that never goes away.",
        },
        {
          t: 'The CPU is reset by the watchdog timer as soon as the first interrupt has occurred',
          why: "A watchdog reset may follow eventually if a watchdog is enabled, but that would be a consequence of the main loop starving. It isn't the direct effect, and it doesn't happen as soon as the first interrupt occurs.",
        },
        {
          t: 'The flag clears itself one clock cycle after the handler returns',
          why: 'Level-type status flags stay set until software acknowledges them in the way the datasheet specifies. They do not time out.',
        },
      ],
    },
    {
      q: 'On a 32-bit MCU, a `volatile uint64_t uptime_us` is incremented in a timer ISR and read in main. What is needed for a correct read?',
      kind: 'code',
      choices: [
        {
          t: 'A critical section around the read, or reading until two reads agree',
          ok: true,
          why: 'On a 32-bit MCU a 64-bit load is two 32-bit loads. The ISR can run between them and carry from the low word into the high word, so main ends up with halves from two different values.',
        },
        {
          t: 'Nothing, since main only reads the variable and never writes it',
          why: 'Being the read-only side is enough only when the read is a single instruction. Count the loads this read takes on a 32-bit CPU.',
        },
        {
          t: 'Declaring it `const volatile`, so that main cannot disturb it',
          why: "`const` would stop the ISR from updating the variable, and it does nothing about how many loads the read takes. Main disturbing the variable was never the problem, because main doesn't write it.",
        },
        {
          t: 'Compiling with -O0, so that the compiler reads all 64 bits in one step',
          why: "No optimisation level changes the width of the CPU's registers, so the read takes the same number of loads at every level.",
        },
      ],
    },
  ],
};

/* ------------------------------------------------------------------ lesson 10 */
const alignment: Lesson = {
  id: 'ec-alignment',
  title: 'Memory alignment',
  minutes: 80,
  summary:
    'Why types have alignment requirements, where struct padding comes from, what packed structs cost you, and how to move data to and from a wire format without relying on any of it.',
  skills: ['ec-alignment-padding', 'ec-serialize'],
  blocks: [
    `## Why the address of a value matters

Up to now you've been able to ignore where exactly in memory a variable lives. The compiler has been handling a rule
for you, and this lesson is about that rule. **Alignment** is the requirement that a value of a given type sits at an
address that is a multiple of some number, usually the type's size.

Compilers arrange variables and struct fields to satisfy alignment, and that's where the gaps in a struct, called
padding, come from. Most of the time you never notice.

It becomes your concern when your code reads multi-byte values out of byte buffers, as protocol parsers and storage
formats do. There the compiler isn't choosing the addresses any more: the data format is. And a misaligned access
works on some CPUs and faults on others, so the same source can run on one chip and fail on another.

Here's an example. This line reads a 32-bit sequence number that starts at byte 1 of a received packet:`,
    code(
      C`
uint32_t seq = *(uint32_t *)&packet[1];
`,
      'pseudo',
      {
        caption:
          'This line runs on the Cortex-M4 prototype. On the Cortex-M0+ production board the same line ends in a HardFault.',
      },
    ),
    `The source is the same on both boards. What differs is how each CPU treats a 4-byte load from an address that is
not a multiple of 4. To see why they differ, we first need to pin down what "aligned" means.

## What alignment is and where it comes from

An address is **aligned** for a type if it's a multiple of that type's **alignment requirement**. The exact numbers
are set by the **ABI** (application binary interface), the set of conventions a toolchain follows for a given CPU.
On the 32-bit ABIs used by Cortex-M and RISC-V32 toolchains, each basic type's alignment equals its size up to 4
bytes:

| Type | Size | Alignment (typical 32-bit MCU ABI) |
|---|---|---|
| \`uint8_t\`, \`char\` | 1 | 1 |
| \`uint16_t\` | 2 | 2 |
| \`uint32_t\`, pointers | 4 | 4 |
| \`uint64_t\` | 8 | 8 on Arm EABI (4 on some other ABIs) |

The requirement comes from hardware. Memory is accessed in word-sized pieces. A word that straddles two of those
pieces takes two bus accesses, plus extra logic to stitch the halves together.

CPU designers have to decide what to do when a program asks for such an access anyway. There are three answers in
use:

- **Do it anyway**, more slowly. x86 does this, and so do Armv7-M cores such as Cortex-M3/M4/M7 for ordinary single loads and stores.
- **Refuse**, by raising a fault. Armv6-M cores (Cortex-M0, M0+) do not support unaligned word or halfword access, and Armv7-M cores can be configured to trap it too. Some multi-register and exclusive-access instructions fault on any Cortex-M.
- **Depends on the implementation**. The RISC-V specification lets an implementation either support misaligned access or raise an address-misaligned exception.

That explains the two boards from the opening example: code with a misaligned access can work on your development
board and fault on the product.

The C language takes a stricter view than any of these CPUs. Merely converting a pointer to a type for which it is
not correctly aligned is already undefined behaviour (C11 §6.3.2.3 ¶7), before you dereference anything. That also
gives the optimiser licence to assume it never happens.

### Padding in structs

A struct has several fields with different alignments, and the compiler has to keep every one of them aligned. It
does that with three rules:

1. It places each field at the next offset that is a multiple of the field's alignment, inserting padding bytes before the field if needed.
2. It gives the struct the alignment of its most strictly aligned field.
3. It pads the end so the total size is a multiple of that alignment. Without this, the second element of an array of these structs would be misaligned.

Padding bytes have unspecified contents, and that has two consequences. Comparing structs with \`memcmp\` is
unreliable, because the padding bytes can differ even when every field matches. And sending a struct's raw bytes can
leak stale memory contents to the outside.

The next program shows the three rules at work on the same four fields, laid out three ways:`,
    code(
      C`
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

typedef struct {            /* declared in "natural" order      */
    uint8_t  id;
    uint32_t timestamp;
    uint8_t  flags;
    uint16_t value;
} loose_t;

typedef struct {            /* same fields, largest first       */
    uint32_t timestamp;
    uint16_t value;
    uint8_t  id;
    uint8_t  flags;
} tight_t;

typedef struct __attribute__((packed)) {   /* GCC/Clang extension: no padding */
    uint8_t  id;
    uint32_t timestamp;
    uint8_t  flags;
    uint16_t value;
} packed_t;

int main(void)
{
    printf("loose : size %zu, timestamp@%zu flags@%zu value@%zu\n", sizeof(loose_t),
           offsetof(loose_t, timestamp), offsetof(loose_t, flags), offsetof(loose_t, value));
    printf("tight : size %zu, value@%zu id@%zu flags@%zu\n", sizeof(tight_t),
           offsetof(tight_t, value), offsetof(tight_t, id), offsetof(tight_t, flags));
    printf("packed: size %zu, timestamp@%zu flags@%zu value@%zu\n", sizeof(packed_t),
           offsetof(packed_t, timestamp), offsetof(packed_t, flags), offsetof(packed_t, value));
    return 0;
}
`,
      'host-tested',
      {
        caption:
          'Prints "loose : size 12, timestamp@4 flags@8 value@10", "tight : size 8, value@4 id@6 flags@7", "packed: size 8, timestamp@1 flags@5 value@6". The same numbers apply on a 32-bit MCU. Each "@" number is the field\'s offset from the start of the struct.',
        explain: [
          {
            lines: '5-10',
            md: 'The compiler adds three padding bytes after `id` so that `timestamp` starts at offset 4, and one after `flags` so that `value` starts at an even offset. That makes 4 padding bytes out of 12: a third of the struct is padding.',
          },
          {
            lines: '12-17',
            md: 'If you order the fields from largest to smallest alignment, each one already lands on a suitable offset and no gaps are left. This costs you nothing at all, and an array of 1000 records shrinks by 4000 bytes.',
          },
          {
            lines: '19-24',
            md: 'Packing also gets the size down to 8 bytes, but it does so by placing `timestamp` at offset 1, which is a misaligned address.',
          },
        ],
      },
    ),
    {
      t: 'figure',
      caption:
        'Byte maps of loose_t and tight_t from the program above, one cell width per byte: the declared order leaves 4 padding bytes (dashed), and largest-first ordering leaves none.',
      svg: `<svg viewBox="0 0 700 200" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
<g fill="var(--muted)" text-anchor="middle" font-size="13">
<text x="80" y="30">0</text><text x="280" y="30">4</text><text x="480" y="30">8</text><text x="680" y="30">12</text>
<text x="80" y="112">0</text><text x="280" y="112">4</text><text x="480" y="112">8</text>
</g>
<g fill="currentColor">
<text x="10" y="60">loose_t</text>
<text x="10" y="142">tight_t</text>
</g>
<g fill="var(--muted)" font-size="13">
<text x="10" y="78">12 bytes</text>
<text x="10" y="160">8 bytes</text>
</g>
<g fill="var(--surface)" stroke="currentColor">
<rect x="80" y="40" width="50" height="40"/>
<rect x="280" y="40" width="200" height="40"/>
<rect x="480" y="40" width="50" height="40"/>
<rect x="580" y="40" width="100" height="40"/>
<rect x="80" y="122" width="200" height="40"/>
<rect x="280" y="122" width="100" height="40"/>
<rect x="380" y="122" width="50" height="40"/>
<rect x="430" y="122" width="50" height="40"/>
</g>
<g fill="none" stroke="var(--muted)" stroke-dasharray="5 4">
<rect x="130" y="40" width="150" height="40"/>
<rect x="530" y="40" width="50" height="40"/>
</g>
<g fill="currentColor" text-anchor="middle">
<text x="105" y="65">id</text>
<text x="380" y="65">timestamp</text>
<text x="505" y="65">flags</text>
<text x="630" y="65">value</text>
<text x="180" y="147">timestamp</text>
<text x="330" y="147">value</text>
<text x="405" y="147">id</text>
<text x="455" y="147">flags</text>
</g>
<g fill="var(--muted)" text-anchor="middle">
<text x="205" y="65">pad</text>
<text x="555" y="65">pad</text>
</g>
<text x="80" y="192" fill="var(--muted)">Dashed cells are padding: bytes that belong to no field.</text>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'On a 32-bit MCU, what is `sizeof(struct { uint8_t flag; uint16_t len; uint8_t kind; })`?',
          kind: 'code',
          choices: [
            {
              t: '6',
              ok: true,
              why: '`flag` is at 0, one padding byte puts `len` at offset 2, `kind` is at 4, and one trailing byte rounds the size up to a multiple of 2, the alignment of the struct.',
            },
            {
              t: '4',
              why: 'That is the sum of the field sizes. `len` needs an even offset, and the end needs padding as well.',
            },
            {
              t: '8',
              why: 'The struct takes the alignment of its strictest field, a `uint16_t`, so its size is rounded up to a multiple of 2, not of 4.',
            },
            {
              t: '5',
              why: 'That counts the padding before `len` but leaves out the trailing byte that keeps every element of an array aligned.',
            },
          ],
        },
      ],
    },
    {
      t: 'widget',
      name: 'struct-layout',
      props: {
        source: 'struct sample {\n  uint8_t  id;\n  uint32_t timestamp;\n  uint8_t  flags;\n  uint16_t value;\n};',
      },
      caption:
        'Reorder the fields until the padding is gone. Then switch on "packed" and compare the offsets with the ones you got by reordering.',
    },
    `## Packed structs: what they cost

The third struct in that program used \`__attribute__((packed))\`. It's a compiler extension, not standard C, and it
removes padding. People use it to describe on-disk and on-wire layouts, where the format has no gaps.

When you access a field **through the packed struct type**, the compiler knows the field may be misaligned and
generates safe code, byte by byte if the CPU requires it. That code is slower and larger than an aligned access, so
that's the first cost. The rest are traps:

- **Taking the address of a packed field** (\`uint32_t *p = &pkt.timestamp;\`) produces an ordinary pointer, and the compiler assumes an ordinary pointer is aligned. Dereferencing it elsewhere is a misaligned access again. GCC warns with \`-Waddress-of-packed-member\`.
- Packing fixes padding but **not byte order**. A packed struct still stores its fields in the CPU's own endianness.
- The attribute spelling and exact behaviour are compiler-specific.`,
    {
      t: 'check',
      questions: [
        {
          q: 'On a Cortex-M0+, a `packed_t p;` from the program above has `timestamp` at offset 1. Which line can fault?',
          kind: 'arch',
          choices: [
            {
              t: '`uint32_t *t = &p.timestamp; *t = 5;`',
              ok: true,
              why: '`t` is an ordinary `uint32_t *`, so the compiler emits a plain word store, and the address can be misaligned. Armv6-M cores such as the M0+ fault on that.',
            },
            {
              t: '`p.timestamp = 5;` written directly on the struct',
              why: 'Through the packed struct type, the compiler knows the field may be misaligned and generates code that works at any address, byte by byte if needed.',
            },
            {
              t: '`uint32_t v = p.timestamp;` read into a local',
              why: 'This is also an access through the packed type, so the compiler generates code that does not depend on the alignment.',
            },
            {
              t: '`uint8_t f = p.flags;` one byte at offset 5',
              why: 'A byte has alignment 1, so it can be read from any address.',
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Casting a byte buffer to a wider pointer',
      md: `\`*(uint32_t *)&buf[1]\`, \`(struct header *)rx_buf\`, and \`uint16_t *p = (uint16_t *)byte_ptr\` all tell the compiler
"this address is suitably aligned" when nothing guarantees it. Even when the buffer happens to start at an aligned
address, the field offset inside it may not be.

This is the single most common cause of alignment faults when code is ported from a Cortex-M4 to a Cortex-M0+ or a
RISC-V core.`,
    },
    `## The second reason the cast is wrong: strict aliasing

Suppose you make sure the address is aligned. Is the cast fine then? No. Even with an aligned address,
\`*(uint32_t *)&packet[4]\` is not valid C, and this time the reason has nothing to do with the CPU.

The standard says an object may be accessed only through an **lvalue** (an expression that names a piece of memory)
of **its own type**, allowing for \`const\`/\`volatile\` and for the signed/unsigned twin, or through a **character
type** (C11 §6.5 ¶7). This is the **effective type** rule, usually called **strict aliasing**. Two pointers
**alias** when they refer to the same memory, and the rule limits which types are allowed to.

Apply it to the example. \`packet\` is an array of \`uint8_t\`. Reading four of its elements as one \`uint32_t\` breaks
the rule and is undefined behaviour.

Why would the standard forbid something that looks harmless? The rule exists so the optimiser may assume that
pointers to *different* types never refer to the same memory. That lets it keep a value in a CPU register across a
store through an unrelated pointer, without reloading it. When the assumption is false, the generated code is wrong:`,
    code(
      C`
#include <stdint.h>
#include <stdio.h>

/* The compiler may assume that w and h never point into the same object:
   a uint32_t object is not allowed to be accessed through a uint16_t lvalue. */
static __attribute__((noinline)) uint32_t store_both(uint32_t *w, uint16_t *h)
{
    *w = 1;
    *h = 0;          /* "cannot" change *w, so ...                    */
    return *w;       /* ... the compiler may return the constant 1    */
}

int main(void)
{
    uint32_t word = 0;
    uint32_t r = store_both(&word, (uint16_t *)&word);   /* the cast breaks the rule */
    printf("returned %u, word is now %u\n", (unsigned)r, (unsigned)word);
    return 0;
}
`,
      'host-tested',
      {
        caption:
          'Compiled with gcc 13.3 on the x86-64 host, with no warning at -Wall -Wextra. At -O0 it prints "returned 0, word is now 0". At -O2 it prints "returned 1, word is now 0": the function returns a value that the variable does not hold. With -O2 -fno-strict-aliasing it prints "returned 0" again. The program has undefined behaviour, so neither output is "the right one", and other compilers and versions may differ.',
        explain: [
          {
            lines: '8-10',
            md: "At `-O2` GCC doesn't reload `*w` after the store through `h`. The two pointers have different types, so by the rule the store through `h` cannot have touched `*w`, and the function returns the constant 1.",
          },
          {
            lines: '16',
            md: 'Both pointers refer to `word`. The cast silences the type checker, but it does not make the access legal.',
          },
        ],
      },
    ),
    {
      t: 'check',
      questions: [
        {
          q: 'Which of these reads is allowed by the effective-type rule?',
          kind: 'code',
          choices: [
            {
              t: 'Reading `uint32_t w` through `(const uint8_t *)&w`',
              ok: true,
              why: "Character types may alias any object, so a byte pointer may inspect the bytes of a `uint32_t`. The bytes come out in the CPU's own order.",
            },
            {
              t: 'Reading `uint8_t b[4]` through `*(uint32_t *)b`',
              why: 'The character-type exception runs one way only. Bytes may inspect a `uint32_t`, but a `uint32_t` lvalue may not read an array declared as bytes.',
            },
            {
              t: 'Reading `uint32_t w` through `*(uint16_t *)&w`',
              why: '`uint16_t` is neither the type of the object nor a character type. That is the case the program above showed going wrong at `-O2`.',
            },
            {
              t: 'Reading `float f` through `*(uint32_t *)&f`',
              why: 'A `uint32_t` is not the type of a `float` object and not a character type. Reinterpreting a value needs a union or `memcpy`.',
            },
          ],
        },
      ],
    },
    `Here's a summary of what is and is not allowed:

| You want to… | Allowed? | Write |
|---|---|---|
| look at any object's bytes | **yes**: character types may alias anything | \`const uint8_t *b = (const uint8_t *)&obj;\` then \`b[i]\` |
| read a \`uint32_t\` out of a byte buffer | **no** through \`(uint32_t *)\` | shifts, or \`memcpy(&v, p, sizeof v)\` |
| reinterpret one value as another type | through a **union** object, in C | \`u.word = x; … u.bytes[0]\` |
| overlay a struct on a receive buffer | **no** (aliasing, alignment and padding all at once) | parse field by field |

Notice that the character-type exception runs in one direction only. You may use bytes to inspect a \`uint32_t\`, but
you may not use a \`uint32_t\` lvalue to read an array that was declared as bytes. (\`uint8_t\` is \`unsigned char\` on
every mainstream compiler, which is why byte-wise code is safe.)

Memory-mapped registers are a separate case. \`(volatile uint32_t *)0x40001000\` names hardware, not a declared C
object, and it's the accepted, implementation-specific way to reach that hardware.

You'll also meet projects that build with \`-fno-strict-aliasing\`, which makes GCC and Clang stop using the
assumption. Keep in mind that this is a property of the build and not of the code: a library compiled elsewhere, or a
different compiler, does not honour it. Code that uses \`memcpy\` or shifts is correct everywhere and compiles to the
same instructions.

## The portable way: serialise byte by byte

So the cast is out for two separate reasons, alignment and aliasing. What do you write instead?

Start by separating two things the cast was treating as one. The wire format is a sequence of bytes defined by the
protocol. The C struct is a convenient in-memory form defined by the compiler. Converting between the two is called
**serialising** (struct to bytes) and deserialising (bytes to struct), and you do it explicitly:`,
    code(
      C`
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

static void put_u32_be(uint8_t *out, uint32_t v)
{
    out[0] = (uint8_t)(v >> 24);
    out[1] = (uint8_t)(v >> 16);
    out[2] = (uint8_t)(v >> 8);
    out[3] = (uint8_t)v;
}

static uint32_t get_u32_be(const uint8_t *in)
{
    return ((uint32_t)in[0] << 24) | ((uint32_t)in[1] << 16) |
           ((uint32_t)in[2] << 8)  |  (uint32_t)in[3];
}

int main(void)
{
    uint8_t packet[8] = { 0 };
    put_u32_be(&packet[1], 0xCAFE1234u);          /* an odd offset is fine */

    for (size_t i = 0; i < sizeof(packet); i++) {
        printf("%02X ", packet[i]);
    }
    printf("\n%08X\n", (unsigned)get_u32_be(&packet[1]));
    return 0;
}
`,
      'host-tested',
      {
        caption:
          'Prints "00 CA FE 12 34 00 00 00" and "CAFE1234". The value was written at offset 1 of the packet and read back unchanged.',
        explain: [
          {
            lines: '5-11',
            md: 'The value goes out as four single-byte stores. A byte has alignment 1, so any address is legal. The shifts pick out the bytes in the order the protocol defines, which here is most significant first.',
          },
          {
            lines: '13-17',
            md: "Reading is four byte loads combined with shifts. There's no pointer cast, the result doesn't depend on the CPU's byte order, and no padding is involved.",
          },
        ],
      },
    ),
    `This is a few instructions longer than a cast, and it's correct on every CPU.

There's one other correct tool. When the data really is in the machine's own byte order and only the alignment is in
doubt, you can use \`memcpy(&value, &buf[1], sizeof value)\`. Compilers turn a small fixed-size \`memcpy\` into the
best instruction sequence the target allows.`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Reorder, pack, or serialise?',
      md: `Which of the three you use depends on where the data goes:

- Data that stays **inside** the program: order the fields largest-first and let the compiler pad. That's fast, portable and small.
- Data that **leaves** the program (wire, flash, another CPU): serialise field by field. You control the size, byte order and padding, and the format survives a change of compiler or MCU.
- \`packed\` structs: acceptable when a vendor SDK or an existing protocol stack already uses them and all parties share a compiler family and byte order. Never take the address of their fields.`,
    },
    {
      t: 'worked',
      title: 'Parsing a mixed-order header without a cast',
      problem:
        'A radio frame starts with a 7-byte header: `type` (1 byte), `len` (2 bytes, little-endian) and `addr` (4 bytes, big-endian). The receive buffer holds `rx_len = 7` bytes: `02 1C 00 20 00 01 80`. Extract the three fields in a way that works on any CPU, and decide what to check first.',
      steps: [
        {
          ask: 'What must you check before reading any field?',
          md: 'That the whole header arrived: `if (rx_len < 7) reject;`. Every read below uses indices 0 to 6, and this one check makes all of them valid.',
        },
        {
          ask: 'What is `type`?',
          md: '`rx[0]`, which is `0x02`. A single byte raises no alignment or byte-order question.',
        },
        {
          ask: 'What is `len`?',
          md: 'Little-endian means the first byte is the low byte: `(uint16_t)(rx[1] | ((uint16_t)rx[2] << 8))` = `0x001C` = 28.',
        },
        {
          ask: 'What is `addr`?',
          md: 'Big-endian means the first byte is the most significant: `((uint32_t)rx[3] << 24) | ((uint32_t)rx[4] << 16) | ((uint32_t)rx[5] << 8) | rx[6]` = `0x20000180`. The field starts at offset 3, so `*(uint32_t *)&rx[3]` would have been a misaligned load, and on a little-endian CPU it would also have produced the bytes in reverse order.',
        },
        {
          ask: 'Can you use `len` now?',
          md: 'Not yet. It is a claim made by the sender. Before it bounds a read of the payload, compare it with the number of bytes actually received after the header, as the defensive C lesson explains.',
        },
      ],
      takeaway:
        'For each field: confirm its bytes are there, then assemble it with shifts in the order the format defines. The same code works on a Cortex-M4, a Cortex-M0+ and a RISC-V core.',
    },
    {
      t: 'predict',
      q: 'On a 32-bit MCU, what is `sizeof(struct { uint16_t a; uint8_t b; })`?',
      choices: [
        {
          t: '4',
          ok: true,
          why: 'The fields need 3 bytes. The struct takes its alignment from the `uint16_t`, which is 2, so the size is rounded up to the next multiple of 2.',
        },
        {
          t: '3',
          why: "That's the sum of the field sizes. A struct's size must also be a multiple of its alignment, so that every element in an array of them stays aligned.",
        },
        {
          t: '8',
          why: "Padding rounds the size up to a multiple of the struct's own strictest field alignment, and the CPU word size doesn't come into it. Work out which field here has the strictest alignment.",
        },
        {
          t: '2',
          why: "A struct can't be smaller than its contents, and these fields total 3 bytes before any padding.",
        },
      ],
      reveal:
        "Trailing padding is easy to forget, because no field comes after it. It's why `sizeof` of a struct is not the offset of the last field plus its size.",
    },
    clab({
      title: 'Modify: shrink a struct without packing it',
      prompt: `A logger keeps 500 of these records in RAM. As declared, each takes 12 bytes. Reorder the fields (do not use \`packed\`, do not change any type) so that \`sizeof(log_entry_t)\` is 8.

The program must still print the same field values. Expected output:

\`size=8\`
\`7 100000 3 500\`
\`aligned=1\``,
      starter: C`
#include <stdint.h>
#include <stdio.h>

typedef struct {
    uint8_t  id;
    uint32_t timestamp;
    uint8_t  flags;
    uint16_t value;
} log_entry_t;

int main(void)
{
    log_entry_t e;
    e.id = 7;
    e.timestamp = 100000;
    e.flags = 3;
    e.value = 500;

    printf("size=%d\n", (int)sizeof(log_entry_t));
    printf("%d %u %d %d\n", e.id, e.timestamp, e.flags, e.value);
    printf("aligned=%d\n", ((uint8_t *)&e.timestamp - (uint8_t *)&e) % 4 == 0 &&
                           ((uint8_t *)&e.value - (uint8_t *)&e) % 2 == 0);
    return 0;
}
`,
      solution: C`
#include <stdint.h>
#include <stdio.h>

typedef struct {
    uint32_t timestamp;
    uint16_t value;
    uint8_t  id;
    uint8_t  flags;
} log_entry_t;

int main(void)
{
    log_entry_t e;
    e.id = 7;
    e.timestamp = 100000;
    e.flags = 3;
    e.value = 500;

    printf("size=%d\n", (int)sizeof(log_entry_t));
    printf("%d %u %d %d\n", e.id, e.timestamp, e.flags, e.value);
    printf("aligned=%d\n", ((uint8_t *)&e.timestamp - (uint8_t *)&e) % 4 == 0 &&
                           ((uint8_t *)&e.value - (uint8_t *)&e) % 2 == 0);
    return 0;
}
`,
      tests: [
        {
          name: 'eight bytes, same contents, every field still aligned',
          stdout: 'size=8\n7 100000 3 500\naligned=1\n',
        },
      ],
      hints: [
        'Write down the offset of every field in the original, and mark the bytes that belong to no field. Why did the compiler leave each gap?',
        'The original: `id` at byte 0, padding at 1 to 3, `timestamp` at 4 to 7, `flags` at 8, padding at 9, `value` at 10 and 11.',
        'Padding appears whenever a field with a larger alignment follows a smaller one. Order the fields from largest to smallest: the 4-byte field, then the 2-byte field, then the two single bytes.',
      ],
      explain: `Largest-first ordering puts every field on a multiple of its own size with no gaps: \`timestamp\` at bytes 0 to 3, \`value\` at 4 and 5, \`id\` at 6, \`flags\` at 7. Across 500 records that saves 2000 bytes of RAM, every access stays aligned and fast, and the code that uses the fields by name did not change.`,
    }),
    {
      t: 'callout',
      kind: 'safe',
      title: 'Reordering a struct whose bytes are already stored',
      md: `Reordering fields costs nothing for data that lives only in RAM. It is a different matter for data that already
exists in the old layout: records in flash, settings in EEPROM, packets that devices in the field still send. If any
of that was written as the struct's raw bytes, firmware with the new order reads every old record with its fields in
the wrong places, and it may act on those values.

- Before you reorder, find every place the struct's bytes are written out or read back: raw writes to flash, \`memcpy\` of the whole struct, sending \`&s\`.
- For stored and transmitted data, serialise field by field as shown earlier in this lesson, and include a version number so new firmware can recognise old records.
- Try the update on a development unit that holds real records in the old layout before you roll it out.`,
    },
    clab({
      title: 'Write: pack and unpack a reading for the wire',
      prompt: `A sensor reading is sent as exactly 7 bytes: \`id\` (1 byte), \`timestamp\` (4 bytes, big-endian), \`temp_centi\` (2 bytes, big-endian, two's complement).

- \`pack_reading(out, cap, r)\` writes the 7 bytes and returns 7, or returns 0 without writing if \`cap\` is less than 7.
- \`unpack_reading(in, len, r)\` fills \`*r\` from 7 bytes and returns \`true\`, or returns \`false\` if \`len\` is less than 7.

Do not cast the byte pointers to any other pointer type and do not \`memcpy\` the struct.`,
      starter: C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

typedef struct {
    uint8_t  id;
    uint32_t timestamp;
    int16_t  temp_centi;
} reading_t;

#define WIRE_SIZE 7

static size_t pack_reading(uint8_t *out, size_t cap, const reading_t *r)
{
    /* TODO */
    return 0;
}

static bool unpack_reading(const uint8_t *in, size_t len, reading_t *r)
{
    /* TODO */
    return false;
}

int main(void)
{
    reading_t r = { 0x2A, 0x01020304u, -2 };
    uint8_t wire[WIRE_SIZE] = { 0 };

    printf("too small: %d", (int)pack_reading(wire, 6, &r));
    printf(" (wire[0] still %02X)\n", wire[0]);

    size_t n = pack_reading(wire, sizeof(wire), &r);
    printf("packed %d:", (int)n);
    for (size_t i = 0; i < n; i++) {
        printf(" %02X", wire[i]);
    }
    printf("\n");

    reading_t back = { 0, 0, 0 };
    printf("short input: %d", unpack_reading(wire, 6, &back));
    printf(" (id still %d)\n", back.id);
    if (unpack_reading(wire, sizeof(wire), &back)) {
        printf("%d %u %d\n", back.id, back.timestamp, back.temp_centi);
    }
    printf("struct is %d bytes in memory\n", (int)sizeof(reading_t));
    return 0;
}
`,
      solution: C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

typedef struct {
    uint8_t  id;
    uint32_t timestamp;
    int16_t  temp_centi;
} reading_t;

#define WIRE_SIZE 7

static size_t pack_reading(uint8_t *out, size_t cap, const reading_t *r)
{
    if (cap < WIRE_SIZE) {
        return 0;
    }
    uint16_t t = (uint16_t)r->temp_centi;
    out[0] = r->id;
    out[1] = (uint8_t)(r->timestamp >> 24);
    out[2] = (uint8_t)(r->timestamp >> 16);
    out[3] = (uint8_t)(r->timestamp >> 8);
    out[4] = (uint8_t)r->timestamp;
    out[5] = (uint8_t)(t >> 8);
    out[6] = (uint8_t)t;
    return WIRE_SIZE;
}

static bool unpack_reading(const uint8_t *in, size_t len, reading_t *r)
{
    if (len < WIRE_SIZE) {
        return false;
    }
    r->id = in[0];
    r->timestamp = ((uint32_t)in[1] << 24) | ((uint32_t)in[2] << 16) |
                   ((uint32_t)in[3] << 8)  |  (uint32_t)in[4];
    r->temp_centi = (int16_t)(uint16_t)(((uint16_t)in[5] << 8) | in[6]);
    return true;
}

int main(void)
{
    reading_t r = { 0x2A, 0x01020304u, -2 };
    uint8_t wire[WIRE_SIZE] = { 0 };

    printf("too small: %d", (int)pack_reading(wire, 6, &r));
    printf(" (wire[0] still %02X)\n", wire[0]);

    size_t n = pack_reading(wire, sizeof(wire), &r);
    printf("packed %d:", (int)n);
    for (size_t i = 0; i < n; i++) {
        printf(" %02X", wire[i]);
    }
    printf("\n");

    reading_t back = { 0, 0, 0 };
    printf("short input: %d", unpack_reading(wire, 6, &back));
    printf(" (id still %d)\n", back.id);
    if (unpack_reading(wire, sizeof(wire), &back)) {
        printf("%d %u %d\n", back.id, back.timestamp, back.temp_centi);
    }
    printf("struct is %d bytes in memory\n", (int)sizeof(reading_t));
    return 0;
}
`,
      tests: [
        {
          name: 'seven wire bytes, round trip, short buffers rejected',
          stdout:
            'too small: 0 (wire[0] still 00)\npacked 7: 2A 01 02 03 04 FF FE\nshort input: 0 (id still 0)\n42 16909060 -2\nstruct is 12 bytes in memory\n',
        },
      ],
      hints: [
        'Two questions before any code: what must each function check before it touches a single byte, and which byte of a big-endian field goes first on the wire?',
        'Check the size first in both functions, before any store. A serialiser that writes into a too-small buffer is a buffer overflow.',
        'Big-endian means most significant byte first: `out[1] = (uint8_t)(r->timestamp >> 24);` and so on down to a shift of 0. For the signed field, convert to `uint16_t` before shifting when packing, and assemble a `uint16_t` then cast to `int16_t` when unpacking.',
      ],
      explain: `The in-memory struct is 12 bytes with padding and little-endian fields; the wire form is 7 bytes, big-endian, no padding. The two functions are the only place that knows both. −2 is \`0xFFFE\` in 16-bit two's complement, so the last two bytes are \`FF FE\`. Converting the signed value to unsigned before shifting avoids shifting a negative number, and the cast back relies on GCC's documented conversion behaviour.`,
    }),
    writerLab,
    {
      t: 'exercise',
      prompt:
        'A `struct { uint8_t type; uint64_t serial; uint16_t crc; }` is compiled for 32-bit Arm (EABI), where `uint64_t` has alignment 8. Give the offset of each field and the total size.',
      hints: [
        'Place the fields one at a time. `type` goes at offset 0. `serial` must start at a multiple of 8, so where is the next one?',
        '`crc` follows directly after `serial`. Work out its offset and check whether it is a multiple of 2.',
        'The whole struct takes the alignment of `serial`. Find where `crc` ends, then round the size up to a multiple of 8.',
      ],
      solution:
        '`type` goes at offset 0. Then come seven padding bytes, so that `serial` can start at 8 and occupy bytes 8 to 15. `crc` follows at 16 to 17, which is already a multiple of 2. Six trailing padding bytes round the size up to a multiple of 8, for a total of 24. Of those 24 bytes, 13 are padding. If you reorder the fields as `serial, crc, type`, the contents are 8 + 2 + 1 = 11 bytes, rounded up to 16.',
      answer: { type: 'number', value: 24, tol: 0, unit: 'bytes' },
    },
    `## A harder case: a fault that depends on the link order

Here's a case that shows how an alignment bug can hide. A DMA or radio driver receives packets into
\`static uint8_t rx_buf[64];\`, and the parser casts \`rx_buf + 4\` to a \`uint32_t *\`. This can work for months.

Then someone adds an unrelated one-byte global variable. If the linker now places \`rx_buf\` at an address that isn't a multiple of 4, the
product starts faulting, in code that nobody changed.

The explanation is in the buffer's type. A \`uint8_t\` array has alignment 1, so the linker may put it anywhere. The
earlier success was luck.

This is why alignment bugs are worth removing at the source level and not by experiment. Use byte-wise access or
\`memcpy\`. Sometimes a buffer truly must be word-aligned for hardware reasons (some DMA controllers require it, so
check the peripheral's documentation). In that case, state it with \`_Alignas(4)\` or the compiler's \`aligned\`
attribute, so that the requirement is in the code and enforced by the toolchain.`,
    {
      t: 'worked',
      title: 'Checking a cast address after a link-order change',
      problem:
        'After a new global variable was added, the linker map shows `static uint8_t rx_buf[64]` at `0x2000_0105` (an example address). The parser still reads `*(uint32_t *)(rx_buf + 4)`. Work out whether that load is aligned, and choose a fix that does not depend on where the linker puts the buffer.',
      steps: [
        {
          ask: 'Which address does the load use?',
          md: '`0x2000_0105` + 4 = `0x2000_0109`.',
        },
        {
          ask: 'Is that address aligned for a 4-byte load?',
          md: '`0x109` mod 4 = 1, so it is not a multiple of 4. On an Armv6-M core such as the Cortex-M0+ the load faults. Before the new variable was added, the buffer happened to start on a multiple of 4.',
        },
        {
          ask: 'Would adding `_Alignas(4)` to `rx_buf` be enough?',
          md: 'It would make `rx_buf + 4` aligned again, so the fault would go away. But the read is still a `uint32_t` access to an array declared as bytes, which the effective-type rule forbids, so the optimiser may still mis-order it.',
        },
        {
          ask: 'Which fix is correct wherever the buffer lands?',
          md: "Read the bytes as bytes: `uint32_t v; memcpy(&v, rx_buf + 4, sizeof v);` when the data is in the CPU's own byte order, or shifts when the format defines the order. Keep `_Alignas(4)` only if the hardware needs it, for example a DMA controller whose documentation asks for it.",
        },
      ],
      takeaway:
        'When a fault appears after an unrelated change, compute the address and its remainder before changing code. A non-zero remainder for a 4-byte access points to an alignment bug, and the fix belongs in the access, not in the link order.',
    },
    {
      t: 'refs',
      items: [
        {
          title:
            'C11 draft N1570 §6.2.8 (alignment of objects), §6.3.2.3 ¶7 (pointer conversion and alignment), §6.5 ¶6–7 (effective type and permitted aliasing), §6.7.5 (_Alignas)',
          url: 'https://www.open-std.org/jtc1/sc22/wg14/www/docs/n1570.pdf',
        },
        {
          title: 'GCC manual: common type attributes (packed, aligned)',
          url: 'https://gcc.gnu.org/onlinedocs/gcc/Common-Type-Attributes.html',
        },
        {
          title: 'GCC manual: warning options (-Waddress-of-packed-member, -Wcast-align, -Wpadded)',
          url: 'https://gcc.gnu.org/onlinedocs/gcc/Warning-Options.html',
        },
        {
          title: 'Arm: Armv6-M Architecture Reference Manual (alignment behaviour) ',
          url: 'https://developer.arm.com/documentation/ddi0419/latest/',
          note: 'see the section on alignment support, which says that unaligned accesses generate a fault',
        },
        {
          title: 'SEI CERT C: EXP36-C. Do not cast pointers into more strictly aligned pointer types',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/EXP36-C.+Do+not+cast+pointers+into+more+strictly+aligned+pointer+types',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'Code that executes `*(uint32_t *)(buf + 1)` works on a Cortex-M4 and HardFaults on a Cortex-M0+. Why?',
      kind: 'arch',
      choices: [
        {
          t: 'Armv6-M (M0+) faults on an unaligned word access, while the M4 performs it',
          ok: true,
          why: "`buf + 1` is not a multiple of 4. One core completes the access anyway, in several bus cycles. The other doesn't support it and raises a fault.",
        },
        {
          t: 'The M0+ has less RAM, so the address is outside its memory',
          why: 'The address is inside the same buffer on both boards, so it is valid memory on both. Look at the address itself and what kind of load is being done from it.',
        },
        {
          t: 'The M0+ is big-endian, so the four bytes are read in the wrong order',
          why: 'Both cores are normally little-endian. And a byte-order difference would give you a wrong value, where the symptom here is a fault.',
        },
        {
          t: 'The compiler for the M0+ has a bug in its load instruction',
          why: 'The compiler emitted the word load that the source asked for. The cast made a promise to the compiler that the source did not keep.',
        },
      ],
    },
    {
      q: 'A parser holds `uint8_t rx[64]`, and `rx + 4` is known to be 4-byte aligned. It reads a counter with `uint32_t n = *(uint32_t *)(rx + 4);`. The value is right at -O0 and occasionally stale at -O2. Which change makes the read correct on every compiler?',
      kind: 'code',
      choices: [
        {
          t: '`uint32_t n; memcpy(&n, rx + 4, sizeof n);` (or assemble it with shifts)',
          ok: true,
          why: '`memcpy` reads the bytes as bytes, which is allowed for any object, and compilers reduce a fixed 4-byte copy to a single load where the target permits. The original code read a `uint8_t` array through a `uint32_t` lvalue. The effective-type rule forbids that, so the optimiser was free to reorder the read against the byte stores, which is where the stale value came from.',
        },
        {
          t: 'Declare the buffer `volatile uint8_t rx[64]` so that every access is really performed',
          why: '`volatile` governs accesses made through a volatile-qualified lvalue. The cast discards the qualifier, and the object is still an array of bytes being read as a `uint32_t`.',
        },
        {
          t: 'Add `__attribute__((aligned(4)))` to `rx`, because the fault is an alignment problem',
          why: 'The question says the address was already aligned, and nothing faulted. The trouble is the *type* through which the bytes are read, and moving the buffer does not change that.',
        },
        {
          t: 'Cast through `void *` first: `*(uint32_t *)(void *)(rx + 4)`',
          why: 'The extra cast only silences a warning. The access itself is unchanged: it is still a `uint32_t` read of memory declared as `uint8_t`.',
        },
      ],
    },
    {
      q: 'What does `__attribute__((packed))` change, and what does it leave unchanged?',
      kind: 'concept',
      choices: [
        {
          t: 'It removes padding; byte order is unchanged and fields may be misaligned',
          ok: true,
          why: "Packing is only about the gaps in the layout. Endianness is untouched. Alignment becomes the compiler's problem when you access a field directly, and your problem when you access it through a pointer.",
        },
        {
          t: 'It removes padding and converts the fields to network byte order for the wire',
          why: 'No attribute changes byte order. Packed fields are stored exactly as the CPU would store them anywhere else.',
        },
        {
          t: 'It only reorders the fields so that the least padding is needed',
          why: 'The compiler never reorders struct fields, with or without this attribute. The fields stay in the order you declared them.',
        },
        {
          t: 'It makes accesses to the struct faster',
          why: 'Access to a misaligned field is slower, because on cores that require alignment the compiler has to assemble the field from bytes.',
        },
      ],
    },
    {
      q: 'Why is `memcmp(&a, &b, sizeof a) == 0` an unreliable way to compare two structs for equality?',
      kind: 'security',
      choices: [
        {
          t: 'Padding bytes have unspecified contents and may differ even when all fields are equal',
          ok: true,
          why: "Assigning to the fields doesn't write the padding, so the padding holds whatever was in memory before. `memcmp` compares those bytes along with the fields.",
        },
        {
          t: '`memcmp` stops at the first zero byte, so it may not compare every field',
          why: "That's how string functions such as `strcmp` behave. `memcmp` compares exactly the number of bytes you ask for, zeros included.",
        },
        {
          t: '`sizeof` of a struct excludes its padding, so trailing fields are not compared',
          why: '`sizeof` includes both internal and trailing padding, so every field is inside the compared range. Think about what else is inside that range.',
        },
        {
          t: 'A struct cannot be passed to a function that takes `void *` without a cast',
          why: 'A pointer to any object converts to `void *` without a cast, so the call is valid. The problem is with its result.',
        },
      ],
    },
    {
      q: 'Which is the most portable way to read a little-endian `uint16_t` stored at an arbitrary offset in a byte buffer?',
      kind: 'code',
      choices: [
        {
          t: '`(uint16_t)(p[0] | (p[1] << 8))`',
          ok: true,
          why: "This is two byte loads and a shift. Byte loads have no alignment requirement, and the shift fixes the byte order in the source, so the result doesn't depend on the CPU's byte order.",
        },
        {
          t: '`*(uint16_t *)p`',
          why: 'This assumes that `p` is 2-byte aligned and that the CPU is little-endian. Neither is guaranteed for an arbitrary offset on an arbitrary CPU.',
        },
        {
          t: '`(uint16_t)(p[0] << 8 | p[1])`',
          why: 'This assembles the bytes in big-endian order: the first byte in the buffer becomes the high byte of the result.',
        },
        {
          t: '`((union { uint8_t b[2]; uint16_t w; } *)p)->w`',
          why: 'Casting to a union pointer makes the same alignment and byte-order assumptions as casting to a `uint16_t` pointer directly.',
        },
      ],
    },
    {
      q: 'A struct has fields `uint8_t a; uint32_t b; uint8_t c; uint8_t d;` (12 bytes). Which order gives the smallest size without packing?',
      kind: 'code',
      choices: [
        {
          t: '`uint32_t b; uint8_t a; uint8_t c; uint8_t d;` — 8 bytes',
          ok: true,
          why: 'The fields take 4 + 1 + 1 + 1 = 7 bytes with no gaps between them, and the size is then rounded up to a multiple of the struct alignment, which is 4.',
        },
        {
          t: '`uint8_t a; uint8_t c; uint32_t b; uint8_t d;` — 7 bytes',
          why: 'After two single bytes, the 4-byte field still needs two padding bytes in front of it, and trailing padding follows `d`. That comes to 12 bytes again.',
        },
        {
          t: 'Any order gives 7 bytes; the compiler reorders fields itself',
          why: 'C compilers must keep the fields in the order you declared them. The size also has to be a multiple of 4 here, and 7 is not.',
        },
        {
          t: 'No order is smaller than 12 bytes',
          why: 'The 12 bytes include an internal gap, and a gap depends on which field follows which. Try placing the three single bytes next to each other.',
        },
      ],
    },
  ],
};

/* ------------------------------------------------------------------ lesson 11 */
const defensive: Lesson = {
  id: 'ec-defensive-c',
  title: 'Defensive C',
  minutes: 80,
  summary:
    'Four habits for data you do not control: give every copy a bound, check every length that comes from outside, look at every return value, and do size arithmetic so that it cannot wrap.',
  skills: ['ec-bounded-copy', 'ec-validate-lengths'],
  blocks: [
    `## Why C code must check its own inputs

Much of what your firmware handles is data the program doesn't control: packets, commands, files and values from
other devices. **Defensive C** is a set of coding habits for handling that data.

C needs these habits for three reasons. The language has no bounds checks, its library functions trust the sizes
they're given, and nothing forces a caller to look at an error return. If you leave the habits out, you get memory
corruption, and the vulnerabilities covered in the security section.

Let's look at how little it takes. A configuration command lets a user set a device name, and the handler copies the
name into a field of a settings struct with \`strcpy(settings.name, received_name);\`. The field is 16 bytes. Next to
it in the struct is \`admin_enabled\`.

What happens when the name is too long? A name of 16 characters or more writes past the field, and the 17th byte
lands in the flag. (A 16-character name already does it, because \`strcpy\` also writes the zero byte that ends the
string.) Nothing unusual was needed for this. All three conditions are ordinary: the language has no bounds checks,
the library function copies until it finds a zero byte, and the data came from outside.

This lesson covers the habits that make this class of bug hard to write. It leads into the security section, where
you will exploit exactly these mistakes in a simulated device and then verify the fixes. All such exercises in this
course run against intentionally vulnerable simulations.

## Rule 1: every copy has a bound, and the bound is the destination's size

A copy needs three facts: where the data comes from, where it goes, and **how much the destination can hold**. A
function that takes only the first two has no way to stop in time, so you can't use it safely with data you don't
control.

The table compares the usual copy functions on exactly that point: what bounds each one, and whether it leaves you
with a terminated string.

| Function | Bounded by | Terminates the string? | Notes |
|---|---|---|---|
| \`strcpy(d, s)\` | nothing | yes | overflows if \`s\` is longer than \`d\` |
| \`strncpy(d, s, n)\` | \`n\` | **only if \`s\` is shorter than \`n\`** | pads the rest of \`d\` with zeros |
| \`snprintf(d, n, "%s", s)\` | \`n\` | yes (if \`n\` > 0) | returns the length it *wanted* to write |
| \`memcpy(d, s, n)\` | \`n\` | not applicable | \`n\` must not exceed either buffer |
| \`sprintf\`, \`strcat\`, \`gets\` | nothing | yes | do not use on external data; \`gets\` was removed from C11 |

### Two functions that don't do what their names say

Two rows of that table need a closer look, because the functions behave differently from what their names suggest.

### The strncpy trap

\`strncpy\` looks like a "safe strcpy", and many people use it as one. It wasn't designed for that. It was designed
for fixed-width fields.

Here's the consequence. If the source has \`n\` or more characters, \`strncpy\` fills the destination completely and
writes **no terminator**. You've avoided the overflow, but the next \`printf("%s")\` or \`strlen\` reads on past the
end of the field until it finds a zero somewhere in memory.

### What snprintf promises and what it returns

\`snprintf(dst, size, …)\` never writes more than \`size\` bytes, and it always terminates the string (for \`size\` > 0).

Its return value is the part to learn. It's the number of characters the full output needs, not counting the
terminator, whether or not they all fitted. So \`ret >= size\` means the output was **truncated** (cut short), and you
can decide whether that's acceptable. A negative return means an encoding error.

The program below runs both functions on an input that's too long for the field:`,
    code(
      C`
#include <stdio.h>
#include <string.h>

int main(void)
{
    char field[8];
    const char *input = "ALEXANDRA";              /* 9 characters */

    /* strncpy: bounded, but leaves the field unterminated when the input is too long */
    memset(field, '#', sizeof(field));
    strncpy(field, input, sizeof(field) - 1);     /* copy at most 7 ...            */
    field[sizeof(field) - 1] = '\0';              /* ... and always terminate      */
    printf("strncpy+terminate: %s\n", field);

    /* snprintf: bounded, terminated, and reports truncation */
    int need = snprintf(field, sizeof(field), "%s", input);
    printf("snprintf: %s (needed %d, have %zu)%s\n", field, need, sizeof(field),
           (need >= (int)sizeof(field)) ? " TRUNCATED" : "");

    need = snprintf(field, sizeof(field), "id=%d", 42);
    printf("snprintf: %s (needed %d)\n", field, need);
    return 0;
}
`,
      'host-tested',
      {
        caption:
          'Prints "strncpy+terminate: ALEXAND", "snprintf: ALEXAND (needed 9, have 8) TRUNCATED", "snprintf: id=42 (needed 5)". The truncation in the first snprintf call is deliberate, and GCC notes it with a -Wformat-truncation warning.',
        explain: [
          {
            lines: '11-12',
            md: 'This is the idiom to use with `strncpy`: copy at most `size - 1` characters and write the terminator yourself. Without line 12, and with a full-size copy, the field would hold `ALEXANDR` with no zero byte after it.',
          },
          {
            lines: '16-18',
            md: '`need` is 9. The input needed 9 characters plus a terminator, but only 7 plus a terminator fit in the 8-byte field. Comparing the return value with the buffer size is how you detect that.',
          },
        ],
      },
    ),
    {
      t: 'figure',
      caption:
        "The lesson's opening example with a 17-character name: strcpy writes 18 bytes into the 16-byte name field, so the 17th character lands in admin_enabled and the terminator one byte beyond it. Illustrative layout; the order of the two fields follows the lesson's description.",
      svg: `<svg viewBox="0 0 700 200" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
<g fill="currentColor" text-anchor="middle">
<text x="332" y="40">name[16]</text>
<text x="621" y="40">admin_enabled</text>
</g>
<path d="M62 60 v-8 h538 v8" fill="none" stroke="currentColor"/>
<g fill="var(--surface)" stroke="currentColor">
<rect x="60" y="66" width="34" height="36"/><rect x="94" y="66" width="34" height="36"/><rect x="128" y="66" width="34" height="36"/><rect x="162" y="66" width="34" height="36"/>
<rect x="196" y="66" width="34" height="36"/><rect x="230" y="66" width="34" height="36"/><rect x="264" y="66" width="34" height="36"/><rect x="298" y="66" width="34" height="36"/>
<rect x="332" y="66" width="34" height="36"/><rect x="366" y="66" width="34" height="36"/><rect x="400" y="66" width="34" height="36"/><rect x="434" y="66" width="34" height="36"/>
<rect x="468" y="66" width="34" height="36"/><rect x="502" y="66" width="34" height="36"/><rect x="536" y="66" width="34" height="36"/><rect x="570" y="66" width="34" height="36"/>
</g>
<rect x="604" y="66" width="34" height="36" fill="var(--bad-soft)" stroke="var(--bad)" stroke-width="2"/>
<rect x="638" y="66" width="34" height="36" fill="none" stroke="var(--muted)" stroke-dasharray="4 3"/>
<g fill="currentColor" text-anchor="middle">
<text x="77" y="89">A</text><text x="111" y="89">B</text><text x="145" y="89">C</text><text x="179" y="89">D</text>
<text x="213" y="89">E</text><text x="247" y="89">F</text><text x="281" y="89">G</text><text x="315" y="89">H</text>
<text x="349" y="89">I</text><text x="383" y="89">J</text><text x="417" y="89">K</text><text x="451" y="89">L</text>
<text x="485" y="89">M</text><text x="519" y="89">N</text><text x="553" y="89">O</text><text x="587" y="89">P</text>
<text x="621" y="89">Q</text><text x="655" y="89">\\0</text>
</g>
<g fill="currentColor">
<text x="60" y="140">17 characters plus the terminator need 18 bytes; the field has 16.</text>
<text x="60" y="164">Byte 17 (Q) lands in admin_enabled, which now reads as non-zero.</text>
<text x="60" y="188">The terminator lands one byte further on, on whatever is next.</text>
</g>
</svg>`,
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Bounding the copy by the source instead of the destination',
      md: `\`strncpy(dst, src, strlen(src))\` and \`memcpy(dst, src, src_len)\` are bounded by the wrong buffer. They protect
nothing, because a source that's too long supplies a limit that's too long. The first one also guarantees a missing
terminator.

The limit must come from the destination: \`sizeof(dst)\` when \`dst\` is an array in scope, or a size parameter passed
alongside the pointer. And remember that \`sizeof\` of a pointer parameter is the size of the pointer (4 bytes on the 32-bit MCUs this course targets, 8 on a 64-bit PC), not the buffer size.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A handler copies a received key into `uint8_t key[16]` in a settings struct `cfg`. The packet supplies the pointer parameter `rx_key` and the length `rx_key_len`. Which copy is bounded correctly?',
          kind: 'security',
          choices: [
            {
              t: 'Copy `rx_key_len` once it is `<= sizeof(cfg.key)`',
              ok: true,
              why: 'The limit comes from the destination, and the copy happens only after the received length is known to fit. The copy length is also never more than the bytes that arrived.',
            },
            {
              t: '`memcpy(cfg.key, rx_key, strlen((const char *)rx_key))`',
              why: 'This takes its limit from the source. A key is binary data that may contain zeros, or none at all, so the length can be too short or far too long.',
            },
            {
              t: '`memcpy(cfg.key, rx_key, sizeof(rx_key))` with the pointer',
              why: '`rx_key` is a pointer parameter, so this is the size of a pointer, 4 bytes on a 32-bit MCU, whatever the key length.',
            },
            {
              t: 'Copy 16 every time: `memcpy(cfg.key, rx_key, 16)`',
              why: 'This never overflows `key`, but when fewer than 16 bytes arrived it reads past the end of the received data.',
            },
          ],
        },
      ],
    },
    clab({
      title: 'Debug: the name that prints the PIN',
      prompt: `An account record stores a name and a PIN in adjacent 8-byte fields. \`set_name\` uses \`strncpy\` with the field size, so it cannot overflow. Yet greeting a user with a long name prints the PIN after it.

Fix \`set_name\` so that the name field always holds a properly terminated string. Expected output:

\`hello ALEXAND\`
\`hello bo\`
\`pin intact: 1\``,
      starter: C`
#include <stdio.h>
#include <string.h>

typedef struct {
    char name[8];
    char pin[8];
} account_t;

static void set_name(account_t *a, const char *name)
{
    strncpy(a->name, name, 8);
}

int main(void)
{
    account_t acct;
    memset(&acct, '#', sizeof(acct));         /* stand-in for whatever was in this memory before */
    strcpy(acct.pin, "4321");

    set_name(&acct, "ALEXANDRA");
    printf("hello %s\n", acct.name);

    set_name(&acct, "bo");
    printf("hello %s\n", acct.name);
    printf("pin intact: %d\n", strcmp(acct.pin, "4321") == 0);
    return 0;
}
`,
      solution: C`
#include <stdio.h>
#include <string.h>

typedef struct {
    char name[8];
    char pin[8];
} account_t;

static void set_name(account_t *a, const char *name)
{
    strncpy(a->name, name, 7);
    a->name[7] = '\0';
}

int main(void)
{
    account_t acct;
    memset(&acct, '#', sizeof(acct));         /* stand-in for whatever was in this memory before */
    strcpy(acct.pin, "4321");

    set_name(&acct, "ALEXANDRA");
    printf("hello %s\n", acct.name);

    set_name(&acct, "bo");
    printf("hello %s\n", acct.name);
    printf("pin intact: %d\n", strcmp(acct.pin, "4321") == 0);
    return 0;
}
`,
      tests: [
        { name: 'names are terminated and the PIN stays private', stdout: 'hello ALEXAND\nhello bo\npin intact: 1\n' },
      ],
      hints: [
        'How does `printf("%s")` know where a string ends? After the first `set_name`, look at the 8 bytes of `name`: is the thing it looks for among them?',
        '`printf("%s")` prints until it meets a zero byte. With none in `name`, it continues into the next field of the struct.',
        "Copy at most 7 characters and store `'\\0'` in `name[7]` unconditionally.",
      ],
      explain: `\`strncpy\` filled all eight bytes with \`ALEXANDR\` and, as specified, added no terminator. No write went out of bounds; the later *read* did, and it disclosed the neighbouring field. This is an information leak, not a crash. Truncating silently is a design decision too: a real system might prefer to reject a name that does not fit.`,
    }),
    copyLab,
    `## Rule 2: lengths that arrive from outside are claims, not facts

Rule 1 gave every copy a bound. Rule 2 is about the other number in a copy, the length, when that length was sent to
you.

Any length, count, index or offset that comes from a packet, a file, a user or another device was chosen by someone
else. Before you use it as a loop bound, copy size or array index, check it against **both** of the following:

- the amount of data actually received. Otherwise you read past the end of the input, which is called an **over-read** and leaks memory contents; and
- the capacity of the destination. Otherwise you write past it.

Take a received packet laid out as \`[len][payload…]\`. If its \`len\` says 200 when only 10 bytes arrived, the
packet must be rejected, not trusted.

## Rule 3: size arithmetic must not wrap

Rule 2 told you to check lengths. Rule 3 is about writing the check itself correctly, because checks are arithmetic,
and arithmetic on fixed-width integers wraps round to zero when the result is too big for the type.

Here's a test that looks natural:

\`if (offset + length > capacity) reject();\`

It's defeated by \`length = 0xFFFFFFF0\`. The sum wraps to a small number, the test passes, and the copy runs far past
the buffer.

The robust form never adds attacker-influenced values together. It subtracts from the trusted bound instead, after
first establishing that the subtraction cannot go negative:

\`if (offset > capacity || length > capacity - offset) reject();\`

Read it left to right. The first test rejects any \`offset\` beyond the capacity. If we get past it, we know
\`capacity - offset\` is zero or more, so it's the space that's left, and the second test compares \`length\` with that.

The same care applies to multiplication in allocation sizes. \`count * sizeof(item)\` can wrap to a small number, and
then the buffer is far smaller than the loop that fills it expects. Check \`count > MAX / sizeof(item)\` first.

Finally, keep sizes unsigned (\`size_t\`). A signed length that goes negative converts to a huge unsigned value at the
first \`memcpy\`.`,
    {
      t: 'figure',
      caption:
        'The robust check in picture form: once offset is known to be at most capacity, the space left is capacity − offset, and length is compared with that and never added to anything. Proportions are illustrative.',
      svg: `<svg viewBox="0 0 680 200" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
<defs><marker id="ec7-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
<rect x="40" y="56" width="420" height="36" fill="var(--surface)" stroke="currentColor"/>
<rect x="460" y="56" width="140" height="36" fill="var(--ok-soft)" stroke="var(--ok)"/>
<text x="250" y="79" text-anchor="middle" fill="var(--muted)">already used</text>
<path d="M462 48 v-6 h136 v6" fill="none" stroke="currentColor"/>
<text x="530" y="30" text-anchor="middle" fill="currentColor">capacity − offset</text>
<g fill="currentColor" text-anchor="middle" font-size="13">
<text x="40" y="112">0</text>
<text x="460" y="112">offset</text>
<text x="600" y="112">capacity</text>
</g>
<line x1="460" y1="140" x2="560" y2="140" stroke="var(--ok)" stroke-width="2" marker-end="url(#ec7-arrow)"/>
<line x1="460" y1="172" x2="660" y2="172" stroke="var(--bad)" stroke-width="2" marker-end="url(#ec7-arrow)"/>
<line x1="600" y1="96" x2="600" y2="185" stroke="var(--muted)" stroke-dasharray="3 3"/>
<g fill="currentColor" text-anchor="end">
<text x="448" y="145">length fits: accept</text>
<text x="448" y="177">length too long: reject</text>
</g>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: '`capacity` is `0x40`, `offset` is `0x30` and `length` is `0xFFFFFFF8`, all `uint32_t`. What do the naive check and the robust check do?',
          kind: 'security',
          choices: [
            {
              t: 'Naive accepts (the sum wraps to 0x28); robust rejects',
              ok: true,
              why: '`0x30 + 0xFFFFFFF8` wraps to `0x28`, which is not greater than `0x40`, so the naive test lets the request through. The robust form computes `0x40 − 0x30 = 0x10` and rejects, because the length is far larger.',
            },
            {
              t: 'Both reject, because the length on its own is huge',
              why: 'The naive test never looks at the length on its own. It looks at the sum, and the sum wrapped to a small number.',
            },
            {
              t: 'Both accept, because the offset is within capacity',
              why: 'An offset within capacity only passes the first half of the robust test. The second half compares the length with the `0x10` bytes left.',
            },
            {
              t: 'Naive rejects; robust accepts after the subtraction',
              why: 'Work the sum out in 32 bits: it wraps. The robust subtraction `0x40 − 0x30` cannot wrap, because the offset was checked first.',
            },
          ],
        },
      ],
    },
    {
      t: 'widget',
      name: 'integer-overflow',
      props: { challenge: 'length-check' },
      caption:
        'Try to find a length that passes the check and still overflows the buffer. This is a simulation of an intentionally vulnerable routine.',
    },
    {
      t: 'predict',
      q: 'A handler receives `uint8_t hdr_len` and `uint8_t body_len` from a packet and checks them with the code below before copying `hdr_len + body_len` bytes into a 64-byte buffer. Can a packet get past the check with more than 64 bytes?',
      code: C`
uint8_t total = hdr_len + body_len;
if (total > 64) {
    return ERR_TOO_LONG;
}
memcpy(buf, pkt, hdr_len + body_len);`,
      choices: [
        {
          t: 'Yes: 200 + 100 passes as the 8-bit `total` 44, but the copy uses 300',
          ok: true,
          why: 'The check and the use compute the "same" expression at different widths. Storing the sum into a `uint8_t` truncates it. The `memcpy` argument is computed again and is not truncated.',
        },
        {
          t: 'No: both values are at most 255 and the check rejects anything above 64',
          why: 'Look at what the check tests: `total`, which is a `uint8_t` copy of the sum. The value passed to `memcpy` is computed again, as an `int`. Ask whether those two values are always equal.',
        },
        {
          t: 'No: `uint8_t` addition saturates at 255',
          why: 'C integer types never saturate. An unsigned result is reduced modulo 2ⁿ when it is stored, so a sum that is too big comes out small.',
        },
        {
          t: 'Yes, but only when `hdr_len` is 0',
          why: 'Zero is the harmless case, because then the sum is `body_len`, which fits in a `uint8_t`. The problem needs the true sum to exceed 255, so that the stored value wraps.',
        },
      ],
      reveal:
        'The fix is to compute a size once, in a type wide enough to hold it. Check that variable, and then use that same variable for the copy.',
    },
    clab({
      title: 'Debug: the append that wraps',
      prompt: `\`buf_append\` adds bytes to a 16-byte message buffer and is supposed to refuse anything that does not fit. The first three calls behave. The fourth passes a length close to 2³² (as a corrupted or malicious length field would) and the program dies with a bus fault inside \`memcpy\`.

Rewrite the bounds check so that it cannot be defeated by wrap-around. Expected output:

\`append 10: 1 (len 10)\`
\`append 6: 1 (len 16)\`
\`append 1: 0 (len 16)\`
\`append huge: 0 (len 10)\``,
      starter: C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#define MSG_CAP 16u

typedef struct {
    uint8_t data[MSG_CAP];
    size_t  len;
} msg_buf_t;

static bool buf_append(msg_buf_t *b, const uint8_t *src, size_t n)
{
    if (b->len + n > MSG_CAP) {
        return false;
    }
    memcpy(b->data + b->len, src, n);
    b->len += n;
    return true;
}

int main(void)
{
    static const uint8_t src[16] = { 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16 };
    msg_buf_t m;
    m.len = 0;

    printf("append 10: %d", buf_append(&m, src, 10));
    printf(" (len %u)\n", (unsigned)m.len);
    printf("append 6: %d", buf_append(&m, src, 6));
    printf(" (len %u)\n", (unsigned)m.len);
    printf("append 1: %d", buf_append(&m, src, 1));
    printf(" (len %u)\n", (unsigned)m.len);

    m.len = 10;
    printf("append huge: %d", buf_append(&m, src, 0xFFFFFFFAu));
    printf(" (len %u)\n", (unsigned)m.len);
    return 0;
}
`,
      solution: C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#define MSG_CAP 16u

typedef struct {
    uint8_t data[MSG_CAP];
    size_t  len;
} msg_buf_t;

static bool buf_append(msg_buf_t *b, const uint8_t *src, size_t n)
{
    if (b->len > MSG_CAP || n > MSG_CAP - b->len) {
        return false;
    }
    memcpy(b->data + b->len, src, n);
    b->len += n;
    return true;
}

int main(void)
{
    static const uint8_t src[16] = { 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16 };
    msg_buf_t m;
    m.len = 0;

    printf("append 10: %d", buf_append(&m, src, 10));
    printf(" (len %u)\n", (unsigned)m.len);
    printf("append 6: %d", buf_append(&m, src, 6));
    printf(" (len %u)\n", (unsigned)m.len);
    printf("append 1: %d", buf_append(&m, src, 1));
    printf(" (len %u)\n", (unsigned)m.len);

    m.len = 10;
    printf("append huge: %d", buf_append(&m, src, 0xFFFFFFFAu));
    printf(" (len %u)\n", (unsigned)m.len);
    return 0;
}
`,
      tests: [
        {
          name: 'fits, exactly fits, overflows by one, wraps',
          stdout: 'append 10: 1 (len 10)\nappend 6: 1 (len 16)\nappend 1: 0 (len 16)\nappend huge: 0 (len 10)\n',
        },
      ],
      hints: [
        'Compute `10 + 0xFFFFFFFA` in 32 bits. What does the check compare with 16?',
        'The sum wraps to 4, which is not greater than 16, so the copy of four billion bytes goes ahead. Which of the two operands do you trust, and can you rearrange the test so that the untrusted one is never added to anything?',
        'Avoid the addition. The free space is `MSG_CAP - b->len` (safe once you know `len <= MSG_CAP`); reject if `n` is greater than that.',
      ],
      explain: `\`len + n\` wrapped modulo 2³² and the check approved the copy. \`n > MSG_CAP - len\` has no operation that can wrap: \`len\` is at most 16, so the subtraction stays in range, and the comparison is against the untouched \`n\`. Checking \`len > MSG_CAP\` first protects the subtraction even if the struct itself has been corrupted.`,
    }),
    {
      t: 'widget',
      name: 'integer-overflow',
      props: { challenge: 'alloc-size' },
      caption:
        'This is the multiplication version of the same mistake: a count times an element size that wraps round to a small allocation.',
    },
    {
      t: 'worked',
      title: 'An element count that wraps the allocation size',
      problem:
        'A log upload command says how many 4-byte records follow, as a `uint32_t count`. The firmware runs on a 32-bit MCU where `size_t` is 32 bits. It reserves `count * sizeof(record_t)` bytes from a buffer pool, then copies `count` records into that area. A malformed packet sends `count = 0x40000001`.',
      steps: [
        {
          ask: 'What size does `count * 4` produce?',
          md: '`0x40000001` × 4 = `0x100000004`, which needs 33 bits. In 32 bits it wraps to `0x00000004`, so the firmware reserves 4 bytes.',
        },
        {
          ask: 'What happens when the records are copied in?',
          md: 'The loop still expects `count` records. The first one fills the 4-byte area, the second is written past its end, and every record after that lands on whatever follows it in RAM.',
        },
        {
          ask: 'Which check stops this before the multiplication?',
          md: 'Divide the limit instead of multiplying the count: `if (count > SIZE_MAX / sizeof(record_t)) reject;`. `SIZE_MAX / 4` is `0x3FFFFFFF`, and `0x40000001` is larger, so the packet is rejected.',
        },
        {
          ask: 'Is that check enough on its own?',
          md: 'No. It only proves that the multiplication cannot wrap. The size must also fit the pool you really have and the data that really arrived, so check `count` against those as well, as Rule 2 says.',
        },
      ],
      takeaway:
        'Before multiplying an untrusted count, compare it with `MAX / element_size`; then compare the product with the real capacity. Both tests use only division and comparison, so neither can wrap.',
    },
    `## Rule 4: look at every return value

The first three rules were about sizes. The fourth is about what happens when a call fails.

C reports failure through return values, and nothing happens if you ignore one: no warning at run time, no stop. The
program carries on as if the call had worked. Here are typical consequences in firmware:

- An I²C read fails because the sensor is unplugged. The buffer keeps its previous contents or stack garbage, and the control loop acts on a stale temperature.
- \`malloc\` returns \`NULL\` and the next line writes to address 0.
- A flash write fails and the device reports "settings saved".
- A signature verification function returns an error code, and the caller treats it as "true" because it is non-zero.

So for each call, decide what the system should do on failure (retry, use a safe default, enter a fault state,
report it) and write that decision down as code.

If a result really is irrelevant, say so with \`(void)\`, so the next reader knows it was a decision and not an
oversight. GCC's \`warn_unused_result\` attribute lets a function insist that its callers check.`,
    {
      t: 'check',
      questions: [
        {
          q: '`verify_signature(img)` returns 0 when the signature is valid and a negative error code otherwise. The updater does `if (verify_signature(img)) { install(img); }`. What happens to a corrupted image?',
          kind: 'security',
          choices: [
            {
              t: 'It is installed, and valid images are refused',
              ok: true,
              why: 'A negative code is non-zero, so the condition is true for a bad image, and a valid image returns 0, which is false. The test is inverted: it should compare with 0.',
            },
            {
              t: 'It is rejected, since the function reported an error',
              why: "The function did report the error. What decides the outcome is how the caller's `if` reads that value, and any non-zero value counts as true.",
            },
            {
              t: 'It is rejected, since negative values count as false',
              why: 'In C only zero is false. Every other value, negative ones included, is true.',
            },
            {
              t: 'The code fails to compile: an `int` is not a condition',
              why: 'Any integer can be a condition in C, which is why this mistake compiles without a warning.',
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'security',
      title: 'Fail closed',
      md: `Sometimes a check can't be completed: a length is out of range, a read failed, a state variable has an impossible
value. When that happens, take the **safe** path. Reject the packet, keep the lock locked, stop the motor. That's
called **failing closed**.

The opposite is **failing open**, and it comes from how the code is structured. Code written as "assume success
unless an error is detected" fails open whenever an error path is forgotten.

To avoid that, initialise result variables to the failure value, and set them to success only at the single point
where every check has passed. The security section returns to this when it covers fault injection.`,
    },
    {
      t: 'worked',
      title: 'A failed sensor read in a heater loop',
      problem:
        'A control step reads a temperature over I²C and switches a heater. `i2c_read(addr, buf, len)` returns 0 on success and a negative code on failure, and the current code ignores it. Rewrite the step so that a failed or implausible read leaves the heater off, and decide what happens after repeated failures. This is a sketch: `SENSOR`, `T_MIN`, `T_MAX`, `MAX_FAILS`, `setpoint`, `set_heater` and `enter_fault_state` stand for names your project defines.',
      code: C`
static uint8_t fails;

void control_step(void)
{
    uint8_t buf[2];
    bool valid = false;                       /* fail closed */

    if (i2c_read(SENSOR, buf, sizeof buf) == 0) {
        int16_t t = (int16_t)(uint16_t)((buf[0] << 8) | buf[1]);
        if (t >= T_MIN && t <= T_MAX) {
            valid = true;
            fails = 0;
            set_heater(t < setpoint);
        }
    }
    if (!valid) {
        set_heater(false);
        if (fails < MAX_FAILS) {
            fails++;
        }
        if (fails == MAX_FAILS) {
            enter_fault_state();
        }
    }
}`,
      lang: 'c',
      steps: [
        {
          ask: 'What should the heater do when the read fails?',
          md: 'Switch off. Without a fresh reading the loop does not know the temperature, and off is the state that cannot overheat anything. So `valid` starts as `false`, and only a successful, plausible read sets it.',
        },
        {
          ask: 'Is a return value of 0 enough to trust the reading?',
          md: 'No. A loose wire or a wrong register address can return bytes that are not a temperature. Comparing with the range the sensor can really report, `T_MIN` to `T_MAX`, turns that kind of fault into a rejected reading.',
        },
        {
          ask: 'What should happen if reads keep failing?',
          md: 'One failed read can be noise, so the step keeps the heater off and tries again next time. After `MAX_FAILS` failures in a row it enters a fault state that can be reported, so a disconnected sensor is not mistaken for a cold room.',
        },
        {
          ask: 'Where is the single point at which the heater may switch on?',
          md: 'Inside the innermost `if`, after both checks have passed. Every other path, including any path added later and forgotten, ends with the heater off.',
        },
      ],
      takeaway:
        'Start from the safe output, switch to the active one only where every check has passed, and count repeated failures so a lasting fault becomes visible instead of silent.',
    },
    clab({
      title: 'Write: parse a length-prefixed command without trusting the length',
      prompt: `A command packet is \`[len][len bytes of text]\`. Implement \`extract_text\`, which copies the text into \`out\` as a terminated C string.

Return the text length on success. Return −1, and make \`out\` an empty string when \`out_size\` is at least 1, if:

- the packet is empty (\`pkt_len\` is 0),
- the length byte claims more bytes than the packet actually contains, or
- the text plus its terminator does not fit in \`out\`.

\`pkt_len\` is the number of bytes really received, including the length byte. With \`out_size\` 0 there is no room even for a terminator: return −1 and write nothing at all (the last line of the test).`,
      starter: C`
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

static int extract_text(const uint8_t *pkt, size_t pkt_len, char *out, size_t out_size)
{
    /* TODO: validate, then copy and terminate */
    return -1;
}

static void show(const char *label, const uint8_t *pkt, size_t pkt_len, size_t out_size)
{
    char out[8];
    memset(out, 'x', sizeof(out));
    out[sizeof(out) - 1] = '\0';
    int r = extract_text(pkt, pkt_len, out, out_size);
    printf("%s: %d [%s]\n", label, r, out);
}

int main(void)
{
    static const uint8_t ok[]      = { 3, 'L', 'E', 'D' };
    static const uint8_t lying[]   = { 200, 'h', 'i' };
    static const uint8_t toolong[] = { 8, 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H' };
    static const uint8_t fits[]    = { 7, 'A', 'B', 'C', 'D', 'E', 'F', 'G' };
    static const uint8_t empty[]   = { 0 };

    show("ok", ok, sizeof(ok), 8);
    show("claims 200, has 2", lying, sizeof(lying), 8);
    show("8 chars into 8 bytes", toolong, sizeof(toolong), 8);
    show("7 chars into 8 bytes", fits, sizeof(fits), 8);
    show("zero-length text", empty, sizeof(empty), 8);
    show("no bytes received", ok, 0, 8);
    show("truncated packet", ok, 3, 8);
    show("no output space at all", ok, sizeof(ok), 0);
    return 0;
}
`,
      solution: C`
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

static int extract_text(const uint8_t *pkt, size_t pkt_len, char *out, size_t out_size)
{
    if (out_size > 0) {
        out[0] = '\0';                      /* fail closed: empty unless proven valid */
    }
    if (pkt_len == 0) {
        return -1;
    }
    size_t len = pkt[0];
    if (len > pkt_len - 1) {
        return -1;                          /* claims more than was received */
    }
    if (out_size == 0 || len > out_size - 1) {
        return -1;                          /* no room for text + terminator */
    }
    memcpy(out, &pkt[1], len);
    out[len] = '\0';
    return (int)len;
}

static void show(const char *label, const uint8_t *pkt, size_t pkt_len, size_t out_size)
{
    char out[8];
    memset(out, 'x', sizeof(out));
    out[sizeof(out) - 1] = '\0';
    int r = extract_text(pkt, pkt_len, out, out_size);
    printf("%s: %d [%s]\n", label, r, out);
}

int main(void)
{
    static const uint8_t ok[]      = { 3, 'L', 'E', 'D' };
    static const uint8_t lying[]   = { 200, 'h', 'i' };
    static const uint8_t toolong[] = { 8, 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H' };
    static const uint8_t fits[]    = { 7, 'A', 'B', 'C', 'D', 'E', 'F', 'G' };
    static const uint8_t empty[]   = { 0 };

    show("ok", ok, sizeof(ok), 8);
    show("claims 200, has 2", lying, sizeof(lying), 8);
    show("8 chars into 8 bytes", toolong, sizeof(toolong), 8);
    show("7 chars into 8 bytes", fits, sizeof(fits), 8);
    show("zero-length text", empty, sizeof(empty), 8);
    show("no bytes received", ok, 0, 8);
    show("truncated packet", ok, 3, 8);
    show("no output space at all", ok, sizeof(ok), 0);
    return 0;
}
`,
      tests: [
        {
          name: 'valid, lying, oversized, exact, empty and truncated packets',
          stdout:
            'ok: 3 [LED]\nclaims 200, has 2: -1 []\n8 chars into 8 bytes: -1 []\n7 chars into 8 bytes: 7 [ABCDEFG]\nzero-length text: 0 []\nno bytes received: -1 []\ntruncated packet: -1 []\nno output space at all: -1 [xxxxxxx]\n',
        },
      ],
      hints: [
        'List every array index and every subtraction your function will perform. For each one: which earlier check guarantees it is in range, or cannot go below zero?',
        'Do not read `pkt[0]` until you know `pkt_len` is at least 1, and do not write `out[0]` unless `out_size` is at least 1.',
        "Two separate comparisons: `len > pkt_len - 1` (input too short for its claim) and `len > out_size - 1` (output too small, counting the terminator). Make sure neither subtraction can go below zero. Set `out[0] = '\\0'` at the very top (when `out_size > 0`) so that every error path leaves an empty string, then overwrite it on success.",
      ],
      explain: `The length byte is checked against the real input size (no over-read: the "claims 200" packet would otherwise copy 198 bytes of whatever follows it in memory) and against the output capacity including the terminator (no overflow: 8 characters need 9 bytes). Writing the failure result first and the success result last is the fail-closed shape: a forgotten check cannot leave stale data in \`out\`.`,
    }),
    {
      t: 'exercise',
      prompt:
        'A firmware update routine receives `uint32_t offset` and `uint32_t length` and must write `length` bytes at `offset` inside a 0x8000-byte application region. Write the validation condition that rejects every request that would write outside the region, and explain why `offset + length <= 0x8000` is not good enough.',
      hints: [
        'To see the weakness in the sum, pick `offset = 0x7000` and a `length` so large that the 32-bit sum wraps around to a small value. Does the naive test reject it?',
        'For the correct condition, start by checking `offset` on its own, against the size of the region.',
        'Once `offset` is known to be inside the region, compare `length` with the space remaining after `offset`. That comparison uses a subtraction, with no addition.',
      ],
      solution:
        "Reject if `offset > 0x8000 || length > 0x8000 - offset`. Here's why the naive form isn't good enough. With `offset = 0x7000` and `length = 0xFFFFA000`, the sum is `0x100001000`, which truncates to `0x1000` in 32 bits. That passes the test, while the request describes a write of four gigabytes starting inside the region. In a bootloader that means overwriting whatever follows the application area, possibly the bootloader itself. The subtraction form cannot wrap, because by the time it runs `offset` has already been shown to be at most `0x8000`.",
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Testing an update routine without bricking the board',
      md: `The bounds check in a bootloader or update routine guards the code you rely on to recover the device. If the check
is wrong, a bad request can overwrite the bootloader itself, and the board may then neither start nor accept a new
image.

- Test the validation on your PC first, with the edge cases: an offset at the end of the region, a length of 0, and sums that wrap.
- On hardware, use a development board with a debug probe attached, so you can reflash it through the debug port if the update path breaks.
- Keep a known-good image, and confirm that you can restore it before you test a new update routine.
- Roll a new update routine out to one device first, and to the rest only after it has worked there.`,
    },
    `## A harder case: a checklist for any function that takes external data

The four rules turn into a set of questions you can ask of any function. Take any handler that processes a packet, a
command line or a stored record, and go through it with the list below. This is how a reviewer reads C, and how the
security section will ask you to attack it.

1. **Where does each length, count and index come from?** Mark the ones an outsider controls.
2. **Is each one checked before its first use**, against both the real input size and the destination capacity?
3. **Can any arithmetic in a check wrap or truncate?** Look for additions and multiplications of unchecked values, narrow types, and signed/unsigned mixing.
4. **Is the value that was checked the same one that is used?** There should be no recomputation at a different width, and no re-reading of a field that could have changed.
5. **Is every string terminated** after every bounded copy?
6. **Is every return value handled**, and does every failure path leave the system in a safe state?
7. **What do the tools say?** Build with \`-Wall -Wextra\` (add \`-Wconversion -Wshadow -Wformat=2\` for new code) and treat warnings as defects. Run your unit tests on a PC with \`-fsanitize=address,undefined\`, which catches most of this lesson's bugs at the moment they happen.`,
    {
      t: 'callout',
      kind: 'safe',
      title: 'Sending malformed input to a real device',
      md: `To test these habits you will send oversized lengths and wrapping values to a device. Do that only to a simulation, or
to a device you own or are authorised to test, never to a production unit or over a shared network.

A malformed packet that gets through can corrupt stored settings as easily as RAM. Before you start, back up the
device's configuration and keep a known-good image, and stop at the first crash so you can find out what caused it.`,
    },
    {
      t: 'refs',
      items: [
        {
          title: 'C11 draft N1570 §7.24.2.4 (strncpy), §7.21.6.5 (snprintf), §7.24.2.1 (memcpy)',
          url: 'https://www.open-std.org/jtc1/sc22/wg14/www/docs/n1570.pdf',
        },
        {
          title:
            'SEI CERT C: STR31-C. Guarantee that storage for strings has sufficient space for character data and the null terminator',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/STR31-C.+Guarantee+that+storage+for+strings+has+sufficient+space+for+character+data+and+the+null+terminator',
        },
        {
          title: 'SEI CERT C: INT30-C. Ensure that unsigned integer operations do not wrap',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/INT30-C.+Ensure+that+unsigned+integer+operations+do+not+wrap',
        },
        {
          title: 'SEI CERT C: ERR33-C. Detect and handle standard library errors',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/ERR33-C.+Detect+and+handle+standard+library+errors',
        },
        {
          title: 'GCC manual: warning options; instrumentation options (-fsanitize)',
          url: 'https://gcc.gnu.org/onlinedocs/gcc/Instrumentation-Options.html',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'After `char id[4]; strncpy(id, "ABCD", sizeof(id));`, what does `printf("%s", id)` do?',
      kind: 'code',
      choices: [
        {
          t: 'Prints `ABCD`, then whatever bytes follow `id` in memory up to a zero byte',
          ok: true,
          why: 'The four characters fill the array, and `strncpy` adds a terminator only when the source is shorter than the count. With no zero byte in the array, `printf` keeps reading.',
        },
        {
          t: 'Prints `ABC`, because `strncpy` reserves the last byte for the terminator',
          why: "That's the behaviour people expect from it. But `strncpy` reserves nothing: it copies up to the count and stops.",
        },
        {
          t: 'Prints `ABCD` exactly; the array size tells `printf` where to stop',
          why: "`printf` receives only a pointer. It knows nothing about the array's size, and the only thing that makes it stop is a zero byte.",
        },
        {
          t: 'Fails to compile because the literal is too long for the array',
          why: 'The literal is passed as a function argument here. It is not used as an initialiser for the array, so the compiler applies no size check.',
        },
      ],
    },
    {
      q: '`int n = snprintf(buf, 16, "%s:%d", name, port);` returns 21. What does that tell you?',
      kind: 'concept',
      choices: [
        {
          t: 'The output was truncated; the full text would have needed 21 characters',
          ok: true,
          why: 'The return value is the length the complete output would have had. Anything at or above the buffer size, here 16, means the output was cut short.',
        },
        {
          t: '21 bytes were written, so the 16-byte buffer has overflowed',
          why: "`snprintf` never writes more than the size it was given. That's the purpose of the size argument. So the return value can't be a count of bytes written.",
        },
        {
          t: 'An error occurred; errors are reported as values above the buffer size',
          why: 'Errors are reported as negative values. A large positive value is information about the output, and no error has occurred.',
        },
        {
          t: 'The buffer contains 21 characters and no terminator',
          why: 'For a non-zero size the output is always terminated, and the terminator is inside the size you gave. A 16-byte buffer cannot contain 21 characters.',
        },
      ],
    },
    {
      q: 'Which bounds check correctly rejects all out-of-range requests when `off` and `len` are `uint32_t` values from a packet and `cap` is the buffer size?',
      kind: 'security',
      choices: [
        {
          t: '`if (off > cap || len > cap - off) reject();`',
          ok: true,
          why: 'It never adds two untrusted values, so nothing can wrap. The subtraction is safe because the first test has already established `off <= cap` by the time it runs.',
        },
        {
          t: '`if (off + len > cap) reject();`',
          why: 'The sum can wrap past 2³² to a small number, and that small number then passes the comparison.',
        },
        {
          t: '`if ((int)(off + len) > (int)cap) reject();`',
          why: 'The cast to signed turns a large sum into a negative number. A negative number is "less than" the capacity, so the request is accepted.',
        },
        {
          t: '`if (off + len > cap || len > cap) reject();`',
          why: 'The extra test bounds `len`, but nothing bounds `off`. A large offset still makes the sum wrap past 2³² to a small number that passes.',
        },
      ],
    },
    {
      q: 'A function calls `i2c_read(SENSOR, buf, 2)` and ignores its return value. The sensor is disconnected. What does the caller most likely compute with?',
      kind: 'concept',
      choices: [
        {
          t: 'Whatever was already in `buf`: an old reading or stack garbage',
          ok: true,
          why: 'A failed read usually leaves the buffer untouched. The code then carries on with stale or random data as if it were a fresh reading.',
        },
        {
          t: "Zeros, because a driver always clears the caller's buffer when a read fails",
          why: "Drivers generally don't clear the caller's buffer on failure. If your code assumes zeros, it has a hidden dependency on one driver's behaviour.",
        },
        {
          t: 'Nothing; the program stops with an error at the failed call',
          why: 'C has no exceptions. An error code that is returned and never read has no effect on control flow, so execution continues on the next line.',
        },
        {
          t: 'The value 0xFF, since an idle I²C line always reads high',
          why: "That may happen with some drivers that clock in data regardless, but you can't rely on it. And 0xFF still wouldn't be a valid measurement.",
        },
      ],
    },
    {
      q: 'An authentication routine is written as below. What is the design flaw?',
      code: C`
bool authorised = true;
if (check_pin(input) != PIN_OK) authorised = false;
if (check_lockout() == LOCKED)  authorised = false;
return authorised;`,
      kind: 'security',
      choices: [
        {
          t: 'It fails open: any check that is skipped, forgotten or returns an unexpected code grants access',
          ok: true,
          why: 'The variable starts at `true`, so access is the default and each check can only take it away. A safer structure starts from "not authorised" and sets success only after every check has positively passed.',
        },
        {
          t: 'It evaluates both checks even when the first has already failed, which wastes time',
          why: "Running both checks isn't a flaw in itself, and it can even help to keep the timing uniform.",
        },
        {
          t: 'A `bool` cannot be returned from a function, so the result is converted unpredictably',
          why: 'Returning `bool` is ordinary C99, and nothing is converted unpredictably. The type of the variable is fine.',
        },
        {
          t: 'It should compare the PIN with `strcmp` instead of calling a helper function',
          why: 'How the PIN is compared is a detail inside `check_pin`. The question is about a flaw in the structure of this function.',
        },
      ],
    },
    {
      q: 'Why keep sizes and lengths in `size_t` or another unsigned type instead of `int`?',
      kind: 'concept',
      choices: [
        {
          t: 'A negative `int` length passes `len < MAX` and then becomes a huge copy size',
          ok: true,
          why: 'The comparison is done as signed, so a negative length is "less than" the maximum and the check succeeds. Then the conversion at the call turns −1 into 4 294 967 295.',
        },
        {
          t: 'Unsigned arithmetic is faster than signed arithmetic on microcontrollers',
          why: 'Addition and comparison cost the same either way. Speed is not what separates the two types here.',
        },
        {
          t: 'Unsigned values cannot overflow, so checks on a length are no longer needed at all',
          why: "Unsigned values wrap. That's defined behaviour, but it's still dangerous, which is why checks are written with subtraction from a trusted bound.",
        },
        {
          t: '`int` is only 8 bits on most MCUs, which is too small for a buffer length',
          why: '`int` is at least 16 bits everywhere, and it is 32 bits on the cores used in this course.',
        },
      ],
    },
  ],
};

export default [isrSafe, alignment, defensive];
