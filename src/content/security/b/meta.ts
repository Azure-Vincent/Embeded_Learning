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
    def: 'A write or read past the end of the memory an object owns. In C nothing checks the bound, so the neighbouring object is overwritten or disclosed. CWE-120, CWE-787, CWE-125.',
  },
  {
    term: 'Undefined behaviour',
    def: 'A program action for which the C standard imposes no requirements (out-of-bounds access, signed overflow, use after free). The compiler may assume it never happens, so checks that only matter after it has happened can be optimised away.',
  },
  {
    term: 'Stack canary',
    def: "A guard value the compiler places between a function's local arrays and its saved registers, checked before return (`-fstack-protector-*`). It detects a linear overflow after the fact; it does not prevent the write.",
  },
  {
    term: 'AddressSanitizer',
    def: 'A compiler instrumentation (`-fsanitize=address`, "ASan") that surrounds objects with poisoned red zones and stops at the first out-of-bounds or use-after-free access. Used on host builds of firmware logic. It does not see overflows between fields of one struct.',
  },
  {
    term: 'UndefinedBehaviorSanitizer',
    def: 'Compiler instrumentation (`-fsanitize=undefined`, "UBSan") that reports undefined behaviour at run time: signed overflow, invalid shifts, out-of-range array indices, misaligned access. Unsigned wraparound is defined behaviour and is not reported by default.',
  },
  {
    term: 'Red zone',
    def: 'Poisoned memory that a sanitizer places around an object. Any access to it is reported as an error.',
  },
  {
    term: 'MPU',
    def: 'Memory protection unit. Hardware in Cortex-M cores that enforces access permissions (read, write, execute, privileged-only) on a small number of address regions. It does nothing until firmware configures it.',
  },
  {
    term: 'Off-by-one',
    def: 'A bound that is wrong by exactly one element, typically `<=` where `<` was needed or a forgotten string terminator. The most common form of buffer overflow.',
  },
  {
    term: 'Integer promotion',
    def: 'The C rule that operands narrower than `int` are converted to `int` before arithmetic. It means 8- and 16-bit additions do not wrap until the result is stored back into a narrow type.',
  },
  {
    term: 'Wraparound',
    def: 'The result of unsigned arithmetic that does not fit its type: the value is reduced modulo 2ⁿ. Defined behaviour, and a defect when the wrapped value is used as a length or size. CWE-190.',
  },
  {
    term: 'Integer underflow',
    def: "Subtraction whose true result is below the type's minimum. For unsigned types, `small - large` wraps to a very large value. CWE-191.",
  },
  {
    term: 'Checked arithmetic',
    def: "Arithmetic that reports when the exact result does not fit, such as `__builtin_add_overflow` in GCC and Clang or `ckd_add` from C23's `<stdckdint.h>`.",
  },
  {
    term: 'Authentication',
    def: 'Establishing who or what is on the other end of an interface, before deciding what it is allowed to do (authorisation).',
  },
  {
    term: 'Hard-coded credential',
    def: 'A password, PIN or key embedded in the firmware image, and therefore identical on every unit and readable by anyone who obtains the image. CWE-798.',
  },
  {
    term: 'Back door',
    def: 'A path that reaches protected functionality without the normal check. In embedded products it is most often a factory or debug feature that was left in the release build. CWE-489, CWE-912.',
  },
  {
    term: 'Rate limiting',
    def: 'Bounding the number of authentication attempts per unit time, by delay or lockout. It must persist across resets, and the attempt must be recorded before the comparison. CWE-307.',
  },
  {
    term: 'Fail closed',
    def: 'Designing a check so that every error, unexpected value or skipped step ends in the denied or safe state. The opposite, fail open, grants access when something goes wrong.',
  },
  {
    term: 'Constant-time code',
    def: 'Code whose sequence of instructions and memory accesses does not depend on secret values, so its duration carries no information about them. It does not mean "fast" or "always exactly the same number of nanoseconds".',
  },
  {
    term: 'Message authentication code',
    def: 'A short tag computed from a message and a secret key (HMAC, CMAC). A valid tag shows that a key holder produced exactly these bytes. It does not show when.',
  },
  {
    term: 'Freshness',
    def: 'The property that a message was generated for the current exchange and has not been accepted before. Provided by a counter, a nonce or a trusted timestamp, authenticated together with the message.',
  },
  {
    term: 'Replay attack',
    def: 'Re-sending a previously recorded genuine message so that the receiver acts on it again. CWE-294.',
  },
  {
    term: 'Nonce',
    def: 'A number used once. In challenge–response the verifier chooses it; the response is only valid for that nonce. It must not repeat for the life of the key.',
  },
  {
    term: 'Challenge–response',
    def: 'An authentication exchange in which the verifier sends a fresh nonce and the prover returns a MAC or signature over it, proving possession of the key without sending anything reusable.',
  },
  {
    term: 'Downgrade attack',
    def: 'Causing a device to use an older, weaker protocol version, algorithm or firmware that it still accepts. CWE-757 for protocols; for firmware, see Rollback.',
  },
  {
    term: 'Rollback',
    def: 'Installing an older, genuinely signed firmware version in order to bring back a defect that a later version fixed. Prevented by a minimum-version value that only increases, held in storage an update cannot rewrite.',
  },
  {
    term: 'Anti-rollback counter',
    def: 'A monotonic value, usually in one-time-programmable fuses or protected flash, that records the lowest firmware version the device will run.',
  },
  {
    term: 'Readout protection',
    def: 'A chip configuration that prevents the debug port or ROM bootloader from reading flash. Names and strength differ by vendor; some settings are reversible only with a mass erase and some are permanent.',
  },
  {
    term: 'Serial bootloader',
    def: 'Code, often in ROM, that accepts firmware over UART, USB or another interface when the chip is reset with particular pins or settings. A production decision is needed for whether it stays enabled, is authenticated, or is disabled.',
  },
  {
    term: 'Side channel',
    def: 'Information that leaks through how a computation is carried out — its duration, power consumption, electromagnetic emission — as opposed to through its inputs and outputs.',
  },
  {
    term: 'Timing side channel',
    def: 'A side channel in which execution time depends on a secret, for example a comparison that stops at the first wrong byte. CWE-208.',
  },
  {
    term: 'Power analysis',
    def: "Inferring internal data from a device's supply current. Simple power analysis reads one trace by eye; differential and correlation analysis combine many traces statistically to recover key bytes.",
  },
  {
    term: 'Hamming weight',
    def: 'The number of 1 bits in a value. A common first-order model of how much power a register consumes when it is loaded, used to explain why power correlates with data.',
  },
  {
    term: 'Masking',
    def: 'A side-channel countermeasure that splits each secret value into random shares, so that no single intermediate value in the computation depends on the secret alone.',
  },
  {
    term: 'Fault injection',
    def: 'Deliberately disturbing a device for a very short time — its supply voltage, clock, electromagnetic environment or, with a decapsulated chip, by light — so that an instruction or data value is corrupted. CWE-1247, CWE-1319.',
  },
  { term: 'Glitch', def: 'A brief, intentional disturbance of supply voltage or clock used for fault injection.' },
  {
    term: 'EMFI',
    def: 'Electromagnetic fault injection: inducing a fault with a short, localised electromagnetic pulse from a small coil near the chip, without electrical contact.',
  },
  {
    term: 'Brown-out detector',
    def: 'An on-chip circuit that resets the MCU when the supply falls below a threshold. Intended for power-down safety; it also catches slow or wide supply disturbances, but not necessarily very short ones.',
  },
  {
    term: 'Tamper evidence',
    def: 'Features that make physical interference visible afterwards (seals, labels, enclosure designs that break). They support detection and audit; they prevent nothing.',
  },
  {
    term: 'Tamper response',
    def: 'Active reaction to detected interference, most often erasing keys held in battery-backed memory when a switch, mesh or sensor trips.',
  },
  {
    term: 'Secure element',
    def: 'A separate chip designed to hold keys and perform cryptographic operations with countermeasures against side-channel, fault and invasive attacks. Keys are used inside it and are not exported.',
  },
  {
    term: 'Zeroisation',
    def: 'Deliberately overwriting key material when it is no longer needed or when tampering is detected, in a way the compiler cannot optimise away.',
  },
  {
    term: 'Chip-off',
    def: 'Removing a memory chip from a board to read it in an external programmer. The reason data in external flash must be assumed readable unless it is encrypted with a key held elsewhere.',
  },
  {
    term: 'CWE',
    def: "Common Weakness Enumeration: MITRE's catalogue of software and hardware weakness types, each with a number (for example CWE-120). Useful as a shared vocabulary in review findings.",
  },
];

export const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: 'Device resets or behaves oddly only when a long line or large packet is received',
    area: 'Memory safety',
    causes:
      'A receive routine writes past its buffer. The corrupted neighbour differs between builds, so the symptom moves when unrelated code changes.',
    fix: 'Reproduce in a host build of the parser under `-fsanitize=address,undefined`. Add a length check before the write, and boundary tests at size−1, size and size+1.',
  },
  {
    symptom: 'ASan reports nothing, yet a field next to a buffer changes',
    area: 'Memory safety',
    causes:
      'The overflow stays inside one struct or one array of structs. AddressSanitizer checks object boundaries, not field boundaries.',
    fix: "Assert on the neighbouring field and on the return code in the test. UBSan's bounds check (`-fsanitize=bounds`, part of `undefined`) catches direct array indexing past a fixed-size member, but not `memcpy`.",
  },
  {
    symptom: 'Linker error: undefined reference to `__stack_chk_guard` or `__stack_chk_fail`',
    area: 'Memory safety',
    causes:
      '`-fstack-protector-*` was enabled on a bare-metal build whose C library does not supply the guard variable and handler.',
    fix: "Define both in your firmware: initialise the guard early in start-up (from a TRNG if available) and make the handler log and reset. Check your toolchain's documentation for the expected types.",
  },
  {
    symptom: 'A bounds check exists, but a large offset still gets through',
    area: 'Integer handling',
    causes: 'The sum or product in the check wrapped in a narrow or unsigned type, or a signed length was negative.',
    fix: 'Do the arithmetic in `size_t`, test `offset <= size` first and then `len <= size - offset`. Build the file with `-Wconversion -Wsign-conversion`.',
  },
  {
    symptom: 'UBSan reports "signed integer overflow" in code that only uses `uint16_t`',
    area: 'Integer handling',
    causes:
      'Integer promotion: the `uint16_t` operands became `int`, and the product or shifted value exceeded `INT_MAX`.',
    fix: 'Cast one operand to `uint32_t` (or `size_t`) before multiplying or shifting.',
  },
  {
    symptom: 'A check such as `if (a + b < a)` works in debug builds and is ignored at `-O2`',
    area: 'Integer handling',
    causes:
      'The operands are signed; overflow is undefined, so the compiler assumed it cannot happen and removed the test.',
    fix: 'Test before the operation (`b > INT_MAX - a`) or use `__builtin_add_overflow`.',
  },
  {
    symptom: 'Login accepts an empty line or a single correct character',
    area: 'Authentication',
    causes:
      'The comparison length comes from the input (`strncmp(in, pin, strlen(in))`), or the result variable starts as "allowed".',
    fix: "Compare a fixed length from the verifier's side, initialise the result to denied, and add negative tests for empty, short and over-long input.",
  },
  {
    symptom: 'PIN lockout can be bypassed by resetting or power-cycling',
    area: 'Authentication',
    causes:
      'The failure counter is in RAM, or it is written to non-volatile memory only after a failed comparison, leaving a window in which power can be removed.',
    fix: 'Record the attempt in non-volatile memory before comparing and clear it only on success. Test by cutting power immediately after sending a wrong PIN.',
  },
  {
    symptom: 'Release firmware still answers a factory or debug command',
    area: 'Authentication',
    causes:
      'The command was hidden from help but left in the dispatch table, or the factory build flag is set in the release configuration.',
    fix: 'Compile the command out with the preprocessor, add `#error` for the forbidden flag combination, and grep the release binary for factory strings in CI.',
  },
  {
    symptom: 'Genuine remote stops working after someone transmits garbage',
    area: 'Protocols',
    causes:
      'The receiver stores the counter from a frame before verifying its MAC, so a forged frame with a large counter moved the window.',
    fix: 'Verify the MAC first; update state only for authentic frames. Add a test: forged high counter, then genuine next frame, which must be accepted.',
  },
  {
    symptom: 'Old recorded messages are accepted again after a battery change',
    area: 'Protocols',
    causes: 'The replay counter or nonce source is held in RAM and restarts from the same value.',
    fix: 'Keep the counter in non-volatile memory, or use challenge–response with a hardware random number generator. Test across a power cycle.',
  },
  {
    symptom: 'Device accepts a firmware image older than the one it is running',
    area: 'Updates',
    causes:
      'The updater checks the signature but not the version, or stores the minimum version where an update can rewrite it.',
    fix: 'Include the version in the signed data, compare with a monotonic minimum held in protected storage, and raise the minimum only after the new image has booted successfully.',
  },
  {
    symptom: 'Flash contents can still be read with a debug probe on a production unit',
    area: 'Debug interfaces',
    causes:
      'Readout protection or debug disable was never applied on the production line, or is applied by firmware that can be prevented from running.',
    fix: "Make the lock a programmed, verified step of manufacturing, and add an end-of-line test that attempts a debug connection and expects it to fail. Follow the vendor's documentation for the exact option.",
  },
  {
    symptom: 'A "constant-time" compare still shows input-dependent timing on the target',
    area: 'Side channels',
    causes:
      'The compiler turned the loop into an early-exit form, a length check returns early, or work done after the compare (logging, a flash write on failure only) differs between cases.',
    fix: 'Inspect the disassembly at the release optimisation level, make the surrounding path uniform, and repeat the two-class timing measurement.',
  },
  {
    symptom: 'Redundant security check has no effect in the binary',
    area: 'Fault injection',
    causes: 'The compiler recognised that the second check repeats the first and removed it.',
    fix: 'Make the second check independent: recompute from the source data, use complementary values, read through `volatile`, and confirm in the disassembly that both comparisons and both branches exist.',
  },
  {
    symptom: 'Key bytes remain in RAM after the function that used them returned',
    area: 'Physical',
    causes: 'A final `memset` of a local buffer is a dead store and was optimised away.',
    fix: 'Clear through a `volatile` pointer or use a library function specified not to be elided (`memset_s`, `explicit_bzero` where available), and check the disassembly.',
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
    note: 'Applies to ESP32 chip revisions v3.0 and v3.1; no immediate mitigation.',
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
    note: 'ROM checks in ESP32-D0WD-V3 address this attack; that is not general fault-injection resistance.',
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
