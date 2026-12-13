// eCTF preparation: practice scenarios. Original course exercises modelled on the shape of
// eCTF work (specification, security requirements, insecure reference design, review, redesign).
// Not official MITRE challenges; no competition material is reproduced.
// Scenarios live in sc-a.js (1-2) and sc-b.js (3-5); shared C sources in code.js.
import a from './sc-a.ts';
import b from './sc-b.ts';
import type { SectionPart } from '../part.ts';

export default {
  skills: [
    {
      id: 'ectf-sc-review-reference',
      name: 'Review an insecure reference design against numbered security requirements and write actionable findings',
      track: 'competition',
    },
    {
      id: 'ectf-sc-secure-storage',
      name: 'Design authenticated release of a stored secret with an attempt limit that survives reset and power loss',
      track: 'competition',
    },
    {
      id: 'ectf-sc-mutual-auth',
      name: 'Design a two-device authentication and authorisation protocol with freshness and identity binding',
      track: 'competition',
    },
    {
      id: 'ectf-sc-secure-update',
      name: 'Design signed firmware updates with anti-rollback, per-device keys and device-to-device trust',
      track: 'competition',
    },
    {
      id: 'ectf-sc-protected-comms',
      name: 'Design AEAD-protected messaging and storage for a multi-node system with nonces that cannot repeat',
      track: 'competition',
    },
    {
      id: 'ectf-sc-key-handling',
      name: 'Design a key-handling device that enforces key usage policy and never releases key material in clear',
      track: 'competition',
    },
    {
      id: 'ectf-sc-evidence',
      name: 'Demonstrate each security requirement with negative tests and record the evidence against a rubric',
      track: 'competition',
    },
  ],
  lessons: [],
  labs: [...a, ...b],
  glossary: [
    {
      term: 'Reference design',
      def: `A working implementation of the functional requirements that you're handed as a starting point. In these scenarios, as in eCTF's published "insecure example" repositories, it's deliberately written without security in mind. You review it first, and then you replace it.`,
    },
    {
      term: 'Finding',
      def: `One weakness, written down so someone can act on it. A finding records the interface, the weakness class, the requirement it affects, what you observed, what follows from it, the defence you recommend, and the test that fails now and passes after the fix.`,
    },
    {
      term: 'Challenge–response',
      def: `A way to prove a message is fresh. The verifier sends a nonce the other side couldn't have predicted, and accepts only a response that was computed over that nonce with the right key. A response recorded earlier was computed over a different nonce, so it no longer verifies.`,
    },
    {
      term: 'Identity binding',
      def: `Putting both parties' identifiers, the direction and the message type into the authenticated data. A valid message then verifies only between those two parties, in that direction, as that type, so it can't be used anywhere else.`,
    },
    {
      term: 'Associated data',
      def: `Input to an AEAD that is authenticated but not encrypted. It's typically header fields, such as addresses, counters, slot numbers or key attributes, which have to stay readable but must not be altered.`,
    },
    {
      term: 'Key wrapping',
      def: `Encrypting one key under another, so that you can store it or move it without the key ever appearing in clear. The wrapped key's type and attributes are authenticated along with it.`,
    },
    {
      term: 'Key usage policy',
      def: `Attributes that are fixed when a key is created. They say which operations the key may perform (encrypt, decrypt, sign, wrap) and whether it may be exported.`,
    },
    {
      term: 'Default deny',
      def: `An access decision that refuses unless an explicit rule allows the request. Anything nobody anticipated is refused too, because no rule covers it.`,
    },
    {
      term: 'Boot record',
      def: `A small structure in persistent storage that says which image slot is active and what the minimum acceptable version is. It's stored redundantly, so a write that gets interrupted still leaves one valid copy.`,
    },
    {
      term: 'Rubric',
      def: `The scoring table of a scenario. Each row gives a criterion, the points it's worth, and the evidence that has to exist for you to earn them.`,
    },
  ],
  troubleshooting: [
    {
      symptom: `A scenario test passes in the C lab, but you're not sure the design is secure`,
      area: 'Scenarios',
      causes: `The C lab checks your decision logic. Its storage is simulated, and a boolean stands in for cryptographic verification. It doesn't exercise real flash, real timing or a real library, so a pass there says nothing about those.`,
      fix: `Treat the C lab as evidence for the logic only. In your residual risks, list what still needs a host build with a real library, and what needs hardware.`,
    },
    {
      symptom: `Your findings table for a reference design has fewer rows than there are security requirements`,
      area: 'Scenarios',
      causes: `The review followed the structure of the code and stopped at the first few issues. It should have walked every interface against every weakness class.`,
      fix: `Go through the requirements one at a time. For each one, ask which aspect of the reference design would make its negative test fail.`,
    },
    {
      symptom: `Two devices built for the same scenario can't authenticate each other`,
      area: 'Scenarios',
      causes: `Either they were built from different runs of the secrets step, so they don't share key material, or the two sides serialise the authenticated data differently.`,
      fix: `Generate the secrets once per deployment and build every device from that one file. Then compare hex dumps of the authenticated bytes on both sides.`,
    },
  ],
  refs: [
    {
      org: 'MITRE',
      title: 'eCTF insecure example repositories, 2016–2025 (mitre-cyber-academy)',
      url: 'https://github.com/mitre-cyber-academy',
      note: `Look here to see the shape of real reference designs. The scenarios in this course are original and reproduce none of them.`,
    },
    {
      org: 'MITRE',
      title: 'eCTF 2026 insecure example: Hardware Security Module (ectfmitre)',
      url: 'https://github.com/ectfmitre/2026-ectf-insecure-example',
      note: `The real 2026 system. Scenario 5 in this course is a generic key-handling exercise and is not this system.`,
    },
    {
      org: 'NIST',
      title: 'SP 800-38D: Recommendation for Block Cipher Modes of Operation: Galois/Counter Mode (GCM) and GMAC',
      url: 'https://doi.org/10.6028/NIST.SP.800-38D',
      note: `Read this for why a nonce must be unique. The DOI was not load-tested from this environment.`,
    },
    {
      org: 'NIST',
      title: 'FIPS 186-5: Digital Signature Standard',
      url: 'https://doi.org/10.6028/NIST.FIPS.186-5',
      note: `The standard that defines ECDSA. The DOI was not load-tested from this environment.`,
    },
    {
      org: 'NIST',
      title: 'FIPS 180-4: Secure Hash Standard',
      url: 'https://doi.org/10.6028/NIST.FIPS.180-4',
      note: `The standard that defines SHA-256. The DOI was not load-tested from this environment.`,
    },
    {
      org: 'IETF',
      title: 'RFC 2104: HMAC: Keyed-Hashing for Message Authentication',
      url: 'https://www.rfc-editor.org/rfc/rfc2104',
      note: `The definition of HMAC. The link was not load-tested from this environment.`,
    },
    {
      org: 'Espressif',
      title: 'ESP-IDF (source and documentation sources)',
      url: 'https://github.com/espressif/esp-idf',
      note: `You need this only for the optional builds on an ESP32 you own.`,
    },
  ],
} satisfies SectionPart;
