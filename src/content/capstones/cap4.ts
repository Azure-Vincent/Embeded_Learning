// Capstone 4: firmware security laboratory (build the defences, then prove them).
const lab: Lab = {
  id: 'cap-4',
  title: 'Capstone 4: firmware security laboratory',
  kind: 'Capstone',
  minutes: 660,
  summary:
    'You add authenticated firmware updates, verified data and protected configuration to a device you own, and then you write the tests that prove each defence works.',
  skills: ['cap-method', 'cap-secure-update', 'cap-verify-defence'],
  requires: ['security', 'firmware-eng'],
  objectives: [
    'Write each security requirement as an attacker capability and the outcome it must not lead to.',
    'Verify a signature over a firmware image before the device accepts the image, and refuse older versions.',
    'Authenticate data records, and detect configuration that has been corrupted or modified.',
    'Handle keys in such a way that the signing key never exists on the device.',
    'Write one negative test for each defence, and show the device rejecting the bad input.',
  ],
  hardware: [
    'An ESP32 development board that you own and are prepared to reflash many times',
    'USB cable; a second serial adapter is useful for an update channel separate from the console',
    'No board: the host-side signing tool, the image format, the verification logic compiled for a host, and the test harness can all be built and tested on a PC',
  ],
  software: [
    'ESP-IDF (OTA partitions, the `app_update` component, NVS, and its crypto library: v6.1 ships Mbed TLS 4.1, where hashing, MAC and signature verification are reached through the PSA Crypto API)',
    'Python 3 with the `cryptography` package, or OpenSSL, for the host signing tool',
    'A host C compiler if you unit-test the verification code off-target',
  ],
  background: [
    `Think about a device that accepts any firmware it's given. Whoever gives it firmware controls it, so in effect it belongs to them. In the same way, a device whose configuration can be edited freely has no access control at all.

This capstone takes an ordinary application (your capstone 1 device will do) and adds three defences. Each defence is matched by a test that tries to defeat it.

Everything here is done to **your own device** with **keys you generate for this lab**. You are both the designer and the tester. No third party's equipment is involved.`,
    `### The three defences

Here are the three, in the order you'll build them.

1. **Authenticated update.** The host signs an image with a private key. The device holds only the public key. It verifies the signature over the entire received image, and over its version, before it marks the image bootable.
2. **Verified data.** The records the device stores or receives (log entries, commands) each carry an authentication tag, so that a modification is detected.
3. **Protected configuration.** The configuration blob is integrity-protected, and encrypted too if it contains secrets. If the check fails, the device goes to a defined safe state.`,
    {
      t: 'callout',
      kind: 'security',
      md: "**Scope.** What you're building is application-level update authentication. It does not replace the chip's boot-time protections. ESP-IDF Secure Boot V2 makes the ROM verify the bootloader and the bootloader verify the app, and flash encryption protects the contents at rest. Both of those burn eFuses and are **irreversible**. Do not enable them on a board for this lab unless you have read the ESP-IDF security guides and accept that the board may become unusable for other work. In your report, describe what they would add.",
    },
    {
      t: 'callout',
      kind: 'why',
      md: `Why a signature for updates, and not a checksum or a shared-key MAC? A checksum has no secret in it, so anyone can compute one. A MAC does have a secret key, but that key has to be stored on every device, so an attacker who extracts it from one device can forge updates for all of them. With a signature, the device stores nothing that would let it create a valid image.`,
    },
    {
      t: 'widget',
      name: 'crypto-lab',
      props: { tab: 'sign' },
      caption: 'This runs real WebCrypto ECDSA P-256. Sign a message, change one byte, and verify again.',
    },
  ],
  diagram: [
    {
      t: 'ascii',
      text: String.raw`
   HOST (trusted, offline key)                 DEVICE (holds public key only)
  +---------------------------+              +-----------------------------------+
  | app.bin + version         |              | running app (slot A)              |
  | sign(header||image, priv) |--transport-->| receive into inactive slot B      |
  | -> update package         |  (UART etc.) | 1 parse header, bound all lengths |
  +---------------------------+              | 2 hash exactly what was written   |
                                             | 3 verify signature (public key)   |
                                             | 4 version > stored minimum?       |
                                             | 5 only then: set boot slot B      |
                                             | else: discard, stay on A, count   |
                                             +-----------------------------------+`,
      caption: 'The update flow. Nothing in slot B is executed until steps 1 to 4 have all passed.',
    },
    {
      t: 'ascii',
      text: String.raw`
 Update package (design your own; this is a starting point)
 +-------+---------+---------+----------+-----------------+-----------+
 | magic | hdr ver | fw ver  | img len  | image bytes ... | signature |
 +-------+---------+---------+----------+-----------------+-----------+
  \______________ signed region (header AND image) ______/`,
      caption:
        'If a field sits outside the signed region, an attacker can change it freely and the signature still verifies.',
    },
    {
      t: 'widget',
      name: 'secure-boot-chain',
      props: { platform: 'esp32' },
      caption:
        'This is a simulation. Tamper with a stage, swap a key or roll back a version, and see where a chain of trust stops.',
    },
  ],
  steps: [
    {
      title: 'Milestone 0: threat model and security requirements',
      md: `Before you defend anything, write down what you're defending and from whom. Fill in the worksheet for your device:

- the assets (firmware integrity, configuration, keys);
- the adversaries (someone on the update channel, someone who can write the config storage, someone holding an old, validly signed image);
- the entry points;
- the mitigations.

From the worksheet, derive numbered security requirements. Also state what is out of scope, for example an attacker with a debugger attached, unless you address that.`,
      blocks: [
        {
          t: 'widget',
          name: 'threat-model',
          props: { template: 'blank' },
          caption: 'When you have filled it in, export the result into your report.',
        },
      ],
    },
    {
      title: 'Milestone 1: keys and the host signing tool',
      md: `Generate a lab key pair on the host. Then write two tools: one that builds the update package, and a second that verifies one. Test them against each other, and include a package you have modified, so you know the verifier can say no.

You also have two decisions to make about the keys. Where does the private key live? (Not in the firmware repository.) And how does the public key get into the firmware build?`,
    },
    {
      title: 'Milestone 2: verification logic, host-tested',
      md: `Write the device-side parser and verifier as plain C with no board dependencies. That lets you unit-test it on the host, where testing is fast.

Feed it packages from your tool, one for each of these cases: valid, truncated, oversize length, a flipped bit in the header, a flipped bit in the image, a flipped bit in the signature, and the wrong key.

One rule holds throughout: every length field is checked against the buffer and the slot size before it is used.`,
      code: String.raw`/* Shape of the decision. Every early return is a rejection that leaves the running firmware in place. */
update_result_t update_check(const pkg_header_t *h, const uint8_t digest[32],
                             const uint8_t *sig, size_t sig_len, uint32_t min_version)
{
    if (h->magic != PKG_MAGIC)                 return UPD_BAD_FORMAT;
    if (h->img_len == 0 || h->img_len > SLOT_SIZE) return UPD_BAD_LENGTH;
    if (!signature_valid(digest, sig, sig_len)) return UPD_BAD_SIGNATURE;  /* digest covers header + image */
    if (h->fw_version <= min_version)          return UPD_ROLLBACK;        /* only after the signature holds */
    return UPD_OK;
}`,
      lang: 'c',
      status: 'pseudo',
    },
    {
      title: 'Milestone 3: update transport on the device',
      md: `Add OTA partitions to the partition table, and receive the package into the inactive slot using the ESP-IDF OTA API. Compute the digest over the bytes as you write them. The call that switches the boot partition must be reached only when milestone 2's check returns OK.

Let's go through what each call does to the device:

- \`esp_ota_get_next_update_partition(NULL)\` picks the OTA slot that isn't running.
- \`esp_ota_begin\` erases that slot (the whole slot, with \`OTA_SIZE_UNKNOWN\`) and returns a handle.
- \`esp_ota_write\` programs each chunk into flash, in order.
- \`esp_ota_end\` closes the handle and runs ESP-IDF's own validity check of the image format.

None of these changes what boots next. Only \`esp_ota_set_boot_partition\` does that, by updating the small \`otadata\` partition that the bootloader reads. So a power cut at any earlier point leaves the old slot selected.

Notice one more thing about the code. Every return value here depends on bytes an attacker supplies, so none of them goes through \`ESP_ERROR_CHECK\`. That macro aborts and resets the chip on any error. Used here, it would turn a malformed package into a reset on demand, and that breaks SR-7.`,
      code: String.raw`const esp_partition_t *slot = esp_ota_get_next_update_partition(NULL);
esp_ota_handle_t h;
if (slot == NULL || esp_ota_begin(slot, OTA_SIZE_UNKNOWN, &h) != ESP_OK) {
    count_rejection();
    return;                                /* still running slot A */
}
/* for each received chunk: update your SHA-256 context, then
   if (esp_ota_write(h, chunk, n) != ESP_OK) { esp_ota_abort(h); count_rejection(); return; } */
if (update_check(&hdr, digest, sig, sig_len, stored_min_version()) != UPD_OK) {
    esp_ota_abort(h);                      /* slot B is never selected */
    count_rejection();
    return;
}
if (esp_ota_end(h) != ESP_OK) {            /* ESP-IDF's own image-format check failed */
    count_rejection();
    return;
}
if (esp_ota_set_boot_partition(slot) != ESP_OK) {   /* the only call that changes what boots next */
    count_rejection();
    return;
}`,
      lang: 'c',
      status: 'idf-checked',
    },
    {
      title: 'Milestone 4: anti-rollback',
      md: `A signature shows that an image is genuine, but an older image that was validly signed is genuine too. To refuse it, the device needs to remember the minimum version it will accept.

Store that minimum somewhere an update can't lower it. Raise it only after the new firmware has booted and confirmed itself healthy, and decide what "confirmed" means for your device.

ESP-IDF also has a built-in anti-rollback feature, tied to eFuses and Secure Boot. Read its documentation, and explain how your application-level counter differs from it in strength.`,
    },
    {
      title: 'Milestone 5: verified data records',
      md: `Give each stored or received record an authentication tag. Use HMAC-SHA-256, or an AEAD if the content is confidential. The tag covers the data and a monotonic counter, a number that only ever goes up, so that an old record can be told from a new one.

Compare tags in constant time. Then decide where this key lives, and say plainly what protects it on your board.`,
      blocks: [
        {
          t: 'widget',
          name: 'crypto-lab',
          props: { tab: 'hmac' },
          caption: 'Try HMAC verification here, and see what truncating or altering a message does to the result.',
        },
      ],
    },
    {
      title: 'Milestone 6: protected configuration',
      md: `Store the configuration with an integrity tag over the whole blob, including a format version.

What should happen on boot if the blob fails verification? It is not used. The device enters a defined safe state (either defaults with privileged features off, or a refusal to operate) and reports that it has done so.

If the configuration holds secrets, evaluate ESP-IDF NVS encryption and state what it depends on.`,
    },
    {
      title: 'Milestone 7: the negative tests',
      md: `Automate the test plan below as host scripts. The scripts drive the device over serial, and they check both its responses and its state after a reboot.

If a defence has no test that feeds it a bad input, record that defence as unverified.`,
    },
  ],
  walkthrough: [
    `These are the decisions you need to justify in your report:

- **What exactly is signed?** If the version or the length sits outside the signed region, show the attack that follows.
- **Verify before or after writing to flash?** A large image can't be held in RAM, so you write first and verify before *activating*. What stops unverified slot contents from ever being booted, including after a power cut in the middle of an update?
- **Order of checks.** Why do you bound lengths before hashing? And why do you compare versions only after the signature holds?
- **Fail closed.** Every error path (parse error, timeout, allocation failure, crypto library error) ends in "keep running the current firmware". Find each path and show it.
- **Where do keys live?** A public key in firmware needs integrity. It doesn't need secrecy. A MAC key on the device does need secrecy, and your board may not be able to provide that without flash encryption. Say so, and do not overclaim.`,
    {
      t: 'callout',
      kind: 'mistake',
      md: "A mistake that accepts every forgery: treating a library call's return value as a boolean. Many verify functions return 0 for success and a negative code for failure. With one of those, `if (verify(...))` is true exactly when verification failed. Compare against the documented success value explicitly. Your tampered-image test is what catches this.",
    },
    {
      t: 'callout',
      kind: 'decision',
      md: `When do you raise the minimum version? If you raise it only after the new image confirms itself, you leave a short window in which the previous version is still acceptable, and in return you can recover from a bad update. If you raise it immediately, you close that window, but you can leave a device with nothing it is allowed to boot.`,
    },
    {
      t: 'widget',
      name: 'glitch-sim',
      props: { defence: 'double-check' },
      caption:
        'This is a simulation. It shows why a single branch on a signature result is a physical target, and what redundancy changes. Mention this in your out-of-scope or residual-risk section.',
    },
  ],
  testing: [
    `Each row below is an attack that you perform on your own device. The pass condition is always a **rejection you can observe**, plus the device still running the old firmware afterwards.

| ID | Defence under test | Procedure | You should see |
|---|---|---|---|
| T1 | Authentic update accepted | Send a correctly signed newer image | The device reboots into the new version |
| T2 | Tampered image | Flip one byte in the image body | Rejection with a signature error, and the old version still boots |
| T3 | Tampered header | Change the version or length field without re-signing | Rejection |
| T4 | Wrong signer | Sign with a different key | Rejection |
| T5 | Replayed / rolled-back update | Send an older image that was validly signed | Rejection with a rollback error |
| T6 | Truncated or oversize package | Cut the package short, and separately set a length larger than the slot | Rejection, with no crash and no hang |
| T7 | Power loss mid-update | Reset the device during the transfer | The old version boots, and the partial image is never selected |
| T8 | Modified data record | Change one byte of a stored record | The record is flagged invalid and is never presented as data |
| T9 | Replayed data record | Resend an old valid record | It is rejected by its counter |
| T10 | Corrupted config | Alter one byte of the stored configuration | The device enters its safe state and reports it |
| T11 | Signing key absent (SR-6) | Search the firmware binary, a full flash dump of your board and the repository history (\`git log -p\`) for the private key's bytes and its PEM header | No match in any of the three |

For each test, record the exact bytes you changed and how the device responded.

Then run the **mutation check**, which tests your tests. Temporarily disable each defence in the source, and confirm that the matching test now **fails**. A test that still passes with its defence removed is testing nothing.`,
    {
      t: 'widget',
      name: 'vuln-device',
      props: { device: 'rollback-updater' },
      caption:
        'A simulated device that lacks the defence T5 tests for. Find its weakness, then confirm that your own design does not share it.',
    },
  ],
  troubleshooting: [
    {
      symptom: 'Valid images are rejected on the device, but verify on the host',
      cause:
        'The host and the device are not checking the same thing. Either they hash different bytes (padding, or the header included on one side and not the other), or they disagree on the signature encoding (raw r||s versus DER) or on byte order.',
      fix: 'Print the digest on both sides for the same package. Once the digests match, compare the signature format that each library expects.',
    },
    {
      symptom: 'A tampered image is accepted',
      cause:
        'One of three things: the return value is being misread, the digest is computed over the wrong region, or the boot partition is switched before the check runs.',
      fix: 'Unit-test the verifier on the host with the tampered package and step through it. Then inspect the order of the calls in the update path.',
    },
    {
      symptom: `The device won't boot after an interrupted update`,
      cause:
        'The update path changed the boot selection before the image was complete and verified, so the device now points at a partial image.',
      fix: 'Make switching the boot partition the final step of the update, and add test T7 to your automated set so this ordering stays checked.',
    },
    {
      symptom: 'The rollback test passes once, but old images are accepted after a factory reset or a config wipe',
      cause:
        'The minimum version is stored inside the region that the wipe erases, so the wipe removes the very value the rollback check depends on.',
      fix: 'Store it separately, and treat a missing value as "reject", not as zero.',
    },
    {
      symptom: 'Signature verification overflows a task stack',
      cause: 'Public-key operations in mbedTLS need far more stack than a typical task has.',
      fix: 'Measure the high-water mark of the task that does the verifying, and size its stack from that measurement.',
    },
  ],
  challenge: `Write a one-page residual-risk statement. It covers the three strongest attacks your design does **not** stop. Examples are reading the MAC key out of unencrypted flash, a debugger attached to the running device, and a fault injected at the signature branch.

For each attack, say what it would require of an attacker, and name the platform feature or design change that would address it. Then implement one of those fixes on your own board, if it is reversible.`,
  quiz: [
    {
      q: 'Why does the device hold a public key and not a shared secret for update verification?',
      kind: 'security',
      choices: [
        {
          t: `Extracting everything stored on one device gives an attacker nothing that can sign an update`,
          ok: true,
          why: `Correct. The ability to verify and the ability to sign are kept apart, so compromising a device doesn't let the attacker forge updates.`,
        },
        {
          t: `Public-key verification is faster than a MAC on a small microcontroller, so updates install sooner`,
          why: `It's considerably slower, in fact. Speed isn't the reason. Think about who is able to forge an update in each scheme.`,
        },
        {
          t: `A public key cannot be read out of flash, whereas a shared secret can`,
          why: `A public key can be read out of flash like any other data. What matters is what an attacker can do with it once it has been read.`,
        },
      ],
    },
    {
      q: 'The package header holds the firmware version, but only the image body is signed. What can an attacker do?',
      kind: 'security',
      choices: [
        {
          t: `Attach a high version number to an old, validly signed image and so pass the rollback check`,
          ok: true,
          why: `Correct. Any field outside the signed region is under the attacker's control, so a version check that reads it means nothing.`,
        },
        {
          t: `Nothing: the image cannot be changed without breaking the signature, and the image is what runs`,
          why: `It's true that the image is intact. But look at what the device uses to decide whether to accept it: part of that decision reads a field the signature doesn't cover.`,
        },
        {
          t: `Recover the private key, because unsigned fields beside a signature leak information about it`,
          why: `Unsigned header fields don't leak key material. The weakness is in what the device trusts.`,
        },
      ],
    },
    {
      q: 'What is wrong with this check, given that the function returns 0 on success and a negative value on failure?',
      kind: 'code',
      code: 'if (pk_verify(&ctx, hash, sig, sig_len)) {\n    activate_new_image();\n}',
      choices: [
        {
          t: `A failure code is non-zero and therefore true, so forgeries are activated`,
          ok: true,
          why: `Correct. The test is the wrong way round. It has to compare explicitly against the success value.`,
        },
        {
          t: `The hash and the signature are passed in the wrong order, so the comparison is always against zero`,
          why: `The argument order is whatever the API defines, and nothing here says it's wrong. The fault is in how the result is interpreted.`,
        },
        {
          t: `A single call cannot be trusted; verification must be repeated and both results combined`,
          why: `Redundant checks can help against fault injection, but that isn't what's missing here. This code lacks one correct comparison.`,
        },
      ],
    },
    {
      q: 'Your tampered-image test passes. You then comment out the signature check and the test still passes. What have you learned?',
      kind: 'concept',
      choices: [
        {
          t: `The test does not depend on the signature check; something else rejects the image`,
          ok: true,
          why: `Correct. If a test can't fail when the defence is removed, it isn't evidence for that defence.`,
        },
        {
          t: `The signature check is redundant, because another check already rejects tampered images`,
          why: `Another check rejected this particular tamper. That doesn't mean it rejects all of them. The signature is the only check that covers every byte.`,
        },
        {
          t: `The device has two independent layers of defence against tampered images`,
          why: `You haven't shown that. All you've shown is that this test can't tell the difference.`,
        },
      ],
    },
    {
      q: 'On boot the configuration blob fails its integrity check. Which behaviour is defensible?',
      kind: 'arch',
      choices: [
        {
          t: `Do not use it; enter the documented safe state with privileged features off, and report the fault`,
          ok: true,
          why: `Correct. This is failing closed: a corrupted or forged configuration can't grant anything.`,
        },
        {
          t: `Use it, but log a warning and raise an alert so that an operator can investigate later`,
          why: `That turns the integrity check into decoration, because the forged values still take effect.`,
        },
        {
          t: `Recompute the tag over the current contents, so that the next boot is clean, and continue`,
          why: `Re-tagging approves whatever happens to be there, and that's exactly what an attacker wants.`,
        },
      ],
    },
  ],
  requirements: {
    functional: [
      'FR-1: your device accepts a correctly signed, newer firmware image over a transport you have documented, and boots it.',
      'FR-2: a failed or interrupted update leaves the device running its previous firmware.',
      'FR-3: the device reports its firmware version, the result of the last update, and its rejection counters.',
      'FR-4: the configuration persists across resets and can be changed through an authorised path.',
    ],
    security: [
      'SR-1: an attacker who can send arbitrary update packages cannot cause the device to boot any image that was not signed by the lab signing key.',
      'SR-2: an attacker who holds an older, validly signed image cannot cause the device to boot it.',
      "SR-3: an attacker who can modify header fields cannot change the device's accept/reject decision for a signed image.",
      'SR-4: an attacker who can modify stored or transmitted data records cannot get a modified or replayed record accepted as genuine.',
      'SR-5: an attacker who can modify the stored configuration cannot get the modified configuration used. The device enters its safe state instead.',
      'SR-6: the signing private key is never present on the device or in the firmware repository.',
      'SR-7: malformed packages (truncated, oversize, bad lengths) are rejected, and never cause a crash, a hang or an out-of-bounds write.',
    ],
  },
  rubric: [
    {
      criterion: 'Threat model and requirements',
      points: 15,
      evidence:
        'Your completed worksheet, your SRs written in capability/outcome form, and the items you have stated are out of scope.',
    },
    {
      criterion: 'Authenticated update',
      points: 20,
      evidence:
        "Four things: the package format with the signed region marked; the source of the update path; logs of T1 to T4 showing the bytes you changed, the device's response and the version running after reboot; and the search output from T11.",
    },
    {
      criterion: 'Rollback protection',
      points: 10,
      evidence: 'Where you store the minimum version and when you raise it, plus your T5 result.',
    },
    {
      criterion: 'Data and configuration protection',
      points: 15,
      evidence: 'How you construct the tag, your results for T8 to T10, and a description of the safe state.',
    },
    {
      criterion: 'Robust parsing and fail-closed paths',
      points: 10,
      evidence: 'Your host unit tests for malformed packages, your T6 and T7 results, and a list of the error paths.',
    },
    {
      criterion: 'Automated negative tests',
      points: 20,
      evidence:
        'Your test scripts and their logs, and a mutation check showing that each test fails when its defence is disabled.',
    },
    {
      criterion: 'Honest residual-risk statement',
      points: 10,
      evidence:
        'What your design does not defend against, what each of those attacks would take, and which platform feature addresses it.',
    },
  ],
};

export default {
  skills: [],
  lessons: [],
  labs: [lab],
  glossary: [],
  troubleshooting: [],
  refs: [
    {
      org: 'Espressif',
      title: 'ESP-IDF Secure Boot V2 guide (source)',
      url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/security/secure-boot-v2.rst',
      note: 'Read this before you consider any eFuse-based protection. They are irreversible.',
    },
    {
      org: 'Espressif',
      title: 'ESP-IDF flash encryption guide (source)',
      url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/security/flash-encryption.rst',
    },
  ],
} satisfies SectionPart;
import type { Lab } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';
