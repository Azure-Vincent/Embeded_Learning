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
    def: `Trusted Platform Module. It's a security chip, or a firmware implementation inside a trusted execution environment, that offers the standard command set of the TCG TPM 2.0 specification. That command set gives you protected keys, platform configuration registers, sealing and signed quotes. The host reaches a discrete TPM over SPI or I2C, so you need to protect that bus and the reset line.`,
  },
  {
    term: 'Platform configuration register',
    def: `PCR. A register in a TPM that you can't write directly. You can only *extend* it, which sets the new value to the hash of the old value concatenated with a measurement. The final value depends on every measurement and on the order they came in, so it summarises what was loaded during boot.`,
  },
  {
    term: 'Measured boot',
    def: `A boot process in which each stage hashes the next one and records the digest in a protected register before running it. Verified (secure) boot stops a bad image. Measured boot doesn't stop it. What it gives you is a record that sealing or a remote verifier can act on. Many products use both.`,
  },
  {
    term: 'Attestation',
    def: `Evidence about a device's identity and software state. It's signed by a key that the measured software can't use or forge, and that's what lets a remote verifier decide whether to trust the device.`,
  },
  {
    term: 'Lifecycle state',
    def: `A fuse-backed value that tells the boot ROM and the firmware which phase of life the device is in, for example manufacturing, secured, returned for analysis or decommissioned. The phase decides which rules apply to debug access and device secrets. Transitions go forward only. The state names and the transitions are chip-specific.`,
  },
  {
    term: 'Hardware unique key',
    def: `HUK. A secret that is different on every chip. The hardware lets software use it, usually to derive other keys, but doesn't let software read it. It may be injected at the factory, generated on the chip, or reconstructed by a PUF.`,
  },
  {
    term: 'PUF',
    def: `Physically unclonable function. A circuit that derives a device-unique value from uncontrolled manufacturing variation. It reconstructs that value at each power-up with the aid of stored helper data, so no key is stored while the chip is unpowered.`,
  },
  {
    term: 'Trusted execution environment',
    def: `TEE. An execution context that the hardware isolates from the main software stack. The code and data inside it keep their confidentiality and integrity when the main operating system or RTOS is compromised. A TEE defends against software adversaries. Its physical resistance is that of the host chip.`,
  },
  {
    term: 'SAU',
    def: `Security attribution unit. On Armv8-M processors with the Security Extension, this is the programmable unit that secure boot code uses to mark address regions as Secure, Non-secure callable or Non-secure. The processor combines its result with the chip designer's fixed IDAU (implementation defined attribution unit), and the more secure of the two results applies.`,
  },
  {
    term: 'Non-secure callable region',
    def: `NSC. On Armv8-M, this is secure memory that is additionally allowed to contain entry points for calls from the Non-secure state. A call from non-secure code must land on a secure gateway instruction in such a region. The region should hold only the entry veneers that the toolchain generates.`,
  },
  {
    term: 'PMP',
    def: `Physical memory protection. It's the RISC-V mechanism that machine-mode software uses to grant read, write and execute permission over address ranges to the lower-privilege modes. A locked entry binds machine mode as well, and it can't be changed until reset.`,
  },
  {
    term: 'Double fetch',
    def: `Reading the same caller-controlled memory more than once across a privilege or isolation boundary. The caller can change it between the reads, so the value you checked and the value you use can differ. It's a form of time-of-check to time-of-use race (CWE-367). The fix is to copy once and use the copy.`,
  },
  {
    term: 'Interposer',
    def: `A device inserted into a connection between two components. It passes traffic through, and while it does so it observes, alters or replaces selected parts of that traffic. It's the hardware form of a man-in-the-middle.`,
  },
];

export const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: 'You wrote a key to fuses or a key store during provisioning, and application code can read it back',
    area: 'Roots of trust',
    causes: `There are three likely causes. The read-protect bit for that key block wasn't set. Or it was set in the wrong order. Or the key was written to a general-purpose block that has no hardware-only use mode.`,
    fix: `Look up the read-protection mechanism for that block in the chip's security manual, and add it to the provisioning script. Then add a production-line test that attempts the read and expects it to fail. For units that were already provisioned with a readable key, treat that key as exposed.`,
  },
  {
    symptom: 'The keys generated on first boot look random, but several units share values or patterns',
    area: 'Roots of trust',
    causes: `The firmware read the random number generator before its entropy source was running, because a clock or radio it requires was off. Or the firmware ignored the health-test status.`,
    fix: `Read the generator's preconditions in the reference manual, and enable what it needs before the first read. Check the status flags, and make a health-test failure abort key generation. Draw keys from the vendor's DRBG API and leave the raw register alone.`,
  },
  {
    symptom: 'The non-secure application takes a fault as soon as it calls a secure service',
    area: 'Isolation',
    causes: `The call didn't land on a gateway veneer in non-secure callable memory. That happens for one of three reasons: the non-secure image was linked against a stale import library, the NSC region isn't attributed as callable, or the entry function lacks the entry attribute.`,
    fix: `Rebuild the secure image, then relink the non-secure image against the fresh import library. Compare the attribution configuration with the secure linker script. The fault status registers on the secure side identify the cause. See the Armv8-M Architecture Reference Manual for those registers.`,
  },
  {
    symptom: 'A secure service returns an error for a buffer that the non-secure task owns',
    area: 'Isolation',
    causes: `The address-range check also consults the non-secure MPU, and the calling task is unprivileged and has no access to that buffer. The other possibility is that the buffer straddles the end of a region.`,
    fix: `Confirm which flags the range check uses, and whether the caller's MPU configuration grants the access. Do not weaken the check. Fix the buffer placement or the task's MPU regions.`,
  },
  {
    symptom: 'Stored parameters revert, or the device loads safe defaults after every power cut',
    area: 'Board surface',
    causes: `The firmware updates the authenticated parameter record and its version counter in an order that isn't safe against interruption. So when power is lost partway through, it leaves a record whose version or MAC doesn't match.`,
    fix: `Write the new record to a second slot, verify it, and only then advance the counter. That's the interruption-safe sequence from the Secure update lesson. To test it, cut power at each step on a development unit.`,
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
