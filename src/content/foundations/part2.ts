// Foundations, lessons 4-6: toolchains and build systems, supporting tools, measuring before guessing.
// "host-tested" blocks were built and run with gcc 13.3 / GNU Make 4.3 / CMake 3.28 + Ninja on Ubuntu 24.04.
// The pyserial script was run against a pseudo-terminal (Python's pty module), not against a board.
// Nothing here was run on physical hardware.

import type { Lesson } from '../../core/types.ts';

const BLINK_H = String.raw`#ifndef BLINK_MATH_H
#define BLINK_MATH_H
#include <stdint.h>

/* Half-period of a blink, in timer ticks, for a given blink frequency. */
uint32_t half_period_ticks(uint32_t tick_hz, uint32_t blink_hz);

#endif`;

const BLINK_C = String.raw`#include "blink_math.h"

uint32_t half_period_ticks(uint32_t tick_hz, uint32_t blink_hz)
{
    if (blink_hz == 0) {
        return 0;               /* caller treats 0 as "LED stays off" */
    }
    return tick_hz / (2u * blink_hz);
}`;

const MAIN_C = String.raw`#include <stdio.h>
#include <inttypes.h>
#include "blink_math.h"

int main(void)
{
    uint32_t ticks = half_period_ticks(1000u, 2u);
    printf("half period = %" PRIu32 " ticks\n", ticks);
    return ticks == 250u ? 0 : 1;
}`;

const MAKEFILE =
  'CC      := gcc\nCFLAGS  := -Wall -Wextra -std=c11 -O1\nOBJS    := main.o blink_math.o\n\nblink_demo: $(OBJS)\n\t$(CC) $(CFLAGS) -o $@ $^\n\n%.o: %.c blink_math.h\n\t$(CC) $(CFLAGS) -c -o $@ $<\n\n.PHONY: clean\nclean:\n\trm -f blink_demo $(OBJS)';

const CMAKELISTS = String.raw`cmake_minimum_required(VERSION 3.16)
project(blink_demo C)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)

add_executable(blink_demo main.c blink_math.c)
target_compile_options(blink_demo PRIVATE -Wall -Wextra)`;

// C lab for the toolchains lesson: the lesson's own function, with a host-side harness that reads its inputs
// from standard input so that every test exercises the function with different numbers.
const HP_HARNESS = String.raw`
/* ---- host-side test harness: do not edit below this line ---- */

/* Read one unsigned decimal number from standard input. */
static uint32_t read_u32(void)
{
    int c = getchar();
    while (c == ' ' || c == '\n') c = getchar();
    uint32_t v = 0;
    while (c >= '0' && c <= '9') {
        v = v * 10u + (uint32_t)(c - '0');
        c = getchar();
    }
    return v;
}

int main(void)
{
    uint32_t tick_hz  = read_u32();
    uint32_t blink_hz = read_u32();
    uint32_t expected = read_u32();
    uint32_t got = half_period_ticks(tick_hz, blink_hz);
    printf("half_period_ticks(%u, %u) = %u\n", tick_hz, blink_hz, got);
    return got == expected ? 0 : 1;
}`;

const HP_STARTER =
  String.raw`#include <stdint.h>
#include <stdio.h>

/* Half-period of a blink, in timer ticks, for a given blink frequency.
   One blink period is 1 / blink_hz seconds; the LED is on for half of it.
   A result of 0 means "LED stays off". */
uint32_t half_period_ticks(uint32_t tick_hz, uint32_t blink_hz)
{
    return tick_hz / 2u * blink_hz;      /* a teammate's version: two faults */
}
` + HP_HARNESS;

const HP_SOLUTION =
  String.raw`#include <stdint.h>
#include <stdio.h>

uint32_t half_period_ticks(uint32_t tick_hz, uint32_t blink_hz)
{
    if (blink_hz == 0) {
        return 0;                        /* defined result instead of a division by zero */
    }
    return tick_hz / (2u * blink_hz);    /* parentheses: divide by the whole product */
}
` + HP_HARNESS;

const READ_PORT = String.raw`#!/usr/bin/env python3
"""Print lines arriving on a serial port, with a timestamp on each."""
import sys
import time

import serial  # provided by the "pyserial" package


def main() -> int:
    port = sys.argv[1] if len(sys.argv) > 1 else "/dev/ttyUSB0"
    baud = int(sys.argv[2]) if len(sys.argv) > 2 else 115200
    start = time.monotonic()
    with serial.Serial(port, baud, timeout=1) as ser:
        while True:
            raw = ser.readline()          # returns b"" if 1 s passes with no newline
            if not raw:
                continue
            text = raw.decode("utf-8", errors="replace").rstrip()
            print(f"[{time.monotonic() - start:8.3f}] {text}", flush=True)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(0)`;

const toolchains: Lesson = {
  id: 'fnd-toolchains',
  title: 'Toolchains and build systems',
  minutes: 70,
  summary:
    "What a cross-compiler is, how to read a Makefile and a CMakeLists.txt, how to install ESP-IDF on Ubuntu, and when you'd choose PlatformIO instead.",
  skills: ['fnd-toolchain', 'fnd-idf-install'],
  blocks: [
    `## What a toolchain and a build system do

Start with something you may have done already. On a laptop, \`gcc main.c -o main\` produces a file the laptop can
run. Could you copy that file to an ESP32 and run it there?

No, for three reasons. The file contains x86-64 machine instructions, for a CPU the ESP32 doesn't have. It expects
Linux to load it into memory and to provide \`printf\`. And the ESP32 has neither Linux nor a file system to copy
it to.

So compared with compiling a program for the laptop itself, four things have to be different: the instructions,
the libraries, where the code is placed in memory, and how the result gets onto the chip.

A **toolchain** is the set of programs that handles the first three. It turns C source on your laptop into
something a microcontroller can execute from its first instruction after reset. A **build system** is the program
that drives the toolchain, deciding which tool to run on which file and in what order.

Why learn the stages instead of running one command and hoping? Because when a build fails, the error always comes
from one specific stage, and if you know the stages you know where to look.`,

    `## From source to a flashable image

Here are the stages in order, with the typical failure at each one.

| Stage | Tool | Input → output | What goes wrong here |
|---|---|---|---|
| Preprocess | \`cpp\` (run by the compiler) | \`.c\` + headers → one expanded source text | "No such file or directory" for a header: an include path is missing |
| Compile | compiler | expanded source → assembly for the *target* CPU | Syntax and type errors, warnings |
| Assemble | assembler | assembly → object file (\`.o\`), machine code with unresolved addresses | Rare in C projects |
| Link | linker, guided by a **linker script** | all \`.o\` files + libraries → one [[ELF]] file with every address fixed | "undefined reference to …": a function was declared but no object file or library defines it. "region FLASH overflowed": the program does not fit |
| Convert | \`objcopy\` or a vendor tool | ELF → raw binary or vendor image (\`.bin\`, \`.hex\`) | Wrong image format or offset for the bootloader |
| Flash | flashing tool | image → the chip's flash memory, over a serial bootloader or a debug probe | Connection and permission problems |

Two points from that table matter for everything later in the course.

**The linker script decides where things live.** On a PC, the operating system chooses addresses when it loads a
program. A microcontroller has no operating system to do that. It has fixed memories at fixed addresses: on a
MAX78000, for example, flash starts at \`0x10000000\` and RAM at \`0x20000000\`. The linker script lists those
regions and assigns code to flash and variables to RAM. You'll read real linker scripts in the MCU architecture
and eCTF sections.

**The ELF file is for you, and the binary is for the chip.** The ELF keeps symbol names, section tables and debug
information, which is what the debugger and the disassembler read. The \`.bin\` is only the bytes that go into
flash.`,

    {
      t: 'figure',
      caption:
        'The six stages from the table, in order. The middle row is what each stage produces; the bottom row is the failure you typically see there. The ELF is what you debug with, and the .bin is what reaches the chip.',
      svg: `<svg viewBox="0 0 720 170" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
<g text-anchor="middle" fill="var(--muted)" font-size="13">
<text x="60" y="18">.c and headers</text>
<text x="420" y="18">linker script, libraries</text>
</g>
<g stroke="var(--sig1)" stroke-width="2" fill="none">
<path d="M60 24v22M420 24v22"/>
<path d="M110 72h18M230 72h18M350 72h18M470 72h18M590 72h18"/>
</g>
<g fill="var(--sig1)">
<path d="M60 50l-4-7h8zM420 50l-4-7h8z"/>
<path d="M130 72l-7-4v8zM250 72l-7-4v8zM370 72l-7-4v8zM490 72l-7-4v8zM610 72l-7-4v8z"/>
</g>
<g fill="var(--surface)" stroke="var(--line)" stroke-width="1.5">
<rect x="10" y="50" width="100" height="44" rx="6"/><rect x="130" y="50" width="100" height="44" rx="6"/><rect x="250" y="50" width="100" height="44" rx="6"/>
<rect x="370" y="50" width="100" height="44" rx="6" stroke="var(--copper)"/><rect x="490" y="50" width="100" height="44" rx="6"/><rect x="610" y="50" width="100" height="44" rx="6"/>
</g>
<g text-anchor="middle">
<text x="60" y="77">Preprocess</text><text x="180" y="77">Compile</text><text x="300" y="77">Assemble</text>
<text x="420" y="77">Link</text><text x="540" y="77">Convert</text><text x="660" y="77">Flash</text>
</g>
<g text-anchor="middle" font-size="13">
<text x="60" y="118">expanded .c</text><text x="180" y="118">assembly</text><text x="300" y="118">object .o</text>
<text x="420" y="118">ELF</text><text x="540" y="118">.bin or .hex</text><text x="660" y="118">chip's flash</text>
</g>
<g text-anchor="middle" font-size="13" fill="var(--muted)">
<text x="60" y="146">header not found</text><text x="180" y="146">syntax, types</text><text x="300" y="146">rare</text>
<text x="420" y="146">undefined reference</text><text x="540" y="146">wrong format</text><text x="660" y="146">port, permission</text>
</g>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: `A build stops with \`fatal error: uart_cfg.h: No such file or directory\`. The file is in the project's \`include/\` directory. Which stage failed, and what is the fix?`,
          kind: 'code',
          choices: [
            {
              t: 'The linker: add uart_cfg.h to the list of files the linker is given.',
              why: `The linker works on object files and libraries, never on headers. A missing definition at link time shows up as "undefined reference", which is a different message.`,
            },
            {
              t: 'The preprocessor: add include/ to the include path (-Iinclude).',
              ok: true,
              why: `\`#include\` is resolved by the preprocessor, which searches only the directories it was given. The file exists, so the search path is what's missing.`,
            },
            {
              t: 'The compiler: the header has a syntax error, so the compiler cannot read it at all.',
              why: `A syntax error produces a message that points at a line inside the header. "No such file or directory" means the header was never found, so its contents were never read.`,
            },
          ],
        },
      ],
    },

    `## Cross-compilers

The compile stage has to produce instructions for the target's CPU while running on yours. A compiler that does
this is a **[[Cross-compiler]]**: it runs on one kind of machine (the *host*, your laptop) and produces code for
another (the *target*).

A cross-compiler's name usually states its target as a *triple*: architecture, vendor or OS, and ABI. (The ABI,
or application binary interface, is the set of conventions compiled code follows, such as how functions pass
arguments.) You can see the triples in the command names below.

| Toolchain | Compiler command | Target | Where you meet it |
|---|---|---|---|
| Native GCC | \`gcc\` | Your own PC | Host-side unit tests, tools, the examples in this lesson |
| GNU Arm Embedded | \`arm-none-eabi-gcc\` | Arm Cortex-M and other 32-bit Arm, no operating system (\`none\`), embedded ABI (\`eabi\`) | Most Cortex-M projects; the eCTF 2024 and 2025 reference builds (MAX78000, through the Analog Devices MSDK) |
| Espressif Xtensa GCC | \`xtensa-esp32-elf-gcc\` and siblings | Xtensa-based ESP chips: ESP32, ESP32-S3 | Installed and selected for you by ESP-IDF |
| Espressif RISC-V GCC | \`riscv32-esp-elf-gcc\` | RISC-V-based ESP chips: ESP32-C3, ESP32-C6 | Installed and selected for you by ESP-IDF |
| TI Arm Clang | \`tiarmclang\` | Arm Cortex-M; an LLVM/Clang-based compiler from TI | The eCTF 2026 reference build (MSPM0L2228) |

Pay attention to the eCTF 2026 line if you come from GCC. That reference design is built with TI Arm Clang
(\`ti-cgt-armllvm\`), and not with \`arm-none-eabi-gcc\`. Most of your C is unaffected. What differs is the
compiler flags, the linker script syntax, some attributes and the supporting utilities (\`tiarmobjcopy\` instead of
\`arm-none-eabi-objcopy\`). Don't assume a flag you know from GCC means the same thing. Check the compiler's own
documentation.

Each compiler comes with the same family of helper tools, named with the same prefix:
\`arm-none-eabi-objdump\` (disassemble), \`-size\` (how big each section is), \`-nm\` (list symbols) and \`-gdb\`
(debugger). On Ubuntu the multi-architecture debugger is packaged as \`gdb-multiarch\`.`,

    {
      t: 'check',
      questions: [
        {
          q: `You ran \`idf.py set-target esp32c6\` and built. Which compiler should you find in the first entry of \`build/compile_commands.json\`?`,
          kind: 'arch',
          choices: [
            {
              t: 'xtensa-esp32-elf-gcc, the compiler ESP-IDF uses for its ESP32 chips.',
              why: `That compiler is for the Xtensa-based chips. The ESP32 family mixes two CPU architectures, and the chip you named isn't one of the Xtensa ones.`,
            },
            {
              t: 'riscv32-esp-elf-gcc',
              ok: true,
              why: `The ESP32-C6 has a RISC-V core, so ESP-IDF selects its RISC-V cross-compiler. If the file showed anything else, the target setting would be the first thing to check.`,
            },
            {
              t: 'arm-none-eabi-gcc, because it is the common compiler for bare-metal 32-bit microcontrollers.',
              why: `It is common for Arm Cortex-M targets, but it emits Arm instructions. A compiler has to match the CPU it targets, and no ESP32 chip in this table has an Arm core.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'note',
      title: 'How to find out which compiler a build really used',
      md: `Don't guess from the documentation, because the build can tell you. CMake-based projects, including ESP-IDF, can write a file named \`compile_commands.json\` into the build directory. It contains the exact compiler command line for every source file.

Open it and read the first entry. The compiler's full path, every \`-I\` include path and every \`-D\` definition are all there.

For a Makefile project, \`make V=1\` or \`make -n\` usually prints the commands.`,
    },

    `## Make: rebuild only what changed

A project has many source files, and recompiling all of them after every edit wastes time. **Make** solves that
one problem. You tell it which files depend on which, and the commands that produce them. It then runs only the
commands whose inputs are newer than their outputs.

You write that information in a Makefile, which is a list of **rules**:

\`\`\`text
target: prerequisites
<TAB>command that builds target from prerequisites
\`\`\`

Let's look at a complete small project. Its one function computes how many timer ticks an LED should stay on or
off. It's the kind of pure logic you can, and should, test on your PC before it goes near a board.`,

    { t: 'code', lang: 'c', status: 'host-tested', caption: 'blink_math.h', code: BLINK_H },
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption: 'blink_math.c',
      code: BLINK_C,
      explain: [
        {
          lines: '5-7',
          md: `Division by zero is undefined behaviour in C, so what happens depends on the target. On a Cortex-M0+, which has no divide instruction, it would call a library routine. On other cores it may raise a fault. The guard makes the behaviour defined on every target.`,
        },
        {
          lines: '8',
          md: `Integer division truncates. The \`u\` suffix keeps the arithmetic unsigned, so the result doesn't depend on how wide \`int\` is on the target.`,
        },
      ],
    },
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption: 'main.c is a host-side check. Its exit status is 0 only if the result is right.',
      code: MAIN_C,
    },
    {
      t: 'code',
      lang: 'makefile',
      status: 'host-tested',
      caption: 'Makefile. The indented lines must start with a TAB character. Spaces will not work.',
      code: MAKEFILE,
      explain: [
        {
          lines: '1-3',
          md: `These are variables, and \`:=\` assigns immediately. \`CC\` is the conventional name for the C compiler. Change this one line to \`arm-none-eabi-gcc\` (and add target flags) and the same rules cross-compile. That substitution is the heart of every embedded Makefile.`,
        },
        {
          lines: '5-6',
          md: `The first rule is the default goal, the one Make builds when you don't name a target. It says that \`blink_demo\` depends on the two object files, and that to make it you run the compiler as a **linker**. \`$@\` expands to the target name (\`blink_demo\`) and \`$^\` to all the prerequisites (\`main.o blink_math.o\`).`,
        },
        {
          lines: '8-9',
          md: `This is a **pattern rule**: any \`something.o\` is built from \`something.c\`, and it also depends on \`blink_math.h\`. \`-c\` means compile only, without linking. \`$<\` is the first prerequisite (the \`.c\` file). Listing the header as a prerequisite is what makes Make recompile when the header changes.`,
        },
        {
          lines: '11-13',
          md: `\`clean\` isn't a file, so it's declared \`.PHONY\`. Without that, a file that happened to be called \`clean\` would stop the rule from ever running.`,
        },
      ],
    },
    {
      t: 'code',
      lang: 'bash',
      status: 'host-tested',
      caption:
        'What you should see. The second make does nothing. After you edit only main.c, only main.o is recompiled.',
      code: `$ make
gcc -Wall -Wextra -std=c11 -O1 -c -o main.o main.c
gcc -Wall -Wextra -std=c11 -O1 -c -o blink_math.o blink_math.c
gcc -Wall -Wextra -std=c11 -O1 -o blink_demo main.o blink_math.o
$ ./blink_demo
half period = 250 ticks
$ make
make: 'blink_demo' is up to date.
$ touch main.c && make
gcc -Wall -Wextra -std=c11 -O1 -c -o main.o main.c
gcc -Wall -Wextra -std=c11 -O1 -o blink_demo main.o blink_math.o`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      title: '"Missing separator" and stale builds',
      md: `There are two classic Makefile faults, and you'll meet both.

**\`Makefile:6: *** missing separator. Stop.\`** means a command line starts with spaces instead of a TAB, usually because an editor converted it.

**A change that has no effect** usually means a dependency isn't listed. If the pattern rule didn't name \`blink_math.h\`, editing the header would rebuild nothing, and you'd be testing old code. When the behaviour doesn't match the source, run \`make clean\` and rebuild before you believe anything else.

Real projects don't list headers by hand. They have the compiler generate header dependencies automatically (\`-MMD\`).`,
    },

    {
      t: 'predict',
      q: `With the Makefile above and everything already built, you edit only \`blink_math.h\` (say, you fix the comment). You run \`make\`. How many compiler commands run?`,
      choices: [
        {
          t: 'None. Only a comment changed, so the output would be identical.',
          why: `Make doesn't read what's inside a file. It compares modification times, and the header is now newer than the objects that depend on it.`,
        },
        {
          t: 'One: only blink_math.o, because the header belongs to blink_math.c.',
          why: `Check the pattern rule: which object files does it say depend on the header? Remember that \`main.c\` includes it too.`,
        },
        {
          t: 'Three: both object files are recompiled, then the program is relinked.',
          ok: true,
          why: `The pattern rule makes every \`.o\` depend on \`blink_math.h\`, and the executable depends on both objects.`,
        },
      ],
      reveal: `Make works purely from timestamps and the dependency graph. Let's follow it through.

The header is a prerequisite of both objects, so both are now out of date. Once they're rebuilt, they're newer than \`blink_demo\`, so that gets relinked too. That makes three commands. This was checked on the host: \`touch blink_math.h && make\` runs exactly three commands.

It's also why changing a widely included header in a large firmware project triggers a long rebuild.`,
    },

    {
      t: 'check',
      questions: [
        {
          q: `Everything is built. You delete \`blink_math.o\` and nothing else, then run \`make\`. How many compiler commands run?`,
          kind: 'code',
          choices: [
            {
              t: 'None, because blink_demo still exists and is newer than every source file.',
              why: `Make checks the program's prerequisites before the program itself. One of them is now missing, and a missing prerequisite always has to be remade.`,
            },
            {
              t: 'One: blink_math.o is compiled, and blink_demo is left as it is.',
              why: `Once the object is rebuilt it is newer than \`blink_demo\`, and the first rule says the program depends on it.`,
            },
            {
              t: 'Two: blink_math.o, then the link.',
              ok: true,
              why: `The missing object is rebuilt from \`blink_math.c\`, which makes it newer than the program, so the program is relinked. \`main.o\` is untouched because none of its inputs changed.`,
            },
          ],
        },
      ],
    },

    `## CMake: describe the project, generate the build

With Make, you write the rules yourself. **CMake** sits one level up. You describe *what* the project is (these
sources make this executable, with these options), and CMake **generates** the build files for an underlying tool,
usually Ninja or Make.

ESP-IDF, Zephyr and many vendor SDKs are built on CMake, so you need to be able to read a \`CMakeLists.txt\`.

Here's the same project as above, described for CMake:`,

    {
      t: 'code',
      lang: 'cmake',
      status: 'host-tested',
      caption: 'CMakeLists.txt',
      code: CMAKELISTS,
      explain: [
        {
          lines: '1',
          md: `This is the oldest CMake version the file is written for. It also selects that version's default behaviours (CMake calls them "policies").`,
        },
        {
          lines: '2',
          md: `This names the project and says it contains C. It's the point where CMake finds and tests a C compiler. In a cross-build, a **toolchain file** given on the command line tells CMake to use the cross-compiler instead of the host \`gcc\`.`,
        },
        {
          lines: '4-5',
          md: `These request C11 and make it a hard requirement instead of a preference.`,
        },
        {
          lines: '7',
          md: `This defines a **target**: an executable named \`blink_demo\`, built from these two sources. CMake works out the header dependencies itself by asking the compiler. So there's no equivalent of the hand-written header prerequisite you saw in the Makefile.`,
        },
        {
          lines: '8',
          md: `These options apply to this target only. \`PRIVATE\` means "use them when compiling this target, but don't pass them on to things that link against it".`,
        },
      ],
    },
    {
      t: 'code',
      lang: 'bash',
      status: 'host-tested',
      caption: 'There are two steps: configure (which generates the build files), then build.',
      code: `$ cmake -S . -B build -G Ninja
$ cmake --build build
[1/3] Building C object CMakeFiles/blink_demo.dir/blink_math.c.o
[2/3] Building C object CMakeFiles/blink_demo.dir/main.c.o
[3/3] Linking C executable blink_demo
$ ./build/blink_demo
half period = 250 ticks`,
      explain: [
        {
          lines: '1',
          md: `\`-S\` is the source directory, \`-B\` is the build directory and \`-G\` is the generator. All the generated files go into \`build/\`, which you never commit and can always delete. This is called an *out-of-source* build.`,
        },
        {
          lines: '2',
          md: `This runs the underlying tool (Ninja, here). If you use this form, you don't need to remember which generator was chosen.`,
        },
      ],
    },

    `### Reading an ESP-IDF project

Now you can read the build files of the SDK you're about to install. An ESP-IDF project is a CMake project with two
short files. The \`idf.py\` command you'll type is a wrapper: it runs CMake and Ninja with the right toolchain
file, and then the flashing tool.`,

    {
      t: 'code',
      lang: 'cmake',
      status: 'idf-checked',
      caption:
        'The hello_world example in ESP-IDF v6.1: the top-level CMakeLists.txt, then main/CMakeLists.txt (comments shortened). It was compared line for line with examples/get-started/hello_world in the v6.1 source tree. It was not built here.',
      code: String.raw`# hello_world/CMakeLists.txt
cmake_minimum_required(VERSION 3.22)

include($ENV{IDF_PATH}/tools/cmake/project.cmake)
# Include the minimal set of components: main and what it depends on.
idf_build_set_property(MINIMAL_BUILD ON)
project(hello_world)

# hello_world/main/CMakeLists.txt
idf_component_register(SRCS "hello_world_main.c"
                       PRIV_REQUIRES spi_flash
                       INCLUDE_DIRS "")`,
      explain: [
        {
          lines: '4',
          md: `This pulls in ESP-IDF's build logic from wherever the environment variable \`IDF_PATH\` points. If the ESP-IDF environment isn't active in this terminal, \`IDF_PATH\` is empty and the configure step fails here. That's the cause of most "it built yesterday" problems.`,
        },
        {
          lines: '6',
          md: `This asks the build to compile only the components this project uses, which shortens the first build.`,
        },
        {
          lines: '7',
          md: `This declares the project. ESP-IDF's version of \`project()\` also collects every *component* (ESP-IDF's unit of code: drivers, FreeRTOS, your \`main\`) and sets up the cross-compiler for the selected chip. The three lines must stay in this order.`,
        },
        {
          lines: '10-12',
          md: `These register the \`main\` component. They say which source files it compiles (\`SRCS\`), which other components it uses internally (\`PRIV_REQUIRES\`; the example reads the flash size, so it needs \`spi_flash\`), and which directories hold its public headers.

In practice: when you add a source file to your project, you add it to \`SRCS\`. When you call a driver's API, you name its component in the requirements.`,
        },
      ],
    },

    `## Installing ESP-IDF on Ubuntu

ESP-IDF is Espressif's SDK. It contains the cross-compilers, the build scripts, FreeRTOS, the drivers and the
flashing tools.

The steps below are taken from the ESP-IDF v6.1 documentation sources. v6.1 was the release GitHub marked as latest
when this lesson was written (Espressif's rendered "stable" documentation has since moved to v6.1.1, a bug-fix
release of the same series). If a newer stable release exists when you read this, follow its get-started guide and
treat the commands here as the pattern. ESP-IDF requires Python 3.10 or newer.

There are two supported routes. Use one of them, not both.

### Route A: the ESP-IDF Installation Manager (default since v6.0)`,

    {
      t: 'code',
      lang: 'bash',
      status: 'reviewed',
      caption:
        'Taken from docs/en/get-started/linux-setup.rst and eim-install-idf.rst in ESP-IDF v6.1. These commands were not run here: the Espressif download host was not reachable from the environment this course was written in.',
      code: `echo "deb [trusted=yes] https://dl.espressif.com/dl/eim/apt/ stable main" | sudo tee /etc/apt/sources.list.d/espressif.list
sudo apt update
sudo apt install eim        # GUI and command line; or: sudo apt install eim-cli
eim install                 # latest stable ESP-IDF, non-interactive`,
      explain: [
        {
          lines: '1',
          md: `This adds Espressif's package repository to APT's list of sources. Why \`tee\`? Because the write to the file has to happen with root privileges. \`sudo echo ... > file\` wouldn't work, since it's the shell, and not \`sudo\`, that opens the file.`,
        },
        {
          lines: '2-3',
          md: `These refresh the package index, then install the installation manager, \`eim\`.`,
        },
        {
          lines: '4',
          md: `This downloads ESP-IDF, the toolchains and a Python environment. There are alternatives: \`eim wizard\` asks you questions interactively, and \`eim install -i v5.4.2\` installs a specific version.

When it finishes, \`eim\` prints the command that activates the environment. It's a \`source\` of an activation script in its \`tools\` directory, with the ESP-IDF version in the file name. The exact path depends on your user name and version, so copy it from the installer's output into your notebook. You run it in every new terminal in which you want to use ESP-IDF.

Espressif's guide shows the installer ending with the line \`You have successfully installed ESP-IDF\` directly above that command. If you don't see that line, scroll up to find the first error, and do not continue.`,
        },
      ],
    },

    `### Route B: the legacy method (default before v6.0)

In this route you clone the ESP-IDF repository yourself and run its install script. Many tutorials, CI scripts and
older projects still assume it, and it makes it easier to keep several versions side by side.`,

    {
      t: 'code',
      lang: 'bash',
      status: 'reviewed',
      caption: 'Taken from docs/en/get-started/linux-macos-setup-legacy.rst in ESP-IDF v6.1. Not run here.',
      code: `sudo apt-get install git wget flex bison gperf python3 python3-pip python3-venv cmake ninja-build ccache libffi-dev libssl-dev dfu-util libusb-1.0-0

mkdir -p ~/esp
cd ~/esp
git clone -b v6.1 --recursive https://github.com/espressif/esp-idf.git

cd ~/esp/esp-idf
./install.sh esp32          # or: ./install.sh all

. $HOME/esp/esp-idf/export.sh`,
      explain: [
        {
          lines: '1',
          md: `These are the host prerequisites. \`cmake\` and \`ninja-build\` drive the build, \`python3-venv\` lets the installer create an isolated Python environment, and \`git\` fetches the source.`,
        },
        {
          lines: '5',
          md: `\`-b v6.1\` checks out the release tag instead of the development branch. \`--recursive\` also fetches the submodules. Without it, the build fails later on missing files inside \`components/\`.`,
        },
        {
          lines: '8',
          md: `This downloads the cross-compiler and tools for the chip family you name into \`~/.espressif\`, and creates the Python environment.

Name the chip on **your** board: \`esp32\`, \`esp32s3\`, \`esp32c3\`, \`esp32c6\`, or several separated by commas (\`./install.sh esp32,esp32c3\`). \`all\` covers every supported chip, at the cost of a larger download.

The script finishes by printing \`All done! You can now run:\` followed by the export command. If it stops earlier, the last lines say why. Most often it's a network failure part-way through a download, in which case run it again and it resumes.`,
        },
        {
          lines: '10',
          md: `This activates the environment **in this shell**: it puts the toolchain and \`idf.py\` on \`PATH\` and sets \`IDF_PATH\`. Note the leading dot, which you met in the Linux lesson. The script ends with \`Done! You can now compile ESP-IDF projects.\`

You run this line in every new terminal in which you want to use ESP-IDF. To make that one word, Espressif's guide suggests adding an alias to \`~/.bashrc\`: \`alias get_idf='. $HOME/esp/esp-idf/export.sh'\`.

Do not put the export line itself in \`~/.bashrc\`. That would activate ESP-IDF's Python environment in every terminal, including ones where it gets in the way.`,
        },
      ],
    },

    `### Verify, build, flash

Whichever route you used, activate the environment first. Then run these:`,

    {
      t: 'code',
      lang: 'bash',
      status: 'reviewed',
      caption:
        'These build and flash the hello_world example. Replace /dev/ttyUSB0 with your port and esp32 with your chip.',
      code: `idf.py --version

mkdir -p ~/esp
cp -r $IDF_PATH/examples/get-started/hello_world ~/esp/
cd ~/esp/hello_world
idf.py set-target esp32
idf.py build
idf.py -p /dev/ttyUSB0 flash monitor`,
      explain: [
        {
          lines: '1',
          md: `This should print the ESP-IDF version. If you get "command not found", the environment isn't active in this terminal.`,
        },
        {
          lines: '3-4',
          md: `You work on a copy outside the ESP-IDF tree, so that updating ESP-IDF never touches your project. The \`mkdir\` matters if you used Route A, which doesn't create \`~/esp\` for you. The ESP-IDF build system doesn't accept spaces in the path of a project, so keep directory names plain.`,
        },
        {
          lines: '6',
          md: `This selects the chip: \`esp32\`, \`esp32s3\`, \`esp32c3\`, \`esp32c6\` and so on. It picks the cross-compiler (Xtensa or RISC-V) and regenerates the configuration, and it creates a file named \`sdkconfig\` in the project.

What if the target doesn't match the chip on the board? Then the image is for the wrong CPU and the wrong flash layout. The flashing tool reads the chip type when it connects, and it should stop with a fatal error naming the chip it found, before it writes anything.`,
        },
        {
          lines: '7',
          md: `This configures with CMake and builds with Ninja. The first build compiles every SDK component the example needs, and it takes minutes. Later builds only recompile what changed. It should end with \`Project build complete. To flash, run:\` and the flashing command.`,
        },
        {
          lines: '8',
          md: `This writes the bootloader, partition table and application to flash over the serial port, then opens the serial monitor. To leave the monitor, press **Ctrl+]**. You should see the boot log, then \`Hello world!\`, chip information and a countdown to restart.`,
        },
      ],
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Know your way back before you flash',
      md: `With no security features turned on, flashing an application is a step you can undo: you flash the previous build back. That only works if you still have it, so before you flash a board you care about, commit the source that built the image that's on it now (the next lesson shows how to record exactly what you flashed).

The same tools can also do things that can't be undone. ESP-IDF's tools include commands that write **eFuses**, the chip's one-time-programmable bits, and enabling secure boot or flash encryption burns eFuses, which can't be reversed. Never run a flashing or eFuse command you found in a tutorial until you know what it writes, and try anything new on a spare development board first. The Security section covers those features and how to enable them without locking yourself out.`,
    },

    `## PlatformIO as an alternative

You'll often see ESP32 projects built with a different tool. **PlatformIO** is a build and package manager that
wraps many vendor SDKs, including ESP-IDF and Arduino for ESP32, behind one command (\`pio\`) and one configuration
file (\`platformio.ini\`). It downloads toolchains on demand and integrates closely with VS Code.

A whole project configuration looks like this:

\`\`\`ini
; platformio.ini
[env:esp32dev]
platform = espressif32
board = esp32dev
framework = espidf
monitor_speed = 115200
\`\`\`

The three commands you'd use are \`pio run\` to build, \`pio run -t upload\` to flash, and \`pio device monitor\` to
open the serial monitor.`,

    {
      t: 'callout',
      kind: 'decision',
      title: 'ESP-IDF directly, or PlatformIO?',
      md: `**This course uses ESP-IDF directly.** There are four reasons:

- It's the vendor's primary, documented path.
- New chips and security features (secure boot, flash encryption, eFuse tools) appear there first.
- What you see in \`build/\` is exactly what Espressif's documentation describes.
- The eCTF-style workflow you're heading for is "a vendor SDK, a Makefile or CMake, a container". ESP-IDF resembles that workflow, and a wrapper hides it.

**Prefer PlatformIO when** you want one tool across boards from several vendors, you want library dependency management, you're working mainly in the Arduino framework, or you need a quick start on a machine where installing ESP-IDF is awkward.

**The cost of PlatformIO:** its platform packages pin their own ESP-IDF version, which can lag behind the current release. So an API or configuration option described in the current ESP-IDF documentation may be missing. And when something fails, you have one more layer to see through. Check which framework version a platform release ships before you rely on a feature.

Whichever you choose, the concepts in this lesson are the same underneath: a cross-compiler, CMake, a linker script and a flashing tool.`,
    },

    {
      t: 'exercise',
      prompt: `A firmware Makefile for a Cortex-M0+ board contains this rule and nothing else that mentions headers:

\`\`\`makefile
%.o: %.c
\t$(CC) $(CFLAGS) -c -o $@ $<
\`\`\`

A teammate changes a \`#define UART_BAUD 115200\` to \`9600\` in \`config.h\`, runs \`make\`, flashes, and the board still talks at 115200. Which single command should they run before rebuilding to be sure every object file is regenerated?`,
      hints: [
        `Read the rule again. According to it, what does each object file depend on? Is \`config.h\` in that list?`,
        `Make believed everything was up to date, so it ran nothing. You need the conventional target that deletes the build outputs.`,
      ],
      answer: {
        type: 'text',
        accept: ['make clean', 'make clean ?(&&|;) ?make( all)?', 'make -B', 'make --always-make'],
        placeholder: 'command',
      },
      solution: `\`make clean\` (then \`make\`). \`make -B\` also works: it forces every target to be rebuilt.

Here's why the board didn't change. The rule says an object depends only on its \`.c\` file. \`config.h\` changed and no \`.c\` file did, so Make ran nothing. The old objects, with 115200 compiled in, were linked and flashed. The board was running old code.

The lasting fix is to give Make the header dependencies. Add \`-MMD -MP\` to \`CFLAGS\` so the compiler writes a \`.d\` file listing each object's headers, and add \`-include $(OBJS:.o=.d)\` to the Makefile.

There's a general lesson here: when the device's behaviour contradicts the source, first prove the device is running the source you're looking at.`,
    },

    {
      t: 'worked',
      title: 'Letting the compiler list the headers',
      problem: `Take the blink_demo Makefile from earlier and remove the hand-written \`blink_math.h\` from its pattern rule, so it looks like the teammate's rule above. Then add automatic header dependencies with \`-MMD -MP\` and an \`-include\` line, so that editing any header rebuilds exactly the objects that use it. The result is below. It was built and checked with GNU Make 4.3 and gcc on the host.`,
      code: `CC      := gcc
CFLAGS  := -Wall -Wextra -std=c11 -O1 -MMD -MP
OBJS    := main.o blink_math.o

blink_demo: $(OBJS)
\t$(CC) $(CFLAGS) -o $@ $^

%.o: %.c
\t$(CC) $(CFLAGS) -c -o $@ $<

-include $(OBJS:.o=.d)`,
      lang: 'makefile',
      steps: [
        {
          ask: 'What does -MMD add to each compile?',
          md: `While compiling \`main.c\` into \`main.o\`, the compiler also writes \`main.d\`, a small Makefile fragment that lists every project header the file included:

\`\`\`text
main.o: main.c blink_math.h
\`\`\`

System headers such as \`stdio.h\` are left out (that is the difference between \`-MMD\` and \`-MD\`), because they don't change between your builds.`,
        },
        {
          ask: 'What does -MP add, and what problem does it prevent?',
          md: `It adds an empty rule for each header, \`blink_math.h:\`, to the \`.d\` file. Without it, if you later delete or rename a header and update the sources to match, Make reads the old \`.d\` file, finds a prerequisite with no rule to make it, and stops with an error. With it, the missing header counts as a target with nothing to do, and the build carries on and recompiles.`,
        },
        {
          ask: 'Why is the include written as -include, with a dash?',
          md: `\`$(OBJS:.o=.d)\` turns the object list into \`main.d blink_math.d\`, and \`include\` reads those files as part of the Makefile. On the very first build they don't exist yet. The dash tells Make to skip missing files without an error. That's safe, because on a first build every object is compiled anyway.`,
        },
        {
          ask: 'How do you prove it works?',
          md: `Build once, then run \`touch blink_math.h && make\`. Both \`.d\` files name the header, so Make recompiles \`main.o\` and \`blink_math.o\` and relinks: three commands, the same result the hand-written rule gave. Then touch a \`.c\` file and check that only its own object is rebuilt.`,
        },
      ],
      takeaway: `The compiler knows exactly which headers each file includes, so let it write the dependency list. Two flags and one line make a stale build like the teammate's 115200 baud surprise much less likely, and the touch test is how you confirm it before you trust a build you're about to flash.`,
    },

    `### Practise: a host-side test catches the fault before a board does

Earlier in this lesson, \`main.c\` was a host-side check: it called the function and turned the result into an exit status. The lab below is the same idea with one refinement. Its test harness reads the two inputs and the expected result from standard input, so the same program is run five times with five sets of numbers. Unit tests for firmware logic are usually driven that way: one build, many cases.

The code runs in this app's C interpreter, which is a simulated 32-bit machine. It doesn't run on your PC's \`gcc\`. Division by zero stops the simulated program with a fault, as it would on many real cores.`,

    {
      t: 'widget',
      name: 'c-lab',
      title: 'Fix a function using its host-side tests',
      props: {
        title: 'half_period_ticks: make every case pass',
        prompt: `A teammate rewrote \`half_period_ticks\` from memory. It compiles without a warning, and two of the five test cases even pass.

Fix the function so that all five pass. The intended behaviour:

- the result is \`tick_hz / (2 × blink_hz)\`, truncated toward zero as C integer division does;
- a \`blink_hz\` of 0 means "LED off": return 0, and do not divide.

Do not edit the harness below the marked line. Before you change anything, press **Run tests** and read which cases fail and what was printed: predict from the output what the faulty expression is actually computing.`,
        starter: HP_STARTER,
        solution: HP_SOLUTION,
        tests: [
          {
            name: '1 kHz tick, 2 Hz blink: 250 ticks',
            stdin: '1000 2 250\n',
            stdout: 'half_period_ticks(1000, 2) = 250\n',
            exit: 0,
          },
          {
            name: '1 kHz tick, 1 Hz blink: 500 ticks',
            stdin: '1000 1 500\n',
            stdout: 'half_period_ticks(1000, 1) = 500\n',
            exit: 0,
          },
          {
            name: '32768 Hz tick, 3 Hz blink: truncates to 5461',
            stdin: '32768 3 5461\n',
            stdout: 'half_period_ticks(32768, 3) = 5461\n',
            exit: 0,
          },
          {
            name: 'blink_hz of 0 means off: returns 0 and does not fault',
            stdin: '1000 0 0\n',
            stdout: 'half_period_ticks(1000, 0) = 0\n',
            exit: 0,
          },
          {
            name: 'blink faster than the tick can time: 100 Hz tick, 60 Hz blink gives 0',
            stdin: '100 60 0\n',
            stdout: 'half_period_ticks(100, 60) = 0\n',
            exit: 0,
          },
        ],
        hints: [
          `The 1 Hz case passes and the 2 Hz case prints 1000. What would make the result grow when the blink frequency grows, when it should shrink?`,
          `\`/\` and \`*\` have the same precedence and group left to right, so \`a / 2u * b\` is \`(a / 2u) * b\`. With \`b\` equal to 1 the two readings happen to agree, which is why one case passed.`,
          `Divide by the whole product: \`tick_hz / (2u * blink_hz)\`. Now run the tests again and look at the \`blink_hz\` of 0 case: it used to "pass" by accident (anything times 0 is 0) and now divides by zero. Return 0 before the division when \`blink_hz == 0\`.`,
        ],
        explain: `Two things to take from this.

**A passing test is evidence only for the inputs it used.** The faulty version passed the 1 Hz case and the zero case for reasons that had nothing to do with being right. One test case would have let it through; five with different shapes of input (ordinary, a non-exact division, zero, a result that truncates to 0) did not.

**Fixing one fault exposed another.** With the precedence corrected, the zero case stopped being an accidental pass and became a division by zero. That is normal, and it is why you rerun every test after every change, not only the one you were working on.

None of this needed a board, a cable or a flashing step, and each run took well under a second. Logic that does not touch hardware should be tested this way first; the board is for the parts that only a board can show. One limit of this function is left for you to find later: for a \`blink_hz\` above about 2.1 billion, \`2u * blink_hz\` no longer fits in 32 bits. The Embedded C section covers that kind of wraparound.`,
      },
    },

    {
      t: 'worked',
      title: 'How far off is a truncated blink?',
      problem: `You call the fixed \`half_period_ticks\` with a 1000 Hz tick and a 3 Hz blink. Integer division truncates, so the LED won't blink at exactly 3 Hz. Work out the blink frequency you actually get, the error in percent, and what changes if the tick runs at 32768 Hz instead.`,
      steps: [
        {
          ask: 'What does the function return for a 1000 Hz tick and a 3 Hz blink?',
          md: `\`1000 / (2 × 3)\` = 1000 / 6 = 166.67, which truncates to **166 ticks**. Each tick is 1 ms, so the LED stays on for 166 ms and off for 166 ms.`,
        },
        {
          ask: 'What blink frequency does that produce?',
          md: `One full period is 2 × 166 = 332 ticks = 332 ms. The frequency is 1000 / 332 ≈ **3.012 Hz**.`,
        },
        {
          ask: 'How big is the error?',
          md: `(3.012 − 3) / 3 ≈ **0.40%** fast. Truncation always rounds the half period down, so the blink always comes out fast, never slow, and by less than one tick per half period.`,
        },
        {
          ask: 'What happens with a 32768 Hz tick?',
          md: `32768 / 6 = 5461.33, which truncates to 5461 ticks. The frequency is 32768 / (2 × 5461) ≈ 3.0002 Hz, an error of about **0.006%**. The truncation still loses less than one tick, but one tick is now a much smaller fraction of the half period.`,
        },
      ],
      takeaway: `For an indicator LED, 0.4% is invisible and the 1000 Hz tick is fine. The method matters where timing does: compute the integer the code will really use, convert it back to the quantity you care about, and compare. A faster tick shrinks the error; so does rounding to nearest instead of truncating, if you write the arithmetic for it.`,
    },

    `## Reading a build you didn't write

To finish, let's use what you know about compilers on a build from the competition. The eCTF 2026 reference
firmware is compiled with flags that include:

\`\`\`text
tiarmclang -D__MSPM0L2228__ -mcpu=cortex-m0plus -march=thumbv6m -mfloat-abi=soft ...
\`\`\`

Without running anything, write in your notebook what each of the four flags tells you about the target, and one
consequence for the C code you'd write. Then compare your notes with these.

- \`-D__MSPM0L2228__\` defines a preprocessor macro. Vendor headers use it to select the register definitions for
  this exact chip. The consequence: a missing or wrong \`-D\` gives you another chip's register addresses, and code
  that compiles but writes to the wrong places.
- \`-mcpu=cortex-m0plus\` names the CPU core. The compiler may only emit instructions that this core implements.
- \`-march=thumbv6m\` names the instruction set. ARMv6-M is the small Thumb subset. It has no hardware divide
  instruction, so every \`/\` and \`%\` on variables becomes a call to a library routine. The consequence: division
  is slow and its timing depends on the operands, which matters later for timing side channels.
- \`-mfloat-abi=soft\` says there is no floating-point unit, so all \`float\` arithmetic is done by library code.
  The consequence: avoid floating point in firmware for this target unless you've measured its cost.

You've now pulled four hardware facts out of one command line, which is why it's worth being able to read the
build.`,

    {
      t: 'refs',
      items: [
        {
          title: 'Espressif: Linux setup with the ESP-IDF Installation Manager (v6.1 docs source)',
          url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/get-started/linux-setup.rst',
        },
        {
          title: 'Espressif: legacy Linux and macOS setup (v6.1 docs source)',
          url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/get-started/linux-macos-setup-legacy.rst',
        },
        { title: 'GNU Make manual', url: 'https://www.gnu.org/software/make/manual/' },
        { title: 'CMake tutorial and reference', url: 'https://cmake.org/cmake/help/latest/' },
        {
          title: 'PlatformIO documentation',
          url: 'https://docs.platformio.org/',
          note: 'This is a candidate URL. It was not load-tested when this lesson was written.',
        },
        {
          title: 'MITRE eCTF 2026 reference design: firmware Makefile and Dockerfile',
          url: 'https://github.com/ectfmitre/2026-ectf-insecure-example/tree/release/firmware',
        },
      ],
    },
  ],
  quiz: [
    {
      kind: 'concept',
      q: `Why can the output of your laptop's ordinary \`gcc\` not run on an ESP32-C3?`,
      choices: [
        {
          t: `A PC executable carries debug information and libraries that make it too large for the ESP32-C3's flash.`,
          why: `Size isn't the obstacle. Even a tiny program compiled this way wouldn't run.`,
        },
        {
          t: `It holds instructions for the laptop's CPU and expects an operating system to load it.`,
          ok: true,
          why: `The instruction set is different, the libraries are different and the memory layout is different. You need a cross-toolchain for all three.`,
        },
        {
          t: `The ESP32-C3 executes only interpreted languages, so C must first be translated to MicroPython bytecode.`,
          why: `Microcontrollers execute machine code from flash. An interpreter is itself compiled firmware.`,
        },
      ],
    },
    {
      kind: 'code',
      q: `A build ends with \`undefined reference to 'uart_send'\`. Which stage reported this, and what does it mean?`,
      choices: [
        {
          t: `The compiler: the function's prototype is missing from every header that the calling file includes.`,
          why: `A missing prototype gives you a different message: a compile-time diagnostic about an implicit declaration, at the line of the call.`,
        },
        {
          t: `The linker: the call compiled, but no object file or library given to the linker defines the function.`,
          ok: true,
          why: `"Undefined reference" is the linker telling you it couldn't resolve a symbol. Usually a source file is missing from the build's source list.`,
        },
        {
          t: `The flashing tool: the function was built, but did not fit in the flash region assigned to it.`,
          why: `Flashing only happens after a successful link, and a size problem is reported as a memory region overflowing.`,
        },
      ],
    },
    {
      kind: 'code',
      q: `In the rule \`%.o: %.c blink_math.h\` with command \`$(CC) $(CFLAGS) -c -o $@ $<\`, what do \`$@\` and \`$<\` expand to when building \`main.o\`?`,
      choices: [
        {
          t: '`$@` is `main.o`; `$<` is `main.c`.',
          ok: true,
          why: `\`$@\` is the target, and \`$<\` is the first prerequisite.`,
        },
        {
          t: '`$@` is `main.c`; `$<` is `main.o`.',
          why: `You have them the wrong way round. It can help to think of \`@\` as "the thing being aimed at".`,
        },
        {
          t: '`$@` is `main.o`; `$<` is `main.c blink_math.h`.',
          why: `"All the prerequisites together" is a different automatic variable. It would also be wrong to pass a header to \`-c\` as an input.`,
        },
      ],
    },
    {
      kind: 'concept',
      q: `You open a new terminal, go to your ESP-IDF project and run \`idf.py build\`. The shell answers \`idf.py: command not found\`. Yesterday it worked. What is the most likely cause?`,
      choices: [
        {
          t: `An overnight system update removed ESP-IDF, so it has to be installed again from the start.`,
          why: `Nothing removes it by itself. Think about what's different between yesterday's terminal and this one.`,
        },
        {
          t: `The ESP-IDF environment has not been activated in this shell, so PATH lacks the tools.`,
          ok: true,
          why: `Activation changes the environment of one shell only, so each new terminal needs it again.`,
        },
        {
          t: `The project directory is owned by another user, so the command must be run with \`sudo\`.`,
          why: `Root privileges don't put a command on PATH, and building as root damages file ownership in the project.`,
        },
      ],
    },
    {
      kind: 'arch',
      q: `The eCTF 2026 reference design builds with TI Arm Clang, while the 2025 design used arm-none-eabi-gcc. A teammate wants to paste a GCC-specific linker option into the 2026 build. What is the sound approach?`,
      choices: [
        {
          t: `Paste it: both compilers target Arm and follow the same EABI, so their linker options are interchangeable.`,
          why: `These are two different compiler families, each with its own driver, linker and option set. Some options overlap, but many don't.`,
        },
        {
          t: `Check the option in the TI Arm Clang documentation, then confirm its effect in the map file or disassembly.`,
          ok: true,
          why: `Treat a different toolchain as a different tool: confirm what the option means, then verify what it did to the output.`,
        },
        {
          t: `Switch the Dockerfile back to GCC so the option works, since the two compilers produce equivalent code.`,
          why: `Swapping the toolchain changes code generation, libraries and startup code for the whole team. That's a design decision, and it has to be made openly and checked against the rules for that year.`,
        },
      ],
    },
    {
      kind: 'concept',
      q: `Which situation favours PlatformIO over using ESP-IDF directly?`,
      choices: [
        {
          t: `You need a security feature that appeared in the newest ESP-IDF release and want it on the day it ships.`,
          why: `A wrapper pins its own framework version, so it may not include the newest release yet.`,
        },
        {
          t: `You maintain small projects on boards from several vendors and want one build command.`,
          ok: true,
          why: `Giving you one front end across vendors is what PlatformIO is for.`,
        },
        {
          t: "You want the build directory to match Espressif's documentation exactly.",
          why: `An extra layer changes the paths and how the tools are invoked. The vendor's own tool is the one its documentation describes.`,
        },
      ],
    },
  ],
};

const tools: Lesson = {
  id: 'fnd-tools',
  title: 'Supporting tools: Git, Docker, Python and serial terminals',
  minutes: 65,
  summary:
    "How to know exactly what's on the board, build it the same way on every machine, talk to it from a script, and see where the debugging and analysis tools fit.",
  skills: ['fnd-git', 'fnd-repro', 'fnd-serial-tools'],
  blocks: [
    `## Why firmware needs traceability and a reproducible build

In ordinary software, the running program and its source are usually on the same machine. In embedded work they're
separated the moment you flash. The device carries no memory of where its firmware came from, unless you put it
there.

Here's how that goes wrong. Two boards are both said to run "the latest code", yet they behave differently. One
image was built on a laptop from a tree with uncommitted local edits. The other was built in a container two days
later. Without a record, nobody can say which source produced the bytes in either chip.

The tools in this lesson exist so that you can answer three questions at any time: **what exactly is on the board,
could anyone rebuild it bit for bit, and what is the board saying?**`,

    `## Git for a hardware project

Git is the tool that records your source history, and it answers the first question. You only need a small part of
it, used consistently.

**Commit small, working steps.** A **commit** is a snapshot of the tracked files with a message. Commit when
something works, before you start changing it.

\`\`\`bash
git config --global user.name  "Your Name"        # once per computer; Git refuses to
git config --global user.email "you@example.com"  # commit until both are set
git init                      # once, in the project directory
git status                    # what changed?
git add main/app_main.c       # choose what goes into the snapshot
git commit -m "Blink LED on GPIO2 at 1 Hz"
git log --oneline             # history
git diff                      # what have I changed since the last commit?
\`\`\`

**Branch for experiments.** A **branch** is a movable name for a line of commits. If you try a risky change on a
branch, \`main\` stays flashable while you experiment.

\`\`\`bash
git switch -c try-faster-i2c  # create and move to a branch
git switch main               # back to the known-good line
git merge try-faster-i2c      # bring the experiment in, if it worked
\`\`\`

**Ignore what the build produces.** Build output is large, it's different on every machine, and it can always be
regenerated. If you commit it, you get pointless conflicts. A \`.gitignore\` file lists the patterns Git should not
track:

\`\`\`text
# .gitignore for an ESP-IDF project
build/
sdkconfig.old
managed_components/
.venv/
__pycache__/
*.pyc
\`\`\`

One file needs a decision from you: \`sdkconfig\`, the full generated configuration. If you commit it, every option
is pinned, so everyone builds the same thing. The alternative is to commit only \`sdkconfig.defaults\`, a short
file of the options you deliberately changed, and let the rest be regenerated. Pick one and write your choice in
the README.`,

    {
      t: 'callout',
      kind: 'security',
      title: 'Secrets do not belong in the repository',
      md: `Keys, PINs, Wi-Fi passwords and generated secret files must be in \`.gitignore\` before the first commit.

The reason is that Git keeps history. Once a secret is in a commit, deleting the file later doesn't remove it from the history, and anyone with a copy of the repository has it.

That's why eCTF reference designs generate secrets at build time into a separate file. You'll design that flow in the Security section.`,
    },

    `### Record what you flashed

Commits give you a history. To answer "what exactly is on the board", you also have to record which source state you flashed, at the moment you flash it. Before you flash a build you intend to keep or test seriously, run:

\`\`\`bash
git status --short                 # must print nothing: no uncommitted changes
git tag -a bench-2026-11-14 -m "Flashed to board A; I2C at 100 kHz"
git describe --tags --always --dirty
\`\`\`

\`git describe\` prints a short identifier such as \`bench-2026-11-14\`, or \`bench-2026-11-14-3-g1a2b3c4\` if
you're three commits past the tag. With \`--dirty\`, it appends \`-dirty\` when the working tree has uncommitted
changes. That's exactly the situation in which nobody can reproduce your build. Write that string in the notebook
entry for every test.

Better still, have the firmware say it. ESP-IDF embeds a version string derived from \`git describe\` in the
application image and prints it in the boot log as the app version. Look for it the first time you see your board
boot. A board that announces \`-dirty\` at boot is telling you its source can't be recovered.`,

    {
      t: 'check',
      questions: [
        {
          q: `A notebook entry from last week, written from \`git describe --tags --always --dirty\`, reads \`bench-2026-11-14-3-g1a2b3c4\`. What does that tell you about the build that was flashed?`,
          kind: 'concept',
          choices: [
            {
              t: 'It is the tagged commit itself, and the board was flashed with it three times.',
              why: `\`git describe\` knows nothing about flashing. The number after the tag name counts commits in the history, not events on the bench.`,
            },
            {
              t: 'Three commits past the tag, at commit 1a2b3c4, from a clean tree.',
              ok: true,
              why: `The tag name, the count of commits since it, and the abbreviated commit ID after \`g\` identify the source exactly. No \`-dirty\` suffix means there were no uncommitted changes.`,
            },
            {
              t: 'It was built from the tag with three uncommitted files, so the exact source is lost.',
              why: `Uncommitted changes would show as a \`-dirty\` suffix, and there isn't one. The \`3\` counts commits made after the tag.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'mistake',
      title: 'Flashing from a dirty tree, then committing something else',
      md: `Suppose you flash a working build, then tidy the code "without changing anything" and commit. Now the commit isn't what's on the board. If the tidy-up introduced a fault, you'll hunt for it in hardware that's running different code. Commit first, flash second, and flash again after any edit.`,
    },

    {
      t: 'worked',
      title: 'From a boot log back to the source',
      problem: `A board on your bench has started misbehaving. Its boot log shows the app version \`bench-2026-11-14-3-g1a2b3c4\`, and your repository has moved on since. Get the exact source that board is running, and reproduce the fault without touching the board in its current state.`,
      steps: [
        {
          ask: 'Which part of the string identifies the commit?',
          md: `The part after \`-g\`: \`1a2b3c4\` is an abbreviated commit ID. \`bench-2026-11-14\` and \`3\` tell you it is three commits after that tag, which is a useful cross-check but not needed to find it. There's no \`-dirty\`, so the commit alone describes the source.`,
        },
        {
          ask: 'How do you get that source without losing your current work?',
          md: `Commit or stash what you're working on, so \`git status --short\` prints nothing. Then \`git switch --detach 1a2b3c4\` puts the working tree at that exact commit, without moving any branch.`,
        },
        {
          ask: 'How do you check you have the right state?',
          md: `Run \`git describe --tags --always --dirty\` again. It must print \`bench-2026-11-14-3-g1a2b3c4\`, exactly the string from the boot log. If it prints something else, you are on the wrong commit or the tree has changes.`,
        },
        {
          ask: 'Where do you build and test it?',
          md: `Build it the same way it was built the first time, ideally in the project's pinned container, so the compiler and SDK match too. Flash the result to a spare development board and try to reproduce the fault there. The original board stays as it is, as evidence.`,
        },
        {
          md: `When you're done, \`git switch main\` takes you back to your work. Write the boot-log string, the commit and the result of the reproduction in your notebook.`,
        },
      ],
      takeaway: `A version string that comes from \`git describe\` is a pointer back to the source. Check it matches before you trust it, rebuild in the same environment, and reproduce on a spare board so the device that showed the fault isn't changed while you investigate. If the string had ended in \`-dirty\`, this trail would have stopped at step 1.`,
    },

    {
      t: 'worked',
      title: 'Trying a risky change with a way back',
      problem: `Board A runs a build that works, and you want to try a faster I2C clock. Set things up so that, if the experiment goes wrong, you can put board A back to exactly the build it runs now.`,
      steps: [
        {
          ask: 'What do you record before changing anything?',
          md: `The known-good state. With a clean tree, tag it: \`git tag -a bench-good -m "Board A, I2C at 100 kHz, works"\`. Write down the app version board A prints at boot, and copy the image files that build produced into a folder named after the tag, so you can flash them back without rebuilding.`,
        },
        {
          ask: 'Where does the experiment live?',
          md: `On a branch: \`git switch -c try-faster-i2c\`. Change the one setting, commit it, build, and note the \`git describe\` string. \`main\` and the tag are untouched.`,
        },
        {
          ask: 'How do you know which build is on the board during the test?',
          md: `Flash the experiment and read the app version in the boot log. It should show the experiment's \`git describe\` string, not the known-good version you wrote down. Record the result against that string.`,
        },
        {
          ask: 'The experiment fails. How do you get back?',
          md: `Flash the saved known-good image (or \`git switch main\`, rebuild and flash). Then read the boot log: the version must match the known-good one you wrote down. Only when it is, and the board behaves as before, is the board back where it started.`,
        },
      ],
      takeaway: `Tag and save the known-good build, experiment on a branch, and confirm each flash from the boot log. Changing one setting per experiment means that a failure points at that setting, and the way back is a step you've planned instead of a search.`,
    },

    `## Docker: the same build on every machine

Now the second question: could anyone rebuild it bit for bit? A firmware image depends on more than your source.
It also depends on the compiler version, the SDK version and the Python packages used by the build scripts. Two
laptops with slightly different versions can produce different binaries from the same commit, and one of those
binaries can have a bug the other doesn't.

A **container** solves this by packaging a file system that contains exactly the tools a build needs. Three terms
go together here. A \`Dockerfile\` is the recipe. \`docker build\` turns the recipe into an **image**. And
\`docker run\` starts a **container** from the image. Everyone who builds from the same Dockerfile gets the same
compiler and SDK.

Install Docker and check it once. Ubuntu packages it as \`docker.io\`. Docker's own documentation describes installing the newer upstream packages instead, and either works for this course.

\`\`\`bash
sudo apt install docker.io
sudo docker run --rm hello-world     # should print "Hello from Docker!"
\`\`\`

Docker commands need root, or membership of the \`docker\` group (\`sudo usermod -aG docker "$USER"\`, then log out and in, exactly as you did for \`dialout\`).

Be aware of what that membership means. Being in \`docker\` is equivalent to root access on that machine, because a container can be started with any host directory mounted. On your own laptop that's a reasonable trade. On a shared machine it isn't yours to make.

You need Docker because this is how recent eCTF reference designs are built:

| Year | Reference build environment | Detail |
|---|---|---|
| eCTF 2024 | Nix and Poetry | A \`shell.nix\` provides make, Python, the Arm GCC toolchain and OpenOCD; Poetry manages the Python host tools |
| eCTF 2025 | Docker | Image based on \`ubuntu:24.04\` with \`gcc-arm-none-eabi\` and a pinned MSDK release |
| eCTF 2026 | Docker | Image based on \`ubuntu:24.04\` with the TI MSPM0 SDK and TI Arm Clang |

The reason is the same in each case. The organisers must be able to build every team's design themselves and get
the firmware the team intended, and an attacking team must be able to build a target's source too.

The 2025 reference design's build command shows you the pieces:`,

    {
      t: 'code',
      lang: 'bash',
      status: 'reviewed',
      caption: 'Taken from the eCTF 2025 reference design README. Not run here.',
      code: String.raw`cd decoder
docker build -t decoder .
docker run --rm -v ./build_out:/out -v ./:/decoder -v ./../secrets:/secrets -e DECODER_ID=0xdeadbeef decoder`,
      explain: [
        {
          lines: '2',
          md: `This builds an image from the \`Dockerfile\` in this directory and names it \`decoder\`. The step downloads the compiler and SDK, so it's slow the first time and cached afterwards.`,
        },
        {
          lines: '3',
          md: `\`--rm\` deletes the container when it exits, while the image stays.

Each \`-v host:container\` **mounts** a host directory inside the container. The source goes in at \`/decoder\`, the secrets at \`/secrets\`, and the results come out through \`/out\`.

\`-e\` sets an environment variable that the build reads. Here it's the ID to compile into this particular device.

Nothing else on your machine is visible to the build.`,
        },
      ],
    },

    `### A container and a serial port

In the Linux lesson you saw that your board appears as a node in \`/dev\`. A container has its own \`/dev\`, so the
board isn't there unless you put it there. To flash or monitor from inside a container, pass the device in:

\`\`\`bash
docker run --rm -it --device=/dev/ttyUSB0 -v "$PWD":/project -w /project espressif/idf idf.py -p /dev/ttyUSB0 flash monitor
\`\`\`

Reading the options in order: \`--device\` makes that one node available inside the container. \`-it\` gives you
an interactive terminal, so the monitor can read your keystrokes. \`-w\` sets the working directory.
\`espressif/idf\` is Espressif's published ESP-IDF image. Add a tag such as \`:v6.1\` to pin the version, which is
the point of using a container in the first place.

There are two limits to remember.

First, the device is passed in **as it exists when the container starts**. If the board re-enumerates or you
replug it, the node inside the container is stale, and you must restart the container.

Second, the user inside the container needs permission on the node. Images that run as root have it. Others need a
matching group.

Because of these limits, many teams build in the container and flash from the host.`,

    {
      t: 'callout',
      kind: 'decision',
      title: 'Build in a container, flash from the host',
      md: `**Choice:** produce the firmware image inside the container, write it to a mounted output directory, and run the flashing tool and serial monitor on the host.

**Why:** the part that must be reproducible is the *build*. Flashing depends on USB devices that come and go, and containers handle those poorly. The eCTF reference designs follow the same split: the container emits \`.bin\` and \`.elf\` files, and a host-side Python tool sends them to the board.

**Alternative:** flashing from the container with \`--device\` is fine for a single board that stays plugged in, and it saves you installing anything on the host.`,
    },

    {
      t: 'figure',
      caption:
        'The split from the decision above. Everything inside the dashed box comes out the same on every machine; the flashing step stays on the host, where USB devices appear and disappear.',
      svg: `<svg viewBox="0 0 720 190" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
<rect x="4" y="20" width="426" height="96" rx="8" fill="none" stroke="var(--ok)" stroke-dasharray="6 4"/>
<g fill="var(--surface)" stroke="var(--line)" stroke-width="1.5">
<rect x="14" y="40" width="120" height="56" rx="6"/><rect x="159" y="40" width="120" height="56" rx="6"/><rect x="304" y="40" width="116" height="56" rx="6"/>
<rect x="445" y="40" width="120" height="56" rx="6"/><rect x="590" y="40" width="120" height="56" rx="6"/>
</g>
<g text-anchor="middle">
<text x="74" y="64">tagged</text><text x="74" y="84">commit</text>
<text x="219" y="64">container:</text><text x="219" y="84">pinned tools</text>
<text x="362" y="64">build_out/</text><text x="362" y="84">.bin and .elf</text>
<text x="505" y="64">host flash</text><text x="505" y="84">tool</text>
<text x="650" y="64">board</text><text x="650" y="84" font-family="monospace" font-size="13">/dev/ttyUSB0</text>
</g>
<g stroke="var(--sig1)" stroke-width="2" fill="none"><path d="M134 68h18M279 68h18M420 68h18M565 68h18"/></g>
<g fill="var(--sig1)"><path d="M159 68l-7-4v8zM304 68l-7-4v8zM445 68l-7-4v8zM590 68l-7-4v8z"/></g>
<g text-anchor="middle" font-size="13">
<text x="217" y="140">build: the same result on every machine</text>
<text x="577" y="140">flash: on the host</text>
<text x="577" y="160" fill="var(--muted)">USB devices come and go</text>
</g>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: `Two teammates both build with \`docker run ... espressif/idf idf.py build\`, without a tag on the image name, from the same commit. Why might their binaries still differ?`,
          kind: 'concept',
          choices: [
            {
              t: 'Without a tag, each pulled whatever "latest" was on the day, so their SDKs may differ.',
              ok: true,
              why: `An image name with no tag means \`latest\`, which moves as new releases are published. Pinning a tag such as \`:v6.1\` is what makes the toolchain the same for both of them.`,
            },
            {
              t: "Docker containers use the host computer's compiler, so each laptop builds with its own gcc.",
              why: `A container brings its own file system, compiler included. That is the whole point of building in one, so the host's compiler is never used.`,
            },
            {
              t: 'The mounted project directory is copied at a random moment, so each build sees a different snapshot.',
              why: `A \`-v\` mount isn't a copy. The container sees the host directory as it is while the build runs.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Mount only what the build needs',
      md: `Each \`-v host:container\` gives the build read and write access to that host directory. A clean step or a script bug inside the container can delete files there, as it could on the host. So mount the project directory and the output directory, not your home directory or \`/\`. When a build only needs to read something, Docker lets you add \`:ro\` to the mount to make it read-only.`,
    },

    `## Python for tooling

Embedded projects use Python on the host for everything around the firmware: flashing, generating secrets and
headers, and test scripts that talk to the board. Two habits prevent most of the problems you'd otherwise have
with it.

**One virtual environment per project.** A [[Virtual environment]] is a private directory of Python packages that
belongs to one project. You need one because installing into the system Python is blocked on current Ubuntu (pip
reports \`externally-managed-environment\`). That block is there for a good reason: system tools depend on those
packages.

\`\`\`bash
python3 -m venv .venv            # create it once, inside the project
. .venv/bin/activate             # activate in this shell; the prompt shows (.venv)
python -m pip install pyserial   # installs into .venv only
python -m pip freeze > requirements.txt
deactivate
\`\`\`

Watch the name in the third line. The package is called \`pyserial\`, but you import it as \`serial\`. If you
install a package named \`serial\`, you get a different, unrelated library and confusing errors.

**Do not mix environments.** ESP-IDF has its own Python environment, which its export script activates. If you
activate your project's \`.venv\` and then run \`idf.py\`, it may run under the wrong Python and complain about
missing packages. Use separate terminals, or \`deactivate\` first.

### Reading a serial port from a script

That leaves the third question: what is the board saying? A terminal program is for looking. A script is for
recording, timestamping and checking. The script below prints each line the board sends, with the time it arrived.`,

    {
      t: 'code',
      lang: 'python',
      status: 'reviewed',
      caption:
        "read_port.py. It was tested here with pyserial 3.5 on Python 3.13 against a pseudo-terminal created with Python's pty module: three lines were written to the pty, including two invalid UTF-8 bytes, and the script printed all three with timestamps and exited cleanly on Ctrl-C. It was not tested against a physical serial port, where baud rate and USB behaviour also matter.",
      code: READ_PORT,
      explain: [
        {
          lines: '6',
          md: `The import name is \`serial\`, even though the package you install is \`pyserial\`.`,
        },
        {
          lines: '10-11',
          md: `The port and baud rate come from the command line, with defaults if you leave them out. 115200 is the default console speed of ESP-IDF and of the recent eCTF reference designs.`,
        },
        {
          lines: '13',
          md: `This opens the port. The kernel's serial driver tells the USB bridge chip to use this baud rate. If it doesn't match the rate the microcontroller's UART is using, you still get bytes, but the wrong ones.

\`timeout=1\` makes a read return after one second even if nothing arrived, so the loop can't hang for ever. The \`with\` block closes the port even when there's an error.

One side effect to know about: opening a port can also toggle the DTR and RTS lines, and on many ESP32 dev boards that resets the chip.`,
        },
        {
          lines: '15-17',
          md: `\`readline()\` returns the bytes up to and including a newline, or whatever arrived before the timeout, which may be nothing at all.`,
        },
        {
          lines: '18',
          md: `Serial data is **bytes**, and you can't assume it's text. A board that has just reset, or a wrong baud rate, produces byte values that aren't valid UTF-8. \`errors="replace"\` substitutes a marker character for those. Without it, the decode would raise an exception and kill your logger at the moment something interesting happens.`,
        },
        {
          lines: '19',
          md: `A monotonic clock never jumps backwards, unlike wall-clock time. \`flush=True\` makes each line appear immediately when the output is piped to a file or to \`tee\`.`,
        },
      ],
    },

    `Run it as \`python read_port.py /dev/ttyUSB0 115200 | tee boot.log\` and you can watch the output and save it at the same time.`,

    {
      t: 'check',
      questions: [
        {
          q: `A board has run a soak test for three hours with nothing attached to its USB serial port. You start \`read_port.py\` on that port to see how it's doing, and the first lines it prints are a boot log. What is the most likely explanation?`,
          kind: 'concept',
          choices: [
            {
              t: 'The board has been crashing and rebooting every few minutes, and you caught one restart.',
              why: `That is possible, but the boot log arrived at the exact moment you opened the port. A coincidence is less likely than a cause you created yourself, so check that one first.`,
            },
            {
              t: 'Opening the port toggled DTR/RTS and reset the board.',
              ok: true,
              why: `On many ESP32 dev boards those lines are wired to reset, and opening a port can toggle them. Your look at the test ended it, and the reset reason in the boot log is the place to confirm it.`,
            },
            {
              t: "The kernel kept the board's output from three hours ago and delivers the oldest lines first.",
              why: `Bytes that arrive while no program has the port open aren't kept for hours. What you see is output sent after you opened the port.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Attaching to a board that is already running',
      md: `Because opening the port can reset many ESP32 dev boards, connecting a logger to a long test, or to a device that's doing real work, can end what it was doing. Start the logger before the test starts and leave it running, so the opening reset happens when it costs nothing.

If you need to listen to a board that must not restart, use a separate USB-to-UART adapter with only three wires: its RX to the board's TX, its TX to the board's RX, and ground to ground (leave out its TX if you only need to listen). With no DTR or RTS wire to the board, opening the adapter's port can't reach the reset line.`,
    },

    `## Serial terminals, and how to get out of them

For looking at a port by hand you'll use a terminal program, and everyone gets stuck inside one once. Ctrl+C
doesn't get you out, because the terminal passes it through to the device. Learn the exit keys now.

| Program | Start | Exit | Notes |
|---|---|---|---|
| \`idf.py monitor\` | \`idf.py -p /dev/ttyUSB0 monitor\` | **Ctrl+]** | Understands ESP-IDF output: decodes crash addresses into function names and line numbers using the project's ELF file. Prefer it for ESP32 work |
| \`picocom\` | \`picocom -b 115200 /dev/ttyUSB0\` | **Ctrl+A** then **Ctrl+X** | Small and predictable. Good default for non-ESP boards |
| \`minicom\` | \`minicom -D /dev/ttyUSB0 -b 115200\` | **Ctrl+A** then **X** | Menu-driven (Ctrl+A then Z for help). Check that hardware flow control is off in its settings if nothing can be typed |
| \`screen\` | \`screen /dev/ttyUSB0 115200\` | **Ctrl+A** then **K**, then **y** | Often already installed. Detaching with Ctrl+A D leaves it running and holding the port |

You'll usually see a serial console setting written like \`115200 8N1\`. That reads as 115200 baud, 8 data bits,
no parity, 1 stop bit. You'll decode exactly what that means on the wire in the Protocols section.`,

    {
      t: 'predict',
      q: `\`idf.py monitor\` is running in one terminal and showing the board's output. In a second terminal you start \`python read_port.py /dev/ttyUSB0\` on the same port. What do you expect each program to show?`,
      reveal: `Each byte the board sends is delivered **once**, to whichever program asks the kernel for it first. With two readers, each one gets an unpredictable share. Both displays show fragments with missing characters, and neither has a complete log.

Nothing reports an error, because Linux allows a serial device to be opened more than once unless a program requests an exclusive lock. (Some terminal programs do take a lock and will refuse to start, reporting the port as busy or locked. That's the helpful case.)

You get the same thing when a forgotten \`screen\` session, a detached monitor or an IDE's serial panel still holds the port: garbled or missing output that looks like a baud-rate or wiring fault. So before you suspect hardware, check who has the port open with \`sudo fuser -v /dev/ttyUSB0\`.

The rule is one port, one reader. If two tools need the data, have one read it and \`tee\` it to a file that the other follows.`,
    },

    `## Where the other tools fit

You'll learn each of these in a later section. For now, know what question each one answers and how to check it's
installed. On Ubuntu, the \`apt\` versions can be older than a vendor requires. Where a later lesson needs a
specific build, it will say so.

**OpenOCD** (Open On-Chip Debugger) is the program that talks to a JTAG or SWD debug probe. It translates between
the probe's USB protocol and the target's debug port, and it offers a network port that GDB connects to. It can
also program flash.

Chip vendors often maintain their own builds: Espressif ships one with ESP-IDF, and Analog Devices ships one with
the MSDK for the MAX78000. Upstream OpenOCD includes a flash driver and board configuration for TI MSPM0 parts. For
the 2026 eCTF board, the rules document OpenOCD for *debugging* only (with an external XDS110 probe). The
bootloader is flashed with TI's UniFlash, and firmware is then loaded with the eCTF tools. To verify your install:
\`openocd --version\`.

**GDB** is the debugger. It stops the program, single-steps it, shows registers, variables and memory, and maps
addresses back to source lines using the ELF file. For embedded targets it connects to OpenOCD instead of running
the program itself.

You need a GDB that understands the target's architecture. Ubuntu's \`gdb-multiarch\` package covers Arm and
RISC-V, and each cross-toolchain ships its own (\`arm-none-eabi-gdb\`, \`xtensa-esp32-elf-gdb\`). To verify:
\`gdb-multiarch --version\`.

**Ghidra** is a reverse-engineering suite published by the NSA. You give it a binary with no source, and it
disassembles the machine code, recovers functions and produces approximate C (this is called decompilation). In
this course you use it on firmware you built yourself and on intentionally vulnerable training images, to see what
an attacker would see in yours.

It needs a Java Development Kit, and the required version is stated in the installation guide of the release you
download. To verify: \`java -version\`, then start it with \`./ghidraRun\` from the extracted directory.

**Renode** is a simulator for whole embedded systems. It has CPU, memory and peripheral models, it can run
unmodified firmware binaries for the platforms it supports, and it can connect several simulated devices together.
With it you can test firmware with no board and reproduce a fault deterministically. Keep in mind that a simulated
peripheral is a model, so its timing and analogue behaviour aren't those of the real chip. To verify:
\`renode --version\`.

**sigrok and PulseView** are the open-source software for logic analysers (and some oscilloscopes and
multimeters). \`sigrok-cli\` captures and decodes from the command line. PulseView is the graphical front end,
with protocol decoders for UART, I2C, SPI and many more. Install them with
\`sudo apt install sigrok-cli pulseview\`. To verify: \`sigrok-cli --version\`, and with an analyser plugged in,
\`sigrok-cli --scan\` should list it.`,

    {
      t: 'exercise',
      prompt: `You are about to flash a build for an important test. Write the single Git command that prints an identifier for the exact source state, including a marker if there are uncommitted changes, to copy into your notebook.`,
      hints: [
        `You've seen this command in the lesson. It names a commit relative to the nearest tag.`,
        `It's \`git describe\`. Which option adds a suffix when the working tree has modifications? Add \`--always\` as well, so it still prints something in a repository with no tags.`,
      ],
      answer: {
        type: 'text',
        accept: [
          'git describe( --(tags|always|long|all|abbrev=\\d+))* --dirty( --(tags|always|long|all|abbrev=\\d+))*',
        ],
        placeholder: 'git …',
        nudge: 'You need git describe with the option that reports uncommitted changes.',
      },
      solution: `\`git describe --tags --always --dirty\`

Here's what each option does:

- \`--tags\` allows lightweight tags as well as annotated ones.
- \`--always\` falls back to the abbreviated commit hash when no tag is reachable.
- \`--dirty\` appends \`-dirty\` when tracked files have uncommitted modifications.

If the output ends in \`-dirty\`, stop. Commit (or stash) first, rebuild, and then flash. Otherwise the identifier you write down doesn't describe the image on the board.`,
    },

    `### Practise: what a wrong setting looks like

Before you meet them on a real board, see the two faults a serial terminal shows most often. Work through these steps in the simulated terminal below:

1. Connect with the terminal and the device both at 115200 8N1, and exchange a few characters.
2. Change only the terminal's baud rate and send again.
3. Put the baud rate back and change only the parity.

Write down what each mismatch looks like on screen and in the frame waveform.

Here's the pattern to remember. A wrong baud rate gives you a steady stream of wrong characters from the first byte, with nothing missing. The "two readers on one port" fault above gives you correct characters with gaps.`,

    {
      t: 'widget',
      name: 'uart-terminal',
      props: { baud: 115200, format: '8N1' },
      caption:
        "This models a UART link and nothing else. It has no USB layer, no device node and no permissions, so it can't show the faults from lesson 3.",
    },

    `## Putting it together: flashing from inside the build container

Here's a situation to reason through. A team requires everything, including flashing, to happen inside the
container, so that no one needs tools on their host. The container is started with \`--device=/dev/ttyUSB0\`.

Flashing works once. The board resets at the end of flashing, and on this particular board that makes its native
USB port disconnect and reconnect. The next flash attempt inside the same container fails with "No such device".

Write down:

1. Why the node inside the container stopped working, although \`/dev/ttyUSB0\` (or \`ttyACM0\`) exists again on
   the host.
2. Two different ways to make the workflow reliable, with the cost of each.
3. Which you would choose for a team of four with two boards each, and why.

A good answer covers these points:

- The container received a device node tied to the device as it existed at start-up, and a re-enumerated device is
  a new device to the kernel.
- Restarting the container for each flash works, and it's slow.
- Running the container with broad access to \`/dev\` works, but it removes isolation you might want.
- Splitting the build (container) from the flash (host) avoids the problem.
- A udev symlink gives each board a stable name on the host, whichever way you go.`,

    {
      t: 'refs',
      items: [
        { title: 'Pro Git book (Chacon and Straub)', url: 'https://git-scm.com/book/en/v2' },
        {
          title: 'Docker documentation: docker run reference',
          url: 'https://docs.docker.com/reference/cli/docker/container/run/',
        },
        {
          title: 'MITRE eCTF 2025 reference design (Docker build)',
          url: 'https://github.com/mitre-cyber-academy/2025-ectf-insecure-example',
        },
        {
          title: 'MITRE eCTF 2024 reference design (Nix and Poetry)',
          url: 'https://github.com/mitre-cyber-academy/2024-ectf-insecure-example',
        },
        { title: 'pySerial documentation', url: 'https://pyserial.readthedocs.io/' },
        { title: 'OpenOCD source and documentation', url: 'https://github.com/openocd-org/openocd' },
        { title: 'Ghidra', url: 'https://github.com/NationalSecurityAgency/ghidra' },
        { title: 'Renode', url: 'https://github.com/renode/renode' },
        {
          title: 'sigrok and PulseView',
          url: 'https://sigrok.org/wiki/Main_Page',
          note: 'This is a candidate URL. It was not load-tested when this lesson was written. Source: github.com/sigrokproject.',
        },
      ],
    },
  ],
  quiz: [
    {
      kind: 'concept',
      q: `A board's boot log shows the app version \`v1.2-4-g9f3c2ab-dirty\`. What does the suffix \`-dirty\` tell you?`,
      choices: [
        {
          t: `The flash memory had bad blocks at the time the image was written, and the bootloader recorded it.`,
          why: `The string describes the source tree at build time. It tells you nothing about the chip's memory.`,
        },
        {
          t: `The image was built from a working tree that contained uncommitted changes.`,
          ok: true,
          why: `That means nobody can reproduce this build from the repository alone.`,
        },
        {
          t: `The build used debug settings: optimisation off and assertions enabled.`,
          why: `Optimisation level is a build configuration choice, and this suffix doesn't record it.`,
        },
      ],
    },
    {
      kind: 'concept',
      q: `Why do the eCTF 2025 and 2026 reference designs build firmware inside a Docker container?`,
      choices: [
        {
          t: `A container build applies optimisations that make the firmware run faster on the microcontroller.`,
          why: `The container only exists on the build machine. The microcontroller runs the same kind of binary either way.`,
        },
        {
          t: `So that every team, and the organisers, build with the same compiler and SDK versions and get the same firmware.`,
          ok: true,
          why: `The purpose of the container is a build that comes out the same on every machine.`,
        },
        {
          t: `Because the boards' bootloader only accepts images that were packaged and signed inside the container.`,
          why: `In those designs, flashing is done by host-side tools that talk to a bootloader. Docker isn't involved in that step.`,
        },
      ],
    },
    {
      kind: 'code',
      q: `Your logging script dies with \`UnicodeDecodeError\` exactly when the board resets. What is the most appropriate fix?`,
      choices: [
        {
          t: `Lower the baud rate on both ends, so that fewer bytes are corrupted during the reset.`,
          why: `The bytes around a reset aren't text at any speed. Your script has to tolerate arbitrary byte values.`,
        },
        {
          t: `Decode with \`errors="replace"\`, or log the raw bytes.`,
          ok: true,
          why: `A logger has to survive the moments when the data is garbage, because those are the moments you most want recorded.`,
        },
        {
          t: `Wrap the whole read loop in \`try: ... except: pass\` so that no exception can stop the logger.`,
          why: `That would hide every other error as well, including the port disappearing. You'd log nothing and not know why.`,
        },
      ],
    },
    {
      kind: 'concept',
      q: `\`pip install pyserial\` on Ubuntu 24.04 fails with \`error: externally-managed-environment\`. What should you do?`,
      choices: [
        {
          t: `Run it with \`sudo\`, because installing packages needs administrator rights.`,
          why: `Root doesn't bypass this protection, and installing into the system Python is exactly what the message is warning you against.`,
        },
        {
          t: `Create and activate a virtual environment in the project, then install there.`,
          ok: true,
          why: `A venv is a private package directory, so it can't interfere with the system's Python.`,
        },
        {
          t: `Add \`--break-system-packages\`, which is the documented way to tell pip you accept the risk.`,
          why: `The flag exists, but it does what its name says: it risks breaking tools the operating system depends on.`,
        },
      ],
    },
    {
      kind: 'concept',
      q: `You started \`picocom\` and now want your shell back. Which keys?`,
      choices: [
        {
          t: 'Ctrl+C',
          why: `In a serial terminal, Ctrl+C is sent on to the device as byte 0x03. The terminal program itself keeps running.`,
        },
        {
          t: 'Ctrl+A then Ctrl+X',
          ok: true,
          why: `picocom uses Ctrl+A as its escape key, and Ctrl+X after it to exit.`,
        },
        { t: 'Ctrl+]', why: `That's the exit key of ESP-IDF's monitor, which is a different program.` },
      ],
    },
    {
      kind: 'arch',
      q: `You have a firmware binary and no source, and you want to read approximate C for its functions. Which tool is designed for that?`,
      choices: [
        {
          t: 'OpenOCD',
          why: `It connects a debugger to a chip's debug port. It doesn't analyse or decompile a file.`,
        },
        { t: 'Ghidra', ok: true, why: `It disassembles binaries and decompiles them into approximate C.` },
        {
          t: 'PulseView',
          why: `It displays and decodes signals captured by a logic analyser. It doesn't work on program code.`,
        },
      ],
    },
  ],
};

const measuring: Lesson = {
  id: 'fnd-measure',
  title: 'Measuring before guessing',
  minutes: 56,
  summary:
    'How to use a multimeter correctly, what a logic analyser and an oscilloscope add, and how to debug with a method instead of changing things until it works.',
  skills: ['fnd-multimeter', 'fnd-debug-method'],
  blocks: [
    `## Why a measurement comes before a code change

Picture an LED on a breadboard that should blink and stays dark. The common beginner response is to change the pin
number, add a delay and re-flash, sometimes for an hour.

Now suppose the fault is a jumper wire one row too far to the left. No edit to the code can find that. A
ten-second voltage measurement at the pin would have told you whether to look at the firmware or at the wiring.

That's the general situation. A fault in an embedded system can be in the firmware or in the hardware, and editing
code tests only the firmware half. So the discipline in this lesson is to ask first: "what can I *measure* that
would tell me which half of the system the fault is in?"

We'll cover the four multimeter measurements, what a logic analyser and an oscilloscope add, and a method for
testing one hypothesis at a time.`,

    `## The multimeter: four measurements

A [[Multimeter]] has two leads. The black one goes in the socket marked **COM**. The red one goes in the socket
marked **V/Ω** for everything except current.

### Voltage: the meter goes *across*

Voltage is a difference between two points. So to measure it, you touch the two points while the circuit is
**powered**.

Set the dial to DC volts. That's the position marked **V** with a straight line (often a solid line over a dashed
one). Don't pick the **V** with a wavy line: that's AC, and it will read close to zero on a steady rail.

On a meter without auto-ranging, choose the lowest range that's above what you expect. For 3.3 V and 5 V work,
that's the 20 V range. And when someone says "the voltage at a pin", they mean black on ground and red on the pin.

Three things make the reading trustworthy:

- **Probe the metal that matters.** Touch the pin header or the component leg itself. Don't touch the plastic of a
  jumper, or a breadboard hole you believe is connected to it. Half of all "0 V" readings are a probe not making
  contact.
- **Find a solid ground.** Use the board's GND header pin or the metal shell of its USB connector. Check it once by
  measuring the 3V3 pin against it.
- **Read the sign.** A negative number means the probes are the other way round from what you assumed. That's a
  fact about your circuit or about your assumption, so don't dismiss it as an error.

In voltage mode the meter has a very high resistance (megohms). It draws almost no current, so it barely disturbs
the circuit. That makes voltage the safest and most useful measurement. Use it first.

Here's what a voltage reading can tell you: whether the supply rail is what it should be, whether a pin is high or
low, and whether there's a voltage across a component (which means current is flowing through it, or it's
blocking).

### Continuity: are these two points joined?

Continuity mode is marked with a sound-wave or diode symbol. In it, the meter beeps when the resistance between
the leads is very low.

Use it with the circuit **unpowered** to answer wiring questions without relying on your eyes. Is this breadboard
rail split in the middle? Does this jumper really conduct? Is this pin connected to that one? Are two adjacent pins
shorted by a solder bridge?

Touch the leads together first. If there's no beep, the meter is in the wrong mode or its battery is flat.

### Resistance: unpowered, and ideally out of circuit

How does a meter measure resistance? It pushes a small known current through the leads and measures the voltage
that results. Two consequences follow from that:

- **Never measure resistance in a powered circuit.** The circuit's own voltages add to the meter's test current or
  fight it. The reading is meaningless, and on some meters the input can be damaged.
- **In-circuit readings are of everything in parallel.** The meter's current takes every available path, so a
  resistor that's still wired into a circuit reads lower than its value. To measure the part itself, lift one end
  out of the breadboard.

### Current: the meter goes *in series*

Current is a flow through a path, so the meter has to become part of the path. Power off, break the circuit at one
point, connect the meter across the break, then power on. On most meters you must also **move the red lead to a
separate socket** marked mA or A.

In current mode the meter is nearly a short circuit. That's by design, so that it doesn't reduce the current it's
measuring. It's also what makes this mode hazardous.`,

    {
      t: 'callout',
      kind: 'warn',
      title: 'The lead left in the current socket',
      md: `After a current measurement, the red lead often gets left in the current socket. If you then measure the 5 V rail without moving it back to V/Ω, you connect a near-short across the supply.

With a USB port, the port shuts down. With a battery or bench supply, the meter's internal fuse blows (and after that the current ranges read zero for ever, until someone replaces the fuse).

**Move the red lead back to V/Ω as soon as you finish a current measurement**, every time.

Often you can avoid current mode entirely: measure the voltage across a known resistor in the path and calculate I = V / R.`,
    },

    {
      t: 'ascii',
      caption:
        'Where the meter goes. For V, across the part with the circuit powered. For A, in series, in the opened path.',
      text: `Voltage across the resistor            Current through the LED

 3V3 ----[ R ]----+---->|---- GND       3V3 ----[ R ]----( A )---->|---- GND
        |       |      LED                               meter in the
        +--(V)--+                                        opened path
       red     black`,
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Probing a powered board without shorting it',
      md: `On a powered board, a probe tip that slips off a header pin can touch the pin next to it and join the two. If those are 5 V and 3V3, or an output and ground, you've made the short the meter was supposed to help you avoid.

Clip or hold the black lead on a ground pin first so you only move one probe. Probe header pins and component legs, not the closely spaced pins of a chip. Look at the tip, not the meter, while you place it, and read the display only once the tip is steady. Before you switch functions, lift the probes off the circuit, and check which socket the red lead is in.`,
    },

    {
      t: 'check',
      questions: [
        {
          q: `You measure a board's 3V3 rail and the meter reads −3.29 V. What does that reading tell you?`,
          kind: 'circuit',
          choices: [
            {
              t: 'The rail is fine; the probes are the other way round.',
              ok: true,
              why: `The magnitude is the expected 3.3 V, and the sign only reports which probe is more positive. Red on ground and black on the rail gives exactly this reading.`,
            },
            {
              t: 'The regulator has failed and is driving the rail below ground, which will damage the chips on it.',
              why: `A failed regulator usually gives a wrong magnitude, such as 0 V or the full input voltage. A reading of the right size with the opposite sign points at how the probes were placed.`,
            },
            {
              t: 'The meter is set to AC volts, which shows a steady DC rail as a negative number.',
              why: `On a steady rail the AC setting reads close to zero, as the lesson says. It doesn't flip the sign of a correct reading.`,
            },
          ],
        },
        {
          q: `With the power off, you measure a 10 kΩ resistor still in the breadboard and read 6.88 kΩ. A 22 kΩ resistor also connects the same two rows. What explains the reading, and what do you do?`,
          kind: 'circuit',
          choices: [
            {
              t: 'The 10 kΩ part is out of tolerance; replace it with a new one from the kit.',
              why: `A 31% error is far outside any normal tolerance, and the reading has a simpler cause: the meter's test current isn't going only through the part you are looking at.`,
            },
            {
              t: 'The two resistors are in parallel (≈ 6.875 kΩ); lift one leg and measure again.',
              ok: true,
              why: `1 / (1/10 kΩ + 1/22 kΩ) ≈ 6.875 kΩ, which matches the reading. With one leg out of the breadboard, the meter sees the 10 kΩ part alone.`,
            },
            {
              t: 'The circuit still holds charge, so leave it unplugged for a minute and measure again.',
              why: `Stored charge would make the reading drift or jump, not settle on a value that matches a parallel combination. Waiting won't remove the second resistor from the path.`,
            },
          ],
        },
      ],
    },

    `## Worked example: expected values for an LED circuit

Let's apply "predict, then measure" to a circuit you'll build soon: a red LED with a forward voltage of about
2.0 V and a 330 Ω resistor in series, driven from a pin at 3.3 V.

Before you measure anything, calculate what a healthy circuit shows:

- Voltage across the resistor: 3.3 V − 2.0 V = 1.3 V. The LED takes about 2.0 V of the 3.3 V, and the resistor
  gets what's left.
- Current: 1.3 V / 330 Ω ≈ 3.9 mA. That's Ohm's law applied to the resistor.
- Voltage across the LED: about 2.0 V
- Voltage from pin to ground: about 3.3 V

With those numbers in hand, each possible fault predicts a *different* set of readings. All four columns are taken
with the black probe or both probes where the heading says, and "GND" means the board's own ground pin.

| Fault | Pin to GND | Across resistor | Across LED | LED anode to GND |
|---|---|---|---|---|
| None (working) | 3.3 V | 1.3 V | 2.0 V | 2.0 V |
| Firmware never drives the pin high | 0 V | 0 V | 0 V | 0 V |
| LED inserted backwards | 3.3 V | 0 V | 3.3 V | 3.3 V |
| Resistor not connected (wrong row) | 3.3 V | 0 V or drifting | 0 V | about 0 V, or drifting |
| Ground wire missing | 3.3 V | 0 V | 0 V | 3.3 V |

Start with the first measurement, pin to ground, because it splits the table. If you read 0 V, look at the
firmware or the pin choice. If you read 3.3 V, the firmware is doing its job and the fault is in the wiring. One
reading has removed half of the possibilities.

The last two rows show why your choice of measurement matters. With an open resistor and with a missing ground, no
current flows, so the first three columns read the same for both. What differs is *where the break is*, and the
fourth column finds it.

Take the missing ground wire first. The path from the pin through the resistor to the LED is intact, and it carries
no current. With no current there's no voltage drop along it, so the whole 3.3 V appears at the LED's anode.

Now the open resistor. The anode is cut off from the pin, and it has nothing to pull it up.

That gives you a general rule. When no current flows, walk one probe along the path from the supply end. The
voltage stays at the supply value until you pass the break.

Use the tool below to set the values and see the expected current.`,

    {
      t: 'widget',
      name: 'ohms-law',
      props: { v: 1.3, r: 330 },
      caption:
        'The resistor sees 1.3 V. Change the resistance, and watch what happens to the current and the power dissipated.',
    },

    {
      t: 'figure',
      caption:
        'Voltage from each point of the LED circuit to the board ground, using the readings in the table above. With no current flowing, the voltage stays at the supply value until you pass the break. The anode with an open resistor may drift, and is drawn at 0 V.',
      svg: `<svg viewBox="0 0 680 300" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
<g stroke="currentColor" stroke-width="1.5" fill="none">
<path d="M200 36h45M295 36h90M435 36h185"/>
<rect x="245" y="26" width="50" height="20" fill="var(--surface)"/>
<rect x="385" y="26" width="50" height="20" fill="var(--surface)"/>
</g>
<g fill="currentColor"><circle cx="200" cy="36" r="4"/><circle cx="340" cy="36" r="4"/><circle cx="480" cy="36" r="4"/><circle cx="620" cy="36" r="4"/></g>
<g text-anchor="middle" font-size="13">
<text x="270" y="18">R</text><text x="410" y="18">LED</text><text x="550" y="28">ground wire</text>
<text x="200" y="64">pin</text><text x="340" y="64">anode</text><text x="480" y="64">cathode</text><text x="620" y="64">GND</text>
</g>
<g stroke="var(--line)" stroke-width="1" fill="none"><path d="M200 130h420M200 205h420M200 280h420"/></g>
<g font-size="13">
<text x="10" y="115">working</text>
<text x="10" y="190">ground wire missing</text>
<text x="10" y="265">resistor open</text>
</g>
<g stroke="var(--sig1)" stroke-width="2.5" fill="none">
<path d="M200 94L340 108L480 130H620"/>
<path d="M200 169H550V205H620"/>
<path d="M200 244H270V280H620"/>
</g>
<g stroke="var(--bad)" stroke-width="2.5"><path d="M543 180l14 14M557 180l-14 14M263 255l14 14M277 255l-14 14"/></g>
<g text-anchor="middle" font-size="13" fill="var(--muted)">
<text x="200" y="86">3.3</text><text x="340" y="100">2.0</text><text x="480" y="122">0</text><text x="620" y="122">0</text>
<text x="200" y="161">3.3</text><text x="340" y="161">3.3</text><text x="480" y="161">3.3</text><text x="620" y="197">0</text>
<text x="200" y="236">3.3</text><text x="340" y="272">≈ 0</text><text x="480" y="272">0</text><text x="620" y="272">0</text>
</g>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: `A push button connects an input pin to ground, with a 10 kΩ pull-up from the pin to 3.3 V. The pin always reads 1. With the button held down and the board powered, you measure 3.3 V from the pin to GND and 3.3 V from the button's lower leg to GND. Where is the break?`,
          kind: 'circuit',
          choices: [
            {
              t: 'Inside the button: its contacts never close.',
              why: `If the contacts were open but the lower leg were wired to ground, that leg would read 0 V. A full 3.3 V on the far side of the button means the voltage hasn't dropped yet, so the break is further along.`,
            },
            {
              t: 'The pull-up resistor is not connected, so the pin floats.',
              why: `A floating pin wouldn't hold a steady 3.3 V, and the button's lower leg would have nothing pulling it up either. The readings show a path from the supply that is intact all the way through the button.`,
            },
            {
              t: "Between the button's lower leg and ground.",
              ok: true,
              why: `The voltage stays at the supply value along an unbroken path that carries no current, and it's still 3.3 V after the button. So the path is intact up to that leg, and the missing link is its connection to ground.`,
            },
          ],
        },
      ],
    },

    {
      t: 'predict',
      q: `A 10 kΩ resistor is wired from 3.3 V to a pin, with the board powered. Curious about its exact value, you switch the meter to resistance and put the probes across it without unplugging anything. What will the meter show, and why?`,
      choices: [
        {
          t: 'Close to 10 kΩ; the meter measures the component between its probes.',
          why: `The meter doesn't sense the component directly. It injects a test current and reads a voltage, and here the circuit is supplying voltages and current paths of its own.`,
        },
        {
          t: 'An unreliable number: possibly negative, unstable or "OL".',
          ok: true,
          why: `The resistance function assumes the meter is the only source driving whatever sits between its probes. Here it isn't.`,
        },
        {
          t: "Exactly 0 Ω, because the current already flowing cancels the meter's own test current.",
          why: `A reading of zero would mean there's no voltage between the probes. With a live circuit there generally is one, and it isn't the one the meter created.`,
        },
      ],
      reveal: `The meter computes R = V / I using the current *it* supplies. In a powered circuit, the voltage between the probes is set mostly by the circuit, so the division produces nonsense.

Even with the power off, there's a second problem. The resistor is in parallel with whatever else connects those two nodes: here, the pin's internal circuitry and anything else on the 3.3 V rail.

So the procedure you can trust is: power off, lift one leg of the resistor, measure.`,
    },

    `## What the other instruments add

A multimeter gives you one number, averaged over a fraction of a second. That makes it the right tool for anything
steady: rails, logic levels held constant, continuity. It also makes it blind to anything that changes quickly.

| Question | Instrument | Why |
|---|---|---|
| Is the rail 3.3 V? Is this wire connected? | Multimeter | A steady quantity |
| Which bytes went over UART, I2C or SPI, and in what order relative to another signal? | Logic analyser | Records many digital channels over time and decodes protocols. It reduces each sample to 0 or 1 |
| Does the rail dip when the radio transmits? Is this edge slow, ringing or noisy? What is this analogue sensor output doing? | Oscilloscope | Records the actual voltage waveform |

Here's what that blindness looks like in practice. A pin toggling quickly between 0 V and 3.3 V reads on a
multimeter as some value in between, close to the average.

So suppose you read about 1.6 V on a pin you expected to be "blinking fast". That's consistent with a square wave
at 50% duty. It's equally consistent with a pin stuck at half supply because two outputs are fighting. The meter
can't tell these apart. Knowing what your instrument *cannot* see is part of using it.`,

    `## A method: observe, hypothesise, predict, test one change

You now have the instruments. What you need next is an order to use them in, so that each measurement rules
something out. This is the loop:

1. **Observe.** State the symptom precisely and write it down: what you expected, what happened, and under what
   conditions. "It doesn't work" is not an observation. "No output on the serial port after reset; power LED on;
   port present in \`/dev\`" is.
2. **Hypothesise.** List the possible causes, and list more than one. Order them by how likely they are and how
   cheap they are to check. Cables, power and wiring come before compiler bugs.
3. **Predict.** For the hypothesis you're about to test, say what a measurement would show if it's true and what it
   would show if it's false. Prefer the measurement that separates the most hypotheses.
4. **Test one change.** Make the measurement, or change exactly one thing. Record the result. If you changed
   something and it didn't help, put it back before the next change.
5. **Repeat** until a prediction is confirmed. Then verify the fix by removing it: if undoing the fix brings the
   fault back, you've found the cause and not a coincidence.

You'll use the same loop on a breadboard, in a debugger and in a security analysis. Only the instruments change.`,

    {
      t: 'callout',
      kind: 'mistake',
      title: 'Stopping when it starts working',
      md: `When wiggling a wire brings a circuit to life, it's tempting to move on. But all you've learned is that *something* near that wire is intermittent, and intermittent faults return at the worst time. Find the specific cause (a jumper with a broken strand, a pin not fully seated, a worn breadboard contact), replace it, and confirm with the continuity tester.`,
    },

    {
      t: 'check',
      questions: [
        {
          q: `Your hypothesis was a jumper with a broken strand. The continuity tester stays silent on the old jumper, you replace it, and the LED now blinks. Which step does the method still ask for?`,
          kind: 'concept',
          choices: [
            {
              t: 'None: the LED blinks, so the hypothesis is confirmed and you can move on.',
              why: `The fault going away after a change is what you'd see from the real cause and from a coincidence, such as a wire nudged while you swapped the jumper. One more step tells them apart.`,
            },
            {
              t: 'Rebuild and re-flash the firmware, to rule out a software fault before you move on.',
              why: `That changes a second thing after the fact. The method tests one change at a time, and the change you made was to the wiring.`,
            },
            {
              t: 'Put the old jumper back and check the fault returns.',
              ok: true,
              why: `If undoing the fix brings the fault back, the jumper was the cause and not a coincidence. Then swap the good one back in and record both results.`,
            },
          ],
        },
      ],
    },

    `### Practise on a faulty circuit

The circuit below has one fault. Use the virtual probes as you would real ones: decide what a healthy circuit would
read at each point, then measure and compare. Resist changing parts until a measurement tells you which part to
change.`,

    {
      t: 'widget',
      name: 'circuit-debug',
      props: { scenario: 'missing-ground' },
      caption:
        'Find the fault by measurement. Before you probe, state your hypothesis and the reading that would confirm it.',
    },

    `## Common first-week faults

Nearly every beginner meets most of these. Each one has a test that takes a single measurement.

| Fault | How it shows | Quick test |
|---|---|---|
| Charge-only USB cable | Board powers; no serial port | \`lsusb\` before and after plugging in |
| Breadboard power rail split in the middle | Half the board has no supply | Continuity along the rail |
| Component in the wrong row, or both legs in the same row | Part has no effect, or is shorted out | Continuity from the part's leg to where it should connect |
| LED or diode reversed | Dark; full voltage across it | Voltage across the LED; swap orientation |
| No common ground between two boards or a board and a module | Garbage or nothing on a signal that looks wired correctly | Continuity between the two ground pins |
| No current-limiting resistor | LED very bright, then dead; pin damaged | Look; measure the resistor's presence with power off |
| TX wired to TX | Nothing received in either direction | Check that each TX goes to the other side's RX |
| Module powered from 5 V driving a 3.3 V input | Works, then pins fail | Measure the signal's high level before connecting it |
| Wrong pin: board label differs from GPIO number | Code toggles a pin; nothing happens on the one you probed | Voltage on the pin the code names, located from the board's pinout diagram |
| Using a pin with a special role | Board fails to boot or flash with the circuit attached | Disconnect the circuit and retry; check the chip's strapping pins. On the original ESP32 they are GPIO0, 2, 5, 12 and 15, and GPIO34 to 39 are input-only. Other ESP chips use different pins: look them up for yours |
| Supply sagging under load | Random resets when a motor, servo or radio starts | Measure the rail under load; an oscilloscope shows the dip |
| Old firmware on the board | Behaviour does not match the code | Change a printed message, rebuild, flash, look for the new message |`,

    {
      t: 'exercise',
      prompt: `The LED circuit from the worked example (3.3 V pin, 330 Ω, red LED with about 2.0 V forward voltage) is built and working. Instead of using the meter's current range, you measure the voltage across the resistor and read 1.32 V. What current is flowing through the LED, in mA?`,
      hints: [
        `The resistor and the LED are in series, so the same current flows through both. If you find the current in one, you have it for the other.`,
        `Apply Ohm's law to the resistor alone: I = V / R, where V is the voltage across the resistor and R = 330 Ω.`,
      ],
      answer: {
        type: 'number',
        value: 4.0,
        tol: 0.1,
        unit: 'mA',
        why: 'You measured current without breaking the circuit or using the fused current input.',
      },
      solution: `I = 1.32 V / 330 Ω = 0.0040 A = **4.0 mA**.

This indirect method is how current is usually measured on a bench. The meter stays in its safe, high-resistance voltage mode, the circuit isn't disturbed, and there's no lead to forget in the current socket.

Its accuracy is limited by the resistor's tolerance (typically 5% or 1%). If that matters, measure the resistor out of circuit first.

The reading also confirms the model: 3.3 V − 1.32 V leaves 1.98 V across the LED, which matches its expected forward voltage.`,
    },

    {
      t: 'worked',
      title: 'Choosing a resistor that keeps a pin inside its limit',
      problem: `You want the same red LED (forward voltage about 2.0 V) as bright as the pin allows, driven from a 3.3 V output of the fictional part from the first lesson, whose output levels are specified at 8 mA. Your resistor kit holds the standard values 150 Ω, 180 Ω and 220 Ω. Choose the resistor, predict the readings, and decide how you'll confirm the current on the bench.`,
      steps: [
        {
          ask: 'What is the smallest resistance that keeps the current at or below 8 mA?',
          md: `The resistor sees 3.3 V − 2.0 V = 1.3 V. R = V / I = 1.3 V / 0.008 A = **162.5 Ω**. Any resistor smaller than that lets more than 8 mA through.`,
        },
        {
          ask: 'Which kit value do you pick, and why that direction?',
          md: `Round **up**, to 180 Ω. 150 Ω would give 1.3 V / 150 Ω ≈ 8.7 mA, over the limit. With 180 Ω the current is 1.3 V / 180 Ω ≈ **7.2 mA**.`,
        },
        {
          ask: 'What if this particular LED drops only 1.9 V?',
          md: `Forward voltage varies between LEDs, so check the worst case. The resistor then sees 1.4 V, and 1.4 V / 180 Ω ≈ **7.8 mA**: still under 8 mA. A lower forward voltage always means more current, so that's the side to check.`,
        },
        {
          ask: 'What do you measure to confirm it, without using the current range?',
          md: `With the circuit powered, measure the voltage across the 180 Ω resistor. A reading near 1.3 V means about 7.2 mA; anything up to 1.44 V (8 mA × 180 Ω) is still inside the limit. A reading above that means stop and recheck the LED and the resistor value.`,
        },
      ],
      takeaway: `180 Ω, giving about 7.2 mA. When a limit is a maximum, round the resistor up, check the worst-case forward voltage, and confirm with a voltage reading across the resistor. The same steps size any series resistor against any pin limit you read from a datasheet.`,
    },

    {
      t: 'worked',
      title: "Measuring a module's current without the current range",
      problem: `You want to know how much current a sensor module draws from a 3.3 V rail, and you'd rather not put the meter in current mode. You add a 10 Ω resistor in series with the module's supply wire, as a **shunt**: a small known resistor whose voltage tells you the current. With the module running, you read 0.05 V across it. The module's datasheet says it needs at least 3.0 V.`,
      steps: [
        {
          ask: 'How do you insert the shunt safely?',
          md: `Power off. Break the module's supply wire at one point and bridge the gap with the 10 Ω resistor, exactly where a meter in current mode would have gone. Check the wiring, then power on. The meter stays in voltage mode the whole time.`,
        },
        {
          ask: 'What current does 0.05 V across 10 Ω mean?',
          md: `I = V / R = 0.05 V / 10 Ω = 0.005 A = **5 mA**.`,
        },
        {
          ask: 'Does the shunt change what the module sees?',
          md: `It takes 0.05 V for itself, so the module gets 3.3 V − 0.05 V = **3.25 V**, above its 3.0 V minimum. The resistor dissipates 0.05 V × 0.005 A = 0.25 mW, far below what any quarter-watt resistor can take.`,
        },
        {
          ask: 'What if the module sometimes draws 50 mA, for example while a radio transmits?',
          md: `The same 10 Ω would then drop 10 Ω × 0.05 A = **0.5 V**, leaving the module 2.8 V, below its minimum. It could reset because of your measurement. A 1 Ω shunt would drop only 0.05 V at 50 mA, at the cost of a smaller reading (5 mV at 5 mA) that's harder to read precisely.`,
        },
      ],
      takeaway: `The module draws about 5 mA. A shunt lets you measure current in voltage mode, but it always takes some voltage from the load: choose it so the drop at the *highest* current you expect still leaves the load inside its supply range.`,
    },

    `## A fault that isn't where the symptom is

Here's a harder case to try the method on. An ESP32 board runs a program that prints a line every second and
switches a small DC motor through a transistor every ten seconds. What you observe: the serial output stops and the
boot log appears again each time the motor starts. The board and the motor are both powered from the laptop's USB
port through the board's 5 V pin.

Work through the method in your notebook before you read the notes:

1. State the observation precisely.
2. List at least three hypotheses, covering firmware, wiring and power.
3. For each, give one measurement or one single change, and say what result would confirm it and what would refute
   it.
4. Which test do you run first, and why that one?

Here are notes to compare yours with. The boot log reappearing means the chip **reset**. It did not hang. That
leaves three candidate causes:

- A firmware crash in the motor code. The boot log's reset reason line and any crash dump would say so.
- The supply dipping below the chip's minimum when the motor's start-up current flows. A multimeter is probably
  too slow to see it, but an oscilloscope on the 3.3 V rail would show it, and the reset reason may report a
  brownout.
- Electrical noise from the motor coupling into the reset line.

The cheapest decisive test changes one thing: disconnect the motor but leave the code unchanged. If the resets
stop, firmware is cleared and the cause is electrical.

Then power the motor from a separate supply with the grounds joined. If the resets stay away, it was the shared
supply. You'll meet this exact fault, and the diode and capacitors that go with the fix, in the Electronics
section.`,
  ],
  quiz: [
    {
      kind: 'circuit',
      q: `You want to know how much current a sensor module draws from the 3.3 V rail. How must the multimeter be connected in its current range?`,
      choices: [
        {
          t: 'Red probe on 3.3 V, black probe on ground, with the module connected as normal.',
          why: `In this mode the meter is nearly a short circuit, and that connection places it directly across the supply.`,
        },
        {
          t: `In series: open the module's supply wire and bridge the gap with the meter.`,
          ok: true,
          why: `The current you want to measure has to pass through the meter.`,
        },
        {
          t: "Across the module's supply and ground pins with the power off.",
          why: `With the power off, no current flows. And across the pins is where a voltage measurement goes.`,
        },
      ],
    },
    {
      kind: 'circuit',
      q: `Why is it wrong to measure a resistor's value while the circuit is powered?`,
      choices: [
        {
          t: `A resistor carrying current warms up, and its value while warm differs from the value printed on it.`,
          why: `Temperature has a tiny effect on an ordinary resistor at these power levels. The problem lies in how the meter obtains its reading.`,
        },
        {
          t: `The meter derives resistance from its own small test current, and voltages already in the circuit corrupt that.`,
          ok: true,
          why: `The resistance function assumes the meter is the only source in the circuit.`,
        },
        {
          t: `The meter's test current will discharge the board's capacitors and reset the microcontroller.`,
          why: `The meter's test current is very small. What you should worry about is whether the reading is valid, and the meter's input.`,
        },
      ],
    },
    {
      kind: 'circuit',
      q: `An LED circuit is dark. You measure 3.3 V from the pin to ground, 0 V across the series resistor and 3.3 V across the LED. Which fault fits all three readings?`,
      choices: [
        {
          t: `The firmware is driving the pin low, so nothing reaches the LED.`,
          why: `You measured 3.3 V from the pin to ground, so the pin is being driven high.`,
        },
        {
          t: `The LED is reversed or open: it blocks, so it takes the whole voltage.`,
          ok: true,
          why: `Zero volts across the resistor means zero current. The element with the full voltage across it is the one that's blocking.`,
        },
        {
          t: `The resistor value is far too high, so it leaves too little current to light the LED.`,
          why: `A resistor that was only too large would still carry some current, so it would show a voltage across it.`,
        },
      ],
    },
    {
      kind: 'concept',
      q: `A pin is supposed to output a 1 kHz square wave between 0 V and 3.3 V. Your multimeter on DC volts reads a steady 1.65 V. What can you conclude?`,
      choices: [
        {
          t: `The pin is faulty and stuck at half supply, because a working square wave would make the reading flicker.`,
          why: `That's one possibility. But a meter that averages would show the same number for a healthy 50% square wave.`,
        },
        {
          t: `The reading fits a 50% square wave, but the meter cannot tell that from a steady 1.65 V; use an oscilloscope.`,
          ok: true,
          why: `A multimeter reports an average, so different waveforms with the same average look identical to it.`,
        },
        {
          t: `The output is working, and the steady reading shows that its frequency is stable at 1 kHz.`,
          why: `A DC voltage reading carries no information about frequency at all.`,
        },
      ],
    },
    {
      kind: 'concept',
      q: `Your board prints garbage on the serial port. You simultaneously change the baud rate in the terminal, swap the USB cable and re-flash. The output is now clean. What is wrong with this as a debugging step?`,
      choices: [
        {
          t: `Nothing: the output is clean, and the aim of debugging is a working board, not an explanation.`,
          why: `The symptom has gone, but you can't say why. So you can't prevent it, or fix it quickly, next time.`,
        },
        {
          t: `You cannot tell which of the three changes mattered.`,
          ok: true,
          why: `Making one change per test is what lets a result confirm or refute a specific hypothesis.`,
        },
        {
          t: `The order was wrong: re-flashing should always come before any change to cables or settings.`,
          why: `No fixed ordering of changes makes up for making several of them at once.`,
        },
      ],
    },
    {
      kind: 'concept',
      q: `After the last measurement of the day, a current reading, you leave the red lead in the mA socket. Next morning you put the probes on the 5 V and ground pins of a board powered from a battery pack to check the supply. What happens?`,
      choices: [
        {
          t: `The meter shows 5 V as usual, because the dial position decides what is measured, not the socket.`,
          why: `The socket the lead is in determines the path inside the meter, whatever the dial says. Through the current socket, that path has almost no resistance.`,
        },
        {
          t: `The meter is nearly a short across the supply; a large current flows until its fuse blows.`,
          ok: true,
          why: `Through its current input, the meter is deliberately close to a short circuit.`,
        },
        {
          t: `The meter shows the current the board is drawing, since it is now set up for current.`,
          why: `To read the board's current, the meter would have to be in series with the board. Here it's in parallel with the board, across the source.`,
        },
      ],
    },
  ],
};

export default [toolchains, tools, measuring];
