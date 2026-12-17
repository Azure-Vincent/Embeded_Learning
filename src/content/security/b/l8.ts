import { C, code, widget, SCOPE } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const SECURE_ZERO = C`
#include <stddef.h>
#include <stdint.h>

/* Overwrite n bytes in a way the optimiser may not remove: each store goes
 * through a pointer to volatile, and every volatile access must be performed. */
void secure_zero(void *p, size_t n)
{
    volatile uint8_t *v = (volatile uint8_t *)p;

    while (n-- > 0u) {
        *v++ = 0u;
    }
}

#define KEY_LEN 32u

void key_load(uint8_t key[KEY_LEN]);                       /* platform: from protected storage */
void mac_with_key(const uint8_t key[KEY_LEN], const uint8_t *msg, size_t len, uint8_t tag[16]);

void tag_message(const uint8_t *msg, size_t len, uint8_t tag[16])
{
    uint8_t key[KEY_LEN];

    key_load(key);
    mac_with_key(key, msg, len, tag);
    secure_zero(key, sizeof key);       /* the stack copy does not outlive its use */
}
`;

const DERIVE_FIXED = C`
#include <stddef.h>
#include <stdint.h>

void secure_zero(void *p, size_t n);        /* the volatile-pointer wipe shown earlier */
void key_load(uint8_t key[32]);
void kdf(const uint8_t key[32], const uint8_t nonce[16], uint8_t out[32]);

void derive_session_key(const uint8_t nonce[16], uint8_t session[32])
{
    uint8_t master[32];

    key_load(master);                       /* from protected storage */
    kdf(master, nonce, session);
    secure_zero(master, sizeof master);     /* a call the optimiser cannot treat as a dead store */
}
`;

export default {
  id: 'sec-b-physical',
  title: 'Physical tampering and the limits of software',
  minutes: 45,
  summary:
    'What changes when the adversary holds the board and can read memories, probe buses and replace parts. We cover tamper evidence, tamper response and secure elements, and how all of it feeds back into your threat model.',
  skills: ['sec-b-physical-threats'],
  blocks: [
    `## What changes with physical access

The previous seven lessons gave you a set of defences, and most of them were code. Code has one limitation we haven't faced yet: a software control only acts when the processor runs the software. With the device in hand, an adversary can work *around* the processor, and then the defences from those seven lessons don't come into play.

Here's an example. A smart lock stores its pairing key in an external SPI flash chip. The firmware is carefully written: bounded copies, constant-time comparison, a persistent rate limit, authenticated updates, debug port disabled.

Now remove the inside cover. A programmer clipped onto the eight pins of the flash chip reads the whole memory in under a minute, including the key at offset 0x3F000. No line of the firmware executes during that minute, so none of its care made any difference.

That's one action. Here is the full range of what physical access allows:

| Action | What it reaches | Skill and equipment (roughly) |
|---|---|---|
| Read an external memory in circuit or after removing it ([[Chip-off]]) | everything stored there: firmware, configuration, keys, logs | low: a clip and a generic programmer |
| Listen to a bus (SPI, I²C, UART, parallel) with a logic analyser | everything that crosses it: keys loaded from an external chip, PINs from a keypad, decrypted data | low |
| Drive a bus or a pin | impersonate a sensor, a keypad, a secure element's "OK" line; hold a boot-mode pin | low to moderate |
| Replace a component | substitute the flash, the sensor, or the whole MCU for one the adversary controls | moderate |
| Use debug and boot interfaces | lesson 5 | low if open |
| Measure power or EM | lesson 6 | moderate, plus time |
| Inject faults | lesson 7 | moderate to high |
| Open the chip package and probe or image the die | internal memory and signals | high: laboratory |

Opening one unit is a problem for that unit. Two things turn that individual success into a system failure:

- **Shared secrets:** one opened unit yields a key that is valid for all units.
- **Scalable follow-up:** what was learned physically from one unit enables a remote attack on the rest.

So this lesson doesn't teach a new defect in code. It teaches you how to revise the threat model from part A when "physical possession" is added to the adversary's capabilities, and which countermeasures are proportionate.

## How the exposure arises

Go back to the block diagram of an MCU system from the architecture section, and look at every line that leaves a chip package. Each of those lines is somewhere an adversary can put a probe. Let's go through what they find.

- **External flash and EEPROM.** The interface is a public standard, and the chip answers anyone who asserts chip-select. If the MCU can read it without a key, so can a programmer. The only protection for data here is encryption with a key that is kept somewhere else, inside the MCU. That is what flash encryption on the ESP32 family provides (part A).
- **Buses.** Suppose a key is stored in a secure chip and then sent to the MCU over I²C in the clear. That key has been exported onto a pair of probe-able wires. The same holds for a keypad matrix, a display bus showing a one-time code, or a "door open" GPIO driving a relay. Whoever can touch the wire can read it or drive it.
- **Single-wire decisions.** Suppose a secure element verifies a PIN and signals the result by raising one line. The adversary then doesn't need the PIN. They need a wire to that line. So a component's verdict has to arrive in a form that the wire can't forge: an authenticated message bound to a fresh challenge.
- **Trust in components.** Firmware usually assumes the flash chip is the flash chip that was fitted. A replacement that returns one image when hashed and another when executed, or a sensor emulator, breaks assumptions that no code checked.
- **Internal memory** is much harder to reach than external memory, which is exactly why keys belong there. But "harder" depends on the debug-port state, on the fault-injection resistance of the lock, and at the top end on invasive techniques. General-purpose MCUs are not designed against the last of these.

## What an adversary gains

It depends on the design. They may get stored secrets, or the firmware (for analysis), or the ability to make the device act (drive the relay, fake the sensor). They may return a modified device to service, which is a supply-chain or "evil maid" scenario. And where secrets are shared, they get the keys to every other unit.

The conditions are possession and time. The main variable is whether the device must be visibly damaged, and that is what tamper evidence addresses.`,
    {
      t: 'figure',
      caption:
        'An illustrative lock board, not a specific product: every line that leaves a package can be read or driven with a probe (marked with dots), so only the key store inside the MCU sits behind a chip boundary.',
      svg: `<svg viewBox="0 0 700 290" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <rect x="250" y="60" width="200" height="170" rx="8" fill="var(--surface)" stroke="currentColor"/>
  <text x="350" y="88" text-anchor="middle" fill="currentColor" font-weight="bold">MCU</text>
  <rect x="268" y="120" width="164" height="80" rx="6" fill="var(--ok-soft)" stroke="var(--ok)"/>
  <text x="350" y="153" text-anchor="middle" fill="currentColor">key store</text>
  <text x="350" y="178" text-anchor="middle" fill="currentColor">inside the boundary</text>
  <rect x="20" y="60" width="140" height="50" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="90" y="90" text-anchor="middle" fill="currentColor">SPI flash</text>
  <text x="90" y="132" text-anchor="middle" fill="var(--muted)">firmware, data</text>
  <rect x="540" y="60" width="140" height="50" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="610" y="90" text-anchor="middle" fill="currentColor">secure element</text>
  <text x="610" y="132" text-anchor="middle" fill="var(--muted)">keys, if sent in clear</text>
  <rect x="20" y="180" width="140" height="50" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="90" y="210" text-anchor="middle" fill="currentColor">keypad</text>
  <text x="90" y="252" text-anchor="middle" fill="var(--muted)">each PIN digit</text>
  <rect x="540" y="180" width="140" height="50" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="610" y="210" text-anchor="middle" fill="currentColor">door relay</text>
  <text x="610" y="252" text-anchor="middle" fill="var(--muted)">one "open" level</text>
  <line x1="160" y1="85" x2="250" y2="85" stroke="currentColor" stroke-width="2"/>
  <line x1="450" y1="85" x2="540" y2="85" stroke="currentColor" stroke-width="2"/>
  <line x1="160" y1="205" x2="250" y2="205" stroke="currentColor" stroke-width="2"/>
  <line x1="450" y1="205" x2="540" y2="205" stroke="currentColor" stroke-width="2"/>
  <circle cx="205" cy="85" r="5" fill="var(--bad)"/>
  <circle cx="495" cy="85" r="5" fill="var(--bad)"/>
  <circle cx="205" cy="205" r="5" fill="var(--bad)"/>
  <circle cx="495" cy="205" r="5" fill="var(--bad)"/>
  <text x="205" y="72" text-anchor="middle" fill="currentColor">SPI</text>
  <text x="495" y="72" text-anchor="middle" fill="currentColor">I²C</text>
  <text x="205" y="192" text-anchor="middle" fill="currentColor">GPIO</text>
  <text x="495" y="192" text-anchor="middle" fill="currentColor">GPIO</text>
  <text x="350" y="280" text-anchor="middle" fill="var(--muted)">every line that leaves a package is a place to read or drive a signal</text>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: "A design keeps its key in the MCU's internal protected storage, but sends it over SPI to an external crypto chip each time a message is encrypted. Where can someone with the board in hand read the key?",
          kind: 'arch',
          choices: [
            {
              t: 'On the SPI lines, every time a message is encrypted',
              ok: true,
              why: 'The key leaves the chip boundary on each use, on wires anyone can probe. Protected storage protects only the copy at rest inside the MCU.',
            },
            {
              t: 'Nowhere, because the internal storage is protected',
              why: 'The storage is protected, but the design copies the key out of it. Once the key is on a bus, it is in the clear on that bus.',
            },
            {
              t: 'Only through the debug port, if it is left open',
              why: 'An open debug port is one route, but this design also puts the key on a board-level wire, which needs no debug port at all.',
            },
            {
              t: 'Only by opening the MCU package and probing the die',
              why: 'That is the hardest route of all. The key also appears on a bus between chips, which a logic analyser can capture.',
            },
          ],
        },
        {
          q: 'The smart lock from the start of the lesson kept its pairing key at offset 0x3F000 of an external SPI flash. A firmware update moves the key into storage inside the MCU and erases the old copy. What does a programmer clipped onto the flash chip now read?',
          kind: 'security',
          choices: [
            {
              t: 'The firmware, but no longer the key',
              ok: true,
              why: 'The firmware is still in the external flash in the clear, which is acceptable if it holds no secrets. The key now sits inside the chip boundary, where the clip cannot reach.',
            },
            {
              t: 'Nothing, because the update encrypted the whole chip',
              why: 'Moving one key does not encrypt anything else. The rest of the flash is in the same form as before.',
            },
            {
              t: 'The key, because the MCU still reads it over SPI at boot',
              why: 'After the move the key is read from internal storage, so it no longer crosses the SPI bus.',
            },
            {
              t: 'The key, but only while the lock is powered',
              why: 'The programmer reads the chip whether or not the lock is running, and after this change there is no key in it to find.',
            },
          ],
        },
      ],
    },
    {
      t: 'predict',
      q: 'A manufacturer covers the MCU and flash chip of a lock with black epoxy "so that nobody can read the firmware". The debug port is enabled, its pads are under the epoxy, and all units share one pairing key stored in the external flash. How much does the epoxy change the outcome for a determined adversary?',
      choices: [
        {
          t: 'Little: it costs hours on one sacrificed unit, and the shared key then works everywhere',
          ok: true,
          why: "The other units are never touched. Potting raises the cost of the first extraction only. And because the secret is shared, the first extraction is the only one that's needed.",
        },
        {
          t: 'It prevents extraction, because the chips cannot be accessed without destroying them',
          why: 'Potting compounds can be removed with heat, solvents or careful milling. And a unit that is destroyed in the process has still given up its contents.',
        },
        {
          t: 'It prevents extraction, because the part markings are hidden and the chips cannot be identified',
          why: 'Packages, pin counts and bus signals identify memory chips well enough. The standard interfaces work whatever the marking says.',
        },
        {
          t: 'It makes things worse, because epoxy conducts electricity',
          why: "Potting compounds are insulators, so they do no electrical harm. Their weakness is that they're only a delay.",
        },
      ],
      reveal:
        'Epoxy is an obstacle and, at best, a source of tamper evidence. It isn\'t a control you can put in a threat model against the line "adversary with one unit and a week". The controls for that line are per-device keys, keys held inside a chip designed to keep them, encryption of external storage, and closed debug interfaces.',
    },
    `## How it appears on actual hardware

Chip vendors and enclosure designers provide four kinds of help against physical access. Here's what each looks like in practice.

- **Tamper inputs and backed-up storage.** Some MCUs provide dedicated tamper pins and a small battery-backed memory that hardware erases when a tamper event occurs. TI's MSPM0 SDK includes examples for the MSPM0L2228 named for tamper I/O heartbeat, RTC tamper timestamp events and scratchpad erase-on-tamper. The datasheet (SLASF94A, LFSS description and Table 6-16) gives up to three tamper inputs (TIO0 to TIO2, depending on the package) in a battery-backed block with an RTC, tamper timestamps, an independent watchdog and a 32-byte scratchpad memory.
- **Key storage peripherals.** The MSPM0L2228 header lists a KEYSTORECTL module beside its AES engine, and the MAX78000 header lists AES key registers. The intent of such peripherals is that software can *use* a key without being able to *read* it back. TI's datasheet (SLASF94A, section 8.21) describes the MSPM0L2228 keystore as storage for up to four AES keys of 128 or 256 bits. Part A covers their use. For the MAX78000, check the datasheet for what is and is not guaranteed, which this course has not verified.
- **[[Secure element]]s.** These are separate chips built to resist the whole table above. They have shielded and sensor-monitored dies, side-channel and fault countermeasures, and keys that are generated inside and never exported. They often come with a certification report describing what was evaluated. A secure element answers challenges. It doesn't hand out keys.
- **Enclosure features.** Switches or optical sensors that detect opening, conductive meshes around sensitive areas, seals and labels, security screws.

## How a team detects the exposure

You won't find these exposures by reading source code. This is a design review activity, performed on the schematic, the layout and the threat model.

**Review questions:**

- For every memory device: what is stored in it, in what form, and where is the key for that form?
- For every bus and every signal between chips: what crosses it in the clear? What happens if an adversary reads it, drives it, or holds it at a fixed level?
- Is any security decision carried by a single unauthenticated wire?
- Which secrets are identical across units? What does one opened unit yield for the rest?
- What does the device assume about the identity of its own components, and is any of that assumption checked?
- If a unit were opened, modified and reassembled, who would notice, when, and how?
- Which test points, headers and boot-mode pins exist on the production board?

**Measurements on your own hardware.** Do to your own board what an adversary would do:

- Read your own external flash with a programmer and look for anything sensitive.
- Capture your own buses during pairing, login and key use, and search the capture for key bytes.
- Operate the production board with each boot-mode strap forced.

## The defences

There are seven. As you read them, notice which ones change what an opened unit gives away and which ones only slow the opening down.

**1. Reduce what a single unit is worth.** Use per-device keys, derived or provisioned individually, so that an opened unit compromises itself and nothing else. This is the highest-value measure. It is an architecture decision, and you can't buy it as a part on the board.

**2. Keep secrets inside a chip boundary.** Keys go in internal protected storage or a secure element, and never on a bus in the clear. External memory is encrypted and authenticated with a key that stays inside.

**3. Authenticate between components** where the threat model includes substitution or bus driving. That means challenge-response with the secure element, authenticated firmware in external flash verified at each boot, and plausibility checks on sensors.

**4. Minimise the lifetime of secrets in RAM.** Load a key, use it, erase the copy:`,
    code(SECURE_ZERO, 'host-tested', {
      caption:
        "Erasing a temporary copy of a key in a way the compiler can't remove. This was tested on the host at -O2. Where your C library provides memset_s or explicit_bzero, prefer it. Confirm that the stores exist in the target disassembly.",
      explain: [
        {
          lines: '8-12',
          md: "Why not a plain `memset(key, 0, sizeof key)` just before `return`? Because it writes to an object that is never read again. The optimiser calls that a dead store and may delete it. The key then stays on the stack for whichever function runs next, or for a debugger, a memory-dump defect, or a cold restart.\n\nGCC and Clang perform every store made through a `volatile`-qualified lvalue, which is why this idiom works in practice. Older C standards promise it outright only for objects that are themselves defined `volatile`. So the disassembly check named in the caption is part of the technique, and you can't treat it as an optional extra.",
        },
        {
          lines: '24-26',
          md: "The key exists in ordinary RAM only between these lines. That doesn't protect against an adversary who can halt the core at that moment. What it does is remove the much larger window in which stale stack contents hold the key.",
        },
      ],
    }),
    `**5. [[Tamper evidence]].** Seals, labels and enclosures that can't be opened without visible damage. This is useful only where someone inspects the device, and where "we can tell it was opened" has value: payment terminals, meters, voting equipment. It prevents nothing by itself.

**6. [[Tamper response]].** Detect opening or probing, and erase keys held in battery-backed memory. That erasure is called [[Zeroisation]]. It's effective when the detection is reliable and the keys really are only in that memory. It has costs: a battery, false alarms that destroy healthy units, and an adversary who studies one unit to learn how to avoid the sensors on the next.

**7. Deny easy access.** No populated debug header, internal routing for sensitive nets where the board technology allows, security fasteners, potting. These are delaying measures. They belong in the design as cost multipliers. They never belong in the threat model as the reason an attack "cannot" happen.`,
    {
      t: 'check',
      questions: [
        {
          q: 'A device erases its battery-backed scratchpad when a tamper input fires. Its long-term key is stored in that scratchpad, and a copy is also kept in external flash for use after a battery change. What does the tamper response protect?',
          kind: 'arch',
          choices: [
            {
              t: 'Very little: the flash copy survives the erase',
              ok: true,
              why: 'Zeroisation protects only keys that live solely in the memory it erases. A second copy elsewhere turns the response into a delay, however good the sensors are.',
            },
            {
              t: 'The key, since the scratchpad is erased in hardware',
              why: 'The hardware erase acts on the scratchpad. The copy in external flash is outside the battery-backed block, so it is untouched.',
            },
            {
              t: 'The key, as long as the battery stays connected',
              why: 'The battery keeps the scratchpad alive. It has no effect on a copy in external flash, which keeps its contents without power.',
            },
            {
              t: 'Nothing, because tamper inputs only record a timestamp',
              why: "Tamper inputs can trigger erasure of battery-backed memory, as the MSPM0 SDK's erase-on-tamper example shows. The weak point here is where else the key lives.",
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Epoxy, sanded-off markings and custom screws listed as security controls',
      md: `Obscurity measures change how long the first unit takes. They don't change what is learned from it.

So if a review finding says "the key is in external flash" and the answer is "but the board is potted", the finding hasn't been answered. Record such measures as what they are (delay and, sometimes, evidence). Then require a real control for the asset itself: per-device keys, internal storage, encryption.`,
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'How far to go?',
      md: `Match the countermeasure to the adversary and the asset, using the threat model. Four cases show the range:

- **A consumer gadget whose only secret is its owner's Wi-Fi password** needs per-device storage of that secret and a closed debug port. Tamper response would be absurd.
- **A lock or an access controller** needs per-device keys, encrypted or internal storage, and authenticated internal links, because possession of a unit is expected.
- **A device whose single key protects a whole system** (content protection, payment, an HSM) needs a secure element or a security-evaluated MCU, tamper response, and a design that assumes units will be attacked in a laboratory.
- **A design-and-attack competition on a fixed development board** gives you no physical controls to work with. The proportionate response there is architectural: minimise what each device holds, make secrets per-device, and harden the few decisions that matter (lesson 7).`,
    },
    {
      t: 'worked',
      title: 'Rating the physical exposure of a door reader',
      problem: `A door reader (a generic example, not a real product) reads cards and tells a door controller in another room to open. The proposed design:

- the site key, the same in every reader at the site, is stored unencrypted in an external EEPROM;
- the reader sends the command \`OPEN\` to the controller over a plain UART cable;
- the debug port is disabled, and the board is potted.

The reader is mounted outside the door, so assume an adversary can take one unit home for a week. Work out what one opened unit yields, and choose controls.`,
      steps: [
        {
          ask: 'What does reading the EEPROM give, and how far does it reach?',
          md: 'The site key, read with a clip and a programmer as in the example at the start of the lesson. Because every reader holds the same key, it is valid for every door at the site. Potting adds hours to the first extraction, and there need not be a second.',
        },
        {
          ask: 'What does the UART cable allow, even without the key?',
          md: 'The verdict is a single unauthenticated message on a wire, the same weakness as the single-wire decisions in this lesson. Whoever reaches the cable, for instance by removing the reader from the wall, can send `OPEN` without any card or key.',
        },
        {
          ask: 'Which of the proposed measures are controls, and which are delays?',
          md: "Disabling the debug port is a control for the MCU's internals, to be confirmed with a connection attempt on a production unit. Potting is a delay. Neither one touches the EEPROM key or the cable.",
        },
        {
          ask: 'Which three changes would you make, in order of value?',
          md: '(1) Per-device keys, so one reader yields nothing that works on another. (2) Keys in internal protected storage or a secure element, with any external memory encrypted under a key that stays inside. (3) The controller authenticates each request with a challenge-response bound to a fresh challenge, so a bare `OPEN` on the cable is refused.',
        },
        {
          ask: 'What residual risk do you write down, and how do you verify the changes?',
          md: 'Someone who opens one reader can still try to use that reader against its own door; per-device keys keep that from spreading, and the threat model should say so by name. To verify: dump the EEPROM of two of your own provisioned units and search for key material, capture the cable during an opening and confirm that sending the capture again is refused, and attempt a debug connection on a production unit.',
        },
      ],
      takeaway:
        'Ask of every stored secret "how many units does it open?" and of every wire "can it be read or driven?". Controls change those answers; delays only change how long the first unit takes.',
    },
    {
      t: 'callout',
      kind: 'sim',
      md:
        SCOPE +
        ` The worksheet below is a planning tool, and it attacks nothing. If you read flash chips or probe buses for practice, do it on boards you own.`,
    },
    widget(
      'threat-model',
      { template: 'smart-lock' },
      'Before you open it, write down which one asset of a smart lock you expect to have no real control left once the adversary holds the device. Then open the smart-lock template. Add an adversary "has one unit for a week, basic lab tools". For each asset, add the physical entry points from the table above, write the threat, and assign a mitigation that is a control, not a delay. Save the result to your notebook.',
    ),
    `### Checking your worksheet

Compare what you wrote with these points:

- Every asset stored outside the MCU has either moved inside, or gained encryption with a key that is inside.
- No mitigation reads "potted", "hidden", "unmarked" or "nobody would".
- Shared secrets have been replaced by per-device ones, or the residual risk is written down and accepted by name.
- Each mitigation has a verification step you could perform on your own unit: read the flash and search it, capture the bus and search it, attempt a debug connection.
- Some threats remain open (invasive attacks on a general-purpose MCU, for instance). That's expected. A threat model that lists them honestly is more useful than one that claims completeness.

## Verifying the defences

These checks turn the defences above into evidence. The hands-on ones are run on units you own.

- **Flash audit.** Dump the external memory of a provisioned production unit you own. Search it for keys, credentials and plaintext configuration. Confirm that the dump differs between two units where it should.
- **Bus audit.** Capture every inter-chip bus through provisioning, authentication and normal use. Search the captures for known key bytes and PINs.
- **Component substitution test.** Swap the external flash between two of your units, or replace it with a blank one. The device must refuse to operate or fall back safely.
- **Tamper tests.** Open the enclosure with power applied and with power removed. Confirm detection, erasure and the recorded event. Measure the false-trigger rate under vibration and temperature.
- **RAM lifetime.** In a debug build, break after the function that uses a key and inspect its stack frame for key bytes.
- **Review of evidence** for bought-in security: the secure element's certification or evaluation summary, and its stated assumptions.`,
    {
      t: 'callout',
      kind: 'safe',
      title: 'Reading and swapping your own flash without damaging the board',
      md: `The flash and bus audits connect equipment to a working board, and the substitution test means desoldering a chip. Each can damage the unit you are trying to measure.

- **Check voltages first.** Identify the flash chip, read its datasheet, and set the programmer to the chip's supply voltage before connecting. A programmer set higher than the chip's rating can damage it and the MCU that shares its lines.
- **Avoid fighting the MCU.** In circuit, the MCU sits on the same SPI lines and may drive them while the programmer does. Follow the programmer's and the board's guidance for in-circuit reads (holding the MCU in reset is a common approach), and if reads are unreliable, stop instead of forcing them.
- **Read only.** Use the read command, save the dump with a checksum, and never erase or write during an audit. Keep that dump as the image for restoring the unit.
- **Desoldering** heats the chip and the board. Practise on a scrap board first, follow the soldering guidance in the part's datasheet, and take ESD precautions.`,
    },
    {
      t: 'worked',
      title: 'Reading a flash audit of two units',
      problem: `You dump the external flash of two provisioned units you own, A and B, both running the same firmware. The results below are illustrative:

- the dumps are identical except for 32 bytes at offset 0x3F000;
- those 32 bytes look random and differ completely between the two units;
- searching A's dump for the test key you provisioned into A finds it at 0x3F000.`,
      steps: [
        {
          ask: 'What does a difference confined to 32 bytes at one offset tell you?',
          md: 'Everything else is common to all units: the firmware and its constants. The 32 bytes (256 bits) that differ are per-device data, and their random appearance fits a key.',
        },
        {
          ask: 'The key is per device. Is it still a finding?',
          md: 'Yes. Per-device keys limit the damage to one unit, which is the most valuable defence in this lesson, but the key is readable by anyone with a clip. Record it as "device key stored in clear in external flash", with the offset and the search result as evidence.',
        },
        {
          ask: "What should the dumps look like after the key moves into the MCU's key store?",
          md: 'No copy of the test key anywhere: the search for it finds nothing, and the region at 0x3F000 holds no key material. The firmware region can stay identical across units, because the firmware is not a secret.',
        },
        {
          ask: 'And if the design instead encrypts the external flash with a key held inside each MCU?',
          md: "The firmware's readable strings should no longer appear in either dump. And because each unit uses its own key, the same firmware should look different on A and on B. If the strings are still readable, encryption is not on; if the dumps are encrypted but identical, the encryption key is the same in every unit.",
        },
      ],
      takeaway:
        'Comparing two units separates per-device data from shared content, and searching for a known test key turns "probably a key" into evidence. Repeat the same audit after every change to how keys are stored.',
    },
    {
      t: 'check',
      questions: [
        {
          q: "For the component substitution test you swap the external flash chips between two of your units. Both units start and run normally with each other's flash. What does that tell you?",
          kind: 'arch',
          choices: [
            {
              t: 'Nothing in flash is tied to its own unit',
              ok: true,
              why: "If the contents were encrypted or authenticated with a key held inside each MCU, the other unit's flash would fail to verify. Each unit now runs with the other's data, including any identity or keys stored there.",
            },
            {
              t: 'The test passed, because both units kept working',
              why: 'Normal operation is what the test is looking for evidence against. The expected outcome is a unit that refuses to operate or falls back safely.',
            },
            {
              t: 'The flash chips must be the same part number',
              why: 'Matching parts explain why the swap works electrically. They say nothing about whether the stored data belongs to the unit reading it.',
            },
            {
              t: 'Each unit has a per-device key inside the MCU',
              why: "A per-device key inside the MCU that protected the flash would make the other unit's data fail. Normal operation points the other way.",
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Tamper tests destroy keys on purpose',
      md: `A tamper test that works erases keys, so plan for that before you open anything.

- Run tamper tests on units provisioned with test keys, never on a unit whose keys you need back.
- Make sure the unit can be provisioned again after zeroisation, and try that once before the test campaign.
- Opening an enclosure with power applied puts tools near live circuitry. Power the unit from a current-limited bench supply where you can, and keep conductive tools away from exposed pads.
- The vibration and temperature runs measure false triggers, so expect healthy units to lose their keys during them, and use units you don't need for anything else.`,
    },
    {
      t: 'exercise',
      prompt: `Review this function from a device that stores a master key in protected internal storage and uses it to derive session keys. A colleague says "the master key never leaves the secure storage API, so we are fine." Find the defect and state the fix. Then answer: which physical-access scenarios does your fix help against, and which not?`,
      code: C`
void derive_session_key(const uint8_t nonce[16], uint8_t session[32])
{
    uint8_t master[32];

    key_load(master);                       /* from protected storage */
    kdf(master, nonce, session);
    memset(master, 0, sizeof master);       /* wipe before returning */
}`,
      hints: [
        'After the `memset`, is `master` ever read again? And what is an optimising compiler allowed to do with a write that nothing reads?',
        'How could you check whether the wipe exists in the build you ship?',
        'For the second part, think about when the key is in RAM at all. Then ask who can observe RAM, and how.',
      ],
      solution: `**Defect:** the \`memset\` is a dead store. \`master\` goes out of scope immediately afterwards, so the compiler may remove the call (CERT C MSC06-C; CWE-14, compiler removal of code to clear buffers). The master key then remains in the stack frame until later calls overwrite it. That is memory the "secure storage API" no longer protects, so your colleague's claim doesn't hold.

**Fix:** erase through a \`volatile\` pointer, as in \`secure_zero\` above, or use \`memset_s\`/\`explicit_bzero\` where the library provides one. Then confirm in the disassembly of the release build that the stores are present:

\`\`\`c
${DERIVE_FIXED}\`\`\`

(Compiled with \`-Wall -Wextra -Wconversion\` and run on the host at \`-O2\` with a test \`kdf\`.)

**Test:** on the target, in a debug build, break on return from \`derive_session_key\` and search its dead stack frame for the bytes of a known test key. For the release build, the evidence is the disassembly (\`objdump -d\`: the call to \`secure_zero\`, or its inlined byte stores, after the call to \`kdf\`). A host unit test can't do this job, because reading a dead stack frame from C is itself undefined behaviour.

There's a better option still. If the hardware offers a key store that performs the derivation internally, never load the master key into RAM at all.

**What it helps against:** disclosure of stale stack contents. That could happen through a memory-dump defect or over-read (lessons 1 and 2), through a debug port opened later, or through RAM that keeps its contents across a warm reset.

**What it does not help against:** an adversary who can observe the device *while* the key is loaded. Examples are a halted core, a fault that redirects execution during the window, and power analysis of the KDF. Those need the key to stay inside hardware built to resist them. Erasing reduces exposure time. It is not a boundary.`,
    },
    `## Harder application: one shared key, one owned device

Open the HSM template of the threat-model worksheet in the Workbench and adapt it to this variant. An HSM-style device stores files for several groups, protects operations with a PIN, and transfers files to a neighbouring device over a second UART. Suppose all devices in a deployment share one transfer key, and an adversary legitimately owns one device.

Write the physical-access section of the threat model. It should cover:

- what the owned device yields,
- how that affects the other devices,
- which of the weaknesses from lessons 1 to 7 become reachable as a result,
- the three design changes that would most reduce the damage.

Rank those three changes by cost.

This closes the catalogue. The lab that follows asks you to apply lessons 1 to 4 in the form you'll use them most: reviewing someone else's module, writing findings, and proving the fixes.`,
    {
      t: 'refs',
      items: [
        {
          title: 'CWE-1263: Improper Physical Access Control',
          url: 'https://cwe.mitre.org/data/definitions/1263.html',
        },
        {
          title: 'CWE-14: Compiler Removal of Code to Clear Buffers',
          url: 'https://cwe.mitre.org/data/definitions/14.html',
        },
        {
          title: 'CWE-312: Cleartext Storage of Sensitive Information',
          url: 'https://cwe.mitre.org/data/definitions/312.html',
        },
        {
          title: 'SEI CERT C Coding Standard',
          url: 'https://wiki.sei.cmu.edu/confluence/display/c/SEI+CERT+C+Coding+Standard',
          note: 'Recommendation MSC06-C: beware of compiler optimizations',
        },
        {
          title: 'TI MSPM0 SDK: LP_MSPM0L2228 driverlib examples (tamper I/O, scratchpad erase on tamper)',
          url: 'https://github.com/TexasInstruments/mspm0-sdk/tree/main/examples/nortos/LP_MSPM0L2228/driverlib',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A device keeps its firmware and a device-unique key in external SPI flash, unencrypted. The MCU debug port is permanently disabled. What can someone with the device and a flash programmer obtain?',
      kind: 'security',
      choices: [
        {
          t: 'The firmware and the key, by reading the flash chip directly',
          ok: true,
          why: "The MCU and its debug lock aren't involved at all. An external memory answers any master on its bus, and the MCU's protection doesn't extend to a separate chip.",
        },
        {
          t: 'Nothing, because the debug port is disabled',
          why: "The debug port guards the MCU's internals. The flash chip has its own interface, and that interface doesn't pass through the debug port.",
        },
        {
          t: 'The firmware only, because keys in flash are automatically encrypted',
          why: 'Nothing is encrypted unless the design enables a flash-encryption feature and keeps its key somewhere else.',
        },
        {
          t: 'Nothing, unless they also know the SPI flash password',
          why: "Standard SPI NOR flash read commands aren't password protected by default.",
        },
      ],
    },
    {
      q: 'A secure element verifies a PIN and then drives its `AUTH_OK` pin high; the MCU opens the lock when it reads that pin as 1. Where is the weakness?',
      kind: 'circuit',
      choices: [
        {
          t: 'The verdict travels on one unauthenticated wire that can be driven from outside',
          ok: true,
          why: "Whoever drives the wire doesn't need to know the PIN. A logic level can't prove who set it. The result has to come as an authenticated response to a fresh challenge.",
        },
        {
          t: 'Secure elements can store keys but cannot verify PINs',
          why: "Many of them can. The verification isn't the weak part here. Look at what happens to its result afterwards.",
        },
        {
          t: 'GPIO inputs are too slow to read the signal reliably',
          why: "A static level is trivially readable, so speed isn't the issue.",
        },
        {
          t: 'The MCU polls the pin too rarely and could miss a short pulse from the secure element',
          why: "Polling more often doesn't help when the level itself can be forced by a third party.",
        },
      ],
    },
    {
      q: 'Which statement about tamper evidence and tamper response is correct?',
      kind: 'concept',
      choices: [
        {
          t: 'Evidence shows a later inspector that interference happened; response erases secrets when it is detected',
          ok: true,
          why: 'Neither is useful without the rest of its process: inspection for the first, and secrets held only in erasable memory for the second. A seal nobody checks proves nothing to anyone, and an erase circuit protects only the keys it can actually erase.',
        },
        {
          t: 'Tamper evidence prevents the enclosure from being opened; tamper response reports it if it happens anyway',
          why: "A seal or label breaks when the enclosure is opened. It records the event and doesn't stop it.",
        },
        {
          t: 'Tamper response is a software feature that runs in the main loop and needs no hardware support',
          why: 'It depends on sensors, and on memory that can be erased without the main supply. Both of those are hardware.',
        },
        {
          t: 'They are two names for the same mechanism, used by different industries',
          why: 'One is passive and is about detection after the fact. The other is active and is about protecting secrets at the moment of intrusion.',
        },
      ],
    },
    {
      q: 'Why may a compiler delete the last line of this function, and what is the consequence?',
      code: C`
void sign(const uint8_t *msg, size_t n, uint8_t *sig)
{
    uint8_t key[32];
    key_load(key);
    do_sign(key, msg, n, sig);
    memset(key, 0, sizeof key);
}`,
      kind: 'code',
      choices: [
        {
          t: '`key` is never read after the `memset`, so the write is a dead store',
          ok: true,
          why: 'If the write is removed, the key stays in stale stack memory after the function returns. Optimisers remove writes that can\'t affect the program\'s observable behaviour, and "an attacker reading the stack later" is not behaviour the C standard describes.',
        },
        {
          t: '`memset` cannot be used on arrays of `uint8_t`',
          why: "`memset` works on any object, so the call is valid. Being valid doesn't guarantee that it survives optimisation.",
        },
        {
          t: 'The compiler deletes it because `key` is `const`',
          why: "`key` isn't declared `const` here, and the removal has nothing to do with qualifiers on the array.",
        },
        {
          t: 'It cannot be deleted; compilers never remove function calls',
          why: 'Compilers understand the standard library functions. They treat a `memset` on a dying object like any other removable store.',
        },
      ],
    },
    {
      q: 'A fleet of 50,000 sensors shares one symmetric key for talking to the server. The team proposes potting each board to protect the key. What should the review recommend instead, as the first change?',
      kind: 'security',
      choices: [
        {
          t: 'Per-device keys, so that one extracted key compromises only one device',
          ok: true,
          why: 'The keys can be provisioned individually, or derived from a server-side master and the device ID. The dominant risk is that one extraction scales to the whole fleet. Removing that scaling is worth more than raising the cost of the single extraction.',
        },
        {
          t: 'Thicker potting compound and security screws on the enclosure',
          why: 'More of a delay measure is still a delay measure. The first successful extraction still yields the fleet key.',
        },
        {
          t: 'Storing the key twice, in two different chips, for redundancy',
          why: 'Redundant copies help availability. They also give an adversary twice as many places to find the key.',
        },
        {
          t: 'Rotating the shared key every year by firmware update, so a stolen key expires',
          why: 'Rotation limits how long a stolen key is useful. But each new shared key is exposed in the same way, by the next opened unit or update image.',
        },
      ],
    },
    {
      q: 'You are verifying the claim "no key material crosses the I²C bus between the MCU and the secure element". Which test supports it best?',
      kind: 'security',
      choices: [
        {
          t: 'Capture the bus on your own unit in every phase and search it for the test keys',
          ok: true,
          why: '"Every phase" means provisioning, authentication and normal use, decoded from a logic-analyser capture. The claim is about what is physically on the wires. So the evidence is a recording of the wires during every phase in which keys are handled.',
        },
        {
          t: "Read the secure element's datasheet for its key-export commands",
          why: 'The datasheet describes what the part can do. Whether your firmware uses the part without exporting keys is a property of your design.',
        },
        {
          t: 'Review the MCU source code for every call that reads a key from the secure element',
          why: "Review is valuable. But a library call you didn't write may transfer key material, and the source you reviewed won't show you that.",
        },
        {
          t: 'Check that the bus has pull-up resistors of the right value',
          why: 'Pull-ups make the bus work electrically. They have no bearing on what data it carries.',
        },
      ],
    },
  ],
} satisfies Lesson;
export const TESTED = { SECURE_ZERO, DERIVE_FIXED };
