// Firmware engineering: glossary, troubleshooting and references.

import type { GlossaryTerm, Reference, TroubleshootingEntry } from '../../core/types.ts';

export const glossary: GlossaryTerm[] = [
  {
    term: 'Ring buffer',
    def: 'A fixed-size array that you use as a FIFO. It has a write index (head) and a read index (tail), and both wrap around when they reach the end. The data never moves. Only the indices advance. Also called a circular buffer.',
  },
  {
    term: 'FIFO',
    def: 'First in, first out: a queue that gives items back in the order they were stored. In firmware it is usually a [[Ring buffer]], or a small hardware queue inside a peripheral.',
  },
  {
    term: 'SPSC',
    def: 'Single-producer/single-consumer. A queue discipline in which exactly one context writes and exactly one reads. Because each index then has only one writer, a ring buffer needs no lock on a single-core MCU.',
  },
  {
    term: 'Overrun',
    def: 'Received data is lost because a new byte arrived before the previous one was taken out of the receiver. Most UARTs report it with a status flag.',
  },
  {
    term: 'Overflow policy',
    def: 'What a full buffer does with new data. It can drop the newest, overwrite the oldest, or tell the sender to stop ([[Flow control]]). This is a design decision, so make it explicit and count how often it happens.',
  },
  {
    term: 'Flow control',
    def: 'A way for a receiver to pause a sender. It can be done with hardware lines (RTS/CTS), in-band characters (XON/XOFF), or protocol-level acknowledgements.',
  },
  {
    term: 'Framing',
    def: 'Marking where a message starts and ends inside a byte stream. You can do it with a delimiter, a length field, a start marker, or a combination of these.',
  },
  {
    term: 'Byte stuffing',
    def: 'Escaping any payload byte that equals a framing delimiter, so that the delimiter can never appear inside a frame.',
  },
  {
    term: 'Zero-copy',
    def: 'Passing a pointer and a length to data that stays where it was received, instead of copying it from buffer to buffer. It saves time and RAM, and in exchange you need rules about who owns the data.',
  },
  {
    term: 'Stack frame',
    def: 'The block of stack memory that one function call uses. It holds the return address, saved registers, local variables and padding.',
  },
  {
    term: 'Stack overflow',
    def: 'The stack grows beyond the memory reserved for it. On an MCU without a guard, it silently overwrites the data next to it.',
  },
  {
    term: 'High-water mark',
    def: 'The greatest stack depth observed so far. It is usually reported the other way round, as the minimum free stack. You measure it by [[Stack painting]].',
  },
  {
    term: 'Stack painting',
    def: 'A way to measure peak stack use. You fill the unused stack with a known pattern at start-up, and later count how much of the pattern survives.',
  },
  {
    term: '.su file',
    def: 'A file of per-function stack-frame sizes that GCC writes when you compile with `-fstack-usage`. It has one line per function, with a `static`, `dynamic` or `dynamic,bounded` qualifier.',
  },
  {
    term: 'Variable-length array',
    def: 'A local array whose size is computed at run time (`uint8_t buf[n];`). Its stack use depends on data, which is why firmware avoids or bans it.',
  },
  {
    term: 'Reentrant',
    def: 'Safe to enter again before a previous call has finished, for example from an interrupt or a second task. A function that uses static buffers or unguarded hardware is not reentrant.',
  },
  {
    term: 'State machine',
    def: 'A model of behaviour as a finite set of states, with transitions that events trigger. In firmware it comes down to an enum, a step function and no blocking.',
  },
  {
    term: 'Event',
    def: 'Something that happened and is delivered to a [[State machine]]. Examples: a byte was received, a timer expired, a command was parsed.',
  },
  {
    term: 'Transition',
    def: 'A rule of the form "in state S, on event E (if the guard holds), perform the action and go to state T".',
  },
  {
    term: 'Guard',
    def: 'A condition that has to be true before a [[Transition]] is taken, such as "this is the third wrong PIN".',
  },
  {
    term: 'Extended state',
    def: 'Variables that sit alongside a [[State machine]] and hold quantities such as a counter or a deadline. Without them, each value would need its own state and the number of states would multiply.',
  },
  {
    term: 'Table-driven',
    def: 'Writing logic as a lookup in a constant table instead of as branching code. For a state machine, the table gives the next state, indexed by the current state and the event.',
  },
  {
    term: 'Hierarchical state machine',
    def: 'A state machine whose states can contain sub-states. If a sub-state does not handle an event, its parent handles it. Also called a statechart.',
  },
  {
    term: 'Non-blocking',
    def: 'Returning promptly whether or not the thing you are waiting for has happened. The caller is then free to do other work and ask again later.',
  },
  {
    term: 'Superloop',
    def: "The bare-metal main loop. It calls each activity's non-blocking poll function in turn, for ever, while interrupts handle anything that has to be captured urgently.",
  },
  {
    term: 'Debounce',
    def: 'A mechanical contact chatters rapidly on and off when it closes. Debouncing filters that chatter so that one physical press is reported as one event.',
  },
  {
    term: 'HAL',
    def: 'Hardware abstraction layer: an interface that hides chip-specific details behind functions written in the terms the application needs.',
  },
  {
    term: 'BSP',
    def: 'Board support package: the code and definitions that describe one specific board, such as which pin drives the LED and which UART is the console.',
  },
  { term: 'Port', def: 'An implementation of a [[HAL]] (or of an RTOS, or of a library) for one particular target.' },
  {
    term: 'Link-time substitution',
    def: 'Choosing between implementations of the same functions by choosing which source file you link into the image.',
  },
  {
    term: 'Fake',
    def: 'A stand-in for a dependency that works but is simplified, used in tests. For example, a HAL whose UART is a memory buffer and whose clock is a variable.',
  },
  {
    term: 'Device driver',
    def: 'The module that owns a peripheral or an external chip. It gives the rest of the firmware functions to initialise the device, move data and report errors.',
  },
  {
    term: 'Polling',
    def: 'Reading a status flag over and over to find out whether something has happened. The alternative is to be told by an interrupt.',
  },
  {
    term: 'DMA',
    def: 'Direct memory access: hardware that moves data between a peripheral and RAM, so the CPU does not have to handle each byte.',
  },
  {
    term: 'Timeout',
    def: 'A limit on how long code will wait for an event. When the limit is reached, the code gives up and reports an error.',
  },
  {
    term: 'Assertion',
    def: 'A check of a condition that must hold if the program is correct. If it fails, there is a bug, and execution stops. Do not use it to validate input from outside.',
  },
  {
    term: 'Translation unit',
    def: 'One `.c` file after preprocessing, with all its headers pasted in. It is the unit that the compiler turns into one object file.',
  },
  {
    term: 'Object file',
    def: 'What you get from compiling one [[Translation unit]]: machine code and data in sections, a symbol table and relocation records. Nothing in it has been placed at a final address yet.',
  },
  {
    term: 'Symbol',
    def: 'A named address in an object file or image, belonging to a function or a variable. Symbols are what the linker matches across files.',
  },
  {
    term: 'Linkage',
    def: 'Whether other object files can see a name. With external linkage (the default for functions and file-scope variables) they can. With internal linkage (`static`) they cannot.',
  },
  {
    term: 'Relocation',
    def: 'A record that tells the linker to patch an address into code or data, once it has decided where the [[Symbol]] being referred to will go.',
  },
  {
    term: 'ELF',
    def: 'Executable and Linkable Format: the file format that GCC and Clang toolchains use for object files and for linked firmware images.',
  },
  {
    term: 'Section',
    def: 'A named block of an object file or image whose contents share the same properties. The main ones are `.text` (code), `.rodata` (constants), `.data` (initialised variables) and `.bss` (zeroed variables).',
  },
  {
    term: '.bss',
    def: 'The section for variables that start as zero. It occupies RAM but takes no space in the image, and the start-up code clears it.',
  },
  {
    term: '.data',
    def: 'The section for variables with non-zero initial values. It runs in RAM. Its initial contents are stored in flash, and the start-up code copies them across.',
  },
  {
    term: 'Linker script',
    def: "The file that tells the linker which memory regions the chip has and which sections go in each. TI's linker has an equivalent, which it calls a linker command file.",
  },
  {
    term: 'Map file',
    def: 'A report that the linker writes. It lists where every section of every object file was placed, and the address of every global symbol.',
  },
  {
    term: 'LMA and VMA',
    def: 'The load memory address is where a section is stored in the image. The virtual memory address is where it is used at run time. The two differ for [[.data]].',
  },
  {
    term: 'Startup code',
    def: 'The code that runs from reset until `main`. It sets up the stack, copies `.data`, zeroes `.bss`, and performs early system initialisation.',
  },
  {
    term: 'Cross-compiler',
    def: 'A compiler that runs on one kind of machine (the host) and produces code for a different one (the target).',
  },
  {
    term: 'Target triplet',
    def: 'The name that says what a toolchain builds for, such as `arm-none-eabi` or `riscv32-esp-elf`. You see it as a prefix on the names of its tools.',
  },
  {
    term: 'newlib',
    def: 'A C standard library for bare-metal systems, shipped with the GNU Arm Embedded toolchain. newlib-nano is its size-reduced variant, and picolibc is a related small library.',
  },
  {
    term: 'Retargeting',
    def: 'Providing the low-level functions (such as `_write`) that a C library uses to reach your hardware. It is how `printf` output ends up on a UART.',
  },
  {
    term: 'Undefined behaviour',
    def: 'Operations on which the C standard places no requirements, such as out-of-bounds access or signed overflow. The compiler is allowed to assume they never happen.',
  },
  {
    term: 'Static analysis',
    def: 'Examining source code for defects without running it. It ranges from compiler warnings to path-sensitive analysers.',
  },
  {
    term: 'Sanitizer',
    def: 'Run-time checks that the compiler inserts into your program. AddressSanitizer catches invalid memory accesses, and UndefinedBehaviorSanitizer catches undefined operations. You use them on host builds.',
  },
  {
    term: 'Reproducible build',
    def: 'A build that gives a bit-for-bit identical image from the same source, whatever machine it runs on and whenever it runs.',
  },
  {
    term: 'Unit test',
    def: 'An automated check of one module on its own. It runs on the host, with inputs you choose and results you expect.',
  },
  {
    term: 'Regression test',
    def: 'A test written to reproduce one specific bug, and then kept so that the bug cannot come back unnoticed.',
  },
  {
    term: 'Hardware-in-the-loop',
    def: 'Testing the real firmware on the real board, using a rig that drives its inputs and checks its outputs automatically.',
  },
  {
    term: 'Boundary value',
    def: 'An input at a limit or right next to one (the maximum length, one more than it, zero). This is where off-by-one errors are found.',
  },
];

export const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: 'Link fails with "undefined reference to `some_function`"',
    area: 'Build',
    causes:
      'The linker cannot find a definition. The possible reasons: the file that defines the function is not compiled or not linked; the name is misspelled, or the function is `static`; a library is missing, or it is listed before the objects that use it; a C function is called from C++ without `extern "C"`; or, on bare metal, nobody has provided a C library stub such as `_write` or `_sbrk`.',
    fix: "Run `nm` on the object you expect to contain the function, and look for a `T` entry with exactly that name. Check the build system's source list. Put libraries after the objects on the link line. For libc stubs, implement them yourself or use the SDK's.",
  },
  {
    symptom: 'Link fails with "multiple definition of `x`"',
    area: 'Build',
    causes:
      'A variable or non-inline function is *defined* in a header that several `.c` files include, or two source files define the same global name. If the code used to link, note that GCC 10 and later (default `-fno-common`) reports cases that older compilers merged silently.',
    fix: 'Keep `extern` declarations in the header and put one definition in one `.c` file. Make names that are private to a file `static`.',
  },
  {
    symptom: 'Link fails with "region `RAM` (or `FLASH`) overflowed by N bytes"',
    area: 'Build',
    causes:
      'The sections assigned to a memory region add up to more than the size the linker script gives that region. The usual reasons are too much code, large `static` arrays, a big C library function such as float `printf`, or the wrong linker script for the part.',
    fix: 'Start by finding out what is using the space. Read the map file to see which objects contribute most, or run `nm --size-sort -S` on the ELF from a build with a temporarily enlarged region. Then shrink buffers, use `-Os` and `-ffunction-sections -fdata-sections` with `-Wl,--gc-sections`, choose newlib-nano, and confirm that the script matches the chip.',
  },
  {
    symptom: 'Global variables with initial values contain garbage; zero-initialised and `const` data are fine',
    area: 'Startup',
    causes:
      'This pattern means the start-up code is not copying `.data` from flash to RAM. The copy loop may be wrong or missing, the linker-script symbols may not match the ones the startup file uses, `.data` may have no load address in flash, or `main` may be reached by a path that skips the reset handler.',
    fix: 'Compare the symbol names the startup file uses with the ones the linker script defines. In the map file, check that `.data` has a load address inside flash. Then break at the reset handler in a debugger and step through the copy.',
  },
  {
    symptom: 'A global or static variable changes although no code writes it',
    area: 'Memory',
    causes:
      "Something is writing to it by accident. The candidates are a stack overflow into `.bss`/`.data`, a buffer overrun in the variable's neighbour, a stray pointer, or an interrupt handler with a large frame that arrives at the deepest point of the main code.",
    fix: 'Find the neighbours of the variable in the map file. Set a data watchpoint on it. Check the `.su` files and the stack high-water mark. Reproduce the suspect logic on the host under ASan.',
  },
  {
    symptom: 'Crash or jump to a strange address when a function returns',
    area: 'Memory',
    causes:
      'The saved return address on the stack was overwritten, so the function returned to the wrong place. Either a local array was written past its end, or the stack collided with other data. It may also be the result of a deliberately crafted input, because this is how stack-smashing attacks work.',
    fix: "Inspect the function's local buffers and every length used to write to them. Build the host tests with sanitizers. Enable `-fstack-protector-strong` to detect overwritten frames.",
  },
  {
    symptom: 'Works in the debug build, fails in the release build',
    area: 'Build',
    causes:
      'Most often the code has undefined behaviour or a missing `volatile` that the unoptimised build tolerated: a flag shared with an ISR, an uninitialised variable, signed overflow, an out-of-bounds access, or a timing loop that the optimiser shortened. Less often, there are timing margins that only the faster code violates.',
    fix: 'Do not "fix" it by lowering the optimisation level. Build with `-Wall -Wextra`, run the host tests under UBSan and ASan, review every variable shared with interrupts, and replace counted delay loops with timer-based waits.',
  },
  {
    symptom: 'The firmware hangs; the debugger shows the PC in a `while (!(STATUS & FLAG))` loop',
    area: 'Drivers',
    causes:
      'The loop is waiting for a hardware event that never happens. The peripheral clock may not be enabled, the device may be missing or not acknowledging, the pin function may be wrong, a flag may need clearing first, or an earlier error may have left the bus stuck.',
    fix: 'First give every wait a timeout and return an error. Then find out why the event is missing: check the clock-enable and pin configuration, and look at the bus with a logic analyser.',
  },
  {
    symptom: 'Characters missing from transmitted text (`HLO` instead of `HELLO`)',
    area: 'Drivers',
    causes:
      'Either the transmit routine writes the data register without waiting for the transmitter-ready flag, or a transmit buffer overflows and drops bytes.',
    fix: 'Poll the ready flag before each write (with a bound). Or use an interrupt-driven TX FIFO sized for the longest burst, and count the drops.',
  },
  {
    symptom: 'Received commands are occasionally truncated or merged, mostly when the device is busy',
    area: 'Buffers',
    causes:
      'Bytes are being lost on the way in. The receiver may overrun because the UART is polled too slowly. The RX ring buffer may be too small for the longest time the main loop is away. Or the full/empty logic of the buffer may be wrong at the wrap.',
    fix: 'Receive in an interrupt, into a ring buffer. Size the buffer from byte rate × worst-case loop time. Expose overrun and drop counters so you can see losses. Unit-test the buffer across many wraps.',
  },
  {
    symptom: 'Button presses or short events are sometimes missed',
    area: 'Superloop',
    causes:
      'One step of the main loop blocks (a delay, a slow peripheral operation, a long `printf`), and the inputs are not sampled while it does.',
    fix: 'Measure the worst-case loop time by toggling a pin on each pass. Make every step non-blocking with a state machine, and capture short events with an interrupt or a hardware latch.',
  },
  {
    symptom: 'A timeout fires immediately, or never, after weeks of uptime',
    area: 'Timing',
    causes:
      'The code compares wrapping tick counters with `now >= deadline`. That comparison fails when the counter or the deadline wraps, which happens after about 49.7 days for 32-bit milliseconds.',
    fix: 'Compare elapsed time with a wrapped subtraction: `(int32_t)(now - deadline) >= 0`, or `(now - start) >= duration` in unsigned arithmetic. Test it on the host with a fake clock set to a moment shortly before the wrap.',
  },
  {
    symptom: '`printf` prints nothing on a bare-metal target, although it links',
    area: 'Toolchain',
    causes:
      "The C library's output stub is not connected to your hardware. You may have linked with `nosys` stubs, `_write` may be missing or have the wrong signature, the UART may not be initialised before first use, or the output may be buffered and never flushed.",
    fix: 'Implement the retarget function for the library you are using, and check that yours is the one that got linked (`nm` the ELF). Initialise the UART first. End lines with `\\n` or call `fflush(stdout)`, or turn buffering off with `setvbuf`.',
  },
  {
    symptom: 'Image size jumps by many kilobytes after adding one `printf` with `%f`',
    area: 'Toolchain',
    causes:
      'Floating-point formatting pulls in a large part of the C library. On cores without an FPU it also pulls in software floating-point routines.',
    fix: 'Print scaled integers instead (`%d.%03d`). Or use newlib-nano without float formatting, or a small formatted-print implementation. Confirm the result with the map file.',
  },
  {
    symptom: "A teammate's build of the same commit produces a different binary",
    area: 'Reproducibility',
    causes:
      'Something outside the source differs between the two builds. It could be the compiler, C library or SDK version, a build timestamp or absolute path embedded in the image, or a source file order taken from an unsorted directory listing.',
    fix: 'Build in a pinned container or another locked environment. Remove `__DATE__`/`__TIME__` or set `SOURCE_DATE_EPOCH`, add `-ffile-prefix-map`, and sort the source lists. Compare the two map files to locate the difference.',
  },
  {
    symptom: 'A unit test passes on the host but the same code misbehaves on the target',
    area: 'Testing',
    causes:
      'The host is hiding a difference. It could be an assumption about `int` or pointer size, unaligned access (tolerated on x86, faulting on Cortex-M0+), an endianness assumption in a wire format, timing, stack size, or a bug in the HAL port, which host tests do not execute.',
    fix: 'Use fixed-width types, and `memcpy` for unaligned data. Build the host tests with `-m32` where possible. Run a subset of the tests on the target, and test the port with a loopback or a hardware-in-the-loop rig.',
  },
];

export const refs: Reference[] = [
  {
    org: 'GNU',
    title: 'GNU ld manual',
    url: 'https://sourceware.org/binutils/docs/ld/',
    note: 'Go here for linker options, linker scripts and map files.',
  },
  {
    org: 'GNU',
    title: 'GNU Binutils manual',
    url: 'https://sourceware.org/binutils/docs/binutils/',
    note: 'Documents the inspection tools used in this section: nm, objdump, size, readelf, objcopy and addr2line.',
  },
  {
    org: 'GNU',
    title: 'GCC manual: option summary',
    url: 'https://gcc.gnu.org/onlinedocs/gcc/Option-Summary.html',
    note: 'The starting point for looking up warnings, optimisation levels, -fstack-usage, -fanalyzer and -fsanitize.',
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
    note: 'It includes the list of system-call stubs that you retarget.',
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
    note: 'Where you find the Makefile-based build, the startup files and the linker scripts for the MAX78000.',
  },
  {
    org: 'Texas Instruments',
    title: 'MSPM0 SDK repository',
    url: 'https://github.com/TexasInstruments/mspm0-sdk',
    note: 'Where you find DriverLib, the linker command files and the examples for the MSPM0L2228.',
  },
  {
    org: 'FreeRTOS',
    title: 'FreeRTOS kernel documentation',
    url: 'https://www.freertos.org/Documentation/00-Overview',
    note: 'Read it for stack high-water marks and stack overflow checking.',
  },
  {
    org: 'SEI',
    title: 'SEI CERT C Coding Standard',
    url: 'https://wiki.sei.cmu.edu/confluence/display/c/SEI+CERT+C+Coding+Standard',
    note: 'Secure-coding rules for C that you can read for free.',
  },
  {
    org: 'MISRA',
    title: 'MISRA C guidelines',
    url: 'https://misra.org.uk/',
    note: 'Listed for context only. The guideline documents are purchased from MISRA, and this course does not reproduce them.',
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
    note: 'An example of a Dockerised arm-none-eabi-gcc build against a pinned MSDK tag.',
  },
  {
    org: 'MITRE',
    title: 'eCTF 2026 insecure example design',
    url: 'https://github.com/ectfmitre/2026-ectf-insecure-example',
    note: 'An example of a Dockerised TI Arm Clang build against a pinned MSPM0 SDK.',
  },
];
