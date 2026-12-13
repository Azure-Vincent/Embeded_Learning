// ESP32 projects 6-10: SPI, UART link, Wi-Fi, FreeRTOS, and a learner-specified device.
// Firmware targets ESP-IDF v6.1. The complete programs are status `idf-built`: each was compiled for the
// esp32 target with tools/idf-check (0 warnings). Fragments ("additions to main.c") are `idf-checked`:
// each was compiled merged into its program, but is not a program on its own. Nothing was run on a
// board. The pure-C helpers (shift-register model,
// frame codec, network helpers, moving average, application logic) are `host-tested`: each was
// compiled with gcc -Wall -Wextra -std=c11 and run with the test main shown beside it.

// ---- small SVG helpers so every diagram uses the same strokes and theme colours ----
import type { GlossaryTerm, Lab, Reference, Skill, TroubleshootingEntry } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';

const FONT = 'font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace"';
const svg = (w: number, h: number, body: string) =>
  `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" role="img" ${FONT} font-size="11" fill="currentColor">${body}</svg>`;
const col = (n: number) => (n ? `var(--sig${n})` : 'currentColor');
const T = (x: number, y: number, str: string, anchor = 'start', extra = '') =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" ${extra}>${str}</text>`;
const box = (x: number, y: number, w: number, h: number, title: string, sub = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/>` +
  T(x + w / 2, y + 17, title, 'middle', 'font-weight="700"') +
  (sub ? T(x + w / 2, y + 31, sub, 'middle', 'opacity=".7" font-size="10"') : '');
const wire = (pts: string, n = 0, dash = false) =>
  `<polyline points="${pts}" fill="none" stroke="${col(n)}" stroke-width="1.6" stroke-linejoin="round"${dash ? ' stroke-dasharray="4 3"' : ''}/>`;
const dot = (x: number, y: number, n = 0) => `<circle cx="${x}" cy="${y}" r="2.6" fill="${col(n)}"/>`;
// arrow from (x1,y1) to (x2,y2) with a filled head
const arr = (x1: number, y1: number, x2: number, y2: number, n = 0, dash = false) => {
  const a = Math.atan2(y2 - y1, x2 - x1),
    L = 7,
    W = 3.2;
  const bx = x2 - L * Math.cos(a),
    by = y2 - L * Math.sin(a);
  const p = (dx: number, dy: number) => `${(bx + dx).toFixed(1)},${(by + dy).toFixed(1)}`;
  return (
    `<line x1="${x1}" y1="${y1}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="${col(n)}" stroke-width="1.6"${dash ? ' stroke-dasharray="4 3"' : ''}/>` +
    `<polygon points="${x2},${y2} ${p(-W * Math.sin(a), W * Math.cos(a))} ${p(W * Math.sin(a), -W * Math.cos(a))}" fill="${col(n)}"/>`
  );
};
// horizontal resistor, 30 wide, starting at (x,y)
const res = (x: number, y: number) =>
  `<polyline points="${x},${y} ${x + 4},${y} ${x + 7},${y - 5} ${x + 12},${y + 5} ${x + 17},${y - 5} ${x + 22},${y + 5} ${x + 25},${y} ${x + 30},${y}" fill="none" stroke="currentColor" stroke-width="1.4"/>`;
// horizontal LED pointing right (anode at x), 16 wide
const led = (x: number, y: number) =>
  `<polygon points="${x},${y - 6} ${x},${y + 6} ${x + 11},${y}" fill="none" stroke="currentColor" stroke-width="1.4"/><line x1="${x + 11}" y1="${y - 6}" x2="${x + 11}" y2="${y + 6}" stroke="currentColor" stroke-width="1.6"/><line x1="${x + 11}" y1="${y}" x2="${x + 16}" y2="${y}" stroke="currentColor" stroke-width="1.4"/><path d="M${x + 5},${y - 9} l4,-5 M${x + 10},${y - 9} l4,-5" stroke="currentColor" stroke-width="1" fill="none"/>`;
const gnd = (x: number, y: number) =>
  `<path d="M${x},${y} v6 M${x - 7},${y + 6} h14 M${x - 4},${y + 9} h8 M${x - 1.5},${y + 12} h3" stroke="currentColor" stroke-width="1.4" fill="none"/>`;
// state bubble
const state = (x: number, y: number, w: number, h: number, name: string, sub = '', n = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="var(--surface)" stroke="${col(n)}" stroke-width="1.8"/>` +
  T(x + w / 2, y + (sub ? h / 2 - 1 : h / 2 + 4), name, 'middle', 'font-weight="700"') +
  (sub ? T(x + w / 2, y + h / 2 + 12, sub, 'middle', 'opacity=".7" font-size="10"') : '');

const IDF = 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/';

const skills: Skill[] = [
  {
    id: 'esp-pb-spi-txn',
    name: 'Configure an SPI master transaction (mode, bit order, chip select) and verify it on a capture',
    track: 'programming',
  },
  {
    id: 'esp-pb-shiftreg',
    name: 'Expand outputs with a shift register and predict where each bit lands',
    track: 'hardware',
  },
  {
    id: 'esp-pb-uart-link',
    name: 'Wire and bring up a UART link between two boards, including logic-level compatibility',
    track: 'hardware',
  },
  {
    id: 'esp-pb-framing',
    name: 'Design a framed serial protocol with length and CRC and write a receiver that resynchronises',
    track: 'programming',
  },
  {
    id: 'esp-pb-wifi-sta',
    name: 'Bring up Wi-Fi station mode with event-driven reconnect and serve or publish data over HTTP',
    track: 'programming',
  },
  {
    id: 'esp-pb-net-sec',
    name: 'Keep credentials out of source and verify the TLS peer on a connected device',
    track: 'security',
  },
  {
    id: 'esp-pb-rtos-pipeline',
    name: 'Structure firmware as tasks joined by queues, semaphores and mutexes',
    track: 'programming',
  },
  {
    id: 'esp-pb-rtos-health',
    name: 'Measure stack headroom and supervise tasks with a watchdog',
    track: 'programming',
  },
  {
    id: 'esp-pb-debug-link',
    name: 'Diagnose a broken bus, link or task interaction from symptoms and a capture',
    track: 'hardware',
  },
  {
    id: 'esp-pb-system-design',
    name: 'Turn requirements into a pin budget, task diagram, state machine, power budget and test plan',
    track: 'programming',
  },
];

const CMAKE_NOTE = (reqs: {
  srcs: string;
  req: string;
}) => `Start a new project, either by copying the ESP-IDF \`hello_world\` example or with \`idf.py create-project\`. The build system needs two things from you in \`main/CMakeLists.txt\`: the source files to compile, and the components whose headers you include.

\`\`\`
idf_component_register(SRCS ${reqs.srcs}
                       INCLUDE_DIRS "."
                       PRIV_REQUIRES ${reqs.req})
\`\`\`

If the build stops because a header can't be found, the component that owns that header is missing from \`PRIV_REQUIRES\`. The ESP-IDF API reference page for the header tells you which component it belongs to.

Then run \`idf.py set-target esp32\`, \`idf.py build\` and \`idf.py -p PORT flash monitor\`. You leave the monitor with Ctrl+].`;

// ───────────────────────────── Project 6: SPI ─────────────────────────────
const p6Figure = (() => {
  const outs = ['QA 15', 'QB  1', 'QC  2', 'QD  3', 'QE  4', 'QF  5', 'QG  6', 'QH  7'];
  let b = box(10, 30, 120, 220, 'ESP32 DevKit') + box(270, 30, 130, 262, '74HC595');
  // ESP32 pins
  (
    [
      ['3V3', 62],
      ['GPIO23 MOSI', 100],
      ['GPIO18 SCLK', 130],
      ['GPIO4 CS', 160],
      ['GND', 220],
    ] satisfies [string, number][]
  ).forEach(([n, y]) => {
    b += T(124, y + 4, n, 'end');
  });
  // 595 left pins
  (
    [
      ['16 VCC', 62],
      ['10 SRCLR', 80],
      ['14 SER', 100],
      ['11 SRCLK', 130],
      ['12 RCLK', 160],
      ['13 OE', 190],
      [' 8 GND', 220],
    ] satisfies [string, number][]
  ).forEach(([n, y]) => {
    b += T(276, y + 4, n);
  });
  b += wire('130,62 270,62') + dot(232, 62) + wire('232,62 232,80 270,80');
  b += wire('130,100 270,100', 1) + T(200, 95, 'data', 'middle', `fill="${col(1)}" font-size="10"`);
  b += wire('130,130 270,130', 2) + T(200, 125, 'clock', 'middle', `fill="${col(2)}" font-size="10"`);
  b += wire('130,160 270,160', 3) + T(200, 155, 'latch', 'middle', `fill="${col(3)}" font-size="10"`);
  b += wire('130,220 270,220') + dot(246, 220) + wire('246,220 246,190 270,190');
  b +=
    T(200, 240, '100 nF across', 'middle', 'font-size="10" opacity=".7"') +
    T(200, 252, 'pins 16 and 8', 'middle', 'font-size="10" opacity=".7"');
  outs.forEach((n, i) => {
    const y = 66 + i * 26;
    b +=
      T(394, y + 4, n, 'end') +
      wire(`400,${y} 440,${y}`, 4) +
      res(440, y) +
      wire(`470,${y} 492,${y}`) +
      led(492, y) +
      wire(`508,${y} 545,${y}`) +
      dot(545, y) +
      T(553, y + 4, 'D' + i);
  });
  b +=
    T(394, 282, "QH' 9", 'end') + T(408, 282, 'not connected (cascade output)', 'start', 'font-size="10" opacity=".7"');
  b += wire('545,66 545,296') + gnd(545, 296);
  b += T(455, 46, '1 kΩ each', 'middle', 'font-size="10" opacity=".7"');
  return svg(600, 320, b);
})();

const p6Timing = `
          one transaction = one byte (0x81 shown), SPI mode 0, MSB first

CS/RCLK ‾‾‾\\_________________________________________________/‾‾‾‾   rising edge copies the
                                                                   shift register to QA..QH
SCLK    _______/‾\\__/‾\\__/‾\\__/‾\\__/‾\\__/‾\\__/‾\\__/‾\\________    idle LOW (CPOL = 0)
               ^    ^    ^    ^    ^    ^    ^    ^                595 samples SER on each rising edge
MOSI    ____/‾‾‾‾‾\\___________________________________/‾‾‾‾‾\\___    master changes MOSI on falling edges
            b7=1   b6=0 b5=0 b4=0 b3=0 b2=0 b1=0     b0=1

After 8 clocks:  b7 is in QH, b0 is in QA.  0x81 lights D7 and D0.
`;

const p6: Lab = {
  id: 'esp-p6',
  title: 'Project 6: SPI peripheral communication',
  kind: 'Project',
  minutes: 150,
  summary:
    "You'll drive eight LEDs through a 74HC595 shift register using the ESP-IDF SPI master driver, prove the clock mode and bit order on a logic analyser, and then read the JEDEC ID of an SPI flash chip on the same bus.",
  skills: ['esp-pb-spi-txn', 'esp-pb-shiftreg', 'esp-pb-debug-link'],
  objectives: [
    'Explain what each of SCLK, MOSI, MISO and CS does, and why SPI gets by without addresses or acknowledgements.',
    "Read a part's datasheet timing diagram and choose the SPI mode (CPOL, CPHA) and bit order from it.",
    'Build a transaction with `spi_transaction_t` and say what the hardware does in response to each field.',
    'Predict which shift-register output a given bit of a byte ends up on, both for one chip and for a chain.',
    'Capture a transaction with a logic analyser and use the capture to decide whether a fault is in the wiring, the mode, the bit order or the length.',
    'Read a device identifier over full-duplex SPI, and account for the byte that comes back while the command is still going out.',
  ],
  hardware: [
    'ESP32 DevKit (original ESP32, for example a board with an ESP32-WROOM-32 module) and a USB cable',
    '74HC595 shift register in a DIP-16 package (74HC, not 74HCT is fine at 3.3 V; both work here)',
    '8 LEDs and 8 resistors of 1 kΩ',
    '100 nF ceramic capacitor for decoupling',
    'Breadboard and jumper wires',
    'Logic analyser with at least 3 channels (an 8-channel 24 MS/s USB analyser is enough)',
    'For the extension: an SPI NOR flash breakout that runs at 3.3 V (for example a W25Q-series module)',
  ],
  software: [
    'ESP-IDF v6.1 (current stable when this was written) with the `idf.py` command working',
    'PulseView (sigrok) or the software that came with your logic analyser, with an SPI decoder',
    'gcc on your PC, to run the shift-register model',
  ],
  background: [
    `### The problem: eight LEDs and three spare pins

Suppose you want eight indicator LEDs but you only have three GPIOs to spare. A **shift register** is a chip that takes bits in one at a time on a single pin and presents them side by side on several output pins. With one of them, three pins become eight outputs. Add a second chip and you have sixteen.

The bus that drives it is **SPI**. Flash memory, displays, ADCs and SD cards use the same bus, so the habits you form in this project carry over to all of them.

### What SPI is, electrically

The simplest way to picture SPI is as two shift registers connected in a ring, one in the controller and one in the peripheral. Each clock pulse moves one bit round the ring. Only the controller drives the clock.

Four signals do the work:

| Signal | Driven by | Job |
|---|---|---|
| SCLK | controller | every bit moves on a clock edge; no clock, no data |
| MOSI | controller | controller-out, peripheral-in data |
| MISO | peripheral | peripheral-out, controller-in data |
| CS (active low) | controller | selects one peripheral and marks where a transaction starts and ends |

All four lines are push-pull, meaning each one is actively driven both high and low. That's why there are no pull-up resistors and why the bus can run at megahertz rates.

The price is that there's no acknowledgement. If the peripheral is missing, unpowered or wired wrong, the controller can't tell. A write "succeeds", and a read returns whatever level MISO happens to float to, usually \`0xFF\` or \`0x00\`. So you can't trust a return code to tell you SPI is working. You verify it with a capture, or by reading back a value you already know.

### Mode: which clock edge samples the data

Both ends have to agree on when a bit is read. Two settings describe that. **CPOL** (clock polarity) is the level SCLK rests at between transactions. **CPHA** (clock phase) says whether data is sampled on the first or the second clock edge after CS falls. Two settings with two values each give four **SPI modes**:

| Mode | CPOL | CPHA | SCLK idles | Data sampled on | Data changes on |
|---|---|---|---|---|---|
| 0 | 0 | 0 | low | rising edge | falling edge |
| 1 | 0 | 1 | low | falling edge | rising edge |
| 2 | 1 | 0 | high | falling edge | rising edge |
| 3 | 1 | 1 | high | rising edge | falling edge |

How do you pick the right one? Find the timing diagram in the peripheral's datasheet and see which edge it samples on. Then choose a mode in which the controller changes MOSI on the *opposite* edge. That gives the data half a clock period to settle before it's sampled.`,
    {
      t: 'callout',
      kind: 'hw',
      title: 'The 74HC595 in one paragraph',
      md: `The 74HC595 contains two registers: an 8-stage **shift register** and an 8-bit **storage register**.

The shift register is where bits arrive. On each rising edge of SRCLK (pin 11), the level on SER (pin 14) enters stage A and every stage passes its bit to the next one. Stage H also appears on QH' (pin 9), which is there so you can cascade a second chip.

Nothing reaches the output pins while that's going on. The outputs change only when a rising edge on RCLK (pin 12) copies all eight stages into the storage register, which is what drives QA to QH.

Two more pins control the chip. OE (pin 13, active low) enables the outputs, and SRCLR (pin 10, active low) clears the shift register.

The supply range, the output current per pin and the total current limit for the package are in the datasheet's recommended operating conditions. With 1 kΩ resistors at 3.3 V, each LED draws roughly (3.3 V − 2 V) / 1 kΩ ≈ 1.3 mA, which is far inside any 74HC595's limits.`,
    },
    `### Why the chip-select line can be the latch

The 74HC595 has no chip select pin, which looks like a problem for an SPI driver that expects one. But look at what CS does during a transaction: it falls before the first clock and **rises** after the last one.

A rising edge after the last bit is exactly what RCLK needs. So you connect the driver's CS output to RCLK. The latch then happens at the end of every transaction with no extra code, and all eight outputs change at the same instant.`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Why the SPI peripheral instead of toggling GPIOs',
      md: `You could **bit-bang** this, which means producing the waveform yourself with three \`gpio_set_level\` calls per bit. It works for a shift register, and it's a good way to understand one.

The hardware SPI peripheral is still the better default, for four reasons. Its timing comes from a clock divider, so it doesn't depend on how long your code takes. Interrupts don't disturb it. It reaches megahertz speeds. And the same driver later talks to flash, displays and sensors with DMA.

Keep bit-banging as the fallback for when you've run out of SPI hosts, or when you need an odd bit count the peripheral can't produce.`,
    },
    {
      t: 'widget',
      name: 'spi-analyzer',
      props: { mode: 0 },
      caption:
        'Change the mode and the bit order, and watch which edge the data is sampled on. See if you can find the mode where the controller changes MOSI on the same edge the peripheral samples on.',
    },
  ],
  diagram: [
    {
      t: 'ascii',
      caption:
        'The wiring, pin by pin. The pin numbers are for the DIP-16 package. With the notch facing up, pin 1 is to the left of the notch.',
      text: `
ESP32 DevKit        74HC595 pin         Notes
------------        ----------------    ------------------------------------------
3V3                 16  VCC             100 nF from pin 16 to pin 8, close to the chip
3V3                 10  SRCLR (/MR)     held high = never clear the shift register
GND                  8  GND
GND                 13  OE              held low  = outputs always enabled
GPIO23 (MOSI)       14  SER             serial data in
GPIO18 (SCLK)       11  SRCLK           shift clock, rising edge
GPIO4  (CS)         12  RCLK            latch clock, rising edge
(nothing)            9  QH'             cascade output, leave open for now

74HC595 output      Load
--------------      -----------------------------------------------
15  QA              1 kΩ -> LED D0 anode, cathode -> GND
 1  QB              1 kΩ -> LED D1 -> GND
 2  QC              1 kΩ -> LED D2 -> GND
 3  QD              1 kΩ -> LED D3 -> GND
 4  QE              1 kΩ -> LED D4 -> GND
 5  QF              1 kΩ -> LED D5 -> GND
 6  QG              1 kΩ -> LED D6 -> GND
 7  QH              1 kΩ -> LED D7 -> GND

Logic analyser      Probe
--------------      -----------------------------------------------
CH0                 GPIO4  (CS / RCLK)
CH1                 GPIO18 (SCLK)
CH2                 GPIO23 (MOSI)
GND                 breadboard ground rail (always connect this first)
`,
    },
    {
      t: 'figure',
      svg: p6Figure,
      caption:
        'The ESP32 feeds the 74HC595, which drives eight LEDs. Three signal wires carry data, clock and latch. OE and SRCLR are tied off, so the chip is always enabled and never cleared.',
    },
    {
      t: 'ascii',
      text: p6Timing,
      caption: "What one transaction should look like on your capture. The timing isn't drawn to scale.",
    },
    {
      t: 'callout',
      kind: 'note',
      title: 'Why these pins, and adapting to other chips',
      md: `GPIO18, GPIO23 and GPIO4 are ordinary outputs on the original ESP32. None of them is a strapping pin (GPIO0, 2, 5, 12, 15), none belongs to the module's flash (GPIO6 to 11) and none is input-only (GPIO34 to 39).

The driver can route \`SPI2_HOST\` to any pins through the GPIO matrix. The maximum clock is lower through the matrix than on the host's dedicated pins (the limit is in the SPI master documentation), but that doesn't matter at 100 kHz.

On an **ESP32-S3** or **ESP32-C3**, keep \`SPI2_HOST\` (the C3 has only that one general-purpose host) and change the three pin numbers. Stay away from that chip's strapping pins and its USB pins: GPIO19/20 on the S3 and GPIO18/19 on the C3 carry the USB Serial/JTAG signals. Check the chip's GPIO page before you choose.`,
    },
  ],
  steps: [
    {
      title: 'Wire the shift register with the ESP32 unplugged',
      blocks: [
        `Place the 74HC595 across the breadboard's centre gap, so its two rows of pins sit on separate halves.

Wire power first: pin 16 to 3V3, pin 8 to GND, and the 100 nF capacitor directly between them. Then tie pin 10 (SRCLR) to 3V3 and pin 13 (OE) to GND.

Next add the eight resistor and LED pairs from QA…QH to ground. The cathode (the short leg, on the flat side of the LED) goes to ground. Leave the three signal wires off for now.

Plug in USB so the board supplies 3.3 V.`,
        {
          t: 'predict',
          q: 'No data has been sent. What will the LEDs show at power-up?',
          choices: [
            {
              t: 'All off, because the chip clears both registers at power-on',
              why: "The 74HC595 has no power-on reset. SRCLR clears only the shift register, and only while it's held low, and you've tied it high.",
            },
            {
              t: 'An arbitrary pattern that may differ between power-ups',
              ok: true,
              why: 'The flip-flops in the storage register power up in whatever state they happen to settle into, and nothing defines that state until the first latch. This is why the firmware writes 0x00 before it does anything else, and why a real product would hold OE high (outputs off) until that first write.',
            },
            {
              t: 'All on, because unconnected inputs float high and load ones into the outputs',
              why: "A floating input doesn't load anything into the storage register. Only a rising edge on RCLK does that. A floating RCLK might pick up such an edge from noise, but the pattern it latched would still be undefined.",
            },
          ],
          reveal:
            'Whatever you see, write it down, then power-cycle twice and compare. An undefined power-up state is a design problem, and when the outputs drive something that matters you solve it in hardware: a pull-up on OE that the firmware later overrides.',
        },
      ],
    },
    {
      title: 'Run the shift-register model on your PC',
      blocks: [
        `Before you touch the firmware, let's settle the question that causes the most confusion with shift registers: if you send a byte most-significant-bit first, which output does bit 0 end up on?

You can answer that on your PC. The model below is the chip reduced to two bytes of state and two functions, one for each clock pin.`,
        {
          t: 'predict',
          q: 'You send the byte `0x01` MSB first to one 74HC595, then pulse RCLK. Which LED lights?',
          choices: [
            {
              t: 'D0 on QA',
              ok: true,
              why: 'The first bit sent (bit 7) gets pushed furthest along and ends up in QH. The last bit sent (bit 0) has only just entered, so it sits in QA. That gives you a rule for MSB first: bit n of the byte drives output number n.',
            },
            {
              t: 'D7 on QH',
              why: 'That would be true if bit 0 were sent first, because the seven bits that follow would push it along. Here the order is MSB first, so work out which bit enters last.',
            },
            {
              t: 'None until a second byte is sent',
              why: "Eight clocks move eight bits all the way into the eight stages. The latch edge that follows makes the result visible, so there's no need for a second byte.",
            },
          ],
          reveal:
            'Compile and run the model to check your answer. Then read its `main`, which also shows what LSB-first does and where the bytes land in a two-chip chain.',
        },
        {
          t: 'code',
          lang: 'c',
          status: 'host-tested',
          caption: 'sr595_model.c. Build and run it with: gcc -Wall -Wextra -std=c11 sr595_model.c -o sr595 && ./sr595',
          code: String.raw`/* Software model of one or more cascaded 74HC595 shift registers.
 * Bit 0 of .shift is stage QA (nearest SER), bit 7 is QH (feeds QH'). */
#include <assert.h>
#include <stdint.h>
#include <stdio.h>

typedef struct {
    uint8_t shift;   /* the 8 shift-register flip-flops */
    uint8_t latch;   /* the 8 storage-register flip-flops that drive QA..QH */
} sr595_t;

/* Rising edge on SRCLK: every stage takes its neighbour's value and SER
 * enters QA. Returns the bit that was on QH' before the edge, which is
 * what a second chip wired to QH' would sample on that same edge. */
static int sr595_srclk_rise(sr595_t *s, int ser)
{
    int qh_out = (s->shift >> 7) & 1;
    s->shift = (uint8_t)((s->shift << 1) | (ser & 1));
    return qh_out;
}

/* Rising edge on RCLK: copy the shift register to the output pins. */
static void sr595_rclk_rise(sr595_t *s) { s->latch = s->shift; }

/* What an SPI master does for one byte, to a chain of n chips. */
static void spi_send_byte(sr595_t *chain, int n, uint8_t value, int msb_first)
{
    for (int i = 0; i < 8; i++) {
        int bit = msb_first ? (value >> (7 - i)) & 1 : (value >> i) & 1;
        for (int c = 0; c < n; c++)      /* bit ripples down the chain */
            bit = sr595_srclk_rise(&chain[c], bit);
    }
}

/* Bar-graph pattern: level 0..8 -> that many low-order outputs on. */
static uint8_t bar_pattern(unsigned level)
{
    if (level >= 8) return 0xFF;
    return (uint8_t)((1u << level) - 1u);
}

int main(void)
{
    sr595_t one = {0, 0};

    /* MSB first: bit n of the byte lands on output Q(A+n). */
    spi_send_byte(&one, 1, 0x01, 1);
    assert(one.latch == 0x00);           /* nothing visible until RCLK rises */
    sr595_rclk_rise(&one);
    assert(one.latch == 0x01);           /* only QA is high */

    /* LSB first: the byte comes out mirrored, 0x01 lights QH instead. */
    spi_send_byte(&one, 1, 0x01, 0);
    sr595_rclk_rise(&one);
    assert(one.latch == 0x80);

    /* Two chips: the FIRST byte sent ends up in the FAR chip. */
    sr595_t two[2] = {{0, 0}, {0, 0}};
    spi_send_byte(two, 2, 0xAA, 1);
    spi_send_byte(two, 2, 0x0F, 1);
    sr595_rclk_rise(&two[0]);
    sr595_rclk_rise(&two[1]);
    assert(two[0].latch == 0x0F && two[1].latch == 0xAA);

    assert(bar_pattern(0) == 0x00 && bar_pattern(3) == 0x07);
    assert(bar_pattern(8) == 0xFF && bar_pattern(200) == 0xFF);

    printf("sr595 model: all checks passed\n");
    return 0;
}`,
          explain: [
            {
              lines: '7-10',
              md: "The whole chip is 16 flip-flops. The model keeps the shift register and the storage register separate, and that separation is what lets you see why the outputs don't flicker while bits are moving.",
            },
            {
              lines: '15-20',
              md: "This is one rising edge on SRCLK. The function returns what QH' was showing *before* the edge, because a second chip clocked by the same edge samples the old value.",
            },
            {
              lines: '26-33',
              md: 'When an SPI master sends one byte, all that happens is eight of those edges, with the bits taken in the order you chose.',
            },
            {
              lines: '57-63',
              md: "In a chain, the first byte you send gets pushed through into the far chip. So send the far chip's data first.",
            },
          ],
        },
      ],
    },
    {
      title: 'Send bytes from the ESP32',
      blocks: [
        CMAKE_NOTE({ srcs: '"main.c"', req: 'esp_driver_spi' }),
        `Now connect the three signal wires you left off earlier: GPIO23 → pin 14, GPIO18 → pin 11 and GPIO4 → pin 12. Then flash this program.`,
        {
          t: 'code',
          lang: 'c',
          status: 'idf-built',
          caption: 'main/main.c',
          code: String.raw`/* Project 6: 74HC595 on SPI. ESP-IDF, original ESP32 DevKit. */
#include <stdint.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/spi_master.h"
#include "esp_err.h"
#include "esp_log.h"

#define SR_HOST    SPI2_HOST
#define PIN_SCLK   18      /* -> 74HC595 pin 11 SRCLK */
#define PIN_MOSI   23      /* -> 74HC595 pin 14 SER   */
#define PIN_MISO   19      /* not used by the 595; used by the flash extension */
#define PIN_LATCH  4       /* -> 74HC595 pin 12 RCLK, driven as chip select */

static const char *TAG = "p6";
static spi_device_handle_t s_sr;

static void sr_write(uint8_t value)
{
    spi_transaction_t t = {
        .flags   = SPI_TRANS_USE_TXDATA,   /* data lives inside the struct */
        .length  = 8,                      /* in BITS, not bytes */
        .tx_data = { value },
    };
    ESP_ERROR_CHECK(spi_device_polling_transmit(s_sr, &t));
}

void app_main(void)
{
    spi_bus_config_t bus = {
        .sclk_io_num   = PIN_SCLK,
        .mosi_io_num   = PIN_MOSI,
        .miso_io_num   = PIN_MISO,
        .quadwp_io_num = -1,
        .quadhd_io_num = -1,
    };
    ESP_ERROR_CHECK(spi_bus_initialize(SR_HOST, &bus, SPI_DMA_CH_AUTO));

    spi_device_interface_config_t dev = {
        .mode           = 0,               /* CPOL=0, CPHA=0 */
        .clock_speed_hz = 100 * 1000,      /* slow enough to see on a cheap analyser */
        .spics_io_num   = PIN_LATCH,       /* low during the byte, rises after it */
        .queue_size     = 1,
        /* .flags = SPI_DEVICE_BIT_LSBFIRST,   <- try this in step 5 */
    };
    ESP_ERROR_CHECK(spi_bus_add_device(SR_HOST, &dev, &s_sr));

    sr_write(0x00);                        /* known state: shift register powers up random */
    ESP_LOGI(TAG, "walking one bit across QA..QH");

    uint8_t pattern = 0x01;
    while (1) {
        sr_write(pattern);
        ESP_LOGI(TAG, "wrote 0x%02X", pattern);
        pattern = (uint8_t)(pattern << 1);
        if (pattern == 0) pattern = 0x01;
        vTaskDelay(pdMS_TO_TICKS(250));
    }
}`,
        },
        `You should see one LED lit, moving from D0 to D7 four times a second. The monitor should print \`wrote 0x01\`, \`0x02\`, \`0x04\` … in step with it.

If the light moves from D7 to D0 instead, or several LEDs are lit, don't fix it yet. Note the symptom and go on to the next step. Several different faults produce those symptoms, and the capture there tells you which one you have.`,
      ],
    },
    {
      title: 'Capture one transaction and decode it',
      blocks: [
        `Clip the analyser's ground to the breadboard ground rail first. Then connect CH0 to CS, CH1 to SCLK and CH2 to MOSI.

Set the sample rate to at least 1 MS/s. Here's why that number: the clock is 100 kHz, so 1 MS/s gives you 10 samples per clock period, which is enough to see the edges in the right order.

Trigger on a falling edge of CH0, since CS falling marks the start of a transaction. Add the SPI decoder and set it to CPOL 0, CPHA 0, MSB first, CS active low.

Now measure these with the cursors and write them down:

- SCLK period. You should see 10 µs (100 kHz).
- The number of clock pulses between CS falling and CS rising. You should see exactly 8.
- The level of SCLK while CS is high. You should see low.
- Whether MOSI changes on falling or rising edges of SCLK. You should see falling.
- The decoded bytes of consecutive transactions. You should see \`01 02 04 08 10 20 40 80\`.`,
        {
          t: 'widget',
          name: 'logic-analyzer',
          props: { capture: 'spi-mode0' },
          caption:
            'You can practise on a simulated capture first. Place the cursors, count the clocks and read the byte by hand before you turn the decoder on.',
        },
        {
          t: 'callout',
          kind: 'mistake',
          title: 'Analyser ground left off',
          md: `The analyser measures each channel against its ground clip. Without that clip it has no reference, and every channel shows noise or a copy of mains hum.

So when a capture looks like nonsense, check the ground first. Connect ground before the signal probes, every time.`,
        },
      ],
    },
    {
      title: 'Break it on purpose: bit order and mode',
      blocks: [
        `You've seen what a correct transaction looks like. Now let's see what the two most common configuration mistakes look like, so you can recognise them later. Change one thing at a time, and predict what will happen before you flash.

**Bit order.** Uncomment \`.flags = SPI_DEVICE_BIT_LSBFIRST\` in the device configuration.`,
        {
          t: 'predict',
          q: 'With LSB-first enabled and the firmware still writing 0x01, 0x02, 0x04 …, what will the LEDs do?',
          reveal:
            "The light walks the other way, from D7 to D0. The byte values in the log haven't changed. What changed is the order the bits leave the pin: bit 0 is now sent first, so it gets pushed all the way to QH. On the capture, the decoder (still set to MSB-first) now shows `80 40 20 …`. Remove the flag again before you go on.",
        },
        `**Mode.** Set \`.mode = 1\`. The controller now changes MOSI on the rising edge, which is the same edge the 74HC595 samples on.`,
        {
          t: 'predict',
          q: 'What do you expect with mode 1, and how confident can you be?',
          reveal:
            'The honest answer is "it depends on nanoseconds". The chip needs the data to be stable for a set-up time before the rising edge and for a hold time after it. In mode 1 the data changes just after that edge, so the chip most likely captures the *previous* bit. The pattern then appears shifted by one position, and the extra bit comes from wherever MOSI was resting. On some boards it may look correct, or fail only when warm. A design that works by luck on timing is a fault that has not happened yet. Look at the capture: the MOSI transitions now line up with the rising clock edges. Set the mode back to 0.',
        },
        `Finally try \`.mode = 3\`. You should see the LEDs behave correctly, because mode 3 also samples on the rising edge. On the capture, the only difference from mode 0 is that SCLK rests high. That's why many parts accept both mode 0 and mode 3. Return to mode 0.`,
      ],
    },
    {
      title: "Extension: read a flash chip's JEDEC ID on the same bus",
      blocks: [
        `So far you've only sent data. The shift register never answers, so it can't prove that MISO works. An SPI NOR flash chip can. Send it command \`0x9F\` and it returns three identification bytes (manufacturer, memory type, capacity), and its datasheet tells you what they should be. Those three bytes are called the **JEDEC ID**.

Wire the flash breakout: VCC to 3V3, GND to GND, CLK to GPIO18, DI (MOSI) to GPIO23, DO (MISO) to GPIO19 and CS to GPIO27. If the breakout exposes WP and HOLD pins, tie both to 3V3 so they're inactive. Before you connect it, confirm in the breakout's documentation that it's a 3.3 V part.

Add the code below, call \`flash_attach()\` after the shift register has been added, then read and log the ID once.`,
        {
          t: 'code',
          lang: 'c',
          status: 'idf-checked',
          caption: 'Additions to main.c',
          code: String.raw`/* Extension: read the JEDEC ID of an external SPI NOR flash chip that
 * shares SCLK/MOSI/MISO with the shift register and has its own CS. */
#define PIN_FLASH_CS  27

static spi_device_handle_t s_flash;

static void flash_attach(void)
{
    spi_device_interface_config_t dev = {
        .mode           = 0,
        .clock_speed_hz = 1 * 1000 * 1000,
        .spics_io_num   = PIN_FLASH_CS,
        .queue_size     = 1,
    };
    ESP_ERROR_CHECK(spi_bus_add_device(SR_HOST, &dev, &s_flash));
}

static void flash_read_jedec_id(uint8_t id[3])
{
    spi_transaction_t t = {
        .flags   = SPI_TRANS_USE_TXDATA | SPI_TRANS_USE_RXDATA,
        .length  = 32,                          /* 1 command byte + 3 reply bytes */
        .tx_data = { 0x9F, 0x00, 0x00, 0x00 },  /* 0x9F = Read JEDEC ID */
    };
    ESP_ERROR_CHECK(spi_device_polling_transmit(s_flash, &t));
    id[0] = t.rx_data[1];   /* manufacturer */
    id[1] = t.rx_data[2];   /* memory type  */
    id[2] = t.rx_data[3];   /* capacity     */
    /* rx_data[0] was clocked in while the command went out: ignore it. */
}`,
          explain: [
            {
              lines: '7-16',
              md: 'This adds a second device on the same host. It shares the three bus wires and has its own CS pin and its own clock speed. For each transaction the driver reprograms the clock divider and asserts the right CS.',
            },
            {
              lines: '20-25',
              md: 'SPI is always **full duplex**, meaning it sends and receives at the same time. So 32 clocks send four bytes and receive four bytes. The three zero bytes are only there to generate the clocks the reply needs.',
            },
            {
              lines: '26-29',
              md: "While the command byte was going out, the flash wasn't driving a reply yet. The byte received in that slot means nothing, and you have to skip it.",
            },
          ],
        },
        {
          t: 'predict',
          q: 'While the ESP32 talks to the flash chip, SCLK and MOSI are also connected to the 74HC595. Do the LEDs change?',
          choices: [
            {
              t: 'No: the bits are shifted in, but nothing latches them to the outputs',
              ok: true,
              why: "SRCLK toggles, so the 595's shift register does take in those bits. But RCLK is the 595's own CS line, and that stays high throughout a flash transaction. With no rising edge on RCLK, the storage register keeps driving the LEDs with the last byte it latched. The next sr_write() shifts in a full new byte before it latches, so the garbage never becomes visible.",
            },
            {
              t: 'Yes: they show the flash command bytes as each one finishes shifting in',
              why: 'That would only happen if RCLK saw a rising edge during or after the flash transaction. Check which signal drives RCLK, and what that signal does while a different device is selected.',
            },
            {
              t: 'No, because the 74HC595 ignores the clock while it is not selected',
              why: "The 595 has no select input at all. Its shift register follows SRCLK whenever SRCLK moves, so it isn't ignoring anything. Something else is protecting the outputs.",
            },
          ],
          reveal:
            'This only works because one transaction always shifts in a whole byte before it latches. If you ever latched without shifting eight fresh bits in first, the flash traffic would show up on the LEDs.',
        },
        `You should see three bytes that match the ID table in your flash chip's datasheet. For Winbond parts the manufacturer byte is \`0xEF\`. Look up the other two in the datasheet rather than trusting a web page.

If you see \`FF FF FF\` or \`00 00 00\`, the flash isn't driving MISO. Add MISO to the analyser on CH3, then check the wiring and CS.`,
      ],
    },
    {
      title: 'Debugging exercises',
      blocks: [
        `Each of these is a fault people really make. For each one, work out what's wrong from the symptom and the code before you open the solution.`,
        {
          t: 'exercise',
          prompt: `**Exercise A.** A colleague's function writes the shift register. The capture shows CS going low, a single clock pulse, and CS going high. On the board, each call makes the whole LED pattern move one place along instead of showing the new value. What is the bug?`,
          code: String.raw`static void sr_write(uint8_t value)
{
    spi_transaction_t t = {
        .flags   = SPI_TRANS_USE_TXDATA,
        .length  = 1,
        .tx_data = { value },
    };
    ESP_ERROR_CHECK(spi_device_polling_transmit(s_sr, &t));
}`,
          hints: [
            'Count the clock pulses in the capture. How many does one byte need?',
            'Look up which unit the `length` field of `spi_transaction_t` is measured in.',
          ],
          answer: {
            type: 'text',
            accept: ['bit', 'length', '\\b8\\b'],
            nudge: 'Think about the unit of one of the fields.',
          },
          solution: `\`length\` is in **bits**. With \`.length = 1\` the driver clocks out only the top bit of \`value\`, and then CS rises and latches.

So each call shifts the existing contents along by one stage and inserts one new bit. On the board that looks like the pattern crawling along. The fix is \`.length = 8\`.

The capture gave it away: one clock pulse per transaction, where a byte needs eight.`,
        },
        {
          t: 'exercise',
          prompt: `**Exercise B.** A board uses a display driver whose datasheet timing diagram shows data sampled on the **falling** edge of a clock that idles **high**. The firmware configures \`.mode = 0\`. Most commands work on the bench; in the field some units show corrupted characters when cold. Which mode should it be, and why did mode 0 appear to work?`,
          hints: [
            'The clock idles high. That alone tells you CPOL.',
            'With CPOL = 1, the first edge after CS falls is a falling edge. So is the sampling edge the first one or the second?',
            'In the wrong mode, when does the controller change MOSI, compared with the edge the peripheral samples on?',
          ],
          answer: {
            type: 'text',
            accept: ['mode\\s*2', '\\b2\\b', 'cpol\\s*=?\\s*1.*cpha\\s*=?\\s*0'],
            nudge:
              'Work out CPOL from the idle level, then CPHA from whether the sampling edge is the first or second edge.',
          },
          solution: `Let's take the two settings in turn. The clock idles high, so CPOL = 1. The first edge after CS falls is then a falling edge, and the part samples on it, so CPHA = 0. CPOL 1 with CPHA 0 is **mode 2**.

Why did mode 0 seem to work? In mode 0 the controller changes MOSI on falling edges, which is the very edge this peripheral samples on. Whether the peripheral captures the old bit or the new one then depends on propagation delays of a few nanoseconds, and those shift with temperature, supply voltage and trace length. It "worked" on the bench because of timing margin that was never guaranteed.

Verify the fix on a capture: MOSI must change on rising edges and stay stable across every falling edge.`,
        },
        {
          t: 'exercise',
          prompt: `**Exercise C.** The JEDEC ID code below prints \`FF EF 40\` for a chip whose datasheet says the ID is \`EF 40 16\`. Wiring is correct. What is wrong?`,
          code: String.raw`ESP_ERROR_CHECK(spi_device_polling_transmit(s_flash, &t));
id[0] = t.rx_data[0];
id[1] = t.rx_data[1];
id[2] = t.rx_data[2];`,
          hints: [
            'How many bytes does the controller receive during a 32-bit full-duplex transaction?',
            'What was the flash chip doing while the command byte was still being clocked into it?',
          ],
          answer: {
            type: 'text',
            accept: ['first', 'rx_data\\[1\\]', 'offset', 'command', 'dummy', 'skip', 'full.?duplex'],
            nudge: 'Think about what is on MISO during the first eight clocks.',
          },
          solution: `The reply starts **after** the command byte. During the first eight clocks the flash is still receiving \`0x9F\`, and its output is high-impedance, so the controller reads \`0xFF\` into \`rx_data[0]\`. The ID is in \`rx_data[1]\` to \`rx_data[3]\`.

Look at what was printed: the right bytes, one position late. That pattern is what you get when you forget that SPI receives a byte for every byte it sends.`,
        },
        {
          t: 'widget',
          name: 'protocol-debug',
          props: { scenario: 'spi-mode' },
          caption: 'A simulated SPI link with a fault in it. Diagnose it from the symptoms and the capture.',
        },
      ],
    },
  ],
  walkthrough: [
    `### What the driver calls do to the hardware

The program makes three driver calls. Let's take them one at a time and see what each does to the chip.

**\`spi_bus_initialize(SPI2_HOST, &bus, SPI_DMA_CH_AUTO)\`** claims one of the chip's SPI controllers and connects its internal signals to the three pads you named. On the ESP32, any peripheral signal can reach almost any pad through the **GPIO matrix**, which is a large multiplexer. The driver programs the matrix and sets each pad's direction.

\`quadwp_io_num\` and \`quadhd_io_num\` are the two extra data lines of quad SPI. You aren't using them here, so they're \`-1\`. The last argument lets the driver pick a DMA channel for long transfers. The 1-byte transfers in this project fit in the controller's own data buffer and don't use it.

**\`spi_bus_add_device(...)\`** doesn't touch the pins yet. It records the settings for one peripheral: the mode, the CS pad, and a clock divider computed from the peripheral clock so that SCLK is at or just below \`clock_speed_hz\`. Several devices with different settings can share one host, because the driver reprograms the controller at the start of each transaction.

**\`spi_device_polling_transmit(s_sr, &t)\`** performs one transaction and returns when it's finished:

1. It takes the bus and loads this device's mode and divider into the controller's registers.
2. It copies \`tx_data\` into the controller's data buffer register and writes the bit count (\`length\`) to the length register.
3. It drives CS low and sets the controller's start bit. From here on the hardware runs alone: a counter shifts one bit onto MOSI per SCLK period, most-significant bit first unless told otherwise.
4. It waits in a loop for the controller to clear the start bit (that's the "polling"), then raises CS.

The register names for steps 2 to 4 are in the SPI chapter of the ESP32 Technical Reference Manual. Reading that chapter next to your capture is a good way to connect the two.

### Why \`tx_data\` and not a pointer

\`spi_transaction_t\` normally carries \`tx_buffer\`, a pointer to your data. For up to four bytes, \`SPI_TRANS_USE_TXDATA\` stores the bytes inside the structure itself instead.

That helps in two ways. You avoid a pointer to a local variable outliving the function, and you avoid the DMA alignment rules for tiny transfers.

### Polling versus interrupt transactions

There are two ways to wait for a transfer. \`spi_device_transmit\` blocks the calling task and lets the SPI interrupt wake it when the transfer ends. \`spi_device_polling_transmit\` spins in a loop instead.

Which is better depends on how long the transfer is. For an 80 µs transfer, spinning costs less than two context switches. For a 4 kB display update the interrupt-driven call is the right one, because other tasks can run in the meantime.

### What happens at the pins of the 74HC595

Let's follow \`sr_write(0x81)\` edge by edge.

CS (RCLK) falls. That does nothing, because the 595 only acts on a rising RCLK. MOSI is set to bit 7, which is a 1. SCLK rises, and the 595's first flip-flop captures the 1. SCLK falls, and the controller puts bit 6, a 0, on MOSI.

This repeats eight times, and each rising edge pushes the earlier bits one stage along. After the eighth clock CS rises. All eight stages are copied to the storage register at once, so QA and QH go high together.

The LEDs never show an intermediate pattern, and that's the reason the chip has two registers.`,
  ],
  testing: [
    `Work through these tests in order. Each row tells you how to make the measurement and what you should see.

| Test | How | You should see |
|---|---|---|
| Walking light | Watch the LEDs | Exactly one LED lit, moving D0 → D7, one step every 250 ms |
| Log agrees with LEDs | Compare the monitor output with the lit LED | \`0x01\` with D0, \`0x80\` with D7 |
| Clock frequency | Put the cursors across 8 SCLK periods and divide by 8 | 10 µs per period (100 kHz), within the analyser's resolution |
| Clock count | Count the pulses between the CS edges | 8, never 7 or 9 |
| Mode | Set the decoder to mode 0, MSB-first | \`01 02 04 08 10 20 40 80\` repeating, with no framing warnings |
| Idle levels | Look between transactions | CS high, SCLK low |
| Latch timing | Zoom in on the end of a transaction | CS rises after the last falling SCLK edge, never before the eighth rising edge |
| All outputs | Temporarily make the loop write \`0xFF\` then \`0x00\` | All eight LEDs on, then all off. This finds a dead LED or a missing resistor |
| JEDEC ID (extension) | Log the three bytes, and add MISO on CH3 | The ID from the datasheet's table. The decoder shows \`9F\` on MOSI followed by three bytes on MISO |`,
    {
      t: 'callout',
      kind: 'note',
      title: 'What a correct capture proves, and what it does not',
      md: `A clean capture at the ESP32 pins proves that the firmware and the driver configuration are right. It doesn't prove the chip received the data. A wire in the wrong breadboard row still gives you a perfect capture.

So when the capture is right and the LEDs are wrong, move the probes to the 74HC595's own pins 14, 11 and 12 and capture again there.`,
    },
  ],
  troubleshooting: [
    {
      symptom: 'No LED ever lights',
      cause: 'OE (pin 13) is floating or tied high, the LEDs are in backwards, or the chip has no power.',
      fix: "Measure from pin 16 to pin 8: you should read 3.3 V. Measure pin 13: you should read 0 V. Check that each LED's cathode goes to ground. Then write `0xFF` to rule out a problem with the pattern.",
    },
    {
      symptom: 'LEDs show a random pattern that never changes',
      cause:
        "RCLK never sees a rising edge. Either the CS wire is on the wrong pin, or `spics_io_num` doesn't match the wiring.",
      fix: 'Probe pin 12 of the 595 itself. You should see it go low and then high once per write.',
    },
    {
      symptom: 'Pattern walks D7 to D0 instead of D0 to D7',
      cause: 'The bit order is LSB first, or the LEDs are wired to the outputs in reverse order.',
      fix: 'Remove `SPI_DEVICE_BIT_LSBFIRST`. If the capture decodes as `01 02 04` MSB-first, the firmware is right and the wiring is mirrored.',
    },
    {
      symptom: 'Pattern is off by one position or occasionally wrong',
      cause:
        'The mode is 1 or 2, so the data changes on the sampling edge. Or long, loose wires are causing ringing on SCLK, and the chip sees extra clock edges.',
      fix: 'Confirm mode 0 on the capture. Shorten the clock wire, keep ground close, then lower the clock speed and see whether the error rate changes.',
    },
    {
      symptom: 'LEDs change one position per write regardless of the value',
      cause: '`length` has been set in bytes (1) when it should be in bits (8).',
      fix: 'Count the clocks per transaction on the capture, then set `.length = 8`.',
    },
    {
      symptom: 'All LEDs flicker dimly while data is being sent',
      cause:
        'RCLK is tied to SRCLK (a common shortcut in tutorials), so the outputs follow the shift register one clock behind.',
      fix: 'Give RCLK its own signal (the CS line) so that the outputs change only at the end of a transaction.',
    },
    {
      symptom: '`spi_bus_initialize` returns `ESP_ERR_INVALID_STATE`',
      cause: 'The host has already been initialised, either by your own code running twice or by another component.',
      fix: 'Initialise the bus once at start-up, and add devices to it as you need them.',
    },
    {
      symptom: 'Board fails to boot or flash after wiring',
      cause:
        "You've connected a signal to a strapping pin (GPIO0, 2, 5, 12 or 15), and it holds that pin at the wrong level during reset.",
      fix: 'Move the signal to a GPIO that is not a strapping pin. Disconnect the wire and confirm the board boots again.',
    },
    {
      symptom: 'JEDEC ID reads `FF FF FF` or `00 00 00`',
      cause:
        "The flash isn't driving MISO. The CS pin is wrong, MISO isn't connected, HOLD or WP is floating low, or the part has no power.",
      fix: 'Probe CS at the flash chip, and probe MISO during the transaction. Tie HOLD and WP high.',
    },
  ],
  challenge: `Build a 16-LED bar graph that shows a level from 0 to 16, using **two** cascaded 74HC595s. Cascading means QH' of the first chip feeds SER of the second, and the two chips share SRCLK and RCLK.

- Use the model to decide the byte order before you write any firmware. Extend \`sr595_model.c\` with a test that proves your \`bar16()\` function lights the LEDs in order from the first chip to the second.
- Send both bytes in **one** transaction, so that all 16 outputs change on the same latch edge. Show on a capture that there are 16 clocks between the CS edges.
- Add brightness control without adding a GPIO per LED, by driving OE from an LEDC PWM channel. OE is active low, so work out which duty cycle means "off", and make sure the outputs are disabled from reset until your first write.
- Write down the worst-case current through each chip's supply pin with all LEDs on, and compare it with the datasheet's limit.

There's no solution given for this one. Your evidence is the passing model test, the capture and the current calculation.`,
  quiz: [
    {
      kind: 'concept',
      q: "A sensor's datasheet shows the clock idling low and data sampled on the falling edge. Which SPI mode do you configure?",
      choices: [
        {
          t: 'Mode 1',
          ok: true,
          why: 'Idle low means CPOL = 0. The first edge after CS falls is then a rising edge, so a part that samples on the falling edge is sampling on the second edge, which is CPHA = 1. CPOL 0 with CPHA 1 is mode 1.',
        },
        {
          t: 'Mode 0',
          why: 'Mode 0 does idle low, but it samples on the first (rising) edge. The controller would then be changing the data at exactly the moment this sensor samples it.',
        },
        {
          t: 'Mode 2',
          why: 'Mode 2 does sample on a falling edge, but its clock idles high. For this part, that would put the edge count after CS falls off by one edge.',
        },
        {
          t: 'Mode 3',
          why: 'Mode 3 idles high and samples on the rising edge. Both of those are the opposite of what this datasheet shows.',
        },
      ],
    },
    {
      kind: 'circuit',
      q: 'Two 74HC595s are cascaded. You send byte `A` then byte `B` in one transaction and latch. Where do they end up?',
      choices: [
        {
          t: '`B` in the chip connected to MOSI, `A` in the far chip',
          ok: true,
          why: "The eight clocks of the second byte push the first byte through the near chip and out of its QH' into the far chip. Whatever you send first travels furthest.",
        },
        {
          t: '`A` in the chip connected to MOSI, `B` in the far chip',
          why: 'That assumes each chip holds on to the first byte it sees. A shift register holds on to nothing: every clock moves every bit one stage further along.',
        },
        {
          t: 'Both chips hold `B`, since the second byte overwrites the first in each',
          why: "A shift register passes bits along; it doesn't overwrite them. Both chips would hold the same byte only if both SER pins were wired to MOSI in parallel. In a cascade, the second chip is fed from the first chip's QH' output.",
        },
      ],
    },
    {
      kind: 'code',
      q: 'What does this transaction put on the wire?',
      code: String.raw`spi_transaction_t t = {
    .flags   = SPI_TRANS_USE_TXDATA,
    .length  = 12,
    .tx_data = { 0xAB, 0xCD },
};`,
      choices: [
        {
          t: '12 clock pulses: all of 0xAB, then the top four bits of 0xCD',
          ok: true,
          why: '`length` is a count of bits. The driver sends the bytes in order, most-significant bit first, and stops after 12 bits: 1010 1011 1100.',
        },
        {
          t: '12 bytes, of which the last ten are zero padding',
          why: 'That reads `length` as a count of bytes. Check the unit in the `spi_transaction_t` documentation. Twelve bytes would also overrun the 4-byte `tx_data` array.',
        },
        {
          t: '16 clock pulses, because SPI always sends whole bytes',
          why: "The controller counts bits, so it isn't tied to whole bytes. Parts with 12-bit or 9-bit words depend on that.",
        },
      ],
    },
    {
      kind: 'concept',
      q: 'You write a configuration register of an SPI sensor and the function returns `ESP_OK`. What does that tell you about the sensor?',
      choices: [
        {
          t: 'Nothing: the call succeeds even with no sensor connected',
          ok: true,
          why: 'SPI has no acknowledgement. All the controller does is generate clocks and data. To know the write arrived, you have to read something back, such as the same register or an ID register.',
        },
        {
          t: 'The sensor acknowledged the write, as every SPI peripheral must',
          why: 'An acknowledge bit is a feature of I2C. SPI has no line a peripheral could use to signal that it received something.',
        },
        {
          t: 'The sensor is present, because otherwise the transfer would time out',
          why: 'A time-out needs something to wait for. At no point in an SPI transfer does the controller wait for the peripheral.',
        },
      ],
    },
    {
      kind: 'circuit',
      q: 'A learner ties RCLK and SRCLK of a 74HC595 together to save a pin. What is the visible effect?',
      choices: [
        {
          t: 'The LEDs ghost through intermediate patterns while bits shift',
          ok: true,
          why: 'Every clock now latches as well as shifts, so the storage register no longer works as a buffer that hides the bits in transit. The outputs also lag the shift register by one clock.',
        },
        {
          t: 'Nothing visible changes, because both pins are rising-edge clocks anyway',
          why: 'The two clocks have different jobs. One moves bits and the other publishes them. Merge them and you remove the reason the chip has two registers.',
        },
        {
          t: 'The chip stops shifting, because the latch freezes the shift register',
          why: 'SRCLK still gets its edges, so the shifting carries on. Think about what the storage register does on each of those same edges.',
        },
      ],
    },
    {
      kind: 'arch',
      q: 'Why is `spi_device_polling_transmit` a reasonable choice for writing one byte at 100 kHz but a poor one for sending a 4 kB display buffer?',
      choices: [
        {
          t: 'Polling keeps the CPU busy until the transfer ends, and 4 kB takes far longer',
          ok: true,
          why: "One byte is 80 µs of spinning. 4 kB at the same clock is about a third of a second, and for all of that time lower-priority tasks can't run. For a short transfer, the busy-wait is cheaper than blocking and being woken by an interrupt. For a long one, the interrupt-driven call lets the scheduler run other work.",
        },
        {
          t: 'Polling transfers cannot drive chip select, so a long transfer would lose its framing',
          why: 'Both kinds of call handle CS the same way. The difference is in what the calling task does while the hardware shifts the bits.',
        },
        {
          t: 'Polling transfers are limited to the four bytes that fit in the inline `tx_data` field',
          why: 'Four bytes is the size of the inline `tx_data` field. That has nothing to do with whether the driver polls or waits for an interrupt.',
        },
      ],
    },
  ],
};

// ───────────────────────────── Project 7: UART link ─────────────────────────────
const p7Figure = (() => {
  let b = box(20, 40, 150, 170, 'Board A', 'ESP32, NODE_ID 1') + box(430, 40, 150, 170, 'Board B', 'ESP32, NODE_ID 2');
  (
    [
      ['GPIO25 TX', 100],
      ['GPIO26 RX', 140],
      ['GND', 185],
    ] satisfies [string, number][]
  ).forEach(([n, y]) => {
    b += T(164, y + 4, n, 'end') + T(436, y + 4, n);
  });
  // crossover
  b += wire('170,100 250,100 350,140 430,140', 1) + wire('430,100 350,100 250,140 170,140', 2);
  b += arr(232, 100, 246, 100, 1) + arr(368, 100, 354, 100, 2);
  b += T(300, 88, 'TX crosses to RX', 'middle', 'font-size="10" opacity=".8"');
  b +=
    wire('170,185 430,185') +
    T(300, 178, 'common ground: the voltage reference', 'middle', 'font-size="10" opacity=".8"');
  b += wire('95,210 95,246', 0, true) + wire('505,210 505,246', 0, true);
  b += box(40, 246, 110, 30, 'USB: PC') + box(435, 246, 140, 30, 'USB: PC or supply');
  b +=
    T(300, 262, 'UART0 on each board stays the', 'middle', 'font-size="10" opacity=".7"') +
    T(300, 274, 'log and flashing port', 'middle', 'font-size="10" opacity=".7"');
  return svg(600, 290, b);
})();

const p7Frame = (() => {
  const cells: [string, string, number, number][] = [
    ['SOF', '0xA5', 70, 3],
    ['LEN', '0..32', 70, 1],
    ['TYPE', '1 byte', 70, 1],
    ['PAYLOAD', 'LEN bytes', 150, 2],
    ['CRC hi', '', 70, 4],
    ['CRC lo', '', 70, 4],
  ];
  let x = 20,
    b = '';
  for (const [name, sub, w, n] of cells) {
    b +=
      `<rect x="${x}" y="30" width="${w}" height="44" fill="var(--surface)" stroke="${col(n)}" stroke-width="1.8"/>` +
      T(x + w / 2, 49, name, 'middle', 'font-weight="700"') +
      T(x + w / 2, 65, sub, 'middle', 'font-size="10" opacity=".75"');
    x += w;
  }
  b +=
    wire('90,84 90,94 380,94 380,84', 4) +
    T(235, 110, 'CRC-16/CCITT-FALSE covers LEN, TYPE and PAYLOAD', 'middle', `fill="${col(4)}"`);
  b += T(20, 20, 'first byte on the wire') + T(520, 20, 'last', 'end');
  b += T(20, 136, 'Example, PING from node 1, sequence 0:   A5 03 01 01 00 00 BE 5A', 'start', 'font-size="11"');
  return svg(540, 146, b);
})();

const p7: Lab = {
  id: 'esp-p7',
  title: 'Project 7: UART communication between two microcontrollers',
  kind: 'Project',
  minutes: 180,
  summary:
    "You'll link two ESP32 boards over a second UART, then turn the raw byte stream into a protocol: frames with a length and a CRC, parsed by a state machine that survives noise, truncated frames and hostile lengths.",
  skills: ['esp-pb-uart-link', 'esp-pb-framing', 'esp-pb-debug-link'],
  objectives: [
    'Wire a UART link correctly, with TX to RX in both directions and a common ground, and explain what each wire is for.',
    'Configure a second UART with the ESP-IDF driver, so that UART0 stays free for logs.',
    'Use VIH, VOH and the absolute maximum ratings to decide whether two parts with different supply voltages can be connected directly.',
    'Explain why a stream of bytes needs framing, and design a frame with a start marker, a length, a type and a CRC.',
    'Write the receiver as a state machine that checks the length before using it and recovers from errors.',
    'Test protocol code on a PC before it ever runs on a board, then confirm the frames on a logic analyser.',
  ],
  hardware: [
    'Two ESP32 DevKit boards and two USB cables',
    'Three jumper wires (female to female if the boards have header pins)',
    'Logic analyser with at least 2 channels',
    'Optional, for the 5 V discussion: a 1 kΩ and a 2 kΩ resistor, or a level-shifter module',
  ],
  software: [
    'ESP-IDF v6.1',
    'Two serial monitors (`idf.py -p PORT monitor` in two terminals, one per board)',
    'gcc on your PC for the protocol tests',
    'PulseView or equivalent with a UART decoder',
  ],
  background: [
    `### The problem: a link that delivers bytes, and nothing more

One board measures something, and another board needs the measurement. A UART is the simplest link between them: two wires and no clock.

The catch is what a UART gives you. It delivers *bytes*. It has no idea where a message starts or ends, and it doesn't check what it delivers. Plug the cable in half-way through a transmission, or let a motor inject one noise spike, and the receiver sees garbage that looks exactly like data.

In this project you'll build the link first, and then the layer on top that makes it trustworthy.

### What is on the wire

A UART line rests high. A byte starts with one low **start bit**, which tells the receiver a byte is coming. Then come eight data bits, least-significant first, and then a high **stop bit**. That's 10 bit times per byte with the common 8N1 format.

There's no clock wire, so both ends have to agree in advance on how long a bit lasts. At 115200 baud a bit lasts 1/115200 s ≈ 8.68 µs, and a byte about 86.8 µs.

How does the receiver stay in step without a clock? It finds the falling edge of the start bit, then uses its own clock to sample the middle of each bit that follows. The two clocks may differ by a few percent before the last sample drifts into the wrong bit.

### Three wires, each for a reason

- **TX of A to RX of B**, and **TX of B to RX of A**. The names describe each board's own point of view: TX is where that board transmits. If you connect TX to TX you join two outputs. Nothing is received, and whenever the two outputs disagree they fight each other through the pin drivers.
- **Ground to ground.** A voltage is always measured between two points. "3.3 V on the RX pin" means 3.3 V above *that board's* ground. Without a shared ground, the receiver has no reference for the sender's signal, and the link works by accident or not at all.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'The missing ground that works on your desk',
      md: `Two boards plugged into the same PC already share a ground through their USB cables, so the link works with only two wires. Then you move one board to a battery or a separate charger, and it produces garbage.

Always fit the ground wire. Do not rely on a path through someone's computer.`,
    },
    `### Are the logic levels compatible?

Two ESP32 boards are both 3.3 V parts, so you can connect them directly. That won't always be true. Before you connect any two different parts, check three things in both datasheets:

1. **Will the receiver see a valid high?** The sender's minimum output-high voltage (VOH) must be above the receiver's minimum input-high voltage (VIH).
2. **Will the receiver see a valid low?** The sender's maximum output-low voltage (VOL) must be below the receiver's maximum input-low voltage (VIL).
3. **Will the receiver survive?** The sender's high level must not exceed the receiver's absolute maximum input voltage.

Let's run those checks for a 5 V microcontroller talking to an ESP32. Each direction is a separate question.

- **5 V TX into ESP32 RX fails check 3.** The ESP32 datasheet has no statement of 5 V tolerance. The only input limit it gives is VIH max = VDD + 0.3 V, which is 3.6 V on a 3.3 V supply (datasheet v5.3, Table 5-3). So you have to bring the voltage down, with a divider (1 kΩ on top and 2 kΩ to ground gives 5 V × 2/3 ≈ 3.3 V) or with a level shifter.
- **ESP32 TX into 5 V RX is a question for check 1.** The ESP32 drives close to 3.3 V (VOH min is 0.8 × VDD, which is 2.64 V, in the same table). A 5 V CMOS input often requires 0.6 or 0.7 × VCC, which is 3.0 V or 3.5 V. At 3.0 V it works with little margin. At 3.5 V it doesn't, and you need a level shifter. Read the VIH line of that part's DC characteristics. Do not guess from the family name.`,
    {
      t: 'widget',
      name: 'voltage-divider',
      props: { challenge: 'level-shift-5v-3v3' },
      caption:
        'Design the divider for a 5 V TX driving a 3.3 V RX. Then think about what its resistance does to edge speed at high baud rates.',
    },
    `### Why bytes are not messages

Suppose board A sends a 2-byte temperature every second, and board B starts listening in the middle of one. B takes the second byte of one reading and the first byte of the next as a pair. It's now one byte out of step, and nothing in the stream will ever put it right.

The rules that divide a byte stream into messages are called **framing**. A protocol needs:

- a way to **find the start** of a message (a start-of-frame marker, SOF),
- a way to know **how long** it is (a length field),
- a way to tell **what it means** (a type field),
- a way to **detect corruption** (a checksum or, better, a CRC),
- and a rule for **what to do when any of that fails** (drop, count, resynchronise).`,
    {
      t: 'figure',
      svg: p7Frame,
      caption: "The frame you'll use in this project. Each field is there to meet one of the needs listed above.",
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Why a CRC and not a simple sum, and why length is checked first',
      md: `The simplest check is an additive checksum: add up the bytes and send the total. It misses swapped bytes and many double-bit errors, because those leave the sum unchanged.

A **CRC** (cyclic redundancy check) does better. It treats the message as a polynomial and keeps the remainder of a division. A 16-bit CRC detects every single-bit and double-bit error in frames this short, every odd number of bit errors for this polynomial family, and every burst of up to 16 bits. It costs a few lines of code.

Now the length. The length byte arrives **before** the CRC can vouch for it. A receiver that trusts it blindly and copies that many bytes into a fixed buffer has a buffer overflow that anyone with access to the wire can trigger. So the length is range-checked the moment it arrives, and the CRC is checked before the payload is used.

One limit to keep in mind: a CRC protects against accidents, not attackers. It uses no secret, so anyone can compute a valid CRC for a malicious frame. Authenticity needs a keyed MAC, which is a topic of the security section.`,
    },
    {
      t: 'widget',
      name: 'packet-explorer',
      props: { challenge: 'fix-crc' },
      caption:
        'Flip a bit and watch how the checksum and the CRC react. Then look for a corruption that the simple checksum misses.',
    },
  ],
  diagram: [
    {
      t: 'ascii',
      caption: 'The wiring, pin by pin. You leave UART0 (the USB port) alone on both boards.',
      text: `
Board A (NODE_ID 1)      Board B (NODE_ID 2)      Purpose
-------------------      -------------------      -----------------------------------
GPIO25  (UART1 TX)  ---> GPIO26  (UART1 RX)       data A to B
GPIO26  (UART1 RX)  <--- GPIO25  (UART1 TX)       data B to A
GND                 ---- GND                      shared voltage reference
USB                      USB                      power, flashing, log output (UART0)

Logic analyser           Probe
--------------           ------------------------------------------
CH0                      Board A GPIO25 (A's TX = traffic from A)
CH1                      Board A GPIO26 (A's RX = traffic from B)
GND                      either board's GND
`,
    },
    {
      t: 'figure',
      svg: p7Figure,
      caption:
        "Two boards joined by three wires. The part to get right is the crossover: each transmitter drives the other board's receiver.",
    },
    {
      t: 'callout',
      kind: 'note',
      title: 'Why UART1 on GPIO25 and GPIO26, and adapting to other chips',
      md: `UART0 already has a job: it carries the boot log, the \`ESP_LOG\` output and flashing. So the link needs another port.

On the original ESP32, UART1's default pins fall in the range used by the module's flash, so you have to remap them with \`uart_set_pin\`. GPIO25 and GPIO26 are free, aren't strapping pins and can be outputs.

\`UART_NUM_1\` also exists on the **ESP32-C3** (which has only two UARTs) and the **ESP32-S3**. On those chips choose two free GPIOs, and avoid the strapping pins and the USB pins (GPIO18/19 on the C3, GPIO19/20 on the S3).`,
    },
  ],
  steps: [
    {
      title: 'Test the protocol code on your PC first',
      blocks: [
        `The code that builds and parses frames (the **codec**) has no ESP-IDF calls in it, and that's deliberate. It compiles with any C compiler, so you can run hundreds of test cases in a second on your PC.

That includes cases that are tedious to produce on a real wire: every possible single-bit error, a truncated frame, a hostile length.

Create \`frame.h\`, \`frame.c\` and \`frame_test.c\` in a folder on your PC.`,
        {
          t: 'code',
          lang: 'c',
          status: 'host-tested',
          caption: 'frame.h',
          code: String.raw`/* frame.h - a small framed protocol for a UART link. No ESP-IDF includes:
 * this file and frame.c compile unchanged on a PC.
 *
 *   SOF   LEN   TYPE   PAYLOAD[LEN]   CRC_HI  CRC_LO
 *   0xA5  0..32  any    LEN bytes      CRC-16/CCITT-FALSE over LEN..PAYLOAD
 */
#ifndef FRAME_H
#define FRAME_H

#include <stddef.h>
#include <stdint.h>

#define FRAME_SOF          0xA5u
#define FRAME_MAX_PAYLOAD  32u
#define FRAME_OVERHEAD     5u     /* SOF + LEN + TYPE + 2 CRC bytes */

typedef enum {
    FP_WAIT_SOF, FP_LEN, FP_TYPE, FP_PAYLOAD, FP_CRC_HI, FP_CRC_LO
} fp_state_t;

typedef enum {
    FP_NONE,      /* byte consumed, no complete frame yet            */
    FP_FRAME,     /* a valid frame is in .type / .len / .payload     */
    FP_ERR_LEN,   /* LEN field larger than FRAME_MAX_PAYLOAD         */
    FP_ERR_CRC    /* frame arrived complete but the CRC did not match */
} fp_result_t;

typedef struct {
    fp_state_t state;
    uint8_t    len;
    uint8_t    type;
    uint8_t    idx;
    uint8_t    payload[FRAME_MAX_PAYLOAD];
    uint16_t   crc_calc;   /* running CRC of what has arrived   */
    uint16_t   crc_rx;     /* CRC taken from the wire           */
    uint32_t   n_ok, n_bad_crc, n_bad_len, n_timeout;
} frame_parser_t;

uint16_t    crc16_ccitt(uint16_t crc, const uint8_t *data, size_t len);
size_t      frame_encode(uint8_t type, const uint8_t *payload, uint8_t len,
                         uint8_t *out, size_t out_size);
void        frame_parser_init(frame_parser_t *p);
void        frame_parser_timeout(frame_parser_t *p);
fp_result_t frame_parser_feed(frame_parser_t *p, uint8_t byte);

#endif`,
        },
        {
          t: 'predict',
          q: 'Before reading `frame.c`: the receiver is in the middle of a payload when a byte equal to 0xA5 (the SOF value) arrives. What should it do?',
          choices: [
            {
              t: 'Store it as payload like any other byte',
              ok: true,
              why: "Inside a frame, a byte's position decides what it means. The length field has already said how many payload bytes follow, and this is one of them. 0xA5 only counts as a start marker while the parser is waiting for one. If the frame is corrupted, the CRC catches it, so the parser has no need to guess.",
            },
            {
              t: 'Restart the frame, because SOF always marks a start',
              why: "Then no payload could ever contain 0xA5, and a counter passing through 165 would break the link. A protocol that wants SOF to always mean a start has to escape the marker inside payloads (byte stuffing), and this one doesn't.",
            },
            {
              t: 'Report an error and discard the frame',
              why: "The byte is legal data. If the parser rejected it, the protocol couldn't carry one of the 256 possible byte values.",
            },
          ],
          reveal:
            'This choice has a cost. After a corrupted length, the parser may be out of step until it happens to find a real SOF. The inter-byte timeout and the CRC put a bound on how long that lasts, and step 5 lets you watch it happen.',
        },
        {
          t: 'code',
          lang: 'c',
          status: 'host-tested',
          caption: 'frame.c',
          code: String.raw`/* frame.c - CRC, encoder and receive state machine. Pure C11. */
#include "frame.h"
#include <string.h>

/* CRC-16/CCITT-FALSE: polynomial 0x1021, initial value 0xFFFF, no bit
 * reflection, no final XOR. Check value for "123456789" is 0x29B1.
 * Pass 0xFFFF as crc for the first call; pass the previous result to
 * continue over more data. */
uint16_t crc16_ccitt(uint16_t crc, const uint8_t *data, size_t len)
{
    for (size_t i = 0; i < len; i++) {
        crc ^= (uint16_t)((uint16_t)data[i] << 8);
        for (int b = 0; b < 8; b++) {
            if (crc & 0x8000u)
                crc = (uint16_t)((crc << 1) ^ 0x1021u);
            else
                crc = (uint16_t)(crc << 1);
        }
    }
    return crc;
}

/* Returns the number of bytes written to out, or 0 if it does not fit. */
size_t frame_encode(uint8_t type, const uint8_t *payload, uint8_t len,
                    uint8_t *out, size_t out_size)
{
    size_t total = (size_t)len + FRAME_OVERHEAD;
    if (len > FRAME_MAX_PAYLOAD || out_size < total) return 0;
    if (len > 0 && payload == NULL) return 0;

    out[0] = FRAME_SOF;
    out[1] = len;
    out[2] = type;
    if (len > 0) memcpy(&out[3], payload, len);
    uint16_t crc = crc16_ccitt(0xFFFFu, &out[1], (size_t)len + 2u);
    out[3 + len] = (uint8_t)(crc >> 8);
    out[4 + len] = (uint8_t)(crc & 0xFFu);
    return total;
}

void frame_parser_init(frame_parser_t *p)
{
    memset(p, 0, sizeof *p);
    p->state = FP_WAIT_SOF;
}

/* Call when the line has been silent for longer than a frame can pause.
 * A half-received frame is abandoned so the next SOF starts cleanly. */
void frame_parser_timeout(frame_parser_t *p)
{
    if (p->state != FP_WAIT_SOF) {
        p->n_timeout++;
        p->state = FP_WAIT_SOF;
    }
}

fp_result_t frame_parser_feed(frame_parser_t *p, uint8_t byte)
{
    switch (p->state) {
    case FP_WAIT_SOF:
        if (byte == FRAME_SOF) p->state = FP_LEN;
        return FP_NONE;                      /* anything else is noise */

    case FP_LEN:
        if (byte > FRAME_MAX_PAYLOAD) {      /* check BEFORE using it  */
            p->n_bad_len++;
            p->state = FP_WAIT_SOF;
            return FP_ERR_LEN;
        }
        p->len = byte;
        p->idx = 0;
        p->crc_calc = crc16_ccitt(0xFFFFu, &byte, 1);
        p->state = FP_TYPE;
        return FP_NONE;

    case FP_TYPE:
        p->type = byte;
        p->crc_calc = crc16_ccitt(p->crc_calc, &byte, 1);
        p->state = (p->len == 0) ? FP_CRC_HI : FP_PAYLOAD;
        return FP_NONE;

    case FP_PAYLOAD:
        p->payload[p->idx++] = byte;         /* idx < len <= MAX here  */
        p->crc_calc = crc16_ccitt(p->crc_calc, &byte, 1);
        if (p->idx == p->len) p->state = FP_CRC_HI;
        return FP_NONE;

    case FP_CRC_HI:
        p->crc_rx = (uint16_t)((uint16_t)byte << 8);
        p->state = FP_CRC_LO;
        return FP_NONE;

    case FP_CRC_LO:
        p->crc_rx |= byte;
        p->state = FP_WAIT_SOF;
        if (p->crc_rx == p->crc_calc) {
            p->n_ok++;
            return FP_FRAME;
        }
        p->n_bad_crc++;
        return FP_ERR_CRC;
    }
    p->state = FP_WAIT_SOF;                  /* corrupted state: recover */
    return FP_NONE;
}`,
          explain: [
            {
              lines: '9-21',
              md: "This is a bitwise CRC. You XOR the byte into the top of the 16-bit register. Then, for each of its 8 bits, you shift left, and if a 1 fell out of the top you XOR in the polynomial 0x1021. It's long division in base 2, where subtraction is XOR. This version is slow but tiny. A table-driven version trades 512 bytes of flash for speed.",
            },
            {
              lines: '24-39',
              md: "If something doesn't fit, the encoder refuses it. It never truncates. The CRC is computed over the bytes already placed in the output buffer, so what gets checked is exactly what gets sent.",
            },
            {
              lines: '49-55',
              md: "This is the way out of a stuck frame. If the line goes quiet in the middle of a frame, the rest isn't coming, so the parser abandons it and the next SOF is recognised.",
            },
            {
              lines: '64-74',
              md: 'These are the lines that matter for security. The length is compared with the buffer size *before* it is stored or used. Every later write to `payload` is safe because of this check.',
            },
            {
              lines: '82-86',
              md: '`idx` can never reach `FRAME_MAX_PAYLOAD`, for two reasons: `len` was bounded earlier, and the state changes when `idx == len`.',
            },
            {
              lines: '93-101',
              md: "Only now, with the CRC matching, does the parser report the frame to the caller. A bad frame gets counted. It isn't silently dropped, because counters are how you find a flaky link.",
            },
            {
              lines: '103-104',
              md: 'With a valid enum this default path is unreachable. But RAM can be corrupted, and falling back to a known state costs two lines.',
            },
          ],
        },
        {
          t: 'code',
          lang: 'c',
          status: 'host-tested',
          caption:
            'frame_test.c. Build and run it with: gcc -Wall -Wextra -std=c11 frame.c frame_test.c -o frame_test && ./frame_test',
          code: String.raw`/* frame_test.c - PC test for frame.c.
 * Build: gcc -Wall -Wextra -std=c11 frame.c frame_test.c -o frame_test */
#include "frame.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>

/* Feed a buffer; return how many good frames came out, remember the last. */
static int feed(frame_parser_t *p, const uint8_t *buf, size_t n,
                fp_result_t *last_err)
{
    int good = 0;
    for (size_t i = 0; i < n; i++) {
        fp_result_t r = frame_parser_feed(p, buf[i]);
        if (r == FP_FRAME) good++;
        else if (r != FP_NONE && last_err) *last_err = r;
    }
    return good;
}

int main(void)
{
    /* 1. Published check value for this CRC variant. */
    assert(crc16_ccitt(0xFFFFu, (const uint8_t *)"123456789", 9) == 0x29B1u);

    /* 2. Byte-at-a-time CRC equals one-shot CRC. */
    uint16_t c = 0xFFFFu;
    for (int i = 0; i < 9; i++) c = crc16_ccitt(c, (const uint8_t *)"123456789" + i, 1);
    assert(c == 0x29B1u);

    /* 3. Encode a frame and print it so you can compare with a capture. */
    uint8_t buf[FRAME_MAX_PAYLOAD + FRAME_OVERHEAD];
    const uint8_t ping[2] = { 0x00, 0x2A };
    size_t n = frame_encode(0x01, ping, sizeof ping, buf, sizeof buf);
    assert(n == 7 && buf[0] == 0xA5 && buf[1] == 2 && buf[2] == 0x01);
    printf("PING frame:");
    for (size_t i = 0; i < n; i++) printf(" %02X", buf[i]);
    printf("\n");

    /* 4. Round trip. */
    frame_parser_t p;
    frame_parser_init(&p);
    assert(feed(&p, buf, n, NULL) == 1);
    assert(p.type == 0x01 && p.len == 2 && memcmp(p.payload, ping, 2) == 0);

    /* 5. Every single-bit error in the frame is rejected (none yields a frame). */
    for (size_t bit = 0; bit < n * 8; bit++) {
        uint8_t bad[sizeof buf];
        memcpy(bad, buf, n);
        bad[bit / 8] ^= (uint8_t)(1u << (bit % 8));
        frame_parser_t q;
        frame_parser_init(&q);
        int good = feed(&q, bad, n, NULL);
        frame_parser_timeout(&q);          /* line goes quiet afterwards */
        assert(good == 0);
    }

    /* 6. Noise before the frame, then two frames back to back. */
    const uint8_t noise[] = { 0x00, 0xFF, 0x13, 0x37 };
    frame_parser_init(&p);
    assert(feed(&p, noise, sizeof noise, NULL) == 0);
    assert(feed(&p, buf, n, NULL) == 1);
    assert(feed(&p, buf, n, NULL) == 1);
    assert(p.n_ok == 2);

    /* 7. Oversized LEN is refused before any payload byte is stored. */
    const uint8_t huge[] = { 0xA5, 0xFF };
    fp_result_t err = FP_NONE;
    frame_parser_init(&p);
    feed(&p, huge, sizeof huge, &err);
    assert(err == FP_ERR_LEN && p.n_bad_len == 1 && p.state == FP_WAIT_SOF);

    /* 8. A frame cut off half way, a silence, then a good frame. */
    frame_parser_init(&p);
    feed(&p, buf, 4, NULL);
    frame_parser_timeout(&p);
    assert(p.n_timeout == 1);
    assert(feed(&p, buf, n, NULL) == 1);

    /* 9. Zero-length payload and maximum-length payload. */
    n = frame_encode(0x7F, NULL, 0, buf, sizeof buf);
    assert(n == 5);
    frame_parser_init(&p);
    assert(feed(&p, buf, n, NULL) == 1 && p.len == 0);
    uint8_t big[FRAME_MAX_PAYLOAD];
    for (unsigned i = 0; i < sizeof big; i++) big[i] = (uint8_t)i;
    n = frame_encode(0x02, big, (uint8_t)sizeof big, buf, sizeof buf);
    assert(n == sizeof buf);
    assert(feed(&p, buf, n, NULL) == 1 && p.len == FRAME_MAX_PAYLOAD);
    assert(frame_encode(0x02, big, 33, buf, sizeof buf) == 0);
    assert(frame_encode(0x02, big, 8, buf, 12) == 0);

    printf("frame: all checks passed\n");
    return 0;
}`,
        },
        `You should see a line \`PING frame: A5 02 01 00 2A DB B0\` and then \`frame: all checks passed\`. If an assertion fails, the program stops and prints the file and line.

Test 5 is worth reading closely. It flips each of the 56 bits of a frame in turn and confirms that not one of the damaged frames is accepted.`,
        {
          t: 'widget',
          name: 'state-machine',
          props: { machine: 'uart-parser' },
          caption:
            'Step a frame parser one byte at a time and watch the state change. Then feed it a bad length and a truncated frame and see what it does.',
        },
      ],
    },
    {
      title: "Loopback: prove one board's UART and pins",
      blocks: [
        CMAKE_NOTE({ srcs: '"main.c" "frame.c"', req: 'esp_driver_uart' }),
        `Copy \`frame.h\` and \`frame.c\` into the project's \`main\` folder. Start from the full program in step 4, but don't use all of it yet. For now, replace the body of the \`while (1)\` loop in \`app_main\` with the raw test below, and don't create \`rx_task\`.

On **one** board, connect a single jumper from GPIO25 to GPIO26. That joins the board's own TX to its own RX, so it hears what it sends. This is called a **loopback test**.`,
        {
          t: 'code',
          lang: 'c',
          status: 'idf-checked',
          caption: 'Raw send and receive, for bring-up only',
          code: String.raw`/* Step 2: prove the UART and the wire before adding any protocol.
 * Replace the body of app_main's while loop with this. */
const char msg[] = "hello\n";
uart_write_bytes(LINK_UART, msg, sizeof msg - 1);

uint8_t rx[32];
int n = uart_read_bytes(LINK_UART, rx, sizeof rx, pdMS_TO_TICKS(100));
if (n > 0) {
    ESP_LOGI(TAG, "received %d byte(s)", n);
    ESP_LOG_BUFFER_HEXDUMP(TAG, rx, n, ESP_LOG_INFO);
} else {
    ESP_LOGW(TAG, "nothing received");
}
vTaskDelay(pdMS_TO_TICKS(1000));`,
        },
        `You should see \`received 6 byte(s)\` and a hex dump of \`68 65 6c 6c 6f 0a\` every second. Now pull the jumper out, and you should see \`nothing received\`.

Why bother with this before connecting the second board? A loopback proves the UART configuration, both pin assignments and your monitor, with only one board involved. If the two boards later fail to talk, you already know each one works alone.`,
      ],
    },
    {
      title: 'Connect two boards and exchange raw bytes',
      blocks: [
        `Flash the same raw test to the second board. Then unplug both boards and wire the three connections from the table: TX to RX twice, and ground to ground. Plug both boards back in and open a monitor on each.`,
        {
          t: 'predict',
          q: 'Both boards send "hello\\n" once a second and neither knows when the other started. Will each read always return exactly the 6 bytes of one message?',
          choices: [
            {
              t: 'No: a read returns whatever has arrived, which may be part of a message or several',
              ok: true,
              why: "`uart_read_bytes` knows nothing about your messages. When the timeout ends, it returns whatever is in the driver's buffer. Depending on how the two boards' loops happen to line up, you'll see 6 bytes, sometimes fewer and sometimes 12. That is the problem framing solves.",
            },
            {
              t: 'Yes: the driver delivers the bytes of each `uart_write_bytes` call as one unit',
              why: 'A UART has no concept of a write call. On the wire, the bytes of one call and the bytes of the next are consecutive characters with some idle time between them, and nothing marks where a call ended.',
            },
            {
              t: 'Yes, as long as the baud rates match, since the idle gap separates the messages',
              why: "Matching baud rates make each *byte* arrive intact. They don't say anything about how the reader groups the bytes. A read that times out in the middle of a message, or that spans two messages, takes no notice of any gap.",
            },
          ],
          reveal:
            "Leave it running for a minute and look for a read that doesn't return 6 bytes. Then capture CH0 and CH1 with the UART decoder set to 115200 8N1. You should see the line idling high, each byte 10 bits long, and one bit lasting about 8.7 µs. Sample at 1 MS/s or more, so that each bit gets at least 8 samples.",
        },
      ],
    },
    {
      title: 'Run the framed protocol',
      blocks: [
        `You've seen that raw reads don't line up with messages. Now replace the test with the full program, which adds the framing. Flash it to both boards, with \`NODE_ID\` set to 1 on one board and 2 on the other.`,
        {
          t: 'code',
          lang: 'c',
          status: 'idf-built',
          caption: 'main/main.c. The file is the same on both boards except for NODE_ID.',
          code: String.raw`/* Project 7: framed UART link between two ESP32 boards. Flash the same
 * program to both; set NODE_ID to 1 on one board and 2 on the other. */
#include <stdint.h>
#include <string.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/uart.h"
#include "esp_err.h"
#include "esp_log.h"
#include "frame.h"

#define NODE_ID      1
#define LINK_UART    UART_NUM_1
#define PIN_LINK_TX  25
#define PIN_LINK_RX  26
#define LINK_BAUD    115200

#define TYPE_PING    0x01
#define TYPE_PONG    0x02

static const char *TAG = "p7";

static void link_send(uint8_t type, const uint8_t *payload, uint8_t len)
{
    uint8_t buf[FRAME_MAX_PAYLOAD + FRAME_OVERHEAD];
    size_t n = frame_encode(type, payload, len, buf, sizeof buf);
    if (n == 0) {
        ESP_LOGE(TAG, "frame too long (%u)", (unsigned)len);
        return;
    }
    uart_write_bytes(LINK_UART, buf, n);
}

static void rx_task(void *arg)
{
    (void)arg;
    frame_parser_t fp;
    frame_parser_init(&fp);
    uint8_t chunk[64];

    while (1) {
        /* Wait up to 50 ms for bytes. A return of 0 means the line was quiet. */
        int n = uart_read_bytes(LINK_UART, chunk, sizeof chunk, pdMS_TO_TICKS(50));
        if (n <= 0) {
            frame_parser_timeout(&fp);
            continue;
        }
        for (int i = 0; i < n; i++) {
            switch (frame_parser_feed(&fp, chunk[i])) {
            case FP_FRAME:
                ESP_LOGI(TAG, "rx type=0x%02X len=%u", fp.type, (unsigned)fp.len);
                if (fp.len > 0) ESP_LOG_BUFFER_HEX(TAG, fp.payload, fp.len);
                if (fp.type == TYPE_PING)
                    link_send(TYPE_PONG, fp.payload, fp.len);   /* echo it back */
                break;
            case FP_ERR_CRC:
                ESP_LOGW(TAG, "bad CRC (total %u)", (unsigned)fp.n_bad_crc);
                break;
            case FP_ERR_LEN:
                ESP_LOGW(TAG, "bad length (total %u)", (unsigned)fp.n_bad_len);
                break;
            case FP_NONE:
                break;
            }
        }
    }
}

void app_main(void)
{
    const uart_config_t cfg = {
        .baud_rate  = LINK_BAUD,
        .data_bits  = UART_DATA_8_BITS,
        .parity     = UART_PARITY_DISABLE,
        .stop_bits  = UART_STOP_BITS_1,
        .flow_ctrl  = UART_HW_FLOWCTRL_DISABLE,
        .source_clk = UART_SCLK_DEFAULT,
    };
    /* 1024-byte RX ring buffer, no TX buffer (writes block until sent to the FIFO),
     * no event queue. */
    ESP_ERROR_CHECK(uart_driver_install(LINK_UART, 1024, 0, 0, NULL, 0));
    ESP_ERROR_CHECK(uart_param_config(LINK_UART, &cfg));
    ESP_ERROR_CHECK(uart_set_pin(LINK_UART, PIN_LINK_TX, PIN_LINK_RX,
                                 UART_PIN_NO_CHANGE, UART_PIN_NO_CHANGE));

    xTaskCreate(rx_task, "link_rx", 4096, NULL, 5, NULL);

    uint16_t seq = 0;
    while (1) {
        uint8_t payload[3] = { NODE_ID, (uint8_t)(seq >> 8), (uint8_t)seq };
        link_send(TYPE_PING, payload, sizeof payload);
        ESP_LOGI(TAG, "tx PING seq=%u", (unsigned)seq);
        seq++;
        vTaskDelay(pdMS_TO_TICKS(NODE_ID == 1 ? 1000 : 1700));
    }
}`,
        },
        `On each board you should see three kinds of line:

- \`tx PING seq=N\` at that board's own interval,
- \`rx type=0x01 len=3\` with the other board's node number and sequence,
- \`rx type=0x02 len=3\` echoing its own PING back.

The two intervals differ on purpose (1.0 s and 1.7 s). That makes the boards drift relative to each other, so sometimes they transmit at the same moment. A UART link is full duplex, so that has to work.

On the analyser, the first PING from node 1 should decode as \`A5 03 01 01 00 00 BE 5A\`. It's 8 bytes, so it lasts 8 × 86.8 µs ≈ 0.69 ms. The reply on the other channel should decode as \`A5 03 02 01 00 00 25 86\`.`,
      ],
    },
    {
      title: 'Attack your own link',
      blocks: [
        `So far the receiver has only seen good frames, and that proves very little. A receiver is only proven once it has been fed bad input. With both boards running and both monitors visible, try these three things:

1. **Pull the A-to-B data wire out for a second and push it back.** You should see board B log either nothing or a \`bad CRC\` for the interrupted frame, and then resume with correct sequence numbers. It must not print a frame with wrong contents.
2. **Touch the loose end of that wire to GND and 3V3 a few times** before you reconnect it. That injects edges, and the UART interprets them as bytes. You should see the \`bad CRC\` or \`bad length\` counts rise, and normal reception continue afterwards.
3. **Reset board A in the middle of traffic.** While it boots, the UART isn't driving its TX pin. You should see board B's counters possibly increase, and then clean frames again.`,
        {
          t: 'predict',
          q: 'In `rx_task`, what would happen if you deleted the call to `frame_parser_timeout()` and a frame was cut off after its LEN byte announced 32 bytes?',
          reveal:
            "The parser would sit in the payload state, waiting for the rest. When the next good frame arrived, its bytes (including its SOF) would be consumed as the old frame's payload, and its CRC check would fail. So one truncated frame costs you the next good frame, or more than one. The timeout limits the damage to the frame that was actually broken. Try it: remove the call, repeat test 1 several times, and compare the `bad CRC` count.",
        },
      ],
    },
    {
      title: 'Debugging exercises',
      blocks: [
        {
          t: 'exercise',
          prompt: `**Exercise A.** Two boards are wired GPIO25 to GPIO25, GPIO26 to GPIO26, and ground to ground. Each board passes the loopback test alone. Together, neither receives anything. With a multimeter, both data wires read about 3.3 V when idle. Name the fault and say why measuring idle voltage could not find it.`,
          hints: [
            'What level does a UART TX pin rest at? And what does an RX pin read when nothing is driving it?',
            'Work out which pins are outputs. What is each of them connected to?',
          ],
          answer: {
            type: 'text',
            accept: ['tx.*tx', 'cross', 'swap', 'rx.*rx'],
            nudge: 'Look at which signal on one board meets which signal on the other.',
          },
          solution: `TX is wired to TX, and RX to RX.

Here's why the multimeter couldn't find it. Both TX outputs rest high, so the TX-to-TX wire reads 3.3 V whether the wiring is right or wrong. The RX-to-RX wire is driven by nobody, and reads whatever the inputs float to or are pulled to. The idle voltage looks plausible in both cases.

There's a worse effect too. When one board sends a start bit (low) while the other's TX is high, the two push-pull outputs are shorted against each other for a bit time.

The fix is the crossover. The way to find the fault is a capture on each board's RX pin: no activity ever appears there.`,
        },
        {
          t: 'exercise',
          prompt: `**Exercise B.** A sensor node on a battery pack sends frames to a base board on USB. Two wires connect them: node TX to base RX, and base TX to node RX. The base logs about one \`bad CRC\` in three frames, and the rate changes when someone touches the battery pack. When the node is powered from the same PC by USB for debugging, the error rate is zero. What is missing, and why does USB hide it?`,
          hints: [
            "The voltage on the node's TX pin is measured relative to something. What?",
            'For each of the two power arrangements, trace every conductor that runs between the two boards.',
          ],
          answer: {
            type: 'text',
            accept: ['ground', 'gnd', 'reference', 'common'],
            nudge: 'Count the conductors that join the two boards in each arrangement.',
          },
          solution: `There's no common ground.

With both boards on the same PC, their grounds are joined through the USB cables and the PC, so the two signal wires have a reference. That's how USB hides the fault.

On the battery, the node's ground floats relative to the base. The only return paths are stray capacitance and whatever leaks through the data pins' protection structures. So the level the base sees wanders with every disturbance, including a hand near the battery.

Add the ground wire. Then confirm with the analyser, grounded at the base: the node's TX should swing cleanly between 0 V and 3.3 V.`,
        },
        {
          t: 'exercise',
          prompt: `**Exercise C.** This receiver "worked for months" and then a board started resetting at random when a noisy pump ran nearby. Find the bug and say how a single corrupted byte triggers it.`,
          code: String.raw`static uint8_t payload[32];
static uint8_t len, idx;

void feed(uint8_t byte)
{
    switch (state) {
    case WAIT_SOF: if (byte == 0xA5) state = LEN;  break;
    case LEN:      len = byte; idx = 0;
                   state = (len == 0) ? CRC_HI : PAYLOAD; break;
    case PAYLOAD:  payload[idx++] = byte;
                   if (idx == len) state = CRC_HI;
                   break;
    /* ... CRC states check the CRC and reject bad frames ... */
    }
}`,
          hints: [
            'One value from the wire gets acted on before the CRC has had a chance to vouch for it. Which one?',
            'What is the largest value `len` can hold? And how big is `payload`?',
            'Follow a noise byte of 0xA5, then a byte of 0xF0, through the states. Count how many writes happen.',
          ],
          answer: {
            type: 'text',
            accept: ['len', 'length', 'bound', 'overflow', 'range', '32'],
            nudge: 'Follow one byte of noise into the LEN state.',
          },
          solution: `\`len\` is taken from the wire and never compared with the buffer size.

Follow the noise through. One noise byte gets interpreted as SOF. If the next byte is anything above 32, the parser writes up to 255 bytes into a 32-byte array, and overwrites whatever the linker placed after it.

The CRC check comes too late to help, because the damage is done while the payload is being stored. On a link an attacker can reach, this is a remotely triggerable memory corruption.

The fix is the check in \`frame.c\`: reject \`byte > FRAME_MAX_PAYLOAD\` in the LEN state, before the value is stored or used.`,
        },
        {
          t: 'widget',
          name: 'packet-explorer',
          props: { challenge: 'find-length-bug' },
          caption: 'Here is the same class of bug in a simulated frame parser. See if you can find it.',
        },
        {
          t: 'widget',
          name: 'protocol-debug',
          props: { scenario: 'no-common-ground' },
          caption:
            'Diagnose a simulated link from its capture. The tx-rx-swapped and level-mismatch scenarios in the Workbench are worth trying as well.',
        },
      ],
    },
  ],
  walkthrough: [
    `### The UART driver and the hardware under it

Three calls set the UART up. Here's what each one does.

**\`uart_driver_install(LINK_UART, 1024, 0, 0, NULL, 0)\`** allocates a 1024-byte software ring buffer for received data and installs the UART interrupt handler.

The reason for that buffer is that the hardware UART only has a small receive FIFO (its depth is in the chip's reference manual). When the FIFO passes a threshold, or when bytes are waiting and the line has been idle for a few character times, the UART raises an interrupt. The driver's handler then moves the bytes from the FIFO to the ring buffer. Your task never touches the FIFO.

The TX buffer size here is 0. With that setting, \`uart_write_bytes\` blocks until all the bytes have been handed to the transmit FIFO.

**\`uart_param_config\`** writes the frame format and programs the baud-rate divider. The UART clock, divided by a value with an integer part and a fraction, gives the bit clock. \`UART_SCLK_DEFAULT\` selects the default clock source for the chip.

**\`uart_set_pin\`** routes UART1's TX and RX signals through the GPIO matrix to GPIO25 and GPIO26, and sets the pad directions. RTS and CTS are left unconnected because hardware flow control is off.

### Receiving: who waits for what

\`uart_read_bytes(..., pdMS_TO_TICKS(50))\` blocks \`rx_task\` until the requested number of bytes are available or 50 ms pass, and then returns what it has. While it's blocked, the task uses no CPU.

So a return of 0 means "50 ms of silence", and this design uses that as the inter-frame timeout. Is 50 ms long enough to be sure? A whole maximum-length frame of 37 bytes takes about 3.2 ms at 115200 baud. So 50 ms of nothing in the middle of a frame means the rest isn't coming.

Each byte then goes through \`frame_parser_feed\`. The parser never blocks and never allocates. It's a pure function of its state and one input byte.

Notice the separation: a driver task that waits, and protocol logic that doesn't. That separation is what made the logic testable on a PC.

### Sending

\`link_send\` builds the complete frame in a local buffer and makes **one** \`uart_write_bytes\` call. Why one call? If the frame were written field by field from two tasks, their bytes could interleave on the wire.

Here both the main task and \`rx_task\` call \`link_send\`. Each call's bytes go out as a block, because the driver serialises writers. If you move to a design with a TX ring buffer or longer frames, give the link one owner task with a queue in front of it.

### What the CRC line does to the bits

For each input byte, \`crc ^= byte << 8\` lines the byte up with the top of the 16-bit remainder. The inner loop then performs eight steps of binary long division. Each step shifts left one bit. If the bit shifted out was 1, it subtracts the divisor, and in this arithmetic subtracting is XOR with 0x1021.

What remains after the last byte is the CRC. The receiver runs the same division over the same bytes and compares the results.

Sending the high byte first is a convention of this protocol. All that matters is that both ends agree.`,
  ],
  testing: [
    `These tests go from the PC, to one board, to the pair, and then to the faults. Work through them in that order.

| Test | How | You should see |
|---|---|---|
| Host tests | Run \`./frame_test\` on the PC | \`frame: all checks passed\` |
| Loopback | One board, with GPIO25 jumpered to GPIO26 | 6 bytes \`68 65 6c 6c 6f 0a\` each second, and \`nothing received\` with the jumper removed |
| Bit time | Put the cursors across one byte's start bit, or across 10 bits and divide by 10 | 8.7 µs per bit, 86.8 µs per byte |
| Idle level | Capture with no traffic | Both data lines high |
| Frame bytes | UART decoder, 115200 8N1, on board A's TX | \`A5 03 01 01 00 00 BE 5A\` for node 1's first PING |
| Echo | Decoder on board A's RX | \`A5 03 02 01 00 00 25 86\` within a few milliseconds of the PING |
| Sequence | Read both monitors for a minute | Every PING answered by a PONG with the same sequence, and no gaps |
| Wire pulled | Disconnect and reconnect one data wire | At most one \`bad CRC\`. Reception resumes, and no frame with wrong contents is logged |
| Noise injected | Tap the loose wire on GND / 3V3 | The error counters rise, with no crash and no reset, and clean frames follow |
| Ground removed | Power board B from a USB charger and remove the ground wire | Errors or silence. Restoring ground restores the link |`,
    {
      t: 'callout',
      kind: 'note',
      title: 'Decoding a UART byte by hand',
      md: `Do this once without the decoder, so you know what the decoder is doing for you.

Start at the falling edge of the start bit. Step along one bit time (8.68 µs) at a time, and read the level in the middle of each bit. The first data bit after the start bit is bit 0.

For \`0xA5\` (1010 0101) the line shows: start 0, then 1 0 1 0 0 1 0 1, then stop 1. If you read that left to right you get the byte backwards, and that's the most common mistake when decoding by eye.`,
    },
    {
      t: 'widget',
      name: 'logic-analyzer',
      props: { capture: 'uart-9600-hello' },
      caption:
        'Practise decoding a simulated UART capture by hand. Measure the bit time, find the start bit, then read the bits LSB first.',
    },
  ],
  troubleshooting: [
    {
      symptom: 'Nothing received on either board',
      cause: "TX is wired to TX, or the pins in `uart_set_pin` don't match the wiring.",
      fix: "Run the loopback test on each board alone. Then probe each board's RX pin. You must be able to see traffic from the other board there.",
    },
    {
      symptom: 'Garbage bytes, about the right number of them',
      cause: 'The baud rate or the frame format is different at the two ends.',
      fix: 'Measure one bit time on a capture and work out the baud rate from it (1 / bit time). Compare that with both configurations.',
    },
    {
      symptom: 'Works on one PC, fails on battery or with separate power supplies',
      cause: "There's no common ground. The USB cables were providing it.",
      fix: 'Add the ground wire between the boards.',
    },
    {
      symptom: 'Occasional `bad CRC`, more often with long wires',
      cause: 'Noise is coupling in, the ground is bouncing, or cable capacitance is slowing the edges.',
      fix: 'Shorten the wires and keep the ground wire next to the signal wires. Then lower the baud rate and see whether the error rate falls.',
    },
    {
      symptom: 'Boot log or strange characters appear on the link',
      cause: 'The link has been put on the UART0 pins, which also carry the ROM boot messages and the application log.',
      fix: 'Use UART1 on remapped pins as shown, and keep UART0 for the console.',
    },
    {
      symptom: 'Board resets with a panic mentioning the flash, or will not boot, after `uart_driver_install`',
      cause: "UART1 has been left on its default pins. On the original ESP32 those are wired to the module's flash.",
      fix: 'Call `uart_set_pin` with free GPIOs before you use the port.',
    },
    {
      symptom: 'Frames are lost when the other board sends a burst',
      cause: 'The RX ring buffer is too small for the burst, or higher-priority work is starving `rx_task`.',
      fix: "Enlarge the RX buffer or raise the task priority. You can also check the driver's buffer-full and FIFO-overflow events through an event queue.",
    },
    {
      symptom: 'A 5 V board receives nothing from the ESP32, but the ESP32 receives from it',
      cause: "The ESP32's 3.3 V high is below the 5 V part's VIH.",
      fix: 'Fit a level shifter on that direction. Also check that the other direction is divided down, because 5 V into an ESP32 pin exceeds its ratings.',
    },
  ],
  challenge: `At the moment the link is checked, but it isn't **reliable**. A corrupted PING is detected and thrown away, and the sender never finds out. Your task is to make the link reliable.

- Add an acknowledgement. Every data frame carries a sequence number and must be answered by an ACK frame with that number. The sender retransmits after a timeout, a limited number of times, and then reports a link failure.
- Think about what happens when an ACK is lost. The frame gets sent again, and the receiver must not act on it twice. Decide how the receiver tells a retransmission from a new frame.
- Write the retransmission logic as pure C with the time passed in as an argument. Test these cases on the PC: frame lost, ACK lost, duplicate delivered, link dead.
- Demonstrate it on hardware by pulling the wire, and show the retransmission on a capture.
- Then write half a page on this: an attacker who can inject bytes on this wire can forge any frame, since the CRC has no secret. What would you have to add to stop that? And what would stop a recorded valid frame from being replayed later?

There's no solution given for this one.`,
  quiz: [
    {
      kind: 'circuit',
      q: 'A 5 V microcontroller and an ESP32 must exchange UART data. Which connection is acceptable as it stands?',
      choices: [
        {
          t: "Neither direction as it stands: each must be checked against the receiving part's datasheet",
          ok: true,
          why: "5 V into the ESP32 exceeds its input limit of VDD + 0.3 V, and 3.3 V into the 5 V part has to be compared with that part's VIH. So one direction is a question of survival (absolute maximum input voltage) and the other is a question of thresholds (does 3.3 V count as high). You answer both from datasheet tables, and at least the 5 V to 3.3 V direction needs a divider or a level shifter.",
        },
        {
          t: 'Both directions directly, because UART is a standard and standards fix the voltage levels',
          why: "What UART standardises is the frame of bits. It says nothing about voltages, which are whatever each chip's supply and I/O cells make them.",
        },
        {
          t: 'Both directions directly, as long as the grounds are connected so the levels share a reference',
          why: "Every link needs a common ground, but a ground wire doesn't lower a 5 V output to a level a 3.3 V input can survive.",
        },
      ],
    },
    {
      kind: 'concept',
      q: 'At 115200 baud, 8N1, roughly how long does a 37-byte frame occupy the wire?',
      choices: [
        {
          t: 'About 3.2 ms',
          ok: true,
          why: 'Each byte takes 10 bits on the wire (start, 8 data, stop). So 37 bytes is 370 bits, and 370 bits at 8.68 µs each is 3.2 ms.',
        },
        {
          t: 'About 2.6 ms',
          why: 'That figure counts 8 bits per byte. On the wire, every byte also carries a start bit and a stop bit.',
        },
        {
          t: 'About 0.32 ms',
          why: 'Check the bit time again. 1/115200 s is 8.68 µs, and there are several hundred bits to send.',
        },
      ],
    },
    {
      kind: 'security',
      q: 'Why does the parser compare LEN with the buffer size the moment the LEN byte arrives, rather than relying on the CRC to reject bad frames?',
      choices: [
        {
          t: 'The CRC is known only after the payload is stored, so a bad LEN would already have overflowed',
          ok: true,
          why: 'What matters here is the order things happen in. A value has to be validated before it is used, and the first use of LEN is storing payload bytes.',
        },
        {
          t: 'The CRC is computed over TYPE and PAYLOAD only, so it can never detect an error in the LEN field',
          why: 'In this frame the CRC does cover LEN. The issue is when the check happens compared with the writes, and what it covers makes no difference to that.',
        },
        {
          t: 'Rejecting a bad LEN early makes the parser faster, which matters at 115200 baud',
          why: "Speed isn't the reason. An out-of-range length is a memory-safety problem, and it's there whether the parser is fast or slow.",
        },
      ],
    },
    {
      kind: 'concept',
      q: 'A frame arrives with a valid CRC. What can the receiver conclude?',
      choices: [
        {
          t: 'Accidental corruption is very unlikely; it says nothing about who sent it',
          ok: true,
          why: 'A CRC is public arithmetic with no secret in it. Random errors almost never produce a matching CRC, but anyone can compute the right CRC for whatever content they choose.',
        },
        {
          t: 'The frame came from the paired board, as only it knows the polynomial',
          why: 'The polynomial is public, and nothing in a CRC depends on a secret or an identity. If a device needs to know who the sender is, it has to use a keyed MAC or a signature.',
        },
        {
          t: 'The frame is new, since a repeat would give a different CRC',
          why: 'The CRC depends only on the bytes, so a recorded frame replays with the same valid CRC. To know a frame is fresh, the receiver needs a counter or a nonce that it keeps track of.',
        },
      ],
    },
    {
      kind: 'code',
      q: 'What is the purpose of calling `frame_parser_timeout()` when `uart_read_bytes` returns 0?',
      choices: [
        {
          t: 'To abandon a half-received frame so the next SOF is seen as a start',
          ok: true,
          why: 'Without it, a truncated frame leaves the parser waiting for payload. It would then swallow the beginning of the next good frame as if it were data.',
        },
        {
          t: 'To retransmit the last frame, since silence means the other side missed it',
          why: 'This protocol has no retransmission, and the function only changes the state of the receiver. Adding reliability on top of detection is the independent challenge.',
        },
        {
          t: 'To clear the UART hardware FIFO of bytes left over from the broken frame',
          why: "The function is pure C and doesn't know a UART exists. All it does is reset the parser's state variable and count the event.",
        },
      ],
    },
    {
      kind: 'arch',
      q: 'Why is the frame codec kept free of ESP-IDF includes?',
      choices: [
        {
          t: 'So it can be compiled and tested on a PC, and reused unchanged on other microcontrollers',
          ok: true,
          why: 'When logic depends only on its inputs, you can run thousands of cases through it in a second. You then need the hardware only to prove the wiring and the driver.',
        },
        {
          t: 'Because ESP-IDF headers cannot safely be included from more than one source file',
          why: 'You can include them anywhere. Keeping them out of the codec is a design choice, made so the code can be tested and ported.',
        },
        {
          t: 'Because CRC code must not run inside a FreeRTOS task, where it could be pre-empted',
          why: "On the board it runs inside `rx_task`, and pre-emption doesn't harm a function that touches only its own state. What matters is that the codec doesn't *call* the RTOS or the drivers itself.",
        },
      ],
    },
  ],
};

// ───────────────────────────── Project 8: Wi-Fi device ─────────────────────────────
const p8States = (() => {
  let b =
    state(15, 40, 110, 42, 'STARTING', '', 0) +
    state(200, 40, 130, 42, 'CONNECTING', 'bit clear', 2) +
    state(440, 40, 135, 42, 'CONNECTED', 'has IP, bit set', 4) +
    state(200, 170, 130, 42, 'BACKOFF', 'timer armed', 3);
  b +=
    arr(125, 61, 200, 61) +
    T(162, 34, 'STA_START', 'middle', 'font-size="10"') +
    T(162, 80, 'connect()', 'middle', 'font-size="10" opacity=".7"');
  b +=
    arr(330, 61, 440, 61, 4) +
    T(385, 34, 'GOT_IP', 'middle', 'font-size="10"') +
    T(385, 80, 'attempt = 0', 'middle', 'font-size="10" opacity=".7"');
  b +=
    arr(240, 82, 240, 170, 3) +
    T(234, 122, 'DISCONNECTED', 'end', 'font-size="10"') +
    T(234, 135, '(join failed)', 'end', 'font-size="10" opacity=".7"');
  b +=
    arr(290, 170, 290, 82, 2) +
    T(297, 122, 'timer fires', 'start', 'font-size="10"') +
    T(297, 135, 'connect()', 'start', 'font-size="10" opacity=".7"');
  b +=
    wire('508,82 508,191 337,191', 3) +
    arr(345, 191, 330, 191, 3) +
    T(514, 130, 'DISCONNECTED', 'start', 'font-size="10"') +
    T(514, 143, '(link lost)', 'start', 'font-size="10" opacity=".7"');
  b += T(265, 232, 'wait = 1 s, 2 s, 4 s ... capped at 30 s', 'middle', 'font-size="10" opacity=".8"');
  return svg(620, 245, b);
})();

const p8Arch = (() => {
  let b =
    box(15, 30, 140, 46, 'Wi-Fi driver task', 'radio, association') +
    box(215, 30, 180, 46, 'Event loop task', 'runs on_event()') +
    box(455, 22, 170, 30, 'CONNECTED_BIT') +
    box(455, 86, 170, 46, 'app_main, report task', 'block on the bit') +
    box(215, 116, 180, 46, 'esp_timer one-shot', 'retry_cb()') +
    box(215, 206, 180, 46, 'HTTP server task', 'root_get, status_get') +
    box(15, 206, 140, 46, 'Browser on your LAN', '');
  b += arr(155, 53, 215, 53, 1) + T(185, 46, 'events', 'middle', `font-size="10" fill="${col(1)}"`);
  b += arr(395, 42, 455, 38, 4) + T(425, 62, 'set / clear', 'middle', `font-size="10" fill="${col(4)}"`);
  b += arr(540, 52, 540, 86, 4);
  b += arr(305, 76, 305, 116, 3) + T(311, 100, 'start_once(wait)', 'start', `font-size="10" fill="${col(3)}"`);
  b +=
    wire('215,139 85,139 85,84', 2) +
    arr(85, 90, 85, 76, 2) +
    T(150, 133, 'esp_wifi_connect()', 'middle', `font-size="10" fill="${col(2)}"`);
  b +=
    arr(155, 222, 215, 222, 5) +
    T(185, 216, 'GET', 'middle', `font-size="10" fill="${col(5)}"`) +
    arr(215, 240, 155, 240, 5) +
    T(185, 256, 'JSON', 'middle', `font-size="10" fill="${col(5)}"`);
  b +=
    T(410, 226, 'handlers run in the server’s task,', 'start', 'font-size="10" opacity=".75"') +
    T(410, 239, 'never in the event loop', 'start', 'font-size="10" opacity=".75"');
  return svg(640, 268, b);
})();

const p8: Lab = {
  id: 'esp-p8',
  title: 'Project 8: Wi-Fi-connected embedded device',
  kind: 'Project',
  minutes: 180,
  summary:
    "You'll join a Wi-Fi network in station mode using event handlers and backoff reconnect, serve a status page from the device, and report over HTTPS with certificate verification. All of it is done with no credentials in the source code.",
  skills: ['esp-pb-wifi-sta', 'esp-pb-net-sec', 'esp-pb-debug-link'],
  objectives: [
    'Describe the ESP-IDF network start-up sequence, and say which task runs each piece of your code.',
    'Write Wi-Fi and IP event handlers that never block, and make the device reconnect with exponential backoff.',
    'Serve a JSON endpoint and a small page with `esp_http_server`.',
    "Use Kconfig to keep credentials out of the repository, and explain what that protects and what it doesn't.",
    'Make an HTTPS request that verifies the server certificate, and explain what you lose if verification is turned off.',
    'Build bounded strings safely, and treat every length that reaches a send call as a security boundary.',
  ],
  hardware: [
    'ESP32 DevKit and a USB cable (no external parts are needed)',
    'A 2.4 GHz Wi-Fi network you control, with WPA2 or WPA3 (the original ESP32 has no 5 GHz radio)',
    'A phone or PC on the same network, to open the status page',
    'A USB port or supply that can deliver the current peaks of Wi-Fi transmission (see troubleshooting)',
  ],
  software: [
    'ESP-IDF v6.1',
    'A web browser and `curl`',
    'gcc on your PC for the helper tests',
    'For the HTTPS step: an HTTPS endpoint you own or are permitted to post to',
  ],
  background: [
    `### The problem: staying connected, and staying safe

A device that works on your desk meets a different world once it's deployed. The access point reboots at 3 a.m. The signal fades when a door closes. Someone changes the password. A connected device is judged by what it does *then*.

There's a second problem. The moment a device has a radio, everything in its firmware is exposed to people you have never met, and that includes any password you typed into the source.

This project is about both halves: staying connected, and not being the weak point of the network you joined.

### What "connecting" consists of

In Wi-Fi **station mode**, the ESP32 acts as a client of an access point, the way a phone or laptop does. Getting from reset to a usable IP address takes a chain of steps, and each one can fail on its own:

1. The driver starts the radio (\`esp_wifi_start\`).
2. The station scans for the configured SSID and **associates** with the access point.
3. The WPA2/WPA3 **handshake** proves both sides know the passphrase and derives session keys.
4. A **DHCP** client asks the network for an IP address.

You can only open a socket after step 4. That's why the application waits for the *got IP* event and not for the *connected* event.

### Events, not return values

None of those steps finishes inside the function call that starts it. \`esp_wifi_connect()\` returns immediately, before anything has been decided. So how do you find out what happened?

The outcome arrives later as an **event**. Events are posted to the default **event loop**, which is a task that calls the handler functions you registered. Three events carry the whole life cycle:

| Event | Meaning | What your handler does |
|---|---|---|
| \`WIFI_EVENT_STA_START\` | radio is up | call \`esp_wifi_connect()\` |
| \`IP_EVENT_STA_GOT_IP\` | DHCP finished | mark the network usable |
| \`WIFI_EVENT_STA_DISCONNECTED\` | join failed, or the link was lost | mark it unusable, schedule a retry |

The disconnected event covers both "wrong password" and "access point went away", and it carries a reason code that tells you which.

One thing catches people out here. The driver does **not** reconnect by itself. If your handler does nothing, the device stays offline for ever.`,
    {
      t: 'figure',
      svg: p8States,
      caption:
        'The connection life cycle drawn as a state machine. Every arrow is an event or a timer. None of them is a delay inside a handler.',
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Why backoff, and why a timer instead of a delay',
      md: `When the connection drops, how soon should the device try again? Retrying at once is right for a momentary drop and wrong for an outage. A thousand devices hammering an access point that is trying to boot keep it from recovering, and each failed attempt costs transmit power.

**Exponential backoff** handles both cases. You double the wait after each failure (1 s, 2 s, 4 s) up to a cap. Short faults recover quickly, and long ones cause little load.

Now, where does the waiting happen? It must not happen inside the handler. All handlers share the one event loop task. A handler that sleeps for 30 s stops every other event in the system from being delivered for 30 s, including the got-IP event of a connection that succeeded.

So the handler arms a one-shot timer and returns, and the timer's callback makes the next attempt.`,
    },
    `### Credentials do not belong in source code

A passphrase typed into \`main.c\` ends up in version control, in every clone, in backups and in screenshots.

**Kconfig**, the configuration system ESP-IDF uses, moves it out. You declare configuration items, set them with \`idf.py menuconfig\`, and the build generates a header with \`CONFIG_…\` macros. The values live in the file \`sdkconfig\`, which you keep out of the repository.

Be precise about what this achieves. It keeps the secret out of your *repository*, and that's all. The secret is still compiled into the firmware image, and it sits in the flash chip as readable text. Anyone who holds the device and can read its flash can recover it, unless flash encryption is enabled.

There's a wider problem too. A single passphrase built into every unit is a fleet-wide secret: extract it from one device and you've exposed the network for all of them. Real products provision each device individually at first use, and store what they're given in encrypted storage.`,
    {
      t: 'callout',
      kind: 'security',
      title: 'The rules for a device on a network',
      md: `These five rules apply to anything you put on a network.

- **Never ship default or shared credentials.** That means no \`admin/admin\`, no password printed in the manual and no key that is the same in every unit. Networks of compromised cameras and routers were built almost entirely from default passwords.
- **Use TLS and verify the peer.** Encryption without certificate verification stops passive eavesdropping only. Anyone who can redirect the connection can present their own certificate, and the device will hand over its data and accept whatever comes back.
- **Treat everything from the network as hostile input.** That covers lengths, URLs, JSON and headers. Bound every buffer.
- **Expose as little as possible.** The status page in this project is plain HTTP with no login. That is acceptable only for read-only, non-sensitive data on a network you control. Anything that changes the device's behaviour needs authentication and TLS.
- **Do not log secrets.** A serial log can be read by whoever has a USB cable.`,
    },
    `### Two ways to move data

Once the device is on the network, there are two directions data can flow in.

- **The device is a server** (\`esp_http_server\`). A browser on the same network fetches a page from it. This is good for local configuration and diagnostics. It only works while the client can reach the device's address.
- **The device is a client** (\`esp_http_client\`). It makes outgoing requests to a server you run. This passes through home routers without any set-up, and it's how nearly all deployed devices report data.

You'll build the first, then add the second with TLS.`,
  ],
  diagram: [
    {
      t: 'ascii',
      caption: 'The connections. This project is about architecture, so the only wire is USB.',
      text: `
ESP32 DevKit        Connects to            Notes
------------        -------------------    ----------------------------------------------
USB                 PC                     power, flashing, serial monitor (UART0)
On-board antenna    2.4 GHz access point   keep metal, hands and the breadboard's power
                                           rails away from the antenna end of the module
(none)              GPIOs                  nothing required

If you add a sensor to report:
GPIO32-GPIO39       analog source          ADC1 only. ADC2 pins cannot be used while Wi-Fi
                                           is in use on the original ESP32.
`,
    },
    {
      t: 'figure',
      svg: p8Arch,
      caption:
        'Which task runs which piece of code. The event handler only sets a flag or arms a timer. Anything that waits happens in a task of its own.',
    },
    {
      t: 'callout',
      kind: 'note',
      title: 'Adapting to other chips',
      md: `The code is the same on the ESP32-S3, ESP32-C3 and ESP32-C6. You set the target with \`idf.py set-target\`. All of them are 2.4 GHz for Wi-Fi in the variants covered by this course's fact sheet.

The restriction on using ADC2 with Wi-Fi is specific to the chip. Check the ADC page for your chip before you pick an analog pin.`,
    },
  ],
  steps: [
    {
      title: 'Test the helpers on your PC',
      blocks: [
        `Two pieces of this project are plain arithmetic and string formatting: the backoff delay and the status JSON. Neither needs a radio, so test them on your PC, where testing is quick.`,
        {
          t: 'code',
          lang: 'c',
          status: 'host-tested',
          caption: 'net_util.h',
          code: String.raw`/* net_util.h - pure helpers for the Wi-Fi project. No ESP-IDF includes. */
#ifndef NET_UTIL_H
#define NET_UTIL_H

#include <stddef.h>
#include <stdint.h>

#define BACKOFF_FIRST_MS   1000u
#define BACKOFF_MAX_MS    30000u

/* Delay before reconnect attempt number attempt (0 = first retry). */
uint32_t backoff_ms(unsigned attempt);

/* Write the status JSON into out. Returns its length, or -1 if it did
 * not fit (out is then an empty string, never a truncated document). */
int status_json(char *out, size_t out_size,
                uint32_t uptime_s, uint32_t free_heap, int rssi_dbm);

#endif`,
        },
        {
          t: 'code',
          lang: 'c',
          status: 'host-tested',
          caption: 'net_util.c',
          code: String.raw`#include "net_util.h"
#include <inttypes.h>
#include <stdio.h>

uint32_t backoff_ms(unsigned attempt)
{
    uint32_t d = BACKOFF_FIRST_MS;
    while (attempt-- > 0 && d < BACKOFF_MAX_MS) d *= 2u;   /* 1 s, 2 s, 4 s ... */
    return d > BACKOFF_MAX_MS ? BACKOFF_MAX_MS : d;
}

int status_json(char *out, size_t out_size,
                uint32_t uptime_s, uint32_t free_heap, int rssi_dbm)
{
    if (out == NULL || out_size == 0) return -1;
    int n = snprintf(out, out_size,
                     "{\"uptime_s\":%" PRIu32 ",\"free_heap\":%" PRIu32 ",\"rssi_dbm\":%d}",
                     uptime_s, free_heap, rssi_dbm);
    if (n < 0 || (size_t)n >= out_size) {   /* snprintf reports the length it WANTED */
        out[0] = '\0';
        return -1;
    }
    return n;
}`,
          explain: [
            {
              lines: '5-10',
              md: "The doubling stops as soon as the delay reaches the cap. So even a huge attempt count can't overflow the 32-bit delay.",
            },
            {
              lines: '16-23',
              md: '`snprintf` never writes past `out_size`, but the value it returns is the length the full text *would* have had. Comparing that return value with the buffer size is the only way to know the output is complete. A truncated JSON document is worse than none, so the function reports failure and leaves an empty string.',
            },
          ],
        },
        {
          t: 'code',
          lang: 'c',
          status: 'host-tested',
          caption:
            'net_util_test.c. Build and run it with: gcc -Wall -Wextra -std=c11 net_util.c net_util_test.c -o net_util_test && ./net_util_test',
          code: String.raw`/* Build: gcc -Wall -Wextra -std=c11 net_util.c net_util_test.c -o net_util_test */
#include "net_util.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>

int main(void)
{
    assert(backoff_ms(0) == 1000 && backoff_ms(1) == 2000 && backoff_ms(4) == 16000);
    assert(backoff_ms(5) == 30000 && backoff_ms(1000000) == 30000);

    char buf[96];
    int n = status_json(buf, sizeof buf, 75, 201344, -61);
    assert(n == (int)strlen(buf));
    assert(strcmp(buf, "{\"uptime_s\":75,\"free_heap\":201344,\"rssi_dbm\":-61}") == 0);
    printf("%s\n", buf);

    char tiny[16];
    assert(status_json(tiny, sizeof tiny, 75, 201344, -61) == -1 && tiny[0] == '\0');
    assert(status_json(NULL, 0, 0, 0, 0) == -1);

    printf("net_util: all checks passed\n");
    return 0;
}`,
        },
        `You should see the JSON line \`{"uptime_s":75,"free_heap":201344,"rssi_dbm":-61}\`, followed by \`net_util: all checks passed\`.`,
      ],
    },
    {
      title: 'Declare the configuration and keep it out of the repository',
      blocks: [
        `Create \`main/Kconfig.projbuild\`. The file name matters, because the build system looks for exactly that name.`,
        {
          t: 'code',
          lang: 'text',
          status: 'idf-built',
          caption: 'main/Kconfig.projbuild',
          code: String.raw`menu "Bench project 8"

    config BENCH_WIFI_SSID
        string "Wi-Fi SSID"
        default ""
        help
            Network name the device joins. Leave empty in the repository.

    config BENCH_WIFI_PASSWORD
        string "Wi-Fi password"
        default ""
        help
            WPA2/WPA3 passphrase. Stored in sdkconfig, which must not be committed.

    config BENCH_REPORT_URL
        string "HTTPS URL to POST readings to (optional)"
        default ""
        help
            Must start with https://. Leave empty to disable reporting.

endmenu`,
        },
        `Add \`sdkconfig\` and \`sdkconfig.old\` to \`.gitignore\` **before** the next step, so the secret can't be committed by accident once it exists.

Then run \`idf.py menuconfig\`, open *Bench project 8*, and enter the SSID and passphrase of a network you control. Leave the report URL empty for now.

Check your work in three ways. \`grep BENCH sdkconfig\` should show your values. \`git status\` should not list \`sdkconfig\`. And if you search the source tree for your passphrase, you should find it nowhere except \`sdkconfig\`.`,
        {
          t: 'predict',
          q: 'After building, is the passphrase present in the firmware binary in `build/`?',
          choices: [
            {
              t: 'Yes, as a plain string',
              ok: true,
              why: 'Kconfig values become C string literals in a generated header, and they are compiled into the image like any other string. After your first build, run `strings build/*.bin` and search for it. Keeping a secret out of git and keeping it out of the product are two different problems.',
            },
            {
              t: 'No, Kconfig values are stored separately from the firmware',
              why: 'The build turns them into `#define` lines in a generated header and compiles them in like any other constant. Nothing stores them apart from the image.',
            },
            {
              t: 'Yes, but encrypted by the build system',
              why: "By default the build doesn't encrypt anything. Flash encryption is a separate feature. You have to enable it deliberately, and it protects the flash contents as a whole.",
            },
          ],
          reveal:
            "You'll verify this with `strings` in the testing section. It's the reason the background says a build-time passphrase is acceptable for a bench exercise and not for a product.",
        },
      ],
    },
    {
      title: 'Connect, with reconnect, and print the address',
      blocks: [
        CMAKE_NOTE({
          srcs: '"main.c" "net_util.c"',
          req: 'esp_wifi esp_netif esp_event nvs_flash esp_http_server esp_timer',
        }),
        `This is the complete program for steps 3 to 5. Before you flash it, read \`on_event\`, because that one function carries the whole connection life cycle from the background section.`,
        {
          t: 'code',
          lang: 'c',
          status: 'idf-built',
          caption: 'main/main.c',
          code: String.raw`/* Project 8: Wi-Fi station with reconnect and a small status server. */
#include <stdint.h>
#include <string.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/event_groups.h"
#include "esp_err.h"
#include "esp_event.h"
#include "esp_http_server.h"
#include "esp_log.h"
#include "esp_netif.h"
#include "esp_system.h"
#include "esp_timer.h"
#include "esp_wifi.h"
#include "nvs_flash.h"
#include "sdkconfig.h"
#include "net_util.h"

#define CONNECTED_BIT (1 << 0)

static const char *TAG = "p8";
static EventGroupHandle_t s_net_events;
static esp_timer_handle_t s_retry_timer;
static unsigned s_attempt;

static void retry_cb(void *arg)
{
    (void)arg;
    esp_wifi_connect();              /* returns at once; result arrives as an event */
}

static void on_event(void *arg, esp_event_base_t base, int32_t id, void *data)
{
    (void)arg;
    if (base == WIFI_EVENT && id == WIFI_EVENT_STA_START) {
        esp_wifi_connect();
    } else if (base == WIFI_EVENT && id == WIFI_EVENT_STA_DISCONNECTED) {
        const wifi_event_sta_disconnected_t *d = data;
        uint32_t wait = backoff_ms(s_attempt++);
        xEventGroupClearBits(s_net_events, CONNECTED_BIT);
        ESP_LOGW(TAG, "disconnected, reason %d, retry in %u ms",
                 (int)d->reason, (unsigned)wait);
        /* Do NOT delay here: this runs in the event loop task. Arm a timer. */
        esp_timer_start_once(s_retry_timer, (uint64_t)wait * 1000u);
    } else if (base == IP_EVENT && id == IP_EVENT_STA_GOT_IP) {
        const ip_event_got_ip_t *e = data;
        ESP_LOGI(TAG, "got ip " IPSTR, IP2STR(&e->ip_info.ip));
        s_attempt = 0;
        xEventGroupSetBits(s_net_events, CONNECTED_BIT);
    }
}

static void wifi_start(void)
{
    s_net_events = xEventGroupCreate();

    const esp_timer_create_args_t targs = { .callback = retry_cb, .name = "wifi_retry" };
    ESP_ERROR_CHECK(esp_timer_create(&targs, &s_retry_timer));

    ESP_ERROR_CHECK(esp_netif_init());
    ESP_ERROR_CHECK(esp_event_loop_create_default());
    esp_netif_create_default_wifi_sta();

    wifi_init_config_t init = WIFI_INIT_CONFIG_DEFAULT();
    ESP_ERROR_CHECK(esp_wifi_init(&init));

    ESP_ERROR_CHECK(esp_event_handler_instance_register(
        WIFI_EVENT, ESP_EVENT_ANY_ID, on_event, NULL, NULL));
    ESP_ERROR_CHECK(esp_event_handler_instance_register(
        IP_EVENT, IP_EVENT_STA_GOT_IP, on_event, NULL, NULL));

    wifi_config_t wc = { 0 };
    strlcpy((char *)wc.sta.ssid, CONFIG_BENCH_WIFI_SSID, sizeof wc.sta.ssid);
    strlcpy((char *)wc.sta.password, CONFIG_BENCH_WIFI_PASSWORD, sizeof wc.sta.password);
    wc.sta.threshold.authmode = WIFI_AUTH_WPA2_PSK;   /* refuse open, WEP and WPA1 */

    ESP_ERROR_CHECK(esp_wifi_set_mode(WIFI_MODE_STA));
    ESP_ERROR_CHECK(esp_wifi_set_config(WIFI_IF_STA, &wc));
    ESP_ERROR_CHECK(esp_wifi_start());                /* -> WIFI_EVENT_STA_START */
}

static esp_err_t status_get(httpd_req_t *req)
{
    char body[96];
    int rssi = 0;
    wifi_ap_record_t ap;
    if (esp_wifi_sta_get_ap_info(&ap) == ESP_OK) rssi = ap.rssi;

    int n = status_json(body, sizeof body,
                        (uint32_t)(esp_timer_get_time() / 1000000),
                        esp_get_free_heap_size(), rssi);
    if (n < 0) return httpd_resp_send_500(req);

    httpd_resp_set_type(req, "application/json");
    httpd_resp_set_hdr(req, "Cache-Control", "no-store");
    return httpd_resp_send(req, body, n);
}

static esp_err_t root_get(httpd_req_t *req)
{
    static const char page[] =
        "<!doctype html><meta charset=utf-8><title>Bench device</title>"
        "<h1>Bench device</h1><pre id=o>loading</pre>"
        "<script>setInterval(()=>fetch('/api/status').then(r=>r.text())"
        ".then(t=>o.textContent=t),2000)</script>";
    httpd_resp_set_type(req, "text/html");
    return httpd_resp_send(req, page, HTTPD_RESP_USE_STRLEN);
}

static void http_start(void)
{
    httpd_handle_t server = NULL;
    httpd_config_t cfg = HTTPD_DEFAULT_CONFIG();
    ESP_ERROR_CHECK(httpd_start(&server, &cfg));

    static const httpd_uri_t root   = { .uri = "/",           .method = HTTP_GET, .handler = root_get };
    static const httpd_uri_t status = { .uri = "/api/status", .method = HTTP_GET, .handler = status_get };
    ESP_ERROR_CHECK(httpd_register_uri_handler(server, &root));
    ESP_ERROR_CHECK(httpd_register_uri_handler(server, &status));
}

void app_main(void)
{
    if (strlen(CONFIG_BENCH_WIFI_SSID) == 0) {
        ESP_LOGE(TAG, "no SSID configured: run idf.py menuconfig -> Bench project 8");
        return;
    }

    /* The Wi-Fi driver keeps calibration data in NVS. */
    esp_err_t err = nvs_flash_init();
    if (err == ESP_ERR_NVS_NO_FREE_PAGES || err == ESP_ERR_NVS_NEW_VERSION_FOUND) {
        ESP_ERROR_CHECK(nvs_flash_erase());
        err = nvs_flash_init();
    }
    ESP_ERROR_CHECK(err);

    wifi_start();
    xEventGroupWaitBits(s_net_events, CONNECTED_BIT, pdFALSE, pdTRUE, portMAX_DELAY);
    http_start();
    ESP_LOGI(TAG, "status page is up");
}`,
        },
        {
          t: 'predict',
          q: 'You flash with a deliberately wrong passphrase. Which events will the handler see, and what will the log show?',
          reveal:
            'You should see `WIFI_EVENT_STA_START` handled silently. After that comes a repeating `disconnected, reason N, retry in 1000 ms`, then 2000, 4000 … up to 30000 ms, and you never see `got ip`. The handshake fails, and the driver reports that as a disconnect with a reason code. There is no separate "wrong password" event. The reason codes are listed in the Wi-Fi driver documentation. Try it now, then correct the passphrase with `idf.py menuconfig`.',
        },
        `With the right passphrase you should see \`got ip 192.168.x.y\` (in your network's range) within a few seconds, followed by \`status page is up\`.`,
      ],
    },
    {
      title: 'Open the status page',
      blocks: [
        `The device is now a small web server. From a phone or PC on the same network, open \`http://<the address from the log>/\`. You should see a page titled *Bench device*, with text that updates every two seconds.

You can also ask for the raw data from a terminal:

\`\`\`
curl -i http://<address>/api/status
\`\`\`

You should see \`HTTP/1.1 200 OK\`, a \`Content-Type: application/json\` header and a body like \`{"uptime_s":42,"free_heap":…,"rssi_dbm":-55}\`.

Now watch the signal strength change. Walk away from the access point with the board on a USB battery, or cup your hand around the antenna, and \`rssi_dbm\` falls. More negative means a weaker signal.`,
        {
          t: 'callout',
          kind: 'security',
          title: 'What you have just exposed',
          md: `Any device on that network can now read this page. There's no login and no encryption.

For uptime and signal strength, that's tolerable on a network you control. It wouldn't be tolerable for a door lock's state or a camera image, and it would never be acceptable for an endpoint that *changes* something.

Before you add any control to this page, decide who is allowed to use it and how the device will know it's them.`,
        },
      ],
    },
    {
      title: 'Break the connection and watch it recover',
      blocks: [
        `Joining once is the part that works on your desk. Now test the part that matters in the field. With the monitor open, switch the access point off. If that's awkward, disable its 2.4 GHz radio or block the device in its admin page.`,
        {
          t: 'predict',
          q: 'The access point stays off for five minutes. Roughly how many reconnect attempts does the device make with this backoff, compared with retrying once a second?',
          choices: [
            {
              t: 'About 13 instead of about 300',
              ok: true,
              why: "Let's add it up. The waits are 1, 2, 4, 8 and 16 s, which is five attempts in the first 31 s. After that each wait is 30 s, and the remaining 269 s hold eight more. Each attempt powers the transmitter and occupies air time, so this is a real saving in energy and in load on a recovering access point.",
            },
            {
              t: 'About 300 in both cases; backoff only changes the log',
              why: "The delay is real time, and during it the radio isn't trying to join. Add up the waits for the first few attempts and see how quickly they pass a minute.",
            },
            {
              t: 'About 5, because it stops at the 30 s cap',
              why: "The cap limits how long each wait can grow. It doesn't stop the retries. The device keeps trying every 30 s for as long as the outage lasts.",
            },
          ],
          reveal:
            "You should see the retry interval double up to 30000 ms and stay there. Now switch the access point back on. Within one retry interval you should see `got ip` again, and the status page should respond. Notice that `uptime_s` kept counting. The device didn't reset in order to recover, and the HTTP server was never stopped.",
        },
      ],
    },
    {
      title: 'Report over HTTPS with certificate verification',
      blocks: [
        `So far the device has been a server. Now it becomes a client, the second of the two ways to move data.

In menuconfig, set *HTTPS URL to POST readings to* to an endpoint **you own or are permitted to use**, starting with \`https://\`. Add \`esp_http_client\` and \`mbedtls\` to \`PRIV_REQUIRES\` (the certificate bundle is part of the mbedtls component), then add this code.`,
        {
          t: 'code',
          lang: 'c',
          status: 'idf-checked',
          caption: 'Additions to main.c',
          code: String.raw`/* Step 6: push a reading to your own HTTPS endpoint.
 * Extra includes: "esp_http_client.h" and "esp_crt_bundle.h". */
static esp_err_t report_post(const char *json, int len)
{
    esp_http_client_config_t cfg = {
        .url               = CONFIG_BENCH_REPORT_URL,     /* https://... */
        .method            = HTTP_METHOD_POST,
        .timeout_ms        = 8000,
        .crt_bundle_attach = esp_crt_bundle_attach,       /* verify the server's certificate */
    };
    esp_http_client_handle_t c = esp_http_client_init(&cfg);
    if (c == NULL) return ESP_FAIL;

    esp_http_client_set_header(c, "Content-Type", "application/json");
    esp_http_client_set_post_field(c, json, len);

    esp_err_t err = esp_http_client_perform(c);           /* blocks: call from a task */
    if (err == ESP_OK)
        ESP_LOGI(TAG, "POST -> HTTP %d", esp_http_client_get_status_code(c));
    else
        ESP_LOGW(TAG, "POST failed: %s", esp_err_to_name(err));

    esp_http_client_cleanup(c);
    return err;
}

static void report_task(void *arg)
{
    (void)arg;
    char body[96];
    while (1) {
        xEventGroupWaitBits(s_net_events, CONNECTED_BIT, pdFALSE, pdTRUE, portMAX_DELAY);
        int n = status_json(body, sizeof body,
                            (uint32_t)(esp_timer_get_time() / 1000000),
                            esp_get_free_heap_size(), 0);
        if (n > 0) report_post(body, n);
        vTaskDelay(pdMS_TO_TICKS(60 * 1000));
    }
}
/* In app_main, after http_start():
 *     if (strlen(CONFIG_BENCH_REPORT_URL) > 0)
 *         xTaskCreate(report_task, "report", 8192, NULL, 4, NULL);          */`,
          explain: [
            {
              lines: '5-10',
              md: "`crt_bundle_attach` gives the TLS layer a bundle of root certificates that is compiled into the firmware. During the handshake, two things are checked: the server's certificate chain against those roots, and the host name in the URL against the certificate. If either check fails, the connection is refused before any of your data is sent.",
            },
            {
              lines: '17',
              md: 'This one call does everything: DNS lookup, TCP connect, TLS handshake, request and response. It can take seconds. So it must run in a task that is allowed to wait, never in an event handler.',
            },
            {
              lines: '31-32',
              md: 'The task waits for the connected bit before each report. That means an outage costs nothing, because the task sleeps until the network is back.',
            },
          ],
        },
        `You should see \`POST -> HTTP 200\` (or whatever status your endpoint returns) once a minute, and the request arriving at your server.

A working POST doesn't tell you the certificate was checked, so test that verification is real. Change the URL to an HTTPS host with a known-bad certificate that you control, such as a local server with a self-signed certificate, and rebuild.

You should see \`POST failed\` with a TLS or connection error, and **no** request arriving at that server. A device that still posts in this test is not verifying anything.`,
        {
          t: 'callout',
          kind: 'mistake',
          title: '"It only works if I turn verification off"',
          md: `When a TLS connection fails, the quick fix you'll find in forum posts is to skip the certificate check. The connection then succeeds, and it succeeds with anyone at all.

The actual cause is usually one of three things:

- The server uses a private or self-signed certificate. Embed that certificate, or its root, in the firmware and point the client configuration at it.
- The root isn't in the bundle.
- Certificate dates are being checked and the device doesn't know the time. Run SNTP first.

Fix the cause. Verification is the property you were using TLS for.

Two ESP-IDF v6.1 defaults are worth knowing.

First, the TLS client refuses to connect at all when no verification method is configured. Skipping verification needs two menuconfig options to be switched on deliberately (\`CONFIG_ESP_TLS_INSECURE\` and \`CONFIG_ESP_TLS_SKIP_SERVER_CERT_VERIFY\`). So if you find them set in a project, someone chose that.

Second, \`CONFIG_MBEDTLS_HAVE_TIME_DATE\` is **off** by default. That means the "valid from" and "valid to" dates of certificates are ignored, and an expired certificate is accepted. A product should set the clock by SNTP and turn that option on.`,
        },
      ],
    },
    {
      title: 'Debugging exercises',
      blocks: [
        {
          t: 'exercise',
          prompt: `**Exercise A.** A device takes over a minute to notice it is back online after a short Wi-Fi drop, and during that time other parts of the firmware that use the default event loop also stop responding. The handler is below. What is wrong, and what should it do instead?`,
          code: String.raw`static void on_event(void *arg, esp_event_base_t base, int32_t id, void *data)
{
    if (base == WIFI_EVENT && id == WIFI_EVENT_STA_DISCONNECTED) {
        ESP_LOGW(TAG, "lost Wi-Fi, waiting before retry");
        vTaskDelay(pdMS_TO_TICKS(30000));
        esp_wifi_connect();
    } else if (base == IP_EVENT && id == IP_EVENT_STA_GOT_IP) {
        xEventGroupSetBits(s_net_events, CONNECTED_BIT);
    }
}`,
          hints: [
            'Start by asking which task is executing this function.',
            'How many handlers can that task run at the same time?',
            'What can wait for 30 s without keeping a task tied up for the whole wait?',
          ],
          answer: {
            type: 'text',
            accept: ['block', 'delay', 'event loop', 'timer', 'sleep'],
            nudge: 'Think about which task runs handlers and what it cannot do while this one is sleeping.',
          },
          solution: `The handler sleeps for 30 s **in the event loop task**.

That task delivers every event posted to the default loop, one at a time. While it sleeps, nothing is delivered. Events queue up, and if the queue fills, posts start to fail. That's why the rest of the firmware stops responding too.

A handler must return quickly. It should record the fact, then hand the waiting to something else. Here that something is a one-shot \`esp_timer\`, armed with the backoff delay, whose callback calls \`esp_wifi_connect()\`, as in the project code. A dedicated task waiting on a queue would also do.`,
        },
        {
          t: 'exercise',
          prompt: `**Exercise B.** A security review flags this status handler as an information leak, although the developer points out that \`snprintf\` "can't overflow". The device name is set by the user and can be up to 64 characters. Explain the leak.`,
          code: String.raw`static esp_err_t status_get(httpd_req_t *req)
{
    char body[48];
    int n = snprintf(body, sizeof body,
                     "{\"name\":\"%s\",\"uptime_s\":%u}", device_name, uptime_s());
    httpd_resp_set_type(req, "application/json");
    return httpd_resp_send(req, body, n);
}`,
          hints: [
            "What does `snprintf` return when the text doesn't fit in the buffer?",
            'How many bytes does `httpd_resp_send` transmit, and where does it start reading them?',
          ],
          answer: {
            type: 'text',
            accept: ['return', 'truncat', 'over-?read', 'past', 'beyond', 'length', 'stack'],
            nudge: 'Compare the number `snprintf` returns with the number of bytes it actually wrote.',
          },
          solution: `\`snprintf\` writes at most 48 bytes, but it **returns the length the full text would have had**.

Let's follow a long name through. Say \`n\` comes back as 90. \`httpd_resp_send(req, body, 90)\` then transmits 90 bytes starting at \`body\`. That's the 48 bytes of the buffer, plus 42 bytes of whatever lies above it on the stack: saved registers, return addresses, pieces of other variables.

This is called an **over-read**. It's the same class of bug as Heartbleed, and return addresses leaked this way help an attacker defeat other protections.

The fix is the one in \`status_json\`: check \`n < 0 || n >= sizeof body\` and send an error instead. The developer was right that nothing was overwritten, and wrong that this makes the code safe.`,
        },
        {
          t: 'exercise',
          prompt: `**Exercise C.** A soil-moisture probe on GPIO25 worked in project 4. After Wi-Fi was added, \`adc_oneshot_read\` returns an error or a timeout on most calls, and works again whenever Wi-Fi is not started. Nothing is wrong with the probe. What is the cause and the fix?`,
          hints: [
            'On the original ESP32, which ADC unit does GPIO25 belong to?',
            'What else in this firmware uses that same unit?',
          ],
          answer: {
            type: 'text',
            accept: ['adc\\s*2', 'adc1', 'gpio\\s*3[2-9]'],
            nudge: 'Look up which ADC unit the pin is on.',
          },
          solution: `On the original ESP32, GPIO25 is an **ADC2** input, and the Wi-Fi driver also uses ADC2. The ADC2 pins can't be used for conversions while Wi-Fi is in use.

The fix is to move the probe to an **ADC1** pin (GPIO32 to GPIO39) and change the unit and channel in the code. Several of those pins are input-only, which suits a sensor.

This is a pin-budget error. The conflict is visible on paper before any wire is placed, and that's why project 10 starts with a pin table.`,
        },
      ],
    },
  ],
  walkthrough: [
    `### Start-up order, and what each call creates

The start-up calls have to come in a particular order, because each one builds something the next one needs. Let's go through them.

**\`nvs_flash_init()\`** mounts the non-volatile storage partition. The Wi-Fi driver keeps radio calibration data there, and without it \`esp_wifi_init\` fails. The erase-and-retry branch handles a partition that is full or was written by an incompatible version.

**\`esp_netif_init()\`** starts the TCP/IP stack, which runs in its own task.

**\`esp_event_loop_create_default()\`** creates the default event loop: a queue, plus a task that takes events off the queue and calls the registered handlers.

**\`esp_netif_create_default_wifi_sta()\`** creates the network interface object. It glues the Wi-Fi driver to the IP stack, and it owns the DHCP client.

**\`esp_wifi_init(&init)\`** allocates the driver's buffers and starts the Wi-Fi task. The radio is still off at this point.

**\`esp_wifi_set_config\`** stores the SSID, the passphrase and the minimum security level. \`threshold.authmode = WIFI_AUTH_WPA2_PSK\` makes the station ignore any access point that offers only open, WEP or WPA1 security. So if someone sets up a fake open network with the same name, your device won't join it.

**\`esp_wifi_start()\`** powers the radio and causes \`WIFI_EVENT_STA_START\`.

### Four contexts, one flag

After start-up, your code runs in four places, and it matters which is which:

- **The event loop task** runs \`on_event\`. It may set flags, post to queues and arm timers. It must not wait.
- **The esp_timer task** runs \`retry_cb\`. The same rule applies: keep it short and non-blocking. \`esp_wifi_connect()\` only asks the Wi-Fi task to start and then returns.
- **The HTTP server task** runs \`root_get\` and \`status_get\`. These may take a little time, but while one of them runs no other request is served.
- **Your own tasks** (\`app_main\`, \`report_task\`) are the only places where long waits belong.

How do four contexts stay coordinated? Through a single bit in an **event group**, which is a set of flags that tasks can wait on. \`xEventGroupWaitBits\` blocks a task, using no CPU, until the bit is set. The handler sets the bit on got-IP and clears it on disconnect.

\`s_attempt\` is touched only by the event loop task, so it needs no lock.

### An HTTP request, end to end

\`httpd_start\` opens a listening TCP socket on port 80 and starts the server task. When a browser connects, the server parses the request line, finds the handler whose URI and method match, and calls it.

\`status_get\` gathers three numbers:

- \`esp_timer_get_time()\` is a 64-bit microsecond counter driven by a hardware timer.
- \`esp_get_free_heap_size()\` asks the allocator.
- \`esp_wifi_sta_get_ap_info\` reads the signal strength the radio measured.

It formats them into a buffer on the server task's stack. Then \`httpd_resp_send\` writes the status line, the headers and the body to the socket. The \`Cache-Control: no-store\` header stops a browser from showing a stale reading.

### What TLS adds to the POST

Before the HTTP request goes out, the client and server perform a handshake. The server sends a certificate chain, and the client checks three things:

- that the chain leads to a root it already trusts (the bundle),
- that the certificate names the host it meant to reach,
- that the server holds the private key matching the certificate.

Together those checks are **certificate verification**. (Validity dates are checked only if \`CONFIG_MBEDTLS_HAVE_TIME_DATE\` is enabled and the clock is set. It is off by default in v6.1.)

Only then are session keys agreed and the request sent, encrypted and integrity-protected.

The handshake needs tens of kilobytes of heap and a deep stack, which is why \`report_task\` is given 8192 bytes. Measure the real requirement with the stack high-water mark from project 9.`,
  ],
  testing: [
    `Work down the table. The first rows check the secrets and the helpers, the middle rows check joining and serving, and the last rows check recovery and TLS.

| Test | How | You should see |
|---|---|---|
| Helpers | Run \`./net_util_test\` on the PC | \`net_util: all checks passed\` |
| No credentials in source | Search the repository for your passphrase, and run \`git status\` | It's found only in \`sdkconfig\`, which git ignores |
| Secret is in the binary | Pipe \`strings build/*.bin\` to a search for your SSID | It is there. Write down what an attacker with the device could do with it |
| Empty SSID | Clear the SSID in menuconfig and rebuild | \`no SSID configured\` and no crash |
| Wrong passphrase | Set a wrong one | Repeating \`disconnected, reason …\` with intervals 1000, 2000, 4000 … 30000 ms |
| Join | Set the correct passphrase | \`got ip a.b.c.d\` then \`status page is up\` |
| JSON endpoint | \`curl -i http://a.b.c.d/api/status\` | \`200 OK\`, \`application/json\`, well-formed JSON |
| Unknown path | \`curl -i http://a.b.c.d/nope\` | \`404\` |
| Outage | Turn the access point off for 2 minutes, then on | Backoff in the log, then \`got ip\` again. The page answers, and \`uptime_s\` did not restart |
| Many requests | \`for i in $(seq 200); do curl -s http://a.b.c.d/api/status > /dev/null; done\` then read \`free_heap\` | \`free_heap\` returns to about the value it had before, so there's no leak per request |
| TLS accepts a good server | POST to your endpoint | \`POST -> HTTP 2xx\` and the request in your server's log |
| TLS rejects a bad server | Point the URL at a host with an untrusted certificate | \`POST failed\` and nothing in that server's log |`,
    {
      t: 'callout',
      kind: 'note',
      title: 'Measuring instead of believing',
      md: `Two of these tests measure something you can't see from "it works". The heap test catches a leak that would take a deployed device down after days. The bad-certificate test is the only evidence you have that verification is on.

If you have a second computer, capture the device's traffic on your own network with Wireshark. You should be able to read the status page's HTTP in clear text. For the POST, you should see only a TLS handshake and encrypted records.`,
    },
  ],
  troubleshooting: [
    {
      symptom: 'Resets or `Brownout detector was triggered` when Wi-Fi starts',
      cause:
        "The supply can't deliver the transmit current peaks. The usual reasons are a weak USB port, a long thin cable, or a hub.",
      fix: "Use a short cable on a port that can supply the current, or power the board from a proper 5 V supply. Check the peak figure in the module datasheet's power consumption table.",
    },
    {
      symptom: 'Endless `disconnected` with the same reason code',
      cause:
        'The passphrase is wrong, the SSID is misspelt (it is case-sensitive), the network is 5 GHz only, or the access point offers only security below the configured threshold.',
      fix: 'Look the reason code up in the Wi-Fi documentation. Confirm that the network is 2.4 GHz and uses WPA2 or WPA3.',
    },
    {
      symptom: 'Connects, but never logs `got ip`',
      cause:
        "DHCP isn't answering. The address pool may be exhausted, MAC filtering may be on, or this may be a guest network that isolates clients.",
      fix: "Check the access point's client list and its DHCP settings.",
    },
    {
      symptom: 'Device has an IP but the page does not open',
      cause:
        'The access point isolates clients, the phone is on mobile data or another network, or the browser forced `https://`.',
      fix: 'Ping the address from a PC on the same network, and type `http://` explicitly in the browser.',
    },
    {
      symptom: 'ADC readings fail once Wi-Fi is started',
      cause: 'The pin is on ADC2, and on the original ESP32 the Wi-Fi driver uses ADC2.',
      fix: 'Move the signal to an ADC1 pin (GPIO32 to 39).',
    },
    {
      symptom: 'HTTPS POST fails with a certificate or handshake error',
      cause:
        "The root isn't in the bundle, the server certificate is private or self-signed, the host name in the URL is wrong, or date checks are enabled (`CONFIG_MBEDTLS_HAVE_TIME_DATE`) without a valid clock.",
      fix: 'Embed the right root certificate, fix the URL, or set the time by SNTP first. Do not disable verification.',
    },
    {
      symptom: 'Stack overflow panic in the task that does the POST',
      cause: 'A TLS handshake needs far more stack than ordinary code does.',
      fix: "Raise the task's stack size first. Then measure the high-water mark and trim it back.",
    },
    {
      symptom: 'Device goes offline after hours and never returns',
      cause:
        "There's a blocking call inside an event handler, a handler ignores the disconnected event, or a retry timer isn't being re-armed.",
      fix: 'Review every handler for calls that wait. Then test with a deliberate five-minute access point outage.',
    },
  ],
  challenge: `Remove the build-time passphrase altogether by adding **provisioning**, which means giving each device its credentials after it has been built.

- On first boot, or when a button is held during reset, the device has no credentials. Design how it receives them. One common approach is to start a temporary access point with a setup page, and ESP-IDF also provides a provisioning component. Read the options and pick one.
- Store the credentials in NVS, not in the image. Add a factory-reset action that erases them.
- The setup mode itself must not be a hole. Write down who can reach the setup page, for how long, what stops a neighbour from configuring your device before you do, and whether the passphrase crosses the air unencrypted during setup.
- Each device's setup secret must differ from every other device's. Decide where it comes from.
- Use the threat-model worksheet in the Workbench to list assets, adversaries and entry points for this device. State which threats you accept and why.

There's no solution given for this one. A good answer includes the threat model, the state machine of the provisioning flow, and a test for each way the flow can be interrupted.`,
  quiz: [
    {
      kind: 'arch',
      q: 'Why does the application wait for `IP_EVENT_STA_GOT_IP` before starting its network work, and not for the Wi-Fi connected event?',
      choices: [
        {
          t: 'Association gives a link, but sockets need an IP address, which arrives only after DHCP',
          ok: true,
          why: 'These are two different layers. If DHCP fails, a station can stay associated for a long time with no address, and any socket call made in that window fails.',
        },
        {
          t: 'The connected event is never delivered in station mode, so got-IP is the only one available',
          why: 'The connected event is delivered. It marks an earlier stage than the one the application needs.',
        },
        {
          t: 'Because the got-IP event is the one that carries the result of the passphrase check',
          why: 'The passphrase is checked during the WPA handshake, which happens before DHCP starts. If it fails there, you see a disconnect with a reason code.',
        },
      ],
    },
    {
      kind: 'code',
      q: 'A handler for `WIFI_EVENT_STA_DISCONNECTED` calls `vTaskDelay(pdMS_TO_TICKS(10000))` and then `esp_wifi_connect()`. What is the system-level effect?',
      choices: [
        {
          t: 'No event of any kind is delivered from the default loop for 10 s',
          ok: true,
          why: 'The handler runs in the event loop task, and all handlers share that one task. Sleeping there stalls the delivery of every queued event, whether or not it has anything to do with Wi-Fi.',
        },
        {
          t: 'Only this handler is delayed; the loop runs other handlers in parallel meanwhile',
          why: "A single task calls the handlers on one event loop, one after another. There's no parallelism for the other handlers to fall back on.",
        },
        {
          t: 'The delay is ignored, because FreeRTOS delays have no effect inside event handlers',
          why: "`vTaskDelay` works in any task context, and the event loop task is one. That's the reason it does harm here.",
        },
      ],
    },
    {
      kind: 'security',
      q: 'A team stores the Wi-Fi passphrase with Kconfig and excludes `sdkconfig` from git. Which statement about the shipped product is true?',
      choices: [
        {
          t: "It is in every unit's flash as plain text unless flash encryption is enabled",
          ok: true,
          why: 'Kconfig only solved the repository problem, and the same passphrase is built into every unit. Someone with physical access to one device can recover a secret that the whole fleet shares.',
        },
        {
          t: 'The passphrase cannot be recovered from a device because it is not in the source code',
          why: "The compiled image contains the string. Where you typed the value doesn't change where it ends up.",
        },
        {
          t: 'The passphrase is protected because firmware binaries are not human-readable',
          why: "A tool such as `strings` lists every text literal in a binary in seconds. A file that a person can't read by eye is not a protected file.",
        },
      ],
    },
    {
      kind: 'security',
      q: 'An HTTPS client is configured to skip server certificate verification because "the data is encrypted anyway". What can an attacker who controls the local network do?',
      choices: [
        {
          t: 'Answer the connection with their own certificate, then read and alter the traffic',
          ok: true,
          why: "Encryption protects the channel to whoever is at the other end. Without verification, the device can't tell the real server from an impostor, so the attacker becomes the other end.",
        },
        {
          t: 'Nothing useful, because the traffic is still encrypted with TLS session keys',
          why: 'It is encrypted, but encrypted to whom? If the device completed the handshake with the attacker, the traffic is encrypted to the attacker. Think about who chose the key.',
        },
        {
          t: 'Only observe the size and timing of messages, as with any encrypted connection',
          why: "That's what a passive observer of a properly verified connection learns. An active attacker who faces no verification gets far more.",
        },
      ],
    },
    {
      kind: 'code',
      q: '`char b[32]; int n = snprintf(b, sizeof b, "%s", s);` and `s` is 50 characters long. What are the contents of `b` and the value of `n`?',
      choices: [
        {
          t: '`b` holds the first 31 characters and a terminator; `n` is 50',
          ok: true,
          why: '`snprintf` truncates safely, but it reports the untruncated length so that the caller can detect the truncation. If you then use `n` as a byte count for sending, you read past the end of the buffer.',
        },
        {
          t: '`b` holds the first 31 characters and a terminator; `n` is 31',
          why: "If that were so, you couldn't detect truncation at all. The return value is defined as the length that was needed, and you have to compare it with the buffer size.",
        },
        {
          t: '`b` overflows by 18 bytes; `n` is 50',
          why: 'The size argument is the reason the `n` variant exists, and the function never writes past it. The hazard is in how the return value gets used afterwards.',
        },
      ],
    },
    {
      kind: 'concept',
      q: 'Why is exponential backoff with a cap better than a fixed 1 s retry for a fleet of devices?',
      choices: [
        {
          t: 'Short outages still recover quickly, and long outages cause few attempts',
          ok: true,
          why: 'The first retries come quickly. Later ones are spaced out, which saves energy and gives a restarting access point room to recover. The cap keeps the worst-case recovery delay bounded.',
        },
        {
          t: 'It guarantees that every device reconnects within one second of the network returning',
          why: 'After several failures the wait has grown to the cap, which is 30 s here. Backoff gives up some worst-case recovery time in exchange for lower load.',
        },
        {
          t: 'It shortens the WPA handshake itself, because each attempt reuses the previous keys',
          why: 'Each attempt performs a complete handshake, and that takes as long as it takes. Backoff only decides how long to wait between attempts.',
        },
      ],
    },
  ],
};

// ───────────────────────────── Project 9: FreeRTOS application ─────────────────────────────
const p9Figure = (() => {
  let b =
    box(10, 40, 100, 44, 'ADC1 ch 6', 'GPIO34, pot') +
    box(150, 34, 130, 56, 'sensor_task', 'prio 6, every 100 ms') +
    box(460, 34, 130, 56, 'process_task', 'prio 5, filter') +
    box(460, 150, 130, 50, 's_stats', 'guarded by mutex') +
    box(150, 147, 130, 56, 'report_task', 'prio 4') +
    box(10, 153, 100, 44, 'UART0 log', '') +
    box(10, 250, 100, 40, 'Button', 'GPIO27') +
    box(150, 250, 130, 40, 'button_isr', 'GPIO interrupt');
  // queue cells
  for (let i = 0; i < 6; i++)
    b += `<rect x="${316 + i * 18}" y="50" width="18" height="24" fill="var(--surface)" stroke="${col(1)}" stroke-width="1.5"/>`;
  b +=
    T(370, 42, 's_samples (queue, 8)', 'middle', `font-size="10" fill="${col(1)}"`) +
    T(370, 90, 'sample_t by value', 'middle', 'font-size="10" opacity=".7"');
  b += arr(110, 62, 150, 62) + arr(280, 62, 316, 62, 1) + arr(424, 62, 460, 62, 1);
  b += arr(525, 90, 525, 150, 3) + T(531, 124, 'take, update, give', 'start', `font-size="10" fill="${col(3)}"`);
  b += arr(460, 175, 280, 175, 3) + T(370, 168, 'take, copy, give', 'middle', `font-size="10" fill="${col(3)}"`);
  b += arr(150, 175, 110, 175);
  b += arr(110, 270, 150, 270) + arr(215, 250, 215, 203, 4);
  b +=
    `<circle cx="215" cy="226" r="9" fill="var(--surface)" stroke="${col(4)}" stroke-width="1.8"/>` +
    T(230, 230, 's_button (binary semaphore)', 'start', `font-size="10" fill="${col(4)}"`);
  b +=
    T(215, 20, 'feeds task watchdog', 'middle', 'font-size="10" opacity=".75"') +
    T(525, 20, 'feeds task watchdog', 'middle', 'font-size="10" opacity=".75"');
  b += T(
    10,
    312,
    'Data moves by copy through the queue; only s_stats is shared, and only under the mutex.',
    'start',
    'font-size="10" opacity=".75"',
  );
  return svg(640, 322, b);
})();

const p9: Lab = {
  id: 'esp-p9',
  title: 'Project 9: FreeRTOS multitasking application',
  kind: 'Project',
  minutes: 210,
  summary:
    "You'll split a measurement application into three tasks joined by a queue, wake a task from a button interrupt with a semaphore, protect shared data with a mutex, and instrument the whole thing with stack high-water marks and the task watchdog.",
  skills: ['esp-pb-rtos-pipeline', 'esp-pb-rtos-health', 'esp-pb-debug-link'],
  objectives: [
    'Decide how to divide work into tasks, and assign priorities from deadlines, not from importance.',
    'Pass data between tasks by value through a queue, and explain why that removes most sharing problems.',
    'Signal a task from an interrupt with the `FromISR` API, and explain why you must not use the ordinary API there.',
    'Protect a shared structure with a mutex, keep the locked region short, and say what priority inheritance does.',
    "Measure each task's stack headroom, and size the stacks from those measurements.",
    'Use the task watchdog to turn a silent hang into a reset you can diagnose.',
  ],
  hardware: [
    'ESP32 DevKit and a USB cable',
    '10 kΩ potentiometer (any value from 1 kΩ to 100 kΩ works) as the "sensor"',
    'Push button',
    'Breadboard and jumper wires',
    'Optional: logic analyser, to time the button-to-response latency',
  ],
  software: ['ESP-IDF v6.1', 'gcc on your PC for the filter test'],
  background: [
    `### The problem: several jobs in one loop

Picture a device that samples a sensor ten times a second, filters the data, prints a report every two seconds and must react to a button at once.

If you write that as one loop, each job waits for the others. While the report is being printed, samples are late. While the loop sleeps until the next sample, the button is ignored. You can patch this with flags and timestamps, and for three jobs it's manageable. For ten it's the main source of bugs.

An RTOS lets you write each job as its own loop, called a **task**, that blocks when it has nothing to do. The **scheduler** always runs the highest-priority task that is ready. The cost is that tasks now interleave, and anything they share needs a rule.

### Four tools and what each is for

FreeRTOS gives you four ways for tasks to work together. They carry different things, so each has its own use:

| Tool | Carries | Use it when |
|---|---|---|
| **Queue** | copies of data, in order | one task produces values another consumes |
| **Binary semaphore** | "something happened", no data | an interrupt or task must wake another task |
| **Mutex** | ownership of a resource | two tasks must not use a thing at the same moment |
| **Task notification** | a wake-up or a small value to one specific task | a lighter replacement for a semaphore when there is one known receiver |

A semaphore and a mutex look alike in code, but you can't swap one for the other. The difference is ownership.

A mutex has an **owner**: only the task that took it may give it back. That ownership lets the kernel do something useful. While a low-priority task holds the mutex, the kernel temporarily raises that task to the priority of the highest task waiting for it. This is **priority inheritance**, and it means a medium-priority task can't keep a high-priority one waiting indefinitely.

A binary semaphore has no owner. That's why an interrupt can give it, and it's also why you must not use it to guard data.

### Priorities are about deadlines

Which task should get the highest priority? The one with the tightest timing requirement, and here that's the sampler: 100 ms periods with little jitter. Printing a report can be a few hundred milliseconds late and nobody notices.

So the sampler gets the highest priority and the reporter the lowest of the three, even though the report is what the user sees.

One condition comes with a high priority. The task must block most of the time. If it never blocks, nothing below it ever runs.`,
    {
      t: 'widget',
      name: 'rtos-scheduler',
      props: { scenario: 'preemptive' },
      caption:
        'Change the priorities and periods and watch which task runs. Then give the busiest task the highest priority and see what happens to the others.',
    },
    `### Interrupts are not tasks

An **interrupt service routine** (ISR) is the function that runs when an interrupt fires. It runs outside the scheduler, above every task. It can't block, because there's no task to put to sleep. Two rules follow from that:

1. An ISR does the minimum, which is to capture the event, and **defers** the real work to a task.
2. An ISR may only call the kernel functions whose names end in \`FromISR\`. They never block. They also report through a flag whether they made a higher-priority task ready, so that the scheduler can switch to it as the ISR returns.`,
    {
      t: 'widget',
      name: 'rtos-scheduler',
      props: { scenario: 'isr-defer' },
      caption: 'Here an interrupt gives a semaphore, and the waiting task runs as soon as the ISR returns.',
    },
    `### Stacks are finite, and you choose their size

Every task has its own stack, allocated when the task is created. It holds the task's local variables, its call chain and its saved registers. You choose the size, and both mistakes cost you.

If the stack is too small, the task writes beyond it and corrupts whatever lies next in memory. The symptoms appear somewhere else, later. If it's too large, you waste RAM, and ten tasks multiply the waste.

You don't have to guess. The kernel records the lowest amount of free stack each task has ever had, called the **high-water mark**, so you can size stacks from measurements.

### A watchdog for tasks

A hung task is silent. The rest of the system carries on, and the device looks alive.

The ESP-IDF **task watchdog** (TWDT) deals with that. It's a timer that each subscribed task must reset regularly. If a task doesn't reset it within the timeout, the watchdog prints which task failed and, if configured, resets the chip.

A reset that names the culprit is far better than a device that quietly stops measuring.`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Why a queue between sensor and processing instead of a shared variable',
      md: `A shared "latest sample" variable with a mutex would work for one value. A queue is better here, for three reasons.

- It **decouples timing**. The sampler never waits for the filter, and short bursts are absorbed.
- It **keeps order and count**. Every sample is processed once, or its loss is detected because the send fails.
- It **copies**. After the send, the sampler and the processor hold separate copies, so there's nothing to lock.

The mutex is kept for the one thing that really is shared state, read by a different task at its own pace: the statistics.`,
    },
  ],
  diagram: [
    {
      t: 'ascii',
      caption: 'The wiring, pin by pin.',
      text: `
ESP32 DevKit        Part                    Notes
------------        --------------------    ----------------------------------------------
3V3                 Potentiometer end 1     never 5 V: the ADC input must stay within 0..3.3 V
GND                 Potentiometer end 2
GPIO34 (ADC1 ch 6)  Potentiometer wiper     input-only pin, on ADC1 so it also works with Wi-Fi
GPIO27              Button, one side        internal pull-up enabled in firmware
GND                 Button, other side      pressed = low, falling edge triggers the interrupt

Optional logic analyser
CH0                 GPIO27 (button)
CH1                 a spare GPIO you toggle at the top of report_task, to time the response
GND                 GND
`,
    },
    {
      t: 'figure',
      svg: p9Figure,
      caption:
        'The tasks, the queue between them, the statistics guarded by the mutex, and the interrupt path. Each arrow shows the direction data or a signal travels.',
    },
    {
      t: 'callout',
      kind: 'note',
      title: 'Adapting to other chips',
      md: `ADC channel numbers map to different GPIOs on each chip. On the ESP32-C3, for example, ADC1 is on GPIO0 to GPIO4. Use \`adc_oneshot_io_to_channel()\` to look up the unit and channel for a GPIO, and change \`PIN_BUTTON\` to a free pin that isn't a strapping pin.

The number of cores differs too. The original ESP32 and the S3 have two cores, and the C3 and C6 have one. With two cores, two tasks really can run at the same instant, which makes every sharing rule in this project matter more.`,
    },
  ],
  steps: [
    {
      title: 'Test the filter on your PC',
      blocks: [
        `The filter in this project is a **moving average**: the mean of the most recent few samples, which smooths out noise. It's the only arithmetic in the project, so it lives in its own file and you test it first, on your PC.`,
        {
          t: 'code',
          lang: 'c',
          status: 'host-tested',
          caption: 'movavg.h',
          code: String.raw`/* movavg.h - fixed-size moving average over the last MOVAVG_N samples.
 * Integer only, O(1) per sample, no ESP-IDF includes. */
#ifndef MOVAVG_H
#define MOVAVG_H

#include <stdint.h>

#define MOVAVG_N 8u

typedef struct {
    int32_t  buf[MOVAVG_N];
    int32_t  sum;
    uint32_t head;    /* index of the oldest sample = next slot to overwrite */
    uint32_t count;   /* how many slots hold real data (<= MOVAVG_N)         */
} movavg_t;

void    movavg_init(movavg_t *m);
int32_t movavg_push(movavg_t *m, int32_t sample);   /* returns the new average */

#endif`,
        },
        {
          t: 'code',
          lang: 'c',
          status: 'host-tested',
          caption: 'movavg.c',
          code: String.raw`#include "movavg.h"
#include <string.h>

void movavg_init(movavg_t *m) { memset(m, 0, sizeof *m); }

int32_t movavg_push(movavg_t *m, int32_t sample)
{
    if (m->count == MOVAVG_N)
        m->sum -= m->buf[m->head];      /* the oldest sample leaves the window */
    else
        m->count++;
    m->buf[m->head] = sample;
    m->sum += sample;
    m->head = (m->head + 1u) % MOVAVG_N;
    return m->sum / (int32_t)m->count;  /* average of what we have so far */
}`,
          explain: [
            {
              lines: '8-11',
              md: "Keeping a running sum makes each update O(1): you subtract the sample that leaves the window and add the one that enters. Until the window is full there's nothing to subtract. In that period the divisor is the number of real samples, so the start-up values aren't dragged toward zero.",
            },
            {
              lines: '14',
              md: '`head` wraps around the fixed array, which makes it a **ring buffer**. No memory moves and nothing is allocated, so the function takes the same time on every call.',
            },
          ],
        },
        {
          t: 'code',
          lang: 'c',
          status: 'host-tested',
          caption:
            'movavg_test.c. Build and run it with: gcc -Wall -Wextra -std=c11 movavg.c movavg_test.c -o movavg_test && ./movavg_test',
          code: String.raw`/* Build: gcc -Wall -Wextra -std=c11 movavg.c movavg_test.c -o movavg_test */
#include "movavg.h"
#include <assert.h>
#include <stdio.h>

int main(void)
{
    movavg_t m;
    movavg_init(&m);
    assert(movavg_push(&m, 100) == 100);          /* one sample: no dilution by zeros */
    assert(movavg_push(&m, 200) == 150);
    for (int i = 0; i < 6; i++) movavg_push(&m, 200);
    assert(m.count == MOVAVG_N && m.sum == 100 + 7 * 200);
    assert(movavg_push(&m, 200) == 200);          /* the 100 has left the window */

    /* A step from 0 to 4095 takes exactly MOVAVG_N samples to settle. */
    movavg_init(&m);
    for (unsigned i = 0; i < MOVAVG_N; i++) movavg_push(&m, 0);
    int steps = 0;
    while (movavg_push(&m, 4095) != 4095) steps++;
    assert(steps == (int)MOVAVG_N - 1);

    /* Long run: the running sum never drifts from a recomputed sum. */
    uint32_t x = 12345;
    for (int i = 0; i < 100000; i++) {
        x = x * 1664525u + 1013904223u;
        movavg_push(&m, (int32_t)(x >> 20));      /* 0..4095 like a 12-bit ADC */
    }
    int32_t check = 0;
    for (unsigned i = 0; i < MOVAVG_N; i++) check += m.buf[i];
    assert(check == m.sum);

    printf("movavg: all checks passed\n");
    return 0;
}`,
        },
        `You should see \`movavg: all checks passed\`.

Look at the last test. It pushes 100 000 pseudo-random samples and then recomputes the sum from the buffer. Why? A running sum is exactly where an off-by-one error would build up over time, so the test compares it against a sum worked out from scratch.`,
      ],
    },
    {
      title: 'Wire the potentiometer and the button',
      md: `Wire the circuit from the table.

Before you flash anything, put a multimeter between the wiper and ground and turn the knob. You should see the voltage sweep smoothly between 0 V and about 3.3 V.

If it reaches 5 V, one end of the potentiometer is on the wrong rail. Fix that before you connect it to GPIO34.`,
    },
    {
      title: 'Build and run the three tasks',
      blocks: [
        CMAKE_NOTE({ srcs: '"main.c" "movavg.c"', req: 'esp_adc esp_driver_gpio esp_system' }),
        `You may wonder why \`esp_system\` is in that list. It's because \`esp_task_wdt.h\` belongs to the \`esp_system\` component. The task watchdog is initialised at start-up by default (\`CONFIG_ESP_TASK_WDT_INIT\`), so the tasks only have to subscribe to it.`,
        {
          t: 'code',
          lang: 'c',
          status: 'idf-built',
          caption: 'main/main.c',
          code: String.raw`/* Project 9: three tasks, a queue, a mutex, an ISR-given semaphore,
 * stack monitoring and the task watchdog. */
#include <limits.h>
#include <stdint.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "freertos/semphr.h"
#include "driver/gpio.h"
#include "esp_adc/adc_oneshot.h"
#include "esp_attr.h"
#include "esp_err.h"
#include "esp_log.h"
#include "esp_task_wdt.h"
#include "movavg.h"

#define PIN_BUTTON   27               /* to GND when pressed; internal pull-up */
#define ADC_CH       ADC_CHANNEL_6    /* ADC1 channel 6 = GPIO34 on the original ESP32 */
#define SAMPLE_MS    100

typedef struct {
    uint32_t t_ms;
    int      raw;
} sample_t;

typedef struct {
    int      last, avg, min, max;
    uint32_t count;
    uint32_t dropped;
} stats_t;

static const char *TAG = "p9";
static QueueHandle_t     s_samples;       /* sensor -> process, holds sample_t by value */
static SemaphoreHandle_t s_button;        /* binary: given by the ISR */
static SemaphoreHandle_t s_stats_lock;    /* mutex: guards s_stats */
static stats_t           s_stats = { .min = INT_MAX, .max = INT_MIN };
static TaskHandle_t      s_h_sensor, s_h_process, s_h_report;
static adc_oneshot_unit_handle_t s_adc;

static void IRAM_ATTR button_isr(void *arg)
{
    (void)arg;
    BaseType_t woke = pdFALSE;
    xSemaphoreGiveFromISR(s_button, &woke);
    if (woke) portYIELD_FROM_ISR();       /* run the waiting task right after the ISR */
}

static void sensor_task(void *arg)
{
    (void)arg;
    ESP_ERROR_CHECK(esp_task_wdt_add(NULL));
    TickType_t next = xTaskGetTickCount();
    while (1) {
        sample_t s = { .t_ms = (uint32_t)(xTaskGetTickCount() * portTICK_PERIOD_MS) };
        if (adc_oneshot_read(s_adc, ADC_CH, &s.raw) == ESP_OK) {
            if (xQueueSend(s_samples, &s, 0) != pdTRUE) {      /* full: drop, do not wait */
                xSemaphoreTake(s_stats_lock, portMAX_DELAY);
                s_stats.dropped++;
                xSemaphoreGive(s_stats_lock);
            }
        }
        esp_task_wdt_reset();
        vTaskDelayUntil(&next, pdMS_TO_TICKS(SAMPLE_MS));      /* fixed period, no drift */
    }
}

static void process_task(void *arg)
{
    (void)arg;
    ESP_ERROR_CHECK(esp_task_wdt_add(NULL));
    movavg_t filter;
    movavg_init(&filter);
    sample_t s;
    while (1) {
        if (xQueueReceive(s_samples, &s, pdMS_TO_TICKS(1000)) == pdTRUE) {
            int avg = (int)movavg_push(&filter, s.raw);        /* work OUTSIDE the lock */
            xSemaphoreTake(s_stats_lock, portMAX_DELAY);
            s_stats.last = s.raw;
            s_stats.avg  = avg;
            if (s.raw < s_stats.min) s_stats.min = s.raw;
            if (s.raw > s_stats.max) s_stats.max = s.raw;
            s_stats.count++;
            xSemaphoreGive(s_stats_lock);
        } else {
            ESP_LOGW(TAG, "no samples for 1 s");
        }
        esp_task_wdt_reset();
    }
}

static void report_task(void *arg)
{
    (void)arg;
    TickType_t last_press = 0;
    while (1) {
        /* Wake on a button press, or every 2 s to print anyway. */
        BaseType_t pressed = xSemaphoreTake(s_button, pdMS_TO_TICKS(2000));
        TickType_t now = xTaskGetTickCount();
        if (pressed == pdTRUE && (now - last_press) < pdMS_TO_TICKS(200))
            continue;                                          /* contact bounce */

        stats_t snap;
        xSemaphoreTake(s_stats_lock, portMAX_DELAY);
        if (pressed == pdTRUE) {
            last_press = now;
            s_stats.min = INT_MAX;
            s_stats.max = INT_MIN;
        }
        snap = s_stats;                                        /* copy, then release */
        xSemaphoreGive(s_stats_lock);

        ESP_LOGI(TAG, "%s last=%d avg=%d min=%d max=%d n=%u dropped=%u",
                 pressed == pdTRUE ? "[reset]" : "[tick] ",
                 snap.last, snap.avg, snap.min, snap.max,
                 (unsigned)snap.count, (unsigned)snap.dropped);
        ESP_LOGI(TAG, "stack free (bytes): sensor=%u process=%u report=%u",
                 (unsigned)uxTaskGetStackHighWaterMark(s_h_sensor),
                 (unsigned)uxTaskGetStackHighWaterMark(s_h_process),
                 (unsigned)uxTaskGetStackHighWaterMark(NULL));
    }
}

void app_main(void)
{
    s_samples    = xQueueCreate(8, sizeof(sample_t));
    s_button     = xSemaphoreCreateBinary();
    s_stats_lock = xSemaphoreCreateMutex();
    configASSERT(s_samples && s_button && s_stats_lock);

    adc_oneshot_unit_init_cfg_t unit = { .unit_id = ADC_UNIT_1 };
    ESP_ERROR_CHECK(adc_oneshot_new_unit(&unit, &s_adc));
    adc_oneshot_chan_cfg_t chan = { .atten = ADC_ATTEN_DB_12, .bitwidth = ADC_BITWIDTH_DEFAULT };
    ESP_ERROR_CHECK(adc_oneshot_config_channel(s_adc, ADC_CH, &chan));

    const gpio_config_t btn = {
        .pin_bit_mask = 1ULL << PIN_BUTTON,
        .mode         = GPIO_MODE_INPUT,
        .pull_up_en   = GPIO_PULLUP_ENABLE,
        .intr_type    = GPIO_INTR_NEGEDGE,
    };
    ESP_ERROR_CHECK(gpio_config(&btn));
    ESP_ERROR_CHECK(gpio_install_isr_service(0));
    ESP_ERROR_CHECK(gpio_isr_handler_add(PIN_BUTTON, button_isr, NULL));

    /* Stack sizes are in bytes in ESP-IDF. Higher number = higher priority. */
    xTaskCreate(sensor_task,  "sensor",  3072, NULL, 6, &s_h_sensor);
    xTaskCreate(process_task, "process", 3072, NULL, 5, &s_h_process);
    xTaskCreate(report_task,  "report",  4096, NULL, 4, &s_h_report);
}`,
        },
        {
          t: 'predict',
          q: 'The sensor task has the highest priority of the three and loops forever. Why do the other two tasks get to run at all?',
          choices: [
            {
              t: 'Because it blocks in `vTaskDelayUntil` for nearly all of each 100 ms period',
              ok: true,
              why: "A blocked task isn't ready, so the scheduler picks the next highest task that is. The sampler needs the CPU for microseconds every 100 ms. Priority only decides who wins when several tasks are ready at once.",
            },
            {
              t: 'Because FreeRTOS gives every task an equal time slice regardless of priority',
              why: 'Time slicing only happens among ready tasks of the *same* priority. A ready task with a higher priority always runs before a lower one.',
            },
            {
              t: 'Because the ESP32 has two cores, one for each remaining task',
              why: "A second core helps, but the design mustn't depend on it, because the same code has to behave on a single-core chip. Look at what the task does between samples.",
            },
          ],
          reveal:
            "You can remove the `vTaskDelayUntil` line as an experiment, but only if you're ready to see the task watchdog fire for the tasks that no longer run. Put it back afterwards.",
        },
        `You should see a \`[tick]\` line every 2 s with \`last\`, \`avg\`, \`min\` and \`max\`, a count that rises by about 20 per line (ten samples per second), and \`dropped=0\`. After it comes a line of free stack bytes for each task.

Now turn the potentiometer. \`last\` should follow at once, and \`avg\` should catch up over the next eight samples.`,
      ],
    },
    {
      title: 'React to the button from an interrupt',
      blocks: [
        `Press the button. You should see a \`[reset]\` line immediately, without waiting for the 2 s tick, and \`min\` and \`max\` should restart from the current reading. The report task was asleep, and the interrupt woke it.`,
        {
          t: 'predict',
          q: 'A mechanical button bounces: one press produces several falling edges within a few milliseconds, so the ISR runs several times. How many times is the report task woken?',
          reveal:
            "The semaphore is binary, so giving it when it's already available changes nothing. Edges that arrive before the task has taken it collapse into one. Edges that arrive after the task has taken it and gone back to waiting do cause another wake-up, and the 200 ms check in the task discards those. So you should see one `[reset]` line per press. Notice where the debounce lives: the ISR stays three lines long, and all the timing logic is in the task.",
        },
        `If you have an analyser, you can measure how fast the response is. Toggle a spare GPIO at the point where \`report_task\` returns from \`xSemaphoreTake\`, and measure from the falling edge on GPIO27 to that toggle.

You should see a delay far below a millisecond. That delay is the interrupt latency plus one context switch. It doesn't depend on the 2 s report period, the 100 ms sample period or the 10 ms tick (the default tick rate is 100 Hz).`,
      ],
    },
    {
      title: 'Read the stack numbers and size the stacks',
      blocks: [
        `Let the program run for a few minutes. Press the button several times and turn the knob, so that every code path gets used. Then write down the smallest \`stack free\` value you see for each task. That value is the least headroom the task has had at any time since it started.`,
        {
          t: 'predict',
          q: 'In ESP-IDF, `xTaskCreate(..., 3072, ...)` and a reported high-water mark of 1900. What do those numbers mean?',
          choices: [
            {
              t: 'A 3072-byte stack that never had less than 1900 bytes free',
              ok: true,
              why: 'ESP-IDF measures task stacks in bytes (standard FreeRTOS ports use words). The high-water mark is the minimum free space, so used = size − mark, which is about 1170 bytes here.',
            },
            {
              t: 'A 3072-byte stack of which the task has used 1900 bytes at its deepest',
              why: 'The mark counts the bytes that were never touched. Read it the wrong way round and you end up shrinking a stack that is nearly full.',
            },
            {
              t: 'A stack of 3072 words (12 288 bytes) with 1900 words still free',
              why: "Words are the unit in upstream FreeRTOS on a 32-bit port. ESP-IDF's port takes the size in bytes. The FreeRTOS page of its documentation says so.",
            },
          ],
          reveal:
            "Here's a common sizing rule. Run every code path, including the error paths and the longest log line. Take the peak usage and add a margin of a quarter to a half. Then enable stack overflow checking in menuconfig for development builds. Logging with long format strings is often the deepest call chain in a task, which is why `report_task` was given more.",
        },
      ],
    },
    {
      title: 'Make the watchdog fire on purpose',
      blocks: [
        `The sensor and process tasks are subscribed to the task watchdog and reset it on every pass of their loops. To see what the watchdog does for you, simulate a hang. In \`process_task\`, add a counter, and after 50 samples enter \`while (1) { }\`.`,
        {
          t: 'predict',
          q: 'After `process_task` enters the infinite loop, what do you expect to see, and what happens to `report_task`, which has lower priority?',
          reveal:
            'About one watchdog timeout later you should see a task-watchdog message that names `process` as a task that did not reset in time, with a backtrace of where it is stuck. The timeout is `CONFIG_ESP_TASK_WDT_TIMEOUT_S` under *ESP System Settings* in menuconfig, and it is 5 s by default. By default the idle task of the core the loop runs on is watched too, and the loop starves it, so expect it in the list as well. With the default settings the watchdog only prints, and it prints again every timeout. The chip resets only if `CONFIG_ESP_TASK_WDT_PANIC` is enabled. Meanwhile, the busy loop never blocks, so nothing of lower priority runs on the core it occupies, and `report_task` may stop printing if it shares that core. On a two-core chip it may carry on from the other core, which is a reminder that "it still prints" does not mean "it still works". `dropped` starts rising as the queue fills. Remove the loop afterwards.',
        },
        `The backtrace is a list of addresses, and you need to decode them into source lines. The IDF monitor does that for you if you started it with \`idf.py monitor\` from the project directory. You should see the file and line of your \`while (1)\`.`,
      ],
    },
    {
      title: 'Debugging exercises',
      blocks: [
        {
          t: 'exercise',
          prompt: `**Exercise A.** This ISR works most of the time. Occasionally the device crashes or asserts inside the kernel when the button is pressed during heavy activity. What is wrong? Give the corrected two lines.`,
          code: String.raw`static void IRAM_ATTR button_isr(void *arg)
{
    button_evt_t e = { .pin = PIN_BUTTON };
    xQueueSend(s_button_events, &e, portMAX_DELAY);
}`,
          hints: [
            'Which family of kernel functions are you allowed to call from an interrupt?',
            'Think about what "wait for ever" would mean inside an ISR.',
          ],
          answer: {
            type: 'text',
            accept: ['fromisr', 'from.?isr'],
            nudge: 'Look at the name of the kernel call and at its last argument.',
          },
          solution: `\`xQueueSend\` is the task-level API. It may try to block the caller (here with \`portMAX_DELAY\`), and it manipulates scheduler state on the assumption that it's running in a task.

In an ISR there's no task to block. So when the queue is full, or when the call interrupts the kernel at a bad moment, the kernel's data structures get corrupted or an assertion fires. It works "most of the time" because the queue usually isn't full.

Here's the corrected version:

\`\`\`c
BaseType_t woke = pdFALSE;
xQueueSendFromISR(s_button_events, &e, &woke);
if (woke) portYIELD_FROM_ISR();
\`\`\`

The \`FromISR\` call never blocks. If the queue is full it returns failure, and you can count those failures if you want to.`,
        },
        {
          t: 'exercise',
          prompt: `**Exercise B.** Two tasks each need both the display and the SD card. After hours of running, the device freezes; the watchdog names both tasks. Explain the freeze and give a rule that prevents it.`,
          code: String.raw`void logger_task(void *arg) {
    for (;;) {
        xSemaphoreTake(sd_lock, portMAX_DELAY);
        xSemaphoreTake(display_lock, portMAX_DELAY);
        write_log_and_show_icon();
        xSemaphoreGive(display_lock);
        xSemaphoreGive(sd_lock);
    }
}

void ui_task(void *arg) {
    for (;;) {
        xSemaphoreTake(display_lock, portMAX_DELAY);
        xSemaphoreTake(sd_lock, portMAX_DELAY);
        draw_file_list();
        xSemaphoreGive(sd_lock);
        xSemaphoreGive(display_lock);
    }
}`,
          hints: [
            'Imagine stopping each task right after its first take. Which task holds which lock?',
            'At that point, what is each task waiting for?',
          ],
          answer: {
            type: 'text',
            accept: ['deadlock', 'order', 'same order', 'circular'],
            nudge: 'Interleave the two tasks by hand, one line at a time.',
          },
          solution: `This is a **deadlock**: each task is waiting for something the other one holds, so neither can ever proceed.

Here's how it happens. \`logger_task\` takes \`sd_lock\` and is then pre-empted. \`ui_task\` takes \`display_lock\`. Now each one waits for ever for the mutex the other holds.

It takes hours to appear because the pre-emption has to land in a window a few instructions wide.

The rule that prevents it: **every task takes multiple locks in the same global order** (say, always \`sd_lock\` before \`display_lock\`). That makes a circular wait impossible.

Better still, avoid holding two locks at all, by giving each resource one owner task with a queue. Using a timeout instead of \`portMAX_DELAY\` turns the freeze into an error you can log. That helps you find the deadlock, but it doesn't remove it.`,
        },
        {
          t: 'widget',
          name: 'rtos-scheduler',
          props: { scenario: 'deadlock' },
          caption: 'Watch the two-lock deadlock happen. Then change the lock order and watch again.',
        },
        {
          t: 'exercise',
          prompt: `**Exercise C.** After adding a "dump the last readings" feature, the device panics at random, sometimes in the Wi-Fi code, sometimes in a task that was not changed. The new code is below; the task was created with \`xTaskCreate(report_task, "report", 3072, NULL, 4, NULL)\`. What is the bug, why do the crashes appear elsewhere, and name two different fixes.`,
          code: String.raw`static void dump_readings(void)
{
    char line[4096];                    /* room for a long CSV line */
    int n = 0;
    for (int i = 0; i < HISTORY_LEN; i++)
        n += snprintf(line + n, sizeof line - n, "%d,", history[i]);
    ESP_LOGI(TAG, "%s", line);
}`,
          hints: [
            'Where in memory does `line` live?',
            'Compare the size of `line` with the stack the task was given.',
            "What lies below a task's stack in memory, and what happens to it?",
          ],
          answer: {
            type: 'text',
            accept: ['stack', 'overflow', '4096', '3072'],
            nudge: 'Add up what this function needs and compare with what the task has.',
          },
          solution: `\`line\` is a 4096-byte local variable, so it's allocated **on the task's stack**. That stack is 3072 bytes in total.

Entering the function moves the stack pointer below the bottom of the stack. Writing the text then overwrites whatever the heap placed there: another task's stack, a control block, a driver's buffer. The victim crashes later, and that's why the panics look unrelated.

There are several fixes:

- Make the buffer \`static\`. It moves to .bss, and the function is then not re-entrant.
- Allocate it from the heap and free it.
- Format and log the readings in small chunks, so that no large buffer is needed.
- Raise the task's stack size.

Chunking is usually best. Also enable stack overflow detection in menuconfig and watch the high-water mark. Both would have pointed at \`report\` straight away.

A side remark, which isn't the fault you were asked for: the \`snprintf\` loop also trusts its return value. Once \`n\` exceeds the buffer size, \`sizeof line - n\` wraps to a huge unsigned number.`,
        },
        {
          t: 'widget',
          name: 'race-condition',
          props: { scenario: 'counter' },
          caption:
            "This shows why s_stats needs the mutex. Interleave two tasks' load, add and store steps by hand until an update disappears.",
        },
      ],
    },
  ],
  walkthrough: [
    `### Creation: what exists after \`app_main\`

\`app_main\` creates the three objects the tasks will share, and then the tasks themselves.

\`xQueueCreate(8, sizeof(sample_t))\` allocates one block from the heap. The block holds the queue's control structure and room for eight \`sample_t\` copies.

\`xSemaphoreCreateBinary()\` creates a semaphore that starts empty, so the first \`xSemaphoreTake\` blocks until the ISR gives it. \`xSemaphoreCreateMutex()\` creates a mutex that starts available.

\`configASSERT\` stops at once if any allocation failed. That's better than crashing later on a null handle.

\`xTaskCreate\` does three things. It allocates a stack of the given number of bytes and a task control block. It builds an initial stack frame, so that the first context switch "returns" into the task function. And it puts the task on the ready list.

\`app_main\` is itself a task. When it returns, ESP-IDF deletes it, and the three tasks carry on.

### The sampling loop and the hardware timer behind it

The tick interrupt fires at the configured tick rate and advances the kernel's tick count. \`vTaskDelayUntil(&next, period)\` puts the task on the delayed list until tick \`next + period\`, and updates \`next\`.

Why not plain \`vTaskDelay\`? Because here the wake-up time is computed from the previous wake-up time and not from "now". The time spent reading the ADC therefore doesn't accumulate as drift, as it would with plain \`vTaskDelay\`.

\`adc_oneshot_read\` selects the channel in the ADC's multiplexer, starts one conversion, waits for the done flag and returns the raw code.

A note on the readings. With 12 dB attenuation, the ESP32 datasheet (v5.3, Table 4-4) gives an effective measurement range of 150 mV to 2450 mV. Below and above that range the raw code still moves, but it isn't accurate, and it reaches 4095 before the input reaches 3.3 V. If you want calibrated millivolts, you need the calibration driver.

\`xQueueSend(s_samples, &s, 0)\` enters a critical section and copies the 8 bytes of \`s\` into the next free slot. If \`process_task\` is blocked waiting on the queue, it moves that task to the ready list.

The timeout of 0 means that a full queue returns failure at once. That's deliberate. A sampler that waited for space would lose its timing. Dropping the sample and counting the drop keeps the timing and makes the overload visible.

### The interrupt path, instruction by instruction

Let's follow one button press from the pin to the task.

The falling edge on GPIO27 sets a bit in the GPIO interrupt status register. The CPU finishes its current instruction, saves its context and enters the GPIO driver's common handler. That handler finds the pin and calls \`button_isr\`.

\`xSemaphoreGiveFromISR\` marks the semaphore available. Because \`report_task\` is blocked on it, the call also moves that task to the ready list and sets \`woke\`.

\`portYIELD_FROM_ISR()\` requests a context switch. As the interrupt returns, execution then resumes in \`report_task\` and not in whatever was interrupted. Without the yield the task would still run, but only at the next tick.

### The mutex and the copy

\`process_task\` computes the average **before** it takes the mutex, and holds the mutex only for five assignments.

\`report_task\` copies the whole structure to a local \`snap\` and releases the mutex before it formats and prints. Formatting and printing take milliseconds at 115200 baud.

Suppose it had logged while holding the lock. Then \`process_task\`, which has a higher priority, would have been stuck behind a UART for that time, and the queue would have filled. So keep the locked region to memory operations.

### The watchdog

\`esp_task_wdt_add(NULL)\` subscribes the calling task. From then on, if the task doesn't call \`esp_task_wdt_reset()\` within the timeout, the watchdog's handler reports it.

\`process_task\` waits on the queue with a 1 s timeout, and not for ever. That way it keeps feeding the watchdog even when no samples arrive, and it logs that condition itself. The sampler's own subscription covers the case where sampling stops.`,
  ],
  testing: [
    `The table starts with normal operation and ends with the two faults you provoke on purpose, overload and a hang.

| Test | How | You should see |
|---|---|---|
| Filter | Run \`./movavg_test\` on the PC | \`movavg: all checks passed\` |
| Sample rate | Take the difference in \`n\` between two \`[tick]\` lines 2 s apart | 20, give or take one |
| Range | Turn the knob from one end to the other | \`last\` goes from near 0 to 4095, and reaches 4095 a little before the end stop (the ADC saturates below 3.3 V). With the knob still there are no jumps |
| Filter response | Turn the knob quickly and stop | \`avg\` reaches \`last\` within 8 samples (under a second) |
| No loss | Run for 5 minutes | \`dropped=0\` |
| Button | Press once | Exactly one \`[reset]\` line, at once, and \`min\` and \`max\` restart |
| Bounce | Press 20 times at normal speed | 20 \`[reset]\` lines, not more |
| Latency (optional) | With the analyser, measure from the GPIO27 falling edge to a spare pin toggled in \`report_task\` | Well under 1 ms, independent of the report period |
| Stack headroom | Read the lowest \`stack free\` per task after exercising everything | Every task keeps at least a quarter of its stack free |
| Overload | Temporarily add \`vTaskDelay(pdMS_TO_TICKS(300))\` in \`process_task\`'s loop | \`dropped\` rises, samples continue at 100 ms, and nothing crashes |
| Watchdog | Put an infinite loop in \`process_task\` | A task-watchdog report naming \`process\`, with a backtrace into your loop |`,
    {
      t: 'callout',
      kind: 'note',
      title: 'Concurrency bugs do not show up on demand',
      md: `A test that passes once proves little about a race, because the fault needs a particular interleaving of the tasks.

You can raise the odds of seeing it. Run for a long time. Add load (the overload test above). And make the windows wider on purpose: for example, temporarily add a \`vTaskDelay(1)\` between two steps you believe are safe to separate, and see whether anything breaks.

Testing isn't enough by itself, so reason about it as well. For every variable touched by more than one task or ISR, write down the rule that protects it.`,
    },
  ],
  troubleshooting: [
    {
      symptom: 'Task watchdog reports the idle task did not reset',
      cause:
        'A task at a higher priority never blocks (it loops with no delay, queue wait or semaphore wait), so the idle task is starved.',
      fix: 'Use the backtrace to find the busy loop. Then make the task block until its event arrives, so that it stops polling.',
    },
    {
      symptom: 'Panic mentioning a stack overflow or stack canary in a task',
      cause:
        'The stack is too small for the deepest call chain. Formatted logging or a large local array is often the cause.',
      fix: 'Raise the stack size, read the high-water mark, and move big buffers off the stack.',
    },
    {
      symptom: 'Random crashes in unrelated code',
      cause: 'A stack overflow that went undetected, or a kernel call from an ISR without `FromISR`.',
      fix: 'Enable stack overflow checking. Then audit every ISR for task-level API calls and for anything that can block.',
    },
    {
      symptom: 'ADC reading is noisy or stuck at 0 or 4095',
      cause: "The wiper isn't connected, both ends of the pot are on the same rail, or the pin isn't on ADC1.",
      fix: 'Measure the wiper voltage with a multimeter. Confirm the channel-to-GPIO mapping for your chip.',
    },
    {
      symptom: 'Several `[reset]` lines per button press',
      cause:
        'The contacts bounce for longer than the 200 ms window, or the debounce comparison uses the wrong time base.',
      fix: 'Capture the button on an analyser and measure the bounce, then adjust the window. Add 100 nF across the button if you need to.',
    },
    {
      symptom: 'Button does nothing',
      cause:
        "The ISR service isn't installed, the pin or the edge is wrong, or the button is wired to 3V3 with a pull-up so the level never changes.",
      fix: 'Probe GPIO27. It must rest high and go low when you press the button.',
    },
    {
      symptom: '`dropped` keeps rising',
      cause:
        'The consumer is slower than the producer. Either there is logging or other slow work inside `process_task`, or its priority is too low.',
      fix: 'Move the slow work out of the consumer, or lower the sample rate. A longer queue only delays the overflow.',
    },
    {
      symptom: 'System freezes, watchdog names two tasks',
      cause:
        "It's a deadlock. Two mutexes are being taken in opposite orders, or a task is taking a mutex it already holds.",
      fix: 'Settle on one global lock order. During development, use timeouts on takes so that the failure gets logged.',
    },
    {
      symptom: 'Values in the report are inconsistent with each other (max below min)',
      cause: 'The structure was read without the mutex while it was being updated.',
      fix: 'Copy the whole structure while holding the mutex, then work from the copy.',
    },
  ],
  challenge: `Turn the logger into a controller with a deadline.

- Add an output: an LED or buzzer on an LEDC PWM channel whose duty cycle follows the filtered reading. A new task updates it.
- Here is the requirement: the output must respond to a change at the input within 150 ms, always. Design the task set and the priorities to meet it. Decide whether the output task reads from a queue, a length-1 "latest value" queue written with \`xQueueOverwrite\`, or a task notification, and justify your choice.
- Prove the deadline with a measurement. Toggle one GPIO when a sample is taken and another when the output is updated. Capture both for at least a minute, while you press the button repeatedly and with the overload delay active. Report the worst case, not the average.
- Then break it deliberately. Have the report task hold the statistics mutex across its logging, and show on the same measurement how far the worst case moves. Explain the result using priority inheritance.
- Replace the binary semaphore with a direct-to-task notification, and state what you gained and what you lost.

There's no solution given for this one. What you hand in is the task table (name, priority, period, stack, what it blocks on), the worst-case measurements and the explanation.`,
  quiz: [
    {
      kind: 'code',
      q: 'Why does the button ISR call `xSemaphoreGiveFromISR` and not `xSemaphoreGive`?',
      choices: [
        {
          t: 'The task-level call may try to block the caller, and an ISR has no task to block',
          ok: true,
          why: "The `FromISR` functions never block. They also don't switch context themselves. They hand back a flag, and the port does the switch as the interrupt exits.",
        },
        {
          t: 'The `FromISR` variant is faster, and speed is the only thing that matters in interrupts',
          why: 'Speed is a side effect. The reason is correctness, because the ordinary call can corrupt scheduler state when it is used outside a task.',
        },
        {
          t: 'A binary semaphore can only ever be given from an interrupt, never from a task',
          why: 'Tasks give semaphores too. The rule is about which *function* you may call in which context.',
        },
      ],
    },
    {
      kind: 'arch',
      q: 'A task that drives a motor every 5 ms and a task that updates a display every 500 ms. Which gets the higher priority, and why?',
      choices: [
        {
          t: 'The motor task: its deadline is tighter, and it runs briefly and then blocks',
          ok: true,
          why: 'Priority follows urgency, and the display task still gets the CPU between motor updates. A high-priority task that is short, frequent and blocks between runs costs the lower ones very little.',
        },
        {
          t: 'The display task, because it does more work per run and so needs more CPU time',
          why: 'If the heavier task has priority, the 5 ms deadline is missed whenever a redraw is in progress. How much work a task does tells you nothing about how urgent it is.',
        },
        {
          t: 'Equal priorities, so the scheduler shares time fairly and both deadlines are met',
          why: "Round-robin among equal priorities switches at tick boundaries. A 5 ms deadline can't depend on waiting for a redraw to use up its time slice.",
        },
      ],
    },
    {
      kind: 'concept',
      q: 'What does a mutex give you that a binary semaphore does not?',
      choices: [
        {
          t: 'An owner, and priority inheritance that raises the holder while a higher task waits',
          ok: true,
          why: 'Picture a low-priority task holding the lock while medium-priority work keeps pre-empting it. Inheritance puts a bound on how long a high-priority task can be kept waiting in that situation.',
        },
        {
          t: 'The ability to be given from an interrupt handler as well as from a task',
          why: "That's a property of the semaphore. A mutex has an owner task, and an ISR is not a task, so you must not use mutexes from interrupts.",
        },
        {
          t: 'A data value that is carried from the giver to the task that takes it',
          why: 'Neither of them carries data. If you need to pass a value, that is what a queue is for.',
        },
      ],
    },
    {
      kind: 'code',
      q: 'A task created with a 4096-byte stack reports a high-water mark of 180. What should you conclude?',
      choices: [
        {
          t: 'At its deepest it had only 180 bytes left, so the stack should be enlarged',
          ok: true,
          why: 'The mark is the minimum free space ever observed. One deeper call path or one longer log line could overflow it. 180 bytes of margin is less than a single formatted-print call can need.',
        },
        {
          t: 'It uses only 180 bytes at its deepest, so the stack can be cut to about 512',
          why: 'That reads the number as usage. The number is the opposite: the amount that was never used.',
        },
        {
          t: 'The stack has already overflowed by 180 bytes and memory below it is corrupted',
          why: 'An overflow would show up as a mark of zero and, with checking enabled, a panic. A positive mark means there was still room, though very little of it.',
        },
      ],
    },
    {
      kind: 'arch',
      q: 'Why does `report_task` copy `s_stats` into a local variable and release the mutex before calling `ESP_LOGI`?',
      choices: [
        {
          t: 'Logging is slow, and holding the mutex across it would block the processing task',
          ok: true,
          why: 'The processing task would wait for milliseconds while its queue filled. The locked region should contain memory operations only. With the copy, the reporter has a consistent snapshot that it can take its time printing.',
        },
        {
          t: '`ESP_LOGI` must not be called while any mutex is held, or the logging lock deadlocks',
          why: 'It can be called there. Nothing forbids it, and the two locks are never taken in opposite orders here. The problem is how long the lock would be held, and who would be waiting for it.',
        },
        {
          t: 'To save stack space in the report task, since the copy replaces the shared struct',
          why: "The copy is an extra structure on the stack, so it costs stack space. That's the price of keeping the critical section short.",
        },
      ],
    },
    {
      kind: 'concept',
      q: 'The sensor task sends to a full queue with a timeout of 0 and counts the failure. What is the reasoning behind not waiting for space?',
      choices: [
        {
          t: 'Waiting would tie the sampling period to the consumer; dropping keeps the timing',
          ok: true,
          why: "A periodic producer that blocks on its consumer inherits the consumer's delays. Counting the failure matters as much as dropping the sample does, because a drop counter turns a hidden timing fault into a number you can see.",
        },
        {
          t: 'A timeout of 0 makes the queue lossless, because the send is retried on the next tick',
          why: 'Nothing retries the send. A timeout of 0 does the opposite of lossless: it allows loss on purpose, and reports it through the return value.',
        },
        {
          t: 'FreeRTOS does not allow a high-priority task to block on a queue a lower one reads',
          why: 'Any task may block on a queue. What you see here is a design decision about what should give way when the system is overloaded.',
        },
      ],
    },
  ],
};

// ───────────────────────────── Project 10: custom device ─────────────────────────────
const p10Block = (() => {
  let b =
    box(260, 16, 170, 40, 'USB 5 V', 'power, console, flashing') +
    box(260, 96, 170, 150, 'ESP32', '') +
    box(15, 70, 160, 44, 'I2C sensor', 'address from datasheet') +
    box(15, 140, 160, 44, 'OLED display', 'SSD1306-style, I2C') +
    box(15, 226, 160, 40, 'Button', 'to GND, pull-up') +
    box(515, 70, 160, 44, 'Buzzer driver', 'transistor + buzzer') +
    box(515, 140, 160, 40, 'Status LED', 'with resistor') +
    box(515, 214, 160, 44, 'Access point', 'then your server') +
    box(260, 276, 170, 36, 'NVS in module flash', '');
  b += arr(345, 56, 345, 96);
  b +=
    wire('175,92 215,92 215,162 175,162', 1) +
    dot(215, 127, 1) +
    wire('215,127 260,127', 1) +
    T(218, 84, 'I2C bus', 'start', `font-size="10" fill="${col(1)}"`);
  b += T(266, 131, 'GPIO21 SDA', 'start', 'font-size="10"') + T(266, 145, 'GPIO22 SCL', 'start', 'font-size="10"');
  b += arr(175, 246, 260, 222, 4) + T(266, 226, 'GPIO27 in', 'start', 'font-size="10"');
  b += arr(430, 127, 515, 96, 3) + T(424, 131, 'GPIO25 PWM', 'end', 'font-size="10"');
  b += arr(430, 165, 515, 162, 2) + T(424, 169, 'GPIO26 out', 'end', 'font-size="10"');
  b += arr(430, 222, 515, 234, 5, true) + T(424, 226, 'Wi-Fi 2.4 GHz', 'end', 'font-size="10"');
  b += wire('345,246 345,276', 0, true);
  b +=
    T(95, 204, '4.7 kΩ pull-ups to 3V3', 'middle', 'font-size="10" opacity=".7"') +
    T(95, 216, 'on SDA and SCL (once)', 'middle', 'font-size="10" opacity=".7"');
  return svg(690, 322, b);
})();

const p10States = (() => {
  let b =
    state(30, 40, 130, 44, 'NORMAL', 'buzzer off', 4) +
    state(400, 40, 130, 44, 'ALARM', 'buzzer on', 3) +
    state(400, 190, 130, 44, 'SILENCED', 'buzzer off', 2) +
    state(30, 190, 130, 44, 'FAULT', 'sensor failed', 5);
  b += arr(160, 52, 400, 52, 3) + T(280, 44, 'sample ≥ threshold', 'middle', 'font-size="10"');
  b += arr(400, 74, 160, 74, 4) + T(280, 90, 'sample < threshold − hysteresis', 'middle', 'font-size="10"');
  b += arr(465, 84, 465, 190, 2) + T(471, 140, 'button', 'start', 'font-size="10"');
  b += arr(400, 200, 150, 84, 4) + T(392, 208, 'sample < threshold − hysteresis', 'end', 'font-size="10"');
  b +=
    arr(80, 190, 80, 84, 4) +
    T(74, 140, 'good', 'end', 'font-size="10"') +
    T(74, 152, 'sample', 'end', 'font-size="10"');
  b +=
    arr(400, 222, 160, 222, 5, true) +
    T(280, 240, 'sensor error (from every state)', 'middle', `font-size="10" fill="${col(5)}"`);
  return svg(560, 256, b);
})();

const p10: Lab = {
  id: 'esp-p10',
  title: 'Project 10: Custom embedded device combining multiple peripherals',
  kind: 'Project',
  minutes: 480,
  summary:
    "You'll specify, design, build and test a device of your own that combines a sensor, a display, a button, a PWM output, Wi-Fi reporting and stored settings. You're given the engineering method and a skeleton. The design decisions are yours.",
  skills: ['esp-pb-system-design', 'esp-pb-rtos-pipeline', 'esp-pb-net-sec', 'esp-pb-debug-link'],
  objectives: [
    'Write requirements that can be tested, and keep what the device must do separate from how it will do it.',
    "Draw a block diagram, and work out from it a pin budget that survives the chip's restrictions.",
    'Estimate a power budget from datasheet figures, and check it against the supply.',
    'Give every peripheral and every piece of shared data exactly one owner, and draw the task and queue diagram.',
    "Express the device's behaviour as a state machine, implement it as pure C, and test it on a PC.",
    'Integrate one peripheral at a time, with a test for each, and store validated settings in NVS.',
    'Write a test plan that covers faults (sensor missing, network down, corrupt settings) as well as normal operation.',
  ],
  hardware: [
    'ESP32 DevKit and a USB cable',
    'An I2C sensor of your choice that runs at 3.3 V (temperature, humidity, pressure, light, distance …) and its datasheet',
    'A small display — a 128×64 SSD1306-style I2C OLED is the reference choice — or no display, with a serial dashboard instead',
    'Push button',
    'Alarm output: a piezo buzzer or an LED, with a transistor and resistor if the load needs more current than a pin may supply',
    'Two 4.7 kΩ resistors for I2C pull-ups if your breakout boards do not already carry them',
    'Breadboard, jumper wires, multimeter, logic analyser',
  ],
  software: [
    'ESP-IDF v6.1',
    'gcc on your PC for the logic tests',
    'A drawing tool or paper for the diagrams: they are deliverables, not decoration',
    'A server endpoint you control if you report over the network',
  ],
  background: [
    `### The problem: devices fail at the joins

Projects 1 to 9 each asked for one thing. Real devices fail at the joins between things. Here are four examples:

- The display and the sensor share a bus and corrupt each other's transfers.
- The pin that was free turns out to be a strapping pin.
- The alarm stops because the network library is waiting for a server that is down.
- A setting saved by last month's firmware crashes this month's.

None of these is hard to fix once you've seen it. All of them are cheap to prevent on paper and expensive to find on a breadboard.

So this project is mostly method. The reference design is an **environmental monitor**. It measures a quantity, shows it, raises an alarm above a threshold, lets the user silence the alarm, reports over Wi-Fi and remembers its settings. You may build that, or specify a different device of similar scope. Either way you produce the same artefacts, in this order:

1. Requirements
2. Block diagram
3. Pin budget
4. Power budget
5. Task and queue diagram, with an owner for every resource
6. State machine
7. Test plan
8. Then firmware, integrated one peripheral at a time

### Requirements that can be tested

Compare two requirements. The first is "The device shows the temperature". No test could ever fail that.

The second is "The display shows the last reading, in °C with one decimal, and is no more than 2 s old; if the sensor has failed it shows a fault indication and never a stale number". A test can fail that one.

Write each requirement so that a specific test could prove it false. Include the unhappy paths as well: what must still work when Wi-Fi is down, when the sensor is unplugged, when the stored settings are garbage.

### One owner per resource

One rule prevents most integration bugs: every peripheral, and every piece of state, has exactly one task that touches it. Everything else sends that task a message.

What if two tasks really must share something, such as an I2C bus used by both a sensor driver and a display driver? Then you have two options. Either one task owns the whole bus and serves both, or a single mutex guards every transaction on it. Decide which, write it on the diagram, and never make an exception.`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Why the logic is kept apart from the hardware',
      md: `In the skeleton, the file \`app_logic.c\` knows nothing about FreeRTOS, GPIO or Wi-Fi. It answers one question: given the current state and an event, what is the next state? The tasks only gather events and act on states.

This costs a little indirection, and it buys three things:

- The decisions are tested on a PC in milliseconds, including faults that are awkward to produce on a bench.
- The behaviour is one function you can read from top to bottom.
- Changing the sensor or the display can't break the alarm rules.`,
    },
    `### Hysteresis: why the alarm needs two thresholds

A threshold with a single trip point chatters. Picture a reading hovering at 30.0 °C with ±0.1 °C of noise: it would switch the alarm on and off several times a second.

**Hysteresis** fixes that by using two points. The alarm goes on at the threshold, and goes off only when the reading has fallen a margin below it. Noise smaller than the margin then can't cause a transition.

It's the same idea as the Schmitt trigger input from the electronics section, applied in software.

### Failing safe

For each fault, decide which way the device should fail.

Take the sensor. A monitor that can't read its sensor doesn't know whether conditions are safe. Showing the last good value hides the fault, so the reference design enters a distinct FAULT state and says so.

Two more cases are handled the same way. A corrupted state variable also leads to FAULT. Stored settings that fail validation are replaced by defaults, and that event is logged.`,
    {
      t: 'callout',
      kind: 'security',
      title: 'Security requirements are requirements',
      md: `A device with a radio and stored settings has assets worth protecting: the Wi-Fi credentials, the integrity of its readings, and the settings that decide when it alarms. Write security requirements beside the functional ones, and test them the same way.

At minimum:

- no secrets in the repository,
- TLS with certificate verification for anything leaving the device,
- every input from the network, the button and storage validated before use,
- no unauthenticated way to change a setting over the network.

If the device's alarm protects something, also ask what an attacker gains by silencing it.`,
    },
    {
      t: 'widget',
      name: 'threat-model',
      props: { template: 'blank' },
      caption:
        'Fill in the assets, adversaries and entry points for your device. Then export it to your notebook, because it is part of the hand-in.',
    },
  ],
  diagram: [
    {
      t: 'figure',
      svg: p10Block,
      caption: 'The block diagram of the reference design. Yours will differ. Draw it before you choose pins.',
    },
    {
      t: 'ascii',
      caption:
        'The pin budget for the reference design on an original ESP32 DevKit. Fill in the same table for your own device before you place a single wire.',
      text: `
GPIO   Dir   Function            Peripheral   Electrical notes                      Checked against
----   ---   -----------------   ----------   -----------------------------------   -------------------------
21     I/O   I2C SDA             I2C0         open-drain, 4.7 kΩ pull-up to 3V3     not strapping, not flash
22     I/O   I2C SCL             I2C0         open-drain, 4.7 kΩ pull-up to 3V3     not strapping, not flash
27     in    Button              GPIO + ISR   to GND, internal pull-up, falling     has pull-up (not 34-39)
25     out   Buzzer PWM          LEDC         via transistor if load > pin limit    ADC2 pin: ADC not needed
26     out   Status LED          GPIO         series resistor                       ADC2 pin: ADC not needed
34     in    spare analog input  ADC1 ch 6    0..3.3 V only                         ADC1, usable with Wi-Fi
1, 3   -     console             UART0        reserved for log and flashing         do not reuse
0, 2, 5, 12, 15                               strapping pins: left unconnected
6-11                                          module flash: never use
--     --    Wi-Fi               radio        no pins; ADC2 unavailable for ADC     current peaks on 3V3

I2C address map (fill in from YOUR datasheets; two devices must not share an address)
Device          Address     Source
-------------   ---------   ---------------------------------------
Sensor          0x__        datasheet, section ______
Display         0x__        module documentation (often selectable by a solder jumper)
`,
    },
    {
      t: 'ascii',
      caption:
        "The task and queue diagram of the skeleton. Each box is a task, and each arrow is a queue carrying copies. Where there's no arrow, there's no communication.",
      text: `
sensor_task ──(app_msg_t: EV_SAMPLE / EV_SENSOR_ERROR)──┐
  owns: sensor                                          ▼
                                                   ┌──────────────┐      s_view_ui (len 1, overwrite)
button_task ──(app_msg_t: EV_BUTTON)──────────────▶│ controller   │────────────────────────────────▶ display_task
  owns: button GPIO, debounce        s_events (8)  │ owns: state, │                                    owns: display
                                                   │ settings,    │      s_view_net (len 1, overwrite)
                                                   │ buzzer PWM   │────────────────────────────────▶ network_task
                                                   └──────────────┘                                    owns: Wi-Fi, HTTP
Rules
 - Only the controller changes state or settings. It never waits on I/O.
 - Display and network get a COPY of the latest view. If they are slow or stuck, the
   controller overwrites the old copy and carries on. The alarm never depends on them.
 - If sensor and display share the I2C bus: one mutex around every transaction, or one
   bus-owner task. Write down which.
`,
    },
    {
      t: 'figure',
      svg: p10States,
      caption:
        'The alarm state machine of the reference design. From FAULT, a good sample leads to NORMAL or straight to ALARM, depending on its value (only the NORMAL arrow is drawn).',
    },
    {
      t: 'callout',
      kind: 'note',
      title: 'Adapting to other chips',
      md: `The method is identical on the ESP32-S3, C3 and C6. The pin budget isn't.

Redo the table from that chip's GPIO page. The strapping pins, the flash pins, the USB pins (GPIO19/20 on the S3, GPIO18/19 on the C3, GPIO12/13 on the C6) and the ADC-channel-to-GPIO map all differ. A pin table copied from another chip is the most common way to lose an evening.`,
    },
  ],
  steps: [
    {
      title: 'Write the requirements',
      blocks: [
        `Start a design document. In it, write 8 to 12 numbered functional requirements and 4 to 6 security requirements for **your** device.

The requirements listed for this project further down are those of the reference design. Use them as a model for the level of detail, and change them to describe what you're building.

For each requirement, write one line saying how you'll test it. If you can't think of a test, the requirement isn't finished.`,
        {
          t: 'exercise',
          prompt: `Rewrite this requirement so that it can be tested: *"The alarm should be reliable and respond quickly."* Include at least one fault condition.`,
          hints: [
            'Reliable against what? Name the conditions the alarm has to survive.',
            '"Quickly" needs a number, and a starting point to measure that number from.',
            'What must the alarm do when the network is down, or when the sensor is missing?',
          ],
          solution: `Here's one possible answer, written as three requirements:

- *F-a.* When a reading at or above the threshold is taken, the alarm output is active within 500 ms of that reading.
- *F-b.* The alarm behaviour of F-a is unaffected by the state of the Wi-Fi connection or the reporting server; tested with the access point switched off and with the server address unreachable.
- *F-c.* If the sensor cannot be read for 3 consecutive attempts, the device enters a fault state within 5 s, shows a fault indication distinct from any reading, and does not display the last good value as current.

Each one has a number, a condition and an observation, so each one can fail a test. The word "reliable" was hiding three different claims.`,
        },
      ],
    },
    {
      title: 'Draw the block diagram and choose the parts',
      md: `Draw every part of the system as a box, and every connection as a line labelled with its interface (I2C, GPIO, PWM, Wi-Fi) and its voltage. Include power.

For each part, open its datasheet and note four things: the supply voltage range, the interface and address, the typical and peak current, and anything it needs externally (pull-ups, decoupling, a reset line).

Then check each connection with the three questions from project 7. Is the high level high enough? Is the low level low enough? Does anything exceed an absolute maximum?

One common trap is a 5 V display module on a 3.3 V I2C bus, because its pull-ups may go to 5 V.`,
    },
    {
      title: 'Make the pin budget',
      blocks: [
        `A **pin budget** is a table that assigns every signal in your design to a pin, before anything is built. Fill in the pin table for your design. For every signal, check the pin against the chip's restrictions, and write what you checked in the last column.`,
        {
          t: 'predict',
          q: "A learner's first pin budget for an original ESP32 puts the button on GPIO0, the buzzer on GPIO12, a second analog sensor on GPIO26 and the display's reset line on GPIO34. The device will use Wi-Fi. How many of these four choices are faulty?",
          choices: [
            {
              t: 'All four',
              ok: true,
              why: "Take them one at a time. GPIO0 is a strapping pin, and a button held to ground at reset puts the chip in download mode. GPIO12 is a strapping pin too, and a load pulling it at reset can stop the module booting. GPIO26 is an ADC2 input, which can't be used for analog readings while Wi-Fi runs. GPIO34 is input-only, so it can't drive a reset line. You find each of these by reading one page of documentation, and none of them shows up in a quick bench test until it causes a failure.",
            },
            {
              t: 'Two: only the strapping pins are a problem',
              why: "You're right that the strapping pins are wrong. Now check whether the pin chosen for an output can drive anything, and which ADC unit the analog pin belongs to.",
            },
            {
              t: 'One: only GPIO34, because it cannot be an output',
              why: 'That one is a real fault. Look as well at what GPIO0 and GPIO12 do during reset, and at what else uses the ADC behind GPIO26.',
            },
            {
              t: 'None, since all are valid GPIO numbers',
              why: "A pin can exist as a GPIO and still not be free. Several pins have duties at reset, or hardware limits, that the number alone doesn't show.",
            },
          ],
          reveal:
            'Go through your own table with the same four questions. Is it a strapping pin? Is it a flash pin? Is it input-only? Is it on ADC2 while Wi-Fi is in use? Then ask one more: does anything on the board already use this pin (an on-board LED, a USB bridge)?',
        },
      ],
    },
    {
      title: 'Estimate the power budget',
      blocks: [
        `The pin budget told you whether the signals fit. The power budget tells you whether the supply can feed everything at once.

Make a table with one row per consumer and these columns: supply rail, typical current, peak current, duty (what fraction of the time it is in each condition), and the datasheet section the numbers came from. Do not use numbers from memory or from a web search. The point of the exercise is to find them in the primary source.

\`\`\`
Consumer         Rail   Typical   Peak     When the peak occurs        Source
--------------   ----   -------   ------   -------------------------   ------------------------
ESP32, Wi-Fi     3V3    ____ mA   ____ mA  transmit bursts             module datasheet, § ____
Sensor           3V3    ____ µA   ____ mA  during a conversion         sensor datasheet, § ____
Display          3V3    ____ mA   ____ mA  all pixels lit              display datasheet, § ____
Buzzer           ____   ____ mA   ____ mA  alarm active                buzzer datasheet
LED              3V3    ____ mA   -        (3.3 V − Vf) / R            your calculation
--------------   ----   -------   ------
Total            3V3    ____ mA   ____ mA
\`\`\`

Then answer three questions in writing:

1. Is the **peak** total on the 3.3 V rail within what the DevKit's regulator can supply? Find the regulator's part number on your board and read its datasheet.
2. Is the total drawn from USB within what the port provides? A standard USB 2.0 port is specified for 500 mA.
3. If this ran from a battery of capacity C mAh, how long would it last at the **average** current (typical currents weighted by duty)? What single change would extend that the most?

Finally, verify one number by measurement. Put a multimeter in series with the 5 V supply, or use a USB power meter, and compare the average with your estimate.

A meter won't show the short transmit peaks. For those you rely on the datasheet figure, and the bulk capacitor near the module is there to supply them.`,
        {
          t: 'callout',
          kind: 'mistake',
          title: 'Powering the load from a GPIO',
          md: `A GPIO is a signal, not a supply. A buzzer, a relay, a motor or a strip of LEDs must take its current from a rail, through a transistor that the GPIO only controls. Anything inductive also needs a flyback diode across it.

What does the datasheet say a pin can do? The ESP32 datasheet (v5.3, Table 5-3) gives typical figures of 40 mA sourcing and 28 mA sinking at maximum drive strength, and Table 5-1 gives a cumulative limit for all pins together. It gives no lower "recommended" figure.

Those figures are what the pin can do, not what a design should ask of it. Keeping each pin to a few milliamps is conservative practice, and anything more goes through a transistor.`,
        },
      ],
    },
    {
      title: 'Assign owners and draw the task diagram',
      blocks: [
        `This is where you apply the one-owner rule from the background section. List every resource: each peripheral, each bus, and each piece of state (current state, settings, latest reading). Give each one exactly one owner task.

Then draw the queues. For each queue you have four things to decide:

- what type travels on it,
- how long it is,
- what the sender does when it's full,
- whether old data should be kept (a normal queue) or replaced (\`xQueueOverwrite\` on a length-1 queue).

Then fill in a task table like this one:

| Task | Priority | Blocks on | Period or deadline | Stack (measured) | Owns |
|---|---|---|---|---|---|
| controller | highest | \`s_events\` | reacts within 10 ms | … | state, settings, buzzer |
| sensor | … | delay | 1 s | … | sensor |
| button | … | semaphore from ISR | 50 ms | … | button |
| display | low | \`s_view_ui\` | 200 ms | … | display |
| network | lowest | \`s_view_net\`, timeouts | minutes | … | Wi-Fi, HTTP |`,
        {
          t: 'predict',
          q: 'In the skeleton the controller sends the view to the display with `xQueueOverwrite` on a queue of length 1, not `xQueueSend` on a queue of length 8. Why?',
          choices: [
            {
              t: 'The display needs only the newest state, and overwriting never blocks the controller',
              ok: true,
              why: 'With a normal queue, a slow display would do one of two things: block the controller when the queue fills, or fall seconds behind. A mailbox that holds only the latest value is the right fit for "show the current state".',
            },
            {
              t: 'Because a length-1 queue uses less RAM than one holding eight copies of the view',
              why: "It does use slightly less, but that isn't the reason. Think about what happens to the alarm logic when the display stops reading.",
            },
            {
              t: 'Because `xQueueSend` copies only scalar items and cannot carry a struct like `view_t`',
              why: 'A queue carries items of whatever size it was created with, and that includes structs. Where the two calls differ is in what they do when the queue is full.',
            },
          ],
          reveal:
            'The same reasoning does **not** apply to `s_events`. Button presses and samples are events, and each one must be processed once. So that queue is a normal one, and the sender counts failures.',
        },
      ],
    },
    {
      title: 'Write and test the state machine on your PC',
      blocks: [
        `Draw the state diagram for your device: every state, every event, every transition, and what the outputs are in each state.

How do you know the diagram is complete? Make a table with the states down the side and the events across the top. Every cell must say what happens, even if the answer is "nothing". An empty cell is a case you haven't thought about.

The reference design's logic follows. Adapt it to your device, and extend the test until every cell of your table is exercised.`,
        {
          t: 'code',
          lang: 'c',
          status: 'host-tested',
          caption: 'app_logic.h',
          code: String.raw`/* app_logic.h - the decisions of the device, with no hardware in them.
 * Everything here compiles and is tested on a PC. */
#ifndef APP_LOGIC_H
#define APP_LOGIC_H

#include <stdbool.h>
#include <stdint.h>

/* ---- settings (stored in NVS on the device) ---- */
typedef struct {
    int16_t  alarm_on_c10;    /* alarm threshold, tenths of a degree C   */
    int16_t  hysteresis_c10;  /* how far below it we must fall to clear  */
    uint16_t report_period_s; /* Wi-Fi report interval                   */
} settings_t;

void settings_defaults(settings_t *s);
bool settings_valid(const settings_t *s);

/* ---- alarm state machine ---- */
typedef enum { AL_NORMAL, AL_ALARM, AL_SILENCED, AL_FAULT } alarm_state_t;

typedef enum {
    EV_SAMPLE,        /* a new temperature is available (value in arg) */
    EV_SENSOR_ERROR,  /* the sensor read failed                        */
    EV_BUTTON         /* the user pressed the button                   */
} app_event_t;

alarm_state_t alarm_step(alarm_state_t st, app_event_t ev, int16_t temp_c10,
                         const settings_t *cfg);
bool          alarm_buzzer_on(alarm_state_t st);

#endif`,
        },
        {
          t: 'code',
          lang: 'c',
          status: 'host-tested',
          caption: 'app_logic.c',
          code: String.raw`#include "app_logic.h"

void settings_defaults(settings_t *s)
{
    s->alarm_on_c10    = 300;   /* 30.0 C */
    s->hysteresis_c10  = 10;    /*  1.0 C */
    s->report_period_s = 60;
}

/* Never trust what comes out of storage: a fresh chip, a half-written
 * page or an old firmware's layout can all hand you nonsense. */
bool settings_valid(const settings_t *s)
{
    return s->alarm_on_c10 >= -400 && s->alarm_on_c10 <= 1250 &&
           s->hysteresis_c10 >= 1  && s->hysteresis_c10 <= 100 &&
           s->report_period_s >= 5 && s->report_period_s <= 3600;
}

alarm_state_t alarm_step(alarm_state_t st, app_event_t ev, int16_t temp_c10,
                         const settings_t *cfg)
{
    int16_t off_below = (int16_t)(cfg->alarm_on_c10 - cfg->hysteresis_c10);

    if (ev == EV_SENSOR_ERROR) return AL_FAULT;       /* from any state */

    switch (st) {
    case AL_NORMAL:
        if (ev == EV_SAMPLE && temp_c10 >= cfg->alarm_on_c10) return AL_ALARM;
        return AL_NORMAL;

    case AL_ALARM:
        if (ev == EV_BUTTON) return AL_SILENCED;
        if (ev == EV_SAMPLE && temp_c10 < off_below) return AL_NORMAL;
        return AL_ALARM;

    case AL_SILENCED:                 /* still too hot, but acknowledged */
        if (ev == EV_SAMPLE && temp_c10 < off_below) return AL_NORMAL;
        return AL_SILENCED;

    case AL_FAULT:                    /* leave only on a good sample */
        if (ev == EV_SAMPLE)
            return temp_c10 >= cfg->alarm_on_c10 ? AL_ALARM : AL_NORMAL;
        return AL_FAULT;
    }
    return AL_FAULT;                  /* unknown state: fail safe */
}

bool alarm_buzzer_on(alarm_state_t st) { return st == AL_ALARM; }`,
          explain: [
            {
              lines: '12-17',
              md: 'These are range checks on everything read from storage. Erased flash reads as all ones. As an `int16_t` that is −1, and as a `uint16_t` it is 65535. The checks reject that pattern.',
            },
            {
              lines: '24',
              md: 'A sensor error leads to FAULT from any state. Because the check comes before the `switch`, no state can forget to handle it.',
            },
            {
              lines: '31-34',
              md: "This is the hysteresis. The alarm switches on at the threshold and switches off only below `off_below`. Between the two, the state doesn't change.",
            },
            {
              lines: '36-38',
              md: 'SILENCED remembers that the user has acknowledged the alarm. It ends only when the condition has cleared, so if the reading climbs again later, the alarm sounds again.',
            },
            {
              lines: '45',
              md: "A state value that shouldn't be possible means memory was corrupted. The function returns FAULT instead of guessing.",
            },
          ],
        },
        {
          t: 'code',
          lang: 'c',
          status: 'host-tested',
          caption:
            'app_logic_test.c. Build and run it with: gcc -Wall -Wextra -std=c11 app_logic.c app_logic_test.c -o app_logic_test && ./app_logic_test',
          code: String.raw`/* Build: gcc -Wall -Wextra -std=c11 app_logic.c app_logic_test.c -o app_logic_test */
#include "app_logic.h"
#include <assert.h>
#include <stdio.h>

int main(void)
{
    settings_t cfg;
    settings_defaults(&cfg);
    assert(settings_valid(&cfg));

    settings_t erased = { -1, -1, 0xFFFF };    /* what blank flash looks like */
    assert(!settings_valid(&erased));

    alarm_state_t st = AL_NORMAL;
    st = alarm_step(st, EV_SAMPLE, 299, &cfg);  assert(st == AL_NORMAL);
    st = alarm_step(st, EV_BUTTON, 0, &cfg);    assert(st == AL_NORMAL);
    st = alarm_step(st, EV_SAMPLE, 300, &cfg);  assert(st == AL_ALARM);
    assert(alarm_buzzer_on(st));

    /* Hysteresis: hovering just under the threshold does not clear it. */
    st = alarm_step(st, EV_SAMPLE, 295, &cfg);  assert(st == AL_ALARM);
    st = alarm_step(st, EV_SAMPLE, 290, &cfg);  assert(st == AL_ALARM);
    st = alarm_step(st, EV_SAMPLE, 289, &cfg);  assert(st == AL_NORMAL);

    /* Silence: buzzer off, state remembered until it cools down. */
    st = alarm_step(st, EV_SAMPLE, 310, &cfg);  assert(st == AL_ALARM);
    st = alarm_step(st, EV_BUTTON, 0, &cfg);    assert(st == AL_SILENCED);
    assert(!alarm_buzzer_on(st));
    st = alarm_step(st, EV_SAMPLE, 320, &cfg);  assert(st == AL_SILENCED);
    st = alarm_step(st, EV_SAMPLE, 200, &cfg);  assert(st == AL_NORMAL);

    /* Sensor fault from any state, recovery straight into the right state. */
    st = alarm_step(AL_SILENCED, EV_SENSOR_ERROR, 0, &cfg);  assert(st == AL_FAULT);
    st = alarm_step(st, EV_BUTTON, 0, &cfg);                 assert(st == AL_FAULT);
    st = alarm_step(st, EV_SAMPLE, 350, &cfg);               assert(st == AL_ALARM);
    st = alarm_step(AL_FAULT, EV_SAMPLE, 210, &cfg);         assert(st == AL_NORMAL);

    /* A corrupted state variable fails safe. */
    assert(alarm_step((alarm_state_t)99, EV_SAMPLE, 0, &cfg) == AL_FAULT);

    printf("app_logic: all checks passed\n");
    return 0;
}`,
        },
        `You should see \`app_logic: all checks passed\`. Now check that you can predict the logic yourself.`,
        {
          t: 'exercise',
          prompt: `With the default settings (alarm at 30.0 °C, hysteresis 1.0 °C) the device is in ALARM. It then receives the samples 29.5, 29.1, 29.0, 28.9, 29.6, 30.0 in that order (values in °C). After which sample does it leave ALARM, and what state is it in at the end?`,
          hints: [
            'Start by working out the switch-off point, which is the threshold minus the hysteresis.',
            'Look at the comparison in the code. It is `<`, not `<=`.',
            'Once the device is back in NORMAL, which of the remaining samples is at or above the threshold?',
          ],
          answer: {
            type: 'text',
            accept: ['28\\.9.*alarm', 'fourth.*alarm', '4th.*alarm', '289.*alarm'],
            nudge: 'Give both parts: the sample at which it leaves ALARM, and the final state.',
          },
          solution: `The switch-off point is 30.0 − 1.0 = 29.0 °C, and the test is strictly less than. Let's go through the samples in order.

29.5, 29.1 and 29.0 all leave it in ALARM, because 29.0 is not below 29.0. **28.9** returns it to NORMAL.

29.6 is below the threshold, so it stays NORMAL. 30.0 is at the threshold (\`>=\`), so it ends in **ALARM** again.

Add exactly this sequence to the test file as a new case and confirm it.`,
        },
      ],
    },
    {
      title: 'Bring up the skeleton, then one peripheral at a time',
      blocks: [
        CMAKE_NOTE({ srcs: '"main.c" "app_logic.c"', req: 'nvs_flash esp_driver_gpio esp_driver_i2c esp_driver_ledc' }),
        `That list covers the skeleton only. Add further components (\`esp_wifi\`, \`esp_http_client\`, …) as you add the features that need them.`,
        {
          t: 'code',
          lang: 'c',
          status: 'idf-built',
          caption: 'main/main.c. This is a skeleton, not a finished design.',
          code: String.raw`/* Project 10 reference skeleton. It shows the SHAPE of the firmware:
 * who owns which peripheral, what flows through which queue, where the
 * state machine runs. Every TODO is a design decision that is yours. */
#include <stdbool.h>
#include <stdint.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "esp_err.h"
#include "esp_log.h"
#include "nvs.h"
#include "nvs_flash.h"
#include "app_logic.h"

/* One message type for everything the controller reacts to. */
typedef struct {
    app_event_t ev;
    int16_t     temp_c10;      /* valid when ev == EV_SAMPLE */
} app_msg_t;

/* What the display and the network need to know. Sent BY VALUE so the
 * receivers never touch the controller's own variables. */
typedef struct {
    alarm_state_t state;
    int16_t       temp_c10;
    bool          sensor_ok;
} view_t;

static const char *TAG = "p10";
static QueueHandle_t s_events;     /* sensor task, button task -> controller */
static QueueHandle_t s_view_ui;    /* controller -> display task  (length 1) */
static QueueHandle_t s_view_net;   /* controller -> network task  (length 1) */
static settings_t    s_cfg;        /* written only by the controller task    */

/* ---- settings in NVS ---- */
static void settings_load(settings_t *out)
{
    settings_defaults(out);
    nvs_handle_t h;
    if (nvs_open("app", NVS_READONLY, &h) != ESP_OK) return;    /* first boot */
    settings_t tmp;
    size_t len = sizeof tmp;
    if (nvs_get_blob(h, "cfg", &tmp, &len) == ESP_OK &&
        len == sizeof tmp && settings_valid(&tmp)) {
        *out = tmp;
    } else {
        ESP_LOGW(TAG, "stored settings missing or invalid, using defaults");
    }
    nvs_close(h);
}

static esp_err_t settings_save(const settings_t *in)
{
    if (!settings_valid(in)) return ESP_ERR_INVALID_ARG;
    nvs_handle_t h;
    esp_err_t err = nvs_open("app", NVS_READWRITE, &h);
    if (err != ESP_OK) return err;
    err = nvs_set_blob(h, "cfg", in, sizeof *in);
    if (err == ESP_OK) err = nvs_commit(h);
    nvs_close(h);
    return err;
}

/* ---- tasks ---- */
static void sensor_task(void *arg)
{
    (void)arg;
    /* This task is the ONLY code that touches the sensor. If the display
     * shares the I2C bus, decide now: one bus-owner task, or a mutex. */
    while (1) {
        app_msg_t m = { .ev = EV_SENSOR_ERROR };
        /* TODO: read your sensor; on success set m.ev = EV_SAMPLE and
         *       m.temp_c10. Range-check the value before you believe it. */
        xQueueSend(s_events, &m, 0);
        vTaskDelay(pdMS_TO_TICKS(1000));
    }
}

static void controller_task(void *arg)
{
    (void)arg;
    alarm_state_t st = AL_NORMAL;
    view_t v = { .state = st };
    app_msg_t m;
    while (1) {
        if (xQueueReceive(s_events, &m, portMAX_DELAY) != pdTRUE) continue;

        st = alarm_step(st, m.ev, m.temp_c10, &s_cfg);
        if (m.ev == EV_SAMPLE)       { v.temp_c10 = m.temp_c10; v.sensor_ok = true; }
        if (m.ev == EV_SENSOR_ERROR) { v.sensor_ok = false; }
        v.state = st;

        /* TODO: drive the alarm output from alarm_buzzer_on(st) (LEDC PWM). */
        xQueueOverwrite(s_view_ui, &v);      /* latest value wins; never blocks */
        xQueueOverwrite(s_view_net, &v);
    }
}

static void display_task(void *arg)
{
    (void)arg;
    view_t v;
    while (1) {
        if (xQueueReceive(s_view_ui, &v, portMAX_DELAY) == pdTRUE) {
            /* TODO: draw to your display. Until it exists, a serial dashboard: */
            ESP_LOGI(TAG, "state=%d temp_c10=%d sensor=%s", (int)v.state,
                     (int)v.temp_c10, v.sensor_ok ? "ok" : "FAULT");
        }
    }
}

/* TODO: button_task  - debounced press -> EV_BUTTON into s_events (project 9).
 * TODO: network_task - Wi-Fi with reconnect; every s_cfg.report_period_s take the
 *                      latest view from s_view_net and report it (project 8).
 *                      The device must keep measuring and alarming with no network. */

void app_main(void)
{
    esp_err_t err = nvs_flash_init();
    if (err == ESP_ERR_NVS_NO_FREE_PAGES || err == ESP_ERR_NVS_NEW_VERSION_FOUND) {
        ESP_ERROR_CHECK(nvs_flash_erase());
        err = nvs_flash_init();
    }
    ESP_ERROR_CHECK(err);
    settings_load(&s_cfg);
    (void)settings_save;           /* call it from your settings UI */

    s_events   = xQueueCreate(8, sizeof(app_msg_t));
    s_view_ui  = xQueueCreate(1, sizeof(view_t));
    s_view_net = xQueueCreate(1, sizeof(view_t));
    configASSERT(s_events && s_view_ui && s_view_net);

    xTaskCreate(controller_task, "ctrl",    4096, NULL, 6, NULL);
    xTaskCreate(sensor_task,     "sensor",  4096, NULL, 5, NULL);
    xTaskCreate(display_task,    "display", 4096, NULL, 3, NULL);
}`,
        },
        `Flash the skeleton unchanged first. The sensor task has no sensor yet, so it reports an error every second, and you should see \`state=3 temp_c10=0 sensor=FAULT\` once a second.

That one line tells you two things. The pipeline from the sensor task through the controller to the display task works. And the fault path is the first thing you've tested.

Then integrate in this order, and prove each stage before you start the next:

1. **A fake sensor.** Make \`sensor_task\` produce a slow ramp from 25.0 to 32.0 °C and back. You should see NORMAL → ALARM as the ramp crosses 30.0, and a return to NORMAL below 29.0. The whole application now runs with no hardware attached.
2. **The button.** Reuse the ISR, semaphore and debounce from project 9. You should see ALARM → SILENCED when you press during the alarm, and no effect in NORMAL.
3. **The alarm output.** Drive it from \`alarm_buzzer_on(st)\` with LEDC. You should hear or see it only in ALARM.
4. **The real sensor.** Scan the I2C bus first, and confirm the address against the datasheet. Read the identification register if the part has one. Only then read measurements, and compare them with a second instrument.
5. **The display.** Start with one fixed string. Then draw from \`view_t\`.
6. **Settings in NVS**, with a way to change them (step 8).
7. **Wi-Fi reporting**, last, from project 8. Then switch the access point off and confirm that steps 1 to 6 are unaffected.`,
        {
          t: 'callout',
          kind: 'why',
          title: 'Why the fake sensor comes first',
          md: `With a fake, you control the input exactly. You can produce a threshold crossing on demand, hold a value in the hysteresis band, or inject an error every tenth reading.

That pays off later. When the real sensor is fitted and something misbehaves, you already know the logic is sound, so the fault is in the new part. If you integrate everything at once, every fault could be anywhere.`,
        },
      ],
    },
    {
      title: 'Store and validate settings',
      blocks: [
        `Settings have to survive a power cycle, so they go in **NVS** (non-volatile storage), the key-value store ESP-IDF keeps in a flash partition.

The skeleton's \`settings_load\` and \`settings_save\` keep the settings as one blob in NVS, and run every value through \`settings_valid\` in both directions. Your job is to add a way to change a setting. A long button press that steps the threshold would do, or a command typed on the serial console. Call \`settings_save\` from the controller task.

Then test the three cases that matter:

- **First boot.** Erase the flash (\`idf.py erase-flash\`), then flash and run. You should see the defaults in use and no error.
- **Persistence.** Change the threshold and power-cycle the board. You should see the new value after the restart.
- **Corruption.** Temporarily make \`settings_save\` skip validation and store a threshold of 30000. Restart, and you should see \`stored settings missing or invalid, using defaults\`. Then restore the validation.`,
        {
          t: 'predict',
          q: 'A later firmware version adds a field to `settings_t`. A device updated in the field still has the old, shorter blob in NVS. What does `settings_load` do, as written?',
          reveal:
            "`nvs_get_blob` is asked for `sizeof tmp` bytes of the new, larger structure. The stored blob is shorter, so the `len` that comes back isn't equal to `sizeof tmp`. The code treats that as invalid and falls back to defaults. That's safe, but it means the user's settings are silently lost on every update that changes the structure. A product would store a version number with the settings and migrate old layouts. Decide what your device does, and write it in the design document.",
        },
        {
          t: 'callout',
          kind: 'security',
          title: 'What NVS does and does not protect',
          md: `NVS is ordinary flash. Anyone with the device and a USB cable can read it, and modify it, unless NVS encryption and flash encryption are enabled.

Two things follow. Do not store a secret there and assume it is hidden. And do not assume a value read from it is one your firmware wrote. Validation on load is a safety measure, and it's a security measure as well.`,
        },
      ],
    },
    {
      title: 'Write and run the test plan',
      md: `Turn every requirement into at least one test case. Each test case has an identifier, the requirement it covers, the set-up, the action, the expected observation ("you should see …") and space for the result. For the tests that need it, include a capture or a log extract as evidence.

Then run the plan from start to finish on the finished device. Record the results honestly, including the failures.

The requirements and the tests should match up in both directions. A requirement with no test is untested. A test with no requirement is either unnecessary, or it reveals a requirement you forgot to write.

The testing section below lists the minimum set for the reference design.`,
    },
    {
      title: 'Debugging exercises',
      blocks: [
        {
          t: 'exercise',
          prompt: `**Exercise A.** The sensor and the OLED are on the same I2C bus. Each works perfectly alone. With both tasks running, the display shows corrupted rows every few minutes and the sensor occasionally returns an error. A capture during a failure shows a start condition and an address byte for the sensor in the middle of a long display data transfer. What is the cause, and what are the two sound ways to fix it?`,
          hints: [
            'Count the tasks that issue transactions on the bus.',
            'A transfer can be made of several driver calls. What happens if a task is pre-empted part-way through one?',
          ],
          answer: {
            type: 'text',
            accept: ['mutex', 'lock', 'owner', 'share', 'interleav', 'one task'],
            nudge: 'Think about who is allowed to start a transaction and when.',
          },
          solution: `Two tasks use one bus, and nothing coordinates them.

Here's the sequence. A multi-part display update is pre-empted by the higher-priority sensor task, and the sensor's transaction lands inside it. The display interprets what follows as its own data, and the sensor's transfer may be rejected. It's rare because the pre-emption has to fall inside a transfer.

There are two sound fixes:

- A single **mutex**, taken by both drivers around every complete logical transaction on the bus.
- A single **bus-owner task** that performs all the I2C work and takes requests from a queue.

Either way, the rule is one owner per resource. Check whether your I2C driver already serialises individual calls. Even if it does, a sequence of calls that must not be split still needs your own lock.`,
        },
        {
          t: 'exercise',
          prompt: `**Exercise B.** In testing, switching the access point off makes the alarm respond up to 10 s late, and the display freezes for the same time. The controller is below. Find the design error.`,
          code: String.raw`static void controller_task(void *arg)
{
    app_msg_t m;
    for (;;) {
        xQueueReceive(s_events, &m, portMAX_DELAY);
        st = alarm_step(st, m.ev, m.temp_c10, &s_cfg);
        set_buzzer(alarm_buzzer_on(st));
        update_display(st, m.temp_c10);
        if (m.ev == EV_SAMPLE)
            http_post_reading(m.temp_c10);     /* timeout_ms = 10000 */
    }
}`,
          hints: [
            'Look for the call in the loop that can take seconds.',
            'While that call is waiting, what happens to the events arriving in `s_events`?',
            'Which requirement of the reference design does this break?',
          ],
          answer: {
            type: 'text',
            accept: ['block', 'network', 'post', 'http', 'separate task', 'synchronous'],
            nudge: 'Look for the one call whose duration depends on something outside the device.',
          },
          solution: `The controller makes a **blocking network call**.

With the access point down, \`http_post_reading\` waits for its 10 s timeout. For that whole time the controller isn't reading \`s_events\`. Button presses and samples queue up, and the alarm and the display lag behind.

The task that owns the safety behaviour must never wait on I/O it doesn't control. Move reporting to a network task that receives a copy of the latest view through a length-1 overwrite queue, as in the skeleton, and move the display out in the same way.

The requirement this breaks is that measuring and alarming continue with no network. Notice that the test that found it is exactly the one that's tempting to skip.`,
        },
        {
          t: 'exercise',
          prompt: `**Exercise C.** A device in the field starts sounding its alarm continuously at 21 °C after a firmware update. The update changed \`settings_t\` by inserting a new first field. The new firmware's load function is below. Explain the failure, and list what should have prevented it.`,
          code: String.raw`static void settings_load(settings_t *out)
{
    nvs_handle_t h;
    size_t len = sizeof *out;
    if (nvs_open("app", NVS_READONLY, &h) == ESP_OK) {
        nvs_get_blob(h, "cfg", out, &len);
        nvs_close(h);
    }
}`,
          hints: [
            'Think about the bytes in the stored blob. Which fields of the new structure do they land on now?',
            'What does the function check after the read?',
            'What does `out` contain if the read fails entirely?',
          ],
          answer: {
            type: 'text',
            accept: ['valid', 'version', 'layout', 'default', 'check', 'length'],
            nudge: 'Follow the old bytes into the new structure.',
          },
          solution: `The old blob's bytes are copied into the new structure, and the fields of that structure have moved. The old threshold lands in the new first field, the old hysteresis is read as the threshold, and so on.

That explains the symptom. A hysteresis of 10 (1.0 °C), interpreted as the alarm threshold, means "alarm above 1.0 °C". So at 21 °C the alarm sounds continuously.

Nothing is checked: not the return code, not the length, not the values. And if the read fails, \`out\` is left uninitialised.

Here's what should have prevented it:

- Load defaults first.
- Check the return value, and check that \`len\` matches.
- Run every field through a range check.
- Store a **layout version**, and migrate or reject old layouts.
- Have a test in the plan that boots new firmware on top of settings written by the old one.`,
        },
      ],
    },
  ],
  walkthrough: [
    `### How the skeleton is put together

The skeleton rests on four design choices. Each one is an application of the one-owner rule.

**Messages, not shared variables.** \`app_msg_t\` is the only way anything reaches the controller. The sensor task and the button task each build one on their own stack, and \`xQueueSend\` copies it into the queue's storage. From then on the sender and the receiver share no memory, so there's nothing to lock.

**The controller is a loop around one pure function.** It blocks in \`xQueueReceive\`, using no CPU. When a message arrives, \`alarm_step\` computes the next state from the old state, the event and the settings. The controller then updates the view and the outputs.

It makes no call that can wait on a bus, a display or a network. So its worst-case response time is the time to run a few dozen instructions, plus the time for which higher-priority tasks or interrupts hold the CPU.

**\`xQueueOverwrite\` as a mailbox.** \`s_view_ui\` and \`s_view_net\` have length 1. Overwrite replaces the stored item if one is there, and it never blocks.

The display task wakes when a view is available, takes its copy, and may spend as long as it likes drawing. Meanwhile the controller may have overwritten the mailbox several times, and the display then gets only the newest. That's exactly the behaviour you want for "show the current state".

**Settings have one writer.** \`s_cfg\` is written only by the controller task: at start-up in \`app_main\`, before the tasks exist, and later from the settings UI running in the controller. Other tasks that need a setting receive it in a message.

That's why it needs no mutex. If you let another task read it directly, you've created shared state, and you must protect it.

### What NVS does on the flash

\`nvs_open("app", …)\` finds or creates a **namespace**, which is a prefix that keeps your keys apart from those of the Wi-Fi driver and other components.

\`nvs_set_blob\` appends a new entry for the key to a log-structured page in the NVS partition. Why append and not overwrite? Flash bits can only be changed from 1 to 0 without an erase. So NVS never rewrites in place. It marks the old entry as superseded instead.

\`nvs_commit\` makes sure the entry is written out.

When a page fills, the live entries are copied to a fresh page and the old one is erased. That also spreads the erase cycles across the partition.

Here's what that means for you. Writing a setting is cheap, but writing it every second for years will wear the flash out. Save when the user changes something, not periodically.

### Where each earlier project fits

Almost every part of this device comes from a project you've already done. This table shows which, and what to bring with you:

| Part of the device | Comes from | What to carry over |
|---|---|---|
| Sensor on I2C | project 5 | address scan first; check every return code |
| Button | projects 2 and 9 | ISR gives a semaphore; debounce in the task |
| Buzzer or LED PWM | project 3 | LEDC timer and channel; transistor for the load |
| Display over I2C or SPI | projects 5 and 6 | one owner for the bus; verify with a capture |
| Wi-Fi reporting | project 8 | events and backoff; TLS with verification; no blocking in handlers |
| Task structure | project 9 | queue by value; mutex only for true shared state; stack marks; watchdog |
| A second board as remote display | project 7 | framed protocol with CRC |`,
  ],
  testing: [
    `This is the minimum test plan for the reference design. The "Covers" column names the requirement each test checks. Extend the plan until it covers every requirement of your own device.

| ID | Covers | Action | You should see |
|---|---|---|---|
| T1 | logic | \`./app_logic_test\` on the PC | \`app_logic: all checks passed\` |
| T2 | F1, F2 | Normal running; compare with a second thermometer | Display and log within the sensor's stated accuracy of the reference; updated every period |
| T3 | F3 | Warm the sensor past the threshold (hand or warm air, not a flame) | Alarm output active within the required time of the crossing sample |
| T4 | F4 | Let it cool slowly through the threshold | No chatter; alarm clears only below threshold minus hysteresis |
| T5 | F5 | Press the button during an alarm | Output off at once; display shows the silenced state; re-alarms on the next excursion |
| T6 | F6 | Unplug the sensor's SDA wire while running | Fault state within the required time; no stale reading shown; recovery when reconnected |
| T7 | F7 | Change the threshold; power-cycle | New value in use after restart |
| T8 | F7, S3 | Boot with erased flash; boot with an invalid stored value | Defaults used; a log line says so; no crash |
| T9 | F8 | Normal running with network | A report at your server each period, with plausible values |
| T10 | F9 | Switch the access point off for 10 minutes, repeat T3 and T5 during the outage | Alarm and button behave exactly as before; reporting resumes afterwards |
| T11 | S1 | Search the repository and its history for the passphrase | Not present |
| T12 | S2 | Point the report URL at a host with an untrusted certificate | Report refused; nothing received by that host |
| T13 | F10 (margins) | Run for an hour; read the stack marks and free heap at start and end | Every stack keeps a margin; free heap is not falling steadily |
| T14 | F10 | Hang one task deliberately | The task watchdog names it in the log within its timeout; with the panic option enabled the device resets and the reset reason read at start-up says so |
| T15 | bus | Capture I2C during a display update and a sensor read | Complete, non-overlapping transactions; every address acknowledged |
| T16 | S3 | Feed each input an out-of-range value: a sensor reading beyond the part's range (from the fake sensor), an over-long line on the serial settings command | Value rejected and logged; state and settings unchanged; no crash |
| T17 | S4 | From another machine, scan the device's open ports and try every endpoint with a request that would change a setting | No endpoint changes a setting without authentication (or no such endpoint exists); settings read back unchanged |
| T18 | S5 | Record the serial log from reset through a join, a report and a failed join; search it for the passphrase and any token | Not present |
| T19 | S6 | List every password, key and token the device uses and where each comes from | None is a default; none is identical on two units, or the design document says which is shared and why that is accepted |`,
    {
      t: 'callout',
      kind: 'note',
      title: 'Evidence',
      md: `For each test, keep something another person could inspect: a log extract with timestamps, a capture file, a photograph of the meter. "It worked when I tried it" is not a result.

Nothing in this course's material was itself run on hardware, so your records are the first real measurements of your design. Treat any expected value given here as a prediction to be checked.`,
    },
  ],
  troubleshooting: [
    {
      symptom: 'Each peripheral works alone but they fail together',
      cause:
        'A shared bus or a shared pin has no single owner, or two drivers are configuring the same peripheral instance.',
      fix: 'Go back to the ownership table. Capture the bus during a failure and look for interleaved transactions.',
    },
    {
      symptom: 'Board no longer boots or flashes once everything is wired',
      cause: "There's a load or a pull resistor on a strapping pin, or something is connected to GPIO6 to 11.",
      fix: 'Disconnect the peripherals one by one until it boots. Then re-check the pin budget against the list of strapping pins.',
    },
    {
      symptom: 'Resets when the buzzer sounds or Wi-Fi transmits',
      cause:
        "The supply is drooping. The load is powered through a GPIO or from a rail that can't supply the peak, and there's no bulk capacitance.",
      fix: 'Redo the power budget with peak currents. Drive the load through a transistor from the 5 V rail, and add capacitance near the load.',
    },
    {
      symptom: 'I2C scan finds nothing',
      cause:
        'The pull-ups are missing, SDA and SCL are swapped, the device has no power, or the bus configuration names the wrong pins.',
      fix: 'Measure SDA and SCL when the bus is idle. Both must sit at 3.3 V. Then capture the scan: every address should at least be clocked out.',
    },
    {
      symptom: 'Display shows garbage or half a screen',
      cause:
        'The code assumes the wrong controller or resolution, the address is wrong, or another bus user is interrupting the transfers.',
      fix: 'Confirm the controller from the module documentation, send one known pattern, and check who owns the bus.',
    },
    {
      symptom: 'Alarm flickers on and off near the threshold',
      cause: "There's no hysteresis, or the hysteresis is smaller than the sensor noise.",
      fix: 'Log the raw readings to see how large the noise is. Then set the margin above it, or filter the readings first.',
    },
    {
      symptom: 'Everything stalls for seconds when the network is down',
      cause: 'A task that also does local work is making a blocking network call.',
      fix: 'Move all network I/O to its own low-priority task, fed by an overwrite queue.',
    },
    {
      symptom: 'Settings revert to defaults after every update',
      cause: 'The settings structure changed size or layout, so the stored blob fails validation.',
      fix: 'Add a layout version and a migration path, and test updates on top of old stored settings.',
    },
    {
      symptom: 'Device works for hours, then resets or hangs',
      cause: 'The stack runs out on a rare path, the heap leaks slowly, or there is a deadlock.',
      fix: 'Log the stack marks and free heap periodically, subscribe the tasks to the watchdog, and read the reset reason at start-up.',
    },
  ],
  challenge: `Take your device from "works on the bench" to something you would leave running unattended for a month. Then hand it to someone else to attack.

- **Update path.** Add over-the-air update using ESP-IDF's OTA support with two application partitions. State what verifies an image before it is run, and what happens if power fails half-way through an update. Test both.
- **Recovery.** Read the reset reason at start-up, and count unexpected resets in NVS. Decide what the device does after three watchdog resets in a row.
- **Hardening review.** Go through the security requirements with a second person playing the attacker, with physical access to a unit you own. What can they read over the serial port, from the flash, from the network? Which ESP-IDF features (secure boot, flash encryption, NVS encryption) would change the answer, and which of those are irreversible once enabled? Do **not** enable eFuse-based features on a board you are not prepared to dedicate to that purpose. Write the plan instead.
- **Soak test.** Run for at least 24 hours with periodic access-point outages. Report the uptime, the reset count, the minimum stack margins, the heap trend, and reports sent versus expected.

There's no solution given for this one. What you hand in is the updated design document, the soak-test log, and a one-page list of what an attacker with the device in hand can still do.`,
  requirements: {
    functional: [
      "**F1.** The device measures the chosen quantity at least once per second and discards any reading outside the sensor's specified range.",
      '**F2.** The display (or serial dashboard) shows the latest reading with its unit, and the current state, no more than 2 s after the reading was taken.',
      '**F3.** When a reading is at or above the configured threshold, the alarm output becomes active within 500 ms of that reading.',
      '**F4.** The alarm clears only when a reading falls below the threshold minus the configured hysteresis.',
      '**F5.** A button press during an alarm silences the output until the condition has cleared; a later excursion alarms again.',
      '**F6.** If the sensor cannot be read, the device enters a fault state within 5 s, indicates the fault distinctly, and never presents a stale reading as current.',
      '**F7.** Threshold, hysteresis and report period are stored in NVS, survive power loss, and are replaced by defaults if missing or invalid.',
      '**F8.** While the network is available, the device reports the latest reading and state to a configured server once per report period.',
      '**F9.** Requirements F1 to F7 hold with the network unavailable for any length of time, and reporting resumes without a reset when the network returns.',
      '**F10.** A hung task is detected by a watchdog and results in a logged, diagnosable reset.',
    ],
    security: [
      '**S1.** No credential, key or token appears in the source repository or its history.',
      '**S2.** All data leaving the device over the network uses TLS with server certificate verification; a server with an untrusted certificate is refused.',
      '**S3.** Every value taken from storage, the network or the user is range-checked before use; no input can cause a write or read outside a buffer.',
      '**S4.** No setting can be changed over the network without authentication; if no authenticated channel is implemented, settings are changeable only locally.',
      '**S5.** The serial log contains no secrets, and the design document states what an attacker with physical access to the device can read and modify.',
      '**S6.** The device has no default or shared password; any per-device secret is unique to that device.',
    ],
  },
  rubric: [
    {
      criterion: 'Requirements',
      points: 10,
      evidence:
        'Your functional and security requirements are numbered and testable, and each one has a named test. Fault conditions are included.',
    },
    {
      criterion: 'Block diagram and part selection',
      points: 10,
      evidence:
        'The diagram shows every part and every interface, with voltages. You give datasheet references for supply range, interface, address and current.',
    },
    {
      criterion: 'Pin budget',
      points: 10,
      evidence:
        'The table is complete, and each pin has been checked against the strapping, flash, input-only and ADC2 restrictions. The I2C address map has no conflicts.',
    },
    {
      criterion: 'Power budget',
      points: 10,
      evidence:
        'Typical and peak currents come from datasheets, with the sections cited. You compare the totals with the regulator and USB limits, and you compare one measured value with your estimate.',
    },
    {
      criterion: 'Task architecture',
      points: 15,
      evidence:
        'You provide a task and queue diagram, an ownership table with one owner per resource, and a task table whose priorities are justified by deadlines. Stack margins are measured.',
    },
    {
      criterion: 'State machine and host tests',
      points: 15,
      evidence:
        'You provide a state diagram and a complete state/event table. The implementation is pure C. The PC tests cover every transition, the hysteresis and the fault paths, and they all pass.',
    },
    {
      criterion: 'Implementation quality',
      points: 10,
      evidence:
        "There's no blocking I/O in the controller or in event handlers. Return codes are checked. No state is shared without a stated rule. The project builds without warnings.",
    },
    {
      criterion: 'Test plan and results',
      points: 10,
      evidence:
        'The plan has been run, with evidence for each test. It includes the network-down, sensor-missing and corrupt-settings cases. Failures are recorded honestly.',
    },
    {
      criterion: 'Security',
      points: 10,
      evidence:
        'You provide a threat model. Each of S1 to S6 is either demonstrated or explicitly marked as not met, with the reason. The result of the bad-certificate test is included.',
    },
  ],
  quiz: [
    {
      kind: 'arch',
      q: 'A sensor driver task and a display driver task both use the same I2C bus. Which arrangement is sound?',
      choices: [
        {
          t: 'One mutex taken around every complete transaction, or a single bus-owner task with a queue',
          ok: true,
          why: "Both arrangements give the bus one owner at a time for the whole of a logical transaction, so transfers can't interleave.",
        },
        {
          t: 'Give the sensor task a higher priority so that its transfers always finish first',
          why: "A higher priority is exactly what lets it interrupt the display task in the middle of a transfer. Priority puts tasks in order. It doesn't make a sequence of bus operations indivisible.",
        },
        {
          t: "Nothing special: the I2C addresses already keep the two devices' traffic apart",
          why: "An address selects which device listens. It doesn't stop one task on the controller side from starting a new transaction inside another task's unfinished one.",
        },
      ],
    },
    {
      kind: 'circuit',
      q: 'On an original ESP32 that uses Wi-Fi, which pin assignment is acceptable?',
      choices: [
        {
          t: 'An analog sensor on GPIO34',
          ok: true,
          why: "GPIO34 is an ADC1 input, and Wi-Fi doesn't affect ADC1. An analog sensor needs only an input, which is all GPIO34 can be.",
        },
        {
          t: 'An analog sensor on GPIO27',
          why: "GPIO27 is on ADC2, and the Wi-Fi driver uses ADC2. Conversions there aren't available while Wi-Fi is in use.",
        },
        {
          t: 'An LED on GPIO35',
          why: 'GPIO34 to GPIO39 are input-only. The pin has no output driver, so it has nothing to light an LED with.',
        },
        {
          t: 'A push button to ground on GPIO0',
          why: 'The chip samples GPIO0 at reset to choose the boot mode. If a button holds it low during reset, the application does not start.',
        },
      ],
    },
    {
      kind: 'concept',
      q: 'The alarm threshold is 30.0 °C with 1.0 °C hysteresis and readings carry ±0.3 °C of noise. Why does the alarm not chatter when the true temperature sits at 30.0 °C?',
      choices: [
        {
          t: "Once on, it stays on until a reading falls below 29.0 °C, out of the noise's reach",
          ok: true,
          why: 'Noise of ±0.3 °C takes a 30.0 °C value no lower than 29.7 °C. With two separate trip points, the noise would have to span the whole gap between them to cause repeated transitions.',
        },
        {
          t: 'Because hysteresis averages the last few readings, which cancels the ±0.3 °C noise',
          why: 'No averaging takes place. Each reading is compared as it is. What changes is the level it is compared against, which depends on the current state.',
        },
        {
          t: 'Because the alarm is evaluated only once per minute, so brief noise is never seen',
          why: 'The alarm is evaluated on every sample. What prevents chatter is the gap between the on level and the off level.',
        },
      ],
    },
    {
      kind: 'arch',
      q: 'Why must the controller task never perform an HTTP request itself?',
      choices: [
        {
          t: 'It can block for seconds when the network is down, stalling sensor and button events',
          ok: true,
          why: "The task that owns the alarm behaviour must have a response time that doesn't depend on anything outside the device.",
        },
        {
          t: 'HTTP client functions may only be called from the main task that started Wi-Fi',
          why: 'You can call them from any task that has enough stack. The issue is what the calling task fails to do while it waits.',
        },
        {
          t: 'The HTTP code would add too much flash to the task that holds the state machine',
          why: 'The HTTP code takes up the same flash whichever task calls it. The concern here is time, and size has nothing to do with it.',
        },
      ],
    },
    {
      kind: 'security',
      q: 'Settings are loaded from NVS at start-up. Why validate them even though only your own firmware writes them?',
      choices: [
        {
          t: 'Stored data can be blank, half-written, from an older layout, or tampered with',
          ok: true,
          why: "Storage is an input like any other, and unvalidated values would drive the device's behaviour. The same few lines of validation protect against accidents and against tampering.",
        },
        {
          t: 'NVS returns random data on every read unless the values are validated first',
          why: 'NVS returns what was stored. The danger is that what was stored may not be what the current firmware expects.',
        },
        {
          t: 'Validation is needed only if NVS encryption is enabled, to detect a wrong key',
          why: "Encryption hides the contents from a reader. It doesn't make an old layout or an out-of-range value meaningful to new firmware.",
        },
      ],
    },
    {
      kind: 'concept',
      q: 'Why is the fake-sensor stage worth doing before the real sensor is connected?',
      choices: [
        {
          t: 'It proves tasks, queues and state machine with controlled input before hardware is added',
          ok: true,
          why: "When a fault appears later, you can then put it down to the hardware you just added. Integrating one unknown at a time keeps the search for any fault small. The fake can also produce cases the real sensor can't produce on demand.",
        },
        {
          t: 'Real sensors must warm up for several hours before their readings can be trusted at all',
          why: "Some sensors do need settling time, but that isn't why you use a fake. The reason is that a fake gives you control over the input and lets you isolate faults.",
        },
        {
          t: 'The ESP32 cannot run I2C and FreeRTOS tasks together until the logic has been tested',
          why: "There's no such restriction. The order is an engineering choice, made so that faults are easy to locate.",
        },
      ],
    },
  ],
};

// ───────────────────────────── section-level material ─────────────────────────────
const glossary: GlossaryTerm[] = [
  {
    term: 'SPI mode',
    def: 'One of four combinations of two settings. Clock polarity (CPOL) is the level SCLK rests at, and clock phase (CPHA) is whether data is sampled on the first or the second edge. The controller and the peripheral must use a mode in which data changes on the edge opposite to the one it is sampled on.',
  },
  {
    term: 'Chip select',
    def: 'The active-low line (CS, also written SS or nCS) that an SPI controller uses to select one peripheral. It also marks the start and the end of a transaction.',
  },
  {
    term: 'Shift register',
    def: 'A chain of flip-flops that moves each stored bit one stage along on every clock edge. A serial-in, parallel-out part such as the 74HC595 takes a serial bit stream and turns it into several output pins.',
  },
  {
    term: 'JEDEC ID',
    def: 'Three bytes (manufacturer, memory type, capacity) that an SPI NOR flash chip returns when you send it command `0x9F`. Reading the ID is a standard first test of an SPI bus, because the datasheet tells you the value to expect.',
  },
  {
    term: 'Loopback test',
    def: 'A test in which you connect a transmitter to its own receiver, so that one device can verify its configuration and its pins without needing a second device.',
  },
  {
    term: 'Framing',
    def: 'The rules that divide a stream of bytes into separate messages. A frame typically has a start marker, a length, the payload and a check value.',
  },
  {
    term: 'CRC',
    def: 'Cyclic redundancy check. You treat the message as a binary polynomial, divide it by a fixed generator polynomial, and keep the remainder. A CRC detects accidental corruption very well. It offers no protection against deliberate forgery, since it uses no secret.',
  },
  {
    term: 'Logic-level compatibility',
    def: "Whether one part's output voltages are valid inputs for another part. The output-high level must be above the receiver's VIH, the output-low level must be below its VIL, and nothing may exceed the receiver's absolute maximum input voltage.",
  },
  {
    term: 'Station mode',
    def: 'The Wi-Fi role in which a device joins an existing access point as a client. The other role is acting as an access point itself.',
  },
  {
    term: 'Event loop',
    def: 'In ESP-IDF, a queue plus a task that delivers posted events to registered handler functions, one at a time. If a handler blocks, it delays every other event on that loop.',
  },
  {
    term: 'Exponential backoff',
    def: 'Doubling the wait between retries after each failure, up to a cap. Short faults then recover quickly, and long ones cause little load.',
  },
  {
    term: 'Certificate verification',
    def: "The TLS client's check that the server's certificate chains to a trusted root, names the intended host and is backed by the matching private key. Without this check, TLS still encrypts the connection, but to whoever answers.",
  },
  {
    term: 'Kconfig',
    def: 'The configuration system used by ESP-IDF. Options are declared in `Kconfig` files. You set them with `idf.py menuconfig`, they are stored in `sdkconfig`, and your C code sees them as `CONFIG_…` macros.',
  },
  {
    term: 'Binary semaphore',
    def: "An RTOS object with two states, available or not, used to signal that an event happened. It has no owner, so an interrupt may give it. For the same reason, it isn't suitable for protecting data.",
  },
  {
    term: 'Mutex',
    def: 'An RTOS lock with an owner. You use it to make sure that only one task at a time uses a resource. FreeRTOS mutexes apply priority inheritance to the holder.',
  },
  {
    term: 'Priority inheritance',
    def: "Temporarily raising a mutex holder's priority to that of the highest-priority task waiting for the mutex. This puts a bound on how long that task can be kept waiting.",
  },
  {
    term: 'Stack high-water mark',
    def: 'The smallest amount of free stack that a task has had since it started, as recorded by the kernel. In ESP-IDF, the figure is reported in bytes.',
  },
  {
    term: 'Task watchdog',
    def: 'An ESP-IDF timer that subscribed tasks must reset periodically. If a task fails to reset it, that task is reported by name, and the chip can be made to reset.',
  },
  {
    term: 'Deadlock',
    def: 'A state in which two or more tasks each wait for a resource that another of them holds, so none of them can proceed. You prevent it by taking locks in one fixed global order.',
  },
  {
    term: 'Hysteresis',
    def: "Using one threshold for switching on and a different one for switching off, so that noise smaller than the gap between them can't cause repeated transitions.",
  },
  {
    term: 'Pin budget',
    def: "A table that assigns every signal of a design to a pin. You check it against the chip's restrictions (strapping pins, flash pins, input-only pins, peripheral conflicts) before any hardware is built.",
  },
  {
    term: 'NVS',
    def: "Non-volatile storage. This is ESP-IDF's key-value store, kept in a flash partition. It survives resets and power loss, and it is wear-levelled. Anyone who has the device can read it unless encryption is enabled.",
  },
];

const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: 'SPI peripheral gives no sign of life although the function calls return ESP_OK',
    area: 'SPI',
    causes:
      "SPI has no acknowledgement, so the driver can't tell when a device is missing or miswired. The usual causes are a wrong CS pin, a peripheral with no power, or MOSI and MISO swapped.",
    fix: "Capture CS, SCLK and MOSI at the peripheral's own pins. Then read a register with a known value, such as an ID, to prove that both directions work.",
  },
  {
    symptom: 'SPI data is shifted by one bit or correct only some of the time',
    area: 'SPI',
    causes:
      "The mode doesn't match: the controller is changing the data on the same edge the peripheral samples on. Less often, ringing on a long clock wire produces extra edges.",
    fix: 'Work out CPOL and CPHA from the timing diagram in the datasheet. Then confirm on a capture that the data is stable across every sampling edge.',
  },
  {
    symptom: 'UART link between two boards receives nothing',
    area: 'UART',
    causes:
      "TX is connected to TX, the wrong pins were passed to `uart_set_pin`, or the link has been placed on pins used by the module's flash.",
    fix: "Run a loopback test on each board alone. Then probe each RX pin and look for the other board's traffic.",
  },
  {
    symptom: 'UART link works on the bench and fails when the boards have separate supplies',
    area: 'UART',
    causes: "There's no common ground. On the bench, the shared USB power had been providing the reference.",
    fix: 'Connect ground between the boards, alongside the data wires.',
  },
  {
    symptom: 'Receiver gets out of step and misreads every following message',
    area: 'Protocols',
    causes:
      'The link carries raw bytes with no framing, or the parser has no timeout and waits for ever for the rest of a truncated frame.',
    fix: 'Frame the messages with a start marker, a length and a CRC. Abandon a partial frame after a period of silence.',
  },
  {
    symptom: 'Device never rejoins Wi-Fi after the access point restarts',
    area: 'Wi-Fi',
    causes: "The disconnected event isn't handled, the handler blocks the event loop, or a retry timer isn't re-armed.",
    fix: 'Handle `WIFI_EVENT_STA_DISCONNECTED` by scheduling `esp_wifi_connect()` with backoff from a timer. Then test it with a deliberate outage.',
  },
  {
    symptom: 'Brownout reset when Wi-Fi starts or transmits',
    area: 'Power',
    causes: "The supply or the cable can't deliver the current peaks that transmitting needs.",
    fix: 'Use a short cable and a port or supply that can deliver the current. Add bulk capacitance near the module, and check the peak current in the module datasheet.',
  },
  {
    symptom: 'HTTPS request fails until certificate checking is disabled',
    area: 'Wi-Fi',
    causes:
      "The firmware doesn't trust the server's root certificate, the host name in the URL doesn't match the certificate, or dates are being checked without a valid clock.",
    fix: 'Embed the correct root or use the certificate bundle, fix the host name, and set the time. Leave verification on.',
  },
  {
    symptom: 'Random crashes far from recently changed code',
    area: 'RTOS',
    causes:
      'A task has overflowed its stack and is overwriting neighbouring memory, or a task-level kernel call is being made from an ISR.',
    fix: 'Enable stack overflow checking, log the high-water marks, and audit your ISRs for calls without `FromISR`.',
  },
  {
    symptom: 'Task watchdog fires and names the idle task',
    area: 'RTOS',
    causes: 'A higher-priority task is running without ever blocking, so the idle task never gets the CPU.',
    fix: 'Make the task wait on a queue, a semaphore or a delay, so that it stops polling in a loop.',
  },
  {
    symptom: 'System freezes and the watchdog names two tasks',
    area: 'RTOS',
    causes: "It's a deadlock: two tasks have taken two mutexes in opposite orders.",
    fix: 'Adopt one lock order everywhere, or give each resource an owner task so that no task ever holds two locks.',
  },
  {
    symptom: 'Alarm or user interface lags whenever the network is slow',
    area: 'Architecture',
    causes: 'The task that handles local events is also doing blocking network I/O.',
    fix: 'Move the network work to its own task, and pass it copies of the data through a queue.',
  },
];

const refs: Reference[] = [
  {
    org: 'Espressif',
    title: 'ESP-IDF v6.1: SPI master driver',
    url: IDF + 'api-reference/peripherals/spi_master.rst',
    note: 'Documentation source on GitHub; the URL path was not load-tested.',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF v6.1: UART driver',
    url: IDF + 'api-reference/peripherals/uart.rst',
    note: 'Documentation source on GitHub; not load-tested.',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF v6.1: GPIO summary for the original ESP32 (strapping, input-only, flash and ADC2 pins)',
    url: IDF + 'api-reference/peripherals/gpio/esp32.inc',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF v6.1: ADC oneshot driver (ADC2 and Wi-Fi)',
    url: IDF + 'api-reference/peripherals/adc/adc_oneshot.rst',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF v6.1: Wi-Fi driver guide (events, reason codes)',
    url: IDF + 'api-guides/wifi.rst',
    note: 'Not load-tested.',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF v6.1: HTTP server',
    url: IDF + 'api-reference/protocols/esp_http_server.rst',
    note: 'Not load-tested.',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF v6.1: HTTP client',
    url: IDF + 'api-reference/protocols/esp_http_client.rst',
    note: 'Not load-tested.',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF v6.1: certificate bundle',
    url: IDF + 'api-reference/protocols/esp_crt_bundle.rst',
    note: 'Not load-tested.',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF v6.1: FreeRTOS in ESP-IDF (stack sizes in bytes, dual-core behaviour)',
    url: IDF + 'api-reference/system/freertos_idf.rst',
    note: 'Not load-tested.',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF v6.1: watchdogs',
    url: IDF + 'api-reference/system/wdts.rst',
    note: 'Not load-tested.',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF v6.1: non-volatile storage',
    url: IDF + 'api-reference/storage/nvs_flash.rst',
    note: 'Not load-tested.',
  },
  {
    org: 'FreeRTOS',
    title: 'FreeRTOS kernel source (queue.c, tasks.c, semphr.h)',
    url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel',
  },
  {
    org: 'Texas Instruments',
    title: 'SN74HC595 datasheet (pinout, timing diagram, current limits)',
    url: 'https://www.ti.com/lit/ds/symlink/sn74hc595.pdf',
    note: 'Not load-tested. Use the datasheet from the manufacturer of the part you actually have.',
  },
  { org: 'sigrok', title: 'PulseView logic analyser software', url: 'https://github.com/sigrokproject/pulseview' },
];

export default {
  skills,
  lessons: [],
  labs: [p6, p7, p8, p9, p10],
  glossary,
  troubleshooting,
  refs,
} satisfies SectionPart;
