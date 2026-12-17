// Security part A, lessons 5-8: data at rest, secure updates, debug and memory protection, security lifecycle.
import {
  VERSION_CHECK,
  IMG_HEADER,
  SLOT_SELECT,
  CHECKED_COPY,
  CLAB_VER_STARTER,
  CLAB_VER_SOLUTION,
  CLAB_LEN_STARTER,
  CLAB_LEN_SOLUTION,
} from './code.ts';
import type { Lesson } from '../../../core/types.ts';

const dataAtRest: Lesson = {
  id: 'sec-a-data-at-rest',
  title: 'Flash encryption and protecting data at rest',
  minutes: 45,
  summary: `What encrypting flash gets you and what it doesn't, how ESP32 chips do it, and why confidentiality without integrity is only half a mechanism.`,
  skills: ['sec-a-data-rest'],
  blocks: [
    `## Why stored data needs encryption

Think about where a device's secrets physically sit. If they're in a memory chip that someone can read directly, then anyone holding the device can have them. **Encryption of data at rest** is the answer to that: it makes the bytes on the memory chip meaningless without something the reader doesn't have. You need it wherever a device keeps secrets in memory that can be read directly, and its whole value depends on where the key is.

Here's an example. A Wi-Fi sensor stores the customer's network password in flash, and the module uses an external SPI flash chip, as most ESP32 modules do. Anyone who gets hold of a unit, for instance a returned one sold on a resale site, can clip onto the flash chip, read every byte in under a minute, and search the dump for the SSID.

The mechanisms you've met so far don't cover this. Secure boot doesn't help, because it checks code and hides nothing. Locking the debug port doesn't help either, because the flash chip is a separate part with its own pins.`,

    `## What flash encryption is, and how the hardware does it

[[Flash encryption]] stores ciphertext in flash and decrypts it transparently when the processor reads it. "Transparently" means your code doesn't take part: it reads an address and gets plaintext. The key is held inside the microcontroller, in storage that software and debug tools can't read. So a direct read of the flash chip returns ciphertext.

**How it works at hardware level.** Between the CPU's memory-mapped view of flash and the SPI flash controller sits a decryption block. When code executes from flash or reads a mapped address, that block decrypts each cipher block using two inputs: the key from OTP, and a *tweak* derived from the block's flash offset.

Why the tweak? Without it, the same plaintext would encrypt to the same ciphertext wherever it was stored, and repeated data would show up as repeated ciphertext. Because the tweak comes from the offset, identical plaintext at two different addresses encrypts differently.

Writes go the other way, through an encrypting path. The key itself is burned into OTP and then read-protected, so that only the hardware block can use it.

Two properties of this arrangement shape everything else in the lesson:

- **No expansion.** Ciphertext is exactly the size of plaintext, so every flash address still maps one-to-one. That leaves no room for a per-block authentication tag.
- **Deterministic per address.** Writing the same plaintext to the same address under the same key produces the same ciphertext.`,

    {
      t: 'figure',
      caption:
        'Where transparent flash encryption sits. The CPU sees plaintext, the external flash chip holds only ciphertext, and the key never leaves the microcontroller. Illustrative block diagram, not to scale.',
      svg: `<svg viewBox="0 0 700 270" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs><marker id="seca2-fe-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="currentColor"/></marker></defs>
  <rect x="10" y="20" width="520" height="200" rx="8" fill="none" stroke="var(--muted)" stroke-dasharray="6 4"/>
  <text x="22" y="42" fill="var(--muted)">inside the microcontroller</text>
  <rect x="160" y="55" width="100" height="40" rx="5" fill="var(--copper-soft)" stroke="currentColor"/>
  <text x="210" y="80" text-anchor="middle" fill="currentColor">key (OTP)</text>
  <rect x="275" y="55" width="120" height="40" rx="5" fill="var(--surface)" stroke="currentColor"/>
  <text x="335" y="80" text-anchor="middle" fill="currentColor">tweak: offset</text>
  <line x1="210" y1="95" x2="210" y2="128" stroke="currentColor" stroke-width="1.5" marker-end="url(#seca2-fe-arrow)"/>
  <line x1="335" y1="95" x2="335" y2="128" stroke="currentColor" stroke-width="1.5" marker-end="url(#seca2-fe-arrow)"/>
  <rect x="25" y="130" width="80" height="56" rx="5" fill="var(--surface)" stroke="currentColor"/>
  <text x="65" y="163" text-anchor="middle" fill="currentColor">CPU</text>
  <rect x="175" y="130" width="220" height="56" rx="5" fill="var(--mask-soft)" stroke="currentColor"/>
  <text x="285" y="153" text-anchor="middle" fill="currentColor">decrypt on read</text>
  <text x="285" y="174" text-anchor="middle" fill="currentColor">encrypt on write</text>
  <rect x="420" y="130" width="100" height="56" rx="5" fill="var(--surface)" stroke="currentColor"/>
  <text x="470" y="153" text-anchor="middle" fill="currentColor">SPI flash</text>
  <text x="470" y="174" text-anchor="middle" fill="currentColor">controller</text>
  <rect x="575" y="130" width="110" height="56" rx="5" fill="var(--sunk)" stroke="currentColor"/>
  <text x="630" y="153" text-anchor="middle" fill="currentColor">flash chip</text>
  <text x="630" y="174" text-anchor="middle" fill="currentColor">ciphertext</text>
  <line x1="107" y1="158" x2="173" y2="158" stroke="currentColor" stroke-width="1.5" marker-start="url(#seca2-fe-arrow)" marker-end="url(#seca2-fe-arrow)"/>
  <line x1="397" y1="158" x2="418" y2="158" stroke="currentColor" stroke-width="1.5" marker-start="url(#seca2-fe-arrow)" marker-end="url(#seca2-fe-arrow)"/>
  <line x1="522" y1="158" x2="573" y2="158" stroke="currentColor" stroke-width="1.5" marker-start="url(#seca2-fe-arrow)" marker-end="url(#seca2-fe-arrow)"/>
  <text x="140" y="208" text-anchor="middle" fill="var(--muted)">plaintext</text>
  <text x="548" y="120" text-anchor="middle" fill="var(--muted)">ciphertext</text>
  <text x="350" y="252" text-anchor="middle" fill="currentColor">A clip on the flash pins reads ciphertext; the key stays on the left of the line.</text>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'Firmware rewrites a 32-byte settings block at the same flash offset with exactly the values it held before. You dump the external flash before and after, on the same chip with the same key. What do the two dumps show for that block?',
          kind: 'concept',
          choices: [
            {
              t: 'Identical ciphertext in both dumps',
              ok: true,
              why: 'The key, the tweak from the offset and the plaintext are all unchanged, so the output is unchanged. That is the deterministic property, and it is why an observer can tell when a block returns to an earlier value.',
            },
            {
              t: 'Different ciphertext, because each write uses a fresh random value',
              why: 'There is nowhere to store a random per-write value. Ciphertext is exactly the size of plaintext, so the only inputs are the key, the offset and the data.',
            },
            {
              t: 'Different ciphertext, because the tweak changes with every write',
              why: 'The tweak is derived from the flash offset. The block was written back to the same offset, so the tweak is the same as before.',
            },
          ],
        },
        {
          q: 'An ESP32-C3 stores the same 16-byte value at two different flash offsets. Comparing those two places in a dump, what can an observer tell?',
          kind: 'security',
          choices: [
            {
              t: 'Not that they are equal: the ciphertexts differ',
              ok: true,
              why: 'The tweak comes from the offset, and the offsets differ. Identical plaintext at two addresses therefore encrypts to different ciphertext.',
            },
            {
              t: 'That they are equal, since the key and the plaintext match',
              why: 'This leaves out the second input. The hardware mixes in a tweak taken from the address, so the key and the plaintext alone do not decide the output.',
            },
            {
              t: 'That they are equal, because XTS repeats within 32-byte blocks',
              why: 'The repeat the guide warns about is between the two halves of one 32-byte block on the original ESP32, which does not use XTS. It says nothing about two separate offsets on a newer chip.',
            },
          ],
        },
      ],
    },

    `## On real hardware: ESP32 flash encryption

The details here come from the ESP-IDF v6.1 flash encryption guide. The scheme differs between chip generations, so we'll take them one at a time.

**Original ESP32.** This chip does not use XTS. It uses AES-256 with the key stored in the \`flash_encryption\` eFuse (BLOCK1). Each 32-byte block (two AES blocks) is encrypted with a key derived by XORing the main key with the block's flash offset. That's the "key tweak", and it's controlled by the \`FLASH_CRYPT_CONFIG\` eFuse, recommended value \`0xF\`.

Whether encryption is on is held in the \`FLASH_CRYPT_CNT\` eFuse. It has 7 bits, and an odd number of set bits means encryption is on. If the chip uses the 3/4 eFuse coding scheme, the key block is 192 bits.

**Newer chips.** These use [[XTS-AES]] as defined in IEEE Std 1619-2007. Chips such as the ESP32-S3 support a 256-bit or 512-bit key (named XTS_AES_128 and XTS_AES_256). Chips such as the ESP32-C3 and ESP32-C6 support the 256-bit key only (XTS_AES_128). The key is burned into one of the \`BLOCK_KEYN\` eFuses, along with a key-purpose eFuse that tells the hardware what the key is for. The counter eFuse on these chips is \`SPI_BOOT_CRYPT_CNT\`.

Watch the naming, because it's a trap: XTS uses two keys, so "XTS_AES_128" has a 256-bit key block and "XTS_AES_256" a 512-bit one.

There's one limitation on the original ESP32 that you should know about. Its offset tweak changes per 32-byte block, not per 16-byte AES block. The guide lists the consequence: if the two 16-byte halves of one 32-byte block hold identical plaintext, their ciphertexts are identical too, so an observer can tell. Do not store secrets in a layout where that pattern carries information.

**How it gets switched on.** You flash plaintext. On the first boot the second-stage bootloader does four things: it generates the key with the hardware RNG (unless you burned one yourself), writes it to eFuse with read and write protection, encrypts the flash in place, and sets the first bit of the counter eFuse.

What gets encrypted by default is the second-stage bootloader, the partition table, the NVS key partition, otadata and every \`app\` partition. Any other partition is encrypted only if it carries the \`encrypted\` flag in the partition table. The \`nvs\` partition can't use flash encryption at all (we'll come to that below).

**Development and release modes.** The mode is a build option (\`CONFIG_SECURE_FLASH_ENCRYPTION_MODE\`, development by default). It decides which further eFuses the bootloader burns on that first boot. The guide states the difference like this:

| | Development mode | Release mode |
|---|---|---|
| Purpose | "Recommended for use only during development" | "Recommended for manufacturing and production" |
| Flashing plaintext over UART | Still possible: the ROM download mode accepts a new plaintext image and the bootloader encrypts it with the key in hardware. The guide notes that this "allows, indirectly, to read out the plaintext of the firmware in flash" | "Flashing plaintext firmware to the device without knowing the encryption key is no longer possible" |
| Original ESP32 eFuses | \`DISABLE_DL_DECRYPT\` and \`DISABLE_DL_CACHE\` set; \`FLASH_CRYPT_CNT\` left writable | Those two plus \`DISABLE_DL_ENCRYPT\`; \`FLASH_CRYPT_CNT\` write-protected |
| Newer chips (S3, C3, C6) | Download-mode cache access and JTAG disabled by default; \`SPI_BOOT_CRYPT_CNT\` left writable | Everything development mode sets, plus \`DIS_DOWNLOAD_MANUAL_ENCRYPT\`; \`SPI_BOOT_CRYPT_CNT\` write-protected |

So why isn't development mode protection? Whoever holds the board can put it in download mode and flash a plaintext program of their own. The chip encrypts it and runs it, and code running on the chip reads the rest of the flash already decrypted. No key was learned, and none was needed.

Release mode removes the ROM's encrypt-on-download path and freezes the counter. After that, the only way to change an encrypted app is an OTA update (or pre-encrypting on the host with a key you kept, which is its own key-management decision). The guide's own words: "For production use, flash encryption should be enabled in the release mode only."

The principle is the same on every platform: the convenient mode keeps a door open, and a product shipped in it is not protected.`,

    {
      t: 'check',
      questions: [
        {
          q: '`idf.py efuse-summary` on an original ESP32 shows `FLASH_CRYPT_CNT` = 0b0000111, the field is not write-protected, and `DISABLE_DL_ENCRYPT` is not set. What state is the unit in?',
          kind: 'arch',
          choices: [
            {
              t: 'Encrypted, in development mode',
              ok: true,
              why: 'Three bits are set, which is an odd number, so encryption is on. A writable counter and an open download-encrypt path are what development mode leaves behind, so this unit must not ship.',
            },
            {
              t: 'Not encrypted, since all 7 bits must be set for encryption',
              why: 'The rule is about parity, not a full field. Any odd number of set bits means encryption is on.',
            },
            {
              t: 'Encrypted, in release mode, since more than one bit is set',
              why: 'The bit count only tells you whether encryption is on. Release mode shows up as a write-protected counter and the download-encrypt disable bit set, and neither is present here.',
            },
            {
              t: 'Not encrypted, because the counter can still be written',
              why: 'Whether the counter is writable tells you the mode. Whether encryption is on comes from the parity of the set bits.',
            },
          ],
        },
      ],
    },

    {
      t: 'code',
      lang: 'c',
      status: 'idf-checked',
      caption:
        'How firmware can check its own flash-encryption mode at start-up (ESP-IDF v6.1). Every call, type and constant was checked against esp_flash_encrypt.h in the v6.1 bootloader_support component; the block was not compiled as a whole or run on a board.',
      code: String.raw`#include "esp_log.h"
#include "esp_flash_encrypt.h"

static const char *TAG = "fe-state";

bool flash_encryption_is_production(void)
{
    if (!esp_flash_encryption_enabled()) {
        ESP_LOGE(TAG, "flash encryption is OFF");
        return false;
    }
    esp_flash_enc_mode_t mode = esp_get_flash_encryption_mode();
    if (mode != ESP_FLASH_ENC_MODE_RELEASE) {
        ESP_LOGE(TAG, "flash encryption is in development mode");
        return false;
    }
    return true;
}`,
      explain: [
        {
          lines: '8',
          md: 'This call reads the counter eFuse. That tells you the state of the silicon itself, which is independent of how the firmware was configured at build time.',
        },
        {
          lines: '12-16',
          md: '`esp_get_flash_encryption_mode()` reads eFuses too. It reports release only when the counter eFuse is write-protected (or completely used up) **and** the download-mode disable bits for this chip are set. A unit that is encrypted but still in development mode has an open path by design, so a factory end-of-line test should refuse to pass it. The same header also offers `esp_flash_encryption_cfg_verify_release_mode()`, which checks the full set of release-mode eFuses and logs each one that is missing.',
        },
      ],
    },

    `## What flash encryption stops, and what it doesn't

Start with what it's meant to stop. There are three things: reading firmware and stored secrets from the flash chip, cloning a device by copying its flash to another unit (each chip has its own key, so the copy decrypts to noise), and casual reverse engineering from a dump.

What it does **not** give you is authenticity. Remember the two properties from earlier: no room for a tag, and the same ciphertext for the same plaintext at the same address. Together they mean the chip can't tell whether the bytes it's decrypting are the ones it wrote. This is the limit of encryption without integrity, and designs that forget it fail in predictable ways:

| What the adversary can still do | Why |
|---|---|
| **Corrupt chosen blocks.** Overwriting a ciphertext block makes it decrypt to unpredictable bytes. | No tag detects the change. If the block held a "locked" flag or a retry counter, unpredictable might be good enough for them. |
| **Replay old contents.** Copy the ciphertext of a region now, restore it later. | The same key and address decrypt it correctly again. A used-up PIN retry counter or a revoked permission returns. |
| **Compare.** See *which* blocks changed between two dumps, and whether a block returned to an earlier value. | Encryption is deterministic per address. |
| **Read it through the device.** A debug port, a console command or a firmware bug that prints memory returns plaintext. | The device decrypts for anything running on it. |

That's why flash encryption is paired with other mechanisms and never used alone. Each gap in the table has its own partner:

- **Secure boot** provides authenticity of code.
- An **authenticated record format** provides integrity of data.
- A **monotonic counter** (one that can only go up) outside the replayable region provides freshness.
- **Debug and download-mode lockdown** closes the plaintext paths.`,

    {
      t: 'predict',
      q: 'A device with flash encryption (no secure boot) stores "failed PIN attempts" in an encrypted flash record and locks permanently at 5. An adversary can read and write the external flash chip but cannot decrypt it. How could the limit be defeated?',
      choices: [
        {
          t: "Save the record's ciphertext while the count is 0 and write it back every few attempts",
          ok: true,
          why: 'The old ciphertext is still valid at that address under that key, so the chip decrypts it as if nothing had happened. Encryption kept the counter confidential, but that was never the property that mattered. What the counter needed was freshness.',
        },
        {
          t: 'It cannot be defeated: the adversary can neither read the counter nor produce a valid ciphertext for a lower value',
          why: `The adversary doesn't need to read the counter or produce anything new. Putting back a previous state only takes copying bytes. You don't have to understand bytes to copy them.`,
        },
        {
          t: 'By decrypting the record with the flash offset, which is the tweak',
          why: `The tweak is public, and it's only one of the two inputs. Without the key in eFuse, nothing can be decrypted.`,
        },
      ],
      reveal: `For every value you store, ask which guarantee it needs. A retry counter must be impossible to rewind, so keep it in monotonic storage, or bind the record to a counter that is. A password needs confidentiality. A configuration flag needs integrity. These are different requirements, and each has its own mechanism.`,
    },

    `## Encrypted key-value storage

So far we've talked about flash as raw addresses. Application data usually doesn't live that way: it sits in a key-value store or a small filesystem.

ESP-IDF's key-value store is called NVS, and it has its own encryption option. The reason is that the way NVS updates entries doesn't suit whole-partition flash encryption. NVS encryption protects entries with its own keys, and those keys must themselves be protected. ESP-IDF documents a scheme that keeps them in a partition covered by flash encryption, and on newer chips an alternative based on a hardware-held key. Read the "NVS encryption" page for your chip and version for the exact options.

The design question is the same on any platform: **what encrypts the records, where is that key, and is each record authenticated?**

If your storage layer doesn't authenticate records, add it yourself for the values that matter. Store \`nonce || ciphertext || tag\` using an [[AEAD]] with a device-held key. Then put the record's name and a version number in the associated data. That last step is what stops a valid record being moved to a different name, or replaced with an older one, without anyone noticing.`,

    {
      t: 'ascii',
      caption: `A record that protects itself. The associated data is authenticated but not secret. Its job is to bind the ciphertext to its purpose and version.`,
      text: `  +---------+-----------+---------------------+----------+
  | version | nonce(12) | ciphertext (n)      | tag (16) |
  +---------+-----------+---------------------+----------+
       ^         ^                 ^               ^
       |         |                 |               +-- computed over AD + ciphertext
       |         |                 +-- AEAD(key, nonce, plaintext, AD)
       |         +-- unique per write under this key
       +-- also inside AD, with the record name:
           AD = "wifi.psk" || version

  on read:  recompute and check tag  ->  fail: treat record as absent
            version < stored floor   ->  fail: stale record`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'Two records, `wifi.psk` and `admin.pin`, use the layout above under the same device key. An adversary with flash access copies the whole `wifi.psk` record (version, nonce, ciphertext and tag) into the place where `admin.pin` is kept. What happens when the firmware reads `admin.pin`?',
          kind: 'security',
          choices: [
            {
              t: 'The tag check fails and the record is treated as absent',
              ok: true,
              why: 'The firmware recomputes the tag with "admin.pin" in the associated data, and the stored tag was computed over "wifi.psk". Binding the name into the associated data is what makes a moved record detectable.',
            },
            {
              t: 'It is accepted and decrypts to the Wi-Fi password, as its tag is genuine',
              why: 'A tag is genuine only for the exact associated data it was computed over. The reader supplies its own record name, so the copy is checked against different input.',
            },
            {
              t: 'It is accepted if its version is at or above the stored floor',
              why: 'The version check guards against old copies of the same record. It runs after the tag check, and it is not what ties a record to its name.',
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'mistake',
      title: 'Common mistake: treating "encrypted" as "tamper-proof"',
      md: `A design note says "configuration is stored encrypted, so it cannot be modified". That doesn't follow. Encryption without authentication is malleable, meaning the stored bytes can still be changed. The adversary can't choose what the bytes become, but they can make them *different*, or make them *what they were last week*. Now think about what the firmware does next. If its response to a corrupt configuration block is "fall back to factory defaults", and the defaults include an open pairing mode, then a random overwrite is a useful tool.`,
    },

    {
      t: 'callout',
      kind: 'decision',
      title: 'Design decision: whole-flash encryption, record-level AEAD, or both',
      md: `You have three options here, so let's weigh them. **Whole-flash encryption** protects everything including code, costs no flash space, and is transparent to the application. Against that, it gives no integrity, and its key and configuration are one-way OTP decisions. **Record-level AEAD** gives integrity and confidentiality for the records you choose. It costs a nonce and tag per record and some code, and it works on chips with no flash-encryption hardware. **Both** is the usual answer for a product that stores credentials on external flash: flash encryption so a dump reveals nothing and clones don't work, secure boot so code is authentic, and authenticated records with a version for the handful of values where rollback or corruption would matter. If your MCU has only internal flash and a locked debug port, record-level AEAD alone may satisfy the threat model.`,
    },

    `## How you detect that it's missing or misconfigured

How would you know whether a unit is really protected? You check, on units you own, in these ways:

- **Read the lifecycle bits.** The counter eFuse and the mode tell you whether encryption is on and whether the development paths are closed. On Espressif chips \`idf.py efuse-summary\` (read-only) shows them. An odd number of bits set in \`FLASH_CRYPT_CNT\` / \`SPI_BOOT_CRYPT_CNT\` means encrypted. In release mode that field is write-protected and the download-mode encrypt bit (\`DISABLE_DL_ENCRYPT\` or \`DIS_DOWNLOAD_MANUAL_ENCRYPT\`) is set.
- **Dump the flash and look.** Run a strings search and an entropy estimate over the dump of a test unit. Readable strings (your log messages, an SSID you provisioned) mean that region is plaintext. Encrypted regions look uniformly random. The \`firmware-inspector\` tool in this app lets you practise that on synthetic images.
- **Check partition by partition.** It's common for the application to be encrypted while a data partition isn't, because a flag was missed in the partition table.
- **Write a known marker** through the application, dump the flash, and search for it.
- **Look for plaintext paths:** an open debug port, a console command that dumps memory, a download mode that still reads flash.`,

    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: inspecting a unit',
      md: `Do these checks only on units you own or are authorised to test, and keep inspection strictly read-only. \`idf.py efuse-summary\` only reads; the eFuse tools can also burn bits, and a burned bit can't be cleared, so keep every write command out of the scripts you use for inspection. Before you clip a reader onto a flash chip, check in its datasheet and your reader's documentation that the supply voltages match and whether the board must be powered down, so the reader and the board's own supply don't fight over the same pins.`,
    },

    `## How to implement it properly

Here's the order I'd work in. Each step depends on the ones before it.

1. From the threat model, list each stored item and the guarantee it needs: confidentiality, integrity, freshness.
2. Choose mechanisms per item. Don't rely on one mechanism for a guarantee it doesn't give.
3. Let the device generate its own flash-encryption key from its TRNG where the platform supports that, so the key never exists outside the chip.
4. Enable flash encryption **together with** secure boot, and follow the vendor's documented order for enabling the pair.
5. Rehearse in development mode on boards you can lose. Then script the release-mode flow.
6. Mark every partition that holds sensitive data as encrypted, and review the partition table as a security artefact.
7. For values that need integrity or freshness, use authenticated records and a monotonic counter.
8. Close the plaintext paths (lesson 7).
9. Plan the consequences. After release mode the serial flashing path is restricted, so your update mechanism must already work.`,

    {
      t: 'worked',
      title: 'Staging flash encryption so a board can still be recovered',
      problem: `You are moving an ESP32-C3 product from plaintext flash to flash encryption in release mode, together with secure boot. You have three development boards you can afford to lose, and a production batch waiting.

The partition table has the default app partitions, \`otadata\`, an \`nvs\` partition and a \`storage\` data partition that will hold a provisioned credential. Plan the order so that no step you can't undo comes before the test that would have caught a mistake in it.`,
      steps: [
        {
          ask: 'Which parts of this change can never be undone?',
          md: `On the first boot the bootloader generates the key, writes it to eFuse with read and write protection, encrypts the flash in place and sets the first bit of \`SPI_BOOT_CRYPT_CNT\`. Those eFuse writes are one-way.

Release mode adds more: it sets \`DIS_DOWNLOAD_MANUAL_ENCRYPT\` and write-protects the counter, after which flashing plaintext over serial is no longer possible. So every check that relies on re-flashing over serial has to happen before release mode.`,
        },
        {
          ask: 'Before the first encrypted boot, what in the partition table needs attention?',
          md: `The bootloader, the partition table, \`otadata\` and every \`app\` partition are encrypted by default. The \`storage\` partition is not, unless it carries the \`encrypted\` flag, and it will hold the credential, so add the flag.

The \`nvs\` partition can't use flash encryption at all. If anything secret goes into it, plan NVS encryption for your chip and version. Review the table as a security artefact before any board boots it.`,
        },
        {
          ask: 'What do you do on the first development board, and how do you know it worked?',
          md: `Build in development mode (the default) and let one development board boot. Read back with \`idf.py efuse-summary\`: an odd number of bits in \`SPI_BOOT_CRYPT_CNT\`, and the counter still writable.

Then write a known marker into \`storage\` through the application, dump the flash and search for the marker and for your log strings. Neither should be found, and the encrypted partitions should look uniformly random. If the flag was missed, development mode still lets you re-flash this board over serial and try again.`,
        },
        {
          ask: 'What must already work before any board goes to release mode?',
          md: `The update path. After release mode the only way to change the encrypted app is an OTA update. So on the development-mode board, install a new build over OTA and check that it boots, and bring up secure boot alongside flash encryption in the vendor's documented order. Archive the known-good signed image and the exact build configuration.`,
        },
        {
          ask: 'How do you move to release mode without putting the batch at risk?',
          md: `Build the release-mode configuration and run it on the second development board only. Then run the verification list: the summary shows the counter write-protected and \`DIS_DOWNLOAD_MANUAL_ENCRYPT\` set; the firmware's start-up check returns true; flashing a plaintext image over serial fails or the image does not boot; and an OTA update still succeeds.

Only after all of that passes do you script the flow for production units. The third board stays as a spare for the next surprise.`,
        },
      ],
      takeaway:
        'Put every irreversible eFuse write after the test that would have caught its mistake: partition flags and the marker search in development mode, a working OTA path before release mode, and release mode on one board you can lose before the batch. The same ordering works for any one-way security setting.',
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: turning on flash encryption',
      md: `What you can't take back: the key burned into eFuse and read-protected, each counter bit, and in release mode the closed download path and the write-protected counter. A release-mode board whose update client is broken can't be re-flashed with plaintext over serial, so that mistake leaves you with a board you can no longer change. Rehearse on development boards you can lose, in development mode first. Prove that an OTA update works before the first release-mode board, keep a known-good signed image and the exact build configuration, and put one unit into release mode and verify it before you do a batch.`,
    },

    {
      t: 'exercise',
      prompt: `A door controller stores these items in external flash. For each, state which of confidentiality, integrity and freshness it needs, and the mechanism you would use.

1. The application firmware.
2. The list of authorised card IDs (not secret; printed on the cards).
3. The administrator PIN verifier.
4. The count of consecutive failed PIN attempts.
5. The access log.`,
      hints: [
        'Take the items one at a time and ask three separate questions. Does it hurt if this is read? If it is changed? If it is rolled back to an old value?',
        'Card IDs are public in this product, so hiding them gains nothing. What would an adversary want to do to the list?',
        'Item 4 is the case you worked through in the prediction above.',
        'For the log, think about who relies on it afterwards and what they need to be able to trust.',
      ],
      solution: `1. **Firmware:** it needs integrity and authenticity, which secure boot provides. It needs confidentiality only if the code itself is worth hiding, or to slow down analysis by someone holding a unit (flash encryption). It also needs freshness (anti-rollback).
2. **Card list:** integrity and freshness, not confidentiality. The IDs are printed on the cards, so reading the list gains nothing. What an adversary wants is to *add* an ID, or to restore a list from before a card was revoked. Use an authenticated record with a version bound to a monotonic counter.
3. **PIN verifier:** confidentiality and integrity. Store a salted, slow hash rather than the PIN, inside an AEAD record, with flash encryption underneath. Confidentiality matters here because a 4- to 6-digit PIN can be searched offline from its hash.
4. **Failed-attempt count:** freshness above all. Keep it in monotonic storage, or increment it *before* checking the PIN in a way that can't be rewound, so that a restored flash image doesn't reset it.
5. **Access log:** integrity (so entries can't be silently altered or removed) and probably confidentiality (it records people's movements). Use authenticated, chained records, with flash encryption or record encryption for privacy. Note that an adversary who can destroy the flash can always destroy the log. State that as an accepted limit, or export the log elsewhere.`,
    },

    `## Harder application: internal flash and no encryption hardware

Now carry the reasoning to a part that executes from **internal** flash, such as the MSPM0L2228 used in the 2026 eCTF or the MAX78000 used in 2024 and 2025. There's no separate flash chip to clip onto, so the readout path is the debug port and the factory bootloader instead.

Which of this lesson's mechanisms still apply? Whole-flash transparent encryption may not exist on the part. The confidentiality job shifts to debug and bootloader lockdown plus read protection, which is the next lesson. The integrity and freshness jobs don't change at all: stored records that matter still need authentication and a version.

Both of these chips have an AES engine you can use through the vendor SDK. On the MSPM0L2228 the engine supports GCM and CCM directly, with 128- or 256-bit keys (datasheet SLASF94A, Features and section 8.20), so record-level AEAD is available in hardware. For the MAX78000 the MSDK driver shows 128-, 192- and 256-bit keys. Check its user guide for the supported modes, which this course has not verified.`,

    {
      t: 'callout',
      kind: 'security',
      title: 'Verification for data at rest',
      md: "These are the tests that show the protection is really there, each with what you should see. 1. Dump the flash of a production-configured test unit: you can't find any provisioned secret, SSID or log string, and entropy is uniform over encrypted partitions. 2. Copy the flash image of unit A onto unit B: B does not boot or does not yield A's data. 3. Flip one bit in a stored authenticated record: the firmware rejects the record and takes the documented safe action. 4. Restore an older copy of a versioned record: it is rejected as stale. 5. Lifecycle read-back shows release mode on every unit (on ESP32: the counter eFuse write-protected, the download-mode bits set, and the firmware's own start-up check above returning true). 6. On a release-mode test unit, try to flash a plaintext image over serial: the tool must fail or the unit must not boot it.",
    },
  ],
  quiz: [
    {
      q: 'Flash encryption is enabled on a device with external SPI flash. What does an adversary who desolders and reads the flash chip obtain?',
      kind: 'security',
      choices: [
        {
          t: 'Ciphertext, useless without the key held inside the microcontroller',
          ok: true,
          why: `The key never leaves the SoC. The bytes on the separate flash part are ciphertext, and they're no use on their own.`,
        },
        {
          t: 'Plaintext, because the flash chip stores the key in its own status register',
          why: "The flash part is an ordinary memory chip. It knows nothing about the encryption and holds no key. The key is in the microcontroller's OTP.",
        },
        {
          t: 'Nothing: the chip refuses to be read once encryption is enabled',
          why: 'The flash part still answers read commands exactly as before. What changes is what the bytes it returns mean.',
        },
      ],
    },
    {
      q: 'According to the ESP-IDF flash encryption guide, how does the original ESP32 differ from chips such as the ESP32-C3?',
      kind: 'arch',
      choices: [
        {
          t: 'The ESP32 uses AES-256 with an offset-derived key tweak, not XTS; the C3 uses XTS-AES',
          ok: true,
          why: 'Those are the two schemes the guide describes. The eFuse names differ between them as well: FLASH_CRYPT_CNT on the original chip, SPI_BOOT_CRYPT_CNT on the newer ones.',
        },
        {
          t: 'Both use XTS-AES as defined in IEEE 1619; only the key length differs between the two chips',
          why: "The guide says explicitly that the original chip's scheme came before the XTS one and is a different design, so key length isn't the only difference.",
        },
        {
          t: 'The original ESP32 has no flash encryption',
          why: 'It does have flash encryption, with its key in an eFuse block. The scheme is an older design, and it is still there.',
        },
      ],
    },
    {
      q: 'Why can whole-flash transparent encryption not authenticate the data it protects?',
      kind: 'concept',
      choices: [
        {
          t: 'Ciphertext is the same size as plaintext, leaving no room for per-block tags',
          ok: true,
          why: 'A tag is extra data, so authentication needs extra stored bits. Storage encryption that keeps the length the same has none to spare, and that is by design.',
        },
        {
          t: 'AES is unable to produce authentication tags',
          why: `AES is used inside authenticated modes such as GCM and CMAC, so the cipher isn't what's missing. The limit here comes from the storage layout.`,
        },
        {
          t: 'It does authenticate: decryption of a modified block fails and the chip raises a flash read error',
          why: 'Decrypting a modified block still produces output. It is different output, and nothing signals an error.',
        },
      ],
    },
    {
      q: 'A record in flash is protected with AES-GCM. An adversary replaces it with a copy of the same record saved a month ago. Does the tag check fail?',
      kind: 'security',
      choices: [
        {
          t: 'No. The old record is genuine and correctly tagged; freshness needs a version check',
          ok: true,
          why: 'Authenticity tells you who made the data. It says nothing about when. Freshness is a separate requirement, and it needs its own check.',
        },
        {
          t: 'Yes, because the nonce has been used before and GCM rejects a nonce it has already seen',
          why: `The verifier doesn't remember which nonces it has seen unless you build that yourself. And a stored record is supposed to keep its nonce, because you need it every time you read the record back.`,
        },
        {
          t: 'Yes, because GCM tags expire',
          why: 'A tag is computed from the key, nonce, data and associated data and nothing else. Time is not one of the inputs, so a tag cannot expire.',
        },
      ],
    },
    {
      q: 'An ESP32 product ships with flash encryption enabled but left in development mode, without secure boot. A buyer has a USB-serial cable and no key. What can they do?',
      kind: 'security',
      choices: [
        {
          t: 'Flash their own plaintext program over serial; the chip encrypts it, runs it, and it reads the flash decrypted',
          ok: true,
          why: 'Development mode keeps the encrypt-on-download path so that you can re-flash boards on the bench. The ESP-IDF guide notes that this indirectly allows the plaintext of the flash to be read out.',
        },
        {
          t: 'Nothing useful: the flash holds ciphertext in either mode, and the serial loader cannot decrypt it for them',
          why: `It's true that the stored bytes are ciphertext in both modes. The difference is whether the chip will still encrypt and run an image handed to it over the serial port.`,
        },
        {
          t: 'Read the encryption key out of eFuse over the serial port, since development mode leaves it readable',
          why: `The key block is read-protected in both modes, so no tool returns it. The route that development mode leaves open doesn't need the key at all.`,
        },
      ],
    },
    {
      q: 'Which stored item most needs freshness rather than confidentiality?',
      kind: 'concept',
      choices: [
        {
          t: 'A count of failed PIN attempts',
          ok: true,
          why: `Its value isn't secret. The harm comes from putting it back to an earlier state.`,
        },
        {
          t: 'A Wi-Fi password',
          why: 'Here the harm is someone reading it. Restoring an older password mostly breaks connectivity and little else.',
        },
        {
          t: "A device's private identity key",
          why: 'For a private key the main harm is disclosure, so what it needs first is to stay secret.',
        },
      ],
    },
  ],
};

const secureUpdate: Lesson = {
  id: 'sec-a-secure-update',
  title: 'Secure firmware updates and anti-rollback',
  minutes: 60,
  summary:
    'How to build an update mechanism that accepts only authentic, current firmware and survives losing power at any instant.',
  skills: ['sec-a-update', 'sec-a-secure-c'],
  blocks: [
    `## Why the update path needs its own protection

Which feature of a device has the most power over it? The update mechanism, because it replaces everything else. That makes it the most privileged feature the device has, and it needs its own threat model.

You already know the first defence: a signature check on the image. That check is necessary, but it leaves two failures open.

The first is **rollback**, which means installing an older version over a newer one. A signature shows that an image is authentic, and authentic isn't the same as current. Take the lock from earlier lessons. Version 1.2 of its firmware has a flaw in its pairing code and version 1.3 fixes it. Someone with one lock and a copy of the 1.2 update file, which carries a valid vendor signature, can install 1.2 over 1.3 and use the old flaw. The signature check passes, as it should.

The second failure involves no adversary at all. If the battery dies halfway through writing 1.3 and the design has no recovery path, the lock never starts again.`,

    `## Threat model for the update path

Here's the whole set of threats laid out as a table, with the mitigation this lesson gives for each.


| Threat | Asset | Mitigation in this lesson |
|---|---|---|
| Install modified or third-party firmware | Code integrity | Signature verified on the device before the image is made bootable, and again at every boot |
| Install an old, vulnerable, validly signed version | Fixes already shipped | [[Anti-rollback]] with a [[Monotonic counter]] |
| Install firmware meant for a different product or hardware revision | Device function | Product and hardware ID inside the signed header |
| Feed the parser a malformed image to corrupt memory | Bootloader integrity | Strict, length-checked header parsing before anything else |
| Interrupt the update (power, link) | Availability | [[A/B update]] slots, atomic switch, trial boot and automatic fallback |
| Exhaust the device (endless updates, flash wear, counter exhaustion) | Availability | Authenticate before erasing; bound the version range; rate-limit |
| Block updates so a flaw stays in the field | Fixes not yet shipped | Cannot be prevented by the device; detect in the back end |
| Read the image in transit | Code confidentiality | Encrypt the image for transport if the threat model asks for it |

Notice that the transport doesn't appear in the mitigation column. TLS to the update server is worth having, but the device must make its decision from the image itself. The reason is that the image may arrive through a different path one day: a phone, a USB stick, a factory fixture.`,

    `## Signed images: what is signed and when it is checked

The loader is the code that reads an image and acts on it. A sound image format puts everything the loader acts on inside the signed range. If a field sits outside that range, anyone can edit it without breaking the signature.

| Field | Why it is signed |
|---|---|
| Magic and format version | So a different file type is not parsed as an image |
| Product and hardware revision | So a correctly signed image for another product is refused |
| Security version | The anti-rollback input; if it were unsigned, anyone could edit it |
| Payload length, load address, entry point | The loader uses these to copy and jump |
| Payload | The code |

That covers what is signed. The order of the checks matters as much. They happen in a fixed order, cheapest and safest first:

1. Parse the header with strict bounds checks. At this point nothing is trusted, and nothing is acted on.
2. Verify the signature over header and payload.
3. Only now read header fields as facts: compare the product ID, and compare the security version with the floor (the minimum version the device accepts, which we'll get to shortly).
4. Mark the slot as a candidate. The bootloader verifies it again at boot, because flash can be changed between download and reset.`,

    {
      t: 'check',
      questions: [
        {
          q: 'An update arrives whose header claims security version 9 and a payload length of 200 KB. The signature over header and payload has not been checked yet. Which of these is safe for the updater to do now?',
          kind: 'security',
          choices: [
            {
              t: 'Bounds-check the length against the slot size',
              ok: true,
              why: 'This is step 1: strict parsing that can only reject. It acts on nothing, so a forged header gains the adversary nothing at this point.',
            },
            {
              t: 'Erase 200 KB of the inactive slot so the write can start',
              why: 'Erasing is acting on an untrusted field. If the header is forged, flash has been erased and worn for an image that will never verify.',
            },
            {
              t: 'Compare version 9 with the floor and raise the floor to 9',
              why: 'An unverified version is not yet a fact. And even for a verified image, the floor moves only after the new image has run and confirmed itself.',
            },
            {
              t: 'Mark the slot as a candidate so the bootloader checks it',
              why: 'Marking comes last, after the signature and the version have been checked on the device. The updater has to make its own decision first.',
            },
          ],
        },
      ],
    },

    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption:
        'An image header parser that checks every length, with its host tests. Compiled with gcc -Wall -Wextra -std=c11 (also run under AddressSanitizer and UBSan); all cases passed.',
      code: IMG_HEADER,
      explain: [
        {
          lines: '25-29',
          md: "The fields are assembled byte by byte. You might be tempted to cast the buffer to a struct pointer instead. That would depend on the buffer's alignment and the CPU's byte order, and on some cores an unaligned 32-bit load faults.",
        },
        {
          lines: '39',
          md: 'The first check is that the header itself is present. Until this passes, the code reads no byte of the buffer.',
        },
        {
          lines: '48',
          md: 'Unknown flag bits are rejected. They are not ignored. A parser that ignores what it does not understand lets a future or hostile image mean something different to different versions of the code.',
        },
        {
          lines: '50-54',
          md: 'Look at how the comparison is arranged. The untrusted `payload_len` stands alone on one side, and the trusted limit is computed on the other. The tempting form `16 + payload_len + 64 <= SLOT_SIZE` wraps to a small number when `payload_len` is near `0xFFFFFFFF`, and then the check passes.',
        },
        {
          lines: '55',
          md: 'This is a second, separate question: are that many bytes really in the buffer? `avail - IMG_HEADER_LEN` cannot wrap, because line 39 already established `avail >= IMG_HEADER_LEN`.',
        },
        {
          lines: '57-58',
          md: 'The outputs are written only on success. So a caller that forgets to check the return value does not get half-filled data that looks plausible.',
        },
      ],
    },

    `## Anti-rollback: a version floor in monotonic storage

Back to the rollback problem. The signature can't tell old from new, so the device has to remember something itself. It keeps a **minimum acceptable security version**, called the **floor**, in storage that can only increase. An image whose signed security version is below the floor is refused.

Three design points decide whether this works.

**Where the floor lives.** If it's in ordinary flash, an adversary who can rewrite flash rewrites the floor too. So it has to be somewhere harder to change. The options are:

- [[OTP memory]], with eFuse bits used as a unary counter, where each burned bit is one step;
- a secure element's counter;
- flash that only the verified bootloader can write and that is itself protected against out-of-circuit rewriting.

**The security version is not the marketing version.** OTP counters are small, because a unary counter has only as many steps as it has bits. So you increment the security version only for releases that fix a security flaw. Releases 1.3.0 through 1.9.7 might all be security version 4.

**When the floor moves.** It doesn't move when the new image is downloaded, and it doesn't move when the image first boots. The floor is raised after the new image has run and confirmed itself. Otherwise a release that fails on some hardware variant leaves those units with nothing they're allowed to run.`,

    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption:
        'A version check against a unary one-time-programmable counter, with its host tests. Here the OTP word is modelled as a variable. On a target it would be an eFuse or OTP register that you access through the vendor API. Compiled with gcc -Wall -Wextra -std=c11 and run; all cases passed.',
      code: VERSION_CHECK,
      explain: [
        {
          lines: '10-15',
          md: 'The counter value is the number of 1 bits. That matches how OTP behaves physically: bits change one way only, so the count can only rise.',
        },
        {
          lines: '19-26',
          md: 'Advancing the counter sets the low `target` bits. The `|=` models the hardware, where a write can add 1 bits and cannot remove them. The function then reads back and compares, as provisioning code must.',
        },
        {
          lines: '33-38',
          md: "The range check on line 35 matters as much as the rollback check. Think about what happens without it. A signed image carrying a huge version (through a mistake in the release pipeline) would be accepted and could never be recorded, or it would push the floor to its maximum and end the device's ability to take updates.",
        },
        {
          lines: '42-46',
          md: 'The commit is a separate step, called by the new image after its self-test. `version_check` alone never moves the counter, and the test "check alone does not move the counter" pins that down.',
        },
      ],
    },

    {
      t: 'predict',
      q: 'A design raises the anti-rollback floor in the bootloader as soon as a new image passes signature verification, before booting it. Release 7 has a bug that makes it crash at start-up on boards with a second-source flash chip. What happens to those boards?',
      choices: [
        {
          t: 'They are stuck: release 7 crashes and release 6 is now below the floor',
          ok: true,
          why: `Raising the floor can't be undone. If you do it before the new image has proved it works, a bad release that could have been recovered turns into bricked units.`,
        },
        {
          t: 'They fall back to release 6 and keep working',
          why: 'Falling back only works if release 6 is still acceptable. In this design the floor has already been moved past it.',
        },
        {
          t: 'The bootloader lowers the floor again when it sees the trial image crash',
          why: 'The floor is in monotonic storage, so no software step can reduce it. That one-way property is exactly what makes it useful.',
        },
      ],
      reveal: `The right sequence is: verify, trial boot, self-test, confirm, and only then raise the floor. That leaves a deliberate window in which rollback to the previous version is still possible. The window closes when the new version confirms.`,
    },

    {
      t: 'widget',
      name: 'c-lab',
      title: 'Exercise: implement the version floor check',
      props: {
        title: 'Monotonic version check',
        prompt: `The device's floor is a unary counter in \`otp_word\`: its value is the number of 1 bits (here \`0x7\`, so the floor is 3).

1. Fix \`floor_read()\` so it returns the number of set bits.
2. Fix \`version_ok(v)\` so it returns 1 only when \`v\` is at least the floor **and** no greater than 32 (the largest value a 32-bit unary counter can ever record).

Runs on the Bench-MCU simulator; \`otp_word\` is an ordinary variable standing in for OTP.`,
        starter: CLAB_VER_STARTER,
        solution: CLAB_VER_SOLUTION,
        tests: [
          {
            name: 'floor is 3; v2 rejected; v3, v4, v32 accepted; v33 and 0xFFFFFFFF rejected',
            stdout: 'floor=3\nv2=0 v3=1 v4=1 v32=1 v33=0 vmax=0\n',
          },
        ],
        hints: [
          'Counting bits: loop while the word is non-zero, add `w & 1`, shift right by one.',
          'Equal to the floor is acceptable: reinstalling the current version is not a rollback.',
          'Why reject 33 and above? Ask what the device would have to write into `otp_word` to remember that version.',
          '`if (v > 32u) return 0; if (v < floor_read()) return 0; return 1;`',
        ],
        explain:
          'Both bounds matter. The lower bound stops rollback. The upper bound stops an image whose version could never be recorded, which would otherwise either be accepted forever without raising the floor or exhaust the counter.',
      },
    },

    `## A/B slots, trial boot and recovery

Now for the second failure from the start of the lesson: the battery that dies mid-update. The rule that deals with it is to never overwrite the image that is running.

Instead, keep two application slots. The running image writes the update into the *other* slot, so a working image is always still there. A small metadata record says which slot to boot and what state it's in. This arrangement is called an A/B update.

Four states matter:

- **new**: written and verified, never booted;
- **trial**: booted once, not yet confirmed;
- **confirmed**;
- **bad**.

The bootloader's rule is short. If it finds a slot still in *trial* at boot, the image did not confirm itself last time, whatever the reason. So the bootloader marks it bad and boots the other slot.`,

    {
      t: 'figure',
      caption:
        'The life of one slot in an A/B design. A new image gets exactly one trial boot; only a confirmed image may raise the anti-rollback floor, and anything that leaves a slot in trial sends the bootloader back to the other slot.',
      svg: `<svg viewBox="0 0 700 290" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs><marker id="seca2-ab-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="currentColor"/></marker></defs>
  <rect x="20" y="50" width="130" height="50" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="85" y="80" text-anchor="middle" fill="currentColor">new</text>
  <rect x="270" y="50" width="130" height="50" rx="6" fill="var(--warn-soft)" stroke="currentColor"/>
  <text x="335" y="80" text-anchor="middle" fill="currentColor">trial</text>
  <rect x="530" y="50" width="150" height="50" rx="6" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="605" y="80" text-anchor="middle" fill="currentColor">confirmed</text>
  <rect x="270" y="215" width="130" height="50" rx="6" fill="var(--bad-soft)" stroke="currentColor"/>
  <text x="335" y="245" text-anchor="middle" fill="currentColor">bad</text>
  <rect x="20" y="215" width="170" height="50" rx="6" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="105" y="245" text-anchor="middle" fill="currentColor">boot the other slot</text>
  <rect x="520" y="135" width="170" height="56" rx="6" fill="var(--copper-soft)" stroke="currentColor"/>
  <text x="605" y="158" text-anchor="middle" fill="currentColor">floor may rise</text>
  <text x="605" y="179" text-anchor="middle" fill="currentColor">here, and only here</text>
  <line x1="150" y1="75" x2="267" y2="75" stroke="currentColor" stroke-width="1.5" marker-end="url(#seca2-ab-arrow)"/>
  <text x="208" y="40" text-anchor="middle" fill="currentColor">first boot</text>
  <line x1="400" y1="75" x2="527" y2="75" stroke="currentColor" stroke-width="1.5" marker-end="url(#seca2-ab-arrow)"/>
  <text x="465" y="40" text-anchor="middle" fill="currentColor">self-test passes</text>
  <line x1="605" y1="100" x2="605" y2="133" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 3"/>
  <line x1="335" y1="100" x2="335" y2="212" stroke="currentColor" stroke-width="1.5" marker-end="url(#seca2-ab-arrow)"/>
  <text x="347" y="145" fill="currentColor">reset before confirm,</text>
  <text x="347" y="166" fill="currentColor">or app rejects itself</text>
  <line x1="270" y1="240" x2="193" y2="240" stroke="currentColor" stroke-width="1.5" marker-end="url(#seca2-ab-arrow)"/>
</svg>`,
    },

    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption:
        'Slot selection with trial boot and automatic fallback, with its host tests. The flash metadata is modelled as an array. Compiled with gcc -Wall -Wextra -std=c11 and run; all cases passed.',
      code: SLOT_SELECT,
      explain: [
        {
          lines: '17-21',
          md: 'A slot is bootable only if its signature verified **at this boot** and its state allows it. The signature result is never read from flash. A stored "verified" flag is something an adversary with flash access could set.',
        },
        {
          lines: '31-34',
          md: 'Seeing *trial* at boot means the previous attempt ended without confirmation. That could be a crash, a hang ended by the watchdog, or power loss. All three are handled the same way, and the bootloader does not need to know which one it was.',
        },
        {
          lines: '35-39',
          md: 'Among bootable slots the higher version wins. Put that together with the trial rule and a new image gets exactly one chance.',
        },
        {
          lines: '45',
          md: 'The application calls this after its self-test. On a real device this is also the moment to raise the anti-rollback floor.',
        },
      ],
    },

    `### Making it safe against power failure

Assume power can vanish between any two flash operations, and design so that every intermediate state is one the bootloader handles. Let's go through the pieces.

- **The image write is not critical.** It goes to the inactive slot. If it's interrupted, the slot fails verification and is ignored.
- **The switch is the critical step,** so make it a single small write. Write the new metadata record to a fresh location with its own integrity check, verify it, and only then retire the old record. That way at least one valid record exists at every instant. Never erase the only copy and then write.
- **A watchdog** ends hangs in the trial image so that the fallback rule gets a chance to run.
- **The self-test must be meaningful.** Reaching \`main\` is not enough. Check what the product needs to take the *next* update (storage, the radio stack, the update client), because an image that runs but can't be updated is its own kind of brick.

How do you verify all this? By cutting power at every flash-operation boundary. On a host build that's a loop: run the update against a simulated flash, abort after operation *k*, "reboot", and check that the device boots a valid image. Do that for every *k*. On hardware you own, a relay on the supply driven by a script does the same job more slowly.`,

    {
      t: 'check',
      questions: [
        {
          q: 'Release 7 is confirmed in slot A. Power fails when the updater has written 60% of release 8 into slot B. What boots when power returns?',
          kind: 'arch',
          choices: [
            {
              t: 'Release 7 from slot A',
              ok: true,
              why: 'The image write is not the critical step. The half-written slot fails verification at this boot and is ignored, and the metadata still names slot A.',
            },
            {
              t: 'The first 60% of release 8, until the watchdog resets it',
              why: 'The bootloader verifies the signature at every boot before it runs anything. A partial image never verifies, so it is never started.',
            },
            {
              t: 'Nothing until the update is resent, since slot B is marked new',
              why: 'A slot becomes new only after it has been written and verified. Slot A stays confirmed and bootable the whole time.',
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: power-cut testing and field updates',
      md: `Run the power-cut loop on a host build against simulated flash first: it costs nothing to repeat, and it finds most ordering mistakes. On hardware, use a development unit you own, power it from a current-limited bench supply switched by the relay, and log every cycle so that a failure can be reproduced. In the field, an update is the step most likely to take a working device down, so keep the previous image confirmed and bootable until the new one confirms, roll out in stages, and stop when trial-boot confirmations drop.`,
    },

    `## On real hardware: ESP-IDF OTA, app rollback and anti-rollback

ESP-IDF provides the structure we've been building: two or more OTA app partitions, an \`otadata\` partition recording which one to boot, and an \`esp_ota_*\` API to write and select images. Two bootloader features map directly onto this lesson.

**App rollback** (\`CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE\`, off by default). The states in \`otadata\` are this lesson's states under other names:

| This lesson | ESP-IDF state | Set by |
|---|---|---|
| new | \`ESP_OTA_IMG_NEW\` | \`esp_ota_set_boot_partition()\` after the download |
| trial | \`ESP_OTA_IMG_PENDING_VERIFY\` | the bootloader, when it selects a *new* image |
| confirmed | \`ESP_OTA_IMG_VALID\` | the app, with \`esp_ota_mark_app_valid_cancel_rollback()\` |
| bad | \`ESP_OTA_IMG_ABORTED\` (never confirmed) or \`ESP_OTA_IMG_INVALID\` (app rejected itself) | the bootloader on the next boot, or the app |

A reset for any reason while the image is pending-verify ends in rollback to the previous app. The option's help text names power loss and the watchdog as examples. With the option off, none of these states is used and a bad image keeps booting.

**Anti-rollback** (\`CONFIG_BOOTLOADER_APP_ANTI_ROLLBACK\`, which depends on app rollback being enabled). Each app carries a \`secure_version\` in its application description, set at build time by \`CONFIG_BOOTLOADER_APP_SECURE_VERSION\`.

The chip keeps its floor in an eFuse field as a unary count, the number of bits set, exactly like the model above. The field is 32 bits on the original ESP32, 16 on most other chips, 9 on the ESP32-C5 and only 4 on the ESP32-C2. The bootloader selects only apps whose version is at least the eFuse value, and the eFuse is advanced when the new app calls \`esp_ota_mark_app_valid_cancel_rollback()\`.

The guide attaches two conditions. The partition table must be \`ota_0\` + \`ota_1\` with **no factory or test app**, because those would be an unversioned way back. And on the original ESP32 the eFuse coding scheme must be "None".

There's one exception to "the floor moves at confirm". If \`otadata\` is still blank and a higher-versioned app was flashed over serial, the bootloader advances the eFuse immediately.

One more call is worth knowing. An updater can ask \`esp_efuse_check_secure_version(new_version)\` after receiving the first block of an image, and stop a doomed download before erasing anything.`,

    {
      t: 'worked',
      title: 'Budgeting a 4-bit anti-rollback field',
      problem: `A product runs on the ESP32-C2, whose anti-rollback eFuse field is 4 bits wide. Releases 1.0 to 1.2 shipped with \`secure_version\` 0, so no bits are set yet.

Six releases are planned for the next year: 1.3, 1.4, 1.5, 1.6, 1.7 and 1.8. Releases 1.4 and 1.7 fix security flaws; the others add features. A colleague proposes raising \`CONFIG_BOOTLOADER_APP_SECURE_VERSION\` with every release "to be safe". Work out whether that plan fits, and what to do instead.`,
      steps: [
        {
          ask: 'How many security versions can a 4-bit unary field record?',
          md: 'The value is the number of bits set, and each step burns one bit. With 4 bits the field can hold 0, 1, 2, 3 or 4, so the product has four increments for its whole life.',
        },
        {
          ask: "Where does the colleague's plan run out?",
          md: `One step per release gives 1.3 → 1, 1.4 → 2, 1.5 → 3, 1.6 → 4. The field is full after 1.6. Release 1.7, the one that fixes a real flaw, would need security version 5, which 4 bits cannot record. The range check in the version-check model above refuses such an image, so the plan leaves no protected step for the fix that needs one.`,
        },
        {
          ask: "What does the lesson's rule give instead?",
          md: `Increment only for releases that fix a security flaw: 1.3 → 0, 1.4 → 1, 1.5 → 1, 1.6 → 1, 1.7 → 2, 1.8 → 2. That uses 2 of the 4 steps and leaves 2 for flaws nobody has found yet.`,
        },
        {
          ask: 'How do you check each step before it reaches a customer unit?',
          md: `Make the security version a line on the release checklist ("reviewed and incremented if this release fixes a security flaw"). Install the release on a development unit first, let it confirm, read the field back with \`idf.py efuse-summary\`, and check that the previous security version is now refused. In the updater, call \`esp_efuse_check_secure_version(new_version)\` after the first block, so that an image the unit can't accept is stopped before anything is erased.`,
        },
      ],
      takeaway:
        'A unary field is a budget: count its bits, spend one per security fix and no more, and confirm on a development unit that each step lands where you planned. On a 4-bit field this decides whether the product can still be protected late in its life.',
    },

    {
      t: 'code',
      lang: 'c',
      status: 'idf-checked',
      caption:
        'How an app confirms or rejects itself as a trial image (ESP-IDF v6.1). Every call, type and constant was checked against esp_ota_ops.h in the v6.1 app_update component; the block was not compiled as a whole or run on a board. It only has an effect when CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE is set.',
      code: String.raw`#include "esp_ota_ops.h"
#include "esp_log.h"

static const char *TAG = "ota-confirm";

extern bool self_test_passed(void);   /* your product's own checks */

void confirm_running_image(void)
{
    const esp_partition_t *running = esp_ota_get_running_partition();
    esp_ota_img_states_t state;

    if (esp_ota_get_state_partition(running, &state) != ESP_OK) {
        return;                        /* e.g. factory app: nothing to confirm */
    }
    if (state == ESP_OTA_IMG_PENDING_VERIFY) {
        if (self_test_passed()) {
            ESP_LOGI(TAG, "self-test passed, keeping this image");
            esp_ota_mark_app_valid_cancel_rollback();
        } else {
            ESP_LOGE(TAG, "self-test failed, rolling back");
            esp_ota_mark_app_invalid_rollback_and_reboot();
        }
    }
}`,
      explain: [
        { lines: '10', md: 'This asks which partition the app that is running right now was loaded from.' },
        {
          lines: '16',
          md: 'Pending-verify is the "trial" state from the model above. The bootloader has booted this image once and is waiting for it to vouch for itself.',
        },
        {
          lines: '19',
          md: 'This records the image as valid in the OTA data partition. With anti-rollback enabled, it is also the point at which the stored secure version can advance, so call it only after the self-test.',
        },
        {
          lines: '22',
          md: 'This marks the image invalid and resets. The bootloader then selects the previous app. The call does not return.',
        },
      ],
    },

    {
      t: 'check',
      questions: [
        {
          q: 'An app with app rollback and anti-rollback enabled calls `esp_ota_mark_app_valid_cancel_rollback()` as the first line of `app_main`, before its self-test. Release 8 then fails to start its update client on one board revision. What happens to those boards?',
          kind: 'code',
          choices: [
            {
              t: 'They keep release 8, and its floor bars release 7',
              ok: true,
              why: 'The image confirmed itself before testing anything, so it is valid and the eFuse floor has advanced. The boards run an image that cannot take the next update, with no way back to the previous one.',
            },
            {
              t: 'The bootloader sees the failed self-test and boots release 7',
              why: 'The bootloader never sees a self-test result. It sees only the state in otadata, and the app already set that to valid.',
            },
            {
              t: 'They roll back at the next watchdog reset, as pending images do',
              why: 'Rollback on reset applies only while the image is pending-verify. Marking it valid ended that state on the first line of app_main.',
            },
          ],
        },
      ],
    },

    {
      t: 'worked',
      title: 'Taking anti-rollback from the bench to the first field update',
      problem: `You are preparing the first production build of a new ESP-IDF product with app rollback and anti-rollback enabled and \`secure_version\` 1. The development partition table has a factory app as well as \`ota_0\` and \`ota_1\`, and the bench team routinely flashes test builds over serial onto fresh boards. Plan the steps from the bench to the first field update so that no unit ends up with nothing it is allowed to run.`,
      steps: [
        {
          ask: 'What does the guide require of the partition table, and why?',
          md: `\`ota_0\` + \`ota_1\` with no factory or test app, because those would be an unversioned way back past the floor. On the original ESP32 the eFuse coding scheme must also be "None". Change the table in development builds first, and check on a development board that both OTA slots boot.`,
        },
        {
          ask: 'Which bench habit can move a floor by accident?',
          md: `The exception in the guide: if \`otadata\` is still blank and a higher-versioned app is flashed over serial, the bootloader advances the eFuse at once. A test build carrying, say, \`secure_version\` 3, flashed onto a fresh board, raises that board's floor to 3 immediately, and every release with a lower security version is refused on it from then on. Keep test builds at the release's security version, and label any board whose floor has moved.`,
        },
        {
          ask: 'What must the app do before it confirms itself?',
          md: `Run a self-test of what the next update needs: storage, the radio stack and the update client. Only then call \`esp_ota_mark_app_valid_cancel_rollback()\`, which is also the moment the eFuse floor can advance.`,
        },
        {
          ask: 'How do you prove the fallback before shipping?',
          md: `On a development unit: install a build that hangs during start-up and check that the watchdog resets it, the previous app boots, and the floor read back with \`idf.py efuse-summary\` has not moved. Cut power at each flash-operation boundary of an update. Finally install a good update, let it confirm, read the floor back as 1, and check that the previous version is refused.`,
        },
        {
          ask: 'How does the first field update go out?',
          md: `As a staged rollout, watching the confirm rate from trial boots. A unit that fails its trial falls back to the previous app with its floor unmoved, so pausing the rollout costs nothing on units that have not confirmed.`,
        },
      ],
      takeaway:
        'The floor moves only at confirm, so a release that fails its trial costs nothing as long as nothing raised the floor early: no factory partition, no high-versioned serial flash on a blank board, a self-test that covers the update path, and a staged rollout.',
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: anti-rollback eFuses',
      md: `Every step of the floor is an eFuse bit that can't be cleared, and the field is small (4 bits on the ESP32-C2). A floor raised too early leaves a unit with no image it is allowed to run, and a floor raised by a careless test build spends steps you can't get back. Enable anti-rollback on development units first. Keep test builds at the release's security version, don't flash a higher-versioned app over serial onto a board with blank \`otadata\` unless you mean to raise its floor, and read the field back after every confirm.`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      title: 'Common mistake: verifying after writing over the only image',
      md: 'Picture a single-slot updater that erases the application, writes the download in its place, and then checks the signature. If the check fails, or the download stops at 60%, there is no application left. The same mistake turns up in a smaller form too: acting on header fields (erasing "payload_len" bytes of flash) before the signature over that header has been verified.',
    },

    {
      t: 'callout',
      kind: 'decision',
      title: 'Design decision: A/B slots versus a single slot with a recovery loader',
      md: "**A/B slots** cost twice the application flash, and in return you get full-function fallback with no user action. **Single slot plus a small, immutable recovery loader** costs little flash. After a failed update the device is alive but can do nothing except accept another image, and that's acceptable only if someone or something will supply one. **Single slot with nothing** is not a design. For an unattended product such as the lock, choose A/B. The MSPM0L2228 secure-boot component in TI's SDK is sized on the same reasoning: its guide describes two roughly 110 kB image banks on the 256 kB device.",
    },

    `## How you detect a weak update path

Suppose you're handed an update mechanism to review. These are the things I'd look at:

- **Trace who can produce an acceptable image.** If the answer is "anyone who can compute a CRC", there's no authentication.
- **Look at what is signed.** Parse a release image and check whether the version and length fields are inside the signed range.
- **Find the floor.** Where is the minimum version stored? Can it be rewritten by reflashing? Is there one at all?
- **Read the updater for order of operations.** Erase before verify, and use of header fields before verification, both show up in a code review.
- **Try the negative cases on a development unit** (the list in the exercise below). The \`vuln-device\` simulator in this app has a deliberately weak updater, \`rollback-updater\`, to practise on.`,

    {
      t: 'exercise',
      prompt: `Write the verification test list for the lock's update mechanism: signed images, anti-rollback with an OTP floor, A/B slots with trial boot. Give at least eight tests with the expected observation for each. All run on development units.`,
      hints: [
        'Start from the threat table at the top of the lesson and write at least one test for each row.',
        'Include the positive path too, and the path where a good update is followed by confirmation.',
        'Power-fail is a whole family of tests, one for each point where power could go. How would you make that systematic?',
        `Don't forget the image that is validly signed but meant for different hardware.`,
      ],
      solution: `Each test is followed by what you should observe.

1. **Valid newer image:** it installs, boots on trial and confirms. The floor advances (read it back), and the device keeps booting after reset.
2. **Modified payload (one bit):** rejected before the slot is marked bootable. The running image is unaffected.
3. **Modified header (version or length field), signature unchanged:** rejected. This proves the header is signed.
4. **Signed with the development key on a production unit:** rejected.
5. **Older security version, correctly signed:** rejected with the rollback error code.
6. **Same security version:** accepted, because reinstalling is allowed.
7. **Version above the recordable range:** rejected.
8. **Image for another hardware revision:** rejected on product/hardware ID.
9. **Malformed lengths** (zero, huge, larger than the slot, larger than the file): rejected, with no crash and no flash erased. Run the parser under a fuzzer on a host build.
10. **Truncated download:** the slot is ignored and the previous image boots.
11. **Trial image that never confirms** (build one that hangs): the watchdog resets, the bootloader marks it bad, the previous image boots, and the floor has not moved.
12. **Power cut at every flash-operation boundary** during the write and during the slot switch: after each cut the device boots a valid image. Automate this on a simulated flash, and sample it on hardware with a switched supply.
13. **Flash rewritten between download and reboot:** the bootloader's own verification at boot refuses it.
14. **Repeated rejected updates:** the flash erase count does not grow (authentication happens before erase where the design allows), and the device stays responsive.`,
    },

    `## Harder application: when the adversary controls the channel completely

Here's a tougher case. Updates are delivered by a phone app over BLE, and the adversary controls a phone. They can't forge images, but four actions remain open to them:

- They can withhold updates so the device stays on a flawed version. The device can't detect this alone. The back end can notice devices that never report the new version.
- They can offer the device a genuine image for a sibling product. Signed header fields stop that.
- They can interrupt at the worst moment, repeatedly. Power-fail safety and authenticate-before-erase stop that turning into a brick or worn-out flash.
- They can replay an old "update available" message. The version floor makes it harmless.

Work through each one against your design, and write down which test in your list covers it.`,
  ],
  quiz: [
    {
      q: 'An update file for an old firmware version carries a valid vendor signature. Without anti-rollback, what does the device do when offered it?',
      kind: 'security',
      choices: [
        {
          t: 'Installs it: the signature proves who made it, not that it is current',
          ok: true,
          why: 'Being authentic and being current are two separate properties. The signature gives you the first. A version floor in monotonic storage gives you the second.',
        },
        {
          t: 'Rejects it, because vendor signatures carry an expiry date that the device checks',
          why: 'A raw signature carries no notion of time. Even if it did, most small devices have no trusted clock to check a date against.',
        },
        {
          t: 'Rejects it, because the hash differs from the installed image',
          why: `Every update differs from the installed image, good ones included. So a different hash can't be a reason to reject one.`,
        },
      ],
    },
    {
      q: 'Why must the anti-rollback floor be kept in OTP or equivalent monotonic storage and not in the normal flash configuration area?',
      kind: 'arch',
      choices: [
        {
          t: 'Whoever can rewrite flash to install an old image can rewrite the floor too',
          ok: true,
          why: 'The floor has to be at least as hard to change as the thing it guards. Storage that only goes one way gives you that.',
        },
        {
          t: 'Flash is too slow to read during boot, while an OTP word is read in a single cycle',
          why: `The bootloader already reads the whole application from flash at every boot, so read speed isn't the issue.`,
        },
        {
          t: 'OTP is larger than flash',
          why: `It's the other way round: OTP is far smaller. That is why the security version is kept separate from the release number.`,
        },
      ],
    },
    {
      q: "When should the floor be raised to the new image's security version?",
      kind: 'concept',
      choices: [
        {
          t: 'After the new image has booted, passed its self-test and confirmed itself',
          ok: true,
          why: 'Until then the previous image is the only one you know to be good, so it has to stay acceptable.',
        },
        {
          t: 'As soon as the download completes',
          why: `A downloaded image hasn't been shown to run yet. If you raise the floor here, a bad release has no fallback.`,
        },
        {
          t: 'When the signature verifies in the bootloader, before the first boot',
          why: `A valid signature shows the image is authentic. It doesn't show that the image works on this unit.`,
        },
      ],
    },
    {
      q: 'What is wrong with this bounds check on an untrusted 32-bit length?',
      code: 'uint32_t len = header->payload_len;          /* from the image */\nif (HDR_LEN + len + SIG_LEN <= SLOT_SIZE) {  /* all uint32_t */\n    flash_write(slot, payload, len);\n}',
      kind: 'code',
      choices: [
        {
          t: 'For len near 0xFFFFFFFF the sum wraps to a small value',
          ok: true,
          why: 'Unsigned arithmetic is modulo 2^32, so a sum that goes past the top starts again from zero. The fix is to keep the untrusted value alone on one side: len <= SLOT_SIZE - HDR_LEN - SIG_LEN.',
        },
        {
          t: '<= should be <, otherwise it is correct',
          why: `An image that exactly fills the slot is legitimate, so <= is right. The comparison operator isn't the flaw.`,
        },
        {
          t: 'uint32_t is too small to hold HDR_LEN + SLOT_SIZE for a large flash',
          why: "32 bits address 4 GiB, which is far more than a microcontroller slot. The type's range is big enough. The problem is in the arithmetic done on it.",
        },
      ],
    },
    {
      q: 'A new image is booted for the first time and hangs in an initialisation loop. In a correct A/B design, what brings the device back?',
      kind: 'arch',
      choices: [
        {
          t: 'The watchdog resets it; the bootloader sees the slot still on trial and boots the previous one',
          ok: true,
          why: 'The trial state survives the reset for exactly this purpose. The bootloader can see "did not confirm" without needing to know why.',
        },
        {
          t: 'The new image detects its own hang with a software timer and rolls itself back',
          why: `You can't rely on stuck code to run its own recovery. The decision has to be made by something outside the image that hung.`,
        },
        {
          t: 'Nothing; a user must re-flash it',
          why: `That's what happens with a single-slot design. Two slots and a trial state exist to avoid it.`,
        },
      ],
    },
    {
      q: 'Why does the bootloader verify the application signature at every boot when the updater already verified it at download?',
      kind: 'security',
      choices: [
        {
          t: 'Flash can be changed after the download check',
          ok: true,
          why: 'The two checks protect different things. Verifying at download protects the channel the image came through. Verifying at boot protects the storage it has been sitting in since.',
        },
        {
          t: 'Signatures decay and must be refreshed',
          why: 'A signature is a fixed value, and nothing about it changes with time.',
        },
        {
          t: 'It does not need to; the download check is enough and the boot check only adds delay',
          why: `This assumes nothing can alter flash between the two moments. That's false for an adversary with physical access.`,
        },
      ],
    },
  ],
};

const debugAndMemory: Lesson = {
  id: 'sec-a-debug-memory-protection',
  title: 'Debug port protection and memory protection',
  minutes: 60,
  summary:
    'How to close the doors that bypass every other mechanism, and how to limit what a bug in running firmware can reach.',
  skills: ['sec-a-debug-lock', 'sec-a-secure-c'],
  blocks: [
    `## Why debug access and memory protection matter

The earlier lessons gave you secure boot, encrypted flash and signed updates. All three share an assumption: that the only way to interact with the chip is through the firmware.

Until you lock the chip down, that assumption is false. The debug port is a second way in, and by design it has more authority than the firmware does. It can read and write any memory, set the program counter and single-step past any check. The ROM's serial download mode is a third way.

Until these are closed, the other mechanisms protect very little. For example, take a lock that has all three mechanisms and an open debug port. A probe connected to the four pads next to the microcontroller can halt the CPU and read the pairing key out of RAM.

The second half of this lesson deals with a different gap. Once the doors are closed, the remaining way in is a bug in the firmware itself. Memory protection decides how far such a bug reaches.`,

    `## Debug ports: what they are and how to close them

**What a debug port is.** JTAG and SWD are two interfaces that connect an external probe to the debug logic inside the CPU. Through that connection a host can halt the core, read and write registers and memory, program flash and set breakpoints. This is what you used in the debugging section of this course, and during development you can't do without it.

**What an open port allows on a shipped unit.** The same powers now belong to whoever holds the unit. They can:

- read firmware and keys from flash and RAM;
- change variables such as an "authenticated" flag;
- skip a check by moving the program counter;
- reprogram flash without going through the update mechanism.

**The options for production.** Chips give you several ways to deal with this. Here they are from weakest to strongest:

| Option | How it works | Trade-off |
|---|---|---|
| Leave the header unpopulated | Pads are still there | No protection; pads are found in minutes |
| Firmware reconfigures the debug pins as GPIO | Port unavailable once the app runs | The probe can connect under reset, before that code runs |
| Password or challenge-response authenticated debug | The chip keeps the port closed until the probe presents a secret | Allows failure analysis of returns; the secret must be per-device and well guarded |
| Disabled in OTP or boot configuration, reversible only by mass erase | Access can be restored, but everything is erased first | Good default for many products: service is possible, secrets are not exposed |
| Permanently disabled | An OTP bit removes the port for good | Strongest; no failure analysis ever, and no recovery from mistakes |

**On the hardware in this course.** Let's see which of those rows each chip family actually offers.

- **ESP32 family** (ESP-IDF v6.1 security guide and eFuse tables). Both doors are closed by eFuses. The names differ per chip, so read the result back with \`idf.py efuse-summary\`.
  - *JTAG.* The guide states that the JTAG interface "stays disabled if any of the security features are enabled". The eFuse is \`JTAG_DISABLE\` on the original ESP32. Newer chips have \`DIS_PAD_JTAG\` for the pins and, where there is a built-in USB Serial/JTAG controller, \`DIS_USB_JTAG\` for that second path. Chips with the HMAC peripheral also have a *soft* disable (\`SOFT_DIS_JTAG\`) that can be re-enabled by presenting a secret key. That's the "authenticated debug" row of the table.
  - *ROM download mode.* The build option \`CONFIG_SECURE_UART_ROM_DL_MODE\` gives you three choices. The first is leaving download mode enabled, which the guide says "should not be enabled for production". The second is permanently disabling it (\`UART_DOWNLOAD_DIS\` on the ESP32, \`DIS_DOWNLOAD_MODE\` on newer chips), after which esptool and espefuse no longer work on the unit. The third, on every chip except the original ESP32, is switching permanently to **Secure Download Mode** (\`ENABLE_SECURITY_DOWNLOAD\`). Secure Download Mode keeps only a few commands: updating the SPI configuration, changing baud rate, a basic flash write, and \`get-security-info\`, which returns a summary of the enabled security features. It cannot read memory or run downloaded code.
  - *Original ESP32 before chip revision v3.0.* The download-mode eFuse is valid only from v3.0, and the option above isn't even offered for older revisions. On those chips the ROM loader can't be switched off. What you have instead is flash encryption's download-mode eFuses, which limit what the loader can do. This is one more reason the security guides steer new designs to v3.0 or later.
- **MSPM0L2228.** This chip keeps its lockdown settings in the NONMAIN boot configuration (BCR). The SDK's \`boot_config.h\` exposes these settings:
  - debug access *enabled*, *enabled with password* or *disabled*;
  - SWD port enable or disable;
  - a TI failure-analysis enable;
  - mass erase and factory reset, each as *enabled*, *password* or *disabled*;
  - BSL (bootstrap loader) invocation and mode settings;
  - static write protection of NONMAIN itself.

  The technical reference manual (SLAU847F, sections 1.4.2 and 1.4.3) gives the semantics. There are three SWD security levels. Level 0 is no restrictions, and it's the factory default. Level 1 is custom, with debug, mass erase and factory reset each enabled, password-protected (128-bit passwords) or disabled. Level 2 is the SW-DP fully disabled.

  The BSL uses UART or I2C, is enabled by default and always requires a 256-bit password. Static write protection stops application code and the BSL from modifying protected sectors, but an SWD mass erase or factory reset **overrides** it unless those commands are password-protected or disabled. Critical fields are matched as 16-bit patterns, so a single flipped bit falls to the most secure state.
- **MAX78000.** This course has not verified its debug-lock options: Analog Devices' datasheet and user guide could not be read when the facts were checked. See the device's security chapter in the user guide. What is verified, from MITRE's 2025 rules, is that the chip has a serial boot ROM interface, entered by holding the UART0 RX and SWDCLK pads low at power-up.`,

    {
      t: 'callout',
      kind: 'hw',
      md: `The MAX78000FTHR has an on-board debug adapter that appears as a DAPLink drive, and TI's LP-MSPM0L2228 LaunchPad has an XDS110 probe on board. On a board like that the debugger is permanently attached. The 2026 eCTF board (the custom MSP-LITO-L2228) is different. It has no probe, and an external XDS110 is wired to its debug pins with jumpers, so anyone holding the board can do the same. Either way, when you ask "is debug locked?", you're asking about the target chip's configuration. Whether a header is fitted doesn't answer it.`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'An MSPM0L2228 is set to SWD security level 1 with debug disabled, mass erase and factory reset enabled without a password, and static write protection on the sectors that hold the keys. What can someone with a probe do?',
          kind: 'security',
          choices: [
            {
              t: 'Erase the keys, but not read them',
              ok: true,
              why: 'An SWD mass erase or factory reset overrides static write protection unless those commands are password-protected or disabled. With debug disabled there is no read path, so the only route back destroys the secrets.',
            },
            {
              t: 'Nothing, because static write protection also blocks mass erase',
              why: 'Static write protection stops application code and the BSL. The TRM says an SWD mass erase or factory reset overrides it unless those commands are themselves locked.',
            },
            {
              t: 'Read the keys, since level 1 leaves debug reads open',
              why: 'Level 1 is the custom level: each of debug, mass erase and factory reset is set separately. Here debug was set to disabled.',
            },
            {
              t: 'Unlock debug with the 128-bit password that level 1 sets',
              why: 'A password applies only to an item set to password-protected. Debug in this configuration is disabled, so there is no password to present.',
            },
          ],
        },
        {
          q: 'Production ESP32-S3 units must still be able to report their security state over serial, but the ROM loader must not read memory or run downloaded code. Which download-mode choice fits?',
          kind: 'arch',
          choices: [
            {
              t: 'Secure Download Mode',
              ok: true,
              why: 'It keeps a few commands, including get-security-info, and it cannot read memory or run downloaded code.',
            },
            {
              t: 'Download mode left enabled, with JTAG disabled',
              why: 'Closing JTAG leaves the ROM loader with its full command set, and the guide says the enabled setting should not be used for production.',
            },
            {
              t: 'Download mode permanently disabled',
              why: 'After this, esptool and espefuse no longer work on the unit, so nothing on the serial port can report the security state.',
            },
          ],
        },
      ],
    },

    `## ROM download modes and factory bootloaders

The debug port was the second door. Now the third. Most microcontrollers have code in ROM that can program flash over UART or USB when a pin is held at reset.

On ESP32 chips this is the serial download mode, entered through the boot strapping pin (GPIO0 on the original ESP32). On MSPM0 it's the BSL, which uses UART or I2C and always asks for a 256-bit password (TRM SLAU847F, section 1.4.3).

Why is it there at all? So that a blank chip can be programmed. And because it isn't part of your firmware, nothing in your firmware guards it.

For production, the ROM loader must be dealt with in one of three ways, using whatever the chip provides: disabled, restricted to a mode that can't read memory or load arbitrary code, or protected by a password. Once that's done, the update mechanism from the previous lesson is the only way to change the firmware.`,

    `## Read-out protection

Many microcontroller families offer a setting that controls what the debug port and factory bootloader may do with flash. This is called **read-out protection**.

It usually comes as a small number of levels: fully open; flash not readable from outside, with mass erase as the only way to regain access; and permanently locked. The names, the number of levels, and whether the strongest is reversible all vary by vendor. Read-out protection settings and debug-disable settings are sometimes one mechanism and sometimes two, so check both.

There's one general idea to carry between chips: **the route back to an open device must pass through erasing the secrets.**`,

    {
      t: 'predict',
      q: 'A product disables SWD by having the application write a register that turns the SWD pins into GPIO, as its first statement in main(). An adversary has physical access. What is the weakness?',
      choices: [
        {
          t: 'A probe can connect under reset and halt the core before main() runs',
          ok: true,
          why: "Anything application code does takes effect only after that code has run. The debug logic is usable from the reset state unless the chip's own boot configuration disables it.",
        },
        {
          t: 'None: once the pins are reassigned as GPIO the probe has nothing left to talk to',
          why: `That's true only once the reassignment has executed. There's a window between reset and that statement.`,
        },
        {
          t: 'The pins can be changed back by sending the right UART command',
          why: `There's no such general command. The weakness here is about timing at reset. It has nothing to do with another interface.`,
        },
      ],
      reveal:
        'Lockdown has to live somewhere it takes effect before any code runs. That means OTP or boot configuration memory that the chip evaluates at reset.',
    },

    {
      t: 'figure',
      caption:
        'Two places to put a debug lock, on the same time line from reset. A lock in OTP or boot configuration is in force before any code runs; a lock written by main() leaves a window for a probe connecting under reset. Illustrative, not to scale.',
      svg: `<svg viewBox="0 0 700 250" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs><marker id="seca2-db-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="currentColor"/></marker></defs>
  <text x="30" y="40" fill="currentColor">Lock held in OTP or boot configuration</text>
  <rect x="30" y="50" width="650" height="36" rx="4" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="355" y="73" text-anchor="middle" fill="currentColor">debug closed from reset onward</text>
  <text x="30" y="122" fill="currentColor">Lock written by the first line of main()</text>
  <rect x="30" y="132" width="400" height="36" rx="4" fill="var(--bad-soft)" stroke="currentColor"/>
  <text x="230" y="155" text-anchor="middle" fill="currentColor">window: a probe can connect and halt</text>
  <rect x="430" y="132" width="250" height="36" rx="4" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="555" y="155" text-anchor="middle" fill="currentColor">closed</text>
  <line x1="30" y1="195" x2="685" y2="195" stroke="currentColor" stroke-width="1.5" marker-end="url(#seca2-db-arrow)"/>
  <line x1="30" y1="188" x2="30" y2="202" stroke="currentColor" stroke-width="1.5"/>
  <line x1="430" y1="188" x2="430" y2="202" stroke="currentColor" stroke-width="1.5"/>
  <text x="30" y="224" fill="var(--muted)">reset released</text>
  <text x="430" y="224" text-anchor="middle" fill="var(--muted)">main() runs</text>
  <text x="680" y="224" text-anchor="end" fill="var(--muted)">time</text>
</svg>`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      title: 'Common mistake: locking the prototype you still need',
      md: 'Here is how it goes wrong. Someone tests the production lock sequence on the only board with the new sensor fitted, and the setting was the permanent one. To avoid that, keep lockdown out of ordinary builds and make it a separate, deliberate provisioning step. Label locked boards. Practise on boards you can lose, and prefer the "mass erase to unlock" setting until the very last stage of validation.',
    },

    {
      t: 'callout',
      kind: 'decision',
      title: 'Design decision: permanent disable or erase-to-unlock',
      md: '**Erase-to-unlock** keeps secrets safe, because they are destroyed on unlock. It also lets a unit be reprogrammed and reused, so mistakes in the factory are recoverable. It has a limit: after the erase an adversary can load their own code onto genuine hardware. So if running foreign code on your hardware matters, you must combine it with secure boot. **Permanent disable** removes that path, and with it all failure analysis. A field return that will not boot can never be examined. **Authenticated debug** suits products where returns analysis is essential, and the cost is managing per-device unlock secrets. For the lock, I would choose erase-to-unlock plus secure boot during pilot production, and a recorded decision about whether to go permanent for volume.',
    },

    {
      t: 'worked',
      title: 'Bringing up MSPM0L2228 lockdown without losing a board',
      problem: `You have three LP-MSPM0L2228 LaunchPads, all at the factory default (SWD security level 0). The target configuration is SWD level 1 with debug disabled and mass erase enabled, followed by static write protection of NONMAIN. Plan the bench order so that you find any mistake while a board can still be recovered.`,
      steps: [
        {
          ask: 'Which settings could leave a board you can never change again?',
          md: `Anything that removes every way back: level 2 (the SW-DP fully disabled), or debug, mass erase and factory reset all disabled at level 1. Static write protection of NONMAIN stops application code and the BSL from changing the configuration you wrote. Treat these as having no way back unless the TRM (SLAU847F, sections 1.4.2 and 1.4.3) tells you otherwise for your exact configuration.`,
        },
        {
          ask: 'Why can a typing mistake in a BCR value be worse than a wrong choice?',
          md: `Critical fields are matched as 16-bit patterns, and a value that matches no pattern falls to the most secure state. A hand-edited value with one wrong bit locks the field down when you meant to leave it open. Generate the values from the SDK's \`boot_config.h\` settings, never by hand, and compare the NONMAIN contents of the image with your specification before you program anything.`,
        },
        {
          ask: 'What do you prove on the first board?',
          md: `Program level 1 with debug disabled and mass erase enabled, and nothing else. Power-cycle, then try to attach a probe, including with reset held: it must fail. Then run a mass erase and confirm the board comes back erased and programmable. You now know the recovery path works on this part with your own tools.`,
        },
        {
          ask: 'When does NONMAIN write protection go on, and on which board?',
          md: `Last, and first on the second board. Read the configuration back, compare it with the specification, and only then apply the write protection. Repeat the attach attempt and the recovery test. If anything behaves differently from what you expected, stop and reread the TRM before you touch the third board.`,
        },
        {
          ask: 'What goes into the factory script?',
          md: `Exactly the sequence you proved: program and verify the firmware, provision keys, run the functional test, write the debug and erase settings, read them back and compare, apply write protection last, then power-cycle and check that a probe attach fails. Label every locked board, and keep one unlocked board as a reference.`,
        },
      ],
      takeaway:
        'Prove the recovery path on a board you can lose before you apply any setting that might remove it, generate configuration values from the SDK, and apply the setting that freezes the rest last. The order carries over to any chip with one-way lockdown.',
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: applying debug lockdown',
      md: `Lockdown settings are written to OTP or boot configuration, and several are one-way: a permanent debug disable, and on ESP32 chips eFuses such as \`DIS_DOWNLOAD_MODE\`, after which esptool and espefuse no longer work on the unit. Remember too that on ESP32 chips JTAG stays disabled once any of the security features is enabled, so finish the debugging you need before then. On the MSPM0, a corrupted BCR field falls to the most secure state. Rehearse on a development board you can lose, prove erase-to-unlock works before anything stronger, read every setting back before you power-cycle, and apply the step that freezes the configuration last.`,
    },

    `## How you detect an open door

Do these checks only on units you own or are authorised to assess:

- **Inspect the board.** Look for unpopulated headers, test pads in a row near the MCU, and pads labelled TX/RX/SWD/TCK. The datasheet pinout tells you which pins carry debug and boot functions, so follow them.
- **Try to attach** a probe to a production-configured unit, including with reset held. The result you should expect is failure to connect or failure to read.
- **Try the ROM loader.** Hold the boot pin at reset and see what answers on the UART or USB.
- **Read the configuration** from a unit through the vendor tool and compare it with the specification.
- **Watch the console** from power-on. A shell prompt, a boot menu with a timeout, or verbose logs are all findings.`,

    `## Memory protection: limiting what a bug can do

Now assume the doors are shut and the firmware has a flaw, for instance a parser that writes one buffer too far. How much damage can that one flaw do?

On a bare microcontroller with no protection, the answer is all of it. Every byte of RAM, every peripheral and every flash-control register is reachable from every line of code. One bug owns the device.

The [[MPU]], or memory protection unit, changes that. It sits between the CPU and the bus and checks each access against a table of regions. Each region has a base, a size and attributes: readable or not, writable or not, executable or not, and whether unprivileged code may use it. An access that breaks the rules doesn't happen. The CPU takes a fault exception instead.

### The MPUs on this course's Arm cores

Both Arm cores in this course have one: the MAX78000's Cortex-M4 and the MSPM0L2228's Cortex-M0+ report an MPU as present in their device headers. Whether an MPU is fitted, and with how many regions, is the chip designer's choice. The \`DREGION\` field of the \`MPU_TYPE\` register tells you, and on both of these cores the answer is 0 or 8.

Both cores use the same register set (\`RNR\`, \`RBAR\`, \`RASR\`) and the same rules: a region's size is a power of two, its base is aligned to its size, and where regions overlap the highest-numbered one wins.

There are two differences to remember:

- **Smallest region.** It's **32 bytes on ARMv7-M (Cortex-M4) but 256 bytes on ARMv6-M (Cortex-M0+)**. So a 32-byte stack guard like the one below has to become a 256-byte one on the MSPM0.
- **The fault you get.** Cortex-M4 (ARMv7-M) has a dedicated MemManage fault with status and address registers. Cortex-M0+ (ARMv6-M) has no separate MemManage exception, so an MPU violation arrives as a HardFault.

### Privilege separation

The MPU's attributes mentioned "unprivileged code", so let's see what that means. Cortex-M has two privilege levels in thread mode. **Privileged** code can change the MPU, mask interrupts and reach system registers. **Unprivileged** code can't.

The \`CONTROL\` register's \`nPRIV\` bit drops thread mode to unprivileged, and the only way back up is through an exception. When unprivileged code needs something done for it, it asks with the \`SVC\` instruction, which enters a privileged handler at a fixed entry point.

That gives you a structure: a small privileged core (boot, key handling, flash writes, MPU setup) and a larger unprivileged application (protocol parsing, user interface). The SVC handler is a trust boundary inside the chip. It must validate every argument it's given, pointers and lengths especially. An RTOS with MPU support applies the same idea per task.

### Execute-never and W^X

A classic way to exploit an overflow is to place bytes in a buffer and get the CPU to execute them. The defence is to mark RAM [[Execute-never]]. Then the first instruction fetch from the buffer faults.

The general rule is [[W^X]]: no region is both writable and executable. Flash is executable and, in normal operation, not writable. RAM and peripherals are writable and never executable.

### Stack protection

There are two measures here, and they're independent of each other:

- **A guard region below the stack.** The stack grows downward. Place a small MPU region with no access permissions at the stack limit. A stack overflow (too much recursion, too large a local array) then causes an immediate fault, where otherwise it would silently overwrite whatever lies beneath.
- **A [[Stack canary]].** Building with \`-fstack-protector-strong\` makes the compiler place a guard value between local arrays and the saved return address in functions that have such arrays, and check it before return. If the value changed, the function calls \`__stack_chk_fail\` and never returns through the corrupted frame. On bare metal you supply two things yourself: \`__stack_chk_guard\`, initialised from the TRNG early in boot, and \`__stack_chk_fail\`, which should log and reset.

The \`stack-smash\` tool in the other half of this section lets you see an overflow with and without a canary.`,

    {
      t: 'code',
      lang: 'c',
      status: 'reviewed',
      caption:
        'ARMv7-M MPU setup on a Cortex-M4 using CMSIS register names. It makes RAM execute-never and flash read-only, and adds a no-access stack guard. Written against the Arm documentation and CMSIS core header; not compiled or run on a board here. The addresses and sizes are placeholders, so take yours from your linker script.',
      code: String.raw`#include "core_cm4.h"   /* normally pulled in by the device header */

/* RASR SIZE field: region is 2^(SIZE+1) bytes. 4 -> 32 B, 16 -> 128 KiB, 18 -> 512 KiB */
#define RASR_SIZE(n)   ((uint32_t)(n) << MPU_RASR_SIZE_Pos)
#define AP_NONE        (0x0u << MPU_RASR_AP_Pos)   /* no access at all            */
#define AP_RW          (0x3u << MPU_RASR_AP_Pos)   /* read/write, any privilege   */
#define AP_RO          (0x6u << MPU_RASR_AP_Pos)   /* read-only, any privilege    */

extern uint32_t __stack_limit;   /* lowest address of the stack, from the linker script */

static void region(uint32_t n, uint32_t base, uint32_t attr)
{
    MPU->RNR  = n;                               /* select region n            */
    MPU->RBAR = base;                            /* base, aligned to its size  */
    MPU->RASR = attr | MPU_RASR_ENABLE_Msk;      /* attributes + enable        */
}

void mpu_setup(void)
{
    __disable_irq();
    MPU->CTRL = 0;                                             /* off while editing */

    region(0, 0x10000000u, AP_RO | RASR_SIZE(18));             /* flash: RO, executable   */
    region(1, 0x20000000u, AP_RW | MPU_RASR_XN_Msk | RASR_SIZE(16)); /* RAM: RW, never executed */
    region(2, (uint32_t)&__stack_limit, AP_NONE | MPU_RASR_XN_Msk | RASR_SIZE(4)); /* guard */

    SCB->SHCSR |= SCB_SHCSR_MEMFAULTENA_Msk;                   /* MemManage as its own fault */
    MPU->CTRL = MPU_CTRL_ENABLE_Msk | MPU_CTRL_PRIVDEFENA_Msk; /* on; privileged default map */
    __DSB(); __ISB();                                          /* take effect before continuing */
    __enable_irq();
}`,
      explain: [
        {
          lines: '11-16',
          md: 'You program the ARMv7-M MPU one region at a time: select the region with `RNR`, then write its base and attributes. A region must be a power of two in size and aligned to that size.',
        },
        {
          lines: '23',
          md: "Through this mapping flash is readable and executable but not writable. The base and size shown match the MAX78000's flash (512 KB at `0x10000000`). Use your own part's values.",
        },
        {
          lines: '24',
          md: '`XN` is set on all of RAM, so data there can be read and written but never fetched as instructions. If your project runs any function from RAM, that function needs its own small executable, non-writable region.',
        },
        {
          lines: '25',
          md: 'Higher-numbered regions take priority where they overlap. So this 32-byte no-access region wins over the RAM region and traps the first write below the stack limit. The linker script must align `__stack_limit` to 32 bytes. There is one trap to know about. If the *main* stack is the one that overflows, the processor cannot push the exception frame either. A handler that then uses the stack faults again and ends in HardFault or lockup. A robust fault handler starts in assembly by pointing the stack pointer at a small reserved area before it calls any C.',
        },
        {
          lines: '27',
          md: 'Without this line the violation escalates to HardFault. With it, the MemManage handler can read `CFSR` and `MMFAR` to report what was accessed.',
        },
        {
          lines: '28',
          md: '`PRIVDEFENA` keeps the default memory map available to privileged code for anything not covered by a region (peripherals, system space). Unprivileged code gets only what the regions grant.',
        },
      ],
    },

    {
      t: 'figure',
      caption:
        'The three regions set up by the code above. Region 2 overlaps the bottom of region 1 and wins because it has the higher number. The addresses are the placeholders from the code, and sizes are not to scale.',
      svg: `<svg viewBox="0 0 700 270" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <text x="140" y="30" text-anchor="middle" fill="var(--muted)">flash</text>
  <rect x="40" y="40" width="200" height="190" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="140" y="110" text-anchor="middle" fill="currentColor">region 0</text>
  <text x="140" y="134" text-anchor="middle" fill="currentColor">base 0x10000000, 512 KiB</text>
  <text x="140" y="158" text-anchor="middle" fill="currentColor">read-only, executable</text>
  <text x="430" y="30" text-anchor="middle" fill="var(--muted)">RAM</text>
  <rect x="330" y="40" width="200" height="190" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="430" y="80" text-anchor="middle" fill="currentColor">region 1</text>
  <text x="430" y="104" text-anchor="middle" fill="currentColor">base 0x20000000, 128 KiB</text>
  <text x="430" y="128" text-anchor="middle" fill="currentColor">read/write, XN</text>
  <text x="430" y="160" text-anchor="middle" fill="var(--muted)">stack grows down</text>
  <rect x="330" y="180" width="200" height="34" fill="var(--bad-soft)" stroke="currentColor"/>
  <text x="430" y="202" text-anchor="middle" fill="currentColor">region 2: guard</text>
  <text x="545" y="180" fill="currentColor">32 B at __stack_limit</text>
  <text x="545" y="200" fill="currentColor">no access; beats</text>
  <text x="545" y="220" fill="currentColor">region 1</text>
  <text x="350" y="258" text-anchor="middle" fill="var(--muted)">higher addresses at the top of each column</text>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'A project runs one flash-erase routine from RAM. After you add region 1 from the code above, what happens the first time that routine is called?',
          kind: 'code',
          choices: [
            {
              t: 'It faults on its first instruction fetch',
              ok: true,
              why: 'Region 1 marks all of RAM execute-never, and the check is made at every fetch. That routine needs its own small executable, non-writable region.',
            },
            {
              t: 'It runs, because privileged code is exempt from XN',
              why: 'PRIVDEFENA gives privileged code the default map only where no region applies. RAM is covered by region 1, so its execute-never attribute applies.',
            },
            {
              t: 'It runs, because it was copied to RAM before the MPU was on',
              why: 'When the code was copied does not matter. The MPU checks each instruction fetch as it happens, against the regions in force at that moment.',
            },
          ],
        },
      ],
    },

    {
      t: 'worked',
      title: 'Porting the stack guard to a Cortex-M0+',
      problem: `You are porting the stack guard from the Cortex-M4 code above to the MSPM0L2228's Cortex-M0+, which uses the same \`RNR\`/\`RBAR\`/\`RASR\` registers and the same rule that a region is 2^(SIZE+1) bytes. Your linker map (an example value) puts \`__stack_limit\` at \`0x20001F40\`, and the stack reservation is 2 KiB, all of which you want to stay usable. Choose the guard's size and \`SIZE\` value, check its alignment, and decide what to change.`,
      steps: [
        {
          ask: 'How big must the guard be on this core, and what SIZE value encodes it?',
          md: 'The smallest region on ARMv6-M is 256 bytes. 256 = 2^8, so SIZE + 1 = 8 and SIZE = 7. The M4 code uses SIZE 4, which is 2^5 = 32 bytes, below the M0+ minimum.',
        },
        {
          ask: 'Can the guard region start at 0x20001F40?',
          md: 'A region base must be aligned to its size. 0x20001F40 mod 0x100 = 0x40, that is 64 bytes past a 256-byte boundary, so it cannot.',
        },
        {
          ask: 'What goes wrong if you round the base down or up instead?',
          md: `Rounding down to \`0x20001F00\` makes the guard cover \`0x20001F00\` to \`0x20001FFF\`. The 64 bytes from \`0x20001F00\` to \`0x20001F3F\` lie below the stack and belong to whatever the linker put there, so the next ordinary access to that data faults.

Rounding up to \`0x20002000\` puts the guard at \`0x20002000\` to \`0x200020FF\`, inside the stack. The 192 bytes from \`0x20001F40\` to \`0x20001FFF\` sit below the guard, unused, and the usable stack shrinks by 192 + 256 = 448 bytes.`,
        },
        {
          ask: 'What is the clean fix?',
          md: 'Align `__stack_limit` to 256 bytes in the linker script and grow the stack reservation by 256 bytes, to 2048 + 256 = 2304 bytes. The guard then sits on its own 256 bytes at an aligned base, and 2 KiB stays usable above it.',
        },
        {
          ask: 'How do you test it without risking the board?',
          md: 'In a test build on an unlocked development board, recurse until the stack reaches the guard. On the M0+ the violation arrives as a HardFault, so check that your fault handler records the address without relying on the stack that just overflowed. Do this before any debug lockdown, so that a wrong region can still be fixed by reflashing through the probe.',
        },
      ],
      takeaway:
        'A region must be a power of two and aligned to its own size, and the minimum depends on the core: 32 bytes on ARMv7-M, 256 on ARMv6-M. Fix alignment in the linker script, not by moving the base, and test the guard while the debug port is still open.',
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: turning on the MPU',
      md: `A wrong region does no permanent harm, because your own code writes the MPU at every boot, but it can fault on every start-up, and then the only way to load a fixed image is the probe or the loader. So bring the MPU up before any debug lockdown, on a development board, in a test build with a fault handler that records the fault type and address. Add one region at a time and check the board still boots after each, and give any routine that really runs from RAM its own executable region before you mark the rest of RAM execute-never.`,
    },

    `## A bounds-checking exercise

Memory protection contains damage after something has gone wrong. It doesn't replace the length check that should have prevented the overflow in the first place.

The frame handler below has the classic flaw: it trusts a length byte from the wire. A 9-byte name overruns an 8-byte buffer and lands on the flag stored next to it.`,

    {
      t: 'widget',
      name: 'c-lab',
      title: 'Exercise: length-check a frame before copying',
      props: {
        title: 'Length-checked frame handler',
        prompt: `\`handle()\` copies a name from a received frame into \`s.name\` (8 bytes), which sits directly before \`s.authorised\` in memory. Run it first: the frame \`big\` sets \`authorised\` to 1 without any authorisation logic running.

Add checks so that \`handle()\` returns -1 and copies nothing when

1. the frame is too short to contain the type and length bytes,
2. the length byte claims more name bytes than were actually received (\`avail\`), or
3. the name does not fit in \`s.name\`.

Reject oversized input; do not truncate it. The valid frame must still return 0.

Runs on the Bench-MCU simulator, where the out-of-bounds write really does overwrite the neighbouring field.`,
        starter: CLAB_LEN_STARTER,
        solution: CLAB_LEN_SOLUTION,
        tests: [
          {
            name: 'valid frame accepted, three malformed frames rejected, flag untouched',
            stdout: 'ok=0 big=-1 lies=-1 tiny=-1 authorised=0\n',
          },
        ],
        hints: [
          'Check `avail` before reading `frame[1]`: with a 1-byte frame that read is already out of bounds.',
          'There are two different limits: how many bytes arrived, and how many bytes the destination holds.',
          'Write the comparison so the untrusted length is alone on one side: `len > avail - 2` is safe once you know `avail >= 2`.',
          '`if (avail < 2) return -1; size_t len = frame[1]; if (len > avail - 2) return -1; if (len > sizeof s.name) return -1;`',
        ],
        explain:
          'Three checks, each answering a different question: is the header there, does the frame contain what it claims, does it fit where it is going. With an MPU and a canary a missed check becomes a fault and a reset; with the checks, the malformed frame is simply refused.',
      },
    },

    `## Verifying the lockdown and the memory protection

As with the earlier mechanisms, you don't take any of this on trust. You test it, and each test below comes with the result you should see.

**Debug and download lockdown** (production-configured test units):
1. Probe attach fails or cannot read memory, including when connecting under reset.
2. The ROM loader does not accept a connection, or accepts only what the restricted mode allows.
3. Configuration read-back matches the specification for every unit in the factory test.
4. If erase-to-unlock is used: after unlocking, the unit contains no secrets (dump and search), and with secure boot it refuses unsigned code.

**Memory protection** (deliberate violations in a test build):
1. Write to a flash address through a pointer: fault.
2. Copy a few instructions into a RAM buffer and call it: fault on the first fetch.
3. Recurse until the stack reaches the guard: fault at the guard, not corruption below it.
4. From unprivileged code, write an MPU or system control register, and read privileged RAM: fault.
5. Overflow a local buffer in a function built with the stack protector: \`__stack_chk_fail\` is called.
6. Pass an SVC a pointer into privileged memory: the handler rejects it.

It helps to have a fault handler that records the fault type, the address and the stacked program counter. With that in place, each of these tests becomes a one-line pass or fail.`,

    {
      t: 'exercise',
      prompt: `You are writing the production lockdown specification for the lock on a microcontroller that offers: debug *enabled / password / disabled*, mass erase *enabled / password / disabled*, a ROM serial loader that can be *enabled / disabled*, and write protection of the configuration memory itself.

Choose a setting for each, explain the reason in one sentence, give the order in which the factory applies them, and state how a field-return unit would be analysed.`,
      hints: [
        'Start from the threat. What must an adversary with a probe not be able to do?',
        'Suppose both debug and mass erase are disabled and the configuration is write-protected. What can you never do again?',
        'One of the settings has to be applied last. Which one, and why?',
        'For returns, ask whether it is acceptable that analysis destroys the secrets on the unit.',
      ],
      solution: `Here's one specification you could defend:

- **Debug: disabled.** A password-protected port is only as strong as the handling of the password. For a lock, that means no debug in the field.
- **Mass erase: enabled (or password).** This is the recovery path. Erase destroys the pairing key and application, so it exposes no secrets, and secure boot means erased hardware still only runs signed firmware.
- **ROM serial loader: disabled.** The signed OTA path is then the only way to change firmware.
- **Configuration write protection: enabled, last.** This is so that running code can't revert the settings above.

**Order in the factory:**

1. Program and verify the firmware.
2. Provision keys and verify them by use.
3. Run the functional test.
4. Write the debug, loader and erase settings.
5. Read them back and compare.
6. Apply configuration write protection.
7. Power-cycle and run the end-of-line check, including a probe-attach attempt that must fail.

**Field returns:** first read the unit's self-reported fault log through its normal authenticated interface. If you need more, mass-erase, which restores debug access on an empty device, and then load diagnostic firmware (signed) to test the hardware. Data and keys from the field are gone by design, so state that in the service procedure.

The answer depends on the threat model. If it had required that nobody can ever load other code even after erase, and the chip had no secure boot, the answer would shift to mass erase disabled, accepting no failure analysis.`,
    },

    `## Harder application: partitioning a design

The 2026 eCTF reference design holds files with per-group permissions behind a PIN. It talks to a host over one UART and to another HSM over a second.

Sketch a privilege split for a design of that shape on a Cortex-M0+ with an MPU. Decide which code is privileged and which isn't, what each side's regions are, and what the call interface between them looks like.

Here's a useful test of your sketch. Suppose the UART command parser were completely controlled by an adversary. List exactly what memory it could read and write, and what requests it could make. If the list includes the key material or raw flash writes, move the boundary.

This is a course exercise, not official competition guidance.`,
  ],
  quiz: [
    {
      q: 'Why does an open debug port undermine secure boot and flash encryption?',
      kind: 'security',
      choices: [
        {
          t: 'It reads and writes memory and CPU state directly, bypassing the firmware',
          ok: true,
          why: 'Secure boot constrains what gets loaded, and flash encryption constrains what is stored. A debugger works underneath both of them, on the running system.',
        },
        {
          t: 'It slows signature verification enough to cause time-outs, so the boot check is skipped',
          why: 'With no probe attached, the port has no effect on how fast verification runs.',
        },
        {
          t: 'It does not; those mechanisms also encrypt debug traffic',
          why: 'Debug protocols carry register and memory values unencrypted. Nothing in secure boot or flash encryption changes that.',
        },
      ],
    },
    {
      q: 'The MSPM0L2228 boot configuration offers debug access as enabled, enabled with password, or disabled, and mass erase as enabled, password, or disabled. Which pair keeps a recovery path while protecting secrets?',
      kind: 'arch',
      choices: [
        {
          t: 'Debug disabled, mass erase enabled or password-protected',
          ok: true,
          why: 'The only way to regain access is to erase, and erasing destroys the secrets first. So you keep both recovery and confidentiality.',
        },
        {
          t: 'Debug enabled, mass erase disabled, header unpopulated',
          why: 'This gets it backwards twice. Anyone with a probe still has full memory access, and you have given up the ability to wipe the device.',
        },
        {
          t: 'Debug disabled, mass erase disabled',
          why: 'The secrets are protected, but there is no way back from a mistake and no route for service. This is the permanent option, and the question asked for a recoverable one.',
        },
      ],
    },
    {
      q: 'What does marking RAM execute-never achieve?',
      kind: 'concept',
      choices: [
        {
          t: 'The CPU faults on any instruction fetch from RAM, so injected bytes cannot run',
          ok: true,
          why: 'This removes the simplest route from "can write data" to "can run chosen code".',
        },
        {
          t: 'It prevents buffer overflows: a write past the end of a RAM buffer now raises a fault',
          why: 'The overflow still writes memory. The attribute changes what the overwritten bytes can be used for afterwards. It does not stop the write from happening.',
        },
        {
          t: 'It encrypts RAM contents',
          why: 'Region attributes control what kind of access is allowed. They do not transform the data that is stored.',
        },
      ],
    },
    {
      q: 'An unprivileged task needs a privileged service to write a flash page, and passes a pointer and a length through SVC. What must the SVC handler do first?',
      kind: 'security',
      choices: [
        {
          t: 'Check that the pointer, length and target page are all ones this caller may use',
          ok: true,
          why: 'The handler runs with full privilege, on arguments chosen by less-trusted code. If it does not check them, the caller can point privileged reads and writes anywhere it likes.',
        },
        {
          t: "Disable the MPU for the duration of the call so the handler can reach the caller's buffer",
          why: 'Privileged code can already reach what it needs. Turning protection off inside the most sensitive path removes the safeguard at the point where it matters most.',
        },
        {
          t: 'Nothing: arguments from the same firmware image can be trusted',
          why: "The whole reason for the split is that the unprivileged side may be under an adversary's control after a bug. So its arguments are untrusted input, even though they come from the same image.",
        },
      ],
    },
    {
      q: 'On a Cortex-M0+ with the MPU enabled, a task writes to a region it has no permission for. What exception is taken?',
      kind: 'arch',
      choices: [
        {
          t: 'HardFault, because ARMv6-M has no separate MemManage exception',
          ok: true,
          why: 'The dedicated MemManage fault and its status registers belong to ARMv7-M cores such as the Cortex-M4. The Cortex-M0+ is ARMv6-M and does not have them.',
        },
        {
          t: 'MemManage, as on every Cortex-M core that has an MPU',
          why: 'That is how ARMv7-M behaves. The smaller ARMv6-M exception model does not include that exception.',
        },
        {
          t: 'No exception; the write is silently ignored',
          why: 'An MPU violation always raises a fault. If the write were silently discarded, bugs and attacks alike would go unnoticed.',
        },
      ],
    },
    {
      q: 'A stack canary is checked just before a function returns. Which defect does it detect?',
      kind: 'code',
      choices: [
        {
          t: 'A linear overflow of a local array toward the return address',
          ok: true,
          why: 'The guard value sits between the locals and the saved registers. An overwrite that runs along byte after byte has to change the guard before it gets any further.',
        },
        {
          t: 'A write through a wild pointer directly to the return address',
          why: 'A write that jumps straight to the target address never touches the guard, so the check passes.',
        },
        {
          t: 'Too much recursion exhausting the stack',
          why: "Exhaustion runs off the bottom of the stack region without touching any frame's guard value. That case is handled by a guard region at the stack limit.",
        },
      ],
    },
  ],
};

const lifecycle: Lesson = {
  id: 'sec-a-security-lifecycle',
  title: 'A security lifecycle for a product',
  minutes: 55,
  summary:
    'Where the security work happens between the first requirement and the last supported device. We go through requirements, review, coding rules, analysis, release hardening and response.',
  skills: ['sec-a-lifecycle', 'sec-a-secure-c'],
  blocks: [
    `## Why mechanisms need a process around them

You now have a set of protective mechanisms. Can a product contain every one of them and still fail? Yes, and it usually happens because of the work around the mechanisms: deciding, checking, recording and maintaining. That surrounding work is what we call a **security lifecycle**.

Here are some typical failures of this kind:

- the only penetration test runs in the week before launch, and its findings are fixed in a hurry;
- a researcher later reports a flaw in the update parser, and there's no process for receiving the report;
- nobody knows which library versions are in the shipped image;
- the engineer who owned the signing key has left;
- part of the fleet was built with the development configuration because the factory used an old script.

In none of these cases is a mechanism missing. What's missing is the work around it. This lesson lays that work out as a sequence you can follow on a project of any size.`,

    `## The phases, from requirements to end of life

The table below gives each phase, what you produce in it, and who checks the result.

| Phase | What you produce | Who checks it |
|---|---|---|
| Requirements | Threat model; security requirements phrased as testable outcomes | Design review |
| Design | Chain of trust, key inventory, update design, lockdown specification, partition of privilege | Design review against the threat model |
| Implementation | Code following the secure coding rules; unit tests including negative cases | Code review, static analysis in CI |
| Verification | Fuzzing of every parser on host builds; the verification test lists from each mechanism; independent assessment | Test reports traced to threat rows |
| Release | Release-hardening checklist executed and recorded; SBOM; signed artefacts | A second person signs off |
| Production | Scripted provisioning; per-unit state read-back; quarantine of failures | Factory test records |
| Field | Vulnerability intake, triage, fix, signed update, advisory | Post-incident review |
| End of life | Final update policy; key and data disposal | Recorded decision |

One thing ties all the phases together, and it's the threat table from the threat-modelling lesson. Each row gets a requirement, a design element, tests, a line on the release checklist and a plan for when it fails.`,

    {
      t: 'figure',
      caption:
        'One threat row followed through the lifecycle, using the rollback threat from the update lesson. Each box is something a person can check.',
      svg: `<svg viewBox="0 0 700 290" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs><marker id="seca2-lc-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="currentColor"/></marker></defs>
  <rect x="20" y="12" width="660" height="40" rx="6" fill="var(--copper-soft)" stroke="currentColor"/>
  <text x="350" y="37" text-anchor="middle" fill="currentColor">Threat row: an old, validly signed image is installed (rollback)</text>
  <line x1="120" y1="52" x2="120" y2="86" stroke="currentColor" stroke-width="1.5" marker-end="url(#seca2-lc-arrow)"/>
  <rect x="20" y="90" width="200" height="72" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="120" y="112" text-anchor="middle" fill="currentColor" font-weight="600">Requirement</text>
  <text x="120" y="133" text-anchor="middle" fill="currentColor">an image below the</text>
  <text x="120" y="152" text-anchor="middle" fill="currentColor">floor is refused</text>
  <rect x="250" y="90" width="200" height="72" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="350" y="112" text-anchor="middle" fill="currentColor" font-weight="600">Design</text>
  <text x="350" y="133" text-anchor="middle" fill="currentColor">floor in OTP, raised</text>
  <text x="350" y="152" text-anchor="middle" fill="currentColor">after confirm</text>
  <rect x="480" y="90" width="200" height="72" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="580" y="112" text-anchor="middle" fill="currentColor" font-weight="600">Verification</text>
  <text x="580" y="133" text-anchor="middle" fill="currentColor">test: an older signed</text>
  <text x="580" y="152" text-anchor="middle" fill="currentColor">image is refused</text>
  <line x1="220" y1="126" x2="247" y2="126" stroke="currentColor" stroke-width="1.5" marker-end="url(#seca2-lc-arrow)"/>
  <line x1="450" y1="126" x2="477" y2="126" stroke="currentColor" stroke-width="1.5" marker-end="url(#seca2-lc-arrow)"/>
  <path d="M580 162 V182 H235 V202" fill="none" stroke="currentColor" stroke-width="1.5" marker-end="url(#seca2-lc-arrow)"/>
  <rect x="135" y="205" width="200" height="72" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="235" y="227" text-anchor="middle" fill="currentColor" font-weight="600">Release</text>
  <text x="235" y="248" text-anchor="middle" fill="currentColor">checklist: floor at the</text>
  <text x="235" y="267" text-anchor="middle" fill="currentColor">expected value</text>
  <rect x="365" y="205" width="200" height="72" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="465" y="227" text-anchor="middle" fill="currentColor" font-weight="600">Field</text>
  <text x="465" y="248" text-anchor="middle" fill="currentColor">a security fix raises</text>
  <text x="465" y="267" text-anchor="middle" fill="currentColor">the security version</text>
  <line x1="335" y1="241" x2="362" y2="241" stroke="currentColor" stroke-width="1.5" marker-end="url(#seca2-lc-arrow)"/>
</svg>`,
    },

    `## Requirements and design review

Start with how you write a security requirement. Write it as an outcome that can be tested. "A production unit shall not execute an application image that is not signed by the release key" is a requirement. "The device shall be secure" isn't one, because there's no test that could show it. Each requirement also names its threat row.

Then comes the design review. A design review for security asks a fixed set of questions, and an answer of "we have not decided" counts as a finding:

1. What is the root of trust, and what verifies each stage after it?
2. Where does every key in the inventory live, and what would its extraction from one unit expose?
3. Which interfaces accept input from outside a trust boundary, and where is each input validated?
4. What does the device do when each check fails? Is every failure state safe?
5. Which settings are irreversible, and when in the factory flow are they applied?
6. How is each mitigation verified, on every unit or by type test?
7. How does a fix reach devices, and what is the slowest device to receive it?`,

    {
      t: 'check',
      questions: [
        {
          q: 'A factory script writes the debug-disable setting before the functional test, so a unit that fails the test can no longer be examined with a probe. Which of the seven review questions should have caught this?',
          kind: 'security',
          choices: [
            {
              t: 'Question 5, on irreversible settings',
              ok: true,
              why: 'It asks which settings are irreversible and when in the factory flow they are applied. Locking before testing is exactly a timing problem with an irreversible step.',
            },
            {
              t: 'Question 1, on the root of trust and each stage',
              why: 'That question is about what verifies each boot stage. The chain of trust can be perfect while the factory still applies a setting at the wrong moment.',
            },
            {
              t: 'Question 6, on how each mitigation is verified',
              why: 'The lock itself may be verified perfectly well. The problem is when it is applied relative to the test that needs the port.',
            },
            {
              t: 'Question 3, on input from outside a boundary',
              why: 'That question is about validating input at trust boundaries. A probe on the factory line is not an input the firmware parses.',
            },
          ],
        },
      ],
    },

    `## Secure coding rules for C

Next is the implementation phase, and for firmware that means C. The language works against you in four ways: it gives you no bounds checks, unsigned arithmetic that wraps, signed overflow that is undefined, and return values that are easy to ignore.

Most firmware flaws are one of four things. Here's a short rule for each.

**1. Bounds.** Every index and every length that comes from outside is checked against the size of the thing it indexes before you use it. Pass buffer sizes alongside pointers. Prefer rejecting oversized input to truncating it.

**2. Integer handling.** Arithmetic on untrusted lengths can wrap. So check before you compute, with the untrusted value alone on one side of the comparison, or use helper functions that report overflow. Use unsigned types for sizes. Be careful with comparisons that mix signed and unsigned: a negative \`int\` compared with a \`size_t\` is converted to a very large value.

**3. Return values.** If a verify function fails and its caller doesn't look, you have no verification at all. Check every return value from crypto, storage and parsing functions. Initialise result variables to the *failure* state so that an early exit can't leave "success" behind. Compilers and analysers can enforce this (\`-Wall -Wextra\`, a warn-unused-result attribute on security-critical functions).

**4. Constant-time handling of secrets.** Comparisons of MACs, PINs and keys use a constant-time routine (lesson 2). Don't branch on secret bits or use them as array indices in code you write. Clear secrets from RAM when you've finished with them, using a function the compiler won't optimise away.

A few further habits are worth making into rules:

- no \`strcpy\`, \`sprintf\` or \`gets\`;
- no secrets or pointers in log output;
- one exit path that cleans up;
- fail closed on any unexpected state.`,

    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption:
        'Size arithmetic that checks for overflow, and a record copy that uses it, with host tests. Compiled with gcc -Wall -Wextra -std=c11 (also run under AddressSanitizer and UBSan); all cases passed.',
      code: CHECKED_COPY,
      explain: [
        {
          lines: '8-13',
          md: 'The test `a > SIZE_MAX - b` cannot itself overflow, because `SIZE_MAX - b` is always representable. The sum is computed only once you know it fits.',
        },
        {
          lines: '16-21',
          md: 'This is the same idea for multiplication. The limit is computed by dividing the constant `SIZE_MAX`, which cannot overflow, and the product is formed only afterwards. The `b != 0` guard avoids dividing by zero.',
        },
        {
          lines: '34-35',
          md: '`count * rec_size` and `offset + total` are the two places where numbers controlled by the message are combined. Each one goes through a checked helper, and each result is tested before the next step.',
        },
        {
          lines: '36-37',
          md: 'There are two independent limits here: reading past the source, and writing past the destination. Missing either one alone is a vulnerability.',
        },
        {
          lines: '38',
          md: 'By the time `memcpy` runs, every quantity it uses has been proven in range. That is why the copy is the last line of the function and the checks come before it.',
        },
      ],
    },

    {
      t: 'predict',
      q: 'What does this function return when crypto_verify() fails with -1?',
      code: String.raw`int image_ok(const uint8_t *img, size_t len, const uint8_t *sig)
{
    int ok = 1;                          /* assume good */
    if (len < HEADER_LEN) goto out;      /* too short: bail out */
    if (crypto_verify(img, len, sig) != 0) ok = 0;
out:
    return ok;
}`,
      choices: [
        {
          t: '0 for that case, but 1 for an image shorter than the header',
          ok: true,
          why: 'The default value decides what every path you did not plan for returns. So initialise to failure, and set success in exactly one place, after all the checks have passed.',
        },
        {
          t: '0 in every failure case, because ok is only left at 1 when crypto_verify succeeds',
          why: 'Trace the path where len is too small. The jump goes straight to the return, with the initial value still in place.',
        },
        {
          t: '-1, the value from crypto_verify',
          why: 'The function returns its own variable, and that variable is only ever 1 or 0.',
        },
      ],
      reveal:
        'This shape is called "fail open", and it has appeared in real, widely used code. The rule that prevents it is mechanical: result variables start as failure, and success is assigned once, at the end.',
    },

    {
      t: 'callout',
      kind: 'mistake',
      title: 'Common mistake: ignoring a return value on the security path',
      md: '`crypto_verify(img, len, sig); boot(img);` compiles without complaint. So does `if (verify(...) == OK);` with a stray semicolon. In both, the image boots whatever the check said. There are three things to do about it. Turn on warnings as errors. Mark verification functions so the compiler warns when their result is unused. And include a negative test (a bad signature must not boot) that would catch either one.',
    },

    {
      t: 'check',
      questions: [
        {
          q: 'Here `count`, `total` and `i` are 32-bit unsigned values, and a message sets `count` to 0x40000001. What does this code do?',
          code: 'uint32_t total = count * 4u;           /* count comes from the message */\nif (total > 64u) return -1;            /* dst holds 64 bytes */\nfor (uint32_t i = 0; i < count; i++)\n    memcpy(&dst[4u * i], &src[4u * i], 4u);',
          kind: 'code',
          choices: [
            {
              t: 'total becomes 4, so the loop writes far past dst',
              ok: true,
              why: '0x40000001 × 4 = 0x100000004, and only the low 32 bits are kept, which is 4. The check passes, but the loop still runs count times. A checked multiply would have reported the overflow before the comparison.',
            },
            {
              t: 'total is 0x100000004, so the check returns -1',
              why: 'A 32-bit unsigned variable cannot hold a 33-bit result. The product is reduced modulo 2^32 before the comparison ever sees it.',
            },
            {
              t: 'The multiply traps at run time and the task stops',
              why: 'Unsigned arithmetic in C wraps silently. Nothing traps, which is why the rules ask you to check before you compute.',
            },
            {
              t: 'total becomes 0, so the check passes and nothing is copied',
              why: 'Work out the low 32 bits of 0x100000004: they are not zero. And the loop is bounded by count, not by total.',
            },
          ],
        },
      ],
    },

    `## Static analysis and fuzzing on host builds

Rules help, but people break rules without noticing. So the verification phase uses tools to find what the rules missed.

The firmware's parsers, state machines and checks are ordinary C. If you build them for your PC, you gain tools that don't fit on a microcontroller. A build like that is called a **host build**.

**Structure the code for it.** Keep protocol parsing, image validation and state logic in files that don't touch hardware registers. Put hardware access behind a thin interface that a host build replaces with a stub. Every routine in this half of the section was tested that way.

**Static analysis.** This means tools that examine the code without running it. Compile with \`-Wall -Wextra -Werror\`. Then add an analyser in CI: the compiler's own (\`gcc -fanalyzer\`, \`clang --analyze\`), \`cppcheck\`, or a commercial tool if a coding standard such as MISRA C or CERT C is required. Treat a new finding as a build failure.

**Sanitizers.** These are checks the compiler adds to the running program. Build the host tests with \`-fsanitize=address,undefined\`. AddressSanitizer stops at the first out-of-bounds or use-after-free access and names the line. UndefinedBehaviorSanitizer reports signed overflow, bad shifts and misaligned access. A test that used to pass silently while reading one byte past a buffer now fails loudly.

**Fuzzing.** A fuzzer calls your parser millions of times, under the sanitizers, with inputs it mutates to reach new code paths. The piece you write is called a harness, and it's a few lines: take a byte buffer and a length, call the parser, return. Any crash is a finding, and it comes with an input that reproduces it.

Fuzz everything that accepts bytes from outside a trust boundary: the image header parser, every protocol frame handler, configuration loaders. Keep the corpus of interesting inputs in the repository and replay it in CI.

Be clear about what host testing does **not** tell you: timing on the target, the behaviour of the real peripherals, and anything about physical attacks. Those need the target and the verification lists from earlier lessons.`,

    {
      t: 'code',
      lang: 'c',
      status: 'pseudo',
      caption:
        'The shape of a fuzz harness for the image parser from lesson 6, using the libFuzzer entry-point convention. This one is illustrative: it was not built or run here, because it needs a clang toolchain with the fuzzer runtime.',
      code: String.raw`#include <stdint.h>
#include <stddef.h>
#include "img_header.h"

/* Build (example): clang -g -O1 -fsanitize=fuzzer,address,undefined fuzz_img.c img_header.c */
int LLVMFuzzerTestOneInput(const uint8_t *data, size_t size)
{
    img_header_t h;
    size_t signed_len = 0;

    if (img_parse(data, size, &h, &signed_len) == IMG_OK) {
        /* Properties that must hold for every accepted input: */
        if (signed_len > size) __builtin_trap();
        if (h.payload_len == 0) __builtin_trap();
    }
    return 0;
}`,
      explain: [
        {
          lines: '6',
          md: 'The fuzzer calls this function over and over with inputs it generates. Any crash, sanitizer report or trap is recorded together with the input that caused it.',
        },
        {
          lines: '11-15',
          md: 'The harness checks more than "does not crash". It asserts invariants, which are properties that must always hold: an accepted image never claims more signed bytes than exist. Stating properties like this finds logic errors as well as memory errors.',
        },
      ],
    },

    {
      t: 'callout',
      kind: 'decision',
      title: 'Design decision: test security logic on the host first',
      md: '**Chosen:** security-relevant logic is hardware-independent C, with host unit tests, sanitizers and fuzzing in CI. Target tests cover integration and lockdown. **Alternative, test only on the target:** this is slow and hard to automate, you get no sanitizers, and negative cases such as "power fails at step 37" are impractical. **Alternative, rely on a pre-release penetration test:** it samples the design once, late, when fixes are most expensive, and it says nothing about the next release. Host testing costs you some discipline in how the code is structured, and it repays that on every commit.',
    },

    `## Release hardening checklist

How do you know a release is in the state you designed, and that nobody forgot a step? You use a checklist. Someone who didn't write the code executes it and records each result, with the evidence attached. That's what hardening a release means in practice.

Here's a reasonable starting list:

**Build**
- Built from a tagged commit by the release pipeline, not a developer machine. Build is reproducible or at least fully logged.
- Release configuration: assertions and logging at production levels; no debug console, test commands or backdoor accounts compiled in.
- Compiler hardening enabled: stack protector, warnings as errors.
- Static analysis clean; fuzz corpus replayed; all unit and negative tests pass.
- [[SBOM]] generated; third-party components checked against known vulnerabilities.

**Secrets**
- Repository and final binary scanned for key material and credentials: none.
- Image signed by the production key in the signing system; development-key signature absent.
- Security version reviewed and incremented if this release fixes a security flaw.

**Device state** (verified on units from the production flow)
- Secure boot enabled; trust-anchor digest reads back correctly; a tampered image is refused.
- Flash encryption or data-at-rest protection in its production mode; flash dump shows no plaintext secrets.
- Debug port and ROM download mode in their specified production state; probe attach fails.
- MPU configuration active; a deliberate violation faults (test build).
- Anti-rollback floor at the expected value; an older image is refused.
- Update from the previous release to this one succeeds, and an interrupted update recovers.

**Records**
- Test evidence stored with the release. Sign-off by a second person. Known residual risks listed.`,

    {
      t: 'check',
      questions: [
        {
          q: 'A release candidate passes every Build and Secrets item. On a unit from the production flow, a probe still attaches to the debug port. What does the checklist tell you to do?',
          kind: 'security',
          choices: [
            {
              t: 'Stop the release: a device-state item failed',
              ok: true,
              why: 'Each item is a gate, and the debug item says a probe attach must fail. Firmware items passing says nothing about the state the factory left the unit in.',
            },
            {
              t: 'Ship it, because all the firmware items passed',
              why: 'The device-state items exist because a correct image can still sit on a unit configured wrongly. Passing one group does not excuse another.',
            },
            {
              t: 'Ship it and plan to close the port in a later update',
              why: 'That puts open units in the field now on a promise. The checklist is there so a failed item blocks the release, not so it gets scheduled.',
            },
            {
              t: 'Record the open port as a residual risk and ship',
              why: 'Residual risks are decisions made and recorded during design. A failed test of a control the specification requires is a defect, not an accepted risk.',
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: factory provisioning',
      md: `Provisioning burns one-way settings into every unit it touches, so a mistake in the script is repeated across a whole batch. Change the script only through review, run the changed version on development units first and read back every setting, and keep the old and new versions side by side in the records. On the line, read back each unit's state and quarantine any unit that does not match; don't correct it by hand with ad hoc eFuse or configuration writes, which turn one wrong unit into an unknown one.`,
    },

    {
      t: 'worked',
      title: 'Writing the lifecycle trail for a factory-configuration threat',
      problem: `Take this threat row: "Units leave the factory with flash encryption still in development mode, so anyone with a USB-serial cable can flash their own plaintext program and read the flash decrypted." It is one of the typical failures at the start of this lesson. Write one item per phase, from requirement to field, each something a person can check.`,
      steps: [
        {
          ask: 'What is the testable requirement?',
          md: 'For example: "Every shipped unit reads back flash encryption in release mode: counter eFuse write-protected, download-mode encrypt disabled, and the firmware\'s own start-up check returning true." It names the condition and how to observe it, and it points at the threat row.',
        },
        {
          ask: 'What design element meets it?',
          md: 'Scripted provisioning that selects release mode, plus an end-of-line test that reads the mode back and refuses to pass any unit that is not in release mode. The data-at-rest lesson showed the start-up check a factory test can call.',
        },
        {
          ask: 'How do you verify the test itself, without risking a good unit?',
          md: 'Run the end-of-line test against a development board deliberately left in development mode: it must fail. Run it against a release-mode development unit: it must pass. A test that has never been seen to fail has not been shown to work.',
        },
        {
          ask: 'What does the release and production record hold?',
          md: 'A checklist line "flash encryption in its production mode", ticked by a second person with evidence from units out of the production flow, and factory test records showing every unit\'s read-back. Units that fail are quarantined, not reworked on the line.',
        },
        {
          ask: 'What is the plan if it still happens in the field?',
          md: 'Triage with the factory records to find which serial numbers passed without a valid read-back, rate the exposure with the threat model, and decide how those units are handled. Then the review step asks which phase should have caught it, and changes that phase.',
        },
      ],
      takeaway:
        'A threat row is handled only when every phase has an item someone can check, and the check itself has been seen to fail on a unit made wrong on purpose. Use reversible development units for that negative test, never production stock.',
    },

    `## Incident response and updates in the field

The product has shipped. Assume a vulnerability report will arrive, and prepare the path before it does. The path has eight steps.

1. **Intake.** You need a published contact for security reports and someone who reads it. Acknowledge reports quickly.
2. **Triage.** Reproduce the problem on a unit you own. Use the threat model to rate it: which asset, which adversary capability, one device or the fleet, recoverable or not. Use the SBOM to find which products and versions contain the affected code.
3. **Fix.** Correct the flaw, add the failing input as a regression test and to the fuzz corpus, and look for the same pattern elsewhere.
4. **Release.** Increment the security version so the flawed version can't be reinstalled. Run the full hardening checklist. It's tempting to skip parts of it when you're in a hurry, and urgency is when shortcuts cause the second incident.
5. **Deploy.** Use a staged rollout, watching the confirm rate from trial boots. The back end tracks which devices haven't updated.
6. **Communicate.** Tell customers what is affected and what to do, and credit the reporter.
7. **If a key is involved,** run the revocation procedure from lesson 4.
8. **Review.** Ask which phase should have caught it, and what changes there.

Two questions decide how well all this goes, and both are answered at design time: *can you update the devices?* and *can you stop the old version coming back?* The update lesson was about exactly those two.`,

    {
      t: 'worked',
      title: 'Staging a security release across a fleet',
      problem: `A security fix, release 3.2 with security version 3, is ready for a fleet of 2,000 units currently on 3.1 (security version 2). The devices use signed A/B updates with trial boot, and the floor rises when an image confirms. You have four development units. Plan the rollout so that a problem found part-way through costs as little as possible. The stage sizes below are an example, not a rule.`,
      steps: [
        {
          ask: 'What happens before any customer unit receives 3.2?',
          md: 'The full hardening checklist, however urgent the fix. On the development units: update from 3.1, confirm, read the floor back as 3, check that 3.1 is now refused, and check that an interrupted update recovers to a bootable image.',
        },
        {
          ask: 'How big are the stages?',
          md: 'For example 2%, then 20%, then the rest: 2,000 × 0.02 = 40 units, 2,000 × 0.20 = 400 units, and 2,000 − 40 − 400 = 1,560 units. Small first stages limit how many units meet a problem you did not find on the bench.',
        },
        {
          ask: 'What decides whether the next stage goes ahead?',
          md: 'The confirm rate from trial boots, and where the failures fall. A unit that fails its trial is back on 3.1 with its floor still at 2, so it is not stranded. If confirmations drop, or cluster on one hardware revision, pause and fix before the next stage. The back end tracks which units have not updated yet.',
        },
        {
          ask: 'What can you no longer take back after each stage?',
          md: 'Every unit that confirmed now has a floor of 3, and 3.1 can never return to it. If 3.2 shows a fault after confirming, the only way out is forward: a new release with security version 3 or higher. Keep the release pipeline ready for that before you start.',
        },
      ],
      takeaway:
        'A staged rollout works because the floor moves only on units that confirmed. Prove the update and the fallback on development units, grow the stages only while confirmations stay healthy, and remember that each confirmed unit can only move forward.',
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: shipping a fix in a hurry',
      md: `An urgent fix is the release most likely to take working devices down, because it is the one where steps get skipped. Run the whole checklist, rehearse the update on development units, and roll out in stages while watching trial-boot confirmations. Don't sign an old, vulnerable image with a new security version to "roll back" a bad release: that makes the floor protect the flaw. If a release goes wrong after confirming, fix forward with a new release.`,
    },

    {
      t: 'exercise',
      prompt: `A researcher reports that the lock's BLE "set name" command copies a name of up to 255 bytes into a 32-byte buffer. Firmware 1.3 (security version 4) is in the field on 12,000 locks. The lock has secure boot, signed A/B updates with anti-rollback, an MPU with RAM execute-never, and stack canaries.

Write the response plan: triage (how bad is it given the mitigations in place?), the fix and its tests, the release steps, and what you would change in the process.`,
      hints: [
        'Triage with the threat model. Which adversary capability reaches this command? Does it need authentication first?',
        'Think about what the canary and execute-never RAM turn this bug into. Is that outcome harmless?',
        'What has to change in the release so that 1.3 cannot be put back?',
        'One of the lifecycle phases had a tool that finds exactly this kind of bug. Which one?',
      ],
      solution: `**Triage.** The entry point is BLE, so this is a proximate adversary. Check whether "set name" requires an authenticated session. If it doesn't, anyone in radio range can reach it.

The effect is a stack buffer overflow. Now account for the mitigations. With a canary the function aborts and the lock resets. With execute-never RAM, injected bytes can't run directly. So the likely worst case is a remote denial of service (repeated resets, a lock that will not respond). Code execution is made much harder but not ruled out, since canaries and XN do not stop every technique.

The flaw is fleet-wide and recoverable by update. Rate it high.

**Fix.** Check the length against the buffer size and reject oversized names. Apply the three-question pattern: is the header present, is the claimed length within the received bytes, does it fit the destination. Review every other command handler for the same pattern. For tests, write unit tests for 32, 33 and 255 bytes, add the frames to the fuzz corpus, and run the command parser under the fuzzer with sanitizers.

**Release.** Ship version 1.4 with **security version 5**. Run the full hardening checklist. Do a staged rollout, watching trial-boot confirmations. After confirmation the floor moves to 5 and 1.3 is refused. Track the devices still on version 4.

**Communicate.** Send an advisory to customers, and credit the researcher.

**Process change.** This flaw is the kind that fuzzing finds in minutes. Add a fuzz harness for the BLE command parser to CI, add "all external length fields checked" to the code review checklist, and consider requiring authentication before any command that writes state.

Note what the mitigations bought you: time and a lower severity. They did not buy immunity, and they aren't meant to.`,
    },

    `## Harder application: fit it to a small team

You have three engineers and eight weeks, which is the situation of a competition team or a start-up. You can't do everything in the table. Decide which five activities you would keep, and defend the choice.

Here's one selection you could defend:

- a one-page threat model in the first week;
- host-testable structure with sanitizers from the first commit;
- a fuzz harness on every parser;
- a scripted build that injects secrets and never commits them;
- a release checklist run by someone other than the author.

Then name what you dropped, such as a formal coding standard or an independent assessment, and what risk that leaves. If you can state the residual risk, you made a decision. If you can't, you left something out without knowing what it costs.`,

    {
      t: 'callout',
      kind: 'security',
      title: 'How you detect a missing lifecycle',
      md: 'You can check whether a project has a lifecycle by asking for five artefacts: the threat model; the key inventory; the list of third-party components in the last release; the evidence from the last release checklist; and the name of the person who would receive a vulnerability report today. Each one that cannot be produced marks a phase that is not happening.',
    },
  ],
  quiz: [
    {
      q: 'Which is a well-formed security requirement?',
      kind: 'concept',
      choices: [
        {
          t: 'A production unit shall refuse to boot an image not signed by the release key (test SB-2)',
          ok: true,
          why: 'This one states an outcome, names the condition, and points at the test that demonstrates it. You could hand it to a tester as it stands.',
        },
        {
          t: 'The firmware shall be secure against attackers with physical or remote access',
          why: `There's no way to test or review this. It doesn't name an asset, an adversary or any behaviour you could observe.`,
        },
        {
          t: 'The firmware shall use SHA-256',
          why: 'This names an algorithm without saying what it is for. Using a hash anywhere at all satisfies it, and that protects nothing in particular.',
        },
      ],
    },
    {
      q: 'What is wrong with this check?',
      code: '#define MAX_LEN 64                  /* an int constant */\nint n = get_len_from_packet();      /* attacker-controlled */\nif (n > MAX_LEN) return -1;\nmemcpy(buf, pkt, n);                /* buf is 64 bytes */',
      kind: 'code',
      choices: [
        {
          t: 'A negative n passes the signed comparison, then becomes a huge size_t',
          ok: true,
          why: 'Both operands of the comparison are signed, so -1 is less than 64 and the check lets it through. The call then converts -1 to the largest size_t value. Lengths should be unsigned, and checked as unsigned.',
        },
        {
          t: 'The comparison should be >= so that a 64-byte copy, which overruns buf by one, is rejected',
          why: 'Copying exactly 64 bytes into a 64-byte buffer is in bounds, so nothing overruns. Tightening the upper limit would leave the real gap open.',
        },
        {
          t: 'memcpy cannot take its length from an int variable',
          why: 'The call is legal, because the argument is converted to size_t automatically. Think instead about what that conversion does to a value you did not expect.',
        },
      ],
    },
    {
      q: 'Why build firmware parsers for the host PC and run them under AddressSanitizer?',
      kind: 'concept',
      choices: [
        {
          t: 'An out-of-bounds access that silently "works" on the target is reported at once',
          ok: true,
          why: 'On a microcontroller a one-byte overread usually returns some neighbouring value, and the test passes. The sanitizer instruments every access, so it catches the read the moment it happens.',
        },
        {
          t: 'Host builds with sanitizers prove the code is memory-safe and constant-time on the target',
          why: "Timing depends on the target's compiler output and CPU, and a host run tells you nothing about either.",
        },
        {
          t: 'It removes the need to test on the target',
          why: 'You can only check peripheral behaviour, lockdown state and timing on the real device.',
        },
      ],
    },
    {
      q: 'A release fixes a security flaw. Which step makes sure the flawed version cannot be reinstalled later?',
      kind: 'security',
      choices: [
        {
          t: 'Incrementing the security version, so the floor rises once the new image confirms',
          ok: true,
          why: 'The old image stays correctly signed for ever. The version floor is the only thing that makes it unacceptable.',
        },
        {
          t: 'Deleting the old image from the download server and revoking its links, so no device can fetch it again',
          why: 'Copies of the old file already exist outside your control, and every one of them still carries a valid signature.',
        },
        {
          t: 'Signing the new image with a longer key',
          why: 'Key length has nothing to do with whether images signed earlier are still accepted.',
        },
      ],
    },
    {
      q: 'What is an SBOM for, when a vulnerability is announced in a third-party library?',
      kind: 'concept',
      choices: [
        {
          t: 'It tells you which products and versions contain the affected library',
          ok: true,
          why: 'Without the list, answering "are we affected?" means reverse-engineering your own releases under time pressure.',
        },
        {
          t: 'It patches the library automatically',
          why: 'An SBOM is an inventory document. It tells you where a fix is needed, and somebody still has to make the fix.',
        },
        {
          t: 'It proves to customers that the product contains no vulnerable components',
          why: 'An SBOM lists components. Whether those components have flaws is a separate question, one that the list helps you answer.',
        },
      ],
    },
    {
      q: 'Who should execute the release-hardening checklist?',
      kind: 'concept',
      choices: [
        {
          t: 'Someone other than the author of the change, recording evidence for each item',
          ok: true,
          why: 'When a second person runs the list and attaches evidence, it catches the "I am sure I enabled that" kind of error. That kind of error is how development configurations reach the field.',
        },
        {
          t: 'Nobody: a green CI pipeline already covers every item on the list',
          why: 'CI covers what can be automated on a build. The device-state items, such as lockdown and eFuse read-back, need a unit from the production flow.',
        },
        {
          t: 'The developer, from memory, after the release has shipped',
          why: 'A checklist filled in afterwards from memory records what someone believes, when it should record what was observed. It also comes too late to stop a bad release.',
        },
      ],
    },
  ],
};

export default [dataAtRest, secureUpdate, debugAndMemory, lifecycle];
