// Microcontroller architecture, part C: DMA and data converters, boot, memory maps and linker scripts.
import type { Lesson } from '../../core/types.ts';

const R = String.raw;

export default [
  // ───────────────────────────────────────────────────────────────── 9
  {
    id: 'mcu-dma-adc',
    title: 'DMA, ADC and DAC peripherals',
    minutes: 45,
    summary:
      'How data gets moved without the CPU doing the work, and the digital side of analogue conversion: how a SAR converter spends its clock cycles and who tells it when to start.',
    skills: ['mcu-sk-dma-adc'],
    blocks: [
      `## Why data is moved without the CPU

In the interrupts lesson, the handler picked up each byte or sample as it arrived. That works well until the data
comes in a fast, steady stream. Then one interrupt per item starts to cost real processor time, and a single late
interrupt loses data.

Let's put numbers on it. Take an ADC that must sample a vibration sensor at 100 kHz and a UART that receives a
921,600 baud stream. With one interrupt per sample and one per byte, the CPU takes about 190,000 interrupts a
second. Each one costs roughly a microsecond of entry, exit and handler, so a fifth of the processor goes into
moving single words from a register to an array. And one long critical section anywhere in the firmware loses data.

What you want is for the hardware to do the copying itself. That's **direct memory access (DMA)**: data moves
between a peripheral and memory without the CPU executing instructions for each item.

The second half of this lesson covers the digital side of the ADC and the DAC.`,

      `## How a DMA controller works

A **DMA controller** is a small bus master, meaning it can drive reads and writes on the bus the way the CPU does.
You give it a source address, a destination address, a count and a trigger. Each time the trigger fires (a
peripheral saying "I have data" or "I need data"), the controller performs one read and one write on the bus by
itself, adjusts the addresses, and decrements the count.

The CPU isn't interrupted until the count reaches zero, or half-way if you ask for that too.

A channel's configuration is always the same handful of fields:

| Field | UART receive example | ADC example |
|---|---|---|
| Source address | UART data register (fixed) | ADC result register (fixed) |
| Destination address | buffer in RAM (incrementing) | sample array in RAM (incrementing) |
| Transfer width | 8 bits | 16 or 32 bits |
| Count | buffer length | number of samples |
| Trigger | "receive data available" | "conversion complete" |
| Mode | circular, or one-shot | circular with half/full interrupts |

The last row needs explaining. In one-shot mode the transfer stops when the count runs out. **Circular mode**
wraps the destination back to the start instead, which gives you a ring buffer that the hardware fills
continuously.

Circular mode pairs with **half-transfer and transfer-complete interrupts**. One fires when the buffer is half
full and the other when it's full, so your firmware can process one half of the buffer while the hardware fills
the other.

### What it costs you

DMA puts a second writer into your memory, and the compiler knows nothing about it. That has several
consequences, and each one is a bug you can write without the compiler or any bounds check noticing.

- **Ownership.** While a transfer is active, the buffer belongs to the hardware. If you read the half that is
  being filled, you get a mixture of old and new samples. For every buffer, decide which side owns which part
  at which time.
- **Lifetime.** Suppose the buffer is on the stack of a function, and the function returns while DMA is still
  running. The hardware keeps writing to that address, so you now have stack corruption driven by hardware.
  DMA buffers have to be static, or otherwise outlive the transfer.
- **Length.** The controller writes exactly *count* items. A count larger than the buffer is a buffer overflow
  that no bounds check sees. On a system with no MMU it will overwrite whatever follows.
- **Caches.** On cores with a data cache (Cortex-M7 class and above, application processors), the CPU may read
  a stale cached copy of memory that DMA has changed. It works the other way too: DMA may transmit stale RAM
  because the new data is still in the cache. Drivers must flush before a transmit and invalidate after a
  receive, and buffers must be aligned to cache lines. The Cortex-M4 and M0+ in this course have no data cache,
  so the problem doesn't arise there. It will arise on the next chip you use.
- **Variable-length input.** DMA counts items. It doesn't know where a message ends. For UART reception,
  combine it with an idle-line or timeout interrupt, then work out how many bytes arrived from the remaining
  count.`,

      {
        t: 'ascii',
        caption:
          'DMA receiving UART bytes into a circular buffer. The CPU only runs at the half and full marks, and when the line goes idle.',
        text: R`   UART RX reg ──(trigger: byte ready)──► DMA ──► buf[0] buf[1] ... buf[31] | buf[32] ... buf[63]
                                                  └────── first half ──────┘ └──── second half ────┘
   half interrupt : CPU may read buf[0..31]   (hardware is writing buf[32..63])
   full interrupt : CPU may read buf[32..63]  (hardware has wrapped to buf[0])
   idle interrupt : bytes received so far = 64 - DMA_remaining_count`,
      },

      {
        t: 'figure',
        caption:
          'Ownership over time in the vibration-sensor design at the end of this lesson: while DMA fills one 256-sample half, the CPU processes the other. Box widths for the processing are illustrative.',
        svg: `<svg viewBox="0 0 640 240" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <g stroke="var(--muted)" stroke-dasharray="4 4" fill="none">
    <path d="M235 34 V172 M350 34 V172 M465 34 V172 M580 34 V172"/>
  </g>
  <text x="235" y="26" text-anchor="middle" fill="var(--link)">half</text>
  <text x="350" y="26" text-anchor="middle" fill="var(--link)">full</text>
  <text x="465" y="26" text-anchor="middle" fill="var(--link)">half</text>
  <text x="580" y="26" text-anchor="middle" fill="var(--link)">full</text>
  <text x="10" y="71">DMA writes</text>
  <text x="10" y="136">CPU reads</text>
  <g fill="var(--surface)" stroke="var(--sig1)" stroke-width="1.5">
    <rect x="120" y="50" width="115" height="32"/><rect x="235" y="50" width="115" height="32"/>
    <rect x="350" y="50" width="115" height="32"/><rect x="465" y="50" width="115" height="32"/>
  </g>
  <text x="177" y="71" text-anchor="middle">half A</text>
  <text x="292" y="71" text-anchor="middle">half B</text>
  <text x="407" y="71" text-anchor="middle">half A</text>
  <text x="522" y="71" text-anchor="middle">half B</text>
  <g fill="var(--surface)" stroke="var(--sig2)" stroke-width="1.5">
    <rect x="237" y="115" width="84" height="32"/><rect x="352" y="115" width="84" height="32"/>
    <rect x="467" y="115" width="84" height="32"/>
  </g>
  <text x="279" y="136" text-anchor="middle">process A</text>
  <text x="394" y="136" text-anchor="middle">process B</text>
  <text x="509" y="136" text-anchor="middle">process A</text>
  <path d="M120 180 H580" stroke="currentColor" fill="none"/>
  <text x="120" y="200" text-anchor="middle">0</text>
  <text x="235" y="200" text-anchor="middle">2.56 ms</text>
  <text x="350" y="200" text-anchor="middle">5.12 ms</text>
  <text x="465" y="200" text-anchor="middle">7.68 ms</text>
  <text x="580" y="200" text-anchor="middle">10.24 ms</text>
  <text x="320" y="228" text-anchor="middle" fill="var(--muted)">Each half must be processed before DMA comes back to it.</text>
</svg>`,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'A UART receive channel runs in circular mode over a 64-byte buffer, starting at `buf[0]`. The idle-line interrupt fires before the half-way mark, and the remaining count reads 40. How many bytes have arrived?',
            kind: 'code',
            choices: [
              {
                t: '24',
                ok: true,
                why: 'The controller counts down from 64, so the bytes written are 64 minus what remains: 64 − 40 = 24, sitting in buf[0] to buf[23].',
              },
              {
                t: '40',
                why: 'That number is what the controller still has left to write, so it counts the empty slots, not the bytes received.',
              },
              {
                t: '64',
                why: 'The whole buffer is only full once the count reaches zero, and the full interrupt would have fired first.',
              },
              {
                t: '104',
                why: 'Adding the two numbers mixes the buffer size with the slots still to fill. The count only ever goes down from the buffer length.',
              },
            ],
          },
          {
            q: 'A one-shot DMA receive is configured with a count of 128 into `static uint8_t rx[100];`. A sender transmits 128 bytes. What happens?',
            kind: 'security',
            choices: [
              {
                t: 'The last 28 bytes land in whatever follows rx in RAM',
                ok: true,
                why: 'DMA writes exactly count items. The 28 extra bytes go past the end of the array and overwrite its neighbours, which is the overflow the lesson says no bounds check sees.',
              },
              {
                t: 'The controller stops at 100 bytes, the size of the array',
                why: 'The controller has no idea how large the array is. It only knows the count it was given, and it writes exactly that many items.',
              },
              {
                t: 'The core faults on the first write past the array',
                why: 'With no memory protection configured, a store just past an array is an ordinary store to valid RAM, so nothing traps it.',
              },
              {
                t: 'The compiler warns that 128 does not fit in 100',
                why: 'The count is a value written into a peripheral register at run time. The compiler cannot connect it to the array it describes.',
              },
            ],
          },
        ],
      },

      {
        t: 'callout',
        kind: 'decision',
        title: 'Polling, interrupt per item, or DMA?',
        md: `You now have three ways to get data in and out. Here's when each one fits:

- **Polling**: use it when the data rate is low and the loop is fast, or when simplicity matters most (bootloaders).
- **Interrupt per item**: good for up to a few tens of kilohertz of events, or when each item needs a decision.
- **DMA**: for steady streams faster than that, or any stream where a single missed deadline corrupts the data (audio, ADC sampling, high-speed serial, driving LED strips).

DMA is the hardest of the three to debug. Do not reach for it until the arithmetic says the interrupt version cannot work.`,
      },

      {
        t: 'worked',
        title: 'Sizing a circular DMA buffer for a 921,600 baud UART',
        problem:
          'The UART from the start of this lesson receives a continuous stream at 921,600 baud with 8 data bits, no parity and one stop bit, so each byte takes 10 bit times on the wire. DMA receives into a circular buffer with half and full interrupts. Your main loop can be held up for at most 5 ms before it gets to a half that is ready. How large must the buffer be, and how many interrupts per second does the CPU then take?',
        steps: [
          {
            ask: 'How many bytes per second arrive?',
            md: 'Each byte costs 10 bit times (start bit, 8 data bits, stop bit). 921,600 / 10 = **92,160 bytes per second**.',
          },
          {
            ask: 'How many bytes arrive during the worst 5 ms delay?',
            md: "92,160 B/s × 0.005 s = **460.8 bytes**. While the CPU is late, the hardware keeps filling the other half. If that half is smaller than this, the hardware wraps onto data the CPU hasn't read yet.",
          },
          {
            ask: 'Which half size do you choose, and how long does each half give the CPU?',
            md: 'Round up with some margin: **512 bytes per half, a 1024-byte buffer**. Filling one half takes 512 / 92,160 = **5.56 ms**, and that is the deadline for processing the other half. It beats the 5 ms worst case by about 0.56 ms.',
          },
          {
            ask: 'How many interrupts per second does the CPU take now?',
            md: 'One per half: 92,160 / 512 = **180 interrupts per second**, against 92,160 with one interrupt per byte.',
          },
          {
            ask: 'What about a message that ends part-way through a half?',
            md: 'Enable the idle-line interrupt as well, and work out how many bytes arrived from the remaining count, as in the circular-buffer diagram above.',
          },
        ],
        takeaway:
          'Size each half from the longest time the CPU can be late, not from the average. Then check the margin: here 5.56 ms of fill time covers a 5 ms worst case. If the worst case grows, the buffer has to grow with it.',
      },

      `## The SAR ADC as a peripheral

The electronics section covered references, resolution and quantisation. Here we look at what the converter does
with its clock, because that decides how you configure it.

Most MCU ADCs are **successive-approximation (SAR)** converters. A SAR converter finds the answer by trying
values and narrowing down, in four steps:

1. **Sample.** A switch connects the selected input pin to a small internal capacitor for a period called the
   *sample time*.
2. **Hold.** The switch opens. The voltage now sitting on the capacitor is the thing to be measured.
3. **Convert.** This is a binary search, one bit per ADC clock. An internal DAC is set to half scale, and a
   comparator says whether the held voltage is above or below it. That decides the top bit. Next the DAC tries
   three quarters or one quarter, which decides the next bit, and so on. An N-bit result takes about N clock
   cycles.
4. **Result.** The code is written to the data register and a "done" flag is set.

The table below follows one conversion through step 3.`,

      {
        t: 'ascii',
        caption:
          'A 4-bit successive approximation of an input at 0.69 × Vref. Each step keeps or drops one bit. The result is 1011 = 11/16 = 0.6875.',
        text: R`  step  trial code  DAC output   input >= DAC?   bit kept
  ────  ──────────  ───────────  ──────────────  ────────
   1     1000       0.5000 Vref   yes             1
   2     1100       0.7500 Vref   no              0
   3     1010       0.6250 Vref   yes             1
   4     1011       0.6875 Vref   yes             1`,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'Run the same 4-bit search for an input at 0.30 × Vref. Which code does it end on?',
            kind: 'concept',
            choices: [
              {
                t: '0100',
                ok: true,
                why: 'Step 1 tries 0.5 (input below, bit 0), step 2 tries 0.25 (above, keep 1), step 3 tries 0.375 (below, 0), step 4 tries 0.3125 (below, 0). The result 0100 is 4/16 = 0.25 × Vref, the largest code not above the input.',
              },
              {
                t: '0101',
                why: 'That code stands for 0.3125 × Vref, which is above the input. The last comparison rejects it, so its bit is dropped.',
              },
              {
                t: '0011',
                why: 'Setting the two low bits assumes the search builds up from the bottom. A SAR decides the top bit first, and 0.30 is above a quarter, so the second bit is kept.',
              },
              {
                t: '1100',
                why: 'The first trial is half scale, and the input is below it, so the top bit is cleared on step 1 and stays cleared.',
              },
            ],
          },
        ],
      },

      `### Sample time

How long should step 1 last? The sampling capacitor charges through the source's output resistance plus the
internal switch resistance. A resistance charging a capacitor is an RC circuit, so the voltage approaches its
final value gradually, at a rate set by the time constant τ.

To settle within half an LSB of an N-bit converter, the capacitor needs about (N + 1) × ln 2 time constants. For
12 bits that's roughly 9 τ.

Now picture a high-impedance source, such as a 100 kΩ divider, with too short a sample time. The capacitor never
finishes charging. The readings come out low and noisy, and they depend on which channel was converted *before*,
because the capacitor still holds part of the previous channel's voltage.

There are three fixes: lengthen the sample time, lower the source impedance, or add a capacitor at the pin that
is much larger than the sampling capacitor.

### Triggers and references

Something has to tell the converter when to start, and something has to define what full scale means.

- **Software trigger**: you write a start bit and wait for done. The sample instant has the jitter of your code.
- **Hardware trigger**: a timer event starts each conversion, so the sample instants are exact to a clock cycle.
  Signal processing needs this. Pair it with DMA and the whole acquisition runs with no CPU involvement.
- **Reference**: the code is a ratio to V_ref. A reference tied to the supply moves with the supply. An internal
  or external reference does not. The MSPM0L2228 has a VREF module. Whether to use it, the supply, or an
  external reference is a board-level decision, and the available voltages are in the datasheet.

### Platform notes

- The MSPM0L2228 ADC is 12-bit, 1.68 Msps, with up to 26 external channels (TI datasheet SLASF94A, Features, p.1).
  The original ESP32 has two 12-bit SAR ADCs with 18 channels in total (ESP32 Series Datasheet v5.3, section 4.9.1).
- The MAX78000 ADC resolution is a datasheet item this course has not verified (Analog Devices' site could not be
  read when the facts were checked), so look it up. The MSDK driver shows external inputs AIN0 to AIN3.
- On the original ESP32, the pins of ADC2 cannot be used for conversions while Wi-Fi is in use, because the radio
  uses that converter. Plan your analogue inputs on ADC1.
- A **DAC** is the reverse of an ADC: a register value sets an output voltage, code / 2^N × V_ref. You update it
  from software or, for waveforms, from a timer trigger with DMA feeding samples from a table. The output is a
  weak source and normally needs a buffer amplifier. Many MCUs have no DAC and use filtered PWM instead, so
  check the device header's peripheral list.`,

      {
        t: 'check',
        questions: [
          {
            q: 'An ADC referenced to a 3.3 V supply reads a fixed 1.20 V source as code 1489 (12-bit). The supply sags to 3.0 V while that source stays at 1.20 V. What code does it read now?',
            kind: 'circuit',
            choices: [
              {
                t: 'About 1638',
                ok: true,
                why: 'The code is the ratio of input to reference: 1.20 / 3.0 × 4096 ≈ 1638. A smaller full scale makes the same voltage a larger fraction of it, so the code rises.',
              },
              {
                t: 'Still 1489',
                why: 'That would hold with an independent reference. Here full scale is the supply, so when the supply moves, every code moves with it.',
              },
              {
                t: 'About 1354',
                why: 'That scales the code down by 3.0 / 3.3. The input has not changed but full scale shrank, so the code moves the other way.',
              },
              {
                t: 'Full scale, 4095',
                why: 'Full scale needs an input at or above the reference, and 1.20 V is well under 3.0 V.',
              },
            ],
          },
        ],
      },

      {
        t: 'predict',
        q: 'An ADC reads two channels in turn: channel A is a 3.0 V rail through a 1 MΩ / 1 MΩ divider (so 1.5 V), channel B is tied to ground. Sample time is at its shortest setting. What does channel A read?',
        choices: [
          {
            t: '1.5 V, the divider output, because an ADC input draws no current',
            why: 'For that to happen, the sampling capacitor would have to charge fully through 500 kΩ in a fraction of a microsecond.',
          },
          {
            t: 'Less than 1.5 V, pulled toward the previous channel',
            ok: true,
            why: "The capacitor starts at channel B's voltage, and it can't finish charging through such a high source resistance within the sample window.",
          },
          {
            t: "Exactly 0 V, because the capacitor keeps the previous channel's charge",
            why: 'Some charge does flow during the sample window, so the reading moves part of the way toward the true value. It does not stay where the previous channel left it.',
          },
        ],
        reveal:
          'Start with the resistance the ADC sees. From the pin, the two divider resistors are in parallel, so the source resistance is 500 kΩ. The sampling capacitance is a few picofarads plus pin capacitance, which makes τ several microseconds, and the capacitor needs nine of those to settle. The shortest sample time is nowhere near that. A 100 nF capacitor from the pin to ground acts as a charge reservoir and solves the problem. The cost is that the reading follows changes on the rail more slowly.',
      },

      {
        t: 'worked',
        title: 'Measuring an 8.4 V battery on a 3.3 V ADC without overloading the pin',
        problem:
          "You want to read a battery whose voltage can reach 8.4 V with a 12-bit ADC whose reference is 3.3 V. The pin must never see more than the reference, so you put a divider in front of it: R1 = 100 kΩ from the battery to the pin and R2 = 47 kΩ from the pin to ground. For the sample-time step, assume a sampling capacitance of 8 pF and an internal switch resistance of 1 kΩ. Those two are illustrative values; take the real ones from your part's datasheet.",
        steps: [
          {
            ask: 'What is the highest voltage the pin can see?',
            md: 'The divider ratio is R2 / (R1 + R2) = 47 / 147 = 0.3197. At 8.4 V the pin sits at 8.4 × 0.3197 = **2.69 V**, below the 3.3 V reference with about 0.6 V of margin.',
          },
          {
            ask: 'What source resistance does the ADC see?',
            md: 'Looking back from the pin, R1 and R2 are in parallel: 100 × 47 / 147 = **32.0 kΩ**. Add the 1 kΩ switch, and the sampling capacitor charges through 33.0 kΩ.',
          },
          {
            ask: 'How long must the sample time be for 12-bit settling?',
            md: 'τ = 33.0 kΩ × 8 pF = 264 ns. Nine time constants give 9 × 264 ns = **2.37 µs**. Choose the first sample-time setting at or above that.',
          },
          {
            ask: 'What if the part has no setting that long?',
            md: 'Add a capacitor from the pin to ground that is much larger than the 8 pF sampling capacitor, such as 100 nF. It recharges through the 32.0 kΩ divider with τ = 32.0 kΩ × 100 nF = 3.2 ms. That is fine for a battery, which changes over minutes, but it would smear a fast signal.',
          },
          {
            ask: 'The ADC returns 3333. What is the battery voltage?',
            md: 'Pin voltage = 3333 / 4096 × 3.3 V = 2.685 V. Battery voltage = 2.685 / 0.3197 = **8.40 V**.',
          },
        ],
        takeaway:
          "Work out the worst-case pin voltage before anything is connected, then size the sample time from the divider's parallel resistance. The divider also draws current all the time: 8.4 V / 147 kΩ ≈ 57 µA, which matters on a battery-powered device.",
      },

      {
        t: 'callout',
        kind: 'safe',
        title: 'Connecting a signal to an ADC pin',
        md: `An ADC input is an ordinary pin as far as its ratings go. A voltage above the supply or below ground drives current through the pin's protection structures and can damage the part.

- Measure the signal with a multimeter before you connect it, at its highest expected level, and work out what reaches the pin through any divider.
- Check that value against the datasheet's absolute maximum ratings and the ADC's input range for your exact part, not a similar one.
- Avoid driving the pin while the chip is unpowered: power the board before the signal source, or add a series resistor to limit the current.
- Where you can, try the circuit first with a current-limited bench supply standing in for the real source.`,
      },

      {
        t: 'callout',
        kind: 'mistake',
        title: 'Starting the next DMA transfer into a buffer the CPU is still reading',
        md: 'The pattern looks like this: you run a one-shot DMA into a buffer, then "process" it in main code, but the completion handler has already restarted the transfer into the same buffer. The data changes under the processing code. Use two buffers and swap them, or use circular mode with strict ownership of each half.',
      },

      {
        t: 'exercise',
        prompt: `A 12-bit SAR ADC is driven from a source whose resistance, together with the internal switch, is 20 kΩ. The sampling capacitance is 10 pF. Using the rule of 9 time constants for 12-bit settling, what is the minimum sample time in microseconds?`,
        hints: [
          'What kind of circuit do a resistance and the sampling capacitor form together, and what single number describes how fast it settles?',
          'The time constant is τ = R × C = 20,000 Ω × 10 × 10⁻¹² F. Keep track of the powers of ten as you multiply.',
          'You should get τ = 0.2 µs. The rule in the lesson says how many of these a 12-bit result needs, so multiply by that.',
        ],
        answer: { type: 'number', value: 1.8, tol: 0.05, unit: 'µs' },
        solution: `First find the time constant: τ = 20 kΩ × 10 pF = 200 ns. A 12-bit result needs nine of them, so 9 τ = **1.8 µs**. In practice you'd choose the next sample-time setting above that. For a real part, the capacitance and switch resistance are in the ADC section of its datasheet's electrical characteristics.`,
      },

      `## Putting it together: design the vibration-sensor acquisition

Go back to the vibration-sensor example at the start of this lesson: 100 kHz sampling, processed in blocks of 256
samples. Design the acquisition. State the trigger source, the DMA mode, the buffer size, which interrupts are
enabled, how many interrupts per second the CPU now takes, and how long the processing code has for each block
before data is overwritten. Try it before reading on.

Here is one design that works:

- A timer compare event at 100 kHz triggers the ADC, so the sample spacing is exact.
- DMA runs in circular mode into a 512-sample static buffer. That's two blocks of 256.
- The half and full interrupts are enabled, one per block.
- The CPU now takes 100,000 / 256 ≈ 391 interrupts per second instead of 100,000.
- Each block must be processed within 2.56 ms, which is the time the hardware takes to fill the other half.`,
    ],
    quiz: [
      {
        q: 'What does a DMA controller do when its trigger fires?',
        kind: 'arch',
        choices: [
          {
            t: 'Copies one item from source to destination without the CPU',
            ok: true,
            why: "That's the whole job. It's a bus master that copies one item each time the trigger fires, then counts down.",
          },
          {
            t: 'Raises an interrupt so that the CPU can copy the item to its destination',
            why: 'What you describe is interrupt-driven I/O, and that is the thing DMA is designed to replace.',
          },
          {
            t: 'Speeds up the peripheral clock so the data arrives sooner',
            why: 'DMA only moves data. It has no influence on clock rates, so the peripheral runs at the speed it always did.',
          },
        ],
      },
      {
        q: 'A function declares `uint8_t buf[64];` locally, starts a DMA receive into it, and returns. What is the consequence?',
        kind: 'security',
        choices: [
          {
            t: 'DMA keeps writing into stack memory that other functions now use',
            ok: true,
            why: 'The hardware only holds the raw address. It has no way of knowing that the stack frame has been released, so it carries on writing there.',
          },
          {
            t: 'The transfer is cancelled automatically when the function returns',
            why: 'Nothing links a C scope to a hardware channel. The transfer continues until its count expires or something stops it.',
          },
          {
            t: 'The compiler reports an error, because a local array cannot be given to hardware',
            why: "Passing a local array's address to a function is legal C, and the compiler can't see what the hardware does with that address later.",
          },
        ],
      },
      {
        q: 'How many comparator decisions does a 12-bit SAR conversion make after sampling?',
        kind: 'concept',
        choices: [
          {
            t: '12, one per result bit',
            ok: true,
            why: 'The conversion is a binary search, and a binary search over 4096 levels needs log2(4096) = 12 steps.',
          },
          {
            t: '4096, one per possible code',
            why: "That's how a counting (ramp) converter works. Successive approximation halves the search range at each step, so it needs far fewer decisions.",
          },
          {
            t: '1, the comparator outputs all bits at once',
            why: 'A single comparator gives you one bit of information per decision. Converting all at once would need one comparator per level.',
          },
        ],
      },
      {
        q: 'ADC readings of a high-impedance source change depending on which channel was converted previously. Which change addresses the cause?',
        kind: 'circuit',
        choices: [
          {
            t: 'Increase the sample time or add a capacitor at the pin',
            ok: true,
            why: 'Both changes let the sampling capacitor reach the source voltage, so it no longer keeps charge left over from the previous channel.',
          },
          {
            t: 'Increase the ADC resolution setting so the error falls below one count',
            why: 'More bits would measure the unsettled voltage more finely, but the voltage on the capacitor is still wrong.',
          },
          {
            t: 'Average more readings in software to cancel the error',
            why: 'Averaging reduces random noise. This error is systematic: it has the same sign every time, so the average is wrong by the same amount.',
          },
        ],
      },
      {
        q: 'Why trigger an ADC from a timer rather than from a software loop when the samples feed a digital filter?',
        kind: 'concept',
        choices: [
          {
            t: 'Sample spacing becomes exact; software jitter would act as noise',
            ok: true,
            why: 'A filter assumes evenly spaced samples. Any jitter in the sampling instant turns into noise in the sampled signal.',
          },
          {
            t: 'Software-triggered conversions have fewer valid bits',
            why: 'The converter produces the same number of result bits whichever way the conversion is started.',
          },
          {
            t: 'A timer trigger makes each conversion complete faster',
            why: 'Conversion time is set by the ADC clock and the sample time. What starts the conversion has no effect on how long it takes.',
          },
        ],
      },
      {
        q: "On which of this course's cores must a driver flush or invalidate a data cache around DMA transfers?",
        kind: 'arch',
        choices: [
          {
            t: 'Neither: they have no data cache',
            ok: true,
            why: 'The Cortex-M4 and M0+ here have no data cache. The hazard exists on cached cores such as the Cortex-M7 and application processors, so the habit matters when you move to those.',
          },
          {
            t: 'Both, on every transfer, because DMA bypasses the CPU',
            why: "A flush operates on a cache, and these two cores don't have one sitting between the CPU and RAM.",
          },
          {
            t: 'Only the Cortex-M0+, the smaller core',
            why: 'Think about which cores carry a data cache. The smallest core in the family is the least likely to have one, not the most.',
          },
        ],
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 10
  {
    id: 'mcu-boot',
    title: 'Reset, bootloaders and the first instruction',
    minutes: 50,
    summary:
      'What happens between the reset pin being released and main(): reset causes, ROM code, vector tables, second-stage bootloaders, and what each stage trusts.',
    skills: ['mcu-sk-boot'],
    blocks: [
      `## Why the boot sequence matters

Your program starts at \`main()\`, but the chip doesn't. Between power-on and \`main()\` a microcontroller passes
through a sequence of stages: the reset logic, code in mask ROM, usually a second-stage bootloader, and the
application's startup code. Each stage leaves evidence that it ran.

Why should you care about code that runs before yours? Because it's what lets you diagnose a board that doesn't
start. Say a freshly assembled board shows no LED and no serial output. The fault may be in the application, the
bootloader, the flash contents, the strapping resistors or the power supply. You can only narrow that down if you
know the stages and the evidence each one leaves.

## From reset to the first instruction

### Why the chip reset: reset causes

A **reset** forces the CPU and peripherals into a defined state. There are several things that can cause one, and
chips record *why* in a reset-cause register. Good firmware reads that register on every boot, because the cause
often points straight at the problem.

| Cause | Trigger | What it tells you |
|---|---|---|
| **Power-on reset (POR)** | Supply rising through a threshold | Normal start; RAM contents undefined |
| **Brown-out reset (BOR)** | Supply dipped below a threshold | Power integrity problem: weak regulator, load step, flat battery |
| **External reset** | Reset pin pulled low | Button, debugger, supervisor IC |
| **Watchdog reset** | Watchdog expired | Firmware hung or was too slow |
| **Software reset** | Firmware requested it | Deliberate: after an update, or a fatal-error handler |
| **Lockup / fault reset** | Unrecoverable CPU fault | Bug: bad pointer, stack overflow |

Only the first two remove or disturb power. After all the others, SRAM still holds its previous contents.

### What the CPU does first

Once reset is released, the CPU needs to know where to start. Each architecture defines a fixed first action:

- **Arm Cortex-M**: the core reads the 32-bit word at the start of the vector table into the main stack pointer,
  reads the next word into PC, and starts executing. No code has run yet at this point. The hardware did both
  loads.
- **RISC-V**: the core sets PC to an implementation-defined reset address and starts executing. Software must
  set up the stack pointer itself.
- **Xtensa (ESP32, ESP32-S3)**: the core starts at a fixed reset vector inside the mask ROM.

You met the vector table in the interrupts lesson as the list of handler addresses. On a Cortex-M its first two
entries also serve as the reset instructions, as the figure shows.`,

      {
        t: 'figure',
        caption:
          'The start of a Cortex-M vector table. Exceptions 4 to 6 exist only on ARMv7-M (for example Cortex-M4). On ARMv6-M (Cortex-M0+) those entries are reserved.',
        svg: `<svg viewBox="0 0 640 330" xmlns="http://www.w3.org/2000/svg" font-family="monospace" font-size="12" fill="currentColor">
  <g fill="none" stroke="currentColor" stroke-width="1.2">
    <rect x="150" y="20" width="260" height="290"/>
    <path d="M150 49 h260 M150 78 h260 M150 107 h260 M150 136 h260 M150 165 h260 M150 194 h260 M150 223 h260 M150 252 h260 M150 281 h260"/>
    <rect x="150" y="20" width="260" height="29" stroke="var(--sig1)" stroke-width="2"/>
    <rect x="150" y="49" width="260" height="29" stroke="var(--sig2)" stroke-width="2"/>
  </g>
  <text x="30" y="39">base + 0x00</text><text x="162" y="39">initial main stack pointer</text><text x="424" y="39" fill="var(--sig1)">loaded into SP at reset</text>
  <text x="30" y="68">base + 0x04</text><text x="162" y="68">1  Reset handler</text><text x="424" y="68" fill="var(--sig2)">loaded into PC at reset</text>
  <text x="30" y="97">base + 0x08</text><text x="162" y="97">2  NMI</text>
  <text x="30" y="126">base + 0x0C</text><text x="162" y="126">3  HardFault</text>
  <text x="30" y="155">base + 0x10</text><text x="162" y="155">4  MemManage</text><text x="424" y="155">ARMv7-M only</text>
  <text x="30" y="184">base + 0x14</text><text x="162" y="184">5  BusFault</text><text x="424" y="184">ARMv7-M only</text>
  <text x="30" y="213">base + 0x18</text><text x="162" y="213">6  UsageFault</text><text x="424" y="213">ARMv7-M only</text>
  <text x="30" y="242">base + 0x2C</text><text x="162" y="242">11 SVCall</text>
  <text x="30" y="271">+0x38, +0x3C</text><text x="162" y="271">14 PendSV, 15 SysTick</text>
  <text x="30" y="300">base + 0x40 ...</text><text x="162" y="300">16+ peripheral IRQs</text><text x="424" y="300">chip-specific</text>
</svg>`,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'Your firmware keeps a crash log in a RAM section that startup code does not clear. After which resets can that log still hold what was written before the reset?',
            kind: 'arch',
            choices: [
              {
                t: 'Watchdog and software resets',
                ok: true,
                why: 'Neither of these removes or disturbs power, so SRAM keeps its contents through the reset. Your startup code then decides what to do with them.',
              },
              {
                t: 'Power-on and brown-out resets',
                why: 'These are the two causes that remove or disturb the supply, so the RAM contents afterwards cannot be trusted.',
              },
              {
                t: 'None: a reset always clears RAM',
                why: 'A reset puts the CPU and peripherals into a defined state. It does not write to SRAM, so only a loss of power disturbs it.',
              },
              {
                t: 'Only an external reset from the pin',
                why: 'The reset pin is one of several causes that leave power alone. Limiting it to that one rules out others that behave the same way.',
              },
            ],
          },
        ],
      },

      {
        t: 'worked',
        title: 'Diagnosing a reset loop from the reset-cause register',
        problem:
          'A board restarts every few seconds on the bench. Its firmware reads the reset-cause register at every boot and keeps a small record in a RAM section that startup code does not clear: a magic word, a boot counter and the last few causes. It also logs a line just before it switches on a motor driver. After a minute, the record shows one power-on reset followed by six brown-out resets, and each reset comes straight after the motor line in the log.',
        steps: [
          {
            ask: 'What does the first entry tell you, and why does the record need a magic word?',
            md: 'A power-on reset is the normal start, and RAM is undefined after it. Firmware should trust the record only when the magic word is present, and initialise it otherwise. Without that check, the first boot would read random bytes as a counter.',
          },
          {
            ask: 'What does a brown-out reset mean here?',
            md: 'The supply dipped below the brown-out threshold. A software hang or a bad pointer would have been reported as a watchdog or fault reset, so the code is not the first suspect.',
          },
          {
            ask: 'Can you trust the record after a brown-out?',
            md: 'Only after checking it. Brown-out is one of the two causes that disturb power, so the RAM holding the record may have been disturbed too. Check the magic word (and a checksum, if you keep one) on every boot, and treat a damaged record as "unknown" instead of reading it as data.',
          },
          {
            ask: 'What does the timing point to, and what do you measure next?',
            md: 'A reset each time the motor turns on points at a load step pulling the supply down: a weak regulator, too little bulk capacitance, or a shared supply. Put an oscilloscope on the MCU supply pin, trigger on the motor enable, and see how far and for how long the rail falls.',
          },
          {
            ask: 'Which fix should you avoid?',
            md: 'Lowering or disabling the brown-out detector. It hides the symptom and leaves the CPU running, and writing flash, at a voltage it is not specified for. Fix the supply instead.',
          },
        ],
        takeaway:
          'Read the reset cause on every boot and keep it somewhere you validate before use. The cause tells you which stage to look at, which here is the power supply and not the code.',
      },

      `There's one detail in that table that catches people out. Every handler address in a Cortex-M vector table has
**bit 0 set**, so the stored value is odd. That bit marks Thumb state, which is the only instruction state a
Cortex-M has. The real address of the code is the value with bit 0 cleared. A table of even handler addresses is
not a valid image.

Where does the table sit? That's chip-specific:

- On the MSPM0L2228, flash starts at \`0x0000_0000\`, so the table of whatever is at the start of flash is the one
  the core uses at reset.
- On the MAX78000, address \`0x0000_0000\` is ROM. The ROM code runs first and then transfers control to the image
  in flash at \`0x1000_0000\`.

The table doesn't have to stay in one place, either. On cores that have it (the M4, and this M0+ too), a register
called **VTOR** holds the table's base address. That lets a bootloader hand over to an application whose table is
somewhere else.

### The stages of a boot

Almost every modern MCU boots in stages, and each stage loads or validates the next:

1. **Mask ROM (first stage).** This code is written at the factory and cannot be changed. It reads configuration
   (strapping pins, eFuses or a configuration flash region) and decides between "boot from flash" and "serial
   download mode". On chips with secure boot, it also verifies the next stage. Because it is immutable it is the
   **root of trust**: every later check relies on this one being correct.
2. **Second-stage bootloader.** This one lives in flash, so it can be replaced, and it's written by the vendor
   or by you. It chooses an application image (factory, or one of two update slots), may verify its signature,
   may decrypt it, and jumps to it.
3. **Startup code** (\`Reset_Handler\`, \`crt0\`). This is part of your application. It initialises RAM for C
   (that's the next lesson), sets up the clock, and calls \`main()\`.

### How the three platforms boot

**ESP32 family.** The ROM samples the **strapping pins** at reset. These are ordinary pins whose level at reset
selects a boot option (on the original ESP32: GPIO0, 2, 5, 12, 15). Here they choose between normal boot and
serial download mode.

In normal boot the ROM loads the second-stage bootloader from a fixed flash offset: **\`0x1000\` on the original
ESP32, \`0x0\` on ESP32-S3, C3 and C6**. The bootloader then reads the **partition table** (default offset
\`0x8000\`), selects an application partition (the factory app is at \`0x10000\` by default), maps its segments
through the flash cache, and jumps to it. With Secure Boot V2 the ROM verifies the bootloader's signature and the
bootloader verifies the application's.

**MAX78000.** ROM at \`0x0000_0000\` runs first, then the image at the start of flash (\`0x1000_0000\`). In the 2024
and 2025 eCTF, a MITRE-supplied bootloader occupied the first \`0xE000\` bytes of flash and team firmware was
linked at \`0x1000_E000\`. The ROM's own bootloader features and options are described in the device user guide.
Check there rather than assuming.

**MSPM0L2228.** Boot behaviour is governed by the **NONMAIN** configuration memory (\`BCR_CONFIG\` at
\`0x41C0_0000\`, \`BSL_CONFIG\` at \`0x41C0_0100\`). It sets the debug access policy, whether the ROM bootstrap
loader may be invoked, the mass-erase policy, and an optional application integrity check.

The boot configuration routine (BCR) is the first code after reset. It applies the debug policy and static write
protection, can check application flash with a 32-bit CRC, and can start the ROM bootstrap loader (BSL). The BSL
talks over UART or I2C and always requires a 256-bit password (TRM SLAU847F, sections 1.4.2 and 1.4.3).

Be clear about what that CRC gives you. A CRC detects corruption. It is not an authenticity check. TI also
supplies an optional MCUboot-based secure-boot stage (Customer Secure Code).

In the 2026 eCTF layout a bootloader occupies \`0x0000_0000\` to \`0x0000_5FFF\` and team firmware is linked at
\`0x0000_6000\`. Development boards arrive without that bootloader. Per the 2026 rules, you flash MITRE's insecure
bootloader with TI UniFlash through an XDS110 probe, put the board in update mode by holding S2 (PB21) during
reset (LED D1 on PB14 flashes red), and load firmware with the eCTF tools (\`uvx ectf hw <port> flash ...\`).`,

      {
        t: 'callout',
        kind: 'safe',
        title: 'Changing boot configuration without locking yourself out',
        md: `Boot configuration decides whether you can get back into a chip at all. On the MSPM0L2228, NONMAIN sets the debug access policy, whether the ROM bootstrap loader may run, and the mass-erase policy. eFuses can be written once and never cleared. Strapping pins pick the boot mode.

- Practise any change to NONMAIN, eFuses or secure-boot settings on a spare development board first, never on the only board you have.
- Before a write that closes a door (debug off, the BSL off, a fuse burned), confirm on that board that another way back in still works, and write the steps down.
- Change one setting at a time, read it back, and power-cycle to confirm the chip still boots and still accepts a new image.
- For the eCTF boards, follow the procedure in the rules (UniFlash through the XDS110 to load the bootloader, then update mode) instead of writing configuration memory by hand.`,
      },

      {
        t: 'check',
        questions: [
          {
            q: "An attacker replaces the application in an MSPM0L2228's flash and recomputes the 32-bit CRC that the boot configuration routine checks. Nothing else is configured. What happens at the next reset?",
            kind: 'security',
            choices: [
              {
                t: 'The new image boots',
                ok: true,
                why: 'A CRC detects accidental corruption. Anyone who can write the image can compute the matching CRC, so the check passes and the replacement runs.',
              },
              {
                t: 'The BCR rejects it as unsigned',
                why: 'The CRC check involves no key, so there is no signature for it to find missing. Authenticity needs a separate stage that verifies a signature.',
              },
              {
                t: 'The BSL asks for its 256-bit password',
                why: 'The password protects access to the bootstrap loader. A normal boot from flash does not go through it.',
              },
              {
                t: 'The chip falls back to the ROM loader',
                why: 'Falling back would need the check to fail. Here the attacker has made the stored CRC match the new image.',
              },
            ],
          },
        ],
      },

      {
        t: 'widget',
        name: 'boot-sequence',
        props: { platform: 'generic' },
        title: 'A generic boot chain',
        caption:
          'Step through the chain. At each stage ask yourself: what does this stage trust, and who could have changed it?',
      },
      { t: 'widget', name: 'boot-sequence', props: { platform: 'esp32' }, title: 'ESP32 boot' },
      { t: 'widget', name: 'boot-sequence', props: { platform: 'max78000' }, title: 'MAX78000 boot' },
      { t: 'widget', name: 'boot-sequence', props: { platform: 'mspm0l2228' }, title: 'MSPM0L2228 boot' },

      `## Worked example: decode the first eight bytes of an image

You can check a lot about an image from its first eight bytes, because those are the two words the core loads
at reset. Here is a hex dump of the start of a firmware binary built for the 2026 eCTF layout (linked at
\`0x0000_6000\`, SRAM \`0x2020_0000\` to \`0x2020_7FFF\`):

\`\`\`
00 80 20 20  C1 60 00 00  ...
\`\`\`

Cortex-M is little-endian, which means the least significant byte is stored first. Reading each group of four
bytes back to front, the first word is \`0x2020_8000\` and the second is \`0x0000_60C1\`. Now let's ask whether
each one makes sense.

- \`0x2020_8000\` is the initial stack pointer. It's exactly one past the end of the 32 KB SRAM. That looks out of
  range, but the stack is "full descending": the first push decrements SP to \`0x2020_7FFC\` and writes there. So
  the value is plausible.
- \`0x0000_60C1\` is the reset handler. Bit 0 is set, which is the Thumb marker. The code itself is at
  \`0x0000_60C0\`, and that's inside the team flash region that starts at \`0x6000\`. Also plausible.

What would a bad image look like? If the second word had been \`0x0000_00C1\`, the image was linked for address 0.
Started from \`0x6000\`, it would jump into the bootloader's region. This is the classic "application linked at
the wrong address" failure.`,

      {
        t: 'check',
        questions: [
          {
            q: 'An image meant for the 2026 eCTF layout starts with the bytes `00 00 02 20  C1 60 00 00`. Which word is wrong?',
            kind: 'arch',
            choices: [
              {
                t: 'The first: SP is beyond the SRAM',
                ok: true,
                why: 'The first word is 0x2002_0000, the top of a 128 KB RAM at 0x2000_0000. The MSPM0L2228 has 32 KB, so that address is outside every view of its SRAM, and the first push faults.',
              },
              {
                t: 'The second: bit 0 marks it as invalid',
                why: 'Bit 0 set is the Thumb marker that every Cortex-M vector must carry. A reset vector of 0x0000_60C1 points at code at 0x0000_60C0, inside the team region.',
              },
              {
                t: 'Neither: both values are plausible here',
                why: "Check each word against this chip's memory map, not a generic one. One of them was computed for a different part.",
              },
              {
                t: 'Both: the bytes are in big-endian order',
                why: "Read back to front, these bytes give the same kind of values as the lesson's example, so the byte order is right. The problem is one of the values.",
              },
            ],
          },
        ],
      },

      {
        t: 'predict',
        q: "A bootloader at the start of flash jumps to an application at `0x0000_6000` by loading the application's reset handler address and branching to it. It does not change VTOR or the stack pointer. The application runs, then enables a timer interrupt. What happens on the first timer interrupt?",
        choices: [
          {
            t: "The application's timer handler runs, because that image is now executing",
            why: "The CPU doesn't know which image is executing. It finds handlers through the vector table whose base it currently holds. Which table is that?",
          },
          {
            t: "The bootloader's handler for that interrupt number runs, or a fault occurs",
            ok: true,
            why: "Nobody told the core that the table moved, so it still indexes the bootloader's vector table. The application's handlers are never looked up.",
          },
          {
            t: 'Nothing: interrupts cannot occur after a bootloader jump',
            why: 'A branch is an ordinary instruction. Nothing about it disables interrupts, so the request is taken as normal.',
          },
        ],
        reveal:
          "A correct handover does four things, in this order. It disables and clears the interrupts the bootloader used. It sets VTOR to the application's table. It loads the main stack pointer from the application's first word. Then it jumps to the application's second word. If you miss the VTOR step, you get an application that works perfectly until its first interrupt, which is what makes this bug hard to spot.",
      },

      {
        t: 'figure',
        caption:
          'The four-step handover from a bootloader at 0x0000_0000 to an application at 0x0000_6000 (the 2026 eCTF layout), in the order given in the answer above.',
        svg: `<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs>
    <marker id="hoArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <text x="130" y="22" text-anchor="middle" fill="var(--muted)">flash</text>
  <rect x="20" y="34" width="220" height="84" fill="var(--surface)" stroke="var(--sig1)" stroke-width="1.5"/>
  <text x="30" y="56">0x0000_0000</text>
  <text x="30" y="80">bootloader vector table</text>
  <text x="30" y="104">and bootloader code</text>
  <rect x="20" y="134" width="220" height="104" fill="var(--surface)" stroke="var(--sig2)" stroke-width="1.5"/>
  <text x="30" y="156">0x0000_6000</text>
  <text x="30" y="180">word 0: application SP</text>
  <text x="30" y="204">word 1: Reset_Handler | 1</text>
  <text x="30" y="228">application code</text>
  <text x="290" y="64">1. Disable and clear its interrupts</text>
  <text x="290" y="114">2. VTOR = 0x0000_6000</text>
  <text x="290" y="164">3. MSP = word 0 of the app table</text>
  <text x="290" y="214">4. Jump to word 1 of the app table</text>
  <g stroke="currentColor" fill="none" marker-end="url(#hoArrow)">
    <path d="M284 110 L246 152"/>
    <path d="M284 160 L246 176"/>
    <path d="M284 210 L246 200"/>
  </g>
</svg>`,
      },

      {
        t: 'worked',
        title: 'Deciding whether a bootloader should jump to an image',
        problem: `A bootloader for the 2026 eCTF layout checks the first two words of the application slot before it hands over. Team firmware may occupy \`0x0000_6000\` up to (not including) \`0x0003_A000\`, and SRAM is linked at \`0x2020_0000\` to \`0x2020_7FFF\`. Three candidate slots start with these bytes:

\`\`\`
A:  00 80 20 20  C1 60 00 00
B:  FF FF FF FF  FF FF FF FF
C:  00 80 20 20  C1 00 00 00
\`\`\`

Which should it jump to, and what should it do with the rest?`,
        steps: [
          {
            ask: 'Which rules does a plausible pair of words have to pass?',
            md: 'The first word is the initial SP, so it must lie in SRAM, where one past the end (`0x2020_8000`) is allowed because the stack is full descending. The second word is the reset vector: bit 0 must be set, and the address with bit 0 cleared must lie in the team region, `0x0000_6000` to `0x0003_9FFF`.',
          },
          {
            ask: 'What does slot A give?',
            md: 'SP = `0x2020_8000`, the top of SRAM. Reset vector = `0x0000_60C1`: bit 0 set, code at `0x0000_60C0`, inside the team region. **A passes.**',
          },
          {
            ask: 'And slot B?',
            md: 'Both words are `0xFFFF_FFFF`, which is what erased flash typically reads as. That SP is nowhere near SRAM. **B fails**: there is no image in the slot.',
          },
          {
            ask: 'And slot C?',
            md: "The SP is fine, but the reset vector `0x0000_00C1` points at `0x0000_00C0`, inside the bootloader's own region. This image was linked for address 0. **C fails.**",
          },
          {
            ask: 'What should the bootloader do when a check fails?',
            md: "Stay in the bootloader, report why, and wait for a new image (on the eCTF boards, in update mode). Jumping anyway runs garbage on the bootloader's interrupts and stack, and can leave a board that only a debugger can recover.",
          },
        ],
        takeaway:
          'Two words are a cheap sanity check against an empty or mislinked slot. They prove nothing about who wrote the image: that needs a signature check, as the security callout below explains.',
      },

      {
        t: 'callout',
        kind: 'safe',
        title: 'Before you reflash a board that will not start',
        md: "When a board stops starting, the flash still holds the evidence. Read the reset cause and the first eight bytes of the image before you erase or reprogram anything, and keep a copy of a known-good image you can restore. On the 2026 eCTF boards, leave `0x0000_0000` to `0x0000_5FFF` alone unless you are reloading the bootloader through UniFlash: without it the board has no update mode.",
      },

      {
        t: 'callout',
        kind: 'mistake',
        title: 'Leaving a strapping pin to chance',
        md: "A strapping pin can float, or it can be pulled the wrong way by an attached circuit (an LED, a level shifter, a sensor's output). Either way, the ROM chooses download mode or the wrong flash voltage on some power-ups and not on others. Give every strapping pin a defined level with a resistor, and check that nothing else on the net overrides it during reset.",
      },

      {
        t: 'callout',
        kind: 'security',
        title: 'The boot chain is the security chain',
        md: `Each stage decides whether to run the next. If an attacker can replace any stage and the stage before it doesn't check, everything after it is under the attacker's control.

Ask three questions of every stage: **Who can write it? Who verifies it, with which key? Where is that key, and who can change that?** The chain must end in something immutable (ROM plus eFuses or locked configuration). The secure-boot lessons and the \`secure-boot-chain\` tool in the security section build directly on this.

Remember too that the ROM's serial download mode and the debug port are entry points. On a product they must be disabled or authenticated, and you verify that by trying them.`,
      },

      {
        t: 'callout',
        kind: 'decision',
        title: 'Do you need your own bootloader?',
        md: "Write one only if you need something the ROM and vendor bootloader don't give you: field updates over your own transport, image verification with your own keys, or A/B slots with rollback. A bootloader is the one piece of firmware you can't easily update. So it must be small, have no unbounded loops, and be reviewed more carefully than anything else you ship.",
      },

      {
        t: 'exercise',
        prompt: `An image for the MAX78000 linked at the start of flash (\`0x1000_0000\`, SRAM \`0x2000_0000\` with length \`0x20000\`) begins with these eight bytes:

\`\`\`
00 00 02 20  39 01 00 10
\`\`\`

What is the address of the first instruction the image executes? Answer in hex.`,
        hints: [
          'The image starts with two words. Which of them does the core load into PC at reset, and in what byte order are the words stored?',
          'Assemble each group of four bytes as a little-endian 32-bit word. That means the last byte of the group is the most significant.',
          'The second word comes out as 0x10000139. What does bit 0 mean in a Cortex-M vector, and is it part of the address?',
        ],
        answer: {
          type: 'text',
          accept: ['^\\s*(0x)?1000_?0138h?\\s*$'],
          nudge: 'Clear the Thumb bit of the reset vector.',
        },
        solution: `Read the bytes as two little-endian words. The first word is \`0x2002_0000\`, the initial stack pointer (the top of the 128 KB SRAM). The second word is \`0x1000_0139\`, the reset vector. Clearing bit 0 (the Thumb marker) gives the address of the first instruction: **\`0x1000_0138\`**.`,
      },

      `## Putting it together: a silent ESP32 board

A board based on an original ESP32 module prints nothing from the application, but a terminal on UART0 at the
ROM's baud rate shows a short message after every reset. Write a decision procedure with at most five checks that
separates these four faults:

- (a) a strapping pin holding the chip in download mode
- (b) the bootloader missing or at the wrong offset
- (c) the partition table missing
- (d) the application image invalid

For each one, say which stage emits the evidence. Work it out before you read the answer below.

The idea is to follow the boot chain in order and see how far it gets:

- The ROM message states the boot mode. That settles (a).
- If the ROM reports a flash read or checksum failure, suspect (b). On this chip the bootloader must be at
  \`0x1000\`, not \`0x0\`.
- If the second-stage bootloader's own log appears and then complains about partitions, it's (c).
- If the bootloader lists partitions and then rejects the image, it's (d).`,

      {
        t: 'refs',
        items: [
          {
            title: 'ESP-IDF: partition tables',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-guides/partition-tables.rst',
          },
          {
            title: 'ESP-IDF: Secure Boot V2',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/security/secure-boot-v2.rst',
          },
          {
            title: 'TI MSPM0 SDK: boot configuration options for the L2228',
            url: 'https://github.com/TexasInstruments/mspm0-sdk/blob/main/examples/nortos/LP_MSPM0L2228/boot_manager/customer_secure_image_with_bootloader/boot_config.h',
          },
          {
            title: '2026 eCTF reference design linker script',
            url: 'https://github.com/ectfmitre/2026-ectf-insecure-example/blob/release/firmware/firmware.ld',
          },
          {
            title: 'MITRE eCTF 2026 rules: bootloader (UniFlash, update mode, eCTF tools)',
            url: 'https://rules.ectf.mitre.org/2026/system/bootloader.html',
          },
          {
            title: 'TI: MSPM0 L-Series Technical Reference Manual (SLAU847)',
            url: 'https://www.ti.com/lit/pdf/slau847',
            note: 'Sections 1.4.2 (BCR, NONMAIN security settings) and 1.4.3 (BSL).',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'What are the first two things a Cortex-M core does when reset is released?',
        kind: 'arch',
        choices: [
          {
            t: 'Loads SP from the first word of the vector table and PC from the second',
            ok: true,
            why: 'The hardware does both loads by itself, before any instruction has executed.',
          },
          {
            t: 'Executes the instruction at address 0, which sets up the stack',
            why: "Some other architectures do start that way. On this one, address 0 of the table holds data, so there's no instruction there to execute.",
          },
          {
            t: 'Copies initialised data from flash to RAM',
            why: 'That copy happens later. Startup code does it, and startup code is software in your image, so it cannot be the first thing the core does.',
          },
        ],
      },
      {
        q: 'On an original ESP32, the second-stage bootloader was flashed at offset `0x0`. What will happen?',
        kind: 'arch',
        choices: [
          {
            t: 'The ROM reads 0x1000, finds no valid image, and boot fails',
            ok: true,
            why: "The ROM fixes the offset, and it differs between the original ESP32 and the S3/C3/C6. A bootloader at the other chip's offset is never found.",
          },
          {
            t: 'It boots normally, because the ROM searches the flash for a bootloader header',
            why: "The ROM doesn't search. It reads from one fixed offset, and that offset depends on the chip.",
          },
          {
            t: 'The partition table is used instead to locate it',
            why: "It's the second-stage bootloader that reads the partition table, and that bootloader hasn't been loaded yet.",
          },
        ],
      },
      {
        q: 'Firmware reads the reset-cause register at boot and finds "brown-out". What should you investigate?',
        kind: 'circuit',
        choices: [
          {
            t: 'The power supply: regulator, load transients, battery',
            ok: true,
            why: 'A brown-out reset means the supply voltage fell below the detector threshold, so the place to look is whatever supplies the power.',
          },
          {
            t: 'An infinite loop in the main code that stopped the watchdog being fed',
            why: 'A hang does end in a reset, but it is a watchdog reset, and the register reports that as a different cause.',
          },
          {
            t: 'A null-pointer dereference',
            why: 'A bad pointer produces a fault or lockup reset. Brown-out is about the supply voltage, which a pointer bug does not change.',
          },
        ],
      },
      {
        q: 'Why is the mask ROM called the root of trust?',
        kind: 'security',
        choices: [
          {
            t: 'It cannot be modified, and every later check depends on it',
            ok: true,
            why: "Trust has to start from something an attacker can't replace, and every check after it is only as good as that first one.",
          },
          {
            t: "It contains the application's encryption keys, which never leave the chip",
            why: "Mask ROM is identical on every chip of that type, so secrets that belong to one device can't live there.",
          },
          {
            t: 'It runs at the highest clock speed',
            why: 'Trust is about who can alter the code. How fast the code runs has nothing to do with it.',
          },
        ],
      },
      {
        q: 'A vector table entry reads `0x0800_0200`. On a Cortex-M this is:',
        kind: 'arch',
        choices: [
          {
            t: 'Invalid as a handler address, because bit 0 is clear',
            ok: true,
            why: 'Bit 0 must be 1 to indicate Thumb state. If the core branches to an even address through a vector, it faults.',
          },
          {
            t: 'A valid entry for a handler whose code is located at 0x0800_0200',
            why: 'The code might well be there, but the stored vector must carry the state bit. A correct entry for that code would be the odd value one higher.',
          },
          {
            t: 'The initial stack pointer',
            why: 'Only the very first entry of the table is a stack pointer, and a stack pointer would point into RAM, not flash.',
          },
        ],
      },
      {
        q: 'What must a bootloader do before jumping to an application whose vector table is not at the default location (on a core that has VTOR)?',
        kind: 'code',
        choices: [
          {
            t: "Set VTOR to the application's table and load its initial stack pointer",
            ok: true,
            why: "If it skips these, exceptions keep using the bootloader's table and the application starts on the bootloader's stack.",
          },
          {
            t: "Erase its own vector table so the application's is used instead",
            why: 'At the next reset the core reads that table again. If the bootloader has erased it, the device is bricked.',
          },
          {
            t: 'Copy the application to address 0',
            why: 'An application is linked for its own address and executes in place. Copying it somewhere else would break every absolute address inside it.',
          },
        ],
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────── 11
  {
    id: 'mcu-memory-map-linker',
    title: 'Memory maps and linker scripts',
    minutes: 55,
    summary:
      'How the build decides which address every function and variable gets, why initialised variables exist twice, and how to read the map file that records all of it.',
    skills: ['mcu-sk-linker'],
    blocks: [
      `## What the linker script decides

When you write \`int threshold = 50;\`, you never say where in memory that variable lives. Something in the build
has to decide. That something is the linker, and it follows a file called the **linker script**, which tells it
which memory regions the chip has and which part of the program goes into each.

Together with the startup code from the last lesson, the linker script determines the address of every function
and variable, and the contents of RAM when \`main\` starts. That matters because faults that come from it look
like C bugs and aren't. Here are three examples. We'll come back and explain each one later in the lesson.

1. The build succeeds, but the board stops working after a 20 KB lookup table is added.
2. A global \`int threshold = 50;\` reads as garbage at start-up, while \`static int count;\` is fine.
3. The same source runs on the MAX78000 but hard-faults before \`main\` on the MSPM0 after the MAX78000 linker script is reused.`,

      `## From memory map to running program

### The memory map

A 32-bit CPU can address 4 GB. A microcontroller populates only a tiny part of that, at addresses chosen by the
chip designer. The **memory map** is the table of what lives where.

Here are the parts of the map that matter to a program, for the three chips in this course.`,

      {
        t: 'ascii',
        caption:
          'The regions that matter to a program on the three course platforms (taken from the vendor SDK headers and linker files listed in the references)',
        text: R`                     MAX78000                MSPM0L2228              ESP32 (original)
  ROM                0x0000_0000             (boot ROM, see TRM)     0x4000_0000 mask ROM
  Program flash      0x1000_0000  512 KB     0x0000_0000  256 KB     external SPI flash, cache-mapped:
                     (8 KB pages)                                      0x3F40_0000 read-only data (DROM)
                                                                       0x400D_0000 code (IROM)
  SRAM               0x2000_0000  128 KB     0x2020_0000  32 KB (*)  0x3FFA_E000 data RAM (DRAM)
                                                                     0x4008_0000 instruction RAM (IRAM)
  Peripherals        0x4000_0000 ...         0x4000_0000 ...         0x3FF0_0000 ...
  Config memory      -                       0x41C0_0000 NONMAIN     eFuse block (via registers)

  (*) One 32 KB memory seen at three addresses (TI datasheet SLASF94A, Table 8-4):
      0x2000_0000 ECC-checked, 0x2010_0000 parity-checked, 0x2020_0000 unchecked.
      TI's linker file and the 2026 eCTF reference design use 0x2020_0000.`,
      },

      {
        t: 'widget',
        name: 'memory-map',
        props: { platform: 'max78000' },
        title: 'MAX78000 address space',
        caption:
          'Take the "where does this address live?" quiz until you can place an address from its top hex digits alone.',
      },
      {
        t: 'widget',
        name: 'memory-map',
        props: { platform: 'mspm0l2228' },
        title: 'MSPM0L2228 address space',
        caption:
          "Look at the SRAM row. The datasheet memory map (SLASF94A, Table 8-4) shows the same 32 KB at three addresses: 0x2000_0000 (ECC-checked), 0x2010_0000 (parity-checked) and 0x2020_0000 (unchecked). TI's linker file and the 2026 eCTF reference design choose 0x2020_0000. Find all three views in the explorer and confirm for yourself that they describe one memory, not three. Do not carry a RAM address or length over from another chip. Read the map first, then see which view the linker script uses.",
      },

      `### Sections

So who decides which of those addresses your code and variables get? You might expect the compiler to, but the
compiler doesn't choose addresses. It compiles one source file at a time and can't know what else will be in the
program. What it does is sort everything it emits into named **sections**, grouped by what kind of memory each
thing needs:

| Section | Contents | Example | Needs flash? | Needs RAM? |
|---|---|---|---|---|
| \`.text\` | Machine code | function bodies | yes | no |
| \`.rodata\` | Constants | \`const\` tables, string literals | yes | no |
| \`.data\` | Variables with a non-zero initial value | \`int threshold = 50;\` | yes (the initial values) | yes (the live variable) |
| \`.bss\` | Variables that start at zero | \`static int count;\`, \`int buf[256];\` | no | yes |
| vectors | The vector table | array of handler addresses | yes | no |
| stack, heap | Reserved space, no contents | (none) | no | yes |

Look at the \`.data\` row: it's the only one that needs both flash and RAM. We'll see why shortly.

### The linker script

The **linker** collects the sections from every object file and assigns the addresses. It does that according
to the linker script, which has two parts:

- \`MEMORY\` lists the regions that exist, each with an origin, a length and permissions. This is the chip's
  memory map written down for the tool.
- \`SECTIONS\` says which input sections go into which region, in which order, and which symbols mark the
  boundaries.

Let's look at real \`MEMORY\` blocks first, then a \`SECTIONS\` block.`,

      {
        t: 'check',
        questions: [
          {
            q: 'With GCC, where do the globals `int retries = 0;` and `int limit = 3;` end up?',
            kind: 'code',
            choices: [
              {
                t: '`retries` in .bss, `limit` in .data',
                ok: true,
                why: 'A zero starting value needs no stored copy, so retries goes with the variables that startup code clears. limit starts at 3, so its value has to be stored in flash and copied.',
              },
              {
                t: 'Both in .data, since both have initialisers',
                why: 'Writing an initialiser does not force a stored copy. What matters is whether the starting value is zero.',
              },
              {
                t: 'Both in .bss, since both are small ints',
                why: 'Size plays no part in the choice. A non-zero starting value has to come from somewhere, and that section stores nothing.',
              },
              {
                t: 'Both in .rodata, since neither changes yet',
                why: 'Read-only placement follows from const in the declaration. These variables can be written, so they need RAM.',
              },
            ],
          },
        ],
      },

      {
        t: 'code',
        lang: 'ld',
        status: 'reviewed',
        caption:
          "The MEMORY block for a MAX78000 application in the 2024/2025 eCTF layout. The origins and lengths are the ones in the reference designs' firmware.ld. The comments were added here.",
        code: R`MEMORY {
    BOOTLOADER  (rx) : ORIGIN = 0x10000000, LENGTH = 0x0000E000  /* MITRE bootloader   */
    FLASH       (rx) : ORIGIN = 0x1000E000, LENGTH = 0x00038000  /* team firmware      */
    RESERVED    (rw) : ORIGIN = 0x10046000, LENGTH = 0x00038000
    ROM_BL_PAGE (rw) : ORIGIN = 0x1007E000, LENGTH = 0x00002000
    SRAM       (rwx) : ORIGIN = 0x20000000, LENGTH = 0x00020000  /* 128 KB             */
}`,
        explain: [
          {
            lines: '2-3',
            md: "The application doesn't start at the beginning of flash, because the bootloader is there. Its vector table will be at `0x1000E000`, and every absolute address in the image is computed for that origin.",
          },
          {
            lines: '3',
            md: "`0x38000` is 224 KB. That's what the team has available, out of the chip's 512 KB.",
          },
          {
            lines: '6',
            md: 'Everything that lives in RAM has to fit in these `0x20000` bytes: all of `.data`, `.bss`, the heap and the stack.',
          },
        ],
      },

      {
        t: 'code',
        lang: 'ld',
        status: 'reviewed',
        caption:
          "The same idea on the MSPM0L2228 in the 2026 eCTF layout. The values come from the reference design's firmware.ld. They're written here in GNU ld form so you can compare with the block above, so open the real file for its exact syntax. There is one difference from the rules: firmware.ld gives APP2 a length of 0x5C00, but the 2026 detailed specifications give APP2 0x5800 and reserve the last page (0x3FC00, length 0x400) for the bootloader. The rules are the specification. SRAM here is the unchecked view of the chip's one 32 KB memory, which the datasheet also maps at 0x20000000 (ECC-checked) and 0x20100000 (parity-checked).",
        code: R`MEMORY {
    BOOTLOADER (rx) : ORIGIN = 0x00000000, LENGTH = 0x00006000  /* unusable by teams  */
    FLASH      (rx) : ORIGIN = 0x00006000, LENGTH = 0x00034000  /* team firmware      */
    FAT        (rw) : ORIGIN = 0x0003A000, LENGTH = 0x00000400  /* file allocation table, fixed by the spec */
    APP2       (rw) : ORIGIN = 0x0003A400, LENGTH = 0x00005C00  /* rules: 0x5800, then 0x3FC00 reserved */
    SRAM      (rwx) : ORIGIN = 0x20200000, LENGTH = 0x00008000  /* 32 KB, unchecked view */
    /* BCR_CONFIG at 0x41C00000 and BSL_CONFIG at 0x41C00100: NONMAIN boot configuration */
}`,
      },

      {
        t: 'code',
        lang: 'ld',
        status: 'pseudo',
        caption:
          'A minimal SECTIONS block for a Cortex-M, in GNU ld syntax. Real scripts also add sections for C++ and libraries.',
        code: R`SECTIONS {
    .text : {
        KEEP(*(.isr_vector))        /* vector table first, never garbage-collected */
        *(.text*)
        *(.rodata*)
        _etext = .;
    } > FLASH

    .data : {
        _data = .;
        *(.data*)
        . = ALIGN(4);
        _edata = .;
    } > SRAM AT > FLASH             /* runs in SRAM (VMA), stored in FLASH (LMA) */
    _data_load = LOADADDR(.data);

    .bss (NOLOAD) : {
        _bss = .;
        *(.bss*)
        *(COMMON)
        . = ALIGN(4);
        _ebss = .;
    } > SRAM

    _stack_top = ORIGIN(SRAM) + LENGTH(SRAM);
}`,
        explain: [
          {
            lines: '3',
            md: '`KEEP` stops the linker throwing the table away as "unreferenced". Nothing in your C code refers to it. Only the CPU does, and the linker can\'t see that.',
          },
          {
            lines: '7',
            md: '`> FLASH` places this output section in the FLASH region. The location counter, written `.`, advances as input is added, so `_etext = .` on the line above records where the section ends.',
          },
          {
            lines: '9-14',
            md: "This one section gets two addresses. The **VMA** (virtual, or run-time, address) is in SRAM, and that's where the code expects to find the variables. The **LMA** (load address) is in flash, and that's where the initial values are stored in the image.",
          },
          {
            lines: '12',
            md: 'This rounds the end of the section up to a multiple of 4. The startup loop below copies whole 32-bit words, so the section has to end on a word boundary.',
          },
          {
            lines: '15',
            md: 'This defines a symbol holding the LMA, so the startup code knows where to copy from.',
          },
          {
            lines: '17',
            md: "`NOLOAD` means the section occupies address space but contributes no bytes to the image. There's no point storing zeros in flash.",
          },
          {
            lines: '25',
            md: 'This is the initial stack pointer. The first word of the vector table refers to this symbol.',
          },
        ],
      },

      `### Startup code: making RAM match what C promises

C guarantees that \`threshold\` is 50 and \`count\` is 0 when \`main\` starts. But after power-on, the contents of
RAM are undefined. Something has to run before \`main\` and put those values there.

That's the job of the reset handler. It bridges the gap using the symbols the linker script defined:`,

      {
        t: 'code',
        lang: 'c',
        status: 'reviewed',
        caption: 'The essential work of a reset handler. Vendor startup files do the same thing, often in assembly.',
        code: R`#include <stdint.h>

extern uint32_t _data_load, _data, _edata, _bss, _ebss;
int main(void);

void Reset_Handler(void)
{
    uint32_t *src = &_data_load;
    uint32_t *dst = &_data;

    while (dst < &_edata) {
        *dst++ = *src++;            /* copy .data initial values, flash -> RAM */
    }
    for (dst = &_bss; dst < &_ebss; dst++) {
        *dst = 0u;                  /* zero .bss */
    }
    main();
    for (;;) { }                    /* main must not return */
}`,
        explain: [
          {
            lines: '3',
            md: "These look like variables, but they aren't. They are symbols whose *addresses* the linker defined, so only `&symbol` means anything.",
          },
          {
            lines: '11-13',
            md: 'The loop loads from the LMA in flash and stores to the VMA in RAM. This is why every byte of `.data` costs you both flash and RAM.',
          },
          {
            lines: '14-16',
            md: 'Zeroing takes time in proportion to the size of `.bss`, but it uses no flash.',
          },
          {
            lines: '18',
            md: "There's nothing for `main` to return to. If it does return, the code stays here (or you could reset).",
          },
        ],
      },

      {
        t: 'figure',
        caption:
          'Where the image from the map-file excerpt later in this lesson lives: .data has a load address in flash and a run address in SRAM, while .bss exists only in SRAM. Row heights are not to scale.',
        svg: `<svg viewBox="0 0 640 285" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs>
    <marker id="lmaArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="var(--copper)"/>
    </marker>
  </defs>
  <text x="205" y="24" text-anchor="middle" fill="var(--muted)">flash (LMA)</text>
  <text x="445" y="24" text-anchor="middle" fill="var(--muted)">SRAM (VMA)</text>
  <g fill="var(--surface)" stroke="currentColor" stroke-width="1.2">
    <rect x="120" y="36" width="170" height="30"/>
    <rect x="120" y="66" width="170" height="90"/>
    <rect x="120" y="156" width="170" height="30" stroke="var(--copper)" stroke-width="2"/>
    <rect x="360" y="36" width="170" height="30" stroke="var(--copper)" stroke-width="2"/>
    <rect x="360" y="66" width="170" height="60"/>
    <rect x="360" y="126" width="170" height="100" stroke-dasharray="4 4"/>
  </g>
  <text x="205" y="56" text-anchor="middle">.isr_vector</text>
  <text x="205" y="116" text-anchor="middle">.text + .rodata</text>
  <text x="205" y="176" text-anchor="middle">.data initial values</text>
  <text x="445" y="56" text-anchor="middle">.data</text>
  <text x="445" y="101" text-anchor="middle">.bss (zeroed)</text>
  <text x="445" y="181" text-anchor="middle">heap and stack</text>
  <g text-anchor="end">
    <text x="112" y="41">0x1000e000</text>
    <text x="112" y="161">0x10013a34</text>
    <text x="112" y="191">0x10013b58</text>
  </g>
  <text x="538" y="41">0x20000000</text>
  <text x="538" y="71">0x20000124</text>
  <text x="538" y="131">0x20001f64</text>
  <text x="538" y="231">0x20020000</text>
  <path d="M292 168 L357 54" stroke="var(--copper)" stroke-width="2" fill="none" marker-end="url(#lmaArrow)"/>
  <text x="320" y="268" text-anchor="middle" fill="var(--muted)">Arrow: Reset_Handler copies .data from LMA to VMA. .bss is only zeroed.</text>
</svg>`,
      },

      {
        t: 'check',
        questions: [
          {
            q: 'To count watchdog resets, firmware declares `static uint32_t wdt_resets;` and increments it at the top of `main` whenever the reset cause is "watchdog". After three watchdog resets in a row, what does it read?',
            kind: 'code',
            choices: [
              {
                t: '1, every time',
                ok: true,
                why: 'The variable is in .bss, and the startup loop zeroes .bss on every boot, whatever the reset cause. Each boot starts from 0 and adds one. A counter like this needs a section that startup code leaves alone.',
              },
              {
                t: '3, because RAM survives a watchdog reset',
                why: 'RAM does keep its contents, but the startup code runs again before main and writes zeros over this variable.',
              },
              {
                t: 'Undefined, because RAM is not cleared on reset',
                why: 'The hardware does not clear RAM, but startup code does clear this section, so the value is not left to chance.',
              },
              {
                t: '0, because the reset hits before the increment',
                why: 'The increment happens at the top of main, well before the next reset. The value is lost later, when startup code clears the section.',
              },
            ],
          },
        ],
      },

      `### The copy, one variable at a time

Two addresses for one variable is the idea that most often confuses people here, so let's follow two real
variables through it.

Take the image described by the map file further down. Its \`.text\` ends at \`0x1001_3A34\`, so that's where the
linker puts the stored copy of \`.data\`. \`int threshold = 50;\` is the first variable in \`.data\`, and \`count\` is
somewhere in \`.bss\`. The value 50 is \`0x32\`, stored little-endian as \`32 00 00 00\`. Follow both variables from
the build to \`main\`:

\`\`\`
                               flash 0x1001_3A34 (LMA)    RAM 0x2000_0000 (VMA)     RAM, count in .bss
 after linking / flashing      32 00 00 00                (no power)                (no power)
 power-on, before any code     32 00 00 00                ?? ?? ?? ??               ?? ?? ?? ??
 after the .data copy loop     32 00 00 00                32 00 00 00               ?? ?? ?? ??
 after the .bss zero loop      32 00 00 00                32 00 00 00               00 00 00 00
 main runs: threshold = 75     32 00 00 00                4B 00 00 00               00 00 00 00
 reset (power stays on)        32 00 00 00                4B 00 00 00  (stale)      whatever it held
 after startup code again      32 00 00 00                32 00 00 00               00 00 00 00
\`\`\`

There are three things to take from the table:

- Every instruction that uses \`threshold\` was compiled with the address \`0x2000_0000\` (the VMA). No code except
  the copy loop ever refers to \`0x1001_3A34\` (the LMA).
- The flash copy never changes at run time. Think of it as the "factory setting" the variable returns to at
  every start. You can see that in the last two rows: after a reset, RAM still holds the stale 75 (\`4B\`) until
  the startup code copies 50 over it again.
- \`count\` has no bytes in the image at all. It is zero only because a loop wrote zeros over whatever was in RAM.

You may have picked up the idea that initialised variables "live in flash", or that the linker "puts 50 into
RAM". Neither is right. The linker can't put anything into RAM, because RAM is empty when power arrives. All it
can do is store the value in flash and leave symbols behind so that startup code can do the copying.

### Back to the three faults

We now have enough to explain the three faults listed at the start of this lesson.

1. **The 20 KB table.** The table wasn't \`const\`, so it went to \`.data\`. That costs 20 KB of RAM as well as
   20 KB of flash. Either the link failed with "region SRAM overflowed", or it fit and left too little room for
   the stack, which then grew down into \`.bss\`.
2. **The garbage \`threshold\`.** The \`.data\` copy isn't happening. The usual reasons are custom startup code,
   wrong symbol names, or an image flashed without its \`.data\` load region. The \`.bss\` variables look fine
   because the zeroing loop still runs, or because that RAM happened to hold zeros anyway.
3. **The borrowed linker script.** The image was linked with the MAX78000's RAM region: \`0x2000_0000\`, 128 KB.
   So the initial stack pointer is \`0x2002_0000\`. The MSPM0L2228 has 32 KB of SRAM. A stack pointer 128 KB above
   the RAM base is outside a 32 KB memory wherever it is mapped, so the first push faults.

The third fault is worth a closer look, because of what did *not* cause it: the base address. The MSPM0L2228
datasheet's memory map (SLASF94A, Table 8-4) shows the same 32 KB at three addresses with different error
checking: \`0x2000_0000\` (ECC-checked), \`0x2010_0000\` (parity-checked) and \`0x2020_0000\` (unchecked). TI's linker
file and the 2026 eCTF reference design use the \`0x2020_0000\` view, but \`0x2000_0000\` to \`0x2000_7FFF\` is valid
RAM on this chip too.

So the borrowed script was wrong in its *length* (and in its flash origin, \`0x1000_0000\`, where this chip has no
flash). Read the memory map before you decide which line of a borrowed script is the bug.

### Reading a map file

How do you find out what the linker decided? You ask it for a **map file** (\`-Wl,-Map=firmware.map\` with GCC).
The map lists every output section with its address and size, and what every input object contributed to it.`,

      {
        t: 'ascii',
        caption: 'An excerpt of a GNU ld map file. The values are illustrative, for an image linked at 0x1000E000.',
        text: R`.text           0x1000e000     0x5a34
 *(.isr_vector)
 .isr_vector    0x1000e000      0x1b0 build/startup_max78000.o
 *(.text*)
 .text.main     0x1000e1b0       0x9c build/main.o
 .text.uart_tx  0x1000e24c       0x48 build/uart.o
 ...
 .rodata.sine   0x10011a34     0x2000 build/tables.o
                0x10013a34                _etext = .

.data           0x20000000      0x124 load address 0x10013a34
 .data.threshold
                0x20000000        0x4 build/main.o
 ...
.bss            0x20000124     0x1e40
 .bss.rx_buf    0x20000124      0x400 build/uart.o`,
      },

      `Here's how to read it:

- The **first column** is the section name, the **second** is the address (VMA), the **third** is the size in
  bytes, and the **fourth** is the object file it came from.
- \`.data\` shows both of its addresses: the VMA \`0x20000000\` and the "load address" in flash.
- To get the flash used, add the size of \`.text\` (which here includes \`.rodata\`) and the size of \`.data\`:
  \`0x5a34 + 0x124\`.
- To get the static RAM used, add \`.data\` and \`.bss\`: \`0x124 + 0x1e40\`. What remains of SRAM is for heap and
  stack.
- To find what is eating flash, sort the input sections by size. Here \`.rodata.sine\` is 8 KB.`,

      {
        t: 'check',
        questions: [
          {
            q: 'In the map excerpt, someone deletes `const` from the 8 KB `sine` table. After relinking, which change do you expect?',
            kind: 'code',
            choices: [
              {
                t: '.text shrinks by 0x2000 and .data grows by 0x2000',
                ok: true,
                why: 'The table leaves .rodata, which this map counts inside .text, and joins .data. Flash use stays about the same, since the initial values are still stored there, but RAM use grows by 8 KB.',
              },
              {
                t: '.text keeps its size and .bss grows by 0x2000',
                why: 'The table has non-zero contents, so it needs stored initial values. The zero-filled section stores none.',
              },
              {
                t: 'Nothing changes: const only affects compile checks',
                why: 'Here const decides placement: a read-only table can stay in flash, and a writable one needs a copy in RAM.',
              },
              {
                t: '.text grows by 0x2000 because .data is copied',
                why: 'The initial values do move to the .data load region, but they leave .rodata at the same time, so the flash total stays about the same.',
              },
            ],
          },
        ],
      },

      {
        t: 'worked',
        title: "Finding a variable's initial value in the image file",
        problem:
          'Use the map-file excerpt above, and suppose `.data` also contains `.data.limit` at `0x20000010`. The image is turned into a raw binary with `objcopy -O binary`, so file offset 0 holds the byte at `0x1000e000`. At which file offset are the stored initial bytes of `limit`, and how do you check them before flashing?',
        steps: [
          {
            ask: 'How far into .data is limit?',
            md: '.data runs from the VMA `0x20000000`, so limit is `0x20000010 − 0x20000000` = **0x10** bytes in.',
          },
          {
            ask: 'Where is that offset in flash?',
            md: 'The stored copy has the same layout and starts at the load address: `0x10013a34 + 0x10` = **0x10013a44**, the LMA of limit.',
          },
          {
            ask: 'Which file offset is that?',
            md: 'Subtract the address of the first byte in the file: `0x10013a44 − 0x1000e000` = **0x5a44**.',
          },
          {
            ask: 'How do you check it?',
            md: 'Dump the four bytes at that offset (`xxd -s 0x5a44 -l 4 firmware.bin`) and read them as a little-endian word. If they are not the initial value you wrote in C, the .data load region was lost or misplaced, and you have caught it before the board runs it.',
          },
        ],
        takeaway:
          'LMA = load address + (VMA − start of .data), and file offset = LMA − image origin. The same two subtractions find any initialised variable, or confirm that a value you expect really is in the image.',
      },

      {
        t: 'predict',
        q: 'A firmware has `static uint8_t log_buf[16384];` (never given an initial value) and `static uint8_t lut[16384] = {1, 2, 3};`. How much flash do the two arrays use, in total?',
        choices: [
          {
            t: '32 KB: both arrays are stored in the image',
            why: 'One of these arrays has no contents worth storing. Ask yourself which section an uninitialised static goes in.',
          },
          {
            t: '16 KB: only the initialised array is stored',
            ok: true,
            why: 'log_buf goes in .bss, which has no bytes in the image. lut goes in .data, so its full 16 KB of initial values sit in flash, even though they are mostly zeros.',
          },
          {
            t: '3 bytes: only the non-zero initialisers are stored',
            why: "The linker stores the whole object. It doesn't compress the trailing zeros of an initialised array.",
          },
        ],
        reveal:
          'An array with even one non-zero initialiser goes entirely into .data, so lut costs 16 KB of flash and 16 KB of RAM. You have two ways to do better. If the table never changes, make it `const`. It then lives in .rodata, where it costs 16 KB of flash and no RAM. If it does change but starts as mostly zero, leave it uninitialised and fill in the three entries in code.',
      },

      {
        t: 'callout',
        kind: 'mistake',
        title: 'Forgetting const on lookup tables',
        md: 'A table that is not `const` is copied to RAM at every boot and stays there. Say you have a 4 KB table of font data or CRC constants that was meant to be read-only. On a 32 KB part, that is an eighth of all your RAM. Check the map file: read-only tables belong under `.rodata`.',
      },

      {
        t: 'callout',
        kind: 'decision',
        title: 'Why keep initial values in flash and copy them, instead of running variables from flash?',
        md: "Variables must be writable at bus speed, and flash isn't. The alternatives are worse. Initialising each variable with generated code costs more flash than a block copy. Requiring the programmer to initialise everything by hand contradicts the language. A single copy loop driven by linker symbols is the cheapest way to deliver what C guarantees.",
      },

      {
        t: 'callout',
        kind: 'security',
        title: 'The linker script decides what an overflow hits',
        md: "The order of sections in RAM determines what lies next to what. When a buffer in `.bss` overflows, it writes into whichever variables the linker placed after it. That could be a function pointer or an authentication flag. The map file tells you which, and it tells an attacker with the same build.\n\nThe map file is also where you confirm two other things: that secrets aren't in a section that gets dumped or logged, and that code you believe is read-only really is in a non-writable region.",
      },

      {
        t: 'exercise',
        prompt: `A map file for the MSPM0L2228 reports: \`.text\` size \`0x7C00\` (including \`.rodata\`), \`.data\` size \`0x200\`, \`.bss\` size \`0x1E00\`. SRAM is \`0x8000\` bytes and the stack is at the top. How many bytes of SRAM remain for heap and stack together? Answer in decimal.`,
        hints: [
          'Take the three sections one at a time and ask: does this one occupy RAM at run time, flash, or both?',
          'The RAM used by static data is .data + .bss. The .text section does not use any RAM.',
          'Add the two sizes in hex, subtract the sum from 0x8000, and then convert the result to decimal.',
        ],
        answer: { type: 'number', value: 24576, tol: 0, unit: 'bytes' },
        solution: `Only \`.data\` and \`.bss\` occupy RAM, so the static RAM is \`0x200 + 0x1E00 = 0x2000\` (8192 bytes). What remains is \`0x8000 − 0x2000 = 0x6000\` = **24,576 bytes**. For comparison, the flash used is \`0x7C00 + 0x200 = 0x7E00\` (32,256 bytes), because the initial values of \`.data\` are stored in flash too.`,
      },

      {
        t: 'worked',
        title: 'Checking that a build fits the 2026 layout before you flash it',
        problem:
          'Your map file for the MSPM0L2228 reports `.text` (including `.rodata`) of `0x2F800`, `.data` of `0x600` and `.bss` of `0x5A00`. Your linker script reserves `0x1000` bytes at the top of SRAM for the stack. The 2026 layout gives team firmware `0x0000_6000` with length `0x34000`, followed by the file allocation table at `0x0003_A000`, and SRAM is `0x8000` bytes. Does the build fit, and with what margins?',
        steps: [
          {
            ask: 'How much flash does the image use?',
            md: 'Flash holds .text and the stored initial values of .data: `0x2F800 + 0x600` = **0x2FE00** (196,096 bytes).',
          },
          {
            ask: 'Where does the image end, and does it stay out of the next region?',
            md: 'It starts at `0x0000_6000`, so it ends just below `0x6000 + 0x2FE00` = **0x0003_5E00**. That is below `0x0003_A000`, where the file allocation table begins. The margin is `0x34000 − 0x2FE00` = 0x4200 = **16,896 bytes**.',
          },
          {
            ask: 'How much SRAM do static data and the stack reservation take?',
            md: 'Static RAM is .data + .bss = `0x600 + 0x5A00` = 0x6000 (24,576 bytes). Adding the `0x1000` stack reservation gives 0x7000 (28,672 bytes).',
          },
          {
            ask: 'What is left for the heap, and is the stack reservation enough?',
            md: '`0x8000 − 0x7000` = 0x1000 = **4,096 bytes** for the heap. The linker can only check that the reservation fits. Whether 4 KB of stack is enough is a run-time question, which the next lesson answers with a high-water mark.',
          },
        ],
        takeaway:
          "Check three things before flashing: the image's end address against the next region, static RAM plus the stack reservation against SRAM, and the margin left in each. The linker catches a region that overflows, but not an image that lands in the wrong place because its origin was wrong.",
      },

      {
        t: 'callout',
        kind: 'safe',
        title: 'Flashing an image into the right region',
        md: `An image linked for the wrong origin can do damage before it ever runs. Programmed by a tool that writes it at its own addresses, it can overwrite the bootloader or the data region next to it.

- Before you flash, read the map file or the first eight bytes, and confirm the image starts at the origin of your region and ends below the next one.
- On the 2026 eCTF layout, nothing you load should touch \`0x0000_0000\` to \`0x0000_5FFF\` (the bootloader) or the file allocation table at \`0x0003_A000\`. If the bootloader is overwritten, the board has no update mode until you restore it through UniFlash and the XDS110.
- Keep the last known-good image and its map file, so you can go back one step when a new layout misbehaves.`,
      },

      `## Putting it together: porting between two memory layouts

Suppose you're porting firmware from the 2025 eCTF layout (MAX78000, application at \`0x1000_E000\`, SRAM
\`0x2000_0000\`, 128 KB) to the 2026 layout (MSPM0L2228, application at \`0x0000_6000\`, SRAM linked at
\`0x2020_0000\`, 32 KB). List every place an address or size assumption could be hiding:

- the linker script
- hard-coded flash addresses for stored data
- the flash page size used by the storage code (8 KB versus 1 KB)
- the stack size
- any buffer sized for 128 KB of RAM
- alignment or instruction-set assumptions that come from moving from a Cortex-M4F to a Cortex-M0+

Then sort them into two groups. Which of these does the compiler or linker catch for you, and which fail
silently at run time?`,

      {
        t: 'refs',
        items: [
          {
            title: 'MSDK linker script for the MAX78000',
            url: 'https://github.com/analogdevicesinc/msdk/blob/main/Libraries/CMSIS/Device/Maxim/MAX78000/Source/GCC/max78000.ld',
          },
          {
            title: 'TI linker command file for the MSPM0L2228',
            url: 'https://github.com/TexasInstruments/mspm0-sdk/blob/main/source/ti/devices/msp/m0p/linker_files/ticlang/mspm0l2228.cmd',
          },
          {
            title: '2025 eCTF reference design linker script (MAX78000)',
            url: 'https://github.com/mitre-cyber-academy/2025-ectf-insecure-example/blob/master/decoder/firmware.ld',
          },
          {
            title: 'TI: MSPM0L222x, MSPM0L122x datasheet (SLASF94A)',
            url: 'https://www.ti.com/lit/ds/symlink/mspm0l2228.pdf',
            note: 'Table 8-4 is the memory map: the three SRAM views and the two flash banks.',
          },
          {
            title: 'MITRE eCTF 2026 rules: detailed specifications (flash layout)',
            url: 'https://rules.ectf.mitre.org/2026/specs/detailed_specs.html',
          },
          {
            title: 'ESP32 address ranges (soc.h)',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/components/soc/esp32/include/soc/soc.h',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'Where does `static const uint16_t table[4] = {1, 2, 3, 4};` end up?',
        kind: 'code',
        choices: [
          {
            t: 'In .rodata, in flash only',
            ok: true,
            why: "It's constant, so the program can read it in place from non-volatile memory. It never needs a copy in RAM.",
          },
          {
            t: 'In .data: stored in flash and copied to RAM',
            why: "That's the treatment for initialised variables that can be written. This one is declared read-only.",
          },
          {
            t: 'In .bss',
            why: 'That section only holds objects whose initial value is all zeros, and this table starts with four non-zero values.',
          },
        ],
      },
      {
        q: 'What do LMA and VMA mean for the .data section?',
        kind: 'arch',
        choices: [
          {
            t: 'LMA: where the initial values are stored. VMA: where the variables live at run time',
            ok: true,
            why: 'Before main runs, the startup code copies the values from the first address to the second.',
          },
          {
            t: 'LMA is the address on the host PC; VMA is the address on the target',
            why: "Both are addresses on the target. The host PC isn't involved in either of them.",
          },
          {
            t: 'They are the start and end addresses of the section',
            why: 'The start and end are marked by separate boundary symbols. These two terms name two different placements of the same bytes.',
          },
        ],
      },
      {
        q: 'After custom startup code was introduced, initialised globals contain garbage while zero-initialised ones seem fine. What is the most likely defect?',
        kind: 'code',
        choices: [
          {
            t: 'The .data copy from flash to RAM is missing',
            ok: true,
            why: 'Without the copy, that RAM holds whatever was there before. The zero-initialised variables may look right by luck, or because the zeroing loop still runs.',
          },
          {
            t: 'The stack pointer is not initialised, so globals are read from the wrong place',
            why: "A missing stack pointer would crash at the first function call. It wouldn't pick out the initialised variables and leave the rest alone.",
          },
          {
            t: 'The variables are declared volatile',
            why: 'That qualifier changes how the compiler accesses the variables. It has no effect on whether their initial values get loaded.',
          },
        ],
      },
      {
        q: "Firmware is linked with the MAX78000's RAM region (`0x2000_0000`, 128 KB) and flashed onto an MSPM0L2228. That chip has 32 KB of SRAM, which its datasheet maps at `0x2000_0000` (ECC-checked), `0x2010_0000` (parity-checked) and `0x2020_0000` (unchecked; the view TI's linker file uses). Consider only the RAM side of the mistake. What happens at reset?",
        kind: 'arch',
        choices: [
          {
            t: "The initial SP is not inside the chip's RAM, so the first push faults",
            ok: true,
            why: 'The stack starts at the top of the linked RAM region, which is 0x2002_0000. The base 0x2000_0000 is valid RAM on this chip, but only 0x8000 bytes of it exist. So an address 128 KB above the base is outside the memory.',
          },
          {
            t: 'It runs normally, because the chip relocates RAM references to its own base at load time',
            why: 'Nothing remaps addresses automatically. The addresses in the image are used exactly as they were linked.',
          },
          {
            t: 'It runs until the program has used the first 32 KB of its RAM',
            why: 'The trouble starts sooner than that. The very first thing the core uses is the stack pointer, and it already points beyond the 32 KB of RAM.',
          },
        ],
      },
      {
        q: 'In a GNU ld map file, which sum gives the flash consumed by an XIP firmware image?',
        kind: 'code',
        choices: [
          {
            t: '.text + .rodata + .data',
            ok: true,
            why: 'Three things are stored in flash: the code, the constants, and the initial values of the initialised variables.',
          },
          {
            t: '.text + .rodata + .data + .bss',
            why: 'The zero-initialised section only occupies RAM. No bytes for it are placed in the image.',
          },
          {
            t: '.text only',
            why: 'Code is not the only thing that has to survive power-off. Constants and initial values need non-volatile storage as well.',
          },
        ],
      },
      {
        q: 'An image has `.text` plus `.rodata` of 20 KB, `.data` of 1 KB and `.bss` of 8 KB. `objcopy -O binary` turns it into the raw file that is programmed into flash. Roughly how large is that file?',
        kind: 'code',
        choices: [
          {
            t: '21 KB',
            ok: true,
            why: 'The code, the constants and the stored initial values of .data are all bytes in the image. .bss is only an address range that the startup code clears.',
          },
          {
            t: '29 KB',
            why: 'That figure includes 8 KB of zeros for the zero-initialised section. Check whether that section has a load address at all.',
          },
          {
            t: '20 KB',
            why: 'That leaves something out. The initial values of the initialised variables have to be kept somewhere that survives power-off.',
          },
        ],
      },
      {
        q: 'Why is the vector table wrapped in `KEEP(...)` in a linker script?',
        kind: 'arch',
        choices: [
          {
            t: 'Nothing references it, so garbage collection would discard it',
            ok: true,
            why: 'Only the CPU hardware uses the table. The linker sees no symbol that depends on it, so it would treat the table as dead.',
          },
          {
            t: 'To make it writable at run time for installing handlers',
            why: 'KEEP only affects whether a section is retained. It does nothing to the memory permissions.',
          },
          {
            t: 'To place it in RAM',
            why: 'Where a section goes is decided by the region its output section is assigned to, and KEEP has no say in that.',
          },
        ],
      },
    ],
  },
] satisfies Lesson[];
