// Security implications of fundamentals lessons.
//
// Each entry adds one "Security implication" callout to an existing lesson and points at the lesson that
// teaches the defence. Entries exist only where the connection is technically direct. Lessons with no
// entry (most of Electronics, for example) have no security angle worth forcing, and that is deliberate.
//
// { lessonId: { md: 'the implication', see: ['lesson ids that teach it properly'] } }

import type { Implication } from '../../core/types.ts';

const implications: Record<string, Implication> = {
  // ---- Foundations ----
  'fnd-toolchains': {
    md: `The compiler, linker and SDK decide what bytes end up in the device, so they are part of what you must trust. A build that fetches "the latest" toolchain or library can change without anyone on the team changing a line. Record exact versions, and check what you download against a published hash or signature.`,
    see: ['def-d-dependencies', 'def-d-release-integrity'],
  },

  // ---- Electronics ----
  'elec-power': {
    md: `A processor only executes correctly while its supply stays inside the limits in the datasheet. Fault injection exploits exactly that: a deliberate, very short disturbance on the supply can make the core skip or corrupt an instruction. The brown-out detector and decoupling you design for reliability are also the first, partial, layer of defence.`,
    see: ['sec-b-fault-injection'],
  },

  // ---- Microcontroller architecture ----
  'mcu-mmio': {
    md: `Memory-mapped I/O means a peripheral is controlled by ordinary writes to an address. Unless a memory protection unit or a privilege level forbids it, any code running on the chip can therefore reconfigure any peripheral: re-enable a debug port, redirect a UART, or unlock flash for writing. One flaw anywhere in the firmware reaches every register.`,
    see: ['sec-a-debug-memory-protection', 'def-b-rtos-isolation'],
  },
  'mcu-interrupts': {
    md: `The vector table is a list of addresses the processor jumps to without question. If it lives in writable memory, or the register that relocates it can be changed, then whoever can write there chooses what runs on the next interrupt. Keep the table in write-protected memory, and treat data arriving in an interrupt handler as untrusted input like any other.`,
    see: ['sec-b-memory-safety', 'sec-a-debug-memory-protection'],
  },
  'mcu-dma-adc': {
    md: `A DMA controller copies data into memory without the processor looking at it, to whatever address and for whatever length it was configured with. If either value is derived from received data and not bounded, the hardware performs the buffer overflow for you, and no software bounds check ever runs.`,
    see: ['sec-b-memory-safety', 'sec-b-integer-overflow'],
  },
  'mcu-stack-heap-endian': {
    md: `The stack holds local buffers and saved return addresses next to each other. A write that runs past the end of a local buffer can therefore change where the function returns to. The stack layout you learned here is the reason an unchecked length is a control-flow problem and not only a data problem.`,
    see: ['sec-b-memory-safety', 'fw-stack'],
  },
  'mcu-gpio-arch': {
    md: `Many chips sample a few "strapping" pins at reset to choose the boot mode, for example whether to start the ROM serial loader. Anyone who can reach those pins on the board can make that choice. Find them in the datasheet, and decide whether the mode they select must be disabled in production.`,
    see: ['def-a-board-surface', 'sec-b-boot-update-debug'],
  },

  // ---- Embedded C ----
  'ec-pointers': {
    md: `C does not check that a pointer refers to memory you are allowed to use. A pointer or an index that an outside party can influence becomes a way to read or write memory the programmer never intended. Most serious firmware vulnerabilities reduce to this one property of the language.`,
    see: ['sec-b-memory-safety', 'ec-defensive-c'],
  },
  'ec-pointer-arithmetic': {
    md: `\`p + n\` is computed without reference to the size of the object \`p\` points into. When \`n\` comes from a received length or offset field, a missing or wrong bounds check turns the arithmetic into an out-of-bounds access. Validate the value against the real object size before it is used, and write the check so that it cannot itself overflow.`,
    see: ['sec-b-integer-overflow', 'sec-b-memory-safety'],
  },
  'ec-volatile-const': {
    md: `\`const\` places data in flash and stops your own code from writing it; it does not hide the data. A \`const\` key is readable by anyone who can read the flash. Separately, compilers may remove a "useless" second check or a final clearing of a buffer; \`volatile\` is one of the tools used to keep such deliberately redundant operations in the binary.`,
    see: ['sec-a-key-management', 'sec-b-fault-injection'],
  },
  'ec-static-vs-dynamic': {
    md: `Dynamic allocation adds two failure classes that an attacker can sometimes trigger on purpose: exhaustion (requests sized by received data until the heap is empty) and use of memory after it was freed. Static allocation removes both, which is a security argument as well as a reliability one.`,
    see: ['sec-b-memory-safety', 'ec-defensive-c'],
  },
  'ec-interrupt-safe': {
    md: `A check followed by a use is only safe if nothing can change the value in between. If an interrupt, another task or a second message can modify shared state between the check and the use, the check proves nothing. This "time of check to time of use" gap is a recognised weakness class, and the cure is the same atomicity you learned here.`,
    see: ['rtos-races', 'sec-b-authentication'],
  },

  // ---- Protocols ----
  'proto-uart': {
    md: `UART has no notion of who is on the other end. Anything connected to the pins can listen and can transmit, so a serial console that accepts commands is an unauthenticated interface to the device. Decide for each UART what it may do in a production unit, and remove or protect the rest.`,
    see: ['dbg-uart-recon', 'def-c-wired-buses'],
  },
  'proto-i2c': {
    md: `Every device on an I2C bus sees every transfer, and any device can answer to any address. A sensor reading, or a key travelling to a secure chip, is visible to a probe on two wires. The bus also has no way to prove that a reply came from the part you addressed.`,
    see: ['def-c-wired-buses', 'def-a-board-surface'],
  },
  'proto-spi': {
    md: `Firmware is often stored in an external SPI flash chip. The four signals you learned here are all that is needed to read that chip, or to rewrite it, with the main processor held in reset. Whether that matters depends on whether the contents are encrypted and verified at boot.`,
    see: ['dbg-extraction', 'sec-a-data-at-rest', 'sec-a-secure-boot'],
  },
  'proto-framing': {
    md: `A length field is a claim made by the sender. A receiver that copies "length" bytes without comparing it against its own buffer has handed control of the copy to whoever built the frame. Parsers of framed data are where most remotely reachable memory-safety defects live.`,
    see: ['sec-b-integer-overflow', 'fw-buffers'],
  },
  'proto-arbitration': {
    md: `CAN arbitration always lets the lowest identifier win, and the bus has no record of which node sent a frame. A node that keeps sending a high-priority identifier can starve the others, and any node can transmit an identifier that "belongs" to another. The protocol was designed for cooperative nodes and provides no defence by itself.`,
    see: ['def-c-wired-buses'],
  },

  // ---- Real-time systems ----
  'rtos-freertos-arch': {
    md: `In its usual configuration an RTOS runs every task and the kernel in one address space at one privilege level. Task boundaries organise the code; they do not contain a fault. A memory-safety defect in the least important task can read the keys used by the most important one, unless the port uses the memory protection unit to separate them.`,
    see: ['def-b-rtos-isolation'],
  },
  'rtos-races': {
    md: `A race condition is a reliability defect until someone can influence the timing. Then it becomes a way to get past a check: state is validated, changed by another context, and then used. Security-relevant decisions such as "is this session authenticated" need the same protection as any other shared data.`,
    see: ['sec-b-authentication', 'def-b-kernel-privesc'],
  },
  'rtos-queues-sems': {
    md: `If tasks are given different privileges, a queue between them is a trust boundary. The receiving task must validate what arrives exactly as it would validate a frame from the outside, otherwise a compromised low-privilege task can drive the high-privilege one through its message interface.`,
    see: ['def-b-rtos-isolation'],
  },

  // ---- Hardware debugging ----
  'dbg-logic-analyser': {
    md: `Everything you can capture and decode on your own board, someone else can capture on a unit they bought. Anything that crosses a board-level bus in the clear should be assumed known to an attacker with physical access, including keys and credentials exchanged between chips.`,
    see: ['def-c-wired-buses', 'def-a-board-surface'],
  },
  'dbg-jtag-swd': {
    md: `A debug port gives full control of the processor: halt it, read and write all memory, read flash, change registers. That is its purpose. An open debug port on a shipped product therefore bypasses every protection implemented in firmware, which is why locking it is a production step and not an afterthought.`,
    see: ['sec-a-debug-memory-protection', 'sec-b-boot-update-debug'],
  },
  'dbg-gdb': {
    md: `With a debugger attached, any check in the program can be stepped over and any variable changed. Software cannot defend itself against a debugger that is allowed to connect; only the chip's debug-access controls can.`,
    see: ['sec-a-debug-memory-protection'],
  },
  'dbg-formats-elf': {
    md: `An ELF file carries symbol names, and a release image still carries every string literal: log messages, command names, file paths. These are the first things an analyst reads, and they explain the firmware quickly. Strip symbols from shipped images and review what the remaining strings give away.`,
    see: ['dbg-static-analysis'],
  },

  // ---- Firmware engineering ----
  'fw-buffers': {
    md: `Every buffer in this lesson has a fixed capacity and is filled from a source you do not control. The bounds discipline that keeps a FIFO correct is the same discipline that prevents a memory-corruption vulnerability; the difference is only whether the oversized input arrives by accident or on purpose.`,
    see: ['sec-b-memory-safety'],
  },
  'fw-stack': {
    md: `A stack that overflows silently overwrites whatever is below it. If input can influence recursion depth or the size of a stack allocation, an outside party can cause that overwrite deliberately. A guard region enforced by the memory protection unit turns silent corruption into a fault you can detect.`,
    see: ['def-b-rtos-isolation', 'sec-b-memory-safety'],
  },
  'fw-drivers': {
    md: `A driver sits between the firmware and something outside it. Values read from a device (a length, a status, an identifier) are input, and a replaced or faulty peripheral can supply any value. Drivers also run with the highest privilege on systems that have privilege levels, so a defect here costs more than one elsewhere.`,
    see: ['def-b-kernel-privesc', 'def-a-board-surface'],
  },
  'fw-build': {
    md: `Build options change the security properties of identical source code. Stack protection, warnings treated as errors, and stripping of debug information are all decided in the build. The map and listing files you learned to read are how you confirm that a protection is really present in the image.`,
    see: ['def-d-release-integrity'],
  },
  'fw-testing': {
    md: `Functional tests show that correct input works. Security depends on what happens with incorrect input, so every check in the firmware needs a test that supplies bad data and passes only when the data is rejected. Host builds also allow sanitizers and fuzzing, which find memory errors that never show up on the target.`,
    see: ['def-d-release-integrity', 'sec-b-memory-safety'],
  },

  // ---- ESP32 ----
  'esp-l-uart': {
    md: `The same UART that carries your log output also carries the ROM serial loader on a development board. On a product, decide what the console prints (never secrets), whether it accepts input at all, and whether the download mode must be restricted. Espressif documents the relevant settings under its security features.`,
    see: ['dbg-uart-recon', 'sec-b-boot-update-debug'],
  },
};

export default implications;
