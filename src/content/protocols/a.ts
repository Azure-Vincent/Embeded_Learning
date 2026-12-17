// Protocols, part A: serial basics, UART, baud rates and clocks, I2C.

// ---- small helpers that draw digital waveforms as inline SVG ----
import type { Lesson } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';

const CELL = 44;
function trace(levels: number[], yHigh: number, yLow: number, x0 = 70, cell = CELL) {
  let d = `M${x0} ${levels[0] ? yHigh : yLow}`;
  levels.forEach((v, i) => {
    const y = v ? yHigh : yLow;
    d += ` L${x0 + i * cell} ${y} L${x0 + (i + 1) * cell} ${y}`;
  });
  return d;
}
const txt = (x: number, y: number, s: string | number, extra = '') =>
  `<text x="${x}" y="${y}" font-size="12" fill="currentColor" text-anchor="middle" ${extra}>${s}</text>`;

// 'A' = 0x41 = 0100 0001, sent LSB first: 1 0 0 0 0 0 1 0
const uartLevels = [1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 1];
const uartNames = ['idle', 'start', 'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'stop', 'idle'];
const uartFrameSvg = `<svg viewBox="0 0 640 150" role="img" aria-label="UART frame for the byte 0x41">
  <path d="${trace(uartLevels, 40, 90)}" fill="none" stroke="var(--sig1)" stroke-width="2.5"/>
  ${uartNames.map((n, i) => txt(70 + i * CELL + CELL / 2, 112, n)).join('')}
  ${uartLevels.map((v, i) => txt(70 + i * CELL + CELL / 2, 30, v)).join('')}
  ${uartNames.map((n, i) => (i >= 1 && i <= 10 ? `<line x1="${70 + i * CELL + CELL / 2}" y1="46" x2="${70 + i * CELL + CELL / 2}" y2="96" stroke="var(--sig3)" stroke-dasharray="3 3"/>` : '')).join('')}
  ${txt(34, 44, '3.3 V')}${txt(34, 94, '0 V')}
  ${txt(320, 138, 'dashed lines: where the receiver samples (middle of each bit)')}
</svg>`;

// I2C: start, a few clocked bits, stop
const i2cSvg = `<svg viewBox="0 0 640 170" role="img" aria-label="I2C start condition, data bits and stop condition">
  ${txt(30, 49, 'SDA')}${txt(30, 119, 'SCL')}
  <path d="M60 35 L110 35 L110 65 L170 65 L170 35 L250 35 L250 65 L530 65 L530 35 L600 35" fill="none" stroke="var(--sig2)" stroke-width="2.5"/>
  <path d="M60 105 L140 105 L140 135 L190 135 L190 105 L230 105 L230 135 L270 135 L270 105 L310 105 L310 135 L350 135 L350 105 L390 105 L390 135 L490 135 L490 105 L600 105" fill="none" stroke="var(--sig1)" stroke-width="2.5"/>
  <rect x="96" y="22" width="52" height="124" fill="none" stroke="var(--sig3)" stroke-dasharray="4 3"/>
  <rect x="504" y="22" width="52" height="124" fill="none" stroke="var(--sig3)" stroke-dasharray="4 3"/>
  ${txt(122, 162, 'START')}${txt(530, 162, 'STOP')}
  ${txt(210, 162, 'bit = 1')}${txt(290, 162, 'bit = 0')}${txt(370, 162, 'bit = 0')}
  ${txt(320, 14, 'SDA may change only while SCL is low; it is read while SCL is high')}
</svg>`;

const lessons: Lesson[] = [
  // ------------------------------------------------------------------ 1
  {
    id: 'proto-basics',
    title: 'Signals on a wire: serial communication basics',
    minutes: 42,
    summary:
      'The four things every link has to settle: parallel or serial, clocked or not, who may drive the line, and what the line does when nobody is talking.',
    skills: ['proto-line-states'],
    blocks: [
      `## What a serial link has to define
Suppose you want to move an 8-bit value from one board to another. The most direct way is to give each bit its own wire: eight wires, plus a ninth that marks the value as valid. That's a **parallel** link.

It works on a breadboard for a sensor board 30 cm away, but it doesn't scale. With four such sensors the cable becomes a 40-way ribbon, and at higher speeds the bits stop arriving at the same instant.

**Serial communication** is the other way to do it: you move the data between chips and boards one bit at a time over a small number of wires. Every bus in this section is serial.

Each protocol you'll meet here is an answer to the same four questions:

1. **How many wires carry the data?** (parallel or serial)
2. **How does the receiver know *when* to look at the wire?** (a shared clock, or an agreement about timing)
3. **Who is allowed to drive a wire, and when?** (direction, duplex, output type)
4. **What does the wire do when nobody is talking?** (the idle state)

If you can answer those four for a bus you've never seen, you can read its waveform. The rest of this lesson takes them one at a time.

## Why links between boards went serial
A **parallel** link sends several bits at the same time on several wires. A **serial** link sends them one after another on one wire.

Parallel sounds faster, and inside a chip it is. Between boards it has three costs:

- It uses pins, and pins are the scarcest thing on a small microcontroller.
- It uses copper and connector positions.
- The bits don't travel identically. Each wire has a slightly different length and capacitance, so the bits arrive at slightly different times. That difference in arrival time is called [[Skew]].

The third cost is the one that limits speed. The receiver has to wait until the slowest bit has settled before it can read the value, and the faster you go, the larger that wait is compared with the time you have per value.

A serial link has one data signal, so there's nothing for it to be skewed against. That's why almost every link that leaves a chip today (USB, Ethernet, SATA, CAN, and everything in this section) is serial, even the very fast ones.

## How the receiver knows when to sample
A wire carries a voltage that changes over time. To turn that voltage into bits, the receiver has to read it at the right instants, which is called **sampling**. So how do the two ends agree on those instants? There are two ways.

**Synchronous** means the sender provides a second wire, the **clock**. Each clock edge says "sample now". SPI and I2C work like this. The two ends don't need accurate oscillators, because the receiver never measures time. It follows the edges, however far apart they are, so the sender can even pause in the middle of a byte.

**Asynchronous** means there's no clock wire. Both ends agree in advance on how long a bit lasts (the [[Baud rate]]). The receiver then uses its own oscillator to time the samples, and re-aligns at the start of every byte. UART works like this. You save a wire, but now both oscillators must be accurate, and nothing on the wire tells you the speed.

There's also a middle path. Some buses hide the clock inside the data (CAN, USB): the receiver recovers the timing from the data edges themselves, and the protocol guarantees that edges happen often enough. You'll meet that guarantee in the CAN lesson as [[Bit stuffing]].

## Which way the data flows: simplex, half duplex, full duplex
The third question is about direction, and there are three possibilities:

- **Simplex**: data flows one way only, ever. An example is a sensor that only streams readings.
- **Half duplex**: both directions, but one at a time, usually sharing the same wire. I2C, CAN and RS-485 on two wires work this way. Somebody has to decide whose turn it is.
- **Full duplex**: both directions at the same time, on separate wires. UART (TX and RX) and SPI (MOSI and MISO) work this way.

Half duplex saves wires, and what you pay for it is a rule about turns. Much of what makes a bus protocol complicated is that rule.`,
      {
        t: 'figure',
        caption:
          'Illustrative timing, not to scale: on a synchronous link (top) the receiver samples at each rising clock edge, so a pause in the clock loses nothing; on an asynchronous link (bottom) the receiver times its samples from the start edge with its own clock.',
        svg: `<svg viewBox="0 0 640 230" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Synchronous and asynchronous sampling compared">
  <text x="90" y="20" fill="currentColor" font-weight="bold">Synchronous</text>
  <text x="80" y="60" fill="currentColor" text-anchor="end">CLK</text>
  <text x="80" y="115" fill="currentColor" text-anchor="end">DATA</text>
  <path d="M90 70 L120 70 L120 40 L150 40 L150 70 L180 70 L180 40 L210 40 L210 70 L240 70 L240 40 L270 40 L270 70 L390 70 L390 40 L420 40 L420 70 L450 70" fill="none" stroke="var(--sig1)" stroke-width="2.5"/>
  <path d="M90 95 L165 95 L165 125 L225 125 L225 95 L330 95 L330 125 L435 125 L435 95 L450 95" fill="none" stroke="var(--sig2)" stroke-width="2.5"/>
  <path d="M120 34 L120 130 M180 34 L180 130 M240 34 L240 130 M390 34 L390 130" stroke="var(--sig3)" stroke-dasharray="3 3"/>
  <text x="330" y="62" fill="var(--muted)" font-size="13" text-anchor="middle">paused</text>
  <text x="470" y="60" fill="currentColor" font-size="13">Receiver samples on</text>
  <text x="470" y="78" fill="currentColor" font-size="13">each rising edge;</text>
  <text x="470" y="96" fill="currentColor" font-size="13">a pause costs nothing</text>
  <text x="90" y="152" fill="currentColor" font-weight="bold">Asynchronous</text>
  <text x="80" y="190" fill="currentColor" text-anchor="end">DATA</text>
  <path d="M90 170 L120 170 L120 200 L180 200 L180 170 L240 170 L240 200 L300 200 L300 170 L360 170 L360 200 L420 200 L420 170 L450 170" fill="none" stroke="var(--sig2)" stroke-width="2.5"/>
  <path d="M150 164 L150 206 M210 164 L210 206 M270 164 L270 206 M330 164 L330 206 M390 164 L390 206" stroke="var(--sig3)" stroke-dasharray="3 3"/>
  <text x="150" y="223" fill="var(--muted)" font-size="13" text-anchor="middle">start</text>
  <text x="470" y="180" fill="currentColor" font-size="13">Receiver times samples</text>
  <text x="470" y="198" fill="currentColor" font-size="13">from the start edge</text>
  <text x="470" y="216" fill="currentColor" font-size="13">with its own clock</text>
</svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'Two boards must exchange data in both directions at the same moment, and you want as few signal wires as possible (ground aside). Which arrangement does that?',
            kind: 'concept',
            choices: [
              {
                t: 'Two data wires, one per direction',
                ok: true,
                why: 'Full duplex needs a separate path for each direction, so that both can carry bits at once. Two wires is the minimum for that, and it is what UART uses with TX and RX.',
              },
              {
                t: 'One shared data wire that both boards drive in turn',
                why: 'Taking turns on one wire is half duplex. It carries both directions, but only one at a time, and it also needs a rule about whose turn it is.',
              },
              {
                t: 'One data wire plus a clock wire driven by one board',
                why: 'A clock wire tells the receiver when to sample. It is not a second data path, so the single data wire can still carry only one direction at a time.',
              },
            ],
          },
        ],
      },
      {
        t: 'ascii',
        caption: 'The four questions, answered for the buses in this section',
        text: `Bus      data wires        clock           direction       outputs        idle state
-------  ----------------  --------------  --------------  -------------  ---------------------
UART     TX, RX            none (baud)     full duplex     push-pull      high
I2C      SDA               SCL (shared)    half duplex     open-drain     SDA high, SCL high
SPI      MOSI, MISO (+CS)  SCLK            full duplex     push-pull      CS high; SCLK per mode
CAN      CAN_H / CAN_L     in the data     half duplex     "dominant 0"   recessive (logic 1)
USB FS   D+ / D-           in the data     half duplex     differential   J state (D+ high)`,
      },
      `## Who drives the line: push-pull and open-drain
The table's "outputs" column needs explaining, because it decides whether several devices can share one wire.

A **push-pull** output has two transistors. One connects the pin to the supply (it drives the line high), and the other connects it to ground (it drives the line low). It produces sharp edges in both directions, and it's what a GPIO does by default.

Now put two push-pull outputs on the same wire. If one drives high while the other drives low, there's a low-resistance path from 3.3 V through two transistors to ground. The line sits at some undefined voltage in between, a large current flows, and something gets hot. This is **bus contention**. Push-pull is safe only when the protocol guarantees a single driver per wire.

An **open-drain** output has only the low-side transistor. It can pull the line to ground or let go, and it can never drive high. So where does the high level come from? From a resistor to the supply, the [[Pull-up resistor]], which makes the line high when everybody lets go.

Any number of open-drain outputs can share a wire safely: if anyone pulls low, the line is low. The line is high only when the first device and the second and every other one has released it. In other words the wire computes a logical AND of everyone's intent, which is why this arrangement is called **wired-AND**.

Open-drain buys you two things: a shared wire with no risk of contention, and a free way to detect that someone else is talking (you let go, but the line stays low). What it costs you is speed. The rising edge isn't driven by a transistor. It's the pull-up resistor charging the wire's capacitance, which gives an RC curve. I2C's speed limits come directly from that curve.

On an ESP32 you choose the output type per pin (in ESP-IDF, \`GPIO_MODE_OUTPUT\` or \`GPIO_MODE_OUTPUT_OD\`). The chip has internal pull-ups, but they're weak (45 kΩ typical on the original ESP32: datasheet v5.3, Table 5-3), and for a bus you normally fit external resistors.`,
      {
        t: 'figure',
        caption:
          'A wired-AND line: one pull-up and three open-drain outputs. A has switched on and pulls the line low; B and C have let go and play no part. Current flows only from 3.3 V through R_p and A to ground.',
        svg: `<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Three open-drain outputs sharing one line with a pull-up resistor">
  <text x="72" y="35" fill="currentColor" text-anchor="end">3.3 V</text>
  <line x1="80" y1="30" x2="140" y2="30" stroke="currentColor" stroke-width="2"/>
  <path d="M110 30 L110 45 L100 50 L120 58 L100 66 L120 74 L100 82 L110 86 L110 100" fill="none" stroke="currentColor" stroke-width="2"/>
  <text x="128" y="72" fill="currentColor">R_p</text>
  <line x1="110" y1="100" x2="600" y2="100" stroke="var(--sig2)" stroke-width="3"/>
  <text x="600" y="90" fill="var(--muted)" font-size="13" text-anchor="end">shared line</text>
  <text x="620" y="38" fill="currentColor" text-anchor="end">Any output switched on: line low</text>
  <text x="620" y="60" fill="currentColor" text-anchor="end">All released: R_p pulls it high</text>
  <path d="M220 100 L220 140 M360 100 L360 140 M500 100 L500 140" stroke="currentColor" stroke-width="2"/>
  <rect x="170" y="140" width="100" height="60" fill="var(--surface)" stroke="currentColor"/>
  <rect x="310" y="140" width="100" height="60" fill="var(--surface)" stroke="currentColor"/>
  <rect x="450" y="140" width="100" height="60" fill="var(--surface)" stroke="currentColor"/>
  <path d="M220 140 L220 212" stroke="var(--warn)" stroke-width="2.5"/>
  <path d="M360 140 L360 155 L375 177 M360 185 L360 212 M500 140 L500 155 L515 177 M500 185 L500 212" fill="none" stroke="currentColor" stroke-width="2"/>
  <path d="M208 212 L232 212 M213 217 L227 217 M217 222 L223 222 M348 212 L372 212 M353 217 L367 217 M357 222 L363 222 M488 212 L512 212 M493 217 L507 217 M497 222 L503 222" stroke="currentColor" stroke-width="2"/>
  <text x="232" y="176" fill="currentColor" font-size="13">on</text>
  <text x="380" y="166" fill="currentColor" font-size="13">off</text>
  <text x="520" y="166" fill="currentColor" font-size="13">off</text>
  <text x="220" y="246" fill="currentColor" font-size="13" text-anchor="middle">A pulls low</text>
  <text x="360" y="246" fill="currentColor" font-size="13" text-anchor="middle">B released</text>
  <text x="500" y="246" fill="currentColor" font-size="13" text-anchor="middle">C released</text>
</svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: "To get faster rising edges, you change an open-drain line's pull-up from 4.7 kΩ to 1 kΩ, with a 3.3 V supply. What happens to the current a device sinks while it holds the line low?",
            kind: 'circuit',
            choices: [
              {
                t: 'It rises from about 0.7 mA to about 3.3 mA',
                ok: true,
                why: 'With the line low, nearly the whole supply sits across the resistor, so the current is 3.3 V / 4.7 kΩ ≈ 0.70 mA before and 3.3 V / 1 kΩ = 3.3 mA after. Faster edges are paid for with more current in whichever device pulls low.',
              },
              {
                t: 'It stays the same, because the supply voltage is unchanged',
                why: 'The voltage across the resistor is indeed the same. The current through a resistor is that voltage divided by its resistance, though, so a smaller resistor passes more.',
              },
              {
                t: 'It falls, because a smaller resistor drops less voltage',
                why: 'While the line is held low the resistor still has nearly the full supply across it. What the smaller value changes is how much current that voltage pushes through it.',
              },
              {
                t: 'None flows either way: open-drain outputs carry no current',
                why: 'An open-drain output cannot source current, but it does sink it while it pulls low. That current is how the line gets down to 0 V.',
              },
            ],
          },
        ],
      },
      {
        t: 'predict',
        q: 'Two push-pull GPIOs on different boards are wired together by mistake. Board A drives the wire high (3.3 V); board B drives it low. What does a voltmeter on the wire show?',
        choices: [
          {
            t: 'A voltage between 0 V and 3.3 V, with a large current through both pins',
            ok: true,
            why: 'Each output is a transistor with some on-resistance, so the two of them form a voltage divider straight across the supply. Where the reading lands depends on which transistor is stronger, and the current can damage either pin.',
          },
          {
            t: '3.3 V, because a driven high level overrides a driven low one',
            why: 'Nothing gives a high level priority. Each side is a low-resistance switch to its own rail, and neither can cleanly overpower the other.',
          },
          {
            t: '0 V, because low always wins when two outputs share a wire',
            why: 'Low wins on an open-drain bus, where nobody actively drives high. Here one output is actively sourcing current from the 3.3 V rail, so the low side has something to fight.',
          },
          {
            t: 'It alternates between 0 V and 3.3 V as the two outputs take turns winning',
            why: "Both outputs are static, so there's nothing to make the line switch back and forth. What you get is one steady level, and it's an invalid one.",
          },
        ],
        reveal:
          "The line settles at an in-between voltage set by the two transistors' on-resistances, and those resistances are the only thing limiting the current. A logic input looking at that wire may read 0 or 1. This is why UART is strictly point-to-point (one TX per wire), and why shared wires such as I2C use open-drain.",
      },
      {
        t: 'widget',
        name: 'gpio-electrical',
        caption:
          'Try it yourself: switch the pin between push-pull and open-drain. Then, in open-drain mode, remove the pull-up and watch what "high" becomes.',
      },
      {
        t: 'worked',
        title: 'Limiting the current when two outputs might fight',
        problem:
          "During bring-up you join two boards with a wire that both might drive as push-pull outputs, because the firmware on one of them is not yet trusted. For this example only, assume each output transistor has an on-resistance of about 25 Ω (your chip's datasheet gives the real figure, often as an output current at a stated voltage drop). The supply is 3.3 V. How much current flows if the two outputs fight, and how much if you fit a 330 Ω resistor in series with one of the pins?",
        steps: [
          {
            ask: 'When A drives high and B drives low, what path does the current take?',
            md: "From A's 3.3 V rail through A's high-side transistor, along the wire, and through B's low-side transistor to ground. That's two on-resistances in series: 25 Ω + 25 Ω = 50 Ω.",
          },
          {
            ask: 'How much current is that?',
            md: "I = 3.3 V / 50 Ω = **66 mA**. Compare it with the output current limits in the absolute maximum ratings table of each chip's datasheet. Treat a fight like this as one that can damage a pin.",
          },
          {
            ask: 'What changes with 330 Ω in series?',
            md: 'The resistor adds to the path: 50 Ω + 330 Ω = 380 Ω, so I = 3.3 V / 380 Ω ≈ **8.7 mA**, less than a seventh of the unprotected current.',
          },
          {
            ask: 'What does the resistor cost when the link works normally?',
            md: 'With only one side driving, the receiving input draws almost no current, so the resistor drops almost no voltage and the logic level arrives intact. It does slow the edges a little, because it forms an RC with the wire and input capacitance. That suits slow links and bring-up wiring; on a fast link, check the edges on a scope.',
          },
        ],
        takeaway:
          'The current in a fight is the supply voltage divided by everything in the path. A series resistor of a few hundred ohms turns a possibly damaging fight into a modest current, which makes it a cheap safeguard while the wiring and firmware are unproven. The real ratings come from the datasheet, not from the 25 Ω assumed here.',
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Connecting two boards for the first time',
        md: "A wiring mistake between two boards can put two outputs on one wire, or put a pin at a voltage it isn't rated for. Before you join a signal wire:\n\n- Connect the grounds first, with both boards unpowered.\n- Power each board on its own and measure every pin you plan to join against ground. An output shows a steady driven level. Compare it with the other board's supply and with the input ratings in its datasheet.\n- Set each pin's mode (input, push-pull or open-drain) in firmware before you connect it, so a pin never drives a wire that another output is already driving.\n- Join one direction at a time and confirm it works before you add the next wire.\n- While the set-up is unproven, a few hundred ohms in series with each signal limits the current if two outputs do end up fighting.",
      },
      `## What a quiet line looks like: idle states
The fourth question was what the wire does when nobody is talking. Every bus defines this, and the answer is called its **idle state**.

It matters for two reasons. The idle state is how a receiver recognises that a transmission has *started*: the line leaves idle. It's also the first thing to check with a multimeter when a link is dead.

Idle is nearly always **high**, for two practical reasons. A wire that has fallen off, or a device that has lost power, usually reads low, so idle-high makes "broken" look different from "quiet". And on open-drain buses, high is the only state that costs no current.

So before you connect a logic analyser, measure each line with a multimeter while the bus is quiet. UART TX at 0 V, or SDA at 1.2 V, shows you a wiring or power fault before a single bit has been decoded.`,
      {
        t: 'callout',
        kind: 'mistake',
        title: 'The signal wire is only half of the circuit',
        md: "A voltage is a difference between two points, so a receiver has to measure its input pin against something. That something is **its own ground**.\n\nIf two boards share a signal wire but not a ground wire, the receiver is comparing against a reference the sender doesn't share, and it reads noise. Every single-ended link in this section needs a ground connection between the two boards, in addition to the signal wires.\n\nTwo boards powered from the same laptop sometimes work by accident through the USB shields. Do not rely on it.",
      },
      {
        t: 'check',
        questions: [
          {
            q: "Two boards are joined by a UART and the link is quiet. With a multimeter you read 0 V on the sender's TX line, measured against the shared ground. What does that reading tell you before you decode anything?",
            kind: 'circuit',
            choices: [
              {
                t: 'TX is not idling: check power, reset and wiring',
                ok: true,
                why: 'A UART line idles high, so a quiet, healthy TX reads close to the supply voltage. A steady 0 V is what an unpowered sender, a sender held in reset, or a broken or shorted wire produces.',
              },
              {
                t: 'The link is healthy and idle, since nothing is being sent',
                why: 'A quiet line is not a low line. UART defines its idle state as high, precisely so that a dead sender looks different from a silent one.',
              },
              {
                t: 'The sender is mid-byte, so measure again once the byte ends',
                why: 'A byte lasts microseconds to milliseconds, and a multimeter averages over much longer than that. A steady 0 V over several seconds is not a byte in progress.',
              },
            ],
          },
        ],
      },
      `## Bit-banging: doing the peripheral's job in software
A hardware UART, I2C or SPI peripheral is a shift register plus a small state machine that moves bits on and off the pins for you. Nothing stops you doing the same job in software, toggling GPIOs from your own code. That's called **bit-banging**.

Here's a transmitter for a made-up synchronous link with one data wire and one clock wire, sending the most significant bit first:`,
      {
        t: 'code',
        lang: 'c',
        status: 'pseudo',
        caption:
          'Bit-banged synchronous transmit (illustrative: gpio_write and delay_us stand for whatever calls your platform provides)',
        code: String.raw`void shift_out(uint8_t value)
{
    for (int i = 7; i >= 0; i--) {          /* MSB first */
        gpio_write(PIN_DATA, (value >> i) & 1);
        delay_us(2);                        /* data set-up time before the edge */
        gpio_write(PIN_CLK, 1);             /* rising edge: receiver samples here */
        delay_us(2);
        gpio_write(PIN_CLK, 0);
    }
}`,
        explain: [
          {
            lines: '3',
            md: 'The loop index picks which bit goes out. Counting down from 7 sends the most significant bit first. Counting up from 0 would send the least significant bit first. Either order works as long as both ends agree on it.',
          },
          {
            lines: '4-5',
            md: "The data pin is set **before** the clock edge and then held still for a moment. That's because the receiver's input needs the level to be stable for a minimum time before it samples. That minimum is called its **set-up time**.",
          },
          {
            lines: '6-8',
            md: "These three lines are one full clock period. With two 2 µs delays the period is at least 4 µs, so the clock can't be faster than 250 kHz. In practice it's slower, because the GPIO writes and the loop take time too.",
          },
        ],
      },
      `How well does this work in practice? It depends on whether the protocol has a clock, which takes us back to the second of the four questions.

Bit-banging a **synchronous** protocol as the clock owner is robust. If an interrupt delays your loop by 50 µs, one clock period is stretched and nothing is lost, because the receiver only acts on edges.

Bit-banging an **asynchronous** protocol is fragile. A UART bit at 115200 baud lasts 8.68 µs, and the receiver judges it against a stopwatch. One interrupt in the middle of a byte moves every later edge, and the byte is corrupted.

It also costs CPU time: the processor does nothing else while it counts microseconds. This is the reason hardware peripherals exist. They keep exact timing while the CPU does other work.

So use bit-banging when the protocol is slow or you own the clock, when you've run out of hardware peripherals, or when you need a strange protocol no peripheral speaks. Use the hardware peripheral for everything else.`,
      {
        t: 'exercise',
        prompt:
          'The `shift_out` loop above takes about 5 µs per bit in total once the GPIO calls are included. Ignoring any gaps between bytes, how many milliseconds does it take to send 1024 bytes?',
        hints: [
          'Start by counting bits. How many bits is 1024 bytes on a link that has no start or stop bits?',
          "That's 1024 × 8 = 8192 bits, and each one takes 5 µs.",
          '8192 × 5 µs = 40 960 µs. All that is left is to convert that to milliseconds.',
        ],
        solution:
          'First count the bits: 1024 bytes × 8 bits = 8192 bits. Each takes 5 µs, so 8192 × 5 µs = 40 960 µs ≈ **41 ms**. For all of that time the CPU can do nothing else. For comparison, a hardware SPI peripheral at 10 MHz moves the same data in 0.82 ms without occupying the CPU.',
        answer: { type: 'number', value: 40.96, tol: 0.5, unit: 'ms' },
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Choosing a link type',
        md: `Here's how the four questions turn into a choice of bus:

- **Two devices, both directions, long-ish cable, simple wiring** → asynchronous (UART). There's no clock wire to radiate or skew. What it costs you is accurate oscillators.
- **Many slow chips on one board, few pins** → a shared open-drain bus with addresses (I2C).
- **One fast chip, short traces** → a clocked push-pull bus (SPI). It's the fastest and uses the most pins.
- **Many nodes over metres of cable in electrical noise** → differential signalling with built-in arbitration (CAN), or a differential physical layer under a UART (RS-485).

The rest of this section is those four choices in detail.`,
      },
      `## A harder case: choosing a link for a display cable
Let's apply all of this to one decision. A main board and a display board are joined by a 6-wire, 50 cm cable. Two wires are power and ground. The display needs about 20 kB/s of data from the main board, and it must send back touch coordinates at about 200 B/s.

Before reading on, decide which wires you'd allocate, and to what kind of link. There's more than one defensible answer, so let's weigh the three candidates:

- **A UART pair** uses two wires, is full duplex, and tolerates 50 cm easily at 250 kbaud (25 kB/s).
- **An SPI link** would be far faster than needed. It uses all four remaining wires, and its fast clock edges are harder to keep clean over a cable.
- **I2C at 400 kHz** carries about 40 kB/s and uses two wires, but 50 cm of cable adds capacitance, and that slows its rising edges.

The engineering answer is the UART, with two wires spare.`,
    ],
    quiz: [
      {
        q: 'Why can a synchronous link work when the two devices have inaccurate oscillators?',
        kind: 'concept',
        choices: [
          {
            t: "The receiver samples on the clock wire's edges and never measures time itself",
            ok: true,
            why: "The clock signal carries the timing, so the receiver doesn't need a sense of time of its own. It reacts to edges, however far apart they are.",
          },
          {
            t: 'Synchronous links run slowly enough that small timing errors between the two ends do not matter',
            why: "Synchronous buses are usually the faster ones, so low speed can't be the reason. Their tolerance comes from how the sampling instants are communicated.",
          },
          {
            t: 'Both devices lock their oscillators together at the start of each transfer and stay matched',
            why: 'No locking takes place. One device supplies the timing as a signal and the other follows it, so the two oscillators never need to match.',
          },
        ],
      },
      {
        q: 'Three devices have open-drain outputs on one wire with a single pull-up to 3.3 V. Device A pulls low; B and C release the line. What is the level, and how much current flows?',
        kind: 'circuit',
        choices: [
          {
            t: 'Low; only the current through the pull-up resistor flows, into A',
            ok: true,
            why: "A released output is high impedance, so B and C take no part. The only path for current is supply → pull-up → A's transistor → ground, and the resistor limits it.",
          },
          {
            t: 'Undefined; two devices want high and one wants low, so the line settles in between',
            why: "Releasing the line isn't the same as driving it high. B and C contribute nothing, so there's no conflict for the line to settle.",
          },
          {
            t: 'Low; a damaging short-circuit current flows between A and the two others',
            why: 'For a short you need someone actively driving high through a transistor. Here the only source of "high" is a resistor, and a resistor limits the current.',
          },
          {
            t: 'High; two of the three devices agree, and the majority level wins',
            why: "A wired bus doesn't count votes. One device pulling low is enough to make the line low, whatever the others do.",
          },
        ],
      },
      {
        q: 'A UART link between two boards prints garbage. Each board works alone with a USB adapter. The boards are joined by TX→RX and RX→TX only and powered from separate batteries. What is the first thing to fix?',
        kind: 'circuit',
        choices: [
          {
            t: 'Add a ground wire between the boards',
            ok: true,
            why: 'The receiver measures the signal against its own ground. With separate supplies and no ground connection, it has no reference in common with the sender for the signal voltage.',
          },
          {
            t: 'Lower the baud rate until the text is readable',
            why: "A lower rate helps when the timing is marginal or the edges are slow. It can't fix a signal whose voltage reference is missing.",
          },
          {
            t: 'Add pull-up resistors on TX and RX at both boards',
            why: "UART outputs are push-pull, so they already drive both levels. Pull-ups wouldn't supply the return path that's missing.",
          },
        ],
      },
      {
        q: 'Which statement about bit-banging is correct?',
        kind: 'code',
        choices: [
          {
            t: 'An interrupt mid-byte corrupts a bit-banged UART byte but not a link you clock yourself',
            ok: true,
            why: 'When you own the clock, a stretched period only delays the edge, and the receiver waits for it. An asynchronous receiver is timing bits against its own oscillator, so after the delay it samples the wrong ones.',
          },
          {
            t: 'It is always slower than a hardware peripheral but otherwise behaves identically on the wire',
            why: 'Speed is one difference, but the wire behaviour differs too. The more important differences are timing jitter from interrupts and the CPU time spent doing nothing but waiting.',
          },
          {
            t: 'It cannot be used for open-drain buses, because a GPIO always drives both levels',
            why: "A GPIO doesn't have to drive both levels. An open-drain GPIO mode, or switching a pin between output-low and input, bit-bangs I2C perfectly well.",
          },
        ],
      },
      {
        q: 'You measure a quiet bus with a multimeter: SDA reads 3.3 V, SCL reads 0.0 V. What does this tell you?',
        kind: 'circuit',
        choices: [
          {
            t: 'SCL is held low or has no pull-up: the bus is not idle',
            ok: true,
            why: 'Both I2C lines idle high. A steady low on one of them means a missing pull-up, a short to ground, or a device holding the line.',
          },
          {
            t: 'The bus is idle and healthy: only the data line has to rest high',
            why: 'On an idle open-drain bus every line is pulled up, the clock included. One line at ground is a fault, and you can find it before you use any other tool.',
          },
          {
            t: 'A transfer is in progress and the meter caught the clock low',
            why: "During a transfer the clock toggles, and a multimeter is far too slow to catch one phase of it. You'd see an average somewhere between the rails, not a solid 0 V.",
          },
        ],
      },
      {
        q: 'Why did board-to-board links move from parallel to serial as speeds increased?',
        kind: 'concept',
        choices: [
          {
            t: 'Bits on separate wires arrive at slightly different times, which limits the rate',
            ok: true,
            why: 'The shorter the bit time, the more the skew between wires matters. A single data signal has nothing to be skewed against.',
          },
          {
            t: 'A serial link carries more bits per clock edge than a parallel one of the same speed',
            why: 'A serial link carries one bit per edge, which is fewer than a parallel bus carries. Its advantage is that it allows much shorter bit times.',
          },
          {
            t: 'Parallel links cannot be made bidirectional, and modern buses need both directions',
            why: "Bidirectional parallel buses exist, for example memory data buses. Direction wasn't the limitation.",
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ 2
  {
    id: 'proto-uart',
    title: 'UART in depth',
    minutes: 60,
    summary:
      'We go through the UART frame on the wire bit by bit, see how the receiver finds the middle of each bit, and compare the three electrical standards that carry it.',
    skills: ['proto-uart-decode', 'proto-uart-wire'],
    blocks: [
      `## What a UART is
In the last lesson, the asynchronous link was the one with no clock wire, where both ends agree on the bit duration in advance. The hardware that does this is the **UART** (universal asynchronous receiver/transmitter). When people say "serial port" in everyday speech, they mean a UART.

A UART sends and receives bytes on one wire per direction, with no clock wire and no "data valid" wire. Inside, it's a shift register, a baud-rate timer and a small state machine.

Think about what the missing clock means for the receiver. Take a GPS module wired to an ESP32 with two wires. It sends text once a second, and between bytes its line sits at 3.3 V. The ESP32 has only that one signal to work from. So the format of the signal itself has to tell the receiver where a byte starts, where each bit is, and where the byte ends.

## How one byte is wrapped: the frame
A UART sends one byte at a time, and wraps each one in a **frame**: the byte plus the extra bits that mark its start and end. Here's what one looks like on the wire.`,
      {
        t: 'figure',
        svg: uartFrameSvg,
        caption:
          'The byte 0x41 (ASCII "A") in 8N1 format. In binary that\'s 0100 0001. It\'s sent least significant bit first, so the data bits appear on the wire as 1 0 0 0 0 0 1 0.',
      },
      `Reading the figure from left to right, the frame has these parts:

1. **Idle**: the line is high. It can stay there for any length of time.
2. **Start bit**: the line goes low for one bit time. The falling edge is the only synchronisation event in the whole frame. It tells the receiver "a byte begins now".
3. **Data bits**: normally 8 of them, **least significant bit first**. That's the opposite of how you write binary, and it's the most common mistake when decoding a capture by eye.
4. **Parity bit** (optional): one bit chosen so that the number of 1s in data plus parity is even (even parity) or odd (odd parity). It detects any single flipped bit and misses any two.
5. **Stop bit(s)**: the line is high for one or two bit times. The stop bit guarantees the line returns to idle. Without it, if the last data bit was 0 the line would already be low, and the next start bit would produce no falling edge.

The format is written in shorthand as data bits, parity, stop bits. **8N1** means 8 data bits, no parity, 1 stop bit, and it's the default almost everywhere. 8E1 (even parity) appears in industrial equipment such as Modbus RTU, and 7E1 in old text terminals.

Count the bits in 8N1: ten bits on the wire carry eight bits of data. That's two extra bits for every eight, which is 25 % on top of the data, or 20 % of the line time. It's the price of having no clock wire.

## How the receiver finds each bit
The receiver doesn't know when a byte will arrive. So its hardware samples the RX pin much faster than the bit rate, typically **16 times per bit**. This is called ×16 **oversampling**, and it works like this:

- While the line is idle, the receiver watches for a low sample, which might be a start bit.
- It then counts 8 sample ticks. That's half a bit, so it lands in the **middle** of the start bit, where it checks that the line is still low. If it isn't, the low sample was a noise glitch and the receiver goes back to waiting.
- From there it counts 16 ticks at a time, which lands it in the middle of each data bit, and shifts the sampled level into its register. Many UARTs take three samples around the centre and use the majority, which rejects short spikes.
- At the stop bit position it expects high. If it finds low, it raises a **framing error**: the frame didn't end where it should have.

Why aim for the middle? Because that's the point furthest from both edges, where the level has settled and a small timing error does no harm. The next lesson turns "small" into a number.`,
      {
        t: 'figure',
        caption:
          'How a ×16 receiver finds the bits: after the falling edge it counts 8 ticks to the middle of the start bit, then 16 ticks to the middle of each following bit. The data levels are illustrative.',
        svg: `<svg viewBox="0 0 680 200" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Times 16 oversampling of a UART start bit and data bits">
  <text x="22" y="80" fill="currentColor" text-anchor="middle">RX</text>
  <path d="M40 50 L100 50 L100 100 L260 100 L260 50 L420 50 L420 100 L580 100 L580 50 L660 50" fill="none" stroke="var(--sig1)" stroke-width="2.5"/>
  <path d="M100 140 L100 150 M110 140 L110 146 M120 140 L120 146 M130 140 L130 146 M140 140 L140 146 M150 140 L150 146 M160 140 L160 146 M170 140 L170 146 M180 140 L180 150 M190 140 L190 146 M200 140 L200 146 M210 140 L210 146 M220 140 L220 146 M230 140 L230 146 M240 140 L240 146 M250 140 L250 146 M260 140 L260 150 M270 140 L270 146 M280 140 L280 146 M290 140 L290 146 M300 140 L300 146 M310 140 L310 146 M320 140 L320 146 M330 140 L330 146 M340 140 L340 150 M350 140 L350 146 M360 140 L360 146 M370 140 L370 146 M380 140 L380 146 M390 140 L390 146 M400 140 L400 146 M410 140 L410 146 M420 140 L420 150 M430 140 L430 146 M440 140 L440 146 M450 140 L450 146 M460 140 L460 146 M470 140 L470 146 M480 140 L480 146 M490 140 L490 146 M500 140 L500 150 M510 140 L510 146 M520 140 L520 146 M530 140 L530 146 M540 140 L540 146 M550 140 L550 146 M560 140 L560 146 M570 140 L570 146 M580 140 L580 150 M590 140 L590 146 M600 140 L600 146 M610 140 L610 146 M620 140 L620 146 M630 140 L630 146 M640 140 L640 146 M650 140 L650 146 M660 140 L660 150" stroke="currentColor"/>
  <path d="M180 36 L180 150 M340 36 L340 150 M500 36 L500 150" stroke="var(--sig3)" stroke-dasharray="3 3" stroke-width="1.5"/>
  <text x="100" y="26" fill="currentColor" font-size="13" text-anchor="middle">falling edge</text>
  <text x="180" y="26" fill="currentColor" font-size="13" text-anchor="middle">tick 8</text>
  <text x="340" y="26" fill="currentColor" font-size="13" text-anchor="middle">tick 24</text>
  <text x="500" y="26" fill="currentColor" font-size="13" text-anchor="middle">tick 40</text>
  <text x="70" y="124" fill="var(--muted)" font-size="13" text-anchor="middle">idle</text>
  <text x="222" y="124" fill="var(--muted)" font-size="13" text-anchor="middle">start</text>
  <text x="382" y="124" fill="var(--muted)" font-size="13" text-anchor="middle">D0</text>
  <text x="542" y="124" fill="var(--muted)" font-size="13" text-anchor="middle">D1</text>
  <text x="622" y="124" fill="var(--muted)" font-size="13" text-anchor="middle">D2</text>
  <path d="M100 156 L100 162 L180 162 L180 156 M260 156 L260 162 L420 162 L420 156" fill="none" stroke="currentColor"/>
  <text x="140" y="182" fill="currentColor" font-size="13" text-anchor="middle">8 ticks</text>
  <text x="340" y="182" fill="currentColor" font-size="13" text-anchor="middle">16 ticks = 1 bit</text>
</svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: "An idle 9600-baud line (bit time 104 µs) picks up a 3 µs spike to 0 V, and one of the ×16 receiver's samples happens to catch it. What does the receiver do?",
            kind: 'concept',
            choices: [
              {
                t: 'Drops it when the mid-start-bit check finds the line high',
                ok: true,
                why: 'One low sample only makes the receiver suspicious. It looks again 8 ticks later, about 52 µs on, finds the line back at idle, and goes back to waiting without producing a byte.',
              },
              {
                t: 'Receives a byte of 0xFF, since the line stays high afterwards',
                why: 'That would happen only if the receiver committed to a frame on the first low sample. It checks the middle of the start bit before it starts shifting in data bits.',
              },
              {
                t: 'Reports a framing error at once, for a start bit that is too short',
                why: 'A framing error is about the stop bit position, which the receiver never reaches here. A single sample also cannot tell it how long a low level lasted.',
              },
            ],
          },
        ],
      },
      {
        t: 'predict',
        q: 'A UART configured as 8N1 transmits the byte 0x53 (ASCII "S", binary 0101 0011). Reading the wire left to right in time, starting with the start bit, what sequence of ten levels do you see?',
        choices: [
          {
            t: '0 · 1 1 0 0 1 0 1 0 · 1',
            ok: true,
            why: 'The start bit is 0. Then the data goes out from bit 0 upward: 1,1,0,0,1,0,1,0. Last comes the stop bit, 1.',
          },
          {
            t: '0 · 0 1 0 1 0 0 1 1 · 1',
            why: "That writes the data bits in the order you'd write the binary number, most significant first. The UART shifts them out from the other end.",
          },
          {
            t: '1 · 1 1 0 0 1 0 1 0 · 0',
            why: 'The data order is right here. The trouble is at the two ends: the start bit must differ from the idle level so that it produces an edge, and the stop bit must return the line to idle.',
          },
        ],
        reveal:
          'Bit 0 leaves first. 0x53 = 0101 0011, so bits 0…7 are 1,1,0,0,1,0,1,0. Put the start bit in front and the stop bit behind, and you get 0 1 1 0 0 1 0 1 0 1. When you decode a capture by hand, do it the same way round: write the bits down as they arrive, and then **reverse** them before you convert to hex.',
      },
      {
        t: 'widget',
        name: 'uart-terminal',
        props: { baud: 115200, format: '8N1', peer: 'echo' },
        caption:
          'Type a character and read its frame. Then change the format to 8E1 on your side only. See which characters still get through, and work out why.',
      },
      {
        t: 'exercise',
        prompt:
          'A logic capture of one 8N1 frame shows these levels, one per bit time, starting at the falling edge: `0 0 1 0 1 1 0 1 0 1`. What byte was sent? Answer in hex (for example 0x41).',
        hints: [
          'Start by stripping the first level (the start bit) and the last (the stop bit). Eight levels remain.',
          'The levels that remain are 0 1 0 1 1 0 1 0, and they arrived in the order bit 0, bit 1, … bit 7.',
          'Reverse them to write the byte the usual way round: 0101 1010.',
        ],
        solution:
          'Take off the start and stop bits. The data bits in arrival order are 0,1,0,1,1,0,1,0, which is bit0…bit7. Written most significant first, that\'s 0101 1010 = **0x5A** (ASCII "Z").',
        answer: {
          type: 'text',
          accept: ['^\\s*(0x)?5a\\s*$', '^\\s*90\\s*$', '^\\s*[zZ]\\s*$'],
          nudge: 'Remember the first data bit on the wire is bit 0. Reverse the eight data bits before converting.',
        },
      },
      {
        t: 'worked',
        title: 'Decoding an 8E1 frame and checking its parity',
        problem:
          'An industrial link uses 8E1: start bit, 8 data bits, even parity, 1 stop bit. A capture of one frame, one level per bit time starting at the falling edge, reads `0 1 1 0 1 0 0 1 0 1 1`. What byte does the receiver read, and should it accept it?',
        steps: [
          {
            ask: 'Which level is which part of the frame?',
            md: 'An 8E1 frame is 1 + 8 + 1 + 1 = 11 bit times, and the capture has 11 levels. The first (0) is the start bit, the next eight are data, the tenth (1) is the parity bit, and the last (1) is the stop bit, which is correctly high.',
          },
          {
            ask: 'What byte do the eight data levels make?',
            md: 'In arrival order they are 1 1 0 1 0 0 1 0, which is bit 0 to bit 7. Reversed, most significant first: 0100 1011 = **0x4B** (ASCII "K").',
          },
          {
            ask: 'Does the parity bit agree with the data?',
            md: 'The data has four 1s. Even parity needs the total of data plus parity to be even, so the parity bit should be 0. It is 1, which makes the total five, an odd number. The receiver flags a **parity error**.',
          },
          {
            ask: 'What should the firmware do with the byte?',
            md: 'Discard it and let the higher-level protocol ask for the data again. Remember the limit of the check too: parity catches any single flipped bit and misses any two, so a byte that passes is not proven correct.',
          },
        ],
        takeaway:
          'Strip the frame bits, reverse the data bits before converting, then count the 1s including the parity bit. Parity tells you a byte is damaged; it cannot tell you which bit, so the fix is always to get the data again.',
      },
      {
        t: 'widget',
        name: 'logic-analyzer',
        props: { capture: 'uart-9600-hello' },
        caption:
          'This is a captured UART line at 9600 baud. Place cursors on the first falling edge and measure one bit time. Then decode the first two bytes by hand before you turn on the decoder.',
      },
      `## Wiring: TX goes to RX
Each UART has a transmit output (TX) and a receive input (RX). A link is two independent one-way channels, and each channel runs from an output to an input. So the wires **cross over**: your TX goes to their RX, and their TX goes to your RX. You also need ground, for the reason the last lesson gave.`,
      {
        t: 'ascii',
        caption: 'A minimal UART link: three wires',
        text: `   Device A                Device B
   ---------               ---------
   TX  ------------------>  RX
   RX  <------------------  TX
   GND --------------------  GND

   optional hardware flow control
   RTS ------------------>  CTS     "I have room, you may send to me"
   CTS <------------------  RTS`,
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'TX to TX',
        md: "Connecting TX to TX and RX to RX is the most common UART wiring error. Boards that label the header from the *other* device's point of view help it along.\n\nWith TX wired to TX, both outputs idle high, so nothing is damaged while the line is quiet. But nothing is received either, and when one side transmits, its output fights the other. If a link is completely silent in both directions, swap the two wires first.\n\nIf you're not sure which pin is which, the idle level tells you which one is an output. With nothing else connected, a TX pin measures a solid 3.3 V. An RX pin floats, or sits at whatever its pull-up gives it.",
      },
      {
        t: 'widget',
        name: 'protocol-debug',
        props: { scenario: 'tx-rx-swapped' },
        caption:
          'Here is a link that worked on the bench and is silent after re-wiring. Use the probes to work out why.',
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Connecting a serial adapter to an unknown header',
        md: "Before you wire a USB-to-serial adapter to a debug header you haven't used before:\n\n- Check which kind of adapter it is (3.3 V logic, 5 V logic or RS-232) and compare it with the board's logic level. The warning later in this lesson explains why this matters.\n- Measure each header pin against ground with the board powered. The pin at a steady high level is the board's TX.\n- Connect ground first, then only the adapter's RX to the board's TX. Listening cannot drive anything on the board, and it lets you confirm the pin and the baud rate before you add a wire that transmits.\n- Leave the adapter's power pin unconnected when the board has its own supply. Two supplies joined through a header can feed current backwards into one of them.\n- Add the adapter's TX to the board's RX last.",
      },
      `## Flow control: letting the receiver say "stop"
A UART transmitter sends whenever it likes. What if the receiver's software is busy? Its buffer fills and later bytes are lost. The hardware reports an **overrun error**, and that's all it does about it.

**Flow control** is the fix: a way for the receiver to tell the sender to pause. You have three options.

- **Hardware (RTS/CTS)**: two extra wires. A device drives its **RTS** output to the active level when it has buffer space, and the other side's transmitter only sends while its **CTS** input is active. The UART hardware can do this automatically. This is the reliable choice for fast or binary links.
- **Software (XON/XOFF)**: the receiver sends the byte 0x13 to pause and 0x11 to resume. It needs no extra wires, but it steals two byte values, so you can't use it for raw binary data without escaping. It also reacts slowly.
- **None**: fine when the receiver is certain to keep up, or when a higher-level protocol acknowledges and retries (you'll build one in Lab B).

## Three electrical standards, one frame format
Everything so far describes the **logical** frame: which bits, in which order. A UART doesn't say what voltages represent them. Several electrical standards carry the same frame, and they aren't compatible with each other.

| | Logic-level ("TTL") UART | RS-232 | RS-485 |
|---|---|---|---|
| Logic 1 / idle | supply voltage (3.3 V or 5 V) | **negative**, −3 V to −15 V | differential: A below B |
| Logic 0 | 0 V | **positive**, +3 V to +15 V | differential: A above B |
| Wires | TX, RX, GND | TX, RX, GND (+ handshake) | one twisted pair (half duplex) or two |
| Devices | 2 | 2 | many on one pair |
| Typical reach | tens of centimetres | several metres | hundreds of metres at low speed |

The first column is what you've been looking at so far: the levels that come straight out of a microcontroller pin.

**RS-232** is the standard behind the 9-pin PC serial port. Compared with logic levels it's inverted, and it swings both ways around ground. A microcontroller pin sees an RS-232 "idle" as a negative voltage well beyond its absolute maximum rating.`,
      {
        t: 'callout',
        kind: 'warn',
        title: 'Never connect RS-232 levels to a microcontroller pin',
        md: 'An RS-232 output may swing to ±12 V or more. A 3.3 V GPIO is typically rated for a few tenths of a volt outside its supply rails (see "absolute maximum ratings" in the datasheet). Connecting the two directly can destroy the pin or the chip. Between them you need a level translator such as a MAX3232-type transceiver, which also performs the inversion.\n\nThe same care applies between 5 V and 3.3 V logic. Before you connect a 5 V TX to a 3.3 V part, check whether that part\'s inputs are 5 V tolerant. If they are not, use a divider or a level shifter. (The ESP32\'s are not specified as tolerant: its datasheet v5.3, Table 5-3, gives an input maximum of VDD + 0.3 V and has no 5 V-tolerance statement.)\n\nA "USB-to-serial" adapter may be 3.3 V logic, 5 V logic or true RS-232. Read its label before plugging it into a board.',
      },
      {
        t: 'widget',
        name: 'protocol-debug',
        props: { scenario: 'level-mismatch' },
        caption:
          'These two devices have the same frame format and baud rate, and they still cannot talk. Measure the idle levels.',
      },
      {
        t: 'check',
        questions: [
          {
            q: "An unlabelled serial cable hangs off some old equipment. Its TX line, measured against the equipment's ground while idle, reads −6 V. What does that tell you about connecting it to your 3.3 V board?",
            kind: 'circuit',
            choices: [
              {
                t: 'RS-232 levels: use a transceiver, not a direct wire',
                ok: true,
                why: 'An idle line at a negative voltage is the RS-232 idle level. It needs a transceiver that both shifts the voltage range and undoes the inversion before it reaches a GPIO.',
              },
              {
                t: 'Inverted logic-level UART: a resistor divider will fix it',
                why: 'A logic-level UART never goes below ground. A divider scales a voltage down but still passes a negative one to the pin, and it does not undo an inversion.',
              },
              {
                t: 'Harmless: a negative level only ever reads as logic 0',
                why: "A pin's absolute maximum ratings allow only a few tenths of a volt outside its supply rails. A voltage well below ground can damage it, whatever logic level it might be read as.",
              },
            ],
          },
        ],
      },
      `**RS-485** sends each bit as the *difference* between two wires, A and B, which are driven in opposite directions. Noise that couples into the cable lands on both wires equally. The receiver only looks at the difference, so the noise cancels. That's what lets RS-485 run over long cables in factories.

Many transceivers can share one pair, which makes RS-485 a bus, and a bus brings two requirements. First, every node's driver must be switched off (through the transceiver's driver-enable pin) except while that node is transmitting. Second, the cable is terminated at each end with a resistor matching its impedance (typically 120 Ω).

Notice what RS-485 doesn't decide: who gets to transmit. The wire has no rule for that, so the protocol on top has to supply one. The arbitration lesson returns to this.

## Setting up a UART on an ESP32
On an ESP32 you don't program the UART's registers directly. ESP-IDF's UART driver configures the format, installs interrupt-driven ring buffers, and routes the signals to pins of your choice:`,
      {
        t: 'code',
        lang: 'c',
        status: 'idf-checked',
        caption:
          'Setting up a second UART on an ESP32 with ESP-IDF (every call, type and constant checked against the ESP-IDF v6.1 headers; not compiled as a whole and not run on a board)',
        code: String.raw`#include "freertos/FreeRTOS.h"
#include "driver/uart.h"

#define LINK_UART  UART_NUM_1
#define LINK_TX    25
#define LINK_RX    26

void link_init(void)
{
    const uart_config_t cfg = {
        .baud_rate  = 115200,
        .data_bits  = UART_DATA_8_BITS,
        .parity     = UART_PARITY_DISABLE,
        .stop_bits  = UART_STOP_BITS_1,
        .flow_ctrl  = UART_HW_FLOWCTRL_DISABLE,
        .source_clk = UART_SCLK_DEFAULT,
    };
    ESP_ERROR_CHECK(uart_driver_install(LINK_UART, 1024, 1024, 0, NULL, 0));
    ESP_ERROR_CHECK(uart_param_config(LINK_UART, &cfg));
    ESP_ERROR_CHECK(uart_set_pin(LINK_UART, LINK_TX, LINK_RX, UART_PIN_NO_CHANGE, UART_PIN_NO_CHANGE));
}

void link_demo(void)
{
    uint8_t buf[64];
    uart_write_bytes(LINK_UART, "ping\r\n", 6);
    int n = uart_read_bytes(LINK_UART, buf, sizeof buf, pdMS_TO_TICKS(100));
    /* n = bytes received within 100 ms, 0 on timeout, -1 on error */
    (void)n;
}`,
        explain: [
          {
            lines: '10-17',
            md: 'This struct is 8N1 at 115200, spelled out field by field. The driver turns the baud rate into a clock divider for the UART peripheral, and `source_clk` selects which clock gets divided. The next lesson is about that divider.',
          },
          {
            lines: '18',
            md: 'This call allocates receive and transmit ring buffers of 1024 bytes each. It also installs the interrupt handler that moves bytes between those buffers and the hardware FIFO. Without the driver, the hardware FIFO would overflow as soon as your task was busy.',
          },
          {
            lines: '20',
            md: "The ESP32 can route a UART signal to almost any GPIO through its GPIO matrix, which is why you get to pick the pins. RTS and CTS are left unconnected here. Before you choose pins, check `docs/FACTS.md` and your module's pin table: some pins are strapping pins or are wired to the flash chip.",
          },
          {
            lines: '1',
            md: "`pdMS_TO_TICKS` comes from the FreeRTOS header. The driver's timeouts are in RTOS **ticks**, 10 ms each with the default `CONFIG_FREERTOS_HZ=100`, so a timeout shorter than one tick rounds down to 0 and the call returns at once.",
          },
          {
            lines: '27',
            md: "`uart_read_bytes` blocks the calling task for up to the timeout. Don't treat a timeout here only as a failure, because it also tells you something. Silence for longer than expected is how higher-level protocols detect the end of a message or a dead peer.",
          },
        ],
      },
      {
        t: 'worked',
        title: 'Sizing a receive buffer for a busy task',
        problem:
          'Your firmware receives an 8N1 stream into a ring buffer, and a task empties that buffer. Sometimes the task is busy for up to 20 ms (writing a log to flash, for example), and while it is busy nothing empties the buffer. The driver above was installed with a 1024-byte receive buffer. Is that enough at 115200 baud, and at 921600 baud?',
        steps: [
          {
            ask: 'How many bytes per second can arrive at 115200 baud, 8N1?',
            md: 'Each byte costs 10 bit times, so 115 200 / 10 = **11 520 bytes/s**.',
          },
          {
            ask: 'How many of those arrive during 20 ms?',
            md: '11 520 bytes/s × 0.020 s = 230.4, so up to **231 bytes**. A 1024-byte buffer holds that with plenty to spare.',
          },
          {
            ask: 'And at 921600 baud?',
            md: '921 600 / 10 = 92 160 bytes/s, and 92 160 × 0.020 s = 1843.2, so up to **1844 bytes**. That overflows a 1024-byte buffer by about 820 bytes, and those bytes are lost.',
          },
          {
            ask: 'What are the safe ways to fix the fast case?',
            md: 'A buffer of at least 2048 bytes works, but only while the busy time never grows past 20 ms. Hardware flow control (RTS/CTS) removes the dependency: the receiver tells the sender to pause when the buffer fills. A higher-level protocol that acknowledges and retries also recovers lost data. Whichever you choose, test it with the busy period deliberately made longer than you expect.',
          },
        ],
        takeaway:
          'Bytes arriving while nobody reads = (baud / 10) × the longest busy time. Size the buffer above that with margin, or use flow control so that the sender, and not the buffer size, absorbs the delay.',
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Adding a node to a working RS-485 bus',
        md: "On RS-485, one node whose driver stays enabled holds the pair at its own level, and nobody else on the bus can be heard. On a bus other equipment depends on, that takes the whole system down, not only the new node.\n\n- Test new firmware on a bench pair with its own termination before you connect it to the live bus.\n- Check that the transceiver's driver-enable pin is held in the disabled state at power-up and during reset, before your firmware runs. The transceiver's datasheet gives the enable polarity.\n- Connect when a short outage would do least harm, watch the bus traffic for the first minutes, and keep a quick way to disconnect the node.",
      },
      `Why UART1 and not UART0? UART0 is normally the console, and it's the port the ROM bootloader uses for flashing, so this example leaves it alone.

## Under the driver: polling a status register
The driver hides a lot. Underneath it, a UART transmitter comes down to two registers: a data register that takes the byte, and a status flag that says whether the transmitter can take another.

The Bench-MCU simulator has exactly that pair. The rule that goes with it is to check the flag before every write. If you write while the transmitter is busy, the byte is lost, on real parts as well as in the simulator.`,
      {
        t: 'widget',
        name: 'c-lab',
        title: 'Send a string without losing bytes',
        props: {
          title: 'UART transmit with TX_READY polling',
          prompt: `Implement \`uart_putc\` and \`uart_puts\` for the Bench-MCU UART.

- Enable the UART by setting bit 0 of \`UART_CTRL\`.
- Before each write to \`UART_DATA\`, wait until the \`UART_TX_READY\` bit of \`UART_STATUS\` is 1.
- \`main\` sends the text \`Bench\` with \`uart_puts\`, then \`\\r\` and \`\\n\` with two \`uart_putc\` calls one straight after the other. Only add the enable line to \`main\`; leave its calls as they are.

The two back-to-back calls are the test of your \`uart_putc\`: the second arrives while the transmitter is still busy with the first. Run the starter and look at what actually leaves the pin.`,
          starter: String.raw`#include <stdint.h>

void uart_putc(char c)
{
    /* TODO: wait for the transmitter, then write the byte */
    UART_DATA = (uint8_t)c;
}

void uart_puts(const char *s)
{
    /* TODO: send every character up to (not including) the terminating 0 */
    uart_putc(s[0]);
}

int main(void)
{
    /* TODO: enable the UART first */
    uart_puts("Bench");
    uart_putc('\r');
    uart_putc('\n');
    return 0;
}
`,
          solution: String.raw`#include <stdint.h>

void uart_putc(char c)
{
    while ((UART_STATUS & UART_TX_READY) == 0) {
        /* busy-wait: the previous byte is still being shifted out */
    }
    UART_DATA = (uint8_t)c;
}

void uart_puts(const char *s)
{
    while (*s != 0) {
        uart_putc(*s);
        s++;
    }
}

int main(void)
{
    UART_CTRL = UART_CTRL | 1u;
    uart_puts("Bench");
    uart_putc('\r');
    uart_putc('\n');
    return 0;
}
`,
          tests: [{ name: 'sends "Bench\\r\\n" complete and in order', uartTx: 'Bench\r\n' }],
          hints: [
            'Look at what arrived and which characters are missing. What was the transmitter doing at the moment each missing character was written?',
            'Transmission is dropped while the ENABLE bit of `UART_CTRL` is 0. Set it before the first write.',
            '`UART_STATUS & UART_TX_READY` is non-zero when the transmitter can accept a byte. Loop while it is zero.',
            'In `uart_puts`, walk the pointer until it points at the 0 byte: `while (*s) { uart_putc(*s); s++; }`.',
          ],
          explain:
            'The busy-wait loop is the simplest correct transmitter. Its cost is CPU time: at 9600 baud each byte holds the processor for about a millisecond. Real firmware lets the "transmitter empty" interrupt pull the next byte from a buffer instead; the ESP-IDF driver you saw above does exactly that.',
        },
      },
      {
        t: 'widget',
        name: 'uart-terminal',
        props: { baud: 115200, format: '8N1', peer: 'console' },
        caption:
          'This device has a small command shell, the kind you find on debug headers. Type help. Then set your side to 7E1 and compare what comes back with the case below.',
      },
      `## A harder case: when the two ends disagree on the format
Suppose a device sends 7E1 frames and the receiving terminal is set to 8N1 at the same baud rate. What does the terminal show?

Start by counting bits. A 7E1 frame is start + 7 data + parity + stop. An 8N1 frame is start + 8 data + stop. Both are ten bits long, so the stop bit lands where the receiver expects it and there are no framing errors.

The difference is in the ninth position. The receiver takes the sender's parity bit as data bit 7. Characters with an even number of 1s have a parity bit of 0, so they arrive unchanged. The others arrive with the top bit set, as values above 0x7F.

The result is text you can recognise, sprinkled with odd symbols. When output is *almost* right like that, suspect the frame format before the baud rate, because a baud mismatch scrambles everything.`,
      {
        t: 'check',
        questions: [
          {
            q: 'A device sends 7E1 and your terminal is set to 8N1 at the same baud rate. The device sends "A" (0x41) and then "C" (0x43). Which byte values does the terminal receive?',
            kind: 'concept',
            choices: [
              {
                t: '0x41, then 0xC3',
                ok: true,
                why: "0x41 = 100 0001 has two 1s, so its even-parity bit is 0 and it arrives unchanged. 0x43 = 100 0011 has three, so its parity bit is 1, lands in the receiver's bit 7, and turns 0x43 into 0xC3.",
              },
              {
                t: '0x41, then 0x43',
                why: 'Both would arrive unchanged only if both had an even number of 1s. Count the 1s in each 7-bit code and work out the parity bit the receiver takes as bit 7.',
              },
              {
                t: '0xC1, then 0x43',
                why: 'This sets the top bit on the wrong character. A parity bit of 1 is needed only when the seven data bits hold an odd number of 1s.',
              },
              {
                t: 'Two framing errors, one per character',
                why: 'Both formats are ten bits long, so the stop bit lands exactly where the 8N1 receiver expects it. The damage is confined to bit 7.',
              },
            ],
          },
        ],
      },
      {
        t: 'refs',
        items: [
          {
            title: 'ESP-IDF: UART driver (docs source)',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/peripherals/uart.rst',
            note: 'Covers configuration, pin routing, flow control and RS-485 mode.',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'In an 8N1 capture you read, from the start bit onward: `0 1 0 0 0 1 1 0 0 1`. Which byte is it?',
        kind: 'concept',
        choices: [
          {
            t: '0x31',
            ok: true,
            why: 'Drop the start and stop bits. The data bits in arrival order are 1,0,0,0,1,1,0,0, which is bit0…bit7, so the byte is 0011 0001 = 0x31.',
          },
          {
            t: '0x8C',
            why: 'That reads the eight data levels in arrival order as if the first one were the most significant bit. The UART sends the other end of the byte first.',
          },
          {
            t: '0x46',
            why: "That counts the start bit as a data bit. The first low level only marks the beginning of the frame, and it isn't part of the byte.",
          },
        ],
      },
      {
        q: 'What is the purpose of the stop bit?',
        kind: 'concept',
        choices: [
          {
            t: 'It returns the line to idle so the next start bit is always a falling edge',
            ok: true,
            why: "Picture a frame that ends in a 0 with the next start bit straight after it. Without a guaranteed high period in between, the line would stay low and there'd be no edge to synchronise on.",
          },
          {
            t: 'It tells the receiver how many data bits were in the frame that just ended',
            why: 'The number of data bits is configured on both sides in advance. Nothing in the frame encodes it.',
          },
          {
            t: 'It carries an error-detection code computed over the data bits before it',
            why: "Error detection, when it's used, is the job of the parity bit. The stop bit has the same fixed level whatever the data was.",
          },
        ],
      },
      {
        q: 'Why does a UART receiver sample each bit near its centre rather than at its edge?',
        kind: 'concept',
        choices: [
          {
            t: 'The centre is furthest from both edges, so the level has settled',
            ok: true,
            why: 'The edges are where the signal is changing, and where a mismatch between the two clocks shows up first. The middle gives the largest margin on both sides.',
          },
          {
            t: 'The transmitter only guarantees the level during the middle part of each bit time',
            why: "The transmitter holds the level for the whole bit time. Where to sample is the receiver's choice, and it makes that choice for margin.",
          },
          {
            t: 'Sampling at the edge would need a faster oversampling clock than sampling mid-bit',
            why: "The same ×16 clock could sample anywhere in the bit, so clock speed doesn't decide it. The position is chosen for robustness.",
          },
        ],
      },
      {
        q: 'A 3.3 V microcontroller must talk to equipment with a 9-pin RS-232 port. What goes between them?',
        kind: 'circuit',
        choices: [
          {
            t: 'An RS-232 transceiver, which shifts and inverts the levels',
            ok: true,
            why: 'RS-232 idles at a negative voltage and swings to a positive one. A transceiver translates both things that differ: the voltage range and the polarity.',
          },
          {
            t: 'A resistor divider on each RS-232 output to scale it down to 3.3 V',
            why: "A divider scales a positive voltage down. It still passes a negative voltage to the pin, and it doesn't undo the inversion.",
          },
          {
            t: 'Nothing, provided both ends use the same baud rate and frame format',
            why: "Matching settings make the frames agree logically. The voltages are a separate layer, and here they'd exceed the pin's ratings.",
          },
          {
            t: 'Pull-up resistors to 3.3 V on both data lines',
            why: "A pull-up defines a level on a line that would otherwise float. It can't protect a pin from a signal that is actively driven to ±12 V.",
          },
        ],
      },
      {
        q: 'A device streams binary sensor data at 921600 baud into a microcontroller that occasionally spends 5 ms writing to flash. Bytes go missing. Which fix addresses the cause?',
        kind: 'arch',
        choices: [
          {
            t: 'Hardware flow control (RTS/CTS), so the sender pauses while the buffer is full',
            ok: true,
            why: 'The loss is an overrun: data keeps arriving during the flash write, while nobody is emptying the buffer. RTS/CTS tells the sender to wait until there is room again.',
          },
          {
            t: 'XON/XOFF software flow control, which needs no extra wires and works with any data',
            why: 'XON/XOFF reserves two byte values as control codes. Raw binary data contains those values, so unless they were escaped the link would pause and resume at random.',
          },
          {
            t: 'A parity bit on every byte, so the receiver can detect and recover what was lost',
            why: "Parity detects a flipped bit inside a byte that did arrive. It can't bring back bytes the receiver never stored.",
          },
        ],
      },
      {
        q: "With nothing connected to it, you measure a board's unlabelled UART pin at a steady 3.3 V, and it does not move when you touch it with a 10 kΩ resistor to ground. What is it most likely?",
        kind: 'circuit',
        choices: [
          {
            t: 'The TX output, idling high and driven push-pull',
            ok: true,
            why: 'A driven output holds its level against a 10 kΩ load. An input that was floating or only weakly pulled up would be dragged down by it.',
          },
          {
            t: 'The RX input, held high by its internal pull-up resistor',
            why: "An input doesn't drive its pin. It has a weak pull-up at most, so a 10 kΩ resistor to ground would visibly lower the voltage.",
          },
          {
            t: 'A ground pin, since its level does not move under load',
            why: "A ground pin measures 0 V relative to the board's ground. This pin measures 3.3 V.",
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ 3
  {
    id: 'proto-baud',
    title: 'Baud rates and clock synchronisation',
    minutes: 50,
    summary:
      'We work out the bit time, the error a clock divider introduces, and how far apart two clocks may drift before a UART frame breaks, doing the arithmetic at each step.',
    skills: ['proto-baud-budget'],
    blocks: [
      `## Why both ends must agree on the bit time
A UART link has no clock wire, so each end times the bits with its own oscillator. The link works only while the two ends agree closely on how long a bit is.

Here's a puzzle that shows what happens when they don't. A board with a 16 MHz oscillator talks at 9600 baud without trouble. Set it to 115200, with identical settings on both sides, and its output is garbage most of the time. It gets worse when the board is warm.

The frame format is correct in both cases. What has changed is that at 115200 the two ends no longer agree on how long a bit is. To see why, this lesson covers three things: where a baud rate comes from, how much disagreement a frame tolerates, and why the same hardware can be accurate at one rate and wrong at another.

## How long one bit lasts
The **baud rate** is the number of symbols per second. For a UART a symbol is one bit, so baud and bits per second are the same number. The duration of one bit, the **bit time**, is the reciprocal:

**t_bit = 1 / baud**

| Baud | Bit time | 8N1 bytes per second |
|---|---|---|
| 9600 | 104.2 µs | 960 |
| 115200 | 8.68 µs | 11 520 |
| 921600 | 1.085 µs | 92 160 |

Remember from the last lesson that each 8N1 byte costs 10 bit times. So the throughput in bytes per second is baud ÷ 10, which is where the third column comes from.

## Where the baud rate comes from
A UART has no knob marked "115200". What it has is a clock input and an integer **divider**: a counter that turns the fast clock into a slower one. A typical design with ×16 oversampling produces

**baud = f_clock / (16 × divider)**

Rearranging, the divider you want is f_clock / (16 × baud). The catch is that the divider must be a whole number. If the result isn't one you have to round it, and then the baud rate you get is different from the one you asked for.

### Worked example: 16 MHz, 115200 baud
Let's run the 16 MHz board from the start of the lesson through that formula.

First, the divider we'd like: 16 000 000 / (16 × 115 200) = 8.68. The hardware can't divide by 8.68, so we take the nearest integer, 9.

Next, the rate that divider really produces:

actual baud = 16 000 000 / (16 × 9) = 111 111

Finally, how far that is from what we asked for:

error = (111 111 − 115 200) / 115 200 = **−3.55 %**

Now do the same at 9600 baud. The same clock needs a divider of 104.17, which rounds to 104 and gives 9615 baud: an error of +0.16 %. The oscillator and the code are the same, and the error at 115200 is more than twenty times larger. That's why the board works at 9600 baud and fails at 115200.

It also explains why "strange" crystal frequencies such as 14.7456 MHz or 11.0592 MHz exist. Try one: 14 745 600 / (16 × 115 200) = 8 exactly, with nothing to round. These frequencies are standard baud rates multiplied by a power of two.

Modern UARTs reduce the problem with **fractional dividers** (the ESP32's UART has one) or lower oversampling factors, so the rates they can reach are much more finely spaced. The principle remains: the driver computes a divider, and you should know what rate you really got. On an unfamiliar chip, calculate it, or measure a bit with a logic analyser.

## How much error is too much?
We have an error of −3.55 %. Is that a problem? To answer, look at what the receiver does with its clock.

The receiver re-synchronises on the falling edge of every start bit. After that it free-runs for the rest of the frame on its own clock. If that clock is slightly fast or slow relative to the sender's, each sample lands a little further from the centre of its bit than the one before. The error **accumulates** across the frame, and is thrown away at the next start bit.

So the question to ask is this: by the last sample of the frame, has the sampling point drifted out of the bit it was aimed at?`,
      {
        t: 'ascii',
        caption:
          'A receiver running 4 % slow. Each sample (^) lands a little later within its bit than the one before, and the last one is close to the edge.',
        text: `sender   | start |  D0  |  D1  |  D2  |  D3  |  D4  |  D5  |  D6  |  D7  | stop |
ideal        ^      ^      ^      ^      ^      ^      ^      ^      ^      ^
4% slow      ^      ^       ^      ^       ^       ^       ^       ^        ^        ^
             0.52   1.56   2.60   3.64   4.68   5.72   6.76   7.80   8.84   9.88   (sender bit times)
                                                                              |
                                              stop bit spans 9.0 to 10.0: still inside, with 0.12 bit to spare`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'How long does a 64-byte message take to send at 9600 baud, 8N1, with no gaps between bytes?',
            kind: 'concept',
            choices: [
              {
                t: 'About 67 ms',
                ok: true,
                why: 'Each 8N1 byte takes 10 bit times, so the message is 640 bits. At 9600 baud that is 640 / 9600 s ≈ 66.7 ms.',
              },
              {
                t: 'About 53 ms',
                why: 'That counts 8 bits per byte. Every frame also carries a start bit and a stop bit, and they take line time too.',
              },
              {
                t: 'About 6.7 ms',
                why: 'That is ten times too short. One 10-bit frame at 9600 baud already takes about 1.04 ms, so 64 of them take tens of milliseconds.',
              },
            ],
          },
          {
            q: 'A UART with ×16 oversampling and an integer divider runs from a 14.7456 MHz crystal. Which divider gives 9600 baud, and with what error?',
            kind: 'concept',
            choices: [
              {
                t: '96, with no error',
                ok: true,
                why: '14 745 600 / (16 × 9600) = 96 exactly. There is no fraction to round away, so the rate is exact.',
              },
              {
                t: '96, with +0.16 % error',
                why: 'The +0.16 % belongs to the 16 MHz case, where 104.17 had to be rounded. With this crystal the division comes out whole.',
              },
              {
                t: '104, with +0.16 % error',
                why: 'That is the divider for a 16 MHz clock. A different clock frequency needs a different divider for the same rate.',
              },
              {
                t: '8, with no error',
                why: 'That is the divider this crystal needs for 115200. 9600 is twelve times slower, so the divider has to be twelve times larger.',
              },
            ],
          },
        ],
      },
      `### The tolerance budget for 8N1
We can turn that question into a number in three steps:

- The receiver aims its last sample at the centre of the stop bit. That's **9.5 bit times** after the start edge: the start bit, eight data bits, and half of the stop bit.
- A sample is good as long as it lands inside its own bit, which means at most **±0.5 bit** away from the centre.
- So the drift over 9.5 bit times must stay under 0.5 bit. The total mismatch between the two clocks must be less than 0.5 / 9.5 = **5.26 %**.

That's the theoretical limit with perfect edges. Real links fall short of it for three reasons:

- With ×16 oversampling, the receiver only notices the start edge at its next sample tick, which can be up to 1/16 of a bit late. The budget shrinks to (0.5 − 0.0625) / 9.5 = **4.6 %**.
- Real edges take time to rise and fall, and cables and level shifters delay rising and falling edges differently. That eats some more.
- The budget is **shared** between the two ends. If the sender is 2.3 % fast and the receiver is 2.3 % slow, the mismatch is 4.6 %.

The usual engineering rule that comes out of this is to keep **each end within about ±2 %** of the nominal rate, and to prefer much better. The 16 MHz board at −3.55 % breaks that rule on its own, before the other end contributes anything.

A longer frame is less tolerant, because the drift has more bit times to build up. 8E2 has 12 bits, so the last stop-bit sample is at 11.5 bit times, and the ideal limit falls to 0.5 / 11.5 = 4.3 %.`,
      {
        t: 'figure',
        caption:
          'The 8N1 timing budget drawn to scale from the numbers above: the ideal 5.26 % shrinks to 4.6 % once start-edge detection is allowed for, and that 4.6 % has to cover both ends together. Edge effects, not drawn, take a further share.',
        svg: `<svg viewBox="0 0 640 230" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Bar chart of the UART clock mismatch budget">
  <text x="60" y="28" fill="currentColor">Ideal limit for 8N1: 0.5 / 9.5 = 5.26 %</text>
  <rect x="60" y="36" width="473" height="24" fill="var(--surface)" stroke="var(--sig1)" stroke-width="2"/>
  <text x="60" y="88" fill="currentColor">After start-edge detection (up to 1/16 bit late): 4.6 %</text>
  <rect x="60" y="96" width="414" height="24" fill="var(--surface)" stroke="var(--ok)" stroke-width="2"/>
  <rect x="474" y="96" width="59" height="24" fill="none" stroke="var(--warn)" stroke-width="2" stroke-dasharray="4 3"/>
  <text x="503" y="113" fill="currentColor" font-size="13" text-anchor="middle">lost</text>
  <text x="60" y="148" fill="currentColor">Shared between both ends, worst case opposite directions</text>
  <rect x="60" y="156" width="207" height="24" fill="var(--surface)" stroke="var(--sig2)" stroke-width="2"/>
  <rect x="267" y="156" width="207" height="24" fill="var(--surface)" stroke="var(--sig3)" stroke-width="2"/>
  <text x="163" y="173" fill="currentColor" font-size="13" text-anchor="middle">sender 2.3 %</text>
  <text x="370" y="173" fill="currentColor" font-size="13" text-anchor="middle">receiver 2.3 %</text>
  <path d="M60 196 L600 196 M60 196 L60 202 M150 196 L150 202 M240 196 L240 202 M330 196 L330 202 M420 196 L420 202 M510 196 L510 202 M600 196 L600 202" stroke="currentColor"/>
  <text x="60" y="219" fill="var(--muted)" font-size="13" text-anchor="middle">0 %</text>
  <text x="150" y="219" fill="var(--muted)" font-size="13" text-anchor="middle">1 %</text>
  <text x="240" y="219" fill="var(--muted)" font-size="13" text-anchor="middle">2 %</text>
  <text x="330" y="219" fill="var(--muted)" font-size="13" text-anchor="middle">3 %</text>
  <text x="420" y="219" fill="var(--muted)" font-size="13" text-anchor="middle">4 %</text>
  <text x="510" y="219" fill="var(--muted)" font-size="13" text-anchor="middle">5 %</text>
  <text x="600" y="219" fill="var(--muted)" font-size="13" text-anchor="middle">6 %</text>
</svg>`,
      },
      {
        t: 'predict',
        q: 'A transmitter is 3 % fast and a receiver is 3 % slow, both 8N1. Which bits of the frame are most likely to be read wrongly?',
        choices: [
          {
            t: 'The last ones: bit 7 and the stop bit',
            ok: true,
            why: 'Drift grows linearly from the start edge, so it is largest at the end of the frame. A 6 % mismatch moves the last sample by about 0.57 of a bit, which is past the edge. The early bits are still sampled safely.',
          },
          {
            t: 'All bits equally, because the two clocks differ by the same amount throughout the frame',
            why: 'The clocks do differ by a constant amount, but the receiver re-aligns at the start edge, so its first samples are nearly perfect. The error has to build up before it matters.',
          },
          {
            t: 'The first ones: the start bit and bit 0, before the receiver has locked on',
            why: 'Those are sampled right after synchronisation, when the two clocks have had the least time to drift apart.',
          },
        ],
        reveal:
          'At a 6 % mismatch, the sample aimed at 9.5 bit times lands near 10.07 or 8.93, which is in the wrong bit. A slightly smaller mismatch corrupts only the frames where the neighbouring bit has a different level. That gives you the signature of a marginal baud error: mostly correct text, with occasional wrong characters whose **high bits** are affected, plus framing errors.',
      },
      {
        t: 'check',
        questions: [
          {
            q: 'An old terminal uses 7N1: start bit, 7 data bits, 1 stop bit. Using the same reasoning as for 8N1 and ignoring edge effects, what is the largest total clock mismatch it tolerates?',
            kind: 'concept',
            choices: [
              {
                t: 'About 5.9 %',
                ok: true,
                why: 'The last sample is aimed at the middle of the stop bit, 1 + 7 + 0.5 = 8.5 bit times after the start edge. Half a bit over 8.5 bit times is 0.5 / 8.5 ≈ 5.88 %. A shorter frame gives drift less time to build up.',
              },
              {
                t: 'About 5.26 %',
                why: 'That limit belongs to a frame whose last sample is 9.5 bit times out. Removing a data bit brings the last sample one bit time closer to the start edge.',
              },
              {
                t: 'About 6.25 %',
                why: 'That divides by 8, which aims at the start of the stop bit. The receiver aims at its middle, half a bit further on.',
              },
              {
                t: 'About 4.6 %',
                why: 'That figure is for an 8N1 frame and includes the start-edge detection delay. This question asks for the ideal limit of a shorter frame.',
              },
            ],
          },
        ],
      },
      {
        t: 'exercise',
        prompt:
          'An MCU clocks its UART from 8 MHz with ×16 oversampling and an integer divider. You ask for 115200 baud. What is the baud-rate error, in percent, with the best integer divider? Give the magnitude.',
        hints: [
          'The hardware can only divide by a whole number. Work out what divider would give exactly 115200, then ask what happens to the rate when you round it.',
          'The ideal divider is 8 000 000 / (16 × 115 200) = 4.34, so the nearest integer is 4.',
          'With a divider of 4, the actual baud is 8 000 000 / (16 × 4) = 125 000. The error is (actual − wanted) / wanted.',
        ],
        solution:
          "The ideal divider is 4.34, which rounds to 4. That gives an actual rate of 125 000 baud. The error is (125 000 − 115 200) / 115 200 = **+8.5 %**. That's far outside the budget, so the link cannot work. Your options are a different clock, a UART with a fractional divider or ×8 oversampling, or a rate the clock can make exactly, such as 125 000 or 250 000 baud if the other end allows it.",
        answer: { type: 'number', value: 8.51, tol: 0.2, unit: '%' },
      },
      {
        t: 'exercise',
        prompt: 'How long, in microseconds, is one bit at 57600 baud?',
        hints: [
          'The bit time is the reciprocal of the baud rate.',
          "That's 1 / 57 600 seconds. Multiply by 1 000 000 to get microseconds.",
        ],
        solution: 'The bit time is 1 / 57 600 s = 17.36 µs. A full 8N1 byte is ten of those, which comes to 173.6 µs.',
        answer: { type: 'number', value: 17.36, tol: 0.1, unit: 'µs' },
      },
      {
        t: 'worked',
        title: 'Which standard rates can a 12 MHz clock make?',
        problem:
          'A UART with ×16 oversampling and an integer divider is clocked at 12 MHz. The device at the other end supports 9600, 57600 and 115200 baud. Which of those can you use, keeping this end within about ±2 % as the rule above suggests, and how do you confirm the choice before you rely on it?',
        steps: [
          {
            ask: 'What divider does 9600 need, and what rate do you actually get?',
            md: '12 000 000 / (16 × 9600) = 78.125, which rounds to 78. The actual rate is 12 000 000 / (16 × 78) = 9615.4 baud, an error of **+0.16 %**.',
          },
          {
            ask: 'And 57600?',
            md: '12 000 000 / (16 × 57 600) = 13.02, which rounds to 13. The actual rate is 12 000 000 / (16 × 13) = 57 692.3 baud, again **+0.16 %**.',
          },
          {
            ask: 'And 115200?',
            md: '12 000 000 / (16 × 115 200) = 6.51. A divider of 7 gives 107 142.9 baud (**−6.99 %**), and 6 gives 125 000 baud (**+8.51 %**). Neither is anywhere near ±2 %, so 115200 is out with this clock.',
          },
          {
            ask: 'You pick 57600. What do you measure before you trust it?',
            md: 'Capture the first bytes this end transmits on a logic analyser and measure a single-bit pulse. You expect 1 / 57 692.3 s ≈ **17.33 µs**. If the measured bit is far from that, the clock or the divider is not what you assumed, and you have found out on the bench instead of in the field.',
          },
        ],
        takeaway:
          'For each candidate rate: divide, round, recompute the actual rate, and compare the error with the budget. The fastest rate that passes is the one to use, and one measured bit time confirms it.',
      },
      `## Why crystals matter
So far we've blamed the divider. The divider error is only half of the budget, though. The other half is the oscillator that feeds it, and there are two common kinds:

- A **quartz crystal** is typically accurate to tens of parts per million. 50 ppm is 0.005 %, which is irrelevant to a UART.
- An **internal RC oscillator** is far less accurate, and it moves with temperature and supply voltage. Factory-trimmed ones are often specified at around a percent at room temperature and worse across the full temperature range. The exact figure is in the clock section of your chip's datasheet.

Two devices running from RC oscillators can each be inside their own specification and still be too far apart for a UART. An RC oscillator's drift with temperature is also how a marginal link gets worse as a board warms up, which was the last part of the puzzle at the start of this lesson.

So if a design must use a UART and has no crystal, check the oscillator's tolerance **over temperature** against the ±2 % rule. The alternative is to have one side measure the other's bit time and adapt, which is called auto-baud.`,
      {
        t: 'worked',
        title: 'Checking an 8E1 link with an RC-clocked sender',
        problem:
          'A sensor sends 8E1 frames (start, 8 data bits, even parity, 1 stop). Its internal RC oscillator is specified at ±1 % over its temperature range, and its divider adds −0.5 % at the chosen rate. The receiver runs from a crystal, and its divider gives +0.16 %. Does the link stay inside the budget, including the 1/16-bit uncertainty of start-edge detection?',
        steps: [
          {
            ask: 'Where does the last sample of the frame land?',
            md: 'At the middle of the stop bit: 1 start + 8 data + 1 parity + 0.5 = **10.5 bit times** after the start edge.',
          },
          {
            ask: 'What mismatch does that frame allow?',
            md: 'Ideally 0.5 / 10.5 = 4.76 %. Allowing up to 1/16 bit for start-edge detection leaves (0.5 − 0.0625) / 10.5 = **4.17 %**.',
          },
          {
            ask: 'What is the worst-case mismatch between the two ends?',
            md: 'The sender can be as slow as −1 % − 0.5 % = −1.5 %. The receiver is fast by +0.16 %. In opposite directions they add: 1.5 % + 0.16 % = **1.66 %**. (The sender at its fast extreme is +1 % − 0.5 % = +0.5 %, which is a smaller mismatch.) Each end is also inside the ±2 % rule.',
          },
          {
            ask: 'How far does the last sample drift, and what margin is left?',
            md: '1.66 % of 10.5 bit times is 0.174 bit, against 0.4375 bit allowed. That leaves about 0.26 bit for edge effects, which is comfortable.',
          },
        ],
        takeaway:
          "Add the worst-case errors of both ends in opposite directions, and compare the total with the budget for the frame format you actually use. Then confirm it by measuring the sender's bit time on a development unit at the cold and hot ends of its range.",
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Changing the baud rate of a device you reach over that link',
        md: "If a device's only console is the UART you are reconfiguring, a wrong baud rate or clock setting cuts you off from it. On an installed device that can mean a site visit.\n\n- Make the new rate provisional: the device switches, waits for a message at the new rate, and falls back to the old rate if none arrives within a few seconds.\n- Make sure you have a second way in (another port, or a reset to a known default) before you try it.\n- Change one end at a time on a bench pair first, and measure the new bit time on a logic analyser before you trust it.\n- A change of clock source moves every peripheral divided from that clock, not only the UART, so recheck the other buses as well.",
      },
      {
        t: 'widget',
        name: 'uart-terminal',
        props: { baud: 9600, format: '8N1', peer: 'sensor' },
        caption:
          'The simulated sensor has its own settings. Change your baud rate a little at a time. Note at what mismatch the first errors appear, and in which characters.',
      },
      {
        t: 'widget',
        name: 'logic-analyzer',
        props: { capture: 'uart-unknown-baud' },
        caption:
          'Nothing tells you the baud rate of this capture, so you have to measure it. Find the narrowest pulse, measure it with the cursors, and take the reciprocal.',
      },
      {
        t: 'callout',
        kind: 'note',
        title: 'Finding an unknown baud rate',
        md: 'In a long enough capture, the shortest low or high pulse is one bit time (a single 0 between 1s, or the reverse). Measure it and compute 1 / t.\n\nThen pick the nearest **standard** rate: 9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600. A measured 8.7 µs is 115200, not "114 943".\n\nIf the result isn\'t near any standard rate, you may have measured two bits, or the device uses a custom rate.',
      },
      {
        t: 'widget',
        name: 'protocol-debug',
        props: { scenario: 'baud-mismatch' },
        caption: 'This device prints readable text for some people and garbage for others. Measure before you guess.',
      },
      `## Why synchronous buses don't have this problem
On SPI and I2C the controller sends a clock edge for every bit. The receiving side has no stopwatch running, so there's nothing to drift. The controller's clock can be 5 % off, or change speed mid-transfer, or stop for a second between two bits, and the transfer is still correct.

This is the single largest practical advantage of a clock wire. It's why cheap sensors without crystals speak I2C or SPI and not UART.

A synchronous bus has a timing requirement of its own, but a different one. The data must be stable for a short time around each clock edge (the **set-up and hold times**). That limits how *fast* the clock may go, and says nothing about how accurate it must be.

### Clock stretching: flow control on the clock wire
I2C adds one refinement. SCL is open-drain, so the device that is *not* generating the clock can still hold it low.

A slow peripheral uses that when it needs time, for example to finish a conversion: it keeps SCL low after a bit. The controller releases SCL, sees that it hasn't risen, and waits. This is **clock stretching**, and it amounts to flow control built into the clock wire.

It only works because the controller reads SCL back instead of assuming it went high. A controller that doesn't check (some bit-banged ones, and some hardware ones by configuration) will corrupt transfers with such a peripheral.

## A harder case: the same sensor in two systems
A battery-powered sensor uses its internal RC oscillator, which its datasheet specifies as ±1.5 % from 0 to 50 °C. Its divider gives +0.8 % error at the chosen rate. The receiver is crystal-driven with a fractional divider and negligible error. Is 8N1 safe?

Add up the worst case. The sender can be 1.5 + 0.8 = 2.3 % off, and the receiver contributes nothing. So the mismatch is 2.3 %, against a budget of about 4.6 % before edge effects. That works, with margin.

Now replace the receiver with an identical sensor. Both can be 2.3 % off in opposite directions, which is 4.6 % in total, and the margin is gone.

The same part is fine in one system and marginal in another, because tolerance is a property of the **pair**.`,
    ],
    quiz: [
      {
        q: 'A UART is clocked at 16 MHz with ×16 oversampling and an integer divider. Which requested rate will have the larger percentage error?',
        kind: 'concept',
        choices: [
          {
            t: '115200: its ideal divider is small, so rounding changes it by a large fraction',
            ok: true,
            why: 'Compare the two roundings. Going from 8.68 to 9 changes the divider by 3.7 %. Going from 104.17 to 104 changes it by 0.16 %.',
          },
          {
            t: '9600: slower rates accumulate more drift over the longer duration of each bit',
            why: "Drift is measured in fractions of a bit, so it doesn't depend on how long a bit is. What matters is how much the rounding changes the divider in relative terms.",
          },
          {
            t: 'Both the same, since the error comes from the oscillator and that is unchanged',
            why: 'The oscillator is the same, but the divider is a different integer in each case, and rounding hurts a small integer far more than a large one.',
          },
        ],
      },
      {
        q: 'For 8N1 the last sample is taken 9.5 bit times after the start edge. What does this imply about a 9-data-bit frame with parity and two stop bits?',
        kind: 'concept',
        choices: [
          {
            t: 'It tolerates less mismatch: drift builds up over more bit times',
            ok: true,
            why: 'The allowed drift is still half a bit, but now it is divided by a longer distance to the last sample. That makes the percentage budget smaller.',
          },
          {
            t: 'It tolerates more mismatch: the extra stop bit gives the receiver time to recover',
            why: 'A second stop bit adds idle time between frames. The receiver still has to sample every earlier bit correctly, using the same free-running clock.',
          },
          {
            t: 'It tolerates the same mismatch: only the baud rate sets the budget, not the frame',
            why: 'The budget is a fraction of a bit spread across the length of the frame. So the number of bits in the frame sets it directly.',
          },
        ],
      },
      {
        q: 'Text from a device is mostly readable, but some characters are wrong and the errors increase when the device warms up. What is the most likely cause?',
        kind: 'circuit',
        choices: [
          {
            t: 'The baud rates are marginally matched and one oscillator drifts when warm',
            ok: true,
            why: "A marginal mismatch corrupts only some frames, which fits the mostly readable text. An RC oscillator's frequency shifts with temperature, and that pushes the link over the edge as it warms.",
          },
          {
            t: 'TX and RX are swapped, and the fault shows more as the connector warms up',
            why: "Swapped data lines give you no communication at all. They can't produce text that is mostly correct.",
          },
          {
            t: 'The frame format is 7E1 on one side and 8N1 on the other, which corrupts some characters',
            why: "A format mismatch gets the same characters wrong every time, and it doesn't depend on temperature.",
          },
        ],
      },
      {
        q: 'Why can an SPI controller use an inaccurate RC oscillator where a UART could not?',
        kind: 'arch',
        choices: [
          {
            t: "The peripheral samples on the controller's clock edges, so only one clock is involved",
            ok: true,
            why: "When the timing is delivered on a wire, the receiving side has no clock of its own to disagree with it. The clock's absolute frequency and its stability don't affect correctness.",
          },
          {
            t: 'SPI resynchronises at every byte like a UART, but its bytes are too short to drift far',
            why: "SPI doesn't resynchronise, because it never free-runs in the first place. Every bit has its own edge from the controller.",
          },
          {
            t: "SPI peripherals contain their own crystals, so the controller's accuracy is irrelevant",
            why: "Most SPI peripherals have no oscillator involved in the bus timing at all. They're clocked by SCLK.",
          },
        ],
      },
      {
        q: 'The narrowest pulse in a UART capture measures 26 µs. What baud rate should you try first?',
        kind: 'concept',
        choices: [
          {
            t: '38400',
            ok: true,
            why: 'Take the reciprocal: 1 / 26 µs ≈ 38 460 baud. The nearest standard rate to that is 38400.',
          },
          {
            t: '19200',
            why: 'At 19200 baud a bit lasts 52 µs. A 26 µs pulse would be half a bit, and a UART never produces one.',
          },
          {
            t: '26000',
            why: "The number of microseconds isn't the baud rate. Take the reciprocal of the bit time, and then pick the nearest standard rate.",
          },
          {
            t: '115200',
            why: 'At 115200 a bit lasts 8.7 µs, so a 26 µs pulse would be three bits. If that were the rate, shorter single-bit pulses would appear elsewhere in the capture.',
          },
        ],
      },
      {
        q: 'An I2C controller releases SCL and immediately drives the next data bit without checking the line. A peripheral that stretches the clock is added to the bus. What happens?',
        kind: 'arch',
        choices: [
          {
            t: 'The controller moves on while the peripheral still holds SCL low, and data is corrupted',
            ok: true,
            why: "Clock stretching only works if the controller reads SCL back and waits for it to rise. This controller doesn't, so the two devices lose step.",
          },
          {
            t: 'The peripheral is damaged by contention when both devices drive SCL to different levels',
            why: 'SCL is open-drain, so one device releasing it while another pulls it low causes no contention. Whatever goes wrong here is logical, and nothing is harmed electrically.',
          },
          {
            t: 'Nothing changes: the pull-up resistor makes the controller wait until SCL has risen',
            why: 'The pull-up only supplies the high level once everyone has released the line. It has no way to make the controller wait.',
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ 4
  {
    id: 'proto-i2c',
    title: 'I2C: two wires, many devices',
    minutes: 65,
    summary:
      'I2C from the wires up: open-drain lines, start and stop conditions, addresses and ACKs, the register-pointer convention, and how to size the pull-ups.',
    skills: ['proto-i2c-read', 'proto-i2c-pullup'],
    blocks: [
      `## What I2C is for
Picture a board with a temperature sensor, a real-time clock, an EEPROM and a small display. How many pins does it take to talk to all four? With UARTs you need four ports and eight pins. With SPI you need three shared wires plus four chip selects.

**I2C** connects all four devices with two pins. It does that by putting every device on the same two wires and giving each one an **address**, so the controller can say which device it's talking to. That makes it a good fit for a board with several slow chips and few free pins.

The name stands for inter-integrated circuit. You'll also see it written I²C or IIC, and some vendors call it TWI.

## The two wires
- **SDA**: serial data, bidirectional.
- **SCL**: serial clock, driven by the controller.

Both are **open-drain**, with one pull-up resistor each, and every device connects straight to both lines. Recall from the first lesson what open-drain gives you: nobody ever drives high. So the controller and a peripheral can take turns on SDA with no direction-control signal, and two devices driving at once can't damage each other.

There are two roles on the bus. The device that starts transfers and generates SCL is the **controller**. The devices that respond to an address are **targets**. Older documents say master and slave, and the roles lesson covers the naming.

## The two rules of the wire
Two rules define everything else:

1. **While SCL is high, SDA must not change** during normal data transfer. The receiver reads SDA while SCL is high, and the sender changes SDA only while SCL is low.
2. Rule 1 is broken deliberately in exactly two places, and that's how frames are marked:
   - **START (S)**: SDA falls while SCL is high.
   - **STOP (P)**: SDA rises while SCL is high.

Why mark frames by breaking a rule? Because these two patterns can't occur inside data. So every device can find the beginning of a transaction at any time, even if it was powered up in the middle of one.`,
      {
        t: 'figure',
        svg: i2cSvg,
        caption:
          'START, three data bits and STOP. Inside the dashed boxes SDA changes while SCL is high. Everywhere else it changes only while SCL is low.',
      },
      `## What happens in one transaction
Everything on I2C is sent in units of 9 clocks: 8 bits from the sender, **most significant bit first**, then one bit from the receiver. A whole transaction goes like this:

1. **START.**
2. **Address byte**: 7 address bits, then the **R/W bit**. A 0 means the controller will write, and a 1 means the controller will read.
3. **ACK**: on the 9th clock the controller releases SDA. The addressed target pulls SDA **low** to acknowledge. If nobody has that address, nobody pulls, the pull-up keeps SDA high, and the controller reads a **NACK** (not acknowledge).
4. **Data bytes**, each followed by an acknowledge bit from whoever is *receiving* it.
5. **STOP.**

Why is ACK a 0 and NACK a 1, and not the other way round? It follows from the open-drain bus. "Nobody answered" and "NACK" are the same electrical state: a released line. So detecting a missing device needs no special logic at all.

Step 4 has a consequence that catches people out. During a **read**, the controller is the receiver, so the controller is the one sending the ACKs. It ACKs every byte after which it wants more, and it **NACKs the last byte**. That NACK tells the target to stop driving SDA, which leaves the line free for the controller to issue STOP.

### Address byte arithmetic
The 7-bit address sits in the top seven bits of the first byte, with the R/W bit below it. So to find what a device at address 0x48 looks like on the wire, shift the address left by one and put the direction in bit 0:

- For a write: (0x48 << 1) | 0 = **0x90**
- For a read: (0x48 << 1) | 1 = **0x91**

Datasheets and logic analysers quote either form, so you need to tell which one you're looking at. If a datasheet lists two addresses that differ by one ("0x90 write / 0x91 read"), it's giving the 8-bit form, and the address you pass to most drivers is half of that.`,
      {
        t: 'predict',
        q: 'A controller sends START and then the byte 0xA1. What has it just asked for?',
        choices: [
          {
            t: 'A read from the device at 7-bit address 0x50',
            ok: true,
            why: 'Write the byte in binary: 0xA1 = 1010 0001. The top seven bits are 101 0000 = 0x50, and the last bit is 1, which means read.',
          },
          {
            t: 'A write to the device at address 0xA1',
            why: 'An address byte holds only seven bits of address. Its lowest bit is the direction, so the 8-bit value on the wire is never the address itself.',
          },
          {
            t: 'A write to the device at 7-bit address 0x50',
            why: 'The address is right. The direction is where this goes wrong: the least significant bit of the byte is 1, and 1 selects reading.',
          },
          {
            t: 'A read from the device at address 0x21',
            why: 'That takes the low seven bits of the byte. The address is in the high seven, with the direction bit at the bottom.',
          },
        ],
        reveal:
          'To split an address byte, shift right by one for the address and look at bit 0 for the direction. Here 0xA1 >> 1 = 0x50, and bit 0 = 1 = read. 0x50 is the usual base address of 24-series serial EEPROMs.',
      },
      {
        t: 'figure',
        caption:
          'The first byte of a write to 0x48: seven address bits, most significant first, then R/W = 0, so the byte on the wire is 0x90. The ninth clock belongs to the acknowledge from the target.',
        svg: `<svg viewBox="0 0 640 190" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Bit layout of an I2C address byte and acknowledge">
  <text x="50" y="24" fill="currentColor">First byte of a write to 0x48, then the acknowledge</text>
  <text x="80" y="52" fill="var(--muted)" font-size="13" text-anchor="middle">A6</text>
  <text x="140" y="52" fill="var(--muted)" font-size="13" text-anchor="middle">A5</text>
  <text x="200" y="52" fill="var(--muted)" font-size="13" text-anchor="middle">A4</text>
  <text x="260" y="52" fill="var(--muted)" font-size="13" text-anchor="middle">A3</text>
  <text x="320" y="52" fill="var(--muted)" font-size="13" text-anchor="middle">A2</text>
  <text x="380" y="52" fill="var(--muted)" font-size="13" text-anchor="middle">A1</text>
  <text x="440" y="52" fill="var(--muted)" font-size="13" text-anchor="middle">A0</text>
  <text x="500" y="52" fill="var(--muted)" font-size="13" text-anchor="middle">R/W</text>
  <text x="560" y="52" fill="var(--muted)" font-size="13" text-anchor="middle">ACK</text>
  <rect x="50" y="60" width="420" height="40" fill="var(--surface)" stroke="currentColor"/>
  <path d="M110 60 L110 100 M170 60 L170 100 M230 60 L230 100 M290 60 L290 100 M350 60 L350 100 M410 60 L410 100" stroke="currentColor"/>
  <rect x="470" y="60" width="60" height="40" fill="var(--surface)" stroke="var(--sig2)" stroke-width="2"/>
  <rect x="530" y="60" width="60" height="40" fill="none" stroke="var(--sig3)" stroke-width="2" stroke-dasharray="4 3"/>
  <text x="80" y="86" fill="currentColor" text-anchor="middle">1</text>
  <text x="140" y="86" fill="currentColor" text-anchor="middle">0</text>
  <text x="200" y="86" fill="currentColor" text-anchor="middle">0</text>
  <text x="260" y="86" fill="currentColor" text-anchor="middle">1</text>
  <text x="320" y="86" fill="currentColor" text-anchor="middle">0</text>
  <text x="380" y="86" fill="currentColor" text-anchor="middle">0</text>
  <text x="440" y="86" fill="currentColor" text-anchor="middle">0</text>
  <text x="500" y="86" fill="currentColor" text-anchor="middle">0</text>
  <text x="560" y="86" fill="currentColor" text-anchor="middle">0</text>
  <path d="M50 108 L50 114 L470 114 L470 108" fill="none" stroke="currentColor"/>
  <text x="260" y="134" fill="currentColor" font-size="13" text-anchor="middle">7-bit address 0x48</text>
  <text x="560" y="122" fill="var(--muted)" font-size="13" text-anchor="middle">from target</text>
  <path d="M50 146 L50 152 L530 152 L530 146" fill="none" stroke="currentColor"/>
  <text x="290" y="174" fill="currentColor" font-size="13" text-anchor="middle">byte on the wire: (0x48 &lt;&lt; 1) | 0 = 0x90</text>
</svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: 'A pressure sensor\'s datasheet gives its address as "0xEC (write) / 0xED (read)". Your driver, like ESP-IDF\'s, takes the 7-bit form. Which value do you pass?',
            kind: 'concept',
            choices: [
              {
                t: '0x76',
                ok: true,
                why: 'Two values that differ by one are the 8-bit forms with R/W = 0 and 1. Shift either right by one: 0xEC >> 1 = 0x76. The driver adds the direction bit itself.',
              },
              {
                t: '0xEC',
                why: 'That is the 8-bit write form. The driver would shift it left again, lose the top bit and put 0xD8 on the wire, so nothing would answer.',
              },
              {
                t: '0xED',
                why: 'That is the 8-bit read form, with the direction bit already included. The driver appends its own direction bit, so the value it takes has none.',
              },
              {
                t: '0x6C',
                why: 'That keeps the low seven bits of 0xEC. The address is the top seven bits, so the byte has to be shifted, not masked.',
              },
            ],
          },
        ],
      },
      `## What the data bytes mean: the register-pointer convention
The I2C specification says nothing about what the data bytes mean. That's left to each device. In practice nearly every sensor uses the same convention on top:

- The device contains numbered **registers** and an internal **register pointer** that remembers which register comes next.
- The first data byte of a **write** sets the pointer. Further bytes in the same write are stored at the pointer, which then usually increments.
- A **read** returns bytes starting at the current pointer.

So reading register 0x00 of a temperature sensor at address 0x48 takes two phases: a write of one byte (the pointer), then a read.

What goes between the two phases? You don't want a STOP there. A STOP releases the bus, and on a bus with more than one controller that lets another controller in before you've done your read. So the controller issues a second START without a STOP first. That's a **repeated start (Sr)**.`,
      {
        t: 'ascii',
        caption:
          'Reading two bytes from register 0x00 of a device at 0x48. Upper-case letters are driven by the controller, and lower-case letters by the target.',
        text: `S  1001000 0  a   00000000  a   Sr  1001000 1  a   dddddddd  A   dddddddd  N   P
|  addr 0x48 W ack  pointer  ack  |  addr 0x48 R ack  byte 1   ACK  byte 2   NACK |
START         = 0x90 = 0x00       repeated     = 0x91       controller      last  STOP
                                  start                     wants more      byte`,
      },
      {
        t: 'widget',
        name: 'i2c-visualizer',
        props: { device: 'tmp102' },
        caption: 'Step through a temperature read. At each ninth clock, say who is driving SDA before you look.',
      },
      `### Worked example: a TMP102-style temperature sensor
Texas Instruments' TMP102 is a typical small I2C sensor. With its address pin tied to ground it answers at 0x48, and its temperature register is at pointer 0x00.

In its default mode the reading is a 12-bit two's-complement number. It's left-justified in two bytes, most significant byte first, and one count equals 0.0625 °C. (Confirm these against the current datasheet before designing with the part.)

Suppose the two bytes you read back are 0x19 and 0x80. Let's turn them into a temperature.

- Combine them, MSB first: 0x1980.
- The 12-bit value is left-justified in 16 bits, so the bottom four bits aren't part of it. Shift right by 4: 0x198 = 408.
- Multiply by the size of one count: 408 × 0.0625 °C = **25.5 °C**.

Those three steps contain three decisions: byte order, alignment and scale. I2C defines none of them. They all come from the datasheet's register description, and if you get one wrong you get a wrong temperature that still looks plausible.`,
      {
        t: 'code',
        lang: 'c',
        status: 'idf-checked',
        caption:
          "Here is the same read done with ESP-IDF's I2C controller driver (every call, type and field checked against the ESP-IDF v6.1 headers; not compiled as a whole and not run on a board)",
        code: String.raw`#include "driver/i2c_master.h"

static i2c_master_dev_handle_t tmp;

void tmp_init(void)
{
    const i2c_master_bus_config_t bus_cfg = {
        .i2c_port = I2C_NUM_0,
        .sda_io_num = 21,
        .scl_io_num = 22,
        .clk_source = I2C_CLK_SRC_DEFAULT,
        .glitch_ignore_cnt = 7,
    };
    i2c_master_bus_handle_t bus;
    ESP_ERROR_CHECK(i2c_new_master_bus(&bus_cfg, &bus));

    const i2c_device_config_t dev_cfg = {
        .dev_addr_length = I2C_ADDR_BIT_LEN_7,
        .device_address  = 0x48,            /* 7-bit form */
        .scl_speed_hz    = 100000,
    };
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus, &dev_cfg, &tmp));
}

/* Returns the temperature in units of 1/16 degree C. */
esp_err_t tmp_read(int16_t *sixteenths)
{
    const uint8_t pointer = 0x00;
    uint8_t raw[2];
    esp_err_t err = i2c_master_transmit_receive(tmp, &pointer, 1, raw, 2, 100);
    if (err != ESP_OK) return err;          /* NACK or timeout: no such device, or bus fault */
    *sixteenths = (int16_t)((raw[0] << 8) | raw[1]) >> 4;
    return ESP_OK;
}`,
        explain: [
          {
            lines: '7-13',
            md: "This struct selects the I2C peripheral and its pins. The driver configures both pins as open-drain. The code assumes you've fitted external pull-up resistors. The driver can switch on the internal ones (`.flags.enable_internal_pullup`), but they are too weak to rely on at anything but short, slow buses. `glitch_ignore_cnt` is the width, in peripheral clock cycles, of the spikes the input filter removes.",
          },
          {
            lines: '17-21',
            md: 'You give the address in 7-bit form. The driver does the address-byte arithmetic for you: it shifts the address and appends the R/W bit. `scl_speed_hz` sets the SCL frequency for this device.',
          },
          {
            lines: '30',
            md: 'This one call produces the whole sequence in the diagram above: START, address+W, pointer byte, repeated START, address+R, two data bytes with ACK then NACK, STOP. The last argument is a timeout in milliseconds.',
          },
          {
            lines: '31',
            md: "An error here usually means the address byte wasn't acknowledged. Treat that as a normal run-time condition, because sensors get unplugged.",
          },
          {
            lines: '32',
            md: "This is the worked example in one line: assemble the bytes MSB first, cast to a signed 16-bit type, then shift right by 4. The cast matters for temperatures below zero. Shifting a negative signed value right is implementation-defined in C, and on the compilers used for these chips it's an arithmetic shift, which preserves the sign.",
          },
        ],
      },
      {
        t: 'check',
        questions: [
          {
            q: 'With the TMP102-style format above, a read returns 0xFF and then 0x00. What does `tmp_read` store in `*sixteenths`, and what temperature is that?',
            kind: 'code',
            code: '*sixteenths = (int16_t)((raw[0] << 8) | raw[1]) >> 4;',
            lang: 'c',
            choices: [
              {
                t: '−16, which is −1.0 °C',
                ok: true,
                why: '(raw[0] << 8) | raw[1] = 0xFF00, which the cast makes −256. An arithmetic shift right by 4 gives −16, and −16 × 0.0625 °C = −1.0 °C.',
              },
              {
                t: '4080, which is 255 °C',
                why: 'That treats the 12-bit value as unsigned. The cast to int16_t makes 0xFF00 negative before the shift, which is exactly why the cast is there.',
              },
              {
                t: '−256, which is −16.0 °C',
                why: 'That is the 16-bit value before the shift. The bottom four bits are not part of the reading, so the value has to be shifted right by 4 first.',
              },
            ],
          },
        ],
      },
      {
        t: 'widget',
        name: 'i2c-visualizer',
        props: { device: 'eeprom' },
        caption:
          'This is an EEPROM write followed by a read-back. Find the repeated start. Then watch what the device does if you address it again immediately after the write.',
      },
      {
        t: 'callout',
        kind: 'note',
        title: 'Why an EEPROM stops answering after a write',
        md: "After the STOP that ends a write, a serial EEPROM spends some milliseconds programming its cells. That's the write-cycle time in its datasheet. During that time it doesn't acknowledge its address.\n\nThat NACK is not a fault. The standard way to handle it is **acknowledge polling**: keep sending START + address until the device ACKs again.",
      },
      `## Electrical design: sizing the pull-ups
Every I2C bus needs pull-up resistors, and you have to choose their value. It's a design decision with a lower limit and an upper limit, and both come from the I2C specification (NXP UM10204).

**Lower limit: do not ask a device to sink more than it can.** When a device pulls the line low, current flows from the supply through the resistor and into that device. The current is (V_DD − V_OL) / R_p, so a smaller resistor means more current. Standard-mode and Fast-mode devices are specified to sink 3 mA while keeping the line at or below 0.4 V. That fixes the smallest resistor you may use:

**R_p(min) = (V_DD − V_OL(max)) / I_OL = (3.3 V − 0.4 V) / 3 mA ≈ 967 Ω**

**Upper limit: the line must rise fast enough.** Remember that nothing drives an open-drain line high. The rising edge is the pull-up charging the bus capacitance C_b, which is the sum of every pin, pad, trace and centimetre of cable. A bigger resistor charges it more slowly.

The specification measures rise time from 30 % to 70 % of V_DD, and an RC curve takes 0.8473 × R × C to cover that span. Setting that equal to the longest rise time allowed gives the largest resistor you may use:

**R_p(max) = t_r(max) / (0.8473 × C_b)**

The limits for each mode are in this table.

| Mode | Bit rate | t_r(max) | Sink current | C_b(max) |
|---|---|---|---|---|
| Standard-mode | 100 kbit/s | 1000 ns | 3 mA | 400 pF |
| Fast-mode | 400 kbit/s | 300 ns | 3 mA | 400 pF |
| Fast-mode Plus | 1 Mbit/s | 120 ns | 20 mA | 550 pF |

### Worked example: pull-ups for a 3.3 V Fast-mode bus
Take a 3.3 V Fast-mode bus with an estimated 100 pF of capacitance. We need both limits:

- R_p(min) = 2.9 V / 3 mA = 967 Ω
- R_p(max) = 300 ns / (0.8473 × 100 pF) = 3.54 kΩ

Any value between those two satisfies the specification, and 2.2 kΩ is a comfortable standard value.

What about the familiar 4.7 kΩ? On this bus at 100 kbit/s it's fine, because the limit there is 1000 ns / (0.8473 × 100 pF) = 11.8 kΩ. At 400 kbit/s it's out of specification: it gives a rise time of 0.8473 × 4.7 kΩ × 100 pF ≈ 400 ns against a 300 ns limit. A bus like that often still works on the bench, which is why the mistake survives until a cable or a second device is added.

Now push the capacitance up. At 400 pF, the Fast-mode upper limit is 885 Ω, which is below the lower limit of 967 Ω. No resistor works. That bus needs less capacitance, a lower speed, or a bus buffer.

One more thing to watch: there is exactly **one** pull-up per line for the whole bus. Breakout boards often each carry their own. Plug in four and you have four resistors in parallel, and the combined value may fall below the lower limit.`,
      {
        t: 'figure',
        caption:
          'The usable pull-up window for a 3.3 V Fast-mode bus, plotted from the two formulas above (computed, not measured): above the curve the edges rise too slowly, below 967 Ω devices must sink too much current, and past about 366 pF no value works.',
        svg: `<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Graph of the I2C pull-up resistor window against bus capacitance">
  <polygon points="139,33 145,52 152,67 158,80 165,91 171,100 178,108 184,115 191,121 197,127 204,131 210,136 230,147 249,155 269,162 288,167 308,172 327,176 347,179 366,182 386,184 405,186 425,188 444,190 464,191 483,193 503,194 522,195 542,196 556,197 138,197" fill="var(--ok)" fill-opacity="0.2" stroke="none"/>
  <path d="M139 33 L145 52 L152 67 L158 80 L165 91 L171 100 L178 108 L184 115 L191 121 L197 127 L204 131 L210 136 L230 147 L249 155 L269 162 L288 167 L308 172 L327 176 L347 179 L366 182 L386 184 L405 186 L425 188 L444 190 L464 191 L483 193 L503 194 L522 195 L542 196 L561 197 L581 198 L600 199" fill="none" stroke="var(--sig1)" stroke-width="2.5"/>
  <line x1="80" y1="197" x2="600" y2="197" stroke="var(--sig2)" stroke-width="2" stroke-dasharray="6 4"/>
  <path d="M80 30 L80 220 L600 220" fill="none" stroke="currentColor"/>
  <path d="M210 220 L210 225 M340 220 L340 225 M470 220 L470 225 M600 220 L600 225 M75 172.5 L80 172.5 M75 125 L80 125 M75 77.5 L80 77.5 M75 30 L80 30" stroke="currentColor"/>
  <text x="80" y="240" fill="var(--muted)" font-size="13" text-anchor="middle">0</text>
  <text x="210" y="240" fill="var(--muted)" font-size="13" text-anchor="middle">100</text>
  <text x="340" y="240" fill="var(--muted)" font-size="13" text-anchor="middle">200</text>
  <text x="470" y="240" fill="var(--muted)" font-size="13" text-anchor="middle">300</text>
  <text x="590" y="240" fill="var(--muted)" font-size="13" text-anchor="middle">400 pF</text>
  <text x="340" y="257" fill="currentColor" font-size="13" text-anchor="middle">bus capacitance C_b</text>
  <text x="70" y="224" fill="var(--muted)" font-size="13" text-anchor="end">0</text>
  <text x="70" y="177" fill="var(--muted)" font-size="13" text-anchor="end">2 k</text>
  <text x="70" y="130" fill="var(--muted)" font-size="13" text-anchor="end">4 k</text>
  <text x="70" y="82" fill="var(--muted)" font-size="13" text-anchor="end">6 k</text>
  <text x="70" y="35" fill="var(--muted)" font-size="13" text-anchor="end">8 kΩ</text>
  <text x="200" y="60" fill="currentColor" font-size="13">R_p(max) = 300 ns / (0.8473 × C_b)</text>
  <circle cx="210" cy="108" r="5" fill="var(--bad)"/>
  <text x="222" y="104" fill="currentColor" font-size="13">4.7 kΩ at 100 pF: rise ≈ 400 ns, too slow</text>
  <text x="330" y="192" fill="currentColor" font-size="13" text-anchor="middle">usable</text>
  <text x="556" y="170" fill="currentColor" font-size="13" text-anchor="end">window closes near 366 pF</text>
  <text x="600" y="213" fill="currentColor" font-size="13" text-anchor="end">R_p(min) ≈ 967 Ω</text>
</svg>`,
      },
      {
        t: 'exercise',
        prompt:
          'A 3.3 V I2C bus must run in Fast-mode (400 kbit/s, t_r ≤ 300 ns). You estimate the bus capacitance at 200 pF. What is the **largest** pull-up resistance that meets the rise-time limit, in ohms?',
        hints: [
          'Start by asking which of the two limits a *large* resistor threatens: the current a device must sink, or the time the line takes to rise?',
          "It's the rise time, so use R_p(max) = t_r / (0.8473 × C_b). Keep the units straight: 300 ns = 300 × 10⁻⁹ s, and 200 pF = 200 × 10⁻¹² F.",
          'Putting the numbers in: 300e-9 / (0.8473 × 200e-12) = 300e-9 / 169.5e-12.',
        ],
        solution:
          "R_p(max) = 300 ns / (0.8473 × 200 pF) ≈ **1770 Ω**. The lower limit at 3.3 V is still R_p(min) ≈ 967 Ω, so the usable window is roughly 1.0 kΩ to 1.7 kΩ, and 1.5 kΩ is a standard value inside it. Compare this with the worked example: doubling the capacitance halved the upper limit. That's why long I2C cables don't work at speed.",
        answer: { type: 'number', value: 1770, tol: 30, unit: 'Ω' },
      },
      {
        t: 'exercise',
        prompt:
          'On a 5 V Standard-mode bus, what is the **smallest** allowed pull-up resistance, in ohms? (Devices sink 3 mA at V_OL = 0.4 V.)',
        hints: [
          'A *small* resistor lets more current flow into the device that is pulling low. What sets a limit on that current?',
          'When a device pulls low, the resistor has V_DD − V_OL across it, and the device is only specified to sink 3 mA.',
          "That's (5.0 − 0.4) V / 0.003 A.",
        ],
        solution:
          "R_p(min) = 4.6 V / 3 mA ≈ **1533 Ω**. Anything smaller would force a device to sink more than the 3 mA it's specified for, and then its low level could rise above the valid threshold.",
        answer: { type: 'number', value: 1533, tol: 20, unit: 'Ω' },
      },
      {
        t: 'check',
        questions: [
          {
            q: 'A short 3.3 V Fast-mode bus has about 50 pF of capacitance. Which of these pull-up values meets both limits?',
            kind: 'circuit',
            choices: [
              {
                t: '4.7 kΩ',
                ok: true,
                why: 'Here R_p(max) = 300 ns / (0.8473 × 50 pF) ≈ 7.1 kΩ and R_p(min) ≈ 967 Ω, and 4.7 kΩ sits between them. The value that was too slow at 100 pF is fine on this smaller bus, because the upper limit depends on capacitance.',
              },
              {
                t: '0.68 kΩ',
                why: 'That is below the 967 Ω minimum. A device pulling low would have to sink 2.9 V / 680 Ω ≈ 4.3 mA, more than the 3 mA it is specified for.',
              },
              {
                t: '10 kΩ',
                why: 'The rise time would be 0.8473 × 10 kΩ × 50 pF ≈ 424 ns, over the 300 ns Fast-mode limit.',
              },
              {
                t: '22 kΩ',
                why: 'The rise time would be 0.8473 × 22 kΩ × 50 pF ≈ 932 ns, about three times the 300 ns Fast-mode limit.',
              },
            ],
          },
        ],
      },
      {
        t: 'worked',
        title: 'Adding breakout boards to a working bus',
        problem:
          'A 3.3 V Fast-mode bus has 2.2 kΩ pull-ups on the controller board and about 150 pF of capacitance with everything connected. You want to add breakout boards that each carry their own 4.7 kΩ pull-ups. How many can you plug in before the bus leaves the specification, and what do you do about it?',
        steps: [
          {
            ask: 'What window do the two limits give for this bus?',
            md: 'R_p(min) = 2.9 V / 3 mA ≈ 967 Ω, as before. R_p(max) = 300 ns / (0.8473 × 150 pF) ≈ **2.36 kΩ**.',
          },
          {
            ask: 'With one breakout fitted, what is the combined pull-up?',
            md: '2.2 kΩ in parallel with 4.7 kΩ is (2.2 × 4.7) / (2.2 + 4.7) kΩ ≈ **1.50 kΩ**. That is inside the window.',
          },
          {
            ask: 'With a second, and then a third?',
            md: 'A second gives 1.50 kΩ ∥ 4.7 kΩ ≈ **1.14 kΩ**, still above 967 Ω. A third gives 1.14 kΩ ∥ 4.7 kΩ ≈ **915 Ω**, below the minimum: a device pulling low would have to sink more than 3 mA.',
          },
          {
            ask: 'What is the safe way to add the third board?',
            md: 'Disable the extra pull-ups so that only one set serves the bus. Many breakouts provide a jumper for this; otherwise the resistors have to come off. With the power off, a resistance measurement from SDA to the supply rail gives a rough check of the combined value (other parts on the boards can skew it). Then check the rising edge on a scope.',
          },
        ],
        takeaway:
          'Parallel pull-ups only ever lower the total. Work out the combined value every time a board joins the bus, and keep it inside the window set by the sink-current limit and the rise-time limit.',
      },
      {
        t: 'widget',
        name: 'protocol-debug',
        props: { scenario: 'no-pullups' },
        caption: 'On this bus every address is NACKed. Look at the shape of the edges as well as the decoded bytes.',
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Relying on internal pull-ups',
        md: "A microcontroller's internal pull-ups are typically tens of kilohms. Put that into the rise-time formula with even 50 pF of bus capacitance and you get rise times of microseconds, far beyond the 300 ns Fast-mode limit. The waveform turns into shark fins that never reach a clean high level.\n\nA bus like that may work at 100 kHz on a short bench set-up and fail when a second device or a longer wire is added. Fit external resistors, and look at the rising edge on a scope at least once per design.",
      },
      {
        t: 'worked',
        title: 'Working back from a measured rise time',
        problem:
          'On a 3.3 V bus with 2.2 kΩ pull-ups, you measure the SDA rise time from 30 % to 70 % of V_DD on a scope: 420 ns. The bus has to meet Fast-mode (300 ns). Estimate the bus capacitance and choose a new pull-up.',
        steps: [
          {
            ask: 'What capacitance does the measurement imply?',
            md: 'Rearrange t_r = 0.8473 × R × C: C = 420 ns / (0.8473 × 2.2 kΩ) ≈ **225 pF**.',
          },
          {
            ask: 'What is the largest pull-up that gives a 300 ns rise with that capacitance?',
            md: 'R_p(max) = 300 ns / (0.8473 × 225 pF) ≈ **1.57 kΩ**.',
          },
          {
            ask: 'Which standard value do you choose, and does it respect the lower limit?',
            md: '1.5 kΩ gives 0.8473 × 1.5 kΩ × 225 pF ≈ 286 ns, inside the limit but with little margin. 1.2 kΩ gives ≈ 229 ns. It is above the 967 Ω minimum, and a device pulling low sinks 2.9 V / 1.2 kΩ ≈ 2.4 mA, under its 3 mA rating. Choose **1.2 kΩ**.',
          },
          {
            ask: 'What do you check before calling it done?',
            md: 'Fit the new resistors and measure again: the rise time should now be close to 230 ns, and the low level should stay at or below 0.4 V while a device pulls the line down. The calculation is an estimate; the second measurement is the evidence.',
          },
        ],
        takeaway:
          'A measured rise time and the known pull-up give you the bus capacitance, and from there the formulas choose the new resistor. Measure, calculate, change one thing, and measure again.',
      },
      `## Finding devices, and what happens when two share an address
How do you find out what's on a bus? Use the ACK. A **bus scan** sends START + address + STOP for each address in turn and records which ones ACK. The specification reserves addresses 0x00 to 0x07 and 0x78 to 0x7F, which leaves 112 usable 7-bit addresses.`,
      {
        t: 'widget',
        name: 'i2c-visualizer',
        props: { device: 'scan' },
        caption:
          'This is a scan in progress. On the ninth clock, compare an address that is acknowledged with one that is not.',
      },
      `A device's address is fixed by its manufacturer, usually with one to three pins that set the lowest bits. So what if you fit two identical sensors with the same pin setting? Both acknowledge and both drive data, and you read garbage that still looks like valid I2C. This is an **address conflict**.

You have four ways to fix one:

- Set the address pins differently.
- Use a second I2C port.
- Put an I2C multiplexer (such as a TCA9548A-type part) between the controller and the conflicting devices.
- Choose a different part.

The specification also defines **10-bit addressing**. The first byte has the form 11110xx plus R/W and carries the top two address bits. A second byte follows with the remaining eight. It's rare in practice: you should recognise it in a capture, and you'll seldom need it.

## When the bus hangs
During a read, a peripheral drives SDA. Suppose the controller is reset in the middle of that byte. The peripheral is left waiting for more clocks, possibly holding SDA low.

Now the controller restarts and sees SDA low. It can't generate a START, because a START needs SDA to *fall* and it's already down. So the controller reports the bus as busy, forever.

The specification gives a recovery procedure. The controller sends up to **nine clock pulses** on SCL (driving the pin as a GPIO if necessary) while leaving SDA released. The stuck device shifts out its remaining bits and eventually releases SDA at an acknowledge position. The controller can then issue a STOP. If a device has a reset pin, using it is the more certain fix.

Firmware that talks to I2C devices should run this recovery at start-up, because a watchdog reset in mid-transfer is exactly when you need it. ESP-IDF's controller driver provides it as \`i2c_master_bus_reset(bus)\`.

## Clock stretching and multiple controllers, briefly
Two more features of the bus come up in later lessons, so here's what they mean for now:

- A target may hold SCL low to make the controller wait. This is **clock stretching**, from the previous lesson. Controllers must tolerate it, and they should enforce a timeout so that one faulty device can't freeze the bus for ever.
- More than one controller may share the bus. If two start at the same time, **arbitration** on SDA picks a winner without corrupting the message. The arbitration lesson shows how.`,
      {
        t: 'callout',
        kind: 'safe',
        title: 'Recovering a stuck bus without starting a fight',
        md: "The recovery clocks are the one time your firmware drives SCL as a plain GPIO, so set the pins up the way the bus expects:\n\n- Configure SCL as an **open-drain** output, so it can only pull low or let go. A push-pull high would fight any target that is holding SCL low.\n- Leave SDA released the whole time. Read it after each clock and stop as soon as it reads high.\n- Clock no faster than the bus's normal SCL rate.\n- Hand the pins back to the I2C peripheral and send a STOP before the first real transfer.\n\nIf SDA is still low after nine clocks, use the device's reset pin or a power cycle. Never drive SDA high against the device holding it.",
      },
      {
        t: 'widget',
        name: 'logic-analyzer',
        props: { capture: 'i2c-read' },
        caption:
          'Decode this capture by hand. Mark START, read the address byte, and identify each ACK and who sent it. Then check yourself with the decoder.',
      },
      {
        t: 'widget',
        name: 'i2c-visualizer',
        props: { device: 'decode' },
        caption:
          'There is no decoder this time. Read the address, the direction and the data byte straight off SDA at the SCL high periods, and check your answer. Use "New capture" until you can do it without counting on your fingers.',
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Why use I2C here and not SPI?',
        md: 'I2C wins when there are several slow devices and few pins: sensors, clocks, small EEPROMs, power-management chips. Two wires serve all of them, and the ACK tells you whether a device is present.\n\nIt loses when you need speed (the pull-up edge limits it to roughly 1 Mbit/s in ordinary modes), long wires (because of capacitance), or strict timing. For a display, an SD card or a fast ADC, use SPI.',
      },
      `## A harder case: a scan that finds everything, or nothing
A scan of a working board finds devices at 0x48 and 0x68. Then a second board with a display is added on a 40 cm cable. Now the scan shows devices at *every* address, or sometimes at none. The software is unchanged.

Work out the likely causes before reading on.

Take the two symptoms one at a time. "Every address ACKs" means SDA is low at every ninth clock, which is what a line stuck low would produce. "Sometimes none" points to a marginal signal more than to a hard short.

Next, ask what changed electrically. The new cable added perhaps 50 to 100 pF. The display board added a second set of pull-ups, which lowers R_p, and possibly a different supply voltage.

That gives you the checks, in this order:

1. The idle voltage of both lines, with a multimeter.
2. The display board's supply, and whether its pull-ups go to 5 V while the controller is 3.3 V.
3. The rising edge on a scope, against the rise-time limit.

The method lesson at the end of this section turns this into a general procedure.`,
      {
        t: 'callout',
        kind: 'safe',
        title: 'Adding a board to a working I2C bus',
        md: "A new board can change the bus's pull-ups, its capacitance and its voltage all at once, and any one of them can stop devices that worked a minute ago, or overstress a pin.\n\n- Power everything down before you plug the board in.\n- First power the new board on its own and measure the idle voltage of its SDA and SCL. If its pull-ups go to 5 V and your controller runs at 3.3 V, check the controller's input ratings before you connect (the ESP32's inputs are not specified as 5 V tolerant). If they aren't tolerant, use a level shifter.\n- Count the pull-ups on every board and work out the combined value against the minimum.\n- After connecting, run a bus scan and look at one rising edge on a scope before you run the application.",
      },
      {
        t: 'refs',
        items: [
          {
            title: 'NXP UM10204: I2C-bus specification and user manual',
            url: 'https://www.nxp.com/docs/en/user-guide/UM10204.pdf',
            note: 'Covers START/STOP, ACK, arbitration, clock stretching, bus clear, pull-up sizing and the mode tables. URL not load-tested from this environment.',
          },
          {
            title: 'ESP-IDF: I2C driver (docs source)',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/peripherals/i2c.rst',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'On the ninth clock after an address byte, SDA is high. What happened?',
        kind: 'concept',
        choices: [
          {
            t: 'No device pulled SDA low: a NACK, nothing answered at that address',
            ok: true,
            why: 'An acknowledge is an active pull to low. When nobody pulls, the pull-up leaves the line high, and the controller reads that as a NACK.',
          },
          {
            t: 'The addressed device acknowledged by driving SDA high for one clock',
            why: 'No I2C device can drive a line high. High is the state the line is in when every device has let go.',
          },
          {
            t: 'The controller acknowledged its own address byte before the target could respond',
            why: 'The acknowledge after an address comes from the addressed target. On that clock the controller releases SDA and listens.',
          },
        ],
      },
      {
        q: 'A logic analyser shows `S 0xD0 A 0x75 A Sr 0xD1 A 0x68 N P`. What is the 7-bit address and what was done?',
        kind: 'concept',
        choices: [
          {
            t: 'Address 0x68: pointer set to 0x75, then one byte (0x68) read back',
            ok: true,
            why: 'Read it piece by piece. 0xD0 >> 1 = 0x68 with the W bit, and 0x75 is the pointer. After the repeated start, 0xD1 is the same address with the R bit. Then one byte is read and NACKed, because it is the last.',
          },
          {
            t: 'Address 0xD0: the bytes 0x75 and 0xD1 were written, then 0x68 was read',
            why: 'The byte after a repeated start is never data. It is always a new address byte with its own direction bit.',
          },
          {
            t: 'Address 0x68: the value 0x68 was written to register 0x75',
            why: "Look at the second phase: its direction bit is set to read. The final byte is also followed by the controller's NACK, which marks the last byte of a read.",
          },
        ],
      },
      {
        q: 'During a multi-byte read, who sends the acknowledge bit after each data byte, and what does the last one look like?',
        kind: 'concept',
        choices: [
          {
            t: 'The controller; it ACKs every byte except the last, which it NACKs',
            ok: true,
            why: 'Whoever receives a byte acknowledges it, and in a read that is the controller. The final NACK tells the target not to drive another byte, which leaves SDA free for the STOP.',
          },
          {
            t: 'The target; it ACKs each byte it sends so the controller knows the byte is complete',
            why: "A device doesn't acknowledge its own data. The acknowledge always comes from the receiving side.",
          },
          {
            t: 'The controller; it ACKs every byte including the last, then sends STOP',
            why: 'If the last byte were ACKed, the target would start driving the next byte. It could then be holding SDA low when the controller tries to send STOP.',
          },
        ],
      },
      {
        q: 'A 3.3 V Fast-mode bus has 4.7 kΩ pull-ups and about 150 pF of capacitance. Is it within the specification?',
        kind: 'circuit',
        choices: [
          {
            t: 'No: the limit for a 300 ns rise is about 2.4 kΩ, so the edges are too slow',
            ok: true,
            why: 'Work out the upper limit: 300 ns / (0.8473 × 150 pF) ≈ 2.36 kΩ. A 4.7 kΩ resistor is about twice that, so it gives roughly twice the allowed rise time.',
          },
          {
            t: 'Yes: 4.7 kΩ is the standard I2C value and suits every bus at 3.3 V',
            why: '4.7 kΩ is common because it suits short Standard-mode buses. The right value depends on speed and capacitance, so you have to calculate it for each bus.',
          },
          {
            t: 'No: 4.7 kΩ is below the minimum, so devices would have to sink too much current',
            why: 'The minimum at 3.3 V is under 1 kΩ, and 4.7 kΩ is well above that. A larger resistor reduces the current a device has to sink.',
          },
        ],
      },
      {
        q: 'Four breakout boards, each with its own 4.7 kΩ pull-ups to 3.3 V, are plugged into one bus. What is the effective pull-up, and is it a problem?',
        kind: 'circuit',
        choices: [
          {
            t: 'About 1.2 kΩ: still above the 967 Ω minimum, but a fifth board would not be',
            ok: true,
            why: 'Four equal resistors in parallel give a quarter of the value: 4.7 kΩ / 4 = 1175 Ω. A fifth board brings it to 940 Ω, which is below the minimum for 3 mA devices.',
          },
          {
            t: '18.8 kΩ: the resistances add up, so the edges become too slow for the bus',
            why: 'Resistances add when they are in series. Resistors from the same rail to the same line are in parallel, so the combined value goes down.',
          },
          {
            t: '4.7 kΩ: identical pull-ups to the same rail do not combine, so nothing changes',
            why: 'Each resistor provides its own path from the supply to the line. Parallel paths always lower the total resistance.',
          },
        ],
      },
      {
        q: 'After a watchdog reset, the firmware reports "I2C bus busy" until power is cycled. SDA measures 0 V, SCL 3.3 V. What should the start-up code do?',
        kind: 'code',
        choices: [
          {
            t: 'Toggle SCL up to nine times with SDA released, then send a STOP',
            ok: true,
            why: 'A target that was interrupted in the middle of sending a byte is waiting for clocks. Give it the clocks and it finishes the byte and releases SDA.',
          },
          {
            t: 'Drive SDA high as a push-pull output for a moment to force the line back up',
            why: "That fights the device holding the line low. It's bus contention, with a short-circuit current through both pins, and there's no guarantee the device lets go afterwards.",
          },
          {
            t: 'Increase the I2C timeout so the stuck transfer has time to finish',
            why: 'A longer timeout only waits longer. The target will hold SDA indefinitely, until it receives clock pulses or is reset.',
          },
          {
            t: 'Send the START condition repeatedly until the target responds',
            why: "A START needs SDA to fall while SCL is high. Another device is already holding SDA low, so the controller can't produce that edge.",
          },
        ],
      },
      {
        q: 'Two identical sensors with the same address are on one bus. What does a read return?',
        kind: 'arch',
        choices: [
          {
            t: 'A bitwise AND of what the two would send, with no error indicated',
            ok: true,
            why: 'Both sensors acknowledge and both drive SDA. On a wired-AND line any 0 wins, so you get a mix of the two that still looks like a normal transaction.',
          },
          {
            t: 'The data from whichever sensor is electrically closer to the controller',
            why: 'Position on the bus gives no priority. Both devices respond, and their outputs combine on the shared line.',
          },
          {
            t: 'A NACK, because the bus detects that two devices answered the same address',
            why: 'Both devices pull the acknowledge low together, and on the wire that looks identical to one device acknowledging. The bus has no way to tell the difference.',
          },
        ],
      },
    ],
  },
];

export default { lessons } satisfies SectionPart;
