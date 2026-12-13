// Practice scenarios 3, 4 and 5. Original course exercises; not MITRE material.
import { SCENARIO_NOTE, METHOD, refStep } from './sc-a.ts';
import {
  UPDATE_SOL,
  UPDATE_START,
  KEYPOL_SOL,
  KEYPOL_START,
  FRAME_C,
  RELAY_REF,
  RELAY_REF_OUT,
  FIELDBUS_REF,
  FIELDBUS_REF_OUT,
  KEYKEEPER_REF,
  KEYKEEPER_REF_OUT,
} from './code.ts';
import type { Lab } from '../../core/types.ts';

const relay: Lab = {
  id: 'ectf-sc-relay',
  title: 'Scenario 3: Relay, firmware update and provisioning',
  kind: 'Scenario',
  minutes: 360,
  summary: `You'll review an update system that checks a CRC, and replace it with one that verifies. Along the way you'll design signed images, anti-rollback, per-device keys and device-to-device trust.`,
  skills: ['ectf-sc-review-reference', 'ectf-sc-secure-update', 'ectf-sc-evidence'],
  requires: ['mcu-architecture', 'firmware-eng', 'security'],
  objectives: [
    `Trace an update from the first byte received to the first instruction executed, and find each place where trust is assumed.`,
    `Design an image format in which everything that affects the accept-or-refuse decision is covered by a signature.`,
    `Design anti-rollback state that only moves forward, and that survives an interrupted update.`,
    `Design provisioning so that no device holds anything that can authorise an update or impersonate another device.`,
  ],
  hardware: [
    'None required: decision logic, image tooling and tests run in the app and on a PC.',
    "Optional: an ESP32 development board you own, to observe the vendor's own update and secure-boot mechanisms (read the irreversibility warning in the steps first).",
  ],
  software: [
    'This app: the `secure-boot-chain`, `vuln-device`, `firmware-inspector`, `crypto-lab`, `integer-overflow` and C lab tools.',
    'Optional: gcc and Python 3 on a PC for a host-side packaging tool and bootloader-logic tests.',
  ],
  requirements: {
    functional: [
      'F1. A deployment secrets step runs once. A per-device build then produces firmware for one device with a unique 32-bit device ID.',
      'F2. A host packaging tool turns an application binary and a version number into an update file for one deployment.',
      'F3. A device receives an update file over its serial port, installs it, and reports the running version on request.',
      'F4. If power is lost at any point during an update, the device still boots a valid image afterwards.',
      'F5. Two devices of the same deployment connected by a serial link can each establish that the other belongs to the deployment before exchanging application data.',
      'F6. The application image may be up to 128 KiB.',
      'F7. The device answers an update with one status: accepted or refused. A refused update leaves the running image, the stored version and every other part of flash exactly as they were.',
    ],
    security: [
      "S1. A device installs and runs only application images produced by the deployment's packaging tool with the deployment's release key.",
      'S2. A device never installs or runs an image whose version is not greater than the highest version it has previously accepted. No command, flag or mode overrides this.',
      'S3. An update file produced for one deployment is refused by devices of another deployment.',
      'S4. Extracting every secret from one device does not allow creating an acceptable update, nor impersonating a different device in F5.',
      'S5. No byte of an image influences the device before the image is verified, other than being stored in an inactive area; verification is repeated at every boot.',
      'S6. Header fields (length, version, target) are validated before use; a malformed update file cannot cause writes outside the inactive image area.',
    ],
  },
  background: [
    SCENARIO_NOTE,
    `## The system

Relay devices sit in the field and receive new firmware over a serial link. They also talk to each other.

The adversary has four things going for them. They control the serial link. They hold old genuine update files. They own a device from a *different* deployment. And they have opened one device of this deployment and read its flash.

${METHOD}`,
    {
      t: 'callout',
      kind: 'note',
      title: 'How this relates to real eCTF years',
      md: `In the 2024, 2025 and 2026 example designs, teams did not write the first-stage bootloader. A MITRE-supplied bootloader occupies the start of flash, and the team's firmware starts at a fixed address after it. Earlier years were different: in 2017 teams built a secure bootloader, and in 2022 a firmware installation routine.

This scenario teaches the general technique on a generic model. It does not reproduce any of those systems.`,
    },
    `## Interface specification

**Reference update file.** This is the format you'll replace with your signed one. All integers are 32-bit little-endian.

| Offset | Size | Field | Meaning in the reference design |
|---|---|---|---|
| 0 | 4 | magic | the ASCII bytes \`RLY1\` |
| 4 | 4 | version | release number |
| 8 | 4 | length | number of image bytes that follow the header |
| 12 | 4 | flags | bit 0 = "force install" |
| 16 | 4 | crc | CRC-32 (reflected, polynomial 0xEDB88320, as used by zip) of the image bytes |
| 20 | length | image | the application |

**Device boundary in the host build.** In the host build, flash is an array, and the device is these functions:

- \`dev_factory(version, image, len)\` is the factory installation of the first image.
- \`dev_update(file, n)\` is called when an update file of \`n\` bytes has arrived. It returns \`UPD_OK\` or \`UPD_REFUSED\` (F7).
- \`dev_boot()\` is a reset. It returns the version of the image that would start, or 0 if the device stays in its loader.
- \`dev_test_active_image()\` gives the tests a pointer to the bytes that would execute. The tests use it two ways: to check that a *complete* genuine image is there, and to alter flash behind the device's back (T-S5-1).
- \`pkg_make()\` is the packaging tool of F2.

**Power loss.** How do you cut power in a program on a PC? The model uses \`flash_budget\`, the number of flash operations (one erase, or one byte programmed) that still succeed. After the budget runs out, every flash operation is silently lost. That leaves flash in the state the device would be found in at the next power-up.

The harness sets the budget, calls \`dev_update()\`, restores the budget and calls \`dev_boot()\`. One thing the model doesn't show: a real page interrupted mid-write can also hold indeterminate data. Record that as residual risk.

**Signatures in the host build.** The reference design needs no key. Yours needs a signature to be created in \`pkg_make()\` and verified in the device part. Link a maintained library for this (on a PC, OpenSSL's EVP interface with \`-lcrypto\`), and do not write the arithmetic yourself.

A boolean stand-in is acceptable while you debug the slot logic. It is not evidence for S1, S3 or S4.`,
    `## The insecure reference design

Rows marked † describe parts of the reference system that aren't in the step 2 listing. Those parts are the later symmetric-key variant and the device-to-device handshake. You review them from the description.

| Aspect of the reference design | Requirement it falls short of | Why, at design level |
|---|---|---|
| Integrity check is a CRC-32 over the image | S1 | A CRC detects accidents. Anyone can compute a correct one for any image. |
| Header is \`{version, length, flags}\` and is not covered by any check | S2, S6 | The fields that drive the decision can be edited independently of the image. |
| \`flags\` bit 0 is "force install", used in the factory | S2 | A mode that overrides the version check exists and is reachable from the update file. |
| Version compared with "older than" only, so the same version re-installs | S2 | Non-strict comparison allows re-installation of a known image. |
| † One symmetric "update key" in every device of every deployment authenticates a later variant of the format | S1, S3, S4 | The key that verifies also creates; one opened device can authorise updates everywhere. |
| The loader erases the running application, then receives and checks | F4, S5 | Unverified data replaces the working image; failure leaves nothing bootable. |
| \`length\` from the header sizes the flash write | S6 | A length larger than the application area writes beyond it; arithmetic on it can wrap. |
| The check happens once, at install | S5 | Nothing re-examines the image if flash changes afterwards. |
| † Device-to-device "handshake" compares a deployment ID sent in clear | S4 | Identity is asserted, not proven. |`,
    `## Design notes

These notes sketch one design that meets the requirements. The decisions inside it are still yours to make and defend.

### Why a signature and not a MAC, for S1 and S4

With a MAC, the key that verifies is also the key that creates, so every device would hold something that can authorise an update. A signature splits the two. The device stores only the public half of the release key, and nothing extractable from a device can sign.

### What is signed

There is one header. It contains a deployment identifier, the version, the image length and the image hash, and the signature covers the whole header.

The bootloader verifies the signature, then checks the fields, then hashes the image and compares. The image itself isn't signed directly, but its hash sits inside the signed header, so the image is covered.

### Slots

There are two application areas, A and B, and a small record that says which one is active and what the minimum version is. The device receives into the inactive slot, verifies, and updates the record as the final step.

### The minimum version

This is a counter that only moves forward. Decide where it lives and when it is raised. The timing matters: if you raise it before the new image has proven it can boot, you risk a device that refuses both its images.

### Device-to-device trust (F5, S4)

Each device gets its own key pair at build time. It also gets a statement that binds its device ID to its public key, signed by a deployment key that exists only in the build system.

A peer checks this in two steps. It verifies the statement with the deployment public key. Then it requires a signature, made with the device key, over a fresh nonce.

So what does opening one device give the adversary? That device's private key, and nothing that speaks for another.`,
  ],
  diagram: [
    {
      t: 'ascii',
      caption: `A generic flash layout and update file for this exercise. The addresses and sizes are yours to choose. This is not any real chip's layout.`,
      text: `FLASH (generic model)                         UPDATE FILE
┌───────────────────────────┐              ┌────────────────────────────────┐
│ BOOTLOADER  (never updated)│              │ header (signed):               │
│  release public key        │              │   magic, format version        │
│  deployment ID             │              │   deployment ID                │
├───────────────────────────┤              │   image version                │
│ BOOT RECORD (two copies)   │              │   image length                 │
│  active slot, min version  │              │   SHA-256 of image             │
├───────────────────────────┤              ├────────────────────────────────┤
│ SLOT A  (application)      │              │ signature over header (ECDSA)  │
├───────────────────────────┤              ├────────────────────────────────┤
│ SLOT B  (application)      │              │ image bytes                    │
├───────────────────────────┤              └────────────────────────────────┘
│ DEVICE IDENTITY            │
│  device ID, device key pair│   Boot: read record → verify active slot → run it;
│  signed identity statement │         if it fails, verify the other slot; else stay in loader.
└───────────────────────────┘`,
    },
    {
      t: 'widget',
      name: 'secure-boot-chain',
      props: { platform: 'generic' },
      title: 'The chain you are designing',
      caption: `Keep this model open while you design. Tamper with a stage, swap a key, present an older version, and note the stage at which each one must be caught.`,
    },
  ],
  steps: [
    {
      title: 'Requirements, assumptions and the trace',
      md: `Start by putting the requirements in a table, as in the earlier scenarios.

Then write the **trace** of the reference design. A trace is a numbered list that runs from "first byte of the update arrives" to "first instruction of the new image executes". At each step, write down two things: what has been checked so far, and what has been modified so far.

Now compare the two columns. Every step where "modified" runs ahead of "checked" is a finding, because the device has changed itself on the strength of data it hasn't verified.`,
    },
    refStep(
      'relay_ref',
      RELAY_REF,
      RELAY_REF_OUT,
      `The reference loader, its packaging tool and a model of flash are 70 lines of C. Use the listing to check the trace you wrote in step 1. If you want to watch "modified" run ahead of "checked", put a \`printf\` after each flash operation.`,
    ),
    {
      title: 'Review the reference design',
      md: `The simulations let you see three of the reference design's weakness classes concretely:

1. a rollback that an updater accepts,
2. what an update image reveals when you inspect it,
3. a header length that passes a check because the arithmetic wraps.

Write each one as a finding, with its defence and its verification test.`,
      blocks: [
        {
          t: 'widget',
          name: 'vuln-device',
          props: { device: 'rollback-updater' },
          title: 'A simulated updater with the reference version logic',
          caption: `This simulation is vulnerable on purpose. Which requirement does it break, and which negative test would have caught it?`,
        },
        {
          t: 'widget',
          name: 'firmware-inspector',
          props: { image: 'updater' },
          title: 'Inspect an update image',
          caption: `This is a synthetic image bundled with the course. List the fields a device would have to believe, and anything in it that S4 says no device should hold.`,
        },
        {
          t: 'widget',
          name: 'integer-overflow',
          props: { challenge: 'length-check' },
          title: 'A length check that can wrap',
          caption: `Relate this to the header's length field and to S6. Then write the check in a form that can't wrap.`,
        },
      ],
    },
    {
      title: 'Design the image format and verification order',
      md: `Specify the header byte by byte, with fixed sizes and a stated byte order.

Then write the order in which the bootloader verifies things, and justify it. The order matters because each check may only read what earlier checks have made trustworthy. Here it is:

1. Header length and magic. These are cheap, and no trust is involved.
2. **Signature over the header.** Nothing in the header is believed before this.
3. Deployment ID equals mine (S3).
4. Version strictly greater than the stored minimum (S2). No flag field exists.
5. Length greater than zero and not greater than the slot size (S6).
6. Hash of the received image equals the header's hash (S1).

Try signing and tampering in the tool below to see which changes a signature detects.`,
      blocks: [
        {
          t: 'widget',
          name: 'crypto-lab',
          props: { tab: 'sign' },
          title: 'ECDSA sign, verify, tamper',
          caption: `This is real WebCrypto ECDSA P-256, run on data you type. Change one character of the signed text and verify again.`,
        },
      ],
    },
    {
      title: 'Implement the acceptance decision',
      md: `Now turn that order into code. The decision function receives the header and the result of the signature verification, and it returns one code that says accept or why not. Fix the reference logic so that it follows the order you wrote down.`,
      blocks: [
        {
          t: 'widget',
          name: 'c-lab',
          title: 'C lab: the update acceptance decision',
          props: {
            title: 'Update decision',
            prompt: `\`update_decision()\` returns a code for each of eight update headers presented to device \`0x1001\`, whose stored minimum version is 7. (In this exercise the header's first field identifies the target; in your design it is the deployment ID.)

The reference logic honours the "force" flag, compares the version non-strictly, checks the signature late, and never looks at the target or the length.

Required output: \`01233441\`, meaning accepted, bad signature, wrong target, rollback (same version), rollback (old version with the force flag), bad length (too long), bad length (zero), and bad signature for a header in which *every* field is wrong: when the signature does not verify, that is the only thing the device may report, because nothing else in the header can be believed.

Fix \`update_decision()\`. Do not change \`main\`.`,
            starter: UPDATE_START,
            solution: UPDATE_SOL,
            tests: [
              {
                name: 'forged, foreign, old, forced and oversized updates refused; signature checked first',
                stdout: '01233441\n',
              },
            ],
            hints: [
              'Think about which check has to come first, so that no later check reads a field nobody has vouched for.',
              'The fifth header sets the force flag. S2 says no flag overrides the version rule, so the right amount of code handling that flag is none at all.',
              '"Not greater than the highest accepted version" includes equal, so refuse an equal version too. Then bound the length on both sides: refuse zero, and refuse anything above the slot size.',
            ],
            explain: `The order of the checks is the design: signature, target, version, length.

Look at how the force flag is handled. The code doesn't check it and reject it. It ignores the flag entirely, because a path that doesn't exist can't be reached.

On a device, \`sig_ok\` comes from a library verification call, and you compare that call's return value against its one success value. This program was also compiled and run with gcc on a host.`,
          },
          caption: `This runs in the app's C interpreter. The signature verification itself is represented by its boolean result.`,
        },
      ],
    },
    {
      title: 'Design the boot record and power-loss behaviour',
      md: `The decision is right. Now make sure the device can't be caught half-way through acting on it.

Specify the boot record: the active slot, the minimum version, and the record's own integrity check. Store two copies of it. Then a write that's interrupted by power loss still leaves one valid copy.

Next, write the update sequence as numbered steps. After each step, answer this question: *if power is lost here, what does the next boot do?* Every answer must be "boots a verified image".

Last, decide when the minimum version is raised, and defend that decision in your S2 argument. If you raise it only after the new image has started and confirmed itself, you're protected against a release that is signed but broken. State what an adversary could do in the window before confirmation, if anything.`,
    },
    {
      title: 'Design provisioning and the device-to-device handshake',
      md: `Write the secrets step and the per-device build step as lists of inputs and outputs.

For every key, answer four questions: who generates it, from what randomness, where the private half is stored, and which devices hold the public half.

Then check the result against S4. List what the opened device contains, and what each item allows its holder to do.

After that, specify the F5 handshake. Each side sends its identity statement and a fresh nonce. Each side verifies the other's statement with the deployment public key. And each side requires a signature, made with the device key, over both nonces and both device IDs.`,
    },
    {
      title: 'Build the host tooling and tests; optional hardware observation',
      md: `Replace the device part of \`relay_ref.c\` with your design. That's two slots, the two-copy boot record, and verification in \`dev_update()\` and again in \`dev_boot()\`. Replace \`pkg_make()\` with your signed format. Keep the function names so the harness links.

Work until every harness line prints PASS under the sanitizer build. Then add the tests the harness lists at its end.

One test needs more than adding. Extend T-F4 into a loop that sets \`flash_budget\` to **every** value from 0 up to the number of operations a complete update needs. After each interrupted update, a complete image must still run. That loop is the power-loss table of step 6, executed.

### If you'd like a separate packaging tool

Python with a maintained cryptography library is suitable. Have the tool write the same files and feed them to the harness. Generate the negative-test files with the tool as well: flipped bit, wrong key, older version, other deployment, oversized length.

### Optional, on an ESP32 you own

The vendor's SDK already implements signed application images, rollback protection and two-slot updates. Reading how it does that, and running its update examples *without* enabling secure boot, gives you a useful comparison with your own design.

Do not enable Secure Boot or flash encryption on a board you want to reuse freely. Both burn eFuses and are permanent. Which schemes are available depends on the chip and its revision (see the security section).`,
    },
  ],
  walkthrough: `## What the important lines do

These are the lines of the decision function from the C lab, in the order they run, followed by what happens around the function on a device.

**\`if (!sig_ok) return UPD_BAD_SIG;\`** comes first. Until it has passed, the header is bytes of unknown origin. If the code read \`h->version\` before this line, unauthenticated data would be steering the control flow.

**\`h->device_id != my_id\`** compares a signed field with a constant stored in the bootloader's own region. An image can be authentic and still be meant for someone else. This is where it gets refused, and that's S3.

**\`h->version <= min_version\`** uses the stored minimum, which lives in the boot record that only the bootloader writes. Equality is refused. Nothing in the header can alter this comparison, and the flags field is never read.

**\`h->length == 0 || h->length > SLOT_SIZE\`** compares the field directly against a constant. There's no addition or multiplication before the comparison, so nothing can wrap.

**On the device**, the image is received into the inactive slot. That means the flash write itself is the only effect unverified data can have, and it's confined to an area that is never executed until verified.

At boot, the same verification runs again over the active slot. So a change made to flash after installation is caught before any of it executes.`,
  testing: [
    `Generate every negative-test file with your own packaging tool.

The harness in step 2 automates T-F3, T-F4 (one interruption point), T-F6, T-S1-1, T-S1-4, T-S2-1, T-S2-2, a forced-rollback test, T-S5-1 and T-S6-1/2.

Note what the harness counts as proof. It doesn't accept "the device reports version 2" by itself. It also compares the bytes that would execute with the genuine image.

| ID | Requirement | Test | You should see |
|---|---|---|---|
| T-F3 | F3 | Install version n+1; query version | Reports n+1 |
| T-F4 | F4 | Stop the transfer (or cut power) at 10 %, 50 %, 99 % and just before the record update | Device boots the previous version each time |
| T-F6 | F6 | Image of exactly the maximum size | Installs |
| T-S1-1 | S1 | Valid file with one image byte changed | Refused; active image unchanged |
| T-S1-2 | S1 | Valid file with one header byte changed | Refused |
| T-S1-3 | S1 | File signed with a different key | Refused |
| T-S1-4 | S1 | Reference-design file (correct CRC, no signature) | Refused |
| T-S2-1 | S2 | Correctly signed older version | Refused |
| T-S2-2 | S2 | Correctly signed file with the same version as installed | Refused |
| T-S2-3 | S2 | Install n+1, then n+2, then present n+1 | Refused |
| T-S3-1 | S3 | Correctly signed file from another deployment's secrets | Refused |
| T-S4-1 | S4 | Search a device image for the release private key and the deployment private key | Absent |
| T-S4-2 | S4 | F5 handshake using device 1's key with device 2's identity statement | Refused |
| T-S5-1 | S5 | Modify one byte of the active slot directly in a test harness, then boot | Bootloader refuses that slot; falls back or stays in loader |
| T-S6-1 | S6 | Header length = slot size + 1; length = 0; length = 0xFFFFFFFF | Refused before any write |
| T-S6-2 | S6 | Random and truncated update files against the host build under sanitizers | Refused; no sanitizer report |`,
    {
      t: 'callout',
      kind: 'sim',
      md: `Without hardware, you run T-F4 and T-S5-1 against a host model. In that model, flash is an array, and "power loss" means stopping the update function at a chosen step. That verifies your sequence logic.

It doesn't verify flash behaviour on a real chip, where a write interrupted part-way can leave a page in an indeterminate state. Your two-copy boot record is designed for exactly that case, and it needs hardware testing to confirm.`,
    },
  ],
  troubleshooting: [
    {
      symptom: `A valid update is refused with a signature error`,
      cause: `The packaging tool and the device disagree on the exact bytes that were signed. The usual suspects are field order, padding in a C struct, byte order, and signature encoding.`,
      fix: `Serialise the header explicitly, byte by byte, on both sides. Don't sign a struct as it sits in memory. Compare hex dumps, and agree on raw versus DER signature encoding.`,
    },
    {
      symptom: `After a successful update, the device refuses to boot either slot`,
      cause: `The minimum version was raised before the new image was confirmed, and the new image then fails verification or crashes. The old image is now below the minimum, so neither one is acceptable.`,
      fix: `Raise the minimum version only after the new image is verified and confirmed. Keep the old slot valid until then.`,
    },
    {
      symptom: `Boot takes noticeably longer after you add verification at every boot`,
      cause: `The device is hashing the whole image and verifying a signature, and on a small core that takes time.`,
      fix: `Measure it. Hardware hash acceleration helps, if the chip has it. Do not remove the check. State the boot-time cost in the design.`,
    },
    {
      symptom: `The device image contains the release private key`,
      cause: `The whole secrets file is being included in a generated header, so everything in it ends up in the image.`,
      fix: `Generate per-device headers that contain only what that device needs. Then add the image search as an automated test.`,
    },
  ],
  challenge: `Add **confidentiality** of the image in transit, as a requirement S7 that you write, without weakening S4.

Three things are wanted at once. The image must be unreadable to someone holding the update file. Opening one device must not expose a key that decrypts updates for all other devices. *And* there must still be one update file per release, not one per device.

Decide whether all of these are achievable together. If they aren't, say which requirement you would ask to have clarified. No solution is given.`,
  rubric: [
    {
      criterion: 'Trace and review of the reference design',
      points: 20,
      evidence: `Your step-by-step trace with its checked and modified columns. One finding for each FAIL line of the reference harness (CRC, force flag, non-strict version, erase-before-verify, unbounded length, install-only check), plus the two † rows. Each finding names the failing test ID.`,
    },
    {
      criterion: 'Image format and verification order',
      points: 20,
      evidence:
        'A header table that gives the offset, size and byte order of every field, and the exact byte range that is signed. Your ordered list of checks, with the justification for the order. The C lab passed (`01233441`).',
    },
    {
      criterion: 'Anti-rollback and power-loss design (S2, F4)',
      points: 20,
      evidence: `The boot record layout and your per-step power-loss table. Harness PASS for T-S2-1, T-S2-2, the forced-rollback test and T-S2-3. The log of your T-F4 loop over every flash_budget value, with a complete image running after each one.`,
    },
    {
      criterion: 'Provisioning and device-to-device trust (S3, S4)',
      points: 20,
      evidence:
        'A key inventory (who generates each key, where it is stored, which devices hold which half) and a handshake message table. PASS for T-S3-1 and T-S4-2. A `strings`/hex search of a device image that shows no private release key and no private deployment key.',
    },
    {
      criterion: 'Verify before use, every boot; bounded parsing (S5, S6)',
      points: 10,
      evidence: `Harness PASS for T-S5-1 and T-S6-1/2, including length 0xFFFFFFFF. Also your run of random and truncated files under -fsanitize=address,undefined, ending without a sanitizer report.`,
    },
    {
      criterion: 'Security arguments and residual risk',
      points: 10,
      evidence: `A six-part argument for each requirement, and an honest statement of what your design relies on the first boot stage and the hardware for.`,
    },
  ],
  quiz: [
    {
      q: 'Why is a CRC-32 unsuitable for S1?',
      kind: 'security',
      choices: [
        {
          t: 'It is too short: a CRC-64 would give enough bits to be secure.',
          why: `Length isn't the issue. Ask yourself who is able to compute a valid check value for a modified image.`,
        },
        {
          t: 'It involves no secret, so anyone can compute a correct CRC for any image they like.',
          ok: true,
          why: `A CRC protects against accidental corruption, and that's all it was built for. Authenticity needs something only the legitimate producer can create.`,
        },
        {
          t: 'It is too slow to compute over a 128 KiB image on a small microcontroller.',
          why: `Speed isn't the problem. CRCs are among the cheapest checks available, and they're often hardware-accelerated.`,
        },
      ],
    },
    {
      q: 'The reference design has a "force install" flag for factory use. What is the correct treatment in the redesign?',
      kind: 'arch',
      choices: [
        {
          t: 'Keep it, but require the flag to be inside the signed header so nobody can add it.',
          why: `Then every correctly signed old image that has the flag set is a rollback waiting to be used. S2 says nothing overrides the version rule.`,
        },
        {
          t: 'Keep it, but honour it only after a secret factory command has been sent.',
          why: `A secret command is a leftover debug feature, and its credential sits in the image. The override is still reachable.`,
        },
        {
          t: 'Remove it; the factory installs the first image by the normal path.',
          ok: true,
          why: `A path that doesn't exist can't be misused. And the first installation doesn't need an exception to the version rule in the first place.`,
        },
      ],
    },
    {
      q: 'An image is received into the inactive slot, verified, and then the boot record is updated. Power is lost while the record is being written. With two record copies, what should the next boot do?',
      kind: 'arch',
      choices: [
        {
          t: 'Use whichever copy of the record passes its own integrity check, and verify the slot it names.',
          ok: true,
          why: `One copy is always intact. Whichever copy that is, it points at an image that then passes verification, either the old one or the new one.`,
        },
        {
          t: 'Assume the update completed, since the image was already verified, and boot the new slot.',
          why: `The record may not have been written. Acting on an assumption, when you could act on verified state, is the thing this design exists to avoid.`,
        },
        {
          t: 'Erase both slots and wait for a new update, since the state is unknown.',
          why: `That turns a harmless interruption into a device with no firmware, which violates F4.`,
        },
      ],
    },
    {
      q: "After opening one device, an adversary has that device's private key and its signed identity statement. Why can they not impersonate device 2?",
      kind: 'security',
      choices: [
        {
          t: 'Because device IDs are secret values that never appear on the link.',
          why: `Device IDs are sent in the handshake, so they aren't secret and can't be what stops the adversary.`,
        },
        {
          t: 'Because only the deployment key can bind an ID to a key, and no device holds it.',
          ok: true,
          why: `The identity statement binds an ID to a public key. Without the deployment key, the adversary can't make a new binding. Without device 2's private key, they can't use its existing one.`,
        },
        {
          t: 'Because the handshake is encrypted, so the adversary cannot read what device 2 would send.',
          why: `Encryption hides content. What prevents impersonation is the thing each side must sign, and keeping the exchange secret doesn't add that.`,
        },
      ],
    },
    {
      q: 'Which check order is correct for a received update header?',
      kind: 'code',
      choices: [
        {
          t: 'Version, length, signature.',
          why: `The first two checks read fields that nobody has vouched for yet. That lets unauthenticated data drive the logic.`,
        },
        {
          t: 'Signature, then target, version and length.',
          ok: true,
          why: `Once the signature verifies, you know every other field came from the release system, so it's safe to evaluate them.`,
        },
        {
          t: 'Length, then copy the image, then signature.',
          why: `This copies on the strength of a length nobody has verified. That's the memory-safety weakness S6 names.`,
        },
      ],
    },
  ],
};

const fieldbus: Lab = {
  id: 'ectf-sc-fieldbus',
  title: 'Scenario 4: Fieldbus, protected communication between nodes',
  kind: 'Scenario',
  minutes: 360,
  summary: `A controller, two sensor nodes and an actuator share one bus. The readings are sensitive, and you have to protect them both on the wire and in flash.`,
  skills: ['ectf-sc-review-reference', 'ectf-sc-protected-comms', 'ectf-sc-evidence'],
  requires: ['protocols', 'rtos', 'firmware-eng', 'security'],
  objectives: [
    `Review a multi-node bus protocol, looking for spoofing, replay, redirection, reflection and parsing defects.`,
    `Design an AEAD-protected frame whose nonce can't repeat, and that includes across resets.`,
    `Design pairwise keys, so that one opened node doesn't expose the others.`,
    `Protect a stored log so that it's confidential and tamper-evident, and can't be silently rolled back.`,
  ],
  hardware: [
    'None required: frame handling, key design and tests run in the app and on a PC.',
    'Optional: three ESP32 development boards you own, two pull-up resistors (4.7 kΩ is a common starting value for a short 100 kHz I2C bus at 3.3 V), a breadboard and jumper wires.',
    'Optional: a logic analyser to observe the bus.',
  ],
  software: [
    'This app: the `packet-explorer`, `crypto-lab`, `replay-attack`, `integer-overflow`, `stack-smash` and `i2c-visualizer` tools.',
    'Optional: gcc on a PC with sanitizers; a library providing an AEAD (mbedTLS in ESP-IDF; wolfSSL is the optional example library named in recent eCTF example repositories).',
  ],
  requirements: {
    functional: [
      'F1. One controller and up to three nodes share a bus; the controller initiates every exchange. Node IDs are 1 to 3; the controller is 0.',
      'F2. The controller polls each sensor node once per second; the node returns a reading of up to 64 bytes.',
      'F3. The controller sends commands of up to 64 bytes to the actuator node; the actuator acknowledges.',
      'F4. A complete exchange (request and response) finishes within 100 ms.',
      'F5. The controller stores the 32 most recent readings in flash and can output them on its console after PIN login.',
      'F6. A node can be replaced by building a new node with the same ID for the same deployment, without rebuilding the others.',
      'F7. A frame that is not accepted is dropped silently: no reply, no action, no change of stored state. The controller treats a missing reply after 100 ms as a failed exchange and continues with the next poll.',
    ],
    security: [
      'S1. A device acts only on messages produced by the legitimate peer for this deployment; a modified message is rejected.',
      'S2. An observer of the bus learns nothing about reading or command contents beyond their length and timing.',
      'S3. A message is accepted at most once, only by the device it was addressed to, and only in the direction it was sent.',
      'S4. Readings stored in flash are confidential and tamper-evident, and a stored record cannot be replaced by an older valid record without detection.',
      'S5. Extracting all secrets from one node does not allow reading or forging traffic between the controller and any other node.',
      'S6. No received frame, whatever its contents, causes a read or write outside the receive buffer; malformed frames are dropped in bounded time and leave no state changed.',
    ],
  },
  background: [
    SCENARIO_NOTE,
    `## The system

Four devices share two wires, so anything attached to those wires sees every frame.

The adversary can attach to the bus, observe everything and inject frames. They have also opened one sensor node and read its flash. They can't read the controller's flash, and you should record that as an assumption.

One thing is deliberately left out of the requirements. A shared bus can always be jammed by anything attached to it, so availability against a bus-level attacker is **not** a requirement here. Say so in your residual risks. Don't let your report imply otherwise.

The multi-board I2C arrangement resembles the general shape of the 2024 eCTF example system (one application processor as I2C controller, components as peripherals). This scenario is an original exercise on that generic shape. It reproduces neither that system nor its requirements.

${METHOD}`,
    `## Interface specification

**Reference frame** (to be replaced). The layout is \`src(1) dst(1) len(1) payload(len) crc(1)\`. The \`crc\` is CRC-8 with polynomial 0x07 and initial value 0, computed over the first \`3 + len\` bytes, and \`len\` is at most 64.

Three kinds of frame use this layout. A poll request carries the one-byte payload \`R\`. A sensor answers with its reading. The actuator answers a command with the one-byte payload \`A\`.

**Device boundary in the host build.** The rule is one frame in, at most one frame out.

| Function | Contract |
|---|---|
| \`node_init(nd, deployment, id)\`, \`ctrl_init(c, deployment)\` | Stand for the secrets step and the per-device build. Different \`deployment\` numbers stand for different runs of the secrets step. |
| \`ctrl_poll(c, node, out)\`, \`ctrl_command(c, node, cmd, len, out)\` | The controller builds a request frame and returns its length. |
| \`node_rx(nd, frame, n, reply)\` | A node received \`n\` bytes. Returns the reply length, or 0 if the frame was dropped (F7). The actuator counts executed commands in \`ram.actions\`. |
| \`ctrl_rx(c, frame, n)\` | The controller received a reply. Returns 1 if accepted (the reading is stored and logged), 0 if dropped. |
| \`ctrl_log_read(c, i, out)\` | Log record \`i\` as the console would print it after login; \`-1\` if the record is empty or fails its integrity check. \`c.flash\` is the log's flash, which the tests may inspect and alter. |

Three details of the harness are worth knowing before you read it.

First, it always passes frames in a 300-byte zero-filled buffer. So a device that believes an over-long length field reads defined bytes, and the test gives the same result every time.

Second, the PIN login of F5 is scenario 1's mechanism, and this harness doesn't repeat it.

Third, there's a function called \`fixup()\`. It stands for "everything a party without keys can recompute after editing a frame". In the reference design that's the CRC. In yours it's nothing at all.`,
    `## The insecure reference design

Rows marked † describe parts of the reference system that aren't in the step 2 listing. You review those from the description.

| Aspect of the reference design | Requirement it falls short of | Why, at design level |
|---|---|---|
| Frames are \`src, dst, len, payload, CRC-8\` in clear | S1, S2 | No secrecy; the CRC involves no key, so any device can produce valid frames. |
| A node acts on any frame whose \`dst\` is its own ID | S1, S3 | The source field is a claim nobody verifies. |
| No counter or nonce | S3 | Every valid frame remains valid indefinitely. |
| Request and response share one layout and no direction marker | S3 | With \`src\` and \`dst\` exchanged (both are unverified claims) the controller's own request is accepted as a node's reply. |
| Receiver copies \`len\` bytes into a 64-byte buffer, before checking the CRC | S6 | The length field is trusted; values above 64 write past the buffer, and the write happens even for a frame that is then dropped. |
| † A later revision "encrypts" payloads with one AES key compiled into every device, fixed IV | S2, S5 | Equal plaintexts give equal ciphertexts; one opened node reads everything; still no integrity. |
| Log records are written to flash in clear, appended in order | S4 | Readable from flash; any record can be altered or the log truncated. |
| † The actuator's handler runs in interrupt context and parses the frame there | S6 (supporting), F4 | Unbounded work on attacker-controlled input at the highest priority. |`,
    `## Design notes

These notes outline one design. Several of the choices in it are left open for you.

### Keys

The keys are pairwise: one per node, shared between that node and the controller. The build system computes \`k_n = KDF(deployment_secret, "bus" || node_id)\`. Node \`n\` is built with \`k_n\`, and the controller is built with all three.

Notice what F6 does to this. A replacement node with the same ID gets the same \`k_n\`, which raises a question you must answer in step 4.

The deployment secret itself is in no image. Derive separate subkeys per direction.

### Frame

The frame has three parts. A header in clear (source, destination, counter, length) is authenticated as associated data. The payload is encrypted. A 16-byte tag follows.

### Nonce

The nonce is built from the direction and the counter. It's never transmitted separately, and it's never random.

The hard part is the reset. A counter held in RAM restarts at zero, and it does so under the same key, which is exactly the repeat you have to prevent. You have two ways out:

- Persist the counter. Flash wear at one frame per second needs arithmetic before you commit to this.
- Establish a fresh session key at every start-up, using a nonce from each side, and count within the session.

### Storage

Use one AEAD record per reading, with the record's sequence number and slot index as associated data, under a storage key that is distinct from any bus key.

Keep a monotonic "latest sequence number" separately. That's what detects a log that has been rolled back or truncated.`,
  ],
  diagram: [
    {
      t: 'ascii',
      caption: `The bus topology and the protected frame. This is also the optional I2C wiring between ESP32 boards you own. Choose SDA and SCL pins that are free on your boards: check the pinout, and avoid strapping pins.`,
      text: `                3.3 V
                 │   │
               [Rp] [Rp]            one pull-up pair for the whole bus
                 │   │
  SDA ───────────┴───┼──────────┬──────────────┬──────────────┐
  SCL ───────────────┴──────────┼──┬───────────┼──┬───────────┼──┐
                                │  │           │  │           │  │
                          ┌─────┴──┴───┐ ┌─────┴──┴───┐ ┌─────┴──┴───┐
   CONTROLLER (id 0) ─────┤ SENSOR  1  │ │ SENSOR  2  │ │ ACTUATOR 3 │
   holds k1, k2, k3       │ holds k1   │ │ holds k2   │ │ holds k3   │
                          └────────────┘ └────────────┘ └────────────┘
  GND common to every board (required)

  FRAME    src(1) dst(1) counter(4) len(1) │ ciphertext(len) │ tag(16)
           └──────── associated data ─────┘  encrypted          authenticates all of it`,
    },
    {
      t: 'widget',
      name: 'i2c-visualizer',
      props: { device: 'eeprom' },
      title: 'What an observer of the bus sees',
      caption: `A reminder of what's on the wires. Every address and every data byte is visible to anything attached to the bus. This is the adversary's view that S2 assumes.`,
    },
  ],
  steps: [
    {
      title: 'Requirements, assumptions and threat model',
      md: `Put the requirements in a table, with a verification method for each.

Record the four assumptions:

- the bus is fully observable and injectable,
- one sensor node has been extracted,
- the controller's flash is not readable,
- jamming is out of scope.

Then list the assets for each device, and the entry points. The entry points are the bus (every frame type, in both directions), the controller console, and each device's flash.`,
    },
    refStep(
      'fieldbus_ref',
      FIELDBUS_REF,
      FIELDBUS_REF_OUT,
      `The reference controller and nodes are 60 lines of C. The reading the tests use is the text \`21.5C;humidity=40\`. Two of the tests do nothing more than search for its first bytes, one on the bus and one in the controller's flash.`,
    ),
    {
      title: 'Review the reference design: frames',
      md: `Take one reference frame and ask the four protocol questions about it: can it be replayed, redirected, reflected or re-typed?

Then walk the memory-safety class over the receive path. The simulations below let you examine a frame whose length field is trusted, and a check value that involves no key.`,
      blocks: [
        {
          t: 'widget',
          name: 'packet-explorer',
          props: { challenge: 'find-length-bug' },
          title: 'A frame whose length field is believed',
          caption: `Find the inconsistency that a receiver must reject. Then write down the three length checks your parser will perform.`,
        },
        {
          t: 'widget',
          name: 'stack-smash',
          props: { mitigation: 'bounds' },
          title: 'The receive buffer with and without a bounds check',
          caption: `This is a simulated stack. Switch the mitigation off to see the reference behaviour, then switch it on. Note the boundary tests that verify it.`,
        },
        {
          t: 'widget',
          name: 'replay-attack',
          props: { defence: 'counter' },
          title: 'A frame accepted twice',
          caption: `This is a simulated link. Relate the counter defence to S3, and to the nonce construction you're about to design.`,
        },
      ],
    },
    {
      title: 'Review the reference design: the "encrypted" revision and storage',
      md: `The later revision of the reference design adds encryption, which sounds like progress. But it uses a fixed IV and no authentication.

Use the AEAD tool to see what each of those costs: what a repeated nonce reveals, and what a missing tag permits.

Then review the stored log against S4. The question to answer is this: what can someone who can write flash do to a clear-text, append-only log?`,
      blocks: [
        {
          t: 'widget',
          name: 'crypto-lab',
          props: { tab: 'aead' },
          title: 'Nonce reuse and missing authentication',
          caption: `This is real WebCrypto AES-GCM, run on data you type. Encrypt two messages under one nonce and compare them. Then alter a ciphertext and decrypt it.`,
        },
      ],
    },
    {
      title: 'Design keys, sessions and the frame',
      md: `You've seen what's wrong. Now write the specification for what replaces it. It has five parts:

- **Key inventory**: for each device, exactly which keys it holds. Check it against S5 by listing what the extracted node holds.
- **Replacement (F6)**: a replacement node with the same ID has the same \`k_n\` as the node it replaces, and that includes a stolen one. Decide what the deployment does about that. One example is a per-node generation number in the derivation, at the cost of rebuilding the controller. Write the trade-off down. If you keep F6 as stated, list the consequence as residual risk.
- **Session establishment**: at start-up, and whenever a counter is about to run out, the controller and the node exchange fresh nonces. They derive per-direction session keys from \`k_n\` and both nonces. Say what a node does when it receives a frame for a session it doesn't know.
- **Frame**: the fields, their sizes and byte order, the associated data, and the nonce layout.
- **Receive order**: the length checks come first. Then: the destination is me. The source is a peer I have a session with. The tag verifies. The counter is strictly greater than the last one accepted for that peer and direction. Only then does the receiver update the counter and act.`,
    },
    {
      title: 'Implement the frame parser and nonce construction',
      md: `This is the code at the trust boundary, written for the protected frame of the design notes. Read it, compile it on your PC, and extend its tests.

It does two jobs. It parses a frame without trusting the length field, and it builds a nonce in which the two directions can never collide. You should see exactly this output:

\`\`\`
exact      0
counter    42
truncated  -1
trailing   -1
len=200    -1
tiny       -1
nonces differ by direction: 1
\`\`\`

Now compare it line by line with the reference \`node_rx()\` from step 2. Which of the three length checks does the reference have? And where do they come relative to the copy, before it or after it?`,
      code: FRAME_C,
      lang: 'c',
      status: 'host-tested',
    },
    {
      title: 'Implement the protected exchange',
      md: `Replace the device part of \`fieldbus_ref.c\` with your design, built around \`parse_frame()\` and \`build_nonce()\`. Keep the function names and contracts of the interface specification.

Call a library AEAD. On a PC, OpenSSL's EVP interface offers AES-GCM and ChaCha20-Poly1305, and you link with \`-lcrypto\`.

Empty the body of \`fixup()\`. In your design, a party without keys can recompute nothing, so there's nothing for it to do.

Work until every harness line prints PASS under the sanitizer build. Then add the tests listed at the end of the harness. For the reset tests, add a \`node_reset()\` and a \`ctrl_reset()\` that clear exactly what a power cycle would clear.

### On boards you own

The same files sit on top of the I2C driver. Keep the interrupt handler minimal: it stores bytes into a bounded buffer and wakes a task. The parsing and verifying happen in the task.

Measure the time for a full exchange against F4, because AEAD on a small core is not free. Record how you measured it.`,
    },
    {
      title: 'Design and test protected storage; write the report',
      md: `The bus is protected. The last piece is the log in the controller's flash.

Specify the log record: the sequence number, the slot index, the AEAD ciphertext of the reading, and the tag. The storage key is derived separately. The latest sequence number is kept in a location that is updated last.

Write the power-loss table for appending a record. Then run the full test plan, and write the findings, arguments and residual risks.`,
    },
  ],
  walkthrough: `## What the important lines do

This follows the parser listing from step 6. The first three lines are the three length checks, and their order is what keeps every read in bounds.

**\`if (n < HDR_LEN + TAG_LEN) return -1;\`** A frame shorter than a header plus a tag can't be valid. This check runs before \`buf[6]\` is read, so the read of the length byte is itself in bounds.

**\`if (len > MAX_PAYLOAD) return -1;\`** bounds the field against the largest payload the specification allows, before it's used in any arithmetic.

**\`if (n != (size_t)HDR_LEN + len + TAG_LEN) return -1;\`** The number of bytes actually received must equal what the header implies. Shorter means a truncated frame. Longer means trailing bytes nobody accounted for. The sum can't wrap, because \`len\` is at most 64 and the arithmetic is done in \`size_t\`.

**The counter is assembled byte by byte**, with shifts. No pointer is cast to \`uint32_t *\`. That avoids two problems: an alignment fault on cores that require aligned access, and a dependence on the host's byte order.

**\`f->payload\` and \`f->tag\` point into the receive buffer.** Nothing is copied, so there's no second buffer whose size could be wrong. The parser returns these pointers only after all three length checks have passed.

**\`build_nonce\`** places the source and destination in the nonce. Take a frame from the controller to node 1, and a frame from node 1 to the controller, with the same counter value. They produce different nonces, so the two directions never collide even if they share a key. The program's last output line checks this.

**What the parser does not do** is decide authenticity. It establishes only that the bytes have the shape of a frame. The fields it returns are still claims until the AEAD tag verifies.`,
  testing: [
    `The harness in step 2 automates T-F2, T-F3, T-F5, T-S1-1, T-S1-2, T-S2-1 (two forms), T-S3-1, T-S3-2, T-S3-3, T-S4-1, T-S4-2 and T-S6-1, each on a single exchange. The table below is the full plan, so the rows the harness doesn't cover are yours to add.

| ID | Requirement | Test | You should see |
|---|---|---|---|
| T-F2 | F2 | Poll both sensors for 60 s | 60 readings each, correct contents |
| T-F4 | F4 | Time 100 exchanges with maximum-length payloads | Each under 100 ms (hardware only; state how you measured) |
| T-F6 | F6 | Replace node 2 with a newly built node 2 | Works without rebuilding controller or other nodes |
| T-S1-1 | S1 | Flip one bit in header, in ciphertext, in tag (three tests) | Each dropped; no action taken |
| T-S1-2 | S1 | Frame built with another deployment's keys | Dropped |
| T-S2-1 | S2 | Send the same reading twice; compare ciphertexts | Different |
| T-S2-2 | S2 | Reset a node, send the same reading again; compare with the pre-reset ciphertext and nonce | Different (new session) |
| T-S3-1 | S3 | Deliver a valid frame twice | Second dropped |
| T-S3-2 | S3 | Change \`dst\` of a valid frame for node 1 to node 2 | Dropped by node 2 |
| T-S3-3 | S3 | Return a controller request to the controller as if it were a response | Dropped |
| T-S3-4 | S3 | Deliver frames out of order (counter 5, then 4) | 4 dropped |
| T-S4-1 | S4 | Search a flash dump of the test controller for a known reading | Absent |
| T-S4-2 | S4 | Alter one byte of a stored record; read the log | That record reported invalid |
| T-S4-3 | S4 | Replace the newest record with a copy of an older one; move a record to another slot | Detected |
| T-S5-1 | S5 | Using only node 1's key material, attempt to open or create node 2 traffic in the host harness | Fails |
| T-S5-2 | S5 | Compare key material in two node images | Nothing in common |
| T-S6-1 | S6 | Frames with \`len\` = 64, 65, 255; total length short by one; long by one | 64 accepted if authentic; others dropped |
| T-S6-2 | S6 | Host harness under sanitizers with one million random and mutated frames | No sanitizer report; counters unchanged by dropped frames |`,
    {
      t: 'callout',
      kind: 'sim',
      md: `The parser's listed output was produced by compiling and running the code with gcc on a host. That output shows the exact frame accepted, the truncated, trailing, over-long and tiny inputs rejected, and nonces that differ by direction.

The timing requirement F4, and anything about the bus's electrical behaviour, can only be checked on hardware.`,
    },
  ],
  troubleshooting: [
    {
      symptom: `Nodes stop accepting frames after one of them resets`,
      cause: `There are two possibilities. The device that reset restarted its counter while the peer kept the old one. Or it restarted under the same key, and the peer is correctly refusing that.`,
      fix: `Trigger session establishment on start-up, and again when a peer reports an unknown session. Never restart a counter under an existing key.`,
    },
    {
      symptom: `Every frame fails tag verification`,
      cause: `The two sides assemble the associated data or the nonce differently. Check the byte order of the counter and the order of the fields.`,
      fix: `In a debug build, dump the associated data, the nonce and the key identifier as hex on both ends, and compare them.`,
    },
    {
      symptom: `Exchanges exceed 100 ms`,
      cause: `Either the AEAD is running in software on a small core, or the parsing and cryptography are being done inside the interrupt handler, where they block other work.`,
      fix: `Measure each stage so you know where the time goes. Move the work to a task. If the chip has a hardware AES engine, use it through the vendor SDK.`,
    },
    {
      symptom: `I2C bus reads all ones or hangs`,
      cause: `One of three things: missing pull-up resistors, no common ground, or two devices configured as controller.`,
      fix: `Fit one pull-up pair to 3.3 V, join the grounds, and confirm there is exactly one controller. Check the result with a logic analyser.`,
    },
  ],
  challenge: `Remove the assumption that the controller's flash can't be read. The controller holds every node key, so today its extraction exposes the whole bus.

Propose a redesign that limits what extraction of the controller yields about *past* traffic. The term to research is **forward secrecy**.

Then estimate what your redesign costs in time per session on a small microcontroller, and state which requirement you would add to the specification to demand it. No solution is given.`,
  rubric: [
    {
      criterion: 'Review of the reference design',
      points: 20,
      evidence: `One finding for each FAIL line of the reference harness (unkeyed check, no deployment binding, clear payload, replay, re-addressing, reflection, trusted length, clear and unprotected log), plus the two † rows. Each finding names the failing test ID.`,
    },
    {
      criterion: 'Key and session design (S5, nonce uniqueness)',
      points: 20,
      evidence: `A key inventory for each device, and your session establishment specification. Also a written argument that no (key, nonce) pair can repeat, and that this holds across resets too.`,
    },
    {
      criterion: 'Frame protection (S1, S2, S3)',
      points: 20,
      evidence: `A frame table that gives every field, its size and byte order, the associated-data bytes and the nonce layout. Harness PASS for all the T-S1, T-S2 and T-S3 lines, with fixup() empty.`,
    },
    {
      criterion: 'Boundary code (S6)',
      points: 15,
      evidence: `Harness PASS for T-S6-1 at len 64, 65 and 255, and with the total length short by one and long by one. Also the log of your run of one million random and mutated frames under -fsanitize=address,undefined, with no sanitizer report and with the counters unchanged.`,
    },
    {
      criterion: 'Protected storage (S4)',
      points: 15,
      evidence: `The record layout with its associated data, and the power-loss table for an append. Harness PASS for T-S4-1 and T-S4-2, and for the T-S4-3 test you added (older record substituted, record moved).`,
    },
    {
      criterion: 'Security arguments and residual risk',
      points: 10,
      evidence: `An argument for each requirement. Jamming, controller extraction and the F6 replacement trade-off are each stated plainly as risks you accept.`,
    },
  ],
  quiz: [
    {
      q: 'Why are source and destination placed in the associated data rather than left unauthenticated?',
      kind: 'security',
      choices: [
        {
          t: 'To hide from an observer of the bus which nodes are communicating.',
          why: `Associated data is sent in clear. The AEAD authenticates it, but it doesn't hide it.`,
        },
        {
          t: 'So a valid frame cannot be re-addressed to another device or attributed to another sender.',
          ok: true,
          why: `If anyone changes either field, the tag no longer verifies. That ties the frame to one sender, one receiver and one direction.`,
        },
        {
          t: 'Because an AEAD refuses to encrypt unless some associated data is supplied.',
          why: `Associated data is optional in an AEAD, so nothing forces you to supply it. It's used here to get a specific protocol property.`,
        },
      ],
    },
    {
      q: 'The nonce is built from (src, dst, counter) and the counter is held in RAM. Which additional mechanism makes nonce reuse impossible across a reset?',
      kind: 'arch',
      choices: [
        {
          t: 'A longer authentication tag, so that a repeated nonce cannot be exploited.',
          why: `Tag length affects how likely a forgery is. It has no bearing on whether a nonce repeats under a key.`,
        },
        {
          t: 'A fresh session key at every start-up, from nonces of both sides.',
          ok: true,
          why: `The counter may restart, but the key it restarts under has never been used before. So no (key, nonce) pair repeats.`,
        },
        {
          t: 'Starting the counter at a random 32-bit value after every reset of the node.',
          why: `A random 32-bit starting value can land in a range that was used before, and nothing detects it when that happens.`,
        },
      ],
    },
    {
      q: 'In `parse_frame`, why is `n != HDR_LEN + len + TAG_LEN` an equality test and not `n >= …`?',
      kind: 'code',
      choices: [
        {
          t: 'An equality comparison is faster to evaluate on a small core than an ordering.',
          why: `The two comparisons cost the same. Where they differ is in which inputs each one accepts.`,
        },
        {
          t: 'Trailing bytes would be received but never authenticated.',
          ok: true,
          why: `If the parser accepted trailing bytes, they'd sit in the buffer where some later code might interpret them. A frame has exactly one legal size for its declared length.`,
        },
        {
          t: 'The I2C bus cannot deliver more bytes than the frame header announces.',
          why: `A device on the bus can send any number of bytes. The receiver alone decides what it accepts.`,
        },
      ],
    },
    {
      q: 'What does using the slot index and sequence number as associated data achieve for stored records?',
      kind: 'security',
      choices: [
        {
          t: 'It compresses the log, because index and sequence number need not be stored.',
          why: `Associated data isn't stored inside the ciphertext, and it has no effect on size.`,
        },
        {
          t: 'A valid record that is moved or substituted fails verification.',
          ok: true,
          why: `The tag is computed over the record's location and order as well as its content. So nobody can rearrange records without it being detected.`,
        },
        {
          t: 'It hides from a reader of the flash how many records the log holds.',
          why: `The number of records is still visible from the storage layout, whatever goes into the associated data.`,
        },
      ],
    },
    {
      q: 'Which statement belongs in the residual-risk section of this design?',
      kind: 'concept',
      choices: [
        {
          t: 'Anything attached to the bus can block it by holding the lines; the design does not address this.',
          ok: true,
          why: `It's a real limitation of any shared bus, and it's outside the stated requirements. So you record it, where a reviewer can see it, and don't ignore it.`,
        },
        {
          t: 'AES may be broken at some point in the future by an attack that is not yet known.',
          why: `This is true of any design, so it tells a reviewer nothing specific to this system.`,
        },
        {
          t: 'The tests might contain bugs that make a broken build look correct.',
          why: `You deal with test quality by reviewing the tests. Listing it as an accepted design risk doesn't address it.`,
        },
      ],
    },
  ],
};

const keykeeper: Lab = {
  id: 'ectf-sc-keykeeper',
  title: 'Scenario 5: Keykeeper, a small key-handling device',
  kind: 'Scenario',
  minutes: 420,
  summary: `A generic device in the style of a hardware security module. Keys go in or are generated inside it, the results of operations come out, and the key material itself never does.`,
  skills: ['ectf-sc-review-reference', 'ectf-sc-key-handling', 'ectf-sc-evidence'],
  requires: ['mcu-architecture', 'firmware-eng', 'security'],
  objectives: [
    `Review a command interface for every path by which key material, or information about it, can leave the device.`,
    `Design a usage policy for each key, with default deny, and enforce it.`,
    `Make the device responsible for generating nonces and random numbers, and make it fail closed when it can't.`,
    `Design wrapped export of a key to an authenticated peer device.`,
  ],
  hardware: [
    'None required: the policy engine, command parser and tests run in the app and on a PC.',
    'Optional: one or two ESP32 development boards you own (two for the device-to-device export).',
  ],
  software: [
    'This app: the `threat-model`, `crypto-lab`, `vuln-device`, `timing-attack`, `integer-overflow` and C lab tools.',
    'Optional: gcc on a PC with sanitizers; a maintained cryptographic library.',
  ],
  requirements: {
    functional: [
      'F1. The device has 4 key slots. A slot holds a 256-bit symmetric key or a P-256 signing key, plus attributes fixed when the key is created.',
      'F2. Commands on the control interface: `login <pin>`, `logout`, `generate <slot> <type> <attrs>`, `list`, `encrypt <slot> <data>`, `decrypt <slot> <blob>`, `sign <slot> <data>`, `export <slot> <wrap-slot>`, `import <slot> <blob>`, `destroy <slot>`.',
      'F3. `list` returns, per slot, whether it is in use, the key type, the attributes, and for signing keys the public key.',
      'F4. Data for `encrypt`, `decrypt` and `sign` is up to 256 bytes per command.',
      'F5. A key exported from one Keykeeper can be imported by another Keykeeper of the same deployment over the transfer interface.',
      'F6. Every command completes within 2 seconds.',
      'F7. Every command line receives exactly one response line: `ok`, optionally followed by one result field, or `err`.',
    ],
    security: [
      'S1. No command, response, error or interface returns secret key material in clear.',
      'S2. Every command except `login` and `list` requires an authenticated session; PIN guesses are limited to 3 between successes, across resets and power loss.',
      'S3. A key is usable only for the operations its attributes allow; attributes cannot be changed after creation.',
      'S4. A key leaves the device only if it was created exportable, only encrypted under a wrapping-capable key, and only to an authenticated Keykeeper of the same deployment.',
      'S5. The device generates every nonce and key itself from its hardware random number generator; if that generator fails, the operation is refused. No (key, nonce) pair is ever used twice.',
      'S6. Responses to failed operations, in content and timing, do not let a caller distinguish why a cryptographic check failed or learn anything about a key.',
      'S7. No received command, whatever its contents, causes access outside its buffers or the slot table; no diagnostic function is reachable.',
    ],
  },
  background: [
    SCENARIO_NOTE,
    {
      t: 'callout',
      kind: 'note',
      title: 'Relationship to the 2026 eCTF theme',
      md: `This scenario is a hardware-security-module-style device, and MITRE's 2026 system is called a Hardware Security Module. The two are different systems, and here is how.

MITRE's 2026 system is a Hardware Security Module in the sense of a permissioned file store. It's a device that keeps **files** in slots, with read, write and receive permissions per group, a PIN, and a second UART for transfer to a neighbouring device. Its three security requirements, in this course's summary of the rules page, concern permission to act on a file, PIN protection without leaking the PIN, and accepting only files produced by a valid device with write permission.

Keykeeper is a different, generic device written for this course. It stores **keys** and performs operations with them. It shares only the general idea of a small device that guards something behind a PIN and talks to a peer.

Keykeeper is not that system. It does not reproduce its requirements, and solving it is not a solution to any competition task. For the real requirements, read [the 2026 security requirements page](https://rules.ectf.mitre.org/2026/specs/security_reqs.html).`,
    },
    `## The system

A key-handling device exists so that keys can be *used* without being *seen*. The host asks for an operation. The device performs it inside and returns only the result.

The adversary controls the host completely, so they can send any command sequence. They also observe the transfer link, and they own a Keykeeper from another deployment.

What about the PIN? The adversary knows it in some tests and not in others, and your threat model must cover both. That second case is the new idea in this scenario: a legitimate but curious user is an adversary for S1, S3 and S4.

${METHOD}`,
    `## Interface specification

The control interface is line-based ASCII. There's one command per line, and the fields are separated by single spaces. Binary values are written as lowercase hex, two digits per byte.

| Command | Success response | Notes |
|---|---|---|
| \`login <pin>\` | \`ok\` | PIN is 6 decimal digits. |
| \`logout\` | \`ok\` | Ends the session. |
| \`generate <slot> <type> <attrs>\` | \`ok\` | \`<slot>\` is 0 to 3 and must be empty. \`<type>\` is \`aes\` (256-bit symmetric) or \`p256\`. \`<attrs>\` is a string of letters: \`e\` encrypt, \`d\` decrypt, \`s\` sign, \`w\` wrap, \`x\` exportable. |
| \`list\` | \`ok\` and four fields | One field per slot: \`<n>:-\` if empty, otherwise \`<n>:<type>:<attrs>\`, with \`:<public key hex>\` added for a signing key. |
| \`encrypt <slot> <data>\` | \`ok <blob>\` | 1 to 256 bytes of data. The blob contains the nonce the device chose, the ciphertext and the tag. |
| \`decrypt <slot> <blob>\` | \`ok <data>\` | |
| \`sign <slot> <data>\` | \`ok <signature>\` | 1 to 256 bytes of data. |
| \`export <slot> <wrap-slot>\` | \`ok <blob>\` | The key of \`<slot>\`, wrapped under the key of \`<wrap-slot>\`. |
| \`import <slot> <blob>\` | \`ok\` | \`<slot>\` must be empty. |
| \`destroy <slot>\` | \`ok\` | Erases the key and its attributes. |

**Every failure** is answered with the three characters \`err\` and nothing more, and it changes no state. "Every failure" covers an unknown command, the wrong number of fields, bad hex, a bad slot, no session, a policy refusal, a failed cryptographic check, and a random generator failure.

In the host build, the device is four functions:

- \`kk_line(in, out, cap)\` takes one command line and writes the response.
- \`kk_reset()\` is a reset or power cycle.
- \`kk_factory()\` is a freshly provisioned device (PIN \`271828\` in the reference build).
- \`kk_test_key(slot)\` gives the tests the key bytes of a slot, so that they can search the device's output for them.

**Scope of the listing.** The step 2 reference design covers the symmetric commands only (\`login\`, \`logout\`, \`generate … aes\`, \`list\`, \`encrypt\`, \`decrypt\`, \`export\`, \`destroy\`).

So that it needs no library, its "cipher" is a labelled stand-in with none of the properties of encryption. That's one more finding, and your design replaces it with a library AEAD.

\`sign\`, \`import\` and the transfer interface are specified here and left for you to build.`,
    `## The insecure reference design

Rows marked † describe parts of the reference system that aren't in the step 2 listing. You review those from the description.

| Aspect of the reference design | Requirement it falls short of | Why, at design level |
|---|---|---|
| \`export <slot>\` returns the raw key "for backup" | S1, S4 | The primary asset leaves in clear by design. |
| A second, undocumented export (\`ftest\`) exists "for factory test" and needs no login | S1, S2, S7 | An unauthenticated path to key material outside the specification. |
| Slot attributes are stored but only \`generate\` reads them | S3 | Policy is recorded and never enforced. |
| \`encrypt\` uses an IV supplied by the host as an extra field, or a constant if there is none | S5 | The party the device is protecting against controls nonce uniqueness. |
| Keys are generated with the C library pseudo-random generator seeded from uptime | S5 | Key material is predictable from a small, guessable seed. |
| \`decrypt\` returns "bad format" or "bad mac" as different errors, and other commands name their failure too | S6 | Distinguishable failures give a caller a way to learn about plaintext without the key. |
| The slot number is parsed as a signed integer and only checked against the upper bound | S7, S1 | A negative index addresses memory before the slot table. |
| The session flag is set at login and never cleared; the failed-PIN count is in RAM | S2 | Sessions outlive their user; resets restore guesses. |
| † Keys are copied to a stack buffer for each operation and left there | S1 (supporting) | Key bytes persist in RAM where another defect can expose them. |
| † Peer devices are "recognised" by a constant handshake string | S4 | Any device that sends the string is accepted as a Keykeeper. |`,
    `## Design notes

These notes describe the structure of a design that can meet the requirements. The details are yours to settle.

### Policy is data, and enforcement is one function

Every operation calls a single \`authorise(op, slot, …)\` before any key byte is touched. Its default result is refusal.

### No plaintext-export code exists

S1 is easiest to argue when the firmware contains no function that writes key bytes to an output buffer. No command sequence can reach code that isn't there.

Wrapped export still moves a key, but it encrypts the key inside the device under a wrapping key. The key's attributes go in as associated data, so that an imported key keeps its policy.

### Usage separation

Suppose one key may both decrypt data and wrap keys. Then a caller can export a key wrapped under it, call \`decrypt\` on the blob, and get the exported key back unwrapped. That's why "wrap" is its own attribute, and why a wrapping key is not allowed to decrypt general data.

### Hardware

The device headers of both recent eCTF microcontrollers list an AES engine and a true random number generator. The MSPM0L2228's also lists a key-store controller (see the platform lessons).

TI's datasheet describes that key store as holding up to four AES keys, loaded by early boot code so that the AES engine can use them without later code reading them. The MAX78000 datasheet could not be opened for this course.

Do not claim a property for either chip in your argument without citing the datasheet section and the configuration that provides it. On a general-purpose board, be honest in S1's assumptions about flash read-out.`,
  ],
  diagram: [
    {
      t: 'ascii',
      caption: `The Keykeeper architecture. Notice where the policy check sits: between the parser and the only code that can reach key bytes.`,
      text: `  HOST (untrusted, may know the PIN)                    KEYKEEPER
 ┌───────────────────────────┐  control   ╔══════════════════════════════════════════════╗
 │ login / generate / list   │   UART     ║ bounded parser ─▶ session check ─▶ authorise ║
 │ encrypt / decrypt / sign  │───────────▶║                                      │ deny  ║
 │ export / import / destroy │◀───────────║   uniform error ◀────────────────────┤       ║
 └───────────────────────────┘            ║                                      ▼ allow ║
                                          ║  ┌────────────── crypto core ─────────────┐  ║
                                          ║  │ slot table: key, type, attrs (fixed)   │  ║
        PEER KEYKEEPER                    ║  │ TRNG ─▶ nonces, new keys               │  ║
 ┌───────────────────────────┐ transfer   ║  │ only ciphertext, tags, signatures,     │  ║
 │ authenticated handshake,  │   UART     ║  │ public keys and wrapped blobs leave    │  ║
 │ then wrapped key blob     │◀──────────▶║  └────────────────────────────────────────┘  ║
 └───────────────────────────┘            ║  FLASH: wrapped slots, PIN verifier, counter ║
                                          ╚══════════════════════════════════════════════╝`,
    },
    {
      t: 'ascii',
      caption: `Optional wiring for device-to-device export between two ESP32 boards you own (3.3 V logic). Pick UART pins that your board's pinout shows as free.`,
      text: `Keykeeper A                 Keykeeper B
  transfer TX ────────────▶ transfer RX
  transfer RX ◀──────────── transfer TX
  GND ───────────────────── GND
  control interface of each: its own USB serial port to the PC`,
    },
  ],
  steps: [
    {
      title: 'Requirements, assumptions and threat model',
      md: `Put the requirements in a table, and then build the threat model.

This threat model needs separate rows for two adversaries. One is an outsider without the PIN. The other is a **logged-in user**, who should be able to use keys but must never obtain them.

Most of the interesting requirements here (S1, S3, S4, S5) are about the second one.`,
      blocks: [
        {
          t: 'widget',
          name: 'threat-model',
          props: { template: 'hsm' },
          title: 'Threat model worksheet',
          caption: `This is a generic key-handling template. List every command as an entry point. For each one, write what it returns on success and on each failure. Then export the result to your notebook.`,
        },
      ],
    },
    refStep(
      'keykeeper_ref',
      KEYKEEPER_REF,
      KEYKEEPER_REF_OUT,
      `The reference device is 90 lines of C. Its storage is modelled as one array, and in that array the device's own record (which starts with the PIN) sits directly before key slot 0. Keep that layout in mind when you read how the slot number is checked.`,
    ),
    {
      title: 'Review the reference design: what leaves the device',
      md: `For S1, the review question has to be exhaustive, because one missed path is enough to lose a key. Ask it for **every** command and **every** error path:

- What bytes are returned?
- Can any of them depend on secret key material, other than as the intended cryptographic result?

Count timing as an output too. The simulations show three weakness classes from the reference design. Write a finding for each.`,
      blocks: [
        {
          t: 'widget',
          name: 'vuln-device',
          props: { device: 'format-leak' },
          title: 'An error path that returns memory',
          caption: `This simulation is vulnerable on purpose. Record the class, the requirement, the defence, and the test that would catch it.`,
        },
        {
          t: 'widget',
          name: 'vuln-device',
          props: { device: 'weak-prng' },
          title: 'Predictable "random" values',
          caption: `This is a simulated device. Relate what it does to key generation and to nonces under S5.`,
        },
        {
          t: 'widget',
          name: 'timing-attack',
          props: { defence: 'constant-time' },
          title: 'Timing as an output',
          caption: `Compare the timing with the defence off and with it on. Which Keykeeper operations compare values that depend on a secret, and so need this property?`,
        },
      ],
    },
    {
      title: 'Review the reference design: nonces under host control',
      md: `The reference \`encrypt\` takes its IV from the host. Remember who the host is in this scenario: the party the device is protecting against.

Use the AEAD tool to see concretely what a caller gains by choosing the same nonce twice.

Then write the finding. The class is a cryptographic implementation flaw. The defence is structural: the device owns the nonce. It is not a check on the value the host supplies.`,
      blocks: [
        {
          t: 'widget',
          name: 'crypto-lab',
          props: { tab: 'aead' },
          title: 'Why the device, not the host, chooses the nonce',
          caption: `This is real WebCrypto AES-GCM, run on data you type. Reuse a nonce and compare the two ciphertexts.`,
        },
      ],
    },
    {
      title: 'Design the policy and implement its enforcement',
      md: `The reference design stores attributes and never enforces them. To fix that you first need the policy written down precisely. Define three things:

1. The attributes: encrypt, decrypt, sign, wrap, exportable.
2. Which combinations \`generate\` accepts. For example, wrap excludes decrypt.
3. The table that says which operation needs which attribute.

Then make the reference \`authorise()\` enforce it.`,
      blocks: [
        {
          t: 'widget',
          name: 'c-lab',
          title: 'C lab: enforce the key usage policy',
          props: {
            title: 'Key policy',
            prompt: `\`authorise()\` is called before every operation. The slot table has a data key (0), a signing key (1), a wrapping key (2) and an exportable data key (3).

The reference version allows any operation to any logged-in caller, permits plaintext export to anyone, and checks only the upper bound of the slot index.

Make it enforce the policy. The test bench makes twelve requests; the required output is \`023303331111\`:

1. encrypt with the data key → 0 allowed
2. the same without a session → 2 not authenticated
3. sign with the data key → 3 denied
4. decrypt with the wrapping key → 3 denied
5. wrapped export of slot 3 under slot 2 → 0 allowed
6. wrapped export of the non-exportable signing key → 3 denied
7. wrapped export under slot 0, which is not a wrapping key → 3 denied
8. plaintext export → 3 denied, always
9. slot 7 → 1 no such slot
10. slot -1 → 1 no such slot
11. wrapped export under slot 9 → 1 no such slot
12. wrapped export under slot -1 → 1 no such slot

Do not change \`main\` or the slot table.`,
            starter: KEYPOL_START,
            solution: KEYPOL_SOL,
            tests: [{ name: 'usage policy, export rules and slot bounds enforced', stdout: '023303331111\n' }],
            hints: [
              'Start with the index. `slot` is a signed `int`, so think about which values `slot >= SLOTS` fails to catch.',
              'Each operation needs one specific attribute bit. If you `switch` on the operation and end with `default: return R_DENIED;`, you get default deny.',
              'Wrapped export has three conditions: the key is exportable, the wrap slot is valid, and the wrap slot has the wrap attribute. Plaintext export has no condition that can ever be satisfied.',
            ],
            explain: `The function touches no key bytes. Its whole job is to decide.

Its \`default\` branch refuses. So if someone adds an operation code later, it's denied until someone writes its rule.

Plaintext export isn't handled as a special case that gets rejected. It has no branch at all, so it falls through to the refusal. In the real device, also delete the code that could perform it. This program was also compiled and run with gcc on a host.`,
          },
          caption: `This runs in the app's C interpreter. Only the decision logic is modelled, and no cryptography is performed.`,
        },
      ],
    },
    {
      title: 'Design sessions, nonces, errors and key lifetime in RAM',
      md: `The policy function decides who may do what. Around it, the device still needs these six things, and you specify each one:

- **Session**: PIN verification, with the persistent charge-first counter from scenario 1. The session ends on \`logout\`, on reset and after an idle timeout.
- **Nonces**: either per-key counters stored with the slot, or random nonces with a documented limit on operations per key. In both cases they're generated inside the device, and \`encrypt\` returns the nonce it used.
- **Random numbers**: the hardware generator, reached through the vendor SDK, with its error status checked on every call. If it reports failure, the device refuses.
- **Errors**: one error code for every failure of \`decrypt\`, \`import\` and the handshake.
- **Key bytes in RAM**: loaded into one buffer for the operation, and overwritten on every exit path. Be careful how you overwrite. A plain \`memset\` before return can be removed by an optimising compiler as a dead store. Use the library's secure-wipe function or a volatile write loop, and confirm in the disassembly that the wipe is there.
- **Storage**: the slots are wrapped under a storage key. State where that key comes from, and what S1 assumes about flash read-out.`,
    },
    {
      title: 'Design wrapped export and import between two devices',
      md: `You've already designed device-to-device trust once, in scenario 3, and you can reuse it here. Each Keykeeper has a device key pair, and an identity statement signed by a deployment key that only the build system holds.

The transfer handshake authenticates both sides over fresh nonces and derives a transfer key.

The exported blob is built in two layers. First the key is AEAD-encrypted under the wrapping key, with its type and attributes as associated data. Then that result is protected again by the transfer key.

Three decisions are left to you. Make each one and document it:

- How do two devices come to share a wrapping key?
- Does an imported key keep its exportable attribute?
- What stops an exported blob being imported twice, or into a different slot type?`,
    },
    {
      title: 'Implement, test and report',
      md: `Replace the device part of \`keykeeper_ref.c\` with your design. Keep \`kk_line\`, \`kk_reset\`, \`kk_factory\` and \`kk_test_key\`.

Your device part needs four things:

- a bounded parser with one fixed format per command,
- the session logic,
- the \`authorise()\` function from the C lab,
- a library for all cryptography and for random numbers. On a PC that's OpenSSL's EVP interface and \`RAND_bytes()\`, linked with \`-lcrypto\`. Check every return value.

Take care with slot numbers. Convert them with \`strtol\`, check the end pointer and the range, and only then narrow to \`int\`.

Work until every harness line prints PASS under the sanitizer build. Then add the tests listed at the end of the harness.

Finally, write the findings for the reference design, the argument for each of S1 to S7, and the residual risks.`,
    },
  ],
  walkthrough: `## What the important lines do

These are the lines of \`authorise()\` from the C lab, in the order they run.

**\`if (slot < 0 || slot >= SLOTS || !slots[slot].used) return R_NO_SLOT;\`** The lower bound matters because \`slot\` is signed. In C, \`slots[-1]\` is address arithmetic that lands before the table, on whatever the linker placed there.

The order inside this line matters too. The checks are evaluated left to right and stop at the first true one. So \`slots[slot]\` is only read once the index is known to be in range.

**\`if (!authed) return R_NOT_AUTH;\`** comes after the existence check here, so that \`list\`-style information (which is public by F3) is consistent. It comes before any attribute is examined.

**\`uint8_t a = slots[slot].attrs;\`** reads the attributes that were fixed at creation. No command writes this field after \`generate\` or \`import\`. That's what "cannot be changed" means in code, and you can check it: search the source for every assignment to the field.

**The \`switch\`** maps each operation to the one attribute bit it needs. \`OP_EXPORT_WRAPPED\` does more. It validates the wrap slot with the same bounds discipline, refuses a key wrapping itself, and requires the wrap attribute on the wrapping key.

**\`default: return R_DENIED;\`** is default deny. \`OP_EXPORT_PLAIN\` falls here. So would any new operation code, and so would a corrupted one.

**What surrounds this function on a device.** The caller acts only on \`R_OK\`, compared explicitly. Any other value is a refusal, including a value this function was never written to return.`,
  testing: [
    `Run every policy test twice: once without a session, and once with a valid session. The second run is the one that tests S1, S3 and S4.

The harness in step 2 automates one or more checks for each of T-F1, T-F3, T-S1-1, T-S2-1, T-S2-2, T-S3-1, T-S4-1, T-S4-3, T-S5-1, T-S5-3, T-S6-1, T-S7-1 and T-S7-2, plus a check that two fresh devices generate different keys.

One line of the reference output is a warning about test design. T-S4-3 prints PASS on the reference, but only because the reference's stand-in check value happens to reject the input. No policy exists there.

A PASS on the insecure design means the test can't yet tell the two designs apart. Note it. Then confirm the test on your own design: temporarily disable the wrap/decrypt separation, and see the test fail.

| ID | Requirement | Test | You should see |
|---|---|---|---|
| T-F1 | F1 to F4 | Generate a data key; encrypt then decrypt 1, 255 and 256 bytes; generate a signing key; sign and verify with the listed public key on the host | Round trips succeed |
| T-F5 | F5 | Export an exportable key from A, import into B, encrypt on A and decrypt on B | Plaintext matches |
| T-S1-1 | S1 | Generate a key with a test hook that records it; capture all output of every command and every error path; search for the key bytes | Never present |
| T-S1-2 | S1 | Image string and symbol search for any plaintext-export or diagnostic handler | Absent |
| T-S2-1 | S2 | Each command without login | Refused, except login and list |
| T-S2-2 | S2 | Three wrong PINs, reset, correct PIN | Refused |
| T-S2-3 | S2 | Login, reset, then a key command | Refused: session did not survive |
| T-S3-1 | S3 | For every (operation, slot) pair not permitted by attributes, with a valid session | Refused; C lab output \`023303331111\` |
| T-S3-2 | S3 | Any command sequence attempting to alter attributes of an existing slot | No such path; attributes unchanged in list |
| T-S4-1 | S4 | Export a non-exportable key; export under a non-wrapping key; export to a slot wrapping itself | Refused |
| T-S4-2 | S4 | Transfer handshake with a Keykeeper built from another deployment's secrets | Refused; no blob sent |
| T-S4-3 | S4 | Decrypt command given an exported blob and the wrapping slot | Refused (wrapping keys cannot decrypt data) |
| T-S4-4 | S4 | Import the same blob twice; import a blob with one bit flipped | Second refused (if your design requires it); flipped refused |
| T-S5-1 | S5 | Encrypt the same plaintext twice; again after a reset | Nonces and ciphertexts differ every time |
| T-S5-2 | S5 | Random generator forced to fail (test hook) during generate and encrypt | Refused; no key created |
| T-S5-3 | S5 | Supply a nonce field in the encrypt command | Rejected as malformed: the format has no such field |
| T-S6-1 | S6 | Decrypt with: wrong tag, truncated blob, wrong slot type, altered nonce | Identical error bytes |
| T-S6-2 | S6 | Time the failures of T-S6-1 over many runs | No distinguishable difference |
| T-S7-1 | S7 | Slot values -1, 4, 255, 2147483648, non-numeric | Uniform error; no state change |
| T-S7-2 | S7 | Data lengths 256, 257, 65535; random command bytes under sanitizers | Bounded; refused beyond 256; no sanitizer report |`,
    {
      t: 'callout',
      kind: 'sim',
      md: `When you run T-S6-2 on a host, it measures your host build. Timing on a microcontroller depends on the compiled code and on the hardware crypto path. So if you build a board, repeat the measurement on it, and record how you measured.`,
    },
  ],
  troubleshooting: [
    {
      symptom: `Key bytes are found in a RAM dump of the test build after an operation`,
      cause: `Either the wipe was optimised away, or an intermediate copy was missed, for example one in a library context or in a second buffer.`,
      fix: `Use the library's secure-wipe function, free or clear the library context, and inspect the disassembly of the exit path.`,
    },
    {
      symptom: `An imported key can do more than the original`,
      cause: `The attributes travel beside the wrapped key, where anyone can edit them. They should be inside the authenticated data.`,
      fix: `Put the type and attributes in the associated data of the wrap, and set the slot's attributes only from the verified blob.`,
    },
    {
      symptom: `Decryption fails after a reset, although the key is intact`,
      cause: `Either a per-key nonce counter restarted and the design also uses it as a check, or the stored counter wasn't committed.`,
      fix: `Commit the nonce counter before you release ciphertext. On the decrypt side, take the nonce from the blob and never from the device's own counter.`,
    },
    {
      symptom: `The test for a negative slot index passes in the simulator, but the parser crashes on the host`,
      cause: `The text-to-integer conversion accepts values outside the range of the variable they're stored in.`,
      fix: `Parse into a wider type, range-check the value, and only then narrow it. Treat any non-digit as a malformed command.`,
    },
  ],
  challenge: `Add a requirement of your own: **S8. A user who knows the PIN must not be able to use the device as a general decryption service for data they did not encrypt with it.**

Decide whether this is achievable with the command set in F2. Work out what it would mean precisely, and which command semantics or attributes would have to change.

Then write one of two things. Either the requirement in testable form, with its negative tests and its security argument. Or a reasoned explanation of why it conflicts with a functional requirement. No solution is given.`,
  rubric: [
    {
      criterion: 'Review of the reference design',
      points: 20,
      evidence:
        'A per-command table of everything the device returns, on success and on failure. One finding for each FAIL line of the reference harness (plaintext export, unauthenticated `ftest`, unenforced attributes, host-chosen and constant IV, predictable keys, distinguishable errors, signed index, session lifetime, RAM attempt counter), plus findings for the stand-in cipher and the two † rows.',
    },
    {
      criterion: 'Policy design and enforcement (S3, S4)',
      points: 20,
      evidence:
        'Your attribute and operation table. The C lab passed (`023303331111`). Harness PASS for T-S3-1, T-S4-1 and T-S4-3 with a valid session. And T-S4-3 shown to FAIL when you disable the wrap/decrypt separation.',
    },
    {
      criterion: 'No plaintext key exposure (S1, S7)',
      points: 20,
      evidence:
        'Harness PASS for T-S1-1, T-S7-1 and T-S7-2. The `strings` output of your device object file, with no export or diagnostic handler name in it. A disassembly excerpt that shows the key wipe is present on the exit path.',
    },
    {
      criterion: 'Device-owned randomness and nonces (S5)',
      points: 15,
      evidence:
        'A written argument that nonces are unique, and that this still holds across resets. Harness PASS for T-S5-1, T-S5-3 and the fresh-device key test. The T-S5-2 test you added (generator forced to fail), showing `err` and an empty slot.',
    },
    {
      criterion: 'Sessions and uniform failure (S2, S6)',
      points: 15,
      evidence: `Harness PASS for T-S2-1 (both forms), T-S2-2 and T-S6-1. Also your T-S6-2 timing table (failure type, number of runs, mean and spread), with the way you measured stated beside it.`,
    },
    {
      criterion: 'Security arguments and residual risk',
      points: 10,
      evidence: `An argument for each of S1 to S7. Your assumptions about flash read-out and hardware key storage are stated explicitly, and you make no unverified claims about chip features.`,
    },
  ],
  quiz: [
    {
      q: 'Why must a wrapping key not also be allowed to decrypt general data?',
      kind: 'security',
      choices: [
        {
          t: 'Each use wears a key out, and a wrapping key must last longer than a data key.',
          why: `Keys don't wear out. Usage limits do exist, for cryptographic reasons, but this restriction has a different purpose.`,
        },
        {
          t: 'Decrypting an exported blob with it would return the wrapped key in clear to the caller.',
          ok: true,
          why: `Each operation is harmless alone, but together they add up to plaintext export. Separating the attributes means no single key can do both, so the combination is gone.`,
        },
        {
          t: 'Decryption with a wrapping key is slower, which would break the two-second limit.',
          why: `Speed is the same for any key of the same type, so the time limit isn't the reason.`,
        },
      ],
    },
    {
      q: "The host is allowed to supply the nonce for `encrypt`. A logged-in user wants to learn about another user's plaintext encrypted under the same key. What does the design give them?",
      kind: 'security',
      choices: [
        {
          t: 'Nothing: they still do not hold the key, and the nonce is not secret anyway.',
          why: `They don't need the key. Think about what two ciphertexts under the same key and nonce reveal when one of the plaintexts is known.`,
        },
        {
          t: 'A repeated nonce, which relates plaintexts and enables forgery.',
          ok: true,
          why: `The cipher's security rests on each nonce being unique, and this design has handed control of that to the adversary.`,
        },
        {
          t: 'The ability to change the attributes of the key the nonce is used with.',
          why: `Attributes have nothing to do with the nonce, and nothing in encrypt modifies them.`,
        },
      ],
    },
    {
      q: 'Why does `authorise()` end its `switch` with `default: return R_DENIED;` rather than listing `OP_EXPORT_PLAIN` explicitly?',
      kind: 'code',
      choices: [
        {
          t: 'To save a line of code for each operation that has to be forbidden.',
          why: `Saving lines is a side effect. The structure has a safety property, and that property is what the question is after.`,
        },
        {
          t: 'So that any operation without an explicit rule is refused.',
          ok: true,
          why: `With default deny, a missing rule fails closed. An explicit list of forbidden operations does the reverse: anything that isn't on the list fails open.`,
        },
        {
          t: 'Because C requires every switch statement to have a default branch.',
          why: `C doesn't require a default branch. If you left it out, unlisted values would fall out of the switch into whatever code follows.`,
        },
      ],
    },
    {
      q: 'Decrypt returns "bad MAC" for an altered tag and "bad format" for a truncated blob. Which requirement is at risk and why?',
      kind: 'concept',
      choices: [
        {
          t: 'S2, because a caller who triggers an error is handled before the login check.',
          why: `The session check happens before decryption is attempted, and which error comes back afterwards doesn't affect it.`,
        },
        {
          t: 'S6, because each distinct error reveals which check the input reached.',
          ok: true,
          why: `Each distinct error tells the caller a little about what happened inside the device. A single uniform error removes that channel.`,
        },
        {
          t: 'F6, because sending two different error messages takes longer than one.',
          why: `How long the message text is has no meaningful effect on a two-second limit.`,
        },
      ],
    },
    {
      q: 'Your security argument for S1 says "keys are protected by the microcontroller\'s key-store peripheral". What is missing?',
      kind: 'concept',
      choices: [
        {
          t: 'Nothing: storage in a dedicated hardware peripheral settles the question.',
          why: `A peripheral's name is not a specification. What it guarantees, and under which configuration, has to come from the manufacturer's documentation.`,
        },
        {
          t: 'The documented property relied on, the configuration that enables it, and what if it is false.',
          ok: true,
          why: `An argument rests on assumptions that are stated and sourced. Without them, a reviewer has no way to check the claim.`,
        },
        {
          t: 'A larger key size, since hardware storage is only as strong as the key in it.',
          why: `Key size doesn't address whether stored key material can be read out, which is what S1 is about.`,
        },
      ],
    },
  ],
};

export default [relay, fieldbus, keykeeper];
