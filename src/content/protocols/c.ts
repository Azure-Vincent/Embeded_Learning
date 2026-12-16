// Protocols, part C: framing, checksums and CRC, arbitration, troubleshooting.

// Build a test frame for the parser C lab: SOF, LEN, payload, sum8(LEN + payload).
import type { Lesson } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';

const frame = (s: string) => {
  const body = [s.length, ...[...s].map((c) => c.charCodeAt(0))];
  return (
    '\x7E' +
    String.fromCharCode(
      ...body,
      body.reduce((a, x) => (a + x) & 0xff, 0),
    )
  );
};

const CRC_REF = String.raw`/* crc_ref.c - integrity checks used in this section.
 * Build: gcc -Wall -Wextra -std=c11 crc_ref.c -o crc_ref && ./crc_ref */
#include <stdint.h>
#include <stddef.h>
#include <stdio.h>

uint8_t sum8(const uint8_t *p, size_t n)
{
    uint8_t s = 0;
    while (n--) s = (uint8_t)(s + *p++);      /* wraps modulo 256 */
    return s;
}

uint8_t xor8(const uint8_t *p, size_t n)
{
    uint8_t x = 0;
    while (n--) x ^= *p++;
    return x;
}

/* CRC-8: poly 0x07, init 0x00, not reflected, xorout 0x00 */
uint8_t crc8(const uint8_t *p, size_t n)
{
    uint8_t crc = 0x00;
    while (n--) {
        crc ^= *p++;                              /* bring in the next 8 message bits */
        for (int i = 0; i < 8; i++)
            crc = (crc & 0x80) ? (uint8_t)((crc << 1) ^ 0x07) : (uint8_t)(crc << 1);
    }
    return crc;
}

/* CRC-16/CCITT-FALSE: poly 0x1021, init 0xFFFF, not reflected, xorout 0x0000 */
uint16_t crc16_ccitt_false(const uint8_t *p, size_t n)
{
    uint16_t crc = 0xFFFF;
    while (n--) {
        crc ^= (uint16_t)(*p++ << 8);             /* MSB-first: byte enters at the top */
        for (int i = 0; i < 8; i++)
            crc = (crc & 0x8000) ? (uint16_t)((crc << 1) ^ 0x1021) : (uint16_t)(crc << 1);
    }
    return crc;
}

/* Reflected CRC-16, poly 0x8005 (written reflected as 0xA001).
 * init 0x0000 gives CRC-16/ARC; init 0xFFFF gives CRC-16/MODBUS. */
uint16_t crc16_reflected(const uint8_t *p, size_t n, uint16_t init)
{
    uint16_t crc = init;
    while (n--) {
        crc ^= *p++;                              /* LSB-first: byte enters at the bottom */
        for (int i = 0; i < 8; i++)
            crc = (crc & 1) ? (uint16_t)((crc >> 1) ^ 0xA001) : (uint16_t)(crc >> 1);
    }
    return crc;
}

/* CRC-32 (IEEE 802.3, zlib, PNG): poly 0x04C11DB7 reflected = 0xEDB88320,
 * init 0xFFFFFFFF, reflected, xorout 0xFFFFFFFF */
uint32_t crc32_ieee(const uint8_t *p, size_t n)
{
    uint32_t crc = 0xFFFFFFFFu;
    while (n--) {
        crc ^= *p++;
        for (int i = 0; i < 8; i++)
            crc = (crc & 1) ? (crc >> 1) ^ 0xEDB88320u : crc >> 1;
    }
    return crc ^ 0xFFFFFFFFu;
}

int main(void)
{
    const uint8_t msg[] = "123456789";            /* the conventional check string */
    const size_t n = 9;                           /* without the terminating NUL */
    int fail = 0;

    printf("sum8          = 0x%02X\n", (unsigned)sum8(msg, n));
    printf("xor8          = 0x%02X\n", (unsigned)xor8(msg, n));
    printf("CRC-8         = 0x%02X\n", (unsigned)crc8(msg, n));
    printf("CRC-16/CCITT-FALSE = 0x%04X\n", (unsigned)crc16_ccitt_false(msg, n));
    printf("CRC-16/ARC    = 0x%04X\n", (unsigned)crc16_reflected(msg, n, 0x0000));
    printf("CRC-16/MODBUS = 0x%04X\n", (unsigned)crc16_reflected(msg, n, 0xFFFF));
    printf("CRC-32        = 0x%08lX\n", (unsigned long)crc32_ieee(msg, n));

    fail |= sum8(msg, n) != 0xDD;
    fail |= xor8(msg, n) != 0x31;
    fail |= crc8(msg, n) != 0xF4;
    fail |= crc16_ccitt_false(msg, n) != 0x29B1;
    fail |= crc16_reflected(msg, n, 0x0000) != 0xBB3D;
    fail |= crc16_reflected(msg, n, 0xFFFF) != 0x4B37;
    fail |= crc32_ieee(msg, n) != 0xCBF43926u;

    /* A swap of two bytes: the sum cannot see it, the CRC can. */
    const uint8_t a[] = { 0x12, 0x34, 0x56 }, b[] = { 0x34, 0x12, 0x56 };
    printf("swap: sum8 %02X vs %02X, crc8 %02X vs %02X\n",
           (unsigned)sum8(a, 3), (unsigned)sum8(b, 3), (unsigned)crc8(a, 3), (unsigned)crc8(b, 3));
    fail |= sum8(a, 3) != sum8(b, 3);
    fail |= crc8(a, 3) == crc8(b, 3);

    puts(fail ? "FAIL" : "all check values match");
    return fail;
}
`;

const COBS_REF = String.raw`/* cobs.c - Consistent Overhead Byte Stuffing: remove every 0x00 from a packet
 * so that 0x00 can be used as an unambiguous frame delimiter.
 * Build: gcc -Wall -Wextra -std=c11 cobs.c -o cobs && ./cobs */
#include <stdint.h>
#include <stddef.h>
#include <stdio.h>
#include <string.h>

/* Encodes n bytes; out needs n + n/254 + 1 bytes. Returns the encoded length (no delimiter). */
size_t cobs_encode(const uint8_t *in, size_t n, uint8_t *out)
{
    size_t w = 1, code_at = 0;                    /* out[code_at] is filled in later */
    uint8_t code = 1;                             /* distance to the next zero */
    for (size_t i = 0; i < n; i++) {
        if (in[i] == 0) {
            out[code_at] = code; code_at = w++; code = 1;
        } else {
            out[w++] = in[i];
            if (++code == 0xFF) {                 /* 254 non-zero bytes in a row */
                out[code_at] = code; code = 1;
                if (i + 1 < n) code_at = w++; else return w;
            }
        }
    }
    out[code_at] = code;
    return w;
}

/* Decodes n bytes (no delimiter). Returns the decoded length, or (size_t)-1 if malformed. */
size_t cobs_decode(const uint8_t *in, size_t n, uint8_t *out)
{
    size_t r = 0, w = 0;
    while (r < n) {
        uint8_t code = in[r++];
        if (code == 0 || r + code - 1 > n) return (size_t)-1;
        for (uint8_t i = 1; i < code; i++) {
            if (in[r] == 0) return (size_t)-1;    /* a zero inside a frame is corruption */
            out[w++] = in[r++];
        }
        if (code != 0xFF && r < n) out[w++] = 0;  /* the zero this code byte stood for */
    }
    return w;
}

static int check(const uint8_t *raw, size_t n, const uint8_t *want, size_t wn)
{
    uint8_t enc[600], dec[600];
    size_t en = cobs_encode(raw, n, enc);
    if (want && (en != wn || memcmp(enc, want, wn) != 0)) return 1;
    for (size_t i = 0; i < en; i++) if (enc[i] == 0) return 1;      /* never a zero */
    size_t dn = cobs_decode(enc, en, dec);
    return dn != n || memcmp(dec, raw, n) != 0;                      /* round trip */
}

int main(void)
{
    int fail = 0;
    const uint8_t r1[] = { 0x00 },                   e1[] = { 0x01, 0x01 };
    const uint8_t r2[] = { 0x00, 0x00 },             e2[] = { 0x01, 0x01, 0x01 };
    const uint8_t r3[] = { 0x11, 0x22, 0x00, 0x33 }, e3[] = { 0x03, 0x11, 0x22, 0x02, 0x33 };
    const uint8_t r4[] = { 0x11, 0x22, 0x33, 0x44 }, e4[] = { 0x05, 0x11, 0x22, 0x33, 0x44 };
    const uint8_t r5[] = { 0x11, 0x00, 0x00, 0x00 }, e5[] = { 0x02, 0x11, 0x01, 0x01, 0x01 };
    fail |= check(r1, sizeof r1, e1, sizeof e1);
    fail |= check(r2, sizeof r2, e2, sizeof e2);
    fail |= check(r3, sizeof r3, e3, sizeof e3);
    fail |= check(r4, sizeof r4, e4, sizeof e4);
    fail |= check(r5, sizeof r5, e5, sizeof e5);

    uint8_t big[520];                                /* pseudo-random round trips, all lengths */
    uint32_t x = 12345;
    for (size_t n = 0; n <= sizeof big; n++) {
        for (size_t i = 0; i < n; i++) { x = x * 1664525u + 1013904223u; big[i] = (uint8_t)((x >> 24) % 5 ? x >> 16 : 0); }
        fail |= check(big, n, NULL, 0);
    }
    for (size_t i = 0; i < 254; i++) big[i] = (uint8_t)(i + 1);     /* 254 non-zero bytes */
    uint8_t enc[600];
    fail |= cobs_encode(big, 254, enc) != 255 || enc[0] != 0xFF;

    const uint8_t bad[] = { 0x05, 0x11, 0x22 };      /* code points past the end */
    uint8_t tmp[16];
    fail |= cobs_decode(bad, sizeof bad, tmp) != (size_t)-1;

    puts(fail ? "FAIL" : "COBS vectors and round trips pass");
    return fail;
}
`;

const lessons: Lesson[] = [
  // ------------------------------------------------------------------ 9
  {
    id: 'proto-framing',
    title: 'Data framing and packet structures',
    minutes: 50,
    summary:
      'How you turn a stream of bytes into messages: delimiters, byte stuffing, length fields and headers, and how to write a parser that recovers after it receives garbage.',
    skills: ['proto-frame-design'],
    blocks: [
      `## Why a byte stream needs framing
A UART delivers **bytes**, one after another. It tells you nothing about where a message starts or where it ends. Marking those boundaries is called **framing**, and it's the job of the protocol you build on top of the link.

To see why you need it, look at a link that has none. Board A sends a 6-byte reading every 100 ms over a UART, and board B reads 6 bytes in a loop. This works until noise causes one byte to be lost.

From then on, B's count is off by one. Every reading it decodes is made of the tail of one message and the head of the next. B never recovers, and every value is plausible enough that nothing looks broken. Without framing, one lost byte breaks the link permanently.

So a framing scheme has to answer three questions:

1. Where does a message **start**?
2. Where does it **end**?
3. After an error, how does the receiver **find the next start**? This is called **resynchronisation**.

The third is the one beginners leave out. A link that can resynchronise glitches and then recovers. A link that can't stops working after the first error.

## Four ways to mark boundaries
**1. Time gaps.** Here a message is whatever arrives between two silences. Modbus RTU does this: its frames are separated by at least 3.5 character times of idle line. It adds no overhead, and the receiver resynchronises at every gap. The cost is that it needs precise timing, and anything that inserts delays (a USB adapter, an operating-system buffer, a radio link) destroys the gaps.

**2. Delimiters in text.** Here messages are lines ending in \`\\n\`. GPS receivers do this (their NMEA sentences start with \`$\` and end with CR LF), and so do AT-command modems. Text lines are easy to read in a terminal and easy to resynchronise on.

It works because the payload is restricted to printable characters, so the line ending can never appear inside it. That restriction is also the cost: binary data has to be converted to hex, which roughly doubles its size, or to Base64, which adds about a third.

**3. Delimiters with byte stuffing.** With a binary payload, whatever value you pick as the delimiter will eventually appear inside the data. **Byte stuffing** rewrites the payload so that it can't. Two schemes are common:

- **SLIP** (RFC 1055) ends every frame with the byte 0xC0, which it calls END. Inside the data, 0xC0 is replaced by the two bytes 0xDB 0xDC, and 0xDB itself is replaced by 0xDB 0xDD. It's simple, but in the worst case it doubles the frame.
- **COBS** (consistent overhead byte stuffing) removes all 0x00 bytes so that 0x00 can be the delimiter. It replaces each zero with a count of how many non-zero bytes follow before the next zero. The overhead is fixed and small: one byte per 254, whatever the data.

With either scheme, resynchronisation is trivial and certain: the receiver waits for the next delimiter. A delimiter can never be data.

**4. Start marker plus length.** Here the frame is a start-of-frame byte, then a length field, then that many bytes. The payload isn't transformed at all, and the receiver knows in advance how much to expect.

The weakness is that the start byte *can* occur inside the payload, so a receiver that is out of step may lock onto a false start. What exposes a false start is a check value computed over the frame, which is the subject of the next lesson. When the check fails, the parser has to hunt for a start byte again.`,
      {
        t: 'figure',
        caption:
          'What one lost byte does to a receiver that counts fixed 6-byte messages: from then on, every reading it decodes is built from two messages.',
        svg: '<svg viewBox="0 0 640 230" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14"><text x="10" y="62" text-anchor="start" fill="currentColor">sent</text><text x="10" y="152" text-anchor="start" fill="currentColor">B reads</text><rect x="100" y="40" width="40" height="34" fill="var(--sig1)" fill-opacity="0.2" stroke="currentColor"/><text x="120" y="62" text-anchor="middle" fill="currentColor">A1</text><rect x="144" y="40" width="40" height="34" fill="var(--sig1)" fill-opacity="0.2" stroke="currentColor"/><text x="164" y="62" text-anchor="middle" fill="currentColor">A2</text><rect x="188" y="40" width="40" height="34" fill="var(--sig1)" fill-opacity="0.2" stroke="currentColor"/><text x="208" y="62" text-anchor="middle" fill="currentColor">A3</text><rect x="232" y="40" width="40" height="34" fill="none" stroke="var(--bad)" stroke-dasharray="4 3"/><text x="252" y="62" text-anchor="middle" fill="currentColor">A4</text><text x="252" y="96" text-anchor="middle" fill="currentColor">lost</text><rect x="276" y="40" width="40" height="34" fill="var(--sig1)" fill-opacity="0.2" stroke="currentColor"/><text x="296" y="62" text-anchor="middle" fill="currentColor">A5</text><rect x="320" y="40" width="40" height="34" fill="var(--sig1)" fill-opacity="0.2" stroke="currentColor"/><text x="340" y="62" text-anchor="middle" fill="currentColor">A6</text><rect x="364" y="40" width="40" height="34" fill="var(--sig2)" fill-opacity="0.2" stroke="currentColor"/><text x="384" y="62" text-anchor="middle" fill="currentColor">B1</text><rect x="408" y="40" width="40" height="34" fill="var(--sig2)" fill-opacity="0.2" stroke="currentColor"/><text x="428" y="62" text-anchor="middle" fill="currentColor">B2</text><rect x="452" y="40" width="40" height="34" fill="var(--sig2)" fill-opacity="0.2" stroke="currentColor"/><text x="472" y="62" text-anchor="middle" fill="currentColor">B3</text><rect x="496" y="40" width="40" height="34" fill="var(--sig2)" fill-opacity="0.2" stroke="currentColor"/><text x="516" y="62" text-anchor="middle" fill="currentColor">B4</text><rect x="540" y="40" width="40" height="34" fill="var(--sig2)" fill-opacity="0.2" stroke="currentColor"/><text x="560" y="62" text-anchor="middle" fill="currentColor">B5</text><rect x="584" y="40" width="40" height="34" fill="var(--sig2)" fill-opacity="0.2" stroke="currentColor"/><text x="604" y="62" text-anchor="middle" fill="currentColor">B6</text><rect x="100" y="130" width="40" height="34" fill="var(--sig1)" fill-opacity="0.2" stroke="currentColor"/><text x="120" y="152" text-anchor="middle" fill="currentColor">A1</text><rect x="144" y="130" width="40" height="34" fill="var(--sig1)" fill-opacity="0.2" stroke="currentColor"/><text x="164" y="152" text-anchor="middle" fill="currentColor">A2</text><rect x="188" y="130" width="40" height="34" fill="var(--sig1)" fill-opacity="0.2" stroke="currentColor"/><text x="208" y="152" text-anchor="middle" fill="currentColor">A3</text><rect x="232" y="130" width="40" height="34" fill="var(--sig1)" fill-opacity="0.2" stroke="currentColor"/><text x="252" y="152" text-anchor="middle" fill="currentColor">A5</text><rect x="276" y="130" width="40" height="34" fill="var(--sig1)" fill-opacity="0.2" stroke="currentColor"/><text x="296" y="152" text-anchor="middle" fill="currentColor">A6</text><rect x="320" y="130" width="40" height="34" fill="var(--sig2)" fill-opacity="0.2" stroke="currentColor"/><text x="340" y="152" text-anchor="middle" fill="currentColor">B1</text><rect x="364" y="130" width="40" height="34" fill="var(--sig2)" fill-opacity="0.2" stroke="currentColor"/><text x="384" y="152" text-anchor="middle" fill="currentColor">B2</text><rect x="408" y="130" width="40" height="34" fill="var(--sig2)" fill-opacity="0.2" stroke="currentColor"/><text x="428" y="152" text-anchor="middle" fill="currentColor">B3</text><rect x="452" y="130" width="40" height="34" fill="var(--sig2)" fill-opacity="0.2" stroke="currentColor"/><text x="472" y="152" text-anchor="middle" fill="currentColor">B4</text><rect x="496" y="130" width="40" height="34" fill="var(--sig2)" fill-opacity="0.2" stroke="currentColor"/><text x="516" y="152" text-anchor="middle" fill="currentColor">B5</text><rect x="540" y="130" width="40" height="34" fill="var(--sig2)" fill-opacity="0.2" stroke="currentColor"/><text x="560" y="152" text-anchor="middle" fill="currentColor">B6</text><rect x="584" y="130" width="40" height="34" fill="var(--sig3)" fill-opacity="0.2" stroke="currentColor"/><text x="604" y="152" text-anchor="middle" fill="currentColor">C1</text><path d="M100 172 V180 H360 V172" fill="none" stroke="currentColor"/><text x="230.0" y="200" text-anchor="middle" fill="currentColor">reading 1: mixes two messages</text><path d="M364 172 V180 H624 V172" fill="none" stroke="currentColor"/><text x="494.0" y="200" text-anchor="middle" fill="currentColor">reading 2: mixes two messages</text><text x="10" y="24" text-anchor="start" fill="currentColor">Each message is 6 bytes; one byte is lost on the wire.</text></svg>',
      },
      {
        t: 'check',
        questions: [
          {
            q: 'Your board sends binary readings to a PC through a USB-serial adapter, which passes bytes on in bursts with variable delays. Which way of marking boundaries stops being reliable?',
            kind: 'arch',
            choices: [
              {
                t: 'Time gaps between frames',
                ok: true,
                why: 'The adapter adds and removes pauses of its own, so the silences the receiver sees no longer match the ones the sender left.',
              },
              {
                t: 'COBS with a 0x00 delimiter',
                why: 'The delimiter is a byte value in the stream. Delaying bytes does not change their values, so the receiver still finds every boundary.',
              },
              {
                t: 'A start byte followed by a length',
                why: 'The receiver counts bytes after the start marker, and a count is not affected by how the bytes were spaced in time.',
              },
              {
                t: 'Text lines ending in a newline',
                why: 'A newline is still a newline however late it arrives. The cost of this choice is converting binary data to text, not lost boundaries.',
              },
            ],
          },
          {
            q: 'A SLIP sender has the data bytes `41 C0 DB`. Which bytes go on the wire, including the END byte?',
            kind: 'code',
            choices: [
              {
                t: '41 DB DC DB DD C0',
                ok: true,
                why: 'Each 0xC0 in the data becomes DB DC and each 0xDB becomes DB DD, so the only C0 left on the wire is the END byte that closes the frame.',
              },
              {
                t: '41 C0 DB C0',
                why: 'The data byte 0xC0 goes out unchanged here, so the receiver would end the frame after the first data byte.',
              },
              {
                t: '41 DB DC DB C0',
                why: 'The 0xDB in the data has been left as it is. A receiver treats a bare DB as the start of an escape pair, so it misreads what follows.',
              },
              {
                t: '41 DB DD DB DC C0',
                why: "The two escape pairs are in the wrong order. Decoding this gives 41 DB C0, with the two data bytes in each other's places.",
              },
            ],
          },
        ],
      },
      {
        t: 'ascii',
        caption:
          'COBS worked on two examples. Read each code byte as "the next zero (or the end) is this many bytes ahead".',
        text: `raw:      11 22 00 33
encoded:  03 11 22 02 33  00
          |        |      +-- frame delimiter (the only zero on the wire)
          |        +-- 2: one data byte follows, then the end of the frame
          +-- 3: two data bytes follow, then there was a zero

raw:      11 00 00 00
encoded:  02 11 01 01 01  00`,
      },
      {
        t: 'code',
        lang: 'c',
        status: 'host-tested',
        caption:
          'A COBS encoder and decoder with a self-test (compiled with gcc -Wall -Wextra -std=c11 and run; it prints "COBS vectors and round trips pass")',
        code: COBS_REF,
        explain: [
          {
            lines: '10-26',
            md: "The encoder can't write a code byte until it knows how long the current run is. So it leaves a hole in the output (`code_at`) for that byte, and fills the hole in when it meets a zero or the end. `code` counts the non-zero bytes written since the hole, plus one.",
          },
          {
            lines: '19-22',
            md: 'What if there is no zero for a long time? A run of 254 non-zero bytes fills the code byte to 0xFF, which means "254 data bytes follow and there was **no** zero". A new run then starts. This is where the overhead of one byte per 254 comes from.',
          },
          {
            lines: '34-35',
            md: 'The decoder rejects a code that is zero, or that points past the end of the buffer, **before** it copies anything. If a decoder trusts the code byte, the first corrupted frame makes it read past the end of its buffer (a buffer over-read).',
          },
          {
            lines: '37',
            md: "A zero inside the encoded data can only mean corruption or a mis-detected frame boundary. The decoder rejects the frame here. It doesn't try to guess what was meant.",
          },
        ],
      },
      {
        t: 'worked',
        title: 'COBS-encoding a packet that ends in a zero',
        problem:
          'Encode the 6-byte packet `45 2A 00 00 17 00` with COBS and add the frame delimiter, then decode your result to check it. This case differs from the figure above in two ways: two zeros in a row, and a zero as the very last data byte.',
        steps: [
          {
            ask: 'How do you split the packet before choosing any code bytes?',
            md: 'Treat every 0x00 as the end of a run, and the end of the packet as one more run end. The runs are `45 2A` (ended by the first zero), an empty run (ended by the second zero), `17` (ended by the third zero), and an empty run at the end of the packet.',
          },
          {
            ask: 'What code byte does each run get?',
            md: "A run's code is its length plus one. `45 2A` gets 0x03, the empty run gets 0x01, `17` gets 0x02, and the empty final run gets 0x01.",
          },
          {
            ask: 'What goes on the wire?',
            md: 'Each code is followed by its run: `03 45 2A 01 02 17 01`, then the delimiter `00`. That is 8 bytes on the wire for 6 bytes of data, and the only zero is the delimiter.',
          },
          {
            ask: 'How do you confirm that it decodes back to the original?',
            md: '03: copy `45 2A`, then write a zero because more codes follow. 01: copy nothing, write a zero. 02: copy `17`, write a zero. 01: this is the last code, so it copies nothing and adds no zero. You get `45 2A 00 00 17 00`, the original 6 bytes. Passing the packet through `cobs_encode` and `cobs_decode` above gives the same bytes.',
          },
        ],
        takeaway:
          'The frame is `03 45 2A 01 02 17 01 00`. Split at the zeros, give each run the code "length plus one", and remember that the end of the packet closes a run too. Decoding by hand like this is how you check an encoder before you trust it on a link.',
      },
      `## What goes inside a frame
Marking the boundaries is half of the design. The other half is deciding what the frame carries besides the data. Here is a typical binary frame, the kind you'll design in Lab B:`,
      {
        t: 'ascii',
        caption: 'A length-prefixed frame. The numbers along the top are byte offsets.',
        text: `  0      1      2      3      4      5 ... 4+LEN   5+LEN  6+LEN
+------+------+------+------+------+-------------+------+------+
| SOF  | VER  | TYPE | SEQ  | LEN  |   PAYLOAD   |   CRC-16    |
| 0x7E |      |      |      |      |  LEN bytes  |  hi  |  lo  |
+------+------+------+------+------+-------------+------+------+
        \\________________ covered by the CRC ___/`,
      },
      `Going through the fields from left to right:

- **SOF** (start of frame): a fixed byte for the receiver to hunt for.
- **VER**: the protocol version. Spending one byte on it now saves a painful migration later, because a receiver can reject, or adapt to, frames from newer firmware instead of misreading them.
- **TYPE**: what the message is. This tells the receiver how to interpret the payload.
- **SEQ**: a sequence number. It lets a reply be matched to its request, and it lets a receiver notice lost or repeated frames.
- **LEN**: how many payload bytes follow.
- **PAYLOAD**: the data itself.
- **CRC**: a check computed over everything after SOF.

### Endianness: which byte goes first on the wire
As soon as a field is wider than one byte, there is a question the frame diagram doesn't answer: which byte is sent first? The value 0x1234 can be sent as 12 34, most significant byte first. That order is called **big-endian**, or network order. It can also be sent as 34 12, which is **little-endian**.

Neither order is better. The bug is leaving it unstated, so write the byte order in the protocol document.

Also, never rely on the CPU's own order by copying a struct onto the wire. The layout of a C struct (its padding, alignment and byte order) belongs to the compiler and the CPU, and your protocol has no control over it. Serialise field by field with shifts instead:

\`buf[0] = (uint8_t)(v >> 8); buf[1] = (uint8_t)v;\` &nbsp; and &nbsp; \`v = (uint16_t)((buf[0] << 8) | buf[1]);\`

The shifts work on the value, whatever order the CPU stores it in, so that code produces the same bytes on every machine.`,
      {
        t: 'widget',
        name: 'endianness',
        props: { value: 0x12345678 },
        caption: 'Look at the same 32-bit value laid out in both byte orders, then do the network-order task.',
      },
      {
        t: 'check',
        questions: [
          {
            q: 'A sender puts 500 (0x01F4) on the wire in network order. The receiver decodes it with `v = (uint16_t)(buf[0] | (buf[1] << 8));`. What value does the receiver get?',
            kind: 'code',
            choices: [
              {
                t: '0xF401',
                ok: true,
                why: 'The bytes arrive as 01 F4, and this line treats the first byte as the low one, so 0xF4 ends up in the high byte. The reading is 62465 instead of 500.',
              },
              {
                t: '0x01F4',
                why: 'Getting 0x01F4 back needs the first byte shifted up by 8. This line shifts the second byte instead.',
              },
              {
                t: '0x00F4',
                why: 'Both bytes are ORed into the result and neither is discarded, so the value cannot be a single byte.',
              },
            ],
          },
        ],
      },
      `### TLV: fields that describe themselves
A fixed layout like the one above is awkward when you expect messages to gain new optional fields over time. For that case, encode each field as **type, length, value** (TLV): a tag byte, a length byte, then the data.

The benefit shows when a receiver meets a tag it doesn't know. It reads the length and skips that many bytes, so old firmware keeps working with new messages. The cost is two bytes per field, and a parser that must check every length against the number of bytes remaining.

## Why the receiver has to be a state machine
Bytes arrive one at a time, in an interrupt or a polling loop, and a frame may be split across any number of reads. So you can't write the parser as "read the header, then read the payload". It has to remember where it is in the frame between one byte and the next.

A piece of code that works this way is a **state machine**. It has one state per part of the frame. Each byte that comes in is handled according to the current state and causes at most one transition to another state.`,
      {
        t: 'widget',
        name: 'state-machine',
        props: { machine: 'uart-parser' },
        caption:
          'Feed the parser bytes one at a time and watch the state change. Try a frame with a wrong check byte, then a byte of garbage before the SOF.',
      },
      {
        t: 'predict',
        q: 'A receiver uses SOF + LEN + payload + checksum framing with a 16-byte payload buffer. Noise corrupts a LEN byte from 0x04 to 0xC4 (196). The parser has no length check and no timeout. What happens next?',
        choices: [
          {
            t: 'It writes 196 bytes into the 16-byte buffer and swallows the following frames',
            ok: true,
            why: 'The parser believes whatever length it is given. It keeps storing bytes past the end of the buffer, and it treats the next several real frames as payload of the damaged one.',
          },
          {
            t: 'The checksum fails at the end, so the frame is dropped and no harm is done',
            why: 'The parser only looks at the checksum after it has stored the number of bytes the length claimed. The damage happens before it gets that far.',
          },
          {
            t: 'It ignores the frame, because 196 is larger than any valid length',
            why: 'Nothing in the parser as described compares the length with a limit. A value only counts as invalid if some code checks it.',
          },
        ],
        reveal:
          "You get two failures at once: a buffer overflow and a long loss of synchronisation. The fix for the first is to validate the length **the moment it arrives**, before it's used as a count. The fix for the second is an inter-byte **timeout**, so that a frame which never completes can't hold the parser in a middle state for ever. Keep in mind that noise isn't the only thing that can set a length field. An attacker can set it too. This exact bug is a classic firmware vulnerability, and the security section returns to it.",
      },
      {
        t: 'widget',
        name: 'packet-explorer',
        props: { challenge: 'find-length-bug' },
        caption: 'Here a receiver trusts LEN. Make it write past its buffer, then choose the fix that closes the hole.',
      },
      `## Getting back in step after garbage
When the parser detects an error (a bad length, a bad check or a timeout), it has to get back in step with the sender. Four rules make that work:

1. **Go back to hunting for SOF** after any error. Never assume the next byte starts a frame.
2. **Reset on silence.** If no byte arrives for longer than a frame could possibly take, return to the hunting state. This also cleans up after a sender that reset in the middle of a frame.
3. **Never trust a field before the check passes**, with one exception that exists to bound the work: the length must be range-checked immediately. Everything else waits for the CRC.
4. **Count what you drop.** Counters for bad checks, bad lengths and skipped bytes cost a few bytes of RAM, and they turn "it sometimes glitches" into a number you can watch.

Even with these rules, a start marker plus length has a limit. A false SOF inside a payload can make the parser consume the beginning of the next real frame while it finds out. It will lose a frame or two and then recover. Protocols that can't afford that use byte stuffing, where a delimiter is never ambiguous.

In the exercise below you'll build a parser of this kind. Its frame format is deliberately small: SOF 0x7E, a LEN byte (1 to 8), LEN payload bytes, and a check byte equal to the sum of LEN and all payload bytes modulo 256.`,
      {
        t: 'check',
        questions: [
          {
            q: 'The parser described above receives `7E 03 41 42`, then 50 ms of silence (the sender reset), then a good frame `7E 02 6F 6B DC`. It has no silence reset. What does it print?',
            kind: 'code',
            choices: [
              {
                t: '`BAD`',
                ok: true,
                why: 'It is still waiting for a third payload byte, so it takes 7E as that byte and 02 as the check. 03 + 41 + 42 + 7E = 0x104, which keeps 0x04, so it prints BAD. It then hunts past 6F 6B DC without finding a 7E, and the good frame is lost.',
              },
              {
                t: '`BAD`, then `[ok]`',
                why: "After the failed check the parser hunts for 0x7E, but the second frame's 7E has already been used up as a payload byte.",
              },
              {
                t: '`[ok]`',
                why: 'The parser has no way to know the first frame was abandoned. Without a silence reset it is still in the payload state when the second frame starts.',
              },
              {
                t: '`LEN`',
                why: 'The length byte 03 is in range, so the length test passes. The damage only shows up later, at the check.',
              },
            ],
          },
          {
            q: "A TLV parser has read a field's tag (0x09, which it does not know) and its length byte (7). Only 5 bytes of the message remain. What should it do?",
            kind: 'security',
            choices: [
              {
                t: 'Reject the whole message',
                ok: true,
                why: 'The field claims more bytes than exist. Skipping it would move the read position 2 bytes past the end of the message, so a length that does not fit makes the message malformed, whatever the tag.',
              },
              {
                t: 'Skip 7 bytes and read the next tag',
                why: 'Skipping an unknown field is right when its length fits. Here it would read beyond the data that was received.',
              },
              {
                t: 'Treat tag 0x09 as the end of the message',
                why: 'An unknown tag carries no meaning for this parser. Guessing that it marks the end would silently drop any fields that follow in valid messages.',
              },
              {
                t: "Take the 5 bytes as the field's value",
                why: 'Accepting a shorter value than the length claims means the parser and the sender now disagree about where each field starts.',
              },
            ],
          },
        ],
      },
      {
        t: 'widget',
        name: 'c-lab',
        title: 'Write a frame parser',
        props: {
          title: 'A resynchronising frame parser',
          prompt: `Bytes arrive on the Bench-MCU UART. Complete \`on_byte\` so that it recognises frames of the form

\`0x7E | LEN | payload (LEN bytes) | CHECK\`

where LEN is 1 to 8 and CHECK is the sum of LEN and every payload byte, modulo 256. The payload is ASCII text.

- For each valid frame print the payload in square brackets on its own line: \`[hi]\`
- If LEN is 0 or greater than 8, print \`LEN\` and go back to hunting for 0x7E.
- If CHECK is wrong, print \`BAD\` and go back to hunting.
- Bytes received while hunting that are not 0x7E are ignored silently.

\`main\` already polls the UART and passes each byte to \`on_byte\`.`,
          starter: String.raw`#include <stdint.h>
#include <stdio.h>

#define SOF      0x7E
#define MAX_LEN  8

enum state { WAIT_SOF, WAIT_LEN, IN_PAYLOAD, WAIT_CHECK };

static enum state st = WAIT_SOF;
static uint8_t buf[MAX_LEN + 1];      /* +1 for the terminating 0 */
static uint8_t len, idx, sum;

void on_byte(uint8_t b)
{
    switch (st) {
    case WAIT_SOF:
        if (b == SOF) st = WAIT_LEN;
        break;
    case WAIT_LEN:
        /* TODO: reject a bad length, otherwise remember it and start the sum */
        break;
    case IN_PAYLOAD:
        /* TODO: store the byte, add it to the sum, move on after LEN bytes */
        break;
    case WAIT_CHECK:
        /* TODO: compare, print, and return to WAIT_SOF */
        break;
    }
}

int main(void)
{
    UART_CTRL = UART_CTRL | 1u;
    for (;;) {
        if (UART_STATUS & UART_RX_AVAIL) {
            on_byte((uint8_t)UART_DATA);
        }
    }
    return 0;
}
`,
          solution: String.raw`#include <stdint.h>
#include <stdio.h>

#define SOF      0x7E
#define MAX_LEN  8

enum state { WAIT_SOF, WAIT_LEN, IN_PAYLOAD, WAIT_CHECK };

static enum state st = WAIT_SOF;
static uint8_t buf[MAX_LEN + 1];
static uint8_t len, idx, sum;

void on_byte(uint8_t b)
{
    switch (st) {
    case WAIT_SOF:
        if (b == SOF) st = WAIT_LEN;
        break;
    case WAIT_LEN:
        if (b == 0 || b > MAX_LEN) {
            puts("LEN");
            st = WAIT_SOF;
        } else {
            len = b; idx = 0; sum = b;
            st = IN_PAYLOAD;
        }
        break;
    case IN_PAYLOAD:
        buf[idx] = b;
        idx++;
        sum = (uint8_t)(sum + b);
        if (idx == len) st = WAIT_CHECK;
        break;
    case WAIT_CHECK:
        if (b == sum) {
            buf[len] = 0;
            printf("[%s]\n", (char *)buf);
        } else {
            puts("BAD");
        }
        st = WAIT_SOF;
        break;
    }
}

int main(void)
{
    UART_CTRL = UART_CTRL | 1u;
    for (;;) {
        if (UART_STATUS & UART_RX_AVAIL) {
            on_byte((uint8_t)UART_DATA);
        }
    }
    return 0;
}
`,
          tests: [
            { name: 'one valid frame', uartRx: frame('hi'), ticks: 1500, stdout: '[hi]\n' },
            {
              name: 'garbage before the frame, then a frame with a wrong check byte',
              uartRx: 'xx' + frame('hi') + '\x7E\x02ok\x00',
              ticks: 2500,
              stdout: '[hi]\nBAD\n',
            },
            {
              name: 'an oversized length must not be believed; the next frame still decodes',
              uartRx: '\x7E\xC8' + frame('bench'),
              ticks: 2500,
              stdout: 'LEN\n[bench]\n',
            },
            {
              name: 'two frames back to back',
              uartRx: frame('a') + frame('12345678'),
              ticks: 3500,
              stdout: '[a]\n[12345678]\n',
            },
            {
              name: 'a zero length is rejected too; the next frame still decodes',
              uartRx: '\x7E\x00' + frame('ok'),
              ticks: 2500,
              stdout: 'LEN\n[ok]\n',
            },
            {
              name: 'after a bad check byte the parser hunts again and decodes the next frame',
              uartRx: '\x7E\x02ok\x00' + frame('go'),
              ticks: 2500,
              stdout: 'BAD\n[go]\n',
            },
            {
              name: 'a payload byte equal to 0x7E is data, not a new start',
              uartRx: frame('a~b'),
              ticks: 2500,
              stdout: '[a~b]\n',
            },
          ],
          hints: [
            'For each state ask two questions: what must I remember from this byte, and which state comes next? Start with the error paths: where must *every* one of them lead?',
            'In `WAIT_LEN`, test the length first. Only if it is in range do you set `len = b; idx = 0; sum = b;` and move to `IN_PAYLOAD`.',
            'In `IN_PAYLOAD`: `buf[idx++] = b; sum = (uint8_t)(sum + b);` then, when `idx == len`, go to `WAIT_CHECK`.',
            'In `WAIT_CHECK`: if `b == sum`, write a 0 at `buf[len]` and print with `printf("[%s]\\n", (char *)buf)`. Either way, the next state is `WAIT_SOF`.',
          ],
          explain:
            'Every path out of an error leads back to `WAIT_SOF`, and the length is judged before it is ever used as a count, so no input can make `idx` pass the end of `buf`. What this parser still lacks is the inter-byte timeout: a frame that stops halfway leaves it waiting in `IN_PAYLOAD`. Lab B adds that with a reset call.',
        },
      },
      {
        t: 'exercise',
        prompt:
          'A frame format is: SOF (1 byte), LEN (1 byte), payload, CRC-16 (2 bytes). The link is a UART at 115200 baud, 8N1. How many milliseconds does a frame with a 60-byte payload take to transmit?',
        hints: [
          'Start by counting every byte in the frame: total bytes = 1 + 1 + 60 + 2.',
          'That makes 64 bytes, and in 8N1 each byte takes 10 bits on the wire.',
          'So you have 640 bits to send at 115 200 bits per second.',
        ],
        solution:
          "The frame is 64 bytes, and 64 bytes × 10 bits = 640 bits. At 115 200 bits per second that takes 640 / 115 200 = 5.56 ms. You'll use this number to set your timeouts. An inter-byte timeout must exceed one byte time (87 µs) by a healthy factor. A response timeout must exceed the request time plus the responder's processing time plus the response time.",
        answer: { type: 'number', value: 5.56, tol: 0.1, unit: 'ms' },
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Sending a struct',
        md: 'Calling `uart_write_bytes(port, &msg, sizeof msg)` on a C struct works between two identical boards running the same compiler. It breaks when either end changes. A different CPU pads the struct differently or orders the bytes the other way, or a new field shifts every offset. At that point your protocol is "whatever this compiler does". Define the wire format in a document, byte by byte, and write explicit encode and decode functions for it.',
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Which framing should you choose?',
        md: `- **People will read it and speed is unimportant** → text lines. You can debug them with any terminal.
- **Binary, over a UART or anything stream-like, and it must recover instantly** → COBS or SLIP plus a CRC. The delimiter is never ambiguous.
- **Binary, simple, and losing a frame or two now and then is acceptable** → start marker + length + CRC, with strict length checks and a timeout.
- **A reliable transport already gives you message boundaries** (CAN frames, USB HID reports) → you need no framing, but you still want type, sequence and version fields.`,
      },
      `## A harder case: the update that hangs at 37 %
Here is a failure to diagnose with what you now know. A firmware update protocol sends 1 KiB data blocks over a UART using SOF + 16-bit length + payload + CRC-32. The observed failure is an update that hangs at 37 % and needs a power cycle.

Try to work out a mechanism before you read on.

Start with the length field. If it gets corrupted, it can claim up to 65 535 bytes. If the parser accepts any 16-bit length, it now waits for some 64 kB that will never come in one piece.

Now look at the sender. It gets no acknowledgement, so it retries the same 1 KiB block. The receiver swallows each retry as payload, and it would take about sixty retries to fill what it's waiting for. If the sender gives up after a few retries, both sides wait for ever.

The fixes are the rules from this lesson:

- Reject any length above the largest block the protocol defines.
- Reset the parser when the line is idle for longer than a byte or two.
- Bound the number of retries, and send an explicit abort message so that the failure is reported instead of hanging.

Each rule costs a few lines of code.`,
      {
        t: 'worked',
        title: 'Setting the limits for the update protocol',
        problem:
          'Take the firmware update protocol from the case above: SOF (1 byte), a 16-bit length, a payload of at most 1024 bytes, and a CRC-32 (4 bytes), at 115200 baud, 8N1. Work out the length limit, the time of the longest legal frame, an inter-byte timeout and a retry budget. The 1 ms timeout, the 200 ms reply allowance and the 3 retries are illustrative choices, not values from a standard.',
        steps: [
          {
            ask: 'Which length values must the parser refuse, and when?',
            md: 'Any LEN above 1024 is refused **as soon as the second length byte arrives**, before a single payload byte is stored. That one comparison removes the 64 kB wait from the case above.',
          },
          {
            ask: 'How long does the longest legal frame take on the wire?',
            md: "1 + 2 + 1024 + 4 = 1031 bytes. At 10 bits per byte that is 10 310 bits, and 10 310 / 115 200 = **89.5 ms**. A sender that waits for an acknowledgement must allow at least this, plus the receiver's processing time.",
          },
          {
            ask: 'How long should the receiver tolerate silence between two bytes of one frame?',
            md: 'One byte takes 10 / 115 200 s = **86.8 µs**. The timeout must exceed that by a healthy factor, so that a slightly late byte is not mistaken for an abandoned frame. 1 ms is about 11.5 byte times. If a USB adapter or an operating system sits in the path, measure the gaps it really produces before you settle on the value.',
          },
          {
            ask: 'At worst, how long does a failing block take before the sender reports it?',
            md: 'With 200 ms allowed for each reply and 3 retries after the first attempt, the sender spends at most 4 × (89.5 ms + 200 ms) = **1158 ms** on one block and then sends an abort. The update fails with a message after about a second, instead of hanging until someone cuts the power.',
          },
        ],
        takeaway:
          'Refuse LEN > 1024 on arrival, reset after 1 ms of silence, and abort after about 1.16 s. Every limit follows from the frame format and the bit rate, so you can derive the same set for any protocol you design.',
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: changing an update protocol',
        md: "A bug in the parser of a field-update protocol can leave a device unable to receive the fix for that bug. Test a new parser on a development unit first, and feed it the bad cases from this lesson (oversized lengths, wrong checks, frames cut off halfway) before any good frame. Keep a known-good image and a way to load it that does not depend on the new parser. Use the version field so that old and new firmware recognise each other's frames, and roll the change out to a few devices before the rest.",
      },
      {
        t: 'refs',
        items: [
          {
            title: 'RFC 1055: SLIP',
            url: 'https://www.rfc-editor.org/rfc/rfc1055',
            note: 'The original description of SLIP framing. It is two pages long and includes C code. URL not load-tested from this environment.',
          },
        ],
      },
    ],
    quiz: [
      {
        q: 'A receiver reads fixed 6-byte messages from a UART with no framing. One byte is lost. What happens to the following messages?',
        kind: 'concept',
        choices: [
          {
            t: 'Every later message is assembled from parts of two messages, indefinitely',
            ok: true,
            why: 'Nothing marks a boundary, so the receiver keeps counting in sixes from its shifted position and never realigns.',
          },
          {
            t: 'Only the message containing the lost byte is affected; the next one starts cleanly',
            why: "For that to happen, the receiver would have to find the start of the next message. That takes a marker, a gap or a check, and this receiver doesn't have any of them.",
          },
          {
            t: 'The UART reports a framing error and the driver realigns on the next message',
            why: 'A UART framing error is about the stop bit of a single byte. The UART has no idea where your multi-byte messages begin.',
          },
        ],
      },
      {
        q: 'Why does byte stuffing (SLIP, COBS) give more certain resynchronisation than a start byte plus a length field?',
        kind: 'concept',
        choices: [
          {
            t: 'The delimiter value never appears inside an encoded frame',
            ok: true,
            why: 'The encoding removes the delimiter value from the data, so seeing it always means a boundary. With start+length, the start value can legitimately occur in a payload and be mistaken for a boundary.',
          },
          {
            t: 'Stuffed frames are shorter, so fewer of them are hit by noise',
            why: 'Stuffing adds bytes, so stuffed frames are longer. That overhead is the price of what stuffing gives you, which is an unambiguous boundary.',
          },
          {
            t: 'Stuffing includes error detection, so a damaged frame is recognised at once',
            why: 'Stuffing only reshapes the data so that a delimiter can be used. To detect corrupted content you still need a checksum or CRC.',
          },
        ],
      },
      {
        q: 'COBS-encode the two bytes `00 41`. What goes on the wire, including the delimiter?',
        kind: 'code',
        choices: [
          {
            t: '01 02 41 00',
            ok: true,
            why: 'The first code is 1, because a zero comes immediately. The second code is 2, because one data byte follows before the end. Then comes the delimiter.',
          },
          {
            t: '02 41 01 00',
            why: 'Decode that and you get 41 00. The zero and the data byte have changed places.',
          },
          {
            t: '00 41 00',
            why: "The encoded frame can't contain a zero. If it did, the receiver would end the frame at the first byte.",
          },
        ],
      },
      {
        q: 'A protocol sends a 16-bit sensor value by copying a C `uint16_t` to the wire with `memcpy`. It is moved from a little-endian MCU to a big-endian one at one end only. What is the effect?',
        kind: 'code',
        choices: [
          {
            t: 'The two bytes are read in swapped order: 0x0102 becomes 0x0201',
            ok: true,
            why: "memcpy puts the bytes on the wire in the CPU's memory order. The two CPUs disagree about which of the two bytes is the most significant.",
          },
          {
            t: 'Nothing changes, because memcpy preserves the value on any CPU',
            why: 'What memcpy preserves is the bytes in memory order, and that order is the thing that differs between the two machines.',
          },
          {
            t: 'The bits within each byte are reversed, so 0x01 becomes 0x80',
            why: 'Endianness is about the order of whole bytes. The bits inside each byte keep their significance.',
          },
        ],
      },
      {
        q: 'In a frame parser, when must the LEN field be range-checked?',
        kind: 'security',
        choices: [
          {
            t: 'Immediately when it is received, before any payload byte is stored',
            ok: true,
            why: 'The length controls how many bytes get written. If you check it any later, the overflow has already happened.',
          },
          {
            t: 'After the CRC has been verified, since an unverified field should not be acted on',
            why: 'The CRC arrives after the payload. If you wait for it, you have already stored an unchecked number of bytes.',
          },
          {
            t: 'It need not be checked if the CRC is strong enough',
            why: 'A CRC detects accidental corruption, and only after the fact. Anyone building a malicious frame can attach a correct CRC to an oversized length.',
          },
        ],
      },
      {
        q: 'What is the purpose of a version field in a frame header?',
        kind: 'arch',
        choices: [
          {
            t: 'So a receiver can recognise a layout it does not understand and reject it cleanly',
            ok: true,
            why: 'Devices in the field run a mix of firmware versions. With an explicit version, a silent misread becomes a clean mismatch that the receiver can report.',
          },
          {
            t: 'To detect transmission errors in the header before the payload is read',
            why: 'Detecting errors is the job of the check field. A version byte can be corrupted like any other byte.',
          },
          {
            t: 'To order frames so that duplicates and losses can be detected and discarded',
            why: "Ordering and duplicate detection use the sequence number, which changes with every frame. The version stays the same for a given firmware, so it can't tell frames apart.",
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ 10
  {
    id: 'proto-crc',
    title: 'Checksums and CRC',
    minutes: 50,
    summary:
      'What a sum, an XOR and a CRC each catch, how you compute a CRC by hand, why the name "CRC-16" doesn\'t tell you enough to implement one, and what none of these checks protect against.',
    skills: ['proto-crc'],
    blocks: [
      `## What an error check is for
The last lesson gave the receiver a way to find a frame. It still has no way to tell whether the bytes inside arrived as they were sent. A link can deliver a frame with bits flipped, and a receiver with no check acts on the damaged data.

Take a motor controller that receives the bytes \`7E 03 A1 B2 C3 …\` over a cable that runs past a relay. Once in a while it will receive one bit flipped, and without a check it acts on a wrong speed.

An **error check** is a few extra bytes that let the receiver detect a damaged frame. The design choice is which check to add.

All such schemes work the same way. The sender computes a short value from the message and appends it. The receiver recomputes the value from what it received and compares the two.

A mismatch proves the frame is damaged. A match does **not** prove it is intact: with an n-bit check, roughly one random corruption in 2ⁿ slips through. Where the schemes differ is in which errors they are *guaranteed* to catch.

## The simple checks: sum, XOR and Fletcher
**Additive checksum.** Add all the bytes and keep the low 8 bits. It's cheap, and it catches any single-bit error. It misses three things: two errors that cancel (one byte +1, another −1), bytes arriving in the wrong **order** (addition doesn't care about order), and extra 0x00 bytes.

**XOR (longitudinal redundancy check).** XOR all the bytes together. It catches any single-bit error and any odd number of errors in the same bit position. It misses the same bit flipped in two different bytes, reordering, and inserted zeros.

**Fletcher checksums.** These keep two running sums, where the second is a sum of the first. That makes the result depend on position, so reordering is detected. A Fletcher checksum is better than a plain sum at nearly the same cost. You'll see Fletcher-16 and its relative Adler-32 in some protocols.

Let's work the additive checksum for the frame content \`03 A1 B2 C3\`. The sum is 0x03 + 0xA1 + 0xB2 + 0xC3 = 0x219. Keeping the low 8 bits drops the leading 2, so the checksum is **0x19**.`,
      {
        t: 'check',
        questions: [
          {
            q: 'A two-byte message `A5 3C` is protected by an XOR check byte. Which received version would the receiver accept as undamaged?',
            kind: 'code',
            choices: [
              {
                t: '`A4 3D`',
                ok: true,
                why: 'Bit 0 has flipped in both bytes. The two flips sit in the same bit position, so they cancel in the XOR and the check byte still matches.',
              },
              {
                t: '`A4 3C`',
                why: 'Only one bit has changed, and an XOR check catches every single-bit error.',
              },
              {
                t: '`A4 3E`',
                why: 'The two flips are in different bit positions (bit 0 and bit 1), so each one shows up in the XOR.',
              },
              {
                t: '`25 3C`',
                why: 'This is one flipped bit (bit 7 of the first byte), and it changes the XOR in that position.',
              },
            ],
          },
        ],
      },
      {
        t: 'predict',
        q: 'A message protected by an 8-bit additive checksum arrives with two of its bytes swapped: `12 34 56` became `34 12 56`. Does the receiver notice?',
        choices: [
          {
            t: 'No. The same bytes in a different order give the same sum',
            ok: true,
            why: "Addition is commutative: the order you add things in doesn't change the total. So any reordering of the bytes leaves the checksum unchanged.",
          },
          {
            t: 'Yes. Any change to the message changes the checksum, including a reordering',
            why: 'Plenty of changes leave a simple sum untouched. Reordering is one, and two changes of equal size and opposite sign is another.',
          },
          {
            t: 'Only if the two swapped bytes differ by more than 127',
            why: "How far apart the two values are doesn't matter. Both orders add up to exactly the same total.",
          },
        ],
        reveal:
          "Both orders sum to 0x9C, so the receiver sees a matching checksum and accepts the message. A CRC-8 gives 0x7C for the first order and 0x92 for the second (the reference program below prints both). A plain sum or XOR can't see where a byte sits in the message, and that is its main weakness.",
      },
      `## CRC: the check is a remainder
The checks so far fail because the position of a byte doesn't affect the result. A **cyclic redundancy check** (CRC) fixes that by using division instead of addition.

It treats the whole message as one long binary number and divides it by a fixed number, called the **generator polynomial**. The **remainder** of that division is the CRC.

The division uses a kind of arithmetic that has no carries, where addition and subtraction are both XOR. That is what makes a CRC cheap in hardware: it takes a shift register and a few XOR gates.

Why does a remainder make a good check? Every bit of the message influences the remainder through many steps of the division, so changes don't cancel in simple ways. A well-chosen n-bit CRC detects **every** single-bit error, **every** double-bit error within a specified message length, and **every burst** of errors no longer than n bits. That last guarantee matters because noise on a cable typically arrives in bursts.

### Worked example: a 3-bit CRC by hand
We'll use the message \`110101\` and the generator \`1011\`. The generator has 4 bits, so the CRC has 3 bits. Written as a polynomial, the generator is x³ + x + 1.

1. Append 3 zero bits to the message: \`110101 000\`. They make room for the 3-bit remainder.
2. Divide. Work from left to right: wherever the leading bit is 1, XOR the generator in underneath it, and where it is 0, move on one position.`,
      {
        t: 'ascii',
        caption: "Long division with XOR in place of subtraction. You don't need the quotient, only the remainder.",
        text: `  1 1 0 1 0 1 0 0 0      message with three zeros appended
  1 0 1 1                leading bit is 1: XOR the generator
  -------
  0 1 1 0 0 1 0 0 0
    1 0 1 1              next bit is 1: XOR
    -------
  0 0 1 1 1 1 0 0 0
      1 0 1 1            XOR
      -------
  0 0 0 1 0 0 0 0 0
        1 0 1 1          XOR
        -------
  0 0 0 0 0 1 1 0 0
            1 0 1 1      (one position skipped: that bit was 0)
            -------
  0 0 0 0 0 0 1 1 1      remainder = 111

  transmitted: 110101 111     (message followed by the CRC)`,
      },
      `The receiver does the same division on the nine bits it received, \`110101111\`, with the same generator. If nothing changed, the remainder is 000. Flip any single bit and the remainder is no longer 000.

### The same division as a shift register
Software and hardware don't do long division the way you do it on paper. They keep an n-bit **register** and process one message bit at a time. The register holds the part of the division that is still in progress.

Take the common CRC-8 with generator x⁸ + x² + x + 1. It's written **0x07**, because the leading x⁸ term is implied. For each message byte, the loop is:

1. XOR the byte into the register.
2. Eight times: look at the top bit. Shift the register left by one. If the top bit was 1, XOR the register with 0x07.

Step 2 is the paper method in another form. A top bit of 1 is the "leading bit is 1" case, and the XOR with 0x07 is the generator being XORed in underneath.

**Worked example: CRC-8 of the single byte 0x80**, with the register starting at 0x00. The table follows the register through the load and the eight shift steps.

| Step | Register before | Top bit | After shift | XOR 0x07? | Register after |
|---|---|---|---|---|---|
| load | 0x00 | | | | 0x80 |
| 1 | 0x80 | 1 | 0x00 | yes | 0x07 |
| 2 | 0x07 | 0 | 0x0E | no | 0x0E |
| 3 | 0x0E | 0 | 0x1C | no | 0x1C |
| 4 | 0x1C | 0 | 0x38 | no | 0x38 |
| 5 | 0x38 | 0 | 0x70 | no | 0x70 |
| 6 | 0x70 | 0 | 0xE0 | no | 0xE0 |
| 7 | 0xE0 | 1 | 0xC0 | yes | 0xC7 |
| 8 | 0xC7 | 1 | 0x8E | yes | **0x89** |

After the eighth step the register holds the answer: the CRC-8 of 0x80 is 0x89.`,
      {
        t: 'figure',
        caption:
          'The CRC-8 (0x07) register as hardware: each step shifts every bit one place left, and the bit that falls out of b7 is fed back through XOR gates into b2, b1 and b0. In software the message byte is XORed into the register before its eight steps.',
        svg: '<svg viewBox="0 0 720 210" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14"><rect x="60" y="60" width="50" height="50" fill="var(--surface)" stroke="currentColor"/><text x="85" y="90" text-anchor="middle" fill="currentColor">b7</text><path d="M140 85 H114" stroke="currentColor"/><path d="M110 85 l6 -4 v8 z" fill="currentColor"/><rect x="140" y="60" width="50" height="50" fill="var(--surface)" stroke="currentColor"/><text x="165" y="90" text-anchor="middle" fill="currentColor">b6</text><path d="M220 85 H194" stroke="currentColor"/><path d="M190 85 l6 -4 v8 z" fill="currentColor"/><rect x="220" y="60" width="50" height="50" fill="var(--surface)" stroke="currentColor"/><text x="245" y="90" text-anchor="middle" fill="currentColor">b5</text><path d="M300 85 H274" stroke="currentColor"/><path d="M270 85 l6 -4 v8 z" fill="currentColor"/><rect x="300" y="60" width="50" height="50" fill="var(--surface)" stroke="currentColor"/><text x="325" y="90" text-anchor="middle" fill="currentColor">b4</text><path d="M380 85 H354" stroke="currentColor"/><path d="M350 85 l6 -4 v8 z" fill="currentColor"/><rect x="380" y="60" width="50" height="50" fill="var(--surface)" stroke="currentColor"/><text x="405" y="90" text-anchor="middle" fill="currentColor">b3</text><path d="M460 85 H434" stroke="currentColor"/><path d="M430 85 l6 -4 v8 z" fill="currentColor"/><rect x="460" y="60" width="50" height="50" fill="var(--surface)" stroke="currentColor"/><text x="485" y="90" text-anchor="middle" fill="currentColor">b2</text><circle cx="525" cy="85" r="9" fill="none" stroke="currentColor"/><path d="M516 85 H534 M525 76 V94" stroke="currentColor"/><path d="M540 85 H534" stroke="currentColor"/><path d="M516 85 H514" stroke="currentColor"/><path d="M510 85 l6 -4 v8 z" fill="currentColor"/><path d="M525 160 V94" stroke="var(--copper)" stroke-width="2"/><rect x="540" y="60" width="50" height="50" fill="var(--surface)" stroke="currentColor"/><text x="565" y="90" text-anchor="middle" fill="currentColor">b1</text><circle cx="605" cy="85" r="9" fill="none" stroke="currentColor"/><path d="M596 85 H614 M605 76 V94" stroke="currentColor"/><path d="M620 85 H614" stroke="currentColor"/><path d="M596 85 H594" stroke="currentColor"/><path d="M590 85 l6 -4 v8 z" fill="currentColor"/><path d="M605 160 V94" stroke="var(--copper)" stroke-width="2"/><rect x="620" y="60" width="50" height="50" fill="var(--surface)" stroke="currentColor"/><text x="645" y="90" text-anchor="middle" fill="currentColor">b0</text><path d="M60 85 H30 V160 H695 V85 H676" fill="none" stroke="var(--copper)" stroke-width="2"/><path d="M670 85 l7 -4 v8 z" fill="var(--copper)"/><text x="30" y="50" text-anchor="start" fill="currentColor">bit out</text><text x="380" y="32" text-anchor="middle" fill="currentColor">each step: shift left one place</text><text x="380" y="188" text-anchor="middle" fill="currentColor">feedback: when the bit shifted out is 1, XOR 0x07 into b2, b1, b0</text></svg>',
      },
      {
        t: 'check',
        questions: [
          {
            q: 'Using the same generator `1011` as the long division above, what is the 3-bit CRC of the message `1001`?',
            kind: 'concept',
            choices: [
              {
                t: '110',
                ok: true,
                why: 'Append three zeros to get 1001000. XOR 1011 under the leading 1 to get 0010000, then under the next 1 to get 0000110. The remainder is the last three bits.',
              },
              {
                t: '011',
                why: 'This has the right bits in reverse order. The remainder is read left to right, in the same order as the message.',
              },
              {
                t: '000',
                why: 'A zero remainder would mean 1011 divides 1001000 exactly, but the first XOR leaves a 1 that still has to be divided.',
              },
              {
                t: '111',
                why: 'That is the remainder for the message 110101 in the worked division. A different message gives a different remainder.',
              },
            ],
          },
        ],
      },
      {
        t: 'exercise',
        prompt:
          'Compute by hand the CRC-8 (generator 0x07, register starts at 0x00, no reflection, no final XOR) of the single byte **0xC2**. Answer in hex.',
        hints: [
          'Start with the load: register = 0x00 XOR 0xC2 = 0xC2. Then do eight shift steps, the same way as in the table above.',
          'Step 1: the top bit of 0xC2 is 1. Shift left → 0x84. XOR 0x07 → 0x83. Step 2: the top bit of 0x83 is 1. Shift → 0x06. XOR 0x07 → 0x01.',
          'From 0x01 the top bit stays 0 for the remaining six steps, so each step is a shift with no XOR and the register doubles each time: 0x02, 0x04, 0x08, …',
        ],
        solution:
          'The register goes 0xC2 → 0x83 → 0x01 → 0x02 → 0x04 → 0x08 → 0x10 → 0x20 → **0x40**. The first two steps XORed the generator in, because the top bit was 1 both times. The other six were plain shifts.',
        answer: {
          type: 'text',
          accept: ['^\\s*(0x)?40\\s*$'],
          nudge:
            'Check the first two steps: both have the top bit set, so both XOR with 0x07 after shifting. After that the register is 0x01.',
        },
      },
      {
        t: 'worked',
        title: 'CRC-8 of two bytes: carrying the register forward',
        problem:
          'Compute the CRC-8 (generator 0x07, register starting at 0x00, no reflection, no final XOR) of the two-byte message `12 34`. The table above handled one byte. Here you see what happens to the register between bytes.',
        steps: [
          {
            ask: 'What is in the register after loading the first byte?',
            md: 'The register starts at 0x00, so 0x00 XOR 0x12 = **0x12**.',
          },
          {
            ask: 'Run the eight steps for the first byte. Which of them XOR in 0x07?',
            md: 'Only the steps where the top bit is 1 before the shift. 0x12 → 0x24 → 0x48 → 0x90 are plain shifts. 0x90 has its top bit set, so step 4 gives 0x20 XOR 0x07 = 0x27. Then 0x4E, then 0x9C, then step 7 gives 0x38 XOR 0x07 = 0x3F, and step 8 gives 0x7E. After the first byte the register holds **0x7E**.',
          },
          {
            ask: 'How does the second byte enter?',
            md: 'XOR it into the register you have, without resetting it: 0x7E XOR 0x34 = **0x4A**. The register holds the remainder of the division so far, and the new byte continues that division.',
          },
          {
            ask: 'Run the eight steps for 0x4A.',
            md: '0x4A → 0x94 → 0x2F (0x28 XOR 0x07) → 0x5E → 0xBC → 0x7F (0x78 XOR 0x07) → 0xFE → 0xFB (0xFC XOR 0x07) → 0xF1 (0xF6 XOR 0x07). The CRC is **0xF1**.',
          },
        ],
        takeaway:
          'The CRC-8 of `12 34` is 0xF1, and the `crc8` function below gives the same value. The register is never reset between bytes, which is how the CRC of a frame comes to depend on every byte and on its position.',
      },
      {
        t: 'widget',
        name: 'packet-explorer',
        props: { challenge: 'fix-crc' },
        caption:
          'This frame has a wrong CRC-8. Step the shift register through the covered bytes and repair it. Then flip single bits and watch how each check reacts.',
      },
      `## Why "CRC-16" is not a specification
Suppose a datasheet tells you a frame ends with a "CRC-16". Can you write the code? Not yet. A CRC algorithm has **six** parameters, and two implementations interoperate only if all six match:

| Parameter | Meaning |
|---|---|
| **Width** | number of bits in the CRC |
| **Poly** | the generator, written without its top bit |
| **Init** | the register's starting value. Non-zero values make leading zero bytes affect the result |
| **RefIn** | whether each input byte is processed least significant bit first ("reflected") |
| **RefOut** | whether the final register is bit-reversed |
| **XorOut** | a constant XORed into the result at the end |

Why do reflected forms exist at all? UARTs and many other links send the least significant bit first, and the CRC is mathematically defined over bits in transmission order.

With six parameters to get right, you need a way to test your code. By convention every named CRC has a **check value**: its result for the nine ASCII characters \`123456789\`. You run your implementation on that string and compare.

| Name | Width | Poly | Init | RefIn / RefOut | XorOut | Check |
|---|---|---|---|---|---|---|
| CRC-8 (SMBus) | 8 | 0x07 | 0x00 | no | 0x00 | 0xF4 |
| CRC-16/CCITT-FALSE | 16 | 0x1021 | 0xFFFF | no | 0x0000 | 0x29B1 |
| CRC-16/ARC | 16 | 0x8005 | 0x0000 | yes | 0x0000 | 0xBB3D |
| CRC-16/MODBUS | 16 | 0x8005 | 0xFFFF | yes | 0x0000 | 0x4B37 |
| CRC-32 (Ethernet, zip, PNG) | 32 | 0x04C11DB7 | 0xFFFFFFFF | yes | 0xFFFFFFFF | 0xCBF43926 |

Look at the three 16-bit rows. They give three different results, and all three are commonly called "CRC-16".

So when a datasheet says "CRC-16", look for the polynomial and the initial value. If it gives an example frame, test your code against it.

When you write a protocol document yourself, give all six parameters **and** the check value. Then add two more things that are outside the CRC algorithm itself: exactly which bytes are covered, and the byte order of the CRC on the wire.`,
      {
        t: 'code',
        lang: 'c',
        status: 'host-tested',
        caption:
          'Reference implementations with their check values (compiled with gcc -Wall -Wextra -std=c11 and run; it prints the seven values in the table and "all check values match")',
        code: CRC_REF,
        explain: [
          {
            lines: '22-31',
            md: 'This is the CRC-8 from the worked table. `crc & 0x80` tests the top bit **before** the shift, because the shift is about to push it out. The cast to `uint8_t` discards that pushed-out bit and keeps the register at 8 bits. You need the cast because in C the arithmetic happens in `int`, so without it the register would grow.',
          },
          {
            lines: '34-43',
            md: 'This has the same structure, at 16 bits. The message byte is XORed into the **top** of the register, because the bits are processed most significant first.',
          },
          {
            lines: '47-56',
            md: 'A reflected CRC shifts **right** and tests the **bottom** bit, and it uses the polynomial bit-reversed (0x8005 becomes 0xA001). Mirroring the whole loop like this processes each byte least significant bit first, and nothing has to be reversed at run time.',
          },
          {
            lines: '93-98',
            md: 'This is the byte-swap experiment from the prediction above. The two sums come out equal and the two CRCs differ.',
          },
        ],
      },
      {
        t: 'check',
        questions: [
          {
            q: 'Your CRC-16 routine is the reflected 0x8005 loop with the register starting at 0x0000, and it returns 0xBB3D for `123456789`. The device you talk to uses CRC-16/MODBUS. What do you change?',
            kind: 'code',
            choices: [
              {
                t: 'The initial value, to 0xFFFF',
                ok: true,
                why: 'The two CRCs share width, polynomial, reflection and final XOR. Only the starting value differs, and 0xBB3D is the ARC check value.',
              },
              {
                t: 'The polynomial, to 0x1021',
                why: 'A different polynomial gives a different CRC altogether. The MODBUS row in the table keeps 0x8005.',
              },
              {
                t: 'Reflection, so bytes go in MSB first',
                why: 'MODBUS is reflected, like ARC. Turning reflection off moves you further away from it.',
              },
              {
                t: 'The final XOR, to 0xFFFF',
                why: 'Neither of these CRCs XORs the result at the end, so adding one gives a value that matches neither.',
              },
            ],
          },
        ],
      },
      {
        t: 'widget',
        name: 'c-lab',
        title: 'Implement the checks yourself',
        props: {
          title: 'Additive checksum and CRC-8',
          prompt: `Implement two functions over a byte buffer:

- \`sum8\`: the sum of all bytes modulo 256.
- \`crc8\`: CRC-8 with generator 0x07, register starting at 0x00, most significant bit first, no final XOR.

\`main\` prints the results for the check string \`123456789\`, for the single byte 0x80, and for two buffers that differ only in the order of their bytes. Do not change \`main\`.`,
          starter: String.raw`#include <stdint.h>
#include <stddef.h>
#include <stdio.h>
#include <string.h>

uint8_t sum8(const uint8_t *data, size_t n)
{
    /* TODO */
    return 0;
}

uint8_t crc8(const uint8_t *data, size_t n)
{
    uint8_t crc = 0x00;
    /* TODO: for each byte: XOR it in, then 8 times: shift left,
     * and XOR with 0x07 if the bit shifted out was 1 */
    return crc;
}

int main(void)
{
    const char *check = "123456789";
    const uint8_t a[3] = { 0x12, 0x34, 0x56 };
    const uint8_t b[3] = { 0x34, 0x12, 0x56 };
    const uint8_t one[1] = { 0x80 };

    printf("sum8=%02X crc8=%02X\n", sum8((const uint8_t *)check, strlen(check)), crc8((const uint8_t *)check, strlen(check)));
    printf("one=%02X\n", crc8(one, 1));
    printf("swap sum %02X %02X\n", sum8(a, 3), sum8(b, 3));
    printf("swap crc %02X %02X\n", crc8(a, 3), crc8(b, 3));
    return 0;
}
`,
          solution: String.raw`#include <stdint.h>
#include <stddef.h>
#include <stdio.h>
#include <string.h>

uint8_t sum8(const uint8_t *data, size_t n)
{
    uint8_t s = 0;
    for (size_t i = 0; i < n; i++) {
        s = (uint8_t)(s + data[i]);
    }
    return s;
}

uint8_t crc8(const uint8_t *data, size_t n)
{
    uint8_t crc = 0x00;
    for (size_t i = 0; i < n; i++) {
        crc ^= data[i];
        for (int bit = 0; bit < 8; bit++) {
            if (crc & 0x80) {
                crc = (uint8_t)((crc << 1) ^ 0x07);
            } else {
                crc = (uint8_t)(crc << 1);
            }
        }
    }
    return crc;
}

int main(void)
{
    const char *check = "123456789";
    const uint8_t a[3] = { 0x12, 0x34, 0x56 };
    const uint8_t b[3] = { 0x34, 0x12, 0x56 };
    const uint8_t one[1] = { 0x80 };

    printf("sum8=%02X crc8=%02X\n", sum8((const uint8_t *)check, strlen(check)), crc8((const uint8_t *)check, strlen(check)));
    printf("one=%02X\n", crc8(one, 1));
    printf("swap sum %02X %02X\n", sum8(a, 3), sum8(b, 3));
    printf("swap crc %02X %02X\n", crc8(a, 3), crc8(b, 3));
    return 0;
}
`,
          tests: [
            { name: 'check string: sum 0xDD, CRC-8 0xF4', stdoutIncludes: 'sum8=DD crc8=F4' },
            { name: 'single byte 0x80 gives 0x89', stdoutIncludes: 'one=89' },
            {
              name: 'the sum cannot see a byte swap, the CRC can',
              stdout: 'sum8=DD crc8=F4\none=89\nswap sum 9C 9C\nswap crc 7C 92\n',
            },
          ],
          hints: [
            '`sum8`: accumulate in a `uint8_t`. The cast `(uint8_t)(s + data[i])` makes the wrap to 8 bits explicit.',
            '`crc8`: test the top bit with `crc & 0x80` **before** shifting, because the shift discards it.',
            'Inner loop body: `if (crc & 0x80) crc = (uint8_t)((crc << 1) ^ 0x07); else crc = (uint8_t)(crc << 1);`',
          ],
          explain:
            'Eight shifts per byte is the slow, clear form. Production code usually replaces the inner loop with a 256-entry lookup table (one table read per byte) or uses the MCU\'s CRC peripheral. Whatever the implementation, the check value for "123456789" is how you prove it is the CRC you meant.',
        },
      },
      {
        t: 'exercise',
        prompt:
          'A frame is `7E | LEN | payload | CHECK`, where CHECK is the 8-bit additive checksum of LEN and the payload. For LEN = 0x02 and payload `4F 4B` ("OK"), what is CHECK? Answer in hex.',
        hints: [
          'The check covers LEN and the payload, so add 0x02 + 0x4F + 0x4B.',
          'Do the two payload bytes first: 0x4F + 0x4B = 0x9A. Now add 0x02.',
        ],
        solution:
          "0x02 + 0x4F + 0x4B = **0x9C**. The total didn't exceed 0xFF, so keeping the low 8 bits discarded nothing. (For comparison, the CRC-8 of the same three bytes is 0xB8.)",
        answer: {
          type: 'text',
          accept: ['^\\s*(0x)?9c\\s*$'],
          nudge: 'Add the three covered bytes in hex. The SOF byte is not part of the sum.',
        },
      },
      {
        t: 'worked',
        title: 'Computing and placing a CRC-16 in a frame',
        problem:
          'Build the complete frame for the layout in the framing lesson (SOF, VER, TYPE, SEQ, LEN, payload, then the CRC-16 high byte and low byte) with SOF 0x7E, VER 0x01, TYPE 0x10, SEQ 0x05 and a 2-byte payload carrying the value 500 in network order. The protocol document says the CRC is CRC-16/CCITT-FALSE over every byte after SOF.',
        steps: [
          {
            ask: 'Before computing anything, how do you know your CRC function is the right one?',
            md: "Run it on the ASCII string `123456789` and compare with the check value in the table: CRC-16/CCITT-FALSE must give **0x29B1**. If it doesn't, nothing you compute after this can be trusted.",
          },
          {
            ask: 'Which bytes go into the CRC?',
            md: '500 = 0x01F4, sent as `01 F4`, so LEN = 0x02. Everything after SOF is covered: `01 10 05 02 01 F4`, six bytes. The SOF byte 0x7E is left out.',
          },
          {
            ask: 'What is the CRC, and in which order do its bytes go?',
            md: 'Running the function over those six bytes gives **0x0165**. The layout puts the high byte first, so the frame ends `01 65`.',
          },
          {
            ask: 'What does the complete frame look like?',
            md: '`7E 01 10 05 02 01 F4 01 65`: 9 bytes, which is 90 bits in 8N1, or 0.78 ms at 115200 baud.',
          },
          {
            ask: 'How can the receiver check it?',
            md: 'It recomputes the CRC over the six covered bytes and compares the result with `01 65`. For this CRC (not reflected, no final XOR) there is also a shortcut: run the CRC over the covered bytes **and** the two CRC bytes, high byte first, and an intact frame gives **0x0000**.',
          },
        ],
        takeaway:
          'The frame is `7E 01 10 05 02 01 F4 01 65`. The order of work carries over to any CRC: prove the function against its check value, settle coverage and byte order, and only then compute.',
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Which check for which job?',
        md: `- **CRC-8**: for short frames (up to a few tens of bytes) on a short, quiet link, such as sensor readings.
- **CRC-16**: for general-purpose frames up to a few kilobytes. It's the usual choice for a UART protocol.
- **CRC-32**: for large blocks such as firmware images, files and long packets.
- **Plain sum or XOR**: only when you must interoperate with something that uses it, or as a quick sanity check on top of a link that already has a CRC.

A CRC's guarantees hold only up to a maximum message length, and that length depends on the polynomial. Beyond it, double-bit errors can slip through. If you're designing something safety-relevant, look up the polynomial's properties. Don't pick the one that is most familiar.`,
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'A CRC that covers the wrong bytes',
        md: "When two CRC implementations fail to interoperate, the cause is usually outside the algorithm. One side includes the start byte and the other doesn't. One covers the length field and the other covers only the payload. One sends the CRC high byte first and the other sends the low byte first. Coverage also decides what the CRC protects: if it doesn't cover the length and type fields, a corrupted header passes unnoticed. Cover everything after the start marker, and write the range and the byte order down.",
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: checking an image before you write flash',
        md: 'Where a CRC guards a firmware image, the order of operations decides whether a bad download costs you a retry or a device that no longer boots. Receive the whole image into a separate area, check its CRC over the exact covered range, and only then erase or replace the running image. Keep the previous known-good image until the new one has booted. If you change the CRC parameters of a deployed protocol, prove the new function against its check value on a host first, and change the version field so that devices with old firmware reject the new frames cleanly. As the end of this lesson explains, a CRC protects against accidents only.',
      },
      `## What a CRC does not protect against
A CRC detects **accidental** damage. It offers no protection against anyone who changes a message on purpose.

The reason is that the algorithm has no secret. An attacker who alters the payload computes the correct CRC for the altered frame and appends it, and the receiver accepts the result.

CRCs are also linear. That lets an attacker work out how to fix up the CRC for a chosen bit-flip without even knowing the rest of the message.`,
      {
        t: 'callout',
        kind: 'security',
        title: 'Integrity against noise is not integrity against people',
        md: 'To detect deliberate modification you need a check that depends on a **secret key**. That means a message authentication code (MAC) such as HMAC-SHA-256 or AES-CMAC, or a digital signature. Only someone who holds the key can produce a valid tag.\n\nEven then, a recorded valid message can be **replayed**, which is why authenticated protocols also carry a counter or nonce.\n\nA MAC doesn\'t replace the CRC on a noisy link either. The CRC is cheap, and it lets you tell "line noise" apart from "someone is tampering", which you\'ll want in your logs. The security section builds both, and its `replay-attack` and `crypto-lab` tools let you break and then fix a link that has only a CRC.',
      },
      `## A harder case: "verified with CRC-32"
Evaluate this claim about a bootloader: it "verifies firmware with CRC-32, so a modified image cannot be installed".

Start with what the CRC-32 does do. It catches a download that was truncated or corrupted in transit, and that is worth having.

It does nothing to stop a modified image, because whoever modifies the image recomputes the four CRC bytes.

What the claim is after is that only firmware from the manufacturer installs. That property is called **authenticity**. It needs a signature verified with a key the attacker doesn't have, plus protection against installing an old, vulnerable version.

Security engineering depends on being exact about which property a mechanism provides. When a datasheet says "integrity", it nearly always means "against accidents".`,
    ],
    quiz: [
      {
        q: 'Which error is an 8-bit additive checksum guaranteed to detect?',
        kind: 'concept',
        choices: [
          {
            t: 'A single flipped bit anywhere in the message',
            ok: true,
            why: 'One flipped bit changes one byte by a power of two, and a change of that size always changes the sum modulo 256.',
          },
          {
            t: 'Two bytes exchanged with each other',
            why: "The sum doesn't depend on the order of the bytes, so exchanging two of them leaves it identical.",
          },
          {
            t: 'One byte increased by 1 and another decreased by 1',
            why: 'The +1 and the −1 cancel exactly in the total, so the checksum comes out unchanged.',
          },
        ],
      },
      {
        q: 'In the CRC-8 shift-register algorithm (generator 0x07), the register holds 0x90. What does it hold after one shift step?',
        kind: 'code',
        choices: [
          {
            t: '0x27',
            ok: true,
            why: 'The top bit of 0x90 is 1. Shifting left gives 0x20 in 8 bits, and because the top bit was 1 you then XOR with 0x07, which gives 0x27.',
          },
          {
            t: '0x20',
            why: "That's the shift alone. The bit shifted out was 1, so the generator has to be XORed in as well.",
          },
          {
            t: '0x97',
            why: 'That XORs the generator into the register without shifting it. Each step shifts first.',
          },
          {
            t: '0x127',
            why: "The register is 8 bits wide, so the bit shifted out of the top is dropped. It isn't kept as a ninth bit.",
          },
        ],
      },
      {
        q: 'A datasheet says "the frame ends with a CRC-16". What else must you find out before you can implement it?',
        kind: 'concept',
        choices: [
          {
            t: 'Polynomial, initial value, reflection, final XOR, coverage and byte order',
            ok: true,
            why: 'Several incompatible CRCs share that name. For the two ends to agree, all the parameters have to match, and so do the coverage and the byte order.',
          },
          {
            t: 'Only the polynomial; initial value and reflection follow from the 16-bit width',
            why: 'CRC-16/ARC and CRC-16/MODBUS use the same polynomial and the same width, and they still give different results because their initial values differ.',
          },
          {
            t: 'Nothing: CRC-16 is a standard algorithm with one defined result',
            why: "There's no single CRC-16. The name tells you the width and nothing else.",
          },
        ],
      },
      {
        q: 'Your CRC-16/CCITT-FALSE function returns 0x29B1 for the ASCII string "123456789". What does that establish?',
        kind: 'code',
        choices: [
          {
            t: 'The algorithm and parameters are right; coverage and byte order are still unchecked',
            ok: true,
            why: 'The check value validates the function itself. Which bytes you feed it, and how you place the result in the frame, are separate decisions that it never sees.',
          },
          {
            t: 'Your frames will interoperate with any device that uses CRC-16/CCITT-FALSE',
            why: 'To interoperate, the two devices also need the same covered range and the same byte order for the CRC field. The check value says nothing about either.',
          },
          {
            t: 'Nothing, since one matching value out of 65 536 could easily be a coincidence',
            why: 'The odds of a wrong 16-bit CRC matching by chance are about 1 in 65 536. That is why the check value is the accepted test.',
          },
        ],
      },
      {
        q: 'An attacker can modify frames in transit on a link protected by CRC-32. What can they do?',
        kind: 'security',
        choices: [
          {
            t: 'Change the payload and recompute the CRC, producing a frame the receiver accepts',
            ok: true,
            why: 'A CRC involves no secret, so anyone can compute a valid one for any content they like.',
          },
          {
            t: 'Nothing, because any change to the payload makes the CRC fail',
            why: 'That holds only if the CRC bytes are left alone. An attacker who can modify the frame can replace them with the correct value for the new content.',
          },
          {
            t: 'Only make changes that happen to leave the CRC unchanged, which takes about 2³² attempts',
            why: "There's no need to search for a collision when the check field itself can be rewritten.",
          },
        ],
      },
      {
        q: 'Why do many CRCs start the register at a non-zero value such as 0xFFFF?',
        kind: 'concept',
        choices: [
          {
            t: 'With a zero start, leading zero bytes leave the register unchanged and go unnoticed',
            ok: true,
            why: 'A zero register with a zero byte XORed in and then shifted is still zero. With a non-zero start, every byte changes the register, leading zeros included.',
          },
          {
            t: 'It makes the computation faster, because fewer XOR steps are needed at the start',
            why: "The starting constant doesn't change the amount of work. The loop does the same number of shifts and XORs either way.",
          },
          {
            t: 'It keeps the CRC secret from anyone who does not know the starting value',
            why: 'The initial value is published as part of the algorithm. Nothing about a CRC is secret.',
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ 11
  {
    id: 'proto-arbitration',
    title: 'Bus arbitration: who talks when',
    minutes: 35,
    summary:
      "What happens when two devices start sending at once: how I2C and CAN settle it on the wire, why SPI, UART and USB never have to, and what you do on RS-485, where the wire can't help.",
    skills: ['proto-arbitration'],
    blocks: [
      `## The problem arbitration solves
Put more than one potential transmitter on a shared wire and, sooner or later, two of them will start transmitting at the same moment. **Arbitration** is the rule that decides what happens then. Every multi-node bus needs such a rule.

The rules fall into three families:

1. **Avoid the question.** Only one device is ever allowed to start (SPI, USB, single-controller I2C), or each transmitter has its own wire (UART).
2. **Resolve it on the wire, losing nothing.** This is bitwise arbitration on a wired-AND bus (CAN, multi-controller I2C).
3. **Resolve it by protocol rules**, because the wire can't help (RS-485 and other shared push-pull or differential lines).

We'll take them in that order.

## Family 1: buses that never need to arbitrate
- **UART**: TX and RX are separate wires with one driver each. Both ends may send at once without conflict.
- **SPI**: only the controller starts transfers, and it selects one peripheral with CS. A second controller on the same bus is outside what SPI defines. Making it work needs extra handshake wires, and care that the two never drive at once.
- **USB**: the host polls. A device with urgent data waits to be asked.

Having no arbitration has a cost, which you saw in the roles lesson: peripherals can't speak first.

## Family 2: bitwise arbitration on the wire
This family depends on a wired-AND bus, where a 0 from any node overrides a 1 from every other node. On any such bus the principle is:

> Every transmitter **reads the bus while it writes**. A transmitter that sends 1 and reads 0 has lost and must stop at once.

Think about what the winner experienced. It never sent a bit that the bus contradicted, so its frame is intact. Nothing is destroyed and no time is wasted.

There is one condition. It works only if every node sees each bit before the next one begins. That is why arbitration limits the product of bit rate and bus length.

### CAN
You met this in the CAN lesson. Arbitration runs over the identifier, the lowest identifier wins, and the loser retries when the bus is idle. On CAN every frame is arbitrated. It's the bus's normal operation.

### I2C with several controllers
I2C allows more than one controller. The mechanism has two parts.

**Clock synchronisation.** SCL is wired-AND too. If two controllers generate clocks, the line is low for as long as *either* holds it low. Each controller starts timing its high period only when it sees SCL actually rise. The result is a clock with the longest low period and the shortest high period of the two. It is a single clock, and both controllers follow it.

**Data arbitration.** On each bit, each controller compares SDA with what it is sending. A controller that released SDA (sent 1) but reads 0 has lost. It stops driving, and because it may itself be the device being addressed, it switches to listening as a target. Arbitration continues through the address, the R/W bit and into the data, for as long as the two transmissions are identical.

Three consequences follow from that. The transfer with the **lowest address** wins. A write beats a read of the same address. And two controllers sending the identical message both "win" without ever noticing each other.

There are two cases the specification does not allow arbitration to resolve: one controller sending a repeated START, or a STOP, at the same position where another sends a data bit. Multi-controller systems are designed so that this can't occur. In practice that means every controller uses the same transaction format for a given device.

Most small systems have exactly one I2C controller, and none of this is exercised. You still need to know it, for two reasons. First, a hardware I2C peripheral can report "arbitration lost" when **noise** or a too-slow rising edge makes it read a 0 where it sent a 1. Second, the 2024 eCTF reference design, like many real products, puts several microcontrollers on one I2C bus.`,
      {
        t: 'predict',
        q: 'Two I2C controllers issue START in the same instant. Controller A is writing to address 0x52; controller B is reading from address 0x50. Who wins?',
        choices: [
          {
            t: 'B: at the second-to-last address bit B sends 0 where A sends 1',
            ok: true,
            why: "Write both addresses in binary: 0x52 = 1010010 and 0x50 = 1010000. The first five bits match. At the sixth, A sends 1 and B sends 0, so A reads a 0 it didn't send and withdraws.",
          },
          {
            t: 'A: a write has priority over a read, whatever the two addresses are',
            why: 'The R/W bit is sent after the seven address bits, so it only decides between transfers whose address bits are identical. Here the addresses differ first.',
          },
          {
            t: 'Neither: both transfers are corrupted and each controller retries after a STOP',
            why: 'One of the two never has a bit overridden, so its transfer continues intact. Only the one that loses has to retry.',
          },
        ],
        reveal:
          'To find the winner, compare the address bytes most significant bit first. The first position where they differ decides it, and the 0 wins. B continues its read undisturbed. A reports arbitration lost to its driver, waits for the STOP, and tries again.',
      },
      {
        t: 'figure',
        caption:
          'The two addresses from the prediction on the wired-AND SDA line. At bit 6, A releases the line to send a 1, reads the 0 that B drives, and withdraws. Levels are drawn as ideal logic levels, and the clock is not shown.',
        svg: '<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14"><text x="182.0" y="30" text-anchor="middle" fill="currentColor">bit 1</text><path d="M150 40 V200" stroke="var(--line)"/><text x="246.0" y="30" text-anchor="middle" fill="currentColor">bit 2</text><path d="M214 40 V200" stroke="var(--line)"/><text x="310.0" y="30" text-anchor="middle" fill="currentColor">bit 3</text><path d="M278 40 V200" stroke="var(--line)"/><text x="374.0" y="30" text-anchor="middle" fill="currentColor">bit 4</text><path d="M342 40 V200" stroke="var(--line)"/><text x="438.0" y="30" text-anchor="middle" fill="currentColor">bit 5</text><path d="M406 40 V200" stroke="var(--line)"/><text x="502.0" y="30" text-anchor="middle" fill="currentColor">bit 6</text><path d="M470 40 V200" stroke="var(--line)"/><text x="566.0" y="30" text-anchor="middle" fill="currentColor">bit 7</text><path d="M534 40 V200" stroke="var(--line)"/><path d="M598 40 V200" stroke="var(--line)"/><path d="M150 48H214V72H278V48H342V72H406V72H470V48H534" fill="none" stroke="var(--sig1)" stroke-width="2"/><text x="10" y="65" text-anchor="start" fill="currentColor">A sends 0x52</text><path d="M150 98H214V122H278V98H342V122H406V122H470V122H534V122H598" fill="none" stroke="var(--sig2)" stroke-width="2"/><text x="10" y="115" text-anchor="start" fill="currentColor">B sends 0x50</text><path d="M150 148H214V172H278V148H342V172H406V172H470V172H534V172H598" fill="none" stroke="currentColor" stroke-width="2"/><text x="10" y="165" text-anchor="start" fill="currentColor">SDA on the bus</text><path d="M534 48 H598" fill="none" stroke="var(--sig1)" stroke-width="2" stroke-dasharray="5 4"/><rect x="470" y="40" width="64" height="160" fill="var(--warn)" fill-opacity="0.15"/><text x="502.0" y="224" text-anchor="middle" fill="currentColor">A sent 1, read 0: A stops</text><text x="572.0" y="250" text-anchor="middle" fill="currentColor">A released (dashed)</text></svg>',
      },
      {
        t: 'widget',
        name: 'can-arbitration',
        props: { challenge: 'predict-winner' },
        caption:
          'This is the same wired-AND contest, with CAN identifiers. Do the task first: write the three identifiers in binary and name the winner before you answer. Then switch to the Explore tab and try two nodes whose identifiers differ only in the last bit, and after that two identical identifiers.',
      },
      {
        t: 'check',
        questions: [
          {
            q: 'Two I2C controllers drive SCL together. On its own, A would hold SCL low for 1.5 µs and high for 1.0 µs; B would hold it low for 1.3 µs and high for 1.2 µs. What clock period does the bus get?',
            kind: 'circuit',
            choices: [
              {
                t: '2.5 µs',
                ok: true,
                why: 'The line stays low until both release it, so the longer low (1.5 µs) sets the low time. It goes low again as soon as either pulls it down, so the shorter high (1.0 µs) sets the high time.',
              },
              {
                t: '2.7 µs',
                why: "That pairs A's low with B's high. The high period ends as soon as the first controller pulls SCL low again, so the longer high never completes.",
              },
              {
                t: '2.3 µs',
                why: "That pairs B's low with A's high, but SCL cannot rise while A is still holding it low.",
              },
              {
                t: '2.4 µs',
                why: 'The two clocks are not averaged. A wired-AND line follows whichever controller is holding it low.',
              },
            ],
          },
        ],
      },
      `## Family 3: when the wire cannot arbitrate (RS-485)
Bitwise arbitration needed a bus where one state can be overridden. RS-485 doesn't have one: its driver actively drives both states. If two drivers are enabled at once they fight, the bus carries an undefined level, and neither can reliably tell from reading back that it lost.

So there is no bitwise arbitration here. Access has to be organised by rules that all the nodes follow. There are three common schemes.

**Single controller with polling.** One node (the controller, or "master" in Modbus documents) sends a request carrying a target address. Only the addressed node may reply, and only within a defined time. Nobody else ever transmits unprompted. This is how Modbus RTU works, and the great majority of RS-485 systems. It's simple and deterministic. The costs are that the controller is a single point of failure, and that events at other nodes wait for the next poll.

**Token passing.** A special frame called the token travels from node to node, and only the node holding it may transmit. No single node is in charge. The cost is that the protocol has to handle lost tokens and nodes that join or leave.

**Collision detection and back-off.** Each node listens before talking and checks that what it receives matches what it sent. On a mismatch, or a missing acknowledgement, it waits a random time before retrying. This scheme needs a CRC and acknowledgements to detect collisions that corrupt frames, and it gives no timing guarantee.

Whichever scheme you use, the half-duplex line imposes its own timing rules:

- **Driver enable.** A node enables its driver just before its start bit, and must disable it right after the **last stop bit has left the pin**. That moment is one or more byte times later than the moment the last byte was written to the UART. If you release too early you cut off the frame, and if you release too late you collide with the reply. Use the UART's "transmission complete" event, or its hardware RS-485 mode if it has one (the ESP-IDF UART driver has such a mode).
- **Turnaround time.** After receiving a request, a responder waits a defined minimum before enabling its driver. That gives the requester time to release the bus.
- **Idle biasing.** With all drivers disabled, the pair floats. A pair of bias resistors (or fail-safe receivers) holds it in the idle state so that receivers don't see noise as start bits.`,
      {
        t: 'check',
        questions: [
          {
            q: "On a polled RS-485 bus, node 7's firmware hangs while its driver is enabled. What does the controller see?",
            kind: 'arch',
            choices: [
              {
                t: 'The whole bus stops working',
                ok: true,
                why: 'An enabled driver keeps driving the pair even while its firmware is stuck, so every request and every reply has to fight it, and nothing gets through reliably.',
              },
              {
                t: 'Only node 7 stops replying',
                why: 'That would hold if a hung node went quiet. An enabled driver keeps driving the shared pair whether its firmware runs or not.',
              },
              {
                t: 'Replies get through after a retry',
                why: 'Retrying does not help while the faulty driver stays enabled. The contention lasts as long as the hang does.',
              },
              {
                t: 'The bias resistors keep the bus idle',
                why: 'Bias resistors only set the level when no driver is enabled. An active driver overrides them.',
              },
            ],
          },
        ],
      },
      {
        t: 'exercise',
        prompt:
          'A controller polls 12 RS-485 nodes in turn at 19200 baud, 8N1. Each request is 8 bytes and each reply 12 bytes; allow 5 ms per node for turnaround and processing. How long is one complete polling cycle, in milliseconds?',
        hints: [
          'Work out one node first. Bytes per node = 8 + 12 = 20, and each byte is 10 bits in 8N1.',
          'That is 200 bits at 19 200 bit/s, which is 10.42 ms of transmission per node.',
          'Add the 5 ms allowance to get 15.42 ms per node. Then multiply by 12.',
        ],
        solution:
          "For one node: 20 bytes × 10 bits / 19 200 = 10.42 ms on the wire, plus 5 ms = 15.42 ms. For twelve nodes that comes to **≈185 ms**. So an event at a node can wait up to 185 ms before the controller hears of it. If that's too slow, you can raise the baud rate, shorten the frames, poll urgent nodes more often, or choose a bus where nodes can speak for themselves.",
        answer: { type: 'number', value: 185, tol: 2, unit: 'ms' },
      },
      `## Throughput once you include the overhead
A bus's nominal bit rate isn't its true throughput. Arbitration and framing overhead take their share on every bus. To see how much, compare the time each bus needs to move a 256-byte block. You'll work out I2C, and the solution gives the others:`,
      {
        t: 'exercise',
        prompt:
          'How many milliseconds does it take to send 256 data bytes in one I2C write at 400 kHz? Count 9 clock periods per byte, one address byte, and one clock period each for START and STOP.',
        hints: [
          'Count the bytes on the wire first: 1 address byte + 256 data bytes = 257.',
          'Each byte takes 9 clock periods, so 257 × 9 = 2313. Add 2 for START and STOP to get 2315.',
          'Divide by the clock frequency: 2315 / 400 000 s.',
        ],
        solution:
          '(257 × 9 + 2) / 400 000 = **5.79 ms**. Now the comparison. The same 256 bytes take 22.2 ms on a UART at 115200 baud (2560 bits), and 0.205 ms on SPI at 10 MHz (2048 bits, with no per-byte overhead at all). On classical CAN at 500 kbit/s they need 32 frames of about 222 µs each, so at least 7.1 ms, and that assumes no higher-priority traffic gets in between.',
        answer: { type: 'number', value: 5.79, tol: 0.06, unit: 'ms' },
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Disabling the RS-485 driver when the transmit buffer is empty',
        md: 'The "transmit register empty" flag rises when the last byte moves into the shift register. That is a full byte time before its stop bit ends. If your firmware drops driver-enable on that flag, it chops off the last byte, and the receiver sees a frame with a damaged final byte or CRC, every time. The typical symptom is "CRC errors on every frame, but a capture at the sender\'s UART pin looks perfect". Wait for transmission *complete* instead.',
      },
      {
        t: 'worked',
        title: 'Timing driver-enable on a 9600-baud RS-485 link',
        problem:
          'A Modbus RTU controller sends an 8-byte request at 9600 baud, 8N1, over RS-485. Its firmware can take up to 0.5 ms to react to an interrupt (an illustrative figure: measure your own). Work out when it releases the driver, and whether the 3.5-character silent gap from the framing lesson gives the responder enough margin.',
        steps: [
          {
            ask: 'How long does one byte take, and the whole request?',
            md: '10 bits / 9600 bit/s = **1.042 ms** per byte. The request takes 8 × 1.042 ms = **8.33 ms**.',
          },
          {
            ask: 'What goes wrong if the driver is released on "transmit register empty"?',
            md: 'That flag rises when the last byte moves into the shift register, a full byte time before its stop bit ends. Releasing there cuts off about 1.04 ms of signal, which is the entire last byte, so the responder sees a CRC failure on every frame.',
          },
          {
            ask: 'If it waits for "transmission complete" instead, when is the driver actually off?',
            md: 'The flag rises as the last stop bit ends, 8.33 ms after the request started. With up to 0.5 ms of reaction time, the driver is off somewhere between **8.33 ms and 8.83 ms**.',
          },
          {
            ask: "Does the responder's gap leave enough margin?",
            md: '3.5 characters = 3.5 × 1.042 ms = **3.65 ms**. A responder that waits at least that long after the last byte starts driving no earlier than 8.33 + 3.65 = 11.98 ms. That is 3.15 ms after the latest moment the controller lets go, so the two drivers never overlap.',
          },
        ],
        takeaway:
          "Release on transmission complete, and check that your worst-case release is earlier than the responder's turnaround. At 9600 baud the margin here is 3.15 ms. The gap shrinks with the byte time when you raise the baud rate, but your interrupt latency does not, so recheck the margin every time you change the rate.",
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: adding a node to a live RS-485 bus',
        md: 'One node with its driver stuck on takes every node on the pair down with it. Before you connect a new or reflashed node to a working bus, check on the bench that its driver stays disabled from power-on through reset and boot, when the pin that controls it may not be configured yet (an external resistor that holds the driver disabled covers that window). Connect one node at a time and watch the bus for a few polling cycles before you add the next. Make sure you can disconnect the node quickly, so that a mistake costs a few polls and not a production outage.',
      },
      {
        t: 'callout',
        kind: 'decision',
        title: 'Matching arbitration to the system',
        md: "If one device naturally runs the conversation, use a controller/peripheral bus and poll. You get no arbitration and fully predictable timing. If many nodes generate events and priority matters, use CAN and let the wire arbitrate. If you need long distance with simple hardware and can accept polling, use RS-485 with a single controller. Avoid inventing collision-based schemes unless nothing else fits. They're the hardest to test, because the failure only happens when two nodes pick the same moment.",
      },
      `## A harder case: two nodes on a single-wire UART
Here is a design to reason through. Two microcontrollers share a 3.3 V half-duplex single-wire UART link. Each has TX and RX tied together onto one wire, and either may start a message. Their TX pins are push-pull.

The electrical problem comes first. Two push-pull outputs on one wire means contention whenever one sends a 0 while the other idles high. So before you think about any protocol, change the outputs to open-drain with a pull-up. That makes the line wired-AND, and a collision becomes harmless.

On the wired-AND line each node hears its own transmission, so it can compare. If it reads back a byte different from the one it sent, another node was transmitting.

That gives you collision *detection* per byte. It isn't CAN's lossless arbitration, because by the time a byte mismatches, the frame is spoiled.

Now add rules on top. On a mismatch, stop, wait a random time (longer for the lower-priority node), and retry. Protect frames with a CRC, and acknowledge them.

These are the elements CAN is built from, and here we've derived them from the properties of the wire. The spoiled frame is the reason CAN does the comparison per bit instead.`,
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: joining two outputs on one wire',
        md: "Two push-pull outputs driving opposite levels form a low-resistance path from supply to ground through both output stages, and the current can exceed what either pin is rated for. Configure both pins as open-drain, and confirm it in the firmware of both boards, before you connect the wire. Fit the pull-up, power the boards and measure the idle level (it should sit at the pull-up rail) before you send any data. Check the pin current limits in each datasheet's absolute maximum ratings rather than assuming a brief short is harmless.",
      },
    ],
    quiz: [
      {
        q: 'What must a transmitter do for bitwise arbitration to work?',
        kind: 'concept',
        choices: [
          {
            t: 'Read the bus during every bit and stop at once if it sent 1 but reads 0',
            ok: true,
            why: 'Reading back is how a node detects that another node overrode its bit. Because it withdraws before it disturbs anything further, the winning frame stays intact.',
          },
          {
            t: 'Wait a random time before each transmission so that two nodes rarely start together',
            why: "Random delays are for buses that can't arbitrate, where they make collisions less likely. Bitwise arbitration deals with a simultaneous start directly, so it has no need to avoid one.",
          },
          {
            t: 'Send its frame twice so that receivers can compare the two copies',
            why: 'Sending twice detects damage after it has happened. Arbitration prevents the damage in the first place, by having all but one sender withdraw.',
          },
        ],
      },
      {
        q: 'Why can two RS-485 nodes not arbitrate bit by bit the way CAN nodes do?',
        kind: 'circuit',
        choices: [
          {
            t: 'Its drivers actively drive both states, so two different bits give contention',
            ok: true,
            why: 'Arbitration needs one state that is merely "not driving", so that any other node can override it. On RS-485 both states are driven.',
          },
          {
            t: 'RS-485 is too slow for a node to read a bit back before the next one starts',
            why: "Speed isn't the obstacle. RS-485 runs at rates similar to or higher than CAN.",
          },
          {
            t: 'RS-485 transceivers cannot receive while their driver is enabled',
            why: 'Most transceivers can leave the receiver enabled while they transmit. The thing that\'s missing is a bus level that means "nobody is overriding me".',
          },
        ],
      },
      {
        q: 'Two I2C controllers start simultaneously and send exactly the same address and data. What happens?',
        kind: 'concept',
        choices: [
          {
            t: 'Neither detects a conflict; the target sees one normal transfer',
            ok: true,
            why: 'A controller loses arbitration only when it reads a bit different from the one it sent. With identical transfers, that never happens to either of them.',
          },
          {
            t: 'Both lose arbitration at the first bit and retry after the bus is free',
            why: 'To lose, a controller has to send 1 and read 0. When both send identical bits, that never occurs for either controller.',
          },
          {
            t: 'The bus locks up, because two controllers hold SCL at the same time',
            why: 'Both controllers drive the same levels and the same clock. Electrically, that is the same as a single controller.',
          },
        ],
      },
      {
        q: 'An I2C driver on a single-controller bus occasionally reports "arbitration lost". What should you suspect?',
        kind: 'circuit',
        choices: [
          {
            t: 'SDA read low when released: noise, a slow rising edge, or a misbehaving target',
            ok: true,
            why: "The hardware reports arbitration lost whenever the line doesn't match what it sent, whatever the reason. With only one controller on the bus, the cause is electrical.",
          },
          {
            t: 'A second controller must be hidden somewhere on the bus, perhaps inside a module',
            why: "It's possible in principle. But with only one controller in the design, the far more common cause is a line that didn't reach the high level in time.",
          },
          {
            t: "The target's address is too high to win arbitration against the controller",
            why: "Address values decide between competing controllers. When only one controller is transmitting, the target's address has no bearing on arbitration.",
          },
        ],
      },
      {
        q: "RS-485 firmware disables the driver as soon as the UART's transmit data register is empty. What does the receiving node see?",
        kind: 'code',
        choices: [
          {
            t: 'Frames with the last byte cut short, failing the CRC each time',
            ok: true,
            why: 'The flag rises while the final byte is still being shifted out. Turning the driver off at that moment truncates the byte on the wire.',
          },
          {
            t: 'Correct frames, but with a longer gap than necessary before the reply',
            why: "That's what you get from waiting for transmission complete. Disabling on the empty flag acts roughly a byte time too early.",
          },
          {
            t: 'Every byte duplicated, because the driver is switched twice per byte',
            why: "Driver-enable timing can't repeat data. All it decides is how much of the bit stream reaches the cable.",
          },
        ],
      },
      {
        q: 'Twenty sensor nodes on one cable each need to report rare alarms within 5 ms, with alarms prioritised. Which approach fits best?',
        kind: 'arch',
        choices: [
          {
            t: 'CAN, with the lowest identifiers given to the most urgent alarms',
            ok: true,
            why: 'Any node can transmit the moment the bus is idle. If two alarms start at once, the identifiers put them in order and neither is lost.',
          },
          {
            t: 'RS-485 with one controller polling every node in turn at a fixed rate',
            why: "At ordinary baud rates a polling cycle over twenty nodes takes far longer than 5 ms, and an alarm has to wait for its node's turn.",
          },
          {
            t: 'SPI with twenty chip selects, read by the controller in a loop',
            why: "A peripheral can't signal an alarm on SPI, so the controller would have to poll. SPI also isn't suited to a long shared cable.",
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ 12
  {
    id: 'proto-debug',
    title: 'Communication errors and troubleshooting',
    minutes: 50,
    summary:
      "How to find a communication fault: a fixed order of checks from power up to protocol, a catalogue of symptoms and what they mean, and how to use a logic analyser so that it doesn't mislead you.",
    skills: ['proto-debug', 'proto-logic-analyzer'],
    blocks: [
      `## Why you check faults in a fixed order
Communication faults are layered. A fault at a lower layer makes everything above it meaningless: there's no point studying the bytes if the voltage is wrong.

So the method in this lesson is to debug **from the bottom up, in a fixed order, changing one thing at a time**, and to write down each measurement.

The alternative is to change things at random, and it's worth seeing where that leads. Say a sensor that worked yesterday returns nothing today. You change the baud rate, swap two wires, re-flash, try another library and add a delay. After an hour you have a different non-working system, and no record of which change mattered.

## The ladder: six rungs from power to protocol`,
      {
        t: 'ascii',
        caption: "Check in this order, starting at rung 1. Don't skip a rung because you're sure it is fine.",
        text: `6. PROTOCOL    right command? byte order? CRC parameters? state of the device?
5. ADDRESSING  right I2C address / chip select / CAN identifier / port?
4. TIMING      baud rate, clock mode, clock speed, bit order
3. WIRING      TX->RX crossed? SDA/SCL swapped? MISO/MOSI? continuity? pull-ups? termination?
2. LEVELS      3.3 V vs 5 V vs RS-232? idle levels correct? edges reach the rails?
1. POWER + GND supply voltage AT THE CHIP? common ground between the boards?

   tool:  1-3 multimeter (then oscilloscope)   4-6 logic analyser with decoders`,
      },
      `Here is what you do on each rung.

**1. Power and ground.** Measure the supply at the device's own pins, not at the regulator. Check that there's a ground connection between every pair of boards.

Watch for one odd case here. A device that is unpowered but still connected to a bus can be partly powered *through* its signal pins, by way of its protection diodes, and it then behaves bizarrely.

**2. Levels.** With the bus idle, measure every line with a multimeter. You should see UART TX at the logic supply, SDA and SCL at the pull-up rail, CS high, and CAN_H and CAN_L both at about 2.5 V.

Then compare logic families. A 5 V signal into a 3.3 V pin, or RS-232 anywhere near an MCU, is a fault to fix before you go any further.

**3. Wiring.** Trace every wire from end to end. Check the crossover (TX→RX; SDO→MISO). Check that pull-ups exist once per line, and that termination exists twice per CAN or RS-485 bus. On a breadboard, suspect the contacts and the split power rails.

**4. Timing.** Check the baud rate and frame format, the SPI mode and bit order, and that the clock is slow enough for the wiring. Measure these, don't trust the settings: read a bit time off a capture.

**5. Addressing.** Is the transaction reaching the right device? Check the I2C address form (7-bit against 8-bit) and the strap pins, the correct CS line and its polarity, the right CAN identifier and filter, and the right serial port on the PC.

**6. Protocol.** Only now do you look at content: the command byte, the register number, the byte order, the CRC's parameters and coverage, whether the device needs an initialisation or wake-up sequence, and the timeouts.`,
      {
        t: 'callout',
        kind: 'why',
        title: 'Why bottom-up, when the bug is usually in the software?',
        md: "Because the rungs don't cost the same. Rungs 1 to 3 take two minutes with a multimeter, and they eliminate the faults that make every higher-level observation misleading. If you skip them and the answer turns out to be a loose ground wire, that costs you hours. If it turns out not to be, skipping them cost you nothing, but you couldn't have known that in advance.",
      },
      {
        t: 'check',
        questions: [
          {
            q: 'With an I2C bus idle, a multimeter reads 3.3 V on SDA and 0.1 V on SCL. What do you look into before decoding anything?',
            kind: 'circuit',
            choices: [
              {
                t: 'What holds SCL low',
                ok: true,
                why: 'An idle I2C line should sit at the pull-up rail. 0.1 V means a missing pull-up, a short or a device driving SCL low, and no higher rung can work until that is fixed.',
              },
              {
                t: 'The form of the target address',
                why: 'Addressing is rung 5. With a clock line that cannot rise, no address byte reaches any target.',
              },
              {
                t: 'Whether the clock is too fast',
                why: 'Clock speed matters when edges are slow, but this line never leaves 0 V. That is a level or wiring fault.',
              },
              {
                t: 'Whether SDA and SCL are swapped',
                why: 'Swapped wires would still leave both lines idling at the pull-up rail, so a swap cannot explain a line at 0.1 V.',
              },
            ],
          },
        ],
      },
      {
        t: 'worked',
        title: 'A 5 V sensor on a 3.3 V UART: rung 2 before you connect',
        problem:
          "A sensor module runs from 5 V, and you want to wire its TX to a 3.3 V MCU's RX at 115200 baud. Before connecting anything, you measure the sensor's TX at 5.0 V while idle. Check the level, size a resistive divider for this one-way line, and check that the divider is fast enough. The 20 pF of pin and wire capacitance is an illustrative figure.",
        steps: [
          {
            ask: 'What does the 5.0 V reading tell you?',
            md: 'It is a 5 V signal heading for a 3.3 V pin, which is the rung 2 fault this lesson says to fix before anything else. Leave it unconnected until the level is converted.',
          },
          {
            ask: 'Which divider brings 5 V below the 3.3 V rail?',
            md: "With 10 kΩ in series and 18 kΩ to ground, a high becomes 5.0 V × 18 / (10 + 18) = **3.21 V**, and a low stays at 0 V. Check that 3.21 V is above the MCU's VIH in its datasheet.",
          },
          {
            ask: 'Is the divider fast enough for 115200 baud?',
            md: 'The pin sees the two resistors in parallel: 10 kΩ × 18 kΩ / 28 kΩ = **6.43 kΩ**. With 20 pF the time constant is 6.43 kΩ × 20 pF = **129 ns**. A bit at 115200 baud lasts **8.68 µs**, about 67 times longer, so the edges settle well inside each bit.',
          },
          {
            ask: 'Does the other direction need anything?',
            md: "The MCU's TX gives the sensor's RX at most 3.3 V. Whether that counts as a high depends on the sensor's VIH, so look it up. A divider cannot raise a level, so if 3.3 V is too low you need a level shifter for that direction.",
          },
        ],
        takeaway:
          'A 10 kΩ / 18 kΩ divider gives 3.21 V with a 129 ns time constant. The habit carries over: measure the idle level first, convert before connecting, and ask the level question separately for each direction.',
      },
      {
        t: 'callout',
        kind: 'safe',
        title: 'Without breaking anything: measuring before you connect',
        md: "The lower rungs are measured with the boards as they are, before you add a connection. Measure a signal's idle level with a multimeter before you wire it to another board or to an analyser input: a 5 V or RS-232 line on a 3.3 V pin can damage it. Connect grounds first and disconnect them last. Don't drive signals into a board that is unpowered, since, as rung 1 notes, it can be partly powered through its protection diodes. Clip an oscilloscope's ground lead only to the circuit's ground, because on mains-earthed equipment that clip is tied to earth.",
      },
      `## Symptoms and what they point to
The ladder tells you the order to check in. Often the symptom itself also suggests which rung is most likely at fault. This table lists common symptoms, the layer (rung number) each usually points to, and what to suspect first.

| Symptom | Likely layer | First suspects |
|---|---|---|
| UART: complete silence | 3 | TX/RX not crossed, wrong pins, wrong port, no ground |
| UART: every character wrong | 4 or 2 | baud rate; inverted or RS-232 levels |
| UART: mostly right, some wrong, framing errors | 4, 1 | baud a few percent off, oscillator drift; noise; missing ground |
| UART: right letters, odd high-bit symbols | 4 | parity or data-bits mismatch |
| I2C: NACK on the address | 5, 3, 1 | wrong address or address form; device unpowered; no pull-ups; SDA/SCL swapped |
| I2C: SDA or SCL stuck low | 2, 3 | target left mid-byte (clock it out); short; missing pull-up |
| I2C: works slow, fails fast | 2 | pull-ups too large for the bus capacitance |
| SPI: all 0xFF | 3, 5 | CS not asserted, device unpowered, MISO floating |
| SPI: all 0x00 | 3, 6 | MISO stuck low; device not answering this command; MOSI/MISO swapped |
| SPI: values shifted by one bit | 4 | wrong CPHA/CPOL; clock too fast |
| CAN: endless retransmission | 5, 3 | no second node to ACK; bit-rate mismatch |
| Any: intermittent, worse with long wires | 2, 1 | capacitance, crosstalk, reflections, ground return shared with heavy loads |
| Any: works only with the probe attached | 1, 2 | the probe supplies the missing ground, or its capacitance tames a marginal edge |

**Intermittent faults** are the hardest rows in that table, because they have several distinct causes:

- Long wires add capacitance, which slows edges, and inductance, which causes ringing.
- Parallel wires in a ribbon cable couple edges into each other. This is called **crosstalk**. A fast SPI clock next to a quiet data line produces glitches that look like extra clocks or bits.
- A ground wire that also carries motor current has a voltage across it, and that voltage moves every signal's reference.

You separate these causes with experiments, one for each:

- Lower the bit rate. If that helps, you have a timing or edge problem.
- Separate or re-route the wires, pairing each signal with a ground. If that helps, it was crosstalk.
- Power the noisy load from a separate supply. If that helps, it was shared-ground noise.
- Look at the analog waveform with an oscilloscope, because a logic analyser has already thrown that information away.`,
      {
        t: 'check',
        questions: [
          {
            q: 'An intermittent UART fault: lowering the baud rate changes nothing, re-routing the wires changes nothing, and powering the motor from its own supply makes the errors stop. What was the mechanism?',
            kind: 'circuit',
            choices: [
              {
                t: 'Shared-ground noise',
                ok: true,
                why: "The experiment that worked took the motor's current out of the signal's ground return, so the moving ground reference was the cause.",
              },
              {
                t: 'Slow or ringing edges',
                why: 'Edge problems get better at a lower bit rate, and lowering the rate made no difference here.',
              },
              {
                t: 'Crosstalk between wires',
                why: 'Coupling between neighbouring wires is reduced by re-routing them, and that experiment made no difference.',
              },
              {
                t: 'A small baud-rate mismatch',
                why: 'A rate error has nothing to do with how the motor is powered, so the supply change would not have cured it.',
              },
            ],
          },
        ],
      },
      `## The method applied: three worked diagnoses
The table tells you where to look first. It doesn't tell you the cause. Only a **measurement** does that.

Each case below is written the way your own notes should be: the symptom, then what was measured on each rung in order, stopping at the first rung whose evidence is wrong.

**Case 1. Symptom: a terminal at 115200 baud shows a steady stream of wrong characters from a sensor board.**

| Rung | Measurement | Verdict |
|---|---|---|
| 1 Power, ground | 3.30 V at the board's regulator output and at the MCU; ground wire has continuity | pass |
| 2 Levels | TX idles at 3.3 V; both ends are 3.3 V logic | pass |
| 3 Wiring | characters do arrive, so TX reaches RX | pass |
| 4 Timing | narrowest pulse in a capture is 17.4 µs; 1 / 17.4 µs ≈ 57 500 | **fail** |

The cause: the board transmits at 57600 baud, half the terminal's rate. The narrowest pulse on a UART line is one bit wide, so 17.4 µs is the bit time, and 1 / 17.4 µs gives the rate. Notice what the evidence is. It's the measured bit time, and the garbage on the screen proved nothing by itself. Nothing above rung 4 was examined, and nothing needed to be.

**Case 2. Symptom: an I2C sensor answers on the bench at 400 kHz but NACKs intermittently once a 30 cm cable is added.**

| Rung | Measurement | Verdict |
|---|---|---|
| 1 Power, ground | 3.29 V at the sensor's VDD pin at the far end of the cable; ground continuous | pass |
| 2 Levels | multimeter: SDA and SCL idle at 3.3 V. Oscilloscope: SCL rises from 30 % to 70 % in 620 ns | **fail** (limit 300 ns) |

The cause: the pull-ups are too large for the capacitance the cable added. Here the evidence even gives you the numbers for the fix, in two steps.

First, work out the bus capacitance from the measured rise time. With the 4.7 kΩ resistors fitted, C_b = t_r / (0.8473 × R_p) = 620 ns / (0.8473 × 4.7 kΩ) ≈ 156 pF.

Second, use that capacitance to find the largest pull-up that meets the limit. At 400 kHz, R_p(max) is 300 ns / (0.8473 × 156 pF) ≈ 2.27 kΩ. So fit 2.2 kΩ (still above the 967 Ω minimum) and measure the edge again.

Notice which tool found this. A multimeter passed this rung, and a logic analyser would have decoded the bus without complaint. Only the oscilloscope shows the edge.

**Case 3. Symptom: an SPI flash chip returns 0xFF for every byte, in every mode.**

| Rung | Measurement | Verdict |
|---|---|---|
| 1 Power, ground | 3.31 V at the chip's VCC pin | pass |
| 2 Levels | idle: CS 3.3 V, SCLK 0 V at the chip's pins | pass |
| 3 Wiring | capture taken **at the chip's pins**: SCLK shows 32 pulses, MOSI carries 9F 00 00 00, but CS stays high throughout | **fail** |

The cause: the firmware toggles a GPIO that isn't the one routed to the chip's CS pin. The chip was never selected, so it never drove MISO, and the pull-up supplied the 0xFF. Changing the SPI mode (rung 4) or the command (rung 6) could never have helped. The evidence was one line that didn't move.

In all three cases the diagnosis is a sentence of the form "*this measurement* shows *this rung* is wrong". If you can't say that sentence yet, you're still guessing. Go back down the ladder and measure.`,
      {
        t: 'figure',
        caption:
          'An open-drain line rising through its pull-up. The rise time t_r is measured between 30 % and 70 % of the supply, as in case 2. The curve is an ideal RC charge, drawn to show the shape, not a capture.',
        svg: '<svg viewBox="0 0 640 260" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14"><path d="M90 210 V220" stroke="currentColor"/><path d="M90 40 V210 H610" fill="none" stroke="currentColor"/><path d="M90 50.0 H600" stroke="var(--line)" stroke-dasharray="4 4"/><text x="82" y="55" text-anchor="end" fill="currentColor">3.3 V</text><path d="M90 98.0 H600" stroke="var(--line)" stroke-dasharray="4 4"/><text x="82" y="103.0" text-anchor="end" fill="currentColor">70 %</text><path d="M90 162.0 H600" stroke="var(--line)" stroke-dasharray="4 4"/><text x="82" y="167.0" text-anchor="end" fill="currentColor">30 %</text><path d="M90 210.0 H600" stroke="var(--line)" stroke-dasharray="4 4"/><text x="82" y="215" text-anchor="end" fill="currentColor">0 V</text><polyline points="90.0,210.0 92.5,206.8 95.1,203.7 97.7,200.7 100.2,197.7 102.8,194.8 105.3,191.9 107.8,189.1 110.4,186.3 113.0,183.6 115.5,181.0 118.0,178.4 120.6,175.9 123.2,173.4 125.7,170.9 128.2,168.5 130.8,166.2 133.3,163.9 135.9,161.6 138.4,159.4 141.0,157.3 143.6,155.1 146.1,153.0 148.7,151.0 151.2,149.0 153.8,147.0 156.3,145.1 158.9,143.2 161.4,141.4 163.9,139.6 166.5,137.8 169.1,136.1 171.6,134.4 174.2,132.7 176.7,131.1 179.2,129.5 181.8,127.9 184.3,126.3 186.9,124.8 189.4,123.3 192.0,121.9 194.6,120.5 197.1,119.1 199.6,117.7 202.2,116.4 204.8,115.1 207.3,113.8 209.8,112.5 212.4,111.3 214.9,110.0 217.5,108.9 220.1,107.7 222.6,106.6 225.2,105.4 227.7,104.3 230.2,103.3 232.8,102.2 235.3,101.2 237.9,100.2 240.4,99.2 243.0,98.2 245.5,97.2 248.1,96.3 250.7,95.4 253.2,94.5 255.8,93.6 258.3,92.7 260.9,91.9 263.4,91.1 265.9,90.3 268.5,89.5 271.0,88.7 273.6,87.9 276.1,87.2 278.7,86.4 281.2,85.7 283.8,85.0 286.4,84.3 288.9,83.6 291.5,83.0 294.0,82.3 296.6,81.7 299.1,81.0 301.6,80.4 304.2,79.8 306.8,79.2 309.3,78.7 311.9,78.1 314.4,77.5 317.0,77.0 319.5,76.4 322.1,75.9 324.6,75.4 327.1,74.9 329.7,74.4 332.2,73.9 334.8,73.5 337.4,73.0 339.9,72.5 342.4,72.1 345.0,71.7 347.6,71.2 350.1,70.8 352.7,70.4 355.2,70.0 357.8,69.6 360.3,69.2 362.9,68.8 365.4,68.5 368.0,68.1 370.5,67.7 373.1,67.4 375.6,67.0 378.1,66.7 380.7,66.4 383.2,66.0 385.8,65.7 388.3,65.4 390.9,65.1 393.4,64.8 396.0,64.5 398.6,64.2 401.1,63.9 403.6,63.7 406.2,63.4 408.8,63.1 411.3,62.9 413.9,62.6 416.4,62.4 418.9,62.1 421.5,61.9 424.1,61.6 426.6,61.4 429.2,61.2 431.7,61.0 434.2,60.8 436.8,60.5 439.4,60.3 441.9,60.1 444.4,59.9 447.0,59.7 449.5,59.5 452.1,59.3 454.6,59.2 457.2,59.0 459.8,58.8 462.3,58.6 464.8,58.5 467.4,58.3 469.9,58.1 472.5,58.0 475.1,57.8 477.6,57.7 480.2,57.5 482.7,57.4 485.2,57.2 487.8,57.1 490.4,56.9 492.9,56.8 495.5,56.7 498.0,56.5 500.6,56.4 503.1,56.3 505.6,56.1 508.2,56.0 510.8,55.9 513.3,55.8 515.8,55.7 518.4,55.6 521.0,55.4 523.5,55.3 526.0,55.2 528.6,55.1 531.1,55.0 533.7,54.9 536.2,54.8 538.8,54.7 541.4,54.6 543.9,54.6 546.5,54.5 549.0,54.4 551.5,54.3 554.1,54.2 556.7,54.1 559.2,54.0 561.8,54.0 564.3,53.9 566.9,53.8 569.4,53.7 572.0,53.7 574.5,53.6 577.0,53.5 579.6,53.4 582.1,53.4 584.7,53.3 587.2,53.2 589.8,53.2 592.3,53.1 594.9,53.1 597.5,53.0 600.0,52.9" fill="none" stroke="var(--sig1)" stroke-width="2.5"/><path d="M135.5 162.0 V210" stroke="var(--copper)" stroke-dasharray="3 3"/><path d="M243.5 98.0 V210" stroke="var(--copper)" stroke-dasharray="3 3"/><path d="M135.5 232 H243.5" stroke="var(--copper)" stroke-width="2"/><text x="255.50653255155686" y="237" text-anchor="start" fill="currentColor">t_r = 0.8473 × R_p × C_b (rise from 30 % to 70 %)</text><text x="600" y="30" text-anchor="end" fill="currentColor">SCL released at t = 0, rising through R_p</text></svg>',
      },
      {
        t: 'worked',
        title: 'A silent UART link, measured rung by rung',
        problem:
          "Two 3.3 V boards, A and B, share a ground wire and two signal wires, and B never receives anything from A. With both boards powered and idle you measure: 3.30 V at each MCU's supply pin; continuity on the ground wire; 3.3 V at both ends of the wire from A's pin labelled TX; 0.4 V, drifting when you touch it, on the wire from A's pin labelled RX. B's silkscreen shows that the first wire lands on B's TX pin. These readings belong to the exercise; they are not a real capture.",
        steps: [
          {
            ask: 'Do rungs 1 and 2 pass?',
            md: 'The supply at both chips is 3.30 V and the grounds are joined, so rung 1 passes. A TX line idling at 3.3 V on 3.3 V logic is right for rung 2. The drifting 0.4 V line is the clue: nothing is driving it.',
          },
          {
            ask: 'What does a floating line tell you about the pins on it?',
            md: "An output always drives its line, so a line that floats has only inputs on it. That wire joins A's RX to B's RX.",
          },
          {
            ask: 'So what is on the first wire?',
            md: "It joins A's TX to B's TX: two outputs on one wire, while B's RX hears nothing. Rung 3, wiring, fails, because the link is not crossed.",
          },
          {
            ask: 'Why fix it before anyone sends data, and how?',
            md: 'Both outputs idle high, so the wire looks healthy for now. The first time one sends a 0 while the other holds a 1, two push-pull outputs fight. Power both boards down, swap the two wires at one end so that each TX meets an RX, then power up and measure again: each wire should now sit at 3.3 V, driven from one end.',
          },
        ],
        takeaway:
          'Two readings located the fault: one driven line and one floating line. The rule that a line with only inputs on it floats, while a line with an output on it sits at a firm level, works on any unknown wiring.',
      },
      {
        t: 'exercise',
        prompt: `A CAN node on a two-node bench network retransmits the same frame without end. You measure: 5.0 V at both transceivers' supply pins and a common ground; CAN_H and CAN_L both at about 2.5 V when idle; with the power off, **120 Ω** between CAN_H and CAN_L; both nodes configured for 500 kbit/s. Which rung of the ladder (1 to 6) does the evidence say is wrong?`,
        hints: [
          'Go up the ladder one rung at a time. For each measurement, ask yourself what value a healthy bus would give.',
          'The supply, ground and idle levels are what a healthy bus shows. So what should an unpowered, correctly terminated bus measure between CAN_H and CAN_L?',
          'Two 120 Ω terminators in parallel read 60 Ω. A reading of 120 Ω means one of them is missing. Which rung checks that termination exists at both ends?',
        ],
        solution:
          "Rung **3**, wiring. Rungs 1 and 2 pass: the supply, the ground and the idle levels are all what a healthy bus shows. The 120 Ω reading is the first evidence that fails. A correctly terminated bus reads 60 Ω, so one terminator is missing. With one end unterminated, reflections corrupt bits, the receiver never sees a valid frame to acknowledge, and the transmitter retries. The bit rate (rung 4) matched and was never the problem. Without the resistance measurement, though, you wouldn't have known it was irrelevant.",
        answer: { type: 'number', value: 3, tol: 0 },
      },
      {
        t: 'exercise',
        prompt:
          'An I2C bus with 3.3 kΩ pull-ups to 3.3 V fails at 400 kHz. On an oscilloscope you measure a 30 %–70 % rise time of 500 ns on SCL. Estimate the bus capacitance in picofarads from that measurement.',
        hints: [
          'Which formula from the I2C lesson links rise time, pull-up resistance and bus capacitance? You already know two of the three.',
          'The formula is t_r = 0.8473 × R_p × C_b. Rearranged for the unknown, C_b = t_r / (0.8473 × R_p).',
          'Put the numbers in: 500e-9 / (0.8473 × 3300). Then convert farads to picofarads.',
        ],
        solution:
          "C_b = 500 ns / (0.8473 × 3.3 kΩ) ≈ **179 pF**. You can take it one step further. With that capacitance, the largest resistor that meets 300 ns is 300 ns / (0.8473 × 179 pF) ≈ 1.98 kΩ, so 1.8 kΩ would do (the minimum is 967 Ω). You've turned a waveform into a component value, and that is the point of measuring instead of trying resistors at random.",
        answer: { type: 'number', value: 179, tol: 4, unit: 'pF' },
      },
      {
        t: 'predict',
        q: "Two boards exchange UART data. A is powered from a laptop, B from a battery. Only A's TX and B's RX are joined. B receives erratic data: sometimes correct, sometimes garbage, and it changes when you touch the boards. What is the fault?",
        choices: [
          {
            t: "There is no ground connection, so B has no stable reference for A's signal",
            ok: true,
            why: 'Without a shared ground, the voltage B sees depends on stray coupling between the two supplies. That coupling changes with touch and position.',
          },
          {
            t: 'The baud rates differ slightly, and touching the board shifts the oscillator',
            why: "A small baud error gives errors that depend on the data and the temperature. They wouldn't change because someone touched the board.",
          },
          {
            t: "B's RX pin needs a pull-up, because nothing defines its level between bytes",
            why: "A is actively driving the line both high and low, so the level is defined at A's end. The thing that's missing is the return path that gives those levels a meaning at B.",
          },
        ],
        reveal:
          'This is rung 1. "Changes when touched" is the signature of a floating reference: your body is completing a high-impedance path. The fix is to add the ground wire. In the scenario below you can find the same fault with a meter.',
      },
      {
        t: 'widget',
        name: 'protocol-debug',
        props: { scenario: 'no-common-ground' },
        caption:
          'Work up the ladder using the measurements on offer. Choose a diagnosis only once a measurement supports it.',
      },
      {
        t: 'widget',
        name: 'protocol-debug',
        props: { scenario: 'wrong-address' },
        caption:
          'In this one the driver was written from the datasheet, and every transaction is NACKed. Which rung is at fault?',
      },
      `## The logic analyser: the tool for rungs 4 to 6
The upper rungs are about what happens on several lines over time, and a multimeter can't show you that. A **logic analyser** can. It samples several lines at a fixed rate, compares each with a threshold, and stores 0s and 1s against time.

Cheap 8-channel USB units with the open-source PulseView/sigrok software are sufficient for everything in this section. No other tool shows the exact sequence of events on several lines at once, decoded.

### How to use one well
1. **Ground first.** Connect the analyser's ground to the circuit's ground before any signal probe. Without a ground, the capture means nothing.
2. **Check the voltage.** Confirm that the signal levels are within the analyser's input range and above its threshold. Many inexpensive analysers accept 0 to 5 V logic with a fixed threshold. They are not for RS-232, or for the CAN wires themselves (probe the transceiver's logic-side TX/RX instead).
3. **Choose the sample rate.** The next heading explains how.
4. **Trigger** on the start of the event: a falling edge on CS, on UART TX, or on SDA. Capture some time before the trigger as well.
5. **Add a decoder** and give it the settings you *believe* are in use. When the decoder reports errors (framing errors, missing ACKs, odd bit counts), they tell you which of your beliefs is wrong.
6. **Verify the decoder by hand once.** Decode one byte yourself with the cursors. A decoder given the wrong settings will still faithfully decode with them.

### Choosing the sample rate
The analyser sees the line only at its sample instants. Between two samples it knows nothing, so an edge can be recorded up to one sample period late. How fast you need to sample depends on what you're looking at:

- For a **clocked** bus (SPI, I2C), you need at least a few samples in each half-period of the clock, so that clock and data edges are placed in the right order. Sample at **4 times the clock frequency as a minimum, 10 times for comfort**.
- For a **UART**, the decoder must place its samples in mid-bit, as a receiver does. Again you need at least 4 samples per bit, and preferably 10 or more. Measuring an unknown baud rate accurately needs more than that: with 10 samples per bit, your bit-time measurement can be off by 10 %.
- To see **glitches** narrower than a bit, the glitch width sets the rate you need, and the bit rate doesn't come into it.

A sample rate that is too low doesn't produce an error message. It produces a clean-looking capture that is wrong, with missing clock pulses or data that appears to change on the wrong edge. If a decode looks impossible, raise the sample rate before you believe it.

### What a logic analyser can't show
A logic analyser reports only "above threshold" or "below". That hides slow edges, ringing, levels that sit at 1.5 V, and contention.

Here is how that can mislead you. An I2C line with far too weak a pull-up may decode perfectly on the analyser, whose threshold happens to be lower than the target chip's, while the target sees nothing.

The analyser's input capacitance also loads the line slightly. When the digits look right and the system still fails, the fault is analog and you need an **oscilloscope**.`,
      {
        t: 'exercise',
        prompt:
          'Your logic analyser samples at 24 MHz with all channels active. Applying the "at least 4 samples per clock period" rule, what is the highest SPI clock frequency, in MHz, that you should trust it to decode?',
        hints: [
          'The number of samples in each clock period is the sample rate ÷ the clock frequency.',
          'You want that ratio to be 4. Set it to 4 and solve for the clock frequency.',
        ],
        solution:
          "24 MHz / 4 = **6 MHz**. For a comfortable 10 samples per period it's only 2.4 MHz. So how would you debug a 20 MHz SPI link with this analyser? Slow the bus down for the capture. Logic bugs are still there at low speed, and if the fault vanishes at low speed, you've learnt that it is a timing or signal-integrity problem.",
        answer: { type: 'number', value: 6, tol: 0.1, unit: 'MHz' },
      },
      {
        t: 'exercise',
        prompt:
          'You capture a 115200-baud UART at 1 MHz. How many samples fall within each bit (to one decimal place)?',
        hints: [
          'Start with how long one bit lasts. The bit time at 115200 baud is 8.68 µs.',
          'Now compare that with the time between samples. The sample period at 1 MHz is 1 µs.',
        ],
        solution:
          '1 000 000 / 115 200 = **8.7** samples per bit. That\'s enough to decode. But a bit time read off this capture is uncertain by about 1 part in 9, which is too coarse to tell 115200 from a rate 5 % away. Use a higher sample rate when the question is "what exactly is the baud rate?".',
        answer: { type: 'number', value: 8.7, tol: 0.1 },
      },
      {
        t: 'check',
        questions: [
          {
            q: "You need to measure a baud rate near 9600 to within about 1 %. Going by this lesson's rule that 10 samples per bit leave about 10 % uncertainty, what sample rate do you need at least?",
            kind: 'concept',
            choices: [
              {
                t: 'About 1 MHz',
                ok: true,
                why: 'An uncertainty of about 1 part in N needs about N samples per bit, so 100 samples × 9600 bits per second is 960 kHz.',
              },
              {
                t: 'About 96 kHz',
                why: 'Ten samples per bit is enough to decode, but it leaves the bit-time measurement uncertain by about 10 %.',
              },
              {
                t: 'About 38 kHz',
                why: 'Four samples per bit is the minimum for decoding, and a measurement at that rate is uncertain by about a quarter of a bit.',
              },
              {
                t: 'About 19 kHz',
                why: 'Two samples per bit cannot reliably place a sample in mid-bit, let alone measure the bit time.',
              },
            ],
          },
        ],
      },
      {
        t: 'widget',
        name: 'logic-analyzer',
        props: { capture: 'mystery' },
        caption:
          'You have four unlabelled test points. Before you add a decoder, use the idle levels and edge patterns to decide which lines belong to a bus and which bus it is.',
      },
      {
        t: 'callout',
        kind: 'note',
        title: 'Identifying an unknown bus from its shape',
        md: `Each bus leaves a recognisable pattern on its lines, so you can often name the bus before you decode anything:

- One line that idles high, with irregular bursts of low pulses whose widths are multiples of one unit → **UART**. The unit is the bit time.
- Two lines that idle high, where one shows evenly spaced pulses in groups of nine and the other changes only while the first is low → **I2C**. The regular one is SCL.
- One line that goes low for the duration of a burst (CS), one with regular pulses in multiples of eight (SCLK), and one or two with data → **SPI**. The clock's level before the burst gives you CPOL.
- A line that never changes is power, ground, or an idle signal such as an interrupt or reset. A single pulse unrelated to the bursts is likely one of those too.`,
      },
      {
        t: 'callout',
        kind: 'mistake',
        title: 'Changing two things at once',
        md: 'Say you swap TX and RX and change the baud rate in the same attempt, and the link still doesn\'t work. Now you have no way to know whether the wiring was right before. Change one thing, observe, and then either keep the change for a stated reason or put it back. Keep notes as you go. A list such as "measured 3.29 V at the sensor\'s VDD pin; SDA idle 3.3 V; SCL idle 0.1 V" is what lets you, or a colleague, see the answer.',
      },
      {
        t: 'callout',
        kind: 'security',
        title: "The same tools read other people's buses",
        md: "Everything in this lesson (identifying a bus from its idle levels, finding a baud rate from the narrowest pulse, decoding with a logic analyser) is also the first step of hardware security assessment. An unlabelled header on a product is often a UART console or a flash chip's SPI bus. Practise it on hardware you own. As a designer, assume anyone can do the same to your product: debug consoles need authentication or removal, and secrets must not cross a board-level bus in the clear. The security section develops this.",
      },
      `## A harder case: one bad reading in a thousand
Here is an intermittent fault to work through. A board reads an SPI accelerometer correctly on the bench. In the product, it's mounted next to a motor driver and connected by a 20 cm ribbon cable, and roughly one reading in a thousand is wildly wrong. The firmware and all settings are identical.

Walk the ladder with the facts you have, asking one question per rung:

- **Power.** Is the sensor's supply dipping when the motor switches? (Put an oscilloscope on its VDD pin, triggered on the motor PWM.)
- **Ground.** Does motor current share the cable's ground wire?
- **Levels and wiring.** 20 cm of ribbon puts SCLK beside MISO (crosstalk) and adds capacitance that slows edges.
- **Timing.** Is the SPI clock near the limit for that cable?

Then run experiments, one at a time. Lower the clock by a factor of ten. Stop the motor. Re-order the ribbon so that each signal has a ground neighbour. Whichever experiment removes the errors names the mechanism.

Last, because no cable is perfect, add what the protocol lacks. Read the device's ID or status alongside the data as a sanity check, and reject implausible readings.`,
      {
        t: 'refs',
        items: [
          {
            title: 'sigrok wiki: protocol decoders',
            url: 'https://sigrok.org/wiki/Protocol_decoders',
            note: 'A list of the decoders available in PulseView and sigrok-cli. URL not load-tested from this environment.',
          },
          { title: 'PulseView (source repository)', url: 'https://github.com/sigrokproject/pulseview' },
        ],
      },
    ],
    quiz: [
      {
        q: 'An I2C sensor never acknowledges. What do you check first?',
        kind: 'circuit',
        choices: [
          {
            t: "Supply at the sensor's pins and the idle level of SDA and SCL, with a multimeter",
            ok: true,
            why: "Power and levels are the lowest rungs. If the device is unpowered or a line isn't pulled up, nothing on the higher rungs can work.",
          },
          {
            t: "The register address in the read command, against the datasheet's register map",
            why: 'A wrong register affects the data that comes back after the address has been acknowledged. Here the address byte itself is failing.',
          },
          {
            t: "Whether a different I2C library, or the vendor's example code, gets an acknowledge",
            why: "If you swap software before you've confirmed power, levels and wiring, you're testing the layer least likely to explain a total absence of acknowledgement.",
          },
        ],
      },
      {
        q: 'A capture of a 2 MHz SPI transfer taken at a 4 MHz sample rate shows data apparently changing on the sampling edge and some bytes with 7 clocks. What is the most probable explanation?',
        kind: 'concept',
        choices: [
          {
            t: 'The sample rate is too low: edges are misplaced and narrow pulses are missed',
            ok: true,
            why: "Two samples per clock period can't place clock and data edges in order, and can't guarantee that every pulse is seen. The bus is fine. It's the capture that is wrong.",
          },
          {
            t: 'The controller is using the wrong SPI mode, which moves data onto the sampling edge',
            why: 'A wrong mode still produces eight clocks per byte. Missing clock pulses point at the measurement instead.',
          },
          {
            t: 'The peripheral is stretching the clock, which hides one pulse in some bytes',
            why: "SPI has no clock stretching. The peripheral can't influence SCLK at all.",
          },
        ],
      },
      {
        q: 'A logic analyser decodes an I2C transaction perfectly, yet the target does not respond. An oscilloscope would most likely reveal:',
        kind: 'circuit',
        choices: [
          {
            t: "Slow rising edges, or a high level that does not reach the target's threshold",
            ok: true,
            why: 'The analyser reduces the waveform to "above" or "below" its own threshold. A marginal analog signal can satisfy the analyser and still not satisfy the chip.',
          },
          {
            t: 'A different sequence of bytes from the one the logic analyser decoded',
            why: "Both instruments observe the same wire. The oscilloscope adds information about voltage and edge shape. It doesn't change the logical content.",
          },
          {
            t: 'A wrong I2C address in the first byte, which the decoder displayed incorrectly',
            why: 'A wrong address shows up in the decoded bytes, and decoded bytes are what a logic analyser is good at showing.',
          },
        ],
      },
      {
        q: 'Which measurement tells you the most about a UART link that is completely silent, in the least time?',
        kind: 'circuit',
        choices: [
          {
            t: "A multimeter reading of each board's TX and RX pins at idle",
            ok: true,
            why: "A TX pin idles at the supply voltage. So two readings show you which pins are outputs, whether they're crossed, and whether anything is driving the line.",
          },
          {
            t: 'A long logic-analyser capture with a UART decoder at several baud rates',
            why: "That explores timing, which is a higher rung. If the wires aren't crossed or a board is unpowered, there's nothing on the line to decode.",
          },
          {
            t: 'Reading the UART error counters in firmware',
            why: 'With no signal arriving, the receiver records neither data nor errors. The counters stay at zero and tell you nothing new.',
          },
        ],
      },
      {
        q: 'An SPI link fails about once per thousand transfers in the product but never on the bench. Slowing the clock from 8 MHz to 1 MHz makes the errors disappear. What have you learnt?',
        kind: 'arch',
        choices: [
          {
            t: 'The fault is timing margin or signal integrity, not the command sequence',
            ok: true,
            why: 'A logic error in the protocol would show up at any speed. A fault that depends on the clock rate points to the physical layer.',
          },
          {
            t: "The device's datasheet maximum clock is wrong and should be reported to the vendor",
            why: "The datasheet figure assumes clean signals at the pins. Here the cable and the environment have reduced the margin, and that isn't the datasheet's doing.",
          },
          {
            t: 'The firmware has a race condition that only shows at high bus speeds',
            why: 'A race in firmware would depend on software timing, and the bus clock has no part in that. The experiment changed only the bus speed.',
          },
        ],
      },
      {
        q: 'Probing an unknown 4-pin header: pin 1 reads 0 V, pin 2 a steady 3.3 V that does not drop under a 10 kΩ load to ground, pin 3 sits at 3.3 V with brief bursts of low pulses at power-up, pin 4 floats near 3.3 V. What is the most likely function?',
        kind: 'security',
        choices: [
          {
            t: 'A UART: pin 1 ground, pin 2 supply, pin 3 TX, pin 4 RX',
            ok: true,
            why: 'A line that idles high and shows bursts of pulses at boot is a transmitting UART. A weakly pulled-up line that never moves is its receive input.',
          },
          {
            t: 'An I2C bus: pin 2 pull-up supply, pin 3 SDA, pin 4 SCL',
            why: "I2C needs a clock line that pulses in step with the data. A line that never changes while the other carries data can't be SCL.",
          },
          {
            t: 'An SPI bus without chip select: pin 3 MOSI, pin 4 MISO',
            why: 'SPI activity needs a regular clock burst on one line, as well as data on another. Here only one line shows any transitions.',
          },
        ],
      },
    ],
  },
];

export default { lessons } satisfies SectionPart;
