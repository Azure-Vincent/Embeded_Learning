// Real-time systems, part B: context switching, interrupts, queues and semaphores, races and critical sections.
import type { Lesson } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';

const C = String.raw;

const lessons: Lesson[] = [
  // ───────────────────────────────────────────────────────────────── 5
  {
    id: 'rtos-context-switch',
    title: 'Context switching: what the kernel saves and what it costs',
    minutes: 45,
    summary:
      'How does a processor stop one task in the middle of its instruction stream and resume another? We go through the Cortex-M mechanism in detail and RISC-V in outline.',
    skills: ['rtos-sk-context'],
    blocks: [
      `## Why a context switch has to be budgeted

In the earlier lessons the kernel "switched to another task" and we left it at that. Now we look at what that operation is. A **context switch** is the kernel stopping one task and resuming another: it saves the outgoing task's registers and restores the incoming task's.

It happens whenever the scheduler changes the running task, so it sits underneath every blocking call and every preemption.

A switch isn't free. It uses memory on each task's stack and it takes processor time. A design that doesn't budget for both fails in ways the task code doesn't explain. Here are two examples:

- A task with a 512-byte stack whose loop uses 120 bytes of locals can still overflow its stack, but only when interrupts are busy.
- Raising the tick rate from 100 Hz to 10 kHz "to make delays more precise" makes the whole system measurably slower.

We'll explain both later in this lesson.`,

      `## What a context is

A task's **context** is everything the processor needs in order to continue the task later as if nothing had happened:

- the general-purpose registers (they hold the task's intermediate values);
- the program counter (where it was);
- the status register (condition flags from the last comparison);
- the stack pointer (where its stack is);
- floating-point registers, if the task uses the FPU.

Notice what isn't on the list. The task's *memory*, meaning its stack and any globals, isn't copied anywhere. It stays where it is.

So a [[Context switch]] comes down to five steps: push the outgoing task's registers onto **its own stack**, write the resulting stack pointer into its TCB, pick the next task, read that task's stack pointer from *its* TCB, and pop its registers.`,
      {
        t: 'check',
        questions: [
          {
            q: 'Task A has a 300-byte local array on its stack when the kernel switches it out to run Task B. What happens to that array during the switch?',
            kind: 'concept',
            choices: [
              {
                t: "It stays where it is, on Task A's stack.",
                ok: true,
                why: "A task's memory is never copied. Task B runs on its own stack, so nothing overwrites A's array, and A finds it intact when its stack pointer is restored.",
              },
              {
                t: "It is copied into Task A's TCB so that Task B can reuse that stack area.",
                why: 'The TCB holds a saved stack pointer and bookkeeping, not stack contents. Each task has a stack of its own, so there is nothing to make room for.',
              },
              {
                t: 'It is copied to a kernel save area and copied back when Task A resumes.',
                why: 'Copying stack contents would make every switch cost time in proportion to stack size. The switch saves registers only, and the stack is left in place.',
              },
              {
                t: 'It is lost unless the array was declared static, so A must rebuild it.',
                why: 'Locals survive a switch because the stack holding them survives. A task resumes as if nothing had happened, locals included.',
              },
            ],
          },
        ],
      },

      `## Cortex-M: two stack pointers and three exceptions

Arm designed the Cortex-M exception model with an RTOS in mind. Three features do the work, and we'll take them one at a time.

**Two stack pointers.** The core has a Main Stack Pointer (**MSP**) and a Process Stack Pointer (**PSP**). Exception handlers always use MSP. Thread-mode code (ordinary code that isn't an exception handler) can be switched to PSP, and FreeRTOS runs every task on PSP. So there is **one** interrupt stack (MSP) shared by all ISRs, and each task's stack (PSP) only needs room for that task, plus one exception frame (explained below).

**Automatic stacking.** When any exception is taken, the hardware itself pushes eight words onto the *current* stack: R0 to R3, R12, LR, the return PC and xPSR. These are exactly the registers the C calling convention lets a function clobber, and that's why a Cortex-M ISR can be an ordinary C function. On return, a special value in LR (\`EXC_RETURN\`) tells the core which stack to pop the frame from and which mode to return to.

**Three system exceptions used by the port:**

| Exception | Raised by | FreeRTOS uses it to |
|---|---|---|
| **SVC** | the \`svc\` instruction | start the very first task |
| **SysTick** | a 24-bit down-counter in the core | generate the tick; it calls the tick handler and, if a switch is needed, pends PendSV |
| **PendSV** | software setting a pending bit | perform the context switch |

PendSV is set to the **lowest** interrupt priority, and that choice matters. When an ISR decides a switch is needed, all it does is set the PendSV pending bit. The switch itself runs after every other active ISR has finished. So a context switch never delays a hardware interrupt and never happens in the middle of one.`,
      {
        t: 'ascii',
        caption:
          "This is a task's stack at the moment it has been switched out on a Cortex-M4 (no FPU in use). The hardware pushed the first eight words, and the PendSV handler pushed the rest.",
        text: `higher addresses
  ┌──────────────┐
  │ task's frames │  locals, return addresses of the task's own calls
  ├──────────────┤
  │ xPSR         │ ┐
  │ PC (return)  │ │
  │ LR           │ │ pushed automatically by the core
  │ R12          │ │ on exception entry (8 words = 32 bytes)
  │ R3 R2 R1 R0  │ ┘
  ├──────────────┤
  │ R11 … R4     │ ┐ pushed by the PendSV handler (8 words),
  │ (EXC_RETURN) │ ┘ plus EXC_RETURN on ports with an FPU
  └──────────────┘ ◄ value saved in TCB->pxTopOfStack
lower addresses`,
      },
      {
        t: 'code',
        lang: 'c',
        status: 'pseudo',
        caption:
          "Here's what the Cortex-M PendSV handler does, written as C-like steps. The real handler is a dozen lines of assembly in the port layer.",
        code: C`void PendSV_Handler(void)          /* lowest-priority exception; runs on MSP        */
{
    /* hardware has already pushed R0-R3, R12, LR, PC, xPSR onto the task's PSP stack */
    uint32_t *sp = read_PSP();
    push(sp, R4..R11);             /* the registers hardware did not save           */
    pxCurrentTCB->pxTopOfStack = sp;

    mask_kernel_interrupts();
    vTaskSwitchContext();          /* pxCurrentTCB = highest-priority ready task    */
    unmask_kernel_interrupts();

    sp = pxCurrentTCB->pxTopOfStack;
    pop(sp, R4..R11);
    write_PSP(sp);
    /* exception return: hardware pops R0-R3, R12, LR, PC, xPSR from the NEW task */
}`,
        explain: [
          {
            lines: '4-6',
            md: "After these lines, one pointer stored in the outgoing task's TCB describes that task completely.",
          },
          {
            lines: '9',
            md: 'This is the only C function in the switch. It walks the ready lists (and runs the stack-overflow check if that is enabled).',
          },
          {
            lines: '12-15',
            md: 'Returning from the exception "returns" into a different task from the one that was interrupted. Its PC is whatever was stacked when *it* was last switched out.',
          },
        ],
      },
      {
        t: 'figure',
        caption:
          'An illustrative timeline, not to scale: a tick makes Task B the highest-priority ready task, and the switch itself happens in PendSV once the tick handler has returned.',
        svg: `<svg viewBox="0 0 680 280" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Timeline of Task A, SysTick, PendSV and Task B during one context switch"><g stroke="var(--line)" stroke-dasharray="4 4"><path d="M280 34V190"/><path d="M340 34V190"/><path d="M430 34V190"/></g><g fill="currentColor"><text x="10" y="56">Task A</text><text x="10" y="96">SysTick</text><text x="10" y="136">PendSV</text><text x="10" y="176">Task B</text></g><rect x="110" y="40" width="170" height="24" fill="var(--sig1)" fill-opacity="0.3" stroke="var(--sig1)"/><rect x="280" y="80" width="60" height="24" fill="var(--sig2)" fill-opacity="0.3" stroke="var(--sig2)"/><rect x="340" y="120" width="90" height="24" fill="var(--sig4)" fill-opacity="0.3" stroke="var(--sig4)"/><rect x="430" y="160" width="230" height="24" fill="var(--sig3)" fill-opacity="0.3" stroke="var(--sig3)"/><g fill="var(--surface)" stroke="currentColor"><circle cx="280" cy="20" r="11"/><circle cx="340" cy="20" r="11"/><circle cx="430" cy="20" r="11"/></g><g fill="currentColor" text-anchor="middle"><text x="280" y="25">1</text><text x="340" y="25">2</text><text x="430" y="25">3</text></g><g fill="currentColor"><text x="20" y="220">1  SysTick interrupts A: the core stacks 8 words on A's PSP stack</text><text x="20" y="243">2  PendSV runs last: it saves R4 to R11, picks B, restores B</text><text x="20" y="266">3  Exception return pops B's frame, and B resumes</text></g></svg>`,
      },
      {
        t: 'widget',
        name: 'interrupt-flow',
        props: { arch: 'cortex-m' },
        title: 'Exception entry and return on Cortex-M',
        caption:
          'Step through the stacking, the vector fetch and the return. A context switch is this same sequence with the stack pointer swapped in the middle.',
      },

      `## Why ISRs get their own stack

Suppose interrupts ran on whichever task stack happened to be current. Then **every** task stack would need room for the deepest possible nest of ISRs, and ten tasks would pay for it ten times. With a separate interrupt stack you pay once. On Cortex-M the split comes free with the MSP/PSP pair.

Even so, each task stack must still hold two things beyond the task's own frames. The first is **one hardware exception frame**: the first interrupt that arrives while the task runs is stacked on the task's PSP before the core switches to MSP. The second is the software-saved registers when the task is switched out.

That explains the stack overflow in the first example at the start of the lesson. 120 bytes of locals, plus call frames, plus about 64 bytes of saved context (more than 130 bytes extra with the FPU registers) doesn't fit comfortably in a stack sized for the locals alone.`,
      {
        t: 'check',
        questions: [
          {
            q: 'A Cortex-M4 (no FPU in use) runs six tasks on PSP. The worst-case nest of ISRs needs 400 bytes of stack. How much interrupt-related room must each task stack reserve beyond its own frames?',
            kind: 'arch',
            choices: [
              {
                t: 'One 32-byte exception frame plus the saved registers.',
                ok: true,
                why: 'Only the first exception frame lands on the task stack. The core then switches to MSP, so the 400 bytes of nesting are paid once, on the main stack.',
              },
              {
                t: '400 bytes each, 2400 bytes in all, since any task may be interrupted.',
                why: 'That is the cost on a port where ISRs run on the interrupted task stack. With MSP for handlers, the deep nesting never touches a task stack.',
              },
              {
                t: 'Nothing at all, because every exception frame is pushed onto MSP.',
                why: 'The first frame is pushed onto whichever stack is current when the exception arrives, and while a task runs that is its PSP stack.',
              },
              {
                t: '400 bytes in the highest-priority task only, and nothing elsewhere.',
                why: 'Interrupts preempt any task whatever its priority, so task priority does not decide where ISR nesting lands.',
              },
            ],
          },
        ],
      },

      `## RISC-V in outline

RISC-V (ESP32-C3, ESP32-C6, the second core of the MAX78000) makes the opposite design choice: **the hardware saves almost nothing.**

RISC-V calls an exception or interrupt a **trap**, and it keeps its control state in **CSRs** (control and status registers). On a trap the core copies the PC into the \`mepc\` CSR, records the cause in \`mcause\`, updates \`mstatus\`, and jumps to the trap vector. That's all the hardware does.

The rest is software. Every general-purpose register is saved by software, and the port's trap handler switches to a dedicated interrupt stack by hand. A task asks for a switch with the \`ecall\` instruction (or the port pends a software interrupt), and the tick comes from the machine timer.`,
      {
        t: 'widget',
        name: 'interrupt-flow',
        props: { arch: 'riscv' },
        title: 'The same event on RISC-V',
        caption:
          "Compare this with Cortex-M. Here CSRs record where to return, and the handler's own prologue saves the registers.",
      },
      `The original ESP32 and the ESP32-S3 use Xtensa cores. Their register-window mechanism makes the saved context larger and the port more involved. You don't need the details to use FreeRTOS on them. You do need to know that their task stacks must be sized generously and measured.`,

      `## What a context switch costs in time

A context switch costs time in three places: saving and restoring registers (a few dozen memory accesses), the scheduler's selection, and, on bigger cores, cache effects. On a Cortex-M it's typically in the range of microseconds. **Measure it on your own target** rather than quoting a figure.

Here's what matters for design:

- Each tick interrupt costs time even when no switch results. Tick rate × tick cost is a constant tax on the CPU. This is the second example from the start of the lesson: 10 kHz ticks spend a noticeable fraction of the processor on bookkeeping.
- Every blocking hand-off between tasks costs two switches (out and back). A design that passes single bytes between tasks through a queue pays that per byte.
- A higher tick rate doesn't make the system "more real-time". Response to events comes from interrupts and priorities. The tick plays no part in it.`,
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Raising the tick rate to get precise timing',
        md: `If you need a 250 µs period, don't set the tick to 4 kHz. Use a hardware timer with its own interrupt. If a task must do the work, wake that task from the timer ISR. The tick is for coarse timeouts and delays.`,
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Does this task need the FPU?',
        md: `On a Cortex-M4F, a task that uses floating point has 16 or more extra registers to save.

FreeRTOS ports use *lazy stacking*, which means the FPU registers are only saved for tasks that have used the FPU. So a task that never touches the FPU doesn't pay, but a task that does needs a noticeably larger stack. And if you use floating point inside an ISR, you extend the cost to every interrupt entry.

So keep float maths in as few tasks as you can, and keep it out of ISRs. (On ESP-IDF, check the documentation for FPU use in ISRs on your chip. It is restricted.)`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'You allow 2 % of the CPU for tick overhead. Suppose a tick costs 4 µs and, in the worst case, a 12 µs switch follows every tick. What is the highest tick rate that fits the budget?',
            kind: 'concept',
            choices: [
              {
                t: '1250 Hz',
                ok: true,
                why: 'Each tick costs 4 + 12 = 16 µs in the worst case, and 0.02 / 16 µs = 1250 ticks per second. A 1 kHz tick fits with room to spare.',
              },
              {
                t: '5000 Hz',
                why: 'That budget counts only the 4 µs tick handler. In the worst case every tick is followed by a switch, and that time comes out of the same 2 %.',
              },
              {
                t: '1667 Hz',
                why: 'That counts only the 12 µs switch. The tick handler runs on every tick whether or not a switch follows, so its cost belongs in the sum.',
              },
              {
                t: '125 Hz',
                why: 'This treats 2 % as 0.002. Two per cent is 0.02 of each second, which is 20 000 µs to spend on ticks.',
              },
            ],
          },
        ],
      },
      {
        t: 'worked',
        title: 'What passing bytes one at a time costs',
        problem: `A UART receives a continuous stream at 115200 baud. Each byte takes 10 bits on the wire (a start bit, 8 data bits and a stop bit). A driver task passes every byte through a queue to a higher-priority parser task, and each hand-off costs two context switches (out and back).

Suppose you have measured a switch at 12 µs on your target, as in the exercise below. How much of the CPU goes on switching, and how much would it be if the parser were woken once per 32 bytes instead?`,
        steps: [
          {
            ask: 'How many bytes arrive each second?',
            md: '115200 bits/s ÷ 10 bits per byte = **11520 bytes/s**.',
          },
          {
            ask: 'What does switching cost for one byte?',
            md: 'Two switches per hand-off: 2 × 12 µs = **24 µs** per byte.',
          },
          {
            ask: 'What fraction of each second does that use?',
            md: '11520 × 24 µs = 276 480 µs, which is 0.276 s of every second: **about 27.6 %** of the CPU spent on switching alone, before the parser does any work.',
          },
          {
            ask: 'And with one wake-up per 32 bytes?',
            md: '11520 ÷ 32 = 360 wake-ups per second. 360 × 24 µs = 8640 µs, which is **about 0.86 %** of the CPU.',
          },
        ],
        takeaway:
          'The switching cost follows the number of hand-offs, not the number of bytes. Batch the data so that one wake-up carries many bytes (a later lesson introduces the stream buffer for this). The 12 µs is an assumption: measure the switch time on your own target before you decide a driver needs redesigning.',
      },

      {
        t: 'predict',
        q: "On a Cortex-M running FreeRTOS, a UART ISR (priority above the kernel's PendSV) gives a semaphore that readies a high-priority task and requests a switch. A timer ISR of even higher priority fires while the UART ISR is still running. In what order do these complete: UART ISR, timer ISR, PendSV (context switch), high-priority task starts?",
        choices: [
          {
            t: 'Timer ISR, UART ISR, PendSV, then the task.',
            ok: true,
            why: 'The timer ISR preempts and finishes first. The UART ISR then resumes and finishes. Only after that is the lowest-priority exception, PendSV, allowed to run, and its return lands in the new task.',
          },
          {
            t: 'UART ISR, PendSV, the task, then the timer ISR.',
            why: "A pending interrupt of higher priority than the running handler is taken at once. It doesn't wait for a task switch.",
          },
          {
            t: 'PendSV immediately, then the task, then both ISRs.',
            why: "PendSV has the lowest priority precisely so that it can't run while any other handler is active.",
          },
        ],
        reveal:
          'All the interrupt work finishes before any task-level switching happens. The request for a switch is a pending bit, and it waits its turn like any other.',
      },

      {
        t: 'exercise',
        prompt:
          'A system runs a 1 kHz tick. Suppose you measure the tick interrupt at 4 µs when no switch happens and a full context switch at 12 µs. In the worst case a switch happens on every tick. What percentage of CPU time is spent on tick plus switch overhead?',
        hints: [
          'The overhead in each tick is the tick handler plus one switch.',
          'Divide that overhead by the tick period, which is 1000 µs at 1 kHz.',
        ],
        answer: { type: 'number', value: 1.6, tol: 0.05, unit: '%' },
        solution: `Each tick costs the handler plus a switch: 4 + 12 = 16 µs. A tick comes every 1000 µs, so the overhead is 16 / 1000 = **1.6 %**.

Now try the 10 kHz tick from the start of the lesson. The same numbers give 16 %, so the "more precise" tick would cost a sixth of the processor.

The figures are invented for the exercise. Measure your own with a GPIO toggle around the handler.`,
      },

      {
        t: 'exercise',
        prompt:
          "Stack budget. On a Cortex-M4 without FPU use, a task's deepest call chain needs 3 nested frames of 48, 96 and 160 bytes. Add one hardware exception frame (32 bytes) and the software-saved context (36 bytes). Then add a 25 % safety margin on top of that total and round up to a multiple of 64 bytes. What stack size in bytes do you allocate?",
        hints: [
          'Start with the call chain. Sum the three frames: 48 + 96 + 160.',
          'Now add the two pieces of context, 32 + 36, to that sum.',
          'Multiply the total by 1.25 for the margin, then round up to the next multiple of 64.',
        ],
        answer: { type: 'number', value: 512, tol: 0, unit: 'bytes' },
        solution: `Let's build the budget in order:

1. The call chain: 48 + 96 + 160 = 304 bytes.
2. Add the exception frame and the saved context: 304 + 32 + 36 = 372 bytes.
3. Add the 25 % margin: 372 × 1.25 = 465 bytes.
4. Round up to a multiple of 64: **512 bytes**.

How you pass that number depends on the port. On upstream FreeRTOS you would pass 128 (words). On ESP-IDF you would pass 512 (bytes), and on an ESP32 this would still be far too small in practice, because the context and library calls are much heavier there.

A calculated budget is a starting point. The evidence is the high-water mark measured under worst-case load.`,
      },
      {
        t: 'worked',
        title: 'Shrinking a stack from a measured high-water mark',
        problem: `During development a task was created with a 1024-byte stack. You run the worst-case test (every interrupt source busy, the longest code paths exercised) and the high-water mark reports that **600 bytes** were never used.

You want to reclaim RAM, using the same rule as the exercise above: a 25 % margin, rounded up to a multiple of 64 bytes. What size do you set, and what do you check before you trust it?`,
        steps: [
          {
            ask: 'How much stack did the task use at its deepest?',
            md: 'The high-water mark is the least free space ever seen, so the worst use is 1024 − 600 = **424 bytes**. Check the unit first: the high-water mark is reported in the same unit you created the stack with (words on upstream FreeRTOS, bytes on ESP-IDF).',
          },
          {
            ask: 'What does the 25 % margin give?',
            md: '424 × 1.25 = **530 bytes**.',
          },
          {
            ask: 'Rounded up to a multiple of 64?',
            md: '530 ÷ 64 = 8.3, so round up to 9 × 64 = **576 bytes**. That frees 1024 − 576 = 448 bytes.',
          },
          {
            ask: 'Why is the measurement not the whole story?',
            md: 'A high-water mark only records paths that actually ran. If the test missed an error path or a rare interrupt pattern, the real worst case is deeper. So rerun the same worst-case test at 576 bytes with the run-time stack overflow check enabled, and look at the new high-water mark (it should leave about the margin you added).',
          },
        ],
        takeaway:
          'Size from the measured worst case plus a margin, then prove the new size with the same test and the overflow check on. Change one task at a time, so that a failure points at one stack.',
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Measuring timing and resizing stacks without breaking anything',
        md: `To time the tick or a switch you toggle a GPIO and watch it on a scope. Pick a pin that the schematic shows as unconnected. A pin wired to another device's output turns into a short between two drivers when you make it an output, and that can damage either part.

When you shrink stacks, work on a development unit with the stack overflow check enabled, change one task at a time, and keep the last known-good build so that you can roll back. An overflow corrupts whatever lies next to the stack, and the symptom can appear far from the cause.`,
      },

      `## A harder case: an ISR that needs a lot of stack`,
      {
        t: 'exercise',
        prompt:
          "A product has 8 tasks. A new requirement adds an interrupt handler that calls a signal-processing routine needing 1.5 KB of stack. Compare the RAM cost on (a) a port where ISRs run on the interrupted task's stack and (b) a port with a separate interrupt stack. What would you do to the design regardless of the port?",
        hints: [
          'In (a), which of the tasks might be the one running when the interrupt fires?',
          'Think about what an ISR is for. Is 1.5 KB of work something an ISR should be doing?',
        ],
        solution:
          "(a) Any of the 8 tasks may be the one that gets interrupted, so all 8 stacks must grow by 1.5 KB: 8 × 1.5 = **12 KB**.\n\n(b) Only the interrupt stack grows: **1.5 KB**.\n\nWhichever port you have, the design needs changing. An ISR that needs 1.5 KB of stack is doing task-level work. Move the processing into a task that the ISR wakes (this is deferred interrupt handling, the subject of the next lesson). Then exactly one task stack carries the 1.5 KB, the ISR returns in microseconds, and other interrupts aren't held off while the maths runs.",
      },

      {
        t: 'refs',
        items: [
          {
            title: 'Arm: Cortex-M exception model (ARMv7-M Architecture Reference Manual, exception entry and return)',
            url: 'https://developer.arm.com/documentation',
            note: 'Search for the ARMv7-M or ARMv6-M Architecture Reference Manual, and read the section on exception entry behaviour.',
          },
          {
            title: 'FreeRTOS-Kernel: portable/GCC/ARM_CM4F/port.c (PendSV, SVC and SysTick handlers)',
            url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel/blob/main/portable/GCC/ARM_CM4F/port.c',
          },
          {
            title: 'RISC-V privileged specification (machine-mode traps, mepc/mcause/mstatus)',
            url: 'https://github.com/riscv/riscv-isa-manual',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'On Cortex-M, which registers does the *hardware* push when an exception is taken?',
        kind: 'arch',
        choices: [
          {
            t: 'R0–R3, R12, LR, PC and xPSR.',
            ok: true,
            why: 'These are the caller-saved registers of the Arm calling convention, plus what the core needs in order to resume. Saving them is what lets handlers be plain C functions.',
          },
          {
            t: 'All sixteen core registers.',
            why: 'The hardware leaves R4 to R11 alone. A C handler preserves them itself if it uses them, and the RTOS port saves them only when it switches tasks.',
          },
          {
            t: 'Only the return PC, into a link register.',
            why: 'Saving only the PC is closer to what RISC-V does (into a CSR). Cortex-M stacks a full eight-word frame.',
          },
        ],
      },
      {
        q: 'Why does FreeRTOS on Cortex-M do the actual switch in PendSV at the lowest interrupt priority?',
        kind: 'arch',
        choices: [
          {
            t: 'So the switch runs only after every other interrupt handler has finished.',
            ok: true,
            why: 'An ISR only sets a pending bit. The heavier work of saving and restoring waits until no hardware interrupt is active.',
          },
          {
            t: 'Because PendSV is the only exception that is allowed to read and write the process stack pointer.',
            why: 'Any handler can read and write PSP with the appropriate instructions. The choice has to do with ordering, and access plays no part.',
          },
          {
            t: 'So that task switches are as fast as possible.',
            why: "The lowest priority makes it run last, which isn't the same as fastest. The benefit is that switching doesn't add to interrupt latency.",
          },
        ],
      },
      {
        q: 'Tasks run on PSP and handlers on MSP. What is the main RAM benefit?',
        kind: 'arch',
        choices: [
          {
            t: "Worst-case interrupt nesting is budgeted once, not in every task's stack.",
            ok: true,
            why: 'Only the first exception frame lands on the task stack. Everything deeper uses the single main stack.',
          },
          {
            t: 'Tasks no longer need stacks of their own.',
            why: 'Each task still needs a stack for its calls, its locals and its saved context.',
          },
          {
            t: 'The core can then detect every task stack overflow in hardware and raise a fault.',
            why: "Having two stack pointers doesn't give you bounds checking. To detect an overflow you need stack-limit registers, an MPU region, or the kernel's software check.",
          },
        ],
      },
      {
        q: 'How does RISC-V trap entry differ from Cortex-M exception entry?',
        kind: 'arch',
        choices: [
          {
            t: 'The hardware saves the return address and cause in CSRs; software must save every general-purpose register.',
            ok: true,
            why: "There's no automatic stack frame, so the first instructions of the trap handler store the registers it is going to disturb.",
          },
          {
            t: 'RISC-V pushes all 31 general-purpose registers automatically, where Cortex-M pushes only eight.',
            why: "It pushes none of them. Saving them is entirely the handler's job.",
          },
          {
            t: 'RISC-V cannot nest interrupts, so its handlers need no stack of their own.',
            why: 'Nesting is possible. Software has to arrange it by re-enabling interrupts once it has saved state.',
          },
        ],
      },
      {
        q: 'A team raises the tick from 100 Hz to 5 kHz to "improve responsiveness to button presses" handled by an interrupt and a semaphore. What actually changes?',
        kind: 'concept',
        choices: [
          {
            t: 'Tick overhead rises fifty-fold; the response to the button is unchanged.',
            ok: true,
            why: 'The response never depended on the tick. The ISR makes the task ready and requests a switch immediately. The tick only governs delays and timeouts.',
          },
          {
            t: 'The button task now starts within 200 µs of the press instead of within 10 ms.',
            why: "That would only be true if the task were found by polling at each tick. A wake-up driven by an ISR doesn't wait for a tick.",
          },
          {
            t: 'Nothing measurable changes, since the tick only counts time.',
            why: 'Something does change. Count how many tick interrupts the CPU now has to service each second.',
          },
        ],
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 6
  {
    id: 'rtos-interrupts',
    title: 'Interrupt priorities and deferred interrupt handling',
    minutes: 50,
    summary:
      "Hardware priority isn't task priority. We cover which kernel calls an ISR may make, how you wake a task from an ISR, and why you should.",
    skills: ['rtos-sk-isr-defer'],
    blocks: [
      `## Why interrupt priority and task priority are separate

A microcontroller running an RTOS has two priority systems. **Interrupt priority** is enforced by hardware and orders the interrupt handlers. **Task priority** is used by the scheduler and orders the tasks.

Every driver that hands work from an interrupt to a task depends on the rules that connect the two: which kernel calls an ISR may make, how an ISR wakes a task, and which interrupts may call the kernel at all. When you break those rules you get lock-ups and corrupted kernel data that appear only occasionally.

The most basic rule is that an ISR can't wait for anything. Here's an example of what happens when one tries. A button ISR calls \`xSemaphoreTake(i2c_mutex, portMAX_DELAY)\`, so that it can read a port expander over I2C and find out which key was pressed. It works on the bench most of the time. Sometimes the board locks up solid, and sometimes it resets with an assertion from deep inside the kernel.

You might reason that the ISR is the most urgent code in the system, so it should be allowed to wait for the bus. It isn't, and the reason comes from the difference between the two priority systems.`,

      `## Two different priority systems

**Interrupt priority** is implemented in hardware by the interrupt controller (the NVIC on Cortex-M). It decides which *handler* runs when several are pending, and whether one handler may preempt another.

**Task priority** is a number in a TCB. Scheduler *software* uses it to choose among ready tasks.

The two aren't on one scale. The relationship between them is absolute:

> **Every ISR, even the lowest-priority one, preempts every task, even the highest-priority one.**

The scheduler only gets to choose a task when no handler is active.

Now follow the consequence for an ISR. An ISR isn't a task. It has no TCB, so it can't be placed on a waiting list, and so it **cannot block**. Any API that might block is forbidden in an ISR: taking a mutex, waiting on a queue, \`vTaskDelay\`, most \`printf\`/logging paths, anything that allocates.

That settles the button example from the start of this lesson. The ISR tries to block on a mutex held by a task. That task can never run to release the mutex, because the ISR is in the way.`,
      {
        t: 'callout',
        kind: 'warn',
        title: 'The numbers run in opposite directions on Cortex-M',
        md: `For FreeRTOS **task** priorities, a larger number is more urgent. For Cortex-M **interrupt** priorities, a *smaller* number is more urgent (0 is the highest).

Also, only the top few bits of the 8-bit priority field are implemented. The MSPM0L2228's Cortex-M0+ has 2 priority bits, which gives 4 levels (as on every Cortex-M0+).

Say "logically higher" and "numerically lower" out loud when you configure these.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'On a Cortex-M FreeRTOS system, the UART interrupt has priority 1 and the timer interrupt has priority 3. Task A has task priority 1 and Task B has task priority 3. Which statement is right?',
            kind: 'arch',
            choices: [
              {
                t: 'The UART ISR outranks the timer ISR; Task B outranks Task A.',
                ok: true,
                why: 'Interrupt priorities run with smaller numbers more urgent, and FreeRTOS task priorities run with larger numbers more urgent, so the two pairs point in opposite directions.',
              },
              {
                t: 'The timer ISR outranks the UART ISR; Task B outranks Task A.',
                why: 'This reads the interrupt numbers the way task numbers work. On Cortex-M, 0 is the most urgent interrupt level.',
              },
              {
                t: 'The UART ISR outranks the timer ISR; Task A outranks Task B.',
                why: 'This reads the task numbers the way interrupt numbers work. For FreeRTOS tasks, a larger number is more urgent.',
              },
              {
                t: 'Task B can hold off the timer ISR, since 3 is high on both scales.',
                why: 'The scales are separate, and every ISR preempts every task, whatever the numbers say.',
              },
            ],
          },
        ],
      },

      `## The FromISR API

If an ISR can't block, how does it talk to the kernel at all? Through a second set of kernel functions that are safe in an ISR. Their names end in \`FromISR\`.

They differ from the task versions in two ways. They **never block** (they return a failure code instead). And they don't switch tasks themselves: they **tell you** whether a switch is needed, through an out-parameter usually called \`pxHigherPriorityTaskWoken\`.`,
      {
        t: 'code',
        lang: 'c',
        status: 'idf-checked',
        caption:
          "Deferred interrupt handling on ESP-IDF with a direct-to-task notification. The calls were checked against the ESP-IDF v6.1 headers, and `handle_press()` is your own code. It wasn't compiled as a whole or run on a board here.",
        code: C`#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/gpio.h"
#include "esp_attr.h"

#define BUTTON_GPIO 27
static void handle_press(void) { /* your application code: may block, log, take a mutex */ }
static TaskHandle_t s_button_task;

static void IRAM_ATTR button_isr(void *arg)
{
    BaseType_t woken = pdFALSE;
    vTaskNotifyGiveFromISR(s_button_task, &woken);
    portYIELD_FROM_ISR(woken);
}

static void button_task(void *arg)
{
    for (;;) {
        ulTaskNotifyTake(pdTRUE, portMAX_DELAY);     /* sleep until the ISR signals */
        vTaskDelay(pdMS_TO_TICKS(20));               /* let contact bounce settle   */
        ulTaskNotifyTake(pdTRUE, 0);                 /* forget edges seen while bouncing */
        if (gpio_get_level(BUTTON_GPIO) == 0) {
            handle_press();                          /* may block, log, take a mutex */
        }
    }
}

void app_main(void)
{
    gpio_config_t io = {
        .pin_bit_mask = 1ULL << BUTTON_GPIO,
        .mode = GPIO_MODE_INPUT,
        .pull_up_en = GPIO_PULLUP_ENABLE,
        .intr_type = GPIO_INTR_NEGEDGE,
    };
    gpio_config(&io);

    xTaskCreate(button_task, "button", 3072, NULL, 10, &s_button_task);

    gpio_install_isr_service(0);
    gpio_isr_handler_add(BUTTON_GPIO, button_isr, NULL);
}`,
        explain: [
          {
            lines: '10',
            md: '`IRAM_ATTR` places the handler in internal RAM, so it can run even while the flash cache is disabled (during a flash write). This is specific to ESP chips. A Cortex-M handler needs no such attribute.',
          },
          {
            lines: '12',
            md: 'This must start as `pdFALSE`. The kernel only ever sets it to `pdTRUE` and never clears it.',
          },
          {
            lines: '13',
            md: "This increments the task's notification value. If the task was blocked waiting for it, the call also moves the TCB to its ready list. And if that task has a higher priority than the one that was interrupted, `woken` becomes `pdTRUE`.",
          },
          {
            lines: '14',
            md: 'If `woken` is true, this requests a context switch, so that the interrupt returns straight into `button_task` instead of the task that was interrupted. Without this line the woken task waits until the next tick or the next blocking call, which is up to a whole tick of extra latency.',
          },
          {
            lines: '20',
            md: 'The task is Blocked here and uses no CPU. `pdTRUE` clears the count on exit, so any edges that arrived before the task got here collapse into one wake-up.',
          },
          {
            lines: '21-22',
            md: 'A bouncing contact produces more falling edges during the 20 ms wait, and each one sets the notification again. The second take, with a timeout of 0, clears them without blocking. If you leave it out, the loop comes round, finds a notification already pending, waits 20 ms, sees the button still held and reports the same press a second time.',
          },
          {
            lines: '39-42',
            md: 'The task is created **before** the interrupt is enabled, so the ISR never uses an uninitialised handle.',
          },
        ],
      },
      `What you've read is **[[Deferred interrupt handling]]**. The ISR does only what must happen at interrupt level (acknowledge the hardware, capture volatile data) and hands the rest to a task.

Why is that better than doing everything in the ISR? Because the task's *task priority* now decides how soon the rest runs relative to other tasks, and that puts the decision back under the scheduler's control. A deferred handler with a high task priority runs immediately after the ISR, almost as if it were part of it, but it's allowed to block.`,
      {
        t: 'widget',
        name: 'rtos-scheduler',
        props: { scenario: 'isr-defer' },
        title: 'ISR, then the task it wakes',
        caption:
          'The simulator starts with the deferred handler in the wrong place: Handler has priority 1, below a Worker (priority 2) that never blocks. Run it, then raise Handler above Worker and compare what you see with the trace below.',
      },
      {
        t: 'ascii',
        caption:
          "These are the simulator's two outcomes, tick by tick. ! is the ISR (1 tick), H is Handler (2 ticks of work per byte) and W is Worker. The interrupt fires at ticks 4, 12, 20 and 28.",
        text: `tick:               0  1  2  3  4  5  6  7  8  9 10 11 12 13 14 15 16 17 18 19 20 21 22

Handler priority 1 (below Worker): the ISR runs, the handling never does
runs:               W  W  W  W  !  W  W  W  W  W  W  W  !  W  W  W  W  W  W  W  !  W  W
  tick 4   ISR preempts Worker, gives the semaphore (count 0 -> 1), returns.
  tick 5   Handler is Ready, but Worker (2) outranks it (1) and never blocks: Worker runs.
  tick 12  ISR gives again. The count is already 1 and cannot go higher: this event is LOST.
  ticks 20, 28: lost again. Handler has not run once.

Handler priority 3 (above Worker): deferred handling as intended
runs:               W  W  W  W  !  H  H  W  W  W  W  W  !  H  H  W  W  W  W  W  !  H  H
  tick 0   Handler is picked first, finds the semaphore empty and Blocks at once
           (the call takes no time in this model), so Worker has the whole tick.
  tick 4   ISR preempts Worker, gives the semaphore: Handler becomes Ready.
  tick 5   On the way out of the ISR the scheduler picks Handler (3 > 2), not Worker.
  ticks 5-6  Handler does its 2 ticks of work, takes the semaphore again and Blocks.
  tick 7   Worker resumes where it was interrupted. Nothing is lost.`,
      },
      `The trace shows two things.

First, the ISR always runs at once, whatever the task priorities. But the *work* is done by a task, and a task waits its turn.

Second, a binary semaphore remembers one event. So a handler that falls behind doesn't only respond late. It loses events.

With equal priorities (try Handler = 2) the simulator shows the middle case: Handler gets its turn one tick late, by round-robin.`,
      {
        t: 'predict',
        q: 'An ISR calls `xSemaphoreGiveFromISR(sem, &woken)` and then returns **without** calling `portYIELD_FROM_ISR(woken)`. The task waiting on the semaphore has the highest priority in the system. The tick is 10 ms. When does that task run?',
        choices: [
          {
            t: 'At the next tick, or sooner if the interrupted task happens to block or yield first.',
            ok: true,
            why: 'The task is on the ready list, but nobody asked for a switch. The interrupt returns to the task it interrupted, and the scheduler only notices at its next opportunity, which can be up to about 10 ms later.',
          },
          {
            t: 'Immediately; the kernel always switches when a higher-priority task becomes ready.',
            why: 'From an ISR, the kernel deliberately leaves the switch request to the caller. That way an ISR handling many events can request one switch at the end.',
          },
          {
            t: 'Never; the give is lost.',
            why: 'The semaphore was given and the task was made ready, so nothing is lost. Think about what the missing call would have asked for.',
          },
        ],
        reveal:
          "Forgetting the yield doesn't break correctness, and that's why the bug survives testing. It shows up as response-time jitter of up to one tick: sometimes fast (when the tick happens to follow), sometimes slow.",
      },
      {
        t: 'figure',
        caption:
          'An illustrative timeline, not to scale. With the yield, the interrupt returns straight into the woken Handler task; without it, the interrupted Task L carries on until the next tick.',
        svg: `<svg viewBox="0 0 680 230" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Two timelines comparing an ISR that yields with one that does not"><g stroke="var(--line)" stroke-dasharray="4 4"><path d="M60 46V172"/><path d="M560 46V172"/></g><g fill="currentColor"><text x="20" y="38">With portYIELD_FROM_ISR(woken)</text><text x="20" y="118">Without the yield</text></g><g fill="var(--surface)" stroke-width="2"><rect x="60" y="50" width="140" height="30" stroke="var(--sig6)"/><rect x="200" y="50" width="45" height="30" stroke="var(--sig2)"/><rect x="245" y="50" width="135" height="30" stroke="var(--sig3)"/><rect x="380" y="50" width="280" height="30" stroke="var(--sig6)"/><rect x="60" y="130" width="140" height="30" stroke="var(--sig6)"/><rect x="200" y="130" width="45" height="30" stroke="var(--sig2)"/><rect x="245" y="130" width="315" height="30" stroke="var(--sig6)"/><rect x="560" y="130" width="100" height="30" stroke="var(--sig3)"/></g><g fill="currentColor" text-anchor="middle"><text x="130" y="70">Task L</text><text x="222" y="70">ISR</text><text x="312" y="70">Handler</text><text x="520" y="70">Task L</text><text x="130" y="150">Task L</text><text x="222" y="150">ISR</text><text x="402" y="150">Task L</text><text x="610" y="150">Handler</text><text x="60" y="188">tick</text><text x="560" y="188">tick</text></g><path d="M245 200V208H560V200" fill="none" stroke="currentColor"/><text x="402" y="224" fill="currentColor" text-anchor="middle">up to one tick of extra delay</text></svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'One ISR drains a hardware FIFO and calls `xQueueSendFromISR` three times, once for each of three queues, and each send may ready a different task. How should it request the switch?',
            kind: 'code',
            choices: [
              {
                t: 'Pass one `woken` to all three calls and yield once at the end.',
                ok: true,
                why: 'The kernel only ever sets the flag, so it ends up true if any of the sends readied a task that outranks the interrupted one. One request at the end covers all three.',
              },
              {
                t: 'Call `portYIELD_FROM_ISR` straight after each send, three times.',
                why: 'The switch only happens once the handler returns, so extra requests in the middle add work without changing the outcome.',
              },
              {
                t: 'Give each call its own flag and yield on the last flag only.',
                why: 'The last send may ready nothing while an earlier one readied an urgent task. Looking at one flag drops the others.',
              },
              {
                t: 'Skip the yield, because three sends will force a switch anyway.',
                why: 'From an ISR the kernel never switches by itself. Without a request the woken task waits for the next tick or the next blocking call.',
              },
            ],
          },
        ],
      },

      `## Which interrupts may call the kernel

There's one more rule, and it concerns which interrupts are allowed to use the \`FromISR\` functions at all.

FreeRTOS protects its own data structures by masking interrupts briefly. On Cortex-M3/M4/M7 it doesn't mask *all* of them. It raises the \`BASEPRI\` register to \`configMAX_SYSCALL_INTERRUPT_PRIORITY\`, and that masks only the interrupts at or below that urgency. So your interrupts fall into two groups:

| Interrupt priority | Masked by kernel critical sections? | May call \`…FromISR\` API? |
|---|---|---|
| logically **at or below** \`configMAX_SYSCALL_INTERRUPT_PRIORITY\` (numerically ≥) | yes, briefly | **yes** |
| logically **above** it (numerically <) | never | **no, never** |

Interrupts above the threshold have zero kernel-induced latency, which is what you want for something like motor commutation. The price is that they must not touch any kernel object, because they can interrupt the kernel halfway through updating a list.

On Cortex-M0/M0+ there's no \`BASEPRI\`. The port masks all interrupts in critical sections, so no interrupt escapes the kernel's masking.

### A classic bug from the reset state

Cortex-M interrupt priorities default to 0, the **highest**. So an interrupt you enabled without setting its priority is above the threshold, and its \`FromISR\` call corrupts kernel lists at random. With \`configASSERT\` defined, recent FreeRTOS ports check for this and stop at the offending call.

### The same rule on ESP32-family chips

On ESP32-family chips the equivalent rule is expressed in interrupt *levels*. Ordinary C handlers registered through the ESP-IDF interrupt allocator may use the \`FromISR\` API. High-level interrupts have special rules. Check the ESP-IDF "High Priority Interrupts" guide for your chip rather than assuming Cortex-M numbers.`,
      {
        t: 'figure',
        caption:
          'The Cortex-M4 example from the exercise later in this lesson: 16 levels, with configMAX_SYSCALL_INTERRUPT_PRIORITY at level 5. Levels 0 to 4 are never masked by the kernel and must not call it.',
        svg: `<svg viewBox="0 0 680 215" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Interrupt priority levels 0 to 15 split at the syscall threshold, level 5"><g fill="var(--muted)"><text x="40" y="28">← more urgent</text><text x="648" y="28" text-anchor="end">less urgent →</text></g><rect x="40" y="44" width="190" height="36" fill="var(--bad-soft)" stroke="var(--bad)"/><rect x="230" y="44" width="418" height="36" fill="var(--ok-soft)" stroke="var(--ok)"/><g stroke="var(--line)"><path d="M78 44V80M116 44V80M154 44V80M192 44V80M268 44V80M306 44V80M344 44V80M382 44V80M420 44V80M458 44V80M496 44V80M534 44V80M572 44V80M610 44V80"/></g><g fill="currentColor" text-anchor="middle"><text x="59" y="67">0</text><text x="97" y="67">1</text><text x="135" y="67">2</text><text x="173" y="67">3</text><text x="211" y="67">4</text><text x="249" y="67">5</text><text x="287" y="67">6</text><text x="325" y="67">7</text><text x="363" y="67">8</text><text x="401" y="67">9</text><text x="439" y="67">10</text><text x="477" y="67">11</text><text x="515" y="67">12</text><text x="553" y="67">13</text><text x="591" y="67">14</text><text x="629" y="67">15</text></g><path d="M230 36V178" stroke="var(--copper)" stroke-width="3"/><g fill="currentColor" text-anchor="middle"><text x="135" y="106">levels 0 to 4</text><text x="135" y="126">no kernel calls</text><text x="135" y="146">never masked</text><text x="439" y="106">levels 5 to 15</text><text x="439" y="126">may call the FromISR API</text><text x="439" y="146">masked briefly by the kernel</text></g><text x="135" y="168" fill="var(--muted)" text-anchor="middle">(reset default: 0)</text><text x="240" y="200" fill="currentColor">threshold: configMAX_SYSCALL_INTERRUPT_PRIORITY</text></svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'With the threshold at level 5 (of 0 to 15), three ISRs call `xSemaphoreGiveFromISR`. They are configured at levels 4, 5 and 7. Which of them may safely do so?',
            kind: 'arch',
            choices: [
              {
                t: 'Only those at levels 5 and 7.',
                ok: true,
                why: 'Interrupts at the threshold or numerically above it are masked by kernel critical sections, so they can never enter the kernel while it is halfway through an update.',
              },
              {
                t: 'Only level 4, the most urgent of the three.',
                why: 'Urgency works against it here. Level 4 is above the threshold, so the kernel never masks it and it can land in the middle of a list update.',
              },
              {
                t: 'All three, since each one uses the FromISR form.',
                why: 'The FromISR form never blocks, but it still assumes it cannot run during a kernel critical section. Only the interrupt priority guarantees that.',
              },
              {
                t: 'Only level 7, which sits strictly below the threshold.',
                why: 'The rule is "at or below" in logical urgency. An interrupt exactly at the threshold is masked by the kernel too.',
              },
            ],
          },
        ],
      },
      {
        t: 'worked',
        title: 'Assigning interrupt priorities on a FreeRTOS Cortex-M4',
        problem: `The port has 16 interrupt levels (0 most urgent) and \`configMAX_SYSCALL_INTERRUPT_PRIORITY\` at level 5, as in the figure. Four interrupts are in use:

- an **encoder edge**, whose timestamp must be captured with the least possible delay; the ISR writes it into a lock-free ring buffer and makes no kernel call;
- **UART receive**, which calls \`xQueueSendFromISR\` for each byte;
- a **button**, which calls \`vTaskNotifyGiveFromISR\`;
- a **DMA-complete** interrupt that a colleague enabled without setting a priority; its ISR gives a semaphore.

Choose a level for each, and an order of bring-up steps that cannot corrupt the kernel.`,
        steps: [
          {
            ask: 'Which of the four call the kernel, and what does that force?',
            md: 'UART, button and DMA all call a `FromISR` function, so each must sit at level 5 or numerically greater. Only the encoder is free to go above the threshold.',
          },
          {
            ask: 'Where does the encoder go?',
            md: 'Above the threshold, say level 2, so that kernel critical sections never delay it. The price is a permanent rule: its ISR must never call FreeRTOS. Write that rule in a comment at the top of the handler so that nobody adds a `FromISR` call later.',
          },
          {
            ask: 'How do you order the three kernel users among themselves?',
            md: 'By what is lost if each one waits. UART bytes are overwritten if they are not read in time, so UART goes most urgent of the three: level 5. DMA completion can wait a little: level 6. A button is human-scale: level 7.',
          },
          {
            ask: 'What is wrong with the DMA interrupt as it stands?',
            md: 'Its priority was never set, so it is still at the reset default, level 0. That is above the threshold, and its semaphore give can corrupt the kernel lists at random. Set it to level 6 before it is enabled.',
          },
          {
            ask: 'In what order do you bring each interrupt up?',
            md: 'Create the kernel objects the ISR uses, set the interrupt priority, then enable the interrupt last. Keep `configASSERT` defined, so that the port check catches any interrupt left above the threshold that calls the kernel.',
          },
        ],
        takeaway:
          'First split the interrupts by "calls the kernel or not", then order each group by what a delay would lose. Every enabled interrupt needs an explicit priority, because the reset default is the most urgent level.',
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Changing interrupt priorities without breaking anything',
        md: `A priority mistake rarely fails at once. It shows up as an occasional crash inside the kernel, and on a board that drives a motor or a heater the output can be left in whatever state it was in when the firmware stopped.

So try priority changes on a bench setup with the load disconnected, or with a current-limited supply. Change one interrupt at a time, keep \`configASSERT\` enabled during development, and run long enough under full interrupt load to give a rare interleaving a chance to appear.`,
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Four ISR bugs that pass a quick test',
        md: `1. **Calling a blocking API** (\`xQueueSend\`, \`xSemaphoreTake\`, \`vTaskDelay\`, \`ESP_LOGI\`/\`printf\`) where you needed the \`FromISR\` form.
2. **Giving a mutex from an ISR.** Mutexes have an owner and priority inheritance. An ISR isn't a task and can't own one. To signal from an ISR, use a binary semaphore or a task notification.
3. **Forgetting \`portYIELD_FROM_ISR\`**, which adds up to a tick of latency.
4. **Leaving \`woken\` uninitialised.** It's a stack variable, so if it happens to be non-zero you request a pointless switch on every interrupt.`,
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Notification, semaphore or queue from the ISR?',
        md: `Pick by what the ISR has to hand over:

- **Task notification** when exactly one known task handles the interrupt and all it needs is "it happened (n times)". It's the fastest and needs no extra object.
- **Queue** when the ISR captured data that would otherwise be overwritten (a received byte, a timestamp, an ADC result).
- **Binary semaphore** when the waiter isn't a single fixed task.

For byte streams from one ISR to one task, use a stream buffer.`,
      },

      {
        t: 'exercise',
        prompt:
          'Find every defect in this ISR and its setup (there are five). It is meant to pass each received byte to a parser task.',
        code: C`static QueueHandle_t rx_queue;
static SemaphoreHandle_t stats_mutex;
static uint32_t rx_count;

static void IRAM_ATTR uart_rx_isr(void *arg)
{
    BaseType_t woken;
    uint8_t byte = read_rx_register();

    xSemaphoreTake(stats_mutex, portMAX_DELAY);
    rx_count++;
    xSemaphoreGive(stats_mutex);

    xQueueSend(rx_queue, &byte, portMAX_DELAY);
    ESP_LOGI("uart", "got 0x%02x", byte);
}

void app_main(void)
{
    enable_uart_rx_interrupt(uart_rx_isr);
    rx_queue = xQueueCreate(64, sizeof(uint8_t));
    stats_mutex = xSemaphoreCreateMutex();
}`,
        hints: [
          'Go through the ISR line by line, and for each call ask: can this block?',
          'Look at `woken`. How is it initialised, and where is it used?',
          'Look at the order of the three lines in `app_main`. What exists, and what does not yet, when the first byte arrives?',
        ],
        solution: `1. **A mutex is taken in an ISR** (line 10). An ISR can't block and can't own a mutex. Protect \`rx_count\` with a short critical section or, better, let the parser task count the bytes.
2. **\`xQueueSend\` is called with \`portMAX_DELAY\`** (line 14). That's a blocking API in an ISR. Use \`xQueueSendFromISR(rx_queue, &byte, &woken)\`, and decide what to do when it returns \`errQUEUE_FULL\` (count the overrun).
3. **\`woken\` is uninitialised and never used.** Initialise it to \`pdFALSE\`, pass it to the FromISR call, and finish with \`portYIELD_FROM_ISR(woken)\`.
4. **The ISR logs** (line 15). The normal logging macros can block on a lock and take a long time. Remove the call (ESP-IDF has \`ESP_EARLY_LOGI\`/\`ESP_DRAM_LOGI\` for debugging only).
5. **The interrupt is enabled before the queue exists** (lines 20 to 22). The first byte makes the ISR use a NULL handle. Create the kernel objects first and enable the interrupt last.

Here's the corrected ISR:
\`\`\`c
static void IRAM_ATTR uart_rx_isr(void *arg)
{
    BaseType_t woken = pdFALSE;
    uint8_t byte = read_rx_register();
    if (xQueueSendFromISR(rx_queue, &byte, &woken) != pdTRUE) {
        rx_overruns++;              /* only the ISR writes this */
    }
    portYIELD_FROM_ISR(woken);
}
\`\`\``,
      },

      {
        t: 'widget',
        name: 'c-lab',
        title: 'Bench-MCU: the ISR captures, the main loop processes',
        props: {
          title: 'Receive in the ISR, process in the loop',
          prompt: `Bench-MCU's UART raises \`IRQ_UART_RX\` when a byte is waiting (enable it with bit 1 of \`UART_CTRL\`). The UART holds received bytes only briefly, so the ISR must move them somewhere safe at once; the slow work (here: converting to upper case and printing) belongs in the main loop.

Complete \`rx_isr\` so that it drains the UART into the ring buffer: while \`UART_STATUS\` has \`UART_RX_AVAIL\` set, read \`UART_DATA\` and store the byte at \`buf[head]\`, then advance \`head\` (wrapping at \`BUF_SIZE\`). If the buffer is full, drop the byte. The ISR must not print.

The main loop is already written: it consumes bytes until it sees a newline. Only the ISR writes \`head\`; only the main loop writes \`tail\`.`,
          starter: C`#include <stdint.h>
#include <stdio.h>

#define BUF_SIZE 16

volatile uint8_t  buf[BUF_SIZE];
volatile uint32_t head = 0;       /* written only by the ISR       */
volatile uint32_t tail = 0;       /* written only by the main loop */

void rx_isr(void) {
    /* TODO: while a byte is available, read it and push it into buf[] */
}

int main(void) {
    int done = 0;
    irq_attach(IRQ_UART_RX, rx_isr);
    UART_CTRL = 3;                /* ENABLE | RX_IRQ_EN */
    irq_enable();

    while (!done) {
        if (head != tail) {
            uint8_t b = buf[tail];
            tail = (tail + 1) % BUF_SIZE;
            if (b == '\n') {
                done = 1;
            } else if (b >= 'a' && b <= 'z') {
                putchar(b - 32);
            } else {
                putchar(b);
            }
        }
    }
    putchar('\n');
    return 0;
}
`,
          solution: C`#include <stdint.h>
#include <stdio.h>

#define BUF_SIZE 16

volatile uint8_t  buf[BUF_SIZE];
volatile uint32_t head = 0;       /* written only by the ISR       */
volatile uint32_t tail = 0;       /* written only by the main loop */

void rx_isr(void) {
    while (UART_STATUS & UART_RX_AVAIL) {
        uint8_t b = (uint8_t)UART_DATA;
        uint32_t next = (head + 1) % BUF_SIZE;
        if (next != tail) {
            buf[head] = b;
            head = next;
        }
    }
}

int main(void) {
    int done = 0;
    irq_attach(IRQ_UART_RX, rx_isr);
    UART_CTRL = 3;                /* ENABLE | RX_IRQ_EN */
    irq_enable();

    while (!done) {
        if (head != tail) {
            uint8_t b = buf[tail];
            tail = (tail + 1) % BUF_SIZE;
            if (b == '\n') {
                done = 1;
            } else if (b >= 'a' && b <= 'z') {
                putchar(b - 32);
            } else {
                putchar(b);
            }
        }
    }
    putchar('\n');
    return 0;
}
`,
          tests: [
            { name: 'echoes one line in upper case', uartRx: 'bench\n', stdout: 'BENCH\n' },
            { name: 'non-letters pass through', uartRx: 'irq 7 ok\n', stdout: 'IRQ 7 OK\n' },
            {
              name: 'a line longer than the buffer: head must wrap',
              uartRx: 'deferred interrupt handling wraps\n',
              stdout: 'DEFERRED INTERRUPT HANDLING WRAPS\n',
            },
          ],
          hints: [
            'What makes the interrupt request go away, and what happens to an ISR that returns while the request is still there? And once `head` reaches the end of the array, where must the next byte go?',
            "Reading `UART_DATA` pops the byte, and that read is what clears the interrupt condition. An ISR that doesn't read it will be re-entered forever.",
            'Store first, then advance: `buf[head] = b; head = (head + 1) % BUF_SIZE;`. The order matters because the main loop treats everything before `head` as valid.',
            'Full means "advancing head would make it equal to tail". In that case, still read the byte (to clear the interrupt), but do not store it.',
          ],
          explain:
            "This is deferred interrupt handling without a kernel. It's safe without disabling interrupts because of a strict ownership rule: each index has one writer, and the ISR writes the data byte *before* it publishes the byte by advancing `head`. A FreeRTOS queue or stream buffer filled with `…FromISR` calls is the same structure, with blocking added for the consumer.",
        },
      },

      `## A harder case: a crash once an hour inside the kernel`,
      {
        t: 'exercise',
        prompt:
          "On a Cortex-M4, `configMAX_SYSCALL_INTERRUPT_PRIORITY` corresponds to priority level 5 (of 0–15, 0 most urgent). A motor encoder interrupt runs at level 2 and currently calls `xQueueSendFromISR` to pass each edge timestamp to a task. The system crashes about once an hour inside the kernel's list code. Explain the crash and give two valid redesigns.",
        hints: [
          'Remember which way the numbers run. Is level 2 logically above or below level 5?',
          'What can a level-2 interrupt interrupt that a level-6 one cannot?',
          'One redesign changes the priority. The other keeps the priority and avoids the kernel.',
        ],
        solution:
          "Level 2 is logically **above** the syscall threshold, so kernel critical sections don't mask it. Occasionally it fires while the kernel is halfway through relinking a list. Its own `xQueueSendFromISR` then walks and modifies the half-updated list, and that's the crash.\n\n**Redesign A:** lower the encoder interrupt to level 5 or numerically greater. It may then use the FromISR API. The cost is that kernel critical sections can now delay it (the delay is short and bounded).\n\n**Redesign B:** keep level 2 for zero kernel latency, and make the ISR kernel-free. It writes timestamps into a lock-free single-producer ring buffer (as in the Bench-MCU exercise). It then pends a second, lower-priority interrupt (at level ≥ 5) whose handler does the `FromISR` notification. The urgent part stays above the kernel, and the hand-off happens below the threshold.",
      },

      {
        t: 'refs',
        items: [
          {
            title:
              'Mastering the FreeRTOS Real Time Kernel — interrupt management chapter (deferred processing, FromISR, xHigherPriorityTaskWoken)',
            url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel-Book',
          },
          {
            title: 'FreeRTOS-Kernel: ARM_CM4F port (configMAX_SYSCALL_INTERRUPT_PRIORITY and BASEPRI use)',
            url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel/blob/main/portable/GCC/ARM_CM4F/port.c',
          },
          {
            title: 'ESP-IDF: GPIO driver documentation source (ISR service, handler registration)',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/peripherals/gpio.rst',
          },
          {
            title: 'ESP-IDF: High priority interrupts — documentation source',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-guides/hlinterrupts.rst',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'A system has an ISR at the lowest hardware interrupt priority and a task at the highest task priority. The task is running and the interrupt fires. What happens?',
        kind: 'concept',
        choices: [
          {
            t: 'The ISR runs at once; the task resumes when it returns.',
            ok: true,
            why: 'A task priority is only ever compared with other task priorities. Any enabled interrupt preempts whatever task is running.',
          },
          {
            t: 'The ISR waits until the task blocks, because the task has higher priority.',
            why: "The two priorities are different mechanisms. The hardware doesn't consult the scheduler before it takes an interrupt.",
          },
          {
            t: 'The scheduler compares the two priorities and picks one.',
            why: 'The scheduler is software, and it runs only when asked. The interrupt controller acts before any software has a say.',
          },
        ],
      },
      {
        q: 'What is wrong here?',
        code: C`static SemaphoreHandle_t spi_mutex;   /* xSemaphoreCreateMutex() */

static void IRAM_ATTR dma_done_isr(void *arg)
{
    BaseType_t woken = pdFALSE;
    xSemaphoreGiveFromISR(spi_mutex, &woken);   /* release the bus for the next user */
    portYIELD_FROM_ISR(woken);
}`,
        kind: 'code',
        choices: [
          {
            t: 'An ISR cannot own or release a mutex; the task that took it must give it.',
            ok: true,
            why: 'Mutex ownership and priority inheritance are tied to a task. The task that took the mutex should wait for a completion signal from the ISR, and then give the mutex itself.',
          },
          {
            t: '`woken` must be left uninitialised so that the kernel can tell whether it wrote to it.',
            why: 'It must be initialised to `pdFALSE`, because the kernel only ever sets it and never clears it.',
          },
          {
            t: 'The ISR should call `xSemaphoreGive` instead, since it is not blocking.',
            why: 'The non-ISR form assumes it is running in a task, and it may try to switch context directly. Inside a handler only the FromISR forms are allowed.',
          },
        ],
      },
      {
        q: 'What does `xHigherPriorityTaskWoken` tell the ISR?',
        kind: 'code',
        choices: [
          {
            t: 'That the call readied a task that outranks the interrupted one, so a switch is due.',
            ok: true,
            why: 'The kernel reports it and leaves the decision to the ISR, which normally passes it on to `portYIELD_FROM_ISR`.',
          },
          {
            t: 'That the queue or semaphore operation succeeded and some task received the item.',
            why: "Success or failure comes back as the function's return value. The out-parameter is about scheduling only.",
          },
          {
            t: 'That an interrupt of higher priority became pending while this handler was running.',
            why: "Pending interrupts are the interrupt controller's business. This flag is about tasks.",
          },
        ],
      },
      {
        q: 'On a Cortex-M4 FreeRTOS port, an interrupt is configured logically *above* `configMAX_SYSCALL_INTERRUPT_PRIORITY`. Which statement is correct?',
        kind: 'arch',
        choices: [
          {
            t: 'It is never delayed by the kernel, and it must not call any FreeRTOS API.',
            ok: true,
            why: 'Kernel critical sections leave it unmasked, so it can interrupt the kernel in the middle of an update. If it then touches kernel objects, it corrupts them.',
          },
          {
            t: 'It may call the FromISR functions, and they complete sooner because nothing can mask it.',
            why: 'The FromISR functions rely on never being entered while the kernel is in a critical section. This priority breaks exactly that assumption.',
          },
          {
            t: 'It cannot preempt tasks.',
            why: 'Every interrupt preempts tasks. The threshold only concerns how interrupts relate to kernel critical sections.',
          },
        ],
      },
      {
        q: 'Why is deferring work from an ISR to a high-priority task usually better than doing it in the ISR?',
        kind: 'arch',
        choices: [
          {
            t: 'The work may block and use normal APIs, and other interrupts are not held off meanwhile.',
            ok: true,
            why: 'The ISR shrinks to a few instructions. The urgency of the rest is set by a task priority you control, so the scheduler decides how that work competes with other tasks.',
          },
          {
            t: 'Code in a task executes faster than the same code in an ISR.',
            why: 'The CPU runs code at the same speed in both places. The gain is in what the code is allowed to do and in what it delays.',
          },
          {
            t: 'An ISR cannot access global variables, so it cannot do the work itself.',
            why: 'An ISR can access globals, and that is exactly how data-sharing hazards between ISRs and tasks arise.',
          },
        ],
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 7
  {
    id: 'rtos-queues-sems',
    title: 'Queues, semaphores, notifications and event groups',
    minutes: 50,
    summary:
      'We go through the kernel objects tasks use to wait for each other, what each one costs, and how you choose between them.',
    skills: ['rtos-sk-ipc-choose'],
    blocks: [
      `## What kernel objects are for

In the last lesson an ISR woke a task with a notification. That was one of a family. Queues, semaphores, task notifications and event groups are the kernel objects that tasks and ISRs use to pass data and to wait for each other.

They all share one property: a task that blocks on one of them uses no processor time until the event it's waiting for arrives.

Where they differ is in the rules. Each object has its own rules about what is copied, what is counted and who may wait. If you choose the wrong one, or misread its rules, you lose data or events.

Here's an example of misreading the rules. A sampling task builds a reading in a local struct and sends its **address** through a queue to a logging task. The logger prints garbage, but only when the system is busy. When you single-step the code, the values are right.

The queue delivers every item it was given. The fault is in what was put into it, and the next part explains it.`,

      `## Queues copy data

A FreeRTOS [[Queue]] is a fixed-length FIFO (first in, first out) of fixed-size items. \`xQueueCreate(length, item_size)\` allocates \`length × item_size\` bytes of storage.

The important word for what happens next is *copy*. \`xQueueSend\` **copies** \`item_size\` bytes from the address you pass into that storage. \`xQueueReceive\` copies them out into the buffer you provide. After the send returns, the sender's variable is irrelevant.

Copying is what makes queues safe. The sender and the receiver never touch the same memory, so there's nothing to protect.

It also has a consequence you have to watch for: if the *item* is a pointer, only the pointer is copied. That's the bug in the example at the start of this lesson. The pointer refers to a local variable on the sender's stack, and the sender reuses that variable as soon as it loops round.

### What happens when a queue is full or empty

Both operations take a **timeout in ticks**:

| Call | If it cannot proceed now |
|---|---|
| \`xQueueSend(q, &item, ticks)\` on a full queue | caller Blocks until space appears or the timeout expires; returns \`errQUEUE_FULL\` on timeout |
| \`xQueueReceive(q, &buf, ticks)\` on an empty queue | caller Blocks until an item arrives or the timeout expires; returns \`pdFALSE\` on timeout |

A timeout of 0 means "try, do not wait". \`portMAX_DELAY\` means "wait forever". If several tasks are blocked on the same queue, the highest-priority one is served first.`,
      {
        t: 'code',
        lang: 'c',
        status: 'idf-checked',
        caption:
          'A producer and a consumer exchanging a struct by value. This is a fragment: `read_adc()`, `process()` and `dropped_samples` are your own. The FreeRTOS calls were checked against the ESP-IDF v6.1 headers.',
        code: C`typedef struct {
    uint32_t timestamp_ms;
    int16_t  raw;
    uint8_t  channel;
} sample_t;

static QueueHandle_t s_samples;

static void producer_task(void *arg)
{
    TickType_t last = xTaskGetTickCount();
    for (;;) {
        sample_t s = {
            .timestamp_ms = (uint32_t)(xTaskGetTickCount() * portTICK_PERIOD_MS),
            .raw = read_adc(),
            .channel = 0,
        };
        if (xQueueSend(s_samples, &s, 0) != pdTRUE) {
            dropped_samples++;                 /* queue full: record it, do not block */
        }
        vTaskDelayUntil(&last, pdMS_TO_TICKS(10));
    }
}

static void consumer_task(void *arg)
{
    sample_t s;
    for (;;) {
        if (xQueueReceive(s_samples, &s, pdMS_TO_TICKS(1000)) == pdTRUE) {
            process(&s);
        } else {
            ESP_LOGW("consumer", "no samples for 1 s");
        }
    }
}

void app_main(void)
{
    s_samples = xQueueCreate(16, sizeof(sample_t));
    configASSERT(s_samples);
    xTaskCreate(consumer_task, "consumer", 4096, NULL, 4, NULL);
    xTaskCreate(producer_task, "producer", 4096, NULL, 6, NULL);
}`,
        explain: [
          {
            lines: '18',
            md: "This copies `sizeof(sample_t)` bytes from the producer's stack into the queue's storage. The timeout is 0 for a reason: a periodic producer must not have its period stretched by a slow consumer, so it drops the sample and counts the drop.",
          },
          {
            lines: '29',
            md: 'The consumer is Blocked here, costing nothing, until the send moves it to the ready list. The 1 s timeout turns "the producer died" from a silent hang into a log line.',
          },
          {
            lines: '39-40',
            md: 'Storage for 16 items is allocated once. Creation can fail if the heap is exhausted. A NULL handle used later crashes somewhere unrelated, so check it here.',
          },
        ],
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Sending a pointer to a stack variable',
        md: `\`xQueueSend(q, &ptr_to_local, …)\` copies the *pointer*. By the time the receiver dereferences it, the sender has moved on and that stack memory holds something else.

If you must pass large data by reference, the memory has to outlive the hand-off. Take it from a pool of static buffers, and transfer **ownership** along with the pointer: after sending, the sender never touches the buffer again, and the receiver returns it to the pool.`,
      },
      {
        t: 'figure',
        caption:
          'Top: an item sent by value is copied into the queue and copied out again, so each slot is independent. Bottom: when the item is a pointer to a local, every slot points at the same stack variable.',
        svg: `<svg viewBox="0 0 680 300" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Queue by value compared with a queue of pointers to one local variable"><defs><marker id="qa" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs><text x="20" y="22" fill="currentColor">By value: the queue holds its own copies</text><rect x="20" y="40" width="150" height="56" fill="var(--surface)" stroke="currentColor"/><text x="95" y="73" fill="currentColor" text-anchor="middle">producer's s</text><g fill="var(--surface)" stroke="var(--sig1)"><rect x="250" y="43" width="50" height="50"/><rect x="300" y="43" width="50" height="50"/><rect x="350" y="43" width="50" height="50"/><rect x="400" y="43" width="50" height="50"/></g><g fill="currentColor" text-anchor="middle"><text x="275" y="73">s1</text><text x="325" y="73">s2</text><text x="375" y="73">s3</text><text x="425" y="73">s4</text><text x="350" y="114">queue storage</text></g><rect x="530" y="40" width="130" height="56" fill="var(--surface)" stroke="currentColor"/><text x="595" y="73" fill="currentColor" text-anchor="middle">consumer's s</text><g stroke="currentColor" fill="none" marker-end="url(#qa)"><path d="M172 68H246"/><path d="M452 68H526"/></g><g fill="var(--muted)" text-anchor="middle"><text x="210" y="58">copy</text><text x="490" y="58">copy</text></g><text x="20" y="160" fill="currentColor">By pointer: every slot points at one local</text><rect x="20" y="178" width="150" height="56" fill="var(--surface)" stroke="currentColor"/><text x="95" y="211" fill="currentColor" text-anchor="middle">sampler's r</text><g fill="var(--surface)" stroke="var(--sig2)"><rect x="250" y="181" width="50" height="50"/><rect x="300" y="181" width="50" height="50"/><rect x="350" y="181" width="50" height="50"/><rect x="400" y="181" width="50" height="50"/></g><g fill="currentColor" text-anchor="middle"><text x="275" y="211">&amp;r</text><text x="325" y="211">&amp;r</text><text x="375" y="211">&amp;r</text><text x="425" y="211">&amp;r</text></g><rect x="530" y="178" width="130" height="56" fill="var(--surface)" stroke="currentColor"/><text x="595" y="211" fill="currentColor" text-anchor="middle">logger reads *p</text><path d="M452 206H526" stroke="currentColor" fill="none" marker-end="url(#qa)"/><g stroke="var(--sig2)" fill="none"><path d="M275 231V256M325 231V256M375 231V256M425 231V256M425 256H95"/><path d="M95 256V238" marker-end="url(#qa)"/></g><text x="300" y="286" fill="var(--muted)" text-anchor="middle">all four read whatever r holds now</text></svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'In the producer and consumer code above, the producer sends with a timeout of 0 every 10 ms into a 16-item queue. The consumer is held up for 300 ms. What happens?',
            kind: 'code',
            choices: [
              {
                t: 'The queue fills after 16 samples; the other 14 are counted as drops and the 10 ms period holds.',
                ok: true,
                why: '300 ms at 10 ms gives 30 samples. The first 16 fit, and each later send returns at once with a failure that the producer counts, so its timing is untouched.',
              },
              {
                t: 'The producer blocks on the full queue, so its period stretches until the consumer resumes.',
                why: 'A timeout of 0 means "try, do not wait". The send fails at once instead of blocking, which is exactly why this producer uses it.',
              },
              {
                t: 'The oldest samples are overwritten, so the queue holds the most recent 16 when the consumer resumes.',
                why: 'A normal send never discards queued data. On a full queue it fails, and the new item is the one that is lost.',
              },
              {
                t: 'The queue grows on the heap to hold all 30 samples, then shrinks back once it is drained.',
                why: 'Queue storage is allocated once, at creation, as length times item size. It never grows.',
              },
            ],
          },
        ],
      },

      `## Semaphores: a counter you can block on

A queue carries data. Often there's no data to carry and all you need is "it happened". That's what a semaphore is for. It's a counter with blocking. Internally it's a queue whose items have size zero.

There are three objects in this part of the API:

- **[[Binary semaphore]]**: the count is 0 or 1. Use it to *signal*: one context gives ("it happened"), another takes ("wait until it happens"). \`xSemaphoreCreateBinary()\` creates it empty. If you give twice before a take, only one event is recorded.
- **[[Counting semaphore]]**: the count runs from 0 to a maximum. Use it to count events so that none are lost (\`xSemaphoreCreateCounting(max, 0)\`), or to guard a pool of N identical resources (\`xSemaphoreCreateCounting(N, N)\`).
- **Mutex**: it looks similar in the API, but it's for *mutual exclusion* (keeping two tasks out of the same data at once). It has an owner and priority inheritance, and it gets its own lesson.

The usage patterns have different shapes. A signalling semaphore is given by one context and taken by another. A mutex is taken and given by the **same** task around a critical region.`,
      {
        t: 'check',
        questions: [
          {
            q: 'Three identical DMA channels are shared by several tasks. A task that wants a channel must wait while all three are in use. Which object do you create?',
            kind: 'code',
            choices: [
              {
                t: '`xSemaphoreCreateCounting(3, 3)`',
                ok: true,
                why: 'The count starts at 3 free channels. Each take claims one, each give returns one, and a fourth taker blocks until a channel comes back.',
              },
              {
                t: '`xSemaphoreCreateCounting(3, 0)`',
                why: 'An initial count of 0 says no channel is free. Every task would block at its first take, waiting for a give that nobody makes.',
              },
              {
                t: '`xSemaphoreCreateBinary()`',
                why: 'A count of 0 or 1 lets one task in at a time, so two of the three channels would sit idle. It also starts empty.',
              },
              {
                t: '`xSemaphoreCreateMutex()`',
                why: 'A mutex guards one resource with one owner. It cannot represent three interchangeable channels.',
              },
            ],
          },
        ],
      },

      `## Task notifications: a semaphore built into every task

Every task has a built-in 32-bit notification value. \`xTaskNotifyGive(handle)\` increments it and wakes the task. \`ulTaskNotifyTake(clear, ticks)\` blocks until the value is non-zero, and then either clears it (binary-semaphore behaviour) or decrements it (counting behaviour). There are also forms that set bits or overwrite the value.

Notifications need no separate object, and they're faster than a semaphore. In return you accept three restrictions: the sender must know **which task** to notify, only that one task can wait, and the sender never blocks (there is no "wait for space").`,

      `## Event groups, stream buffers, message buffers

Three more objects cover the cases the others handle badly.

- An **[[Event group]]** is a word of flag bits. A task can block until *any* or *all* of a set of bits are set (\`xEventGroupWaitBits\`), and one \`xEventGroupSetBits\` can wake several tasks. Use it for conditions like "Wi-Fi connected **and** time synchronised". It carries no data and doesn't count events. Setting bits from an ISR is deferred to the timer daemon task, so it isn't the fastest path.
- A **stream buffer** passes a stream of bytes from one writer to one reader with no per-item overhead. That makes it ideal for getting bytes from a UART ISR to a parser task.
- A **message buffer** is the same thing carrying discrete messages of variable length.

Both of the buffer types assume a single writer and a single reader.`,
      {
        t: 'callout',
        kind: 'decision',
        title: 'Choosing the object',
        md: `| You need to… | Use |
|---|---|
| pass data, possibly from several senders | **queue** |
| tell one specific task "go" (from a task or ISR) | **task notification** |
| signal an event to whichever task is waiting | **binary semaphore** |
| count events so that none are lost, or limit access to N resources | **counting semaphore** |
| wait for a combination of conditions, or wake several tasks | **event group** |
| move a byte stream from one ISR/task to one task | **stream buffer** |
| protect shared state | **mutex** (not a semaphore) |

When you're in doubt, I'd start with a queue of small structs. It's the least surprising choice: it carries data, it buffers, and it decouples the sender's timing from the receiver's.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'An ISR signals "job ready". Two worker tasks share the jobs: whichever is free should take the next one, and no job may be lost even in a burst. Which object fits?',
            kind: 'arch',
            choices: [
              {
                t: 'A counting semaphore.',
                ok: true,
                why: 'Each give is counted, and any task may wait on it, so a burst is not collapsed and whichever worker is free takes the next job.',
              },
              {
                t: 'A task notification to the first worker.',
                why: 'A notification is aimed at one task and only that task can wait on it, so the second worker could never share the load.',
              },
              {
                t: 'A binary semaphore given per job.',
                why: 'Any task may wait on it, but it holds one pending give at most, so jobs that arrive in a burst collapse into one.',
              },
              {
                t: 'An event group with one "job" bit.',
                why: 'A bit is either set or clear, so it does not count jobs, and one set can wake both workers for the same job.',
              },
            ],
          },
        ],
      },

      {
        t: 'predict',
        q: 'An ISR fires three times in quick succession while the handler task (waiting on a **binary** semaphore) is busy with the first event. Each ISR gives the semaphore. How many times does the handler task run in total?',
        choices: [
          {
            t: 'Twice: once for the first event, once for the other two together.',
            ok: true,
            why: 'The first give wakes the task. While the task is busy, the second give sets the count to 1. The third finds the count already at 1 and changes nothing.',
          },
          {
            t: 'Three times, once per interrupt, because each give is stored until it is taken.',
            why: 'A binary semaphore can hold at most one pending give. It records that something happened, and it has no way to record how many times.',
          },
          {
            t: 'Once; extra gives are ignored until the task waits again.',
            why: "A give that arrives while the task is busy isn't thrown away. It is latched, and it satisfies the task's next take.",
          },
        ],
        reveal:
          'If every event needs its own processing, use a counting semaphore, a notification taken with `pdFALSE` (decrement), or a queue. If the handler drains everything pending each time it wakes ("process until the hardware FIFO is empty"), a binary semaphore is correct, and it is cheaper.',
      },

      {
        t: 'exercise',
        prompt:
          'Queue sizing. A producer generates 200 items/s during bursts lasting at most 0.5 s; between bursts it is idle for at least 2 s. The consumer processes a steady 120 items/s. What is the minimum queue length (in items) that never overflows?',
        hints: [
          'During a burst, items arrive faster than they leave. The queue fills at (production rate − consumption rate).',
          'Multiply that net rate by the length of the longest burst.',
          'Then check that the idle gap is long enough to drain what built up, so that one burst cannot stack on top of the last.',
        ],
        answer: { type: 'number', value: 40, tol: 0, unit: 'items' },
        solution: `During a burst the queue gains items at the net rate: 200 − 120 = 80 items/s. A burst lasts at most 0.5 s, so the queue reaches 80 × 0.5 = **40 items**.

Next we check that it empties before the next burst. Draining 40 items at 120/s takes 0.33 s, which is well inside the 2 s gap, so bursts don't stack up.

In practice, add margin for consumer jitter (say 48 or 64). If each item is a 16-byte struct, 64 items cost 1024 bytes of heap.

Note the precondition behind all of this. The *average* production rate (100 items per 2.5 s = 40/s) must be below the consumption rate, or no finite queue is enough.`,
      },
      {
        t: 'worked',
        title: 'Sizing a queue for a consumer that stalls',
        problem: `An ADC interrupt fires every 1 ms (1000 samples/s) and sends each sample with \`xQueueSendFromISR\`. Each item is 8 bytes. The consumer task can process 2000 items/s while it runs, but it can be held off for up to **30 ms** at a time (a higher-priority task occasionally does a long job). Stalls are at least 200 ms apart.

How long must the queue be, how much RAM does it use, and what should the ISR do if the queue is full anyway?`,
        steps: [
          {
            ask: 'How many samples pile up during one stall?',
            md: 'Nothing leaves the queue while the consumer is held off, so the backlog is 1000 samples/s × 0.030 s = **30 items**.',
          },
          {
            ask: 'Does the backlog clear before the next stall?',
            md: 'Once the consumer runs, the queue shrinks at 2000 − 1000 = 1000 items/s, so 30 items clear in 30 / 1000 = **30 ms**. That is well inside the 200 ms between stalls, so stalls do not stack up.',
          },
          {
            ask: 'What length and how much RAM?',
            md: 'Add margin for the stall you have not measured yet: 32 items is a sensible minimum, and more if RAM allows. Storage is 32 × 8 = **256 bytes**, allocated once at creation.',
          },
          {
            ask: 'What happens if a longer stall fills it?',
            md: 'The ISR must never wait. It checks the return value of `xQueueSendFromISR`, and on failure it increments an overrun counter that only the ISR writes. A task reports the counter, so a too-small queue shows up as a number instead of as silently missing samples.',
          },
        ],
        takeaway:
          'Queue length = arrival rate × longest time nobody is draining, plus margin, provided the consumer is faster on average. Make the full case visible with a counter, and check that `xQueueCreate` succeeded before you enable the interrupt.',
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Waiting on a queue without stalling the hardware',
        md: `A task that drives an output (a motor, a heater, a valve) and waits with \`portMAX_DELAY\` for commands from another task hangs for ever if that task dies, and the output stays at its last value.

Give such waits a finite timeout, and decide what the timeout path does to the output: usually it moves it to a safe state, such as off. Then test that path on the bench, with the load disconnected or current-limited, by stopping the producer on purpose. A recovery path that has never run is a guess.`,
      },

      {
        t: 'exercise',
        prompt:
          'This is the bug from the opening problem. Explain precisely what the logger reads, and fix it two ways.',
        code: C`static QueueHandle_t q;       /* xQueueCreate(8, sizeof(reading_t *)) */

static void sampler_task(void *arg)
{
    for (;;) {
        reading_t r;
        r.temp_c10 = read_temp();
        r.tick     = xTaskGetTickCount();
        reading_t *p = &r;
        xQueueSend(q, &p, portMAX_DELAY);
        vTaskDelay(pdMS_TO_TICKS(50));
    }
}

static void logger_task(void *arg)     /* lower priority than sampler */
{
    reading_t *p;
    for (;;) {
        xQueueReceive(q, &p, portMAX_DELAY);
        ESP_LOGI("log", "t=%u temp=%d", (unsigned)p->tick, p->temp_c10);
    }
}`,
        hints: [
          'What exactly does the queue storage contain after the send: a reading, or something else?',
          'Where does `r` live, and what happens to that memory on the next pass through the loop?',
          'The logger has the lower priority. Could several pointers be queued before it gets to run?',
        ],
        solution:
          "The queue holds the *address* of `r`, which is a local on the sampler's stack. Every pass through the loop reuses the same address.\n\nSo when the logger is slow, the queue contains several copies of the same pointer. Each dereference reads whatever the sampler has most recently written there, possibly halfway through an update.\n\nThat also explains why single-stepping hides the bug: it makes the logger run right after each send, while the data is still intact.\n\n**Fix 1 (preferred):** queue the struct by value. Use `xQueueCreate(8, sizeof(reading_t))` and `xQueueSend(q, &r, …)`, and receive into a `reading_t`.\n\n**Fix 2 (for large items):** allocate each reading from a static pool, send the pointer, and make the logger return the block to the pool. The pointer transfer is then also an ownership transfer.",
      },

      `## A harder case: waiting on more than one thing`,
      {
        t: 'exercise',
        prompt:
          'A task must wait for whichever happens first: a byte arriving on a UART queue, a button event on a second queue, or a 500 ms timeout to refresh a display. Blocking on one queue ignores the other. Give two designs that avoid polling, and say which you prefer.',
        hints: [
          'Could both sources send into a single queue? If they did, what would each item need to contain so the task can tell them apart?',
          'FreeRTOS also has an object for blocking on several queues or semaphores at once.',
        ],
        solution:
          '**Design A: one queue of tagged events.** Define `typedef struct { enum { EV_UART_BYTE, EV_BUTTON } type; uint32_t data; } event_t;` and have both sources send into one queue. The task calls `xQueueReceive(events, &ev, pdMS_TO_TICKS(500))`. If an item arrives, the task dispatches on `type`. If the call times out, the task refreshes the display.\n\n**Design B: a queue set.** Call `xQueueCreateSet`, add both queues, and block on `xQueueSelectFromSet` with the timeout. It returns the handle that has data.\n\nI\'d prefer A. It gives you a single ordered stream of events, one place to add a new source, and no special object. Most event-driven tasks end up as "one queue of tagged messages plus a switch", which is a state machine with a mailbox.',
      },

      {
        t: 'refs',
        items: [
          {
            title:
              'Mastering the FreeRTOS Real Time Kernel — queue management, task notifications, event groups chapters',
            url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel-Book',
          },
          {
            title: 'FreeRTOS-Kernel: include/queue.h, semphr.h, event_groups.h, stream_buffer.h (API contracts)',
            url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel/tree/main/include',
          },
        ],
      },
    ],
    quiz: [
      {
        q: '`xQueueCreate(10, sizeof(msg_t))` where `msg_t` is 24 bytes. A task sends a `msg_t` and then immediately overwrites its local copy. What does the receiver get?',
        kind: 'code',
        choices: [
          {
            t: 'The original contents; the queue stored its own 24-byte copy at send time.',
            ok: true,
            why: "The queue's storage is separate memory, and the send call fills it with a copy.",
          },
          {
            t: "The overwritten contents, because the queue stores a reference to the sender's variable.",
            why: "A FreeRTOS queue never keeps a reference to the sender's variable, unless the item you chose to send is itself a pointer.",
          },
          {
            t: 'Undefined data, because the sender must keep the variable alive.',
            why: 'Lifetime only matters for whatever a queued pointer points at. An item sent by value is complete inside the queue.',
          },
        ],
      },
      {
        q: 'Which object fits: "an ISR must tell one particular task that a DMA transfer finished"?',
        kind: 'arch',
        choices: [
          {
            t: 'A direct-to-task notification.',
            ok: true,
            why: 'There is one known receiver and no data beyond "done", and this is the lightest mechanism that has a FromISR form.',
          },
          {
            t: 'A mutex given from the ISR.',
            why: "A mutex is for exclusion, and it is tied to an owning task. It isn't a signalling device and it has no place in an ISR.",
          },
          {
            t: 'An event group, because it is the most flexible.',
            why: 'Setting event bits from an ISR is deferred through the timer task. That adds latency and a dependency, and here you get nothing for it.',
          },
        ],
      },
      {
        q: 'A producer at priority 6 calls `xQueueSend(q, &x, portMAX_DELAY)`; the consumer at priority 3 is slow and the queue is full. What happens to the producer?',
        kind: 'concept',
        choices: [
          {
            t: 'It blocks until the consumer removes an item.',
            ok: true,
            why: "A blocking send on a full queue acts as back-pressure: the producer's rate is throttled to the consumer's, whatever their priorities.",
          },
          {
            t: 'The send succeeds and the oldest item in the queue is overwritten.',
            why: 'Overwriting only happens with the dedicated overwrite call on a length-one queue. A normal send never discards data.',
          },
          {
            t: 'It preempts the consumer and empties the queue itself.',
            why: "A task waiting on a full queue isn't running at all. Only the consumer can make space.",
          },
        ],
      },
      {
        q: 'What distinguishes a counting semaphore from a binary one in an interrupt-signalling role?',
        kind: 'concept',
        choices: [
          {
            t: 'It remembers how many gives happened, so a burst of interrupts is not collapsed into one wake-up.',
            ok: true,
            why: "Each give increments the count, up to the maximum, and each take consumes one. So a burst of interrupts isn't collapsed into a single wake-up.",
          },
          {
            t: 'It has a FromISR give function, while a binary semaphore can only be given from a task.',
            why: 'Both kinds have FromISR give functions. The difference lies in how many pending events each can hold.',
          },
          {
            t: "It raises the handler task's priority while events are pending.",
            why: "No semaphore changes anybody's priority. Priority inheritance exists only in mutexes, and there it concerns the holder of a lock. It has nothing to do with a task that handles events.",
          },
        ],
      },
      {
        q: 'A task needs to proceed only when both "network up" and "config loaded" are true; each is reported by a different task. Best fit?',
        kind: 'arch',
        choices: [
          {
            t: 'An event group, waiting for both bits.',
            ok: true,
            why: 'Waiting for a combination of conditions that different sources set is exactly what `xEventGroupWaitBits` with wait-for-all does.',
          },
          {
            t: 'Two binary semaphores taken one after the other.',
            why: "It can work, but the task blocks on them in a fixed order, and taking a semaphore consumes it. So a third task interested in the same conditions can't also wait.",
          },
          {
            t: 'Polling two global flags every 10 ms.',
            why: 'Polling wakes the CPU needlessly, adds latency, and shares unprotected state, all while a blocking primitive exists for this purpose.',
          },
        ],
      },
      {
        q: 'Why is a stream buffer a better choice than a queue of single bytes for UART reception at 115200 baud?',
        kind: 'arch',
        choices: [
          {
            t: 'The reader can be woken once for a batch of bytes instead of once per byte.',
            ok: true,
            why: 'A queue of bytes costs a queue operation, and possibly a context switch, for every byte. A stream buffer has a trigger level and no per-item bookkeeping, and that suits a continuous byte stream from one writer to one reader.',
          },
          {
            t: 'A queue cannot be written from an ISR, and a stream buffer can.',
            why: 'Queues do have a FromISR send, so permission is not the issue. Look at what each byte costs instead.',
          },
          {
            t: 'A stream buffer lets several parser tasks read the same bytes without a lock.',
            why: 'Stream buffers are designed for exactly one writer and one reader. Any more than that needs external locking.',
          },
        ],
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 8
  {
    id: 'rtos-races',
    title: 'Race conditions and critical sections',
    minutes: 55,
    summary:
      'We look at how shared state goes wrong (lost updates, torn reads, check-then-act) and at the three tools for making a sequence indivisible, with what each one costs.',
    skills: ['rtos-sk-race-find', 'rtos-sk-critical'],
    blocks: [
      `## What a race condition is

Several earlier lessons ended with the warning that shared variables "must be protected". This lesson is about what goes wrong when they aren't, and how you protect them.

A [[Race condition]] is a fault in which the result depends on the exact interleaving of two execution contexts, such as a task and an ISR, or two tasks. It's the defining bug class of concurrent firmware.

It can occur wherever two contexts share data that at least one of them writes. And you can't find it reliably by testing. You have to find it by reading the code with the right questions.

Here's an example. A flow meter counts pulses in an ISR (\`pulses++\`), and a task subtracts the amount it has reported (\`pulses -= reported\`). Over a day the total is short by a few dozen pulses out of millions. There's no crash and no assertion, the tests pass, and the fault disappears when logging is added.`,

      `## Shared state and atomicity

We need two terms before we can explain the flow meter.

Data is **shared** if more than one execution context (a task, an ISR or, on a dual-core chip, a core) can access it and at least one of them writes.

An operation is **[[Atomic]]** with respect to another context if that context can never observe it or interrupt it part-way. In other words, the other context sees it as not started or as finished, and never as half done.

Almost nothing in C is atomic. \`pulses++\` looks like one step, and it compiles to three:`,
      {
        t: 'ascii',
        caption:
          "This is a lost update. The ISR's increment is overwritten because the task had already loaded the old value.",
        text: `task:   pulses -= reported;            ISR:   pulses++;

 task   LOAD  r0 ← pulses      (r0 = 100)
 task   SUB   r0 ← r0 - 40     (r0 = 60)
   ── interrupt ──────────────────────────────
   ISR  LOAD  r1 ← pulses      (r1 = 100)
   ISR  ADD   r1 ← r1 + 1      (r1 = 101)
   ISR  STORE pulses ← r1      (pulses = 101)
   ── return ─────────────────────────────────
 task   STORE pulses ← r0      (pulses = 60)   ← the pulse is gone`,
      },
      `Look at how narrow the opening is. The window is two instructions wide, which is well under a microsecond, and the fault only happens when an interrupt lands inside it.

That explains everything odd about the flow meter. It's why the failure is rare, why it vanishes when the timing shifts (adding logging shifts it), and why "it passed a week of soak testing" proves nothing.`,
      {
        t: 'check',
        questions: [
          {
            q: 'Take the trace above, starting again from `pulses = 100` with `reported = 40`. This time the pulse interrupt fires twice inside the window, after the task has loaded and subtracted but before it stores. What value does `pulses` end with?',
            kind: 'code',
            choices: [
              {
                t: '60',
                ok: true,
                why: 'The ISRs raise memory to 101 and then 102, but the task still holds 60 in its register and stores it last. Both pulses are lost, and the correct result would have been 62.',
              },
              {
                t: '62',
                why: 'That is the correct total, which you only get if the task loads after the ISRs have stored. Here the task loaded first.',
              },
              {
                t: '61',
                why: 'Each ISR runs its load, add and store completely, so the second one sees 101. The loss comes from the task overwriting both, not from the ISRs racing each other.',
              },
              {
                t: '102',
                why: 'The ISRs did leave 102 in memory, but the task stores after them, and its store replaces the whole value.',
              },
            ],
          },
        ],
      },
      {
        t: 'ascii',
        caption:
          'Here is the same failure in the form the simulator below uses: two tasks each run counter++ once, starting from 0. This is one order of the six steps that loses an update.',
        text: `step  who     does               A's r0   B's r0   counter
 1    Task A  LOAD  r0 <- counter    0        -         0
 2    Task B  LOAD  r0 <- counter    0        0         0     <- B reads before A has stored
 3    Task B  ADD   r0 <- r0 + 1     0        1         0
 4    Task B  STORE counter <- r0    0        1         1
 5    Task A  ADD   r0 <- r0 + 1     1        1         1
 6    Task A  STORE counter <- r0    1        1         1     <- A overwrites 1 with 1

Two increments ran; counter is 1. Any order in which the second LOAD comes before
the first STORE gives this result. Only "A completely, then B" (or B then A) gives 2.`,
      },
      {
        t: 'widget',
        name: 'race-condition',
        props: { scenario: 'counter' },
        title: 'Make an update disappear',
        caption:
          'Interleave the load, add and store steps of two contexts by hand until the final count comes out wrong. Then enable the critical section and try again.',
      },

      `## Three shapes of race

Races come in three recognisable shapes. Once you know them, you can spot them when you read code.

**1. Read-modify-write (lost update).** This is any \`x++\`, \`x |= bit\` or \`x = x + n\`, and it includes hardware registers. Two contexts doing \`GPIO_OUT |= mask\` on different pins of the same port can undo each other. That's why MCUs provide write-only SET/CLR/TOGGLE registers: a single store can't be split.

**2. Torn read or write of multi-word data.** A 64-bit timestamp on a 32-bit MCU takes two loads. If an ISR increments it between them, the reader combines the old high word with the new low word. The same applies to any struct: a reader can observe field A from one update and field B from the previous one. Each individual access may be atomic while the *group* isn't.

**3. Check-then-act.** Examples are \`if (count < MAX) { buf[count++] = x; }\` and \`if (!busy) { busy = true; … }\`. The check was true when it was made. By the time the action happens, another context has changed the state. Both contexts pass the check and both act.`,
      {
        t: 'widget',
        name: 'race-condition',
        props: { scenario: 'check-then-act' },
        title: 'Two contexts both pass the check',
        caption: 'Find the interleaving in which both contexts see the flag clear, and so both go ahead.',
      },
      {
        t: 'predict',
        q: 'On a 32-bit MCU, a timer ISR does `uptime_ms++` on a `volatile uint64_t`. A task reads it with `uint64_t now = uptime_ms;`. The value is currently `0x00000000_FFFFFFFF`. The task reads the low word, then the interrupt fires, then the task reads the high word. What does the task get?',
        choices: [
          {
            t: '`0x00000001_FFFFFFFF` — about 49.7 days in the future.',
            ok: true,
            why: 'The low word was read before the increment (0xFFFFFFFF), and the high word after the increment had carried into it (0x00000001). The result is neither the old value nor the new one.',
          },
          {
            t: '`0x00000000_FFFFFFFF`, the value before the interrupt.',
            why: 'Only the low half came from the old value. The high half was read after the ISR had carried into it.',
          },
          {
            t: '`0x00000001_00000000`, the value after the interrupt.',
            why: 'Only the high half came from the new value. The low half was read before the ISR ran.',
          },
        ],
        reveal:
          "A torn read produces a value that never existed. `volatile` doesn't help here: it guarantees that the reads happen, and it does nothing to make them happen together. The classic lock-free fix for a counter like this is to read twice and retry until the two reads agree. The general fix is a critical section around the read.",
      },
      {
        t: 'check',
        questions: [
          {
            q: 'Two tasks on the same MCU drive different pins of one GPIO port with `GPIO_OUT |= mask;`. Which change removes the race without any lock?',
            kind: 'code',
            choices: [
              {
                t: "Write each mask to the port's SET register.",
                ok: true,
                why: 'A write-only SET register changes only the bits that are 1 in the value written, in a single store. There is no load and no stale copy, so there is nothing to interleave.',
              },
              {
                t: 'Declare `GPIO_OUT` as `volatile` in both tasks.',
                why: 'Volatile makes every load and store really happen, but the load, OR and store are still three steps that a preemption can split.',
              },
              {
                t: 'Give both tasks the same task priority.',
                why: 'Equal priorities still share the processor by time slicing, so one task can be switched out between its load and its store.',
              },
              {
                t: 'Read `GPIO_OUT` twice and retry until both agree.',
                why: 'That retry pattern helps a reader avoid a torn read. Here the problem is a writer storing from a stale copy, and rereading before the store does not close that window.',
              },
            ],
          },
        ],
      },

      `## How to find races by reading

Testing won't find these, so you need a method for reading. For every variable that isn't local to one function, ask four questions:

1. **Who touches it?** List every task and ISR (and remember both cores).
2. **Does anyone write?** If they're all readers, there's no race.
3. **Is each access a single indivisible step for the data involved?** Any read-modify-write, any multi-word value, any group of fields that must be consistent, and any check followed by an action is a "no".
4. **Could another toucher run in the middle?** An ISR can always interrupt a task. A higher-priority task can preempt a lower one. On two cores, anything can run alongside anything.

If the answers are "more than one", "yes", "no", "yes", you need protection, or a redesign that removes the sharing.`,
      {
        t: 'check',
        questions: [
          {
            q: 'On a single-core Cortex-M, an ISR does `edges++` on a `volatile uint32_t`. One task only reads `edges` to show it on a display, and never writes it. Apply the four questions. What protection does the read need?',
            kind: 'concept',
            choices: [
              {
                t: 'None: there is one writer, and the read is one step.',
                ok: true,
                why: 'The read is a single aligned 32-bit load, and on one core the task cannot run in the middle of the ISR. If the task ever cleared the counter, the answer would change, because that is a read-modify-write.',
              },
              {
                t: 'A critical section around the read, since an ISR writes it.',
                why: 'A critical section makes a multi-step sequence indivisible. Here the task does one load, which an interrupt cannot split.',
              },
              {
                t: 'A mutex, taken by the ISR and by the task around each access.',
                why: 'An ISR can never take a mutex, because it is not a task and cannot block or own one.',
              },
              {
                t: 'Scheduler suspension around the read, to keep the ISR out.',
                why: 'Suspending the scheduler leaves interrupts enabled, so it would not hold off the ISR in any case.',
              },
            ],
          },
        ],
      },
      {
        t: 'worked',
        title: 'Auditing a small driver with the four questions',
        problem: `A UART driver on a **single-core** MCU has three pieces of shared state. Go through each with the four questions and decide what protection, if any, it needs. (This is a sketch for reading, not a complete driver.)`,
        code: C`static volatile uint32_t rx_head;         /* UART ISR writes; parser task reads   */
static struct { uint32_t bytes, errors; } stats;
                         /* UART ISR updates both; report task prints both together */
static enum { IDLE, RUNNING } mode;       /* changed by the control and network tasks */

bool start_run(void)     /* called by the control task and by the network task */
{
    if (mode == IDLE) { mode = RUNNING; return true; }
    return false;
}`,
        lang: 'c',
        steps: [
          {
            ask: 'Does `rx_head` need protection?',
            md: 'Touched by the ISR and the parser task; only the ISR writes. The task reads one aligned 32-bit word, a single step, and on one core it cannot run inside the ISR. **No protection needed**, as long as the ISR stores the data byte before it advances `rx_head` (the ownership rule from the Bench-MCU ring buffer in the interrupts lesson).',
          },
          {
            ask: 'What about `stats`?',
            md: 'The ISR writes; the report task reads two fields that must match each other. Each load is a single step, but the **pair** is not: the ISR can run between the two loads, and the report shows a byte count and an error count from different moments. That is a torn group. An ISR is involved, so the only tool is a **critical section**: copy both fields into a local struct inside it, then print from the copy.',
          },
          {
            ask: 'And `mode` with `start_run()`?',
            md: 'Two tasks, and both write. The test and the set are separate steps, and a preemption between them lets both tasks see `IDLE` and both start a run. That is **check-then-act**. Make the test and the set one step: a short critical section around the `if`, or a mutex if the claim must also cover the slow work that follows.',
          },
        ],
        takeaway:
          'Ask the four questions per variable, not per function. Single words with one writer are often fine on one core; groups of fields and check-then-act sequences almost never are. On a dual-core chip, repeat the audit: the "cannot run in the middle" answers change.',
      },

      `## Tool 1: disable interrupts (critical section)

The most direct way to stop anything running in the middle of a sequence is to switch off the things that could interrupt it. \`taskENTER_CRITICAL()\` … \`taskEXIT_CRITICAL()\` masks interrupts (up to the kernel's syscall threshold on Cortex-M3/4), so that neither an ISR nor a context switch can occur in between. The calls nest.

This is the **only** tool that protects against an ISR. It's also the cheapest, at a couple of instructions.

The cost falls on everyone else: every masked interrupt is delayed by the length of the section. So critical sections must be **short and of bounded length**. That means a few assignments. It never means a loop over a variable-length buffer, a function call you haven't read, or anything that blocks.

On ESP-IDF, the macros take a spinlock argument. Masking interrupts stops the current core only, and the spinlock keeps the *other* core out.`,
      {
        t: 'figure',
        caption:
          'An illustrative timeline, not to scale. An interrupt request that arrives inside a critical section waits for the rest of it, so the section length adds directly to that interrupt latency.',
        svg: `<svg viewBox="0 0 680 245" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Timeline of an interrupt request delayed by a critical section"><defs><marker id="ca" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs><text x="310" y="26" fill="currentColor" text-anchor="middle">interrupts masked</text><path d="M200 44V36H420V44" fill="none" stroke="var(--warn)" stroke-width="2"/><g fill="currentColor"><text x="10" y="80">Task</text><text x="10" y="140">ISR</text></g><rect x="60" y="60" width="140" height="30" fill="var(--surface)" stroke="var(--sig1)" stroke-width="2"/><rect x="200" y="60" width="220" height="30" fill="var(--warn-soft)" stroke="var(--warn)" stroke-width="3"/><rect x="480" y="60" width="180" height="30" fill="var(--surface)" stroke="var(--sig1)" stroke-width="2"/><rect x="420" y="120" width="60" height="30" fill="var(--surface)" stroke="var(--sig2)" stroke-width="2"/><g fill="currentColor" text-anchor="middle"><text x="130" y="80">Task</text><text x="310" y="80">critical section</text><text x="570" y="80">Task resumes</text><text x="450" y="140">ISR</text></g><path d="M280 175V96" stroke="var(--sig2)" fill="none" marker-end="url(#ca)" stroke-dasharray="4 3"/><text x="280" y="192" fill="currentColor" text-anchor="middle">IRQ request</text><path d="M280 202V210H420V202" fill="none" stroke="currentColor"/><text x="350" y="232" fill="currentColor" text-anchor="middle">added latency: the rest of the section</text></svg>`,
      },
      {
        t: 'code',
        lang: 'c',
        status: 'idf-checked',
        caption:
          'A critical section on ESP-IDF, protecting data shared between a task and an ISR. The macros and types were checked against the ESP-IDF v6.1 FreeRTOS port headers.',
        code: C`static portMUX_TYPE s_pulse_lock = portMUX_INITIALIZER_UNLOCKED;
static uint32_t s_pulses;                 /* shared: ISR increments, task consumes */

static void IRAM_ATTR pulse_isr(void *arg)
{
    portENTER_CRITICAL_ISR(&s_pulse_lock);
    s_pulses++;
    portEXIT_CRITICAL_ISR(&s_pulse_lock);
}

static uint32_t take_pulses(void)         /* called from a task */
{
    uint32_t n;
    taskENTER_CRITICAL(&s_pulse_lock);
    n = s_pulses;
    s_pulses = 0;
    taskEXIT_CRITICAL(&s_pulse_lock);
    return n;                             /* slow work happens outside the lock */
}`,
        explain: [
          {
            lines: '1',
            md: "A spinlock is one small structure in RAM. Use a separate lock for each independent piece of data, so that unrelated critical sections don't contend with each other.",
          },
          {
            lines: '6-8',
            md: 'In the ISR, interrupts on this core are already restricted. But the other core could be inside `take_pulses()` at the same moment. The spinlock makes this core wait (spin) for those few instructions to finish.',
          },
          {
            lines: '14-17',
            md: 'Interrupts on this core are masked and the spinlock is held for exactly two assignments. The read-and-clear is now indivisible with respect to the ISR and to the other core.',
          },
          {
            lines: '18',
            md: 'This is the design point to take away: take a consistent snapshot inside the lock, then work on your private copy with interrupts enabled.',
          },
        ],
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'The unbounded critical section',
        md: `Consider \`taskENTER_CRITICAL(); for (i = 0; i < len; i++) send_byte(buf[i]); taskEXIT_CRITICAL();\`. Interrupts are off for as long as it takes to send \`len\` bytes.

During that time ticks are lost and UART receive overruns. The worst-case interrupt latency of the whole system is now set by a buffer length.

On ESP-IDF, calling a blocking function or holding a critical section too long triggers the interrupt watchdog.

The rule: put nothing inside a critical section whose duration you can't state in instructions.`,
      },
      {
        t: 'worked',
        title: 'How long the unbounded section really masks interrupts',
        problem: `Take the loop from the callout above: \`send_byte()\` waits until each byte has left the UART, the buffer holds **64 bytes**, and the line runs at **115200 baud** with 10 bits per byte. The system tick is **1 kHz**, and a second UART receives at the same baud rate. Work out what the section costs, and restructure it.`,
        steps: [
          {
            ask: 'How long does one byte take on the wire?',
            md: '10 bits ÷ 115200 bits/s = **86.8 µs** per byte.',
          },
          {
            ask: 'How long are interrupts masked?',
            md: '64 × 86.8 µs = **5.56 ms**. That is the added latency for every masked interrupt, in the worst case.',
          },
          {
            ask: 'What happens to the tick?',
            md: 'At 1 kHz a tick is due every 1 ms, so five or six tick requests fall inside 5.56 ms. The interrupt controller keeps one request pending per source, so one tick runs late when the section ends and the other **four or five are lost**: kernel time falls behind real time.',
          },
          {
            ask: 'And the receiving UART?',
            md: 'It delivers a byte every 86.8 µs, so about 64 bytes arrive while its interrupt is held off. Unless its hardware buffer can hold that many, it **overruns** and bytes are lost.',
          },
          {
            ask: 'How do you restructure it?',
            md: 'Protect only the copy. Inside a short critical section, copy the 64 bytes into a buffer private to this task (a bounded copy, the same few instructions every time). Then send from the private copy with interrupts enabled. If the buffer is shared only between tasks, a mutex around the send is the other correct choice.',
          },
        ],
        takeaway:
          'A critical section that waits on hardware is as long as the hardware is slow. Turn the duration into a number with the bit time, compare it with the tick period and the fastest interrupt you serve, and keep only a bounded copy inside.',
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Adding critical sections to a working system without breaking it',
        md: `A critical section that is too long doesn't only slow things down. On ESP-IDF it trips the interrupt watchdog and resets the device, and on any system it can make a fast interrupt (a motor or a receiving UART) miss its deadline.

So measure before you ship: toggle an unused GPIO around the section and check its length on a scope, on a development unit, under the worst interrupt load you can produce. Keep the watchdog enabled, because a reset it causes is pointing at the bug. In code that may already run with interrupts off, save and restore the previous interrupt state rather than enabling unconditionally, as \`taskENTER_CRITICAL\` nesting does.`,
      },

      `## Tool 2: suspend the scheduler

\`vTaskSuspendAll()\` … \`xTaskResumeAll()\` stops task switching but leaves interrupts enabled.

That tells you what it's good for. It protects against **other tasks only**, not ISRs. And because interrupts stay on, it may last longer than a critical section without hurting interrupt latency.

It has two costs. While it's in force, the current task must not call anything that could block. And it delays *every* other task, including more urgent ones, so it's only right for moderately long sequences that involve tasks alone.

On ESP-IDF's dual-core kernel it only suspends scheduling on the calling core, so it does **not** provide mutual exclusion against a task on the other core. On ESP32, prefer a mutex.

## Tool 3: a mutex

The first two tools hold up contexts that have nothing to do with your data. A mutex is narrower. It makes only the tasks that want *the same resource* wait. Everyone else, and all interrupts, carry on.

It's the right tool for anything long or blocking (a bus transaction, a file write). It costs more per use, it can't be used from an ISR, and it brings its own hazards (the next lessons cover them).`,
      {
        t: 'callout',
        kind: 'decision',
        title: 'Which protection?',
        md: `| Situation | Use | Why not the others |
|---|---|---|
| shared with an ISR; a few instructions | **critical section** | a mutex can't be used in an ISR; scheduler suspension doesn't stop ISRs |
| shared between tasks; a few instructions | **critical section** | it's the cheapest; the delay to interrupts is negligible |
| shared between tasks; long or calls into a driver | **mutex** | a critical section would stall interrupts; suspension stalls urgent tasks |
| shared between tasks on a single core; medium length, no blocking | scheduler suspension (rarely) | (no entry) |
| can be restructured | **no sharing**: one owner task plus a queue | there's nothing to protect at all |

Prefer the last row whenever you can. The best critical section is the one your design made unnecessary.`,
      },

      {
        t: 'widget',
        name: 'c-lab',
        title: 'Bench-MCU: find and fix a lost update',
        props: {
          title: 'Lost update between main code and an ISR',
          prompt: `The timer ISR and the main loop both add to \`shared\`. Each also keeps a private count of how many times it ran, so at the end \`shared\` should equal \`main_runs + isr_runs\`. Run the starter: some updates are lost, because the main loop's update is split across three statements and the ISR can run between them.

Make the main loop's update indivisible with \`irq_disable()\` / \`irq_enable()\`. Keep the protected region as short as possible — only the three statements that touch \`shared\`. The program must print \`lost=0\`.

The three statements stand for the three machine instructions (load, add, store) that a real compiler emits for \`shared = shared + 1\`. Writing the update as that one statement, or as \`shared++\`, does not fix it: Bench-MCU, like a real processor, can take the interrupt between the load and the store, and updates are still lost.`,
          starter: C`#include <stdint.h>
#include <stdio.h>

volatile uint32_t shared = 0;
volatile uint32_t isr_runs = 0;

void timer_isr(void) {
    TIM_STATUS = 1;
    shared = shared + 1;
    isr_runs = isr_runs + 1;
}

int main(void) {
    uint32_t main_runs = 0;
    uint32_t tmp;

    irq_attach(IRQ_TIMER, timer_isr);
    TIM_LOAD = 11;
    TIM_CTRL = 7;                 /* ENABLE | AUTO_RELOAD | IRQ_EN */
    irq_enable();

    while (main_runs < 300) {
        tmp = shared;             /* load   */
        tmp = tmp + 1;            /* modify */
        shared = tmp;             /* store  */
        main_runs++;
    }

    irq_disable();
    TIM_CTRL = 0;
    printf("lost=%u\n", main_runs + isr_runs - shared);
    printf("isr %s\n", isr_runs > 0 ? "ran" : "never ran");
    return 0;
}
`,
          solution: C`#include <stdint.h>
#include <stdio.h>

volatile uint32_t shared = 0;
volatile uint32_t isr_runs = 0;

void timer_isr(void) {
    TIM_STATUS = 1;
    shared = shared + 1;
    isr_runs = isr_runs + 1;
}

int main(void) {
    uint32_t main_runs = 0;
    uint32_t tmp;

    irq_attach(IRQ_TIMER, timer_isr);
    TIM_LOAD = 11;
    TIM_CTRL = 7;                 /* ENABLE | AUTO_RELOAD | IRQ_EN */
    irq_enable();

    while (main_runs < 300) {
        irq_disable();
        tmp = shared;             /* load   */
        tmp = tmp + 1;            /* modify */
        shared = tmp;             /* store  */
        irq_enable();
        main_runs++;
    }

    irq_disable();
    TIM_CTRL = 0;
    printf("lost=%u\n", main_runs + isr_runs - shared);
    printf("isr %s\n", isr_runs > 0 ? "ran" : "never ran");
    return 0;
}
`,
          tests: [{ name: 'no update is lost and the ISR really ran', stdout: 'lost=0\nisr ran\n' }],
          hints: [
            'Which three statements make up the read-modify-write? The ISR must not run between the first of them and the last.',
            'Put `irq_disable();` before `tmp = shared;` and put `irq_enable();` after `shared = tmp;`.',
            'Do not disable interrupts around the whole `while` loop. The ISR would never run, and "isr never ran" fails the test. A pending timer interrupt is taken as soon as you re-enable.',
          ],
          explain:
            "With interrupts masked for three statements, the ISR is delayed by at most those three statements and then runs, so nothing is lost on either side. On a real MCU you would save and restore the previous interrupt state instead of enabling unconditionally. That makes the function safe to call from code that already has interrupts off, and it's what `taskENTER_CRITICAL` nesting does for you.",
        },
      },

      {
        t: 'exercise',
        prompt:
          'Read this ESP-IDF code. `settings` is written by a network task and read by a control task. Identify the race, name its shape, and fix it without holding a lock while `apply()` runs.',
        code: C`typedef struct { int32_t kp, ki, kd; uint32_t version; } pid_cfg_t;
static pid_cfg_t settings;

/* network task */
void on_new_config(const pid_cfg_t *in)
{
    settings.kp = in->kp;
    settings.ki = in->ki;
    settings.kd = in->kd;
    settings.version++;
}

/* control task, every 1 ms */
void control_step(void)
{
    apply(settings.kp, settings.ki, settings.kd);   /* takes ~200 us */
}`,
        hints: [
          'Can the control task run between two of the assignments in `on_new_config`?',
          'If it did, which set of gains would it use? Did anyone ever intend that set?',
          'Copy the struct to a local variable inside a short protected region, then work from the local.',
        ],
        solution:
          'This is a **torn update of multi-field data**. The control task can run (by preemption, or on the other core) after `kp` is written but before `ki`/`kd`. It then computes with a mixture of new and old gains that was never a valid configuration, which is potentially an unstable controller for one step.\n\nThe fix is to take a snapshot under a short critical section and compute outside it.\n```c\nstatic portMUX_TYPE cfg_lock = portMUX_INITIALIZER_UNLOCKED;\n\nvoid on_new_config(const pid_cfg_t *in)\n{\n    taskENTER_CRITICAL(&cfg_lock);\n    settings.kp = in->kp; settings.ki = in->ki; settings.kd = in->kd;\n    settings.version++;\n    taskEXIT_CRITICAL(&cfg_lock);\n}\n\nvoid control_step(void)\n{\n    pid_cfg_t c;\n    taskENTER_CRITICAL(&cfg_lock);\n    c = settings;                 /* 16-byte copy: bounded and tiny */\n    taskEXIT_CRITICAL(&cfg_lock);\n    apply(c.kp, c.ki, c.kd);      /* 200 us of work with no lock held */\n}\n```\nA mutex would also be correct. We chose the critical section because the protected region is four words. Another option is for the network task to send whole `pid_cfg_t` values through a length-1 queue, which removes the shared variable altogether.',
      },

      `## A harder case: a flag that guards a slow operation`,
      {
        t: 'exercise',
        prompt:
          'A driver guards a one-at-a-time flash operation like this, called from several tasks: `if (!flash_busy) { flash_busy = true; start_erase(); }`. A reviewer changes `flash_busy` to `volatile` and declares it fixed. Explain why it is not, and what a correct version looks like. Then: the erase takes 40 ms — should the protection be held for the whole erase?',
        hints: [
          'Which of the three race shapes from this lesson is this?',
          'What has to be indivisible here: the test, the set, or both together?',
          'There are two different things to protect: the decision to start, and the flash itself for the 40 ms that follow.',
        ],
        solution:
          "This is **check-then-act**. Two tasks can both evaluate `!flash_busy` as true before either of them sets it. `volatile` forces each read to be a real one, but it doesn't join the test to the set. So both tasks start an erase.\n\nThe test and the set must be one indivisible step:\n```c\nbool claimed = false;\ntaskENTER_CRITICAL(&lock);\nif (!flash_busy) { flash_busy = true; claimed = true; }\ntaskEXIT_CRITICAL(&lock);\nif (claimed) { start_erase(); /* ... */ }\n```\nNow the second question. The critical section covers only the decision (a few instructions). It must **not** be held for the 40 ms erase, because that would block interrupts for 40 ms. The `flash_busy` flag is what keeps other tasks out during the erase.\n\nIn practice this pattern is exactly what a mutex is. `xSemaphoreTake(flash_mutex, timeout)` performs the atomic claim, lets waiters sleep instead of failing, and adds priority inheritance.",
      },

      {
        t: 'refs',
        items: [
          {
            title:
              'Mastering the FreeRTOS Real Time Kernel — resource management chapter (critical sections, scheduler suspension, mutexes)',
            url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel-Book',
          },
          {
            title: 'ESP-IDF: FreeRTOS (IDF) — critical sections and spinlocks, documentation source',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/system/freertos_idf.rst',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'Two tasks on a single core run `flags |= 0x01` and `flags |= 0x02` on the same global. What is the hazard?',
        kind: 'code',
        choices: [
          {
            t: "A preemption between load and store lets one task write back a word without the other's bit.",
            ok: true,
            why: 'Each statement is a load, an OR and a store. The two tasks touch different bits but the same word, and the store rewrites the whole word from a stale copy.',
          },
          {
            t: 'None: the tasks modify different bits, and a write to one bit cannot disturb another.',
            why: "The CPU can't store a single bit of an ordinary variable. Each statement rewrites all the bits of the word.",
          },
          {
            t: 'The compiler rejects a global that two tasks write unless it is declared `volatile`.',
            why: 'The code compiles without complaint. C has no built-in notion of which contexts share a variable.',
          },
        ],
      },
      {
        q: 'Which of these can be protected **only** by a critical section (masking interrupts), not by a mutex?',
        kind: 'concept',
        choices: [
          {
            t: 'A counter incremented in an ISR and read-and-cleared by a task.',
            ok: true,
            why: "An ISR can't take a mutex. So the task has to briefly prevent the ISR from running at all.",
          },
          {
            t: 'An I2C bus used by three tasks, each for multi-byte transactions.',
            why: 'No ISR is contending for it, and the operation is long and blocking. That is the classic case for a mutex.',
          },
          {
            t: 'A log file on an SD card that two tasks append lines to.',
            why: 'Both contenders are tasks, and the write is slow. Masking interrupts for that long would wreck interrupt latency.',
          },
        ],
      },
      {
        q: "Why does ESP-IDF's `taskENTER_CRITICAL` take a spinlock argument when upstream single-core FreeRTOS does not?",
        kind: 'arch',
        choices: [
          {
            t: 'Masking interrupts stops only the calling core; the spinlock keeps code on the other core out of the same section.',
            ok: true,
            why: 'On one core, "nothing can interrupt me" implies that you have the data to yourself. On two cores it doesn\'t.',
          },
          {
            t: 'To record which task owns the section, so that the kernel can apply priority inheritance to it.',
            why: 'Critical sections have no owner and no inheritance. Those belong to mutexes.',
          },
          {
            t: 'Because interrupts cannot be disabled on an ESP32, so a lock is used in their place.',
            why: 'Interrupts can be disabled on an ESP32, and they are. The spinlock comes in addition to masking interrupts on the calling core.',
          },
        ],
      },
      {
        q: 'A reviewer sees `if (queue_count < QUEUE_MAX) { queue[queue_count] = item; queue_count++; }` called from two tasks. What is the worst outcome?',
        kind: 'code',
        choices: [
          {
            t: 'Both pass the check at `QUEUE_MAX - 1`; one writes past the end of the array.',
            ok: true,
            why: 'This is check-then-act. After the first task increments the count to the maximum, the second still acts on its stale check and writes one element out of bounds.',
          },
          {
            t: 'One of the two items is held back and stored by the next call to the function.',
            why: "Nothing is retried. The interleaving doesn't postpone any work. It corrupts state.",
          },
          {
            t: 'Nothing: each of the three statements is atomic on a 32-bit MCU, so the sequence is safe.',
            why: 'Even if each statement were atomic, the code is only correct if the check is still true when the write happens.',
          },
        ],
      },
      {
        q: 'What limits how long a critical section may be?',
        kind: 'concept',
        choices: [
          {
            t: 'It adds its full length to the worst-case latency of every interrupt it masks.',
            ok: true,
            why: 'While interrupts are masked, the pending ones wait. A long section can overrun a UART FIFO or lose ticks.',
          },
          {
            t: 'The kernel forcibly ends it at the next tick interrupt, so it can last at most one tick.',
            why: "Nothing ends it for you. With interrupts masked, the tick itself can't run.",
          },
          {
            t: 'Only one may exist in a program.',
            why: 'A program can have as many as it needs. The constraint is on how long each one lasts.',
          },
        ],
      },
      {
        q: 'On a dual-core ESP32, a task calls `vTaskSuspendAll()` and then updates a struct that a task pinned to the other core also reads. Is the update protected?',
        kind: 'arch',
        choices: [
          {
            t: 'No. Scheduling is suspended on the calling core only; the other core carries on.',
            ok: true,
            why: 'In ESP-IDF FreeRTOS the suspension is per core. The task on the other core keeps running, so nothing excludes it.',
          },
          {
            t: 'Yes: all task switching stops on both cores until `xTaskResumeAll()`.',
            why: 'That is the behaviour of upstream single-core FreeRTOS. The ESP-IDF dual-core kernel documents a per-core effect.',
          },
          {
            t: 'Yes, because it also masks interrupts on both cores.',
            why: "Scheduler suspension leaves interrupts enabled, by design, on any port. And masking interrupts wouldn't stop a task that is already running on the other core.",
          },
        ],
      },
    ],
  },
];

export default { lessons } satisfies SectionPart;
