// eCTF preparation, lessons 4-6: reproducible builds and documentation, design review, readiness.
import { FRAMING } from './prep-a.ts';
import type { Lesson } from '../../core/types.ts';

const builds: Lesson = {
  id: 'ectf-prep-builds',
  title: 'Reproducible builds, testing and security documentation',
  minutes: 59,
  summary: `You'll set up a build anyone can repeat, plan tests for both kinds of requirement, and write an argument for each security requirement.`,
  skills: ['ectf-prep-repro-build', 'ectf-prep-security-argument', 'ectf-prep-negative-tests'],
  blocks: [
    `## Why a build has to be repeatable

When you deliver a design, it gets built on a clean machine, by someone else, from the repository alone. Now think about a build that only works on the laptop of the team member who set up the toolchain. On that clean machine it can fail in two ways.

It can stop, because a package has moved on. That's the better outcome, because at least you find out.

Or it can succeed and produce different firmware, because a newer compiler laid the code out differently. Then the timing-sensitive comparison you tested is no longer the code that ships.

That second case is why this matters for security. If a design can't be rebuilt identically, it hasn't been tested, because what was tested isn't what was delivered. This lesson covers the three things that close that gap: a reproducible build, tests for both kinds of requirement, and a written argument for each security requirement.`,
    FRAMING,
    `## What "reproducible" means

A build is **reproducible** when the same source and the same documented inputs give the same output on any machine. To get there you have to fix three things:

1. **The tools**: compiler, linker, vendor SDK, Python and its packages, each at an exact version.
2. **The inputs**: source at a known commit, and the provisioning parameters (device ID, secrets file).
3. **The environment**: no dependence on the builder's home directory, locale, clock or installed software.

Where do the secrets fit? They're an input, like the source. They aren't part of the tool. So given the same secrets file, two builds for the same device should be byte-identical, and that's a property you can test with a hash.`,
    {
      t: 'figure',
      caption:
        "A reproducible build as a function: the declared inputs on the left go through a container with pinned tools, and the same inputs give an image with the same SHA-256 hash on any machine. The layout is illustrative, not any year's exact pipeline.",
      svg: `<svg viewBox="0 0 700 230" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor" role="img" aria-label="Secrets file, source at a commit and device parameters feed a container with pinned tools, which produces an image whose hash is the same on every clean build">
<defs><marker id="ectf-b4-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<text x="16" y="24" fill="var(--muted)">Declared inputs</text>
<rect x="16" y="38" width="170" height="40" rx="6" fill="var(--copper-soft)" stroke="var(--copper)" stroke-width="1.5"/>
<rect x="16" y="98" width="170" height="40" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/>
<rect x="16" y="158" width="170" height="40" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/>
<text x="101" y="63" text-anchor="middle" fill="currentColor">Secrets file</text>
<text x="101" y="123" text-anchor="middle" fill="currentColor">Source at commit</text>
<text x="101" y="183" text-anchor="middle" fill="currentColor">Device parameters</text>
<rect x="260" y="48" width="190" height="140" rx="8" fill="var(--sunk)" stroke="currentColor" stroke-width="1.5"/>
<text x="355" y="90" text-anchor="middle" font-weight="600" fill="currentColor">Build container</text>
<text x="355" y="116" text-anchor="middle" fill="currentColor">pinned compiler,</text>
<text x="355" y="138" text-anchor="middle" fill="currentColor">SDK and Python tools</text>
<text x="355" y="164" text-anchor="middle" fill="var(--muted)">no clock, no paths</text>
<rect x="520" y="98" width="160" height="40" rx="6" fill="var(--ok-soft)" stroke="var(--ok)" stroke-width="1.5"/>
<text x="600" y="123" text-anchor="middle" fill="currentColor">Firmware image</text>
<text x="600" y="164" text-anchor="middle" fill="currentColor">same SHA-256</text>
<text x="600" y="184" text-anchor="middle" fill="currentColor">on every clean build</text>
<g fill="none" stroke="currentColor" stroke-width="1.5">
<path d="M186 58L256 90" marker-end="url(#ectf-b4-arrow)"/>
<path d="M186 118H256" marker-end="url(#ectf-b4-arrow)"/>
<path d="M186 178L256 146" marker-end="url(#ectf-b4-arrow)"/>
<path d="M450 118H516" marker-end="url(#ectf-b4-arrow)"/>
</g>
</svg>`,
    },
    `## How the example repositories do it

Here's how the three recent public examples fix their tools:

| Year | Build environment in the public example | Pinned components visible in the repository |
|---|---|---|
| 2024 | Nix (\`shell.nix\`) plus Poetry for the Python tooling | Analog Devices MSDK at tag \`v2023_06\`; Arm GCC, Python and a custom OpenOCD package from the Nix expression |
| 2025 | Docker (\`decoder/Dockerfile\`, based on \`ubuntu:24.04\`), plain venv and pip for host Python | MSDK tag \`v2024_02\`; \`gcc-arm-none-eabi\` from the distribution's packages |
| 2026 | Docker (\`firmware/Dockerfile\`, based on \`ubuntu:24.04\`), \`uv\` for host Python | TI MSPM0 SDK \`mspm0_sdk_2_06_00_05\`; TI Arm Clang \`ti-cgt-armllvm_4.0.3.LTS\` (not arm-none-eabi-gcc) |

In 2025 and 2026 the firmware is built by running the container. The repository and the secrets are mounted into it, and the device parameters are passed as environment variables: a decoder ID in 2025, and a PIN and a permission string in 2026.

So the whole build is one command, and somebody else runs it. Whatever your Dockerfile does when that command runs is your build.`,
    {
      t: 'code',
      lang: 'dockerfile',
      status: 'pseudo',
      caption:
        'An illustrative Dockerfile that shows you what to pin. The names and versions are placeholders, not a working recipe for any year.',
      code: `# Base image: a tag such as "ubuntu:24.04" can be re-published with updates.
# Pinning the digest fixes the exact image.
FROM ubuntu:24.04@sha256:<digest-you-recorded>

# Distribution packages: fix versions, or accept and record that they float.
RUN apt-get update && apt-get install -y --no-install-recommends \\
      make=<version> gcc-arm-none-eabi=<version> python3=<version> \\
    && rm -rf /var/lib/apt/lists/*

# Vendor SDK: fetch an exact tag and check its hash before using it.
RUN curl -L -o sdk.zip https://example.invalid/sdk/<exact-tag>.zip \\
    && echo "<sha256>  sdk.zip" | sha256sum -c - \\
    && unzip sdk.zip -d /opt/sdk

# Python tools: a lock file with hashes, not "pip install <name>".
COPY requirements.lock /tmp/
RUN pip install --require-hashes -r /tmp/requirements.lock

WORKDIR /work
ENTRYPOINT ["/work/build.sh"]`,
      explain: [
        {
          lines: '3',
          md: `A tag is a name that can move to a newer image. A digest names exactly one image. Pinning by digest is a trade-off: you get exactness, and you stop receiving base-image fixes. Decide it deliberately and document what you chose.`,
        },
        {
          lines: '6-8',
          md: `The compiler version decides code layout, inlining and timing. If you let it float, two builds a month apart may differ.`,
        },
        {
          lines: '11-13',
          md: `This checks the hash of the downloaded SDK before using it. If the download has changed or been corrupted, the build stops. Without the check, it would carry on and silently change your firmware.`,
        },
        {
          lines: '16-17',
          md: `A lock file records every Python dependency, including the ones your packages pull in themselves (the transitive ones). Why care about host Python? Because host tools generate the secrets, so their dependencies are part of the security-relevant build.`,
        },
      ],
    },
    {
      t: 'callout',
      kind: 'why',
      title: 'Why determinism is a security property',
      md: `A repeatable build can sound like a convenience for the team. It's a security property too, for three reasons.

- **What you tested is what you ship.** Constant-time code, stack layout and the placement of secrets all depend on the compiler.
- **Reviewability.** A reviewer can rebuild and confirm the binary matches the source, so nothing was added by hand.
- **Secrets hygiene.** When a build reads secrets only from one declared input, you can check that nothing else (debug keys, a developer's test PIN) reached the image.`,
    },
    `## Sources of non-determinism to remove

A build is **deterministic** when its output depends only on its declared inputs. These are the usual things that break that:

- Timestamps and build paths embedded in the binary (\`__DATE__\`, \`__TIME__\`, absolute paths in debug strings).
- Unpinned downloads during the build.
- File-system ordering. A wildcard that lists source files in a different order on another machine changes the link order.
- Random values generated at build time *outside* the secrets step. Randomness belongs in the secrets file, generated once from the operating system's cryptographic source. The firmware build then consumes it deterministically.
- Host-specific tools that happen to be on one developer's PATH.

How do you know you've removed them all? The check is mechanical. Build twice in fresh containers with the same secrets, and compare the SHA-256 hashes of the outputs. Then build once more on a second machine. Make that a routine job that keeps running, because a single check only tells you about that one day.`,
    `## Worked example: find and remove a difference

You can try the check on any PC with gcc. You don't need a board. Save this as \`stamp.c\`:`,
    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption: 'stamp.c: one source file that you can build with or without a compiled-in timestamp',
      code: String.raw`#include <stdio.h>

int main(void) {
#ifdef STAMP
    printf("firmware built %s %s\n", __DATE__, __TIME__);
#else
    printf("firmware 1.4.0\n");
#endif
    return 0;
}
`,
      explain: [
        {
          lines: '5',
          md: 'The compiler replaces `__DATE__` and `__TIME__` with the moment of compilation. So the string constant that ends up in the object file is different on every build.',
        },
        {
          lines: '7',
          md: 'Compare that with a version string that comes from the source (or from the commit). It is the same on every build of that commit.',
        },
      ],
    },
    `Now compile each variant twice, a second apart, and hash the object files. The \`a\` files are built with the timestamp and the \`b\` files without:

\`\`\`
gcc -std=c11 -DSTAMP -c -o a1.o stamp.c; sleep 1; gcc -std=c11 -DSTAMP -c -o a2.o stamp.c
gcc -std=c11         -c -o b1.o stamp.c; sleep 1; gcc -std=c11         -c -o b2.o stamp.c
sha256sum a1.o a2.o b1.o b2.o
\`\`\`

You should see two **different** hashes for \`a1.o\` and \`a2.o\`, and two **identical** hashes for \`b1.o\` and \`b2.o\`. That is what gcc 13 on Linux produced when this was checked. The hash values themselves depend on your compiler version, which is the point of pinning it.

Knowing that two builds differ is half the job. To find *where* they differ, compare them byte by byte with \`cmp -l a1.o a2.o\`, or dump the strings of each and \`diff\` them. The differing bytes are the time.

You can reproduce two more causes the same way:

- **Build path.** Copy \`stamp.c\` into two different directories and compile with \`-g\` in each. The hashes differ, because debug information records the directory. Adding \`-ffile-prefix-map=$PWD=.\` to both builds makes them equal.
- **A timestamp you cannot remove from the source.** Set the environment variable \`SOURCE_DATE_EPOCH\` to a fixed number of seconds. gcc then uses that instant for \`__DATE__\` and \`__TIME__\`, and the two \`-DSTAMP\` builds become identical. Set it from the commit time, not from the clock.

Both were checked with gcc 13. Other compilers (including the TI Arm Clang used in the 2026 example) have their own options, so test them; don't assume.`,
    {
      t: 'check',
      questions: [
        {
          q: 'Two gcc builds of the same commit, made with `-g` in two different checkout directories, hash differently. A string dump shows the only difference is the directory name. Which change makes them equal?',
          kind: 'code',
          choices: [
            {
              t: 'Set `SOURCE_DATE_EPOCH` from the commit time.',
              why: `That fixes the instant used for date and time macros. The difference here is a directory, which that variable doesn't touch.`,
            },
            {
              t: 'Add `-ffile-prefix-map=$PWD=.` to both builds.',
              ok: true,
              why: `Debug information records the build directory. Mapping it to a fixed prefix removes the one input that differed.`,
            },
            {
              t: 'Pin the base image of the container by its digest.',
              why: `Pinning the image fixes the tools, which were already the same here. The directory is a property of where the build ran.`,
            },
            {
              t: 'Remove `__TIME__` from every source file.',
              why: `No timestamp is involved in this difference, so removing one changes nothing about the directory recorded in the debug information.`,
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: 'Three builds, one odd hash',
      problem: `Three builds are made from the same commit and the same secrets file. A and B are built in fresh containers on machine 1. C is built on machine 2 by a teammate who ran the build script directly on their PC. The SHA-256 of A equals that of B; C's is different. Find the cause and decide what ships.`,
      steps: [
        {
          ask: 'What does A = B tell you, and what does it not tell you?',
          md: `The build is deterministic in that container on that machine: nothing like a timestamp is varying from run to run. It says nothing yet about other machines or other ways of running the build.`,
        },
        {
          ask: 'How do you find where A and C differ?',
          md: `Compare them byte by byte with \`cmp -l\`, then dump the strings of each and \`diff\` them, as in the example above. Suppose the strings diff shows two different compiler identification strings, and \`cmp\` shows that code bytes differ too.`,
        },
        {
          ask: 'What is the cause?',
          md: `C was built with whatever compiler is on the teammate's PATH, not the pinned one in the container. That's the "host-specific tools" item from the list of non-determinism sources. Different compilers lay out code differently, so the difference isn't confined to a version string.`,
        },
        {
          ask: 'What is the wrong fix, and what is the right one?',
          md: `Wrong: changing the pin to the teammate's compiler so their build matches. That changes the delivered firmware without re-running anything that was tested.

Right: build C the documented way, in the container, on machine 2. Now A, B and C should hash the same. If they do, the build is reproducible across both machines.`,
        },
        {
          md: `Record that hash in the test report, and run the functional and security suites on exactly that image. The firmware you tested and the firmware anyone else builds are now provably the same file.`,
        },
      ],
      takeaway: `Two equal hashes on one machine prove determinism there and nothing more. When a hash differs, find the differing bytes before changing anything, and fix the build so it uses its declared tools rather than moving the pins to match a stray one.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      md: `**A change to the build is a change to the firmware.** Pinning a tool, bumping an SDK tag or changing a compiler flag can change the image as much as editing the source. Before a re-pinned build goes onto your boards, run the full functional suite on it with one development board, and keep the last image that passed everything, with its hash, so you can go back in one step if the new one misbehaves.`,
    },
    {
      t: 'predict',
      q: `A team's secrets generator seeds a pseudo-random generator with the current time in seconds and derives all deployment keys from it. The build is perfectly reproducible given the secrets file. Is there a problem?`,
      choices: [
        {
          t: 'No: reproducibility was the goal, and the build is reproducible.',
          why: `Reproducibility is about the build. This question is about something else: how unpredictable the keys are to someone who wasn't there when they were made.`,
        },
        {
          t: 'Yes: every key follows from a seed with few plausible values.',
          ok: true,
          why: `Anyone who can estimate when the secrets were generated can try each second in that window and regenerate every key. Once the seed is guessable, the length of the keys doesn't matter.`,
        },
        {
          t: 'Yes: a time-based seed makes the firmware build non-deterministic.',
          why: `The seed is used once, in the secrets step. After that the secrets file is a fixed input and the build is deterministic. The weakness is somewhere else.`,
        },
      ],
      reveal: `Key material must come from the operating system's cryptographic random source (in Python, the \`secrets\` module or \`os.urandom\`). It must never come from a general-purpose generator or a clock.

When you review a design, this is why you read the secrets generator first. It's short, it's host code, and everything else depends on it.`,
    },
    `## Testing both kinds of requirement

With the build fixed, we can turn to what you test on it. Build the test plan from the requirements list you made in lesson 1, with one row per requirement. The style of test depends on the kind of requirement:

| Requirement type | Test style | Runs where |
|---|---|---|
| Functional | Positive tests at typical values and at each limit (maximum length, maximum count, timing bound) | Host-side script driving the device or a host build of the logic |
| Security | Negative tests: the input an insecure implementation would accept, and the check that state did not change | Same harness |
| Parsers and decision logic | Unit tests compiled for the host; long randomised input runs under a sanitizer build | Host only: fast, and repeatable |
| Build | Two clean builds compared by hash; image searched for strings and secrets that must not be present | CI |

Notice that the third row says "host only". That only works if you design the firmware for it. Keep protocol parsing and decision logic in plain C files with no hardware dependencies, behind a thin layer that talks to UART and flash.

That logic then compiles with \`gcc\` on a PC. There, a test takes milliseconds, and tools such as AddressSanitizer and UndefinedBehaviorSanitizer catch memory errors that the microcontroller would silently survive.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Common mistake: the test build is not the delivered build',
      md: `Here's how it happens. A team tests with debug printing enabled and optimisation off, then delivers a release build.

The release build has different timing and a different stack layout. Sometimes it also has a debug command that was supposed to be compiled out but was guarded by the wrong macro.

Run the full test suite, including the search for leftover strings, against the exact image you will hand over.`,
    },
    `## Writing a security argument

Tests show that particular inputs are refused. They don't explain why every input would be. For that, the design document contains a short, fixed-form **security argument** for each security requirement.

Reviewers read these first. Writing them is also the most reliable way to find your own gaps. Each argument has six parts:

| Part | Content |
|---|---|
| **Claim** | The requirement, by ID, in one sentence. |
| **Assumptions** | What the adversary can and cannot do; what the hardware is relied on for. |
| **Mechanism** | What in the design enforces it: which key, which check, in which function, on which device. |
| **Why it holds** | A few sentences walking each interface from the threat model and saying why the claim survives it. |
| **Evidence** | Test IDs (negative tests named), and code locations. |
| **Residual risk** | What is not covered, stated plainly. |

### Worked example: an argument for a replay requirement

Here is a complete argument for a door reader and its credential. As you read it, check that each part does its job from the table above.

> **S2. A recorded unlock exchange cannot be used to unlock later.**
> *Assumptions:* the adversary can record and inject all traffic between credential and reader; cannot read either device's flash.
> *Mechanism:* the reader generates a 16-byte nonce from the hardware random number generator for each attempt (\`reader_begin()\`); the credential returns HMAC-SHA-256 over (reader ID, credential ID, nonce, command) under the pairing key; the reader accepts one response per nonce and discards the nonce on any outcome, including timeout.
> *Why it holds:* a recorded response is bound to a nonce the reader will not issue again except with negligible probability; a response to a different reader fails because the reader ID is in the MAC.
> *Evidence:* tests T-S2-1 (same response twice), T-S2-2 (response after timeout), T-S2-3 (response captured from reader B presented to reader A); \`reader.c\` lines 80 to 140.
> *Residual risk:* depends on the random number generator's quality; start-up self-test T-RNG-1 only detects gross failure. Relay of a live exchange is out of scope per the specification.

Sometimes you'll sit down to write one of these and find you can't fill in "Mechanism" or "Evidence". When that happens, the argument has found a hole in the design. That is its purpose.`,
    {
      t: 'check',
      questions: [
        {
          q: 'A draft argument for "S4. A recorded command cannot be executed again" says under Mechanism: *"All messages are encrypted with AES-GCM, so replay is impossible."* What should a reviewer flag?',
          kind: 'security',
          choices: [
            {
              t: 'AES-GCM is too weak; the mechanism should name a 256-bit key.',
              why: `Key length isn't the issue. A recorded message is replayed exactly as it was sent, so the strength of the cipher never comes into it.`,
            },
            {
              t: 'Encryption gives no freshness; the freshness check is missing.',
              ok: true,
              why: `A recorded AEAD message still decrypts and verifies when resent. The mechanism must name the counter or nonce check, the stored state it compares against, and the function that does it.`,
            },
            {
              t: 'Nothing, provided the Evidence part lists a test where a tampered message is refused.',
              why: `A tampering test shows integrity, a different property. A replayed message isn't tampered with, so that test would pass on a design that accepts replays.`,
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Why write the argument before the code is finished',
      md: `If you write the argument afterwards, it describes the code. If you write it first, it specifies the code: the mechanism paragraph becomes the function's contract, and the evidence line becomes the test list.

There's also the cost. Writing it takes an hour. Finding the same gap in the final week costs a redesign.`,
    },
    {
      t: 'exercise',
      prompt: `Write the security argument (all six parts) for this requirement of a storage device: *"S2. No more than 3 PIN guesses can be made between successful unlocks, including across resets and loss of power."* Assume the adversary controls the serial port and the power supply but cannot write the flash directly.`,
      hints: [
        `The adversary controls power. Picture a naive design that compares the PIN first and updates the count afterwards. At which moments during an attempt would losing power help the adversary?`,
        `Your mechanism part needs three things: where the counter is stored, when it's changed relative to the comparison, and what happens if storing it fails.`,
        `Evidence means named negative tests. One of them has to involve removing power in the middle of an attempt.`,
      ],
      solution: `Here is one complete argument. Compare yours with it part by part.

**Claim** S2: at most 3 guesses between successful unlocks, across resets and power loss.

**Assumptions**: the adversary sends arbitrary serial input and can cut power at any instant; cannot write flash except through the firmware; flash retains a completed write.

**Mechanism**: a failed-attempt counter is stored in flash. \`try_unlock()\` refuses if the counter is 3 or more. Otherwise it increments and commits the counter **before** comparing the PIN, and resets it only after a successful comparison. If the counter write fails, the attempt is refused. The comparison is constant-time.

**Why it holds**: every evaluation of a guess is preceded by a committed increment. So cutting power at any later point leaves the attempt charged, and cutting power earlier means no guess was evaluated. A reset does not affect flash. The serial port offers no other command that evaluates or reveals the PIN (see S5).

**Evidence**: T-S2-1 fourth guess refused even when correct; T-S2-2 reset between guesses does not restore attempts; T-S2-3 power removed after each guess, counter still reaches 3; T-S2-4 injected flash-write failure causes refusal; \`auth.c\` \`try_unlock()\`.

**Residual risk**: an honest user who loses power during a correct attempt loses one attempt. Flash wear from the counter is bounded by the lock-out. Fault injection on the comparison itself is not addressed.

The order in the mechanism is what answers the power question: charge for the attempt first, then evaluate it. Scenario 1 has you implement and test exactly this.`,
    },
    `## A harder case: a build parameter that is a secret

In the 2026 example flow, the PIN reaches the firmware build as an environment variable. Think about what that implies in general, for any design where a secret is a build input.

The value passes through several places on its way: shell history, container logs, CI configuration, and any generated header left in the build directory. Your build script decides three things about it: whether it's echoed, whether the generated header is deleted, and whether the PIN is stored in the image as given or transformed first.

So trace it. Write down the path a secret takes from the secrets step to the flash image, as a list of files and processes. For each one, say who can read it and when it is erased. Then add a test that searches the build output directory and the final image for the literal value.`,
    {
      t: 'worked',
      title: 'Tracing a PIN from build input to image, and closing the leaks',
      problem: `A course-written design receives its PIN as a build-time environment variable. Its build script prints every variable to the build log, writes the PIN into a generated header \`pin.h\` in the build directory, and the firmware stores the PIN as given and compares the entered PIN against it. Close the leaks without breaking the PIN check.`,
      steps: [
        {
          ask: 'Where does the value go between the secrets step and the flash image?',
          md: `Four places: wherever the variable is set (a shell or the CI configuration), the build log (because the script prints it), \`pin.h\` in the build directory, and the image itself. For each, write down who can read it and when it's erased. Right now, the log and the header are never erased.`,
        },
        {
          ask: 'Which leaks can be closed without changing the firmware at all?',
          md: `Stop the script printing variables, and delete \`pin.h\` once the image is built. Neither changes a byte of the image, so neither can break a functional test. Confirm that by comparing image hashes before and after.`,
        },
        {
          ask: 'The image holds the PIN as given. What should it hold instead?',
          md: `A salted hash from a deliberately slow function, as lesson 2 suggested. The firmware hashes the entered PIN the same way and compares the results in constant time. This one does change the image, and the PIN check with it.`,
        },
        {
          ask: 'Which functional requirement is most at risk from that change?',
          md: `The time limit on the operation. A deliberately slow hash adds time to every PIN check, and real specifications give each operation a maximum time. Measure the check on the target board, and choose the hash's cost setting so the slowest operation that checks a PIN stays inside its limit with margin. Then re-run the timed tests.`,
        },
        {
          md: `Verify: the correct PIN still unlocks and a wrong one is refused; every timed test passes; and a search of the build output directory and the final image for the literal PIN finds nothing.`,
        },
      ],
      takeaway: `Trace a secret through every file and process it touches. Close the leaks that don't change the image first, then make the one that does, and check it against the functional limits it could push past.`,
    },
    {
      t: 'refs',
      items: [
        {
          title: 'MITRE eCTF 2024 insecure example (Nix + Poetry build)',
          url: 'https://github.com/mitre-cyber-academy/2024-ectf-insecure-example',
        },
        {
          title: 'MITRE eCTF 2025 insecure example (Docker build)',
          url: 'https://github.com/mitre-cyber-academy/2025-ectf-insecure-example',
        },
        {
          title: 'MITRE eCTF 2026 insecure example (Docker build)',
          url: 'https://github.com/ectfmitre/2026-ectf-insecure-example',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'Which statement about the public example builds is correct?',
      kind: 'concept',
      choices: [
        {
          t: 'The 2026 example compiles with TI Arm Clang inside Docker.',
          ok: true,
          why: `The 2026 Dockerfile installs the TI MSPM0 SDK and the TI Arm Clang toolchain. It doesn't use arm-none-eabi-gcc.`,
        },
        {
          t: 'The 2025 example builds with Nix and Poetry.',
          why: `Nix and Poetry were the 2024 arrangement. The 2025 repository provides a Dockerfile, and uses venv and pip for host Python.`,
        },
        {
          t: 'The 2024 example builds in a Docker container based on Ubuntu 24.04.',
          why: `That base image appears in the 2025 and 2026 Dockerfiles. The 2024 example used a Nix shell.`,
        },
      ],
    },
    {
      q: 'Two clean builds from the same commit and the same secrets file give different hashes. Which is the least likely cause?',
      kind: 'concept',
      choices: [
        {
          t: 'A build timestamp compiled into the image.',
          why: `This is one of the most frequent causes, because the date and time macros change on every build.`,
        },
        {
          t: 'An unpinned compiler package that was updated between builds.',
          why: `This is a likely cause. A different compiler version commonly produces different code from identical source.`,
        },
        {
          t: 'The use of a signature scheme in the update format.',
          ok: true,
          why: `Having signature-verification code in the firmware doesn't make the build vary. (Signing the output with a randomised scheme does change the signature bytes, which is why you compare hashes before signing.)`,
        },
      ],
    },
    {
      q: 'Why keep protocol parsing in hardware-independent C files?',
      kind: 'arch',
      choices: [
        {
          t: 'It makes the firmware image smaller, because the linker can discard unused hardware code.',
          why: `How you organise the files doesn't noticeably affect the size of the image.`,
        },
        {
          t: 'It can be compiled and tested on a PC, under sanitizers.',
          ok: true,
          why: `A host build can run thousands of malformed inputs per second, and it reports out-of-bounds accesses that a microcontroller wouldn't.`,
        },
        {
          t: 'The vendor SDK requires protocol code to be kept apart from its drivers.',
          why: `No SDK imposes this. It's a design choice you make, and you make it for testability.`,
        },
      ],
    },
    {
      q: 'In a security argument, what belongs under "residual risk"?',
      kind: 'concept',
      choices: [
        {
          t: 'Nothing: a design that meets its requirements has no residual risk left to state.',
          why: `Every design rests on assumptions. If you claim there are none, a reviewer concludes that nobody examined the limits.`,
        },
        {
          t: 'What the mechanism does not cover, and the assumptions that might turn out not to hold.',
          ok: true,
          why: `Stating the limits makes the argument credible. It also tells your team where further work would go.`,
        },
        {
          t: 'The tests that currently fail, with a plan for fixing each after hand-over.',
          why: `A failing test is a defect, and you fix defects before hand-over. It isn't a risk the team has chosen to accept.`,
        },
      ],
    },
    {
      q: "A secrets generator uses Python's `random` module to produce keys. What should a reviewer conclude?",
      kind: 'security',
      choices: [
        {
          t: 'It is fine as long as each key is 256 bits long, because that length cannot be searched.',
          why: `A longer output doesn't add unpredictability. The generator's internal state determines every bit it produces, however many bits you ask for.`,
        },
        {
          t: 'The keys are predictable in principle; use the OS cryptographic source.',
          ok: true,
          why: `General-purpose generators are built for statistical quality and speed. Their state can be reconstructed, or guessed from the seed.`,
        },
        {
          t: 'It is fine because the secrets file is never published, so nobody sees the generator output.',
          why: `If the keys are predictable, someone can regenerate them without ever seeing the file.`,
        },
      ],
    },
  ],
};

const review: Lesson = {
  id: 'ectf-prep-review',
  title: 'Reviewing a design for weaknesses',
  minutes: 101,
  summary: `You'll learn a structured method: list the interfaces, check each one against a catalogue of weakness classes, and record each finding with a defence and a test.`,
  skills: ['ectf-prep-design-review', 'ectf-prep-negative-tests'],
  blocks: [
    `## Why a review needs a method

Your design passes all its tests. Can it still fail a security requirement? Yes, and a **design review** is the search for the places where it does. You do it before hand-over, because afterwards the design is examined by people whose only job is to find those places.

The obvious way to review is to reread your own code from top to bottom. That finds little, because an author reads what they meant to write.

So a review needs a method that doesn't depend on inspiration. The method here has two fixed lists: places to look, and things to look for. Check every place against every thing (the cross product of the two lists) and you have your work plan.`,
    FRAMING,
    {
      t: 'callout',
      kind: 'security',
      title: 'Scope of this lesson',
      md: `This lesson teaches the method as something a design team applies to **its own** system, so that weaknesses are fixed before hand-over. The practice targets are the course's intentionally vulnerable simulations.

For each weakness class you get four things: the class, how a reviewer recognises it, the defence, and the test that proves the defence.

Apply the method only to systems you built, own, or are explicitly authorised to assess.`,
    },
    `## Step 1: list the interfaces

The first list is the places to look. Take the block diagram and the threat model from lesson 2 and list every interface, whether or not you think it matters. For each interface, the table gives the questions to answer before you review it.

| Interface | Questions to answer before reviewing it |
|---|---|
| **Hardware debug port** (SWD/JTAG) | Is it enabled in the delivered configuration? What can be read or written through it? Who decides that: you, or a supplied bootloader? |
| **Serial console / host protocol** | Every command, every argument, every response and error string. |
| **Buses between devices** (I2C, UART, SPI, radio) | Every message type, in both directions; who can observe and who can inject. |
| **Update path** | What is accepted, what is checked, when, and by which code. |
| **Stored data** | Every item in flash: format, who writes it, who believes it when it is read back. |
| **Build and provisioning** | What goes into the image; where secrets come from. |
| **Physical** | Timing, power, reset, and what an owner of the board can do to it. |`,
    {
      t: 'check',
      questions: [
        {
          q: 'At boot, a device reads a "number of files" value from flash and loops that many times over a fixed table of 8 entries. In which row of the interface list does a reviewer examine that value?',
          kind: 'arch',
          choices: [
            {
              t: 'Serial console, because files are created through console commands.',
              why: `The console is how the value was first produced, but the code in question reads it back from flash at boot. Ask who could have written that flash.`,
            },
            {
              t: 'Stored data.',
              ok: true,
              why: `The value is read back from flash and then believed. The stored-data row asks exactly who writes each item and who trusts it when it's read back, so it's where the loop bound gets checked against 8.`,
            },
            {
              t: 'Build and provisioning, because the table size of 8 is fixed at build time.',
              why: `The table size is fixed and known; the count read at boot is not. The risk is in the value read from storage, not in the constant.`,
            },
          ],
        },
      ],
    },
    `## Step 2: check each interface against the catalogue

The second list is the things to look for. A **weakness class** is a category of error that you can learn to recognise, such as "missing authentication". Eight classes cover most findings in designs of this size.

Each entry below answers the same four questions: what the class is, how you recognise it, how you defend against it, and how you verify the defence. You've met most of the defences in lessons 2 and 3. What's new here is the recognising.

### 1. Missing or weak authentication
**Class.** An operation that should need proof of identity needs none, or needs something guessable or constant.

**Recognise it.** List the handlers. For each one, find the line that checks authentication. A handler with no such line is a finding. Then look for three more things: constant credentials in the source or image, secrets shared by every device, and comparisons that exit at the first mismatch.

**Defence.** One authentication gate that every sensitive handler passes through; per-device secrets; constant-time comparison; attempt limiting that survives reset.

**Verify.** Call every sensitive operation without authenticating, and require a refusal each time. Measure the response time, and show it doesn't depend on how many leading characters of a guess are right.

### 2. Cryptographic implementation flaws
**Class.** The primitive is sound and its use is not.

**Recognise it.** Find every call into the crypto library. For each, write down the key, where the nonce or IV comes from, and what is authenticated. These are the flags to look for:
- a constant or reset-to-zero nonce;
- encryption with no tag;
- a tag that is computed but not compared, or compared after the plaintext is used;
- an ignored return value;
- a hash or CRC standing in for a MAC;
- keys or seeds from a non-cryptographic generator;
- home-made constructions.

**Defence.** AEAD with a nonce that provably never repeats per key; verify before use; check every return value; keys from a cryptographic source via a KDF.

**Verify.** Capture two outputs and confirm the nonces differ, including across a reset. Then flip one bit of the ciphertext, of the tag and of the header in turn. Each must be refused.

### 3. Insecure communication protocols
**Class.** Each message is fine alone, and the conversation is not.

**Recognise it.** Draw the message sequence. Then ask five questions of each message. Can it be repeated later? Sent to a different device? Reflected back to its sender? Presented as a different message type? Is every field that affects behaviour inside the authenticated data?

**Defence.** Freshness (a counter or a verifier nonce); identities, direction and type bound into the authenticated data; separate keys per pair and per direction.

**Verify.** Take a valid message and replay it, redirect it, reflect it and re-type it. All four must be refused.

### 4. Memory-safety defects
**Class.** Input causes a read or write outside the intended object.

**Recognise it.** Go to every trust boundary and find where a length or index from the message is used. These are the flags:
- a copy whose size comes from the message;
- a fixed buffer filled until a terminator;
- arithmetic on lengths before the bounds check (it can wrap);
- an index used before it is range-checked, especially a signed one;
- \`printf\`-style calls whose format string is input.

**Defence.** Validate the length and index against the destination before use. Reject over-long input; don't truncate it. Do the arithmetic in a way that cannot wrap. Use constant format strings. Compiler stack protection is a second line of defence, not the first.

**Verify.** Boundary tests at maximum, maximum plus one, zero and the largest representable value. Also a long randomised run of the host-compiled parser under sanitizers.

### 5. Access-control gaps
**Class.** The requester is authenticated and is allowed more than the policy says.

**Recognise it.** Write out the permission table from the specification. For each handler, find where the table is consulted. The flags: checks present in some handlers only; the permission taken from the request; a check on one field while another field selects the object.

**Defence.** Default deny; one authorisation function, called immediately before the operation, on the device that owns the object.

**Verify.** For each role and each operation it should not have, attempt it. Require a refusal with no state change.

### 6. Insecure bootloaders and update paths
**Class.** Unauthorised or outdated code can be installed or run.

**Recognise it.** Trace an update from its first byte to the first instruction executed. The flags:
- integrity by CRC or unkeyed hash;
- the signature checked after writing over the running image;
- the version outside the signed data, or compared non-strictly;
- verification at install only;
- a recovery or "force" path with weaker checks.

**Defence.** A signature over header and image, verified by immutable code before use and at every boot; a monotonic minimum version (one that only ever goes up); two slots or a resumable loader.

**Verify.** Use the negative tests of lesson 3, section 4.

### 7. Leftover debug features
**Class.** Something built for development is still reachable.

**Recognise it.** Search the delivered image for strings. Search the image, not the source. Look for commands that aren't in the specification, verbose errors, test credentials, and conditional compilation that depends on a macro the release build might define.

**Defence.** Remove the feature; disabling it isn't enough. Have one release configuration that is the only one ever tested. Run an automated check of the image for forbidden strings.

**Verify.** Every command not in the specification is refused, and the string search of the final image is clean.

### 8. Physical exposure
**Class.** The adversary holds the board.

**Recognise it.** Ask four questions. What is readable through the debug port and from the flash? Are secrets in the image in clear? Does timing, a reset, or loss of power at a chosen moment change a security decision? Would a single skipped instruction turn a refusal into an acceptance?

**Defence.** Lock or disable debug access as the platform and rules allow. Don't store what you can derive or avoid. Charge counters before the operation. Handle secrets in constant time. Where fault injection is in scope, use redundant checks on the critical decision.

**Verify.** Review the delivered configuration. Run power-loss tests around every state update. Take timing measurements. Fault-injection resistance can be argued and partly simulated, and if you cannot test it you list it honestly as residual risk.`,
    {
      t: 'figure',
      caption:
        'The review plan as a grid: seven interfaces down the side, eight weakness classes across the top, and every cell a question that needs an answer. The marked cell is where the sample finding R-07 in step 3 comes from; the empty cells are illustrative.',
      svg: `<svg viewBox="0 0 700 330" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor" role="img" aria-label="A grid of seven interfaces by eight weakness classes; each cell is one question in the review plan">
<text x="412" y="20" text-anchor="middle" fill="var(--muted)">Weakness class</text>
<text x="209" y="42" text-anchor="middle" font-weight="600" fill="currentColor">1</text>
<text x="267" y="42" text-anchor="middle" font-weight="600" fill="currentColor">2</text>
<text x="325" y="42" text-anchor="middle" font-weight="600" fill="currentColor">3</text>
<text x="383" y="42" text-anchor="middle" font-weight="600" fill="currentColor">4</text>
<text x="441" y="42" text-anchor="middle" font-weight="600" fill="currentColor">5</text>
<text x="499" y="42" text-anchor="middle" font-weight="600" fill="currentColor">6</text>
<text x="557" y="42" text-anchor="middle" font-weight="600" fill="currentColor">7</text>
<text x="615" y="42" text-anchor="middle" font-weight="600" fill="currentColor">8</text>
<text x="16" y="72" fill="currentColor">Debug port</text>
<rect x="180" y="52" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="238" y="52" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="296" y="52" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="354" y="52" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="412" y="52" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="470" y="52" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="528" y="52" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="586" y="52" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<text x="16" y="102" fill="currentColor">Serial console</text>
<rect x="180" y="82" width="58" height="30" fill="var(--warn-soft)" stroke="var(--warn)" stroke-width="1.5"/>
<rect x="238" y="82" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="296" y="82" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="354" y="82" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="412" y="82" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="470" y="82" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="528" y="82" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="586" y="82" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<text x="16" y="132" fill="currentColor">Buses</text>
<rect x="180" y="112" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="238" y="112" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="296" y="112" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="354" y="112" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="412" y="112" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="470" y="112" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="528" y="112" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="586" y="112" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<text x="16" y="162" fill="currentColor">Update path</text>
<rect x="180" y="142" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="238" y="142" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="296" y="142" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="354" y="142" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="412" y="142" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="470" y="142" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="528" y="142" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="586" y="142" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<text x="16" y="192" fill="currentColor">Stored data</text>
<rect x="180" y="172" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="238" y="172" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="296" y="172" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="354" y="172" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="412" y="172" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="470" y="172" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="528" y="172" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="586" y="172" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<text x="16" y="222" fill="currentColor">Build, provisioning</text>
<rect x="180" y="202" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="238" y="202" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="296" y="202" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="354" y="202" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="412" y="202" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="470" y="202" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="528" y="202" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="586" y="202" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<text x="16" y="252" fill="currentColor">Physical</text>
<rect x="180" y="232" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="238" y="232" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="296" y="232" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="354" y="232" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="412" y="232" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="470" y="232" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="528" y="232" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<rect x="586" y="232" width="58" height="30" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
<text x="238" y="102" text-anchor="middle" fill="currentColor">R-07</text>
<text x="16" y="292" fill="var(--muted)">1 authentication, 2 crypto use, 3 protocols, 4 memory safety,</text>
<text x="16" y="314" fill="var(--muted)">5 access control, 6 boot and update, 7 debug leftovers, 8 physical</text>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'An update handler writes the incoming image into the running slot and then calls the signature check. Which catalogue class is the reviewer looking at?',
          kind: 'security',
          choices: [
            {
              t: 'Insecure bootloaders and update paths, because of the order of steps.',
              ok: true,
              why: `"Signature checked after writing over the running image" is one of that class's flags. A forged or broken image has already replaced the good one by the time anything objects.`,
            },
            {
              t: 'Cryptographic implementation flaws, because a signature check is a crypto call.',
              why: `The signature check itself may be perfectly sound. The fault is in where it sits in the update sequence, which another class covers.`,
            },
            {
              t: 'Memory-safety defects, because an image is written into flash memory.',
              why: `Memory safety is about reads and writes outside the intended object. This write lands exactly where the code meant it to; the problem is that it happens before the check.`,
            },
          ],
        },
        {
          q: 'A user who has logged in with read permission for group A sends `WRITE` with `group = A` and `file = 5`. The handler checks write permission for the `group` field, but file 5 belongs to group B. Which class is this?',
          kind: 'security',
          choices: [
            {
              t: 'Missing or weak authentication, since the user should not have got this far.',
              why: `The user really did log in, and the device knows who they are. The question is what that identity is allowed to do.`,
            },
            {
              t: 'Insecure communication protocols, because the message fields can be altered.',
              why: `The user wrote these fields themselves, through a legitimate session. No message was replayed, redirected or altered in transit.`,
            },
            {
              t: 'An access-control gap.',
              ok: true,
              why: `The check looks at one field while another field selects the object, which is one of the listed flags for access-control gaps. The permission has to be checked against the group that owns the file actually being written.`,
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'safe',
      md: `**Running the physical tests on your own boards.** The verification steps for class 8 include removing power around every state update. Repeatedly cutting power during flash writes is meant to find designs that corrupt their own state, and it can leave a test board with damaged stored data. Do it on a development board you can reflash, with a known-good image ready, and switch the supply off rather than pulling wires from a live board.

Keep the method within its scope: your own design, the course simulations, or a system you are explicitly authorised to assess.`,
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Common mistake: reviewing the source instead of the image',
      md: `The source says the debug command is inside \`#ifdef DEBUG\`, and it's tempting to stop there. But the image is what you deliver, so inspect the built artefact: its strings, its size, its sections.

If the source and the image disagree, the image is right about what you shipped.`,
    },
    `## Step 3: record findings

Once you've found something, you have to write it down in a way a teammate can use. A finding nobody can act on isn't worth writing down. Use one fixed form for every finding. The table shows the fields, with a sample finding filled in for the first four:

| Field | Content |
|---|---|
| **ID and title** | R-07: Failed-attempt counter is lost on reset |
| **Interface** | Serial console, power |
| **Class** | Missing or weak authentication (attempt limiting) |
| **Requirement affected** | S2 |
| **Observation** | What the design does, with the code location. Factual; no narrative. |
| **Consequence** | Which requirement fails and under which adversary capability. |
| **Severity** | High / medium / low, with the reason. |
| **Recommended defence** | The design change. |
| **Verification** | The test that will fail now and pass after the fix. |

How do you decide severity? Rank findings by which security requirement is defeated and how little capability it takes. A finding that defeats a requirement using only the serial port outranks one that needs the board opened.`,
    {
      t: 'check',
      questions: [
        {
          q: 'Two findings are open with time to fix one before hand-over. F-a: replaying a recorded serial command defeats S1. F-b: reading the flash of an opened board reveals a key, defeating S3. Neither has a fix yet. Which goes first, and why?',
          kind: 'security',
          choices: [
            {
              t: 'F-b: a leaked key is worse than one command.',
              why: `The rule ranks by which requirement falls and how little capability it takes, not by how alarming the result sounds. Compare what each attacker needs.`,
            },
            {
              t: 'F-a, because it needs nothing beyond the serial port.',
              ok: true,
              why: `Anyone with the normal interface can carry out F-a, while F-b needs the board opened and its flash read. Less capability needed means higher severity.`,
            },
            {
              t: 'Either, since both defeat a security requirement and so carry the same severity.',
              why: `Both are real findings, but severity also weighs the adversary capability each one needs. That is what separates them here.`,
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: 'Writing up a reflection finding that a teammate can fix',
      problem: `Reviewing a course-written two-device design, you notice that device A and device B authenticate bus messages with a MAC under one pairwise key, over (type, counter, payload). Each device keeps a counter for the messages it receives. Both directions use the same key and the same layout. Turn this into a finding in the step 3 form, and choose a fix that keeps the two devices talking.`,
      steps: [
        {
          ask: 'Which interface and which class?',
          md: `Interface: the bus between devices. Class: insecure communication protocols. Each message is fine alone; the conversation is not, because nothing in the authenticated data says which way a message was going.`,
        },
        {
          ask: 'What exactly is the observation, and what is the consequence?',
          md: `*Observation:* the receive handler verifies the MAC under the pairwise key over (type, counter, payload); the same key and layout are used for A to B and B to A. *Consequence:* a message A sent to B can be captured and sent back to A. Its MAC is valid under the same key, and A's counter for messages *from B* is a separate value, so the reflected counter can pass too. A then acts on its own message as if B had sent it.`,
        },
        {
          ask: 'How severe is it?',
          md: `Rank by capability: it needs only the ability to observe and inject on the bus. If the threat model gives the adversary that (lesson 2 told you to record whether it does), no board has to be opened. That puts it near the top.`,
        },
        {
          ask: 'Which defence, and what does it risk breaking?',
          md: `Bind the direction into the authenticated data (the sender and receiver IDs), or use separate keys per direction, as the catalogue's defence for class 3 says. Either changes the message format on **both** devices, so they must be updated together. An A built with the fix and a B without it will reject each other's messages.`,
        },
        {
          md: `*Verification:* capture a message from A to B and inject it back into A: refused. Then the functional suite for every exchange between A and B, run on both updated images: passes. Record both in the finding, so it is closed only when the negative test fails before the fix and passes after, and the functional tests pass throughout.`,
        },
      ],
      takeaway: `A finding is useful when a teammate can act on it: interface, class, a factual observation, the consequence and the adversary it needs, a defence, and a test. Check what the defence touches, because a format change on one side only breaks the system.`,
    },
    `## Practice on the course simulations

Now you can try the method. Each widget below is an intentionally vulnerable simulation written for this course.

Your task is the same for each one. Identify the **interface** and the **class**. Then write the finding in your notebook, in the form above, including the defence and the verification test.`,
    {
      t: 'widget',
      name: 'vuln-device',
      props: { device: 'debug-backdoor' },
      title: 'Practice 1: a serial console',
      caption:
        'This is a simulated device. List its commands the way step 1 says. Which catalogue class applies, and what would the image-inspection test have shown before delivery?',
    },
    {
      t: 'widget',
      name: 'firmware-inspector',
      props: { image: 'lockbox' },
      title: 'Practice 2: the delivered image',
      caption:
        'This is a synthetic firmware image bundled with the course. Review it as you would your own release artefact. What is in it that a requirement says must not be recoverable?',
    },
    {
      t: 'predict',
      q: `A PIN check compares the entered PIN with the stored one byte by byte and returns at the first difference. The console prints only "denied" either way. Does the device reveal anything about the PIN?`,
      choices: [
        {
          t: 'No: the console prints the same text for every wrong PIN, whatever was typed.',
          why: `The text is identical, that's true. But think about what else about the response differs between a guess whose first digit is right and one whose first digit is wrong.`,
        },
        {
          t: 'Yes: response time depends on how many leading bytes match.',
          ok: true,
          why: `An early exit does less work the sooner the mismatch occurs. So the response time carries information about the position of the first wrong byte.`,
        },
        {
          t: 'Only if the attacker can read the flash.',
          why: `Reading flash would be a different weakness. This one needs nothing more than the ability to send guesses and measure the responses.`,
        },
      ],
      reveal: `This is class 1 seen through class 8: an authentication check whose **duration** is an output. The console text says nothing, but the time taken does.

The defence has two parts. The comparison always processes every byte and combines the differences, so it takes the same time wherever the first mismatch is. And an attempt limit means few measurements are possible.

The test is statistical. Time many guesses with the first mismatch at different positions, and show that the distributions are indistinguishable. Try it below with the defence off, then on.`,
    },
    {
      t: 'widget',
      name: 'timing-attack',
      props: { defence: 'none' },
      title: 'Practice 3: comparison time as an output',
      caption:
        'This shows simulated comparison timing. Observe the signal, then switch the defence to constant-time and confirm that it disappears. Record the measurement you would use as the verification test.',
    },
    {
      t: 'worked',
      title: 'What a timing leak is worth, and why both defences are needed',
      problem: `A course-written device checks a 6-digit PIN with an early-exit comparison, as in the prediction above. Work out how many guesses the leak saves an attacker, what each of the two defences does about it, and how to check that fixing it leaves the PIN check working.`,
      steps: [
        {
          ask: 'With no leak and no attempt limit, how many guesses can a search need?',
          md: `Each digit has 10 values, so there are 10^6 = **1,000,000** possible PINs. In the worst case a search needs all of them.`,
        },
        {
          ask: 'With the timing leak, how many does it need?',
          md: `The response time shows whether the current digit is right, so the digits can be found one at a time: at most 10 tries for each of 6 positions, 6 × 10 = **60** guesses. Each may have to be repeated a few times to average out noise, but that multiplies 60, not 1,000,000.`,
        },
        {
          ask: 'What does a persistent limit of 3 attempts do to either number?',
          md: `It caps both at 3. Three guesses can't search 1,000,000 PINs, and three timing measurements can't recover six digits. But an attempt limit that a reset clears gives the attacker 3 more per reset, and then the 60-guess search is back.`,
        },
        {
          ask: 'So which fix, and what has to keep working?',
          md: `Both, as the defence for class 1 says: a comparison that always processes every byte, and an attempt limit that survives reset. After the change, the correct PIN must still unlock first time, a wrong PIN must still be refused, and every timed functional test must still pass, because a constant-time comparison takes the longest path every time.`,
        },
        {
          md: `Verification for the finding: timing distributions for guesses whose first mismatch is at different positions are indistinguishable, and the fourth attempt is refused even after a reset. Run those alongside the functional suite on the delivered image.`,
        },
      ],
      takeaway: `A leak that reveals one digit at a time turns a 1,000,000-guess search into about 60. Constant time removes the leak, a persistent limit removes the guesses, and the functional tests confirm the legitimate user notices neither.`,
    },
    {
      t: 'widget',
      name: 'stack-smash',
      props: { mitigation: 'none' },
      title: 'Practice 4: a fixed buffer at a trust boundary',
      caption:
        'This is a simulated stack frame. See what an over-long input overwrites. Then enable the bounds-check mitigation, and state the boundary test (maximum, maximum plus one) that verifies it.',
    },
    {
      t: 'widget',
      name: 'integer-overflow',
      props: { challenge: 'length-check' },
      title: 'Practice 5: arithmetic before the check',
      caption:
        'Here a length check does its arithmetic in a fixed width. Find the kind of input that passes the check and still exceeds the buffer, then write the check so that it cannot wrap.',
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Why review by interface and class instead of by file',
      md: `Reading file by file follows the author's structure. But weaknesses sit where the author's mental model was incomplete, and that is usually *between* files: a length validated in one and trusted in another.

Interfaces follow the adversary's structure instead, because an interface is where the adversary gets in.

The catalogue does a different job. It stops a review from ending when the first interesting issue is found, because every cell of the table still has to be answered.`,
    },
    {
      t: 'exercise',
      prompt: `You have now reviewed five simulations. Write a short review report: a one-paragraph scope statement, then a findings table with one row per simulation (ID, interface, class, requirement affected, defence, verification test), ordered by severity. Then answer: which two findings would the *same* single test in an automated suite have caught before delivery?`,
      hints: [
        `Start with the scope statement. It says what was reviewed (course simulations), by what method (interfaces × catalogue), and what was out of scope.`,
        `For severity, ask of each finding how much capability the adversary needs. Which one defeats a requirement with the least?`,
        `For the last question, think about a test that never talks to the device at all, and inspects the delivered image instead.`,
      ],
      solution: `Here is a model answer, abbreviated. Yours will differ in wording; compare the classes and the tests.

**Scope.** Five intentionally vulnerable course simulations, reviewed interface by interface against the eight-class catalogue. No physical hardware. Fault injection out of scope.

| ID | Interface | Class | Defence | Verification |
|---|---|---|---|---|
| R-1 | Serial console | Leftover debug feature | Remove the command from the release build | Every command outside the specification is refused; image string search clean |
| R-2 | Delivered image | Physical exposure / weak authentication (secret stored in clear) | Do not store the secret in clear; per-device provisioning | Image search for provisioned values finds nothing |
| R-3 | Serial console (timing) | Weak authentication | Constant-time compare and persistent attempt limit | Timing distributions indistinguishable; fourth attempt refused |
| R-4 | Serial input buffer | Memory safety | Bounds check before copy; reject over-long input | Max and max+1 tests; sanitizer run on host build |
| R-5 | Message length field | Memory safety (integer wrap) | Check without wrapping arithmetic | Largest-value and boundary tests |

Now the last question. R-1 and R-2 would both be caught by one automated job that searches the release image for strings and values that must not be there. That job costs minutes to write, which is why it belongs in every build.`,
    },
    `## A harder case: a finding that isn't in the code

Suppose you review a two-device design. It authenticates every message with a MAC under a pairwise key, with a counter. Every cell of your table passes. Then you look at provisioning, and you see that the pairwise key is derived from the two device IDs alone, with no secret input.

No handler is wrong. The weakness is in a build-time script, and its class is a cryptographic implementation flaw: the "key" is a public function of public values, so anyone who knows the two IDs can compute it.

This is why build and provisioning is a row in the interface list. It's also why the review covers the host code that generates secrets with the same care as the firmware.`,
    {
      t: 'refs',
      items: [
        {
          title: 'MITRE Common Weakness Enumeration (CWE)',
          url: 'https://cwe.mitre.org/',
          note: 'Reference catalogue of weakness classes; useful for naming findings consistently. Not load-tested from this environment.',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'What are the two lists whose combination forms the review plan?',
      kind: 'concept',
      choices: [
        {
          t: 'Source files and team members.',
          why: `That organises who reads what. It also follows the author's structure, and the author's structure is where the blind spots are.`,
        },
        {
          t: 'Interfaces and weakness classes.',
          ok: true,
          why: `You check every interface against every class. That way your coverage doesn't depend on noticing something by chance.`,
        },
        {
          t: 'Functional requirements and test cases.',
          why: `That pairing verifies that the system does what was specified. A review is looking for behaviour nobody specified.`,
        },
      ],
    },
    {
      q: 'A handler copies `msg.len` bytes into a 64-byte buffer after checking `if (msg.len + 4 > 68) return;` where `len` is a `uint8_t` promoted to `int`. A colleague proposes storing the sum in a `uint8_t` first. What changes?',
      kind: 'code',
      choices: [
        {
          t: 'Nothing: the two checks accept and reject exactly the same lengths.',
          why: `The types differ, and that matters here. Work out the value of 255 + 4 when the result must fit in eight bits.`,
        },
        {
          t: 'The sum can now wrap to a small number, so a large length passes the check.',
          ok: true,
          why: `Take the largest length, 255. 255 + 4 is 259, and 259 stored in eight bits is 3. So the check passes, and 255 bytes are copied into 64. Arithmetic on a length before its bounds check must not be able to wrap.`,
        },
        {
          t: 'The check becomes stricter, because a narrower type rejects large sums.',
          why: `A narrower type can't represent large sums at all. So a large input isn't rejected: it shows up looking like a small one.`,
        },
      ],
    },
    {
      q: 'Which observation indicates an access-control gap rather than an authentication problem?',
      kind: 'security',
      choices: [
        {
          t: 'The PIN is compared with a loop that returns at the first wrong digit.',
          why: `That's about how identity is proven, which makes it an authentication problem.`,
        },
        {
          t: 'A logged-in read-only user can issue the write command.',
          ok: true,
          why: `The device established the user's identity correctly. What it didn't enforce was the policy for what that identity may do.`,
        },
        {
          t: 'The same authentication key is compiled into every device.',
          why: `That's a key-management weakness, and what it affects is authentication between devices.`,
        },
      ],
    },
    {
      q: 'Why is "verification" a mandatory field of a finding?',
      kind: 'concept',
      choices: [
        {
          t: 'It makes the report more convincing to readers who cannot judge the finding itself.',
          why: `A longer report isn't the point. The field is there because it has a specific engineering use.`,
        },
        {
          t: 'It defines a test that fails now and passes after the fix.',
          ok: true,
          why: `Without that test you have no objective way to show the weakness is gone, or to notice if it comes back.`,
        },
        {
          t: 'Reviewers may not suggest defences, so a test is the only thing they can hand over.',
          why: `Recommending a defence is part of the form, so reviewers do suggest them. Verification is what shows the defence works.`,
        },
      ],
    },
    {
      q: 'An update path verifies a signature when an image is installed but not when it boots. Which adversary capability turns this into a failure of "only vendor images run"?',
      kind: 'arch',
      choices: [
        {
          t: 'The ability to observe the serial port while an update is being installed.',
          why: `Watching the port changes nothing in flash. Think about what would have to happen between install and boot.`,
        },
        {
          t: 'Any way to change flash after installation: a memory-safety defect, an open debug port.',
          ok: true,
          why: `The check guards one moment, the install. If the image can be altered afterwards, nothing looks at it again before it runs.`,
        },
        {
          t: 'Knowledge of the public key that the device uses to verify images.',
          why: `A public key isn't secret, and knowing it doesn't let anyone produce signatures.`,
        },
      ],
    },
    {
      q: 'Which is the best evidence that a debug command is absent from the delivered firmware?',
      kind: 'security',
      choices: [
        {
          t: 'The source places the command inside a conditional-compilation block that release builds do not define.',
          why: `That shows what the author intended. Whether the release configuration defines the macro is a separate fact, and you haven't checked it.`,
        },
        {
          t: 'A search of the release image finds no trace of it, and the device refuses it.',
          ok: true,
          why: `Evidence comes from the artefact you ship and from how it behaves, and you repeat the check on every build.`,
        },
        {
          t: 'The command is not listed in the user documentation or in the specification.',
          why: `Documentation describes what users are told. It doesn't tell you what the firmware contains.`,
        },
      ],
    },
  ],
};

const readiness: Lesson = {
  id: 'ectf-prep-readiness',
  title: 'Readiness: a checklist and a plan for the design phase',
  minutes: 41,
  summary: `You'll check yourself against the skills this course tracks, then lay out the weeks of a design phase so that the security work isn't left to the end.`,
  skills: ['ectf-prep-plan'],
  blocks: [
    `## Why the security work has to be scheduled early

In the last five lessons you've seen that freshness needs stored counters, per-device keys need a provisioning step, and update protection needs a flash layout to match. Those are all decisions about the shape of the system. In other words, security properties are architectural, so you have to decide them while the architecture can still change.

Now picture a design phase that spends its first weeks only on making the reference design's features work on the real board. That leaves the security decisions until the architecture is fixed.

Here's how that plays out. In a six-week phase where security work starts in week five, a team can find in week six that the protocol it needs requires a persistent counter, that the flash layout has no room for one, and that the host tools must change too. What gets delivered is then the reference design with encryption added on top.

That is a scheduling failure. This lesson gives you a checklist and a week-by-week plan to avoid it.`,
    FRAMING,
    `## A readiness checklist

Before you plan the weeks, find out where you stand. Tick an item only if you could do it today without help. Each line names the part of this course that trains it, and the Skills page shows your recorded progress.

**Electronics and bring-up**
- Power a board safely, find a ground reference, and confirm supply voltage with a multimeter. *(Electronics)*
- Wire a UART between two 3.3 V devices and explain what happens if TX and RX are swapped. *(Communication protocols)*
- Capture and decode UART and I2C with a logic analyser. *(Communication protocols, Hardware debugging)*

**Firmware**
- Read a linker script and say where code, data and a fixed-address table live. *(Microcontroller architecture)*
- Write and review C that parses a length-prefixed message without trusting the length. *(Embedded C, Firmware engineering)*
- Explain what an interrupt may and may not touch in shared state. *(Real-time systems)*
- Step through a fault with GDB and OpenOCD and find the faulting line. *(Hardware debugging)*

**Security engineering**
- Produce a threat model with assets, adversaries, entry points and mitigations. *(Embedded security; lesson 2 here)*
- Choose between MAC, signature and AEAD for a stated requirement, and say what must be in the authenticated data. *(Lesson 3)*
- Explain nonce reuse, replay, rollback and early-exit comparison, each with its defence and its test. *(Embedded security; lessons 3 and 5)*
- Review a design by interface and weakness class and write findings a teammate can act on. *(Lesson 5)*

**Process**
- Turn a specification into numbered requirements with a verification method each. *(Lesson 1)*
- Build firmware from a clean checkout in a container, twice, and compare hashes. *(Lesson 4)*
- Write a six-part security argument for a requirement. *(Lesson 4)*

**Platform**
- State, for the year you are preparing for, the microcontroller, the toolchain and how firmware gets onto the board, and say which of those facts you have personally confirmed from the official documentation. *(Platform lessons in this section)*`,
    {
      t: 'callout',
      kind: 'warn',
      title: 'Check the current year yourself',
      md: `The last checklist item asks what you've personally confirmed, and there's a reason. The hardware has changed between years (a MAX78000 board in 2024 and 2025; a TI MSPM0L2228 in 2026), and so has the tooling.

For 2026 the rules site names the board as TI's MSP-LITO-L2228, a custom board that is not sold commercially (it describes the LP-MSPM0L2228 LaunchPad as largely interchangeable). The board is debugged through an external XDS110 probe. The MITRE bootloader is installed using TI UniFlash, and firmware is then loaded with the \`uvx ectf hw\` tools.

Some things remain unverified for this course, among them several MAX78000 datasheet figures. Before you plan around any platform detail, read the current year's official material. The platform lessons list what was and was not confirmed.`,
    },
    `## Planning the weeks

The durations below are a template for a design phase of about six weeks. Scale them to the real schedule, which you take from the official rules. Read the third column closely: each period ends with something that must exist, so you can tell whether you're on plan.

| Period | Goal | Output that must exist at the end |
|---|---|---|
| **Days 1 to 3** | Understand | Reference design built and running unmodified; numbered requirements list; open questions sent |
| **Rest of week 1** | Model | Threat model; trust-boundary diagram; a review of the *reference design* by interface and class (it tells you what the specification's authors expect you to fix) |
| **Week 2** | Decide | Architecture document: keys and where they live, message formats, storage layout, security argument drafted for every S requirement; reproducible build working in CI |
| **Weeks 3 and 4** | Build | Implementation, with host-compiled unit tests for parsers and decision logic; negative tests added as each mechanism lands |
| **Week 5** | Review | Feature freeze. Full self-review of your own design by people who did not write each part; fix findings; timing and power-loss tests on hardware |
| **Week 6** | Harden and hand over | Only fixes with a test. Clean-machine build, hash comparison, image inspection, documentation complete |

A plan like this only holds if you keep to three rules:

1. **The reference design keeps working at every commit.** Functional tests run in CI from day three. So if a security change breaks a functional requirement, you see it the same day.
2. **Nothing is "done" without its negative test.**
3. **Freeze before the last week.** New mechanisms introduced in the final days are the ones nobody has reviewed.`,
    {
      t: 'figure',
      caption:
        'The six-week template from the table as a timeline (proportions are illustrative). Functional tests run in CI under every period from day 3, and the dashed line marks the feature freeze at the start of the review week.',
      svg: `<svg viewBox="0 0 700 300" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor" role="img" aria-label="A six-week plan: understand and model in week 1, decide in week 2, build in weeks 3 and 4, review from the feature freeze in week 5, harden and hand over in week 6, with functional tests in CI from day 3 onward">
<text x="212" y="26" text-anchor="middle" fill="var(--muted)">Week 1</text>
<text x="297" y="26" text-anchor="middle" fill="var(--muted)">Week 2</text>
<text x="382" y="26" text-anchor="middle" fill="var(--muted)">Week 3</text>
<text x="467" y="26" text-anchor="middle" fill="var(--muted)">Week 4</text>
<text x="552" y="26" text-anchor="middle" fill="var(--muted)">Week 5</text>
<text x="637" y="26" text-anchor="middle" fill="var(--muted)">Week 6</text>
<g fill="none" stroke="var(--line)" stroke-width="1">
<path d="M170 36V246"/>
<path d="M255 36V246"/>
<path d="M340 36V246"/>
<path d="M425 36V246"/>
<path d="M510 36V246"/>
<path d="M595 36V246"/>
<path d="M680 36V246"/>
</g>
<text x="16" y="60" fill="currentColor">Understand</text>
<rect x="170" y="44" width="36" height="22" rx="4" fill="var(--copper-soft)" stroke="var(--copper)" stroke-width="1.5"/>
<text x="16" y="90" fill="currentColor">Model</text>
<rect x="206" y="74" width="49" height="22" rx="4" fill="var(--copper-soft)" stroke="var(--copper)" stroke-width="1.5"/>
<text x="16" y="120" fill="currentColor">Decide</text>
<rect x="255" y="104" width="85" height="22" rx="4" fill="var(--copper-soft)" stroke="var(--copper)" stroke-width="1.5"/>
<text x="16" y="150" fill="currentColor">Build</text>
<rect x="340" y="134" width="170" height="22" rx="4" fill="var(--copper-soft)" stroke="var(--copper)" stroke-width="1.5"/>
<text x="16" y="180" fill="currentColor">Review</text>
<rect x="510" y="164" width="85" height="22" rx="4" fill="var(--copper-soft)" stroke="var(--copper)" stroke-width="1.5"/>
<text x="16" y="210" fill="currentColor">Harden, hand over</text>
<rect x="595" y="194" width="85" height="22" rx="4" fill="var(--copper-soft)" stroke="var(--copper)" stroke-width="1.5"/>
<rect x="206" y="230" width="474" height="26" rx="4" fill="var(--ok-soft)" stroke="var(--ok)" stroke-width="1.5"/>
<text x="218" y="248" fill="currentColor">Functional tests in CI from day 3</text>
<path d="M510 36V256" fill="none" stroke="var(--warn)" stroke-width="2" stroke-dasharray="6 4"/>
<text x="510" y="278" text-anchor="middle" fill="currentColor">feature freeze</text>
</svg>`,
    },
    {
      t: 'predict',
      q: `With five days left, a teammate proposes replacing the working counter-based freshness scheme with a challenge–response handshake that is "more secure". The current scheme passes all its negative tests. What should the team do?`,
      choices: [
        {
          t: 'Adopt it: a stronger mechanism is worth having even without time to review it.',
          why: `A new protocol brings new code at a trust boundary, and no review history. Whether it's more secure in practice depends on an implementation that doesn't exist yet.`,
        },
        {
          t: 'Keep the tested scheme unless the proposal fixes a specific finding.',
          ok: true,
          why: `The existing design has been demonstrated, and the replacement hasn't. A change this late is justified only by an identified failure, with the test that shows it.`,
        },
        {
          t: 'Implement both and select one with a build flag on the last day.',
          why: `That doubles the code at the trust boundary. It also creates a configuration that may never be tested in the form you deliver.`,
        },
      ],
      reveal: `You already have a tool for this from lesson 5. Ask the review question: *which requirement does the current design fail, and what test shows it?*

If there's an answer, it's a finding and it gets fixed. If there's none, the proposal is a preference, and it goes in the notes for next time.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'In week 4, a teammate merges a change to the message format for a new freshness counter. That evening the CI functional tests fail: the host tool can no longer read files. What does the plan say happens next?',
          kind: 'arch',
          choices: [
            {
              t: 'Carry on with other security work and fix the tool in week 6, during hardening.',
              why: `Every commit built on a broken base makes the cause harder to find, and week 6 is reserved for fixes with tests. The first rule exists so that this is caught and dealt with now.`,
            },
            {
              t: 'Fix or revert it the same day, before more merges.',
              ok: true,
              why: `The reference functions must work at every commit. A security change that breaks a functional requirement isn't finished, so it is repaired or backed out while the cause is still one known change.`,
            },
            {
              t: 'Disable the failing functional test until the counter work is complete.',
              why: `That hides the failure the test exists to report. The functional requirement is still broken, and now nothing will tell you when it comes back.`,
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: 'Deciding what goes in during the final week',
      problem: `It is week 6 of the template: only fixes with a test. Two items arrive on the same day.

- **(1)** The image string search, run on the release image, finds the name of a debug command that the specification doesn't contain. Sending it to the device gets a response.
- **(2)** A teammate proposes adding a second, independent check on the PIN path "for extra safety". No finding is behind it.

Decide what happens to each, and what must pass before anything is delivered.`,
      steps: [
        {
          ask: 'Apply the review question from lesson 5 to each. Which requirement fails, and which test shows it?',
          md: `(1): the image-search test fails today, and the device answers a command outside the specification. That's a finding (class 7, leftover debug features). (2): no requirement is named and no test fails. It's a preference.`,
        },
        {
          ask: 'What is the smallest fix for (1)?',
          md: `Remove the command from the source, rather than hiding it behind another flag. Before deleting, search the host tool and the test scripts for its name, so you don't remove something a legitimate flow uses. Then rebuild in the documented container.`,
        },
        {
          ask: 'What must pass before the fix is accepted?',
          md: `The test that failed now passes: the image search is clean and the command is refused like any unknown one. The **whole** functional suite passes on the new image. The clean-machine build gives the same hash twice, and that hash goes in the final test report.`,
        },
        {
          ask: 'And (2)?',
          md: `It goes in the notes for next time. Added in the last week it would be new code at a trust boundary that nobody has reviewed, guarding against no identified failure, and it could change the timing of a PIN operation that already passes its tests.`,
        },
      ],
      takeaway: `In the final week a change needs a failing test to justify it and a full passing suite to accept it. Everything else waits, however good it sounds.`,
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Common mistake: one person holds the whole security design',
      md: `Suppose only one team member understands the key hierarchy and the protocol. Two things follow: nobody can review that person's work, and the design stops when they're unavailable.

That's what the architecture document and the security arguments are for. They exist so that a second person can check each claim against the code.`,
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Why review the reference design first',
      md: `It's tempting to start building immediately. Spend two days first, reviewing the insecure reference design against the security requirements. That pays back in three ways:

- You learn the code base by asking pointed questions of it.
- You get a list of everything that must change, which is your work breakdown.
- You practise the review method on code you didn't write, which is easier than practising on your own.`,
    },
    {
      t: 'exercise',
      prompt: `Your team has 4 people and 5 weeks. The system has two device types and a host tool. Draft the plan: for each week, one goal and the artefact that proves it; and name which role owns (a) the requirements list, (b) the build and CI, (c) the protocol and key design, (d) the self-review. One person may hold more than one role, but (c) and (d) must not be the same person. Say why.`,
      hints: [
        `You have to compress the six-week template into five. Which two periods can share a week without pushing the security decisions later?`,
        `Check your first week against the three rules: CI with functional tests should exist before any security change is merged.`,
        `For the last part, think about what the reviewer of a protocol needs to be able to do that its author can't.`,
      ],
      solution: `There's more than one plan that works. Here is one:

- **Week 1**: reference design running; requirements list; threat model; review of the reference design. *Artefacts:* requirements table, findings list, CI running functional tests.
- **Week 2**: architecture and security arguments; provisioning and message formats fixed. *Artefact:* design document reviewed by the whole team.
- **Weeks 3 and 4 (first half)**: implementation with negative tests. *Artefact:* test report, every S requirement with at least one passing negative test.
- **Week 4 (second half)**: freeze and self-review. *Artefact:* review report in the lesson 5 form.
- **Week 5**: fixes with tests, clean build, documentation. *Artefact:* reproducible image hash, final test report.

Now the owners. (a) is one person, who is also the contact for clarifications. (b) is one person, from day one.

(c) and (d) are different people, for two reasons. An author reads their own protocol as they intended it, and misses what they actually wrote. And a reviewer must be free to say the design is wrong.`,
    },
    `## A harder case: when the schedule slips

Suppose you reach the end of week 3 of the plan above, and one of five security requirements has no working mechanism. Its design needs a persistent counter that the flash layout doesn't yet support. You can't do everything, so decide in this order:

1. **Functional requirements first.** A design that doesn't work is usually worth nothing in any scheme. Confirm this against the real rules.
2. **Rank the security requirements** by how little capability defeats each one in your current state. Fix those that fail to an adversary with only the normal interface before those that need the board opened.
3. **Prefer a simple mechanism you can test over a strong one you cannot finish.**
4. **Document what is not met**, in the residual-risk part of its security argument. A gap you know about and have stated is an engineering result. A gap you don't know about is a surprise.

Then write down what the plan should have done differently, while you still remember. That note is where the next plan starts.`,
    {
      t: 'check',
      questions: [
        {
          q: 'End of week 3, three problems are open: F2 (a functional requirement) fails its test; a finding defeats S1 through the serial port alone; a finding defeats S3 only with the board opened. In what order do you take them?',
          kind: 'security',
          choices: [
            {
              t: 'S1, then S3, then F2, since security findings are what reviewers look for.',
              why: `A design that doesn't work is usually worth nothing in any scheme, so leaving the functional failure until last risks everything else.`,
            },
            {
              t: 'S3, S1, F2: an opened board gives the most.',
              why: `Severity is ranked by how little capability a finding needs, so the opened-board finding comes after the serial-only one. And the functional failure goes before both.`,
            },
            {
              t: 'F2, then S1, then S3: function first, then least capability.',
              ok: true,
              why: `Functional requirements first. Then security findings in order of how little capability defeats them: the serial port alone before an opened board.`,
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'safe',
      md: `**Keep the boards working through the whole phase.** Week 5 puts timing and power-loss tests on hardware, and those are the tests that can leave a board with corrupted storage or in a state you didn't plan. Early in the phase, confirm on one board, following the official instructions for the year, that you can return a board to its starting state and load a known-good image, and write the steps down.

Then reserve a board for destructive tests, never make an irreversible change on your only board, and before hand-over run the functional suite on the exact image you will deliver.`,
    },
  ],
  quiz: [
    {
      q: 'When should the security architecture be decided?',
      kind: 'arch',
      choices: [
        {
          t: 'After all functional features work, so that there is something concrete to secure.',
          why: `By then the storage layout, message formats and host tools are settled. A security mechanism that needs changes to them no longer fits.`,
        },
        {
          t: 'Early, while message formats, storage layout and provisioning can all still be changed.',
          ok: true,
          why: `Freshness, per-device keys and update protection all impose structure on formats and storage. That's what makes them architectural decisions.`,
        },
        {
          t: 'During the final review, when weaknesses are known.',
          why: `A review finds defects in a design that already exists. By that point it's too late to choose the design itself.`,
        },
      ],
    },
    {
      q: 'What is the purpose of a feature freeze before the final week?',
      kind: 'concept',
      choices: [
        {
          t: 'To give the team a rest before the hand-over, when mistakes are most costly.',
          why: `The final week is spent on review and fixes, which is work, so nobody is resting. The freeze has a technical purpose.`,
        },
        {
          t: 'So that everything delivered was reviewed and tested as delivered.',
          ok: true,
          why: `Any code you add after the review has, by definition, not been reviewed.`,
        },
        {
          t: 'Because a reproducible build cannot absorb changes made in the last week.',
          why: `A reproducible build handles any commit, whenever it's made. The limit is on what people can still verify in the time left.`,
        },
      ],
    },
    {
      q: 'Why must the protocol designer and the self-review owner be different people?',
      kind: 'concept',
      choices: [
        {
          t: 'To spread the workload evenly, since design and review take similar effort.',
          why: `You could balance the workload in many ways. This particular separation has a specific reason behind it.`,
        },
        {
          t: 'An author reads the design as intended; a second reader, as written.',
          ok: true,
          why: `The gaps are in the places where the author's mental model differs from the code. Those are the places the author is least able to see.`,
        },
        {
          t: 'Reviewing needs less technical skill than designing, so it suits a junior member.',
          why: `To review a protocol you need at least as much understanding as you need to design one.`,
        },
      ],
    },
    {
      q: 'A platform detail for the coming year is listed in this course as unverified. What should you do before relying on it?',
      kind: 'concept',
      choices: [
        {
          t: 'Assume it matches the previous year, since the platform changes rarely.',
          why: `That assumption has been wrong recently: the microcontroller, toolchain and build system have all changed between recent years.`,
        },
        {
          t: "Confirm it in this year's official documentation and the manufacturer's datasheet.",
          ok: true,
          why: `Primary sources for the current year are the only reliable basis for a design decision.`,
        },
        {
          t: 'Ask a search engine and rely on the first answer that names the year.',
          why: `A summary may be out of date, or describe another year. Treat it as a lead that points you to a primary source, and then go and read that source.`,
        },
      ],
    },
    {
      q: 'Late in the schedule, one security requirement cannot be fully met. Which response is best?',
      kind: 'security',
      choices: [
        {
          t: 'Say nothing in the documentation, so that reviewers are not pointed at the gap.',
          why: `The gap exists whether or not you document it. By hiding it, the team also loses the chance to reduce its impact deliberately.`,
        },
        {
          t: 'Build the simplest testable mitigation and state the remaining gap.',
          ok: true,
          why: `A partial defence that you've tested, with an honest statement of its limits, is a sound engineering outcome.`,
        },
        {
          t: 'Remove a functional feature so that the requirement no longer applies.',
          why: `Functional requirements aren't optional. Removing one usually costs more than leaving the security requirement unmet.`,
        },
      ],
    },
  ],
};

export default [builds, review, readiness];
