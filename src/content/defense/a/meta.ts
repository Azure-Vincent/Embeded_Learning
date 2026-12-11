// Skills, glossary, troubleshooting and references for Defense in Depth part A (hardware security).

import type { GlossaryTerm, Reference, Skill, TroubleshootingEntry } from '../../../core/types.ts';

export const skills: Skill[] = [
  {
    id: 'def-a-rot-inventory',
    name: 'Identify each root of trust in a design and state what it is trusted for and what it leaves unprotected',
    track: 'security',
  },
  {
    id: 'def-a-rot-select',
    name: 'Choose between MCU-internal features, a secure element and a TPM for a product and justify the choice from its threat model',
    track: 'security',
  },
  {
    id: 'def-a-lifecycle',
    name: 'Define device lifecycle states and transitions so that no state grants both debug access and device secrets',
    track: 'security',
  },
  {
    id: 'def-a-tee-partition',
    name: 'Decide which functions belong in the secure world of a two-world design and keep the trusted side small',
    track: 'security',
  },
  {
    id: 'def-a-secure-api-review',
    name: 'Review a secure-world entry function for confused-deputy, double-fetch and state-leak flaws',
    track: 'security',
  },
  {
    id: 'def-a-ns-pointer-check',
    name: 'Write a wrap-free range check for pointers and lengths passed across an isolation boundary',
    track: 'security',
  },
  {
    id: 'def-a-board-enumerate',
    name: 'Enumerate the hardware attack surface of a board from its component list and block diagram',
    track: 'security',
  },
  {
    id: 'def-a-board-boundary',
    name: 'Draw hardware trust boundaries around packages and identify every net that crosses them',
    track: 'security',
  },
  {
    id: 'def-a-board-controls',
    name: 'Assign lock, authenticate, encrypt, detect or accept to each surface item, with a verification for each',
    track: 'security',
  },
];

export const glossary: GlossaryTerm[] = [
  {
    term: 'TPM',
    def: 'Trusted Platform Module. A security chip (or a firmware implementation inside a trusted execution environment) with the standard command set of the TCG TPM 2.0 specification: protected keys, platform configuration registers, sealing and signed quotes. A discrete TPM is reached over SPI or I2C; that bus and the reset line need protection.',
  },
  {
    term: 'Platform configuration register',
    def: 'PCR. A register in a TPM that cannot be written directly, only *extended*: the new value is the hash of the old value concatenated with a measurement. The final value depends on every measurement and their order, so it summarises what was loaded during boot.',
  },
  {
    term: 'Measured boot',
    def: 'Each boot stage hashes the next and records the digest in a protected register before running it. Unlike verified (secure) boot it does not stop a bad image; it produces a record that sealing or a remote verifier can act on. Many products use both.',
  },
  {
    term: 'Attestation',
    def: "Evidence about a device's identity and software state, signed by a key that the measured software cannot use or forge, so that a remote verifier can decide whether to trust the device.",
  },
  {
    term: 'Lifecycle state',
    def: 'A fuse-backed value that tells the boot ROM and firmware which phase of life the device is in (for example manufacturing, secured, returned for analysis, decommissioned) and therefore which rules apply to debug access and device secrets. Transitions go forward only. State names and transitions are chip-specific.',
  },
  {
    term: 'Hardware unique key',
    def: 'HUK. A secret that differs on every chip and that hardware lets software use (usually to derive other keys) but not read. It may be injected at the factory, generated on the chip, or reconstructed by a PUF.',
  },
  {
    term: 'PUF',
    def: 'Physically unclonable function. A circuit that derives a device-unique value from uncontrolled manufacturing variation, reconstructed at each power-up with the aid of stored helper data, so that no key is stored while the chip is unpowered.',
  },
  {
    term: 'Trusted execution environment',
    def: 'TEE. An execution context that hardware isolates from the main software stack, so that the code and data inside keep their confidentiality and integrity when the main operating system or RTOS is compromised. It defends against software adversaries; physical resistance is that of the host chip.',
  },
  {
    term: 'SAU',
    def: "Security attribution unit. On Armv8-M processors with the Security Extension, the programmable unit with which secure boot code marks address regions as Secure, Non-secure callable or Non-secure. It is combined with the chip designer's fixed IDAU (implementation defined attribution unit), and the more secure result applies.",
  },
  {
    term: 'Non-secure callable region',
    def: 'NSC. On Armv8-M, secure memory that is additionally allowed to contain entry points for calls from the Non-secure state. A call from non-secure code must land on a secure gateway instruction in such a region; it should hold only the entry veneers generated by the toolchain.',
  },
  {
    term: 'PMP',
    def: 'Physical memory protection. The RISC-V mechanism by which machine-mode software grants read, write and execute permission over address ranges to lower-privilege modes. A locked entry also binds machine mode and cannot be changed until reset.',
  },
  {
    term: 'Double fetch',
    def: 'Reading the same caller-controlled memory more than once across a privilege or isolation boundary, so that the value checked and the value used can differ. A form of time-of-check to time-of-use race (CWE-367). The fix is to copy once and use the copy.',
  },
  {
    term: 'Interposer',
    def: 'A device inserted into a connection between two components that passes traffic through while observing, altering or replacing selected parts of it. The hardware form of a man-in-the-middle.',
  },
];

export const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: 'A key written to fuses or a key store during provisioning can be read back by application code',
    area: 'Roots of trust',
    causes:
      'The read-protect bit for that key block was not set, was set in the wrong order, or the key was written to a general-purpose block that has no hardware-only use mode.',
    fix: "Check the chip's security manual for the read-protection mechanism of that block and add it to the provisioning script. Add a production-line test that attempts the read and expects failure. Units already provisioned with a readable key need that key treated as exposed.",
  },
  {
    symptom: 'Keys generated on first boot look random but several units share values or patterns',
    area: 'Roots of trust',
    causes:
      'The random number generator was read before its entropy source was running (a required clock or radio was off), or the health-test status was ignored.',
    fix: "Read the generator's preconditions in the reference manual, enable what it needs before the first read, check the status flags, and make a health-test failure abort key generation. Draw keys from the vendor's DRBG API, not the raw register.",
  },
  {
    symptom: 'The non-secure application takes a fault as soon as it calls a secure service',
    area: 'Isolation',
    causes:
      'The call did not land on a gateway veneer in non-secure callable memory: the non-secure image was linked against a stale import library, the NSC region is not attributed as callable, or the entry function lacks the entry attribute.',
    fix: 'Rebuild the secure image, relink the non-secure image against the fresh import library, and compare the attribution configuration with the secure linker script. The fault status registers on the secure side identify the cause; see the Armv8-M Architecture Reference Manual.',
  },
  {
    symptom: 'A secure service returns an error for a buffer that the non-secure task owns',
    area: 'Isolation',
    causes:
      'The address-range check also consults the non-secure MPU, and the calling task is unprivileged without access to that buffer; or the buffer straddles the end of a region.',
    fix: "Confirm which flags the range check uses and whether the caller's MPU configuration grants the access. Do not weaken the check; fix the buffer placement or the task's MPU regions.",
  },
  {
    symptom: 'Stored parameters revert, or the device loads safe defaults after every power cut',
    area: 'Board surface',
    causes:
      'The authenticated parameter record and its version counter are updated in an order that is not safe against interruption, so a power loss leaves a record whose version or MAC does not match.',
    fix: 'Write the new record to a second slot, verify it, then advance the counter, following the interruption-safe sequence from the Secure update lesson. Test by cutting power at each step on a development unit.',
  },
];

export const refs: Reference[] = [
  {
    org: 'NIST',
    title: 'SP 800-193: Platform Firmware Resiliency Guidelines',
    url: 'https://csrc.nist.gov/pubs/sp/800/193/final',
  },
  {
    org: 'NIST',
    title: 'SP 800-90B: Recommendation for the Entropy Sources Used for Random Bit Generation',
    url: 'https://csrc.nist.gov/pubs/sp/800/90/b/final',
  },
  {
    org: 'Trusted Computing Group',
    title: 'TPM 2.0 Library specification',
    url: 'https://trustedcomputinggroup.org/resource/tpm-library-specification/',
  },
  {
    org: 'Trusted Computing Group',
    title: 'DICE architectures',
    url: 'https://trustedcomputinggroup.org/work-groups/dice-architectures/',
  },
  {
    org: 'Arm',
    title: 'Armv8-M Architecture Reference Manual (DDI 0553)',
    url: 'https://developer.arm.com/documentation/ddi0553/latest',
  },
  {
    org: 'Arm',
    title: 'TrustZone technology for Armv8-M Architecture',
    url: 'https://developer.arm.com/documentation/100690/latest',
  },
  {
    org: 'Arm',
    title: 'Arm C Language Extensions (includes the CMSE toolchain requirements)',
    url: 'https://arm-software.github.io/acle/',
  },
  {
    org: 'TrustedFirmware.org',
    title: 'Trusted Firmware-M documentation',
    url: 'https://trustedfirmware-m.readthedocs.io/',
  },
  { org: 'PSA Certified', title: 'PSA Certified security model and APIs', url: 'https://www.psacertified.org/' },
  {
    org: 'RISC-V International',
    title: 'RISC-V ISA manual (privileged architecture)',
    url: 'https://github.com/riscv/riscv-isa-manual',
  },
  { org: 'MITRE', title: 'EMB3D threat model for embedded devices', url: 'https://emb3d.mitre.org/' },
];
