// Opening lesson of Defense in Depth: defines the field and gives the learner the map.
import { DEFINITION } from './map.ts';
import type { Lesson } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';

const lesson: Lesson = {
  id: 'def-intro-field',
  title: 'Embedded defense: the field and its seven domains',
  minutes: 42,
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
    {
      t: 'figure',
      caption:
        'The five verbs in the order an incident meets them. The spacing is illustrative: only the first verb acts before an attack, and the other four are what a design offers once prevention has failed.',
      svg: `<svg viewBox="0 0 660 200" xmlns="http://www.w3.org/2000/svg" fill="currentColor" font-family="inherit" font-size="14" role="img" aria-label="Prevent, detect, investigate, contain, mitigate along a timeline"><text x="70" y="26" text-anchor="middle" fill="var(--muted)">before an attack</text><text x="400" y="26" text-anchor="middle" fill="var(--muted)">on the day prevention fails</text><path d="M8 38H132M140 38H652" stroke="var(--muted)" fill="none"/><path d="M8 34V42M132 34V42M140 34V42M652 34V42" stroke="var(--muted)" fill="none"/><rect x="8" y="54" width="124" height="70" rx="6" fill="var(--ok-soft)" stroke="var(--ok)"/><rect x="140" y="54" width="124" height="70" rx="6" fill="var(--warn-soft)" stroke="var(--warn)"/><rect x="272" y="54" width="124" height="70" rx="6" fill="var(--warn-soft)" stroke="var(--warn)"/><rect x="404" y="54" width="124" height="70" rx="6" fill="var(--warn-soft)" stroke="var(--warn)"/><rect x="536" y="54" width="116" height="70" rx="6" fill="var(--warn-soft)" stroke="var(--warn)"/><text x="70" y="84" text-anchor="middle" fill="currentColor" font-weight="bold">Prevent</text><text x="202" y="84" text-anchor="middle" fill="currentColor" font-weight="bold">Detect</text><text x="334" y="84" text-anchor="middle" fill="currentColor" font-weight="bold">Investigate</text><text x="466" y="84" text-anchor="middle" fill="currentColor" font-weight="bold">Contain</text><text x="594" y="84" text-anchor="middle" fill="currentColor" font-weight="bold">Mitigate</text><text x="70" y="108" text-anchor="middle" fill="currentColor" font-size="13">stop it</text><text x="202" y="108" text-anchor="middle" fill="currentColor" font-size="13">notice it</text><text x="334" y="108" text-anchor="middle" fill="currentColor" font-size="13">work out how</text><text x="466" y="108" text-anchor="middle" fill="currentColor" font-size="13">limit its reach</text><text x="594" y="108" text-anchor="middle" fill="currentColor" font-size="13">recover trust</text><path d="M8 150H640" stroke="currentColor" fill="none"/><path d="M652 150L638 144V156Z" fill="currentColor"/><text x="652" y="172" text-anchor="end" fill="var(--muted)">time</text><text x="8" y="190" fill="currentColor">A design that can only prevent has nothing for the four on the right.</text></svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'The gateway from the start of this lesson keeps no records. One unit in the field starts rebooting at random. Which of the five verbs can its design not support at all?',
          kind: 'security',
          choices: [
            {
              t: 'Detect and investigate, since nothing is recorded',
              ok: true,
              why: `With no record, nobody can tell whether the reboots are an attack, and nobody can reconstruct what happened. Those are exactly the jobs of detection and investigation.`,
            },
            {
              t: 'Prevent, since the signature check relies on the log',
              why: `Verifying a signature and keeping a record are separate controls. The update check works whether or not anything is logged, which is why the lesson calls it sound.`,
            },
            {
              t: 'None, since a reboot loop already counts as detection',
              why: `A symptom tells you something is wrong. Detection in the security sense means being able to tell an attack from a bug, and a random reboot on its own can't do that.`,
            },
          ],
        },
      ],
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
    {
      t: 'check',
      questions: [
        {
          q: 'In the chain above, suppose the signing key has been copied off the build server. The device and its fuses are unchanged. What does a passing signature check now tell you about an image?',
          kind: 'security',
          choices: [
            {
              t: 'Only that whoever signed it holds the key',
              ok: true,
              why: `A signature check proves possession of the private key and nothing more. Once someone else holds that key, the check can no longer tell your release from theirs, so the layer below (notice and revoke) has to act.`,
            },
            {
              t: 'That the vendor released it, as the check is unchanged',
              why: `The check is unchanged, and that's the problem. It never knew who released an image, only that the matching key signed it.`,
            },
            {
              t: 'Nothing, because the stored verification key is now wrong',
              why: `The value in the device still matches the stolen key, which is why forged images pass. The stored value is correct; what it vouches for is no longer exclusive.`,
            },
            {
              t: 'That it is safe, provided the debug port stays locked',
              why: `A locked debug port closes one way to rewrite flash. It has no bearing on what a valid signature proves.`,
            },
          ],
        },
      ],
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
      t: 'check',
      questions: [
        {
          q: "A review finds that release images are signed on one developer's laptop, with the private signing key stored in that laptop's home directory. Which domain does the finding belong to?",
          kind: 'security',
          choices: [
            {
              t: 'Secure development and supply chain',
              ok: true,
              why: `The flaw is in the path that produces and signs the image. Who can reach the signing key is a question about that path, so the fix (a controlled signing environment) is made there.`,
            },
            {
              t: 'Firmware security, as the signed image is firmware',
              why: `The image itself may be free of defects. Nothing in the finding is about the code; it is about where the key that vouches for the code is kept.`,
            },
            {
              t: 'Hardware security, as the key digest is held in fuses',
              why: `The device side of the chain is working as designed. The fuses hold the matching value correctly; the weakness is upstream of the device.`,
            },
            {
              t: 'Monitoring, as nobody would notice the key being copied',
              why: `That's a real second concern worth noting alongside. But the fix for the finding itself is to move the key, and that is made in another domain.`,
            },
          ],
        },
      ],
    },
    {
      t: 'predict',
      q: 'A team has one week before release and two open findings. A: the device has no security event log. B: a remotely reachable parser copies a length field without checking it. A colleague argues A should come first because "detection is half of defense". Which do you fix first?',
      choices: [
        {
          t: 'A, because without a log no later attack can ever be investigated',
          why: `That's true as far as it goes. But think about what the log would record here: someone exploiting the parser, which the log does nothing to stop. A known memory-corruption defect that can be reached remotely is an open door today.`,
        },
        {
          t: 'B, because it is a known, reachable way in; A limits the damage of unknown ones',
          ok: true,
          why: `When you know about a defect and an outsider can reach it, you fix that first. Detection is there for the failures you don't know about yet.`,
        },
        {
          t: 'Neither; both belong to different domains so they cannot be compared',
          why: `A domain tells you who fixes something and how. What you compare is risk, meaning likelihood and impact, and you can compare risk across domains.`,
        },
        {
          t: 'A, because logging is cheaper to implement than a parser fix',
          why: `Cost decides between two risks when they're similar. These two aren't: one is a specific exploitable defect, and adding a bounds check is rarely the expensive option.`,
        },
      ],
      reveal: `Fix B, then A. The five verbs aren't five equal priorities. When you know about a vulnerability and an attacker can reach it, you remove it. Detection and response are for the things you haven't found. Later, the lesson *Mapping attacks to controls and prioritising by risk* gives you a method for making this comparison explicit.`,
    },
    {
      t: 'callout',
      kind: 'mistake',
      md: `**Treating a strong control as a secure product.** When someone says "we have secure boot" or "everything is encrypted", they're describing one control in one domain. Ask what that control assumes about the other six domains. Those assumptions are where a reviewer, or an attacker, will look.`,
    },
    {
      t: 'callout',
      kind: 'decision',
      md: `**Why a separate section instead of more notes in each earlier lesson?** Operating-system isolation, supply-chain control and incident response are subjects in their own right, and each has its own methods. If we attached them as footnotes to lessons about scheduling or toolchains, they'd be hidden. So the earlier lessons keep their short implication notes, and you learn the methods here.`,
    },
    {
      t: 'exercise',
      prompt: `A review of a fictional agricultural drone's flight controller reports the following. Name the single best-fitting domain for this finding (hardware, firmware, operating system, communication, supply chain, analysis, or monitoring):

"The radio module's vendor supplies its driver as a pre-compiled library. The team does not know which version is in the current release or whether newer versions exist."`,
      hints: [
        `Start by asking where the flaw is. Is it in code the team wrote, or in how they keep track of code they didn't write?`,
        `Look down the table of domains for the one that covers third-party components, provenance and patching.`,
      ],
      answer: {
        type: 'text',
        accept: ['.*supply.*', '.*secure dev.*', '.*development.*'],
        nudge: 'Think about where the component came from, not what it does.',
      },
      solution: `**Supply chain** (secure development and supply chain). Notice that nothing is yet known to be wrong with the driver. The weakness is that the team inherited a component and isn't tracking it, so if a flaw in it were published, they wouldn't notice. The fix is an inventory that records versions and gives each component an owner. The lesson on third-party components covers how to build one.`,
    },
    `## A harder case: one report, six domains

So far each finding has landed in one domain, or two at most. Here's one that doesn't. A security researcher reports that a fielded sensor node can be made to accept old firmware that carries a valid signature. Before you decide on a fix, trace the report through the domains.

- **Firmware:** the update path has no rollback check. That's the defect.
- **Hardware:** where would a minimum-version counter live so that nobody can reset it? If the chip has no protected storage, the hardware limits how good the fix can be.
- **Supply chain:** which other products share this bootloader? How quickly can you build, sign and ship a fix?
- **Analysis:** what does an attacker gain? Only what the old version's known flaws allow, so the answer depends on the release history.
- **Monitoring:** can you tell from fleet data whether any device is already running an old version?
- **Response:** if some are, what do you do with them?

That single report touched six domains. The rest of this section builds the skill of walking a finding around the map like this.`,
    {
      t: 'worked',
      title: 'Fixing the gateway in a safe order',
      problem: `Go back to the gateway from the start of this lesson. It has three findings:

1. a maintenance shell on a serial header that runs with full privileges;
2. a shell password that is the same on every unit and can be read out of an image of the flash;
3. no record of anything the device does.

Its update path verifies a signature before every update, and that part is sound. Field technicians use the shell today to diagnose units. Plan the fix so that no unit loses its service path, and so that you can tell afterwards whether the fix worked.`,
      steps: [
        {
          ask: 'Which domain does each finding belong to?',
          md: `As the lesson placed them: the privileged shell is an **operating system** finding (nothing contains it), the shared password is a **secure development** finding (a default credential shipped on every unit), and the missing record is a **monitoring and response** finding. The update check needs no change.`,
        },
        {
          ask: 'Which finding do you fix first?',
          md: `The shell and its shared password. That weakness is known, and anyone who holds one unit and reads its flash can reach every other unit's shell with full privileges. The missing record matters, but it limits the damage of weaknesses you haven't found yet, so it comes second, as in the prediction earlier in this lesson.`,
        },
        {
          ask: 'What has to be in place before you change the shell, so that no unit is stranded?',
          md: `Two things. First, a recovery path: the signed update is sound, so it is your way to ship a correction if the new build misbehaves. Confirm on a development unit you own that the new build can still receive and apply a signed update, and keep the current known-good image. Second, an answer for the technicians: either a per-unit credential for the shell, or a production build without the shell and a separate, authenticated service procedure. Decide which before you take the old path away.`,
        },
        {
          ask: 'In what order do you roll the change out, and what does each stage check?',
          md: `Change one thing per release: the shell credential first, the event record in the next release, so that a new fault has one cause.

- **Development unit:** the old shared password is refused, the new service path works, and a signed update still applies.
- **A small group of field units:** they keep taking updates, and technicians can still diagnose them.
- **The rest of the fleet**, only after the small group has run cleanly.`,
        },
        {
          ask: 'How will you know afterwards that the fix holds?',
          md: `This is the job of the third finding's fix. Once the next release records failed shell logins and update attempts, you can see attempts to use the old password, and fleet data shows which units still run the old build.`,
        },
      ],
      takeaway: `Place each finding, fix the known and reachable one first, prove the recovery path before you remove anything, change one thing per release, and roll out in stages. Then add the record that tells you the fix is holding. Every control in this section is applied in that order.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: fixing findings on a working product',
      md: `A security fix is still a change to a product that works. Removing a shell or tightening a credential can strand units that technicians reach only through that interface, and a faulty update can take down units that were running fine. Before you change anything, confirm on a development unit you own that the new build still accepts a signed update, keep the last known-good image, change one thing per release, and roll out to a small group first.

Throughout this section, practise only on simulations, on paper, or on hardware you own.`,
    },
    {
      t: 'refs',
      items: [
        {
          title: 'MITRE EMB3D: a threat model for embedded devices',
          url: 'https://emb3d.mitre.org/',
          note: 'A public catalogue of threats to devices, each mapped to the mitigations that address it.',
        },
        {
          title: 'NIST SP 800-193, Platform Firmware Resiliency Guidelines',
          url: 'https://csrc.nist.gov/pubs/sp/800/193/final',
          note: 'Its guidance is organised around three ideas: protection, detection and recovery.',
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
          why: `The image is only one part of what you defend. Picture a sound image on a board with an open debug port, built by a compromised pipeline. That device isn't defended.`,
        },
        {
          t: 'The device together with its hardware, software, links, build chain and operation',
          ok: true,
          why: `This matches the definition, which covers the embedded system together with the hardware and software ecosystem around it.`,
        },
        {
          t: 'Network protection around devices, because embedded devices cannot protect themselves',
          why: `Segmenting the network does help. But many attacks need no network at all, and a device can carry its own controls, and should.`,
        },
        {
          t: 'Cryptography on the device, because every other control reduces to protecting keys',
          why: `Cryptography is a tool that several domains use. Isolation, logging and patching are different problems, and none of them comes down to protecting a key.`,
        },
      ],
    },
    {
      kind: 'security',
      q: 'A product has verified boot and encrypted flash. Its developers conclude that incident-response planning is unnecessary. What is wrong with the conclusion?',
      choices: [
        {
          t: 'Verified boot and flash encryption interfere with each other unless a response plan coordinates them',
          why: `These two controls are routinely used together and don't conflict. The problem with the conclusion has nothing to do with how they interact.`,
        },
        {
          t: 'Encryption protects confidentiality only, so the device still needs integrity checking at boot',
          why: `Read the question again. The product already has verified boot, and verified boot is the integrity check.`,
        },
        {
          t: 'Prevention can fail in ways not yet known, and then only detection and response remain',
          ok: true,
          why: `A control prevents the attacks it was designed for. You still need a plan for the day it fails, and that plan is a separate requirement.`,
        },
        {
          t: 'Response planning is a legal requirement, so technical controls can never replace it',
          why: `Regulation varies from market to market, and it isn't the engineering reason. The technical reason would still apply if there were no regulation at all.`,
        },
      ],
    },
    {
      kind: 'arch',
      q: "In an RTOS firmware, a defect in the display task lets it overwrite the radio task's credentials. In which domain is the *missing control*?",
      choices: [
        {
          t: 'Communication and network security, because radio credentials were affected',
          why: `The asset that got overwritten is a communication credential, but nothing was wrong with the link itself. Ask what should have stopped one task from reaching another.`,
        },
        {
          t: 'Embedded operating system security',
          ok: true,
          why: `Keeping the parts of a system isolated from each other is the operating system's job. It uses the memory protection unit to enforce it.`,
        },
        {
          t: 'Hardware security, because memory is a hardware resource in the chip',
          why: `The hardware does offer a protection unit. But something has to configure it to isolate one task from another, and that's software running above the hardware.`,
        },
        {
          t: 'Monitoring and response, because the overwrite was not logged',
          why: `A log would show you the overwrite after it happened. The question asks what would have contained it.`,
        },
      ],
    },
    {
      kind: 'concept',
      q: "Why does the course not attach a security note to its lesson on Ohm's law?",
      choices: [
        {
          t: 'Electrical topics are outside the scope of security work entirely',
          why: `Several electrical topics matter a great deal to security. Supply integrity is one, because of fault injection. The rule the course follows is about whether a link is relevant, and the subject area doesn't decide that.`,
        },
        {
          t: 'Beginners should not meet security ideas until the security section',
          why: `The course does introduce security implications early, wherever they're real. The pointers lesson has one, for example.`,
        },
        {
          t: 'There is no technically direct implication, and a forced one teaches nothing',
          ok: true,
          why: `The course makes a connection only where it's technically justified. That way, when you do see a note, you know it points at something real.`,
        },
        {
          t: "The security implications of Ohm's law are too advanced to explain briefly",
          why: `Nothing advanced is being held back from you here. Ohm's law has no hidden security implication waiting for a later lesson.`,
        },
      ],
    },
    {
      kind: 'security',
      q: 'A finding reads: "Devices accept commands on the CAN bus from any node, including one that reprograms flash." Where should the fix be recorded, and what else should be noted?',
      choices: [
        {
          t: 'Under hardware only, because CAN transceivers are physical components on the board',
          why: `The transceiver is behaving as designed. The weakness is in what the firmware is willing to accept from the bus.`,
        },
        {
          t: 'Under supply chain only, because the CAN stack is usually third-party code',
          why: `Nothing in the finding suggests the stack is defective or untracked. Accepting unauthenticated commands was a choice the design made.`,
        },
        {
          t: 'Under monitoring only, because the reprogramming event should raise an alert',
          why: `An alert is worth having. But after you've added it, the unauthenticated command is still there.`,
        },
        {
          t: 'Under communication, with a note that the firmware-update path is also affected',
          ok: true,
          why: `The fix is authentication on the link, so that's where the finding goes. The impact lands on firmware integrity, so you record that domain as well.`,
        },
      ],
    },
    {
      kind: 'concept',
      q: 'Which of these is a *specialised defensive technique* and not an embedded fundamental?',
      choices: [
        {
          t: "Knowing how a function's stack frame stores its return address",
          why: `This is how the processor and compiler work, whether or not there's an attacker. It's a fundamental, and security builds on it.`,
        },
        {
          t: "Remote attestation of a device's boot measurements to a verifier",
          ok: true,
          why: `Attestation exists only to answer one question: "is this device running what it should?". You only need to ask that because attackers exist.`,
        },
        {
          t: 'Choosing pull-up resistor values for an I2C bus',
          why: `This is electrical design. There's no adversary anywhere in the problem.`,
        },
        {
          t: 'Configuring a watchdog timer to reset a hung system',
          why: `A watchdog is a reliability mechanism first. It can support detection, but the course teaches it as a fundamental.`,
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
      def: `The work of applying cybersecurity principles, secure engineering practice and defensive techniques to embedded systems and to the hardware and software around them. You do it so that you can prevent, detect, investigate, contain and mitigate attacks.`,
    },
    {
      term: 'Defense in depth',
      def: `Arranging several independent controls so that when one of them fails, that failure alone doesn't give an attacker what they want.`,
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
