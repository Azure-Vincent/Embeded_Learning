// Skills, glossary, troubleshooting and references for part D: secure development and supply chain;
// threat modelling and defensive analysis.

import type { GlossaryTerm, Reference, Skill, TroubleshootingEntry } from '../../../core/types.ts';

export const skills: Skill[] = [
  {
    id: 'def-d-component-inventory',
    name: 'Build a component inventory for a firmware image and label entries that are unpinned, unverifiable or unowned',
    track: 'security',
  },
  {
    id: 'def-d-pin-verify',
    name: 'Pin a third-party input to an immutable version and verify its hash or signature against a reference you control',
    track: 'security',
  },
  {
    id: 'def-d-hw-provenance',
    name: 'Specify sourcing, traceability, incoming-inspection and provisioning controls for security-relevant hardware parts',
    track: 'security',
  },
  {
    id: 'def-d-coding-gates',
    name: 'Set up compiler-warning, static-analysis, sanitizer and review gates that fail a build, and say what each one misses',
    track: 'security',
  },
  {
    id: 'def-d-signing-process',
    name: 'Design a production code-signing process with protected keys, dual control and signing of the tested artefact',
    track: 'security',
  },
  {
    id: 'def-d-pipeline-review',
    name: 'Review a commit-to-device pipeline for points where one person or one machine can alter what is signed',
    track: 'security',
  },
  {
    id: 'def-d-vuln-triage',
    name: 'Triage a vulnerability report for a product by presence, reachability, exploitability and impact, citing evidence',
    track: 'security',
  },
  {
    id: 'def-d-disclosure-policy',
    name: 'Write a vulnerability disclosure policy and contact point, and choose between patch, mitigation, configuration change and acceptance',
    track: 'security',
  },
  {
    id: 'def-d-patch-gap',
    name: "Measure the integration and deployment parts of a fleet's patch gap and identify the slow part",
    track: 'security',
  },
  {
    id: 'def-d-attack-tree',
    name: 'Decompose an attacker objective into an attack tree with AND/OR nodes and a required capability per leaf',
    track: 'security',
  },
  {
    id: 'def-d-control-map',
    name: 'Map each attack step to preventive, detective and responsive controls and find the gaps, using public catalogues as a cross-check',
    track: 'security',
  },
  {
    id: 'def-d-risk-rank',
    name: 'Rank mitigations by risk reduction under cost, power, memory, boot-time and safety constraints, and record residual risk',
    track: 'security',
  },
];

export const glossary: GlossaryTerm[] = [
  {
    term: 'Binary blob',
    def: "Prebuilt code that you receive without its source, such as a radio stack or co-processor firmware. Your team can't review it, rebuild it or patch it. All you can do is identify it by its hash and trust it on the supplier's word.",
  },
  {
    term: 'Provenance',
    def: 'Information you can verify about where an artefact came from and how it was produced: which source revision, which builder, which inputs. An SBOM tells you what is in a build. Provenance tells you how the build came to be.',
  },
  {
    term: 'Version pinning',
    def: "Fixing a build input to one immutable identity (a full commit hash, or an exact version with a recorded digest). The input then changes only when someone changes the repository. A branch name isn't a pin, because a branch moves with every push.",
  },
  {
    term: 'Vendoring',
    def: "Committing a copy of third-party source into your own repository, or into a mirror you control, so that your builds don't depend on an upstream server. If you edit the copy locally, keep those edits as separate patches.",
  },
  {
    term: 'Dual control',
    def: "A rule that a sensitive operation, such as a production signature, needs approval from two authorised people. One password that two people know isn't dual control, because either of them can act alone.",
  },
  {
    term: 'CVSS',
    def: 'Common Vulnerability Scoring System, maintained by FIRST. It scores the severity of a vulnerability from 0.0 to 10.0, using metrics such as attack vector, complexity, privileges required and impact. A published base score is generic. It was worked out without any knowledge of your configuration.',
  },
  {
    term: 'VEX',
    def: 'Vulnerability Exploitability eXchange. It is a machine-readable statement that says, for one product and one vulnerability, *not affected*, *affected*, *fixed* or *under investigation*, with a justification. Think of it as the published result of your triage.',
  },
  {
    term: 'Coordinated vulnerability disclosure',
    def: 'The practice in which the person who finds a vulnerability reports it privately to the vendor, the vendor investigates and prepares a fix, and the two of them agree when the details are published.',
  },
  {
    term: 'Compensating control',
    def: "A measure that reduces the risk of a known weakness without removing the weakness itself, such as a filter in front of a flawed parser or a network rule on a gateway. It's often used to cover the time until a patch is deployed.",
  },
  {
    term: 'Patch gap',
    def: "The time during which a fix exists but a device isn't running it. It splits into two parts: an integration gap (from the upstream fix to your release) and a deployment gap (from your release to installation on the device).",
  },
  {
    term: 'Attack tree',
    def: "A diagram that breaks an attacker's objective down into steps. The children of a node are joined by OR (any one is enough) or AND (all are needed). The leaves are concrete actions, each annotated with the capability it needs.",
  },
  {
    term: 'Security control',
    def: 'Anything that changes the outcome of an attack step. There are three types. Preventive controls stop the step or raise its cost, detective controls make it visible, and responsive controls limit the damage and restore a good state.',
  },
];

export const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: 'A release branch from two years ago no longer builds',
    area: 'Supply chain',
    causes:
      'The build fetched one of its inputs from a server at build time, and that server has since moved, deleted the version, or changed what a branch or tag points to. The other common cause is that the toolchain on the build machine was upgraded in place.',
    fix: 'Vendor or mirror every input you need for a release, and pin each one by commit hash or recorded digest. Pin the toolchain image by digest too. To prove it works, do an offline rebuild of each release at the time it ships.',
  },
  {
    symptom: 'The SBOM scanner reports no components for a C firmware project',
    area: 'Supply chain',
    causes:
      'The scanner works by reading package-manager manifests. Your third-party code is plain directories of source, pasted files or prebuilt libraries, and none of those has a manifest for it to read.',
    fix: 'Drive the SBOM from the build system and from a component table you maintain by hand (name, upstream version, digest, owner). Then cross-check it against the linker map file. Every linked object should belong to a listed component.',
  },
  {
    symptom: 'Hash check fails on a dependency that "has not changed"',
    area: 'Supply chain',
    causes:
      'There are four usual causes. The upstream archive was regenerated (some hosting services build source archives on demand, and their bytes can change). A tag was moved. A mirror served a different file. Or the download was an error page that got saved under the archive name.',
    fix: 'Do not update the recorded hash to make the build pass. Fetch again with HTTP errors treated as failures, compare the contents with the previous copy, and find out which of the causes applies. In future, prefer release assets or a vendored copy over generated archives.',
  },
  {
    symptom: 'CI is green but a memory error is found in the field in code that has host tests',
    area: 'Release integrity',
    causes:
      'One of three things happened. The host tests ran without sanitizers. Or they ran with UBSan in its default mode, where a report is printed and the process still exits 0. Or the tests never exercised the failing input.',
    fix: 'Build the host tests with `-fsanitize=address,undefined -fno-sanitize-recover=all`. Add the failing input as a regression test, and add it to the fuzz corpus. Keep in mind that host results tell you nothing about target-only behaviour.',
  },
  {
    symptom: 'Two builds of the same commit give different image digests',
    area: 'Release integrity',
    causes:
      'Something in the build is not deterministic: embedded timestamps or build paths, an unpinned toolchain or library, or file lists taken in directory order. Rarely, the cause is interference with one build machine.',
    fix: 'Compare the two images section by section until you find the differing bytes. Then remove the non-deterministic input, as described in the Firmware Engineering lesson on reproducible builds. Do not sign either image until the difference is explained.',
  },
  {
    symptom: 'A vulnerability scanner or a customer reports dozens of "critical" findings against the firmware',
    area: 'Vulnerability management',
    causes:
      "The findings are name-and-version matches against the SBOM, and nothing more. Many of them refer to code that is configured out, isn't linked, or can't be reached in this product.",
    fix: 'Triage each one with the four questions: is it present in the binary (check the map file), is it reachable, is it exploitable, and what is the impact? Publish the results as "not affected / affected / fixed" statements with a justification, and update the components at the next scheduled release.',
  },
  {
    symptom: 'A security report reached the company weeks before anyone on the engineering team saw it',
    area: 'Vulnerability management',
    causes:
      'The company has no dedicated contact point. The report went to sales or support, and was treated there as spam or a complaint.',
    fix: 'Publish a `security@` address and a security.txt file, and have more than one person staff the address. Define an acknowledgement time. Then test the whole path with a drill from an outside account.',
  },
  {
    symptom: 'The threat model lists hundreds of threats and nobody can say what to fix first',
    area: 'Defensive analysis',
    causes:
      "Someone copied a public catalogue row by row. The model should have started from the product's own assets, attackers and paths.",
    fix: 'Write three to five attacker descriptions (capability and objective) and draw an attack tree for each. Map controls to the leaves, and score the paths. Use the catalogue afterwards, to look for leaves you missed.',
  },
];

export const refs: Reference[] = [
  {
    org: 'NTIA',
    title: 'Software Bill of Materials (minimum elements and related documents)',
    url: 'https://www.ntia.gov/sbom',
  },
  { org: 'CISA', title: 'Software Bill of Materials (SBOM) and VEX resources', url: 'https://www.cisa.gov/sbom' },
  { org: 'Linux Foundation', title: 'SPDX specification', url: 'https://spdx.dev/' },
  { org: 'OWASP', title: 'CycloneDX bill of materials standard', url: 'https://cyclonedx.org/' },
  { org: 'OpenSSF', title: 'SLSA: Supply-chain Levels for Software Artifacts', url: 'https://slsa.dev/' },
  {
    org: 'NIST',
    title: 'SP 800-218 Secure Software Development Framework (SSDF)',
    url: 'https://csrc.nist.gov/projects/ssdf',
  },
  {
    org: 'NIST',
    title: 'Cybersecurity Supply Chain Risk Management (SP 800-161)',
    url: 'https://csrc.nist.gov/projects/cyber-supply-chain-risk-management',
  },
  {
    org: 'Reproducible Builds',
    title: 'Reproducible Builds project documentation',
    url: 'https://reproducible-builds.org/',
  },
  {
    org: 'FIRST',
    title: 'Common Vulnerability Scoring System (CVSS) specifications',
    url: 'https://www.first.org/cvss/',
  },
  { org: 'CVE Program', title: 'CVE: Common Vulnerabilities and Exposures', url: 'https://www.cve.org/' },
  {
    org: 'IETF',
    title: 'RFC 9116: A File Format to Aid in Security Vulnerability Disclosure',
    url: 'https://www.rfc-editor.org/rfc/rfc9116',
  },
  {
    org: 'CISA',
    title: 'Coordinated Vulnerability Disclosure process',
    url: 'https://www.cisa.gov/coordinated-vulnerability-disclosure-process',
  },
  { org: 'MITRE', title: 'CWE: Common Weakness Enumeration', url: 'https://cwe.mitre.org/' },
  { org: 'MITRE', title: 'ATT&CK for ICS matrix', url: 'https://attack.mitre.org/matrices/ics/' },
  {
    org: 'NIST',
    title: 'SP 800-30 Rev. 1 Guide for Conducting Risk Assessments',
    url: 'https://csrc.nist.gov/pubs/sp/800/30/r1/final',
  },
];
