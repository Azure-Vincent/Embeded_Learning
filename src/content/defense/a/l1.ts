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
  minutes: 55,
  summary:
    'What a device has to trust without being able to check it: boot ROM, fuses, device-unique keys, random number generators, secure elements and TPMs. What each one protects, what it leaves exposed, and how to choose.',
  skills: ['def-a-rot-inventory', 'def-a-rot-select', 'def-a-lifecycle'],
  blocks: [
    `## What this lesson covers and why it matters

Every security mechanism on a device rests on a few components that nothing else checks: the first code to run after reset, the fuses that hold a key digest and the configuration, a device-unique key, the random number generator, and on some boards a secure element or a TPM. These are the hardware roots of trust. A flaw in one of them undermines every control built on top of it, and most of them cannot be corrected by a firmware update.

The Secure boot lesson in Embedded Security showed a chain in which each stage verifies the next. The Key management lesson listed where keys can live. Both lessons leaned on things they did not examine: a first stage that nobody verifies, fuses that hold a key digest, "hardware-held" keys. This lesson examines those things: what each root protects, what it leaves exposed, and how to choose between them.

The question a design review asks of every security decision is which component makes the decision and what that component trusts in order to make it. A design that adds a hardened chip without answering this question can leave the decision outside the chip. The worked example later in the lesson, a door controller with a secure element, shows this.

## What a root of trust is

A [[Root of trust]] is a component whose correct behaviour the rest of the system **assumes and cannot check**. That is a definition by position, not by quality. Verification has to stop somewhere: stage 2 is checked by stage 1, stage 1 by the ROM, and the ROM by nothing. Whatever sits at the end of that regress is the root, whether or not it deserves the role.

Three consequences follow.

- **A root of trust is trusted, which is different from trustworthy.** If the first code to run lives in rewritable flash, that flash content is your root of trust. It is a poor one, but it holds the position.
- **A root cannot be fixed in the field by the mechanism it anchors.** A flaw in boot ROM stays in every unit built with that mask. This is the argument for making the root small: less code, fewer flaws that are permanent.
- **Each root is trusted for a specific job.** The Trusted Computing Group (TCG) vocabulary separates a root of trust for *measurement* (it records what was loaded), for *storage* (it holds secrets and integrity values) and for *reporting* (it signs statements about the other two). NIST SP 800-193 uses a similar split for firmware: roots for update, detection and recovery. One chip may fill several of these jobs, or a board may spread them across chips.

A useful test for any candidate: *can the adversary in my threat model change it, read its secret, or make the rest of the system ignore it?* The third question is the one teams forget. It is the review question from the start of this lesson: which component decides, and what does it trust in order to decide?

## The building blocks inside the microcontroller

### Immutable first code

The [[Mask ROM]] is written into the silicon when the chip is made. It runs first after reset, reads its configuration from fuses, and decides what to load. Its properties as a root:

- An adversary without a semiconductor lab cannot modify it. Neither can you.
- It is small, but it is not empty. It parses image headers, drives a flash interface, and on many chips implements a serial download mode. Each of those is code that handles outside input before any of your checks exist. The Insecure bootloaders lesson covered what happens when that code is too permissive.
- You do not get to read it on most parts. You are trusting the vendor's implementation and the vendor's advisories. Subscribe to them: a ROM flaw is mitigated by fuse settings or by a new silicon revision, never by an update.

Some microcontrollers have no verifying ROM. The usual substitute is a first-stage bootloader in internal flash, made permanent with write protection and a locked debug port. That gives you a root that is immutable only as long as the protection bits hold; state that assumption in the design.

### Fuses: configuration and key hashes that cannot be undone

[[OTP memory]] (one-time-programmable; on many chips implemented as [[eFuse]] bits) stores the few facts that must outlive every firmware image. From the earlier lessons you know two of them: the digest of the secure-boot public key, and the anti-rollback counter. Look at fuses now as a root of trust in their own right:

| What the fuses hold | Why it has to be in fuses | What to check in the manual |
|---|---|---|
| Digest of the boot verification key (often several slots, with revoke bits) | The ROM needs a value the flash cannot override | How many slots, and whether unused slots can be burned by an attacker who gets code execution. Unused key slots should be revoked or locked at provisioning. |
| Secret keys (storage encryption, device-unique key) | Flash is readable by whoever defeats read-out protection | Is there a read-protect bit that hides the key from software while hardware can still use it? Is it set by your provisioning script? |
| Security configuration (debug disable, download-mode disable, secure boot enable) | These must not be reversible by software | Which bits are irreversible, and which are only "sticky until reset" |
| Lifecycle state | The device must know which phase of life it is in | The exact states and the legal transitions for this chip |

Two physical facts shape every design with fuses. A bit moves in one direction only (unprogrammed to programmed), so any encoding must stay safe when extra bits are set. And fuses are read by a state machine or by ROM code early in boot, into shadow registers on many chips; that read is a moment a fault can disturb, which is why the Fault injection lesson asked for redundant, fail-closed decoding.

### Lifecycle states

A chip on the production line has to allow things a chip in a customer's hands must refuse: writing keys, attaching a debugger, running unsigned test code. A **[[Lifecycle state]]** is a fuse-backed value that tells the ROM and the firmware which rules apply. Names differ by vendor, but the pattern is constant:

| State (generic name) | Debug | Device secrets | Runs |
|---|---|---|---|
| Manufacturing / test | Open | None present yet | Anything |
| Provisioned | Being closed | Written, usable | Signed code |
| Secured / deployed | Closed, or authenticated only | Usable | Signed code only |
| Returned for analysis (RMA) | Reopened | **Erased or made unusable first** | Vendor diagnostics |
| Decommissioned | Closed | Unusable | Nothing useful |

Arm's Platform Security Architecture and several chip vendors define their own state lists with more detail (for example distinguishing which party's secrets a debug session may expose). Use the list in your chip's security manual; do not transplant names from another vendor.

The rule that makes a lifecycle a security mechanism: **transitions go forward only, and no state grants both debug access and access to device secrets.** The return-for-analysis state is where designs break this rule, by reopening debug while keys are still readable.

### A device-unique key

The Key management lesson argued for per-device keys so that one extracted key is worth one device. The hardware primitive behind that is a **[[Hardware unique key]]** (HUK): a secret that differs per chip and that software can use but not read. It is provisioned in one of three ways:

- **Injected** at the factory into read-protected fuses. Simple; the factory equipment sees the key, so the factory is inside your trust boundary.
- **Generated on the chip** from its own random number generator at first boot and burned into fuses. Nobody outside the chip ever sees it; you depend on the generator working on that first boot.
- **Derived from silicon variation** by a [[PUF]] (physically unclonable function), which reconstructs the same value at each power-up from manufacturing differences plus stored helper data. Nothing secret is stored while the chip is off. Reliability across temperature and ageing is the vendor's problem to demonstrate; ask for the data.

The HUK is rarely used directly. Firmware asks the hardware to derive purpose-specific keys from it (a storage key, an attestation key), so that a leak of one derived key does not expose the others. That is the key hierarchy you already know, with its top key held by silicon.

### A true random number generator

Every key generated on the device, every nonce and every challenge depends on unpredictable numbers. A [[TRNG]] samples a physical noise process (thermal noise in a ring oscillator, a metastable latch) and is a root of trust because nothing downstream can detect that its output is predictable: a biased key looks like any other key.

What to require of it, following the structure of NIST SP 800-90B (entropy sources) and SP 800-90A (deterministic generators):

- **Raw noise is not uniform.** An entropy source delivers less than one bit of unpredictability per output bit. The estimate that matters is *min-entropy*, the unpredictability of the most likely outcome.
- **Conditioning and a [[DRBG]].** Raw samples are compressed with a cryptographic function and used to seed a deterministic generator. Application code should draw from the DRBG, not from the raw register.
- **Health tests.** A noise source can fail silently: a stuck oscillator outputs a constant. Continuous tests (for example a repetition-count test) must run in the driver, and their failure must stop key generation, not log a warning.
- **Preconditions.** Many MCU generators only produce entropy when a particular clock or radio is running. This is chip-specific and documented; a driver that reads the register without meeting the condition gets numbers that look random and are not.`,
    {
      t: 'exercise',
      prompt: `A device generates a 256-bit key on first boot. The chip's documentation states that the raw noise source has been assessed at 0.5 bits of min-entropy per raw bit. What is the minimum number of raw bits that must be fed into the conditioning function for the key to carry 256 bits of entropy? (Real designs add margin; give the bare minimum.)`,
      hints: ['Min-entropy adds across independent samples: n raw bits carry n × 0.5 bits.', 'Solve n × 0.5 = 256.'],
      answer: { type: 'number', value: 512, tol: 0, unit: 'bits' },
      solution: `512 raw bits. Each raw bit contributes half a bit of unpredictability, so 256 / 0.5 = 512. A conditioning function cannot create entropy; it only concentrates what went in. If the firmware hashed 256 raw bits into a 256-bit key, the key would have the *length* of a strong key and the strength of a 128-bit one. SP 800-90B and vendor application notes ask for margin on top of this minimum.`,
    },
    `## Roots of trust as separate chips

### Secure element

A [[Secure element]] is a separate, tamper-resistant microcontroller in a small package, reached over I2C (most common), SPI or a single-wire interface. It stores keys in memory the host cannot read and offers a fixed command set: generate a key pair, sign, verify, derive a shared secret, count monotonically, produce random numbers. Its hardware is built against the bench attacks from the Side channels, Fault injection and Physical tampering lessons: shields, sensors, internal regulation, evaluated countermeasures.

**What it provides:** a private key that survives the complete compromise of the host firmware, in the sense that the key cannot be *copied out*.

**What it does not provide:**

- **Protection against use.** The element answers whoever speaks on the bus. If an attacker runs code on the host, the attacker can ask for signatures. The key is not stolen, but it is being used on the attacker's behalf, for as long as they hold the device. Controls that help: usage counters, requiring host authentication before sensitive commands, and limiting what one key is allowed to sign.
- **Knowledge of what the host is running.** A basic secure element does not measure the host firmware. It will serve a tampered image as readily as a good one unless the design links the two (for example, the element releases a secret only after the host proves something tied to verified boot).
- **Protection of the bus.** The wires between the host and the element are ordinary PCB traces.

### TPM

A **[[TPM]]** (Trusted Platform Module) is a secure element with a standardised, richer command set defined by the TCG TPM 2.0 Library specification, usually attached over SPI or I2C on embedded Linux boards. What it adds beyond key storage is a model for tying secrets to *what booted*:

- **[[Platform configuration register]]s (PCRs).** A PCR cannot be written, only *extended*: \`PCR_new = H(PCR_old || measurement)\`. Each boot stage hashes the next stage and extends a PCR before running it. The final value depends on every measurement and on their order.
- **Sealing.** A secret can be stored so that the TPM releases it only when chosen PCRs hold expected values. A modified bootloader produces a different PCR value, and the disk key stays sealed.
- **Quotes.** The TPM signs the current PCR values with a key that never leaves it, and a remote verifier checks the signature. This is **[[Attestation]]**: evidence of the device's software state that the device's own software cannot forge.

This is **[[Measured boot]]**, and it complements the verified boot you already know. Verified boot *stops* on a bad image. Measured boot *records* what ran and lets a later decision (unsealing, a server's access policy) depend on the record. Many products use both.

**What a discrete TPM does not protect:**

- **The first measurement.** The code that measures the first stage must itself be trustworthy. If the earliest mutable code can lie about what it loaded, the PCRs describe a boot that did not happen. The measuring root belongs in ROM or in a stage that verified boot protects.
- **Its reset line.** PCRs return to their initial value at TPM reset. If an adversary can reset the TPM without resetting the processor, they can replay a clean sequence of measurements into it. The TPM reset must be tied to the platform reset, with no accessible way to drive them apart.
- **The bus, by default.** An unsealed secret returned in clear on SPI or I2C can be captured with a logic analyser. TPM 2.0 defines authenticated sessions and parameter encryption for this purpose; software has to use them.

A *firmware TPM* implements the same commands inside a trusted execution environment (next lesson) instead of a separate chip. It has no exposed bus, and its tamper resistance is that of the host processor.

For microcontrollers too small for a TPM, the TCG's DICE architecture gets a similar result from the pieces already described: at each reset, immutable code combines the device-unique secret with a hash of the first mutable stage to derive a secret for that stage, then locks the unique secret away until the next reset. Changed firmware gets a different derived secret, so it cannot impersonate the original.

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
        'Roots of trust inside the MCU share a die with the code that uses them. Roots in separate packages are stronger against extraction and are reached over wires an adversary can touch.',
    },
    `The diagram shows the trade that the rest of the lesson turns on. Putting a root in a separate, hardened chip improves its resistance to extraction and creates a connection that has to be defended.

## Worked example: the door controller

A door controller uses a microcontroller that cannot keep a private key safe from a determined bench attack, so the design adds a secure element: a small chip on the I2C bus that holds the key and never exports it. When a credential is presented, the firmware sends the credential's signature to the secure element, the element checks it and answers with one byte: 1 for valid, 0 for invalid. The firmware opens the door on 1.

The review question is which component decides that the door opens, and what it trusts in order to decide. "The secure element" is the usual answer, and it is wrong. The steps of the decision are:

1. The firmware reads the credential and sends \`VERIFY(signature, message)\` over I2C.
2. The secure element computes the check correctly and drives one byte back on SDA.
3. The firmware reads the byte and branches.

The component that opens the door is the **host firmware**, acting on a byte that arrived on two exposed traces. The element's key was never at risk and never needed to be: nobody has to extract a key to forge a "1".`,
    {
      t: 'predict',
      q: "An adversary with the enclosure open solders two wires to the I2C traces and inserts a small device that passes traffic through, except that it replaces the secure element's one-byte answer. What has the secure element's tamper resistance contributed to stopping this?",
      choices: [
        {
          t: 'Nothing: the forged answer never touches the element or its key',
          ok: true,
          why: 'The decision is taken by the host on an unauthenticated byte. Hardening the chip that produced the genuine byte does not authenticate the wire that carried it.',
        },
        {
          t: 'It stops the attack, because the element detects the extra load on the bus',
          why: 'Secure elements sense attacks on their own package (voltage, light, probing of the die). An I2C bus is open-drain and tolerant of extra devices by design.',
        },
        {
          t: 'It stops the attack, because I2C addresses prevent a second device from answering',
          why: 'An address selects which device should respond; nothing in the protocol proves which device did. Any device on the wires can drive SDA.',
        },
        {
          t: "It slows the attack, because the adversary must first extract the element's key",
          why: 'No key is needed to send the value 1. The key protects statements that are checked cryptographically, and this answer is not checked at all.',
        },
      ],
      reveal:
        'A hardened component only protects decisions that are *cryptographically bound* to it. An [[Interposer]] on the bus is cheap compared with attacking the element, so the adversary takes the cheap path. The same reasoning applies to a TPM that returns an unsealed key in clear.',
    },
    `### Three ways to fix it, in increasing strength

**Authenticate the answer.** At manufacture, the host and the element are *paired*: a shared secret is written into both (in the host, into the best storage it has). For each verification the host sends a fresh random challenge, and the element returns its answer with a MAC over the answer and the challenge. An interposer cannot compute the MAC, and a recorded "valid" answer fails against a new challenge (the Replay lesson's freshness rule). Several secure elements provide this as a feature, under names such as an I/O protection key or a secure channel; check the datasheet for the exact mechanism.

**Encrypt and authenticate the whole bus session.** Some elements support a standard secure channel protocol, and TPM 2.0 has encrypted sessions. Use this when secrets, not only yes/no answers, cross the bus.

**Make the element's output something that cannot be faked.** Instead of asking "is this valid?", design the protocol so the door opens only if the host obtains a value that depends on the element's secret, such as a session key from a key agreement, which the host then needs to decrypt the next message. A forged answer yields the wrong key and the exchange fails by itself. This removes the branch-on-one-byte that an interposer or a glitch can flip.

Note what pairing costs: the host now stores a pairing secret, so the host's storage and debug lock matter again. That is acceptable. An attacker who extracts one unit's pairing secret can forge answers on that unit, having already defeated its MCU. The attack no longer costs two wires.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Common mistake: treating the secure element as the place where security happens',
      md: `A secure element protects the keys inside it. It does not make the decisions taken outside it trustworthy. Signs of this mistake in a design review: the host branches on an unauthenticated status byte; the host reads a secret out of the element into RAM at boot and keeps it there (the element is then an expensive EEPROM); the same pairing secret is used on every unit; the element will sign any blob the host presents with a key that also identifies the device. For each command sent to the element, ask what an attacker gains by (a) forging the reply and (b) sending the command themselves from compromised host code.`,
    },
    `## A lifecycle decoder that fails closed

The lifecycle value is read from fuses on every boot, and everything else depends on it. The encoding below uses the one-way property of fuses: each transition burns one more bit, so the legal values form a "thermometer". The numbers are for a fictional chip; a real part defines its own encoding in ROM, and your firmware reads the state the ROM reports.`,
    code(LC_DECODE, 'host-tested', {
      caption:
        'Compiled with gcc -Wall -Wextra -std=c11 and tested on the host over all 16 bit patterns. On a target, combine with the redundant-read pattern from the Fault injection lesson.',
      explain: [
        {
          lines: '5-8',
          md: 'One bit per transition. Because a fuse cannot return to 0, the device can never move to an earlier state, whatever code runs.',
        },
        {
          lines: '23-30',
          md: 'An explicit list of the five legal patterns. The decoder does not test single bits (`if (raw & LC_BIT_SECURED)`), because that would accept patterns the design never writes.',
        },
        {
          lines: '29',
          md: 'Every other pattern, for example `0101`, means the fuses were disturbed or attacked. `LC_INVALID` matches neither of the two permission functions, so it gets no debug and no keys.',
        },
        {
          lines: '34-37',
          md: 'Debug is granted by naming the states that allow it. A new state added later is denied by default.',
        },
        {
          lines: '40-43',
          md: 'No state appears in both functions. That is the lifecycle rule from the table, expressed so a unit test can check it.',
        },
      ],
    }),
    `Reason about an adversary who can cause extra fuse bits to be programmed on a secured unit (\`0011\`). The reachable patterns are \`0111\`, \`1011\` and \`1111\`. The first is the returned state: debug opens, and keys are unusable. The second is invalid: nothing is granted. The third is decommissioned. None gives debug and keys together. The firmware's obligation is the other half: the routine that performs the transition to *returned* must destroy the device secrets (burn a key-revoke bit, overwrite the key slot) **before** it burns \`LC_BIT_RETURNED\`, and must tolerate power loss between the two steps by repeating the erase on the next boot.

To see how the anchor in fuses relates to the chain it supports, use the simulation from the Secure boot lesson again with one specific question in mind.`,
    widget(
      'secure-boot-chain',
      { platform: 'generic' },
      'Swap the key that the first stage trusts and observe which stages can no longer detect anything. Everything the chain proves is relative to that one stored value: that value, and the code that reads it, are the root. This is a model of a generic chain, not of a particular chip.',
      'Chain of trust: what the root anchors',
    ),
    `## How you detect a weak root

Review questions that find most problems, on paper, before any hardware exists:

- What is the first instruction that executes after reset, and who can change it?
- For each fuse-backed value: who can still write the unprogrammed bits? Are unused key slots revoked, and is the fuse block write-protected after provisioning?
- Which keys can software read back? (Run the provisioning script on a development unit you own, then try to read each key through the normal API. A key that reads back is not hardware-protected.)
- What happens to key generation when the TRNG health test fails, or when its required clock is off?
- For each external trust chip: is its reply authenticated and fresh? Is its reset tied to the system reset? What can host code ask it to do after a firmware compromise?
- In which lifecycle state do returned units arrive at your repair bench, and what secrets are present at that moment?

## Choosing: MCU-internal features, a secure element, or a TPM`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Design decision: which root for which product',
      md: `Start from the threat model.

| If the product… | Prefer | Because | And accept |
|---|---|---|---|
| needs verified boot, encrypted storage and a per-device key, against remote adversaries and casual physical access | **MCU-internal** ROM, fuses, HUK, TRNG | No extra part, no exposed bus, the root shares a die with the code that uses it | Resistance to bench attacks is whatever the MCU offers; often unevaluated |
| holds an identity or credential whose extraction would damage many parties (cloud identity, payment, consumables authentication), with adversaries who own the device and have a bench | **Secure element**, paired with the MCU | Evaluated resistance to side-channel, fault and invasive attack; keys can be provisioned by the element vendor so your factory never sees them | A bus to authenticate, a pairing step at manufacture, a second supply chain |
| runs a rich OS, needs to seal disk keys to boot state, or must prove its software state to a remote verifier using standard tooling | **TPM** (discrete or firmware) | Standard commands, PCRs, sealing and quotes; supported by Linux and bootloaders | More software to integrate; bus and reset line to protect on a discrete part |

These are not exclusive. A common arrangement is MCU-internal secure boot anchoring everything, with a secure element holding only the identity key. Do not add a chip to compensate for an open debug port or unverified boot: an external root does nothing while the host firmware can be replaced.`,
    },
    {
      t: 'exercise',
      prompt: `For each product, choose the root-of-trust arrangement and justify it in two sentences. Name one thing your choice does **not** protect.

1. A battery-powered soil-moisture sensor, sold in thousands, that reports over a low-power radio. Its only secret is a per-device network key. A stolen unit should not compromise others.
2. A printer that must reject counterfeit ink cartridges. The cartridge is in the customer's hands; a successful clone would be manufactured by the hundred thousand.
3. An industrial gateway running embedded Linux with an encrypted data partition. The operator's server must refuse connections from gateways whose boot software was altered.`,
      hints: [
        'For each product, write down who has physical possession and what one successful extraction is worth to them.',
        'In product 2, which side of the link needs the hardened chip: the printer, the cartridge, or both? Which of them does the adversary want to copy?',
        'Product 3 asks for two things a TPM is designed for. Name them, then state what must be true of the code that takes the first measurement.',
      ],
      solution: `One reasonable set of answers:

1. **MCU-internal.** A per-device key in read-protected fuses or a hardware key store, with debug locked and secure boot on, limits a bench attack to the one stolen unit, which is the stated goal. A secure element adds cost and standby current for little gain. *Not protected:* the key of a unit that an adversary dismantles and attacks with fault or side-channel equipment.
2. **Secure element in the cartridge**, authenticated by challenge-response against a public key or certificate chain held in the printer. The clone-maker needs the cartridge's private key, so that key needs evaluated tamper resistance; per-cartridge keys and certificates allow revocation. The printer holds only public material, so it needs integrity (verified boot), not secrecy. *Not protected:* a printer whose firmware has been replaced to skip the check, and refilled genuine cartridges unless the element also keeps a usage counter.
3. **TPM** with measured boot: seal the disk key to PCR values and have the server require a quote. Verified boot from the SoC's ROM and fuses should protect the first measuring stage. *Not protected:* a runtime compromise after boot (the PCRs describe what was loaded, not what the running system has become), and a discrete TPM's bus unless encrypted sessions are used.`,
    },
    `## Verifying the root

- **Configuration evidence.** A provisioning record per unit: fuse values written, key slots revoked, lifecycle state reached. Read the summary back from each unit on the line and compare; the Secure boot lesson explained why enabling these for the first time in production is a mistake.
- **Negative tests on units you own.** A modified first stage must not boot. A debugger must not attach in the secured state. A key must not read back. A forged or replayed reply from the trust chip (inject it with a host-side test double before you have an interposer) must be rejected.
- **Failure behaviour.** Force the TRNG health-test failure path and the invalid-lifecycle path in a host build and confirm both stop, without falling back to a weaker mode.
- **Supplier evidence.** For secure elements and TPMs, the certification report or security target says which attacks were evaluated. Read its assumptions section: it lists what the integrator must do for the claims to hold.

## Harder application

A medical-device maker services returned units. The current procedure: a technician connects to the service UART, authenticates with a password shared by all technicians, and issues a command that re-enables the debug port so the fault can be diagnosed. The unit's device key, patient-data encryption key and cloud identity key (in a secure element) are untouched by this procedure, "so that the unit can be returned to the patient without re-provisioning".

Redesign the return path as a lifecycle. State which secrets are destroyed and when, what authenticates the transition (and why a shared password fails the tests from the Authentication weaknesses lesson), what the secure element should refuse to do once the host is in the returned state and how it could know, and what must happen before a repaired unit goes back into service. Then identify the residual risk your design accepts.`,
    {
      t: 'refs',
      items: [
        {
          title: 'NIST SP 800-193: Platform Firmware Resiliency Guidelines',
          url: 'https://csrc.nist.gov/pubs/sp/800/193/final',
          note: 'Roots of trust for update, detection and recovery',
        },
        {
          title: 'NIST SP 800-90B: Recommendation for the Entropy Sources Used for Random Bit Generation',
          url: 'https://csrc.nist.gov/pubs/sp/800/90/b/final',
        },
        {
          title: 'Trusted Computing Group: TPM 2.0 Library specification',
          url: 'https://trustedcomputinggroup.org/resource/tpm-library-specification/',
          note: 'PCRs, sealing, quotes, sessions',
        },
        {
          title: 'Trusted Computing Group: DICE architectures work group',
          url: 'https://trustedcomputinggroup.org/work-groups/dice-architectures/',
        },
        {
          title: 'PSA Certified: security model and lifecycle resources',
          url: 'https://www.psacertified.org/',
          note: 'Lifecycle states and root-of-trust services for Arm-based devices',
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
          why: 'It is the first code to run and nothing checks it, so the design assumes it. Its quality as a root equals the strength of the write protection and debug lock.',
        },
        {
          t: 'The signing key held on the build server, because every image depends on it',
          why: 'The signing key authorises images, but the device never sees it. The device-side anchor is whatever code runs unverified and whatever value it compares against.',
        },
        {
          t: 'The application, because it is the largest part of the system and runs the longest',
          why: 'Size and run time do not confer trust. The application is the thing being verified, so it sits at the end of the chain.',
        },
        {
          t: 'There is none, because a root of trust is by definition a mask ROM',
          why: 'The role is defined by position: whatever the system must assume without checking. A device always has one, even if it is a weak one.',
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
          why: 'The reply becomes unforgeable and unreplayable without a secret the bus never carries. It uses a feature many elements already have and adds no component.',
        },
        {
          t: 'Move the I2C traces to an inner PCB layer, because hidden traces cannot be probed',
          why: "Buried traces raise the effort of attaching wires but the signals still surface at both chips' pins. The reply is still unauthenticated.",
        },
        {
          t: 'Replace the secure element with a certified TPM, because TPM replies are always encrypted',
          why: "A TPM's bus is plain unless the software sets up authenticated or encrypted sessions. Changing the part does not change an unauthenticated design.",
        },
        {
          t: 'Ask the element three times and take a majority vote, because an attacker cannot forge every reply',
          why: 'A device sitting on the bus can alter every reply as easily as one. Redundancy helps against transient faults, and this is a persistent impostor.',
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
          why: 'One enforces at load time against a signature. The other accumulates digests so that unsealing or a remote verifier can decide based on what actually ran.',
        },
        {
          t: 'Verified boot uses hashes while measured boot uses encryption of each stage',
          why: 'Both rely on hash functions. Measurement extends digests into registers and does not encrypt the stages.',
        },
        {
          t: 'Measured boot is the stronger replacement, because it needs no trusted first stage',
          why: 'The first measurement is taken by code that must itself be trusted. If that code can lie, every later register value is meaningless.',
        },
        {
          t: 'Verified boot protects flash contents while measured boot protects RAM at run time',
          why: 'Both describe what was loaded at boot. Neither observes changes to memory after a stage has started running.',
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
          why: '1011 is not one of the five thermometer patterns. The default case returns the invalid state, which neither permission function accepts.',
        },
        {
          t: '`LC_SECURED`: keys usable, because bits 0 and 1 are both set',
          why: 'Testing individual bits would give that result, and that is why the decoder matches whole patterns. A pattern the design never writes is evidence of tampering.',
        },
        {
          t: '`LC_DECOMMISSIONED`: bit 3 is set and it is the highest state',
          why: 'The decoder does not take the highest set bit. Decommissioned is exactly 1111; anything else with bit 3 set falls through to the default.',
        },
        {
          t: '`LC_RETURNED`: debug opens, since the pattern lies past secured',
          why: 'Returned is exactly 0111. Granting debug on any unfamiliar pattern would let an attacker open the port by disturbing one fuse.',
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
          why: 'Without its noise source running, the register still returns values. Nothing downstream can tell a low-entropy key from a good one, which is why health tests and preconditions matter.',
        },
        {
          t: 'The read blocks forever, because hardware never returns data that is not random',
          why: 'Some generators have a ready flag, but many return whatever the register holds. Do not rely on the hardware to refuse.',
        },
        {
          t: 'The key is fine, because conditioning through a hash restores full entropy',
          why: 'A hash spreads input unpredictability over its output but cannot add any. Low-entropy input gives a key from a small, searchable set.',
        },
        {
          t: 'The MCU takes a hard fault, because the peripheral is unclocked',
          why: 'That depends on the chip and on which clock is missing; in the case the manuals warn about, the peripheral responds normally and only the noise quality is lost.',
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
          why: 'Resetting only the TPM returns the registers to their initial state. An adversary then extends the expected values, and sealing or quotes reflect a boot that did not occur.',
        },
        {
          t: 'Resetting the TPM erases its stored keys, so the device can no longer attest',
          why: 'Persistent keys survive reset; that is their purpose. The volatile state that matters here is the measurement registers.',
        },
        {
          t: 'The test pad adds capacitance that corrupts SPI traffic to the TPM',
          why: "A reset line is not part of the SPI data path, and a pad's capacitance is negligible at these speeds. The problem is logical, not electrical.",
        },
        {
          t: 'It does not: the TPM signs its PCRs, so any reset is visible to the verifier',
          why: 'A quote signs the register values at that moment. It carries no proof that the TPM and the processor were reset together.',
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
          why: 'The element protects against extraction. It serves whoever issues commands, so the key can be misused until the host is recovered, after which the key is still valid.',
        },
        {
          t: 'Nothing at all, because the element refuses commands from compromised firmware',
          why: 'A basic element cannot tell good host code from bad. Unless the design ties its use to verified boot state, it answers any well-formed command.',
        },
        {
          t: "Read it out over I2C, because the host is the element's bus controller",
          why: 'Controlling the bus lets you send commands; there is no command that exports a non-exportable private key.',
        },
        {
          t: 'Overwrite it with their own, because the host owns the key slots',
          why: 'Slot write policies are fixed at provisioning and locked. A correctly configured identity slot cannot be rewritten by the host.',
        },
      ],
    },
  ],
} satisfies Lesson;
export const TESTED = { LC_DECODE };
