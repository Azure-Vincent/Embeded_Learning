// Capstone 2: multi-microcontroller communication.
import type { Lab } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';

const FRAME_C = String.raw`#include <stdint.h>
#include <stddef.h>
#include <string.h>

/* CRC-16/CCITT-FALSE: poly 0x1021, init 0xFFFF, no reflection, xorout 0x0000. */
uint16_t crc16_ccitt(const uint8_t *data, size_t len) {
    uint16_t crc = 0xFFFF;
    for (size_t i = 0; i < len; i++) {
        crc ^= (uint16_t)data[i] << 8;
        for (int b = 0; b < 8; b++)
            crc = (crc & 0x8000) ? (uint16_t)((crc << 1) ^ 0x1021) : (uint16_t)(crc << 1);
    }
    return crc;
}

/* Frame on the wire: SOF(0x7E) SEQ LEN PAYLOAD[LEN] CRC_HI CRC_LO.
   CRC covers SEQ, LEN and PAYLOAD. Returns bytes written, or 0 if it would overflow. */
size_t frame_encode(uint8_t seq, const uint8_t *payload, uint8_t len,
                    uint8_t *out, size_t out_cap) {
    if ((size_t)len + 5 > out_cap) return 0;
    size_t n = 0;
    out[n++] = 0x7E;
    out[n++] = seq;
    out[n++] = len;
    memcpy(out + n, payload, len);
    n += len;
    uint16_t crc = crc16_ccitt(out + 1, (size_t)len + 2); /* seq,len,payload */
    out[n++] = (uint8_t)(crc >> 8);
    out[n++] = (uint8_t)(crc & 0xFF);
    return n;
}

/* Returns 1 and fills seq, payload and len on a good frame. Returns 0, writing nothing,
   on a bad marker, a length that disagrees with n, a payload larger than payload_cap, or a bad CRC. */
int frame_decode(const uint8_t *in, size_t n, uint8_t *seq,
                 uint8_t *payload, size_t payload_cap, uint8_t *len) {
    if (n < 5 || in[0] != 0x7E) return 0;
    uint8_t l = in[2];
    if ((size_t)l + 5 != n) return 0;
    if (l > payload_cap) return 0;          /* bound the copy before anything is copied */
    uint16_t want = ((uint16_t)in[n - 2] << 8) | in[n - 1];
    uint16_t got = crc16_ccitt(in + 1, (size_t)l + 2);
    if (want != got) return 0;
    *seq = in[1];
    *len = l;
    memcpy(payload, in + 3, l);
    return 1;
}`;

const lab: Lab = {
  id: 'cap-2',
  title: 'Capstone 2: multi-microcontroller communication',
  kind: 'Capstone',
  minutes: 540,
  summary:
    'You design a framed protocol between two or more MCUs, make it survive errors, and prove that it does with an interoperability test.',
  skills: ['cap-method', 'cap-linkproto', 'cap-interop'],
  requires: ['protocols', 'embedded-c'],
  objectives: [
    'Write a protocol specification that is precise enough for someone else to implement from it.',
    'Implement framing, sequence numbers, a CRC, acknowledgement, a timeout and bounded retry.',
    'Write a streaming receiver as a state machine that finds the next frame again after it has received garbage.',
    'Keep error counters and expose them, so that you measure the health of the link and do not guess at it.',
    'Define and run an interoperability test, including faults that you inject on purpose.',
  ],
  hardware: [
    'Two microcontroller boards you own (two ESP32 boards, or an ESP32 and any other MCU — different chips make a better test)',
    'Three jumper wires for UART (TX, RX, GND), or four for I2C/SPI plus pull-ups for I2C',
    'If the boards use different logic levels, a level shifter: check both datasheets before connecting anything',
    'Logic analyser or USB-UART adapter to observe and inject traffic (strongly recommended)',
  ],
  software: [
    'ESP-IDF (or the SDK for your second MCU)',
    'A host C compiler (`gcc`) to unit-test the protocol code off-target',
    'Python with pyserial, if you use a USB-UART adapter as a fault injector',
  ],
  background: [
    `What does a wire between two boards actually give you? It delivers bytes, sometimes. That's all.

It doesn't tell the receiver where a message starts. It doesn't say whether a byte was damaged, whether a message was lost, or whether the other board has just reset. Everything a link needs beyond raw bytes has to come from somewhere, and that somewhere is your **protocol**: the rules both ends agree on.

Here is the brief: **one node (the controller) sends commands to at least one other node and receives responses and unsolicited events, reliably, over UART, I2C or SPI.** "Reliably" has a precise meaning here. Every command is executed exactly once or reported as failed, even when bytes are corrupted or dropped.`,
    `### The four problems and the standard tools

Those gaps come down to four problems, and each has a standard tool. A **frame** is one complete message on the wire, with the extra fields that let the receiver find and check it. Picking the tool takes little thought. The right-hand column is where your design work is.

| Problem | Tool | What you must decide |
|---|---|---|
| Where does a frame start and end? | Start marker plus length, or delimiter with byte stuffing | What happens when the marker value appears inside the payload |
| Was it damaged? | CRC over header and payload | Which CRC, which fields it covers, byte order on the wire |
| Was it lost or duplicated? | Sequence number plus acknowledgement | Width, wrap-around, what a duplicate looks like |
| Is the peer alive? | Timeout plus bounded retry | Timeout value derived from baud rate and frame size, retry count, what happens when retries run out |`,
    {
      t: 'callout',
      kind: 'security',
      md: `A CRC detects accidental damage. It gives you no protection against someone who changes a frame deliberately, because anyone can recompute the CRC for the altered frame. Authenticated messages come in capstones 4 and 6. For this one, say in your specification that the protocol assumes a non-hostile wire.`,
    },
    {
      t: 'widget',
      name: 'packet-explorer',
      caption: 'This is a simulation. Build a frame, flip a bit, and watch which of the checks catches it.',
    },
  ],
  diagram: [
    {
      t: 'ascii',
      text: String.raw`
  Node A (controller)                        Node B (peripheral)
  +-----------------+   TX ------------> RX  +-----------------+
  | app             |   RX <------------ TX  | app             |
  | link layer      |   GND ------------ GND | link layer      |
  | UART driver     |                        | UART driver     |
  +-----------------+                        +-----------------+
              \__ logic analyser / USB-UART tap on both lines __/`,
      caption:
        'This is the UART version. The common ground is not optional. If you use I2C or SPI, draw the controller and peripheral roles and the pull-ups.',
    },
    {
      t: 'ascii',
      text: String.raw`
 byte:   0      1     2     3 .. 3+LEN-1    last two
       +------+-----+-----+--------------+----------+
       | SOF  | SEQ | LEN |   PAYLOAD    |  CRC16   |
       | 0x7E |     |     |              | hi, lo   |
       +------+-----+-----+--------------+----------+
                \______ CRC covers these ______/`,
      caption:
        'The starting frame that the helper below uses. Your final format needs at least a type field as well, and extending the frame is part of the work.',
    },
    {
      t: 'ascii',
      text: String.raw`
 A: DATA seq=5 ------------------>  B: CRC ok, new seq -> execute, ACK 5
 A: <------------------- ACK 5
 A: DATA seq=6 -----X (lost)
 A: timeout, resend DATA seq=6 -->  B: execute, ACK 6
 A: <-----X (ACK lost)
 A: timeout, resend DATA seq=6 -->  B: seq already seen -> do NOT execute, ACK 6 again`,
      caption:
        'The three cases your implementation must handle: a clean exchange, a lost frame, and a lost acknowledgement.',
    },
  ],
  steps: [
    {
      title: 'Milestone 0: write the specification',
      md: `Before you write any code, write a two-page specification. It needs to cover:

- the physical layer (bus, speed, levels);
- the frame format, with every field's size and byte order;
- the CRC parameters, with a test vector;
- the message types;
- the acknowledgement rule;
- the timeout and retry values, with the arithmetic behind them;
- the behaviour after a peer reset.

How do you know the specification is good enough? Ask whether a classmate could build a compatible node from it alone, without talking to you.`,
    },
    {
      title: 'Milestone 1: frame encode/decode on the host',
      md: `Start from this helper. Here's what has and hasn't been checked about it. It was compiled with \`gcc -Wall -Wextra -std=c11\` and run on a host with a small test \`main\`. That test covered a round trip, a one-bit corruption that must be rejected, a frame whose payload is larger than the caller's buffer, and the standard check value: the CRC of the ASCII string \`123456789\` is \`0x29B1\`. It was not run on a microcontroller.

Read the order of the checks in \`frame_decode\`, because the order is the lesson. First the marker. Then the length against what was actually received. Then the length against the destination buffer. Then the CRC. Only after all of that does the copy happen. Nothing that came from the wire is used as a size until it has been bounded.

Extend the helper with a type field, and write your own host tests first.`,
      code: FRAME_C,
      lang: 'c',
      status: 'host-tested',
    },
    {
      title: 'Milestone 2: a streaming receiver',
      md: `\`frame_decode\` assumes you already hold exactly one frame. A real UART doesn't give you that. It gives you one byte at a time, and the first byte you see could be anywhere in a frame.

So write the receiver as a state machine (WAIT_SOF, SEQ, LEN, PAYLOAD, CRC) that is fed one byte per call. You need to decide what it does in three awkward cases: on an impossible length, on a timeout in mid-frame, and when 0x7E appears inside a payload.

Test it on the host by feeding it frames preceded by random garbage.`,
      blocks: [
        {
          t: 'widget',
          name: 'state-machine',
          props: { machine: 'uart-parser' },
          caption: 'Step through a parser that takes one byte at a time, and see where bad input sends it.',
        },
      ],
    },
    {
      title: 'Milestone 3: reliability layer',
      md: `Now make delivery reliable. Add **stop-and-wait** delivery, where the sender deals with one frame at a time: send it, start a timer, wait for the matching ACK, retry a bounded number of times, and then report failure to the application.

The receiving side has its own job. It remembers the last sequence number it executed, so that a retransmitted command is acknowledged but not executed twice.

Stay on the host for this. Connect two instances of your link layer through a function that can drop or corrupt bytes on demand.`,
    },
    {
      title: 'Milestone 4: bring it up on two boards',
      md: `Port the link layer to the boards without changing it. The only code that should differ from board to board is the functions that move bytes in and out, shown below.

Before you debug anything higher up, use a logic analyser to verify that the bytes on the wire match the test vector in your specification. If the bytes are wrong, nothing above them can be right.`,
      code: String.raw`/* The only board-specific surface the link layer should need. */
int  link_port_write(const uint8_t *buf, size_t n);          /* returns bytes queued */
int  link_port_read_byte(uint8_t *b, uint32_t timeout_ms);   /* 1 = got a byte, 0 = timeout */
uint32_t link_port_now_ms(void);`,
      lang: 'c',
      status: 'pseudo',
    },
    {
      title: 'Milestone 5: counters and a status command',
      md: `Give each node a set of counters. Count at least these: frames sent, frames received, CRC failures, framing/length errors, timeouts, retransmissions, duplicates dropped, and deliveries failed. Then add a message type that returns them.

These counters are what turn "it seems flaky" into a number you can put in a test table.`,
    },
    {
      title: 'Milestone 6: interoperability and fault tests',
      md: `Run the test plan below. If you can, swap specifications with someone else taking the course and test your node against theirs. Every mismatch you find is either a bug or an ambiguity in a specification, and both are worth finding.`,
    },
  ],
  walkthrough: [
    `Here are the decisions you need to justify in your report. Each one comes with the question I'd want you to answer.

- **Marker plus length, or stuffing (SLIP/COBS style)?** Marker plus length is simple, but a corrupted length byte can make the receiver wait for bytes that never come. What bounds that wait? Stuffing makes resynchronisation certain, and the cost is a frame size that varies.
- **How wide is the sequence number?** With stop-and-wait, even one bit is enough to tell a new frame from a duplicate. More bits help with diagnostics. What happens at wrap-around?
- **Where does the timeout come from?** Work it out. Compute the time to transmit a maximum-size frame at your baud rate (ten bit times per byte for 8N1). Add the peer's worst processing time and the time to transmit the ACK. Then add margin. If you guess the timeout instead, it will be either slow or short enough to cause false retries.
- **What happens when a node resets?** Its sequence state is gone. Does it resynchronise, or will it reject the peer's next frame as a duplicate?
- **Who may talk when?** On UART both ends can transmit at once. On I2C and SPI the peripheral can't start a transfer. So how do unsolicited events get out?`,
    {
      t: 'callout',
      kind: 'mistake',
      md: `Two mistakes to avoid: executing a command before you've checked its CRC, and checking the length field against the buffer size after you've already copied. The order that works is to validate the length against your buffer first, then check the CRC, then act. An unchecked length byte is the classic way a protocol parser overflows.`,
    },
    {
      t: 'callout',
      kind: 'decision',
      md: `Keep the link layer free of board headers. It costs you a small porting interface. In return you get host unit tests, a loopback that can inject faults, and a second platform, all without extra work.`,
    },
  ],
  testing: [
    `Run each of these tests and record what you see. The first two check the link when nothing goes wrong. Most of the others break something on purpose.

| Test | Procedure | You should see |
|---|---|---|
| Conformance | Capture one frame of each type with a logic analyser | Bytes identical to the test vectors in your specification |
| Clean throughput | Send 10 000 commands | 10 000 executed, zero retries, zero CRC errors |
| Bit corruption | Inject frames with a flipped bit (from a host tap, or from a build that deliberately computes the wrong CRC) | The CRC-failure counter rises by the number you injected, and no corrupted command executes |
| Frame loss | Break the TX wire briefly while traffic is flowing | Retransmissions are counted, and each command is executed exactly once |
| ACK loss | Break the reverse wire briefly | The duplicates-dropped counter rises, and no command is executed twice |
| Peer reset | Reset node B while traffic is flowing | A reports failure or recovers, as your specification says, within the time you stated, and nothing hangs |
| Garbage | Send random bytes, then a valid frame | The valid frame is received |
| Interoperability | Run against a node that someone else wrote independently | All of the above still pass |

"Exactly once" is a claim, and it needs evidence. Make the test command increment a counter on B, and compare that counter with the number of commands A believes succeeded.`,
    {
      t: 'widget',
      name: 'protocol-debug',
      props: { scenario: 'no-common-ground' },
      caption: 'This is a simulation of a physical-layer fault that looks like a protocol bug.',
    },
  ],
  troubleshooting: [
    {
      symptom: 'Nothing is received at all',
      cause: 'TX and RX are not crossed, there is no common ground, or the two ends are set to different baud rates.',
      fix: 'Look at the wire with a logic analyser before you touch the code, and decode at the baud rate you believe you set.',
    },
    {
      symptom: 'The CRC always fails between the two boards, but passes on each board alone',
      cause:
        'The two implementations differ in their CRC parameters, in which fields the CRC covers, or in byte order.',
      fix: 'Compare both implementations against the test vector in the specification. If the specification was ambiguous, fix it there too.',
    },
    {
      symptom: 'Commands occasionally execute twice',
      cause: `The receiver doesn't remember the last sequence number it executed, or it forgets it on some path, such as after a CRC error.`,
      fix: 'Run the ACK-loss test on the host loopback, and step through what the receiver does when the duplicate arrives.',
    },
    {
      symptom: 'The link locks up after a burst of noise',
      cause:
        'The receiver is waiting for a payload that will never arrive, because noise corrupted the length it is counting toward.',
      fix: 'Add an inter-byte timeout that returns the parser to WAIT_SOF, and reject any length above your maximum as soon as you read it.',
    },
    {
      symptom: 'Many retries on a clean wire',
      cause:
        'Either the timeout is shorter than the real frame time plus processing, or the receive buffer is overflowing while a task is busy.',
      fix: `Recompute the timeout from the baud rate. Also check the driver's overflow indication and its buffer size.`,
    },
  ],
  challenge: `Replace stop-and-wait with a sliding window of at least four frames, and measure the throughput gain at your baud rate.

Then add a third node, and decide how addressing and bus access work. State which of your original tests had to change, and why.`,
  quiz: [
    {
      q: 'The ACK for frame 6 is lost and the sender retransmits frame 6. What must the receiver do?',
      kind: 'arch',
      choices: [
        {
          t: 'Acknowledge it again without executing it',
          ok: true,
          why: `Correct. The sender needs the ACK before it can move on, and executing the command a second time would break exactly-once delivery.`,
        },
        {
          t: 'Ignore it silently because it is a duplicate',
          why: `Think about what the sender sees. With no acknowledgement it keeps retrying, and in the end it reports a failure for a command that actually ran.`,
        },
        {
          t: 'Execute it again and acknowledge',
          why: `That runs the command twice. For "read status" that's harmless. For "advance motor one step" it's wrong.`,
        },
      ],
    },
    {
      q: 'At 115200 baud, 8N1, roughly how long does a 64-byte frame take to transmit?',
      kind: 'concept',
      choices: [
        {
          t: 'About 5.6 ms',
          ok: true,
          why: `Correct. Each byte takes 10 bit times, so 64 bytes × 10 bit times = 640 bits, and 640 / 115200 s ≈ 5.6 ms.`,
        },
        {
          t: 'About 0.56 ms',
          why: `This loses a factor of ten somewhere. Remember that each byte costs a start bit, eight data bits and a stop bit.`,
        },
        {
          t: 'About 4.4 ms',
          why: `This counts only the eight data bits in each byte. It leaves out the start bit and the stop bit.`,
        },
      ],
    },
    {
      q: 'A receiver copies LEN payload bytes into a 32-byte buffer and then verifies the CRC. What is wrong?',
      kind: 'security',
      code: 'memcpy(buf, in + 3, in[2]);\nif (crc_ok(in, n)) handle(buf);',
      choices: [
        {
          t: 'LEN is used before it is checked against the buffer size, so a bad frame overflows the buffer',
          ok: true,
          why: `Correct. The length byte comes from the wire and can be anything up to 255, so you have to bound it before any copy.`,
        },
        {
          t: `The CRC is computed over the input, but it is the copy in \`buf\` that gets handled, so the two can differ`,
          why: `The bytes are the same in either place, so that isn't where the fault is. Look at what the copy trusts before anything has been validated.`,
        },
        {
          t: `memcpy is unsafe in protocol code; a byte-by-byte loop would have stopped at the end of the frame`,
          why: `There's nothing wrong with memcpy once the length has been validated. The function isn't the problem here.`,
        },
      ],
    },
    {
      q: 'Why does a CRC not protect against a deliberate attacker on the wire?',
      kind: 'security',
      choices: [
        {
          t: `It uses no secret, so anyone who alters a frame can compute a matching CRC`,
          ok: true,
          why: `Correct. To keep integrity against an adversary you need a keyed MAC or a signature, something the attacker can't compute.`,
        },
        {
          t: `A 16-bit CRC misses a large share of single-bit errors, and an attacker needs only one`,
          why: `CRCs are very good at catching accidental errors, and they catch every single-bit error. Their weakness against an attacker lies elsewhere.`,
        },
        {
          t: `16 bits is too few to resist guessing; a 32-bit CRC would be secure`,
          why: `Anyone can still compute a longer CRC, so making it wider doesn't add authentication.`,
        },
      ],
    },
    {
      q: 'Why test against an independently written implementation?',
      kind: 'concept',
      choices: [
        {
          t: `Two nodes built from the same code share the same misreading of the specification, so they agree even when both are wrong`,
          ok: true,
          why: `Correct. Interoperability testing finds the ambiguities and assumptions that testing against yourself can't find.`,
        },
        {
          t: `A second implementation doubles the amount of traffic, so rare bit errors show up sooner`,
          why: `How much traffic there is doesn't depend on who wrote the peer. Think about what two separate readings of one document can disagree on.`,
        },
        {
          t: `Passing against an independent node shows the protocol is robust, so fault injection is no longer needed`,
          why: `You still need the fault tests. Interoperability and robustness are separate properties, and passing one tells you nothing about the other.`,
        },
      ],
    },
  ],
  requirements: {
    functional: [
      'FR-1: at least two nodes exchange commands, responses and one type of unsolicited event.',
      'FR-2: every frame carries a sequence number and a CRC that covers the header and the payload.',
      'FR-3: a frame that fails the length check or the CRC check is discarded and counted, and is never acted on.',
      'FR-4: each command is either executed exactly once or reported to the sender as failed after a bounded number of retries.',
      'FR-5: after arbitrary garbage, the receiver resynchronises within one maximum frame time plus the inter-byte timeout.',
      'FR-6: each node exposes its error counters through the protocol.',
      'FR-7: a peer reset is detected or recovered from within a time that you state, and no node hangs.',
    ],
  },
  rubric: [
    {
      criterion: 'Protocol specification',
      points: 20,
      evidence:
        'Your specification document, with the frame layout, the CRC parameters and a test vector, state diagrams, and the timeout arithmetic.',
    },
    {
      criterion: 'Host unit tests',
      points: 15,
      evidence:
        'Your test source and its output, covering encode/decode, the streaming parser fed with garbage, and the duplicate and loss cases.',
    },
    {
      criterion: 'Two-board operation',
      points: 20,
      evidence:
        'A logic-analyser capture (or a byte dump from a serial tap) of one frame of each type, annotated against the specification, plus the counters from both nodes after the 10 000-command run.',
    },
    {
      criterion: 'Robustness',
      points: 20,
      evidence:
        'The counter values before and after each fault test, and your exactly-once evidence from the remote counter.',
    },
    {
      criterion: 'Interoperability',
      points: 10,
      evidence:
        'Your results against an independent implementation, or a written list of the ambiguities in the specification that you found and fixed.',
    },
    {
      criterion: 'Code quality',
      points: 15,
      evidence:
        'Three things: the command line that compiles the link layer on a host with no board headers, with its output; the file and line of every check that bounds a length before it is used; and the body of each ISR, showing that it makes no blocking call.',
    },
  ],
};

export default {
  skills: [],
  lessons: [],
  labs: [lab],
  glossary: [],
  troubleshooting: [],
  refs: [],
} satisfies SectionPart;
