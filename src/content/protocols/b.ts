// Protocols, part B: SPI, CAN, USB, roles and terminology.

import type { Lesson } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';

const lessons: Lesson[] = [
  // ------------------------------------------------------------------ 5
  {
    id: 'proto-spi',
    title: 'SPI: a shift register with a clock',
    minutes: 45,
    summary:
      "You'll learn SPI's four wires and four clock modes, how chip select frames a transaction, and how to read the datasheet timing diagram that stands in for a specification.",
    skills: ['proto-spi-mode'],
    blocks: [
      `## What SPI is for
I2C gets a lot done with two wires, but it's slow. Think about a display that needs 150 kB of pixel data for every refresh. At I2C Fast-mode, one refresh would take over three seconds. When the amount of data rules out I2C like that, you reach for a different bus.

That bus is **SPI** (serial peripheral interface). It's a clocked bus, like I2C, but its edges are driven hard in both directions (high as well as low), so the clock can run at tens of megahertz.

SPI is also the least standardised bus in this section. There is no SPI specification document in the sense that I2C has one. Each chip's datasheet defines what that chip expects, so using a part means reading its datasheet. A good part of this lesson is about how to do that.

## The four wires
SPI has two kinds of device. The **controller** generates the clock and starts every transfer, and a **peripheral** responds. Four signals connect them:

| Signal | Driven by | Purpose | Other names you will meet |
|---|---|---|---|
| **SCLK** | controller | clock | SCK, CLK |
| **MOSI** | controller | data to the peripheral | COPI, PICO, SDO (on the controller), SDI or DIN (on the peripheral) |
| **MISO** | peripheral | data to the controller | CIPO, POCI, SDI (on the controller), SDO or DOUT (on the peripheral) |
| **CS** | controller | selects one peripheral, active low | SS, nCS, CSn, CE |

The last column is there because datasheets don't agree on names. You'll see every one of them sooner or later.

All four signals are push-pull, meaning the pin actively drives the wire both high and low. That's safe as long as each wire has only one driver, and three of the four do. The exception is MISO, which all the peripherals share. So a peripheral must put its MISO pin into high impedance (stop driving it) whenever its CS is high. A part that doesn't do this (and some don't) can't share a bus without a buffer.

## What actually happens: two shift registers in a ring
To see why SPI behaves the way it does, look at what's inside each end. The controller contains a shift register, and so does the peripheral. MOSI connects the output of the controller's register to the input of the peripheral's, and MISO connects the peripheral's output back to the controller's input. That closes the ring.

Every clock pulse moves one bit out of each register and into the other. After eight pulses the two bytes have **swapped places**.

Two consequences follow from that picture:

- SPI is always **full duplex**: data moves in both directions at once. You can't receive without sending, or send without receiving. To read a byte you transmit a dummy byte (often 0x00 or 0xFF) and keep what comes back. While you send a command, whatever arrives on MISO is usually meaningless, and you discard it.
- There is no acknowledge. If no peripheral is connected, the controller still clocks in whatever level MISO floats at or is pulled to, and reports **0xFF or 0x00**. SPI can't tell you that nobody is there.

## Chip select frames the transaction
CS looks like a simple "you're selected" signal, but it does three jobs.

First, it tells one peripheral that the clocks are meant for it. Second, its **falling edge resets the peripheral's bit counter**, so both sides agree on where byte 0, bit 7 is. Third, its rising edge ends the command.

Most peripherals interpret the first byte after CS falls as a command or a register address. That's why CS must stay low for the whole multi-byte transaction and go high between transactions. Toggling CS between every byte, or holding it low permanently, breaks most devices.

## Clock modes: CPOL and CPHA
Both ends share one clock, but that still leaves two questions open: what level does the clock rest at, and on which edge do you read the data line? Controller and peripheral must agree on both. Each answer is a one-bit setting:

- **CPOL** (clock polarity): the level SCLK idles at. 0 = idles low, 1 = idles high.
- **CPHA** (clock phase): which edge data is **sampled** (read) on. 0 = the first edge after CS falls (the leading edge), 1 = the second (trailing) edge. Data is **shifted** (changed) on the opposite edge.

Two bits give four combinations, and they are numbered as **modes**:

| Mode | CPOL | CPHA | Clock idles | Sample edge | Shift edge |
|---|---|---|---|---|---|
| 0 | 0 | 0 | low | rising | falling |
| 1 | 0 | 1 | low | falling | rising |
| 2 | 1 | 0 | high | falling | rising |
| 3 | 1 | 1 | high | rising | falling |

Look at the sample-edge column. Modes 0 and 3 both sample on the **rising** edge and differ only in the idle level, and many chips accept either. Modes 1 and 2 sample on the falling edge.`,
      {
        t: 'ascii',
        caption:
          'Here is one byte, 0xA5 = 1010 0101, sent MSB first, in mode 0 and then in mode 3. Each ^ marks a sampling edge.',
        text: `Mode 0 (CPOL=0, CPHA=0)
CS    ‾‾\\_________________________________________________/‾‾
SCLK  _____/‾\\__/‾\\__/‾\\__/‾\\__/‾\\__/‾\\__/‾\\__/‾\\________
MOSI  ---<  1  ><  0 ><  1 ><  0 ><  0 ><  1 ><  0 ><  1 >---
           ^     ^     ^     ^     ^     ^     ^     ^
      first bit is on the wire BEFORE the first clock edge

Mode 3 (CPOL=1, CPHA=1)
CS    ‾‾\\_________________________________________________/‾‾
SCLK  ‾‾‾‾‾\\_/‾‾\\_/‾‾\\_/‾‾\\_/‾‾\\_/‾‾\\_/‾‾\\_/‾‾\\_/‾‾‾‾‾‾‾‾
MOSI  -----<  1 ><  0 ><  1 ><  0 ><  0 ><  1 ><  0 ><  1 >--
              ^     ^     ^     ^     ^     ^     ^     ^
      first falling edge puts the bit out, the rising edge samples it`,
      },
      {
        t: 'figure',
        caption: `The four SPI modes over the first four clocks after CS falls. A dot marks each sampling edge; the number of clocks drawn is illustrative.`,
        svg: `<svg viewBox="0 0 680 335" role="img" aria-label="SCLK waveforms for SPI modes 0 to 3 with sampling edges marked" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14"><text x="10" y="44" fill="currentColor" text-anchor="start" font-weight="600">CS</text><path d="M170 30H200V52H620V30H660" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><text x="10" y="88" fill="currentColor" text-anchor="start" font-weight="600">Mode 0</text><text x="10" y="107" fill="var(--muted)" text-anchor="start" font-size="13">CPOL 0, CPHA 0</text><path d="M170 104H230V78H280V104H330V78H380V104H430V78H480V104H530V78H580V104H660" stroke="var(--sig1)" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><circle cx="230" cy="91.0" r="5" fill="var(--copper)" stroke="none"/><circle cx="330" cy="91.0" r="5" fill="var(--copper)" stroke="none"/><circle cx="430" cy="91.0" r="5" fill="var(--copper)" stroke="none"/><circle cx="530" cy="91.0" r="5" fill="var(--copper)" stroke="none"/><text x="10" y="144" fill="currentColor" text-anchor="start" font-weight="600">Mode 1</text><text x="10" y="163" fill="var(--muted)" text-anchor="start" font-size="13">CPOL 0, CPHA 1</text><path d="M170 160H230V134H280V160H330V134H380V160H430V134H480V160H530V134H580V160H660" stroke="var(--sig1)" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><circle cx="280" cy="147.0" r="5" fill="var(--copper)" stroke="none"/><circle cx="380" cy="147.0" r="5" fill="var(--copper)" stroke="none"/><circle cx="480" cy="147.0" r="5" fill="var(--copper)" stroke="none"/><circle cx="580" cy="147.0" r="5" fill="var(--copper)" stroke="none"/><text x="10" y="200" fill="currentColor" text-anchor="start" font-weight="600">Mode 2</text><text x="10" y="219" fill="var(--muted)" text-anchor="start" font-size="13">CPOL 1, CPHA 0</text><path d="M170 190H230V216H280V190H330V216H380V190H430V216H480V190H530V216H580V190H660" stroke="var(--sig1)" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><circle cx="230" cy="203.0" r="5" fill="var(--copper)" stroke="none"/><circle cx="330" cy="203.0" r="5" fill="var(--copper)" stroke="none"/><circle cx="430" cy="203.0" r="5" fill="var(--copper)" stroke="none"/><circle cx="530" cy="203.0" r="5" fill="var(--copper)" stroke="none"/><text x="10" y="256" fill="currentColor" text-anchor="start" font-weight="600">Mode 3</text><text x="10" y="275" fill="var(--muted)" text-anchor="start" font-size="13">CPOL 1, CPHA 1</text><path d="M170 246H230V272H280V246H330V272H380V246H430V272H480V246H530V272H580V246H660" stroke="var(--sig1)" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><circle cx="280" cy="259.0" r="5" fill="var(--copper)" stroke="none"/><circle cx="380" cy="259.0" r="5" fill="var(--copper)" stroke="none"/><circle cx="480" cy="259.0" r="5" fill="var(--copper)" stroke="none"/><circle cx="580" cy="259.0" r="5" fill="var(--copper)" stroke="none"/><circle cx="180" cy="318" r="5" fill="var(--copper)" stroke="none"/><text x="192" y="323" fill="currentColor" text-anchor="start">sampling edge (data is read here)</text><text x="660" y="323" fill="var(--muted)" text-anchor="end" font-size="13">idle level is set by CPOL</text></svg>`,
      },
      {
        t: 'predict',
        q: 'A controller in mode 0 talks to a peripheral that expects mode 1 (same idle level, opposite sampling edge). What does the peripheral receive?',
        choices: [
          {
            t: 'Bytes that look like the right ones shifted by one bit',
            ok: true,
            why: 'The peripheral samples on the edge where the sender is changing the data, so each time it reads either the previous bit or the next one, and it does so consistently. The bytes come out rotated by one position.',
          },
          {
            t: 'Nothing at all: a mode mismatch stops the peripheral from accepting any clocks',
            why: "Nothing in SPI checks the mode. Every clock edge still moves a bit, so data always arrives. It's the wrong data, but it arrives.",
          },
          {
            t: 'The correct data with the bit order of every byte reversed',
            why: 'Bit order (MSB or LSB first) is a separate setting. The clock mode changes the moment at which a bit is read, and has no effect on the order the bits are sent in.',
          },
        ],
        reveal:
          "A wrong mode gives you values that are **almost** right: 0x9F read as 0x3E or 0xCF, or an ID of 0x42 read as 0x84 or 0x21. When a constant you know arrives doubled, halved or off by a bit, that's the fingerprint of a CPHA error. This is why you read the device's ID register first: you already know what it should be, so you can spot the shift.",
      },
      {
        t: 'widget',
        name: 'spi-analyzer',
        props: { mode: 0 },
        caption:
          "Run the ID read in mode 0 first. Then change only the controller's mode and compare the bytes it reads with the ones you got before.",
      },
      {
        t: 'widget',
        name: 'logic-analyzer',
        props: { capture: 'spi-mode0' },
        caption:
          'Decode MOSI and MISO by hand. Find the point where CS falls, then read each data line at the rising clock edges.',
      },
      {
        t: 'worked',
        title: `Diagnosing an ID that is almost right`,
        problem: `You bring up a new SPI part at 1 MHz in mode 0. Its datasheet (for this exercise, a hypothetical part) says the ID register reads **0x5A**. Your first read returns **0xB4**, and it returns 0xB4 every time. Before you send the part any other command, work out what is wrong and what to change.`,
        steps: [
          {
            ask: `What do the two values look like in binary?`,
            md: `Expected: 0x5A = 0101 1010. Read: 0xB4 = 1011 0100. Write them one above the other and compare them bit by bit.`,
          },
          {
            ask: `How are the two bit patterns related?`,
            md: `Each bit of 0xB4 is the bit to its right in 0x5A. Move 0101 1010 one place to the left and you get 1011 010x, where the last bit came from whatever followed on the wire (here a 0). The value is the right one, shifted by one bit position.`,
          },
          {
            ask: `Which setting produces a consistent one-bit shift?`,
            md: `A consistent shift is the fingerprint of a sampling-edge error: the controller reads each bit one edge early or late, and that is CPHA. A wrong bit order would reverse the byte, and 0x5A reversed is still 0x5A, so it cannot explain this. A missing device would read 0xFF or 0x00.`,
          },
          {
            ask: `What do you change, and how do you confirm it before going further?`,
            md: `Change CPHA only, which takes mode 0 to mode 1, keep the clock at 1 MHz and read the ID again. (If the timing diagram shows the clock idling high, the part is mode 2; the three steps from the callout above settle it.) Send write or erase commands only once the ID reads 0x5A on several reads in a row, and raise the clock after that.`,
          },
        ],
        takeaway: `A known constant read back shifted by one bit points at the clock phase. Fix one setting at a time against a register that is safe to read, before you trust the link with commands that change the device.`,
      },
      `## The datasheet timing diagram is the specification
Since nothing about SPI is standard, how do you find out which mode a chip wants? Every SPI datasheet has a timing diagram, and for that chip the diagram is the specification. Read it in this order:

1. **Idle level of the clock** while CS is high → CPOL.
2. **Which edge has the data stable around it** → the sampling edge, and together with CPOL, that gives you CPHA. Stable data is drawn as a steady bus between the "X" crossings, with the set-up time t_SU marked before the edge and the hold time t_H after it.
3. **Bit order**: is the first bit labelled D7/MSB or D0/LSB?
4. **Word structure**: command byte, address bytes, dummy bytes, data, and which bit is the read/write flag.
5. **Limits**: the maximum SCLK frequency (often lower for reads than for writes), the CS set-up time before the first clock, the CS hold time after the last, and the minimum time CS must stay high between transactions.

Here's how the first two steps come out for the common cases. If the diagram shows SCLK low while CS falls and data stable across the rising edges, it's mode 0. If the clock is high at both ends and data is stable across rising edges, it's mode 3.`,
      {
        t: 'exercise',
        prompt:
          'A datasheet timing diagram shows SCLK **high** while CS is high. After CS falls, SDI changes on each **falling** edge of SCLK and is drawn stable (with t_SU and t_H marked) around each **rising** edge. Which SPI mode is this? Answer 0, 1, 2 or 3.',
        hints: [
          'Start with the level the clock idles at. That gives you CPOL.',
          'The clock idles high, so CPOL = 1. Now ask: is the sampling edge the first edge after idle, or the second?',
          'From idle-high, the first edge is falling and the second is rising. The data is sampled on the second edge, which means CPHA = 1.',
        ],
        solution:
          'The clock idles high, so CPOL = 1. The first edge after idle is falling, and that is where the data changes. The second edge is rising, and that is where the data is sampled, so CPHA = 1. CPOL = 1 with CPHA = 1 is **mode 3.**',
        answer: { type: 'number', value: 3, tol: 0 },
      },
      {
        t: 'widget',
        name: 'logic-analyzer',
        props: { capture: 'spi-mode3' },
        caption:
          "This is the same kind of transaction, captured from a mode 3 device. Check the clock's idle level first, then decide which edges to read on.",
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'CPHA is not "rising or falling"',
        md: `There's a shortcut that's easy to pick up from the mode 0 diagram: "CPHA 0 means sample on the rising edge". That's true only when the clock idles low.

CPHA counts edges **from the idle level**. CPHA 0 means you sample on the first edge away from idle, and CPHA 1 means you sample on the edge that returns to idle. Whether that edge is rising or falling depends on CPOL.

So to name the mode of a capture, always take these three steps, in this order:

1. Clock level while CS is high → **CPOL**.
2. Find the edge around which the data lines are steady → the **sampling edge** (the data changes on the other one).
3. Is the sampling edge the first edge after idle, or the second? First → **CPHA 0**, second → **CPHA 1**.

Then Mode = 2 × CPOL + CPHA. For example, a falling sampling edge is mode 1 on an idle-low clock and mode 2 on an idle-high clock.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: `A capture of an unknown device shows SCLK high while CS is high, and MOSI steady around every falling edge of SCLK. Which mode do you configure?`,
            kind: 'concept',
            choices: [
              {
                t: `Mode 2`,
                ok: true,
                why: `The clock idles high, so CPOL is 1. From an idle-high clock the first edge is falling, and that is where the data is steady, so the sampling edge is the first one and CPHA is 0. Mode = 2 × 1 + 0 = 2.`,
              },
              {
                t: `Mode 1`,
                why: `Mode 1 does sample on falling edges, but its clock idles low. Start from the idle level before you look at the edges, because the same falling edge is the first edge on one clock and the second on the other.`,
              },
              {
                t: `Mode 3`,
                why: `An idle-high clock does give CPOL 1, but in this mode the data is read on the edge that returns to idle, which from high is a rising edge. The capture shows the data steady around falling edges.`,
              },
              {
                t: `Mode 0`,
                why: `Mode 0 idles low and samples on rising edges, so it disagrees with the capture on both counts.`,
              },
            ],
          },
        ],
      },
      {
        t: 'widget',
        name: 'spi-analyzer',
        props: { mode: 0, challenge: 'identify-mode' },
        caption:
          "These captures are unlabelled and each one is in a random mode. Apply the three steps, give your answer, then take a new capture. Keep going until you've named all four modes correctly.",
      },
      {
        t: 'code',
        lang: 'c',
        status: 'idf-checked',
        caption:
          "Reading a 3-byte ID with ESP-IDF's SPI controller driver. Every call, type and field was checked against the ESP-IDF v6.1 headers, but the code was not compiled as a whole and not run on a board.",
        code: String.raw`#include "driver/spi_master.h"

static spi_device_handle_t dev;

void flash_init(void)
{
    const spi_bus_config_t bus = {
        .mosi_io_num = 23, .miso_io_num = 19, .sclk_io_num = 18,
        .quadwp_io_num = -1, .quadhd_io_num = -1,
    };
    ESP_ERROR_CHECK(spi_bus_initialize(SPI2_HOST, &bus, SPI_DMA_CH_AUTO));

    const spi_device_interface_config_t cfg = {
        .clock_speed_hz = 1 * 1000 * 1000,   /* start slow; raise it once it works */
        .mode = 0,                           /* CPOL = 0, CPHA = 0, from the datasheet */
        .spics_io_num = 27,
        .queue_size = 1,
    };
    ESP_ERROR_CHECK(spi_bus_add_device(SPI2_HOST, &cfg, &dev));
}

esp_err_t flash_read_id(uint8_t id[3])
{
    uint8_t tx[4] = { 0x9F, 0, 0, 0 };       /* command, then three dummy bytes */
    uint8_t rx[4];
    spi_transaction_t t = { .length = 8 * sizeof tx, .tx_buffer = tx, .rx_buffer = rx };
    esp_err_t err = spi_device_transmit(dev, &t);
    if (err == ESP_OK) { id[0] = rx[1]; id[1] = rx[2]; id[2] = rx[3]; }
    return err;
}`,
        explain: [
          {
            lines: '13-18',
            md: "Mode, speed and the CS pin belong to the **device**, and you won't find them in the bus configuration above. That's because different chips on the same three wires may need different settings. The driver reprograms the SPI peripheral before each transaction.",
          },
          {
            lines: '24-26',
            md: 'This is one transaction of 32 clocks, with CS held low the whole time. Note that `length` is in **bits**. The three zero bytes are only there to generate clocks for the reply.',
          },
          {
            lines: '27',
            md: 'A return of `ESP_OK` means the clocks were generated. It tells you nothing about whether a device answered, because SPI has no acknowledge. Check the ID against the value in the datasheet before you trust it.',
          },
          {
            lines: '28',
            md: '`rx[0]` was clocked in while the command was going out. The peripheral had nothing to say yet, so we throw that byte away and take the ID from `rx[1]` onwards. Forgetting this offset is a common off-by-one error.',
          },
        ],
      },
      {
        t: 'check',
        questions: [
          {
            q: `In the ID-read code above, a colleague changes the transaction to \`.length = sizeof tx\`. What happens on the wire?`,
            kind: 'code',
            choices: [
              {
                t: `Only four clocks run, so half the command reaches the device`,
                ok: true,
                why: `\`length\` counts bits, and \`sizeof tx\` is 4. CS goes low for four clocks, the device receives half of 0x9F, and CS rises before a complete command has arrived, so no ID is ever clocked back.`,
              },
              {
                t: `Four bytes are sent, because the driver rounds the length up to whole bytes`,
                why: `The driver takes the length as a number of bits and generates that many clocks. Nothing rounds it up, which is why the original code multiplies by 8.`,
              },
              {
                t: `The device answers with one ID byte instead of three`,
                why: `The device sets the length of its reply from its own design and cannot know how many clocks are coming. With too few clocks it never gets the chance to send anything.`,
              },
            ],
          },
        ],
      },
      {
        t: 'callout',
        kind: 'safe',
        title: `Without breaking anything: first contact with a new SPI part`,
        md: `Wire the part with the board unpowered, and check before power-up that its supply voltage and I/O levels match your MCU's. The datasheet's absolute maximum ratings tell you what each pin tolerates. A part whose I/O runs at a higher voltage than your MCU needs a level shifter between them.

Then talk to it in the least risky way first: a slow clock and a read of a register you know, such as the ID. A command byte that arrives shifted by one bit is a different command, and on a flash chip that can be a write or an erase. So send nothing that changes the part until the ID reads back correctly.`,
      },
      `## More than one peripheral
A real board usually has several SPI devices. There are two ways to wire them.

- **Separate chip selects**: SCLK, MOSI and MISO are shared, and each peripheral gets its own CS line. It's the simple arrangement: you can address any device on its own, and each one can use its own mode and speed. It costs you one pin per device.
- **Daisy chain**: one CS serves every device, and the data output of each device feeds the data input of the next, so together they form one long shift register. To write three 8-bit devices you clock 24 bits and raise CS, and at that point all three latch their part. This saves pins, but it works only with parts designed for it (shift registers, some DACs and LED drivers), and every transfer is as long as the whole chain.

## Speed and wiring
SPI's clock edges are fast, and the data path is a round trip. The controller's clock edge travels to the peripheral. The peripheral takes some nanoseconds to put its bit on MISO (that's the clock-to-output time in its datasheet). Then the bit travels back. All of that has to finish before the controller's next sampling edge.

Long wires add delay and ringing to that round trip. On a breadboard with 15 cm jumpers, a few megahertz is realistic. Tens of megahertz need short traces on a PCB with a solid ground.

So when an SPI link is unreliable, the first experiment is always to **lower the clock**. If the errors disappear, the problem is signal integrity or timing, and your protocol code is fine.`,
      {
        t: 'figure',
        caption: `Left: SCLK, MOSI and MISO are shared and each peripheral has its own CS. Right: one CS and clock for all three, with data passed from each device's output to the next one's input and back to MISO.`,
        svg: `<svg viewBox="0 0 720 225" role="img" aria-label="Left: three peripherals sharing bus wires, each with its own CS. Right: three peripherals in a daisy chain" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14"><text x="20" y="24" fill="currentColor" text-anchor="start" font-weight="600">Separate chip selects</text><text x="380" y="24" fill="currentColor" text-anchor="start" font-weight="600">Daisy chain</text><rect x="20" y="40" width="100" height="170" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="70.0" y="130.0" fill="currentColor" text-anchor="middle" font-weight="600">Controller</text><rect x="230" y="40" width="110" height="44" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="285.0" y="67.0" fill="currentColor" text-anchor="middle" font-weight="600">Periph. 1</text><path d="M120 52H230" stroke="currentColor" stroke-width="4" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M120 74H230" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/><text x="175" y="48" fill="var(--muted)" text-anchor="middle" font-size="13">bus</text><text x="175" y="70" fill="currentColor" text-anchor="middle" font-size="13">CS1</text><rect x="230" y="103" width="110" height="44" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="285.0" y="130.0" fill="currentColor" text-anchor="middle" font-weight="600">Periph. 2</text><path d="M120 115H230" stroke="currentColor" stroke-width="4" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M120 137H230" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/><text x="175" y="111" fill="var(--muted)" text-anchor="middle" font-size="13">bus</text><text x="175" y="133" fill="currentColor" text-anchor="middle" font-size="13">CS2</text><rect x="230" y="166" width="110" height="44" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="285.0" y="193.0" fill="currentColor" text-anchor="middle" font-weight="600">Periph. 3</text><path d="M120 178H230" stroke="currentColor" stroke-width="4" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M120 200H230" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/><text x="175" y="174" fill="var(--muted)" text-anchor="middle" font-size="13">bus</text><text x="175" y="196" fill="currentColor" text-anchor="middle" font-size="13">CS3</text><rect x="380" y="40" width="100" height="170" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="430.0" y="130.0" fill="currentColor" text-anchor="middle" font-weight="600">Controller</text><rect x="590" y="40" width="110" height="44" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="645.0" y="67.0" fill="currentColor" text-anchor="middle" font-weight="600">Periph. 1</text><rect x="590" y="103" width="110" height="44" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="645.0" y="130.0" fill="currentColor" text-anchor="middle" font-weight="600">Periph. 2</text><rect x="590" y="166" width="110" height="44" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="645.0" y="193.0" fill="currentColor" text-anchor="middle" font-weight="600">Periph. 3</text><path d="M480 55L588 55" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M588 55L578.8 58.9L578.8 51.1Z" fill="currentColor" stroke="none"/><text x="488" y="49" fill="currentColor" text-anchor="start" font-size="13">MOSI</text><path d="M645 84L645 101" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M645 101L641.1 91.8L648.9 91.8Z" fill="currentColor" stroke="none"/><path d="M645 147L645 164" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M645 164L641.1 154.8L648.9 154.8Z" fill="currentColor" stroke="none"/><path d="M480 120H550M550 62V188M550 62H590M550 125H590M550 188H590" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><text x="488" y="114" fill="currentColor" text-anchor="start" font-size="13">SCLK, CS</text><path d="M590 204L482 204" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M482 204L491.2 200.1L491.2 207.9Z" fill="currentColor" stroke="none"/><text x="488" y="198" fill="currentColor" text-anchor="start" font-size="13">MISO</text></svg>`,
      },
      {
        t: 'worked',
        title: `Choosing a clock the MISO round trip can meet`,
        problem: `A peripheral's datasheet gives a clock-to-output time of at most 20 ns (from the clock edge that shifts its data until MISO is valid). Your controller needs MISO steady 5 ns before its sampling edge. The wiring adds about 3 ns in each direction. The controller shifts on one edge and samples on the next, half a period later. These numbers are illustrative. What is the fastest clock that works, and what would you set?`,
        steps: [
          {
            ask: `What has to fit into half a clock period?`,
            md: `The clock edge travels out to the peripheral (3 ns), the peripheral drives its bit (20 ns), the bit travels back (3 ns), and it must then be steady for the set-up time (5 ns). Total: 3 + 20 + 3 + 5 = **31 ns**.`,
          },
          {
            ask: `What clock frequency does a 31 ns half period allow?`,
            md: `The period must be at least 2 × 31 ns = 62 ns, so the clock can be at most 1 / 62 ns ≈ **16.1 MHz**.`,
          },
          {
            ask: `Would you set 16 MHz?`,
            md: `No. That leaves no margin for a longer lead, temperature, or a slower part from another batch. A setting well below it, such as 10 MHz, gives a half period of 50 ns and 50 − 31 = **19 ns** of margin.`,
          },
          {
            ask: `How do you confirm it on the bench?`,
            md: `Start at 1 MHz and read a known register many times, then step the clock up. Note the frequency where errors first appear and run well below it. If errors appear far below your calculated limit, look at the wiring before you look at the code.`,
          },
        ],
        takeaway: `Add up the round trip, double it for the period, and run with margin below the result. The same budget explains why a long breadboard lead lowers the usable clock: it adds delay to both legs of the trip.`,
      },
      {
        t: 'widget',
        name: 'protocol-debug',
        props: { scenario: 'spi-mode' },
        caption:
          "This sensor's ID register reads back a value that is nearly, but not quite, the one in the datasheet. Work out why.",
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'All 0xFF or all 0x00 is not data',
        md: "If every byte reads 0xFF, it usually means MISO is being pulled high and nothing is driving it. The usual causes are the wrong CS pin, inverted CS polarity, a device that's unpowered or held in reset, or MISO not connected.\n\nIf every byte reads 0x00, that points to MISO shorted or stuck low, or to a device that is selected but received a command it doesn't answer.\n\nIn both cases the peripheral isn't talking, and no amount of changing the mode will help. Check CS at the device's pin first.",
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Why SPI here and not I2C?',
        md: "Choose SPI when you need speed or you're streaming large amounts of data: displays, flash memory, SD cards, fast ADCs. You pay for it in three ways. It uses more pins (three plus one per device), it can't detect whether a device is present, and you have to read a different timing diagram for every chip. For a handful of slow sensors, I2C needs less wiring and tells you when a device is missing.",
      },
      `## A harder case: two devices that want different settings
Let's put the pieces together on a bus with two devices that disagree about everything. A flash chip's datasheet allows 50 MHz for most commands but 20 MHz for the plain "read data" command. An accelerometer on the same bus allows 10 MHz and uses mode 3, while the flash uses mode 0. Can they share the wires?

They can share SCLK, MOSI and MISO, because speed and mode are per-transaction properties, set while that device's CS is low. Two things must hold for this to work. Each device has to ignore the bus while its CS is high, including clock edges in a mode it doesn't use. That's true of well-behaved parts, because CS high resets their logic. And each device has to release MISO while its CS is high.

The risk is the clock's idle level changing between transactions, since mode 0 idles low and mode 3 idles high. The driver must set the new idle level **before** asserting the next CS, or the peripheral sees a spurious edge. If you put a logic analyser on CS and SCLK, you'll see this immediately.`,
      {
        t: 'check',
        questions: [
          {
            q: `The driver has finished a mode 0 transaction with the flash and is about to talk to the mode 3 accelerometer. Which order of steps avoids a spurious clock edge at the accelerometer?`,
            kind: 'arch',
            choices: [
              {
                t: `Set SCLK idling high, then lower the accelerometer's CS`,
                ok: true,
                why: `The accelerometer only listens while its CS is low. Moving the clock to its new idle level first means the change happens while nobody is selected, so no device counts it as an edge.`,
              },
              {
                t: `Lower the accelerometer's CS, then set SCLK idling high`,
                why: `Once CS is low the accelerometer is counting edges, so the clock rising to its new idle level is read as a clock, and every bit after it lands one position off.`,
              },
              {
                t: `Leave SCLK low, since a peripheral ignores the idle level`,
                why: `The idle level is part of the mode. A mode 3 device selected with the clock low sees it in the wrong state, and the edges it counts no longer line up with the bits.`,
              },
            ],
          },
        ],
      },
      {
        t: 'callout',
        kind: 'safe',
        title: `Without breaking anything: adding a device to a working bus`,
        md: `A new part that doesn't release MISO while its CS is high fights every other peripheral's MISO driver: two push-pull outputs on one wire, one high and one low, which stresses both pins. Before you add it, check its datasheet for a high-impedance output while deselected, and plan a buffer if it has none.

Add one device at a time, with the power off while you wire. After each one, read the ID of every device already on the bus, so a fault shows up as soon as you cause it and you know which change caused it.`,
      },
      {
        t: 'refs',
        items: [
          {
            title: 'ESP-IDF: SPI master driver (docs source)',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/peripherals/spi_master.rst',
            note: 'Covers the modes, timing considerations and the transaction structure.',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'How does an SPI controller read one byte from a peripheral?',
        kind: 'concept',
        choices: [
          {
            t: 'It transmits a dummy byte; the same eight clocks shift the reply in',
            ok: true,
            why: 'The two shift registers form a ring, so every byte transferred is an exchange. To read, the controller has to generate clocks, and generating clocks means sending something.',
          },
          {
            t: 'It sets a read/write line and waits for the peripheral to clock the data out',
            why: "A peripheral never generates the clock, and SPI has no direction line. If a device has a read/write flag, it's a bit inside the command byte, defined by that device.",
          },
          {
            t: 'It releases MOSI so that the peripheral can drive both data lines during the reply',
            why: 'Each data line has a fixed direction, and that never changes during a transfer. The peripheral only ever drives MISO.',
          },
        ],
      },
      {
        q: 'A capture shows SCLK low before CS falls, and MOSI changing on falling clock edges. Which mode is the controller using?',
        kind: 'concept',
        choices: [
          {
            t: 'Mode 0',
            ok: true,
            why: "The clock idles low, which gives CPOL 0. Data changes on falling edges, so it's sampled on rising edges. From an idle-low clock, the rising edge is the first edge after idle, so CPHA is 0.",
          },
          {
            t: 'Mode 1',
            why: 'Mode 1 does idle low, but it changes data on the rising edge and samples on the falling edge. The capture shows data changing on the falling edge.',
          },
          {
            t: 'Mode 3',
            why: "Mode 3 does sample on rising edges, but its clock idles high, and that isn't what the capture shows.",
          },
        ],
      },
      {
        q: 'Every byte read from a newly wired SPI sensor is 0xFF, in all four modes. What should you check first?',
        kind: 'circuit',
        choices: [
          {
            t: 'That CS reaches the device and goes low, and that the device is powered',
            ok: true,
            why: "A constant 0xFF means nothing is driving MISO. A device that isn't selected or isn't powered leaves the line to its pull-up, whatever mode you choose.",
          },
          {
            t: 'The bit order setting, since MSB-first and LSB-first devices read each other as 0xFF',
            why: "If you reverse the bit order of 0xFF you still get 0xFF. The line never changes, so a setting that only reinterprets the bits can't make a difference.",
          },
          {
            t: 'Whether the clock is too slow for the device to recognise the command',
            why: "SPI peripherals are static logic clocked by SCLK. Most have no minimum clock frequency, and a slow clock doesn't stop MISO being driven.",
          },
        ],
      },
      {
        q: 'Firmware raises CS after the command byte and lowers it again before reading the reply. The device returns nonsense. Why?',
        kind: 'code',
        choices: [
          {
            t: 'CS rising ended the transaction, so the device treated what followed as a new command',
            ok: true,
            why: 'CS frames the transaction. Most devices clear their bit counter and their command decoder when it goes high, so the reply to the first command is never sent.',
          },
          {
            t: 'CS must be toggled between every byte, and the firmware toggled it too few times',
            why: 'A few parts do want that, but the usual rule is the opposite: CS stays low across the command, the address and the data.',
          },
          {
            t: 'Raising CS switches the device to the other clock mode until the next power cycle',
            why: 'CS has no effect on polarity or phase. Its job is to select the device and frame the transaction.',
          },
        ],
      },
      {
        q: 'Three 8-bit shift-register outputs are daisy-chained on one CS. The controller clocks out the bytes 0x11, 0x22, 0x33 in that order and raises CS. Which device ends up holding 0x11?',
        kind: 'arch',
        choices: [
          {
            t: 'The one furthest from the controller',
            ok: true,
            why: 'The chain behaves as one 24-bit shift register. The first byte in gets pushed along by the bytes that follow it, and ends up at the far end.',
          },
          {
            t: 'The one nearest the controller, because it receives the first byte',
            why: 'The nearest device does receive the first byte, but it then passes it on. It ends up holding whatever was shifted in last, because the earlier bits have moved on down the chain.',
          },
          {
            t: 'All three, since they share MOSI and latch the same data',
            why: "In a daisy chain, only the first device is connected to MOSI. Each of the others takes its input from the previous device's output.",
          },
        ],
      },
      {
        q: 'An SPI link works at 1 MHz on a breadboard and gives occasional wrong bits at 20 MHz. The settings are correct. What is the most likely explanation?',
        kind: 'circuit',
        choices: [
          {
            t: 'Wire delay, ringing and output delay no longer fit in half a clock period',
            ok: true,
            why: "At 20 MHz, half a clock period is 25 ns. Long jumpers and the device's output delay can use all of that up, so MISO gets sampled before it's valid.",
          },
          {
            t: 'The peripheral switches to a different clock mode above a certain speed',
            why: "A device's mode is fixed by its design. Running faster shrinks the timing margins, but it doesn't change polarity or phase.",
          },
          {
            t: 'The pull-up resistors are too large for the edges to rise in time at 20 MHz',
            why: "SPI lines are driven push-pull in both directions, so pull-ups don't set how fast the edges are.",
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ 6
  {
    id: 'proto-can',
    title: 'CAN bus: many nodes, no controller',
    minutes: 45,
    summary:
      "You'll learn how CAN sends dominant and recessive bits on a differential pair, how identifiers settle who transmits, what the frame fields are for, and how the error handling makes CAN dependable.",
    skills: ['proto-can-arb'],
    blocks: [
      `## What CAN is for
Start with the problem CAN was built to solve. A vehicle has dozens of control units spread over several metres of wiring, right next to ignition coils and motors. The network that joins them has four requirements:

- Any unit may need to report something at any moment.
- An urgent message, such as a brake message, must not wait behind a seat-heater message.
- No single unit may be a point of failure.
- A unit that malfunctions must not take the network down.

The other buses in this section don't meet these requirements. UART has no way to share a wire. I2C and SPI need one device in charge, and they reach a few tens of centimetres.

**CAN** (controller area network) is the bus that does meet them: many nodes, on metres of cable, in electrical noise, with no node in charge. Bosch designed it for vehicles, and it's standardised as ISO 11898. The rest of this lesson shows how it meets each requirement, starting with the wires.

## The physical layer
CAN uses one twisted pair of wires, called **CAN_H** and **CAN_L**. A bit is the *difference* in voltage between them, and it has one of two states:

- **Recessive** (logic 1): no node drives the bus. Both wires sit near 2.5 V, so the difference is about 0 V.
- **Dominant** (logic 0): a node drives CAN_H up towards 3.5 V and CAN_L down towards 1.5 V, so the difference is about 2 V.

The names tell you what happens when nodes disagree. If any node sends dominant, the bus is dominant, whatever the others do. That's the same **wired-AND** idea you met with open-drain lines, where any one device can pull the line low.

Here it's built with a differential pair, and there's a reason for that. Noise picked up along the cable hits both wires equally, so when the receiver takes the difference, the noise cancels.

### Termination
Each end of the cable has a **120 Ω** resistor between CAN_H and CAN_L. These resistors do two things. They match the cable's characteristic impedance, which stops edges reflecting from the ends. They are also what pulls the pair back together for a recessive bit.

That gives you a quick check on an unpowered bus. Put a multimeter between CAN_H and CAN_L, and it should read about **60 Ω**, because the two 120 Ω resistors are in parallel. If it reads 120 Ω, one terminator is missing. If it reads 40 Ω, there is one too many.

### Controller and transceiver
A microcontroller can't drive this pair itself. Its CAN **controller** (the logic that implements the protocol) has two ordinary logic pins, TX and RX. You add a CAN **transceiver** chip that converts those pins to and from the differential pair.

On Espressif chips the controller peripheral is called **TWAI** (two-wire automotive interface). On the original ESP32, the ESP32-S3, C3 and C6 it speaks classical CAN only, and like any other controller it needs an external transceiver.`,
      {
        t: 'ascii',
        caption: 'A CAN bus is one line with a terminator at each end and a short stub out to each node.',
        text: `        120 Ω                                                   120 Ω
   +----/\\/\\/----+                                         +----/\\/\\/----+
   |             |                                         |             |
 CAN_H ==========+===========+================+============+========== CAN_H
 CAN_L ==========+===========+================+============+========== CAN_L
                 |           |                |
            [transceiver] [transceiver]  [transceiver]
              TX | RX       TX | RX        TX | RX
            [ MCU + CAN  ] [ MCU + CAN ] [ ESP32 TWAI ]
             controller     controller     controller`,
      },
      {
        t: 'figure',
        caption: `Approximate wire voltages from this lesson: in a recessive bit both wires sit near 2.5 V, and in a dominant bit CAN_H rises and CAN_L falls until they differ by about 2 V.`,
        svg: `<svg viewBox="0 0 680 235" role="img" aria-label="CAN_H and CAN_L voltages through a recessive, dominant and recessive bit" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14"><path d="M80 50H640" stroke="var(--line)" stroke-width="1" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="5 4"/><text x="70" y="55" fill="var(--muted)" text-anchor="end" font-size="13">3.5 V</text><path d="M80 110H640" stroke="var(--line)" stroke-width="1" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="5 4"/><text x="70" y="115" fill="var(--muted)" text-anchor="end" font-size="13">2.5 V</text><path d="M80 170H640" stroke="var(--line)" stroke-width="1" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="5 4"/><text x="70" y="175" fill="var(--muted)" text-anchor="end" font-size="13">1.5 V</text><path d="M80 110H230V50H430V110H640" stroke="var(--sig1)" stroke-width="3" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M80 110H230V170H430V110H640" stroke="var(--sig2)" stroke-width="3" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="5 4"/><text x="440" y="44" fill="currentColor" text-anchor="start" font-weight="600">CAN_H</text><text x="440" y="188" fill="currentColor" text-anchor="start" font-weight="600">CAN_L</text><text x="155" y="95" fill="currentColor" text-anchor="middle" font-size="13">difference ≈ 0 V</text><text x="535" y="95" fill="currentColor" text-anchor="middle" font-size="13">difference ≈ 0 V</text><text x="330" y="145" fill="currentColor" text-anchor="middle" font-size="13">difference ≈ 2 V</text><text x="155" y="222" fill="currentColor" text-anchor="middle">recessive (1)</text><text x="330" y="222" fill="currentColor" text-anchor="middle" font-weight="600">dominant (0)</text><text x="535" y="222" fill="currentColor" text-anchor="middle">recessive (1)</text></svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: `On a running bus you probe both wires against ground during one bit: CAN_H reads about 3.5 V and CAN_L about 1.5 V. Which bit is on the bus?`,
            kind: 'circuit',
            choices: [
              {
                t: `A dominant 0`,
                ok: true,
                why: `The wires are about 2 V apart, which happens only when at least one node drives the bus. A driven bit is dominant, and dominant is logic 0.`,
              },
              {
                t: `A recessive 1`,
                why: `A recessive bit is the undriven state, where the terminators pull both wires together near 2.5 V. Here they are 2 V apart, so something is driving them.`,
              },
              {
                t: `No valid bit: both should be near 2.5 V`,
                why: `2.5 V on both wires is only one of the two valid states. The other one moves the wires apart, and that is a normal bit.`,
              },
            ],
          },
          {
            q: `Interference along the cable lifts both wires by 1 V for a moment during a recessive bit. What does a receiver read?`,
            kind: 'concept',
            choices: [
              {
                t: `Recessive: the difference stays near 0 V`,
                ok: true,
                why: `The receiver looks only at CAN_H minus CAN_L. Noise that moves both wires together cancels in that subtraction, which is why the pair is twisted and read differentially.`,
              },
              {
                t: `Dominant: both wires are now above 2.5 V`,
                why: `The absolute voltage of the wires is not what a receiver measures. It takes the difference, and a shift common to both wires leaves that unchanged.`,
              },
              {
                t: `An error, since the wires left their levels`,
                why: `A shift shared by both wires does not change the difference the receiver decodes, so nothing in the bit looks wrong to it.`,
              },
            ],
          },
        ],
      },
      `## Messages have identifiers, not addresses
On I2C you send a message to an address. CAN works differently: a CAN frame isn't sent *to* anyone. It carries an **identifier** that says what the message *is* ("engine speed", "door status"). Every node receives every frame and keeps the ones it cares about.

The identifier is 11 bits in the base format and 29 bits in the extended format.

The identifier has a second job: it's also the message's **priority**. To see how a number becomes a priority, we need to look at what happens when two nodes transmit at once.

## Arbitration
Any node may start transmitting when the bus is idle. So what happens if two start in the same bit time? Both transmit their identifier, most significant bit first, and **each reads the bus back while sending**. Deciding who gets the bus this way is called **arbitration**. For each bit, a node is in one of three situations:

- It sends recessive (1) and reads recessive. It carries on.
- It sends recessive (1) and reads **dominant (0)**. Now it knows someone else is sending a 0 in that position. It has lost, so it stops transmitting at once and becomes a receiver.
- It sends dominant. A node that sends dominant always reads dominant, so it carries on.

At the first bit where the identifiers differ, the node with the 0 wins, because dominant overrides recessive. So the **numerically lowest identifier wins**.

Notice that the winning frame isn't damaged. The winner never saw anything on the bus other than what it sent. No time is lost and nothing is retransmitted. The loser tries again when the bus is next idle.`,
      {
        t: 'predict',
        q: 'Three nodes start transmitting at the same instant with identifiers 0x65A, 0x659 and 0x6D0. Which one wins arbitration, and at which point do the others drop out?',
        choices: [
          {
            t: '0x659 wins. 0x6D0 drops out first, then 0x65A at the second-to-last bit',
            ok: true,
            why: 'Write the identifiers in binary: 0x65A = 110 0101 1010, 0x659 = 110 0101 1001, 0x6D0 = 110 1101 0000. Reading from the left, 0x6D0 is the first to send a 1 where the others send 0, so it drops out. After that, 0x65A and 0x659 stay the same until bit 1, where they differ.',
          },
          {
            t: '0x6D0 wins, because its identifier contains the most dominant (0) bits',
            why: "How many zeros an identifier has doesn't matter. Read from the most significant end and find the first bit position where the identifiers differ. Whoever has a 0 there decides it.",
          },
          {
            t: '0x65A wins, because its transmitter was the first to reach the bus',
            why: 'All three started in the same bit time, and the only thing that favours one sender over another is the bits of its identifier.',
          },
          {
            t: 'Nobody wins; all three frames are corrupted and are retried after a random delay',
            why: "That's how collision-detecting networks without bitwise arbitration behave. On a wired-AND bus, one of the frames passes through undamaged.",
          },
        ],
        reveal:
          "The lowest identifier wins, and here that's 0x659. This has a design consequence: you assign low identifiers to urgent messages. It also gives you a rule. Two nodes must never transmit the **same** identifier with different data, because then arbitration can't separate them and the frames collide in the data field.",
      },
      {
        t: 'widget',
        name: 'can-arbitration',
        caption:
          'Give the nodes identifiers and step through the arbitration bit by bit. At each bit, say which nodes are still transmitting before you advance.',
      },
      {
        t: 'check',
        questions: [
          {
            q: `Two nodes start at once with identifiers 0x3A0 and 0x3A8. Which one wins, and where does the other drop out?`,
            kind: 'concept',
            choices: [
              {
                t: `0x3A0 wins; 0x3A8 drops out at the bit worth 8`,
                ok: true,
                why: `In binary they are 011 1010 0000 and 011 1010 1000. They match until the bit worth 8, where 0x3A8 sends a recessive 1, reads back a dominant 0 and stops.`,
              },
              {
                t: `0x3A8 wins; 0x3A0 drops out at the bit worth 8`,
                why: `They do first differ at the bit worth 8, but the larger identifier has the 1 there. A node sending recessive while another sends dominant reads back a 0 and withdraws.`,
              },
              {
                t: `0x3A0 wins; 0x3A8 drops out at the first bit`,
                why: `Both identifiers start 011, so the first bits match and nobody can drop out there. A node loses only at a position where it sends 1 and another sends 0.`,
              },
            ],
          },
          {
            q: `You are adding a brake-pressure message and a cabin-temperature message to a bus. Identifiers 0x080 and 0x400 are free. How do you assign them?`,
            kind: 'arch',
            choices: [
              {
                t: `Brake 0x080, cabin 0x400`,
                ok: true,
                why: `The lower identifier wins arbitration, so the urgent brake message should carry it. It then never waits behind the cabin message.`,
              },
              {
                t: `Brake 0x400, cabin 0x080`,
                why: `This makes the less urgent message win every collision with the brake message. A low identifier is the high priority, so the larger number loses.`,
              },
              {
                t: `Either way, as arbitration never delays a frame`,
                why: `Arbitration costs the winner nothing, but the loser waits for the bus. The identifiers decide which message is the loser, so the assignment matters.`,
              },
            ],
          },
        ],
      },
      `## The frame
The identifier is only the start of a CAN frame. Here is the whole thing, field by field.`,
      {
        t: 'ascii',
        caption:
          'This is a classical CAN data frame in the base format (11-bit identifier). The second row gives each field width in bits.',
        text: `| SOF | Identifier | RTR | IDE | r0 | DLC |    Data     |   CRC   | CRC del | ACK | ACK del |  EOF  |
|  1  |     11     |  1  |  1  | 1  |  4  | 0..64 (0-8B)|   15    |    1    |  1  |    1    |   7   |
|<---- arbitration ----->|<--- control --->|             |<-- CRC field -->|<- ACK field ->|
|<---------------- bit stuffing applies from SOF to the end of the CRC ---->|`,
      },
      `- **SOF** (start of frame): one dominant bit. Its falling edge synchronises every node.
- **Identifier** and **RTR**: together these are the arbitration field. RTR is dominant for a data frame and recessive for a remote request (a frame that asks for data). Since dominant wins, data beats a request for the same identifier.
- **IDE**: tells base format from extended format. **DLC**: the data length code, 0 to 8 bytes.
- **Data**: up to 8 bytes.
- **CRC**: a 15-bit CRC over everything before it. Every receiver computes it too, and compares.
- **ACK slot**: the transmitter sends recessive here. **Every node that received the frame with a correct CRC drives this bit dominant.** So the transmitter learns that at least one node heard it. A node alone on a bus gets no ACK, counts an error, and retransmits for ever. That's a common symptom on a first bench set-up, and we'll come back to it.
- **EOF** (end of frame): seven recessive bits.

### Bit stuffing
There is no clock wire, so how do receivers know where each bit starts? They stay aligned by using the edges in the data. The trouble is that a long run of identical bits has no edges.

CAN's answer is **bit stuffing**. After every five identical bits, the transmitter must insert one bit of the **opposite** level, and receivers remove it again. For example, the data 0x00 0x00 goes onto the wire as groups of five 0s, each followed by a 1.

Two things follow. A CAN frame's length on the wire depends on its content. And a run of six identical bits is illegal, which gives CAN its error signal.

### Errors
Every node checks every frame, looking for five kinds of error: a stuffing violation, a CRC mismatch, wrong fixed-format bits, a missing ACK, and (when it's the one transmitting) a bit read back different from the one it sent.

A node that detects an error immediately sends an **error frame**: six dominant bits. That's a deliberate stuffing violation, and it destroys the frame for everyone. All nodes discard the frame, and the transmitter sends it again automatically. The result is that either everybody accepts a frame or nobody does.

But this creates a new risk. What stops a faulty node from destroying every frame for ever? Each controller keeps a **transmit error counter** and a **receive error counter**. Errors add to them, and successful frames subtract.

Above 127, a node becomes **error passive** and may no longer send dominant error flags. If its transmit counter exceeds 255, it goes **bus-off** and stops transmitting entirely until it is restarted. So a broken node removes itself from the bus, which is how CAN meets the fourth requirement from the start of the lesson.

### Bit timing, in outline
Each bit is divided into small equal steps called time quanta. You configure how many quanta lie before and after the **sample point**, the moment within the bit where the node reads the bus. It's typically placed around 75 to 87 % of the way through the bit, so that the signal has had time to travel the length of the cable and settle.

All nodes must be configured for the same bit rate, and their sample points should be similar.

Bus length limits the bit rate, and arbitration is the reason. For a node to read back what the others are sending, a bit has to travel to the far end and back within one bit time. In practice, 1 Mbit/s is usable to a few tens of metres, and 125 kbit/s to several hundred.

### CAN FD
**CAN FD** (flexible data rate) keeps the arbitration scheme and adds two things. A frame can carry up to 64 data bytes. And the bit rate can switch to a higher value for the data portion, after arbitration is over and only one node is transmitting.

Classical-only controllers don't tolerate FD frames. They see the FD-specific bits as errors and destroy the frame, so check what each node supports. In ESP-IDF v6.1 only a few newer chips declare an FD-capable TWAI controller (\`SOC_TWAI_FD_SUPPORTED\` is set for the ESP32-C5 and ESP32-H4, not for the ESP32, S3, C3 or C6).`,
      {
        t: 'figure',
        caption: `One bit at 500 kbit/s with the sample point at 80 %, as in the code below. The split into 10 time quanta is illustrative; the driver chooses the real number.`,
        svg: `<svg viewBox="0 0 680 185" role="img" aria-label="One CAN bit divided into ten time quanta with the sample point after the eighth" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14"><rect x="60" y="70" width="56" height="36" fill="var(--surface)" stroke="currentColor" stroke-width="1"/><text x="88.0" y="93" fill="var(--muted)" text-anchor="middle" font-size="13">1</text><rect x="116" y="70" width="56" height="36" fill="var(--surface)" stroke="currentColor" stroke-width="1"/><text x="144.0" y="93" fill="var(--muted)" text-anchor="middle" font-size="13">2</text><rect x="172" y="70" width="56" height="36" fill="var(--surface)" stroke="currentColor" stroke-width="1"/><text x="200.0" y="93" fill="var(--muted)" text-anchor="middle" font-size="13">3</text><rect x="228" y="70" width="56" height="36" fill="var(--surface)" stroke="currentColor" stroke-width="1"/><text x="256.0" y="93" fill="var(--muted)" text-anchor="middle" font-size="13">4</text><rect x="284" y="70" width="56" height="36" fill="var(--surface)" stroke="currentColor" stroke-width="1"/><text x="312.0" y="93" fill="var(--muted)" text-anchor="middle" font-size="13">5</text><rect x="340" y="70" width="56" height="36" fill="var(--surface)" stroke="currentColor" stroke-width="1"/><text x="368.0" y="93" fill="var(--muted)" text-anchor="middle" font-size="13">6</text><rect x="396" y="70" width="56" height="36" fill="var(--surface)" stroke="currentColor" stroke-width="1"/><text x="424.0" y="93" fill="var(--muted)" text-anchor="middle" font-size="13">7</text><rect x="452" y="70" width="56" height="36" fill="var(--surface)" stroke="currentColor" stroke-width="1"/><text x="480.0" y="93" fill="var(--muted)" text-anchor="middle" font-size="13">8</text><rect x="508" y="70" width="56" height="36" fill="var(--surface)" stroke="currentColor" stroke-width="1"/><text x="536.0" y="93" fill="var(--muted)" text-anchor="middle" font-size="13">9</text><rect x="564" y="70" width="56" height="36" fill="var(--surface)" stroke="currentColor" stroke-width="1"/><text x="592.0" y="93" fill="var(--muted)" text-anchor="middle" font-size="13">10</text><path d="M60 55V62M60 58H506M506 55V62" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M510 55V62M510 58H620M620 55V62" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/><text x="284.0" y="46" fill="currentColor" text-anchor="middle">8 quanta before the sample point (1.6 µs)</text><text x="564.0" y="46" fill="currentColor" text-anchor="middle">2 quanta (0.4 µs)</text><path d="M508 64V120" stroke="var(--copper)" stroke-width="3" fill="none" stroke-linejoin="round" stroke-linecap="round"/><text x="60" y="138" fill="currentColor" text-anchor="middle" font-size="13">0 µs</text><text x="620" y="138" fill="currentColor" text-anchor="middle" font-size="13">2 µs</text><text x="508" y="138" fill="currentColor" text-anchor="middle" font-weight="600">sample point (80 %)</text><text x="340" y="172" fill="var(--muted)" text-anchor="middle" font-size="13">One bit at 500 kbit/s, split here into 10 time quanta (illustrative)</text></svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: `In the middle of a data field, after a 0, a transmitter sends eight 1 bits in a row. How many bits does that run take on the wire?`,
            kind: 'concept',
            choices: [
              {
                t: `9`,
                ok: true,
                why: `After five identical bits the transmitter inserts one opposite bit, then sends the remaining three 1s: 5 + 1 + 3 = 9. A run of three is too short to need another stuff bit.`,
              },
              {
                t: `8`,
                why: `That would put eight identical bits on the wire in a row, and a run of six already counts as a stuffing violation.`,
              },
              {
                t: `10`,
                why: `A stuff bit follows each run of five identical bits. The second group here is only three 1s long, so it gets none.`,
              },
            ],
          },
          {
            q: `A controller's transmit error counter reads 140 and its receive counter 10. What may it still do?`,
            kind: 'concept',
            choices: [
              {
                t: `Transmit, but not send dominant error flags`,
                ok: true,
                why: `Above 127 a node is error passive. It still takes part in traffic, but it may no longer destroy frames with dominant error flags. Bus-off comes only above 255.`,
              },
              {
                t: `Nothing: it has gone bus-off and must be restarted by firmware`,
                why: `Bus-off needs the transmit counter above 255. At 140 the node has crossed the first threshold only.`,
              },
              {
                t: `Everything: no error state starts below 255`,
                why: `There are two thresholds. 255 is the one for bus-off, but a lower one at 127 already limits what the node may send.`,
              },
            ],
          },
        ],
      },
      {
        t: 'exercise',
        prompt:
          'A classical CAN data frame with 8 data bytes has 111 bits including the 3-bit gap that must follow it, before any stuff bits. At 500 kbit/s, how many microseconds does it occupy the bus (ignoring stuff bits)?',
        hints: [
          'Start with one bit. How long does it last at this bit rate?',
          'At 500 kbit/s, one bit lasts 1 / 500 000 s = 2 µs.',
          'The frame is 111 bits, so multiply: 111 bits × 2 µs.',
        ],
        solution:
          "One bit lasts 2 µs, so the frame takes 111 × 2 µs = **222 µs**. Stuff bits can add up to roughly 20 % in the worst case. Turn that around and you get the capacity of the bus: at 500 kbit/s it carries at most about 4000 full frames per second. A low-priority message also has to wait behind every higher-priority one. So worst-case latency is something you calculate for the whole system. You can't read it off one node.",
        answer: { type: 'number', value: 222, tol: 2, unit: 'µs' },
      },
      {
        t: 'exercise',
        prompt: `A probe on a transceiver's RX pin shows a frame starting on an idle bus. Written as logic levels (0 = dominant, 1 = recessive), one per bit time, the first thirteen bits are:

\`0 0 1 1 1 1 1 0 0 0 1 0 1\`

The first bit is SOF. What is the 11-bit identifier? Answer in hex (for example 0x123).`,
        hints: [
          "Receivers don't see the identifier directly, because the transmitter has inserted extra bits according to one rule. Where in this sequence does that rule fire?",
          'After five identical bits in a row, the next bit is a stuff bit of the opposite level, and it carries no data. Bits 3 to 7 here are five 1s, so the 0 after them has to be removed. (SOF counts towards a run too, but here the run it starts is only two bits long.)',
          'Drop SOF and the stuff bit. The bits that remain, most significant first, are 0 1 1 1 1 1 0 0 1 0 1. Group them as 011 1110 0101 and convert to hex.',
        ],
        solution:
          "First remove SOF, which leaves `0 1 1 1 1 1 0 0 0 1 0 1`. The five consecutive 1s are followed by a stuff bit (the first 0 after them), so delete it: `0 1 1 1 1 1 0 0 1 0 1`. Now read most significant bit first: 011 1110 0101 = **0x3E5**.\n\nIf you read the first eleven bits after SOF without de-stuffing, you get 0x3E2, which is a different message. That's why you can't decode CAN by counting bit positions. It's also why a decoder needs the exact bit rate: without it, it can't tell how many bits a long run contains.",
        answer: {
          type: 'text',
          accept: ['^\\s*(0x)?3e5\\s*$'],
          nudge:
            'If you got 0x3E2 you kept the stuff bit: after five identical bits in a row, the next bit is not data. If you got something else, check that you dropped SOF and read most significant bit first.',
        },
      },
      {
        t: 'worked',
        title: `Checking bus load before adding a node`,
        problem: `A machine's CAN bus runs at 250 kbit/s and already carries 400 frames per second, each with 8 data bytes. You want to add a node that sends 200 more 8-byte frames per second. Use the lesson's figures: 111 bits per 8-byte frame including the gap after it, and up to roughly 20 % extra for stuff bits in the worst case. What is the worst-case bus load afterwards?`,
        steps: [
          { ask: `How long does one bit last at 250 kbit/s?`, md: `1 / 250 000 s = **4 µs**.` },
          {
            ask: `How long can one 8-byte frame occupy the bus in the worst case?`,
            md: `111 bits × 1.2 = 133.2 bits. At 4 µs each, that is 133.2 × 4 µs = **532.8 µs**.`,
          },
          {
            ask: `What share of each second do the existing frames use?`,
            md: `400 × 532.8 µs = 213.1 ms per second, which is **21.3 %** of the bus.`,
          },
          {
            ask: `And after the new node joins?`,
            md: `The new frames add 200 × 532.8 µs = 106.6 ms per second, or **10.7 %**. Together that is 600 × 532.8 µs = 319.7 ms per second, about **32 %**.`,
          },
          {
            ask: `Is that enough to connect it?`,
            md: `The load leaves room, but load is only half the question. Give the new messages identifiers that don't win against existing urgent ones, check that none of them reuses an identifier already on the bus, and run the node on a bench copy of the bus before it joins the real one.`,
          },
        ],
        takeaway: `Worst-case frame time × frame rate, summed over every message, gives the load. As the exercise above said, latency and load are properties of the whole bus, so you check them for the system before you change it.`,
      },
      {
        t: 'code',
        lang: 'c',
        status: 'idf-checked',
        caption:
          "Sending one classical CAN frame with ESP-IDF's TWAI node driver. Every call, type and field was checked against the ESP-IDF v6.1 headers esp_twai.h and esp_twai_onchip.h, but the code was not compiled as a whole and not run on a board.",
        code: String.raw`#include "esp_twai.h"
#include "esp_twai_onchip.h"

static twai_node_handle_t node;

void can_init(void)
{
    const twai_onchip_node_config_t cfg = {
        .io_cfg = { .tx = 4, .rx = 5, .quanta_clk_out = -1, .bus_off_indicator = -1 },
        .bit_timing = { .bitrate = 500000, .sp_permill = 800 },
        .fail_retry_cnt = -1,               /* retransmit until acknowledged */
        .tx_queue_depth = 4,
    };
    ESP_ERROR_CHECK(twai_new_node_onchip(&cfg, &node));
    ESP_ERROR_CHECK(twai_node_enable(node));
}

esp_err_t can_send_speed(uint16_t rpm)
{
    static uint8_t data[2];                 /* must outlive the call: see below */
    static twai_frame_t frame = {
        .header = { .id = 0x123, .dlc = 2 },
        .buffer = data,
        .buffer_len = sizeof data,
    };
    data[0] = (uint8_t)(rpm >> 8);          /* big-endian on the wire */
    data[1] = (uint8_t)rpm;
    esp_err_t err = twai_node_transmit(node, &frame, 100);
    if (err != ESP_OK) return err;          /* queue full, or the node is bus-off */
    return twai_node_transmit_wait_all_done(node, 100);
}`,
        explain: [
          {
            lines: '9',
            md: "TX and RX are the logic-level pins. They go to the **transceiver**, and the transceiver connects to the bus. The pin numbers here are examples, so choose yours from your board's pin table.",
          },
          {
            lines: '10',
            md: 'This sets the bit rate and the sample point (800 per mille = 80 % of the way through the bit). The driver works out the time quanta for you. Every node on the bus must use the same bit rate.',
          },
          {
            lines: '11',
            md: 'With -1 the controller retries a frame for ever, as the CAN standard describes. This is the setting that produces the "one node on the bench" symptom below. For a first test with a single node, `.flags.enable_self_test = 1` makes the controller not require an ACK.',
          },
          {
            lines: '22',
            md: 'This is a base-format (11-bit) data frame, so `ide` and `rtr` are left at 0. Remember that the identifier 0x123 is also the priority of this message in arbitration.',
          },
          {
            lines: '20-21, 28',
            md: "The driver doesn't copy the frame. It keeps the pointers and sends from an interrupt, so the frame and its data buffer must stay valid until the transmission has finished. That's why both are `static` here. If the frame lived on the stack of a function that returned early, the driver would read it after it had gone.",
          },
          {
            lines: '30',
            md: "This call blocks until the queue is empty, which means the frame was acknowledged by another node (or the time ran out). If you get `ESP_ERR_TIMEOUT` here on a bench with a single node, that's the missing ACK. Your software is fine.",
          },
        ],
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'One node on the bench',
        md: "A single CAN node, correctly wired and terminated, looks broken. It transmits the same frame over and over, and its error counter climbs. Nothing is wrong with it. Nobody is there to fill the ACK slot.\n\nTo fix that, add a second node. A USB-CAN adapter counts, as long as it's in normal mode and not listen-only mode. Or use the controller's self-test or no-ACK mode for a first check.\n\nThe opposite mistake is leaving an analyser in normal mode on someone else's bus. There it acknowledges frames that would otherwise have gone unacknowledged. When you only want to observe, use listen-only mode.",
      },
      {
        t: 'callout',
        kind: 'security',
        title: 'CAN has no notion of who sent a frame',
        md: 'Any node can transmit any identifier, and receivers have no way to tell who did. The CRC detects accidental corruption only.\n\nSo a node that is compromised, or a device plugged into the bus, can impersonate any message. It can also force another node bus-off by corrupting its frames.\n\nAuthenticity has to be added above CAN, with a message authentication code and a freshness counter. The security section covers how. Experiment only on a bench network you own.',
      },
      {
        t: 'callout',
        kind: 'safe',
        title: `Without breaking anything: connecting to a working CAN bus`,
        md: `A node on a running bus takes part from its first bit. If its bit rate is wrong, it sees errors in every frame and sends error frames that destroy them for every node, so one misconfigured adapter can stop a working network. If it is in normal mode, it acknowledges frames, which can hide a fault in another node.

So join a bus you don't own only with permission, and join it in listen-only mode first. Confirm that frames decode cleanly at the bit rate you set before you switch to normal mode. Measure termination with every node powered off, and add a terminator only at a physical end of the cable, after the 60 Ω check says one is missing.`,
      },
      `## A harder case: it works on the bench but not in the machine
Here's a fault that uses most of this lesson. A three-node bus works on the bench with 30 cm of wire and no termination at all. Installed in a machine with 25 m of cable, it produces bursts of error frames at 500 kbit/s, but it runs at 125 kbit/s. Why?

Start with the bench. On 30 cm, the reflections from the unterminated ends die away within a fraction of a bit, and the transceivers' internal biasing is enough to return the bus to recessive.

Now the machine. Over 25 m, an edge takes on the order of 125 ns each way. Reflections arrive well into the bit, and without the terminators the recessive level recovers slowly.

Whether that matters depends on the bit time. At 125 kbit/s a bit lasts 8 µs, and the sample point still comes after the mess has settled. At 500 kbit/s a bit lasts 2 µs, and it doesn't.

Running slower hides the fault, but it isn't the fix. The fix is two 120 Ω terminators at the two physical ends of the cable, verified with the 60 Ω measurement.`,
      {
        t: 'worked',
        title: `Finding an extra terminator`,
        problem: `A three-node bus, with A at one end of the cable, B in the middle and C at the other end, reads **40 Ω** between CAN_H and CAN_L with all power off. Each node's board can fit a 120 Ω terminator. Which node has one it shouldn't, and how do you prove it without guessing?`,
        steps: [
          {
            ask: `What does 40 Ω mean?`,
            md: `n equal 120 Ω resistors in parallel read 120 / n Ω, and 120 / 3 = **40 Ω**. So three terminators are fitted, one more than the two the bus needs.`,
          },
          {
            ask: `Which node should not have one?`,
            md: `Terminators belong at the two physical ends of the cable, so A and C should have them and B should not. That makes B the first suspect.`,
          },
          {
            ask: `How do you confirm it, with the power still off?`,
            md: `Unplug B from the bus and measure again at the cable. Two terminators in parallel read 120 / 2 = **60 Ω**. If the reading moves from 40 Ω to 60 Ω, B carried the extra one.`,
          },
          {
            ask: `What do you do about it?`,
            md: `Remove or disable B's terminator, in whatever way its board provides (check the schematic), reconnect B and measure once more. Expect 60 Ω with all three nodes connected, and only then power up.`,
          },
        ],
        takeaway: `One, two or three 120 Ω terminators read 120, 60 or 40 Ω. Measure unpowered, change one node at a time, and remeasure after every change.`,
      },
      {
        t: 'callout',
        kind: 'safe',
        title: `Without breaking anything: changing the bit rate of a deployed bus`,
        md: `Every node on a bus must use the same bit rate. A node switched to a new rate on its own sees errors in every frame and sends error frames until its counters make it error passive, and it can no longer understand the others. So a bit-rate change is a change to the whole network: plan it for every node, make sure you can still reach each one to reconfigure or reflash it if something goes wrong, and try it on a bench copy first. As the case above shows, a lower rate can also hide a wiring fault that you should fix instead.`,
      },
      {
        t: 'refs',
        items: [
          {
            title: 'ESP-IDF: TWAI driver (docs source)',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/peripherals/twai.rst',
            note: "Covers Espressif's CAN-compatible controller: transceiver wiring, bit timing and error states.",
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'Nodes with identifiers 0x120 and 0x0F0 begin transmitting simultaneously. What happens?',
        kind: 'concept',
        choices: [
          {
            t: '0x0F0 wins at the first differing bit; 0x120 retries later; no frame is damaged',
            ok: true,
            why: 'Look at the bit worth 0x100: 0x0F0 has a 0 there and 0x120 has a 1. Dominant overrides recessive, so the node that sent recessive sees a 0 on the bus and withdraws.',
          },
          {
            t: '0x120 wins, because higher identifiers carry higher priority on the bus',
            why: 'Priority comes from the electrical rule that a dominant 0 overrides a recessive 1. That rule favours smaller numbers, and 0x120 is the larger one.',
          },
          {
            t: 'Both frames are destroyed in the collision and both nodes retransmit after a delay',
            why: "That's what happens on buses without bitwise arbitration. Here the losing node stops before it has disturbed any bit of the winner.",
          },
        ],
      },
      {
        q: 'With power off, a multimeter between CAN_H and CAN_L reads 120 Ω. What does that tell you?',
        kind: 'circuit',
        choices: [
          {
            t: 'Only one termination resistor is present',
            ok: true,
            why: 'Two 120 Ω terminators in parallel read 60 Ω. If the meter reads 120 Ω, one of them is missing.',
          },
          {
            t: 'The bus is correctly terminated with the standard 120 Ω',
            why: 'Correct termination is two resistors, one at each end, and the meter sees them in parallel. Work out what two 120 Ω resistors in parallel would read.',
          },
          {
            t: 'There is a short between the two wires somewhere along the cable',
            why: 'A short would read close to 0 Ω. This reading is exactly the value of a terminator.',
          },
        ],
      },
      {
        q: 'Why does CAN insert a stuff bit after five identical bits?',
        kind: 'concept',
        choices: [
          {
            t: 'To guarantee enough edges for receivers to stay synchronised',
            ok: true,
            why: 'Receivers re-align their timing on transitions. Without stuffing, a long run of equal bits would give them no transitions, and their timing would drift.',
          },
          {
            t: 'To pad every frame to the same length so that timing is predictable',
            why: 'Stuffing makes the length of a frame depend on its content, which is the opposite of making every frame the same length.',
          },
          {
            t: 'To add redundancy from which a receiver can correct a damaged bit',
            why: 'Stuff bits carry no information about the data. CAN detects errors using the CRC and violations of the stuffing rule, and nothing in CAN corrects them.',
          },
        ],
      },
      {
        q: 'A newly built node is the only device on a correctly terminated bus. It sends one frame. What do you observe?',
        kind: 'arch',
        choices: [
          {
            t: 'It retransmits the frame continuously: nobody fills the ACK slot',
            ok: true,
            why: 'The transmitter needs at least one receiver to drive the ACK bit dominant. Without that, the frame counts as failed and is sent again.',
          },
          {
            t: 'It sends the frame once and reports success, since nothing collided with it',
            why: 'For a frame to succeed, another node has to acknowledge it. A transmitter on its own never gets that acknowledgement.',
          },
          {
            t: 'It goes bus-off after the first frame because the error counter overflows',
            why: "Missing acknowledgements do make the node error passive. But by the standard's rules, that particular error then stops increasing the counter, so the node never reaches bus-off this way.",
          },
        ],
      },
      {
        q: 'Why can a microcontroller with a built-in CAN (or TWAI) controller not be wired straight to the bus?',
        kind: 'circuit',
        choices: [
          {
            t: 'Its TX and RX are logic-level pins; a transceiver makes the differential levels',
            ok: true,
            why: "The controller implements the protocol. Driving and sensing the differential pair, with the fault tolerance that needs, is the transceiver's job.",
          },
          {
            t: 'The controller cannot generate the CRC and stuff bits without a transceiver',
            why: 'The CRC, stuffing, arbitration and error handling are all done by the controller logic. The transceiver is purely electrical.',
          },
          {
            t: 'It can be, using two open-drain GPIOs with pull-ups as CAN_H and CAN_L',
            why: "Open-drain pins give you a single-ended wired-AND. Other CAN nodes expect a differential pair with particular voltage levels and common-mode range, and two GPIOs don't provide that.",
          },
        ],
      },
      {
        q: 'What stops a node with a faulty transmitter from blocking a CAN bus for ever?',
        kind: 'security',
        choices: [
          {
            t: 'Its transmit error counter rises until the controller goes bus-off',
            ok: true,
            why: 'This is called fault confinement, and it is built into every controller: if the errors persist, the node takes itself off the bus.',
          },
          {
            t: 'The other nodes detect the faulty node and vote to disconnect it from the bus',
            why: 'No node has authority over another, and CAN has no message for this. Each controller judges only itself, using its own counters.',
          },
          {
            t: 'The termination resistors absorb the energy of the faulty frames',
            why: 'Terminators are passive parts whose job is to prevent reflections. They have no effect on which frames are sent.',
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ 7
  {
    id: 'proto-usb',
    title: 'USB fundamentals',
    minutes: 40,
    summary:
      'This lesson gives you enough USB to understand what happens when you plug a board in, and why it shows up under the device name it does.',
    skills: ['proto-usb-enum'],
    blocks: [
      `## What USB is, at overview depth
You've plugged a development board into a PC many times by now. Here's a puzzle from that everyday act. On Linux, an ESP32 board appears as \`/dev/ttyUSB0\`. An ESP32-S3 board appears as \`/dev/ttyACM0\`. A third board doesn't appear at all until you install a driver. All three are "USB serial", so why do they look different to the host?

The answer is in how USB works. USB connects a host computer to devices that describe themselves to it, and the host's operating system chooses a driver from that description. The descriptions are called **descriptors**. The descriptors each device returns explain the difference between those three boards, and they identify what a device is.

USB is far more complex than the other buses in this section, and it's rarely implemented from scratch. So this lesson gives you the model at overview depth: enough to read \`lsusb\` output, pick a device class, and debug a board that doesn't appear.

## One host, many devices
USB is strictly **host-driven**. The host (your PC) starts every transfer, and a device speaks only when asked. Compare that with CAN, where nodes compete for the bus. USB has no arbitration, because there is never anyone to arbitrate with: the host polls each device in turn.

Hubs fan the bus out into a tree with the host at the root. A device can't talk to another device.

(USB On-The-Go and USB-C role swapping let one port play either role, but at any moment one end is the host.)

## The wires
A USB 2.0 cable has four conductors: **VBUS** (5 V from the host), **GND**, and a twisted pair called **D+** and **D−**. The pair carries differential data, and it's half duplex: one end sends at a time. USB 2.0 defines three speeds:

| Speed name | Bit rate | Typical use |
|---|---|---|
| Low speed | 1.5 Mbit/s | keyboards, mice |
| Full speed | 12 Mbit/s | serial adapters, most microcontrollers |
| High speed | 480 Mbit/s | storage, cameras, logic analysers |

USB 3.x adds further pairs for much higher rates, and falls back to these speeds on the original pair.

### How the host notices a device
If the host starts everything, how does it find out that you plugged something in? With nothing attached, the host's pull-down resistors hold both data lines low. A device announces itself with a 1.5 kΩ **pull-up**: on D+ for full speed, on D− for low speed. The host sees one line rise, and from that it knows a device is present and what speed it is.

This matters when you debug. If your custom board is invisible to the PC, that pull-up is the first suspect, because it's often inside the MCU and enabled by software. The second suspect is D+ and D− being swapped.

There is no clock wire. Like CAN, USB recovers timing from the data, and it uses bit stuffing (after six 1s) to guarantee transitions.

## Enumeration: what happens when you plug in
Once the host has seen the pull-up, it goes through a fixed sequence to find out what the device is and get it ready. This sequence is called **enumeration**:

1. The host detects the pull-up and **resets** the port. The device now answers at **address 0**.
2. The host asks address 0 for the first part of the **device descriptor**.
3. The host assigns a unique **address** (1 to 127) with a Set Address request.
4. The host reads the full device descriptor, then the **configuration descriptor** with its **interface** and **endpoint** descriptors, and any **string descriptors**.
5. The operating system uses those descriptors to choose a driver.
6. The host selects a configuration (Set Configuration). The device is now usable.

If any step fails, Linux logs something like "device descriptor read error" in \`dmesg\`. That particular message means the electrical link or the device's firmware failed in step 2, before any driver was involved. Knowing the steps tells you where to look.

## Descriptors
Descriptors are small data structures that the device returns to describe itself. They nest, from the whole device down to a single data pipe:

- **Device descriptor**: the USB version, the **vendor ID (VID)** and **product ID (PID)**, the device class and the number of configurations. \`lsusb\` prints the VID:PID pair.
- **Configuration descriptor**: the power requirement and the number of interfaces.
- **Interface descriptor**: one *function* of the device, with a **class**, subclass and protocol code. A device with several interfaces is a **composite device**: one cable, several functions.
- **Endpoint descriptor**: one data pipe, with its number, direction, transfer type and maximum packet size.

## Endpoints and transfer types
The last descriptor in that list needs explaining. An **endpoint** is a numbered buffer in the device, and all data moves through endpoints.

Directions are named from the host's point of view: **IN** is device-to-host, and **OUT** is host-to-device. That holds even when you're writing device firmware, where "IN" means the data you send. Endpoint 0 always exists and carries control requests.

Each endpoint uses one of four transfer types, and they differ in what they guarantee:

| Transfer type | Guarantees | Used for |
|---|---|---|
| **Control** | reliable, structured request/response | enumeration, configuration (endpoint 0) |
| **Bulk** | reliable, no timing guarantee, uses spare bus time | serial data, storage |
| **Interrupt** | reliable, polled at a guaranteed maximum interval | keyboards, mice, status notifications |
| **Isochronous** | guaranteed bandwidth, **no retry** on error | audio, video |

The name "interrupt" is misleading if you're thinking of the interrupts from earlier in the course. The device can't interrupt anyone. What the host does is promise to ask often enough.

## Device classes
If every USB device needed its own driver, plugging things in would be much more painful than it is. A **class** is a standard protocol on top of USB, so that one generic driver in the operating system works for every device that conforms to it. These are the classes you'll meet most:

- **CDC-ACM** (communications device class, abstract control model): a virtual serial port. Linux binds its \`cdc_acm\` driver and creates \`/dev/ttyACM0\`.
- **HID** (human interface device): keyboards, mice, game controllers, and any device that exchanges small reports. It needs no driver install on any OS, which also makes it popular for custom devices.
- **MSC** (mass storage class): the device looks like a disk.
- **DFU** (device firmware upgrade): a standard way to download firmware over USB, used by many bootloaders.
- **Vendor-specific** (class 0xFF): there's no standard, so it needs the vendor's driver.

## Why one board is ttyUSB0 and another is ttyACM0
We now have what we need to answer the puzzle from the start of the lesson.

### Boards with a bridge chip
Many development boards don't connect the MCU to USB at all. They carry a separate **USB-to-UART bridge** chip (families such as CP210x, CH340 and FT232). The bridge uses a **vendor-specific** protocol. Linux has a driver for each family under its "USB serial" framework, and those drivers create **\`/dev/ttyUSB*\`**.

Behind the bridge is a real UART with a real baud rate, wired to the MCU's UART0. Usually two of the bridge's modem-control outputs (DTR and RTS) are also wired to the reset and boot-mode pins, so that the flashing tool can put the chip into its bootloader.

### Chips with USB built in
Other chips have a USB device controller inside and present a **CDC-ACM** interface themselves, so they appear as **\`/dev/ttyACM*\`**.

The ESP32-S3, C3 and C6 contain a fixed-function **USB Serial/JTAG controller**. It provides a CDC-ACM console, flashing and JTAG debugging over one cable (on the ESP32-S3 its D+ and D− are GPIO20 and GPIO19). There is no UART anywhere in that path. The "baud rate" you select is ignored, because the bytes travel in USB packets.

The original ESP32 has no USB hardware, which is why its boards always carry a bridge. The ESP32-S3 additionally has a USB OTG controller, on which your firmware can implement its own device classes.

So the device name identifies the driver, and the driver identifies the hardware. These commands show you both:`,
      {
        t: 'code',
        lang: 'bash',
        status: 'reviewed',
        caption:
          'Identifying a USB serial device on Linux. These are standard tools, and the output you get depends on your hardware.',
        code: String.raw`lsusb                          # one line per device: bus, address, VID:PID, name
sudo dmesg --follow            # leave running, then plug the board in
lsusb -v -d 303a:              # full descriptors for devices with this vendor ID
udevadm info -q property -n /dev/ttyACM0 | grep -E 'ID_VENDOR|ID_MODEL|ID_USB_DRIVER'
ls -l /dev/serial/by-id/       # stable names that do not change with plug order`,
        explain: [
          {
            lines: '2',
            md: 'The kernel log shows you enumeration as it happens: the new address, the VID:PID, the strings, and which driver claimed which interface. If nothing at all appears when you plug in, the fault is electrical. Suspect the cable (many are charge-only, with no data wires), the pull-up, or the power.',
          },
          {
            lines: '3',
            md: 'This prints the descriptor tree described above. Look for `bInterfaceClass`: 2 and 10 are the CDC control and data interfaces, 3 is HID, 8 is mass storage, and 255 is vendor-specific. Replace the vendor ID with the one `lsusb` printed for your device.',
          },
          {
            lines: '5',
            md: 'The names `ttyUSB0` and `ttyACM0` are handed out in plug order, so the same board can get a different name next time. The `by-id` links are derived from the descriptors and the serial number, so they are stable. Use those in your scripts.',
          },
        ],
      },
      `Here are the same six steps drawn as messages between host and device, with the electrical attach event first.`,
      {
        t: 'figure',
        caption: `Enumeration as messages between host and device, numbered as in the list above. Dashed arrows are the device's replies; the spacing is not to scale.`,
        svg: `<svg viewBox="0 0 680 372" role="img" aria-label="Sequence of enumeration messages between host and device" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14"><rect x="70" y="12" width="140" height="40" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="140.0" y="37.0" fill="currentColor" text-anchor="middle" font-weight="600">Host</text><rect x="470" y="12" width="140" height="40" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="540.0" y="37.0" fill="currentColor" text-anchor="middle" font-weight="600">Device</text><path d="M140 52V364" stroke="var(--line)" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="5 4"/><path d="M540 52V364" stroke="var(--line)" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="5 4"/><path d="M538 80L144 80" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M144 80L153.2 76.1L153.2 83.9Z" fill="currentColor" stroke="none"/><text x="340" y="73" fill="currentColor" text-anchor="middle" font-size="13">pull-up on D+ or D−: a device is present</text><path d="M142 120L536 120" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M536 120L526.8 123.9L526.8 116.1Z" fill="currentColor" stroke="none"/><text x="340" y="113" fill="currentColor" text-anchor="middle" font-size="13">1. bus reset; device answers at address 0</text><path d="M142 160L536 160" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M536 160L526.8 163.9L526.8 156.1Z" fill="currentColor" stroke="none"/><text x="340" y="153" fill="currentColor" text-anchor="middle" font-size="13">2. get first part of device descriptor</text><path d="M538 182L144 182" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="5 4"/><path d="M144 182L153.2 178.1L153.2 185.9Z" fill="currentColor" stroke="none"/><path d="M142 222L536 222" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M536 222L526.8 225.9L526.8 218.1Z" fill="currentColor" stroke="none"/><text x="340" y="215" fill="currentColor" text-anchor="middle" font-size="13">3. set address (1 to 127)</text><path d="M142 262L536 262" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M536 262L526.8 265.9L526.8 258.1Z" fill="currentColor" stroke="none"/><text x="340" y="255" fill="currentColor" text-anchor="middle" font-size="13">4. read device, configuration, strings</text><path d="M538 284L144 284" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="5 4"/><path d="M144 284L153.2 280.1L153.2 287.9Z" fill="currentColor" stroke="none"/><path d="M142 356L536 356" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M536 356L526.8 359.9L526.8 352.1Z" fill="currentColor" stroke="none"/><text x="340" y="349" fill="currentColor" text-anchor="middle" font-size="13">6. set configuration: device is usable</text><rect x="150" y="298" width="380" height="24" rx="4" fill="var(--surface)" stroke="currentColor" stroke-width="1"/><text x="340" y="315" fill="currentColor" text-anchor="middle" font-size="13">5. host OS chooses a driver from the descriptors</text></svg>`,
      },
      {
        t: 'check',
        questions: [
          {
            q: `\`dmesg\` shows "device descriptor read error" when you plug in a board you built. Which action is worth taking first?`,
            kind: 'circuit',
            choices: [
              {
                t: `Check the D+ and D− wiring and the cable`,
                ok: true,
                why: `This error comes from step 2, before any driver is chosen. The host saw the pull-up but couldn't complete a basic request, which points at the electrical link or the device firmware.`,
              },
              {
                t: `Install the vendor's driver for the board`,
                why: `Drivers are chosen in step 5, from descriptors the host has not yet managed to read. A missing driver cannot cause a failure this early.`,
              },
              {
                t: `Set the serial monitor to the right baud rate`,
                why: `A baud rate only matters once a serial port exists and you open it. Here enumeration failed before any port was created.`,
              },
            ],
          },
          {
            q: `A device enumerates, and \`lsusb -v\` shows one interface with bInterfaceClass 255. No \`/dev/tty*\` node appears. Why?`,
            kind: 'arch',
            choices: [
              {
                t: `No standard driver claims a vendor class`,
                ok: true,
                why: `Class 255 means vendor-specific, so the generic class drivers ignore it and only a driver for that vendor can bind to it.`,
              },
              {
                t: `Enumeration failed before set configuration`,
                why: `The host has read the descriptors, so enumeration got as far as choosing a driver. The question is which driver wants this interface.`,
              },
              {
                t: `Class 255 is HID, which never makes a tty`,
                why: `HID is class 3. A HID device would also create no tty, but its interface would carry that class code.`,
              },
            ],
          },
        ],
      },
      {
        t: 'predict',
        q: 'You open the serial monitor on an ESP32-S3 board connected through its built-in USB Serial/JTAG port, with the monitor set to 9600 baud. The firmware prints to the console. What do you see?',
        choices: [
          {
            t: 'Correct text: there is no UART in the path, so the baud setting has no effect',
            ok: true,
            why: "The bytes travel as USB bulk packets from the chip's USB controller. A CDC-ACM device does receive the baud rate you asked for, as a control message. But it has no UART to apply it to, so it's free to ignore it.",
          },
          {
            t: "Garbage, because the firmware's console runs at 115200 baud and the monitor at 9600",
            why: 'For a baud mismatch you need an asynchronous UART link, where each end runs its own clock. Here the data is carried in USB packets, which have their own timing and error checking.',
          },
          {
            t: 'Nothing, because a CDC-ACM port only opens when both ends agree on the baud rate',
            why: "Opening the port sends the line settings to the device as information. The device doesn't have to act on them, and the host doesn't wait for any agreement.",
          },
        ],
        reveal:
          'You see correct text. Try the same test on a board with a bridge chip and you get garbage, because there the setting configures a real UART inside the bridge. So this is a quick way to tell which kind of board you have, alongside the device name.',
      },
      {
        t: 'exercise',
        prompt:
          'A full-speed bulk endpoint has a maximum packet size of 64 bytes. Suppose the host fits 19 such packets for this device into every 1 ms frame. What throughput is that in kilobytes per second (1 kB = 1000 bytes)?',
        hints: [
          'Work in two stages. How many bytes cross the bus in one frame, and how many frames are there in a second?',
          'Bytes per frame = packets per frame × bytes per packet = 19 × 64 = 1216 bytes per millisecond.',
          'Multiply by 1000 frames per second to get bytes per second, then divide by 1000 to get kB.',
        ],
        solution:
          "Each 1 ms frame carries 19 × 64 = 1216 bytes. There are 1000 frames in a second, so that's 1 216 000 bytes per second, or **1216 kB/s**, about 1.2 MB/s. That's the order of the ceiling for full-speed bulk transfers. Bulk has no guaranteed share, though, so other devices on the same bus reduce it. Compare it with 11.5 kB/s for a 115200-baud UART. That difference is the reason native-USB boards flash so much faster.",
        answer: { type: 'number', value: 1216, tol: 5, unit: 'kB/s' },
      },
      {
        t: 'figure',
        caption: `The descriptor tree of a typical CDC-ACM serial port: one configuration holding a control interface (class 2) and a data interface (class 10), each with its endpoints. Endpoint numbers vary between devices, so none are shown.`,
        svg: `<svg viewBox="0 0 700 345" role="img" aria-label="Descriptor tree of a CDC-ACM serial port" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14"><rect x="250" y="12" width="200" height="52" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="350.0" y="34.0" fill="currentColor" text-anchor="middle" font-weight="600">Device</text><text x="350.0" y="53.0" fill="var(--muted)" text-anchor="middle" font-size="13">VID:PID, class</text><rect x="490" y="12" width="200" height="52" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="590.0" y="34.0" fill="currentColor" text-anchor="middle" font-weight="600">Endpoint 0</text><text x="590.0" y="53.0" fill="var(--muted)" text-anchor="middle" font-size="13">control, always there</text><path d="M450 38H490" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/><rect x="250" y="100" width="200" height="52" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="350.0" y="122.0" fill="currentColor" text-anchor="middle" font-weight="600">Configuration</text><text x="350.0" y="141.0" fill="var(--muted)" text-anchor="middle" font-size="13">power, 2 interfaces</text><path d="M350 64V100" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/><rect x="60" y="190" width="230" height="52" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="175.0" y="212.0" fill="currentColor" text-anchor="middle" font-weight="600">Interface: class 2</text><text x="175.0" y="231.0" fill="var(--muted)" text-anchor="middle" font-size="13">CDC control</text><rect x="410" y="190" width="230" height="52" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="525.0" y="212.0" fill="currentColor" text-anchor="middle" font-weight="600">Interface: class 10</text><text x="525.0" y="231.0" fill="var(--muted)" text-anchor="middle" font-size="13">CDC data</text><path d="M350 152V170M175 170H525M175 170V190M525 170V190" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/><rect x="90" y="280" width="170" height="52" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="175.0" y="302.0" fill="currentColor" text-anchor="middle" font-weight="600">Interrupt IN</text><text x="175.0" y="321.0" fill="var(--muted)" text-anchor="middle" font-size="13">notifications</text><path d="M175 242V280" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/><rect x="360" y="280" width="150" height="52" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="435.0" y="302.0" fill="currentColor" text-anchor="middle" font-weight="600">Bulk IN</text><text x="435.0" y="321.0" fill="var(--muted)" text-anchor="middle" font-size="13">device to host</text><rect x="530" y="280" width="150" height="52" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="605.0" y="302.0" fill="currentColor" text-anchor="middle" font-weight="600">Bulk OUT</text><text x="605.0" y="321.0" fill="var(--muted)" text-anchor="middle" font-size="13">host to device</text><path d="M525 242V260M435 260H605M435 260V280M605 260V280" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/></svg>`,
      },
      `### Reading a descriptor byte by byte
\`lsusb -v\` decodes descriptors for you. But they're only a few bytes each, and you should be able to read one raw, because raw bytes are what a protocol analyser or a firmware source file shows you.

Two rules cover all of them. Every descriptor starts with its own length and then a type code (1 = device, 2 = configuration, 4 = interface, 5 = endpoint). And multi-byte fields are **little-endian**, meaning the low byte comes first.

We'll use the endpoint descriptor as the example. It has seven bytes:

| Offset | Field | Meaning |
|---|---|---|
| 0 | bLength | 7 |
| 1 | bDescriptorType | 5 = endpoint |
| 2 | bEndpointAddress | bit 7: 1 = IN, 0 = OUT; bits 3 to 0: endpoint number |
| 3 | bmAttributes | bits 1 to 0: 0 = control, 1 = isochronous, 2 = bulk, 3 = interrupt |
| 4, 5 | wMaxPacketSize | bytes per packet, low byte first |
| 6 | bInterval | polling interval for interrupt and isochronous endpoints (frames; 1 ms each at full speed) |

### Worked example: decoding one endpoint descriptor
Let's decode \`07 05 81 02 40 00 00\` with the table, one field at a time.

1. The first byte is the length, 7, and the second is the type, 5, so this is an endpoint descriptor.
2. The address byte is 0x81 = 1000 0001. Bit 7 is 1, so the direction is IN. The low four bits are 0001, so it's endpoint 1.
3. The attributes byte is 0x02, which means bulk.
4. The maximum packet size is stored low byte first, so the bytes 40 00 mean 0x0040 = 64 bytes.

Put together, that reads "EP1 IN, bulk, 64 bytes". This is the data-in pipe of a typical full-speed CDC-ACM serial port.`,
      {
        t: 'exercise',
        prompt:
          'A full-speed device returns this endpoint descriptor: `07 05 02 03 08 00 0A`. Describe the endpoint in the form `EP<number> <IN or OUT> <transfer type>`, for example `EP1 IN bulk`.',
        hints: [
          'Use the table of offsets. Which byte holds the direction and the number, and which one holds the transfer type?',
          'Byte 2 is 0x02 = 0000 0010. Look at bit 7 for the direction and at the low four bits for the number. Byte 3 is 0x03, and there you look at its two lowest bits.',
          'Bit 7 of 0x02 is 0, so the host sends to this endpoint. In the attributes, 0x03 is the fourth transfer type in the list.',
        ],
        solution:
          "**EP2 OUT interrupt.** The address byte 0x02 has bit 7 clear, which means OUT (host-to-device), and its low bits give endpoint number 2. The attributes byte is 0x03, which is interrupt.\n\nThe remaining bytes tell you the rest: 8 bytes per packet (0x0008, low byte first) and a polling interval of 0x0A = 10 frames = 10 ms. A small OUT interrupt endpoint like this is how a HID device receives output reports, for example a keyboard's LED states.",
        answer: {
          type: 'text',
          accept: ['^\\s*(ep|endpoint)\\s*0?2[\\s,]+out[\\s,]+interrupt\\s*$'],
          nudge:
            'Direction is bit 7 of the third byte (0x02 has it clear). The transfer type is the low two bits of the fourth byte: 0 control, 1 isochronous, 2 bulk, 3 interrupt.',
        },
      },
      {
        t: 'check',
        questions: [
          {
            q: `Decode the endpoint descriptor \`07 05 84 02 40 00 00\`.`,
            kind: 'concept',
            choices: [
              {
                t: `EP4 IN, bulk, 64 bytes`,
                ok: true,
                why: `0x84 has bit 7 set (IN) and low bits 0100 (endpoint 4). The attributes byte 0x02 means bulk, and 40 00 read low byte first is 0x0040 = 64.`,
              },
              {
                t: `EP4 OUT, bulk, 64 bytes`,
                why: `Direction comes from bit 7 of the address byte, and in 0x84 that bit is set. A set bit means the data flows into the host.`,
              },
              {
                t: `EP4 IN, bulk, 16 384 bytes`,
                why: `That reads 40 00 as 0x4000. Multi-byte descriptor fields are little-endian, so the first byte is the low one.`,
              },
              {
                t: `EP4 IN, interrupt, 64 bytes`,
                why: `The transfer type is in the low two bits of the attributes byte, and 0x02 there means bulk. Interrupt would be 0x03.`,
              },
            ],
          },
        ],
      },
      {
        t: 'worked',
        title: `Is this interrupt endpoint big enough?`,
        problem: `A full-speed device sends a 32-byte status report every 20 ms through an interrupt IN endpoint with the descriptor \`07 05 81 03 08 00 0A\`. Assume the host polls the endpoint once every bInterval frames and moves at most one packet per poll. Can the endpoint keep up, and if not, which bytes would you change?`,
        steps: [
          {
            ask: `What does the descriptor say?`,
            md: `0x81: IN, endpoint 1. 0x03: interrupt. 08 00: 8 bytes per packet. 0x0A: a poll every 10 frames, which is 10 ms at full speed.`,
          },
          {
            ask: `How many bytes per second can it carry?`,
            md: `At most 8 bytes per 10 ms, so 8 / 0.010 s = **800 bytes per second**.`,
          },
          {
            ask: `How many does the device need?`,
            md: `32 bytes every 20 ms is 32 / 0.020 s = **1600 bytes per second**, twice the capacity. Reports would queue up in the device, arrive later and later, and eventually overflow its buffer.`,
          },
          {
            ask: `What is the smallest change that fixes it?`,
            md: `Let each packet hold a whole report: wMaxPacketSize = 32 = 0x0020, stored low byte first as \`20 00\`. The endpoint then carries 32 bytes per 10 ms = **3200 bytes per second**, and every report fits in one packet. The descriptor becomes \`07 05 81 03 20 00 0A\`.`,
          },
        ],
        takeaway: `The capacity of a polled endpoint is its packet size divided by its polling interval. Compare it with what the device produces, leave room to spare, and change one descriptor field at a time so you can tell which change fixed it.`,
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'The charge-only cable',
        md: "Many USB cables shipped with chargers and gadgets contain only the two power wires. With one of those, the board powers up and its LED lights, but the computer sees nothing, and there's no `dmesg` line at all.\n\nBefore you debug drivers, try a cable you have personally used for data. Label the charge-only ones or throw them away.",
      },
      {
        t: 'callout',
        kind: 'security',
        title: 'A USB device is whatever its descriptors claim',
        md: 'The host trusts the descriptors. A microcontroller can enumerate as a keyboard and type commands, which is the basis of "bad USB" attacks. And a device you are testing may expose a DFU or debug interface that hands over its firmware.\n\nWhen you assess a device you own, read its full descriptor tree, because unexpected interfaces are entry points. When you design a device, expose only the interfaces the product needs.',
      },
      {
        t: 'callout',
        kind: 'safe',
        title: `Without breaking anything: keeping a way back into a native-USB board`,
        md: `On a chip whose console and flashing run over its own USB port, your firmware controls that port. Firmware that crashes early, puts the chip to sleep, or uses the USB pins for something else (on the ESP32-S3, GPIO20 and GPIO19) can make the port disappear, and with it your usual way to reflash.

Before you flash such firmware, find out how to put your board into its bootloader by hand (its boot and reset buttons or pins, from the schematic), and try it once while everything still works. Keep a known-good image to flash back. And if the board can be powered from USB and from another supply at the same time, check in its schematic that one supply cannot feed current back into the other, which can damage the board or the computer's port.`,
      },
      `## A harder case: it enumerates on one laptop but not another
Here's a fault to reason through. A custom board with a native-USB MCU enumerates on one laptop, but on another it gives "device descriptor read/64, error -71", through the same cable. Where do you look?

Start with where the failure happens. It's in step 2 of enumeration, so no driver or class is involved yet. That leaves signal quality or power.

Next, ask what differs between two hosts. The differences are their port's drive strength, the VBUS voltage under load, and their timing margins. That gives us three candidates, in this order:

1. VBUS sags when the board's regulator starts. Measure it at the board.
2. The series resistors are missing or wrong, or the D+/D− traces are long and unmatched.
3. The MCU's USB clock comes from an RC oscillator that is outside USB's tolerance.

The third one deserves a note. Full-speed USB demands a far more accurate clock than a UART does, which is why USB designs use a crystal or a clock-recovery scheme. The reasoning is the same as for a UART tolerance budget, at a different scale.`,
      {
        t: 'refs',
        items: [
          {
            title: 'USB-IF document library',
            url: 'https://www.usb.org/documents',
            note: 'Holds the USB 2.0 specification and the class specifications (CDC, HID, MSC, DFU). This URL was not load-tested from this environment.',
          },
          {
            title: 'ESP-IDF: USB Serial/JTAG controller console (docs source)',
            url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-guides/usb-serial-jtag-console.rst',
            note: 'Tells you which chips have it, which pins it uses, and what its limitations are.',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'A board appears as `/dev/ttyUSB0`. What does that most likely tell you about its hardware?',
        kind: 'arch',
        choices: [
          {
            t: 'A separate USB-to-UART bridge chip sits between the connector and the MCU',
            ok: true,
            why: "The ttyUSB names are created by the kernel's vendor-specific USB-serial drivers, and those drivers serve bridge chips. So there's a real UART behind it.",
          },
          {
            t: 'The MCU has a USB controller and implements the CDC-ACM class itself',
            why: 'A CDC-ACM interface is claimed by the cdc_acm driver, and that driver names its ports ttyACM.',
          },
          {
            t: 'The board is acting as a USB host and the PC has attached to it as a device',
            why: "A host doesn't appear as a device node on another host. For the PC to create a device node, the board must have enumerated as a device.",
          },
        ],
      },
      {
        q: 'In which order do these enumeration steps happen?',
        kind: 'concept',
        choices: [
          {
            t: 'Reset → read device descriptor → set address → read configuration → set configuration',
            ok: true,
            why: 'The device first has to be reachable at the default address, so that the host can identify it. Then it gets its own address. Only after that does the host read the detailed descriptors and choose a configuration.',
          },
          {
            t: 'Set address → reset → read device descriptor → read configuration → set configuration',
            why: 'A reset returns the device to address 0, so an address assigned before the reset would be lost straight away.',
          },
          {
            t: 'Set configuration → read configuration → read device descriptor → set address → reset',
            why: "The host can't choose a configuration it hasn't read yet. And the reset is what puts the device into a known state, so it can't be the last step.",
          },
        ],
      },
      {
        q: 'Which transfer type suits a USB microphone, and why?',
        kind: 'concept',
        choices: [
          {
            t: 'Isochronous: guaranteed bandwidth each frame, and no retry of late samples',
            ok: true,
            why: 'Audio needs a steady rate more than it needs every sample to be perfect. Retransmitting a damaged packet would only delay the samples behind it.',
          },
          {
            t: 'Bulk: it is reliable, so no audio sample is ever lost or has to be repeated',
            why: 'Bulk gets whatever bus time is left over, with no timing guarantee. A sample that is delivered reliably but late still leaves a gap in the audio.',
          },
          {
            t: 'Interrupt: the microphone interrupts the host whenever it has new samples',
            why: 'No USB device can start a transfer. Interrupt endpoints are polled by the host, and they are meant for small, occasional reports.',
          },
        ],
      },
      {
        q: 'A custom device needs to exchange 32-byte status reports with a PC application, and users must not have to install a driver on any operating system. Which class is the usual choice?',
        kind: 'arch',
        choices: [
          {
            t: 'HID, using generic reports',
            ok: true,
            why: 'Every major OS ships with a HID driver, and lets applications exchange reports with generic HID devices.',
          },
          {
            t: 'Vendor-specific, since a custom class avoids all standard drivers',
            why: 'Avoiding the standard drivers is the problem here. A vendor-specific interface has no standard driver, so each operating system needs one supplied or configured.',
          },
          {
            t: 'Mass storage, with the reports written to a file',
            why: 'Mass storage presents a block device with a file system. To pass small live reports through it, you would have to misuse files as a message channel.',
          },
        ],
      },
      {
        q: 'You plug in a board. Its power LED lights, but `dmesg` shows no new lines at all. What is the most likely cause?',
        kind: 'circuit',
        choices: [
          {
            t: 'The host never saw a pull-up on D+ or D−: charge-only cable or pull-up not enabled',
            ok: true,
            why: 'The only way the host detects an attachment is by a data line being pulled high. With no data wires, or no pull-up, the host has nothing to react to.',
          },
          {
            t: 'The driver for the device is not installed, so the kernel ignores the device silently',
            why: 'Even with a missing driver, the kernel still logs messages showing the new device and its IDs. Complete silence means enumeration never began.',
          },
          {
            t: 'The baud rate is wrong, so the host cannot read the descriptors',
            why: 'Baud rate is a property of a UART behind a bridge. It plays no part in whether the host detects a USB device.',
          },
        ],
      },
      {
        q: 'An endpoint is described as "EP1 IN, bulk". Which way does its data flow?',
        kind: 'concept',
        choices: [
          {
            t: 'From the device to the host',
            ok: true,
            why: "USB always names directions from the host's side, so IN means into the host.",
          },
          {
            t: 'From the host to the device',
            why: "That would be an OUT endpoint. The naming follows the host's point of view, even when you're writing device firmware.",
          },
          {
            t: 'Both ways, since bulk endpoints are bidirectional',
            why: 'Only the control endpoint carries data in both directions. Every other endpoint has one fixed direction, whatever its transfer type.',
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ 8
  {
    id: 'proto-roles',
    title: 'Roles on a bus: controller and peripheral',
    minutes: 25,
    summary:
      "You'll sort out who drives the clock and who may speak when on each bus, and learn to read documents written with either the old or the new names.",
    skills: ['proto-roles'],
    blocks: [
      `## Why roles and names need sorting out
On every bus you've met in this section, the devices aren't equal. One generates the clock, or one is allowed to speak first, and the others follow. The part a device plays in a transfer is its **role**.

The trouble is the naming. The names for the roles and for the signals differ between vendors and between generations of documents, so one wire can have several names. For example, one datasheet labels a pin **SDO**, another labels the pin it connects to **MISO**, a third calls it **POCI**, and a 2012 application note for the same bus talks about the "slave". A schematic can have a net named \`SPI_MOSI\` running to a pin called \`DIN\`.

To wire a bus correctly, you need to know which names mean the same wire, and which device is in charge. This lesson sorts out both.

## What a role is
A role is the answer to three questions:

1. **Who generates the clock** (or the timing)?
2. **Who may start a transfer?**
3. **Who decides which device is being spoken to?**

Here are the answers for each bus in this section:

| Bus | Who clocks | Who may start | How a device is selected |
|---|---|---|---|
| UART | each end times itself | either end, at any time | point-to-point: there is only one other device |
| SPI | controller | controller only | a chip-select wire per peripheral |
| I2C | controller (target may stretch) | any controller | 7-bit address in the first byte |
| CAN | every node times itself | any node when the bus is idle | not selected: frames carry a message identifier |
| USB | host | host only | device address assigned at enumeration |
| RS-485 | each end times itself | decided by the protocol on top | usually an address byte in the frame |

Two patterns cover nearly everything in that table.

In a **controller/peripheral** bus (SPI, I2C, USB), one device runs the conversation and the others only answer. The consequence is that a peripheral can't report an event on its own. Either it must be **polled** (asked regularly), or it needs an extra wire outside the bus, an interrupt or "data ready" pin, to ask for attention.

In a **peer** bus (CAN, UART), any node may transmit without being asked. That freedom has a cost too. The bus then needs a rule for what happens when two nodes send at once, or a guarantee that there is only one sender per wire.

One more point before the names. The role belongs to the **transaction**, and a chip isn't stuck with one. An ESP32 is an I2C controller towards its sensors, and at the same time it can be an SPI peripheral of a larger processor.

## The names
The roles were historically called **master** and **slave**. Standards bodies and vendors have been replacing those terms. You need to recognise both generations, because datasheets stay in circulation for decades.

**I2C.** The NXP specification UM10204 changed its wording in revision 7 (2021): *master* became **controller** and *slave* became **target**. The signal names SDA and SCL did not change.

**SPI.** There is no single authority for SPI, so several naming schemes exist side by side:

| Function | Traditional | Controller/peripheral forms | Device-centred |
|---|---|---|---|
| Data, controller → peripheral | MOSI | **COPI**, **PICO** | SDO on the controller, SDI / DIN on the peripheral |
| Data, peripheral → controller | MISO | **CIPO**, **POCI** | SDI on the controller, SDO / DOUT on the peripheral |
| Select | SS | **CS** | CS, nCS, CE |
| Clock | SCK, SCLK | SCK, SCLK | CLK |

The columns of that table follow two different conventions, and telling them apart is what keeps your wiring right.

MOSI/MISO, COPI/CIPO and PICO/POCI name the **wire**. The same name appears at both ends, and you connect like to like.

SDI/SDO and DIN/DOUT name the **pin**, from that chip's own point of view. One chip's SDO goes to the other chip's SDI.

If you mix the two conventions, you can end up with MOSI wired to an output.

**UART** has no controller, but TX and RX are pin-centred names too: TX connects to RX.

**USB** uses host and device (or function). **CAN** calls every device a node and leaves it at that.

This course writes controller/peripheral, uses target for I2C where the specification does, and keeps MOSI/MISO as signal names, because most current datasheets and tools still print them.`,
      {
        t: 'predict',
        q: "A sensor's datasheet labels its SPI pins SCLK, CS, SDI and SDO. Your MCU's SPI peripheral has pins named SCK, MOSI, MISO and a GPIO for chip select. Which MCU pin connects to the sensor's SDO?",
        choices: [
          {
            t: 'MISO',
            ok: true,
            why: "SDO is the sensor's serial data output. Data leaving the peripheral travels to the controller, and the controller calls that wire MISO.",
          },
          {
            t: 'MOSI',
            why: "MOSI is the controller's output. If you join it to the sensor's output, you put two push-pull drivers on one wire.",
          },
          {
            t: 'Either, because the driver can swap the pins',
            why: 'Some chips can remap pins, but the electrical fact stays the same: an output must go to an input. You have to translate the names first to know which is which.',
          },
        ],
        reveal:
          "The wiring is SDO (sensor out) → MISO (controller in), and SDI (sensor in) ← MOSI (controller out). The rule to take away has two halves. When pins are named from the chip's own point of view, cross them. When they are named after the wire (MOSI, MISO, COPI, CIPO), connect like to like.",
      },
      {
        t: 'figure',
        caption: `Wire-named signals (MOSI, MISO) connect like to like; pin-named signals (SDO, SDI) cross over, so each output meets an input.`,
        svg: `<svg viewBox="0 0 680 252" role="img" aria-label="Wire-named SPI signals connect like to like, pin-named signals cross over" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14"><text x="40" y="26" fill="currentColor" text-anchor="start" font-weight="600">Named after the wire: connect like to like</text><rect x="40" y="38" width="150" height="76" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="115.0" y="81.0" fill="currentColor" text-anchor="middle" font-weight="600"></text><text x="56" y="60" fill="var(--muted)" text-anchor="start" font-size="13">Controller</text><text x="180" y="79" fill="currentColor" text-anchor="end">MOSI</text><text x="180" y="105" fill="currentColor" text-anchor="end">MISO</text><rect x="490" y="38" width="150" height="76" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="565.0" y="81.0" fill="currentColor" text-anchor="middle" font-weight="600"></text><text x="624" y="60" fill="var(--muted)" text-anchor="end" font-size="13">Peripheral</text><text x="500" y="79" fill="currentColor" text-anchor="start">MOSI</text><text x="500" y="105" fill="currentColor" text-anchor="start">MISO</text><path d="M190 74L488 74" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M488 74L478.8 77.9L478.8 70.1Z" fill="currentColor" stroke="none"/><path d="M490 100L192 100" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M192 100L201.2 96.1L201.2 103.9Z" fill="currentColor" stroke="none"/><text x="40" y="152" fill="currentColor" text-anchor="start" font-weight="600">Named from each chip: cross over</text><rect x="40" y="164" width="150" height="76" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="115.0" y="207.0" fill="currentColor" text-anchor="middle" font-weight="600"></text><text x="56" y="186" fill="var(--muted)" text-anchor="start" font-size="13">Controller</text><text x="180" y="205" fill="currentColor" text-anchor="end">SDO</text><text x="180" y="231" fill="currentColor" text-anchor="end">SDI</text><rect x="490" y="164" width="150" height="76" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/><text x="565.0" y="207.0" fill="currentColor" text-anchor="middle" font-weight="600"></text><text x="624" y="186" fill="var(--muted)" text-anchor="end" font-size="13">Peripheral</text><text x="500" y="205" fill="currentColor" text-anchor="start">SDO</text><text x="500" y="231" fill="currentColor" text-anchor="start">SDI</text><path d="M190 200L488 226" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M488 226L478.5 229.1L479.2 221.3Z" fill="currentColor" stroke="none"/><path d="M490 200L192 226" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M192 226L200.8 221.3L201.5 229.1Z" fill="currentColor" stroke="none"/></svg>`,
      },
      {
        t: 'exercise',
        prompt:
          'An older document shows an I2C "slave address 0x3C" and an SPI pin called "SS". Write the modern I2C role name for the device that owns address 0x3C (one word).',
        hints: [
          "You're looking for the term UM10204 revision 7 uses for the device that responds to an address.",
          'I2C has two role names, and controller is the other one.',
        ],
        solution:
          '**Target.** Only the name of the role changed. The address 0x3C itself is the same as before. And "SS" (slave select) is the same wire as CS (chip select).',
        answer: {
          type: 'text',
          accept: ['^\\s*target\\s*$', '^\\s*peripheral\\s*$'],
          nudge: "Think of the I2C specification's current pair of role names: controller and …",
        },
      },
      {
        t: 'check',
        questions: [
          {
            q: `An MCU pin labelled TX is to be joined to a GPS module whose pins are labelled TX and RX. Which module pin does the MCU's TX go to?`,
            kind: 'circuit',
            choices: [
              {
                t: `RX`,
                ok: true,
                why: `TX and RX name pins from each chip's own side, so an output must meet an input: the MCU transmits into the module's receiver.`,
              },
              {
                t: `TX`,
                why: `Joining two TX pins puts two outputs on one wire and leaves both receivers with nothing to listen to. Pin-centred names cross over.`,
              },
              {
                t: `Either, since a UART has no roles`,
                why: `A UART has no controller, but each wire still has exactly one driver. Which pin drives is fixed by the hardware.`,
              },
            ],
          },
          {
            q: `A schematic shows the net \`SPI_MOSI\` running to a sensor pin labelled DOUT. What do you conclude?`,
            kind: 'circuit',
            choices: [
              {
                t: `It is a wiring error: two outputs meet`,
                ok: true,
                why: `MOSI is driven by the controller, and DOUT is the sensor's output, so both ends drive the same net. The net should go to DIN.`,
              },
              {
                t: `It is correct, since both names say out`,
                why: `Both names contain "out", but from different sides. MOSI is out of the controller and DOUT is out of the sensor, and two outputs on one net fight.`,
              },
              {
                t: `It works while the sensor is deselected`,
                why: `A deselected sensor may release DOUT, but as soon as it is selected both ends drive the net. The bus would fail on the first read.`,
              },
            ],
          },
        ],
      },
      `## What the role costs the peripheral
A peripheral can't speak first. So what do you do when the event starts at the peripheral, such as a sensor reading that has become ready? You need a plan, and there are three common ones:

- **Polling**: the controller asks periodically. It's the simple option, but it costs bus time and adds up to one polling interval of delay.
- **Interrupt line**: the peripheral has an extra output (INT, DRDY, ALERT) wired to a GPIO on the controller. The peripheral asserts the line, and the controller then reads the cause over the bus. This is the usual design for sensors.
- **Switch to a peer bus**: if many nodes generate events, a bus designed for that (CAN) may fit better than polling everyone.

There's a second cost, and you meet it when you write the firmware. A peripheral must respond to a clock it doesn't control. That makes **being** an I2C target or SPI peripheral in firmware harder than being the controller, because the response must be ready when the controller's clock arrives.

I2C lets a target stretch the clock to gain time. SPI gives no such help, which is why SPI peripheral firmware prepares its reply before CS falls.`,
      {
        t: 'widget',
        name: 'spi-analyzer',
        props: { mode: 3 },
        caption:
          'During the register read, watch which lines the controller drives and which the peripheral drives. Note the point where MISO first carries meaningful data.',
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Two controllers by accident',
        md: "Suppose you join two development boards by SPI or I2C, and both run example code written for the controller role. On SPI, both will drive SCLK, which is push-pull contention. On I2C, both will issue START conditions and wait for a target that doesn't exist.\n\nOne side must be configured, and written, as the peripheral or target. When you join two MCUs, decide the roles on paper first. Also consider whether a UART, which has no roles, is the simpler link.",
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Which side should be the controller?',
        md: "Make the controller the device that knows *when* data is needed and has the more flexible timing. That's usually the main processor. Make the peripheral the device with simple, fixed behaviour.\n\nIf both sides have events to report at arbitrary times and neither is clearly in charge, a peer link (a UART with a framed protocol, or CAN) avoids the polling problem altogether.",
      },
      {
        t: 'callout',
        kind: 'safe',
        title: `Without breaking anything: joining two microcontrollers`,
        md: `Two boards that both run controller code drive the same clock line from both ends, and an output driving high into one driving low is a short through two pins. Flash the peripheral-side firmware first, check the roles in both programs, and only then connect the signal lines.

Connect the grounds before the signal lines, and check that both boards use the same I/O voltage. A series resistor in each line you are unsure of limits the current if both sides drive it at once; work out its value from the pin's drive current in the datasheet.`,
      },
      {
        t: 'check',
        questions: [
          {
            q: `A sensor has a DRDY output, your MCU has a free GPIO, and you need each reading within 1 ms of it being ready without keeping the bus busy. Which plan fits?`,
            kind: 'arch',
            choices: [
              {
                t: `Wire DRDY to the GPIO and read on its edge`,
                ok: true,
                why: `The sensor signals readiness the moment it happens, and the bus is used only when there is something to read. That meets the deadline without polling traffic.`,
              },
              {
                t: `Poll the sensor's status register every 0.5 ms`,
                why: `Polling can meet the deadline, but it fills the bus with reads that mostly find nothing new, which is the cost you wanted to avoid.`,
              },
              {
                t: `Have the sensor start a transfer when ready`,
                why: `A peripheral cannot start a transfer on a controller/peripheral bus, whatever its configuration. It needs a wire outside the bus or a controller that asks.`,
              },
            ],
          },
        ],
      },
      `## A harder case: an event deadline with no interrupt wire
Let's apply this to a real design. In the 2024 eCTF design, the reference code makes the application processor the I2C controller and the two components I2C peripherals (see \`docs/FACTS.md\`). Now take this requirement: a component must tell the application processor about an event within 10 ms, and there is no spare wire for an interrupt.

The component can't start a transfer, so the only plan left is polling. The application processor must poll each component at least every 10 ms, less the time a poll takes.

It also has to cope with a component that doesn't answer. That could be a NACK, or a stretched clock that never ends. Either way, it must not stall the poll of the other component.

The role assignment affects security as well. The controller decides who speaks, so a peripheral that needs to *refuse* something can only do it in the content of its reply.

So the choice of roles is an architectural decision as well as a wiring one.`,
      {
        t: 'check',
        questions: [
          {
            q: `A component must report events within 5 ms, it has no interrupt wire, and one poll of it takes 0.5 ms. What is the longest interval you can allow between the starts of two polls?`,
            kind: 'arch',
            choices: [
              {
                t: `4.5 ms`,
                ok: true,
                why: `An event that arrives right after a poll is seen by the next one, which finishes one interval plus one poll later. So the interval plus 0.5 ms must fit in 5 ms.`,
              },
              {
                t: `5 ms`,
                why: `That counts only the wait for the next poll. The poll itself takes another 0.5 ms before the controller knows about the event.`,
              },
              {
                t: `2.5 ms`,
                why: `Halving the deadline adds margin, but nothing in the timing calls for it. The worst case is one full interval plus one poll.`,
              },
              {
                t: `5.5 ms`,
                why: `That adds the poll time to the deadline, which gives the controller longer than it is allowed. The controller learns of the event only when the poll completes, so the poll time comes off the deadline.`,
              },
            ],
          },
        ],
      },
      {
        t: 'worked',
        title: `A polling loop that survives a silent component`,
        problem: `Take the requirement from the case above: each of two components, A and B, must have its events seen within 10 ms, and there is no interrupt wire. A normal poll takes 0.4 ms. If a component doesn't answer, your driver gives up after a 2 ms timeout. The application processor runs a loop that polls A then B, starting a new round every 5 ms. These timings are illustrative. Does the design meet the deadline, including when B stops answering?`,
        steps: [
          {
            ask: `What is the worst-case latency for an event at A when both answer?`,
            md: `A is polled once per 5 ms round. An event right after a poll of A is seen at the end of the next one: 5 ms + 0.4 ms = **5.4 ms**, inside 10 ms.`,
          },
          {
            ask: `How long does one round take when both answer?`,
            md: `0.4 ms + 0.4 ms = **0.8 ms**, which fits easily into the 5 ms round.`,
          },
          {
            ask: `What happens to the round when B stops answering?`,
            md: `B's poll now costs the full timeout: 0.4 ms + 2.0 ms = **2.4 ms** per round. That still fits in 5 ms, so A is still polled every 5 ms and its latency stays at 5.4 ms.`,
          },
          {
            ask: `What if the driver had no timeout?`,
            md: `A target that holds SCL low for ever, or a driver that waits for ever for an answer, stalls the loop on B. A is then never polled again, and its events are missed however urgent they are. The timeout is what stops one silent component from taking the other down with it.`,
          },
        ],
        takeaway: `Budget a polling loop with the slowest case of every poll, timeouts included, and check that a round still fits. Never let a bus call wait without a limit on a link whose other end you don't control.`,
      },
    ],
    quiz: [
      {
        q: "A temperature sensor on I2C detects an over-temperature condition. How can it get the controller's attention?",
        kind: 'arch',
        choices: [
          {
            t: 'Through a separate alert pin, or by being polled; it cannot start a transfer',
            ok: true,
            why: 'A target only responds when it is addressed. To signal an event, it needs either to be polled or to have a wire outside the bus.',
          },
          {
            t: "By sending a START condition followed by the controller's own address",
            why: "Starting a transfer is the controller's role. An ordinary sensor has no logic for it, and the MCU usually isn't listening as a target anyway.",
          },
          {
            t: 'By holding SCL low until the controller notices and reads its status register',
            why: 'A device may only stretch the clock inside a transfer that is addressed to it. Holding the clock low at any other time blocks the bus for everyone.',
          },
        ],
      },
      {
        q: 'Chip A has pins DIN and DOUT; chip B (the controller) has pins labelled COPI and CIPO. Which connection is correct?',
        kind: 'circuit',
        choices: [
          {
            t: 'COPI → DIN and CIPO ← DOUT',
            ok: true,
            why: "COPI means controller-out, so it feeds the peripheral's data input. The peripheral's data output then feeds CIPO, which means controller-in.",
          },
          {
            t: 'COPI → DOUT and CIPO ← DIN',
            why: "That joins the controller's output to the peripheral's output. It also leaves two inputs facing each other with nothing driving them.",
          },
          {
            t: 'It depends on the SPI mode',
            why: 'The mode sets the clock polarity and phase. Which pin is an output and which is an input is fixed by the hardware, and no mode setting changes it.',
          },
        ],
      },
      {
        q: 'A 2014 datasheet says "the master generates SCL; the slave may hold SCL low". In current I2C terminology this reads:',
        kind: 'concept',
        choices: [
          {
            t: 'The controller generates SCL; the target may stretch the clock',
            ok: true,
            why: 'UM10204 revision 7 renamed the roles to controller and target. Only the words changed, and the behaviour described is the same.',
          },
          {
            t: 'The host generates SCL; the device may stretch the clock',
            why: 'Host and device are the role names that USB uses. The I2C specification chose different words.',
          },
          {
            t: 'The transmitter generates SCL; the receiver may stretch the clock',
            why: 'Transmitter and receiver describe which way the current byte is going, and that changes within a transaction. The clock always comes from the same role.',
          },
        ],
      },
      {
        q: 'Which bus allows a node to transmit without being asked, while more than two nodes share the wires?',
        kind: 'concept',
        choices: [
          {
            t: 'CAN',
            ok: true,
            why: 'Any CAN node may start a frame when the bus is idle. If two start at once, bitwise arbitration settles it.',
          },
          {
            t: 'SPI',
            why: 'An SPI peripheral can only shift data while the controller has selected it and is supplying clocks.',
          },
          {
            t: 'USB',
            why: 'A USB device has to wait for the host to poll it. That is true even on its so-called interrupt endpoints.',
          },
        ],
      },
      {
        q: 'Two MCUs must exchange messages; both produce events at unpredictable times. Which link needs the least protocol machinery to let either side speak first?',
        kind: 'arch',
        choices: [
          {
            t: 'A UART: each direction has its own wire, so either end may transmit at any time',
            ok: true,
            why: "It's full duplex on separate wires, and there are no roles. So you need no polling, no arbitration and no interrupt line.",
          },
          {
            t: 'SPI with one MCU as peripheral: SPI is full duplex, so the peripheral can send whenever it likes',
            why: "Full duplex only means data moves both ways during a transfer. The peripheral MCU still can't start one, so it needs an extra request line or constant polling by the other side.",
          },
          {
            t: 'I2C with one MCU as target, because any device on the bus may issue a START',
            why: 'Only a controller may issue a START. The target MCU speaks only when it is addressed, so its events have to be polled for.',
          },
        ],
      },
    ],
  },
];

export default { lessons } satisfies SectionPart;
