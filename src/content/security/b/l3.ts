import { C, code, widget, SCOPE } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const CT_EQUAL = C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/* Compare two equal-length byte strings in time that does not depend on
 * their contents. n must be a public value (a fixed tag or PIN length). */
bool ct_equal(const uint8_t *a, const uint8_t *b, size_t n)
{
    uint8_t diff = 0u;

    for (size_t i = 0; i < n; i++) {
        diff |= (uint8_t)(a[i] ^ b[i]);     /* collects every differing bit */
    }
    return diff == 0u;                      /* one decision, after the whole loop */
}
`;

const AUTH_TRY = C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define PIN_LEN        6u
#define MAX_FAILURES   5u

typedef struct {
    uint8_t  pin[PIN_LEN];      /* per-device secret, provisioned at manufacture */
    uint8_t  failures;          /* stored in non-volatile memory on a product    */
    uint32_t not_before;        /* earliest time (s) the next attempt is allowed */
} auth_t;

typedef enum { AUTH_OK, AUTH_DENIED, AUTH_WAIT, AUTH_LOCKED } auth_result_t;

bool ct_equal(const uint8_t *a, const uint8_t *b, size_t n);
void nv_commit(const auth_t *a);            /* platform: write state to NVM */

auth_result_t auth_try(auth_t *a, const uint8_t *input, size_t input_len, uint32_t now_s)
{
    uint8_t candidate[PIN_LEN] = { 0 };
    bool match;

    if (a->failures >= MAX_FAILURES) {
        return AUTH_LOCKED;                 /* needs an authenticated reset procedure */
    }
    if (now_s < a->not_before) {
        return AUTH_WAIT;
    }

    /* Charge the attempt BEFORE comparing, and make it durable. */
    a->failures++;
    a->not_before = now_s + (1u << a->failures);    /* 2, 4, 8, 16, 32 s */
    nv_commit(a);

    /* Fixed-length compare: wrong-length input is copied into a zero-padded
     * buffer and compared anyway, so length is checked without an early exit. */
    for (size_t i = 0; i < PIN_LEN && i < input_len; i++) {
        candidate[i] = input[i];
    }
    match = ct_equal(candidate, a->pin, PIN_LEN) && (input_len == PIN_LEN);

    if (!match) {
        return AUTH_DENIED;
    }
    a->failures = 0u;                       /* success refunds the attempt */
    a->not_before = now_s;
    nv_commit(a);
    return AUTH_OK;
}
`;

const PIN_CMP_FIXED = C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>

#define PIN_LEN 6u

bool pin_matches(const char *input, const uint8_t stored[PIN_LEN])
{
    uint8_t candidate[PIN_LEN] = { 0 };
    uint8_t diff = 0u;
    size_t n = strlen(input);

    for (size_t i = 0; i < PIN_LEN && i < n; i++) {
        candidate[i] = (uint8_t)input[i];
    }
    for (size_t i = 0; i < PIN_LEN; i++) {
        diff |= (uint8_t)(candidate[i] ^ stored[i]);
    }
    return (diff == 0u) && (n == PIN_LEN);
}
`;

export default {
  id: 'sec-b-authentication',
  title: 'Authentication weaknesses and bypasses',
  minutes: 55,
  summary:
    'A login can stop meaning anything in five ways: shared secrets, leftover factory features, logic slips, unlimited guessing and leaky comparisons. You\'ll learn to spot and fix each one.',
  skills: ['sec-b-auth-review', 'sec-b-constant-time'],
  blocks: [
    `## What an authentication weakness is

Before a device decides what someone may do, it has to decide *who* is asking. That first step is called **[[Authentication]]**.

You might think authentication is sound as long as the comparison is coded correctly. It isn't. A check that compares correctly can still fail to authenticate anyone.

Here's an example. A key cabinet has a service port protected by a six-digit installer PIN. The firmware compares the PIN correctly and locks after three wrong attempts. But all forty thousand shipped units have the same PIN, compiled into the firmware. Once that PIN is known outside the manufacturer, for instance through one installer who leaves, every cabinet has to be considered open.

That's one way for authentication to fail. There are five that keep coming up, and this lesson takes them in turn:

| Weakness | CWE | In one line |
|---|---|---|
| Hard-coded or shared credentials | CWE-798 | the secret is in the firmware image, identical on every unit |
| Leftover factory or debug features | CWE-489, CWE-912 | a path that skips the check was never removed |
| Logic errors in the check | CWE-287, CWE-697 | the comparison accepts something it should not |
| No limit on attempts | CWE-307 | a short secret can simply be tried exhaustively |
| Observable comparison | CWE-208 | the time taken reveals how much of a guess was right |

## How each one arises

### Hard-coded credentials

The PIN is a string literal in the source. The compiler places it in \`.rodata\`, the linker places \`.rodata\` in flash, and the same image is programmed into every unit.

So anyone with one unit, or one update file, has the bytes. Lesson 5 shows how little effort that takes. The secret is then valid for the entire fleet, and it can't be changed without a firmware update.

### Leftover factory features

Production lines need to write serial numbers, calibrate sensors and read back memory, and they need to do it before any key is provisioned. The convenient way to build that is a console command or a magic packet that bypasses authentication, enabled by a build flag.

The defect is a release build with the flag still set, or a command that is hidden from \`help\` and still in the dispatch table (the table the firmware uses to look up which function runs for each command).

### Logic errors

Here the comparison has been written, but it compares the wrong thing: the wrong length, an inverted sense, an uninitialised result, an error code treated as success. These defects pass every test that uses the right PIN and one wrong PIN.

### No rate limit

A six-digit PIN has 10⁶ values. That sounds like a lot until you divide by the guessing rate. At ten guesses a second over a UART, the whole space takes about 28 hours, and half that on average.

A lockout doesn't help if it's stored only in RAM, because a power cycle resets it.

### Observable comparison

\`memcmp\` and \`strcmp\` return at the first differing byte. So a guess with a correct first byte takes one loop iteration longer than a guess with a wrong first byte.

Why does that matter? If the adversary can measure response time precisely enough, the secret can be found one byte at a time. For a six-digit PIN that is 10 × 6 = 60 candidates instead of 10⁶.

## What an adversary gains

The adversary gains whatever the authenticated role can do: open the cabinet, read the audit log, change configuration, install firmware.

What each weakness requires is different, and that difference drives your priorities:

- A shared credential needs **one** leak, from any unit, any installer or any firmware file. After that it scales to every device with no further effort. This is why it is usually the most serious finding in a review.
- A factory back door needs knowledge of the command, which the firmware image provides.
- A logic error needs only the right malformed input.
- Guessing needs time and an interface that keeps answering.
- A timing leak needs many precise measurements. That makes it harder over a noisy network and easy with physical access to a UART.`,
    {
      t: 'callout',
      kind: 'sim',
      md:
        SCOPE +
        ` You'll use two simulated devices and one timing model. Use only what the simulated console and its side panels give you.`,
    },
    widget(
      'vuln-device',
      { device: 'debug-backdoor' },
      'Device 1 is a thermostat whose release firmware still contains something from the factory. Before you type anything, compare the `help` output with the strings panel and write down what you expect to find.',
    ),
    widget(
      'vuln-device',
      { device: 'hardcoded-pin' },
      "Device 2 is a key cabinet with a three-attempt lockout, and the lockout works. Ask yourself where else the PIN exists besides the installer's memory. Note as well what the lockout does to a legitimate owner once an outsider has used up the attempts.",
    ),
    `### What the two devices showed

The thermostat authenticated nothing on its factory command. Hiding the command from the help text was the only barrier.

The cabinet authenticated properly and limited attempts properly. Neither mattered, because the secret was the same constant in every image.

Notice how you found both weaknesses: by reading, with no guessing involved.

The cabinet also shows a tension in the design. Its lockout is permanent ("factory service required"), so three wrong PINs from anyone with access to the port take the product out of service. A limiter is itself an interface an adversary can use, and it has to be designed with that in mind.`,
    {
      t: 'predict',
      q: 'A PIN check uses a loop that returns `false` at the first wrong digit. The PIN is `7319`. An observer times many attempts of each of these guesses. Which takes longest on average?',
      choices: [
        {
          t: '`7300`',
          ok: true,
          why: 'Its two leading digits match, so the loop runs three iterations before it finds a difference. The other guesses fail on the first or second iteration.',
        },
        {
          t: '`0319`',
          why: 'Three of its digits are right, but the first one is wrong. The loop stops at the first mismatch and never looks at the rest.',
        },
        {
          t: '`7000`',
          why: 'One leading digit matches, so the loop exits on its second iteration. A guess with a longer correct prefix would keep it running for longer.',
        },
        {
          t: 'All four take the same time because all four are wrong',
          why: 'They all return the same value. But they don\'t all do the same amount of work before returning it.',
        },
      ],
      reveal:
        'The time grows with the length of the correct prefix. That turns a search over all PINs into a search over one digit at a time.',
    },
    widget(
      'timing-attack',
      { defence: 'none' },
      'The model returns a comparison time with noise added. Recover the first digits, and note how many samples you need before the best candidate is clearly separated from the others.',
    ),
    widget(
      'timing-attack',
      { defence: 'constant-time' },
      "Now follow the same procedure against a constant-time comparison. Look at how the candidates' mean times are spread.",
    ),
    `With the constant-time comparison, every candidate takes the same time apart from noise. So the measurement carries no information about the secret. Lesson 6 comes back to this model to look at noise, sample counts and other channels.

## How a team detects these

### Questions to ask in review

- Is any credential, key or token identical across units? Where is each one generated, and by whom?
- List every interface (UART, USB, BLE, test pads, bootloader). For each command on each interface, what is checked before it runs? A table with an empty cell is a finding.
- Which code is compiled only for the factory? Is there a build-time check that it is absent from release builds?
- For each check, what is the value of the result variable *before* the check runs? What happens for empty input, for over-long input, and when a called function returns an error?
- How many guesses per day does each interface allow, and does that limit survive a reset?
- Which function compares the secret, and does it return early?

### Tools and tests that find them

- Run \`strings\` on the release binary and grep for credentials, \`debug\`, \`test\`, \`factory\`, \`TODO\`. Secret scanners in continuous integration do the same for the source tree.
- Diff the command tables of the factory and release builds.
- Write negative tests, meaning tests that must be refused: empty input, one character, a correct prefix, the correct PIN plus extra characters, and every command without logging in.
- For the limiter: make wrong attempts, power cycle, then check the count.
- For timing: measure. Lesson 6 covers how.

## The defences

There's one defence for each of the five weaknesses. The first three are habits; the last two come with code.

**Per-device secrets.** Generate each unit's credential at manufacture from a random source, store it in the chip's protected storage (part A covers key storage), and print or deliver it out of band, meaning by some route other than the device's own interface. Where the product has a back-end, prefer per-device keys and a challenge-response (next lesson) over anything a person types.

**Factory features compiled out, not hidden.** Guard them with the preprocessor, and make the release build fail if the guard is set. The simulation's debrief shows the pattern: an \`#error\` when both \`MFG_TEST\` and \`RELEASE_BUILD\` are defined.

**Fail-closed checks.** Initialise the result to "denied", set it to "allowed" in exactly one place, and compare fixed lengths.

**Constant-time comparison of secrets.** The comparison has to do the same work whichever bytes differ:`,
    code(CT_EQUAL, 'host-tested', {
      caption:
        'Constant-time equality. Its function was tested on the host. Its timing behaviour must be confirmed on the target (lesson 6).',
      explain: [
        {
          lines: '11-13',
          md: 'The loop always runs `n` times. XOR gives zero for equal bytes, and OR accumulates any non-zero bit. So the source has no branch that depends on the data. Whether the compiled code keeps that property is up to the compiler, which is why you confirm it in the disassembly and by measurement (lesson 6).',
        },
        {
          lines: '14',
          md: 'The only decision that depends on the data happens once, after all the bytes have been processed. It reveals only equal or not equal, and the response reveals that anyway.',
        },
      ],
    }),
    `**A limiter that survives resets and is charged first.** "Charged first" means the attempt is counted before the comparison runs, so there is no moment at which a guess is free:`,
    code(AUTH_TRY, 'host-tested', {
      caption:
        'An attempt limiter with an increasing delay. It was tested on the host with a stub nv_commit, including a simulated power loss between the charge and the comparison.',
      explain: [
        {
          lines: '31-34',
          md: 'The failure count is incremented and written to non-volatile memory **before** the comparison. Think about the other order. If the count were updated only after a failed compare, cutting power in the gap between "compare failed" and "count written" would give unlimited free guesses.',
        },
        {
          lines: '36-41',
          md: 'The input is copied into a fixed-size, zero-padded buffer, so the comparison always processes `PIN_LEN` bytes. The length test is combined with `&&` after the comparison has already run.',
        },
        {
          lines: '46-48',
          md: 'Only a success resets the count. The delay doubles with each failure, so an owner who mistypes once or twice only waits a few seconds. `MAX_FAILURES` failures in a row end in `AUTH_LOCKED`, which needs a separate, authenticated recovery procedure. Whether that hard limit suits a product is the decision discussed below.',
        },
      ],
    }),
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Comparing with the length the sender supplied',
      md: `\`strncmp(input, pin, strlen(input)) == 0\` compares only as many characters as were typed. An empty input compares zero characters, so it matches. A single correct first digit matches too.\n\nThe same slip appears with MACs when the tag length is taken from the message. The length of a comparison must come from the *verifier's* side.`,
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Permanent lockout or increasing delay?',
      md: `A hard lockout after N failures gives the strongest bound on guessing: N guesses, ever. It also hands anyone with access to the interface a way to disable the product.\n\nAn exponentially increasing delay bounds guessing to a few attempts per hour and recovers by itself. But it must persist across power cycles, and it needs either a trustworthy notion of time or a counter in non-volatile memory with a wait enforced after reset.\n\nChoose from the threat model. For an HSM-like device holding high-value keys, a hard limit with an authenticated recovery path is defensible. For a door that people must get through, it usually is not.\n\nWhatever you choose, write down how many guesses per day it permits and compare that with the size of the secret.`,
    },
    `## Verifying the defences

Each defence gets its own check:

- **Uniqueness.** Read the credential from several production units and confirm they differ. Then grep the release image for any of them.
- **Factory code absent.** Add a CI step that greps the release binary for factory strings, and a test that sends every factory command to a release build and expects "unknown command".
- **Check logic.** Run the negative tests listed above, and also force each called function to return an error.
- **Limiter.** Make N wrong attempts, then reset and power-cycle, then confirm the correct PIN is still delayed or refused. Also remove power immediately after sending a wrong PIN and confirm the count still rose.
- **Timing.** Review that every secret comparison uses the constant-time function, inspect the disassembly for an early exit, and measure (lesson 6).`,
    {
      t: 'exercise',
      prompt: `Review this PIN check from a service console. \`input\` is the NUL-terminated text the user typed. Find two defects that let a wrong input be accepted or help an adversary find the PIN, and write a corrected function.`,
      code: C`
#define PIN_LEN 6u

bool pin_matches(const char *input, const uint8_t stored[PIN_LEN])
{
    return strncmp(input, (const char *)stored, strlen(input)) == 0;
}`,
      hints: [
        'What does `strncmp` return when you ask it to compare zero characters?',
        'Who chooses the third argument? Try the inputs "" and a single digit.',
        'Once the length is fixed, look at how `strncmp` behaves when the first character differs, compared with when the last one does.',
      ],
      solution: `**Defect 1: a logic error (CWE-287/CWE-697).** The comparison length is \`strlen(input)\`, which the user chooses. An empty line compares zero characters and returns "equal". A one-digit input needs at most ten tries, and each further digit needs ten more.

**Defect 2: a timing leak (CWE-208).** \`strncmp\` stops at the first difference.

(One more thing to notice: \`stored\` is not NUL-terminated, so treating it as a C string is fragile.)

**Corrected version** (compiled and tested on the host):

\`\`\`c
${PIN_CMP_FIXED}\`\`\`

**The tests.** Try empty input, "7", the correct PIN, the correct PIN with one digit changed at each position, the correct PIN followed by an extra character, and a 200-character input.

Then put the call behind the attempt limiter. The function above decides *whether* a guess is right. It does nothing about *how many* guesses are allowed.`,
    },
    `## A harder case: a lock with a service role

Now review a design instead of a function. A BLE-connected lock accepts an "owner" command set after pairing. It accepts a "service" command set when the first byte of a packet is \`0xA5\` followed by the last four digits of the lock's serial number. That serial number is printed on a label on the outside of the case and included in the BLE advertisement.

Classify this design against the five weaknesses, and state for each one whether it applies. Then propose the smallest change that makes the service role mean something.

What would you ask the manufacturing team before making your proposal?`,
    {
      t: 'refs',
      items: [
        { title: 'CWE-798: Use of Hard-coded Credentials', url: 'https://cwe.mitre.org/data/definitions/798.html' },
        { title: 'CWE-489: Active Debug Code', url: 'https://cwe.mitre.org/data/definitions/489.html' },
        {
          title: 'CWE-307: Improper Restriction of Excessive Authentication Attempts',
          url: 'https://cwe.mitre.org/data/definitions/307.html',
        },
        { title: 'CWE-208: Observable Timing Discrepancy', url: 'https://cwe.mitre.org/data/definitions/208.html' },
        { title: 'CWE-287: Improper Authentication', url: 'https://cwe.mitre.org/data/definitions/287.html' },
      ],
    },
  ],
  quiz: [
    {
      q: 'A review finds `static const char ADMIN_PW[] = "k9!Tz#2q";` in firmware used on every unit. The password is long and random. What is the finding?',
      kind: 'security',
      choices: [
        {
          t: 'A hard-coded shared credential: one firmware image reveals it for the whole fleet',
          ok: true,
          why: 'How strong the password is stops mattering once it can be read. The weakness lies in where the secret lives and how many devices share it. How hard it is to guess doesn\'t come into it.',
        },
        {
          t: 'No finding: eight random characters cannot be guessed in a practical time',
          why: 'Resistance to guessing only matters if guessing is the easiest route. Here the bytes can be read straight out.',
        },
        {
          t: 'The finding is that the password should be stored in RAM instead of flash',
          why: 'A constant has to be loaded from the image to get into RAM. So it\'s still in the image, and still identical everywhere.',
        },
        {
          t: 'The finding is that `const` data can be modified at run time',
          why: 'Being read-only isn\'t the issue. Being readable and shared is.',
        },
      ],
    },
    {
      q: 'Which change removes a factory test command from the release product most reliably?',
      kind: 'security',
      choices: [
        {
          t: 'Compile it out, and make the release build fail if the factory flag is set',
          ok: true,
          why: "In practice you add an `#error` when `MFG_TEST` and `RELEASE_BUILD` are both defined, and you grep the release binary for the command's strings in CI. That way the code is absent from the image, the build can't be misconfigured silently, and an independent check confirms it.",
        },
        {
          t: 'Remove the command from the `help` output so that users cannot discover it',
          why: 'The dispatch table still contains the command. Help text is documentation, and it controls no access.',
        },
        {
          t: 'Rename the command to a long random string that only the factory knows',
          why: 'The new name is a string in the firmware image like any other, so it becomes a shared hard-coded credential.',
        },
        {
          t: 'Check a run-time flag in RAM that the factory tool sets before each test',
          why: 'The code path still exists in every shipped unit. It is one memory write, or one fault, away from being enabled.',
        },
      ],
    },
    {
      q: 'What is wrong with this limiter?',
      code: C`
if (!pin_ok(input)) {
    failures++;
    nv_write(&failures);
    return DENIED;
}`,
      kind: 'code',
      choices: [
        {
          t: 'The attempt is recorded only after a failed comparison, so cutting power in between hides the guess',
          ok: true,
          why: 'The attempt has to be charged durably before the comparison runs, and refunded if the comparison succeeds.',
        },
        {
          t: '`failures` should be decremented rather than incremented',
          why: 'Counting up to a limit and counting down from one are equivalent. The direction isn\'t the defect.',
        },
        {
          t: 'Writing to non-volatile memory on every failure wears out the flash, so the count should stay in RAM',
          why: 'A reset clears a RAM counter, and the person guessing controls the reset. Wear is managed by limiting attempts, which is what the counter is for.',
        },
        {
          t: 'Nothing: the failure is stored in non-volatile memory',
          why: 'It is stored, but at a moment the adversary can stop the code from ever reaching.',
        },
      ],
    },
    {
      q: 'An engineer replaces `memcmp(tag, expect, 8) == 0` with a loop that ORs together the XOR of each byte pair and compares the result with zero at the end. Which property changed?',
      kind: 'concept',
      choices: [
        {
          t: 'Execution time no longer depends on the position of the first differing byte',
          ok: true,
          why: 'Every byte is processed for every input. So the duration tells an observer nothing about how many leading bytes were right.',
        },
        {
          t: 'The comparison now also authenticates the message length, because every byte is visited',
          why: 'Both versions compare a fixed eight bytes. Handling the length is a separate check.',
        },
        {
          t: 'The comparison is faster for wrong tags, which are the common case',
          why: 'It\'s slower for wrong tags, because it no longer stops early. Taking the same time for every input is the whole purpose of the change.',
        },
        {
          t: 'The tag is now encrypted by the XOR while it is being compared',
          why: 'XOR with the expected value is arithmetic that finds differences. It doesn\'t encrypt anything.',
        },
      ],
    },
    {
      q: 'A product authenticates the service port with a 4-digit PIN and allows 3 attempts, after which it waits 60 seconds and allows 3 more. The counter is held in RAM. Roughly how is its guessing resistance best described?',
      kind: 'security',
      choices: [
        {
          t: 'Poor: a reset clears the counter, and 10,000 values are few',
          ok: true,
          why: 'With the counter in RAM, the real limit is how fast the device reboots. To bound guessing, the limiter has to persist across resets. Even then, three guesses a minute is 4,320 guesses a day, and against 10,000 values that is under three days.',
        },
        {
          t: 'Good: three attempts out of 10,000 is a 0.03% chance',
          why: 'That\'s the chance for the first three guesses only. The device goes on to allow three more every minute, indefinitely.',
        },
        {
          t: 'Good: 60 seconds is long enough to deter anyone',
          why: 'Waiting doesn\'t deter an automated sender. The question is how many guesses fit into the time available.',
        },
        {
          t: 'It cannot be assessed without knowing the PIN',
          why: 'Guessing resistance depends on the size of the space of possible secrets and on the rate allowed. The particular value of the PIN makes no difference to it.',
        },
      ],
    },
    {
      q: 'Which test would have caught `strncmp(input, pin, strlen(input)) == 0` before release?',
      kind: 'code',
      choices: [
        {
          t: 'A negative test with an empty string and a one-character correct prefix',
          ok: true,
          why: 'Both inputs must be denied. The defect only shows up for inputs shorter than the secret, and positive tests and full-length wrong PINs never exercise those.',
        },
        {
          t: 'A positive test that submits the correct PIN',
          why: 'Both the defective and the correct implementation accept the correct PIN, so this test can\'t tell them apart.',
        },
        {
          t: 'A negative test with a wrong PIN of the correct length',
          why: 'A full-length wrong PIN is compared in full and rejected. The defective code passes this test.',
        },
        {
          t: 'Running the correct-PIN test under AddressSanitizer and UBSan in a host build',
          why: 'No memory is accessed out of bounds here. The defect is in what the code decides, and the sanitizers only watch where it reads and writes.',
        },
      ],
    },
  ],
} satisfies Lesson;
export const TESTED = { CT_EQUAL, AUTH_TRY, PIN_CMP_FIXED };
