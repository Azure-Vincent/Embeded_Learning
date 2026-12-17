// eCTF platforms track, lessons 4-6: MSPM0L2228 (eCTF 2026), cross-platform comparison, reading competition docs.
// Every hardware / tooling / year statement is taken from docs/FACTS.md (round 2) or from the primary document cited
// next to it (TI datasheet SLASF94A, TRM SLAU847F, the 2026 rules pages and reference repository). Nothing was run on hardware.
import { S, NOT_LOADED as N, src } from './src.ts';
import type { Lesson } from '../../../core/types.ts';

const mspm0: Lesson = {
  id: 'ectf-plat-mspm0',
  title: 'Texas Instruments MSPM0L2228 (eCTF 2026)',
  minutes: 65,
  summary:
    'A Cortex-M0+ with one 32 KB RAM that is visible at three addresses. It is built with TI Arm Clang in Docker and loaded through a MITRE bootloader. Read the memory map before you port a single line.',
  skills: ['ectf-plat-mspm0-map'],
  blocks: [
    `## What is different about this platform's memory map

The MSPM0L2228 is the microcontroller of the eCTF 2026 reference design. Its memory map doesn't follow the habits you may have formed on other Cortex-M parts, and the RAM address is where you'll notice it first.

Here are three things you can observe, and at first they look like they contradict each other:

- The reference linker script gives the SRAM origin as \`0x20200000\`, where many Cortex-M parts have RAM at \`0x20000000\`.
- TI's datasheet lists SRAM at \`0x20000000\`, at \`0x20100000\` and at \`0x20200000\`.
- In a debugger, a variable that the map file puts at \`0x20200010\` can also be read at \`0x20000010\`.

All three observations are correct, and they are consistent with each other. They also mean that the RAM address is a design decision, and you can only make it once you know what the three ranges are.

In this lesson we'll work that out from the memory map. Then we'll cover the rest of the 2026 platform: the board, the bootloader, the build, the debugger and the security features.`,

    `## The chip and the board

Start with an inventory of the chip, taken from TI's device header, linker file and datasheet.

- **Core.** An Arm Cortex-M0+ (r0p1) with an MPU, a relocatable vector table (VTOR present) and 2 NVIC priority bits, which gives four interrupt priority levels${src('mspm0l222x.h', S.tiHdr)}. The maximum CPU frequency is **32 MHz** and the supply is 1.62 V to 3.6 V${src('datasheet SLASF94A, Features', S.tiDs)}. The 2026 reference Makefile builds with \`-mcpu=cortex-m0plus -march=thumbv6m -mfloat-abi=soft\`${src('2026 firmware Makefile', S.y2026make)}. Read those flags as a description of the core: ARMv6-M, no floating-point unit, no divide instruction.
- **Main flash.** 256 KB with ECC at **\`0x00000000\`**, in 1 KB sectors. It is organised as two 128 KB banks (bank 1 starts at \`0x00020000\`) that can swap addresses. Endurance is 100 000 program/erase cycles for the lowest 32 KB and 10 000 for the rest. No data-flash region is listed for this part${src('datasheet Table 8-4 and section 8.10', S.tiDs)}.
- **SRAM.** One 32 KB memory "with ECC or parity", reachable through three address ranges. That is the subject of the next section.
- **NONMAIN configuration memory.** 1 KB of flash at \`0x41C00000\` that holds the boot policy: \`BCR_CONFIG\` at \`0x41C00000\` and \`BSL_CONFIG\` at \`0x41C00100\`${src('mspm0l2228.cmd', S.tiCmd, 'datasheet Table 8-4', S.tiDs)}.
- **Peripherals** in the device header: UART0 to 4, I2C0 to 2, SPI0 and 1, a 12-bit ADC, a comparator, a voltage reference, general-purpose timers (TIMG0/4/5/8/12) and an advanced timer (TIMA0), GPIO ports A, B and C, DMA, a segment **LCD** controller, an RTC, a window watchdog, and a battery-backed low-frequency subsystem (**LFSS**)${src('mspm0l222x.h', S.tiHdr)}.
- **Security modules:** **AESADV** (the AES accelerator), **TRNG**, **KEYSTORECTL** (the key store) and a CRC unit${src('mspm0l222x.h', S.tiHdr)}. We'll come back to these in detail below.

**The board** is the **MSP-LITO-L2228**, a custom board that TI designed and donated for the competition. It isn't sold. MITRE describes TI's LP-MSPM0L2228 LaunchPad as "largely interchangeable" for teams buying extra boards.

One thing about this board will surprise you if you've come from the MAX78000: the debug probe is **not on the board**. You connect an external TI **XDS110** with 8 female-to-female jumper wires, matching the silkscreen labels on both sides, and it appears to your PC as a serial device${src('2026 board page', S.r26board)}. (The LaunchPad, by contrast, has an XDS110 on board${src('LaunchPad page', S.tiLp)}.)

The MSP-LITO-L2228's schematic is distributed to teams and was not read for this course.`,

    {
      t: 'widget',
      name: 'mcu-block-diagram',
      props: { platform: 'mspm0l2228' },
      caption:
        'Compare this with the MAX78000 diagram from the last lesson. There is one core instead of two, a quarter of the RAM, and the security blocks have different names.',
    },

    `## One RAM, three views

Now we can resolve the puzzle from the start of the lesson. The Arm architecture reserves \`0x20000000\` to \`0x3FFFFFFF\` for SRAM and leaves the rest to the vendor. TI maps this part's single 32 KB SRAM into that range **three times**${src('datasheet SLASF94A Table 8-4', S.tiDs, 'TRM SLAU847F section 1.3.2', S.tiTrm)}:

| Address range | View | What an access through it gets |
|---|---|---|
| \`0x20000000\` to \`0x20007FFF\` | Default, **ECC-checked** | 8 check bits per 64 data bits: single-bit errors corrected, double-bit errors detected. Writes take two cycles |
| \`0x20100000\` to \`0x20107FFF\` | **Parity-checked** | 1 parity bit per byte: single-bit errors detected, not corrected |
| \`0x20200000\` to \`0x20207FFF\` | **Unchecked** | No integrity check at all |
| \`0x20300000\` to \`0x20307FFF\` | ECC / parity code | Reads back the check bits themselves |

These ranges are **aliases**, which means the same physical memory cells answer at each one. In TI's words, writing data to \`0x20000000\` "will cause the same data to appear at" \`0x20200000\`. There are 32 KB in total. There are not 96.

Which view does the build use? TI's linker file for the part and the eCTF 2026 reference \`firmware.ld\` both declare \`SRAM : origin = 0x20200000, length = 0x8000\`${src('mspm0l2228.cmd', S.tiCmd, '2026 firmware.ld', S.y2026ld)}. That is the unchecked view.

So all three observations fit. The linker script's \`0x20200000\` is not a typo. \`0x20000000\` is also valid RAM, as the datasheet says. And a debugger that reads one variable at two addresses is showing you two views of one cell.

If the data is the same through every view, what differs? The behaviour when there is an error. Two rules from the TRM follow from that, and both cause real problems in practice:

1. **Pick one view per memory location.** The check bits are written by whichever view you write through. If you write through the parity view and read through the ECC view, the stored code is the wrong kind: "an ECC error may be generated".
2. **Initialise before you read through a checked view.** SRAM contents are random at power-up, so the check bits don't match the data. If you read a never-written location through the ECC or parity view, the read can raise an error and hard-fault the processor.`,

    {
      t: 'figure',
      caption:
        'Three address windows onto one 32 KB SRAM, plus a fourth window onto the stored check bits. The addresses and checks are from the datasheet memory map and TRM section 1.3.2; box sizes are illustrative.',
      svg: `<svg viewBox="0 0 680 244" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs>
    <marker id="ectfp4-view-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="12" y="12" width="270" height="48" rx="4" fill="var(--ok-soft)" stroke="var(--line)"/>
  <text x="24" y="32">0x20000000 to 0x20007FFF</text>
  <text x="24" y="51" fill="var(--muted)">ECC-checked (default view)</text>
  <rect x="12" y="70" width="270" height="48" rx="4" fill="var(--warn-soft)" stroke="var(--line)"/>
  <text x="24" y="90">0x20100000 to 0x20107FFF</text>
  <text x="24" y="109" fill="var(--muted)">parity-checked</text>
  <rect x="12" y="128" width="270" height="48" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="24" y="148">0x20200000 to 0x20207FFF</text>
  <text x="24" y="167" fill="var(--muted)">unchecked (linker files use it)</text>
  <rect x="12" y="186" width="270" height="48" rx="4" fill="var(--sunk)" stroke="var(--line)"/>
  <text x="24" y="206">0x20300000 to 0x20307FFF</text>
  <text x="24" y="225" fill="var(--muted)">ECC / parity code</text>
  <line x1="282" y1="36" x2="438" y2="80" stroke="currentColor" stroke-width="1.5" marker-end="url(#ectfp4-view-arrow)"/>
  <line x1="282" y1="94" x2="438" y2="98" stroke="currentColor" stroke-width="1.5" marker-end="url(#ectfp4-view-arrow)"/>
  <line x1="282" y1="152" x2="438" y2="116" stroke="currentColor" stroke-width="1.5" marker-end="url(#ectfp4-view-arrow)"/>
  <line x1="282" y1="210" x2="438" y2="210" stroke="currentColor" stroke-width="1.5" stroke-dasharray="5 4" marker-end="url(#ectfp4-view-arrow)"/>
  <rect x="440" y="50" width="228" height="96" rx="6" fill="var(--copper-soft)" stroke="currentColor"/>
  <text x="554" y="90" text-anchor="middle" font-weight="bold">one 32 KB SRAM</text>
  <text x="554" y="112" text-anchor="middle">the same cells</text>
  <rect x="440" y="186" width="228" height="48" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="554" y="215" text-anchor="middle">its stored check bits</text>
</svg>`,
    },

    {
      t: 'widget',
      name: 'memory-map',
      props: { platform: 'mspm0l2228' },
      caption:
        'Select each of the three SRAM views in turn and compare the base, the size and the error checking. Then try the quiz question: which view contains 0x20100124?',
    },

    {
      t: 'check',
      questions: [
        {
          q: `The map file puts the bottom of the stack area at \`0x20207F00\`. In a debugger you want to read the same cell through the ECC-checked view. Which address do you type?`,
          kind: 'arch',
          choices: [
            {
              t: `0x20007F00`,
              ok: true,
              why: `The views differ only in their base. The offset into the RAM is 0x20207F00 − 0x20200000 = 0x7F00, and the ECC view starts at 0x20000000, so the same cell is at 0x20007F00.`,
            },
            {
              t: `0x20107F00`,
              why: `This is the same offset in the window at 0x20100000, which is the parity-checked view. Match the base to the view you want.`,
            },
            {
              t: `0x20307F00`,
              why: `The window at 0x20300000 returns the stored check bits for that cell. It doesn't return the data itself.`,
            },
            {
              t: `0x20027F00`,
              why: `That address lies past the end of the 32 KB ECC window, which stops at 0x20007FFF. The views are separated by 0x100000, so the offset 0x7F00 stays the same in each.`,
            },
          ],
        },
      ],
    },

    {
      t: 'predict',
      q: `The reference firmware is linked against the unchecked view, so its start-up code initialises \`.data\` and \`.bss\` through \`0x202xxxxx\` addresses. A teammate adds a "free integrity check": a routine that re-reads one important global through its \`0x200xxxxx\` (ECC-checked) address instead. Nothing else changes. What should you expect?`,
      choices: [
        {
          t: 'The same bytes are there, but the ECC code for them was never written, so the checked read may report an error or fault',
          ok: true,
          why: 'The check bits are only kept up to date by writes made through a checked view. Data stored through the unchecked view has no valid ECC code, so a checked read of it can flag an error that isn’t real.',
        },
        {
          t: 'A bus fault on every read, because this chip has no memory mapped at 0x20000000',
          why: 'The datasheet memory map lists 0x20000000 as the default view of the SRAM, so the address is valid. Think about what an access through that particular view checks.',
        },
        {
          t: 'A different value, because 0x20000000 and 0x20200000 are separate 32 KB memories',
          why: 'The part has 32 KB of SRAM in total. The three ranges are aliases onto the same cells, so the stored bytes are identical whichever range you use.',
        },
        {
          t: 'Silent correction of any bit that flipped since boot, because ECC is computed when the read happens',
          why: 'A read can only compare the data against a code that was stored at write time. If no code was stored through this view, there is nothing valid to compare with.',
        },
      ],
      reveal: `The data is the same, because aliases share cells. But whether a location passes an integrity check depends on its *whole history*. One read can't settle it.

Here's why. The ECC code is stored when a write goes through the ECC view. The start-up code and every assignment in the program wrote through the unchecked view, so the code bits for that global are whatever they happened to be. TI's TRM warns against exactly this mixing, and it says a checked read of a location that wasn't initialised through that view can hard-fault${src('TRM SLAU847F section 1.3.2', S.tiTrm)}.

If you want ECC on some data, do it properly. That takes four things:

- give that data its own linker region in the \`0x200xxxxx\` range;
- make sure the start-up code initialises it through the same range;
- decide what the fault handler does when an error is reported;
- accept the two-cycle writes.

Until you've done all that, the checked views are not a free upgrade.`,
    },

    {
      t: 'callout',
      kind: 'why',
      title: 'The transferable lesson',
      md: `"SRAM is at 0x20000000" is a habit. It isn't a fact about Cortex-M, and neither is "RAM has one address". The memory map belongs to the *device*.

So on every new part, open the datasheet's memory-map table and the vendor's linker file together. For flash and for RAM, write down the base, the size, and **anything listed more than once**.

Here that table tells you there is one RAM with three views and different error checking. A linker script alone would never give you that information. It also hands you a design choice (which view, for which data) that you otherwise wouldn't know you had.`,
    },

    {
      t: 'callout',
      kind: 'security',
      title: 'Why a security design cares which view it uses',
      md: `Fault-injection attacks work by flipping bits: in a comparison result, in a loop counter, in a "PIN verified" flag.

Think about what each view does with a flipped bit in RAM. Through the unchecked view, the flipped bit is now the value and nothing notices. Through the ECC view, a single flipped bit is corrected and a double flip is reported. That makes the checked views one possible layer against glitching *stored* state.

That layer has limits. The checked views don't protect CPU registers or the instruction being executed. They only help if the fault handler fails closed. And they cost you slower writes and the initialisation rules above.

Whether to use them is a design decision. Make it deliberately and test it on a board you own. Don't inherit it as a default from the reference linker script.`,
    },

    `## The eCTF 2026 layout on top of the chip

As on the MAX78000, the competition puts its own layout on top of the chip's memory map. The 2026 rules divide the 256 KB of flash like this${src('2026 detailed specifications', S.r26detail)}:`,

    {
      t: 'ascii',
      text: `eCTF 2026 flash layout on the MSPM0L2228 (from the rules; SRAM line from firmware.ld)

0x0003FFFF ┌───────────────────────────┐
           │ RESERVED      len 0x0400  │  0x0003FC00   <- reserved for the bootloader
0x0003FC00 ├───────────────────────────┤
           │ APP2          len 0x5800  │  0x0003A400   <- team firmware, second region
0x0003A400 ├───────────────────────────┤
           │ FAT           len 0x0400  │  0x0003A000   <- file allocation table, fixed address
0x0003A000 ├───────────────────────────┤
           │ APP1 (FLASH)  len 0x34000 │  0x00006000   <- team firmware is linked here
0x00006000 ├───────────────────────────┤
           │ BOOTLOADER    len 0x6000  │  0x00000000   <- MITRE eCTF bootloader
0x00000000 └───────────────────────────┘

0x20207FFF ┌───────────────────────────┐
           │ SRAM          len 0x8000  │  0x20200000   <- the unchecked view of the one 32 KB RAM
0x20200000 └───────────────────────────┘

0x41C00100   BSL_CONFIG   (NONMAIN)
0x41C00000   BCR_CONFIG   (NONMAIN)`,
      caption:
        'You can check that the regions account for all of flash: 0x6000 + 0x34000 + 0x400 + 0x5800 + 0x400 = 0x40000, the whole 256 KB.',
    },

    `There are four things to notice in that layout.

1. **You don't own address zero.** A Cortex-M0+ takes its initial stack pointer and reset vector from the vector table, and after reset that table is at address 0. Address 0 is inside the BOOTLOADER region, so MITRE's bootloader runs first and then hands over to the team image at \`0x6000\`. The core's VTOR register is what lets a vector table live there${src('mspm0l222x.h', S.tiHdr)}.
2. **The file allocation table has a fixed address,** \`0x0003A000\`. The reference design gives the reason: "the data structure location must be known by the secure bootloader"${src('2026 firmware.ld', S.y2026ld, 'filesystem.h', S.y2026fs)}. The rules define the table as 8 entries of 24 bytes (UUID, length, padding, address). When a layout constraint comes from the specification, it isn't yours to move.
3. **The rules and the reference linker script disagree by one sector.** The published \`firmware.ld\` gives APP2 a length of \`0x5C00\`, which runs to the very end of flash. The rules give \`0x5800\` and reserve the last \`0x400\` bytes for the bootloader. The rules are the specification, so if your image grows into APP2, the last sector isn't yours. This is exactly the kind of difference you only find by reading both documents.
4. **The stack is small.** The reference linker script passes \`--stack_size=256\` and places \`.stack\` at the high end of SRAM${src('2026 firmware.ld', S.y2026ld)}. That is 256 bytes of stack out of 32 KB of RAM. On this platform, deep call chains, large local buffers and recursion are design risks. They are more than style issues.`,

    `## The 2026 system and its requirements

So what does the firmware in that layout have to do? The 2026 system is a **Hardware Security Module** (HSM): a "permissioned file storage and transfer system". The rules and the firmware headers describe it like this${src('2026 functional requirements', S.r26func, '2026 detailed specifications', S.r26detail, 'commands.h', S.y2026cmds, 'filesystem.h', S.y2026fs, 'security.h', S.y2026sec, 'host_messaging.h', S.y2026msg)}:

- The HSM stores **files** in 8 slots. Names are up to 32 bytes, contents are up to 8192 bytes, and each file has a 16-byte UUID.
- Each file belongs to a 16-bit **group ID**. An HSM holds permissions per group: \`R\` (read), \`W\` (write) and \`C\` (receive), written like \`1234=RW-:aabb=RWC\`.
- A **PIN** of exactly 6 lowercase hex characters protects operations.

The HSM answers six commands:

| Command | Needs | What it does |
|---|---|---|
| List | PIN | Lists the files on this HSM |
| Read | PIN + read permission for the file's group | Returns a file's contents |
| Write | PIN + write permission | Stores a file in a slot (overwrites it); must survive power loss |
| Listen | no PIN | Serves exactly one request from a neighbouring HSM |
| Interrogate | PIN | Lists the neighbour's files for which this HSM has receive permission |
| Receive | PIN + receive permission | Copies a file (name, UUID, group, contents) from the neighbour |

On the wire, each packet starts with a header: the magic byte \`%\`, a one-byte opcode (\`L\`, \`R\`, \`W\`, \`C\`, \`I\`, \`N\`, plus \`A\` ack, \`D\` debug, \`E\` error) and a 16-bit length.

The rules also set maximum times: wake 1 s, list 500 ms, read/write/receive 3 s, interrogate 1 s, and **any operation with an invalid PIN 5 s**.

**Security requirements (three, summarised)**${src('2026 security requirements', S.r26sec)}:

- **SR1.** No file action without a validly provisioned HSM that holds the matching permission for that file's group. (Receive permission also gates Interrogate.)
- **SR2.** No PIN-protected action without prior knowledge of the PIN. The PIN itself must not leak either.
- **SR3.** An HSM only receives files that were generated by a valid HSM with write permission for that group. This is file integrity and authenticity.

Who is the attacker here? In the attack phase the attacker is modelled as an insider Technician who has one HSM *and its PIN*${src('2026 attack flags', S.r26flags)}. So the PIN is not the last line of defence for other groups' files. The permissions (SR1) have to hold against someone who can legitimately log in.

MITRE's README also tells teams **not to fork** the repository. Clone it and push to a private repository instead${src('2026 README', S.y2026readme)}. A public fork of your secure design can be read by the teams who will later attack it.`,

    `## Pins, GPIO and peripheral configuration

The reference design uses two UARTs at 115200 baud and two GPIOs${src('ti_msp_dl_config.h', S.y2026dl, 'simple_uart.h', S.y2026uart, '2026 board page', S.r26board)}:

| Function | Peripheral | Pins |
|---|---|---|
| Control interface (host ↔ HSM) | UART0 | PA10 TX, PA11 RX |
| Transfer interface (HSM ↔ HSM) | UART1 | PA8 TX, PA9 RX, with TX↔RX crossed between the two boards and a shared ground |
| Status LED D1 | GPIO | PB14 |
| Button S2 | GPIO | PB21 (internal pull-up) |

The CPU clock is configured as 32 MHz (\`CPUCLK_FREQ 32000000\`), which is also the part's maximum.

On this family, you set up pins and peripherals through TI's **driverlib**, its peripheral driver library. (The reference Makefile links the driverlib build for \`mspm0l122x_l222x\`${src('2026 firmware Makefile', S.y2026make)}.)

The reference design's \`ti_msp_dl_config.c\` says in its header that it was generated by TI's **SysConfig** tool. You don't need SysConfig to build the design. You do need to understand what it generated, because the order of the steps matters. The fragment below is condensed from that file${src('ti_msp_dl_config.c', S.y2026dlc)}.`,

    {
      t: 'code',
      lang: 'c',
      status: 'reviewed',
      caption:
        "UART0, the LED and the button on the MSPM0L2228, condensed from the eCTF 2026 reference design's SysConfig-generated ti_msp_dl_config.c. It was transcribed, and it was not compiled or run here.",
      code: String.raw`/* 1. Reset, then power the peripherals. An unpowered peripheral ignores register writes. */
DL_GPIO_reset(GPIOA);
DL_UART_Main_reset(UART0);
DL_GPIO_enablePower(GPIOA);
DL_GPIO_enablePower(GPIOB);
DL_UART_Main_enablePower(UART0);
delay_cycles(POWER_STARTUP_DELAY);

/* 2. Route the pads: each has an IOMUX entry selecting GPIO or a peripheral function. */
DL_GPIO_initPeripheralOutputFunction(IOMUX_PINCM25, IOMUX_PINCM25_PF_UART0_TX);  /* PA10 */
DL_GPIO_initPeripheralInputFunction (IOMUX_PINCM26, IOMUX_PINCM26_PF_UART0_RX);  /* PA11 */
DL_GPIO_initDigitalOutput(IOMUX_PINCM35);                                        /* PB14, LED */
DL_GPIO_initDigitalInputFeatures(IOMUX_PINCM63,                                  /* PB21, S2  */
    DL_GPIO_INVERSION_DISABLE, DL_GPIO_RESISTOR_PULL_UP,
    DL_GPIO_HYSTERESIS_DISABLE, DL_GPIO_WAKEUP_DISABLE);
DL_GPIO_setPins(GPIOB, DL_GPIO_PIN_14);
DL_GPIO_enableOutput(GPIOB, DL_GPIO_PIN_14);

/* 3. Clock the UART, set the frame format, then the baud-rate divisors. */
DL_UART_Main_setClockConfig(UART0, &uart_clock_cfg);   /* BUSCLK, divide by 1 */
DL_UART_Main_init(UART0, &uart_cfg);                   /* 8 data bits, no parity, 1 stop bit */
DL_UART_Main_setOversampling(UART0, DL_UART_OVERSAMPLING_RATE_16X);
DL_UART_Main_setBaudRateDivisor(UART0, 17, 23);        /* 115200 baud from 32 MHz */

/* 4. Enable it last. */
DL_UART_Main_enable(UART0);`,
      explain: [
        {
          lines: '1-7',
          md: 'MSPM0 peripherals have their own reset and power-enable controls, and they need a short delay after power-up. If you skip this step, every later write appears to do nothing. That is the classic first-day bug on this family.',
        },
        {
          lines: '9-11',
          md: 'Pin multiplexing is a separate step. The IOMUX entry is named after the *pad* (`PINCM25` is PA10 on this package) and not after the port pin, which is why the reference header defines both. If you don’t switch the pad to the UART function, the UART runs and nothing leaves the chip.',
        },
        {
          lines: '12-17',
          md: 'PB14 becomes a digital output, and it is driven high before its output driver is enabled so that the LED starts in a known state. PB21 is an input with the internal pull-up, so S2 reads 1 when released and 0 when pressed. That is the level the bootloader samples at reset.',
        },
        {
          lines: '19-23',
          md: 'The UART is clocked from the 32 MHz bus clock with 16× oversampling. Let’s work out the divisor: 32 000 000 / (16 × 115 200) = 17.36. The integer part is 17, and the fraction, expressed in 64ths, is about 23. Those are the two arguments on line 23. If the clock tree changes, these two numbers must change with it.',
        },
      ],
    },

    {
      t: 'callout',
      kind: 'mistake',
      title: 'Talking to the wrong UART',
      md: `The 2026 design has **two** serial interfaces with different jobs. UART0 on PA10/PA11 is the host control interface, and UART1 on PA8/PA9 carries HSM-to-HSM transfers${src('simple_uart.h', S.y2026uart)}.

Three wiring mistakes all look exactly like dead firmware: an adapter on the wrong pair, TX and RX not crossed, and two boards without a common ground.

The distinction matters for security too, because the two interfaces face different parties. UART1's peer is *another device*. In the attack phase the attacker may have modified or simulated that device, and the Listen command answers it without any PIN.`,
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: joining two boards, or a board and an adapter',
      md: `The transfer interface is the first time you wire this board to another powered device, and the GPIO electrical limits (thresholds, drive current) are among the facts this lesson has not verified. They are in datasheet SLASF94A, section 7.

- Read section 7 before you connect anything, and check the other device's logic level against it. A USB-serial adapter's level is that adapter's specification, not this board's.
- Connect ground first, then cross TX to RX in both directions. Two TX pins wired together are two outputs driving against each other.
- Connect with both boards unpowered, then power them together.
- Change one wire at a time when something doesn't work, and check the pin labels against the table above, not against memory of another board.`,
    },

    `## Development environment and build

**Host software.** You need Git, Docker and **uv** on your PC. The MITRE tools run as \`uvx ectf …\`, so nothing else is installed on the host${src('2026 machine setup', S.r26setup)}. The pre-approved languages are C, C++ and Rust.

The firmware build itself happens in a **Docker** image (\`firmware/Dockerfile\`, \`FROM ubuntu:24.04\`). The image contains the **TI MSPM0 SDK** at tag \`mspm0_sdk_2_06_00_05\` and **TI Arm Clang** \`ti-cgt-armllvm_4.0.3.LTS\` (\`tiarmclang\`, \`tiarmobjcopy\`). Note the compiler: it is **not** \`arm-none-eabi-gcc\`${src('2026 Dockerfile', S.y2026docker, '2026 firmware Makefile', S.y2026make)}.`,

    {
      t: 'code',
      lang: 'bash',
      status: 'reviewed',
      caption: 'The eCTF 2026 reference build, from the repository and the rules. These commands were not run here.',
      code: `# 1. build the container image
docker build -t build-hsm ./firmware

# 2. generate global secrets for your groups (ectf26_design needs Python >= 3.12)
uvx --with-editable ./ectf26_design --from ectf26_design secrets global.secrets <groups>

# 3. build one HSM image with its PIN and permissions
docker run --rm -v ./firmware:/hsm -v ./global.secrets:/secrets/global.secrets:ro -v ./build:/out \\
    -e HSM_PIN='1a2b3c' -e PERMISSIONS='1234=R--:4321=RWC' build-hsm
#   build.sh runs secrets_to_c_header.py, then make -> ./build/hsm.elf and ./build/hsm.bin`,
      explain: [
        {
          lines: '8',
          md: 'The container gets three mounts: the firmware source, the Global Secrets file **read-only** (`:ro`), and the output directory. So the build can read the secrets but can’t change them.',
        },
        {
          lines: '5',
          md: 'The Global Secrets are produced once per deployment by your team’s own Python package, and they are read-only afterwards. Whatever ends up in `global.secrets` is shared by every HSM built from it.',
        },
        {
          lines: '9-10',
          md: 'The PIN and the permission string are per-device build inputs, passed as environment variables. A script turns the secrets into a C header that is compiled into the image. Anything in that header sits in flash in plain form unless your design does something about it.',
        },
      ],
    },

    `These commands come from the 2026 repository and rules${src('2026 README', S.y2026readme, 'root Makefile', S.y2026rootmake, '2026 functional requirements', S.r26func, '2026 boot reference', S.r26bootref)}.`,

    {
      t: 'callout',
      kind: 'decision',
      title: 'Stay on TI Arm Clang unless you have a reason',
      md: `TI's SDK supports several compilers (TI Arm Clang, GCC, IAR and Keil${src('SDK tools docs', S.tiTools)}), so building with \`arm-none-eabi-gcc\` is possible in principle. But the reference design chose TI Arm Clang, and its linker script, startup code and flags are written for it.

Think about what switching compiler would cost you. You'd have to port all of those. You'd have to re-check code size against a 208 KB team region and a 256-byte stack. And you'd own every difference in code generation.

That last point is bigger than it sounds on this chip. A Cortex-M0+ has no divide instruction and no FPU, so the toolchain supplies library routines for division and floating point. Their size *and timing* therefore depend on the compiler.

If you make that switch, make it deliberately and early. Otherwise don't make it.`,
    },

    `## Flashing: bootloader first, then your image

Design-phase boards ship **without** the bootloader. So getting firmware onto a board takes two procedures, done with two different tools${src('2026 bootloader page', S.r26boot, '2026 boot reference', S.r26bootref)}.

**Once per board: install the MITRE insecure bootloader with TI UniFlash.**

1. Wire the XDS110 to the board (8 jumpers, labels matching) and plug it in.
2. In UniFlash, choose the device **MSPM0L2228** and the connection **Texas Instruments XDS110 USB Debug Probe**. (If UniFlash auto-detects some LaunchPad, ignore it and configure manually.)
3. Select the \`insecure.out\` you downloaded. If you have a LaunchPad, use \`launchpad.out\` instead, which uses button S1 (PA18) and a blue LED.
4. Under "Settings & Utilities", choose the erase setting **"Erase MAIN and NONMAIN necessary sectors only"**, then load the image.

**Every time: load your firmware through the bootloader.**

1. Enter **update mode** by resetting the board while holding **S2 (PB21)**. You should see LED **D1 (PB14) flashing red**.
2. Use the eCTF tools, as shown below.`,

    {
      t: 'code',
      lang: 'bash',
      status: 'reviewed',
      caption:
        'Loading a team image through the eCTF 2026 bootloader, as the rules give it. The port name is an example. These commands were not run here.',
      code: `uvx ectf hw /dev/ttyACM0 erase
uvx ectf hw /dev/ttyACM0 flash ./build/hsm.bin -n hsm
uvx ectf hw /dev/ttyACM0 start`,
      explain: [
        {
          lines: '1-2',
          md: 'The bootloader erases the team region and writes `hsm.bin` into it over the serial link. It only answers in update mode (red flashing LED).',
        },
        {
          lines: '3',
          md: 'This leaves update mode and starts the image. If nothing responds afterwards, the image is running and has a problem of its own. That is a different failure from "the flash did not work".',
        },
      ],
    },

    {
      t: 'callout',
      kind: 'warn',
      title: 'The erase setting is not a detail',
      md: `UniFlash can erase MAIN flash, NONMAIN, or both. NONMAIN holds the boot policy: debug access, the mass-erase and factory-reset permissions, and the bootstrap-loader configuration. Erasing or misprogramming it is how MSPM0 boards get locked or bricked, which is why the rules name the exact setting to use.

On **attack boards** the stakes are higher. They come with a keyed *secure* bootloader that loads encrypted \`.prot\` images. A UniFlash factory reset removes it, and it cannot be put back.`,
    },

    {
      t: 'check',
      questions: [
        {
          q: `Two boards both stop answering in update mode. One is a design-phase board, one an attack board. Why is a UniFlash factory reset a far worse idea on one of them?`,
          kind: 'security',
          choices: [
            {
              t: `The attack board's keyed bootloader can't be put back`,
              ok: true,
              why: `The secure bootloader on an attack board is preinstalled and keyed, and a factory reset removes it for good. The design board's insecure bootloader is a file you installed yourself with UniFlash in the first place.`,
            },
            {
              t: `The design board has no NONMAIN memory, so a reset damages it`,
              why: `NONMAIN is part of the chip, so every MSPM0L2228 has it whichever phase the board is used in. The difference lies in what is installed on each board.`,
            },
            {
              t: `Factory resets work only through a LaunchPad's on-board probe`,
              why: `UniFlash reaches the competition board through the external XDS110. The probe isn't what makes the reset dangerous.`,
            },
            {
              t: `The attack board has no debug port at all, so the reset fails`,
              why: `If the reset couldn't run, nothing would be lost. The danger is that it runs and removes something you can't restore.`,
            },
          ],
        },
      ],
    },

    {
      t: 'worked',
      title: 'Diagnosing a board that never shows the red update-mode LED',
      problem: `You installed a bootloader with UniFlash on a new 2026 practice board. You reset it while holding the button and the LED doesn't flash red, so \`uvx ectf hw <port> flash\` gets no answer. Work out what to check, in an order that changes nothing on the board until you know the cause.`,
      steps: [
        {
          ask: `Which board is it, and does the bootloader file match it?`,
          md: `If it is an LP-MSPM0L2228 LaunchPad and not the MSP-LITO-L2228, it needs \`launchpad.out\`, which uses button S1 (PA18) and a **blue** LED. With \`insecure.out\` on a LaunchPad you are pressing the wrong button and waiting for the wrong light.`,
        },
        {
          ask: `On the competition board, are you holding the right button at the right moment?`,
          md: `Update mode is entered by resetting the board **while holding S2 (PB21)**. Pressing S2 after reset, or holding another button, leaves the bootloader to start the installed image. The expected sign is D1 (PB14) flashing red.`,
        },
        {
          ask: `Did the bootloader install actually happen?`,
          md: `Design-phase boards ship without a bootloader. Go back over the UniFlash steps: device **MSPM0L2228**, connection **Texas Instruments XDS110 USB Debug Probe** chosen manually (not an auto-detected LaunchPad), the \`.out\` file loaded, and the erase setting **"Erase MAIN and NONMAIN necessary sectors only"**. Check the 8 jumpers against the silkscreen labels on both sides. Then load the same file again with the same settings.`,
        },
        {
          ask: `What do you leave alone while you diagnose?`,
          md: `Any other erase setting, a factory reset, and flashing with OpenOCD. NONMAIN holds the boot policy, and erasing or misprogramming it is how these boards get locked or bricked. The rules name one setting for a reason, and the OpenOCD flashing paragraph is commented out of the rules with a warning that the wrong sector can brick the device.`,
        },
      ],
      takeaway: `Most "dead" boards here are the wrong bootloader file, the wrong button or timing, or an install that didn't complete, and all three are checked without changing flash. Order a diagnosis so that the read-only and repeatable steps come first and anything that touches boot configuration is not on the list at all.`,
    },

    `## Debugging workflow

OpenOCD is the documented **debugging** tool for 2026. It is not the flashing tool. (The rules page's paragraph about flashing with OpenOCD is commented out in its source, with a warning that erasing the wrong sector can brick the device.)

You'll need a recent build. The MSPM0L2228 needs the latest OpenOCD pre-release, because older packaged versions predate the driver${src('2026 OpenOCD page', S.r26openocd, 'OpenOCD mspm0 driver', S.oocdMspm0)}.`,

    {
      t: 'code',
      lang: 'bash',
      status: 'reviewed',
      caption:
        'Attaching OpenOCD and GDB to the MSPM0L2228 through the external XDS110, from the 2026 rules. These commands were not run here, and they apply to design-phase boards only.',
      code: `# terminal 1: OpenOCD over the XDS110 (SWD); leaves a GDB server on port 3333
openocd -s ./share/openocd/scripts/ -f interface/xds110.cfg -f target/ti/mspm0.cfg \\
        -c 'bindto 0.0.0.0; init; halt'

# terminal 2: GDB with the ELF from the Docker build, for symbols
gdb-multiarch ./build/hsm.elf -ex "target extended-remote :3333"`,
      explain: [
        {
          lines: '2-3',
          md: '`interface/xds110.cfg` selects the probe and `target/ti/mspm0.cfg` selects the chip. You should see OpenOCD report a Cortex-M0+ with 4 breakpoints and 2 watchpoints. That is your whole budget, so plan around it.',
        },
        {
          lines: '6',
          md: 'Give GDB the `.elf` and not the `.bin`, because the ELF carries the symbols that turn addresses into function and variable names. Remember that your variables will show `0x202xxxxx` addresses, which is the unchecked SRAM view.',
        },
      ],
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: keep OpenOCD to reading and stepping',
      md: `OpenOCD gives you full access to the chip, including commands that erase and write flash. The 2026 rules document it for debugging only, and the paragraph on flashing with it is commented out of the rules page with a warning that erasing the wrong sector can brick the device.

- Load images through the MITRE bootloader, and install the bootloader itself with UniFlash and the erase setting the rules name.
- In a debug session, read memory, set breakpoints and step. Don't issue flash erase or write commands, and don't write to the NONMAIN range at \`0x41C00000\`.
- Use debug sessions on design-phase boards, where the rules allow them.`,
    },

    `You have three other sources of information alongside the debugger. The XDS110 also carries a serial channel. The control UART at 115200 baud is your log. And the LED tells you which mode the bootloader is in. TI's own tools, Code Composer Studio and UniFlash, are the vendor alternative${src('SDK tools docs', S.tiTools, 'debug_program.rst', S.tiDebug)}.

## Boot architecture and hardware security

This part has more security hardware than the two earlier platforms, so we'll take it one piece at a time.

**What runs first.** After reset, TI's boot configuration routine (BCR) in ROM runs before any flash code. It applies the policy stored in NONMAIN: the debug policy, any pending mass erase or factory reset, static write protection, an optional **32-bit CRC** check of application flash, and whether to start the bootstrap loader${src('TRM SLAU847F section 1.4.2', S.tiTrm)}.

Don't read too much into that CRC check. A CRC detects corruption. It is not a signature, and it says nothing about who wrote the image.

**Debug lock-down.** NONMAIN selects one of three SWD security levels:

- **Level 0:** no restrictions. This is the factory default.
- **Level 1:** custom. Application debug, mass erase and factory reset can each be enabled, password-protected (128-bit) or disabled.
- **Level 2:** the debug port is fully disabled.

The critical fields use 16-bit patterns. The reason is that a single flipped bit then falls to the most secure state and not to the least secure one${src('TRM SLAU847F sections 1.4.1 to 1.4.2', S.tiTrm)}.

**Bootstrap loader (BSL).** This is a loader in ROM that works over **UART or I2C**. It is enabled by default, it is always protected by a **256-bit password**, and you can disable it in NONMAIN. It starts in three cases: on the BSL-invoke pin at boot, automatically on a blank device, or on request from software${src('datasheet section 8.34', S.tiDs, 'TRM section 1.4.3', S.tiTrm)}.

**Static write protection.** You can protect main flash per sector for the first 32 sectors and per 8 sectors after that, and NONMAIN can be locked too. Application code and the BSL can't modify protected sectors.

There is a catch, though. An SWD mass erase or factory reset **overrides** the protection, unless those commands are themselves password-protected or disabled${src('TRM section 1.4.2.3', S.tiTrm)}. So write protection without a debug policy protects you against bugs. It doesn't protect you against a person with a probe.

**Crypto and keys.** AESADV handles 128-bit blocks with **128- or 256-bit keys** (no 192) in GCM/GMAC, CCM/CBC-MAC, CBC and CTR modes. The **keystore** holds up to four AES keys so that the engine can use a key without software being able to read it. It is meant to be loaded during a Customer Secure Code stage, which we'll get to in a moment. The TRNG produces 32-bit outputs that are intended to seed a deterministic generator${src('datasheet sections 8.19 to 8.21', S.tiDs)}.

**Tamper.** The battery-backed LFSS has an RTC, an independent watchdog, 32 bytes of scratchpad memory and up to three tamper inputs (TIO0 to TIO2, package dependent) with event timestamps${src('datasheet', S.tiDs, 'SDK examples', S.tiExamples)}.

**Customer Secure Code (CSC).** This is TI's secure-boot stage for this family, based on MCUboot. It provides ECDSA P-256 with SHA-256 image verification, firewalls, keystore set-up, bank-swap policy and rollback protection, in under 18 kB per bank. It ends by writing \`INITDONE\`, and after that its protections are locked in. Keep TI's own caveat with it: TI states that it "does not guarantee a full secure boot implementation on a device"${src('CSC user guide', S.tiCsc, 'TRM', S.tiTrm)}.`,

    {
      t: 'widget',
      name: 'boot-sequence',
      props: { platform: 'mspm0l2228' },
      caption:
        'Step through the MSPM0 boot sequence. Which stages read NONMAIN? And which stages belong to the competition bootloader, as opposed to TI?',
    },

    {
      t: 'callout',
      kind: 'security',
      title: 'The chip having a feature does not mean you may use it',
      md: `On 2026 attack boards the MITRE secure bootloader "functions as a CSC and issues INITDONE". The rules tell teams to work out from TI's documentation how that affects the hardware security features they plan to use${src('2026 bootloader page', S.r26boot)}.

Read that as a warning. Anything that can only be configured *before* INITDONE, such as loading the keystore or setting firewalls, is decided by the stage that runs before you, and that stage is not yours. NONMAIN is in the same position: it is boot policy for a board whose bootloader belongs to the organisers.

Before you design around any of these features, do three things in this order:

1. Read the 2026 rules on what teams may configure.
2. Read TRM section 1.4, so that you know which settings are reversible.
3. Only then try it, on a design-phase board you can afford to lose.

What the secure bootloader verifies internally is not published.`,
    },

    {
      t: 'check',
      questions: [
        {
          q: `You are experimenting with NONMAIN on a practice board and want to keep a way back in through the debug port, even after a mistake elsewhere. Which SWD setting gives up that way back?`,
          kind: 'security',
          choices: [
            {
              t: `Level 2, the highest of the three`,
              ok: true,
              why: `Level 2 disables the debug port fully, so the probe is no longer a route to the chip. Choosing it is a decision to stop relying on SWD for recovery.`,
            },
            {
              t: `Level 0, the factory default`,
              why: `Level 0 places no restrictions on debug, so the probe keeps full access.`,
            },
            {
              t: `Level 1 with factory reset password-protected`,
              why: `A password-protected command is still available to whoever holds the 128-bit password. Keep that password safe and this setting leaves you a way in.`,
            },
            {
              t: `Static write protection on the first 32 sectors`,
              why: `Write protection limits what code and the BSL can modify. It doesn't close the debug port, and an enabled SWD mass erase or factory reset overrides it.`,
            },
          ],
        },
      ],
    },

    {
      t: 'worked',
      title: 'Choosing write-protection sectors that leave file storage writable',
      problem: `As a paper exercise, plan static write protection for team code on the 2026 layout. Code is linked from \`0x6000\`, and you assume it stays below \`0x10000\` (40 KB). File slots are assumed to run contiguously from \`0x10000\` to \`0x22000\`, as in the earlier exercise, and the firmware must keep writing them. APP1 ends at \`0x3A000\`. Sectors are 1 KB. Protection is per sector for the first 32 sectors and per group of 8 sectors after that. Which sectors could you protect, and what must happen before you set any of it?`,
      steps: [
        {
          ask: `Which sector numbers do the code, the file area and the end of APP1 correspond to?`,
          md: `Divide each address by 0x400 (1024). Code starts at sector 0x6000 / 0x400 = **24** and stays below sector 0x10000 / 0x400 = **64**. The file area covers sectors **64** to 0x22000 / 0x400 − 1 = **135**. APP1 ends below sector 0x3A000 / 0x400 = **232**.`,
        },
        {
          ask: `How does the code range split between per-sector and per-group protection?`,
          md: `Sectors 24 to 31 fall in the first 32, so each can be protected on its own: **8 single sectors**. Sectors 32 to 63 are 32 sectors, which is **4 groups of 8** (32 to 39, 40 to 47, 48 to 55, 56 to 63), assuming the groups start at sector 32. Confirm that alignment in TRM section 1.4.2.3.`,
        },
        {
          ask: `Can you protect the whole of APP1 in one go?`,
          md: `No. Sectors 64 to 135 hold the file slots, and the Write command has to change them. Protecting them would break a functional requirement. They are 72 sectors, exactly 9 groups, so the group boundaries at 64 and 136 let you leave them out cleanly. The unused part of APP1 above them, sectors 136 to 231, is 96 sectors or 12 groups.`,
        },
        {
          ask: `What has to be settled before any of this goes into NONMAIN?`,
          md: `Three things. Whether the 2026 rules let teams configure NONMAIN on a board whose bootloader belongs to the organisers. Whether the setting is reversible, from TRM section 1.4. And the debug policy, because an enabled SWD mass erase or factory reset overrides write protection anyway. Until all three are answered, this stays a plan on paper, and any trial happens on a design-phase board you can afford to lose.`,
        },
      ],
      takeaway: `Protect sectors 24 to 31 one by one and 32 to 63 as four groups; leave 64 to 135 writable for files. The arithmetic is the small part. The method that carries over is to map every protection boundary onto what the firmware must still write, check the granularity, and settle permission and reversibility before you touch boot configuration.`,
    },

    {
      t: 'callout',
      kind: 'note',
      title: 'Still not verified, and where to check',
      md: `| Item | Where to confirm |
|---|---|
| MSP-LITO-L2228 schematic and on-board parts. The user manual MITRE links is for the near-identical MSP-LITO-G3507 | Schematics distributed to teams; that user manual |
| What the MITRE secure bootloader checks and how \`.prot\` images are protected | Not published; only its visible behaviour is documented |
| Exact BCR boot timing and the full NONMAIN field layout | TRM SLAU847, section 1.4 and the NONMAIN register tables |
| Known silicon errata | TI's errata sheet for the MSPM0L222x (not read) |
| Electrical limits of the GPIO pins (thresholds, drive current) | Datasheet SLASF94A, section 7. Read them before you wire anything to another board |

Everything else in this lesson cites the document it came from: [datasheet](${S.tiDs}), [TRM](${S.tiTrm}), [2026 rules](${S.rules}).`,
    },

    `## Hardware limitations to design around

Here is the whole platform reduced to the limits your design has to live inside:

- **32 KB of RAM and a 256-byte stack** in the reference configuration. To put that in proportion, one 8192-byte file is a quarter of all RAM.
- **32 MHz, no divide instruction, no FPU.** Public-key operations are slow, and software division has data-dependent timing. You have to fit that inside a 3-second limit for read/write/receive and a 5-second ceiling on a wrong PIN.
- **Flash endurance of 10 000 cycles** outside the lowest 32 KB, in 1 KB sectors. A counter that erases a sector on every event has a budget, and it can run out.
- **Four interrupt priority levels.**
- **An external probe on jumper wires** is your only debug access, and attack boards don't give you even that in a useful form.
- **4 breakpoints and 2 watchpoints** when you do have it.`,

    {
      t: 'exercise',
      prompt: `Your team decides to keep the reference design's choice of the unchecked SRAM view. The linker script places the stack at the very top of SRAM, growing downward (the usual full-descending Cortex-M stack). What value must the first word of your image's vector table hold? Give it in hex.`,
      hints: [
        `Two questions get you started. What does the first vector-table word mean to the processor? And where does a downward-growing stack start?`,
        `With a full-descending stack at the top of RAM, the initial stack pointer is one byte past the last RAM byte. So which view's origin is the image linked against?`,
        `Take the SRAM origin 0x20200000 and add the length 0x8000. The result is not itself a RAM address, and that's fine, because the first push decrements SP before writing.`,
      ],
      solution: `The first word of the vector table is the initial stack pointer, and the stack starts at the top of the linked SRAM region. So the value is \`0x20200000 + 0x8000 = 0x20208000\`.

That address is one past the end of RAM, and that is correct. A Cortex-M push decrements SP first, so the first stacked word lands at \`0x20207FFC\`.

Three follow-ups are worth working through.

1. An image linked against the ECC view would hold \`0x20008000\` here. On this chip that is also a legal value, which is exactly why you can't spot a view mix-up by eye. Check that *every* RAM address in the map file starts with the same three hex digits.
2. In the eCTF 2026 layout your vector table is at \`0x6000\` and not at 0. So it's the bootloader's hand-off that loads this word. The reset itself doesn't.
3. With \`--stack_size=256\`, the stack occupies only \`0x20207F00\` to \`0x20207FFF\`. Anything deeper silently overwrites whatever the linker placed below.`,
      answer: {
        type: 'text',
        accept: ['^\\s*(0x)?2020[_ ]?8000\\s*$'],
        nudge: 'Add the SRAM length to the origin of the view the reference linker script uses.',
      },
    },

    {
      t: 'exercise',
      prompt: `The reference design stores each file in 9 flash pages of 1024 bytes, starting at 0x10000, and allows 8 files. **Assume** the 8 slots are contiguous (confirm this in the filesystem source). (a) What is the first address after the last slot? (b) Does the file area lie entirely inside the team region APP1? (c) File contents are at most 8192 bytes: what does the ninth page suggest? Enter the address for (a) in hex.`,
      hints: [
        `Start with sizes. How many bytes is one slot, and how many slots are there?`,
        `One slot is 9 × 1024 bytes, so eight slots are 72 × 1024 = 73 728 = 0x12000 bytes. Add that to the start address.`,
        `APP1 runs from 0x6000 to 0x3A000, so compare your range with that. For (c), notice that 8192 bytes is exactly 8 pages.`,
      ],
      solution: `(a) The total size is 8 × 9 × 1024 = 73 728 = \`0x12000\` bytes. Add that to the start, and the area ends at \`0x10000 + 0x12000 = 0x22000\`.

(b) Yes. \`0x10000\` to \`0x22000\` is inside APP1, which is \`0x6000\` to \`0x3A000\`.

Look at what that implies, though. Under our assumption, the file area sits in the middle of the region your code is linked into. Code placed from \`0x6000\` has \`0xA000\` bytes (40 KB) before it would reach the first file slot. Whether the linker script or the code guards against that overlap is something to read in the repository. Don't assume it. The file area also straddles the boundary between the two flash banks at \`0x20000\`.

(c) 8192 bytes of contents fill exactly 8 pages, so the ninth page is most plausibly for metadata such as the name, group, UUID and length. That is an inference, and \`filesystem.h\` is where to confirm it.

Here is the observation that matters for security. Files and code share one flash region, and the layout itself sets up no hardware boundary between them. What stops a write of file data from landing on code, or a read from returning another group's file, is firmware logic. And firmware logic is exactly what an attacker examines first.`,
      answer: {
        type: 'text',
        accept: ['^\\s*(0x)?0*22000\\s*$'],
        nudge: 'Start address plus 8 slots of 9 pages of 1024 bytes each.',
      },
    },

    {
      t: 'exercise',
      prompt: `A teammate wants to run the UART from a 4 MHz clock instead of 32 MHz to save power, keeping 115200 baud and 16× oversampling. Using the method in the code walkthrough (divisor = clock / (16 × baud); integer part, then the fraction in 64ths, rounded): (a) what is the integer divisor? (b) what is the fractional setting? (c) how far off is the resulting baud rate, and is that acceptable? Enter the answer to (b).`,
      hints: [
        `Do the 32 MHz case first, and check that the method gives you the reference design's 17 and 23.`,
        `Now the 4 MHz case: 4 000 000 / (16 × 115 200) = 2.170. The integer part is 2 and the fraction is 0.170.`,
        `0.170 × 64 = 10.9, which rounds to 11. Then compute the real rate: 4 000 000 / (16 × (2 + 11/64)).`,
      ],
      solution: `(a) 16 × 115 200 = 1 843 200, and 4 000 000 / 1 843 200 = 2.1701. So the integer divisor is **2**.

(b) The fraction left over is 0.1701. In 64ths that is 0.1701 × 64 = 10.89, which rounds to **11**.

(c) Now see what rate those settings really give. The actual rate is 4 000 000 / (16 × (2 + 11/64)) = 4 000 000 / 34.75 = 115 108 baud, an error of about −0.08 %. A UART tolerates a few percent of total mismatch between the two ends, so this is fine.

We can check the method against the reference design. 32 000 000 / 1 843 200 = 17.361, which gives 17, and 0.361 × 64 = 23.1, which gives 23. Those settings produce 115 211.5 baud, the figure in the generated file's comment.

The arithmetic is the small part of this exercise. What you should take from it is that baud divisors are derived from the clock. Any change to the clock tree, whether for power or because a different oscillator is selected after a fault, silently changes every serial link unless the divisors are recomputed. And slowing the CPU by 8× has a much larger effect on whether your cryptography meets the 3-second limits.`,
      answer: { type: 'number', value: 11, tol: 0 },
    },

    `## Applying it: what survives a port from the MAX78000

Suppose you're porting a design from the MAX78000. That chip had 128 KB of RAM, a hardware FPU, 8 interrupt priority levels and 8 KB flash pages. The MSPM0L2228 has 32 KB of RAM, no FPU, four priority levels, 1 KB sectors and 10 000 erase cycles on most of its flash.

Take a design that does four things:

1. It buffers a whole 8192-byte file in RAM while verifying it.
2. It uses floating point in a rate limiter.
3. It relies on five distinct interrupt priorities.
4. It counts failed PIN attempts by erasing and rewriting one flash sector per failure.

For each one, say whether it ports unchanged, ports with a cost, or must be redesigned, and say what you'd measure to be sure.

For the fourth, work out how many wrong PINs the sector survives. Then work out what an attacker who can send wrong PINs all day does to a design that stops counting when the sector wears out.

Finally decide, with reasons, which SRAM view the failed-attempt state should live in while the device is running. Lesson 5 gives you the comparison tool for this.`,

    {
      t: 'refs',
      items: [
        { title: 'MITRE eCTF 2026 insecure example (ectfmitre)', url: S.y2026 },
        { title: 'eCTF 2026 rules: MSP-LITO-L2228 board and debugger', url: S.r26board },
        { title: 'eCTF 2026 rules: eCTF bootloader', url: S.r26boot },
        { title: 'eCTF 2026 rules: OpenOCD', url: S.r26openocd },
        { title: 'eCTF 2026 rules: detailed specifications (limits, flash layout)', url: S.r26detail },
        { title: 'eCTF 2026 rules: security requirements', url: S.r26sec },
        { title: 'TI MSPM0L222x / MSPM0L122x datasheet, SLASF94A (memory map: Table 8-4)', url: S.tiDs },
        {
          title:
            'TI MSPM0 L-series technical reference manual, SLAU847F (SRAM views: section 1.3.2; NONMAIN, SWD levels, BSL: section 1.4)',
          url: S.tiTrm,
        },
        { title: 'TI MSPM0 SDK (repository)', url: S.ti },
        { title: 'MSPM0 SDK: MSPM0L2228 linker command file', url: S.tiCmd },
        { title: 'MSPM0 SDK: Customer Secure Code user guide (source)', url: S.tiCsc },
        { title: 'OpenOCD: MSPM0 flash driver', url: S.oocdMspm0 },
      ],
    },
  ],
  quiz: [
    {
      kind: 'arch',
      q: `A generic Cortex-M linker script with \`RAM (rwx) : ORIGIN = 0x20000000, LENGTH = 32K\` is used unchanged for the MSPM0L2228, with start-up code that initialises all of \`.data\` and \`.bss\`. What does that script actually select on this chip?`,
      choices: [
        {
          t: 'The ECC-checked view of the same 32 KB of RAM that TI’s linker file reaches through 0x20200000',
          ok: true,
          why: 'The datasheet maps one SRAM at three ranges. 0x20000000 is the default, ECC-checked view. It is valid RAM, with slower writes and faults on detected errors.',
        },
        {
          t: 'Nothing: the part has no memory there, so the first stack push raises a bus fault before main',
          why: 'That is true of some chips, but this part’s memory-map table lists 0x20000000 as SRAM. Check the table before you assume there’s a hole.',
        },
        {
          t: 'A second, separate 32 KB of RAM, so the chip effectively has 64 KB if both ranges are used',
          why: 'The ranges are aliases of the same cells. If you used two of them for different data, the data would overlap. You wouldn’t get any more memory.',
        },
        {
          t: 'The parity-checked view, because parity is the default integrity check on Cortex-M0+ parts',
          why: 'The core doesn’t define RAM checking at all. The device does, and on this part parity has its own separate range.',
        },
      ],
    },
    {
      kind: 'concept',
      q: `The 2026 reference Dockerfile installs \`ti-cgt-armllvm\`. A teammate’s laptop has \`arm-none-eabi-gcc\` and they want to build natively "to save time". What is the strongest argument for using the container?`,
      choices: [
        {
          t: 'The linker script, startup code and flags target TI Arm Clang at a pinned SDK version',
          ok: true,
          why: 'The pinned container exists so that builds are reproducible. A different compiler changes the code generation, the runtime library routines and possibly the layout, so you’d get an image nobody else has tested.',
        },
        {
          t: 'GCC cannot generate code for the Cortex-M0+, which needs a vendor compiler for ARMv6-M',
          why: 'GCC supports ARMv6-M, and TI’s SDK lists GCC among its supported compilers. Capability isn’t the issue.',
        },
        {
          t: 'Docker builds finish faster than native builds because the container caches the SDK',
          why: 'A container doesn’t speed up compilation. Its benefit is that everyone builds exactly the same thing.',
        },
        {
          t: 'The rules forbid every compiler other than TI Arm Clang for 2026 designs',
          why: 'The rules pre-approve languages (C, C++, Rust). They don’t name a single compiler. Don’t assert a rule you haven’t read.',
        },
      ],
    },
    {
      kind: 'security',
      q: `A team sets static write protection on the flash sectors holding their key material and leaves the SWD policy at its factory default. Against which attacker does this protect the sectors?`,
      choices: [
        {
          t: 'Against a bug in their own firmware, but not against someone holding a debug probe',
          ok: true,
          why: 'Application code and the BSL can’t modify protected sectors. But an SWD mass erase or factory reset overrides the protection, unless those commands are password-protected or disabled.',
        },
        {
          t: 'Against anyone, since protected sectors cannot be changed until the chip is replaced',
          why: 'The protection is a policy stored in NONMAIN, and the TRM describes debug-port commands that override it when they are left enabled.',
        },
        {
          t: 'Against a debug probe, but not against the team’s own firmware writing by mistake',
          why: 'Check which side static write protection acts on. It stops code running on the chip, and at the default SWD level the debug port is unrestricted.',
        },
        {
          t: 'Against reading the key, because write protection also blocks read access to the sector',
          why: 'Write protection is about modification. Whether data can be read out is governed by other mechanisms, such as the debug policy.',
        },
      ],
    },
    {
      kind: 'arch',
      q: `Your image has grown past APP1 into APP2. The reference \`firmware.ld\` gives APP2 a length of \`0x5C00\`; the 2026 rules give \`0x5800\` and a reserved region at \`0x3FC00\`. Your image ends at \`0x3FD00\`. What follows?`,
      choices: [
        {
          t: 'The link succeeds, but the last 0x100 bytes sit in a sector the rules reserve for the bootloader',
          ok: true,
          why: 'The rules are the specification, and the linker script is one implementation of it. A successful link shows that the script is self-consistent. It doesn’t show that the memory is yours.',
        },
        {
          t: 'Nothing: the linker script ships with the reference design, so its region lengths are authoritative',
          why: 'A reference implementation can differ from the specification. When the two disagree, the specification decides what you may use.',
        },
        {
          t: 'The link fails, because TI’s linker checks region lengths against the rules’ flash layout',
          why: 'A linker knows only what its script says. Nothing connects it to the competition’s documentation.',
        },
        {
          t: 'The image overflows physical flash, because 0x3FD00 is beyond the end of the 256 KB',
          why: '256 KB ends at 0x40000, so the address exists. The question is who is entitled to that last sector.',
        },
      ],
    },
    {
      kind: 'code',
      q: `On this Cortex-M0+ you write \`uint32_t avg = total / count;\` inside a function that compares a PIN attempt. Why might that line deserve a second look on this chip in particular?`,
      choices: [
        {
          t: 'ARMv6-M has no divide instruction, so it becomes a library call whose time can depend on the operands',
          ok: true,
          why: 'Software division routines commonly take a time that depends on the data. Next to code that depends on a secret, that can become a timing signal, and it is worth measuring.',
        },
        {
          t: 'Unsigned division is undefined behaviour in C on cores that lack a hardware divider, so the result may vary',
          why: 'Integer division is fully defined in C whenever the divisor is non-zero. What varies between cores is how it is implemented.',
        },
        {
          t: 'The M0+ performs division in floating point, which this build has disabled with a soft-float ABI',
          why: 'Integer division doesn’t go through floating point. The soft-float ABI is about the float and double types.',
        },
        {
          t: 'The quotient is only 16 bits wide on this core, so large totals are silently truncated',
          why: 'The core is 32-bit and `uint32_t` arithmetic is 32-bit, so the width of the result isn’t affected.',
        },
      ],
    },
    {
      kind: 'concept',
      q: `A teammate with an LP-MSPM0L2228 LaunchPad follows the 2026 bootloader instructions written for the competition board: flashes \`insecure.out\`, holds S2 during reset, and sees no flashing red LED. What is the most likely explanation?`,
      choices: [
        {
          t: 'The LaunchPad needs the separate `launchpad.out` build, which uses button S1 (PA18) and a blue LED',
          ok: true,
          why: '"Largely interchangeable" doesn’t mean "identical". The two boards wire the button and the LED differently, so MITRE publishes a second bootloader build for the LaunchPad.',
        },
        {
          t: 'LaunchPads cannot run the eCTF bootloader at all, because their XDS110 is on the board rather than external',
          why: 'Where the probe sits doesn’t change what the MCU can run, and the rules do cover LaunchPad boards.',
        },
        {
          t: 'The LaunchPad carries a different MCU, so an image built for the MSPM0L2228 does not start on it',
          why: 'The LP-MSPM0L2228 carries the same MSPM0L2228. What differs is the board around the chip.',
        },
        {
          t: 'UniFlash erased NONMAIN, which permanently disables the bootloader button on LaunchPad boards',
          why: 'The button is an ordinary GPIO that the bootloader reads. Think about which pin each board connects its button to.',
        },
      ],
    },
    {
      kind: 'security',
      q: `In the 2026 attack phase the attacker is an insider who holds one legitimate HSM and knows its PIN. Which security requirement does the PIN check, on its own, do least to enforce against that attacker?`,
      choices: [
        {
          t: 'SR1: file actions require the matching permission for the file’s group',
          ok: true,
          why: 'This attacker passes the PIN check legitimately. What still has to stop them reading or receiving other groups’ files is the permission system, and it must be enforced by something they can’t forge or edit.',
        },
        {
          t: 'SR2: PIN-protected actions require prior knowledge of the PIN, which must not leak',
          why: 'SR2 is the requirement that the PIN check implements directly, for HSMs whose PIN the attacker doesn’t have.',
        },
        {
          t: 'None: an insider with a valid PIN is out of scope, so no requirement applies to them',
          why: 'The attack flags describe exactly this attacker. A threat that the rules name is in scope by definition.',
        },
        {
          t: 'All three equally, because a correct PIN check is sufficient to satisfy every requirement',
          why: 'The requirements are separate properties. Authenticating a user tells you nothing about which files that user’s device may touch.',
        },
      ],
    },
  ],
};

const compare: Lesson = {
  id: 'ectf-plat-compare',
  title: 'Cross-platform comparison laboratory: similar architecture is not equivalent hardware',
  minutes: 50,
  summary:
    'You put the ESP32, MAX78000 and MSPM0L2228 side by side on ten axes and work out what you have to re-check when the chip changes.',
  skills: ['ectf-plat-compare'],
  blocks: [
    `## Why similar chips still need a full comparison

Two microcontrollers can share a core family and a list of peripheral names and still differ in the facts a secure design depends on. In this lesson we'll compare three platforms axis by axis. For each axis, you decide whether a design decision survives a move between chips, survives with a cost, or has to be made again.

We'll use one running example. You have a working secure design on the MAX78000 (eCTF 2025 practice) and you need to port it to the MSPM0L2228 (the 2026 kit). Your team captain estimates one week, on the grounds that both are Arm Cortex-M parts with a UART, AES and a TRNG.

Both of those statements about the chips are true, and the estimate is still wrong. The comparison shows you why before the week is spent, and the exercise later in the lesson returns to this estimate.`,

    {
      t: 'widget',
      name: 'platform-compare',
      props: {},
      title: 'Platform comparison',
      caption:
        'Select axes and read across the three platforms. Every cell links to its source, and a cell that could not be verified says so.',
    },

    `## How to use the comparison

For each axis below, do three things. Read the row in the widget. Read the notes here. Then write one sentence in your notebook of the form "moving from A to B, I must re-check ___ because ___".

The table summarises what the fact sheet supports. Where a cell says "check", the fact sheet doesn't establish that fact, and the cell names the document to read.

| Axis | ESP32 family | MAX78000 (eCTF 2024, 2025) | MSPM0L2228 (eCTF 2026) |
|---|---|---|---|
| CPU architecture | Xtensa (LX6 in the ESP32, LX7 in the S3) or RISC-V (C3, C6); 1 or 2 cores | Arm Cortex-M4 with FPU and MPU, plus a RISC-V core started by the Arm core | Arm Cortex-M0+ with MPU; single core, 32 MHz maximum |
| Instruction set | Xtensa or RISC-V | ARMv7-M Thumb-2 with hardware floating point; RV32 on the second core (variant: check datasheet) | ARMv6-M Thumb, soft-float; no divide instruction |
| Memory organisation | Program in **external** SPI flash mapped through a cache; internal RAM split into DRAM/IRAM regions | Internal flash \`0x10000000\`, 512 KB, 8 KB pages; SRAM \`0x20000000\`, 128 KB | Internal flash \`0x0\`, 256 KB in two banks, 1 KB sectors; **one** 32 KB SRAM seen at \`0x20000000\` (ECC), \`0x20100000\` (parity) and \`0x20200000\` (unchecked, used by the linker files); NONMAIN at \`0x41C00000\` |
| Peripherals | Wi-Fi/Bluetooth radios; pin rules such as strapping pins and input-only pins on the original ESP32 | UART ×4, I2C ×3, SPI ×2, timers ×6, camera interface, CNN accelerator, inter-core semaphores | UART ×5, I2C ×3, SPI ×2, 12-bit ADC, LCD controller, RTC, LFSS with up to 3 tamper inputs |
| Debug interface | JTAG (GPIO12 to 15 on the original ESP32); built-in USB Serial/JTAG on S3/C3/C6 | On-board MAX32625PICO DAPLink adapter for the Arm core; separate JTAG port for the RISC-V core | SWD through an **external** XDS110 on 8 jumper wires (eCTF 2026 MSP-LITO-L2228 board); three SWD security levels set in NONMAIN |
| Development environment | ESP-IDF (v6.1 current at research time), installed with EIM | MSDK with GNU Arm Embedded, RISC-V GCC, ADI OpenOCD; eCTF 2024 Nix + Poetry, 2025 Docker | MSPM0 SDK with driverlib and SysConfig; eCTF 2026 Docker with TI Arm Clang, \`uv\` for the tools, UniFlash for the bootloader |
| RTOS support | ESP-IDF is built on FreeRTOS | Check the MSDK \`Libraries\` directory and that year's reference design | Check the MSPM0 SDK examples and the 2026 reference design |
| Security features | Secure Boot V2 (RSA-3072 by default), flash encryption (two schemes), eFuse key storage | AES engine (128/192/256-bit keys) with key registers, TRNG, CRC, MPU. Secure boot / ROM bootloader variants: check datasheet and user guide | AESADV (128/256-bit keys), TRNG, keystore for 4 AES keys, CRC, MPU; NONMAIN boot policy with SWD levels and a password-protected BSL; TI's CSC secure-boot stage; firewalls |
| Boot process | Mask ROM → second-stage bootloader at a ROM-fixed offset (\`0x1000\` or \`0x0\`) → partition table → app | ROM at \`0x0\` (a serial boot interface exists; the rest: check user guide) → in eCTF 2024/2025, MITRE bootloader at \`0x10000000\` (update mode: SW1 at reset) → team image at \`0x1000E000\` | ROM boot configuration routine applies NONMAIN policy → in eCTF 2026, MITRE bootloader at \`0x0\` (update mode: S2 at reset) → team image at \`0x6000\` |
| Hardware attack surface | External flash bus, strapping pins, serial download mode, JTAG, documented EMFI advisory for v3.0/v3.1 | On-board debug adapter and its mass-erase, serial boot ROM entered from two pads, second core, I2C bus between boards (2024), serial bootloader | SWD and its mass-erase / factory-reset commands, BSL (UART or I2C, password), NONMAIN writes, two UARTs facing different parties (2026), serial bootloader |

Sources: ESP32${src('Kconfig', S.idfKconfig, 'soc.h', S.idfSoc, 'secure-boot-v2', S.idfSb2, 'flash-encryption', S.idfFe, 'GPIO notes', S.idfGpio, 'USB Serial/JTAG', S.idfUsbJtag, 'release', S.idfRelease)}; MAX78000${src('max78000.h', S.maxHdr, 'MSDK user guide', S.msdkGuide, 'MSDK README', S.msdkReadme, 'Feather README', S.maxFthr, '2025 firmware.ld', S.y2025ld)}; MSPM0L2228${src('datasheet SLASF94A', S.tiDs, 'TRM SLAU847F', S.tiTrm, 'mspm0l222x.h', S.tiHdr, 'mspm0l2228.cmd', S.tiCmd, 'boot_config.h', S.tiBootCfg, 'CSC guide', S.tiCsc, '2026 firmware.ld', S.y2026ld, '2026 board page', S.r26board, '2026 bootloader page', S.r26boot)}; MAX78000 additions${src('aes.h', S.maxAes, '2025 bootloader page', S.r25boot, '2025 secure-bootloader removal', S.r25sbl)}; ESP32 core names${src('ESP32 datasheet', S.esp32ds)}. The instruction-set rows for the two Arm cores follow from the core type (Cortex-M4 implements ARMv7-M, Cortex-M0+ implements ARMv6-M) and the 2026 Makefile's \`-march=thumbv6m -mfloat-abi=soft\`.`,

    {
      t: 'callout',
      kind: 'sim',
      title: 'What kind of laboratory this is',
      md: `This is a documentation laboratory. You compare what primary sources say about three chips. The widgets render that information, and nothing in them is a measurement. No statement in this lesson comes from running code on any of the three boards.`,
    },

    `## Axis notes: where "the same" hides a difference

Some rows of the table look alike across two columns. These notes pick out the rows where that likeness misleads.

**Two Arm cores, two architectures.** The M4 and the M0+ share the Cortex-M exception model in outline: a vector table, automatic stacking, an NVIC. That is why porting between them feels easy.

The differences are the ones that hurt security code. The M0+ has fewer interrupt priority levels (2 priority bits on this part, against 3 on the MAX78000), no hardware divide, no FPU and a smaller instruction set. So the same C compiles to different instruction sequences, with different timing and size.

**Memory organisation.** "Where is flash?" has three different answers: external at an offset, internal at \`0x10000000\`, and internal at \`0x0\`.

"Where is RAM?" has one answer on the MAX78000 and three on the MSPM0L2228, whose single 32 KB SRAM appears at three addresses with different error checking. On that part the question becomes "through which view?". There is also a 4× difference in RAM between the two eCTF parts.

**Erase granularity.** The MAX78000 has 8 KB pages. The MSPM0L2228 has 1 KB sectors, most of them rated for 10 000 program/erase cycles. Any scheme that stores counters, logs or wrapped keys in flash has to be designed around this number.

**Security features with similar names.** All three chips have "AES" and a random number generator, and that's where the similarity ends:

- The ESP32's AES is tied into flash encryption, with keys in eFuses.
- The MAX78000 has an AES engine with key registers, whose properties you must read up on.
- The MSPM0L2228 has an AES accelerator with a separate keystore for four keys, meant to be loaded by a stage that runs before the application.

Even the key sizes differ: 128/192/256 bits in the MAX78000 driver, and 128/256 only on the MSPM0L2228. None of these is a drop-in replacement for another. What matters is where the key lives, who can read it back, and what survives reset.

**Boot.** Each chip has code or configuration that runs before yours and that you can't change (mask ROM; ROM; NONMAIN-driven boot). In the eCTF years there is also a MITRE bootloader that owns the start of flash. Your design's root of trust is whichever of these the *rules* let you rely on.`,

    {
      t: 'figure',
      caption:
        'The competition flash layouts of the two eCTF parts. Each bar is that chip’s whole flash drawn to its own scale (512 KB above, 256 KB below), so compare proportions and start addresses, not bar lengths. The two 1 KB regions at the top of the lower bar are widened slightly so that they show.',
      svg: `<svg viewBox="0 0 700 250" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <text x="40" y="24" font-weight="bold">MAX78000, eCTF 2024 and 2025 (512 KB from 0x10000000)</text>
  <rect x="40" y="36" width="66" height="38" fill="var(--copper-soft)" stroke="currentColor"/>
  <rect x="106" y="36" width="262" height="38" fill="var(--ok-soft)" stroke="currentColor"/>
  <rect x="368" y="36" width="262" height="38" fill="var(--surface)" stroke="currentColor"/>
  <rect x="630" y="36" width="10" height="38" fill="var(--warn-soft)" stroke="currentColor"/>
  <text x="73" y="60" text-anchor="middle">boot</text>
  <text x="237" y="60" text-anchor="middle">team image</text>
  <text x="499" y="60" text-anchor="middle">RESERVED</text>
  <text x="40" y="94">0x10000000</text>
  <text x="106" y="114">0x1000E000: your code starts</text>
  <text x="640" y="94" text-anchor="end">ROM_BL_PAGE, 8 KB</text>
  <text x="40" y="152" font-weight="bold">MSPM0L2228, eCTF 2026 (256 KB from 0x0)</text>
  <rect x="40" y="164" width="56" height="38" fill="var(--copper-soft)" stroke="currentColor"/>
  <rect x="96" y="164" width="488" height="38" fill="var(--ok-soft)" stroke="currentColor"/>
  <rect x="584" y="164" width="4" height="38" fill="var(--warn-soft)" stroke="currentColor"/>
  <rect x="588" y="164" width="48" height="38" fill="var(--ok-soft)" stroke="currentColor"/>
  <rect x="636" y="164" width="4" height="38" fill="var(--copper-soft)" stroke="currentColor"/>
  <text x="68" y="188" text-anchor="middle">boot</text>
  <text x="340" y="188" text-anchor="middle">APP1: team image</text>
  <text x="612" y="188" text-anchor="middle">APP2</text>
  <text x="40" y="222">0x0</text>
  <text x="96" y="242">0x6000: your code starts</text>
  <text x="640" y="222" text-anchor="end">FAT at 0x3A000, RESERVED 1 KB at top</text>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: `You keep the MAX78000 linker script's RAM line, \`ORIGIN = 0x20000000, LENGTH = 128K\`, when porting to the MSPM0L2228. What goes wrong first?`,
          kind: 'arch',
          choices: [
            {
              t: `The linker may place data beyond the 32 KB that exists`,
              ok: true,
              why: `The origin is valid RAM on this part, but only the first 32 KB, up to 0x20007FFF, is the SRAM. A 128 KB region lets the linker put data, heap or stack at addresses where this chip has no RAM in that view.`,
            },
            {
              t: `Nothing, because 0x20000000 is the standard Cortex-M RAM base`,
              why: `The architecture reserves the range for SRAM. How much RAM a part has, and where, belongs to the device, and this part has a quarter of the MAX78000's.`,
            },
            {
              t: `The link fails at once, because this chip has no RAM at 0x20000000`,
              why: `This chip does have RAM at that address, as its ECC-checked view. The link can succeed, which is what makes the length error dangerous.`,
            },
            {
              t: `The parity view at 0x20100000 fills in the missing 96 KB`,
              why: `The views are aliases of one 32 KB memory, and the parity window starts 1 MB above, not right after the first 32 KB. They add no capacity.`,
            },
          ],
        },
      ],
    },

    {
      t: 'predict',
      q: `Your MAX78000 design defends against PIN brute force with a counter of failed attempts, stored in its own flash page and erased/rewritten on each failure. You port it to the MSPM0L2228 keeping "one page per counter". Before reading on: name two things about this mechanism that change on the new chip, and one that does not.`,
      reveal: `**What changes.** There are two things.

First, the page is 1024 bytes in the 2026 reference design instead of 8 KB. So the flash cost per counter falls by a factor of eight, but so does the amount of other data that could share the page.

Second, everything about *how* flash is written changes. There is a different flash controller, different driver calls, different erase/program timing and endurance, and possibly protection features (ECC, write protection) that were absent before.

Endurance is now a hard constraint. Outside its lowest 32 KB, the MSPM0L2228's flash is rated for 10 000 program/erase cycles, so a sector erased on every wrong PIN wears out after ten thousand guesses. The erase and program *times* are datasheet numbers that still have to be read.

**What does not change.** The logic of the defence stays the same, and so does its weakness. If an attacker can cut power between "PIN was wrong" and "counter is committed", the attempt isn't counted. That weakness comes from the order in which the design does things, so the chip doesn't remove it. It still has to be re-tested on the new chip, because the *window* is set by the new flash's timing.

Here is the pattern to remember. The mechanism survives, the parameters don't, and the security argument has to be re-run with the new parameters.`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      title: 'Porting the code and assuming the security argument came with it',
      md: `A secure design is code plus an argument: "this key cannot be read because…", "this comparison is constant-time because…", "this counter cannot be skipped because…". Each "because" rests on hardware facts.

What teams tend to do is port the code, see the functional tests pass, and never revisit the arguments. But functional tests can't tell you that a constant-time comparison stopped being constant-time when the compiler and core changed. They can't tell you that a key you believed unreadable now sits in ordinary flash either.`,
    },

    {
      t: 'check',
      questions: [
        {
          q: `After the port, every host-tool command works on the MSPM0L2228 exactly as it did on the MAX78000. Which claim from the old design does that result give you no evidence for?`,
          kind: 'security',
          choices: [
            {
              t: `PIN comparison is still constant-time`,
              ok: true,
              why: `A functional test checks answers, not how long they took. Division and floating point are now library calls on a different core and compiler, so timing has to be measured again.`,
            },
            {
              t: `The UART baud divisors suit the new clock`,
              why: `Wrong divisors garble the serial link, so commands that work over it are evidence the divisors are close enough.`,
            },
            {
              t: `The image is linked for the new flash layout`,
              why: `An image linked for the wrong layout wouldn't start under the bootloader, so working commands are evidence about the layout.`,
            },
            {
              t: `The protocol handler parses valid packets`,
              why: `Valid packets from the host tools are exactly what a functional test sends, so this one is covered. Malformed packets are a separate question.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'decision',
      title: 'Put a hardware abstraction layer under the security code, not through it',
      md: `One response to changing platforms is to write everything against a thin **hardware abstraction layer** (HAL), a set of functions that hide the chip: \`flash_write_page\`, \`uart_send\`, \`trng_read\`, \`aes_encrypt\`.

That is worth doing for I/O. For security primitives it is dangerous if the abstraction hides differences that the security argument depends on. Picture an \`aes_encrypt\` that uses a hardware key slot on one chip and a key in RAM on another: the call looks the same and the protection is completely different.

So the choice here is to abstract the *transport and storage mechanics*, and to keep key storage, randomness quality and boot trust as explicit, per-platform decisions that are written down and reviewed each time.`,
    },

    `## What must be re-checked when you move chips

This is the checklist that a one-week porting estimate based on "same core family, same peripherals" leaves out. Go through it one item at a time whenever the chip changes.

1. **Memory map.** Flash base and size, RAM base and size, page size, and any regions owned by a bootloader. Update the linker script from the vendor's file and never from memory.
2. **Startup and vector table.** Where the table is, who sets VTOR (or the equivalent), the initial stack pointer, and the stack size against the new RAM budget.
3. **Toolchain.** Compiler, version, flags and runtime library. Rebuild and compare sizes, and re-examine any code whose timing matters.
4. **Arithmetic the core no longer does in hardware.** On an M0+, division and floating point are library calls.
5. **Clocks and timing.** The clock tree, baud-rate divisors, timer prescalers, and every delay or timeout that is defined in loop counts.
6. **Pins and peripherals.** The pin multiplexing model, power/clock gating for peripherals, electrical limits, and boot-strapping or special-function pins.
7. **Interrupt model.** The number of priority levels, and which handlers relied on preempting which.
8. **Flash behaviour.** Erase granularity, write alignment, endurance, and protection and ECC features.
9. **Randomness.** Whether there is a TRNG, how it is started, what health checks the driver performs, and its throughput.
10. **Key storage.** Where each key lives on the new chip and who can read it: debugger, bootloader, other code.
11. **Debug access.** The probe, the protocol, how access is restricted, and whether restricting it is reversible and permitted.
12. **Boot chain.** What runs before you, what it verifies, and what it leaves configured.
13. **Rules.** Which hardware features this year's rules allow, require or forbid.
14. **The security arguments.** Re-run each one with the new facts.`,

    {
      t: 'worked',
      title: 'Catching an erase that is eight times too large',
      problem: `Your MAX78000 code has a HAL call \`flash_erase_page(addr)\` that rounds \`addr\` down to an 8 KB boundary and erases 8 KB from there, because that was the page size. Ported to the MSPM0L2228, its new backend erases each 1 KB sector in that 8 KB range. The firmware calls it for a record kept in the last sector of APP1, at \`0x39C00\`, and a later version moves the record to the first sector of APP2, at \`0x3A400\`. What does each call erase, and how should the port be changed? This is a paper exercise on the 2026 layout; the HAL is a sketch.`,
      code: `/* ported unchanged from the MAX78000 build: the sketch under test */
#define PAGE_SIZE 0x2000u               /* 8 KB, the MAX78000 page */
void flash_erase_page(uint32_t addr) {
    uint32_t base = addr & ~(PAGE_SIZE - 1u);
    for (uint32_t a = base; a < base + PAGE_SIZE; a += 0x400u)
        sector_erase(a);                /* new MSPM0 backend: 1 KB sectors */
}`,
      lang: 'c',
      steps: [
        {
          ask: `What range does the first call erase?`,
          md: `0x39C00 rounded down to a multiple of 0x2000 is **0x38000**. The loop erases 0x38000 to 0x39FFF: **8 sectors**, of which only the last one holds the record. The other 7, 0x38000 to 0x39BFF, are APP1, where your code may sit.`,
        },
        {
          ask: `What does the second call erase?`,
          md: `0x3A400 rounds down to **0x3A000**, so the loop erases 0x3A000 to 0x3BFFF. That range starts with the file allocation table, whose fixed address exists because the secure bootloader has to find it. An erase meant for one record would wipe the table of every file.`,
        },
        {
          ask: `Which two changes make the call safe on the new chip?`,
          md: `First, take the erase size from this chip: 0x400, so the call erases exactly the sector that holds the address. Second, make the function check its range against the layout before erasing anything, and refuse any sector outside the regions your firmware owns (the bootloader region, the FAT and the reserved top sector are not yours).`,
        },
        {
          ask: `How do you test the fix without risking a board?`,
          md: `Run it first with \`sector_erase\` replaced by a function that only reports the address it was given, and compare the reported addresses with the layout. Only then let it erase, on a design-phase board.`,
        },
      ],
      takeaway: `The unchanged HAL erased 8 sectors for one record and, in the second case, the FAT. An abstraction that hides the erase size is exactly the kind that hides a destructive difference. When you port flash code, derive every size from the new chip's documents and make the code refuse addresses outside its own region.`,
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: port the dangerous code last',
      md: `Of the fourteen checklist items, three can damage a board if you get them wrong on the hardware: flash behaviour (an erase in the wrong place), the boot chain (anything that touches what runs before you), and debug access (a restriction you can't lift).

- Port and test everything else first. Then port flash writes and erases with the destructive call disabled, as in the worked example, and check every address it would touch against the region table.
- Keep anything that changes boot or debug configuration out of the port until the rules and the vendor manual say it is permitted and reversible.
- Try each change on a design-phase board, one change at a time, with the last known-good image at hand to flash back.`,
    },

    {
      t: 'exercise',
      prompt: `Return to the captain's estimate. The MAX78000 design has these features: (a) an 8192-byte receive buffer plus a second 8192-byte buffer for decrypted data, both static; (b) a 1 KB stack-hungry signature verification routine called from an interrupt handler; (c) keys loaded into the MAX78000's AES key registers at boot; (d) a UART protocol handler written against a HAL. For each, state whether it ports to the MSPM0L2228 unchanged, with a cost, or needs redesign, citing the fact from the comparison that decides it.`,
      hints: [
        `Start with the numbers you already have. How much RAM does each chip have, and what stack size does the 2026 reference linker script set?`,
        `(a) is 16 KB of static buffers, and (b) needs about 1 KB of stack in handler context. Compare both with 32 KB of RAM and a stack-size setting of 256.`,
        `(c) names a specific peripheral of one chip. What is the corresponding block on the other chip, and do you know its properties yet? (d) is the kind of code a HAL exists for.`,
      ],
      solution: `**(a) Redesign, or at least a cost.** 16 KB of static buffers is half of the MSPM0L2228's 32 KB of SRAM. On the MAX78000 it was an eighth of 128 KB. It may fit, but it leaves little for everything else. Process the data in place or in chunks instead.

**(b) Redesign.** The 2026 reference linker script sets a stack size of 256, and a routine that needs about 1 KB of stack doesn't fit that budget. Running it in an interrupt handler makes it worse, because the worst case stacks on top of whatever was interrupted. Move it out of the handler and size the stack deliberately. Then measure, because without an FPU or a divide instruction the routine's stack use and run time will both differ from the M4 build.

**(c) Redesign of the decision as well as the code.** The MAX78000's AES key registers and the MSPM0L2228's AESADV plus KEYSTORECTL are different mechanisms. The keystore is designed to be loaded by a Customer Secure Code stage before the application runs, and on eCTF 2026 attack boards that stage is MITRE's bootloader. It isn't your code.

So the old argument ("keys are in the hardware key registers") has no automatic equivalent. Before you design around the keystore, establish from the TRM and the rules whether your firmware can use it at all. Note too that a 192-bit key from the old design has no home here.

**(d) Ports with a cost.** Rewrite the HAL's UART backend against TI's driverlib (power enable, pin mux, clock, baud divisors), then re-test framing and timeouts at 115200 with the new clock. The protocol logic itself is unchanged.

So back to the captain's estimate. A week covers (d). Items (a) to (c) are design work, and each one ends with re-running a security argument.`,
    },

    `## Applying it: testing one security argument on three platforms

Pick one defence from the security section of this course: a constant-time PIN comparison, an anti-replay counter, or an encrypted-and-authenticated update. Write its security argument as three or four "because" statements.

Then, for each of the three platforms in the widget, mark every "because" as one of these:

- *holds from verified facts*;
- *needs a datasheet/TRM check* (name the chapter);
- *does not hold*.

You'll find that the ESP32 column is the best documented and the least like the other two. That one table is the argument of this whole track.`,

    {
      t: 'refs',
      items: [
        { title: 'ESP-IDF v6.1 (docs sources under docs/en)', url: S.idf },
        { title: 'Analog Devices MSDK: MAX78000 device header', url: S.maxHdr },
        { title: 'TI MSPM0 SDK: MSPM0L222x device header', url: S.tiHdr },
        { title: 'TI MSPM0 SDK: MSPM0L2228 linker command file', url: S.tiCmd },
        { title: 'TI MSPM0L222x datasheet, SLASF94A', url: S.tiDs },
        { title: 'TI MSPM0 L-series technical reference manual, SLAU847F', url: S.tiTrm },
        { title: 'ESP32 Series Datasheet', url: S.esp32ds },
        {
          title: 'Arm documentation (Cortex-M4 and Cortex-M0+ user guides, ARMv7-M and ARMv6-M reference manuals)',
          url: N.armDocs,
          note: 'Not load-tested.',
        },
      ],
    },
  ],
  quiz: [
    {
      kind: 'arch',
      q: `Two boards both carry "an Arm Cortex-M microcontroller with 256 KB or more of flash and a UART". Which additional fact is the *most* important to obtain before reusing a linker script between them?`,
      choices: [
        {
          t: 'Flash and RAM base addresses and sizes, and any region reserved for a bootloader',
          ok: true,
          why: 'A linker script consists of exactly those numbers. The MAX78000 and the MSPM0L2228 differ in every one of them, even though both fit the description.',
        },
        {
          t: 'The maximum CPU frequency of each part, and the oscillator that provides it',
          why: 'Clock speed affects timing and baud divisors. It doesn’t affect where code and data are placed.',
        },
        {
          t: 'Whether each part has a hardware AES engine and which key sizes it accepts',
          why: 'Which peripherals a chip has affects your drivers. It has no effect on memory placement.',
        },
        {
          t: 'Which debug probe each board uses and whether it is on the board or external',
          why: 'The probe determines how you connect to the chip. It doesn’t determine what addresses the image must be linked for.',
        },
      ],
    },
    {
      kind: 'security',
      q: `A constant-time comparison routine was reviewed and measured on a Cortex-M4 build. It is recompiled unchanged for a Cortex-M0+ with a different compiler. What is its status?`,
      choices: [
        {
          t: 'Unverified until the new machine code is inspected and timed',
          ok: true,
          why: 'Constant-time behaviour belongs to the machine code running on a given core. A new compiler plus a new core gives you a new artefact, and you have to inspect and measure that one.',
        },
        {
          t: 'Still constant-time, because the C source that was reviewed did not change',
          why: 'C doesn’t specify timing. On another target the compiler may introduce branches or call library routines differently.',
        },
        {
          t: 'Certainly broken, because the M0+ instruction set has no constant-time instructions',
          why: 'The M0+ can execute constant-time sequences. What you’ve lost is the evidence that it does so here.',
        },
        {
          t: 'Irrelevant, because a 32 MHz core is too slow for timing attacks to resolve',
          why: 'A slower core makes timing differences larger, which makes them easier to measure.',
        },
      ],
    },
    {
      kind: 'concept',
      q: `Why is the ESP32’s flash encryption feature not a model for how to protect stored secrets on the MAX78000 or MSPM0L2228?`,
      choices: [
        {
          t: 'It answers an exposure those chips do not have: an external flash chip',
          ok: true,
          why: 'The feature protects a separate, readable memory device, using keys in eFuses. A chip with internal flash is exposed in a different way, so you have different mechanisms to evaluate.',
        },
        {
          t: 'The other two chips have no AES hardware, so encrypted storage is impossible on them',
          why: 'Both device headers list an AES block. The difference lies in how the storage is exposed and where the keys live.',
        },
        {
          t: 'Flash encryption only has an effect while the Wi-Fi radio is in use',
          why: 'It protects the stored contents whether or not any radio is used.',
        },
        {
          t: 'Internal flash is always encrypted by the manufacturer, so nothing more is needed',
          why: 'There is no such general guarantee. You have to read, for each part, whether and how its internal flash is protected.',
        },
      ],
    },
    {
      kind: 'arch',
      q: `Firmware written for the MAX78000 uses six distinct interrupt priority levels to guarantee that a watchdog-feeding timer preempts everything except a tamper handler. On the MSPM0L2228 the device header reports 2 NVIC priority bits. What must happen?`,
      choices: [
        {
          t: 'The priority scheme has to be redesigned around four levels, not six',
          ok: true,
          why: 'Two bits give four levels, so six distinct levels can’t be represented. Some handlers must share a level, some preemption relationships disappear, and the guarantee has to be argued again.',
        },
        {
          t: 'Nothing: the NVIC silently extends to as many levels as the software requests',
          why: 'The hardware ignores priority bits it doesn’t implement. That collapses distinct values onto the same level. It doesn’t add levels.',
        },
        {
          t: 'Interrupts must be replaced by polling, since the Cortex-M0+ has no NVIC',
          why: 'The M0+ has a full NVIC. Only the number of levels is smaller.',
        },
        {
          t: 'The two missing levels can be supplied by configuring the MPU',
          why: 'The MPU controls memory access permissions. It has no say in interrupt preemption.',
        },
      ],
    },
    {
      kind: 'concept',
      q: `In the comparison table several cells still say "check". What is the correct way to treat such a cell when planning a design?`,
      choices: [
        {
          t: 'As an open question, with a named document to read first',
          ok: true,
          why: 'An unverified cell is a task for you to do. It isn’t a fact yet. Recording where the answer lives turns the uncertainty into a bounded piece of work, which you do before any design decision depends on it.',
        },
        {
          t: 'As a statement that the feature is absent from that chip',
          why: 'The fact that something hasn’t been verified tells you nothing about whether the silicon has it.',
        },
        {
          t: 'As probably the same as the ESP32 cell in the same row',
          why: 'The chips come from different vendors and have different architectures. Assuming similarity is exactly what this lesson warns against.',
        },
        {
          t: 'As safe to fill in from a forum post or a search-engine summary',
          why: 'Secondary sources can be wrong, or can describe another revision of the part. Take chip facts from the datasheet, the TRM or the vendor SDK.',
        },
      ],
    },
    {
      kind: 'security',
      q: `On the MAX78000 your design kept a flag \`pin_ok\` in RAM and argued "an attacker cannot change RAM". On the MSPM0L2228 you may link that variable into the ECC-checked SRAM view. What does that choice add to the argument?`,
      choices: [
        {
          t: 'Bit flips in the stored flag are corrected or reported — if the fault handler fails closed',
          ok: true,
          why: 'ECC covers the stored copy: one flipped bit is corrected and two are detected. It doesn’t cover the CPU register that holds the value or the branch that tests it. And it helps only if a reported error stops the operation.',
        },
        {
          t: 'Nothing: the three views reach the same cells, so they cannot differ in any observable way',
          why: 'The cells are shared, but each view applies a different integrity check to the access. You can observe that difference when a bit is wrong.',
        },
        {
          t: 'Complete protection against fault injection, because glitches only ever affect memory contents',
          why: 'Glitches also corrupt instruction fetches, registers and comparisons, and SRAM checking sees none of those.',
        },
        {
          t: 'Confidentiality of the flag, because ECC-checked memory cannot be read through the debug port',
          why: 'Error checking is about integrity. The debug policy decides who may read memory, and the SRAM view has no part in that.',
        },
      ],
    },
  ],
};

const docs: Lesson = {
  id: 'ectf-plat-docs',
  title: 'Reading competition documentation like an engineer',
  minutes: 45,
  summary:
    'How to extract the requirements, the hardware definition, the build and flash flow and the host interface from a reference repository and a rules document.',
  skills: ['ectf-plat-read-docs', 'ectf-plat-first-day'],
  blocks: [
    `## What a team receives, and what has to be extracted from it

At the start of a competition your team receives three things:

- a rules site, with a functional specification, security requirements and getting-started pages;
- a reference repository, with firmware, host tools and build scripts;
- a board.

That is a lot of material, and most of it isn't what you need on day one. The useful work of the first two days is to extract a small set of facts from it (the requirements, the hardware definition, the build and flash flow, and the host interface) and to write them down where the whole team can see them. A team that skips this step makes design decisions on facts nobody has checked.

This lesson gives you a method for that extraction. It uses the public reference repositories and the rules pages for 2024 to 2026 as the worked material. Where the lesson summarises a rules page, it links it. The page is what you'd be held to, and the summary is not.`,

    `## Two documents, two kinds of authority

Before you extract anything, you need to know which source to believe for which kind of question.

| Source | What it is authoritative for | What it is *not* authoritative for |
|---|---|---|
| Rules and specification (MITRE's rules site) | What the system must do, what security properties it must have, what you may and may not change, scoring, phases, the official hardware and flashing procedure | How to implement any of it |
| Reference repository | One working implementation of the functional requirements; the exact build, the host-tool interface, the memory layout, pinned versions | Security. It is *deliberately insecure*. Its behaviour beyond the specification is not a requirement |
| Vendor documentation (datasheet, TRM / user guide, SDK) | What the chip is and does | Anything about the competition |

When the sources disagree, the rules win over the reference design, and the datasheet wins over everyone on questions of silicon.

One consequence comes up constantly. A constant in the reference code is a *fact about the reference code* until the specification says it is a requirement.`,

    {
      t: 'figure',
      caption:
        'Which source feeds which of the five extractions in this lesson. Security requirements come from the rules alone; the repository only hints at them (dashed).',
      svg: `<svg viewBox="0 0 680 300" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <g stroke="var(--muted)" stroke-width="1.5" fill="none">
    <line x1="212" y1="62" x2="440" y2="34"/>
    <line x1="212" y1="62" x2="440" y2="90"/>
    <line x1="212" y1="62" x2="440" y2="146"/>
    <line x1="212" y1="62" x2="440" y2="202"/>
    <line x1="212" y1="150" x2="440" y2="34"/>
    <line x1="212" y1="150" x2="440" y2="90" stroke-dasharray="6 5"/>
    <line x1="212" y1="150" x2="440" y2="146"/>
    <line x1="212" y1="150" x2="440" y2="202"/>
    <line x1="212" y1="150" x2="440" y2="258"/>
    <line x1="212" y1="238" x2="440" y2="146"/>
  </g>
  <rect x="12" y="40" width="200" height="44" rx="6" fill="var(--copper-soft)" stroke="currentColor"/>
  <text x="112" y="67" text-anchor="middle">Rules site</text>
  <rect x="12" y="128" width="200" height="44" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="112" y="155" text-anchor="middle">Reference repository</text>
  <rect x="12" y="216" width="200" height="44" rx="6" fill="var(--sunk)" stroke="currentColor"/>
  <text x="112" y="243" text-anchor="middle">Vendor documents</text>
  <g>
    <rect x="440" y="16" width="228" height="36" rx="4" fill="var(--surface)" stroke="currentColor"/>
    <text x="452" y="39">1 Functional requirements</text>
    <rect x="440" y="72" width="228" height="36" rx="4" fill="var(--bad-soft)" stroke="currentColor"/>
    <text x="452" y="95">2 Security requirements</text>
    <rect x="440" y="128" width="228" height="36" rx="4" fill="var(--surface)" stroke="currentColor"/>
    <text x="452" y="151">3 Hardware definition</text>
    <rect x="440" y="184" width="228" height="36" rx="4" fill="var(--surface)" stroke="currentColor"/>
    <text x="452" y="207">4 Build and flash flow</text>
    <rect x="440" y="240" width="228" height="36" rx="4" fill="var(--surface)" stroke="currentColor"/>
    <text x="452" y="263">5 Host-tool interface</text>
  </g>
  <text x="12" y="292" fill="var(--muted)">Dashed: hints only</text>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: `The datasheet for this year's MCU describes a debug lock-down setting. The rules pages you have read so far don't mention it. What do you know?`,
          kind: 'concept',
          choices: [
            {
              t: `The chip has it; whether you may use it is still open`,
              ok: true,
              why: `The datasheet is the authority on the silicon, and the rules are the authority on what you may change. Silence in the pages read so far settles neither way, so it goes on the open-questions list with the rules as the place to answer it.`,
            },
            {
              t: `You may use it, since the rules don't forbid it anywhere`,
              why: `You haven't read all of the rules yet, and some settings belong to the organisers' bootloader. A feature that can lock a board needs an explicit answer, not an absence.`,
            },
            {
              t: `The chip lacks it, because the rules would describe it otherwise`,
              why: `The rules describe the competition, not the silicon. The datasheet already told you the feature exists.`,
            },
            {
              t: `The reference design decides: use it only if the design does`,
              why: `The reference design is deliberately insecure and isn't an authority on what is permitted. What it leaves out tells you nothing about the rules.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'mistake',
      title: 'Treating reference-design behaviour as the specification',
      md: `The 2025 reference decoder defines \`MAX_CHANNEL_COUNT 8\` and always decodes channel 0${src('decoder.c', S.y2025dec)}. Is "8 channels" a requirement or an implementation choice? Is "channel 0 always decodes" a functional requirement or a convenience?

You can't tell from the code. (As it happens, the 2025 functional requirements do define channel 0 as an emergency channel that is always decoded without a subscription${src('2025 functional requirements', S.r25func)}. You know that only because you read them.)

Teams lose points in both directions. Some break a requirement they thought was optional. Others faithfully reimplement an insecure behaviour they thought was required.

So every constant you take from the reference design goes in your notes with a column that says "confirmed in spec section …". Leave it empty until you have found the section.`,
    },

    `## Extraction 1: functional requirements

Functional requirements say what a correct system does for a legitimate user. Find them from both ends, then reconcile the two lists.

- **From the rules:** read the functional-requirements page. List each requirement as one testable sentence.
- **From the repository:** look at the host tools. Each host tool or command is a function the system exposes. The arguments are the interface, and the help strings often name the concept.

Here is a worked example from eCTF 2024, using the repository alone. The host tools are \`ectf_list\`, \`ectf_boot\`, \`ectf_replace\` and \`ectf_attestation\`${src('2024 README', S.y2024readme)}. So the system must at least list components, boot, replace a component given a token, and return attestation data given a PIN.

That gives you four tools and four functional areas. Two of them take a secret, and that is your first pointer to the security requirements.`,

    `## Extraction 2: security requirements

Security requirements say what an attacker must *not* be able to do. They live in the rules, so you won't find them in the repository. For each one, write down four things:

1. **The asset** it protects (a key, a file's contents, the ability to perform an action).
2. **The attacker** it assumes. Are they remote, over the interface? Holding the device? Holding a *different* legitimate device?
3. **The mechanism in the reference design** that fails to provide it. Find the exact lines.
4. **How you would test** that your design provides it.

Then map every functional operation to the requirements that constrain it. An operation that no requirement constrains is suspicious. Either you missed a requirement, or the operation is an unguarded entry point.

Let's work through eCTF 2026. The repository alone gives you only hints. The firmware headers define a PIN, per-group permissions \`R\`/\`W\`/\`C\` and a file store${src('security.h', S.y2026sec, 'filesystem.h', S.y2026fs)}. From that you would *expect* requirements about who may read, write and receive which files, and about what the PIN protects. The rules confirm that shape and make it precise${src('2026 security requirements', S.r26sec)}:

| Requirement (summary) | Asset | Attacker to assume | Where to look in the reference design |
|---|---|---|---|
| SR1: no file action without a provisioned HSM holding the matching group permission | File contents; the ability to read, write, receive | Someone holding a legitimate HSM for a *different* group | Where permissions are stored, and every place a command checks them, or fails to |
| SR2: no PIN-protected action without the PIN; the PIN must not leak | The PIN, and every action behind it | Someone at the control UART, or with the device on the bench | The PIN comparison, what is sent before it succeeds, how long a wrong guess takes |
| SR3: only receive files generated by a valid HSM with write permission for that group | Integrity and authenticity of stored files | A modified or simulated neighbour on the transfer UART | What a received file carries to prove who made it |

So how good was the inference from the headers? It was right in outline, and it was silent on the part that matters most: *which attacker*. The requirements page and the attack-flag descriptions add exactly that, which is why you read them first.`,

    {
      t: 'check',
      questions: [
        {
          q: `Your test for 2026 SR3 sends files to your HSM from a second, genuine HSM built from the same deployment with write permission, and checks they arrive. What does this test leave untested?`,
          kind: 'security',
          choices: [
            {
              t: `A neighbour the attacker modified or simulated`,
              ok: true,
              why: `The test only shows that genuine files are accepted. SR3 is about refusing files that a valid HSM with write permission didn't generate, and that needs a sender the attacker controls.`,
            },
            {
              t: `Whether the host can list files on your own HSM`,
              why: `Listing is a host-interface operation guarded by the PIN. It is worth testing, but it isn't what SR3 constrains.`,
            },
            {
              t: `Whether the PIN entered at the host is correct`,
              why: `The PIN belongs to SR2. SR3 concerns where a received file came from.`,
            },
            {
              t: `Whether a genuine file arrives intact over UART1`,
              why: `That is exactly what this test already covers. Ask what the test never sends.`,
            },
          ],
        },
      ],
    },

    {
      t: 'predict',
      q: `From the 2026 firmware headers alone you know there are six host-visible commands (LIST, READ, WRITE, RECEIVE, INTERROGATE, LISTEN), a 6-hex-character PIN, and two UARTs: one facing the host, one facing another HSM. Before reading the specification: which interface do you expect an attacker to find more interesting, and what question would you take to the rules to find out whether you are right?`,
      reveal: `There's no certain answer without the rules, and that is the point of asking. But an engineer's starting guess is that the **HSM-to-HSM transfer interface** deserves at least as much attention as the host interface.

Here's the reasoning. The host interface is the obvious front door, and it's where a PIN is naturally checked. The transfer interface connects your device to *another device*, and in an attack phase that device may be one the attacker controls or has modified. Commands like RECEIVE, INTERROGATE and LISTEN${src('commands.h', S.y2026cmds)} suggest one HSM asking another for data.

These are the questions to take to the rules:

- Which operations require the PIN, and on which device is it entered?
- What may an HSM learn from a peer without any PIN?
- What does the specification say an attacker-controlled peer must not be able to obtain?
- Is the peer assumed to be a genuine HSM from the same deployment?

And this is what the rules answer${src('2026 functional requirements', S.r26func)}. List, Read, Write, Interrogate and Receive all require the PIN on the local HSM. **Listen requires none**, and it serves exactly one request from the neighbour. So the listening HSM answers a peer it can't see, with no user present. The starting guess was a good one.

Forming the question first is what makes a forty-page document quick to read, because you are searching it for an answer instead of trying to absorb all of it.`,
    },

    `## Extraction 3: the hardware definition

You can pin down the hardware more reliably from the repository's build files than from prose. Here is where each fact lives:

- **MCU:** the compiler defines and CPU flags. In 2026 these are \`-D__MSPM0L2228__\` and \`-mcpu=cortex-m0plus\`${src('2026 firmware Makefile', S.y2026make)}. In 2024/2025, \`BOARD=FTHR_RevA\` selects the board support package${src('2025 README', S.y2025readme)}.
- **Memory layout:** the linker script. Read the regions, their names, and comments such as "Bootloader flash - unusable"${src('2026 firmware.ld', S.y2026ld)}.
- **Pins and interfaces:** the board or configuration headers. For 2026 they give two UARTs with their pins, an LED and a button${src('ti_msp_dl_config.h', S.y2026dl)}. For 2024 they give which I2C instance is used and at what speed${src('simple_i2c_controller.h', S.y2024i2c)}.
- **SDK and versions:** the Dockerfile or environment file.

Now what the repository will *not* tell you: the board's name, its on-board debugger, its jumpers, what else is on the PCB, and what is in the kit. For those you need the rules' hardware page and the board's user guide.

The 2026 board is the standing example. The repository proves the MCU only. The MCU's usual evaluation board is TI's LaunchPad, with a debug probe built in. The actual kit is the custom MSP-LITO-L2228, with an *external* XDS110 on jumper wires${src('2026 board page', S.r26board)}. If you had guessed the board from the MCU, you would have had the wrong button, the wrong LED colour and the wrong bootloader file.`,

    `## Extraction 4: the build and flash flow

Write the flow as a pipeline with inputs and outputs at every stage, because every arrow is a place where a secret is created, copied or exposed.`,

    {
      t: 'ascii',
      text: `eCTF 2026 reference flow (from the README, Makefile, Dockerfile and build.sh)

 group list ──► [secrets generator: ectf26_design, via uvx] ──► global.secrets
                                                                    │
 HSM_PIN, PERMISSIONS (env) ─────────────────────────────┐          │
                                                         ▼          ▼
 firmware source ──► [Docker: build-hsm image] ──► secrets_to_c_header.py ──► generated C header
   TI Arm Clang 4.0.3 LTS, MSPM0 SDK 2_06_00_05              │
                                                             ▼
                                                           make ──► hsm.elf, hsm.bin
                                                                        │
                                                                        ▼
             [MITRE bootloader, update mode (S2 at reset)] ◄── uvx ectf hw <port> flash
                 installed once with TI UniFlash + XDS110            │
                                                                     ▼
                                                                   board`,
      caption:
        'Every box is a tool, every label on an arrow is an artefact. The last stage is from the 2026 rules’ bootloader page; the bootloader itself is MITRE’s, not yours.',
    },

    `Once the flow is drawn like this, it starts asking you questions:

- Who can read \`global.secrets\`?
- Is it the same for every HSM in a deployment?
- What exactly ends up in the generated header, and is it in the binary in plain form?
- Is the PIN stored, or something derived from it?
- Does anything differ between two HSMs built from the same secrets, other than PIN and permissions?

You answer these by reading \`secrets_to_c_header.py\` and the generated header. Then you check your answer by looking for those bytes in \`hsm.bin\`.

Do the same exercise for the year you're working on. The 2024 and 2025 pipelines are in lesson 3.`,

    {
      t: 'callout',
      kind: 'security',
      title: 'The build is part of the attack surface',
      md: `In the attack phase, other teams receive your design's artefacts under whatever terms the rules define. So anything the build bakes into every image, or derives predictably from public inputs, should be assumed known.

The defence starts with a list. Write down every secret in the pipeline, and for each one note which artefacts contain it and who receives those artefacts. Keep per-device secrets genuinely per-device.

Then verify it. Build two devices with different inputs and compare the binaries: the differences should be exactly the ones you intended.`,
    },

    `## Extraction 5: the host-tool interface

The host tools define the wire protocol, and you don't get to change them (the 2025 tools package is marked "DO NOT MODIFY"${src('2025 README', S.y2025readme)}). Your firmware has to speak whatever they speak, so pull these facts out of the reference firmware and tools:

- **Framing.** 2026: header of magic byte \`%\`, one command byte and a \`uint16_t\` length${src('host_messaging.h', S.y2026msg)}.
- **Opcodes** and the direction of each.
- **Maximum sizes.** 2026: name 32, contents 8192${src('filesystem.h', S.y2026fs)}. 2025: frame 64 bytes${src('decoder.c', S.y2025dec)}.
- **Serial parameters.** 115200 baud in 2025 and 2026.
- **Acknowledgement and error behaviour.** 2026 has ACK, DEBUG and ERROR message types.

Now look at that list from the other side. Every field in it is attacker-controlled input, because whoever is on the other end of the serial line chooses the bytes.

Take the length field as an example. It's 16 bits wide, so it can claim 65 535 bytes, while the buffer it describes holds 8192. What the reference firmware does with such a packet is one of the first things an attacker will try, and so it's one of the first things you should read.`,

    {
      t: 'check',
      questions: [
        {
          q: `A WRITE packet's header claims a length of \`0x2001\`. File contents are at most 8192 bytes. What should your firmware do, and when?`,
          kind: 'code',
          choices: [
            {
              t: `Reject it from the header, before reading the body`,
              ok: true,
              why: `0x2001 is 8193, one more than the largest legal contents. The length is attacker-controlled, so it is checked against the limit before any byte is copied into an 8192-byte buffer.`,
            },
            {
              t: `Read all 8193 bytes, then reject the file once it is stored`,
              why: `Reading the body first means writing 8193 bytes into a buffer sized for 8192. The check has to come before the copy, not after.`,
            },
            {
              t: `Accept the first 8192 bytes and discard the extra byte`,
              why: `Truncating silently stores a file the sender didn't send, and it still trusts a length the firmware should have refused.`,
            },
            {
              t: `Accept it, as 0x2001 is below the 16-bit maximum of 65 535`,
              why: `The field's width only bounds what can be claimed. The limit that matters is the size of the contents the specification allows.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'decision',
      title: 'Write the platform brief before writing firmware',
      md: `On day one the pull is to start coding from the reference design. What I'd recommend instead, and what this track does, is to spend the first day producing a short written brief with a citation for every line. It covers the memory map, boot flow, flash/debug procedure, toolchain, security features with their limits, and the requirement table.

That feels slower, and on day one it is. By the end of the first week it's faster. Every design discussion that follows refers to the same agreed facts, and every "I thought it was…" gets settled by a link instead of an argument.`,
    },

    `## First day on a new platform: the checklist

Here is everything from this lesson gathered into one list, in the order I'd work through it on the first day.

1. **Identify the authority.** Find this year's rules, the correct reference repository (check the organisation name), and the vendor's datasheet, reference manual and SDK. Record the URLs and versions.
2. **Pin the part.** Take the MCU part number from the build flags and the board name from the rules. If they don't obviously agree, ask.
3. **Memory map.** Get flash and RAM base and size from the vendor's linker file, then the competition layout from the reference linker script. Draw it.
4. **Boot flow.** What runs before your code, who owns it, what it checks, and how it hands over.
5. **Build.** Reproduce the reference build in its container, unchanged. Record the compiler and SDK versions.
6. **Flash.** Follow the official procedure exactly once with the unmodified reference image.
7. **Talk to it.** Run every host tool against the reference image. Capture one exchange per command.
8. **Debug access.** Which probe, which software, and what the rules allow in each phase.
9. **Requirements table.** One row per functional and security requirement: asset, attacker, reference-design weakness, test.
10. **Security features inventory.** For each hardware feature: what it does, its documented limits, and whether the rules permit it. "Not yet read" is an acceptable entry. A guess is not.
11. **Constraints list.** RAM, stack, flash, page size, and the timing limits in the specification.
12. **Open questions.** Everything you couldn't establish, with the document or person that can answer it.

Notice which steps need hardware. Steps 5 to 7 need the board. Steps 1 to 4 and 8 to 12 need only documents, so you can do them before the kit arrives.`,

    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: the first day with the board',
      md: `Steps 5 to 7 are where a board can be lost, and the checklist order is what protects it. By the time you plug the board in, steps 1 to 4 have told you the flashing procedure, who owns the bootloader and what runs before your code.

- Flash only the unmodified reference image, with the official procedure, exactly as written. If it fails, the cause is in the setup and not in your code.
- Leave erase options, factory resets, boot configuration and debug lock-down alone on day one. In this track those are the operations that remove a bootloader or lock a board (lessons 3 and 4), and step 8 hasn't yet told you what the rules allow.
- Keep your design in a private repository cloned from MITRE's, not a public fork, as the 2026 README asks.
- Practise attacks only on builds you made yourself, on boards you own. The reference designs are legitimate practice targets because you run them yourself; other teams' designs are a matter for the rules of the attack phase.`,
    },

    {
      t: 'worked',
      title: 'Turning the 2026 time limits into tests for a wrong-PIN delay',
      problem: `Your 2026 design adds a deliberate delay when a PIN is wrong, to slow guessing. The rules set these maximum times: list 500 ms, read/write/receive 3 s, interrogate 1 s, and any operation with an invalid PIN 5 s. Suppose that your own timing of a PIN check plus its reply, without any delay, comes to at most 0.4 s on a design-phase board (an illustrative figure: use the one you record). Choose the delay and the tests that show it meets the specification.`,
      steps: [
        {
          ask: `Which limit applies when the PIN is wrong, and which when it is right?`,
          md: `With a wrong PIN, every operation falls under the **5 s** limit. With the right PIN, each operation has its own limit, and the tightest one that takes a PIN is List at **500 ms**.`,
        },
        {
          ask: `Can the delay sit in front of every PIN check?`,
          md: `No. A correct-PIN List must finish within 500 ms, and a delay of seconds on every check would fail it. The delay belongs on the failure path only.`,
        },
        {
          ask: `How long may the delay be?`,
          md: `The ceiling is 5 s − 0.4 s = **4.6 s**. Your 0.4 s figure has some variation you haven't seen, so leave headroom: a 4.0 s delay gives 4.0 + 0.4 = **4.4 s** in total, 0.6 s inside the limit.`,
        },
        {
          ask: `Which tests show both sides of the requirement?`,
          md: `Time a correct-PIN List and confirm it is under 500 ms. Time each PIN-protected operation (List, Read, Write, Interrogate, Receive) with a wrong PIN and confirm each is under 5 s. Then reset the board in the middle of a delay and confirm that the next attempt still pays the delay. Write the rules page next to each test, so anyone can see which limit it checks.`,
        },
      ],
      takeaway: `A 4.0 s delay on wrong PINs only, with a 0.6 s margin, and five timing tests plus a reset test. The method carries over to any specification number: find which operations it governs, put the cost where only the attacker pays it, compute the margin from your own measurement, and write a test that cites the page.`,
    },

    {
      t: 'exercise',
      prompt: `Using only facts quoted in this track from the 2025 reference repository, fill in this host-interface summary for the Decoder and identify one field an attacker fully controls that the firmware must validate: (a) physical link and speed; (b) the three commands; (c) the size of a frame; (d) the fields of a subscription. Then state which of these you would still need to confirm in the 2025 specification before treating it as a requirement.`,
      hints: [
        `Look back at lesson 3. It gives you the link (serial, through the bootloader/flash tool, at a stated baud rate) and the decoder's three commands.`,
        `Frames are 64 bytes, and subscriptions carry four fields. Which of those fields decides *whether a frame may be decoded*?`,
        `For the last part, apply the rule from this lesson: a constant in reference code is a fact about the reference code until the specification confirms it.`,
      ],
      solution: `Let's fill in the summary first.

- (a) Serial (UART) between the host's TV process and the Decoder, at 115200 baud.
- (b) List channels, update subscription, decode frame.
- (c) 64 bytes (\`FRAME_SIZE 64\`).
- (d) Device ID, start timestamp, end timestamp, channel.

**Which fields must be validated?** Essentially all of them, because the attacker controls all of them. The instructive ones are these:

- The **channel number** in a decode request. The reference design has 8 channel slots and treats channel 0 specially, so ask what happens for channel 9, or 0xFFFFFFFF.
- The **timestamps**, in both subscriptions and frames.
- The **device ID** in a subscription. Is this subscription really for *this* decoder?

An update-subscription message is the most valuable target, because it changes what the decoder will agree to decode later.

**Which of these are requirements?** The 2025 rules confirm two. Channel 0 is an emergency channel that is always decoded and takes no subscription, and frames are 64 bytes (the throughput requirement is stated as 1,000 64-byte frames per second)${src('2025 functional requirements', S.r25func, '2025 detailed specifications', S.r25detail)}.

The maximum channel count, the exact subscription format and the baud rate are true of the reference code. They were not checked against the specification for this course, so confirm them there before you rely on them.`,
    },

    `## Try it on a year you haven't studied

Choose a reference repository from a year you have *not* studied in this track. 2023 (PARED: car and fob) is a good one, because its README and Makefile are short.

Without reading any write-ups, produce checklist items 1 to 4 and 9 from the repository and the TM4C123GH6PM documentation. That means the part and board, the memory map, the boot flow, and a requirements table. In that table the "security requirement" column is your own inference from the system's purpose, so mark it clearly as inference.

Then find that year's actual rules, if you can reach them, and mark where your inference was wrong. The gap between the two columns measures how much a reference design doesn't tell you.`,

    {
      t: 'refs',
      items: [
        { title: 'MITRE eCTF 2026 insecure example (ectfmitre)', url: S.y2026 },
        { title: 'MITRE eCTF 2025 insecure example', url: S.y2025 },
        { title: 'MITRE eCTF 2024 insecure example', url: S.y2024 },
        { title: 'MITRE eCTF 2023 insecure example', url: S.y2023 },
        {
          title: 'MITRE eCTF rules site (2026; 2024 and 2025 archived)',
          url: S.rules,
          note: 'The authority for requirements, hardware and procedures.',
        },
        { title: 'eCTF 2026 rules: functional requirements', url: S.r26func },
        { title: 'eCTF 2026 rules: security requirements', url: S.r26sec },
        { title: 'eCTF 2025 rules: functional requirements', url: S.r25func },
      ],
    },
  ],
  quiz: [
    {
      kind: 'concept',
      q: `The reference firmware accepts file names up to 32 bytes. Your design would be simpler with a 16-byte limit. How do you decide whether that is allowed?`,
      choices: [
        {
          t: 'Find the name-length statement in the 2026 detailed specification page',
          ok: true,
          why: 'A reference implementation shows you one compliant behaviour. Only the specification says which of its properties are mandatory, and for 2026 it does state a 32-byte maximum.',
        },
        {
          t: 'It is allowed, because the reference design is only an example and its constants are suggestions',
          why: 'The reference design may well reflect a mandatory limit. Calling it an "example" doesn’t make every constant in it optional.',
        },
        {
          t: 'It is forbidden, because every constant in the reference design is a requirement',
          why: 'Reference code contains many incidental choices. If you treat all of them as requirements, you import its insecure behaviour too.',
        },
        {
          t: 'Test whether the host tools still work when your firmware uses 16',
          why: 'The host tools passing on your inputs tells you nothing about the cases the organisers’ tests will use.',
        },
      ],
    },
    {
      kind: 'security',
      q: `While mapping requirements to operations you find a command in the reference firmware that no security requirement appears to constrain. What is the best next step?`,
      choices: [
        {
          t: 'Treat it as a likely entry point and examine what it reveals or changes',
          ok: true,
          why: 'An operation with no guard is either covered by a requirement you overlooked, or it’s genuinely unprotected. Re-read the requirements, then look at what the command discloses or changes without authorisation.',
        },
        {
          t: 'Remove the command from your design to reduce the attack surface',
          why: 'If the functional specification requires the command, removing it fails the functional tests. Check before you delete anything.',
        },
        {
          t: 'Ignore it, since an operation no requirement mentions is out of scope',
          why: 'Attackers aren’t limited to the operations the requirements mention. Unguarded paths are where they start.',
        },
        {
          t: 'Add a PIN check to it, since authentication can only make it safer',
          why: 'A guard the specification doesn’t call for can break required behaviour, for example an operation that must work without the PIN.',
        },
      ],
    },
    {
      kind: 'arch',
      q: `You need the flash base address of this year’s MCU. Which source do you trust first, and why?`,
      choices: [
        {
          t: 'The vendor’s memory-map table and linker file for that exact part',
          ok: true,
          why: 'The vendor’s documents define the silicon’s map, and the reference design’s linker script then shows the competition’s layout on top of it. When the two agree, you can be confident.',
        },
        {
          t: 'Last year’s notes, since eCTF usually keeps the same chip for a few years',
          why: 'The history shows that the platform changes often. Even when a chip is repeated, that’s no guarantee the layout is unchanged.',
        },
        {
          t: 'A forum answer about another microcontroller with the same Cortex-M core',
          why: 'The memory map belongs to the device, and the core doesn’t decide it. Two parts with the same core can place memory differently.',
        },
        {
          t: 'Whatever address makes the reference build link without errors',
          why: 'A successful link only proves that the script is self-consistent. It says nothing about whether memory exists at those addresses.',
        },
      ],
    },
    {
      kind: 'security',
      q: `In the 2026 build flow, \`secrets_to_c_header.py\` converts secrets into a C header compiled into the firmware. What should a designer conclude?`,
      choices: [
        {
          t: 'Whatever is in that header is in the image, readable by whoever gets it',
          ok: true,
          why: 'Compiling a value into firmware places it in flash. Unless the design protects it further, its confidentiality then rests on who can obtain the binary and who can read the chip.',
        },
        {
          t: 'Header files are not part of the binary, so the secrets never leave the build machine',
          why: 'A header’s definitions are compiled into the objects that include it, so they end up in the output image.',
        },
        {
          t: 'Docker encrypts build outputs automatically, so the secrets are protected at rest',
          why: 'Containers isolate the build environment. They apply no protection to the files the build produces.',
        },
        {
          t: 'The secrets are safe, because the script was written by MITRE for the reference design',
          why: 'The reference design is insecure on purpose, so who wrote it is no evidence of protection.',
        },
      ],
    },
    {
      kind: 'concept',
      q: `Which first-day checklist items can be completed before the hardware kit arrives?`,
      choices: [
        {
          t: 'Sources, part number, memory map, boot flow and the requirements table',
          ok: true,
          why: 'You do all of these from documents and the repository. Only flashing and exercising the host tools against a real board need the kit.',
        },
        {
          t: 'None of them, because nothing useful can be established without the board',
          why: 'Most of the early work is reading and recording, and that needs no hardware at all.',
        },
        {
          t: 'Only installing the toolchain and building the unmodified reference design',
          why: 'Toolchain setup is one item, but the map, the boot flow and the requirements are just as document-based.',
        },
        {
          t: 'All twelve, by simulating the board’s responses to the host tools',
          why: 'Flashing the real image and capturing real host-tool exchanges can’t be signed off from documents. Claiming otherwise would overstate what you did.',
        },
      ],
    },
    {
      kind: 'security',
      q: `Before reading the 2026 rules, a team infers from the firmware headers that "the PIN protects every command". The functional requirements then say Listen takes no PIN and serves one request from a neighbouring HSM. What should change in their requirements table?`,
      choices: [
        {
          t: 'Listen gets its own row: an unauthenticated entry point that faces another device',
          ok: true,
          why: 'This operation works without the user’s PIN and answers a peer that may be attacker-controlled. So something other than the PIN has to constrain it: the permission and authenticity requirements.',
        },
        {
          t: 'Nothing: Listen only answers other HSMs, and other HSMs are trusted by definition',
          why: 'In the attack phase the attacker may have modified or simulated the neighbour. The specification doesn’t make it trustworthy.',
        },
        {
          t: 'Listen should be given a PIN check in their design, to match their original inference',
          why: 'The functional requirement says Listen takes no PIN, so adding one breaks required behaviour. The protection has to come from somewhere else.',
        },
        {
          t: 'The inference stands, because reference headers outrank the functional requirements',
          why: 'The order of authority runs the other way. The specification defines the required behaviour, and the reference code is one implementation of it.',
        },
      ],
    },
  ],
};

export default [mspm0, compare, docs];
