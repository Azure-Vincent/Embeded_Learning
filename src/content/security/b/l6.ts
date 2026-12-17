import { C, code, widget, SCOPE } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const CT_SELECT = C`
#include <stddef.h>
#include <stdint.h>

/* Returns a if choose_a is 1, b if choose_a is 0, without a branch.
 * choose_a must be exactly 0 or 1. */
uint32_t ct_select_u32(uint32_t choose_a, uint32_t a, uint32_t b)
{
    uint32_t mask = (uint32_t)0 - choose_a;     /* 0x00000000 or 0xFFFFFFFF */
    return (a & mask) | (b & ~mask);
}

/* Read table[secret_index] while touching every entry, so that neither the
 * time nor the sequence of addresses depends on the index. */
uint8_t ct_lookup(const uint8_t *table, size_t n, size_t secret_index)
{
    uint8_t result = 0u;

    for (size_t i = 0; i < n; i++) {
        size_t x = i ^ secret_index;                    /* 0 only when i == index */
        /* (x | -x) has its top bit set for every non-zero x */
        uint8_t is_eq = (uint8_t)(1u ^ (uint8_t)((x | ((size_t)0 - x)) >> (sizeof(size_t) * 8u - 1u)));
        result |= (uint8_t)(table[i] & (uint8_t)(0u - is_eq));
    }
    return result;
}
`;

const VERIFY_FIXED = C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define TAG_LEN 16u

void mac_compute(const uint8_t *msg, size_t len, uint8_t tag[TAG_LEN]);
void audit_count(bool ok);                  /* does the same work for both outcomes */

bool msg_verify(const uint8_t *msg, size_t msg_len, const uint8_t *tag, size_t tag_len)
{
    uint8_t expect[TAG_LEN];
    uint8_t diff = 0u;
    bool ok;

    if (tag_len != TAG_LEN) {               /* a public property of the frame */
        return false;
    }
    mac_compute(msg, msg_len, expect);
    for (size_t i = 0; i < TAG_LEN; i++) {
        diff |= (uint8_t)(expect[i] ^ tag[i]);
    }
    ok = (diff == 0u);
    audit_count(ok);                        /* one path, whatever the result */
    return ok;
}
`;

export default {
  id: 'sec-b-side-channels',
  title: 'Side-channel leakage',
  minutes: 50,
  summary:
    "A function can return the right answer and still leak a secret through how long it takes, how much current it draws and what it radiates. We look at what leaks, why it leaks, and how you write and test code that doesn't.",
  skills: ['sec-b-side-channel', 'sec-b-constant-time'],
  blocks: [
    `## What the weakness is: a correct answer that still gives something away

This lesson is about code whose results are all correct, and which leaks a secret anyway.

Here's how that can happen. A function has its defined outputs, such as a return value or a reply on the wire. It also has physical behaviour while it runs: how long it took, how much current it drew, what it radiated. That behaviour depends on the values the function handled. A [[Side channel]] is information about secret data that escapes through the *physical behaviour* of a computation, and not through its defined outputs.

Let's make that concrete. A device verifies a 16-byte MAC on each command and answers "rejected" to every forgery. The MAC algorithm is sound and the key never leaves the chip. So what could an observer learn?

Suppose the comparison stops at the first wrong byte. Now measure the delay between the last byte of a command and the first byte of the reply, on the UART lines, with an oscilloscope. The delays fall into seventeen distinct groups. Each group corresponds to a number of leading tag bytes that matched. So the reply time reveals part of a tag the device was supposed to keep to itself, even though every reply said "rejected".

Three channels matter for microcontrollers:

| Channel | What is observed | What it depends on |
|---|---|---|
| **Timing** | duration of an operation | which branches were taken, how many loop iterations ran, cache or flash-access behaviour |
| **Power** | supply current over time | which instructions execute and the bits of the data they process |
| **Electromagnetic** | field near the chip or its decoupling network | the same switching currents, observed locally |

CWE-208 covers timing discrepancies, and CWE-1300 covers physical side channels.

## How it arises

Each channel has its own physical cause, so we'll take them one at a time.

**Timing.** A processor executes one instruction after another, and each takes a number of clock cycles. So the total time is set by which instructions ran. If a secret decides *which* instructions run, then the cycle count is a function of the secret. That can happen in several ways:

- an early \`return\` in a comparison,
- an \`if (key_bit)\` in a loop,
- a division or multiplication that takes a data-dependent number of cycles on some cores,
- a table lookup whose access time depends on the address.

That explains the seventeen groups in the MAC example above. They are 0 to 16 leading bytes matching in an early-exit comparison.

**Power.** Why would the supply current know anything about your data? In CMOS logic, significant current flows from the supply only when a node changes state. Charging a gate and wire capacitance to the supply voltage takes energy of roughly ½CV² per transition.

Now think about loading a 32-bit register. The number of bits that flip sets how much charge moves in that clock cycle. (For precharged buses it's the number of ones, which is called the [[Hamming weight]].) So the supply current carries a small component proportional to the data being processed. It sits on top of a large component that depends on the instruction sequence.

Two consequences follow. We'll keep both at concept level:

- A **single trace** can show the instruction sequence. If the code does different work for a 1 bit and a 0 bit of a key (as naïve modular exponentiation does), the bits can be read from the shape of one recording. This is called simple power analysis.
- With **many traces** and known inputs, statistics can pick the data-dependent component out of the noise. For each guess of one key byte, the analyst predicts the Hamming weight of an intermediate value for every recorded input, and checks which guess correlates with the measurements. This is differential, or correlation, [[Power analysis]].

The second one matters to you as a designer for two reasons. It attacks one key byte at a time, so the cost grows linearly with key length and not exponentially. And it works against a mathematically flawless cipher that was implemented without countermeasures.

**Electromagnetic.** The same currents flow through bond wires and power rails, and they radiate. A small probe near the package observes them without modifying the board, and it can be positioned to favour one part of the die.

## What an adversary gains

They gain the secret that the computation depends on: a PIN or MAC tag from a comparison, a key from a cipher. Each channel has conditions, and you should weigh them in the threat model:

- **Timing:** the ability to submit inputs and measure response time. Coarse measurements over a network need large differences or many samples. A logic analyser on a local interface resolves single clock cycles.
- **Power and EM:** physical possession, measurement equipment, the ability to trigger many operations with known inputs or outputs, and time. This is a laboratory activity. But in an attack-and-defend competition, or for a product whose value lies in its keys (a payment terminal, a pay-TV decoder, an HSM), a laboratory is exactly what the adversary has.

Keep the channels separate in your head. A software-only countermeasure that is perfect against timing doesn't stop power analysis, so each channel needs its own answer.`,
    {
      t: 'figure',
      caption:
        'Illustrative, not measured: the time a 16-byte tag comparison takes against the number of leading bytes that match. The early-exit loop gives seventeen levels, one for each count from 0 to 16, and the constant-time loop takes the same time for all of them.',
      svg: `<svg viewBox="0 0 700 260" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <line x1="90" y1="200" x2="665" y2="200" stroke="currentColor"/>
  <line x1="90" y1="30" x2="90" y2="200" stroke="currentColor"/>
  <text x="80" y="40" text-anchor="end" fill="currentColor">time</text>
  <line x1="100" y1="70" x2="644" y2="70" stroke="var(--sig2)" stroke-width="3"/>
  <text x="100" y="56" fill="currentColor">constant time: the same for every input</text>
  <circle cx="100" cy="190" r="4.5" fill="var(--sig1)"/><circle cx="134" cy="183.5" r="4.5" fill="var(--sig1)"/><circle cx="168" cy="177" r="4.5" fill="var(--sig1)"/><circle cx="202" cy="170.5" r="4.5" fill="var(--sig1)"/><circle cx="236" cy="164" r="4.5" fill="var(--sig1)"/><circle cx="270" cy="157.5" r="4.5" fill="var(--sig1)"/><circle cx="304" cy="151" r="4.5" fill="var(--sig1)"/><circle cx="338" cy="144.5" r="4.5" fill="var(--sig1)"/><circle cx="372" cy="138" r="4.5" fill="var(--sig1)"/><circle cx="406" cy="131.5" r="4.5" fill="var(--sig1)"/><circle cx="440" cy="125" r="4.5" fill="var(--sig1)"/><circle cx="474" cy="118.5" r="4.5" fill="var(--sig1)"/><circle cx="508" cy="112" r="4.5" fill="var(--sig1)"/><circle cx="542" cy="105.5" r="4.5" fill="var(--sig1)"/><circle cx="576" cy="99" r="4.5" fill="var(--sig1)"/><circle cx="610" cy="92.5" r="4.5" fill="var(--sig1)"/><circle cx="644" cy="86" r="4.5" fill="var(--sig1)"/>
  <text x="370" y="178" fill="currentColor">early exit: one step per matching byte</text>
  <text x="100" y="220" text-anchor="middle" fill="currentColor">0</text>
  <text x="236" y="220" text-anchor="middle" fill="currentColor">4</text>
  <text x="372" y="220" text-anchor="middle" fill="currentColor">8</text>
  <text x="508" y="220" text-anchor="middle" fill="currentColor">12</text>
  <text x="644" y="220" text-anchor="middle" fill="currentColor">16</text>
  <text x="372" y="248" text-anchor="middle" fill="var(--muted)">leading tag bytes that match</text>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A product moves from a 16-byte MAC tag to a 32-byte tag but keeps the early-exit comparison. How does that change what the reply timing gives away?',
          kind: 'concept',
          choices: [
            {
              t: 'There are now 33 timing groups, each still revealing a prefix',
              ok: true,
              why: 'An early exit after 0 to 32 matching bytes gives 33 distinct durations. Each byte still shows up in the timing on its own, so a longer tag adds bytes to the leak and does not remove it.',
            },
            {
              t: 'The leak closes, because 32 bytes are too many to guess',
              why: 'Guessing the whole tag at once would be hopeless, but the timing lets each byte be confirmed separately. Doubling the length roughly doubles the work; the signal is still there.',
            },
            {
              t: 'There are still 17 groups, since the loop compares in 16-byte blocks',
              why: 'An early-exit byte loop has no blocks. It stops at the first wrong byte, wherever that byte is among the 32.',
            },
            {
              t: 'Timing now depends on the message, not on the tag',
              why: 'The message affects how long the MAC computation takes, and that is the same for every guess at the tag. The comparison afterwards still depends on how many leading tag bytes match.',
            },
          ],
        },
        {
          q: 'Using the model in which a precharged bus draws current in proportion to the number of ones it carries, which 32-bit value moves the most charge when it is loaded?',
          kind: 'circuit',
          choices: [
            {
              t: '0x7FFFFFFF',
              ok: true,
              why: 'It has 31 bits set, more than any other choice. In this model the current follows the Hamming weight, so the value with the most ones draws the most.',
            },
            {
              t: '0x80000000',
              why: 'It is the largest number when read as unsigned, but it has only one bit set. The model counts ones, not numeric size.',
            },
            {
              t: '0xFFFF0000',
              why: 'Sixteen bits are set. That is a lot, but another choice has more.',
            },
            {
              t: '0x0F0F0F0F',
              why: 'Sixteen bits are set, spread across every byte. Where the ones sit makes no difference in this model, only how many there are.',
            },
          ],
        },
      ],
    },
    {
      t: 'predict',
      q: 'In the timing model below, each matching byte adds 8 time units to a comparison and each measurement has random noise with a spread of about 6 units. With one measurement per candidate, the right candidate is often not the slowest. What does averaging 25 measurements per candidate do?',
      choices: [
        {
          t: 'The noise in each average shrinks about fivefold while the 8-unit difference stays',
          ok: true,
          why: "The right candidate then separates clearly. Averaging N independent samples reduces the random spread by √N. The systematic difference isn't reduced, because it's the same in every sample.",
        },
        {
          t: 'Nothing useful: noise is random, so averaging cannot remove it',
          why: "Randomness is what makes averaging work. Independent errors partly cancel each other, and a fixed offset doesn't cancel.",
        },
        {
          t: 'It reduces both the noise and the 8-unit difference by the same factor, so nothing is gained',
          why: 'The difference is present in every sample with the same sign, so the mean keeps it in full. Only the random part shrinks.',
        },
        {
          t: 'It makes the measurement 25 times more accurate',
          why: 'The improvement follows the square root of the number of samples, and the square root of 25 is 5.',
        },
      ],
      reveal:
        'This is why "the difference is far smaller than the jitter" is not a defence. The ratio between the two only sets how many samples are needed, and adding noise only raises that number.',
    },
    {
      t: 'callout',
      kind: 'sim',
      md:
        SCOPE +
        ` The timing values you'll see come from a model (base time plus a fixed cost per matching byte plus noise). They are not measurements of any processor.`,
    },
    widget(
      'timing-attack',
      { defence: 'none' },
      'You met this model in lesson 3. This time treat it as a measurement problem: raise the noise, lower the number of samples, and find the point at which the recovered digit becomes unreliable. Then find how many samples restore it.',
    ),
    widget(
      'timing-attack',
      { defence: 'constant-time' },
      'With the constant-time comparison, increase the samples as far as the widget allows. Does any candidate separate?',
    ),
    `### What the two runs showed: hiding a leak versus removing it

Against the early-exit comparison, more noise only meant more samples. The signal was always there, and enough averaging found it.

Against the constant-time comparison, no number of samples helped. The quantity being estimated doesn't depend on the guess, so there's nothing for the averaging to find.

Those are two different kinds of defence. The first is *hiding* a leak, and the second is *removing* it. Prefer removal wherever it's possible. Treat added noise or random delay as a way to raise the cost of the leaks you can't remove.

## How a team detects it

**Review questions:**

- Which variables are secret (keys, PINs, tags, nonces before use, intermediate cipher state)? Mark them in the code.
- Does any branch condition, loop bound, array index, or early return depend on a marked variable?
- Does anything *after* the secret-dependent operation differ between outcomes: a log write, a flash write to a failure counter, a longer error message?
- Which library performs the cryptography? Does its documentation claim constant-time behaviour and side-channel countermeasures for this platform?
- For the hardware: does the MCU's AES or public-key accelerator document side-channel resistance? Many general-purpose accelerators don't claim any, so check the datasheet instead of assuming.

**Why review alone isn't enough, and you need to measure.** Source code shows what you intended. Three things sit between that intent and what the device does:

- The compiler is free to turn a branch-free expression into a branch, or a full loop into an early-exit one, if the observable result is the same.
- The processor may take a variable number of cycles for some instructions.
- A library call you didn't write may branch internally.

So whether the device leaks is a property of the binary on the silicon, and you can only learn it there.

**How to measure timing**, on hardware you own. Drive two classes of input: for example "tag wrong in the first byte" and "tag wrong in the last byte", or fixed versus random inputs. Record many execution times for each class, using a cycle counter, or a GPIO toggled around the operation and a logic analyser. Then compare the two distributions with a statistical test such as Welch's t-test.

A consistent difference is a leak. The absence of one is evidence only at the resolution and sample count you used, and you should say so in the report.

**For power and EM**, the equivalent is a leakage assessment on a measurement bench: the same fixed-versus-random idea, applied to traces. It needs equipment and experience. For most teams the practical decisions are to use a library or secure element with evaluated countermeasures, and to keep long-term keys away from general-purpose code.

## The defences

### Constant-time programming

Timing is the channel you can remove in software, by writing code whose duration doesn't depend on secrets. That's called **constant-time programming**, and it comes down to three rules for every marked secret: **no secret-dependent branches, no secret-dependent loop counts, no secret-dependent memory addresses.**

The comparison from lesson 3 follows the first two. Selection and table lookup need the same care:`,
    code(CT_SELECT, 'host-tested', {
      caption:
        'A branch-free selection, and a lookup that touches every entry. Both were functionally tested on the host for every index. Whether the compiled code is branch-free is a separate question, and you must check it in the disassembly of the target build.',
      explain: [
        {
          lines: '8',
          md: 'In unsigned arithmetic, subtracting 1 from 0 gives all ones, and subtracting 0 gives zero. So the mask is built with arithmetic. A comparison would do the same job, but the compiler would turn it into a conditional branch.',
        },
        {
          lines: '9',
          md: 'Both `a` and `b` are read and combined every time, whichever one is wanted. On a Cortex-M this is a handful of AND/BIC/ORR instructions with no change of control flow.',
        },
        {
          lines: '18-23',
          md: 'Every table entry is read on every call, so the sequence of memory addresses is fixed. `is_eq` is 1 for exactly one iteration. Its mask keeps that entry and zeroes all the others.',
        },
      ],
    }),
    {
      t: 'check',
      questions: [
        {
          q: 'A caller passes `choose_a = 2` to `ct_select_u32(choose_a, a, b)`. What comes back?',
          kind: 'code',
          choices: [
            {
              t: 'Bit 0 from `b` and the other 31 bits from `a`',
              ok: true,
              why: '0 - 2 is 0xFFFFFFFE, so the mask keeps every bit of `a` except bit 0, and `~mask` takes bit 0 from `b`. That is why the comment requires exactly 0 or 1: the function has no branch that could catch a bad argument.',
            },
            {
              t: '`a`, because any non-zero value counts as true',
              why: 'That is how `if` treats a value. This function never tests the value; it builds a mask from it with arithmetic, and only 1 gives a mask of all ones.',
            },
            {
              t: '`b`, because only 1 selects `a`',
              why: 'Only 0 gives a mask of all zeros. With 2, the mask has 31 ones in it, so most bits come from the other argument.',
            },
            {
              t: 'Zero, because the mask is invalid',
              why: 'Unsigned arithmetic has no invalid mask. 0 - 2 wraps to a definite value, and the AND and OR then mix the two inputs bit by bit.',
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Assuming the compiler preserves constant-time source',
      md: `An optimiser reasons about values. It doesn't reason about time. So it can legally compile a loop that ORs differences together into one that exits early, once the accumulator can no longer return to zero. It can also turn a mask-based select into a conditional branch. Both changes give the same results, and both bring the leak back.

Here's what to do about it:

- Check the disassembly of the release build (\`arm-none-eabi-objdump -d\`) for conditional branches inside the function.
- Repeat that check after every compiler upgrade or optimisation-level change.
- Prefer the constant-time primitives of a maintained cryptographic library, which are written and tested with this in mind.`,
    },
    `One more point before we leave timing. Make the **whole path** uniform, and not only the comparison. Reject wrong lengths on public information only, do the same bookkeeping for success and failure, and answer after the same amount of work.

### Against power and EM analysis (concepts)

Constant-time code does nothing about the current the chip draws. For power and EM there are four families of countermeasure, and you should know what each one does and doesn't achieve.

- **[[Masking]].** Before processing, split each secret value into two or more random shares (for example \`s = s1 XOR s2\`, with \`s1\` fresh and random each run), and compute on the shares so that no register ever holds the secret itself. The power drawn in any one cycle then depends on random values, and averaging over many traces no longer converges on the key. Masking a cipher correctly is specialised work, so use an implementation that has been evaluated.
- **Hiding.** Reduce the signal, or desynchronise the measurements. That covers random delays and shuffled operation order so that traces don't align, noise generation, and balanced logic styles and on-chip regulation in dedicated hardware. Hiding raises the number of traces needed. It doesn't eliminate the leak.
- **Limiting use.** Fewer operations with one key means fewer traces. Derive a session key per exchange, cap the number of failed operations (the limiter from lesson 3 doubles as a trace limiter), and keep long-term keys for rare operations.
- **Dedicated hardware.** A [[Secure element]] or a certified accelerator implements these countermeasures in silicon and keeps the key out of the application processor entirely.`,
    {
      t: 'worked',
      title: 'Following one masked byte through an XOR',
      problem: `Masking splits a secret byte \`s\` into two shares with \`s = s1 XOR s2\`, where \`s1\` is fresh and random on each run. Take \`s = 0x3C\`, and on this run \`s1 = 0xA7\`. The computation has to XOR the secret with a public byte \`p = 0x55\`. Follow the values to see what a register ever holds.

This is a concept example. A real cipher has non-linear steps that need far more care, which is why the lesson tells you to use an evaluated implementation.`,
      steps: [
        {
          ask: 'What is the second share?',
          md: '`s2 = s XOR s1 = 0x3C XOR 0xA7 = 0x9B`. The device stores and processes 0xA7 and 0x9B; neither of them is 0x3C.',
        },
        {
          ask: 'How do you apply the XOR with `p` without ever forming `s`?',
          md: 'XOR is linear, so apply it to one share only: `s2\' = 0x9B XOR 0x55 = 0xCE`. The pair (0xA7, 0xCE) now represents `s XOR p`. To check the arithmetic: 0xA7 XOR 0xCE = 0x69, and 0x3C XOR 0x55 = 0x69. The masked code itself never does that recombination until a result is meant to leave.',
        },
        {
          ask: 'On the next run `s1` is different. What happens to the register that held 0x9B?',
          md: 'It holds `s XOR s1` for the new `s1`, a different value. Because `s1` is uniformly random, over many runs that register takes every value from 0x00 to 0xFF equally often, whatever `s` is. The current drawn when it is loaded follows `s1`, so averaging many traces averages over `s1`, and the statistics no longer converge on `s`.',
        },
        {
          ask: 'What would undo the protection without changing any result?',
          md: 'Any moment where the two shares meet in one register, for example code (or a compiler) that computes `s1 XOR s2` early. Or a random source that returns the same `s1` every run: then `s2` is `s` XOR a constant, and its Hamming weight depends on `s` again. Both mistakes pass every functional test.',
        },
      ],
      takeaway:
        'Masking works only while every intermediate value is a share that depends on fresh randomness. Its two failure modes, shares combined too early and randomness that is not fresh, are invisible to functional tests, so use an evaluated implementation and treat the random source as part of the countermeasure.',
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Software countermeasures or a secure element?',
      md: `The answer depends on who the adversary is, so start from the threat model.

Suppose it includes an adversary with physical possession and measurement equipment, and the asset is a long-term key shared by many devices. Then software on a general-purpose MCU is the weak choice. Constant-time code answers timing only, and home-made masking is easy to get subtly wrong. Putting the key in a secure element, or using per-device keys so that one extracted key is worth one device, changes the economics more than any amount of code.

If the model stops at remote adversaries, constant-time code and a rate limit are proportionate.

A competition is a third case: the hardware is fixed, and opponents will have the board on a bench. There, do all the software measures and reduce what any one key is worth.`,
    },
    `## Verifying the defence

As with any defence, you need evidence that it works. For side channels the evidence is different for each channel:

- **Review plus disassembly** of every function that handles marked secrets. You're looking for no conditional branch and no variable-latency instruction that depends on them.
- **Two-class timing measurement** on the target, at release optimisation. Record the result together with its limits (resolution, sample count).
- **Uniform-path tests.** Send a wrong first byte, a wrong last byte, a wrong length, and a correct tag. Expect the same response length each time, and the same side effects apart from the outcome.
- **For power/EM:** evidence from the supplier (an evaluation report or certification of the library or element), or a leakage assessment by someone equipped to do one. "We did not see anything on a multimeter" is not evidence.`,
    {
      t: 'callout',
      kind: 'safe',
      title: 'Timing your own board without harming it or the product',
      md: `The timing measurement needs a probe on a board you own. Two things can go wrong.

- **The probe.** Connect the logic analyser's ground to the board's ground first, and check that the analyser's input range covers the board's logic voltage before you attach a signal lead. Clip onto a test pad or header pin, never across adjacent pins of a fine-pitch package, where a slip shorts them.
- **The timing pin.** A GPIO toggled around the comparison is a ready-made timing reference, the kind lesson 7 says an adversary looks for. Put the toggle in a measurement build only, behind a compile-time switch, and confirm in the release disassembly that it is gone. A cycle counter read over the debugger avoids the pin altogether while the board is still in development.`,
    },
    {
      t: 'worked',
      title: 'Reading a two-class timing result',
      problem: `You time the fixed \`msg_verify\` from the exercise below on a board you own, at release optimisation, with a cycle counter. Class A sends tags wrong in the first byte, class B tags wrong in the last byte. The numbers are illustrative, chosen to show the method, and are not a measurement of any chip:

| | samples | mean (cycles) | standard deviation (cycles) |
|---|---|---|---|
| class A | 10,000 | 1,203.4 | 4.0 |
| class B | 10,000 | 1,203.9 | 4.0 |

Welch's t statistic is the difference of the means divided by \`sqrt(sA²/nA + sB²/nB)\`.`,
      steps: [
        {
          ask: 'What is the standard error of the difference?',
          md: 'sA²/nA = 16 / 10,000 = 0.0016, and the same for class B. The sum is 0.0032, and its square root is about 0.0566 cycles.',
        },
        {
          ask: 'What is t, and could the difference be noise?',
          md: 't = (1,203.9 - 1,203.4) / 0.0566 = 0.5 / 0.0566 ≈ 8.8. With samples this large, t behaves like a standard normal variable when there is no real difference, and a value beyond about 3 turns up by chance only about 0.3% of the time in a single comparison. 8.8 is far past that, so the classes really differ: the build leaks where the tag went wrong, by half a cycle on average.',
        },
        {
          ask: 'With only 100 samples per class and the same means and spread, what would t be, and what could you report?',
          md: 'The standard error becomes sqrt(16/100 + 16/100) = sqrt(0.32) ≈ 0.566, so t ≈ 0.88, which is indistinguishable from noise. The honest report is "no difference detected at 100 samples per class and one-cycle resolution". "Constant-time" would be wrong, as the larger run shows.',
        },
        {
          ask: 'How many samples per class would make a 0.5-cycle difference reach t ≈ 5 with this spread?',
          md: 'Solve 0.5 / (4 × sqrt(2/n)) = 5. Then sqrt(2/n) = 0.025, 2/n = 0.000625, and n = 3,200 per class. That is the sample count to plan for when the test must be able to see differences of half a cycle.',
        },
        {
          ask: 'What do you do about the difference the large run found?',
          md: 'Treat it as a finding. Look in the release disassembly of the comparison for a branch or early exit the compiler introduced (the mistake callout above), fix it, and repeat the same 10,000-sample measurement on the new build. Write the sample count and resolution into the report with the result.',
        },
      ],
      takeaway:
        'A measured difference means something only next to its noise. Compute t, state the sample count and resolution with every result, and choose the sample count from the smallest difference the test must be able to see.',
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A report on the fixed `msg_verify` says: "Two-class test, 200 samples per class, logic analyser at 1 µs resolution, no difference. Function is constant-time." The function takes a few microseconds. What is wrong with the conclusion?',
          kind: 'security',
          choices: [
            {
              t: '1 µs is too coarse to see a difference of a few cycles',
              ok: true,
              why: 'At the clock speeds of a typical MCU, one microsecond is many cycles, so a leak of a few cycles falls inside a single sample step. The report may only say "no difference detected at this resolution and sample count".',
            },
            {
              t: 'Nothing: 200 samples per class is enough for any timing test',
              why: 'No sample count is enough for every test. The number needed depends on the size of the difference compared with the noise, and a small difference needs thousands.',
            },
            {
              t: 'Constant-time behaviour can only be confirmed with power traces',
              why: 'Timing is tested by measuring time. Power traces answer a different question, about the current drawn, and do not replace the timing test.',
            },
            {
              t: 'The test should have compared two correct tags',
              why: 'Two correct tags take the same path, so comparing them cannot reveal anything. The classes have to differ in where the tag goes wrong.',
            },
          ],
        },
      ],
    },
    {
      t: 'exercise',
      prompt: `Review this MAC verification. Find every way its externally observable behaviour depends on how much of the tag was right, and write a corrected version.`,
      code: C`
#define TAG_LEN 16u

bool msg_verify(const uint8_t *msg, size_t msg_len, const uint8_t *tag, size_t tag_len)
{
    uint8_t expect[TAG_LEN];

    mac_compute(msg, msg_len, expect);
    for (size_t i = 0; i < tag_len; i++) {
        if (expect[i] != tag[i]) {
            log_to_flash("bad tag at byte", i);    /* takes several milliseconds */
            return false;
        }
    }
    return true;
}`,
      hints: [
        'Look at the loop. What decides how many iterations it runs when the tag is wrong? And when the tag is right?',
        'The log call is slow, it happens only on failure, and it records something. What exactly does it record, and who might read that log?',
        'Work out what the function does when `tag_len` is 0. Then work out what it does when `tag_len` is 200.',
      ],
      solution: `There are three problems here.

1. **Early exit.** The loop returns at the first wrong byte, so the time is proportional to the number of leading correct bytes (CWE-208).
2. **A slow operation that happens only on failure.** The flash write makes the failing path milliseconds longer, and it's visible on the supply current too. There's a worse part: the log stores the index of the first wrong byte, which is the leak itself in persistent form.
3. **A comparison length the sender controls.** With \`tag_len == 0\` the loop never runs, so the function accepts everything (lesson 3's logic error). With \`tag_len > 16\` it reads past \`expect\` (lesson 1).

**Corrected version** (compiled and functionally tested on the host; timing must be confirmed on the target):

\`\`\`c
${VERIFY_FIXED}\`\`\`

Two things in this version are worth a second look. The length test is allowed to return early, because the tag length is visible to anyone watching the link, so it reveals nothing secret. And the bookkeeping records only pass or fail, and does the same work for both.`,
    },
    `## Harder application: when two countermeasures meet

A firmware team implements the PIN limiter of lesson 3 correctly: the attempt counter is written to flash before the comparison. On their MCU a flash write is clearly visible as a rise in supply current lasting a few milliseconds. The *success* path performs a second write (to reset the counter), and the failure path doesn't.

Explain three things:

- What does an observer of the supply current learn?
- Does it matter, given that the device also replies "OK" or "denied"?
- In which variant of the design would it matter a great deal? (Hint: consider a design that decrements the counter only *after* a failed comparison, and an adversary who can cut power quickly.)

Then say what this tells you about analysing countermeasures in combination.`,
    {
      t: 'refs',
      items: [
        { title: 'CWE-208: Observable Timing Discrepancy', url: 'https://cwe.mitre.org/data/definitions/208.html' },
        {
          title: 'CWE-1300: Improper Protection of Physical Side Channels',
          url: 'https://cwe.mitre.org/data/definitions/1300.html',
        },
        { title: 'CWE-385: Covert Timing Channel', url: 'https://cwe.mitre.org/data/definitions/385.html' },
      ],
    },
  ],
  quiz: [
    {
      q: 'Why does the supply current of a CMOS microcontroller carry information about the data it is processing?',
      kind: 'circuit',
      choices: [
        {
          t: 'Current is drawn mainly when nodes switch, and how many bits switch depends on the data',
          ok: true,
          why: 'Dynamic power comes from charging and discharging capacitances. How many bits switch in a cycle varies with the data, so the current does too.',
        },
        {
          t: 'Because ones are stored at a higher voltage than zeros and therefore leak more',
          why: 'In CMOS a static level draws almost no current, whichever level it is. The data dependence comes from transitions.',
        },
        {
          t: 'Because the processor slows its clock when handling secret data',
          why: 'The clock is fixed by the oscillator. It has no idea what the data means.',
        },
        {
          t: 'It does not; current depends only on which instruction is executing',
          why: 'The instruction sets the large-scale shape of the current. The operand bits still modulate it by an amount you can measure.',
        },
      ],
    },
    {
      q: 'Which line makes this function leak through timing?',
      code: C`
bool check(const uint8_t *in, const uint8_t *key, size_t n)   /* 1 */
{
    for (size_t i = 0; i < n; i++) {                            /* 2 */
        if (in[i] != key[i]) return false;                     /* 3 */
    }
    return true;                                                /* 4 */
}`,
      kind: 'code',
      choices: [
        {
          t: 'Line 3: the return inside the loop ends it at the first mismatch',
          ok: true,
          why: 'The duration then reveals the number of leading matching bytes. An early exit that depends on a secret makes the iteration count a function of that secret, and the time follows the iteration count.',
        },
        {
          t: 'Line 2: a `for` loop always has variable timing',
          why: 'A loop with a public, fixed bound runs the same number of iterations every time. What varies here is something inside the loop.',
        },
        {
          t: 'Line 4: returning `true` takes longer than returning `false`',
          why: 'Both returns are a register load and a branch. The difference lies in how many iterations came before them.',
        },
        {
          t: 'Line 1: passing the key by pointer exposes its address',
          why: "The address of the key isn't the secret, and it isn't what someone watching the response time learns.",
        },
      ],
    },
    {
      q: 'A team adds a random delay of 0–2 ms before answering a PIN attempt, instead of making the comparison constant-time. What is the effect?',
      kind: 'security',
      choices: [
        {
          t: 'The leak remains: averaging more measurements recovers it, at higher cost',
          ok: true,
          why: 'An independent random delay averages out. The systematic difference between candidates is the same every time, so it persists in the mean.',
        },
        {
          t: 'The leak is removed, because the response time is now random',
          why: "The response time is now the sum of a random part and a secret-dependent part. Adding randomness doesn't subtract the dependent part.",
        },
        {
          t: 'The leak becomes worse, because the added delays make each measurement easier to take',
          why: "Added jitter makes each measurement less informative, which is some benefit. It isn't a complete one.",
        },
        {
          t: 'The comparison becomes constant-time on average',
          why: "Constant-time is a property of the comparison code itself. A delay somewhere else doesn't change which instructions the comparison executes.",
        },
      ],
    },
    {
      q: 'Your constant-time compare passes code review. Which additional step addresses the largest remaining risk?',
      kind: 'concept',
      choices: [
        {
          t: 'Inspect the release disassembly and time two input classes on the target',
          ok: true,
          why: 'The compiler may have put a data-dependent branch back in. The property you care about belongs to the machine code running on the device, and optimisation can change it without changing any result.',
        },
        {
          t: 'Run the unit tests under AddressSanitizer',
          why: "ASan finds memory errors. A timing dependence involves no invalid access, so ASan can't see it.",
        },
        {
          t: 'Increase the optimisation level so the function runs faster',
          why: "Speed isn't the goal. A higher optimisation level also gives the compiler more freedom to restructure the loop.",
        },
        {
          t: 'Declare the key `const` so the compiler treats it as fixed',
          why: '`const` prevents writes through that name. It has no bearing on how long reads and comparisons take.',
        },
      ],
    },
    {
      q: 'What does first-order masking of a cipher implementation aim to achieve?',
      kind: 'concept',
      choices: [
        {
          t: 'No intermediate value depends on the secret alone, only on random shares of it',
          ok: true,
          why: 'The power drawn in each cycle then no longer correlates with key-dependent data. Splitting secrets into random shares removes the direct statistical link between one measured point and the key.',
        },
        {
          t: 'The key is stored encrypted in flash and decrypted only at the moment it is used',
          why: 'Storage protection is about the key at rest. Masking is about the values that exist while the computation runs.',
        },
        {
          t: 'The cipher runs in constant time for every key and input',
          why: 'Timing and per-cycle power are different channels. A constant-time cipher can still leak its key through data-dependent current.',
        },
        {
          t: 'The power supply is filtered so current cannot be measured',
          why: 'Filtering is a hiding measure applied in hardware. Masking is a change to the computation itself.',
        },
      ],
    },
    {
      q: 'For which product is investing in a secure element with evaluated side-channel countermeasures most clearly justified?',
      kind: 'security',
      choices: [
        {
          t: 'A pay-TV decoder sold to the public, with the same content key in every unit',
          ok: true,
          why: 'An adversary has unlimited physical access to a device they own, and one extracted key compromises the whole system.',
        },
        {
          t: 'A temperature logger whose only secret is a per-device Wi-Fi password chosen by its owner',
          why: 'The person with physical access is the owner, who already knows the password. Extracting it would affect one device.',
        },
        {
          t: 'A development board used in a classroom',
          why: "There's no asset on it that outlives the exercise, so there is nothing for the countermeasures to protect.",
        },
        {
          t: 'Any product at all, because software countermeasures never work',
          why: 'Constant-time code is effective against timing. Whether power analysis is in scope at all depends on the adversary and the asset.',
        },
      ],
    },
  ],
} satisfies Lesson;
export const TESTED = { CT_SELECT, VERIFY_FIXED };
