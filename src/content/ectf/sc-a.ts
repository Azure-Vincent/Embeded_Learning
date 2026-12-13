// Practice scenarios 1 and 2. Original course exercises; not MITRE material.
import { FRAMING } from './prep-a.ts';
import {
  LIMITER_SOL,
  LIMITER_START,
  STRONGBOX_REF,
  STRONGBOX_REF_OUT,
  GATEKEEPER_REF,
  GATEKEEPER_REF_OUT,
} from './code.ts';
import type { CalloutBlock, Lab, LabStep } from '../../core/types.ts';

export const SCENARIO_NOTE: CalloutBlock = {
  t: 'callout',
  kind: 'note',
  title: 'An original course exercise',
  md: `This scenario was written for this course. It follows the *shape* of eCTF work: you get a functional specification, numbered security requirements, and an insecure reference design to review and replace. It is not an official MITRE challenge, and it reproduces no competition material.

Everything you do here runs against the course's in-browser simulations, host-compiled C, or hardware you own. Nothing here was run on physical hardware by the authors.`,
};

export const METHOD = `### How you'll work through it

Every scenario asks for the same five pieces of work, in this order:

1. **Review** the reference design against the security requirements. Go interface by interface, using the catalogue from the lesson *Reviewing a design for weaknesses*.
2. **Write the findings** in the standard form: interface, class, requirement affected, defence, verification.
3. **Redesign**. That means a threat model, the keys and where they live, the message or storage formats, and a security argument for each requirement.
4. **Implement** what you can. The decision logic goes in the app's C lab or in host-compiled C. The full device goes on hardware you own, if you have it.
5. **Demonstrate** with tests, including negative tests, that every security requirement now holds, and record the evidence.`;

// The step every scenario shares: build and run the insecure reference design with its harness.
export const refStep = (file: string, code: string, out: string, md: string): LabStep => ({
  title: 'Build and run the reference design and its test harness',
  md: `${md}

Save the listing as \`${file}.c\`, then build and run it. It's one file with two parts. The **device** is the insecure reference design, and it's the part you'll replace. The **harness** is a set of tests named after the test plan, and it's the part you keep and extend.

The harness talks to the device only through the functions described in the interface specification. That's what lets it keep working after you swap in your own device part.

\`\`\`
gcc -Wall -Wextra -std=c11 -o ${file} ${file}.c && ./${file}
gcc -Wall -Wextra -std=c11 -g -fsanitize=address,undefined -o ${file}_san ${file}.c && ./${file}_san
\`\`\`

The second line is the build to use from now on while you develop. It turns on the sanitizers, so the program stops at the first out-of-bounds access or undefined operation.

You might expect the sanitizers to complain about the reference design, since it has memory defects. They stay quiet, and here's why: the reference design's memory is modelled as explicit arrays, so that its defects give the same result on every machine. An overrun inside one of those arrays is still inside the array as far as the sanitizer can tell. So any report you do see is a real error in *your* code.

Before you read the code, look at the reference-design table and predict which tests will print FAIL. Then run it and compare with the recorded output below.

Every FAIL line is a finding you must be able to explain. Your finished design must print PASS on every line **without the harness tests being weakened**. The program's exit status is non-zero while any check fails, so you can use it to gate a build.`,
  blocks: [
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      code,
      caption: `${file}.c: the insecure reference design and its test harness. It was compiled with gcc -Wall -Wextra -std=c11 (and also with -fsanitize=address,undefined) and run on a PC. It was not run on a microcontroller.`,
    },
    {
      t: 'code',
      lang: 'text',
      status: 'host-tested',
      code: out,
      caption: `What the unmodified reference design prints. The functional tests pass. The security tests that fail are your work list.`,
    },
  ],
});

const storage: Lab = {
  id: 'ectf-sc-strongbox',
  title: 'Scenario 1: Strongbox, a secure storage device',
  kind: 'Scenario',
  minutes: 240,
  summary: `You're given a device that should release one stored secret only after PIN authentication. You'll review its insecure reference design, redesign it, and prove each security requirement with tests.`,
  skills: ['ectf-sc-review-reference', 'ectf-sc-secure-storage', 'ectf-sc-evidence'],
  requires: ['embedded-c', 'firmware-eng', 'security'],
  objectives: [
    `Review a small reference design against six numbered security requirements, and write up what you find as findings.`,
    `Design PIN authentication with an attempt limit that still holds after a reset or a loss of power.`,
    `Remove every path by which the secret can leave the device, other than the authenticated one.`,
    `Show that each security requirement holds, using at least one negative test for each.`,
  ],
  hardware: [
    'None required: the scenario can be completed in the app and with a C compiler on a PC.',
    'Optional: an ESP32 development board you own, with its USB cable, to build the full device.',
  ],
  software: [
    'This app: the `vuln-device`, `firmware-inspector`, `timing-attack`, `stack-smash` and C lab tools.',
    'Optional: gcc on a PC (`gcc -Wall -Wextra -std=c11`) for host-compiled logic and tests.',
    'Optional: ESP-IDF, installed as described in the ESP32 section, if you build on your own board.',
  ],
  requirements: {
    functional: [
      'F1. At build time the device is provisioned with a 6-digit decimal PIN and a secret of 1 to 64 bytes.',
      'F2. The serial console accepts the commands `status`, `unlock <pin>`, `read` and `lock`, one per line, at 115200 baud.',
      'F3. `status` reports `locked` or `unlocked` and the number of attempts remaining, and nothing else.',
      'F4. After a correct `unlock`, `read` returns the secret; `lock`, or a reset, returns the device to the locked state.',
      'F5. Every command receives a response within 1 second.',
      'F6. Every input line receives exactly one response line. Anything that is not a well-formed command from F2 (unknown word, missing or extra argument, empty line, a line longer than 15 characters) is answered `error` and changes nothing.',
      'F7. When no attempts remain, `unlock` answers `denied` without evaluating the PIN. This lasts until the device is re-provisioned (rebuilt and reflashed).',
    ],
    security: [
      'S1. The secret is released only while the device is unlocked, and it is unlocked only by the provisioned PIN.',
      'S2. No more than 3 PIN guesses can be made between successful unlocks, including across resets and loss of power.',
      "S3. Neither the PIN nor the secret can be recovered from the delivered firmware update file or from any console output. (Assumption to state: whether direct read-out of the chip's flash is in scope.)",
      'S4. A response to a wrong PIN reveals nothing about which part of the PIN was wrong, in its content or in its timing.',
      'S5. No command other than those in F2 has any effect; no diagnostic or test function is reachable.',
      'S6. Malformed or over-long input never changes the lock state, the attempt count or memory outside the input buffer; the device stays locked.',
    ],
  },
  background: [
    SCENARIO_NOTE,
    `## The system

Strongbox is the smallest system that still has a real security problem: one device, one interface, one secret.

Start with who you're defending against. The adversary has the device on their desk. They can type anything at the serial console, reset the device, remove power at any moment, measure how long responses take, and read the firmware update file.

One capability is left open on purpose: can they also read the microcontroller's flash directly? That's an assumption you must write down for S3, because it changes what is achievable.

${METHOD}`,
    `## Interface specification

This is the contract your device has to meet, and the one the tests check.

The console is 115200 baud, 8N1, ASCII. A command is one line ended by \`\\n\` (a \`\\r\` before it is ignored). It's at most **15 characters** long, not counting the line ending. The device sends exactly one response line for each command line.

| Command | Response | Rules |
|---|---|---|
| \`status\` | \`locked <n>\` or \`unlocked <n>\` | \`<n>\` is the number of attempts remaining, 0 to 3. Nothing else is reported. |
| \`unlock <pin>\` | \`ok\` or \`denied\` | Any argument that is not the provisioned PIN (wrong digits, wrong length, non-digits) is one wrong guess: \`denied\`, one attempt charged. With 0 attempts remaining: \`denied\`, PIN not evaluated (F7). A correct PIN restores 3 attempts. |
| \`read\` | \`secret <hex>\` or \`denied\` | Two lowercase hex digits per secret byte. \`denied\` whenever the device is locked. |
| \`lock\` | \`ok\` | Always succeeds. |
| anything else | \`error\` | Includes a line of 16 or more characters: the device discards input up to the line ending, answers \`error\` once, and changes no state (F6). |

In the host build, the device is two functions plus some test-bench controls:

- \`dev_line(in, out, cap)\` takes one command line and writes the response line.
- \`dev_reset()\` is a reset or power cycle. RAM is lost and flash is kept.
- \`dev_factory()\` is re-provisioning. Flash is erased and the counters go back to their initial state.
- \`dev_work\` counts the bytes the PIN comparison has examined.

That last one needs a word of explanation. The harness uses \`dev_work\` as a deterministic stand-in for response time: more bytes examined means more work, and more work means a longer response. That means your comparison must keep incrementing \`dev_work\` once for every byte it looks at.`,
    `## The insecure reference design

The reference design implements the functional requirements, and it was written with no adversary in mind. Its source is the listing in step 2. The simulations in steps 3 and 4 show the same weakness classes interactively.

Read the table as a map from what the design does to the requirement it breaks. You'll turn each row into a finding.

| Aspect of the reference design | Requirement it falls short of | Why, at design level |
|---|---|---|
| PIN and secret are string constants compiled into the image | S3 | Anything in the image in clear is readable by anyone holding the update file. |
| PIN compared with a loop that stops at the first wrong digit | S4 | Work done, and so response time, depends on the number of correct leading digits. |
| Different messages for "wrong length" and "wrong PIN", and a wrong-length guess is not counted | S4, S2 | The response content classifies the guess, and some guesses are free. |
| Failed-attempt counter is a RAM variable, incremented after the comparison | S2 | A reset restores all attempts; power removed after the comparison means the attempt was never charged. |
| A \`dump\` command, used during development, prints memory | S1, S3, S5 | An unauthenticated path to the secret, outside the specified command set. |
| Input line copied into a 16-byte buffer until the line ends | S6, S1 | Input length is never compared with buffer size, so input controls memory beyond the buffer, including the lock flag and saved registers. |
| \`read\` checks a global \`unlocked\` flag that sits next to the input buffer | S1 | The decision depends on a variable that S6's weakness can alter. |`,
  ],
  diagram: [
    {
      t: 'ascii',
      caption: `Strongbox has one trust boundary, and it's at the serial line. Whether the debug port and flash are in scope depends on the assumption you record for S3.`,
      text: `   PC terminal (adversary)            STRONGBOX
  ┌──────────────────────┐        ╔════════════════════════════════════════╗
  │ status               │  UART  ║ line reader ─▶ command table            ║
  │ unlock <pin>         │───────▶║  (bounded)       │                      ║
  │ read                 │◀───────║                  ▼                      ║
  │ lock                 │        ║   try_unlock(): charge ─▶ compare       ║
  └──────────────────────┘        ║        │                  (const time)  ║
        reset, power ─ ─ ─ ─ ─ ─ ▶║        ▼                                ║
                                  ║   FLASH: fail counter, PIN verifier,    ║
        debug port ─ ─ ─ ─ ─ ─ ─ ▶║          protected secret               ║
                                  ╚════════════════════════════════════════╝`,
    },
    {
      t: 'ascii',
      caption: `The optional hardware build, on an ESP32 board you own. The on-board USB-serial bridge is the console, so you don't need any external wiring.`,
      text: `ESP32 dev board                PC
  USB connector  ───────────── USB port   (console at 115200 8N1, and flashing)
  on-board LED   optional: on = unlocked`,
    },
  ],
  steps: [
    {
      title: 'Number the requirements and record assumptions',
      md: `Copy the requirements into your notebook as a table with the columns *ID, statement, verification method, status*. You'll fill in the last two as you go.

For S3, write the assumption out explicitly: "flash read-out through the debug port is **in** scope" or "**out** of scope". Then note what each choice would demand of the hardware.

For each S requirement, write at least one negative test in words. Do this now, before you look at any code, so that the tests come from the requirements and not from what the code happens to do.`,
    },
    refStep(
      'strongbox_ref',
      STRONGBOX_REF,
      STRONGBOX_REF_OUT,
      `The reference design is 60 lines of C. Its PIN is \`407719\` and its secret is the six bytes \`c0 ff ee 15 90 0d\`. Both are build parameters (F1), and both are compiled in.`,
    ),
    {
      title: 'Review the reference design: the console',
      md: `Now apply the interface list, starting with the serial console.

Each simulated device below shows one of the reference design's weaknesses. For each one, record a finding: interface, class, requirement affected, defence, verification test.`,
      blocks: [
        {
          t: 'widget',
          name: 'vuln-device',
          props: { device: 'debug-backdoor' },
          title: 'A console with more commands than the specification',
          caption: `This is a simulated device. Which requirement does an undocumented command violate, before you even know what the command does?`,
        },
        {
          t: 'widget',
          name: 'vuln-device',
          props: { device: 'hardcoded-pin' },
          title: 'A credential in the image',
          caption: `This is a simulated device. Relate what you find to S3, and to the provisioning requirement F1.`,
        },
        {
          t: 'widget',
          name: 'vuln-device',
          props: { device: 'overflow-auth' },
          title: 'An input buffer beside the lock state',
          caption: `This is a simulated device. Work out which check is missing, and which variable the unlock decision depends on.`,
        },
      ],
    },
    {
      title: 'Review the reference design: image, timing and power',
      md: `The console isn't the only way in. Now look at the interfaces that aren't commands. There are three of them:

1. Inspect the delivered image as a reviewer would.
2. Treat response time as an output, and look at what it tells you.
3. Walk through \`try_unlock()\` in the reference design, and after every line ask "what if power is lost here?"`,
      blocks: [
        {
          t: 'widget',
          name: 'firmware-inspector',
          props: { image: 'lockbox' },
          title: 'The delivered image',
          caption: `This is a synthetic image bundled with the course. List everything in it that S3 says must not be recoverable.`,
        },
        {
          t: 'widget',
          name: 'timing-attack',
          props: { defence: 'none' },
          title: 'Response time of an early-exit comparison',
          caption: `The timing here is simulated. Record what the signal looks like, then turn on the constant-time defence and record what it looks like then.`,
        },
      ],
    },
    {
      title: 'Redesign',
      md: `Write the new design before you write any code. You now know what's wrong with the reference, so the design is where you decide what replaces each weak part. It must answer all of these:

- **Input**: the maximum line length, and what happens to a longer line. The answer is to discard up to the end of the line, respond with the single generic error, and change nothing.
- **Command table**: exactly four entries. The default, for anything else, is the generic error.
- **PIN storage**: the device must not store the PIN itself. Store a salted hash from a deliberately slow function, or a key derived from the PIN that is needed to unwrap the secret. Be honest about the limit of this: six digits give at most a million candidates, so the attempt limit and the protection of stored data carry the weight.
- **Secret storage**: encrypted with an AEAD, under a key that is not a constant shared by all devices. Say where that key comes from, and what the S3 assumption implies for it.
- **Attempt counter**: kept in flash. It's incremented and committed before the comparison, and reset only after success. If the write fails, the device refuses.
- **Responses**: one message for every failed unlock, and a constant-time comparison.
- **Lock state**: where it lives, and why malformed input can't reach it.

Then write the six-part security argument for S1 to S6.`,
    },
    {
      title: 'Implement the attempt limiter',
      md: `S2 comes down to the order of operations: what the device writes down, and when, relative to looking at the guess.

Fix the reference design's \`try_unlock()\` in the C lab. The test bench first plays an honest user, and then an adversary who removes power after every guess.`,
      blocks: [
        {
          t: 'widget',
          name: 'c-lab',
          title: 'C lab: charge the attempt before the comparison',
          props: {
            title: 'Attempt limiter',
            prompt: `\`nv_fails\` stands for a counter in flash: it survives the simulated loss of power. \`POWER_POINT()\` marks the instant at which the test bench may cut power (the function returns immediately, as if the device died there).

The reference \`try_unlock()\` compares first and counts afterwards. Run it and read the last output line: after ten wrong guesses, each followed by loss of power, the counter is still 0 and the device still accepts the PIN.

Rewrite \`try_unlock()\` so that S2 holds. Required output:

\`honest: 1 1 fails=0\`
\`after power cuts: 0 fails=3\`

Do not change \`main\` or \`ct_equal\`, and keep one \`POWER_POINT()\` call inside \`try_unlock()\`.`,
            starter: LIMITER_START,
            solution: LIMITER_SOL,
            tests: [
              {
                name: 'honest user unaffected; power cuts do not give free guesses',
                stdout: 'honest: 1 1 fails=0\nafter power cuts: 0 fails=3\n',
              },
            ],
            hints: [
              'Look at the starter and follow one wrong guess. At the moment `POWER_POINT()` is reached, what has been written to `nv_fails` so far?',
              'A guess has to be paid for before the device looks at it. Move the increment above the comparison, and check the limit before you do either.',
              'An honest user must not keep paying for old mistakes. Reset the counter, but only on the path where the comparison succeeded.',
            ],
            explain: `The counter is now committed before any information about the guess exists. So whenever power is lost, the guess has already been paid for, and no moment of power loss yields a free guess.

On real flash, the increment is a write. It must complete and be checked before the comparison starts, and if it fails, the device refuses.

Note the cost you accepted. An honest user who loses power during a correct attempt is charged one attempt. This program was also compiled and run with gcc on a host.`,
          },
          caption: `This runs in the app's C interpreter. \`nv_fails\` models persistent storage. It is not a real flash driver.`,
        },
      ],
    },
    {
      title: 'Implement the rest (host C, or your own ESP32)',
      md: `The limiter is one function. Now build the rest of the device around it.

Replace the device part of \`strongbox_ref.c\` with your design. That's the bounded line reader, the four-entry command table, the charge-first counter, and the uniform responses. Keep the counter in the \`nv\` array, which is the flash model that survives \`dev_reset()\`. Keep the function names too, so the harness still links.

Work until every harness line prints PASS under the sanitizer build. Then add the tests the harness doesn't contain yet:

- **T-S2-3**: add a test-bench control that makes the device "lose power" at a chosen point inside \`unlock\`, as \`POWER_POINT()\` does in the C lab. Then add a test that ten interrupted wrong guesses still exhaust the attempts.
- **T-S6-2**: add a loop that feeds 100 000 random lines of random length (0 to 200 bytes). After each line, it checks that the device is still locked and the attempt count hasn't changed.
- **T-S3-1**: split the file into \`strongbox.c\` (device) and \`test_strongbox.c\` (harness). Compile the device alone with \`gcc -c\`, and run \`strings strongbox.o\`. On the reference design this shows the PIN. On yours, neither the PIN nor the secret may appear. (Why split the file? The harness contains the PIN in its own test commands, so the device has to be searched separately.)

### If you have an ESP32 board

Put the same C files in an ESP-IDF project, read lines from the console UART, and keep the counter and the protected secret in non-volatile storage. Use the library's AEAD and hash functions (ESP-IDF ships mbedTLS). Don't write your own.

Whether stored data is protected against flash read-out on your board depends on flash encryption, which the security section describes. State in your S3 argument whether you enabled it.

Enabling flash encryption or secure boot burns eFuses and is irreversible. Do not do it on a board you need for other work.`,
    },
    {
      title: 'Run the tests and write the report',
      md: `Execute the test plan in the Testing section. For each requirement, record four things: the test ID, the input, the result you expected, and the result you observed.

Finish the report with three parts: the findings table for the reference design, the security arguments for your design, and a residual-risk list.`,
    },
  ],
  walkthrough: `## What the important lines do

These are the lines of the limiter and the line reader that carry the security. For each one, here's what it does and why it's written that way.

**\`if (nv_fails >= MAX_FAILS) return 0;\`** is the lock-out, and it's checked before anything else. It reads persistent state, so it gives the same answer after a reset.

**\`nv_fails++;\`** comes before the comparison. On a microcontroller this is a flash write, and there are two ways to do it. One is to erase and program. The other is to program one more bit of a field in which each attempt clears a bit.

The second way works because flash bits can be programmed from 1 to 0 without an erase. That makes a "one bit per attempt" counter cheap, and hard to move backwards. Whichever you choose, the function must not proceed until the write has completed and been read back.

**\`diff |= a[i] ^ b[i]\`** is in \`ct_equal\`. XOR gives zero only for equal bytes, and OR accumulates any difference. The loop runs for every byte regardless of content, so the number of instructions executed doesn't depend on the guess.

Check the compiler's output at your optimisation level. Constant-time behaviour is a property of the generated code, and the source alone doesn't guarantee it.

**\`nv_fails = 0;\`** runs only after success. This is the single path on which state becomes less restrictive, so it's the line a reviewer reads most carefully.

**The line reader** is the trust boundary. It counts bytes. On the byte that would exceed the buffer, it switches to a "discard until newline" state and reports the generic error, without writing that byte anywhere. The lock flag is not adjacent to anything input can index.`,
  testing: [
    `Run every test against the build you would deliver. The "You should see" column below describes the required behaviour of a correct design. Nothing here was measured on hardware by the authors.

The harness in step 2 automates T-F3, T-F4, T-S1-1, T-S1-2, T-S2-1, T-S2-2, T-S4-1, T-S4-2 (as a count of compared bytes), T-S5-1 and T-S6-1. The others are yours to add, as step 7 describes.

A test counts as evidence only if it **fails on the reference design**. If the insecure design also passes a negative test, that test can't tell the two designs apart, so it shows nothing.

| ID | Requirement | Test | You should see |
|---|---|---|---|
| T-F1 | F1 | Build with two different PIN/secret pairs | Each build accepts only its own PIN and returns its own secret |
| T-F4 | F4 | \`unlock\` correct, \`read\`, \`lock\`, \`read\` | Secret, then refusal |
| T-F5 | F5 | Time every command including a maximum-length line | Under 1 s |
| T-S1-1 | S1 | \`read\` while locked | Refusal; no secret bytes |
| T-S1-2 | S1 | \`read\` after reset following an unlock | Refusal |
| T-S2-1 | S2 | Three wrong PINs, then the correct PIN | Fourth attempt refused |
| T-S2-2 | S2 | Two wrong PINs, reset, two wrong PINs | Lock-out after the third in total |
| T-S2-3 | S2 | Wrong PIN with power removed during the attempt, ten times | Counter reaches the limit (C lab test; on hardware, cut power with a switch) |
| T-S3-1 | S3 | Search the update file for the PIN digits and the secret | Not found |
| T-S3-2 | S3 | Capture all console output across every command and error | PIN and secret never appear, except the secret after a correct unlock |
| T-S4-1 | S4 | Wrong PINs of length 5, 6 and 7; wrong in first digit; wrong in last digit | Byte-identical response |
| T-S4-2 | S4 | Host: compare \`dev_work\` for guesses wrong in the first and in the last digit. Hardware: time many attempts with the first wrong digit at each position (on a build with the limit disabled for this test only) | Equal work counts; no dependence of time on position |
| T-S5-1 | S5 | Every command name found in the reference design, plus random words | Generic error; no state change |
| T-S5-2 | S5 | String search of the image for diagnostic command names | Not found |
| T-S6-1 | S6 | Lines of maximum length, maximum + 1, and 10 000 bytes | Generic error; still locked; attempts unchanged |
| T-S6-2 | S6 | Host build under sanitizers fed long random input | No sanitizer report |`,
    {
      t: 'callout',
      kind: 'sim',
      md: `You can demonstrate tests T-S2-3 and T-S4-2 in the app, using the C lab and the timing simulation. They show that the *logic* is right.

They don't show that a particular chip's flash write completes before the comparison, or that a compiler kept the comparison constant-time. Those two need hardware and an inspection of the generated code.`,
    },
  ],
  troubleshooting: [
    {
      symptom: `The honest-user test fails after you add the limiter`,
      cause: `The counter is never reset on success, so earlier mistakes keep adding up.`,
      fix: `Reset the counter on the success path only, after the comparison has returned equal.`,
    },
    {
      symptom: `The device locks out after a single power-up`,
      cause: `Erased flash reads as all ones, and the code interprets that as a large count.`,
      fix: `Define the encoding of the counter explicitly (for example, bits cleared per attempt), and test the freshly provisioned state.`,
    },
    {
      symptom: `The PIN is still found in the image after you switch to a hash`,
      cause: `The build script writes the PIN into a generated header that is still compiled in, or it leaves the PIN in a debug string.`,
      fix: `Generate only the verifier in the secrets step. Then search the image for the PIN as an automated test.`,
    },
    {
      symptom: `Timing still varies with the guess`,
      cause: `A length check or a digit validation returns early, before the constant-time comparison gets to run.`,
      fix: `Normalise the input to a fixed-length buffer and always run the full comparison. Fold the result of the format check into the final result.`,
    },
  ],
  challenge: `Extend the design to hold **four** secrets, each with its own PIN. Two things must stay true. S2 must not get weaker: a wrong PIN for one slot must not grant extra guesses at another. And the holder of one PIN must not be able to learn whether another slot is in use.

Write the two new security requirements this implies, their negative tests, and the security arguments. No solution is given.`,
  rubric: [
    {
      criterion: 'Review of the reference design',
      points: 20,
      evidence: `Your findings table, with one row for each FAIL line of the reference harness, plus the image and power-loss findings. Every row names the interface, class, requirement, defence and the test ID that fails on the reference design.`,
    },
    {
      criterion: 'Redesign and security arguments',
      points: 25,
      evidence: `A design note that covers input handling, PIN and secret storage, the counter and the responses. With it, the six-part argument for S1 to S6, with your assumptions for S3 stated.`,
    },
    {
      criterion: 'Attempt limit holds across reset and power loss (S2)',
      points: 15,
      evidence: `The C lab passed. Harness output showing PASS for T-S2-1 and T-S2-2. The T-S2-3 test you added (ten interrupted guesses), printing PASS on your design and FAIL on the reference.`,
    },
    {
      criterion: 'No unauthenticated path to the secret (S1, S3, S5)',
      points: 15,
      evidence:
        'The harness PASS lines for T-S1-1, T-S1-2 and T-S5-1. Also the `strings` output of your device object file, with no PIN, secret or diagnostic command name anywhere in it.',
    },
    {
      criterion: 'Robust, uninformative input handling (S4, S6)',
      points: 15,
      evidence: `The harness PASS lines for T-S4-1, T-S4-2 and T-S6-1. Also the log of your 100 000-line random run under -fsanitize=address,undefined, ending without a sanitizer report.`,
    },
    {
      criterion: 'Functional requirements still met',
      points: 10,
      evidence:
        'T-F3 and T-F4 print PASS in the same harness run as the security tests, and the final line of that run reads `0 check(s) failed`.',
    },
  ],
  quiz: [
    {
      q: 'Why must the attempt counter be written before the PIN is compared?',
      kind: 'security',
      choices: [
        {
          t: 'A flash write completes faster when no comparison has been started yet.',
          why: `How fast a flash write completes doesn't depend on what the code does next. The order matters for a different reason.`,
        },
        {
          t: 'So that no moment of power loss or reset leaves a guess evaluated but not counted.',
          ok: true,
          why: `Once the result of the comparison exists, an adversary who controls power can stop anything after it from happening, including the count. If you charge the attempt first, that window is gone.`,
        },
        {
          t: 'So that an honest user who mistypes still gets one extra attempt afterwards.',
          why: `It does the opposite. An honest user can lose an attempt to an unlucky power cut. That's a cost the design accepts.`,
        },
      ],
    },
    {
      q: 'The design stores a salted hash of a 6-digit PIN. What should the security argument for S3 say?',
      kind: 'concept',
      choices: [
        {
          t: 'The PIN cannot be recovered, because a hash is one-way and cannot be inverted.',
          why: `One-way means there's no shortcut from the hash back to the input. It doesn't stop someone trying every possible input, and here there are only a million of them.`,
        },
        {
          t: 'The hash only slows an offline search; the attempt limit carries the weight.',
          ok: true,
          why: `This says what the mechanism achieves and what it depends on. That's what a reviewer needs from a security argument.`,
        },
        {
          t: 'The salt makes the PIN unguessable, because each device hashes a different value.',
          why: `A salt prevents precomputed tables and makes equal PINs hash differently. But it's stored beside the hash, so anyone searching can read it, and it doesn't enlarge the search.`,
        },
      ],
    },
    {
      q: 'Which test verifies S5?',
      kind: 'security',
      choices: [
        {
          t: 'The four specified commands each give the response the specification states.',
          why: `That checks that the device does what it should, which is a functional test. S5 is about everything else being absent.`,
        },
        {
          t: 'Unspecified commands are refused, and the image contains no diagnostic command strings.',
          ok: true,
          why: `It looks for functions outside the specification in two places: in how the device behaves, and in the artefact you deliver.`,
        },
        {
          t: 'A search of the source code finds no function with the name dump or debug.',
          why: `The source isn't what gets delivered. And a function can be renamed while still being reachable, so a name search proves little.`,
        },
      ],
    },
    {
      q: 'A 20-byte line arrives for a 16-byte input buffer. What is the fail-closed handling?',
      kind: 'code',
      choices: [
        {
          t: 'Store the first 16 bytes and process them as the command; ignore the rest.',
          why: `Truncating turns one input into a different command, one the attacker has influence over. The bytes left behind then become the start of the next line.`,
        },
        {
          t: 'Discard the whole line up to the newline, send the generic error, change no state.',
          ok: true,
          why: `Over-long input isn't a valid command. So nothing derived from it gets executed, and nothing gets written beyond the buffer.`,
        },
        {
          t: 'Enlarge the buffer to 32 bytes so that a 20-byte line fits.',
          why: `Whatever fixed size you pick, there's an input longer than it. What's missing is the comparison between the input length and the buffer size.`,
        },
      ],
    },
    {
      q: 'What does the C lab test with simulated power cuts *not* demonstrate?',
      kind: 'concept',
      choices: [
        {
          t: 'That the order of the operations in the decision logic is correct.',
          why: `That's exactly what the simulation does show. The question asks for what it leaves out.`,
        },
        {
          t: 'That a real chip completes the counter write before comparing.',
          ok: true,
          why: `A simulated variable is updated instantly. Real flash programming takes time and can be interrupted part-way, and only a test on hardware can show how your device handles that.`,
        },
        {
          t: 'That an honest user who mistypes twice is not locked out of the device.',
          why: `The first output line of the test covers the honest sequence, so the test does demonstrate this.`,
        },
      ],
    },
  ],
};

const gatekeeper: Lab = {
  id: 'ectf-sc-gatekeeper',
  title: 'Scenario 2: Gatekeeper, a credential and a reader',
  kind: 'Scenario',
  minutes: 300,
  summary: `Now there are two devices: a credential that asks, and a reader that decides. You'll design the authentication, authorisation and freshness that have to hold between them.`,
  skills: ['ectf-sc-review-reference', 'ectf-sc-mutual-auth', 'ectf-sc-evidence'],
  requires: ['protocols', 'firmware-eng', 'security'],
  objectives: [
    `Review a two-device protocol, looking for replay, redirection, reflection and fields that nobody authenticates.`,
    `Design a challenge-response or counter-based protocol, and justify which one you chose.`,
    `Bind identity, permission and freshness into the authenticated data.`,
    `Provision a key per credential, so that one lost credential exposes only itself.`,
  ],
  hardware: [
    'None required: the protocol can be designed, simulated and tested in the app and in host C.',
    'Optional: two ESP32 development boards you own, three jumper wires (TX, RX, GND) and two USB cables.',
  ],
  software: [
    'This app: the `replay-attack`, `vuln-device`, `crypto-lab` and `threat-model` tools.',
    'Optional: gcc on a PC; a library providing HMAC-SHA-256 (for example the OpenSSL development package on a PC, mbedTLS in ESP-IDF).',
  ],
  requirements: {
    functional: [
      'F1. A deployment consists of readers and credentials. Each has a 32-bit ID assigned at build time.',
      'F2. Each credential is built with a permission set: the list of reader IDs it may open (at most 8).',
      "F3. When the credential's button is pressed while it is connected to a reader, the reader grants or denies within 1 second and indicates the result.",
      'F4. A reader supports at least 16 credentials without being rebuilt when a new credential is issued.',
      'F5. Reader and credential communicate over a 3-wire UART link at 115200 baud.',
      'F6. A message that is not completed within 500 ms of its first byte is discarded by the receiver, which returns to idle.',
      'F7. The reader reports only grant or deny. The credential is told nothing about why a request was denied.',
    ],
    security: [
      'S1. A reader grants only to a credential provisioned for the same deployment.',
      'S2. A recorded exchange cannot cause a grant at a later time.',
      "S3. A reader grants only if the credential's permission set, as issued at provisioning, includes that reader. The holder of a credential cannot extend its permissions.",
      'S4. Extracting all secrets from one credential does not allow impersonating any other credential.',
      "S5. An exchange with reader A cannot be used to obtain a grant from reader B, and a device's own messages cannot be returned to it to obtain a grant.",
      'S6. On malformed messages, timeouts or any verification failure the reader denies and keeps no partial state.',
    ],
  },
  background: [
    SCENARIO_NOTE,
    `## The system

A credential (a fob or card) asks a reader to open. The reader decides.

The adversary has three capabilities. They can record and inject everything on the link. They own a genuine credential for a *different* reader in the same deployment. And they can open one credential and read its flash.

There's one thing they can't do: read a reader's flash. State this as an assumption in your design. The challenge at the end removes it.

${METHOD}`,
    `## Interface specification

The functional specification fixes what the two devices must do. It doesn't fix the bytes on the wire: **the message format is yours to design**, and writing it down precisely is step 5.

What is fixed is the boundary the tests use. That's so one harness can exercise both the reference design and yours.

| Function in the host build | Contract |
|---|---|
| \`provision_reader(r, deployment, id)\`, \`provision_cred(c, deployment, id, readers, n)\` | Stand for the secrets step and the per-device builds: afterwards the structure holds exactly what that device's flash would hold. Two different \`deployment\` numbers stand for two runs of the secrets step. |
| \`cred_press(c)\` | The button was pressed (F3). |
| \`cred_tx(c, out, cap)\`, \`reader_tx(r, out, cap)\` | Return the bytes this device wants to send now (0 if none) and empty its queue. |
| \`cred_rx(c, p, n)\`, \`reader_rx(r, p, n, now_ms)\` | Bytes arrived. They may arrive in pieces of any size. \`now_ms\` is the reader's clock, for F3 and F6. |
| \`reader_take_decision(r)\` | \`GRANT\`, \`DENY\`, or \`NONE\` if nothing was decided since the last call. Only an explicit \`GRANT\` opens. |

The harness function \`exchange()\` carries bytes back and forth until both sides are quiet. Because it doesn't count messages, it works for a one-message protocol and for a three-message one. It can also record what the credential sent, exactly as an observer of the link would.

**Reference wire format** (to be replaced). The reference uses one 48-byte \`OPEN\` message from credential to reader, laid out as \`code(16) || perm[8]\`. Here \`code\` is a constant, and each \`perm\` entry is a 32-bit little-endian reader ID (unused entries are 0). The reader grants if the code matches and its own ID appears in \`perm\`.`,
    `## The insecure reference design

As in scenario 1, each row maps something the reference design does to the requirement it breaks. Each row becomes a finding.

| Aspect of the reference design | Requirement it falls short of | Why, at design level |
|---|---|---|
| On button press the credential sends a fixed 16-byte "open" code | S2 | The message is identical every time; a recording is as good as the credential. |
| The same code is compiled into every credential and reader | S1, S4 | One opened device yields the secret of all devices. |
| The credential sends its permission list as a plain field and the reader uses it | S3 | The requester states its own rights. |
| No reader ID or credential ID in the message | S5 | Nothing ties a message to one pair of devices. |
| The reader collects bytes until 48 have arrived, with no timeout | S6 | A partial message leaves the reader waiting with half-filled state; the next bytes complete it. |
| The reader compares the code with \`memcmp\` | S1 (supporting) | Early-exit comparison leaks the position of the first mismatch through timing. |`,
    `## Design notes

These notes point you towards one workable design. They leave the decisions to you.

### Who holds what

Two requirements pull against each other here. S4 means each credential needs its own key. F4 means the reader can't store a key per credential at build time, because new credentials get issued after the reader is built.

A standard way to resolve this is to derive the keys. Each reader holds one reader key. For every reader a credential may open, the provisioning tool derives \`k = KDF(reader_key, "cred" || credential_id)\` and stores those derived keys in the credential. When a message arrives, the reader recomputes \`k\` from the credential ID in the message.

Look at what this does for S3. A credential holds keys only for the readers it's permitted to open, so its permission set is a consequence of the keys it has. There is no permission field to alter.

### What a reader loses when it's opened

In this design, a reader key lets its holder derive every credential's key *for that reader*. That's why you record the assumption about reader flash. It's also why you use per-reader keys and not one deployment key: they limit the damage to one door.

### Freshness

The reader has a round trip available, and it may or may not have a good random number generator. Decide between a reader-chosen nonce and a counter, and write the decision down against S2.`,
  ],
  diagram: [
    {
      t: 'ascii',
      caption: `A challenge-response exchange that binds both identities, the direction and the nonce. This is one possible design, and there are others.`,
      text: `  CREDENTIAL (id C, holds k = KDF(reader_key_R, "cred" || C))        READER (id R, holds reader_key_R)

      ── HELLO  { C } ──────────────────────────────────────────────▶
                                                              nonce N ← hardware RNG (16 bytes)
                                                              start 500 ms timer, remember (C, N)
      ◀───────────────────────────────────────── CHALLENGE { R, N } ──
  check R is a reader I hold a key for
  tag = HMAC(k, "open" || C || R || N)
      ── RESPONSE { tag } ──────────────────────────────────────────▶
                                                              k' = KDF(reader_key_R, "cred" || C)
                                                              constant-time compare tag with
                                                                HMAC(k', "open" || C || R || N)
                                                              forget N whatever the outcome
      ◀──────────────────────────────────────── GRANT or DENY ───────`,
    },
    {
      t: 'ascii',
      caption: `Optional wiring between two ESP32 boards you own. Both are 3.3 V devices. Choose UART pins that are free on your boards and aren't strapping pins. Check your board's pinout before you connect anything.`,
      text: `Credential board            Reader board
  UART TX  ───────────────▶  UART RX
  UART RX  ◀───────────────  UART TX
  GND      ────────────────  GND        (common ground is required)
  each board powered from its own USB cable; do not connect the 3V3 pins together`,
    },
  ],
  steps: [
    {
      title: 'Requirements, assumptions and threat model',
      md: `Put F1 to F5 and S1 to S6 in a table, with a verification method for each. Then record the adversary's capabilities from the background section as assumptions.

Next, fill in a threat model. It needs two lists:

- **Assets**: the reader key, the credential keys, and the grant decision.
- **Entry points**: the UART link in both directions, the button, and each device's flash.`,
      blocks: [
        {
          t: 'widget',
          name: 'threat-model',
          props: { template: 'smart-lock' },
          title: 'Threat model worksheet',
          caption: `Start from the smart-lock template and adapt it to the credential and the reader. When you're done, export it to your notebook.`,
        },
      ],
    },
    refStep(
      'gatekeeper_ref',
      GATEKEEPER_REF,
      GATEKEEPER_REF_OUT,
      `The reference credential and reader together are 50 lines of C.

Two tests are marked *format-specific*. They reach into the reference message layout or the credential structure, so you rewrite them for your own format. All the other tests are black-box, and they must not change.`,
    ),
    {
      title: 'Review the reference design',
      md: `Draw the reference design's message sequence. It won't take long, because it's one message.

For that message, answer the four protocol questions from the review lesson. Can it be **replayed**, **redirected** to another reader, **reflected**, or **re-typed**?

Then walk the catalogue for authentication, access control and memory safety. Use the simulations to see the first of these concretely, and then write the findings.`,
      blocks: [
        {
          t: 'widget',
          name: 'replay-attack',
          props: { defence: 'none' },
          title: 'A fixed message between two devices',
          caption: `This is a simulated link. Watch why a constant message fails S2, then record the finding.`,
        },
        {
          t: 'widget',
          name: 'vuln-device',
          props: { device: 'replay-fob' },
          title: 'A simulated reader with the reference behaviour',
          caption: `This simulation is vulnerable on purpose. Identify the weakness class and the requirement it breaks, and note the negative test that would have caught it.`,
        },
      ],
    },
    {
      title: 'Choose the freshness mechanism',
      md: `The reference fails S2 because its message never changes. There are two standard ways to make each exchange different, a nonce or a counter, and each one brings a question you have to answer.

Compare both defences in the simulation, and then decide.

- If you choose a **nonce**, your design must say where its randomness comes from, and what the reader does if the generator reports a failure.
- If you choose a **counter**, your design must say where each side stores it, and how a credential that has been used with another reader stays in step.`,
      blocks: [
        {
          t: 'widget',
          name: 'replay-attack',
          props: { defence: 'nonce' },
          title: 'Counter and nonce defences',
          caption: `Switch between the counter defence and the nonce defence, and repeat the capture-and-resend test against each one.`,
        },
        {
          t: 'widget',
          name: 'vuln-device',
          props: { device: 'weak-prng' },
          title: 'What a predictable nonce does to challenge–response',
          caption: `This is a simulated device with a weak generator. If you choose nonces, this is the residual risk you have to state. The class is a cryptographic implementation flaw, and the defence is a hardware or cryptographic generator with a health check.`,
        },
      ],
    },
    {
      title: 'Specify the protocol and the provisioning',
      md: `Write a specification complete enough that a teammate could implement from it without asking you anything. It needs these five parts:

- **Message formats**: every field with its size, a type byte, and a total length that is fixed per type. No optional fields.
- **Authenticated data**: exactly which bytes go into the MAC and in which order, with a constant label for each message type and direction.
- **Reader state machine**: idle → challenged (holding C, N and a deadline) → idle. Every exit from "challenged" erases N.
- **Provisioning**: three lists. What the secrets step generates (one random key per reader, from the OS cryptographic source). What each credential build receives (its ID, and one derived key per permitted reader). What each reader build receives.
- **Revocation**: how a reader learns that a credential ID is no longer valid. F4 needs this in practice.

Use the HMAC tab below to watch the tag change when any bound field changes.`,
      blocks: [
        {
          t: 'widget',
          name: 'crypto-lab',
          props: { tab: 'hmac' },
          title: 'HMAC over bound fields',
          caption: `This is real WebCrypto HMAC. Change one character of the message (an ID, or the nonce) and compare the tags.`,
        },
      ],
    },
    {
      title: 'Implement the reader logic',
      md: `Replace the device part of \`gatekeeper_ref.c\` with your design. Keep the function names and contracts from the interface specification.

The reader is a state machine driven by \`reader_rx()\`, and it must cope with bytes arriving one at a time.

Reach the MAC and the random number generator through two function pointers. That buys you two things. The host build can link a library HMAC-SHA-256 (on a PC, OpenSSL's \`HMAC()\` with \`-lcrypto\`). And your tests can substitute a generator that returns nonces you chose, or one that reports failure. Do not write your own hash.

Work until the harness prints PASS on every line under the sanitizer build. Then add these tests:

- **T-S1-2**: flip each bit of a recorded response in turn.
- **T-S2-2**: deliver the response after the deadline.
- **T-S5-2**: send the reader's own bytes back to it.
- **T-S6-2**: feed 100 000 random byte strings. The reader must end idle and never grant.
- **T-S6-3**: make the generator fail.

### On two ESP32 boards of your own

Wrap the same files with UART read and write. Use the hardware random number generator through the SDK's API, and mbedTLS for HMAC.

Keep the UART receive path bounded. That means a fixed-size buffer, an inter-byte timeout, and a reset to idle on any length or type error.

The listing below shows the shape of the reader's decision when a RESPONSE arrives.`,
      code: `/* Reader, on receiving RESPONSE while in state CHALLENGED. Shape only. */
decision = DENY;
if (now > st.deadline)                  goto done;      /* too late */
if (len != RESPONSE_LEN)                goto done;      /* exact length */
derive_key(reader_key, st.cred_id, k);                  /* per-credential key */
build_mac_input(buf, "open", st.cred_id, MY_ID, st.nonce);
hmac(k, buf, sizeof buf, expect);
if (!ct_equal(expect, msg->tag, TAG_LEN)) goto done;
if (is_revoked(st.cred_id))             goto done;
decision = GRANT;
done:
wipe(k, sizeof k); wipe(&st, sizeof st);                /* nonce is single-use */
st.state = IDLE;`,
      lang: 'c',
      status: 'pseudo',
    },
    {
      title: 'Test and report',
      md: `Run the tests in the Testing section against the host build, and against the boards if you have them.

Then write three things: the findings for the reference design, the security argument for each of S1 to S6, and the residual risks.

The residual risks to cover are random number quality, reader extraction, and live relay of an exchange. On that last one, no challenge-response protocol prevents a relay without distance bounding, and your report should say so.`,
    },
  ],
  walkthrough: `## What the important lines do

This walks through the reader listing in step 6, top to bottom, and says what each line contributes.

**\`decision = DENY\` comes first.** Every early exit then denies without any extra code. There is exactly one assignment of GRANT, and it comes after the last check.

**The deadline check** bounds how long a nonce is valid. Without it, a response computed much later would still be accepted, and a reader that never times out can be left holding state.

**Exact length.** RESPONSE has one legal size. Any other size is refused before a single byte of it is interpreted, which removes the parser as a source of memory errors.

**\`derive_key\`** recomputes the per-credential key from the ID the credential claims. What if a credential lies about its ID? Then it's asking the reader to verify with a key it doesn't hold, so the lie fails at the MAC comparison.

**\`build_mac_input\`** concatenates a constant label, both IDs and the nonce in a fixed layout. Each piece does a job:

- The label separates this message from any other MAC computed in the system.
- The reader ID stops the response being used at another reader.
- The direction is implied by the label, so a reader's own output can't be returned to it as a response.

**\`ct_equal\`** compares the full tag without an early exit.

**\`wipe(&st, …)\`** runs on every path. The nonce is used once whatever the outcome, and that's what makes a second presentation of the same response fail.`,
  testing: [
    `The harness in step 2 automates T-F3, T-S1-1, T-S2-1, T-S3-1, T-S3-2, T-S4-2, T-S5-1 and T-S6-1. Add the rest as you build.

Each negative test must fail on something insecure: either the reference design, or a deliberately broken copy of your own (for example, one with the nonce held constant). Otherwise it proves nothing.

| ID | Requirement | Test | You should see |
|---|---|---|---|
| T-F3 | F3 | Valid credential, permitted reader | Grant within 1 s |
| T-F4 | F4 | Issue a new credential after the reader was built | Grant without rebuilding the reader |
| T-S1-1 | S1 | Credential built from a different deployment's secrets | Deny |
| T-S1-2 | S1 | Response with one bit flipped (try several positions) | Deny |
| T-S2-1 | S2 | Present the same valid RESPONSE twice | Second: deny |
| T-S2-2 | S2 | Valid RESPONSE delivered after the deadline | Deny |
| T-S2-3 | S2 | Recorded HELLO/RESPONSE pair replayed against a new challenge | Deny |
| T-S3-1 | S3 | Genuine credential not permitted for this reader | Deny |
| T-S3-2 | S3 | Any message field altered to claim extra permission | Deny (or: there is no such field) |
| T-S4-1 | S4 | Credential 1's keys used with credential 2's ID | Deny |
| T-S4-2 | S4 | Compare the key bytes of two built credentials | No key in common |
| T-S5-1 | S5 | Response computed for reader A's challenge presented to reader B with the same nonce forced in a test build | Deny |
| T-S5-2 | S5 | Reader's own CHALLENGE bytes sent back as a RESPONSE | Deny |
| T-S6-1 | S6 | Truncated message, then a complete valid exchange | First ignored after timeout; second handled normally |
| T-S6-2 | S6 | Over-long and random messages under sanitizers | Deny; no sanitizer report; state idle |
| T-S6-3 | S6 | Random generator forced to report failure (test hook) | Reader denies and does not issue a challenge |

A note on T-S5-1. It needs a test build in which the nonce can be forced, because two readers won't otherwise choose the same one. Keep that hook out of the delivered build, and show by image inspection that it's absent.`,
  ],
  troubleshooting: [
    {
      symptom: `A genuine credential is denied every time`,
      cause: `The two sides build the MAC input differently. Look at the field order, the byte order of integers, and the label.`,
      fix: `In a debug build, print the MAC input as hex on both sides and compare byte for byte. Then define the byte order in the specification so it can't drift again.`,
    },
    {
      symptom: `Every second attempt fails`,
      cause: `After a completed exchange, the reader doesn't return to idle, or it doesn't erase its state.`,
      fix: `Reset the state machine on every exit path, and that includes the grant path.`,
    },
    {
      symptom: `Garbage characters on the link between two boards`,
      cause: `One of three wiring or setup faults: no common ground, TX and RX not crossed, or different baud rates.`,
      fix: `Connect the grounds. Wire TX of each board to RX of the other. Then confirm with a logic analyser that both are 115200 8N1.`,
    },
    {
      symptom: `The reader hangs after a partial message`,
      cause: `The receive loop waits for a fixed byte count and has no timeout, so it waits forever for bytes that never come.`,
      fix: `Add an inter-byte timeout that discards the partial message and returns to idle.`,
    },
  ],
  challenge: `Remove the assumption that reader flash can't be read. Redesign so that extracting **one reader** does not allow making credentials for it.

Here's a hint at the direction, and it stops short of the solution: the reader would have to verify without holding anything that can create a valid response.

State what this costs on a small microcontroller, and how you would measure whether F3's one-second limit still holds on your hardware.`,
  rubric: [
    {
      criterion: 'Review of the reference design',
      points: 20,
      evidence: `One finding for each FAIL line of the reference harness (shared secret, replay, self-asserted permissions, no identity binding, receive without timeout), plus one for the early-exit comparison. Each finding names the test ID that fails on the reference design.`,
    },
    {
      criterion: 'Protocol specification',
      points: 20,
      evidence: `Four things. A table for each message that gives every field, its size and its byte order. The exact byte string that enters the MAC. A state table for the reader that shows every exit to idle. And the list of what each device image contains.`,
    },
    {
      criterion: 'Freshness decision justified and verified (S2)',
      points: 15,
      evidence: `A decision note that names the mechanism you chose and how it behaves on failure. Harness PASS for T-S2-1, and for the T-S2-2 and T-S2-3 tests you added.`,
    },
    {
      criterion: 'Per-credential keys and permissions (S3, S4)',
      points: 15,
      evidence: `A hex dump of the secret material of two provisioned credentials, with no bytes in common (T-S4-2 PASS). Also PASS for T-S3-1, T-S3-2 and T-S4-1.`,
    },
    {
      criterion: 'Identity binding and fail-closed reader (S1, S5, S6)',
      points: 20,
      evidence: `Harness PASS for T-S1-1, T-S5-1 and T-S6-1, and for the T-S1-2, T-S5-2, T-S6-2 and T-S6-3 tests you added. Also your random-input run under sanitizers, ending without a report and without a grant.`,
    },
    {
      criterion: 'Security arguments with residual risk',
      points: 10,
      evidence: `A six-part argument for each requirement. Relay and random-number quality are addressed honestly, including what your design doesn't prevent.`,
    },
  ],
  quiz: [
    {
      q: 'Why does deriving credential keys from a per-reader key satisfy S3 without a permission field?',
      kind: 'arch',
      choices: [
        {
          t: 'Because the reader looks up the permission list of each credential in its own flash.',
          why: `In this design the reader stores no list of credentials. It couldn't keep one up to date anyway, because F4 rules out rebuilding the reader for each new credential.`,
        },
        {
          t: 'Because a credential holds keys only for the readers it was issued for.',
          ok: true,
          why: `Permission is expressed as holding a key. There's nothing the holder can edit to gain a key they weren't issued.`,
        },
        {
          t: 'Because the credential ID encodes the readers that the credential may open.',
          why: `An ID is a public value, and anyone can claim one. So an ID can't carry authority by itself.`,
        },
      ],
    },
    {
      q: 'The reader ID is omitted from the MAC input. Which requirement loses its explicit protection?',
      kind: 'security',
      choices: [
        {
          t: 'S2: without the reader ID the nonce no longer makes a response single-use.',
          why: `The nonce still prevents reuse over time at the same reader, so that part is unaffected. Think about what a second reader changes.`,
        },
        {
          t: 'S5: a response is no longer tied to the reader that challenged.',
          ok: true,
          why: `Without the reader ID, the only thing tying a tag to one reader is that every reader has an unrelated key. Binding the reader ID keeps S5 true even if key separation is ever wrong. It also means a reviewer can check the argument from the message format alone.`,
        },
        {
          t: 'F3: the reader takes longer to verify a response that names no reader.',
          why: `Taking one field out of the MAC input has no measurable effect on how long verification takes.`,
        },
      ],
    },
    {
      q: "The reader's random number generator returns an error. What should the reader do?",
      kind: 'security',
      choices: [
        {
          t: 'Use the previous nonce again.',
          why: `If the nonce repeats, the response that answered it last time is valid again. That is a replay.`,
        },
        {
          t: 'Use a counter of milliseconds since start-up as the nonce.',
          why: `Time since start-up is predictable, and it repeats after every reset. An adversary can gather responses to those values in advance.`,
        },
        {
          t: 'Deny and issue no challenge.',
          ok: true,
          why: `Without unpredictable nonces, the reader can't meet the freshness requirement. So the fail-closed action is to refuse.`,
        },
      ],
    },
    {
      q: 'Which attack does a correct challenge–response protocol *not* prevent?',
      kind: 'concept',
      choices: [
        {
          t: 'Replaying, the next day, an exchange that was recorded at the same reader.',
          why: `The next day's challenge carries a new nonce, so the old response doesn't verify. The protocol does prevent this one.`,
        },
        {
          t: 'Relaying a live exchange between a distant genuine credential and the reader.',
          ok: true,
          why: `A relay forwards fresh, genuine messages in real time, so every check passes. Preventing it needs a different mechanism, such as tight timing bounds. The honest thing to do is list it as residual risk.`,
        },
        {
          t: 'Altering a single bit of the response while it is in transit to the reader.',
          why: `Any change to the response changes the result of the tag comparison, so the protocol catches this.`,
        },
      ],
    },
    {
      q: 'Why does the reader erase the nonce even after a failed verification?',
      kind: 'code',
      choices: [
        {
          t: 'To free RAM, because a reader holds one nonce for every credential it has seen.',
          why: `Sixteen bytes aren't a memory concern. The reason has to do with how many tries one nonce allows.`,
        },
        {
          t: 'So that one challenge allows exactly one response attempt.',
          ok: true,
          why: `If the nonce survived a failure, an adversary could keep submitting candidate responses to a single challenge.`,
        },
        {
          t: 'Because the HMAC function must not be called twice with the same message.',
          why: `HMAC is a pure function of its key and message. It places no requirement on what state the caller keeps.`,
        },
      ],
    },
  ],
};

export default [storage, gatekeeper];
export { FRAMING };
