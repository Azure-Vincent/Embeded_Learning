// eCTF preparation, lessons 1-3: workflow, architecture, defensive building blocks.
import { FRESH_SOL, FRESH_START } from './code.ts';
import type { CalloutBlock, Lesson } from '../../core/types.ts';

export const FRAMING: CalloutBlock = {
  t: 'callout',
  kind: 'note',
  title: 'What this track is, and is not',
  md: `Before we go on, you should know exactly what you're working with. This is secure-design preparation modelled on the *shape* of MITRE eCTF work: you build a system to a functional and security specification, then you review designs for weaknesses so they can be fixed.

Every exercise is original to this course. Each one runs against the course's own in-browser simulations or hardware you own, and is **not** an official MITRE challenge. No competition material is reproduced here.

For the real rules, requirements and schedule of any year, read that year's official eCTF documentation.`,
};

const workflow: Lesson = {
  id: 'ectf-prep-workflow',
  title: 'How the work is organised: specification, design, review',
  minutes: 40,
  summary: `You'll turn a specification into numbered requirements you can test, and see what a team has to hand over at the end.`,
  skills: ['ectf-prep-requirements'],
  blocks: [
    FRAMING,
    `## Why the work starts from numbered requirements

Picture the start of a design phase. You're handed two things: a specification, and a reference design that works but is deliberately insecure. By the end you have to hand back a system that still does everything the specification asks, and other engineers will then examine it for weaknesses.

What usually goes wrong? You might expect the answer to be "the team couldn't write the firmware", but that's the less common cause. More often the team loses **traceability**, which means being able to follow a line from each sentence of the specification to the code and the test that cover it. Late in the phase, nobody can say which sentence of the specification a given line of code satisfies, or which requirement has no test.

The remedy is something you do on day one: convert the specification into a numbered list of requirements. From then on, every later artefact (a design decision, a piece of code, a test, a paragraph of documentation) points back at a number.`,
    {
      t: 'figure',
      caption:
        'Traceability as a picture: the specification sentence becomes a numbered requirement on day one, and every later artefact points back at that number. A requirement with no arrow from a test is one you cannot show is met.',
      svg: `<svg viewBox="0 0 680 210" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor" role="img" aria-label="A specification sentence turns into requirement S2; a design decision, code and a test each point back at S2">
<defs><marker id="ectf-w1-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<rect x="16" y="80" width="150" height="56" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/>
<rect x="250" y="72" width="150" height="72" rx="6" fill="var(--copper-soft)" stroke="var(--copper)" stroke-width="2"/>
<rect x="500" y="20" width="164" height="40" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/>
<rect x="500" y="88" width="164" height="40" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/>
<rect x="500" y="156" width="164" height="40" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/>
<g fill="none" stroke="currentColor" stroke-width="1.5">
<path d="M166 108H246" marker-end="url(#ectf-w1-arrow)"/>
<path d="M500 40L404 92" marker-end="url(#ectf-w1-arrow)"/>
<path d="M500 108H404" marker-end="url(#ectf-w1-arrow)"/>
<path d="M500 176L404 124" marker-end="url(#ectf-w1-arrow)"/>
</g>
<text x="91" y="104" text-anchor="middle" fill="currentColor">Specification</text>
<text x="91" y="124" text-anchor="middle" fill="currentColor">sentence</text>
<text x="206" y="96" text-anchor="middle" fill="var(--muted)">day one</text>
<text x="325" y="102" text-anchor="middle" font-weight="600" fill="currentColor">S2</text>
<text x="325" y="126" text-anchor="middle" fill="currentColor">ID never changes</text>
<text x="582" y="45" text-anchor="middle" fill="currentColor">Design decision</text>
<text x="582" y="113" text-anchor="middle" fill="currentColor">Code</text>
<text x="582" y="181" text-anchor="middle" fill="currentColor">Test</text>
<text x="16" y="196" fill="var(--muted)">Each arrow is a citation of the ID</text>
</svg>`,
    },
    `## The two phases of the competition

MITRE's eCTF is publicly organised around two kinds of work. In the first, each team **designs and builds** a system that meets a published functional specification and a set of security requirements, starting from an insecure example. In the second, the submitted designs are **examined for weaknesses** (MITRE calls this the attack phase).

This course treats the second phase as what it is in professional practice: a security review. You learn to review so that you can find and fix the weaknesses in your own design before anyone else looks at it.

Here is what the public repositories show for three recent years (the platform lessons in this section have the hardware detail):

| Year | System in the insecure example | What a team's build produces |
|---|---|---|
| 2024 | "MISC" system: one Application Processor and Components on an I2C bus | A deployment step (\`ectf_build_depl\`), then per-device builds (\`ectf_build_ap\`, \`ectf_build_comp\`) with parameters injected into a header |
| 2025 | Satellite TV system: a Decoder plus team-written host code (encoder, secrets generator, subscription generator) | A secrets file generated by team code, then a Decoder image built in Docker for a given decoder ID |
| 2026 | Hardware Security Module storing files with group permissions and a PIN | Global secrets generated by team code, then an HSM image built in Docker for a given PIN and permission set |

Look at the right-hand column and you'll see the same pattern in all three years: **a step that creates the secrets for one deployment, then a build that produces firmware for one specific device from those secrets.** That pattern is the reason provisioning and reproducible builds get their own lessons here.`,
    `### What the security requirements of those years asked for

MITRE's rules site (\`rules.ectf.mitre.org\`) hosts the 2026 rules and, as archives, those of 2024 and 2025. The summaries below are this course's paraphrase of the security-requirement pages. I've included them so that you can see what real requirements look like. They are not the official wording, so read the page for the year you care about.

| Year | Security requirements, summarised | Building blocks from lesson 3 that such a requirement calls for |
|---|---|---|
| 2024 | (1) The Application Processor boots only if every expected Component is present and valid. (2) A Component boots only when told to by a valid Application Processor. (3) The attestation PIN and the replacement token stay confidential. (4) Component attestation data stays confidential. (5) Messages exchanged after boot have integrity and authenticity. | Authentication between devices in both directions; protection of stored secrets; authenticated messaging |
| 2025 | (1) A frame can be decoded only by a Decoder with a valid, currently active subscription for its channel. (2) A Decoder decodes only genuine frames from the satellite system it was provisioned for. (3) A Decoder decodes only frames whose timestamps strictly increase. | Confidentiality with per-channel and per-device keys; authenticity bound to a deployment; freshness |
| 2026 | (1) No file action without a validly provisioned HSM that holds the matching permission for the file's group. (2) No PIN-protected action without knowing the PIN, and the PIN must not leak. (3) An HSM accepts a transferred file only if a valid HSM with write permission for that group produced it. | Access control; authentication with attempt handling; authenticity of data between devices |

Notice the form these take. Each one is a statement that can be false, it's about what must **not** happen, and it maps onto one or two building blocks.

Notice also what they leave open. The 2025 timestamp rule, for example, is not required to hold across a power cycle. That's exactly the kind of detail your numbered list must record.`,
    {
      t: 'callout',
      kind: 'warn',
      title: 'What is still not verified here',
      md: `Scoring rules and schedules were not read for this course, because the main \`ectf.mitre.org\` site refused the connection. Nothing on this page replaces the current year's official text.

The table of systems above describes the public example repositories: \`github.com/mitre-cyber-academy\` for 2016 to 2025, and \`github.com/ectfmitre\` for 2026.`,
    },
    `## Turning prose into numbered requirements

So what counts as a requirement? A useful test: a requirement is a sentence that can be false. "The device should be secure" can't be tested, because no observation would ever show it to be false, so it isn't a requirement.

When you go through a specification, sort what you find into two lists.

**Functional requirements (F)** say what the system must do for a legitimate user: commands, message formats, limits, timing. They usually come with numbers, such as maximum sizes, counts and response times.

**Security requirements (S)** say what must hold even when someone is trying to make it fail: what must stay secret, what must not be accepted, who may do what.

Give every requirement four things:

1. **An ID** (F3, S2) that never changes.
2. **One testable statement**, with the subject named. Write "the reader", because "the system" doesn't tell anyone which part has to do the work.
3. **The source**: the section of the specification it came from.
4. **A verification method**: a test, an inspection of the code, or an analysis. A security requirement needs at least one **negative test**, which is a test whose input must be refused.

Security requirements need one more thing written down: their **assumptions**. Take "an attacker cannot learn the stored secret". That means one thing if the attacker can only send messages, and something quite different if the attacker can read the flash chip. If the specification says what the adversary can do, copy it next to the requirement. If it doesn't, ask, and record the answer.`,
    {
      t: 'check',
      questions: [
        {
          q: 'Your list has "S1: an attacker cannot learn the stored PIN." Two teammates disagree about whether S1 is met: one is thinking of an attacker on the serial port, the other of one who can read the flash chip. Which entry in the list settles the disagreement?',
          kind: 'concept',
          choices: [
            {
              t: 'The assumptions beside S1, saying what the attacker can do.',
              ok: true,
              why: `The two teammates are testing against different adversaries. Writing down what the adversary can do (from the specification, or from asking) decides which of them is reviewing the right claim.`,
            },
            {
              t: 'A longer PIN, so both attackers need more guesses.',
              why: `This changes the design before anyone has agreed what S1 means. The disagreement is about the attacker's capabilities, and a design change can't settle that.`,
            },
            {
              t: 'A comment in the PIN-checking code explaining what was meant.',
              why: `A comment in one function is invisible to the person writing tests and to a reviewer reading the list. The meaning of a requirement belongs with the requirement.`,
            },
            {
              t: 'A second positive test showing the correct PIN still unlocks.',
              why: `A positive test shows the feature works for a legitimate user. It says nothing about what an attacker can learn, so it can't resolve which attacker S1 is about.`,
            },
          ],
        },
      ],
    },
    `## How this appears in a real repository

In code, functional limits end up as constants. The 2025 reference decoder, for example, defines a maximum channel count of 8 and a 64-byte frame size. The 2026 reference HSM defines a maximum of 8 files, 32-byte names and 8192-byte contents.

Each of those constants is a functional requirement in disguise, and each is also a buffer size. That second role is why one number gives you two tests. Take "names are at most 32 bytes": a 32-byte name has to work, and a 33-byte name has to be refused without writing past anything.

Some functional requirements constrain your design from outside. In the 2026 reference design, the location of the file allocation table in flash is fixed because, in the words of the source, the location "must be known by the secure bootloader". A requirement like that isn't yours to redesign. It still belongs in your list, with a note saying so.`,
    {
      t: 'check',
      questions: [
        {
          q: 'While hardening a design built on the 2026 reference, a teammate proposes moving the file allocation table to another flash address so it sits further from the code. What should happen to that proposal?',
          kind: 'arch',
          choices: [
            {
              t: 'Adopt it: an unpredictable location is harder to attack.',
              why: `The location isn't a free choice: the source says it must be known by the secure bootloader. Moving it would break something outside your code, and anyone with the firmware image can read the address from it anyway.`,
            },
            {
              t: 'Turn it down: the address is an external constraint, listed with a note.',
              ok: true,
              why: `The secure bootloader depends on that location, so changing it breaks the system however good the reason. Recording it as a fixed requirement stops the same proposal coming back.`,
            },
            {
              t: 'Adopt it, provided the team also updates the reference design to match the new address.',
              why: `The part that relies on the address is the secure bootloader, which the team doesn't write. Changing your own code to match doesn't change what the bootloader expects.`,
            },
          ],
        },
      ],
    },
    `## Worked example: a small specification

Let's try this on a course-written specification, three sentences long:

> The lock opens when the user enters the correct 6-digit code on the serial console. The code is set at build time. After three wrong codes the lock must stop accepting codes.

Going through it sentence by sentence, and asking of each one "how would I test that?", gives this list:

| ID | Requirement | Verified by |
|---|---|---|
| F1 | The lock accepts a code of exactly 6 decimal digits on the serial console. | Test: correct code opens. Test: 5 and 7 digit inputs are refused. |
| F2 | The code is a build parameter; two builds with different parameters accept different codes. | Build twice, test both. |
| F3 | The lock responds to any input within 1 second. | Timed test, including the longest allowed input. |
| S1 | The lock opens only for the provisioned code. | Negative tests: wrong codes, empty input, over-long input, non-digits. |
| S2 | After 3 consecutive wrong codes no further code is evaluated. | Negative test: the correct code is refused as the fourth attempt. |
| S2a | *Open question:* does a reset clear the count? | Ask. The answer changes the design (RAM counter or flash counter). |

Two things came out of the conversion that the prose had hidden.

First, "stop accepting codes" turned out to be ambiguous. Until when? Across resets? That's why S2a is in the table as an open question.

Second, F3 didn't exist in the text at all. We added it because a lock that can be made to hang is a lock that doesn't work.`,
    {
      t: 'predict',
      q: `A specification says: "The device must not reveal the stored key." A team's test plan has one test for it: *send the READ_KEY command without logging in and check that it is refused.* Before reading on: is that requirement verified?`,
      choices: [
        {
          t: 'Yes: the one command designed to return the key is refused without a login, so the key cannot get out.',
          why: `This assumes the key can only leave through the command that was designed to return it. A requirement about *revealing* covers every way out of the device, and you've only looked at one.`,
        },
        {
          t: 'No: the requirement covers every output, and the test covers one command.',
          ok: true,
          why: `The key has other ways out: error messages, a debug command, the firmware image itself, response timing, or another device on the bus. Each of those is a separate line in the verification plan.`,
        },
        {
          t: 'It cannot be verified at all, because no amount of testing can prove a negative.',
          why: `It's true that testing can't prove it for all possible inputs. But you can list the interfaces, test each one, and argue from the design why nothing else carries the key. That is what a security argument is.`,
        },
      ],
      reveal: `A security requirement is a statement about **all** behaviour. So verifying it starts with a list of every way information leaves the device: each command, each error path, each bus, the debug port, the image file.

The test in the question covers one row of that list. In lesson 5 we turn this list into a review method.`,
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Common mistake: testing only that the right thing works',
      md: `Suppose every test in your suite sends valid input. That suite proves the functional requirements and none of the security ones. You can tell because the insecure reference design passes it too.

For each S requirement, write down the input that an insecure implementation would wrongly accept, and make that the test.`,
    },
    {
      t: 'worked',
      title: 'Auditing a test suite before a hardening change',
      problem: `Take the lock's list from the worked example above (F1 to F3, S1, S2). The team's suite has five tests:

- **T1** Enter the correct code: the lock opens.
- **T2** Enter a 5-digit code: refused.
- **T3** Enter one wrong 6-digit code: refused.
- **T4** Build with code 123456 and again with 654321: each build opens for its own code.
- **T5** Enter three wrong codes, then the correct one: refused.

A teammate wants to merge a hardening change to the code check. Before that happens, find what the suite does not cover.`,
      steps: [
        {
          ask: 'Which requirement does each test point back at?',
          md: `T1 is the positive test for F1. T2 is half of F1's verification (the 5-digit case). T3 is one of S1's negative tests. T4 is F2. T5 is S2.

Writing the IDs next to the tests is the whole trick: it turns "we have five tests" into a table you can read gaps from.`,
        },
        {
          ask: "Compare the table with each requirement's verification column. What is missing?",
          md: `- **F1** says 5 *and* 7 digit inputs are refused. There is no 7-digit test.
- **F3** (respond within 1 second, including the longest allowed input) has no test at all.
- **S1** lists wrong codes, empty input, over-long input and non-digits. Only wrong codes are tested (T3).

So three of the five requirements are partly or wholly unverified, although every test passes.`,
        },
        {
          ask: 'Imagine a broken implementation that opens for any 6-digit input. Which of T1 to T5 would it pass?',
          md: `T1 (the correct code is a 6-digit input), T2 (5 digits is still refused) and T4 (each build opens for its own code, and for everything else). It fails only T3 and T5.

That tells you how thin the security coverage is: two tests stand between the suite and a lock that opens for anyone.`,
        },
        {
          ask: 'What do you add, and in what order relative to the hardening change?',
          md: `Add a 7-digit refusal test (F1), a timed test that includes the longest allowed input (F3), and empty, over-long and non-digit refusal tests (S1). Run the enlarged suite on the **current** build first and record the results.

Only then merge the hardening change, and run the whole suite again. Every F test that passed before must still pass. If one fails, the change goes back for rework, however good it is for security.`,
        },
      ],
      takeaway: `Map tests to IDs, read the gaps off the verification column, and ask which tests a broken implementation would still pass. Fill the gaps before the change, so that the suite can tell you whether the change broke anything.`,
    },
    {
      t: 'worked',
      title: 'Designing for an open question without breaking the lock',
      problem: `S2a in the lock's list asks whether a reset clears the wrong-code count. The question has been sent and no answer has come back. Work out what to build in the meantime, and what to check so that the functional requirements still hold.`,
      steps: [
        {
          ask: 'What are the two readings, and which is stricter?',
          md: `Reading A: a reset clears the count. Reading B: the count survives a reset.

B is stricter. Under A, anyone who can reset the lock gets three more codes per reset, so the number of guesses has no limit at all.`,
        },
        {
          ask: 'What does reading B demand of the design?',
          md: `The count has to live in flash, which is the "flash counter" option the table already named. It also has to be stored before the code is compared, so that cutting power after the comparison doesn't give the attempt back. (Lesson 4 writes the full argument for this ordering.)`,
        },
        {
          ask: 'Which functional requirement is most at risk from that change?',
          md: `F3, the 1-second response. Every attempt now includes a flash write. Run the timed test on the wrong-code path as well as the right one, on the delivered build.

F1 still holds while the count is below 3. T5, though, now leaves the unit locked *after a reset too*, so any test that runs after it in the same session fails for a reason unrelated to the code under test.`,
        },
        {
          ask: 'How does the suite get a locked unit back to its starting state?',
          md: `It needs a documented step, such as flashing a fresh build. Confirm on your own setup that this really clears the stored count before the suite relies on it, because whether reprogramming touches that flash area depends on how the image and storage are laid out.`,
        },
        {
          md: `Record the outcome. S2a stays in the list as an open question with the date it was sent. Beside it: "designed to reading B until answered". Add the test "a reset between wrong codes does not restore attempts", and accept the change only when the whole suite, F tests included, passes on the delivered build.`,
        },
      ],
      takeaway: `Design to the stricter reading, then check what the stricter design costs the functional requirements (here, time and test-suite state) before you call it done.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      md: `**Hardening must leave the board working and the reference functions intact.** A lockout test such as T5 leaves a unit refusing codes on purpose. Run tests like that on a development board, and know before you start how you will bring that board back (for example, by flashing a known-good build), having tried that recovery once.

Keep the last image that passed every functional test, with its hash, so you can back out a change in minutes. Merge one security change at a time, so that when a functional test fails you know which change caused it. And before you change anything beyond your own firmware (a debug or boot setting, a bootloader), read the platform lessons and the year's rules, and find out whether the setting can be reversed and how.`,
    },
    `## What a team hands over

Whatever the year, a finished design has four parts, and a reviewer looks at all four:

- **The design**: the source code, plus a document that says what the trust boundaries are, where each secret lives and why each security requirement holds. (A trust boundary is where data from someone else enters your code; the next lesson covers it.)
- **A reproducible build**: one documented command sequence that turns the repository into firmware, the same way on every machine. In 2025 and 2026 the example build runs in Docker. In 2024 it used Nix and Poetry.
- **Documentation**: how to build, provision and use the system, and the security argument.
- **Tests**: automated checks for the functional and security requirements, with their results.`,
    {
      t: 'check',
      questions: [
        {
          q: 'A team hands over source, documentation and tests, and its build works only on one laptop. A reviewer rebuilds on a clean machine and gets a different binary from the one the tests ran on. What has the team failed to show?',
          kind: 'concept',
          choices: [
            {
              t: 'That the secrets were generated from a cryptographic source.',
              why: `Key generation is a separate question. The problem here is that nobody can connect the tested binary to the delivered source.`,
            },
            {
              t: 'That the tested firmware is the delivered firmware.',
              ok: true,
              why: `If the build can't be repeated, the test results describe a binary nobody else can produce. That is why a reproducible build is one of the four parts.`,
            },
            {
              t: 'That the design meets its functional requirements on the reference hardware.',
              why: `The tests may well show that, for the binary they ran on. What's missing is any link between that binary and the one built from the delivered repository.`,
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Why number requirements instead of keeping a task list',
      md: `You'll probably keep a task list anyway, so why a second list? Because the two answer different questions. A task list answers "what are we doing?". A requirements list answers "what must be true when we stop?".

Tasks get finished and deleted. Requirements stay, and each one is either demonstrated or it isn't. In the last week the second question is the only one that matters, so that's the list to maintain from the start.`,
    },
    {
      t: 'exercise',
      prompt: `Convert this course-written specification fragment into numbered requirements. Aim for at least three functional and three security requirements, and at least one open question.

> A sensor node sends a temperature reading to the base station every 10 seconds over a radio link. Readings are private. The base station must ignore readings that do not come from one of its own nodes. Nodes are given their identity when they are manufactured.`,
      hints: [
        `Start with the nouns: node, base station, reading, link, identity. You can write at least one functional statement about each of them.`,
        `"Private" and "ignore readings that do not come from…" are two different properties. Which standard security words describe each one?`,
        `Think about a genuine reading that someone records and sends again an hour later. What does the base station do with it? The text doesn't say. That's your open question, or a requirement you add.`,
      ],
      solution: `There's more than one good answer. Here is a reasonable one:

- **F1** A node transmits one reading every 10 s (state a tolerance, for example ±1 s).
- **F2** A reading carries the node identity and the temperature (state range and resolution).
- **F3** Node identity is a build or provisioning parameter; two nodes never share one.
- **F4** The base station accepts readings from up to N provisioned nodes (ask for N).
- **S1** (confidentiality) An observer of the radio link cannot learn the temperature.
- **S2** (authenticity) The base station accepts a reading only if it was produced by a node provisioned for this base station.
- **S3** (integrity) A reading altered in transit is rejected.
- **S4** (freshness, added) A reading that was accepted once is not accepted again. *Open question:* the text says nothing about replays, so ask whether stale readings matter.
- **S5** (containment, added) Extracting the secrets of one node does not let an attacker impersonate a different node. *Open question:* is physical access to a node in scope?

Each security requirement then gets its negative test: a reading with one bit flipped (S3), a reading from a node built for another deployment (S2), the same reading sent twice (S4).`,
    },
    `## A harder case: when two requirements conflict

Suppose a specification says both "the device must respond to every command within 500 ms" and "after a wrong PIN the device must delay before the next attempt". If you add a 5-second delay after a wrong PIN, it looks like you've broken the first requirement.

Real specifications contain this pattern. The 2026 eCTF detailed specifications give each operation a maximum time, and a separate, longer maximum of 5 seconds for any operation attempted with an invalid PIN.

Resolve it the way an engineer would: decide which operation each number applies to, write that down, and get it confirmed. There are two usual resolutions. One is that the response ("refused") is sent within the limit, and the *next* attempt is what waits. The other is that the timing requirement is stated only for valid operations.

Whichever it turns out to be, the resolution becomes text in your requirements list, with a source ("clarified by organisers on …"). If you leave it as a private assumption, a reviewer discovers it later.`,
    {
      t: 'refs',
      items: [
        {
          title: 'MITRE eCTF public repositories, 2016–2025',
          url: 'https://github.com/mitre-cyber-academy',
          note: 'Insecure example designs by year.',
        },
        { title: 'MITRE eCTF 2026 insecure example', url: 'https://github.com/ectfmitre/2026-ectf-insecure-example' },
        {
          title: 'MITRE eCTF rules: security requirements, 2026',
          url: 'https://rules.ectf.mitre.org/2026/specs/security_reqs.html',
          note: 'The 2025 and 2024 pages are at the same path under /2025/ and /2024/.',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'Which of these is a testable security requirement?',
      kind: 'concept',
      choices: [
        {
          t: 'The firmware shall follow current security best practice on every interface an adversary can reach.',
          why: `Ask what input or observation would show this to be false. There isn't one, so you can't test it or argue for it.`,
        },
        {
          t: 'The reader shall refuse an unlock message whose counter is not greater than the last accepted counter.',
          ok: true,
          why: `It names the subject, the condition and the outcome, and you can see the negative test straight away.`,
        },
        {
          t: 'The team shall protect every message with AES-256, using full-length keys from a hardware generator.',
          why: `This tells the team which mechanism to use, and says nothing about what must hold as a result. A design can use AES-256 and still accept forged or repeated messages.`,
        },
      ],
    },
    {
      q: 'A specification gives a maximum message length of 64 bytes. How many tests does that one number need at minimum?',
      kind: 'concept',
      choices: [
        {
          t: 'One: a 64-byte message is handled correctly, since that is the largest input the specification allows.',
          why: `That checks the functional side only. The number is also the size of a buffer, and so far nothing has checked what happens beyond it.`,
        },
        {
          t: 'Two: 64 bytes handled, and 65 bytes refused without side effects.',
          ok: true,
          why: `The limit is a functional requirement and a memory-safety boundary at the same time, so it needs a positive test and a negative test.`,
        },
        {
          t: 'None: a buffer declared with 64 elements cannot receive more, because the compiler enforces array sizes.',
          why: `C doesn't check array bounds at run time. A length that arrives in a message is data, and the only thing that can compare it with the buffer size is your code.`,
        },
      ],
    },
    {
      q: 'According to the public example repositories, which statement about build tooling is correct?',
      kind: 'concept',
      choices: [
        {
          t: 'Nix and Poetry in 2024; Docker in 2025 and 2026.',
          ok: true,
          why: `The 2024 repository has a shell.nix and a Poetry project. The 2025 and 2026 repositories each ship a Dockerfile for the firmware build.`,
        },
        {
          t: 'One Docker image, unchanged, in 2024, 2025 and 2026.',
          why: `The 2024 example didn't use Docker for its build. And the 2025 and 2026 images aren't the same as each other: they install different vendor SDKs and compilers.`,
        },
        {
          t: 'Docker in 2024 and 2025; Nix and Poetry in 2026.',
          why: `Check the 2026 firmware directory: it contains a Dockerfile. Nix was the 2024 approach.`,
        },
      ],
    },
    {
      q: 'Your team finds that the specification does not say whether a failed-attempt counter must survive a reset. What is the right action?',
      kind: 'arch',
      choices: [
        {
          t: 'Choose the reading that is easier to build, note it in a code comment, and move on to the next requirement.',
          why: `An assumption that isn't recorded in the requirements list is invisible to the rest of your team and to reviewers. If it turns out to be wrong, the design has to change late.`,
        },
        {
          t: 'Record it as an open question, ask, and design for the stricter reading meanwhile.',
          ok: true,
          why: `Now the ambiguity is visible and has an owner, and your design is safe whichever answer comes back.`,
        },
        {
          t: 'Remove the requirement from your list until a clearer wording is published, because it is ambiguous.',
          why: `The requirement still exists in the specification. Deleting your copy changes nothing there; all you lose is your ability to track it.`,
        },
      ],
    },
    {
      q: 'Why does this course describe the second phase as a review?',
      kind: 'security',
      choices: [
        {
          t: 'Because a weakness is found in order to understand its class, fix it and prove the fix.',
          ok: true,
          why: `A finding is only useful when it leads somewhere: to a defence, and to a test that shows the defence works.`,
        },
        {
          t: 'Because weaknesses in embedded systems are almost always errors in the documentation, not in the code.',
          why: `Many weaknesses are implementation or protocol errors. Documentation helps you find them, but it isn't where they live.`,
        },
        {
          t: 'Because the reviewed designs are classroom models and are never built into real firmware.',
          why: `The designs are real firmware. The word "review" describes the method and what it's for, and says nothing about the target being a model.`,
        },
      ],
    },
  ],
};

const architecture: Lesson = {
  id: 'ectf-prep-architecture',
  title: 'Designing a secure embedded architecture',
  minutes: 55,
  summary: `We start with the threat model, then work through trust boundaries, attack surface, where secrets live and what the device does when something fails.`,
  skills: ['ectf-prep-architecture'],
  blocks: [
    `## What security architecture is and where it starts

When you're asked to make a device secure, it's natural to reach for a cipher first. Hold off. **Security architecture** is the set of decisions about what a device protects, from whom, and through which interfaces. It starts with a drawing: the device, every wire that enters it, and every party that can touch those wires. The choice of cipher comes later.

Why does the order matter? Because the drawing shows you which interfaces face an attacker.

A design that starts from the cipher can end up with strong encryption on a link nobody attacks, and a serial command that prints the key for "testing". A design that starts from the drawing may be less sophisticated cryptographically, but it has no such command. The drawing makes it plain that the serial port is an attacker-facing interface, so nobody puts a key-printing command on it.`,
    FRAMING,
    `## Start with the threat model

The drawing is the start of a **threat model**: a written account of what you're protecting, from whom, and how. In practice it's four lists and the links between them.

1. **Assets**: what must be protected, and which property of it. A PIN needs confidentiality. Firmware needs integrity. A counter needs integrity *and* persistence.
2. **Adversaries and their capabilities**: who is trying, and what they can do. Can they send arbitrary bytes on the serial port? Observe the bus between two boards? Own a second, genuine device? Read the flash of a device they bought? The specification normally says, and your requirements list from lesson 1 records it.
3. **Entry points**: every interface where data or signals cross into the device.
4. **Threats and mitigations**: for each entry point and asset, what could go wrong, and what in the design prevents it. A STRIDE-style prompt list helps you think of threats: spoofing, tampering, repudiation, information disclosure, denial of service, elevation of privilege.

You aren't writing this document for its own sake. It's the justification for every mechanism you're about to build, and it's the list of interfaces you'll walk through in your review in lesson 5.`,
    {
      t: 'check',
      questions: [
        {
          q: 'A design keeps its failed-attempt counter in a RAM variable and protects it with a checksum. Which property from the asset list does that leave unprotected?',
          kind: 'arch',
          choices: [
            {
              t: 'Confidentiality: anyone can read RAM.',
              why: `Nobody gains much from knowing how many wrong attempts have been made. The asset list asks a different property of a counter.`,
            },
            {
              t: 'Integrity, because a checksum cannot detect a change made on purpose.',
              why: `A checksum is weak against deliberate changes, that's true. But even a perfect integrity check leaves the bigger gap: what happens to the value when power goes.`,
            },
            {
              t: 'Persistence: a reset sets it back to zero.',
              ok: true,
              why: `RAM loses its contents at reset, so the count starts again and so do the attempts. That is why the asset list names persistence for a counter alongside integrity.`,
            },
          ],
        },
      ],
    },
    {
      t: 'widget',
      name: 'threat-model',
      props: { template: 'hsm' },
      title: 'Threat model worksheet: a key-handling device',
      caption:
        "Fill in the assets, adversaries and entry points before you write any mitigation. Then export it to your notebook, because scenario 5 starts from this worksheet. The template is a generic teaching example, not any year's competition system.",
    },
    `## Where trust boundaries go

Entry points lead to the next idea. Inside your code, some data is yours: you produced it and you know its form. Other data was produced by someone else, and it may be anything. The line where data changes from the first kind to the second is a **trust boundary**.

Draw each one on the block diagram. In an embedded system the lines are usually:

- between the device and the **host computer** (USB serial, the provisioning tool);
- between the device and **other devices** (I2C, UART, radio), including genuine devices of the same design;
- between the **bootloader** and the **application**;
- between **stored data** and the code that reads it back, if anyone else could have written the storage.

One rule follows from the drawing: **validate at the boundary, once, completely, before use.**

It helps to change how you think about an incoming message. Until you've checked it, a message that has crossed a boundary is a run of bytes, and you can't yet treat it as a struct with fields you can rely on. Its length field is a claim. Its sender address is a claim. Code past the boundary may rely only on what the boundary code actually checked.`,
    {
      t: 'ascii',
      caption:
        'Trust boundaries for a generic two-device system. Everything outside the double line is untrusted input. That includes the genuine peer device, until its message has been authenticated.',
      text: `   HOST PC (untrusted)                DEVICE A                         DEVICE B
  ┌──────────────────┐        ╔═══════════════════════════╗        ╔═══════════════╗
  │ host tool         │ UART   ║ parser → auth → command   ║  bus   ║ parser → auth │
  │ (attacker may     │───────▶║   ▲        │      handler ║◀──────▶║   …           │
  │  replace it)      │        ║   │        ▼              ║        ╚═══════════════╝
  └──────────────────┘        ║ length/   secrets, state  ║        (authentic only after
                               ║ format    (flash, RAM)    ║         its message verifies)
     debug port ─ ─ ─ ─ ─ ─ ─▶║ checks                    ║
     (disabled or locked)      ╚═══════════════════════════╝`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A message from the host carries a 2-byte length field, and the command handler copies that many bytes into a 64-byte buffer. Where should the check that the length fits go?',
          kind: 'security',
          choices: [
            {
              t: 'In the host tool, before it sends the message.',
              why: `The host side is outside the boundary. An adversary can send bytes without your tool, so a check there protects nothing on the device.`,
            },
            {
              t: 'In the parser at the boundary, before any use.',
              ok: true,
              why: `Validating once, completely, at the boundary means every later piece of code sees only checked values, and no handler can forget the check.`,
            },
            {
              t: 'In every handler that later uses the length, as a second line.',
              why: `Scattered checks are the ones that go missing in one handler. Extra checks can't hurt, but they don't replace one complete check where the data enters.`,
            },
            {
              t: 'After the copy, by testing whether the buffer was overrun.',
              why: `By then the write past the buffer has already happened, and whatever sat next to it is damaged. A check has to come before the use.`,
            },
          ],
        },
      ],
    },
    `## Keeping the attack surface small

Once the boundaries are drawn, count what crosses them. The **attack surface** is the sum of everything an adversary can reach: commands, message types, optional fields, debug features, physical ports. Every item on it has a cost, because each one is code that must be right. So the cheapest defence is to remove things.

- If the specification doesn't require a command, remove it. Hiding it isn't enough.
- If nobody uses a message field, remove it from the format, so there's nothing to parse.
- Compile debug output out of the delivered build, and make sure the build you test is the build you deliver.
- Configure the hardware debug port according to what the platform allows and the rules permit. The options differ by chip. The MSPM0L2228's boot configuration, for example, exposes debug access as enabled, enabled with password, or disabled (see the platform lessons). Check the device documentation; don't assume.`,
    {
      t: 'worked',
      title: 'Trimming a console without breaking the host tool',
      problem: `A course-written specification requires three console commands: \`LIST\`, \`READ\` and \`WRITE\`. The reference firmware you start from also answers \`PING\`, \`DUMP\` (prints a region of flash, added for development) and \`LOG\` (turns verbose output on and off). The host tool your system must work with is given to you. Decide which commands to remove, and how to show that nothing legitimate broke.`,
      steps: [
        {
          ask: 'Which commands does the specification require, and which are candidates for removal?',
          md: `Required: \`LIST\`, \`READ\`, \`WRITE\`. Candidates: \`PING\`, \`DUMP\`, \`LOG\`. Each candidate is attack surface until you show it's needed.`,
        },
        {
          ask: 'Before deleting anything, how do you find out what depends on each candidate?',
          md: `Search the host tool and the test scripts for each command name. Suppose the search shows that \`DUMP\` appears only in a teammate's debugging script, \`LOG\` appears nowhere, and the host tool sends \`PING\` at the start of every session to find the device.`,
        },
        {
          ask: 'What happens to PING?',
          md: `It stays. Remove it and the given host tool can no longer find the device, so \`LIST\`, \`READ\` and \`WRITE\` all fail in practice even though their code is untouched. A command that a tool you must work with relies on is a functional requirement in disguise.

Record it in the requirements list with its source (the host tool), make it return a fixed reply that reads nothing from storage, and keep it on the interface list for review. \`DUMP\` and \`LOG\` are removed from the source, not hidden behind a flag.`,
        },
        {
          ask: 'What shows the change is safe and complete?',
          md: `Two kinds of evidence, both on the delivered image:

- The functional suite, driven through the given host tool, still passes for \`LIST\`, \`READ\` and \`WRITE\`.
- Negative tests: \`DUMP\` and \`LOG\` are refused like any unknown command, and a string search of the image finds no trace of either.`,
        },
      ],
      takeaway: `Remove what the specification doesn't require, but first search for everything that calls it. The functional suite run through the real host tool is what tells you the trim was safe.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      md: `**Changing the debug configuration of a board.** Disabling or password-protecting debug access is a security control, and it's also how teams lock themselves out. Once the port is disabled, the port can't be used to undo it, and a board you can't reprogram is a board you can't test.

Before you set a debug or boot option, read in the device documentation how that option is reversed, and try it on a spare development board, never your only one. Make sure the rules for the year allow the change at all: in the competition part of the boot chain is MITRE's, and some protections are applied by the supplied bootloader rather than by you. Keep a known-good image you can load once access is restored.`,
    },
    `## Where secrets live

Now for the assets themselves. For each secret, answer five questions in the design document:

1. **Who creates it, and when?** It might be at deployment build time, at per-device build time, or on the device from a random number generator.
2. **Which devices hold it?** Fewer is better. A key present in every device is lost when any one device is.
3. **Where on the device?** Flash, a dedicated key store if the chip has one, or RAM only while it's in use.
4. **What can read it?** Code only, or also a debug probe, a bootloader, a flash dump?
5. **What happens when one device is opened?** This is the question that separates a global key from per-device keys.

The safest secret is one you never store, so don't store what you can avoid storing. Here are three ways that works out:

- A device that only *verifies* signatures needs a public key, which isn't a secret at all.
- A device that checks a PIN can store a salted, slow hash of the PIN and never the PIN itself.
- A device that needs a different key per peer can derive each one from a single master secret held only by the provisioning tool.`,
    {
      t: 'callout',
      kind: 'hw',
      title: 'What the hardware gives you differs by chip',
      md: `Where you can keep a secret depends on the chip, so here is what's known about the two recent eCTF microcontrollers.

The device headers for both list a hardware AES engine and a true random number generator (MAX78000, used in 2024 and 2025; MSPM0L2228, used in 2026). The MSPM0L2228 header also lists a key-store controller.

For the MSPM0L2228, TI's datasheet (SLASF94A, sections 8.19 to 8.21) describes three blocks: an AES engine for 128- and 256-bit keys with GCM, CCM, CBC and CTR modes, a true random number generator, and a key store for up to four AES keys. The key store is meant to be loaded by early boot code, so that later code can use the keys without reading them.

For the MAX78000, Analog Devices' datasheet could not be opened for this course. So only what its SDK header shows is stated here: AES with 128-, 192- and 256-bit keys, and a TRNG.

In both cases, read the datasheet section, and how the block must be configured, before a design depends on it. On an ESP32 you own, flash encryption and eFuse key storage play a similar role, with the differences described in the security section.`,
    },
    `## What the device does when a check fails

Every check has a failure path, and the failure path is part of the design. The principle to design it by is **fail closed**: when anything unexpected happens, the device ends in the *more restrictive* state. "Unexpected" covers a lot: a malformed message, a verification error, a timeout, a failed flash write, a random number generator that reports an error.

In code, you get this from how you structure a function:

- Initialise the result to "refused", and change it only on the single path where every check passed.
- Check the return value of every cryptographic and storage call. If you ignore an error from a verify function, you've accepted a forgery.
- Make the default branch of every \`switch\` on message type a refusal.
- After a failure, clear partial state: a half-received message, session flags, key material in RAM.

The handler below puts those rules together.`,
    {
      t: 'code',
      lang: 'c',
      status: 'pseudo',
      caption: 'The shape of a fail-closed command handler',
      code: `int handle_read(const uint8_t *msg, size_t n) {
    int result = ERR_REFUSED;                 /* default answer */
    struct request req;

    if (parse_request(msg, n, &req) != 0) goto out;      /* boundary check */
    if (!session_is_authenticated())      goto out;      /* who is asking */
    if (!permitted(req.object, PERM_READ)) goto out;     /* may they do this */
    if (load_object(req.object, buf, sizeof buf) != 0) goto out;

    send_response(buf, req.object_len);
    result = OK;
out:
    wipe(buf, sizeof buf);                    /* nothing sensitive left behind */
    return result;
}`,
      explain: [
        {
          lines: '2',
          md: `The variable starts as a refusal. So any early exit returns a refusal, and nobody has to remember to set it.`,
        },
        {
          lines: '5-8',
          md: `These are four independent gates in a fixed order. Is the input well-formed? Is the requester authenticated? Is the requester authorised for this object? Did the storage read succeed? Failing any one jumps to the exit.`,
        },
        {
          lines: '12-13',
          md: `The cleanup runs on every path, including the refusals. That matters because the buffer may already hold the object even when the function is about to refuse.`,
        },
      ],
    },
    {
      t: 'predict',
      q: `A device verifies a firmware signature with a library call that returns 0 for "valid" and a negative number for any error. The code is \`if (verify(sig, img) == -1) reject();\` followed by installing the image. The library returns -2 when the signature is the wrong length. What happens to an image with a truncated signature?`,
      choices: [
        {
          t: 'It is rejected, because the signature is invalid.',
          why: `You're right that the signature is invalid. But the code only rejects one specific error value. Trace which branch a return value of -2 takes.`,
        },
        {
          t: 'It is installed.',
          ok: true,
          why: `-2 isn't equal to -1, so reject() isn't called and execution falls through to the install. The check tested for one particular failure when it should have tested for success.`,
        },
        {
          t: 'The device crashes.',
          why: `Nothing here faults. The library handled the bad length and reported it. It was the caller that ignored the report.`,
        },
      ],
      reveal: `This code fails **open**: any outcome the author didn't anticipate is treated as success. The author thought of one error value, -1, and the library had others.

The fail-closed form tests for the one good value: \`if (verify(sig, img) != 0) reject();\`. Now every value except success leads to a rejection, including ones nobody thought of.

As a reviewer, you find this class of weakness by reading every comparison against a return value and asking "what are all the values this can return?".`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A device receives a message whose type byte matches none of the cases below. What does the handler return?',
          kind: 'code',
          code: `int dispatch(const struct msg *m) {
    int result = ERR_REFUSED;
    switch (m->type) {
    case MSG_LIST:  result = do_list(m);  break;
    case MSG_READ:  result = do_read(m);  break;
    default:        result = OK;          break;
    }
    return result;
}`,
          lang: 'c',
          choices: [
            {
              t: 'ERR_REFUSED, because the result was set to a refusal on the first line.',
              why: `It starts as a refusal, but the default branch overwrites it before the function returns. Trace the unknown type through the switch.`,
            },
            {
              t: 'OK, because the default branch overwrites the refusal.',
              ok: true,
              why: `An unexpected type takes the default branch, which reports success. Any caller that acts on OK has now been told an unknown message succeeded. The default branch should be a refusal.`,
            },
            {
              t: 'Undefined: C leaves unmatched cases open.',
              why: `C defines this case: control goes to the default branch, or past the switch if there is none. The problem is what this default branch does.`,
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Common mistake: trusting the host tool',
      md: `Teams write the host tool and the firmware together. As a result the firmware quietly assumes the tool's behaviour: lengths are sane, commands arrive in order, the PIN was checked on the PC.

Nothing obliges an adversary to use your tool. So a check that exists only on the host doesn't exist, as far as security goes.

The same applies to another device on the bus. A genuine peer, running your own firmware, can be replaced by something that sends whatever it likes.`,
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'One shared key, or a key per device?',
      md: `A single key compiled into every device is the simplest design that works, which is why insecure reference designs often use it. Its cost is that every device is exactly as secret as the easiest device to open.

The alternative is per-device keys, derived from a master secret that never leaves the build system. What does that cost you? One key-derivation call in the provisioning tool, and a lookup or derivation on whichever device talks to many peers. In exchange, the loss of one device exposes one device.

For signatures the question disappears. Devices hold a public key, and only the build system holds the signing key.`,
    },
    {
      t: 'figure',
      caption:
        'The same three devices with one shared key (left) and with per-device keys derived from a master secret that stays in the build system (right). The shaded device is the one an attacker has opened.',
      svg: `<svg viewBox="0 0 700 245" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor" role="img" aria-label="With one shared key, opening device A exposes all devices; with per-device keys, opening A exposes only key A">
<path d="M350 16V232" fill="none" stroke="var(--line)" stroke-width="1.5"/>
<text x="170" y="30" text-anchor="middle" font-weight="600" fill="currentColor">One shared key</text>
<text x="530" y="30" text-anchor="middle" font-weight="600" fill="currentColor">Per-device keys</text>
<text x="170" y="74" text-anchor="middle" fill="var(--muted)">same K compiled into each</text>
<rect x="430" y="46" width="200" height="36" rx="6" fill="var(--surface)" stroke="currentColor" stroke-width="1.5"/>
<text x="530" y="69" text-anchor="middle" fill="currentColor">Build system: master</text>
<g fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="4 4">
<path d="M480 82L430 110M530 82V110M580 82L630 110"/>
</g>
<rect x="30" y="110" width="80" height="60" rx="6" fill="var(--bad-soft)" stroke="var(--bad)" stroke-width="2"/>
<rect x="130" y="110" width="80" height="60" rx="6" fill="var(--bad-soft)" stroke="var(--bad)" stroke-width="1.5" stroke-dasharray="5 4"/>
<rect x="230" y="110" width="80" height="60" rx="6" fill="var(--bad-soft)" stroke="var(--bad)" stroke-width="1.5" stroke-dasharray="5 4"/>
<rect x="390" y="110" width="80" height="60" rx="6" fill="var(--bad-soft)" stroke="var(--bad)" stroke-width="2"/>
<rect x="490" y="110" width="80" height="60" rx="6" fill="var(--ok-soft)" stroke="var(--ok)" stroke-width="1.5"/>
<rect x="590" y="110" width="80" height="60" rx="6" fill="var(--ok-soft)" stroke="var(--ok)" stroke-width="1.5"/>
<g text-anchor="middle" fill="currentColor">
<text x="70" y="134">Device A</text><text x="70" y="156">K</text>
<text x="170" y="134">Device B</text><text x="170" y="156">K</text>
<text x="270" y="134">Device C</text><text x="270" y="156">K</text>
<text x="430" y="134">Device A</text><text x="430" y="156">K_A</text>
<text x="530" y="134">Device B</text><text x="530" y="156">K_B</text>
<text x="630" y="134">Device C</text><text x="630" y="156">K_C</text>
<text x="170" y="204">Opening A exposes K,</text>
<text x="170" y="224">so B and C are exposed too</text>
<text x="530" y="204">Opening A exposes K_A only;</text>
<text x="530" y="224">B and C keep their keys</text>
</g>
</svg>`,
    },
    {
      t: 'exercise',
      prompt: `A design has these secrets. For each, state the smallest set of places it needs to exist, and what an attacker gains by extracting the contents of one field device.

1. The key used to sign firmware updates.
2. The key a sensor node uses to authenticate its readings to the base station.
3. The user's 6-digit PIN for the base station console.`,
      hints: [
        `For (1), start with what a field device does with the key. Does it sign, or does it verify?`,
        `For (2), compare two designs: "one key for all nodes", and "one key per node, derived from the node ID". What does opening one node give the attacker in each?`,
        `For (3), the base station must be able to *check* a PIN. Does checking a PIN require storing the PIN itself?`,
      ],
      solution: `1. **Signing key**: it lives in the build or release system only. Devices hold the matching public key, so extracting a device yields nothing that can sign.
2. **Node authentication key**: the node holds its own key. The base station has two options: hold one key per node, or hold a master secret and derive each node's key from its ID. Extracting a *node* yields that node's key only. Extracting the *base station* yields all of them. That's why the base station is the device whose storage protection matters most, and you should say so in the threat model.
3. **PIN**: the base station holds a salted hash from a deliberately slow function, and never the PIN itself. Be realistic about what that buys you. There are only a million possible PINs, so a hash slows an offline search down and doesn't prevent it. The real protections are the attempt limit and protection of the stored hash. State that honestly in the security argument.`,
    },
    `## A harder case: a boundary inside the device

So far the boundaries have been at the edges of the device. Here's one that isn't. A device has a bootloader that verifies and starts an application. The application later needs to store an update for the bootloader to install. Where is the trust boundary?

It runs between the two, and data crosses it in the *reverse* direction from the one you first think of. You'd expect the application to be wary of the bootloader's data. In fact the bootloader must treat everything the application wrote to the update area as untrusted, because the application is the larger, more exposed piece of code.

So the bootloader re-verifies the stored image itself, on every boot, with its own key and its own copy of the minimum version. It doesn't rely on a "verified" flag written by the application.

You can take a general rule from this: **the component that enforces a property keeps the state that property depends on.**`,
  ],
  quiz: [
    {
      q: 'In which order should these be produced?',
      kind: 'arch',
      choices: [
        {
          t: 'Cipher choice, message format, threat model, requirements.',
          why: `If you choose mechanisms first, they get justified afterwards, if at all. And any interface nobody listed stays unprotected.`,
        },
        {
          t: 'Requirements, threat model, trust boundaries, mechanisms.',
          ok: true,
          why: `Each step is the input to the next. Requirements say what must hold, the threat model says against whom and where, and then you choose mechanisms to cover it.`,
        },
        {
          t: 'Code first; document the threat model once it works.',
          why: `A threat model written after the code describes what was built, which may not be what was needed. It also rarely leads to anyone removing anything.`,
        },
      ],
    },
    {
      q: 'A genuine second device of the same product sits on the bus. How should the first device treat its messages?',
      kind: 'security',
      choices: [
        {
          t: 'As trusted, because a genuine device runs the same reviewed firmware as this one.',
          why: `The bus carries bytes. It doesn't carry any proof of which firmware produced them, and anything attached to those wires can send the same bytes.`,
        },
        {
          t: 'As untrusted until each message is authenticated and validated.',
          ok: true,
          why: `Trust has to come from a cryptographic property of the message that you've verified. Where the message appears to come from doesn't count.`,
        },
        {
          t: 'As trusted whenever the sender address field matches a provisioned device.',
          why: `An address is a value inside the message, chosen by whoever sent it. So it tells you what the sender claims to be, which isn't the same as who the sender is.`,
        },
      ],
    },
    {
      q: 'Which change reduces attack surface?',
      kind: 'arch',
      choices: [
        {
          t: 'Encrypting the output of the debug console with a per-device key.',
          why: `The console and all its commands are still reachable. You've also added code, which is more that has to be right.`,
        },
        {
          t: 'Removing from the image a diagnostic command the specification does not require.',
          ok: true,
          why: `Code that isn't in the image can't be reached, and it can't be wrong.`,
        },
        {
          t: 'Renaming the diagnostic command to a long string that is hard to guess.',
          why: `The command string is stored in the firmware image, so anyone who has the image can read it there.`,
        },
      ],
    },
    {
      q: 'A flash write that stores the new failed-attempt count returns an error. What is the fail-closed behaviour?',
      kind: 'security',
      choices: [
        {
          t: 'Continue with the comparison; the count can be written again on the next attempt.',
          why: `If the count can't be stored, then an attempt is being made without being charged for. That's exactly the condition the counter exists to prevent.`,
        },
        {
          t: 'Refuse this attempt and all further ones until storage works.',
          ok: true,
          why: `Without a working counter the device can't uphold the limit, so it takes the more restrictive state.`,
        },
        {
          t: 'Reset the count to zero so that the storage area is in a known state again.',
          why: `Think about an attacker who can cause write errors. This would hand them a way to get fresh attempts whenever they like.`,
        },
      ],
    },
    {
      q: 'What does a field device need in order to check that a firmware update came from the vendor?',
      kind: 'concept',
      choices: [
        {
          t: "The vendor's signing key, stored in protected flash.",
          why: `A device that holds the signing key can produce valid updates. So can anyone who extracts that key from the device.`,
        },
        {
          t: "The vendor's public verification key.",
          ok: true,
          why: `Verifying only needs the public half of the key pair. Nothing on the device lets anyone create a signature.`,
        },
        {
          t: 'A symmetric key shared with the vendor, and a MAC.',
          why: `Functionally this works. The trouble is that the key that verifies a MAC also creates one, so every device would then hold the ability to authorise updates.`,
        },
      ],
    },
    {
      q: 'A bootloader relies on a flag in flash, written by the application, saying "update already verified". What is the design flaw?',
      kind: 'arch',
      choices: [
        {
          t: 'Reading a flag from flash on every boot is slow compared with verifying once at install time.',
          why: `Speed isn't the issue here. Ask who is able to set the value that the bootloader's decision depends on.`,
        },
        {
          t: 'The enforcer depends on state that a less trusted component controls.',
          ok: true,
          why: `Anything that compromises or imitates the application can set the flag. That makes the bootloader's check only as strong as the application.`,
        },
        {
          t: 'A single bit can flip by accident; the flag should be a multi-bit pattern instead.',
          why: `Redundant encoding does help against accidental corruption and some fault injection. But the application can write two bits as easily as one, so it doesn't address who controls the value.`,
        },
      ],
    },
  ],
};

const blocks3: Lesson = {
  id: 'ectf-prep-building-blocks',
  title: 'Defensive building blocks and how to verify them',
  minutes: 75,
  summary: `Six building blocks: authentication, protected data, freshness, signed updates, access control and provisioning. For each one you'll see the design choice, the usual mistake, and the test that catches it.`,
  skills: ['ectf-prep-building-blocks', 'ectf-prep-negative-tests'],
  blocks: [
    `## Why each building block has to be matched to a requirement

In the last lesson you decided where the boundaries are and what needs protecting. Now you need mechanisms to do the protecting. Each **defensive building block** (a MAC, an AEAD, a counter, a signature; we'll define each as we reach it) provides specific properties and no others.

That last part is where designs go wrong. A design is weak when it uses a block that doesn't provide the property the requirement needs, even if the block itself is strong.

Here's an example. A door reader opens when it receives a correctly encrypted "open" message from a credential. The cipher is strong and so is the key. Now suppose someone records one genuine message and sends it again. The door opens for them too.

No cryptography was broken there. Encryption doesn't provide freshness (the property that a message works only once), and the design never asked for it.

So the work in this lesson has two halves. First you match each block to a requirement. Then you prove with a negative test that the property really holds in your implementation.`,
    FRAMING,
    `## A map of which block gives which property

Start from what you need, in the left column, and read across. The right column is as important as the middle one: it lists what the block leaves uncovered.

| You need | Building block | It does **not** give you |
|---|---|---|
| Nobody can read the data | Encryption | Detection of changes; proof of origin |
| Changes are detected and the sender is known (shared key) | Message authentication code (HMAC, CMAC) | Secrecy; freshness; proof to a third party |
| Changes are detected and the signer is known (verifier holds no secret) | Digital signature (ECDSA, EdDSA, RSA-PSS) | Secrecy; freshness |
| Secrecy and integrity together | Authenticated encryption with associated data (AEAD: AES-GCM, ChaCha20-Poly1305) | Freshness; protection if a nonce repeats |
| A message is accepted once | Counter, or a nonce chosen by the verifier | Anything, unless it is covered by the MAC, signature or AEAD tag |
| Separate keys for separate purposes | Key derivation function (HKDF, NIST SP 800-108 constructions) | More entropy than the input secret had |`,
    {
      t: 'check',
      questions: [
        {
          q: 'A configuration record in flash is not secret, but a change to it must be detected. The device that checks it shares a key with the tool that writes it. Which single building block fits best?',
          kind: 'security',
          choices: [
            {
              t: 'Encryption of the record.',
              why: `Encryption hides the content, which this record doesn't need, and its row in the table says it gives no detection of changes.`,
            },
            {
              t: 'A MAC over the record under the shared key.',
              ok: true,
              why: `A MAC detects changes and shows the record came from a holder of the shared key, and secrecy isn't asked for. That matches the second row of the table.`,
            },
            {
              t: 'A counter stored next to the record and bumped on each write.',
              why: `A counter only helps when it's covered by a MAC, signature or tag. On its own anyone can change the record and the counter together.`,
            },
            {
              t: 'A KDF applied to the shared key before writing.',
              why: `A KDF makes separate keys for separate purposes. It doesn't protect any data by itself, so the record could still be changed unnoticed.`,
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'security',
      title: 'Use reviewed primitives; write the protocol',
      md: `Do not implement a cipher or hash yourself in a design that matters. Use a maintained library or the chip's hardware engine. (The 2024 and 2026 example repositories name wolfSSL as an optional choice, and ESP-IDF ships mbedTLS.)

That doesn't leave you without design work. Your part is the protocol around the primitive: what is authenticated, with which key, and what makes a message fresh. That's also where most real weaknesses are.`,
    },
    `## 1. Authentication and authorisation between devices

When a message arrives from another device, there are two questions to ask about it. **Authentication** answers "who sent this?". **Authorisation** answers "is that party allowed to do this?". They are separate checks, and you do them in that order, because you can't decide what someone is allowed to do until you know who they are.

*Design choices.* There are two families.

With a shared key, each side proves it knows the key by computing a **message authentication code (MAC)**: a short value calculated from a key and some data, which only a holder of the key can produce. The MAC is computed over data the other side chose (that's called challenge-response) or over a counter.

With signatures, a device presents a certificate-like blob that was signed at provisioning, and proves it possesses the matching private key.

Which should you pick? Shared keys are cheaper on a small microcontroller. Signatures avoid placing the same secret on both ends.

One caution if you go the signature route. A device that *creates* ECDSA signatures needs a secret per-signature value that is never repeated and never predictable. Two signatures made with the same value reveal the private key. So use the library's signing function as provided (many derive that value deterministically from the key and the message), and never supply the value yourself.

*Bind everything that matters into the authenticated data:* both identities, the direction, the message type, the command and its parameters, and the freshness value. The reason is that anything outside the MAC can be changed by whoever relays the message.

*Common mistakes.*
- Authenticating the session, then accepting unauthenticated commands inside it.
- Comparing MACs with an early-exit comparison. The response time then reveals how many leading bytes were right.
- Sending permissions as a field the requester fills in ("role = admin"), without anyone trusted having signed them.
- Using one key in both directions with the same message layout. A device's own message can then be reflected back at it.

*Negative tests.* Each of these must be refused:
- a message with one bit flipped anywhere;
- a valid message for device B, presented to device C;
- a valid message of type X, replayed as type Y;
- a request for an operation outside the requester's permissions, even though the requester authenticated correctly.`,
    `## 2. Protecting data in transit and at rest

*Design choice.* Use an **AEAD**, which stands for authenticated encryption with associated data. It takes four inputs: a key, a **nonce** (a number that must be different for every message), the plaintext, and optional **associated data** (header fields sent in clear but authenticated). It produces ciphertext and a **tag**, the value that lets the receiver detect any change.

Decryption has only two outcomes. It returns the plaintext, or it returns a failure. It never hands you unauthenticated plaintext.

*The one rule of AEADs:* a (key, nonce) pair is used **once**. Here's what breaking the rule costs with AES-GCM: two messages under the same key and nonce reveal the XOR of their plaintexts and allow forgeries. NIST SP 800-38D states the uniqueness requirement and the limits on how many messages one key may protect.

*How to get unique nonces on a microcontroller.* A counter is the reliable way: one per key, per direction, incremented for every message, never reset.

The catch is where the counter lives. If it's in RAM it restarts after a reset, and then old nonces come round again. So you either persist it, or derive a fresh session key at every start-up from a value that never repeats.

What about random nonces? They depend on the quality of the random number generator and on the number of messages. For AES-GCM with random 96-bit nonces, NIST SP 800-38D limits one key to 2^32 encryptions, which keeps the chance of any repeat negligible. A counter has no such limit until it runs out.

*At rest.* The same AEAD protects stored data. Use the storage location (slot number, record index, version) as associated data. Then a valid ciphertext can't be moved to another slot, or replaced with an older copy of itself, without the tag check noticing.

*Common mistakes.*
- Encryption without authentication (CBC or CTR with no MAC).
- A fixed nonce.
- A nonce counter that resets on power-up under a long-lived key.
- Using decrypted data before checking the tag.
- Storing the key beside the ciphertext with no additional protection. That's obfuscation.
- Shortening the tag to save bytes without working out what forgery probability that leaves.

*Negative tests.*
- Flip one bit in the ciphertext, then in the tag, then in the associated data. Each must fail, and no plaintext byte may be returned or acted on.
- Encrypt the same plaintext twice and require different outputs. Do it again across a reset and compare the nonces.
- Move a stored record to another slot, and put an older copy back in its place. Both must be rejected.`,
    {
      t: 'check',
      questions: [
        {
          q: 'What is wrong with this sequence for reading a stored settings record?',
          kind: 'code',
          lang: 'c',
          code: `aead_decrypt(key, nonce, ad, ct, ct_len, tag, out);
apply_settings(out);`,
          choices: [
            {
              t: 'The associated data should have been encrypted along with the settings.',
              why: `Associated data is meant to travel in clear and be authenticated. Putting it in the ciphertext wouldn't fix what happens on the second line.`,
            },
            {
              t: 'The return value is ignored, so a failed tag still applies `out`.',
              ok: true,
              why: `Decryption reports a tag failure through its result. Ignoring it means tampered settings are applied, which is the "use before checking the tag" mistake. Check for the success value before touching \`out\`.`,
            },
            {
              t: 'The nonce should be random, not derived from the slot.',
              why: `The rule is that a (key, nonce) pair is never reused; how you get there is a design choice. Nothing in this code shows the nonce is wrong, and the bug is elsewhere.`,
            },
          ],
        },
      ],
    },
    {
      t: 'widget',
      name: 'crypto-lab',
      props: { tab: 'aead' },
      title: 'AES-GCM: tamper, and reuse a nonce',
      caption:
        'Try it yourself. Encrypt, flip one ciphertext bit and watch decryption fail. Then encrypt two messages with the same nonce and compare the ciphertexts. This runs real WebCrypto in your browser on data you type.',
    },
    {
      t: 'worked',
      title: 'Choosing a nonce scheme for a key that never changes',
      problem: `A course-written sensor sends one AES-GCM message per second, under one key fixed for its planned 10-year service life. The team has three nonce schemes on the table:

- **(a)** a counter in RAM;
- **(b)** a random 96-bit nonce from the chip's random number generator for every message;
- **(c)** a counter persisted in flash.

Choose one, and say how you'd show it works without breaking the receiver.`,
      steps: [
        {
          ask: 'Which option breaks the one rule of AEADs outright?',
          md: `(a). A RAM counter restarts at every reset, so nonces that were already used under this key come round again. It's out, however convenient it is.`,
        },
        {
          ask: 'How many messages does the key protect over its life?',
          md: `One year is 365 × 24 × 3600 = 31,536,000 seconds. Ten years at one message per second is 10 × 31,536,000 = **315,360,000** messages.`,
        },
        {
          ask: 'Does (b) stay within the limit NIST SP 800-38D sets for random 96-bit nonces?',
          md: `The limit is 2^32 = 4,294,967,296 encryptions per key. 315,360,000 / 4,294,967,296 ≈ 0.073, so ten years uses about 7.3 % of it. Put the other way, at one message per second the limit is reached after 2^32 / 31,536,000 ≈ 136 years. By count, (b) fits.`,
        },
        {
          ask: 'What does (b) depend on that the count does not show?',
          md: `The quality of the random number generator, and what the code does when it fails. If the generator reports an error, the fail-closed answer is to send nothing. Falling back to a fixed or zero nonce would turn one fault into nonce reuse.

(c) is sound too. Its cost is a flash write for every message, which you'd have to weigh against flash wear and the time each write takes.`,
        },
        {
          md: `Decision: (b), with the generator's return value checked before every encryption. Verify it with three tests: the same plaintext sent twice gives different outputs, including across a reset; a host build with the random call made to fail sends nothing; and the receiver still decrypts every genuine message in a long run, so the functional link is unharmed.`,
        },
      ],
      takeaway: `Rule out the options that can repeat a nonce, then check the survivors against the message count over the key's whole life. Whatever you pick, decide what happens when its source of uniqueness fails, and test that path.`,
    },
    `## 3. Freshness

Think back to the door reader at the start of this lesson. A recorded message is authentic forever, because its MAC or tag never stops being correct. **Freshness** is what stops yesterday's authentic message from working today. There are three ways to get it.

*Counter.* The sender includes a counter that only increases. The receiver stores the highest value it has accepted and refuses anything not greater. This needs one message and no round trip. The price is persistent state on both sides, and a plan for the counter running out.

*Challenge-response.* The receiver sends a random nonce, and the sender returns a MAC over it. This needs no persistent state, but it takes two messages. It also depends on the nonce being unpredictable: if an attacker can predict it, they can collect a response in advance.

*Timestamps* work only where the receiver has a trustworthy clock, which most small devices lack.

*Common mistakes.*
- The counter is not covered by the MAC.
- The comparison is "greater than or equal".
- The receiver updates its stored counter before the MAC is verified. A forged message with a huge counter then locks out the genuine sender.
- The counter is kept in RAM and returns to zero after a reset.

*Negative tests.*
- Deliver a valid message twice: the second is refused.
- Deliver messages 5 then 4: 4 is refused.
- Send a forged message with a huge counter, then the next genuine one: the genuine one is still accepted.
- Reset the receiver and replay the last message it accepted before the reset: refused.

### Authentic is not the same as fresh

These two properties are confused more often than any others in this lesson, so let's walk through one message, step by step. A controller sends \`open, counter = 41\` with a correct MAC, and an observer records the bytes.

1. The actuator verifies the MAC, and it's correct. The actuator now knows the controller produced these bytes **at some time**. That is authenticity (and integrity).
2. The actuator compares 41 with its stored 40, and 41 is greater. It now also knows it has **not acted on this message before**. That is freshness. It stores 41 and opens.
3. An hour later the observer sends the recorded bytes. Step 1 gives the same answer as before: the MAC is still correct, and always will be. Only step 2 differs, because 41 is not greater than 41.

Now try removing each check in turn. Remove step 2 and the recording works for ever, although the cryptography is flawless. Remove step 1 and anyone can write \`counter = 42\` themselves.

Would encrypting the message help? It changes neither outcome, because the observer never needed to read the message in order to resend it.`,
    {
      t: 'figure',
      caption:
        'The walk-through as a sequence: the genuine message passes both checks, and the recorded copy passes the MAC check again but fails the counter check, because 41 is not greater than the stored 41.',
      svg: `<svg viewBox="0 0 700 260" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor" role="img" aria-label="A genuine message with counter 41 is accepted; the same bytes sent again later pass the MAC check but are refused by the counter check">
<defs><marker id="ectf-b3-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<g fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="3 5">
<path d="M90 40V215M280 40V215M470 40V215"/>
</g>
<text x="90" y="28" text-anchor="middle" font-weight="600" fill="currentColor">Controller</text>
<text x="280" y="28" text-anchor="middle" font-weight="600" fill="currentColor">Observer</text>
<text x="470" y="28" text-anchor="middle" font-weight="600" fill="currentColor">Actuator</text>
<path d="M90 82H466" fill="none" stroke="currentColor" stroke-width="2" marker-end="url(#ectf-b3-arrow)"/>
<text x="185" y="72" text-anchor="middle" fill="currentColor">open, counter = 41</text>
<rect x="215" y="94" width="130" height="28" rx="5" fill="var(--surface)" stroke="currentColor" stroke-width="1"/>
<text x="280" y="113" text-anchor="middle" fill="currentColor">records bytes</text>
<rect x="480" y="60" width="210" height="50" rx="6" fill="var(--ok-soft)" stroke="var(--ok)" stroke-width="1.5"/>
<text x="490" y="80" fill="currentColor">MAC ok; 41 &gt; stored 40</text>
<text x="490" y="100" fill="currentColor">stores 41, opens</text>
<path d="M280 182H466" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="7 4" marker-end="url(#ectf-b3-arrow)"/>
<text x="375" y="172" text-anchor="middle" fill="currentColor">same bytes, later</text>
<rect x="480" y="160" width="210" height="50" rx="6" fill="var(--bad-soft)" stroke="var(--bad)" stroke-width="1.5"/>
<text x="490" y="180" fill="currentColor">MAC still ok</text>
<text x="490" y="200" fill="currentColor">41 not &gt; 41: refused</text>
<text x="20" y="248" fill="var(--muted)">Authenticity answers the same both times; only freshness changes.</text>
</svg>`,
    },
    {
      t: 'predict',
      q: `A receiver keeps \`last_seen\` and accepts a message when \`counter >= last_seen\`, then sets \`last_seen = counter\`. An observer records the most recent genuine message. Can the recording be used?`,
      choices: [
        {
          t: 'No: the counter in the recording is not greater than last_seen.',
          why: `You're right that it isn't greater. But look at the comparison the code actually performs, and at what it does when the two values are equal.`,
        },
        {
          t: 'Yes: its counter equals last_seen, and equality is accepted.',
          ok: true,
          why: `The most recent message can be repeated as often as the observer likes, until a newer genuine one arrives. The comparison has to be strictly greater.`,
        },
        {
          t: 'Only if the observer also knows the MAC key.',
          why: `A replay reuses a message whose MAC is already valid. Resending bytes you recorded doesn't need a key.`,
        },
      ],
      reveal: `One character decides this: the code says "greater than or equal" where it should say "greater than". An off-by-one in a freshness check is among the most common findings in a protocol review.

The test that catches it is trivial. Send the same valid message twice, and require the second to be refused.`,
    },
    {
      t: 'widget',
      name: 'c-lab',
      title: 'Exercise: make the freshness check correct',
      props: {
        title: 'Freshness check',
        prompt: `The function \`accept()\` decides whether a message is taken. The test bench sends eight messages: a valid one, the same one again, the next one, a **forged** message with a large counter (its tag does not verify), then the genuine sender's next message, an old one, the largest possible counter, and a counter that has wrapped to 0.

The required result is \`10101010\`: the repeat, the forgery, the old message and the wrapped counter are refused, and the genuine message after the forgery is still accepted.

Fix \`accept()\`. Do not change \`main\`.`,
        starter: FRESH_START,
        solution: FRESH_SOL,
        tests: [{ name: 'repeat, forgery, old and wrapped messages refused', stdout: '10101010\n' }],
        hints: [
          'Run it first and compare the output with the required string position by position. Which messages are wrongly accepted, and which genuine one is wrongly refused?',
          'The second message has the same counter as the first. Which comparison lets it through?',
          'The fourth message is forged, yet it changed `last_seen`. Nothing an unauthenticated message says may change stored state: check `tag_ok` before anything else.',
        ],
        explain: `Three rules are now in the code: verify before believing any field, require a strictly greater counter, and move stored state only on full acceptance. The last test value shows the end of the counter's life: after 0xFFFFFFFF nothing is greater, so the device refuses everything. That is the fail-closed outcome; a real design must say what happens then (a 64-bit counter, or re-keying). This program was also compiled and run with gcc on a host.`,
      },
      caption: "This runs in the app's C interpreter on the simulated Bench-MCU.",
    },
    {
      t: 'widget',
      name: 'replay-attack',
      props: { defence: 'counter' },
      title: 'See it between two devices',
      caption:
        'Capture a message between the two simulated devices and send it again. Try it three ways: with no defence, with a counter, and with a verifier-chosen nonce. This is a simulation of the protocol logic only.',
    },
    {
      t: 'callout',
      kind: 'safe',
      md: `**Freshness tests can leave a receiver stuck.** A genuine message with the largest possible counter moves the receiver's stored value to the end of its range, after which nothing is greater. On an implementation with the store-before-verify bug, the forged huge counter does the same. On a real board, a counter kept in flash stays there after the test, and the device you test on will refuse its genuine partner until that state is reset.

Run these tests on a development unit, with a documented way to return it to a freshly provisioned state that you've tried once beforehand. Run the functional suite after resetting, so you know the pair talks again before you move on.`,
    },
    `## 4. Secure firmware update and preventing unauthorised modification

An update mechanism is a way to replace the code on a device, so it's the most valuable thing an attacker could take over. A sound one has three properties, and each has its own mechanism:

- **Only the vendor's images run.** You get this from a signature over the image *and* its header (version, length, target), verified with a public key stored where the update can't overwrite it. The signature is verified **at boot, every boot**, and not only at install time, because flash can change between install and boot.
- **Old images do not come back.** This is **anti-rollback**. The device stores a minimum version in a place that can only move forward, and compares strictly. It raises the minimum only after the new image has been verified (and, in careful designs, after it has booted successfully).
- **An interrupted update does not brick the device.** Write to a second slot, or keep the loader able to receive again. Switch over as the last, small, atomic step.

*Common mistakes.*
- A CRC or bare hash used as if it were authentication. Anyone can compute either.
- Comparing only the first bytes of a hash.
- Accepting a signature "if the library did not return an error" without checking for the success value. (You saw this one in the architecture lesson.)
- The version field outside the signed data.
- The signature checked after the image has already been written over the running one.
- The length taken from the header and used for a copy before the signature check.
- A "force" or "factory" path that skips the checks.
- Verification at install time only.

*Negative tests.*
- An image with one byte changed is refused.
- An image signed with a different key is refused.
- A correctly signed older version is refused.
- A correctly signed image for a different device model or deployment is refused.
- An image whose header length is larger than the slot is refused before anything is written.
- Power removed mid-update leaves a device that still boots.`,
    {
      t: 'widget',
      name: 'secure-boot-chain',
      props: { platform: 'generic' },
      title: 'Tamper, swap a key, roll back',
      caption:
        "Modify a stage, replace a key, or present an older version, then see at which stage boot stops and why. This is a model of the verification logic, not of any specific chip's boot ROM.",
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A device has two image slots and is running from slot A. A new image arrives. Which order keeps the device bootable and refuses a forged image?',
          kind: 'arch',
          choices: [
            {
              t: 'Write to slot A, verify the signature, then reboot.',
              why: `Writing over the running image first means a forged or interrupted image has already destroyed the good one by the time the check runs.`,
            },
            {
              t: 'Write to slot B, verify it, then switch over.',
              ok: true,
              why: `Slot A stays intact until the very last, small step. A bad signature or a power cut before the switch leaves the old image to boot.`,
            },
            {
              t: 'Write to slot B, switch over, then verify on the next boot.',
              why: `Verifying at boot is good, but here the switch has already happened. If the new image fails the check, the device has switched away from its only good image.`,
            },
            {
              t: 'Check a CRC of the image in slot B, then switch over.',
              why: `A CRC catches accidental corruption only. Anyone can compute one for a modified image, so it doesn't show the image is the vendor's.`,
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'hw',
      title: 'Who owns the first stage?',
      md: `In the competition, part of the boot chain belongs to someone else. In the 2024, 2025 and 2026 example designs, team firmware is installed through a bootloader supplied by MITRE that occupies the start of flash. The team's code begins at a fixed address after it. So the first stage of the chain is not yours to change.

According to the rules pages for 2024 to 2026, there are two bootloaders to know about. Development boards are loaded with an *insecure* MITRE bootloader that the team installs itself. The boards used in the attack phase carry a keyed secure bootloader (in 2026 it loads encrypted images; the 2025 page says it disables debug access).

What that bootloader does and does not guarantee is defined by the year's rules, so read them before your security argument relies on it. The update mechanism you design in scenario 3 is a course exercise in the general technique.`,
    },
    {
      t: 'worked',
      title: 'Raising the minimum version without stranding the device',
      problem: `A course-written device with two slots runs a signed version 3 from slot A. Its stored minimum version is 3, and the minimum can only move forward. A signed version 4 arrives. Lay out the update so that a bad image is refused, an old image can't come back, and the device can still boot if version 4 turns out not to work.`,
      steps: [
        {
          ask: 'Where does version 4 go, and what is checked before anything else changes?',
          md: `It goes into slot B; slot A is not touched. Then the signature over header and image is verified, and the signed version (4) is compared with the stored minimum (3). An image below the minimum is refused. 4 passes both checks.`,
        },
        {
          ask: 'What is the switch-over, and why is it last?',
          md: `One small write that marks slot B as the one to boot. Everything before it can fail or lose power without harm, because slot A is still the boot image and still valid.`,
        },
        {
          ask: 'Suppose you raise the minimum to 4 right after the signature check, and version 4 then fails to boot. What happens?',
          md: `Version 3 in slot A is now below the minimum, so the device refuses it, and version 4 doesn't run. The device has no image it will both accept and run. The minimum can't move back, so this is not a state you can undo by flashing the old image again.`,
        },
        {
          ask: 'So when does the minimum move?',
          md: `Only after version 4 has booted and passed whatever check the design uses to confirm a successful start. Until then, the minimum stays at 3 and slot A remains a valid fallback.`,
        },
        {
          md: `Verify with the negative tests from the list above (one changed byte, a different key, a correctly signed older version) plus two that protect the device: power removed at each step before the switch leaves version 3 booting, and a version 4 that fails its start-up check leaves the minimum at 3. Then run the functional suite on version 4.`,
        },
      ],
      takeaway: `Order the steps so that every irreversible change comes after the evidence it depends on: write elsewhere, verify, switch, confirm the boot, and only then move the one-way minimum.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      md: `**A minimum version is a one-way setting.** Every time you raise it on a test board, every older image you had becomes unusable on that board, including the known-good one you were keeping for recovery. Raise it on a development board first, keep a signed image at or above the current minimum, and write down the board's minimum as you go.

If the minimum is kept in storage that the hardware itself makes one-way, there is no reset at all. Find out from the device documentation where yours lives before the first test that raises it.`,
    },
    `## 5. Access control

Authentication told you who is asking. **Access control** decides what they may do. It comes down to a table (who may do what to which object) and a single function that consults it.

You have three design choices to make:

- **Where the table lives.** It can be compiled in at build time, as the 2026 example does with per-group permissions, or carried in a signed credential.
- **What the default is.** Deny.
- **Where the check sits.** In the handler, immediately before the operation, on the device that owns the object.

*Common mistakes.*
- The check is in the host tool.
- The check is in some handlers and not others.
- An object index from the message is used before being range-checked.
- Permissions are checked for the operation named in the request, while a different field selects what is actually done.

*Negative tests.* Go through every operation and every role that shouldn't have it. Attempt the operation as that role, and require both a refusal and no change of state.`,
    `## 6. Secure provisioning with per-device keys

Every block so far has assumed the device already holds a key. **Provisioning** is the moment secrets enter a device. In the recent example designs it happens at build time: first a deployment-wide secrets step, then a per-device build with that device's parameters.

*Design.* The build system holds a master secret that never appears in any image. For each device it **derives** what that device needs, using a **key derivation function (KDF)**: a function that turns one secret plus some context into a new, independent key. The inputs are the device ID and a purpose label, so keys for different devices and different purposes are independent of each other:

\`device_key = KDF(master_secret, "node-auth" || device_id)\`

Some devices must talk to many peers. Such a device either stores each peer's derived key, or holds a key from which they can be derived. Decide which device is allowed to hold that much, and record it in the threat model.

*Common mistakes.*
- The master secret is compiled into the image "so the device can derive its own key".
- Secrets files are committed to the repository.
- Device IDs are used as keys.
- The same derived key is used for both encryption and authentication of different message types without separation.
- Secrets are generated from a non-cryptographic random source or a timestamp.

*Negative tests.*
- Search a built image for the master secret. It must not be there.
- Build two devices and check that no key bytes are shared.
- Take a valid message for device 1 and present it to device 2.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Common mistake: one negative test, hand-run once',
      md: `Say you tested a defence by hand in week three and never again. The code has kept changing since, so by week six that defence is unverified.

Put each negative test in the automated suite beside the functional tests. Then treat "the tampered image was accepted" as a failure that breaks the build.`,
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Counter or challenge-response?',
      md: `Choose a **counter** when communication is one-way or must be a single message, and both sides can store state that survives a reset.

Choose **challenge-response** when a round trip is available and the verifier has a trustworthy random number generator. It needs no stored state and can't go out of step.

Many designs use both: a challenge-response handshake that sets up a session key, then counters within the session. Whichever you choose, write the choice and the reason into the design document, against the freshness requirement.`,
    },
    {
      t: 'exercise',
      prompt: `A requirement says: *"S3. The actuator executes a command only if it was issued by the controller for this actuator, and executes each issued command at most once."* The team proposes: encrypt the command with AES in counter mode under a key shared by all devices.

List what S3 needs that the proposal does not provide, and specify a message that does provide it.`,
      hints: [
        `Go back to the property table at the top of the lesson. What does encryption alone give you, and what's in its right-hand column?`,
        `"For this actuator" and "issued by the controller" are identity claims. Where in the message do they have to appear so that nobody can alter them?`,
        `"At most once" is freshness. What state does the actuator have to keep, and what does it compare each incoming message against?`,
      ],
      solution: `Three things are missing from the proposal:

- **Integrity and origin.** Counter-mode ciphertext can be altered bit for bit, and any holder of the shared key can produce it.
- **Binding to the target.** Nothing says which actuator the command is for.
- **Freshness.**

A message that satisfies S3: \`controller_id, actuator_id, counter, AEAD(key_ca, nonce, command)\`. Here \`controller_id\`, \`actuator_id\` and \`counter\` are the associated data, \`key_ca\` is a key specific to this controller and actuator pair, and the nonce is built from direction and counter.

The actuator checks, in order: length and format; the tag; that \`actuator_id\` is its own; that \`counter\` is strictly greater than the stored value. Only then does it store the counter and execute.

Negative tests: a flipped bit; a message addressed to another actuator; the same message twice; a message produced with another pair's key.`,
    },
    `## A harder case: when the block can't meet the requirement alone

Suppose a requirement says that an attacker who extracts one device's flash must not be able to read data recorded from the bus earlier. Your first thought might be to encrypt every message under the device's long-term key. That doesn't meet the requirement, because that key is exactly what the extraction yields.

The property being asked for has a name: **forward secrecy**. It needs a mechanism in which the long-term key authenticates but does not encrypt. That mechanism is an ephemeral key agreement, where the two sides agree a new key for each session. One example is ECDH with fresh key pairs each session, with the shared secret passed through a KDF as NIST SP 800-56C describes. The session keys are erased afterwards, so a later flash extraction finds nothing that decrypts the old traffic.

On a small microcontroller this costs time and code size, so first confirm that the requirement really asks for it. If it does, the architecture changes. No parameter of the simpler design can supply forward secrecy.`,
    {
      t: 'refs',
      items: [
        {
          title:
            'NIST SP 800-38D: Recommendation for Block Cipher Modes of Operation: Galois/Counter Mode (GCM) and GMAC',
          url: 'https://doi.org/10.6028/NIST.SP.800-38D',
          note: 'Nonce uniqueness requirement and usage limits. DOI not load-tested from this environment.',
        },
        {
          title: 'NIST FIPS 186-5: Digital Signature Standard',
          url: 'https://doi.org/10.6028/NIST.FIPS.186-5',
          note: 'DOI not load-tested from this environment.',
        },
        {
          title: 'RFC 5869: HMAC-based Extract-and-Expand Key Derivation Function (HKDF)',
          url: 'https://www.rfc-editor.org/rfc/rfc5869',
          note: 'Not load-tested from this environment.',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A message is encrypted with AES-CTR under a secret key and carries no MAC. Which property is missing?',
      kind: 'security',
      choices: [
        {
          t: 'Confidentiality: without a MAC an observer can recover the keystream from the ciphertext.',
          why: `With a unique nonce, counter mode does hide the plaintext. Think instead about what an attacker can do to the ciphertext without reading it.`,
        },
        {
          t: 'Integrity: a flipped ciphertext bit flips the same plaintext bit, unnoticed.',
          ok: true,
          why: `Counter mode XORs the plaintext with a keystream. So a change to the ciphertext passes straight through to the plaintext, and nothing detects it.`,
        },
        {
          t: 'Nothing: altered ciphertext decrypts to garbage, which the receiver will notice and reject.',
          why: `Ciphers and integrity mechanisms are different primitives. When you decrypt altered ciphertext you get altered plaintext, and no error to tell you so.`,
        },
      ],
    },
    {
      q: 'A device uses AES-GCM with a nonce counter held in RAM and a key that is fixed for the life of the device. What happens after a power cycle?',
      kind: 'security',
      choices: [
        {
          t: 'Nothing harmful: GCM tolerates a repeated nonce as long as the plaintexts differ.',
          why: `Nonce uniqueness per key is the central requirement of GCM. A repeat reveals relationships between the plaintexts and enables forgery.`,
        },
        {
          t: 'The counter restarts, so old nonces recur under the same key.',
          ok: true,
          why: `Anything held in RAM is lost at reset. So either the counter has to persist, or the key has to change at every start-up.`,
        },
        {
          t: 'The tag gets shorter with every restart, so forgeries become easier over time.',
          why: `Tag length is a fixed parameter of the configuration. A reset doesn't affect it.`,
        },
      ],
    },
    {
      q: 'Which test demonstrates anti-rollback?',
      kind: 'security',
      choices: [
        {
          t: 'An image whose signature has been corrupted in one byte is refused before installation.',
          why: `That demonstrates signature verification, which is a different property. A rollback uses an image whose signature is entirely valid.`,
        },
        {
          t: 'A correctly signed image with a lower version is refused.',
          ok: true,
          why: `The image is authentic, so the only thing that can refuse it is the version comparison. That isolates the property you're testing.`,
        },
        {
          t: 'A correctly signed image with a higher version installs and boots.',
          why: `That's a functional test. It would pass on a device with no rollback protection at all.`,
        },
      ],
    },
    {
      q: 'Where must the version number be for anti-rollback to work?',
      kind: 'arch',
      choices: [
        {
          t: 'In the file name of the update.',
          why: `The file name never reaches the device in any authenticated form. Whoever sends the file chooses it.`,
        },
        {
          t: 'Inside the data covered by the signature.',
          ok: true,
          why: `Then nobody can change the version without invalidating the signature, so an old image can't claim to be new.`,
        },
        {
          t: 'In a header field before the signed region, so it can be read early.',
          why: `Anyone can edit a field that sits outside the signed region. That lets an old image present a high version.`,
        },
      ],
    },
    {
      q: 'The provisioning tool derives each device key as KDF(master, purpose || device_id). Why include the purpose label?',
      kind: 'concept',
      choices: [
        {
          t: 'To make the derived key longer than the master secret it comes from.',
          why: `You choose the output length separately. The label doesn't add length, and it doesn't add entropy either.`,
        },
        {
          t: 'So that keys for different uses on one device are independent.',
          ok: true,
          why: `Distinct inputs to the KDF give unrelated outputs. So the authentication key and the storage key can't be confused, or substituted for each other.`,
        },
        {
          t: 'So the device can recompute the master secret from its own key when it needs to.',
          why: `A KDF is one-way by design, so no label makes the master recoverable. The device should never hold the master in any case.`,
        },
      ],
    },
    {
      q: 'A receiver stores the incoming counter and then verifies the MAC. What can an attacker without the key do?',
      kind: 'code',
      code: 'last_seen = msg.counter;\nif (!mac_ok(&msg)) return REFUSED;',
      choices: [
        {
          t: 'Read the payload of the next genuine message, because the counter is no longer secret.',
          why: `The order of these two lines doesn't expose any plaintext. Look at what the first line does with a value nobody has verified yet.`,
        },
        {
          t: 'Push the stored counter so high that genuine messages are refused.',
          ok: true,
          why: `The device changed its state on the strength of unauthenticated data. The forgery does get refused, but by then it has already moved the counter past everything the genuine sender will use.`,
        },
        {
          t: 'Nothing: the forged message fails the MAC check and is refused, so no harm is done.',
          why: `It is refused, but only after it has had a side effect. A refusal has to leave the device exactly as it was.`,
        },
      ],
    },
  ],
};

export default [workflow, architecture, blocks3];
