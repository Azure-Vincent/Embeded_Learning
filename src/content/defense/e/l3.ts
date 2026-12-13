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
  minutes: 60,
  summary:
    `What to do once you suspect a device has been compromised. We adapt the incident-response cycle to embedded products: preserving evidence before you change anything, comparing a device image with the known-good release, deciding whether the root of trust can still be relied on, containing at device and fleet level, and restoring through a path you can trust.`,
  skills: ['def-e-evidence', 'def-e-image-compare', 'def-e-rot-decision', 'def-e-contain-restore'],
  blocks: [
    `## What incident response is and why the order of actions matters

Incident response is the set of actions taken once a device is suspected of being compromised: preserving evidence, containing the harm, removing the cause, restoring trusted operation and feeding the findings back into the product. It applies to any fielded product whose monitoring can raise an alert. The actions conflict with each other, because the fastest way to get a device working again destroys the information needed to find out what happened, and a thorough investigation can leave a compromised device in service for too long. Incident response is the discipline of doing these things **in an order that loses neither the evidence nor the plant**.

For example, monitoring flags a pump-station controller, one of about 600 of the same type. It reports an older firmware version than the day before and has started contacting an address that is not on its allowlist. Re-flashing it at once with the current release would have it working again in about ten minutes, with these consequences:

- It overwrites the application region, which is the evidence of *what* was installed.
- It may reset the configuration and clear the log, which is the evidence of *how* and *when*.
- It leaves untouched whatever let the attacker in. If that was a shared service password or an update path that accepts old releases, the device can be changed again the same day, and so can the 600 others like it.
- It restores through the device's own update mechanism, which has not yet been shown to be trustworthy.
- It leaves the device's old keys in use, although something with unknown capabilities has been running beside them.

The result is a working device and no answers. The opposite error is as real: the station pumps drinking water, and leaving a compromised controller connected for two days while a forensic report is written is not acceptable either.`,
    {
      t: 'callout',
      kind: 'security',
      md:
        OWN +
        ` In an organisation, "authorised" means in writing, from whoever owns the device, before you open it. If an incident may lead to legal action, involve the people responsible for that before anyone touches the evidence; the practices below help, but they are an engineering introduction and not legal advice.`,
    },
    `## The cycle

Incident handling is usually taught as a cycle of six phases. NIST SP 800-61, the *Computer Security Incident Handling Guide*, groups the same activities slightly differently; the content is what matters. Adapted to embedded products:

| Phase | General meaning | What is specific to embedded devices |
|---|---|---|
| **Prepare** | Be ready before anything happens. | Keep every release image, its manifest of region hashes, map and ELF files and signing records. Record per-device data at provisioning (serial, key identifiers, configuration baseline). Make sure logs exist and are exported. Decide in advance how a device is imaged, who may authorise it, and how a device is restored when its own update path cannot be trusted. |
| **Identify** | Decide whether this is an incident, and its scope. | Signals from the previous lesson. Which units, which versions, which sites? Is it one device or a property of the product? |
| **Contain** | Stop it spreading and stop further harm. | The device often controls something physical and cannot simply be switched off. Isolation is done on the network and in the fleet service more often than on the device. |
| **Eradicate** | Remove the cause, not only the symptom. | Remove the altered code and configuration *and* close the path used: a credential, an interface, an update policy, a firmware defect. |
| **Recover** | Return to trusted operation and confirm it. | Re-flash through a trusted path, re-provision secrets, verify by read-back and attestation, watch closely afterwards. |
| **Learn** | Change the product and the process. | Feed findings into the threat model, the update pipeline, the event list and the detection rules. |

The phases overlap. Containment usually starts before identification is complete, and evidence is preserved throughout. Preparation is listed first because nearly everything below depends on things that must exist *before* the incident: you cannot compare an image with a known-good release you did not keep.

## Preserve evidence before changing anything

The working rule is: **observe and record first, change as little as possible, and write down every change you do make.** Each action either preserves information or destroys some. In rough order:

**1. Record the scene.** Photograph the device in place: all sides, labels, serial number, connectors, cables, indicator states, any seals and whether they are intact. Note the time from a reliable clock and the time the device believes it is, if it shows one. Note what it is connected to. This costs minutes and cannot be done later.

**2. Collect what exists off the device.** Fleet-server telemetry and exported logs, firewall and gateway records for the device's addresses, update-server records, site access records. These are often the best evidence, they are not under the attacker's control, and collecting them does not disturb the device. Some are retained for only days, so ask for them immediately.

**3. Capture volatile data where possible.** RAM contents, the reset-cause register, live network connections and anything not yet written to flash vanish at power-off or reset. Whether they can be captured depends on the product. If your own production device permits an authenticated debug connection, attaching *without* resetting and saving a RAM dump follows the method in the post-mortem lesson in Hardware Debugging; check your probe's documentation, because many tools reset the target on connect by default, which destroys exactly what you came for. If the debug port is locked, as it should be on a production unit, accept that volatile state on that unit is out of reach and say so in the record. Do not weaken the lock on a fleet to make forensics easier; design an authenticated diagnostic export instead.`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Pull the plug, or keep it running?',
      md: `**Power off immediately:** stops whatever the device is doing and freezes flash contents. Loses RAM, live connections and anything unflushed. Some malicious changes exist only in RAM and disappear completely, which removes the threat on this unit along with the evidence of it.

**Keep it powered but isolated:** unplug or re-route the network first, so the device can no longer reach or be reached, then capture volatile state. Preserves the most. The device continues to control its outputs under unknown code, so this is only acceptable when the process is safe or has been switched to manual or a backup.

**Keep it in service while monitoring:** occasionally justified when the device is essential and a replacement is hours away. The risk is explicit and someone with authority over the plant accepts it in writing.

Safety of the controlled process outranks evidence. After that, prefer *isolate, then capture, then power off*. Whichever is chosen, the choice and the time go in the record.`,
    },
    `**4. Image the non-volatile storage, read-only.** A [[Forensic image]] is a complete bit-for-bit copy of a storage device, taken by a method that does not write to it. For your own device:

- **Read from outside the firmware.** If the suspect firmware is asked to report its own flash contents, it can answer with whatever it likes. Read an external flash chip with a programmer while the MCU is held in reset or unpowered, or read internal flash through the debug port if your production configuration permits it, as described in the lesson on identifying a chip and reading its firmware back.
- **Read everything**, not only the application: bootloader, metadata, configuration, log, data and unused space, plus option bytes, lifecycle state and any readable one-time-programmable fields.
- **Read twice and compare.** In-circuit reads can be marginal, because other parts on the board load the bus. Two reads with identical hashes are evidence that the read is stable.
- **Hash immediately** with SHA-256 and write the value in the evidence record. From then on, anyone can show that the file being analysed is the file that was read.
- **Work on copies.** Keep the original image file read-only and analyse a duplicate.
- **Know what cannot be read.** If readout protection is enabled, many MCUs allow it to be lifted only by a mass erase. That would destroy the evidence, so do not do it; record that the internal flash could not be imaged and why. Keys in a secure element or protected key storage are not readable by design. Their absence from the image is correct.

**5. Keep a [[Chain of custody]] record.** This is a running note of what the item is, who has held it, when, and what was done to it. It is what lets a conclusion be defended six months later, to a customer, an insurer or a court, and it is what lets a colleague continue your work.`,
    {
      t: 'ascii',
      text: CUSTODY,
      caption: 'A minimal evidence record. One per item. Fill it in as you go, not from memory afterwards.',
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Investigating on the live device',
      md: `The natural instinct is to log in to the suspect device's console and look around: list the configuration, dump the log to the terminal, run the self-test, reboot it "to see if it comes back". Each command changes state: it appends log records (possibly pushing old ones out of the ring), alters timestamps and counters, and a reboot erases RAM and may trigger an attacker's clean-up or a pending update. You are also trusting answers given by the software you suspect. Record and image first; ask questions of the copy.`,
    },
    `## Analysing the image against the known-good release

The core method is comparison. You hold a [[Known-good image]] and its **release manifest** from the build pipeline: for each flash region, its offset, size and digest. Split the device image at the same offsets, hash each region, and sort the regions into three kinds.

**Immutable regions** (first-stage bootloader, application slots) should match a published release digest exactly.

- *Matches the current release:* this region's stored code is unmodified.
- *Matches a different, older release from your archive:* a genuine image, in the wrong place. Ask how it got there and what that release allowed.
- *Matches nothing:* modified or foreign. Diff it against the nearest release to find which byte ranges differ, then examine them using the static-analysis methods from the firmware-image lesson in Hardware Debugging. Whether its signature still verifies is a critical fact for the root-of-trust decision below.

**Per-device regions written once** (device certificate, calibration, wrapped keys) should match a digest recorded at provisioning, if you recorded one.

**Mutable regions** (configuration, logs, data, update metadata) have no fixed digest and must be *read*, not just hashed:

- **Configuration:** compare field by field with the last known-good configuration: server addresses, update source, trusted certificates, accounts, enabled interfaces, feature flags.
- **Update and boot metadata:** active slot, pending-update flags, rollback counter or minimum version.
- **Log:** decode it with the documented format; verify the sequence and the integrity chain; compare its end with what the server received.
- **Unused space:** should be in the erased state (all \`0xFF\` on NOR flash). Data there is either a remnant of earlier contents or something stored where nobody normally looks.`,
    {
      t: 'callout',
      kind: 'note',
      title: 'A matching hash is a statement about bytes, not about history',
      md: `"The key partition matches its provisioning hash" means nobody *changed* it. It says nothing about whether somebody *read* it. Likewise an application slot that matches the release proves the stored code is genuine, not that only that code ran. Keep "unmodified" and "uncompromised" apart in your notes.`,
    },
    `### Building the timeline

A timeline merges every dated observation into one ordered list, with the source of each entry, so that a reader can see what is known, from where, and with what confidence. Sources, from the logging lesson:

- the device log, ordered by sequence number, dated by boot counter and uptime, with wall-clock time only where the device had it;
- the server's copy of exported records and the **server's own receive times**, which anchor device uptime to real time;
- network records for the device's addresses;
- site records: access, maintenance, power events;
- your own actions since discovery.

Mark each entry as *observed* (a record says so), *derived* (computed from records, with the calculation) or *assumed*. Gaps are findings. A missing run of sequence numbers, a chain that fails to verify at a particular record, or a device log that ends before the server's copy does each say something about what was done and by whom.

An [[Indicator of compromise]] is an observable that distinguishes affected units from healthy ones: an image digest, a configuration value, a destination address, a particular sequence of log events. Extracting indicators from one device is what makes it possible to search the rest of the fleet.

## Is the root of trust still trustworthy?

Recovery depends on having something that can be relied upon to verify what is installed next. The Secure boot lesson defined the [[Root of trust]] as the component whose correctness is assumed, not checked. After an incident that assumption has to be re-examined, using the evidence.

| What the evidence shows | What it means | Consequence for recovery |
|---|---|---|
| Immutable first stage (ROM, or locked bootloader matching its digest), key hashes and lifecycle settings unchanged; every image that ran was validly signed | The root of trust did its job. The attacker worked *within* the rules: a genuine older release, a configuration change, a stolen credential. | Restoring through verified boot is sound. Fix the policy that was abused. |
| A mutable bootloader or boot metadata differs from the release, or boot settings that should be locked are open | Nothing the device reports about itself can be relied on, including its own verification. | Restore from outside: an external programmer rewrites every stage. Confirm by reading back. Then find out why it was writable. |
| An image that is **not** one of your releases nevertheless carries a valid signature | A signing key, or the signing service, is compromised. This is no longer a device problem. | Fleet-wide key revocation and rotation, if the hardware supports more than one key or key revocation. If it does not, the affected hardware cannot be made trustworthy again by software. Investigate the build and signing infrastructure. |
| One-time-programmable values changed, or signs of hardware modification (added parts, cut traces, replaced chips) | The hardware itself is not what you shipped. | Retire the unit. Keep it as evidence. Do not return it to service. |

The table's order is also the order of rising cost, and evidence should be the only thing that moves you down it. Equally, do not stop at the first row merely because it is the cheapest: say which observations support it.

## Containment

Containment limits harm while the investigation continues. It works at two levels.

**The device.**

- Isolate it on the network: its own VLAN or a physical disconnect, with the controlled process placed in a safe or manual state first.
- Revoke its credentials on the server side: device certificate, API tokens, MQTT accounts. The fleet service then rejects it even if it is reconnected, and rejects any clone holding the same keys.
- Stop sending it secrets, commands and updates.

**The fleet.**

- Search for the indicators in every other unit's telemetry and logs. One affected unit and 599 clean ones is a different incident from thirty affected units.
- Isolate or closely monitor the affected segment or site.
- **Block the abused firmware version** in the update service and, if the product supports it, raise the minimum accepted version so that devices themselves refuse it (anti-rollback, from the secure update lesson).
- **Rotate anything shared.** A service password common to all units, a group key or a shared API token must be assumed known to the attacker for every unit. This is the moment a fleet pays for shared secrets, and the key management lesson explains why per-device secrets limit the damage.
- Close or restrict the interface that was used, by configuration now and in firmware later.

Prefer reversible containment while facts are uncertain, and record what was done and when, both for the timeline and so that it can be undone.

## Eradication and secure restoration

Restoring means returning to a state you can *show* is trusted. The sequence:

1. **Choose the path from the root-of-trust decision.** If the boot chain is intact, a verified update or recovery mode is acceptable. If it is in doubt, write the full flash from an external programmer on a trusted workstation, including the bootloader.
2. **Take the image from the release archive, and verify it first.** Check the file's digest against the manifest and the manifest's signature. Do not use an image copied from another field device or found on a technician's laptop.
3. **Erase more than the application.** Configuration, update staging areas and any region that differed or cannot be explained. Restore configuration from the known-good baseline, not from the device.
4. **Re-provision secrets.** Generate new device keys and certificates, new network credentials, new per-device passwords. **Assume every secret that was on the device, or usable by it, is known to the attacker**, whether or not its storage was modified. Revoke the old ones so they are worthless.
5. **Apply the fix for the entry path** before reconnecting: the firmware release that closes the defect, the changed policy, the disabled interface. A restored device with the original weakness is a device waiting for the same incident.
6. **Verify.** Read back and compare every immutable region with the manifest. Check boot and lifecycle settings. Let the device attest, if it can. Confirm that the log starts cleanly and exports.
7. **Return to service under closer watch** for a defined period, with alerts on the indicators.

Keep the original evidence image and the custody record. Restoration happens to the device, never to the evidence.

## Feeding the lesson back

An incident shows where the product and the process failed under real conditions. In a review held soon after, and without blame, answer:

- **Threat model:** which assumption failed? Add the adversary, the entry point and the asset that were missing, using the worksheet from the threat-modelling lesson.
- **Update pipeline:** if an old or unexpected image was accepted, what policy or check would have refused it? Add it, and add a test that offers such an image.
- **Detection:** which signal caught it, and how long after the first event? What would have caught it sooner? Turn the indicators into permanent rules.
- **Logging:** which question could not be answered because nothing recorded it? Add that event.
- **Preparation:** what did the team have to improvise? Missing manifests, no imaging procedure, nobody authorised to isolate a site?

Each answer becomes a tracked change with an owner. The security lifecycle lesson in Embedded Security describes where these changes land.

## Worked example: a smart-valve controller

Given: a valve controller (fictional) returned from a customer site after its telemetry showed an unexpected reset pattern. The examiner owns the device and is authorised to examine it. Its flash has four regions. It is imaged twice with an external programmer, and both reads give the same SHA-256. Region digests, shortened here to their first eight hexadecimal digits for readability (in a real record, write and compare all 64):

| Region | Manifest, release 1.8.2 | Device image | Note |
|---|---|---|---|
| bootloader | \`3fa1c20e\` | \`3fa1c20e\` | ROM verifies this stage |
| application | \`b07d4419\` | \`b07d4419\` | |
| configuration | mutable; baseline on server | differs from baseline in one field | \`service_console = enabled\` (baseline: disabled) |
| log | mutable | 212 records, chain verifies, last seq equals server's | |

The log's last records, in order: \`AUTH_OK iface=service-port\`, \`CONFIG setting=service_console\`, then eleven \`BOOT reset=BROWNOUT\` records at intervals of a few seconds, then normal operation.

Reasoning:

- Both code regions match the release, the chain verifies and its end agrees with the server. Nothing suggests modified code or an edited log. This is the first row of the root-of-trust table.
- Someone authenticated on the physical service port and enabled the service console. That needs physical presence and a valid service credential.
- Eleven brown-out resets seconds apart are not how a failing supply usually behaves in a device that then runs normally for days. Together with an enabled console it is consistent with someone repeatedly disturbing the supply while trying something at the console. It is also consistent with a technician with a bad bench supply. The site's access record decides between them, and the report should say so instead of choosing.
- Containment: revoke this unit's credentials; check whether the service credential is shared across units and, if it is, rotate it fleet-wide; search fleet logs for the same three-event pattern.
- Restoration: boot chain intact, so a verified re-flash is acceptable; restore configuration from baseline; issue new device credentials because a console session had access to whatever the console exposes.
- Lesson: why can the service console be enabled in the field at all, and is the credential per-device?`,
    {
      t: 'predict',
      q: 'An investigator images a returned device. The bootloader and both application slots match the release manifest exactly. The configuration differs: the update-server address points somewhere unfamiliar. The investigator concludes: "Code is unmodified, so the keys on the device are safe to keep." Is that sound?',
      choices: [
        {
          t: 'No: matching stored code does not show what ran earlier or what was read',
          ok: true,
          why: 'The image shows the flash as it is now. A changed update source means the device may have fetched and run something else and been restored, and any code or console session with access could have read the keys without altering them.',
        },
        {
          t: 'Yes: if every code region matches, no attacker code can ever have executed',
          why: 'Stored regions can be rewritten back to their original content, and code can run from RAM without touching flash. The match describes the present, not the past.',
        },
        {
          t: 'Yes: keys can only be extracted by modifying the bootloader, which is intact',
          why: 'Application code, a service console or a debug session may all be able to use or read key material, depending on where it is stored; none of them requires a bootloader change.',
        },
        {
          t: 'No: a matching SHA-256 means little, because different images often share a digest',
          why: 'Finding two different images with the same SHA-256 is not feasible in practice. The comparison is reliable; the inference drawn from it is what fails.',
        },
      ],
      reveal:
        'The comparison answers "are these bytes the released bytes?" and nothing more. Secrets are decided by exposure, not by modification: if something untrusted may have run with access to a key, replace the key.',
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
        'boot2 is not one of your releases. Who is able to produce an image that your public key accepts?',
        'If it was not produced by your release process, what must the party that produced it have had access to?',
        'Does anything about that conclusion depend on which physical device you found it on?',
      ],
      answer: {
        type: 'text',
        accept: ['fleet', 'whole fleet', 'all devices', 'every device', 'product'],
        nudge:
          'Think about what a valid signature on an image you never released implies about the signing key, and which devices trust that key.',
      },
      solution: `**Fleet.** This is the third row: an image that is not a release carries a valid signature.

Only the holder of the signing key can produce a signature the product key accepts. Either the key (or access to the signing service) is in someone else's hands, or your own organisation signed and shipped something that never went through release, which is a pipeline failure of similar seriousness. In both cases every device that trusts that key will accept such images, so verified boot no longer distinguishes your code from theirs on any unit.

Response, in outline: treat it as a signing-infrastructure incident; preserve this image as the primary evidence and extract its digest as an indicator; search the fleet for it; establish from signing-service records whether and when this image was signed; revoke the key and rotate to a new one if the hardware provides key revocation or multiple key slots; if it does not, record that software alone cannot restore trust in the affected hardware. Before any of that, double-check the finding itself: confirm the read with a second image, confirm the archive is complete (an unarchived internal build would also "match no release"), and repeat the signature check with the public key taken from the hardware's key hash, not from a file.`,
    },
    `## Harder application

Given: a hospital reports that an infusion-pump docking station (fictional) "behaved oddly" and asks the manufacturer to fix it. It cannot be removed from the ward for more than two hours, and the hospital will not allow its network traffic to be captured. The station's MCU has readout protection enabled; its external SPI flash holds configuration and the log but not the application. The log is a single 256-record ring with a plain CRC per record and no export. The last firmware update was performed by a hospital technician from a USB stick, and nobody is sure which file was used.

Write the plan. State what you would record and collect in the two hours and in what order; what you can and cannot image, and what the unreadable internal flash means for your conclusions; how you would decide about the root of trust with the evidence available; what containment is possible without network captures; how you would restore the unit and with which secrets; and which four changes to the product and to your preparation this incident justifies even if it turns out to be a false alarm.`,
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
          why: 'The altered regions, configuration and log are what reveal the entry path and the scope. Overwriting them leaves a working device, an unknown cause and an unprotected fleet.',
        },
        {
          t: 'It will fail, because a compromised device always refuses new firmware',
          why: 'Nothing guarantees refusal; many altered devices update normally. The concern is what is lost and left unfixed when it succeeds.',
        },
        {
          t: 'It voids the warranty, because field re-flashing is not a supported operation',
          why: 'Field updates are a normal supported operation for most products and have no bearing on the investigation.',
        },
        {
          t: 'It takes longer than imaging, so it delays the return to service',
          why: 'Re-flashing is usually the faster of the two. Speed is the temptation, not the objection.',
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
          why: 'Many debug tools connect under reset by default. A reset clears the volatile state you intend to capture, and may change the reset-cause register as well.',
        },
        {
          t: 'Whether the probe supports the highest SWD clock rate, because slow reads corrupt RAM',
          why: 'A slower clock makes the dump take longer but reads the same values; speed is a convenience here.',
        },
        {
          t: 'Whether the probe can also erase flash, because RAM cannot be read while flash is intact',
          why: 'Reading RAM has no dependence on flash contents, and erasing flash would destroy the main evidence.',
        },
        {
          t: 'Whether the probe powers the target, because the target must be power-cycled before a dump',
          why: 'A power cycle clears RAM entirely. The dump must be taken from the state the device is already in.',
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
          why: 'Code that has been altered can return the original contents for the regions it changed. Reading the chip directly, with that code not running, removes it from the path.',
        },
        {
          t: 'Firmware reads are always slower, and slow reads produce more bit errors',
          why: 'Speed does not determine correctness, and either method can be repeated and compared to check stability.',
        },
        {
          t: 'Firmware can only read the application region, never the bootloader or data',
          why: 'What firmware can read depends on the product; many can read all of their own flash. The issue is whether the answer can be believed.',
        },
        {
          t: 'An external programmer adds a cryptographic signature to the image it reads',
          why: 'Programmers produce raw bytes. Integrity of the file afterwards comes from the hash you compute and record.',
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
          why: 'Recomputing the digest and comparing it with the recorded one demonstrates that the image has not changed since acquisition, which is what makes later findings defensible.',
        },
        {
          t: 'It proves the device was not compromised, because the hash would otherwise fail',
          why: 'A digest of an image exists whatever the image contains. It says nothing about compromise until compared with a reference.',
        },
        {
          t: 'It encrypts the image so that only the investigator can open the file',
          why: 'A hash is a one-way summary. The file is exactly as readable as before.',
        },
        {
          t: 'It repairs read errors, because SHA-256 includes error correction',
          why: 'A hash detects that something differs but cannot say what or restore it. Reading twice and comparing is what addresses unstable reads.',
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
          why: 'A genuine older image in place of the current one is a rollback. The update records and the known weaknesses of 2.0.1 explain why someone wanted it there.',
        },
        {
          t: 'Nothing: 2.0.1 is a genuine signed release, so the device is in a trusted state',
          why: 'Genuine and acceptable are different properties. An old release may contain exactly the defect an attacker needs.',
        },
        {
          t: 'Whether the manifest for 2.6.0 is wrong, because archive hashes drift over time',
          why: 'Digests of fixed files do not change with age. A match with a specific older release is precise information, not noise.',
        },
        {
          t: 'Whether the signing key has leaked, because only a leaked key lets an old image boot',
          why: 'Old releases were signed legitimately when they were made. Accepting one needs no key at all, only an absent or unenforced version floor.',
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
          why: 'An unchanged partition shows the keys were not modified. Software able to dump memory ran with access to them, so they must be treated as disclosed.',
        },
        {
          t: 'Keep them, because the matching digest proves they were not touched',
          why: 'Reading leaves no mark on the stored bytes. The digest can only speak about writes.',
        },
        {
          t: 'Keep them but lengthen them, because longer keys compensate for possible exposure',
          why: 'A disclosed key is useless at any length, and key length cannot be changed without issuing a new key anyway.',
        },
        {
          t: 'Re-encrypt the same keys under a new wrapping key',
          why: "If the plaintext keys were exposed while in use, wrapping the same values differently leaves the attacker's copy fully valid.",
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
          why: 'A secret shared by every unit is exposed for every unit. Until it is changed, each remaining device is open to the same entry, and some may already have been used.',
        },
        {
          t: 'Isolate the compromised unit; the others are unaffected because they have not alerted',
          why: 'Absence of an alert is not evidence of absence, and the credential that opened one unit opens the rest.',
        },
        {
          t: 'Re-flash the compromised unit, because removing the altered image removes the threat',
          why: 'That treats one symptom on one device. The path in remains available everywhere.',
        },
        {
          t: 'Wait for the full forensic report before changing anything, to avoid disturbing evidence',
          why: 'Evidence on the imaged unit is already preserved. Leaving a known-exposed credential in service on the fleet extends the incident.',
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
          why: "A stage that should have been rejected ran, so the device's own verification and update mechanisms cannot be relied on. Restoring from outside and reading back avoids depending on them; the reason verification was bypassed must also be found.",
        },
        {
          t: 'Send the current release through the normal over-the-air update, because updates are signed',
          why: 'The update would be received, checked and installed by the very components whose behaviour is in question.',
        },
        {
          t: 'Reboot the device several times, because verified boot will eventually reject the bad stage',
          why: 'Verification is deterministic. A stage accepted once under the same conditions will be accepted again.',
        },
        {
          t: 'Restore only the configuration, because the bootloader cannot affect the application',
          why: 'The second stage chooses and verifies the application. Whoever controls it controls what runs next.',
        },
      ],
    },
  ],
} satisfies Lesson;
