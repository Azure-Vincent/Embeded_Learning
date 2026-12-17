import { C, code, widget, SCOPE } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const RANGE_OK = C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/* True if [offset, offset + len) lies inside a buffer of buf_size bytes.
 * Written so that no intermediate result can wrap. */
bool range_ok(size_t offset, size_t len, size_t buf_size)
{
    if (offset > buf_size) {
        return false;
    }
    return len <= buf_size - offset;    /* offset <= buf_size, so this cannot wrap */
}

/* count * size with overflow detection. On success stores the product. */
bool mul_size(size_t count, size_t size, size_t *out)
{
    if (size != 0u && count > SIZE_MAX / size) {
        return false;                   /* the true product does not fit in size_t */
    }
    *out = count * size;
    return true;
}
`;

const BUILTINS = C`
#include <stdbool.h>
#include <stdint.h>

/* GCC and Clang: the builtin computes the mathematically exact result and
 * returns true if it does not fit in the type of *out. */
bool total_len(uint16_t header, uint16_t payload, uint16_t *out)
{
    return !__builtin_add_overflow(header, payload, out);
}

bool record_bytes(uint32_t count, uint32_t record_size, uint32_t *out)
{
    return !__builtin_mul_overflow(count, record_size, out);
}
`;

const PARSE_FIXED = C`
#include <stddef.h>
#include <stdint.h>
#include <string.h>

#define STORE_SIZE 256u
static uint8_t store[STORE_SIZE];

/* msg: [0..1] offset (LE), [2..3] count (LE), [4..] data. Returns 0 on success. */
int store_write(const uint8_t *msg, size_t msg_len)
{
    size_t offset, count;

    if (msg_len < 4u) {
        return -1;                              /* header incomplete */
    }
    offset = (size_t)msg[0] | ((size_t)msg[1] << 8);
    count  = (size_t)msg[2] | ((size_t)msg[3] << 8);

    if (count > msg_len - 4u) {
        return -1;                              /* claims more data than was received */
    }
    if (offset > STORE_SIZE || count > STORE_SIZE - offset) {
        return -1;                              /* would leave the store */
    }
    memcpy(&store[offset], &msg[4], count);
    return 0;
}
`;

const figWrap = `<svg viewBox="0 0 680 240" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor" role="img" aria-label="A 16-bit number line from 0 to 65535. The buffer occupies 0 to 255. The copy starts at 65530. The sum 65530 plus 10 wraps past 65535 back to 4, which is what the check compares with 256">
<defs><marker id="secb2-arrow-wrap" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<text x="340" y="26" text-anchor="middle" font-weight="600" fill="currentColor">16-bit values, 0 to 65535</text>
<g stroke="currentColor" stroke-width="1.5">
<rect x="40" y="96" width="100" height="24" fill="var(--ok-soft)"/>
<rect x="560" y="96" width="60" height="24" fill="var(--bad-soft)"/>
<path d="M40 120H620M62 114V126M140 114V126M620 114V126" fill="none"/>
</g>
<g text-anchor="middle" fill="currentColor">
<text x="90" y="113">buffer</text><text x="590" y="113">copy</text>
<text x="36" y="86">0</text><text x="64" y="86">4</text><text x="140" y="86">256</text>
<text x="555" y="86">65530</text><text x="630" y="86">65535</text>
</g>
<path d="M620 128C620 200 62 200 62 132" fill="none" stroke="var(--warn)" stroke-width="2" stroke-dasharray="6 4" marker-end="url(#secb2-arrow-wrap)"/>
<g text-anchor="middle" fill="var(--muted)">
<text x="340" y="206">65530 + 10 = 65540, stored in 16 bits as 4</text>
<text x="340" y="228">the check asks "is 4 &gt; 256?", gets no, and lets the copy run</text>
</g>
</svg>`;

export default {
  id: 'sec-b-integer-overflow',
  title: 'Integer overflows and length handling',
  minutes: 55,
  summary:
    "Fixed-width arithmetic wraps round. When a wrapped value feeds a bounds check or an allocation, the check passes and the copy that follows doesn't fit.",
  skills: ['sec-b-safe-length', 'sec-b-sanitizer-tests'],
  blocks: [
    `## What goes wrong when arithmetic doesn't fit

The previous lesson gave you a rule: compare the length with the destination size before you copy. This lesson is about how that comparison can itself give the wrong answer.

Every C integer type has a fixed number of bits. When a result doesn't fit, something other than the mathematical answer is stored. What gets stored depends on the kind of operation:

- **Unsigned** arithmetic is defined to wrap modulo 2ⁿ. \`65530 + 10\` in 16 bits is \`4\`.
- **Signed** overflow is [[Undefined behaviour]]. The hardware usually wraps in two's complement, but the compiler is entitled to assume it never happens, and it may delete checks that could only be true after an overflow.
- **Conversions** to a narrower type discard the high bits. Conversions between signed and unsigned keep the bit pattern and change its meaning, so \`-1\` becomes the largest unsigned value.

MITRE catalogues this as CWE-190 (integer overflow or wraparound), with CWE-191 for underflow. The weakness isn't the wrap on its own, though. The weakness is that the wrapped value is then *trusted* as a length, an index or a size. The usual end result is the buffer overflow of the previous lesson, reached through a check that looks correct.

### An example: a bounds check that passes when it shouldn't

A firmware update handler receives \`offset\` and \`len\` in each packet. It writes \`len\` bytes at \`offset\` into a 256-byte staging buffer, behind this bounds check:

\`\`\`c
uint16_t end = offset + len;
if (end > 256) return ERR_RANGE;
memcpy(&staging[offset], data, len);
\`\`\`

Try it with \`offset = 65530\` and \`len = 10\`. The 16-bit sum is 4, as we saw above, and 4 is not greater than 256. So the check passes, and the copy starts 65 kilobytes past the buffer.

## How it arises: the C rules behind the wrap

You might expect the processor to notice. On a Cortex-M or RV32 core the adder is 32 bits wide. It sets a carry flag when an unsigned result doesn't fit and an overflow flag for signed results. But compiled C code doesn't look at those flags after ordinary arithmetic.

So what your expression computes is decided by the rules of the language. Four of them matter here:

1. **Integer promotion.** Operands narrower than \`int\` (\`uint8_t\`, \`uint16_t\`, \`char\`, \`short\`) are converted to \`int\` before arithmetic. On a 32-bit MCU, \`uint16_t a = 65530, b = 10; a + b\` is the \`int\` 65540. Nothing has wrapped yet.
2. **The wrap happens on the conversion back.** Assigning 65540 to a \`uint16_t\`, or casting it, keeps the low 16 bits: 4.
3. **Usual arithmetic conversions.** If one operand is unsigned and at least as wide as \`int\`, a signed operand is converted to unsigned. \`if (len < sizeof buf)\` with \`int len = -1\` compares 4294967295 with the size.
4. **Promotion can create signed overflow.** \`uint16_t x = 65535; x * x\` multiplies two \`int\`s. The product, 4294836225, doesn't fit in a 32-bit \`int\`, so this expression is undefined behaviour even though every variable in it looks unsigned.

### The four patterns to look for

Those rules show up in real code as four patterns, and between them they produce most real defects:

| Pattern | Example | What goes wrong |
|---|---|---|
| Sum in a bounds check | \`if (off + len > size)\` | the sum wraps to a small number and passes |
| Product for a size | \`malloc(count * size)\` | the product wraps; the buffer is smaller than the loop that fills it expects |
| Subtraction of a header | \`n = len - HDR\` with \`len < HDR\` | unsigned underflow gives a huge length |
| Signed length | \`if (len > MAX) reject;\` with negative \`len\` | negative passes the test, then converts to a huge \`size_t\` in \`memcpy\` |

## What an adversary gains

The adversary gains the same three levels as with a buffer overflow (reset, changed data, changed control flow), because a buffer overflow is where the wrapped length ends up.

The condition is that the adversary controls a number that takes part in size arithmetic: a length field, a count, an offset. Protocol headers consist largely of such numbers, which is why parsers are the first place to look.`,
    {
      t: 'predict',
      q: 'On a 32-bit MCU, `offset` and `len` are `uint16_t`, and the buffer holds 256 bytes. The check is `uint16_t end = offset + len; if (end > 256) reject;`. Which input is accepted although it does not fit?',
      choices: [
        {
          t: 'offset = 65530, len = 10',
          ok: true,
          why: "The sum 65540 is computed as an int, then cut down to 16 bits when it's assigned: 65540 − 65536 = 4, and 4 is not greater than 256.",
        },
        {
          t: 'offset = 250, len = 10',
          why: "The sum is 260, which fits comfortably in 16 bits and is correctly rejected. For a wrap, the true sum has to be too big for the type. Being too big for the buffer isn't enough.",
        },
        {
          t: 'offset = 0, len = 256',
          why: "This one fits exactly: it writes bytes 0 to 255. It is accepted, and that's the right result.",
        },
        {
          t: 'None: the sum is computed in 32 bits because of integer promotion, so it cannot wrap',
          why: 'Promotion does make the addition 32 bits wide. But the result is then stored in a 16-bit variable, which keeps only the low 16 bits.',
        },
      ],
      reveal:
        'Promotion delays the wrap until the assignment to `end`. Suppose the code had compared `offset + len > 256` directly, without the 16-bit temporary. Then this particular case would have been caught on a 32-bit target, and missed again on a 16-bit one. Code that is only correct for one width of `int` is not correct.',
    },
    {
      t: 'figure',
      caption:
        'Not to scale. The check and the copy use different numbers: the 16-bit sum 65530 + 10 is stored as 4, which passes the test against 256, while the copy still starts at offset 65530, far past the buffer.',
      svg: figWrap,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'On a 32-bit MCU where `size_t` is 32 bits, what value does `n` hold after this code runs?',
          code: `uint8_t len = 2, hdr = 4;\nsize_t n = len - hdr;`,
          lang: 'c',
          kind: 'code',
          choices: [
            {
              t: '4294967294',
              ok: true,
              why: 'Both operands are promoted to `int`, so `len - hdr` is the `int` -2. Converting -2 to a 32-bit unsigned type keeps the bit pattern and reads it as 2³² − 2.',
            },
            {
              t: '254',
              why: 'That would be the result of an 8-bit subtraction. Operands narrower than `int` are promoted before the arithmetic, so the subtraction is done in 32 bits.',
            },
            {
              t: '65534',
              why: 'That is the 16-bit wrap of -2. Nothing in this expression is 16 bits wide: the arithmetic is done in `int` and the result is converted to a 32-bit `size_t`.',
            },
            {
              t: '-2, held as a negative size',
              why: '`size_t` is unsigned, so it has no negative values. The conversion keeps the bits of -2 and gives them an unsigned meaning.',
            },
          ],
        },
      ],
    },
    { t: 'callout', kind: 'sim', md: SCOPE },
    widget(
      'integer-overflow',
      { challenge: 'length-check' },
      'Find an offset and a length that the device accepts although the write doesn\'t fit. Then tick "use the corrected check" and confirm that the same values are now rejected. The buffer in the widget is 64 bytes, not 256, but the reasoning is identical.',
    ),
    widget(
      'integer-overflow',
      { challenge: 'alloc-size' },
      'Now try a multiplication. Choose a record count and a record size whose true product is large but whose stored product is small.',
    ),
    `### What the two tasks showed

In the first task, the device compared the *wrapped* sum with the buffer size and then copied the *true* length. In the second, the allocation used the wrapped product, while the loop that fills the records used the original count.

Both tasks come down to the same fault. Two parts of the program disagreed about a size, and the smaller figure was the one that was checked.

A natural first idea is to use a wider type. That moves the problem without removing it: a check done in 32 bits still wraps for 32-bit inputs. The reliable fix is to order the check so that no intermediate value can exceed the type. We'll write that check in a moment.

## How a team detects it

### Questions to ask in review

- For every \`+\`, \`*\`, \`-\` and \`<<\` on a value derived from input: what are the largest and smallest operands, and does the result fit in the type of the expression *and* in the variable it is stored in?
- Is any length or index held in a signed type? Is any size held in something narrower than \`size_t\`?
- When a header length is subtracted, where is it proven that the total is at least the header length?
- Do the check and the use operate on the same value in the same type?

### Tools that find it

- **Conversion warnings.** \`-Wconversion\` and \`-Wsign-conversion\` report every implicit narrowing and sign change, and \`-Wsign-compare\` (in \`-Wextra\`) reports mixed comparisons. They are noisy on old code. On a parser, that noise is your review list.
- **[[UndefinedBehaviorSanitizer]] in host builds.** \`-fsanitize=undefined\` catches signed overflow, bad shifts and out-of-range array indices at run time. Be clear about what it leaves out: unsigned wraparound is defined behaviour, so it is *not* reported by default. Clang offers \`-fsanitize=unsigned-integer-overflow\` as an extra, and GCC does not.
- **Static analysers and CERT C checkers**, which flag INT30-C (unsigned wrap), INT31-C (lossy conversion) and INT32-C (signed overflow).
- **Fuzzing** with length fields set to 0, 1, the maximum, and the maximum minus small numbers.

## The defence: three rules for size arithmetic

**Rule 1: do size arithmetic in \`size_t\`, and convert input fields to it once, at the edge.** "At the edge" means the point where the bytes enter your code, so that everything after it works in one type.

**Rule 2: rearrange the check so it subtracts from the known-good limit instead of adding to the unknown input.** \`len <= size - offset\` can't wrap once you know \`offset <= size\`.

**Rule 3: check multiplication by dividing the limit**, or use the compiler's checked-arithmetic builtins.

The next two listings show the rules as code.`,
    {
      t: 'check',
      questions: [
        {
          q: 'A handler allocates `count * 24` bytes. `count` is a 32-bit field from the request, and the product is computed in 32 bits. Which `count` makes the allocation only 8 bytes long?',
          kind: 'security',
          choices: [
            {
              t: '178956971',
              ok: true,
              why: 'The true product is 4294967304, which is 2³² + 8, so the stored product is 8. The loop that fills the records still runs 178956971 times.',
            },
            {
              t: '178956970',
              why: 'Its product, 4294967280, still fits in 32 bits, so the allocation is large and correct. A wrap needs a true product of 2³² or more.',
            },
            {
              t: '357913942',
              why: 'This product passes 2³² twice: 8589934608 − 2 × 4294967296 = 16. The allocation is small, but it is 16 bytes.',
            },
            {
              t: '1',
              why: 'One record of 24 bytes is allocated as 24 bytes. Small counts never get near the limit of a 32-bit type.',
            },
          ],
        },
      ],
    },
    code(RANGE_OK, 'host-tested', {
      caption:
        'Range and size checks that are safe against overflow. They were tested with offsets and lengths at 0, at the boundary, and at SIZE_MAX.',
      explain: [
        {
          lines: '9-11',
          md: 'Start by establishing that `offset` itself is inside the buffer (or exactly at its end). Without this, the subtraction on the next line could wrap.',
        },
        {
          lines: '12',
          md: 'The subtraction uses only trusted values and gives you the space that remains. The untrusted `len` is only compared with that. It is never added to anything.',
        },
        {
          lines: '18-20',
          md: "If `count` is bigger than the largest value whose product with `size` still fits, the multiplication would wrap. The division uses only the constant limit and one operand, so it can't overflow.",
        },
      ],
    }),
    {
      t: 'check',
      questions: [
        {
          q: 'Using `range_ok` as written above, which call returns `true`?',
          kind: 'code',
          choices: [
            {
              t: '`range_ok(256, 0, 256)`',
              ok: true,
              why: 'The offset is exactly at the end of the buffer, which the first test allows, and 0 bytes fit in the 0 bytes that remain. An empty write at the end touches nothing.',
            },
            {
              t: '`range_ok(250, 10, 256)`',
              why: 'Only 256 − 250 = 6 bytes remain after offset 250, and 10 is more than 6.',
            },
            {
              t: '`range_ok(SIZE_MAX, 2, 256)`',
              why: 'The first test catches the offset before any subtraction, because `SIZE_MAX` is greater than 256. A sum here would have wrapped to 1.',
            },
            {
              t: '`range_ok(257, 0, 256)`',
              why: 'A zero length does not make any offset acceptable. An offset past the end of the buffer is refused by the first test, whatever the length.',
            },
          ],
        },
      ],
    },
    code(BUILTINS, 'host-tested', {
      caption:
        'The same intent, written with the GCC/Clang checked-arithmetic builtins. C23 standardises equivalents in <stdckdint.h> (ckd_add, ckd_mul). Check that your toolchain provides the header before you rely on it.',
      explain: [
        {
          lines: '8',
          md: 'The addition is performed as if with unlimited precision. The low 16 bits are stored in `*out`, and the return value tells you whether information was lost. The compiler emits the add and then a test of whether the result still fits in 16 bits (for 32-bit operands, a test of the carry flag), so the check costs a couple of instructions.',
        },
      ],
    }),
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Checking for overflow after it happened, in signed arithmetic',
      md: `\`if (a + b < a)\` is a valid wrap test for operands of type \`unsigned int\` or wider. (For \`uint8_t\` or \`uint16_t\` operands on a 32-bit target it is always false: they are promoted to \`int\` and the sum doesn't wrap.)\n\nFor signed operands it's a different story. The overflow in \`a + b\` is undefined behaviour, so the compiler may assume it can't happen, and at \`-O2\` it can remove the test entirely.\n\nTest before the operation (\`if (b > INT_MAX - a)\`), or use \`__builtin_add_overflow\`, which is defined for signed types.`,
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Reject or clamp?',
      md: `When a length is out of range, you have two options: refuse the message, or clamp the length to what fits.\n\nClamp only where a shorter result is still *correct*, such as filling a display line. For commands, firmware blocks, keys and anything covered by a MAC or CRC, clamping changes the meaning of the data and hides the fact that the peer is misbehaving.\n\nIn those cases reject, count the rejection, and make the counter visible in diagnostics.`,
    },
    {
      t: 'worked',
      title: 'Sizing a log export without a wrapping product',
      problem: `A diagnostic command asks the device to export \`n_records\` records of \`rec_size\` bytes each into a 4096-byte buffer. Both fields are \`uint16_t\` values from the request, and the target is a 32-bit MCU. The current check is in the sketch below (\`record(i)\` stands for wherever the records come from). Find a request that passes the check but does not fit, write a check that cannot wrap, and test it on the host.`,
      code: C`
#define EXPORT_BUF 4096u
static uint8_t out[EXPORT_BUF];

uint16_t total = n_records * rec_size;
if (total > EXPORT_BUF) {
    return -1;
}
for (uint32_t i = 0; i < n_records; i++) {
    memcpy(&out[i * rec_size], record(i), rec_size);
}`,
      lang: 'c',
      steps: [
        {
          ask: 'In what type is `n_records * rec_size` computed, and where does the wrap happen?',
          md: `Both operands are promoted to \`int\`, so the product itself is exact for moderate values. The wrap happens when that \`int\` is stored in the 16-bit \`total\`, which keeps only the low 16 bits.\n\nThere is a second problem at the top of the range: 65535 × 65535 = 4294836225, which does not fit in a 32-bit \`int\` (maximum 2147483647). For large values the multiplication is itself undefined behaviour, which is rule 4 from earlier in the lesson.`,
        },
        {
          ask: 'Which request passes the check but does not fit?',
          md: `Any pair whose true product is 65536 or more and whose low 16 bits come to 4096 or less. With \`rec_size = 16\` and \`n_records = 4097\`, the product is 4097 × 16 = 65552, and \`total\` keeps 65552 − 65536 = 16.\n\n16 is not greater than 4096, so the check passes. The loop then writes 4097 × 16 = 65552 bytes into a 4096-byte buffer.`,
        },
        {
          ask: 'How do you write the check so that nothing can wrap?',
          md: `Apply rule 3 and divide the limit:\n\n\`\`\`c\nif (rec_size == 0u || n_records > EXPORT_BUF / rec_size) {\n    return -1;\n}\n\`\`\`\n\n4096 / 16 = 256, so at most 256 records of 16 bytes are accepted, and 256 × 16 = 4096 fills the buffer exactly. The largest offset the loop then uses is 255 × 16 = 4080. The division involves only the constant and one operand, so it can't overflow. A record size of 0 is refused as malformed, which also keeps the division defined.`,
        },
        {
          ask: 'Which requests does the host test send, and what must each return?',
          md: `(256, 16) must be accepted. (257, 16), (4097, 16) and (1, 0) must be rejected. (0, 16) is accepted and writes nothing.\n\nIn our host build with \`-fsanitize=address,undefined\`, the fixed check gave exactly those results. The original check let (4097, 16) through, and ASan stopped the loop with a global-buffer-overflow report.\n\nOne thing the build did *not* do: neither GCC nor Clang with \`-Wconversion\` warned about \`uint16_t total = n_records * rec_size;\`, because both operands were already 16 bits wide. The test is what catches this one.`,
        },
      ],
      takeaway:
        'For any product used as a size, compare one factor with the limit divided by the other, and refuse a zero divisor. Then test the largest product that fits, the next one up, and one whose true value wraps to something small.',
    },
    `## Verifying the defence

The tests for this lesson differ from the last one in one respect: the interesting values are near the limits of the *type* as well as the limits of the buffer.

- **Boundary tests at the type limits as well as the buffer limits.** For a 16-bit field: 0, 1, size−1, size, size+1, 0x7FFF, 0x8000, 0xFFFF, and pairs whose sum is exactly 2¹⁶ and 2¹⁶+1.
- Run them in a host build with \`-fsanitize=address,undefined\`. ASan catches the copy that the wrapped check let through.
- Compile the parser with \`-Wconversion -Wsign-conversion -Werror\`, so that a later edit which narrows a wider value into a small field (for example a \`size_t\` sum stored in a \`uint16_t\`) fails the build. Don't rely on the flags alone for the 16-bit case: when both operands are already \`uint16_t\`, GCC and Clang don't warn about \`uint16_t end = offset + len;\`, so the boundary tests above are what catch that one.
- If the code must also run on a 16-bit target, run the tests there or under an emulator, because promotion gives different results when \`int\` is 16 bits.`,
    {
      t: 'worked',
      title: 'Building the boundary-test table for a 512-byte buffer',
      problem: `A parser takes a 16-bit \`offset\` and a 16-bit \`len\` and writes into a 512-byte buffer. You have replaced the old check, \`uint16_t end = offset + len; if (end > 512) reject;\`, with \`range_ok(offset, len, 512)\`. Turn the list above into concrete test vectors and work out what each check does with them, so the test proves the new check is better.`,
      steps: [
        {
          ask: 'Which vectors test the buffer limit, and what should each do?',
          md: `| offset | len | true end | expected |
|---|---|---|---|
| 0 | 512 | 512 | accept (fills the buffer) |
| 0 | 513 | 513 | reject |
| 511 | 1 | 512 | accept |
| 512 | 0 | 512 | accept (empty write at the end) |
| 512 | 1 | 513 | reject |
| 513 | 0 | 513 | reject (offset outside the buffer) |

We ran both checks over these rows on the host: both give the expected answer for all six. That is why tests at the buffer limit alone never expose this defect.`,
        },
        {
          ask: 'Which vectors test the limits of the 16-bit type?',
          md: `Start with the sign boundary: (0x7FFF, 1) and (0x8000, 1). Their sums, 32768 and 32769, fit in 16 bits, so both checks reject them.\n\nThen the pairs whose true sum is exactly 2¹⁶ or 2¹⁶ + 1: (0xFFFF, 1) and (0xFFF0, 0x10) both sum to 65536, which the old check stores as 0; (0xFFF0, 0x11) sums to 65537, stored as 1.`,
        },
        {
          ask: 'What does each check do with those three wrap rows?',
          md: `The old check compares 0, 0 and 1 with 512 and accepts all three. \`range_ok\` rejects all three, because 65535 and 65520 fail its first test (\`offset > 512\`) before any subtraction happens. Our host run gave exactly these results.`,
        },
        {
          ask: 'How do you run the table so a regression is visible?',
          md: `Put the rows in a table-driven host test that asserts the expected result for each one and performs the real copy after every accept. Build it with \`-fsanitize=address,undefined -fno-sanitize-recover=all\` and run it in continuous integration.\n\nIf a later edit brings the 16-bit temporary back, the three wrap rows fail their assertions, and ASan reports the out-of-bounds copy they let through.`,
        },
      ],
      takeaway:
        'You need two families of test vectors: the buffer limits, which almost any check gets right, and the type limits, where only a check that cannot wrap gives the right answer.',
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: boundary values against a real handler',
      md: `Wrap cases are exactly the inputs that make a copy land far outside its buffer. On a board, that write can hit anything, and in an update handler like the one at the start of this lesson the next step may program flash. One test frame can leave a board that no longer boots.\n\nRun the full table on the host first. When you repeat it on hardware, use a development unit you own, keep a known-good image and a working debug-probe connection to restore it, and send one boundary frame at a time so that you know which one caused a fault.`,
    },
    {
      t: 'exercise',
      prompt: `Review this function from a configuration store. \`msg\` points to \`msg_len\` received bytes. There are three distinct length defects. Name each, give an input that triggers it, and write a corrected version.`,
      code: C`
#define STORE_SIZE 256u
static uint8_t store[STORE_SIZE];

/* msg: [0..1] offset (LE), [2..3] count (LE), [4..] data */
int store_write(const uint8_t *msg, uint8_t msg_len)
{
    uint16_t offset = msg[0] | (msg[1] << 8);
    uint16_t count  = msg[2] | (msg[3] << 8);
    uint16_t end    = offset + count;

    if (end > STORE_SIZE) {
        return -1;
    }
    memcpy(&store[offset], &msg[4], count);
    return 0;
}`,
      hints: [
        'Start before any of the arithmetic. What does the function read from `msg` if `msg_len` is 2?',
        '`count` says how many data bytes follow the header. Is it ever compared with how many bytes were actually received?',
        'Now look at the sum. Find an `offset` and a `count` whose 16-bit sum comes out small.',
      ],
      solution: `**The three defects**

1. **The header is read without a length check** (CWE-125). With \`msg_len < 4\` the function reads bytes that were never received.
2. **\`count\` is never compared with the received length.** Take a 6-byte message that claims \`count = 200\`. It carries 2 data bytes, so \`memcpy\` reads 198 bytes past the message. Stale buffer contents, possibly secrets, are copied into the store, where a later read command can return them.
3. **16-bit wraparound in \`offset + count\`** (CWE-190). \`offset = 0xFFF0, count = 0x0020\` gives \`end = 0x0010\`. The check passes, and the write starts at \`store[65520]\`, far outside the 256-byte array.

(There is a fourth thing to be suspicious of: \`msg_len\` is a \`uint8_t\`, so a caller with a longer buffer silently truncates the length.)

**Corrected version** (compiled with \`-Wall -Wextra -Wconversion\` and tested under ASan/UBSan):

\`\`\`c
${PARSE_FIXED}\`\`\`

**The tests.** Use \`msg_len\` 0, 3 and 4; a count one more than the data received; offset 256 with count 0 (accepted, writes nothing) and with count 1 (rejected); offset 0xFFF0 with count 0x20; and a full 256-byte write at offset 0.`,
    },
    widget('c-lab', {
      title: 'Fix the wrapping bounds check',
      prompt: `\`write_block\` guards a 16-byte buffer, but the check is computed in 8 bits. The tests call it with ordinary values and with values chosen so that the sum wraps. Rewrite the check so that no input can make it pass when the block does not fit. Keep the function signature.`,
      starter: C`
#include <stdio.h>
#include <stdint.h>
#include <string.h>

#define BUF_SIZE 16u

struct dev {
    uint8_t buf[BUF_SIZE];
    uint8_t armed;              /* must never change */
};

static struct dev d;

int write_block(uint8_t offset, uint8_t len, uint8_t fill)
{
    uint8_t end = (uint8_t)(offset + len);   /* defect: wraps at 256 */
    if (end > BUF_SIZE) {
        return -1;
    }
    for (uint32_t i = 0; i < len; i++) {
        d.buf[offset + i] = fill;
    }
    return 0;
}

int main(void)
{
    d.armed = 0;
    printf("%d\n", write_block(0, 16, 1));     /* fits exactly */
    printf("%d\n", write_block(8, 9, 2));      /* one too many */
    printf("%d\n", write_block(16, 0, 3));     /* empty write at the end */
    printf("%d\n", write_block(16, 240, 4));   /* 16 + 240 = 256 */
    printf("%d\n", write_block(255, 2, 5));    /* 255 + 2 = 257 */
    printf("armed=%d\n", d.armed);
    return 0;
}
`,
      solution: C`
#include <stdio.h>
#include <stdint.h>
#include <string.h>

#define BUF_SIZE 16u

struct dev {
    uint8_t buf[BUF_SIZE];
    uint8_t armed;              /* must never change */
};

static struct dev d;

int write_block(uint8_t offset, uint8_t len, uint8_t fill)
{
    if (offset > BUF_SIZE || len > BUF_SIZE - offset) {
        return -1;
    }
    for (uint32_t i = 0; i < len; i++) {
        d.buf[offset + i] = fill;
    }
    return 0;
}

int main(void)
{
    d.armed = 0;
    printf("%d\n", write_block(0, 16, 1));     /* fits exactly */
    printf("%d\n", write_block(8, 9, 2));      /* one too many */
    printf("%d\n", write_block(16, 0, 3));     /* empty write at the end */
    printf("%d\n", write_block(16, 240, 4));   /* 16 + 240 = 256 */
    printf("%d\n", write_block(255, 2, 5));    /* 255 + 2 = 257 */
    printf("armed=%d\n", d.armed);
    return 0;
}
`,
      tests: [{ name: 'boundary and wraparound cases', stdout: '0\n-1\n0\n-1\n-1\narmed=0' }],
      hints: [
        'Work out `(uint8_t)(16 + 240)` by hand. Is it greater than 16?',
        'Avoid adding the two untrusted numbers. What is the space remaining after `offset`, and can that subtraction wrap if you check `offset` first?',
        '`if (offset > BUF_SIZE || len > BUF_SIZE - offset) return -1;`',
      ],
      explain:
        'The starter accepted the fourth call because 256 truncates to 0, and wrote 240 bytes starting at the end of the buffer, through `armed` and beyond. The corrected check compares the untrusted length with the space that remains and performs no arithmetic on untrusted values that could wrap.',
    }),
    `## A harder case: sizes in a bootloader

Here is the same weakness somewhere with more at stake. A bootloader receives an image header with a 32-bit \`image_size\` and a 32-bit \`load_offset\` within a 0x38000-byte application slot. It erases \`(image_size + PAGE_SIZE - 1) / PAGE_SIZE\` pages and then writes the image.

Identify every place a wrap could occur, including the rounding expression, and write the two-line check that makes all later arithmetic safe.

Then decide which tests you would add to the bootloader's host test suite, and why \`image_size = 0xFFFFFFFF\` must be one of them.`,
    {
      t: 'refs',
      items: [
        { title: 'CWE-190: Integer Overflow or Wraparound', url: 'https://cwe.mitre.org/data/definitions/190.html' },
        {
          title: 'CWE-191: Integer Underflow (Wrap or Wraparound)',
          url: 'https://cwe.mitre.org/data/definitions/191.html',
        },
        {
          title: 'SEI CERT C Coding Standard',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/SEI+CERT+C+Coding+Standard',
          note: 'Rules INT30-C, INT31-C, INT32-C',
        },
        {
          title: 'GCC manual: Built-in Functions to Perform Arithmetic with Overflow Checking',
          url: 'https://gcc.gnu.org/onlinedocs/gcc/Integer-Overflow-Builtins.html',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'On a 32-bit MCU, what does this print?',
      code: C`
uint8_t a = 200, b = 100;
uint8_t c = a + b;
printf("%d %d\n", a + b, c);`,
      kind: 'code',
      choices: [
        {
          t: '`300 44`',
          ok: true,
          why: 'Both operands are promoted to int, so the expression `a + b` is 300. Storing it in a uint8_t keeps only the low 8 bits: 300 − 256 = 44.',
        },
        {
          t: '`44 44`',
          why: 'For this, the addition itself would have to be done in 8 bits. But operands narrower than int are promoted before any arithmetic happens.',
        },
        {
          t: '`300 300`',
          why: "An 8-bit variable can't hold 300. The assignment discards the bits that don't fit.",
        },
        {
          t: '`300 255`',
          why: "C integer conversions truncate; they don't saturate (stick at the maximum). You only get saturation where you write the code for it yourself.",
        },
      ],
    },
    {
      q: 'A handler is declared `void rx(const uint8_t *p, int len)` and begins `if (len > 64) return; memcpy(buf, p, len);` with `uint8_t buf[64]`. Which input class defeats the check?',
      kind: 'security',
      choices: [
        {
          t: 'A negative `len`: it passes the test, then becomes a huge `size_t`',
          ok: true,
          why: 'The comparison is signed, but the copy length is unsigned, and the conversion happens in the call to `memcpy`. The same bits end up meaning two different numbers.',
        },
        {
          t: '`len` equal to 64, which fills the array to its last byte',
          why: "Sixty-four bytes fit exactly in a 64-byte array, and a raw byte copy doesn't involve a terminator.",
        },
        {
          t: '`len` equal to 0, a copy of no bytes at all',
          why: "A zero-length copy writes nothing. It may be a protocol error, but it isn't a memory-safety defect.",
        },
        {
          t: 'No input: every `len` above 64 is rejected, so the check is complete',
          why: 'The check has an upper bound but no lower bound, and the type of `len` allows values below zero.',
        },
      ],
    },
    {
      q: 'Which rewrite of `if (offset + len > size) reject;` is safe for all `size_t` inputs?',
      kind: 'code',
      choices: [
        {
          t: '`if (offset > size || len > size - offset) reject;`',
          ok: true,
          why: "Once the first test has passed, the subtraction can't wrap, and the untrusted length is only ever compared.",
        },
        {
          t: '`if ((uint64_t)offset + len > size) reject;` on every platform',
          why: "This happens to work where size_t is 32 bits. The idea fails as soon as the operands are already as wide as the widest type, so it's a habit that doesn't scale.",
        },
        {
          t: '`if (len > size || offset + len > size) reject;`',
          why: "Bounding one operand doesn't stop the sum wrapping when the other operand is near the maximum of the type.",
        },
        {
          t: '`if (offset + len > size || offset + len < 0) reject;`',
          why: 'An unsigned value is never less than zero. So the added test is always false, and the compiler removes it.',
        },
      ],
    },
    {
      q: 'Your host tests run with `-fsanitize=undefined` under GCC and pass. A colleague says this proves the 16-bit length arithmetic never wraps. Is that right?',
      kind: 'concept',
      choices: [
        {
          t: 'No. Unsigned wraparound is defined behaviour, so UBSan does not report it',
          ok: true,
          why: 'UBSan reports undefined behaviour, and modulo arithmetic on unsigned types is fully defined by the standard. Only a consequence of the wrap, such as an out-of-bounds copy, may be caught, and it would be ASan that catches it.',
        },
        {
          t: 'Yes. UBSan instruments every arithmetic operation, signed or unsigned, and reports any wrap',
          why: 'UBSan instruments the operations whose overflow is undefined. For integers, that means the signed ones.',
        },
        {
          t: 'No, because sanitizers only work on 64-bit integers',
          why: 'Sanitizers instrument arithmetic at every width. The gap is in which overflows count as errors.',
        },
        {
          t: 'Yes, provided the tests reach 100% line coverage of the length arithmetic',
          why: "Coverage tells you which lines ran. It doesn't tell you which values flowed through them, and a wrap needs particular operand values.",
        },
      ],
    },
    {
      q: 'A parser computes `payload_len = total_len - HEADER_LEN` where both are `size_t` and `HEADER_LEN` is 8. What is the required check, and where?',
      kind: 'security',
      choices: [
        {
          t: '`total_len >= HEADER_LEN`, before the subtraction',
          ok: true,
          why: 'If the message is shorter than the header, the unsigned subtraction wraps to a number near SIZE_MAX, and the code then treats that number as a length.',
        },
        {
          t: '`payload_len >= 0`, after the subtraction',
          why: "An unsigned result is always at least zero. This test can't fail, so it protects nothing.",
        },
        {
          t: '`payload_len < total_len`, after the subtraction',
          why: 'A test placed after the subtraction relies on the reader recognising a wrap idiom. By then the wrapped value exists and may already have been used. State the precondition instead.',
        },
        {
          t: 'No check is needed because the protocol specification says messages are at least 8 bytes',
          why: 'The specification only binds honest senders. The parser receives bytes from whoever is connected.',
        },
      ],
    },
    {
      q: 'Why can `uint16_t w, h; uint32_t area = w * h;` misbehave on a 32-bit target for `w = h = 65535`?',
      kind: 'arch',
      choices: [
        {
          t: 'Both operands are promoted to signed `int`, and the product overflows it',
          ok: true,
          why: 'Signed overflow is undefined behaviour, and here it happens before any conversion to `uint32_t`. The type of the destination has no influence on the type the multiplication is done in. To fix it, cast one operand to uint32_t first.',
        },
        {
          t: 'The product is computed in 16 bits and truncated',
          why: 'Operands narrower than int are widened to int before the multiplication, so the operation is 32 bits wide.',
        },
        {
          t: 'It cannot misbehave: the result is assigned to a 32-bit unsigned variable, which is wide enough',
          why: 'The mathematical result does fit in 32 unsigned bits. But the expression is evaluated in a signed type whose maximum is half that.',
        },
        {
          t: 'The hardware multiplier of a Cortex-M cannot multiply 16-bit numbers',
          why: 'The multiplier handles 32-bit operands without trouble. The issue comes from the language rules, and the instruction set has nothing to do with it.',
        },
      ],
    },
  ],
} satisfies Lesson;
export const TESTED = { RANGE_OK, BUILTINS, PARSE_FIXED };
