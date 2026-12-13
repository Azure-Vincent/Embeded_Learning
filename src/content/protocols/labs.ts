// Protocols: the two labs.
import { BF_PART1, BF_PART2, BF_PART3, BF_PART4 } from './bframe-src.ts';
import type { Lab } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';

const labs: Lab[] = [
  // ------------------------------------------------------------------ Lab A
  {
    id: 'proto-lab-decode',
    title: 'Lab A: Decode it yourself',
    kind: 'Guided lab',
    minutes: 150,
    summary:
      "You'll decode UART, I2C and SPI traffic by hand and then with decoders. You start in the simulated logic analyser, then move to a real ESP32 with an 8-channel analyser and PulseView.",
    skills: ['proto-logic-analyzer', 'proto-uart-decode', 'proto-i2c-read', 'proto-spi-mode', 'proto-debug'],
    objectives: [
      'Decode a UART byte, an I2C transaction and an SPI transfer from the raw waveforms, without using a decoder',
      'Work out an unknown baud rate and an unknown SPI mode from a capture',
      'Set up a logic analyser correctly: its ground, threshold, sample rate, trigger and decoder',
      'Work out which lines of an unlabelled header carry which bus',
      'Compare what the decoder reports with what the firmware meant to send, and explain any difference',
    ],
    hardware: [
      'Part 1 needs no hardware (simulation only)',
      'Part 2: an ESP32 development board (any variant) and USB data cable',
      'Part 2: an 8-channel USB logic analyser supported by sigrok (the common 24 MHz FX2-based units are) with flying leads and clips',
      'Part 2: any I2C sensor breakout for 3.3 V (for example a TMP102 or similar temperature sensor), breadboard, jumper wires',
      'Part 2: two pull-up resistors of 2.2 kΩ to 4.7 kΩ if the breakout has none fitted',
    ],
    software: [
      "This course's logic-analyzer tool (part 1)",
      'PulseView and sigrok-cli (part 2)',
      'ESP-IDF, installed as in the ESP32 section (part 2)',
    ],
    background: [
      `A logic analyser's decoder turns a waveform into bytes for you, and it's tempting to believe whatever it prints. But a decoder has no idea whether its output is right. It applies the settings you give it and prints bytes, correct or not.

So the skill this lab builds is being able to check the decoder. You should be able to look at the edges and say "that is a start bit, the bit time is 104 µs, the data bits are 0 0 0 1 0 0 1 0, so the byte is 0x48".

The lab has two parts. Part 1 uses simulated captures. They are ideal waveforms: perfectly square, with no noise and no slow edges. Part 2 repeats the exercise on real hardware. There you'll also meet the practical problems, such as a forgotten ground clip, a sample rate that is too low, or a probe on the wrong pin.`,
      {
        t: 'callout',
        kind: 'sim',
        md: 'Part 1 is a simulation. Its captures are generated from the same encoders that the other protocol tools use. They are not recordings of hardware.',
      },
      {
        t: 'callout',
        kind: 'hw',
        md: "Part 2 needs physical hardware. Nothing in this course was run on a physical board, so the observations in part 2 are written as what you **should** see, with a way to check each one. If your result differs, treat that as a finding and investigate it with the troubleshooting ladder. Don't assume by default that your technique was wrong.",
      },
    ],
    diagram: [
      {
        t: 'ascii',
        caption:
          "This is the wiring for part 2. The pin numbers are for the original ESP32, so adapt them to your board, and check your board's pinout for strapping and flash pins.",
        text: `ESP32 pin        connects to                         analyser channel
---------        ----------------------------------  ----------------
GND              sensor GND, analyser GND (first!)    GND
3V3              sensor VCC (and pull-ups, if needed)
GPIO25 (TX1)     nothing else (or a peer's RX)        D0
GPIO21 (SDA)     sensor SDA  (+ pull-up to 3V3)       D1
GPIO22 (SCL)     sensor SCL  (+ pull-up to 3V3)       D2
GPIO27 (CS)      nothing else                         D3
GPIO18 (SCLK)    nothing else                         D4
GPIO23 (MOSI)    jumper to GPIO19 (MISO): loopback    D5
GPIO19 (MISO)    jumper from GPIO23                   D6`,
      },
      {
        t: 'callout',
        kind: 'warn',
        md: "Everything here is 3.3 V logic. Check that your analyser's inputs accept 3.3 V signals, and that the sensor breakout is rated for 3.3 V. Do not probe RS-232 lines or anything above the analyser's stated input range.",
      },
    ],
    steps: [
      {
        title: 'Part 1.1: UART at a known rate',
        md: `Open the capture below. We'll decode it by hand first, so don't add a decoder yet.

1. Find the first falling edge on D0. The line idles high, so that edge is the beginning of a start bit.
2. Measure one bit time. Put the two cursors on that edge and on the next edge that is exactly one bit later, or measure the narrowest pulse. You should measure about 104 µs.
3. Step along in units of that bit time, reading the level in the **middle** of each bit: 1 start, 8 data, 1 stop. Write down the eight data levels.
4. Reverse them, because the wire carries the least significant bit first. Then convert to hex, and from hex to ASCII.

Decode the first two characters this way. Then add a UART decoder at 9600 8N1 and read the rest.`,
        blocks: [{ t: 'widget', name: 'logic-analyzer', props: { capture: 'uart-9600-hello' } }],
      },
      {
        title: 'Part 1.2: UART at an unknown rate',
        md: `Nobody recorded the baud rate of this one, so you have to get it from the waveform.

Find the narrowest pulse anywhere in the capture and measure it. That's your estimate of one bit time. Take the reciprocal to get a rate, and choose the nearest standard baud rate. Set the decoder to that rate.

If the decoder reports framing errors, your pulse was probably two bits wide. Halve the bit time and try again.`,
        blocks: [{ t: 'widget', name: 'logic-analyzer', props: { capture: 'uart-unknown-baud' } }],
      },
      {
        title: 'Part 1.3: I2C',
        md: `This capture has two lines, and the first job is to decide which one is SCL. SCL is the one with evenly spaced pulses. The other line, SDA, only changes while SCL is low, except at START and STOP.

1. Find START: SDA falls while SCL is high.
2. Read SDA at each of the next eight rising edges of SCL, most significant bit first. The first seven bits are the address, and the eighth is R/W.
3. Read the ninth bit. Low means ACK. Ask yourself who drove it.
4. Continue byte by byte. Mark any repeated START, and the final NACK and STOP.

Write the transaction in the notation from the I2C lesson before you turn the decoder on.`,
        blocks: [{ t: 'widget', name: 'logic-analyzer', props: { capture: 'i2c-read' } }],
      },
      {
        title: 'Part 1.4: SPI in two modes',
        md: `There are two captures here. For each one, work in this order:

1. Find CS and the span where it is low.
2. Note the level of SCLK just before CS falls. That gives you CPOL.
3. Read MOSI and MISO at the edges where they are **stable**. The edges where they change are the wrong ones to read on.
4. Count the clocks. They should come in multiples of eight.

State the mode of each capture and the bytes on both data lines.

Then set the decoder to the wrong mode on purpose, and note how the bytes change. You will recognise that pattern on a bench one day.`,
        blocks: [
          { t: 'widget', name: 'logic-analyzer', props: { capture: 'spi-mode0' } },
          { t: 'widget', name: 'logic-analyzer', props: { capture: 'spi-mode3' } },
        ],
      },
      {
        title: 'Part 1.5: the unlabelled header',
        md: `Here you have four probes on four unknown test points, and not every channel is part of a bus.

Use the clues from the troubleshooting lesson: the idle levels, how regular the pulses are, and which line changes when. From those, name the protocol and say which line is which. Then decode it.`,
        blocks: [{ t: 'widget', name: 'logic-analyzer', props: { capture: 'mystery' } }],
      },
      {
        title: 'Part 2.1: install the tools and find the analyser',
        md: `On Debian or Ubuntu, PulseView and the command-line tool are packaged, so you can install them with the commands below. Then plug the analyser in and confirm that sigrok sees it.

If the scan finds nothing, check two things. Look in \`dmesg\` for the device, and check whether your user has permission to open it. The sigrok packages install udev rules, so you may need to re-plug the analyser or log in again before they apply.`,
        lang: 'bash',
        status: 'hw',
        code: String.raw`sudo apt install pulseview sigrok-cli
sigrok-cli --scan            # should list your analyser and its driver
pulseview &`,
      },
      {
        title: 'Part 2.2: firmware that talks on three buses',
        md: `You need something to capture, so flash firmware that does three things once a second:

- prints a line on UART1;
- reads two bytes from your I2C sensor;
- sends four bytes on SPI, with MOSI looped back to MISO.

Use the driver calls from the UART, I2C and SPI lessons. The sketch below shows the loop. The three \`*_init\` functions are the ones from those lessons, with the sensor address and register changed to match **your** sensor's datasheet.

One thing about the SPI output may surprise you. With the loopback jumper fitted, \`flash_read_id\` returns the echo of its three dummy bytes, so the console line reads \`spi: 00 00 00\`. The echoed command byte 0x9F is there too, but it's in the first position, which the function discards. So the console can't prove the loopback works. The proof is on the analyser, where MISO repeats MOSI.`,
        lang: 'c',
        status: 'idf-checked',
        code: String.raw`#include <stdio.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "esp_err.h"
#include "driver/uart.h"
/* plus link_init, tmp_init, tmp_read, flash_init, flash_read_id from the three lessons */

void app_main(void)
{
    link_init();                 /* UART1 on GPIO25/26, 115200 8N1    (UART lesson) */
    tmp_init();                  /* I2C on GPIO21/22, 100 kHz          (I2C lesson)  */
    flash_init();                /* SPI on GPIO18/23/19, CS 27, mode 0 (SPI lesson)  */

    for (;;) {
        uart_write_bytes(UART_NUM_1, "Bench\r\n", 7);

        int16_t t;
        esp_err_t err = tmp_read(&t);            /* S addr+W ptr Sr addr+R b1 b2 P */
        printf("i2c: %s raw=%d\n", esp_err_to_name(err), (int)t);

        uint8_t id[3];
        flash_read_id(id);                       /* MOSI: 9F 00 00 00; loopback: id = 00 00 00  */
        printf("spi: %02X %02X %02X\n", id[0], id[1], id[2]);

        vTaskDelay(pdMS_TO_TICKS(1000));
    }
}`,
      },
      {
        title: 'Part 2.3: capture and decode the UART',
        md: `Connect the analyser's **GND first**, then D0 to GPIO25. In PulseView, set three things:

- a sample rate of at least 1 MHz. That gives about 9 samples per bit at 115200, and 2 MHz or more is better;
- a capture length of about two seconds;
- a falling-edge trigger on D0.

You should see bursts of seven frames once a second, on a line that idles high. Measure one bit, and you should read close to 8.7 µs.

Now decode the first byte by hand. "B" is 0x42, so after the start bit you should see 0 1 0 0 0 0 1 0. Then add the UART decoder (115200, 8N1) and confirm it prints \`Bench\` followed by 0x0D 0x0A.

Finally, set the decoder to 57600 and look at what it reports. This is what a receiver at the wrong baud rate would have "heard".`,
      },
      {
        title: 'Part 2.4: capture and decode the I2C read',
        md: `Move to D1 (SDA) and D2 (SCL). Sample at 1 MHz or more for a 100 kHz bus, and trigger on a falling edge of SDA.

You should see this sequence:

1. START, then the address byte with W, and an ACK.
2. The pointer byte and an ACK.
3. A repeated START, then the address byte with R, and an ACK.
4. Two data bytes. The controller ACKs the first and NACKs the second.
5. STOP.

Check the address byte. It should be your sensor's 7-bit address shifted left by one, plus the R/W bit.

Then unplug the sensor's SDA wire and capture again. You should see the address byte followed by a NACK and an immediate STOP, and the firmware should print an error. That is what "device not present" looks like.

If you have an oscilloscope, look at the rising edges of SCL as well. On the scope you'll see that they are curves and not vertical lines. Estimate the rise time and compare it with the 1000 ns Standard-mode limit.`,
      },
      {
        title: 'Part 2.5: capture SPI and prove the mode',
        md: `Probe CS, SCLK, MOSI and MISO with D3 to D6. The firmware's clock is 1 MHz, so sample at 8 MHz or more. Trigger on the falling edge of CS.

You should see CS low for 32 clocks, SCLK idling low (mode 0), and MOSI carrying 9F 00 00 00. Because of the loopback jumper, MISO should carry the same bytes. Add the SPI decoder with CPOL 0, CPHA 0.

Now run three experiments. Do them one at a time, and take a capture after each:

1. Change \`.mode\` to 3 in the firmware and observe the clock's idle level.
2. Set the **decoder** to mode 1 while the firmware uses mode 0, and note the shifted bytes.
3. Remove the loopback jumper and note what MISO reads. The result depends on whether the pin floats or is pulled.`,
      },
      {
        title: 'Part 2.6: the sample-rate experiment',
        md: `This step shows you what happens when the analyser samples too slowly. Capture the 1 MHz SPI transfer again at a sample rate of 2 MHz, and then at 1 MHz.

Compare both with the 8 MHz capture. Count the clock pulses in each, and look at where the data appears to change relative to the clock.

Write down the lowest rate at which the decode was still correct, and compare it with the "at least 4 samples per clock period" rule.`,
      },
    ],
    walkthrough: `**What each tool was telling you.**

- The **cursor measurement** of a bit time is the primary observation, and the baud rate is derived from it. A decoder set to the wrong rate doesn't fail loudly. It produces different bytes, and that's why you measure first.
- In the I2C capture, the **ninth clock** of each byte is where the direction of SDA reverses. Whoever is receiving the byte drives it. During the read phase the receiver is the controller, and its NACK on the last byte is deliberate.
- In the SPI capture, the firmware's four bytes on MOSI are one transaction because **CS stays low**. The first byte returned on MISO lines up in time with the command byte. On a real device (without the loopback) that byte would be meaningless, which is why driver code discards it.
- The **loopback** jumper turns the ESP32 into its own peripheral. It's a standard bring-up technique. If the controller reads back what it sends, then its pins, mode and driver are working, and any remaining problem is at the other device.
- The low-sample-rate captures show that an analyser can be confidently wrong. Nothing in the capture file hints that it missed anything.`,
    testing: `You are done with part 1 when every capture in the tool is marked solved and you can explain each answer without the decoder.

For part 2, check each of these against your own captures:

- UART: the bit time you measured is within a few percent of 8.68 µs, and the decoded text matches what the firmware sends, with no framing errors.
- I2C: the address byte equals (7-bit address << 1) | R/W for your sensor, the transaction contains exactly one repeated START, and the last data byte is followed by a NACK.
- SPI: there are 32 clock pulses per transaction, MISO equals MOSI with the loopback fitted, and SCLK idles low in mode 0 and high in mode 3.
- With the sensor disconnected, the capture shows an address NACK, and the firmware reports an error instead of printing a temperature.

Save one capture of each bus (PulseView's \`.sr\` session files), with a note of the sample rate and settings. A capture you can reopen is evidence. A capture you only remember isn't.`,
    troubleshooting: [
      {
        symptom: 'Every channel shows a flat line or random noise',
        cause: "The analyser's ground isn't connected to the circuit's ground, or the probe is on the wrong pin.",
        fix: 'Connect ground first. Then touch a probe to 3V3 and to GND, and confirm that the channel reads 1 and 0.',
      },
      {
        symptom: 'sigrok-cli --scan finds nothing',
        cause:
          "The device isn't enumerating, your user lacks permission to open it, or the analyser needs firmware that the package didn't install.",
        fix: 'Check dmesg and lsusb for the device. If you plugged it in before installing the packages, re-plug it so the udev rules apply. See the sigrok wiki page for your device.',
      },
      {
        symptom: 'UART decoder shows framing errors on every byte',
        cause:
          'The decoder has the wrong baud rate or format, the sample rate is too low, or the probe is on RX instead of TX.',
        fix: 'Measure one bit with the cursors and set the rate from that measurement. Sample at 10× the baud rate or more.',
      },
      {
        symptom: 'I2C lines never go high, or the capture shows no START',
        cause: 'The pull-ups are missing, the sensor has no power, or SDA and SCL are swapped at the analyser.',
        fix: "Measure both lines with a multimeter while the bus is idle. Both should read 3.3 V. If they do, swap the decoder's channel assignment.",
      },
      {
        symptom: 'I2C address is NACKed although the sensor is connected',
        cause:
          "The address is wrong for the breakout's strap setting, or the 8-bit form of the address was passed to the driver.",
        fix: 'Read the address byte in the capture, shift it right by one, and compare the result with the table in the datasheet.',
      },
      {
        symptom: 'SPI decode shows 7 or 9 bits per word, or bytes that change between captures',
        cause: 'The sample rate is too low for the clock, or the capture started in the middle of a transaction.',
        fix: 'Raise the sample rate to at least 4× the SPI clock (10× is better). Trigger on CS falling, and tell the decoder which channel is CS.',
      },
      {
        symptom: 'MISO reads 00 or FF with the loopback fitted',
        cause: "The jumper is on the wrong pins, or the pin numbers in the firmware don't match the wiring.",
        fix: "Check continuity from the MOSI pin to the MISO pin. Then compare the pin numbers in the bus configuration with the board's silk screen.",
      },
    ],
    challenge: `Pick any device you own that has an accessible I2C or SPI bus or a UART header, such as a sensor module, an old router or a display. Don't look at its documentation yet.

Capture its traffic at power-up and identify the bus and its settings. Then write a one-page description: the lines, the levels, the speed, the mode or address, and what the first transaction appears to do.

When that's written, find the datasheet and mark what you got right and what you got wrong.`,
    quiz: [
      {
        q: 'You capture a UART at a sample rate equal to twice its baud rate. The decode is unreliable. Why?',
        kind: 'concept',
        choices: [
          {
            t: 'Each edge may be recorded up to half a bit late, so mid-bit samples are unsafe',
            ok: true,
            why: 'With two samples per bit, the uncertainty in where an edge falls is as large as the margin a mid-bit sample has. Four samples per bit is a minimum, and ten is comfortable.',
          },
          {
            t: 'It should work: two samples per bit is the theoretical minimum, so something else is wrong',
            why: "Two samples per bit is the bare minimum for representing a frequency. Decoding needs more than that: it has to locate asynchronous edges precisely, and two samples can't do it.",
          },
          {
            t: "The analyser's threshold is wrong for this logic level",
            why: 'A threshold problem would still be there at any sample rate. The symptom here depends on how often the line is observed.',
          },
        ],
      },
      {
        q: 'In an I2C capture, the ninth bit after the second data byte of a read is high, followed by STOP. What does it mean?',
        kind: 'concept',
        choices: [
          {
            t: 'The controller NACKed the last byte: the normal end of a read',
            ok: true,
            why: "It's always the receiver that acknowledges, and during a read the receiver is the controller. Its NACK tells the target to stop sending.",
          },
          {
            t: 'The target failed to acknowledge the second byte, so the read failed',
            why: "During a read, the target is the one sending the data bytes. It doesn't acknowledge its own bytes.",
          },
          {
            t: 'The bus lost its pull-up for one clock period',
            why: "Without a pull-up the line couldn't be high at all. A high ninth bit shows the pull-up doing its job while nobody pulls the line low.",
          },
        ],
      },
      {
        q: 'With MOSI jumpered to MISO, the controller reads back exactly what it sent. What has this test established?',
        kind: 'arch',
        choices: [
          {
            t: "The controller's pins, clock and driver work; nothing about any external device",
            ok: true,
            why: "Loopback exercises only the controller's side. That's its value: it lets you isolate a fault to one end of the link.",
          },
          {
            t: 'That the SPI mode is the one the sensor expects, since the data came back intact',
            why: "In loopback the controller samples its own output, and that works in every mode. No peripheral's timing is involved.",
          },
          {
            t: 'That chip select is wired correctly, since the transfer completed',
            why: "The loopback path doesn't depend on CS at all. The data comes back whatever CS does.",
          },
        ],
      },
      {
        q: "Why must the analyser's ground lead be connected before the signal probes?",
        kind: 'circuit',
        choices: [
          {
            t: 'Its inputs measure against its own ground; without it there is no reference',
            ok: true,
            why: 'This is true of any single-ended measurement. The analyser compares each input with a threshold, and that comparison only means something if both sides share the same reference.',
          },
          {
            t: "To power the analyser's input stage from the target board's supply",
            why: 'The analyser is powered over USB. The ground lead is there to carry the measurement reference, and it carries no supply current.',
          },
          {
            t: 'It is only a safety formality at 3.3 V and does not affect the readings',
            why: 'At these voltages the ground lead is about correctness, and safety is not the concern. An input with no reference reads noise.',
          },
        ],
      },
      {
        q: 'A decoder set to SPI mode 1 is applied to a capture of a mode 0 transfer of the byte 0x9F. Which result is plausible?',
        kind: 'concept',
        choices: [
          {
            t: '0x3F or 0xCF: the same bits shifted by one position',
            ok: true,
            why: 'The decoder samples on the edge where the data changes, so each time it picks up the neighbouring bit. That shifts the whole byte by one place.',
          },
          {
            t: '0xF9: the same bits in reverse order, last bit first',
            why: 'Reversed bits come from the bit-order setting. The clock mode affects the moment each bit is read, and leaves their sequence alone.',
          },
          {
            t: '0x60: every bit inverted, because the phase is opposite',
            why: 'For the bits to invert, the polarity of the data line would have to change. Clock phase only moves the instant of sampling.',
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ Lab B
  {
    id: 'proto-lab-framed',
    title: 'Lab B: Design a framed protocol',
    kind: 'Project',
    minutes: 210,
    summary:
      "You'll specify, implement and test a small request/response protocol with a frame format, a CRC-16, sequence numbers, timeouts and retries, and error counters. You get a host-tested C reference and a set of corrupted-frame tests to work from.",
    skills: ['proto-frame-design', 'proto-crc', 'proto-reliable', 'proto-debug'],
    objectives: [
      'Write a protocol specification that is precise enough for someone else to implement the other end',
      "Implement the encoder and a byte-at-a-time receive state machine that can't overflow and always resynchronises",
      "Use sequence numbers so that a retried request gets an answer but isn't executed twice",
      "Work out your timeouts from the link's arithmetic, and put a bound on retries",
      'Test the parser with every single-bit and double-bit corruption of a frame, and with random garbage',
      'Expose error counters, and use them to watch a link as it degrades',
    ],
    hardware: [
      'None for the reference implementation and its tests (they run on your computer)',
      'Optional hardware part: two ESP32 boards, three jumper wires (TX→RX, RX→TX, GND), and a logic analyser',
    ],
    software: ['gcc (any recent version) on Linux, macOS or WSL', 'Optional: ESP-IDF for the hardware part'],
    requirements: {
      functional: [
        'F1. A requester sends PING, READ and ADD requests. A responder answers each one with a response frame that carries the same sequence number.',
        'F2. A frame that fails its CRC, or whose length field is larger than the maximum, is dropped and counted. It never reaches the application.',
        'F3. If a request gets no valid response within the timeout, it is retried up to 3 times and then reported as failed.',
        'F4. When a request is retried, the responder executes it at most once.',
        'F5. After any amount of garbage on the line, the receiver accepts the next valid frame that follows a silent gap.',
        'F6. Both ends keep counters for frames accepted, CRC errors, length errors, bytes skipped, retries, timeouts and failures.',
      ],
      security: [
        'S1. No input, however malformed, may write outside the frame buffer.',
        'S2. State clearly in the specification that the CRC gives no protection against deliberate modification or replay. Authentication is out of scope for this lab and is added in the security section.',
      ],
    },
    background: [
      `A UART gives you an unreliable stream of bytes. Applications want something quite different, which is reliable messages: "add 1 to the counter, and tell me the result, exactly once". This lab builds the layer in between.

It's a small layer, but it contains every element of real link protocols: framing, integrity checking, acknowledgement, retransmission, and duplicate suppression.

Only the last of those is subtle, so let's go through it. Suppose a response is lost. The requester can't tell whether the **request** or the **response** went missing, so it retries. If the request had in fact arrived, the responder now sees it twice.

Does that matter? For PING or READ it's harmless, because doing them twice gives the same result as doing them once. Requests like that are called **idempotent**. For ADD it's a bug: the counter goes up twice.

The cure is a sequence number. The responder remembers the last sequence number it served and the response it gave. When a request arrives with that same number, it replays the stored response without acting again.`,
      {
        t: 'callout',
        kind: 'decision',
        title: 'Design choices made for you, and why',
        md: `- **Start marker + length + CRC-16**, and not COBS: this is the simplest scheme to implement and inspect. The price is that a false start marker can cost you a frame, and the retry mechanism absorbs that. Switching to COBS is one of the challenges at the end.
- **CRC-16/CCITT-FALSE**: frames are at most 39 bytes, so a 16-bit CRC is ample, and the non-zero initial value protects against leading zeros.
- **CRC covers VER through PAYLOAD**, and not SOF: SOF is a constant, so covering it adds nothing.
- **Big-endian multi-byte fields**: this is an arbitrary choice. What matters is that it's stated once and used everywhere.
- **Stop-and-wait**: only one request is outstanding at a time. That's enough for a command link, and it keeps the state small.`,
      },
    ],
    diagram: [
      {
        t: 'ascii',
        caption: 'The specification, part one: how a frame is laid out, byte by byte',
        text: `offset  field    size  meaning
------  -------  ----  ---------------------------------------------------------
0       SOF      1     0x7E
1       VER      1     protocol version, currently 1
2       TYPE     1     0x01 PING, 0x02 READ, 0x03 ADD; response = request | 0x80; 0xFF = NAK
3       SEQ      1     sequence number chosen by the requester; echoed in the response
4       LEN      1     payload length in bytes, 0..32
5       PAYLOAD  LEN   PING: any bytes (echoed).  READ: empty.  ADD: 1 byte, the amount.
                       responses to READ/ADD: counter, 4 bytes, big-endian.  NAK: 1 byte error code
5+LEN   CRC      2     CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF, no reflection, xorout 0)
                       over bytes 1 .. 4+LEN, high byte first. Check value for "123456789": 0x29B1

example: PING, SEQ 1, payload "hi"  ->  7E 01 01 01 02 68 69 86 39`,
      },
      {
        t: 'ascii',
        caption: 'The specification, part two: how each side behaves and the timing it uses (for a 115200-baud UART)',
        text: `requester                                  responder
---------                                  ---------
send request (SEQ = previous + 1)  ----->  parse; on a valid frame:
start response timer (50 ms)                 SEQ == last served?  -> resend cached response
                                             otherwise            -> execute, cache, respond
valid response with same SEQ?      <-----
  yes -> done
  no, timer expires -> retry (same SEQ), at most 3 retries, then report failure

either side: no byte for 5 ms while inside a frame -> parser returns to hunting for SOF

largest frame: 39 bytes = 390 bit times = 3.4 ms at 115200 baud
response timeout must exceed: request time + processing + response time  (about 7 ms + processing)`,
      },
    ],
    steps: [
      {
        title: 'Write the specification first',
        md: `A specification is finished when someone could build the *other* end from it without asking you anything. So copy the two tables above into your notebook, and extend them until they answer every question that implementer could ask:

- What happens on an unknown TYPE?
- What happens on a wrong VER?
- What happens on a LEN that doesn't suit the TYPE?
- What are the NAK error codes?
- Is SEQ 0 special?
- What does the responder do before it has served any request?

The reference implementation answers them like this:

- An unknown TYPE gets NAK code 3.
- A wrong VER gets NAK code 1.
- A wrong LEN for the TYPE gets NAK code 2.
- SEQ is an 8-bit counter that wraps, and no value is special.
- Before the first request nothing is cached, so nothing can be replayed.

Decide whether you agree with those answers. Then note one weakness you can already see. There is at least one: think about what happens when the requester reboots.`,
      },
      {
        title: 'Frame layout, CRC and encoder',
        md: `Create \`bframe.c\`. Over this step and the next three you'll put four parts into it, in order.

Part 1 defines the frame and serialises it, which means turning it into the bytes that go on the wire. Notice two things as you read it. The encoder refuses a frame that doesn't fit. And every multi-byte quantity is written with shifts, never by copying a struct.`,
        lang: 'c',
        status: 'host-tested',
        code: BF_PART1,
      },
      {
        title: 'The receive parser',
        md: `The parser takes one byte in and gives one verdict out. It also owns the error counters.

Requirement S1 says no input may write outside the frame buffer. Find the two places in the code that enforce it. One is the length test, which runs before any payload byte is stored. The other is the fact that every error path returns to \`ST_SOF\`.`,
        lang: 'c',
        status: 'host-tested',
        code: BF_PART2,
      },
      {
        title: 'The responder and duplicate detection',
        md: `The responder is the "application", and here the application is a counter. The first lines of \`bf_respond\` are the duplicate check described in the background.

You'll also see a \`dedupe\` flag. It exists only so that the tests can switch the protection off and show you the bug it prevents.`,
        lang: 'c',
        status: 'host-tested',
        code: BF_PART3,
      },
      {
        title: 'The requester, a lossy wire, and the tests',
        md: `There's no UART on your computer, so the test harness plays the part of the wire. It's a function that loses some frames outright and flips a bit in others, driven by a small random-number generator that produces the same sequence every run.

\`transact\` is the requester's retry loop. A real port would replace the direct calls with UART writes and a timed wait, but the logic is the same.`,
        lang: 'c',
        status: 'host-tested',
        code: BF_PART4,
      },
      {
        title: 'Build and run',
        md: `Compile with warnings on, and run the program. In this environment it printed the lines below. Yours should match exactly, because the "random" wire is seeded.

\`\`\`
vector: 7E 01 01 01 02 68 69 86 39
bit-flip test: 7260 corrupted frames, 0 accepted
garbage test: skipped 972060, bad length 3329, bad CRC 496, falsely accepted 0
resynchronised after 1 frame(s)
dedupe on : counter 1998, requests that reached the peer 1998, retries 1012, failed 29
dedupe off: counter 2444, requests that reached the peer 1998  <- acted more than once
all protocol tests pass
\`\`\``,
        lang: 'bash',
        status: 'host-tested',
        code: String.raw`gcc -Wall -Wextra -std=c11 bframe.c -o bframe && ./bframe`,
      },
      {
        title: 'Break it on purpose',
        md: `All the tests pass, but how do you know they would catch a mistake? If you have never seen a test fail, you can't trust it yet. So make each change below **alone**. Rebuild, note which test fails and how it fails, then undo the change before you try the next one.

1. In \`bf_feed\`, delete the \`if (b > BF_MAX_PAYLOAD)\` check. (Compile with \`-fsanitize=address\` as well, and watch the garbage test.)
2. In \`bf_encode\`, start the CRC loop at index 0 instead of 1.
3. Swap the order of the two CRC bytes, in the encoder only.
4. In \`bf_respond\`, compare with \`last_seq + 1\` instead of \`last_seq\`.
5. In \`transact\`, change \`++q->seq\` to \`q->seq\`, so that every request uses the same sequence number. Explain the result.`,
      },
      {
        title: 'Optional hardware part: two ESP32 boards',
        md: `In this part you port the protocol to two boards joined by UART1 (TX→RX, RX→TX, GND), using the UART set-up from the UART lesson. Keep parts 1 to 3 unchanged. Replace the test harness with these three pieces:

- **Requester task**: build the request and send it with \`uart_write_bytes\`. Then loop on \`uart_read_bytes\` with a short timeout, feeding each byte to \`bf_feed\`, until a valid response with the right SEQ arrives or 50 ms have passed. Retry up to 3 times.
- **Responder task**: call \`uart_read_bytes\` with a short timeout. On a timeout, call \`bf_reset\`. On \`BF_FRAME\`, call \`bf_respond\` and send the result.
- Once a second, print all the counters on the console UART.

The responder's timeout has a trap in it. The specification says 5 ms, but the driver's timeout is in RTOS ticks, and the default tick is 10 ms (\`CONFIG_FREERTOS_HZ=100\`). So \`pdMS_TO_TICKS(5)\` is **0**. The read would return at once and reset the parser in the middle of every frame.

You have two ways out. Use one or two ticks (10 to 20 ms, still far below the 50 ms response timeout) and record the change in your specification. Or raise the tick rate.

With both boards running, you should see the counter increase by one per ADD, and all the error counters stay at zero.

Then pull the TX wire out for a second and push it back. You should see timeouts and retries rise, and possibly a failure. Afterwards the link should carry on, with the counter still equal to the number of successful ADDs plus any that were executed but whose responses were lost.

Capture a retry with the logic analyser and identify the repeated SEQ.`,
        blocks: [
          {
            t: 'callout',
            kind: 'hw',
            md: 'This step needs physical hardware, and it was not run here. Treat the expected observations as predictions that you still have to check.',
          },
        ],
      },
    ],
    walkthrough: `Let's go through the code in the order you built it, and then look at what the test numbers mean.

**Encoder.** \`bf_encode\` validates before it writes, so a caller can't make it overrun \`out\`. The CRC loop starts at index 1, which is how SOF is left out of the CRC.

**Parser.** The parser has five states. \`ST_HEADER\` handles the four header bytes with an index. The moment the fourth one (LEN) arrives, it's compared with \`BF_MAX_PAYLOAD\`. Only after passing that test can the parser enter \`ST_PAYLOAD\`. Once there, \`idx\` is always less than \`len\`, and \`len\` is at most 32, the size of the buffer.

That chain of reasoning is the proof of requirement S1. The garbage test (a million random bytes) and the address sanitiser are the evidence that the code matches the reasoning.

The running CRC is updated as each covered byte arrives, so the frame never has to be stored a second time to be checked. At the end, the two received CRC bytes are compared with it.

**Why the bit-flip test must find zero.** This CRC detects all single-bit and double-bit errors in frames of this size. But a flipped bit doesn't have to land in the data. It can hit SOF, and then the frame is never seen. Or it can hit LEN, and then the parser waits for a different number of bytes and either finds a CRC mismatch or runs out of input. The test confirms that none of these paths delivers a frame.

**Why the garbage test may not find zero in general.** Here the arithmetic is worth following. Random bytes contain 0x7E about once in 256. A plausible LEN follows it about one time in eight. Each such candidate then has a 1 in 65 536 chance of a matching CRC.

Over a million bytes, that's about 500 candidates, and the expected number of false frames is under 0.01. The run printed 0, but a 16-bit CRC can't make a false frame impossible. This is what "undetected error rate" means in practice, and it's why long-running links on noisy lines use 32-bit CRCs.

**Responder.** The cached response is what makes retries safe. With \`dedupe\` off, 446 extra additions were applied in the test run (2444 against 1998). Every one of them was a case where the response was lost and the request had arrived.

**Requester.** \`++q->seq\` happens once per transaction, outside the retry loop. So retries reuse the number, and that's what lets the responder recognise them. The response is accepted only if its SEQ matches, so a late response to an earlier request can't be mistaken for the current one.

**The 29 failures.** With 10 % loss and 10 % corruption in each direction, one attempt succeeds about 66 % of the time. Four attempts all fail about 1.4 % of the time, which is roughly 28 in 2000. So retries don't make a link perfectly reliable. They give you a failure probability that you can calculate.`,
    testing: `The reference counts as tested when two things are true. \`./bframe\` prints \`all protocol tests pass\` and exits with status 0. And each of the five deliberate breakages makes it fail.

For your own extensions, keep the same four kinds of test:

1. **Known vector**: a frame whose bytes you worked out by hand. It catches byte-order and coverage mistakes that a round-trip test can't catch, because the encoder and decoder would share the mistake and still agree with each other.
2. **Round trip** at every length, including 0 and the maximum.
3. **Corruption**: every single-bit and double-bit flip must be rejected, and random garbage must never crash the parser. Build with \`-fsanitize=address,undefined\` for these runs.
4. **Behaviour under loss**: the counter must equal the number of requests that reached the responder.

On hardware there are two more things you should see, with a logic analyser on the requester's TX. The first is an ADD request of 8 bytes (5 header, 1 payload, 2 CRC) lasting about 0.7 ms at 115200 baud. The second appears when a retry happens: a second identical frame about 50 ms after the first.`,
    troubleshooting: [
      {
        symptom: 'The known-vector test fails but round trips pass',
        cause:
          "The encoder and the parser agree with each other, but they don't agree with the specification. The CRC coverage, the initial value or the byte order is different.",
        fix: "Compute the CRC of the bytes 01 01 01 02 68 69 with the lesson's reference function. It must come out as 0x8639. Then check the loop bounds and the order of the two CRC bytes.",
      },
      {
        symptom: 'Bit-flip test reports accepted frames',
        cause: "The CRC isn't covering one of the header fields, or the comparison uses only one of the two CRC bytes.",
        fix: 'Print which bit positions are accepted. They tell you which byte is not covered.',
      },
      {
        symptom: 'Crash or sanitiser error in the garbage test',
        cause:
          "Some path stores a payload byte before the length has been range-checked, or the index isn't reset at the start of a frame.",
        fix: 'Confirm that the length test runs when LEN arrives, and that idx is set to zero before the parser enters the payload state.',
      },
      {
        symptom: 'Counter is higher than the number of requests',
        cause:
          "Duplicate detection isn't working. Either the response cache isn't being updated, or the requester changes SEQ between retries.",
        fix: 'Log SEQ for every frame at both ends. A retry must carry the same SEQ as the original request.',
      },
      {
        symptom: 'On hardware: every request times out although frames are visible on the wire',
        cause:
          "TX and RX aren't crossed, the baud rates don't match, or the responder's 5 ms reset fires in the middle of frames because the read timeout is rounded down to zero ticks.",
        fix: 'Walk the troubleshooting ladder: idle levels, then the crossover, then a capture with the UART decoder. Also check how the read timeout converts to RTOS ticks.',
      },
      {
        symptom: 'On hardware: occasional CRC errors with short wires',
        cause:
          'The receive buffer overruns while the task is busy printing, the ground connection is missing, or one board has a baud divider error.',
        fix: "Check the driver's overrun events, enlarge the RX buffer, cut down the console printing, and measure the actual bit time.",
      },
    ],
    challenge: `Choose at least two of these.

1. **Requester reboot.** After a reset, the requester's SEQ starts again, and it may equal the responder's cached SEQ. When that happens, a new request is answered with a stale response. Design and implement a fix (a RESET/SYNC message, a random starting SEQ, or a session identifier), and add a test that fails without it.
2. **COBS framing.** Replace SOF + LEN with COBS encoding and a 0x00 delimiter, using the encoder from the framing lesson. Compare how the two versions behave in the garbage test, and say what the LEN field is still good for.
3. **Inter-byte timeout in the tests.** The harness resets the parser before each frame, which hides a problem. Extend the simulated wire so that it truncates frames mid-way, and show that without a timeout-driven reset the next frame is lost.
4. **Threat model.** List what an attacker with access to the wire can do to this protocol: forge an ADD, replay a recorded one, block responses to force retries. For each one, name the property that is missing. Do not implement the defences yet. The security section does that with a MAC and a counter.`,
    quiz: [
      {
        q: 'A response to an ADD request is lost. The requester retries with the same sequence number. What must the responder do?',
        kind: 'arch',
        choices: [
          {
            t: 'Recognise the repeated sequence number and resend the stored response',
            ok: true,
            why: 'The request has already taken effect. Replaying the cached answer gives the requester its result, and the action still happens exactly once.',
          },
          {
            t: 'Execute the request again, since a request that arrives must be served',
            why: "That applies the addition twice. The requester can't know whether its first request was received, so it's the responder that has to tell the two cases apart.",
          },
          {
            t: 'Ignore it without replying, since the request has already been served once',
            why: 'If the responder stays silent, the requester times out again, and eventually reports a failure for an operation that actually succeeded.',
          },
        ],
      },
      {
        q: 'Why does the requester keep the same sequence number across retries but increment it for each new request?',
        kind: 'concept',
        choices: [
          {
            t: 'So the responder can tell a retry from a new request with the same content',
            ok: true,
            why: "Two ADD(1) requests are the same, byte for byte, except for SEQ. So the number is the only thing that carries the requester's intent.",
          },
          {
            t: 'So that the CRC differs between consecutive frames and stale ones are rejected',
            why: "The CRC doesn't need consecutive frames to differ. The sequence number is there for matching responses to requests and for detecting duplicates.",
          },
          {
            t: 'So that frames can be put back in order if they arrive out of sequence',
            why: 'Only one request is outstanding at a time, so there is nothing to reorder. The number identifies the transaction.',
          },
        ],
      },
      {
        q: 'The parser range-checks LEN as soon as it arrives, before the CRC is known. Why is acting on an unverified field acceptable here?',
        kind: 'security',
        choices: [
          {
            t: 'It only bounds what the parser stores; rejecting a too-large value is always safe',
            ok: true,
            why: "Putting a bound on the work you do for untrusted input is always safe. The thing that has to wait for the CRC is treating the frame's content as meaningful.",
          },
          {
            t: 'Because the length field is covered by its own checksum, separate from the CRC',
            why: 'In this format LEN has no separate check. The parser compares it with the buffer size and nothing more.',
          },
          {
            t: 'It is not acceptable: the check should be moved after the CRC has been verified',
            why: 'After the CRC is too late. By then the payload bytes would already have been written, in whatever number LEN claimed.',
          },
        ],
      },
      {
        q: 'With 10 % of frames lost in each direction and no corruption, roughly what fraction of single attempts (request and response) succeed?',
        kind: 'concept',
        choices: [
          {
            t: 'About 81 %',
            ok: true,
            why: 'Both the request and the response have to get through, and each does so 90 % of the time: 0.9 × 0.9 = 0.81.',
          },
          {
            t: 'About 90 %',
            why: 'That only accounts for one direction. For a transaction to succeed, two frames have to survive.',
          },
          {
            t: 'About 80 %',
            why: 'If you subtract the two loss rates, you count the case where both frames are lost twice. Survival probabilities multiply.',
          },
        ],
      },
      {
        q: 'A million random bytes are fed to the parser and it reports one "valid" frame. Is the implementation wrong?',
        kind: 'concept',
        choices: [
          {
            t: 'Not necessarily: random data occasionally passes a 16-bit CRC by chance',
            ok: true,
            why: "Each candidate frame passes a 16-bit check by chance once in 65 536. That rate is low, but it isn't zero, and that's why noisier or longer-lived links use wider CRCs.",
          },
          {
            t: 'Yes: a correct parser never accepts random data as a valid frame',
            why: 'No check value of finite size can exclude every random pattern. What a design aims for is a known probability that is small enough to accept.',
          },
          {
            t: 'Yes: the CRC polynomial must be faulty to let random data through',
            why: 'Any 16-bit CRC accepts about one in 65 536 random candidates, however good its polynomial is.',
          },
        ],
      },
    ],
    rubric: [
      {
        criterion: 'Specification',
        points: 20,
        evidence:
          'Your specification has the frame table, the CRC parameters with their check value, the byte order, the behaviour for every error case, and the timeouts with how you derived them',
      },
      {
        criterion: 'Parser safety',
        points: 25,
        evidence:
          'The length is checked before it is used, and the garbage and bit-flip tests pass under the address sanitiser',
      },
      {
        criterion: 'Reliability',
        points: 25,
        evidence: 'Retries are bounded, and you demonstrate duplicate detection with the dedupe on/off comparison',
      },
      {
        criterion: 'Observability',
        points: 15,
        evidence: 'Both ends keep error counters, and you print and explain them for a degraded link',
      },
      {
        criterion: 'Analysis',
        points: 15,
        evidence:
          'You give written answers for the five deliberate breakages, and a stated list of what the protocol does not protect against',
      },
    ],
  },
];

export default { labs } satisfies SectionPart;
