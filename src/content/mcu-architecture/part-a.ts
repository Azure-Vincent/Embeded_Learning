// Microcontroller architecture, part A: what an MCU is, CPU execution, memory-mapped registers, memory types.
import type { Lesson } from '../../core/types.ts';

const R = String.raw;

export default [
  // ───────────────────────────────────────────────────────────────── 1
  {
    id: 'mcu-what-is-mcu',
    title: 'Microcontrollers, microprocessors, SoCs and modules',
    minutes: 30,
    summary:
      "What's inside the black rectangle, and why the answer decides how much board you have to design around it.",
    skills: ['mcu-sk-classify'],
    blocks: [
      `## What the four terms describe

Suppose you're choosing a part for a battery-powered door sensor, and the parts list offers an "ESP32-WROOM-32E", an
"MSPM0L2228" and a "Cortex-A53 applications processor". All three run code. But only some of them work when you
solder them down next to a battery and a reed switch. The others need a dozen supporting chips first.

How do you tell which is which? You can't read it from the name of the CPU. It depends on what else is in the
package, and that's what four common terms describe: **microcontroller (MCU)**, **microprocessor (MPU)**, **system
on chip (SoC)** and **module**. Each one names how much of a computer is integrated into one part.

The class decides what your board must add before the part can run code. That's why you need to know it before you
choose a part.`,

      `## The difference is what's integrated

Start with the piece all four have in common. A **CPU core** executes instructions. On its own it can do nothing
useful, because it needs four other things: somewhere to fetch instructions from, somewhere to keep variables, a
clock, and a way to touch the outside world.

The four classes differ in how many of those things come in the package, and so in what's left for you to add:

| Term | What is in the package | What you add on the board |
|---|---|---|
| **Microprocessor (MPU)** | CPU core(s), caches, usually an MMU. No program memory, little or no RAM | External RAM (DDR), external boot flash, several power rails with sequencing, a crystal. Usually runs Linux or another full OS |
| **Microcontroller (MCU)** | CPU, flash, SRAM, clock sources, reset circuit, GPIO, timers, serial interfaces, ADC, all on one die | Decoupling capacitors, maybe a crystal, a debug header |
| **System on chip (SoC)** | A loose word for "a CPU plus most of a system on one die". An MCU is a small SoC; the term is normally used when something large is integrated, such as a radio or a neural-network accelerator | Depends: the original ESP32 chip still needs external flash, a crystal and an antenna network |
| **Module** | A small PCB carrying an SoC plus the parts it cannot work without, under a metal shield, sold as one component | Power, and your own circuit |

Integration isn't only about the parts count. Four practical differences follow from it:

- **Where code lives.** An MCU executes from its own flash at a fixed address the moment reset is released. An MPU
  has more to do first: it runs a boot ROM that must find, load and often decompress code from external storage into
  RAM.
- **Memory protection.** MPUs have a **memory management unit (MMU)**, which gives each process its own virtual
  address space. Most MCUs have no MMU. Every pointer in your firmware is a physical address, so a wild pointer can
  write to any RAM or any peripheral. Some MCUs have a simpler *memory protection unit* (MPU, confusingly the same
  letters), which we cover in the Cortex-M lesson.
- **Timing.** An MCU has no OS paging and no deep caches, so its response to an event is predictable to within a few
  clock cycles. That predictability is why MCUs control motors and MPUs do not.
- **Power.** An MCU can sleep at microamps and wake in microseconds. An MPU with DDR RAM cannot.`,

      {
        t: 'widget',
        name: 'mcu-block-diagram',
        props: { platform: 'generic' },
        title: 'A generic microcontroller',
        caption:
          'Click each block. Before you read its explanation, say out loud what would stop working if that block were removed.',
      },

      {
        t: 'check',
        questions: [
          {
            q: 'A candidate part\'s feature list reads: "CPU with MMU and caches; boots from external flash into external DDR; several supply rails with sequencing". Your product must sleep at microamps and react to a pin within a few clock cycles. What does the list tell you?',
            kind: 'concept',
            choices: [
              {
                t: "It's an MPU, and both requirements point away from it",
                ok: true,
                why: 'An MMU, external DDR and booting from external storage are the marks of a microprocessor. DDR cannot be kept alive at microamps, and paging and caches make response times vary, so both requirements favour a part with memory on the die.',
              },
              {
                t: 'It is an MCU, because it has a CPU and boots from flash',
                why: 'Every class has a CPU and some flash somewhere. What decides the class is where the memory sits, and here both the flash and the RAM are outside the package.',
              },
              {
                t: 'It is a module, because the board supplies the memory',
                why: 'A module carries its supporting parts itself, under a shield. Here your board has to add them, which is the opposite situation.',
              },
              {
                t: "You can't tell the class without the CPU core's name",
                why: "The core's name says little about the class. What's integrated around the core decides it, and the list already tells you that.",
              },
            ],
          },
        ],
      },

      `## The three course platforms, sorted into those classes

Now let's place the three parts you'll use in this course. Each one lands in a different spot.

**ESP32-WROOM module.** This one has three layers, so take them one at a time. The ESP32 *chip* contains two Xtensa
LX6 CPU cores (the ESP32-S3 uses the newer LX7), RAM, a mask ROM, radio, and peripherals, but **no program flash**.

The WROOM *module* is a small PCB that supplies what the chip lacks: an SPI flash chip, a crystal (typically 40 MHz),
the RF matching network and a PCB antenna under a shield can. On the original ESP32, GPIO6 to 11 are normally wired
to that flash inside the module, which is why you must not use them.

So an ESP32-WROOM is a module, containing an SoC, which behaves like an MCU once the flash is attached. A development
board (DevKitC and similar) is a third layer on top: the module plus a USB-to-UART bridge, a regulator and buttons.

**MAX78000.** This is a single-die MCU. It has an Arm Cortex-M4 with FPU, 512 KB flash at \`0x1000_0000\` and 128 KB
SRAM at \`0x2000_0000\`, plus a second, RISC-V core and a convolutional neural-network accelerator. The MAX78000FTHR
board adds a debug adapter (a MAX32625PICO presenting as a DAPLink drive), LEDs and buttons.

**MSPM0L2228.** Also a single-die MCU: an Arm Cortex-M0+ running at up to 32 MHz from a 1.62 V to 3.6 V supply, with
256 KB flash at \`0x0000_0000\` (two 128 KB banks, 1 KB sectors), 32 KB SRAM, an LCD controller and security
peripherals (AES, TRNG, key store).

Its SRAM has a detail you'll meet again. It is one memory, but the datasheet maps it at three addresses with
different error checking: \`0x2000_0000\` (ECC-checked), \`0x2010_0000\` (parity-checked) and \`0x2020_0000\`
(unchecked). TI's linker file and the 2026 eCTF reference design use \`0x2020_0000\`, so that's the address you'll
see in this course's examples (datasheet SLASF94A, Features and Table 8-4).

Two boards carry this chip. TI's evaluation board is the LP-MSPM0L2228 LaunchPad, with an XDS110 debug probe on
board. The 2026 eCTF board is a different, custom board, the MSP-LITO-L2228: it is not sold, it needs an external
XDS110, and the 2026 rules describe the LaunchPad as "largely interchangeable" with it.`,

      {
        t: 'figure',
        caption:
          'The three layers of an ESP32 development board, and what each layer adds to the one inside it (contents as described in this lesson; boxes not to scale).',
        svg: `<svg viewBox="0 0 680 300" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <rect x="10" y="10" width="660" height="280" rx="8" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/>
  <text x="26" y="36" font-weight="600" fill="currentColor">Development board (DevKitC and similar)</text>
  <text x="26" y="58" fill="var(--muted)">adds: USB-to-UART bridge, regulator, buttons</text>
  <rect x="30" y="74" width="620" height="200" rx="6" fill="none" stroke="var(--copper)" stroke-width="1.5"/>
  <text x="46" y="98" font-weight="600" fill="currentColor">ESP32-WROOM module (under a shield can)</text>
  <text x="46" y="120" fill="var(--muted)">adds: SPI flash, crystal (typically 40 MHz), RF matching, PCB antenna</text>
  <rect x="50" y="136" width="240" height="124" rx="4" fill="none" stroke="var(--link)" stroke-width="1.5"/>
  <text x="66" y="160" font-weight="600" fill="currentColor">ESP32 chip (SoC)</text>
  <text x="66" y="182" fill="currentColor">2 Xtensa LX6 cores</text>
  <text x="66" y="202" fill="currentColor">RAM, mask ROM, radio</text>
  <text x="66" y="222" fill="currentColor">peripherals</text>
  <text x="66" y="246" fill="var(--bad)">no program flash</text>
  <rect x="420" y="146" width="210" height="46" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="525" y="174" text-anchor="middle" fill="currentColor">SPI flash (your code)</text>
  <rect x="420" y="208" width="210" height="46" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="525" y="236" text-anchor="middle" fill="currentColor">crystal, RF parts</text>
  <line x1="290" y1="169" x2="420" y2="169" stroke="currentColor" stroke-width="1.5"/>
  <text x="355" y="160" text-anchor="middle" fill="var(--muted)">GPIO6 to 11</text>
  <line x1="290" y1="231" x2="420" y2="231" stroke="currentColor" stroke-width="1.5"/>
</svg>`,
      },

      {
        t: 'widget',
        name: 'mcu-block-diagram',
        props: { platform: 'esp32' },
        title: 'ESP32',
        caption: 'Find the flash. Is it inside the chip boundary or outside it?',
      },
      {
        t: 'widget',
        name: 'mcu-block-diagram',
        props: { platform: 'max78000' },
        title: 'MAX78000',
        caption: 'Notice that two different CPU architectures share one bus and one set of peripherals.',
      },
      { t: 'widget', name: 'mcu-block-diagram', props: { platform: 'mspm0l2228' }, title: 'MSPM0L2228' },

      {
        t: 'check',
        questions: [
          {
            q: "You plug an ESP32 DevKitC into your computer's USB port and no serial port appears. Which layer holds the part you should suspect first?",
            kind: 'arch',
            choices: [
              {
                t: 'The dev board, which adds the USB-to-UART bridge',
                ok: true,
                why: 'The USB-to-UART bridge is one of the parts the development board adds on top of the module. If no serial port appears, that path is the first thing to check.',
              },
              {
                t: 'The module, whose SPI flash provides the port',
                why: 'The flash inside the module holds code. It plays no part in making a serial port appear on your computer.',
              },
              {
                t: 'The ESP32 chip, whose mask ROM presents itself as USB',
                why: 'The ROM prints its boot messages on UART0, and a UART is not USB. Something has to translate between the two, and the lesson places that part outside both the chip and the module.',
              },
            ],
          },
          {
            q: 'You design your own board around a bare MSPM0L2228, and its flash has already been programmed. What is the least your board must add for that code to run?',
            kind: 'circuit',
            choices: [
              {
                t: 'Decoupling capacitors on the supply',
                ok: true,
                why: 'Flash, SRAM, clock sources and the reset circuit are all on the die, so the chip plus its decoupling capacitors is the minimum system. You would still fit a debug header so you can reprogram it.',
              },
              {
                t: 'An external SPI flash chip and a crystal',
                why: 'That is what the original ESP32 chip lacks. A single-die MCU with 256 KB of internal flash and its own clock sources needs neither to start.',
              },
              {
                t: 'External DDR RAM and sequenced power rails',
                why: 'Those are the needs of a microprocessor, which keeps its working memory off the die. This part has 32 KB of SRAM inside.',
              },
            ],
          },
        ],
      },

      `## Worked example: reading a part's first page

A datasheet's first page is a list of features, and it tells you the class of the part if you read it in an
organised way. Train yourself to sort every line into five bins:

1. **Core**: architecture, maximum clock, FPU/MPU present?
2. **Memory**: flash size, RAM size, any ROM, any one-time-programmable memory.
3. **Clocks and power**: internal oscillators, crystal pins, supply range, sleep currents.
4. **Peripherals**: counts of UART/I2C/SPI/timers/ADC channels, anything unusual.
5. **Debug and boot**: SWD or JTAG, ROM bootloader interfaces.

Let's try it on the MSPM0L2228. The device header in TI's SDK already tells you most of it: Cortex-M0+, MPU present,
2 interrupt priority bits, five UARTs, three I2C, two SPI, one ADC, an LCD controller, AES, TRNG and a key store.

Two things are missing from the header: the maximum CPU frequency and the ADC resolution. Those are on the
datasheet's first page (SLASF94A, Features): "frequency up to 32MHz" and a 12-bit, 1.68 Msps ADC. Open the page and
find both lines yourself. The point to take away is that a header tells you what exists, and the datasheet tells you
its limits.`,

      {
        t: 'worked',
        title: 'Sorting a feature list before the first power-up',
        problem: `A colleague hands you the first page of a datasheet for an unnamed part. The figures are made up for practice. The lines are:

- Arm Cortex-M0+, up to 48 MHz
- Supply 1.8 V to 3.6 V
- 64 KB flash, 8 KB SRAM
- Internal 24 MHz oscillator; optional 32 kHz crystal pins
- 2 UART, 1 I2C, 1 SPI, 12-bit ADC
- SWD debug; ROM bootloader over UART

Your bench supply is still set to 5 V from the last project. Decide the class of the part, what your board must add, and what to do before you apply power.`,
        steps: [
          {
            ask: 'Which of the five bins does each line belong in?',
            md: `**Core**: Cortex-M0+, 48 MHz. **Memory**: 64 KB flash, 8 KB SRAM. **Clocks and power**: the internal 24 MHz oscillator, the optional 32 kHz crystal pins, and the 1.8 V to 3.6 V supply. **Peripherals**: 2 UART, 1 I2C, 1 SPI, a 12-bit ADC. **Debug and boot**: SWD and a ROM bootloader over UART.`,
          },
          {
            ask: 'Which class is it, and what does that leave for the board?',
            md: 'Program memory, RAM and a clock source are all in the package, and nothing mentions external memory. That makes it an **MCU**. The board needs decoupling capacitors and an SWD header; the 32 kHz crystal is optional, so you add it only if you need it.',
          },
          {
            ask: 'What does the supply line tell you about your bench supply?',
            md: 'The part runs from 1.8 V to 3.6 V. Your supply is at 5 V, which is outside that range. Set it to a value inside the range, such as 3.3 V, and set a low current limit, all before the board is connected.',
          },
          {
            ask: 'What do you still need that the first page does not give you?',
            md: 'The limits for each pin: the absolute maximum ratings and the voltage each pin tolerates. They are in the electrical characteristics section further on. The first page tells you what exists, and only the later sections tell you what you can safely connect to it.',
          },
        ],
        takeaway:
          'The five bins tell you the class in a minute, and the class tells you what the board must add. Before power-up, the one line you always check is the supply range, and you set the supply to match it before you connect anything.',
      },

      {
        t: 'predict',
        q: 'A design uses the bare ESP32 chip (not a module) and the designer forgets to fit the external SPI flash. Power is applied. What does the chip do?',
        choices: [
          {
            t: 'Nothing at all: with no flash chip answering, the CPU is held in reset and no code of any kind runs',
            why: 'The CPU does leave reset, with or without a flash chip. Think about which memory is inside the chip and already contains code.',
          },
          {
            t: 'The mask ROM runs, finds no valid bootloader, and reports that on the UART',
            ok: true,
            why: "The ROM is on the die, so the first-stage code always runs. What fails is the next step, loading from external flash. That's why a serial terminal on UART0 is the first diagnostic tool you reach for.",
          },
          {
            t: 'It runs the application from a small internal flash, but at reduced speed because the cache is unused',
            why: 'The original ESP32 has no internal program flash to fall back on. Check where the widget draws the flash block.',
          },
        ],
        reveal:
          'The boot ROM is part of the silicon. It always runs, and it prints a reset reason and boot mode on UART0. Everything after that depends on external parts being present and correctly wired. You can turn this into a general rule for diagnosing a dead board: find the earliest stage that is guaranteed to work, and look for its output.',
      },

      {
        t: 'callout',
        kind: 'mistake',
        title: 'Treating a module pin list as the chip pin list',
        md: "A module doesn't bring out every chip pin. And some of the pins it does bring out are already used inside the module (flash, PSRAM, strapping resistors). Always design from the **module** datasheet, then cross-check the chip datasheet for electrical limits.",
      },

      {
        t: 'callout',
        kind: 'safe',
        title: 'Powering a new board for the first time',
        md: `Check the part's supply range before anything else (for the MSPM0L2228 it is 1.62 V to 3.6 V). Set your bench supply's voltage and a low current limit with the board disconnected, then connect it, so a wiring fault draws a small current instead of heating a part.

Leave alone the pins a module already uses: on an original ESP32-WROOM, driving GPIO6 to 11 interferes with the flash the chip runs its code from. And if a new board does nothing, look first for the output of the earliest stage that always runs (the ESP32 boot ROM prints on UART0) before you start changing the wiring.`,
      },

      {
        t: 'callout',
        kind: 'decision',
        title: 'Module or bare chip?',
        md: "For anything with a radio, use a module unless you're building tens of thousands. The module vendor has already done the RF layout and holds the regulatory certification for it. A bare-chip design repeats that work and pays its cost again. For a wired MCU such as the MSPM0L2228 there is no module to choose: the chip plus decoupling capacitors *is* the minimum system.",
      },

      {
        t: 'exercise',
        prompt: `A product needs: a 5-year life on a coin cell, wake on a pin change within 1 ms, an I2C temperature sensor, and no radio. Which class of part do you choose (MPU, MCU, or radio SoC module), and what is the single strongest reason? Answer with the class.`,
        hints: [
          'Look at the four requirements. Which one would be hardest to meet for a part that needs external DDR RAM?',
          'Turn "five years on a coin cell" into a number. Capacity in mAh divided by hours of life gives you the average current the product is allowed to draw.',
          'A coin cell of about 200 mAh spread over 5 × 8760 h allows roughly 4.6 µA on average. Which class of part can keep its state while drawing that little?',
        ],
        answer: {
          type: 'text',
          accept: ['\\bmcu\\b', 'micro\\s*controller'],
          nudge: 'Think about sleep current and wake time.',
        },
        solution: `An **MCU**. The requirement that decides it is average current. A coin cell of roughly 200 mAh over five years allows only about 4 to 5 µA on average. Only an MCU can keep its RAM alive in a deep-sleep mode at that level and still wake on a pin in well under a millisecond. An MPU can't hold DDR RAM at microamps, and a radio module adds cost and leakage for a feature the product doesn't need.`,
      },

      `## Going further: two cores, one UART

The MAX78000 has two CPU cores of *different* architectures. Using only what you know so far, list three things the
two cores must agree on before both can use the same UART safely.

Suggested answer: who enables the peripheral's clock, who owns each interrupt, and how they take turns writing the
registers. The chip provides inter-core semaphores for the last one. You'll meet all three ideas later in this
section.`,
    ],
    quiz: [
      {
        q: 'Which statement best separates a microcontroller from a microprocessor?',
        kind: 'concept',
        choices: [
          {
            t: "A microcontroller has program memory, RAM and peripherals on the CPU's die",
            ok: true,
            why: 'Integration is what defines an MCU. Because the memory is on the die, code runs from internal memory with almost no external parts.',
          },
          {
            t: 'A microcontroller has a slower CPU, limited to a few tens of megahertz',
            why: "Speed doesn't separate them, because the ranges overlap: some MCUs run at hundreds of MHz. The distinction is about what else is in the package.",
          },
          {
            t: 'A microcontroller is always 8-bit',
            why: "All three course platforms are 32-bit MCUs, so word size can't be what defines the category.",
          },
          {
            t: 'A microprocessor cannot run without an operating system',
            why: "An MPU can run bare-metal code. It's awkward to do, because the code and RAM are external, but nothing forces an operating system on it.",
          },
        ],
      },
      {
        q: 'On an ESP32-WROOM module, where is the application code stored?',
        kind: 'arch',
        choices: [
          {
            t: 'In an SPI flash chip in the module, outside the ESP32 die',
            ok: true,
            why: 'The flash is one of the parts the module adds. The chip reaches it over SPI and maps it into its address space through a cache.',
          },
          {
            t: 'In flash memory on the ESP32 die itself, which is why the chip is called an SoC',
            why: 'The original ESP32 die has ROM and RAM but no program flash. Look again at what the module adds.',
          },
          {
            t: 'In the mask ROM, which the flashing tool rewrites over the serial port',
            why: "Mask ROM is fixed when the chip is manufactured, so no tool can rewrite it. It holds the first-stage boot code, and your application isn't in it.",
          },
        ],
      },
      {
        q: 'A firmware bug writes through a wild pointer on a typical MCU with no MMU and no MPU configured. What limits the damage?',
        kind: 'security',
        choices: [
          {
            t: 'Nothing in hardware: any writable RAM or peripheral register can be hit',
            ok: true,
            why: 'Every address is a physical address, and all code runs with full access unless a protection unit has been configured. Here none has.',
          },
          {
            t: 'The operating system notices the invalid access and kills the offending task',
            why: 'An operating system can only catch a bad access if hardware enforces isolation for it, and that hardware is what this MCU is missing.',
          },
          {
            t: 'The write is ignored, because pointers hold virtual addresses that must be mapped first',
            why: "An MCU like this one doesn't translate addresses at all. The value in the pointer is the physical address.",
          },
        ],
      },
      {
        q: 'You need GPIO6 on an original ESP32-WROOM-32 module for a button. What should you check first?',
        kind: 'circuit',
        choices: [
          {
            t: 'Whether the module already uses that pin for its SPI flash',
            ok: true,
            why: 'GPIO6 to 11 are usually connected to the module flash. The chip fetches its code through those pins, so driving them breaks code execution.',
          },
          {
            t: 'Whether the pin tolerates 5 V, since buttons are usually wired to the 5 V rail',
            why: "Voltage tolerance matters for any pin you use, but it isn't what makes this particular pin a problem.",
          },
          {
            t: 'Whether the button needs a debouncing capacitor before it can be read reliably',
            why: "Debouncing comes later. It doesn't tell you whether the pin is available to you at all.",
          },
        ],
      },
      {
        q: 'Why can an MCU respond to an input with more predictable timing than a Linux-class MPU?',
        kind: 'concept',
        choices: [
          {
            t: 'No virtual memory, little or no cache, and no general-purpose scheduler in the path',
            ok: true,
            why: 'Each of those layers adds a delay that varies from one event to the next. An MCU has few of them or none.',
          },
          {
            t: 'MCUs are built with faster transistors, so instructions take a fixed time',
            why: 'MCUs are usually built on older, slower processes. Their predictability comes from being simple, and raw speed has little to do with it.',
          },
          {
            t: 'MCUs do not use interrupts, so nothing can delay the handling code',
            why: "MCUs rely heavily on interrupts. That's how they respond quickly in the first place.",
          },
        ],
      },
      {
        q: 'Which line from a feature list tells you the *board* must supply something essential?',
        kind: 'arch',
        choices: [
          {
            t: '"Supports up to 16 MB of external SPI flash"',
            ok: true,
            why: 'The word to notice is "external". It means program storage isn\'t on the die, so the board or module has to carry it.',
          },
          {
            t: '"256 KB flash, 32 KB SRAM, both available from reset"',
            why: 'Both of these memories are on the chip, so it needs nothing extra to run code.',
          },
          {
            t: '"Internal 32 MHz oscillator, no external components needed"',
            why: 'An internal oscillator takes a requirement away from the board. It adds nothing you have to supply.',
          },
        ],
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 2
  {
    id: 'mcu-cpu-execution',
    title: 'How a CPU executes instructions',
    minutes: 40,
    summary:
      'We follow the fetch, decode, execute loop that runs underneath every line of C, and see why a load/store machine makes register access look the way it does.',
    skills: ['mcu-sk-trace-exec'],
    blocks: [
      `## Why one C statement takes several steps

Halt a program in a debugger and you're shown something like this: a value such as \`pc = 0x0800_0124\`, eight
registers full of hex, and one line of assembly. To read that screen you need a model of what the processor does on
each step.

Here is the first surprise that model explains. Single-step past the C line \`count += 1;\` on a global, and it
takes three steps. An interrupt that fires partway through that line sees the old value of \`count\`.

The reason is that a CPU runs a program as a sequence of machine instructions, and one line of C usually compiles to
several of them. What the processor does for each instruction is called the **fetch, decode, execute cycle**. You
need it both to read the debugger and to reason about interrupts.`,

      `## The cycle the CPU repeats

A CPU is a state machine that repeats the same few steps forever:

1. **Fetch**: read the instruction at the address held in the **program counter (PC)**.
2. **Decode**: work out which operation it encodes and which registers or constants it uses.
3. **Execute**: do it in the arithmetic/logic unit, or compute a memory address.
4. **Memory / write-back**: read or write memory if needed, store the result in a register, update the flags.
5. PC moves to the next instruction, unless the instruction was a branch that changed it.

The state the cycle works on is small. These are the things you see in the debugger:

- **General-purpose registers**: a handful of word-sized storage cells inside the CPU. Reading or writing one takes
  no bus cycle.
- **PC**: the address of the next instruction.
- **Stack pointer (SP)**: the address of the top of the stack.
- **Status flags**: N (negative), Z (zero), C (carry), V (overflow) on Arm. Arithmetic sets them, and conditional
  branches read them.

### Load/store architecture: why the increment takes three steps

Arm Cortex-M and RISC-V are **load/store** (RISC) machines, which means arithmetic works only on registers. Exactly
two kinds of instruction touch memory: a *load* (memory → register) and a *store* (register → memory).

There is no "add 1 to this memory location" instruction. So to do \`count += 1\` on a global, the CPU has to bring
the value in, change it, and send it back:

\`\`\`
load   r0 ← [address of count]
add    r0 ← r0 + 1
store  [address of count] ← r0
\`\`\`

Those are the three steps you saw in the debugger. Now look at the gap between the load and the store. During it,
the only up-to-date copy of the value is in \`r0\`, and memory still holds the old one. An interrupt that arrives
there sees stale memory.

Keep this picture in mind. It explains \`volatile\`, read-modify-write races on registers, and every lost-update bug
in the RTOS section.

### Pipelines, briefly

The numbered list above suggests the CPU finishes one instruction before it starts the next. Real cores overlap the
stages: while one instruction executes, the next is being decoded and a third is being fetched. That overlap is
called a **pipeline**. The Cortex-M0+ has a two-stage pipeline, and the Cortex-M4 has three stages.

The consequences you can see are small, and there are two of them. A taken branch discards the instructions already
fetched behind it, which loses a cycle or two. And on Arm, reading PC in an instruction returns the address of the
current instruction plus 4.

You don't need to reason about the pipeline to write firmware. You need it only to explain odd PC values and why
branches cost more than straight-line code.`,

      {
        t: 'figure',
        caption:
          "An interrupt handler that runs count += 10 in the gap between the load and the store of main's count += 1. Main stores its stale copy and the handler's update is lost (illustrative values, starting from 5).",
        svg: `<svg viewBox="0 0 680 260" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <text x="16" y="52" fill="currentColor" font-weight="600">main</text>
  <text x="16" y="102" fill="currentColor" font-weight="600">handler</text>
  <text x="16" y="152" fill="currentColor">r0 (main)</text>
  <text x="16" y="202" fill="currentColor">count in RAM</text>
  <rect x="266" y="22" width="272" height="200" fill="var(--mask-soft)" stroke="var(--warn)" stroke-dasharray="4 3"/>
  <text x="402" y="246" text-anchor="middle" fill="var(--warn)">gap between load and store</text>
  <rect x="145" y="32" width="110" height="30" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="200" y="52" text-anchor="middle" fill="currentColor">load r0</text>
  <rect x="280" y="32" width="110" height="30" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="335" y="52" text-anchor="middle" fill="currentColor">r0 = r0 + 1</text>
  <rect x="415" y="82" width="110" height="30" rx="4" fill="var(--surface)" stroke="var(--sig2)"/>
  <text x="470" y="102" text-anchor="middle" fill="currentColor">count += 10</text>
  <rect x="550" y="32" width="110" height="30" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="605" y="52" text-anchor="middle" fill="currentColor">store r0</text>
  <line x1="140" y1="126" x2="670" y2="126" stroke="var(--line)"/>
  <text x="200" y="152" text-anchor="middle" fill="currentColor">5</text>
  <text x="335" y="152" text-anchor="middle" fill="currentColor">6</text>
  <text x="470" y="152" text-anchor="middle" fill="currentColor">6</text>
  <text x="605" y="152" text-anchor="middle" fill="currentColor">6</text>
  <line x1="140" y1="176" x2="670" y2="176" stroke="var(--line)"/>
  <text x="200" y="202" text-anchor="middle" fill="currentColor">5</text>
  <text x="335" y="202" text-anchor="middle" fill="currentColor">5</text>
  <text x="470" y="202" text-anchor="middle" fill="var(--sig2)">15</text>
  <text x="605" y="202" text-anchor="middle" fill="var(--bad)">6, not 16</text>
</svg>`,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'On a Cortex-M4, an instruction at address `0x0800_0200` reads PC as an operand. What value does it get?',
            kind: 'arch',
            choices: [
              {
                t: '`0x0800_0204`',
                ok: true,
                why: 'On Arm, reading PC returns the address of the current instruction plus 4. The pipeline has already fetched ahead, and the value you see reflects that.',
              },
              {
                t: '`0x0800_0200`',
                why: 'That is the address of the instruction itself. Because the core fetches ahead of what it executes, the value an instruction sees is further on.',
              },
              {
                t: '`0x0800_0202`',
                why: "That would be the next 16-bit instruction. The rule is a fixed offset from the current instruction, and it doesn't depend on that instruction's size.",
              },
              {
                t: '`0x0800_0208`',
                why: 'That counts two steps of 4 bytes. The offset is a single step of 4 from the current instruction.',
              },
            ],
          },
        ],
      },

      {
        t: 'widget',
        name: 'cpu-stepper',
        props: { program: 'blink' },
        title: 'Step a program that drives an LED port',
        caption:
          'Step until the LED changes. Then work out which single instruction changed it, and what kind of instruction that was.',
      },

      `## What the compiler really emits

The three-line version above was a sketch. Compile \`count += 1;\` for a Cortex-M0+ with optimisation and you get
something of this shape. It has one extra instruction at the start, and the notes under the code explain why.`,

      {
        t: 'code',
        lang: 'asm',
        status: 'reviewed',
        caption:
          'Typical Thumb code for incrementing a global (the choice of registers and the literal layout vary by compiler)',
        code: R`    ldr   r3, .L_count_addr   @ r3 = address of count (a constant stored near the code)
    ldr   r2, [r3]            @ r2 = value at that address        (LOAD)
    adds  r2, r2, #1          @ r2 = r2 + 1, flags updated
    str   r2, [r3]            @ memory at that address = r2       (STORE)
    ...
.L_count_addr:
    .word count               @ the linker fills in the 32-bit address`,
        explain: [
          {
            lines: '1',
            md: "This is the extra instruction. A 16-bit Thumb instruction can't hold a 32-bit address, so the compiler places the address in a *literal pool* near the function and loads it PC-relative.",
          },
          {
            lines: '2',
            md: 'This is the load, and it is a bus read. If `count` were a peripheral register, this read is what the peripheral would see.',
          },
          {
            lines: '3',
            md: "Pure register arithmetic. There's no bus activity, so nothing outside the CPU can observe this step.",
          },
          {
            lines: '4',
            md: 'This is the store, and it is a bus write. Only now does memory, or a peripheral, change.',
          },
        ],
      },

      {
        t: 'check',
        questions: [
          {
            q: '`count` holds 41 before the statement runs. You stop at a breakpoint right after `adds r2, r2, #1` has executed and look at `count` in a memory window. What does the window show?',
            kind: 'code',
            choices: [
              {
                t: '41',
                ok: true,
                why: 'The add changed r2 only. Memory changes at the store, and the store has not executed yet.',
              },
              {
                t: '42',
                why: 'That value exists, but only in r2. The instruction that copies it to memory comes after the breakpoint.',
              },
              {
                t: 'The address of `count`',
                why: 'The address is in r3, loaded from the literal pool. A memory window shows what is stored at an address, and that is still the old value.',
              },
            ],
          },
        ],
      },

      {
        t: 'widget',
        name: 'cpu-stepper',
        props: { program: 'sum' },
        title: 'A loop with a conditional branch',
        caption: 'Watch the Z flag as you step. Which instruction sets it, and which instruction reads it?',
      },

      {
        t: 'predict',
        q: 'In the "sum" program, the loop ends with a compare followed by a branch-if-not-equal. Just before the final pass through the compare, what decides whether the branch is taken?',
        choices: [
          {
            t: 'The branch instruction itself re-reads the two registers and compares them again',
            why: 'A branch instruction has no operands to compare. Think about what the compare left behind for it.',
          },
          {
            t: 'The Z flag, left behind by the compare instruction',
            ok: true,
            why: 'A compare is a subtract that throws its result away and only updates the flags. The conditional branch then looks at the flags and nothing else.',
          },
          {
            t: 'The value in the program counter, which the compare advanced by an extra step',
            why: 'PC tells you where execution is. It carries no record of how a comparison came out.',
          },
        ],
        reveal:
          'A decision always takes two steps: one instruction that sets the flags, then one instruction that tests them. If anything between the two changes the flags (on Arm, most arithmetic with an `s` suffix), the branch tests the wrong thing. Compilers get this right. Hand-written assembly and fault-injection attacks both exploit the gap.',
      },

      `## How a function call finds its way back

A branch changes PC and forgets where it came from. A call can't do that, because it has to come back. So a call must
remember the address to return to.

On Arm, \`bl target\` ("branch with link") does this in one instruction. It copies the address of the next
instruction into the **link register (LR)** and loads PC with the target. Returning is then "load PC from LR".

What if the function calls another function? The second \`bl\` would overwrite LR. So a function that makes calls
first pushes LR onto the stack, and at the end it pops that value back into PC. RISC-V does the same thing with the
\`ra\` register and \`jal\`/\`ret\`.`,

      {
        t: 'widget',
        name: 'cpu-stepper',
        props: { program: 'call' },
        title: 'Call and return',
        caption:
          'Step through the call. Before you step the return, write down the value that was saved as the return address.',
      },

      {
        t: 'check',
        questions: [
          {
            q: '`main` calls `g` with `bl`, and `g` calls `f` with `bl`. `f` calls nothing. Of `f` and `g`, which must save LR on the stack before it can return correctly?',
            kind: 'arch',
            choices: [
              {
                t: 'Only `g`',
                ok: true,
                why: "g's own call to f overwrites LR, so g has to save its return address before that call. f makes no call, so LR still holds its return address when it returns.",
              },
              {
                t: 'Only `f`',
                why: 'f is the one function where LR survives untouched, because nothing inside it executes a bl. Look at which function runs a bl after it was entered.',
              },
              {
                t: 'Both of them',
                why: 'A function may push LR even when it does not need to, but f has no instruction that overwrites LR, so its return works either way.',
              },
              {
                t: 'Neither of them',
                why: 'bl writes LR and nothing else. Nothing saves the old value automatically, so a function that makes a call loses its own return address unless it saves it.',
              },
            ],
          },
        ],
      },

      {
        t: 'worked',
        title: 'Tracing LR and the stack through two nested calls',
        problem: `\`main\` calls \`a\` with \`bl\`, and \`a\` calls \`b\` with \`bl\`. \`b\` calls nothing. Name the two return points by label, since the real addresses depend on the build: \`ret_main\` is the instruction after main's \`bl a\`, and \`ret_a\` is the instruction after a's \`bl b\`.

Track LR, the top of the stack and PC from the first call until \`main\` is running again.`,
        steps: [
          {
            ask: "What does main's `bl a` change?",
            md: 'LR = `ret_main` and PC = `a`. The stack is not touched.',
          },
          {
            ask: 'What must `a` do before it calls `b`, and what does its call change?',
            md: 'Its `bl b` is about to overwrite LR, so `a` first pushes LR: the top of the stack now holds `ret_main`. Then `bl b` sets LR = `ret_a` and PC = `b`.',
          },
          {
            ask: 'How does `b` get back to `a`?',
            md: '`b` made no call, so LR still holds `ret_a`. It loads PC from LR, and execution continues in `a` at `ret_a`. The stack still holds `ret_main`.',
          },
          {
            ask: 'LR now holds `ret_a`. How does `a` get back to `main`?',
            md: 'LR is no use to `a` any more. `a` pops the saved value into PC, so PC = `ret_main`, and the stack is back where it was before the first call.',
          },
          {
            md: 'Notice where `ret_main` spent the time while `b` ran: on the stack, as ordinary data, next to any local variables of `a`. If `a` wrote past the end of a local array, the pop would load whatever was written there. That is the link to the stack-smashing defences in the security section.',
          },
        ],
        takeaway:
          'A function that makes a call saves LR first and restores it into PC at the end; a function that makes no call can return straight from LR. When a debugger shows a strange return, look at what was on the stack where the saved LR should be.',
      },

      {
        t: 'callout',
        kind: 'mistake',
        title: 'Believing one C statement is one indivisible step',
        md: 'An operation is **atomic** if nothing can interrupt it partway. On a load/store machine, no C statement that touches memory is atomic unless the hardware gives you a special instruction or you disable interrupts around it. `flags |= 4;` is a load, an OR and a store. Treat every read-modify-write as three separate events.',
      },

      {
        t: 'callout',
        kind: 'safe',
        title: 'Single-stepping code that drives hardware',
        md: 'Stepping is harmless in the simulator. On a real board, a halted CPU stops running its control code, but the pins it last set stay where they were, and peripherals do not necessarily stop with it. If the board drives a motor, a heater or a relay, a breakpoint can leave it switched on for as long as you sit at the prompt. Before you step through code that drives hardware, disconnect the load or use a development board with only LEDs attached, and know how you will release the halt (resume or reset) before you set the breakpoint.',
      },

      {
        t: 'callout',
        kind: 'security',
        title: 'Why this matters to an attacker',
        md: 'The return address is ordinary data. It sits in LR for a moment, then on the stack next to local arrays. Overwrite it and "return" becomes "jump where I say". The stack-smashing material in the security section depends on the same call sequence you stepped through a moment ago.',
      },

      {
        t: 'exercise',
        prompt: `A load/store CPU executes the following. Memory word at address \`0x2000_0010\` initially holds 7.

\`\`\`
1: load  r1 ← [0x2000_0010]
2: add   r1 ← r1 + r1
3: load  r2 ← [0x2000_0010]
4: add   r1 ← r1 + r2
5: store [0x2000_0010] ← r1
\`\`\`

An interrupt handler runs between instructions 2 and 3 and stores the value 1 to \`0x2000_0010\`. The handler
preserves all registers. What value does memory hold after instruction 5?`,
        hints: [
          'Sort the five instructions into two kinds: the ones that read memory, and the ones that only use registers. A handler that writes memory can only affect the first kind.',
          'Make a table with columns for r1, r2 and memory, and one row per instruction. Then insert a row for the handler between instructions 2 and 3.',
          "After instruction 2, r1 = 14. That value lives only in the register, so the handler can't touch it. Instruction 3 reads memory again: what does memory hold at that moment?",
        ],
        answer: { type: 'number', value: 15 },
        solution: `Let's follow the values. Instruction 1 loads 7, and instruction 2 doubles it, so after 2 we have \`r1 = 14\`. Now the handler runs and writes 1 to memory. Instruction 3 reads memory again and loads \`r2 = 1\`. Instruction 4 adds them: \`r1 = 15\`. Instruction 5 stores **15**.

Without the interrupt the answer would be 21. The program used two different values of the "same" variable in one calculation.`,
      },

      `## Going further: a flag and its data

Take the statement \`if (sensor_ready) { value = sensor_data; }\`, where both variables are written by an interrupt
handler. Using only the load/store model, describe a sequence in which \`value\` receives data belonging to the
*next* reading and not the one that set \`sensor_ready\`.

Answer: the handler runs between the load of \`sensor_ready\` and the load of \`sensor_data\`. The fix is to take
both under one protected section, and that is the subject of the RTOS section.`,
    ],
    quiz: [
      {
        q: 'What does the program counter hold?',
        kind: 'arch',
        choices: [
          {
            t: 'The address of the next instruction to fetch',
            ok: true,
            why: 'The fetch step reads from the address in PC, and every branch works by changing that address.',
          },
          {
            t: 'The number of instructions executed so far',
            why: "PC can't be a count, because a loop revisits the same PC values many times. Ask what the fetch step needs it for.",
          },
          {
            t: 'The result of the most recent arithmetic operation',
            why: 'Results go to the general-purpose registers, and the flags summarise them. PC has a different job.',
          },
        ],
      },
      {
        q: 'On a load/store architecture, how many memory accesses does `x = y + z;` need if all three are globals (ignore fetching the instructions)?',
        kind: 'code',
        choices: [
          {
            t: 'Three: two loads and one store',
            ok: true,
            why: 'Each of the two source operands is loaded into a register, the add uses registers only, and then the result is stored.',
          },
          {
            t: 'One: the add instruction reads and writes memory directly',
            why: 'That describes an instruction set with memory operands. On this kind of machine, arithmetic can only use registers.',
          },
          {
            t: 'None: globals live in registers',
            why: 'A program has far more globals than the CPU has registers. Globals live in RAM and are loaded when they are needed.',
          },
        ],
      },
      {
        q: 'A function is entered with `bl`. It then calls a second function without first saving LR. What happens when the first function returns?',
        kind: 'arch',
        choices: [
          {
            t: 'It jumps back to just after its own call to the second function',
            ok: true,
            why: 'The inner bl overwrote LR with a return address inside the first function. So when the first function returns, it goes back into itself.',
          },
          {
            t: 'It returns correctly, because `bl` saves the old LR on the stack automatically',
            why: 'bl only writes LR. Nothing saves the previous contents unless the code pushes them itself.',
          },
          {
            t: 'The CPU raises a fault at the second `bl`, because LR is already in use',
            why: 'Overwriting LR is legal. The processor has no way to know that the old value still mattered.',
          },
        ],
      },
      {
        q: 'Why does a taken branch cost more cycles than a not-taken one on a pipelined core?',
        kind: 'concept',
        choices: [
          {
            t: 'Instructions already fetched behind the branch are discarded',
            ok: true,
            why: 'The pipeline had been fetching in sequence, on the assumption that execution would carry straight on. When PC changes, that work is useless.',
          },
          {
            t: 'The branch target must be loaded from flash, which is slower than the RAM used for straight-line code',
            why: "All the instructions are fetched from the same memory, so the target isn't slower to read. Think about what the pipeline had already done before the branch was taken.",
          },
          {
            t: 'The flags must be recomputed for the instruction at the target',
            why: 'The flags were already set by an earlier instruction. The branch only reads them.',
          },
        ],
      },
      {
        q: 'You single-step `status |= 0x10;` on a global and an interrupt that also modifies `status` fires after the load. What is the likely result?',
        kind: 'code',
        choices: [
          {
            t: "The handler's change is overwritten when main stores its stale copy",
            ok: true,
            why: 'Main loaded the value before the handler ran. Its store writes that old value OR 0x10, which throws away whatever the handler wrote in between.',
          },
          {
            t: 'Both changes are kept, because OR is commutative',
            why: 'Commutativity would help only if both operations used the current value. One of them is working from an old copy.',
          },
          {
            t: 'The CPU detects the conflict and retries the statement',
            why: 'A plain load and a plain store carry no conflict detection, so the CPU never notices that anything happened in between.',
          },
        ],
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 3
  {
    id: 'mcu-mmio',
    title: 'Registers and memory-mapped I/O',
    minutes: 50,
    summary:
      "A peripheral register is an address. You'll learn to find it in a datasheet and write to it safely, and you'll see why the compiler has to be told it is special.",
    skills: ['mcu-sk-register', 'mcu-sk-bitops'],
    blocks: [
      `## What a peripheral register is

When you call a vendor function such as \`gpio_set_level(5, 1)\` to turn an LED on, what does it do in the end? It
performs one store instruction, of one value, to one address. Every driver call ends that way, in loads and stores
to particular addresses.

Each of those addresses is a **peripheral register**: a location at a fixed address through which software controls
or observes hardware.

Usually the vendor library hides this from you. But some code can't link the vendor library. A 200-byte bootloader
stub is one example. That code has to perform the store itself, so you have to find the address and the value in the
datasheet or the register headers. In this lesson you'll learn how to find them and how to write a register safely.`,

      `## Peripherals live in the address space

In the last lesson you saw that the CPU has one way to move data: load and store to an address. Hardware designers
use that. They attach the peripherals to the same bus as memory and give each control or status **register** an
address.

A store to one of those addresses doesn't put a value in RAM. It drives flip-flops that switch a pin, start a
conversion or set a baud rate. A load from it reads the live state of the hardware. This arrangement is called
**memory-mapped I/O (MMIO)**.

Because there's hardware behind the address, a register doesn't behave like ordinary memory. Four differences
matter:

- **A read can have side effects.** Reading a UART data register removes a byte from its FIFO. Reading some status
  registers clears them.
- **A write may not read back.** Write-only registers return zero or garbage. Self-clearing "start" bits read as 0.
- **The value can change by itself.** A status flag is set by hardware, and your code has no part in that.
- **Bits have access types.** A register table marks each field with one of these:

| Marking | Meaning | How to write it safely |
|---|---|---|
| **RW** | Read/write, reads back what was written | read-modify-write |
| **RO** | Read-only; writes ignored | do not rely on writes |
| **WO** | Write-only; reads undefined or 0 | plain write, keep a shadow copy if you need the value |
| **W1C** | Write 1 to clear; writing 0 does nothing | write a mask with only the flags you handled. **Never** use an OR-assignment |
| **W1S / W1T** | Write 1 to set / toggle | plain write of a mask |
| **Reserved** | Not implemented or for the vendor's use | preserve the read value, or write the documented reset value. Never assume 0 |`,

      {
        t: 'check',
        questions: [
          {
            q: 'A configuration register is marked WO. Later you must change one bit in it and keep every other bit as it was. What does your driver need?',
            kind: 'arch',
            choices: [
              {
                t: 'A shadow copy of the last value it wrote',
                ok: true,
                why: 'The register cannot tell you what it holds, so the driver must remember. Change the bit in the shadow copy, then write the whole value.',
              },
              {
                t: 'A read-modify-write with `|=` on the register',
                why: 'The read half returns 0 or undefined data on this kind of register, so the value written back can lose every other bit you set earlier.',
              },
              {
                t: 'A write of only the one bit, as the zeros are ignored',
                why: 'Ignoring zeros is how W1C and W1S registers behave. A register written as a plain value takes every bit of what you write, zeros included.',
              },
            ],
          },
        ],
      },

      `## Reading a register table

Every reference manual describes a peripheral the same way, in three levels. First comes a **base address** for the
peripheral instance. Then a table of registers, each at an **offset** from that base. Then a bit-field table for each
register. To get a register's address you add its offset to the base.

Here is the table for the Bench-MCU timer used in this course's simulator:

| Offset | Name | Access | Fields |
|---|---|---|---|
| \`0x00\` | \`TIM_CTRL\` | RW | bit 0 \`ENABLE\`, bit 1 \`AUTO_RELOAD\`, bit 2 \`IRQ_EN\` |
| \`0x04\` | \`TIM_LOAD\` | RW | reload value |
| \`0x08\` | \`TIM_COUNT\` | RO | current count |
| \`0x0C\` | \`TIM_STATUS\` | RW, W1C | bit 0 \`EXPIRED\` |

The base is \`0x4000_2000\`. With the table and the base, you can turn each thing you want from the timer into a
load or a store:

- "Start the timer in auto-reload mode" is: store \`0x3\` to address \`0x4000_2000\`. (\`0x3\` is bits 0 and 1,
  \`ENABLE\` and \`AUTO_RELOAD\`.)
- "Has it expired?" is: load from \`0x4000_200C\` and test bit 0.
- "Acknowledge the expiry" is: store \`0x1\` to \`0x4000_200C\`.

### One access, followed all the way down

Take the C statement \`TIM_CTRL |= 0x3;\` with the timer currently stopped (\`TIM_CTRL\` reads 0). Nothing in the
statement mentions RAM or hardware. The *address* decides which one it is. Follow the four steps:

\`\`\`
step  CPU instruction         bus activity                      what happens
────  ──────────────────────  ────────────────────────────────  ─────────────────────────────────────────
 1    r3 = 0x40002000         none                              the address is just a number in a register
 2    load  r2 <- [r3]        READ  addr 0x40002000             the address decoder sees 0x4000_2xxx and
                                                                selects TIMER0 instead of a RAM cell;
                                                                offset 0x00 selects TIM_CTRL, whose
                                                                flip-flops drive 0x00000000 onto the bus
 3    r2 = r2 | 0x3           none                              r2 = 0x00000003, inside the CPU only
 4    store [r3] <- r2        WRITE addr 0x40002000, data 0x3   on the next clock edge the ENABLE and
                                                                AUTO_RELOAD flip-flops become 1 and the
                                                                counter starts to count
\`\`\`

Now change only the number in step 1 to \`0x20000100\`. The same four instructions update a variable in SRAM, and
the CPU can't tell the difference. That's the whole idea: **an address is a register**. The peripheral gives the
access its meaning, and the CPU has no idea.

On a real chip the path is the same, only longer. Take the original ESP32. ESP-IDF v6.1's register headers
(\`soc/reg_base.h\`, \`soc/gpio_reg.h\`) put the GPIO block at base \`0x3FF4_4000\`. Within it, \`GPIO_OUT_REG\` is at
offset \`0x04\`, the write-1-to-set register \`GPIO_OUT_W1TS_REG\` is at \`0x08\` and the write-1-to-clear register
\`GPIO_OUT_W1TC_REG\` is at \`0x0C\`.

Now we can answer the question from the start of the lesson. For a pin below 32, the call \`gpio_set_level(5, 1)\`
ends in one store of \`0x0000_0020\` (bit 5) to address \`0x3FF4_4008\`, which is the base plus the \`0x08\` offset of
the write-1-to-set register. The pin must already be configured as a GPIO output. That is separate register work,
covered in the GPIO lesson.

Find the same three registers in the GPIO register summary of the technical reference manual. Locating that table
is the skill you're practising here.`,

      {
        t: 'figure',
        caption:
          'The Bench-MCU timer (a simulated teaching target): each register is the base address plus an offset, and TIM_CTRL splits into the bit fields from the table.',
        svg: `<svg viewBox="0 0 700 250" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <text x="20" y="26" font-weight="600" fill="currentColor">base 0x4000_2000 + offset</text>
  <rect x="20" y="40" width="310" height="40" fill="var(--surface)" stroke="var(--link)" stroke-width="1.5"/>
  <rect x="20" y="80" width="310" height="40" fill="var(--surface)" stroke="currentColor"/>
  <rect x="20" y="120" width="310" height="40" fill="var(--surface)" stroke="currentColor"/>
  <rect x="20" y="160" width="310" height="40" fill="var(--surface)" stroke="currentColor"/>
  <text x="32" y="65" fill="currentColor">0x4000_2000</text>
  <text x="150" y="65" fill="currentColor">TIM_CTRL</text>
  <text x="250" y="65" fill="var(--muted)">RW</text>
  <text x="32" y="105" fill="currentColor">0x4000_2004</text>
  <text x="150" y="105" fill="currentColor">TIM_LOAD</text>
  <text x="250" y="105" fill="var(--muted)">RW</text>
  <text x="32" y="145" fill="currentColor">0x4000_2008</text>
  <text x="150" y="145" fill="currentColor">TIM_COUNT</text>
  <text x="250" y="145" fill="var(--muted)">RO</text>
  <text x="32" y="185" fill="currentColor">0x4000_200C</text>
  <text x="150" y="185" fill="currentColor">TIM_STATUS</text>
  <text x="250" y="185" fill="var(--muted)">RW, W1C</text>
  <text x="20" y="232" fill="var(--muted)">offsets 0x00, 0x04, 0x08, 0x0C</text>
  <line x1="330" y1="60" x2="380" y2="90" stroke="var(--link)" stroke-width="1.5"/>
  <text x="380" y="26" font-weight="600" fill="currentColor">TIM_CTRL bits</text>
  <rect x="380" y="70" width="150" height="40" fill="var(--sunk)" stroke="currentColor"/>
  <rect x="530" y="70" width="50" height="40" fill="var(--surface)" stroke="currentColor"/>
  <rect x="580" y="70" width="50" height="40" fill="var(--surface)" stroke="currentColor"/>
  <rect x="630" y="70" width="50" height="40" fill="var(--surface)" stroke="currentColor"/>
  <text x="455" y="95" text-anchor="middle" fill="var(--muted)">31 to 3</text>
  <text x="555" y="95" text-anchor="middle" fill="currentColor">2</text>
  <text x="605" y="95" text-anchor="middle" fill="currentColor">1</text>
  <text x="655" y="95" text-anchor="middle" fill="currentColor">0</text>
  <text x="380" y="140" fill="currentColor">bit 2  IRQ_EN</text>
  <text x="380" y="162" fill="currentColor">bit 1  AUTO_RELOAD</text>
  <text x="380" y="184" fill="currentColor">bit 0  ENABLE</text>
  <text x="380" y="232" fill="var(--ok)">0x3 sets ENABLE and AUTO_RELOAD</text>
</svg>`,
      },

      {
        t: 'ascii',
        caption: 'From C expression to bus transaction',
        text: R`  C source                         What the CPU does                 What the peripheral sees
  ───────────────────────────────  ────────────────────────────────  ─────────────────────────────
  *(volatile uint32_t*)0x4000200C  load r0 <- [0x4000200C]           read strobe on TIM_STATUS
       & 1u                        and  r0 <- r0 & 1                 nothing (register-only)
  REG = 1u;                        store [0x4000200C] <- 1           write strobe, data = 1
                                                                     -> EXPIRED flag cleared`,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'Using the Bench-MCU timer table, which single access sets the reload value to 1000?',
            kind: 'code',
            choices: [
              {
                t: 'Store 1000 to `0x4000_2004`',
                ok: true,
                why: 'TIM_LOAD is at offset 0x04 and is RW, so a plain store of the value to the base plus 0x04 sets it.',
              },
              {
                t: 'Store 1000 to `0x4000_2008`',
                why: 'Offset 0x08 is the current count, which is read-only. The store is ignored and the reload value stays as it was.',
              },
              {
                t: 'Store 1000 to `0x4000_2010`',
                why: 'That is the base plus 0x10, past the last register in the table. It is what you get when an offset of 4 is scaled by the 4-byte size of a uint32_t pointer.',
              },
              {
                t: 'Store 1000 to `0x4000_2000`',
                why: 'That address is the control register. 1000 is 0x3E8, which has bits 0 to 2 clear, so the store would stop the timer and change no reload value.',
              },
            ],
          },
          {
            q: 'On the original ESP32, GPIO5 is already configured as an output and driven high. Which single store drives it low without touching any other pin?',
            kind: 'code',
            choices: [
              {
                t: 'Store `0x20` to `0x3FF4_400C`',
                ok: true,
                why: 'Offset 0x0C is the write-1-to-clear register. Bit 5 clears pin 5 only, and the zeros in the other bits leave the other pins alone.',
              },
              {
                t: 'Store `0x20` to `0x3FF4_4008`',
                why: 'Offset 0x08 is the write-1-to-set register, so this drives the pin high, which it already is.',
              },
              {
                t: 'Store `0x00` to `0x3FF4_4004`',
                why: 'A plain store to the output register writes all 32 bits, so every output pin below 32 goes low along with pin 5.',
              },
              {
                t: 'Store `0x05` to `0x3FF4_400C`',
                why: '0x05 is bits 0 and 2, so it acts on pins 0 and 2. The pin number is a bit position, and pin 5 needs the mask 1 shifted left by 5.',
              },
            ],
          },
        ],
      },

      `## The C idiom, line by line

So how do you write "store to address \`0x4000_2000\`" in C? You turn the number into a pointer and dereference it.
The code below does that for the Bench-MCU timer, and the notes under it go through the lines that need explaining.`,

      {
        t: 'code',
        lang: 'c',
        status: 'host-tested',
        caption:
          'The cast that turns a number into a register (host-tested against a fake register array; the addresses only mean something on the target, so this was not run on hardware)',
        code: R`#include <stdint.h>

#define TIM_BASE    0x40002000u
#define TIM_CTRL    (*(volatile uint32_t *)(TIM_BASE + 0x00u))
#define TIM_STATUS  (*(volatile uint32_t *)(TIM_BASE + 0x0Cu))

#define TIM_CTRL_ENABLE       (1u << 0)
#define TIM_CTRL_AUTO_RELOAD  (1u << 1)
#define TIM_STATUS_EXPIRED    (1u << 0)

void timer_start(void)
{
    TIM_CTRL |= TIM_CTRL_ENABLE | TIM_CTRL_AUTO_RELOAD;
}

void timer_wait(void)
{
    while ((TIM_STATUS & TIM_STATUS_EXPIRED) == 0u) {
        /* wait */
    }
    TIM_STATUS = TIM_STATUS_EXPIRED;
}`,
        explain: [
          {
            lines: '4',
            md: 'Read this from the inside out. `(volatile uint32_t *)` converts the integer to "pointer to a 32-bit object that may change behind the compiler\'s back". The leading `*` then dereferences that pointer, so `TIM_CTRL` behaves like a variable located at that address.',
          },
          {
            lines: '7-9',
            md: 'These are masks, one per bit, built with `1u <<`. The `u` matters: shifting a signed 1 into bit 31 is undefined behaviour.',
          },
          {
            lines: '13',
            md: 'This is a read-modify-write: one load, one OR in a register, one store. That is correct for an RW register, and the other bits keep their values.',
          },
          {
            lines: '18-20',
            md: 'Each pass of the loop performs a real bus read, because the object is `volatile`. Without `volatile` the compiler may read once and spin forever.',
          },
          {
            lines: '21',
            md: 'Notice this is a plain assignment and not `|=`. The field is write-1-to-clear, so writing only the mask clears only that flag.',
          },
        ],
      },

      {
        t: 'callout',
        kind: 'why',
        title: 'Why volatile',
        md: `The compiler assumes that memory only changes when your code writes it. Under that assumption it can make two savings. A loop that reads the same address twice with no write in between can be reduced to one read. Two writes to the same address with no read in between can be reduced to the last one.

Both savings are wrong for hardware, where the value can change by itself and every write is a command. \`volatile\` tells the compiler: **every access written in the source must happen, exactly once, in order**. That is all it does. It doesn't make anything atomic and it doesn't protect against interrupts.`,
      },

      {
        t: 'predict',
        q: 'A status register has two W1C flags: bit 0 RX_DONE and bit 1 TX_DONE. Both are currently set. Your receive handler runs `STATUS |= RX_DONE;` to acknowledge reception. What is in the register afterwards?',
        choices: [
          {
            t: 'Only RX_DONE is cleared; TX_DONE stays set, because the mask names only RX_DONE',
            why: 'The mask names one flag, but the mask is not what gets stored. Trace the three steps: what value does the load return, and what value does the store write?',
          },
          {
            t: 'Both flags are cleared, so the transmit-complete event is lost',
            ok: true,
            why: 'Follow the three steps. The load returns 0b11, the OR leaves it at 0b11, and the store writes a 1 to both W1C bits.',
          },
          {
            t: 'Nothing changes, because OR-ing a bit that is already set has no effect',
            why: 'That would be true for an RW bit. On a W1C bit, a stored 1 is a command to the hardware and not a value to keep.',
          },
        ],
        reveal:
          '`|=` on a W1C register clears every flag that happened to be set at the moment of the read. Here that includes TX_DONE, so the transmit side then waits forever for an event that has already been erased. The correct form is `STATUS = RX_DONE;`.',
      },

      {
        t: 'worked',
        title: "Changing a running timer's period without relying on guesses",
        problem: `The Bench-MCU timer is running in auto-reload mode with its interrupt enabled, so \`TIM_CTRL\` reads \`0x7\`. You want a new reload value of 500. The register table does not say how a write to \`TIM_LOAD\` interacts with a count that is already running. Plan the accesses so the result does not depend on behaviour the table leaves out.

The code is a sketch that uses the macros from the code block above, plus a \`TIM_LOAD\` macro for offset \`0x04\`.`,
        lang: 'c',
        code: `TIM_CTRL &= ~TIM_CTRL_ENABLE;     /* 0x7 -> 0x6: stop, keep the other bits */
TIM_LOAD = 500u;                  /* 0x4000_2004 */
TIM_STATUS = TIM_STATUS_EXPIRED;  /* W1C: clear a flag left from the old period */
TIM_CTRL |= TIM_CTRL_ENABLE;      /* 0x6 -> 0x7: start again */`,
        steps: [
          {
            ask: 'In what order should the four things happen: start, stop, load, acknowledge?',
            md: 'Stop, load, acknowledge, start. With the counter stopped, the moment at which the new value takes effect no longer matters, and clearing the flag before restarting means the next expiry you see belongs to the new period.',
          },
          {
            ask: 'Which access stops the timer, and why not a plain store of 0?',
            md: '`TIM_CTRL &= ~TIM_CTRL_ENABLE;` loads `0x7`, ANDs it with `~0x1` to get `0x6`, and stores `0x6` to `0x4000_2000`. A plain store of 0 would also clear `AUTO_RELOAD` and `IRQ_EN`, and you would have to remember to put them back. The read-modify-write changes only the bit you named.',
          },
          {
            ask: 'Which stores load the value and clear the flag?',
            md: 'Store 500 (`0x1F4`) to `0x4000_2004`, the RW `TIM_LOAD`. Then store `0x1` to `0x4000_200C`. That is a plain assignment because `EXPIRED` is W1C, so writing 1 clears it and writing 0 to the other bits does nothing.',
          },
          {
            ask: 'How do you restart, and how do you confirm the result?',
            md: '`TIM_CTRL |= TIM_CTRL_ENABLE;` reads `0x6` and stores `0x7`. Read back `TIM_CTRL` (expect `0x7`) and `TIM_LOAD` (expect `0x1F4`) before you trust the new period.',
          },
        ],
        takeaway:
          'When a table does not say how a change interacts with a running peripheral, stop it, change it, clear its stale status, restart it and read back. The same order works for any peripheral whose configuration you change while it is live.',
      },

      `## Practise the bit operations

You've now seen that the difference between \`=\` and \`|=\` can decide whether a driver works. The good news is
that the set of operations is small. Four idioms cover almost every register access: set a bit, clear a bit, toggle
a bit, and mask out a field to write or read it. Work each challenge by typing the C expression.

\`\`\`c
reg |=  (1u << n);                                   /* set bit n            */
reg &= ~(1u << n);                                   /* clear bit n          */
reg ^=  (1u << n);                                   /* toggle bit n         */

/* a field of width w at position p:  MASK = (1u << w) - 1                    */
reg = (reg & ~(MASK << p)) | ((value & MASK) << p);  /* write the field      */
field = (reg >> p) & MASK;                           /* read the field       */
\`\`\``,

      { t: 'widget', name: 'register-bits', props: { challenge: 'set-bit' }, title: 'Set one bit' },
      { t: 'widget', name: 'register-bits', props: { challenge: 'clear-bit' }, title: 'Clear one bit' },
      { t: 'widget', name: 'register-bits', props: { challenge: 'toggle' }, title: 'Toggle one bit' },
      {
        t: 'widget',
        name: 'register-bits',
        props: { challenge: 'field-write' },
        title: 'Write a multi-bit field',
        caption:
          'Clear the field first, then OR in the new value. If you skip the clear, any old 1 bits in the field stay behind.',
      },
      { t: 'widget', name: 'register-bits', props: { challenge: 'field-read' }, title: 'Read a multi-bit field' },

      {
        t: 'check',
        questions: [
          {
            q: 'A register reads `0x75`. A 3-bit field sits at bits 6 to 4, and you run the statement below to write the value 2 into it. What does the register hold afterwards?',
            kind: 'code',
            code: 'reg = (reg & ~(0x7u << 4)) | ((2u & 0x7u) << 4);',
            choices: [
              {
                t: '`0x25`',
                ok: true,
                why: 'The AND clears bits 6 to 4, so 0x75 becomes 0x05. The OR places 2 in the field as 0x20, giving 0x25. The bits outside the field are untouched.',
              },
              {
                t: '`0x75`',
                why: 'This is what you get by OR-ing in the new value without clearing the field first: the old 1 bits stay behind. The statement does clear them.',
              },
              {
                t: '`0x20`',
                why: 'That is the new field on its own. The AND keeps every bit outside the field, so the low bits of 0x75 survive.',
              },
              {
                t: '`0x27`',
                why: 'That would mean bit 1 changed. Neither half of the statement touches bits below 4.',
              },
            ],
          },
        ],
      },

      {
        t: 'callout',
        kind: 'mistake',
        title: 'Assigning a whole register when you meant to change one bit',
        md: "`GPIO_DIR = 1u << 5;` makes pin 5 an output and **every other pin an input**, because a plain assignment writes all 32 bits. Whatever another driver configured is gone. Unless you own the whole register, modify it; don't assign to it.",
      },

      {
        t: 'callout',
        kind: 'safe',
        title: 'Writing registers on a real board',
        md: "On real hardware a wrong direction write can do more than break a driver. If you make a pin an output while another part drives the same net, the two outputs fight, and the current that flows between them can damage either part. Before you poke registers by hand on a board, keep the schematic open so you know what each pin is wired to, read and note the register's current value, change one field with a read-modify-write, and read it back. Rehearse the sequence on the simulated Bench-MCU first, and when you make a pin an output, set the output latch before the direction, as the lab below does.",
      },

      {
        t: 'widget',
        name: 'c-lab',
        title: 'C lab: one pin, without touching the others',
        props: {
          title: 'Configure pin 5 without disturbing other pins',
          prompt: `The Bench-MCU GPIO block is at base \`0x4000_0000\`: \`GPIO_DIR\` at offset \`0x00\` (1 = output) and \`GPIO_OUT\` at offset \`0x04\` (output latch). Both are RW.

\`board_init()\` models another driver that already owns pins 0, 1 and 12. Fix \`led_init()\` so that pin 5 becomes an output driven high, and pins 0, 1 and 12 keep their direction and level.

Bench-MCU is a simulated teaching target; the addresses are not those of any real chip.`,
          starter: R`#include <stdint.h>
#include <stdio.h>

/* Registers defined by hand from the table: base 0x40000000 */
#define MY_GPIO_DIR (*(volatile uint32_t *)0x40000000u)
#define MY_GPIO_OUT (*(volatile uint32_t *)0x40000004u)

static void board_init(void)
{
    /* Another driver owns pins 0, 1 and 12. Do not change this function. */
    MY_GPIO_DIR = 0x1003u;
    MY_GPIO_OUT = 0x1001u;
}

static void led_init(void)
{
    /* TODO: pin 5 output, driven high, other pins untouched. */
    MY_GPIO_DIR = 1u << 5;
    MY_GPIO_OUT = 1u << 5;
}

int main(void)
{
    board_init();
    led_init();
    printf("DIR=%x OUT=%x\n", MY_GPIO_DIR, MY_GPIO_OUT);
    return 0;
}
`,
          solution: R`#include <stdint.h>
#include <stdio.h>

#define MY_GPIO_DIR (*(volatile uint32_t *)0x40000000u)
#define MY_GPIO_OUT (*(volatile uint32_t *)0x40000004u)

static void board_init(void)
{
    MY_GPIO_DIR = 0x1003u;
    MY_GPIO_OUT = 0x1001u;
}

static void led_init(void)
{
    MY_GPIO_OUT |= (1u << 5);
    MY_GPIO_DIR |= (1u << 5);
}

int main(void)
{
    board_init();
    led_init();
    printf("DIR=%x OUT=%x\n", MY_GPIO_DIR, MY_GPIO_OUT);
    return 0;
}
`,
          tests: [
            {
              name: 'pin 5 is an output and high; pins 0, 1, 12 unchanged',
              regs: { GPIO_DIR: 0x1023, GPIO_OUT: 0x1021 },
              stdoutIncludes: 'DIR=1023 OUT=1021',
            },
          ],
          hints: [
            'Run the starter and compare the printed DIR with what `board_init` wrote. Which bits disappeared?',
            'A plain `=` replaces all 32 bits. You need an operation that keeps the bits you are not naming.',
            '`reg |= (1u << 5);` loads the register, sets bit 5 in the copy, and stores it back.',
            'Order matters on real hardware: set the output latch before switching the pin to output, so the pin never drives the wrong level, even briefly.',
          ],
          explain:
            'The solution writes `GPIO_OUT` before `GPIO_DIR`. If the direction were switched first, the pin would drive whatever the latch held (low) for a few hundred nanoseconds. For an LED nobody notices; for a reset line or a MOSFET gate, that glitch is a real fault.',
        },
      },

      {
        t: 'worked',
        title: 'Releasing a pin you no longer own',
        problem: `A debugger shows the Bench-MCU GPIO registers as \`GPIO_DIR = 0x1003\` and \`GPIO_OUT = 0x1001\` (\`GPIO_DIR\` at \`0x4000_0000\`, 1 = output; \`GPIO_OUT\` at \`0x4000_0004\`). The board is being changed so that pin 12 will be driven by the output of another chip. Work out what pin 12 is doing now, the write that makes it an input without touching any other pin, and when to make that write relative to the wiring change.`,
        steps: [
          {
            ask: 'Which pins are outputs at the moment?',
            md: '`0x1003` is binary `0001 0000 0000 0011`: bits 12, 1 and 0 are set. So pins 0, 1 and 12 are outputs, and every other pin is an input.',
          },
          {
            ask: 'What level is pin 12 driving?',
            md: '`GPIO_OUT = 0x1001` has bits 12 and 0 set, so pin 12 is driving high. If the other chip drives that net low while this is still true, the two outputs fight.',
          },
          {
            ask: 'Which write releases pin 12 and nothing else?',
            md: '`GPIO_DIR &= ~(1u << 12);` loads `0x1003`, ANDs it with `~0x1000`, and stores `0x0003` to `0x4000_0000`. Pins 0 and 1 stay outputs, and pin 12 becomes an input.',
          },
          {
            ask: 'Should this happen before or after the other chip is connected?',
            md: 'Before. Make the write, read `GPIO_DIR` back and confirm `0x0003`, and only then connect the other chip. If you connect first, pin 12 drives high into the other output for as long as it takes you to make the change.',
          },
        ],
        takeaway:
          'Decode a register value bit by bit before you change it, change only the bit you mean with a read-modify-write, and order the change so that two outputs never drive the same net at once.',
      },

      `## Going further: a register with mixed access types

A device header describes a UART interrupt-flag register like this: bits 0 to 3 are W1C event flags, bits 8 to 11
are RW interrupt enables, and the rest are reserved with reset value 0. You must acknowledge event bit 2 without
changing the enables and without clearing other pending events. Write the single C statement.

Answer: read the register, keep only the RW enable bits, OR in the one flag you want to clear, and write it back:
\`REG = (REG & 0x00000F00u) | (1u << 2);\`.

Check it against the two shortcuts. A plain \`REG = 1u << 2\` would zero the enables. A \`|=\` would clear every
pending flag. Mixed-access registers are where most driver bugs hide, which is why many chips put flags and enables
in separate registers.`,

      {
        t: 'refs',
        items: [
          {
            title: 'ESP-IDF soc register headers (ESP32)',
            url: 'https://github.com/espressif/esp-idf/tree/v6.1/components/soc/esp32',
            note: 'Register addresses as the SDK defines them. Compare them with the TRM tables.',
          },
          {
            title: 'MSDK MAX78000 device header',
            url: 'https://github.com/analogdevicesinc/msdk/blob/main/Libraries/CMSIS/Device/Maxim/MAX78000/Include/max78000.h',
            note: 'Peripheral base addresses.',
          },
          {
            title: 'MSPM0 device header',
            url: 'https://github.com/TexasInstruments/mspm0-sdk/blob/main/source/ti/devices/msp/m0p/mspm0l222x.h',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'A reference manual gives a peripheral base of `0x4000_1000` and a register at offset `0x0C`. Which C expression reads it correctly?',
        kind: 'code',
        choices: [
          {
            t: '`*(volatile uint32_t *)(0x40001000u + 0x0Cu)`',
            ok: true,
            why: 'The offset is added to the base while both are still integers, so it counts bytes. Only then is the sum cast to a pointer and dereferenced.',
          },
          {
            t: '`*((volatile uint32_t *)0x40001000u + 0x0C)`',
            why: 'Here the addition happens after the cast, on a pointer. Pointer arithmetic scales by the element size (4 bytes), so this reaches offset 0x30 and misses 0x0C.',
          },
          {
            t: '`(volatile uint32_t)0x4000100C`',
            why: 'This only converts the number to an integer type. Nothing is dereferenced, so no bus access happens at all.',
          },
        ],
      },
      {
        q: 'Why must MMIO registers be accessed through a `volatile`-qualified type?',
        kind: 'concept',
        choices: [
          {
            t: 'So the compiler performs every access the source asks for, in order',
            ok: true,
            why: 'Without the qualifier, the optimiser may remove or merge accesses that look redundant to it. For hardware, none of them is redundant.',
          },
          {
            t: 'So that each read-modify-write becomes one atomic operation',
            why: "The qualifier doesn't change how many instructions are used. A read-modify-write is still three steps, and an interrupt can still land between them.",
          },
          {
            t: 'So the linker places the object at a fixed address',
            why: 'Where the object sits is decided by the address in the cast (or by the linker). This qualifier has no say in placement.',
          },
        ],
      },
      {
        q: 'An interrupt-flag register is W1C. Which statement clears only flag bit 3?',
        kind: 'code',
        choices: [
          {
            t: '`FLAGS = (1u << 3);`',
            ok: true,
            why: 'On a W1C register the zeros written to the other bits are ignored, so only bit 3 is cleared.',
          },
          {
            t: '`FLAGS &= ~(1u << 3);`',
            why: 'This gets it backwards twice. It writes 1s back to every other flag that is currently set, which clears them, and it writes 0 to bit 3, which does nothing.',
          },
          {
            t: '`FLAGS |= (1u << 3);`',
            why: 'The value written back includes every flag that was set when the register was read, so all of them are cleared along with bit 3.',
          },
        ],
      },
      {
        q: 'A field table marks bits 31:12 of a control register as "Reserved". What should a driver do with them when updating bit 0?',
        kind: 'arch',
        choices: [
          {
            t: 'Preserve whatever was read from them',
            ok: true,
            why: 'Reserved bits may carry hidden state, or gain a meaning in a later silicon revision. A read-modify-write keeps them intact either way.',
          },
          {
            t: 'Always write zeros',
            why: 'Zero is safe only if the manual says so. Some reserved bits have non-zero reset values that must be kept.',
          },
          {
            t: 'Use them to store spare driver state',
            why: 'There may be no storage behind those bits at all, in which case your state is lost. Or they may control undocumented test features.',
          },
        ],
      },
      {
        q: 'A loop `while (UART_STATUS & RX_AVAIL) { }` never exits on an optimised build, although bytes are arriving. `UART_STATUS` is defined as `(*(uint32_t *)0x40001004)`. What is the most likely cause?',
        kind: 'code',
        choices: [
          {
            t: 'The compiler read the register once and reused the value',
            ok: true,
            why: "Nothing in the loop writes memory, and the type isn't volatile. So the compiler treats the read as loop-invariant: it can't change, so one read is enough.",
          },
          {
            t: 'The address is wrong by one word, so the loop is watching a different register',
            why: 'A wrong address would misbehave at every optimisation level. This loop only fails on an optimised build.',
          },
          {
            t: 'The UART clock is too slow for the status bit to change within one iteration',
            why: 'A slow clock changes when the bits arrive. It has no effect on whether the code sees the status change once it has happened.',
          },
        ],
      },
      {
        q: 'Reading a UART receive data register twice in a row usually returns:',
        kind: 'arch',
        choices: [
          {
            t: 'Two different bytes (or a byte, then empty): the read pops the FIFO',
            ok: true,
            why: 'This is a read with a side effect. Each read strobe advances the FIFO, so the second read gets whatever is next.',
          },
          {
            t: 'The same byte twice, as with any memory location',
            why: 'That assumes the register is storage, like a RAM cell. Here the read strobe itself changes the state of the hardware.',
          },
          {
            t: 'A bus fault on the second read, since the register is empty',
            why: "Reading a valid register address doesn't fault because it was read before. The address is still valid the second time.",
          },
        ],
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 4
  {
    id: 'mcu-memory-types',
    title: 'Flash, SRAM, ROM, EEPROM and eFuses',
    minutes: 40,
    summary:
      'We sort out which memory forgets at reset, which forgets at power-off, which wears out, and which can never be changed again.',
    skills: ['mcu-sk-memtype'],
    blocks: [
      `## Why the memory type matters

Consider a data logger that stores a 4-byte "last sample index" in flash every second, so that it can resume after a
power cut. It can work on the bench for a week. Then, after a few months in the field, it returns corrupt indices,
and a few units won't boot, although nothing in the code changed.

What went wrong? The data was put in the wrong kind of memory. A microcontroller holds data in several kinds: SRAM,
mask ROM, flash, EEPROM and one-time-programmable fuses. They differ in three ways: whether data survives reset and
power-off, how a write works, and how many writes the memory tolerates.

Data placed in the wrong kind causes failures that appear late, as the logger's did. In its case the cause is flash
endurance, which we'll get to below.`,

      `## The memory types and how they behave

Here are the kinds of memory side by side. Read across each row for the three differences: survival without power,
whether and how you can rewrite it, and how a write works.

| Memory | Keeps data without power? | Rewritable? | How writes work | Typical use |
|---|---|---|---|---|
| **SRAM** | No | Freely, any byte, any time, at bus speed | Just a store | Variables, stack, heap |
| **Mask ROM** | Yes | Never: fixed at manufacture | Not applicable | First-stage boot code, factory routines |
| **Flash** | Yes | Yes, but: erase in blocks, limited cycles | Erase block → all 1s; program can only turn 1s into 0s | Program code, constants, stored settings |
| **EEPROM** | Yes | Yes, byte-erasable, higher endurance than flash | Byte write with internal erase | Small configuration data |
| **OTP / eFuse** | Yes | Each bit once: 0 → 1, never back | Blow a fuse | Keys, security configuration, MAC addresses, lifecycle state |

Three parts of that table need more explanation: what "without power" means for SRAM, how flash writes, and what
one-time-programmable memory is for.

### Reset is not power-off

Memory that loses its contents is called **volatile**, and SRAM is volatile. But be careful about what it is
volatile with respect to: power, not reset. A reset (button, watchdog, software) leaves the SRAM cells powered, so
they still hold their old contents.

Then why do your variables look freshly initialised after a reset? Only because the startup code re-copies
\`.data\` and zeroes \`.bss\` (the linker lesson shows this). Memory that the startup code doesn't touch survives.

Firmware uses this deliberately, for example in "no-init" sections that hold a crash record. Attackers use it too:
secrets left in RAM survive a reset into a bootloader.

A real power-off is different. After one, SRAM contents are undefined at the next power-up. That does not mean
zero. It means undefined.

### How flash really writes

A flash cell stores charge on a floating gate, and it has two operations that are not mirror images of each other.
**Erase** removes the charge from every cell in a block, and all the bits then read 1 (\`0xFF\`). **Program** adds
charge to selected cells, turning 1 into 0. Program can never turn a 0 back into a 1.

Four things follow from that:

- To change a byte from \`0x0F\` to \`0xF0\` you must erase the whole block that contains it and rewrite everything
  else in that block.
- The erase unit is large. MAX78000: 8 KB pages (\`0x2000\`). MSPM0L2228: 1 KB sectors (datasheet SLASF94A, section
  8.10; the 2026 eCTF reference design uses the same 1 KB page constant). Typical SPI flash on an ESP32 module: 4 KB
  sectors.
- Erase is slow (milliseconds to hundreds of milliseconds). If power is lost in the middle, the block is left in an
  undefined state.
- Each erase damages the cells slightly. The datasheet specifies **endurance** as a minimum number of program/erase
  cycles, commonly in the range of ten thousand to a hundred thousand for MCU flash. Look up the figure for your
  part. Do not assume it.

Now we can explain the data logger. One erase per second is 86,400 a day. A block rated for 10,000 cycles is past
its guaranteed life in under three hours of that treatment.

So why did it last months and not hours? Because the rating is a guaranteed minimum, not the point of failure. Cells
usually go on working well beyond it, then fail gradually and unevenly. That's why the bench test passed and the
field units died one by one.`,

      {
        t: 'ascii',
        caption: 'Programming can only clear bits. Only an erase sets them again',
        text: R`  erased page        1111 1111   (0xFF)
  program 0xA5       1010 0101   ok: only 1 -> 0 transitions
  program 0x0F  ->   0000 0101   NOT 0x0F: result is old AND new (0xA5 & 0x0F = 0x05)
  erase page         1111 1111   whole page, every byte, one endurance cycle used`,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'Your firmware keeps a crash record in a no-init SRAM section, and boot code reports it. After a watchdog reset the record is intact. Now the battery is removed and refitted. What should boot code assume about the bytes in that section?',
            kind: 'arch',
            choices: [
              {
                t: 'Undefined, so check a marker and CRC first',
                ok: true,
                why: 'A power-off leaves SRAM contents undefined at the next power-up. A known marker and a checksum stored with the record let the code tell a real record from leftover noise.',
              },
              {
                t: 'Zeros, so an empty record means there was no crash',
                why: 'Undefined does not mean zero. Treating whatever is there as "no crash", or as a real record, is unsafe until something has checked it.',
              },
              {
                t: 'The old record, exactly as after a reset',
                why: 'A reset keeps the cells powered. Removing the battery does not, so the earlier contents are no longer guaranteed.',
              },
              {
                t: '0xFF, the same as erased memory',
                why: '0xFF is the erased state of flash cells, which work on a different principle from SRAM cells.',
              },
            ],
          },
          {
            q: 'A settings block is erased and rewritten every 10 minutes, always in the same flash block, which is rated for 10,000 program/erase cycles. Roughly when does it pass its guaranteed endurance?',
            kind: 'concept',
            choices: [
              {
                t: 'After about 69 days',
                ok: true,
                why: 'Six erases an hour is 144 a day, and 10,000 / 144 is about 69 days. Beyond that the cells are no longer guaranteed, even if they keep working for a while.',
              },
              {
                t: 'After about 7 days',
                why: 'That is the figure for one erase a minute (1,440 a day). Count the erases at one every 10 minutes.',
              },
              {
                t: 'After about 10,000 days',
                why: 'That counts one cycle per day. Every erase is a cycle, and this block is erased many times a day.',
              },
              {
                t: 'Never, as only a few bytes change each time',
                why: 'Changing any byte means erasing the whole block, so every update costs a full cycle, however little of the data changed.',
              },
            ],
          },
        ],
      },

      {
        t: 'callout',
        kind: 'safe',
        title: 'Developing code that writes flash',
        md: "A bug that erases flash in a loop can use up a block's rated endurance quickly: at one erase a second, a 10,000-cycle block is past its rating in under three hours. Develop flash-writing code on a development board, count erases in a debug build (a counter or one log line per erase), and confirm the rate before the code runs unattended. Never erase the block that holds the code you are running or the only good copy of a setting, and keep a known-good firmware image you can program back through the debug port.",
      },

      `### Execute in place, or through a cache

Flash holds your program, so how does the CPU run it? On most MCUs the CPU fetches instructions directly from
internal flash at its bus address. This is called **execute in place (XIP)**. MAX78000 code runs from
\`0x1000_0000\`, and MSPM0L2228 code from \`0x0000_0000\`. Nothing is copied to RAM except initialised variables.

The ESP32 can't do that directly. Its flash is an external chip on SPI, which is far too slow to sit on the CPU
bus. So the chip puts something in between: a **flash cache with an MMU**, which maps 64 KB pages of flash into two
address ranges (on the original ESP32, read-only data at \`0x3F40_0000\` and code at \`0x400D_0000\`). The first
access to a page reads it over SPI into cache RAM. Later accesses to that page hit the cache.

Two consequences follow, and both will matter later:

- A cache miss costs many microseconds, so the timing of flash-resident code is not constant.
- While firmware erases or writes flash, the cache is disabled. Any code or constant that must run during that time
  (interrupt handlers especially) has to live in internal RAM. ESP-IDF marks such functions \`IRAM_ATTR\`, which
  places them at \`0x4008_0000\` onwards.

### One-time-programmable memory

An **eFuse** bit starts at 0 and can be burned to 1 once. There is no erase. That sounds like a limitation, but it's
the point: chips use eFuses for facts that must never change or be forged.

The ESP32 keeps its flash-encryption key, its secure-boot key digest and the counters that enable those features in
eFuses. Further fuses block software from reading the key blocks back.

The MSPM0 family takes a different route. It keeps boot configuration (debug access policy, bootloader options,
write protection) in a separate flash region called NONMAIN at \`0x41C0_0000\`. This is flash and not fuses, but it
can be write-protected.

How permanent that protection is depends on a second setting. The TRM (SLAU847F, section 1.4.2.3) says an SWD mass
erase or factory reset overrides static write protection unless those commands are themselves password-protected or
disabled.`,

      {
        t: 'widget',
        name: 'memory-map',
        props: { platform: 'generic' },
        title: 'A generic MCU address space',
        caption:
          'Go through the regions one at a time. For each, say whether a write there is a plain store, an erase/program sequence, or impossible.',
      },
      {
        t: 'widget',
        name: 'memory-map',
        props: { platform: 'esp32' },
        title: 'ESP32 address space',
        caption:
          'Find the two ranges that are windows onto external flash. Then find the range where code must live if it has to run with the cache off.',
      },

      {
        t: 'check',
        questions: [
          {
            q: 'On an MSPM0 part, NONMAIN has static write protection enabled, but the SWD mass erase and factory reset commands are neither password-protected nor disabled. Someone with an SWD connection wants to change the boot configuration. What stops them?',
            kind: 'security',
            choices: [
              {
                t: 'Nothing; those commands override it',
                ok: true,
                why: 'The TRM section cited above says an SWD mass erase or factory reset overrides static write protection unless those commands are password-protected or disabled. Here they are neither.',
              },
              {
                t: 'The write protection, which no command overrides',
                why: 'Protection that nothing can undo is how eFuses behave, because they have no erase. NONMAIN is flash, and the TRM names commands that reach it.',
              },
              {
                t: "NONMAIN is made of eFuses, so it can't change",
                why: 'NONMAIN is a flash region, not fuses. That difference is exactly why there are commands that can rewrite it.',
              },
            ],
          },
        ],
      },

      {
        t: 'callout',
        kind: 'security',
        title: 'Burning the wrong fuse is permanent',
        md: 'Security eFuses and NONMAIN lock bits cannot be undone. A wrong secure-boot key digest, or debug disabled before the firmware works, turns a board into scrap. So rehearse on a simulator or a sacrificial board, read back and verify before any irreversible step, and keep a written record of every fuse you burn.',
      },

      {
        t: 'callout',
        kind: 'safe',
        title: 'Staging a permanent setting',
        md: `Make the reversible form of a change first and live with it for a while. On an MSPM0 part, NONMAIN is flash: before you password-protect or disable the SWD mass erase and factory reset commands, confirm on a development board that you can recover a unit with them, because they are what overrides static write protection.

On an ESP32, burn a security eFuse only after the same firmware and keys have booted on a development unit and you have checked that a firmware update still works afterwards. On a batch, do one unit alone, verify it boots and updates, and only then do the rest.`,
      },

      `## Worked example: working out a wear budget

Let's design storage that won't fail the way the data logger did. The requirement: store a 16-byte record once a
minute for 10 years. The flash page size is 8 KB, and the guaranteed endurance is 10,000 cycles (an assumed figure
for the example; use your datasheet's).

1. **Count the writes.** 60 × 24 × 365 × 10 ≈ 5.26 million.
2. **Try the naive design**, which erases the page for every write. That is 5.26 million erases on one page, about
   526 times its rated life. It won't do.
3. **Try an append design.** An 8 KB page holds 512 records of 16 bytes. Write the records one after another into
   erased space, and erase only when the page is full. Now one erase covers 512 writes, so the erases needed are
   5.26 M / 512 ≈ 10,270 on one page. That is still slightly over the 10,000 budget.
4. **Use two pages alternately.** You need the second page anyway, so that a power cut during an erase never
   destroys the only copy. Each page now takes half the erases: about 5,135 per page. That is inside the budget
   with a factor of two to spare.

This append-and-rotate scheme is the core of every flash key-value store, including ESP-IDF's NVS.`,

      {
        t: 'check',
        questions: [
          {
            q: 'Same requirement as the example above (a 16-byte record once a minute for 10 years, 10,000 guaranteed cycles), but your part erases in 1 KB sectors, like the MSPM0L2228. How many sectors must the append-and-rotate scheme spread its erases over?',
            kind: 'concept',
            choices: [
              {
                t: 'At least 9',
                ok: true,
                why: 'A 1 KB sector holds 64 records, so 5.26 million records need about 82,125 erases. At 10,000 per sector that is 8.2 sectors, so you need at least 9, and more if you want the factor of two the example kept.',
              },
              {
                t: 'Two, as in the example',
                why: 'Two was enough with 8 KB pages. A 1 KB sector holds an eighth as many records, so each sector is erased eight times as often.',
              },
              {
                t: 'One, since appending already saves erases',
                why: 'Appending divides the erases by the records per sector, but with 64 records per sector one sector would still need over 80,000 erases.',
              },
              {
                t: 'At least 83',
                why: 'That divides the erases by 1,000 instead of the rated 10,000 cycles per sector.',
              },
            ],
          },
        ],
      },

      {
        t: 'worked',
        title: 'Finding the fastest logging rate a flash budget allows',
        problem: `A product logs 32-byte records to the external SPI flash of an ESP32 module, which erases in 4 KB sectors. You can give the log 4 sectors, used in rotation with appends. Assume a guaranteed endurance of 100,000 cycles (a made-up figure for the example; use your datasheet's) and a product life of 10 years. How often may the product write a record?`,
        steps: [
          {
            ask: 'How many records does one erase pay for?',
            md: '4 KB is 4,096 bytes, and 4,096 / 32 = **128 records** per sector fill, so one erase per 128 records.',
          },
          {
            ask: 'How many records can the 4 sectors take before reaching their rating?',
            md: 'The sectors allow 4 × 100,000 = 400,000 erases in total. At 128 records per erase that is 400,000 × 128 = **51,200,000 records**.',
          },
          {
            ask: 'How many seconds are there in 10 years?',
            md: '60 × 60 × 24 × 365 × 10 = **315,360,000 s** (ignoring leap days).',
          },
          {
            ask: 'What is the shortest interval between records?',
            md: '315,360,000 s / 51,200,000 records ≈ **6.2 s** per record. Logging faster than once every 6.2 s uses up the rating before the 10 years are over.',
          },
          {
            ask: 'What interval do you actually choose?',
            md: "Keep a factor of two in hand, as the lesson's example did: 6.2 s × 2 ≈ 12.3 s, so log no faster than about once every 15 s. If the product really needs faster logging, give the log more sectors or make the records smaller, and redo the sum.",
          },
        ],
        takeaway:
          'Turn the flash budget into a rate before you write the logging code: records per erase, times the erases you can afford, gives the total records, and the product life divided by that gives the minimum interval.',
      },

      {
        t: 'figure',
        caption:
          'Moving a record from page A to page B so that a power cut at any moment leaves one complete copy (illustrative; page sizes and contents not to scale).',
        svg: `<svg viewBox="0 0 700 220" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <text x="120" y="28" text-anchor="middle" font-weight="600" fill="currentColor">1. before</text>
  <text x="350" y="28" text-anchor="middle" font-weight="600" fill="currentColor">2. write B, verify</text>
  <text x="580" y="28" text-anchor="middle" font-weight="600" fill="currentColor">3. erase A</text>
  <rect x="20" y="44" width="200" height="50" rx="4" fill="var(--surface)" stroke="var(--ok)" stroke-width="1.5"/>
  <text x="120" y="74" text-anchor="middle" fill="currentColor">A: full, newest copy</text>
  <rect x="20" y="110" width="200" height="50" rx="4" fill="none" stroke="var(--line)" stroke-dasharray="4 3"/>
  <text x="120" y="140" text-anchor="middle" fill="var(--muted)">B: erased (0xFF)</text>
  <rect x="250" y="44" width="200" height="50" rx="4" fill="var(--surface)" stroke="var(--ok)" stroke-width="1.5"/>
  <text x="350" y="74" text-anchor="middle" fill="currentColor">A: unchanged</text>
  <rect x="250" y="110" width="200" height="50" rx="4" fill="var(--surface)" stroke="var(--sig1)" stroke-width="1.5"/>
  <text x="350" y="140" text-anchor="middle" fill="currentColor">B: new copy + marker</text>
  <rect x="480" y="44" width="200" height="50" rx="4" fill="none" stroke="var(--line)" stroke-dasharray="4 3"/>
  <text x="580" y="74" text-anchor="middle" fill="var(--muted)">A: erased (0xFF)</text>
  <rect x="480" y="110" width="200" height="50" rx="4" fill="var(--surface)" stroke="var(--ok)" stroke-width="1.5"/>
  <text x="580" y="140" text-anchor="middle" fill="currentColor">B: newest copy</text>
  <line x1="224" y1="102" x2="244" y2="102" stroke="currentColor" stroke-width="1.5"/>
  <polyline points="238,97 244,102 238,107" fill="none" stroke="currentColor" stroke-width="1.5"/>
  <line x1="454" y1="102" x2="474" y2="102" stroke="currentColor" stroke-width="1.5"/>
  <polyline points="468,97 474,102 468,107" fill="none" stroke="currentColor" stroke-width="1.5"/>
  <text x="120" y="192" text-anchor="middle" fill="var(--ok)">valid copy: A</text>
  <text x="350" y="192" text-anchor="middle" fill="var(--ok)">cut here: A still valid</text>
  <text x="580" y="192" text-anchor="middle" fill="var(--ok)">cut here: B valid</text>
</svg>`,
      },

      {
        t: 'worked',
        title: 'Ordering a two-page update so a power cut loses nothing',
        problem: `A settings record lives in two 1 KB flash sectors, A and B. A is full and holds the newest copy; B is erased. You need to write a new version of the record and reclaim A. Put the steps in an order where a power cut at any moment leaves at least one complete, valid copy, and say how boot code finds it.`,
        steps: [
          {
            ask: 'Where does the new record go first?',
            md: 'Into B, which is already erased, so programming it is a plain write of 1s to 0s. Read it back and compare. A mismatch with extra zero bits is the signature of programming over data that was not erased.',
          },
          {
            ask: 'How will boot code know that the copy in B is complete?',
            md: 'Write a marker and a sequence number with a CRC after the data, as the last thing you program. A copy without a valid marker and CRC is treated as absent, so a write cut off halfway is ignored.',
          },
          {
            ask: 'When is it safe to erase A?',
            md: "Only after B's copy has been read back and its marker is valid. A cut during the erase leaves A undefined, and that no longer matters because B is complete.",
          },
          {
            ask: 'What does boot code do on every start?',
            md: 'Check both sectors, keep the valid copy with the higher sequence number, and fall back to safe defaults if neither is valid. Walk through each cut point: during step 1 or 2, A is still valid; during the erase, B is.',
          },
        ],
        takeaway:
          'Write the new copy into erased space, verify it, mark it complete last, and erase the old copy only after that. Every flash update that must survive a power cut, firmware images included, follows the same pattern.',
      },

      {
        t: 'predict',
        q: 'A device is running, holding a decrypted key in a global array in SRAM. An attacker pulses the reset pin, and the chip restarts into a ROM bootloader that offers a "read RAM" command. Power was never removed. What does the attacker read at the address of the array?',
        choices: [
          {
            t: 'Zeros, because the reset signal clears every RAM cell before any code runs',
            why: 'Ask what could physically clear an SRAM cell. A reset signal goes to the CPU and the peripherals. It does not go to every memory cell.',
          },
          {
            t: 'Most likely the key, unless the bootloader overwrote it',
            ok: true,
            why: 'SRAM keeps its contents for as long as it is powered. The only thing that can change it is code that runs after the reset.',
          },
          {
            t: 'Random values, because SRAM is volatile and loses its contents on any restart',
            why: '"Volatile" refers to what happens when power is lost. The supply never dropped here.',
          },
        ],
        reveal:
          'RAM survives reset, so the key is still there for the bootloader to read out. You have three defences. Erase secrets as soon as you no longer need them. Zero sensitive RAM early in your own startup code. And disable or authenticate ROM bootloader commands that read memory. To verify the defence, do what the attacker does: reset under a debugger and dump the region.',
      },

      {
        t: 'callout',
        kind: 'mistake',
        title: 'Writing flash without erasing',
        md: 'Programming over existing data doesn\'t fail loudly. It quietly gives you the bitwise AND of the old and new values, and the write call may even report success. Always verify by reading back, and treat "value has more zero bits than I wrote" as the signature of a missing erase.',
      },

      {
        t: 'callout',
        kind: 'decision',
        title: 'Where should a setting live?',
        md: `Ask how often the setting changes and what must never happen to it:

- It changes every boot or more often, and losing it at power-off is acceptable → **SRAM** (optionally in a no-init section, so it survives reset).
- It changes occasionally and must survive power loss → **flash with wear levelling** (a vendor NVS/EEPROM-emulation library), not a hand-rolled single page.
- It never changes after manufacture and must not be forgeable → **eFuse/OTP** or a write-protected flash region.
- It is constant for a firmware version → \`const\` data in **flash** alongside the code.`,
      },

      {
        t: 'exercise',
        prompt: `A flash page currently holds the byte \`0xC3\` at some address. Without erasing, firmware programs \`0x5A\` to the same address. What byte is read back? Answer in hex.`,
        hints: [
          'Start with direction. Which way can a program operation move a bit, and which way needs an erase?',
          'Go through the byte bit by bit. A bit ends up 1 only if it was 1 before and the new value also has a 1 there.',
          'That rule is a bitwise AND of the old and new values. Write both values in binary and AND them.',
        ],
        answer: { type: 'text', accept: ['^\\s*(0x)?42h?\\s*$'], nudge: 'Write 0xC3 and 0x5A in binary and AND them.' },
        solution: `Write both values in binary: \`0xC3 = 1100 0011\` and \`0x5A = 0101 1010\`. Programming can only clear bits, so a bit stays 1 only where both have a 1. That's an AND → \`0100 0010 = 0x42\`. What you read back is neither the old value nor the new one.`,
      },

      `## Going further: a counter that can't be rolled back

You must store a monotonic counter (one that only ever goes up) that an attacker with flash-write access cannot
roll back, using only eFuse bits (each bit burns 0 → 1 once). You have 32 spare bits. How do you encode the counter,
how many increments do you get, and what does that tell you about how often the counter may be bumped?

Answer: use unary encoding. The counter is the number of burned bits, which gives 32 increments in total.

Why not binary, which would give more values? Because an attacker, or a bug, could only ever set more bits, and
binary values don't increase monotonically when bits are added.

Thirty-two increments is a budget for security-critical firmware revisions, not for every build. Real anti-rollback
schemes work this way.`,
    ],
    quiz: [
      {
        q: 'After a watchdog reset with power maintained, an uninitialised region of SRAM that the startup code does not touch will contain:',
        kind: 'arch',
        choices: [
          {
            t: 'Whatever it held before the reset',
            ok: true,
            why: "A reset doesn't remove power from the cells, and no code has overwritten them.",
          },
          {
            t: 'All zeros, because hardware clears RAM on every reset',
            why: "The zeroing you're thinking of is done by startup code, and only for .bss. The hardware doesn't clear memory.",
          },
          {
            t: 'All 0xFF, the same as erased flash',
            why: '0xFF is the erased state of flash cells. Those work on a different physical principle from SRAM.',
          },
        ],
      },
      {
        q: 'Why can a single byte in flash not simply be overwritten with a new value?',
        kind: 'concept',
        choices: [
          {
            t: 'Programming only turns 1s into 0s; getting 1s back needs a block erase',
            ok: true,
            why: 'The physics of the cell is asymmetric: the two directions need different operations. That forces you to erase before you write, a whole block at a time.',
          },
          {
            t: 'Flash is read-only once the factory has programmed it',
            why: 'That describes mask ROM. Flash gets reprogrammed every time you download firmware.',
          },
          {
            t: 'The CPU has no store instruction that can target a flash address',
            why: 'The limitation is in the memory cells and the sequence the flash controller requires. The instruction set has nothing to do with it.',
          },
        ],
      },
      {
        q: 'On an ESP32, an interrupt handler crashes only when it fires during a flash write. The handler is an ordinary C function. Most likely cause?',
        kind: 'arch',
        choices: [
          {
            t: 'Its code is in cache-mapped flash, which cannot be read during the write',
            ok: true,
            why: 'The cache is disabled during the write, so the CPU has nowhere to fetch the handler from. Code that must run during flash operations has to be placed in internal RAM.',
          },
          {
            t: 'Flash writes disable all interrupts, so the handler was entered in an illegal state',
            why: "If interrupts were disabled, the handler wouldn't be entered at all and there would be nothing to crash. But it is entered. Ask what it needs in order to execute.",
          },
          {
            t: 'The handler uses too much stack, and flash writes leave less stack available',
            why: "A stack problem wouldn't line up so specifically with flash writes. Look for something that changes only while the write is in progress.",
          },
        ],
      },
      {
        q: 'Which data belongs in eFuse/OTP rather than ordinary flash?',
        kind: 'security',
        choices: [
          {
            t: 'The digest of the public key used to verify firmware',
            ok: true,
            why: 'Nobody who can rewrite flash should be able to replace it, and one-time memory gives you that property.',
          },
          {
            t: "The user's Wi-Fi password, so that it survives a factory reset",
            why: "A password changes over the product's life, and one-time memory can't be rewritten.",
          },
          {
            t: 'A boot counter incremented at every power-up',
            why: 'Each increment uses up bits that never come back. A few dozen spare one-time bits would be gone within days.',
          },
        ],
      },
      {
        q: 'A 4 KB sector rated for 100,000 erase cycles stores 8-byte records appended one after another, erasing only when full. Roughly how many records can be written before the rating is reached?',
        kind: 'code',
        choices: [
          {
            t: '51 million',
            ok: true,
            why: 'A 4 KB sector holds 512 records of 8 bytes, and each fill costs one erase. So 512 records per fill × 100,000 erases = 51.2 million.',
          },
          {
            t: '100,000 records',
            why: 'That assumes one erase per record. Appending gets you hundreds of records out of each erase.',
          },
          {
            t: '512 records',
            why: "That's how many records fit in one fill of the sector, before the first erase is even needed.",
          },
        ],
      },
      {
        q: 'A bootloader keeps a "boot attempts" counter in one flash byte. The byte is erased to `0xFF` once, and after each failed boot the code programs it with a new value **without erasing**. Which sequence of values can be stored correctly this way?',
        kind: 'code',
        choices: [
          {
            t: '`0xFF`, `0xFE`, `0xFC`, `0xF8`',
            ok: true,
            why: 'Every step only turns 1s into 0s, and programming can do that without an erase. Clearing one more bit per attempt, eight attempts fit in the byte.',
          },
          {
            t: '`0x00`, `0x01`, `0x02`, `0x03`',
            why: 'Look at the step from 0x01 to 0x02. It needs bit 1 to become 1 again. Work out old AND new for that step.',
          },
          {
            t: '`0xFF`, `0xFE`, `0xFD`, `0xFC`',
            why: 'Check the step from 0xFE to 0xFD. Bit 0 would have to go from 0 back to 1. What does the cell hold afterwards?',
          },
        ],
      },
      {
        q: 'What does "execute in place" mean?',
        kind: 'concept',
        choices: [
          {
            t: 'The CPU fetches instructions straight from non-volatile memory',
            ok: true,
            why: "This is the normal mode for internal MCU flash. It saves RAM, because the code doesn't have to be copied there first.",
          },
          {
            t: 'The code is position-independent and can run from any address',
            why: 'Position independence is about how addresses are encoded in the code. It says nothing about which memory holds that code.',
          },
          {
            t: 'Interrupts are disabled while the code runs',
            why: 'Masking interrupts has nothing to do with where instructions are fetched from.',
          },
        ],
      },
    ],
  },
] satisfies Lesson[];
