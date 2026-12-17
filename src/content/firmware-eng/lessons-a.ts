// Firmware engineering, part A: buffers, stack, state machines.
import {
  clRingPutGet,
  clRingOffByOne,
  clFrameBounds,
  clStackPaint,
  clRecursion,
  clDebounce,
  clNonBlocking,
  clLineReceiver,
  clTableFsm,
} from './clabs.ts';
import type { Lesson } from '../../core/types.ts';

const C = String.raw;

/* ============================================================== 1. Buffer management */
const buffers: Lesson = {
  id: 'fw-buffers',
  title: 'Buffer management: FIFOs, framing and bounds',
  minutes: 55,
  summary:
    "Why bytes arriving from a UART need a ring buffer, how you build one that an interrupt can share with the main loop, and how you turn a byte stream into messages without trusting what's in it.",
  skills: ['fw-ringbuf', 'fw-framing'],
  blocks: [
    `## Why received bytes need a buffer

Start with how fast the bytes come in. A UART at 115200 baud delivers a new byte roughly every 87 µs, and the hardware has room for one received byte. (Some UARTs have a small hardware FIFO; check the chip's reference manual for its depth.)

So what happens if your code hasn't taken that byte out of the data register before the next one finishes arriving? The UART sets an **overrun** flag, which is its way of saying two bytes wanted the same place, and one of the two bytes is gone.

Your main loop is often away for much longer than one byte time. Suppose it also updates a display, and the update takes 4 ms. During each update about 46 bytes arrive, and the loop misses all of them unless they're stored somewhere.

The standard receive path solves this in two parts:

1. An **interrupt** takes each byte out of the UART the moment it arrives. That takes a few microseconds, so no byte is lost in the hardware.
2. The interrupt can't *process* the byte, because parsing a command inside an interrupt handler would block every other interrupt. So it puts the byte in a queue, and the main loop takes bytes out of the queue when it has time.

That queue is a **ring buffer**, also called a circular buffer or FIFO (first in, first out). It's the most common data structure in firmware, and it's easy to get subtly wrong, which is why we'll build it carefully.`,

    `## How a ring buffer works

A ring buffer is a plain array plus two indices that say where you are in it:

- \`head\`: where the next byte will be **written**.
- \`tail\`: where the next byte will be **read**.

To write, you store the byte at \`head\` and advance \`head\`. To read, you fetch the byte at \`tail\` and advance \`tail\`. When either index reaches the end of the array, it wraps back to 0.

Notice what doesn't happen: the data is never moved. Only the indices move, which is what makes the structure cheap enough to use inside an interrupt.`,
    {
      t: 'ascii',
      text: `index:    0    1    2    3    4    5    6    7
        +----+----+----+----+----+----+----+----+
        | X  | Y  |    |    | d  | e  | f  | g  |
        +----+----+----+----+----+----+----+----+
                    ^         ^
                   head      tail
   Reading order: d e f g X Y      (tail runs to 7, wraps to 0, stops at head)
   Next write goes to index 2. Free slots: 2 and 3, but only ONE may be used (see below).`,
      caption:
        'An 8-slot ring buffer holding six bytes. The data wraps around the end of the array: it starts at index 4 and finishes at index 1.',
    },
    `### How do you tell empty from full?

If \`head == tail\`, no bytes are waiting, so the buffer is **empty**. That part is straightforward.

Now fill all eight slots. Each write advances \`head\`, and after the eighth it has come all the way round and equals \`tail\` again. The same condition would now mean both empty and full, and the code has no way to tell which.

There are three standard ways out:

| Approach | Full when | Cost |
|---|---|---|
| **Keep one slot empty** | \`(head + 1) % size == tail\` | An N-slot array holds N−1 bytes |
| Separate \`count\` variable | \`count == size\` | Both sides write \`count\`: it needs a critical section |
| Free-running indices (never wrapped when stored, only when used as an array index) | \`head - tail == size\` | Size must be a power of two; slightly harder to read |

This course uses the first one. The reason is in the next part.`,
    {
      t: 'check',
      questions: [
        {
          q: 'An 8-slot keep-one-empty buffer holds seven bytes, with `head = 5` and `tail = 6`. Someone deletes the full check, so the producer stores one more byte anyway and advances `head`. What does the consumer see on its next call?',
          kind: 'code',
          choices: [
            {
              t: 'An empty buffer: eight bytes vanish from view',
              ok: true,
              why: `The byte goes into index 5 and \`head\` advances to 6, which equals \`tail\`. The consumer's only test is \`head == tail\`, and to it that means empty, so everything queued becomes invisible.`,
            },
            {
              t: 'Eight bytes, read in order starting at index 6',
              why: `The consumer has no count to read. It compares the two indices, and equal indices are its definition of an empty buffer.`,
            },
            {
              t: 'Seven bytes, as the new byte overwrote index 6',
              why: `The producer writes at the old \`head\`, which is index 5. Index 6 still holds the oldest byte; the trouble lies in what the indices now say.`,
            },
            {
              t: 'One byte, the one that was stored at index 5',
              why: `Nothing tells the consumer that one byte arrived. It decides from \`head\` and \`tail\` alone, and after this write they hold the same value.`,
            },
          ],
        },
      ],
    },

    `### One producer, one consumer

Two pieces of code touch the buffer: the interrupt handler and the main loop. The interrupt can fire between any two machine instructions of the main loop, so the main loop can be halfway through an update when the handler runs.

Normally that means you disable interrupts around every access. The ring buffer avoids it with one rule:

> **Only the producer writes \`head\`. Only the consumer writes \`tail\`.**

The **producer** is the side that puts bytes in (here the interrupt service routine, or ISR). It reads \`tail\` to check for "full" but never changes it. The **consumer** is the side that takes bytes out (the main loop). It reads \`head\` to check for "empty" but never changes it.

Why does that help? The dangerous operation is a read-modify-write: read a variable, compute a new value, write it back, with the other side changing the variable in between. If each index has exactly one writer, there's no read-modify-write that the other side can interrupt halfway.

This is called **single-producer/single-consumer (SPSC)** discipline. It holds on a single-core MCU provided that:

- each index can be read and written in **one machine instruction**. On a 32-bit MCU that's any type up to 32 bits. On an 8-bit AVR a 16-bit index takes *two* instructions and the rule breaks;
- the indices are \`volatile\`, so the compiler re-reads them instead of caching a copy in a register;
- there really is one producer and one consumer. Two tasks calling \`rb_put\` on the same buffer need a lock.

Now look back at the table. A shared \`count\` variable breaks the rule, because both sides would write it. That's why we prefer the one-empty-slot scheme.`,
    {
      t: 'figure',
      caption:
        'The receive path from UART to main loop. The interrupt is the only writer of head and the main loop the only writer of tail; each side only reads the other index.',
      svg: `<svg viewBox="0 0 680 210" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs><marker id="fwrx-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
  <g stroke="currentColor" stroke-width="1.5">
    <rect x="10" y="30" width="110" height="60" rx="6" fill="var(--surface)"/>
    <rect x="165" y="30" width="135" height="60" rx="6" fill="var(--copper-soft)"/>
    <rect x="345" y="30" width="150" height="60" rx="6" fill="var(--surface)"/>
    <rect x="540" y="30" width="130" height="60" rx="6" fill="var(--mask-soft)"/>
    <path d="M120,60 H162" fill="none" marker-end="url(#fwrx-a)"/>
    <path d="M300,60 H342" fill="none" marker-end="url(#fwrx-a)"/>
    <path d="M495,60 H537" fill="none" marker-end="url(#fwrx-a)"/>
  </g>
  <g fill="currentColor" text-anchor="middle">
    <text x="65" y="56" font-weight="bold">UART</text>
    <text x="65" y="77">holds 1 byte</text>
    <text x="232" y="56" font-weight="bold">RX interrupt</text>
    <text x="232" y="77">producer</text>
    <text x="420" y="56" font-weight="bold">ring buffer</text>
    <text x="420" y="77">array + 2 indices</text>
    <text x="605" y="56" font-weight="bold">main loop</text>
    <text x="605" y="77">consumer</text>
    <text x="232" y="118">writes head</text>
    <text x="232" y="138">reads tail</text>
    <text x="420" y="118">head: next write</text>
    <text x="420" y="138">tail: next read</text>
    <text x="605" y="118">writes tail</text>
    <text x="605" y="138">reads head</text>
    <text x="340" y="185">Each index has one writer, so neither side masks interrupts.</text>
  </g>
</svg>`,
    },
    {
      t: 'callout',
      kind: 'hw',
      md: `The whole argument rests on "the interrupt can't run at the same time as the main loop". On a multi-core chip (the original ESP32 has two cores, per the ESP-IDF Kconfig) that's no longer true, and the compiler and CPU may also reorder memory accesses. There, use the RTOS's queue or stream-buffer primitives instead of a hand-rolled ring buffer, unless you know both ends are pinned to the same core.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'You want the main loop to display how many bytes are waiting. Which change keeps the lock-free single-producer/single-consumer argument intact on a single-core 32-bit MCU?',
          kind: 'concept',
          choices: [
            {
              t: 'Compute `(head - tail) & mask` in the main loop when needed',
              ok: true,
              why: `The count is computed from two reads and stored nowhere shared. Each index still has one writer, so if the ISR interrupts the calculation, the worst result is a count one byte out of date.`,
            },
            {
              t: 'Add a `count` that the ISR increments and the main loop decrements',
              why: `Both contexts would then write one variable. A decrement is a read-modify-write, and the ISR can increment between the read and the write, so one of the two updates is lost.`,
            },
            {
              t: 'Let the ISR also advance `tail` whenever the buffer is full',
              why: `That is the overwrite-oldest policy. It gives \`tail\` a second writer, and once an index has two writers the rule no longer protects it without a critical section.`,
            },
            {
              t: 'Drop `volatile` from both indices to save the extra loads',
              why: `Without \`volatile\` the compiler may keep a copy of the other side's index in a register and never see it change, so the consumer can miss new bytes indefinitely.`,
            },
          ],
        },
      ],
    },

    `## Worked example: the ring buffer in this course's example code

The file \`examples/firmware-eng/src/ringbuf.c\` is a complete implementation, and \`tests/test_ringbuf.c\` exercises it on the host. Let's read its two central functions, \`rb_put\` for the producer and \`rb_get\` for the consumer:`,
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption: 'examples/firmware-eng/src/ringbuf.c (excerpt). Built and run by `make test`.',
      code: C`bool rb_put(ringbuf_t *rb, uint8_t byte)
{
    uint16_t head = rb->head;
    uint16_t next = (uint16_t)((head + 1u) & rb->mask);
    if (next == rb->tail) {          /* advancing would make head == tail, which means "empty" */
        rb->dropped++;
        return false;                /* overflow policy: drop the newest byte, keep the old ones */
    }
    rb->buf[head] = byte;            /* store first ...                                   */
    rb->head = next;                 /* ... publish second: the consumer never sees a slot
                                        that has not been written yet                     */
    return true;
}

bool rb_get(ringbuf_t *rb, uint8_t *byte)
{
    uint16_t tail = rb->tail;
    if (tail == rb->head) return false;          /* empty */
    *byte = rb->buf[tail];
    rb->tail = (uint16_t)((tail + 1u) & rb->mask);
    return true;
}`,
      explain: [
        {
          lines: '3',
          md: 'This reads the volatile `head` once, into a local. The CPU loads it from RAM a single time, and everything after that works on a register copy.',
        },
        {
          lines: '4',
          md: "`& rb->mask` is the wrap. With a power-of-two size, `mask = size - 1` and the AND is a single instruction. You could write `% size` instead, but that's a division. A Cortex-M0+ has no divide instruction, so the division becomes a library call of dozens of cycles, and here it would run inside an interrupt.",
        },
        {
          lines: '5-8',
          md: "This is the full check. It compares the *wrapped next* index with `tail`. If they match, the buffer refuses the byte and counts it. The counting matters: if you can't see a drop, you can't find the bug that caused it.",
        },
        {
          lines: '9-10',
          md: "The order of these two lines matters. The store to `buf[head]` happens before the store to `rb->head`. The consumer only learns about the byte through `head`, so it can never read a slot that hasn't been filled yet.",
        },
        {
          lines: '17-18',
          md: "This is the empty check: one read of `tail` (the consumer's own index) and one read of `head`. What if the ISR adds a byte one instruction later? Nothing goes wrong. The consumer sees that byte on its next call.",
        },
      ],
    },

    `### What to do when the buffer is full: a design decision

\`rb_put\` above refuses a byte when the buffer is full. That's one choice among several, and it's yours to make. When the buffer is full and another byte arrives, something has to give. Here are the options:

| Policy | Effect | Use when |
|---|---|---|
| **Drop newest** (refuse the put) | Old data intact, the stream has a gap at the end | Commands and protocols: a frame's start stays valid; safe for SPSC |
| **Overwrite oldest** | Always holds the most recent N bytes | Logs and sensor history, where fresh data matters most. The producer must then move \`tail\`, which breaks the one-writer rule: it needs a critical section |
| **Flow control** | Tell the sender to pause (RTS/CTS, XON/XOFF, or a protocol-level ACK) | You control both ends and cannot afford loss |

Whichever you choose, **count the drops** and make the count visible, for example through a status command or a log line. And work out the buffer size from numbers instead of guessing it.`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Sizing the buffer',
      md: `The rule is: buffer size ≥ (longest time the consumer can be away) × (byte rate).

Let's work it through for 115200 baud with 8N1 framing. One byte is 10 bits on the wire, so the rate is 11520 bytes/s. If the main loop's worst-case pass is 4 ms, then 0.004 × 11520 ≈ 46 bytes can arrive while it's away.

Now round **up** to the next power of two that leaves margin. That's 64, which holds 63 because one slot stays empty.

If you don't know your worst-case loop time, measure it: toggle a GPIO at the top of the loop and look at the longest gap on a logic analyser.`,
    },
    {
      t: 'worked',
      title: 'Sizing the receive buffer for a 57600-baud link',
      problem: `A sensor hub sends you data at 57600 baud, 8N1, with no gaps between bytes. Your main loop is normally fast, but now and then it spends up to **15 ms** redrawing a display. Using the keep-one-slot-empty scheme and a power-of-two size, choose the smallest ring buffer that cannot overflow, then decide how you will confirm the choice on the bench.`,
      steps: [
        {
          ask: 'How many bytes arrive per second?',
          md: `With 8N1 framing each byte is 10 bits on the wire (a start bit, 8 data bits and a stop bit). 57600 / 10 = **5760 bytes/s**.`,
        },
        {
          ask: 'How many bytes can pile up while the loop is away?',
          md: `5760 bytes/s × 0.015 s = **86.4 bytes**. A part of a byte still needs a whole slot, so plan for 87.`,
        },
        {
          ask: 'Which power of two is the smallest that holds 87 bytes?',
          md: `An N-slot buffer holds N − 1. A 64-slot buffer holds 63, which is too few. A **128-slot** buffer holds 127, which is 127 / 86.4 ≈ 1.47 times the worst case. It costs 128 bytes of RAM.`,
        },
        {
          ask: 'How do you check the 15 ms figure and the result on real hardware?',
          md: `Toggle a spare GPIO at the top of the loop and measure the longest gap with a logic analyser. If it is longer than 15 ms, redo step 2 with the measured value. Then stream data at full rate for a long run that includes many display redraws, and read the drop counter through a status command. It should still be zero.`,
        },
      ],
      takeaway: `Bytes per second times the longest absence gives the backlog; round up to a power of two that holds it with one slot spare. A measured loop time and a drop counter that stays at zero are what make the size trustworthy.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: driving a UART from a bench adapter',
      md: `A stress test like the one above usually means connecting a USB-to-serial adapter to the board. Before you connect it, check that the adapter's logic level matches the target's I/O voltage: a 5 V adapter driving a 3.3 V pin can exceed that pin's absolute maximum rating, so look the rating up in the datasheet. Connect ground first, cross the adapter's TX to the board's RX, and leave the adapter's power pin unconnected if the board has its own supply, so that two supplies never fight over one rail.`,
    },

    {
      t: 'predict',
      q: 'A ring buffer is declared with `RB_SIZE 8` and uses the keep-one-slot-empty scheme. The buffer is empty with `head = tail = 6`. The ISR then stores 5 bytes before the main loop reads anything. What are `head` and the number of bytes waiting?',
      choices: [
        {
          t: 'head = 3, 5 bytes waiting',
          ok: true,
          why: 'Five writes take head from 6 to 6 + 5 = 11, and 11 & 7 = 3. For the count you wrap the subtraction as well: (head − tail) & mask = (3 − 6) & 7 = 5. The data sits in indices 6, 7, 0, 1, 2.',
        },
        {
          t: 'head = 11, 5 bytes waiting',
          why: "An index of 11 would be outside an 8-element array. Every index is wrapped as it's advanced, so it can never go above 7.",
        },
        {
          t: 'head = 3, −3 bytes waiting',
          why: "Plain subtraction gives a negative number whenever head has wrapped and tail hasn't. A count can't be negative, so the subtraction has to be wrapped too.",
        },
        {
          t: 'head = 7, 2 bytes waiting: the rest were dropped at the end of the array',
          why: "The end of the array isn't a limit. The index wraps to 0 and writing carries on. The only thing that stops it is catching up with tail.",
        },
      ],
      reveal:
        'Two things to take from this: indices wrap, and counts are computed with a wrapped subtraction. Hold on to both, because the two bugs in the second exercise below are exactly the two wrong answers here.',
    },

    { t: 'widget', name: 'c-lab', props: clRingPutGet },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'The full check that forgets to wrap',
      md: `The mistake is writing \`if (head + 1 == tail)\` where you needed \`if (((head + 1) & mask) == tail)\`.

It's hard to catch because it works in every test where the buffer fills while \`head\` isn't at the last index. And when it does fail, you lose far more than one byte: \`head\` wraps onto \`tail\`, the buffer now *looks empty*, and everything that was queued disappears.

Debug one yourself:`,
    },
    { t: 'widget', name: 'c-lab', props: clRingOffByOne },

    `## From bytes to messages: framing

You can now get bytes safely from the interrupt to the main loop. The next problem is what those bytes mean. A UART delivers a stream of bytes with no boundaries in it, so the receiver has to decide where one message ends and the next begins. Marking those boundaries is called **framing**, and there are two families of answer:

| | Delimiter framing | Length-prefixed framing |
|---|---|---|
| Idea | A special byte ends each message (\`'\\n'\` for text) | A header says how many bytes follow |
| Good for | Human-readable commands, logs | Binary data, where any byte value may appear |
| Problem | The delimiter cannot appear in the data, unless you add **escaping** (byte stuffing) | A corrupted or malicious length field desynchronises the receiver or overflows its buffer |
| Resync after an error | Easy: wait for the next delimiter | Hard: needs a start marker, a checksum and a timeout |

Real binary protocols usually combine the two: a start-of-frame marker, a length, the payload and a CRC (a checksum that detects corruption). The 2026 eCTF reference design, for instance, uses a packet header made of a magic byte \`%\`, a 1-byte command and a 16-bit length (see that year's \`host_messaging.h\`).

You can explore a frame of that shape here. Corrupt a bit and see whether the check catches it. Then take the challenge: make a receiver that trusts LEN write past its buffer.`,
    {
      t: 'widget',
      name: 'packet-explorer',
      props: { challenge: 'find-length-bug' },
      caption: 'A frame shown byte by byte, with the receiver state machine that consumes it.',
    },

    `### Keeping every access inside the buffer

The challenge above shows what goes wrong when a receiver believes a length field. It helps to know that every buffer bug in firmware is one of two mistakes:

1. writing or reading at an index that was never compared with the buffer's size, or
2. comparing it, but with the wrong operator or after arithmetic that wrapped.

These rules prevent both:

- **A length that came from outside is data, not a fact.** Before you use it, check it against the destination capacity *and* against the number of bytes you actually received.
- **Validate, then commit.** Do every check before the first write to any state that outlives the function. That way a rejected message leaves nothing half-changed.
- **Sizes come from \`sizeof\`, not from a second copy of the number.** \`char buf[24]\` and a separate \`#define LEN 24\` will drift apart as the code changes. \`sizeof buf\` can't.
- **Leave room for the terminator.** A C string of N characters needs N+1 bytes.
- **Test the boundaries**: exactly the maximum, one more than the maximum, and zero.`,
    { t: 'widget', name: 'c-lab', props: clFrameBounds },
    {
      t: 'check',
      questions: [
        {
          q: 'A configuration frame passes its length check, so the parser copies the payload into the live settings struct. Then the CRC check fails. Which rule did the design break?',
          kind: 'security',
          choices: [
            {
              t: 'Validate, then commit',
              ok: true,
              why: `Every check, the CRC included, should pass before the first write to state that outlives the function. Here a rejected frame has already changed the live settings.`,
            },
            {
              t: 'Sizes come from `sizeof`',
              why: `The length check passed and the copy stayed inside the struct, so the size was not at fault. Look at when the copy happened compared with the checks.`,
            },
            {
              t: 'Leave room for the terminator',
              why: `A binary settings struct is not a C string, and nothing overflowed. The damage comes from what the frame changed before it was rejected.`,
            },
            {
              t: 'Test the boundaries',
              why: `Boundary tests are worth having, but no choice of test length changes what this parser does. The fault is the order of its own operations.`,
            },
          ],
        },
        {
          q: 'A handler copies a received payload into `uint8_t buf[32]`. Which set of payload lengths makes the most useful boundary tests?',
          kind: 'code',
          choices: [
            {
              t: '0, 32 and 33',
              ok: true,
              why: `Zero is the empty case, 32 is exactly the largest length that must be accepted, and 33 is the first one that must be refused. A wrong comparison operator shows up in one of these.`,
            },
            {
              t: '1, 16 and 31',
              why: `All three lie comfortably inside the buffer, so a check written with the wrong operator still passes every one of them.`,
            },
            {
              t: '32, 64 and 255',
              why: `These test the maximum and two values well past it, but nothing at the empty end and nothing at the first length that must be refused.`,
            },
            {
              t: '31 and 32',
              why: `Both of these must be accepted, so neither tests whether the handler refuses anything at all.`,
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: 'Checking a length-prefixed frame before you use it',
      problem: `A receiver accepts frames made of a start byte, a 1-byte command, a 16-bit length LEN, LEN payload bytes and a 16-bit CRC. The payload goes into \`static uint8_t payload[256]\`. Three frames arrive:

- frame A decodes to LEN = 320;
- frame B has LEN = 200, but the link goes quiet after 120 payload bytes;
- frame C has LEN = 200, all 200 bytes and the CRC arrive, and the CRC does not match.

Decide what the receiver does with each, in an order that never writes past the buffer and never acts on a bad frame.`,
      steps: [
        {
          ask: 'What is the first check once LEN is known, before any payload byte is stored?',
          md: `Compare LEN with \`sizeof payload\`, which is 256. Frame A says 320, and 320 > 256, so the receiver rejects it and goes back to waiting for a start byte. None of its payload is stored.`,
        },
        {
          ask: 'Frame B passes that check. Why is it still not complete?',
          md: `LEN is only a claim. 120 of the 200 bytes arrived, so the parser has to count what it actually received. It keeps waiting, and a receive timeout discards the partial frame so that the next start byte is recognised.`,
        },
        {
          ask: 'Frame C arrived in full. What decides whether it may change anything?',
          md: `The CRC, computed over the received bytes and compared with the one in the frame. They differ, so the frame is rejected. Nothing outside the parser has been touched yet, so rejecting it leaves the device exactly as it was.`,
        },
        {
          md: `Only a frame that passes every check is handed to the command handler. Count each kind of rejection (too long, timed out, bad CRC) separately. The counts tell you whether you are looking at a noisy cable, a slow sender or someone probing the parser.`,
        },
      ],
      takeaway: `Check LEN against the destination before storing, count the bytes you really received, verify the CRC, and only then commit. A frame that fails any step leaves no trace except a counter.`,
    },

    `### Should you copy the data or pass a pointer?

Each time a byte moves from one buffer to another, it costs CPU time. More importantly, it costs RAM for the second buffer. So you have a choice of two designs.

- A **copying** design looks like this: ISR → ring buffer → line buffer → command struct. Ownership is simple. Each stage owns its own memory and nobody else can change it underneath.
- A **zero-copy** design has the driver receive straight into a frame buffer (often by DMA) and pass a *pointer and length* up the stack. No bytes move, but now you have to answer two questions: who owns the buffer, and when may the driver reuse it?

Which one should you pick? For command-rate data (a few lines per second), copy. The clarity is worth more than the cost.

For bulk data (audio, camera frames, flash images) the copies dominate, and zero-copy with a pool of fixed-size buffers is worth its complexity. Be aware of the bug it invites, a use-after-free: the parser still holds a pointer into a buffer that the driver has already started refilling.`,

    {
      t: 'exercise',
      prompt: `A GPS module sends NMEA sentences at 9600 baud, 8N1. Each sentence is at most 82 bytes and the module sends a burst of 6 sentences once per second with no gaps inside the burst. Your main loop can be busy for up to **120 ms** writing to an SD card. Using keep-one-slot-empty and power-of-two sizes, what is the smallest ring buffer size (in bytes) that cannot overflow?`,
      hints: [
        'Start with the byte rate. 9600 baud with 10 bits per byte is how many bytes per second?',
        'Now multiply by the time the loop is away: 960 bytes/s × 0.120 s = about 115 bytes can arrive in that time. (The burst is 492 bytes, so it easily lasts that long.)',
        'You need capacity for 116 bytes (round up). A buffer of size N holds N−1. Which power of two satisfies N−1 ≥ 116?',
      ],
      answer: { type: 'number', value: 128, tol: 0 },
      solution: `Work out how many bytes can pile up: 960 bytes/s × 0.12 s = 115.2, so up to 116 bytes can be waiting.

A 128-byte buffer holds 127, which is enough. A 64-byte buffer holds 63, so it would drop about half of what arrives during an SD write.

You might have expected the burst length (492 bytes) to set the size. It doesn't, because the consumer keeps draining the buffer during the burst. Only the longest *absence* of the consumer sets the size.`,
    },

    {
      t: 'exercise',
      prompt: `**Design exercise: choose, and say what breaks otherwise.** For each of the three systems below pick (a) the full/empty scheme (one empty slot, shared \`count\`, or free-running indices), (b) the overflow policy (drop newest, overwrite oldest, flow control) and (c) whether you write the buffer yourself or use an RTOS primitive. Give one sentence of justification per choice, naming what would go wrong with the alternative you rejected.

1. A bare-metal Cortex-M0+ command console: bytes arrive in a UART RX interrupt and are parsed in the main loop.
2. A crash-log "black box": the last 2 KiB of debug text must be available after a fault; older text is worthless. Log calls come from the main loop only, and the buffer is read only by the fault handler after everything else has stopped.
3. A dual-core ESP32: a UART driver task on one core receives sensor frames that a processing task on the other core consumes.`,
      hints: [
        'For each system, start by writing down who writes and who reads. Can they run at the same instant, or can one only interrupt the other?',
        'Then ask what the data is worth. Which byte can you afford to lose, the oldest or the newest? A command line and a crash log give opposite answers.',
        'Check each candidate against the one-writer-per-index rule. Which policy needs the producer to move `tail`? In which of the three systems is that harmless, and in which does the rule not protect you at all?',
      ],
      solution: `Here's one defensible set of answers. Yours may differ, and that's fine if the justification holds.

1. **Console:** one empty slot, drop newest, hand-written SPSC.

   The ISR writes only \`head\` and the main loop only \`tail\`, so you don't need to mask interrupts. A shared \`count\` would be written by both sides, so it would need a critical section in the main loop, and that lengthens interrupt latency for no benefit.

   Dropping the newest bytes keeps the start of a line intact, and the parser rejects the damaged line. Overwriting the oldest would destroy the beginning of the command that's being assembled. Count the drops.

2. **Black box:** overwrite oldest.

   Only the newest text matters, and that's exactly what drop-newest would throw away. The producer then has to advance \`tail\` as well as \`head\`, which breaks the one-writer rule. Here that doesn't matter: there's a single writer context, and the reader runs only after the writer has stopped.

   A plain write index plus a "wrapped" flag is enough. You don't need a lock-free argument because there's no concurrency.

3. **Dual core:** use the RTOS queue or stream buffer, with flow control or a counted drop policy at the protocol level. (FreeRTOS stream buffers are designed for one writer and one reader, and the ESP-IDF port's primitives are safe across cores.)

   The hand-written SPSC argument rests on "the producer can only *interrupt* the consumer". That's false when the two run simultaneously on two cores. There the compiler and CPU may also reorder the store to the slot and the store to \`head\`, unless you add memory barriers or atomics.

   A blocking receive also lets the consumer task sleep instead of polling.

The pattern to keep: the data structure follows from **who runs concurrently with whom** and **which data is expendable**. Habit shouldn't decide it.`,
    },

    `## A harder case: receiving a firmware update while flash erases

Here's a design problem that pulls the lesson together. A device receives firmware updates over UART as length-prefixed frames of up to 1024 bytes, and writes each one to flash. A flash page erase blocks for tens of milliseconds (check the flash timing table in the chip's datasheet).

Design the receive path. Where is the ring buffer? How big is it? What's the overflow policy? And how does the sender learn that a frame was lost? Write your answer in the notebook before reading on.

One sound design has three parts:

- an RX interrupt feeding a ring buffer sized for the erase time;
- a frame parser in the main loop that validates length and CRC before it touches flash;
- a **stop-and-wait protocol**, in which the sender transmits one frame and waits for an ACK before sending the next.

The third part is what makes it work, because the device is never asked to receive while it erases. With flow control at the protocol level, the buffer size depends on one frame and no longer on timing.

The 2025 eCTF flasher works this way in spirit: it sends 16-byte blocks through the bootloader and waits between them (see that year's \`flash.py\`).`,
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: building an update path',
      md: `A frame written to flash before its length and CRC are checked can leave a half-written image, and a device that loses its only working image may not boot again. Develop the update path on a development board that you can always reflash with a debug probe. Keep the previous, known-good image until the new one has arrived in full and been verified. Before you trust the path on a device in the field, test what happens when you pull the cable halfway through a transfer.`,
    },
    {
      t: 'refs',
      items: [
        {
          title: 'SEI CERT C: ARR30-C. Do not form or use out-of-bounds pointers or array subscripts',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/ARR30-C.+Do+not+form+or+use+out-of-bounds+pointers+or+array+subscripts',
        },
        {
          title: 'FreeRTOS: stream buffers (an SPSC byte queue provided by the kernel)',
          url: 'https://www.freertos.org/Documentation/02-Kernel/02-Kernel-features/04-Stream-and-message-buffers/02-Stream-buffer-example',
        },
        {
          title: 'MITRE eCTF 2026 insecure example: host_messaging.h',
          url: 'https://github.com/ectfmitre/2026-ectf-insecure-example/blob/release/firmware/inc/host_messaging.h',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'Why does the keep-one-slot-empty ring buffer need no interrupt disabling when an ISR produces and the main loop consumes, on a single-core 32-bit MCU?',
      kind: 'concept',
      choices: [
        {
          t: 'Each index has exactly one writer, and reading or writing it is a single instruction',
          ok: true,
          why: "With one writer per variable, there's no read-modify-write sequence that the other side can corrupt. And because each access is a single instruction, a half-updated value is never visible.",
        },
        {
          t: 'Because the indices are declared `volatile`, which makes each read-modify-write of them atomic',
          why: '`volatile` only forces the compiler to perform each access. It does nothing to stop an interrupt arriving between a read and the write that follows it.',
        },
        {
          t: 'Because the CPU automatically holds interrupts off while main-loop code is touching the buffer',
          why: "It doesn't. An enabled interrupt can pre-empt the main loop between any two instructions, and that's the whole reason the question comes up.",
        },
        {
          t: 'Because the array is `static`, so only one context can reach it at a time',
          why: "Storage class decides where the array lives and who can name it. It doesn't decide whether two contexts can safely update shared indices.",
        },
      ],
    },
    {
      q: 'A 32-slot keep-one-empty buffer has `head = 2`, `tail = 30`. How many bytes are waiting?',
      kind: 'code',
      choices: [
        {
          t: '4',
          ok: true,
          why: 'Wrap the subtraction: (2 − 30) & 31 = (−28) & 31 = 4. You can check it by listing the occupied indices: 30, 31, 0 and 1.',
        },
        {
          t: '28',
          why: "That's tail − head, which gives you the slots that are *not* occupied (less the reserved one). The count of waiting bytes goes the other way round.",
        },
        {
          t: '−28',
          why: "The raw difference is negative because head has wrapped. A count can't be negative, so it has to be reduced modulo the size.",
        },
        {
          t: '32',
          why: 'A keep-one-empty buffer can never report more than size − 1, and here the indices are only four apart.',
        },
      ],
    },
    {
      q: 'Your command parser uses drop-newest overflow. A burst overflows the buffer in the middle of a line. What must the *line parser* do to stay correct?',
      kind: 'arch',
      choices: [
        {
          t: 'Reject the damaged line like any malformed one and carry on from the next newline',
          ok: true,
          why: 'A gap inside a delimiter-framed stream damages at most the lines it touches. The next delimiter puts the receiver back in step, as long as damaged lines are rejected and never executed.',
        },
        {
          t: 'Reset the microcontroller, since every byte after the gap is now out of step',
          why: "A reset throws away all state for a condition you can recover from. Delimiter framing exists so that one damaged message doesn't poison the ones after it.",
        },
        {
          t: 'Execute what arrived of the line, because part of a command is better than losing it entirely',
          why: "A truncated command is a different command. `PIN 49` isn't a weaker form of `PIN 4921`, and `ERASE 1` isn't a safe fraction of `ERASE 10`.",
        },
        {
          t: 'Switch the buffer to overwrite-oldest for the rest of the burst so that nothing is lost',
          why: 'Overwrite-oldest still loses bytes. They are older bytes, and losing them destroys the start of the line that was being assembled.',
        },
      ],
    },
    {
      q: 'What is wrong with this receive handler?',
      kind: 'security',
      code: C`#define BUF 32
static uint8_t payload[BUF];

void on_frame(const uint8_t *in, uint8_t n)   /* n bytes received */
{
    uint8_t len = in[0];
    if (len <= n) memcpy(payload, &in[1], len);
}`,
      choices: [
        {
          t: '`len` is never compared with `BUF`, so a long frame overflows `payload`',
          ok: true,
          why: "Every copy has two bounds: the size of the source and the size of the destination. This code only checked the source, and loosely at that, because the length byte itself shouldn't count towards `n`.",
        },
        {
          t: '`memcpy` must not be used on received data; a byte-by-byte loop is required',
          why: "`memcpy` is fine and usually optimal. The problem is the size it's given, and a loop given the same size would do the same damage.",
        },
        {
          t: '`len` should be an `int`, so that a negative length from the wire can be detected and rejected',
          why: 'A byte from the wire is 0 to 255, so widening the type adds no check. Think about which sizes the copy has to respect.',
        },
        {
          t: 'Nothing: comparing `len` with `n` already guarantees the copy stays in bounds',
          why: "That comparison guarantees the copy doesn't read past what was received. It says nothing about where the bytes are written to.",
        },
      ],
    },
    {
      q: 'When is zero-copy reception worth its complexity?',
      kind: 'arch',
      choices: [
        {
          t: 'For bulk data such as images or audio, where the copies dominate CPU time and RAM',
          ok: true,
          why: 'The cost of copying grows with the volume of data. The risk of ownership bugs grows with the complexity of the design. For large, fast streams the copying cost is the bigger of the two.',
        },
        {
          t: 'Always: every copy between buffers is wasted work, so a good design has none',
          why: 'For low-rate command traffic, a copy costs microseconds and buys you simple ownership. Removing it adds lifetime rules that can go wrong, for no gain you could measure.',
        },
        {
          t: 'Never on a microcontroller, because handing out pointers into driver buffers cannot be made safe',
          why: 'Receiving by DMA into a frame buffer and handing it on by pointer is a standard MCU technique. It needs clear ownership rules, and with those it is safe to use.',
        },
        {
          t: 'Only for text protocols, because binary data has to be copied to be parsed',
          why: 'What the data means has no bearing on the trade-off. Its volume and rate are what matter.',
        },
      ],
    },
    {
      q: 'A ring buffer index is declared `uint16_t` on an **8-bit** AVR. Why is the lock-free SPSC argument no longer valid?',
      kind: 'concept',
      choices: [
        {
          t: 'A 16-bit read takes two instructions there, so an interrupt between them yields a torn, half-updated value',
          ok: true,
          why: 'The scheme only works if each index can be accessed atomically, in a single instruction. Here it can\'t. If the index changes from 0x00FF to 0x0100 between the two byte reads, the reader can end up with 0x0000 or 0x01FF, a value the index never held. That is a "torn" read.',
        },
        {
          t: 'An AVR has no way to mask interrupts, so the producer can never be held off',
          why: 'An AVR can mask interrupts, and in any case the scheme was supposed to work *without* masking. Think about what an interrupt can do partway through an access to one index.',
        },
        {
          t: '`uint16_t` does not exist on 8-bit CPUs, so the index silently becomes 8 bits wide and wraps at 256',
          why: 'The type exists and keeps its full 16 bits. Consider how an 8-bit CPU has to carry out an operation on it.',
        },
      ],
    },
  ],
};

/* ============================================================== 2. Stack usage */
const stack: Lesson = {
  id: 'fw-stack',
  title: 'Stack usage: budgeting the memory you cannot see',
  minutes: 50,
  summary:
    'What uses up stack, how you measure and bound it with -fstack-usage and stack painting, and what an overflow looks like on a chip with no memory protection.',
  skills: ['fw-stack-budget'],
  blocks: [
    `## Why stack use has to be budgeted

The stack is a region of RAM with a fixed size, and every function call and every interrupt uses some of it. You never declare it or index into it yourself, which is why it's easy to forget that it can run out.

A **stack overflow** is the stack growing into memory that belongs to something else. On a PC the operating system places an unmapped guard page below the stack, so an overflow produces a segmentation fault and you find out straight away.

A small microcontroller has no operating system and, unless you set one up, no guard. The stack pointer keeps going down into \`.bss\`, \`.data\` or the heap, and function calls overwrite your variables with return addresses.

Stack overflow is a very common cause of one particular kind of fault. A device works for days, then one configuration value silently changes, or the device resets. The code that owns the corrupted variable is correct, and no test reproduces the fault.

How small can a stack be? The 2026 eCTF reference design for the MSPM0L2228 has 32 KB of SRAM in total, and its linker script reserves a stack of **256 bytes** (per docs/FACTS and that design's \`firmware.ld\`). One careless \`char buf[512]\` as a local variable is twice the entire stack.`,

    `## What uses stack

To budget the stack you need to know what goes onto it. Every function call pushes a **stack frame**, which is that call's private block of stack. It contains:

| Item | Typical size on Cortex-M | Notes |
|---|---|---|
| Return address (LR) and saved registers | 4 to 36 bytes | Only the callee-saved registers the function actually uses |
| Local variables | whatever you declared | Arrays and structs are the big ones |
| Temporaries and outgoing arguments beyond the first four | a few words | Compiler-dependent |
| Alignment padding | 0 to 4 bytes | The ABI keeps SP 8-byte aligned at calls |

Function calls aren't the only users. Two more things add to the total:

- **Interrupts use the stack of whatever was running.** On Cortex-M, exception entry pushes 8 words (32 bytes) automatically. It pushes more with the FPU's state (on an M4F with lazy stacking; check the Arm documentation for the exact frame). Then the handler's own frame follows. With nested interrupts, each level adds another.
- Under an **RTOS, every task has its own stack**, sized when the task is created. Bare-metal firmware has one stack. An RTOS has one per task plus (on Cortex-M) the main stack used by interrupts.

Put those together and you get the worst case you have to budget for: *deepest call chain of the thread* + *deepest chain of every interrupt that can nest on top of it*.`,
    {
      t: 'widget',
      name: 'stack-heap',
      props: { program: 'recursion' },
      caption:
        'Step the recursion until the stack pointer leaves the stack region. Notice that nothing stops it when it does.',
    },
    {
      t: 'check',
      questions: [
        {
          q: 'On a bare-metal Cortex-M0+, the main loop is 200 bytes deep when a UART interrupt arrives. The handler has a 40-byte frame. How deep is the stack while the handler runs?',
          kind: 'arch',
          choices: [
            {
              t: '272 bytes',
              ok: true,
              why: `Exception entry pushes 32 bytes onto the stack that was in use, and the handler's frame follows: 200 + 32 + 40 = 272.`,
            },
            {
              t: '240 bytes',
              why: `That adds the handler's frame but leaves out the 8 words the hardware pushes automatically on exception entry.`,
            },
            {
              t: '200 bytes',
              why: `Bare-metal firmware has one stack, and the interrupt runs on top of whatever was using it. Its bytes add to the main loop's.`,
            },
            {
              t: '232 bytes',
              why: `That counts the automatic exception frame but not the handler's own locals and saved registers.`,
            },
          ],
        },
      ],
    },

    `## Measuring before you run: static analysis with -fstack-usage

You don't have to guess frame sizes, because GCC can tell you the frame size of every function. Compile with \`-fstack-usage\` and it writes a \`.su\` file next to each object file.

The example \`examples/firmware-eng/bugs/stack_hog.c\` contains four functions that use the stack in different ways. \`make su\` in that directory runs:

\`\`\`
gcc -std=c11 -Wall -Wextra -O1 -fstack-usage -c bugs/stack_hog.c -o build/stack_hog.o
\`\`\`

and this is the real \`.su\` output from GCC 13.3 on x86-64 in this repository's environment:

\`\`\`
bugs/stack_hog.c:7:10:checksum	8	static
bugs/stack_hog.c:15:10:format_report	544	static
bugs/stack_hog.c:23:10:depth_sum	48	static
bugs/stack_hog.c:31:10:echo_copy	48	dynamic
bugs/stack_hog.c:38:5:main	32	static
\`\`\`

Here's how to read it. Each line is \`file:line:column:function\`, then the frame size in bytes, then a qualifier. The qualifier tells you how far to trust the number:

- **static**: the frame size is fixed at compile time.
- **dynamic**: the function adjusts the stack at run time (a variable-length array or \`alloca\`). The number shown is only the fixed part. The true size depends on data.
- **dynamic,bounded**: dynamic, but the compiler knows an upper bound and reports it.`,
    {
      t: 'callout',
      kind: 'note',
      md: `These numbers are for an x86-64 host build. Frame sizes on a Cortex-M or RISC-V target differ, because the register widths, calling convention and alignment are different. They're usually smaller.

The *ranking* of functions carries over to the target. The byte counts don't. Always produce the \`.su\` files with the cross-compiler and flags you ship.`,
    },
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption: 'examples/firmware-eng/bugs/stack_hog.c (excerpt): the functions behind the .su listing.',
      code: C`/* A "temporary" buffer on the stack: 512 bytes every time this is called. */
uint32_t format_report(uint32_t value)
{
    char line[512];
    int n = snprintf(line, sizeof line, "value=%lu", (unsigned long)value);
    return checksum((const uint8_t *)line, (uint32_t)n);
}

/* Recursion: the frame is small, but there is one per level and the depth is data-dependent. */
uint32_t depth_sum(uint32_t n)
{
    volatile uint32_t pad[4] = { n, n, n, n };
    if (n == 0) return pad[0];
    return pad[1] + depth_sum(n - 1);
}

/* Variable-length array: the frame size is not known until run time. */
uint32_t echo_copy(const uint8_t *src, uint32_t len)
{
    uint8_t copy[len];
    memcpy(copy, src, len);
    return checksum(copy, len);
}`,
      explain: [
        {
          lines: '4',
          md: 'One subtraction from SP on entry reserves the 512 bytes. The `.su` line says 544, though. The extra is the saved registers, a stack-protector canary slot on this host, and alignment.',
        },
        {
          lines: '10-15',
          md: "Each call costs 48 bytes, which looks harmless. But there's one frame per level, so `depth_sum(100)` uses 100 × 48 = 4800 bytes. The `.su` file can't tell you the depth.",
        },
        {
          lines: '20',
          md: 'This is a VLA (variable-length array). It compiles to `sub sp, len` at run time. If `len` comes from a packet, whoever sent the packet chooses how much stack you use.',
        },
      ],
    },

    `### From frame sizes to a worst case

The \`.su\` file gives you frame sizes, one function at a time. What you need is the worst-case stack depth, and that's the most expensive **path** through the call graph. For this program:

\`\`\`
main (32) → format_report (544) → checksum (8)        = 584 bytes
\`\`\`

That isn't quite the whole figure. You also have to add \`snprintf\`'s own usage, which is in the C library and so doesn't appear in your \`.su\` files. Printf-family functions are notoriously stack-hungry, and the library's documentation or a measurement is the only source for the number.

You don't have to walk the graph by hand. GCC's \`-fcallgraph-info=su\` emits the call graph with sizes, and vendor IDEs include stack analysers.

All of these tools stop at three things: **recursion**, **calls through function pointers**, and **dynamic frames**. For those, either a person supplies the bound or you ban the construct.`,
    {
      t: 'check',
      questions: [
        {
          q: '`main` (24 bytes, static) calls `rx_frame`, which calls `decode`, which calls `log_hex`. Their `.su` lines are below. What can you say about this path?',
          kind: 'code',
          code: `net.c:12:6:rx_frame   64   static
net.c:30:6:decode     120  static
net.c:51:6:log_hex    40   dynamic`,
          lang: 'text',
          choices: [
            {
              t: 'At least 248 bytes, with no upper bound yet',
              ok: true,
              why: `The static frames give 24 + 64 + 120 = 208, and \`log_hex\` adds a fixed 40. Its "dynamic" qualifier means a run-time amount comes on top, so you still need a bound on its argument or a rule against the construct.`,
            },
            {
              t: '248 bytes exactly, the sum of the four frames',
              why: `Summing the column treats every number as complete. One of these frames grows at run time, so the sum is only a floor.`,
            },
            {
              t: '120 bytes, the largest single frame on the path',
              why: `Frames on one call path are all on the stack at the same time, so the depth is their sum.`,
            },
            {
              t: '208 bytes, as dynamic frames live on the heap',
              why: `\`-fstack-usage\` reports stack only. A dynamic frame is stack space adjusted at run time (a VLA or \`alloca\`), so it counts towards the depth.`,
            },
          ],
        },
      ],
    },
    {
      t: 'exercise',
      prompt: `Using the \`.su\` listing above: which function should you fix first if the target's whole stack is 256 bytes? Give the function name.`,
      hints: [
        'Look for the largest number in the size column.',
        'One function on its own needs more than twice the stack you have.',
      ],
      answer: {
        type: 'text',
        accept: ['format_report', 'format_report\\(\\)'],
        nudge: 'Look at which single frame exceeds 256 bytes on its own.',
      },
      solution: `It's \`format_report\`, at 544 bytes. With a 256-byte stack it can't run at all.

You have three ways to fix it:

- Make \`line\` a \`static\` buffer. It then lives in \`.bss\` and costs no stack, but the function is no longer reentrant.
- Shrink \`line\` to what the output actually needs.
- Format and send the pieces without an intermediate buffer.

\`depth_sum\` and \`echo_copy\` are the next problems, because their usage is unbounded.`,
    },

    `## Measuring while you run: high-water marks

Static analysis gives you an upper bound, when it can. A **high-water mark** tells you what actually happened: the deepest the stack has ever been. Think of the tide line left on a beach, which shows how far the water reached even though you weren't watching at the time. You get one in three steps:

1. At start-up, before the stack is deep, fill the unused part of the stack region with a known pattern (\`0xA5A5A5A5\` and \`0xDEADBEEF\` are traditional). This is **stack painting**.
2. Run the system through its worst cases.
3. Scan from the far end of the stack towards the start, counting how many words still hold the pattern. That count is the minimum free stack ever observed.

The comparison with a tide line stops holding in one respect: the mark only covers the cases you actually ran in step 2. A deeper path that never executed leaves no trace.`,
    { t: 'widget', name: 'c-lab', props: clStackPaint },
    `### FreeRTOS does the painting for you

If you're on FreeRTOS you don't have to write this yourself. FreeRTOS fills each task's stack with a fixed byte when the task is created, and this function

\`\`\`c
UBaseType_t uxTaskGetStackHighWaterMark(TaskHandle_t task);   /* NULL = the calling task */
\`\`\`

returns the smallest amount of free stack that task has ever had.

Watch the unit. In the reference FreeRTOS kernel it's **words** (4 bytes on a 32-bit port). ESP-IDF differs: its FreeRTOS takes task stack sizes in **bytes**, and its documentation (the *Minimizing RAM usage* guide, v6.1) states that \`uxTaskGetStackHighWaterMark\` also returns **bytes** there. Check which convention your port uses before you do arithmetic on the number.

FreeRTOS can also check for overflow at each context switch (\`configCHECK_FOR_STACK_OVERFLOW\`, methods 1 and 2) and call a hook function that you provide. It catches most overflows shortly after they happen, but not all of them, and by then memory may already be damaged. Treat the hook as a reason to halt and report. Don't carry on running.`,
    {
      t: 'code',
      lang: 'c',
      status: 'idf-checked',
      caption:
        'Logging stack headroom from a FreeRTOS task. The FreeRTOS calls were compiled against the ESP-IDF v6.1 headers; `read_and_publish` and `log_warn` stand for your own code. Not run on a board.',
      code: C`void sensor_task(void *arg)
{
    (void)arg;
    for (;;) {
        read_and_publish();
        UBaseType_t free_min = uxTaskGetStackHighWaterMark(NULL);
        if (free_min < 64) {                       /* words in the reference kernel, bytes in ESP-IDF */
            log_warn("sensor_task stack low: %u", (unsigned)free_min);
        }
        vTaskDelay(pdMS_TO_TICKS(1000));
    }
}`,
      explain: [
        {
          lines: '6',
          md: "This scans the task's own stack for fill bytes that have survived. The scan is linear, so call it occasionally and keep it out of fast loops.",
        },
      ],
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A bare-metal stack region of 1024 bytes was painted at start-up. After a day of stress tests, the scan finds 600 bytes still holding the pattern. What does that tell you?',
          kind: 'concept',
          choices: [
            {
              t: 'The deepest use so far was 424 bytes',
              ok: true,
              why: `1024 − 600 = 424 bytes were overwritten at some point. That is the deepest the tests reached: a measurement, which is not yet a bound.`,
            },
            {
              t: 'The stack can never need more than 424 bytes',
              why: `The mark only records the paths the tests ran. A deeper call chain, or an interrupt at the deepest point, may never have happened during the run.`,
            },
            {
              t: 'The program used 600 bytes of its stack',
              why: `The scan counts words that still hold the pattern, which is stack that was never touched. The used part is the rest of the region.`,
            },
            {
              t: 'Nothing, as the pattern fades over time',
              why: `SRAM keeps its contents while it is powered, so painted words that survive really were never written.`,
            },
          ],
        },
        {
          q: 'On the reference FreeRTOS kernel with a 32-bit port, `uxTaskGetStackHighWaterMark(NULL)` returns 40. How much stack has that task always had spare?',
          kind: 'code',
          choices: [
            {
              t: '160 bytes',
              ok: true,
              why: `The reference kernel counts in words, and a word is 4 bytes on a 32-bit port, so 40 × 4 = 160 bytes.`,
            },
            {
              t: '40 bytes',
              why: `That reading would be right on ESP-IDF, which documents the value in bytes. The reference kernel uses a different unit.`,
            },
            {
              t: '10 bytes',
              why: `That divides by 4 where it should multiply. A word is bigger than a byte, so the byte figure is the larger number.`,
            },
            {
              t: '40 words used',
              why: `The function reports the smallest amount of free stack the task has had. It says nothing directly about how much was used.`,
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: 'Reading a FreeRTOS high-water mark and resizing the task',
      problem: `A task on the reference FreeRTOS kernel (32-bit port) was created with a stack of 256 words. After a long test run, \`uxTaskGetStackHighWaterMark\` returns 30 for it. Your project rule is at least 25 % spare above the measured use. Is the stack big enough, and if not, what size do you give it? Then say what a reading of 30 would mean on ESP-IDF.`,
      steps: [
        {
          ask: 'How big is the stack, and how much of it is free, in bytes?',
          md: `256 words × 4 = **1024 bytes**. The mark is 30 words × 4 = **120 bytes** free at the deepest point reached.`,
        },
        {
          ask: 'How much did the task use, and what margin does that leave?',
          md: `1024 − 120 = **904 bytes** used. The spare is 120 / 904 ≈ **13 %**, below the 25 % rule.`,
        },
        {
          ask: 'What size meets the rule?',
          md: `904 × 1.25 = **1130 bytes**, which is 282.5 words. Round up to a tidy value such as **288 words** (1152 bytes).`,
        },
        {
          ask: 'If the port were ESP-IDF, what would a reading of 30 mean?',
          md: `ESP-IDF documents the result in bytes, so 30 would mean 30 bytes free, a far more urgent warning. Task stack sizes there are given in bytes as well, so a size you work out has to be written in bytes when you create the task.`,
        },
      ],
      takeaway: `Convert the mark to bytes using your port's unit before doing any arithmetic, then size the stack as measured use plus margin. A misread unit is an error of a factor of four.`,
    },

    {
      t: 'predict',
      q: 'A bare-metal Cortex-M0+ program has its stack at the top of RAM, growing down towards `.bss`. A deep call chain pushes the stack pointer 40 bytes into `.bss`. No MPU, no stack limit register. What happens at that moment?',
      choices: [
        {
          t: 'Nothing visible: the pushes overwrite whatever variables live there',
          ok: true,
          why: 'To the CPU, RAM is RAM. A store below the stack limit you intended is an ordinary, legal write. The variables it lands on now hold return addresses and saved registers, and the functions that own those variables misbehave later.',
        },
        {
          t: 'A HardFault, because the CPU detects that the stack pointer has left the stack region',
          why: 'A plain Cortex-M0+ has no stack-limit check. You only get a fault if the stack pointer leaves RAM altogether, or later on when corrupted data is used as an address.',
        },
        {
          t: 'It cannot happen: the compiler checks total stack depth against the linker script at build time',
          why: "The compiler reserves a frame for each function, and that's all it knows. It doesn't know the run-time call depth, the interrupt nesting, or how much RAM the linker script gave the stack.",
        },
        {
          t: 'The stack pointer wraps round to the top of RAM and overwrites the oldest frames',
          why: "The stack pointer is an ordinary register that's being decremented. Nobody has told it where the region ends, so it has no boundary to wrap at.",
        },
      ],
      reveal: `This is why stack overflows are so hard to diagnose. The fault is silent, and the damage shows up in an unrelated module.

These are the typical symptoms:

- A global that changes "by itself".
- A crash on *return* from a function. Its saved return address was overwritten by someone else's data, or the other way round.
- Behaviour that changes when you add an unrelated variable, because the layout of \`.bss\` moved.
- Failures that only happen when an interrupt arrives at the deepest point of the main code.`,
    },

    `## Defences on real hardware

A silent overflow is the worst kind, so the goal of each defence below is to make the overflow fail loudly, or at least to detect it. Which ones you can use depends on the chip:

| Defence | What it does | Available on |
|---|---|---|
| Put the stack at the **bottom** of RAM, growing towards the start of RAM | An overflow leaves RAM and faults immediately instead of corrupting data | Any chip: it is a linker-script choice |
| MPU guard region below the stack | A write into the guard raises a MemManage fault (on a Cortex-M0+, which has no separate MemManage exception, a HardFault) | Cores with an MPU (the MAX78000's Cortex-M4 and the MSPM0L2228's Cortex-M0+ both report one, per their device headers) |
| Stack limit registers (\`MSPLIM\`/\`PSPLIM\`) | Hardware fault when SP goes below the limit | Armv8-M cores such as the Cortex-M33 (on the Cortex-M23 only with the Security Extension); not the Armv6-M Cortex-M0+ or the Armv7-M Cortex-M4 |
| \`-fstack-protector\` canaries | Detects a *buffer overrun inside a frame* on function return | Compiler feature; this is about overwritten frames, not about total depth |
| Painting + periodic check | Detects after the fact | Anywhere |

Defences catch an overflow. Design rules stop it from happening, by keeping the worst-case number small and knowable:

- No large locals. Buffers above a few tens of bytes are \`static\` or belong to a module-level context struct.
- No recursion and no variable-length arrays, so every frame is \`static\` and the call graph is finite.
- Keep interrupt handlers shallow: set a flag or push a byte, then return.
- Don't call \`printf\` from deep call chains or from interrupts.`,
    {
      t: 'figure',
      caption:
        'The first row of the table above, drawn as two RAM layouts (proportions are illustrative). With the stack above .bss, an overflow silently overwrites variables; with the stack at the bottom of RAM, it runs out of RAM and faults at once.',
      svg: `<svg viewBox="0 0 680 300" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs><marker id="fwstk-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="var(--bad)"/></marker></defs>
  <g stroke="currentColor" stroke-width="1.5">
    <rect x="150" y="40" width="180" height="70" fill="var(--copper-soft)"/>
    <rect x="150" y="110" width="180" height="70" fill="var(--surface)"/>
    <rect x="150" y="180" width="180" height="60" fill="var(--surface)"/>
    <rect x="430" y="40" width="180" height="60" fill="var(--surface)"/>
    <rect x="430" y="100" width="180" height="60" fill="var(--surface)"/>
    <rect x="430" y="160" width="180" height="80" fill="var(--copper-soft)"/>
  </g>
  <rect x="151" y="111" width="178" height="28" fill="var(--bad)" fill-opacity="0.25"/>
  <path d="M345,60 V136" stroke="var(--bad)" stroke-width="2" fill="none" marker-end="url(#fwstk-a)"/>
  <path d="M625,200 V262" stroke="var(--bad)" stroke-width="2" fill="none" marker-end="url(#fwstk-a)"/>
  <g fill="currentColor" text-anchor="middle">
    <text x="240" y="26" font-weight="bold">Stack above .bss</text>
    <text x="520" y="26" font-weight="bold">Stack at the bottom of RAM</text>
    <text x="240" y="72">stack</text>
    <text x="240" y="94">grows down</text>
    <text x="240" y="130">overwritten</text>
    <text x="240" y="166">.bss</text>
    <text x="240" y="215">.data</text>
    <text x="520" y="75">.bss</text>
    <text x="520" y="135">.data</text>
    <text x="520" y="194">stack</text>
    <text x="520" y="216">grows down</text>
    <text x="240" y="272">overflow corrupts data silently</text>
    <text x="520" y="272">overflow leaves RAM: fault</text>
  </g>
  <g fill="currentColor" text-anchor="start">
    <text x="10" y="56">high address</text>
    <text x="10" y="236">low address</text>
  </g>
</svg>`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: changing where the stack lives',
      md: `Moving the stack, shrinking it or adding an MPU guard region are linker-script and start-up changes, and a mistake in any of them can make the firmware fault before \`main\` runs, on every reset. Make one change at a time on a development board. Before you try it, check that your debug probe can still halt the chip and reflash it, and keep the last good image to hand. When the new layout does catch an overflow, have the fault handler put the outputs in their safe state before it reports or resets, so that a motor or heater is not left running while the device restarts.`,
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Fixing a stack overflow by doubling the stack',
      md: `Doubling the stack makes the symptom go away. But if the cause was a 512-byte local or unbounded recursion, the overflow will come back with the next input that's a little larger.

Do it in this order. First find out **what** used the stack (\`.su\` files, a high-water mark, a watchpoint on the last stack word). Then fix what's unreasonable. Only then set the size to *measured worst case plus a margin* (25 to 50 % is common practice).`,
    },
    {
      t: 'worked',
      title: 'Setting a bare-metal stack size from analysis and measurement',
      problem: `A bare-metal Cortex-M0+ firmware reserves 2048 bytes of stack, and RAM is getting tight. The cross-build \`.su\` files give this deepest main-loop path, all static: \`main\` 24 → \`cmd_handle\` 88 → \`fmt_status\` 136 → \`uart_puts\` 16. \`fmt_status\` also calls \`snprintf\`, whose usage is not in your files. The deepest interrupt chain is a UART handler with a 56-byte frame on top of the 32-byte exception frame, and nothing can pre-empt it. After painting the stack and running the stress tests, 1500 bytes still hold the pattern. Choose a new stack size with a 25 % margin.`,
      steps: [
        {
          ask: 'What does static analysis give for the main-loop path, and what is missing from it?',
          md: `24 + 88 + 136 + 16 = **264 bytes**. It leaves out \`snprintf\`, so it is a lower bound and not a worst case.`,
        },
        {
          ask: 'What did the measurement show?',
          md: `2048 − 1500 = **548 bytes** were used at the deepest point the tests reached. That is well above 264: the library call is showing up.`,
        },
        {
          ask: 'Can you be sure the tests caught the UART interrupt at that deepest point?',
          md: `No. The interrupt chain costs 32 + 56 = **88 bytes**, and unless you know it arrived at the deepest moment, add it: 548 + 88 = **636 bytes**.`,
        },
        {
          ask: 'What size do you reserve?',
          md: `636 × 1.25 = **795 bytes**. Round up to a multiple of 8 to keep the stack 8-byte aligned: **800 bytes**. That gives back 2048 − 800 = 1248 bytes of RAM.`,
        },
        {
          md: `Make the change on a development board first. Rebuild, rerun the stress tests and confirm that painted words still remain at the far end of the new region. Keep the old image so that you can go back if the new size faults.`,
        },
      ],
      takeaway: `Take the larger of the static bound and the measured mark, add any interrupt chain the tests may have missed, then add the margin. The analysis tells you where the stack goes, and the measurement catches what the analysis cannot see.`,
    },
    { t: 'widget', name: 'c-lab', props: clRecursion },

    `## A harder case: adding up a main loop and nested interrupts

Let's apply the worst-case rule to a whole system. A bare-metal firmware has a main loop whose deepest path is 380 bytes. That figure comes from the \`.su\` files of the cross-build and includes library calls you measured.

It has three interrupts: UART (frame 48 bytes), timer (frame 64 bytes) and an ADC interrupt (frame 40 bytes). On this Cortex-M0+, exception entry pushes 32 bytes. The timer interrupt has a higher priority than the other two, and those two share a priority.`,
    {
      t: 'exercise',
      prompt:
        'What is the worst-case stack depth in bytes, before adding any margin? (Interrupts of equal priority cannot pre-empt each other; a higher-priority one can pre-empt a lower one.)',
      hints: [
        'Start with the main loop at its deepest point: 380 bytes.',
        "Now one of the two low-priority interrupts arrives. That adds 32 bytes of exception frame plus its handler's frame. Only one of the two can be active, so take the larger handler.",
        'While that handler runs, the timer interrupt pre-empts it: another 32 + 64.',
      ],
      answer: { type: 'number', value: 556, tol: 0, unit: 'bytes' },
      solution: `Build the worst case one layer at a time:

- 380 bytes for the main loop at its deepest.
- 32 + 48 for the UART interrupt. It's the larger of the two that share a priority.
- 32 + 64 for the timer interrupt pre-empting the UART handler.

That totals 380 + 32 + 48 + 32 + 64 = **556 bytes**. The ADC handler can't stack on top of the UART handler because they have the same priority.

With a 25 % margin you would reserve about 700 bytes. (A real Cortex-M may also insert 4 bytes of padding at each exception entry to keep the stack 8-byte aligned, so allow 8 bytes more for the two entries. The margin covers it.)

Notice what this says about a 256-byte stack. This design doesn't fit, and no amount of testing would have proven otherwise.`,
    },
    {
      t: 'refs',
      items: [
        {
          title: 'GCC manual: -fstack-usage (Developer/instrumentation options)',
          url: 'https://gcc.gnu.org/onlinedocs/gcc/Developer-Options.html',
        },
        {
          title: 'FreeRTOS: uxTaskGetStackHighWaterMark',
          url: 'https://www.freertos.org/Documentation/02-Kernel/04-API-references/03-Task-utilities/04-uxTaskGetStackHighWaterMark',
        },
        {
          title: 'FreeRTOS: stack usage and stack overflow checking',
          url: 'https://www.freertos.org/Documentation/02-Kernel/02-Kernel-features/09-Memory-management/02-Stack-usage-and-stack-overflow-checking',
        },
        {
          title: 'MITRE eCTF 2026 insecure example: firmware.ld',
          url: 'https://github.com/ectfmitre/2026-ectf-insecure-example/blob/release/firmware/firmware.ld',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A `.su` line reads `parser.c:40:6:handle_packet  72  dynamic`. What does it tell you?',
      kind: 'code',
      choices: [
        {
          t: 'The fixed part of the frame is 72 bytes; a run-time amount is added on top',
          ok: true,
          why: '"dynamic" means the function has a VLA or uses `alloca`. So 72 is a floor, and the real usage depends on a run-time value that you have to bound yourself.',
        },
        {
          t: 'The function never uses more than 72 bytes of stack, whatever its arguments are',
          why: "That's what `static` (or `dynamic,bounded`) would mean. Plain `dynamic` gives no upper limit.",
        },
        {
          t: 'The function allocates 72 bytes dynamically, that is, from the heap',
          why: "`-fstack-usage` reports stack frames only. Heap allocations don't appear in it.",
        },
        {
          t: 'The function is reached from 72 call sites, found by dynamic analysis',
          why: 'The number is a size in bytes. The file contains no call counts.',
        },
      ],
    },
    {
      q: 'Why does a stack high-water mark from testing not *prove* the stack is large enough?',
      kind: 'concept',
      choices: [
        {
          t: 'It records only the call paths and interrupt timings that happened to occur during the test',
          ok: true,
          why: 'The deepest case needs the deepest call chain and the worst interrupt nesting to happen at the same moment. A test may never produce that coincidence.',
        },
        {
          t: 'The painted pattern is unreliable, because SRAM cells drift back to zero during a long run',
          why: "SRAM holds its contents for as long as it's powered, so the pattern itself can be trusted. The weakness lies elsewhere.",
        },
        {
          t: 'A high-water mark is only meaningful under an RTOS, which is what does the painting',
          why: 'Painting works on any stack region, including the single bare-metal stack. The RTOS only automates it.',
        },
      ],
    },
    {
      q: 'A global `config.baud` changes from 115200 to a value that looks like a code address (`0x00002A41`). Nothing writes it. Most likely cause?',
      kind: 'concept',
      choices: [
        {
          t: 'The stack grew down into `.data`/`.bss` and a pushed return address landed on the variable',
          ok: true,
          why: "The value is the clue. It looks like a flash address with the Thumb bit set, and it's sitting in a variable nobody assigns. That is the fingerprint of a saved LR, written by a function call far below the intended stack limit.",
        },
        {
          t: 'A radiation-induced bit flip in the RAM cell that holds the variable',
          why: "It's possible in principle, but a random bit flip doesn't produce a well-formed code address. Start with the explanation that predicts the exact value you saw.",
        },
        {
          t: 'The UART baud-rate register overflowed and the excess was written back to the variable',
          why: "The variable is in RAM and holds whatever was last stored there. A peripheral register can't overflow into it.",
        },
        {
          t: 'The compiler optimised the variable away, so the debugger shows a neighbouring value',
          why: "A variable that's been optimised away has no storage to corrupt, so it wouldn't show a changing value.",
        },
      ],
    },
    {
      q: 'Which change reduces worst-case stack use *without* making a function non-reentrant?',
      kind: 'code',
      choices: [
        {
          t: 'Have the caller pass in a buffer it owns',
          ok: true,
          why: 'The memory then lives wherever the caller decides (static, or in its own context struct). Each caller can supply a different buffer, so concurrent use stays safe.',
        },
        {
          t: 'Declare the large local array `static` inside the function',
          why: 'That takes the array off the stack, but now every call shares one buffer. Two callers (the main loop and an ISR, or two tasks) would overwrite each other.',
        },
        {
          t: 'Compile that file with `-O0` so that nothing is inlined',
          why: 'Unoptimised code usually uses more stack, because every temporary gets a slot and nothing is kept in registers.',
        },
        {
          t: 'Mark the function `inline` so that it has no frame of its own',
          why: "Inlining merges the frame into the caller's. The bytes are still needed, and now they sit in a larger caller frame.",
        },
      ],
    },
    {
      q: 'Under FreeRTOS, where do interrupt handlers get their stack on a Cortex-M port?',
      kind: 'arch',
      choices: [
        {
          t: 'From the main stack (MSP), separate from every task stack',
          ok: true,
          why: "Cortex-M switches to the main stack pointer for handler mode. So each task stack only needs room for the exception frame that's pushed automatically. The handlers' own frames go on the main stack.",
        },
        {
          t: 'From a block allocated on the heap each time an interrupt is taken',
          why: 'Allocating memory on interrupt entry would be slow and could fail. No port does that.',
        },
        {
          t: 'From no stack at all: handlers work with registers only',
          why: 'Handlers are functions. They save registers and have locals like any other function, and those need memory.',
        },
      ],
    },
    {
      q: 'Why do many embedded coding standards prohibit recursion?',
      kind: 'concept',
      choices: [
        {
          t: 'The maximum depth then depends on run-time data and cannot be bounded from the call graph',
          ok: true,
          why: 'If the call graph is finite, has no cycles and every frame is static, you can compute a worst case. A cycle in the graph makes the depth a property of the input.',
        },
        {
          t: 'Recursive calls are far slower than loop iterations on Cortex-M, which is tuned for loops',
          why: "Speed isn't the concern, and it's often comparable anyway. The standards care about something you have to be able to predict before the code runs.",
        },
        {
          t: 'C compilers for microcontrollers do not support recursion reliably, so the rule only documents that fact',
          why: "They support it fully, and that's exactly why a rule is needed to keep it out.",
        },
      ],
    },
  ],
};

/* ============================================================== 3. State machines */
const fsm: Lesson = {
  id: 'fw-fsm',
  title: 'State machines: firmware that never waits',
  minutes: 70,
  summary:
    'Why firmware is event-driven, how you write states, events, transitions and actions as a switch or a table, and how that replaces every delay() in a design.',
  skills: ['fw-fsm-design', 'fw-nonblocking'],
  blocks: [
    `## Why firmware is written as state machines

Most programs you've written so far run from start to finish. Firmware doesn't. It's **reactive**: it stays ready and responds to things that happen, such as a byte arriving, a timer expiring or a pin changing.

That creates a problem for any code that waits. Code that waits in place for one event can't respond to any other. That style is called **blocking**, and most first firmware is written that way. Here's a door lock written in the blocking style:`,
    {
      t: 'code',
      lang: 'c',
      status: 'pseudo',
      caption: 'The door lock in blocking style. Every line that waits stops everything else.',
      code: C`for (;;) {
    read_line(line);                 /* waits here until a full line arrives        */
    if (pin_ok(line)) {
        latch_open();
        delay_ms(5000);              /* waits here: deaf to the UART for 5 seconds  */
        latch_close();
    } else if (++bad == 3) {
        led_on();
        delay_ms(30000);             /* waits here: 30 seconds of doing nothing     */
        led_off();
        bad = 0;
    }
}`,
      explain: [
        {
          lines: '2',
          md: "While this line waits for a newline, the lock can't time out, blink or notice a button.",
        },
        {
          lines: '5',
          md: "A `LOCK` command sent during these 5 seconds isn't acted on. Bytes that arrive pile up in the UART (and overrun) because nobody is reading them.",
        },
      ],
    },
    `The blocking version reads like the requirements, and that's its appeal. But each wait is a period during which the device does nothing else.

Now try to add a few ordinary requirements: "the LED must blink during lockout", "a LOCK command must close the latch immediately", "feed the watchdog every 100 ms". None of them fits this structure, because nothing can blink inside \`delay_ms(30000)\`.

The structure that does fit reactive code is the **state machine**.`,
    {
      t: 'figure',
      caption:
        'The same stretch of time in the blocking lock and in a state machine (illustrative, not to scale). A LOCK command that arrives during delay_ms(5000) is not seen until the delay ends; the state machine sees it on its next short pass.',
      svg: `<svg viewBox="0 0 680 220" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs><marker id="fwtl-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
  <g stroke="currentColor" stroke-width="1">
    <rect x="130" y="55" width="40" height="32" fill="var(--sig1)" fill-opacity="0.3"/>
    <rect x="170" y="55" width="420" height="32" fill="var(--bad-soft)"/>
    <rect x="590" y="55" width="40" height="32" fill="var(--sig1)" fill-opacity="0.3"/>
    <rect x="130" y="140" width="34" height="32" fill="var(--sig1)" fill-opacity="0.3"/>
    <rect x="174" y="140" width="34" height="32" fill="var(--sig2)" fill-opacity="0.3"/>
    <rect x="218" y="140" width="34" height="32" fill="var(--sig3)" fill-opacity="0.3"/>
    <rect x="262" y="140" width="34" height="32" fill="var(--sig1)" fill-opacity="0.3"/>
    <rect x="306" y="140" width="34" height="32" fill="var(--sig2)" fill-opacity="0.3"/>
    <rect x="350" y="140" width="34" height="32" fill="var(--sig3)" fill-opacity="0.3"/>
    <rect x="394" y="140" width="34" height="32" fill="var(--sig1)" fill-opacity="0.3"/>
    <rect x="438" y="140" width="34" height="32" fill="var(--sig2)" fill-opacity="0.3"/>
    <rect x="482" y="140" width="34" height="32" fill="var(--sig3)" fill-opacity="0.3"/>
    <rect x="526" y="140" width="34" height="32" fill="var(--sig1)" fill-opacity="0.3"/>
    <rect x="570" y="140" width="34" height="32" fill="var(--sig2)" fill-opacity="0.3"/>
  </g>
  <path d="M200,32 V180" stroke="currentColor" stroke-dasharray="4 4" fill="none"/>
  <path d="M130,195 H640" stroke="currentColor" fill="none" marker-end="url(#fwtl-a)"/>
  <g fill="currentColor">
    <text x="200" y="24" text-anchor="middle">LOCK arrives</text>
    <text x="10" y="76">Blocking</text>
    <text x="10" y="161">State machine</text>
    <text x="395" y="76" text-anchor="middle">delay_ms(5000): nothing else runs</text>
    <text x="395" y="127" text-anchor="middle">a short step each pass; LOCK is handled on the next one</text>
    <text x="640" y="214" text-anchor="end">time</text>
  </g>
</svg>`,
    },

    `## The vocabulary of state machines

A state machine has a small set of parts, and each has a name you'll see everywhere. The right-hand column shows what each one is in the door lock:

| Term | Meaning | Door-lock example |
|---|---|---|
| **State** | What the system is currently *waiting for*; a summary of all relevant history | \`LOCKED\`, \`UNLOCKED\`, \`LOCKOUT\` |
| **Event** | Something that happened, delivered to the machine one at a time | correct PIN, wrong PIN, lock command, time passed |
| **Transition** | "In state S, on event E, go to state T" | \`LOCKED\` + correct PIN → \`UNLOCKED\` |
| **Guard** | A condition that must also hold for the transition | wrong PIN **and** it is the third → \`LOCKOUT\` |
| **Action** | What to do on a transition (or on entering/leaving a state) | open the latch, start the relock timer |
| **Extended state** | Variables that hold quantities instead of modes | the bad-PIN counter, the deadline timestamp |

Two properties make state machines the right tool for firmware:

1. **A step never blocks.** You hand the machine an event. It updates its state, performs an action and returns. Waiting is represented by *being in a state*, and no code sits in a loop while it waits.
2. **Every combination is decided.** For each state you have to say what each event does, including "nothing". The unhandled case (a PIN arriving during lockout, say) is where bugs and security holes live, and the state machine forces you to look at it.`,
    {
      t: 'figure',
      caption:
        'The door lock as a state diagram. Each arrow is a transition, labelled in the form event [guard] / action.',
      svg: `<svg viewBox="0 0 640 250" xmlns="http://www.w3.org/2000/svg" font-family="sans-serif" font-size="12" fill="none" stroke="currentColor">
  <defs><marker id="fwa" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor" stroke="none"/></marker></defs>
  <rect x="40" y="95" width="120" height="50" rx="22" stroke="var(--sig1)" stroke-width="2"/>
  <rect x="460" y="20" width="130" height="50" rx="22" stroke="var(--sig2)" stroke-width="2"/>
  <rect x="460" y="175" width="130" height="50" rx="22" stroke="var(--sig3)" stroke-width="2"/>
  <g fill="currentColor" stroke="none" text-anchor="middle">
    <text x="100" y="125" font-weight="bold">LOCKED</text>
    <text x="525" y="50" font-weight="bold">UNLOCKED</text>
    <text x="525" y="205" font-weight="bold">LOCKOUT</text>
    <text x="300" y="38">PIN ok / open latch, deadline = now + 5 s</text>
    <text x="300" y="98">LOCK, or TICK [deadline passed] / close latch</text>
    <text x="290" y="168">PIN bad [3rd in a row] / LED on, deadline = now + 30 s</text>
    <text x="290" y="238">TICK [deadline passed] / LED off, count = 0</text>
    <text x="100" y="34">PIN bad [fewer than 3]</text>
    <text x="100" y="48">/ count++</text>
    <text x="2" y="86" text-anchor="start">power-on</text>
  </g>
  <circle cx="10" cy="120" r="5" fill="currentColor"/>
  <path d="M15,120 L38,120" marker-end="url(#fwa)"/>
  <path d="M150,98 C240,45 380,40 458,45" marker-end="url(#fwa)"/>
  <path d="M460,58 C380,105 250,110 162,115" marker-end="url(#fwa)"/>
  <path d="M150,142 C240,180 380,190 458,195" marker-end="url(#fwa)"/>
  <path d="M460,212 C330,235 180,220 120,147" marker-end="url(#fwa)"/>
  <path d="M70,95 C50,60 120,55 105,93" marker-end="url(#fwa)"/>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A new requirement says the lock must ignore the keypad for 30 seconds after three wrong PINs. In a state machine, how is that 30-second wait written?',
          kind: 'concept',
          choices: [
            {
              t: 'A LOCKOUT state plus a stored deadline',
              ok: true,
              why: `Waiting is represented by being in a state. Each TICK compares the time with the deadline, and the step returns at once whether or not the time has come.`,
            },
            {
              t: 'A `delay_ms(30000)` call in the action',
              why: `A step must never block. A 30-second delay inside an action stops every other event, which is the problem the machine exists to remove.`,
            },
            {
              t: 'A `timer_running` flag beside the state',
              why: `A flag outside the state variable creates combinations such as LOCKED with a running timer, and nothing forces the code to decide what those mean.`,
            },
            {
              t: 'A loop in the step that polls the clock',
              why: `A loop that waits for the clock inside the step is a delay written another way. The step would not return until the 30 seconds were over.`,
            },
          ],
        },
      ],
    },

    `## Implementation 1: a switch on the state

How do you turn that diagram into C? The most direct translation has three parts: an \`enum\` for the states, a \`switch\` on the current state, and inside each case the events that state cares about. This is the lock from \`examples/firmware-eng/src/lock.c\`:`,
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption: 'examples/firmware-eng/src/lock.c (excerpt). Its tests are tests/test_lock.c.',
      code: C`static bool time_reached(uint32_t now_ms, uint32_t deadline_ms)
{
    return (int32_t)(now_ms - deadline_ms) >= 0;
}

void lock_dispatch(lock_t *lk, lock_event_t ev, uint32_t now_ms)
{
    switch (lk->state) {
    case LOCK_LOCKED:
        if (ev == LOCK_EV_PIN_OK) {
            lk->bad_count = 0;
            lk->deadline_ms = now_ms + LOCK_UNLOCK_MS;
            lk->state = LOCK_UNLOCKED;
        } else if (ev == LOCK_EV_PIN_BAD) {
            lk->bad_count++;
            if (lk->bad_count >= LOCK_MAX_BAD) {
                lk->deadline_ms = now_ms + LOCK_LOCKOUT_MS;
                lk->state = LOCK_LOCKOUT;
            }
        }
        break;

    case LOCK_UNLOCKED:
        if (ev == LOCK_EV_LOCK ||
            (ev == LOCK_EV_TICK && time_reached(now_ms, lk->deadline_ms))) {
            lk->state = LOCK_LOCKED;
        }
        break;                    /* PIN events are ignored while open */

    case LOCK_LOCKOUT:
        /* Every PIN event is ignored here, including a correct one. */
        if (ev == LOCK_EV_TICK && time_reached(now_ms, lk->deadline_ms)) {
            lk->bad_count = 0;
            lk->state = LOCK_LOCKED;
        }
        break;

    default:                      /* corrupted state variable: recover to the safe state */
        lock_init(lk);
        break;
    }
}`,
      explain: [
        {
          lines: '1-4',
          md: "This is a time comparison that survives the counter wrapping. A 32-bit millisecond counter wraps after about 49.7 days, and the obvious `if (now >= deadline)` breaks at the wrap. The trick here is to compute `now - deadline` in unsigned arithmetic and reinterpret the result as signed. It's negative before the deadline and non-negative after it, even across the wrap, as long as deadlines are less than 2³¹ ms ahead.",
        },
        {
          lines: '6',
          md: 'The function takes the current time as a parameter. It never reads a clock itself. That one decision makes the whole machine testable on a PC, because the test decides what time it is.',
        },
        {
          lines: '12',
          md: 'This is how a state machine does a timeout. Nothing is delayed. The deadline is a number stored in the state, meaning "the moment at which TICK events start to matter".',
        },
        {
          lines: '24-25',
          md: 'The 5-second wait of the blocking version has become a guard on the TICK event. Between ticks, the CPU is free to do other work.',
        },
        {
          lines: '31',
          md: "Lockout has no PIN transition, and that's deliberate. It's written as an explicit comment so a reviewer can see that the case was decided and wasn't forgotten.",
        },
        {
          lines: '38-40',
          md: 'What if the state variable holds a value that isn\'t a state at all, because of memory corruption or a fault-injection glitch? Then go to the secure state. For a lock, that\'s "locked".',
        },
      ],
    },
    `Notice what the function doesn't do. It doesn't touch a GPIO, a UART or a timer. It's pure logic. The caller translates the state into pin levels:

\`\`\`c
hal_gpio_write(HAL_PIN_LATCH, lock_latch_open(&s_lock));
\`\`\`

The alternative would be to scatter \`latch_open()\`/\`latch_close()\` calls over the transitions. Deriving the outputs from the state in one place, on every loop pass, is more robust: no path can leave the latch open in the \`LOCKED\` state.`,
    {
      t: 'widget',
      name: 'state-machine',
      props: { machine: 'door-lock' },
      caption:
        "Send events to a door-lock machine and watch which case of the switch runs. This one reads a keypad digit by digit, so it has an extra ENTERING state. The example file receives whole PIN lines and doesn't need that state, but the structure is the same.",
    },

    {
      t: 'predict',
      q: 'The lock is in `LOCKOUT` with 20 seconds remaining. An attacker who has guessed the correct PIN sends it. Using the code above, what happens?',
      choices: [
        {
          t: 'Nothing: the event is ignored and the lockout runs on',
          ok: true,
          why: 'Look at the `LOCK_LOCKOUT` case: it reacts only to TICK. A PIN event falls through to `break` and the state stays as it was.',
        },
        {
          t: 'The lock opens, because a correct PIN is accepted in every state',
          why: 'If that were so, lockout would cost an attacker nothing. They could keep guessing at full speed and be let in the moment they hit the right value.',
        },
        {
          t: 'The PIN is refused and the lockout timer restarts at 30 seconds',
          why: "No code in that case writes `deadline_ms` on a PIN event. (Restarting on every attempt is a legitimate design, but it isn't this one, and it lets an attacker keep the legitimate user out indefinitely.)",
        },
      ],
      reveal:
        'The lockout only limits the guess rate if it rejects *correct* guesses too. The test `test_correct_pin_is_refused_during_lockout` in `tests/test_lock.c` pins that behaviour down, so that nobody "fixes" it later.',
    },
    {
      t: 'check',
      questions: [
        {
          q: 'The millisecond counter has wrapped since the deadline was set. Using `time_reached` from the lock code above, what does this call return?',
          kind: 'code',
          code: `time_reached(0x00000010u, 0xFFFFFFF0u);   /* now, deadline */`,
          choices: [
            {
              t: 'true: the deadline passed 32 ms ago',
              ok: true,
              why: `Unsigned subtraction gives 0x10 − 0xFFFFFFF0 = 0x20 modulo 2³², which is 32. Read as signed it is still +32, so the deadline is 32 ms behind you.`,
            },
            {
              t: 'false: about 4.29 billion ms remain',
              why: `That is what a plain \`now >= deadline\` comparison concludes. The subtraction in \`time_reached\` measures the short distance across the wrap instead.`,
            },
            {
              t: 'Undefined, as unsigned overflow is UB',
              why: `Unsigned arithmetic in C wraps modulo 2³² by definition. It is signed overflow that is undefined, and this function never does a signed addition.`,
            },
            {
              t: 'false: the result is −32 ms',
              why: `The subtraction is \`now − deadline\`, so it gives +32. A negative result would mean the deadline is still ahead.`,
            },
          ],
        },
      ],
    },

    `## Replacing delay() with a state

You've seen the finished lock. Now here's how you get from blocking code to that form. The recipe is mechanical:

1. Find every place the code waits (\`delay\`, \`while (!flag)\`, a blocking read).
2. Turn each wait into a **state**, named after what's being waited for.
3. The code after the wait becomes the **action** on the event that ends the wait.
4. Call the function repeatedly from the main loop. It returns immediately every time.`,
    { t: 'widget', name: 'c-lab', props: clNonBlocking },
    {
      t: 'check',
      questions: [
        {
          q: 'Following the recipe, which states replace this blocking sequence?',
          kind: 'code',
          code: C`uart_send_str("AT\r\n");
wait_for_reply("OK", 500);     /* blocks for up to 500 ms */
led_on();`,
          choices: [
            {
              t: 'IDLE and WAIT_OK, with a deadline 500 ms ahead',
              ok: true,
              why: `The only wait becomes the state WAIT_OK. Entering it sends the command and stores the deadline; an OK reply turns the LED on, and a TICK past the deadline handles the timeout.`,
            },
            {
              t: 'SEND, WAIT and LED_ON, each run once in order',
              why: `Sending and switching the LED on are actions that take no time. Making them states adds steps without representing any wait.`,
            },
            {
              t: 'One state that calls `wait_for_reply` inside it',
              why: `Calling the blocking function from inside a step keeps the wait, so the step still does not return for up to 500 ms.`,
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: 'Turning a fault blink into a non-blocking machine',
      problem: `When the lock detects a fault it must blink the LED three times, 200 ms on and 200 ms off, while still answering the UART and feeding a watchdog every 100 ms. The blocking version below (a sketch of the original) holds the CPU for the whole sequence. Rewrite it as a state machine stepped by TICK events and a FAULT event, using the recipe above.`,
      code: C`void show_fault(void)              /* blocking version */
{
    for (int i = 0; i < 3; i++) {
        led_on();  delay_ms(200);
        led_off(); delay_ms(200);
    }
}`,
      lang: 'c',
      steps: [
        {
          ask: 'How long does the blocking version hold the CPU, and why does that break the watchdog requirement?',
          md: `Six waits of 200 ms each: 6 × 200 = **1200 ms**. A single wait is already twice the 100 ms watchdog period, so a watchdog fed from the main loop would expire during the first one.`,
        },
        {
          ask: 'What is each wait waiting for, and so what are the states?',
          md: `Each wait is either "LED on, waiting for 200 ms to pass" or "LED off, waiting for 200 ms to pass". That gives **BLINK_ON** and **BLINK_OFF**, plus **IDLE** for when no blink is running.`,
        },
        {
          ask: 'What extended state does the machine need?',
          md: `A deadline (the moment the current 200 ms ends) and \`blinks_left\`, starting at 3. These are quantities, so they belong in variables and not in six separate states.`,
        },
        {
          ask: 'What does each state do with each event?',
          md: `- **IDLE**: FAULT → \`blinks_left = 3\`, deadline = now + 200, go to BLINK_ON. TICK → nothing.
- **BLINK_ON**: TICK past the deadline → deadline += 200, go to BLINK_OFF. FAULT → nothing, as a blink is already running.
- **BLINK_OFF**: TICK past the deadline → \`blinks_left--\`; if it is now 0, go to IDLE, otherwise deadline += 200 and go to BLINK_ON. FAULT → nothing.

The LED output is derived from the state in one place: on in BLINK_ON, off otherwise.`,
        },
        {
          ask: 'How long does one step take now?',
          md: `Each call compares two numbers and perhaps updates a variable, so it returns in microseconds. The sequence still lasts 1200 ms, but between ticks the main loop runs, answers the UART and feeds the watchdog.`,
        },
      ],
      takeaway: `Every delay became a state, every quantity became a variable, and every (state, event) pair got a decision, "nothing" included. The blink takes as long as before; the difference is that the CPU is free during it.`,
    },

    `## Worked example: debouncing a button

A mechanical switch doesn't close cleanly. For a few milliseconds the contacts bounce, and the pin reads something like 0-1-0-1-1-0-1-1-1. (How long this lasts varies by switch. A datasheet gives a maximum bounce time, and 5 to 20 ms is a common allowance.)

So what happens if you sample the pin and count rising edges? You count one press as several.

The fix is a state machine sampled at a fixed rate. It only believes a level once that level has been stable for N consecutive samples:`,
    {
      t: 'widget',
      name: 'state-machine',
      props: { machine: 'debounce' },
      caption: 'Feed in raw samples and watch the debounce machine move between its four states.',
    },
    { t: 'widget', name: 'c-lab', props: clDebounce },

    `## Worked example: a UART frame parser

A parser is a state machine whose events are bytes. Its state answers the question "which part of the message am I in?".

For a binary frame, the states are typically: wait for start byte → read length → read payload (counting down) → read checksum.

For text lines there are only two: collecting, and discarding the rest of a line that was too long.`,
    {
      t: 'widget',
      name: 'state-machine',
      props: { machine: 'uart-parser' },
      caption: 'Step a frame parser one byte at a time. Try a bad length and a corrupted byte as well.',
    },
    { t: 'widget', name: 'c-lab', props: clLineReceiver },
    {
      t: 'callout',
      kind: 'security',
      md: `Parsers are where outside data first meets your code, so they're where most firmware vulnerabilities are found.

A parser written as an explicit state machine has a short list of states and one place where each byte is stored. That makes its bounds checks reviewable. A parser written as nested loops, with indices carried between them, rarely is.

This course only attacks parsers in its own intentionally vulnerable simulations. The same review habits apply to code you own.`,
    },

    `## Implementation 2: a table of transitions

The switch version spells out every transition as code. When the transitions are regular, you can write them as **data** instead. A two-dimensional array indexed by state and event holds the next state (and, in richer versions, a pointer to an action function):`,
    { t: 'widget', name: 'c-lab', props: clTableFsm },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Switch or table?',
      md: `Use a **switch** when there are few states, the transitions have guards and different actions, and you want to read the behaviour from top to bottom. Most device-control machines are like this.

Use a **table** when the machine is large and regular (protocol decoders, menu systems, lexers), when it has to be reviewed against a specification cell by cell, or when a tool generates the table. A \`const\` table lives in flash and costs no RAM.

Both are sound. The one to avoid is a third option: no explicit state at all, with the "state" spread over a handful of boolean flags (\`is_open\`, \`waiting\`, \`timeout_started\`). Five booleans give 32 combinations. Most of them are meaningless, and nothing stops the code from reaching them.`,
    },

    `## Hierarchical state machines, briefly

Real devices have behaviour that's common to many states, for example "in *any* operating state, a low-battery event goes to SHUTDOWN". In a flat machine you'd have to repeat that transition in every state.

A **hierarchical state machine** (also called a statechart) lets states nest. A parent state \`OPERATING\` contains \`LOCKED\`, \`UNLOCKED\` and \`LOCKOUT\`, and an event that no child handles is offered to the parent.

In C, the simplest form is a check that runs first, for events that are handled the same way everywhere, followed by the usual \`switch\`:

\`\`\`c
if (ev == EV_LOW_BATTERY) { enter_shutdown(); return; }   /* parent: applies in every state */
switch (state) { /* children */ }
\`\`\`

Beyond two levels, use a framework or a generator in place of hand-nesting. For this course it's enough that you know the idea exists and can recognise it when a codebase uses it.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Blocking inside a state',
      md: `The mistake is to write a state machine and then call \`delay_ms(50)\` or a blocking \`uart_read_line()\` in one of its actions.

The machine's whole value is that a step returns promptly. One blocking action brings back every problem you removed. If an action needs time, it shouldn't be an action at all. Make it another state.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: a state machine that drives a real actuator',
      md: `A latch, motor or heater can be damaged, or can hurt someone, if a logic error leaves it driven. Run the machine against a fake HAL on a host first, with a test for every (state, event) pair. On the board, put an LED in place of the actuator for the first runs, and connect the real one only once the output follows the states you expect. Make the power-on state and the \`default:\` case the safe one, as the lock does with LOCKED. Keep the watchdog running so that a step that hangs ends in a reset, and check that the pin's level during reset is also the safe one.`,
    },

    {
      t: 'callout',
      kind: 'decision',
      title: 'Why a state machine at all? The alternatives',
      md: `An explicit state machine is one of three ways to structure code that has to wait for things. Here they are side by side.

| Structure | How "waiting" is written | What it costs | What breaks |
|---|---|---|---|
| **Blocking code in a superloop** | \`delay_ms()\`, \`while (!flag)\` | Nothing extra | Everything else stops during each wait; cannot meet a second deadline |
| **Explicit state machine** | Being in a state; a step function that returns at once | You must name the states and decide every (state, event) pair by hand | Nothing structural, but long sequential protocols become many small states that are tedious to read |
| **One RTOS task per activity, written in blocking style** | \`xQueueReceive(…, timeout)\`, \`vTaskDelay()\`: the scheduler runs other tasks meanwhile | A kernel, a stack per task (each needs a budget), and shared-data hazards between tasks | Races and deadlocks if tasks share state carelessly; the "state" is hidden in *where each task is blocked*, so it cannot be printed, tested as a table or reset from outside |

Choose the state machine when the logic has to be testable on a host and reviewable case by case. That covers anything safety- or security-relevant (the lock, a bootloader's update protocol), and bare metal generally.

Choose blocking tasks when a long, mostly linear sequence (a network handshake, a file transfer) would shatter into dozens of states, and an RTOS is present anyway.

The two combine well. An RTOS task whose body is \`for (;;) { wait for an event; fsm_step(event); }\` gets the scheduler's convenience and still keeps the decisions in a testable function.`,
    },
    {
      t: 'exercise',
      prompt: `**Design exercise: choose the structure and justify it.** For each case decide between (a) a \`switch\`-based state machine, (b) a table-driven state machine, (c) a blocking RTOS task, or (d) no state machine at all, and write one sentence saying what would go wrong with the most tempting alternative.

1. A bootloader's update receiver on bare metal: wait for a header, receive N data blocks with a CRC each, verify a signature, then mark the image valid. A power cut or a malformed frame at any point must leave the device recoverable.
2. A decoder for a 40-key remote-control protocol with 12 states, whose transitions are specified in a table in the vendor's protocol document.
3. A function that converts a 12-bit ADC reading into millivolts.
4. A Wi-Fi provisioning sequence on an ESP32 under FreeRTOS: connect, obtain an address, open a TLS connection, exchange four messages, each step with a timeout and a retry.`,
      hints: [
        'Start by asking whether the code has to *remember* anything between calls. If its output depends only on its current input, what is there to put in a state variable?',
        'Then ask who has to be able to check the behaviour. Is it a reviewer comparing it with a specification table, a host test driving every (state, event) pair, or only the author reading from top to bottom?',
        'For the cases that do need state: is there an RTOS, and does anything else have to keep running during the waits? A linear sequence with a scheduler underneath is the one place where blocking style costs little.',
      ],
      solution: `1. **Switch-based state machine.** There are few states, each with different guards and actions (length checks, CRC, signature), and the code is security-critical. Every (state, event) pair, including "data block while waiting for a header", has to be decided and tested on a host.

   Blocking code would have no answer to an unexpected frame in the middle of a wait. And on bare metal, a blocked receiver can't service the watchdog.

2. **Table-driven.** The specification is already a table. A \`const\` array can be reviewed against it cell by cell (or generated from it), and it lives in flash. Written as nested \`switch\` statements, twelve states times forty keys is 480 places to make a typing error.

3. **None.** A pure function of its input has no history, so it needs no state. Inventing a state machine here adds a variable that can be wrong.

4. **A blocking task** (optionally with a small enum that records the current step for logging). The sequence is long and linear, the IDF network APIs are blocking by design, and FreeRTOS keeps the rest of the system running during the waits.

   As a hand-written non-blocking machine it would need a state for every await-and-retry step. The price of the blocking task is a dedicated stack for it, and care with any data it shares with other tasks.

If you chose differently, check your justification against the two questions that decided these: **who must be able to verify the behaviour**, and **what else has to run while this code waits**.`,
    },

    `## A harder case: adding a door sensor and an alarm to the lock

Extend the door lock with a **door sensor** and an **alarm**. There are three requirements:

1. If the door is opened while the lock is in \`LOCKED\`, sound the alarm until a correct PIN is entered.
2. If the door is still open 20 s after unlocking, beep every 2 s until it is closed.
3. The latch must not relock while the door is open.

Don't write any code yet. First list the new events and states and draw the diagram. Then, for **every** state, write what each event does.

Now count. How many (state, event) pairs are there, and how many of them did the three requirement sentences actually specify? The unspecified ones are the questions to take back to whoever wrote the requirements.

Then implement it by extending \`examples/firmware-eng/src/lock.c\`, and add a test for each requirement to \`tests/test_lock.c\`.`,
    {
      t: 'refs',
      items: [
        {
          title:
            'Harel, D. (1987) Statecharts: a visual formalism for complex systems (Science of Computer Programming 8)',
          url: 'https://www.sciencedirect.com/science/article/pii/0167642387900359',
          note: 'The original paper on hierarchical state machines.',
        },
        {
          title: 'SEI CERT C: MSC01-C. Strive for logical completeness (default cases in switch)',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/MSC01-C.+Strive+for+logical+completeness',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'What is the fundamental problem with `delay_ms(5000)` in a main loop?',
      kind: 'concept',
      choices: [
        {
          t: 'For five seconds the loop cannot react to anything else',
          ok: true,
          why: 'A delay is the CPU deliberately refusing to do anything else. Every other responsibility of the loop is suspended until it ends.',
        },
        {
          t: 'It keeps the CPU out of sleep and so wastes five seconds of battery power',
          why: 'It may. But a busy-wait and a sleep-based delay only differ in power. Both have the same deeper defect, and power is not it.',
        },
        {
          t: 'Software delays drift, so the five seconds are not accurate',
          why: 'You can make the accuracy as good as the clock. The defect would still be there with a perfect delay.',
        },
        {
          t: 'A delay loop that long uses too much stack',
          why: 'A delay loop needs almost no stack. What it uses up is of a different kind.',
        },
      ],
    },
    {
      q: 'A machine stores `deadline = now + 5000` and later tests `if (now >= deadline)`. `now` is a `uint32_t` millisecond counter. When does this fail?',
      kind: 'code',
      choices: [
        {
          t: 'When `now + 5000` wraps past 2³², so the deadline is a small number',
          ok: true,
          why: 'Near the wrap, the sum overflows to a small value. The very next comparison then sees `now >= deadline`, and the timeout fires at once. This happens after about 49.7 days of uptime.',
        },
        {
          t: 'Never: unsigned arithmetic cannot overflow, so the comparison is always valid',
          why: 'Unsigned arithmetic is well defined on overflow, but "well defined" means it wraps modulo 2³². Think about what a wrapped sum does to a `>=` test.',
        },
        {
          t: 'Whenever the timeout is longer than 255 ms, the largest value a tick byte can hold',
          why: 'A 32-bit counter has no 8-bit limit. A 5000 ms timeout is far inside its range.',
        },
      ],
    },
    {
      q: 'In a table-driven machine, what should the lookup do if the state variable holds a value outside the table?',
      kind: 'security',
      choices: [
        {
          t: 'Bounds-check before indexing, and force a defined safe state',
          ok: true,
          why: 'An out-of-range index reads whatever follows the table in flash and uses it as a state. If you check first, memory corruption or a glitch becomes a controlled recovery.',
        },
        {
          t: 'Nothing: a variable of enum type can only ever hold one of its enumerators',
          why: 'In C an enum is an integer. It can hold any value its underlying type can, for example after corruption or a bad cast.',
        },
        {
          t: 'Index the table anyway: it is `const`, so an out-of-range read cannot do harm',
          why: "`const` protects the table from writes. It doesn't stop a read beyond the table's end from returning unrelated bytes.",
        },
      ],
    },
    {
      q: 'Which design keeps a state machine testable on a PC?',
      kind: 'arch',
      choices: [
        {
          t: 'The step function receives events and the current time as parameters and touches no hardware',
          ok: true,
          why: 'When every input is passed in and the outputs can be read from the state, a test can drive any sequence it likes, including jumps in time, with no peripherals.',
        },
        {
          t: 'The step function reads the timer and UART registers directly so that it is self-contained',
          why: "Direct register access ties the logic to one chip. You can't run it on a host at all, let alone control what time it is.",
        },
        {
          t: 'The state is kept in several `static` booleans inside the function',
          why: "A test can't reset or inspect hidden static flags between runs, and separate flags allow combinations that mean nothing.",
        },
      ],
    },
    {
      q: 'A debounce machine samples every 5 ms and requires 4 equal samples. What is the delay between the contact first closing and the press being reported, assuming it then stays closed?',
      kind: 'circuit',
      choices: [
        {
          t: 'About 15–20 ms',
          ok: true,
          why: 'Four consecutive samples span three sample periods, which is 15 ms. Add up to one more period of waiting for the first sample after the contact closes.',
        },
        {
          t: '5 ms',
          why: "One sample can't tell a real press from a bounce or a noise spike. The machine needs all four.",
        },
        {
          t: '4 ms',
          why: "There are 4 samples, but they're 5 ms apart. The delay is measured in sample periods, and a count of samples isn't a time.",
        },
        {
          t: 'No delay: debouncing is instantaneous',
          why: 'If you require the level to be stable over a period of time, you have to wait that long. Latency is the price of rejecting bounce.',
        },
      ],
    },
    {
      q: 'You find firmware with flags `is_open`, `in_lockout`, `timer_running` and `alarm_on` instead of a state variable. What is the main risk?',
      kind: 'concept',
      choices: [
        {
          t: 'Sixteen flag combinations exist, only a few are meaningful, and nothing rules out the rest',
          ok: true,
          why: "With a single enum, an illegal state can't even be represented. Independent booleans allow `is_open && in_lockout`, and what the device does in a combination like that is whatever the if-chains happen to do.",
        },
        {
          t: 'Four booleans use more RAM than one enum, which matters on a small MCU',
          why: 'The difference is a few bytes. That is irrelevant next to the correctness problem these flags create.',
        },
        {
          t: 'Testing four separate flags in if-chains is much slower than one `switch`, so event deadlines get missed',
          why: 'Performance is comparable. The risk is about what the code is able to do, and its speed plays no part.',
        },
      ],
    },
  ],
};

export default [buffers, stack, fsm];
