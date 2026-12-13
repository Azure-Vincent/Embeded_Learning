// Capstone section: shared skills, the "how to run a project" intro lesson,
// and section-level glossary / troubleshooting / refs.

import type { GlossaryTerm, Lesson, Reference, Skill, TroubleshootingEntry } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';

const skills: Skill[] = [
  { id: 'cap-method', name: 'Turn an open brief into requirements, milestones and a test plan', track: 'competition' },
  {
    id: 'cap-blockdiagram',
    name: 'Draw a block diagram and budget pins, tasks and timing for a multi-peripheral device',
    track: 'competition',
  },
  {
    id: 'cap-integrate',
    name: 'Integrate sensors, a bus and a display on one MCU without resource conflicts',
    track: 'competition',
  },
  {
    id: 'cap-linkproto',
    name: 'Design a framed MCU-to-MCU protocol with sequence numbers, CRC, timeouts and retries',
    track: 'competition',
  },
  {
    id: 'cap-interop',
    name: 'Write an interoperability and fault-injection test for a serial link',
    track: 'competition',
  },
  {
    id: 'cap-rtos-measure',
    name: 'Structure an RTOS application and measure jitter, deadline adherence and stack headroom',
    track: 'competition',
  },
  {
    id: 'cap-secure-update',
    name: 'Implement and test an authenticated firmware update and protected configuration',
    track: 'competition',
  },
  {
    id: 'cap-verify-defence',
    name: 'Write a test that proves a specific security control actually works',
    track: 'competition',
  },
  {
    id: 'cap-reverse',
    name: 'Analyse a firmware image, map its attack surface and recommend fixes',
    track: 'competition',
  },
  {
    id: 'cap-threat-system',
    name: 'Design a multi-device secure system from a threat model, with tests and documentation',
    track: 'competition',
  },
];

const introLesson: Lesson = {
  id: 'cap-intro',
  title: 'How to run an open-ended project',
  minutes: 40,
  summary:
    'The five steps you\'ll use on every capstone (requirements, design, test plan, build, verify), worked through once on a miniature project before you apply them to a real one.',
  skills: ['cap-method'],
  blocks: [
    `## What an open-ended project requires

An open-ended project starts from a **brief**: about one paragraph that says what's wanted. For example, "a device that logs temperature and shows it on a screen", "two boards that talk reliably over one wire" or "a lock nobody can bypass".

In the earlier lessons there was always a known-good answer to check your work against. Here there isn't one, and that changes how projects go wrong. The usual first failure is building the wrong thing, or building the right thing with no way to tell whether it works. Soldering faults are a much rarer cause.

A capstone is under-specified on purpose, so that *turning the brief into something buildable and testable* is part of the work. This lesson describes the method that all six capstones use.`,

    {
      t: 'callout',
      kind: 'why',
      md: `**Why you need a method as well as effort.** Teams that lose at eCTF and projects that stall in industry rarely lack skill. What they lack is a loop with three parts: a written requirement, the smallest change that moves toward it, and a test that says whether the change worked. Without that loop you can't tell progress from activity, and you can't decide when the work is done.`,
    },

    `## The five steps of the method

There are five steps. The first three produce paper, and they come before you write any firmware.

1. **Requirements.** Turn the brief into a numbered list of statements, each of which is *testable*, meaning a test could show it to be false. "Fast" is not a requirement. "Responds to a button within 50 ms" is. Split the list into two kinds. **Functional** requirements say what the system must do. Where the brief has an adversary, **security** requirements say what an attacker must *not* be able to do. A security requirement is easiest to test when you write it as "an attacker who can *X* cannot *Y*". Competition specifications often state a property instead ("the device releases the record only with the correct PIN"). Before you can test a line like that, you have to rewrite it in the attacker form, using the adversary the brief describes.
2. **Design and budgets.** Draw a block diagram, then write a pin budget, a task/timing budget and a memory budget. A **budget** here is a written allocation: you're deciding where every signal, every CPU-millisecond and every byte of RAM goes. Most integration failures turn out to be a budget you never wrote down: two peripherals wanting the same pin, two tasks wanting the same lock, an ISR that overruns its deadline.
3. **Test plan.** For every requirement, write one row: the procedure a tester follows, and the observation that counts as a pass. Write it *now*, before the build. If you can't write the row, then either the requirement isn't testable yet, or the design gives you no way to observe it (no log line, no test pin). Both are far cheaper to fix on paper.
4. **Build in milestones.** Build the riskiest, most uncertain piece first, as a thin slice that actually runs, and then grow it. "Read one sensor and print it, then add the bus, then the display" beats "wire everything and flash once". Each **milestone** ends with you running the test-plan rows it has made runnable.
5. **Verify and document.** Run every row and record the result with its evidence (a log excerpt, a capture, a photo), and include the failures. Fix what failed, then re-run *all* the rows, not only the one that failed. Then write down what you built and why: the diagram, the decisions, the results. In a competition the documentation is part of the score. In a job it's the difference between a device and a liability.

Don't read the steps as a one-way sequence. They form a loop. A measurement in step 4 will change a number in step 1, and when it does, change the requirement on paper first, with the reason, and then change the code.`,

    {
      t: 'callout',
      kind: 'note',
      md: `Here's how this shows up in the skills matrix. Every capstone exercises the **competition** skill "turn an open brief into requirements, milestones and a test plan". Each one also adds skills of its own, drawn from the hardware, programming and security work you've already done. The rubric of each capstone lists the evidence it expects for each skill.`,
    },

    `## Worked example: a night light, start to finish

Let's take a miniature project through all five steps so you can see what each one produces. The brief is: *"An LED that comes on when it gets dark, with a button to force it on."*

The numbers below are illustrative. Nobody built this for the course. The example is here to show you the shape of each artefact.

**Step 1: requirements.** We end up with four statements, each with something a tester can observe.

- **FR-1:** with the light sensor covered, the LED is on within 1 s; with it uncovered under room lighting, the LED is off within 1 s.
- **FR-2:** at any steady light level, the LED does not flicker: it changes state at most once in 10 s.
- **FR-3:** each button press toggles "forced on", exactly once per press.
- **FR-4:** from reset until the first sensor reading has been taken, the LED is off.

Writing these down exposed two gaps in the brief. First, "when it gets dark" needed a definition, and we chose one: covered, compared against room lighting. Second, FR-2 didn't appear in the brief at all. It came from asking "what would make this device annoying?", and it dictates the decision rule you'll see in step 2.

**Step 2: design and budgets.** Here is the block diagram in text form, followed by the pin budget, the timing budget and the decision rule.

\`\`\`text
 light sensor (LDR + resistor divider) --> ADC1 input
 push button to GND ---------------------> GPIO input, internal pull-up
 GPIO output --> resistor --> LED

 Pin budget (original ESP32)
 Signal   Pin      Checked against
 sensor   GPIO34   ADC1 channel; input-only is fine for an analogue input
 button   GPIO27   has an internal pull-up; not a strapping pin (GPIO34-39 would not do: no pull-ups)
 LED      GPIO26   output-capable; not a strapping pin, so the LED cannot disturb boot

 Timing budget
 sample the sensor every 100 ms; decide on each sample  -> worst-case reaction about 0.1 s, inside FR-1's 1 s
 poll the button every 10 ms                            -> a press shorter than 10 ms could be missed; accepted

 Decision rule (for FR-2): turn on below a LOW threshold, off above a HIGH threshold, no change in between.
 The two thresholds are unknown until the sensor has been measured.
\`\`\`

Notice how the design step ended: with a named unknown, the two threshold values. Nothing else can be finished until we know them, so measuring them becomes the first milestone.

**Step 3: test plan**, written before any code. There's one row for each requirement.

| Test | For | Procedure | Pass if |
|---|---|---|---|
| T1 | FR-1 | Cover the sensor with a cup; remove it; ten times, timing each change with a stopwatch | Every change within 1 s |
| T2 | FR-2 | Shade the sensor partly with a sheet of paper until the LED has just switched; hold still for 60 s | At most one further change, counted from a log line printed on every change |
| T3 | FR-3 | Press the button 20 times at ordinary speed, reading a toggle counter from the log | Counter reads exactly 20 |
| T4 | FR-4 | In a dark room, press reset ten times while watching the LED | No flash before the first "reading" log line |

Writing T2 and T3 changed the design. Both tests need a **log line with a counter**, which the device itself has no use for. That's what a test plan written before the build is good at: it finds a missing observation point like this one while it's still cheap to add.

**Step 4: build in milestones.** There are three, with the most uncertain first.

1. *Measure the sensor.* Write a ten-line program that prints the raw ADC reading twice a second. Record the readings with the sensor covered and uncovered, and choose the two thresholds between them, with a gap. This retires the biggest unknown. Until it's done, no other code can be right.
2. *LED follows the light*, using the decision rule. T1, T2 and T4 can now be run, so run them.
3. *Button override.* T3 can now be run. Run all four.

**Step 5: verify and document.** Suppose the results table comes back like this:

| Test | Result | Evidence |
|---|---|---|
| T1 | pass | ten timings, slowest 0.3 s |
| T2 | pass | 60 s log, one change |
| T3 | **fail** | counter read 23 after 20 presses |
| T4 | pass | ten resets, no flash |

T3 failed. That's the method working: the fault was found by a test written before the code, before any user saw the device.

So what does the number tell us? Three extra toggles from 20 presses points at **contact bounce**, where a single press is seen as several. The fix is to require the button to read pressed on two consecutive 10 ms polls before counting it.

Then we run **all four** tests again, because the fix touched the loop that every other requirement depends on. The write-up records the failed run as well as the passing one. A reader trusts a table more when it shows that a test is able to fail.

The whole project fits on two pages: four requirements, one diagram with budgets, four test rows, three milestones, one results table. A capstone is the same five artefacts, larger.`,

    `## What a testable requirement looks like

A requirement is only useful if a test can fail it. To see the difference, compare two ways of writing the same intent:

| Vague | Testable |
|---|---|
| "The display updates quickly." | "FR-3: the displayed temperature is never more than 1 s behind the sensor; verified by stepping the sensor and timing the screen." |
| "Updates are secure." | "SR-1: an image not signed by the deployment key is rejected before any byte of it runs; verified by flashing a tampered image and observing the old firmware still boots." |

The right-hand column tells you what to build *and* how you'll decide it's complete. The left-hand column tells you neither, so a project specified that way has no defined end.`,

    {
      t: 'predict',
      q: 'You are given: "Build a door lock that only opens for authorised users." Which of these is a usable **security** requirement you could hand to a tester?',
      choices: [
        {
          t: 'The lock must be secure against attackers with physical or radio access, for the life of the product.',
          why: `Ask what a tester would do with this. It names no attacker capability and no forbidden outcome, so no test can ever fail it. It restates the brief without making it testable.`,
        },
        {
          t: 'An attacker who records the radio unlock message and replays it later cannot open the lock.',
          why: `Correct. It names a specific attacker capability (record and replay) and a specific forbidden outcome (the lock opens). That gives a tester something to do: capture a message, replay it, and watch whether the lock stays shut.`,
          ok: true,
        },
        {
          t: 'The firmware must protect every unlock message with strong, standard cryptography and a 256-bit key.',
          why: `This describes a mechanism, and a mechanism isn't a requirement. Strong crypto used wrongly still fails, and nothing here tells a tester what to try or what counts as a pass.`,
        },
        {
          t: 'The lock must take a skilled person a long time to open without the proper credentials.',
          why: `You can't measure "skilled" or "a long time", and no specific action is named, so two testers would disagree about whether it passed.`,
        },
      ],
      reveal: `A security requirement names an attacker capability and the outcome that capability must not achieve. "An attacker who can record-and-replay cannot open the lock" is testable, because you can capture a message, replay it and observe what the lock does.

That one sentence also tells you what to build: a freshness mechanism such as a counter or nonce, so that an old message is recognised as old. This is how a good requirement drives the design.`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      md: `**The most common capstone failure** is building bottom-up with no requirements, then writing the requirements afterwards to match whatever you built. Here's where that leaves you: you can't say what "working" means, you demo only the happy path (the one sequence of inputs you built toward), and the first adversarial or edge input breaks it. Write the testable list *first*, even a rough one. It can change as you learn, but the build should follow it.`,
    },

    {
      t: 'callout',
      kind: 'decision',
      md: `**Why milestones, and not one big flash.** The alternative is to wire every peripheral and write all the firmware before the first run. Think about what that does to your riskiest unknown, for example "will the I2C sensor and the SPI display coexist on this board?". It stays unanswered until hour forty, and by then it's buried inside a full application that you have to bisect to find the fault. A 20-line program can answer the same question in hour one. Each milestone retires one risk, and the most uncertain ones go first.`,
    },

    {
      t: 'exercise',
      prompt: `Take this brief: *"A battery sensor node that samples a temperature probe and sends readings to a base station; it should last a long time on one battery and not lose data if the link drops."* Write **four** numbered, testable requirements. At least one must be a reliability/availability requirement, and name the test for each.`,
      hints: [
        `Each requirement should contain a number or an outcome you can observe as yes or no. If you can't picture the measurement, the requirement isn't testable yet.`,
        `Turn "last a long time" into an average-current or runtime figure you could measure with a meter or a coulomb counter. Turn "not lose data" into what the node does when the link drops (buffer and retry, acknowledge, sequence numbers).`,
        `For each requirement, write "verified by …" and then the action a tester performs and the observation that passes.`,
      ],
      solution: `There's no single right list. A strong answer looks like this.

- **FR-1:** the node reports a temperature at least once every 60 s. *Verified by:* log timestamps at the base station over 10 minutes; no gap exceeds 60 s.
- **FR-2:** average current draw in steady state is below a stated budget. You set the number from the battery capacity and target runtime, for example "< 200 µA average for 6 months on 1000 mAh". *Verified by:* measure average current with a meter or coulomb counter over a full duty cycle.
- **RR-1 (reliability):** if the link drops, no reading is lost. The node buffers readings, and the base station receives every sequence number once the link returns. *Verified by:* disconnect the base station for 2 minutes, reconnect, and check that the received sequence numbers have no gaps and no duplicates.
- **RR-2 (reliability):** a corrupted frame is detected and never shown as data. *Verified by:* inject a bit error on the line and confirm that the base station rejects the frame and doesn't display garbage.

Look at what each one gives you. It tells you something to build (a timer, a low-power mode, a buffer with sequence numbers, a CRC), and it tells a tester exactly how to decide pass or fail.`,
    },

    `## Trying step 1 on a harder brief

Now try the first step on something closer to a competition. A compressed competition brief has this shape: *"A multi-device system. A controller and several peripherals. The controller must boot only firmware signed by the deployment key, must authenticate each peripheral before trusting it, and must keep per-peripheral secrets even if one peripheral is removed and read out. Provide a threat model and automated tests."*

Apply step 1 only. Don't design anything yet. Separate the functional requirements (boot, enumerate peripherals, run the application) from the security requirements, and write each security requirement as "an attacker who can *X* cannot *Y*".

To find the X in each one, look for the adversaries. The paragraph contains three or four: someone who can supply firmware, someone who can impersonate a peripheral, someone who can physically take a peripheral away. Capstone 6 uses this brief and starts with this list.`,
  ],
  quiz: [
    {
      q: 'Why insist that every requirement be testable before writing any firmware?',
      kind: 'concept',
      choices: [
        {
          t: `Because only a requirement that a test can fail tells you what to build and when you are done.`,
          why: `Correct. Being testable is what turns a wish into an engineering target, and it gives you an unambiguous definition of "working".`,
          ok: true,
        },
        {
          t: `Because testable requirements are shorter, and a shorter list is quicker to implement.`,
          why: `Length has nothing to do with it. A testable requirement is often longer than a vague one. What makes it valuable is that it can be checked.`,
        },
        {
          t: `Because the compiler and static analysis tools can then check them automatically at build time.`,
          why: `No compiler checks requirements. They describe how the system behaves, and you verify that with tests and observation. The build can't do it for you.`,
        },
        {
          t: `Because a testable list replaces the design documentation, so none needs writing later.`,
          why: `It works the other way round. Testable requirements become your documentation and your test plan. They add rigour, and they don't remove any work.`,
        },
      ],
    },
    {
      q: 'A teammate says "let\'s wire up all the peripherals and write the whole application, then test at the end." What is the strongest objection?',
      kind: 'arch',
      choices: [
        {
          t: `The riskiest unknowns stay unanswered until the end, when a failure is hardest to localise among everything built.`,
          why: `Correct. Milestones exist to retire risk early and to keep each failure small enough to bisect. When everything is integrated in one go, you can't tell which of many changes broke it.`,
          ok: true,
        },
        {
          t: `Powering every peripheral from the first day draws more current than the regulator was budgeted for.`,
          why: `A power budget is a real concern, but it comes out the same whichever order you build in, so it isn't an argument about build order.`,
        },
        {
          t: `A large program written in one go takes far longer to compile than the same code built up in stages.`,
          why: `Program size isn't the issue here, because toolchains build far larger applications than this. The problem with the plan is how hard it is to debug and how much risk is left unretired.`,
        },
        {
          t: `Writing the whole application first makes it likely to overflow the flash before anything can be tested.`,
          why: `The flash budget is a separate concern, and it isn't what the milestone approach is about. Milestones are there to localise failures and to deal with the uncertain parts first.`,
        },
      ],
    },
    {
      q: 'Which statement is a security requirement rather than a mechanism or a wish?',
      kind: 'security',
      choices: [
        {
          t: `The device encrypts and authenticates every stored record with AES-GCM under a per-device key.`,
          why: `That's a mechanism someone chose. A mechanism can be present and still be misused. A requirement states the attacker outcome you want to forbid, and leaves the choice of primitive to the design.`,
        },
        {
          t: `An attacker who can write the config region cannot cause an unauthorised unlock.`,
          why: `Correct. It names the attacker capability (write config) and the forbidden outcome (unauthorised unlock), so you can test it, and it pushes the design toward integrity-protected config.`,
          ok: true,
        },
        {
          t: `The device must be tamper-proof against every attacker with physical access.`,
          why: `Nothing is tamper-proof. And "tamper-proof" names no capability and no outcome, so no test can decide it. That makes it a wish.`,
        },
        {
          t: `The firmware must follow secure-coding best practices and pass review.`,
          why: `You can't measure this, and it names no adversary. A security requirement has to say what a specific attacker must not be able to achieve.`,
        },
      ],
    },
    {
      q: 'You finish a capstone and everything works in your demo. Why is documenting the design and the test results still part of the job?',
      kind: 'concept',
      choices: [
        {
          t: `Because it is how anyone else can check your claims and reproduce the result without you present.`,
          why: `Correct. A working demo with no documentation is a claim nobody can verify. The write-up is what lets someone check the result, and in a competition it's also what gets scored.`,
          ok: true,
        },
        {
          t: `Because a documented design is exempt from the attack phase of a competition.`,
          why: `Nothing exempts a design from being tested or attacked. The write-up is there so that your claims can be checked. It doesn't let anyone skip the checking.`,
        },
        {
          t: `Because graders score only the written report and never examine the device itself.`,
          why: `Graders may well examine the device, and in any case that isn't the reason to document. You document so that the design and the evidence can be inspected without depending on a one-off demo.`,
        },
        {
          t: `Because the build system needs the design document in order to generate the release image.`,
          why: `The toolchain doesn't need your documentation and never reads it. The reason to write it is verification and communication.`,
        },
      ],
    },
    {
      q: `Your requirement reads "FR-2: the display is never more than 1 s behind the sensor". Your test steps the input and times the screen: 0.4 s on nine runs, 2.3 s on the tenth. What do you do next?`,
      kind: 'concept',
      choices: [
        {
          t: `Record FR-2 as failing, and find out what was different about the slow run.`,
          why: `Correct. One counter-example is enough to fail "never". The slow run is also the most informative result you have, and it usually points at a blocked task or a shared bus.`,
          ok: true,
        },
        {
          t: `Record FR-2 as passing, because the average of the ten runs is about 0.6 s, well inside the limit.`,
          why: `The requirement puts a bound on the worst case, and an average hides exactly the run that broke it. A user who hits the 2.3 s case sees a stale display, whatever the average says.`,
        },
        {
          t: `Reword FR-2 as "usually within 1 s", so that the requirement matches what the device does.`,
          why: `That's writing the requirement to fit the build. A requirement can change, but the reason has to come from what the device is for. And once it says "usually", no test can fail it any more.`,
        },
        {
          t: `Repeat the test until ten runs in a row pass, and record that set as the evidence.`,
          why: `Picking the runs you like isn't a test. The failing run happened, and nothing in the device has changed to stop it happening again.`,
        },
      ],
    },
  ],
};

const glossary: GlossaryTerm[] = [
  {
    term: 'Functional requirement',
    def: `A testable statement of what the system must *do*, for example "reports a reading at least once per minute". Compare it with a security requirement, which states what an attacker must *not* be able to do.`,
  },
  {
    term: 'Security requirement',
    def: `A testable statement of the form "an attacker who can *X* cannot achieve *Y*". It names something the adversary is able to do and an outcome that must not follow, so a test can try *X* and check that *Y* didn't happen.`,
  },
  {
    term: 'Pin budget',
    def: `A written list that assigns every signal to a physical pin. Before you wire anything, you check each choice against what that pin can actually be used for (input-only pins, strapping pins, bus-dedicated pins).`,
  },
  {
    term: 'Test plan',
    def: `A table with one row per requirement, giving the procedure a tester follows and the observation that counts as a pass. You write it before the build, so that a requirement you can't test, or a design you can't observe, is found while it's still on paper.`,
  },
  {
    term: 'Milestone',
    def: `A thin vertical slice of the project that actually runs, retires one risk and can be demonstrated on its own. A project grows as a sequence of milestones, so there is never one big integration at the end.`,
  },
  {
    term: 'Threat model',
    def: `A structured list of the assets you're protecting, the adversaries who want them, the entry points those adversaries can reach, the threats at each entry point, and the mitigation for each threat. You use it to turn a security brief into a list of security requirements.`,
  },
  {
    term: 'Interoperability test',
    def: `A test that confirms two independent implementations of the same protocol really do talk to each other, including when things go wrong (dropped bytes, bit errors, resets). It tells you more than a test in which one implementation talks to itself, because both ends of that test share the same mistakes.`,
  },
  {
    term: 'Deadline adherence',
    def: `In a real-time system, the fraction of task activations that finish before their deadline. You measure it; you don't assume it. A missed deadline counts as a correctness failure, which is more serious than the system being slow.`,
  },
  {
    term: 'Attack surface',
    def: `The complete set of inputs and interfaces through which an adversary can influence a device: every bus, every parsed message, every pin, every stored secret, every debug port. Mapping it is the first thing you do whether you're defending a device or analysing one.`,
  },
];

const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: 'Two peripherals each work alone, but stop working once you integrate them.',
    area: 'Integration',
    causes: `The two are sharing a resource that neither owns exclusively. Look for the same pin assigned twice, two drivers claiming one bus or DMA channel, a strapping pin that's been repurposed, or an ISR from one peripheral starving the other. It's almost always a budget that was never written down.`,
    fix: `Go back to the pin and resource budget. On paper, list every pin, bus, DMA channel, timer and interrupt each peripheral uses, and find the collision. Then re-run the two-peripheral milestone (those two only, nothing else) to confirm the fix before you add the rest back.`,
  },
  {
    symptom: 'The demo works every time you run it, but a grader or teammate finds a failure within minutes.',
    area: 'Method',
    causes: `You tested only the happy path you built toward. The inputs you didn't test (an unexpected message, a dropped link, a held button, a boundary value) were never exercised, so the first adversarial or edge input finds them for you.`,
    fix: `Write the test plan from the requirements, not from the demo. Include edge and adversarial inputs for every requirement. If a requirement has no test that could fail it, you haven't actually met that requirement.`,
  },
  {
    symptom: 'The project has been "almost done" for days and never finishes.',
    area: 'Method',
    causes: `You're moving, but you have no definition of done. Without a testable requirement list, every change feels like progress and none of them closes anything out.`,
    fix: `Write the numbered requirement list and, next to each requirement, its test and whether it currently passes or fails. "Done" means every requirement passes its test. Work on the failing ones in order of risk, and stop polishing the ones that already pass.`,
  },
  {
    symptom: `You can't tell whether a security control actually works.`,
    area: 'Security',
    causes: `The control was implemented but never attacked. Code that calls a verify function doesn't show that verification rejects a forged input. For all you know, the function always returns true.`,
    fix: `For each security control, write the negative test. Supply the exact input the control is meant to reject (a tampered image, a replayed message, a corrupted record) and confirm that the device refuses it. Until a control has a passing negative test, treat it as unverified.`,
  },
];

const refs: Reference[] = [
  {
    org: 'MITRE',
    title: 'eCTF reference designs (mitre-cyber-academy, 2016–2025)',
    url: 'https://github.com/mitre-cyber-academy',
    note: 'Public insecure example designs. These are the shape the capstones are modelled on. They are not official challenge material.',
  },
  {
    org: 'MITRE',
    title: 'eCTF 2026 insecure example (ectfmitre)',
    url: 'https://github.com/ectfmitre/2026-ectf-insecure-example',
    note: 'The 2026 HSM reference design, which runs on the TI MSPM0L2228.',
  },
  {
    org: 'MITRE',
    title: 'eCTF rules site (2026 current; 2024 and 2025 archived)',
    url: 'https://rules.ectf.mitre.org/',
    note: 'Where to find the official functional and security requirements, and the board and bootloader instructions, for each of those years. The 2026 board is the custom MSP-LITO-L2228, which is not sold. The LP-MSPM0L2228 LaunchPad is described as largely interchangeable with it.',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF (programming guide sources under docs/en)',
    url: 'https://github.com/espressif/esp-idf',
    note: 'The SDK that the board-based capstones are written against. Check the version tag you install.',
  },
  {
    org: 'FreeRTOS',
    title: 'FreeRTOS-Kernel',
    url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel',
    note: 'The kernel source for the queues, semaphores, timers and stack high-water-mark API that you use in capstone 3.',
  },
  {
    org: 'NSA',
    title: 'Ghidra',
    url: 'https://github.com/NationalSecurityAgency/ghidra',
    note: 'An open-source reverse-engineering suite. It is the real tool that corresponds to what you do in capstone 5.',
  },
];

export default { skills, lessons: [introLesson], labs: [], glossary, troubleshooting, refs } satisfies SectionPart;
