import { C, code, widget, SCOPE } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const HARDENED = C`
#include <stddef.h>
#include <stdint.h>

/* Non-trivial status values: far apart in Hamming distance, neither is 0,
 * 1 or all-ones, so a single corrupted bit or a zeroed register is neither. */
#define SEC_PASS  0x3CA5965Au
#define SEC_FAIL  0xC35A69A5u

#define DIGEST_LEN 32u

void digest_compute(const uint8_t *img, size_t len, uint8_t out[DIGEST_LEN]);
void random_delay(void);                    /* platform: a few to a few hundred cycles, from the TRNG */
void fault_detected(void);                  /* platform: erase session keys, log, reset; never returns here in firmware */

/* Compare two digests; returns SEC_PASS only if every byte matches AND the
 * loop demonstrably ran to completion. */
static uint32_t digest_equal(const uint8_t *a, const uint8_t *b)
{
    volatile uint32_t diff = 0u;
    volatile size_t i;

    for (i = 0u; i < DIGEST_LEN; i++) {
        diff |= (uint32_t)(a[i] ^ b[i]);
    }
    if (i != DIGEST_LEN) {                  /* loop was cut short */
        return SEC_FAIL;
    }
    return (diff == 0u) ? SEC_PASS : SEC_FAIL;
}

uint32_t image_check(const uint8_t *img, size_t len, const uint8_t expected[DIGEST_LEN])
{
    uint8_t d1[DIGEST_LEN], d2[DIGEST_LEN];
    volatile uint32_t first = SEC_FAIL;     /* default is failure */
    volatile uint32_t second = SEC_FAIL;

    digest_compute(img, len, d1);
    first = digest_equal(d1, expected);
    if (first != SEC_PASS) {
        return SEC_FAIL;
    }

    random_delay();                         /* the second check is not at a fixed time */

    digest_compute(img, len, d2);           /* recomputed, not a copy of the first result */
    second = digest_equal(expected, d2);
    if (second != SEC_PASS) {
        fault_detected();                   /* first passed, second failed: not a normal error */
        return SEC_FAIL;
    }
    if ((first ^ second) != 0u) {           /* both must hold the same exact constant */
        fault_detected();
        return SEC_FAIL;
    }
    return SEC_PASS;
}
`;

const BOOT_FIXED = C`
#include <stdint.h>

#define SEC_PASS  0x3CA5965Au
#define SEC_FAIL  0xC35A69A5u

uint32_t image_verify(void);        /* returns SEC_PASS or SEC_FAIL */
void jump_to_app(void);
void halt_safe(void);               /* outputs safe, wait for watchdog reset */

void boot_decide(void)
{
    volatile uint32_t r = SEC_FAIL;

    r = image_verify();
    if (r == SEC_PASS) {
        if (r != SEC_PASS) {        /* repeated test: a skipped first branch lands here */
            halt_safe();
            return;
        }
        jump_to_app();
        return;
    }
    halt_safe();                    /* every other value, including a corrupted one */
}
`;

export default {
  id: 'sec-b-fault-injection',
  title: 'Fault injection and glitching',
  minutes: 61,
  summary:
    'A disturbance lasting nanoseconds can make a processor skip one instruction. We look at why that matters, which code is fragile, and how you write checks that fail closed.',
  skills: ['sec-b-fault-hardening'],
  blocks: [
    `## What the weakness is: one decision that one fault can flip

Every earlier lesson assumed the processor executes the code you wrote. Once someone has physical access to the device, that stops being a given. It becomes a parameter of the threat model.

Here's why. A processor only computes correctly while its operating conditions stay within limits. **[[Fault injection]]** is the deliberate, brief disturbance of those conditions, so that the device computes something other than what its program says: an instruction is skipped or altered, a value read from memory is wrong, a register bit flips. The disturbance is commonly called a **[[Glitch]]**.

You can't stop someone from disturbing a device they hold. So the weakness on the designer's side is a design in which **one** such fault, at one moment, turns "deny" into "allow". (The CWE entries are CWE-1247 for voltage and clock glitches, CWE-1319 for electromagnetic fault injection, and CWE-1332 for instruction-skip handling.)

Let's look at an example. A bootloader computes the hash of the application, verifies the signature, and executes this:

\`\`\`c
if (verify_signature(image) != 0) {
    halt();
}
jump_to_application();
\`\`\`

Everything you'd normally check about this is fine. The cryptography is correct, the key is in ROM, and no software input makes \`verify_signature\` return 0 for a modified image.

Even so, the security of the product rests on one conditional branch instruction being executed correctly, once, at a predictable time after reset. If that one instruction is skipped or misexecuted, the modified image runs.

## How it arises

Why would a processor ever skip an instruction? Because digital logic is built on timing and voltage margins.

Recall from the architecture section that each clock edge captures the outputs of combinational logic into flip-flops. That only works if two things hold: the signals have settled before the edge (the setup time), and the supply holds the logic levels. A fault is what happens when those margins are violated for a moment. There are four common ways to violate them:

- **Supply voltage.** A very short dip slows the logic, so the critical path hasn't settled at the next clock edge and a wrong value is latched. If the dip is too long or too deep, the brown-out detector or power-on reset fires instead.
- **Clock.** An extra or shortened clock pulse gives the logic less than a full period to settle, with the same effect.
- **Electromagnetic pulse ([[EMFI]]).** A small coil near the package induces currents in the chip's internal wiring. That disturbs a region of the die without any electrical connection to the board.
- **Light.** On a chip whose package has been opened, a focused flash generates charge carriers in the silicon and can flip individual cells. This needs the most preparation and gives the most spatial precision.

As a designer you don't work with the physics directly. You work with *fault models*: descriptions of what a fault does to the running program. These are the common ones you should assume:

- an instruction is **skipped** (effectively replaced by a no-op),
- a **loaded value is corrupted**, often to all zeros or all ones,
- a **comparison result or flag is wrong**,
- a loop **exits early**.

You don't need to know which physical method produced the fault to design against these models.

**Why timing matters to the adversary, and to your countermeasures.** The disturbance has to coincide with the vulnerable instruction. So think about code that runs a fixed number of clock cycles after an observable event (reset release, a UART byte, a GPIO edge). That code can be targeted by trial and error over the delay and the pulse shape.

Most attempts do nothing, or reset the chip. That doesn't protect you, because the adversary needs only occasional success and can retry indefinitely unless something counts the attempts.

## A vendor-acknowledged example

This isn't only a theoretical concern. Here is a case a chip vendor has published about its own parts.

Espressif's security advisory **AR2023-005** (CVE-2023-35818), "Security Advisory Concerning Bypassing Secure Boot and Flash Encryption Using EMFI", applies to ESP32 chip revisions v3.0 and v3.1. This is what the advisory (V1.0, 11 July 2023) says:

- electromagnetic fault injection can steer the program counter into the ROM's UART download mode, even with Secure Boot V2 and flash encryption in release mode;
- earlier revisions "were already vulnerable";
- there is "no immediate mitigation";
- the ESP32-S2, ESP32-C3 and ESP32-S3 have countermeasures in ROM.

Read the advisory itself for the vendor's recommendations.

This advisory has a history, and it's worth knowing accurately. Two 2019 advisories concern the original ESP32:

- **CVE-2019-15894**: fault injection can bypass the Secure Boot digest check at start-up and boot unverified code from flash. The mitigation was software that permanently enables flash encryption.
- **CVE-2019-17391**: a fault just after reset can defeat eFuse read protection and expose the flash-encryption and secure-boot keys, with no software mitigation for deployed parts.

Espressif's advisory says the later ESP32-D0WD-V3 silicon "has checks in ROM which prevent this attack", and that revision added Secure Boot V2.

Be careful about what those statements cover. They are about *those two attacks*. They are not a statement that revision v3 resists fault injection: AR2023-005 is an EMFI attack on v3.0 and v3.1 with no mitigation. Never shorten this to "v3 fixes fault injection".

The lesson for you as a designer is general. Hardware security features on a general-purpose MCU are evaluated against a stated threat model, and physical fault injection may be outside it. So the vendor's advisories page belongs in your design review inputs.

## What an adversary gains

They gain whatever the faulted decision was guarding. That could be execution of an unsigned image, a debug port that should have stayed locked, a PIN check that returns success, a loop that copies more than it should, or a faulty cryptographic result from which key material can be derived by analysis.

The conditions are physical possession of a unit, the ability to trigger the target operation repeatedly, a timing reference, and equipment whose cost ranges from modest (supply glitching) to substantial (laser).

As with power analysis, "is this difficult?" is the wrong question for the threat model. The right one is "does someone with a bench and a week have a reason to do it to this product?"

## Which code patterns are fragile

Now that you have the fault models, you can read code with them in mind. For each of these patterns, one fault is enough:

| Pattern | Why one fault is enough |
|---|---|
| \`if (check() != 0) fail(); proceed();\` | skip the branch (or the call to \`fail\`) and execution falls through to success |
| \`bool ok = true; ... if (bad) ok = false;\` | default is the permissive value; skip the assignment |
| \`if (ok)\` where "true" is any non-zero | almost every corrupted value means "allowed" |
| \`while (!authenticated) { ... }\` followed by privileged code | corrupting the loop condition exits to the privileged code |
| Error handler that returns | a fault that reaches it continues into the protected path |
| A single read of a lock or lifecycle value from fuses or flash | one corrupted read at boot changes the device state for the whole session |
| Fixed timing from reset to the security decision | lets an adversary find the moment by sweeping a delay |`,
    {
      t: 'figure',
      caption:
        "The lesson's bootloader example on the left, and the fail-closed shape of this lesson's exercise solution on the right. On the left one skipped branch reaches the jump; on the right the result starts as failure and is tested twice, so no single skip reaches the jump.",
      svg: `<svg viewBox="0 0 700 300" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs><marker id="secb-l7-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="currentColor"/></marker></defs>
  <text x="20" y="24" fill="currentColor" font-weight="bold">One check: fails open</text>
  <rect x="20" y="40" width="280" height="36" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="160" y="63" text-anchor="middle" fill="currentColor">result = verify_signature()</text>
  <line x1="160" y1="76" x2="160" y2="98" stroke="currentColor" stroke-width="1.5" marker-end="url(#secb-l7-arrow)"/>
  <rect x="20" y="100" width="280" height="36" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="160" y="123" text-anchor="middle" fill="currentColor">if result != 0: halt()</text>
  <line x1="160" y1="136" x2="160" y2="178" stroke="var(--bad)" stroke-width="2" stroke-dasharray="5 3" marker-end="url(#secb-l7-arrow)"/>
  <text x="170" y="162" fill="currentColor">valid, or branch skipped</text>
  <rect x="20" y="180" width="280" height="36" rx="6" fill="var(--bad-soft)" stroke="var(--bad)"/>
  <text x="160" y="203" text-anchor="middle" fill="currentColor">jump_to_application()</text>
  <text x="20" y="250" fill="var(--muted)">one fault on one branch</text>
  <text x="20" y="270" fill="var(--muted)">reaches the jump</text>
  <text x="380" y="24" fill="currentColor" font-weight="bold">Fail closed: no single skip boots</text>
  <rect x="380" y="40" width="300" height="36" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="530" y="63" text-anchor="middle" fill="currentColor">r = SEC_FAIL; r = image_verify()</text>
  <line x1="475" y1="76" x2="475" y2="98" stroke="currentColor" stroke-width="1.5" marker-end="url(#secb-l7-arrow)"/>
  <rect x="380" y="100" width="190" height="36" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="475" y="123" text-anchor="middle" fill="currentColor">r == SEC_PASS ?</text>
  <line x1="475" y1="136" x2="475" y2="158" stroke="currentColor" stroke-width="1.5" marker-end="url(#secb-l7-arrow)"/>
  <rect x="380" y="160" width="190" height="36" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="475" y="183" text-anchor="middle" fill="currentColor">test r again</text>
  <line x1="475" y1="196" x2="475" y2="218" stroke="currentColor" stroke-width="1.5" marker-end="url(#secb-l7-arrow)"/>
  <rect x="380" y="220" width="190" height="36" rx="6" fill="var(--ok-soft)" stroke="var(--ok)"/>
  <text x="475" y="243" text-anchor="middle" fill="currentColor">jump_to_app()</text>
  <rect x="600" y="100" width="90" height="96" rx="6" fill="var(--bad-soft)" stroke="var(--bad)"/>
  <text x="645" y="145" text-anchor="middle" fill="currentColor">halt_safe()</text>
  <line x1="570" y1="118" x2="598" y2="118" stroke="currentColor" stroke-width="1.5" marker-end="url(#secb-l7-arrow)"/>
  <line x1="570" y1="178" x2="598" y2="178" stroke="currentColor" stroke-width="1.5" marker-end="url(#secb-l7-arrow)"/>
  <text x="380" y="285" fill="var(--muted)">a skipped test or call leaves r failing or halts</text>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'Under the fault models in this lesson, which single fault opens the lock for a wrong PIN?',
          kind: 'code',
          code: `int err = check_pin(entered);   /* 0 means the PIN is correct */
if (err == 0) {
    unlock();
}`,
          choices: [
            {
              t: 'The value loaded into `err` is corrupted to 0',
              ok: true,
              why: 'Zero is the value that means "correct", and a cleared value is one of the most likely corruptions. Here the success value is the one a fault produces most easily.',
            },
            {
              t: 'The call to `unlock()` is skipped',
              why: 'Skipping the protected action leaves the lock shut. That fault fails safe, whatever PIN was typed.',
            },
            {
              t: 'The value in `err` is corrupted to all ones',
              why: 'All ones is non-zero, and this code treats every non-zero value as a wrong PIN. That corruption is harmless here.',
            },
            {
              t: 'The `entered` buffer is corrupted to another wrong PIN',
              why: 'A different wrong PIN is still wrong, so `check_pin` returns non-zero and the lock stays shut.',
            },
          ],
        },
        {
          q: 'A colleague says your product is safe from fault injection because it uses ESP32 revision v3.1 silicon. What does Espressif advisory AR2023-005 say about that revision?',
          kind: 'security',
          choices: [
            {
              t: 'EMFI can bypass Secure Boot V2 and flash encryption on it',
              ok: true,
              why: 'The advisory names v3.0 and v3.1, with both features in release mode, and lists no immediate mitigation. The ROM checks added in v3 answered specific 2019 attacks.',
            },
            {
              t: 'It is immune, because v3 added ROM checks against fault injection',
              why: 'Those ROM checks answered the 2019 attacks. They are not a statement about fault injection in general, and AR2023-005 is a later attack on v3 silicon.',
            },
            {
              t: 'Only the original 2019 attacks still work on it',
              why: 'The v3 ROM checks were the answer to the 2019 attacks. The concern for v3.0 and v3.1 is a different, later EMFI attack.',
            },
            {
              t: 'It is vulnerable only if flash encryption is turned off',
              why: 'The advisory applies with Secure Boot V2 and flash encryption in release mode. Turning both on is still right, but it does not close this attack.',
            },
          ],
        },
      ],
    },
    {
      t: 'predict',
      q: 'A boot check is hardened by performing the signature comparison twice in a row, with identical code, and booting only if both pass. Assume a single well-timed disturbance can skip one branch with some probability. How much does the repetition help by itself?',
      choices: [
        {
          t: 'It helps, but only partly: a second fault can be aimed at a check that follows at a fixed distance',
          ok: true,
          why: 'The adversary must now produce two faults, and the probability of success falls roughly to the product of the two single-fault probabilities. Randomising the gap between the checks then removes the fixed second target.',
        },
        {
          t: 'It makes the bypass impossible, because one glitch can only ever affect a single instruction',
          why: 'One disturbance affects a short window. Nothing prevents a second disturbance later, and a wide one may span adjacent instructions.',
        },
        {
          t: 'It does not help at all, because the compiler will merge the two checks',
          why: 'The compiler may merge them, and you have to prevent that and verify it. But a redundant check that is present in the binary does raise the bar.',
        },
        {
          t: 'It exactly halves the probability of a bypass, because there are now two checks',
          why: 'If one fault succeeds with probability p, two independent faults succeed with roughly p × p. For small p that is far less than half of p.',
        },
      ],
      reveal:
        'Compare the three runs below. As you do, remember that every number in this simulation is invented to make the shape of the result visible.',
    },
    {
      t: 'callout',
      kind: 'sim',
      title: 'The numbers are invented',
      md:
        SCOPE +
        `\n\nThe glitch simulation is a probability model. Its time offsets, its widths, the size of the vulnerable window and every success rate were chosen for teaching. They correspond to no real chip, clock speed or equipment. The simulation is there to show you the *shape* of the problem (a narrow window, mostly failed attempts, and how defences change the statistics). It is not there to provide parameters.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Keep fault injection in the simulation',
      md: `Physical fault injection works by pushing a chip outside the voltage, clock or electromagnetic conditions it is rated for. That can destroy the chip, damage the supply and other parts on the board, and leave flash or configuration in a state nobody intended, and the equipment can be hazardous to use without training. This course gives no settings for it and does not ask you to try it.

- Practise with the simulation here and with emulator-based instruction-skip simulation (described below), neither of which can damage anything.
- If your organisation does physical fault testing, it belongs with people trained for it, on units you own that are set aside for the purpose, never on units holding production keys or on anyone else's equipment.
- Treat a unit that has been glitched as untrustworthy afterwards: don't return it to service or use it as a reference unit.`,
    },
    widget(
      'glitch-sim',
      { defence: 'none' },
      'Run 1, single check. Sweep offset and width and look at the map: where are the successes, and what happens at large widths?',
    ),
    widget(
      'glitch-sim',
      { defence: 'double-check' },
      'Run 2, redundant check. Same sweep. Compare the success rate inside the window with run 1, and note the new outcome that appears.',
    ),
    widget(
      'glitch-sim',
      { defence: 'random-delay' },
      'Run 3, random delay before the check. What has happened to the window?',
    ),
    `### What the three runs showed

- **Single check:** the successes cluster in a narrow band of offsets and a middle range of widths, and wide pulses cause resets. Most attempts fail. That's no comfort, because attempts are free.
- **Redundant check:** a fault that skips one check is now usually *caught* by the other. "Caught" is a new piece of information. The device has seen behaviour that never occurs in normal operation, and it can react.
- **Random delay:** the vulnerable instruction no longer sits at a fixed offset, so in the model there's no window to find. Real hardware is less kind. There, jitter spreads the success probability thin instead of removing it, and an adversary may find another timing reference (for instance the power signature of the check itself). Treat random delay as a multiplier on effort, to be combined with the other defences.

## How a team detects it

The review here is a thought experiment you repeat for every security decision: boot verification, debug unlock, authentication result, lifecycle check, bounds check on a critical copy. For each one, ask these **review questions**:

- If exactly one instruction in this function were skipped, which instruction gives the worst outcome? Does that outcome grant access?
- What value does the result variable hold before the check? If the check never ran, would the code proceed?
- What are the encodings of "pass" and "fail"? How many bit flips separate them?
- Is the decision made once, or re-established at the point of use?
- Does any path that detects an inconsistency return an error and allow an immediate retry, and nothing more?
- Look at the disassembly: is the redundancy still there?

**Tools.** You can automate that thought experiment with instruction-skip simulation in an emulator: replace each instruction of the function in turn with a no-op, and record whether the protected action is reached. This is practical for small, critical functions, and it can run in CI.

Physical testing on your own boards with glitching equipment belongs with people trained to do it. For most teams the realistic inputs are review, emulator-based fault simulation, and the chip vendor's documentation and advisories.

## The defences

Software can't prevent a fault. What it can do is make sure that no *single* fault yields success, and that faults are noticed. There are eight measures, and they work together:

1. **Fail closed.** Initialise results to the failure value. Structure the code so that the protected action is inside the success branch, and so that falling through or skipping reaches the safe state.
2. **Non-trivial constants.** Encode pass and fail as multi-bit values with a large Hamming distance, and compare for equality with the pass value. A zeroed or all-ones register is then a failure.
3. **Redundant checks**, recomputed from the source data, with the comparison written differently the second time, and a final consistency test.
4. **Random delay** between redundant operations and before critical decisions, taken from a hardware random source.
5. **Loop completion checks.** After the loop, confirm that the counter reached its bound.
6. **React to detection.** A failed redundant check is evidence of an attack or a serious malfunction. Erase session keys, increment a persistent counter, reset, and after a threshold refuse to operate.
7. **Re-verify at the point of use.** Check the authorisation again immediately before the privileged action, and not only at the top of the function.
8. **Hardware detectors** where the chip has them: brown-out and supply monitors, clock monitors, and on security-oriented parts dedicated glitch, EM or light sensors. Enable them and route their events to the same reaction. One caution: a [[Brown-out detector]] is designed for slow supply failures and may not respond to very short pulses, so don't count it as the only detector.

The code below combines several of these measures in one verification function.`,
    code(HARDENED, 'host-tested', {
      caption:
        "A redundant, fail-closed verification pattern. It was functionally tested on the host (pass, each single-byte mismatch, and a forced disagreement between the two computations). A host test can't show fault resistance, so check that both comparisons survive in the target disassembly.",
      explain: [
        {
          lines: '6-7',
          md: 'Each constant is the bitwise complement of the other, so 32 bit flips separate them. Neither is a value that a cleared or saturated register would hold.',
        },
        {
          lines: '19-20',
          md: '`volatile` forces the compiler to perform every read and write of these variables. That stops it folding the loop or the repeated tests into one. It is a blunt tool, so verify the result in the disassembly.',
        },
        {
          lines: '25-27',
          md: 'If a fault ends the loop early, `i` isn\'t `DIGEST_LEN` and the function fails. Why is this needed? Without it, an early exit leaves `diff` at zero, and zero reads as "equal".',
        },
        {
          lines: '34-35',
          md: 'Both results start as failure. If either assignment is skipped, failure stays in place.',
        },
        {
          lines: '43',
          md: 'The delay makes the distance in time between the first decision and the second different on every boot.',
        },
        {
          lines: '45-50',
          md: "The digest is computed again and compared with the arguments in the other order. A mismatch here, after the first check passed, can't happen in normal operation. So it's reported as a detected fault and not as an ordinary verification failure.",
        },
        {
          lines: '51-54',
          md: 'A final cross-check that both variables hold the identical pass constant. It catches a corrupted value that slipped past one of the equality tests.',
        },
      ],
    }),
    {
      t: 'worked',
      title: 'Counting the bit flips between pass and fail',
      problem: `The hardened code encodes results as \`SEC_PASS = 0x3CA5965A\` and \`SEC_FAIL = 0xC35A69A5\`, and accepts only an exact match with \`SEC_PASS\`. Compare that with a \`bool\`, where 0 is fail and anything else is pass. For each encoding, work out how far a corrupted value has to move to read as "pass".`,
      steps: [
        {
          ask: 'How many bits differ between SEC_PASS and SEC_FAIL?',
          md: 'XOR them: 0x3CA5965A XOR 0xC35A69A5 = 0xFFFFFFFF. All 32 bits differ; each constant is the complement of the other.',
        },
        {
          ask: 'How many bits must change to turn a cleared register (0x00000000) into SEC_PASS? And an all-ones register?',
          md: '0x3CA5965A has 16 bits set, so a cleared register is 16 flips away from pass. An all-ones register is 32 - 16 = 16 flips away as well. Neither common corruption comes close.',
        },
        {
          ask: 'With a `bool`, how many flips turn fail into pass?',
          md: 'One. Fail is 0, and any single set bit makes it non-zero. Worse, almost every garbled 32-bit value is non-zero, so nearly all corruptions read as pass.',
        },
        {
          ask: 'How many 32-bit values does the hardened check accept?',
          md: 'Exactly one out of 2^32 = 4,294,967,296. A value garbled at random has about 1 chance in 4.3 billion of reading as pass, against nearly certain for the `bool`.',
        },
      ],
      takeaway:
        'Choose pass and fail far apart and away from 0 and all ones, and test for equality with pass. Then confirm in the disassembly that the compare uses the full 32-bit constant and has not been reduced to a simpler test.',
    },
    {
      t: 'check',
      questions: [
        {
          q: 'In `image_check`, a fault ends the loop in `digest_equal` after 3 of its 32 iterations. The first 3 bytes happened to match, so `diff` is still 0. What does that call to `digest_equal` return?',
          kind: 'code',
          choices: [
            {
              t: '`SEC_FAIL`, because `i` is 3 and not `DIGEST_LEN`',
              ok: true,
              why: 'The completion check after the loop compares the counter with its bound. An early exit leaves `i` short, and that path returns failure before `diff` is looked at.',
            },
            {
              t: '`SEC_PASS`, because `diff` is 0',
              why: 'That is what the loop alone would give, and it is why a zero accumulator cannot be trusted on its own. Look at what runs between the loop and the test of `diff`.',
            },
            {
              t: 'Nothing; the fault resets the device',
              why: 'Some faults do reset a chip, but this one ended the loop and let execution continue. The code has to handle that case.',
            },
            {
              t: 'It depends on whether `diff` is declared `volatile`',
              why: '`volatile` stops the compiler from removing reads and writes. It does not decide the result here; the test after the loop does.',
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Redundancy the compiler removed',
      md: `Writing \`if (ok) { if (ok) { boot(); } }\` in C doesn't put two tests in the binary. The optimiser proves the second test is redundant and deletes it. That's its job.

To make the redundancy survive, use \`volatile\`, recompute from source data, and vary the form of the comparison. Then **read the disassembly** of the release build to confirm two loads, two compares and two branches. Repeat after every toolchain or optimisation change.`,
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'How much hardening, and where?',
      md: `These patterns cost code size, time and readability, and every hardened function needs its own review. So don't apply them everywhere.

Apply them to the few decisions that guard the product's assets: boot verification, debug and lifecycle state, authentication results, key-use authorisation, critical length checks. Write ordinary clear code elsewhere.

How far you go depends on the threat model. If it has no adversary with physical possession, fail-closed structure and non-trivial constants are still worth having, because they are nearly free. Redundant computation and random delays are for products, and competitions, where the board will be on someone's bench.

If the asset justifies it, choose a microcontroller or secure element with documented fault countermeasures, and treat software hardening as the second layer.`,
    },
    {
      t: 'worked',
      title: 'What a detection counter does to the odds',
      problem: `To compare defences you need a number for how often a fault works. Use an invented one: each timed attempt skips a given check with probability p = 1 in 10,000 (0.0001), independently for each check. This is an illustrative value, not a property of any chip or equipment.

Compare three designs, all facing a modified image (so an unfaulted first check fails normally and returns before the second):

- (a) one check;
- (b) the redundant check of this lesson, where skipping only the first check is caught by the second and counted as a detected fault;
- (c) design (b), plus a reaction that refuses to operate after 3 detected faults.`,
      steps: [
        {
          ask: 'In design (a), how many attempts does a success take on average?',
          md: '1/p = 10,000 attempts on average. Each failed attempt costs only a retry, so with no limit, success is a matter of time.',
        },
        {
          ask: 'In design (b), what can happen on an attempt that skips the first check?',
          md: 'Either the second check is also skipped, with probability p, so p × p = 0.00000001 per attempt, and the image boots. Or the second check runs, with probability 1 - p, giving a detected fault: p × (1 - p) ≈ 0.0001 per attempt. Without a reaction, success now takes about 1/p² = 100,000,000 attempts, with about 10,000 detections along the way.',
        },
        {
          ask: 'In design (c), what is the chance that a success comes before the third detection?',
          md: 'Look only at attempts that do something other than fail normally. Of those, the share that are successes is p² / (p² + p(1 - p)) = p, so each such event is a success with probability 0.0001 and a detection otherwise. The unit stops after 3 detections, so the chance of at least one success first is 1 - (1 - p)³ ≈ 3p = 0.0003, about 3 in 10,000 per unit. Lockout comes after about 3 / 0.0001 ≈ 30,000 attempts.',
        },
        {
          ask: 'What does design (c) cost the owner, and how do you keep that cost acceptable?',
          md: 'A unit that records 3 detections stops working, whatever caused them. So test the reaction on a development unit, choose the threshold with the lockout trade-off from lesson 3 in mind, and decide whether there is an authenticated way for the owner to recover the unit.',
        },
      ],
      takeaway:
        'Redundancy turns most successful faults into detections, and a persistent detection counter turns detections into a fixed budget per unit. The figures came from an invented p, so carry the shape of the argument over, not the numbers.',
    },
    `## Verifying the defence

Each of these checks covers something the others can't, so you need all of them:

- **Functional tests** (host). The hardened function returns pass only for the correct input, and fail for every single-byte corruption. Stubs that make the two computations disagree must reach the fault handler.
- **Disassembly review** of the target build for each hardened function. Confirm that both checks are present, that the default-fail initialisation is present, and that no error path falls through into the protected action.
- **Instruction-skip simulation.** For each instruction in the decision function, run with that instruction skipped and assert that the protected action is not reached. Record the result per instruction. Any single skip that reaches it is a finding.
- **Reaction test.** Force the fault handler in a debug build and confirm that keys are erased, the event is counted persistently, and the device resets to a safe state.
- **Detector configuration.** Read back the brown-out and monitor settings at start-up in production firmware, and refuse to continue if they aren't as required.
- State the limit honestly in the report: simulation covers the single-skip model you tested, not every physical fault.`,
    {
      t: 'callout',
      kind: 'safe',
      title: 'Testing the reaction path without locking yourself out',
      md: `Two items in this list can stop a unit for good if they are wrong: a reaction that refuses to operate after a threshold, and start-up code that refuses to continue when a detector setting isn't as required.

- Test both first on a development unit whose debug port is still open, so a unit that refuses to start can be reflashed.
- Force the fault handler in a debug build, as the list says, instead of disturbing the hardware.
- Before shipping, check that a correctly configured production unit passes the detector read-back on its first boot, and that the persistent fault counter starts at zero after provisioning.
- Decide whether there is an authenticated way to recover a unit that has locked itself. If there is none, write that down as a deliberate choice.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'Instruction-skip simulation of `boot_decide` skips each of its 18 instructions in turn, and no single skip reaches `jump_to_app`. Which statement belongs in the report?',
          kind: 'concept',
          choices: [
            {
              t: 'No single skipped instruction boots this build',
              ok: true,
              why: 'That is exactly what was tested: one skip at a time, on this compiled code. It says nothing about two faults, other fault models or another build.',
            },
            {
              t: 'The function resists fault injection on the target chip',
              why: 'The simulation modelled one kind of fault on an emulator. Physical faults can also corrupt values or affect neighbouring instructions, which the run did not model.',
            },
            {
              t: 'Two skips cannot reach the jump either',
              why: 'Pairs of skips were never tried, and redundant checks are expected to fall to two well-placed faults.',
            },
            {
              t: 'The result holds for future compiler versions',
              why: 'A new compiler can reorder or remove the redundant tests, which is why the simulation and the disassembly check are repeated after every toolchain change.',
            },
          ],
        },
      ],
    },
    {
      t: 'exercise',
      prompt: `Review this boot decision. Using the single-instruction-skip model, identify each instruction-level fault that would start an unverified application, then rewrite the function so that no single skip does.`,
      code: C`
int image_verify(void);             /* returns 0 if the image is valid */

void boot_decide(void)
{
    int bad = image_verify();
    if (bad) {
        halt_safe();
    }
    jump_to_app();
}`,
      hints: [
        'Think of the function in its compiled shape: call, store result, compare with zero, conditional branch, call `halt_safe`, call `jump_to_app`. Now skip each of those in turn and follow what happens.',
        'What does `bad` contain if the call to `image_verify` is skipped, or if its return value is corrupted to 0? And which value does this C code treat as "valid"?',
        'Put `jump_to_app()` inside the success branch, make success one specific multi-bit constant, default to failure, and test the result twice.',
      ],
      solution: `**Single skips that boot an unverified image**

There are four. Take the compiled instructions one at a time:

- Skip the conditional branch that guards the \`if\` body → depending on how the compiler laid out the code, execution continues into \`halt_safe()\` (harmless) or straight on to \`jump_to_app()\`. You don't control the layout, so assume the worse case.
- Skip the call to \`halt_safe()\` → execution falls through to \`jump_to_app()\`. (And if \`halt_safe\` ever returns, the same happens with no fault at all.)
- Skip the call to \`image_verify()\` → \`bad\` holds whatever was in the return register, and zero means "valid".
- Corrupt the returned value to 0 → "valid". Zero is the easiest value to obtain by accident.

**Rewritten** (compiled and functionally tested on the host with stubs for all three outcomes):

\`\`\`c
${BOOT_FIXED}\`\`\`

Let's check this version against the same fault model. Success is one exact 32-bit constant, and the default is failure. \`jump_to_app()\` is reachable only through two reads and two tests of \`r\`. So skipping any single branch or call ends in one of three places: in \`halt_safe()\`, in a second test that fails, or in a return from \`boot_decide\` without booting.

That last case puts a requirement on the caller. The code after the call to \`boot_decide()\` must itself be a safe halt, never a fall-through into anything useful.

Two things remain. Combine this function with a verifier that is itself hardened (the code block above), and confirm in the disassembly that both tests of \`r\` exist.`,
    },
    `## Harder application: hardening a debug unlock

A device grants a debug unlock when \`challenge_response_ok()\` returns true, by writing 1 to a memory-mapped \`DEBUG_ENABLE\` register. The function is constant-time and the protocol is sound.

Apply this lesson to it:

- Where are the single points of failure between the cryptographic check and the register write?
- Which of the eight defences apply, and which don't?
- What would you ask the chip vendor about the register itself? (Hint: does it take a one-bit value or a multi-bit key pattern, and can it be written more than once per boot?)

Then decide what the device should do after three detected faults. Remember the lockout trade-off from lesson 3 when you do.`,
    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF v6.1 security documentation: vulnerabilities (lists CVE-2023-35818 / AR2023-005)',
          url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/security/vulnerabilities.rst',
        },
        {
          title: 'Espressif security advisories',
          url: 'https://www.espressif.com/en/support/documents/advisories',
          note: 'Vendor index of advisories.',
        },
        {
          title: 'Espressif AR2023-005: Bypassing Secure Boot and Flash Encryption Using EMFI (CVE-2023-35818)',
          url: 'https://www.espressif.com/sites/default/files/advisory_downloads/AR2023-005%20Security%20Advisory%20Concerning%20Bypassing%20Secure%20Boot%20and%20Flash%20Encryption%20Using%20EMFI%20EN.pdf',
        },
        {
          title: 'Espressif: Security Advisory Concerning Fault Injection and Secure Boot (CVE-2019-15894)',
          url: 'https://www.espressif.com/en/news/Espressif_Security_Advisory_Concerning_Fault_Injection_and_Secure_Boot',
        },
        {
          title: 'Espressif: Security Advisory Concerning Fault Injection and eFuse Protections (CVE-2019-17391)',
          url: 'https://www.espressif.com/en/news/Security_Advisory_Concerning_Fault_Injection_and_eFuse_Protections',
        },
        {
          title: 'CWE-1247: Improper Protection Against Voltage and Clock Glitches',
          url: 'https://cwe.mitre.org/data/definitions/1247.html',
        },
        {
          title: 'CWE-1319: Improper Protection against Electromagnetic Fault Injection (EM-FI)',
          url: 'https://cwe.mitre.org/data/definitions/1319.html',
        },
        {
          title: 'CWE-1332: Improper Handling of Faults that Lead to Instruction Skips',
          url: 'https://cwe.mitre.org/data/definitions/1332.html',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'Which single-instruction skip defeats this check?',
      code: C`
bool ok = true;
if (!signature_valid(img)) {
    ok = false;
}
if (ok) {
    boot(img);
}`,
      kind: 'code',
      choices: [
        {
          t: 'Skipping `ok = false`, or the branch that leads to it',
          ok: true,
          why: '`ok` then keeps its permissive initial value. The default is "allowed" and only one instruction changes it, which makes that instruction a single point of failure.',
        },
        {
          t: 'Skipping the initialisation `ok = true`',
          why: "Skipping it leaves `ok` holding whatever was on the stack. That's undesirable, but it isn't a reliable route to success in the way the default-allow path is.",
        },
        {
          t: 'Skipping the call to `boot(img)`',
          why: "Skipping the protected action fails safe, because the device doesn't boot. That is a denial of service, and it bypasses nothing.",
        },
        {
          t: 'None: `signature_valid` is cryptographically sound, so no skip can change its answer',
          why: "The fault model doesn't attack the mathematics. It attacks the few instructions that act on the result.",
        },
      ],
    },
    {
      q: 'Why encode a security result as `0x3CA5965A` / `0xC35A69A5` instead of `true` / `false`?',
      kind: 'concept',
      choices: [
        {
          t: 'A corrupted, zeroed or all-ones value then matches neither constant',
          ok: true,
          why: 'The code can then treat everything except the precise pass value as failure. With a boolean, any non-zero value passes, and nearly every corruption is either non-zero or exactly zero. Multi-bit constants make a random fault very unlikely to produce "pass".',
        },
        {
          t: 'The constants are secret, so they cannot be guessed',
          why: "They're in the firmware image, so they aren't secrets. Their value lies in their distance from each other and from trivial values.",
        },
        {
          t: 'Thirty-two-bit comparisons are executed in constant time, unlike tests of a `bool`',
          why: "Comparison timing isn't the property in question here. A one-bit comparison is constant-time as well.",
        },
        {
          t: 'It makes the code faster on a 32-bit core',
          why: 'Loading a 32-bit literal is slightly slower than loading 0 or 1. You accept that cost in exchange for robustness.',
        },
      ],
    },
    {
      q: 'A reviewer finds a duplicated check in the source but only one compare-and-branch in the release disassembly. What is the correct conclusion?',
      kind: 'security',
      choices: [
        {
          t: 'The optimiser removed the check, so the hardening is absent from the product',
          ok: true,
          why: "The check has to be rewritten so that it survives, and then verified again in the binary. A countermeasure against physical faults exists only if it's in the machine code. What the source intended is not evidence.",
        },
        {
          t: 'The disassembler is wrong; the source code is authoritative',
          why: 'The device executes the binary. When the source and the binary disagree, the binary describes what will run.',
        },
        {
          t: 'No action is needed, because the compiler has shown the second check was unnecessary',
          why: 'The compiler reasons about a fault-free machine, and in that machine the check is indeed redundant. The check exists for the case where that assumption fails.',
        },
        {
          t: 'Compile with optimisation disabled for the release',
          why: 'That may preserve the check by accident, at a cost across the whole program, and it still guarantees nothing. The redundancy needs to be explicit and verified.',
        },
      ],
    },
    {
      q: 'What does a random delay before a security check contribute, and what does it not?',
      kind: 'concept',
      choices: [
        {
          t: 'It removes the fixed moment a fault is aimed at; a fault that lands is still harmful',
          ok: true,
          why: 'It raises the number of attempts needed, because jitter spreads the vulnerable moment over a range. A fault that happens to land on that moment still works, unless other measures catch it.',
        },
        {
          t: 'It prevents faults from occurring during the check itself',
          why: 'A delay is code. It has no influence on the supply voltage or the electromagnetic environment.',
        },
        {
          t: 'It makes the check constant-time, which hides its position',
          why: 'It does the opposite. It deliberately varies the timing, and for a different purpose.',
        },
        {
          t: 'It contributes nothing, because an adversary can always measure the delay and compensate',
          why: 'Synchronising on some other signal may be possible, and you must consider it. But it costs the adversary additional effort, so the measure is useful, though incomplete.',
        },
      ],
    },
    {
      q: 'In the hardened pattern, the first verification passes and the second, recomputed one fails. What should the firmware do?',
      kind: 'security',
      choices: [
        {
          t: 'Treat it as a detected fault: erase volatile secrets, count the event, reset',
          ok: true,
          why: "The count belongs in persistent storage, and the reset must end in a safe state. Two computations over the same data can't disagree in normal operation, so the disagreement is itself the alarm.",
        },
        {
          t: 'Retry both checks until they agree',
          why: 'Unlimited silent retries give whoever is disturbing the device as many attempts as they need.',
        },
        {
          t: 'Accept the image, since one of the two checks passed',
          why: 'Requiring only one of two checks is weaker than having a single check, because a fault on either one is now enough.',
        },
        {
          t: 'Return the ordinary "bad signature" error and continue normally',
          why: 'An ordinary bad image fails the first check too. If you report this case as routine, you throw away the one signal that distinguishes an attack.',
        },
      ],
    },
    {
      q: 'What can a host unit test of a fault-hardened function establish?',
      kind: 'concept',
      choices: [
        {
          t: 'Its logic and its forced fault-handling paths, not its resistance to physical faults',
          ok: true,
          why: "Fault resistance depends on the compiled code and the silicon. A host test checks the logic, which is necessary but isn't sufficient.",
        },
        {
          t: 'That it resists voltage glitching, if the tests run under UBSan',
          why: "Sanitizers detect undefined behaviour in a program that is executing correctly. They don't model a processor that mis-executes.",
        },
        {
          t: 'Nothing; hardened code can only be tested with glitching equipment on the real target',
          why: 'Logic errors in hardened code are common, and ordinary tests are exactly what finds them. Emulator-based skip simulation adds further evidence without any equipment.',
        },
        {
          t: 'That the compiler kept the redundant checks',
          why: "A test observes results, and redundant checks don't change results. Only the disassembly shows whether they're present.",
        },
      ],
    },
  ],
} satisfies Lesson;
export const TESTED = { HARDENED, BOOT_FIXED };
