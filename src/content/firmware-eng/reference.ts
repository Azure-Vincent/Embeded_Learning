// Firmware engineering: glossary, troubleshooting and references.

import type { GlossaryTerm, Reference, TroubleshootingEntry } from '../../core/types.ts';

export const glossary: GlossaryTerm[] = [
  {
    term: 'Ring buffer',
    def: 'A fixed-size array used as a FIFO with a write index (head) and a read index (tail) that wrap around the end. Data is never moved; only the indices advance. Also called a circular buffer.',
  },
  {
    term: 'FIFO',
    def: 'First in, first out: a queue that returns items in the order they were stored. In firmware usually a [[Ring buffer]], or a small hardware queue inside a peripheral.',
  },
  {
    term: 'SPSC',
    def: 'Single-producer/single-consumer. A queue discipline in which exactly one context writes and exactly one reads. With one writer per index a ring buffer needs no lock on a single-core MCU.',
  },
  {
    term: 'Overrun',
    def: 'Loss of received data because a new byte arrived before the previous one was taken out of the receiver. Reported by a status flag on most UARTs.',
  },
  {
    term: 'Overflow policy',
    def: 'What a full buffer does with new data: drop the newest, overwrite the oldest, or tell the sender to stop ([[Flow control]]). A design decision that should be explicit and counted.',
  },
  {
    term: 'Flow control',
    def: 'A way for a receiver to pause a sender: hardware lines (RTS/CTS), in-band characters (XON/XOFF), or protocol-level acknowledgements.',
  },
  {
    term: 'Framing',
    def: 'Marking where a message starts and ends inside a byte stream, by a delimiter, a length field, a start marker, or a combination.',
  },
  {
    term: 'Byte stuffing',
    def: 'Escaping payload bytes that equal a framing delimiter so that the delimiter can never appear inside a frame.',
  },
  {
    term: 'Zero-copy',
    def: 'Passing a pointer and length to data that stays where it was received, instead of copying it between buffers. Saves time and RAM at the cost of ownership rules.',
  },
  {
    term: 'Stack frame',
    def: 'The block of stack memory one function call uses: return address, saved registers, local variables and padding.',
  },
  {
    term: 'Stack overflow',
    def: 'The stack growing beyond the memory reserved for it. On an MCU without a guard it silently overwrites neighbouring data.',
  },
  {
    term: 'High-water mark',
    def: 'The greatest stack depth observed so far, usually reported as the minimum free stack. Measured by [[Stack painting]].',
  },
  {
    term: 'Stack painting',
    def: 'Filling unused stack with a known pattern at start-up and later counting how much of the pattern survives, to measure peak stack use.',
  },
  {
    term: '.su file',
    def: 'Per-function stack-frame sizes written by GCC when compiling with `-fstack-usage`, one line per function with a `static`, `dynamic` or `dynamic,bounded` qualifier.',
  },
  {
    term: 'Variable-length array',
    def: 'A local array whose size is computed at run time (`uint8_t buf[n];`). Its stack use depends on data, so it is avoided or banned in firmware.',
  },
  {
    term: 'Reentrant',
    def: 'Safe to be entered again before a previous call has finished, for example from an interrupt or a second task. Functions using static buffers or unguarded hardware are not.',
  },
  {
    term: 'State machine',
    def: 'A model of behaviour as a finite set of states, with transitions triggered by events. In firmware: an enum, a step function and no blocking.',
  },
  {
    term: 'Event',
    def: 'Something that happened and is delivered to a [[State machine]]: a byte received, a timer expired, a command parsed.',
  },
  {
    term: 'Transition',
    def: 'The rule "in state S, on event E (if the guard holds), perform the action and go to state T".',
  },
  {
    term: 'Guard',
    def: 'A condition that must be true for a [[Transition]] to be taken, such as "this is the third wrong PIN".',
  },
  {
    term: 'Extended state',
    def: 'Variables that accompany a [[State machine]] to hold quantities (a counter, a deadline) that would otherwise multiply the number of states.',
  },
  {
    term: 'Table-driven',
    def: 'Implementing logic as a lookup in a constant table (for a state machine: next state indexed by current state and event) instead of as branching code.',
  },
  {
    term: 'Hierarchical state machine',
    def: 'A state machine whose states can contain sub-states; events not handled by a sub-state are handled by its parent. Also called a statechart.',
  },
  {
    term: 'Non-blocking',
    def: 'Returning promptly whether or not the awaited thing has happened, leaving the caller free to do other work and ask again later.',
  },
  {
    term: 'Superloop',
    def: "The bare-metal main loop that calls each activity's non-blocking poll function in turn, for ever, with interrupts handling urgent capture.",
  },
  {
    term: 'Debounce',
    def: 'Filtering the rapid on/off chatter of a mechanical contact so that one physical press is reported as one event.',
  },
  {
    term: 'HAL',
    def: 'Hardware abstraction layer: an interface that hides chip-specific details behind functions expressed in terms the application needs.',
  },
  {
    term: 'BSP',
    def: 'Board support package: code and definitions describing one specific board, such as which pin drives the LED and which UART is the console.',
  },
  { term: 'Port', def: 'An implementation of a [[HAL]] (or an RTOS, or a library) for one particular target.' },
  {
    term: 'Link-time substitution',
    def: 'Selecting between implementations of the same functions by choosing which source file is linked into the image.',
  },
  {
    term: 'Fake',
    def: 'A working but simplified stand-in for a dependency, used in tests: for example a HAL whose UART is a memory buffer and whose clock is a variable.',
  },
  {
    term: 'Device driver',
    def: 'The module that owns a peripheral or an external chip and offers the rest of the firmware functions to initialise it, move data and report errors.',
  },
  {
    term: 'Polling',
    def: 'Repeatedly reading a status flag to find out whether something has happened, as opposed to being told by an interrupt.',
  },
  {
    term: 'DMA',
    def: 'Direct memory access: hardware that moves data between a peripheral and RAM without the CPU handling each byte.',
  },
  { term: 'Timeout', def: 'A bound on how long code will wait for an event before giving up and reporting an error.' },
  {
    term: 'Assertion',
    def: 'A check of a condition that must hold if the program is correct. Failure indicates a bug and stops execution. Not for validating outside input.',
  },
  {
    term: 'Translation unit',
    def: 'One `.c` file after preprocessing, with all its headers included: the unit the compiler turns into one object file.',
  },
  {
    term: 'Object file',
    def: 'The output of compiling one [[Translation unit]]: machine code and data in sections, a symbol table and relocation records, not yet placed at final addresses.',
  },
  {
    term: 'Symbol',
    def: 'A named address in an object file or image: a function or a variable. Symbols are what the linker matches across files.',
  },
  {
    term: 'Linkage',
    def: 'Whether a name is visible to other object files. External linkage (the default for functions and file-scope variables) is; internal linkage (`static`) is not.',
  },
  {
    term: 'Relocation',
    def: 'A record telling the linker to patch an address into code or data once it has decided where the referenced [[Symbol]] goes.',
  },
  {
    term: 'ELF',
    def: 'Executable and Linkable Format: the file format of object files and linked firmware images produced by GCC and Clang toolchains.',
  },
  {
    term: 'Section',
    def: 'A named block of an object file or image with common properties: `.text` (code), `.rodata` (constants), `.data` (initialised variables), `.bss` (zeroed variables).',
  },
  {
    term: '.bss',
    def: 'The section for variables that start as zero. It occupies RAM but no space in the image; start-up code clears it.',
  },
  {
    term: '.data',
    def: 'The section for variables with non-zero initial values. It runs in RAM; its initial contents are stored in flash and copied by start-up code.',
  },
  {
    term: 'Linker script',
    def: "The file that tells the linker which memory regions exist and which sections go where. TI's linker calls its equivalent a linker command file.",
  },
  {
    term: 'Map file',
    def: 'A report written by the linker listing where every section of every object file was placed, and the address of every global symbol.',
  },
  {
    term: 'LMA and VMA',
    def: 'Load memory address (where a section is stored in the image) and virtual memory address (where it is used at run time). They differ for [[.data]].',
  },
  {
    term: 'Startup code',
    def: 'The code that runs from reset to `main`: sets up the stack, copies `.data`, zeroes `.bss`, and performs early system initialisation.',
  },
  {
    term: 'Cross-compiler',
    def: 'A compiler that runs on one kind of machine (the host) and produces code for another (the target).',
  },
  {
    term: 'Target triplet',
    def: 'The name identifying what a toolchain builds for, such as `arm-none-eabi` or `riscv32-esp-elf`, used as a prefix on its tools.',
  },
  {
    term: 'newlib',
    def: 'A C standard library for bare-metal systems, shipped with the GNU Arm Embedded toolchain. newlib-nano is its size-reduced variant; picolibc is a related small library.',
  },
  {
    term: 'Retargeting',
    def: 'Providing the low-level functions (such as `_write`) through which a C library reaches your hardware, so that `printf` output goes to a UART.',
  },
  {
    term: 'Undefined behaviour',
    def: 'Operations for which the C standard imposes no requirements, such as out-of-bounds access or signed overflow. The compiler may assume they never happen.',
  },
  {
    term: 'Static analysis',
    def: 'Examining source code for defects without running it, from compiler warnings to path-sensitive analysers.',
  },
  {
    term: 'Sanitizer',
    def: 'Compiler-inserted run-time checks: AddressSanitizer for invalid memory accesses, UndefinedBehaviorSanitizer for undefined operations. Used on host builds.',
  },
  {
    term: 'Reproducible build',
    def: 'A build that yields a bit-for-bit identical image from the same source, regardless of machine or time.',
  },
  {
    term: 'Unit test',
    def: 'An automated check of one module in isolation, run on the host, with chosen inputs and expected results.',
  },
  {
    term: 'Regression test',
    def: 'A test written to reproduce a specific bug and kept so that the bug cannot return unnoticed.',
  },
  {
    term: 'Hardware-in-the-loop',
    def: 'Testing the real firmware on the real board with a rig that drives its inputs and checks its outputs automatically.',
  },
  {
    term: 'Boundary value',
    def: 'An input at or next to a limit (the maximum length, one more than it, zero). Where off-by-one errors are found.',
  },
];

export const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: 'Link fails with "undefined reference to `some_function`"',
    area: 'Build',
    causes:
      'The file that defines the function is not compiled or not linked; the name is misspelled or the function is `static`; a library is missing or listed before the objects that use it; a C function is called from C++ without `extern "C"`; on bare metal, a C library stub such as `_write` or `_sbrk` has not been provided.',
    fix: "Run `nm` on the object you expect to contain it and look for a `T` entry with exactly that name. Check the build system's source list. Put libraries after the objects on the link line. For libc stubs, implement them or use the SDK's.",
  },
  {
    symptom: 'Link fails with "multiple definition of `x`"',
    area: 'Build',
    causes:
      'A variable or non-inline function is *defined* in a header that several `.c` files include; or two source files define the same global name. GCC 10 and later (default `-fno-common`) reports cases older compilers merged silently.',
    fix: 'Keep `extern` declarations in the header and one definition in one `.c` file. Make file-private names `static`.',
  },
  {
    symptom: 'Link fails with "region `RAM` (or `FLASH`) overflowed by N bytes"',
    area: 'Build',
    causes:
      'The sections assigned to a memory region are larger than the region in the linker script: too much code, large `static` arrays, a big C library function such as float `printf`, or the wrong linker script for the part.',
    fix: 'Read the map file to see which objects contribute most; `nm --size-sort -S` on the ELF from a build with a temporarily enlarged region. Shrink buffers, use `-Os` and `-ffunction-sections -fdata-sections` with `-Wl,--gc-sections`, choose newlib-nano, and confirm the script matches the chip.',
  },
  {
    symptom: 'Global variables with initial values contain garbage; zero-initialised and `const` data are fine',
    area: 'Startup',
    causes:
      'The start-up code is not copying `.data` from flash to RAM: wrong or missing copy loop, linker-script symbols that do not match the startup file, `.data` without a load address in flash, or `main` reached by a path that skips the reset handler.',
    fix: 'Compare the symbol names used by the startup file with those the linker script defines. In the map file check that `.data` has a load address inside flash. Break at the reset handler in a debugger and step through the copy.',
  },
  {
    symptom: 'A global or static variable changes although no code writes it',
    area: 'Memory',
    causes:
      "Stack overflow into `.bss`/`.data`; a buffer overrun in the variable's neighbour; a stray pointer; an interrupt handler with a large frame arriving at the deepest point of the main code.",
    fix: 'Find the neighbours in the map file. Set a data watchpoint on the variable. Check `.su` files and the stack high-water mark. Reproduce the suspect logic on the host under ASan.',
  },
  {
    symptom: 'Crash or jump to a strange address when a function returns',
    area: 'Memory',
    causes:
      'The saved return address on the stack was overwritten: a local array written past its end, or the stack colliding with other data. May also be a deliberately crafted input: this is how stack-smashing attacks work.',
    fix: "Inspect the function's local buffers and every length used to write them. Build the host tests with sanitizers. Enable `-fstack-protector-strong` to detect overwritten frames.",
  },
  {
    symptom: 'Works in the debug build, fails in the release build',
    area: 'Build',
    causes:
      'Undefined behaviour or a missing `volatile` that the unoptimised build tolerated: a flag shared with an ISR, an uninitialised variable, signed overflow, an out-of-bounds access, a timing loop that the optimiser shortened. Less often: timing margins that only the faster code violates.',
    fix: 'Do not "fix" it by lowering optimisation. Build with `-Wall -Wextra`, run host tests under UBSan and ASan, review every variable shared with interrupts, and replace counted delay loops with timer-based waits.',
  },
  {
    symptom: 'The firmware hangs; the debugger shows the PC in a `while (!(STATUS & FLAG))` loop',
    area: 'Drivers',
    causes:
      'The awaited hardware event never happens: peripheral clock not enabled, device missing or not acknowledging, wrong pin function, a flag that must be cleared first, or a bus left in a stuck state by an earlier error.',
    fix: 'Give every wait a timeout and return an error. Then find out why the event is missing: check the clock-enable and pin configuration, and look at the bus with a logic analyser.',
  },
  {
    symptom: 'Characters missing from transmitted text (`HLO` instead of `HELLO`)',
    area: 'Drivers',
    causes:
      'The transmit routine writes the data register without waiting for the transmitter-ready flag, or a transmit buffer overflows and drops bytes.',
    fix: 'Poll the ready flag before each write (with a bound), or use an interrupt-driven TX FIFO sized for the longest burst and count drops.',
  },
  {
    symptom: 'Received commands are occasionally truncated or merged, mostly when the device is busy',
    area: 'Buffers',
    causes:
      'Receiver overrun because the UART is polled too slowly; or the RX ring buffer is too small for the longest time the main loop is away; or the full/empty logic of the buffer is wrong at the wrap.',
    fix: 'Receive in an interrupt into a ring buffer. Size it from byte rate × worst-case loop time. Expose overrun and drop counters. Unit-test the buffer across many wraps.',
  },
  {
    symptom: 'Button presses or short events are sometimes missed',
    area: 'Superloop',
    causes:
      'One step of the main loop blocks (a delay, a slow peripheral operation, a long `printf`), so inputs are not sampled during that time.',
    fix: 'Measure the worst-case loop time by toggling a pin each pass. Make every step non-blocking with a state machine; capture short events with an interrupt or a hardware latch.',
  },
  {
    symptom: 'A timeout fires immediately, or never, after weeks of uptime',
    area: 'Timing',
    causes:
      'Comparing wrapping tick counters with `now >= deadline`, which fails when the counter or the deadline wraps (about 49.7 days for 32-bit milliseconds).',
    fix: 'Compare elapsed time with a wrapped subtraction: `(int32_t)(now - deadline) >= 0`, or `(now - start) >= duration` in unsigned arithmetic. Test it on the host with a fake clock set just before the wrap.',
  },
  {
    symptom: '`printf` prints nothing on a bare-metal target, although it links',
    area: 'Toolchain',
    causes:
      "The C library's output stub is not connected to hardware: linked with `nosys` stubs, `_write` not implemented or with the wrong signature, UART not initialised before first use, or output buffered and never flushed.",
    fix: 'Implement the retarget function for the library in use and check it is the one linked (`nm` the ELF). Initialise the UART first. End lines with `\\n` or call `fflush(stdout)`, or disable buffering with `setvbuf`.',
  },
  {
    symptom: 'Image size jumps by many kilobytes after adding one `printf` with `%f`',
    area: 'Toolchain',
    causes:
      'Floating-point formatting pulls in a large part of the C library and, on cores without an FPU, software floating-point routines.',
    fix: 'Print scaled integers instead (`%d.%03d`). Use newlib-nano without float formatting, or a small formatted-print implementation. Confirm with the map file.',
  },
  {
    symptom: "A teammate's build of the same commit produces a different binary",
    area: 'Reproducibility',
    causes:
      'Different compiler, C library or SDK versions; build timestamps or absolute paths embedded in the image; source file order taken from an unsorted directory listing.',
    fix: 'Build in a pinned container or other locked environment. Remove `__DATE__`/`__TIME__` or set `SOURCE_DATE_EPOCH`; add `-ffile-prefix-map`; sort source lists. Compare map files to locate the difference.',
  },
  {
    symptom: 'A unit test passes on the host but the same code misbehaves on the target',
    area: 'Testing',
    causes:
      'A difference the host hides: `int` or pointer size assumptions, unaligned access (tolerated on x86, faulting on Cortex-M0+), endianness assumptions in a wire format, timing, stack size, or a bug in the HAL port, which host tests do not execute.',
    fix: 'Use fixed-width types and `memcpy` for unaligned data. Build host tests with `-m32` where possible. Run a subset of tests on the target, and test the port with a loopback or hardware-in-the-loop rig.',
  },
];

export const refs: Reference[] = [
  {
    org: 'GNU',
    title: 'GNU ld manual',
    url: 'https://sourceware.org/binutils/docs/ld/',
    note: 'Linker options, linker scripts, map files.',
  },
  {
    org: 'GNU',
    title: 'GNU Binutils manual',
    url: 'https://sourceware.org/binutils/docs/binutils/',
    note: 'nm, objdump, size, readelf, objcopy, addr2line.',
  },
  {
    org: 'GNU',
    title: 'GCC manual: option summary',
    url: 'https://gcc.gnu.org/onlinedocs/gcc/Option-Summary.html',
    note: 'Warnings, optimisation, -fstack-usage, -fanalyzer, -fsanitize.',
  },
  {
    org: 'GNU',
    title: 'GCC manual: Instrumentation options (sanitizers)',
    url: 'https://gcc.gnu.org/onlinedocs/gcc/Instrumentation-Options.html',
  },
  {
    org: 'GNU',
    title: 'GCC manual: Static analyzer options',
    url: 'https://gcc.gnu.org/onlinedocs/gcc/Static-Analyzer-Options.html',
  },
  { org: 'GNU', title: 'GNU Make manual', url: 'https://www.gnu.org/software/make/manual/make.html' },
  {
    org: 'Sourceware',
    title: 'newlib C library documentation',
    url: 'https://sourceware.org/newlib/',
    note: 'Including the system-call stubs to retarget.',
  },
  { org: 'picolibc', title: 'picolibc: C library for embedded systems', url: 'https://github.com/picolibc/picolibc' },
  { org: 'Kitware', title: 'CMake documentation', url: 'https://cmake.org/cmake/help/latest/' },
  {
    org: 'Espressif',
    title: 'ESP-IDF Programming Guide: Build System',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/build-system.html',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF Programming Guide: Unit Testing',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/unit-tests.html',
  },
  {
    org: 'Analog Devices',
    title: 'MSDK (Maxim Microcontrollers SDK) repository',
    url: 'https://github.com/analogdevicesinc/msdk',
    note: 'Makefile-based build, startup files and linker scripts for MAX78000.',
  },
  {
    org: 'Texas Instruments',
    title: 'MSPM0 SDK repository',
    url: 'https://github.com/TexasInstruments/mspm0-sdk',
    note: 'DriverLib, linker command files and examples for MSPM0L2228.',
  },
  {
    org: 'FreeRTOS',
    title: 'FreeRTOS kernel documentation',
    url: 'https://www.freertos.org/Documentation/00-Overview',
    note: 'Stack high-water marks and overflow checking.',
  },
  {
    org: 'SEI',
    title: 'SEI CERT C Coding Standard',
    url: 'https://wiki.sei.cmu.edu/confluence/display/c/SEI+CERT+C+Coding+Standard',
    note: 'Freely available secure-coding rules for C.',
  },
  {
    org: 'MISRA',
    title: 'MISRA C guidelines',
    url: 'https://misra.org.uk/',
    note: 'Context only: the guideline documents are purchased from MISRA and are not reproduced in this course.',
  },
  {
    org: 'Reproducible Builds',
    title: 'Reproducible Builds documentation',
    url: 'https://reproducible-builds.org/docs/',
  },
  {
    org: 'MITRE',
    title: 'eCTF 2025 insecure example design',
    url: 'https://github.com/mitre-cyber-academy/2025-ectf-insecure-example',
    note: 'Dockerised arm-none-eabi-gcc build against a pinned MSDK tag.',
  },
  {
    org: 'MITRE',
    title: 'eCTF 2026 insecure example design',
    url: 'https://github.com/ectfmitre/2026-ectf-insecure-example',
    note: 'Dockerised TI Arm Clang build against a pinned MSPM0 SDK.',
  },
];
