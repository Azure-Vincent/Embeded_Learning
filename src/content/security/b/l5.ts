import { C, code, widget, SCOPE } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const UPDATE_CHECK = C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define IMG_MAGIC  0x424E4348u      /* identifies this product's image format */
#define SLOT_SIZE  0x38000u         /* size of the application slot in flash  */

typedef struct {
    uint32_t magic;
    uint32_t version;               /* security version, covered by the signature */
    uint32_t length;                /* bytes of code that follow the header        */
} img_hdr_t;

typedef enum { UPD_OK, UPD_BAD_FORMAT, UPD_BAD_SIGNATURE, UPD_ROLLBACK } upd_result_t;

/* Platform: verify the signature over header + body with the public key whose
 * hash is anchored in ROM or fuses. Returns true only for a valid signature. */
bool sig_verify(const img_hdr_t *hdr, const uint8_t *body, const uint8_t *sig);

upd_result_t update_check(const img_hdr_t *hdr, const uint8_t *body, const uint8_t *sig,
                          uint32_t min_version)
{
    if (hdr == NULL || body == NULL || sig == NULL) {
        return UPD_BAD_FORMAT;
    }
    if (hdr->magic != IMG_MAGIC || hdr->length == 0u || hdr->length > SLOT_SIZE) {
        return UPD_BAD_FORMAT;          /* cheap structural checks before any hashing */
    }
    if (!sig_verify(hdr, body, sig)) {
        return UPD_BAD_SIGNATURE;       /* nothing in the header is trusted before this */
    }
    if (hdr->version < min_version) {
        return UPD_ROLLBACK;            /* genuine, but older than this unit may run */
    }
    return UPD_OK;
}
`;

const BOOT_FIXED = C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define IMG_MAGIC  0x424E4348u
#define SLOT_SIZE  0x38000u         /* header + body + signature must fit in here */
#define SIG_LEN    64u

typedef struct {
    uint32_t magic;
    uint32_t version;               /* covered by the signature */
    uint32_t length;                /* body bytes that follow the header */
} img_hdr_t;

bool sig_verify(const img_hdr_t *hdr, const uint8_t *body, const uint8_t *sig);  /* header + body */
uint32_t min_version_read(void);    /* from fuses or protected flash */
void jump_to(const uint8_t *entry);
void recovery_mode(void);           /* accepts only images that pass these same checks; never returns */

void boot(const img_hdr_t *hdr)     /* hdr points at the start of the application slot */
{
    const uint8_t *body = (const uint8_t *)hdr + sizeof *hdr;

    if (hdr->magic == IMG_MAGIC
        && hdr->length != 0u
        && hdr->length <= SLOT_SIZE - sizeof *hdr - SIG_LEN) {      /* bounded before it is used */
        const uint8_t *sig = body + hdr->length;                    /* now known to be inside the slot */

        if (sig_verify(hdr, body, sig)                              /* at every boot; no cached verdict */
            && hdr->version >= min_version_read()) {                /* signed version against the protected minimum */
            jump_to(body);
        }
    }
    recovery_mode();                /* every other path, including a jump_to() that came back */
}
`;

export default {
  id: 'sec-b-boot-update-debug',
  title: 'Insecure bootloaders, update paths and exposed debug interfaces',
  minutes: 55,
  summary:
    'Every product has routes that carry code in and routes that can carry data out. We look at what goes wrong when one is left open, and how you close and test each of them.',
  skills: ['sec-b-update-review', 'sec-b-debug-lockdown'],
  blocks: [
    `## What the weaknesses are: paths left open

Part A of this section explains how secure boot, signed updates, debug-port locking and flash encryption work. In this lesson we look at the specific ways those mechanisms get left incomplete, and at how you find the gaps in your own design.

You might expect that a product with signed updates has a safe update path. It doesn't follow. A mechanism can be present and still leave its path open.

Here's an example. An irrigation controller verifies an ECDSA signature on every update. Version 1.0.3 had a defect: it exposed a diagnostic command that prints the key store. Version 1.4.2 removed that command. Now suppose the updater has no version check. A unit running 1.4.2 still accepts the 1.0.3 image, because that image carries a genuine signature. So the defect can be brought back, and nobody had to break the signature scheme to do it.

That's one path and one gap. Every product has several paths that carry code in, and several that can carry memory out. Each one is a weakness when it's left unauthenticated:

| Path | Weakness when open | CWE |
|---|---|---|
| Boot: ROM → bootloader → application | a stage runs the next without verifying it | CWE-1326, CWE-494 |
| Update: UART, USB, radio, SD card | any image is installed | CWE-494 |
| Update, signed | an **old** signed image is installed ([[Rollback]]) | CWE-1328 |
| [[Serial bootloader]] in ROM | reads or rewrites flash on request | CWE-1191 |
| SWD/JTAG debug port | halts the core, reads and writes all memory | CWE-1191 |
| UART console, test pads | shell or diagnostic commands | CWE-489 |
| The flash chip itself | contents read directly | CWE-312 |

## How these gaps come about

None of these gaps needs a careless team. Each one has an ordinary cause, so let's take them in turn.

**Unverified stages.** At reset the core starts from a fixed address. Recall the boot sequence from the architecture section: on a Cortex-M the first two words of the vector table give the initial stack pointer and the reset handler. A bootloader that finds an application loads those two words from the application's table and jumps.

Notice what that bootloader never asked: who put this application here? Unless it first checks a signature over the application, using a key it trusts, it will jump into anything that occupies the slot. Each stage vouching for the next is called the *chain of trust*, and the chain is only as long as its first unverified link.

**Verification that covers the wrong bytes.** Here the check exists but looks at the wrong thing. There are three common forms:

- The signature is checked over the body, but the header (length, load address, version) isn't signed.
- The image is verified in a staging area, and then a different copy is executed.
- The image is verified once at install time and never again at boot.

**Rollback.** A signature says "the vendor built this". It doesn't say "this is the current version". So every image the vendor ever signed stays valid forever, unless the device keeps a minimum acceptable version in storage that an update can't lower.

**Development keys and test signatures.** During development, an engineering build accepts images signed with a test key, and that test key is in the source repository. The weakness appears when the acceptance of that key ships in the product.

**Interfaces that were needed yesterday.** The debug port was essential during bring-up. The ROM serial bootloader is how the production line programs the part. The UART console is how field failures are diagnosed. Each of these is enabled by default on a blank chip, and each stays enabled unless closing it is an explicit, verified step in manufacturing.

The debug port is the most serious of the three. On Arm cores the debug access port can halt the processor and read any address the processor can. So an open SWD port makes every software check in this course irrelevant.

**Firmware is readable.** Think about where a firmware image ends up. It's distributed as an update file. It's stored in external SPI flash that any programmer can read. And it's readable through any debug port left open.

So you have to assume an adversary knows anything compiled into the image: strings, keys, PINs, URLs, and the code of every check. This is the reason for the rule from lesson 3: a secret that is the same in every image is not a secret.

## How it appears on actual hardware

Let's see what these settings look like on three chips you may meet.

- **ESP32 family.** With Secure Boot V2, the ROM verifies the second-stage bootloader, which in turn verifies the application. Flash encryption protects the contents of the external flash. Both are off until you enable them by programming eFuses (ESP-IDF security documentation; part A covers the procedure).
- **MSPM0L2228** (2026 eCTF MCU). The NONMAIN boot configuration exposed in TI's SDK includes debug access (enabled, enabled with password, or disabled), SWD port enable, bootstrap-loader options, and mass-erase and factory-reset policy. These are configuration words programmed with the image. TI's technical reference manual (SLAU847F, sections 1.4.2 and 1.4.3) gives the semantics. There are three SWD security levels: no restrictions, which is the factory default; custom; and SW-DP fully disabled. There is a ROM bootstrap loader on UART or I2C that is enabled by default and always requires a 256-bit password. And there is static write protection, which an SWD mass erase or factory reset overrides unless those commands are password-protected or disabled. One more detail matters here: the boot configuration routine's own application check is a 32-bit CRC, which detects corruption and does not authenticate.
- **MAX78000** (2024 and 2025 eCTF MCU). Check the device user guide for its debug-lock and ROM bootloader options; this course has not verified them. (MITRE's 2025 rules do show that a serial boot ROM interface exists, entered by holding the UART0 RX and SWDCLK pads low at power-up.)

In every case the pattern is the same. The secure setting exists, it isn't the default, and some settings are irreversible. That last point is why teams postpone them, sometimes past shipment.

## What an adversary gains

For each weakness, here's what it gives an adversary and what they need in order to use it.

- From **unauthenticated boot or update**: arbitrary code on the device. That means every key the device can use and every action it can take. Condition: access to the update channel or to the flash.
- From **rollback**: the vulnerabilities of an old version, with a genuine signature. Condition: a copy of the old image, which update servers and archives provide.
- From an **open debug port or serial bootloader**: the whole image and the RAM contents, including keys, and the ability to alter them. Condition: physical access to pads on the board.
- From a **readable image**: every embedded secret, and a map of where to look for the other weaknesses in this half of the section.`,
    { t: 'callout', kind: 'sim', md: SCOPE },
    widget(
      'secure-boot-chain',
      { platform: 'generic' },
      'Before each change, write down which stage you expect to stop the boot, or whether you expect it to complete. Start with secure boot off and tamper with the application; see what the chain does. Turn secure boot on and repeat. Then, with anti-rollback off, install an older signed version.',
    ),
    {
      t: 'predict',
      q: 'A device has secure boot enabled and accepts only images signed by the vendor. Anti-rollback is not implemented. Version 1.0.3, signed by the vendor two years ago, contained a diagnostic command that prints stored keys. The device runs 1.4.2. What happens when it is offered the 1.0.3 image?',
      choices: [
        {
          t: 'It finds the signature valid and installs 1.0.3, diagnostic command included',
          ok: true,
          why: 'The signature answers one question, "who built this?", and the vendor did build it. Nothing in the check compares versions, so the old image goes in.',
        },
        {
          t: 'It rejects the image because the signature has expired',
          why: "A signature is a mathematical relation between the image and the key, and it has no built-in lifetime. For a signature to expire, the device would need a trusted clock and a signed date, and small devices rarely have those.",
        },
        {
          t: 'It rejects the image because secure boot only allows the newest signed version to run',
          why: "Secure boot checks authenticity. To know which version is newest, the device would have to keep some state about versions, and this device doesn't keep any.",
        },
        {
          t: 'It installs 1.0.3 but the removed command stays removed',
          why: 'The command was removed by changing the code. The old image is the old code, so whatever it contained comes back with it.',
        },
      ],
      reveal:
        'You can try this yourself on the simulated updater below. Its catalogue contains several signed images.',
    },
    widget(
      'vuln-device',
      { device: 'rollback-updater' },
      'The updater checks signatures correctly. Read the release notes of each image in the catalogue before deciding what to try, and note which of the rejected images are rejected for the right reason.',
    ),
    `### What the two simulations showed

Start with the boot-chain simulation. With secure boot off, the modified application ran, because no stage asked a question. With secure boot on, the stage *before* the modified one refused to continue. A genuine older version, though, still booted until you switched anti-rollback on.

The updater behaved the same way. It rejected the unsigned image and the image signed with the engineering key, as it should. It accepted an older release because "is it signed?" was the only question it asked.

The fix has two parts. The version must be inside the signed data, and the device must hold a minimum version that only moves up.

So far we've looked at code going in. Now let's look at the other direction: what can be learned from an image.`,
    widget(
      'firmware-inspector',
      { image: 'lockbox' },
      'A raw dump of a fictional keypad lock, as it would come from an update file or a flash chip. Predict first: which of the things this lock must keep secret will be readable without any disassembly? Then use the strings and hex views to complete the tasks.',
    ),
    `The service credential was a string constant, so you didn't need any disassembly to find it.

Compare that with the \`updater\` image in the Workbench. It contains a *public* key. A public key is meant to be public, and finding it gives an adversary nothing, provided the device can't be made to replace it.

## How a team detects these

You find these gaps in two ways: by asking questions of the design, and by testing a real unit.

**Review questions:**

- Draw the boot chain. For each arrow: what is verified, over which bytes, with which key, and where is that key anchored? Is the first stage immutable?
- Is the image verified at install time, at every boot, or both? Between verification and execution, can the bytes change?
- Which keys does the release bootloader accept? Is any of them a development key?
- Where is the minimum version stored? Can the update process, or a flash programmer, lower it? When is it raised?
- List every physical interface, including unpopulated headers and test pads. For each one, write down its state in development, its state in production, how the change is made, and how it is checked.
- If a stranger had the complete firmware image, what would they learn that they shouldn't?

**Tests and measurements:**

- Offer the device a modified image, an unsigned image, an image signed with the development key, a truncated image, and each previously released image.
- On a production-configured unit of your own, attempt a debug connection and a ROM bootloader connection. Both must fail in the way the vendor documents.
- Run \`strings\` and an entropy scan over the release image, and search for key-shaped constants.
- Probe the console UART on a production unit. Is there output at boot? Does it accept input?

## The defences, in the order they depend on each other

Part A describes the mechanisms. Here they are as a review checklist. The order matters, because each item relies on the ones before it:

1. **An immutable root** (ROM or a write-protected first stage) that holds or anchors the verification key.
2. **Every stage verifies the next, every boot**, over header and body together.
3. **Structural checks, then signature, then version**, and only after all three do you use the image for anything:`,
    code(UPDATE_CHECK, 'host-tested', {
      caption:
        'The order of the acceptance checks for an update image. This was tested on the host with a stub sig_verify, using bad magic, zero and oversized length, a bad signature, and older, equal and newer versions.',
      explain: [
        {
          lines: '26-28',
          md: "The length is bounded by the slot before it's used for anything, including the hash. Why so early? An unbounded length would make the verifier itself read outside the image (lessons 1 and 2).",
        },
        {
          lines: '29-31',
          md: 'The signature covers the header as well as the body. So you can trust `version` and `length` after this line, and not before it.',
        },
        {
          lines: '32-34',
          md: "The rollback test uses the signed version. `min_version` comes from storage that an update can't rewrite: one-time-programmable fuses or a protected flash region. Equal versions are accepted so that you can re-flash a unit with the same release.",
        },
      ],
    }),
    `4. **Raise the minimum version only after the new image has booted and confirmed itself.** If you raise it at install time, a bad release becomes a permanently dead unit, because the unit can no longer go back to the image that worked.
5. **Production keys only** in production bootloaders. Make the release build fail if a development key is present.
6. **Close or authenticate every service interface** as a manufacturing step: debug port, ROM bootloader, console. Where you need field diagnosis, prefer an authenticated unlock tied to the individual device (challenge-response, lesson 4) over a port left open.
7. **No secrets in the image.** Per-device secrets go into protected storage at provisioning. Encrypt external flash where the platform supports it, with a key that never leaves the chip.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Treating "we removed the header" as closing the debug port',
      md: `Suppose you leave connector J3 unpopulated, or remove the pull-up from a boot-select pin. That changes how much soldering someone needs to do. It doesn't change whether the interface works: the pads are still on the board, and the port is still enabled in silicon.

Only the chip's own lock setting closes the port. And only a connection attempt on a production unit proves that the setting was applied.`,
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Disable debug permanently, or keep an authenticated way back in?',
      md: `Both options cost you something, so let's weigh them.

Permanent disable is the strongest setting and the simplest to reason about. It also means you can't examine a returned unit, and you can't undo a mistake made on the production line.

A password- or key-authenticated debug unlock (where the chip offers one) keeps failure analysis possible. It comes with two conditions. The credential must be per device, or the first leak opens the whole fleet. And the unlock logic becomes one more thing you have to protect against the fault attacks of lesson 7.

How do you choose? For products holding secrets that matter after the sale, such as payment keys or content keys, disable permanently and design diagnostics into the application. For products where field repair matters more, use the authenticated option and erase secrets as part of the unlock.`,
    },
    `## Verifying the defences

A defence you haven't tested is only a claim. These are the tests that turn the checklist above into evidence:

- A test matrix run on every release candidate: {valid, modified body, modified header, unsigned, development-signed, truncated, oversized length} × {current, older, newer version}. Write down the expected result for each cell before you run it.
- Power-fail tests during update. Remove power at random points and confirm the unit boots either the old image or the new one, never neither and never an unverified mixture.
- An end-of-line check on each manufactured unit that reads back the lock configuration, plus a periodic sample audit with a debug probe.
- A CI job that scans the release image for development keys, credentials and factory strings.
- After a field update that raises the minimum version, offer the previous release and expect a rollback rejection.`,
    {
      t: 'exercise',
      prompt: `Review this bootloader fragment. It runs at every reset. List the defects and say what each allows; then write the corrected order of operations in words or pseudocode.`,
      code: C`
void boot(void)
{
    const img_hdr_t *hdr = (const img_hdr_t *)APP_SLOT;

    if (uart_break_detected()) {
        serial_loader();                /* receive and flash a new image */
    }
    if (hdr->magic != IMG_MAGIC) {
        serial_loader();
    }
    if (hdr->flags & FLAG_VERIFIED) {   /* set by the updater after checking */
        jump_to(APP_SLOT + sizeof *hdr);
    }
    if (sig_verify(hdr, body_of(hdr), sig_of(hdr))) {
        jump_to(APP_SLOT + sizeof *hdr);
    }
    serial_loader();
}`,
      hints: [
        'Find each call to `serial_loader()`. Who can cause it to happen, and what does that function check before it writes flash?',
        'Where is the "verified" flag stored? Who is able to write that location?',
        'What does this code know about the version of the image it is about to run?',
      ],
      solution: `There are six defects. Let's go through them in the order the code runs.

1. **An unauthenticated serial loader that anyone with the UART can reach.** A break condition on the line, or a corrupted magic, puts the device into a mode that flashes whatever is sent. Unless \`serial_loader\` itself verifies images before committing them, this is unauthenticated code installation. Even if it does verify them, entering the loader this way should be a deliberate production decision.
2. **A "verified" flag stored in the image header.** The flag lives in the same flash the adversary can write, through the loader or with a programmer. Setting one bit skips verification completely. You must not cache verification results in attacker-writable storage. Verify at every boot.
3. **Is the header covered by the signature?** If \`flags\` is under the signature, the updater can't set it afterwards. If it isn't, it's unauthenticated. Either way the design is inconsistent.
4. **No rollback check.** Nothing here looks at the version.
5. **A fail-open structure.** Every failure path ends in a mode that accepts new code. And success is reached by several independent \`if\`s, each of them a single branch (lesson 7 returns to this).
6. \`sig_of(hdr)\` and \`body_of(hdr)\` use \`hdr->length\` before it has been bounded.

**Corrected order:** bound the header fields against the slot → verify the signature over header and body with the anchored key → compare the signed version with the protected minimum → jump.

On any failure, stay in a state that accepts only an authenticated update, signalled by a status LED or message, and never a state that accepts arbitrary code. Enter the loader on request only if the loader applies the same checks before it commits an image.

**Corrected version** (compiled with \`-Wall -Wextra -Wconversion\` and tested on the host under ASan/UBSan with stubs: bad magic, zero and oversized length, bad signature, older, equal and newer version, and a \`jump_to\` stub that returns):

\`\`\`c
${BOOT_FIXED}\`\`\`

Look at the shape of this version. The jump is inside the success branch and every other path ends in recovery, so the structure fails closed. Lesson 7 hardens the decision itself.

**Tests on the product:** run the image matrix from "Verifying the defences" above. Then hold a UART break during reset, which must no longer open a loader that flashes unverified code.`,
    },
    `## Harder application: what may your firmware assume about a bootloader you didn't write?

Take the 2026 eCTF reference design. Its linker script places a MITRE bootloader in the first 0x6000 bytes of flash and the team's firmware after it. It also notes that the file allocation table address is fixed, because the bootloader must know it.

Using only that, list the questions you'd need answered about that bootloader before you could say what your firmware may assume at start-up: what was verified, what state the debug port is in, what the bootloader leaves in RAM. Where would you look for each answer?

Don't guess. The competition's own documentation is the source. The 2026 rules describe the bootloaders' outside behaviour: an insecure bootloader that you flash yourself with UniFlash on development boards, and a keyed secure bootloader on attack boards that loads encrypted \`.prot\` images and "functions as a CSC and issues INITDONE".

What the secure bootloader verifies internally is not published. So some of your questions will stay open, and your design must not depend on the answers.`,
    {
      t: 'refs',
      items: [
        {
          title: 'CWE-494: Download of Code Without Integrity Check',
          url: 'https://cwe.mitre.org/data/definitions/494.html',
        },
        {
          title: 'CWE-1328: Security Version Number Mutable to Older Versions',
          url: 'https://cwe.mitre.org/data/definitions/1328.html',
        },
        {
          title: 'CWE-1191: On-Chip Debug and Test Interface With Improper Access Control',
          url: 'https://cwe.mitre.org/data/definitions/1191.html',
        },
        {
          title: 'ESP-IDF v6.1: Secure Boot V2',
          url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/security/secure-boot-v2.rst',
        },
        {
          title: 'TI MSPM0 SDK: boot_config.h for LP_MSPM0L2228 (NONMAIN options)',
          url: 'https://github.com/TexasInstruments/mspm0-sdk/blob/main/examples/nortos/LP_MSPM0L2228/boot_manager/customer_secure_image_with_bootloader/boot_config.h',
        },
        {
          title: 'MITRE eCTF 2026 insecure example design',
          url: 'https://github.com/ectfmitre/2026-ectf-insecure-example',
        },
        { title: 'MITRE eCTF 2026 rules: bootloader', url: 'https://rules.ectf.mitre.org/2026/system/bootloader.html' },
        {
          title: 'TI: MSPM0 L-Series Technical Reference Manual (SLAU847)',
          url: 'https://www.ti.com/lit/pdf/slau847',
          note: 'Sections 1.4.2 and 1.4.3.',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A bootloader verifies an ECDSA signature over the application body. The header, which holds the body length and the entry offset, is not covered. What can go wrong?',
      kind: 'security',
      choices: [
        {
          t: 'The header can be altered so that the verified and the executed regions differ',
          ok: true,
          why: "Changing the entry offset is one way to do it. Any field outside the signature is under the attacker's control. If those fields influence what gets hashed or where execution starts, the signature no longer protects what runs.",
        },
        {
          t: 'Nothing: the code itself is signed, and the header contains no code',
          why: 'The header decides which bytes count as "the code" and where execution begins. That makes it as security-relevant as the code itself.',
        },
        {
          t: 'The signature becomes invalid whenever the header changes',
          why: "That's the behaviour you'd want, and you only get it if the header is part of the signed data. Here it isn't.",
        },
        {
          t: 'ECDSA cannot sign data whose length is in a separate header',
          why: 'The algorithm signs a hash and knows nothing about file formats. Which bytes the signature covers is a design decision.',
        },
      ],
    },
    {
      q: 'Where should a device keep the minimum firmware version used for rollback protection?',
      kind: 'arch',
      choices: [
        {
          t: 'In fuses or protected flash that an update image cannot rewrite',
          ok: true,
          why: "Only the verified boot stage may write it. An update image must not be able to contain it or rewrite it. The value has to survive any update and any reflash of the application area, and it must only ever increase.",
        },
        {
          t: 'In the signed header of the currently installed image, next to its version',
          why: "That header is replaced by the image being installed. So the incoming image would be supplying the very limit it's checked against.",
        },
        {
          t: 'In a RAM variable initialised by the application',
          why: 'RAM is lost at every reset, and a reset is exactly when the bootloader needs the value.',
        },
        {
          t: 'On the update server only, which then never offers old images',
          why: 'The server can refuse to offer old images. The device still has to refuse images that arrive by another route, and it can only do that with a value it holds itself.',
        },
      ],
    },
    {
      q: 'A product ships with SWD pads unpopulated and the debug port left enabled in the chip configuration. How should a reviewer rate this?',
      kind: 'security',
      choices: [
        {
          t: 'As an open debug interface: the pads still give access to flash and RAM',
          ok: true,
          why: 'Anyone who opens the case can attach to the pads and halt the core. Access control is a property of the chip setting. A missing connector costs someone a few minutes with a soldering iron or spring probes.',
        },
        {
          t: 'As closed, because no connector is fitted',
          why: 'The electrical interface is the pads and the silicon behind them. A connector is only a convenience for whoever plugs in.',
        },
        {
          t: "As low risk, because SWD requires the vendor's proprietary software",
          why: "SWD is a documented Arm interface. Open-source tools and inexpensive probes support it, so no vendor software is needed.",
        },
        {
          t: 'As acceptable if the firmware disables the SWD pins after start-up',
          why: 'A setting applied by firmware takes effect only after the firmware runs. A debugger can attach under reset, which is before then.',
        },
      ],
    },
    {
      q: 'An engineer proposes hiding an API key in the firmware by XOR-ing it with a constant, "so it does not show up in `strings`". What is the correct response?',
      kind: 'security',
      choices: [
        {
          t: 'Anyone with the image can undo the XOR; the key must not be in the image at all',
          ok: true,
          why: 'The key belongs in protected storage as a per-device secret. The image contains the XOR constant and the code that applies it, as well as the obscured key. When you obscure a value inside the same image that shows how to recover it, you raise the effort slightly and change nothing about who can do it.',
        },
        {
          t: 'It is sufficient, because the key no longer appears as readable text',
          why: 'Readable text is only the easiest way to find a constant. The decoding routine sits in the same image and leads straight to it.',
        },
        {
          t: 'It is sufficient if the XOR constant is 32 bits or longer',
          why: "The length of the constant doesn't matter when the constant is stored next to the data it protects.",
        },
        {
          t: 'It would be sufficient with AES instead of XOR, with the AES key also in the firmware',
          why: 'A stronger cipher with its key in the same image has the same flaw. Everything needed to decrypt is still in one place.',
        },
      ],
    },
    {
      q: 'Which update test most directly checks rollback protection?',
      kind: 'code',
      choices: [
        {
          t: 'After a real update raises the minimum, offer the previous signed release',
          ok: true,
          why: 'Let the new release boot and confirm itself first, then expect the old one to be rejected. This exercises the whole mechanism: a real update raises the minimum, and a genuinely signed older image is then refused.',
        },
        {
          t: 'Offer an unsigned copy of an older release and expect rejection',
          why: 'That tests signature verification. A rollback image carries a valid signature, so this test never reaches the version check.',
        },
        {
          t: 'Offer the current version again and expect rejection',
          why: 'Reinstalling the same version is normally permitted, and it tells you nothing about how older versions are handled.',
        },
        {
          t: 'Offer a newer signed image and expect it to be accepted',
          why: "That's the normal update path. It passes whether or not rollback protection exists.",
        },
      ],
    },
    {
      q: 'A bootloader stores "image verified = 1" in a flash word after a successful install and, on later boots, skips signature verification when the word is 1 to save 200 ms. What is the weakness?',
      kind: 'arch',
      choices: [
        {
          t: 'Anything that can write flash can set the word or swap the image afterwards',
          ok: true,
          why: "The image then runs unverified. \"Anything that can write flash\" includes the update path, a programmer on the flash chip, and a fault during the check. A cached verdict is only as trustworthy as the storage it sits in, and it says nothing about changes made after it was written.",
        },
        {
          t: 'Flash words can only be written once, so the flag cannot be cleared for the next update',
          why: 'Flash can be erased and rewritten. The trouble with this flag runs the other way: it is too easy to set.',
        },
        {
          t: 'There is none: the image was verified when it was installed',
          why: 'Verification at install time speaks for the bytes as they were then. Verification at boot speaks for the bytes about to be executed, and those are the ones that matter.',
        },
        {
          t: 'Skipping verification makes the boot time vary, which is a timing side channel',
          why: "Here the boot duration reveals only the flag, and the flag isn't a secret. The issue is that verification can be switched off.",
        },
      ],
    },
  ],
} satisfies Lesson;
export const TESTED = { UPDATE_CHECK, BOOT_FIXED };
