// Skills, glossary, troubleshooting and references for part e: monitoring, detection and incident response.

import type { GlossaryTerm, Reference, Skill, TroubleshootingEntry } from '../../../core/types.ts';

export const skills: Skill[] = [
  {
    id: 'def-e-event-selection',
    name: 'Choose the security events a constrained device should record and justify each by the question it answers',
    track: 'security',
  },
  {
    id: 'def-e-log-design',
    name: 'Design a fixed-size log record and flash ring that orders events without trusted time and survives power loss',
    track: 'security',
  },
  {
    id: 'def-e-log-protect',
    name: 'Protect a device log with a chained integrity value, rate limiting and authenticated export, and state which adversary each measure stops',
    track: 'security',
  },
  {
    id: 'def-e-measured-boot',
    name: 'Explain how measured boot differs from verified boot and what a measurement register proves',
    track: 'security',
  },
  {
    id: 'def-e-attestation-concept',
    name: 'Describe a remote attestation exchange in RATS terms and list what the verifier must already hold',
    track: 'security',
  },
  {
    id: 'def-e-fleet-signals',
    name: 'Read fleet telemetry for signs of an altered device and choose a proportionate response to an alert',
    track: 'security',
  },
  {
    id: 'def-e-self-check-limits',
    name: 'State what a run-time self-check observes and what it cannot when it shares a domain with the code it checks',
    track: 'security',
  },
  {
    id: 'def-e-evidence',
    name: 'Preserve evidence from a device you are authorised to examine: record, image read-only, hash and keep a chain-of-custody note',
    track: 'security',
  },
  {
    id: 'def-e-image-compare',
    name: 'Compare a device image with a release manifest region by region and build a timeline from device and server records',
    track: 'security',
  },
  {
    id: 'def-e-rot-decision',
    name: "Decide from evidence whether a device's root of trust can still be relied on and choose the recovery path that follows",
    track: 'security',
  },
  {
    id: 'def-e-contain-restore',
    name: 'Plan containment at device and fleet level and a restoration that re-flashes through a trusted path and replaces exposed secrets',
    track: 'security',
  },
  {
    id: 'def-e-incident-report',
    name: 'Write a short incident report that separates observation, inference and unknowns and ends in tracked changes',
    track: 'security',
  },
];

export const glossary: GlossaryTerm[] = [
  {
    term: 'Security event log',
    def: "A persistent, ordered record of the events that change or test a device's security state: boots and reset causes, verification failures, update attempts, authentication results, configuration changes, tamper and fault events. Distinct from a debug trace, which explains how code ran to its author.",
  },
  {
    term: 'Telemetry',
    def: 'Health and state values a device sends to its operator on a schedule, such as firmware version, reset counts and link quality. Logs record discrete events; telemetry samples state.',
  },
  {
    term: 'Reset cause',
    def: 'The reason for the most recent reset (power-on, brown-out, watchdog, software request, external pin, fault lock-up), latched by the MCU in a vendor-specific register. Read it early in startup and clear it, because on most parts the flags accumulate.',
  },
  {
    term: 'Hash chain',
    def: "A sequence in which each record stores a value computed from its own contents and the previous record's value, so that altering or removing an earlier record breaks every later link. With a keyed function (a MAC) the chain cannot be recomputed by someone without the key.",
  },
  {
    term: 'Token bucket',
    def: 'A rate limiter that allows a small burst and then a steady rate: each action spends a token, and tokens are added at a fixed interval up to a maximum. Used to stop an event flood from filling a log or wearing flash.',
  },
  {
    term: 'Verified boot',
    def: 'A boot process in which each stage checks the next against a signed reference and refuses to run it on failure. The decision is local and immediate. The secure boot chain taught in Embedded Security is verified boot.',
  },
  {
    term: 'Remote attestation',
    def: 'A procedure in which a device (the attester) produces signed evidence of its measured state for a verifier, which appraises it against reference values and policy. Freshness, for example a verifier-chosen nonce, prevents replay of old evidence.',
  },
  {
    term: 'Reference value',
    def: 'In attestation, a digest or other expected value for a component of an acceptable release, supplied to the verifier by a trusted source such as the build pipeline, against which evidence is compared.',
  },
  {
    term: 'Forensic image',
    def: 'A complete bit-for-bit copy of a storage device taken by a method that does not write to it, hashed at acquisition so that later analysis can be shown to concern the same data.',
  },
  {
    term: 'Chain of custody',
    def: 'The documented history of an item of evidence: what it is, who collected it, who has held it, when, and what was done to it. It lets findings be defended and lets another person continue the work.',
  },
  {
    term: 'Known-good image',
    def: 'A firmware image taken from the release archive whose digest matches the signed release manifest, used as the reference when comparing a device image and as the source when restoring a device.',
  },
  {
    term: 'Indicator of compromise',
    def: 'An observable that distinguishes affected systems from healthy ones, such as an image digest, a configuration value, a network destination or a characteristic sequence of log events. Used to search the rest of a fleet.',
  },
];

export const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: 'Every boot record shows several reset causes at once',
    area: 'Logging',
    causes:
      'The reset-cause register is read but never cleared, so flags from earlier resets accumulate. On some parts a debugger or bootloader also leaves flags set.',
    fix: 'Read the register once, as early as possible, store the value, then clear it using the method in the reference manual. Check on a bench unit that each kind of reset produces exactly one cause.',
  },
  {
    symptom: 'The device log is empty or starts recently although the device has run for months',
    area: 'Logging',
    causes:
      'A noisy event class has wrapped the ring; the head pointer was trusted after a power loss instead of being recovered by scanning; or the log region is erased by the update or factory-reset path.',
    fix: 'Measure records per hour per event class, add rate limiting with summary records, move high-value events to their own ring, recover the head by scanning for the highest valid sequence number, and decide deliberately what a factory reset does to the log.',
  },
  {
    symptom: 'Log chain verification fails on a healthy device after a power cut',
    area: 'Logging',
    causes:
      'A torn record: power failed during the write, so the record body or its integrity value is incomplete. The verifier treats it as tampering.',
    fix: 'Write a validity marker last, skip records without it at boot, and append a "torn record found" event so the chain continues and the gap is explained.',
  },
  {
    symptom: 'Two reads of the same flash chip give different hashes',
    area: 'Forensics',
    causes:
      'An in-circuit read is marginal: the MCU or other devices are driving the bus, the clock is too fast for the wiring, or the supply is weak. Less often, the device is running and writing while being read.',
    fix: 'Hold the MCU in reset or leave it unpowered and power only the flash if the board allows, shorten the leads, lower the programmer clock, and repeat until two consecutive reads match. Record the attempts. Do not analyse an unstable image.',
  },
  {
    symptom: 'A region of a device image does not match the release manifest although the device appears healthy',
    area: 'Forensics',
    causes:
      'The manifest hash was computed over a different range (image length instead of the whole region, or different padding), the region is mutable by design, or the device carries a different release than assumed.',
    fix: 'Check how the manifest defines each hash, recompute over exactly that range, compare with every release in the archive, and only then treat the difference as a modification.',
  },
  {
    symptom: 'A fleet detector produces hundreds of alerts a day and they are ignored',
    area: 'Monitoring',
    causes:
      'A per-device false-positive rate that looks small is multiplied by a large healthy fleet, and each alert triggers the same response regardless of confidence.',
    fix: 'Measure the rate on historical healthy data, require a second independent signal before escalating, automate only reversible responses, and record how each alert was resolved so the rule can be tuned.',
  },
];

export const refs: Reference[] = [
  {
    org: 'IETF',
    title: 'RFC 9334: Remote ATtestation procedureS (RATS) Architecture',
    url: 'https://www.rfc-editor.org/rfc/rfc9334',
    note: 'Attester, Verifier, Relying Party; Evidence, Endorsements, Reference Values; freshness.',
  },
  {
    org: 'TCG',
    title: 'TPM 2.0 Library Specification; DICE specifications',
    url: 'https://trustedcomputinggroup.org/',
    note: 'Measurement registers and measurement-derived device identity.',
  },
  {
    org: 'NIST',
    title: 'SP 800-92: Guide to Computer Security Log Management',
    url: 'https://csrc.nist.gov/publications/sp800',
  },
  {
    org: 'NIST',
    title: 'SP 800-193: Platform Firmware Resiliency Guidelines',
    url: 'https://csrc.nist.gov/publications/sp800',
    note: 'Protection, detection and recovery.',
  },
  {
    org: 'NIST',
    title: 'SP 800-61: Computer Security Incident Handling Guide',
    url: 'https://csrc.nist.gov/publications/sp800',
    note: 'Check which revision is current.',
  },
  {
    org: 'NIST',
    title: 'SP 800-86: Guide to Integrating Forensic Techniques into Incident Response',
    url: 'https://csrc.nist.gov/publications/sp800',
  },
  {
    org: 'ISO/IEC',
    title: 'ISO/IEC 27037: Guidelines for identification, collection, acquisition and preservation of digital evidence',
    url: 'https://www.iso.org/',
  },
  { org: 'MITRE', title: 'CWE-778: Insufficient Logging', url: 'https://cwe.mitre.org/data/definitions/778.html' },
  {
    org: 'MITRE',
    title: 'CWE-532: Insertion of Sensitive Information into Log File',
    url: 'https://cwe.mitre.org/data/definitions/532.html',
  },
  {
    org: 'MITRE',
    title: 'ATT&CK for ICS',
    url: 'https://attack.mitre.org/',
    note: 'Vocabulary for describing adversary behaviour in timelines and reports.',
  },
  { org: 'MITRE', title: 'EMB3D Threat Model', url: 'https://emb3d.mitre.org/' },
];
