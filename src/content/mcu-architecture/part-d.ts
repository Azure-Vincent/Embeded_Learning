// Microcontroller architecture, part D: stack/heap/static memory and endianness, Arm Cortex-M, RISC-V.
import type { Lesson } from '../../core/types.ts';

const R = String.raw;

export default [
  // ───────────────────────────────────────────────────────────────── 12
  {
    id: 'mcu-stack-heap-endian',
    title: 'Stack, heap, static memory and byte order',
    minutes: 55,
    summary:
      'The three ways your firmware uses RAM, how each one fails on a chip with no memory protection, and the order in which the bytes of a multi-byte value are laid out in memory.',
    skills: ['mcu-sk-stack', 'mcu-sk-endian'],
    blocks: [
      `## Why RAM use has to be planned

Firmware uses RAM in three ways: static variables, the stack and the heap. The last lesson showed where the
linker puts them. This one is about what happens when they collide.

On a PC, a program that writes outside its own memory is stopped by the operating system with a segmentation
fault. A microcontroller normally has no memory protection between the three kinds of storage. So when one of
them grows or is written past its bounds, it overwrites another, and nothing stops it.

Here's the kind of bug that produces. A device runs for eleven days and then reports a configuration value of
1,953,719,668 instead of 100, although no code writes that variable after start-up. Print the number as bytes and
you get \`'t' 'e' 's' 't'\`. Something else wrote text over it.

This lesson covers how each kind of storage fails. It then covers a related topic you need for reading memory at
all: the order in which the bytes of a multi-byte value are laid out.`,

      `## Three kinds of storage

Start with a side-by-side comparison. The rows that matter most are the last three: how well you know the size,
what an allocation costs, and how each kind typically fails.

| | Static | Stack | Heap |
|---|---|---|---|
| What | Globals and \`static\` variables (\`.data\`, \`.bss\`) | Function locals, saved registers, return addresses | Blocks from \`malloc\` |
| Lifetime | Whole program | Until the function returns | Until \`free\` |
| Address decided | At link time | At run time, by the stack pointer | At run time, by the allocator |
| Size known | Exactly, from the map file | Only by analysis or measurement | Depends on run-time behaviour |
| Cost of allocation | None | One subtract from SP | A search through allocator data structures |
| Typical failure | Link error (region full) | Overflow into other memory | Exhaustion, fragmentation, use-after-free |

### The stack

Each function call creates a **stack frame**: a block of stack that holds the saved return address, any
callee-saved registers the function uses, and its local variables. Entering the function moves the stack pointer
down by the frame size. Returning moves it back.

On Arm Cortex-M, and by convention on RISC-V, the stack is **full descending**. "Descending" means it grows
toward lower addresses. "Full" means SP points at the last item pushed.

How much stack do you need? The worst case is the deepest chain of calls, plus the frames of every interrupt
that can nest on top of it at that moment. Interrupts count because in bare-metal firmware, interrupt handlers
use the same stack as the code they interrupt.

(The detail on Cortex-M: the hardware pushes the saved registers onto whichever stack the interrupted code was
using, and the handler itself always runs on the main stack. Without an RTOS those are the same stack.)`,

      {
        t: 'check',
        questions: [
          {
            q: 'Static analysis gives a deepest call chain of 600 bytes. Two interrupts can nest on top of it: handler A needs 120 bytes for its own frame and handler B needs 80, and each entry also pushes a 32-byte hardware frame. What is the worst-case stack depth?',
            kind: 'arch',
            choices: [
              {
                t: '864 bytes',
                ok: true,
                why: '600 for the chain, plus 120 + 32 for A, plus 80 + 32 for B, which can preempt A: 600 + 152 + 112 = 864.',
              },
              {
                t: '600 bytes',
                why: 'This counts the call chain alone. Handlers run on the same stack, so their frames sit on top of the deepest call.',
              },
              {
                t: '752 bytes',
                why: 'This adds one handler. If the two can nest, the second one stacks on top of the first.',
              },
              {
                t: '800 bytes',
                why: "This adds both handlers' own frames but leaves out the registers the hardware pushes on each entry.",
              },
            ],
          },
        ],
      },

      {
        t: 'ascii',
        caption:
          'A common RAM layout. Static data sits at the bottom, the heap grows up from there, and the stack grows down from the top.',
        text: R`  high addresses
  0x2002_0000  ┌──────────────────────┐ ◄─ initial SP (top of RAM, MAX78000 example)
               │ stack                │   grows DOWN on each call / interrupt
               │   │                  │
               │   ▼                  │
               │ ........free........ │   nothing here stops the two from meeting
               │   ▲                  │
               │   │                  │
               │ heap                 │   grows UP as malloc needs more
               ├──────────────────────┤ ◄─ _ebss / heap start
               │ .bss  (zeroed)       │
               ├──────────────────────┤
               │ .data (copied)       │
  0x2000_0000  └──────────────────────┘
  low addresses`,
      },

      {
        t: 'widget',
        name: 'stack-heap',
        props: { program: 'nested' },
        title: 'Frames appear and disappear',
        caption:
          'Step through the calls and watch the frames come and go. For each frame, point to the return address and to the locals.',
      },

      `### Stack overflow without an MMU

Look again at the layout diagram: nothing separates the stack from what's below it. So what happens when the
stack needs more room than was reserved?

A desktop OS puts an unmapped *guard page* below each stack. An overflow touches it and the process is killed at
once. A microcontroller has no MMU and, unless you configure a protection unit, no guard.

So when the stack pointer moves below the space reserved for the stack, pushes continue to succeed. They are
ordinary stores to ordinary RAM, which happens to contain the heap or \`.bss\`. The symptoms appear later and
somewhere else:

- a global variable changes "by itself" (the stack wrote over it), or
- a function returns to a garbage address (the stack and a global now share the same bytes, so a write to that global overwrote the return address saved on the stack), or
- on layouts where the stack is at the *bottom* of RAM, the overflow runs off the start of RAM and faults
  immediately. That is why some linker scripts deliberately put the stack first: a crash at the moment of
  overflow is far better than silent corruption.

The usual causes are large local arrays, recursion, and \`printf\`-family functions (hundreds of bytes of frame).

### An overflow, address by address

Let's follow one overflow with real addresses. The layout is invented but typical: a 32 KB part with SRAM linked
at \`0x2020_0000\` (the view of its RAM that TI's MSPM0L2228 linker file uses).

The linker reserves the top 256 bytes for the stack (\`0x2020_7F00\` to \`0x2020_7FFF\`, initial SP
\`0x2020_8000\`). The last variable in \`.bss\` is a \`uint32_t baud_rate\` holding 115200 (\`0x0001_C200\`), and it
sits directly below the stack at \`0x2020_7EFC\`.

Now three functions call each other, and each one moves SP down by its frame size:

\`\`\`
                                           SP after        lowest address written
 reset                                     0x2020_8000     -
 main()            frame  16 bytes         0x2020_7FF0     0x2020_7FF0
 handle_command()  frame  48 bytes         0x2020_7FC0     0x2020_7FC0
 format_reply()    frame 200 bytes         0x2020_7EF8     0x2020_7EF8   <- below 0x2020_7F00
   (a char line[180] local plus saved registers)
\`\`\`

The first two frames fit. The third doesn't: \`format_reply\` has moved SP 8 bytes below the reserved region.

There's no fault, because \`0x2020_7EF8\` to \`0x2020_7EFF\` is ordinary RAM. Those 8 bytes are now two things at
once: "the bottom of \`format_reply\`'s frame" and "\`baud_rate\` and its neighbour". When the function stores a
saved register or a piece of \`line\` there, \`baud_rate\` changes.

Then the function returns normally and SP goes back up. Much later, the UART is reconfigured with a nonsense
divisor. The stack "overflow" left no trace on the stack at all.

It can get worse. Suppose a timer interrupt arrives while \`format_reply\` is running. The hardware pushes another
32 bytes below \`0x2020_7EF8\`, reaching eight more words of \`.bss\`. That version of the bug appears only when the
interrupt happens to land in the deepest function.`,

      {
        t: 'figure',
        caption:
          "The overflow from the example above, not to scale: format_reply's frame runs 8 bytes past the reserved stack and onto baud_rate at 0x2020_7EFC.",
        svg: `<svg viewBox="0 0 640 285" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <rect x="200" y="180" width="200" height="90" fill="var(--surface)" stroke="currentColor" stroke-dasharray="4 4"/>
  <rect x="200" y="180" width="200" height="20" fill="var(--bad)" fill-opacity="0.35" stroke="none"/>
  <g fill="none" stroke-width="1.5">
    <rect x="200" y="30" width="200" height="30" stroke="var(--sig1)"/>
    <rect x="200" y="60" width="200" height="40" stroke="var(--sig2)"/>
    <rect x="200" y="100" width="200" height="100" stroke="var(--sig3)"/>
  </g>
  <path d="M190 180 H410" stroke="var(--warn)" stroke-width="2" stroke-dasharray="6 3" fill="none"/>
  <text x="300" y="50" text-anchor="middle">main() 16 B</text>
  <text x="300" y="85" text-anchor="middle">handle_command() 48 B</text>
  <text x="300" y="145" text-anchor="middle">format_reply() 200 B</text>
  <text x="300" y="245" text-anchor="middle">.bss</text>
  <g text-anchor="end">
    <text x="190" y="35">0x2020_8000</text>
    <text x="190" y="65">0x2020_7FF0</text>
    <text x="190" y="105">0x2020_7FC0</text>
    <text x="185" y="176">0x2020_7F00</text>
    <text x="190" y="212">0x2020_7EF8</text>
  </g>
  <text x="410" y="35">initial SP</text>
  <text x="410" y="65">SP after main()</text>
  <text x="410" y="105">SP after handle_command()</text>
  <text x="418" y="176" fill="var(--warn)">reserved stack ends</text>
  <text x="410" y="212">SP after format_reply()</text>
  <text x="410" y="240" fill="var(--bad)">8 bytes overwritten,</text>
  <text x="410" y="260" fill="var(--bad)">baud_rate among them</text>
</svg>`,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'In the example above, what is the smallest stack reservation that holds the three frames plus one 32-byte interrupt frame arriving inside `format_reply`?',
            kind: 'arch',
            choices: [
              {
                t: '296 bytes',
                ok: true,
                why: '16 + 48 + 200 = 264 bytes of frames, plus 32 for the interrupt, gives 296. The 256 bytes reserved fall 40 short.',
              },
              {
                t: '264 bytes',
                why: 'This covers the calls but not an interrupt landing in the deepest function, which is the case the example ends on.',
              },
              {
                t: '256 bytes',
                why: 'That is the reservation the example started with, and the third frame already went 8 bytes past it.',
              },
              {
                t: '232 bytes',
                why: "This counts only the deepest frame and the interrupt. The callers' frames stay on the stack underneath while format_reply runs.",
              },
            ],
          },
        ],
      },

      {
        t: 'widget',
        name: 'stack-heap',
        props: { program: 'recursion' },
        title: 'Recursion until the stack runs out',
        caption:
          'Before you step, predict which region the stack will reach first and what will be corrupted when it gets there.',
      },

      `### The heap

The third kind of storage is the **heap**: a region of RAM managed by a piece of library code called the
allocator. \`malloc(n)\` finds a free block of at least *n* bytes in that region, records its size in a small
header, and returns its address. \`free\` gives the block back.

The trouble starts after many allocations and frees of different sizes. The free memory ends up split into small
pieces between live blocks. That's **fragmentation**. The total free memory may be ample while no single piece
is large enough, so \`malloc\` returns \`NULL\`.

A PC hides this with virtual memory and gigabytes of space. A device with 32 KB of RAM that must run for years
does not.

The heap has other hazards too:

- **Use after free**: the block has been given to someone else, and you're still using it.
- **Double free**: this corrupts the allocator's lists.
- **Forgetting to free**: a leak. The device fails after days.
- **Variable allocation time**: how long \`malloc\` takes depends on the state of the heap, which breaks timing
  guarantees.`,

      {
        t: 'widget',
        name: 'stack-heap',
        props: { program: 'fragmentation' },
        title: 'Fragmentation',
        caption:
          "When the allocation fails, add up the free bytes. There's enough in total, so why couldn't the request be satisfied?",
      },
      { t: 'widget', name: 'stack-heap', props: { program: 'dangling' }, title: 'A dangling pointer' },

      {
        t: 'callout',
        kind: 'decision',
        title: 'Why many firmware projects ban malloc after initialisation',
        md: `If you do all your allocation once at start-up (or none at all), memory use is fixed, visible in the map file, and identical on day 1 and day 1000. There's nothing to fragment, leak or fail at run time, and no jitter in allocation time.

The price is that you must decide maximum sizes at design time. The common patterns are static buffers, fixed-size block pools (every block is the same size, so fragmentation is impossible), and "allocate at boot, never free".

Safety and security coding standards such as MISRA C restrict dynamic allocation for these reasons.`,
      },

      {
        t: 'predict',
        q: 'A function declares `char name[8];` as a local and copies a 20-character string into it with `strcpy`. On a Cortex-M with a descending stack, what is most likely to be overwritten by the extra 13 bytes (12 characters and the terminating zero)?',
        choices: [
          {
            t: 'Memory below the array, where the stack will grow next: frames of functions called later',
            why: 'Array indices increase toward higher addresses. So which way is "up" from the array when the stack is descending?',
          },
          {
            t: 'Memory above the array: other locals, saved registers, the return address',
            ok: true,
            why: "The array is filled from low addresses to high. The frame's saved state was pushed earlier, so it lies at higher addresses, right in the path of the copy.",
          },
          {
            t: 'Nothing: the write faults at the end of the array',
            why: 'Nothing in C or in the hardware marks the end of a local array. The extra bytes are plain stores, and they go through.',
          },
        ],
        reveal:
          "The stack grows down, but buffers fill upward, straight toward the saved return address. That geometry is what makes stack buffer overflows exploitable. It also answers this lesson's opening example, in the other direction: text written past the end of some buffer landed on a neighbouring variable. The security section's `stack-smash` tool lets you do this deliberately against a simulated target.",
      },

      `### Finding out how much stack you use

Since the hardware won't tell you when the stack overflows, you have to find out for yourself how much you use.
There are three ways:

- **Static analysis**: compilers can report each function's frame size (GCC \`-fstack-usage\`). You add up the
  deepest call chain and the worst interrupt nesting.
- **High-water mark**: at boot, fill the stack region with a pattern such as \`0xA5\`. Later, scan from the far
  end to find how far the pattern has been overwritten. RTOS kernels provide this per task.
- **Guard**: place a known word at the end of the stack region and check it periodically, or configure the MPU
  (Cortex-M) so that an access to the guard region faults.`,

      {
        t: 'worked',
        title: 'Measuring the stack high-water mark',
        problem:
          'A device reserves 2 KB of stack, from `0x2020_7800` up to the initial SP `0x2020_8000`. At boot the firmware fills that region with `0xA5`. After a soak test that exercises every command while interrupts fire, you scan upward from `0x2020_7800` and find the first byte that is no longer `0xA5` at `0x2020_7A40`. How much stack has been used, how much is left, and can you shrink the reservation?',
        steps: [
          {
            ask: 'Why scan up from 0x2020_7800 and not down from the top?',
            md: 'The stack grows down from `0x2020_8000`, so the deepest it has ever reached is the lowest overwritten byte. You find that by starting at the end the stack has not reached.',
          },
          {
            ask: 'How many bytes have been used?',
            md: '`0x2020_8000 − 0x2020_7A40` = 0x5C0 = **1,472 bytes**.',
          },
          {
            ask: 'How much headroom is left?',
            md: '`0x2020_7A40 − 0x2020_7800` = 0x240 = **576 bytes**, about 28% of the 2,048 reserved.',
          },
          {
            ask: 'Can you cut the reservation to 1,536 bytes?',
            md: 'On paper 1,472 fits in 1,536 with 64 bytes to spare. But a high-water mark only shows the worst case the test happened to reach. The overflow example above depended on an interrupt landing in the deepest function, which a soak test can miss. Keep the margin unless analysis of the deepest chain plus the worst interrupt nesting agrees.',
          },
        ],
        takeaway:
          'Used stack = initial SP − lowest overwritten address. Treat the result as a lower bound on the true worst case, and size the stack from it together with analysis and a margin, never from the measurement alone.',
      },

      {
        t: 'callout',
        kind: 'safe',
        title: 'Changing stack and heap sizes in shipped firmware',
        md: `A stack that is slightly too small often passes every test and fails in the field, when a rare combination of calls and interrupts finally happens.

- Measure on a development unit built with the same options as the release, because optimisation changes frame sizes.
- Change one size at a time and rerun the same worst-case test before and after.
- Leave a margin, and add a guard (a check word, or an MPU region as in the next lesson) so an overflow is reported instead of corrupting data.
- Roll a smaller reservation out to a few devices first, with the high-water mark reported, before it goes to all of them.`,
      },

      `## Endianness: which byte goes first

The opening example turned a number into the bytes \`'t' 'e' 's' 't'\`. To do that yourself you need to know how
a number is split across byte addresses.

A 32-bit value occupies four byte addresses. **Byte order**, also called **endianness**, says which byte of the
value goes at the lowest address. There are two choices:

- **Little-endian**: the least significant byte goes at the lowest address. Arm Cortex-M (as built into all MCUs
  you will meet), RISC-V, Xtensa on the ESP32 and x86 are all little-endian.
- **Big-endian**: the most significant byte goes first. This is "network byte order", and many sensors, file
  formats and cryptographic specifications use it.`,

      {
        t: 'ascii',
        caption: 'The value 0x12345678 stored at address 0x2000_0010, in each byte order',
        text: R`  address        0x...10  0x...11  0x...12  0x...13
  little-endian    78       56       34       12       <- all course MCUs
  big-endian       12       34       56       78       <- network order, many sensor registers`,
      },

      {
        t: 'widget',
        name: 'endianness',
        props: { value: 0x12345678 },
        title: 'One value, two layouts',
        caption: 'Do the cast-to-bytes and network-order tasks. Predict each byte before you reveal it.',
      },

      {
        t: 'worked',
        title: 'Decoding the corrupted configuration value',
        problem:
          'Go back to the opening example: a configuration variable that should hold 100 reads 1,953,719,668 on a little-endian MCU. Show that its four bytes are the text `test`, and decide where to look next.',
        steps: [
          {
            ask: 'What is the value in hex?',
            md: '1,953,719,668 = **0x7473_6574**.',
          },
          {
            ask: 'In which order do its bytes sit in memory?',
            md: 'Little-endian puts the least significant byte at the lowest address: **74 65 73 74**.',
          },
          {
            ask: 'What are those bytes as ASCII characters?',
            md: '0x74 is `t`, 0x65 is `e`, 0x73 is `s` and 0x74 is `t`. In address order the variable holds **"test"**, exactly what a string copy would leave behind.',
          },
          {
            ask: 'Where do you look for the culprit?',
            md: 'Something wrote text into this variable from a lower address upward. Open the map file, find the variable, and look at what the linker placed just below it: a character buffer there is the first suspect. Then check every copy into that buffer for a length limit.',
          },
        ],
        takeaway:
          'When a number makes no sense, print its bytes in memory order. Text, RAM addresses and fill patterns stand out once you see them as bytes, and the map file tells you which neighbour could have written them.',
      },

      `When does byte order matter? While you treat a value as a whole, it's invisible, because
arithmetic on the value gives the same answer on any machine. It appears the moment bytes cross a boundary: a hex dump, a pointer cast, a \`memcpy\` of
a struct into a packet, a sensor that sends its high byte first.

The portable way to convert is to say exactly what you mean with shifts. That works on any CPU, at any
alignment.

Let's work one by hand. A sensor sends the 16-bit value \`0x1C80\` (7296) high byte first, into a buffer at
\`0x2000_0040\`:

\`\`\`
 memory after reception     0x2000_0040: 1C      0x2000_0041: 80

 wrong: *(uint16_t *)buf    the CPU takes the byte at the LOWEST address as the LOW byte
                            -> 0x801C = 32796
 right: (buf[0] << 8)       0x1C << 8       = 0x1C00
        | buf[1]            0x1C00 | 0x80   = 0x1C80 = 7296
\`\`\`

The cast goes wrong because it asks the CPU to interpret two bytes of memory, and a little-endian CPU takes them
in the opposite order from the sender.

The second form never asks how the CPU stores integers. It builds the value arithmetically from two separate
bytes, so it gives 7296 on a little-endian or a big-endian machine.

Here is the same idea as two reusable functions, one for reading and one for writing.`,

      {
        t: 'code',
        lang: 'c',
        status: 'host-tested',
        caption: 'Serialisation that does not depend on the byte order of the CPU',
        code: R`#include <stdint.h>

/* Read a big-endian 16-bit value from two received bytes. */
uint16_t get_be16(const uint8_t *p)
{
    return (uint16_t)(((uint16_t)p[0] << 8) | (uint16_t)p[1]);
}

/* Write a 32-bit value into a buffer in big-endian (network) order. */
void put_be32(uint8_t *p, uint32_t v)
{
    p[0] = (uint8_t)(v >> 24);
    p[1] = (uint8_t)(v >> 16);
    p[2] = (uint8_t)(v >> 8);
    p[3] = (uint8_t)v;
}`,
        explain: [
          {
            lines: '6',
            md: "Shifts operate on the *value*, not on memory. So the result is the same whatever the CPU's byte order. Byte accesses also have no alignment requirement, so `p` can point anywhere.",
          },
          {
            lines: '12-15',
            md: 'These are four single-byte stores. That looks slow, but compilers recognise the pattern and often emit one byte-reverse instruction and one store.',
          },
        ],
      },

      {
        t: 'check',
        questions: [
          {
            q: 'A sensor sends a signed 16-bit reading high byte first: `FF 38`. What does `(int16_t)((buf[0] << 8) | buf[1])` give?',
            kind: 'code',
            choices: [
              {
                t: '−200',
                ok: true,
                why: "The expression builds 0xFF38 whatever the CPU's byte order. As a signed 16-bit value that is 0xFF38 − 0x10000 = −200.",
              },
              {
                t: '65336',
                why: 'That is 0xFF38 read as unsigned. The cast to int16_t makes the top bit a sign bit.',
              },
              {
                t: '14591',
                why: 'That is 0x38FF, the two bytes taken in the other order. The shifts build the value from the bytes as sent, so no swap happens.',
              },
              {
                t: '56',
                why: 'That is the low byte, 0x38, on its own. The high byte 0xFF is shifted up and combined with it, so it shapes the result.',
              },
            ],
          },
        ],
      },

      {
        t: 'callout',
        kind: 'mistake',
        title: 'Casting a byte buffer to a wider pointer',
        md: "`uint32_t v = *(uint32_t *)&rx_buf[3];` has three bugs in one line. It assumes the CPU's byte order matches the sender's. It may read from an unaligned address, which faults on a Cortex-M0+. And it violates C's aliasing rules, which lets an optimiser break it. Assemble the value from bytes instead.",
      },

      {
        t: 'exercise',
        prompt: `A little-endian MCU holds \`uint32_t x = 0x0A0B0C0D;\`. Code executes \`uint8_t *p = (uint8_t *)&x;\` and then reads \`p[1]\`. What value is read? Answer in hex.`,
        hints: [
          'Write out the four bytes of x in the order they sit in memory, lowest address first. Which end of the number goes first on this machine?',
          'p[0] is the byte at the lowest address, and p[1] is the next one up from it.',
          'Little-endian puts the least significant byte, 0x0D, at the lowest address. Which byte comes next?',
        ],
        answer: {
          type: 'text',
          accept: ['^\\s*(0x)?0?ch?\\s*$'],
          nudge: 'List the four bytes in address order first.',
        },
        solution: `Write the bytes as they sit in memory, lowest address first: \`0D 0C 0B 0A\`. \`p[0]\` is the first of those, so \`p[1]\` is **\`0x0C\`**. On a big-endian machine it would be \`0x0B\`. (C allows you to read an object through a \`uint8_t\` pointer. It's the wider casts that are dangerous.)`,
      },

      `## Putting it together: a sensor driver that reports nonsense

A sensor returns a 12-bit temperature left-justified in two bytes, high byte first: bytes \`0x1C\`, \`0x80\`. A
driver does \`int16_t raw = *(int16_t *)buf; temp = raw >> 4;\` on a little-endian MCU and reports nonsense.

Give the value the driver computes, the value it should compute, and a corrected expression. Work it out before
reading on.

Here's the answer, step by step:

- The driver reads the two bytes in the CPU's order, so it gets \`0x801C\`. As a signed 16-bit number that's
  negative, and shifting it right by 4 gives −2047.
- The intended value is \`0x1C80 >> 4 = 0x1C8 = 456\`.
- The corrected expression builds the value from bytes: \`(int16_t)((buf[0] << 8) | buf[1]) >> 4\`. Also check
  the datasheet for whether the shift should be arithmetic.`,
    ],
    quiz: [
      {
        q: 'On an MCU with no MMU and no MPU configured, what happens at the moment the stack grows past its reserved area into .bss?',
        kind: 'arch',
        choices: [
          {
            t: 'Nothing visible: the pushes succeed and overwrite globals',
            ok: true,
            why: 'As far as the CPU can tell, these are valid stores to valid RAM. The damage shows up later, somewhere else.',
          },
          {
            t: 'The CPU raises a stack-overflow exception as soon as SP leaves the stack region',
            why: 'To detect that, the hardware would need a boundary it knows about, such as a protection region or a stack-limit register. None is configured here.',
          },
          {
            t: 'The linker reports an error',
            why: "The linker runs at build time. It can't know how deep the calls will go at run time.",
          },
        ],
      },
      {
        q: 'A heap has 6 KB free in total, yet `malloc(2048)` returns NULL. What is the most likely explanation?',
        kind: 'concept',
        choices: [
          {
            t: 'The free memory is in pieces, each smaller than 2 KB',
            ok: true,
            why: "An allocation needs one contiguous block. Having enough free space in total doesn't help if it is scattered.",
          },
          {
            t: '`malloc` cannot allocate more than 1 KB in a single call on a microcontroller',
            why: 'No such general limit exists. The only bound on a request is the largest free block.',
          },
          {
            t: 'The stack has overflowed',
            why: "An overflow could corrupt the heap, but you don't need one here. The facts given are fully explained without assuming it.",
          },
        ],
      },
      {
        q: 'Which statement about variable lifetime is correct?',
        kind: 'code',
        choices: [
          {
            t: 'A pointer to a local outlives the local: the next call reuses that memory',
            ok: true,
            why: 'The frame is released on return, but the bytes stay there until something overwrites them. That is why this bug can appear to work.',
          },
          {
            t: 'A static local variable is re-created on every call of its function',
            why: "It's placed in .data or .bss and exists for the whole program. Only its name is local.",
          },
          {
            t: 'Heap blocks are freed automatically when the allocating function returns',
            why: 'Nothing ties a heap block to a function scope. It stays allocated until the program explicitly frees it.',
          },
        ],
      },
      {
        q: 'Why do interrupt handlers matter when sizing the main stack on a Cortex-M?',
        kind: 'arch',
        choices: [
          {
            t: 'Their frames are pushed on top of whatever was running, so worst cases add',
            ok: true,
            why: 'The deepest call chain can be interrupted, and that interrupt can itself be preempted by a higher-priority one. Each adds a frame.',
          },
          {
            t: 'Handlers allocate their locals from the heap, not from a stack',
            why: 'As far as storage goes, handlers are ordinary functions. Their locals are on a stack.',
          },
          {
            t: 'They do not matter: each handler has its own separate stack by default',
            why: 'On this architecture, exceptions share one stack unless an OS arranges otherwise.',
          },
        ],
      },
      {
        q: 'A little-endian MCU receives the bytes `01 02 03 04` (in that order) into a buffer and copies them into a `uint32_t` with `memcpy`. What value does the variable hold?',
        kind: 'code',
        choices: [
          {
            t: '0x04030201',
            ok: true,
            why: 'The first byte lands at the lowest address, and on a little-endian machine that is the least significant byte of the value.',
          },
          {
            t: '0x01020304',
            why: "That's how the bytes would be read if the first byte were the most significant, which is the other byte order.",
          },
          {
            t: '0x02010403',
            why: "Bytes aren't swapped in pairs. The whole word has one ordering, from one end to the other.",
          },
        ],
      },
      {
        q: 'What is the main reason a fixed-size block pool does not suffer from fragmentation?',
        kind: 'concept',
        choices: [
          {
            t: 'Every block is the same size, so any free block fits',
            ok: true,
            why: 'Fragmentation comes from mixing sizes. With only one size, no gap can ever be too small to use.',
          },
          {
            t: 'It compacts memory by moving live blocks together when gaps appear',
            why: "Moving blocks would invalidate the pointers the program holds, so pools don't do that.",
          },
          {
            t: 'It never returns blocks to the pool',
            why: 'Blocks are returned and reused all the time. That is the point of having a pool.',
          },
        ],
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 13
  {
    id: 'mcu-cortex-m',
    title: 'Arm Cortex-M architecture',
    minutes: 60,
    summary:
      'A tour of the Cortex-M core: its registers, modes and stacks, how it takes exceptions, faults and the MPU, and what differs between the Cortex-M4F in the MAX78000 and the Cortex-M0+ in the MSPM0L2228.',
    skills: ['mcu-sk-cortexm', 'mcu-sk-irq'],
    blocks: [
      `## Why the exception model matters

Arm Cortex-M is the CPU architecture of two course platforms: the Cortex-M4F in the MAX78000 and the Cortex-M0+
in the MSPM0L2228. Earlier lessons used pieces of it, such as the vector table and the stack. Here we look at the
core as a whole: its register set, its two stack pointers and its exception model. Together they determine how
interrupts are entered and what a debugger shows you after a crash.

That second point is the practical reason to learn this. Picture the situation after a fault. The debugger halts
in a function called \`HardFault_Handler\`. The call stack shows only that one function. LR holds \`0xFFFF_FFF9\`,
which isn't an address in the program.

So where was the processor when the fault happened? That's recorded in memory, and you can only find it if you
know where the core put it. By the end of this lesson you'll be able to.`,

      `## The core, piece by piece

### Registers

A Cortex-M has sixteen core registers, \`r0\` to \`r15\`, and a few special ones. The calling convention gives
each a role. **Caller-saved** means a called function may overwrite the register, so the caller must save it if
it still needs the value. **Callee-saved** means the called function must hand the register back unchanged.

| Register | Role |
|---|---|
| \`r0\` to \`r3\` | Arguments and return value; a called function may overwrite them (caller-saved) |
| \`r4\` to \`r11\` | Must be preserved by a called function (callee-saved) |
| \`r12\` | Scratch (caller-saved) |
| \`r13\` = **SP** | Stack pointer. Two physical registers exist, **MSP** and **PSP**; one is visible as SP at any time |
| \`r14\` = **LR** | Link register: return address after \`bl\`; holds an \`EXC_RETURN\` code inside a handler |
| \`r15\` = **PC** | Program counter |
| **xPSR** | Program status: N, Z, C, V flags; the Thumb state bit; and the number of the exception currently being handled (IPSR field) |
| \`PRIMASK\` | 1 = mask all configurable-priority exceptions |
| \`BASEPRI\`, \`FAULTMASK\` | Finer masking; ARMv7-M only |
| \`CONTROL\` | Selects PSP or MSP in thread mode, and privileged or unprivileged thread mode |

**Thumb.** Cortex-M executes only the **Thumb** instruction set. Most Thumb instructions have 16-bit encodings,
which keeps code small, with 32-bit encodings mixed in (Thumb-2). The two course cores differ in how much of it
they have:

- ARMv6-M (Cortex-M0+) has the 16-bit set plus a handful of 32-bit instructions (such as \`bl\` and the
  system-register access instructions).
- ARMv7-M (Cortex-M3/M4) has the full Thumb-2 set, including hardware divide, bit-field instructions and
  conditional execution with \`it\` blocks.

One more detail explains something you'll see in compiler output. The low registers \`r0\` to \`r7\` are reachable
by all 16-bit instructions, but \`r8\` to \`r12\` only by some. That's why compilers for the M0+ prefer the low
ones.

### Modes and stacks

The core is always in one of two modes:

- **Thread mode** is for normal code. The core enters it at reset.
- **Handler mode** is entered for any exception. It is always privileged and always uses MSP.

Now the two stack pointers from the register table make sense. Handler mode always uses MSP, but thread mode can
use either one. Bare-metal firmware uses MSP for everything. An RTOS gives each task its own stack on **PSP**
and keeps MSP for the kernel and interrupts. That way a task's stack overflow can't directly destroy the stack
that handlers run on.

### Exceptions

**Exception** is the Arm term for anything that diverts execution through the vector table: reset, faults,
system calls, and interrupts. So an interrupt is one kind of exception.

Each exception has a number. Numbers 1 to 15 are defined by Arm. Numbers 16 and up are the chip's peripheral
interrupts, managed by the **NVIC** (nested vectored interrupt controller). The NVIC is part of the core, not a
vendor peripheral.

| No. | Name | Purpose |
|---|---|---|
| 1 | Reset | |
| 2 | NMI | Non-maskable interrupt |
| 3 | HardFault | Any fault with no enabled specific handler, and all faults on ARMv6-M |
| 4, 5, 6 | MemManage, BusFault, UsageFault | ARMv7-M only: MPU violation; bus error; undefined instruction, divide by zero, bad state |
| 11 | SVCall | \`svc\` instruction: system call into an OS |
| 14 | PendSV | Software-requested; an RTOS gives it the lowest priority and uses it for context switches |
| 15 | SysTick | The core's 24-bit down-counting system timer (optional on ARMv6-M cores; check the device header) |
| 16+ | IRQ0 and up | Peripheral interrupts |

### Priority rules

What happens when two exceptions want the CPU at once? Each has a priority, and the priority is a number where
**lower is more urgent**.

Reset, NMI and HardFault have fixed negative priorities (−3, −2, −1), so they always win. Everything else has a
configurable priority that is 0 after reset.

There's a catch in how the number is stored. Each priority field is 8 bits wide, but chips implement only the
top bits of it: 2 bits on ARMv6-M (four levels, as on the MSPM0L2228), and from 3 to 8 bits on ARMv7-M as the
chip maker chooses.

With that in place, the rules are:

- A pending exception **preempts** the running handler only if its priority is strictly higher (numerically
  lower). Equal priority never preempts.
- If several exceptions of the same priority are pending at once, the one with the **lowest exception number**
  is taken first. That decides the order only. The other still waits for the first handler to return.
- On ARMv7-M the priority value can be split into a *group* (preemption) priority and a *subpriority* by the
  \`PRIGROUP\` field of the \`AIRCR\` register. Only the group priority decides preemption. The subpriority only
  orders exceptions that are pending together. ARMv6-M has no such split.
- \`PRIMASK\` = 1 holds off everything with a configurable priority. NMI and HardFault still get through.
- \`BASEPRI\` (ARMv7-M) is more selective. It holds off only exceptions whose priority value is numerically equal
  to or greater than the value written, which leaves the more urgent ones live. Writing 0 to it disables the
  masking.

### Exception entry: the stack frame

A handler has to be able to return to the interrupted code as if nothing had happened, so some state must be
saved on the way in. On a Cortex-M the hardware does that saving itself. When an exception is taken, the
hardware:

1. Pushes eight words onto the stack in use (MSP or PSP), in the fixed layout below.
2. Reads the vector and loads PC.
3. Sets LR to an **EXC_RETURN** value, a special code that records which stack was used and which mode to return
   to.
4. Switches to handler mode and MSP.

Be careful about what you rely on here. The *layout* of the frame in memory is defined by the architecture, and
you can depend on it. The order in which the core performs the eight bus writes is not defined, and the stacking
and the vector read can overlap in time.`,

      {
        t: 'ascii',
        caption:
          'The basic exception stack frame, with no floating-point context. On entry to the handler, SP points at the stacked r0.',
        text: R`  higher addresses    (stack contents before the exception)
        SP + 0x1C      xPSR      <- status at the moment of the exception
        SP + 0x18      PC        <- return address. Interrupt: the next instruction to run.
                                    Fault: normally the instruction that faulted.
        SP + 0x14      LR        <- the interrupted code's link register
        SP + 0x10      r12
        SP + 0x0C      r3
        SP + 0x08      r2
        SP + 0x04      r1
        SP + 0x00      r0        <- SP on entry to the handler
  lower addresses

  EXC_RETURN in LR:   0xFFFFFFF1  return to handler mode, frame on MSP   (nested exception)
                      0xFFFFFFF9  return to thread mode,  frame on MSP
                      0xFFFFFFFD  return to thread mode,  frame on PSP   (RTOS task)
  Bit 2 of the value: 0 = frame on MSP, 1 = frame on PSP.  Bit 3: 0 = return to handler mode, 1 = thread mode.`,
      },

      `How does the handler get back? With an ordinary function return. A function returns by putting the value it
was given in LR into PC, and in a handler that value is an \`EXC_RETURN\` code. Loading that value into PC while in handler mode is what tells
the core to pop the frame and resume.

Look at which registers were stacked: they are exactly the caller-saved set. A C function is already required
to preserve the rest. That's why handlers on a Cortex-M are plain C functions, with no special entry or exit
code.

Two details matter when you decode a frame by hand:

- **Alignment padding.** The C calling convention wants SP to be a multiple of 8 at a function boundary, but an
  interrupt can arrive when it is only a multiple of 4. The core then pushes one extra padding word first and
  records the fact in **bit 9 of the stacked xPSR**. The eight words are still at SP + 0 to SP + 0x1C on handler
  entry. What changes is that the interrupted code's SP was SP + 0x24 rather than SP + 0x20. (This is always on
  for ARMv6-M. On ARMv7-M it is controlled by the \`STKALIGN\` bit of the \`CCR\` register, which is set by default
  on the Cortex-M4.)
- **Floating-point context.** With an FPU in use (Cortex-M4F), the frame is extended above xPSR with \`s0\` to
  \`s15\`, the floating-point status word and one reserved word. That makes 26 words instead of 8. The
  \`EXC_RETURN\` value then has bit 4 clear (\`0xFFFF_FFE1\`, \`…E9\`, \`…ED\` instead of \`…F1\`, \`…F9\`, \`…FD\`).
  **Lazy stacking** reserves the space but only writes the floating-point registers if the handler actually uses
  the FPU, which keeps latency low.`,

      {
        t: 'check',
        questions: [
          {
            q: "A handler is entered with SP = `0x2000_7F90`, and the stacked xPSR has bit 9 set. What was the interrupted code's SP?",
            kind: 'arch',
            choices: [
              {
                t: '`0x2000_7FB4`',
                ok: true,
                why: 'Eight words take 0x20 bytes and the padding word another 4, so the interrupted code was at 0x2000_7F90 + 0x24.',
              },
              {
                t: '`0x2000_7FB0`',
                why: 'That adds the eight words alone. Bit 9 says an extra padding word was pushed first, above the frame.',
              },
              {
                t: '`0x2000_7FB8`',
                why: 'That adds 0x28, as if two padding words were pushed. Aligning to 8 bytes never needs more than one extra word.',
              },
              {
                t: '`0x2000_7F90`',
                why: "That is where the frame starts, after the hardware pushed it. The interrupted code's SP was above the frame.",
              },
            ],
          },
          {
            q: 'Inside a handler on the Cortex-M4F, LR holds `0xFFFF_FFE9`. Where is the frame, and how many words does it span?',
            kind: 'arch',
            choices: [
              {
                t: 'On MSP, 26 words',
                ok: true,
                why: 'Bit 2 is clear, so the frame is on MSP, and bit 4 is clear, so floating-point context was stacked: 26 words instead of 8.',
              },
              {
                t: 'On MSP, 8 words',
                why: 'The stack is right, but compare the value with 0xFFFF_FFF9. The bit that differs says the frame was extended.',
              },
              {
                t: 'On PSP, 26 words',
                why: 'Bit 2 selects the stack, and in 0xE9 it is clear. A PSP frame would give a value ending in D.',
              },
              {
                t: 'On PSP, 8 words',
                why: 'Both parts are off: bit 2 of 0xE9 is clear, and a clear bit 4 means the frame is not the basic one.',
              },
            ],
          },
        ],
      },

      {
        t: 'widget',
        name: 'interrupt-flow',
        props: { arch: 'cortex-m' },
        title: 'Entry, nesting and return',
        caption: 'Run the nested-priority case. At each level, note the EXC_RETURN value in LR and say what it means.',
      },

      {
        t: 'figure',
        caption:
          'An 8-bit priority field on a chip that implements 2 bits, such as the MSPM0L2228: only bits 7 and 6 count, so each block of 64 raw values is one level.',
        svg: `<svg viewBox="0 0 640 240" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <g text-anchor="middle" fill="var(--muted)">
    <text x="145" y="40">7</text><text x="195" y="40">6</text><text x="245" y="40">5</text><text x="295" y="40">4</text>
    <text x="345" y="40">3</text><text x="395" y="40">2</text><text x="445" y="40">1</text><text x="495" y="40">0</text>
  </g>
  <text x="20" y="75">priority</text>
  <rect x="120" y="50" width="100" height="40" fill="var(--surface)" stroke="var(--sig1)" stroke-width="2"/>
  <rect x="220" y="50" width="300" height="40" fill="var(--surface)" stroke="currentColor" stroke-dasharray="4 3"/>
  <path d="M170 50 V90 M270 50 V90 M320 50 V90 M370 50 V90 M420 50 V90 M470 50 V90" stroke="currentColor" fill="none"/>
  <g text-anchor="middle">
    <text x="145" y="75">L</text><text x="195" y="75">L</text>
    <text x="245" y="75">x</text><text x="295" y="75">x</text><text x="345" y="75">x</text>
    <text x="395" y="75">x</text><text x="445" y="75">x</text><text x="495" y="75">x</text>
  </g>
  <text x="170" y="114" text-anchor="middle" fill="var(--sig1)">level (2 bits)</text>
  <text x="370" y="114" text-anchor="middle" fill="var(--muted)">not implemented</text>
  <g font-family="monospace">
    <text x="120" y="150">raw 0x00 to 0x3F  →  level 0 (most urgent)</text>
    <text x="120" y="174">raw 0x40 to 0x7F  →  level 1</text>
    <text x="120" y="198">raw 0x80 to 0xBF  →  level 2</text>
    <text x="120" y="222">raw 0xC0 to 0xFF  →  level 3 (least urgent)</text>
  </g>
</svg>`,
      },

      {
        t: 'check',
        questions: [
          {
            q: "On the MSPM0L2228 (2 priority bits), IRQ A is given raw priority `0x40` and IRQ B raw `0x7F`. B's handler is running when A becomes pending. What happens?",
            kind: 'arch',
            choices: [
              {
                t: 'A waits for B to finish',
                ok: true,
                why: 'Only bits 7 and 6 count, and both values have 01 there, so both are level 1. Equal priority never preempts.',
              },
              {
                t: 'A preempts B, since 0x40 < 0x7F',
                why: 'Comparing the raw bytes ignores that the low six bits are not implemented. The core compares only the top two bits.',
              },
              {
                t: 'B is aborted and A runs',
                why: 'A running handler is never abandoned for a new request. A request either preempts and nests, or waits.',
              },
            ],
          },
          {
            q: 'A Cortex-M4 chip implements 3 priority bits, so the levels are 0x00, 0x20, …, 0xE0. Code writes `0x40` to BASEPRI. Which interrupt can still preempt it?',
            kind: 'arch',
            choices: [
              {
                t: 'One at priority 0x20',
                ok: true,
                why: 'BASEPRI holds off priority values equal to or greater than 0x40. 0x20 is numerically lower, so it is more urgent and gets through.',
              },
              {
                t: 'One at priority 0x40',
                why: 'The mask includes the value written, so a priority equal to the threshold is held off.',
              },
              {
                t: 'One at priority 0x60',
                why: 'A larger number is less urgent, and this one is above the threshold, so it is held off.',
              },
              {
                t: 'None until BASEPRI is 0',
                why: 'Writing 0 removes the mask, but a non-zero value masks only part of the range. More urgent interrupts stay live.',
              },
            ],
          },
        ],
      },

      `## Worked example: where did it fault?

Now we can solve the HardFault described at the start of this lesson.

Start with LR. The value \`0xFFFF_FFF9\` means "thread mode, frame on MSP", so the frame is at MSP. Suppose the
core is halted on the *first* instruction of the handler, before the handler's own prologue has pushed anything
and moved SP. The debugger shows:

\`\`\`
(gdb) x/8xw $msp
0x20007f98:  0x00000000  0x20000410  0x00000040  0x0000000a
0x20007fa8:  0x00000000  0x0800123d  0x08001a52  0x61000000
\`\`\`

Those are the eight words of the frame, in order. Reading them against the frame layout gives r0 = 0,
r1 = \`0x2000_0410\`, r2 = \`0x40\`, r3 = \`0xA\`, r12 = 0, LR = \`0x0800_123D\`, **PC = \`0x0800_1A52\`**,
xPSR = \`0x6100_0000\`. Now let's see what each one tells us.

- **The stacked PC.** The faulting instruction is at \`0x0800_1A52\`. Ask the debugger with
  \`info line *0x08001a52\`, or look the address up in the disassembly. Suppose it is a \`strb\` through \`r0\`
  inside \`memcpy\`.
- **r0, r1 and r2.** \`memcpy(dest, src, n)\` receives its arguments in r0, r1, r2. And r0, the destination, is 0.
  So this was a copy of \`0x40\` bytes from \`0x2000_0410\` to a null pointer. On this (hypothetical) chip nothing
  writable is mapped at address 0, so the first store raised a bus error.
- **The stacked LR.** \`0x0800_123D\` is where \`memcpy\` was called from (clear bit 0 to get the address). That
  names the guilty caller.
- **xPSR.** It has the Thumb bit (bit 24) set and an exception number of 0, which means the fault happened in
  thread mode. Bit 9 is clear, so there's no padding word, and the interrupted code's SP was
  \`0x2000_7F98 + 0x20 = 0x2000_7FB8\`.

From eight words we have the faulting instruction, the bad argument and the caller.

On an ARMv7-M core you can learn more. The System Control Block has fault status registers:

| Register | Address | What it tells you |
|---|---|---|
| \`HFSR\` | \`0xE000_ED2C\` | Bit 30 \`FORCED\`: a MemManage, BusFault or UsageFault was escalated to HardFault because its own handler is not enabled (the default) or could not run. Bit 1 \`VECTTBL\`: the vector read itself failed |
| \`CFSR\` | \`0xE000_ED28\` | Three fields in one word: MemManage status (bits 7:0), BusFault status (bits 15:8), UsageFault status (bits 31:16). Examples: \`PRECISERR\` and \`IMPRECISERR\` for bus errors, \`UNDEFINSTR\`, \`INVSTATE\` (branch to an address with bit 0 clear), \`UNALIGNED\`, \`DIVBYZERO\` |
| \`MMFAR\` | \`0xE000_ED34\` | The address that violated the MPU, valid only while \`MMARVALID\` (CFSR bit 7) is set |
| \`BFAR\` | \`0xE000_ED38\` | The address of a precise bus error, valid only while \`BFARVALID\` (CFSR bit 15) is set |

Three cautions go with that table.

First, bus errors come in two kinds. For an *imprecise* bus error (typically a buffered write that failed after
the CPU had moved on), the stacked PC is a few instructions past the culprit and \`BFAR\` is not valid.

Second, the CFSR bits are sticky and are cleared by writing 1 to them. So read them in the fault handler and
clear them afterwards.

Third, ARMv6-M has none of these registers. On the Cortex-M0+ the stacked frame is all the evidence there is.

The \`debug-session\` tool in the debugging section lets you practise this on a simulated target.`,

      {
        t: 'predict',
        q: 'Firmware written for a Cortex-M4 reads a `uint32_t` from an odd address inside a received packet using a pointer cast. It is ported unchanged to a Cortex-M0+. What happens at that line?',
        choices: [
          {
            t: 'It works the same way: both are little-endian Arm cores',
            why: 'The byte order is the same, yes. But this access also has an alignment property. Do both architectures treat that the same way?',
          },
          {
            t: 'The Cortex-M0+ takes a HardFault at that line',
            ok: true,
            why: 'ARMv7-M performs most unaligned loads as multiple bus accesses, so the M4 got away with it. ARMv6-M always faults on them.',
          },
          {
            t: 'The compiler rejects the code when building for the Cortex-M0+',
            why: "The address is a run-time value. The compiler has no way to know that it's odd.",
          },
        ],
        reveal:
          'Code that is wrong but tolerated on one core becomes a crash on another. If you assemble multi-byte values from bytes, as in the previous lesson, the question never arises. When a port from an M4 to an M0+ hard-faults in protocol code, this is one of the first things to check.',
      },

      {
        t: 'worked',
        title: 'Decoding a HardFault on the Cortex-M0+ from a task stack',
        problem: `A hypothetical Cortex-M0+ running an RTOS halts on the first instruction of \`HardFault_Handler\`. LR holds \`0xFFFF_FFFD\` and PSP is \`0x2020_6F40\`. The debugger shows:

\`\`\`
(gdb) x/8xw $psp
0x20206f40:  0x20201003  0x00000004  0x00000000  0x20201000
0x20206f50:  0x00000000  0x00006a51  0x00006b0c  0x01000200
\`\`\`

The disassembly at the stacked PC is \`ldr r2, [r0, #0]\`. Find the faulting instruction, the cause, the caller, and the task's SP before the fault.`,
        steps: [
          {
            ask: 'Which stack holds the frame?',
            md: "Bit 2 of `0xFFFF_FFFD` is set, so the frame is on **PSP**, the current task's stack. Reading MSP here would show eight unrelated words.",
          },
          {
            ask: 'Which word is the stacked PC, and what was executing?',
            md: 'The seventh word: **PC = `0x0000_6B0C`**. The instruction there is `ldr r2, [r0, #0]`, a 32-bit load through r0.',
          },
          {
            ask: 'Why did that load fault on this core?',
            md: 'r0 = `0x2020_1003`, which is not a multiple of 4. ARMv6-M always faults on an unaligned word access, so the load raised a HardFault. The same code on a Cortex-M4 would have read the word.',
          },
          {
            ask: 'Who called the faulting code?',
            md: 'The stacked LR is `0x0000_6A51`. Clear bit 0: the call returns to **`0x0000_6A50`**, so the caller is the function containing that address. Look it up in the disassembly or with `addr2line`.',
          },
          {
            ask: "Where was the task's SP, and how do you know?",
            md: "xPSR = `0x0100_0200`: the Thumb bit (24) is set, the exception number is 0 (thread mode), and bit 9 is set, so a padding word was pushed. The task's SP was `0x2020_6F40 + 0x24` = **`0x2020_6F64`**.",
          },
        ],
        takeaway:
          'On the M0+ the eight stacked words are all the evidence there is, so read them in a fixed order: EXC_RETURN for the stack, PC for the instruction, the registers for the bad operand, LR for the caller, xPSR for mode and padding. The fix here is the one from the previous lesson: assemble the value from bytes.',
      },

      `### The MPU

The last lesson kept running into the same problem: nothing stops a stray write. The optional **memory
protection unit (MPU)** is the Cortex-M's answer.

It lets privileged code define a small number of regions (commonly 8), each with a base, a size and access
permissions: no access, read-only, read/write, execute-never. An access that violates them raises MemManage
(ARMv7-M; escalated to HardFault unless the MemManage handler has been enabled) or HardFault (ARMv6-M).

Three things to know before you use one:

- It doesn't translate addresses the way an MMU does. It only permits or refuses.
- On these two architectures a region's size must be a power of two (at least 32 bytes on ARMv7-M, 256 bytes on
  ARMv6-M) and its base must be a multiple of its size. So a stack guard is a small aligned block, not an
  arbitrary range.
- Until software enables the MPU, it does nothing.

Both course cores have one. Here's what it's used for:

- a no-access region at the end of the stack, so that an overflow faults immediately instead of corrupting data;
- RAM marked execute-never, so injected data cannot be run as code;
- flash marked read-only and task memory isolated, under an RTOS that runs tasks unprivileged.

### Cortex-M0+ versus Cortex-M4F

We've been noting differences between the two cores as we went. Here they are in one place.

| | Cortex-M0+ (MSPM0L2228) | Cortex-M4F (MAX78000) |
|---|---|---|
| Architecture | ARMv6-M | ARMv7E-M |
| Instruction set | 16-bit Thumb plus a few 32-bit instructions | Full Thumb-2, plus DSP extension (saturating and SIMD-style arithmetic, single-cycle multiply-accumulate) |
| Hardware divide | No (library routine) | Yes (\`sdiv\`, \`udiv\`) |
| Floating point | Software only (the eCTF 2026 build uses \`-mfloat-abi=soft\`) | Single-precision FPU; \`double\` is still done in software |
| Fault exceptions | HardFault only; no fault status registers | HardFault, MemManage, BusFault, UsageFault, with status and address registers |
| Interrupt priority bits | 2 (4 levels) | 3 to 8, chip-specific: see the device header's \`__NVIC_PRIO_BITS\` |
| Interrupt masking | PRIMASK only | PRIMASK, FAULTMASK, BASEPRI (mask below a chosen priority) |
| Interrupt lines | Up to 32 | Up to 240 |
| Unaligned access | Always faults (HardFault) | Supported for ordinary single loads and stores; multi-register and exclusive accesses still fault, and a trap for all of them can be enabled |
| Hardware entry to a handler | 15 clock cycles | 12 clock cycles (both figures from Arm's processor documentation, assuming zero-wait-state memory) |
| Lock-free updates | No exclusive-access instructions | \`ldrex\`/\`strex\` for lock-free updates |
| MPU, VTOR | Optional in the architecture; present on the MSPM0L2228 | Present |

What does the table mean in practice when you move code to the M0+?

- \`float\` arithmetic and division become slow library calls.
- Code that relied on BASEPRI for critical sections must use PRIMASK.
- Fault handlers have less to report.
- Four priority levels must be shared among all interrupts.`,

      {
        t: 'check',
        questions: [
          {
            q: 'On the Cortex-M0+ (ARMv6-M), the stack occupies `0x2020_7000` to `0x2020_7FFF`. Which no-access guard region at its bottom can the MPU actually hold?',
            kind: 'security',
            choices: [
              {
                t: '256 bytes at `0x2020_7000`',
                ok: true,
                why: '256 is a power of two and the ARMv6-M minimum, and 0x2020_7000 is a multiple of 256, so both rules hold.',
              },
              {
                t: '100 bytes at `0x2020_7000`',
                why: 'Region sizes must be powers of two, and on this architecture at least 256 bytes.',
              },
              {
                t: '256 bytes at `0x2020_7080`',
                why: 'The size is fine, but the base must be a multiple of the size, and 0x80 past a 256-byte boundary is not.',
              },
              {
                t: '32 bytes at `0x2020_7000`',
                why: "32 bytes is the smallest region on ARMv7-M. This core's minimum is larger.",
              },
            ],
          },
        ],
      },

      {
        t: 'worked',
        title: 'Planning an MPU stack guard on the Cortex-M0+',
        problem:
          "Take the stack from the previous lesson's high-water example: 2 KB from `0x2020_7800` up to the initial SP `0x2020_8000`, of which the soak test used 1,472 bytes. You want an MPU no-access guard at the bottom of the stack so that an overflow faults at once. Plan the region, check the margin, and decide how to turn it on.",
        steps: [
          {
            ask: 'What is the smallest guard this core allows, and can it start at the bottom of the stack?',
            md: 'On ARMv6-M a region is at least 256 bytes, a power of two, with a base that is a multiple of its size. `0x7800 / 0x100` = 0x78 with no remainder, so a **256-byte region at `0x2020_7800`** is valid.',
          },
          {
            ask: 'How much usable stack is left?',
            md: '2,048 − 256 = **1,792 bytes**. The guard comes out of the reservation; it adds no space.',
          },
          {
            ask: 'Is that still enough?',
            md: '1,792 − 1,472 = **320 bytes** of margin over the measured high-water mark, down from 576. Either accept that after checking the worst case by analysis, or grow the reservation by 256 bytes to keep the old margin.',
          },
          {
            ask: 'In what order do you turn it on, and how do you prove it works?',
            md: 'Configure the region while the MPU is still off, then enable it (until software enables the MPU, it does nothing). On a development board with the debugger attached, call a test function that recurses until it overflows. Check that a fault stops it and that the `.bss` variables just below the stack still hold their values.',
          },
        ],
        takeaway:
          'An MPU guard turns a silent overwrite into an immediate fault, at the cost of one aligned power-of-two block of stack. Plan the size and alignment from the architecture rules, recheck the margin, and test the guard deliberately before you rely on it.',
      },

      {
        t: 'callout',
        kind: 'safe',
        title: 'Turning on the MPU without locking yourself out',
        md: `A wrong MPU setting faults on the first access it forbids. If that access happens at every boot, the board resets or locks up before you can do anything with it.

- Bring up MPU settings on a development board with the debugger attached, never first on a fielded unit.
- Add one region at a time and run the full test after each, so you know which region caused a fault.
- Before you flash an image that enables the MPU, check that your debugger can halt that board straight after reset, before your startup code runs. If it cannot, make sure you have another way to erase or reload the flash.
- Keep a known-good image without the MPU changes, ready to flash back.`,
      },

      {
        t: 'callout',
        kind: 'mistake',
        title: 'Reading "priority 5" as higher than "priority 2"',
        md: "On Cortex-M the numerically lower value preempts the higher, so priority 2 beats priority 5. There's a second trap. Because only the top bits of the priority field exist, writing a raw value that uses unimplemented low bits silently rounds. On a 2-bit chip, the raw priorities 0x00 to 0x3F are all the same level. Use the vendor or CMSIS priority-setting function, and take the number of levels from the device header.",
      },

      {
        t: 'callout',
        kind: 'security',
        title: 'What the architecture gives a defender',
        md: 'The architecture offers four defences: execute-never RAM regions, a stack guard region, privileged/unprivileged separation with `svc` as the only way in, and fault handlers that record PC and LR before resetting. None of them is enabled by default. Each one you turn on converts a class of silent corruption into an immediate, logged fault. Verify each one by writing a test that deliberately violates the rule and checking that the fault fires.',
      },

      {
        t: 'exercise',
        prompt: `In a HardFault handler on a Cortex-M0+, LR holds \`0xFFFFFFF9\` and MSP is \`0x2020_7FA0\`. At what address is the stacked PC (the address of the instruction that was executing when the fault occurred)? Answer in hex.`,
        hints: [
          'First decide which stack pointer the frame is on. What does this LR value tell you about that?',
          'The frame starts at SP with r0, then r1, r2, r3, r12, LR, PC, xPSR, at four bytes each. Which position is PC in?',
          'PC is the seventh word, so its offset is 6 × 4 bytes. Add that offset to MSP, working in hex.',
        ],
        answer: {
          type: 'text',
          accept: ['^\\s*(0x)?2020_?7fb8h?\\s*$'],
          nudge: 'Count the words from r0 at offset 0.',
        },
        solution: `The LR value \`0xFFFFFFF9\` confirms the frame is on MSP. In the frame, PC is the seventh word, at offset \`0x18\`. So the stacked PC is at \`0x2020_7FA0 + 0x18\` = **\`0x2020_7FB8\`**. To get the faulting instruction's address, read that word (\`x/xw 0x20207fb8\`).`,
      },

      `## Putting it together: design a HardFault handler

Write, in words, a HardFault handler that works on both course cores and gives a field engineer something
useful. Four questions will shape your design. Each comes with the direction the answer takes:

- **Which stack pointer holds the frame?** Test bit 2 of \`EXC_RETURN\`.
- **What if the fault *was* a stack overflow, so the stack itself is unusable?** Switch to a small dedicated
  stack first.
- **Where do you store the stacked PC and LR so they survive the reset that follows?** In a no-init RAM section,
  which is checked and reported on the next boot.
- **What must the handler not do?** Anything that could fault again, since a fault inside HardFault locks the
  core up.`,

      {
        t: 'callout',
        kind: 'safe',
        title: 'A fault handler that resets must not reset forever',
        md: `Logging the fault and resetting is a sound default. But a fault that happens at every boot then becomes a reset loop, and the device never reaches a state where it can be updated.

- Count consecutive fault resets in the no-init record, and after a small number stop restarting the application: stay in the bootloader or a minimal mode that can still accept an update.
- Put anything the device drives (a motor, a heater, a relay) into its safe state before the handler resets or halts.
- Test the handler on a development board with a fault you trigger on purpose, and watch what the device does on the second and third boot.`,
      },

      {
        t: 'refs',
        items: [
          {
            title:
              'Arm developer documentation (ARMv6-M and ARMv7-M Architecture Reference Manuals; Cortex-M0+ and Cortex-M4 Devices Generic User Guides)',
            url: 'https://developer.arm.com/documentation',
            note: 'Search for the document titles. The exception model chapter of each ARM ARM is the authority for everything in this lesson.',
          },
          {
            title: 'CMSIS core headers',
            url: 'https://github.com/ARM-software/CMSIS_6',
            note: 'core_cm0plus.h and core_cm4.h define the system registers named here.',
          },
          {
            title: 'MSPM0L222x device header (core configuration)',
            url: 'https://github.com/TexasInstruments/mspm0-sdk/blob/main/source/ti/devices/msp/m0p/mspm0l222x.h',
          },
          {
            title: 'MAX78000 device header (core configuration)',
            url: 'https://github.com/analogdevicesinc/msdk/blob/main/Libraries/CMSIS/Device/Maxim/MAX78000/Include/max78000.h',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'Inside an interrupt handler on a Cortex-M, LR contains `0xFFFFFFFD`. What does that tell you?',
        kind: 'arch',
        choices: [
          {
            t: 'The interrupted code was in thread mode on PSP; the frame is there',
            ok: true,
            why: 'This EXC_RETURN value encodes "return to thread mode, restore from PSP". That is the usual case when the interrupted code was an RTOS task.',
          },
          {
            t: 'The handler was called from the code address 0xFFFFFFFD',
            why: "Values in this range aren't code addresses. They are special codes that the core recognises on return.",
          },
          {
            t: 'A fault occurred during stacking',
            why: 'A stacking fault is reported through fault exceptions and status bits. It does not show up in this value.',
          },
        ],
      },
      {
        q: 'Which registers does a Cortex-M push automatically on exception entry (without FPU context)?',
        kind: 'arch',
        choices: [
          {
            t: 'r0–r3, r12, LR, PC and xPSR',
            ok: true,
            why: "That's eight words: the caller-saved registers, plus the return address and the status.",
          },
          {
            t: 'All of r0–r12, SP, LR and PC',
            why: "The hardware pushes less than that. The callee-saved registers r4 to r11 are left for the handler's own compiled prologue to save, if it uses them.",
          },
          {
            t: 'Only PC and xPSR',
            why: "That wouldn't be enough for a C function to run safely as a handler, because a C function is free to overwrite several registers.",
          },
        ],
      },
      {
        q: "Two interrupts are configured on a Cortex-M: A with priority 1 and B with priority 3. B's handler is running when A becomes pending. What happens?",
        kind: 'arch',
        choices: [
          {
            t: 'A preempts B immediately; B resumes when A returns',
            ok: true,
            why: "A lower priority number is more urgent, so A nests on top of B's running handler.",
          },
          {
            t: 'A waits until B finishes, because 3 is greater than 1',
            why: 'This reads the numbers as "bigger wins". The architecture orders them the other way round.',
          },
          {
            t: 'Both handlers are abandoned and a HardFault is raised',
            why: 'One handler interrupting another is a normal, supported situation. No fault is involved.',
          },
        ],
      },
      {
        q: 'A divide-by-zero trap is enabled on a Cortex-M4 and the same source is built for a Cortex-M0+. How is the divide-by-zero reported on the M0+?',
        kind: 'arch',
        choices: [
          {
            t: 'It is not: division is a library call, which defines what zero does',
            ok: true,
            why: 'ARMv6-M has no sdiv/udiv instructions and no UsageFault to report them, so the hardware plays no part in the division at all.',
          },
          {
            t: 'As a UsageFault with the DIVBYZERO bit set, exactly as on the Cortex-M4',
            why: "That fault and its status register belong to the larger architecture profile. The M0+ doesn't have them.",
          },
          {
            t: 'As a BusFault',
            why: "Bus faults are about memory accesses, which a division isn't. This architecture profile doesn't have a separate BusFault anyway.",
          },
        ],
      },
      {
        q: "On a Cortex-M4, IRQ 2 and IRQ 5 are both configured with priority 3. IRQ 5's handler is running when IRQ 2 becomes pending. What happens?",
        kind: 'arch',
        choices: [
          {
            t: "IRQ 2 waits until IRQ 5's handler returns, then runs",
            ok: true,
            why: 'Preemption needs a strictly higher priority, and these two are equal. The lower exception number only decides which goes first when both are waiting.',
          },
          {
            t: 'IRQ 2 preempts at once, because the lower interrupt number wins a tie',
            why: 'The number does break ties, but only between requests that are both pending and waiting. It never interrupts a handler that is already running at the same priority.',
          },
          {
            t: 'IRQ 2 is discarded, because its priority level is already in use',
            why: "Requests aren't thrown away. The interrupt controller latches a pending request, and it stays pending until it can be taken.",
          },
        ],
      },
      {
        q: 'What does an MPU region configured as "no access" at the bottom of a task\'s stack achieve?',
        kind: 'security',
        choices: [
          {
            t: 'A stack overflow faults at once instead of corrupting memory',
            ok: true,
            why: 'The first push that lands in the guard region violates its permission, and that raises an exception straight away.',
          },
          {
            t: 'It increases the usable size of the stack by one region',
            why: 'It works the other way. The guard consumes a little of the stack space and adds none.',
          },
          {
            t: 'It encrypts the stack contents',
            why: "A protection unit checks permissions on accesses. It doesn't transform the data in any way.",
          },
        ],
      },
      {
        q: 'Why does an RTOS on Cortex-M run tasks on PSP and keep MSP for handlers?',
        kind: 'concept',
        choices: [
          {
            t: 'Each task has its own stack; handlers run on one shared stack',
            ok: true,
            why: 'Handler mode always uses MSP, so you budget for handler frames and their nesting once. Each task stack then only needs room for its own use plus one hardware-stacked frame.',
          },
          {
            t: 'PSP is faster to access than MSP, because it is banked for thread mode',
            why: 'They are the same kind of register, so there is no speed difference between them.',
          },
          {
            t: 'MSP can only be used at reset',
            why: 'It is used at reset, and then by every exception handler for as long as the program runs.',
          },
        ],
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 14
  {
    id: 'mcu-riscv',
    title: 'RISC-V architecture',
    minutes: 50,
    summary:
      "An open instruction set built from a small base and optional extensions. You'll learn the registers and their ABI names, the control and status registers that run the trap mechanism, and where RISC-V appears on the course platforms.",
    skills: ['mcu-sk-riscv', 'mcu-sk-irq'],
    blocks: [
      `## Where RISC-V appears and why it needs its own model

RISC-V is the second CPU architecture on the course platforms. The ESP32-C3 and ESP32-C6 are RISC-V chips, and
the MAX78000 has a second core that its documentation calls "RV32".

If you move C code to one of them from another architecture, it still compiles. What changes is everything
underneath: the registers and the trap mechanism are different. You notice the first time something crashes.
When a project moves from the original ESP32 to an ESP32-C3, for example, the crash dump lists \`MEPC\`, \`MCAUSE\`,
\`MTVAL\`, \`RA\`, \`SP\` and \`A0\` in place of the Xtensa registers.

So to debug either chip you need a second model in your head beside the Cortex-M one. This lesson builds it,
and compares the two as it goes.`,

      `## How RISC-V is put together

### A base and extensions

The first thing to know is that RISC-V is an open instruction-set *specification*, not a core. Anyone may
implement it.

It is also modular. There's a small mandatory base, plus named extensions that a core may or may not have. The
combination is spelled out in a short text called the **architecture string**.

| Letter | Adds |
|---|---|
| **RV32I** | Base 32-bit integer set: 32 registers, load/store, add/sub, logic, shifts, compare, branches, jumps. No multiply |
| **E** | Alternative base with only 16 registers, for the smallest cores |
| **M** | Integer multiply and divide |
| **A** | Atomic instructions: load-reserved/store-conditional and atomic read-modify-write |
| **F**, **D** | Single- and double-precision floating point |
| **C** | Compressed 16-bit encodings of common instructions (the counterpart of Thumb's density) |
| **Zicsr** | The CSR access instructions |

Reading the string is now a matter of reading letters off the table. "RV32IMC" means: 32-bit base,
multiply/divide, compressed instructions.

Toolchains spell the string out in the \`-march\` option. For example, ESP-IDF v6.1's build file for the small
ULP RISC-V coprocessor uses \`-march=rv32imc_zicsr_zifencei\`. Check the string your build uses rather than
assuming, because it decides which instructions exist.

A note on instruction size. Base instructions are 32 bits wide. With the C extension, 16-bit and 32-bit
instructions are mixed, and instructions need only be 2-byte aligned.

### Registers

There are 32 integer registers, \`x0\` to \`x31\`, and a separate \`pc\`. One of them is unusual: \`x0\` is
hard-wired to zero, and writes to it are discarded.

Nothing in the hardware makes any other register special. Their roles come from the calling convention, the
**ABI** (application binary interface), which is the agreement between compiled functions about who uses which
register. Tools show the ABI names, so those are the names to learn.

| Register | ABI name | Role | Saved by |
|---|---|---|---|
| \`x0\` | \`zero\` | Constant 0 | none |
| \`x1\` | \`ra\` | Return address | caller |
| \`x2\` | \`sp\` | Stack pointer | callee |
| \`x3\` | \`gp\` | Global pointer | none |
| \`x4\` | \`tp\` | Thread pointer | none |
| \`x5\` to \`x7\`, \`x28\` to \`x31\` | \`t0\` to \`t6\` | Temporaries | caller |
| \`x8\`, \`x9\`, \`x18\` to \`x27\` | \`s0\`/\`fp\`, \`s1\` to \`s11\` | Saved registers | callee |
| \`x10\` to \`x17\` | \`a0\` to \`a7\` | Arguments; \`a0\`/\`a1\` return values | caller |

Compare this with the Cortex-M table and one thing is missing: there is **no flags register**. On Arm, a compare
sets flags and a later branch tests them. On RISC-V a conditional branch compares two registers itself:
\`beq a0, a1, label\`, \`bltu t0, t1, label\`.

Calls work through \`ra\`. A call is \`jal ra, target\` (jump and link), and a return is \`jalr zero, 0(ra)\`,
which is written \`ret\`.

### Privilege modes and CSRs

RISC-V defines privilege modes. **Machine (M)** mode is always present and all-powerful. **Supervisor (S)** and
**User (U)** are optional. A small microcontroller core implements M only, or M and U.

So where does the processor keep its control state, such as whether interrupts are enabled? In **control and
status registers (CSRs)**. These live in a separate 12-bit address space, and you reach them only with special
instructions: \`csrr\` to read, \`csrw\` to write, \`csrs\`/\`csrc\` to set or clear bits.

They are *not* memory-mapped. This is a real difference from the Cortex-M, where the system registers have
ordinary memory addresses such as \`0xE000_ED28\`.

The ones in this table run the trap mechanism, which is the next topic.

| CSR | Purpose |
|---|---|
| \`mstatus\` | Global state. Bit 3 **MIE**: machine interrupts enabled. Bit 7 **MPIE**: the previous MIE, saved on trap entry. Bits 12:11 **MPP**: the previous privilege mode |
| \`mtvec\` | Trap vector base address. Low 2 bits select the mode: 0 = **direct** (every trap jumps to the base), 1 = **vectored** (interrupts jump to base + 4 × cause) |
| \`mepc\` | PC of the instruction that was interrupted or that caused the exception |
| \`mcause\` | Why: top bit 1 = interrupt, 0 = exception; the remaining bits are the cause code |
| \`mtval\` | Extra information: the faulting address, or the bad instruction. A core is allowed to always write 0 here, so check what yours provides |
| \`mie\` / \`mip\` | Per-source interrupt enable / pending bits |
| \`mscratch\` | A spare word for the trap handler, typically a pointer to a save area |

The \`mcause\` value is the one you'll decode most often, so these standard cause codes are worth recognising:

- **Interrupts**: 3 (machine software), 7 (machine timer), 11 (machine external).
- **Exceptions**: 0 (instruction address misaligned), 1 (instruction access fault), 2 (illegal instruction),
  3 (breakpoint), 4/6 (load/store address misaligned), 5/7 (load/store access fault), 8/11 (\`ecall\` from U/M
  mode).

### Taking a trap

A word on vocabulary first. On RISC-V, **trap** covers both interrupts and exceptions, and "exception" means
only the synchronous kind caused by an instruction. That's narrower than the Arm usage in the last lesson.

In machine mode, the hardware does these four things when it takes a trap, and no more (read ← as "is set
to"):

1. \`mepc\` ← PC. For an interrupt this is the instruction that had not yet run and must be resumed. For an
   exception it is the instruction that caused it.
2. \`mcause\` ← cause (and \`mtval\` ← detail).
3. \`mstatus.MPIE\` ← \`mstatus.MIE\`; \`mstatus.MIE\` ← 0 (interrupts off); \`mstatus.MPP\` ← current mode; the
   core enters machine mode.
4. PC ← address derived from \`mtvec\`. In direct mode that's the base. In vectored mode it's base + 4 × cause
   for an interrupt, but still the base for every exception.

Notice what's absent from that list. No general register is saved and nothing is pushed. Remember that a
Cortex-M pushes eight words for you. Here the handler has to do it all: save every register it will use, do its
work, restore them, and execute \`mret\`.

\`mret\` undoes step 3 and step 1. It restores MIE from MPIE (and sets MPIE to 1), returns to the mode held in
MPP, and loads PC from \`mepc\`.

Two consequences follow from this design:

- **Nesting takes extra work.** There is only one \`mepc\` and one \`mcause\`. A handler that wants to allow
  nested interrupts must save both, and \`mstatus\`, before setting MIE again.
- **Returning from an exception takes care.** For a synchronous exception such as \`ecall\`, \`mepc\` points *at*
  the instruction. A handler that wants to continue after it must add the instruction's length to \`mepc\`
  first: 4 for \`ecall\`, but 2 for a compressed instruction.`,

      {
        t: 'figure',
        caption:
          'What the hardware does on entry, and what is left to software, on the two architectures. The Cortex-M side assumes no floating-point context.',
        svg: `<svg viewBox="0 0 640 300" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <text x="165" y="24" text-anchor="middle" font-weight="bold">Cortex-M exception entry</text>
  <text x="475" y="24" text-anchor="middle" font-weight="bold">RISC-V machine-mode trap</text>
  <g fill="var(--surface)" stroke="var(--sig1)" stroke-width="1.5">
    <rect x="20" y="40" width="290" height="130"/><rect x="330" y="40" width="290" height="130"/>
  </g>
  <g fill="var(--surface)" stroke="var(--sig2)" stroke-width="1.5">
    <rect x="20" y="185" width="290" height="100"/><rect x="330" y="185" width="290" height="100"/>
  </g>
  <g fill="var(--muted)">
    <text x="32" y="60">hardware</text><text x="342" y="60">hardware</text>
    <text x="32" y="205">software</text><text x="342" y="205">software</text>
  </g>
  <text x="32" y="86">pushes r0-r3, r12, LR, PC, xPSR</text>
  <text x="32" y="110">loads PC from the vector table</text>
  <text x="32" y="134">sets LR to an EXC_RETURN code</text>
  <text x="32" y="158">switches to handler mode, MSP</text>
  <text x="342" y="86">mepc = PC; mcause (and mtval)</text>
  <text x="342" y="110">MPIE = MIE, then MIE = 0</text>
  <text x="342" y="134">MPP = previous mode</text>
  <text x="342" y="158">PC = address from mtvec</text>
  <text x="32" y="232">handler is a plain C function</text>
  <text x="32" y="256">returns like any C function</text>
  <text x="342" y="232">stub saves ra, t0-t6, a0-a7</text>
  <text x="342" y="256">restores them, then mret</text>
</svg>`,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'In machine mode, `mstatus.MIE` is 1 when an interrupt is taken. Inside the handler, before it changes anything, what do MIE and MPIE read?',
            kind: 'arch',
            choices: [
              {
                t: 'MIE = 0, MPIE = 1',
                ok: true,
                why: 'Entry copies MIE into MPIE and then clears MIE, so the old enable is saved and interrupts are off while the handler runs.',
              },
              {
                t: 'MIE = 1, MPIE = 1',
                why: 'The hardware turns interrupts off on entry. If they stayed on, a second trap could overwrite mepc and mcause straight away.',
              },
              {
                t: 'MIE = 0, MPIE = 0',
                why: 'MPIE is where the previous enable is kept so that mret can restore it. Clearing both would lose that information.',
              },
              {
                t: 'MIE = 1, MPIE = 0',
                why: "This swaps the two bits' roles. The previous state goes into MPIE, and the live enable is the one cleared.",
              },
            ],
          },
          {
            q: '`mtvec` holds `0x0001_0001` (vectored mode, base `0x0001_0000`). An illegal-instruction exception (cause 2) is taken. Where does execution continue?',
            kind: 'arch',
            choices: [
              {
                t: '`0x0001_0000`',
                ok: true,
                why: 'Vectored mode spreads only interrupts across slots. Every exception goes to the base, and the handler reads mcause to tell them apart.',
              },
              {
                t: '`0x0001_0008`',
                why: 'That is base + 4 × 2, the rule for interrupts. This trap is an exception, which vectored mode does not spread out.',
              },
              {
                t: '`0x0001_0002`',
                why: 'Slots are 4 bytes apart, and in any case exceptions do not get a slot of their own.',
              },
              {
                t: '`0x0001_0001`',
                why: 'The low two bits are the mode field. They are not part of the address the core jumps to.',
              },
            ],
          },
        ],
      },

      {
        t: 'widget',
        name: 'interrupt-flow',
        props: { arch: 'riscv' },
        title: 'A RISC-V machine-mode trap',
        caption:
          'Step through it and list, in order, every CSR the hardware writes. Then list what the software prologue has to save.',
      },

      {
        t: 'code',
        lang: 'asm',
        status: 'reviewed',
        caption:
          'The shape of a minimal direct-mode trap entry. It saves only the caller-saved registers before calling C.',
        code: R`trap_entry:
    addi  sp, sp, -64          # make room on the interrupted code's stack
    sw    ra,  0(sp)           # save every register a C function may overwrite:
    sw    t0,  4(sp)           #   ra, t0-t6, a0-a7 (16 words)
    sw    t1,  8(sp)
    # ... t2, a0-a7, t3-t6 saved the same way ...
    csrr  a0, mcause           # first argument: why
    csrr  a1, mepc             # second argument: where
    call  trap_handler_c       # C code decides what to do; returns new mepc in a0
    csrw  mepc, a0
    # ... restore t1-t6, a0-a7 ...
    lw    t0,  4(sp)
    lw    ra,  0(sp)
    addi  sp, sp, 64
    mret                       # MIE <- MPIE, pc <- mepc`,
        explain: [
          {
            lines: '2-5',
            md: 'This is the work a Cortex-M does in hardware. Here you can see it, and it costs instructions and time. A compiler emits the equivalent for functions marked `__attribute__((interrupt))`.',
          },
          {
            lines: '7-8',
            md: "CSRs are read with `csrr` into ordinary registers. They aren't memory-mapped, so they can't be loaded from an address.",
          },
          {
            lines: '9',
            md: "The C function is a normal function, so it preserves the callee-saved registers `s0` to `s11` itself. That's why the stub doesn't need to save them.",
          },
          {
            lines: '15',
            md: '`mret` is the only way back. A plain `ret` would jump to whatever `ra` holds and leave interrupts disabled.',
          },
        ],
      },

      `### Interrupt controllers

A chip has many peripheral interrupt sources. How do they all reach the core? The specification itself defines
only three standard machine interrupt inputs: software, timer and external (bits 3, 7 and 11 of
\`mie\`/\`mip\`, matching their cause codes). Bits 16 and above are left for each platform to use as it likes.

So the work of handling many sources is done by controllers outside the core. On the Cortex-M that job belongs
to the NVIC, which is part of the core. On RISC-V the classic companions are separate blocks:

- **CLINT** (core-local interruptor): memory-mapped \`mtime\` and \`mtimecmp\` registers that raise the timer
  interrupt when time reaches the compare value, and a software-interrupt bit.
- **PLIC** (platform-level interrupt controller): this gathers many peripheral sources into the one external
  interrupt. Each source has a priority and an enable. The handler *claims* the highest-priority pending source
  by reading a register, services it, and writes the same number back to signal *completion*.

Microcontroller vendors often replace these with their own controllers that add per-interrupt vectors and
preemption levels. Do not assume a standard PLIC and CLINT on a given chip. Read the interrupt chapter of its
reference manual.

## RISC-V on the course platforms

**ESP32 family.** The original ESP32 and the ESP32-S3 use Xtensa cores (two of them). The **ESP32-C3 and
ESP32-C6 are RISC-V**, single core, with CPU frequencies up to 160 MHz. As the boot lesson said, their ROM loads
the second-stage bootloader from flash offset \`0x0\`, not \`0x1000\`.

ESP-IDF hides most of the difference. You meet RISC-V in panic dumps (which list MEPC, MCAUSE, MTVAL and the
ABI-named registers), in the debugger, and in any assembly or \`naked\` functions.

**MAX78000.** Besides the Cortex-M4 there is a RISC-V core. It doesn't start by itself: the Arm core must set
it up and hand over. The two cores share peripherals and coordinate through inter-core semaphores, and the
RISC-V core is debugged through a separate JTAG port. The MSDK device header has a separate interrupt map for
it.

Which RV32 variant and extensions it implements is a user-guide item that this course has not verified (Analog
Devices' documents could not be read when the facts were checked). Look it up before writing code for it.`,

      {
        t: 'check',
        questions: [
          {
            q: 'A machine-timer handler increments a tick counter and returns with `mret`, but never writes a new value to `mtimecmp`. What happens next?',
            kind: 'arch',
            choices: [
              {
                t: 'The interrupt is taken again at once, without end',
                ok: true,
                why: 'The CLINT raises the timer interrupt when time reaches the compare value, and time is still past it. As soon as mret sets MIE again, the interrupt is taken again, and the main code never runs.',
              },
              {
                t: 'The next tick arrives one period later as usual',
                why: 'Nothing has moved the compare point. Time is still past it, so the condition that raised the interrupt is still true.',
              },
              {
                t: 'The CLINT clears it, so no more ticks arrive',
                why: 'The interrupt follows the comparison of time with the compare value. Returning from the handler does not change either of them.',
              },
              {
                t: 'mret fails, because the interrupt is still pending',
                why: 'mret returns normally. The trouble comes right after it, when MIE is set again and the request is still there.',
              },
            ],
          },
        ],
      },

      {
        t: 'worked',
        title: 'Setting up a vectored trap table in a safe order',
        problem:
          'You are bringing up interrupts on a RISC-V core with the standard machine-mode trap scheme. Your vector table is at `0x0002_0000`, and each slot holds one 4-byte jump instruction. You need the machine timer and machine external interrupts. Work out the value for `mtvec`, the slot address for each source, and the order of the CSR writes so that no interrupt can arrive before its handler is in place.',
        steps: [
          {
            ask: 'What value goes into mtvec?',
            md: 'Base `0x0002_0000` with mode 1 (vectored) in the low two bits: **`0x0002_0001`**.',
          },
          {
            ask: 'Which slot does each interrupt use?',
            md: "Base + 4 × cause. Machine timer (7): `0x0002_0000` + 28 = **`0x0002_001C`**. Machine external (11): `0x0002_0000` + 44 = **`0x0002_002C`**. Each slot must hold a jump to that handler's entry stub.",
          },
          {
            ask: 'Where do exceptions go?',
            md: 'Every exception goes to the base, **`0x0002_0000`**, because vectored mode spreads only interrupts. So the first slot has to jump to a general exception handler that reads mcause.',
          },
          {
            ask: 'In what order do you write the CSRs?',
            md: 'First fill the table, then write `mtvec`, then set the per-source enables in `mie` (bits 7 and 11), and set `mstatus.MIE` **last**. While MIE is 0, nothing can trap through a half-built table. Program the timer compare value before you enable bit 7, so the first timer interrupt comes when you expect it.',
          },
        ],
        takeaway:
          'Vectored mode sends interrupt i to base + 4 × i and every exception to the base. Whatever the scheme, enable interrupts globally last, after every vector and handler they can reach is in place.',
      },

      {
        t: 'callout',
        kind: 'safe',
        title: 'Testing trap handlers without hanging a working system',
        md: `A trap-handler bug rarely damages hardware, but it can stop a working device: a handler that never advances \`mepc\` traps forever, and one that returns with the wrong registers corrupts whatever it interrupted.

- Try a new handler on a development board under the debugger, with a breakpoint in the handler, before it goes near a device that controls anything.
- Trigger each cause on purpose (an \`ecall\`, an illegal instruction, a timer compare) and check that execution resumes where you expect.
- Keep a watchdog running during these tests if your chip has one, so a handler that loops brings the board back through a reset instead of leaving it stuck.`,
      },

      {
        t: 'predict',
        q: 'A RISC-V trap handler written in C is declared as an ordinary function (no interrupt attribute, no assembly stub) and installed directly in `mtvec`. It increments a counter and returns. What happens?',
        choices: [
          {
            t: 'It works: hardware saves and restores registers as on Cortex-M',
            why: 'Go back over the four steps of trap entry. Which general registers did the hardware save for you?',
          },
          {
            t: 'The interrupted code resumes wrongly and interrupts stay disabled',
            ok: true,
            why: 'An ordinary function gets three things wrong here. It ends with ret, which jumps to ra, and ra still belongs to the interrupted code. It clobbers caller-saved registers. And it never executes mret.',
          },
          {
            t: 'The CPU refuses to enter a handler without the attribute',
            why: "The hardware jumps to whatever address the trap vector holds. It can't inspect how the code at that address was compiled.",
          },
        ],
        reveal:
          "The failure is intermittent, because it depends on what the interrupted code had in its temporaries and in ra at that instant. This is the single most important behavioural difference from Cortex-M. There, a handler is a C function. Here, something must make it one: an assembly stub like the one above, or the compiler's interrupt attribute.",
      },

      {
        t: 'callout',
        kind: 'mistake',
        title: 'Looking for a flags register',
        md: "If you come from Arm, you'll probably search a RISC-V register dump for N, Z, C, V. There are none. Comparisons happen inside the branch instruction, and carry is computed explicitly with `sltu` when multi-word arithmetic needs it. In disassembly, read the branch itself to see the condition.",
      },

      {
        t: 'callout',
        kind: 'decision',
        title: 'Does the architecture matter for your application?',
        md: 'For C application code, rarely, because the compiler and the vendor SDK hide it. It does matter for start-up code, interrupt entry, context switches, fault diagnosis, reading disassembly during reverse engineering, and anything timing-critical. So choose a chip for its peripherals, memory, power, tools and security features first. Then learn the architecture it happens to bring.',
      },

      `## Worked example: decoding a trap

Let's decode a crash the way we did for the Cortex-M, this time from CSRs. A panic dump on a RISC-V MCU shows:

\`\`\`
MEPC    : 0x42001a3c   RA : 0x42001a20   SP : 0x3fc91f40
MCAUSE  : 0x00000007   MTVAL : 0x00000004
\`\`\`

Start with \`mcause\`, because it tells you how to read the rest.

- **\`mcause\`.** The top bit is 0, so this is an exception, not an interrupt. The code is 7, which is a store
  access fault.
- **\`mtval\`** = 4. That's the address the store tried to write. Address 4 is a null pointer plus an offset of
  4, which typically means writing the second field of a struct through a \`NULL\` pointer.
- **\`mepc\`** = \`0x4200_1A3C\`. This is the store instruction. Look it up with \`addr2line\` or the debugger.
- **\`ra\`** = \`0x4200_1A20\`. The current function was called from just before that address (or this is the same
  function, if it has made no calls yet).

One warning about step one. Had \`mcause\` been \`0x8000_0007\`, the top bit would mark an interrupt, and code 7
would mean the machine timer. The same number means different things depending on that bit, so always check the
bit first.`,

      {
        t: 'worked',
        title: 'Returning from an ecall handler',
        problem:
          'A small system-call handler runs in machine mode. On entry it reads `mcause = 0x0000_000B`, `mepc = 0x4200_0A10` and `mstatus = 0x0000_1880`. The `ecall` at `mepc` is the full-size 32-bit instruction. What happened, what was the state before the trap, and what must the handler write before `mret` so the program carries on after the call?',
        steps: [
          {
            ask: 'Interrupt or exception, and which one?',
            md: 'The top bit is 0, so it is an exception. Code 0xB = 11 is **ecall from M mode**.',
          },
          {
            ask: 'What does mstatus say about the moment before the trap?',
            md: '`0x1880` has bits 12, 11 and 7 set. MIE (bit 3) is 0, as the hardware left it. MPIE (bit 7) is 1, so interrupts **were enabled** before the trap. MPP (bits 12:11) is 0b11, so the code was running in **machine mode**, which agrees with the cause.',
          },
          {
            ask: 'Where should execution resume?',
            md: '`mepc` points at the ecall itself, and returning there would run it again and trap forever. The instruction is 4 bytes long, so the handler writes **`mepc = 0x4200_0A14`**.',
          },
          {
            ask: 'What does mret then do?',
            md: 'MIE ← MPIE = 1 (interrupts back on), MPIE ← 1, the mode comes from MPP (machine), and PC ← `0x4200_0A14`, the instruction after the call.',
          },
        ],
        takeaway:
          'Decode mcause first, then read mstatus for the state before the trap, then decide where to resume. To step over an exception, add the length of the trapping instruction: 4 for a full-size instruction, 2 for a compressed one.',
      },

      {
        t: 'exercise',
        prompt: `A RISC-V core reports \`mcause = 0x8000000B\`. Is this an interrupt or an exception, and which standard cause is it? Answer with the cause's usual name.`,
        hints: [
          'The value has two parts that mean different things. Which single bit do you have to look at before the number means anything?',
          'The most significant bit tells interrupts apart from exceptions. In this value it is set.',
          'The low bits are 0xB, which is 11. Look up interrupt code 11 in the list of standard cause codes above.',
        ],
        answer: {
          type: 'text',
          accept: ['external'],
          nudge: 'Top bit set means interrupt; then decode the number 11.',
        },
        solution: `The top bit is set, so this is an **interrupt**. The remaining bits give code 11, which is the **machine external interrupt**. That's the one driven by the platform's interrupt controller on behalf of a peripheral. So the handler's next job is to ask that controller which source it was.`,
      },

      `## Putting it together: compare interrupt entry on the two architectures

You now have both models, so compare what interrupt entry costs on each. On Cortex-M the hardware always stacks
eight words. On RISC-V a hand-written handler for a simple event can save only the two or three registers it
uses.

Describe one situation where each approach has lower latency, and one where each is more error-prone.

Then explain why a RISC-V RTOS port must save all 31 registers on a context switch, but only the caller-saved
set when calling a C interrupt handler.`,

      {
        t: 'refs',
        items: [
          {
            title: 'RISC-V ISA manual (unprivileged and privileged specifications, source)',
            url: 'https://github.com/riscv/riscv-isa-manual',
            note: 'The privileged volume\'s "Machine-Level ISA" chapter defines every CSR in this lesson.',
          },
          { title: 'RISC-V specifications index', url: 'https://riscv.org/specifications/' },
          {
            title: 'ESP-IDF SoC capability files (which chips are RISC-V)',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/components/soc/esp32c3/include/soc/Kconfig.soc_caps.in',
          },
          {
            title: 'MSDK User Guide (RISC-V core on the MAX78000)',
            url: 'https://github.com/analogdevicesinc/msdk/blob/main/USERGUIDE.md',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'What does the architecture string RV32IMC tell you?',
        kind: 'arch',
        choices: [
          {
            t: '32-bit base integer set, multiply/divide, compressed encodings',
            ok: true,
            why: 'RV32I is the base, and each letter after it names one standard extension: M for multiply and divide, C for compressed.',
          },
          {
            t: '32 registers, an integrated memory controller and a cache',
            why: 'The letters are the names of instruction-set extensions. They do not stand for hardware features such as memory controllers.',
          },
          {
            t: 'A 32-bit core with interrupts, MPU and cache',
            why: 'None of those features is what these letters denote. The letters only describe instruction-set extensions.',
          },
        ],
      },
      {
        q: 'On trap entry in machine mode, where does a RISC-V core save the interrupted PC?',
        kind: 'arch',
        choices: [
          {
            t: 'In the mepc CSR',
            ok: true,
            why: 'Nothing is pushed to memory. The return address is held in a control register until mret loads it back into PC.',
          },
          {
            t: 'On the stack, with seven other registers',
            why: "That's the other architecture's automatic stacking. This one writes nothing to memory on entry.",
          },
          {
            t: 'In ra (x1)',
            why: "The hardware leaves ra untouched, so it still holds the interrupted code's own return address.",
          },
        ],
      },
      {
        q: 'How does RISC-V code perform "branch if a < b"?',
        kind: 'code',
        choices: [
          {
            t: 'With one instruction that compares two registers and branches',
            ok: true,
            why: 'The compare and the branch are fused into one instruction, because there is no status register to hold a comparison result in between.',
          },
          {
            t: 'With a compare instruction that sets flags, followed by a conditional branch',
            why: "That two-step scheme needs a flags register to carry the result from one instruction to the next, and this architecture doesn't have one.",
          },
          {
            t: 'By subtracting and testing the carry flag',
            why: 'This architecture has no carry flag to test, so that approach has nothing to work with.',
          },
        ],
      },
      {
        q: 'Which of these chips have RISC-V CPUs, according to the ESP-IDF sources?',
        kind: 'arch',
        choices: [
          {
            t: 'ESP32-C3 and ESP32-C6',
            ok: true,
            why: 'Both are single-core RISC-V parts. The original ESP32 and the S3 are Xtensa.',
          },
          {
            t: 'ESP32 and ESP32-S3',
            why: 'Those two are the dual-core Xtensa members of the family, so they are the ones that are not RISC-V.',
          },
          {
            t: 'All chips with "ESP32" in the name',
            why: "The family spans two different CPU architectures, and the name doesn't tell you which one a chip has.",
          },
        ],
      },
      {
        q: 'A handler for an `ecall` exception returns with `mret` without changing `mepc`. What happens?',
        kind: 'code',
        choices: [
          {
            t: 'The same ecall executes again, trapping forever',
            ok: true,
            why: 'For a synchronous exception, mepc points at the trapping instruction itself. Returning there runs it again, and it traps again.',
          },
          {
            t: 'Execution continues with the instruction after the ecall',
            why: "For that to happen, the handler has to advance the saved PC by the instruction length. The hardware doesn't do it for you.",
          },
          {
            t: 'The core switches to user mode permanently',
            why: 'The mode that mret restores comes from the saved previous-privilege field. It has nothing to do with where execution resumes.',
          },
        ],
      },
      {
        q: '`mtvec` holds `0x0001_0001` (vectored mode, base `0x0001_0000`). A machine timer interrupt (cause 7) is taken. Where does execution continue?',
        kind: 'arch',
        choices: [
          {
            t: '`0x0001_001C`',
            ok: true,
            why: 'In vectored mode an interrupt jumps to base + 4 × cause. Here that is 0x10000 + 28, and 28 is 0x1C.',
          },
          {
            t: '`0x0001_0000`',
            why: "That's where every trap goes in direct mode, and where exceptions go in vectored mode. But this trap is an interrupt, and the mode bits say vectored.",
          },
          {
            t: '`0x0001_0007`',
            why: 'Each vector slot holds a 4-byte jump instruction, so the slots are 4 bytes apart, not 1 byte apart.',
          },
          {
            t: '`0x0001_0001`',
            why: 'The low two bits of mtvec are the mode field. They are not part of the address the core jumps to.',
          },
        ],
      },
      {
        q: "What is special about the MAX78000's RISC-V core at power-up?",
        kind: 'arch',
        choices: [
          {
            t: 'It does not run until the Arm core sets it up and starts it',
            ok: true,
            why: 'The Cortex-M4 is the boot core. The second core only starts when firmware on the Arm side starts it.',
          },
          {
            t: 'It boots first and then releases the Arm core from reset',
            why: 'The order is the reverse of that. The vendor documentation describes the Arm core as the one that starts the other.',
          },
          {
            t: 'It runs the same binary as the Arm core in parallel',
            why: "The two cores have different instruction sets, so they can't execute the same machine code.",
          },
        ],
      },
    ],
  },
] satisfies Lesson[];
