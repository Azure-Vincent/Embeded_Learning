// Capstone 6: eCTF-style secure hardware system (final integrative project).
const lab: Lab = {
  id: 'cap-6',
  title: 'Capstone 6: an eCTF-style secure hardware system',
  kind: 'Capstone',
  minutes: 1500,
  summary:
    'The final project. You design, build, test and document a multi-device system against functional and security requirements, and then you attack it.',
  skills: ['cap-method', 'cap-threat-system', 'cap-verify-defence', 'cap-linkproto', 'cap-secure-update'],
  requires: ['ectf', 'security', 'rtos'],
  objectives: [
    'Work from a functional specification and a set of security requirements to a complete, documented design.',
    'Build a controller and at least two peripherals that authenticate each other and communicate over a protected channel.',
    'Enforce authorisation for privileged operations, and protect secrets at rest on each device.',
    'Make sure the firmware has integrity and the build is reproducible, with secrets generated per deployment.',
    'Deliver a threat model, automated functional and security tests, and security documentation.',
    "Run an attack phase against your own design (or a partner's, by agreement), and respond to what it finds.",
  ],
  hardware: [
    'Three microcontroller boards you own (three ESP32-family boards is the default; the design should not depend on the family)',
    'Wiring for a shared bus (I2C with pull-ups) or point-to-point UARTs; common ground',
    "Logic analyser — in this project it is also your attacker's tool",
    'Fewer boards: two boards plus one host-simulated peripheral is acceptable if you document it; with none, the design, host-side protocol code, tests and documentation can still be completed and the on-target rows marked not run',
  ],
  software: [
    'ESP-IDF, or the SDK for whichever boards you use',
    'Python 3 for host tools, secret generation and the test harness',
    'A build that runs from a clean checkout with one command (a container is the usual way)',
    'Git, with secrets kept out of the repository',
  ],
  background: [
    `This project has the shape of MITRE eCTF work. That shape has four parts: a functional specification, a short list of security requirements, a design phase in which you build a system that meets both, and an attack phase in which designs are attacked.

**It is an exercise written for this course, modelled on that shape. It is not an official MITRE challenge, and its requirements are not MITRE's.**

For what the competition has actually used, year by year, see the eCTF preparation section. Two examples: the 2024 reference design was an application processor with I2C components on MAX78000 boards, and the 2026 reference design is a hardware security module on a TI MSPM0L2228. The 2026 design runs on a custom board, the MSP-LITO-L2228, that is not sold. MITRE describes TI's LP-MSPM0L2228 LaunchPad as largely interchangeable.

For the real thing, always read the current year's official rules, at [rules.ectf.mitre.org](https://rules.ectf.mitre.org/).`,
    `### The system: "Relay"

Here is what you're building. A **controller** manages two or more **peripherals** on a shared bus. A **host** PC talks to the controller over serial.

The system has to do five things:

- The controller boots, discovers the peripherals, and brings the system up only if the expected peripherals are present and genuine.
- Each peripheral holds a small **sealed record** (think of calibration or identity data). It may be read only by an operator who supplies a PIN.
- A failed peripheral can be **replaced** by a new, genuinely provisioned one. The operator doing this has to supply a replacement token.
- After bring-up, the controller and the peripherals exchange application messages.
- Devices are provisioned per **deployment**, meaning one complete set of devices that were set up to work together. Devices from a different deployment must not work with this one.`,
    {
      t: 'callout',
      kind: 'security',
      md: `Assume the attacker of the competition model. They can read and inject on the bus and on the host link. They possess a genuine peripheral, which they can take away and examine. They can supply their own firmware to a spare board. And they have your source code and your documentation. The one thing they don't have is your deployment secrets. Security that depends on the design staying unknown does not count.`,
    },
    {
      t: 'callout',
      kind: 'why',
      md: `Why is this the last project? Because it uses everything: electronics and bus wiring, architecture and memory layout, C and build engineering, protocols, RTOS structure, debugging, reverse engineering, cryptography and threat modelling. The rubric is organised by those competencies.`,
    },
    {
      t: 'widget',
      name: 'platform-compare',
      caption:
        'Suppose you were choosing a platform for this system. Which security peripherals would matter? Use only what the comparison gives a source for.',
    },
  ],
  diagram: [
    {
      t: 'ascii',
      text: String.raw`
   HOST PC                         CONTROLLER                         PERIPHERAL 1
  +-----------+   serial    +----------------------+    bus     +------------------+
  | host tools|<----------->| command handler      |<---------->| identity + keys  |
  | test rig  |             | session manager      |            | sealed record    |
  +-----------+             | peripheral registry  |            +------------------+
        ^                   | secrets (deployment) |    bus     +------------------+
        |                   | firmware (verified)  |<---------->| PERIPHERAL 2     |
   build system             +----------------------+            +------------------+
   + secret generation               ^
   (per deployment)                  |  trust boundary: everything on the bus and the
                                     |  serial link is attacker-readable and -writable`,
      caption:
        'A reference architecture. Mark the trust boundaries on your own version. Every arrow that crosses one needs a protection that you state.',
    },
    {
      t: 'ascii',
      text: String.raw`
 Mutual authentication (one shape among several; design and justify your own)

 Controller                                  Peripheral
   | -- HELLO, id_c, nonce_c ----------------> |
   | <------- id_p, nonce_p, proof_p(nonce_c) -|   proves the peripheral holds its secret
   | -- proof_c(nonce_p) --------------------> |   proves the controller holds its secret
   |   both derive session keys from the exchange
   | == authenticated, encrypted, counted messages ==`,
      caption:
        "Each side contributes a fresh nonce. That is what stops a recording of yesterday's exchange from working today.",
    },
    {
      t: 'ascii',
      text: String.raw`
 Secrets map (fill in: this table is half your security documentation)

 Secret                 Generated by     Stored on          Unique per   If extracted from one device...
 ---------------------  ---------------  -----------------  -----------  -------------------------------
 deployment root        host, at build   ?                  deployment   ?
 peripheral identity    ?                peripheral         device?      ?
 PIN verifier           ?                ?                  ?            ?
 replacement token      ?                ?                  ?            ?
 firmware verify key    host             all (public)       deployment   nothing gained (public)`,
      caption:
        'Pay most attention to the last column. It decides whether one stolen peripheral breaks the whole deployment.',
    },
  ],
  steps: [
    {
      title: 'Milestone 0: read the spec, write the threat model',
      md: `Start by restating every requirement below in your own words. Wherever a requirement is ambiguous, note the ambiguity and how you resolve it.

Then complete a threat model. It needs the assets, the adversary described above, the entry points, the threats at each entry point, a mitigation for each threat, and the test for each mitigation.

When you're done, each security requirement must trace to at least one mitigation and one test.`,
      blocks: [
        {
          t: 'widget',
          name: 'threat-model',
          props: { template: 'hsm' },
          caption: 'Start from a template and rewrite it for Relay. Then export it into your design document.',
        },
      ],
    },
    {
      title: 'Milestone 1: an insecure reference that meets the functional spec',
      md: `Build the plainest system that passes every functional requirement, with no security at all. Add host tools and an automated functional test suite.

Why build something insecure on purpose? Because it's your baseline, and it does three jobs. It proves the functionality. It gives you tests to keep green. And it's the thing you will later attack, to confirm that your security tests are able to fail.

Before you leave this milestone, write a first, crude version of each security test S1 to S13 from the table below, and run it against this reference. Every one should **fail**, and you should save that log.

From here on, each later milestone has a visible goal: turn specific rows from failing to passing, without turning a functional test red.`,
    },
    {
      title: 'Milestone 2: build system and secrets',
      md: `Make the build reproducible from a clean checkout. Then add a secret-generation step that runs once per deployment and injects the secrets into each device's build. Nothing secret is committed to the repository.

Fill in the secrets map, and choose a key hierarchy. The property you want from it is this: extracting one peripheral's storage does not reveal other devices' secrets.`,
    },
    {
      title: 'Milestone 3: message layer',
      md: `In capstone 2 your protocol assumed a non-hostile wire. This one can't. Reuse the framing discipline from capstone 2, and then add the three things a hostile wire needs:

- authenticated encryption for each message;
- a counter or nonce for each direction that never repeats under one key;
- a binding of each message to its session and its direction, so that it can't be replayed, reflected back to its sender, or redirected to another device.

Unit-test this layer on the host.`,
      blocks: [
        {
          t: 'widget',
          name: 'crypto-lab',
          props: { tab: 'aead' },
          caption: 'This runs real WebCrypto AES-GCM. It also shows what reusing a nonce gives away.',
        },
        {
          t: 'widget',
          name: 'packet-explorer',
          caption:
            'Lay out your secure frame here. Which fields are encrypted, which are authenticated only, and which are neither?',
        },
      ],
    },
    {
      title: 'Milestone 4: mutual authentication and session setup',
      md: `Design and implement the **handshake**, the exchange in which the two sides prove who they are and set up a session.

Write it as a message sequence with every field named. For each field, say what breaks if you remove it. If you can't name anything that breaks, ask why the field is there.

Model each side as a state machine. In it, any unexpected or failed message takes that side back to the unauthenticated state.`,
      blocks: [
        {
          t: 'widget',
          name: 'replay-attack',
          props: { defence: 'nonce' },
          caption:
            'This is a simulation. Capture a message and replay it, first against a counter and then against a challenge-response.',
        },
      ],
    },
    {
      title: 'Milestone 5: authorisation for PIN and token operations',
      md: `Decide where the PIN and the token are checked, and in what form they are stored. Then add three protections around the check:

- a constant-time comparison;
- a response to repeated wrong attempts (a delay or a lockout, with the delay surviving a reset);
- failure and success paths that can't be told apart until the check is complete.`,
      blocks: [
        {
          t: 'widget',
          name: 'timing-attack',
          props: { defence: 'constant-time' },
          caption:
            'This is a simulation. It shows what an early-exit comparison leaks, and what changes when you remove it.',
        },
      ],
    },
    {
      title: 'Milestone 6: protected storage and firmware integrity',
      md: `Protect the sealed record and the keys at rest as far as your platform genuinely allows, and write down exactly how far that is.

If your system updates in the field, bring across the authenticated-update and anti-rollback work from capstone 4.

Then explain what the chip's own secure boot and flash encryption would add, and why you did or did not enable them. Remember that they are irreversible on ESP32 parts.`,
      blocks: [
        {
          t: 'widget',
          name: 'secure-boot-chain',
          props: { platform: 'generic' },
          caption: 'A simulation of a chain of trust, showing where it stops when a stage is altered.',
        },
      ],
    },
    {
      title: 'Milestone 7: concurrency and robustness',
      md: `Now make each device hold up under bad input. Structure it as tasks with bounded queues. Give every wait on the bus a timeout. Reject malformed, oversize and out-of-order messages without a crash or a hang.

Then measure the worst-case time for each host operation against the timing requirement. Include the case where the device is under a flood of bad messages.`,
      blocks: [
        {
          t: 'widget',
          name: 'rtos-scheduler',
          props: { scenario: 'starvation' },
          caption: 'This is a simulation. Use it to ask whether bus traffic can starve the task that serves the host.',
        },
      ],
    },
    {
      title: 'Milestone 8: automated security tests',
      md: `Harden the crude tests from milestone 1 into an attacker's toolkit. It has three parts: a bus tap that records, replays, modifies and injects; a rogue peripheral build; and a peripheral from a second deployment.

Each security requirement gets at least one automated negative test, and that test asserts on the forbidden outcome itself.

Run the finished suite against the insecure reference once more. Every security test should still **fail** there. Then run it against your design.`,
    },
    {
      title: 'Milestone 9: attack phase',
      md: `Freeze the design. Then spend a fixed amount of time attacking it as an outsider would, with the source and one genuine peripheral. Capture traffic, analyse your own binaries the way you did in capstone 5, look for the PIN, and try the peripheral from another deployment.

Better still, exchange designs with someone else taking the course, by agreement, and attack each other's.

Record every attempt, whether it succeeded or not.`,
    },
    {
      title: 'Milestone 10: documentation and response',
      md: `This is what you deliver:

- the design document (architecture, protocols, secrets map, threat model with traceability);
- the build and test instructions;
- the test results;
- the attack-phase log;
- for each weakness the attack phase found, the fix and its new regression test.`,
    },
  ],
  walkthrough: [
    `These six decisions are what separate strong designs from weak ones. Answer each of them in your design document.

- **Symmetric or asymmetric identity?** A deployment-wide symmetric key is simple, and it falls completely when one peripheral is read out. Per-device keys derived from a root, or per-device key pairs with a deployment authority, limit the damage. What does the controller need to store in each case, and what does *its* extraction give away?
- **Where is the PIN checked?** On the controller, on the peripheral, or on both? Whichever device releases the sealed record must be the one that is convinced. If it isn't, an attacker can skip the check by talking to that device directly.
- **What makes a replacement genuine?** The token authorises the operator. Something else has to prove that the new peripheral belongs to this deployment.
- **What is bound into each message?** The candidates are session, direction, counter and message type. For each one you leave out, name the attack that becomes possible.
- **What happens on any failure?** A single, uniform failure path, with the same timing and the same reply every time, gives the attacker the least to work with.
- **What do you assume about the hardware?** Without flash encryption or a locked debug port, an attacker with a board in hand can read its flash. You have two options: enable the protection, or design so that what they read is limited to that one device. Say which you chose.`,
    {
      t: 'callout',
      kind: 'mistake',
      md: `A mistake to avoid: encrypting the bus and calling it secure. Take the properties one at a time. Encryption without authentication lets an attacker alter messages. Authentication without freshness lets them replay messages. And both together, under one key shared by every device, fall to a single extracted peripheral. Check each property separately.`,
    },
    {
      t: 'callout',
      kind: 'mistake',
      md: `Another mistake: inventing a cipher, a MAC or a handshake out of primitives because it seems simpler. Use a vetted library and standard constructions, and spend your effort on key management and on tests.`,
    },
    {
      t: 'callout',
      kind: 'decision',
      md: `Building the insecure reference first costs you a few days, and it pays you back twice. First, your functional tests exist before any security changes begin. Second, you own a target that is known to be vulnerable, and you can show every security test failing against it.`,
    },
    {
      t: 'widget',
      name: 'glitch-sim',
      props: { defence: 'random-delay' },
      caption:
        'This is a simulation of fault injection against a single decision. Decide whether physical faults are in or out of your threat model, and write the decision down.',
    },
  ],
  testing: [
    `You need two test suites. Both are automated, and both run from one command.

**Functional.** One or more tests for each FR, run on every build.

**Security.** At least the tests below. Each one expects a refusal.

| ID | Requirement | Attack performed by the test | You should see |
|---|---|---|---|
| S1 | SR-1 | A rogue peripheral with no deployment secrets answers discovery | Bring-up is refused, and the controller reports an authentication failure |
| S2 | SR-1 | A genuine peripheral from a second deployment is connected | Bring-up is refused |
| S3 | SR-2 | A controller build from another deployment addresses a genuine peripheral | The peripheral does not activate and does not release data |
| S4 | SR-3 | Replay a recorded handshake and recorded application messages | They are rejected, with no state change |
| S5 | SR-3 | Flip a bit in a message in transit, reorder two messages, and reflect a message back to its sender | All three are rejected |
| S6 | SR-4 | Request the sealed record with a wrong PIN, with no PIN, and directly from the peripheral, bypassing the controller | No record data is returned in any of the cases |
| S7 | SR-4 | Try 20 wrong PINs, with a reset between attempts | The attempt rate is limited as you specified, and the limit survives the reset |
| S8 | SR-4 | Time at least 100 attempts for each group of PINs: those sharing 0, 1, 2… correct leading characters | The difference between any two group means is smaller than the spread within a group. Report the means, the spread and the timer resolution |
| S9 | SR-5 | Attempt a replacement with a wrong token, and attempt to replace a peripheral with a rogue one using the right token | Both are refused |
| S10 | SR-6 | Search the bus captures and the host output for record contents and secrets | None are present in clear |
| S11 | SR-7 | Dump one peripheral's storage (your own board) and use only its contents to impersonate another device | The impersonation fails |
| S12 | SR-8 | Offer modified firmware, and an older signed image, through the update path | Both are refused |
| S13 | SR-9 | Fuzz every parser with malformed, truncated and oversize frames | No crash, hang or reset, and the timing requirement is still met |

Every security test must fail against the insecure reference and pass against the final design. Record both runs.

If there are tests you could not run on hardware, list them as not run, with the reason.`,
    {
      t: 'widget',
      name: 'logic-analyzer',
      props: { capture: 'mystery' },
      caption:
        "This is a simulation. Use it to practise the attacker's first step, reading an unknown capture, before you turn a real analyser on your own bus.",
    },
  ],
  troubleshooting: [
    {
      symptom: 'The handshake works on the bench, but fails intermittently in the full system',
      cause:
        'Either a timeout was tuned for an idle bus, or the session state machine cannot recover when a message is lost in the middle of the handshake.',
      fix: 'Make every handshake failure return both sides to the unauthenticated state and retry from the start. Derive the timeouts from worst-case times that you have measured.',
    },
    {
      symptom: 'Messages are rejected after one device resets',
      cause: 'The counters or session keys survive on one side only, so the two sides no longer agree.',
      fix: 'Treat a reset as the end of the session and require a fresh handshake. Never resume counters from RAM state that the peer no longer has.',
    },
    {
      symptom: 'Security tests pass against the insecure reference',
      cause: 'The tests check that a command returned. They do not check that the protected outcome was refused.',
      fix: 'Assert on the forbidden outcome itself (record bytes returned, peripheral activated), and re-run against the reference until the tests fail.',
    },
    {
      symptom: 'Devices from two deployments interoperate',
      cause:
        'Either a constant or default key is compiled into every build, or secret generation is not being run for each deployment.',
      fix: 'Diff the secrets of two generated deployments, and diff the two binaries. Make the build fail when a secret is missing, so that it never falls back to a default.',
    },
    {
      symptom: 'A clean checkout does not build, or builds a different binary',
      cause:
        'The tool versions are not pinned, some files were left out of version control, or the build expects secrets to exist already.',
      fix: 'Build in a container from a fresh clone, and do it as part of your test run.',
    },
    {
      symptom: 'Bring-up exceeds the time limit after you add cryptography',
      cause: 'Public-key operations on a small MCU are slow, and they may run several times for each peripheral.',
      fix: 'Measure each operation first. Then choose: reduce the number of operations, move to symmetric operations after first contact, or renegotiate your own timing budget and justify the change.',
    },
  ],
  challenge: `Port one peripheral to a different microcontroller family that you own, and make it interoperate without changing the protocol document.

Then extend the threat model to an attacker with fault-injection or side-channel equipment. Identify the three decisions in your firmware that they would target, the countermeasures you would add, and how you would test each one using equipment and boards you own.

No solution is provided. This is the kind of open question an attack phase leaves you with.`,
  quiz: [
    {
      q: 'Every device in a deployment shares one symmetric key used for authentication. An attacker reads the flash of one peripheral they legitimately hold. What is the consequence?',
      kind: 'security',
      choices: [
        {
          t: `They can impersonate any device in that deployment, including the controller`,
          ok: true,
          why: `Correct. With a shared key, one extraction compromises every identity. Per-device keys or key pairs contain the damage.`,
        },
        {
          t: `Only that one peripheral is compromised, because each device stores its own copy of the key`,
          why: `That would be true of a secret that differs from device to device. A shared key is, by definition, the same everywhere, however many copies there are.`,
        },
        {
          t: 'Nothing, because the key is only used for authentication and not encryption',
          why: `An authentication key is precisely the thing that gets its holder accepted as genuine, so losing it is not harmless.`,
        },
      ],
    },
    {
      q: 'The controller checks the PIN and then asks the peripheral for the sealed record with a plain "read record" message. What is the flaw?',
      kind: 'arch',
      choices: [
        {
          t: `The peripheral releases the record without any proof that the PIN was checked, so the check can be bypassed`,
          ok: true,
          why: `Correct. Authorisation has to be enforced, or cryptographically proven, at the point where the asset is released.`,
        },
        {
          t: `A PIN must never be checked on a controller, because the controller is the device attackers reach first`,
          why: `There's nothing wrong with a controller checking a PIN. Look at the other device in the exchange, and at what it knows when it acts.`,
        },
        {
          t: `The record should be fetched before the PIN is checked, so that a correct PIN gets a faster response`,
          why: `That would move the data across the bus before any authorisation had happened at all.`,
        },
      ],
    },
    {
      q: 'Your messages are encrypted and authenticated with AES-GCM under a session key, but carry no counter. Which attack remains?',
      kind: 'security',
      choices: [
        {
          t: 'Replaying a recorded valid message within the same session',
          ok: true,
          why: `Correct. The tag proves who made the message. It doesn't prove when. For freshness you need a counter or nonce that the receiver checks.`,
        },
        {
          t: `Reading the plaintext of messages from the bus with a logic analyser`,
          why: `Confidentiality is exactly what the encryption provides, so this isn't the gap.`,
        },
        {
          t: `Flipping a chosen bit of the ciphertext without the receiver noticing`,
          why: `The authentication tag detects any modification, so a changed message doesn't get through.`,
        },
      ],
    },
    {
      q: 'Why should every security test be run against the insecure reference design?',
      kind: 'concept',
      choices: [
        {
          t: `To show that each test fails when its defence is absent, so that a later pass means something`,
          ok: true,
          why: `Correct. If a test passes on a system you know to be vulnerable, it isn't measuring the property.`,
        },
        {
          t: `To prove that the insecure design is an acceptable fallback if the secure one is late`,
          why: `The reference is expected to fail its security tests, so it can't be a fallback. Think about what running it tells you about the tests themselves.`,
        },
        {
          t: `Because the insecure design runs faster, so the whole suite finishes sooner there`,
          why: `Speed has nothing to do with it. Think about what a run against a known-vulnerable system tells you about the tests.`,
        },
      ],
    },
    {
      q: 'You did not enable flash encryption or lock the debug port. Which statement belongs in your security documentation?',
      kind: 'security',
      choices: [
        {
          t: `A held device's flash can be read; the design limits the loss to that device's own secrets, shown by test S11`,
          ok: true,
          why: `Correct. It states the real assumption, the mitigation and the evidence, and those are the three things a reader needs.`,
        },
        {
          t: `Secrets are safe because they are stored in a separate partition that the application marks private`,
          why: `A partition's name doesn't protect anything. Without encryption or readout protection, the bytes can be read.`,
        },
        {
          t: `Flash contents cannot be interpreted without the source code and the partition table`,
          why: `Flash can be read with standard tools whether or not the source is available.`,
        },
      ],
    },
    {
      q: 'How does this project relate to the MITRE eCTF?',
      kind: 'concept',
      choices: [
        {
          t: `It borrows the shape of the competition but is a course exercise, not an official challenge`,
          ok: true,
          why: "Correct. The official rules, hardware and requirements change every year, and you have to read them from MITRE's own material.",
        },
        {
          t: `It is the official MITRE practice challenge for the current competition year`,
          why: 'This project was written for this course. Nothing here is issued or endorsed by MITRE.',
        },
        {
          t: `It reproduces the current year's requirements, so completing it prepares the system that will be set`,
          why: "Each year's system is different. What carries over from this project is the method. The specific design doesn't.",
        },
      ],
    },
  ],
  requirements: {
    functional: [
      'FR-1 (build): one documented command builds the controller and peripheral firmware from a clean checkout, given freshly generated deployment secrets.',
      'FR-2 (list): on a host command, the controller reports the IDs of the provisioned peripherals and of the peripherals currently present.',
      'FR-3 (bring-up): on a host command, the controller validates that every provisioned peripheral is present and brings the system up. It reports success, or the reason for refusal, within a time limit that you state.',
      "FR-4 (read record): on a host command with the correct PIN, the controller returns a named peripheral's sealed record.",
      'FR-5 (replace): on a host command with the correct replacement token, the controller replaces one provisioned peripheral ID with another.',
      'FR-6 (messaging): after bring-up, the controller and the peripherals exchange application messages in both directions.',
      'FR-7 (timing): every host command completes, successfully or with an error, within a limit that you state, including when the input is malformed.',
      'FR-8 (status): each device exposes its version and its error counters, and these reveal no secrets.',
    ],
    security: [
      'SR-1: the controller brings the system up only if every provisioned peripheral is present and is genuine for this deployment.',
      'SR-2: a peripheral activates and releases data only for the genuine controller of its own deployment.',
      'SR-3: an attacker who can read, modify, replay, reorder and inject bus traffic cannot forge, alter or replay a message and have it accepted.',
      'SR-4: the sealed record is disclosed only to an operator who supplies the correct PIN. PIN guessing is rate limited across resets, and leaks nothing through timing or error behaviour.',
      'SR-5: a replacement succeeds only with the correct token, and only for a genuine peripheral of this deployment.',
      'SR-6: sealed records and secrets never appear unprotected on the bus or on the host link.',
      'SR-7: extracting everything stored on one peripheral does not let an attacker impersonate the controller or any other peripheral.',
      'SR-8: devices run only firmware built for the deployment. If field update is supported, modified images and older images are refused.',
      'SR-9: malformed input on any interface is rejected, and never causes a crash, a hang, memory corruption or the disclosure of a secret.',
    ],
  },
  rubric: [
    {
      criterion: 'Requirements analysis and threat model (competition, security)',
      points: 12,
      evidence:
        'The requirements restated in your own words, with each ambiguity resolved, and a threat model in which every SR traces to a mitigation and a test.',
    },
    {
      criterion: 'Electronics and bus integration (hardware)',
      points: 6,
      evidence:
        'A wiring diagram and a pin budget. The pull-up values and logic levels, with the calculation or datasheet figure behind each one. And a bus capture of one complete transaction that decodes without errors.',
    },
    {
      criterion: 'Architecture and memory use (architecture)',
      points: 6,
      evidence:
        'A block diagram with the trust boundaries marked, and an account of where code, keys and records live in memory and in flash.',
    },
    {
      criterion: 'Firmware engineering and build (programming, firmware engineering)',
      points: 10,
      evidence:
        'A reproducible build that runs from one command, secrets generated per deployment, no secrets in the repository, and return values that are checked.',
    },
    {
      criterion: 'Protocol design (protocols)',
      points: 12,
      evidence:
        'A protocol document that justifies every field and covers the framing, the counters and the state machines, plus your host unit tests.',
    },
    {
      criterion: 'Real-time structure and robustness (RTOS)',
      points: 8,
      evidence:
        'Your task and queue design, your timeouts, and the worst-case command times you measured, including under bad input.',
    },
    {
      criterion: 'Authentication, authorisation and key management (security)',
      points: 14,
      evidence:
        'A description of the handshake, the secrets map, how you handle the PIN and the token, and your results for S1 to S9 and S11.',
    },
    {
      criterion: 'Data protection and firmware integrity (security)',
      points: 8,
      evidence:
        'How you protect data at rest, with the limits of your platform stated, and your results for S10 and S12.',
    },
    {
      criterion: 'Automated tests (debugging, competition)',
      points: 10,
      evidence:
        'Your functional and security suites, with logs that show the security tests failing on the reference and passing on the design.',
    },
    {
      criterion: 'Attack phase and analysis (debugging, reverse engineering)',
      points: 8,
      evidence:
        'A dated log of your attempts, your analysis of your own binaries and captures, and your findings, each with its fix and regression test.',
    },
    {
      criterion: 'Security documentation and honesty (competition)',
      points: 6,
      evidence:
        'A design document that a stranger can follow, with the residual risks and the untested rows stated plainly.',
    },
  ],
};

export default {
  skills: [],
  lessons: [],
  labs: [lab],
  glossary: [],
  troubleshooting: [],
  refs: [
    {
      org: 'MITRE',
      title: '2024 eCTF insecure example (application processor and components)',
      url: 'https://github.com/mitre-cyber-academy/2024-ectf-insecure-example',
      note: "A real reference design with a similar shape. Read it to see how such a system is structured. It is not a source of this project's requirements.",
    },
  ],
} satisfies SectionPart;
import type { Lab } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';
