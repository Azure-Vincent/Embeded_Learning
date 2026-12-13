// Opening lesson of Defense in Depth: defines the field and gives the learner the map.
import { DEFINITION } from './map.ts';
import type { Lesson } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';

const lesson: Lesson = {
  id: 'def-intro-field',
  title: 'Embedded defense: the field and its seven domains',
  minutes: 35,
  summary:
    'What it means to defend an embedded system, how the work divides into seven domains, and how you place any weakness on the map.',
  skills: ['def-intro-classify', 'def-intro-verbs'],
  blocks: [
    `## Why defense has to cover the whole system

A security **control** is anything you build in to stop or limit an attack: a signature check, a locked debug port, a password. The catch is that a control protects only the part it was built for. So a product with one strong control can still be entered through a part nobody examined. And if the product keeps no records, nobody can tell afterwards whether that happened.

Let's look at how that plays out on one device. Take a battery-powered gateway that verifies a signature before every update. That part is done properly. The same gateway also has a maintenance shell on a serial header. The shell runs with full privileges, and its password is the same on every unit and can be read out of an image of the flash.

The update check is sound, and the device is still open. Now suppose the gateway also keeps no record of anything. When a unit starts behaving strangely, nobody can say whether it was attacked.

None of these weaknesses is exotic. A competent person looking at one part of the system could make each of those decisions. What went wrong is that nobody looked at the whole of it. That's why embedded defense treats a device and everything around it as one system.

## What the field is

${DEFINITION}

There are three separate ideas packed into that definition, so let's take them one at a time.

- **It covers the ecosystem as well as the chip.** The device, the board it sits on, the operating system, the links it talks over, the build system that produced the image and the people who operate the fleet are all in scope.
- **It is taught through attacks.** You can't recognise a weakness you've never seen exploited. So this course explains how each attack works and where the underlying vulnerability comes from, far enough that you can find it in a design and stop it. It stops short of procedures against equipment that isn't yours.
- **It has five verbs.** *Prevent* is the one engineers think of first. The other four are *detect*, *investigate*, *contain* and *mitigate* (which includes recovery), and they're what you need on the day prevention fails.`,
    {
      t: 'callout',
      kind: 'why',
      md: `On any product that stays in the field for years, prevention fails eventually. A new attack technique appears, or a library you depend on turns out to be flawed, or someone makes a mistake in a release. A design that can only prevent has nothing to offer after that day. That's why this section spends as much time on detection and response as it does on new controls.`,
    },
    `## The seven domains

A whole system is too much to hold in your head at once, so the field is split into seven **domains**. Each one is an area of work with its own question to answer.

| Domain | The question it answers |
|---|---|
| Hardware security | What does the silicon give me to trust, and what can someone holding the board reach? |
| Firmware security | Is the code that runs the code I released, and is it free of the mistakes that hand over control? |
| Embedded operating system security | When one part is compromised, what stops it reaching the rest? |
| Communication and network security | What can be observed or forged on each wire and radio? |
| Secure development and supply chain | Can I trust everything that went into the image, and the path that produced it? |
| Threat modelling and defensive analysis | Which of all these risks deserves my limited budget? |
| Monitoring, detection and incident response | How will I know, what will I do, and how do I get back to a trusted state? |

You'll find the **Embedded Defense map** in the sidebar. For each domain it lists the lessons across the whole course that teach it, and it sorts them into three tiers:

1. **Fundamentals**, such as how a stack frame is laid out or how I2C addresses work. These are engineering knowledge. They aren't security topics, and the course doesn't pretend they are.
2. **Security-relevant application**. This is the point where a fundamental becomes a security question, for example what an unchecked length does to that stack frame.
3. **Specialised defensive techniques**. These are controls that exist only because of attackers, such as constant-time comparison or remote attestation.

Lessons in earlier sections carry a *Security implication* note only where the link is direct. Ohm's law has no such link, so it gets no note.

## How the domains depend on each other

The domains aren't independent. A control in one domain usually rests on an assumption in another, and you can follow that chain downwards. Here's one chain, starting from a signed firmware update.`,
    {
      t: 'ascii',
      caption: 'One control and the assumptions underneath it. Read each arrow as "is only as good as".',
      text: `  signed firmware update            (firmware)
        |
        v
  the verification key cannot be replaced      (hardware: root of trust)
        |
        v
  the debug port cannot rewrite flash          (hardware: debug lock)
        |
        v
  the signing key was not stolen from the build server   (supply chain)
        |
        v
  if it was, somebody notices and can revoke it          (monitoring and response)`,
    },
    `Now go back to the gateway from the start of this lesson. Its firmware domain was done well, and three others weren't: the operating system (a privileged shell), secure development (a shared default credential) and monitoring (no record).

That's the first skill a defender needs: take a weakness and say which domain it belongs to. The domain tells you who has to fix it and with what kind of control.

## Worked example: placing weaknesses on the map

Here are six findings from a design review. For each one, ask where the flaw sits, and that gives you the domain.

| Finding in a design review | Domain | Why there |
|---|---|---|
| The MQTT client does not verify the server certificate | Communication and network | The flaw is in how a link authenticates its peer |
| A logging task can write to the memory that holds the key store | Operating system | Nothing separates two parts of the same firmware |
| The image contains a JSON parser last updated five years ago | Supply chain | An inherited component nobody is tracking |
| The boot-mode pin is on an unpopulated header | Hardware | A board-level entry point |
| A length field is copied before it is checked | Firmware | An implementation defect in code the team wrote |
| Failed update attempts are not recorded anywhere | Monitoring and response | An attack would leave no evidence |

Some findings touch two domains. An unauthenticated CAN command that reflashes a node is a communication weakness, and it's a firmware-update weakness too. When that happens, place the finding where the fix will be made, and note the other domain alongside it.`,
    {
      t: 'predict',
      q: 'A team has one week before release and two open findings. A: the device has no security event log. B: a remotely reachable parser copies a length field without checking it. A colleague argues A should come first because "detection is half of defense". Which do you fix first?',
      choices: [
        {
          t: 'A, because without a log no later attack can ever be investigated',
          why: 'True as far as it goes, but a log records the exploitation of B; it does not stop it. A known remotely reachable memory-corruption defect is an open door today.',
        },
        {
          t: 'B, because it is a known, reachable way in; A limits the damage of unknown ones',
          ok: true,
          why: 'A defect you know about, that an outsider can reach, is fixed first. Detection exists for the failures you do not yet know about.',
        },
        {
          t: 'Neither; both belong to different domains so they cannot be compared',
          why: 'Domains say who fixes something and how. Risk, which is likelihood and impact, is what you compare, and it can be compared across domains.',
        },
        {
          t: 'A, because logging is cheaper to implement than a parser fix',
          why: 'Cost matters when two risks are similar. Here one is a specific exploitable defect and adding a bounds check is rarely the expensive option.',
        },
      ],
      reveal: `Fix B, then A. The five verbs are not five equal priorities: a known, reachable vulnerability is removed. Detection and response are for what you have not found. The lesson *Mapping attacks to controls and prioritising by risk* gives a method for making this comparison explicit.`,
    },
    {
      t: 'callout',
      kind: 'mistake',
      md: `**Treating a strong control as a secure product.** "We have secure boot" or "everything is encrypted" describes one control in one domain. Ask what that control assumes about the other six. The assumptions are where a reviewer, or an attacker, will look.`,
    },
    {
      t: 'callout',
      kind: 'decision',
      md: `**Why a separate section instead of more notes in each earlier lesson?** Operating-system isolation, supply-chain control and incident response are subjects in their own right, with their own methods. Attaching them as footnotes to lessons about scheduling or toolchains would hide them. The earlier lessons keep short implication notes; the methods are taught here.`,
    },
    {
      t: 'exercise',
      prompt: `A review of a fictional agricultural drone's flight controller reports the following. Name the single best-fitting domain for this finding (hardware, firmware, operating system, communication, supply chain, analysis, or monitoring):

"The radio module's vendor supplies its driver as a pre-compiled library. The team does not know which version is in the current release or whether newer versions exist."`,
      hints: [
        'Is the flaw in code the team wrote, or in how they track code they did not write?',
        'Which domain covers third-party components, provenance and patching?',
      ],
      answer: {
        type: 'text',
        accept: ['.*supply.*', '.*secure dev.*', '.*development.*'],
        nudge: 'Think about where the component came from, not what it does.',
      },
      solution: `**Supply chain** (secure development and supply chain). Nothing is yet known to be wrong with the driver; the weakness is that an inherited component is untracked, so a published flaw in it would go unnoticed. The fix is an inventory with versions and an owner, which the lesson on third-party components covers.`,
    },
    `## A harder case

A security researcher reports that a fielded sensor node can be made to accept old, validly signed firmware. Trace the report through the domains before deciding on a fix.

- **Firmware:** the update path lacks a rollback check. That is the defect.
- **Hardware:** where would a minimum-version counter live so that it cannot be reset? If the chip has no protected storage, the fix has a hardware limit.
- **Supply chain:** which other products share this bootloader? How quickly can a fix be built, signed and shipped?
- **Analysis:** what does an attacker gain? Only what the old version's known flaws allow, so the answer depends on the release history.
- **Monitoring:** can you tell from fleet data whether any device is already running an old version?
- **Response:** if some are, what do you do with them?

The single report touches six domains. The rest of the section builds the skill of walking a finding around the map in this way.`,
    {
      t: 'refs',
      items: [
        {
          title: 'MITRE EMB3D: a threat model for embedded devices',
          url: 'https://emb3d.mitre.org/',
          note: 'A public catalogue of device threats mapped to mitigations.',
        },
        {
          title: 'NIST SP 800-193, Platform Firmware Resiliency Guidelines',
          url: 'https://csrc.nist.gov/pubs/sp/800/193/final',
          note: 'Organised around protection, detection and recovery.',
        },
        {
          title: 'NISTIR 8259, Foundational Cybersecurity Activities for IoT Device Manufacturers',
          url: 'https://csrc.nist.gov/pubs/ir/8259/final',
        },
      ],
    },
  ],
  quiz: [
    {
      kind: 'concept',
      q: 'Which statement best describes the scope of embedded defense as this course defines it?',
      choices: [
        {
          t: 'Hardening the firmware image, because the image is what an attacker ultimately runs',
          why: 'The image is one part. A sound image on a board with an open debug port, built by a compromised pipeline, is not defended.',
        },
        {
          t: 'The device together with its hardware, software, links, build chain and operation',
          ok: true,
          why: 'The definition covers the embedded system and its associated hardware and software ecosystem.',
        },
        {
          t: 'Network protection around devices, because embedded devices cannot protect themselves',
          why: 'Segmentation helps, but many attacks need no network at all, and devices can and should carry their own controls.',
        },
        {
          t: 'Cryptography on the device, because every other control reduces to protecting keys',
          why: 'Cryptography is a tool inside several domains. Isolation, logging and patching are not key-protection problems.',
        },
      ],
    },
    {
      kind: 'security',
      q: 'A product has verified boot and encrypted flash. Its developers conclude that incident-response planning is unnecessary. What is wrong with the conclusion?',
      choices: [
        {
          t: 'Verified boot and flash encryption interfere with each other unless a response plan coordinates them',
          why: 'The two are routinely used together without conflict. The issue is not an interaction between them.',
        },
        {
          t: 'Encryption protects confidentiality only, so the device still needs integrity checking at boot',
          why: 'The product already has verified boot, which is the integrity check. Read the question again.',
        },
        {
          t: 'Prevention can fail in ways not yet known, and then only detection and response remain',
          ok: true,
          why: 'Controls prevent the attacks they were designed for. A plan for the day they fail is a separate requirement.',
        },
        {
          t: 'Response planning is a legal requirement, so technical controls can never replace it',
          why: 'Regulation varies by market and is not the engineering reason. The technical reason would apply even with no regulation.',
        },
      ],
    },
    {
      kind: 'arch',
      q: "In an RTOS firmware, a defect in the display task lets it overwrite the radio task's credentials. In which domain is the *missing control*?",
      choices: [
        {
          t: 'Communication and network security, because radio credentials were affected',
          why: 'The asset is a communication credential, but nothing was wrong with the link. Ask what should have stopped one task reaching another.',
        },
        {
          t: 'Embedded operating system security',
          ok: true,
          why: "Isolation between parts of the system is the operating system's job, with the memory protection unit behind it.",
        },
        {
          t: 'Hardware security, because memory is a hardware resource in the chip',
          why: 'The hardware offers a protection unit, but configuring isolation between tasks is done by the operating system.',
        },
        {
          t: 'Monitoring and response, because the overwrite was not logged',
          why: 'Logging would reveal the event afterwards. The question asks what would have contained it.',
        },
      ],
    },
    {
      kind: 'concept',
      q: "Why does the course not attach a security note to its lesson on Ohm's law?",
      choices: [
        {
          t: 'Electrical topics are outside the scope of security work entirely',
          why: 'Several electrical topics matter a great deal, such as supply integrity for fault injection. The rule is about relevance, not about subject area.',
        },
        {
          t: 'Beginners should not meet security ideas until the security section',
          why: 'The course does introduce implications early where they are real, for example in the pointers lesson.',
        },
        {
          t: 'There is no technically direct implication, and a forced one teaches nothing',
          ok: true,
          why: 'Connections are made only where they are justified, so that a note signals something real.',
        },
        {
          t: "The security implications of Ohm's law are too advanced to explain briefly",
          why: 'There is no hidden advanced implication being held back. The connection simply is not there.',
        },
      ],
    },
    {
      kind: 'security',
      q: 'A finding reads: "Devices accept commands on the CAN bus from any node, including one that reprograms flash." Where should the fix be recorded, and what else should be noted?',
      choices: [
        {
          t: 'Under hardware only, because CAN transceivers are physical components on the board',
          why: 'The transceiver behaves as designed. The weakness is in what the firmware accepts from the bus.',
        },
        {
          t: 'Under supply chain only, because the CAN stack is usually third-party code',
          why: 'Nothing suggests the stack is defective or untracked. The design chose to accept unauthenticated commands.',
        },
        {
          t: 'Under monitoring only, because the reprogramming event should raise an alert',
          why: 'An alert is worth having, but it leaves the unauthenticated command in place.',
        },
        {
          t: 'Under communication, with a note that the firmware-update path is also affected',
          ok: true,
          why: 'The fix is authentication on the link; the impact lands on firmware integrity, so both domains are recorded.',
        },
      ],
    },
    {
      kind: 'concept',
      q: 'Which of these is a *specialised defensive technique* and not an embedded fundamental?',
      choices: [
        {
          t: "Knowing how a function's stack frame stores its return address",
          why: 'This is how the processor and compiler work, with or without an attacker. It is a fundamental that security builds on.',
        },
        {
          t: "Remote attestation of a device's boot measurements to a verifier",
          ok: true,
          why: 'Attestation exists only to answer "is this device running what it should", a question that arises because of attackers.',
        },
        {
          t: 'Choosing pull-up resistor values for an I2C bus',
          why: 'This is electrical design. It has no adversary in it.',
        },
        {
          t: 'Configuring a watchdog timer to reset a hung system',
          why: 'A watchdog is a reliability mechanism first. It can support detection, but it is taught as a fundamental.',
        },
      ],
    },
  ],
};

export default {
  skills: [
    {
      id: 'def-intro-classify',
      name: 'Place a weakness in the correct defense domain and name the domains its fix depends on',
      track: 'security',
    },
    {
      id: 'def-intro-verbs',
      name: 'State what a design does to prevent, detect, investigate, contain and recover from an attack',
      track: 'security',
    },
  ],
  lessons: [lesson],
  labs: [],
  glossary: [
    {
      term: 'Embedded defense',
      def: 'Applying cybersecurity principles, secure engineering practice and defensive techniques to embedded systems and the hardware and software around them, in order to prevent, detect, investigate, contain and mitigate attacks.',
    },
    {
      term: 'Defense in depth',
      def: 'Arranging several independent controls so that the failure of one does not by itself give an attacker what they want.',
    },
  ],
  troubleshooting: [],
  refs: [
    { org: 'MITRE', title: 'EMB3D threat model for embedded devices', url: 'https://emb3d.mitre.org/' },
    {
      org: 'NIST',
      title: 'SP 800-193 Platform Firmware Resiliency Guidelines',
      url: 'https://csrc.nist.gov/pubs/sp/800/193/final',
    },
    {
      org: 'NIST',
      title: 'NISTIR 8259 Foundational Cybersecurity Activities for IoT Device Manufacturers',
      url: 'https://csrc.nist.gov/pubs/ir/8259/final',
    },
  ],
} satisfies SectionPart;
