// Real-time systems, part A: bare-metal structures, scheduling models, FreeRTOS architecture, task scheduling.
import type { Lesson } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';

const C = String.raw;

const lessons: Lesson[] = [
  // ───────────────────────────────────────────────────────────────── 1
  {
    id: 'rtos-baremetal',
    title: 'Bare-metal structures: superloop, flags and time-triggered loops',
    minutes: 45,
    summary:
      'We look at what you can build with no operating system at all, how you reason about its timing, and the point where it stops being the right answer.',
    skills: ['rtos-sk-superloop'],
    blocks: [
      `## What bare-metal structures are and where they stop working

A **bare-metal** program is one that runs with no operating system. \`main()\` and the interrupt handlers are the whole program, and nothing else decides what runs when.

In this lesson we'll go through the three common ways to structure such a program: the superloop, foreground/background (interrupts plus flags), and the time-triggered cooperative loop. All three suit firmware that has a few short jobs to do.

Where they run out is timing, and the reason is the central idea of this whole section: **in a system with one processor, every job's timing depends on every other job that can run instead of it.** An operating system doesn't remove that fact. It gives you tools to control it.

We start with the simplest structures because, very often, the simplest structure is the correct engineering choice.

### The example we'll use: a thermostat

The examples in this lesson use a thermostat with four jobs. It must read a temperature sensor every 100 ms. It must redraw a small display, and the redraw takes about 40 ms because the display is on a slow bus. It must react to a button within 20 ms so that the button feels instant. And it must answer a command on the serial port.

Suppose you write this as one loop that does each job in turn. It meets the button requirement until you add the display redraw. After that, button presses go missing, although you haven't changed the button code at all. The timing analysis in the next part shows why.`,

      `## The superloop: one loop, jobs in a fixed order

A [[Superloop]] is \`main()\` with an infinite loop that calls each job in a fixed order. Here is the thermostat written that way.`,
      {
        t: 'code',
        lang: 'c',
        status: 'pseudo',
        caption: 'A superloop. It uses no interrupts and no OS.',
        code: C`int main(void)
{
    hardware_init();
    for (;;) {
        read_sensor();      /* 2 ms  */
        update_display();   /* 40 ms */
        poll_button();      /* 0.1 ms */
        service_uart();     /* 0.5 ms */
    }
}`,
        explain: [
          {
            lines: '4',
            md: 'The processor executes these four calls in this order, forever. The program counter never leaves this chain except to go into the functions themselves.',
          },
          {
            lines: '6',
            md: "While the processor is inside `update_display()` it's doing nothing else. For those 40 ms, nobody is looking at the button pin.",
          },
          {
            lines: '7',
            md: '`poll_button()` reads the GPIO input register once. If the button was pressed and released while another function was running, this read sees nothing.',
          },
        ],
      },
      `### Working out the worst-case wait

The timing analysis of a superloop fits on one line. Each job gets serviced once per loop pass, so the longest any job can wait is one full pass:

**worst-case latency of any job = the sum of the worst-case execution times of all the other jobs (plus its own).**

Let's put the thermostat's numbers in. The loop above takes 2 + 40 + 0.1 + 0.5 = 42.6 ms per pass. The button needed a response within 20 ms, so that requirement fails. Worse, a button press shorter than about 43 ms can be missed entirely, because it can start and end between two reads of the pin. That's why adding the display broke the button.

### What the superloop gives you in return

That's the cost. What you get in exchange is large:

- **No shared-data problems.** Only one thing runs at a time and nothing interrupts it, so no job ever sees another job's data half-updated.
- **One stack.** You size it once.
- **Fully deterministic order.** The same inputs produce the same execution path, which makes testing and certification far easier.
- **No kernel.** You spend no RAM on task stacks and control blocks, and you run no code you didn't write.`,
      {
        t: 'figure',
        caption:
          'The thermostat superloop drawn to scale over two passes. The pin is read once per 42.6 ms pass, so a press that starts and ends between two reads is never seen. The 34 ms press is an illustrative example.',
        svg: `<svg viewBox="0 0 700 250" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <text x="100" y="80" text-anchor="end" fill="currentColor">CPU</text>
  <text x="100" y="140" text-anchor="end" fill="currentColor">button pin</text>
  <rect x="110" y="62" width="12.2" height="26" fill="var(--sig1)" fill-opacity="0.6"/>
  <rect x="122.2" y="62" width="244" height="26" fill="var(--sig2)" fill-opacity="0.2" stroke="currentColor"/>
  <rect x="366.2" y="62" width="3.7" height="26" fill="var(--sig3)"/>
  <rect x="369.9" y="62" width="12.2" height="26" fill="var(--sig1)" fill-opacity="0.6"/>
  <rect x="382.1" y="62" width="244" height="26" fill="var(--sig2)" fill-opacity="0.2" stroke="currentColor"/>
  <rect x="626.1" y="62" width="3.7" height="26" fill="var(--sig3)"/>
  <text x="244.2" y="80" text-anchor="middle" fill="currentColor">update_display, 40 ms</text>
  <text x="504.1" y="80" text-anchor="middle" fill="currentColor">update_display, 40 ms</text>
  <line x1="366.5" y1="46" x2="366.5" y2="160" stroke="var(--link)" stroke-width="1.5" stroke-dasharray="4 3"/>
  <line x1="626.4" y1="46" x2="626.4" y2="160" stroke="var(--link)" stroke-width="1.5" stroke-dasharray="4 3"/>
  <text x="366.5" y="38" text-anchor="middle" fill="currentColor">pin read</text>
  <text x="626.4" y="38" text-anchor="middle" fill="currentColor">pin read</text>
  <path d="M110 150 H391 V120 H598 V150 H660" fill="none" stroke="var(--sig4)" stroke-width="2"/>
  <text x="494.5" y="112" text-anchor="middle" fill="currentColor">press, 34 ms: never read</text>
  <line x1="110" y1="180" x2="660" y2="180" stroke="currentColor"/>
  <line x1="110" y1="180" x2="110" y2="186" stroke="currentColor"/>
  <line x1="232" y1="180" x2="232" y2="186" stroke="currentColor"/>
  <line x1="354" y1="180" x2="354" y2="186" stroke="currentColor"/>
  <line x1="476" y1="180" x2="476" y2="186" stroke="currentColor"/>
  <line x1="598" y1="180" x2="598" y2="186" stroke="currentColor"/>
  <text x="110" y="203" text-anchor="middle" fill="currentColor">0</text>
  <text x="232" y="203" text-anchor="middle" fill="currentColor">20</text>
  <text x="354" y="203" text-anchor="middle" fill="currentColor">40</text>
  <text x="476" y="203" text-anchor="middle" fill="currentColor">60</text>
  <text x="598" y="203" text-anchor="middle" fill="currentColor">80 ms</text>
  <text x="20" y="236" fill="var(--muted)">narrow blocks: read_sensor (2 ms), then poll_button + service_uart (0.6 ms)</text>
</svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: "You speed up the thermostat's display driver so that `update_display()` takes 15 ms instead of 40 ms, and nothing else in the superloop changes. What is the worst-case wait for the button now, and does it meet the 20 ms requirement?",
            kind: 'concept',
            choices: [
              {
                t: '17.6 ms, so it meets 20 ms.',
                ok: true,
                why: 'One pass is 2 + 15 + 0.1 + 0.5 = 17.6 ms, and in a superloop the worst-case wait for any job is one full pass. That is inside 20 ms, although with little margin.',
              },
              {
                t: '15 ms, the longest job, so it meets 20 ms with 5 ms to spare.',
                why: 'The longest job is only one part of the wait. Before the loop gets back to the button it also runs every other job once, and their times add.',
              },
              {
                t: '0.1 ms, the time `poll_button()` takes, so it meets 20 ms easily.',
                why: 'That is how long the poll takes once it starts. The wait that matters is the time between two polls, and that covers everything else in the loop.',
              },
              {
                t: 'About 8.8 ms on average, half a pass, so it meets 20 ms.',
                why: 'An average says nothing about the press that arrives just after a poll. A timing requirement has to hold in the worst case.',
              },
            ],
          },
        ],
      },

      `## Foreground/background: interrupts plus flags

The usual first improvement is to let hardware interrupt the loop. The interrupt service routine ([[ISR]]) is called the **foreground**, and the loop is the **background**.

One rule keeps this arrangement manageable: *the ISR does the minimum that must happen now, records that it happened, and returns.* The loop does the real work later.`,
      {
        t: 'code',
        lang: 'c',
        status: 'pseudo',
        caption: 'Foreground/background. The ISR records the event; the loop handles it.',
        code: C`static volatile bool button_event;   /* written by ISR, read by loop */

void button_isr(void)               /* runs when the pin sees a falling edge */
{
    clear_pin_interrupt();          /* acknowledge in the peripheral        */
    button_event = true;            /* remember it; do nothing slow here    */
}

int main(void)
{
    hardware_init();
    for (;;) {
        if (button_event) {
            button_event = false;
            handle_button();
        }
        read_sensor();
        update_display();
        service_uart();
    }
}`,
        explain: [
          {
            lines: '1',
            md: "`volatile` tells the compiler that this variable can change outside the visible flow of `main()`. Without it, the compiler is allowed to read the flag once into a register and never look at RAM again, and then the loop would never see the ISR's write.",
          },
          {
            lines: '5',
            md: 'The peripheral holds its interrupt request line active until its status bit is cleared. If you forget this line, the ISR is entered again the moment it returns, and the background loop never runs again.',
          },
          {
            lines: '13-15',
            md: 'The edge is now **latched** in RAM, meaning it stays recorded until the loop deals with it, so a 1 ms press is no longer lost. The *response* still waits for the loop to come round, though, so the response latency is still up to one loop pass.',
          },
        ],
      },
      `### What the flag fixes and what it doesn't

This change improves one property and leaves another exactly as it was.

The event can no longer be **missed**, because the hardware catches the edge whatever the loop is doing. But the **latency**, the time from the press to \`handle_button()\` running, is still bounded by the loop pass time. If the response itself is urgent (cutting power to a motor, for example), the urgent part has to go into the ISR.

There's a second limit. A single flag records *that* something happened, and it can't record *how many times*. Two presses during one long display update look like one. If the count matters, the ISR increments a counter or pushes into a ring buffer instead.

At that point the ISR and the loop are sharing data that takes more than one step to update, and that's where race conditions begin. A later lesson covers them.`,

      {
        t: 'callout',
        kind: 'mistake',
        title: 'Doing the work in the ISR',
        md: `It's tempting to call \`update_display()\` or \`printf()\` straight from the ISR "because then it happens immediately". Here's what that costs.

While an ISR runs, interrupts of the same or lower priority are held off. So a 40 ms ISR adds 40 ms of latency to every other interrupt in the system.

There's a second problem. Library functions such as \`printf\` are usually not safe to enter from an interrupt while the main loop is in the middle of the same function.

Keep ISRs short: acknowledge, capture, flag, return.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'In the foreground/background thermostat, the user presses the button three times while `update_display()` is running. The ISR sets `button_event = true` on each falling edge. How many times does `handle_button()` run for those three presses?',
            kind: 'code',
            choices: [
              {
                t: 'Once.',
                ok: true,
                why: 'Each press writes true into the same flag, and writing it again changes nothing. When the loop reaches the test it sees one event and clears it, and the other two presses leave no trace.',
              },
              {
                t: 'Three times, because the ISR runs once for each press.',
                why: 'The ISR does run three times, but all it records is one true/false value. Three writes of true leave the flag in the same state as one write.',
              },
              {
                t: 'Never, because the presses came while the loop was busy.',
                why: 'The hardware catches the edges whatever the loop is doing, and the ISR records them in RAM. The flag is still set when the loop reaches the test.',
              },
            ],
          },
        ],
      },

      `## Time-triggered cooperative loops

Both structures so far run "as fast as the loop happens to go". The third bare-metal structure removes that behaviour and puts the jobs on a timetable.

A hardware timer produces a regular [[Tick]] (say every 1 ms). A table lists each job with its period. On every tick, a small piece of code called the **dispatcher** runs the jobs that are due.

Each job runs to completion and returns, and only then can the next one start. That's what **cooperative** means here: nothing takes the processor away from a job, so every job has to give it back.`,
      {
        t: 'code',
        lang: 'c',
        status: 'pseudo',
        caption: 'A time-triggered cooperative dispatcher.',
        code: C`typedef struct {
    void   (*run)(void);
    uint32_t period_ms;
    uint32_t next_due;
} job_t;

static job_t jobs[] = {
    { poll_button,    10,  0 },
    { read_sensor,   100,  1 },   /* offset by 1 ms so jobs do not all land on one tick */
    { update_display, 250, 2 },
};

static volatile uint32_t now_ms;
void timer_isr(void) { clear_timer_flag(); now_ms++; }

int main(void)
{
    hardware_init();
    for (;;) {
        uint32_t t = now_ms;
        for (unsigned i = 0; i < sizeof jobs / sizeof jobs[0]; i++) {
            if ((int32_t)(t - jobs[i].next_due) >= 0) {
                jobs[i].next_due += jobs[i].period_ms;
                jobs[i].run();
            }
        }
        wait_for_interrupt();   /* sleep until the next tick: saves power */
    }
}`,
        explain: [
          {
            lines: '14',
            md: "This is the only interrupt in the system, and all it does is increment a counter in RAM. On a 32-bit MCU a single aligned 32-bit read of `now_ms` is one load instruction, so the main loop can't see it half-updated. On an 8- or 16-bit MCU it could. That's called a torn read, and we cover it later.",
          },
          {
            lines: '22',
            md: 'The test subtracts first and then compares the result as a signed number. Doing it in that order keeps the test correct when the 32-bit counter wraps around (after about 49.7 days at 1 ms).',
          },
          {
            lines: '23',
            md: 'The period is added to the *previous due time* and not to "now". That keeps the average rate exact even when a job starts late. `vTaskDelayUntil` in FreeRTOS uses the same idea.',
          },
          {
            lines: '27',
            md: 'On a Cortex-M this is the `WFI` instruction. The core stops clocking until an interrupt arrives. An RTOS idle task does the same thing.',
          },
        ],
      },
      {
        t: 'worked',
        title: 'Checking the wrap-safe due test with real numbers',
        problem:
          "The dispatcher tests `(int32_t)(t - jobs[i].next_due) >= 0`. Take a job whose `next_due` has already wrapped round to 4, while `now_ms` is still 4 294 967 290 (the 32-bit counter's largest value is 4 294 967 295). Work out what the test does now and after the wrap, and compare it with the plain test `t >= next_due`.",
        steps: [
          {
            ask: 'What is `t - next_due` as an unsigned 32-bit number?',
            md: '4 294 967 290 − 4 = 4 294 967 286. That fits in 32 bits, so the subtraction itself does not wrap.',
          },
          {
            ask: 'What is that value when it is read as a signed 32-bit number?',
            md: 'Any value of 2 147 483 648 or more reads as negative: 4 294 967 286 − 4 294 967 296 = **−10**. The test says "not due, 10 ms to go", and that is right: the counter takes 6 counts to wrap to 0 and 4 more to reach 4.',
          },
          {
            ask: 'What does the test give once `now_ms` has wrapped and reached 4?',
            md: '4 − 4 = 0, which is ≥ 0, so the job runs exactly when it is due.',
          },
          {
            ask: 'What would the plain test `t >= next_due` have done at t = 4 294 967 290?',
            md: '4 294 967 290 ≥ 4 is true, so the job would run 10 ms early. Worse, `next_due` then advances by the period and is still a small number, so the job passes the test again on every pass of the loop until the counter wraps: a burst of runs where you wanted one.',
          },
        ],
        takeaway:
          'Subtract first, then compare the signed difference with zero. The test stays correct across the wrap as long as no due time is more than half the counter range (about 24.8 days at 1 ms) away.',
      },
      `### The timing rule for a cooperative loop

Nothing is preempted in this structure. So when a job becomes due, what does it have to wait for? It waits for whatever is already running **and** for every other due job the dispatcher reaches first. In the worst case that's the sum of the execution times of all the other jobs.

Two requirements follow. At the very least, **every job must be shorter than the tightest deadline in the table**. And the jobs that can fall due together must fit inside that deadline as a group.

Back to the thermostat: the 40 ms display update still blocks the 10 ms button poll.

The cooperative fix is to split the long job into slices. You draw one line of the display per call and keep a state variable to remember where you were. That works, but notice what it costs. The display code is now a state machine shaped by the needs of the *button*. Two modules that have nothing to do with each other have become coupled through timing.`,
      {
        t: 'check',
        questions: [
          {
            q: 'A time-triggered table polls a sensor every 5 ms, and every job in it takes under 1 ms. You need to add a job that takes 6 ms and runs once a second. Which change does the cooperative timing rule require?',
            kind: 'arch',
            choices: [
              {
                t: 'Split the new job into steps well under 5 ms each.',
                ok: true,
                why: 'Once a job starts, nothing can stop it, so a single job longer than the tightest deadline makes that deadline fail whenever the poll falls due during it. Slicing is the change that shortens the longest single job.',
              },
              {
                t: 'Give the new job an offset so it never shares a tick with the poll.',
                why: 'An offset stops two jobs from becoming due together. The poll can still fall due while the 6 ms job is running, and it then waits for the job to finish.',
              },
              {
                t: 'Raise the tick to 2 kHz so the dispatcher checks the table more often.',
                why: 'The dispatcher only looks at the table between jobs. Checking more often changes nothing while a 6 ms job holds the processor.',
              },
              {
                t: 'Put the new job last in the table so the sensor poll always goes first.',
                why: 'Table order only matters when several jobs are due on the same tick. A poll that falls due while the long job is already running still waits for all of it.',
              },
            ],
          },
        ],
      },
      {
        t: 'worked',
        title: 'Slicing the thermostat display for a time-triggered loop',
        problem:
          'The thermostat moves to the time-triggered dispatcher above. The display has 25 lines and a full redraw takes 40 ms; assume every line costs the same, so one line takes 40 ÷ 25 = 1.6 ms. The display must be redrawn every 250 ms. The other jobs are `poll_button` (0.1 ms every 10 ms) and `read_sensor` (2 ms every 100 ms), and the button must be serviced within 20 ms. Plan the sliced display job and check the timing.',
        steps: [
          {
            ask: 'How often must the sliced display job run to finish a redraw every 250 ms?',
            md: '25 lines in 250 ms is one line every 250 ÷ 25 = **10 ms**. The display job becomes `draw_one_line` with a 10 ms period, and it keeps a line counter that wraps from 24 back to 0.',
          },
          {
            ask: 'What fraction of the processor do the three jobs use?',
            md: 'Divide each execution time by its period and add: 0.1/10 + 2/100 + 1.6/10 = 0.01 + 0.02 + 0.16 = **0.19**, or 19 %. The display share is 0.16 either way (40/250 before slicing), so the total load has not changed. Only the longest single job got shorter.',
          },
          {
            ask: 'What is the worst-case wait for `poll_button` now?',
            md: 'In the worst case both other jobs fall due on the same tick and run first: 2 + 1.6 = **3.6 ms**. Before slicing, the display alone could hold the button off for 40 ms.',
          },
          {
            ask: 'Does the button requirement hold, and does the poll stay on its 10 ms grid?',
            md: '3.6 ms is well inside 20 ms and shorter than the 10 ms poll period, so no poll ever runs a whole period late. Offsets like the ones in the job table above reduce the worst case further.',
          },
        ],
        takeaway:
          'Slicing keeps the total load the same (19 % here) and shrinks the longest single job, which is what the cooperative timing rule cares about. The price is a display job that has to remember where it was.',
      },

      {
        t: 'callout',
        kind: 'decision',
        title: 'When bare metal is the right answer',
        md: `Choose a superloop or time-triggered loop when **all** of these hold:

- you have a handful of jobs;
- every job is short, or can be sliced without much trouble;
- the deadlines are loose relative to the loop time, or are met inside ISRs;
- RAM is small (each RTOS task needs its own stack);
- you value being able to list every possible execution order.

Many safety-critical and many security-critical firmwares are built this way on purpose.

Move to a preemptive RTOS when any of these is true:

- a job must block waiting for something (a network stack, a file system, a slow bus), and slicing it by hand would turn it inside out;
- unrelated modules keep needing edits to meet each other's deadlines;
- several deadlines differ by orders of magnitude.

The RTOS doesn't make the system faster. What it does is let urgent work interrupt non-urgent work without the non-urgent code having to be written around it. The cost is a new class of concurrency bugs.`,
      },

      {
        t: 'predict',
        q: 'A superloop runs `A()` (1 ms), `B()` (8 ms), `C()` (1 ms) in that order. A UART receives a byte every 5 ms into a one-byte hardware register, and `C()` is the function that reads it. Nothing uses interrupts. What happens?',
        choices: [
          {
            t: 'All bytes are received; the loop is fast enough on average.',
            why: "The average doesn't help you here. The receive register holds one byte, and a second byte arrives before the loop gets back to the function that empties it.",
          },
          {
            t: 'About every second byte is overwritten before it is read.',
            ok: true,
            why: 'One pass takes 1 + 8 + 1 = 10 ms, so `C()` reads the register every 10 ms while a new byte lands every 5 ms. The hardware overwrites the unread byte (and sets an overrun flag if it has one).',
          },
          {
            t: 'The UART waits for `C()` because the register is still full.',
            why: 'A plain UART has no flow control unless you wire and enable RTS/CTS. The sender keeps sending whether or not the receiver has read the last byte.',
          },
        ],
        reveal:
          'The worst-case service interval is the whole loop pass, which here is 10 ms. Anything that can arrive more often than that needs one of three things: a faster loop, hardware buffering (a FIFO or DMA), or an interrupt that moves each byte into a software buffer as it arrives.',
      },

      {
        t: 'widget',
        name: 'timer-lab',
        props: { mode: 'timer' },
        title: 'Where the tick comes from',
        caption:
          'Set the prescaler and the compare value so that the input clock gives you a 1 ms period. A time-triggered loop and an RTOS both build on this same timer.',
      },

      {
        t: 'exercise',
        prompt:
          'A time-triggered cooperative system has three jobs with worst-case execution times: `poll_button` 0.2 ms (every 10 ms), `read_sensor` 3 ms (every 100 ms), `log_to_flash` 12 ms (every 1000 ms). Nothing is preempted. What is the worst-case delay, in ms, between `poll_button` becoming due and it starting to run? Assume the worst case is that both other jobs became due just before it and run first.',
        hints: [
          "Once a job has started, can the dispatcher stop it to run the button poll? If it can't, what does the poll have to wait for?",
          'Is one long job the worst thing that can be in front of the poll, or can more than one job be due at the same moment?',
          'Both other jobs run to completion before the poll starts, so add their two execution times.',
        ],
        answer: { type: 'number', value: 15, tol: 0.1, unit: 'ms' },
        solution: `In the worst case, \`read_sensor\` (3 ms) and \`log_to_flash\` (12 ms) both run before the poll: 3 + 12 = **15 ms**.

That's longer than the button's 10 ms period. So once a second a poll runs a period and a half late, and the next one follows almost at once (the dispatcher catches up because it adds the period to the previous due time).

Two things go wrong as a result. For 15 ms nobody looked at the pin, so a press shorter than that can be missed. And any debounce logic that assumes samples 10 ms apart is fed two samples a fraction of a millisecond apart.

You can fix this without an RTOS in three ways: put the button on an interrupt, slice the flash write into pieces shorter than a few ms, or give the jobs offsets so the two long ones never land on the same tick. The offsets alone only reduce the worst case to 12 ms, which is still too long, so you need the slicing anyway.`,
      },

      {
        t: 'widget',
        name: 'c-lab',
        title: 'Bench-MCU: an ISR sets a flag, the loop consumes it',
        props: {
          title: 'Foreground/background on Bench-MCU',
          prompt: `Bench-MCU's TIMER0 counts down once per simulated tick and can raise \`IRQ_TIMER\`. Complete the program so that:

- \`timer_isr\` acknowledges the timer (write 1 to \`TIM_STATUS\`) and sets \`tick_flag\`. It must do nothing else.
- the main loop, each time it sees the flag, clears it, toggles GPIO pin 0 with \`GPIO_TOGGLE\`, and counts one tick.
- after **5** ticks it stops the timer and prints \`ticks=5\`.

The loop also counts how many times it went round (\`spins\`). The timer period is 50 simulated ticks, so a loop that is really paced by the timer goes round many times with nothing to do between two events. The last line of output reports whether that happened; a loop that toggles without waiting for the flag, or an ISR that never acknowledges the timer, finishes far too soon and prints \`paced=no\`.

The interrupt model here is not cycle-accurate hardware: an interrupt is taken between statements, or between the load and the store of a statement that updates a variable in place.`,
          starter: C`#include <stdint.h>
#include <stdio.h>

volatile uint32_t tick_flag = 0;

void timer_isr(void) {
    /* TODO: acknowledge the timer, then record the event */
}

int main(void) {
    uint32_t ticks = 0;
    uint32_t spins = 0;               /* passes of the loop, busy or not */
    GPIO_DIR |= 1u << 0;              /* pin 0 is an output */
    irq_attach(IRQ_TIMER, timer_isr);
    TIM_LOAD = 50;                    /* one timer event every 50 simulated ticks */
    TIM_CTRL = 7;                     /* ENABLE | AUTO_RELOAD | IRQ_EN */
    irq_enable();

    while (ticks < 5) {
        spins++;
        /* TODO: if the flag is set, clear it, toggle pin 0, count a tick */
    }

    TIM_CTRL = 0;
    printf("ticks=%u\n", ticks);
    printf("paced=%s\n", spins > 30 ? "yes" : "no");
    return 0;
}
`,
          solution: C`#include <stdint.h>
#include <stdio.h>

volatile uint32_t tick_flag = 0;

void timer_isr(void) {
    TIM_STATUS = 1;                   /* write 1 to clear EXPIRED */
    tick_flag = 1;
}

int main(void) {
    uint32_t ticks = 0;
    uint32_t spins = 0;               /* passes of the loop, busy or not */
    GPIO_DIR |= 1u << 0;              /* pin 0 is an output */
    irq_attach(IRQ_TIMER, timer_isr);
    TIM_LOAD = 50;                    /* one timer event every 50 simulated ticks */
    TIM_CTRL = 7;                     /* ENABLE | AUTO_RELOAD | IRQ_EN */
    irq_enable();

    while (ticks < 5) {
        spins++;
        if (tick_flag) {
            tick_flag = 0;
            GPIO_TOGGLE = 1u << 0;
            ticks++;
        }
    }

    TIM_CTRL = 0;
    printf("ticks=%u\n", ticks);
    printf("paced=%s\n", spins > 30 ? "yes" : "no");
    return 0;
}
`,
          tests: [
            {
              name: 'five timer events counted, each paced by the timer, pin 0 toggled five times',
              stdout: 'ticks=5\npaced=yes\n',
              regs: { GPIO_OUT: 1 },
              noWarning: ['write-1-to-clear', 'write-only'],
            },
          ],
          hints: [
            'Start with two questions. What keeps the timer interrupt pending after the handler has run? And how does the loop find out that the handler ran at all?',
            "The ISR needs exactly two statements. `TIM_STATUS` is write-1-to-clear, and the flag is an ordinary assignment. If you don't clear `EXPIRED`, the interrupt stays pending, the ISR runs again as soon as it returns, and you get `paced=no`.",
            'In the loop you want `if (tick_flag) { tick_flag = 0; GPIO_TOGGLE = 1u << 0; ticks++; }`. Five toggles starting from 0 leave the pin at 1.',
          ],
          explain:
            "The ISR is two statements long, and the loop decides when the work happens. It matters that you clear the flag *before* doing the work. If another tick arrives during the work, the flag is set again and the next pass sees it. If you cleared the flag after the work, you'd erase that tick.",
        },
      },

      `## A harder case: where does it break?

Here's a situation to reason about. You have an existing bare-metal product built as a time-triggered loop, with a 1 ms tick and six jobs that all take under 0.5 ms.

A new feature must fetch a configuration file over a serial modem. The modem library has one call, \`modem_get_file()\`, and it blocks until the transfer completes. That's typically 2 s, and up to 30 s on a bad line.`,
      {
        t: 'exercise',
        prompt:
          'List what goes wrong if you call `modem_get_file()` as a seventh job, and give two different ways to make the system work. Which one changes the least existing code?',
        hints: [
          'Think back to the timing rule for a cooperative system. How long is the longest job allowed to be?',
          'One way keeps the bare-metal structure and changes the modem code. The other keeps the modem code as it is and changes the structure around it.',
        ],
        solution: `If you call it as a job, it holds the processor for up to 30 s, and every other job stops for that time. The button is dead and the sensor isn't sampled. If a hardware watchdog is fed from the loop, the device resets in the middle of the transfer.

**Option 1: stay bare-metal.** You rewrite the transfer as a non-blocking state machine that does a small step per call (send request → wait for bytes → store chunk → …), with a UART ISR buffering the received bytes. For this you need the library's source or a non-blocking API, and it takes real work to get right.

**Option 2: add a preemptive kernel.** You run the modem call in its own low-priority task with its own stack. It can block for 30 s, and the scheduler runs the other jobs whenever they're due. The existing six jobs move into one periodic high-priority task almost unchanged.

Option 2 changes the least existing code. A blocking library that can't be sliced is the classic reason projects adopt an RTOS. The price is that the modem task and the old jobs can now interleave at any instruction, so every variable they share must be protected.`,
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Adding a long job to a loop that feeds a watchdog',
        md: `On a real board, the first sign of a job that runs too long is often a reset. If the loop feeds a hardware watchdog, a blocking call that outlasts the watchdog timeout restarts the device partway through. If the job runs again straight after start-up, the board can end up resetting over and over.

- Before you add the job, compare its worst-case time (up to 30 s for the modem call) with the watchdog timeout in your own configuration.
- Try it first on a development board with a debugger or serial console attached, so that a reset loop is something you can see and stop.
- Keep the watchdog enabled while you test. Turning it off hides the symptom and also removes the recovery path for a device in the field.
- Keep a known-good image you can flash back if the new build won't stay up long enough to be updated.`,
      },

      {
        t: 'refs',
        items: [
          {
            title: 'Mastering the FreeRTOS Real Time Kernel (book source, FreeRTOS on GitHub)',
            url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel-Book',
            note: 'Read the opening chapters for a comparison of super-loop designs with a multitasking kernel.',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'A superloop calls four functions with worst-case times 1 ms, 6 ms, 2 ms and 15 ms. No interrupts are used. What is the longest time any one input can go unexamined?',
        kind: 'concept',
        choices: [
          {
            t: 'About 24 ms',
            ok: true,
            why: 'Each function gets the processor once per pass, and a pass takes the sum of all four worst cases: 1 + 6 + 2 + 15 = 24 ms.',
          },
          {
            t: '15 ms, the longest single function',
            why: 'The longest function is the largest single contribution, but the other functions also run before the loop comes back to the same input.',
          },
          {
            t: '6 ms, the average',
            why: 'A timing guarantee is about the worst case. An average tells you nothing about the pass in which the slow path is taken.',
          },
        ],
      },
      {
        q: 'You move a button from polling to an interrupt that only sets a flag; the superloop checks the flag. Which statement is true?',
        kind: 'concept',
        choices: [
          {
            t: 'Short presses are no longer missed, but the response still waits up to one loop pass.',
            ok: true,
            why: 'The hardware latches the edge and the ISR records it in RAM straight away. The handling code runs when the loop next reaches the flag test.',
          },
          {
            t: 'The response is now immediate, because the interrupt runs the button handling the moment the pin changes.',
            why: 'Only the ISR runs promptly. The code that does the responding is still in the loop, and it still waits its turn.',
          },
          {
            t: 'Nothing changes; a flag is just polling with extra steps.',
            why: 'There is a real difference. A pin level can come and go between two polls, while a latched flag stays set until the loop clears it.',
          },
        ],
      },
      {
        q: 'Why must `button_event` be declared `volatile` here?',
        code: C`static bool button_event;
void button_isr(void) { button_event = true; }
int main(void) {
    for (;;) {
        while (!button_event) { }
        button_event = false;
        handle_button();
    }
}`,
        kind: 'code',
        choices: [
          {
            t: 'Without it the compiler may load the flag once and loop forever on the cached value.',
            ok: true,
            why: 'Inside the inner loop, nothing the compiler can see writes the variable. An optimiser is therefore entitled to hoist the read out of the loop, which means doing it once before the loop starts. `volatile` forces a real memory read every time.',
          },
          {
            t: 'Without it the variable is private to `main()`, so the compiler discards the write made in the ISR.',
            why: '`volatile` puts no restriction on who may write the variable. It changes how the compiler treats reads and writes, and it has nothing to do with access rights.',
          },
          {
            t: 'It joins the test of the flag and the clear that follows into one atomic step, so no press is lost between them.',
            why: "`volatile` doesn't make any sequence of operations indivisible. An interrupt can still arrive between the test and the clear.",
          },
        ],
      },
      {
        q: 'In a time-triggered cooperative scheduler, why is the next due time computed as `next_due += period` rather than `next_due = now + period`?',
        kind: 'code',
        choices: [
          {
            t: 'So that a late start does not push every later activation back; the average rate stays exact.',
            ok: true,
            why: 'When you anchor to the previous due time, lateness doesn\'t accumulate, so the average rate stays exact. When you anchor to "now", each delay is added permanently.',
          },
          {
            t: 'Because `now` is written by the timer ISR and cannot be read safely from the main loop.',
            why: 'On a 32-bit MCU an aligned 32-bit read is a single load, so reading it is safe. The reason has to do with drift, and access has no part in it.',
          },
          {
            t: 'It makes the job run sooner than its period when the system is idle.',
            why: 'The job still runs once per period. What changes is whether errors accumulate from one activation to the next.',
          },
        ],
      },
      {
        q: 'Which requirement is the strongest sign that a bare-metal cooperative design should be replaced by a preemptive RTOS?',
        kind: 'arch',
        choices: [
          {
            t: 'A third-party stack that blocks for seconds inside one call must coexist with millisecond deadlines.',
            ok: true,
            why: "You can't slice a blocking call without rewriting it, and while it blocks, nothing else in a cooperative system runs. Giving it its own preemptible task is the direct fix.",
          },
          {
            t: 'The product must blink an LED at 1 Hz while sampling a sensor every 100 ms, so two things happen "at once".',
            why: 'Two short periodic jobs are exactly what a time-triggered loop handles well, and it does so with less RAM and fewer failure modes.',
          },
          {
            t: 'The code base has grown past a few thousand lines, split across a dozen modules by different authors.',
            why: "Size on its own doesn't create a timing problem. Many large firmwares are cooperative. What matters is whether the jobs can be kept short.",
          },
          {
            t: 'The MCU has plenty of spare flash, so a kernel would cost nothing that is needed elsewhere.',
            why: "Spare flash makes a kernel affordable, but being able to afford something isn't a reason to add it. The reason has to come from the timing and blocking behaviour of the jobs.",
          },
        ],
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 2
  {
    id: 'rtos-sched-models',
    title: 'Cooperative versus preemptive scheduling',
    minutes: 35,
    summary:
      'Who decides when a task stops running, the task itself or the kernel? We look at both answers and what each one costs.',
    skills: ['rtos-sk-sched-predict'],
    blocks: [
      `## What the two scheduling models trade

When several jobs share one processor, something has to decide when one job stops and another starts. There are two answers. In a **cooperative** scheduler, a task keeps the processor until it gives it up. In a **preemptive** scheduler, the kernel can take the processor away at any time.

Which one you pick sets two things: how quickly urgent work can start, and how much protection shared data needs.

Each model has a real advantage. With a cooperative scheduler, the code between two yield points (the places where a task gives up the processor) can't be interrupted by another task. That lets you avoid much of the locking a preemptive system needs, along with the deadlocks that come with locking. With a preemptive scheduler, an urgent task such as motor control can run within 50 µs of its timer, whatever the logging code is doing.

The costs differ in the same way. We'll keep coming back to one example in this lesson: a motor controller that also logs to an SD card whose writes sometimes take 200 ms. The design has to pick one model and accept its cost.`,

      `## Tasks and the scheduler

First, two terms. A [[Task]] is a function that normally never returns, with **its own stack**.

The stack is what makes the rest possible. Because a task has its own stack, the processor can stop executing it in the middle of any function, run something else, and later carry on exactly where it left off. All the local variables and return addresses are still sitting on that task's stack.

The [[Scheduler]] is the kernel code that decides which task gets the processor. The two families of scheduler differ in one thing only: **when the scheduler is allowed to make that decision.**

| | Cooperative | Preemptive |
|---|---|---|
| A task stops running when… | it calls a yield or blocking function | that, **or** an interrupt makes a higher-priority task ready |
| Latency for an urgent task | up to the longest stretch any task runs without yielding | interrupt latency + context switch time |
| Shared data between tasks | safe between yield points | unsafe at every instruction unless protected |
| Typical bugs | one task hogs the CPU; everything stalls | races, deadlocks, priority inversion |
| Stack per task | yes | yes |

How is a cooperative RTOS different from the bare-metal dispatcher of the previous lesson? In one useful way. Because each task has its own stack, a task can yield from *inside* nested function calls and resume there. The long modem transfer from last time can call \`yield()\` in its inner loop without being rewritten as a state machine.`,
      {
        t: 'check',
        questions: [
          {
            q: 'A cooperative RTOS runs the highest-priority ready task whenever the running task yields. Logger runs up to 15 ms between yields, Comms up to 6 ms, and Alarm (the highest priority) needs 2 ms once it starts. What is the longest time from Alarm becoming ready to Alarm finishing?',
            kind: 'concept',
            choices: [
              {
                t: '17 ms',
                ok: true,
                why: 'In the worst case Alarm becomes ready just after Logger starts a 15 ms stretch. When Logger yields, Alarm is the highest-priority ready task, so it runs next and finishes 2 ms later: 15 + 2 = 17 ms.',
              },
              {
                t: '23 ms',
                why: 'That adds a Comms stretch too, as if every task took a turn first. With priority-based selection, only the task already running when Alarm becomes ready can hold it up.',
              },
              {
                t: '2 ms',
                why: 'That would need the kernel to take the processor from Logger the moment Alarm became ready. A cooperative kernel waits for the running task to yield.',
              },
              {
                t: '8 ms',
                why: 'Comms has the shorter stretch, but nothing guarantees Comms is the task running when Alarm becomes ready. The worst case uses the longest stretch any task can run.',
              },
            ],
          },
        ],
      },

      `## What preemption physically is

It's natural to picture preemption as two things running at once. It doesn't involve a second processor. It's this sequence on one processor:

1. An interrupt fires (the tick timer, or a peripheral).
2. The ISR, or a kernel call made from it, moves some task from "waiting" to "ready".
3. Before returning from the interrupt, the kernel compares that task's priority with the priority of the running one.
4. If it's higher, the kernel saves the running task's registers on its stack, loads the other task's registers from *its* stack, and returns from the interrupt **into the other task**.

The interrupted task has no idea this happened. It resumes later with every register as it was.

That's why preemption can happen between any two machine instructions. It's also why a C statement such as \`count++\`, which the processor carries out as a load, an add and a store, can be split in the middle.`,
      {
        t: 'figure',
        caption:
          'One preemption on a single core, following the four steps above. Widths are illustrative, not to scale, and the switch back to L when H blocks is drawn as a single line.',
        svg: `<svg viewBox="0 0 700 300" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <text x="105" y="67" text-anchor="end" fill="currentColor">task L</text>
  <text x="105" y="127" text-anchor="end" fill="currentColor">kernel</text>
  <text x="105" y="187" text-anchor="end" fill="currentColor">task H</text>
  <rect x="120" y="50" width="120" height="24" fill="var(--sig1)" fill-opacity="0.25" stroke="currentColor"/>
  <text x="180" y="67" text-anchor="middle" fill="currentColor">L runs</text>
  <rect x="240" y="110" width="100" height="24" fill="var(--warn-soft)" stroke="currentColor"/>
  <text x="290" y="127" text-anchor="middle" fill="currentColor">1. ISR</text>
  <rect x="340" y="110" width="120" height="24" fill="var(--warn-soft)" stroke="currentColor"/>
  <text x="400" y="127" text-anchor="middle" fill="currentColor">2, 3. switch</text>
  <rect x="460" y="170" width="140" height="24" fill="var(--sig2)" fill-opacity="0.25" stroke="currentColor"/>
  <text x="530" y="187" text-anchor="middle" fill="currentColor">4. H runs</text>
  <rect x="600" y="50" width="85" height="24" fill="var(--sig1)" fill-opacity="0.25" stroke="currentColor"/>
  <text x="642.5" y="67" text-anchor="middle" fill="currentColor">L resumes</text>
  <line x1="240" y1="74" x2="240" y2="110" stroke="var(--muted)" stroke-dasharray="4 3"/>
  <line x1="460" y1="134" x2="460" y2="170" stroke="var(--muted)" stroke-dasharray="4 3"/>
  <line x1="600" y1="74" x2="600" y2="170" stroke="var(--muted)" stroke-dasharray="4 3"/>
  <text x="232" y="96" text-anchor="end" fill="var(--muted)">interrupt</text>
  <text x="468" y="157" fill="var(--muted)">return into H</text>
  <text x="600" y="214" text-anchor="middle" fill="var(--muted)">H blocks</text>
  <text x="120" y="214" fill="var(--muted)">time →</text>
  <text x="20" y="240" fill="currentColor">1. An interrupt fires and the ISR makes H ready.</text>
  <text x="20" y="258" fill="currentColor">2. Before returning, the kernel compares priorities: H is higher than L.</text>
  <text x="20" y="276" fill="currentColor">3. It saves L's registers on L's stack and loads H's registers from H's stack.</text>
  <text x="20" y="294" fill="currentColor">4. The interrupt returns into H. L resumes later with every register as it was.</text>
</svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'Preemptive kernel, time slicing off. Task L (priority 1) is running. An ISR gives a semaphore that task M, also at priority 1, has been waiting for. What runs when the ISR returns?',
            kind: 'concept',
            choices: [
              {
                t: 'L carries on; M waits as Ready.',
                ok: true,
                why: 'The kernel switches only when the newly ready task has a higher priority than the running one. M is equal, and with slicing off nothing rotates equal priorities, so L keeps the processor until it blocks or yields.',
              },
              {
                t: 'M, because a task woken from an interrupt runs as the interrupt returns.',
                why: 'Being woken makes a task ready. Whether it runs at once depends on the priority comparison, and an equal priority does not win it.',
              },
              {
                t: 'M runs inside the ISR, then the interrupt returns to L.',
                why: 'Tasks never run inside an ISR. The ISR only moves M onto a ready list, and any switch happens as the interrupt returns.',
              },
            ],
          },
        ],
      },
      {
        t: 'ascii',
        caption:
          'Here are the same three tasks under each model. H is urgent and becomes ready at t=3. L is a long computation.',
        text: `Cooperative (L yields only at t=9)
t:  0 1 2 3 4 5 6 7 8 9 10 11
L:  # # # # # # # # # .  .  .
H:  . . . r r r r r r #  #  .      r = ready but waiting: 6 ticks of latency
                      ^ L finally yields

Preemptive (H has higher priority)
t:  0 1 2 3 4 5 6 7 8 9 10 11
L:  # # # . . # # # # #  #  .
H:  . . . # # . . . . .  .  .      runs the moment it is ready
          ^ interrupt makes H ready; kernel switches before returning`,
      },

      {
        t: 'widget',
        name: 'rtos-scheduler',
        props: { scenario: 'cooperative' },
        title: 'Cooperative: who is holding the processor?',
        caption: "Change how many ticks Compute runs between yields, and watch UI's start time move with it.",
      },
      {
        t: 'ascii',
        caption:
          'This is what the simulator shows with its starting values. UI (priority 3) needs 1 tick every 6 and must finish within 6. Compute (priority 1) runs 8 ticks, yields, and repeats. One column is one tick.',
        text: `tick:     0  1  2  3  4  5  6  7  8  9 10 11 12 13 14 15 16 17 18 19
runs:     U  C  C  C  C  C  C  C  C  U  C  C  C  C  C  C  C  C  U  U
UI due:   ^                 ^                 ^                 ^

release at  6: Compute is inside the chunk it started at tick 1; it yields after tick 8.
               UI runs in tick 9 and is done at 10: response 4 ticks. In time.
release at 12: Compute started a new chunk at tick 10 and yields after tick 17.
               UI runs in tick 18 and is done at 19: response 7 ticks. Deadline (18) missed.
release at 18: UI is already waiting when Compute yields, so it runs again in tick 19.`,
      },
      `The numbers in the trace matter less than the rule they show. UI's priority decided that it ran **next** each time, but only Compute decided **when** "next" was.

That's why the response time changes from release to release (1, 4, 7, 2 ticks): it depends on where in its chunk Compute happens to be when UI is released. The worst case is one whole chunk plus UI's own tick.`,
      {
        t: 'predict',
        q: 'Under a **preemptive** fixed-priority scheduler: task H (priority 3) blocks waiting for a timer that expires at t = 4 ms. Task M (priority 2) becomes ready at t = 1 ms and needs 5 ms of CPU. Task L (priority 1) is running from t = 0 and needs 10 ms. Which task is running at t = 5 ms, and how much CPU has M received by then?',
        choices: [
          {
            t: 'H is running; M has had 3 ms.',
            ok: true,
            why: 'L runs from 0 to 1. M preempts it at 1 and runs from 1 to 4. At 4 the timer makes H ready, and H preempts M. So at t = 5 H is running (unless it has already finished), and M has had 3 of its 5 ms.',
          },
          {
            t: 'M is running; it has had 4 ms because H must wait for M to finish.',
            why: 'In a preemptive scheduler a ready task never waits for a lower-priority one to finish. The switch happens in the interrupt that made the higher task ready.',
          },
          {
            t: 'L is running; tasks take turns.',
            why: 'Taking turns only applies between tasks of the same priority. A lower-priority task runs only when nothing above it is ready.',
          },
        ],
        reveal:
          'The rule for fixed-priority preemptive scheduling is short: **at every instant, the highest-priority ready task is the one running.** To predict a schedule, list the instants at which a task becomes ready or blocks, and apply the rule again at each one.',
      },
      {
        t: 'worked',
        title: 'Predicting a preemptive schedule event by event',
        problem:
          'Fixed-priority preemptive scheduling on one core, times in ms, context-switch time ignored. Task H (priority 3) needs 1 ms of CPU every 4 ms, released at 0, 4 and 8. Task M (priority 2) needs 2 ms every 8 ms, released at 0 and 8. Task L (priority 1) is released once at 0 and needs 3 ms. When does L finish, and how long does H ever wait? Then compare H with a cooperative kernel in which each task runs its whole job before yielding.',
        steps: [
          {
            ask: 'At t = 0 all three are ready. Who runs, and until when?',
            md: 'H has the highest priority, runs 0 to 1 and blocks. M is then the highest ready task and runs 1 to 3. L gets the processor at 3.',
          },
          {
            ask: 'What happens at t = 4?',
            md: 'H is released again. It is higher than L, so it preempts L at once and runs 4 to 5. L has had 1 ms (3 to 4) and still needs 2 ms.',
          },
          {
            ask: 'When does L finish, and how long did H wait?',
            md: 'L runs again from 5 and completes its last 2 ms at **t = 7**, before H and M are released at 8. Each H job started the instant it was released, so H waited **0 ms** and finished 1 ms after each release.',
          },
          {
            ask: 'Now make the kernel cooperative. What happens to the H job released at 4?',
            md: 'The start is the same (H 0 to 1, M 1 to 3), but L now runs its whole 3 ms, from 3 to 6. H, released at 4, waits until L yields at 6 and finishes at 7: **3 ms** after its release instead of 1 ms.',
          },
        ],
        takeaway:
          'List every instant at which a task is released or blocks, and at each one apply "the highest-priority ready task runs". The same list with "runs until it yields" gives the cooperative schedule, and the difference between the two is the latency the urgent task pays.',
      },
      {
        t: 'widget',
        name: 'rtos-scheduler',
        props: { scenario: 'preemptive' },
        title: 'Preemptive: apply the rule to a periodic task set',
        caption:
          'This is a different task set from the question above: three periodic tasks, all released at tick 0. Before you run it, apply the same rule tick by tick. With the starting priorities, Logger (6 ticks) runs ticks 0 to 5, Control runs ticks 6 to 8, and Sensor first runs in tick 9, four ticks after its deadline at tick 5.',
      },

      `## What preemption costs

Preemption gets the urgent task running on time. You pay for it in three places.

**RAM.** Every task needs a stack big enough for its deepest call chain plus, on most ports, a saved copy of the CPU registers. Ten tasks of 2 KB each come to 20 KB, which is most of the RAM of a small Cortex-M0+.

**Shared state.** In a cooperative system, the code between two yield points is effectively one indivisible step. In a preemptive system, another task can run between any two instructions. So every variable touched by more than one task (or by a task and an ISR) now needs a deliberate protection strategy.

**Analysis.** You find a cooperative system's worst case by reading the code for the longest run between yields. A preemptive system needs a schedulability argument (a later lesson covers that). It also has failure modes that depend on rare interleavings and may not appear in testing.`,
      {
        t: 'check',
        questions: [
          {
            q: 'You plan to move a product to a preemptive kernel on an MCU with 16 KB of RAM. The application already needs 5 KB for its own data, and the plan is six tasks with 2 KB stacks each. Ignoring task control blocks, what is the problem?',
            kind: 'arch',
            choices: [
              {
                t: 'It needs 17 KB, so it does not fit.',
                ok: true,
                why: "Six 2 KB stacks are 12 KB, and 12 + 5 = 17 KB. That is 1 KB more than the chip has, before the kernel's own structures are counted.",
              },
              {
                t: 'None: only the running task uses its stack, so one 2 KB stack is in use at a time.',
                why: 'A task keeps its stack for its whole life, because that is where its locals and saved registers wait while it is not running. All six are reserved at once.',
              },
              {
                t: 'None: tasks of equal priority can share one stack, leaving 1 KB spare.',
                why: 'Priority has nothing to do with stacks. A task can be preempted in the middle of a function, so its stack has to stay intact while other tasks run.',
              },
            ],
          },
        ],
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: '"Cooperative means I never need to think about concurrency"',
        md: `Two things break that belief.

First, **interrupts still preempt everything**. Data shared between an ISR and a task has the same hazards as before.

Second, "safe between yield points" only holds if you know where every yield point is. Suppose you're in the middle of updating a shared structure and you call a library function that yields internally (a driver that waits for a bus, or a logging call that blocks when its buffer is full). Another task now runs and sees the half-updated structure.

In cooperative code, *any function call you did not write is a possible yield point.*`,
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Motor control plus slow SD logging',
        md: `For the motor controller from the start of the lesson, the answer is **preemptive**, with the motor task at high priority and the logger at low priority.

Here's the reasoning. The 200 ms SD write is inside a library, so slicing it cooperatively isn't practical. And a 200 ms gap in a control loop is unacceptable.

The cost you accept is that the two tasks must exchange data through a queue or a protected buffer, never through bare shared variables.

There's an alternative that keeps the kernel out of the control path entirely: run the control law in a timer ISR and everything else in a superloop. That's a perfectly good design when there is exactly one urgent activity.`,
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Switching a working product to preemption',
        md: `Turning \`configUSE_PREEMPTION\` from 0 to 1 is a one-line change, and it changes the rules for every variable that two tasks share. A race that corrupts a record which is then saved to flash survives every reset, so a unit can stay broken even after you roll the build back.

- Before you flip it, list the data each task shares with others and protect it (a queue, a mutex or a critical section).
- Make the change on a development unit first, with nothing else changed in the same build, so a new fault has one cause.
- Keep the last known-good image and check that you can flash it back.
- Roll the new build out to a few units before the rest.`,
      },

      {
        t: 'exercise',
        prompt:
          'A cooperative system has three tasks. Each runs a loop body and then yields. Worst-case loop-body times are: UI 4 ms, comms 9 ms, control 1 ms. Tasks are run round-robin. What is the worst-case time in ms from the control task yielding to it running again?',
        hints: [
          'After control yields, which tasks get a turn before control runs again?',
          'In the worst case each of the other two runs one full loop body, so add those two times.',
        ],
        answer: { type: 'number', value: 13, tol: 0.1, unit: 'ms' },
        solution: `After control yields, UI (4 ms) and comms (9 ms) each take a turn, so control waits 4 + 9 = **13 ms**.

That means the control task can't run more often than once every 14 ms in the worst case (13 ms of waiting plus its own 1 ms). If the control law needs 5 ms periods, you have two choices: comms must yield more often inside its body, or the system must be preemptive.`,
      },
      {
        t: 'worked',
        title: 'Placing yield points so control keeps its rate',
        problem:
          "A cooperative round-robin system runs three tasks, each doing a loop body and then yielding. UI's body takes 6 ms, comms' body takes 10 ms, and control's takes 0.5 ms. Control must start at least once every 4 ms. You may add extra yield points inside UI and comms. Decide where.",
        steps: [
          {
            ask: 'How far apart are two starts of control today?',
            md: 'Between two starts of control, control runs, then UI, then comms: 0.5 + 6 + 10 = **16.5 ms**, about four times too long.',
          },
          {
            ask: 'How much time can UI and comms use between two starts of control?',
            md: 'Control itself takes 0.5 ms of the 4 ms, so one turn of UI plus one turn of comms must fit in 4 − 0.5 = **3.5 ms**.',
          },
          {
            ask: 'How would you split the two bodies?',
            md: 'One split that fits: yield in UI every 1.5 ms (6 ÷ 1.5 = 4 chunks) and in comms every 2 ms (10 ÷ 2 = 5 chunks). A round is then 0.5 + 1.5 + 2 = **4.0 ms**, exactly on the limit. Cut the chunks further if you want margin.',
          },
          {
            ask: 'What does this cost UI and comms?',
            md: 'Each now advances one chunk per 4 ms round. A full UI body takes 4 rounds = 16 ms and a full comms body takes 5 rounds = 20 ms. And every new yield is a place where another task can see data that UI or comms is partway through updating, so check what each one holds at that point.',
          },
        ],
        takeaway:
          'In a cooperative round-robin, the gap between two turns of one task is the sum of the longest stretches of all the others. You meet a rate by shortening those stretches, and every yield you add is a new point to check for shared data.',
      },

      {
        t: 'exercise',
        prompt:
          'Read this FreeRTOS code, written for a **single-core** MCU with preemption enabled, a 1 kHz tick and `configUSE_TIME_SLICING` set to 0. Both tasks are created at priority 2. `fast_task` must toggle the pin every 1 ms. On the board the pin toggles once and then never again. Explain why, and name the smallest change that fixes it.',
        code: C`static void crunch_task(void *arg)
{
    for (;;) {
        compute_fft();             /* 30 ms of pure computation, no blocking calls */
    }
}

static void fast_task(void *arg)
{
    for (;;) {
        gpio_set_level(PIN, !gpio_get_level(PIN));
        vTaskDelay(pdMS_TO_TICKS(1));
    }
}`,
        hints: [
          'When the delay in `fast_task` expires, which state does the task move to? Is being in that state enough to get the processor?',
          'Preemption only happens for a task of *higher* priority than the running one. What is the only other mechanism that could take the CPU away from `crunch_task`, and is it available here?',
          'With time slicing off and equal priorities, `crunch_task` keeps the CPU until it blocks or yields. Look at its loop: does it ever do either?',
        ],
        answer: {
          type: 'text',
          accept: ['priorit'],
          nudge: 'Think about what the scheduler compares when fast_task becomes ready.',
        },
        solution:
          "`fast_task` toggles the pin once and blocks for one tick, so `crunch_task` runs. At the next tick `fast_task` becomes Ready. But Ready is not the same as Running. `fast_task` isn't *higher* than the running task, so there's no preemption. And with time slicing off, the kernel doesn't rotate equal priorities either. `crunch_task` never blocks and never yields, so `fast_task` waits for ever.\n\nThe smallest fix is to **give `fast_task` a higher priority than `crunch_task`.** A task that is short and urgent belongs above a task that is long and patient.\n\nThere are two things you should know before you trust what you see on a board.\n\nFirst, with time slicing **on** (the FreeRTOS default, and fixed on in ESP-IDF) the original code appears to work, because the tick that makes `fast_task` ready also rotates the equal-priority tasks. That's luck and it isn't design. It lasts only until another task joins priority 2 and takes its turn in the rotation.\n\nSecond, a 1 ms delay needs a tick of at least 1 kHz. At the 100 Hz ESP-IDF default, `pdMS_TO_TICKS(1)` is 0 ticks and the call doesn't block at all.",
      },

      `## A harder case: a bug that arrives with a print statement

Here's the situation. A cooperative system has worked for two years. Then a diagnostic is added that prints a 2 KB table over a 9600 baud UART. It uses a blocking \`uart_write()\` that yields while it waits for the transmit buffer to drain.

After the change, field units occasionally report a corrupted configuration record.`,
      {
        t: 'exercise',
        prompt:
          'The configuration module updates a 3-field record like this: write field A, call `diag_print()`, write fields B and C. Explain the corruption, and give a rule the team could adopt to prevent this class of bug in cooperative code.',
        hints: [
          'How long does it take to send 2 KB at 9600 baud, and what is the task doing during that time?',
          'While this task is waiting, which other tasks might read the record, and what would they find in it?',
        ],
        solution:
          'Let\'s work out the time first. At 9600 baud with 10 bits per byte, 2048 bytes take about 2.1 s. `uart_write()` yields while it waits, so for two seconds other tasks run while the record has a new A but old B and C.\n\nAny task that reads or saves the record in that window gets an inconsistent mix. If the task that saves it writes it to flash, the corruption becomes permanent.\n\nA rule the team could adopt: **no call that may yield between the first and last write of a shared structure.** In practice you build the new record in a local variable, then copy it into the shared location in one step with no calls in between. Under a preemptive kernel the same rule becomes "protect the whole update with a mutex or critical section".',
      },
    ],
    quiz: [
      {
        q: 'What is the one thing that distinguishes a preemptive scheduler from a cooperative one?',
        kind: 'concept',
        choices: [
          {
            t: 'The kernel can switch tasks at an interrupt, without the running task asking.',
            ok: true,
            why: 'Tasks have their own stacks and priorities in both models. Only in the preemptive one can a task lose the CPU without asking to.',
          },
          {
            t: 'A preemptive scheduler divides processor time equally among all tasks, whatever their priorities.',
            why: 'Equal sharing is time slicing between tasks of equal priority, and it is an optional extra. A preemptive scheduler can run one task almost all the time if that task has the highest priority.',
          },
          {
            t: 'Cooperative schedulers do not need a stack per task.',
            why: 'A task that can pause inside nested calls needs its own stack in either model. A run-to-completion dispatcher does avoid per-task stacks, but that is a different structure.',
          },
        ],
      },
      {
        q: 'Fixed-priority preemptive, single core. Task A (prio 5) is blocked on a queue. Task B (prio 3) is running. An ISR puts an item in the queue. When the ISR returns, what runs?',
        kind: 'concept',
        choices: [
          {
            t: 'Task A, provided the ISR requested a context switch on exit.',
            ok: true,
            why: 'The queue write makes A ready. A is higher than B, so when the ISR asks for it, the kernel switches as part of the interrupt return.',
          },
          {
            t: 'Task B carries on until it blocks or yields, and only then does A run.',
            why: "That would be cooperative behaviour. Under preemption, a ready higher-priority task doesn't wait for the running one to block.",
          },
          {
            t: 'Whichever task has been waiting longest.',
            why: "Waiting time isn't part of the fixed-priority rule. Priority alone decides, and waiting time only orders tasks of equal priority.",
          },
        ],
      },
      {
        q: 'In a preemptive system, why can this lose counts when two tasks call it?',
        code: C`void record_event(void) { event_count++; }`,
        kind: 'code',
        choices: [
          {
            t: "The increment is a load, an add and a store; a switch between them lets one task overwrite the other's result.",
            ok: true,
            why: "Both tasks can load the same old value. Whichever one stores second then erases the first one's increment.",
          },
          {
            t: 'Each task gets its own copy of the function and of `event_count`, so the two counts are never added together.',
            why: 'Function code lives once in flash and every task shares it. What each task has of its own is a stack. It has no private copy of the code or of global variables.',
          },
          {
            t: '`event_count` is not `volatile`, so each task only ever updates a copy cached in a register.',
            why: "A global is written back to RAM by the end of the function, with or without `volatile`. And `volatile` only forces real reads and writes. It doesn't join them into one indivisible step, so the interleaving problem remains.",
          },
        ],
      },
      {
        q: 'A cooperative design is being considered for a product with strict certification requirements. Which property is its real advantage?',
        kind: 'arch',
        choices: [
          {
            t: 'Task switches happen only at known points, so the interleavings can be enumerated.',
            ok: true,
            why: 'Reviewers can list the yield points one by one. Under preemption a switch may happen at any instruction, and nobody can list those interleavings by hand.',
          },
          {
            t: 'It responds to urgent events faster than a preemptive design, because no time is lost to context switches.',
            why: 'It responds more slowly, because an urgent task has to wait for whichever task is running to yield.',
          },
          {
            t: 'It uses no RAM for task stacks, because only one task is ever active at a time.',
            why: 'Each cooperative task that can yield in the middle of a function still needs a stack of its own.',
          },
        ],
      },
      {
        q: 'Which change turns a responsive preemptive system into one that behaves cooperatively by accident?',
        kind: 'arch',
        choices: [
          {
            t: 'Giving every task the same priority and turning time slicing off.',
            ok: true,
            why: 'With equal priorities no task is ever "higher" than another, and without slicing the running task keeps the CPU until it blocks or yields.',
          },
          {
            t: 'Raising the tick rate from 100 Hz to 1 kHz, so that the kernel is busy in the tick interrupt.',
            why: "A faster tick makes delays finer and slices shorter. It doesn't remove preemption.",
          },
          {
            t: 'Passing all data through queues instead of global variables, so tasks only switch at queue calls.',
            why: 'Queues change how data moves between tasks. They have no effect on when the scheduler may switch.',
          },
        ],
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 3
  {
    id: 'rtos-freertos-arch',
    title: 'FreeRTOS architecture: what the kernel is made of',
    minutes: 50,
    summary:
      "We open up the kernel: task control blocks, per-task stacks, ready lists, the tick, the idle task, the port layer, heap schemes and configuration. Then we look at how ESP-IDF's FreeRTOS differs.",
    skills: ['rtos-sk-config'],
    blocks: [
      `## Why you need a model of the kernel

FreeRTOS is a small real-time kernel that is compiled into your application. In this lesson we'll look at what it keeps in memory and how the parts work together: task control blocks, per-task stacks, ready lists, the tick, the idle task, the port layer, the heap and the configuration.

Why learn the inside of it? Because almost every RTOS problem is debugged against this model. And FreeRTOS is small enough that you can learn the whole of it.

There's a second reason. Ports differ in details that the source code doesn't show. For example, \`xTaskCreate(worker, "worker", 512, NULL, 5, NULL)\` works on an STM32, but the identical line on an ESP32 crashes with a stack overflow the first time the task calls \`printf\`. The part on ESP-IDF differences below explains why.`,

      `## The kernel is a library plus three interrupts

FreeRTOS isn't a separate program that your code runs on top of. It's a few C files (\`tasks.c\`, \`queue.c\`, \`list.c\`, optionally \`timers.c\`, \`event_groups.c\`, \`stream_buffer.c\`) compiled into your application, plus a small **port layer**, which is the part written for your particular CPU and compiler.

On a typical MCU port there's no separate "kernel mode" memory either. Kernel data structures are ordinary RAM in the same address space as your code.

These are the **kernel objects** you'll meet, and what each one is in memory:

| Object | What it is in memory |
|---|---|
| Task | a task control block (TCB) and a stack |
| Queue | a control structure plus a storage area of \`length × item_size\` bytes |
| Semaphore, mutex | a queue with item size 0 (the "count" is the number of items) |
| Event group | one word of bits plus a list of waiting tasks |
| Software timer | a callback and a period, serviced by a kernel "timer daemon" task |
| Stream / message buffer | a byte ring buffer for one writer and one reader |`,

      `## The task control block and the stack

Let's start with the task, since everything else serves it. For each task the kernel allocates two blocks of RAM:

- the **[[Task control block]] (TCB)**: a struct holding the saved stack pointer, the priority, the task name, list links that place the task in exactly one state list, and bookkeeping (base priority for inheritance, notification value, optional stack-limit fields);
- the **stack**: an array used for the task's function calls and locals and, while the task isn't running, for the saved CPU registers.

The first field of the TCB is the saved top-of-stack pointer, and that layout is deliberate. The port's assembly code can find a task's saved stack pointer by reading the word at the address held in the global \`pxCurrentTCB\`. It doesn't need to know anything else about the struct.`,
      {
        t: 'ascii',
        caption:
          "This is what exists in RAM for two tasks. Only one task's registers are in the CPU at a time. Every other task's registers are parked on its own stack.",
        text: `pxCurrentTCB ──────────────┐
                           ▼
 TCB "sample"          TCB "log"
 ┌──────────────┐      ┌──────────────┐
 │ pxTopOfStack ─┼─┐    │ pxTopOfStack ─┼─┐
 │ state list   │ │    │ state list   │ │
 │ priority 5   │ │    │ priority 2   │ │
 │ pxStack (base)│ │    │ pxStack (base)│ │
 │ name         │ │    │ name         │ │
 └──────────────┘ │    └──────────────┘ │
                  ▼                     ▼
 stack "sample"        stack "log"
 ┌──────────────┐ high ┌──────────────┐
 │ call frames  │      │ call frames  │
 │ locals       │      │ locals       │
 │ ............ │      │ saved regs   │ ◄ top of stack while not running
 │ (unused)     │      │ (unused)     │
 │ (unused)     │      │ (unused)     │ ◄ high-water mark = least free ever seen
 └──────────────┘ low  └──────────────┘`,
      },
      {
        t: 'widget',
        name: 'stack-heap',
        props: {},
        title: 'One stack, stepping through calls',
        caption:
          "Step a program and watch the frames grow downward. Now picture one of these stacks per task. Each one must be big enough for that task's deepest call chain, and nothing stops a task that goes deeper from writing into whatever sits below its stack.",
      },

      `## Ready lists: how "pick the next task" is fast

The scheduler has to choose a task often, so the choice has to be quick. FreeRTOS gets that by keeping **one list of ready tasks per priority level** (an array of \`configMAX_PRIORITIES\` lists).

Alongside those it keeps a delayed list ordered by wake-up time, a list per kernel object of the tasks blocked on it, and a suspended list. A task is on exactly one state list at a time.

Choosing the next task is then two steps: find the highest-numbered ready list that isn't empty, and take the next task in it. When several tasks share a priority, "next" walks round the list, and that's where round-robin comes from.

This is a constant-time operation. It doesn't depend on how many tasks exist.

One convention to fix in your head now: in FreeRTOS a **larger number is a higher task priority**. 0 is the lowest and belongs to the idle task.`,
      {
        t: 'figure',
        caption:
          'An illustrative ready-list array with five priorities. The scheduler finds the highest list that is not empty and takes the next task in it, so the choice does not depend on how many tasks exist.',
        svg: `<svg viewBox="0 0 700 280" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <defs><marker id="rlArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="currentColor"/></marker></defs>
  <text x="20" y="28" fill="currentColor">ready lists, one per priority (highest at the top)</text>
  <rect x="20" y="45" width="110" height="30" fill="var(--surface)" stroke="currentColor"/>
  <text x="75" y="65" text-anchor="middle" fill="currentColor">priority 4</text>
  <text x="150" y="65" fill="var(--muted)">(empty)</text>
  <rect x="20" y="90" width="110" height="30" fill="var(--surface)" stroke="currentColor"/>
  <text x="75" y="110" text-anchor="middle" fill="currentColor">priority 3</text>
  <line x1="130" y1="105" x2="160" y2="105" stroke="currentColor" marker-end="url(#rlArr)"/>
  <rect x="160" y="90" width="70" height="30" fill="var(--sig2)" fill-opacity="0.25" stroke="currentColor"/>
  <text x="195" y="110" text-anchor="middle" fill="currentColor">A</text>
  <line x1="230" y1="105" x2="260" y2="105" stroke="currentColor" marker-end="url(#rlArr)"/>
  <rect x="260" y="90" width="70" height="30" fill="var(--sig2)" fill-opacity="0.25" stroke="currentColor"/>
  <text x="295" y="110" text-anchor="middle" fill="currentColor">B</text>
  <rect x="20" y="135" width="110" height="30" fill="var(--surface)" stroke="currentColor"/>
  <text x="75" y="155" text-anchor="middle" fill="currentColor">priority 2</text>
  <text x="150" y="155" fill="var(--muted)">(empty)</text>
  <rect x="20" y="180" width="110" height="30" fill="var(--surface)" stroke="currentColor"/>
  <text x="75" y="200" text-anchor="middle" fill="currentColor">priority 1</text>
  <line x1="130" y1="195" x2="160" y2="195" stroke="currentColor" marker-end="url(#rlArr)"/>
  <rect x="160" y="180" width="70" height="30" fill="var(--sig2)" fill-opacity="0.25" stroke="currentColor"/>
  <text x="195" y="200" text-anchor="middle" fill="currentColor">C</text>
  <rect x="20" y="225" width="110" height="30" fill="var(--surface)" stroke="currentColor"/>
  <text x="75" y="245" text-anchor="middle" fill="currentColor">priority 0</text>
  <line x1="130" y1="240" x2="160" y2="240" stroke="currentColor" marker-end="url(#rlArr)"/>
  <rect x="160" y="225" width="70" height="30" fill="var(--sunk)" stroke="currentColor"/>
  <text x="195" y="245" text-anchor="middle" fill="currentColor">idle</text>
  <line x1="430" y1="105" x2="342" y2="105" stroke="var(--link)" stroke-width="2" marker-end="url(#rlArr)"/>
  <text x="440" y="92" fill="currentColor">the highest non-empty list wins;</text>
  <text x="440" y="110" fill="currentColor">take the next task in it</text>
  <text x="440" y="128" fill="var(--muted)">(A, then B, then A again)</text>
  <text x="440" y="236" fill="var(--muted)">idle runs only when every</text>
  <text x="440" y="254" fill="var(--muted)">list above it is empty</text>
</svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'With the ready lists in the figure, task D (priority 2) has been blocked on a queue, and an item now arrives in that queue. A and B are still ready at priority 3. What happens to D?',
            kind: 'arch',
            choices: [
              {
                t: 'It joins list 2 and waits for list 3 to empty.',
                ok: true,
                why: 'A task goes on the ready list for its own priority. The scheduler takes from the highest list that is not empty, so D runs only after A and B have both blocked or been suspended.',
              },
              {
                t: 'It runs next, because it became ready most recently.',
                why: "Recency plays no part in the choice. The scheduler looks at the highest non-empty list first, and D's list is below one that still holds tasks.",
              },
              {
                t: 'It joins list 3 and takes turns with A and B under time slicing.',
                why: 'Each task goes on the list for its own priority. Joining a higher list would give D a priority it was never assigned.',
              },
              {
                t: "It stays on the queue's list until the next tick moves it to a ready list.",
                why: 'An item arriving makes the waiting task ready at once, inside the send call. The tick is only what makes time pass.',
              },
            ],
          },
        ],
      },

      `## The tick: how the kernel knows time has passed

A hardware timer interrupts at \`configTICK_RATE_HZ\`. On each [[Tick]] the kernel does three things:

1. it increments the tick count;
2. it moves every task whose delay or timeout has expired from the delayed list to its ready list;
3. it requests a context switch if a task of higher priority than the running one became ready, or if time slicing is on and another task of equal priority is ready.

Three consequences are worth memorising:

- **All delays and timeouts are measured in whole ticks.**
- A delay of *n* ticks ends on the *n*-th tick interrupt from now, so it lasts between *n*−1 and *n* tick periods.
- \`pdMS_TO_TICKS(ms)\` rounds *down*, so asking for 5 ms at a 100 Hz tick gives **0 ticks**.

The tick isn't the only thing that causes scheduling, though. Any kernel call that makes a task ready (a queue send or a semaphore give, from a task or an ISR) triggers a scheduling decision immediately. The tick is only what makes *time* pass.`,
      {
        t: 'check',
        questions: [
          {
            q: 'With `configTICK_RATE_HZ` at 1000, a task calls `vTaskDelay(pdMS_TO_TICKS(3))` at a random moment between two ticks. How long is it blocked?',
            kind: 'code',
            choices: [
              {
                t: 'Between 2 and 3 ms.',
                ok: true,
                why: 'At 1 kHz one tick is 1 ms, so the macro gives 3 ticks with nothing lost to rounding. A 3-tick delay ends at the third tick interrupt from the call, which is between 2 and 3 tick periods away.',
              },
              {
                t: 'Exactly 3 ms.',
                why: 'The kernel only counts tick interrupts. The call lands somewhere between two ticks, and the part of a tick already gone still counts as a whole one.',
              },
              {
                t: 'Between 3 and 4 ms.',
                why: 'That would be true if the count started at the next tick. It starts at the call, so the first of the three ticks arrives after less than one full period.',
              },
              {
                t: 'Not at all: 3 ms rounds down to 0 ticks.',
                why: 'Rounding down to 0 only happens when the request is shorter than one tick. Here a tick is 1 ms, so 3 ms converts exactly.',
              },
            ],
          },
        ],
      },
      {
        t: 'worked',
        title: 'Choosing a timeout of at least 25 ms',
        problem:
          'A task waits for a sensor reply that can take up to 25 ms, and it must not give up early. Work out what `pdMS_TO_TICKS(25)` gives at 100 Hz (the ESP-IDF default) and at 1000 Hz, how long each wait really lasts, and how many ticks guarantee at least 25 ms.',
        steps: [
          {
            ask: 'What does `pdMS_TO_TICKS(25)` give at each rate?',
            md: 'At 100 Hz: 25 × 100 / 1000 = 2.5, rounded down to **2 ticks**. At 1000 Hz: 25 × 1000 / 1000 = **25 ticks**.',
          },
          {
            ask: 'How long can each of those waits really be?',
            md: 'An n-tick wait lasts between n − 1 and n tick periods. At 100 Hz (10 ms tick), 2 ticks last **10 to 20 ms**, so the task can give up well before a 25 ms reply. At 1000 Hz, 25 ticks last **24 to 25 ms**, which can still be up to 1 ms short.',
          },
          {
            ask: 'How many ticks guarantee at least 25 ms at each rate?',
            md: 'Use ⌈t ÷ tick period⌉ + 1. At 100 Hz: ⌈25 ÷ 10⌉ + 1 = 3 + 1 = **4 ticks**, which last 30 to 40 ms. At 1000 Hz: ⌈25 ÷ 1⌉ + 1 = **26 ticks**, which last 25 to 26 ms.',
          },
          {
            ask: 'What should you do with the result?',
            md: 'Write the timeout from the rule rather than from `pdMS_TO_TICKS` alone, note that it depends on the tick rate, and test the timeout path on purpose (with the sensor disconnected, for example) so you see what the task does when the reply never comes.',
          },
        ],
        takeaway:
          'For "at least t" you need ⌈t ÷ tick period⌉ + 1 ticks. At a 100 Hz tick the rounding of `pdMS_TO_TICKS` can cut a 25 ms timeout to as little as 10 ms, so check the conversion whenever a timeout matters.',
      },

      `## The idle task

The kernel always needs something to run, so when the scheduler starts it creates an **[[Idle task]]** at priority 0. It runs only when nothing else is ready.

It would be a mistake to think of it as filler. It has three real jobs:

- When a task deletes itself, its stack and TCB are freed **by the idle task**.
- Ports use it to enter low-power sleep.
- On ESP-IDF the task watchdog monitors it by default. The reasoning is that if idle never runs, some task is hogging a core.`,
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Starving the idle task',
        md: `Suppose a task loops without ever blocking (\`while (!ready) { }\`, or a polling loop with no delay). If it sits at any priority above 0, the idle task never runs.

The effects follow from idle's three jobs. Memory from deleted tasks is never reclaimed. Power saving never happens. And on ESP-IDF you get \`task_wdt: Task watchdog got triggered\` naming \`IDLE0\` or \`IDLE1\`.

The fix is never "feed the watchdog from the loop". The fix is to make the task **block** on the thing it's waiting for.`,
      },

      `## The port layer

Most of the kernel is plain C that runs anywhere. Everything specific to one CPU sits behind a small interface, and that interface answers these questions:

- how to build the initial stack frame for a new task, so that "restoring" it starts the task function;
- how to start the first task;
- how to request a context switch (\`portYIELD\`);
- how to save and restore registers;
- how to enter and leave a critical section;
- how to set up the tick timer.

The answers differ by processor. On Cortex-M the port uses the SVC, PendSV and SysTick exceptions. On RISC-V it uses the machine timer interrupt and \`ecall\`. On the Xtensa-based ESP32 it's different again. We open this box in the lesson on context switching.`,

      `## Heap schemes: where kernel objects get their memory

When you create a kernel object with one of the ordinary \`…Create\` functions, its memory comes from the FreeRTOS heap through \`pvPortMalloc\`. The kernel ships five interchangeable implementations of that heap, and you link one of them.

| Scheme | Behaviour | Use when |
|---|---|---|
| \`heap_1\` | allocate only, never free | everything is created at start-up and lives forever; fully deterministic |
| \`heap_2\` | free allowed, **no** merging of adjacent free blocks | legacy; fragments unless every block is the same size |
| \`heap_3\` | wraps the C library \`malloc\`/\`free\`, made safe by suspending the scheduler | you must share the toolchain's heap |
| \`heap_4\` | first fit **with** merging of adjacent free blocks | general purpose; the usual choice |
| \`heap_5\` | \`heap_4\` across several separate memory regions | RAM is not one contiguous block |

There are also \`…CreateStatic\` variants that take memory you provide, so a design can avoid the heap entirely. That's a common requirement in safety and security work, and the reason is short: a system that never allocates at run time can't fail an allocation at run time.`,
      {
        t: 'callout',
        kind: 'note',
        title: 'ESP-IDF does not use heap_1…heap_5',
        md: `ESP-IDF sends FreeRTOS allocations to its own capability-based heap allocator (\`heap_caps_malloc\`), which manages several memory regions with different properties. The five schemes above are what you'll meet on most other FreeRTOS ports, including typical Cortex-M projects.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'A Cortex-M design creates its tasks at start-up, and also allocates and frees a message buffer of a different size for every network packet. All its RAM is one contiguous block. Which heap scheme fits?',
            kind: 'arch',
            choices: [
              {
                t: '`heap_4`',
                ok: true,
                why: 'It allows freeing and merges adjacent free blocks, so buffers of varying size can come and go without the free space breaking into pieces too small to use.',
              },
              {
                t: '`heap_1`',
                why: 'It never frees anything, so a buffer allocated for every packet would use up the heap after enough packets.',
              },
              {
                t: '`heap_2`',
                why: 'It frees without merging neighbouring free blocks, which fragments the heap when block sizes vary, as they do here.',
              },
              {
                t: '`heap_5`',
                why: 'What it adds is spanning several separate RAM regions. With one contiguous block, that feature has nothing to do.',
              },
            ],
          },
        ],
      },
      {
        t: 'worked',
        title: 'Does the task set fit in configTOTAL_HEAP_SIZE?',
        problem:
          'A 32-bit Cortex-M project (stack depth counted in 4-byte words) uses `heap_4` with `configTOTAL_HEAP_SIZE` set to 4096 bytes. It creates three tasks with stack depths of 128, 256 and 512 words and one queue of 10 items of 16 bytes. When the scheduler starts, the kernel creates the idle task with `configMINIMAL_STACK_SIZE` of 128 words, also from the heap. Ignoring TCBs, queue control structures and allocator overhead, does it fit?',
        steps: [
          {
            ask: 'How many bytes do the three task stacks take?',
            md: '(128 + 256 + 512) words × 4 bytes = 896 × 4 = **3584 bytes**.',
          },
          {
            ask: 'What else comes out of the same heap?',
            md: "The queue storage area is 10 × 16 = **160 bytes**, and the idle task's stack is 128 × 4 = **512 bytes**. The total is 3584 + 160 + 512 = **4256 bytes**.",
          },
          {
            ask: 'Does it fit, and where does it fail?',
            md: '4256 > 4096, so it does not, even before TCBs and overhead. The three tasks and the queue need 3744 bytes, which could still fit, so the shortfall can first show up when the scheduler tries to create the idle task, far from the line that used the memory.',
          },
          {
            ask: 'What is the safe way to fix it?',
            md: 'Raise `configTOTAL_HEAP_SIZE` with room for TCBs and overhead if the chip has the RAM, or shrink a stack only after measuring it with `uxTaskGetStackHighWaterMark`. Check the result of every create call at start-up, so a failed allocation stops with a clear message instead of a fault later.',
          },
        ],
        takeaway:
          'Add up every allocation that comes from the kernel heap, including the ones the kernel makes for you, and convert stack words to bytes on the way. Then leave a margin, because the objects themselves cost more than their stacks and storage.',
      },

      `## Configuration: FreeRTOSConfig.h

Upstream FreeRTOS (the kernel as its own project publishes it, before any vendor adapts it) is configured at compile time through macros in a header you own, \`FreeRTOSConfig.h\`. These are the ones that change behaviour most:

| Macro | Effect |
|---|---|
| \`configUSE_PREEMPTION\` | 1 = preemptive, 0 = cooperative |
| \`configUSE_TIME_SLICING\` | rotate equal-priority tasks on each tick |
| \`configTICK_RATE_HZ\` | tick frequency; the resolution of every delay and timeout |
| \`configMAX_PRIORITIES\` | number of ready lists; valid priorities are 0 … this−1 |
| \`configMINIMAL_STACK_SIZE\` | idle task stack size (in the port's stack units) |
| \`configTOTAL_HEAP_SIZE\` | size of the heap for \`heap_1/2/4\` |
| \`configCHECK_FOR_STACK_OVERFLOW\` | 1 or 2 enables run-time stack checks and a hook |
| \`configUSE_MUTEXES\`, \`configUSE_RECURSIVE_MUTEXES\`, \`configUSE_COUNTING_SEMAPHORES\` | compile those objects in |
| \`configMAX_SYSCALL_INTERRUPT_PRIORITY\` | highest interrupt priority allowed to call the kernel (Cortex-M and similar ports) |
| \`INCLUDE_xTaskDelayUntil\`, \`INCLUDE_uxTaskGetStackHighWaterMark\`, … | include optional API functions (older kernels spell the first one \`INCLUDE_vTaskDelayUntil\`) |

On ESP-IDF you don't edit this header. The same settings are exposed through \`idf.py menuconfig\` under *Component config → FreeRTOS* (for example \`CONFIG_FREERTOS_HZ\`) and end up in \`sdkconfig\`.`,
      {
        t: 'callout',
        kind: 'safe',
        title: 'Changing the tick rate on a working product',
        md: `The tick rate setting (\`configTICK_RATE_HZ\`, or \`CONFIG_FREERTOS_HZ\` on ESP-IDF) changes the meaning of every delay and timeout in the firmware at once. Going from 1000 Hz to 100 Hz turns every \`pdMS_TO_TICKS\` value under 10 ms into 0 ticks, so a delay stops blocking and a timeout gives up at once. A task that relied on that delay to let lower-priority work run can start starving it, and on ESP-IDF that shows up as a task watchdog report.

Before you change it, search the code for delays and timeouts shorter than one new tick. Make the change on a development unit, on its own, and retest every timing path before it goes near a fielded device.`,
      },

      `## ESP-IDF FreeRTOS: the differences that bite

The dual-core ESP32 and ESP32-S3 run Espressif's adaptation of FreeRTOS for **symmetric multiprocessing (SMP)**, which means one kernel scheduling tasks across more than one core. The single-core chips (ESP32-C3, ESP32-C6) run the same code base configured for one core.

These are the differences you must know before you port code:

- **Stack sizes are in bytes.** In upstream FreeRTOS the stack depth argument of \`xTaskCreate\` is in *words* (4 bytes each on a 32-bit port). In ESP-IDF it is in **bytes**. So \`512\` means 2048 bytes on a typical Cortex-M port and 512 bytes on an ESP32. That's the cause of the crash described at the start of this lesson.
- **Core affinity.** \`xTaskCreatePinnedToCore(fn, name, stack, arg, prio, &handle, core)\` pins a task to core 0 or 1, or you pass \`tskNO_AFFINITY\` to let it run on either. Plain \`xTaskCreate\` creates an unpinned task.
- **Two tasks really run at once.** Each core runs the highest-priority ready task *that is allowed on that core*. So a priority-3 task can execute at the same instant as a priority-10 task. Code that relied on "the higher-priority task cannot be interrupted by the lower one" is wrong on two cores.
- **One idle task per core**, and the task watchdog watches each of them by default.
- **Critical sections take a spinlock.** Disabling interrupts on one core doesn't stop the other core. So \`taskENTER_CRITICAL(&lock)\` does two things: it disables interrupts on the calling core, and it takes a spinlock of type \`portMUX_TYPE\`.
- **Suspending the scheduler** (\`vTaskSuspendAll\`) only stops task switching on the calling core. It doesn't give you mutual exclusion against a task on the other core.
- **\`app_main\` is itself a task**, created by the start-up code at a low priority. It may return. The scheduler is already running before \`app_main\` is called, so you never call \`vTaskStartScheduler\` yourself.

The default tick rate in ESP-IDF is 100 Hz, which gives a 10 ms tick. Check \`CONFIG_FREERTOS_HZ\` in your \`sdkconfig\` rather than assuming.`,
      {
        t: 'code',
        lang: 'c',
        status: 'idf-checked',
        caption:
          "Creating tasks on ESP-IDF. Every call was checked against the ESP-IDF v6.1 headers. The program wasn't compiled as a whole or run on a board here.",
        code: C`#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "esp_log.h"

static const char *TAG = "arch";

static void worker(void *arg)
{
    for (;;) {
        ESP_LOGI(TAG, "worker on core %d, free stack %u bytes",
                 xPortGetCoreID(),
                 (unsigned)uxTaskGetStackHighWaterMark(NULL));
        vTaskDelay(pdMS_TO_TICKS(1000));
    }
}

void app_main(void)
{
    /* Unpinned: the scheduler may run it on either core. Stack is 4096 BYTES. */
    xTaskCreate(worker, "worker_any", 4096, NULL, 5, NULL);

    /* Pinned to core 1. */
    xTaskCreatePinnedToCore(worker, "worker_c1", 4096, NULL, 5, NULL, 1);
}`,
        explain: [
          {
            lines: '7-15',
            md: 'A task function takes one `void *` and must never return. If it has nothing more to do, it must call `vTaskDelete(NULL)`. Returning from a task function is an error that the port traps.',
          },
          {
            lines: '12',
            md: '`uxTaskGetStackHighWaterMark(NULL)` reports the smallest amount of stack that has ever been free for the calling task. It works because the kernel fills each stack with a known byte at creation, and this call scans for how much of that pattern is still intact. On ESP-IDF the unit is bytes.',
          },
          {
            lines: '13',
            md: 'The task moves to the Blocked state and goes on the delayed list. It uses no CPU until the tick interrupt moves it back to a ready list.',
          },
          {
            lines: '20',
            md: 'This call does three things. It allocates a TCB and a 4096-byte stack from the heap. It builds an initial register frame on that stack, so that the first "restore" jumps into `worker`. And it puts the TCB on the priority-5 ready list.',
          },
          { lines: '23', md: 'This does the same, except that the TCB records that only core 1 may run the task.' },
        ],
      },

      {
        t: 'predict',
        q: 'A tutorial for a 32-bit Cortex-M board creates a task with stack depth `256`. You paste the line into an ESP-IDF project unchanged. How much stack does the task get in each case?',
        choices: [
          {
            t: '1024 bytes on the Cortex-M board, 256 bytes on ESP-IDF.',
            ok: true,
            why: 'Upstream counts in words of 4 bytes, and ESP-IDF counts in bytes. So the ESP-IDF task gets a quarter of the stack the author intended.',
          },
          {
            t: '256 bytes on both; the argument is always bytes.',
            why: 'Upstream FreeRTOS defines the argument as a number of stack words, and a word is 4 bytes on a 32-bit port.',
          },
          {
            t: '256 words (1024 bytes) on both; the API is the same.',
            why: 'The function signature is the same, but ESP-IDF documents a different unit for this argument.',
          },
        ],
        reveal:
          'Always convert when you port: multiply upstream word counts by 4 for ESP-IDF. Then measure with `uxTaskGetStackHighWaterMark` rather than trusting either number. Logging through `printf`-style functions can need well over a kilobyte on its own.',
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Porting stack sizes without overflowing a stack',
        md: `A stack that is too small doesn't fail politely. The task writes past the end of its stack into whatever RAM lies next to it, which can be another task's stack or a kernel structure, and the crash appears later somewhere else.

- When you port, convert the units first (words × 4 for ESP-IDF), then start generous.
- Turn on run-time stack checking while you develop (\`configCHECK_FOR_STACK_OVERFLOW\` upstream, or its menuconfig setting on ESP-IDF).
- Run each task through its deepest path, including logging and error handling, and read \`uxTaskGetStackHighWaterMark\` before you trim anything.
- Trim one task at a time and keep a margin above the high-water mark.`,
      },

      {
        t: 'exercise',
        prompt:
          'An ESP-IDF application creates 6 tasks with stacks of 4096, 4096, 3072, 2048, 2048 and 8192 bytes. Ignoring TCBs and allocator overhead, how many bytes of heap do the task stacks consume?',
        hints: [
          'On ESP-IDF the stack argument is already in bytes, so there is nothing to convert.',
          'Add the six sizes together.',
        ],
        answer: { type: 'number', value: 23552, tol: 0, unit: 'bytes' },
        solution: `The sizes are already in bytes, so we add them: 4096 + 4096 + 3072 + 2048 + 2048 + 8192 = **23 552 bytes**.

That isn't the whole bill. Each task also needs a TCB (a few hundred bytes on ESP-IDF; check \`sizeof(StaticTask_t)\` for your configuration). And the system tasks ESP-IDF creates for you (idle per core, timer daemon, main, and any Wi-Fi/Bluetooth tasks) have their own stacks.

On a 32 KB Cortex-M0+ the same task set wouldn't fit at all, which is one reason small MCUs often stay bare-metal.`,
      },

      {
        t: 'exercise',
        prompt:
          'With `CONFIG_FREERTOS_HZ=100`, what does `vTaskDelay(pdMS_TO_TICKS(15))` do, and what is the range of real time the task spends blocked?',
        hints: [
          'How long is one tick at this setting? How many whole ticks fit in 15 ms?',
          'A delay of n ticks ends at the n-th tick interrupt after the call. Where between two ticks might the call be made?',
        ],
        answer: {
          type: 'text',
          accept: ['\\b1\\s*tick', 'one tick', '0.*10\\s*ms', 'up to 10'],
          nudge: 'Work out pdMS_TO_TICKS(15) with a 10 ms tick first.',
        },
        solution: `Start with the tick length: at 100 Hz, one tick is 10 ms.

Now the conversion. \`pdMS_TO_TICKS(15)\` is 15 × 100 / 1000 = 1.5, truncated to **1 tick**.

A 1-tick delay ends at the next tick interrupt, and that's somewhere between a little over 0 ms and 10 ms away, depending on when you called. So the "15 ms delay" blocks for **between roughly 0 and 10 ms**.

If you need at least 15 ms, ask for enough ticks to cover it. 2 ticks block for between 10 and 20 ms, which isn't enough. 3 ticks block for between 20 and 30 ms, which is always more than 15. The rule for "at least *t*" is ⌈t ÷ tick period⌉ + 1 ticks.

For fine delays, use a hardware timer.`,
      },

      `## A harder case: using priority as a lock

Here's the situation. ESP32 firmware has a "config" struct that a priority-10 network task writes and a priority-3 display task reads. There's no lock.

The argument for leaving it unlocked goes like this: "The display task can never run while the network task is running, because 10 > 3. And the network task writes the whole struct without blocking, so the display task can never see half of it."

The firmware has been running on an ESP32-C3 for months. It's now being moved to an ESP32-S3.`,
      {
        t: 'exercise',
        prompt: 'Is the argument valid on the ESP32-C3? Is it valid on the ESP32-S3? What should be done?',
        hints: [
          'How many cores does each chip have? (The ESP32-C3 has one RISC-V core; the ESP32-S3 has two Xtensa cores.)',
          'On two cores, what does the rule "the highest-priority ready task runs" turn into?',
          'Even on one core, is there a direction in which the argument fails? Which of the two tasks can be interrupted partway through its operation by the other?',
        ],
        solution:
          "On the single-core C3 the argument half holds. The low-priority reader can't run *during* the writer's uninterrupted write. But the reverse direction isn't protected. The high-priority writer can preempt the reader halfway through *reading*, so the reader can end up with some old fields and some new ones. The firmware \"works\" only if readers happen to copy quickly and the timing has been kind.\n\nOn the dual-core S3 the argument fails completely. The two tasks can be running at the same instant on different cores, whatever their priorities.\n\nThe fix is to stop using priority as a lock. Protect the struct with a mutex (or with a short critical section and a spinlock, if the copy is a few words). Or have the network task send complete config snapshots through a queue, so that the display task owns its own copy.",
      },

      {
        t: 'refs',
        items: [
          {
            title: 'FreeRTOS-Kernel source (tasks.c, list.c, queue.c, portable/)',
            url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel',
          },
          {
            title: 'Mastering the FreeRTOS Real Time Kernel — heap management and task management chapters',
            url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel-Book',
          },
          {
            title: 'ESP-IDF: FreeRTOS (IDF) — documentation source',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/system/freertos_idf.rst',
            note: 'This is where to check stack sizes in bytes, core affinity, SMP scheduling, and critical sections with spinlocks.',
          },
        ],
      },
    ],
    quiz: [
      {
        q: "Where are a task's CPU registers kept while a different task is running?",
        kind: 'arch',
        choices: [
          {
            t: "On that task's own stack, with the TCB holding the pointer to them.",
            ok: true,
            why: "The port pushes the register set onto the outgoing task's stack. It then stores the resulting stack pointer in the first field of that task's TCB.",
          },
          {
            t: 'In a shadow register bank inside the CPU, which holds one saved set per task.',
            why: "A microcontroller core has one set of general-purpose registers. The registers of every task that isn't running have to be parked in RAM.",
          },
          {
            t: "In one save area on the kernel's heap, which the scheduler copies in and out.",
            why: "One shared area could hold only one task's context. Each task needs its own copy, and the port puts that copy somewhere that already belongs to the task.",
          },
        ],
      },
      {
        q: 'With `configTICK_RATE_HZ` at 100, a task calls `vTaskDelay(pdMS_TO_TICKS(4))`. What happens?',
        kind: 'code',
        choices: [
          {
            t: 'The argument is 0 ticks, so the task does not block for any time.',
            ok: true,
            why: '4 ms is less than one 10 ms tick, and the macro truncates. The most a zero delay does is let a ready task of equal priority run.',
          },
          {
            t: 'It blocks for exactly 4 ms, timed by the kernel from the moment of the call.',
            why: 'The kernel only measures time in whole ticks. It has no way to wake a task between two tick interrupts.',
          },
          {
            t: 'It blocks for one 10 ms tick, because the conversion rounds up to the nearest tick.',
            why: "The conversion doesn't round up or to the nearest value. Work out what it does to a request shorter than one tick.",
          },
        ],
      },
      {
        q: 'Why does FreeRTOS keep one ready list per priority instead of one sorted list of all tasks?',
        kind: 'arch',
        choices: [
          {
            t: 'Picking the next task then takes a short, fixed time however many tasks exist.',
            ok: true,
            why: 'The point is scheduler time that is bounded and predictable, because the kernel\'s own work must not add unpredictable latency. Round-robin within a priority then comes free, since it is nothing more than "next in the list".',
          },
          {
            t: 'So that two tasks of different priority can run at the same time, one from each list.',
            why: "The number of tasks running at once is the number of cores. How the lists are laid out doesn't change that.",
          },
          {
            t: 'Because tasks of different priority must have different stack sizes.',
            why: 'You choose the stack size per task. It has nothing to do with priority or with how ready tasks are indexed.',
          },
        ],
      },
      {
        q: 'A design creates all tasks and queues at start-up and never deletes anything. Which upstream heap scheme fits, and why?',
        kind: 'arch',
        choices: [
          {
            t: '`heap_1`, because it only allocates and so cannot fragment.',
            ok: true,
            why: "If nothing is ever freed, the ability to free is dead weight, and it's a source of nondeterminism you don't need.",
          },
          {
            t: '`heap_2`, because never merging free blocks keeps allocation deterministic.',
            why: "Not merging is a weakness: it causes fragmentation when block sizes vary. It isn't a feature to go looking for.",
          },
          {
            t: '`heap_5`, because it is the newest scheme and includes everything the others do.',
            why: 'It exists to span several separate RAM regions. If you have no such need, it adds complexity and gives nothing back.',
          },
        ],
      },
      {
        q: 'On a dual-core ESP32, task A (priority 8) is pinned to core 0 and task B (priority 2) is pinned to core 1. Both are ready. What runs?',
        kind: 'concept',
        choices: [
          {
            t: 'Both, simultaneously, one on each core.',
            ok: true,
            why: 'Each core runs the highest-priority ready task it is allowed to run. A higher priority no longer implies that the lower task is paused.',
          },
          {
            t: 'Only A; B is not chosen until A blocks, because 8 > 2.',
            why: 'That is the single-core rule. Here a second core is free and B is allowed on it.',
          },
          {
            t: 'They alternate each tick.',
            why: "Time slicing applies between tasks of equal priority competing for the same core. These two aren't competing for anything.",
          },
        ],
      },
      {
        q: 'What is the idle task responsible for, besides using up spare time?',
        kind: 'concept',
        choices: [
          {
            t: 'Freeing the stack and TCB of tasks that have deleted themselves.',
            ok: true,
            why: "A task can't free the stack it is currently running on, so the kernel leaves that clean-up to idle. Many ports also use the idle task to enter low-power sleep.",
          },
          {
            t: 'Running the tick interrupt handler, which is why it must never be starved.',
            why: 'The tick is a hardware timer interrupt. It runs whichever task happens to be current.',
          },
          {
            t: 'Choosing which task runs next whenever the current one blocks or yields.',
            why: 'Scheduling decisions are made inside kernel calls and interrupts. No task makes them.',
          },
        ],
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 4
  {
    id: 'rtos-task-sched',
    title: 'Task states, priorities and periodic work',
    minutes: 50,
    summary:
      "We cover the four task states (Running, Ready, Blocked, Suspended), time slicing and starvation, and why vTaskDelay drifts where vTaskDelayUntil doesn't.",
    skills: ['rtos-sk-sched-predict', 'rtos-sk-periodic'],
    blocks: [
      `## Why task states and timing calls matter

A FreeRTOS task is always in one of four states. The scheduler picks what runs from the tasks that are Ready, and it picks by priority.

In this lesson we'll go through the states, how priorities and time slicing decide what runs, how a task that never blocks starves the others, and how to write periodic work. These rules decide whether a task runs when it should. When you get them wrong, you get timing errors that the code doesn't show.

Here's an example of one. A data logger samples a sensor "every 100 ms" and timestamps each sample by counting: sample *n* is assumed to be at *n* × 100 ms. By the time the log's own timestamps say one hour has passed, the wall clock says 1 h 18 min.

The task is the highest priority in the system, nothing preempts it, and its loop is three lines long. So where did 18 minutes go? The part on \`vTaskDelay\` and \`vTaskDelayUntil\` below accounts for the missing time.`,

      `## The four states a task can be in

Every FreeRTOS task is in exactly one of these states:

| State | Meaning | Leaves when |
|---|---|---|
| **Running** | its registers are in a CPU core right now | preempted, or it blocks, yields, suspends |
| **Ready** | could run, but something of equal or higher priority has the core | the scheduler picks it |
| **Blocked** | waiting for an event **or a time**: a delay, a queue, a semaphore, a notification (always with an optional timeout) | the event happens or the timeout expires |
| **Suspended** | parked by \`vTaskSuspend()\` until \`vTaskResume()\`; also where a task waiting with \`portMAX_DELAY\` is kept | resumed explicitly, or the event arrives |`,
      {
        t: 'ascii',
        caption: 'How a task moves between the four states.',
        text: `                 scheduler picks it
        ┌──────────────────────────────────┐
        │                                  ▼
   ┌─────────┐   preempted / yields   ┌─────────┐
   │  READY  │ ◄───────────────────── │ RUNNING │
   └─────────┘                        └─────────┘
     ▲     ▲                            │     │
     │     │  event arrives or          │     │ vTaskSuspend()
     │     │  timeout expires           │     ▼
     │   ┌─────────┐  blocking call     │  ┌───────────┐
     │   │ BLOCKED │ ◄──────────────────┘  │ SUSPENDED │
     │   └─────────┘                       └───────────┘
     │                 vTaskResume()             │
     └───────────────────────────────────────────┘`,
      },
      `A well-designed task spends almost all its life **Blocked**, and that's the point of an RTOS. A blocked task costs no CPU time at all. It's a TCB sitting on a list, and it's woken by exactly the event it cares about.

Compare that with a task that polls (\`while (!flag) {}\`). It stays Ready/Running forever and steals time from everything at or below its priority.`,
      {
        t: 'check',
        questions: [
          {
            q: 'Four tasks are each waiting for something. Which one is using CPU time while it waits?',
            kind: 'concept',
            choices: [
              {
                t: 'One spinning in `while (!flag) { }`',
                ok: true,
                why: 'A loop that tests a variable never enters the Blocked state. The task stays Ready or Running, and the scheduler keeps giving it the processor to run the same test again.',
              },
              {
                t: 'One in `vTaskDelay(pdMS_TO_TICKS(100))`',
                why: 'A delayed task sits on the delayed list until the tick count reaches its wake time. None of its code runs in between.',
              },
              {
                t: 'One in `xSemaphoreTake(sem, portMAX_DELAY)`',
                why: 'A task waiting on a kernel object is parked on a list, and the kernel makes it ready from inside the give call. It costs no CPU until then.',
              },
              {
                t: 'One stopped with `vTaskSuspend()`',
                why: 'A suspended task is parked until it is resumed, and the scheduler never picks it in the meantime.',
              },
            ],
          },
        ],
      },

      `## Priorities, time slicing and yielding

Here's the rule again: **the highest-priority Ready task runs.** That settles things between different priorities. What happens among tasks of *equal* priority depends on configuration:

- With **time slicing** on (the default), the scheduler rotates among the Ready tasks of the highest ready priority at every tick. Each gets at most one tick period before the next has a turn.
- With time slicing off, an equal-priority task keeps running until it blocks, yields, or something higher preempts it.

A task can also give up the processor voluntarily. \`taskYIELD()\` asks the scheduler to run another Ready task **of the same or higher priority** now.

Notice what that leaves out. A yield never gives time to a lower-priority task. If nothing equal or higher is ready, the caller continues immediately. That's why yielding in a busy loop doesn't cure starvation of lower-priority tasks. Only blocking does.`,
      {
        t: 'widget',
        name: 'rtos-scheduler',
        props: { scenario: 'round-robin' },
        title: 'Round-robin among equals',
        caption:
          "Three tasks at one priority share the CPU a tick at a time. Raise the priority of one of them and you'll see the sharing stop.",
      },
      {
        t: 'check',
        questions: [
          {
            q: 'Time slicing is on with a 10 ms tick. Tasks P, Q and R are all at priority 3, never block, and nothing higher is ready. P has just been switched out at a tick. How long until P runs again?',
            kind: 'concept',
            choices: [
              {
                t: 'About 20 ms',
                ok: true,
                why: 'Each tick hands the core to the next ready task at that priority. Q and R each get one 10 ms slice first, so P comes back two ticks later.',
              },
              {
                t: 'About 10 ms',
                why: 'One tick after P stops, only one of the other two has had its slice. Both get a turn before the rotation comes back.',
              },
              {
                t: 'About 30 ms',
                why: "That counts P's own slice too. The clock starts when P is switched out, so only the other two slices lie ahead.",
              },
              {
                t: 'Never, since none of them blocks',
                why: 'Equal-priority tasks share the core under time slicing even when none of them blocks. A task that never blocks shuts out lower priorities, not its equals.',
              },
            ],
          },
        ],
      },

      `## Starvation: when a Ready task never gets to run

The rule "the highest-priority Ready task runs" has a hard edge. [[Starvation]] is when a Ready task never (or too rarely) gets the CPU because higher-priority work is always Ready.

Fixed-priority scheduling makes no promise of fairness. If a priority-5 task never blocks, nothing at priorities 0 to 4 runs again, and that includes idle.`,
      {
        t: 'figure',
        caption:
          'An illustrative 16-tick schedule. H runs 1 tick in every 4 and M 2 ticks in every 8, then they block; L never blocks, so it takes every tick they leave and the idle task never runs.',
        svg: `<svg viewBox="0 0 700 215" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <text x="120" y="48" text-anchor="end" fill="currentColor">H (prio 3)</text>
  <text x="120" y="88" text-anchor="end" fill="currentColor">M (prio 2)</text>
  <text x="120" y="128" text-anchor="end" fill="currentColor">L (prio 1)</text>
  <text x="120" y="168" text-anchor="end" fill="currentColor">idle (0)</text>
  <rect x="130" y="30" width="544" height="26" fill="none" stroke="var(--line)"/>
  <rect x="130" y="70" width="544" height="26" fill="none" stroke="var(--line)"/>
  <rect x="130" y="110" width="544" height="26" fill="none" stroke="var(--line)"/>
  <rect x="130" y="150" width="544" height="26" fill="none" stroke="var(--line)"/>
  <rect x="130" y="30" width="32" height="26" fill="var(--sig1)" fill-opacity="0.7"/>
  <rect x="266" y="30" width="32" height="26" fill="var(--sig1)" fill-opacity="0.7"/>
  <rect x="402" y="30" width="32" height="26" fill="var(--sig1)" fill-opacity="0.7"/>
  <rect x="538" y="30" width="32" height="26" fill="var(--sig1)" fill-opacity="0.7"/>
  <rect x="164" y="70" width="32" height="26" fill="var(--sig2)" fill-opacity="0.7"/>
  <rect x="198" y="70" width="32" height="26" fill="var(--sig2)" fill-opacity="0.7"/>
  <rect x="436" y="70" width="32" height="26" fill="var(--sig2)" fill-opacity="0.7"/>
  <rect x="470" y="70" width="32" height="26" fill="var(--sig2)" fill-opacity="0.7"/>
  <rect x="232" y="110" width="32" height="26" fill="var(--sig3)" fill-opacity="0.7"/>
  <rect x="300" y="110" width="32" height="26" fill="var(--sig3)" fill-opacity="0.7"/>
  <rect x="334" y="110" width="32" height="26" fill="var(--sig3)" fill-opacity="0.7"/>
  <rect x="368" y="110" width="32" height="26" fill="var(--sig3)" fill-opacity="0.7"/>
  <rect x="504" y="110" width="32" height="26" fill="var(--sig3)" fill-opacity="0.7"/>
  <rect x="572" y="110" width="32" height="26" fill="var(--sig3)" fill-opacity="0.7"/>
  <rect x="606" y="110" width="32" height="26" fill="var(--sig3)" fill-opacity="0.7"/>
  <rect x="640" y="110" width="32" height="26" fill="var(--sig3)" fill-opacity="0.7"/>
  <text x="402" y="168" text-anchor="middle" fill="var(--muted)">never runs</text>
  <text x="120" y="202" text-anchor="end" fill="var(--muted)">tick</text>
  <text x="146" y="202" text-anchor="middle" fill="currentColor">0</text>
  <text x="282" y="202" text-anchor="middle" fill="currentColor">4</text>
  <text x="418" y="202" text-anchor="middle" fill="currentColor">8</text>
  <text x="554" y="202" text-anchor="middle" fill="currentColor">12</text>
  <text x="656" y="202" text-anchor="middle" fill="currentColor">15</text>
</svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'In the figure, H changes so that it runs 3 ticks and blocks for 1 in every 4. M still needs 2 ticks in every 8. How many ticks out of every 8 are left for L?',
            kind: 'concept',
            choices: [
              {
                t: 'None',
                ok: true,
                why: 'H now takes 6 of every 8 ticks and M takes the other 2. L stays Ready the whole time and never gets the core, and idle is still starved.',
              },
              {
                t: 'Two',
                why: "That subtracts only H's 6 ticks. M also sits above L, so its 2 ticks come out of the same 8.",
              },
              {
                t: 'Four',
                why: "That uses H's old share of 2 ticks in 8. Work out what H takes once it runs 3 ticks in every 4.",
              },
            ],
          },
        ],
      },
      {
        t: 'widget',
        name: 'rtos-scheduler',
        props: { scenario: 'starvation' },
        title: 'Starvation',
        caption:
          'Make the high-priority task block for part of each period, and watch the starved task start running again.',
      },
      {
        t: 'predict',
        q: 'Single core, preemption and time slicing on, 10 ms tick. Tasks A and B are both priority 2 and never block (each prints its letter in a tight loop). Task C is priority 1 and prints "c". What does the output look like over one second?',
        choices: [
          {
            t: 'Runs of A and B alternating about every 10 ms; no "c" at all.',
            ok: true,
            why: 'A and B share the highest ready priority, so the tick rotates between them. C is lower, and neither A nor B ever blocks, so C is starved.',
          },
          {
            t: 'A, B and C in rotation, with C getting a smaller share of the ticks.',
            why: "FreeRTOS priorities are strict. They aren't weights that divide the time up. A lower priority gets nothing while a higher one is ready.",
          },
          {
            t: 'Only A, because it was created first.',
            why: "With time slicing on, being created first doesn't let one equal-priority task keep the core to itself.",
          },
        ],
        reveal:
          'Strict priority means the lower levels only get what the higher levels leave. On ESP-IDF this output would be followed, after a few seconds, by a task watchdog report, because the idle task on that core is being starved too.',
      },

      `## Periodic work: \`vTaskDelay\` versus \`vTaskDelayUntil\`

Now we can go back to the data logger. FreeRTOS has two delay calls, and the difference between them is what each one measures from.

\`vTaskDelay(n)\` means "block for *n* ticks **from now**". \`vTaskDelayUntil(&last, n)\` means "block until *n* ticks after **the last time I was supposed to wake**", and it updates \`last\` for you.`,
      {
        t: 'code',
        lang: 'c',
        status: 'idf-checked',
        caption:
          'Here are two ways to write a "100 ms" task. Only the second has a 100 ms period. (`take_sample()` stands for your own code.)',
        code: C`/* Drifts: period = work time + 100 ms */
static void sample_task_drifting(void *arg)
{
    for (;;) {
        take_sample();                       /* takes 30 ms */
        vTaskDelay(pdMS_TO_TICKS(100));
    }
}

/* Fixed period: wakes at t0+100, t0+200, t0+300 ... */
static void sample_task_periodic(void *arg)
{
    TickType_t last_wake = xTaskGetTickCount();
    const TickType_t period = pdMS_TO_TICKS(100);

    for (;;) {
        take_sample();
        vTaskDelayUntil(&last_wake, period);
    }
}`,
        explain: [
          {
            lines: '5-6',
            md: 'The delay starts counting when `take_sample()` returns. So each loop lasts 30 + 100 = 130 ms, and the error accumulates: after 1000 samples the task is 30 s late.',
          },
          {
            lines: '13',
            md: "This records the tick count at which the first cycle starts. The variable is the task's time reference, and the kernel advances it by exactly `period` on each call.",
          },
          {
            lines: '18',
            md: 'The kernel computes `last_wake + period` and blocks the task until the tick count reaches it. Any time spent in `take_sample()`, or spent preempted, comes out of the sleep. That way the wake-up instants stay on a fixed grid.',
          },
        ],
      },
      `That explains the data logger at the start of this lesson. A loop of work-then-\`vTaskDelay\` has a period of *delay + work time + any time spent preempted*. With 30 ms of work, an hour of "100 ms" samples takes 1.3 hours, which is the 1 h 18 min on the wall clock.

### Following it tick by tick

Let's scale it down so that it fits on a line. The work takes 1 tick and the intended period is 5 ticks.`,
      {
        t: 'ascii',
        caption:
          'W means the task is working and . means it is Blocked. The first task slips one tick further behind the 5-tick grid on every cycle. The second is pulled back to the grid each time.',
        text: `tick:                  0  1  2  3  4  5  6  7  8  9 10 11 12 13 14 15 16 17 18 19 20
grid (every 5):        |              |              |              |              |

work; vTaskDelay(5)    W  .  .  .  .  .  W  .  .  .  .  .  W  .  .  .  .  .  W  .  .
  starts at 0, 6, 12, 18 ...      period = 1 + 5 = 6 ticks      late by 0, 1, 2, 3 ...

work; vTaskDelayUntil  W  .  .  .  .  W  .  .  .  .  W  .  .  .  .  W  .  .  .  .  W
  starts at 0, 5, 10, 15, 20      period = 5 ticks              late by 0, 0, 0, 0 ...

How vTaskDelayUntil(&last, 5) does it:
  last = 0   work ends at tick 1   wake target = 0 + 5 = 5    sleeps 4 ticks, last = 5
  last = 5   work ends at tick 6   wake target = 5 + 5 = 10   sleeps 4 ticks, last = 10
  If the work once takes 3 ticks:  ends at 13, target still 15, sleeps only 2 ticks.`,
      },
      `You can reproduce the first row in the **Starvation** simulator above. Poller does 1 tick of work and then calls \`vTaskDelay\`. Set its delay to 5 and read off where it runs: ticks 0, 6, 12, 18, 24, and not the 0, 5, 10, 15 you asked for. Background in the same simulator is a \`vTaskDelayUntil\` task. It's released at 0, 10, 20 whatever its run time is.

### What \`vTaskDelayUntil\` does and doesn't fix

\`vTaskDelayUntil\` removes the **drift**, which is the error that accumulates from cycle to cycle. It doesn't remove **jitter**, which is the variation of each individual wake-up. Jitter still comes from tick granularity and from higher-priority tasks.

There's one more behaviour to know about. If one cycle overruns its period, the next wake time is already in the past. So the call returns immediately, and the task runs back-to-back until it has caught up.

Newer kernels provide \`xTaskDelayUntil\`, which returns whether the task really had to sleep. That gives you a cheap overrun detector.`,
      {
        t: 'worked',
        title: 'How far a 50 ms vTaskDelay loop drifts at a 10 ms tick',
        problem:
          'On ESP-IDF with the default 100 Hz tick, a task runs `take_sample()` (12 ms) and then `vTaskDelay(pdMS_TO_TICKS(50))` in a loop. The work starts exactly on a tick. The log assumes sample n was taken at n × 50 ms. Find the real period, then how much log time has passed when the wall clock says one hour.',
        steps: [
          {
            ask: 'How many ticks is the delay?',
            md: '50 × 100 / 1000 = **5 ticks** exactly, with nothing lost to rounding. One tick is 10 ms.',
          },
          {
            ask: 'If the work starts at 0 ms, when does the task wake?',
            md: 'The work ends at 12 ms, 2 ms after the tick at 10 ms. A 5-tick delay ends on the fifth tick interrupt after that: 20, 30, 40, 50, **60 ms**. The delay blocked 60 − 12 = 48 ms, and the next sample starts at 60 ms, on a tick again.',
          },
          {
            ask: 'What is the real period, and how many samples fit in one hour?',
            md: 'Every cycle repeats the same pattern, so the period is **60 ms**. One hour is 3 600 000 ms, which gives 3 600 000 ÷ 60 = **60 000** samples.',
          },
          {
            ask: 'What time does the log show after one wall-clock hour?',
            md: '60 000 × 50 ms = 3 000 000 ms = **50 minutes**, so the log loses 10 minutes every hour. With `vTaskDelayUntil(&last_wake, pdMS_TO_TICKS(50))` the wake-ups land at 50, 100, 150 ms and the log stays within a tick of the wall clock.',
          },
        ],
        takeaway:
          'With `vTaskDelay` the period is the work plus the delay, with the delay ending on a tick: here 12 + 48 = 60 ms. Tick rounding can hide part of the work (12 ms of work added 10 ms), but it never removes the drift.',
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Initialising the wake time inside the loop',
        md: `If you write \`TickType_t last_wake = xTaskGetTickCount();\` **inside** the \`for\` loop, you reset the reference every cycle, and that turns \`vTaskDelayUntil\` back into \`vTaskDelay\`. Initialise it once, before the loop. After that only the kernel updates it.`,
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Choosing priorities',
        md: `Priority should encode **urgency (how soon after becoming ready a task must finish), not importance.** It's a common instinct to put "the main feature" on top, so this is worth stating plainly: the task that must respond within 1 ms goes above the task that must respond within 100 ms, even if the second is "the main feature".

In practice, give short-deadline, short-running tasks high priorities, and give long computations low ones. Keep the number of distinct levels small, and write down the reason for each.

A later lesson shows that assigning priority by period (rate-monotonic) is provably the best fixed assignment for periodic tasks.`,
      },
      {
        t: 'worked',
        title: 'Checking a priority choice against the deadlines',
        problem:
          'Two tasks share one core under preemptive fixed priorities; ignore switch time. Button needs 0.5 ms of CPU, is released every 10 ms and must finish within 5 ms of release. Logger needs 30 ms of CPU, is released every 100 ms and must finish within 100 ms. Compare giving Logger the higher priority with giving Button the higher priority.',
        steps: [
          {
            ask: 'If Logger is higher, how long can Button take to finish?',
            md: 'If Button is released just as Logger starts, Logger runs all 30 ms first. Button then finishes at 30 + 0.5 = **30.5 ms**, six times its 5 ms deadline.',
          },
          {
            ask: 'If Button is higher, what is its worst case?',
            md: 'Nothing can delay it, so it finishes **0.5 ms** after every release.',
          },
          {
            ask: "And Logger's worst case, now that Button preempts it?",
            md: 'Put both releases at 0. Button takes 0.5 ms at each of its releases at 0, 10, 20 and 30 ms, and Logger gets the rest: 9.5 ms done by 10, 19 ms by 20, 28.5 ms by 30. Button runs 30 to 30.5, and Logger finishes its last 1.5 ms at **32 ms**, well inside 100 ms.',
          },
          {
            ask: 'Which assignment do you choose?',
            md: 'Button above Logger: both deadlines hold (0.5 ≤ 5 and 32 ≤ 100). In the other order Button misses its deadline, however important the logger feels.',
          },
        ],
        takeaway:
          "Check a priority choice by working out each task's worst case under it. Putting the shorter deadline on top cost Logger 2 ms here and saved Button a missed deadline.",
      },

      {
        t: 'exercise',
        prompt:
          'A task does 30 ms of work and then calls `vTaskDelay(pdMS_TO_TICKS(100))` in a loop, at the highest priority, with a 10 ms tick. The work begins exactly on a tick. How many seconds late is the start of the 1000th cycle after the first, compared with an ideal 100 ms period?',
        hints: [
          'What is the real period of one pass through the loop, counting both the work and the delay?',
          'The 1000th cycle after the first starts 1000 periods later. Compare 1000 × the real period with 1000 × 100 ms.',
        ],
        answer: { type: 'number', value: 30, tol: 0.5, unit: 's' },
        solution: `First the real period. The work starts on a tick boundary and takes 30 ms, which is 3 ticks, so it also ends on a tick boundary. Then the task sleeps 10 ticks. That makes the period 30 + 100 = 130 ms.

Now multiply. 1000 cycles take 130 s where you intended 100 s, so the cycle starts **30 s late**.

With \`vTaskDelayUntil\` the error after 1000 cycles is zero, give or take one tick of jitter.`,
      },

      {
        t: 'exercise',
        prompt:
          'This ESP-IDF task was written to wait for a "data ready" flag set by another task. Within seconds of start-up the console shows `task_wdt: Task watchdog got triggered ... IDLE0 (CPU 0)`. Explain the cause and rewrite the wait correctly.',
        code: C`static volatile bool data_ready;

static void consumer_task(void *arg)      /* priority 5, pinned to core 0 */
{
    for (;;) {
        while (!data_ready) {
            taskYIELD();
        }
        data_ready = false;
        process_data();
    }
}`,
        hints: [
          'Which of the four states is this task in while it waits?',
          'What does `taskYIELD()` do when no task of equal or higher priority is ready?',
          'Which kernel object lets one task sleep until another task signals it?',
        ],
        answer: {
          type: 'text',
          accept: ['block', 'notif', 'semaphore', 'ulTaskNotifyTake', 'xSemaphoreTake'],
          nudge: 'Name the state the task should be in while waiting, or the API that puts it there.',
        },
        solution:
          'The task never enters the Blocked state. `taskYIELD()` only hands over to tasks of priority ≥ 5. If there are none it returns at once, so the loop spins at full speed.\n\nEverything below priority 5 on core 0 is starved, and that includes the idle task. The task watchdog expects idle to run every few seconds, so it reports the problem.\n\nThe correct version blocks on a kernel object. Here it is with a task notification:\n\n```c\nstatic void consumer_task(void *arg)\n{\n    for (;;) {\n        ulTaskNotifyTake(pdTRUE, portMAX_DELAY);   /* Blocked: uses no CPU */\n        process_data();\n    }\n}\n/* producer: xTaskNotifyGive(consumer_handle); */\n```\nA `vTaskDelay(1)` inside the polling loop would also silence the watchdog, but the task would still be polling. It adds up to a tick of latency, and it wakes the CPU for nothing.',
      },

      {
        t: 'widget',
        name: 'timer-lab',
        props: { mode: 'watchdog' },
        title: 'What a watchdog timeline looks like',
        caption:
          "A watchdog must be fed before it expires. ESP-IDF's task watchdog applies the same idea to the idle tasks: if no feed arrives within the timeout, something has hogged the core.",
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Silencing the task watchdog',
        md: `When the task watchdog fires, it's tempting to raise its timeout, turn it off, or feed it from the busy loop. On the bench the message goes away. On a device in the field you've removed the mechanism that brings a hung unit back without someone travelling to it.

Fix the cause instead: make the waiting task block, as in the exercise above. Keep the watchdog enabled in every build that leaves your desk. If you change its settings while debugging, do it on a development unit and put them back before release.`,
      },

      `## A harder case: what happens after an overrun

A task must send a heartbeat packet every 500 ms. The send normally takes 20 ms, but when the radio is busy it occasionally takes 1.2 s. The task uses \`vTaskDelayUntil\` with a 500 ms period.`,
      {
        t: 'exercise',
        prompt:
          'Describe what the task does in the two cycles following a 1.2 s send. Is that what you want for a heartbeat? Propose a change.',
        hints: [
          'After the long send, where is `last_wake + period` compared with the current tick count?',
          'What does `vTaskDelayUntil` do when the target time has already passed?',
        ],
        solution:
          'The long send finishes 1.2 s after the cycle started. By then the next two wake targets (at +0.5 s and +1.0 s) are already in the past. So `vTaskDelayUntil` returns immediately twice, and the task sends **two heartbeats back to back** before it settles on the grid again at +1.5 s.\n\nFor a heartbeat that isn\'t what you want. A burst of catch-up packets is useless, and it loads a radio that was already busy.\n\nA better design detects the overrun and re-anchors. With `xTaskDelayUntil` you check the return value (`pdFALSE` means "did not sleep: we are late"), and on overrun you set `last_wake = xTaskGetTickCount()` so the schedule restarts from now.\n\nIn general, decide for every periodic task what should happen on overrun (catch up, skip, or raise an error) instead of inheriting the default.',
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Testing overrun behaviour before it drives hardware',
        md: `If a periodic task drives an actuator (a valve, a motor, a relay), the catch-up burst after an overrun sends several commands back to back, closer together than the mechanism may be designed to take. Find out what your task does before that happens on a real machine.

Force an overrun on purpose on a bench unit, for example with a temporary delay inside the work, and with the actuator disconnected or replaced by an LED or a logic analyser channel. Watch the next few cycles, choose catch up, skip or raise an error, and remove the test delay before you build for release.`,
      },

      {
        t: 'refs',
        items: [
          {
            title:
              'Mastering the FreeRTOS Real Time Kernel — task management chapter (states, priorities, vTaskDelayUntil)',
            url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel-Book',
          },
          {
            title: 'FreeRTOS-Kernel: include/task.h (API comments for vTaskDelay, xTaskDelayUntil, taskYIELD)',
            url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel/blob/main/include/task.h',
          },
          {
            title: 'ESP-IDF: Watchdogs — documentation source',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/system/wdts.rst',
            note: 'Covers the task watchdog and how it monitors the idle tasks.',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'A task calls `xQueueReceive(q, &item, pdMS_TO_TICKS(200))` on an empty queue. Which state is it in, and what are the two ways it leaves?',
        kind: 'concept',
        choices: [
          {
            t: 'Blocked; it leaves when an item arrives or when 200 ms of ticks have passed.',
            ok: true,
            why: "A blocking call with a timeout puts the task on two lists at once: the queue's waiting list and the delayed list. Whichever one fires first makes the task ready.",
          },
          {
            t: 'Ready; the kernel runs it briefly on each tick to check whether the queue has data yet.',
            why: "The kernel doesn't poll on a waiting task's behalf. It makes the task ready from inside the send call, or from the tick when the timeout expires.",
          },
          {
            t: 'Suspended; only `vTaskResume` can wake it.',
            why: 'A task enters Suspended through an explicit suspend call (or an indefinite wait). This wait has a finite timeout, which puts it in a different state.',
          },
        ],
      },
      {
        q: 'Which loop gives a task a fixed 50 ms period regardless of how long `work()` takes (as long as it takes less than 50 ms)?',
        kind: 'code',
        choices: [
          {
            t: '`last = xTaskGetTickCount();` once, then `work(); vTaskDelayUntil(&last, pdMS_TO_TICKS(50));` in the loop.',
            ok: true,
            why: 'The wake time is computed from the previous wake time, so the execution time is absorbed into the sleep.',
          },
          {
            t: '`work(); vTaskDelay(pdMS_TO_TICKS(50));` in the loop, at the highest priority so that nothing can preempt it.',
            why: "Priority doesn't come into it. The delay starts after the work finishes, so the period is 50 ms plus the work time, and it drifts even if nothing ever preempts the task.",
          },
          {
            t: '`work(); vTaskDelay(pdMS_TO_TICKS(50) - 1);` in the loop, where the 1 tick taken off is the measured time of `work()`.',
            why: 'A fixed correction only matches one particular execution time. Any variation in the work, or any preemption, brings the drift back.',
          },
        ],
      },
      {
        q: 'Task H (priority 4) runs `for(;;){ poll_sensor(); taskYIELD(); }`. Task L (priority 2) is always ready. How much CPU does L get?',
        kind: 'concept',
        choices: [
          {
            t: 'None. Yield only hands over to tasks of equal or higher priority.',
            ok: true,
            why: 'H stays Ready the whole time. The scheduler always picks the highest-priority Ready task, and that is H again.',
          },
          {
            t: 'About half, since H gives up the processor once in every iteration of its loop.',
            why: "Yielding doesn't lower the caller's priority. If nothing at its level or above is ready, the caller carries straight on.",
          },
          {
            t: 'One tick in every two, because of time slicing.',
            why: 'Time slicing rotates among tasks at the same priority. It never gives a slice to a lower one.',
          },
        ],
      },
      {
        q: 'With a 10 ms tick, a task calls `vTaskDelay(1)` at a random moment. How long is it blocked?',
        kind: 'concept',
        choices: [
          {
            t: 'Anywhere from almost 0 up to 10 ms.',
            ok: true,
            why: 'The delay ends at the next tick interrupt, and the call can be made at any point between two ticks.',
          },
          {
            t: 'Exactly 10 ms, measured from the call.',
            why: 'For that, the kernel would have to start a private timer at the moment of the call. All it does is count tick interrupts.',
          },
          {
            t: 'Between 10 and 20 ms.',
            why: 'That is the range for a 2-tick delay. A 1-tick delay ends on the very next tick.',
          },
        ],
      },
      {
        q: 'Priorities should be assigned mainly according to:',
        kind: 'arch',
        choices: [
          {
            t: "How short each task's deadline is.",
            ok: true,
            why: "Priority exists so that work with little time to spare isn't kept waiting by work that has plenty.",
          },
          {
            t: 'How important the feature is to the customer.',
            why: "An important but slow-paced function (a UI redraw) can wait behind a trivial but urgent one (acknowledging a bus) with no harm. The reverse isn't true.",
          },
          {
            t: 'How much CPU time the task needs.',
            why: 'CPU-hungry tasks usually belong at low priority, where they soak up leftover time instead of blocking urgent work.',
          },
        ],
      },
      {
        q: 'After one overrun cycle of 130 ms in a 50 ms `vTaskDelayUntil` task, what happens next?',
        kind: 'code',
        choices: [
          {
            t: 'The next two calls return immediately and the task runs back-to-back until its schedule catches up.',
            ok: true,
            why: "The stored wake time advances by one period per call. While it's still in the past, the kernel doesn't block the task.",
          },
          {
            t: 'The task sleeps a full 50 ms from the end of the overrun, and its schedule shifts by 80 ms.',
            why: 'That is how a relative delay would behave. The absolute version keeps its original time grid.',
          },
          {
            t: 'The kernel deletes the task for missing its deadline.',
            why: "FreeRTOS doesn't police deadlines. Detecting an overrun and handling it is the application's job.",
          },
        ],
      },
    ],
  },
];

export default { lessons } satisfies SectionPart;
