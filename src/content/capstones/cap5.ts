// Capstone 5: reverse engineering an intentionally vulnerable image supplied by the course.
const lab: Lab = {
  id: 'cap-5',
  title: 'Capstone 5: embedded device reverse engineering',
  kind: 'Capstone',
  minutes: 480,
  summary:
    "You analyse the course's intentionally vulnerable firmware images, map their attack surface, and write an assessment that recommends fixes.",
  skills: ['cap-method', 'cap-reverse', 'cap-verify-defence'],
  requires: ['debugging', 'security'],
  objectives: [
    'Recover the structure of a raw firmware image: its vector table, code, data and strings.',
    'Work out what a device does from its image and from how its console behaves.',
    'Map the attack surface, and rank the weaknesses you find.',
    'Confirm each finding against the simulated device, and state what evidence supports it.',
    'Write a short professional assessment in which the fixes are the main content.',
  ],
  hardware: [
    'None required: the targets are synthetic images and simulated devices bundled with this app',
    'Optional: a board you own running firmware you built (capstone 1 or 4), as a second target for the extension',
  ],
  software: [
    'This app: the firmware inspector, disassembly lab and vulnerable-device console',
    'A notebook for timestamped observations',
    'Optional, for the extension on your own firmware: Ghidra, `arm-none-eabi-objdump` or `riscv32-esp-elf-objdump`, `strings`',
  ],
  background: [
    `**Reverse engineering** means working out what a device does from the outside, without its source code. You might think of it as an attacker's activity, but defenders do it constantly: to audit a supplier's binary, to check what their own build really contains, or to understand a field failure when no source is at hand.

The skill you're practising here is reading a device from the outside and writing down, with evidence, what it does and where it's weak.

**Scope, stated once and meant.** The targets are this course's own synthetic firmware images and simulated devices, which were written to be vulnerable. Optionally, you can add firmware that you built for hardware you own. Analysing or attacking anyone else's device without written permission is outside this course, and in most places it is illegal.

The deliverable is an assessment and a list of fixes. A working attack on the simulation counts as evidence for a finding. It is not the product.`,
    {
      t: 'callout',
      kind: 'sim',
      md: `The images are synthetic teaching material. They are not dumps of real products, and the consoles are simulations. The product names in them are invented. When you report what you observe in the simulation, report it as simulation results.`,
    },
    `### The method, in five stages

You'll work from the outside in. Each stage narrows down what you look at in the next.

1. **Triage**: take a first look without reading any code. Note the size, the entropy as judged by eye, the strings, and anything that looks like a header or a vector table.
2. **Structure**: work out where the code is loaded, where execution starts, and which handlers exist.
3. **Function**: follow the code from reset, and from each input (a console command, a bus message), to see what it reaches.
4. **Attack surface**: list every input, every stored secret and every privileged function.
5. **Findings**: each one goes hypothesis → test on the simulated device → evidence → severity → fix.`,
    {
      t: 'callout',
      kind: 'why',
      md: `Why start with the first two words of the image? On a Cortex-M image, the first word is the initial stack pointer and the second is the address of the reset handler (with bit 0 set to indicate Thumb). Those two values usually give away the RAM range and the load address. Once you have those, a bag of bytes becomes something you can disassemble.`,
    },
  ],
  diagram: [
    {
      t: 'ascii',
      text: String.raw`
  firmware image (bytes)        simulated device (behaviour)
        |                               |
  [firmware-inspector]            [vuln-device console]
   hex / strings / vectors         commands, responses, errors
        |                               |
  [disasm-lab]                          |
   what the key functions do            |
        \________________ ______________/
                         v
        attack-surface map  ->  ranked findings  ->  recommended fixes
                         |
                 written assessment (the deliverable)`,
      caption:
        'The workflow. Static analysis gives you hypotheses, and the simulated device is where you confirm them.',
    },
    {
      t: 'ascii',
      text: String.raw`
Attack-surface table (one row per input or asset)

Interface / asset     Reachable by         Parsed by / stored where   Checks present   Notes
--------------------  -------------------  -------------------------  ---------------  -----
UART console          anyone with a cable  command parser @ ?         ?                ?
hidden/debug command  ?                    ?                          ?                ?
credential / key      image reader         offset ? in image          none?            ?
update path           ?                    ?                          version? sig?    ?`,
      caption: 'Fill this table in before you rank anything.',
    },
  ],
  steps: [
    {
      title: 'Milestone 0: rules of engagement and notebook',
      md: `Write three lines at the top of your notebook: what the targets are, that they are course simulations, and what the deliverable is.

From then on, log every observation, with what you did and what you saw. Your assessment can only be as good as the notes it's written from.`,
    },
    {
      title: 'Milestone 1: triage the primary image',
      md: `Open the \`lockbox\` image. Don't disassemble anything yet. Record these four things first:

- the size;
- the vector table values, and what they imply about the load address and RAM;
- every string that suggests a command, a message, a version or a secret;
- any region that looks like data and not code.

Then write down three hypotheses about what the device does. You'll test them in the milestones that follow.`,
      blocks: [
        {
          t: 'widget',
          name: 'firmware-inspector',
          props: { image: 'lockbox' },
          caption:
            'This is a synthetic image. Complete the built-in tasks, but keep your own notes as well, because the report is written from them.',
        },
      ],
    },
    {
      title: 'Milestone 2: read the code that matters',
      md: `You never read a whole image. There's too much of it, and most of it doesn't matter to you. So which parts do you read?

Pick the functions that inputs reach: the comparison that decides access, the loop that copies input, the call that follows a successful check. For each one, write one sentence saying what it does and which input controls it.`,
      blocks: [
        {
          t: 'widget',
          name: 'disasm-lab',
          props: { arch: 'thumb' },
          caption:
            'Use this to practise recognising a compare, a copy loop and a call in annotated Thumb disassembly.',
        },
      ],
    },
    {
      title: 'Milestone 3: map the attack surface',
      md: `Fill in the attack-surface table for the image. It's natural to list only the inputs the device *parses*, but include what is *stored* as well: credentials, keys, debug strings.

Mark each row with the checks you could find and the checks you could not find.`,
    },
    {
      title: 'Milestone 4: confirm on simulated devices',
      md: `What you found by reading the image is still a set of hypotheses. Now confirm the classes of weakness on the simulated consoles.

Work through at least three devices of different kinds, for example a hidden maintenance interface, an unbounded input, and an update or replay weakness. For each one, record the exact input, the response, and why that response demonstrates the weakness.`,
      blocks: [
        { t: 'widget', name: 'vuln-device', props: { device: 'debug-backdoor' }, caption: 'Simulated device 1.' },
        { t: 'widget', name: 'vuln-device', props: { device: 'overflow-auth' }, caption: 'Simulated device 2.' },
        {
          t: 'widget',
          name: 'vuln-device',
          props: { device: 'rollback-updater' },
          caption: 'Simulated device 3. You can find others in the Workbench.',
        },
      ],
    },
    {
      title: 'Milestone 5: analyse the updater image',
      md: `Repeat the triage and the surface mapping on the \`updater\` image. This time keep one question in front of you: what does it check before it accepts new firmware, and what does it not check?

Compare your answer against the requirements you wrote for capstone 4.`,
      blocks: [
        {
          t: 'widget',
          name: 'firmware-inspector',
          props: { image: 'updater' },
          caption: 'This is a synthetic image.',
        },
      ],
    },
    {
      title: 'Milestone 6: rank and recommend',
      md: `Write each finding up in the same form, so they can be compared:

- a title;
- the affected component;
- what an attacker needs (access, equipment, skill);
- what the attacker gains;
- the evidence;
- the severity, with your reasoning;
- the root cause, in design terms;
- the fix;
- the test that would verify the fix.

Then rank the findings by impact and ease together, not by impact alone.`,
    },
    {
      title: 'Milestone 7: write the assessment',
      md: `The assessment is three to five pages. It contains the scope and method, a one-paragraph summary that a manager could act on, the device description, the attack-surface map, the findings in rank order, and a prioritised fix plan.

State what you did not examine as well.`,
    },
  ],
  walkthrough: [
    `These are judgement calls. You'll have to make each of them, and you should explain how you made it.

- **How do you know the load address?** State your evidence (the vector table values, absolute addresses that point at strings) and say how confident you are.
- **Finding or observation?** "Contains a version string" is an observation. "Contains the maintenance password in clear text at offset X, accepted by the console" is a finding. What separates the two is impact that you have demonstrated.
- **Severity.** A weakness that needs a cable and ten seconds outranks one that needs a decapped chip, even if the second one gives the attacker more. Say what the attacker needs.
- **Root cause over symptom.** "Remove the hidden command" fixes one instance. "Debug features are compiled out of release builds and the release build is checked for them" fixes the whole class.
- **What you did not find.** If your analysis was partial, finding no evidence of a weakness is not assurance that there is none. Say which areas you did not cover.`,
    {
      t: 'callout',
      kind: 'mistake',
      md: `A mistake to avoid: reporting the flag or the trick, and stopping there. A list of ways in, with no root causes and no fixes, is useless to the people who have to repair the device. It also isn't what this capstone grades.`,
    },
    {
      t: 'callout',
      kind: 'decision',
      md: `Do the static analysis first and go to the device second. Reading before you poke tells you which inputs are worth trying, and it stops you mistaking a quirk of the simulation for a finding. On real hardware it also keeps you from locking or damaging the only sample you have.`,
    },
  ],
  testing: [
    `In the earlier capstones you tested a device. Here the "system under test" is your report. Check it against these five rows before you submit it.

| Check | How | Pass condition |
|---|---|---|
| Reproducibility | Follow your own steps for each finding, starting from a fresh page load | You get the same result, using only what the report says |
| Evidence | For each finding, locate the offset, string, instruction or console transcript that it cites | Every claim points at something a reader can open and see |
| Coverage | Compare the attack-surface table with the findings | Every interface is either covered by a finding, stated to be clean with a reason, or listed as not examined |
| Fix verification | For each fix, read the test you proposed | It is a negative test that would fail on the current device and pass on a fixed one |
| Peer review | Give the report to someone who has not seen the images | They can tell you the top three risks and what to do first |

For the fixes, link back to your own work. Which of the tests from capstone 4 would have caught each finding?`,
    {
      t: 'widget',
      name: 'debug-session',
      props: { scenario: 'tour' },
      caption:
        'This is a simulation. It shows what dynamic inspection with a debugger adds to static reading, which you can use in the method section of your report.',
    },
  ],
  troubleshooting: [
    {
      symptom: 'The disassembly looks like nonsense',
      cause: 'You have the wrong load address or the wrong instruction set, or you are disassembling data.',
      fix: 'Work out the base again from the vector table. Then confirm that the absolute addresses in the code land on sensible strings or functions.',
    },
    {
      symptom: 'A string looks like a secret, but the console rejects it',
      cause: 'It may be a default, a test vector or a decoy, or the code may transform it before the comparison.',
      fix: "Find the code that references the string's address, and read what it does with the string before the compare.",
    },
    {
      symptom: 'You have many observations and no findings',
      cause: 'You never turned the observations into hypotheses with a test attached.',
      fix: 'For each observation, write "if this is exploitable then input X should produce Y", and try it on the simulated device.',
    },
    {
      symptom: 'All your findings rank as critical',
      cause: 'You assigned severity by impact alone.',
      fix: 'Add a column for what the attacker needs, and re-rank on both.',
    },
    {
      symptom: `You can't reproduce yesterday's result`,
      cause: 'Your notes recorded conclusions and left out the inputs.',
      fix: 'Redo the step and write it down properly this time. From now on, log the exact inputs and outputs as you go.',
    },
  ],
  challenge: `Turn the method on yourself. Take the release binary of firmware **you built** (capstone 1 or 4) and analyse it the way an outsider would. Run \`strings\` on it, and open it in Ghidra or with \`objdump\`.

List everything the binary gives away: debug messages, key material, format strings, version details, leftover test commands. Write up the findings, and fix your own build.

No solution is given for this one, because your binary isn't like anyone else's.`,
  quiz: [
    {
      q: 'A raw Cortex-M image begins with the words 0x20008000 and 0x08000199. What can you infer?',
      kind: 'arch',
      choices: [
        {
          t: `Stack top near 0x20008000; reset handler is Thumb code at 0x08000198; load address probably 0x08000000`,
          ok: true,
          why: `Correct. Word 0 is the initial stack pointer. Word 1 is the reset vector, with bit 0 marking Thumb state. And the handler's address suggests where the flash base is.`,
        },
        {
          t: `The image is 0x20008000 bytes long, and 0x08000199 is the checksum the bootloader verifies before running it`,
          why: `Neither value is a length or a checksum. Remember what the first two entries of a Cortex-M vector table hold.`,
        },
        {
          t: `RAM starts at 0x20008000, and the first instruction executed is the one stored at the odd address 0x08000199`,
          why: `The first word is where the stack starts, and that's normally the top of RAM, not its base. And the low bit of the second word is a state flag. It isn't part of an address.`,
        },
      ],
    },
    {
      q: 'You find the string "mfg-unlock" in an image. What is the correct next step?',
      kind: 'security',
      choices: [
        {
          t: `Find the code that references it and test the behaviour on the simulated device`,
          ok: true,
          why: `Correct. A string is a lead. It becomes a finding only once you've shown what it does.`,
        },
        {
          t: `Report a critical backdoor at once: a name like that in a release image is evidence enough`,
          why: `Until you've shown that it's reachable and what it grants, all you have is an observation, and you don't know the severity.`,
        },
        {
          t: `Ignore it: strings are data, and only executable code can show what a device does`,
          why: `Strings are among the best leads in a binary, because the code that uses them reveals what it was written to do.`,
        },
      ],
    },
    {
      q: 'Which recommendation addresses a root cause?',
      kind: 'security',
      choices: [
        {
          t: `Compile debug commands out of release builds, and add a release check that fails if any remain`,
          ok: true,
          why: `Correct. It removes the whole class of problem, and it adds a test that keeps the class removed.`,
        },
        {
          t: `Rename the hidden command to a long random string that cannot be guessed from the console`,
          why: `The command is still in the image, and its new name is still in the strings. Making it obscure doesn't take the capability away.`,
        },
        {
          t: `Remove every help text and log message that mentions the hidden command`,
          why: `Hiding the documentation leaves the function there for anyone who reads the binary to reach.`,
        },
      ],
    },
    {
      q: 'Two findings: (A) a default PIN readable from the image, usable over the console in seconds; (B) a key recoverable only with fault-injection equipment and weeks of work. How should they be ranked?',
      kind: 'concept',
      choices: [
        {
          t: `A above B: A needs almost nothing from the attacker`,
          ok: true,
          why: `Correct. How easy an attack is makes up half of the risk. The cheap attack will happen first and most often.`,
        },
        {
          t: `B above A: a key unlocks more than a PIN, and severity follows the value of the asset`,
          why: `Judging by impact alone ignores likelihood. A costly attack on a bigger asset can still be the lower risk.`,
        },
        {
          t: `Equal: both give an attacker access, and ranking them would understate one`,
          why: `A ranking is there to tell the owner what to fix first. If you refuse to rank, you give them no guidance.`,
        },
      ],
    },
    {
      q: 'Why is this capstone limited to course images and firmware you built yourself?',
      kind: 'concept',
      choices: [
        {
          t: `Testing devices you neither own nor have permission to test is unlawful in most places`,
          ok: true,
          why: `Correct. The technique is identical on a legitimate target, and getting authorisation is part of professional practice.`,
        },
        {
          t: `Commercial firmware is encrypted or obfuscated, so these tools cannot disassemble it`,
          why: `The same tools can disassemble it. The limit on this capstone has nothing to do with what is technically feasible.`,
        },
        {
          t: `Real products are tested before release, so they hold no weaknesses of the kind studied here`,
          why: `Real products do hold weaknesses like these. That's exactly why testing them takes permission and care.`,
        },
      ],
    },
  ],
  requirements: {
    functional: [
      'FR-1: your report describes what each image you analysed does, with the evidence for each claim.',
      'FR-2: your report contains an attack-surface table that covers every interface and every stored asset you identified.',
      'FR-3: your report has at least five findings across at least two images/devices, and each finding gives the attacker requirements, the impact, the evidence and the severity.',
      'FR-4: every finding has a root cause, a recommended fix and a test that would verify the fix.',
      'FR-5: every finding can be reproduced from the report alone.',
    ],
    security: [
      "SR-1: all your analysis and testing is confined to the course's simulated images and devices, and to firmware and hardware that you own. Your report states this scope.",
      'SR-2: your report states what you did not examine, and makes no assurance claims about it.',
    ],
  },
  rubric: [
    {
      criterion: 'Scope and method',
      points: 10,
      evidence:
        'The targets, rules of engagement, tools and steps, all stated in the report, plus excerpts from your notebook.',
    },
    {
      criterion: 'Structural analysis',
      points: 15,
      evidence:
        'The load address, your reading of the vector table, and the memory layout, each with the offsets that support it.',
    },
    {
      criterion: 'Functional understanding',
      points: 15,
      evidence:
        'A description of what the device does, with each part tied to strings, code and console transcripts.',
    },
    {
      criterion: 'Attack-surface map',
      points: 15,
      evidence:
        'Your completed table, in which each row is covered by a finding, cleared, or marked as not examined.',
    },
    {
      criterion: 'Findings',
      points: 20,
      evidence: 'Five or more findings that can be reproduced, each with its evidence and a severity you have reasoned out.',
    },
    {
      criterion: 'Recommended fixes',
      points: 20,
      evidence:
        'For each finding, a fix that addresses the root cause and a negative test that verifies it, plus a prioritised plan.',
    },
    {
      criterion: 'Communication',
      points: 5,
      evidence:
        'A one-paragraph summary that a non-specialist can act on, and a statement of the limits of your analysis.',
    },
  ],
};

export default {
  skills: [],
  lessons: [],
  labs: [lab],
  glossary: [],
  troubleshooting: [],
  refs: [],
} satisfies SectionPart;
import type { Lab } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';
