// Skills, glossary, troubleshooting and references for the weakness-class half of the security section.

import type { GlossaryTerm, Reference, Skill, TroubleshootingEntry } from '../../../core/types.ts';

export const skills: Skill[] = [
  {
    id: 'sec-b-find-overflow',
    name: 'Find an out-of-bounds write in a C function and state its consequence from the memory layout',
    track: 'security',
  },
  {
    id: 'sec-b-bounded-copy',
    name: 'Write bounded copy and line-receive routines that reject oversized input',
    track: 'security',
  },
  {
    id: 'sec-b-sanitizer-tests',
    name: 'Prove a memory-safety fix with boundary tests in a host build under AddressSanitizer and UBSan',
    track: 'security',
  },
  {
    id: 'sec-b-safe-length',
    name: 'Write length and size checks that cannot wrap, and choose boundary values that expose wraparound',
    track: 'security',
  },
  {
    id: 'sec-b-auth-review',
    name: 'Review an authentication path for shared secrets, leftover factory features, logic errors and missing rate limits',
    track: 'security',
  },
  {
    id: 'sec-b-constant-time',
    name: 'Compare secrets in constant time and explain what the comparison time would otherwise reveal',
    track: 'security',
  },
  {
    id: 'sec-b-freshness',
    name: 'Add a counter or challenge–response freshness check in the correct order relative to MAC verification',
    track: 'security',
  },
  {
    id: 'sec-b-protocol-review',
    name: 'Decide which frame fields a MAC must cover and identify downgrade paths in a protocol',
    track: 'security',
  },
  {
    id: 'sec-b-update-review',
    name: 'Review a bootloader and update path for unauthenticated images, rollback and open service interfaces',
    track: 'security',
  },
  {
    id: 'sec-b-debug-lockdown',
    name: "List a product's debug and service interfaces and specify how each is closed and verified for production",
    track: 'security',
  },
  {
    id: 'sec-b-side-channel',
    name: 'Identify secret-dependent timing in code and plan a measurement that would detect a leak',
    track: 'security',
  },
  {
    id: 'sec-b-fault-hardening',
    name: 'Recognise code that fails open under a single skipped instruction and harden it with redundant, fail-closed checks',
    track: 'security',
  },
  {
    id: 'sec-b-physical-threats',
    name: 'Extend a threat model with physical-access adversaries and choose proportionate tamper countermeasures',
    track: 'security',
  },
  {
    id: 'sec-b-security-review',
    name: 'Write security review findings with class, consequence, fix and test, and verify each fix',
    track: 'security',
  },
];

export const glossary: GlossaryTerm[] = [
  {
    term: 'Buffer overflow',
    def: 'A write or read that goes past the end of the memory an object owns. In C nothing checks the bound for you, so the neighbouring object gets overwritten or disclosed. Catalogued as CWE-120, CWE-787 and CWE-125.',
  },
  {
    term: 'Undefined behaviour',
    def: 'Something a program does for which the C standard imposes no requirements, such as an out-of-bounds access, a signed overflow or a use after free. The compiler is allowed to assume it never happens. That means a check which only matters after it has happened can be optimised away.',
  },
  {
    term: 'Stack canary',
    def: "A guard value that the compiler places between a function's local arrays and its saved registers, and checks before the function returns (`-fstack-protector-*`). It detects a linear overflow after the fact. It doesn't prevent the write.",
  },
  {
    term: 'AddressSanitizer',
    def: 'A compiler instrumentation (`-fsanitize=address`, "ASan" for short) that surrounds objects with poisoned red zones and stops at the first out-of-bounds or use-after-free access. You use it on host builds of your firmware logic. It can\'t see an overflow between the fields of one struct.',
  },
  {
    term: 'UndefinedBehaviorSanitizer',
    def: 'A compiler instrumentation (`-fsanitize=undefined`, "UBSan" for short) that reports undefined behaviour at run time: signed overflow, invalid shifts, out-of-range array indices, misaligned access. Unsigned wraparound is defined behaviour, so it isn\'t reported by default.',
  },
  {
    term: 'Red zone',
    def: 'Poisoned memory that a sanitizer places around an object. If the program touches it at all, the sanitizer reports an error.',
  },
  {
    term: 'MPU',
    def: 'Memory protection unit. This is hardware in Cortex-M cores that enforces access permissions (read, write, execute, privileged-only) on a small number of address regions. It does nothing until your firmware configures it.',
  },
  {
    term: 'Off-by-one',
    def: 'A bound that is wrong by exactly one element. Typically someone wrote `<=` where `<` was needed, or forgot the string terminator. It is the most common form of buffer overflow.',
  },
  {
    term: 'Integer promotion',
    def: "The C rule that operands narrower than `int` are converted to `int` before any arithmetic. Because of it, 8-bit and 16-bit additions don't wrap until the result is stored back into a narrow type.",
  },
  {
    term: 'Wraparound',
    def: "What you get when the result of unsigned arithmetic doesn't fit its type: the value is reduced modulo 2ⁿ. This is defined behaviour. It becomes a defect when the wrapped value is used as a length or a size. CWE-190.",
  },
  {
    term: 'Integer underflow',
    def: "A subtraction whose true result is below the type's minimum. For unsigned types, `small - large` wraps round to a very large value. CWE-191.",
  },
  {
    term: 'Checked arithmetic',
    def: "Arithmetic that tells you when the exact result doesn't fit. Examples are `__builtin_add_overflow` in GCC and Clang, and `ckd_add` from C23's `<stdckdint.h>`.",
  },
  {
    term: 'Authentication',
    def: 'Establishing who or what is on the other end of an interface. It comes before deciding what that party is allowed to do, which is called authorisation.',
  },
  {
    term: 'Hard-coded credential',
    def: 'A password, PIN or key embedded in the firmware image. Because it is in the image, it is identical on every unit, and anyone who obtains the image can read it. CWE-798.',
  },
  {
    term: 'Back door',
    def: 'A path that reaches protected functionality without going through the normal check. In embedded products it is most often a factory or debug feature that was left in the release build. CWE-489, CWE-912.',
  },
  {
    term: 'Rate limiting',
    def: 'Putting a bound on the number of authentication attempts per unit time, by a delay or a lockout. For it to work, it must persist across resets, and the attempt must be recorded before the comparison runs. CWE-307.',
  },
  {
    term: 'Fail closed',
    def: 'Designing a check so that every error, unexpected value or skipped step ends in the denied or safe state. The opposite is fail open, where access is granted when something goes wrong.',
  },
  {
    term: 'Constant-time code',
    def: 'Code whose sequence of instructions and memory accesses doesn\'t depend on secret values, so how long it takes tells an observer nothing about them. The name is a little misleading: it doesn\'t mean "fast" or "always exactly the same number of nanoseconds".',
  },
  {
    term: 'Message authentication code',
    def: "A short tag computed from a message and a secret key (HMAC and CMAC are examples). A valid tag shows that someone holding the key produced exactly these bytes. It doesn't show when they did.",
  },
  {
    term: 'Freshness',
    def: 'The property that a message was generated for the current exchange and has not been accepted before. You get it from a counter, a nonce or a trusted timestamp, and that value has to be authenticated together with the message.',
  },
  {
    term: 'Replay attack',
    def: 'Sending a previously recorded genuine message again, so that the receiver acts on it a second time. CWE-294.',
  },
  {
    term: 'Nonce',
    def: 'A number used once. In challenge-response the verifier chooses it, and the response is only valid for that nonce. It must not repeat for the life of the key.',
  },
  {
    term: 'Challenge–response',
    def: 'An authentication exchange in which the verifier sends a fresh nonce and the prover returns a MAC or signature over it. That proves the prover holds the key, and nothing that was sent can be reused.',
  },
  {
    term: 'Downgrade attack',
    def: 'Causing a device to use an older, weaker protocol version, algorithm or firmware that it still accepts. For protocols this is CWE-757. For firmware, see Rollback.',
  },
  {
    term: 'Rollback',
    def: 'Installing an older, genuinely signed firmware version in order to bring back a defect that a later version fixed. You prevent it with a minimum-version value that only ever increases, held in storage that an update cannot rewrite.',
  },
  {
    term: 'Anti-rollback counter',
    def: 'A monotonic value (one that only goes up) that records the lowest firmware version the device will run. It usually lives in one-time-programmable fuses or protected flash.',
  },
  {
    term: 'Readout protection',
    def: 'A chip configuration that stops the debug port or the ROM bootloader from reading flash. Its name and its strength differ from vendor to vendor. Some settings can only be reversed with a mass erase, and some are permanent.',
  },
  {
    term: 'Serial bootloader',
    def: 'Code, often in ROM, that accepts firmware over UART, USB or another interface when the chip is reset with particular pins or settings. For production you have to decide whether it stays enabled, is authenticated, or is disabled.',
  },
  {
    term: 'Side channel',
    def: 'Information that leaks through how a computation is carried out (how long it takes, how much power it draws, what it emits electromagnetically), as opposed to through its inputs and outputs.',
  },
  {
    term: 'Timing side channel',
    def: 'A side channel in which the execution time depends on a secret. A comparison that stops at the first wrong byte is one example. CWE-208.',
  },
  {
    term: 'Power analysis',
    def: "Inferring a device's internal data from its supply current. Simple power analysis reads one trace by eye. Differential and correlation analysis combine many traces statistically to recover key bytes.",
  },
  {
    term: 'Hamming weight',
    def: 'The number of 1 bits in a value. It is a common first-order model of how much power a register consumes when it is loaded, and it is used to explain why power correlates with data.',
  },
  {
    term: 'Masking',
    def: 'A side-channel countermeasure that splits each secret value into random shares. As a result, no single intermediate value in the computation depends on the secret alone.',
  },
  {
    term: 'Fault injection',
    def: 'Deliberately disturbing a device for a very short time so that an instruction or a data value is corrupted. The disturbance can be to its supply voltage, its clock or its electromagnetic environment, or it can be light on a decapsulated chip. CWE-1247, CWE-1319.',
  },
  {
    term: 'Glitch',
    def: 'A brief, intentional disturbance of the supply voltage or the clock, used for fault injection.',
  },
  {
    term: 'EMFI',
    def: 'Electromagnetic fault injection. A fault is induced with a short, localised electromagnetic pulse from a small coil near the chip, with no electrical contact.',
  },
  {
    term: 'Brown-out detector',
    def: 'An on-chip circuit that resets the MCU when the supply falls below a threshold. It is intended for power-down safety. It also catches slow or wide supply disturbances, but not necessarily very short ones.',
  },
  {
    term: 'Tamper evidence',
    def: 'Features that make physical interference visible afterwards, such as seals, labels and enclosure designs that break. They support detection and audit. They prevent nothing.',
  },
  {
    term: 'Tamper response',
    def: 'An active reaction to detected interference. Most often the device erases keys held in battery-backed memory when a switch, mesh or sensor trips.',
  },
  {
    term: 'Secure element',
    def: 'A separate chip designed to hold keys and perform cryptographic operations, with countermeasures against side-channel, fault and invasive attacks. The keys are used inside it and are never exported.',
  },
  {
    term: 'Zeroisation',
    def: 'Deliberately overwriting key material when it is no longer needed or when tampering is detected. It has to be done in a way the compiler cannot optimise away.',
  },
  {
    term: 'Chip-off',
    def: 'Removing a memory chip from a board to read it in an external programmer. This is the reason you must assume data in external flash is readable unless it is encrypted with a key held elsewhere.',
  },
  {
    term: 'CWE',
    def: "Common Weakness Enumeration, MITRE's catalogue of software and hardware weakness types. Each type has a number (for example CWE-120), which gives you a shared vocabulary for review findings.",
  },
];

export const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: 'The device resets or behaves oddly, but only when it receives a long line or a large packet',
    area: 'Memory safety',
    causes:
      'A receive routine is writing past the end of its buffer. Which neighbour gets corrupted differs between builds, so the symptom moves around when you change unrelated code.',
    fix: 'Reproduce it in a host build of the parser under `-fsanitize=address,undefined`. Then add a length check before the write, and boundary tests at size−1, size and size+1.',
  },
  {
    symptom: 'ASan reports nothing, yet a field next to a buffer changes',
    area: 'Memory safety',
    causes:
      "The overflow stays inside one struct, or inside one array of structs. AddressSanitizer checks the boundaries of objects. It doesn't check the boundaries between fields.",
    fix: "In the test, assert on the neighbouring field and on the return code. UBSan's bounds check (`-fsanitize=bounds`, part of `undefined`) does catch direct array indexing past a fixed-size member, but it doesn't catch `memcpy`.",
  },
  {
    symptom: 'The linker reports an undefined reference to `__stack_chk_guard` or `__stack_chk_fail`',
    area: 'Memory safety',
    causes:
      "You enabled `-fstack-protector-*` on a bare-metal build, and its C library doesn't supply the guard variable and the handler.",
    fix: "Define both in your firmware. Initialise the guard early in start-up (from a TRNG if you have one), and make the handler log and reset. Check your toolchain's documentation for the types it expects.",
  },
  {
    symptom: 'A bounds check exists, but a large offset still gets through',
    area: 'Integer handling',
    causes:
      'The sum or product in the check wrapped round in a narrow or unsigned type, or a signed length was negative.',
    fix: 'Do the arithmetic in `size_t`. Test `offset <= size` first, and then `len <= size - offset`. Build the file with `-Wconversion -Wsign-conversion`.',
  },
  {
    symptom: 'UBSan reports "signed integer overflow" in code that only uses `uint16_t`',
    area: 'Integer handling',
    causes:
      'This is integer promotion at work. The `uint16_t` operands became `int`, and the product or the shifted value went above `INT_MAX`.',
    fix: 'Cast one operand to `uint32_t` (or `size_t`) before you multiply or shift.',
  },
  {
    symptom: 'A check such as `if (a + b < a)` works in debug builds and is ignored at `-O2`',
    area: 'Integer handling',
    causes:
      'The operands are signed, and signed overflow is undefined. So the compiler assumed it cannot happen and removed the test.',
    fix: 'Test before the operation (`b > INT_MAX - a`), or use `__builtin_add_overflow`.',
  },
  {
    symptom: 'The login accepts an empty line or a single correct character',
    area: 'Authentication',
    causes:
      'Either the comparison length comes from the input (`strncmp(in, pin, strlen(in))`), or the result variable starts out as "allowed".',
    fix: "Compare a fixed length that comes from the verifier's side, and initialise the result to denied. Then add negative tests for empty, short and over-long input.",
  },
  {
    symptom: 'The PIN lockout can be bypassed by resetting or power-cycling the device',
    area: 'Authentication',
    causes:
      'Either the failure counter is in RAM, or it is written to non-volatile memory only after a failed comparison. The second case leaves a window in which power can be removed.',
    fix: 'Record the attempt in non-volatile memory before you compare, and clear it only on success. To test it, cut power immediately after sending a wrong PIN.',
  },
  {
    symptom: 'The release firmware still answers a factory or debug command',
    area: 'Authentication',
    causes:
      'Either the command was hidden from help but left in the dispatch table, or the factory build flag is set in the release configuration.',
    fix: 'Compile the command out with the preprocessor, add an `#error` for the forbidden flag combination, and grep the release binary for factory strings in CI.',
  },
  {
    symptom: 'A genuine remote stops working after someone transmits garbage',
    area: 'Protocols',
    causes:
      'The receiver stores the counter from a frame before it has verified the MAC. A forged frame with a large counter has moved the window.',
    fix: 'Verify the MAC first, and update state only for authentic frames. Add a test that sends a forged high counter and then the genuine next frame, which must be accepted.',
  },
  {
    symptom: 'Old recorded messages are accepted again after a battery change',
    area: 'Protocols',
    causes: 'The replay counter or the nonce source is held in RAM, so it restarts from the same value.',
    fix: 'Keep the counter in non-volatile memory, or use challenge-response with a hardware random number generator. Test it across a power cycle.',
  },
  {
    symptom: 'The device accepts a firmware image older than the one it is running',
    area: 'Updates',
    causes:
      'The updater checks the signature but not the version, or it stores the minimum version somewhere an update can rewrite.',
    fix: 'Include the version in the signed data, and compare it with a monotonic minimum held in protected storage. Raise the minimum only after the new image has booted successfully.',
  },
  {
    symptom: 'Flash contents can still be read with a debug probe on a production unit',
    area: 'Debug interfaces',
    causes:
      'Readout protection or debug disable was never applied on the production line, or it is applied by firmware that can be prevented from running.',
    fix: "Make the lock a programmed, verified step of manufacturing. Add an end-of-line test that attempts a debug connection and expects it to fail. Follow the vendor's documentation for the exact option.",
  },
  {
    symptom: 'A "constant-time" compare still shows input-dependent timing on the target',
    area: 'Side channels',
    causes:
      'There are three usual causes. The compiler turned the loop into an early-exit form, a length check returns early, or the work done after the compare (logging, a flash write on failure only) differs between cases.',
    fix: 'Inspect the disassembly at the release optimisation level, make the surrounding path uniform, and then repeat the two-class timing measurement.',
  },
  {
    symptom: 'A redundant security check has no effect in the binary',
    area: 'Fault injection',
    causes: 'The compiler recognised that the second check repeats the first, and removed it.',
    fix: 'Make the second check independent of the first: recompute from the source data, use complementary values, and read through `volatile`. Then confirm in the disassembly that both comparisons and both branches exist.',
  },
  {
    symptom: 'Key bytes remain in RAM after the function that used them has returned',
    area: 'Physical',
    causes:
      'The final `memset` of a local buffer is a dead store (a write nothing reads afterwards), so the compiler optimised it away.',
    fix: 'Clear the buffer through a `volatile` pointer, or use a library function that is specified not to be elided (`memset_s`, or `explicit_bzero` where available). Then check the disassembly.',
  },
];

export const refs: Reference[] = [
  {
    org: 'SEI / Carnegie Mellon',
    title: 'SEI CERT C Coding Standard',
    url: 'https://wiki.sei.cmu.edu/confluence/display/c/SEI+CERT+C+Coding+Standard',
    note: 'Rules used in this section: ARR30-C, ARR38-C, STR31-C, INT30-C, INT31-C, INT32-C, MSC06-C.',
  },
  {
    org: 'MITRE',
    title: 'CWE-120: Buffer Copy without Checking Size of Input ("Classic Buffer Overflow")',
    url: 'https://cwe.mitre.org/data/definitions/120.html',
  },
  { org: 'MITRE', title: 'CWE-787: Out-of-bounds Write', url: 'https://cwe.mitre.org/data/definitions/787.html' },
  { org: 'MITRE', title: 'CWE-125: Out-of-bounds Read', url: 'https://cwe.mitre.org/data/definitions/125.html' },
  {
    org: 'MITRE',
    title: 'CWE-190: Integer Overflow or Wraparound',
    url: 'https://cwe.mitre.org/data/definitions/190.html',
  },
  {
    org: 'MITRE',
    title: 'CWE-208: Observable Timing Discrepancy',
    url: 'https://cwe.mitre.org/data/definitions/208.html',
  },
  { org: 'MITRE', title: 'CWE-287: Improper Authentication', url: 'https://cwe.mitre.org/data/definitions/287.html' },
  {
    org: 'MITRE',
    title: 'CWE-294: Authentication Bypass by Capture-replay',
    url: 'https://cwe.mitre.org/data/definitions/294.html',
  },
  {
    org: 'MITRE',
    title: 'CWE-307: Improper Restriction of Excessive Authentication Attempts',
    url: 'https://cwe.mitre.org/data/definitions/307.html',
  },
  { org: 'MITRE', title: 'CWE-489: Active Debug Code', url: 'https://cwe.mitre.org/data/definitions/489.html' },
  {
    org: 'MITRE',
    title: 'CWE-494: Download of Code Without Integrity Check',
    url: 'https://cwe.mitre.org/data/definitions/494.html',
  },
  {
    org: 'MITRE',
    title: 'CWE-798: Use of Hard-coded Credentials',
    url: 'https://cwe.mitre.org/data/definitions/798.html',
  },
  {
    org: 'MITRE',
    title: 'CWE-1191: On-Chip Debug and Test Interface With Improper Access Control',
    url: 'https://cwe.mitre.org/data/definitions/1191.html',
  },
  {
    org: 'MITRE',
    title: 'CWE-1247: Improper Protection Against Voltage and Clock Glitches',
    url: 'https://cwe.mitre.org/data/definitions/1247.html',
  },
  {
    org: 'MITRE',
    title: 'CWE-1300: Improper Protection of Physical Side Channels',
    url: 'https://cwe.mitre.org/data/definitions/1300.html',
  },
  {
    org: 'MITRE',
    title: 'CWE-1328: Security Version Number Mutable to Older Versions',
    url: 'https://cwe.mitre.org/data/definitions/1328.html',
  },
  {
    org: 'Espressif',
    title: 'Security advisories',
    url: 'https://www.espressif.com/en/support/documents/advisories',
    note: 'Vendor advisory index, including AR2023-005.',
  },
  {
    org: 'Espressif',
    title: 'AR2023-005: Bypassing Secure Boot and Flash Encryption Using EMFI (CVE-2023-35818)',
    url: 'https://www.espressif.com/sites/default/files/advisory_downloads/AR2023-005%20Security%20Advisory%20Concerning%20Bypassing%20Secure%20Boot%20and%20Flash%20Encryption%20Using%20EMFI%20EN.pdf',
    note: 'Applies to ESP32 chip revisions v3.0 and v3.1. There is no immediate mitigation.',
  },
  {
    org: 'Espressif',
    title: 'Security Advisory Concerning Fault Injection and Secure Boot (CVE-2019-15894)',
    url: 'https://www.espressif.com/en/news/Espressif_Security_Advisory_Concerning_Fault_Injection_and_Secure_Boot',
  },
  {
    org: 'Espressif',
    title: 'Security Advisory Concerning Fault Injection and eFuse Protections (CVE-2019-17391)',
    url: 'https://www.espressif.com/en/news/Security_Advisory_Concerning_Fault_Injection_and_eFuse_Protections',
    note: 'ROM checks in the ESP32-D0WD-V3 address this attack. That is not the same as general resistance to fault injection.',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF v6.1 security documentation: vulnerabilities',
    url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/security/vulnerabilities.rst',
    note: 'Lists CVE-2023-35818 / AR2023-005 (EMFI, ESP32 chip revision v3.0/v3.1).',
  },
  {
    org: 'Texas Instruments',
    title: 'MSPM0L222x, MSPM0L122x Mixed-Signal Microcontrollers datasheet (SLASF94A)',
    url: 'https://www.ti.com/lit/ds/symlink/mspm0l2228.pdf',
    note: 'Tamper inputs (LFSS, Table 6-16), keystore (section 8.21), AES (section 8.20).',
  },
  {
    org: 'Texas Instruments',
    title: 'MSPM0 L-Series 32MHz Microcontrollers Technical Reference Manual (SLAU847)',
    url: 'https://www.ti.com/lit/pdf/slau847',
    note: 'Sections 1.4.2 and 1.4.3: debug lock, static write protection, bootstrap loader.',
  },
  {
    org: 'MITRE',
    title: 'eCTF 2025 rules: security requirements',
    url: 'https://rules.ectf.mitre.org/2025/specs/security_reqs.html',
  },
  {
    org: 'MITRE',
    title: 'eCTF 2026 rules: bootloader',
    url: 'https://rules.ectf.mitre.org/2026/system/bootloader.html',
  },
  {
    org: 'GCC',
    title: 'Program Instrumentation Options',
    url: 'https://gcc.gnu.org/onlinedocs/gcc/Instrumentation-Options.html',
    note: '-fstack-protector, -fstack-protector-strong, -fsanitize=address, -fsanitize=undefined.',
  },
  {
    org: 'GCC',
    title: 'Built-in Functions to Perform Arithmetic with Overflow Checking',
    url: 'https://gcc.gnu.org/onlinedocs/gcc/Integer-Overflow-Builtins.html',
  },
  {
    org: 'LLVM',
    title: 'Clang documentation: AddressSanitizer',
    url: 'https://clang.llvm.org/docs/AddressSanitizer.html',
  },
  {
    org: 'LLVM',
    title: 'Clang documentation: UndefinedBehaviorSanitizer',
    url: 'https://clang.llvm.org/docs/UndefinedBehaviorSanitizer.html',
  },
  {
    org: 'Texas Instruments',
    title: 'MSPM0 SDK: LP_MSPM0L2228 driverlib examples (tamper I/O, key store, NONMAIN configuration)',
    url: 'https://github.com/TexasInstruments/mspm0-sdk/tree/main/examples/nortos/LP_MSPM0L2228/driverlib',
  },
];
