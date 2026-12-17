import { C, code, PAPER } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const GATE_BAD = C`
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MAX_PAYLOAD 32u

typedef struct {
    uint8_t type;
    uint8_t len;
    uint8_t payload[MAX_PAYLOAD];
} msg_t;

/* Frame layout: [type][len][payload: len bytes] */
int parse_frame(const uint8_t *frame, size_t frame_len, msg_t *out)
{
    if (frame_len < 2u) {
        return -1;
    }
    out->type = frame[0];
    out->len  = frame[1];
    if (out->len > MAX_PAYLOAD) {
        return -1;
    }
    memcpy(out->payload, &frame[2], out->len);   /* trusts len, never looks at frame_len */
    return 0;
}

/* Big-endian 32-bit tag from the first four payload bytes. */
int32_t msg_tag(const msg_t *m)
{
    int32_t tag = 0;
    for (int i = 0; i < sizeof(tag); i++) {
        tag |= m->payload[i] << (24 - 8 * i);
    }
    return tag;
}

int main(void)
{
    /* A 6-byte frame whose length field claims 32 payload bytes. */
    const uint8_t wire[6] = { 0x01, 32, 0x80, 0x11, 0x22, 0x33 };
    uint8_t *frame = malloc(sizeof wire);     /* exact-size heap copy, as a receive buffer would be */
    msg_t m;

    if (frame == NULL) {
        return 1;
    }
    memcpy(frame, wire, sizeof wire);
    memset(&m, 0, sizeof m);

    int rc = parse_frame(frame, sizeof wire, &m);
    printf("parse_frame returned %d (expected -1: frame is shorter than its length field)\n", rc);
    if (rc == 0) {
        printf("tag = 0x%08lx\n", (unsigned long)(uint32_t)msg_tag(&m));
    }
    free(frame);
    return (rc == -1) ? 0 : 1;
}
`;

const GATE_FIXED = C`
#include <assert.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MAX_PAYLOAD 32u

typedef struct {
    uint8_t type;
    uint8_t len;
    uint8_t payload[MAX_PAYLOAD];
} msg_t;

/* Frame layout: [type][len][payload: len bytes] */
int parse_frame(const uint8_t *frame, size_t frame_len, msg_t *out)
{
    size_t len;

    if (frame == NULL || out == NULL || frame_len < 2u) {
        return -1;
    }
    len = frame[1];
    if (len > MAX_PAYLOAD || len > frame_len - 2u) {   /* frame_len >= 2 here, so no wrap */
        return -1;
    }
    out->type = frame[0];
    out->len  = (uint8_t)len;
    memcpy(out->payload, &frame[2], len);
    return 0;
}

/* Big-endian 32-bit tag from the first four payload bytes. */
int msg_tag(const msg_t *m, uint32_t *tag)
{
    uint32_t t = 0u;

    if (m->len < sizeof t) {
        return -1;
    }
    for (size_t i = 0; i < sizeof t; i++) {
        t |= (uint32_t)m->payload[i] << (24u - 8u * (unsigned)i);
    }
    *tag = t;
    return 0;
}

static int parse_copy(const uint8_t *bytes, size_t n, msg_t *m)
{
    uint8_t *frame = malloc(n ? n : 1u);      /* exact-size heap copy: ASan guards its end */
    int rc;

    assert(frame != NULL);
    memcpy(frame, bytes, n);
    rc = parse_frame(frame, n, m);
    free(frame);
    return rc;
}

int main(void)
{
    const uint8_t lying[6]  = { 0x01, 32, 0x80, 0x11, 0x22, 0x33 };   /* claims 32, carries 4 */
    const uint8_t exact[6]  = { 0x01, 4,  0x80, 0x11, 0x22, 0x33 };
    const uint8_t toobig[3] = { 0x01, 33, 0x00 };                     /* len above MAX_PAYLOAD */
    const uint8_t empty[2]  = { 0x02, 0 };
    uint8_t full[2 + MAX_PAYLOAD] = { 0x03, MAX_PAYLOAD };
    msg_t m;
    uint32_t tag = 0u;

    assert(parse_copy(lying, sizeof lying, &m) == -1);
    assert(parse_copy(toobig, sizeof toobig, &m) == -1);
    assert(parse_copy(exact, 1u, &m) == -1);                          /* shorter than the header */
    assert(parse_copy(exact, 5u, &m) == -1);                          /* one byte short */

    assert(parse_copy(exact, sizeof exact, &m) == 0);
    assert(m.type == 0x01 && m.len == 4u);
    assert(msg_tag(&m, &tag) == 0 && tag == 0x80112233u);             /* top bit set: no signed shift */

    assert(parse_copy(empty, sizeof empty, &m) == 0 && m.len == 0u);
    assert(msg_tag(&m, &tag) == -1);                                  /* too short for a tag */
    assert(parse_copy(full, sizeof full, &m) == 0 && m.len == MAX_PAYLOAD);

    puts("all parse_frame tests passed");
    return 0;
}
`;

const GATE_FLAGS = C`
# 1. The everyday build. One warning scrolls past; the program runs.
gcc -Wall -Wextra -std=c11 -O1 gate_bad.c -o bad && ./bad

# 2. Gate: warnings are errors. The build stops; nothing is produced.
gcc -Wall -Wextra -Werror -std=c11 -O1 gate_bad.c -o bad

# 3. Gate: the host test runs under AddressSanitizer.
gcc -Wall -Wextra -std=c11 -O1 -g -fsanitize=address -fno-omit-frame-pointer gate_bad.c -o bad_asan && ./bad_asan

# 4. Gate: the host test runs under UndefinedBehaviorSanitizer.
gcc -Wall -Wextra -std=c11 -O1 -g -fsanitize=undefined gate_bad.c -o bad_ubsan && ./bad_ubsan

# What CI should run for host tests: everything on, and any report fails the job.
gcc -Wall -Wextra -Werror -Wconversion -std=c11 -O1 -g \
    -fsanitize=address,undefined -fno-sanitize-recover=all gate_fixed.c -o fixed_san && ./fixed_san
`;

const SIGN_POLICY = C`
sign_request(artefact_digest, requested_version, requester):

    record = test_records.lookup(artefact_digest)        # keyed by the SHA-256 of the binary
    if record is missing or record.result != PASS:
        refuse("no passing test record for exactly these bytes")

    if record.source_commit is not on a protected release branch:
        refuse("built from unreviewed source")

    if requested_version <= highest_version_already_signed:
        refuse("version must increase")                  # supports anti-rollback on the device

    approvals = collect_approvals(artefact_digest)       # each approver sees digest, version, commit
    if count(distinct approvers in release_group, excluding requester) < 2:
        refuse("two approvals required")

    signature = hsm.sign(production_key_handle, artefact_digest)   # the key never leaves the HSM
    audit_log.append(artefact_digest, requested_version, requester, approvals, time)
    return signature
`;

export default {
  id: 'def-d-release-integrity',
  title: 'Secure coding gates, code signing and release integrity',
  minutes: 60,
  summary:
    "A valid signature only tells you that the key holder signed these bytes. That makes the path from commit to signed image an attack surface, and you'll see why each stage of it needs a gate that can refuse.",
  skills: ['def-d-coding-gates', 'def-d-signing-process', 'def-d-pipeline-review'],
  blocks: [
    `## Why the pipeline that signs firmware needs protecting

Secure boot makes a device run only images that carry a valid signature. So what does a valid signature tell the device? It verifies *who* approved the bytes. It carries no judgement about *what* the bytes do.

That has a consequence. Secure boot moves the whole security question upstream, into whatever decides what gets signed. That thing is the **firmware pipeline**: the sequence of steps that turns a commit into a signed image. It runs through the repository, the build machine, the tests, the signing service and the release store. Secure coding, a secure build and code signing are the controls you apply along it.

An adversary who can't break the signature scheme attacks the pipeline instead. An honest mistake in the pipeline has the same effect.

Let's make that concrete. Take a product whose secure boot is done correctly: an immutable first stage, a public-key digest in one-time-programmable memory, and a signature check on every image. Its continuous-integration (CI) server builds every commit on the main branch and signs the result with the production key, which is stored as a secret variable in the CI settings.

Now someone changes the build script so that it adds one extra source file to the image, and the change is merged after a one-line review. Every device in the field accepts the resulting image, because the signature is genuine and the boot chain works as designed.

## The pipeline as an attack surface

To find where a pipeline is exposed, draw the path from a developer's keyboard to a device. Then ask, at each stage, what someone with access to that stage could change.`,
    {
      t: 'ascii',
      caption:
        'From commit to device. Every stage before "sign" can change what gets signed. Every stage after it can only replace the image with something the device will reject, provided signing covers the exact bytes that ship.',
      text: `  developer      source         build            test           sign          release       device
  workstation -> repository  -> machine      ->  stage      ->  service   ->  store      -> (verifies)
      |              |             |               |               |             |
  stolen         unreviewed    altered tool,   tests skipped,  key copied,   image or
  credentials,   merge, edited fetched input,  or run on a     signs any     metadata
  malicious      pipeline      poisoned cache  different       request       swapped
  commit         config                        binary

  <------------- anything here ends up inside the signature ----------->|<- detected by the device ->`,
    },
    `The **Third-party components** lesson covered one input to this pipeline: code and tools from outside. This lesson covers the rest, which is the gates your own code passes, the build, and the signature.

We'll use the word **gate** a lot, so here's what it means: a check that can stop the pipeline. A check that produces a report nobody has to read isn't a gate.

## Secure coding as a process

You already have the coding rules themselves. The **Defensive C** lesson in Embedded C and the **Security lifecycle** lesson in Embedded Security gave them: bounds, integer handling, return values, constant-time handling of secrets.

The trouble is that rules on a page are followed on good days. A process makes them hold on bad days too, by attaching each rule to a gate that runs without anyone having to remember to run it. The next five parts each describe one such gate.

### A coding standard

A **coding standard** is an agreed, written subset of the language plus a set of rules for using it. The subset and rules are chosen so that whole classes of defect can't be written, or are easy to spot. Two are widely used for C:

- **MISRA C** originated in the automotive industry and is used wherever C controls something physical. It restricts the language to a more predictable subset. Its guidelines are classified as mandatory, required or advisory, and it has a formal process for recording a justified *deviation* from a guideline. The documents are sold by MISRA.
- **SEI CERT C** is published by the Software Engineering Institute. It's organised around security: rules and recommendations, each with examples of non-compliant and compliant code and an assessment of severity and likelihood.

Which standard you pick matters less than three properties of how you adopt it: it's written down, a tool checks most of it, and every exception is recorded with a reason. A standard enforced only by reviewers' memory decays.

### Compiler warnings as errors

The compiler already analyses every line, so you can get a gate from it at almost no cost. Turn on a broad warning set (\`-Wall -Wextra\`, and for new code consider \`-Wconversion\` and \`-Wshadow\`), and make warnings fatal with \`-Werror\` in CI. That converts the compiler's analysis into a gate. Without \`-Werror\`, a new warning is one more line among hundreds, and nobody sees it.

Two practical points come with this:

- Vendor SDK headers often produce warnings you can't fix. Include them as system headers (\`-isystem\`) so that your own code can still be held to the strict setting.
- A compiler upgrade can add warnings. So pin the toolchain (as the **Cross-compilation, toolchains and reproducible builds** lesson in Firmware Engineering describes) and treat an upgrade as a change to review.

### Static analysis

A compiler's checks are local. [[Static analysis]] goes further: it examines code without running it, following paths through the program to find defects that those local checks miss. Typical finds are a buffer index that can exceed its bound on one path, a pointer used after a failure check, or a resource that's never released.

Its strength is that it examines paths no test happened to exercise. Its weakness is that it's wrong in both directions. It reports things that aren't defects (**false positives**) and misses things that are (**false negatives**).

To make it a gate, start from a clean baseline and fail the build on *new* findings. A backlog of ten thousand ignored findings teaches the team to ignore the tool.

### Sanitizers and fuzzing on host builds

A [[Sanitizer]] instruments a program so that an invalid action is reported at the moment it happens. The **Memory-safety defects: buffer overflows** lesson in Embedded Security introduced AddressSanitizer and UndefinedBehaviorSanitizer for proving a fix.

As a pipeline gate their role is broader: *every* host test runs under them on *every* commit. That way, a memory error that happens to give the right answer still fails the build.

Sanitizers need an operating system and far more memory than a microcontroller has. So they run on **host builds**, where the hardware-independent logic (parsers, protocol state machines, update and crypto glue) is compiled for the build machine. That's one more reason to keep such logic free of register access, as the **Hardware abstraction layers** lesson in Firmware Engineering argued.

[[Fuzzing]] feeds a function a very large number of generated inputs, guided by which code paths each input reaches, with the sanitizers switched on. For every parser of external data, it's the highest-yield test you can run. As a gate, it takes the form of a time-boxed fuzz run in CI plus a stored corpus of interesting inputs that is replayed as a regression test.

Keep two limits in mind. A sanitizer reports only what a test executes. And a host build differs from the target: integer widths, alignment and the C library may not match. Clean sanitizer runs are strong evidence about the logic and no evidence about target-specific behaviour.

### Mandatory review

Every change to a protected branch is approved by someone other than its author. The repository enforces this, so it doesn't depend on habit.

Review is the only gate that can ask "should this code exist?", and the only one that reliably catches a deliberate back door. For it to hold, two more things have to be true. The build scripts, CI configuration and signing configuration are covered by the same rule (remember that the change in the example at the start of this lesson was to a build script). And administrators can't bypass it silently.

Here are the gates side by side, with what each is good at and what gets past it:

| Gate | Catches well | Misses |
|---|---|---|
| Coding standard + checker | banned constructs, risky idioms | logic errors that follow every rule |
| Warnings as errors | type confusion, unused results, suspicious comparisons | anything needing knowledge of run-time values |
| Static analysis | paths no test runs | defects beyond its models; drowns in noise if unmanaged |
| Sanitizers on host tests | memory and undefined-behaviour errors that tests execute | code the tests never reach; target-only behaviour |
| Fuzzing | inputs nobody thought of, in parsers | deep state behind checksums or signatures, unless the harness helps |
| Review | intent, design, deliberate insertion | tired reviewers, very large changes |

No single row is sufficient. You get the value from the overlap, because one gate's misses fall inside what another catches.

## Worked example: one function, three gates

Let's watch the gates overlap on real code. The program below parses a frame of the form *type, length, payload* and extracts a 32-bit tag. Its \`main\` is a one-case test: it feeds in a 6-byte frame whose length field claims 32 payload bytes. A correct parser must reject that frame.

Read the code before going on, and see how many defects you can find yourself.`,
    code(GATE_BAD, 'host-tested', {
      caption:
        'gate_bad.c. This file is deliberately defective. It was compiled here with gcc 13.3 on x86-64 Linux and run four ways, and the observed results are described below.',
      explain: [
        {
          lines: '17-19',
          md: 'This is the only place `frame_len` is used. It guarantees that the two header bytes exist. Nothing later compares it with the payload length.',
        },
        {
          lines: '22-24',
          md: 'This check protects the *destination*: the copy can\'t overflow `out->payload`. It\'s tempting to read it as "the length is validated" and move on.',
        },
        {
          lines: '25',
          md: 'The copy reads `len` bytes from the *source*. If the sender claims more bytes than arrived, the read runs past the end of the receive buffer and into whatever memory follows it.',
        },
        {
          lines: '33',
          md: "`i` is a signed `int`, and `sizeof` yields an unsigned `size_t`, so the comparison converts `i` to unsigned. That's harmless here because `i` is never negative. But use the same pattern with a value that can go negative, and the negative value compares as a huge number.",
        },
        {
          lines: '34',
          md: '`m->payload[i]` is a `uint8_t`, and C promotes it to a signed `int` before the shift. Shifting 0x80 left by 24 moves a 1 into the sign bit of an `int`, which is undefined behaviour in C.',
        },
        {
          lines: '42-43',
          md: 'The test copies the frame into a heap block of exactly six bytes, the way a driver handing over a received packet would. This matters for the sanitizer, which places a guard zone directly after the block.',
        },
      ],
    }),
    {
      t: 'predict',
      q: 'The program is compiled with `gcc -Wall -Wextra -std=c11 -O1` and no sanitizer, then run. `parse_frame` copies 32 bytes from a 6-byte heap block. What do you expect to see?',
      choices: [
        {
          t: 'It runs to the end, wrongly accepts the frame, and prints a tag',
          ok: true,
          why: 'The over-read lands in mapped heap memory, so nothing traps. The parser returns 0 and the program goes on to use the data. The only thing that notices is the explicit check of the return code in the test.',
        },
        {
          t: 'A segmentation fault, because reading past a heap block is always trapped by the operating system',
          why: "The operating system protects whole pages of memory. It doesn't protect individual allocations. A read that goes a few dozen bytes past a small block stays inside memory the process owns.",
        },
        {
          t: 'A compile error, because the compiler can see that 32 is larger than 6',
          why: "The length is a run-time value read from the frame. The compiler checks types and local patterns. It doesn't simulate the data.",
        },
        {
          t: 'The copy stops after 4 payload bytes, because `memcpy` knows the size of the source block',
          why: '`memcpy` receives a bare pointer and a count. It has no way to know how large the object behind the pointer is.',
        },
      ],
      reveal:
        'This is what makes an out-of-bounds read (CWE-125) dangerous: it usually "works". On a device, the 26 extra bytes would be whatever sits after the receive buffer, perhaps part of another message or a key, and a later code path might send them back to the peer. The test here checks the return code, so it fails. A test that only checked that the parser didn\'t crash would pass.',
    },
    {
      t: 'code',
      lang: 'sh',
      status: 'reviewed',
      code: GATE_FLAGS,
      caption:
        'The four builds, and the stricter combination used for the corrected file. These exact commands were run for this lesson with gcc 13.3 on x86-64 Linux. Other compilers and versions word their reports differently.',
      explain: [
        {
          lines: '5',
          md: '`-Werror` turns the one warning into a failed build. Nothing else about the compilation changes.',
        },
        {
          lines: '8',
          md: '`-fsanitize=address` adds guard zones around heap, stack and global objects, and checks every access. `-g` and `-fno-omit-frame-pointer` are there so that the report names the file and line.',
        },
        {
          lines: '11',
          md: '`-fsanitize=undefined` adds run-time checks for undefined operations, such as invalid shifts and signed overflow.',
        },
        {
          lines: '14-15',
          md: 'By default, UBSan prints a report and then *continues*, so the process can still exit with status 0. `-fno-sanitize-recover=all` makes every report fatal, and a CI gate needs that.',
        },
      ],
    },
    `### What each build reported

These are the results observed on the host for this lesson. Run the commands yourself, and expect the wording to vary between compiler versions.

1. **Everyday build.** There was one warning: a comparison of integer expressions of different signedness at line 33 (\`-Wsign-compare\`, enabled for C by \`-Wextra\`). The program ran, printed that \`parse_frame\` returned 0 where -1 was expected, printed a tag of \`0x80112233\`, and exited with status 1 because the test checks the return code.
2. **Warnings as errors.** The same diagnostic appeared, now as an error. No executable was produced.
3. **AddressSanitizer.** The run stopped inside the copy with a *heap-buffer-overflow* report: a READ of size 32 at an address located 0 bytes after a 6-byte region. The stack trace named \`parse_frame\` at line 25 and the allocation at line 43.
4. **UndefinedBehaviorSanitizer.** It reported a run-time error at line 34: *left shift of 128 by 24 places cannot be represented in type 'int'*. The program then continued and printed the same output as build 1.

So the file has three defects, and a different gate reported each one. Look at what each gate missed:

- The warning gate didn't see the over-read.
- ASan didn't see the shift. It stopped earlier, and it doesn't check arithmetic anyway.
- UBSan didn't see the over-read.

A reviewer could also have caught the first defect with no tools at all, by knowing to ask this question: "is every length checked against the size of the *source* as well as the destination?"

### The corrected version

Here is the same parser with all three defects fixed, and with a test that covers more than one case.`,
    code(GATE_FIXED, 'host-tested', {
      caption:
        'gate_fixed.c. It was compiled here with gcc -Wall -Wextra -Werror -std=c11, and again with -Wconversion and -fsanitize=address,undefined -fno-sanitize-recover=all. Both builds ran and printed "all parse_frame tests passed". It has not been run on a microcontroller.',
      explain: [
        {
          lines: '20-22',
          md: "The null and minimum-length checks come first. After this line, `frame_len - 2u` can't wrap below zero.",
        },
        {
          lines: '23-26',
          md: 'The length is checked against both limits before anything is written to `out`: the destination capacity, and the number of bytes that really arrived. Notice that the untrusted value stands alone on the left of each comparison.',
        },
        {
          lines: '36-43',
          md: 'The accumulator and the shifted operand are both unsigned 32-bit, so a set top bit is ordinary arithmetic. The function also refuses a payload shorter than the tag. The first version silently read such a payload as zeros.',
        },
        {
          lines: '48-58',
          md: 'The test helper allocates a block of exactly the frame size. That way, any read past the end lands in a sanitizer guard zone.',
        },
        {
          lines: '70-73',
          md: 'These are the negative cases: a lying length, an oversized length, a truncated header and a frame one byte short.',
        },
        {
          lines: '75-77',
          md: 'This is a positive case whose first payload byte has its top bit set. That is the value that exposed the signed shift.',
        },
      ],
    }),
    {
      t: 'check',
      questions: [
        {
          q: 'CI builds the host tests with `-fsanitize=undefined` only. Someone adds a test in which the parser reads 8 bytes past the end of a heap buffer, and the output of the test is still correct. What does CI report?',
          kind: 'code',
          choices: [
            {
              t: 'A heap-buffer-overflow, because every sanitizer checks memory accesses',
              why: 'Each sanitizer instruments one class of error. Reads past a heap block belong to AddressSanitizer, and this build does not enable it.',
            },
            {
              t: 'Nothing, because UBSan does not check reads past a heap block',
              ok: true,
              why: 'UndefinedBehaviorSanitizer checks operations such as invalid shifts and signed overflow. It missed the over-read in the worked example too; finding that takes AddressSanitizer.',
            },
            {
              t: 'A compile error, because `-fsanitize` makes warnings fatal too',
              why: 'Sanitizer options add run-time checks. Making warnings fatal is the job of `-Werror`, and a run-time length produces no warning anyway.',
            },
            {
              t: 'A failed test, because the over-read changes the printed output',
              why: 'The output stays correct here. That is the case the lesson warns about: an over-read into mapped memory usually "works".',
            },
          ],
        },
        {
          q: 'The UBSan job prints a report about the shift in `msg_tag`, yet CI shows the job as passed. Which option was missing from the build?',
          kind: 'code',
          choices: [
            {
              t: '`-fno-sanitize-recover=all`',
              ok: true,
              why: 'By default UBSan prints its report and continues, so the process can still exit with status 0. This option makes every report fatal, which a gate needs.',
            },
            {
              t: '`-Werror`',
              why: 'That option acts at compile time, on warnings. The shift report appears at run time, after compilation has already succeeded.',
            },
            {
              t: '`-fno-omit-frame-pointer`',
              why: 'It makes the stack trace in a report more useful. It has no effect on whether the report ends the process.',
            },
            {
              t: '`-fsanitize=address,undefined`',
              why: 'Adding ASan widens what is checked, but UBSan would still report and carry on without the recover setting.',
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: 'Turning on -Werror without stopping the team',
      problem: `CI for a fictional product compiles with \`-Wall\`, and the last build log has **214** warnings. You want warnings to become a gate. Sorting the log shows that **138** come from vendor SDK headers and the rest from your own files. The team can fix and review about **20** warnings a week alongside normal work.`,
      steps: [
        {
          ask: 'What happens if you add `-Werror` today?',
          md: `Every build fails, including the build of an urgent fix. Under that pressure the usual outcome is that someone removes the flag again, and the gate is gone.`,
        },
        {
          ask: 'Which warnings can you set aside without changing any code?',
          md: `Include the vendor headers as system headers with \`-isystem\`, as the lesson describes. The 138 SDK warnings leave your output, and 214 − 138 = **76** remain, all in code you own.`,
        },
        {
          ask: 'How long until the count reaches zero, and what stops it growing meanwhile?',
          md: `76 ÷ 20 = 3.8, so about **4 weeks**. Meanwhile, make CI fail if the warning count rises above a recorded baseline, and lower the baseline as fixes land. New code can't add warnings even before the flag is on.`,
        },
        {
          ask: 'How do you keep the fixes from changing behaviour?',
          md: `A warning fix is a code change. A cast added to silence \`-Wsign-compare\` can hide the very bug the warning pointed at. So each fix is reviewed, and the host tests run under the sanitizers before it merges. Keep each change small, so that a regression points at one place.`,
        },
        {
          ask: 'When, and how, do you turn on `-Werror`?',
          md: `When the count on the main branch is zero, add \`-Werror\` in CI in a change of its own. If it fails a build in a way you didn't expect, revert that one change, fix the cause and turn it on again.`,
        },
      ],
      takeaway: `Turn a noisy check into a gate in stages: remove the noise you can't fix, freeze a baseline, bring it down with reviewed fixes, then make the check fatal. The same sequence works for static-analysis findings.`,
    },
    `## Why reproducible builds matter for security

All the gates so far examine source code. But what gets signed is a binary. How do you know the binary came from the source that passed the gates?

The **Cross-compilation, toolchains and reproducible builds** lesson in Firmware Engineering showed how to make a build bit-for-bit repeatable. Here is the security reason for doing it: **anyone with the source and the pinned tools can check that the binary matches the source.**

Without that property, you have to trust the build machine completely. It reads reviewed source and emits a binary, and the binary is what gets signed. Nobody can inspect the step in between. If the machine is compromised, or a tool on it has been altered, the binary may contain code that appears in no commit. Review, static analysis and sanitizers all examined the source, so they have nothing to say about it.

With a [[Reproducible build]], you can check. A second machine, set up independently from the same pinned inputs, builds the same commit, and you compare the digests:

- **Match:** to plant code unseen, an adversary would have had to compromise both builders in the same way.
- **Mismatch:** stop the release. Either the build isn't deterministic yet (a timestamp, a path, an unordered file list) or something has interfered. Both need an explanation before anything is signed.

Reproducibility has three limits:

- It shows that the binary corresponds to the source. It doesn't show that the source is good.
- Both builders share the pinned toolchain. So a toolchain that was hostile before you pinned it is reproduced faithfully, which is why its digest and origin matter.
- The comparison has to be made on the *unsigned* image, or with the signature held separately, because a signature may include randomness or a timestamp.

## Code signing done properly

Now we reach the signature itself. The **Key management** lesson in Embedded Security established that the signing key is the most valuable secret a product has, and warned against sharing one key between development and production. This section describes the process you build around that key. It has six parts.

### Where the key lives

The key lives in an [[HSM]] or other hardware token that performs the signature internally and won't export the private key, or on a machine kept offline and used only for signing.

The property you want is that *using* the key requires access to one controlled place, and *copying* it isn't possible at all. A key in a file, a repository or a CI variable can be copied without trace.

### Separate keys for separate purposes

Development builds are signed, many times a day, with a development key that production devices don't trust. Production units reject development-signed images, and development boards are the only place development-signed images run. The production key is used a few times a year.

### Who may trigger a production signature

A small named group, and never one person alone. [[Dual control]] means two authorised people must each approve the same request. It protects against a single stolen credential and against a single mistaken or malicious insider. It also makes people look at what they approve.

### Sign the exact artefact that was tested

The classic failure is "test, then rebuild for release, then sign". The rebuilt binary isn't the tested one.

The fix is to bind the two steps by digest, in three moves:

1. The test stage records the SHA-256 of the binary it tested, along with its result.
2. The signing request names that digest.
3. The signer refuses a digest with no passing record.

The signature is then attached to those same bytes, and no new build comes into it.

### Rotation and revocation, planned before the first unit ships

Keys leak, algorithms age and staff leave. What you can do about it is decided by what the *device* supports: several trusted key slots, a way to mark one revoked, and a rule for what is accepted afterwards. The **Secure boot** and **Key management** lessons covered those mechanisms.

The process side has three parts: a written procedure for revoking a key and re-signing with the next one, a backup of each key under the same protection as the original, and a rehearsal on development hardware you own. If a procedure has never been executed, assume it doesn't work.

### An audit trail

Every production signature is logged: digest, version, requester, approvers, time. Reconcile the log with the list of official releases. A signature with no matching release is an incident.

The sketch below puts these rules together as the checks a signing service runs on each request.`,
    {
      t: 'code',
      lang: 'text',
      status: 'pseudo',
      code: SIGN_POLICY,
      caption:
        'The decisions a signing service makes before it uses the production key. This is an illustrative policy. It is not an implementation.',
      explain: [
        {
          lines: '3-5',
          md: 'The request is for a digest, and that digest must already have a passing test record. A rebuilt or modified binary has a different digest, so it has no record.',
        },
        {
          lines: '7-8',
          md: 'This ties the binary back to reviewed source. With build provenance (previous lesson), you can check this link, where otherwise you could only assert it.',
        },
        {
          lines: '10-11',
          md: 'The signer won\'t issue a second signature for an old version number. If it did, an adversary would get a "new" signed image to defeat anti-rollback with.',
        },
        {
          lines: '13-15',
          md: "The request needs two people other than the requester, and each of them sees what they're approving.",
        },
        {
          lines: '17-18',
          md: "The service holds a handle to the key and never the key itself. The service also writes the log entry, in a place where the requester can't edit it.",
        },
      ],
    },
    {
      t: 'figure',
      caption:
        'Binding the signature to the tested bytes. The signer looks up a passing test record by digest, so the tested binary can be signed and a rebuilt one, with a new digest, is refused.',
      svg: `<svg viewBox="0 0 700 250" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs><marker id="dfd-l2-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
  <rect x="10" y="40" width="120" height="64" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="70" y="66" text-anchor="middle" font-weight="600">build</text>
  <text x="70" y="88" text-anchor="middle" fill="var(--muted)">binary B</text>
  <rect x="160" y="40" width="160" height="64" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="240" y="66" text-anchor="middle" font-weight="600">test stage</text>
  <text x="240" y="88" text-anchor="middle" fill="var(--muted)">records digest, PASS</text>
  <rect x="350" y="40" width="150" height="64" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="425" y="66" text-anchor="middle" font-weight="600">sign request</text>
  <text x="425" y="88" text-anchor="middle" fill="var(--muted)">names the digest</text>
  <rect x="530" y="40" width="160" height="64" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="610" y="66" text-anchor="middle" font-weight="600">signer</text>
  <text x="610" y="88" text-anchor="middle" fill="var(--muted)">looks up the record</text>
  <line x1="130" y1="72" x2="158" y2="72" stroke="currentColor" stroke-width="1.5" marker-end="url(#dfd-l2-arrow)"/>
  <line x1="320" y1="72" x2="348" y2="72" stroke="currentColor" stroke-width="1.5" marker-end="url(#dfd-l2-arrow)"/>
  <line x1="500" y1="72" x2="528" y2="72" stroke="currentColor" stroke-width="1.5" marker-end="url(#dfd-l2-arrow)"/>
  <line x1="610" y1="104" x2="610" y2="158" stroke="currentColor" stroke-width="1.5" marker-end="url(#dfd-l2-arrow)"/>
  <rect x="530" y="160" width="160" height="64" rx="6" fill="var(--ok-soft)" stroke="var(--ok)"/>
  <text x="610" y="186" text-anchor="middle">signs exactly</text>
  <text x="610" y="208" text-anchor="middle">the tested bytes B</text>
  <rect x="160" y="160" width="160" height="64" rx="6" fill="var(--surface)" stroke="currentColor" stroke-dasharray="5 4"/>
  <text x="240" y="186" text-anchor="middle">rebuild for release</text>
  <text x="240" y="208" text-anchor="middle" fill="var(--muted)">binary B2, new digest</text>
  <line x1="320" y1="192" x2="348" y2="192" stroke="currentColor" stroke-width="1.5" stroke-dasharray="5 4" marker-end="url(#dfd-l2-arrow)"/>
  <rect x="350" y="160" width="150" height="64" rx="6" fill="var(--bad-soft)" stroke="var(--bad)"/>
  <text x="425" y="186" text-anchor="middle">no test record:</text>
  <text x="425" y="208" text-anchor="middle">refused</text>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'Test record #418 is PASS for digest D. Before requesting the signature, the release engineer rebuilds the same commit at a different optimisation level to save 2 KB, and submits the new binary. What does the signing service in the sketch do?',
          kind: 'security',
          choices: [
            {
              t: 'Signs it, because it was built from the same reviewed commit',
              why: 'The service looks test records up by the digest of the bytes. A different build is different bytes, and "same commit" is not accepted in place of a test.',
            },
            {
              t: 'Refuses, because the new digest has no passing record',
              ok: true,
              why: 'Changing compiler options changes the generated code, so the binary has a new digest that no test stage has recorded. The sketch refuses exactly that.',
            },
            {
              t: 'Signs it, because a smaller image can only remove code',
              why: 'A change of optimisation level changes generated code throughout, and none of it was tested. The size says nothing about behaviour.',
            },
            {
              t: 'Refuses, because only the tester may ask for a signature',
              why: 'The sketch places no limit on who requests. It requires two approvers other than the requester.',
            },
          ],
        },
        {
          q: 'Two independently set-up builders build the same release commit. You compare their images after each has been signed, and the digests differ. The unsigned images match. What do you conclude?',
          kind: 'arch',
          choices: [
            {
              t: 'One builder was tampered with, so stop the release and investigate',
              why: 'The unsigned images, which hold all the code, are identical. A signature may include randomness or a timestamp, so signed images are the wrong thing to compare.',
            },
            {
              t: 'The build is not reproducible yet, so remove a timestamp from it',
              why: 'The build is reproducible: the unsigned images match. The difference lies in the signature, which the build does not produce.',
            },
            {
              t: 'Nothing is wrong; compare the unsigned images, as you did',
              ok: true,
              why: 'The comparison belongs on the unsigned image, because a signature may include randomness or a timestamp. The unsigned images match, so the binary corresponds to the source.',
            },
            {
              t: 'Two different keys signed them, so one signature is forged',
              why: 'Even one key can give different signatures over the same bytes when the scheme includes randomness or a timestamp. Nothing here points to a second key.',
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'The production key as a CI secret that signs every build',
      md: `This is the setup from the example at the start of the lesson, and it's convenient: every merge yields a signed, installable image.

It also means that anyone who can change what CI runs can obtain a production signature on anything. That includes whoever can merge a change to the pipeline file, whoever administers the CI system, and any build script or third-party build tool executed in the job, because they all run in a process that can read the secret. One line in a build step can also print the key to a log or send it elsewhere.

Automatic signing belongs to the development key. A production signature is a separate, deliberate step behind approval, performed by a service that the build job can ask but can't control.`,
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Where production signing happens',
      md: `You have three places to choose from.

**Secret in the CI system.** It costs nothing and adds no friction, and it's the weakest position: the key is copyable, and every pipeline change is a path to it. It's acceptable for development keys only.

**Offline signing ceremony.** The key lives on a hardware token or an offline machine in a safe. Two people fetch it, sign, and return it. This is strong, cheap, and slow, and it suits a product with a few releases a year. The risk moves to the transfer, so make sure the bytes carried to the offline machine are the tested bytes by comparing digests on both sides.

**Network signing service backed by an HSM.** The pipeline submits a digest and waits, the approvers confirm, and the HSM signs. This scales to frequent releases and gives the best audit trail. The cost is buying and operating the service, which becomes a high-value system that needs its own hardening and its own availability plan.

**Choose** by release frequency and by the consequence of a rogue image. For a small team shipping quarterly, a hardware token with a two-person ceremony is proportionate.

Whichever you pick, the test is the same: can any single person or any single compromised machine produce a production-signed image that wasn't reviewed and tested? If so, keep working.`,
    },
    {
      t: 'worked',
      title: 'Rotating a production key without orphaning units',
      problem: `A fictional product's bootloader trusts two key slots and can mark a slot revoked, the kind of support the **Secure boot** and **Key management** lessons described. Production key K1 is in slot 0. The next key, K2, was provisioned into slot 1 on units built from the second year onwards. The fleet is **4,000** units: **3,100** have K2 in slot 1, and **900** early units have slot 1 empty. K1 was kept as a file on a build server and must now be treated as exposed. The plan on the table is "re-sign the next release with K2 and revoke K1 on every unit".`,
      steps: [
        {
          ask: 'Which units would that plan strand?',
          md: `A unit installs only images signed by a key it trusts. The 900 early units trust K1 alone, so a K2-signed release can't install on them, and once K1 is revoked they can't accept any update at all. That is 900 ÷ 4,000 = **22.5 %** of the fleet.`,
        },
        {
          ask: 'In what order do you act on the 3,100 units, so that each stays updatable?',
          md: `First, sign the next release with K2 and roll it out. Second, only on a unit that runs that release and has confirmed its boot, mark slot 0 revoked, in a later, separately staged step. Never revoke K1 on a unit before that unit has shown that it boots a K2-signed image.`,
        },
        {
          ask: 'How is the rollout staged, and what is the rollback path?',
          md: `Rehearse the whole sequence on development hardware you own. Then go to 10 units, then 100, then the remaining 3,100 − 110 = **2,990**, widening only when every unit in a stage has confirmed. Until revocation, each unit keeps its previous, K1-signed image in the other slot, so a failed boot reverts to it. After revocation that image is no longer a valid fallback, which is one more reason to revoke only after a confirmed boot.`,
        },
        {
          ask: 'What happens to the 900 early units?',
          md: `They need a decision of their own, recorded with an owner. Either they keep accepting K1 for now under compensating controls (K1 moved into an HSM, used only under dual control, its signing log reconciled with releases), or they are re-provisioned at a service visit if your design allows it. Revoking K1 on them without a replacement isn't an option, because it ends their updates for good.`,
        },
      ],
      takeaway: `A key change works only on units that already trust the next key. Find out which units do before you sign anything, move them in stages with a confirmed boot before each one-way step, and give the units that can't follow a recorded decision of their own.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: rotating or revoking a signing key',
      md: `Marking a key revoked is usually one-way on the device, and a mistake can leave units that accept no image at all. Rehearse the procedure end to end on development hardware you own, running the same bootloader version as the fleet. Before anything is revoked, check in your fleet records which keys each unit trusts. Keep the backup of the old key under the same protection until every unit that needs it has moved, and change one key at a time.`,
    },
    `## Protecting the build system itself

One stage is left: the build machine. It sees all the source, runs code from every dependency and produces the bytes that get signed. That's a lot of trust in one place, so treat it as production infrastructure. Six practices do that:

- **Fresh, isolated builders.** Each release build runs in a new environment that is created from a pinned image (referenced by digest) and destroyed afterwards. Nothing persists from one job to poison the next. Caches are keyed by content digest, or they aren't used for release builds.
- **No network during the build step.** Inputs are fetched and verified first (previous lesson). Then the compile runs with the network off. If a build tool tries to download something, it fails where you can see it.
- **Least privilege.** The job that builds untrusted contributions (a pull request from a fork, for instance) has no access to any secret. The job that requests signing runs only on protected branches. People who can change the pipeline definition are subject to the same review as people who change code.
- **Separate duties.** The build job can't sign. The signing service can't build. Neither can change the other's configuration.
- **Evidence.** The builder emits [[Provenance]] for each artefact: which commit, which builder image, which input digests. Logs are kept somewhere the build job can't rewrite.
- **The developer workstation counts.** Commits come from there. Hardware-backed credentials for the repository, and signed commits, raise the cost of pushing code under someone else's name. They don't replace review.`,
    {
      t: 'check',
      questions: [
        {
          q: 'A release build runs in a fresh container created from `builder:latest`, a tag that the CI administrators update from time to time. Which practice from this section does that break?',
          kind: 'arch',
          choices: [
            {
              t: 'Fresh builders from an image pinned by digest',
              ok: true,
              why: 'A tag can be moved to a different image at any time, so two release builds of one commit may use different tools. Referencing the image by digest fixes the tools until a reviewed change moves them.',
            },
            {
              t: 'No network access during the build step itself',
              why: 'The network setting of the container is separate from how its image is named. This build may run offline and still use a different image next week.',
            },
            {
              t: 'Separate duties between the build job and the signer',
              why: 'Nothing in the scenario lets the build job sign. The question is which tools the build used.',
            },
            {
              t: 'Keeping logs where the build job cannot rewrite them',
              why: 'Logs record what happened. They cannot stop the image behind a tag from changing between builds.',
            },
          ],
        },
      ],
    },
    { t: 'callout', kind: 'note', md: PAPER },
    {
      t: 'exercise',
      prompt: `A small company describes its release process in seven statements.

1. Developers push directly to \`main\`; reviews happen afterwards "when there is time".
2. CI compiles with \`-Wall\`; the log for the last build contains 214 warnings.
3. Unit tests run on the host. Sanitizers are enabled only when someone is hunting a bug.
4. The release engineer downloads the CI binary, tests it on a bench unit, then runs \`make release\` on a laptop to produce the final image.
5. The laptop holds the production key in a password-protected file. The same key signs nightly development builds.
6. The toolchain is pinned by digest and the release build runs in a fresh container with no network access.
7. Nobody has ever tried to revoke a key, but "the bootloader supports it".

**How many of the seven statements describe a weakness in release integrity?** Then, on paper, write for each weakness what an adversary or an honest mistake could achieve through it, and the control that closes it.`,
      hints: [
        'One of the statements describes a control from this lesson that is already in place. Find that one first.',
        'In statement 4, compare the bytes that were tested with the bytes that get signed. Are they the same bytes?',
        'Statement 5 contains two separate problems: where the key is kept, and what it is used for. It still counts as one statement, so with one good control among the seven, count what is left.',
      ],
      answer: { type: 'number', value: 6, tol: 0 },
      solution: `**Six.** Statement 6 describes a good control (a pinned toolchain, and an isolated build with no network). The other six are weaknesses:

| # | What can go wrong | Control |
|---|---|---|
| 1 | Any developer account, or anyone who steals one, can put code into the next release with no second pair of eyes. | Protect the branch and require approval by a non-author before merge. Make the rule cover build and CI files. |
| 2 | A new, meaningful warning is invisible among 214. | Add \`-Wextra\`, fix or justify the existing warnings, then turn on \`-Werror\` in CI. Include vendor headers as system headers. |
| 3 | Memory and undefined-behaviour errors that happen to produce the right output pass the tests. | Every host test run in CI uses \`-fsanitize=address,undefined\` with reports fatal. Add a fuzz job for each parser. |
| 4 | The signed image is a different build from the tested one, made on a general-purpose laptop with its own tools. | Promote the tested artefact by digest and sign those bytes. If a rebuild is unavoidable, it must be reproducible and compared. |
| 5 | The key is a copyable file on a machine used for e-mail and browsing. Nightly use means it's unlocked constantly. And a development-signed image runs on customer devices. | Keep the production key in an HSM or token under dual control, and use a separate development key that production units don't trust. |
| 7 | When a key leaks, the team discovers under pressure whether revocation works. | Write the procedure and rehearse it end to end on development hardware you own. |

If you counted statement 6 as a weakness, look at it again next to statement 4. Pinning and isolation are what make statement 4 fixable, because a pinned, isolated build is one that a second machine can reproduce.`,
    },
    `## Verifying the defence

A gate you've never seen refuse might not be able to. So test each control by trying the thing it should stop, and check that you get the result described here:

- **Try to bypass each gate with a harmless change.** Push directly to the protected branch, and the push is refused. Open a change that adds a warning, and CI fails. Add a host test that reads one byte past a heap buffer, and CI fails. Edit the pipeline file without review, and the edit is refused.
- **Independent rebuild.** A second machine builds the release commit, and the unsigned image digest matches. Record both digests with the release.
- **Key separation on real units.** On a production-configured unit you own, a development-signed image is rejected. On a development board, a production-signed image is unnecessary and never used.
- **Signer refuses.** Request a signature for a digest with no test record, for a version already signed, and with one approval. All three requests are refused and logged.
- **Reconcile.** The signing log and the release list contain the same digests, no more and no fewer.
- **Rehearse revocation and restore.** Revoke a test key on development hardware. Restore a key backup into a spare HSM or token. Record how long each took.

## Harder application: an emergency release with one approver missing

Here's a situation to work through on paper. At 18:00 on a Friday, a customer reports that a fielded unit resets when it receives a particular malformed frame. A three-line fix exists by 19:00. One of the two production signing approvers is unreachable until Sunday. The customer wants an update the same night, and the proposal on the table is that the developer builds the fix locally and the remaining approver signs it alone as a one-off.

Write the response you'd give. Decide which controls can be relaxed safely and which can't, and say why. Consider these points:

- What could the customer be given tonight that isn't a production-signed image? Options include a configuration change, a filter upstream of the device, or a development-signed build on a unit returned to development state, if your design allows that.
- What should the minimum set of gates for an emergency release be?
- What should change in the process afterwards, so that the same situation next time doesn't depend on one traveller?

A good answer treats the emergency path as something designed in advance, with its own rules. A weak one treats it as an exception made up on the night.`,
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: testing that the gates refuse',
      md: `Run the signer-refusal tests against a test instance of the signing service holding a test key, never by asking the production key to sign something it should refuse: if the test finds a gap, it must not leave a production-signed image behind. Run the key-separation test on a production-configured unit you own, with a known-good production image at hand to restore it. Tell the team before you test the protected branch, so a refused push isn't mistaken for an outage.`,
    },
    {
      t: 'refs',
      items: [
        {
          title: 'NIST SP 800-218: Secure Software Development Framework (SSDF)',
          url: 'https://csrc.nist.gov/projects/ssdf',
        },
        {
          title: 'SLSA: Supply-chain Levels for Software Artifacts',
          url: 'https://slsa.dev/',
          note: 'threats to each stage of a build pipeline, and build provenance',
        },
        { title: 'Reproducible Builds project', url: 'https://reproducible-builds.org/' },
        {
          title: 'GCC manual: Options to request or suppress warnings',
          url: 'https://gcc.gnu.org/onlinedocs/gcc/Warning-Options.html',
        },
        {
          title: 'GCC manual: Program instrumentation options (-fsanitize)',
          url: 'https://gcc.gnu.org/onlinedocs/gcc/Instrumentation-Options.html',
        },
        {
          title: 'SEI CERT C Coding Standard',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/SEI+CERT+C+Coding+Standard',
        },
        { title: 'MISRA C (the guideline documents are sold by MISRA)', url: 'https://misra.org.uk/' },
        { title: 'CWE-125: Out-of-bounds Read', url: 'https://cwe.mitre.org/data/definitions/125.html' },
        {
          title: 'NIST Cryptographic Module Validation Program (FIPS 140-3)',
          url: 'https://csrc.nist.gov/projects/cryptographic-module-validation-program',
          note: 'how HSMs and other cryptographic modules are evaluated',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A device with correctly implemented secure boot installs an image containing code that no reviewer ever saw. Which statement best explains how that is possible?',
      kind: 'security',
      choices: [
        {
          t: 'The pipeline signed bytes that did not come from reviewed source, and the device cannot tell',
          ok: true,
          why: "The device checks only that the key holder signed the image. If someone can influence the build or signing step, the signature is genuine and the content isn't what was reviewed.",
        },
        {
          t: 'The signature algorithm must have been broken, because a valid signature guarantees reviewed code',
          why: "A signature binds bytes to a key. Whether those bytes were reviewed is a fact about the process, and the mathematics can't see the process.",
        },
        {
          t: 'Secure boot only checks the bootloader, so application code is never covered by it',
          why: 'A chain of trust verifies each stage, including the application. In this scenario everything that should be verified is verified. The gap lies before signing.',
        },
        {
          t: 'The device must have been in development mode, because production units ignore signatures',
          why: "Production units are the ones that enforce verification most strictly. This scenario doesn't need any weakness on the device at all.",
        },
      ],
    },
    {
      q: 'A host test calls a parser with a frame whose length field is larger than the buffer that holds it. The test asserts only that the parser "does not crash", and it passes. Which CI change turns this into a failing build?',
      kind: 'code',
      choices: [
        {
          t: 'Run the host tests under AddressSanitizer, which checks every memory access',
          ok: true,
          why: 'The over-read touches the guard zone that ASan places after the allocation. The run stops with a report, whether or not the output looked right.',
        },
        {
          t: 'Add `-Werror`, because the compiler warns about every out-of-bounds read',
          why: 'The length is a run-time value. Compiler warnings come from types and local patterns, so the compiler has nothing to flag here.',
        },
        {
          t: 'Raise the optimisation level to `-O3`, because optimised code traps on invalid reads',
          why: "Optimisation changes speed and layout. It doesn't add any checking, and it may make the symptom even harder to see.",
        },
        {
          t: 'Run the test twice, because memory errors always show up as different results',
          why: "An over-read into stable heap contents can return the same bytes on every run. Running the test again doesn't detect anything.",
        },
      ],
    },
    {
      q: 'What does this line do when `p[0]` is `0x80`, and which gate reports it?',
      code: C`
uint8_t p[4];
int32_t v = p[0] << 24;`,
      kind: 'code',
      choices: [
        {
          t: 'Undefined behaviour from a signed left shift; UBSan reports it when the test runs',
          ok: true,
          why: "`p[0]` is promoted to `int` before the shift, and the result of moving a 1 into the sign bit can't be represented in an `int`. UBSan instruments shifts and prints the operand values.",
        },
        {
          t: 'A defined result of `0x80000000`; no gate reports it because nothing is wrong',
          why: "You do get that bit pattern with common compilers. But the C standard doesn't define the operation, and the compiler is allowed to assume it never occurs.",
        },
        {
          t: 'An out-of-bounds read of `p`; AddressSanitizer reports it as a stack overflow',
          why: "Index 0 of a four-element array is in bounds. The problem is in the arithmetic, and ASan doesn't examine arithmetic.",
        },
        {
          t: 'A truncation to 8 bits, because `p[0]` is a `uint8_t` and the shift happens in that type',
          why: 'Integer promotion widens the operand to `int` first. So on typical targets the shift is a 32-bit signed operation.',
        },
      ],
    },
    {
      q: 'Two independently set-up machines build the same release commit with the same pinned toolchain and get different image digests. What should the release owner do?',
      kind: 'arch',
      choices: [
        {
          t: 'Halt signing until the differing bytes are found and explained, on whichever machine',
          ok: true,
          why: 'The cause may be harmless non-determinism, or it may be interference with one builder. Until someone identifies the differing bytes, nobody can say which.',
        },
        {
          t: 'Sign the image from the official CI machine, because that machine is the trusted one',
          why: 'The whole point of the comparison is that you no longer have to trust any single machine. If you declare one side correct, you throw the evidence away.',
        },
        {
          t: 'Sign both images and ship whichever passes the bench test, since both came from good source',
          why: "A bench test exercises the behaviour you intended. It wouldn't reveal extra code that stays quiet during the test.",
        },
        {
          t: 'Ignore it, because digests always differ between machines due to different CPU models',
          why: "A deterministic build depends only on its declared inputs. The processor that runs the compiler isn't one of them.",
        },
      ],
    },
    {
      q: 'A team tests build #418 on the bench, then runs the release script, which rebuilds from the same commit and signs the new output. The toolchain is not pinned. What is the integrity gap?',
      kind: 'concept',
      choices: [
        {
          t: 'The signed bytes are not the tested bytes, because an unpinned rebuild can differ',
          ok: true,
          why: 'A rebuild with unpinned tools can come out different from the tested binary. You close the gap by promoting the tested artefact by digest.',
        },
        {
          t: 'There is none, because the same commit always compiles to the same binary',
          why: "That's true only for a reproducible build with pinned inputs, and this team doesn't have one.",
        },
        {
          t: 'The signature is invalid, because signing must happen before testing to count',
          why: "The order of signing and testing doesn't affect whether a signature is valid. What matters is which bytes each step saw.",
        },
        {
          t: 'Build #418 should have been signed with the development key as well as the production key',
          why: "Adding a second signature doesn't connect the tested binary to the shipped one.",
        },
      ],
    },
    {
      q: 'Why should the job that builds a pull request from an outside contributor have no access to signing secrets?',
      kind: 'security',
      choices: [
        {
          t: 'The job runs code the contributor controls, and that code can read whatever the job can',
          ok: true,
          why: 'The build scripts and tests in the pull request execute inside the job. So anything the job can read, that code can read too, and send elsewhere.',
        },
        {
          t: 'Outside contributors are legally barred from seeing binaries signed by the company',
          why: "The concern here is technical, and contracts don't come into it. It's about what untrusted code running in the job can reach.",
        },
        {
          t: 'Signing slows the job down, and pull-request builds should give fast feedback',
          why: 'Speed is a side issue. The exposure would exist even if signing took no time at all.',
        },
        {
          t: 'A secret is only at risk once it is written to the log, and review would catch that',
          why: 'Code in the job can send a readable secret out over the network (exfiltrate it), or hide it in an output file, without printing anything.',
        },
      ],
    },
    {
      q: 'Which arrangement best satisfies "no single person can produce a production-signed image"?',
      kind: 'arch',
      choices: [
        {
          t: 'Key in an HSM; signing needs two approvers besides the requester',
          ok: true,
          why: "The key can't be copied out, and using it takes agreement between separate people who each see the digest.",
        },
        {
          t: 'Key in an encrypted file whose password is known to two senior engineers',
          why: "Either engineer alone can decrypt the file and copy it. Two people knowing one password isn't dual control.",
        },
        {
          t: 'Key in the CI secret store, with merges to main requiring one reviewer',
          why: 'A CI administrator, or any code executed in the job, can read the secret without the reviewer ever being involved.',
        },
        {
          t: 'Key split into two halves kept in the same safe by the release engineer',
          why: 'One person with access to the safe holds both halves. Splitting a key helps only if the parts are under the control of different people.',
        },
      ],
    },
    {
      q: 'A team adopts a coding standard. Which adoption plan is most likely to still be working in two years?',
      kind: 'concept',
      choices: [
        {
          t: 'A checker in CI fails new violations; deviations are recorded with reasons',
          ok: true,
          why: "Automated enforcement doesn't depend on anyone's memory or mood. And because deviations are recorded, the exceptions stay visible and can be reviewed.",
        },
        {
          t: 'Every engineer reads the full standard once and reviewers enforce it from memory',
          why: "People can't reliably recall hundreds of rules. Enforcement then varies with the reviewer and the deadline.",
        },
        {
          t: 'The tool runs weekly and e-mails a report of all findings to the team list',
          why: 'A report that blocks nothing has to compete with every other e-mail. The findings pile up until the team ignores the report.',
        },
        {
          t: 'Apply the standard only to new files, leaving parsers and drivers written earlier alone',
          why: 'The older code that handles external input is where the standard matters most. If you exempt all of it, you lose the benefit.',
        },
      ],
    },
  ],
} satisfies Lesson;

export const TESTED = { GATE_BAD, GATE_FIXED };
