import { OWN } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const CUSTODY = `EVIDENCE RECORD                                  Case: ____________   Item no.: ____
Item:            make, model, hardware revision, serial number, label text
Owner / authority to examine:  who owns it; who authorised this examination, and when
Collected:       date, time and time zone; place; by whom
State found:     powered? LEDs/display? cables attached? enclosure and seals? photos (file names)
Actions taken on site (in order, with times):
                 e.g. 14:02 network cable unplugged; 14:05 photographed; 14:11 powered off
Transport/storage: bag or seal number; where stored; who has access
Images taken:    what was read (chip marking, region), tool and version, read-only method,
                 file name, size in bytes, SHA-256, second read matches? (y/n)
Transfers:       date/time | from | to | purpose | signatures
Notes:           anything unusual; anything that could not be done, and why`;

export default {
  id: 'def-e-incident-response',
  title: 'Investigating, containing and restoring a compromised device',
  minutes: 70,
  summary: `What to do once you suspect a device has been compromised. We adapt the incident-response cycle to embedded products: preserving evidence before you change anything, comparing a device image with the known-good release, deciding whether the root of trust can still be relied on, containing at device and fleet level, and restoring through a path you can trust.`,
  skills: ['def-e-evidence', 'def-e-image-compare', 'def-e-rot-decision', 'def-e-contain-restore'],
  blocks: [
    `## What incident response is and why the order of actions matters

The last lesson ended with an alert. This one starts there. Monitoring flags a pump-station controller, one of about 600 of the same type. It reports an older firmware version than the day before, and it has started contacting an address that isn't on its allowlist. What do you do first?

The tempting answer is to re-flash it at once with the current release. That would have it working again in about ten minutes. Look at what else it does, though:

- It overwrites the application region, which is the evidence of *what* was installed.
- It may reset the configuration and clear the log, which is the evidence of *how* and *when*.
- It leaves untouched whatever let the attacker in. If that was a shared service password or an update path that accepts old releases, the device can be changed again the same day, and so can the 600 others like it.
- It restores through the device's own update mechanism, which hasn't yet been shown to be trustworthy.
- It leaves the device's old keys in use, although something with unknown capabilities has been running beside them.

You end up with a working device and no answers. The opposite mistake is as real. The station pumps drinking water, and leaving a compromised controller connected for two days while someone writes a forensic report isn't acceptable either.

That tension is what **incident response** manages. It's the set of actions you take once a device is suspected of being compromised: preserving evidence, containing the harm, removing the cause, restoring trusted operation and feeding the findings back into the product. It applies to any fielded product whose monitoring can raise an alert.

As the pump station shows, these actions conflict with each other. The fastest way to get a device working again destroys the information you need to find out what happened, and a thorough investigation can leave a compromised device in service for too long. So incident response is the discipline of doing these things **in an order that loses neither the evidence nor the plant**.`,
    {
      t: 'callout',
      kind: 'security',
      md:
        OWN +
        ` In an organisation, "authorised" means in writing, from whoever owns the device, before you open it. If an incident may lead to legal action, involve the people responsible for that before anyone touches the evidence. The practices below help, but they are an engineering introduction and not legal advice.`,
    },
    `## The six phases of the cycle

Incident handling is usually taught as a cycle of six phases. NIST SP 800-61, the *Computer Security Incident Handling Guide*, groups the same activities slightly differently, and the content is what matters. Here are the six, adapted to embedded products:

| Phase | General meaning | What is specific to embedded devices |
|---|---|---|
| **Prepare** | Be ready before anything happens. | Keep every release image, its manifest of region hashes, map and ELF files and signing records. Record per-device data at provisioning (serial, key identifiers, configuration baseline). Make sure logs exist and are exported. Decide in advance how a device is imaged, who may authorise it, and how a device is restored when its own update path cannot be trusted. |
| **Identify** | Decide whether this is an incident, and its scope. | Signals from the previous lesson. Which units, which versions, which sites? Is it one device or a property of the product? |
| **Contain** | Stop it spreading and stop further harm. | The device often controls something physical, so switching it off is usually not an option. You isolate it on the network and in the fleet service more often than on the device itself. |
| **Eradicate** | Remove the cause, not only the symptom. | Remove the altered code and configuration *and* close the path used: a credential, an interface, an update policy, a firmware defect. |
| **Recover** | Return to trusted operation and confirm it. | Re-flash through a trusted path, re-provision secrets, verify by read-back and attestation, watch closely afterwards. |
| **Learn** | Change the product and the process. | Feed findings into the threat model, the update pipeline, the event list and the detection rules. |

The phases overlap. Containment usually starts before identification is complete, and you preserve evidence throughout.

Preparation is listed first for a reason. Nearly everything below depends on things that have to exist *before* the incident. You can't compare an image with a known-good release you didn't keep.

## Preserve evidence before changing anything

The working rule is: **observe and record first, change as little as possible, and write down every change you do make.** Each action you take either preserves information or destroys some. The five steps below are in rough order.

### 1. Record the scene

Photograph the device in place: all sides, labels, serial number, connectors, cables, indicator states, any seals and whether they're intact. Note the time from a reliable clock, and the time the device believes it is, if it shows one. Note what it's connected to.

This costs minutes, and you can't do it later.

### 2. Collect what exists off the device

That means fleet-server telemetry and exported logs, firewall and gateway records for the device's addresses, update-server records, and site access records.

These are often the best evidence you'll get. They aren't under the attacker's control, and collecting them doesn't disturb the device. Some are kept for only days, so ask for them immediately.

### 3. Capture volatile data where possible

**Volatile data** is anything that vanishes at power-off or reset: RAM contents, the reset-cause register, live network connections and anything not yet written to flash. Whether you can capture it depends on the product.

If your own production device permits an authenticated debug connection, you can attach *without* resetting and save a RAM dump, following the method in the post-mortem lesson in Hardware Debugging. Check your probe's documentation first. Many tools reset the target on connect by default, and that destroys the very thing you came for.

If the debug port is locked, as it should be on a production unit, accept that volatile state on that unit is out of reach and say so in the record. Do not weaken the lock on a fleet to make forensics easier. Design an authenticated diagnostic export instead.`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Pull the plug, or keep it running?',
      md: `Step 3 raises a question you have to answer on the spot. There are three options.

**Power off immediately:** this stops whatever the device is doing and freezes the flash contents. You lose RAM, live connections and anything unflushed. Some malicious changes exist only in RAM and disappear completely, which removes the threat on this unit along with the evidence of it.

**Keep it powered but isolated:** unplug or re-route the network first, so the device can no longer reach anything or be reached, then capture the volatile state. This preserves the most. But the device continues to control its outputs under unknown code, so it's only acceptable when the process is safe or has been switched to manual or a backup.

**Keep it in service while monitoring:** this is occasionally justified when the device is essential and a replacement is hours away. The risk is explicit, and someone with authority over the plant accepts it in writing.

Safety of the controlled process outranks evidence. After that, prefer *isolate, then capture, then power off*. Whichever you choose, the choice and the time go in the record.`,
    },
    {
      t: 'figure',
      caption:
        'One order for preserving evidence on a device whose debug access allows a RAM capture without a reset; where it does not, step 4 is skipped and the record says so. The safety of the controlled process comes first throughout.',
      svg: `<svg viewBox="0 0 700 270" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs>
    <marker id="def-e-l3-order-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
      <path d="M0,0 L10,5 L0,10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="20" y="30" width="200" height="64" rx="4" fill="var(--warn-soft)" stroke="currentColor"/>
  <text x="120" y="56" text-anchor="middle">1. make the</text>
  <text x="120" y="78" text-anchor="middle">process safe</text>
  <rect x="250" y="30" width="200" height="64" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="350" y="56" text-anchor="middle">2. photograph,</text>
  <text x="350" y="78" text-anchor="middle">record the scene</text>
  <rect x="480" y="30" width="200" height="64" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="580" y="56" text-anchor="middle">3. isolate from</text>
  <text x="580" y="78" text-anchor="middle">the network</text>
  <rect x="20" y="150" width="200" height="64" rx="4" fill="var(--surface)" stroke="currentColor" stroke-dasharray="5 3"/>
  <text x="120" y="176" text-anchor="middle">4. capture RAM</text>
  <text x="120" y="198" text-anchor="middle">without a reset</text>
  <rect x="250" y="150" width="200" height="64" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="350" y="176" text-anchor="middle">5. power off</text>
  <text x="350" y="198" text-anchor="middle">flash stops changing</text>
  <rect x="480" y="150" width="200" height="64" rx="4" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="580" y="176" text-anchor="middle">6. image twice,</text>
  <text x="580" y="198" text-anchor="middle">read-only; hash it</text>
  <line x1="220" y1="62" x2="248" y2="62" stroke="currentColor" marker-end="url(#def-e-l3-order-arrow)"/>
  <line x1="450" y1="62" x2="478" y2="62" stroke="currentColor" marker-end="url(#def-e-l3-order-arrow)"/>
  <path d="M580,94 L580,122 L120,122 L120,148" fill="none" stroke="currentColor" marker-end="url(#def-e-l3-order-arrow)"/>
  <line x1="220" y1="182" x2="248" y2="182" stroke="currentColor" marker-end="url(#def-e-l3-order-arrow)"/>
  <line x1="450" y1="182" x2="478" y2="182" stroke="currentColor" marker-end="url(#def-e-l3-order-arrow)"/>
  <text x="20" y="250">Throughout: request off-device records early, and write every action and its time.</text>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'The alert arrives five days after the first suspicious event. The site firewall keeps connection records for 7 days, the fleet server keeps telemetry for a year, and the device log ring holds about three weeks at its normal rate. What do you request first?',
          kind: 'concept',
          choices: [
            {
              t: "The device's own log, since it holds the most detail",
              why: `It does hold detail, and imaging will preserve it. Reading it now means touching the suspect device, and at its normal rate it isn't about to be overwritten.`,
            },
            {
              t: "The site firewall's records, which expire in two days",
              ok: true,
              why: `They are off the device, outside the attacker's control, and the shortest-lived source here. Asking for them disturbs nothing, and in two days they are gone.`,
            },
            {
              t: "The fleet server's telemetry, which covers the longest period",
              why: `It matters, but a year of retention means it will still be there next week. Order requests by how soon each source disappears.`,
            },
            {
              t: 'Nothing yet, until the device itself has been imaged',
              why: `Requesting records held elsewhere doesn't touch the device, so there's no conflict with imaging. Waiting only lets the short-lived sources expire.`,
            },
          ],
        },
      ],
    },
    `### 4. Image the non-volatile storage, read-only

A [[Forensic image]] is a complete bit-for-bit copy of a storage device, taken by a method that doesn't write to it. For your own device, these are the rules:

- **Read from outside the firmware.** If you ask the suspect firmware to report its own flash contents, it can answer with whatever it likes. Read an external flash chip with a programmer while the MCU is held in reset or unpowered. Or read internal flash through the debug port if your production configuration permits it, as described in the lesson on identifying a chip and reading its firmware back.
- **Read everything**, not only the application. That means bootloader, metadata, configuration, log, data and unused space, plus option bytes, lifecycle state and any readable one-time-programmable fields.
- **Read twice and compare.** In-circuit reads can be marginal, because other parts on the board load the bus. Two reads with identical hashes are evidence that the read is stable.
- **Hash immediately** with SHA-256 and write the value in the evidence record. From then on, anyone can show that the file being analysed is the file that was read.
- **Work on copies.** Keep the original image file read-only and analyse a duplicate.
- **Know what can't be read.** If readout protection is enabled, many MCUs allow it to be lifted only by a mass erase. That would destroy the evidence, so do not do it. Record that the internal flash could not be imaged, and why. Keys in a secure element or protected key storage aren't readable by design, so their absence from the image is correct.

### 5. Keep a chain of custody record

A [[Chain of custody]] record is a running note of what the item is, who has held it, when, and what was done to it. It's what lets you defend a conclusion six months later, to a customer, an insurer or a court. It's also what lets a colleague continue your work.`,
    {
      t: 'ascii',
      text: CUSTODY,
      caption: `A minimal evidence record. Keep one per item, and fill it in as you go. Don't write it from memory afterwards.`,
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Investigating on the live device',
      md: `The natural instinct is to log in to the suspect device's console and look around: list the configuration, dump the log to the terminal, run the self-test, reboot it "to see if it comes back".

Each of those commands changes state. It appends log records (possibly pushing old ones out of the ring) and alters timestamps and counters. A reboot erases RAM, and it may trigger an attacker's clean-up or a pending update.

You're also trusting answers given by the software you suspect. Record and image first, then ask your questions of the copy.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'Two in-circuit reads of the same external flash chip give different SHA-256 values. What is the right next step?',
          kind: 'circuit',
          choices: [
            {
              t: 'Keep the read whose regions best match the release manifest',
              why: `Choosing a read by the answer you expect builds that answer into the evidence. An unstable read can't support any conclusion, whichever copy looks better.`,
            },
            {
              t: 'Analyse both, and report their differences as attacker changes',
              why: `Two reads of one chip that nobody wrote to in between differ because of the reading. The differences describe the connection, not the device's history.`,
            },
            {
              t: 'Find why the read is unstable, and read until two reads match',
              ok: true,
              why: `Other parts on the board can load the bus during an in-circuit read. Check the connection and that the MCU is held in reset or unpowered, then repeat until two consecutive reads hash the same, and record the failed attempts too.`,
            },
            {
              t: 'Mass-erase the chip and re-read it so it starts from a known state',
              why: `Erasing destroys the evidence you are trying to copy. A known state is what the known-good release gives you; the device's state is the thing you need to capture.`,
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: 'Imaging an external flash chip and splitting it by region',
      problem: `You own a returned controller and are authorised to examine it. Its **4 MiB** external SPI flash has been read twice with a programmer while the MCU was held in reset, into \`read1.bin\` and \`read2.bin\`. The release manifest gives these regions:

| Region | Offset | Size |
|---|---|---|
| bootloader | 0x000000 | 64 KiB |
| application | 0x010000 | 960 KiB |
| configuration | 0x100000 | 64 KiB |
| log | 0x110000 | 64 KiB |
| unused | 0x120000 | to the end of the chip |

Check the reads, protect the original, and extract the regions for comparison, using the shell commands below (GNU coreutils on a Linux workstation).`,
      code: `sha256sum read1.bin read2.bin           # must match
stat -c %s read1.bin                    # expect 4194304
chmod a-w read1.bin                     # the original stays read-only
cp read1.bin work.bin                   # analyse a copy
dd if=work.bin of=boot.bin bs=4096 skip=0  count=16  status=none
dd if=work.bin of=app.bin  bs=4096 skip=16 count=240 status=none
sha256sum boot.bin app.bin              # compare with the manifest
dd if=work.bin bs=4096 skip=288 count=736 status=none | LC_ALL=C tr -d '\\377' | wc -c`,
      lang: 'sh',
      steps: [
        {
          ask: 'What must be true of the two reads before you analyse either?',
          md: `Their SHA-256 values must be identical, and the size must be the whole chip: 4 MiB = 4 × 1,048,576 = **4,194,304** bytes. Write the digest into the evidence record now. If the hashes differ, stop and find out why before going further.`,
        },
        {
          ask: 'Why the chmod and the copy?',
          md: `So that nothing you do afterwards can change the file whose digest is in the record. All analysis runs on \`work.bin\`, and anyone can later recompute the digest of \`read1.bin\` and get the recorded value.`,
        },
        {
          ask: 'How do the manifest offsets become dd arguments with 4 KiB blocks?',
          md: `Divide by 4,096. Bootloader: offset 0, 64 KiB ÷ 4 KiB = **16** blocks. Application: 0x010000 = 65,536 bytes = block **16**, and 960 KiB ÷ 4 KiB = **240** blocks. Configuration starts at 0x100000 = 1,048,576 bytes = block **256** (16 blocks), the log at 0x110000 = block **272** (16 blocks), and unused space at 0x120000 = block **288**.`,
        },
        {
          ask: 'How large is the unused region, and what should the last command print?',
          md: `The chip has 4,194,304 ÷ 4,096 = 1,024 blocks, so unused space is 1,024 − 288 = **736** blocks, or 3,014,656 bytes. Erased NOR reads as 0xFF, so deleting every 0xFF byte should leave nothing: the command should print **0**. Any other number means data where nobody normally looks.`,
        },
        {
          ask: 'What goes in the record once the digests are compared?',
          md: `For each region, its offset, size, digest and which release (if any) it matches, together with the tool and version used and the fact that the second read matched. Configuration and log are then read field by field from \`work.bin\`, never from the device.`,
        },
      ],
      takeaway: `Accept a read only when two reads hash the same and the size is the whole chip; convert manifest offsets to blocks (0x120000 ÷ 4,096 = 288); and do every step on a copy, so the recorded digest of the original stays true.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Reading flash without writing to it',
      md: `Most programmer software offers erase, program and verify next to read, and some tools erase or write on their own as part of a default sequence. A clip that powers the board through the flash chip's supply pin can also start the MCU, which may then append to its log or run an attacker's clean-up.

Practise the whole procedure first on a spare unit of the same model that you own. Find the chip's supply voltage from its datasheet or by measuring the spare, and check that the programmer's logic level matches it before you connect. Hold the MCU in reset or leave the board unpowered as the method requires, select the read operation only, and save the programmer's settings with the image so the record shows what was done.`,
    },
    `## Analysing the image against the known-good release

You now have an image you can trust to be a true copy. The core method for analysing it is comparison.

You hold a [[Known-good image]] and its **release manifest** from the build pipeline. The manifest lists, for each flash region, its offset, size and digest. Split the device image at the same offsets, hash each region, and sort the regions into three kinds.

### Immutable regions

These are the first-stage bootloader and the application slots. Each should match a published release digest exactly. There are three possible outcomes:

- *It matches the current release.* This region's stored code is unmodified.
- *It matches a different, older release from your archive.* That's a genuine image in the wrong place. Ask how it got there and what that release allowed.
- *It matches nothing.* The region is modified or foreign. Diff it against the nearest release to find which byte ranges differ, then examine them using the static-analysis methods from the firmware-image lesson in Hardware Debugging. Whether its signature still verifies is a critical fact for the root-of-trust decision below.

### Per-device regions written once

These hold the device certificate, calibration and wrapped keys. Each should match a digest recorded at provisioning, if you recorded one.

### Mutable regions

Configuration, logs, data and update metadata have no fixed digest. Hashing them tells you little, so you have to *read* them:

- **Configuration:** compare it field by field with the last known-good configuration. Look at server addresses, update source, trusted certificates, accounts, enabled interfaces and feature flags.
- **Update and boot metadata:** check the active slot, pending-update flags, and the rollback counter or minimum version.
- **Log:** decode it with the documented format, verify the sequence and the integrity chain, and compare its end with what the server received.
- **Unused space:** it should be in the erased state (all \`0xFF\` on NOR flash). Data there is either a remnant of earlier contents or something stored where nobody normally looks.`,
    {
      t: 'callout',
      kind: 'note',
      title: 'A matching hash is a statement about bytes, not about history',
      md: `"The key partition matches its provisioning hash" means nobody *changed* it. It says nothing about whether somebody *read* it.

In the same way, an application slot that matches the release proves the stored code is genuine. It doesn't prove that only that code ran. Keep "unmodified" and "uncompromised" apart in your notes.`,
    },
    {
      t: 'figure',
      caption:
        'How each kind of region in the image is examined: immutable regions are compared with release digests, per-device regions with provisioning digests, and mutable regions are read.',
      svg: `<svg viewBox="0 0 700 300" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs>
    <marker id="def-e-l3-region-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
      <path d="M0,0 L10,5 L0,10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="200" y="16" width="300" height="40" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="350" y="41" text-anchor="middle">split the image at manifest offsets</text>
  <line x1="300" y1="56" x2="125" y2="88" stroke="currentColor" marker-end="url(#def-e-l3-region-arrow)"/>
  <line x1="350" y1="56" x2="350" y2="88" stroke="currentColor" marker-end="url(#def-e-l3-region-arrow)"/>
  <line x1="400" y1="56" x2="575" y2="88" stroke="currentColor" marker-end="url(#def-e-l3-region-arrow)"/>
  <rect x="20" y="90" width="210" height="40" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="125" y="115" text-anchor="middle">immutable: boot, app</text>
  <rect x="245" y="90" width="210" height="40" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="350" y="115" text-anchor="middle">per-device, written once</text>
  <rect x="470" y="90" width="210" height="40" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="575" y="115" text-anchor="middle">mutable: config, log</text>
  <rect x="20" y="150" width="210" height="36" rx="4" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="125" y="173" text-anchor="middle">matches current release</text>
  <rect x="20" y="196" width="210" height="36" rx="4" fill="var(--warn-soft)" stroke="currentColor"/>
  <text x="125" y="219" text-anchor="middle">matches an older release</text>
  <rect x="20" y="242" width="210" height="36" rx="4" fill="var(--bad-soft)" stroke="currentColor"/>
  <text x="125" y="265" text-anchor="middle">matches nothing: diff it</text>
  <rect x="245" y="150" width="210" height="82" rx="4" fill="var(--sunk)" stroke="currentColor"/>
  <text x="350" y="176" text-anchor="middle">compare with the</text>
  <text x="350" y="198" text-anchor="middle">digest recorded</text>
  <text x="350" y="220" text-anchor="middle">at provisioning</text>
  <rect x="470" y="150" width="210" height="82" rx="4" fill="var(--sunk)" stroke="currentColor"/>
  <text x="575" y="176" text-anchor="middle">read field by field;</text>
  <text x="575" y="198" text-anchor="middle">verify the log chain;</text>
  <text x="575" y="220" text-anchor="middle">unused space all 0xFF</text>
</svg>`,
    },
    `### Building the timeline

A **timeline** merges every dated observation into one ordered list, with the source of each entry. The point is that a reader can see what is known, where it came from, and how confident you are in it.

You already know most of the sources from the logging lesson:

- the device log, ordered by sequence number, dated by boot counter and uptime, with wall-clock time only where the device had it;
- the server's copy of exported records and the **server's own receive times**, which anchor device uptime to real time;
- network records for the device's addresses;
- site records: access, maintenance, power events;
- your own actions since discovery.

Mark each entry as *observed* (a record says so), *derived* (computed from records, with the calculation shown) or *assumed*.

Gaps are findings too. A missing run of sequence numbers, a chain that fails to verify at a particular record, or a device log that ends before the server's copy does: each of these says something about what was done and by whom.

One more term belongs here. An [[Indicator of compromise]] is an observable that distinguishes affected units from healthy ones: an image digest, a configuration value, a destination address, a particular sequence of log events. Once you've extracted indicators from one device, you can search the rest of the fleet for them.

## Is the root of trust still trustworthy?

Recovery depends on having something you can rely on to verify what is installed next. The Secure boot lesson defined the [[Root of trust]] as the component whose correctness is assumed, not checked. After an incident you have to re-examine that assumption, and you do it with the evidence.

| What the evidence shows | What it means | Consequence for recovery |
|---|---|---|
| Immutable first stage (ROM, or locked bootloader matching its digest), key hashes and lifecycle settings unchanged; every image that ran was validly signed | The root of trust did its job. The attacker worked *within* the rules: a genuine older release, a configuration change, a stolen credential. | Restoring through verified boot is sound. Fix the policy that was abused. |
| A mutable bootloader or boot metadata differs from the release, or boot settings that should be locked are open | Nothing the device reports about itself can be relied on, including its own verification. | Restore from outside: an external programmer rewrites every stage. Confirm by reading back. Then find out why it was writable. |
| An image that is **not** one of your releases nevertheless carries a valid signature | A signing key, or the signing service, is compromised. This is no longer a device problem. | Fleet-wide key revocation and rotation, if the hardware supports more than one key or key revocation. If it does not, the affected hardware cannot be made trustworthy again by software. Investigate the build and signing infrastructure. |
| One-time-programmable values changed, or signs of hardware modification (added parts, cut traces, replaced chips) | The hardware itself is not what you shipped. | Retire the unit. Keep it as evidence. Do not return it to service. |

The rows of the table are also in order of rising cost. Evidence should be the only thing that moves you down it. The reverse applies as well: don't stop at the first row because it's the cheapest. Say which observations support it.

## Containment

**Containment** limits harm while the investigation continues. It works at two levels: the one device, and the fleet it belongs to.

### Containing the device

- Isolate it on the network, with its own VLAN or a physical disconnect. Put the controlled process in a safe or manual state first.
- Revoke its credentials on the server side: device certificate, API tokens, MQTT accounts. The fleet service then rejects it even if it's reconnected, and rejects any clone holding the same keys.
- Stop sending it secrets, commands and updates.

### Containing the fleet

- Search for the indicators in every other unit's telemetry and logs. One affected unit and 599 clean ones is a different incident from thirty affected units.
- Isolate or closely monitor the affected segment or site.
- **Block the abused firmware version** in the update service. If the product supports it, also raise the minimum accepted version so that devices themselves refuse it (anti-rollback, from the secure update lesson).
- **Rotate anything shared.** A service password common to all units, a group key or a shared API token must be assumed known to the attacker for every unit. This is the moment a fleet pays for shared secrets, and the key management lesson explains why per-device secrets limit the damage.
- Close or restrict the interface that was used, by configuration now and in firmware later.

While the facts are uncertain, prefer containment you can reverse. Record what was done and when. The timeline needs it, and so does whoever has to undo it later.

## Eradication and secure restoration

Restoring means returning to a state you can *show* is trusted. Work through it in this order:

1. **Choose the path from the root-of-trust decision.** If the boot chain is intact, a verified update or recovery mode is acceptable. If it's in doubt, write the full flash from an external programmer on a trusted workstation, including the bootloader.
2. **Take the image from the release archive, and verify it first.** Check the file's digest against the manifest, and check the manifest's signature. Do not use an image copied from another field device or found on a technician's laptop.
3. **Erase more than the application.** That includes configuration, update staging areas and any region that differed or can't be explained. Restore the configuration from the known-good baseline, never from the device.
4. **Re-provision secrets.** Generate new device keys and certificates, new network credentials and new per-device passwords. **Assume every secret that was on the device, or usable by it, is known to the attacker**, whether or not its storage was modified. Revoke the old ones so they're worthless.
5. **Apply the fix for the entry path** before reconnecting: the firmware release that closes the defect, the changed policy, the disabled interface. A restored device that still has the original weakness is waiting for the same incident.
6. **Verify.** Read back every immutable region and compare it with the manifest. Check boot and lifecycle settings. Let the device attest, if it can. Confirm that the log starts cleanly and exports.
7. **Return to service under closer watch** for a defined period, with alerts on the indicators.

Keep the original evidence image and the custody record. Restoration happens to the device, never to the evidence.

## Feeding the lesson back

An incident shows you where the product and the process failed under real conditions. Hold a review soon afterwards, without blame, and answer these questions:

- **Threat model:** which assumption failed? Add the adversary, the entry point and the asset that were missing, using the worksheet from the threat-modelling lesson.
- **Update pipeline:** if an old or unexpected image was accepted, what policy or check would have refused it? Add it, and add a test that offers such an image.
- **Detection:** which signal caught it, and how long after the first event? What would have caught it sooner? Turn the indicators into permanent rules.
- **Logging:** which question couldn't be answered because nothing recorded it? Add that event.
- **Preparation:** what did the team have to improvise? Were manifests missing, was there no imaging procedure, was nobody authorised to isolate a site?

Each answer becomes a tracked change with an owner. The security lifecycle lesson in Embedded Security describes where these changes land.

## Worked example: a smart-valve controller

Let's apply the whole method to one device. A valve controller (fictional) has been returned from a customer site after its telemetry showed an unexpected reset pattern. The examiner owns the device and is authorised to examine it.

Its flash has four regions. It's imaged twice with an external programmer, and both reads give the same SHA-256. The table shows the region digests, shortened to their first eight hexadecimal digits for readability (in a real record, write and compare all 64):

| Region | Manifest, release 1.8.2 | Device image | Note |
|---|---|---|---|
| bootloader | \`3fa1c20e\` | \`3fa1c20e\` | ROM verifies this stage |
| application | \`b07d4419\` | \`b07d4419\` | |
| configuration | mutable; baseline on server | differs from baseline in one field | \`service_console = enabled\` (baseline: disabled) |
| log | mutable | 212 records, chain verifies, last seq equals server's | |

The log's last records, in order, are \`AUTH_OK iface=service-port\`, \`CONFIG setting=service_console\`, then eleven \`BOOT reset=BROWNOUT\` records at intervals of a few seconds, then normal operation.

Here's how the reasoning goes, one step at a time:

- **The code and the log.** Both code regions match the release, the chain verifies and its end agrees with the server. Nothing suggests modified code or an edited log. That puts us in the first row of the root-of-trust table.
- **The console.** Someone authenticated on the physical service port and enabled the service console. That needs physical presence and a valid service credential.
- **The brown-outs.** Eleven brown-out resets seconds apart aren't how a failing supply usually behaves in a device that then runs normally for days. Together with an enabled console, the pattern is consistent with someone repeatedly disturbing the supply while trying something at the console. It's also consistent with a technician who had a bad bench supply. The site's access record decides between the two, and the report should say so instead of choosing.
- **Containment.** Revoke this unit's credentials. Check whether the service credential is shared across units and, if it is, rotate it fleet-wide. Search fleet logs for the same three-event pattern.
- **Restoration.** The boot chain is intact, so a verified re-flash is acceptable. Restore the configuration from baseline. Issue new device credentials, because a console session had access to whatever the console exposes.
- **Lesson.** Why can the service console be enabled in the field at all, and is the credential per-device?`,
    {
      t: 'check',
      questions: [
        {
          q: 'Indicators turn up on 30 of 600 controllers, spread over three sites. Which containment step limits the harm and keeps the other 570 working?',
          kind: 'security',
          choices: [
            {
              t: 'Push a setting to all 600 that turns off their network interfaces',
              why: `That takes every unit offline, including the clean ones, and it can't be undone remotely because the units can no longer be reached, not even with the fix.`,
            },
            {
              t: 'Re-flash all 600 through the update service, then investigate',
              why: `That destroys the evidence on the 30, relies on an update path not yet shown to be trustworthy, and leaves the entry path open.`,
            },
            {
              t: "Revoke the 30 units' credentials and block the abused version",
              ok: true,
              why: `Both act on the fleet service, so the clean units carry on as before, and both can be reversed or adjusted as the facts firm up. The 30 are then rejected even if they reconnect.`,
            },
            {
              t: 'Power off all three sites until the forensic report is complete',
              why: `These controllers run physical processes, so cutting power is a safety decision for the plant's owners, and an outage of unknown length. Containment here belongs on the network and in the fleet service.`,
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: 'Rotating a shared service password without stranding the fleet',
      problem: `The entry path in an incident was a service password shared by all **600** controllers of one type. Each unit must get its own new password, delivered through the authenticated configuration channel, and recorded in the credential store that technicians use. A unit whose new password is lost or wrong locks technicians out of it. Plan the rotation with a pilot of **1%** of the fleet and later waves of **10%**.`,
      steps: [
        {
          ask: 'What can you do today, before any password changes, to reduce exposure?',
          md: `Restrict or close the service interface by configuration, as far as the product allows, as the containment list says. That is reversible and makes the old password less useful while the rotation runs. Stage even this: try it on a bench unit, then a few units, before the rest.`,
        },
        {
          ask: 'What do you prove on a bench unit before touching the fleet?',
          md: `That the configuration push sets the new password, the unit reports the result, the credential store holds the right value, and a technician's login with it works through the normal path. Also prove the failure case: a unit whose push fails must keep working and be listed for a retry.`,
        },
        {
          ask: 'How large are the pilot and the waves?',
          md: `Pilot: 1% of 600 = **6** units, ideally at one site you can visit. Waves: 10% of 600 = **60** units. After the pilot, 600 − 6 = 594 remain, so 594 ÷ 60 = 9.9, which means **10** waves: nine of 60 and one of 54.`,
        },
        {
          ask: 'When does a unit count as done, and when does a wave stop?',
          md: `A unit is done when it reported success and its new password is in the store; a sample of units in each wave gets a real login test. Stop the wave if failures exceed a threshold you set in advance, fix the cause, and retry the failed units before the next wave.`,
        },
        {
          ask: 'What happens after the last wave?',
          md: `Search for any unit still accepting the shared password (a login attempt from a test tool against each unit, or its reported configuration). Only then is the shared password retired everywhere, and the interface restriction can be relaxed to its permanent setting.`,
        },
      ],
      takeaway: `Reduce exposure first with a reversible restriction, prove both success and failure on one bench unit, then rotate in a 6-unit pilot and ten waves of at most 60, with a defined stop rule. The plan replaces the shared secret everywhere without locking anyone out of a working unit.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Containment and restoration are changes to live systems',
      md: `Every containment and restoration step changes something in service. A fleet-wide setting or a revoked group credential can cut off clean units as well as affected ones, sometimes including their route to the fix. An external re-flash of every stage can leave a board that won't boot if the image is wrong or the write is interrupted.

Put the controlled process in a safe or manual state first. Apply containment to the affected units or segment before anything wider, write down how each step is undone, and confirm that units left in service still reach the server. For a re-flash, verify the image against the manifest, use a stable supply, practise on a spare unit of the same model, and keep the evidence image untouched.`,
    },
    {
      t: 'predict',
      q: 'An investigator images a returned device. The bootloader and both application slots match the release manifest exactly. The configuration differs: the update-server address points somewhere unfamiliar. The investigator concludes: "Code is unmodified, so the keys on the device are safe to keep." Is that sound?',
      choices: [
        {
          t: 'No: matching stored code does not show what ran earlier or what was read',
          ok: true,
          why: `The image shows the flash as it is now. A changed update source means the device may have fetched and run something else and then been restored. And any code or console session with access could have read the keys without altering them.`,
        },
        {
          t: 'Yes: if every code region matches, no attacker code can ever have executed',
          why: `Stored regions can be rewritten back to their original content, and code can run from RAM without touching flash. The match describes the present and tells you nothing about the past.`,
        },
        {
          t: 'Yes: keys can only be extracted by modifying the bootloader, which is intact',
          why: `Application code, a service console or a debug session may all be able to use or read key material, depending on where it's stored. None of them needs a bootloader change.`,
        },
        {
          t: 'No: a matching SHA-256 means little, because different images often share a digest',
          why: `Finding two different images with the same SHA-256 isn't feasible in practice. The comparison is reliable. It's the inference drawn from it that fails.`,
        },
      ],
      reveal: `The comparison answers "are these bytes the released bytes?" and nothing more. What decides the fate of a secret is whether it was exposed, and modification doesn't come into it. If something untrusted may have run with access to a key, replace the key.`,
    },
    {
      t: 'exercise',
      prompt: `A device's flash image is compared with the release manifest for version 5.0.3. Results:

- **boot1** (first stage, verified by ROM): matches 5.0.3.
- **boot2** (second stage, stored in ordinary flash and verified by boot1): matches no release in the archive. Its signature block is present, and checking it with the product's public key **succeeds**.
- **app**: matches 5.0.3.
- **config**: matches the baseline.

Which row of the root-of-trust table does this evidence put you in, and what is the scope of the response: this device, or the fleet? Answer with one word for the scope, then justify it.`,
      hints: [
        `boot2 isn't one of your releases. Who is able to produce an image that your public key accepts?`,
        `If your release process didn't produce it, what must the party that did produce it have had access to?`,
        `Does anything about that conclusion depend on which physical device you found it on?`,
      ],
      answer: {
        type: 'text',
        accept: ['fleet', 'whole fleet', 'all devices', 'every device', 'product'],
        nudge:
          'Think about what a valid signature on an image you never released implies about the signing key, and which devices trust that key.',
      },
      solution: `**Fleet.** This is the third row of the table: an image that isn't one of your releases carries a valid signature.

Start from the signature. Only the holder of the signing key can produce a signature the product key accepts. So there are two possibilities. Either the key (or access to the signing service) is in someone else's hands, or your own organisation signed and shipped something that never went through release, which is a pipeline failure of similar seriousness.

In both cases, every device that trusts that key will accept such images. Verified boot no longer distinguishes your code from theirs on any unit, and that's why the scope is the fleet.

The response, in outline:

- Treat it as a signing-infrastructure incident.
- Preserve this image as the primary evidence and extract its digest as an indicator.
- Search the fleet for that indicator.
- Establish from signing-service records whether and when this image was signed.
- Revoke the key and rotate to a new one, if the hardware provides key revocation or multiple key slots. If it doesn't, record that software alone cannot restore trust in the affected hardware.

Before any of that, double-check the finding itself. Confirm the read with a second image. Confirm the archive is complete, because an unarchived internal build would also "match no release". And repeat the signature check with the public key taken from the hardware's key hash, not from a file.`,
    },
    `## A harder problem: two hours with a docking station you can't fully read

Here's a planning problem with awkward constraints. A hospital reports that an infusion-pump docking station (fictional) "behaved oddly" and asks the manufacturer to fix it. These are the limits you're working within:

- The station can't be removed from the ward for more than two hours, and the hospital won't allow its network traffic to be captured.
- The station's MCU has readout protection enabled. Its external SPI flash holds configuration and the log but not the application.
- The log is a single 256-record ring with a plain CRC per record and no export.
- The last firmware update was performed by a hospital technician from a USB stick, and nobody is sure which file was used.

Write the plan. It should state:

- what you would record and collect in the two hours, and in what order;
- what you can and can't image, and what the unreadable internal flash means for your conclusions;
- how you would decide about the root of trust with the evidence available;
- what containment is possible without network captures;
- how you would restore the unit, and with which secrets;
- which four changes to the product and to your preparation this incident justifies, even if it turns out to be a false alarm.`,
    {
      t: 'refs',
      items: [
        {
          title: 'NIST SP 800-61: Computer Security Incident Handling Guide',
          url: 'https://csrc.nist.gov/publications/sp800',
          note: 'The incident-handling life cycle; check which revision is current.',
        },
        {
          title: 'NIST SP 800-86: Guide to Integrating Forensic Techniques into Incident Response',
          url: 'https://csrc.nist.gov/publications/sp800',
          note: 'Collection, examination, analysis and reporting; order of collection.',
        },
        {
          title:
            'ISO/IEC 27037: Guidelines for identification, collection, acquisition and preservation of digital evidence',
          url: 'https://www.iso.org/',
          note: 'Evidence handling and chain of custody.',
        },
        {
          title: 'NIST SP 800-193: Platform Firmware Resiliency Guidelines',
          url: 'https://csrc.nist.gov/publications/sp800',
          note: 'Recovery of firmware to a state of integrity, anchored in a root of trust.',
        },
        {
          title: 'NIST SP 800-82: Guide to Operational Technology (OT) Security',
          url: 'https://csrc.nist.gov/publications/sp800',
          note: 'Incident response where the device controls a physical process.',
        },
        {
          title: 'MITRE ATT&CK for ICS',
          url: 'https://attack.mitre.org/',
          note: 'A vocabulary for describing what an adversary did, useful in timelines and reports.',
        },
        {
          title: 'CISA: incident response resources and playbooks',
          url: 'https://www.cisa.gov/',
          note: 'Public guidance on incident and vulnerability response.',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A technician offers to re-flash a suspect device immediately with the current release. Which consequence is the strongest reason to say "not yet"?',
      kind: 'concept',
      choices: [
        {
          t: 'It destroys the evidence of what was changed and how',
          ok: true,
          why: `The altered regions, the configuration and the log are what reveal the entry path and the scope. Overwrite them and you're left with a working device, an unknown cause and an unprotected fleet.`,
        },
        {
          t: 'It will fail, because a compromised device always refuses new firmware',
          why: `Nothing guarantees a refusal, and many altered devices update normally. The concern is what gets lost and what stays unfixed when the re-flash succeeds.`,
        },
        {
          t: 'It voids the warranty, because field re-flashing is not a supported operation',
          why: `Field updates are a normal, supported operation for most products, and they have no bearing on the investigation.`,
        },
        {
          t: 'It takes longer than imaging, so it delays the return to service',
          why: `Re-flashing is usually the faster of the two. Its speed is what makes it tempting, so speed can't be the objection.`,
        },
      ],
    },
    {
      q: 'You are about to capture RAM from your own running device through its debug port. Which tool behaviour must you check first?',
      kind: 'arch',
      choices: [
        {
          t: 'Whether the probe resets the target when it connects',
          ok: true,
          why: `Many debug tools connect under reset by default. A reset clears the volatile state you came to capture, and it may change the reset-cause register as well.`,
        },
        {
          t: 'Whether the probe supports the highest SWD clock rate, because slow reads corrupt RAM',
          why: `A slower clock makes the dump take longer, but it reads the same values. Speed is only a convenience here.`,
        },
        {
          t: 'Whether the probe can also erase flash, because RAM cannot be read while flash is intact',
          why: `Reading RAM doesn't depend on what's in flash, and erasing flash would destroy the main evidence.`,
        },
        {
          t: 'Whether the probe powers the target, because the target must be power-cycled before a dump',
          why: `A power cycle clears RAM entirely. You have to take the dump from the state the device is already in.`,
        },
      ],
    },
    {
      q: "Why is a flash image read by asking the device's running firmware to send its own contents weaker evidence than one read with an external programmer while the MCU is held in reset?",
      kind: 'security',
      choices: [
        {
          t: 'The firmware under suspicion decides what bytes it reports',
          ok: true,
          why: `Code that has been altered can return the original contents for the regions it changed. If you read the chip directly while that code isn't running, it's no longer in the path.`,
        },
        {
          t: 'Firmware reads are always slower, and slow reads produce more bit errors',
          why: `Speed doesn't determine correctness, and you can repeat either method and compare the results to check that the read is stable.`,
        },
        {
          t: 'Firmware can only read the application region, never the bootloader or data',
          why: `What firmware can read depends on the product, and many can read all of their own flash. The issue is whether you can believe the answer.`,
        },
        {
          t: 'An external programmer adds a cryptographic signature to the image it reads',
          why: `Programmers produce raw bytes and sign nothing. The file's integrity afterwards comes from the hash you compute and record.`,
        },
      ],
    },
    {
      q: 'An investigator records the SHA-256 of a flash image in the evidence record immediately after reading it. What does that achieve?',
      kind: 'concept',
      choices: [
        {
          t: 'Anyone can later show the analysed file is the one that was read',
          ok: true,
          why: `Anyone can recompute the digest and compare it with the recorded one. A match demonstrates that the image hasn't changed since acquisition, and that's what makes later findings defensible.`,
        },
        {
          t: 'It proves the device was not compromised, because the hash would otherwise fail',
          why: `Every image has a digest, whatever it contains. The digest says nothing about compromise until you compare it with a reference.`,
        },
        {
          t: 'It encrypts the image so that only the investigator can open the file',
          why: `A hash is a one-way summary of the file. The file itself is as readable as it was before.`,
        },
        {
          t: 'It repairs read errors, because SHA-256 includes error correction',
          why: `A hash detects that something differs, but it can't say what differs or restore it. Unstable reads are dealt with by reading twice and comparing.`,
        },
      ],
    },
    {
      q: 'Region comparison of a device image gives: bootloader matches the current release; application slot matches release 2.0.1 from the archive, while the fleet is on 2.6.0; configuration matches baseline. What should the investigator ask next?',
      kind: 'security',
      choices: [
        {
          t: 'How 2.0.1 was installed, and what that release permitted',
          ok: true,
          why: `A genuine older image sitting where the current one should be is a rollback. The update records and the known weaknesses of 2.0.1 explain why someone wanted it there.`,
        },
        {
          t: 'Nothing: 2.0.1 is a genuine signed release, so the device is in a trusted state',
          why: `Genuine and acceptable are different properties. An old release may contain the very defect an attacker needs.`,
        },
        {
          t: 'Whether the manifest for 2.6.0 is wrong, because archive hashes drift over time',
          why: `Digests of fixed files don't change with age. A match with one specific older release is precise information, and you shouldn't dismiss it as noise.`,
        },
        {
          t: 'Whether the signing key has leaked, because only a leaked key lets an old image boot',
          why: `Old releases were signed legitimately when they were made. A device will accept one without anyone needing a key. All it takes is a version floor that's absent or not enforced.`,
        },
      ],
    },
    {
      q: "After an incident, a device's key partition matches the digest recorded at provisioning. The log shows that an older release with a memory-dump service command ran for three hours. What should happen to the device's keys?",
      kind: 'security',
      choices: [
        {
          t: 'Revoke them and provision new ones',
          ok: true,
          why: `An unchanged partition shows the keys weren't modified. But software that could dump memory ran with access to them, so you have to treat them as disclosed.`,
        },
        {
          t: 'Keep them, because the matching digest proves they were not touched',
          why: `Reading leaves no mark on the stored bytes. A digest can only tell you about writes.`,
        },
        {
          t: 'Keep them but lengthen them, because longer keys compensate for possible exposure',
          why: `A disclosed key is useless at any length. And you can't change a key's length without issuing a new key anyway.`,
        },
        {
          t: 'Re-encrypt the same keys under a new wrapping key',
          why: `If the plaintext keys were exposed while they were in use, wrapping the same values differently leaves the attacker's copy fully valid.`,
        },
      ],
    },
    {
      q: 'The entry point in an incident was a service password that is identical on all 2,000 units. One unit is confirmed compromised. Which containment step addresses the other 1,999?',
      kind: 'concept',
      choices: [
        {
          t: 'Rotate the shared password across the fleet and search for the indicators',
          ok: true,
          why: `A secret shared by every unit is exposed for every unit. Until it's changed, each remaining device is open to the same entry, and some may already have been used.`,
        },
        {
          t: 'Isolate the compromised unit; the others are unaffected because they have not alerted',
          why: `A unit that hasn't alerted isn't shown to be clean by that, and the credential that opened one unit opens the rest.`,
        },
        {
          t: 'Re-flash the compromised unit, because removing the altered image removes the threat',
          why: `That treats one symptom on one device. The way in is still available on every other unit.`,
        },
        {
          t: 'Wait for the full forensic report before changing anything, to avoid disturbing evidence',
          why: `The evidence on the imaged unit is already preserved. Leaving a credential you know is exposed in service across the fleet extends the incident.`,
        },
      ],
    },
    {
      q: 'A device is to be restored. Evidence shows its second-stage bootloader, which lives in ordinary flash, differs from every release and does not carry a valid signature, yet the device booted. Which restoration path is appropriate?',
      kind: 'arch',
      choices: [
        {
          t: 'Rewrite all flash from an external programmer, verify by read-back, then find why it booted',
          ok: true,
          why: `A stage that should have been rejected ran, so you can't rely on the device's own verification and update mechanisms. Restoring from outside and reading back avoids depending on them. You also have to find out why verification was bypassed.`,
        },
        {
          t: 'Send the current release through the normal over-the-air update, because updates are signed',
          why: `The update would be received, checked and installed by the same components whose behaviour is in question.`,
        },
        {
          t: 'Reboot the device several times, because verified boot will eventually reject the bad stage',
          why: `Verification is deterministic. If a stage was accepted once, it will be accepted again under the same conditions.`,
        },
        {
          t: 'Restore only the configuration, because the bootloader cannot affect the application',
          why: `The second stage chooses and verifies the application, so whoever controls it controls what runs next.`,
        },
      ],
    },
  ],
} satisfies Lesson;
