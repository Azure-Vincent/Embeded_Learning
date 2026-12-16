// Debugging, part B: debug interfaces, probes, OpenOCD, GDB and post-mortem analysis.
// Nothing here was run on physical hardware. GDB output marked host-tested is from an x86-64 host session.

import type { GlossaryTerm, Lesson, Reference, Skill, TroubleshootingEntry } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';

const skills: Skill[] = [
  {
    id: 'dbg-jtag-swd-id',
    name: 'Explain what JTAG and SWD carry, identify their pins and read an IDCODE or DPIDR',
    track: 'hardware',
  },
  { id: 'dbg-probe-choose', name: 'Choose and wire a debug probe for a given target', track: 'hardware' },
  {
    id: 'dbg-openocd-run',
    name: 'Start OpenOCD for a target and use it to halt, read memory and program flash',
    track: 'hardware',
  },
  {
    id: 'dbg-gdb-drive',
    name: 'Drive a remote GDB session with breakpoints, watchpoints, memory and register inspection',
    track: 'hardware',
  },
  {
    id: 'dbg-fault-decode',
    name: 'Trace a Cortex-M HardFault or an ESP32 panic back to a source line',
    track: 'hardware',
  },
];

const lessons: Lesson[] = [
  // ------------------------------------------------------------------ 5
  {
    id: 'dbg-jtag-swd',
    title: 'Debug interfaces: JTAG and SWD',
    minutes: 50,
    summary:
      "How a handful of pins let a tool outside the chip take control of the processor. You'll meet the TAP and the DAP, and see why two wires are enough.",
    skills: ['dbg-jtag-swd-id'],
    blocks: [
      `## What a debug interface is and why it exists

Up to now, the only view you've had into a running program is what the program prints. That has a catch: \`printf\` debugging needs working firmware to debug broken firmware. Think about firmware that hangs before it initialises the UART. It produces no log at all, because the code that would have printed it never ran.

What you want in that situation is a way in that doesn't depend on the code. That's a **debug interface**: hardware that lets an outside tool stop the processor, read its registers and memory, and step it one instruction at a time, without any cooperation from the code.

Every modern microcontroller has hardware for this, and you reach it through a handful of dedicated pins. The two interfaces you'll meet are **JTAG** and **SWD**. We'll take JTAG first, because SWD is easier to understand once you've seen what it replaces.`,
      `## How JTAG works: shifting bits through registers

**JTAG** (IEEE 1149.1) was designed for testing soldered boards, and debug was added on top later. Underneath, it's a way of shifting bits through registers inside a chip, one bit per clock. It uses four signals, plus a couple of reset lines you'll usually find on the same connector:

| Signal | Direction (from the probe) | Role |
|---|---|---|
| **TCK** | out | Clock. Everything happens on its edges |
| **TMS** | out | Mode select: steers the state machine |
| **TDI** | out | Serial data into the chip |
| **TDO** | in | Serial data out of the chip |
| TRST (optional) | out | Resets the test logic only |
| nRESET / SRST (separate) | out | Resets the whole chip. Not part of JTAG proper, but usually on the same connector |

Something inside the chip has to decide what those shifted bits mean. That's the job of the **TAP** (Test Access Port) controller: a 16-state machine clocked by TCK, whose next state depends only on TMS. You don't need to memorise the 16 states. What you need is its shape:

- There is one **instruction register (IR)** and several **data registers (DR)**.
- The state machine has two near-identical columns, one for the IR and one for a DR. Each column has *capture → shift → update* states.
- In a shift state, each TCK moves one bit in from TDI and one bit out on TDO. The chip samples TMS and TDI on the **rising** edge of TCK and changes TDO on the **falling** edge, so the probe reads TDO on the following rising edge.
- The value in the IR selects **which** data register sits between TDI and TDO.
- Holding TMS high for five clocks reaches **Test-Logic-Reset** from any state. That's how a tool gets to a known starting point when it has no idea where the state machine currently is.

Put those together and every JTAG operation has the same two steps: write an instruction into the IR, then shift a data register.`,
      {
        t: 'ascii',
        text: `                 Test-Logic-Reset  <-- TMS=1 held for 5 clocks, from anywhere
                        |
                  Run-Test/Idle
                   /          \\
        Select-DR-Scan       Select-IR-Scan
              |                    |
          Capture-DR           Capture-IR      load a value into the shift register
              |                    |
           Shift-DR             Shift-IR       one bit in (TDI), one bit out (TDO) per TCK
              |                    |
          Update-DR            Update-IR       the shifted value takes effect
     (pause/exit states omitted: 16 states in total)`,
        caption:
          'The TAP state machine, cut down to the idea behind it. TMS chooses the path, and data only moves in the two shift states.',
      },
      `### IDCODE: how a tool finds out what it's connected to

A tool that has only now been plugged in knows nothing about the chip, so which data register can it safely read first? The standard provides one for this purpose: **IDCODE**, 32 bits that identify the device.

After a TAP reset, the IR selects IDCODE on its own (or the 1-bit **BYPASS** register if the device has no IDCODE). So a tool can reset the TAP, shift out a data register, and read an ID without knowing anything about the chip.

The 32 bits are divided like this:

| Bits | Field |
|---|---|
| 31:28 | Version |
| 27:12 | Part number |
| 11:1 | Manufacturer, as a JEDEC JEP106 code |
| 0 | Always 1 |

Bit 0 is always 1 for a reason. A BYPASS register captures 0, so that one bit is how a tool tells an IDCODE from a BYPASS register.

### Boundary scan: what JTAG was built for

JTAG's original purpose is the **boundary-scan register**: one cell at every pin of the chip, all chained together into one long shift register. Through it, a tester can read and drive each pin of a soldered chip without running any code. In manufacturing, that's how open joints and shorts get found.

The same feature has a second consequence. Anyone with JTAG access can observe and drive a chip's pins, and that matters for security. We'll come back to it at the end of the lesson.

### Daisy chains: several chips on one connector

A board with several JTAG devices doesn't need a connector for each. Several TAPs can share TCK and TMS, with one device's TDO feeding the next device's TDI, so the data path runs through all of them in a row.

To talk to one device in the chain, the tool puts the others in BYPASS, and to do that it must know every device's IR length. This is why OpenOCD target files declare a TAP with its \`-irlen\`, and why a wrong chain description produces confusing errors.`,
      {
        t: 'check',
        questions: [
          {
            q: 'A probe is plugged in mid-session and has no idea which state the TAP controller is in. Which sequence puts the TAP in a known state, whatever state it started in?',
            kind: 'concept',
            choices: [
              {
                t: 'Hold TMS high for five TCK cycles',
                ok: true,
                why: 'Five clocks with TMS high reach Test-Logic-Reset from any of the 16 states, so the tool needs no knowledge of where it started. That is the reason the rule exists.',
              },
              {
                t: 'Hold TDI high for thirty-two TCK cycles',
                why: 'TDI carries data into whichever register is being shifted. It has no effect on which state the TAP is in, so the state is still unknown afterwards.',
              },
              {
                t: 'Hold TMS low for sixteen TCK cycles',
                why: 'Some states, such as the shift states, repeat for as long as TMS stays low. Where the machine ends up then depends on where it began, so one clock per state does not give a known end point.',
              },
            ],
          },
          {
            q: 'Two devices share a JTAG chain. After a TAP reset you shift the data registers. The very first bit out on TDO is 0, and the 32 bits after it form a sensible ID with bit 0 set. What does that first bit tell you?',
            kind: 'arch',
            choices: [
              {
                t: 'The device nearest TDO is in BYPASS',
                ok: true,
                why: 'After a TAP reset, a device without IDCODE selects its 1-bit BYPASS register, which captures 0. The bits that follow come from the next device along, which does have an IDCODE.',
              },
              {
                t: 'TDO is stuck low, so the scan is unreliable',
                why: 'A stuck line would give zeros all the way through. Here the later bits change and form a valid-looking ID, so the line is working.',
              },
              {
                t: 'The first IDCODE has a version field of 0',
                why: 'An IDCODE comes out bit 0 first, and its bit 0 is always 1. The version sits in the top bits, so a leading 0 cannot be the start of an IDCODE at all.',
              },
            ],
          },
        ],
      },
      {
        t: 'worked',
        title: 'Working out the scan lengths for a two-device chain',
        problem: `A board has two JTAG devices on one connector. The probe's TDI goes into device A, A's TDO feeds B's TDI, and B's TDO returns to the probe. Device A has a 4-bit IR and device B has a 5-bit IR, and both implement IDCODE.

You want to (1) read both IDCODEs after a TAP reset, and then (2) talk to B alone with A in BYPASS. How many bits does each scan need, and which device's bits come out first?`,
        steps: [
          {
            ask: 'After a TAP reset, which data register does each device put between its TDI and TDO?',
            md: `Both implement IDCODE, so after a TAP reset each one selects its 32-bit IDCODE register on its own. The data path through the chain is A's 32 bits followed by B's 32 bits: 32 + 32 = **64 bits** for one DR scan that reads both IDs.`,
          },
          {
            ask: 'Which ID reaches the probe first?',
            md: `Bits leave the chain from the device whose TDO is wired to the probe, which is B. So the first 32 bits out are B's IDCODE, starting with its bit 0 (always 1), and the next 32 are A's. Decode them in the wrong order and you name the two chips the wrong way round.`,
          },
          {
            ask: 'To put A in BYPASS and give B its own instruction, how long is one IR scan?',
            md: `The instruction registers are chained too, so an IR scan shifts through both: 4 + 5 = **9 bits**. A's 4 bits get A's BYPASS instruction and B's 5 bits get B's instruction, in the same scan. This is the step that needs every device's IR length, and it's why a target file declares each TAP with \`-irlen\`.`,
          },
          {
            ask: "With A in BYPASS, how long is the data path to read B's IDCODE?",
            md: `A now contributes its 1-bit BYPASS register and B its 32-bit IDCODE: 1 + 32 = **33 bits**. B's 32 bits come out first, and A's bypass bit, which captures 0, comes out last.`,
          },
          {
            ask: "What goes wrong if the configuration says A's IR is 5 bits?",
            md: `The tool shifts 5 + 5 = 10 bits into a 9-bit path, so every instruction bit lands one place away from where it was meant to go. Both devices then hold instructions nobody chose, and every data scan after that has the wrong length. You get IDs and data that are wrong without being obviously wrong: the confusing errors described above.`,
          },
        ],
        takeaway:
          'An IR scan is the sum of all the IR lengths, and a DR scan is the sum of the selected data registers, with the device nearest TDO read first. Check the chain description against the IDs you read before you trust anything else the tool reports.',
      },
      `## How SWD gets the same access over two wires

Four signal pins is a lot to give up on a small microcontroller. Arm's **Serial Wire Debug (SWD)** gives the same access as JTAG over two pins:

- **SWCLK**: the clock from the probe.
- **SWDIO**: one **bidirectional** data line.

How can two wires do the work of four? For debug, JTAG's four are redundant. JTAG needs TMS to walk a state machine, and it needs separate TDI and TDO lines so it can shift in both directions at once. SWD replaces the state machine with **packets**, and the two sides take turns on one data wire:

1. The probe sends an 8-bit **request**: read or write, which register, and a parity bit.
2. The line **turns around**: the probe stops driving it and the target starts.
3. The target answers with a 3-bit **ACK**: OK, WAIT or FAULT.
4. 32 bits of **data** plus a parity bit follow, driven by whichever side is the source.

On most Cortex-M chips, SWD and JTAG share pins: SWCLK is on the TCK pin and SWDIO is on the TMS pin. That raises the question of how the chip knows which protocol the tool wants. The tool selects SWD by sending a defined switching sequence on those pins: a line reset (at least 50 clocks with SWDIO held high), then the 16-bit pattern \`0xE79E\` sent least-significant bit first, then another line reset.

### What's at the other end of the wires: the DAP

On Arm chips, the debug pins don't connect to the processor directly. They connect to a **Debug Access Port (DAP)**, which has two kinds of part:

- The **Debug Port (DP)** is the part that speaks JTAG or SWD. It has an identification register (\`DPIDR\`), a control/status register that powers up the debug logic, and a \`SELECT\` register that chooses an access port.
- One or more **Access Ports (APs)** hang off the DP. The important one is the **MEM-AP**. It's a **bus master**, meaning it can start reads and writes on the chip's internal bus the same way the processor does, so it can reach the chip's whole memory map.

A MEM-AP has three registers that do nearly all the work: \`CSW\` (access size and options), \`TAR\` (the address) and \`DRW\` (the data). To read a word of memory, the tool writes the address to TAR and then reads DRW.

Reading memory doesn't sound like enough to debug a processor, so here is the step that makes it enough. The processor's debug control registers are themselves **memory-mapped** (in the \`0xE000_Exxx\` region on Cortex-M). So are flash, RAM and every peripheral.

That means a debugger that can read and write memory can do everything else too. It can halt the core, read its registers, set breakpoints and program flash, all with ordinary memory accesses through the MEM-AP.`,
      {
        t: 'figure',
        caption:
          'One SWD transaction on SWDIO, following the four steps above: the probe sends a request, the line turns around, the target answers with an ACK, and the data phase follows (box widths illustrative, not to scale).',
        svg: `<svg viewBox="0 0 680 210" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="SWD request, turnaround, ACK and data phases on SWDIO">
  <text x="20" y="30" fill="currentColor" font-weight="600">SWDIO during one transaction</text>
  <g stroke="currentColor" stroke-width="1.5">
    <rect x="20" y="50" width="180" height="56" rx="4" fill="var(--copper-soft)"/>
    <rect x="200" y="50" width="90" height="56" rx="4" fill="var(--surface)" stroke-dasharray="4 3"/>
    <rect x="290" y="50" width="140" height="56" rx="4" fill="var(--ok-soft)"/>
    <rect x="430" y="50" width="230" height="56" rx="4" fill="var(--surface)"/>
  </g>
  <g fill="currentColor" text-anchor="middle">
    <text x="110" y="74">request: 8 bits</text>
    <text x="110" y="95" font-size="13">read/write, register, parity</text>
    <text x="245" y="83">turnaround</text>
    <text x="360" y="74">ACK: 3 bits</text>
    <text x="360" y="95" font-size="13">OK, WAIT or FAULT</text>
    <text x="545" y="74">data: 32 bits + parity</text>
    <text x="545" y="95" font-size="13">the register's value</text>
  </g>
  <g fill="currentColor" text-anchor="middle" font-size="13">
    <text x="110" y="134">probe drives</text>
    <text x="245" y="134">released</text>
    <text x="360" y="134">target drives</text>
    <text x="545" y="134">probe on a write,</text>
    <text x="545" y="152">target on a read</text>
  </g>
  <line x1="20" y1="176" x2="650" y2="176" stroke="currentColor" stroke-width="1.5"/>
  <polygon points="650,171 660,176 650,181" fill="currentColor"/>
  <text x="660" y="198" text-anchor="end" fill="currentColor" font-size="13">time</text>
</svg>`,
      },
      {
        t: 'figure',
        caption: 'The path from your keyboard to a register. Each box only understands the layers right next to it.',
        svg: `<svg viewBox="0 0 640 150" role="img" aria-label="GDB to OpenOCD to probe to debug port to access port to memory bus">
<g fill="none" stroke="var(--line)" stroke-width="1.5">
<rect x="6" y="50" width="76" height="46" rx="6"/><rect x="112" y="50" width="88" height="46" rx="6"/><rect x="230" y="50" width="76" height="46" rx="6"/>
<rect x="352" y="26" width="282" height="96" rx="8" stroke-dasharray="5 4"/>
<rect x="364" y="50" width="56" height="46" rx="6"/><rect x="446" y="50" width="76" height="46" rx="6"/><rect x="548" y="38" width="76" height="70" rx="6"/></g>
<g stroke="var(--sig1)" stroke-width="2" fill="none"><path d="M82 73h30M200 73h30M306 73h58M420 73h26M522 73h26"/></g>
<g fill="currentColor" font-size="12" text-anchor="middle" font-family="sans-serif">
<text x="44" y="77">GDB</text><text x="156" y="77">OpenOCD</text><text x="268" y="70">Debug</text><text x="268" y="85">probe</text>
<text x="392" y="77">DP</text><text x="484" y="70">MEM-AP</text><text x="484" y="85">TAR, DRW</text>
<text x="586" y="62">flash, RAM</text><text x="586" y="78">peripherals</text><text x="586" y="94">core debug</text>
<text x="97" y="64" font-size="10">TCP</text><text x="215" y="64" font-size="10">USB</text><text x="335" y="64" font-size="10">SWD/JTAG</text>
<text x="493" y="140" font-size="11">inside the microcontroller</text></g></svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'A debugger connected over SWD wants to halt a Cortex-M core. What does it actually send through the debug port to make that happen?',
            kind: 'arch',
            choices: [
              {
                t: 'A MEM-AP write to a core debug register',
                ok: true,
                why: "The core's debug control registers are memory-mapped in the 0xE000_Exxx region, so halting is an ordinary bus write that the MEM-AP performs. No special halt signal is needed.",
              },
              {
                t: 'A HALT instruction shifted into the instruction register',
                why: 'SWD has no TAP state machine and no instruction register to shift into. It exchanges packets with the debug port, and everything past the DP is reached through access ports.',
              },
              {
                t: 'A request that the firmware notices and answers by halting',
                why: 'A debug interface has to work when the firmware is broken or has not started yet. Nothing in the halt path depends on the program running.',
              },
              {
                t: 'A pulse on nRESET, which stops the core where it is',
                why: 'nRESET resets the whole chip, which throws away the state you wanted to look at. Resetting and halting are separate operations.',
              },
            ],
          },
          {
            q: 'Your probe is wired to a Cortex-M board with SWCLK on the TCK pin and SWDIO on the TMS pin, plus ground and VTref. TDI and TDO are not connected. Which setting lets the session work?',
            kind: 'circuit',
            choices: [
              {
                t: '`transport select swd`',
                ok: true,
                why: 'SWD needs only the clock and the one bidirectional data line, and on most Cortex-M chips those share the TCK and TMS pins. The probe sends the switching sequence and then exchanges packets over the two wires you connected.',
              },
              {
                t: '`transport select jtag`',
                why: 'JTAG needs TDI to shift data in and TDO to read data out. With those two lines unconnected, every scan reads back a constant value.',
              },
              {
                t: 'JTAG with a lower `adapter speed`',
                why: 'Slowing the clock helps marginal wiring, but it cannot stand in for a missing wire. A JTAG scan still has no path in or out.',
              },
            ],
          },
        ],
      },
      `### SWO: an optional third pin for trace output

Cortex-M3 and larger cores can have a third, optional pin: **SWO** (Serial Wire Output), a one-way trace output. Firmware writes to a block called the Instrumentation Trace Macrocell, and the bytes come out on SWO with almost no timing cost. That gives you a \`printf\` channel that needs no UART.

SWO shares the pin that JTAG uses for TDO, so you can only have it when the transport is SWD. Cortex-M0 and M0+ cores don't have it.`,
      `## Where you'll find these interfaces on real hardware

**Arm Cortex-M (MAX78000's Arm core, MSPM0L2228).** Debug goes through a DAP, as described above. The MSPM0L2228 is a Cortex-M0+, and its NONMAIN boot configuration selects one of three SWD security levels (TRM SLAU847F, section 1.4.2.1):

- Level 0: no restrictions. This is the factory default.
- Level 1: custom, where application debug, mass erase and factory reset are each enabled, password-protected or disabled.
- Level 2: the SW-DP is fully disabled.

The MAX78000 also contains a RISC-V core, which is debugged over a separate JTAG port according to the MSDK user guide.

**Original ESP32.** JTAG is on GPIO12 to GPIO15 (MTDI, MTCK, MTMS, MTDO in the chip's naming), and it needs an external probe. Two of those pins are also strapping pins, so check the board's schematic before you attach anything that pulls them at reset.

**ESP32-S3, ESP32-C3, ESP32-C6.** These have a built-in **USB Serial/JTAG controller** that provides a serial console and JTAG together over the chip's USB D+/D− pins (ESP32-C3 GPIO19/18, ESP32-S3 GPIO20/19, ESP32-C6 GPIO13/12). You don't need a probe: a USB cable to those pins is the debug connection.

**Connectors.** The common ones are the 10-pin 1.27 mm Cortex Debug connector and the older 20-pin 2.54 mm header. Besides the signals, they carry ground, reset and a **VTref** pin. VTref is an *input to the probe*: it's how the target tells the probe what its logic level is. It does not power the target.`,
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: before you connect a probe',
        md: `Most damage at a debug connector happens in the first second, so make these checks before anything is plugged together.

- Measure the target's I/O rail with a multimeter and compare it with the range your probe supports. A probe that drives 3.3 V into 1.8 V pins pushes them past their rating.
- Wire **VTref** as a sense input, and leave any probe supply pin unconnected while the target has its own supply.
- Make the connection with both sides unpowered, ground first. Check pin 1 against the board's silkscreen or schematic, because a header fitted the wrong way round connects signals to the wrong pins.
- On the original ESP32, two of the JTAG pins are strapping pins. Check the schematic for what the board expects on them at reset before you attach a probe that might pull them.`,
      },
      `## Worked example: decoding an ID by hand

When OpenOCD connects, it prints the ID it finds. Lines of these two forms are typical:

\`\`\`
Info : JTAG tap: chip.cpu tap/device found: 0x4ba00477 (mfg: 0x23b (ARM Ltd), part: 0xba00, ver: 0x4)
Info : SWD DPIDR 0x2ba01477
\`\`\`

Let's decode \`0x4BA00477\` by hand as an IDCODE, using the field table from earlier and working up from the bottom bit:

- Start with the low 12 bits, \`0x477\`. In binary that's \`0100 0111 0111\`. Bit 0 is 1, so this is an IDCODE.
- Bits 11:1 are the manufacturer. Shifting right by one drops the marker bit: \`0x477 >> 1\` = \`0x23B\`. That is Arm's JEP106 code.
- Bits 27:12 = \`0xBA00\`. This is the part number, here an Arm debug port.
- Bits 31:28 = \`0x4\`. This is the version.

Look at what that ID names. It identifies the **debug port designed by Arm**, and says nothing about which vendor made the microcontroller. Many Cortex-M parts from different vendors show the same value. To identify the actual microcontroller, a tool goes on to read vendor ID registers and the ROM table through the MEM-AP.

Here's the same method as a procedure you can use on any ID you meet:

1. Is bit 0 a 1? If it isn't, this is not an IDCODE. You're looking at a BYPASS register or a dead line.
2. Take the last three hex digits (bits 11:0) and shift right once. The result is the 11-bit manufacturer field.
3. The next four hex digits (bits 27:12) are the part number, and the top digit is the version.
4. Compare the result with what the tool's target file expects. OpenOCD warns when the ID it finds differs from the one in the configuration, and that warning is the first sign that you're using the wrong target file or looking at a different chip.`,
      {
        t: 'predict',
        q: 'A JTAG chain has two devices. You connect a probe and OpenOCD reports an IDCODE of 0x00000000 for every scan, however many devices you declare. What is the most likely cause?',
        choices: [
          {
            t: 'Neither device implements an IDCODE register, so both select BYPASS',
            why: 'A device without IDCODE does select BYPASS, and BYPASS contributes a single 0 bit. But a chip with a debug port almost always implements IDCODE. When the entire scan is zeros, that suggests no data is coming back at all.',
          },
          {
            t: 'TDO is not reaching the probe: stuck low, open, or the target is unpowered',
            ok: true,
            why: 'If every bit reads 0, the probe is sampling a line that never goes high. All ones (0xFFFFFFFF) is the same fault with the line floating or pulled high.',
          },
          {
            t: 'The clock is too slow for the TAP state machine to advance',
            why: "JTAG is fully static, which means it works at any clock rate below the maximum. Slowing the clock down is something you do to fix marginal wiring. It's never a cause of failure.",
          },
        ],
        reveal: `When you see all zeros or all ones, think wiring or power before you think protocol. Check target power and VTref, then ground, then the continuity of each signal. After that, lower the adapter speed.

Chain descriptions and configuration files only start to matter once the electrical layer is good.`,
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Reusing the debug pins as GPIO',
        md: `Debug pins can usually be reconfigured as ordinary GPIO. Firmware that does this early in \`main()\` cuts off the debugger a few microseconds after reset, and from then on the probe "cannot connect" to a perfectly healthy chip.

The way back in is called **connect under reset**. The probe holds the reset line low, starts talking, and halts the core before the firmware has had a chance to run. This only works if the reset line is wired to the probe, which is the reason to route it on your own boards.`,
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'JTAG or SWD?',
        md: `On Cortex-M, I'd use **SWD** whenever you can. It takes two signal pins, SWO is available, and every Cortex-M probe supports it.

Use **JTAG** when the chip isn't Arm (the original ESP32, RISC-V parts), when several devices share a chain, or when you need boundary scan. Many chips offer both on the same pins, and the tool's \`transport select\` setting decides which one is used.`,
      },
      {
        t: 'exercise',
        prompt: `An OpenOCD log shows \`JTAG tap: x.cpu tap/device found: 0x120034e5\`. Extract the 11-bit manufacturer field (bits 11:1) and give it in hexadecimal.`,
        hints: [
          'Start by finding which hex digits of the ID hold bits 11 down to 0. Write those digits out in binary before you do anything else.',
          "Bit 0 is the always-1 marker, so it isn't part of the manufacturer code. Which operation removes it and moves bits 11:1 down to bits 10:0?",
          "Here's the method: keep the last three hex digits, shift that 12-bit value right by one place, and write the 11-bit result in hex. As a sanity check, the result has to be below 0x800.",
        ],
        answer: {
          type: 'text',
          accept: ['^\\s*(0x)?0*272\\s*$'],
          nudge: 'Take 0x4E5, drop bit 0 by shifting right once, and write the result in hex.',
        },
        solution: `The low 12 bits are \`0x4E5\`. Shift that right by one and you get \`0x272\`, so the manufacturer field is **0x272**.

The JEP106 code itself is split into two parts: a 7-bit identity (\`0x72\`) and a 4-bit bank number (\`0x4\`, meaning four continuation bytes, i.e. bank 5). To name the vendor, look that pair up in the JEP106 list. The rest of the ID decodes the usual way: the part number is \`0x2003\` and the version is \`0x1\`.\n\nThis is the ID that Espressif's JTAG guide shows for each of the two CPU TAPs of the original ESP32. OpenOCD prints it as \`mfg: 0x272 (Tensilica), part: 0x2003, ver: 0x1\`, because the Xtensa core's TAP carries its designer's code. The RISC-V chips carry Espressif's own code instead, and a quiz question below asks you to work that one out.`,
      },
      `## The debug port as an attack surface, and how to defend it

Everything in this lesson works for anyone who can reach the pins, and that includes people you didn't intend. Suppose an attacker owns one of your devices and its debug port is open. They can read all of flash (the firmware and any keys in it), read RAM while the device runs, change memory, and bypass any check by setting the program counter.

So a product needs defences, and they differ a lot in what they're worth. As you read each row of the table below, ask two things of it: what does this stop, and what does it leave open?

| Defence | Stops | Does not stop | Verify by |
|---|---|---|---|
| Not populating the debug header | Casual connection | Anyone with a soldering iron or probes on the pads | It is not a control. Do not count it |
| Firmware remaps the debug pins as GPIO | A debugger attaching to a *running* device | Connect-under-reset, which gets in before the remap | Attach with reset held, on a production unit |
| The chip's debug-disable or readout-protection setting (option bytes, NONMAIN configuration, eFuses, depending on vendor) | Debug access as defined by the vendor: check exactly what the level permits | Fault-injection attacks on the check itself, which is why some chips' protections have published bypasses | Try to attach to a locked unit with the vendor's tool and with OpenOCD; attempt a read |
| Password or challenge-protected debug | Access without the secret | Leakage of the secret; one shared password for all units | Confirm the password is per-device and never stored in firmware |
| Not storing long-term secrets where the debug port can reach them | Key extraction even if debug is opened | Abuse of the key while the device is running | Dump a development unit and search for the key |

These settings are chip-specific, and some of them are irreversible. Here's where they live on the course platforms:

- **MSPM0L2228.** The relevant options (debug access enabled / with password / disabled, SWD port enable, mass erase and factory reset policy) are in the NONMAIN boot configuration, described in TI's TRM (SLAU847F, section 1.4.2). The SWD mass-erase and factory-reset passwords are 128-bit.
- **Espressif chips.** The settings are eFuses, described in the ESP-IDF security guides.
- **MAX78000.** Check the user guide and datasheet for what debug locking the part provides. This course has not verified it, because Analog Devices' documents could not be read when the facts were checked.

Whichever chip you use, always read the vendor's description of what a locked state still allows, and test it on a unit you can afford to lose.`,
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: locking a debug port',
        md: `Debug-lock settings are the one place in this lesson where a single step can leave you with a board you can no longer program. Some of them are irreversible, and which ones depends on the chip.

1. Do it first on a development unit you can afford to lose, never on the only board you have.
2. Read the vendor's description of what the locked state still allows, and of how (or whether) you get back from it. On the MSPM0L2228, Level 1 lets you keep mass erase and factory reset available behind a password, while Level 2 disables the SW-DP entirely.
3. Before you apply the setting, make sure you hold what the recovery path needs: the per-device password if there is one, and a known-good image.
4. Change one setting at a time, then try to attach and read, as in the table's last column. Only after that repeat it on the next unit.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'An MSPM0L2228 has its NONMAIN boot configuration set to SWD security level 2. You connect an XDS110 and start OpenOCD. What should you expect?',
            kind: 'security',
            choices: [
              {
                t: 'No connection: the SW-DP is fully disabled',
                ok: true,
                why: 'Level 2 turns the SWD debug port off entirely, so there is nothing for the probe to talk to. Your wiring checks will pass and the connection will still fail.',
              },
              {
                t: 'A connection that asks for the 128-bit password',
                why: 'Password-protected access belongs to the custom level, where each function can be enabled, protected or disabled. This level goes further than that.',
              },
              {
                t: 'A normal connection, as in the factory default',
                why: 'Unrestricted debug is level 0, the state the part leaves the factory in. Someone has changed this one.',
              },
              {
                t: 'Access only after connecting under reset',
                why: 'Connect under reset gets in ahead of firmware that remaps pins after it starts. This setting is in the boot configuration and is applied by the chip itself, and holding reset does not turn the debug port back on.',
              },
            ],
          },
          {
            q: 'You have just enabled a debug-disable setting on a development unit. Which test tells you that the protection works?',
            kind: 'security',
            choices: [
              {
                t: 'Attach and attempt a read with two tools',
                ok: true,
                why: 'Trying to connect and read with OpenOCD and with the vendor tool tests what the chip actually enforces. If either one still reads memory, the protection is not doing its job.',
              },
              {
                t: 'Read the setting back from your build configuration',
                why: 'That shows what you asked for, not what the chip enforces. A setting that failed to program looks the same in your configuration file.',
              },
              {
                t: 'Check that the debug header is no longer fitted',
                why: 'An unfitted header stops casual connection only. Anyone with probes on the pads is unaffected, so it tests nothing about the chip.',
              },
              {
                t: 'Confirm the firmware still boots and runs normally',
                why: 'Normal operation is worth checking, but a device with debug fully open also boots normally. It tells you nothing about what the port allows.',
              },
            ],
          },
        ],
      },
      {
        t: 'refs',
        items: [
          {
            title: 'TI MSPM0 SDK: L2228 boot configuration options (boot_config.h)',
            url: 'https://github.com/TexasInstruments/mspm0-sdk/blob/main/examples/nortos/LP_MSPM0L2228/boot_manager/customer_secure_image_with_bootloader/boot_config.h',
          },
          {
            title: 'ESP-IDF: USB Serial/JTAG controller',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-guides/usb-serial-jtag-console.rst',
          },
          {
            title: 'Arm developer documentation (ADIv5 Debug Interface, Cortex-M user guides)',
            url: 'https://developer.arm.com/documentation',
            note: 'Not load-tested from this project.',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'In JTAG, what determines which data register is connected between TDI and TDO?',
        kind: 'arch',
        choices: [
          {
            t: 'The value held in the instruction register',
            ok: true,
            why: 'The IR works as a selector. When you write an instruction such as IDCODE or BYPASS into it, you choose the data register that later DR scans will shift.',
          },
          {
            t: 'The level of TMS while the data register is being shifted',
            why: "TMS only moves the TAP state machine from one state to the next. It doesn't carry any register selection.",
          },
          {
            t: 'The frequency of TCK chosen by the adapter',
            why: 'TCK only sets the pace of the shifting. JTAG behaves identically at any legal clock rate.',
          },
        ],
      },
      {
        q: 'Why can SWD do with two wires what JTAG does with four?',
        kind: 'arch',
        choices: [
          {
            t: 'It sends packets over one bidirectional data line',
            ok: true,
            why: 'The two sides take turns on SWDIO, which replaces separate TDI and TDO lines. The packet header replaces the state-machine navigation that JTAG does with TMS.',
          },
          {
            t: 'It runs at twice the clock rate, so each wire carries two signals',
            why: "A faster clock doesn't reduce the pin count. The saving comes from how the protocol is structured.",
          },
          {
            t: 'It gives up access to memory and only reads CPU registers',
            why: 'SWD reaches the same debug port and access ports that JTAG does, so memory access through the MEM-AP is fully available.',
          },
        ],
      },
      {
        q: 'A debugger wants to read the word at 0x20000100 on a Cortex-M chip. What does it do at the MEM-AP?',
        kind: 'arch',
        choices: [
          {
            t: 'Writes 0x20000100 to TAR, then reads DRW',
            ok: true,
            why: "TAR holds the address, and accessing DRW is what performs the transfer on the chip's internal bus.",
          },
          {
            t: 'Shifts the address into the boundary-scan register',
            why: "Boundary scan controls the chip's pins. It has no connection to the internal memory bus.",
          },
          {
            t: 'Asks the firmware to send the word over the debug pins',
            why: "Firmware isn't involved at all. The access port is a hardware bus master, and it works even with the core halted.",
          },
        ],
      },
      {
        q: 'OpenOCD reports IDCODE 0xFFFFFFFF. What should you check first?',
        kind: 'circuit',
        choices: [
          {
            t: 'Target power, ground and the TDO connection',
            ok: true,
            why: "If every bit reads 1, the probe is reading a line that's never driven low. It's floating, pulled up or disconnected.",
          },
          {
            t: 'The IR length declared in the target configuration',
            why: 'A wrong IR length gives you data that is wrong but varies. A constant all-ones pattern points below the protocol, at the wiring.',
          },
          {
            t: 'Whether the flash is erased, since erased flash reads as ones',
            why: "Erased flash does read as 0xFF bytes, but the IDCODE comes from a hard-wired register that doesn't depend on what's in flash.",
          },
        ],
      },
      {
        q: 'A product ships with firmware that turns the SWD pins into GPIO inputs during start-up. How much protection does that give?',
        kind: 'security',
        choices: [
          {
            t: 'Little: a probe that connects under reset halts the core before it runs',
            ok: true,
            why: "The remap is done by firmware, and when the chip comes out of reset under debugger control, that firmware hasn't executed yet.",
          },
          {
            t: 'Complete: once the pins are GPIO the debug port no longer exists',
            why: 'The debug logic is still in the chip, and the pins go back to their default debug role at every reset.',
          },
          {
            t: 'None, because pins configured as GPIO can still carry SWD packets',
            why: 'While the pins are remapped, they really are disconnected from the debug port. The weakness is the window of time before the remap happens.',
          },
        ],
      },
      {
        q: "OpenOCD's log for an ESP32-C3 on its built-in USB JTAG contains `tap/device found: 0x00005c25`. How does that ID decode?",
        kind: 'arch',
        choices: [
          {
            t: 'Manufacturer field 0x612, part number 0x0005, version 0',
            ok: true,
            why: 'The low 12 bits are 0xC25. Bit 0 is the marker, and shifting right once gives 0x612, which OpenOCD names as Espressif Systems. Bits 27:12 are 0x0005 and bits 31:28 are 0.',
          },
          {
            t: 'Manufacturer field 0xC25, part number 0x0005, version 0',
            why: 'This answer keeps the marker bit as part of the code. The manufacturer field is bits 11:1 only, so the 12-bit value has to be shifted right by one first.',
          },
          {
            t: 'Manufacturer field 0x25, part number 0x005C, version 0',
            why: "The fields don't line up with whole bytes. The manufacturer field is 11 bits wide and the part number starts at bit 12.",
          },
          {
            t: 'It is not an IDCODE: the upper half is zero, so this is a BYPASS register',
            why: "A BYPASS register captures a single 0 in bit 0. Here bit 0 is 1, and that's the mark of a real IDCODE. A version of 0 and a small part number are perfectly legal.",
          },
        ],
      },
      {
        q: 'What is the VTref pin on a debug connector for?',
        kind: 'circuit',
        choices: [
          {
            t: "It tells the probe the target's I/O voltage",
            ok: true,
            why: "It's a sense input on the probe side. A probe that sees no voltage there often refuses to drive its outputs.",
          },
          {
            t: "It powers the target from the probe's regulator",
            why: 'Some probes do have a separate, optional supply output. VTref itself is an input, and it draws almost nothing.',
          },
          {
            t: 'It is the reference clock for adaptive clocking',
            why: 'Adaptive clocking uses a returned clock signal called RTCK. VTref is a steady DC level.',
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ 6
  {
    id: 'dbg-probes',
    title: 'Debug probes: what the box between USB and the chip does',
    minutes: 30,
    summary:
      "What CMSIS-DAP, J-Link, ST-Link, XDS110, DAPLink and Espressif's options have in common, and how you choose and wire one.",
    skills: ['dbg-probe-choose'],
    blocks: [
      `## What a debug probe is for

In the last lesson the SWD and JTAG pins were on the chip, and the debugger was a program on your computer. Your computer has USB ports. The chip's debug pins run at 1.8 V or 3.3 V with tight timing. Something has to sit between the two, and that something is a debug probe.

Probes are sold under a dozen names: J-Link, ST-Link, CMSIS-DAP, DAPLink, XDS110, ESP-Prog, FT2232 boards. Many development kits also have one of these built in, which is why you may have used one without knowing it.

In this lesson we'll look at what the box does, which software can drive which box, and what the wiring between probe and target must include.`,
      `## A probe is a protocol converter

A **debug probe** (also called a debug adapter) receives commands over USB and turns them into precisely timed SWD or JTAG waveforms at the target's voltage. That's the whole job. It has no idea what your program is.

The intelligence lives in the **host software**, the program on your computer that talks to the probe (OpenOCD, pyOCD, a vendor IDE). The host software knows the chip and decides which bits to shift. The probe carries them out.

Once you see a probe that way, the long list of names gets easier to sort. Probes differ in three ways:

1. **The USB protocol they speak.** This determines which host software can use them.
2. **How much they do themselves.** A simple probe executes "shift these bits". A smart one executes "read 4 kB of memory" internally, which is much faster because the host isn't sending every bit over USB.
3. **What else is on board**: a USB serial port wired to the target's UART, target power, level shifting, trace capture.

Here are the ones you're most likely to meet:

| Probe | What it is | Host software |
|---|---|---|
| **CMSIS-DAP** | An open USB protocol from Arm for debug probes, plus reference firmware. Many inexpensive and on-board probes implement it | OpenOCD, pyOCD, most Arm IDEs |
| **DAPLink** | Arm's open firmware implementing CMSIS-DAP, plus a USB serial port and a **drag-and-drop mass-storage drive** for programming | Same as CMSIS-DAP |
| **SEGGER J-Link** | A commercial probe with its own protocol and software; fast, with wide device support | SEGGER tools, OpenOCD, most IDEs |
| **ST-Link** | STMicroelectronics' probe, built into their development boards | ST tools, OpenOCD |
| **TI XDS110** | Texas Instruments' probe; supports IEEE 1149.1 JTAG, 1149.7 cJTAG and SWD, with an auxiliary UART and EnergyTrace | Code Composer Studio, UniFlash, OpenOCD |
| **FTDI FT2232H-based** | A general USB-to-serial chip used in MPSSE mode to generate JTAG. Espressif's **ESP-Prog** is one | OpenOCD |
| **Built-in USB Serial/JTAG** | Not a separate box: logic inside ESP32-S3/C3/C6 that appears on USB as a serial port and a JTAG adapter | Espressif's OpenOCD |`,
      {
        t: 'check',
        questions: [
          {
            q: 'Two probes run at the same SWD clock on the same target. Reading 64 kB of RAM takes far longer through probe X than through probe Y. Which difference between them best explains it?',
            kind: 'arch',
            choices: [
              {
                t: 'X only carries out "shift these bits" commands',
                ok: true,
                why: 'With a simple probe, the host software sends every transfer over USB and waits for each reply. A probe that runs a whole memory read by itself saves most of those USB round trips.',
              },
              {
                t: "X does not support the target's I/O voltage",
                why: 'A voltage mismatch makes a connection fail or damages pins. It does not turn a working connection into a slow one.',
              },
              {
                t: 'X stores a smaller table of supported chips',
                why: 'Probes do not hold knowledge of chips; that lives in the host software. No such table affects transfer speed.',
              },
              {
                t: 'X reads through a different access port',
                why: 'The access ports belong to the target chip, and both probes reach the same MEM-AP on it. The difference has to be in the probes themselves.',
              },
            ],
          },
        ],
      },
      `## Which probe each course platform uses

Now let's match that table to the boards in this course.

**MAX78000FTHR.** The board has an integrated **MAX32625PICO** debug adapter. It runs DAPLink firmware, so when you plug it in it enumerates (shows up on USB) as three things: a CMSIS-DAP probe, a serial port and a drive named DAPLINK.

The drive is the part that's new. Copying a binary to it programs the target. According to Analog Devices' board documentation, dropping a file named \`erase.act\` on the drive mass-erases the target. Holding SW5 while plugging in puts the *adapter* into MAINTENANCE mode, which is for updating the adapter's own firmware.

The eCTF competition flows relied on this. The 2024 reference flow used the drag-and-drop path to install the competition bootloader. The 2025 flow likewise required the MITRE bootloader to be on the board before team firmware could be flashed through it. In both years the board enters update mode when it is reset with SW1 (or, in 2024, the breakout board's Bootloader Button) held, and the LED blinks blue (2024 and 2025 rules, bootloader pages).

**MSPM0L2228.** TI's debug-probe documentation for the MSPM0 SDK lists the XDS110 alongside SEGGER, PEmicro and Lauterbach probes. Upstream OpenOCD has a board file that pairs \`interface/xds110.cfg\` with the MSPM0 target.

Which probe you have depends on the board:

- TI's LP-MSPM0L2228 LaunchPad has an XDS110 on board, with a back-channel UART over the same USB cable.
- The 2026 eCTF board is a different board. It's the custom MSP-LITO-L2228, which is not sold and has no probe on it. Per the 2026 rules you connect an **external XDS110** with eight female-to-female jumper wires, matching the silkscreen labels on both ends, and it enumerates as a serial device.

The rules describe the LaunchPad as "largely interchangeable" for teams that buy extra boards.

Development boards arrive without a bootloader. The 2026 flow flashes MITRE's insecure bootloader with **TI UniFlash** through the XDS110 (a separate image exists for LaunchPad boards), and team firmware then goes in through that bootloader with the eCTF tools.

**Original ESP32.** This chip has no on-chip USB. Use an external JTAG probe on GPIO12 to GPIO15, such as an FT2232H-based ESP-Prog, or a development board that has one built in.

**ESP32-S3 / C3 / C6.** These use the built-in USB Serial/JTAG controller. Connect USB to the chip's own USB pins. Many boards have a second connector for this, separate from the one that goes to a USB-UART bridge.`,
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: the DAPLINK drive and the board buttons',
        md: `The DAPLINK drive looks like a USB stick, and it's easy to forget that the files you drop on it act on the target.

- Copying a binary to the drive reprograms the target, and copying \`erase.act\` mass-erases it. A mass erase removes everything in flash, including a bootloader such as the eCTF one, which you would then have to install again by the procedure in that year's rules.
- Holding SW5 while you plug in puts the *adapter* into MAINTENANCE mode, which is for updating the adapter's own firmware. Load only the image the board's vendor publishes for that adapter, so you don't lose the on-board probe you depend on.
- Before you do any of these, keep a copy of what is on the target now. The next lesson shows how to read the whole flash into a file with OpenOCD.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'You have a MAX78000FTHR and want to update the firmware of its on-board MAX32625PICO adapter. Which action is the right one?',
            kind: 'arch',
            choices: [
              {
                t: 'Hold SW5 while plugging the board in',
                ok: true,
                why: "That puts the adapter, not the MAX78000, into MAINTENANCE mode, which exists to update the adapter's own firmware.",
              },
              {
                t: 'Copy erase.act to the DAPLINK drive',
                why: "That file tells the adapter to mass-erase the target. It wipes the MAX78000's flash and leaves the adapter as it was.",
              },
              {
                t: 'Hold SW1 while resetting the board',
                why: "In the eCTF flows that enters the bootloader's update mode on the target. It concerns the MAX78000's firmware, not the adapter's.",
              },
              {
                t: 'Copy the adapter image to DAPLINK',
                why: 'In normal mode, a binary copied to the drive is programmed into the target. The adapter takes new firmware of its own only in a separate mode.',
              },
            ],
          },
        ],
      },
      {
        t: 'ascii',
        text: `  Probe side                         Target side
  ----------                         -----------
  GND     ------------------------   GND          always; more than one ground wire if possible
  VTref   <-----------------------   VDD (I/O)    target tells the probe its voltage
  SWCLK   ----------------------->   SWCLK
  SWDIO   <---------------------->   SWDIO
  nRESET  ----------------------->   nRESET       needed for connect-under-reset
  SWO     <-----------------------   SWO          optional, Cortex-M3 and above
  (5V/3V3 supply pin)   leave open unless the target has no supply of its own`,
        caption: 'The minimum wiring for SWD. For JTAG, replace SWCLK and SWDIO with TCK, TMS, TDI and TDO.',
      },
      `## Worked example: choosing a probe for three situations

Let's apply all of this to three targets and see what each one needs.

**A MAX78000FTHR on your desk.** Use the on-board DAPLink. There's nothing to wire. When you get to OpenOCD, the interface you'll tell it about is CMSIS-DAP.

**A bare Cortex-M0+ on your own PCB, 1.8 V I/O.** Here the voltage decides it. You need a probe whose I/O follows VTref down to 1.8 V, so check the probe's specification for its supported target voltage range. Several low-cost probes are fixed at 3.3 V and must not be used here. On the board, route a 10-pin header with GND, VTref, SWCLK, SWDIO and nRESET.

**An ESP32-C3 module on a breadboard.** Wire a USB connector to GPIO18 (D−) and GPIO19 (D+), and you have console, flashing and JTAG with no probe at all. One caution: if the application reconfigures those two pins, the connection is lost until the next reset into download mode.`,
      {
        t: 'worked',
        title: 'Bringing up an external probe on a 1.8 V board, one check at a time',
        problem: `A custom board has a Cortex-M0+ with 1.8 V I/O and its own supply. Your CMSIS-DAP probe supports targets from 1.65 V to 5.5 V, and it also has a 3.3 V supply output pin. Plan the connection so that nothing is overdriven or back-powered, and so that you would notice a mistake before it does harm.`,
        steps: [
          {
            ask: 'What do you measure first, and how?',
            md: "With the board powered on its own and nothing connected to it, measure the voltage on the VTref pin of the board's debug header with a multimeter. Suppose it reads 1.8 V. That is the level the probe's outputs must match.",
          },
          {
            ask: "Is this probe's range suitable?",
            md: 'The probe supports 1.65 V to 5.5 V, and 1.8 V lies inside that range, 1.8 − 1.65 = 0.15 V above the bottom. So this probe can follow the target down. A probe fixed at 3.3 V would drive its outputs 3.3 − 1.8 = 1.5 V above the target\'s rail, into pins not rated for it, so that kind is ruled out here.',
          },
          {
            ask: "What happens to the probe's 3.3 V supply pin?",
            md: 'It stays unconnected. The board has its own supply, and joining a 3.3 V output to a board whose rail is regulated elsewhere connects two supplies together. VTref is the wire that tells the probe about the target.',
          },
          {
            ask: 'In what order do you connect?',
            md: 'Power both sides off. Connect GND first, then VTref, then SWCLK, SWDIO and nRESET, the minimum SWD wiring shown earlier. Check each one against the schematic before you power up.',
          },
          {
            ask: 'How do you confirm it before you trust the link?',
            md: 'Power the board and measure VTref again, this time at the probe end of the cable: it should still read 1.8 V. Then start the host software at a low adapter speed and check that it reads a sensible ID. All zeros or all ones means stop and recheck the wiring, not raise the speed.',
          },
        ],
        takeaway:
          "Measure the target, compare it with the probe's range, leave the supply pin open, and connect unpowered with ground first. The same checks apply to any probe and any board.",
      },
      {
        t: 'predict',
        q: "A board has an on-board DAPLink probe. You connect an external J-Link to the same target's SWD header and leave the board's USB plugged in. Both probes are idle. What is the likely result when the J-Link tries to connect?",
        choices: [
          {
            t: 'It works normally, because an idle probe does not drive anything',
            why: 'Whether an idle probe lets go of the lines depends on the probe and its firmware. Many keep driving SWCLK and reset, so you can\'t assume "idle" means "disconnected".',
          },
          {
            t: 'A flaky or failed connection: two probes may be driving the same lines',
            ok: true,
            why: 'Two outputs on SWCLK, SWDIO or reset fight each other. Boards that support an external probe give you jumpers or solder bridges to isolate the on-board one.',
          },
          {
            t: 'The target is damaged immediately, because two outputs are shorted',
            why: "Contention between two logic outputs at the same voltage is bad practice and causes malfunctions, but it rarely destroys anything at once. What you'd realistically see is a connection that misbehaves.",
          },
        ],
        reveal: `Check the board's schematic or user guide for how to disconnect the on-board probe. It might be jumpers, a "debug out" mode, or solder bridges you cut.

The same reasoning applies to the UART. An on-board USB serial bridge drives the target's RX pin, so an external adapter on that pin fights it.`,
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Powering the target from two places',
        md: `Some probes have a pin that supplies 3.3 V or 5 V to the target. If the target has its own supply and you connect that pin as well, you've joined two supplies together. It's the same mistake as connecting VCC on a UART adapter.

Wire **VTref**, which is a sense input, and leave any supply output unconnected unless the probe is meant to be the target's only power source.`,
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Why prefer the on-board probe while learning?',
        md: `The on-board probe is already wired correctly, at the right voltage, with reset connected, and the vendor's documentation and configuration files assume you're using it. Each of those is something that can go wrong with an external probe, and while you're learning you want fewer things that can go wrong.

Move to an external probe when you design your own board, when you need more speed or trace, or when you need to debug a target that has no probe of its own.`,
      },
      {
        t: 'exercise',
        prompt: `You must debug a custom board with a Cortex-M4 whose I/O runs at 1.8 V. The firmware reconfigures SWDIO as a GPIO 2 ms after reset. You have a CMSIS-DAP probe that supports 1.65–5.5 V targets. List the **five** connections you need between probe and board, and say which one makes it possible to get in despite the pin remap.`,
        hints: [
          'Start counting with the obvious ones. Two wires carry SWD itself, and one more is the reference that every signal is measured against.',
          'The probe has to be told that the target runs at 1.8 V. Which connection does that?',
          "You can't beat a 2 ms window by hand. You need control of the chip before its firmware starts running.",
        ],
        answer: {
          type: 'text',
          accept: ['[Rr][Ee][Ss][Ee][Tt]', '[Nn][Rr][Ss][Tt]', '[Ss][Rr][Ss][Tt]'],
          nudge: 'Which signal lets the probe hold the chip still while it connects?',
        },
        solution: `The five connections are GND, VTref (to the 1.8 V I/O rail), SWCLK, SWDIO and **nRESET**.

The reset line is the one that defeats the remap. Here's the sequence: the probe asserts reset, begins the SWD connection, sets the core to halt on reset, and releases the line. The core stops at the first instruction, which is before the code that reconfigures the pin. Without nRESET you would have to win a 2 ms race by hand.`,
      },
      `## When the probe itself is the thing that's broken

Here's a situation you'll meet sooner or later: a development board is plugged in and the debug tool reports "no probe found". The message doesn't say where the fault is, so before you touch the target, divide the problem up the way you would any other. Start at the computer and work outwards:

1. **Does USB see the probe?** Use \`lsusb\` on Linux or Device Manager on Windows. If nothing is listed, the fault is the cable (many USB cables are charge-only), the port, or the probe's own firmware.
2. **Does the OS let your user open it?** On Linux a probe typically needs a udev rule. OpenOCD ships a rules file for the probes it supports. If you see "LIBUSB_ERROR_ACCESS", this is the problem.
3. **Is another program holding it?** Look for an IDE, a second OpenOCD, or a vendor flashing tool that's still open.
4. **Is the probe's firmware what the tool expects?** On-board probes can sometimes be reflashed between firmwares (for example DAPLink and a vendor's own), and the tool must match.
5. Only now: **is the target answering?** That's the wiring, power and reset checklist from the previous lesson.

Write down which step failed. "It doesn't connect" is five different problems with five different fixes, and you can only pick the right fix once you know which of the five you have.`,
      {
        t: 'figure',
        caption:
          'The five checks for "no probe found", in order from the computer outwards. Each "no" has its own fix, and only the last one involves the target.',
        svg: `<svg viewBox="0 0 680 320" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Decision flow: USB, permissions, other programs, probe firmware, target">
  <g stroke="currentColor" stroke-width="1.5">
    <rect x="20" y="16" width="340" height="44" rx="6" fill="var(--surface)"/>
    <rect x="20" y="78" width="340" height="44" rx="6" fill="var(--surface)"/>
    <rect x="20" y="140" width="340" height="44" rx="6" fill="var(--surface)"/>
    <rect x="20" y="202" width="340" height="44" rx="6" fill="var(--surface)"/>
    <rect x="20" y="264" width="340" height="44" rx="6" fill="var(--surface)"/>
    <rect x="420" y="16" width="240" height="44" rx="6" fill="var(--warn-soft)"/>
    <rect x="420" y="78" width="240" height="44" rx="6" fill="var(--warn-soft)"/>
    <rect x="420" y="140" width="240" height="44" rx="6" fill="var(--warn-soft)"/>
    <rect x="420" y="202" width="240" height="44" rx="6" fill="var(--warn-soft)"/>
    <rect x="420" y="264" width="240" height="44" rx="6" fill="var(--warn-soft)"/>
    <path d="M360 38h52M360 100h52M360 162h52M360 224h52M360 286h52" fill="none"/>
    <path d="M190 60v12M190 122v12M190 184v12M190 246v12" fill="none"/>
  </g>
  <g fill="currentColor">
    <polygon points="412,33 420,38 412,43"/><polygon points="412,95 420,100 412,105"/>
    <polygon points="412,157 420,162 412,167"/><polygon points="412,219 420,224 412,229"/>
    <polygon points="412,281 420,286 412,291"/>
    <polygon points="185,72 195,72 190,78"/><polygon points="185,134 195,134 190,140"/>
    <polygon points="185,196 195,196 190,202"/><polygon points="185,258 195,258 190,264"/>
  </g>
  <g fill="currentColor" text-anchor="middle">
    <text x="190" y="43">1. Does lsusb list the probe?</text>
    <text x="190" y="105">2. May your user open it?</text>
    <text x="190" y="167">3. Is nothing else holding it?</text>
    <text x="190" y="229">4. Does its firmware suit the tool?</text>
    <text x="190" y="291">5. Does the target answer?</text>
  </g>
  <g fill="currentColor" text-anchor="middle" font-size="13">
    <text x="540" y="43">try another cable and port</text>
    <text x="540" y="105">install the udev rule</text>
    <text x="540" y="167">close the IDE or other OpenOCD</text>
    <text x="540" y="229">match the interface file</text>
    <text x="540" y="291">check power, wiring and reset</text>
    <text x="386" y="32">no</text><text x="386" y="94">no</text><text x="386" y="156">no</text>
    <text x="386" y="218">no</text><text x="386" y="280">no</text>
  </g>
  <g fill="currentColor" font-size="13">
    <text x="200" y="74">yes</text><text x="200" y="136">yes</text>
    <text x="200" y="198">yes</text><text x="200" y="260">yes</text>
  </g>
</svg>`,
      },
      {
        t: 'worked',
        title: 'Sorting out "no probe found", one layer at a time',
        problem: `On a Linux machine, a development board with an on-board CMSIS-DAP probe is plugged in, and OpenOCD reports that it cannot find a matching CMSIS-DAP device. Here is what you find as you work through the checks:

- \`lsusb\` lists nothing with the first cable, and lists the probe with a second cable.
- OpenOCD then prints \`LIBUSB_ERROR_ACCESS\`.
- After you install OpenOCD's udev rules and replug, OpenOCD opens the probe and reports an ID of all ones.

Work out which layer failed at each stage, and what to do about it.`,
        steps: [
          {
            ask: 'The first cable shows nothing in lsusb. Which step is that, and what is the likely cause?',
            md: 'Step 1, USB. Nothing above it can work until the computer sees the device. A second cable fixes it, so the first was most likely a charge-only cable. Label it or throw it away so it does not cost you the same time again.',
          },
          {
            ask: 'LIBUSB_ERROR_ACCESS: which step now?',
            md: "Step 2, permissions. The device is visible, but your user isn't allowed to open it. Installing OpenOCD's udev rules and replugging is the fix, and nothing on the target changes.",
          },
          {
            ask: 'OpenOCD now opens the probe. Which steps does that clear?',
            md: 'Steps 3 and 4. If another program were holding the probe, or its firmware did not match the interface file, OpenOCD could not have opened it and talked to it. The problem has moved past the probe.',
          },
          {
            ask: 'An ID of all ones: where now, and what do you check, in what order?',
            md: 'Step 5, the target. All ones means the probe is reading a line that is never driven low. Check target power and VTref, then ground, then each signal, and only after that lower the adapter speed. This is the first point at which touching the target\'s wiring is the right move.',
          },
        ],
        takeaway:
          "Each fix made sense only at its own layer. Writing down which step failed keeps you from reworking the target's wiring for a problem that was a USB cable.",
      },
      {
        t: 'check',
        questions: [
          {
            q: 'A colleague says the target must be faulty, because the debug tool reports "no probe found". What is the strongest reason to doubt that?',
            kind: 'concept',
            choices: [
              {
                t: 'No probe means no target access yet',
                ok: true,
                why: "Finding the probe happens on the computer's side of the USB cable. The host software has not sent anything to the target yet, so the target's condition cannot be the cause.",
              },
              {
                t: 'Faulty targets always report an ID of all zeros',
                why: 'A faulty or unpowered target can read as zeros or as ones, and only once the probe has been opened. Neither pattern is a rule for every faulty target.',
              },
              {
                t: 'The probe would show a target error on its LED',
                why: 'Probes differ in what their LEDs show, and nothing in this lesson relies on them. The message itself tells you which layer it comes from.',
              },
              {
                t: 'Targets cannot fail while a probe is attached',
                why: 'Targets can fail whether or not a probe is attached. What matters here is which layer the message comes from.',
              },
            ],
          },
        ],
      },
      {
        t: 'refs',
        items: [
          {
            title: 'MAX78000 Feather board documentation (MAX32625PICO, DAPLINK drive, erase.act)',
            url: 'https://github.com/analogdevicesinc/MaximAI_Documentation/blob/main/MAX78000_Feather/README.md',
          },
          {
            title: 'TI MSPM0 SDK: debug and programming tools guide (XDS110)',
            url: 'https://github.com/TexasInstruments/mspm0-sdk/tree/main/docs/english/tools/doc_guide/_sources/doc_guide-srcs',
          },
          {
            title: 'OpenOCD: MSPM0 LaunchPad board file',
            url: 'https://github.com/openocd-org/openocd/blob/master/tcl/board/ti/mspm0-launchpad.cfg',
          },
          {
            title: 'MITRE eCTF 2026 rules: the MSP-LITO-L2228 board and connecting the external XDS110',
            url: 'https://rules.ectf.mitre.org/2026/getting_started/mspm0l2228.html',
          },
          { title: 'TI: LP-MSPM0L2228 LaunchPad (on-board XDS110)', url: 'https://www.ti.com/tool/LP-MSPM0L2228' },
          { title: "TI: XDS110 debug probe user's guide (SPRUI94)", url: 'https://www.ti.com/lit/sprui94' },
        ],
      },
    ],
    quiz: [
      {
        q: 'Where does the knowledge of "how to halt this particular microcontroller" live?',
        kind: 'arch',
        choices: [
          {
            t: 'In the host software and its target configuration',
            ok: true,
            why: "The probe only generates waveforms. It's the host software that knows the chip's debug registers and decides what to shift.",
          },
          {
            t: 'In the probe hardware, which stores a table of supported chips',
            why: 'A generic probe works with thousands of chips it has never heard of. It can do that because all it does is convert USB commands into pin activity.',
          },
          {
            t: "In the firmware being debugged, which answers the probe's requests",
            why: "Debugging has to work when the firmware is broken or missing, so it can't depend on the firmware.",
          },
        ],
      },
      {
        q: 'What does CMSIS-DAP standardise?',
        kind: 'concept',
        choices: [
          {
            t: 'The USB protocol between host software and a debug probe',
            ok: true,
            why: 'Any host tool that speaks CMSIS-DAP can use any probe that implements it, whoever made the tool or the probe.',
          },
          {
            t: 'The pinout and pin pitch of the debug connector on the target board',
            why: 'Connector pinouts are defined separately. CMSIS-DAP covers the conversation between the host and the probe.',
          },
          {
            t: 'The file format that firmware images are distributed in',
            why: 'File formats such as ELF and HEX have nothing to do with how a probe is commanded.',
          },
        ],
      },
      {
        q: 'On a MAX78000FTHR, you copy a .bin file onto the DAPLINK drive. What performs the flash programming?',
        kind: 'arch',
        choices: [
          {
            t: "The MAX32625PICO adapter's firmware, over its debug connection",
            ok: true,
            why: "The adapter is what presents the drive. When you write a file to it, the adapter's firmware turns that into flash operations through the debug port.",
          },
          {
            t: 'A bootloader inside the MAX78000 that reads the USB drive',
            why: "In this setup the target isn't on USB at all. The drive belongs to the separate adapter chip.",
          },
          {
            t: "The host computer's file system driver, which knows the target's flash layout",
            why: 'The host only writes a file to what it believes is a disk. It knows nothing about the target.',
          },
        ],
      },
      {
        q: 'An ESP32-C3 application reconfigures GPIO18 and GPIO19 as ordinary outputs. What is the effect on debugging over the built-in USB Serial/JTAG?',
        kind: 'arch',
        choices: [
          {
            t: "USB is lost: those pins are the controller's D− and D+",
            ok: true,
            why: "The built-in controller needs its two USB pins. If you repurpose them, you disconnect both console and JTAG until the chip is reset into a state where they're USB again.",
          },
          {
            t: 'None, because the JTAG logic uses separate internal wiring',
            why: 'The JTAG logic is internal, but its only route out to the host is through those two USB pins.',
          },
          {
            t: 'Only the serial console is lost; JTAG continues on the same cable',
            why: 'Console and JTAG are one USB device on the same pair of pins, so you lose them together.',
          },
        ],
      },
      {
        q: 'A probe with fixed 3.3 V I/O is connected to a target whose debug pins run at 1.8 V. What is the concern?',
        kind: 'circuit',
        choices: [
          {
            t: '3.3 V is driven into 1.8 V pins, beyond their rating',
            ok: true,
            why: "Too much voltage on an input forward-biases the pin's protection structure, and that can damage the pin or raise the rail.",
          },
          {
            t: 'The connection will just be slower, because the edges take longer',
            why: "Speed isn't what's at stake here. What matters is the absolute maximum voltage the target's pins are rated for.",
          },
          {
            t: 'Nothing, because VTref adapts any probe automatically',
            why: 'VTref only helps on probes that were designed to follow it. A fixed-voltage probe ignores it.',
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ 7
  {
    id: 'dbg-openocd',
    title: 'OpenOCD: from USB probe to a debug server',
    minutes: 50,
    summary:
      'How you tell OpenOCD about your probe and chip with interface, target and board files, what its three servers are for, and the commands that halt the core, read memory and program flash.',
    skills: ['dbg-openocd-run'],
    blocks: [
      `## What OpenOCD is for

You now have a probe wired to a chip. The debugger you'll use is GDB, and there's a gap between the two. GDB understands C, symbols and stack frames, and it knows nothing about SWD, flash controllers or the probe. The probe, as you saw in the last lesson, knows nothing about C.

**OpenOCD** (Open On-Chip Debugger) is the common open-source program that fills that gap. On one side it speaks GDB's remote protocol. On the other it drives the probe. And it knows the chip well enough to halt it and to erase and write its flash.

OpenOCD works with many probes and many chips, and you pay for that flexibility in configuration: you must tell it which probe, which transport and which chip.`,
      `## How you configure OpenOCD and talk to it

### Three kinds of configuration file

OpenOCD is configured with scripts written in a language called Tcl. You load each one with \`-f\`, and OpenOCD searches for them under its \`scripts\` directory. They come in three kinds, one directory each:

| Directory | Describes | Example |
|---|---|---|
| \`interface/\` | The **probe**: which USB driver, which pins | \`interface/cmsis-dap.cfg\`, \`interface/xds110.cfg\` |
| \`target/\` | The **chip**: its TAPs or DAP, the core type, RAM work area, flash driver | \`target/ti/mspm0.cfg\` |
| \`board/\` | A **specific board**: includes the right interface and target files and adds reset wiring and quirks | \`board/ti/mspm0-launchpad.cfg\` |

If a board file exists for your hardware, use it, because it already picks the right interface and target files for you. Otherwise give an interface file and then a target file, in that order.

### Three servers

OpenOCD doesn't do its work and exit. Once it's running, it stays up and waits for other programs to connect to it. It listens on three TCP ports (these are the defaults, and each one is configurable):

| Port | Server | For |
|---|---|---|
| **3333** | GDB remote protocol | \`target extended-remote :3333\` from GDB |
| **4444** | Telnet command line | Typing OpenOCD commands by hand |
| **6666** | Tcl RPC | Scripts and tools sending commands programmatically |

While those servers wait, OpenOCD keeps running in its terminal and prints a log. That log is your first diagnostic. When something goes wrong, read it before you read anything else.

### Commands worth knowing

These are the commands you'll type on the telnet port, or send from GDB as you'll see later. You don't need them all at once, but it helps to know what's available:

| Command | Effect |
|---|---|
| \`init\` | Connect to the probe and examine the target. Implied at the end of startup |
| \`targets\` | List targets and their state (halted, running) |
| \`halt\` / \`resume\` | Stop / continue the core |
| \`reset halt\` | Reset the chip and stop it at the first instruction |
| \`reset run\` / \`reset init\` | Reset and run / reset, halt and run the board's init script |
| \`reg\` | Show core registers (target must be halted) |
| \`mdw addr [count]\` | Memory display, 32-bit words. \`mdh\` 16-bit, \`mdb\` bytes |
| \`mww addr value\` | Memory write, 32-bit word. \`mwh\`, \`mwb\` likewise |
| \`flash banks\`, \`flash info 0\` | What flash OpenOCD knows about |
| \`flash write_image erase file [offset]\` | Erase the needed sectors and program a file |
| \`program file verify reset exit\` | A convenience wrapper: flash, verify, reset, quit |
| \`dump_image file addr size\` | Read target memory into a file on the host |
| \`adapter speed kHz\` | Set the debug clock |
| \`transport select swd\` | Choose SWD or JTAG, before \`init\` |

One thing about \`mdw\` and \`mww\` deserves care. They read and write **any** address the debug port can reach: RAM, flash, and peripheral registers.

For peripheral registers, that means a read can have side effects, exactly as it would if your code did the read. A UART data register pops a byte when it's read, and some status flags clear on read. The peripheral can't tell your debugger's read from the firmware's.`,
      {
        t: 'figure',
        caption:
          'OpenOCD between its clients and the hardware: GDB, a person on telnet and scripts each use their own port (the defaults are shown), and the configuration files tell OpenOCD which probe and which chip it is driving.',
        svg: `<svg viewBox="0 0 700 240" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="GDB, telnet and Tcl clients connect to OpenOCD ports, which drives the probe and the target">
  <g stroke="currentColor" stroke-width="1.5">
    <rect x="10" y="30" width="120" height="44" rx="6" fill="var(--surface)"/>
    <rect x="10" y="100" width="120" height="44" rx="6" fill="var(--surface)"/>
    <rect x="10" y="170" width="120" height="44" rx="6" fill="var(--surface)"/>
    <rect x="230" y="14" width="200" height="212" rx="8" fill="none"/>
    <rect x="244" y="62" width="172" height="34" rx="4" fill="var(--copper-soft)"/>
    <rect x="244" y="112" width="172" height="34" rx="4" fill="var(--copper-soft)"/>
    <rect x="244" y="162" width="172" height="34" rx="4" fill="var(--copper-soft)"/>
    <rect x="470" y="100" width="76" height="44" rx="6" fill="var(--surface)"/>
    <rect x="616" y="100" width="76" height="44" rx="6" fill="var(--surface)"/>
    <path d="M130 52h92M130 122h92M130 192h92M430 122h32M546 122h62" fill="none"/>
  </g>
  <g fill="currentColor">
    <polygon points="222,47 230,52 222,57"/><polygon points="222,117 230,122 222,127"/>
    <polygon points="222,187 230,192 222,197"/><polygon points="462,117 470,122 462,127"/>
    <polygon points="608,117 616,122 608,127"/>
  </g>
  <g fill="currentColor" text-anchor="middle">
    <text x="70" y="57">GDB</text>
    <text x="70" y="127">you, on telnet</text>
    <text x="70" y="197">a script (Tcl)</text>
    <text x="330" y="42" font-weight="600">OpenOCD</text>
    <text x="330" y="84">interface/: the probe</text>
    <text x="330" y="134">target/: the chip</text>
    <text x="330" y="184">board/: a whole kit</text>
    <text x="508" y="127">probe</text>
    <text x="654" y="127">target</text>
  </g>
  <g fill="currentColor" text-anchor="middle" font-size="13">
    <text x="176" y="44">:3333</text>
    <text x="176" y="114">:4444</text>
    <text x="176" y="184">:6666</text>
    <text x="450" y="112">USB</text>
    <text x="581" y="112">SWD/JTAG</text>
  </g>
</svg>`,
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: writing registers from the debugger',
        md: `\`mww\` and its relatives write whatever you type to whatever address you give, with no check that it makes sense for the board.

- Before you write a GPIO or peripheral register on real hardware, find out from the schematic what that pin or peripheral is connected to. Turning on an output can drive a pin that something else is also driving, or switch on a load.
- Read first with \`mdw\`, change only the bits you mean to change, and write the result back, so you don't clear the register's other bits by accident.
- Reads can have side effects too, so keep \`mdw\` away from the data registers of peripherals that are in use.
- Practise unfamiliar writes on the simulated target later in this lesson before you try them on a board.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'In the telnet session you type `reg`, and OpenOCD refuses because the target is running. You want to see the registers of the program as it is now. Which command do you type first?',
            kind: 'code',
            choices: [
              {
                t: '`halt`',
                ok: true,
                why: "It stops the core where it is, so the registers you read afterwards are the running program's. Nothing is reset or initialised again.",
              },
              {
                t: '`reset halt`',
                why: 'This also leaves the core halted, but only after a reset, so the registers show the reset state and the state you wanted is gone.',
              },
              {
                t: '`init`',
                why: 'That connects to the probe and examines the target, which already happened at the end of startup. It does not stop the core.',
              },
              {
                t: '`reset init`',
                why: "This resets the chip and runs the board's init script, which loses the current state just as a plain reset does.",
              },
            ],
          },
          {
            q: 'Which of these telnet commands can change what the hardware is doing, and so needs the same care as a line of firmware?',
            kind: 'arch',
            choices: [
              {
                t: '`mww` to a peripheral register',
                ok: true,
                why: 'A write through the debug port is a real bus write. If the register controls a pin or a peripheral, the hardware acts on it as if the firmware had written it.',
              },
              {
                t: '`targets`, to list targets and their state',
                why: 'This reports what OpenOCD knows about each target. It sends nothing that changes the chip.',
              },
              {
                t: '`flash banks`, to list flash regions',
                why: 'This lists the flash regions OpenOCD knows about from its configuration. It does not erase or write anything.',
              },
              {
                t: '`reg`, on a target that is halted',
                why: 'Reading the core registers of a halted core shows their values. It does not change them or restart the program.',
              },
            ],
          },
        ],
      },
      {
        t: 'callout',
        kind: 'why',
        title: 'Why reset halt?',
        md: `If you attach to a running program, you see wherever it happens to be at that moment, with the peripherals in an unknown state. \`reset halt\` gives you a defined starting point instead: the core is stopped at its reset vector and nothing has been initialised.

Flash programming is done from this state for a related reason. The code that would otherwise be running might disable the debug pins, enter a low-power mode, or be overwritten while it's executing.`,
      },
      `## Three platforms, three OpenOCD builds

Before you run OpenOCD on real hardware, you need to know that "OpenOCD" isn't one program. There's the **upstream** project, which is the main open-source one, and there are vendor **forks**: copies maintained by a chip vendor that carry support not yet (or never) merged upstream.

Using the wrong build is a common reason for "unknown target" errors. So for each course platform, the first question is which build to use.

### MSPM0L2228: upstream OpenOCD

Upstream OpenOCD contains a flash driver for the MSPM0L and MSPM0G families, with part-table entries for the MSPM0L2228, and a LaunchPad board file that uses the XDS110 interface.

For the 2026 eCTF board (MSP-LITO-L2228 with an external XDS110), the 2026 rules give the two-file form, \`-f interface/xds110.cfg -f target/ti/mspm0.cfg\`. They say a recent pre-release OpenOCD is needed, and they document OpenOCD for **debugging only**.

Flashing in that competition is not done with OpenOCD. The bootloader is installed with UniFlash, the board is put in update mode by holding S2 (PB21) during reset (LED D1 on PB14 flashes red), and firmware is loaded with \`uvx ectf hw <port> flash ...\`.

Keep that in mind when you read the second command below. The one-shot \`program\` line is the general OpenOCD mechanism for a board with no bootloader in the way, such as a LaunchPad you're using alone. On a board that carries the eCTF bootloader, it would overwrite that bootloader.`,
      {
        t: 'code',
        lang: 'sh',
        status: 'reviewed',
        caption:
          'MSPM0 with an XDS110, using upstream OpenOCD. These commands were written against the files in the OpenOCD repository and the 2026 eCTF rules, and were not run on a board here. You need an OpenOCD build recent enough to include the mspm0 driver.',
        code: String.raw`openocd -f board/ti/mspm0-launchpad.cfg

# One-shot programming without an interactive session (not the eCTF flashing path):
openocd -f board/ti/mspm0-launchpad.cfg -c "program hsm.elf verify reset exit"`,
        explain: [
          {
            lines: '1',
            md: 'The board file pulls in `interface/xds110.cfg` and `target/ti/mspm0.cfg`. Those are the same two files the 2026 eCTF rules name directly for an external XDS110. Once it has connected, OpenOCD waits for GDB on port 3333 and telnet on port 4444.',
          },
          {
            lines: '4',
            md: '`-c` runs a command after the configuration has loaded. Here the command is `program`, which does the whole job in one go: it halts the chip, erases and writes the loadable segments of the ELF at the addresses given in the file, reads them back to verify, resets and exits.',
          },
        ],
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: before a one-shot program',
        md: `The \`program\` line erases and rewrites flash in one go, then resets the chip. Before you run it on a board:

1. Check what is on the board now. If it carries a bootloader you need, such as the eCTF one, \`program\` would overwrite it, so use the route the bootloader's documentation gives instead.
2. Keep a copy of the current flash with \`dump_image\` (later in this lesson), and keep a known-good image for the board, so you have something to go back to.
3. Confirm that the configuration matches the chip. With a target file meant for a different chip, the flash driver and memory layout are wrong, and the write fails or damages the image.
4. Leave \`verify\` in the command, so a write that did not take is reported straight away.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: "You are working on a 2026 eCTF board that already has the MITRE bootloader installed, and you want to put your team's firmware on it. Which route matches the rules as this lesson describes them?",
            kind: 'concept',
            choices: [
              {
                t: 'Update mode, then `uvx ectf hw <port> flash`',
                ok: true,
                why: 'In that flow the bootloader takes team firmware through the eCTF tools after the board is reset into update mode. OpenOCD is documented there for debugging only.',
              },
              {
                t: "OpenOCD's `program` with verify, reset and exit",
                why: 'That writes the ELF straight into flash through the debug port, and on this board it would overwrite the bootloader the competition relies on.',
              },
              {
                t: 'UniFlash, writing the team image over the XDS110',
                why: 'UniFlash is how the bootloader itself is installed. Writing team firmware the same way goes around the bootloader instead of through it.',
              },
              {
                t: '`dump_image`, then `flash write_image erase`',
                why: 'Reading flash out and writing a file back are debug-port operations, which the rules do not use for loading team firmware. A raw write puts the image in flash without the bootloader taking part.',
              },
            ],
          },
        ],
      },
      `### MAX78000: the MSDK's OpenOCD

The MAX78000 is a case where you need the vendor's build. Analog Devices ships its own OpenOCD as part of the MSDK toolchain, and it comes with the MAX78000 target file. The 2024 eCTF reference environment likewise packaged a custom Analog Devices OpenOCD.

Use that build. Don't expect the stock OpenOCD from your Linux distribution to know the part.`,
      {
        t: 'code',
        lang: 'sh',
        status: 'reviewed',
        caption:
          'MAX78000FTHR through its on-board DAPLink, using the OpenOCD installed with the MSDK. The paths and file names follow the MSDK user guide, so confirm them against your own installation.',
        code: String.raw`# MAXIM_PATH points at the MSDK installation
openocd -s "$MAXIM_PATH/Tools/OpenOCD/scripts" \
        -f interface/cmsis-dap.cfg -f target/max78000.cfg`,
        explain: [
          {
            lines: '2',
            md: '`-s` adds a directory to search for scripts. That way the interface and target files come from the MSDK, so they match the OpenOCD binary you are running.',
          },
          {
            lines: '3',
            md: 'The on-board MAX32625PICO is a CMSIS-DAP probe, which is why this line loads the CMSIS-DAP interface file. The target file describes the Arm core. The RISC-V core is reached through a separate JTAG port and needs a separate setup.',
          },
        ],
      },
      `### ESP32 family: Espressif's OpenOCD

Espressif also maintains a fork, called \`openocd-esp32\`. It's installed with the ESP-IDF tools, and \`idf.py\` knows how to start it for whichever target your project is configured for. So you can either let \`idf.py\` run it for you or run it directly, and the block below shows both.`,
      {
        t: 'code',
        lang: 'sh',
        status: 'reviewed',
        caption:
          'The ESP-IDF wrappers and the equivalent direct invocations. The command and file names were checked against the ESP-IDF v6.1 tree (tools/idf_py_actions/debug_ext.py and docs/en/api-guides/jtag-debugging), and were not run on a board here.',
        code: String.raw`idf.py openocd                 # start Espressif's OpenOCD with the default config for the project's target
idf.py openocd gdb             # ...and a GDB session connected to it
idf.py openocd gdbtui          # ...with GDB's text UI
idf.py openocd --openocd-commands "-f interface/ftdi/esp_ftdi.cfg -f target/esp32.cfg" gdb

# Direct forms, run in an ESP-IDF environment:
openocd -f board/esp32s3-builtin.cfg       # ESP32-S3 built-in USB Serial/JTAG
openocd -f board/esp32c3-builtin.cfg       # ESP32-C3 built-in USB Serial/JTAG
openocd -f board/esp32-wrover-kit-3.3v.cfg # original ESP32 on an ESP-WROVER-KIT (FT2232H on board)
openocd -f interface/ftdi/esp_ftdi.cfg -f target/esp32.cfg   # original ESP32 + ESP-Prog`,
        explain: [
          {
            lines: '1-3',
            md: "`idf.py openocd` runs OpenOCD in the background with a default board file for the project's target (`board/esp32-wrover-kit-3.3v.cfg` for the original ESP32, `board/esp32s3-builtin.cfg` for the S3, `board/esp32c3-builtin.cfg` for the C3), and it prints the arguments it chose so you can see them. Adding `gdb` or `gdbtui` also starts the target's GDB with the project ELF and a generated init file.",
          },
          {
            lines: '4',
            md: "The default only suits one board per chip. If yours is a different one, pass your own arguments with `--openocd-commands`, or set the `OPENOCD_COMMANDS` environment variable. You don't have to worry about the order on the command line, because `idf.py` moves background actions such as `openocd` to the front.",
          },
          {
            lines: '7-8',
            md: 'The "builtin" board files select the on-chip USB JTAG adapter. All you need is a USB cable to the chip\'s USB pins.',
          },
          {
            lines: '9-10',
            md: "For the original ESP32 the probe is an FT2232H wired to GPIO12 to GPIO15. These two lines show the two ways to describe that. A `board/` file names a whole kit. `interface/ftdi/esp_ftdi.cfg` is the adapter file Espressif documents for the ESP-WROVER-KIT and ESP-Prog, and here it is combined with the chip's `target/` file.",
          },
        ],
      },
      `## Worked example: a session over telnet

Let's use the telnet port to see those commands at work. With OpenOCD running against a Cortex-M4 target, open a second terminal and connect to port 4444.

The transcript below is illustrative of what you should see. The addresses are for a part with flash at \`0x1000_0000\`. Read it line by line with the notes underneath, because each reply tells you something about how a Cortex-M starts up.`,
      {
        t: 'code',
        lang: 'text',
        status: 'pseudo',
        caption:
          'An annotated OpenOCD telnet session. This is illustrative: the exact messages vary by version and target.',
        code: String.raw`$ telnet localhost 4444
> reset halt
[max78000.cpu] halted due to debug-request, current mode: Thread
xPSR: 0x01000000 pc: 0x10000228 msp: 0x20020000
> mdw 0x10000000 2
0x10000000: 20020000 10000229
> mdw 0xE000ED00
0xe000ed00: 410fc241
> reg pc
pc (/32): 0x10000228
> resume`,
        explain: [
          {
            lines: '2-4',
            md: 'The core is stopped at the reset handler, before it has executed anything. Even so, `msp` already holds the initial stack pointer and `pc` holds the reset vector with its low bit cleared. The next command shows where those two values came from.',
          },
          {
            lines: '5-6',
            md: 'These are the first two words of the vector table. The first is the initial stack pointer, `0x20020000` (the top of a 128 KB RAM at `0x20000000`). The second is the reset vector, `0x10000229`. Its odd low bit marks Thumb code, so the handler itself is at `0x10000228`, and that is what `pc` shows.',
          },
          {
            lines: '7-8',
            md: '`0xE000ED00` is the CPUID register in the System Control Block. The value `0x410FC241` decodes as implementer `0x41` (Arm) and part number `0xC24` (Cortex-M4). This is how a tool confirms what core it is talking to.',
          },
        ],
      },
      {
        t: 'figure',
        caption:
          'Where the registers after reset halt come from: the first two words of the vector table, using the values of the illustrative telnet session above.',
        svg: `<svg viewBox="0 0 680 195" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Vector table words 0 and 1 become msp and pc">
  <g fill="currentColor" text-anchor="middle" font-weight="600">
    <text x="220" y="30">flash at reset</text>
    <text x="555" y="30">after reset halt</text>
  </g>
  <g stroke="currentColor" stroke-width="1.5">
    <rect x="150" y="50" width="140" height="40" fill="var(--surface)"/>
    <rect x="150" y="90" width="140" height="40" fill="var(--surface)"/>
    <rect x="450" y="53" width="210" height="34" rx="4" fill="var(--copper-soft)"/>
    <rect x="450" y="93" width="210" height="34" rx="4" fill="var(--copper-soft)"/>
    <path d="M290 70h152M290 110h152" fill="none"/>
  </g>
  <g fill="currentColor">
    <polygon points="442,65 450,70 442,75"/><polygon points="442,105 450,110 442,115"/>
  </g>
  <g fill="currentColor" text-anchor="end">
    <text x="140" y="75">0x10000000</text>
    <text x="140" y="115">0x10000004</text>
  </g>
  <g fill="currentColor" text-anchor="middle">
    <text x="220" y="75">0x20020000</text>
    <text x="220" y="115">0x10000229</text>
    <text x="555" y="75">msp = 0x20020000</text>
    <text x="555" y="115">pc = 0x10000228</text>
    <text x="370" y="63" font-size="13">copied as is</text>
    <text x="370" y="103" font-size="13">bit 0 cleared</text>
    <text x="340" y="162">0x10000229 is odd because bit 0 marks Thumb code;</text>
    <text x="340" y="184">the pc register never holds that bit</text>
  </g>
</svg>`,
      },
      {
        t: 'predict',
        q: 'A target is running. Without halting it, you type `mdw 0x20000000 4` in the telnet session. On a Cortex-M chip, what happens?',
        choices: [
          {
            t: 'An error, because memory can only be read while halted',
            why: "That's true of the core's own registers, which live inside the processor. Memory is different: it's reached through the MEM-AP, which is a separate bus master.",
          },
          {
            t: 'The four words are displayed, read while the program keeps on running',
            ok: true,
            why: "The MEM-AP accesses the bus independently of the core. Its reads are interleaved with the program's own accesses.",
          },
          {
            t: 'The target halts, the words are read, and it resumes automatically',
            why: "OpenOCD doesn't halt a Cortex-M core for a plain memory read. The debug architecture was designed so that it doesn't have to.",
          },
        ],
        reveal: `Reading memory on a running Cortex-M is normal, and it's useful: you can watch a variable change without stopping the control loop.

There's one thing to watch for. The values are a snapshot of one instant, so a structure that spans several words can be caught half-updated.

Core registers (\`reg\`) are different. They require the core to be halted.`,
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Blaming the target for a configuration problem',
        md: `Read the first error in the OpenOCD log, not the last. Later errors are often only consequences of the first one. Then work out which part of the chain the message is about:

- "unable to find a matching CMSIS-DAP device" and "LIBUSB_ERROR_ACCESS" are about the probe and USB permissions.
- "Error connecting DP: cannot read IDR" is about wiring, power or a locked chip.
- "Unknown flash device" or "invalid command name" means this OpenOCD build doesn't include your chip, so you need the vendor's build or a newer one.

Each has a different fix, and only one of them involves the target.`,
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'OpenOCD or the vendor tool?',
        md: `Vendor tools (UniFlash, esptool, DAPLink drag-and-drop, the IDE's flash button) are the reliable way to *program* a board. For chip-specific configuration such as security settings, they're also the documented route.

OpenOCD is the tool for *debugging* with GDB and for scripted memory access. If you use each one for what it's good at, you avoid most trouble.`,
      },
      {
        t: 'exercise',
        prompt: `After \`reset halt\`, \`mdw 0x00000000 2\` on a Cortex-M0+ target prints \`0x00000000: 20208000 000000c1\`. At what address is the first instruction the core will execute? Give it in hex.`,
        hints: [
          'At reset the core reads two words from the vector table. Look at the two values: which one is an address in flash, and which is an address in RAM?',
          "The second word is the reset vector, and it's odd. Can an instruction start at an odd address on a Cortex-M?",
          "Here's the method: bit 0 of a vector is the Thumb marker, so it isn't part of the address. Clear it and you have the address the pc register will hold.",
        ],
        answer: {
          type: 'text',
          accept: ['^\\s*(0[xX])?0*[cC]0\\s*$'],
          nudge: 'Take the second word and clear its lowest bit.',
        },
        solution: `The reset vector is the second word, \`0x000000C1\`. Clearing the Thumb bit gives **0x000000C0**, and that's where the first instruction is.

The first word, \`0x20208000\`, is the initial stack pointer. It's the top of a 32 KB RAM linked at \`0x20200000\`, which is where TI's linker file places the MSPM0L2228's SRAM.

There's a detail here that's specific to this chip. The datasheet's memory map (SLASF94A, Table 8-4) shows the same 32 KB at \`0x20000000\` (ECC-checked) and \`0x20100000\` (parity-checked) as well, and \`0x20200000\` is the view without error checking. So an initial SP of \`0x20008000\` would also point at real RAM on this chip, and it would tell you the image was linked with a different script.`,
      },
      `## Dumping your own firmware, and what stops others doing it

You've seen that the debug port can read any address. Flash is an address range like any other, so on a development board you own, with debug access open, reading the whole flash takes one command. For a part with 512 KB of flash at \`0x1000_0000\`:

\`\`\`
> reset halt
> dump_image backup.bin 0x10000000 0x80000
\`\`\`

This is a legitimate and useful thing to do. It's how you back up a board before experimenting, and how you confirm what is really programmed. It's also exactly what an attacker does first.

Let's work through what that means for a design that stores an AES key as a C array in flash:

1. The key is in \`backup.bin\`. Finding it is a search problem, and later lessons make that search easy.
2. Encrypting the firmware image for distribution doesn't help. The chip holds the plaintext, and the dump is taken from the chip.
3. What does help is the chip's own mechanism for refusing this command. On an MSPM0L2228 that's the NONMAIN debug-access policy. On Espressif chips, flash encryption makes a raw flash read return ciphertext, and eFuses can disable JTAG. On other parts it's a readout-protection level.
4. You verify the protection with the same command on a locked unit. You should see OpenOCD fail to connect or fail to read, and you should check that the vendor's own tool fails too.

The eCTF competition shows one way to handle this. The flows for the 2024 to 2026 eCTF hardware put a MITRE bootloader between teams and the flash, so that attack-phase firmware can't be read out directly. How that bootloader behaves is defined by each year's rules, which you should read directly.`,
      {
        t: 'worked',
        title: 'Taking a backup you can trust before you change flash',
        problem: `You are about to try a new image on a development board you own. For this example, its datasheet gives 128 KB of flash starting at address \`0x0000_0000\`, and debug access is open. Plan the commands that read the whole flash into a file, check that the file is complete and that the read is stable, and give you a way back.`,
        steps: [
          {
            ask: 'What size do you pass to dump_image, in hex?',
            md: '128 KB is 128 × 1024 = 131,072 bytes, which is `0x20000` in hex. The size argument is a byte count, so that is the number to give.',
          },
          {
            ask: 'Which commands take the dump?',
            md: '`reset halt` first, so no program is running and changing state while you read. Then `dump_image backup.bin 0x0 0x20000`.',
          },
          {
            ask: 'How do you check that the file covers the whole flash?',
            md: 'On the host, `ls -l backup.bin` should show 131,072 bytes. A shorter file means the read stopped early, and that backup is not one to rely on.',
          },
          {
            ask: 'How do you check that the read was stable?',
            md: 'Take a second dump to `backup2.bin` and compare the two with `cmp backup.bin backup2.bin`. Flash should read the same twice in a row. If it does not, suspect the wiring or the adapter speed before you write anything.',
          },
          {
            ask: 'What is the way back if the new image misbehaves?',
            md: 'Write the backup to the same address with `flash write_image erase backup.bin 0x0`, then run `verify_image backup.bin 0x0` to confirm that flash matches the file.',
          },
        ],
        takeaway:
          "Convert the size to bytes before you write it in hex, check the file's length, and read twice and compare. Only a backup you have checked is one you can restore with confidence.",
      },
      {
        t: 'check',
        questions: [
          {
            q: 'You want to back up 256 KB of flash that starts at 0x0800_0000 on a board you own, after `reset halt`. Which command does it?',
            kind: 'code',
            choices: [
              {
                t: '`dump_image backup.bin 0x08000000 0x40000`',
                ok: true,
                why: '256 KB is 256 × 1024 = 262,144 bytes, which is 0x40000. `dump_image` takes the file name, the start address and the size in bytes.',
              },
              {
                t: '`dump_image backup.bin 0x08000000 0x256000`',
                why: 'This treats the decimal 256 as if it were hex and appends three zeros. The size has to be the byte count, 262,144, written in hex.',
              },
              {
                t: '`dump_image backup.bin 0x08000000 0x10000`',
                why: 'That size is 65,536 bytes, a quarter of the flash. The backup would stop at 0x0801_0000 and miss the rest of the image.',
              },
              {
                t: '`mdw 0x08000000 0x40000`',
                why: 'That prints 0x40000 words to the terminal, four times as many bytes as the flash holds, and nothing goes into a file you could restore from.',
              },
            ],
          },
          {
            q: 'A product encrypts its firmware update files, but the decryption key sits in flash as a C array, and the debug port is left open. What does a `dump_image` of the flash give an attacker?',
            kind: 'security',
            choices: [
              {
                t: 'The key, in a form ready to decrypt updates',
                ok: true,
                why: 'The chip holds what it needs in plaintext, and the dump is taken from the chip. Encrypting the update files protects them on their way to the device, not inside it.',
              },
              {
                t: 'Only ciphertext, because the image was encrypted',
                why: 'The encryption applies to the files sent to the device. Once installed, the firmware and its key are stored in a form the chip can use directly.',
              },
              {
                t: 'Nothing, since reading flash needs the update key',
                why: "The debug port reads flash with ordinary bus accesses. No key is involved unless the chip's own protection is turned on.",
              },
            ],
          },
        ],
      },
      `## Practise: OpenOCD commands on the simulated target

Now try the commands yourself. The simulated session below shows OpenOCD's log in terminal 1. In terminal 2 it takes OpenOCD commands through GDB's \`monitor\` prefix, exactly as a real session does.

Its target is the fictional Bench-MCU (flash at \`0x0800_0000\`, GPIO at \`0x4000_0000\`). Of the commands in the table above, it models \`reset halt\`, \`halt\`, \`mdw\`/\`mdh\`/\`mdb\` and \`mww\`.

Work in this order, and predict each result before you press Enter:

1. Type \`target extended-remote :3333\`, then \`monitor reset halt\`. Read the \`pc\` and \`msp\` that OpenOCD reports. The flash is erased, so what must the first two words of the vector table be?
2. Run \`monitor mdw 0x08000000 2\` to check your prediction.
3. Run \`load\`, then the same \`mdw\` again. The two words have changed. From them alone, predict the \`pc\` and \`msp\` that the next \`monitor reset halt\` will print, then run it.
4. Now use the debug port as a bus master, with no firmware running. \`monitor mww 0x40000000 0x20\` makes pin 5 an output (\`GPIO_DIR\`), and a second \`mww\` to \`GPIO_OUT\` at \`0x40000004\` drives it high. Read \`GPIO_OUT\` back with \`mdw\`.

The guided steps in the tool's own task list continue from there into GDB, which the next lesson covers.`,
      {
        t: 'widget',
        name: 'debug-session',
        props: { scenario: 'tour' },
        caption:
          'A simulated OpenOCD and GDB session. For this lesson you only need target extended-remote, load and the monitor commands.',
      },
      {
        t: 'worked',
        title: 'Driving one more pin from the debugger without disturbing the others',
        problem: `On the simulated Bench-MCU, \`GPIO_DIR\` is at \`0x40000000\` and \`GPIO_OUT\` at \`0x40000004\`, with one bit per pin (bit 5 for pin 5, as in the practice steps). After those steps, pin 5 is an output driven high. You now want pin 3 as an output, driven high, without changing pin 5. Work out the reads and writes. (The values read back follow from the practice steps. On real hardware you would read them first in the same way.)`,
        steps: [
          {
            ask: 'What mask selects pin 3?',
            md: 'One bit per pin, so pin 3 is `1 << 3` = `0x08`. Pin 5, for comparison, is `0x20`.',
          },
          {
            ask: 'What do you read first, and why?',
            md: '`mdw 0x40000000` and `mdw 0x40000004`. After the practice steps both read `0x00000020`. If you wrote `0x08` straight into either register, you would clear bit 5 and switch pin 5 off, which you did not mean to do.',
          },
          {
            ask: 'Which register do you write first, and with what value?',
            md: 'Set the output level first, while pin 3 is still an input: `mww 0x40000004 0x28` (that is `0x20 | 0x08`). The latch now holds a 1 for pin 3, but nothing is driven yet.',
          },
          {
            ask: 'And then?',
            md: '`mww 0x40000000 0x28` makes pin 3 an output as well. Its latch bit is already 1, so the pin goes straight to high, with no short low pulse in between.',
          },
          {
            ask: 'How do you confirm the result?',
            md: 'Read both registers back with `mdw`: each should show `0x00000028`. On a real board you would also measure the pin, because a register tells you what you asked for and the pin tells you what happened.',
          },
        ],
        takeaway:
          'Read, OR in the new bit, write back, and set the level before the direction. On a real board the same order keeps a pin from glitching and keeps the other pins as they were.',
      },
      {
        t: 'exercise',
        prompt: `In the simulated session, after \`monitor reset halt\` on the **erased** chip, OpenOCD reports a \`pc\` that is not a flash address at all. Read it from the log. What value is it, and why is that the value? Enter the \`pc\` in hex.`,
        hints: [
          'Erased NOR flash reads as all ones. So what does the core load as its reset vector?',
          'The reset vector it reads back is 0xFFFFFFFF. The pc register never holds the Thumb bit, so what is that value with bit 0 cleared?',
          'Run the two commands from step 1 in the tool, then read the line that starts "xPSR: … pc: … msp: …".',
        ],
        answer: {
          type: 'text',
          accept: ['^\\s*(0[xX])?[fF]{7}[eE]\\s*$'],
          nudge: 'It is the erased reset vector, 0xFFFFFFFF, with bit 0 cleared.',
        },
        solution: `The log shows \`pc: 0xfffffffe\`.

Here's why. The flash is erased, so the core read \`0xFFFFFFFF\` from both vector-table words. The stack pointer became \`0xFFFFFFFC\`, because the low two bits of SP always read as zero. The pc became the vector with its Thumb bit cleared, \`0xFFFFFFFE\`. There is nothing to execute there.

On a real Cortex-M that address is also the core's lockup address, so "pc = 0xfffffffe" in an OpenOCD log is a recognisable sign of a blank or corrupted vector table.

After \`load\` the same two words read \`20010000 08000041\`, and the next reset gives \`msp: 0x20010000\`, \`pc: 0x08000040\`.`,
      },
      {
        t: 'refs',
        items: [
          { title: 'OpenOCD source and bundled configuration files', url: 'https://github.com/openocd-org/openocd' },
          {
            title: 'OpenOCD MSPM0 flash driver',
            url: 'https://github.com/openocd-org/openocd/blob/master/src/flash/nor/mspm0.c',
          },
          {
            title: 'Analog Devices MSDK (toolchain includes an OpenOCD build)',
            url: 'https://github.com/analogdevicesinc/msdk',
          },
          {
            title: 'ESP-IDF (JTAG debugging guide is under docs/en/api-guides/jtag-debugging)',
            url: 'https://github.com/espressif/esp-idf',
          },
          {
            title: "OpenOCD User's Guide",
            url: 'https://openocd.org/doc/',
            note: 'Not load-tested from this project.',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'Which pair of files does OpenOCD need when no board file exists for your hardware?',
        kind: 'concept',
        choices: [
          {
            t: 'An interface file for the probe, then a target file',
            ok: true,
            why: 'The interface file selects the probe driver, and the target file describes the chip. The interface file goes first because the target file may depend on the transport.',
          },
          {
            t: 'The firmware ELF and the linker script that placed its sections',
            why: "OpenOCD doesn't need either of those to connect. It works from descriptions of the probe and the chip, and it doesn't need to know anything about your program.",
          },
          {
            t: "A GDB init file and the udev rules file for the probe's USB IDs",
            why: "The first helps GDB and the second sorts out USB permissions. Neither one tells OpenOCD what hardware it's driving.",
          },
        ],
      },
      {
        q: 'GDB should connect to which default OpenOCD port?',
        kind: 'concept',
        choices: [
          {
            t: '3333',
            ok: true,
            why: 'By default, 3333 is the port where OpenOCD serves the GDB remote protocol for the first target.',
          },
          {
            t: '4444',
            why: "That port is the command line for a person. It expects typed OpenOCD commands, and it can't make sense of GDB's packet protocol.",
          },
          { t: '6666', why: "That port accepts Tcl commands from scripts. GDB can't speak to it." },
        ],
      },
      {
        q: 'Why is flash normally programmed after `reset halt` and not on a running target?',
        kind: 'arch',
        choices: [
          {
            t: 'A freshly reset, halted core cannot interfere with the operation',
            ok: true,
            why: 'To program flash, the debugger needs exclusive, predictable control of the flash controller and a stable debug connection. A halted core gives it both.',
          },
          {
            t: 'Flash memory can only be written while the CPU clock is stopped by the debugger',
            why: 'The flash controller needs clocks to operate. What has to stop is the *program*, and the clock keeps running.',
          },
          {
            t: 'It makes programming faster, because the bus is not shared',
            why: "The speed is set by the flash and the probe. The reason has to do with whether the operation is correct and safe, and speed doesn't come into it.",
          },
        ],
      },
      {
        q: 'OpenOCD prints "Error: unable to find a matching CMSIS-DAP device". Where is the fault?',
        kind: 'concept',
        choices: [
          {
            t: 'Between the host and the probe: USB, permissions or the interface file',
            ok: true,
            why: "OpenOCD never got as far as the target. It couldn't open the probe itself.",
          },
          {
            t: "In the target's flash contents, which hold the probe's identity",
            why: 'At this point nothing has been read from the target. The message is about finding a USB device.',
          },
          {
            t: "In the SWD wiring between the probe and the target's debug port pins",
            why: 'Wiring faults show up later, after the probe has been opened, as failures to read the debug port.',
          },
        ],
      },
      {
        q: 'You run `mdw` on a UART receive-data register while debugging a serial driver. Why might the driver then miss a byte?',
        kind: 'arch',
        choices: [
          {
            t: 'The read itself removes the byte from the receiver',
            ok: true,
            why: "The debug port performs a real bus read, and a peripheral can't tell it apart from a read by the CPU.",
          },
          {
            t: "mdw halts the UART's clock for the duration of the read",
            why: "A memory read doesn't touch any clocks. The effect is the same as if the firmware had read the register one extra time.",
          },
          {
            t: 'The debugger overwrites the register with zero after reading it',
            why: 'A display command only reads. The data is consumed by the read itself, which is how the peripheral is designed to behave.',
          },
        ],
      },
      {
        q: 'A stock distribution OpenOCD reports that it cannot find `target/max78000.cfg`. What is the right response?',
        kind: 'concept',
        choices: [
          {
            t: 'Use the OpenOCD build shipped with the MSDK',
            ok: true,
            why: "Vendor builds carry support that the installed upstream package doesn't have, and they come with script files that match.",
          },
          {
            t: 'Use a target file for a different Cortex-M4 chip instead',
            why: 'OpenOCD would recognise the core, but the flash driver and memory layout would be wrong, so programming would fail or damage the image.',
          },
          {
            t: 'Conclude that the MAX78000 does not support debugging',
            why: "The chip has a standard Arm debug port. What's missing is software support in that particular build.",
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ 8
  {
    id: 'dbg-gdb',
    title: 'GDB on a remote target',
    minutes: 60,
    summary:
      'How to connect GDB to a chip, why breakpoints in flash are a limited resource, and how to use watchpoints, stepping, memory and register commands. We finish with what changes when the code is optimised.',
    skills: ['dbg-gdb-drive'],
    blocks: [
      `## What a debugger adds to printf

Some bugs are slow to find with \`printf\`. Here's one. A variable called \`armed\` in a 12,000-line firmware is supposed to be zero. Something sets it to a nonzero value, and no line of code assigns to it that way.

You can add \`printf\` calls, and they'll show that the variable is zero before some function and nonzero after it. Then you narrow it down, and each rebuild-flash-run cycle takes a minute. That's a long search.

A **debugger** answers the question directly. It stops the processor on a condition you choose, such as a write to one memory location, and shows you the call stack, variables, registers and memory at that instant. For the \`armed\` bug, it stops the processor at the instant that memory location is written and shows the call stack, so you see who did it.

GDB is the debugger we'll use. With a **remote target** it does all of this for firmware running on a chip, working through the OpenOCD server you set up in the last lesson.`,
      `## The commands you need, from connecting to inspecting

### Connecting: the first session, in order

GDB runs on your computer, and it needs two things. The first is the **ELF file**, which gives it symbols and source-line information. The second is a **remote target**, which gives it the actual memory and registers.

Use the GDB that was built for the target's architecture: \`arm-none-eabi-gdb\` (or \`gdb-multiarch\`) for Cortex-M, \`xtensa-esp32-elf-gdb\` or \`riscv32-esp-elf-gdb\` for Espressif chips.

A typical start looks like this:

\`\`\`
arm-none-eabi-gdb build/firmware.elf
(gdb) target extended-remote :3333
(gdb) monitor reset halt
(gdb) load
(gdb) break main
(gdb) continue
\`\`\`

Three of those commands are new:

- \`target extended-remote :3333\` connects to OpenOCD's GDB server. (\`target remote :3333\` also works. The extended form keeps GDB attached if the program is restarted.)
- \`monitor <cmd>\` passes a command straight through to OpenOCD. Anything you could type on port 4444 works after \`monitor\`.
- \`load\` writes the ELF's loadable sections to the target through OpenOCD's flash driver. If the firmware is already flashed you can skip it, but then be sure the ELF matches what is on the chip. A mismatched ELF gives you breakpoints on the wrong lines and nonsense variable values.

A first session is always the same moves in the same order. At each step, check that you see the stated result before you go on, because each step depends on the one before it.

| Step | Where | You type | You should see | If you do not |
|---|---|---|---|---|
| 1 | terminal 1 | \`openocd -f …\` | the probe found, an ID, the breakpoint count, "Listening on port 3333 for gdb connections" | classify the first error in the log (previous lesson) |
| 2 | terminal 2 | \`arm-none-eabi-gdb build/firmware.elf\` | "Reading symbols from …" | "No symbol table": wrong file, or built without \`-g\` |
| 3 | GDB | \`target extended-remote :3333\` | "Remote debugging using :3333" | "Connection refused": OpenOCD has exited or uses another port |
| 4 | GDB | \`monitor reset halt\` | OpenOCD's "halted due to debug-request" line with \`pc\` and \`msp\` | reset line, wiring, or firmware that disables the debug pins |
| 5 | GDB | \`load\` | one "Loading section" line per loadable section, then "Start address" | flash driver or write protection |
| 6 | GDB | \`monitor reset halt\` again | \`msp\` = word 0 of the vector table, \`pc\` = word 1 with bit 0 cleared | the image is not where the core looks for its vectors |
| 7 | GDB | \`break main\`, \`continue\` | "Breakpoint 1, main () at file.c:NN" | out of hardware breakpoints, or the startup code never reaches \`main\` |

Step 6 is the one people leave out, so let's see why it's there. \`load\` sets the program counter to the ELF's entry point, but the stack pointer still holds whatever it had before the new image existed. Only a reset makes the core read **both** from the new vector table.

**A worked case.** The transcript below is illustrative, for a part with flash at \`0x1000_0000\` and 128 KB of RAM at \`0x2000_0000\`. Your addresses and messages will differ.

\`\`\`
(gdb) target extended-remote :3333
Remote debugging using :3333
(gdb) monitor reset halt
[max78000.cpu] halted due to debug-request, current mode: Thread
xPSR: 0x01000000 pc: 0x10000228 msp: 0x20020000
(gdb) load
Loading section .text, size 0x4a30 lma 0x10000000
Loading section .data, size 0x200 lma 0x10004a30
Start address 0x10000228, load size 19504
(gdb) monitor reset halt
xPSR: 0x01000000 pc: 0x10000228 msp: 0x20020000
(gdb) x/2xw 0x10000000
0x10000000:	0x20020000	0x10000229
(gdb) break main
Breakpoint 1 at 0x10000a54: file main.c, line 41.
(gdb) continue
Breakpoint 1, main () at main.c:41
\`\`\`

There are three things to read off that transcript.

First, the two vector-table words explain the registers. \`msp\` is word 0, and \`pc\` is word 1 (\`0x10000229\`) without its Thumb bit.

Second, the load size is the sum of the sections: \`0x4A30 + 0x200 = 0x4C30\` = 19,504 bytes. Notice that \`.data\` is loaded at a **flash** address although its variables live in RAM. The startup code copies it from flash to RAM, which is why a global reads as garbage or zero until execution has passed the start-up code.

Third, the breakpoint address is in flash, so it must be a hardware breakpoint. That's the next topic.

### Breakpoints: software and hardware

How does a debugger make the processor stop at a chosen line? One way is a **software breakpoint**. The debugger overwrites an instruction in memory with a special breakpoint instruction (\`BKPT\` on Arm). When the core executes it, the core halts, and the debugger puts the original instruction back. That requires the code to be in **writable memory**.

Firmware runs from **flash**, which can't be modified by an ordinary write. So for code in flash the debugger uses a **hardware breakpoint**: a comparator inside the core's debug unit that watches the program counter and halts the core on a match.

Comparators are real circuits, so their number is small and fixed by the chip designer:

- A Cortex-M4 commonly has six, and a Cortex-M0+ can have at most four.
- The original ESP32 has two. ESP-IDF's headers give 2 breakpoints and 2 watchpoints for the ESP32 and ESP32-S3, and 8 of each for the ESP32-C3.

To find the number for your chip, check its documentation, or read OpenOCD's log, which reports the count when it examines the target.

Espressif's OpenOCD additionally emulates a number of flash breakpoints by rewriting flash, so on those chips running out looks different. The JTAG guide notes that with every breakpoint in use, \`next\` behaves like \`step\`.

You don't usually have to pick the kind yourself. GDB chooses automatically when OpenOCD gives it a memory map that marks flash as read-only, and you can force the choice with \`hbreak\`. When you run out, GDB says so ("cannot insert hardware breakpoint"), and the fix is to delete some. \`tbreak\` sets a temporary breakpoint that frees its comparator after one hit.

### Watchpoints

A breakpoint stops on an instruction address. A **watchpoint** halts on a data access instead: a read or write of a particular memory location. It uses a second set of comparators (the DWT unit on Cortex-M).

- \`watch var\` halts when \`var\` is **written** with a new value.
- \`rwatch var\` halts when it is read, and \`awatch var\` halts on either.
- \`watch *(uint32_t *)0x20000418\` watches an address when there is no convenient symbol.

A watchpoint is the direct answer to "who is corrupting this variable?", which is the \`armed\` problem from the start of this lesson. The core stops right after the offending store, and \`bt\` shows who did it.

### Stepping

Once the program is stopped, you'll want to move it forward a little at a time. These commands differ in how far they go and in what they do when the current line calls a function:

| Command | Meaning |
|---|---|
| \`next\` (\`n\`) | Run to the next source line, stepping **over** calls |
| \`step\` (\`s\`) | Run to the next source line, stepping **into** calls |
| \`finish\` | Run until the current function returns, and print its return value |
| \`until\` | Run until a line greater than the current one is reached (useful to leave a loop) |
| \`stepi\` / \`nexti\` | One machine instruction |
| \`continue\` (\`c\`) | Run until the next breakpoint, watchpoint or fault |

### Looking at state

With the program stopped where you want it, these are the commands for seeing what's going on:

| Command | Shows |
|---|---|
| \`bt\` | Backtrace: the chain of calls that led here |
| \`frame N\`, \`up\`, \`down\` | Select a stack frame, so that \`print\` and \`info locals\` refer to it |
| \`info locals\`, \`info args\` | Local variables and arguments of the selected frame |
| \`print expr\`, \`p/x expr\` | Any C expression; \`/x\` for hex, \`/t\` binary, \`/d\` decimal |
| \`info registers\` | Core registers. \`p $pc\`, \`p $sp\`, \`p/x $lr\` for single ones |
| \`x/NFU addr\` | Examine memory: N units, format F, unit size U |
| \`display expr\` | Print an expression every time the program stops |
| \`list\`, \`info line *ADDR\` | Source around the current line; which source line an address belongs to |
| \`disassemble /s\` | Machine code of the current function with source interleaved |

The \`x\` command is worth learning precisely, because you'll use it constantly. Take \`x/8xw $sp\` apart piece by piece: 8 units, in hexadecimal, each one a word (4 bytes), starting at the stack pointer.

The unit letters are \`b\` (1), \`h\` (2), \`w\` (4) and \`g\` (8). Formats include \`x\` hex, \`d\` decimal, \`s\` string and \`i\` instruction. So \`x/4i $pc\` disassembles four instructions at the program counter, and \`x/s buf\` prints a C string.

**Peripherals** are memory as far as the debugger is concerned, so the same command reads them. \`x/1xw 0x40001004\` reads a register, and with a cast you can write one: \`set *(uint32_t *)0x40001004 = 0x20\`. That means you can turn an LED on from the debugger to prove the wiring before any driver exists.

IDEs add named peripheral views by loading the vendor's SVD file. Underneath, it's the same memory read.`,
      {
        t: 'figure',
        caption:
          'Two ways to stop at an instruction: a software breakpoint overwrites the instruction in RAM, while code in flash needs one of a few hardware comparators, so keep one free for stepping (four slots shown, the most a Cortex-M0+ can have).',
        svg: `<svg viewBox="0 0 700 240" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Software breakpoint replaces an instruction in RAM; hardware breakpoints use a few comparators">
  <g fill="currentColor" text-anchor="middle" font-weight="600">
    <text x="170" y="30">software breakpoint (RAM)</text>
    <text x="530" y="30">hardware breakpoints (flash)</text>
  </g>
  <g stroke="currentColor" stroke-width="1.5">
    <rect x="40" y="55" width="260" height="40" rx="4" fill="var(--surface)"/>
    <rect x="40" y="140" width="260" height="40" rx="4" fill="var(--copper-soft)"/>
    <path d="M170 95v37" fill="none"/>
    <rect x="380" y="64" width="300" height="30" rx="4" fill="var(--sig1)" fill-opacity="0.2"/>
    <rect x="380" y="100" width="300" height="30" rx="4" fill="var(--sig1)" fill-opacity="0.2"/>
    <rect x="380" y="136" width="300" height="30" rx="4" fill="var(--sig1)" fill-opacity="0.2"/>
    <rect x="380" y="172" width="300" height="30" rx="4" fill="var(--ok-soft)"/>
  </g>
  <polygon points="165,132 175,132 170,140" fill="currentColor"/>
  <g fill="currentColor" text-anchor="middle">
    <text x="170" y="80">original instruction</text>
    <text x="170" y="165">BKPT</text>
    <text x="530" y="84">1: your breakpoint</text>
    <text x="530" y="120">2: your breakpoint</text>
    <text x="530" y="156">3: your breakpoint</text>
    <text x="530" y="192">4: free, for next's temporary one</text>
  </g>
  <g fill="currentColor" font-size="13">
    <text x="180" y="122">debugger writes over it</text>
    <text x="170" y="210" text-anchor="middle">needs writable memory</text>
    <text x="530" y="54" text-anchor="middle">each comparator matches the PC</text>
    <text x="530" y="226" text-anchor="middle">a Cortex-M0+ has at most four</text>
  </g>
</svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'You have just run `load` and want to start the new image from a clean state. Why is `monitor reset halt` the next command, and not `continue`?',
            kind: 'code',
            choices: [
              {
                t: 'SP still holds its value from before the load',
                ok: true,
                why: '`load` sets the program counter to the entry point but leaves the stack pointer alone. A reset makes the core read both from the new vector table.',
              },
              {
                t: '`continue` would run the old image from RAM',
                why: 'After `load` the new image is in flash and the old one is gone. The problem is a register that the load did not update.',
              },
              {
                t: '`load` leaves flash unverified until a reset',
                why: 'A reset does not verify anything. Comparing flash with the ELF is the job of `compare-sections`.',
              },
              {
                t: 'GDB loses its connection to OpenOCD after `load`',
                why: 'The connection stays up, and you can keep issuing commands, including the reset itself.',
              },
            ],
          },
          {
            q: 'You suspect an interrupt handler reads a flag at 0x20000418 at the wrong moment, and you want the core to stop on that read. Which command do you use?',
            kind: 'code',
            choices: [
              {
                t: '`rwatch *(uint32_t *)0x20000418`',
                ok: true,
                why: 'A read watchpoint halts the core when the location is read, and the cast gives GDB an object of the right size at that address.',
              },
              {
                t: '`watch *(uint32_t *)0x20000418`',
                why: 'That halts on writes that change the value. A read leaves the value as it was, so this does not stop where you want.',
              },
              {
                t: '`hbreak *0x20000418`',
                why: 'A breakpoint compares the program counter, so this stops only if code is executed at that address. The flag is data, not an instruction.',
              },
              {
                t: '`display *(uint32_t *)0x20000418`',
                why: 'This prints the value each time the program stops for some other reason. It never causes a stop by itself.',
              },
            ],
          },
        ],
      },
      {
        t: 'worked',
        title: 'Budgeting hardware breakpoints on a Cortex-M4',
        problem: `Your firmware runs from flash on a Cortex-M4, and OpenOCD's log reports six hardware breakpoint comparators. Your \`.gdbinit\` ends with \`tbreak main\` and \`continue\`. Once at \`main\` you plan to set breakpoints in three drivers and step with \`next\`. Later you want breakpoints in four more functions. How do you keep every command working?`,
        steps: [
          {
            ask: 'How many comparators are in use while the program runs to main?',
            md: '`tbreak main` uses one comparator until it is hit, and then frees it. So during startup, 1 of 6 is in use.',
          },
          {
            ask: 'With three breakpoints set after main, is there room for next?',
            md: 'Three breakpoints use 3 comparators, leaving 6 − 3 = 3. `next` over a call needs one more for its temporary breakpoint at the return address, so the peak is 3 + 1 = 4 of 6. That works.',
          },
          {
            ask: 'What happens if you add the four new breakpoints on top?',
            md: 'That makes 3 + 4 = 7 breakpoints, already more than the 6 comparators, and `next` needs one on top: 8 in total. GDB reports that it cannot insert a hardware breakpoint when it tries to resume.',
          },
          {
            ask: 'How do you fit the plan into six?',
            md: 'Keep one comparator free, which leaves 6 − 1 = 5 for your own use. Disable the three driver breakpoints you are done with (`info breakpoints` shows their numbers, then `disable N` for each), and set the four new ones: 4 in use plus 1 for `next` is 5 of 6. Use `tbreak` for any stop you need only once.',
          },
        ],
        takeaway:
          'Count comparators before you set breakpoints: yours, plus one for whatever stepping needs. On a Cortex-M0+, with at most four, the same budget runs out much sooner.',
      },
      `## Using GDB on real hardware

**.gdbinit.** Typing the connection sequence every session gets tedious. GDB reads commands from a file at startup, so you can put the sequence there and not retype it.

A project-local file must be explicitly allowed (GDB prints the line to add to your home \`.gdbinit\`). The reason is that a debugger that runs commands from any directory it starts in is a security risk.`,
      {
        t: 'code',
        lang: 'text',
        status: 'reviewed',
        caption:
          'A project .gdbinit for a Cortex-M target behind OpenOCD. To use it, start GDB with `arm-none-eabi-gdb build/firmware.elf`.',
        code: String.raw`set confirm off
set pagination off
target extended-remote :3333
monitor reset halt
tbreak main
continue`,
        explain: [
          { lines: '3', md: 'This connects to OpenOCD, which must already be running in another terminal.' },
          {
            lines: '4',
            md: 'This resets the chip through OpenOCD and halts it at the reset vector, so every session starts from the same state.',
          },
          {
            lines: '5-6',
            md: 'These set a temporary breakpoint at `main` and then run to it. On the way, the startup code copies `.data` and clears `.bss`, so your globals are valid by the time you arrive.',
          },
        ],
      },
      `**TUI.** GDB has a text user interface that shows your source while you debug. \`gdb -tui\`, or \`tui enable\` inside GDB, splits the terminal into a source window and a command window. \`layout split\` adds disassembly and \`layout regs\` adds registers. If target output scrambles the screen, \`Ctrl-L\` redraws it.

**ESP-IDF.** \`idf.py openocd gdb\` starts both programs, and the build generates the GDB init file for you. In ESP-IDF v6.1 its connect part is \`target remote :3333\`, \`monitor reset halt\`, \`maintenance flush register-cache\`, \`thbreak app_main\`, \`continue\`.

That's the same procedure as above, with two differences: the temporary breakpoint at \`app_main\` is a hardware one, and there's no \`load\`, because the image was already flashed with \`idf.py flash\`.

FreeRTOS tasks appear as GDB threads. \`info threads\` lists them and \`thread N\` switches between them, so you can take a backtrace of every task.

**Halting stops the core, not the world.** This catches people out. While the core is halted, timers may keep counting, a watchdog may keep running and reset the chip while you read a variable, and the other end of a UART or radio link doesn't wait for you.

Many chips have debug-freeze options for timers and watchdogs, so look for them in the reference manual. Espressif's OpenOCD is expected to take care of the chip's watchdogs while the target is halted (a property of that fork, not checked in this project). If an ESP32 board still resets under the debugger, look at the watchdog options in \`menuconfig\`.`,
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: halting a board that controls something',
        md: `When the core halts, the rest of the chip doesn't. A GPIO output stays at its last level, and a timer generating a signal may keep running unless a debug-freeze option stops it. A pin driving a motor, a heater or a relay stays on for as long as you sit at the prompt, and the control loop that would have switched it off isn't running.

- Before you set a breakpoint in a control loop on real hardware, put the load into a state you can tolerate for minutes: disconnected, or powered from a current-limited bench supply.
- Expect watchdogs to keep counting (see above), so a long halt may end in a reset that the rest of the system then has to cope with.
- A write with \`set\` to a peripheral register acts on the hardware at once. Check on the schematic what a pin drives before you turn it on from the debugger.`,
      },
      `## Worked example: catching a corruption with a watchpoint

Let's go back to the bug from the start of this lesson. The file \`examples/debugging/gdb_practice.c\` is a small **host** program that has it: a variable \`armed\` that becomes nonzero although no line assigns to it that way.

It's a host program so that you can practise the commands with nothing but \`gcc\` and \`gdb\`. The same commands work on a target.

Here's the relevant part of the source. Read the structure layout first, then the copy in \`set_name\`.`,
      {
        t: 'code',
        lang: 'c',
        status: 'host-tested',
        caption:
          'An extract from examples/debugging/gdb_practice.c. It was built with gcc -Wall -Wextra -std=c11 -g -O0 -fno-stack-protector and gave no warnings. When you run it, it prints name=pressure armed=0x0000412d samples=6.',
        code: String.raw`struct sensor_state {
    char    name[8];      /* 8 bytes */
    uint32_t armed;       /* sits directly after name[] in memory */
    uint32_t samples;
};

static struct sensor_state state = { "idle", 0, 0 };

static void set_name(struct sensor_state *s, const char *new_name)
{
    /* BUG: copies the terminating NUL too, and never checks the destination size. */
    memcpy(s->name, new_name, strlen(new_name) + 1);
}

int main(void)
{
    take_samples(&state, 4);
    set_name(&state, "pressure-A");     /* 10 characters + NUL into an 8-byte field */
    ...`,
        explain: [
          {
            lines: '1-5',
            md: 'The fields are laid out in memory in the order they are declared. So `armed` occupies the four bytes immediately after the eight bytes of `name`.',
          },
          {
            lines: '12',
            md: 'This copy writes eleven bytes starting at `name`, which only has room for eight. Bytes 8, 9 and 10 land on `armed`. They are `-`, `A` and the NUL, which is 0x2D, 0x41, 0x00. Read as a little-endian number, that is 0x0000412D.',
          },
        ],
      },
      {
        t: 'figure',
        caption:
          "The 16 bytes of state after the bad copy, as the host session below prints them with x/16xb: the copy runs three bytes past name[] into armed (offsets from the start of the structure).",
        svg: `<svg viewBox="0 0 700 205" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Byte layout of struct sensor_state after the overflow">
  <g fill="currentColor" text-anchor="middle" font-weight="600">
    <text x="190" y="24">name[8]</text>
    <text x="430" y="24">armed</text>
    <text x="590" y="24">samples</text>
  </g>
  <g stroke="currentColor" stroke-width="1.5" fill="none">
    <path d="M32 40v-6h316v6M352 40v-6h156v6M512 40v-6h156v6"/>
    <path d="M30 140h440M30 134v6M470 134v6"/>
  </g>
  <g stroke="currentColor" stroke-width="1">
    <rect x="30" y="50" width="40" height="56" fill="var(--surface)"/>
    <rect x="70" y="50" width="40" height="56" fill="var(--surface)"/>
    <rect x="110" y="50" width="40" height="56" fill="var(--surface)"/>
    <rect x="150" y="50" width="40" height="56" fill="var(--surface)"/>
    <rect x="190" y="50" width="40" height="56" fill="var(--surface)"/>
    <rect x="230" y="50" width="40" height="56" fill="var(--surface)"/>
    <rect x="270" y="50" width="40" height="56" fill="var(--surface)"/>
    <rect x="310" y="50" width="40" height="56" fill="var(--surface)"/>
    <rect x="350" y="50" width="40" height="56" fill="var(--bad-soft)"/>
    <rect x="390" y="50" width="40" height="56" fill="var(--bad-soft)"/>
    <rect x="430" y="50" width="40" height="56" fill="var(--bad-soft)"/>
    <rect x="470" y="50" width="40" height="56" fill="var(--surface)"/>
    <rect x="510" y="50" width="40" height="56" fill="var(--surface)"/>
    <rect x="550" y="50" width="40" height="56" fill="var(--surface)"/>
    <rect x="590" y="50" width="40" height="56" fill="var(--surface)"/>
    <rect x="630" y="50" width="40" height="56" fill="var(--surface)"/>
  </g>
  <g fill="currentColor" text-anchor="middle">
    <text x="50" y="74">70</text><text x="90" y="74">72</text><text x="130" y="74">65</text><text x="170" y="74">73</text>
    <text x="210" y="74">73</text><text x="250" y="74">75</text><text x="290" y="74">72</text><text x="330" y="74">65</text>
    <text x="370" y="74">2d</text><text x="410" y="74">41</text><text x="450" y="74">00</text><text x="490" y="74">00</text>
    <text x="530" y="74">06</text><text x="570" y="74">00</text><text x="610" y="74">00</text><text x="650" y="74">00</text>
  </g>
  <g fill="currentColor" text-anchor="middle" font-size="13">
    <text x="50" y="96">p</text><text x="90" y="96">r</text><text x="130" y="96">e</text><text x="170" y="96">s</text>
    <text x="210" y="96">s</text><text x="250" y="96">u</text><text x="290" y="96">r</text><text x="330" y="96">e</text>
    <text x="370" y="96">-</text><text x="410" y="96">A</text><text x="450" y="96">NUL</text>
    <text x="50" y="124">0</text><text x="90" y="124">1</text><text x="130" y="124">2</text><text x="170" y="124">3</text>
    <text x="210" y="124">4</text><text x="250" y="124">5</text><text x="290" y="124">6</text><text x="330" y="124">7</text>
    <text x="370" y="124">8</text><text x="410" y="124">9</text><text x="450" y="124">10</text><text x="490" y="124">11</text>
    <text x="530" y="124">12</text><text x="570" y="124">13</text><text x="610" y="124">14</text><text x="650" y="124">15</text>
  </g>
  <g fill="currentColor" text-anchor="middle">
    <text x="250" y="162">memcpy writes 11 bytes: offsets 0 to 10</text>
    <text x="350" y="190">armed now reads 0x0000412D; samples (6) is untouched</text>
  </g>
</svg>`,
      },
      {
        t: 'code',
        lang: 'text',
        status: 'host-tested',
        caption:
          "A real GDB session on the x86-64 host build. The output is trimmed, and the addresses will differ on your machine. On a microcontroller the addresses would be in RAM at 0x2000_0000-style locations, and the memcpy frame would be the C library's Arm implementation.",
        code: String.raw`(gdb) break set_name
Breakpoint 1 at 0x119d: file gdb_practice.c, line 23.
(gdb) run
Breakpoint 1, set_name (s=0x555555558010 <state>, new_name=0x555555556008 "pressure-A") at gdb_practice.c:23
23	    memcpy(s->name, new_name, strlen(new_name) + 1);
(gdb) print *s
$1 = {name = "idle\000\000\000", armed = 0, samples = 6}
(gdb) print sizeof(s->name)
$2 = 8
(gdb) watch state.armed
Hardware watchpoint 2: state.armed
(gdb) continue
Hardware watchpoint 2: state.armed
Old value = 0
New value = 16685
__memcpy_avx512_unaligned_erms () at ../sysdeps/x86_64/multiarch/memmove-vec-unaligned-erms.S:368
(gdb) bt
#0  __memcpy_avx512_unaligned_erms () at ../sysdeps/x86_64/multiarch/memmove-vec-unaligned-erms.S:368
#1  0x00005555555551c0 in set_name (s=0x555555558010 <state>, new_name=0x555555556008 "pressure-A") at gdb_practice.c:23
#2  0x0000555555555238 in main () at gdb_practice.c:35
(gdb) x/16xb &state
0x555555558010 <state>:	0x70	0x72	0x65	0x73	0x73	0x75	0x72	0x65
0x555555558018 <state+8>:	0x2d	0x41	0x00	0x00	0x06	0x00	0x00	0x00`,
        explain: [
          {
            lines: '6-9',
            md: 'This is the state before the copy. The structure is intact, and the destination is 8 bytes long.',
          },
          {
            lines: '10-11',
            md: 'GDB reports a *hardware* watchpoint. That tells you it is using a CPU debug comparator, so the program runs at full speed until the write happens.',
          },
          {
            lines: '13-15',
            md: 'The write has happened. The new value, 16685, is 0x412D. Execution is inside `memcpy`, which is not where anyone would have looked.',
          },
          {
            lines: '17-20',
            md: 'The backtrace names the caller and the line. Frame 1 is where the bug is.',
          },
          {
            lines: '21-23',
            md: 'Raw memory confirms it. "pressure" fills the 8 bytes of `name`, and then `2d 41 00` has overwritten the first three bytes of `armed`.',
          },
        ],
      },
      {
        t: 'check',
        questions: [
          {
            q: 'The watchpoint stopped inside `__memcpy_avx512_unaligned_erms`, a C library routine. Which command lets you `print` the arguments that `set_name` received, without running the program any further?',
            kind: 'code',
            choices: [
              {
                t: '`up`, or `frame 1`',
                ok: true,
                why: 'Frame 1 is `set_name`. Selecting it makes `print` and `info args` refer to its variables, while the program stays stopped where it is.',
              },
              {
                t: '`frame 2`',
                why: 'Frame 2 is `main`, one level further out. Its locals are visible there, but the arguments of `set_name` are not.',
              },
              {
                t: '`step`',
                why: 'This runs the program forward to another source line. You want to look around where you stopped, which needs a different frame, not more execution.',
              },
              {
                t: '`info registers`',
                why: 'This shows the machine registers as the library routine left them. It does not give you the C arguments of the caller by name.',
              },
            ],
          },
          {
            q: 'Suppose the program had called `set_name(&state, "pressure-B")` instead. What value would the watchpoint have reported for `armed`?',
            kind: 'code',
            choices: [
              {
                t: '16941 (0x0000422D)',
                ok: true,
                why: 'The bytes that land on `armed` are `-`, `B` and the NUL: 0x2D, 0x42, 0x00. Little-endian puts the first byte lowest, giving 0x0000422D, which is 16941.',
              },
              {
                t: '16685 (0x0000412D)',
                why: 'That is the value for "pressure-A". The second overflowing byte is now `B`, which is 0x42, so the value changes.',
              },
              {
                t: '0x2D420000',
                why: 'This reads the bytes in the order they sit in memory as if the first one were the most significant. On a little-endian machine the first byte is the least significant.',
              },
              {
                t: '0, because only `name` is written',
                why: 'The copy writes 11 bytes into an 8-byte field, so three of them land on `armed` whatever the last letter is.',
              },
            ],
          },
        ],
      },
      {
        t: 'predict',
        q: 'Your firmware is in flash on a Cortex-M0+ with four hardware breakpoint comparators. You have four breakpoints set and type `next` on a line that calls a function. What is likely to happen?',
        choices: [
          {
            t: '`next` works, because stepping over a call does not use breakpoints',
            why: 'To step over a call, GDB places a temporary breakpoint at the return address and lets the program run. In flash, that temporary breakpoint needs a hardware comparator too.',
          },
          {
            t: 'GDB cannot insert the temporary breakpoint that `next` needs',
            ok: true,
            why: "Your breakpoints have taken all four comparators, so there's nowhere to put the internal temporary breakpoint for stepping over the call.",
          },
          {
            t: 'GDB silently converts one of your breakpoints to a software breakpoint',
            why: "A software breakpoint has to overwrite the instruction, and a normal memory write can't do that in flash. GDB also doesn't quietly change what you asked for.",
          },
        ],
        reveal: `Keep one comparator free for the debugger's own use. If you get "Cannot insert hardware breakpoint" or "Could not insert single-step breakpoint", delete or disable a breakpoint (\`info breakpoints\`, \`delete N\`, \`disable N\`) and retry.

The reason is worth holding on to. \`next\` looks like a basic operation, but it isn't one. GDB implements it as "plant a breakpoint at the return address, then continue", so it uses up the same scarce resource as your own breakpoints.`,
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Debugging with an ELF that does not match the flash',
        md: `GDB trusts the ELF for every symbol address and line number, and it trusts the target for every byte of memory. If you rebuilt without reflashing, or flashed a different build, those two sources disagree. Breakpoints land in the middle of other functions, \`print\` shows garbage, and stepping jumps around.

So when a session makes no sense, verify first. In GDB, \`compare-sections\` checks the ELF's loadable sections against target memory. In OpenOCD, \`verify_image\` does the same for a file.`,
      },
      {
        t: 'worked',
        title: 'Predicting the damage from a longer name',
        problem: `Take the same \`struct sensor_state\` (an 8-byte \`name\`, then \`armed\`, then \`samples\`, each a \`uint32_t\`) and the same \`set_name\`. The program now calls \`set_name(&state, "temperature")\`. Before running anything, work out which fields are overwritten and what \`armed\` will read. Then decide on a fix that rejects the name instead of corrupting memory.`,
        steps: [
          {
            ask: 'How many bytes does the memcpy write?',
            md: '"temperature" has 11 characters, and the copy includes the NUL: 11 + 1 = **12 bytes**, at offsets 0 to 11.',
          },
          {
            ask: 'Which fields do those offsets cover?',
            md: '`name` is offsets 0 to 7 and `armed` is 8 to 11. So the copy fills `name` with "temperat" and then all four bytes of `armed`. `samples`, at 12 to 15, is untouched: this name is exactly one byte too short to reach it.',
          },
          {
            ask: 'What will armed read?',
            md: 'Bytes 8 to 11 are `u`, `r`, `e` and the NUL: 0x75, 0x72, 0x65, 0x00. Little-endian puts byte 8 lowest, so `armed` = 0x00657275 = 6,648,437.',
          },
          {
            ask: 'How would you confirm it in GDB?',
            md: 'Set `watch state.armed` before the call, as in the session above, and run `x/16xb &state` when it stops. Offsets 8 to 11 should show `0x75 0x72 0x65 0x00`. If they do not, your model of the layout is wrong, and that is worth knowing before you trust any fix.',
          },
          {
            ask: 'What fix rejects the name safely?',
            md: 'Check the length against the field before copying: if `strlen(new_name) >= sizeof s->name`, return an error and leave the structure alone. Otherwise the copy of `strlen + 1` bytes fits. With 8 bytes, the longest name that fits is 7 characters plus the NUL.',
          },
        ],
        takeaway:
          'Count the copy, including the NUL, against the field offsets to predict exactly which neighbour is damaged. Then make the copy refuse anything that does not fit, so the overflow cannot happen at all.',
      },
      `### Debugging optimised code

Everything so far assumed that each line of C maps neatly onto a few instructions and each variable has a place in memory. Release firmware is built with optimisation, which breaks that assumption, and the debugger's picture gets strange. Here's what you'll see and why:

- **\`<optimized out>\`**: the variable has no storage at this point. It lives in a register that has been reused, or it was folded into a constant.
- **Stepping jumps backwards and forwards**: the compiler reordered instructions, so consecutive instructions belong to non-consecutive lines.
- **Missing frames in a backtrace**: functions were inlined, or a tail call replaced call-and-return with a jump.
- **Breakpoints that never hit**: the function was inlined everywhere, so no separate copy is ever called.

You have three options, and I'd try them in this order:

1. Build with \`-Og\`, which optimises without destroying debuggability.
2. While you investigate, mark one function with \`__attribute__((optimize("O0")))\`, or mark the variable \`volatile\`.
3. Read the disassembly (\`disassemble /s\`, \`info registers\`) and reason at machine level, which always tells the truth.`,
      {
        t: 'callout',
        kind: 'decision',
        title: 'Why not just debug at -O0?',
        md: `Unoptimised code is larger and slower. It may not fit in flash. It also changes timing, which can hide the very race or deadline miss you're chasing.

A bug that appears only at \`-O2\` is often undefined behaviour or a missing \`volatile\`, and you have to debug it in the build where it occurs.

So use \`-O0\` or \`-Og\` to understand logic, and use the release build to understand a failure that only the release build has.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'In an -O2 build, a breakpoint on a small helper function `scale()` is accepted but never hits, although the values it computes clearly appear in the output. What is the most likely reason?',
            kind: 'code',
            choices: [
              {
                t: 'The compiler inlined `scale()` at every call',
                ok: true,
                why: 'With the body copied into each caller, no separate copy of the function is ever called, so a breakpoint on its entry never fires. `disassemble /s` on a caller shows the inlined code.',
              },
              {
                t: 'The core ran out of hardware breakpoint comparators',
                why: 'Running out is reported when GDB tries to insert the breakpoint. Here nothing complains, so every breakpoint found a comparator.',
              },
              {
                t: 'The value it returns is `<optimized out>`',
                why: 'That affects whether GDB can show a value. It has nothing to do with whether execution passes an address.',
              },
              {
                t: 'Optimised code ignores hardware breakpoints',
                why: 'A comparator matches the program counter whatever flags built the code. The question is whether that address is ever executed.',
              },
            ],
          },
        ],
      },
      {
        t: 'widget',
        name: 'debug-session',
        props: { scenario: 'tour' },
        caption:
          "A simulated Cortex-M target behind a GDB console. Follow the tool's ten steps, which are the table above with break checksum in place of break main. Then answer its three questions from what the session printed.",
      },
      {
        t: 'exercise',
        prompt: `A halted Cortex-M target has \`sp = 0x20001F40\`. You type \`x/6xw $sp\`. How many bytes of memory does GDB read, and what is the address of the last word displayed? Give the address in hex.`,
        hints: [
          'Read the command as count, then format, then unit. Which letter is the unit, and how many bytes does it stand for?',
          'Six words are displayed, but the first one starts at sp itself. So how many steps of 4 bytes are there between the first word and the sixth?',
          "Here's the method: bytes read = count × unit size, and the address of the last word = sp + unit size × (count − 1).",
        ],
        answer: {
          type: 'text',
          accept: ['20001[fF]54'],
          nudge: 'Six 4-byte words starting at 0x20001F40: the last one starts 20 bytes later.',
        },
        solution: `The command reads 6 words × 4 bytes = 24 bytes.

The words start at \`0x20001F40, …44, …48, …4C, …50, …54\`, so the last one is at **0x20001F54**. That matches the formula: the sixth word is five steps of 4 bytes past the first.

Because the stack grows downward, these are the six most recently pushed words, with the newest first.`,
      },
      `## Putting it together: the stuck loop

Here's a problem that needs several of these commands together. A board stops responding, with no fault and no reset. Before you read the suggested session below, plan your own: what would you type first, and what are you hoping it shows you?

1. **Attach without resetting.** A reset would destroy the evidence. Connect and \`halt\` (in GDB, \`Ctrl-C\` after \`continue\`, or \`monitor halt\`).
2. **\`bt\`.** Where is it? A hang is nearly always a loop waiting for something that never happens.
3. **\`list\` and \`info locals\`.** Read the loop condition. Typical forms are \`while (!(STATUS & READY)) {}\`, a wait on a flag set by an interrupt, and a retry loop with no limit.
4. **Examine what the condition depends on.** If it's a peripheral status bit, \`x/1xw\` the register. If it's a flag set by an ISR, check whether the interrupt is enabled and pending.
5. **Form the hypothesis and test it in place.** Say you believe the loop waits for a bit that will never be set because the peripheral clock is off. Turn the clock on from the debugger with \`set\`, then \`continue\`. If the program proceeds, you've found the cause without a rebuild.
6. **Fix it properly.** Every wait on hardware gets a timeout and an error path.

Try it in the simulated session below.`,
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: testing a hypothesis in place',
        md: `Step 5 changes the hardware's state from the debugger, and on a real board that has effects outside the chip.

- Make one change at a time with \`set\`, and note the register's old value first (\`x/1xw\`) so you can put it back.
- Turning on a clock or an enable bit can start a peripheral driving its pins straight away. Check what those pins connect to before you \`continue\`.
- Treat the change as a test only. When the program proceeds, the real fix still goes into the code (step 6), and you reset the board before you trust its state again.`,
      },
      {
        t: 'widget',
        name: 'debug-session',
        props: { scenario: 'stuck-loop' },
        caption: "The target hangs. Halt it, find the loop, and work out what it's waiting for.",
      },
      {
        t: 'refs',
        items: [
          {
            title: 'GDB documentation',
            url: 'https://sourceware.org/gdb/documentation/',
            note: 'Not load-tested from this project.',
          },
          {
            title: 'ESP-IDF (docs/en/api-guides/jtag-debugging covers GDB with OpenOCD)',
            url: 'https://github.com/espressif/esp-idf',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'Why can a debugger not use an ordinary software breakpoint on code executing from flash?',
        kind: 'arch',
        choices: [
          {
            t: 'It replaces an instruction, and flash cannot be changed by a plain memory write',
            ok: true,
            why: "Changing flash takes an erase-and-program sequence through the flash controller, so the debugger can't patch in a breakpoint instruction on the fly.",
          },
          {
            t: 'Flash is too slow to execute a breakpoint instruction at full clock speed',
            why: 'A breakpoint instruction in flash executes like any other instruction. The obstacle is getting the instruction into flash in the first place.',
          },
          {
            t: 'The debug port cannot read flash addresses, only RAM and peripherals',
            why: "The debug port reads flash without difficulty, and that's how firmware is verified and dumped. The restriction is on writing.",
          },
        ],
      },
      {
        q: 'A global is being overwritten by unknown code. Which command finds the culprit most directly?',
        kind: 'code',
        choices: [
          {
            t: '`watch the_global`, then `continue`, then `bt` when it stops',
            ok: true,
            why: 'A write watchpoint halts the core right after the store, and the backtrace then tells you which code performed it.',
          },
          {
            t: '`break main`, then `next` repeatedly while printing the variable',
            why: 'This works in principle, but it may take thousands of steps. And when you step over a call, you hide which function inside it did the write.',
          },
          {
            t: '`rwatch the_global`',
            why: 'That one halts on reads. The program may read the variable many times, and none of those reads is the corruption.',
          },
        ],
      },
      {
        q: 'What does `x/4xw 0x20000000` display?',
        kind: 'code',
        choices: [
          {
            t: 'Four 32-bit words in hexadecimal, starting at 0x20000000',
            ok: true,
            why: 'Read it in order: the count is 4, the format x is hex, and the unit w is a 4-byte word.',
          },
          {
            t: 'Four bytes in hexadecimal',
            why: 'For bytes the unit letter would be b. The w unit is four bytes each, so sixteen bytes are read in total.',
          },
          {
            t: 'The word at 0x20000000 written four times in different formats',
            why: "The number is a repeat count over consecutive memory. It doesn't select a list of formats.",
          },
        ],
      },
      {
        q: 'In an optimised build, `print count` says `<optimized out>`. What does that mean?',
        kind: 'code',
        choices: [
          {
            t: 'Here the variable has no location the debugger can read',
            ok: true,
            why: 'The compiler kept it in a register that has since been reused, or got rid of it altogether. The debug information is telling you so honestly.',
          },
          {
            t: 'The variable is zero, and GDB omits zero values in optimised builds',
            why: "GDB isn't reporting any value at all here. If the value were zero, it would print 0.",
          },
          {
            t: 'The ELF file was built without any debug information',
            why: "Without debug information, GDB wouldn't know the variable exists. Here it knows about the variable and knows it can't be located.",
          },
        ],
      },
      {
        q: 'You halt a target for a minute to read some variables. When you continue, the chip immediately resets. What is a likely cause?',
        kind: 'arch',
        choices: [
          {
            t: 'A watchdog kept counting while the core was halted',
            ok: true,
            why: 'Halting stops the core from executing instructions. Peripherals with their own clocks carry on unless a debug-freeze option stops them.',
          },
          {
            t: 'GDB always resets the target when it continues after a long halt',
            why: 'Continue resumes from the current program counter. A reset has to come from the chip itself or from an explicit command.',
          },
          {
            t: 'Reading variables through the debug port corrupted the stack',
            why: "Reads through the debug port don't modify memory. Something on the chip that depends on time went past its limit.",
          },
        ],
      },
      {
        q: 'What does `monitor reset halt` do when typed in GDB connected to OpenOCD?',
        kind: 'concept',
        choices: [
          {
            t: 'It passes `reset halt` to OpenOCD, which resets the chip and halts it at once',
            ok: true,
            why: "`monitor` passes whatever follows it through to the remote debug server's own command interpreter.",
          },
          {
            t: "It resets GDB's own state without touching the target",
            why: "The commands GDB uses to manage its own state don't take the monitor prefix. This one is forwarded to the server.",
          },
          {
            t: 'It sets a breakpoint at the reset handler and then restarts the program',
            why: "There's no breakpoint involved. The halt comes from the debug logic catching the reset.",
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ 9
  {
    id: 'dbg-postmortem',
    title: 'Post-mortem: HardFaults, panics and core dumps',
    minutes: 50,
    summary:
      "How to get from a crash to a source line. You'll read the Cortex-M exception frame and CFSR, and the ESP32's Guru Meditation report.",
    skills: ['dbg-fault-decode'],
    blocks: [
      `## What post-mortem analysis is

In the last lesson you were there when the bug happened, with a breakpoint or watchpoint waiting for it. Often you aren't. A device in the field stops, or resets every few hours, and by the time you look, the crash is over.

**Post-mortem analysis** is how you handle that case. It means working out, after a crash, where the program was and why it faulted.

Here's what you typically find when you attach a debugger to such a device. The processor is spinning in a function called \`HardFault_Handler\` or \`Default_Handler\`, which is an empty infinite loop. The program counter no longer points into the code that crashed, and the backtrace shows one frame. It looks as if there's nothing to go on.

The evidence still exists, though. When the processor took the fault, it wrote down exactly where it was and why it faulted. This lesson shows you where to read it.`,
      `## What a Cortex-M does when it faults

A fault is one kind of **exception**, the same mechanism the core uses for interrupts. When a Cortex-M core takes any exception, including a fault, it **pushes eight words onto the current stack** before it runs the handler. Those eight words are the record you're looking for:

| Offset from SP | Register | Why it matters |
|---|---|---|
| +0 | R0 | Often a pointer argument: frequently the bad pointer itself |
| +4 | R1 | |
| +8 | R2 | |
| +12 | R3 | |
| +16 | R12 | |
| +20 | **LR** | The interrupted code's link register: the return address of its most recent call. Usually this names the caller (see step 6 of the procedure below for when it does not) |
| +24 | **PC** | The instruction that faulted (or the next one) |
| +28 | xPSR | Flags, the Thumb bit (bit 24), and the active exception number in the low bits |

A Cortex-M has two stack pointers, so before you can read those eight words you need to know which stack they went onto. The core tells you. After pushing the frame, it loads a special value called **EXC_RETURN** into LR, and bit 2 of that value says which stack the frame is on:

- Bit 2 clear means the main stack (MSP). \`0xFFFFFFF9\` is "return to thread mode, MSP".
- Bit 2 set means the process stack (PSP), which RTOS tasks use. \`0xFFFFFFFD\` is "return to thread mode, PSP".

On a core with a floating-point unit, such as the MAX78000's Cortex-M4, bit 4 matters too. If it is **clear** (\`0xFFFFFFE9\`, \`0xFFFFFFED\`), the core also pushed floating-point state, 18 more words above the eight. The eight words in the table are still at the same offsets.

So the stacked **PC** is where it crashed, and the stacked **LR** is who called that function. Those two numbers, turned into source lines, solve most faults.

### Why it faulted: the fault status registers (ARMv7-M)

The frame tells you where. On the larger cores there's also a record of why. Cortex-M3, M4 and M7 record the cause in the System Control Block:

| Register | Address | Contents |
|---|---|---|
| **CFSR** | \`0xE000ED28\` | Configurable Fault Status: three sub-registers packed together |
| HFSR | \`0xE000ED2C\` | HardFault Status: bit 30 FORCED (a lower fault escalated), bit 1 VECTTBL |
| MMFAR | \`0xE000ED34\` | Address of a memory-management fault, valid if CFSR.MMARVALID |
| BFAR | \`0xE000ED38\` | Address of a bus fault, valid if CFSR.BFARVALID |

CFSR is the one you'll read most. Its 32 bits are three smaller registers side by side, one for each kind of fault:

- bits 7:0 are **MMFSR**, for memory-management faults (MPU violations);
- bits 15:8 are **BFSR**, for bus faults (an access to an address where nothing responds);
- bits 31:16 are **UFSR**, for usage faults (undefined instruction, invalid state, divide by zero if trapping is enabled).

These are the bits you'll meet most:

| Bit | Name | Typical cause |
|---|---|---|
| 9 | PRECISERR | Read or write of an invalid address. Stacked PC points at the instruction; BFAR holds the address |
| 10 | IMPRECISERR | A buffered write failed later. Stacked PC is *not* the culprit: look a few instructions earlier |
| 12 | STKERR | Faulted while pushing the exception frame: the stack pointer itself is bad, usually stack overflow |
| 16 | UNDEFINSTR | Executed something that is not an instruction: jumped into data or erased flash |
| 17 | INVSTATE | Branched to an even address (Thumb bit clear): a corrupted function pointer or return address |
| 1 | DACCVIOL | Data access blocked by the MPU; MMFAR holds the address |

You might expect a bus fault to end up in a BusFault handler. By default it doesn't. The separate BusFault, MemManage and UsageFault handlers are disabled, so every one of these faults **escalates to HardFault**, with HFSR.FORCED set. That's why the handler you find the core in is nearly always the HardFault one. CFSR still tells you the original cause.`,
      {
        t: 'figure',
        caption:
          'The eight words a Cortex-M pushes on exception entry, with their offsets from the stack pointer. The stacked PC and LR are the two that locate the crash. With floating-point state stacked, the extra words sit above xPSR and these offsets stay the same.',
        svg: `<svg viewBox="0 0 700 305" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Cortex-M exception frame: R0 at SP+0 up to xPSR at SP+28">
  <text x="285" y="20" text-anchor="middle" fill="currentColor" font-size="13">higher addresses</text>
  <g stroke="currentColor" stroke-width="1.5">
    <rect x="200" y="30" width="170" height="30" fill="var(--surface)"/>
    <rect x="200" y="60" width="170" height="30" fill="var(--copper-soft)"/>
    <rect x="200" y="90" width="170" height="30" fill="var(--copper-soft)"/>
    <rect x="200" y="120" width="170" height="30" fill="var(--surface)"/>
    <rect x="200" y="150" width="170" height="30" fill="var(--surface)"/>
    <rect x="200" y="180" width="170" height="30" fill="var(--surface)"/>
    <rect x="200" y="210" width="170" height="30" fill="var(--surface)"/>
    <rect x="200" y="240" width="170" height="30" fill="var(--surface)"/>
    <path d="M374 45h20M374 75h20M374 105h20M374 255h20M150 255h42" fill="none"/>
  </g>
  <polygon points="192,250 200,255 192,260" fill="currentColor"/>
  <g fill="currentColor" font-size="13">
    <text x="210" y="50">+28</text><text x="210" y="80">+24</text><text x="210" y="110">+20</text><text x="210" y="140">+16</text>
    <text x="210" y="170">+12</text><text x="210" y="200">+8</text><text x="210" y="230">+4</text><text x="210" y="260">+0</text>
  </g>
  <g fill="currentColor" text-anchor="middle">
    <text x="300" y="50">xPSR</text><text x="300" y="80">PC</text><text x="300" y="110">LR</text><text x="300" y="140">R12</text>
    <text x="300" y="170">R3</text><text x="300" y="200">R2</text><text x="300" y="230">R1</text><text x="300" y="260">R0</text>
  </g>
  <g fill="currentColor">
    <text x="400" y="50">bit 24 (Thumb) must be 1</text>
    <text x="400" y="80">where it faulted (or just after)</text>
    <text x="400" y="110">return address in the caller</text>
    <text x="400" y="260">often the bad pointer</text>
    <text x="20" y="260">SP after stacking</text>
    <text x="350" y="294" text-anchor="middle">EXC_RETURN bit 2 picks the stack: clear = MSP, set = PSP</text>
  </g>
</svg>`,
      },
      {
        t: 'figure',
        caption:
          'CFSR at 0xE000ED28 is three status registers side by side. The bits named in the table above are marked with their bit numbers (field widths to scale).',
        svg: `<svg viewBox="0 0 700 190" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="CFSR split into UFSR, BFSR and MMFSR with named bits">
  <g fill="currentColor" font-size="13">
    <text x="30" y="40">bit 31</text>
    <text x="350" y="40" text-anchor="middle">16 | 15</text>
    <text x="510" y="40" text-anchor="middle">8 | 7</text>
    <text x="670" y="40" text-anchor="end">bit 0</text>
  </g>
  <g stroke="currentColor" stroke-width="1.5">
    <rect x="30" y="50" width="320" height="40" fill="var(--warn-soft)"/>
    <rect x="350" y="50" width="160" height="40" fill="var(--bad-soft)"/>
    <rect x="510" y="50" width="160" height="40" fill="var(--mask-soft)"/>
  </g>
  <g fill="currentColor" text-anchor="middle">
    <text x="190" y="75">UFSR: usage faults</text>
    <text x="430" y="75">BFSR: bus</text>
    <text x="590" y="75">MMFSR: MPU</text>
  </g>
  <g stroke="currentColor" stroke-width="1" fill="none">
    <path d="M320 90v18M340 90v38M360 90v58M480 90v18M460 90v38M420 90v58M640 90v78"/>
  </g>
  <g fill="currentColor" font-size="13">
    <text x="316" y="116" text-anchor="end">INVSTATE (17)</text>
    <text x="336" y="136" text-anchor="end">UNDEFINSTR (16)</text>
    <text x="356" y="156" text-anchor="end">BFARVALID (15)</text>
    <text x="484" y="116">PRECISERR (9)</text>
    <text x="464" y="136">IMPRECISERR (10)</text>
    <text x="424" y="156">STKERR (12)</text>
    <text x="636" y="176" text-anchor="end">DACCVIOL (1)</text>
  </g>
</svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'Inside the HardFault handler on a MAX78000 (a Cortex-M4 with an FPU), `p/x $lr` prints 0xffffffed. Where is the frame, and did the core stack floating-point state?',
            kind: 'arch',
            choices: [
              {
                t: 'PSP, and FP state was stacked',
                ok: true,
                why: '0xED is 1110 1101 in binary. Bit 2 is set, so the frame is on the process stack, and bit 4 is clear, which means the extra floating-point words were pushed too. The eight basic words stay at the same offsets.',
              },
              {
                t: 'MSP, and FP state was stacked',
                why: 'The stack comes from bit 2 of EXC_RETURN, and in 0xED that bit is 1. A clear bit 2 would mean the main stack.',
              },
              {
                t: 'PSP, and no FP state was stacked',
                why: 'A clear bit 4 is the case where floating-point state was stacked, and 0xED has bit 4 clear. The value without it would end in FD, with bit 4 set.',
              },
              {
                t: 'MSP, and no FP state was stacked',
                why: 'Both bits point the other way here. Write the last two hex digits out in binary and read bits 2 and 4.',
              },
            ],
          },
          {
            q: 'A Cortex-M4 fault shows CFSR = 0x00010000, and the stacked PC points into a region your map file says is a lookup table. What happened?',
            kind: 'arch',
            choices: [
              {
                t: 'The core executed data as if it were code',
                ok: true,
                why: 'Bit 16 is UNDEFINSTR, in the usage-fault half: the core fetched something that is not an instruction. A PC inside a data table says how it got there.',
              },
              {
                t: 'A data read from the table hit a bad address',
                why: 'A bad data access sets bits in the bus-fault or memory-management bytes, with BFAR or MMFAR involved. Here only a usage-fault bit is set.',
              },
              {
                t: 'The stack overflowed while pushing the frame',
                why: 'That is STKERR, bit 12, in the bus-fault byte. Bit 16 lies in a different sub-register.',
              },
            ],
          },
        ],
      },
      {
        t: 'callout',
        kind: 'hw',
        title: 'Cortex-M0 and M0+ are different',
        md: `ARMv6-M cores, including the **MSPM0L2228's Cortex-M0+**, have **no CFSR, HFSR, BFAR or MMFAR**. Every fault is a HardFault, and the only evidence is the stacked frame.

The method still works. The stacked PC and LR locate the crash, and the instruction at that PC together with the stacked R0 to R3 usually shows which register held the bad address.

The MAX78000's Cortex-M4 has the full set of fault registers.`,
      },
      `## The procedure, step by step, on a halted target

Now let's turn that into something you can follow at the keyboard. You're halted inside the fault handler. Work in this order, because each step tells you whether the next one can be trusted.

1. **Which stack?** Type \`p/x $lr\`. Inside the handler, LR is EXC_RETURN: bit 2 clear means the frame is on MSP, and set means PSP.
2. **Dump the frame** with \`x/8xw $msp\` (or \`$psp\`). In a handler that is a bare loop and has pushed nothing, \`$sp\` is the same address. Label the eight words r0, r1, r2, r3, r12, lr, pc, xpsr.
3. **Is the frame believable?** A healthy stacked xPSR has bit 24 (Thumb) set, and a healthy stacked PC is an even address in flash. If either is wrong, that is itself the main clue (see step 7).
4. **Why?** On ARMv7-M, read CFSR and HFSR. Read BFAR or MMFAR only if the matching VALID bit is set in CFSR. Otherwise they hold stale values.
5. **Where?** \`info line *<stacked PC>\` and \`list *<stacked PC>\` turn the stacked PC into a source line.
6. **Who called?** The stacked LR, with bit 0 cleared, is a *return address*, which means it's the instruction **after** a call. The call itself is right before it (2 bytes back for \`blx rN\`, 4 for \`bl\`). So ask about an address inside the call: \`info line *(<stacked LR> - 3)\`. If you ask about the return address itself, GDB often reports the *next* source line. One caveat: LR names the caller only if the faulting function has not made a call of its own since it was entered. If it has, LR is the return address of that later call, inside the faulting function.
7. **If the stacked PC is not code** (zero, a RAM address, an odd-looking value), the fault was taken on a *jump*. The PC is where the processor tried to go, and there's nothing to look up there. What you do next depends on the kind of jump. If it was a call through a bad function pointer, the stacked LR points right after that call, and step 6 finds the line. If it was a corrupted *return* address, no register remembers where it came from, and you have to read the stack memory above the frame.
8. **Write it down**: the eight words, EXC_RETURN and the status registers, before you reset anything.

Here are the same steps as commands:

\`\`\`
(gdb) p/x $lr                      # EXC_RETURN: 0xfffffff9 -> frame is on MSP
(gdb) x/8xw $msp                   # r0 r1 r2 r3 r12 lr pc xpsr
(gdb) p/x *(uint32_t *)0xE000ED28  # CFSR   (M3/M4/M7 only)
(gdb) p/x *(uint32_t *)0xE000ED38  # BFAR, if BFARVALID
(gdb) info line *0x0800026a        # stacked PC -> file and line
(gdb) list *0x0800026a
(gdb) info symbol 0x08000430       # stacked LR -> calling function
(gdb) info line *(0x08000431 - 3)  # an address inside the call instruction
\`\`\`

There's one catch with step 2. If the handler has pushed anything before you halted, the frame is no longer exactly at the stack pointer. That's why fault handlers written for diagnosis begin with a few instructions of assembly. They capture MSP or PSP before any C code runs, and pass it to a C function as a pointer to the frame.

What if there's no debugger attached, as on a device in the field? The same information can be saved. The handler copies the eight words and CFSR to a RAM region that survives reset, or to flash, and the firmware reports it over the console on the next boot. That is how a fault in the field becomes a bug report with a line number.`,
      {
        t: 'check',
        questions: [
          {
            q: 'A Cortex-M4 fault shows CFSR = 0x00000400 and BFAR = 0x40002000. What should you make of the BFAR value?',
            kind: 'arch',
            choices: [
              {
                t: 'Ignore it: BFARVALID is clear, so it is stale',
                ok: true,
                why: 'Only bit 10 is set. BFARVALID, bit 15, is not, so BFAR holds whatever an earlier event left there, and it says nothing about this fault.',
              },
              {
                t: 'It is the address the faulting store wrote to',
                why: 'BFAR holds a fault address only when CFSR says so. Trusting it here could send you to the wrong register.',
              },
              {
                t: "It is the faulting instruction's address",
                why: 'BFAR records a data address when it is valid, never an instruction address. The instruction comes from the stacked PC.',
              },
              {
                t: 'It shows that the peripheral at 0x4000_2000 has no clock',
                why: 'That is a common cause of bus faults on peripheral addresses, but only once BFAR is known to be valid. A stale value tells you nothing about this fault.',
              },
            ],
          },
        ],
      },
      `## Worked example: decoding a fault

Let's run the procedure on some numbers. A Cortex-M4 firmware faults, and these values are read in the handler:

\`\`\`
lr   = 0xfffffff9
x/8xw $msp:
  0x20000100 0x00000004 0x40001000 0x00000000
  0x00000000 0x08000431 0x0800026a 0x61000000
CFSR = 0x00008200
BFAR = 0x40001000
\`\`\`

We'll take it one value at a time:

1. \`lr = 0xFFFFFFF9\`. Bit 2 is clear, so the frame is on MSP, which is the stack that was dumped. We're reading the right eight words.
2. \`CFSR = 0x00008200\`. That's bits 15 and 9. Both are in the middle byte, so BFSR is \`0x82\`: **PRECISERR** and **BFARVALID**.
3. So this is a precise bus fault, and because BFARVALID is set, \`BFAR = 0x40001000\` is the address that was accessed.
4. The stacked PC is \`0x0800026A\`. It's even and in flash, and xPSR \`0x61000000\` has bit 24 set, so the frame is believable and this is the faulting instruction. The stacked LR is \`0x08000431\`. The caller returns to \`0x08000430\`, so the call is the instruction right before that address.
5. The stacked R2 is \`0x40001000\`, the same as BFAR. So the instruction was using R2 as the address.
6. \`0x4000_1000\` is in the peripheral region. A bus fault on a peripheral register most often means the peripheral's clock is not enabled, or the address is not a register on this chip.

You don't have to decode the bits by hand every time. The program \`examples/debugging/cfsr_decode.c\` automates steps 2 to 4. It was compiled and run on the host with exactly these numbers.`,
      {
        t: 'code',
        lang: 'text',
        status: 'host-tested',
        caption:
          "The output of ./cfsr_decode 00008200 20000100 00000004 40001000 0 0 08000431 0800026a 61000000. This is a host program, and the numbers are the worked example's, not a measurement from a board.",
        code: String.raw`CFSR = 0x00008200
  MMFSR = 0x00  BFSR = 0x82  UFSR = 0x0000
  bit  9 PRECISERR   precise data bus error: stacked PC is the faulting instruction
  bit 15 BFARVALID   BFAR (0xE000ED38) holds the faulting address
Stacked frame (lowest address first):
  r0   = 0x20000100
  r1   = 0x00000004
  r2   = 0x40001000
  r3   = 0x00000000
  r12  = 0x00000000
  lr   = 0x08000431
  pc   = 0x0800026A
  xpsr = 0x61000000
  -> fault taken at (or just after) pc 0x0800026A; caller return address 0x08000430`,
      },
      {
        t: 'code',
        lang: 'c',
        status: 'host-tested',
        caption:
          'The core of examples/debugging/cfsr_decode.c, which is driven by a table. The bit positions are those of the ARMv7-M CFSR.',
        code: String.raw`struct bit_name { unsigned bit; const char *name; const char *meaning; };

static const struct bit_name cfsr_bits[] = {
    { 9,  "PRECISERR",   "precise data bus error: stacked PC is the faulting instruction" },
    { 10, "IMPRECISERR", "imprecise data bus error: stacked PC is NOT the culprit" },
    { 12, "STKERR",      "bus fault while stacking for exception entry (stack pointer is bad)" },
    { 15, "BFARVALID",   "BFAR (0xE000ED38) holds the faulting address" },
    { 16, "UNDEFINSTR",  "undefined instruction executed" },
    { 17, "INVSTATE",    "invalid EPSR state, typically a branch to an even address (Thumb bit clear)" },
    /* ...the full table is in the file... */
};

for (size_t i = 0; i < sizeof cfsr_bits / sizeof cfsr_bits[0]; i++) {
    if (cfsr & (1ul << cfsr_bits[i].bit)) {
        printf("  bit %2u %-11s %s\n", cfsr_bits[i].bit, cfsr_bits[i].name, cfsr_bits[i].meaning);
    }
}`,
        explain: [
          {
            lines: '3-11',
            md: 'The table has one row per status bit. Because the meaning sits next to the bit number, the decoder and its documentation cannot drift apart.',
          },
          {
            lines: '13-17',
            md: 'The loop tests each bit with a mask and prints the row if the bit is set. It checks every row because several bits can be set at once: a precise bus fault normally sets both PRECISERR and BFARVALID.',
          },
        ],
      },
      {
        t: 'predict',
        q: 'A Cortex-M4 faults with CFSR = 0x00020000. The stacked PC is 0x20000400 and the stacked xPSR is 0x60000000. What happened?',
        choices: [
          {
            t: 'A null pointer was dereferenced while reading a structure field',
            why: 'A bad data access would set a bus-fault or memory-management bit in the lower half of CFSR. Here the only bit set is a usage-fault bit, and the odd thing is the PC itself.',
          },
          {
            t: 'It jumped to a RAM address with the Thumb bit clear',
            ok: true,
            why: 'Bit 17 is INVSTATE, xPSR bit 24 (T) is 0, and the PC is in RAM, where no code should be. Something loaded the PC with a data value.',
          },
          {
            t: 'The stack overflowed during exception entry',
            why: 'An overflow that breaks exception stacking sets STKERR in the bus-fault byte. This fault is about the execution state, and stacking worked.',
          },
        ],
        reveal: `Cortex-M cores execute only Thumb code, so every valid branch target has bit 0 set. A function pointer or saved return address that was overwritten with data usually has it clear, and the core faults with INVSTATE on the first instruction.

The stacked LR tells you which function made the jump.

There's a security side to this as well. A failed attempt to hijack control flow looks exactly like this, which is why crash reports are worth reading carefully.`,
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'An empty default handler',
        md: `Vendor startup files route every unused exception to one infinite loop. In the field, that turns every crash into a silent hang until a watchdog fires, and the evidence is lost.

At minimum, the fault handler should capture the stacked PC and LR (and CFSR where it exists), store them where they survive a reset, and then reset the system deliberately.

Do not print from inside the handler using the normal driver. The fault may have been in that driver, or in the stack it needs.`,
      },
      {
        t: 'worked',
        title: 'Decoding an imprecise bus fault',
        problem: `A Cortex-M4 firmware (with the FPU in use) faults, and you read these values in the HardFault handler, before resetting anything:

\`\`\`
lr   = 0xffffffe9
x/8xw $msp:
  0x20001000 0x00000000 0x00000000 0x00000000
  0x00000000 0x080003c5 0x08000512 0x21000000
CFSR = 0x00000400
HFSR = 0x40000000
BFAR = 0x40002000
\`\`\`

Work out which stack holds the frame, what kind of fault this is, which numbers you can trust, and where to look in the source.`,
        steps: [
          {
            ask: 'Which stack, and was floating-point state stacked?',
            md: '0xE9 is 1110 1001 in binary. Bit 2 is clear, so the frame is on MSP, the stack that was dumped. Bit 4 is clear too, so floating-point state was stacked above the eight words, and the eight words are still at offsets 0 to 28.',
          },
          {
            ask: 'Is the frame believable?',
            md: 'The stacked xPSR is 0x21000000, and bit 24 (Thumb) is set. The stacked PC, 0x08000512, is even and in flash. So the frame looks healthy.',
          },
          {
            ask: 'What do CFSR and HFSR say?',
            md: 'CFSR 0x00000400 has only bit 10 set, in the bus-fault byte (BFSR = 0x04): **IMPRECISERR**. HFSR 0x40000000 is bit 30, FORCED: the bus fault escalated to HardFault because the BusFault handler is disabled, which is the default.',
          },
          {
            ask: 'Can you use BFAR?',
            md: 'No. BFARVALID (bit 15) is clear, so 0x40002000 is a stale value. Leave it out of your reasoning.',
          },
          {
            ask: 'So where is the faulting store, and who called that code?',
            md: 'An imprecise error means a buffered write failed after the core had moved on, so the stacked PC 0x08000512 is *after* the culprit. Use `disassemble /s` around it and look a few instructions earlier for a store through a suspect pointer. For the caller, the stacked LR 0x080003C5 with bit 0 cleared is the return address 0x080003C4, so ask `info line *(0x080003c5 - 3)`, which is 0x080003C2, inside the call.',
          },
        ],
        takeaway:
          'Check which stack and whether the frame is believable before you trust any number, read the cause from CFSR, and use BFAR only when BFARVALID says so. With IMPRECISERR the stacked PC is where you start searching backwards, not the line itself. Write all of it down before the reset.',
      },
      `## ESP32: Guru Meditation and core dumps

On a Cortex-M you collect the evidence yourself. On Espressif chips, ESP-IDF's panic handler does this work for you and prints a report on the console. On the Xtensa chips it has this shape:

\`\`\`
Guru Meditation Error: Core  0 panic'ed (LoadProhibited). Exception was unhandled.

Core  0 register dump:
PC      : 0x400d5e2b  PS      : 0x00060830  A0      : 0x800d1234  A1      : 0x3ffb4f60
...
EXCVADDR: 0x00000004  ...

Backtrace: 0x400d5e28:0x3ffb4f60 0x400d1231:0x3ffb4f80 0x400d0f44:0x3ffb4fa0
\`\`\`

(The values above are illustrative.) You read it the same way as a Cortex-M frame, asking why, what address, and where:

- The **cause** is given in words. \`LoadProhibited\` and \`StoreProhibited\` are a read or a write of an invalid address. \`IllegalInstruction\` and \`InstrFetchProhibited\` mean the PC went somewhere bad.
- **EXCVADDR** is the address that was accessed, the equivalent of BFAR. A small value such as \`0x00000004\` is a field at offset 4 of a **null** structure pointer.
- **PC** is the faulting instruction.
- **Backtrace** is a list of \`PC:SP\` pairs, innermost first.

Those are raw addresses, and you want source lines. \`idf.py monitor\` decodes them into function names and \`file:line\` automatically, using the project's ELF. Without it, the toolchain's \`addr2line\` does the same: \`xtensa-esp32-elf-addr2line -pfiaC -e build/app.elf 0x400d5e28\`.

On the RISC-V chips (C3, C6) the report lists RISC-V registers instead (\`MEPC\` is the faulting PC, \`MTVAL\` the bad address), and the idea is the same.

A **core dump** goes further than the panic report. With the core-dump component enabled, the panic handler saves every task's registers and stack to a flash partition, or prints them over UART. \`idf.py coredump-info\` summarises it. \`idf.py coredump-debug\` opens it in GDB, where \`bt\`, \`info threads\` and \`print\` work as if the device were halted at the moment of the crash.`,
      {
        t: 'check',
        questions: [
          {
            q: 'A tester sends you a saved console log with an ESP32 panic backtrace. Since then you have rebuilt the project with a small change. What do you need before `addr2line` can give you the right source lines?',
            kind: 'code',
            choices: [
              {
                t: 'The ELF of the build that crashed',
                ok: true,
                why: 'The addresses only mean something against the exact image that produced them. A rebuild can move functions, so a newer ELF maps the same addresses to different lines.',
              },
              {
                t: 'The current ELF, since only one line changed',
                why: 'One changed line can shift every function placed after it. The decoded lines would look plausible and be wrong, just as with a mismatched ELF in GDB.',
              },
              {
                t: 'The board, to run `idf.py monitor` again',
                why: "`idf.py monitor` decodes using the project's current ELF, which is now the new build, so it has the same mismatch. Decoding saved addresses does not need the board at all.",
              },
              {
                t: 'A core dump, because a backtrace cannot be decoded',
                why: 'A backtrace is a list of PC:SP pairs, and it decodes fine with the right ELF. A core dump gives more detail, but it is not needed for this.',
              },
            ],
          },
        ],
      },
      {
        t: 'callout',
        kind: 'security',
        md: `A crash report describes the firmware's internals: addresses, register contents, sometimes stack memory. A core dump is a copy of RAM, which may include keys and user data.

In production, decide deliberately where this information goes. Store it encrypted or restrict it, do not print stack contents on an open console, and treat the core-dump partition as sensitive.

You still need crash data, so the defence isn't to stop collecting it. The defence is to control who can read it.`,
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Halt or reset in the fault handler?',
        md: `During development, halt. A \`while (1)\` or a breakpoint instruction keeps the state in place for the debugger.

In production, record and reset. A device that hangs for ever is worse than one that restarts and reports.

Many projects select between the two with a build flag, and trigger the debugger only if one is attached.`,
      },
      {
        t: 'worked',
        title: 'Sizing a fault record that survives a reset',
        problem: `You want the production fault handler on a Cortex-M4 to save enough to find the line later, and then reset. It keeps the eight stacked words, EXC_RETURN, CFSR, HFSR and BFAR in a RAM region that survives reset, and the firmware reports them on the next boot. Work out the size of the record, and the checks that make sure the next boot reports only a real record.`,
        steps: [
          {
            ask: 'How many words of fault data are there?',
            md: 'Eight stacked words, plus EXC_RETURN, CFSR, HFSR and BFAR: 8 + 4 = 12 words, which is 12 × 4 = 48 bytes.',
          },
          {
            ask: 'How does the next boot tell a real record from whatever happens to be in that RAM?',
            md: 'Add a fixed marker word, written last, and a CRC over the fault words. On boot, report the record only if the marker matches and the CRC checks, then clear the marker so the same record is not reported twice. With those two words the record is 12 + 2 = 14 words, 14 × 4 = 56 bytes.',
          },
          {
            ask: 'Where does the handler get the frame address from?',
            md: 'From a few instructions of assembly at the very start of the handler, which test bit 2 of LR and pass MSP or PSP to the C code as a pointer. That way nothing has been pushed on top of the frame before you read it.',
          },
          {
            ask: 'What does the handler avoid, and what does it do last?',
            md: 'It avoids the normal drivers and `printf`, because the fault may be in them. It copies the words with plain loads and stores, writes the marker, and then resets the system deliberately. The report is printed on the next boot, once the drivers have been initialised again.',
          },
        ],
        takeaway:
          '56 bytes is enough to turn a crash in the field into a file and line. Keep the record small, write the marker last, check it before trusting it, and leave the printing to the next boot.',
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: reset-on-fault in the field',
        md: `Recording and resetting is the right default in production, with one trap: a fault that happens on every boot turns into a reset loop, and a device stuck in one may never get far enough to report or to accept an update.

- Count fault resets in the same surviving record. After a small number in a row, stop resetting and stay in a minimal safe state that can still report and be updated.
- Test the handler on a development unit by causing a fault on purpose (for example, a write through a bad pointer on a part where that faults) and check that the record appears after the reset.
- Do this before the handler ships. A fault handler is the hardest code to fix once a device has already failed in the field.`,
      },
      {
        t: 'widget',
        name: 'debug-session',
        props: { scenario: 'hardfault' },
        caption:
          "The simulated target ends up in its HardFault handler. This case is step 7 of the procedure: the stacked PC isn't code, so you have to use the stacked LR to find the line. The simulated core runs ARMv6-M code but has the ARMv7-M fault status registers, so you can read CFSR and HFSR. On a real Cortex-M0+ they do not exist.",
      },
      {
        t: 'exercise',
        prompt: `In a HardFault handler on a Cortex-M4 you read \`lr = 0xFFFFFFFD\` and \`CFSR = 0x00001000\`. (a) Which stack holds the exception frame? (b) Name the CFSR bit that is set.`,
        hints: [
          'These are two separate questions, so take them one at a time. For (a): which single bit of EXC_RETURN tells MSP from PSP, and what is the last hex digit in binary?',
          'For (b): 0x1000 has one bit set. Which bit number is it, and which of the three CFSR sub-registers (bits 7:0, 15:8, 31:16) contains it?',
          "Here's the method: look the bit number up in the table of CFSR bits above. The name describes *when* the bus fault happened, and that also tells you whether you can trust the stacked frame.",
        ],
        answer: {
          type: 'text',
          accept: ['[Ss][Tt][Kk][Ee][Rr][Rr]'],
          nudge: 'Bit 12 of CFSR, in the BusFault status byte: the fault happened while pushing the frame.',
        },
        solution: `(a) The last hex digit of \`0xFFFFFFFD\` is \`D\`, which is \`1101\` in binary, so bit 2 is set. The frame is on the **process stack (PSP)**, which means an RTOS task was running.

(b) Bit 12 is **STKERR**: a bus fault occurred while the core was pushing the exception frame. That means the task's stack pointer pointed outside valid memory, and the usual cause is that the task overflowed its stack.

The stacked frame is not trustworthy here, because stacking is what failed. Check the task's stack size and its high-water mark.`,
      },
      `## The same fault on three platforms

To finish, let's take one bug and see how differently the three course platforms report it. A structure pointer is null, and the code reads the field at offset 4. Before you read the table, predict what each platform reports and how you'd reach the source line.

| Platform | What you see | Where the line number comes from |
|---|---|---|
| MAX78000 (Cortex-M4) | The device header places ROM at address 0, so whether a read of address 4 faults depends on whether that ROM is readable by application code, which this project has not established: test it. If it faults: HardFault with HFSR.FORCED, CFSR shows PRECISERR and BFARVALID, BFAR = 4 | Stacked PC → \`info line\` or \`addr2line\` |
| MSPM0L2228 (Cortex-M0+) | Main flash starts at address 0, so a **read** of address 4 does not fault at all: it silently returns the reset vector. A write through the pointer does not change flash; whether it raises a HardFault is for TI's documentation or a test to settle, and there are no status registers either way | If it faults: stacked PC. If it does not: wrong data propagates, and you need a watchpoint or an assertion |
| ESP32 | \`Guru Meditation Error ... (LoadProhibited)\`, EXCVADDR = 0x00000004 | The printed backtrace, decoded by \`idf.py monitor\` |

The middle row is the one to remember, because it applies well beyond this chip. On a chip with memory mapped at address zero, a null-pointer read is not caught by hardware.

The only protection is your own check, or an MPU region covering the low addresses if the core has an MPU and you configure it. Do not rely on a crash to tell you a pointer was null.`,
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: adding an MPU guard region',
        md: `An MPU region over the low addresses catches null-pointer accesses, but a wrongly placed region catches everything else too. If it covers code or data the startup path needs, the device faults on every boot.

- Read your linker map before you choose the region's addresses, so you know what lives at the bottom of the memory map on your chip (on the MSPM0L2228 it is main flash).
- Add the region on a development unit, one region at a time, and check that the firmware still boots and runs before you add the next.
- Keep a way back in: with the reset line wired to the probe, you can connect under reset and reprogram a unit whose firmware faults straight after start-up.`,
      },
      {
        t: 'widget',
        name: 'debug-session',
        props: { scenario: 'bad-pointer' },
        caption: 'In this session a pointer goes wrong before the crash. Use a watchpoint to find where.',
      },
      {
        t: 'refs',
        items: [
          {
            title: 'Arm CMSIS 6 (core headers define SCB, CFSR bit positions)',
            url: 'https://github.com/ARM-software/CMSIS_6',
          },
          {
            title: 'TI MSPM0 device header (Cortex-M0+ configuration of the L222x)',
            url: 'https://github.com/TexasInstruments/mspm0-sdk/blob/main/source/ti/devices/msp/m0p/mspm0l222x.h',
          },
          {
            title: 'ESP-IDF (docs/en/api-guides/fatal-errors and core_dump)',
            url: 'https://github.com/espressif/esp-idf',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'In a Cortex-M exception frame, which stacked value tells you the instruction that was executing when the fault occurred?',
        kind: 'arch',
        choices: [
          {
            t: 'The stacked PC, at offset 24 in the exception frame',
            ok: true,
            why: "The core saves the address of the interrupted instruction as the exception's return address.",
          },
          {
            t: 'The LR register as seen inside the handler',
            why: "Inside the handler, LR holds EXC_RETURN. That's a special code describing how to return, and it isn't an address in your code.",
          },
          {
            t: 'The stacked R0, the first word of the frame',
            why: "R0 is the interrupted code's first argument or a scratch register. It's data, and often useful data, but it isn't a location in the program.",
          },
        ],
      },
      {
        q: 'CFSR reads 0x00000400 on a Cortex-M7. The stacked PC points at a harmless-looking instruction. Why?',
        kind: 'arch',
        choices: [
          {
            t: 'Bit 10, IMPRECISERR: the faulty write was reported late',
            ok: true,
            why: 'With an imprecise fault, the offending store is some instructions before the stacked PC. Search backwards from there for a write through a suspect pointer.',
          },
          {
            t: 'The stack frame is corrupt, so the stacked PC is meaningless',
            why: 'Nothing here indicates a stacking fault. The frame is valid. It records a point in the program that comes later than the faulty access.',
          },
          {
            t: 'The fault was caused by an interrupt, not by code',
            why: 'A bus fault is the result of an access made by executing code. What was delayed is the report of the fault, and its cause is still an instruction.',
          },
        ],
      },
      {
        q: 'Why does the fault-analysis method differ on an MSPM0L2228 compared with a MAX78000?',
        kind: 'arch',
        choices: [
          {
            t: 'A Cortex-M0+ has no CFSR or fault address registers',
            ok: true,
            why: 'ARMv6-M implements only HardFault. It leaves out the configurable fault status registers that ARMv7-M cores such as the Cortex-M4 have.',
          },
          {
            t: 'The MSPM0L2228 does not push an exception frame on a fault',
            why: 'All Cortex-M cores stack the same eight registers on exception entry, so that part of the method is identical.',
          },
          {
            t: 'TI chips use a different register for the program counter',
            why: 'The core is licensed from Arm, and its registers are the standard ones. What differs is the architecture version. The vendor has nothing to do with it.',
          },
        ],
      },
      {
        q: 'In a HardFault handler on a Cortex-M4 the frame reads: stacked PC = 0x00000000, stacked LR = 0x08001235, stacked xPSR = 0x00000000, CFSR = 0x00020000. The firmware calls callbacks through a table of function pointers. Where do you look for the faulty line?',
        kind: 'code',
        choices: [
          {
            t: 'Just before 0x08001234: the call whose return address was saved',
            ok: true,
            why: "The stacked PC is where a jump through a null pointer landed, so it isn't a place in the program. A call stores its return address in LR, so the stacked LR with its Thumb bit removed is the instruction after the call.",
          },
          {
            t: 'At address 0x00000000, because the stacked PC is the faulting instruction',
            why: "For a bad data access that would be right. Here the PC isn't code at all, and the T bit of xPSR is clear. The PC shows where the processor was sent, and it can't tell you which instruction sent it there.",
          },
          {
            t: 'At 0x08001235 exactly, because LR holds the address of the call instruction',
            why: "LR holds a return address with the Thumb bit set. The odd value isn't an address, and even with bit 0 cleared it's the instruction after the call.",
          },
          {
            t: 'Nowhere in the frame: with the PC destroyed, only CFSR and BFAR can help',
            why: 'BFAR only means something when BFARVALID is set, and here the only bit set is in the usage-fault half. The frame still holds one good code address.',
          },
        ],
      },
      {
        q: 'An ESP32 panic shows `StoreProhibited` and `EXCVADDR: 0x0000000c`. What is the most likely bug?',
        kind: 'code',
        choices: [
          {
            t: 'A write to a field at offset 12 through a null structure pointer',
            ok: true,
            why: 'When a store goes to a small address like this, the address is a null base pointer plus a field offset.',
          },
          {
            t: 'A stack overflow that has run down into the bottom of the address space',
            why: 'Overflows show up as stack canary or stack-overflow reports, or as corruption far from address zero. An access at 0xC points to a different kind of bug.',
          },
          {
            t: 'An illegal instruction at address 0x0000000c in the vector area',
            why: 'That would be reported with its own cause name, and it would be about the PC. EXCVADDR is a data address.',
          },
        ],
      },
      {
        q: 'Why should a production fault handler avoid calling the normal `printf` path?',
        kind: 'code',
        choices: [
          {
            t: 'The fault may be in the code, stack or heap that `printf` itself needs',
            ok: true,
            why: "A fault handler has to assume that as little as possible is still working. It's far more robust to record raw values with minimal code.",
          },
          {
            t: '`printf` cannot print hexadecimal addresses from inside a handler',
            why: 'It prints hexadecimal perfectly well. The concern is whether it can run at all in a damaged system.',
          },
          {
            t: 'Exception handlers are not allowed to call functions',
            why: 'Handlers call functions routinely. What matters is which functions are safe to call after a fault.',
          },
        ],
      },
      {
        q: 'A device stores core dumps in an unencrypted flash partition. What is the security concern?',
        kind: 'security',
        choices: [
          {
            t: 'A dump is a copy of RAM and may contain keys and user data',
            ok: true,
            why: 'Crash data is valuable to you and to an attacker for the same reason: it exposes internal state.',
          },
          {
            t: 'Core dumps slow the device down in normal operation, which aids timing attacks',
            why: "Dumps are only written on a crash, so normal performance isn't affected.",
          },
          {
            t: 'There is none, because dumps contain only addresses',
            why: 'Dumps contain memory contents, including stacks, and stacks hold whatever the tasks were processing.',
          },
        ],
      },
    ],
  },
];

const glossary: GlossaryTerm[] = [
  {
    term: 'JTAG',
    def: "IEEE 1149.1: a four-wire serial interface (TCK, TMS, TDI, TDO) for shifting bits through registers inside a chip. It was designed for testing boards, and it's also used for debug.",
  },
  {
    term: 'TAP',
    def: 'Test Access Port: the JTAG state machine and registers inside a device. TMS steers the state machine and TCK clocks it.',
  },
  {
    term: 'IDCODE',
    def: 'A 32-bit JTAG register that identifies the device. It holds a version, a part number and a JEP106 manufacturer code, and its bit 0 is always 1.',
  },
  {
    term: 'Boundary scan',
    def: 'A JTAG shift register with one cell at each pin of the chip. It lets a tool read and drive the pins without running any code.',
  },
  {
    term: 'SWD',
    def: "Serial Wire Debug: Arm's alternative to JTAG for debug access. It uses two wires (SWCLK, SWDIO) and sends packets instead of walking a state machine.",
  },
  {
    term: 'SWO',
    def: "Serial Wire Output: an optional one-way trace pin on Cortex-M3 and above, used for logging with very little overhead. Cortex-M0 and M0+ cores don't have it.",
  },
  {
    term: 'DAP',
    def: 'Debug Access Port: the Arm debug block you reach over SWD or JTAG. It is made of a Debug Port and one or more Access Ports.',
  },
  {
    term: 'Debug Port (DP)',
    def: 'The part of the DAP that speaks SWD or JTAG and selects an Access Port. Its ID register is DPIDR.',
  },
  {
    term: 'MEM-AP',
    def: "A memory Access Port: a bus master on the chip's internal bus that the debugger controls through its TAR (address) and DRW (data) registers.",
  },
  {
    term: 'Debug probe',
    def: "The hardware that converts USB commands into SWD or JTAG signals at the target's voltage. It's also called a debug adapter.",
  },
  {
    term: 'CMSIS-DAP',
    def: "Arm's open USB protocol for debug probes. Many inexpensive and on-board probes implement it.",
  },
  {
    term: 'DAPLink',
    def: "Open probe firmware that implements CMSIS-DAP and adds a USB serial port and drag-and-drop programming. The MAX78000FTHR's on-board MAX32625PICO runs it.",
  },
  {
    term: 'XDS110',
    def: "Texas Instruments' debug probe. It supports JTAG, cJTAG and SWD, and has an auxiliary UART.",
  },
  {
    term: 'USB Serial/JTAG controller',
    def: "Fixed-function logic inside the ESP32-S3, C3 and C6 that gives you a serial console and JTAG over the chip's own USB pins.",
  },
  {
    term: 'VTref',
    def: 'The pin on a debug connector that the target uses to tell the probe its I/O voltage. It is a sense input, not a supply.',
  },
  {
    term: 'Connect under reset',
    def: 'Attaching a debugger while it holds the target in reset, so that the core is halted before any firmware runs.',
  },
  {
    term: 'OpenOCD',
    def: 'Open On-Chip Debugger: host software that drives a probe and offers three servers, for GDB (port 3333), telnet (4444) and Tcl (6666).',
  },
  {
    term: 'GDB',
    def: 'The GNU debugger. With a remote target, it combines the symbols from an ELF on the host with memory and registers read from the chip.',
  },
  {
    term: 'Hardware breakpoint',
    def: "A comparator in the core's debug logic that halts execution at a chosen address. You need one for code in flash, and each core only has a few.",
  },
  {
    term: 'Software breakpoint',
    def: 'A breakpoint the debugger makes by replacing an instruction in RAM with a breakpoint instruction.',
  },
  {
    term: 'Watchpoint',
    def: 'A debug comparator that halts execution when a chosen memory address is written or read.',
  },
  {
    term: 'Exception frame',
    def: 'The eight words (R0 to R3, R12, LR, PC, xPSR) that a Cortex-M core pushes onto the stack when it takes an exception.',
  },
  {
    term: 'EXC_RETURN',
    def: 'The value you find in LR inside a Cortex-M handler. It encodes which stack holds the frame and which mode to return to.',
  },
  {
    term: 'CFSR',
    def: "Configurable Fault Status Register, at 0xE000ED28 on ARMv7-M cores. It combines the MemManage, BusFault and UsageFault status bits. Cortex-M0 and M0+ cores don't have it.",
  },
  {
    term: 'HardFault',
    def: "The Cortex-M catch-all fault exception. On ARMv6-M it's the only fault. On ARMv7-M the other faults escalate to it unless their own handlers are enabled.",
  },
  {
    term: 'Guru Meditation Error',
    def: "ESP-IDF's panic report. When a fatal exception occurs, it prints the cause, a register dump and a backtrace on the console.",
  },
  {
    term: 'Core dump',
    def: 'A saved copy of the registers and task stacks at the time of a crash, which you can analyse later in GDB.',
  },
];

const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: 'OpenOCD cannot find the probe',
    area: 'Debug probe',
    causes:
      'The USB cable is charge-only, a udev rule or driver is missing, another program is holding the probe, or you gave OpenOCD the wrong interface file.',
    fix: "Check that the probe shows up in `lsusb`. Then install OpenOCD's udev rules, close IDEs and any other OpenOCD instances, and make sure the interface file matches the probe's firmware.",
  },
  {
    symptom: 'IDCODE or DPIDR reads as all zeros or all ones',
    area: 'JTAG/SWD',
    causes:
      "The target isn't powered, ground or VTref is missing, a signal isn't connected, or an on-board probe is contending with an external one.",
    fix: 'Measure the target supply and VTref, then check the continuity of each line. Isolate the on-board probe if there is one, and lower `adapter speed`.',
  },
  {
    symptom: 'Debugger connects only immediately after power-up, or not at all on a board that otherwise runs',
    area: 'JTAG/SWD',
    causes: 'The firmware reconfigures the debug pins, or it enters a low-power mode that stops the debug clock.',
    fix: 'Connect under reset, which needs the reset line wired to the probe. Once you are in, erase or fix the firmware.',
  },
  {
    symptom: 'OpenOCD reports an unknown target or flash driver',
    area: 'OpenOCD',
    causes: "The OpenOCD build you're running doesn't include support for the chip.",
    fix: "Switch to the vendor's build (the MSDK's for MAX78000, Espressif's fork for ESP32) or to a recent upstream build (MSPM0).",
  },
  {
    symptom: 'GDB: "Cannot insert hardware breakpoint"',
    area: 'GDB',
    causes: "All of the core's breakpoint comparators are in use, including the one that stepping needs.",
    fix: 'Delete or disable some breakpoints, use `tbreak` where a one-shot breakpoint will do, and keep one comparator free.',
  },
  {
    symptom: 'Breakpoints hit on the wrong lines and variables show nonsense',
    area: 'GDB',
    causes: "The ELF you gave GDB isn't the build that's in flash.",
    fix: 'Reflash from the same ELF. If you want to confirm the mismatch first, run `compare-sections`.',
  },
  {
    symptom: 'Variables show <optimized out> and stepping jumps around',
    area: 'GDB',
    causes: 'This is an optimised build. Its variables live in registers and its instructions have been reordered.',
    fix: 'Build with `-Og`, or read the disassembly and the registers directly.',
  },
  {
    symptom: 'Target resets while halted in the debugger',
    area: 'GDB',
    causes: 'A watchdog kept running while the core was stopped, and it timed out.',
    fix: "Turn on the chip's debug-freeze option for the watchdog, or disable the watchdog in debug builds.",
  },
  {
    symptom: 'Device hangs with the PC in Default_Handler or HardFault_Handler',
    area: 'Faults',
    causes:
      'The core took an exception that nothing handles. The cause is recorded in the stacked frame, and in CFSR on Cortex-M3/M4/M7.',
    fix: 'Read EXC_RETURN to find which stack holds the frame, dump eight words from that stack, then convert the stacked PC and LR to source lines.',
  },
  {
    symptom: 'ESP32 prints a Guru Meditation Error with raw addresses',
    area: 'Faults',
    causes: "A fatal exception occurred, and the terminal you're using doesn't decode addresses.",
    fix: "Use `idf.py monitor`, which decodes them for you, or run the toolchain's `addr2line -e build/<app>.elf` on the backtrace addresses.",
  },
];

const refs: Reference[] = [
  {
    org: 'OpenOCD',
    title: 'OpenOCD source, configuration scripts and flash drivers',
    url: 'https://github.com/openocd-org/openocd',
  },
  {
    org: 'Arm',
    title: 'CMSIS 6 core headers (SCB and fault register definitions)',
    url: 'https://github.com/ARM-software/CMSIS_6',
  },
  {
    org: 'Analog Devices',
    title: 'MSDK (includes the OpenOCD build and MAX78000 target files)',
    url: 'https://github.com/analogdevicesinc/msdk',
  },
  {
    org: 'Analog Devices',
    title: 'MAX78000 Feather board documentation',
    url: 'https://github.com/analogdevicesinc/MaximAI_Documentation/blob/main/MAX78000_Feather/README.md',
  },
  { org: 'Texas Instruments', title: 'MSPM0 SDK', url: 'https://github.com/TexasInstruments/mspm0-sdk' },
  {
    org: 'Texas Instruments',
    title: 'MSPM0L222x, MSPM0L122x datasheet (SLASF94A)',
    url: 'https://www.ti.com/lit/ds/symlink/mspm0l2228.pdf',
    note: 'Table 8-4 has the memory map, including the three views of SRAM.',
  },
  {
    org: 'Texas Instruments',
    title: 'MSPM0 L-Series Technical Reference Manual (SLAU847)',
    url: 'https://www.ti.com/lit/pdf/slau847',
    note: 'Section 1.4.2 covers the SWD security levels and passwords. Section 1.4.3 covers the bootstrap loader.',
  },
  { org: 'Texas Instruments', title: 'UniFlash', url: 'https://www.ti.com/tool/UNIFLASH' },
  {
    org: 'MITRE',
    title: 'eCTF 2026 rules: MSP-LITO-L2228 board and external XDS110',
    url: 'https://rules.ectf.mitre.org/2026/getting_started/mspm0l2228.html',
  },
  {
    org: 'MITRE',
    title: 'eCTF 2026 rules: OpenOCD (debugging)',
    url: 'https://rules.ectf.mitre.org/2026/getting_started/openocd.html',
  },
  {
    org: 'MITRE',
    title: 'eCTF 2026 rules: bootloader (UniFlash, update mode, eCTF tools)',
    url: 'https://rules.ectf.mitre.org/2026/system/bootloader.html',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF (JTAG debugging, fatal errors and core dump guides under docs/en/api-guides)',
    url: 'https://github.com/espressif/esp-idf',
  },
];

export default { skills, lessons, labs: [], glossary, troubleshooting, refs } satisfies SectionPart;
