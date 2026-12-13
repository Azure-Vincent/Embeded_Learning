// Skills, glossary, troubleshooting and references for security part A (protective mechanisms).
import type { GlossaryTerm, Reference, Skill, TroubleshootingEntry } from '../../../core/types.ts';

export const skills: Skill[] = [
  {
    id: 'sec-a-threat-model',
    name: 'Write a threat model for an embedded product: assets, adversaries, entry points, priorities',
    track: 'security',
  },
  {
    id: 'sec-a-crypto-choose',
    name: 'Choose the correct cryptographic primitive for a firmware requirement and state what it does not guarantee',
    track: 'security',
  },
  {
    id: 'sec-a-secure-boot',
    name: 'Design a chain of trust from immutable ROM to application and plan how to verify it',
    track: 'security',
  },
  {
    id: 'sec-a-keys',
    name: 'Plan key hierarchy, storage, provisioning, rotation and revocation for a device family',
    track: 'security',
  },
  {
    id: 'sec-a-data-rest',
    name: 'Decide what data at rest needs confidentiality, integrity or both, and pick the mechanism',
    track: 'security',
  },
  {
    id: 'sec-a-update',
    name: 'Design a signed, rollback-resistant, power-fail-safe firmware update',
    track: 'security',
  },
  {
    id: 'sec-a-debug-lock',
    name: 'Specify production debug-port, download-mode and memory-protection settings and how to test them',
    track: 'security',
  },
  {
    id: 'sec-a-secure-c',
    name: 'Write and host-test security-sensitive C routines: constant-time compare, checked lengths, version checks',
    track: 'security',
  },
  {
    id: 'sec-a-lifecycle',
    name: 'Produce a release-hardening checklist and a verification test list for a product',
    track: 'security',
  },
];

export const glossary: GlossaryTerm[] = [
  {
    term: 'Asset',
    def: `Anything in your product that's worth protecting: a key, user data, the ability to command an actuator, the firmware itself, the vendor's reputation. When you write a threat model you start by listing assets, and the attacks come afterwards.`,
  },
  {
    term: 'Adversary',
    def: `A person or group with a goal against your assets. You describe an adversary by **capability** (remote only, physical access for minutes, a lab with weeks of time) and by **motivation**. You size each defence against a named adversary, so you know what it has to withstand.`,
  },
  {
    term: 'Attack surface',
    def: `Every place where data or physical influence from outside a trust boundary can reach your device. That covers debug ports, consoles, buses, external flash, the update channel, radios, and the power and clock inputs.`,
  },
  {
    term: 'Trust boundary',
    def: `A line in the design where data passes from something you don't control to something you do. Every time data crosses that line, you need to validate it or authenticate it.`,
  },
  {
    term: 'Threat model',
    def: `A written record of your assets, your adversaries and the entry points, plus the threats that follow from them. It also says which threats the design will defend against and which it won't, with the reasons.`,
  },
  {
    term: 'STRIDE',
    def: `A checklist of threat categories that you use to prompt your thinking at each trust boundary. The letters stand for Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege.`,
  },
  {
    term: 'Hash function',
    def: `A function that maps any input to a fixed-size digest, built so that it's infeasible to find two inputs with the same digest or to find an input for a given digest. It uses no key, so on its own it proves nothing about who produced the data.`,
  },
  {
    term: 'MAC',
    def: `Message authentication code: a tag computed from a message and a **shared secret key**. Anyone who can verify a MAC holds the key and so can also forge one. That makes it a good fit for two parties that trust each other, and a poor fit for a vendor signing firmware for a whole fleet.`,
  },
  {
    term: 'HMAC',
    def: `A standard way to build a [[MAC]] from a hash function (HMAC-SHA-256 is one example). It's defined in RFC 2104 and FIPS 198-1.`,
  },
  {
    term: 'Digital signature',
    def: `A value computed with a **private key** that anyone holding the matching public key can verify. The verifier can check signatures but can't forge them, which is why firmware is signed and not MACed.`,
  },
  {
    term: 'Symmetric cryptography',
    def: `Algorithms where both sides hold the same secret key (AES, HMAC). They're fast and small. The catch is that every holder of the key can do everything the key allows.`,
  },
  {
    term: 'Asymmetric cryptography',
    def: `Algorithms that use a key pair: the private key signs or decrypts, and the public key verifies or encrypts (RSA, ECDSA, ECDH). They're slower, but a device only needs the public half to verify.`,
  },
  {
    term: 'AEAD',
    def: `Authenticated encryption with associated data, such as AES-GCM or ChaCha20-Poly1305. A single operation gives you confidentiality and integrity, and it also authenticates header bytes that stay in the clear.`,
  },
  {
    term: 'Nonce',
    def: `A number used once with a given key. For AES-GCM, repeating a nonce under the same key breaks both confidentiality and authenticity, so uniqueness is a hard requirement and you can't treat it as a recommendation.`,
  },
  {
    term: 'TRNG',
    def: `True random number generator: a hardware peripheral that derives its bits from a physical noise source. Your keys, nonces and challenges must come from a TRNG or a properly seeded DRBG, and never from \`rand()\`.`,
  },
  {
    term: 'DRBG',
    def: `Deterministic random bit generator: a cryptographic algorithm that stretches a high-entropy seed into a long stream of bits. Its output is only as unpredictable as the seed you gave it.`,
  },
  {
    term: 'Root of trust',
    def: `The component whose correctness you assume instead of checking, because nothing runs before it that could check it. In an MCU this is normally mask ROM code plus a key or key digest in one-time-programmable memory.`,
  },
  {
    term: 'Chain of trust',
    def: `A boot sequence where each stage verifies the next one before handing over control, starting from the [[Root of trust]]. The chain is only as strong as its first unverified link.`,
  },
  {
    term: 'Secure boot',
    def: `A boot process in which the device refuses to run any code that isn't signed by a key it was provisioned to trust.`,
  },
  {
    term: 'Firmware authentication',
    def: `Proving that an image was produced by the holder of a specific key. You need a signature or a MAC for this. Compare it with [[Firmware integrity]], which is a weaker claim.`,
  },
  {
    term: 'Firmware integrity',
    def: `Proving that an image hasn't changed since some reference value was computed. A CRC or a bare hash detects accidental corruption, but anyone who changes the image on purpose can recompute it afterwards.`,
  },
  {
    term: 'OTP memory',
    def: `One-time-programmable memory. You can change each bit once (typically from 0 to 1) and never change it back. It's used for key digests, lifecycle state and counters.`,
  },
  {
    term: 'eFuse',
    def: `The name Espressif (and others) use for [[OTP memory]] bits that are implemented as electrically blown fuses. If you burn the wrong value, it cannot be undone.`,
  },
  {
    term: 'Key hierarchy',
    def: `An arrangement in which a small number of well-protected keys are used only to authorise or derive other keys. The result is that the keys you use most often are also the cheapest to replace.`,
  },
  {
    term: 'Key derivation',
    def: `Computing one key from another key plus some context (a device identifier, for example) with a KDF such as HKDF. It lets each device or purpose have its own key without you having to store every key.`,
  },
  {
    term: 'Provisioning',
    def: `The manufacturing step that gives a device its identity and its secrets, and moves it into its production lifecycle state.`,
  },
  {
    term: 'Secure element',
    def: `A separate tamper-resistant chip that stores keys and performs operations with them for you, without ever exporting the private key.`,
  },
  {
    term: 'HSM',
    def: `Hardware security module. In a factory or build system, it's an appliance or token that holds signing keys and performs signatures under access control. (The 2026 eCTF design is also called an HSM; see [[Secure element]] for the on-board kind.)`,
  },
  {
    term: 'Key rotation',
    def: `Replacing a key on a schedule or after an event. A rotation needs a plan for how you'll handle old data and old devices.`,
  },
  {
    term: 'Revocation',
    def: `Making a key permanently unacceptable to devices, for example by burning a revoke bit for a key slot. You have to design it in before the first device ships.`,
  },
  {
    term: 'Flash encryption',
    def: `Transparent encryption of the contents of external or internal flash with a key held in hardware. Anyone who reads the chip directly gets ciphertext back.`,
  },
  {
    term: 'XTS-AES',
    def: `A block-cipher mode designed for storage (IEEE Std 1619). Each block is encrypted with a tweak derived from its position. It gives you confidentiality without expanding the data, and it provides **no** authentication.`,
  },
  {
    term: 'Anti-rollback',
    def: `Refusing to install or boot firmware whose security version is lower than a value kept in monotonic storage. It stops someone reinstalling an old image that is validly signed but vulnerable.`,
  },
  {
    term: 'Monotonic counter',
    def: `Storage whose value can only go up. One example is a unary count of burned [[OTP memory]] bits.`,
  },
  {
    term: 'A/B update',
    def: `Keeping two firmware slots. The new image is written to the inactive slot and booted on trial. It only becomes permanent after it confirms itself, and if it doesn't, the bootloader falls back to the other slot.`,
  },
  {
    term: 'Read-out protection',
    def: `A device setting that stops the debug port and the factory bootloader from reading flash. The levels and their names vary by vendor, and some levels are irreversible.`,
  },
  {
    term: 'MPU',
    def: `Memory protection unit. It's hardware that checks every memory access against a small table of regions, each with access permissions, and raises a fault when an access breaks the rules.`,
  },
  {
    term: 'Privilege separation',
    def: `Running most of your code in an unprivileged CPU mode where it can reach only its own memory. That code gets privileged services through a narrow, validated call gate (SVC on Cortex-M).`,
  },
  {
    term: 'Execute-never',
    def: `A region attribute (XN on Arm) that makes the CPU fault if it tries to fetch an instruction from that region. You apply it to RAM so that injected data can't run as code.`,
  },
  {
    term: 'W^X',
    def: `"Write xor execute": the rule that no region of memory is both writable and executable at the same time.`,
  },
  {
    term: 'Stack canary',
    def: `A random value the compiler places between a function's local buffers and its saved return address, and checks before the function returns. A linear overflow has to pass through the canary to reach the return address, so it changes the canary first.`,
  },
  {
    term: 'Constant-time comparison',
    def: `A comparison whose running time doesn't depend on where the inputs differ. Timing it then tells an observer nothing about the secret value being compared.`,
  },
  {
    term: 'Fuzzing',
    def: `Feeding a parser very large numbers of generated inputs, usually on a host build with sanitizers, to find the inputs that crash it or violate memory safety.`,
  },
  {
    term: 'Static analysis',
    def: `Examining source code without running it, to find defects such as unchecked return values, out-of-bounds indexing and integer overflow.`,
  },
  {
    term: 'SBOM',
    def: `Software bill of materials: the list of every third-party component and version in a firmware image. It's what you need to answer "are we affected?" when a vulnerability is published.`,
  },
];

export const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: `Your development board won't boot after you enabled secure boot`,
    area: 'Secure boot',
    causes: `There are three usual causes. The bootloader or app in flash isn't signed. Or it's signed with a different key from the one whose digest you burned. Or the bootloader grew past the space before the partition table once signature verification was compiled in. On the original ESP32, Secure Boot V2 also needs chip revision v3.0 or later.`,
    fix: `Start with the ROM and bootloader log on the serial console, because it names the stage that failed verification. Then check that the signing key your build uses is the one whose digest is in eFuse, rebuild and reflash **both** the bootloader and the app, and check the bootloader size against the partition table offset. Keep a written record of which key belongs to which board.`,
  },
  {
    symptom: `You burned an eFuse with the wrong value and it can't be changed`,
    area: 'Provisioning',
    causes: `eFuses are one-time-programmable, so there's no undo. A wrong key digest, a release-mode bit burned too early or a disabled download mode is permanent.`,
    fix: `That board is now a test article for whatever state it's in, so label it. What you can do is prevent the next one. Rehearse the whole provisioning sequence in the vendor's development mode, or on an emulated/virtual eFuse option if your SDK offers one. Script the sequence instead of typing it. Have the script read back and compare before it burns anything irreversible, and burn the lock/disable bits last.`,
  },
  {
    symptom: `The device rejects an update even though you built it from the release branch`,
    area: 'Update',
    causes: `Several things can cause this: the image was signed with a development key instead of the production key; its security version is lower than the device's stored floor; the image is larger than the slot; the header format version doesn't match; or the image is for a different hardware revision.`,
    fix: `You can't tell these apart from one generic failure, so make the updater return a distinct error code for each rejection reason and log it. Then check the signature on the host with the public key the device holds, and compare the image's security version with the device's floor.`,
  },
  {
    symptom: `The device boots the old firmware again after an update that looked successful`,
    area: 'Update',
    causes: `The new image was booted on trial and never confirmed itself: its self-test failed, it crashed, or the confirm call is missing. The bootloader therefore rolled back. That is the mechanism working as designed.`,
    fix: `Read the reset reason and the slot state at boot. Make sure your application calls the confirm function after its self-test. Also check that the self-test doesn't depend on something that isn't available at boot, such as the network or a peripheral that's still starting.`,
  },
  {
    symptom: `The device is bricked after power was removed during an update`,
    area: 'Update',
    causes: `Either the update overwrote the only copy of the running image, or the "which slot is active" record was erased before the new one was written.`,
    fix: `Never write over the running image. Use two slots, and write the metadata as a new record that is verified before the old one is retired. To test it, cut power at every flash-write boundary, on a host model or on a bench supply you control.`,
  },
  {
    symptom: `Data you read back from flash is garbage after you enabled flash encryption`,
    area: 'Data at rest',
    causes: `Plaintext was written directly to a region that the hardware now decrypts on read, or data written before encryption was enabled is being read through the decrypting path. It can also be a partition that should be encrypted but isn't marked that way, or the reverse.`,
    fix: `Decide for each partition whether it's encrypted, and write to it through the path that matches. Reflash images using the method the vendor documents for encrypted devices. Check the partition table flags.`,
  },
  {
    symptom: `You can't reflash a board over serial after enabling security features`,
    area: 'Debug and download',
    causes: `Release-mode settings restrict or disable the ROM download mode. On top of that, with flash encryption in release mode the ROM no longer encrypts a plaintext image on download, so what you flash is read back through the decryption path as garbage (the ESP-IDF guide describes the result as a boot loop printing \`flash read err, 1000\` or \`invalid header\`).`,
    fix: `This is the intended production behaviour. Use the OTA path with a correctly signed image. For development boards, stay in development mode until you've rehearsed the full flow.`,
  },
  {
    symptom: `The debugger can't connect to the target any more`,
    area: 'Debug and download',
    causes: `Debug access was disabled or password-protected in the device's boot configuration or OTP, or the firmware reconfigured the debug pins as GPIO, or read-out protection is active.`,
    fix: `First check whether the lock is the one you intended. If it's a configuration-memory setting that allows a mass erase or factory reset, that restores access at the cost of erasing the device. If it was a permanent setting, it is permanent. Record the lifecycle state of every bench board so this doesn't surprise you again.`,
  },
  {
    symptom: `Signature verification passes on the build machine but fails on the device`,
    area: 'Cryptography',
    causes: `The device is hashing a different byte range from the signer (header included or not, padding, trailing bytes), or the endianness of a length field differs, or the public key on the device isn't the partner of the signing key.`,
    fix: `Print the digest on both sides and compare them. To stop it happening again, define the signed range once, in one header shared by the signing tool and the firmware, and add a known-answer test vector to the firmware's host tests.`,
  },
  {
    symptom: `AEAD decryption fails intermittently in the field`,
    area: 'Cryptography',
    causes: `The nonce or counter state is lost across a reset, so sender and receiver disagree. Or the associated data differs between the two sides, or the message is truncated in transport.`,
    fix: `Send the nonce with the message instead of reconstructing it, and authenticate exactly the header bytes that are sent. Treat every failure as "discard the message", without revealing which check failed.`,
  },
  {
    symptom: `You get a MemManage or HardFault immediately after enabling the MPU`,
    area: 'Memory protection',
    causes: `A region your code legitimately uses isn't covered, or has the wrong permissions. The usual candidates are the stack, peripheral space, a RAM function, or code running from RAM that is now execute-never. It can also be that the region size and alignment rules weren't met.`,
    fix: `Read the fault status and fault address registers to find the access that failed. Before you write the configuration, draw the memory map with every region and its permission. Enable the MPU with interrupts masked and with barriers, as the Arm documentation describes.`,
  },
  {
    symptom: `The stack-protector failure handler fires in the field`,
    area: 'Memory protection',
    causes: `A buffer on the stack was overrun. The canary did its job: it stopped the function from returning through a corrupted frame.`,
    fix: `Treat it as a security bug report, not as a nuisance reset. Log the caller address in the handler, reproduce the overrun on a host build with AddressSanitizer, fix the length check, and add the input to the fuzz corpus.`,
  },
  {
    symptom: `You find secrets in the firmware image or the repository history`,
    area: 'Key management',
    causes: `A key was compiled in as a constant, committed in a config file, or printed by a debug build that shipped.`,
    fix: `Treat the key as compromised: rotate it, and revoke it on devices if your design allows that. Removing the file from the latest commit isn't enough, because history keeps it. Add a secret scanner to CI, and add a release check that searches the final binary for key material and for debug strings.`,
  },
];

export const refs: Reference[] = [
  {
    org: 'Espressif',
    title: 'ESP-IDF security overview (docs source)',
    url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/security/security.rst',
    note: `Start here: it links to the secure boot, flash encryption and hardening guides.`,
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF Secure Boot V2 (docs source)',
    url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/security/secure-boot-v2.rst',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF Secure Boot V1 (docs source)',
    url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/security/secure-boot-v1.rst',
    note: `This is the scheme for the original ESP32 before chip revision v3.0.`,
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF flash encryption (docs source)',
    url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/security/flash-encryption.rst',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF security advisories and vulnerabilities list (docs source)',
    url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/security/vulnerabilities.rst',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF over-the-air updates and app rollback (docs source)',
    url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/system/ota.rst',
    note: `Covers the app rollback states and the anti-rollback eFuse field. Checked against the v6.1 source tree.`,
  },
  {
    org: 'Texas Instruments',
    title: "MSPM0 SDK: Customer Secure Code user's guide (docs source)",
    url: 'https://github.com/TexasInstruments/mspm0-sdk/blob/main/docs/english/middleware/boot_manager/doc_guide/_sources/doc_guide-srcs/customer_secure_users_guide.rst.txt',
  },
  {
    org: 'Texas Instruments',
    title: 'MSPM0L2228 boot configuration options (boot_config.h in the SDK example)',
    url: 'https://github.com/TexasInstruments/mspm0-sdk/blob/main/examples/nortos/LP_MSPM0L2228/boot_manager/customer_secure_image_with_bootloader/boot_config.h',
  },
  {
    org: 'Texas Instruments',
    title: 'MSPM0L222x, MSPM0L122x Mixed-Signal Microcontrollers datasheet (SLASF94A)',
    url: 'https://www.ti.com/lit/ds/symlink/mspm0l2228.pdf',
    note: `Where to look: section 8.4 for the security features, and sections 8.19 to 8.21 for the TRNG, AES (128/256-bit keys) and the keystore (up to four AES keys).`,
  },
  {
    org: 'Texas Instruments',
    title: 'MSPM0 L-Series 32MHz Microcontrollers Technical Reference Manual (SLAU847)',
    url: 'https://www.ti.com/lit/pdf/slau847',
    note: `Where to look: section 1.4.2 for boot configuration, SWD security levels and static write protection, and section 1.4.3 for the bootstrap loader and its 256-bit password.`,
  },
  {
    org: 'MITRE',
    title: 'eCTF 2026 rules: security requirements',
    url: 'https://rules.ectf.mitre.org/2026/specs/security_reqs.html',
  },
  {
    org: 'Analog Devices',
    title: 'MSDK: MAX78000 AES driver header (key sizes)',
    url: 'https://github.com/analogdevicesinc/msdk/blob/main/Libraries/PeriphDrivers/Include/MAX78000/aes.h',
  },
  {
    org: 'Analog Devices',
    title: 'MSDK (MAX78000 SDK and user guide sources)',
    url: 'https://github.com/analogdevicesinc/msdk',
    note: `For the debug-lock and secure-boot options, read the security chapter of the MAX78000 user guide.`,
  },
  {
    org: 'Arm',
    title:
      'Arm developer documentation: ARMv7-M and ARMv6-M architecture reference manuals, Cortex-M generic user guides (MPU chapters)',
    url: 'https://developer.arm.com/documentation',
    note: 'Candidate URL; not load-tested in this environment.',
  },
  {
    org: 'Arm',
    title: 'CMSIS 6 (core headers, including the MPU helper functions)',
    url: 'https://github.com/ARM-software/CMSIS_6',
  },
  {
    org: 'NIST',
    title: 'FIPS 180-4, Secure Hash Standard (SHS)',
    url: 'https://csrc.nist.gov/pubs/fips/180-4/upd1/final',
    note: 'URL not load-tested in this environment; search the title on csrc.nist.gov if it has moved.',
  },
  {
    org: 'NIST',
    title: 'FIPS 186-5, Digital Signature Standard (DSS)',
    url: 'https://csrc.nist.gov/pubs/fips/186-5/final',
    note: 'URL not load-tested in this environment.',
  },
  {
    org: 'NIST',
    title: 'SP 800-38D, Recommendation for Block Cipher Modes of Operation: Galois/Counter Mode (GCM) and GMAC',
    url: 'https://csrc.nist.gov/pubs/sp/800/38/d/final',
    note: 'URL not load-tested in this environment.',
  },
  {
    org: 'NIST',
    title: 'SP 800-57 Part 1, Recommendation for Key Management: General',
    url: 'https://csrc.nist.gov/pubs/sp/800/57/pt1/r5/final',
    note: 'URL not load-tested in this environment.',
  },
];
