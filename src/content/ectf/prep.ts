// eCTF preparation: the six competition-preparation lessons.
// Lessons live in prep-a.js (1-3) and prep-b.js (4-6); shared C sources in code.js.
import a from './prep-a.ts';
import b from './prep-b.ts';
import type { SectionPart } from '../part.ts';

export default {
  skills: [
    {
      id: 'ectf-prep-requirements',
      name: 'Turn a specification into numbered, testable functional and security requirements',
      track: 'competition',
    },
    {
      id: 'ectf-prep-architecture',
      name: 'Design an embedded architecture from a threat model, with explicit trust boundaries and fail-closed behaviour',
      track: 'competition',
    },
    {
      id: 'ectf-prep-building-blocks',
      name: 'Match authentication, AEAD, freshness, signed-update and provisioning mechanisms to a security requirement',
      track: 'competition',
    },
    {
      id: 'ectf-prep-negative-tests',
      name: 'Write negative tests that demonstrate a security requirement holds',
      track: 'competition',
    },
    {
      id: 'ectf-prep-repro-build',
      name: 'Set up a pinned, reproducible firmware build and check it by comparing hashes',
      track: 'competition',
    },
    {
      id: 'ectf-prep-security-argument',
      name: 'Write a security argument (claim, assumptions, mechanism, evidence, residual risk) for a requirement',
      track: 'competition',
    },
    {
      id: 'ectf-prep-design-review',
      name: 'Review a design interface by interface against a catalogue of weakness classes and report findings',
      track: 'competition',
    },
    {
      id: 'ectf-prep-plan',
      name: 'Plan the weeks of a design phase and assess readiness against a skills checklist',
      track: 'competition',
    },
  ],
  lessons: [...a, ...b],
  labs: [],
  glossary: [
    {
      term: 'Security requirement',
      def: `A statement you can test, about what must hold even when someone is trying to make it fail: what stays secret, what gets refused, who may do what. You verify it with at least one negative test.`,
    },
    {
      term: 'Negative test',
      def: `A test where you give the device input it must **refuse** (a tampered image, a repeated message, an older version). You check two things: that it was refused, and that no state changed along the way.`,
    },
    {
      term: 'Trust boundary',
      def: `A line in your design. On one side, data is something your code produced itself. Once it crosses the line, it's something another party chose. All validation happens at the boundary, before the data is used.`,
    },
    {
      term: 'Attack surface',
      def: `Everything an adversary can reach: commands, message types, fields, ports, debug features. The cheapest way to shrink it is to remove whatever the specification doesn't require.`,
    },
    {
      term: 'Fail closed',
      def: `What a device should do on any error or unexpected condition: end up in the more restrictive state. That means it refuses, locks, or doesn't boot the unverified image.`,
    },
    {
      term: 'AEAD',
      def: `Authenticated encryption with associated data, for example AES-GCM. It gives you confidentiality and integrity together, so decryption either returns the plaintext or fails. In return it requires that you never use a key and nonce pair twice.`,
    },
    {
      term: 'Freshness',
      def: `The property that an authentic message is accepted only once, or only now. You get it from a strictly increasing counter or from a nonce chosen by the verifier, and either one has to be covered by the authentication tag.`,
    },
    {
      term: 'Anti-rollback',
      def: `Refusing firmware that is correctly signed but too old. The device keeps a stored minimum version that can only move forward, and it refuses any image whose version isn't greater than that minimum.`,
    },
    {
      term: 'Key derivation function',
      def: `A function (HKDF, or the constructions in NIST SP 800-108) that turns one secret plus a context label into independent keys. That's how each device and each purpose gets its own key from a single starting secret.`,
    },
    {
      term: 'Provisioning',
      def: `The step where identity and secrets enter a device. In the 2024 to 2026 eCTF example designs this happens at build time: first a deployment-wide secrets step, then a per-device build.`,
    },
    {
      term: 'Reproducible build',
      def: `A build where the same source and declared inputs give a byte-identical output on any machine. You get there by pinning tool versions and removing anything that depends on the build environment.`,
    },
    {
      term: 'Security argument',
      def: `A short, structured justification for one security requirement. It has six parts: claim, assumptions, mechanism, why it holds, evidence, residual risk.`,
    },
    {
      term: 'Residual risk',
      def: `What's left over after your defence: something a mechanism doesn't cover, or an assumption that may not hold. You state it explicitly in the design documentation.`,
    },
    {
      term: 'Weakness class',
      def: `A category of design or implementation error, for example missing authentication, nonce reuse or a memory-safety defect. Because it's a category, you can learn to recognise it, defend against it and test for it systematically.`,
    },
  ],
  troubleshooting: [
    {
      symptom: 'You build the same commit twice and get two different firmware hashes',
      area: 'Build',
      causes: `Something that varies between builds got into the image. The usual suspects are a timestamp or absolute path compiled in, an unpinned compiler or SDK that changed, source files linked in file-system order, or secrets that were regenerated between builds.`,
      fix: `Build twice in fresh containers with the **same** secrets file, then compare the map files to find the first section that differs. That tells you where to look. The cures are to remove date/time macros, pin tool versions, sort source lists, and generate secrets once.`,
    },
    {
      symptom: 'A negative test passed when you ran it by hand, but the weakness comes back later',
      area: 'Testing',
      causes: `The test was never added to the automated suite, so nothing noticed when a later change undid the defence. Or it does run, but against a debug build and not the image you deliver.`,
      fix: `Put every negative test in CI beside the functional tests, and run the suite against the release artefact.`,
    },
    {
      symptom: 'You added a counter for freshness, and now devices stop talking after a reset',
      area: 'Protocol',
      causes: `One side keeps its counter in RAM, so it restarts from zero after the reset. The other side still remembers a higher value and refuses everything below it.`,
      fix: `Persist the counter (charge before use). Or run a challenge-response handshake at start-up that establishes a new session key, and reset the session counters under that new key.`,
    },
    {
      symptom: `Your team can't say whether a security requirement is met`,
      area: 'Process',
      causes: `Nobody wrote a security argument, so the mechanism and the evidence were never tied to the requirement.`,
      fix: `Write the six-part argument. If you can't fill in the mechanism line or the evidence line, that gap is your finding.`,
    },
  ],
  refs: [
    {
      org: 'MITRE',
      title: 'eCTF public repositories, 2016–2025 (mitre-cyber-academy)',
      url: 'https://github.com/mitre-cyber-academy',
      note: 'The insecure example designs, one per year.',
    },
    {
      org: 'MITRE',
      title: 'eCTF 2026 insecure example (ectfmitre)',
      url: 'https://github.com/ectfmitre/2026-ectf-insecure-example',
    },
    {
      org: 'MITRE',
      title: 'eCTF 2025 insecure example',
      url: 'https://github.com/mitre-cyber-academy/2025-ectf-insecure-example',
    },
    {
      org: 'MITRE',
      title: 'eCTF 2024 insecure example',
      url: 'https://github.com/mitre-cyber-academy/2024-ectf-insecure-example',
    },
    {
      org: 'MITRE',
      title: 'eCTF rules site (2026; 2024 and 2025 archived)',
      url: 'https://rules.ectf.mitre.org/',
      note: 'Where you find the functional and security requirements, the detailed specifications and the getting-started pages.',
    },
    {
      org: 'MITRE',
      title: 'Common Weakness Enumeration (CWE)',
      url: 'https://cwe.mitre.org/',
      note: 'Not load-tested from this environment.',
    },
    {
      org: 'NIST',
      title: 'SP 800-38D: Recommendation for Block Cipher Modes of Operation: Galois/Counter Mode (GCM) and GMAC',
      url: 'https://doi.org/10.6028/NIST.SP.800-38D',
      note: 'DOI not load-tested from this environment.',
    },
    {
      org: 'NIST',
      title: 'FIPS 180-4: Secure Hash Standard',
      url: 'https://doi.org/10.6028/NIST.FIPS.180-4',
      note: 'DOI not load-tested from this environment.',
    },
    {
      org: 'NIST',
      title: 'FIPS 186-5: Digital Signature Standard',
      url: 'https://doi.org/10.6028/NIST.FIPS.186-5',
      note: 'DOI not load-tested from this environment.',
    },
    {
      org: 'NIST',
      title: 'SP 800-108 Rev. 1: Recommendation for Key Derivation Using Pseudorandom Functions',
      url: 'https://csrc.nist.gov/publications',
      note: 'Look it up by title in the NIST publications catalogue; a direct link was not confirmed.',
    },
    {
      org: 'NIST',
      title: 'SP 800-56C Rev. 2: Recommendation for Key-Derivation Methods in Key-Establishment Schemes',
      url: 'https://csrc.nist.gov/publications',
      note: 'Look it up by title in the NIST publications catalogue; a direct link was not confirmed.',
    },
    {
      org: 'IETF',
      title: 'RFC 5869: HMAC-based Extract-and-Expand Key Derivation Function (HKDF)',
      url: 'https://www.rfc-editor.org/rfc/rfc5869',
      note: 'Not load-tested from this environment.',
    },
  ],
} satisfies SectionPart;
