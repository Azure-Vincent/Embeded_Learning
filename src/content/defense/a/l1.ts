import { C, code, widget } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const LC_DECODE = C`
#include <stdbool.h>
#include <stdint.h>

/* Lifecycle bits in a one-time-programmable word. A fuse bit can go 0 -> 1, never back. */
#define LC_BIT_PROVISIONED    (1u << 0)   /* keys and identity written       */
#define LC_BIT_SECURED        (1u << 1)   /* debug closed, secure boot on    */
#define LC_BIT_RETURNED       (1u << 2)   /* device secrets erased, debug reopened for failure analysis */
#define LC_BIT_DECOMMISSIONED (1u << 3)   /* end of life                     */
#define LC_MASK               0x0Fu

typedef enum {
    LC_TEST = 0,          /* blank part on the production line */
    LC_PROVISIONED,
    LC_SECURED,           /* the state every shipped unit is in */
    LC_RETURNED,
    LC_DECOMMISSIONED,
    LC_INVALID            /* any pattern the design never writes */
} lc_state_t;

/* Only "thermometer" patterns are legal: 0000, 0001, 0011, 0111, 1111. */
lc_state_t lc_decode(uint32_t raw)
{
    switch (raw & LC_MASK) {
    case 0x0u: return LC_TEST;
    case 0x1u: return LC_PROVISIONED;
    case 0x3u: return LC_SECURED;
    case 0x7u: return LC_RETURNED;
    case 0xFu: return LC_DECOMMISSIONED;
    default:   return LC_INVALID;
    }
}

/* Debug is open only where no customer secret can be present. */
bool lc_debug_allowed(lc_state_t s)
{
    return (s == LC_TEST) || (s == LC_RETURNED);
}

/* Device keys are usable only in the two states that hold them and run verified code. */
bool lc_device_keys_usable(lc_state_t s)
{
    return (s == LC_PROVISIONED) || (s == LC_SECURED);
}
`;

export default {
  id: 'def-a-roots-of-trust',
  title: 'Hardware roots of trust',
  minutes: 66,
  summary:
    'The things a device has to trust without being able to check them: boot ROM, fuses, device-unique keys, random number generators, secure elements and TPMs. You learn what each one protects, what it leaves exposed, and how to choose between them.',
  skills: ['def-a-rot-inventory', 'def-a-rot-select', 'def-a-lifecycle'],
  blocks: [
    `## What this lesson covers and why it matters

Every security mechanism on a device rests on a few components that nothing else checks. There's the first code to run after reset, and the fuses that hold a key digest and the configuration. There's a device-unique key and the random number generator. On some boards there's also a secure element or a TPM. Together these are the hardware roots of trust.

They matter because of where they sit. A flaw in one of them undermines every control built on top of it, and most of them can't be corrected by a firmware update.

You've already leaned on these components without examining them. The Secure boot lesson in Embedded Security showed you a chain in which each stage verifies the next. The Key management lesson listed where keys can live. Both took some things for granted: a first stage that nobody verifies, fuses that hold a key digest, "hardware-held" keys. In this lesson we look at those things directly. For each root, we'll ask what it protects, what it leaves exposed, and how you choose between them.

There's one question to carry through the whole lesson. It's the question a design review asks of every security decision: which component makes the decision, and what does that component trust in order to make it? If a design adds a hardened chip without answering this, the decision can end up outside the chip. The worked example later in the lesson, a door controller with a secure element, shows exactly that.

## What a root of trust is

Think back to the boot chain. Stage 2 is checked by stage 1, and stage 1 is checked by the ROM. What checks the ROM? Nothing does. Verification has to stop somewhere.

Whatever sits at the end of that regress is the root. A [[Root of trust]] is a component whose correct behaviour the rest of the system **assumes and cannot check**. Notice that this defines a root by its position and says nothing about its quality. The component at the end of the chain is the root whether or not it deserves the role.

Three consequences follow from that definition.

- **A root of trust is trusted, which is different from trustworthy.** If the first code to run lives in rewritable flash, that flash content is your root of trust. It's a poor one, but it holds the position.
- **A root cannot be fixed in the field by the mechanism it anchors.** A flaw in boot ROM stays in every unit built with that mask. This is the argument for making the root small: less code means fewer flaws that are permanent.
- **Each root is trusted for a specific job.** The Trusted Computing Group (TCG) vocabulary separates three of them. A root of trust for *measurement* records what was loaded. A root for *storage* holds secrets and integrity values. A root for *reporting* signs statements about the other two. NIST SP 800-193 uses a similar split for firmware: roots for update, detection and recovery. One chip may fill several of these jobs, or a board may spread them across chips.

Here's a useful test for any candidate root: *can the adversary in my threat model change it, read its secret, or make the rest of the system ignore it?* The third part is the one teams forget. It's the review question from the start of this lesson in another form: which component decides, and what does it trust in order to decide?

## The building blocks inside the microcontroller

We'll start with the roots that live inside the microcontroller itself, and come to separate chips afterwards.

### Immutable first code

Something has to run first after reset. In the chain you know, that's the [[Mask ROM]]: code written into the silicon when the chip is made. It runs first, reads its configuration from fuses, and decides what to load. As a root, it has these properties:

- An adversary without a semiconductor lab can't modify it. Neither can you.
- It's small, but it isn't empty. It parses image headers, drives a flash interface, and on many chips implements a serial download mode. Each of those is code that handles outside input before any of your checks exist. The Insecure bootloaders lesson covered what happens when that code is too permissive.
- On most parts you don't get to read it. You're trusting the vendor's implementation and the vendor's advisories. Subscribe to those advisories, because a ROM flaw is mitigated by fuse settings or by a new silicon revision, never by an update.

Some microcontrollers have no verifying ROM. The usual substitute is a first-stage bootloader in internal flash, made permanent with write protection and a locked debug port. That root is immutable only as long as the protection bits hold. When you rely on it, state that assumption in the design.

### Fuses: configuration and key hashes that cannot be undone

The ROM needs somewhere to keep the few facts that must outlive every firmware image. That place is [[OTP memory]] (one-time-programmable memory, which on many chips is implemented as [[eFuse]] bits). You know two of those facts from the earlier lessons: the digest of the secure-boot public key, and the anti-rollback counter.

Now look at fuses as a root of trust in their own right. The table lists what they hold, why it has to be there, and what you should look up for your chip.

| What the fuses hold | Why it has to be in fuses | What to check in the manual |
|---|---|---|
| Digest of the boot verification key (often several slots, with revoke bits) | The ROM needs a value the flash cannot override | How many slots, and whether unused slots can be burned by an attacker who gets code execution. Unused key slots should be revoked or locked at provisioning. |
| Secret keys (storage encryption, device-unique key) | Flash is readable by whoever defeats read-out protection | Is there a read-protect bit that hides the key from software while hardware can still use it? Is it set by your provisioning script? |
| Security configuration (debug disable, download-mode disable, secure boot enable) | These must not be reversible by software | Which bits are irreversible, and which are only "sticky until reset" |
| Lifecycle state | The device must know which phase of life it is in | The exact states and the legal transitions for this chip |

Two physical facts shape every design that uses fuses.

The first is that a bit moves in one direction only, from unprogrammed to programmed. So any encoding you choose must stay safe when extra bits get set.

The second is about how fuses are read. A state machine or ROM code reads them early in boot, and on many chips copies them into shadow registers. That read is a moment a fault can disturb. This is why the Fault injection lesson asked you for redundant, fail-closed decoding.

### Lifecycle states

A chip on the production line has to allow things that a chip in a customer's hands must refuse: writing keys, attaching a debugger, running unsigned test code. So the chip needs to know which phase of its life it's in. A **[[Lifecycle state]]** is a fuse-backed value that tells the ROM and the firmware which rules apply. The names differ from vendor to vendor, but the pattern is always the same:

| State (generic name) | Debug | Device secrets | Runs |
|---|---|---|---|
| Manufacturing / test | Open | None present yet | Anything |
| Provisioned | Being closed | Written, usable | Signed code |
| Secured / deployed | Closed, or authenticated only | Usable | Signed code only |
| Returned for analysis (RMA) | Reopened | **Erased or made unusable first** | Vendor diagnostics |
| Decommissioned | Closed | Unusable | Nothing useful |

Arm's Platform Security Architecture and several chip vendors define their own state lists with more detail. Some, for example, distinguish which party's secrets a debug session may expose. Use the list in your chip's security manual, and do not transplant names from another vendor.

What turns a lifecycle into a security mechanism is one rule: **transitions go forward only, and no state grants both debug access and access to device secrets.** The return-for-analysis state is where designs break this rule. They reopen debug while the keys are still readable.

### A device-unique key

The Key management lesson argued for per-device keys, so that one extracted key is worth one device. The hardware primitive behind that idea is a **[[Hardware unique key]]** (HUK). It's a secret that differs from chip to chip, and that software can use but can't read.

How does the key get into the chip? There are three ways to provision it:

- **Injected** at the factory into read-protected fuses. This is the simple option. The factory equipment sees the key, so the factory is inside your trust boundary.
- **Generated on the chip** from its own random number generator at first boot, then burned into fuses. Nobody outside the chip ever sees it. In exchange, you depend on the generator working on that first boot.
- **Derived from silicon variation** by a [[PUF]] (physically unclonable function). A PUF reconstructs the same value at each power-up from manufacturing differences plus stored helper data, so nothing secret is stored while the chip is off. Whether it stays reliable across temperature and ageing is for the vendor to demonstrate. Ask them for the data.

Firmware rarely uses the HUK directly. It asks the hardware to derive purpose-specific keys from it, such as a storage key and an attestation key. That way, if one derived key leaks, the others aren't exposed. This is the key hierarchy you already know, with its top key held by silicon.

### A true random number generator

Every key generated on the device, every nonce and every challenge depends on numbers nobody can predict. They come from a [[TRNG]] (true random number generator), which samples a physical noise process such as thermal noise in a ring oscillator or a metastable latch.

Why does that make it a root of trust? Because nothing downstream can detect that its output is predictable. A biased key looks like any other key.

So you have to set requirements for the generator itself. These four follow the structure of NIST SP 800-90B (entropy sources) and SP 800-90A (deterministic generators):

- **Raw noise is not uniform.** An entropy source delivers less than one bit of unpredictability per output bit. The estimate that matters is *min-entropy*, which is the unpredictability of the most likely outcome.
- **Conditioning and a [[DRBG]].** The raw samples are compressed with a cryptographic function and used to seed a deterministic generator, the DRBG. Your application code should draw from the DRBG and leave the raw register alone.
- **Health tests.** A noise source can fail silently: a stuck oscillator outputs a constant. Continuous tests (a repetition-count test, for example) must run in the driver. When one fails, it must stop key generation. Logging a warning and carrying on is not enough.
- **Preconditions.** Many MCU generators only produce entropy when a particular clock or radio is running. This is chip-specific, and it's documented. A driver that reads the register without meeting the condition gets numbers that look random and aren't.`,
    {
      t: 'check',
      questions: [
        {
          q: 'A designer stores a "debug enabled" flag in one fuse bit, where a programmed bit means debug is on. An adversary can cause extra fuse bits to be programmed. What does that give them?',
          kind: 'security',
          choices: [
            {
              t: 'A way to switch debug on, permanently',
              ok: true,
              why: `Fuse bits can only be added, and here adding a bit is exactly what turns debug on. A safe encoding is one where every extra bit moves the device towards a more closed state.`,
            },
            {
              t: 'Nothing, as fuse bits cannot change after provisioning',
              why: `One-way means a bit can't be cleared. It can still be programmed later, and an encoding has to stay safe when that happens.`,
            },
            {
              t: 'Nothing lasting, as the shadow registers reload at reset',
              why: `The shadow registers are reloaded from the fuses, so a programmed bit comes back at every reset. The change is permanent.`,
            },
            {
              t: 'A locked port, as programming a fuse always closes things',
              why: `What a programmed bit means depends on the encoding the designer chose. In this one, programming the bit opens the port.`,
            },
          ],
        },
        {
          q: "At first boot, while the device is generating its identity key, the TRNG driver's repetition-count test fails. What should the driver do?",
          kind: 'security',
          choices: [
            {
              t: 'Stop key generation and report the failure',
              ok: true,
              why: `A failed health test means the noise source may be stuck, and a key built from it would look normal while being predictable. Stopping is the only response that keeps a weak key from being created.`,
            },
            {
              t: 'Log a warning and use the output, as one failure may be noise',
              why: `The lesson is explicit that logging and carrying on is not enough. Nothing downstream can detect a predictable key once it exists.`,
            },
            {
              t: 'Hash more raw samples, so the conditioning restores entropy',
              why: `Conditioning concentrates the entropy that went in. It can't create entropy that a stuck source never produced.`,
            },
            {
              t: 'Seed the DRBG from the serial number, so that boot completes',
              why: `A serial number is printed on the label and often sequential. A key derived from it is predictable to anyone who knows it.`,
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: burning fuses',
      md: `Every row of the fuse table is one-way. A wrong key digest means the unit never boots your images again, a revoked key slot cannot be restored, and a debug-disable bit cannot be cleared. Rehearse the whole provisioning flow on development boards you are prepared to lose, with a throwaway key, as the Secure boot lesson describes. Script it so that it reads each value back and compares it with the record before the next irreversible step. Leave the steps that close debug and download mode until last, because they remove your way back.`,
    },
    {
      t: 'worked',
      title: 'Staging the fuse provisioning of a development unit',
      problem: `You are bringing up secure boot and the lifecycle on a development board you own, with a throwaway development key. The fuse steps are:

- burn the digest of the boot verification key into a key slot;
- revoke the unused key slots;
- enable secure boot;
- disable or restrict the ROM download mode;
- move the lifecycle to secured, which closes debug.

Each step is irreversible. Decide the order, what you check after each step, and where your recovery path ends.`,
      steps: [
        {
          ask: 'What do you check before any fuse is touched?',
          md: `On the host, compute the digest of the public key you will sign with and compare it with the value the script is going to write. Sign a test image and verify it on the host with that key. A wrong digest is the one mistake that makes the unit refuse every image you ever give it.`,
        },
        {
          ask: 'Which step goes first, and what do you do straight after it?',
          md: `Burn the key digest, then read it back and compare it with the record. Nothing is enforced yet and debug is open, so if the readback is wrong you have lost a slot, not the board.`,
        },
        {
          ask: 'When do you enable secure boot, and how do you know it works?',
          md: `Next, once the digest reads back correctly. Boot the signed test image: it must run. Then boot an image with one byte changed: it must be refused. Debug is still open, so a failure here can still be investigated and the flash rewritten.`,
        },
        {
          ask: 'Why revoke the unused slots only now?',
          md: `The lesson says unused slots should be revoked at provisioning, because an attacker with code execution could otherwise burn a key of their own into them. Doing it after the signed image has booted means you only give up the spare slots once the slot in use is known to work.`,
        },
        {
          ask: 'Why do the download mode and the lifecycle step come last?',
          md: `They remove the loader and the debug port, which are your ways back if anything above is wrong. Before you burn them, confirm that a signed update installs through the product's normal update path, because after them that is the only way to change the firmware. Then run the negative tests: the probe fails to attach, a modified image is refused, the key does not read back. Record the values for this unit.`,
        },
      ],
      takeaway: `Check on the host, then burn one step at a time with a readback after each. Put the steps that test the configuration while debug is open first, and the steps that remove your recovery path last, after the update path has been proven. The factory script follows the same order, with the production key.`,
    },
    {
      t: 'exercise',
      prompt: `A device generates a 256-bit key on first boot. The chip's documentation states that the raw noise source has been assessed at 0.5 bits of min-entropy per raw bit. What is the minimum number of raw bits that must be fed into the conditioning function for the key to carry 256 bits of entropy? (Real designs add margin; give the bare minimum.)`,
      hints: [
        `Min-entropy adds up across independent samples. So if you collect n raw bits, they carry n × 0.5 bits of it.`,
        `You need that total to reach 256, so solve n × 0.5 = 256 for n.`,
      ],
      answer: { type: 'number', value: 512, tol: 0, unit: 'bits' },
      solution: `512 raw bits. Each raw bit contributes half a bit of unpredictability, so you need 256 / 0.5 = 512 of them.

The reason you can't get away with fewer is that a conditioning function can't create entropy. It only concentrates what went in. Suppose the firmware hashed 256 raw bits into a 256-bit key. Those 256 raw bits carry 256 × 0.5 = 128 bits of entropy, so the key would have the *length* of a strong key and the strength of a 128-bit one.

SP 800-90B and vendor application notes ask for margin on top of this minimum.`,
    },
    `## Roots of trust as separate chips

### Secure element

Everything so far shares a die with your firmware. The other option is to put a root in its own chip.

A [[Secure element]] is a separate, tamper-resistant microcontroller in a small package. The host reaches it over I2C (the most common choice), SPI or a single-wire interface. It stores keys in memory the host can't read, and it offers a fixed command set: generate a key pair, sign, verify, derive a shared secret, count monotonically, produce random numbers.

Its hardware is built to resist the bench attacks from the Side channels, Fault injection and Physical tampering lessons. That means shields, sensors, internal regulation and evaluated countermeasures.

**What it provides:** a private key that survives the complete compromise of the host firmware, in the sense that the key cannot be *copied out*.

**What it does not provide:**

- **Protection against use.** The element answers whoever speaks on the bus. If an attacker runs code on the host, the attacker can ask for signatures. The key isn't stolen, but it's being used on the attacker's behalf for as long as they hold the device. Three controls help: usage counters, requiring the host to authenticate before sensitive commands, and limiting what one key is allowed to sign.
- **Knowledge of what the host is running.** A basic secure element doesn't measure the host firmware. It will serve a tampered image as readily as a good one, unless the design links the two. One way to link them is for the element to release a secret only after the host proves something tied to verified boot.
- **Protection of the bus.** The wires between the host and the element are ordinary PCB traces.

### TPM

A **[[TPM]]** (Trusted Platform Module) is a secure element with a richer, standardised command set, defined by the TCG TPM 2.0 Library specification. On embedded Linux boards it's usually attached over SPI or I2C.

What does it add beyond key storage? A way to tie secrets to *what booted*. That model has three parts:

- **[[Platform configuration register]]s (PCRs).** You can't write a PCR. You can only *extend* it: \`PCR_new = H(PCR_old || measurement)\`. Each boot stage hashes the next stage and extends a PCR with that hash before running it. So the final value depends on every measurement and on the order they came in.
- **Sealing.** A secret can be stored so that the TPM releases it only when chosen PCRs hold the expected values. If someone modifies the bootloader, it produces a different PCR value, and the disk key stays sealed.
- **Quotes.** The TPM signs the current PCR values with a key that never leaves it, and a remote verifier checks the signature. This is **[[Attestation]]**: evidence of the device's software state that the device's own software can't forge.

Taken together, this is **[[Measured boot]]**, and it complements the verified boot you already know. Verified boot *stops* on a bad image. Measured boot *records* what ran, and lets a later decision depend on that record. The later decision might be unsealing, or a server's access policy. Many products use both.

**What a discrete TPM does not protect:**

- **The first measurement.** The code that measures the first stage must itself be trustworthy. If the earliest mutable code can lie about what it loaded, the PCRs describe a boot that didn't happen. So the measuring root belongs in ROM, or in a stage that verified boot protects.
- **Its reset line.** PCRs return to their initial value when the TPM is reset. If an adversary can reset the TPM without resetting the processor, they can replay a clean sequence of measurements into it. The TPM reset must be tied to the platform reset, with no accessible way to drive the two apart.
- **The bus, by default.** If an unsealed secret comes back in clear on SPI or I2C, a logic analyser can capture it. TPM 2.0 defines authenticated sessions and parameter encryption for this purpose, but they only help if the software uses them.

You'll also meet the term *firmware TPM*. It implements the same commands inside a trusted execution environment (the subject of the next lesson) instead of a separate chip. It has no exposed bus, and its tamper resistance is that of the host processor.

What about microcontrollers too small for a TPM? The TCG's DICE architecture gets a similar result from the pieces we've already covered. At each reset, immutable code combines the device-unique secret with a hash of the first mutable stage, and derives a secret for that stage from the two. Then it locks the unique secret away until the next reset. Changed firmware gets a different derived secret, so it can't impersonate the original.

## Where each one sits on the board`,
    {
      t: 'ascii',
      text: String.raw`
        +---------------------------- MCU package -----------------------------+
        |  boot ROM      fuses / OTP         HUK        TRNG       debug logic |
        |  (immutable)   (key hash,          (use, not  (noise +   (obeys      |
        |                 lifecycle, config)  read)      health)    lifecycle) |
        |        \____________ all inside one die: no probe point ___________/ |
        +----+--------------------+---------------------------+----------------+
             | SPI                | I2C  (SDA, SCL)           | SPI + RESET#
             |                    |                           |
      +------+------+      +------+--------+           +------+------+
      | external    |      | secure element|           |    TPM      |
      | SPI flash   |      | (keys, sign,  |           | (PCRs, seal,|
      | (code/data) |      |  counter)     |           |  quote)     |
      +-------------+      +---------------+           +-------------+
       contents are         key cannot leave;           key cannot leave;
       untrusted until      bus traces are               bus traces and RESET#
       verified             exposed copper               are exposed copper
`,
      caption:
        'The roots of trust inside the MCU share a die with the code that uses them. The roots in separate packages resist extraction better, but the MCU reaches them over wires an adversary can touch.',
    },
    `The diagram shows the trade that the rest of the lesson turns on. When you put a root in a separate, hardened chip, you improve its resistance to extraction, and you also create a connection that has to be defended.

## Worked example: the door controller

Let's see that trade in a design. A door controller uses a microcontroller that can't keep a private key safe from a determined bench attack. So the design adds a secure element: a small chip on the I2C bus that holds the key and never exports it.

When someone presents a credential, the firmware sends the credential's signature to the secure element. The element checks it and answers with one byte: 1 for valid, 0 for invalid. The firmware opens the door on 1.

Now ask the review question. Which component decides that the door opens, and what does it trust in order to decide? The usual answer is "the secure element", and that answer is wrong. To see why, write out the steps of the decision:

1. The firmware reads the credential and sends \`VERIFY(signature, message)\` over I2C.
2. The secure element computes the check correctly and drives one byte back on SDA.
3. The firmware reads the byte and branches.

The component that opens the door is the **host firmware**, and it acts on a byte that arrived on two exposed traces. The element's key was never at risk, and it never needed to be. Nobody has to extract a key to forge a "1".`,
    {
      t: 'predict',
      q: "An adversary with the enclosure open solders two wires to the I2C traces and inserts a small device that passes traffic through, except that it replaces the secure element's one-byte answer. What has the secure element's tamper resistance contributed to stopping this?",
      choices: [
        {
          t: 'Nothing: the forged answer never touches the element or its key',
          ok: true,
          why: `The host takes the decision, and it takes it on an unauthenticated byte. Hardening the chip that produced the genuine byte does nothing to authenticate the wire that carried it.`,
        },
        {
          t: 'It stops the attack, because the element detects the extra load on the bus',
          why: `A secure element senses attacks on its own package: voltage, light, probing of the die. The bus is a different matter. I2C is open-drain and tolerates extra devices by design.`,
        },
        {
          t: 'It stops the attack, because I2C addresses prevent a second device from answering',
          why: `An address selects which device should respond. Nothing in the protocol proves which device did respond, and any device on the wires can drive SDA.`,
        },
        {
          t: "It slows the attack, because the adversary must first extract the element's key",
          why: `You don't need a key to send the value 1. The key protects statements that are checked cryptographically, and this answer isn't checked at all.`,
        },
      ],
      reveal: `A hardened component only protects the decisions that are *cryptographically bound* to it. The device in this question is called an [[Interposer]]: something inserted on a bus that passes traffic through and changes what it chooses. Putting one on the bus is cheap compared with attacking the element, so the adversary takes the cheap path. The same reasoning applies to a TPM that returns an unsealed key in clear.`,
    },
    `### Three ways to fix it, in increasing strength

**Authenticate the answer.** At manufacture, the host and the element are *paired*, which means a shared secret is written into both. In the host, it goes into the best storage the host has. Then, for each verification, the host sends a fresh random challenge, and the element returns its answer together with a MAC computed over the answer and the challenge.

This defeats the interposer in two ways. It can't compute the MAC, because it doesn't have the shared secret. And a "valid" answer it recorded earlier fails against a new challenge, which is the freshness rule from the Replay lesson. Several secure elements provide this as a feature, under names such as an I/O protection key or a secure channel. Check the datasheet for the exact mechanism.

**Encrypt and authenticate the whole bus session.** Some elements support a standard secure channel protocol, and TPM 2.0 has encrypted sessions. Use this when secrets cross the bus as well as yes/no answers.

**Make the element's output something that cannot be faked.** Here you stop asking "is this valid?" altogether. You design the protocol so that the door opens only if the host obtains a value that depends on the element's secret. A session key from a key agreement is one such value, where the host then needs that key to decrypt the next message. A forged answer yields the wrong key, and the exchange fails by itself. This removes the branch on one byte that an interposer or a glitch can flip.

Pairing has a cost, and you should see it clearly. The host now stores a pairing secret, so the host's storage and debug lock matter again. That's acceptable. An attacker who extracts one unit's pairing secret can forge answers on that unit, but they've already had to defeat its MCU to get there. The attack no longer costs two wires.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Common mistake: treating the secure element as the place where security happens',
      md: `A secure element protects the keys inside it. It does not make the decisions taken outside it trustworthy.

In a design review, these are the signs of this mistake:

- The host branches on an unauthenticated status byte.
- The host reads a secret out of the element into RAM at boot and keeps it there. The element is then an expensive EEPROM.
- The same pairing secret is used on every unit.
- The element will sign any blob the host presents, using a key that also identifies the device.

For each command your design sends to the element, ask what an attacker gains by (a) forging the reply and (b) sending the command themselves from compromised host code.`,
    },
    `## A lifecycle decoder that fails closed

Let's go back to the lifecycle state and write the code that reads it. The value is read from fuses on every boot, and everything else depends on it, so the decoder has to be right.

The encoding below uses the one-way property of fuses. Each transition burns one more bit, so the legal values fill up from the bottom bit, like the column in a thermometer. That's why the code comment calls them "thermometer" patterns. The numbers are for a fictional chip. A real part defines its own encoding in ROM, and your firmware reads the state the ROM reports.`,
    {
      t: 'figure',
      caption:
        "The legal lifecycle patterns of this lesson's fictional chip. Each transition burns one more fuse bit, so the arrows only go right, and no state has debug open while its keys are usable.",
      svg: `<svg viewBox="0 0 700 230" xmlns="http://www.w3.org/2000/svg" fill="currentColor" font-family="inherit" font-size="14" role="img" aria-label="Lifecycle states Test, Provisioned, Secured, Returned, Decommissioned with their fuse patterns"><rect x="6" y="30" width="120" height="120" rx="6" fill="var(--warn-soft)" stroke="var(--warn)"/><rect x="148" y="30" width="120" height="120" rx="6" fill="var(--ok-soft)" stroke="var(--ok)"/><rect x="290" y="30" width="120" height="120" rx="6" fill="var(--ok-soft)" stroke="var(--ok)"/><rect x="432" y="30" width="120" height="120" rx="6" fill="var(--warn-soft)" stroke="var(--warn)"/><rect x="574" y="30" width="120" height="120" rx="6" fill="var(--surface)" stroke="currentColor"/><g text-anchor="middle"><text x="66" y="56" font-weight="bold" fill="currentColor">Test</text><text x="208" y="56" font-weight="bold" fill="currentColor">Provisioned</text><text x="350" y="56" font-weight="bold" fill="currentColor">Secured</text><text x="492" y="56" font-weight="bold" fill="currentColor">Returned</text><text x="634" y="56" font-weight="bold" font-size="13" fill="currentColor">Decommissioned</text><text x="66" y="82" fill="currentColor">0000</text><text x="208" y="82" fill="currentColor">0001</text><text x="350" y="82" fill="currentColor">0011</text><text x="492" y="82" fill="currentColor">0111</text><text x="634" y="82" fill="currentColor">1111</text><text x="66" y="108" font-size="13" fill="currentColor">debug: open</text><text x="208" y="108" font-size="13" fill="currentColor">debug: closed</text><text x="350" y="108" font-size="13" fill="currentColor">debug: closed</text><text x="492" y="108" font-size="13" fill="currentColor">debug: open</text><text x="634" y="108" font-size="13" fill="currentColor">debug: closed</text><text x="66" y="132" font-size="13" fill="currentColor">keys: none</text><text x="208" y="132" font-size="13" fill="currentColor">keys: usable</text><text x="350" y="132" font-size="13" fill="currentColor">keys: usable</text><text x="492" y="132" font-size="13" fill="currentColor">keys: unusable</text><text x="634" y="132" font-size="13" fill="currentColor">keys: unusable</text></g><path d="M128 90H138M270 90H280M412 90H422M554 90H564" stroke="currentColor" stroke-width="2" fill="none"/><path d="M146 90L137 85V95ZM288 90L279 85V95ZM430 90L421 85V95ZM572 90L563 85V95Z" fill="currentColor"/><rect x="60" y="172" width="580" height="44" rx="6" fill="var(--bad-soft)" stroke="var(--bad)"/><text x="350" y="199" text-anchor="middle" font-size="13" fill="currentColor">Any other pattern (1011, 0101, ...): LC_INVALID, no debug and no keys</text></svg>`,
    },
    code(LC_DECODE, 'host-tested', {
      caption:
        'This was compiled with gcc -Wall -Wextra -std=c11 and tested on the host over all 16 bit patterns. On a target, combine it with the redundant-read pattern from the Fault injection lesson.',
      explain: [
        {
          lines: '5-8',
          md: `There's one bit per transition. A fuse can't return to 0, so the device can never move back to an earlier state, whatever code runs.`,
        },
        {
          lines: '23-30',
          md: 'This is an explicit list of the five legal patterns. You might expect the decoder to test single bits (`if (raw & LC_BIT_SECURED)`). It deliberately avoids that, because a single-bit test would accept patterns the design never writes.',
        },
        {
          lines: '29',
          md: 'Any other pattern, `0101` for example, means the fuses were disturbed or attacked. `LC_INVALID` matches neither of the two permission functions below, so a unit in that state gets no debug and no keys.',
        },
        {
          lines: '34-37',
          md: `The function grants debug by naming the states that allow it. So if someone adds a new state later, that state is denied by default.`,
        },
        {
          lines: '40-43',
          md: `Compare this with the debug function: no state appears in both. That's the lifecycle rule from earlier, written in a form a unit test can check.`,
        },
      ],
    }),
    {
      t: 'check',
      questions: [
        {
          q: 'A developer "simplifies" the debug permission function as shown. Which consequence breaks the lifecycle rule?',
          kind: 'code',
          code: `bool lc_debug_allowed(lc_state_t s)
{
    return s != LC_SECURED;
}`,
          lang: 'c',
          choices: [
            {
              t: 'A provisioned unit gets debug while its keys are usable',
              ok: true,
              why: `\`LC_PROVISIONED\` is not \`LC_SECURED\`, so debug is now granted, and \`lc_device_keys_usable\` still returns true for it. Debug and keys now coexist in one state. \`LC_INVALID\` also gets debug, so a disturbed fuse pattern opens the port.`,
            },
            {
              t: 'A returned unit loses debug, so failure analysis stops',
              why: `\`LC_RETURNED\` is not \`LC_SECURED\`, so the new test still grants it debug. Work through the comparison for each state in the enum.`,
            },
            {
              t: 'A secured unit gets debug, as the test is now inverted',
              why: `\`LC_SECURED\` is the one state the new line still refuses. The damage is in the states it now lets through.`,
            },
            {
              t: 'Nothing, as lc_decode still rejects the bad patterns',
              why: `The decoder maps bad patterns to \`LC_INVALID\`, but that only helps if the permission functions deny it. A function that grants by default lets it through.`,
            },
          ],
        },
      ],
    },
    `Now let's test the decoder against an adversary. Suppose they can cause extra fuse bits to be programmed on a secured unit, which reads \`0011\`. Bits can only be added, so the patterns they can reach are \`0111\`, \`1011\` and \`1111\`. Take them in turn:

- \`0111\` is the returned state. Debug opens, and the keys are unusable.
- \`1011\` is invalid. Nothing is granted.
- \`1111\` is decommissioned.

None of the three gives debug and keys together, so the decoder holds up.

The decoder is only half of the rule, though. The firmware has an obligation too. The routine that performs the transition to *returned* must destroy the device secrets (burn a key-revoke bit, overwrite the key slot) **before** it burns \`LC_BIT_RETURNED\`. It must also tolerate losing power between those two steps, by repeating the erase on the next boot.

To see how the anchor in fuses relates to the chain it supports, go back to the simulation from the Secure boot lesson, this time with one specific question in mind.`,
    widget(
      'secure-boot-chain',
      { platform: 'generic' },
      'Swap the key that the first stage trusts, and watch which stages can no longer detect anything. Everything the chain proves is relative to that one stored value. That value, together with the code that reads it, is the root. This simulation models a generic chain and does not represent any particular chip.',
      'Chain of trust: what the root anchors',
    ),
    {
      t: 'worked',
      title: 'Ordering the return transition so a power cut is safe',
      problem: `A secured unit (fuse pattern \`0011\` in this lesson's encoding) comes back for failure analysis. The routine that moves it to the returned state has two irreversible steps:

- **E**: destroy the device secrets (burn a key-revoke bit, overwrite the key slot);
- **R**: burn \`LC_BIT_RETURNED\`, so the pattern becomes \`0111\`.

Power can be lost at any moment. Using the decoder above, decide the order of the two steps, and what the next boot must do if the routine was interrupted.`,
      steps: [
        {
          ask: 'Suppose R runs first and power is lost before E. What state is the unit in?',
          md: `The pattern reads \`0111\`, so \`lc_decode\` returns \`LC_RETURNED\` and \`lc_debug_allowed\` returns true. E never ran, so the key material is still in its slot. \`lc_device_keys_usable\` returns false, but that is a check in firmware, and a debugger on an open port is not bound by it. This is the state the lifecycle rule forbids: debug open with secrets present.`,
        },
        {
          ask: 'Now suppose E runs first and power is lost before R.',
          md: `The pattern still reads \`0011\`, so the unit is \`LC_SECURED\`: debug closed. The secrets are gone. The unit can no longer do anything that needs its keys, but nothing is exposed. The intermediate state fails closed, so E goes first.`,
        },
        {
          ask: 'What must the next boot do when it finds that half-finished state?',
          md: `It sees "secured, but key-revoke bit set" and finishes the job: repeat E (overwriting an already erased slot changes nothing), then burn R. That is the lesson's requirement to tolerate losing power by repeating the erase on the next boot. Each step has to be safe to run twice.`,
        },
        {
          ask: 'How do you test the routine before a real unit comes back?',
          md: `In a host build, simulate a reset after each step, and at each point check what the decoder returns and whether secrets are present. Only then run it on a development unit you own and can afford to consume, with a throwaway key, because both steps burn fuses and cannot be undone.`,
        },
      ],
      takeaway: `Destroy, then open. With a one-way medium, order the irreversible steps so that every intermediate state fails closed, make each step safe to repeat, and test every power-cut point on a host build before you spend a chip.`,
    },
    `## How you detect a weak root

You can find most problems with a root on paper, before any hardware exists. These are the review questions that do it:

- What is the first instruction that executes after reset, and who can change it?
- For each fuse-backed value: who can still write the unprogrammed bits? Are unused key slots revoked, and is the fuse block write-protected after provisioning?
- Which keys can software read back? To find out, run the provisioning script on a development unit you own, then try to read each key through the normal API. If a key reads back, it isn't hardware-protected.
- What happens to key generation when the TRNG health test fails, or when its required clock is off?
- For each external trust chip: is its reply authenticated and fresh? Is its reset tied to the system reset? What can host code ask it to do after a firmware compromise?
- In which lifecycle state do returned units arrive at your repair bench, and what secrets are present at that moment?

## Choosing: MCU-internal features, a secure element, or a TPM`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Design decision: which root for which product',
      md: `Start from the threat model: who is the adversary, and what do they have access to? Then find the row that matches your product.

| If the product… | Prefer | Because | And accept |
|---|---|---|---|
| needs verified boot, encrypted storage and a per-device key, against remote adversaries and casual physical access | **MCU-internal** ROM, fuses, HUK, TRNG | No extra part, no exposed bus, the root shares a die with the code that uses it | Resistance to bench attacks is whatever the MCU offers; often unevaluated |
| holds an identity or credential whose extraction would damage many parties (cloud identity, payment, consumables authentication), with adversaries who own the device and have a bench | **Secure element**, paired with the MCU | Evaluated resistance to side-channel, fault and invasive attack; keys can be provisioned by the element vendor so your factory never sees them | A bus to authenticate, a pairing step at manufacture, a second supply chain |
| runs a rich OS, needs to seal disk keys to boot state, or must prove its software state to a remote verifier using standard tooling | **TPM** (discrete or firmware) | Standard commands, PCRs, sealing and quotes; supported by Linux and bootloaders | More software to integrate; bus and reset line to protect on a discrete part |

You can combine these. A common arrangement is MCU-internal secure boot anchoring everything, with a secure element holding only the identity key.

Do not add a chip to compensate for an open debug port or unverified boot. An external root does nothing while the host firmware can be replaced.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: "A product's only secret is a per-device network key. Its debug port is open and its boot is unverified. The team proposes adding a secure element to hold the key. What does the element change?",
          kind: 'security',
          choices: [
            {
              t: 'Little, while anyone can replace the host firmware',
              ok: true,
              why: `The key can no longer be copied out, but replaced host firmware can still ask the element to use it, and any pairing secret on the host is readable through the open port. Closing debug and verifying boot come first.`,
            },
            {
              t: 'The key is now safe, as the element never exports it',
              why: `Extraction is only one threat. The lesson showed that whoever controls the host can request operations with the key, and here anyone can take control of the host.`,
            },
            {
              t: 'Debug lock is now unneeded, as the key left the MCU',
              why: `The debug port gives control of the host, and the host is what talks to the element and makes the decisions. Moving the key does not make that control harmless.`,
            },
            {
              t: 'Only the bus is left to fix, and pairing will fix it',
              why: `A pairing secret has to be stored in the host, and with debug open it can be read out. The bus is not the only remaining weakness.`,
            },
          ],
        },
      ],
    },
    {
      t: 'exercise',
      prompt: `For each product, choose the root-of-trust arrangement and justify it in two sentences. Name one thing your choice does **not** protect.

1. A battery-powered soil-moisture sensor, sold in thousands, that reports over a low-power radio. Its only secret is a per-device network key. A stolen unit should not compromise others.
2. A printer that must reject counterfeit ink cartridges. The cartridge is in the customer's hands; a successful clone would be manufactured by the hundred thousand.
3. An industrial gateway running embedded Linux with an encrypted data partition. The operator's server must refuse connections from gateways whose boot software was altered.`,
      hints: [
        `Start with the threat model for each product. Write down who has physical possession of it, and what one successful extraction is worth to them.`,
        `In product 2, think about which side of the link needs the hardened chip: the printer, the cartridge, or both. Which of them does the adversary want to copy?`,
        `Product 3 asks for two things that a TPM is designed to do. Name them, then state what must be true of the code that takes the first measurement.`,
      ],
      solution: `Here is one reasonable set of answers. It isn't the only one.

1. **MCU-internal.** Put a per-device key in read-protected fuses or a hardware key store, lock debug and turn secure boot on. That limits a bench attack to the one stolen unit, which is the stated goal. A secure element would add cost and standby current for little gain. *Not protected:* the key of a unit that an adversary dismantles and attacks with fault or side-channel equipment.
2. **Secure element in the cartridge**, authenticated by challenge-response against a public key or certificate chain held in the printer. The clone-maker needs the cartridge's private key, so that's the key that needs evaluated tamper resistance. Per-cartridge keys and certificates allow revocation. The printer holds only public material, so what it needs is integrity (verified boot), and it has no secret to keep. *Not protected:* a printer whose firmware has been replaced to skip the check, and refilled genuine cartridges unless the element also keeps a usage counter.
3. **TPM** with measured boot. Seal the disk key to PCR values, and have the server require a quote. Verified boot from the SoC's ROM and fuses should protect the first measuring stage. *Not protected:* a runtime compromise after boot, because the PCRs describe what was loaded and say nothing about what the running system has become since. Also not protected is a discrete TPM's bus, unless you use encrypted sessions.`,
    },
    `## Verifying the root

Once you've chosen and configured a root, how do you show it works? You need four kinds of evidence.

- **Configuration evidence.** Keep a provisioning record for each unit: the fuse values written, the key slots revoked, the lifecycle state reached. Read the summary back from each unit on the line and compare it with the record. The Secure boot lesson explained why enabling these settings for the first time in production is a mistake.
- **Negative tests on units you own.** A modified first stage must not boot. A debugger must not attach in the secured state. A key must not read back. A forged or replayed reply from the trust chip must be rejected. You can inject that reply with a host-side test double before you have an interposer.
- **Failure behaviour.** In a host build, force the TRNG health-test failure path and the invalid-lifecycle path. Confirm that both stop, and that neither falls back to a weaker mode.
- **Supplier evidence.** For secure elements and TPMs, the certification report or security target says which attacks were evaluated. Read its assumptions section, because it lists what you as the integrator must do for the claims to hold.

## Harder application: redesigning a return path

This one is for you to work through. A medical-device maker services returned units. Under the current procedure, a technician connects to the service UART, authenticates with a password shared by all technicians, and issues a command that re-enables the debug port so the fault can be diagnosed. The procedure leaves three keys untouched: the unit's device key, its patient-data encryption key and its cloud identity key (which is in a secure element). The stated reason is "so that the unit can be returned to the patient without re-provisioning".

Redesign the return path as a lifecycle. Your answer should state:

- which secrets are destroyed, and when;
- what authenticates the transition, and why a shared password fails the tests from the Authentication weaknesses lesson;
- what the secure element should refuse to do once the host is in the returned state, and how it could know;
- what must happen before a repaired unit goes back into service.

Then identify the residual risk your design accepts.`,
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: negative tests that lock the unit',
      md: `Some of the negative tests above need a unit in its secured state, and getting there is permanent: once debug is closed, the probe that would have let you reflash a mistake is gone. Run those tests on a development unit you own and can afford to leave in that state, and only after the signed update path has been shown to work on it, because that path is then the only way to change its firmware.

Keep the failure paths (a failed TRNG health test, an invalid lifecycle pattern) in a host build, so that you exercise them without spending a chip. Never run any of these tests on a unit that someone else depends on.`,
    },
    {
      t: 'refs',
      items: [
        {
          title: 'NIST SP 800-193: Platform Firmware Resiliency Guidelines',
          url: 'https://csrc.nist.gov/pubs/sp/800/193/final',
          note: 'Where the split into roots of trust for update, detection and recovery comes from',
        },
        {
          title: 'NIST SP 800-90B: Recommendation for the Entropy Sources Used for Random Bit Generation',
          url: 'https://csrc.nist.gov/pubs/sp/800/90/b/final',
        },
        {
          title: 'Trusted Computing Group: TPM 2.0 Library specification',
          url: 'https://trustedcomputinggroup.org/resource/tpm-library-specification/',
          note: 'The specification that defines PCRs, sealing, quotes and sessions',
        },
        {
          title: 'Trusted Computing Group: DICE architectures work group',
          url: 'https://trustedcomputinggroup.org/work-groups/dice-architectures/',
        },
        {
          title: 'PSA Certified: security model and lifecycle resources',
          url: 'https://www.psacertified.org/',
          note: 'Covers lifecycle states and root-of-trust services for Arm-based devices',
        },
        {
          title: 'CWE-1326: Missing Immutable Root of Trust in Hardware',
          url: 'https://cwe.mitre.org/data/definitions/1326.html',
        },
        {
          title: 'CWE-1241: Use of Predictable Algorithm in Random Number Generator',
          url: 'https://cwe.mitre.org/data/definitions/1241.html',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A microcontroller has no boot ROM that verifies signatures. The team puts a verifying bootloader in the first flash sector. What is the root of trust for code integrity on this device?',
      kind: 'arch',
      choices: [
        {
          t: 'The flash sector holding the bootloader, plus the bits that protect it',
          ok: true,
          why: `It's the first code to run and nothing checks it, so the design has to assume it's correct. How good a root it is depends entirely on how strong the write protection and debug lock are.`,
        },
        {
          t: 'The signing key held on the build server, because every image depends on it',
          why: `The signing key authorises images, but the device never sees it. On the device, the anchor is whatever code runs unverified, together with whatever value that code compares against.`,
        },
        {
          t: 'The application, because it is the largest part of the system and runs the longest',
          why: `Being large or running for a long time doesn't make code trusted. The application is the thing being verified, so it sits at the far end of the chain from the root.`,
        },
        {
          t: 'There is none, because a root of trust is by definition a mask ROM',
          why: `A root of trust is defined by its position: it's whatever the system must assume without checking. So a device always has one, even if it's a weak one.`,
        },
      ],
    },
    {
      q: 'A host MCU asks a secure element to verify a signature and unlocks on a one-byte "valid" reply over I2C. Which change removes the weakness at the lowest cost in parts?',
      kind: 'security',
      choices: [
        {
          t: 'Have the element MAC its reply over a fresh host challenge with a pairing key',
          ok: true,
          why: `Now nobody can forge or replay the reply without a secret that the bus never carries. This uses a feature many elements already have, and it adds no component.`,
        },
        {
          t: 'Move the I2C traces to an inner PCB layer, because hidden traces cannot be probed',
          why: `Burying the traces makes it harder to attach wires, but the signals still come to the surface at both chips' pins. And the reply is still unauthenticated.`,
        },
        {
          t: 'Replace the secure element with a certified TPM, because TPM replies are always encrypted',
          why: `A TPM's bus carries plain data unless the software sets up authenticated or encrypted sessions. Changing the part doesn't change an unauthenticated design.`,
        },
        {
          t: 'Ask the element three times and take a majority vote, because an attacker cannot forge every reply',
          why: `A device sitting on the bus can alter every reply as easily as it alters one. Redundancy helps against transient faults. What you have here is an impostor that stays put.`,
        },
      ],
    },
    {
      q: 'Verified boot and measured boot both hash each stage. What is the essential difference?',
      kind: 'concept',
      choices: [
        {
          t: 'Verified boot refuses a bad stage; measured boot records it for a later decision',
          ok: true,
          why: `Verified boot enforces at load time, by checking against a signature. Measured boot accumulates digests, so that unsealing or a remote verifier can decide later, based on what actually ran.`,
        },
        {
          t: 'Verified boot uses hashes while measured boot uses encryption of each stage',
          why: `Both of them rely on hash functions. Measurement extends digests into registers, and it doesn't encrypt the stages.`,
        },
        {
          t: 'Measured boot is the stronger replacement, because it needs no trusted first stage',
          why: `Some code has to take the first measurement, and that code must itself be trusted. If it can lie, every later register value is meaningless.`,
        },
        {
          t: 'Verified boot protects flash contents while measured boot protects RAM at run time',
          why: `Both of them describe what was loaded at boot. Neither one observes changes to memory after a stage has started running.`,
        },
      ],
    },
    {
      q: 'Using the lifecycle encoding from the lesson, a secured unit reads the fuse value shown. What does the decoder return, and what is granted?',
      code: C`
raw & LC_MASK == 0x0B        /* binary 1011 */`,
      kind: 'code',
      choices: [
        {
          t: '`LC_INVALID`: no debug and no keys',
          ok: true,
          why: `1011 isn't one of the five thermometer patterns, so the switch falls to the default case. That returns the invalid state, and neither permission function accepts it.`,
        },
        {
          t: '`LC_SECURED`: keys usable, because bits 0 and 1 are both set',
          why: `That's the result you'd get by testing individual bits, and it's exactly why the decoder matches whole patterns. A pattern the design never writes is evidence of tampering.`,
        },
        {
          t: '`LC_DECOMMISSIONED`: bit 3 is set and it is the highest state',
          why: `The decoder doesn't go by the highest set bit. Decommissioned is exactly 1111. Any other pattern with bit 3 set falls through to the default case.`,
        },
        {
          t: '`LC_RETURNED`: debug opens, since the pattern lies past secured',
          why: `Returned is exactly 0111. If the decoder granted debug on any unfamiliar pattern, an attacker could open the port by disturbing one fuse.`,
        },
      ],
    },
    {
      q: "A driver reads 32 bytes from the MCU's random-number register to make a key. The manual says the generator needs a specific clock source enabled, and the firmware has not enabled it. What is the most likely outcome?",
      kind: 'circuit',
      choices: [
        {
          t: 'The read succeeds and the key is predictable, with no error raised',
          ok: true,
          why: `The register still returns values when its noise source isn't running. Nothing downstream can tell a low-entropy key from a good one, and that's why health tests and preconditions matter.`,
        },
        {
          t: 'The read blocks forever, because hardware never returns data that is not random',
          why: `Some generators do have a ready flag, but many return whatever the register holds. Don't rely on the hardware to refuse.`,
        },
        {
          t: 'The key is fine, because conditioning through a hash restores full entropy',
          why: `A hash spreads the unpredictability of its input across its output, but it can't add any. Feed it low-entropy input and the key comes from a small set that an attacker can search.`,
        },
        {
          t: 'The MCU takes a hard fault, because the peripheral is unclocked',
          why: `That depends on the chip and on which clock is missing. In the case the manuals warn about, the peripheral responds normally, and the only thing lost is the quality of the noise.`,
        },
      ],
    },
    {
      q: "A discrete TPM's reset pin is wired to a test pad, separate from the processor reset. Why does this undermine measured boot?",
      kind: 'circuit',
      choices: [
        {
          t: 'PCRs can be cleared and refilled with clean measurements while altered code runs',
          ok: true,
          why: `Resetting only the TPM returns the registers to their initial state. The adversary then extends them with the expected values, and from then on sealing and quotes reflect a boot that never happened.`,
        },
        {
          t: 'Resetting the TPM erases its stored keys, so the device can no longer attest',
          why: `Persistent keys survive a reset. That's what makes them persistent. Think about which state in the TPM is volatile, because that's the state a reset affects.`,
        },
        {
          t: 'The test pad adds capacitance that corrupts SPI traffic to the TPM',
          why: `A reset line isn't part of the SPI data path, and a pad's capacitance is negligible at these speeds. The problem here is in the logic of the design, and nothing electrical is wrong.`,
        },
        {
          t: 'It does not: the TPM signs its PCRs, so any reset is visible to the verifier',
          why: `A quote signs the register values as they are at that moment. It carries no proof that the TPM and the processor were reset together.`,
        },
      ],
    },
    {
      q: 'After a remote exploit gives an attacker code execution on the host MCU, what can they do with a private key held in a properly used secure element?',
      kind: 'security',
      choices: [
        {
          t: 'Request operations with it while they control the host, but not copy it',
          ok: true,
          why: `The element protects the key against extraction. But it serves whoever issues commands, so the attacker can misuse the key until you recover the host. After that, the key is still valid.`,
        },
        {
          t: 'Nothing at all, because the element refuses commands from compromised firmware',
          why: `A basic element can't tell good host code from bad. Unless the design ties its use to verified boot state, it answers any well-formed command.`,
        },
        {
          t: "Read it out over I2C, because the host is the element's bus controller",
          why: `Controlling the bus lets you send commands. But no command exists that exports a non-exportable private key.`,
        },
        {
          t: 'Overwrite it with their own, because the host owns the key slots',
          why: `The write policy for each slot is fixed at provisioning and then locked. If the identity slot is configured correctly, the host can't rewrite it.`,
        },
      ],
    },
  ],
} satisfies Lesson;
export const TESTED = { LC_DECODE };
