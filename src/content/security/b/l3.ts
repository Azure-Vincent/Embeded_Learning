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

const figLimiter = `<svg viewBox="0 0 700 245" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor" role="img" aria-label="auth_try in order: check locked, check delay, charge the attempt and commit it to non-volatile memory, then compare in constant time; a match refunds the attempt, a mismatch returns denied">
<defs><marker id="secb3-arrow-lim" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<g stroke="currentColor" stroke-width="1.5">
<rect x="20" y="40" width="150" height="46" rx="6" fill="var(--surface)"/>
<rect x="200" y="40" width="170" height="46" rx="6" fill="var(--surface)"/>
<rect x="400" y="40" width="290" height="46" rx="6" fill="var(--copper-soft)"/>
<rect x="400" y="160" width="290" height="46" rx="6" fill="var(--surface)"/>
<rect x="20" y="160" width="320" height="46" rx="6" fill="var(--ok-soft)"/>
</g>
<g fill="none" stroke="currentColor" stroke-width="1.5" marker-end="url(#secb3-arrow-lim)">
<path d="M170 63H197"/><path d="M370 63H397"/><path d="M545 86V157"/><path d="M400 183H343"/>
</g>
<g text-anchor="middle">
<text x="95" y="68">failures ≥ 5?</text>
<text x="285" y="68">now &lt; not_before?</text>
<text x="545" y="68">failures++, commit to NVM</text>
<text x="545" y="188">compare in constant time</text>
<text x="180" y="188">match: failures = 0, AUTH_OK</text>
<text x="300" y="24" font-weight="600">auth_try, in the order it runs</text>
</g>
<g text-anchor="middle" fill="var(--muted)">
<text x="95" y="108">yes: AUTH_LOCKED</text>
<text x="285" y="108">yes: AUTH_WAIT</text>
<text x="545" y="230">no match: AUTH_DENIED</text>
<text x="183" y="57" font-size="13">no</text>
<text x="384" y="57" font-size="13">no</text>
</g>
<text x="535" y="132" text-anchor="end" fill="var(--warn)">power lost here: the guess still counts</text>
</svg>`;

export default {
  id: 'sec-b-authentication',
  title: 'Authentication weaknesses and bypasses',
  minutes: 55,
  summary:
    "A login can stop meaning anything in five ways: shared secrets, leftover factory features, logic slips, unlimited guessing and leaky comparisons. You'll learn to spot and fix each one.",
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
| No limit on attempts | CWE-307 | every value of a short secret can be tried in turn |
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
      t: 'check',
      questions: [
        {
          q: 'A device checks an 8-character hexadecimal token (16 possible values per character) with `memcmp`, and an adversary can time each attempt precisely. In the worst case, how many candidates must be tried to recover the token one character at a time?',
          kind: 'security',
          choices: [
            {
              t: '128',
              ok: true,
              why: 'Each position is found on its own by trying its 16 values and keeping the slowest: 16 × 8 = 128. This is the same arithmetic as the 60 candidates for a six-digit PIN.',
            },
            {
              t: '4294967296',
              why: 'That is 16⁸, the size of the whole space. It is what a guesser faces when the comparison leaks nothing, and the early exit is what removes that protection.',
            },
            {
              t: '16',
              why: 'Sixteen tries recover one position. The token has eight positions, each recovered separately.',
            },
            {
              t: '65536',
              why: 'That would be 16⁴, as if half the token had to be guessed at once. With an early-exit comparison no two positions ever have to be guessed together.',
            },
          ],
        },
      ],
    },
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
          why: "They all return the same value. But they don't all do the same amount of work before returning it.",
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
      t: 'figure',
      caption:
        'The order inside auth_try. The attempt is charged and committed before the comparison, so losing power at any point after the charge cannot give a free guess.',
      svg: figLimiter,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'With `auth_try` as written, an owner enters three wrong PINs in a row, starting from `failures = 0`. How long after the third attempt must they wait before the fourth is allowed?',
          kind: 'code',
          choices: [
            {
              t: '8 seconds',
              ok: true,
              why: 'Each attempt sets `not_before = now_s + (1u << failures)` after incrementing `failures`. On the third attempt `failures` becomes 3, and 1 << 3 = 8.',
            },
            {
              t: '3 seconds',
              why: 'The delay is not the failure count itself. The count is used as a shift, so the delay doubles with each failure.',
            },
            {
              t: '16 seconds',
              why: 'That is the delay after the fourth failure. The shift uses the count after the current attempt has been charged, which is 3 here.',
            },
            {
              t: '14 seconds',
              why: 'The delays do not add up: each attempt overwrites `not_before` with a new value measured from that attempt. 2 + 4 + 8 = 14 is not what the code computes.',
            },
          ],
        },
        {
          q: 'Power is cut after `nv_commit(a)` has finished but before `ct_equal` runs. What is the state of the limiter after the device restarts?',
          kind: 'security',
          choices: [
            {
              t: 'The attempt is counted',
              ok: true,
              why: 'The increment and the new `not_before` were written to non-volatile memory before the comparison. The guess was never compared, but it was paid for, so cutting power gains the guesser nothing.',
            },
            {
              t: 'The attempt is lost, so the guess was free',
              why: 'A free guess needs a window in which a comparison runs but its cost is not yet stored. Charging first removes that window.',
            },
            {
              t: 'The device is locked until a factory reset',
              why: 'One charged attempt raises the count by one. The lock only engages once the count reaches `MAX_FAILURES`.',
            },
            {
              t: 'The count goes back to zero at power-up',
              why: 'That is what happens to a counter held in RAM. This one is committed to non-volatile memory, so it survives the restart.',
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Comparing with the length the sender supplied',
      md: `\`strncmp(input, pin, strlen(input)) == 0\` compares only as many characters as were typed. An empty input compares zero characters, so it matches. A single correct first digit matches too.\n\nThe same slip appears with MACs when the tag length is taken from the message. The length of a comparison must come from the *verifier's* side.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'What does this check return when `read_line` fails, for example on a receive timeout?',
          code: `bool allowed;\nif (read_line(buf, sizeof buf) == 0) {\n    allowed = pin_matches(buf, stored);\n}\nreturn allowed;`,
          lang: 'c',
          kind: 'code',
          choices: [
            {
              t: 'Whatever was in that stack slot',
              ok: true,
              why: '`allowed` is never set on the failure path, so it holds an uninitialised value, which is often non-zero. Initialise it to "denied" and set it to "allowed" in exactly one place.',
            },
            {
              t: 'Always `false`, as locals start at zero',
              why: 'Only objects with static storage duration start at zero. A local variable without an initialiser holds whatever was left in its register or stack slot.',
            },
            {
              t: 'Always `true`, since the read did not fail the PIN check',
              why: 'The code never decides anything on the failure path. The result is not a deliberate `true`; it is undefined.',
            },
            {
              t: 'The compiler refuses to build it',
              why: 'This is valid C that compilers accept. Some warn with `-Wmaybe-uninitialized`, which is one reason to build with warnings as errors.',
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Permanent lockout or increasing delay?',
      md: `A hard lockout after N failures gives the strongest bound on guessing: N guesses, ever. It also hands anyone with access to the interface a way to disable the product.\n\nAn exponentially increasing delay bounds guessing to a few attempts per hour and recovers by itself. But it must persist across power cycles, and it needs either a trustworthy notion of time or a counter in non-volatile memory with a wait enforced after reset.\n\nChoose from the threat model. For an HSM-like device holding high-value keys, a hard limit with an authenticated recovery path is defensible. For a door that people must get through, it usually is not.\n\nWhatever you choose, write down how many guesses per day it permits and compare that with the size of the secret.`,
    },
    {
      t: 'worked',
      title: 'Counting the guesses a limiter allows per day',
      problem: `A door keypad uses a 6-digit PIN (10⁶ values). Compare three limiter designs: (a) a counter in non-volatile memory that allows 3 attempts, then enforces a 5-minute wait, repeating; (b) the same rule with the counter in RAM, where a reset clears it, and a reset plus three attempts takes about 2 seconds (an assumption for this example); (c) \`auth_try\` above, which locks for good after 5 failures. For each, work out how many guesses per day an adversary gets and what that means for the PIN.`,
      steps: [
        {
          ask: 'How many guesses per day does design (a) allow?',
          md: `A day has 24 × 60 / 5 = 288 five-minute windows, and each window allows 3 attempts: 288 × 3 = 864 guesses per day.\n\nTrying every PIN takes 10⁶ / 864 ≈ 1157 days (about 3.2 years), and finding a random PIN takes half that on average, about 579 days.`,
        },
        {
          ask: 'What changes when the counter is in RAM, as in design (b)?',
          md: `The wait never happens, because a reset clears the count. Three guesses every 2 seconds is 1.5 per second, or 1.5 × 86400 = 129600 guesses per day.\n\nThe whole space now falls in 10⁶ / 129600 ≈ 7.7 days, about 3.9 days on average. The same rule gives roughly 150 times fewer days of protection, only because of where the counter lives.`,
        },
        {
          ask: 'And design (c)?',
          md: `Five guesses in total, ever: a chance of 5 in 10⁶ (0.0005%). Before the lock, the waits of 2, 4, 8 and 16 seconds after the first four failures cost the owner very little.\n\nThe price is the one the decision box names: five wrong entries from anyone at the keypad put the door out of service until the authenticated recovery procedure is run.`,
        },
        {
          ask: 'Which would you choose for a door that people must get through?',
          md: `Design (a) bounds guessing to years for a 6-digit PIN and recovers by itself, so nobody can disable the door with a few wrong entries. Design (b) is not a limiter at all. Design (c) suits a device whose secret is worth more than its availability. Record the 864-per-day figure in the design, so a later change to the PIN length or the wait can be checked against it.`,
        },
      ],
      takeaway:
        'Guesses per day is the number to write down for any limiter: attempts per window times windows per day, and it only holds if the counter survives a reset. Divide the size of the secret by it to see how long the limiter really protects.',
    },
    `## Verifying the defences

Each defence gets its own check:

- **Uniqueness.** Read the credential from several production units and confirm they differ. Then grep the release image for any of them.
- **Factory code absent.** Add a CI step that greps the release binary for factory strings, and a test that sends every factory command to a release build and expects "unknown command".
- **Check logic.** Run the negative tests listed above, and also force each called function to return an error.
- **Limiter.** Make N wrong attempts, then reset and power-cycle, then confirm the correct PIN is still delayed or refused. Also remove power immediately after sending a wrong PIN and confirm the count still rose.
- **Timing.** Review that every secret comparison uses the constant-time function, inspect the disassembly for an early exit, and measure (lesson 6).`,
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: testing a limiter on a real unit',
      md: `A limiter test ends, by design, with the device refusing its owner. On a product with a permanent lockout, the limiter test on hardware can leave the unit needing factory service. Run it on a development unit, and before the first wrong PIN confirm that the recovery procedure works on that unit.\n\nThe power-cut test removes power while the device may be writing non-volatile memory, which can corrupt the stored state it is meant to protect. Do it on a development unit with a known-good image and a way to reprogram it, and use a bench supply you can switch off cleanly.\n\nEvery charged attempt is a write to non-volatile memory, so do not run long guessing loops against real flash. Long runs belong in the host build with a stub \`nv_commit\`, as in the tested code above.`,
    },
    {
      t: 'worked',
      title: 'Removing a factory command without stopping the production line',
      problem: `A release build still answers a factory command, \`mfg_unlock\`, that writes serial numbers without any login. The command is compiled when \`MFG_TEST\` is defined, and release builds define \`RELEASE_BUILD\`. Remove it from release images in a way a build cannot silently undo, and prove that it is gone, without breaking the factory line that still uses it.`,
      code: C`
#if defined(MFG_TEST) && defined(RELEASE_BUILD)
#error "factory test commands must not be in a release build"
#endif`,
      lang: 'c',
      steps: [
        {
          ask: 'Where does the command have to be removed from?',
          md: `From the image, not from the help text. Wrap the handler *and* its entry in the dispatch table in \`#ifdef MFG_TEST\`, so a release build contains neither the code nor the command's name.`,
        },
        {
          ask: 'How do you stop a misconfigured build from putting it back?',
          md: `Add the guard shown above to a header every build includes. We compiled it with gcc: with both \`-DMFG_TEST\` and \`-DRELEASE_BUILD\` the build stopped at the \`#error\`, and with either one alone it built normally. So the factory build still works, and a release build with the factory flag cannot be produced at all.`,
        },
        {
          ask: 'How do you show the release image no longer contains it?',
          md: `Two independent checks in continuous integration. First, run \`strings\` on the release binary and fail the job if \`mfg_unlock\` (or any other factory command name) appears. Second, a test that sends every factory command to a release build, on a development unit or in the host build, and expects "unknown command" for each.`,
        },
        {
          ask: 'What do you check before the change reaches the factory?',
          md: `Ask the manufacturing team which steps use the command, and confirm the line programs its units with the factory build for those steps and loads the release image afterwards. Then run one development unit through the whole line flow with the new images before switching over. A unit that leaves the line without its serial number, or that the line can no longer reprogram, is the failure you are guarding against.`,
        },
      ],
      takeaway:
        'Compile the feature out, make the forbidden combination a build error, check the shipped binary independently, and walk one development unit through the real production flow before the change goes live.',
    },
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
          why: "How strong the password is stops mattering once it can be read. The weakness lies in where the secret lives and how many devices share it. How hard it is to guess doesn't come into it.",
        },
        {
          t: 'No finding: eight random characters cannot be guessed in a practical time',
          why: 'Resistance to guessing only matters if guessing is the easiest route. Here the bytes can be read straight out.',
        },
        {
          t: 'The finding is that the password should be stored in RAM instead of flash',
          why: "A constant has to be loaded from the image to get into RAM. So it's still in the image, and still identical everywhere.",
        },
        {
          t: 'The finding is that `const` data can be modified at run time',
          why: "Being read-only isn't the issue. Being readable and shared is.",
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
          why: "Counting up to a limit and counting down from one are equivalent. The direction isn't the defect.",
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
          why: "It's slower for wrong tags, because it no longer stops early. Taking the same time for every input is the whole purpose of the change.",
        },
        {
          t: 'The tag is now encrypted by the XOR while it is being compared',
          why: "XOR with the expected value is arithmetic that finds differences. It doesn't encrypt anything.",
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
          why: "That's the chance for the first three guesses only. The device goes on to allow three more every minute, indefinitely.",
        },
        {
          t: 'Good: 60 seconds is long enough to deter anyone',
          why: "Waiting doesn't deter an automated sender. The question is how many guesses fit into the time available.",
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
          why: "Both the defective and the correct implementation accept the correct PIN, so this test can't tell them apart.",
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
