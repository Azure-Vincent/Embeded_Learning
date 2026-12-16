// Firmware engineering, part C: build pipeline and debugging tools, cross toolchains, testing.
// Tool output quoted in these lessons was produced with GCC 13.3 / Binutils 2.42 on x86-64 Linux in this repository.
import { clSanitizerFix, clParseTests } from './clabs.ts';
import type { Lesson } from '../../core/types.ts';

const C = String.raw;

/* ============================================================== 7. Compile, link, debug */
const build: Lesson = {
  id: 'fw-build',
  title: 'Compilation, linking and the tools that inspect the result',
  minutes: 75,
  summary:
    'You will see what each build stage produces and learn to read object files, symbols, sections and the map file. We then look at why code behaves differently when it is optimised, and how warnings, static analysis and sanitizers find bugs before the hardware does.',
  skills: ['fw-toolchain-inspect', 'fw-link-errors', 'fw-sanitizers'],
  blocks: [
    `## Why the build stages matter

When you build firmware, you aren't running one program. You're running a sequence of separate ones: a preprocessor, a compiler, an assembler and a linker. Once you know what each one produces, build errors become readable, and you can see where the tools are able to find bugs for you.

Here are three messages that most firmware developers meet in their first month:

\`\`\`
undefined reference to \`hal_uart_write'
multiple definition of \`counter'; first defined here
region \`RAM' overflowed by 1200 bytes
\`\`\`

None of them comes from the compiler, and none points at a line of C. They come from the **linker**, a different program with a different view of your code. The linker doesn't see statements. It sees *symbols* (the names of functions and variables) and *sections* (named blocks of code or data). If you read each message with the linker's job in mind, it tells you exactly what is wrong.

In this lesson we use the host compiler on real files, so you can run every command yourself. The same tools exist for each target with a prefix: \`arm-none-eabi-nm\`, \`riscv32-esp-elf-objdump\` and so on.`,

    `## The four stages of a build

What we casually call "compiling" is four programs run one after the other. \`gcc\` itself is a driver: its job is to call them in order.

| Stage | Tool | Input → output | Stop here with |
|---|---|---|---|
| 1. Preprocess | \`cpp\` | \`.c\` + headers → one expanded C file (a *translation unit*) | \`gcc -E\` |
| 2. Compile | \`cc1\` | translation unit → assembly text | \`gcc -S\` |
| 3. Assemble | \`as\` | assembly → **object file** \`.o\` (machine code with holes) | \`gcc -c\` |
| 4. Link | \`ld\` | objects + libraries + linker script → executable (**ELF**) | (default) |

Let's follow one small file through all four:`,
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption: 'stages.c',
      code: C`#include <stdint.h>
#define LED_PIN 5u
#define BIT(n) (1u << (n))

uint32_t led_mask(void)
{
    return BIT(LED_PIN);
}`,
    },
    `**Preprocess** (\`gcc -E -P stages.c\`). The output starts with the contents of \`<stdint.h>\`, and after that the function has become

\`\`\`c
uint32_t led_mask(void)
{
    return (1u << (5u));
}
\`\`\`

The macros are gone. The compiler proper never sees \`LED_PIN\` or \`BIT\`, only the text they expanded to. That's why a macro error is reported at the place the macro was *used*, and why \`-E\` is the tool to reach for when you need to debug a macro.

**Compile** (\`gcc -O1 -S\`). The function body, in x86-64 assembly, is

\`\`\`
led_mask:
	movl	$32, %eax
	ret
\`\`\`

Notice there's no shift instruction. The compiler worked the shift out at compile time: \`1 << 5\` is the constant 32, so the code loads 32 and returns. On a Cortex-M the same source becomes \`movs r0, #32\` / \`bx lr\`.

**Assemble** (\`gcc -c\`). This produces the object file, which we can then inspect:

\`\`\`
$ file stages.o
stages.o: ELF 64-bit LSB relocatable, x86-64, version 1 (SYSV), not stripped
$ nm stages.o
0000000000000000 T led_mask
\`\`\`

The word to notice is *relocatable*. It means the code has no final address yet: \`led_mask\` sits at offset 0 of this file's \`.text\` section, and that's all the file knows. Deciding where it really goes is the linker's job, the fourth stage, which we come to below.`,
    {
      t: 'figure',
      caption:
        'The four programs that gcc runs in turn, what each one hands to the next, and the flag that stops the build after it.',
      svg: `<svg viewBox="0 0 680 210" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
<text x="85" y="38" text-anchor="middle">stages.c + headers</text>
<path d="M85 44V56" stroke="currentColor" fill="none"/><path d="M80 52L85 60L90 52Z" fill="currentColor"/>
<text x="580" y="18" text-anchor="middle">other objects, libraries</text>
<text x="580" y="38" text-anchor="middle">and the linker script</text>
<path d="M580 44V56" stroke="currentColor" fill="none"/><path d="M575 52L580 60L585 52Z" fill="currentColor"/>
<rect x="20" y="60" width="130" height="52" rx="6" fill="var(--surface)" stroke="currentColor"/>
<rect x="185" y="60" width="130" height="52" rx="6" fill="var(--surface)" stroke="currentColor"/>
<rect x="350" y="60" width="130" height="52" rx="6" fill="var(--surface)" stroke="currentColor"/>
<rect x="515" y="60" width="130" height="52" rx="6" fill="var(--copper-soft)" stroke="currentColor"/>
<text x="85" y="82" text-anchor="middle" font-weight="bold">1. Preprocess</text>
<text x="85" y="101" text-anchor="middle" fill="var(--muted)">cpp</text>
<text x="250" y="82" text-anchor="middle" font-weight="bold">2. Compile</text>
<text x="250" y="101" text-anchor="middle" fill="var(--muted)">cc1</text>
<text x="415" y="82" text-anchor="middle" font-weight="bold">3. Assemble</text>
<text x="415" y="101" text-anchor="middle" fill="var(--muted)">as</text>
<text x="580" y="82" text-anchor="middle" font-weight="bold">4. Link</text>
<text x="580" y="101" text-anchor="middle" fill="var(--muted)">ld</text>
<path d="M150 86H179M315 86H344M480 86H509" stroke="currentColor" fill="none"/>
<path d="M177 81L185 86L177 91ZM342 81L350 86L342 91ZM507 81L515 86L507 91Z" fill="currentColor"/>
<path d="M85 112V122M250 112V122M415 112V122M580 112V122" stroke="currentColor" fill="none"/>
<text x="85" y="140" text-anchor="middle">expanded C text</text>
<text x="250" y="140" text-anchor="middle">assembly text</text>
<text x="415" y="140" text-anchor="middle">object file (.o)</text>
<text x="580" y="140" text-anchor="middle">ELF image</text>
<text x="85" y="160" text-anchor="middle" fill="var(--muted)">gcc -E</text>
<text x="250" y="160" text-anchor="middle" fill="var(--muted)">gcc -S</text>
<text x="415" y="160" text-anchor="middle" fill="var(--muted)">gcc -c</text>
<text x="580" y="160" text-anchor="middle" fill="var(--muted)">(default)</text>
<text x="340" y="196" text-anchor="middle" fill="var(--muted)">Stages 1 to 3 run once per .c file. The linker runs once, on all the objects.</text>
</svg>`,
    },

    `## What is inside an object file: sections and symbols

An object file is a set of **sections** plus a **symbol table**. The sections hold the content, sorted by kind, and the symbol table lists the names. The sort matters on a microcontroller because each kind ends up in a different type of memory:

| Section | Contains | On an MCU it lives in |
|---|---|---|
| \`.text\` | machine code | flash |
| \`.rodata\` | \`const\` data, string literals | flash |
| \`.data\` | variables with a non-zero initial value | RAM, **with a copy of the initial values in flash** |
| \`.bss\` | variables that start as zero | RAM (occupies no space in the image) |

To see this for real, here's a file with one variable of each kind:`,
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption: 'sect.c: the comment on each line says which section that object ends up in',
      code: C`#include <stdint.h>
#include <stdio.h>

uint32_t calibration = 1234;           /* initialised, writable  -> .data   */
uint32_t sample_count;                 /* zero-initialised       -> .bss    */
uint8_t rx_buffer[1024];               /* zero-initialised       -> .bss    */
const uint16_t crc_table[4] = { 0x0000, 0x1021, 0x2042, 0x3063 };   /* read-only -> .rodata */

int main(void)
{
    rx_buffer[0] = (uint8_t)calibration;
    sample_count += crc_table[1] + rx_buffer[0];
    printf("%lu\n", (unsigned long)sample_count);
    return 0;
}`,
    },
    `Compile it with \`gcc -std=c11 -O1 -c sect.c\` and ask two tools about the result:

\`\`\`
$ size sect.o
   text	   data	    bss	    dec	    hex	filename
    169	      4	   1028	   1201	    4b1	sect.o
$ nm -S sect.o
0000000000000000 r .LC0
                 U __printf_chk
0000000000000000 0000000000000004 D calibration
0000000000000000 0000000000000008 R crc_table
0000000000000000 000000000000004c T main
0000000000000000 0000000000000400 B rx_buffer
0000000000000400 0000000000000004 B sample_count
\`\`\`

**Reading \`size\`.** One thing to watch: the "text" column counts \`.text\` **plus** \`.rodata\`, that is, everything that goes to flash and is read-only. (On this PC build it also includes the unwind tables in \`.eh_frame\`, which a typical MCU build doesn't have.) "data" is the 4 bytes of \`calibration\`, and "bss" is 1024 + 4: the buffer and the counter.

From those three columns you can work out the two numbers you care about on a microcontroller:

- **Flash used** = text + data (code, constants, and the initial values of \`.data\`).
- **RAM used** = data + bss, plus stack and heap, which \`size\` does not show.

**Reading \`nm\`.** Each line gives an address (or offset), a size if you pass \`-S\`, a **type letter** and the name. The letter tells you which section the symbol is in:

| Letter | Meaning |
|---|---|
| \`T\` / \`t\` | code in \`.text\` |
| \`D\` / \`d\` | initialised data |
| \`B\` / \`b\` | zero-initialised data |
| \`R\` / \`r\` | read-only data |
| \`U\` | **undefined**: used here, defined somewhere else |

The case of the letter carries a second piece of information. **Upper case means global**: the symbol has external linkage, so other object files can see it. **Lower case means local**: the symbol is \`static\`, and the linker leaves it out when it matches names across files.`,
    {
      t: 'callout',
      kind: 'hw',
      title: 'Why .data needs start-up code',
      md: `The table said \`.data\` lives in RAM with a copy in flash. Here's why it needs both. \`calibration\` must be writable, so it lives in RAM, but RAM holds random contents at power-on. So where does 1234 come from?

Its initial value is stored in flash, and **start-up code that runs before \`main\`** copies the whole \`.data\` image from flash to RAM and fills \`.bss\` with zeros. On a PC the operating system's loader does this for you. On a microcontroller it's a dozen lines in the startup file, driven by addresses the linker script exports.

If that code is missing or the linker script is wrong, initialised globals contain garbage while everything else looks fine. That's a classic bring-up bug (see the troubleshooting list).`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'You add `static uint16_t s_retries = 3;` at file scope in `sect.c` and compile it again. Which type letter does `nm sect.o` show for `s_retries`?',
          kind: 'code',
          choices: [
            {
              t: '`d`: local, initialised data',
              ok: true,
              why: 'The initial value is not zero, so the variable goes in `.data`, and `static` gives it internal linkage, which `nm` shows in lower case.',
            },
            {
              t: '`D`: global, initialised data',
              why: 'The section is right, but `static` takes the name out of cross-file matching, and `nm` marks such a symbol in lower case.',
            },
            {
              t: '`b`: local, zero-initialised data',
              why: 'Only variables that start as zero go in `.bss`. A starting value of 3 has to be stored in the image so it can be copied in at start-up.',
            },
            {
              t: '`r`: local, read-only data',
              why: 'The variable is not `const`, so the program can write it, and writable data cannot be placed in a read-only section.',
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: 'Budgeting RAM before you grow a buffer',
      problem: `\`arm-none-eabi-size\` on a firmware ELF prints \`text 23480\`, \`data 312\`, \`bss 9640\`. The part has 32 KiB (32 768 bytes) of flash and 16 KiB (16 384 bytes) of RAM. The design reserves 2 KiB (2048 bytes) of RAM for the stack and wants another 1 KiB (1024 bytes) kept free as margin. You want to grow a zero-initialised log buffer from 1 KiB to 4 KiB. These are illustrative numbers. Does the change fit, and what does it cost in flash?`,
      steps: [
        {
          ask: 'How much flash and RAM does the current image use?',
          md: `Flash = text + data = 23 480 + 312 = **23 792 bytes** of 32 768. Static RAM = data + bss = 312 + 9640 = **9952 bytes** of 16 384.`,
        },
        {
          ask: 'The buffer is zero-initialised. Which columns change, and by how much?',
          md: `A zero-initialised buffer lives in \`.bss\`, so only bss grows: by 4096 − 1024 = **3072 bytes**, to 12 712. Text and data do not change, so flash stays at **23 792 bytes**. \`.bss\` takes no space in the image.`,
        },
        {
          ask: 'Add the stack and the margin. Is there room?',
          md: `Static RAM becomes 312 + 12 712 = 13 024 bytes. With the stack and the margin: 13 024 + 2048 + 1024 = **16 096 bytes**, which is under 16 384 with **288 bytes** to spare.`,
        },
        {
          ask: 'Why do this sum yourself, when the linker would complain if RAM overflowed?',
          md: `The linker only checks what it places: \`.data\` and \`.bss\`. The stack is not a section it sizes, so an image whose static data leaves too little stack still links. On the board a stack that runs out can then grow into the variables below it and corrupt them without any error message. The arithmetic above is the only check you have until you measure stack use.`,
        },
      ],
      takeaway: `The larger buffer fits, with 288 bytes left after the stack and the margin, and it costs no flash. The method carries over: flash is text + data, RAM is data + bss + stack (+ heap), and a successful link says nothing about the stack.`,
    },

    `### How symbols connect one file to another

A real program is many object files, and the symbol table is how they find each other. Here is \`nm\` on the application module of this section's example (\`examples/firmware-eng/src/app.c\`, compiled alone with \`-O1\`), with the string-literal labels trimmed out:

\`\`\`
                 U __stack_chk_fail
000000000000002d T app_init
0000000000000346 T app_lock_state
000000000000008d T app_on_rx_byte
00000000000000aa T app_poll
0000000000000351 T app_rx_dropped
                 U hal_gpio_write
                 U hal_init
                 U hal_millis
                 U hal_uart_read
                 U hal_uart_write
                 U line_feed
                 U line_init
                 U lock_dispatch
                 U lock_init
                 U lock_latch_open
                 U lock_state_name
                 U rb_get
                 U rb_init
                 U rb_put
0000000000000000 t reply
0000000000000020 b s_line
0000000000000000 b s_lock
0000000000000050 b s_rx
0000000000000080 b s_rx_storage
                 U strcmp
                 U strlen
                 U strncmp
\`\`\`

This one listing shows you the module's architecture, and a tool has verified it for you. Let's read it with the letter table in hand:

- There are five \`T\` symbols, and they are exactly the public functions declared in \`app.h\`.
- \`reply\` is \`t\` and the four state variables are \`b\`. Lower case means \`static\`, so they are private to this file.
- The \`U\` list is everything the module depends on: the HAL, the three services, three C library functions, and \`__stack_chk_fail\`, which the compiler itself added for this host's default stack protector. There is no \`U\` for anything in a layer above.
- \`handle_line\` and \`pin_matches\` don't appear at all. They were \`static\`, and the optimiser inlined them into \`app_poll\`.

Now we can say precisely what the **linker's job** is. It matches every \`U\` with exactly one definition, places all sections at their final addresses, and then patches the holes in the code with those addresses. Those holes are called *relocations*, and they are the "holes" in "machine code with holes" from the stage table.`,

    {
      t: 'predict',
      q: 'The Makefile links `app.o`, `ringbuf.o`, `line_rx.o` and `lock.o` into a program but, by mistake, no `hal_*.c` file. Which stage fails, and how?',
      choices: [
        {
          t: 'The linker, with "undefined reference" for each `hal_` function',
          ok: true,
          why: 'Each file compiled fine on its own, because `hal.h` declared the functions. The linker is the only stage that goes looking for their definitions, and none of the objects has them.',
        },
        {
          t: 'The compiler, when it reaches the first `hal_` call in `app.c`',
          why: 'To compile a call, the compiler only needs a declaration, and `hal.h` provides those. It has no idea which other files will be linked later.',
        },
        {
          t: 'Nothing fails: the unresolved calls are linked as empty functions and do nothing at run time',
          why: 'A call needs a target address. With no definition there is no address to patch in, so the linker refuses to produce an image at all.',
        },
        {
          t: 'The preprocessor, because `hal.h` has no matching `.c` file',
          why: 'The preprocessor only pastes text. It has no notion that a header should have an implementation somewhere.',
        },
      ],
      reveal:
        "This is the real output of that link in this repository:\n\n```\n/usr/bin/ld: /tmp/cc7WfsJC.o: in function `reply':\napp.c:(.text+0x15): undefined reference to `hal_uart_write'\n/usr/bin/ld: /tmp/cc7WfsJC.o: in function `app_init':\napp.c:(.text+0x36): undefined reference to `hal_init'\napp.c:(.text+0x75): undefined reference to `hal_gpio_write'\n/usr/bin/ld: /tmp/cc7WfsJC.o: in function `app_poll':\napp.c:(.text+0xcb): undefined reference to `hal_millis'\napp.c:(.text+0xe7): undefined reference to `hal_uart_read'\ncollect2: error: ld returned 1 exit status\n```\n\nYou can read each message as the linker saying: *in object file X, in function Y, I need symbol Z and nobody defines it.* That tells you where to look for the fix. It is never in the line of C the message mentions. It is in what gets linked.",
    },

    `### The two classic link errors

You've now seen the linker match names across files. Two things can go wrong with that matching: a name has too many definitions, or it has none. Three small files reproduce both:`,
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption:
        'shared.h, multi_a.c and multi_b.c. These are wrong on purpose, and the link fails with the output below.',
      code: C`/* ---- shared.h ---- */
#ifndef SHARED_H
#define SHARED_H
int counter = 0;      /* a DEFINITION in a header: every .c file that includes it gets its own */
int helper(void);
#endif

/* ---- multi_a.c ---- */
#include "shared.h"
int main(void) { counter++; return helper(); }

/* ---- multi_b.c ---- */
#include "shared.h"
static int helper_impl(void) { return counter; }
int other(void) { return helper_impl(); }`,
    },
    `\`\`\`
$ gcc -std=c11 -Wall -Wextra multi_a.c multi_b.c -o multi
/usr/bin/ld: /tmp/ccYb98KE.o:(.bss+0x0): multiple definition of \`counter'; /tmp/ccf39Pyy.o:(.bss+0x0): first defined here
/usr/bin/ld: /tmp/ccf39Pyy.o: in function \`main':
multi_a.c:(.text+0x18): undefined reference to \`helper'
collect2: error: ld returned 1 exit status
\`\`\`

**Multiple definition.** The line \`int counter = 0;\` in a header is a *definition*: it creates the variable. Both \`.c\` files include the header, so both objects contain a global \`counter\`. When the linker goes to resolve the name it finds two candidates, and it won't pick one for you.

The rule that avoids this splits the line in two:

- In the header: \`extern int counter;\` (a **declaration**, which says "this exists somewhere").
- In exactly one \`.c\` file: \`int counter = 0;\` (the **definition**, which creates it).

Better still, make it \`static\` in one file and export a function, as the previous lesson argued.

**Undefined reference.** This is the opposite problem. \`helper\` is declared in the header and called in \`multi_a.c\`, but no file defines a function with that exact name. \`multi_b.c\` has \`helper_impl\`, and that one is \`static\`, so even with the right name the linker couldn't see it.

When you meet an undefined reference, check these causes in order of likelihood:

1. The file that defines the symbol is not in the build.
2. The name is misspelled, or the function is \`static\`.
3. A library is missing from the link line, or listed before the objects that need it.
4. A C function is being called from C++ without \`extern "C"\`.`,
    {
      t: 'exercise',
      prompt:
        'A project has `uint8_t rx_buf[64];` written in `uart.h`, and `uart.h` is included by `uart.c`, `main.c` and `cli.c`. Which linker error results? Answer with the two-word error name.',
      hints: [
        'Look at the line in the header. Does it only say the buffer exists somewhere, or does it create the buffer?',
        'Each `.c` file that includes the header becomes its own object file. How many of them will contain a global symbol named `rx_buf`?',
      ],
      answer: {
        type: 'text',
        accept: ['multiple definitions?( of.*)?', 'duplicate (symbol|definition)s?'],
        nudge: 'Count how many objects define the same global.',
      },
      solution:
        'You get a **multiple definition** error for `rx_buf`, because three objects each define it.\n\nOne caveat about older code: GCC versions before 10 defaulted to `-fcommon`, which silently merged such tentative definitions. GCC 10 and later default to `-fno-common` and report the error. So code that "used to link" may depend on the old behaviour.\n\nThe fix is to put `extern uint8_t rx_buf[64];` in the header and the definition in `uart.c`, or to keep the buffer `static` inside `uart.c`.',
    },

    `## Inspecting the linked image and the map file

Once the link succeeds, you have the final ELF, and the same tools work on it. This time the addresses are real. Here's the output for the example's PC build (\`make inspect\`):

\`\`\`
$ size build/doorlock
   text	   data	    bss	    dec	    hex	filename
   5071	    688	    248	   6007	   1777	build/doorlock
$ nm --size-sort -S build/doorlock | tail -n 8
0000000000001269 0000000000000052 T rb_init
0000000000001947 0000000000000054 T hal_gpio_write
000000000000182a 0000000000000057 T hal_init
00000000000014fb 0000000000000060 T app_init
00000000000018cd 000000000000007a T hal_millis
0000000000001374 000000000000007c T line_feed
0000000000001406 000000000000008c T lock_dispatch
0000000000001578 000000000000029c T app_poll
$ readelf -S -W build/doorlock | grep -E ' \\.(text|rodata|data|bss) '
  [16] .text             PROGBITS        0000000000001180 001180 000861 00  AX  0   0 16
  [18] .rodata           PROGBITS        0000000000002000 002000 000062 00   A  0   0  4
  [26] .data             PROGBITS        0000000000004000 003000 000010 00  WA  0   0  8
  [27] .bss              NOBITS          0000000000004020 003010 0000f8 00  WA  0   0 32
\`\`\`

Each tool answers a different question:

- \`nm --size-sort\` answers "what is using my flash?". Here \`app_poll\` is by far the largest function (668 bytes), because the command handler was inlined into it.
- \`readelf -S\` lists the sections with address, file offset, size and flags. \`A\` means the section occupies memory at run time, \`X\` means executable and \`W\` means writable. Notice that \`.bss\` is \`NOBITS\`: it has a size in memory but occupies nothing in the file.
- \`readelf -h\` shows the header. For this build it reports \`Class: ELF64\`, \`Machine: Advanced Micro Devices X86-64\`. A firmware ELF for a Cortex-M would say \`ELF32\` and \`ARM\`, which makes this the quickest check that you built for the right target.
- \`objdump -d\` disassembles the machine code. Here is \`rb_count\` from the example, at \`-O1\`:

\`\`\`
00000000000000c2 <rb_count>:
  c2:	endbr64
  c6:	movzwl 0xa(%rdi),%eax
  ca:	movzwl 0xc(%rdi),%edx
  ce:	sub    %edx,%eax
  d0:	and    0x8(%rdi),%ax
  d4:	movzwl %ax,%eax
  d7:	ret
\`\`\`

You don't need to know x86 to follow this. There are two 16-bit loads (\`head\` at offset 10 and \`tail\` at offset 12 of the struct), a subtract, and an AND with \`mask\` at offset 8. That is \`(head - tail) & mask\`, and you can see that each index is read exactly once.

### The map file: where everything was placed

The tools above tell you what is in the image. To find out which object file each piece came from, ask the linker for a **map file** (\`-Wl,-Map=build/doorlock.map\`, already in the example Makefile). It records where every input section of every object file was placed. Here's an excerpt from the real one:

\`\`\`
.text           0x0000000000001180      0x861
 .text          0x0000000000001269       0xf1 /tmp/ccfrR6V7.o
                0x0000000000001269                rb_init
                0x00000000000012bb                rb_put
                0x00000000000012f6                rb_get
                0x000000000000132b                rb_count
                0x0000000000001341                rb_free
 .text          0x000000000000135a       0x96 /tmp/cc6gEt2d.o
                0x000000000000135a                line_init
                0x0000000000001374                line_feed
 .text          0x00000000000014ce      0x35c /tmp/ccwts1XP.o
                0x00000000000014fb                app_init
                0x0000000000001578                app_poll
.bss            0x0000000000004020       0xf8
 .bss           0x0000000000004040       0xc0 /tmp/ccwts1XP.o
 .bss           0x0000000000004100       0x12 /tmp/cc68TwUJ.o
\`\`\`

(The objects have temporary names because this Makefile compiles and links in one command. A build that keeps its \`.o\` files shows \`ringbuf.o\`, \`app.o\` and so on.)

These are the questions you'll bring to a map file:

- **Which module uses the RAM?** The application object contributes \`0xc0\` = 192 bytes of \`.bss\` (its FIFO storage and state), and the HAL contributes \`0x12\`.
- **Why is my image so big?** Look for large contributions from the C library. Pulling in \`printf\` with float support is a common multi-kilobyte surprise on an MCU.
- **What is at this address?** A fault handler reports a PC, and the map (or \`addr2line -e image.elf <address>\`) turns it into a function.
- **What sits next to the variable that keeps getting corrupted?** Its neighbour, overflowing, is the first suspect.`,
    {
      t: 'worked',
      title: 'Turning an address into a function with the map file',
      problem: `A crash report from the PC build above gives the address \`0x1300\`. (Treat it as illustrative: on a target this would be the faulting PC from a fault handler.) Using only the map excerpt above, find the object file, the function and the offset into that function, and say what you must confirm before you trust the answer.`,
      steps: [
        {
          ask: 'Which input section of the map contains 0x1300?',
          md: `The first \`.text\` contribution starts at \`0x1269\` with size \`0xf1\`, so it ends at 0x1269 + 0xf1 = **0x135a**, which is exactly where the next object starts. \`0x1269 ≤ 0x1300 < 0x135a\`, so the address is in that first object, the one that defines the \`rb_\` functions.`,
        },
        {
          ask: 'Which symbol is the nearest one at or below 0x1300?',
          md: `The symbols in that object, in order, are \`rb_init\` 0x1269, \`rb_put\` 0x12bb, \`rb_get\` 0x12f6, \`rb_count\` 0x132b. 0x1300 lies between \`rb_get\` (0x12f6) and \`rb_count\` (0x132b), so it is inside **\`rb_get\`**.`,
        },
        {
          ask: 'How far into rb_get is it?',
          md: `0x1300 − 0x12f6 = **0xa**, that is 10 bytes into the function. \`rb_get\` runs up to 0x132b, a length of 0x35 = 53 bytes, so offset 10 is well inside it. \`objdump -d\` on the same ELF shows which instruction sits there.`,
        },
        {
          ask: 'What must be true before this answer means anything?',
          md: `The map must come from **exactly the build that produced the report**. Change one line, a flag or the compiler version and every address after the change can move, so the same number would point into a different function. That is why you keep the ELF and map of every image you flash.`,
        },
      ],
      takeaway: `0x1300 is 10 bytes into \`rb_get\` in the ring-buffer object. The method works on any map: find the input section whose range holds the address, take the nearest symbol at or below it, and subtract. \`addr2line -f -e\` with the same ELF does the same lookup and adds the source line.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: check the image before you flash it',
      md: `The tools in this section let you check a build before it reaches a board, and that matters because a wrong image is not always harmless. Code built for the wrong core can fault at once, and an image linked for the wrong addresses can be written over a region you meant to keep, such as a bootloader. (The next lesson shows how the linker script sets those addresses.)

Before you flash a new build configuration:

- run \`readelf -h\` and confirm the class and machine are your target's (\`ELF32\`, \`ARM\` for a Cortex-M);
- read the lowest address and the end of the image from \`readelf -S\` or the map file, and compare them with the flash layout your board or bootloader expects;
- keep the ELF of the last image that worked, so you can go back to it.

Try a new configuration on a development board first, not on a unit someone depends on.`,
    },

    `## How optimisation levels change what you can debug

So far we've used \`-O1\` without comment. The \`-O\` flag sets how hard the compiler works to improve the code, and that choice changes what you see in a debugger:

| Level | What the compiler does | Effect on debugging |
|---|---|---|
| \`-O0\` | Almost a literal translation: every variable lives in memory, every statement has code | Stepping matches the source; largest and slowest |
| \`-Og\` | Optimisations that do not disturb debugging much | Recommended for debug builds |
| \`-O1\`, \`-O2\` | Inlining, register allocation, dead-code removal, reordering | Variables show \`<optimized out>\`; stepping jumps around; some functions vanish |
| \`-Os\` | Like \`-O2\` but prefers smaller code | Typical firmware release setting |

For a sense of scale, here is the object size of the example's \`app.c\` at each level (text bytes, x86-64): \`-O0\` 1406, \`-O1\` 1158, \`-O2\` 1336, \`-Os\` 984.

Sooner or later you'll have code that works at one level and fails at another, and it's natural to blame the optimiser. **Optimisation does not introduce bugs. It exposes ones that were already there.**

Here's the reasoning. The compiler assumes your program follows the language rules. Where it doesn't (undefined behaviour, or data shared with an interrupt without \`volatile\`), the unoptimised build happens to do what you meant, and the optimised build does what you wrote. You can run a demonstration of this yourself:`,
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption: 'flag.c: it works at -O0 and hangs at -O2. A signal handler plays the part of an interrupt here.',
      code: C`#define _POSIX_C_SOURCE 200809L
#include <signal.h>
#include <stdio.h>
#include <unistd.h>

static int done;                       /* BUG: shared with an asynchronous handler, not volatile */

static void on_alarm(int sig) { (void)sig; done = 1; }

int main(void)
{
    signal(SIGALRM, on_alarm);         /* stands in for a timer interrupt */
    alarm(1);
    while (!done) { }                  /* wait for the "ISR" to set the flag */
    puts("flag seen");
    return 0;
}`,
      explain: [
        {
          lines: '6',
          md: 'This is a plain `int`. Nothing tells the compiler that it can change outside the visible flow of `main`.',
        },
        {
          lines: '14',
          md: 'At `-O2` the compiler reasons like this: nothing in this loop writes `done`, so it only needs to read it once. If it was 0, loop for ever. The generated code is a load, a test and a jump-to-self.',
        },
      ],
    },
    `\`\`\`
$ gcc -std=c11 -Wall -Wextra -O0 flag.c -o flag0 && timeout 3 ./flag0; echo "exit=$?"
flag seen
exit=0
$ gcc -std=c11 -Wall -Wextra -O2 flag.c -o flag2 && timeout 3 ./flag2; echo "exit=$?"
exit=124
\`\`\`

Exit status 124 is \`timeout\` killing a program that never finished. And notice that no warning was printed at either level, so the compiler gave you no hint.

The fix is to declare the flag \`static volatile int done;\`. With that change the \`-O2\` build prints \`flag seen\` again, because \`volatile\` obliges the compiler to perform every read.`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Debug and release builds',
      md: `I'd develop at \`-Og -g\`. But **test what you ship**: run the full test suite on the release configuration too.

Also keep the \`.elf\` with debug symbols for every released image. The symbols live in the ELF and aren't part of the flashed binary, so \`-g\` costs no flash.

A bug that only appears in release is a real bug in your code. Switching the release to \`-O0\` hides it and leaves it for the next compiler version to expose.`,
    },

    `## Letting the tools find bugs: warnings

The \`flag.c\` bug produced no warning, but many mistakes do. The compiler can prove a lot of them without running anything, as long as you ask it to:`,
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption:
        'warn.c: with the default flags it compiles silently and prints 0. Add -Wall -Wextra and four diagnostics appear.',
      code: C`#include <stdint.h>
#include <stdio.h>

int find(const uint8_t *buf, int len, uint8_t key)
{
    for (unsigned i = 0; i < len; i++) {
        if (key = buf[i]) return i;
    }
}

int main(void)
{
    uint8_t data[4] = { 1, 2, 3, 4 };
    int unused;
    printf("%d\n", find(data, 4, 3));
    return 0;
}`,
    },
    `\`\`\`
$ gcc -std=c11 warn.c -o warn        # no output at all
$ ./warn
0
$ gcc -std=c11 -Wall -Wextra warn.c -o warn
warn.c: In function 'find':
warn.c:6:28: warning: comparison of integer expressions of different signedness: 'unsigned int' and 'int' [-Wsign-compare]
warn.c:7:13: warning: suggest parentheses around assignment used as truth value [-Wparentheses]
warn.c: In function 'main':
warn.c:14:9: warning: unused variable 'unused' [-Wunused-variable]
warn.c: In function 'find':
warn.c:9:1: warning: control reaches end of non-void function [-Wreturn-type]
\`\`\`

(Source excerpts and carets trimmed.) Line 7 is the real bug: it has \`=\` where \`==\` was meant, so the function returns index 0 for any non-zero first byte. That's why the program printed 0. Line 9 is a second bug: if nothing matches, the function returns whatever happens to be in the return register.

The standard baseline for firmware is

\`\`\`
-Wall -Wextra -Werror
\`\`\`

The first two flags turn the warnings on. \`-Werror\` turns warnings into errors, so they can't pile up. Why does that matter? In a build with 300 warnings, nobody will notice warning 301.

The example Makefile adds \`-Wshadow -Wconversion\`. The second of those is noisy, but it catches silent narrowing such as storing a \`uint32_t\` into a \`uint8_t\`.`,
    {
      t: 'check',
      questions: [
        {
          q: 'With `-Wconversion`, GCC warns about `uint8_t n = total;`, where `total` is a `uint32_t` length read from a received packet header. Which change deals with the cause and not only the warning?',
          kind: 'security',
          choices: [
            {
              t: 'Check `total <= 255`, then cast',
              ok: true,
              why: 'The warning says that values above 255 would be cut down without notice. Checking the range first decides what happens to such a packet, and the cast then only records that the narrowing is intended.',
            },
            {
              t: 'Write `uint8_t n = (uint8_t)total;`',
              why: 'The cast silences the message, but a header that claims 300 bytes still becomes 44, and the code after it trusts the wrong length.',
            },
            {
              t: 'Remove `-Wconversion` from the Makefile',
              why: 'That hides every narrowing in the project, including the ones that are real bugs, and the packet length is still truncated.',
            },
          ],
        },
      ],
    },

    `## Static analysis: following paths through the code

Warnings mostly look at one line or one function at a time. Some bugs only show up when you follow a particular route through the code, and that's what a **static analyser** does. It follows paths looking for sequences that go wrong: a NULL pointer dereferenced on one branch, memory used after free, a buffer index that can exceed its bound.

GCC has one built in (\`-fanalyzer\`, GCC 10 and later). Let's run it on this function:`,
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption: 'an.c: compiled with gcc -fanalyzer -c. It contains two real defects.',
      code: C`#include <stdint.h>
#include <stdlib.h>
#include <string.h>

typedef struct { uint8_t *data; uint32_t len; } packet_t;

packet_t *packet_new(const uint8_t *src, uint32_t len)
{
    packet_t *p = malloc(sizeof *p);
    p->data = malloc(len);
    if (p->data == NULL) {
        free(p);
        return p;
    }
    memcpy(p->data, src, len);
    p->len = len;
    return p;
}`,
    },
    `\`\`\`
$ gcc -std=c11 -Wall -Wextra -fanalyzer -c an.c
an.c: In function 'packet_new':
an.c:13:16: warning: pointer 'p' used after 'free' [-Wuse-after-free]
   13 |         return p;
an.c:12:9: note: call to 'free' here
   12 |         free(p);
an.c:10:13: warning: dereference of possibly-NULL 'p' [CWE-690] [-Wanalyzer-possible-null-dereference]
   10 |     p->data = malloc(len);
  'packet_new': events 1-2
    |    9 |     packet_t *p = malloc(sizeof *p);
    |      |                   (1) this call could return NULL
    |   10 |     p->data = malloc(len);
    |      |             (2) 'p' could be NULL: unchecked value from (1)
\`\`\`

(Trimmed.) The useful part is that it reports the *path*: step 1 is the allocation that may fail, and step 2 is the use of the result without a check. When we ran the analyser over this section's example sources (\`make analyze\`), it printed no findings.

Other widely used analysers are **cppcheck** and **clang-tidy** / the Clang static analyser. cppcheck is not installed in this repository's environment, so no cppcheck output is shown here. Its usual invocation is \`cppcheck --enable=warning,style,portability src/\`.

You'll also hear about coding standards such as **MISRA C** and **SEI CERT C**. These define rule sets that commercial and some open-source analysers check. MISRA is common in automotive and other regulated work, and its documents are purchased from MISRA.

One caution applies to every analyser: they produce false positives and they miss real bugs. Use them alongside tests. They don't replace tests.`,

    `## Sanitizers: run-time checking on the host

Static analysis reasons about code without running it. The other approach is to run the code and check every operation as it happens. A **sanitizer** does that: it's instrumentation (extra checking code) that the compiler adds to your program.

There are two you'll use most:

- \`-fsanitize=address\` (ASan) surrounds every stack variable, global and heap block with poisoned "red zones" and checks each memory access.
- \`-fsanitize=undefined\` (UBSan) checks operations whose behaviour C leaves undefined: out-of-bounds indexing of arrays with known size, signed overflow, shifts by too much, misaligned or NULL dereferences.

Sanitizers need megabytes of RAM and an operating system, so they don't run on a small MCU. They run on the **host build of your portable code**, which is one more reason to have one.

Let's watch one work. The example contains an early, buggy version of the line receiver (\`bugs/line_rx_oob.c\`). First we build it normally and feed it a 30-character line:

\`\`\`
$ gcc -std=c11 -Wall -Wextra -O1 bugs/line_rx_oob.c -o oob_plain && ./oob_plain; echo "exit=$?"
lines=1
exit=0
\`\`\`

There's no warning, the output is plausible, and the exit status says success. Nothing suggests a problem. Now build it with both sanitizers (\`make bug-demo\`):

\`\`\`
bugs/line_rx_oob.c:27:24: runtime error: store to address 0x7fe5c8a00039 with insufficient space for an object of type 'char'
\`\`\`

and with ASan alone:

\`\`\`
==6247==ERROR: AddressSanitizer: stack-buffer-overflow on address 0x7f1b03400039 at pc 0x5589de2b2466 ...
WRITE of size 1 at 0x7f1b03400039 thread T0
    #0 0x5589de2b2465 in line_feed bugs/line_rx_oob.c:27
    #1 0x5589de2b2465 in main bugs/line_rx_oob.c:37
Address 0x7f1b03400039 is located in stack of thread T0 at offset 57 in frame
    #0 0x5589de2b2278 in main bugs/line_rx_oob.c:32
  This frame has 1 object(s):
    [32, 57) 'lr' (line 33) <== Memory access at offset 57 overflows this variable
SUMMARY: AddressSanitizer: stack-buffer-overflow bugs/line_rx_oob.c:27 in line_feed
\`\`\`

(Paths shortened.) An ASan report looks dense, but you can read it from the top in four steps:

1. The kind of error: a stack buffer overflow.
2. The access that caused it: a 1-byte write.
3. The stack trace of that access: line 27, called from line 37.
4. Which variable was overrun. \`lr\` occupies frame offsets 32 to 56, and the write hit offset 57, one byte past its end.

So the report names the file, the line and the object. In the exercise below, you fix the bug:`,
    { t: 'widget', name: 'c-lab', props: clSanitizerFix },
    {
      t: 'callout',
      kind: 'mistake',
      title: '"It runs, so the memory handling is fine"',
      md: `Out-of-bounds writes and uninitialised reads usually produce *no visible symptom* at the moment they happen. The stray byte lands in padding, or in a variable that isn't used for a while, or in one whose corruption shows up three functions later.

So the fact that a program didn't crash tells you very little. When you run host tests under sanitizers, "probably fine" becomes "every access during this test was checked".`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'An ASan report on another module ends with the lines below. `cmd` is a `char` array. Reading the report as in the four steps above, how big is `cmd`, and which element was written?',
          kind: 'code',
          code: `Address 0x7ffc5d2a1e48 is located in stack of thread T0 at offset 72 in frame
  This frame has 1 object(s):
    [40, 72) 'cmd' (line 12) <== Memory access at offset 72 overflows this variable`,
          lang: 'text',
          choices: [
            {
              t: '32 bytes, and the write hit `cmd[32]`',
              ok: true,
              why: 'The object covers frame offsets 40 up to but not including 72, which is 72 − 40 = 32 bytes. Offset 72 is index 72 − 40 = 32, one past the last valid element.',
            },
            {
              t: '72 bytes, and the write hit `cmd[72]`',
              why: '72 is the offset of the access within the whole stack frame. The object starts at offset 40, so a frame offset has to be converted before it becomes an index.',
            },
            {
              t: '33 bytes, and the write hit `cmd[32]`',
              why: 'The range [40, 72) includes 40 and excludes 72, so it holds exactly 72 − 40 bytes and not one more.',
            },
            {
              t: '32 bytes, and the write hit `cmd[31]`',
              why: 'Index 31 is the last valid element, at frame offset 71, inside the range. ASan reports only accesses outside the object.',
            },
          ],
        },
      ],
    },

    `## Putting it together: inspect and break the example build

Try these four tasks in \`examples/firmware-eng\`. Each one uses a tool from this lesson.

1. Run \`make inspect\`, then use \`nm --size-sort\` and the map file to answer: which object file contributes the most \`.text\`, and which the most \`.bss\`?
2. Change \`APP_RX_FIFO_SIZE\` in \`include/app.h\` to 256 and predict the new \`.bss\` size of the application object before you rebuild.
3. Add \`int app_debug_counter = 0;\` to \`include/app.h\`, run \`make test\`, and explain the result from the error text alone.
4. In \`src/line_rx.c\`, change \`>=\` to \`>\` in the length check and run \`make test\`. Which test fails, and what does the sanitizer print before it?

Here's how to check your prediction for task 2. The storage array grows from 64 to 256 bytes, so the object's \`.bss\` grows by 192 bytes (from \`0xc0\` to about \`0x180\`; alignment may add a few).`,
    {
      t: 'refs',
      items: [
        { title: 'GNU ld manual (linker, linker scripts, map files)', url: 'https://sourceware.org/binutils/docs/ld/' },
        {
          title: 'GNU Binutils manual (nm, objdump, size, readelf, addr2line)',
          url: 'https://sourceware.org/binutils/docs/binutils/',
        },
        {
          title: 'GCC manual: Options to request or suppress warnings',
          url: 'https://gcc.gnu.org/onlinedocs/gcc/Warning-Options.html',
        },
        {
          title: 'GCC manual: Options that control optimization',
          url: 'https://gcc.gnu.org/onlinedocs/gcc/Optimize-Options.html',
        },
        {
          title: 'GCC manual: Static analyzer options (-fanalyzer)',
          url: 'https://gcc.gnu.org/onlinedocs/gcc/Static-Analyzer-Options.html',
        },
        {
          title: 'GCC manual: Program instrumentation options (-fsanitize)',
          url: 'https://gcc.gnu.org/onlinedocs/gcc/Instrumentation-Options.html',
        },
        {
          title: 'SEI CERT C Coding Standard',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/SEI+CERT+C+Coding+Standard',
        },
      ],
    },
  ],
  quiz: [
    {
      q: '`nm driver.o` shows the line `                 U board_clock_hz`. What does it mean?',
      kind: 'code',
      choices: [
        {
          t: '`driver.o` uses the symbol but does not define it; the linker must find it elsewhere',
          ok: true,
          why: '`U` marks an undefined symbol: this file refers to it but has no definition for it. That is normal. You will see one for every call or variable that crosses a file boundary.',
        },
        {
          t: 'The symbol is unused in `driver.o` and will be removed by the linker',
          why: '`U` is the opposite of unused. The object needs this symbol, and it cannot be linked until something provides a definition.',
        },
        {
          t: 'The variable is uninitialised, so it will have no address until the start-up code has run',
          why: 'Zero-initialised variables show up as `B` or `b`, with an address. `U` has no address because the symbol lives somewhere else.',
        },
        {
          t: 'The symbol has an `unsigned` type; `nm` prints the first letter of the type',
          why: 'The letter in `nm` output tells you about linkage and section. C types are recorded in the debug data, and `nm` does not show them.',
        },
      ],
    },
    {
      q: "A firmware's `size` output is `text 41200  data 800  bss 6000`. The MCU has 64 KiB flash and 8 KiB RAM. Does it fit?",
      kind: 'arch',
      choices: [
        {
          t: 'Flash fits (42 000 of 65 536). RAM: 6800 used, about 1400 left for stack and heap, which is tight',
          ok: true,
          why: 'Flash is text + data, and RAM is data + bss + stack + heap. The static part alone uses 83 % of RAM, and remember that `size` does not show the stack.',
        },
        {
          t: 'Flash holds text + data + bss = 48 000 of 65 536 bytes; RAM holds only data, 800 of 8192: plenty of room',
          why: '`.bss` takes no flash, because it is only zeroed at start-up. After that it lives in RAM for the whole run. This answer puts it on the wrong side twice.',
        },
        {
          t: 'Yes, comfortably: flash holds 41 200 bytes of text, and RAM only the 800 bytes of data',
          why: '`.bss` variables take no space in the image, but they live in RAM for the whole run. If you leave them out, you miss most of the RAM use.',
        },
      ],
    },
    {
      q: 'A program works at `-O0` and fails at `-O2`. What is the most productive first assumption?',
      kind: 'concept',
      choices: [
        {
          t: 'The code has undefined behaviour or a missing `volatile` that the `-O0` build happened to tolerate',
          ok: true,
          why: 'Optimisers rely on the language rules. Code that breaks them only works by accident at `-O0`. Once you find the violation, the fix holds for every build type.',
        },
        {
          t: 'The optimiser has a bug in this compiler version; report it and pin an older release',
          why: 'Compiler bugs do exist, but they are rare compared with latent undefined behaviour. If you blame the tool first, you usually lose days.',
        },
        {
          t: 'Optimised code is unsafe on microcontrollers in general, so the fix is to ship the `-O0` build',
          why: 'Nearly all production firmware is optimised, for size if nothing else. Turning optimisation off hides the defect and leaves it in the code.',
        },
      ],
    },
    {
      q: 'Why can AddressSanitizer find bugs in firmware logic even though it cannot run on the microcontroller?',
      kind: 'concept',
      choices: [
        {
          t: 'Portable modules compile unchanged for the host, where every memory access the tests make is checked',
          ok: true,
          why: 'An off-by-one in a parser is the same bug on x86-64 and on Cortex-M. Wherever the code is portable, host tests under ASan will find it.',
        },
        {
          t: 'ASan disassembles the Arm binary on the PC and checks every access without running it',
          why: 'ASan is run-time instrumentation of a host build. It never looks at the target binary.',
        },
        {
          t: 'It cannot: a memory error found on a 64-bit PC says nothing about the same source on a 32-bit MCU',
          why: 'In portable C, memory-safety and undefined-behaviour bugs are properties of the source, and most of them reproduce on any platform.',
        },
      ],
    },
    {
      q: 'What does `static` on a file-scope function change, as seen by the linker?',
      kind: 'code',
      choices: [
        {
          t: 'The symbol becomes local to its object file (`t` in `nm`), invisible to other files',
          ok: true,
          why: 'Internal linkage takes the name out of cross-file resolution. That is why two files can each have their own `static void reset(void)` without a conflict.',
        },
        {
          t: 'The function is placed in `.data` with other statics, and so is stored in RAM instead of flash',
          why: 'Linkage has no effect on placement. A static function is code in `.text` like any other function.',
        },
        {
          t: 'The function keeps the values of its local variables from one call to the next',
          why: 'That describes `static` applied to a *local variable*. On a function, the keyword only changes visibility.',
        },
      ],
    },
    {
      q: 'A HardFault handler logged the faulting PC `0x08001E44`. Which artefact turns this into a function name?',
      kind: 'arch',
      choices: [
        {
          t: 'The map file or `addr2line` on the ELF of exactly that build',
          ok: true,
          why: 'Both record which function occupies each address range. They have to come from the same build as the flashed image, which is why you archive the ELF of every release.',
        },
        {
          t: 'The C source alone, by counting bytes from the start of `main.c`',
          why: 'Source code has no addresses. The linker decides where things go, and it decides afresh for each build.',
        },
        {
          t: 'The `.su` stack-usage files, which list every function with a number',
          why: 'The number in those files is the frame size of each function. They contain no addresses.',
        },
      ],
    },
    {
      q: 'Which statement about `-Werror` is the strongest argument for using it?',
      kind: 'concept',
      choices: [
        {
          t: 'It keeps the warning count at zero, so a new warning cannot go unnoticed',
          ok: true,
          why: 'A warning only helps if someone notices it. When the build is always clean, every new diagnostic is visible the moment it appears.',
        },
        {
          t: 'It lets the compiler assume warning-free code and so generate faster output',
          why: 'Diagnostic flags have no effect on code generation. They only change what the compiler reports and whether it stops.',
        },
        {
          t: 'A build that passes `-Wall -Wextra -Werror` is guaranteed free of memory errors',
          why: 'Warnings catch one class of mistakes. Logic errors, races and most memory errors produce no warning at all.',
        },
      ],
    },
  ],
};

/* ============================================================== 8. Cross-compilation */
const cross: Lesson = {
  id: 'fw-cross',
  title: 'Cross-compilation, toolchains and reproducible builds',
  minutes: 60,
  summary:
    'We take a cross toolchain apart to see what it consists of and what the C library, startup file and linker script each contribute. Then you will see how ESP-IDF, the MSDK and the TI SDK wrap it, and why a build must be reproducible.',
  skills: ['fw-cross-build', 'fw-repro-build'],
  blocks: [
    `## What a build for a microcontroller has to supply

On a PC, your program runs on top of an operating system, which provides files, a terminal and memory. A microcontroller has none of that. When you build for one, you have to supply every piece yourself, or know which part of the SDK supplies it for you.

Here's how that shows up in practice. \`printf("hello\\n");\` works on a PC. Compile the same line for a microcontroller and it can fail to link, with undefined references to \`_write\`, \`_sbrk\`, \`_close\`, \`_fstat\`... functions your program never called. Or it links, you flash it, and it prints nothing. By the end of this lesson you'll be able to explain both outcomes.

There's a second requirement: the build has to give the same result on every machine. A different compiler version or a different SDK tag on another machine gives a different result, or no build at all. In a competition such as the eCTF, where organisers build your design and attackers examine it, a build that only works on one laptop is a failed submission.`,

    `## Cross-compiling and target triplets

In the previous lesson we used a **native** compiler, one that produces code for the machine it runs on. For firmware you need a **cross-compiler**: it runs on one machine (the *host*, your PC) and produces code for another (the *target*, the MCU). The target can't compile its own firmware, because it has no file system and only a few kilobytes of RAM.

Since one PC may hold several cross-compilers, each needs a name that says what it targets. Toolchains are named by a **target triplet** (really "architecture-vendor-os-abi", with parts omitted):

| Prefix | Target | Used for |
|---|---|---|
| \`x86_64-linux-gnu-\` | 64-bit x86, Linux, GNU libc | Your PC (this is what \`gcc -dumpmachine\` printed in this repository) |
| \`arm-none-eabi-\` | Arm, **no** OS, embedded ABI | Cortex-M microcontrollers: MAX78000 (2024 and 2025 eCTF builds used apt's \`gcc-arm-none-eabi\`), STM32, nRF... |
| \`xtensa-esp32-elf-\` | Xtensa, ESP32 variant | ESP32 (Xtensa cores); \`xtensa-esp32s3-elf-\` for the S3 |
| \`riscv32-esp-elf-\` | 32-bit RISC-V | ESP32-C3, ESP32-C6 |

The parts "\`none\`" and "\`elf\`" mean **bare metal**: there is no operating system, and the output is in ELF format. Every tool in the toolchain carries the prefix: \`arm-none-eabi-gcc\`, \`arm-none-eabi-ld\`, \`arm-none-eabi-objdump\`, \`arm-none-eabi-size\`, \`arm-none-eabi-gdb\`. So everything you learned about \`nm\` and \`objdump\` carries over once you add the prefix.

GCC isn't the only option. The 2026 eCTF reference design for the MSPM0L2228 builds with **TI Arm Clang** (\`tiarmclang\`, an LLVM-based compiler) and converts the result with \`tiarmobjcopy\`. It is explicitly *not* \`arm-none-eabi-gcc\` (docs/FACTS, from that design's Dockerfile). Flags and linker-file syntax differ between GCC and the TI tools, so you can't move a Makefile from one to the other unchanged.`,
    {
      t: 'callout',
      kind: 'note',
      title: 'The core must be named too',
      md: `The triplet names the architecture, and that isn't specific enough. \`arm-none-eabi-gcc\` can generate code for dozens of Arm cores, and flags select one. The 2026 eCTF design passes \`-mcpu=cortex-m0plus -march=thumbv6m -mfloat-abi=soft\` for the MSPM0L2228. A Cortex-M4 with FPU, such as the MAX78000's Arm core, uses a different \`-mcpu\` and can use hardware floating point.

Getting this wrong fails late. Code compiled for the wrong core may link without complaint and then fault on the first instruction the CPU doesn't have. All objects *and libraries* in a link must agree on these flags.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'Your Cortex-M0+ project links a prebuilt library that was compiled with `-mcpu=cortex-m4`, with the same soft-float settings as the rest. What should you expect?',
          kind: 'arch',
          choices: [
            {
              t: 'It may link, then fault on an M4-only instruction',
              ok: true,
              why: 'The linker joins sections and resolves names, so the mismatch can pass unnoticed. The first instruction the M0+ does not implement raises a fault when it runs.',
            },
            {
              t: 'The linker rejects it, because the cores differ',
              why: 'The callout above warns that this mismatch is not reliably caught at link time. The linker does not check each instruction against the core you will run on.',
            },
            {
              t: 'It works, because both cores run Thumb code',
              why: 'Both run Thumb instructions, but the Cortex-M4 has many that the M0+ lacks, and code compiled for an M4 is free to use them.',
            },
            {
              t: 'It runs more slowly while the M0+ emulates the extra instructions',
              why: 'The core has no way to emulate an instruction it does not implement. Meeting one is an error that ends in a fault.',
            },
          ],
        },
      ],
    },

    `## What is in a firmware image besides your code

Your C files are only part of what gets linked. Four other pieces come along, and each one does a job the operating system would do on a PC.

### 1. The C library

You call \`memcpy\`, \`strlen\`, \`printf\` and \`malloc\` without thinking about where they come from. On a target they come from a C library built for bare metal, and you have a choice of three:

| Library | Notes |
|---|---|
| **newlib** | The standard library shipped with \`arm-none-eabi-gcc\`. Complete, but its \`printf\` and \`malloc\` are large for small parts |
| **newlib-nano** | A size-reduced build of newlib, selected with \`--specs=nano.specs\`. Smaller \`printf\` (no float formatting unless you opt in), simpler allocator |
| **picolibc** | A newer library for small systems, derived from newlib and AVR libc, with tiny stdio. Selected with \`--specs=picolibc.specs\` where the toolchain provides it |

Whichever you pick, the library can only do part of the work. It implements \`printf\` down to "write these bytes to file descriptor 1", and there it has to stop, because it can't know what your hardware's console is. So it calls a **system call stub**, a small function that *you* must provide.

### 2. Retargeting: why "hello world" needs \`_write\`

Now we can explain the link errors from the start of the lesson. In newlib, \`printf\` ends up calling \`_write(fd, buf, len)\`, and \`malloc\` calls \`_sbrk(increment)\` to obtain heap. Your program never called those functions, but the library did on your behalf.

On a PC these calls end in the kernel. On an MCU you have two choices. You can implement them yourself, which is called **retargeting**. Or you can link \`--specs=nosys.specs\`, which supplies stubs that do nothing except fail. That silences the link errors, and it's also the second outcome from earlier: the program links, runs and prints nothing.

Here is what a retargeted \`_write\` looks like:`,
    {
      t: 'code',
      lang: 'c',
      status: 'reviewed',
      caption:
        "Retargeting newlib's output to a UART. This is written against newlib's documented syscall interface and was not built for a target here. hal_uart_write is this section's HAL function.",
      code: C`#include <sys/stat.h>
#include "hal.h"

/* newlib calls this for every write() on any file descriptor, including stdout. */
int _write(int fd, const char *buf, int len)
{
    (void)fd;                                   /* stdout and stderr both go to the console */
    for (int i = 0; i < len; i++) {
        if (buf[i] == '\n') hal_uart_write('\r');   /* terminals expect CR LF */
        hal_uart_write((uint8_t)buf[i]);
    }
    return len;                                 /* number of bytes consumed */
}`,
      explain: [
        {
          lines: '5',
          md: 'newlib fixes the name and the signature, so you have to match them exactly. Once this symbol exists in your link, `printf` output appears on the UART. picolibc uses a different mechanism (a `FILE` object with a put-character function), so check which library you are linking.',
        },
        {
          lines: '8-11',
          md: 'Each character goes through the blocking UART write. That has a cost: a `printf` of 80 characters at 115200 baud stalls the caller for about 7 ms. That is fine for bring-up and a problem inside a control loop or an ISR.',
        },
      ],
    },
    {
      t: 'worked',
      title: 'Can a status line stay in a 10 ms control loop?',
      problem: `A control loop runs every 10 ms. You would like it to print a 40-character status line, ending in \`\\n\`, on every pass, through the blocking \`_write\` above. The UART runs at 115 200 baud with 8 data bits, no parity and one stop bit, so each character takes 10 bits on the wire. How much of each period does the print take, and what should you do about it?`,
      steps: [
        {
          ask: 'How many characters does the UART actually send?',
          md: `The line is 40 characters including the \`\\n\`. The \`_write\` above sends a \`\\r\` before each \`\\n\`, so the UART sends **41** characters.`,
        },
        {
          ask: 'How long does one character take?',
          md: `10 bits ÷ 115 200 bit/s = **86.8 µs** per character.`,
        },
        {
          ask: 'How long does the whole line take, and what share of the period is that?',
          md: `41 × 86.8 µs = **3.56 ms**. The period is 10 ms, so the loop spends 3.56 ÷ 10 = **36 %** of its time waiting for the UART. (The same arithmetic gives the 7 ms quoted above for 80 characters: 80 × 10 ÷ 115 200 = 6.9 ms.)`,
        },
        {
          ask: 'What would you change?',
          md: `More than a third of the period is too much, and the cost changes with the length of each line, so the loop's timing would wander with its own output. Either print less often (every 100th pass, once a second, costs 0.36 % on average but still delays that one pass by 3.56 ms), or put the bytes in a ring buffer that the UART interrupt drains, so the loop only pays for copying them.`,
        },
      ],
      takeaway: `Blocking output costs characters × bits per character ÷ baud rate, paid by the caller. Work it out before you put a \`printf\` in timed code, and move output to an interrupt-driven buffer when the number is a noticeable share of the period.`,
    },
    `If you use an SDK, it does this for you. ESP-IDF routes \`stdout\` to its console UART (or USB Serial/JTAG) before \`app_main\` runs. One thing to know there: ESP-IDF v6.1 links **picolibc** by default, not newlib (the \`LIBC_PICOLIBC\` choice in its Kconfig), so a \`_write\` you add to an IDF project is not what its \`printf\` calls.

The MSDK's board support code initialises the console UART (UART0 at 115200 on the MAX78000FTHR, per the \`FTHR_RevA\` board files). When you start from an empty project with a bare toolchain, retargeting is your job.

### 3. The startup file

You might expect the CPU to begin at \`main\`. It doesn't. After reset, a Cortex-M core loads the initial stack pointer from the first word of the vector table and the address of the **reset handler** from the second, and jumps there.

The reset handler lives in a file usually named \`startup_<device>.c\` or \`.S\`. Before your code can run, it must:

1. copy the initial values of \`.data\` from flash to RAM,
2. fill \`.bss\` with zeros,
3. optionally run early system setup (clocks, FPU enable) and C library initialisation,
4. call \`main\`.`,
    {
      t: 'code',
      lang: 'c',
      status: 'reviewed',
      caption:
        "The essential part of a Cortex-M reset handler. Treat it as an illustration: symbol names vary between vendors' startup files and linker scripts.",
      code: C`extern uint32_t _sidata;   /* start of .data's initial values, in flash (set by the linker script) */
extern uint32_t _sdata;    /* start of .data in RAM  */
extern uint32_t _edata;    /* end of .data in RAM    */
extern uint32_t _sbss;     /* start of .bss          */
extern uint32_t _ebss;     /* end of .bss            */

int main(void);

void Reset_Handler(void)
{
    uint32_t *src = &_sidata;
    for (uint32_t *dst = &_sdata; dst < &_edata; ) *dst++ = *src++;   /* initialise .data */
    for (uint32_t *dst = &_sbss; dst < &_ebss; ) *dst++ = 0u;         /* zero .bss        */
    main();
    for (;;) { }                                                      /* main must not return */
}`,
      explain: [
        {
          lines: '1-5',
          md: 'These look like variables, but they have no storage. They are *symbols* that the linker script defines, and only their addresses mean anything. That is why the code takes `&_sdata`.',
        },
        {
          lines: '12',
          md: 'This is the `.data` copy from the previous lesson. Without this loop, `uint32_t calibration = 1234;` reads as whatever was in RAM at power-on.',
        },
        { lines: '13', md: 'And without this loop, `static` counters and flags do not start at zero.' },
      ],
    },
    `### 4. The linker script

The reset handler used symbols like \`_sdata\` without defining them. They come from the last piece, the **linker script**, which tells the linker what memory exists and which sections go where. It has two essential parts:

\`\`\`
MEMORY
{
    FLASH (rx)  : ORIGIN = 0x10000000, LENGTH = 512K     /* MAX78000: flash base and size per the MSDK */
    SRAM  (rwx) : ORIGIN = 0x20000000, LENGTH = 128K
}

SECTIONS
{
    .text : { KEEP(*(.isr_vector)) *(.text*) *(.rodata*) } > FLASH
    .data : { _sdata = .; *(.data*) . = ALIGN(4); _edata = .; } > SRAM AT > FLASH   /* runs in RAM, stored in flash */
    _sidata = LOADADDR(.data);
    .bss  : { _sbss = .; *(.bss*) *(COMMON) . = ALIGN(4); _ebss = .; } > SRAM
}
\`\`\`

(This is a simplified sketch, not the MSDK's actual file. Its syntax and the addresses below were checked by linking a small test object with it using GNU ld 2.42 on the host. It was not used to build a target image.)

You don't need to write one of these from scratch, but you do need to recognise four things in it:

- \`MEMORY\` is the chip's address map. If you get an origin wrong, the image is built for addresses that don't exist. The numbers differ per chip. For example, TI's linker file for the MSPM0L2228 (and the 2026 eCTF design) places SRAM at \`0x20200000\`. That chip maps the same 32 KB at three addresses with different error checking, and \`0x20000000\` is one of the other two (docs/FACTS). So always take the origin from the vendor's file for your part instead of assuming it.
- \`> SRAM AT > FLASH\` gives the section two addresses. Its **run address** (VMA) is in RAM, and its **load address** (LMA) is in flash. That one line is the reason for the copy loop in the startup file.
- \`. = ALIGN(4)\` before \`_edata\` and \`_ebss\` rounds each end up to a word boundary. It's there because the startup loops above copy and clear whole 32-bit words. Without it, a section whose size isn't a multiple of 4 would have the loop write up to three bytes past its end.
- \`KEEP(*(.isr_vector))\` puts the vector table first, and keeps it even when the link uses \`--gc-sections\` to discard unreferenced sections. Nothing in the C code refers to the table (only the CPU reads it, at reset), so the garbage collector would otherwise throw it away.

**The two addresses, step by step.** The idea that one section has two addresses is the part most people find hard, so let's follow it with real numbers. In the test link, \`objdump -h\` and \`nm\` showed:

\`\`\`
Name     Size      VMA         LMA
.text    00000098  10000000    10000000     runs where it is stored
.data    00000008  20000000    10000098     runs in RAM, stored in flash right after .text
.bss     00000004  20000008    (none)       NOBITS: nothing stored at all
_sdata = 0x20000000   _edata = 0x20000008   _sidata = 0x10000098
\`\`\`

1. The compiler generated code that reads \`calibration\` at \`0x20000000\`. That is its VMA, and it's the only address the *code* ever uses.
2. The programmer writes the image to flash. The 8 bytes of initial values land at \`0x10000098\`, which is the LMA. Programming doesn't touch RAM, and RAM wouldn't keep the values without power anyway.
3. At every reset the startup loop copies \`_edata − _sdata\` = 8 bytes from \`_sidata\` (flash) to \`_sdata\` (RAM). Only now does a read of \`0x20000000\` return 1234.

For \`.text\` and \`.rodata\` the two addresses are equal. That's why nobody notices there are two until \`.data\` goes wrong.

There's one more thing to recognise in a linker script. When an image must coexist with a bootloader, the team's \`FLASH\` region doesn't start at the beginning of flash. In the 2024 and 2025 eCTF designs the MITRE bootloader occupied \`0x10000000\` to \`0x1000E000\` and team firmware started at \`0x1000E000\`. In 2026 the team region starts at \`0x00006000\` (docs/FACTS, from each year's \`firmware.ld\`).

TI's own linker uses **linker command files** (\`.cmd\`), which express the same ideas in a different syntax. The MSPM0 SDK ships them per device and compiler.`,
    {
      t: 'figure',
      caption:
        'The test link from this lesson: .data is stored in flash right after .text and copied to RAM at every reset, while .bss exists only in RAM. Box heights are not to scale.',
      svg: `<svg viewBox="0 0 720 290" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
<text x="240" y="34" text-anchor="middle" font-weight="bold">Flash: what is programmed</text>
<text x="510" y="34" text-anchor="middle" font-weight="bold">RAM: what the code addresses</text>
<rect x="150" y="50" width="180" height="80" fill="var(--surface)" stroke="currentColor"/>
<text x="240" y="86" text-anchor="middle">.text and .rodata</text>
<text x="240" y="108" text-anchor="middle" fill="var(--muted)">VMA = LMA</text>
<rect x="150" y="130" width="180" height="44" fill="var(--copper-soft)" stroke="currentColor"/>
<text x="240" y="157" text-anchor="middle">.data initial values</text>
<rect x="150" y="174" width="180" height="56" fill="none" stroke="var(--line)" stroke-dasharray="4 4"/>
<text x="240" y="207" text-anchor="middle" fill="var(--muted)">unused flash</text>
<text x="142" y="64" text-anchor="end">0x10000000</text>
<text x="142" y="144" text-anchor="end">0x10000098</text>
<rect x="420" y="50" width="180" height="44" fill="var(--copper-soft)" stroke="currentColor"/>
<text x="510" y="77" text-anchor="middle">.data (run copy)</text>
<rect x="420" y="94" width="180" height="44" fill="var(--sunk)" stroke="currentColor"/>
<text x="510" y="121" text-anchor="middle">.bss, zeroed at reset</text>
<rect x="420" y="138" width="180" height="92" fill="none" stroke="var(--line)" stroke-dasharray="4 4"/>
<text x="510" y="189" text-anchor="middle" fill="var(--muted)">unused RAM</text>
<text x="608" y="64" text-anchor="start">0x20000000</text>
<text x="608" y="108" text-anchor="start">0x20000008</text>
<path d="M330 152C375 152 375 72 410 72" stroke="var(--copper)" stroke-width="2" fill="none"/>
<path d="M408 66L420 72L408 78Z" fill="var(--copper)"/>
<text x="375" y="176" text-anchor="middle" fill="var(--muted)">copy</text>
<text x="375" y="194" text-anchor="middle" fill="var(--muted)">at reset</text>
<text x="360" y="258" text-anchor="middle" fill="var(--muted)">.data: LMA 0x10000098 (stored), VMA 0x20000000 (used by the code), 8 bytes</text>
<text x="360" y="280" text-anchor="middle" fill="var(--muted)">.bss: 4 bytes at 0x20000008, nothing stored in flash</text>
</svg>`,
    },
    {
      t: 'worked',
      title: 'Placing an image after a bootloader',
      problem: `Take the linker script sketch above, but suppose the bottom of flash belongs to a bootloader, as in the 2024 and 2025 eCTF designs: it occupies \`0x10000000\` to \`0x1000E000\`, and team firmware starts at \`0x1000E000\`. So the \`FLASH\` region's \`ORIGIN\` becomes \`0x1000E000\`. After linking, \`.text\` (with \`.rodata\`) is \`0x2A50\` bytes, \`.data\` is \`0x40\` bytes and \`.bss\` is \`0x1C8\` bytes; RAM still starts at \`0x20000000\`. Work out every address the startup code uses, the flash range the image occupies, and how to confirm it before flashing.`,
      steps: [
        {
          ask: 'Where does .text start and end?',
          md: `It is placed at the start of the region: \`0x1000E000\` up to 0x1000E000 + 0x2A50 = **\`0x10010A50\`** (exclusive). VMA and LMA are equal.`,
        },
        {
          ask: 'What are _sidata, _sdata and _edata?',
          md: `The initial values of \`.data\` follow \`.text\` in flash, so \`_sidata\` = **\`0x10010A50\`**. In RAM, \`_sdata\` = **\`0x20000000\`** and \`_edata\` = 0x20000000 + 0x40 = **\`0x20000040\`**. The startup loop copies 0x40 = 64 bytes.`,
        },
        {
          ask: 'What are _sbss and _ebss?',
          md: `\`.bss\` follows \`.data\` in RAM: \`_sbss\` = **\`0x20000040\`**, \`_ebss\` = 0x20000040 + 0x1C8 = **\`0x20000208\`**. The startup loop clears 0x1C8 = 456 bytes. All three sizes are multiples of 4, so the \`ALIGN(4)\` lines add nothing here.`,
        },
        {
          ask: 'Which flash bytes does the image occupy, and does it stay clear of the bootloader?',
          md: `It holds \`.text\` plus the \`.data\` initial values: 0x2A50 + 0x40 = 0x2A90 = **10 896 bytes**, from \`0x1000E000\` to \`0x10010A8F\` inclusive. The lowest address is the region's origin, which is the first byte after the bootloader's range, so nothing overlaps.`,
        },
        {
          ask: 'How do you confirm this on the real ELF before you flash?',
          md: `Run \`objdump -h\` and read the LMA column: the lowest LMA must be \`0x1000E000\`, and LMA + size of the last loaded section must not pass the end of the region. Then check \`nm\` for \`_sidata\`, \`_sdata\` and \`_ebss\`. If the lowest LMA were \`0x10000000\`, a tool that writes the image at its link address would write over the bootloader.`,
        },
      ],
      takeaway: `With the origin moved, every flash address shifts by the same amount and the RAM addresses do not change. The check that carries over is to read the lowest and highest load addresses from the linked ELF and compare them with the flash layout before anything is written.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: linking and flashing next to a bootloader',
      md: `A wrong \`MEMORY\` origin does not show up as a build error. The image links cleanly for the wrong addresses, and the damage happens when it is written: on a board that shares flash with a bootloader, it can overwrite the bootloader, and without a bootloader you may have no ordinary way to load the next image.

- Take the origin and length from the vendor's or the bootloader's linker file for your part, never from memory or from another chip's project.
- Before the first flash of a changed linker script, read the load addresses from \`objdump -h\` and compare them with the flash layout, as in the worked example above.
- Know your recovery path before you need it: how to reach the chip through its debug port and restore a known-good bootloader and application. Try that once on a development board.
- Change one thing at a time. A new linker script and new startup code in the same flash leave you two suspects when the board does not start.`,
    },
    {
      t: 'widget',
      name: 'memory-map',
      props: { platform: 'max78000' },
      caption: "These are the address ranges that a linker script's MEMORY block has to match.",
    },
    {
      t: 'predict',
      q: 'A linker script places `.data` in RAM but omits the `AT > FLASH` part, and the image is written to flash as a raw binary. After reset, what value does a global declared as `uint32_t baud = 115200;` hold?',
      choices: [
        {
          t: 'Unpredictable: nothing ever put 115200 into RAM',
          ok: true,
          why: 'RAM contents do not survive power-off, and a raw flash image cannot contain RAM. Without a load address in flash, the initial values are not part of what gets programmed.',
        },
        {
          t: '115200, because the compiler emits code that stores the initial value before `main`',
          why: "The compiler only records the initial value in the object file. Getting it into RAM at run time is the startup code's job, and the startup code needs a copy that the linker script has placed in flash.",
        },
        {
          t: '0, because the hardware clears all RAM at reset',
          why: 'The hardware does not clear RAM at reset. Only `.bss` is zeroed, and the startup code does that too.',
        },
      ],
      reveal:
        'Without `AT > FLASH`, the load address of `.data` equals its run address. The linker records "these bytes belong at 0x20000000". A flash programmer cannot put them there. And `_sidata` now equals `_sdata`, so the startup loop copies RAM onto itself.\n\nThe symptom is distinctive: `const` data and code are fine, zero-initialised variables are fine, but every variable with a non-zero initialiser is wrong.\n\nThere is a second sign, and it appears at build time. `objcopy -O binary` fills the gap between the flash and RAM addresses, so the `.bin` balloons (in the test link behind this lesson\'s sketch, from 160 bytes to 256 MB). If you see either sign during bring-up, read the linker script and the startup file before anything else.',
    },
    {
      t: 'check',
      questions: [
        {
          q: 'To save flash you add `-Wl,--gc-sections` to a project whose linker script says `.text : { *(.isr_vector) *(.text*) *(.rodata*) } > FLASH`. The link succeeds. What can happen at the next reset?',
          kind: 'arch',
          choices: [
            {
              t: 'The table can be dropped, so boot fails',
              ok: true,
              why: 'Without `KEEP`, the vector table looks unused to the garbage collector, because no code refers to it. Only the CPU reads it, at reset, and by then it is gone.',
            },
            {
              t: 'Nothing changes: only unused functions are removed',
              why: 'The garbage collector decides what is unused by following references in the code, and nothing in the code refers to the vector table.',
            },
            {
              t: 'The link fails, since the table is required',
              why: 'The linker has no idea that the hardware needs the table. An unreferenced section is discarded without an error.',
            },
            {
              t: 'Only `.data` is collected, so code is safe',
              why: 'Section garbage collection applies to every input section, code included. Removing unused code is how it saves flash.',
            },
          ],
        },
      ],
    },

    `## How SDK build systems wrap all this

That was a lot of machinery, and you rarely write the startup file and linker script from scratch. Each vendor's SDK supplies them, along with a build system that selects the right ones. Here is how the three SDKs used in this course compare:

| | ESP-IDF | Analog Devices MSDK | TI MSPM0 SDK |
|---|---|---|---|
| Build system | **CMake** driven by \`idf.py\` (with Ninja underneath) | **GNU Make**: the project Makefile includes the SDK's makefiles | Makefiles per example and toolchain, or Code Composer Studio projects; configuration generated by **SysConfig** |
| Unit of code | *Component*: a directory with a \`CMakeLists.txt\` calling \`idf_component_register(...)\` | Source directories plus SDK peripheral-driver and board libraries | Source files plus DriverLib |
| Configuration | Kconfig → \`sdkconfig\` (\`idf.py menuconfig\`) | Make variables (target, board) and \`MAXIM_PATH\` pointing at the SDK | SysConfig \`.syscfg\` file generating \`ti_msp_dl_config.c/.h\` |
| Compiler | \`xtensa-esp32-elf-gcc\` or \`riscv32-esp-elf-gcc\` | \`arm-none-eabi-gcc\` (and a RISC-V GCC for the second core) | TI Arm Clang, GCC, IAR or Keil |
| Linker script and startup | Generated and supplied by IDF; you edit the partition table, not the script | Supplied per device under the SDK's CMSIS device directory | Supplied per device and toolchain (\`.cmd\` for TI Clang) |
| Typical commands | \`idf.py set-target esp32\`, \`idf.py build\`, \`idf.py flash monitor\` | \`make\` in the project directory | \`make\` in the example's toolchain directory, or build in CCS |

This table is at the level of detail in docs/FACTS and the vendors' repositories. For variable names and options, read the ESP-IDF build system guide, the MSDK user guide and the MSPM0 SDK documentation for the version you install.

Whichever SDK you use, two practical points apply:

- **Find the actual compiler commands.** Every one of these build systems can print them (\`idf.py -v build\`, \`make V=1\` or \`make VERBOSE=1\` depending on the makefiles). When a build misbehaves, the command line with its \`-mcpu\`, \`-I\`, \`-D\` and \`-T\` flags tells you what really happened.
- **Your portable modules don't care which SDK it is.** You add \`ringbuf.c\`, \`line_rx.c\` and \`lock.c\` from this section to an IDF component's source list or an MSDK Makefile's source variable unchanged. Only the HAL file is per target.

To make the second point concrete, here is the ESP-IDF version:`,
    {
      t: 'code',
      lang: 'cmake',
      status: 'idf-checked',
      caption:
        "The two CMake files of an ESP-IDF project that pulls in the portable modules. They were checked by building this project by hand, with this section's port files (port/main_esp32.c, port/hal_esp32.c), for the esp32 target with ESP-IDF v6.1 (`idf.py build` exited 0). The result was not run on a board.",
      code: C`# CMakeLists.txt  (project root)
cmake_minimum_required(VERSION 3.22)
include($ENV{IDF_PATH}/tools/cmake/project.cmake)
project(doorlock)

# main/CMakeLists.txt
idf_component_register(
    SRCS         "main_esp32.c" "hal_esp32.c"
                 "../shared/src/app.c" "../shared/src/ringbuf.c"
                 "../shared/src/line_rx.c" "../shared/src/lock.c"
    INCLUDE_DIRS "../shared/include"
    PRIV_REQUIRES esp_driver_uart esp_driver_gpio esp_timer
)`,
      explain: [
        {
          lines: '2-4',
          md: "Every IDF project needs these three lines, in this order. `project.cmake` is IDF's build system. Including it is what brings in the cross-compiler, the flags, the startup code, the generated linker scripts and FreeRTOS, which is everything the last section listed. `project()` names the output (`build/doorlock.elf`, `.bin`, `.map`).",
        },
        {
          lines: '7-11',
          md: 'One function call declares a component. You give it the sources (paths are relative to the component directory and may point outside it) and the include directories those sources need.',
        },
        {
          lines: '12',
          md: '`PRIV_REQUIRES` lists the components whose headers these sources include: `driver/uart.h` lives in `esp_driver_uart`, `driver/gpio.h` in `esp_driver_gpio`, `esp_timer.h` in `esp_timer`. They are private because no header of *this* component exposes them.\n\nThe component named `main` is a special case. By default it automatically requires every other component, so you could leave this line out there. Any other component needs it, and so does `main` when the project sets the `MINIMAL_BUILD` property to trim the build.',
        },
      ],
    },

    `## Reproducible builds

At the start of the lesson we said the build has to give the same result on every machine. Now we can be exact about what that means. A build is **reproducible** if the same source produces a bit-for-bit identical image, on any machine, at any time.

Getting there takes real effort, and it's worth it for three reasons:

- **Trust.** If anyone can rebuild a release and get the same hash, a binary can be checked against its source. That is the basis for auditing what is actually flashed, and for spotting a tampered build machine.
- **Debugging.** The ELF you rebuild next year has the same addresses as the image in the field, so a crash PC still maps to the right line.
- **Teams and competitions.** The eCTF organisers build your design from your repository with your documented procedure. In 2024 the environment was pinned with Nix (\`shell.nix\`) and Poetry, with the MSDK at tag \`v2023_06\`. In 2025 a Dockerfile (\`FROM ubuntu:24.04\`) installed \`gcc-arm-none-eabi\` and MSDK tag \`v2024_02\`. In 2026 a Dockerfile installs a specific MSPM0 SDK release and a specific TI Arm Clang version (docs/FACTS). The tools change each year and the pattern stays the same: **the environment is part of the source**.

So what makes two builds of the same source differ? Here are the usual causes, with the fix for each:

| Source of variation | Fix |
|---|---|
| Different compiler or SDK version | Pin exact versions in a Dockerfile, Nix file or lock file; never "latest" |
| Unpinned base image (\`ubuntu:24.04\` gets updates) | Pin the image by digest, or accept and document the residual drift |
| \`__DATE__\`, \`__TIME__\`, build timestamps in the image | Do not use them; or set \`SOURCE_DATE_EPOCH\` |
| Absolute paths embedded via \`__FILE__\` and debug info | \`-ffile-prefix-map=$(pwd)=.\` |
| File order from directory listing (\`wildcard\`, globbing) | Sort source lists explicitly |
| Random seeds or per-build secrets | Generate secrets in a separate, explicit step, not inside the compile |

The timestamp row is the easiest to see for yourself. This program prints when it was built:`,
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption: 'ver.c: because of the build timestamp, two builds of identical source come out different.',
      code: C`#include <stdio.h>
int main(void) { puts("built " __DATE__ " " __TIME__); return 0; }`,
    },
    `Here it is built twice, a second apart, and then twice more with a fixed \`SOURCE_DATE_EPOCH\`. Each line shows the first 16 hex digits of the image's SHA-256:

\`\`\`
$ gcc -std=c11 -Wall -Wextra ver.c -o v1; sha256sum v1
a3c6569858f33792...
$ gcc -std=c11 -Wall -Wextra ver.c -o v1; sha256sum v1
8e22acd9633a4bf1...                      <- same source, different image
$ SOURCE_DATE_EPOCH=1700000000 gcc -std=c11 -Wall -Wextra ver.c -o v2; sha256sum v2
e9ebc849abe412a8...
$ SOURCE_DATE_EPOCH=1700000000 gcc -std=c11 -Wall -Wextra ver.c -o v2; sha256sum v2
e9ebc849abe412a8...                      <- identical
$ ./v2
built Nov 14 2023 22:13:20
\`\`\`

The first two hashes differ even though the source didn't change. The last two match, because GCC honours \`SOURCE_DATE_EPOCH\` for \`__DATE__\` and \`__TIME__\`. The cleaner fix is to embed the git commit hash instead of a time.

For the first row of the table, pinning the compiler and SDK, the usual tool is a container:`,
    {
      t: 'code',
      lang: 'dockerfile',
      status: 'reviewed',
      caption:
        "A skeleton of a pinned build container. The version strings are placeholders, so take the real ones from your SDK's release page and record them.",
      code: C`FROM ubuntu:24.04

# 1. Toolchain from the distribution, at whatever version this base image provides.
RUN apt-get update && apt-get install -y --no-install-recommends \
        make git ca-certificates gcc-arm-none-eabi libnewlib-arm-none-eabi \
    && rm -rf /var/lib/apt/lists/*

# 2. SDK at an exact tag, never a branch.
ARG SDK_TAG=v0000_00
RUN git clone --depth 1 --branch ${'$'}{SDK_TAG} https://github.com/analogdevicesinc/msdk.git /opt/msdk
ENV MAXIM_PATH=/opt/msdk

# 3. The build is one command, run on the source tree mounted at /src.
WORKDIR /src
CMD ["make", "-C", "/src", "release"]`,
      explain: [
        {
          lines: '1',
          md: 'A tag such as `ubuntu:24.04` moves when the image is patched, so it does not name one fixed image. Pin `ubuntu@sha256:…` if you need bit-exact results months apart.',
        },
        {
          lines: '9-10',
          md: 'The SDK version is an explicit argument, so a reviewer can see it and any change to it shows up in review.',
        },
        {
          lines: '14-15',
          md: 'With this, anyone who has Docker runs the same compiler on the same SDK: `docker build -t fw . && docker run --rm -v "$(pwd)":/src fw`. The outputs appear in the mounted tree. (The 2025 eCTF design goes one step further and mounts a separate output directory, so the source tree can be mounted read-only.)',
        },
      ],
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Committing build outputs, not the recipe',
      md: `The mistake looks like this: a working \`.bin\` is checked into the repository "so everyone has one that works", while the instructions for producing it live in one person's shell history. Six weeks later a one-line change is needed and nobody can rebuild.

The repository must contain the **recipe**: a Dockerfile or equivalent, pinned versions, and one documented command. Verify it by building from a fresh clone on a different machine before every milestone.`,
    },
    {
      t: 'callout',
      kind: 'security',
      md: `Reproducibility interacts with secrets. If a build bakes a per-device key into the image, the images legitimately differ between devices. In that case the key-generation step must be separate, explicit and kept out of the public repository. (The eCTF reference designs generate secrets with dedicated scripts before the firmware build.)

So the full definition of reproducible is: the same source **and the same secrets** give the same image.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'Two builds of the same commit, made in `/build/a` and `/build/b` with the same pinned container and `SOURCE_DATE_EPOCH` set, still differ. Comparing them shows each image contains its own checkout path, from an `assert` message that uses `__FILE__`. Which change makes them match?',
          kind: 'concept',
          choices: [
            {
              t: 'Add `-ffile-prefix-map=$(pwd)=.`',
              ok: true,
              why: 'The flag rewrites the build directory prefix in `__FILE__` and in debug information, so both builds embed the same relative path.',
            },
            {
              t: 'Strip the debug symbols before comparing',
              why: 'Stripping removes symbols and debug data, but a path that `__FILE__` placed in a string is ordinary data in the image and stays.',
            },
            {
              t: 'Set `SOURCE_DATE_EPOCH` to the commit time',
              why: 'That variable fixes timestamps only, and here it is already set. A difference in paths is untouched by it.',
            },
            {
              t: 'Sort the source list in the Makefile',
              why: 'Sorting fixes the order in which files are compiled and linked. It cannot change a path that is embedded inside each object.',
            },
          ],
        },
      ],
    },

    {
      t: 'exercise',
      prompt:
        "A teammate's build of an unchanged commit differs from yours in size by 1.2 KB. You both use the project's Makefile. List what you would compare, in order, to find the cause. Then give the single most likely culprit in one word.",
      hints: [
        'You share the Makefile, so the difference comes from somewhere else. Start with what the Makefile does not control.',
        'Try running `arm-none-eabi-gcc --version` on both machines and compare the output.',
        "A Makefile calls whatever `arm-none-eabi-gcc` comes first in each person's PATH, so two laptops can be running two different compilers.",
      ],
      answer: {
        type: 'text',
        accept: ['.*(compiler|toolchain|gcc).*', '.*version.*'],
        nudge: "Which thing does the Makefile take from each developer's machine without pinning it?",
      },
      solution:
        'Here is the order I would compare things in:\n\n1. The compiler version (`arm-none-eabi-gcc --version`).\n2. The C library variant and version (newlib vs newlib-nano).\n3. The SDK tag (`git describe` in the SDK directory).\n4. The flags actually used (from a verbose build log).\n5. The environment variables the Makefile reads.\n6. The map files, to see which object or library section differs.\n\nThe most likely culprit is the **toolchain version**. A different GCC release optimises differently and ships a different libc build. The cure is to stop comparing laptops and build in the pinned container.',
    },

    `## Putting it together: write a build specification

Write the build specification for a team project that targets a Cortex-M board. It should be one page that a new member, or a competition organiser, could follow on a clean machine. It must state:

- the base image and how it is pinned;
- the exact toolchain and SDK versions;
- the one command that builds;
- where outputs appear and what they are (\`.elf\`, \`.bin\`, \`.map\`);
- how the firmware version and git revision get into the image;
- how someone verifies that their build matches yours.

Then test the idea against this section's host example. Clone the repository into a fresh directory and run \`make -C examples/firmware-eng test\`. What did you need to have installed that the README didn't mention? That list is what a Dockerfile exists to remove.`,
    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF Programming Guide: Build System',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/build-system.html',
        },
        { title: 'CMake documentation', url: 'https://cmake.org/cmake/help/latest/' },
        { title: 'GNU Make manual', url: 'https://www.gnu.org/software/make/manual/make.html' },
        {
          title: 'GNU ld manual: Linker Scripts (MEMORY, SECTIONS, LMA and VMA)',
          url: 'https://sourceware.org/binutils/docs/ld/Scripts.html',
        },
        {
          title: 'newlib: system calls (the stubs to retarget)',
          url: 'https://sourceware.org/newlib/libc.html#Syscalls',
        },
        { title: 'picolibc', url: 'https://github.com/picolibc/picolibc' },
        {
          title: 'Analog Devices MSDK: MAX78000 GCC linker script',
          url: 'https://github.com/analogdevicesinc/msdk/blob/main/Libraries/CMSIS/Device/Maxim/MAX78000/Source/GCC/max78000.ld',
        },
        {
          title: 'TI MSPM0 SDK: MSPM0L2228 linker command file (TI Clang)',
          url: 'https://github.com/TexasInstruments/mspm0-sdk/blob/main/source/ti/devices/msp/m0p/linker_files/ticlang/mspm0l2228.cmd',
        },
        {
          title: 'MITRE eCTF 2025 insecure example: decoder/Dockerfile',
          url: 'https://github.com/mitre-cyber-academy/2025-ectf-insecure-example/blob/master/decoder/Dockerfile',
        },
        {
          title: 'MITRE eCTF 2026 insecure example: firmware/Dockerfile',
          url: 'https://github.com/ectfmitre/2026-ectf-insecure-example/blob/release/firmware/Dockerfile',
        },
        {
          title: 'Reproducible Builds: SOURCE_DATE_EPOCH specification',
          url: 'https://reproducible-builds.org/docs/source-date-epoch/',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'What does the `none` in `arm-none-eabi-gcc` tell you?',
      kind: 'concept',
      choices: [
        {
          t: 'No operating system: bare metal, with startup code and syscalls supplied by you or an SDK',
          ok: true,
          why: 'The OS field of the triplet is "none". So the toolchain\'s libraries assume there is nothing underneath them, and they leave the system-call layer for someone else to provide.',
        },
        {
          t: 'No optimisation: this build of the compiler always behaves as if `-O0` were given',
          why: "You choose the optimisation level with `-O` flags. It has nothing to do with the toolchain's name.",
        },
        {
          t: 'No vendor: the toolchain comes from no chip maker, which is why vendor SDKs cannot be built with it',
          why: 'The field in question is the operating system. This is the standard, widely supported toolchain for Cortex-M, and vendor SDKs such as the MSDK are built with it.',
        },
      ],
    },
    {
      q: 'A bare-metal link fails with `undefined reference to _sbrk`. You never call `_sbrk`. Why is it needed?',
      kind: 'code',
      choices: [
        {
          t: 'Something you linked uses the heap, and newlib obtains its heap memory through an `_sbrk` you supply',
          ok: true,
          why: 'newlib implements the portable parts and calls down to a small set of system stubs. With no OS underneath, each stub that the linked code needs has to come from you or the SDK.',
        },
        {
          t: 'The toolchain is installed incorrectly: a complete installation provides `_sbrk` itself',
          why: 'This is the normal, expected state of a bare-metal toolchain. The library leaves these functions for the platform on purpose.',
        },
        {
          t: '`_sbrk` is the reset handler that the vector table refers to, and no startup file was linked',
          why: '`_sbrk` is the primitive that grows the heap. Reset handling lives in the startup file.',
        },
      ],
    },
    {
      q: 'In a linker script, `.data : { ... } > RAM AT > FLASH` means:',
      kind: 'arch',
      choices: [
        {
          t: 'The section is addressed in RAM at run time; its initial contents are stored in flash',
          ok: true,
          why: 'The run address (VMA) and the load address (LMA) are different. The image carries the bytes in flash, and the reset handler copies them to where the code expects them.',
        },
        {
          t: 'The section is kept in both RAM and flash, and each write updates both copies for redundancy',
          why: 'There is one working copy, and it is in RAM. The flash copy is only the source for initialisation at each boot. It is never written at run time.',
        },
        {
          t: 'The section goes to RAM, unless RAM is full, in which case the linker places it in flash',
          why: 'Placement is fixed at link time. If a region overflows, the link fails. The linker has no fallback.',
        },
      ],
    },
    {
      q: 'Which of these breaks build reproducibility?',
      kind: 'concept',
      choices: [
        {
          t: 'A version string built from `__DATE__` and `__TIME__`',
          ok: true,
          why: 'The image then contains the moment it was compiled, so no two builds match unless you pin the timestamp.',
        },
        {
          t: 'Compiling with `-Os`, because size optimisation is heuristic',
          why: 'Optimisation is deterministic. Give the same compiler the same flags and input, and it produces the same output.',
        },
        {
          t: 'Embedding the git commit hash of the source in the image',
          why: 'The hash depends only on the source revision, so it is identical for every build of that revision.',
        },
        {
          t: 'Using a Makefile instead of CMake to drive the compiler',
          why: 'Which build tool you use does not matter, as long as its inputs and the tool versions are pinned.',
        },
      ],
    },
    {
      q: "The 2025 eCTF reference design built in Docker with apt's `gcc-arm-none-eabi` and a pinned MSDK tag; the 2026 design uses TI Arm Clang and the MSPM0 SDK. What should a team take from this when moving its own code between years?",
      kind: 'arch',
      choices: [
        {
          t: 'Portable modules behind a HAL carry over; compiler flags, linker files and SDK calls are redone',
          ok: true,
          why: 'The toolchain and SDK belong to one target. Portable C with host tests survives the change, and code written directly against one SDK does not.',
        },
        {
          t: 'Nothing needs to change: both are Arm Cortex-M targets and standard C compiles for either',
          why: 'The two environments share the language. Their register maps, driver APIs, startup code, linker files and even compiler flags are different.',
        },
        {
          t: 'Only the Dockerfile needs the new board name; the Makefile, linker file and sources stay as they are',
          why: 'The old Dockerfile installs a different compiler and SDK from the ones the new target needs. The flags, linker file syntax and driver calls differ as well.',
        },
      ],
    },
    {
      q: 'You flash a new board and globals with non-zero initialisers hold garbage, while `const` tables and zero-initialised variables are correct. Where do you look first?',
      kind: 'arch',
      choices: [
        {
          t: "The startup code's `.data` copy loop and the linker-script symbols that it relies on",
          ok: true,
          why: '`.data` is the only section that depends on the flash-to-RAM copy. `.rodata` is read in place and `.bss` is only zeroed, so this pattern points straight at that step.',
        },
        {
          t: 'The UART baud-rate setting, since a wrong divisor corrupts values on the way out',
          why: 'A wrong baud rate garbles what you see on the serial port. It cannot change the contents of variables in RAM.',
        },
        {
          t: 'The optimisation level, since `-O2` may drop initialisers it thinks unused',
          why: 'The optimisation level does not decide whether initial values reach RAM. The startup code does that, and it does it at every level.',
        },
      ],
    },
  ],
};

/* ============================================================== 9. Testing */
const testing: Lesson = {
  id: 'fw-testing',
  title: 'Testing firmware',
  minutes: 55,
  summary:
    'You will write unit tests that run on the host, see what a fake HAL makes testable, and find out where hardware-in-the-loop fits. We also cover how to derive test cases from requirements, and why every bug gets a regression test.',
  skills: ['fw-host-test', 'fw-sanitizers'],
  blocks: [
    `## Why firmware needs automated tests

You flash a board, try it, and it works. What have you learned? You've checked one path through the code, on one board, at one time. You've learned nothing about the third wrong PIN, a line of exactly the maximum length, a byte arriving while the latch is closing, or the 49th day of uptime.

You could test those cases by hand on hardware, but it's slow (flash, connect, type, watch) and hard to repeat exactly. For some cases it's impossible, such as making a flash write fail on demand. In practice it doesn't get done, and the first person to exercise those cases is a customer or an attacker.

Automated tests run hundreds of precise checks in a second, every time the code changes. They do need code that *can* run on your computer, and that is what the last five lessons arranged.`,

    `## The test pyramid for firmware

Not every test runs in the same place. Firmware teams usually think in five levels, from tests of one module on the host down to a person at the bench:

| Level | What runs | Where | Speed | Finds |
|---|---|---|---|---|
| **Unit tests** | One module, real code | Host | Milliseconds | Logic errors, boundary errors, memory errors (with sanitizers) |
| **Integration tests on a fake HAL** | The whole application above the HAL | Host | Milliseconds | Wrong interactions between modules, protocol and timeout behaviour |
| **Simulator / emulator** | The real target binary | Host (QEMU, Renode, vendor simulators) | Seconds | Startup, linker-script and some driver errors, where the peripheral models are good enough |
| **Hardware-in-the-loop (HIL)** | The real binary on the real board, driven and observed by a test rig | Bench | Seconds to minutes | Timing, electrical behaviour, real peripherals, driver bugs |
| **Manual / exploratory** | A person | Bench | Slow | What nobody thought to automate |

Most of your tests should sit at the top of the table, because those are fast and exact. You still need the lower levels: no host test will tell you that the UART pins are swapped or that the ISR takes too long. The mistake to avoid is doing *everything* at the bottom.

The eCTF has used both ends. Its 2022 reference design could run in an emulator (a custom QEMU image) as well as on the physical board, per that year's repository.`,
    {
      t: 'figure',
      caption:
        'The five test levels as a pyramid: most tests belong in the wide, fast host levels at the bottom, fewer on the bench at the top. Bar widths are illustrative.',
      svg: `<svg viewBox="0 0 640 280" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
<text x="440" y="24" fill="var(--muted)">where it runs, speed</text>
<rect x="130" y="40" width="180" height="36" rx="4" fill="var(--warn-soft)" stroke="currentColor"/>
<text x="220" y="63" text-anchor="middle">Manual / exploratory</text>
<text x="440" y="63">bench, slow</text>
<rect x="105" y="80" width="230" height="36" rx="4" fill="var(--warn-soft)" stroke="currentColor"/>
<text x="220" y="103" text-anchor="middle">Hardware-in-the-loop</text>
<text x="440" y="103">bench, seconds to minutes</text>
<rect x="80" y="120" width="280" height="36" rx="4" fill="var(--surface)" stroke="currentColor"/>
<text x="220" y="143" text-anchor="middle">Simulator / emulator</text>
<text x="440" y="143">host, seconds</text>
<rect x="55" y="160" width="330" height="36" rx="4" fill="var(--ok-soft)" stroke="currentColor"/>
<text x="220" y="183" text-anchor="middle">Integration tests on a fake HAL</text>
<text x="440" y="183">host, milliseconds</text>
<rect x="30" y="200" width="380" height="36" rx="4" fill="var(--ok-soft)" stroke="currentColor"/>
<text x="220" y="223" text-anchor="middle">Unit tests</text>
<text x="440" y="223">host, milliseconds</text>
<text x="320" y="266" text-anchor="middle" fill="var(--muted)">Lower bars: faster, more exact, more tests. Upper bars: closer to the real hardware.</text>
</svg>`,
    },

    `## Unit tests on the host

Let's start at the top of the table. A **unit test** calls a function with inputs you choose and checks the result. You don't need a framework to start. This is the entire harness used by the examples:`,
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption: 'examples/firmware-eng/tests/test.h (excerpt)',
      code: C`static int t_checks, t_failures;

#define CHECK(cond) do { \
        t_checks++; \
        if (!(cond)) { t_failures++; printf("  FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond); } \
    } while (0)

#define CHECK_STR(actual, expected) do { \
        t_checks++; \
        if (strcmp((actual), (expected)) != 0) { \
            t_failures++; \
            printf("  FAIL %s:%d: got \"%s\", expected \"%s\"\n", __FILE__, __LINE__, (actual), (expected)); \
        } \
    } while (0)

#define RUN(test_fn) do { test_fn(); printf("  ran %s\n", #test_fn); } while (0)

#define TEST_REPORT(name) \
    (printf("%s: %d checks, %d failures\n", (name), t_checks, t_failures), t_failures ? 1 : 0)
`,
      explain: [
        {
          lines: '3-6',
          md: '`CHECK` records a failure with its file and line and then **keeps going**, so a single run reports every failing check. The `#cond` part turns the expression into the text that gets printed on failure.',
        },
        {
          lines: '16',
          md: '`RUN` prints the name of each test as it executes. If a test crashes outright (or a sanitizer aborts), the last name printed tells you where it happened.',
        },
        {
          lines: '18-19',
          md: 'The process exit status is non-zero if anything failed. That is what lets `make test`, or a CI server, stop on failure.',
        },
      ],
    },
    `Here are two tests for the ring buffer, written with that harness:`,
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption: 'examples/firmware-eng/tests/test_ringbuf.c (excerpt)',
      code: C`static void test_full_drops_newest(void)
{
    uint8_t b;
    rb_init(&rb, storage, 8);
    for (uint8_t i = 0; i < 7; i++) CHECK(rb_put(&rb, i));
    CHECK(rb_free(&rb) == 0);
    CHECK(!rb_put(&rb, 99));                 /* eighth byte does not fit */
    CHECK(rb.dropped == 1);
    CHECK(rb_count(&rb) == 7);
    CHECK(rb_get(&rb, &b) && b == 0);        /* oldest data survived */
}

static void test_wraparound_many_times(void)
{
    uint8_t b;
    rb_init(&rb, storage, 8);
    for (int i = 0; i < 1000; i++) {         /* indices wrap 250 times */
        CHECK(rb_put(&rb, (uint8_t)i));
        CHECK(rb_put(&rb, (uint8_t)(i + 1)));
        CHECK(rb_get(&rb, &b) && b == (uint8_t)i);
        CHECK(rb_get(&rb, &b) && b == (uint8_t)(i + 1));
    }
    CHECK(rb_count(&rb) == 0);
    CHECK(rb.dropped == 0);
}`,
      explain: [
        {
          lines: '1-11',
          md: 'This is a boundary test. It fills the buffer to exactly its capacity (7), tries one more, and then checks *three* things: the put was refused, the drop was counted, and the old data is intact.',
        },
        {
          lines: '13-25',
          md: 'A thousand rounds of put-put-get-get make the indices wrap 250 times. If there is a wrap bug that needs the head at one particular index, it cannot hide from this.',
        },
      ],
    },
    `To run them, \`make test\` builds each test program with \`-fsanitize=address,undefined\` and runs it:

\`\`\`
test_ringbuf: 4043 checks, 0 failures
test_line_rx: 18 checks, 0 failures
test_lock: 18 checks, 0 failures
test_app: 28 checks, 0 failures
ALL TESTS PASSED
\`\`\`

(The \`ran test_…\` lines are omitted.) Because the sanitizers from the build lesson are on, every memory access these tests make is checked as well.

When your project outgrows a header of macros, **Unity** and **CppUTest** are small frameworks widely used for embedded C, and ESP-IDF integrates Unity for both host and on-target tests.`,
    {
      t: 'check',
      questions: [
        {
          q: '`test_full_drops_newest` gives the ring buffer 8 bytes of storage and expects 7 puts to succeed. You copy the test for a buffer with 32 bytes of storage. What should the copy check to stay a boundary test?',
          kind: 'code',
          choices: [
            {
              t: '31 puts succeed and the 32nd is refused',
              ok: true,
              why: 'The buffer keeps one slot empty so that full and empty can be told apart, which is why 8 bytes held 7. With 32 bytes the edge is at 31, and the test has to land on it.',
            },
            {
              t: '32 puts succeed and the 33rd is refused',
              why: 'That treats every slot as usable. With one slot always kept empty, the 32nd put is already refused, so this test fails against correct code.',
            },
            {
              t: '20 puts succeed and the 21st also succeeds',
              why: 'Both puts sit in the middle of the range. The test passes, but it never reaches the edge where the full check is made.',
            },
            {
              t: '7 puts succeed, exactly as in the original',
              why: 'Seven was the edge for 8 bytes of storage. With 32 bytes it is far from the edge, so the full check is never exercised.',
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'note',
      title: 'What a host test cannot tell you',
      md: `Your host is a 64-bit little-endian machine with a different compiler back end, so a passing host test leaves some things unproven:

- timing;
- behaviour that depends on \`int\` being 32 bits versus pointer size (use fixed-width types and this mostly disappears);
- alignment faults (x86 tolerates unaligned access, Cortex-M0+ does not);
- anything in the HAL port itself;
- stack depth on the target.

To get closer to the target's type sizes, compile the host tests with \`-m32\` where available. And run a smaller set of tests on the target as well.`,
    },

    `## Deriving tests from requirements

You now know how to write a test. The harder question is which tests to write. Good tests come from the requirements: you write the requirements as numbered, checkable sentences, and then for each one you produce test cases using four techniques.

Here are the requirements for the door lock:

- **R1** A correct PIN in state LOCKED opens the latch.
- **R2** The latch closes 5000 ms after opening, or at once on a LOCK command.
- **R3** Three consecutive wrong PINs cause a 30 000 ms lockout during which every PIN is refused.
- **R4** A command line longer than 24 characters is ignored and does not affect the next line.

And here are the four techniques, each applied to the lock:

| Technique | Idea | Cases for the lock |
|---|---|---|
| **Equivalence classes** | Split inputs into groups that should behave alike; test one of each | correct PIN; wrong PIN of right length; too short; too long; empty; non-PIN command |
| **Boundary values** | Bugs live at edges: test at, just below and just above each limit | 4999 ms vs 5000 ms (R2); 2 vs 3 wrong PINs (R3); 24 vs 25 characters (R4); 29 999 vs 30 000 ms |
| **State coverage** | Every state × every event, including "should be ignored" | correct PIN in LOCKOUT; LOCK in LOCKED; wrong PIN in UNLOCKED |
| **Error and abuse cases** | What a hostile or broken sender does | all 256 byte values; a flood larger than the FIFO; a command split across polls; PIN with a correct prefix |

Each row of the right-hand column is a test in \`tests/test_lock.c\`, \`tests/test_line_rx.c\` or \`tests/test_app.c\`. You can trace one to see the link: \`test_latch_closes_after_timeout\` checks R2 at \`LOCK_UNLOCK_MS - 1\` (still open) and one millisecond later (closed). That is the boundary-value row for R2, 4999 ms against 5000 ms.`,
    {
      t: 'predict',
      q: 'Requirement R3 says "three consecutive wrong PINs". A developer tests: three wrong PINs → lockout. Passes. Which additional test is most likely to find a real bug?',
      choices: [
        {
          t: 'Two wrong, one correct, LOCK, two wrong: must NOT lock out',
          ok: true,
          why: 'This test probes the word "consecutive". Suppose the implementation never resets the counter on success. It passes the simple test and fails this one, and in use it would lock out a legitimate user who mistyped twice last week.',
        },
        {
          t: 'Four wrong PINs in a row',
          why: 'This is useful, but after three the device is already in lockout. The fourth mostly re-tests that lockout ignores input.',
        },
        {
          t: 'The same three wrong PINs again, to make sure the result is repeatable',
          why: 'The test is deterministic and it already passed. Running it again tells you nothing about behaviour you have not tested yet.',
        },
        {
          t: 'One wrong PIN',
          why: 'This checks that one failure does not lock out. The three-PIN test already implies that on its way to three.',
        },
      ],
      reveal:
        'That test exists as `test_good_pin_resets_bad_count` in `tests/test_lock.c`. The habit to take from it: for each requirement, ask which *word* an implementation could plausibly get wrong, and then test that word.',
    },
    { t: 'widget', name: 'c-lab', props: clParseTests },
    {
      t: 'check',
      questions: [
        {
          q: 'In a test, the fake clock reads 12 000 ms when the third consecutive wrong PIN arrives, so R3 starts a 30 000 ms lockout. Which pair of times probes the end of the lockout?',
          kind: 'concept',
          choices: [
            {
              t: 'Refused at 41 999 ms, accepted at 42 000 ms',
              ok: true,
              why: 'The lockout ends at 12 000 + 30 000 = 42 000 ms. One millisecond either side of that edge is where an off-by-one error shows.',
            },
            {
              t: 'Refused at 29 999 ms, accepted at 30 000 ms',
              why: 'Those are the lockout length counted from zero. The lockout starts when the third wrong PIN arrives, so its end moves with that time.',
            },
            {
              t: 'Refused at 12 000 ms, accepted at 42 001 ms',
              why: 'Both results are on the right sides, but 42 001 is past the edge, so code that ends the lockout one millisecond late would still pass.',
            },
            {
              t: 'Refused at 41 000 ms, accepted at 43 000 ms',
              why: 'A second either side of the edge leaves room for an off-by-one error in either direction to pass unnoticed.',
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: 'Choosing fake-clock times that expose a wrap bug',
      problem: `The latch opens when the fake clock reads 4 294 965 000 ms and must close 5000 ms later (R2). The 32-bit millisecond counter wraps after 2³² = 4 294 967 296 ms, about 49.7 days. Pick test times that tell a naive check \`now >= deadline\` apart from the wrap-safe one in \`src/lock.c\`, \`(int32_t)(now - deadline) >= 0\`.`,
      steps: [
        {
          ask: 'Where does the stored deadline land?',
          md: `4 294 965 000 + 5000 = 4 294 970 000, which is past 2³². Stored in a \`uint32_t\` it wraps to 4 294 970 000 − 4 294 967 296 = **2704**. The latch opened 4 294 967 296 − 4 294 965 000 = 2296 ms before the wrap.`,
        },
        {
          ask: 'One millisecond after opening, now = 4 294 965 001. What does each check say?',
          md: `Naive: 4 294 965 001 ≥ 2704 is **true**, so the latch closes on the first tick, 4999 ms early. Wrap-safe: 4 294 965 001 − 2704 = 4 294 962 297 as a \`uint32_t\`, which read as an \`int32_t\` is **−4999**. That is negative, so the deadline has not been reached and the latch stays open. A tick at opening + 1 ms separates the two.`,
        },
        {
          ask: 'Which times test the edge of the 5000 ms itself?',
          md: `Opening + 4999 ms is now = 2703: (int32_t)(2703 − 2704) = **−1**, still open. Opening + 5000 ms is now = 2704: the difference is **0**, closed. Notice that the naive check also gets these two right (2703 ≥ 2704 is false, 2704 ≥ 2704 is true), so the edge pair alone would not find the wrap bug.`,
        },
        {
          md: `So the test opens the latch at 4 294 965 000, then ticks at **4 294 965 001** (expect open), **2703** (expect open) and **2704** (expect closed). The first tick catches the wrong comparison, and the other two check the boundary across the wrap. This is the same idea as \`test_timeout_across_counter_wrap\` in \`tests/test_lock.c\`, with a different start time.`,
        },
      ],
      takeaway: `A fake clock lets you put the counter 49.7 days into its life in a millisecond. Pick a start time shortly before the wrap so the deadline lands after it, then test one time right after the start as well as the two times at the edge: the edge pair finds off-by-one errors, and the early time finds the broken comparison.`,
    },

    `## A regression test for every bug

Requirements give you the tests you can plan in advance. Bugs give you the rest. Whenever a bug is found, whether in the field, on the bench or by a sanitizer, follow the same three steps:

1. **Reproduce it in a test first.** Write the smallest test that fails because of the bug. Run it and watch it fail. (A test you have never seen fail may be testing nothing.)
2. **Fix the code.** The test now passes.
3. **Keep the test for ever.** It is now a *regression test*: if anyone reintroduces the bug, the build breaks that day.

Here's an example from the development of this section's code, and it has a twist. The first version of the flood test in \`tests/test_app.c\` did this:

\`\`\`c
for (int i = 0; i < 100; i++) app_on_rx_byte('x');   /* flood: FIFO holds 63 */
send("\\n");                                          /* end the garbage line */
send("STATUS\\n");
CHECK_STR(fake_tx(), "LOCKED\\n");
\`\`\`

and \`make test\` reported:

\`\`\`
  FAIL tests/test_app.c:107: got "", expected "LOCKED
"
\`\`\`

Here the application was right and the test's assumption was wrong. Let's follow what happened:

1. The FIFO was still full when the \`'\\n'\` arrived, so the newline itself was dropped.
2. With no newline, the parser stayed in its discard state.
3. The following \`STATUS\` line was swallowed as the tail of the garbage.

That is correct behaviour for drop-newest overflow, and it's exactly what a real device does when flooded. The fixed test drains the FIFO first, and the comment in the file records why.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Tests that cannot fail',
      md: `Some tests can't fail whatever the code does: a test with no checks, a check on a value the test itself just set, or \`CHECK(result == result)\`. A test like that adds a green line and no information.

To guard against it, break the code on purpose once for every new test (change \`>=\` to \`>\`) and confirm the test goes red. Techniques that do this systematically are called *mutation testing*.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'In a new parser module you change a `<` in a bounds check to `<=`, rebuild, and the whole suite still passes under the sanitizers. What does that tell you?',
          kind: 'concept',
          choices: [
            {
              t: 'No test exercises the value at that bound',
              ok: true,
              why: 'A boundary test on both sides of the limit would see the extra value get through. A green result here means the edge is untested, so you add that test and watch it fail against the changed code.',
            },
            {
              t: 'The change is harmless, so either version can stay',
              why: 'A passing suite only shows that nothing checks this case. At the bound the two versions behave differently, so at most one of them matches the requirement.',
            },
            {
              t: 'The sanitizers would have caught it if it mattered',
              why: 'Sanitizers report invalid memory accesses and undefined behaviour. An off-by-one that stays inside a larger buffer, or that only changes a decision, breaks no memory rule.',
            },
          ],
        },
      ],
    },

    `## Hardware-in-the-loop, as an idea

Everything so far has run on the host. For the lower levels of the pyramid you need the real board, and a **hardware-in-the-loop (HIL)** rig is what makes the *board* testable by a script. A host program (usually Python) flashes the firmware, drives the board's inputs, and checks its outputs:

\`\`\`
  test script (PC) ── USB-serial ──► UART RX of device under test
        ▲                              │
        │◄── USB-serial ── UART TX ◄───┘
        ├── GPIO adapter / second MCU ──► buttons, door sensor input
        └── logic analyser / ADC ◄────── latch pin, LED pin
\`\`\`

The test cases are the same ones you ran on the fake HAL ("send three wrong PINs, expect LOCKOUT, expect the LED pin high"). That's because the fake-HAL tests are a model of the HIL tests with the physics removed. HIL then adds what only hardware has: real timing (is the latch pulse 5.00 s?), real electrical behaviour, and the HAL port itself.

You can design the firmware so a rig can test it well: give it a \`VERSION\` command so the rig knows what it is testing, make its responses deterministic, and leave no test-only back doors in a release build. The security section shows what happens to debug commands that ship.`,
    {
      t: 'worked',
      title: 'Checking a HIL timing measurement before trusting it',
      problem: `A HIL rig tests the requirement "the latch output stays high for 5 s ± 1 % after a valid command". Its logic analyser samples the latch pin at 1 kHz and records a rising edge at 1.204 s and a falling edge at 6.191 s. These are illustrative numbers. Does the board pass, and what has to be true before you believe the answer?`,
      steps: [
        {
          ask: 'What is the acceptance window?',
          md: `1 % of 5 s is 0.05 s, so the pulse must last between **4.950 s** and **5.050 s**.`,
        },
        {
          ask: 'How long was the pin high?',
          md: `6.191 s − 1.204 s = **4.987 s**.`,
        },
        {
          ask: 'How far off can that number be, given the sample rate?',
          md: `At 1 kHz the analyser looks at the pin once per millisecond, so each edge is placed to within 1 ms of where it really happened. With two edges, the width is uncertain by at most 2 ms: somewhere between **4.985 s** and **4.989 s**. The whole range is inside the window, 35 ms or more above its lower limit, so the resolution is good enough for this requirement.`,
        },
        {
          ask: 'What else must be true before the trace means anything?',
          md: `The probe has to be on the latch pin, its ground has to be connected to the board's ground, and the analyser's input threshold has to suit the pin's logic level. If any of these is wrong you can get a clean-looking trace that measures something else. Confirm the setup once with a known signal, for example by toggling the pin from a test command and seeing both edges where you expect them.`,
        },
      ],
      takeaway: `The board passes: 4.987 s ± 2 ms is inside 4.950 s to 5.050 s. Before you accept any HIL timing result, compare the measurement resolution with the tolerance, and check the probe and ground once against a signal you already know.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: a rig that drives a real board',
      md: `A HIL rig drives real pins, and the firmware it tests drives real outputs: in the door lock, a latch. Two things can damage hardware here.

- **Mismatched connections.** The rig's outputs and the board's inputs must use compatible logic levels and share a ground. Check the voltage levels in both datasheets before you wire them, and add a level shifter where they differ. Measure an output with a meter before you connect it to an input you have not checked.
- **Outputs left on.** A test that fails or is stopped half-way can leave an output switched on. For the first runs, replace the actuator with an LED or a dummy load and power the board from a current-limited supply. Make the rig's teardown put every output in its safe state whether the test passed or not.

If the rig also flashes the board, have it write only the application's address range, check the image as in the build lesson before every flash, and keep a known-good image it can restore.`,
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'How much testing is enough?',
      md: `There is no number that answers this. Here is a policy you can work with:

- every requirement has at least one test;
- every boundary in the requirements has tests on both sides;
- every state/event pair that matters for safety or security has a test;
- every bug ever found has a regression test;
- the whole suite runs under sanitizers on every commit in under a minute, so that nobody is tempted to skip it.

Coverage tools (\`gcc --coverage\` with \`gcov\`) show which lines the tests never executed. Untested lines are a fact worth knowing. In the other direction, 100 % line coverage proves much less than it sounds.`,
    },

    `## Putting it together: add a feature test-first

Add a feature by writing its tests before its code. The new requirement is **R5**: *a \`PIN\` command is refused with \`BUSY\` if it arrives less than 500 ms after the previous \`PIN\` command, whether that one was right or wrong; the refused attempt does not count as a wrong PIN.*

1. Before you touch \`src/\`, add tests to \`examples/firmware-eng/tests/test_app.c\`. Derive them with the table above: at 499 ms, at 500 ms, the first PIN after boot, a refused attempt followed by a correct one, the counter wrap. Run \`make test\` and confirm they fail for the right reason.
2. Implement R5 in \`src/app.c\`. Where does the "time of last attempt" live, and how do you represent "there has been no attempt yet" without a magic timestamp that breaks at wrap?
3. Run \`make test\` until everything passes, including all the old tests.

Here's the reasoning behind the question in step 2. At boot \`hal_millis()\` is 0 and the "last attempt" variable is 0, so a naive implementation refuses the first PIN for the first 500 ms. A separate \`bool\` for "an attempt has been made" is cleaner than a special time value. Your test "the first PIN after boot is accepted" catches this.`,
    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF Programming Guide: Unit Testing (Unity)',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/unit-tests.html',
        },
        { title: 'Unity test framework for C', url: 'https://github.com/ThrowTheSwitch/Unity' },
        { title: 'GCC manual: gcov, a test coverage program', url: 'https://gcc.gnu.org/onlinedocs/gcc/Gcov.html' },
        {
          title: 'MITRE eCTF 2022 insecure example (emulated and physical modes)',
          url: 'https://github.com/mitre-cyber-academy/2022-ectf-insecure-example/blob/master/getting_started.md',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'Why should a new regression test be seen to fail before the bug is fixed?',
      kind: 'concept',
      choices: [
        {
          t: 'To prove the test detects the bug: one that passes before and after checks nothing',
          ok: true,
          why: 'You need to see the test go red and then green. That sequence is the only evidence that the test reacts to the defect it was written for.',
        },
        {
          t: 'Because test frameworks need to see one failing run before they will record a baseline',
          why: 'Frameworks have no such rule. The reason has to do with evidence about the test, and the tooling plays no part in it.',
        },
        {
          t: 'To measure, from red to green, how long the bug takes to fix',
          why: 'How long the fix takes has nothing to do with it. The failing run is there to tell you something about the test itself.',
        },
      ],
    },
    {
      q: 'A function accepts a length from 1 to 64. Which set of test inputs is the best small selection?',
      kind: 'code',
      choices: [
        {
          t: '0, 1, 64, 65, and one mid-range value',
          ok: true,
          why: 'This set tests both boundaries on both sides and adds one representative of the valid class. Off-by-one errors show up exactly at 0/1 and 64/65.',
        },
        {
          t: '10, 20, 30, 40, 50',
          why: 'All five come from the middle of the same equivalence class, so they behave alike. Neither edge gets exercised.',
        },
        {
          t: 'Every value from 1 to 64, so that nothing in the range is missed',
          why: 'This is thorough inside the valid range, but it never tries an invalid length, and that is where missing checks hide.',
        },
        {
          t: 'A random value each run',
          why: 'Random inputs rarely land on the exact boundaries, and when one does fail you will have trouble reproducing it.',
        },
      ],
    },
    {
      q: 'Which bug can a host unit test on a fake HAL NOT find?',
      kind: 'arch',
      choices: [
        {
          t: 'The real UART driver configures the wrong baud-rate divisor',
          ok: true,
          why: 'The fake replaces the driver entirely, so none of the code in the port runs. Only a test on the real hardware, or on a faithful simulator, executes that code.',
        },
        {
          t: 'The lock opens for a correct PIN during lockout',
          why: 'That is pure logic above the HAL, which is exactly what fake-HAL tests exercise.',
        },
        {
          t: 'A 25-character line overflows the line buffer',
          why: 'A parser overflow reproduces on the host, and a sanitizer there reports it immediately.',
        },
        {
          t: 'The relock timeout fails when the millisecond counter wraps',
          why: 'The fake has a clock that the test controls, so you can test this on the host without waiting.',
        },
      ],
    },
    {
      q: 'What is the main purpose of running host tests under ASan and UBSan?',
      kind: 'concept',
      choices: [
        {
          t: 'To turn silent memory and undefined-behaviour errors into immediate, located failures',
          ok: true,
          why: 'Many of these errors produce output that looks correct. The instrumentation checks every access and operation, and it reports the exact line.',
        },
        {
          t: 'To make the tests run faster, since instrumented code skips redundant checks',
          why: 'Sanitizers slow the program down and use more memory. You accept that cost for the checking they do.',
        },
        {
          t: 'To measure which lines of the code the tests execute',
          why: 'Measuring which lines ran is the job of a different tool (`--coverage`/gcov). Sanitizers do not record that.',
        },
      ],
    },
    {
      q: 'A hardware-in-the-loop rig is most valuable for which kind of requirement?',
      kind: 'arch',
      choices: [
        {
          t: '"The latch output stays high for 5 s ± 1 % after a valid command"',
          ok: true,
          why: 'Real timing and pin behaviour only exist on hardware. A fake HAL can check the logic of the timeout, but it cannot tell you what the pin physically does.',
        },
        {
          t: '"A PIN of the wrong length is rejected and counted as a wrong attempt"',
          why: 'This is pure input validation, and a host unit test checks it faster and more precisely.',
        },
        {
          t: '"The checksum function returns 0x26 for the bytes a, b, c"',
          why: 'This is a deterministic computation, so you do not need a board at all to check it.',
        },
      ],
    },
    {
      q: 'A suite reports 100 % line coverage. What does that establish?',
      kind: 'concept',
      choices: [
        {
          t: 'Every line ran at least once; not that the results were checked or that all inputs were tried',
          ok: true,
          why: 'Coverage tells you a line was executed. It does not tell you anyone verified the result. A line can run in a test that asserts nothing, and a line can be correct for the tested inputs and wrong for others.',
        },
        {
          t: 'The code has no remaining bugs on any path the tests can reach',
          why: 'Running a line with one input tells you nothing about how it behaves with other inputs, such as boundary values.',
        },
        {
          t: 'Every requirement has been implemented and has at least one test that exercises it',
          why: 'Coverage is measured against the code that exists. A requirement that was never implemented has no lines to cover, so coverage cannot see that it is missing.',
        },
      ],
    },
  ],
};

export default [build, cross, testing];
