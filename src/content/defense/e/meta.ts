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
    def: "A persistent, ordered record of the events that change or test a device's security state: boots and reset causes, verification failures, update attempts, authentication results, configuration changes, tamper and fault events. It's a different thing from a debug trace, which explains to the code's author how the code ran.",
  },
  {
    term: 'Telemetry',
    def: 'The health and state values a device sends to its operator on a schedule, such as firmware version, reset counts and link quality. The difference from a log is that a log records discrete events, while telemetry samples state.',
  },
  {
    term: 'Reset cause',
    def: 'The reason for the most recent reset (power-on, brown-out, watchdog, software request, external pin, fault lock-up). The MCU latches it in a vendor-specific register. Read that register early in startup and then clear it, because on most parts the flags accumulate.',
  },
  {
    term: 'Hash chain',
    def: "A sequence in which each record stores a value computed from its own contents and the previous record's value. Because of that, altering or removing an earlier record breaks every later link. If the function is keyed (a MAC), someone without the key can't recompute the chain.",
  },
  {
    term: 'Token bucket',
    def: 'A rate limiter that allows a small burst and then a steady rate. Each action spends a token, and tokens are added at a fixed interval up to a maximum. You use it to stop a flood of events from filling a log or wearing out flash.',
  },
  {
    term: 'Verified boot',
    def: 'A boot process in which each stage checks the next one against a signed reference and refuses to run it if the check fails. The decision is made on the device, at that moment. The secure boot chain you learned in Embedded Security is verified boot.',
  },
  {
    term: 'Remote attestation',
    def: 'A procedure in which a device (the attester) produces signed evidence of its measured state for a verifier. The verifier appraises that evidence against reference values and policy. Freshness, for example a nonce chosen by the verifier, stops old evidence from being replayed.',
  },
  {
    term: 'Reference value',
    def: 'In attestation, a digest or other expected value for one component of an acceptable release. A trusted source such as the build pipeline supplies it to the verifier, and the verifier compares the evidence against it.',
  },
  {
    term: 'Forensic image',
    def: "A complete bit-for-bit copy of a storage device, taken by a method that doesn't write to it. It's hashed at acquisition, so that you can later show your analysis concerns the same data.",
  },
  {
    term: 'Chain of custody',
    def: 'The documented history of an item of evidence: what it is, who collected it, who has held it, when, and what was done to it. With it you can defend your findings, and another person can continue the work.',
  },
  {
    term: 'Known-good image',
    def: 'A firmware image taken from the release archive whose digest matches the signed release manifest. You use it as the reference when you compare a device image, and as the source when you restore a device.',
  },
  {
    term: 'Indicator of compromise',
    def: 'Something you can observe that distinguishes affected systems from healthy ones, such as an image digest, a configuration value, a network destination or a characteristic sequence of log events. You use it to search the rest of a fleet.',
  },
];

export const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: 'Every boot record shows several reset causes at once',
    area: 'Logging',
    causes:
      'The firmware reads the reset-cause register but never clears it, so flags from earlier resets accumulate. On some parts a debugger or bootloader also leaves flags set.',
    fix: 'Read the register once, as early as possible, and store the value. Then clear it using the method in the reference manual. On a bench unit, check that each kind of reset produces exactly one cause.',
  },
  {
    symptom: 'The device log is empty or starts recently although the device has run for months',
    area: 'Logging',
    causes:
      'There are three usual causes. A noisy event class has wrapped the ring. Or the firmware trusted the head pointer after a power loss when it should have recovered it by scanning. Or the update or factory-reset path erases the log region.',
    fix: 'Measure the records per hour for each event class. Add rate limiting with summary records, and move high-value events to their own ring. Recover the head by scanning for the highest valid sequence number. Decide deliberately what a factory reset does to the log.',
  },
  {
    symptom: 'Log chain verification fails on a healthy device after a power cut',
    area: 'Logging',
    causes:
      'This is a torn record. Power failed during the write, so the record body or its integrity value is incomplete, and the verifier treats that as tampering.',
    fix: 'Write a validity marker last, and at boot skip any record that lacks it. Then append a "torn record found" event, so that the chain continues and the gap is explained.',
  },
  {
    symptom: 'Two reads of the same flash chip give different hashes',
    area: 'Forensics',
    causes:
      'The in-circuit read is marginal. The MCU or other devices may be driving the bus, the clock may be too fast for the wiring, or the supply may be weak. Less often, the device is running and writing while you read it.',
    fix: 'Hold the MCU in reset, or leave it unpowered and power only the flash if the board allows that. Shorten the leads and lower the programmer clock. Repeat until two consecutive reads match, and record the attempts. Do not analyse an unstable image.',
  },
  {
    symptom: 'A region of a device image does not match the release manifest although the device appears healthy',
    area: 'Forensics',
    causes:
      'There are three things to rule out. The manifest hash may have been computed over a different range (the image length instead of the whole region, or different padding). The region may be mutable by design. Or the device may carry a different release from the one you assumed.',
    fix: 'Check how the manifest defines each hash, and recompute over exactly that range. Compare the result with every release in the archive. Only after that should you treat the difference as a modification.',
  },
  {
    symptom: 'A fleet detector produces hundreds of alerts a day and they are ignored',
    area: 'Monitoring',
    causes:
      'The false-positive rate per device looks small, but it gets multiplied by a large healthy fleet. On top of that, each alert triggers the same response, whatever the confidence.',
    fix: 'Measure the rate on historical healthy data. Require a second independent signal before you escalate, and automate only reversible responses. Record how each alert was resolved, so that you can tune the rule.',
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
