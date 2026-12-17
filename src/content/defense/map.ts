// The Embedded Defense map: the course's core focus, its seven domains, and where each topic is taught.
// Lesson and lab ids refer to any section. tests/defense.test.mjs checks that every id exists.

export const DEFINITION = `**Embedded Defense** means applying cybersecurity principles, secure engineering practices and defensive security techniques to embedded systems and to the hardware and software around them. It has two aims. The first is to understand how embedded systems are attacked and where their vulnerabilities come from. The second is to build the technical knowledge you need to prevent, detect, investigate, contain and mitigate those threats.`;

// Each domain lists its lessons in three tiers, which the course keeps distinct:
//   base   - embedded systems fundamentals the domain rests on (no security content is forced into these)
//   apply  - where those fundamentals become security-relevant
//   defend - specialised defensive techniques
/** The keys of a domain that hold unit ids, in the order the map shows them. */
export type Tier = 'base' | 'apply' | 'defend';
/** One of the seven domains of the map. Each tier is a list of lesson and lab ids from any section. */
export interface Domain extends Record<Tier, string[]> {
  id: string;
  title: string;
  summary: string;
  covers: string[];
}

export const TIERS: [Tier, string][] = [
  ['base', 'Fundamentals it rests on'],
  ['apply', 'Where it becomes a security question'],
  ['defend', 'Defensive techniques'],
];

export const DOMAINS: Domain[] = [
  {
    id: 'hardware',
    title: 'Hardware security',
    summary:
      'What the silicon and the board give you to build on, and what an attacker can reach once they are holding the device.',
    covers: [
      'Microcontroller and processor security features',
      'Secure boot, hardware roots of trust and trusted execution environments',
      'Debug interface security (JTAG, SWD, UART)',
      'Physical tampering, fault injection and side-channel awareness',
      'Hardware trust boundaries and component-level attack surfaces',
    ],
    base: [
      'mcu-what-is-mcu',
      'mcu-memory-types',
      'mcu-boot',
      'mcu-clocks',
      'mcu-cortex-m',
      'mcu-riscv',
      'dbg-jtag-swd',
      'dbg-uart-recon',
    ],
    apply: [
      'sec-a-secure-boot',
      'sec-a-key-management',
      'sec-a-data-at-rest',
      'sec-a-debug-memory-protection',
      'ectf-plat-compare',
    ],
    defend: [
      'def-a-roots-of-trust',
      'def-a-tee',
      'def-a-board-surface',
      'sec-b-side-channels',
      'sec-b-fault-injection',
      'sec-b-physical',
    ],
  },
  {
    id: 'firmware',
    title: 'Firmware security',
    summary:
      'How firmware gets built, read back, analysed, verified and replaced, and the implementation mistakes that can undo all of that.',
    covers: [
      'Firmware architecture, development and analysis',
      'Secure boot and firmware integrity verification',
      'Firmware extraction, reverse engineering and vulnerability analysis',
      'Secure updates, rollback protection and recovery',
      'Memory safety, buffer overflows and insecure implementation practices',
    ],
    base: [
      'mcu-memory-map-linker',
      'mcu-stack-heap-endian',
      'ec-pointers',
      'ec-pointer-arithmetic',
      'fw-buffers',
      'fw-stack',
      'fw-arch',
      'fw-build',
      'dbg-formats-elf',
    ],
    apply: [
      'ec-defensive-c',
      'sec-b-memory-safety',
      'sec-b-integer-overflow',
      'dbg-extraction',
      'dbg-static-analysis',
      'dbg-boot-analysis',
    ],
    defend: [
      'sec-a-secure-boot',
      'sec-a-secure-update',
      'sec-b-boot-update-debug',
      'def-d-safe-hardening',
      'dbg-lab-firmware-analysis',
      'cap-4',
    ],
  },
  {
    id: 'os',
    title: 'Embedded operating system security',
    summary: 'How an RTOS or embedded Linux keeps the parts of a system apart, and the ways that separation fails.',
    covers: [
      'RTOS and embedded Linux security',
      'Process isolation, memory protection and privilege separation',
      'Secure configuration, access control and hardening',
      'Kernel and driver vulnerabilities',
      'Authentication, authorization and privilege-escalation prevention',
    ],
    base: ['rtos-freertos-arch', 'rtos-task-sched', 'rtos-context-switch', 'rtos-races', 'rtos-queues-sems'],
    apply: ['sec-a-debug-memory-protection', 'sec-b-authentication'],
    defend: ['def-b-rtos-isolation', 'def-b-linux-hardening', 'def-b-kernel-privesc'],
  },
  {
    id: 'comms',
    title: 'Communication and network security',
    summary:
      'Every wire and radio the device uses, what someone can observe or forge on each one, and how you protect what crosses it.',
    covers: [
      'UART, SPI, I2C, CAN, USB, Ethernet, Bluetooth, Wi-Fi and other interfaces',
      'Secure communication protocols and encryption',
      'Protection against spoofing, replay, interception and manipulation',
      'Network segmentation and device isolation',
      'Exposed services and insecure interfaces',
    ],
    base: [
      'proto-uart',
      'proto-i2c',
      'proto-spi',
      'proto-can',
      'proto-usb',
      'proto-framing',
      'proto-crc',
      'esp-l-wireless',
    ],
    apply: ['sec-a-crypto-blocks', 'sec-b-replay', 'sec-b-authentication'],
    defend: [
      'def-c-wired-buses',
      'def-c-secure-channels',
      'def-c-wireless',
      'def-c-exposure-segmentation',
      'ectf-sc-fieldbus',
    ],
  },
  {
    id: 'supply',
    title: 'Secure development and supply chain',
    summary:
      'Everything that happens before the device exists: the code you write, the code you inherit from others, and the path that takes a commit to a signed image.',
    covers: [
      'Secure coding practices for C, C++ and embedded development',
      'Dependency and third-party component security',
      'Software and hardware provenance',
      'Vulnerability management and patching',
      'Reproducible builds, code signing and software integrity',
    ],
    base: ['fnd-toolchains', 'fnd-tools', 'fw-cross', 'fw-testing'],
    apply: ['ec-defensive-c', 'sec-a-security-lifecycle', 'ectf-prep-builds'],
    defend: ['def-d-dependencies', 'def-d-release-integrity', 'def-d-vuln-management'],
  },
  {
    id: 'analysis',
    title: 'Threat modelling and defensive analysis',
    summary:
      'How you decide what matters: who attacks, through which entry point, to reach which asset, and which control is worth what it costs.',
    covers: [
      'Assets, trust boundaries, entry points and attack surfaces',
      'Realistic attacker capabilities and objectives',
      'Vulnerabilities and their impact',
      'Mapping attack techniques to defensive controls',
      'Prioritising mitigations by risk and system constraints',
    ],
    base: ['sec-a-threat-model'],
    apply: ['ectf-prep-architecture', 'ectf-prep-review', 'def-a-board-surface'],
    defend: ['def-d-attack-to-control', 'def-d-safe-hardening', 'cap-6'],
  },
  {
    id: 'response',
    title: 'Monitoring, detection and incident response',
    summary:
      'How you find out that a device was attacked, work out what happened, and get it back to a state you can trust.',
    covers: [
      'Embedded logging and telemetry',
      'Detecting unauthorized firmware changes and anomalous behaviour',
      'Device integrity monitoring',
      'Compromise investigation and forensic analysis',
      'Recovery, containment and secure restoration',
    ],
    base: ['dbg-postmortem', 'mcu-timers-watchdog', 'esp-l-debug'],
    apply: ['dbg-extraction', 'dbg-static-analysis'],
    defend: [
      'def-e-logging-telemetry',
      'def-e-integrity-monitoring',
      'def-e-incident-response',
      'def-e-lab-investigate',
    ],
  },
];
