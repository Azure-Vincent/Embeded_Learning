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
    md: `The compiler, linker and SDK decide which bytes end up in the device, so they're part of what you have to trust. Think about a build that fetches "the latest" toolchain or library: its output can change without anyone on your team changing a line. So record the exact versions you use, and check what you download against a published hash or signature.`,
    see: ['def-d-dependencies', 'def-d-release-integrity'],
  },

  // ---- Electronics ----
  'elec-power': {
    md: `A processor only executes correctly while its supply stays inside the limits given in the datasheet. An attack called **fault injection** exploits exactly that. The attacker deliberately disturbs the supply for a very short time, and that can make the core skip an instruction or corrupt one. You design the brown-out detector and the decoupling for reliability, and they also happen to be the first layer of defence here, though only a partial one.`,
    see: ['sec-b-fault-injection'],
  },

  // ---- Microcontroller architecture ----
  'mcu-mmio': {
    md: `With memory-mapped I/O, you control a peripheral by making ordinary writes to an address. Now think about who else can make those writes. Unless a memory protection unit or a privilege level forbids it, any code running on the chip can reconfigure any peripheral. It could re-enable a debug port, redirect a UART, or unlock flash for writing. So one flaw anywhere in the firmware reaches every register.`,
    see: ['sec-a-debug-memory-protection', 'def-b-rtos-isolation'],
  },
  'mcu-interrupts': {
    md: `The vector table is a list of addresses, and the processor jumps to them without question. Suppose the table lives in writable memory, or the register that relocates it can be changed. Then whoever can write there chooses what runs on the next interrupt. So keep the table in write-protected memory. And when data arrives in an interrupt handler, treat it as untrusted input, the same as any other input.`,
    see: ['sec-b-memory-safety', 'sec-a-debug-memory-protection'],
  },
  'mcu-dma-adc': {
    md: `A DMA controller copies data into memory without the processor looking at it. It writes to whatever address it was configured with, for whatever length it was configured with. If either of those values is derived from received data and you haven't bounded it, the hardware performs the buffer overflow for you. No software bounds check ever runs, because no software is involved in the copy.`,
    see: ['sec-b-memory-safety', 'sec-b-integer-overflow'],
  },
  'mcu-stack-heap-endian': {
    md: `The stack holds local buffers and saved return addresses right next to each other. So if a write runs past the end of a local buffer, it can change where the function returns to. That's why the stack layout you learned here matters for security: an unchecked length can corrupt data, and it can also change which code runs next.`,
    see: ['sec-b-memory-safety', 'fw-stack'],
  },
  'mcu-gpio-arch': {
    md: `Many chips sample a few **strapping pins** at reset to choose the boot mode, for example whether to start the ROM serial loader. Anyone who can reach those pins on the board can make that choice for the chip. Find the strapping pins in the datasheet, and decide whether the mode they select must be disabled in production.`,
    see: ['def-a-board-surface', 'sec-b-boot-update-debug'],
  },

  // ---- Embedded C ----
  'ec-pointers': {
    md: `C doesn't check that a pointer refers to memory you're allowed to use. So when an outside party can influence a pointer or an index, they get a way to read or write memory the programmer never meant them to touch. Most serious firmware vulnerabilities come down to this one property of the language.`,
    see: ['sec-b-memory-safety', 'ec-defensive-c'],
  },
  'ec-pointer-arithmetic': {
    md: `\`p + n\` is computed without any reference to the size of the object \`p\` points into. Now suppose \`n\` comes from a received length or offset field. If the bounds check is missing or wrong, the arithmetic becomes an out-of-bounds access. So validate the value against the real object size before you use it, and write the check so that it can't overflow itself.`,
    see: ['sec-b-integer-overflow', 'sec-b-memory-safety'],
  },
  'ec-volatile-const': {
    md: `\`const\` places data in flash and stops your own code from writing it. It doesn't hide the data. Anyone who can read the flash can read a \`const\` key.

There's a separate point about \`volatile\`. A compiler may remove a second check that looks "useless", or the final clearing of a buffer. Sometimes you put those redundant operations there on purpose, and \`volatile\` is one of the tools used to keep them in the binary.`,
    see: ['sec-a-key-management', 'sec-b-fault-injection'],
  },
  'ec-static-vs-dynamic': {
    md: `Dynamic allocation adds two classes of failure that an attacker can sometimes trigger on purpose. One is exhaustion, where requests sized by received data keep coming until the heap is empty. The other is using memory after it was freed. Static allocation removes both. So the case for static allocation is a security argument as well as a reliability one.`,
    see: ['sec-b-memory-safety', 'ec-defensive-c'],
  },
  'ec-interrupt-safe': {
    md: `When your code checks a value and then uses it, that's only safe if nothing can change the value in between. Suppose an interrupt, another task or a second message can modify shared state between the check and the use. Then the check proves nothing. This gap has a name, **time of check to time of use**, and it's a recognised weakness class. The cure is the same atomicity you learned here.`,
    see: ['rtos-races', 'sec-b-authentication'],
  },

  // ---- Protocols ----
  'proto-uart': {
    md: `UART has no notion of who is on the other end. Anything connected to the pins can listen, and anything connected can transmit. So a serial console that accepts commands is an unauthenticated interface to the device. For each UART, decide what it's allowed to do in a production unit, and remove or protect everything else.`,
    see: ['dbg-uart-recon', 'def-c-wired-buses'],
  },
  'proto-i2c': {
    md: `Every device on an I2C bus sees every transfer, and any device can answer to any address. That means a probe on two wires can see whatever crosses the bus, whether it's a sensor reading or a key travelling to a secure chip. The bus also gives you no way to prove that a reply came from the part you addressed.`,
    see: ['def-c-wired-buses', 'def-a-board-surface'],
  },
  'proto-spi': {
    md: `Firmware is often stored in an external SPI flash chip. With the main processor held in reset, the four signals you learned here are all someone needs to read that chip, or to rewrite it. Does that matter? It depends on whether the contents are encrypted and verified at boot.`,
    see: ['dbg-extraction', 'sec-a-data-at-rest', 'sec-a-secure-boot'],
  },
  'proto-framing': {
    md: `A length field is a claim made by the sender, and the sender can claim anything. If your receiver copies "length" bytes without comparing that number against its own buffer, it has handed control of the copy to whoever built the frame. Parsers of framed data are where most remotely reachable memory-safety defects live.`,
    see: ['sec-b-integer-overflow', 'fw-buffers'],
  },
  'proto-arbitration': {
    md: `CAN arbitration always lets the lowest identifier win, and the bus keeps no record of which node sent a frame. Two things follow. A node that keeps sending a high-priority identifier can starve the others. And any node can transmit an identifier that "belongs" to another node. The protocol was designed for nodes that cooperate, and by itself it provides no defence.`,
    see: ['def-c-wired-buses'],
  },

  // ---- Real-time systems ----
  'rtos-freertos-arch': {
    md: `In its usual configuration, an RTOS runs every task and the kernel in one address space at one privilege level. Task boundaries organise your code, but they don't contain a fault. So a memory-safety defect in the least important task can read the keys used by the most important one. The exception is a port that uses the memory protection unit to separate the tasks.`,
    see: ['def-b-rtos-isolation'],
  },
  'rtos-races': {
    md: `A race condition is a reliability defect until someone can influence the timing. Once they can, it becomes a way to get past a check. The sequence goes like this: the state is validated, another context changes it, and then it's used. So a security-relevant decision such as "is this session authenticated" needs the same protection as any other shared data.`,
    see: ['sec-b-authentication', 'def-b-kernel-privesc'],
  },
  'rtos-queues-sems': {
    md: `If you give tasks different privileges, a queue between them becomes a **trust boundary**: a line where data crosses between parts that are trusted to different degrees. The receiving task must validate what arrives exactly as it would validate a frame from the outside. If it doesn't, a compromised low-privilege task can drive the high-privilege one through its message interface.`,
    see: ['def-b-rtos-isolation'],
  },

  // ---- Hardware debugging ----
  'dbg-logic-analyser': {
    md: `Everything you can capture and decode on your own board, someone else can capture on a unit they bought. So if something crosses a board-level bus in the clear, assume an attacker with physical access knows it. That includes keys and credentials exchanged between chips.`,
    see: ['def-c-wired-buses', 'def-a-board-surface'],
  },
  'dbg-jtag-swd': {
    md: `A debug port gives full control of the processor. Through it you can halt the core, read and write all memory, read flash and change registers. That's what it's for. So an open debug port on a shipped product bypasses every protection implemented in firmware. That's why locking the port belongs in your production process as a step of its own.`,
    see: ['sec-a-debug-memory-protection', 'sec-b-boot-update-debug'],
  },
  'dbg-gdb': {
    md: `With a debugger attached, you can step over any check in the program and change any variable. So can anyone else who attaches one. Software can't defend itself against a debugger that is allowed to connect. Only the chip's debug-access controls can do that.`,
    see: ['sec-a-debug-memory-protection'],
  },
  'dbg-formats-elf': {
    md: `An ELF file carries symbol names. And a release image still carries every string literal: log messages, command names, file paths. These are the first things an analyst reads, and they explain the firmware quickly. So strip symbols from the images you ship, and review what the remaining strings give away.`,
    see: ['dbg-static-analysis'],
  },

  // ---- Firmware engineering ----
  'fw-buffers': {
    md: `Every buffer in this lesson has a fixed capacity, and it's filled from a source you don't control. The bounds discipline that keeps a FIFO correct is the same discipline that prevents a memory-corruption vulnerability. The only difference is whether the oversized input arrives by accident or on purpose.`,
    see: ['sec-b-memory-safety'],
  },
  'fw-stack': {
    md: `When a stack overflows, it silently overwrites whatever is below it. Now suppose input can influence how deep the recursion goes, or how big a stack allocation is. Then an outside party can cause that overwrite deliberately. A guard region enforced by the memory protection unit helps here, because it turns the silent corruption into a fault you can detect.`,
    see: ['def-b-rtos-isolation', 'sec-b-memory-safety'],
  },
  'fw-drivers': {
    md: `A driver sits between the firmware and something outside it. The values it reads from a device (a length, a status, an identifier) are input, and a peripheral that has been replaced or is faulty can supply any value at all. On systems that have privilege levels, drivers also run with the highest privilege. So a defect in a driver costs more than the same defect elsewhere.`,
    see: ['def-b-kernel-privesc', 'def-a-board-surface'],
  },
  'fw-build': {
    md: `The same source code can have different security properties depending on the build options. Stack protection, treating warnings as errors, and stripping debug information are all decided in the build. So how do you confirm that a protection is really present in the image? You read the map and listing files, which you learned to do in this lesson.`,
    see: ['def-d-release-integrity'],
  },
  'fw-testing': {
    md: `Functional tests show that correct input works. Security depends on what happens with incorrect input. So every check in the firmware needs a test that supplies bad data and passes only when the data is rejected. Host builds also let you run sanitizers and fuzzing, which find memory errors that never show up on the target.`,
    see: ['def-d-release-integrity', 'sec-b-memory-safety'],
  },

  // ---- ESP32 ----
  'esp-l-uart': {
    md: `On a development board, the same UART that carries your log output also carries the ROM serial loader. On a product, you have three things to decide: what the console prints (never secrets), whether it accepts input at all, and whether the download mode must be restricted. Espressif documents the relevant settings under its security features.`,
    see: ['dbg-uart-recon', 'sec-b-boot-update-debug'],
  },
};

export default implications;
