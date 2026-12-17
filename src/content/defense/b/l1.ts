import { C, code, SCOPE } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const SYSCALL_CHECK = C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>

#define ACC_READ   1u
#define ACC_WRITE  2u

struct region   { uintptr_t base; size_t size; unsigned access; };
struct task_ctx { const struct region *regions; size_t n_regions; unsigned task_bit; };

/* True only if [addr, addr + len) lies wholly inside ONE region of the calling
 * task that grants every access bit in need. No sum is formed, so nothing wraps. */
bool task_may_access(const struct task_ctx *t, uintptr_t addr, size_t len, unsigned need)
{
    if (len == 0u) {
        return false;
    }
    for (size_t i = 0; i < t->n_regions; i++) {
        const struct region *r = &t->regions[i];
        size_t off;

        if ((r->access & need) != need || addr < r->base) {
            continue;
        }
        off = (size_t)(addr - r->base);
        if (off < r->size && len <= r->size - off) {
            return true;
        }
    }
    return false;
}

#define MAX_QUEUES 4u
#define MSG_MAX    64u

struct kqueue { bool in_use; unsigned may_send; uint8_t slot[MSG_MAX]; size_t used; };
static struct kqueue queues[MAX_QUEUES];        /* kernel memory: no task region covers it */

enum { SYS_OK = 0, SYS_EBADHANDLE = -1, SYS_EPERM = -2, SYS_ESIZE = -3, SYS_EFAULT = -4 };

/* Kernel side of queue_send(handle, buf, len), reached through the system-call
 * entry. Every argument came from an unprivileged task and is checked first. */
int sys_queue_send(const struct task_ctx *caller, uint32_t handle, uintptr_t buf, size_t len)
{
    struct kqueue *q;

    if (handle >= MAX_QUEUES) {
        return SYS_EBADHANDLE;
    }
    q = &queues[handle];
    if (!q->in_use || (q->may_send & caller->task_bit) == 0u) {
        return SYS_EPERM;
    }
    if (len > MSG_MAX) {
        return SYS_ESIZE;
    }
    if (!task_may_access(caller, buf, len, ACC_READ)) {
        return SYS_EFAULT;
    }
    memcpy(q->slot, (const void *)buf, len);
    q->used = len;
    return SYS_OK;
}
`;

const RESTRICTED_TASK = C`
/* FreeRTOS, ARMv7-M MPU port (for example ARM_CM4_MPU). Illustrative fragment. */
#define COMMS_STACK_WORDS 256u

/* The stack is its own MPU region, so it must be aligned to its size in bytes. */
static StackType_t comms_stack[COMMS_STACK_WORDS]
        __attribute__((aligned(COMMS_STACK_WORDS * sizeof(StackType_t))));

/* The linker script places this array on a 4096-byte boundary in its own section. */
extern uint8_t comms_private_ram[4096];

static const TaskParameters_t comms_task_def = {
    .pvTaskCode     = comms_task,
    .pcName         = "comms",
    .usStackDepth   = COMMS_STACK_WORDS,
    .pvParameters   = NULL,
    .uxPriority     = 2,                      /* portPRIVILEGE_BIT is NOT set: unprivileged */
    .puxStackBuffer = comms_stack,
    .xRegions = {
        /* base address,          length in bytes, access for this task        */
        { comms_private_ram,      4096u,   portMPU_REGION_READ_WRITE | portMPU_REGION_EXECUTE_NEVER },
        { (void *)RADIO_UART_BASE, 1024u,  portMPU_REGION_READ_WRITE | portMPU_REGION_EXECUTE_NEVER },
        { 0, 0, 0 },                          /* unused region slot */
    },
};

void start_comms(void)
{
    (void)xTaskCreateRestricted(&comms_task_def, NULL);
}
`;

const ADC_SYSCALL = C`
/* Kernel side of a system call. The caller is an unprivileged task. */
#define ADC_CHANNELS  8u
#define ADC_MAX_BYTES 256u

static struct adc_chan adc_table[ADC_CHANNELS];

int sys_adc_read(uint32_t channel, uint16_t *out, uint32_t n)
{
    struct adc_chan *ch = &adc_table[channel];
    uint32_t bytes = n * sizeof(uint16_t);

    if (bytes > ADC_MAX_BYTES) {
        return -1;
    }
    for (uint32_t i = 0; i < n; i++) {
        out[i] = adc_sample(ch);
    }
    return 0;
}`;

export default {
  id: 'def-b-rtos-isolation',
  title: 'RTOS security: privilege, isolation and the system-call boundary',
  minutes: 55,
  summary:
    "A classic RTOS runs every task in one address space with full privilege, so if one task is compromised, the whole device is. You'll see how MPU-backed task isolation, a validated system-call boundary, guarded stacks and a trimmed configuration limit the damage.",
  skills: ['def-b-partition-domains', 'def-b-syscall-validate', 'def-b-stack-protect'],
  blocks: [
    `## Why task boundaries are not security boundaries

We'll use one example device for the whole lesson, so let's meet it first. A battery-powered field node runs FreeRTOS on a Cortex-M4 with three application tasks:

- The **sensor** task reads an I2C sensor and filters the samples.
- The **crypto** task holds the device key, in its static data, and computes a MAC over each report.
- The **comms** task frames reports for a radio module and parses the commands that come back.

Now give it a defect. Suppose the comms parser copies a length-prefixed field into a fixed buffer without checking the length, as in the *Memory-safety defects: buffer overflows* lesson in Embedded Security.

The parser and the key are in different tasks, with different stacks and different priorities. That looks like separation. So here's the question for this lesson: in the firmware as built, what stops code running in the comms task from reading the crypto task's memory?

In a classic RTOS build, the answer is nothing. Every task runs in one address space with full privilege, so a memory-safety defect in any task exposes every asset on the device.

The fix has a name. **RTOS isolation** means using the processor's privilege levels and its memory protection unit to separate tasks from each other and from the kernel. It limits what a defect in one task exposes. The rest of this lesson is about how it works and what it leaves open.

## One address space, one privilege level

In the RTOS section you built tasks as C functions, each with its own stack and a task control block (TCB), and let the kernel switch between them. That gives each task its own *flow of control*. It doesn't give each task its own *memory*.

Here's what a classic RTOS build looks like underneath:

- every task, every interrupt handler and the kernel are linked into one image and share one set of addresses;
- any code can form a pointer to any address and use it: another task's stack, a queue's storage, the TCB list the scheduler walks, a key in \`.data\`, a peripheral register;
- all code runs at the processor's privileged level, so any code can mask interrupts, reprogram the clock, drive the flash controller or change the vector table.

So in such a build nothing stops the comms task from reading the key. Task boundaries are a scheduling concept, and a task's stack is private only by convention.

This matters for robustness as well as security. A stray pointer in one task silently corrupts another, and the crash shows up somewhere unrelated.

For security, it sets the size of every defect. With one address space, **the consequence of a memory-safety bug in the least important task equals the consequence of one in the most important task**. Think about an adversary who gains control of the program counter in the comms task. At mechanism level, here's what they can do:

| Action | Why nothing stops it |
|---|---|
| Read the device key | It's ordinary RAM or flash at a known address in the same map |
| Overwrite another task's stack or TCB | Kernel structures are ordinary RAM too |
| Reprogram flash, including the update slot | The flash controller is a memory-mapped peripheral open to privileged code |
| Stop the system or hide from it | Privileged code may mask interrupts and feed the watchdog |

The defences in Embedded Security (bounds checks, canaries, sanitizer-tested parsers) reduce the *number* of such bugs. This lesson is about reducing what one of them is *worth*.`,
    {
      t: 'callout',
      kind: 'note',
      title: 'What you already have',
      md: `You've met the hardware side of this already. The *Debug port protection and memory protection* lesson in Embedded Security introduced the two Cortex-M privilege levels, the \`CONTROL.nPRIV\` bit, the SVC call gate and how MPU regions are programmed. I won't repeat the register-level detail here. This lesson asks what an RTOS has to do with those mechanisms so that *tasks* are separated from each other and from the kernel.`,
    },
    `## What an isolating RTOS adds

The hardware gives you two things: a privilege bit and a table of memory regions (the [[MPU]]). On their own they don't separate tasks. An RTOS with memory-protection support turns them into task isolation using four mechanisms, and each one builds on the one before.

**1. Tasks run unprivileged.** The kernel, start-up code and interrupt handlers stay privileged. Application tasks run in unprivileged thread mode. An unprivileged task can't write the MPU registers, can't mask interrupts through the system registers and can't reach the System Control Space. On Cortex-M an attempt raises a fault.

**2. The memory map changes at every context switch.** You saw in the *Context switching* lesson that the kernel saves one task's registers and restores another's. An MPU-aware port does one more thing in the same handler: it loads the incoming task's set of regions into the MPU. So while task A runs, task B's stack and data aren't accessible at all.

Not every region changes. A few are common to all tasks (for example the code in flash, read-only and executable), a few belong to the kernel (privileged access only), and the rest are per task.

**3. Kernel objects are reached only through the kernel.** Queues, mutexes and TCBs live in privileged memory, so a task can't follow a pointer into them. It has to ask the kernel to act on its behalf, and the way it asks is a [[System call]].

**4. The kernel checks what it's asked.** The system-call handler is privileged and can touch everything. That means it has to decide, for each request, whether *this caller* is entitled to it. We'll come to this check in the section on the system-call boundary. It's where isolating designs most often fail.`,
    {
      t: 'ascii',
      text: `
 Address space while the COMMS task is running (unprivileged)

 flash  +--------------------------------+
        | kernel code                    |  privileged only
        | application code (all tasks)   |  read + execute, everyone
        | key storage page               |  no access for comms
        +--------------------------------+
 RAM    | kernel data: TCBs, queues      |  privileged only
        | sensor task data + stack       |  no access
        | crypto task data + stack       |  no access
        | COMMS task data                |  read/write, never execute
        | COMMS task stack               |  read/write, never execute
        | [guard]                        |  no access: overflow faults here
        +--------------------------------+
 periph | I2C (sensor bus)               |  no access
        | UART to radio module           |  read/write
        | flash controller, clocks, WDT  |  privileged only
        +--------------------------------+

 On the next context switch the kernel reloads the per-task regions,
 and a different set of rows becomes accessible.`,
      caption:
        "This is the same physical memory, seen through one task's MPU regions. The layout is illustrative. Real addresses come from your linker script.",
    },
    {
      t: 'check',
      questions: [
        {
          q: 'Suppose an MPU port has a bug: when it switches from the crypto task to the comms task, it restores the comms registers but skips reloading the per-task regions. While comms runs after that switch, which memory can it reach?',
          kind: 'arch',
          choices: [
            {
              t: "Crypto's per-task regions, key page included",
              ok: true,
              why: "The per-task rows in the MPU still describe the task that ran before. So comms runs with the crypto task's map: the key page is reachable, and the comms task's own stack and data are missing from the map.",
            },
            {
              t: 'Only its own regions, because the MPU tracks which task is running',
              why: 'The MPU has no idea which task is running. It applies whatever region table was last written, and writing that table at each switch is the kernel\'s job.',
            },
            {
              t: 'Everything, because a skipped reload leaves the MPU switched off',
              why: 'Skipping a write leaves the old regions in force. The MPU stays enabled, with a table that belongs to the wrong task.',
            },
            {
              t: 'Nothing, because every access faults until the regions are reloaded',
              why: 'The common regions, such as the application code, were not touched by the bug, and the stale per-task regions still grant access. Accesses that match them succeed.',
            },
          ],
        },
      ],
    },
    `### What isolation doesn't do

Isolation doesn't remove the bug, and it doesn't take away the task's *legitimate* authority. A compromised comms task can still send anything it likes to the radio, and it can still make every system call the comms task is allowed to make.

What isolation does is convert "the adversary owns the device" into "the adversary owns one task". How bad that is depends on how you divide the work between tasks. That's a design decision, and you'll practise it in the worked example below.

One more limit to keep in mind: an MPU isn't the [[MMU]] of an application processor. An MPU restricts access inside one shared address space using a small number of regions (often 8 or 16; the device's reference manual states how many). It doesn't give each task its own virtual addresses. The region count is a hard budget, and it shapes the design.

## How isolation appears in real kernels

**FreeRTOS.** The kernel is supplied with separate MPU ports for Cortex-M cores that have an MPU, alongside the ordinary ports. With an MPU port, four things change:

- you create a task with \`xTaskCreateRestricted()\`, which takes a \`TaskParameters_t\` structure holding the task's stack buffer and a short array of memory regions with their access rights;
- a task is privileged only if \`portPRIVILEGE_BIT\` is ORed into its priority. A privileged task can drop to unprivileged and can't return;
- kernel code and data are placed in dedicated linker sections (the kernel sources mark them \`PRIVILEGED_FUNCTION\` and \`PRIVILEGED_DATA\`), which the port covers with privileged-only regions. Your linker script has to provide those sections and the symbols the port expects;
- API functions called from unprivileged tasks go through wrapper functions that enter the kernel through the SVC exception.

The details vary. The number of per-task regions, the names of the access flags and the behaviour of the wrappers differ between the ARMv7-M and ARMv8-M ports and between kernel versions. Recent kernels strengthened the boundary (opaque handles in place of kernel pointers, a separate stack for system calls, optional per-task access control for kernel objects).

So read the MPU pages of the FreeRTOS documentation and \`include/mpu_wrappers.h\` for the version you build, and don't assume that an old tutorial describes it.`,
    code(RESTRICTED_TASK, 'reviewed', {
      caption:
        'This creates an unprivileged FreeRTOS task with two private regions. It was written against the FreeRTOS documentation for the ARMv7-M MPU ports and has not been compiled or run here. `comms_task`, `RADIO_UART_BASE` and `comms_private_ram` are placeholders, and the ARMv8-M ports use different region flags.',
      explain: [
        {
          lines: '4-6',
          md: 'With an MPU port you supply the stack yourself, and it is not taken from the heap. The reason is that the port wraps an MPU region around exactly this buffer. On ARMv7-M a region must be a power of two in size and aligned to that size, which is why the alignment attribute is there.',
        },
        {
          lines: '16',
          md: 'The whole privilege decision is one bit in the priority field. Leaving it out is the secure default. If you add it "to make a fault go away", you hand the task the whole device.',
        },
        {
          lines: '20-21',
          md: 'Each row is loaded into the MPU when this task is switched in and removed when it is switched out. So the task can reach its own 4 KB of data and one peripheral. Both are marked never-execute, which means bytes received from the radio cannot be run as code.',
        },
        {
          lines: '22',
          md: 'The array has a fixed number of slots (`portNUM_CONFIGURABLE_REGIONS` in the port). That number is your budget per task.',
        },
      ],
    }),
    `**Zephyr.** Zephyr calls the same idea *user mode* and enables it with \`CONFIG_USERSPACE\` on architectures that support it. A thread created with the \`K_USER\` option runs unprivileged. Three concepts from its documentation are worth knowing by name, and you'll recognise each from the four mechanisms above:

- **Kernel object permissions.** A user thread may only use a kernel object (a semaphore, a queue, a device driver instance) if it has been granted access to that object, for example with \`k_object_access_grant()\`. Every system call checks the grant.
- **Memory domains.** A domain is a set of memory partitions. Threads are added to a domain and can reach only its partitions and their own stack.
- **Verified system calls.** Each system call has an implementation function and a separate verification function. The verification function validates the arguments of a user-mode caller before calling the implementation. The build system generates the marshalling code.

**Not every port isolates.** Many FreeRTOS deployments use the ordinary non-MPU port. In the ESP-IDF configuration used in the RTOS section of this course, application tasks share one privilege level. Check the ESP-IDF documentation for the memory-protection features your particular chip offers. Cortex-M0+ parts may or may not include an MPU.

So whether isolation is available depends on the chip, the port and the configuration together. That makes it a question for the hardware selection discussion. If you leave it to the end of the project, the answer may already be fixed.

## The system call is the boundary

Once tasks are unprivileged, every request to the kernel crosses a trust boundary in the sense of the *Embedded threat modelling* lesson: data flows from less trusted code to more trusted code.

Why does that matter so much here? The kernel side runs with full privilege, so it can read and write anywhere. If it uses a caller's arguments without checking them, the caller borrows that privilege. The classic name for this is the [[Confused deputy]]: privileged code tricked into using its own authority for a less privileged caller.

A system call usually carries three kinds of argument, and each needs its own kind of check:

| Argument | What a hostile task passes | What the kernel must do |
|---|---|---|
| **Handle** (which queue, which device) | A number that was never issued, or one belonging to another task | Treat it as an index into a kernel table; range-check it; check the object is live and that *this task* is permitted to use it |
| **Pointer** (a buffer to read from or write to) | The address of the key, of a TCB, of a peripheral register | Check that the whole range lies inside memory the *calling task* may access for that direction (read or write) |
| **Length or count** | A huge value, zero, or one chosen so that \`pointer + length\` wraps | Bound it against the object's size, and do the range check without forming a sum that can overflow (the *Integer overflows and length handling* lesson) |

There's a fourth problem, and it's about timing. If the kernel checks a buffer and then reads it again later, something else may have changed it in between: another task that shares the memory, or an interrupt. The answer is to copy the data into kernel memory once, validate the copy and use only the copy.

The worked example below shows the checks for one call. It's a plain-C model that you can compile on your computer. A real kernel takes the caller's regions from the TCB.`,
    code(SYSCALL_CHECK, 'host-tested', {
      caption:
        'This is a model of the kernel side of a queue-send system call, with the range check written so that it cannot wrap. It was compiled with gcc -Wall -Wextra -std=c11 and run on the host with boundary and hostile arguments (last byte of a region, one past the end, a pointer into kernel memory, a length of SIZE_MAX, unissued and unpermitted handles).',
      explain: [
        {
          lines: '14-32',
          md: 'Look at which question this function asks. It asks "may this *task* touch these bytes", which is a different question from "is this a valid address". The kernel itself could access the key, so the test is made against the caller\'s regions only.',
        },
        {
          lines: '26-29',
          md: 'The code first establishes `addr >= base`, then computes the offset into the region by subtraction, and then compares the length with the space remaining. There is no `addr + len` anywhere, so a length near the maximum cannot wrap to a small value.',
        },
        {
          lines: '48-50',
          md: 'The handle is an index, never a pointer supplied by the task. A value outside the table is rejected before it is used to form an address.',
        },
        {
          lines: '51-54',
          md: 'This is the authorisation step: the queue exists, and this task is on its list of permitted senders. Without it, any task could inject messages into any queue whose number it could guess.',
        },
        {
          lines: '55-62',
          md: "The privileged copy happens only after the handle, the size and the pointer have each passed. The message now lives in kernel memory, so later changes to the task's buffer do not affect it.",
        },
      ],
    }),
    {
      t: 'figure',
      caption:
        'The order of the checks in the model `sys_queue_send()` above. Each check either rejects the call with its own error code or passes it on, and the privileged copy is the last step, reached only when all four have passed.',
      svg: `<svg viewBox="0 0 700 420" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <defs><marker id="defb-l1-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="currentColor"/></marker></defs>
  <rect x="20" y="20" width="360" height="40" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="200" y="45" text-anchor="middle" fill="currentColor">comms task: SVC with (handle, buf, len)</text>
  <line x1="10" y1="85" x2="690" y2="85" stroke="var(--muted)" stroke-dasharray="6 4"/>
  <text x="690" y="78" text-anchor="end" fill="var(--muted)">unprivileged</text>
  <text x="690" y="104" text-anchor="end" fill="var(--muted)">privileged (kernel)</text>
  <line x1="200" y1="60" x2="200" y2="113" stroke="currentColor" marker-end="url(#defb-l1-arrow)"/>
  <rect x="20" y="115" width="360" height="40" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="200" y="140" text-anchor="middle" fill="currentColor">1. handle &lt; MAX_QUEUES?</text>
  <rect x="20" y="175" width="360" height="40" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="200" y="200" text-anchor="middle" fill="currentColor">2. queue in use, and caller may send?</text>
  <rect x="20" y="235" width="360" height="40" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="200" y="260" text-anchor="middle" fill="currentColor">3. len &lt;= MSG_MAX?</text>
  <rect x="20" y="295" width="360" height="40" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="200" y="320" text-anchor="middle" fill="currentColor">4. whole buffer in a caller region?</text>
  <rect x="20" y="360" width="360" height="40" rx="4" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="200" y="385" text-anchor="middle" fill="currentColor">copy len bytes into the queue, SYS_OK</text>
  <line x1="200" y1="155" x2="200" y2="173" stroke="currentColor" marker-end="url(#defb-l1-arrow)"/>
  <line x1="200" y1="215" x2="200" y2="233" stroke="currentColor" marker-end="url(#defb-l1-arrow)"/>
  <line x1="200" y1="275" x2="200" y2="293" stroke="currentColor" marker-end="url(#defb-l1-arrow)"/>
  <line x1="200" y1="335" x2="200" y2="358" stroke="currentColor" marker-end="url(#defb-l1-arrow)"/>
  <text x="212" y="170" fill="var(--muted)" font-size="13">yes</text>
  <text x="212" y="230" fill="var(--muted)" font-size="13">yes</text>
  <text x="212" y="290" fill="var(--muted)" font-size="13">yes</text>
  <text x="212" y="352" fill="var(--muted)" font-size="13">yes</text>
  <line x1="380" y1="135" x2="458" y2="135" stroke="currentColor" marker-end="url(#defb-l1-arrow)"/>
  <line x1="380" y1="195" x2="458" y2="195" stroke="currentColor" marker-end="url(#defb-l1-arrow)"/>
  <line x1="380" y1="255" x2="458" y2="255" stroke="currentColor" marker-end="url(#defb-l1-arrow)"/>
  <line x1="380" y1="315" x2="458" y2="315" stroke="currentColor" marker-end="url(#defb-l1-arrow)"/>
  <text x="418" y="128" text-anchor="middle" fill="var(--muted)" font-size="13">no</text>
  <text x="418" y="188" text-anchor="middle" fill="var(--muted)" font-size="13">no</text>
  <text x="418" y="248" text-anchor="middle" fill="var(--muted)" font-size="13">no</text>
  <text x="418" y="308" text-anchor="middle" fill="var(--muted)" font-size="13">no</text>
  <rect x="460" y="115" width="220" height="40" rx="4" fill="var(--bad-soft)" stroke="currentColor"/>
  <text x="570" y="140" text-anchor="middle" fill="currentColor">SYS_EBADHANDLE</text>
  <rect x="460" y="175" width="220" height="40" rx="4" fill="var(--bad-soft)" stroke="currentColor"/>
  <text x="570" y="200" text-anchor="middle" fill="currentColor">SYS_EPERM</text>
  <rect x="460" y="235" width="220" height="40" rx="4" fill="var(--bad-soft)" stroke="currentColor"/>
  <text x="570" y="260" text-anchor="middle" fill="currentColor">SYS_ESIZE</text>
  <rect x="460" y="295" width="220" height="40" rx="4" fill="var(--bad-soft)" stroke="currentColor"/>
  <text x="570" y="320" text-anchor="middle" fill="currentColor">SYS_EFAULT</text>
  <text x="400" y="385" fill="var(--muted)">nothing is copied on any "no" path</text>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: "The comms task has one readable data region, which starts at address `B` and is 4096 bytes long. It calls `queue_send` with a valid handle it is permitted to use, `buf = B + 4095` and `len = 2`. What does `sys_queue_send()` return?",
          kind: 'code',
          choices: [
            {
              t: '`SYS_EFAULT`',
              ok: true,
              why: 'The offset into the region is 4095, which is inside it, but only 4096 - 4095 = 1 byte remains. A length of 2 is larger than that, so `task_may_access()` returns false and nothing is copied.',
            },
            {
              t: '`SYS_OK`, because the buffer starts inside the region',
              why: 'A start inside the region is not enough. The second byte is at `B + 4096`, one past the end, and the function checks the whole range.',
            },
            {
              t: '`SYS_ESIZE`, because the message crosses a region edge',
              why: 'The size check only compares `len` with `MSG_MAX`, which is 64, and 2 is well under it. Crossing the end of a region is caught by a different test.',
            },
            {
              t: '`SYS_EPERM`, because the task does not own `B + 4096`',
              why: 'That error comes from the queue permission check, which asks whether this task may send to this queue. With a permitted handle it passes.',
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Validating in the wrapper the task calls',
      md: `A common design puts the argument checks in the convenient library function that tasks link against (\`queue_send()\` in the application's own address range) and lets the privileged handler trust what arrives.

The trouble is that compromised code doesn't call your wrapper. It executes the SVC instruction directly, with registers of its choosing. So every check that protects the kernel has to run on the privileged side of the exception, on values the unprivileged side can no longer change.`,
    },
    `## Stacks: detecting an overflow and guarding against it

Each task has its own stack, and you choose its size when you create the task. What happens if the task uses more than that? It can happen through deep call chains, a large local array, or the exception frame that the core pushes when an interrupt arrives at the deepest point. The stack pointer moves past the end of the buffer, and the task writes over whatever the linker or the heap placed next to it.

In an unprotected system that neighbour may be another task's stack or a kernel structure, and the failure appears later, somewhere else. That's the robustness problem. The security problem is that an input which controls recursion depth, or the size of a variable-length local array, gives an adversary a write outside the task's own data.

There are three levels of defence. The thing to compare is *when* each one notices.

| Method | How it works | What it misses |
|---|---|---|
| **High-water mark** | The stack is filled with a known pattern at creation; a debug call reports how much was never overwritten (\`uxTaskGetStackHighWaterMark()\` in FreeRTOS, which you used in the RTOS lab) | It's a measurement for sizing during development. It detects nothing at run time |
| **Software check at the context switch** | The kernel inspects the outgoing task's stack pointer, or the pattern in the last bytes of its stack, and calls a hook (\`configCHECK_FOR_STACK_OVERFLOW\` and \`vApplicationStackOverflowHook()\` in FreeRTOS; Zephyr has a comparable stack sentinel option) | It runs *after* the overflow. The damage is done, the system may crash before the next switch, and a write that jumps over the checked bytes isn't seen |
| **Hardware guard** | A [[Guard region]] with no access rights sits at the stack limit, or the core compares the stack pointer with a limit register on every change (ARMv8-M stack limit registers, where the core has them) | Very little: the first access beyond the limit faults before memory is corrupted. A single large jump past a small guard region can still land beyond it |

With an MPU port and per-task regions you get the hardware behaviour almost for free, because memory below the task's stack isn't in its map. FreeRTOS's own documentation describes the software check as a development aid, and you should treat it that way. Zephyr selects hardware stack protection through its configuration system (see \`CONFIG_HW_STACK_PROTECTION\` in its documentation).

Whichever method detects the overflow, you still have to decide what the handler does. In a release build the safe reaction is to record the task and the faulting address in a few bytes of non-volatile or retained memory, then reset. Do not try to continue: the task's state is unknown.`,
    {
      t: 'predict',
      q: 'A task has a 512-byte stack. A function called near the bottom of the stack declares a 600-byte local array and writes only to the first 16 bytes of it (the lowest addresses), then returns. The system uses the software check that inspects the last 20 bytes of the stack for the fill pattern at each context switch. No context switch happens while the function runs. What does the check report?',
      choices: [
        {
          t: 'Nothing: the write landed beyond the stack, and the pattern bytes were skipped',
          ok: true,
          why: "Declaring the array only moves the stack pointer. The bytes that were written are far below the stack's end, in a neighbour's memory. So the pattern at the stack limit is intact, and the stack pointer is back in range by the time the kernel looks.",
        },
        {
          t: 'An overflow, because the stack pointer went below the stack limit while the function ran',
          why: 'The kernel only examines the stack when it switches the task out. If the stack pointer went out of range and came back before then, it leaves no trace for the kernel to see.',
        },
        {
          t: 'An overflow, because any write below the stack limit destroys the fill pattern',
          why: 'A write only changes the pattern if it touches the particular bytes being checked. A large local array can step over those bytes entirely.',
        },
        {
          t: 'Nothing, and nothing was harmed, because the array was never fully used',
          why: 'Sixteen bytes were written to memory that belongs to something else. The unused parts of the array are harmless, but the used part is the corruption.',
        },
      ],
      reveal:
        "This is the gap between detecting an overflow and preventing one. Notice that a narrow guard region directly below the stack would have been stepped over as well, because the write landed some 600 bytes down. Two mechanisms do catch it. The first is a per-task memory map in which nothing outside the task's own stack and data is accessible, so the write faults wherever it lands. The second is a stack limit register (on cores that have one), which faults when the stack pointer itself is moved below the limit.",
    },
    `## Worked example: partitioning the field node

Let's partition the field node from the start of the lesson. Assume a Cortex-M4 whose MPU has eight regions, and an RTOS port that leaves each task three regions of its own in addition to its stack. Check your own port for this number, because it's the constraint you design to. ${SCOPE}

**Step 1: list the assets and who needs them.** You can't decide who gets access until you know what there is to protect.

| Asset | Needed by | Why |
|---|---|---|
| Device key (a flash page, plus a working copy in RAM) | crypto | to MAC reports and verify commands |
| Sensor bus (I2C peripheral) | sensor | to read samples |
| Radio UART | comms | to send and receive frames |
| Flash controller, clock and watchdog configuration | nobody at run time | changed only at start-up or by an update service |
| Kernel objects (queues, TCBs) | kernel | tasks use them only through system calls |

**Step 2: rank the tasks by exposure.** Which task is an adversary most likely to get into? The comms task parses bytes from outside the device, so it's the most likely to be compromised. The sensor task parses data from a bus that an adversary with physical access could drive (the bus lessons in Protocols). The crypto task receives only fixed-size messages from the other two.

**Step 3: decide the data flows.** Tasks exchange data by value through queues. There are four flows:

- sensor to crypto (a sample record);
- crypto to comms (a report with its MAC);
- comms to crypto (a received command and its tag);
- crypto to sensor (a verified command such as "change the sampling period").

Because queues copy, no two tasks need to share memory.

**Step 4: write the access matrix.** Now put the first three steps together: one row per memory region, one column per domain.

| Memory region | sensor | comms | crypto | privileged (kernel, start-up, fault handlers) |
|---|---|---|---|---|
| Application code in flash | read, execute | read, execute | read, execute | read, execute |
| Key storage page in flash | none | none | read | read |
| Kernel data | none | none | none | read/write |
| Sensor task data and stack | read/write | none | none | read/write |
| Comms task data and stack | none | read/write | none | read/write |
| Crypto task data and stack | none | none | read/write | read/write |
| I2C peripheral | read/write | none | none | read/write |
| Radio UART | none | read/write | none | read/write |
| Hardware crypto accelerator and random number generator | none | none | read/write | read/write |
| Flash controller, clocks, watchdog | none | none | none | read/write |

**Step 5: check the budget.** Count the per-task regions each task needs. The crypto task needs its data, the key page and the accelerator. That's three per-task regions, exactly the budget. The comms and sensor tasks need two each.

What if a task needed five? You'd have three options: merge regions (but placing two peripherals in one region exposes everything between them), move a function into another task, or put the access behind a system call.

**Step 6: read off what a compromise buys.** With this matrix a compromised comms task can't read the key, can't write flash and can't touch the sensor bus. It can still send arbitrary frames, and it can put arbitrary messages on the comms to crypto queue.`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Should the crypto task be privileged?',
      md: `A common instinct is to make the task that holds the key privileged "because it is the trusted one". But privilege is permission to bypass the MPU, and it says nothing about trust. A privileged crypto task with a bug in its message handling exposes the kernel, the flash controller and every other task.

Keep it unprivileged with *exclusive* access to the key region, and it has exactly what its job needs. The same reasoning applies to drivers: a driver task that needs one peripheral gets one peripheral region, and stays unprivileged.

Reserve privileged execution for the kernel, the fault handlers and a small service that performs operations no task should hold directly, such as flash writes during an update.

Isolation does have a cost: more regions to budget, system-call overhead on each kernel service, and linker-script work. On a product whose only assets are public sensor readings, that cost may not be justified. On one holding a key shared with a fleet, it is.`,
    },
    `### The interface is now the attack surface

Look again at where step 6 leaves us. The compromised comms task can still *ask the crypto task for things*. If the crypto task will MAC any bytes placed on its queue, the adversary doesn't need the key, because it has a signing service.

So you have to design the messages as well as the memory:

- the crypto task accepts fixed-size, typed records and validates every field, exactly as the kernel validates system-call arguments;
- it MACs only report structures that came from the sensor queue, and only verifies (never generates) tags for data arriving from the comms queue;
- queue permissions are part of the design: the comms task may send to the command queue and receive from the report queue, and nothing else.

Isolation moves the boundary from "everywhere" to a few queues and system calls. Those remaining interfaces are where your review effort goes.

## Secure configuration: build less kernel

A kernel feature that's compiled in is reachable by a compromised task, and it's code that may contain defects. So a release configuration should be a deliberate reduction of the development one. Here are five places to cut or tighten.

- **Remove unused kernel features.** FreeRTOS selects API functions and subsystems with \`INCLUDE_...\` and \`configUSE_...\` settings in \`FreeRTOSConfig.h\`. Zephyr uses Kconfig. If no task is ever deleted, don't build task deletion. If you use the run-time statistics and trace facilities only on the bench, leave them out of the release.
- **Remove the shell and debug commands.** A command interpreter on a UART that can read memory, list tasks or call functions is a debugger without authentication. The *Insecure bootloaders, update paths and exposed debug interfaces* lesson covered the hardware side, and the kernel side is the same decision. Zephyr's shell and FreeRTOS command-line add-ons belong in development builds only, or behind real authentication if field service needs them.
- **Decide what assertions do.** \`configASSERT()\` and its equivalents are valuable, because they stop the system when an invariant breaks. The risk is in what they *emit*. An assertion that prints the file name, line number and expression on a console tells an observer which check failed, and it hands a reverse engineer a map of the source tree. Even without a console, the strings are visible in the image (the firmware analysis lessons in Debugging). In release builds keep the check, make the reaction "record a short code and reset", and compile the text out.
- **Initialise and lock.** Set the MPU up before the first task runs. Keep the default memory map privileged-only, so that anything you forgot is inaccessible to tasks. And enable any option your kernel offers to restrict where system calls may originate.
- **Use the vendor's checklist.** Zephyr documents a hardening tool that compares your configuration with recommended values, and FreeRTOS documents the MPU-port constants. Start from those documents and record each deviation with its reason.

## Detecting violations and verifying the design

A protection fault is a detection signal, so use it as one. On ARMv7-M the memory-management fault status and address registers tell you which address was touched and whether it was a read, write or instruction fetch. On ARMv6-M the violation arrives as a HardFault with less detail.

Have the handler store the task identity and address before resetting, and report the count through your telemetry. A device in the field that takes repeated protection faults in the comms task is either hitting a bug or being probed, and you want to know about both.

How do you check that the isolation does what the matrix says? Test the *negative* cases, the things that are supposed to fail, in a dedicated test build on your own board or an emulator:

1. From each unprivileged task, read and write one address in every region the matrix says is forbidden. Each access must fault, and the fault record must name the right task.
2. From an unprivileged task, attempt to write an MPU register and to mask interrupts through the system registers. Both must fail.
3. Call every system call with an unissued handle, another task's handle, a pointer into kernel memory, a pointer to the last valid byte with a length of 2, a zero length and the maximum length. Each must return an error and change nothing.
4. Overflow each stack deliberately (a recursive test function) and confirm the reaction is a recorded fault and a reset.
5. Inspect the release image: no shell, no assertion strings, no trace facility symbols.`,
    {
      t: 'check',
      questions: [
        {
          q: 'In negative test 1, the comms task reads one word from the crypto task\'s stack in your test build. No fault is recorded, and the read returns data. What should you conclude?',
          kind: 'security',
          choices: [
            {
              t: 'The real map differs from the matrix; stop and find why',
              ok: true,
              why: 'The matrix gives comms no access to the crypto stack, so the read should have faulted. Something grants it: a per-task region that was not reloaded, a larger region that overlaps, or a default map open to unprivileged code. That has to be found before release.',
            },
            {
              t: 'Reads are harmless, so only the write half of the test matters',
              why: 'Reading the crypto task\'s memory is exactly how the key would leak. The matrix forbids reads as well as writes, and the test checks both for that reason.',
            },
            {
              t: 'The MPU checks only instruction fetches, so the test itself is wrong',
              why: 'An MPU checks data reads and writes against each region\'s access rights, as well as instruction fetches. A forbidden read is supposed to fault.',
            },
            {
              t: 'The fault handler must have reset the board before it could log',
              why: 'The read returned data and the task carried on running. A fault followed by a reset would not look like that.',
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Trimming the release configuration without losing a working product',
      md: `Each item in the secure-configuration list removes something, and removing the wrong thing breaks the product in ways that only show later: a task that called a kernel function you compiled out, or the console that was your only recovery path on the bench.

So build the development and release configurations from the same source, change one setting at a time, and run the product's full functional test on the release configuration, not only on the development one. Before you remove a console or shell, make sure the update path and a debug-probe connection on your development unit still let you put a known-good image back. Run the negative tests in a dedicated test build on your own board or an emulator, never on a unit in service.`,
    },
    {
      t: 'worked',
      title: 'A protection fault on the first isolated build',
      problem: `You build the field node with the MPU port and the access matrix from the worked example, and flash it to your development board. The development fault handler records the fault and halts (it does not reset). Within seconds of boot it stops with this record:

- task: **sensor**
- access: **data write**
- address: inside \`log_buf\`, a global array that all three tasks write their debug lines into

The crypto task already uses all **3** of its per-task regions, and the sensor and comms tasks use **2** each. Find the cause and stage a fix that you can back out.`,
      steps: [
        {
          ask: 'Is this a bug in the MPU set-up, or the MPU doing its job?',
          md: 'Look up the address in the linker map file: it belongs to `log_buf`, which sits in ordinary RAM outside every task\'s regions. The default memory map is privileged-only, so an unprivileged write there faults. The MPU is enforcing exactly the matrix you wrote. The design missed a data flow: every task writes to one shared buffer.',
        },
        {
          ask: 'Three quick fixes come to mind: set `portPRIVILEGE_BIT` on the sensor task, give every task a region over `log_buf`, or send log lines through a queue. Which survives review?',
          md: 'Setting the privilege bit makes the fault go away by switching the MPU off for that task, and the sensor task (which parses data from a bus) then has the whole device. A shared region would cost every task one more region: sensor and comms would reach 3, but crypto is already at 3 and has no slot left. It would also let a compromised comms task overwrite what the other tasks log. A queue copies each line by value into the kernel and costs no region at all, so it fits the matrix unchanged.',
        },
        {
          ask: 'How do you make the change so that you can back out of it?',
          md: 'Change only the logging path: tasks send fixed-size log records to a queue, and one task (or the kernel side) owns the buffer. Keep the last known-good image and confirm that you can still flash it through the debug probe before you load the new one. The halting fault handler stays in the development build, so a remaining fault shows up as a record rather than as a reset loop.',
        },
        {
          ask: 'What tells you the fix is complete?',
          md: 'Two things, and you need both. The normal workload runs for a soak period with zero recorded faults, which shows the legitimate paths work. Then the negative tests from the lesson still fault where the matrix says they must, which shows the fix did not widen anything. Only after both do you switch the release fault reaction to "record and reset".',
        },
      ],
      takeaway:
        'A fault on the first isolated build usually means the design missed a data flow, and the fix is to route that flow through a queue or a system call, never to widen privilege. Change one thing, keep a known-good image you can restore, and verify both the positive and the negative cases before release.',
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Turning isolation on without a reset loop',
      md: `In a release build the safe reaction to a protection fault is "record and reset". That same reaction turns a missed data flow into a device that faults, resets and faults again on every boot, possibly before it ever reaches the code that would accept an update.

So turn isolation on in stages. Start on a development board with a debug probe attached and a fault handler that records and halts. Run the full workload and the negative tests there. Keep a known-good image and check that you can restore it before each new build. Only switch to "record and reset" once the soak run is clean, and roll a change like this out to a few of your own units before the rest.`,
    },
    {
      t: 'exercise',
      prompt: `The comms task needs 2600 bytes of private data (frame buffers and parser state). The MPU is an ARMv7-M one, where a region's size must be a power of two and its base address a multiple of its size. What is the smallest region size, in bytes, that covers the task's data with a single region?`,
      hints: [
        'Start by writing down the powers of two around the requirement: 1024, 2048, 4096, 8192.',
        'The region has to be at least as large as the data. Which is the first power of two that is not smaller than 2600?',
        'Once you have the size, think about the bytes of that region the data does not fill. What else might the linker put there if you do not stop it?',
      ],
      answer: { type: 'number', value: 4096, tol: 0, unit: 'bytes' },
      solution: `**4096 bytes.** 2048 is too small to hold 2600 bytes, and the next power of two is 4096. The base address must then be a multiple of 4096, so the linker script needs a dedicated, aligned output section for this task's data.

Two consequences follow from that choice.

First, the data fills 2600 of the 4096 bytes, so 1496 bytes of the region are slack. If the linker is allowed to place unrelated variables there, the comms task can read and write them. So pad the section to the full region size, or fill it only with comms data.

Second, alignment wastes address space between sections, and with several tasks this adds up on a small part. There are ways to recover most of it: ARMv7-M subregions can trim a region in eighths, and ARMv8-M MPUs describe regions by base and limit address with a finer granularity. Check which architecture your core implements before you do the layout.`,
    },
    {
      t: 'worked',
      title: 'Fitting the sensor task into its regions',
      problem: `The sensor task needs **700 bytes** of private data and a stack of **384 words**. On this 32-bit port each stack word is **4 bytes**. The MPU is ARMv7-M, so each region is a power of two in size and its base is a multiple of that size. The port gives each task its stack region plus **3** per-task regions, and the sensor task also needs the I2C peripheral. The linker script is free to place the task's sections anywhere in RAM from \`0x20003000\` upwards. Plan the stack and data regions.`,
      steps: [
        {
          ask: 'How many bytes does the stack need, and which region size holds it?',
          md: '384 words × 4 bytes = 1536 bytes. 1024 is too small, so the stack region is the next power of two: **2048 bytes**.',
        },
        {
          ask: 'The region is 2048 bytes whatever you do. What should happen to the 2048 - 1536 = 512 bytes it adds?',
          md: 'Give them to the stack: declare it as 2048 ÷ 4 = **512 words**. The extra memory becomes headroom for the task, instead of slack that the linker might fill with some other variable the task could then reach.',
        },
        {
          ask: 'Which region size holds the data, and how much of it is slack?',
          md: '700 bytes needs a **1024-byte** region, leaving 1024 - 700 = **324 bytes** of slack. Pad the output section to the full 1024 bytes so nothing unrelated lands there.',
        },
        {
          ask: 'Which goes lower in memory, the stack or the data, and are the bases valid?',
          md: 'The stack grows downwards, so whatever sits directly below it is what an overflow hits. Put the **stack lower**: \`0x20003000\` to \`0x200037FF\`, then the data at \`0x20003800\` to \`0x20003BFF\`. \`0x20003000\` is a multiple of 2048 and \`0x20003800\` a multiple of 1024 (both remainders are 0), so both bases are valid. An overflow now runs below \`0x20003000\`, outside the task\'s map, and faults. With the data below the stack, the overflow would have overwritten the task\'s own data with no fault at all.',
        },
        {
          ask: 'Does the plan fit the budget, and how do you confirm it on the board?',
          md: 'Per-task regions: data and I2C, so **2 of 3**, with one spare. Confirm in a test build on your own board: the deliberate stack overflow test from the lesson must produce a recorded fault, and the normal workload must run without one.',
        },
      ],
      takeaway:
        'Round each region up to a power of two, give any rounding of the stack to the stack itself, pad data sections, and place each stack so that the memory below it is outside the task\'s map. Then prove the layout with the overflow test before you trust it.',
    },
    {
      t: 'exercise',
      prompt: `Review this system-call handler from a privileged kernel service. The caller is an unprivileged task. Find every way a hostile task could use it to read or write memory it has no right to, and state the check that closes each.`,
      code: ADC_SYSCALL,
      hints: [
        'Take the three parameters one at a time. Which of them is used to form an address?',
        'Work out `n * sizeof(uint16_t)` when `n` is 0x80000001 and the arithmetic is 32 bits wide. What value does the limit check see?',
        'The loop writes through `out` with kernel privilege. Whose permissions should decide whether that write is allowed?',
        'Now think about the caller. Is every task entitled to every ADC channel?',
      ],
      solution: `There are four ways in. Take the parameters in the order the handler uses them.

1. **Unchecked index.** \`channel\` selects an element of \`adc_table\` with no range check. A large value makes \`ch\` point at arbitrary kernel memory, which the driver then treats as a channel structure. Check \`channel < ADC_CHANNELS\` first.
2. **Wrapping size calculation.** With 32-bit arithmetic, \`n = 0x80000001\` gives \`bytes = 2\`, because the multiplication by two wraps. That passes the limit, while the loop runs about two thousand million times. The fix is to bound the count itself: reject the call when \`n == 0 || n > ADC_MAX_BYTES / sizeof(uint16_t)\`.
3. **Confused deputy on \`out\`.** The kernel writes samples wherever the task points: a TCB, another task's stack, the key's working copy. Before the loop, confirm that the whole range \`out .. out + n * 2\` lies in memory the *calling task* may write, using a subtraction-based check like \`task_may_access()\` in the worked example. Better still, sample into a kernel buffer and copy out once after the check.
4. **Missing authorisation.** Nothing ties the channel to the caller. If one channel measures a tamper sensor or a battery that only one task should see, record per-channel permissions and check them.

There's a fifth observation worth putting in the review. The function returns the same \`-1\` for every failure, and nothing is logged. A count of rejected system calls per task is cheap to keep, and it's evidence that a task is misbehaving.`,
    },
    `## Harder application: adding an update task and a service console

Now it's your turn to extend the design. Two new requirements are added to the field node.

1. **Over-the-air update.** A new task must receive an image in chunks from the comms task, write it to the inactive flash slot and request a reboot. The *Secure firmware updates and anti-rollback* lesson covers how the bootloader verifies the image.
2. **Field service console.** Technicians want a UART command that prints task states and lets them read back configuration values on site.

For each requirement, work through the same decisions we made in the worked example:

- which domain the new code runs in;
- which regions and kernel objects it gets;
- whether any privileged service must be added, and what that service validates;
- how the access matrix changes;
- what the compromise of the comms task buys the adversary after the change.

Two questions need an explicit answer from you.

The update task needs flash writes, which the matrix reserved for privileged code. Does the task become privileged, or does it call a privileged service that only writes inside the inactive slot?

The console wants to list tasks. Which kernel feature does that re-enable in the release build, and what authentication (the *Authentication weaknesses and bypasses* lesson) stands in front of it?

There's no single right answer. A good one states the remaining risk explicitly.`,
    {
      t: 'refs',
      items: [
        {
          title: 'FreeRTOS documentation: memory protection unit (MPU) support and stack overflow detection',
          url: 'https://www.freertos.org/Documentation/',
          note: 'xTaskCreateRestricted, TaskParameters_t, portPRIVILEGE_BIT, configCHECK_FOR_STACK_OVERFLOW.',
        },
        {
          title: 'FreeRTOS-Kernel source: include/mpu_wrappers.h, include/task.h, portable/ MPU ports',
          url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel',
          note: 'Check the region flags and configuration constants for your port and kernel version here.',
        },
        {
          title: 'Zephyr documentation: User Mode',
          url: 'https://docs.zephyrproject.org/latest/kernel/usermode/index.html',
          note: 'Kernel object permissions, system-call verification functions, memory domains, stack protection options.',
        },
        {
          title: 'Zephyr documentation: Security',
          url: 'https://docs.zephyrproject.org/latest/security/index.html',
          note: 'Includes the hardening tool.',
        },
        {
          title: 'Arm developer documentation: ARMv7-M and ARMv8-M Architecture Reference Manuals',
          url: 'https://developer.arm.com/documentation',
          note: 'Privileged and unprivileged execution, SVC, MPU region rules, fault status registers, stack limit registers.',
        },
        {
          title: 'CWE-250: Execution with Unnecessary Privileges',
          url: 'https://cwe.mitre.org/data/definitions/250.html',
        },
        {
          title: 'CWE-129: Improper Validation of Array Index',
          url: 'https://cwe.mitre.org/data/definitions/129.html',
        },
      ],
    },
  ],
  quiz: [
    {
      q: "A firmware uses the ordinary (non-MPU) port of an RTOS. A bug gives an adversary control of the lowest-priority logging task. Why is the device key in another task's static data exposed?",
      kind: 'arch',
      choices: [
        {
          t: "All tasks share one address space, and nothing checks a pointer's target",
          ok: true,
          why: 'In a build like this, tasks are separate only as far as the scheduler is concerned. There is a single shared memory map, and any code can read any address in it.',
        },
        {
          t: "The scheduler copies each task's data into a common area at every context switch, so all data is visible there",
          why: 'A context switch saves and restores processor registers, and that is all it moves. Task data stays where the linker placed it and is not copied anywhere.',
        },
        {
          t: 'Low-priority tasks are granted wider memory access than high-priority ones, because they run in the idle time',
          why: 'Priority decides which ready task gets the processor. It has nothing to do with which memory a task may reach.',
        },
        {
          t: 'The key is stored in a queue, and queues are readable by every task that holds the queue handle',
          why: 'The scenario puts the key in static data, so queues do not come into it. The exposure comes from the absence of any memory access control.',
        },
      ],
    },
    {
      q: 'In an MPU-backed RTOS, what must the context-switch code do in addition to saving and restoring registers?',
      kind: 'arch',
      choices: [
        {
          t: "Load the incoming task's memory regions into the MPU",
          ok: true,
          why: "The set of accessible regions is part of each task's context, like its registers. If the kernel did not reload it, the new task would run with the previous task's memory map.",
        },
        {
          t: "Erase the outgoing task's stack so that the next task cannot read stale data from it",
          why: 'The outgoing task needs its stack again when it resumes, so the stack has to survive. What keeps the other task away from it is access permissions, and erasing plays no part.',
        },
        {
          t: 'Switch the processor to privileged mode for the incoming task, because the MPU registers are privileged',
          why: 'The handler itself already runs privileged, so it can write those registers. Application tasks are returned to unprivileged execution so that they cannot alter the MPU.',
        },
        {
          t: 'Disable the MPU while the task runs and enable it again inside the kernel, because tasks need speed',
          why: 'Protection has to be active exactly while untrusted task code is executing. And there is no speed to gain, because the MPU check adds no instructions to the task.',
        },
      ],
    },
    {
      q: 'A privileged system-call handler receives `(handle, ptr, len)` from an unprivileged task and must copy `len` bytes from `ptr`. Which check correctly decides whether the range is acceptable, given a region `[base, base + size)` the task may read?',
      kind: 'code',
      choices: [
        {
          t: '`ptr >= base && ptr - base < size && len <= size - (ptr - base)`',
          ok: true,
          why: 'Each comparison uses a subtraction that cannot go below zero once the test before it has passed. So no value wraps, and the three tests together prove that the whole range lies inside the region.',
        },
        {
          t: '`ptr >= base && ptr + len <= base + size`, because both ends of the range are then inside the region',
          why: 'Try a very large `len`. The sum `ptr + len` wraps around to a small number, and the test passes for a range that covers most of memory.',
        },
        {
          t: '`ptr != NULL && len != 0`, because the MPU will fault if the kernel touches a forbidden address',
          why: "The handler runs privileged, and privileged code may access memory the task cannot. The MPU does not apply the caller's restrictions to the kernel, so no fault arrives to save you.",
        },
        {
          t: '`ptr >= base && ptr < base + size`, because a start address inside the region means the buffer belongs to the task',
          why: 'This looks only at the first byte. A buffer that starts on the last byte of the region and runs a kilobyte beyond it still passes.',
        },
      ],
    },
    {
      q: "Why is it wrong to place a system call's argument validation in the library function that application tasks call to make the request?",
      kind: 'security',
      choices: [
        {
          t: 'Compromised code can enter the kernel directly and skip that function',
          ok: true,
          why: "The library function runs unprivileged, in the task's own domain. An adversary who controls the task can execute the trap instruction with any register values, so the only checks that count are the ones on the privileged side.",
        },
        {
          t: 'Library functions are compiled without optimisation, so the checks would make every call too slow for real-time use',
          why: 'Optimisation level is a build choice, and it has nothing to do with where code is placed. The problem with this design is about who can get around the check. Speed does not come into it.',
        },
        {
          t: 'The checks would run twice, once in the library and once in the kernel, and the two results could disagree',
          why: "A duplicate check on the caller's side is harmless, and it can report errors earlier. The problem only arises when the kernel side relies on it.",
        },
        {
          t: 'Unprivileged code is not permitted to read its own argument values once they have been placed in registers',
          why: 'A task can always read its own registers and memory, so nothing stops the library from checking. What the library cannot do is make the check binding on the caller.',
        },
      ],
    },
    {
      q: "A team enables the kernel's software stack check, which inspects the end of each stack at context switches, and concludes that stack overflows can no longer corrupt memory. What is wrong with the conclusion?",
      kind: 'concept',
      choices: [
        {
          t: 'The check runs after the write, and can miss writes that skip the checked bytes',
          ok: true,
          why: 'At best the check detects the overflow at the next context switch. By then memory beyond the stack has already been modified. And a large local array can pass over the bytes the kernel looks at, so the check may see nothing at all.',
        },
        {
          t: 'The check applies only to the idle task, because application tasks have stacks allocated by the application',
          why: 'The kernel knows the bounds of every task stack it schedules, wherever the stack came from. It checks whichever task is being switched out.',
        },
        {
          t: 'Stack overflows do not corrupt memory on Cortex-M, because the stack grows towards address zero where nothing is stored',
          why: 'A full descending stack does grow towards lower addresses, but it does not have to reach zero to do harm. Whatever the linker placed just below the stack buffer is what gets overwritten.',
        },
        {
          t: 'The check works only while a debugger is attached, because it relies on hardware breakpoints at the stack limit',
          why: 'The software method is ordinary kernel code that compares the stack pointer or a fill pattern. It needs no debug hardware.',
        },
      ],
    },
    {
      q: 'In the field-node design, the comms task is unprivileged and has access only to its own data and the radio UART. It is compromised. Which statement describes the remaining risk most accurately?',
      kind: 'security',
      choices: [
        {
          t: 'It can still misuse every queue and system call the comms task is permitted',
          ok: true,
          why: 'Isolation takes away access the task never needed, but the interfaces it legitimately uses are still there. So those interfaces have to validate what they receive and limit what they will do for this caller.',
        },
        {
          t: 'There is none, because the MPU prevents the compromised task from executing any further instructions',
          why: "The MPU only restricts which memory can be accessed. Code inside the task's permitted regions carries on running normally.",
        },
        {
          t: "It can read the device key, because the crypto task's reply messages pass through kernel memory that all tasks share",
          why: "Kernel memory is privileged-only in this design, and the replies contain MACs, never the key itself. The key region is absent from the comms task's map.",
        },
        {
          t: "It can reprogram the MPU to add the key region, since it runs in thread mode like the kernel's own tasks",
          why: 'The comms task runs in unprivileged thread mode, and unprivileged code cannot write MPU registers. That restriction is what makes the per-task map enforceable.',
        },
      ],
    },
    {
      q: 'Which release-build decision about assertions keeps their safety value while removing the information they give an observer?',
      kind: 'concept',
      choices: [
        {
          t: 'Keep the checks; on failure store a short code and reset, with no text output',
          ok: true,
          why: 'The invariant is still enforced, and you can still diagnose the failure from the stored code. What is gone is the file names, line numbers and expressions, which are now absent from both the console and the image.',
        },
        {
          t: 'Compile all assertions out, because a release build has been tested and can no longer violate its invariants',
          why: "Testing only shows that the invariants held for the inputs you tried. An adversary's inputs are exactly the ones you did not try, and when an invariant breaks silently the system carries on with corrupt state.",
        },
        {
          t: 'Keep the full messages but lower the UART baud rate, so that casual observers cannot read the console',
          why: 'A logic analyser recovers any baud rate in moments. And whatever the baud rate, the message strings are still readable in the firmware image.',
        },
        {
          t: 'Print the messages only when a hidden command enables them, so that field engineers can still see the details',
          why: 'A hidden enabling command is an undocumented debug feature in the release image. The strings are also still there for anyone who extracts the image.',
        },
      ],
    },
  ],
} satisfies Lesson;
export const TESTED = { SYSCALL_CHECK };
