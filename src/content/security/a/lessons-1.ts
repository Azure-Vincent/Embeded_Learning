// Security part A, lessons 1-4: threat modelling, crypto building blocks, secure boot, key management.
import { CT_EQUAL, CLAB_CT_STARTER, CLAB_CT_SOLUTION } from './code.ts';
import type { Lesson } from '../../../core/types.ts';

const figThreatFlow = `<svg viewBox="0 0 680 210" xmlns="http://www.w3.org/2000/svg" fill="currentColor" font-family="inherit" font-size="14" role="img" aria-label="The four threat-model questions in order, with a loop back from threat rows to assets at every design review">
<g fill="var(--surface)" stroke="currentColor" stroke-width="1.5">
<rect x="10" y="20" width="150" height="110" rx="6"/><rect x="180" y="20" width="150" height="110" rx="6"/>
<rect x="350" y="20" width="150" height="110" rx="6"/><rect x="520" y="20" width="150" height="110" rx="6"/>
</g>
<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
<path d="M160 75H178M171 69l7 6l-7 6M330 75H348M341 69l7 6l-7 6M500 75H518M511 69l7 6l-7 6"/>
<path stroke="var(--link)" stroke-dasharray="6 4" d="M595 130V165H85V132M79 139l6-7l6 7"/>
</g>
<g fill="currentColor" text-anchor="middle">
<text x="85" y="45" font-weight="600">1. Assets</text><text x="85" y="72" font-size="13">what would hurt</text><text x="85" y="92" font-size="13">if read, changed</text><text x="85" y="112" font-size="13">or made unavailable</text>
<text x="255" y="45" font-weight="600">2. Adversary</text><text x="255" y="72" font-size="13">capability level,</text><text x="255" y="92" font-size="13">from remote to</text><text x="255" y="112" font-size="13">physical, invasive</text>
<text x="425" y="45" font-weight="600">3. Boundaries</text><text x="425" y="72" font-size="13">every crossing</text><text x="425" y="92" font-size="13">into what you rely</text><text x="425" y="112" font-size="13">on is an entry point</text>
<text x="595" y="45" font-weight="600">4. Threat rows</text><text x="595" y="72" font-size="13">mitigation and test,</text><text x="595" y="92" font-size="13">or accepted,</text><text x="595" y="112" font-size="13">with a reason</text>
<text x="340" y="190">revisit at every design review and every new board revision</text>
</g>
</svg>`;

const figGuarantees = `<svg viewBox="0 0 680 240" xmlns="http://www.w3.org/2000/svg" fill="currentColor" font-family="inherit" font-size="14" role="img" aria-label="Which of confidentiality, integrity, authenticity and freshness each of hash, MAC, signature and AEAD provides">
<g fill="currentColor" text-anchor="middle" font-weight="600">
<text x="197" y="26">Confidentiality</text><text x="332" y="26">Integrity</text><text x="467" y="26">Authenticity</text><text x="602" y="26">Freshness</text>
</g>
<g fill="currentColor" font-weight="600">
<text x="10" y="63">Hash</text><text x="10" y="103">MAC</text><text x="10" y="143">Signature</text><text x="10" y="183">AEAD</text>
</g>
<g stroke="var(--line)" stroke-width="1">
<rect x="134" y="40" width="127" height="34" rx="4" fill="var(--bad-soft)"/><rect x="269" y="40" width="127" height="34" rx="4" fill="var(--warn-soft)"/><rect x="404" y="40" width="127" height="34" rx="4" fill="var(--bad-soft)"/><rect x="539" y="40" width="127" height="34" rx="4" fill="var(--bad-soft)"/>
<rect x="134" y="80" width="127" height="34" rx="4" fill="var(--bad-soft)"/><rect x="269" y="80" width="127" height="34" rx="4" fill="var(--ok-soft)"/><rect x="404" y="80" width="127" height="34" rx="4" fill="var(--ok-soft)"/><rect x="539" y="80" width="127" height="34" rx="4" fill="var(--bad-soft)"/>
<rect x="134" y="120" width="127" height="34" rx="4" fill="var(--bad-soft)"/><rect x="269" y="120" width="127" height="34" rx="4" fill="var(--ok-soft)"/><rect x="404" y="120" width="127" height="34" rx="4" fill="var(--ok-soft)"/><rect x="539" y="120" width="127" height="34" rx="4" fill="var(--bad-soft)"/>
<rect x="134" y="160" width="127" height="34" rx="4" fill="var(--ok-soft)"/><rect x="269" y="160" width="127" height="34" rx="4" fill="var(--ok-soft)"/><rect x="404" y="160" width="127" height="34" rx="4" fill="var(--ok-soft)"/><rect x="539" y="160" width="127" height="34" rx="4" fill="var(--bad-soft)"/>
</g>
<g fill="currentColor" text-anchor="middle" font-size="13">
<text x="197" y="62">no</text><text x="332" y="62">if digest trusted</text><text x="467" y="62">no</text><text x="602" y="62">no</text>
<text x="197" y="102">no</text><text x="332" y="102">yes</text><text x="467" y="102">key holders</text><text x="602" y="102">no</text>
<text x="197" y="142">no</text><text x="332" y="142">yes</text><text x="467" y="142">any verifier</text><text x="602" y="142">no</text>
<text x="197" y="182">yes</text><text x="332" y="182">yes</text><text x="467" y="182">key holders</text><text x="602" y="182">no</text>
</g>
<text x="10" y="226" fill="currentColor">Freshness comes from the protocol (counter, nonce, challenge), never from a primitive.</text>
</svg>`;

const figBootChain = `<svg viewBox="0 0 680 260" xmlns="http://www.w3.org/2000/svg" fill="currentColor" font-family="inherit" font-size="14" role="img" aria-label="Mask ROM checks the bootloader against a digest in OTP, the bootloader checks the application, and any failed check stops the boot">
<g stroke="currentColor" stroke-width="1.5">
<rect x="20" y="30" width="150" height="70" rx="6" fill="var(--copper-soft)"/>
<rect x="265" y="30" width="150" height="70" rx="6" fill="var(--surface)"/>
<rect x="510" y="30" width="150" height="70" rx="6" fill="var(--surface)"/>
<rect x="20" y="190" width="150" height="50" rx="6" fill="var(--copper-soft)"/>
<rect x="250" y="195" width="420" height="50" rx="6" fill="var(--bad-soft)" stroke="var(--bad)"/>
</g>
<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
<path d="M170 65H263M255 59l8 6l-8 6M415 65H508M500 59l8 6l-8 6"/>
<path stroke-dasharray="5 4" d="M95 190V102"/>
</g>
<g fill="currentColor" text-anchor="middle">
<text x="95" y="58" font-weight="600">Mask ROM</text><text x="95" y="82" font-size="13">immutable</text>
<text x="340" y="58" font-weight="600">Bootloader</text><text x="340" y="82" font-size="13">in flash, signed</text>
<text x="585" y="58" font-weight="600">Application</text><text x="585" y="82" font-size="13">in flash, signed</text>
<text x="95" y="211" font-size="13">OTP: digest of the</text><text x="95" y="229" font-size="13">trusted public key</text>
<text x="217" y="125" font-size="13">checks before the jump:</text><text x="217" y="145" font-size="13">1. key hash = OTP digest</text><text x="217" y="165" font-size="13">2. signature over image</text>
<text x="462" y="125" font-size="13">same two checks,</text><text x="462" y="145" font-size="13">plus version ≥ floor</text>
<text x="460" y="216" font-weight="600">any check fails: stop</text><text x="460" y="236" font-size="13">no jump, and no fallback to unverified code</text>
</g>
</svg>`;

const figSignedImage = `<svg viewBox="0 0 680 250" xmlns="http://www.w3.org/2000/svg" fill="currentColor" font-family="inherit" font-size="14" role="img" aria-label="The signed file from the espsecure experiment, 8192 bytes of data plus a 4 KB signature block, and the start of ESP32-S3 flash with the bootloader at 0x0 and the partition table at 0x8000">
<g stroke="currentColor" stroke-width="1.5">
<rect x="10" y="32" width="440" height="40" fill="var(--surface)"/>
<rect x="450" y="32" width="220" height="40" fill="var(--copper-soft)"/>
<rect x="10" y="182" width="400" height="40" fill="var(--surface)"/>
<rect x="410" y="182" width="120" height="40" fill="var(--mask-soft)"/>
<rect x="530" y="182" width="140" height="40" fill="none" stroke-dasharray="5 4"/>
</g>
<g fill="currentColor">
<text x="10" y="20" font-weight="600">image_signed.bin, 12288 bytes</text>
<text x="230" y="57" text-anchor="middle">image.bin data, 8192 bytes</text>
<text x="560" y="57" text-anchor="middle">signature block, 4 KB</text>
<text x="10" y="92" font-size="13">0</text><text x="450" y="92" font-size="13" text-anchor="middle">8192</text><text x="670" y="92" font-size="13" text-anchor="end">12288</text>
<text x="670" y="114" font-size="13" text-anchor="end">holds the public key and the signature;</text>
<text x="670" y="134" font-size="13" text-anchor="end">the key's SHA-256 digest is what eFuse stores</text>
<text x="10" y="170" font-weight="600">Start of flash on ESP32-S3, C3 and C6</text>
<text x="210" y="207" text-anchor="middle">second-stage bootloader</text>
<text x="470" y="207" text-anchor="middle" font-size="13">partition table</text>
<text x="600" y="207" text-anchor="middle" font-size="13">apps, data</text>
<text x="10" y="242" font-size="13">0x0</text><text x="410" y="242" font-size="13" text-anchor="middle">0x8000</text>
</g>
</svg>`;

const figStation = `<svg viewBox="0 0 680 235" xmlns="http://www.w3.org/2000/svg" fill="currentColor" font-family="inherit" font-size="14" role="img" aria-label="Provisioning station order: write keys, verify them, quarantine on failure, then burn protect bits, lock debug and read back the final state">
<g stroke="currentColor" stroke-width="1.5">
<rect x="10" y="30" width="200" height="60" rx="6" fill="var(--surface)"/>
<rect x="240" y="30" width="200" height="60" rx="6" fill="var(--surface)"/>
<rect x="470" y="30" width="200" height="60" rx="6" fill="var(--bad-soft)"/>
<rect x="10" y="160" width="200" height="60" rx="6" fill="var(--warn-soft)"/>
<rect x="240" y="160" width="200" height="60" rx="6" fill="var(--warn-soft)"/>
<rect x="470" y="160" width="200" height="60" rx="6" fill="var(--warn-soft)"/>
</g>
<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
<path d="M210 60H238M231 54l7 6l-7 6M440 60H468M461 54l7 6l-7 6"/>
<path d="M340 90V150H110V158M104 151l6 7l6-7"/>
<path d="M210 190H238M231 184l7 6l-7 6M440 190H468M461 184l7 6l-7 6"/>
<path stroke="var(--warn)" stroke-dasharray="6 4" d="M10 128H670"/>
</g>
<g fill="currentColor">
<text x="10" y="20" font-size="13">reversible: a mistake can still be corrected</text>
<text x="670" y="146" font-size="13" text-anchor="end">one-way from here on</text>
<text x="350" y="120" font-size="13">pass</text>
<text x="455" y="50" font-size="13" text-anchor="middle">fail</text>
</g>
<g fill="currentColor" text-anchor="middle">
<text x="110" y="55" font-weight="600">1. Write keys</text><text x="110" y="76" font-size="13">or generate on device</text>
<text x="340" y="55" font-weight="600">2. Read back or</text><text x="340" y="76" font-weight="600">verify by use</text>
<text x="570" y="55" font-weight="600">Quarantine the unit</text><text x="570" y="76" font-size="13">no rework by hand</text>
<text x="110" y="185" font-weight="600">3. Burn read- and</text><text x="110" y="206" font-weight="600">write-protect bits</text>
<text x="340" y="196" font-weight="600">4. Lock debug</text>
<text x="570" y="185" font-weight="600">5. Read back final</text><text x="570" y="206" font-size="13">state, record per serial</text>
</g>
</svg>`;

const figRevokeSlots = `<svg viewBox="0 0 680 200" xmlns="http://www.w3.org/2000/svg" fill="currentColor" font-family="inherit" font-size="14" role="img" aria-label="Three key-digest slots before and after retiring key 0: slot 0 moves from in use to revoked and slot 1 moves from spare to in use">
<g stroke="currentColor" stroke-width="1.5">
<rect x="120" y="20" width="170" height="56" rx="6" fill="var(--ok-soft)"/>
<rect x="300" y="20" width="170" height="56" rx="6" fill="var(--surface)"/>
<rect x="480" y="20" width="170" height="56" rx="6" fill="var(--bad-soft)"/>
<rect x="120" y="110" width="170" height="56" rx="6" fill="var(--bad-soft)"/>
<rect x="300" y="110" width="170" height="56" rx="6" fill="var(--ok-soft)"/>
<rect x="480" y="110" width="170" height="56" rx="6" fill="var(--bad-soft)"/>
</g>
<g fill="currentColor">
<text x="10" y="53" font-weight="600">Before</text><text x="10" y="143" font-weight="600">After</text>
</g>
<g fill="currentColor" text-anchor="middle">
<text x="205" y="42" font-weight="600">slot 0</text><text x="205" y="64" font-size="13">K0 digest, in use</text>
<text x="385" y="42" font-weight="600">slot 1</text><text x="385" y="64" font-size="13">K1 digest, spare</text>
<text x="565" y="42" font-weight="600">slot 2</text><text x="565" y="64" font-size="13">revoked at factory</text>
<text x="205" y="132" font-weight="600">slot 0</text><text x="205" y="154" font-size="13">K0 revoked</text>
<text x="385" y="132" font-weight="600">slot 1</text><text x="385" y="154" font-size="13">K1 digest, in use</text>
<text x="565" y="132" font-weight="600">slot 2</text><text x="565" y="154" font-size="13">revoked at factory</text>
</g>
<text x="10" y="192" fill="currentColor" font-size="13">Slot 0 is revoked only after an image signed with K1 has booted on that unit.</text>
</svg>`;

const threatModel: Lesson = {
  id: 'sec-a-threat-model',
  title: 'Embedded threat modelling',
  minutes: 45,
  summary: `Before you choose a single mechanism, you decide what you're protecting, who you're protecting it from, and which doors they could come through.`,
  skills: ['sec-a-threat-model'],
  blocks: [
    `## Why you need a threat model before you design anything

Suppose you're on the team building a battery-powered smart lock, and a design review offers you three security measures: encrypt the flash, add a tamper switch, or move to a more expensive microcontroller with a secure element. Each one costs money and schedule. Which one matters?

You can't answer that yet. Nobody can, until someone has written down what the lock is protecting and who is expected to attack it. Without that, a design review has no basis for ranking proposals.

The document that holds those answers is a **threat model**: a short record of what a product protects, who is expected to attack it, and through which entry points. You write it before the design is fixed, and every protective mechanism in the rest of this section traces back to a line in it.

That link works in both directions. A mechanism with no line in the threat model is cost without a reason. A line with no mechanism is a known, accepted risk, and you should be able to say who accepted it.

We'll use the smart lock as the running example for this lesson.`,

    `## The four questions a threat model answers

A threat model answers four questions, in this order.

1. **What are the assets?** An **asset** is anything that would hurt if it were read, changed or made unavailable, so list those. For the lock, that's the ability to open the door, the pairing keys, the firmware signing trust, the access log, and the vendor's ability to update devices.
2. **Who is the adversary and what can they do?** The **adversary** is whoever you expect to attack the product. Describe what they are capable of, and leave their personality out of it. These capability levels are useful for embedded products:

| Level | Access | Typical means |
|---|---|---|
| Remote | Network or radio only | Crafted packets, replayed messages, a malicious update server |
| Proximate | Within radio range or on a shared bus | Sniffing and injecting radio or bus traffic |
| Physical, brief | Hands on the device for minutes, no opening | Buttons, exposed connectors, power cycling |
| Physical, invasive | Owns a unit, can open it, days of time | Debug headers, flash readout, bus probing, fault injection, side channels |
| Insider or supply chain | Access to build systems, factory, or keys | Leaked signing key, modified image at the factory |

3. **Where are the trust boundaries and entry points?** Draw the system. Then mark every place where data or physical influence crosses from something the adversary controls into something you rely on. Each of those lines is a **trust boundary**, and each crossing is an entry point.
4. **Which threats will you defend against, how, and how will you check?** Each threat gets a **mitigation** (the thing you do about it) and a test. If you decide not to defend against it, it gets an explicit "accepted" with a reason.`,

    {
      t: 'figure',
      caption: `The four questions in the order you answer them. The dashed arrow is the part teams forget: the table is reopened whenever the design or the product statement changes.`,
      svg: figThreatFlow,
    },

    {
      t: 'callout',
      kind: 'why',
      md: `The capability table is what stops the review from drifting into "but a nation state could…". Say the product statement tells you the adversary owns a unit and has a week. Then debug-port locking and per-device keys are in scope, and you may be able to argue that a laser fault-injection rig is out of scope. Either way, both decisions are now written down, so someone can review them.`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'Someone stands on the pavement, records the lock exchanging an "unlock" over BLE, and plays the recording back an hour later. Which capability level does the threat row name?',
          kind: 'security',
          choices: [
            {
              t: 'Remote',
              why: `Remote describes an adversary who reaches the device over a network from anywhere. Recording BLE traffic needs someone within radio range, and the table gives that its own level.`,
            },
            {
              t: 'Proximate',
              ok: true,
              why: `The adversary is within radio range and never touches the device, which is exactly what this level describes. It matches row T1 later in the lesson.`,
            },
            {
              t: 'Physical, brief',
              why: `That level means hands on the device for minutes. Nothing here involves touching the lock, its buttons or its connectors.`,
            },
            {
              t: 'Physical, invasive',
              why: `That level is for someone who owns a unit and opens it. This adversary works from outside the door, with a radio only.`,
            },
          ],
        },
      ],
    },

    `## Taking inventory of the hardware and firmware attack surface

Threat modelling for software tends to stop at the network interfaces. An embedded device has more doors than that, and several of them aren't data interfaces at all. Together they make up the device's **attack surface**: every place where something from outside can reach it.

Walk through the board and the firmware with the list below, and write one row for each item that exists on your product.

| Entry point | What crosses it | Design question it raises |
|---|---|---|
| Debug port (JTAG, SWD) | Full read and write of memory and CPU state | Is it locked, authenticated or disabled in production? How is that tested? |
| Serial console and ROM download mode | Commands, log output, sometimes flash programming | What can be typed or read with no authentication? Do logs contain secrets? |
| On-board buses (I2C, SPI, UART between chips) | Sensor data, commands, sometimes keys in the clear | Would a probe on this bus see or change anything that matters? |
| External flash or EEPROM | Firmware, configuration, stored secrets | If the chip is read or rewritten out of circuit, what is exposed or altered? |
| Update channel | New firmware | Who can produce an image the device accepts? Can an old image be reinstalled? |
| Radio (BLE, Wi-Fi, sub-GHz) | Packets from anyone in range | Are messages authenticated and fresh, or can they be replayed? |
| Power and clock | Voltage and timing the CPU depends on | Does any single branch decide a security outcome if the CPU misbehaves for one instruction? |
| Timing, power draw, EM emissions | Information leaking out | Does execution time or current depend on secret data? |
| Manufacturing and repair interfaces | Provisioning commands, test modes | Is there a test mode that survives into shipped units? |

The other half of this section covers each of these weakness classes in detail. For now the inventory has one job, which is to make sure nothing gets forgotten.`,

    {
      t: 'ascii',
      caption: `The trust boundaries for the smart lock. Follow each arrow: any arrow that crosses a dashed line needs authentication, validation, or a written acceptance.`,
      text: `  phone app ~~~~BLE~~~~>:                      :
                        :  +---------------+   :   +-----------+
  update server ~~~~~~~>:  |  MCU          |===SPI==| ext flash |
                        :  |  ROM > boot   |   :   +-----------+
  anyone at the door    :  |  > app        |---GPIO--> motor driver
   - button, keypad --->:  |               |   :
   - opens the case ....:..|.SWD header....|   :
   - controls the       :  +-------^-------+   :
     battery contacts ..:..........|...........:
                           power and clock
  - - - - - - - - - - - -  trust boundary  - - - - - - - - - - -`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'Your inventory of a meter board finds a ROM download mode on two exposed pads. It can rewrite flash with no authentication, and it is still enabled on shipped units. What goes in the threat table?',
          kind: 'security',
          choices: [
            {
              t: 'A row: firmware replaced through the pads; restrict the mode; test it on a production unit',
              ok: true,
              why: `The pads are an entry point the adversary can reach, and the inventory exists so that entries like this become rows. A mitigation without a test on a production-configured unit is only an assumption.`,
            },
            {
              t: 'No row: the mode exists for manufacturing, so it belongs to the factory and not to the threat model',
              why: `The inventory table lists manufacturing interfaces and test modes because they often survive into shipped units. Whatever its purpose, an interface that rewrites flash is an entry point.`,
            },
            {
              t: 'An accepted risk with no reason given, because every serial port needs someone at the device',
              why: `An accepted risk needs a written reason that someone can review. Needing hands on the device places the adversary at a capability level, and it doesn't make the entry point go away.`,
            },
            {
              t: 'A row under the radio entry point, since that is how new firmware normally reaches the device',
              why: `Each entry point gets its own row, because each needs its own mitigation and test. The radio row says nothing about two pads on the board.`,
            },
          ],
        },
      ],
    },

    `## Worked example: three rows for the lock

Now let's turn the four questions into actual rows. A useful row has six fields: a number, the asset, the adversary and their entry point, the threat, the mitigation, and how you verify it. Here are three rows for the lock, written the way they would appear in a design document.

| # | Asset | Adversary and entry point | Threat | Mitigation | Verification |
|---|---|---|---|---|---|
| T1 | Ability to open the door | Proximate; BLE | Record a valid "unlock" and send it again later | Challenge-response with a fresh random nonce per attempt; MAC over the nonce and command | Replay a captured exchange against a test unit: it must be rejected. Unit test with a repeated nonce. |
| T2 | Pairing key | Physical, invasive; SWD header | Read the key out of flash through the debugger | Disable or lock debug access in production; store the key in protected storage; per-device key so one unit does not unlock others | On a production-configured unit, a debug probe must fail to attach or read. Read the lifecycle setting back in the factory test. |
| T3 | Firmware trust | Physical, invasive; external flash | Rewrite flash with modified firmware that accepts any key | Secure boot from an immutable root; signed updates | Flip one bit of the app in flash on a test unit: it must refuse to boot. |

Read T1 across. The asset is the ability to open the door. The adversary is within radio range and comes in over BLE. The threat is that they record a valid "unlock" and send it again later. The mitigation makes every attempt different, and the verification is a replay that must be rejected.

Notice what the rows leave out. None of them says "use AES-256". Each one says what must be true and how you'll know that it is. The algorithm is a detail that sits under the mitigation.`,

    {
      t: 'callout',
      kind: 'safe',
      md: `The verification column asks you to replay traffic, flip a bit in flash and attach a probe to a production-configured unit. Each of those can leave a unit unbootable, or locked so that you can no longer reprogram it. Run them on test units you own and have set aside for testing, never on the only prototype or a customer's lock. Before you change flash, save a full image of the unit so you can write it back. On a unit with debug access locked, assume a failed test may leave it as it is for good. And keep these tests to hardware you own or are authorised to test.`,
    },

    {
      t: 'predict',
      q: "The lock team has budget for one mitigation this sprint. The product statement says the main adversary is a burglar who buys the same lock model to study it at home, then attacks other people's doors from outside without opening them. Which finding should be fixed first?",
      choices: [
        {
          t: 'Every lock ships with the same pairing master key in its flash, and the debug header is open',
          ok: true,
          why: `The stated adversary owns one unit and attacks others. A secret shared by the whole fleet only has to be extracted once, at home, and then one afternoon of work becomes access to every door. For the capability described, nothing has a higher impact.`,
        },
        {
          t: "The lock's case can be opened with a common screwdriver in under a minute",
          why: `How fast a case opens matters when the attack happens at the victim's door. This adversary works on their own unit at home, where they can open any case given time, and they never open the victim's.`,
        },
        {
          t: 'The access log is stored unencrypted',
          why: `The log is an asset, but to read it someone has to open the victim's unit and read it out, and the stated adversary doesn't do that. It ranks below anything that opens doors remotely.`,
        },
        {
          t: 'The firmware has no stack canaries',
          why: `A missing hardening measure is a weakness. It isn't a threat on its own. Before it ranks, there has to be a reachable memory-corruption bug behind an entry point, and nobody has identified one here.`,
        },
      ],
      reveal: `To prioritise, you multiply the impact by how well the threat fits the adversary you actually named. Findings of the "break once, break everywhere" kind (shared secrets, a shared signing key in the image) sit at the top for any adversary who can buy a unit.`,
    },

    `## How to decide what to fix first

You'll always have more threats than time, so you need a way to rank them. For each threat, estimate two things on a coarse scale (low, medium, high). Write down your reasoning as well as the score, because the reasoning is what a reviewer can check.

- **Impact** if it succeeds. Does it affect one device or the fleet? Can an update recover from it, or is it permanent? Is the loss safety, money or privacy?
- **Feasibility** for the adversary you named. What access, equipment, skill and time does it need, and does it scale?

Then apply three rules of thumb. They hold across products.

1. **Fleet-wide beats per-device.** Anything that turns one compromised unit into all units goes first.
2. **Unrecoverable beats recoverable.** You can't patch a flaw in ROM or OTP. You can patch a flaw in the application, as long as the update mechanism is sound. That's why the update mechanism and the boot chain deserve more review than their line count suggests.
3. **Cheap beats exotic.** An open UART console is more likely to be used than a decapsulated die, even if the die is more interesting to talk about.`,

    {
      t: 'check',
      questions: [
        {
          q: "Two findings are equally cheap for your adversary and both affect every unit. One is a flaw in the application's BLE command parser, and the update mechanism is sound. The other is a flaw in the boot ROM. Which do you rank first?",
          kind: 'security',
          choices: [
            {
              t: 'The ROM flaw, since no update can fix it',
              ok: true,
              why: `With scale and cost equal, recoverability decides. A signed update can replace the parser in the field, while the ROM stays as it is for the life of every unit.`,
            },
            {
              t: 'The parser flaw, because application code is larger and so likely to hide more bugs',
              why: `The size of the code says something about where to look for more findings. It doesn't change the impact of the two you already have, and one of them can be patched.`,
            },
            {
              t: 'Neither: equal cost and equal scale mean equal rank, so the schedule decides',
              why: `Impact has more than one part. Whether the damage can be recovered by an update is one of the questions on the impact scale, and here it separates the two.`,
            },
          ],
        },
      ],
    },

    {
      t: 'worked',
      title: 'Ranking three findings for the lock',
      problem: `The lock's review ends with three findings and time to fix one before release. The product statement names two adversaries: anyone within radio range, and someone who buys a unit and studies it at home for a week. Every lock has its own pairing key. Firmware updates can be sent to a lock over BLE, and the lock checks only the signature on them.

- **F1.** A serial console on an internal header prints that unit's pairing key at boot.
- **F2.** The bootloader accepts any image signed with the release key, whatever its version. Last year's signed image has a published flaw in its BLE handling.
- **F3.** The access log in external flash has no integrity protection.

Rank them with the impact and feasibility scales and the three rules of thumb, then write the threat row for the one you fix first.`,
      steps: [
        {
          ask: 'Which capability level and entry point does each finding need?',
          md: `**F1** needs the case open to reach an internal header: physical, invasive. **F2** needs only a radio, because updates arrive over BLE: proximate. **F3** needs the external flash read or rewritten: physical, invasive.`,
        },
        {
          ask: 'What is the impact of each, on how many units, and can an update recover it?',
          md: `**F1** exposes one unit's key, because keys are per device. **F2** works on every lock in range, because every lock accepts last year's image, and it brings back a flaw that the current firmware had fixed. **F3** lets someone alter one unit's log; no door opens. All three can be fixed by a signed update, once the update path refuses old images.`,
        },
        {
          ask: 'Apply the three rules of thumb. Which goes first?',
          md: `Fleet-wide beats per-device, so **F2** goes first. It is also cheap: a radio and a copy of an image that was once published. Between the other two, cheap beats exotic: a console header is easier to use than rewriting a flash chip, and it hands over a key. So the order is F2, F1, F3.`,
        },
        {
          ask: 'Write the row for F2, in the six-field form.',
          md: `| # | Asset | Adversary and entry point | Threat | Mitigation | Verification |
|---|---|---|---|---|---|
| T4 | Ability to open the door | Proximate; BLE update path | Install last year's signed image to bring back its known flaw | Version floor (anti-rollback) checked before an image is accepted | On a test unit, offer last year's signed image: it must be refused, and the current image must still install |

The second half of the verification matters as much as the first: a rollback check that also refuses good updates would strand every lock on its current firmware.`,
        },
        {
          ask: 'What happens to F1 and F3?',
          md: `They don't disappear. F1 gets a row and a date (remove the key from the console output in the next release). F3 is either scheduled or written down as accepted, with the reason (one unit, no door opens) and the name of whoever accepted it.`,
        },
      ],
      takeaway: `F2 is fixed first, because it is the only finding that scales to the fleet with nothing more than a radio. The method carries over: place each finding at a capability level, ask how far its impact reaches and whether an update can undo it, apply the three rules, and finish with a verification step that checks the fix doesn't break the normal path.`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      title: 'Common mistake: listing mechanisms instead of threats',
      md: `A "security requirements" page that reads "AES-256, secure boot, encrypted flash" is a shopping list. You can't review it, because nobody can tell whether those three things cover the assets. You can't test it either, because nothing in it states what must not happen. Write the threat first ("an adversary with SWD access must not be able to read the pairing key") and derive the mechanism from it.`,
    },

    {
      t: 'callout',
      kind: 'decision',
      title: 'Design decision: how much threat model is enough',
      md: `I'd use a one-page table per product and revisit it at every design review, in preference to a formal methodology with tooling. There are two alternatives. One is no model at all, where decisions get made by whoever argues longest. The other is a heavyweight process, which gets done once, filed and never updated. A table that the firmware team edits in the same repository as the code is the version that stays true. STRIDE, a checklist of threat categories, is useful as a prompt at each boundary. Don't let it turn into paperwork.`,
    },

    {
      t: 'widget',
      name: 'threat-model',
      props: { template: 'smart-lock' },
      title: 'Threat model worksheet: smart lock',
      caption: `Now it's your turn. Fill in the assets, adversaries and entry points, then write at least five threats, each with a mitigation and a verification step. Export the result to your notebook, because the lab at the end of this half builds on it.`,
    },

    {
      t: 'exercise',
      prompt: `A soil-moisture sensor node runs on a coin cell, reports over a sub-GHz radio to a gateway, stores a network key in external SPI flash, and has an unpopulated 4-pin header labelled TX RX 3V3 GND. The customer is a farm; nodes sit in open fields.

Write **three** threat rows (asset, adversary and entry point, threat, mitigation, verification). Then state one threat you would explicitly accept and why.`,
      hints: [
        `Start from the assets: what would the farm lose? Wrong readings may matter more to them than secret readings.`,
        `The nodes sit unattended in a field. Which capability level does that give to a curious or malicious person?`,
        `Look back at the inventory table and find the entries this node has: radio, external flash, serial header. One row for each is a reasonable start.`,
        `An accepted risk needs a reason tied to impact or to the adversary, such as "requires destroying the node, affects one node".`,
      ],
      solution: `There's more than one good answer. Here is one reasonable set of rows:

| Asset | Adversary and entry point | Threat | Mitigation | Verification |
|---|---|---|---|---|
| Integrity of readings | Proximate; radio | Inject false readings so irrigation runs or stops | Authenticate every packet with a MAC and a message counter | Send a packet with a wrong tag and a replayed packet to the gateway: both dropped |
| Network key | Physical, invasive; SPI flash | Read the key from the flash chip of one stolen node and impersonate any node | Per-node keys derived from a master that never leaves the gateway/back end; a stolen node exposes only itself | Dump the flash of a test node; confirm the key found does not authenticate as another node |
| Node firmware | Physical, brief; serial header | Use the console or ROM loader to read or replace firmware | No unauthenticated console in production builds; restrict the ROM download mode | Connect to the header on a production-configured unit: no shell, no flash read |

**Accepted:** physical destruction or theft of a node, which is a denial of service for that node. It affects one node, the farmer sees it as a missing sensor, and no electronic measure prevents it.

Confidentiality of the moisture readings is also a candidate for acceptance. Encrypting costs little if you already authenticate. But if energy is tight, it's the first thing to drop, because the readings aren't sensitive.`,
    },

    `## A harder case: the same method on a different product

The method doesn't depend on the product, so let's point it at something quite unlike a lock. The 2026 MITRE eCTF reference design (MSPM0L2228) is a hardware security module, or HSM. It stores files in slots. Each slot is owned by a group, with read, write and receive permissions and a PIN.

Its inventory is different from the lock's. In place of a radio it has two UARTs: a control interface and an HSM-to-HSM transfer interface. It has internal flash that holds a file table at a fixed address. And it has a debug port, on a board the adversary holds in their hands.

Open the worksheet below and model it. Use the capability table as you go. In a competition the adversary has the device, the source code of the reference design and weeks of time, so "physical, invasive" is the default here and not the exception.

This is a course exercise on a simulated worksheet, not official MITRE material. The competition's actual security requirements are published on its rules site, and there are three for 2026. Paraphrased:

1. No action on a file without a validly provisioned HSM that holds the matching permission for that file's group.
2. No PIN-protected action without prior knowledge of the PIN, and the PIN itself must not leak.
3. An HSM must only receive files that were generated by a valid HSM with write permission for that group.

The rules also cap any operation with an invalid PIN at 5 seconds.

Read the exact wording at [rules.ectf.mitre.org/2026/specs/security_reqs.html](https://rules.ectf.mitre.org/2026/specs/security_reqs.html) before you rely on this summary. As you read, notice that each requirement names an outcome an attacker must not reach. That's the form this lesson asks you to write threats in.`,

    {
      t: 'widget',
      name: 'threat-model',
      props: { template: 'hsm' },
      title: 'Threat model worksheet: file-storing HSM',
    },

    {
      t: 'callout',
      kind: 'security',
      title: 'How you detect a missing or stale threat model',
      md: `In a design review, ask three questions. Can anyone point to the document? Does it mention every connector, header and radio on the current board revision? Does each mitigation have a named test that exists in the test plan? If the answer to any of them is "no", that is your finding. You verify a threat model through the test list it generates: if a row has no test, you don't know whether its mitigation works.`,
    },
  ],
  quiz: [
    {
      q: 'A team writes "the device shall use AES-256" as its security requirement. What is the main problem with that statement?',
      kind: 'concept',
      choices: [
        {
          t: 'It names a mechanism, not what must be protected or from whom',
          ok: true,
          why: `A requirement has to state an outcome ("X must not be readable by an adversary with Y access"). Only once you have that can you judge whether a cipher, and which use of it, achieves the outcome.`,
        },
        {
          t: 'AES-256 is too slow for a battery-powered microcontroller, so the requirement cannot be met in practice',
          why: `Many microcontrollers have AES hardware, and software AES is practical on small cores. Speed isn't what makes this statement a poor requirement.`,
        },
        {
          t: 'It should say AES-128, the standard choice for embedded devices',
          why: `If you change the key size, the same gap is still there: nothing says what is encrypted, where the key lives or which threat is being addressed.`,
        },
      ],
    },
    {
      q: 'Which finding ranks highest for an adversary who can buy one unit and study it for a week?',
      kind: 'security',
      choices: [
        {
          t: 'A single pairing secret shared by all units is stored in the firmware image, readable from any one unit',
          ok: true,
          why: `The adversary extracts it once, from the unit they bought, and the whole fleet is compromised. When you rank findings, scale of impact dominates.`,
        },
        {
          t: 'The device can be reset by removing the battery',
          why: `Power cycling is expected behaviour. It only becomes a threat if some security state is lost on reset, and nothing here shows that it is.`,
        },
        {
          t: "A per-device key can be read out of that unit's RAM with a debug probe in a few minutes",
          why: `That's a real finding, but its impact stops at the unit the adversary already owns. It ranks below anything that transfers to other units.`,
        },
        {
          t: 'The enclosure has no tamper-evident seal',
          why: `A seal tells the owner that a unit was opened. This adversary opens their own unit, where evidence of opening changes nothing.`,
        },
      ],
    },
    {
      q: 'Why do power and clock inputs appear in a hardware attack-surface inventory even though no data is sent over them?',
      kind: 'arch',
      choices: [
        {
          t: 'Disturbing them can make the CPU misexecute an instruction that a security decision rests on',
          ok: true,
          why: `They are a channel of physical influence. Putting them on the list forces you to ask "what happens if this one check misbehaves?" while you're still designing.`,
        },
        {
          t: 'Firmware updates are often delivered over the power line',
          why: `Power-line communication does exist in some products, but that would make it a data interface, and you'd list it under the update channel. The reason these inputs are on the list applies to every MCU.`,
        },
        {
          t: 'They are listed so that brown-out resets are handled gracefully and no state is corrupted when the battery sags',
          why: `Brown-out handling is a reliability concern. The inventory is about what an adversary can influence on purpose.`,
        },
      ],
    },
    {
      q: 'A row in your threat table has a mitigation but the "verification" column is empty. What does that tell you?',
      kind: 'concept',
      choices: [
        {
          t: 'You do not know that the mitigation works, or that it is switched on',
          ok: true,
          why: `A mitigation you haven't tested is an assumption. Many field failures are mechanisms that existed in the SDK but were never switched on in the shipped configuration.`,
        },
        {
          t: 'Nothing: a mitigation that is a standard, vendor-tested SDK feature needs no test of your own',
          why: `Standard features are exactly the ones that get left in their default state, and the default is often disabled. A feature being available is different from it being active on the unit you ship.`,
        },
        {
          t: 'The threat should be deleted from the table',
          why: `The threat still exists whether or not you have a test for it. If you remove the row, you hide the gap instead of closing it.`,
        },
      ],
    },
    {
      q: 'The product is a toy with no network, no stored personal data, and firmware that the vendor is happy for hobbyists to modify. A reviewer asks for secure boot and flash encryption. What is the sound response?',
      kind: 'concept',
      choices: [
        {
          t: 'Write down assets and adversaries; if modified firmware harms no asset, record that secure boot is not required',
          ok: true,
          why: `A threat model is allowed to conclude that a mechanism is unnecessary. Because you recorded the reasoning, someone can review the decision later, when the product gains a radio.`,
        },
        {
          t: 'Add both anyway: they cost nothing extra in the SDK, and more security is always better',
          why: `Each mechanism adds cost, factory steps and ways to brick units. If there's no asset for it to protect, that cost buys nothing.`,
        },
        {
          t: 'Refuse without discussion: toys are never attacked, so the review time is better spent elsewhere',
          why: `The product category doesn't decide this. The assets do. A toy with a microphone and Wi-Fi would get a very different answer.`,
        },
      ],
    },
    {
      q: 'Which statement about trust boundaries is correct?',
      kind: 'arch',
      choices: [
        {
          t: 'A bus between two chips on one board is a boundary if the adversary has physical access',
          ok: true,
          why: `With physical access, the adversary can probe and drive the traces on the board. Whether two chips trust each other's traffic then has to be a decision you make deliberately.`,
        },
        {
          t: 'Trust boundaries exist only where the device connects to a network or radio, because that is where outside data arrives',
          why: `That's the software-centric view. It misses debug ports, removable storage and on-board buses, which are the first things examined on a unit an adversary owns.`,
        },
        {
          t: 'Everything inside the enclosure is on the trusted side',
          why: `An enclosure delays access. It doesn't prevent access for anyone who owns the unit. The boundary follows the capability you stated for the adversary.`,
        },
      ],
    },
  ],
};

const cryptoBlocks: Lesson = {
  id: 'sec-a-crypto-blocks',
  title: 'Cryptographic building blocks for firmware engineers',
  minutes: 60,
  summary: `Hashes, MACs, signatures and authenticated encryption: what each one guarantees, what it doesn't, and the conditions that have to hold for the guarantee to be real.`,
  skills: ['sec-a-crypto-choose', 'sec-a-secure-c'],
  blocks: [
    `## Why the choice of primitive matters

Picture a bootloader that accepts firmware images over UART. It refuses any image whose trailing CRC-32 doesn't match. Is that bootloader protected against tampering?

It isn't. Anyone who changes the image can recompute the CRC, because computing a CRC needs no secret. The check detects a bit flipped by a noisy cable, and it cannot detect a deliberate change.

That mistake has a general shape. A **cryptographic primitive** is a building block such as a hash, a MAC, a signature or a cipher. Each one gives a specific guarantee under specific conditions, and none of them gives every guarantee. Almost every cryptographic failure in embedded products comes down to a primitive being used for a guarantee it doesn't give.

So this lesson is a map of which primitive gives which guarantee. You won't implement any of them. You'll learn to choose between them and to state the conditions each one needs.`,

    `## The four guarantees you can ask for

Before we look at any primitive, we need names for what you might want from one. There are four.

| Guarantee | Meaning | Example requirement |
|---|---|---|
| **Confidentiality** | Only holders of a key can read the data | The Wi-Fi password in flash must not be readable from a chip dump |
| **Integrity** | Any change to the data is detected | A corrupted configuration record must be rejected |
| **Authenticity** | The data was produced by a holder of a specific key | Only the vendor can produce firmware the device will run |
| **Freshness** | The data is not an old valid message sent again | A recorded "unlock" must not work twice |

No single primitive gives you all four. Freshness is never given by a primitive at all. It comes from how you design the protocol (counters, nonces, timestamps), and we cover it with replay defences in the other half of this section.

With those four names in hand, let's go through the primitives one at a time and ask of each: what does it give, what does it not give, and under what conditions?`,

    `## Hash functions: a fingerprint with no key

A **cryptographic hash** takes any number of bytes and returns a fixed-size value called a **digest**. SHA-256, which is specified in FIPS 180-4, returns 32 bytes.

Three properties make a hash useful, and each has a name:

- **Preimage resistance:** given a digest, you can't find an input that produces it.
- **Second-preimage resistance:** given one input, you can't find a second input with the same digest.
- **Collision resistance:** you can't find any two inputs that collide, meaning they share a digest.

Collisions are the cheapest of the three to look for. The reason is the birthday effect: in an n-bit digest, a collision takes about 2^(n/2) attempts to find. So SHA-256 gives about 128 bits of collision resistance, not 256.

**How it works, at the level you need.** The message is padded and cut into 64-byte blocks. A 256-bit internal state is mixed with each block in turn, through 64 rounds of additions, rotations and bitwise functions. The mixing is thorough enough that changing one input bit changes about half the output bits. On a microcontroller with a SHA accelerator, the rounds are done in hardware, and you feed blocks into a register interface or call the vendor driver.

**What it gives you.** A compact fingerprint. If you already hold a digest you trust, you can check that some data matches it.

**What it doesn't give you.** Authenticity. There is no key anywhere in a hash. If the adversary can replace the data and the digest together, the hash proves nothing. You'll find a hash as the first step inside signatures and MACs, but it can't stand in for either of them.`,

    {
      t: 'widget',
      name: 'crypto-lab',
      props: { tab: 'hash' },
      title: 'SHA-256: change one character',
      caption: `Change a single character of the input and count how many output bits change. Then ask yourself this: could an adversary who edits the input also produce the new digest?`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'A design keeps only the first 128 bits of a SHA-256 digest as a fingerprint, and relies on nobody finding two inputs that share one. About how much collision resistance is left?',
          kind: 'concept',
          choices: [
            {
              t: 'About 128 bits, the length that was kept',
              why: `That would be true of preimage resistance, where the attacker must hit one given value. A collision can be any pair of inputs, and the birthday effect makes that far cheaper than the full length.`,
            },
            {
              t: 'About 64 bits',
              ok: true,
              why: `A collision in an n-bit digest takes about 2^(n/2) attempts. With n = 128 that is 2^64, so the truncated fingerprint gives about 64 bits against collisions.`,
            },
            {
              t: 'About 32 bits, half of a half',
              why: `The birthday effect halves the exponent once, for the length you actually keep. Truncating first and then halving does not apply the halving twice.`,
            },
            {
              t: 'Still 256 bits, because SHA-256 ran in full',
              why: `The work inside the hash doesn't matter once the output is cut. An attacker only has to match the bits you compare.`,
            },
          ],
        },
      ],
    },

    `## Symmetric and asymmetric keys

A hash has no key, which is why it can't tell you who produced something. The remaining primitives all use keys, and keys come in two kinds. The difference between them decides most of the design choices that follow.

**Symmetric** algorithms (AES, HMAC) use one secret key that both parties share. They're fast and small. What you pay for that is in the trust model: every party that can *check* can also *create*. Think about what that means for firmware. If a device holds the key that verifies firmware MACs, then a key extracted from one device can produce firmware for all of them.

**Asymmetric** algorithms (RSA and ECDSA, defined in FIPS 186-5) use a key pair. The private key signs, and the public key verifies. A device that holds only the public key can check a signature but can't make one. So an adversary who extracts everything from a device gets nothing that signs firmware.

The price of asymmetric algorithms is size and time. Verifying an RSA-3072 or ECDSA P-256 signature takes much longer than a MAC on a small core. That's acceptable once per boot or once per update. It isn't acceptable per packet.

The usual division of labour follows from all this:

- Asymmetric signatures for things that one party produces and many verify (firmware, certificates).
- Symmetric MACs and AEAD for traffic between parties that already share a key.
- Asymmetric key agreement (ECDH) to establish that shared key in the first place.`,

    {
      t: 'check',
      questions: [
        {
          q: 'Two boards in one product already share a key. They exchange 100 command frames per second over a cable that can be probed, and the commands need not be secret. Which primitive should protect each frame?',
          kind: 'security',
          choices: [
            {
              t: 'An HMAC-SHA-256 tag on each frame',
              ok: true,
              why: `Both ends hold the key, and the requirement is integrity and authenticity. A MAC gives exactly that, and it is cheap enough to compute 100 times a second.`,
            },
            {
              t: 'An ECDSA P-256 signature on each frame',
              why: `Signatures solve the one-signer, many-verifiers problem, and they cost far more time than a MAC on a small core. That cost is acceptable once per boot, not per packet.`,
            },
            {
              t: 'A SHA-256 digest appended to every frame',
              why: `A digest involves no key, so anyone who can drive the cable can compute a correct one for a frame of their own.`,
            },
            {
              t: 'AES-CTR encryption of each frame with the key',
              why: `Encryption alone hides data, which wasn't needed, and leaves the frame malleable: flipped ciphertext bits flip the same plaintext bits without detection.`,
            },
          ],
        },
      ],
    },

    `## MACs: authenticity between two key holders

A **message authentication code**, or MAC, is a tag computed from a message and a secret key. The receiver recomputes the tag with the same key and checks that it matches. HMAC-SHA-256 is the standard way to build a MAC from a hash, and AES-CMAC is the standard way to build one from a block cipher.

**What it gives you.** Integrity and authenticity between the holders of the key.

**What it doesn't give you.** Three things:

- Confidentiality, because the message is in the clear.
- Freshness, because an old message with its old tag verifies again.
- Non-repudiation, because either key holder could have made the tag.

**The conditions.** The key is secret and random. The tag is compared in constant time (we'll write that comparison later in this lesson). The tag isn't truncated below the length the design analysed. And the same key isn't reused for a different purpose.

There's a common wrong way to build a keyed hash: \`hash(key || message)\`. With SHA-256 this allows an attack called *length extension*. Given the digest, an adversary can compute a valid digest for the message with extra bytes appended, without knowing the key. HMAC exists to avoid that. Use HMAC from a library, and don't build your own keyed hash.`,

    {
      t: 'widget',
      name: 'crypto-lab',
      props: { tab: 'hmac' },
      title: 'HMAC: verify, then tamper',
      caption: `Compute a tag, change the message, and verify again. Then change the key by one character and see what happens to the tag.`,
    },

    `## Digital signatures: one signer, many verifiers

A MAC works when both ends can be trusted with the key. Firmware is different, because the verifier is a device that can be bought and taken apart. That's the job for a **digital signature**.

A signature scheme has three operations: generate a key pair, sign with the private key, and verify with the public key. In practice the signer hashes the message and signs the digest.

**What it gives you.** Integrity and authenticity that anyone with the public key can verify, and the verifier gets no ability to forge.

**What it doesn't give you.** Confidentiality, freshness, or any statement that the signed thing is *good*. A signature on a vulnerable firmware version from last year is still valid. That gap is what anti-rollback closes later in this section.

**The conditions:**
- The private key never leaves a controlled signing environment.
- The adversary can't replace the device's copy of the public key (or its digest). A verifier that reads its trusted key from writable flash is verifying against whatever the adversary wrote there.
- ECDSA needs a fresh, unpredictable random value for every signature. If that value repeats or can be predicted, the private key can be computed from the signatures. Use a library that derives the value deterministically or takes it from a proper [[DRBG]]. This matters for devices that sign. Devices that only verify aren't exposed to it.
- The signature covers the whole signed range, including version fields and lengths in the header.

### Choosing between RSA-PSS and ECDSA

These are the two signature schemes you'll meet in boot ROMs. At the sizes below they're rated at about the same strength (roughly 128 bits; see the size table later in this lesson). They differ in everything else.

| | RSA-3072 with PSS padding | ECDSA on curve P-256 |
|---|---|---|
| Public key | 384-byte modulus plus a small exponent | 64 bytes (X and Y coordinates) |
| Signature | 384 bytes | 64 bytes (r and s) |
| Verifying | Cheap: one modular exponentiation with a small public exponent (normally 65537) | Several times dearer: two elliptic-curve scalar multiplications |
| Signing | Expensive: an exponentiation with the full-size private exponent | Cheap |
| Randomness when signing | PSS adds a random salt; a poor salt weakens the proof but does not hand over the key | Needs the per-signature secret described above; a repeated or biased value reveals the private key |

One thing in that table needs explaining: "RSA" on its own doesn't name a signature scheme. The bare RSA operation on a digest is forgeable, so the digest is first expanded by a **padding scheme**. **PSS** (RFC 8017, section 8.1) is the current one. It's randomised and it comes with a security proof. The older PKCS #1 v1.5 padding is deterministic and still widely deployed, and several real forgeries came from verifiers that parsed its padding loosely. Either way, the padding check is part of verification, and it belongs to the library and not to your code.

So how does the table decide a design? Ask what the device has to do.

A device that only **verifies** (a bootloader, say) cares about verification time and code size, and RSA verification is fast. The ESP-IDF Secure Boot V2 guide gives figures for the ESP32-C6 ROM: about 10.2 ms for RSA-3072 against about 83.9 ms for ECDSA P-256. It recommends RSA where boot time matters and ECDSA where a shorter key matters.

A device that must **sign** (for example, a device identity key answering a challenge) usually chooses ECDSA, because RSA private-key operations are slow and the keys are large. Once it does, the per-signature randomness becomes that device's problem.`,

    {
      t: 'widget',
      name: 'crypto-lab',
      props: { tab: 'sign' },
      title: 'ECDSA P-256: sign, verify, tamper',
      caption: `Sign a message and verify it. Then alter one character of the message, or swap in a different public key, and verify again.`,
    },

    `## Authenticated encryption: secrecy and integrity together

So far nothing has hidden the data. That's what encryption is for, but encryption alone gives you confidentiality and nothing else.

Here's why that matters. With a stream-like mode such as AES-CTR, flipping a ciphertext bit flips the same plaintext bit after decryption, and the receiver can't tell. So an adversary who knows the layout of a message can change a field without ever knowing the key.

**Authenticated encryption with associated data** ([[AEAD]]) fixes this by producing ciphertext plus a tag in one operation. The common choices are AES-GCM (NIST SP 800-38D) and ChaCha20-Poly1305.

An AEAD takes four inputs: the key, a nonce, the plaintext, and *associated data*. A **nonce** is a number used once with a given key. Associated data is authenticated but sent in the clear, which suits things like a header, a device ID or a message counter. Decryption either returns the plaintext or fails, and when it fails no plaintext may be used.

### The nonce must never repeat

**The nonce requirement is absolute.** For AES-GCM, if you use the same nonce twice with the same key, an observer can XOR the two ciphertexts to cancel the keystream. The repeat also reveals enough to forge tags for that key.

On a microcontroller this usually happens in one of two ways. Either the nonce is a counter kept in RAM, which restarts at zero after a reset, or it's a random nonce from a generator that was never seeded.

Sound designs avoid it in one of three ways: a counter stored so that it survives reset and never repeats, a fresh session key per boot derived with a random contribution, or a nonce-misuse-resistant mode from a vetted library where one is available.

### Three numbers to design with

These come from SP 800-38D.

- **Nonce length: 96 bits.** Other lengths are permitted, but they get hashed down to a counter block, and then the simple "never repeat the nonce" argument no longer covers them. Use exactly 12 bytes.
- **Random nonces: at most 2^32 encryptions per key.** Two random 96-bit values can collide, and the limit keeps that probability negligible. A counter nonce has no such limit, which is one reason to prefer a counter when you can store it.
- **Tag length: 128 bits**, unless the protocol has been analysed for less. A short GCM tag is weaker than its length suggests, because each successful forgery also reveals information about the authentication key.

### A counter that survives reset without wearing out the flash

You might worry that a counter which must survive reset needs a flash write for every message. It doesn't. Reserve nonces in blocks: store \`counter + 1000\` *before* you use the next thousand values, and after any reset start from the stored value. Some nonces get skipped, which is harmless. None is ever used twice.`,

    {
      t: 'callout',
      kind: 'safe',
      md: `A persisted counter can fail in two ways that a host test won't show. Writing it on every message wears out the flash sector that holds it, so check the write count against the endurance rating in your flash datasheet (the worked example below does the arithmetic). And a power cut in the middle of the write can leave the stored value corrupt or erased; if the device then starts from zero, nonces repeat. Keep two copies with a check value, take the higher valid one at boot, and pull the power during writes on a development unit to prove that recovery works before the scheme ships.`,
    },

    {
      t: 'widget',
      name: 'crypto-lab',
      props: { tab: 'aead' },
      title: 'AES-GCM: tamper and nonce reuse',
      caption: `Encrypt a message, flip a ciphertext byte and try to decrypt it. Then encrypt two messages with the same nonce and see what the demo recovers.`,
    },

    {
      t: 'figure',
      caption: `The guarantees from the start of the lesson against the four primitives. Read down a column to find what gives you a guarantee, and notice that no primitive gives freshness.`,
      svg: figGuarantees,
    },

    {
      t: 'predict',
      q: 'A sensor encrypts each reading with AES-GCM under a fixed device key. The 96-bit nonce is a counter held in a RAM variable that starts at 0 on every boot. The device reboots nightly. What is the consequence?',
      choices: [
        {
          t: 'Nonces repeat after each reboot, so those messages lose both secrecy and tag security',
          ok: true,
          why: `Same key, same nonce, different plaintext: that is exactly the case GCM forbids. The fix is to make the nonce unique across resets, either by persisting the counter or by deriving a new key on each boot.`,
        },
        {
          t: 'Nothing: the tag still protects the messages',
          why: `The tag depends on the same uniqueness condition as the secrecy does. When a nonce repeats, the authentication key material can be recovered, and that allows forgeries.`,
        },
        {
          t: 'Decryption fails on the receiver after a reboot, because it has already seen those nonce values and rejects them',
          why: `GCM decryption uses whatever nonce arrives with the message and keeps no memory of earlier ones, so decryption succeeds. The failure is silent, and that's what makes it dangerous.`,
        },
        {
          t: 'Only the first message after each boot is affected',
          why: `The counter climbs through the same values on every boot, so every value it reached on a previous boot gets reused, not only zero.`,
        },
      ],
      reveal: `State that has to be unique forever can't live only in RAM. You'll meet the same idea again with the anti-rollback counter later: uniqueness and monotonicity are storage problems.`,
    },

    {
      t: 'worked',
      title: 'Sizing a reserved nonce counter for ten years',
      problem: `A sensor sends one AES-GCM message every 10 s under one device key, for a design life of 10 years (take 3,650 days), and it reboots once a night. It uses the block-reservation scheme from this lesson: before using the next thousand nonces, it stores \`counter + 1000\` in flash, and after a reset it starts from the stored value. How many flash writes does the counter need, how many nonces can be skipped, and is either GCM limit a concern?`,
      steps: [
        {
          ask: 'How many messages does the sensor send in its life?',
          md: `A day has 86,400 s, so 86,400 / 10 = **8,640 messages per day**. Over 3,650 days that is 8,640 × 3,650 = **31,536,000 messages**.`,
        },
        {
          ask: 'How many counter writes does normal use cause, and how many do the reboots add?',
          md: `One write per thousand nonces: 31,536,000 / 1,000 = **31,536 writes**. After each reboot the device starts from the stored value, and before it uses that block it must store the next reservation, so each boot costs one more write: 3,650 boots add **3,650 writes**. The total is 31,536 + 3,650 = **35,186 writes** over ten years.`,
        },
        {
          ask: 'How many nonces can the reboots skip, and how much of the nonce space is used?',
          md: `A reboot can throw away at most 999 reserved values: 3,650 × 999 = **3,646,350** skipped at most. Nonces consumed at most: 31,536,000 + 3,646,350 = **35,182,350**, about 3.5 × 10^7. A 96-bit nonce has 2^96 ≈ 7.9 × 10^28 values, so the space is nowhere near exhausted.`,
        },
        {
          ask: 'Does the limit of 2^32 encryptions per key apply here?',
          md: `No. That limit is for **random** nonces, where two values can collide by chance. A counter that only moves upward never collides, which is the reason this lesson prefers a counter when you can store it.`,
        },
        {
          ask: 'What do you check before you build it?',
          md: `Compare about 35,000 writes with the endurance rating of the flash sector in your datasheet. If the margin is thin, spread the counter over several sectors or reserve larger blocks (a block of 10,000 cuts the use writes to about 3,154, at the cost of skipping more nonces per reboot). Then test the power-loss case from the callout above on a development unit.`,
        },
      ],
      takeaway: `About 35,000 writes and at most about 3.5 × 10^7 nonces over ten years: the nonce space is not the constraint, flash wear and power-loss behaviour are. The method carries over to any persisted counter, anti-rollback included: count the writes over the product's life, compare them with the storage's rating, and test what happens when power fails mid-write.`,
    },

    `## Where random numbers have to come from

Several things in this lesson need to be unpredictable: keys, nonces chosen at random, challenge values, and the per-signature values in ECDSA. On an MCU, unpredictability means the hardware [[TRNG]], a true random number generator that takes its bits from physical noise. It usually feeds a [[DRBG]] in the crypto library, which stretches that seed into as many bits as you need.

The boards in this course each have one:

- The MAX78000 and the MSPM0L2228 both list a TRNG among their peripherals.
- TI's datasheet describes the MSPM0L2228's TRNG as producing 32-bit outputs intended as the entropy source for a DRNG (SLASF94A section 8.19).
- ESP32 chips provide a hardware RNG. There are conditions on when its output is true-random, and the ESP-IDF random number documentation describes them.

What about \`rand()\`? It's a small deterministic generator. Seeding it from a timer or an ADC reading doesn't make it unpredictable, because the seed space is small enough to search. It is never acceptable for anything in this lesson.

**How you detect a problem.** Search the code base for \`rand(\`, \`srand(\`, and for nonce or IV variables that are initialised to constants. In review, ask the same question of every key and nonce: "where do these bits come from, and what are they just after reset?". Check the vendor's notes on what must be enabled before the TRNG output is valid.`,

    `## Worked example: comparing secrets without leaking through timing

Earlier, one of the conditions for a MAC was that the tag is compared in constant time. Here's why. When you compare a MAC tag, a PIN or a password hash, you mustn't reveal *where* the first difference is.

\`memcmp\` does reveal it. It returns as soon as it finds a mismatch, so the time it takes tells an observer how many leading bytes were right. With that information a correct value can be found one byte at a time.

The other half of this section demonstrates that against a simulated device. The defence is small enough to show in full, so let's read it.`,

    {
      t: 'code',
      lang: 'c',
      status: 'host-tested',
      caption: `Constant-time equality, with its host test. It was compiled with gcc -Wall -Wextra -std=c11 and run in this repository's environment, and all cases passed.`,
      code: CT_EQUAL,
      explain: [
        {
          lines: '9-12',
          md: `The loop always executes \`n\` times, whatever the data. Inside it, \`diff\` collects the XOR of every byte pair using OR, so it ends up zero only if every pair was equal. There's no \`if\` on data inside the loop, which means the CPU runs the same instruction sequence for every input.`,
        },
        {
          lines: '9',
          md: `\`volatile\` discourages the compiler from recognising the pattern and replacing it with an early-exit \`memcmp\`. Treat it as a mitigation and not as a guarantee: inspect the generated assembly for your compiler and optimisation level.`,
        },
        {
          lines: '13-15',
          md: `These lines convert "is zero" into 1 or 0 without using a comparison. Follow the arithmetic. If \`diff\` is 0, \`diff - 1\` wraps to \`0xFFFFFFFF\` and bit 8 is 1. For any \`diff\` from 1 to 255, \`diff - 1\` is at most 254 and bit 8 is 0.`,
        },
        {
          lines: '39-45',
          md: `This test tries every possible single-byte difference. Security routines deserve exhaustive tests wherever the input space is small enough to allow it.`,
        },
      ],
    },

    {
      t: 'callout',
      kind: 'hw',
      md: `A host test proves the *result* is right. It doesn't prove the *timing* is constant on your target, because that depends on the compiler output and the CPU. You can check it on hardware you own in two steps. First, read the disassembly for the function and confirm there's no branch that depends on \`a[i]\` or \`b[i]\`. Second, toggle a GPIO around the call and measure many runs, with matching and mismatching inputs, on an oscilloscope or logic analyser. The two distributions should be indistinguishable. I'd still prefer the comparison function shipped with your crypto library, because its authors have already checked it for your architecture.`,
    },

    {
      t: 'widget',
      name: 'c-lab',
      title: 'Exercise: remove the early exit',
      props: {
        title: 'Constant-time tag comparison',
        prompt: `\`tag_equal\` returns at the first mismatching byte. The global \`steps\` counts loop iterations so you can see the leak: a wrong first byte takes 1 step, a wrong last byte takes 4.

Rewrite \`tag_equal\` so that it always examines all \`n\` bytes and makes a single decision at the end. Keep the \`steps++\` line inside the loop. The results (1, 0, 0) must stay the same; only the step counts change.

This runs on the Bench-MCU simulator. Step counts stand in for time here; they are not a timing measurement.`,
        starter: CLAB_CT_STARTER,
        solution: CLAB_CT_SOLUTION,
        tests: [
          {
            name: 'same result, same number of steps for every input',
            stdout: 'same  -> 1 in 4 steps\nfirst -> 0 in 4 steps\nlast  -> 0 in 4 steps\n',
          },
        ],
        hints: [
          'The `return 0` inside the loop is the leak. What could you remember instead of returning?',
          'XOR of two equal bytes is 0. OR-ing every XOR result into one variable leaves it 0 only if all bytes matched.',
          'Declare `uint8_t diff = 0;` before the loop, do `diff |= a[i] ^ b[i];` inside it, and return `diff == 0` after it.',
        ],
        explain:
          'All three calls now take 4 steps. An observer who can only see how long the comparison takes learns nothing about which byte was wrong. On a real target, confirm the property in the disassembly as described above.',
      },
    },

    {
      t: 'callout',
      kind: 'mistake',
      title: 'Common mistake: inventing a scheme',
      md: `The invented schemes tend to look alike: XOR with a repeating key, a "custom scrambler", a CRC with a secret polynomial, \`hash(key || data)\`, or a home-made mode of AES. Each one looks reasonable to its author, because the author can't break it. That isn't the test. Cryptographic designs are judged by years of public analysis, and yours has had none. The same goes for implementations: a textbook AES written from the specification will usually leak its key through timing or power. Use standard primitives, in standard constructions, from a maintained library.`,
    },

    {
      t: 'callout',
      kind: 'decision',
      title: 'Design decision: library and hardware accelerator, not your own code',
      md: `Use a vetted library, and let it use the chip's AES, SHA and TRNG peripherals. The eCTF reference designs name wolfSSL as their optional example, and ESP-IDF ships mbedTLS and exposes hardware acceleration behind it.

**Why:** the library has test vectors, constant-time code paths and security maintenance. The accelerator is faster and keeps round keys out of general-purpose code.

**Why not write it yourself:** you'd inherit every side-channel and corner-case bug that the library authors have already fixed.

**Why not use the accelerator registers directly:** you can, for a single well-understood primitive. But then the known-answer tests against published vectors are your responsibility.

Either way, record the library version in your [[SBOM]], so that you can answer "are we affected?" when an advisory appears.`,
    },

    {
      t: 'exercise',
      prompt: `For each requirement, name the primitive you would use and one thing it does **not** give you that the design must handle separately.

1. The bootloader must only run firmware built by the vendor. Devices can be bought and dissected.
2. Two boards that share a factory-installed key exchange commands over a cable that can be probed. Commands are not secret but must not be altered or invented.
3. A Wi-Fi password is stored in a flash record that an adversary might read or modify out of circuit.
4. A firmware download of 900 kB must be checked for corruption after transfer, before the expensive signature check.`,
      hints: [
        `For 1, think about each option in turn: what does an adversary gain by extracting everything from one device?`,
        `For 2, you don't need confidentiality. Which primitive gives integrity and authenticity when both sides share a key?`,
        `For 3, the threat includes both "read" and "modify". One primitive covers both.`,
        `For 4, is an adversary part of this specific check, or is it only a noisy link?`,
      ],
      solution: `1. **Digital signature**, with the public key or its digest in immutable storage on the device. What it doesn't give you is freshness or goodness. An old signed image still verifies, so add a version floor (anti-rollback). A MAC would be the wrong choice here, because its key would be in every device.
2. **MAC** (HMAC-SHA-256 or AES-CMAC) over each command. What it doesn't give you is freshness. Add a counter or a challenge inside the MACed data, so that a recorded command can't be replayed. It doesn't give confidentiality either, but that wasn't required.
3. **AEAD** (for example AES-GCM) with a key held in hardware-protected storage. What it doesn't give you is protection against someone replacing the record with an older valid record. It also relies on a unique nonce for every write, so store the nonce with the record and never reuse it.
4. **A plain hash or CRC** is acceptable for this step, because this step isn't what guards against the adversary. The signature check that follows does that. What it doesn't give you is authenticity, so it must never be the only check.`,
    },

    `## Choosing sizes: what "bits of security" means

You've now seen RSA-3072, P-256, SHA-256 and AES-128 mentioned side by side. How do you compare numbers like those?

A key size or digest size only means something as the amount of work the best known attack needs. That work is quoted as **bits of security**: n bits means about 2^n operations. NIST SP 800-57 Part 1 gives the comparison table that designs are sized from:

| Strength | Symmetric cipher | Hash, against collisions | RSA modulus | Elliptic curve |
|---|---|---|---|---|
| about 112 bits | (none in current use) | SHA-224 | 2048 bits | P-224 |
| about 128 bits | AES-128 | SHA-256 | 3072 bits | P-256 |
| about 192 bits | AES-192 | SHA-384 | 7680 bits | P-384 |
| about 256 bits | AES-256 | SHA-512 | 15360 bits | P-521 |

Read the table one row at a time: everything on a row is rated at about the same strength. Three things follow from it.

1. **Asymmetric key lengths are not security levels.** An RSA-3072 key is not "3072-bit security". RSA is attacked by factoring the modulus, and elliptic curves by solving a discrete logarithm. Both are far cheaper than trying every key, so the keys have to be much longer to reach the same strength. This is why a boot ROM pairs RSA-3072 or P-256 with SHA-256: all three sit on the 128-bit row.
2. **The weakest primitive on a path sets the strength of that path.** AES-256 for storage does nothing for firmware that is verified with an RSA-1024 signature (about 80 bits, and long retired).
3. **A tag is guessed, not searched for offline.** To forge a MAC or AEAD tag without the key, an adversary has to send guesses to the device. Each guess succeeds with probability 2^-t for a t-bit tag, whatever the key size. So you size the tag against how many guesses the device will entertain. A design may truncate a tag when frames are short and the receiver limits attempts, but it must do the arithmetic first. The next exercise is that arithmetic.`,

    {
      t: 'check',
      questions: [
        {
          q: 'A new boot path verifies ECDSA P-384 signatures over SHA-256 digests. Using the table, about how strong is its protection against forged firmware?',
          kind: 'security',
          choices: [
            {
              t: 'About 192 bits, the row that P-384 sits on',
              why: `The curve is on the 192-bit row, but the signature is made over a SHA-256 digest. Two images with the same digest would share a signature, so the hash is part of the same path.`,
            },
            {
              t: 'About 128 bits',
              ok: true,
              why: `SHA-256 sits on the 128-bit row against collisions, and the weakest primitive on a path sets the strength of that path. The larger curve adds nothing beyond it.`,
            },
            {
              t: 'About 384 bits, the size of the curve',
              why: `Asymmetric key lengths are not security levels. Discrete logarithms are far cheaper to attack than trying every key.`,
            },
            {
              t: 'About 256 bits, the length of the digest',
              why: `A 256-bit digest gives about half its length against collisions, because of the birthday effect.`,
            },
          ],
        },
      ],
    },

    {
      t: 'exercise',
      prompt: `A radio command frame is authenticated with HMAC-SHA-256 under a 256-bit key, and the tag is truncated to **16 bits** to save air time. The receiver processes at most 100 frames per second and silently ignores frames whose tag is wrong. An adversary without the key chooses one command and sends it with every possible tag value in turn.

How many **seconds** does it take, in the worst case, until one of those frames has been accepted? Then work out the same figure in years for a 64-bit tag, and say what the 256-bit key contributed in each case.`,
      hints: [
        `What is the adversary guessing here: the key, or the tag? How many different values can a 16-bit tag have?`,
        `Each guess costs one frame, and the receiver handles 100 frames per second. The receiver gives no hint about how close a guess was, so there's no way to narrow the guesses down.`,
        `Worst-case time = number of possible tags / frames per second. On average, the right tag turns up after about half of that.`,
      ],
      answer: { type: 'number', value: 655.36, tol: 1, unit: 's' },
      solution: `Start with the 16-bit tag. It has 2^16 = 65,536 possible values. At 100 frames per second, every one of them has been tried after 65,536 / 100 = **655.36 s**, which is about 11 minutes. On average the right one turns up after about half that.

Now the 64-bit tag: 2^64 / 100 = 1.8 × 10^17 s, about 5.8 × 10^9 years.

What did the 256-bit key contribute? Nothing, to either figure. The key makes *computing* the right tag infeasible, and it doesn't make *guessing* the tag any harder. The numbers that matter here are the tag length and the rate at which the receiver accepts attempts. That's why a short tag needs a lockout or a rate limit to go with it, and why 8 bytes is a common floor for radio frames. (The lab at the end of this half uses an 8-byte tag for this reason.)

Notice also what a successful guess buys: one accepted frame. If the frame carries a counter that the receiver then advances, the same frame doesn't work twice. Freshness and tag length are separate decisions.`,
    },

    {
      t: 'worked',
      title: 'What an attempt limit buys a 32-bit tag',
      problem: `A door controller's command frames carry an HMAC tag truncated to **32 bits**. Design A accepts up to 100 frames per second and ignores wrong tags. Design B allows at most **10 frames with a wrong tag per hour**, then ignores frames until the hour is up. An adversary without the key tries every tag value for one chosen command. Compare the worst-case and average time to an accepted frame, and say what design B costs the legitimate user.`,
      steps: [
        {
          ask: 'How many tag values are there to try?',
          md: `2^32 = **4,294,967,296** values. The key length plays no part, as in the exercise above: the adversary guesses the tag, and the receiver says only "accepted" or nothing.`,
        },
        {
          ask: 'How long does design A take, in the worst case?',
          md: `4,294,967,296 / 100 = **42,949,673 s**. Divide by 86,400 s per day: about **497 days**, roughly 1.4 years. On average the right value turns up after half of that, about 249 days. A patient adversary with a radio near the door can afford that.`,
        },
        {
          ask: 'And design B?',
          md: `4,294,967,296 / 10 = **429,496,730 hours**. Divide by 24 × 365 = 8,760 hours per year: about **49,000 years** in the worst case, and about **24,500 years** on average.`,
        },
        {
          ask: 'What can the limit break for the owner, and how do you keep it safe?',
          md: `Once ten wrong tags have arrived, the real owner's commands are ignored too, until the hour ends. Anyone in range can trigger that, so the limit trades a forgery risk for a denial-of-service risk. That's why it is a window that expires and never a permanent lockout. A permanent lockout would let anyone in range disable the lock for good. Test both cases on a development unit: ten bad frames block the next frame, and a valid frame works again once the window has passed.`,
        },
      ],
      takeaway: `The same 32-bit tag goes from about 1.4 years to about 49,000 years in the worst case, purely through the rate the receiver accepts guesses. Size a tag as a pair, length and attempt limit, and make the limit expire so a burst of bad frames can't lock the owner out permanently.`,
    },

    `## A harder case: reviewing a protocol sketch

Here's a proposed protocol for the lock, for you to review: "The phone sends \`AES-CBC(key, command)\`. The lock decrypts and, if the result parses as a known command, executes it."

Let's apply the map from this lesson, one guarantee at a time.

- **Confidentiality:** yes. The command is encrypted.
- **Integrity and authenticity:** none. Nothing detects modified ciphertext. "Parses as a command" is a weak filter, and an adversary can probe it by sending altered ciphertexts and watching how the lock reacts.
- **Freshness:** none, so a recorded message works again.

How would you repair it? You might reach for a CRC inside the plaintext, but that is not the repair. The repair is to replace the construction with an AEAD and put a fresh challenge or counter inside the authenticated data.`,

    {
      t: 'callout',
      kind: 'security',
      title: 'How you verify cryptographic code in a product',
      md: `There are four things to check.

1. **Known-answer tests.** Run the published test vectors for every primitive on the target (or its accelerator), at start-up or in the factory test.
2. **Negative tests.** For every verify or decrypt call, there's a test that flips one bit of the message, one bit of the tag and one bit of the key, and expects failure each time.
3. **Return values.** Static analysis or review confirms that every verify/decrypt result is checked, and that a failure leads to no use of the output.
4. **Key and nonce provenance.** Keep a written table of every key and nonce, saying where its bits come from and where it is stored.`,
    },
  ],
  quiz: [
    {
      q: 'A bootloader checks a SHA-256 digest stored at the end of each firmware image and refuses images whose digest does not match. Against a person who can modify the image, what does this achieve?',
      kind: 'security',
      choices: [
        {
          t: 'Nothing: they recompute the digest for the modified image',
          ok: true,
          why: `A hash has no key, so anyone can compute one. When it's stored alongside the data it protects, it only detects accidents.`,
        },
        {
          t: 'Full protection, because SHA-256 cannot be reversed',
          why: `Irreversibility stops someone finding an input for a given digest. It doesn't stop them computing a fresh digest for an input of their own choosing.`,
        },
        {
          t: 'Protection as long as the digest is stored in a different flash sector from the code',
          why: `Moving it elsewhere in the same writable medium doesn't help. Whoever can rewrite one sector can rewrite the other.`,
        },
      ],
    },
    {
      q: 'Why is firmware signed with an asymmetric key instead of authenticated with an HMAC key stored in each device?',
      kind: 'concept',
      choices: [
        {
          t: 'A device that can verify an HMAC also holds the key needed to create one',
          ok: true,
          why: `With signatures the device holds only public material, so the ability to verify and the ability to sign are kept apart.`,
        },
        {
          t: 'HMAC-SHA-256 is cryptographically weaker than RSA or ECDSA, so it is not trusted for firmware',
          why: `HMAC-SHA-256 isn't weak. The issue is who holds the key, and the strength of the algorithm doesn't come into it.`,
        },
        {
          t: 'Signatures are faster to verify on microcontrollers',
          why: `It's the other way round: a MAC is far cheaper to check. Signatures are chosen despite their cost, and the reason is the trust model.`,
        },
      ],
    },
    {
      q: 'What does AES-GCM require of its nonce?',
      kind: 'concept',
      choices: [
        {
          t: 'It must never repeat for the same key, but it does not need to be secret',
          ok: true,
          why: `The requirement is uniqueness per key. The nonce is normally sent in the clear alongside the ciphertext.`,
        },
        {
          t: 'It must be secret but may repeat',
          why: `The nonce doesn't have to be secret, and repetition is the one thing that breaks the mode.`,
        },
        {
          t: 'It must be random and unpredictable; a simple counter is not allowed',
          why: `A counter that never repeats satisfies the requirement well. Randomness is one way of getting uniqueness. It isn't the requirement itself.`,
        },
        {
          t: 'It only matters for messages longer than one block',
          why: `The keystream and the authentication both depend on the nonce from the very first byte, whatever the length of the message.`,
        },
      ],
    },
    {
      q: 'This check guards a 32-byte MAC tag. What is wrong with it?',
      code: 'if (memcmp(received_tag, expected_tag, 32) == 0) { accept(); }',
      kind: 'code',
      choices: [
        {
          t: 'memcmp can stop at the first differing byte, so timing shows how many leading bytes matched',
          ok: true,
          why: `For an observer who can time the responses, that turns guessing a 32-byte value into 32 separate one-byte searches. Use a constant-time comparison.`,
        },
        {
          t: 'memcmp stops at the first zero byte, so a tag containing 0x00 is only partly compared and forgeries slip through',
          why: `That limitation belongs to the string functions such as strcmp. memcmp compares exactly the number of bytes you give it.`,
        },
        {
          t: 'The comparison should use == on the two pointers',
          why: `Comparing two pointers tests whether they hold the same address. It says nothing about whether the contents match.`,
        },
      ],
    },
    {
      q: 'A design encrypts a configuration block with AES-CTR and stores it in external flash. An adversary cannot learn the key. What can they still do?',
      kind: 'security',
      choices: [
        {
          t: 'Flip chosen ciphertext bits, which flips the same plaintext bits, undetected',
          ok: true,
          why: `Encryption without authentication is malleable, meaning the ciphertext can be changed in a controlled way. If the adversary knows the layout, they can change a flag or a limit without reading anything.`,
        },
        {
          t: 'Nothing: without the key the block is useless to them',
          why: `This assumes that confidentiality implies integrity. They're separate guarantees, and CTR mode provides only the first.`,
        },
        {
          t: 'Decrypt the block by trying every counter value, since the counter space is far smaller than the key space',
          why: `The counter isn't the secret. The key is. Searching through counter values reveals nothing.`,
        },
      ],
    },
    {
      q: "Where should the bits for a device's long-term key come from?",
      kind: 'arch',
      choices: [
        {
          t: 'A hardware TRNG, directly or through a DRBG seeded from it, or a provisioning system that uses one',
          ok: true,
          why: `A key needs full unpredictability. A physical noise source, correctly enabled and conditioned, is the only place on the chip where you can get it.`,
        },
        {
          t: 'rand() seeded with the timer count at boot',
          why: `At a given point after reset, the timer value varies over only a small range. That makes the set of possible keys small enough to enumerate.`,
        },
        {
          t: 'SHA-256 of the build date and device serial number, which is unique per device and 256 bits long',
          why: `An adversary knows or can guess both inputs. Hashing guessable inputs gives you a guessable key, however long and unique the output looks.`,
        },
      ],
    },
    {
      q: 'A product encrypts stored data with AES-256 and hashes with SHA-256, but its old bootloader verifies firmware with an RSA-1024 signature. How strong is the protection against forged firmware?',
      kind: 'security',
      choices: [
        {
          t: 'Roughly 80 bits: RSA-1024 is the only thing authenticating firmware',
          ok: true,
          why: `Each guarantee is as strong as the weakest primitive it depends on. Firmware authenticity depends on the signature scheme and the hash, and of those the 1024-bit modulus is the weak one.`,
        },
        {
          t: 'About 256 bits, because AES-256 is the strongest key in the product and protects the image at rest',
          why: `The storage cipher takes no part in deciding whether a signature is accepted. A strong primitive somewhere else doesn't lend its strength to a different guarantee.`,
        },
        {
          t: 'About 1024 bits, because that is the length of the signing key',
          why: `Nobody attacks an RSA key by trying every key. Factoring the modulus is far cheaper, so the key length overstates the work needed by a wide margin.`,
        },
      ],
    },
  ],
};

const secureBoot: Lesson = {
  id: 'sec-a-secure-boot',
  title: 'Secure boot and the chain of trust',
  minutes: 55,
  summary: `How a device starts from code that can't be changed and decides, one stage at a time, that the next thing it's about to run is authentic.`,
  skills: ['sec-a-secure-boot'],
  blocks: [
    `## Why a device must verify its own code at start-up

Take a lock that verifies a signature on every over-the-air update. Is its firmware safe from modification?

Not yet. The lock still keeps its code in an SPI flash chip. That chip can be lifted with hot air, rewritten on a programmer and soldered back in ten minutes, and the update check is never involved. On the next power-up the microcontroller runs whatever is in flash.

The update check protects the *channel* the firmware arrives over, and it does nothing for the *storage* the firmware sits in. To cover storage, the device has to check its own code every time it starts, before it runs that code. That check is **secure boot**, and verifying updates doesn't replace it.

There's one more requirement. The check has to begin somewhere the adversary can't rewrite, or they would rewrite the check. That starting point is the [[Root of trust]], and the sequence of checks that follows from it is the [[Chain of trust]].`,

    `## What secure boot is made of

Secure boot is a rule enforced at every reset: **no stage runs until the stage before it has verified its signature against a key the device was provisioned to trust.**

It needs three ingredients.

1. **Immutable first code.** This is mask ROM in the chip, fixed at manufacture. It can't be reflashed, so the adversary can't replace it. It's also the one piece that can never be patched, so it is kept small.
2. **An immutable trust anchor.** The **trust anchor** is the value every check ultimately compares against. It's a public key, or more often a *digest* of a public key, held in [[OTP memory]] (one-time-programmable memory, where a bit can be set once and never changed back). Why a digest? It is 32 bytes where an RSA-3072 key is 384, and OTP bits are scarce.
3. **Signed stages.** Each later stage carries a signature over its contents. If the device stores only the digest, the stage also carries the full public key next to the signature. The verifier hashes that key and compares the result with the anchor before using the key.`,

    `## How the boot check works, step by step

Now let's follow a reset from start to finish.

1. **Reset.** The CPU starts executing ROM.
2. **ROM reads the second-stage bootloader** from flash into RAM, along with its signature block.
3. **ROM checks the key.** It hashes the public key in the signature block and compares the result with the digest in OTP. A mismatch means this image was signed by someone else, so the ROM stops.
4. **ROM checks the signature.** It hashes the bootloader image and verifies the signature over that digest, using the public key it now trusts. On failure, it stops.
5. **ROM jumps to the bootloader.** The bootloader repeats the same pattern for the application: hash the image, verify the signature, check the version against the anti-rollback floor, then jump.
6. **The application** may in turn verify the data it loads (configuration, models, scripts).

What should "stop" mean? It has to be a safe state: no jump to unverified code, and no fallback to an unauthenticated loader. What a real ROM does on failure (halt, reset loop, download mode) is chip-specific, and it belongs in your threat model.`,

    {
      t: 'figure',
      caption: `The generic chain from the steps above. Each arrow is a jump that only happens after the checks written under it pass; the OTP digest is the anchor the checks lead back to.`,
      svg: figBootChain,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'During bring-up, the ROM stops at its key check (step 3) on every bootloader you build, yet each signature verifies on your host. Which cause fits?',
          kind: 'security',
          choices: [
            {
              t: 'The builds are signed with a key whose digest is not the one in OTP',
              ok: true,
              why: `Step 3 compares only the hash of the public key in the signature block with the OTP digest. A valid signature from a different key fails exactly there.`,
            },
            {
              t: 'One byte of each image was corrupted while it was written to the flash',
              why: `The key check hashes only the public key, which corruption elsewhere doesn't touch. A damaged image is caught at the signature step that follows.`,
            },
            {
              t: 'The images carry a version below the anti-rollback floor of the device',
              why: `The version floor is checked by the bootloader when it loads the application, after the signature check. It isn't part of the ROM's key check.`,
            },
            {
              t: 'An RSA-3072 key is 384 bytes, too long to compare with a 32-byte digest',
              why: `The design never compares the key itself with OTP. It hashes the key first, so the sizes always match.`,
            },
          ],
        },
      ],
    },

    {
      t: 'widget',
      name: 'secure-boot-chain',
      props: { platform: 'generic' },
      title: 'Chain of trust: tamper with a stage',
      caption: `Before you click anything, make three predictions. At which stage does boot stop if you (a) change one byte of the app, (b) re-sign the app with your own key, (c) install an older, correctly signed app? Then try each one.`,
    },

    `## Why authentication is not the same as integrity

People use these two words loosely, and the difference between them decides whether a boot check is worth anything.

- **[[Firmware integrity]]** means the image matches a reference value. A CRC or hash stored in flash next to the image gives you integrity against *accidents*. That is useful, for example to detect a half-written image after a power loss.
- **[[Firmware authentication]]** means the image was produced by the holder of a specific private key. Only a signature gives you this (or a MAC with a key the adversary can't obtain).

A bootloader that checks a CRC and prints "image verified" has integrity checking. Many products have shipped with exactly that and called it secure boot.

Some chips offer a further option: a boot-time *hash* check against a digest stored in protected configuration memory. That's stronger than a hash in open flash, because the reference is hard to change. But it pins one exact image, and it gives the vendor no way to authorise a new one without rewriting that configuration.`,

    {
      t: 'predict',
      q: 'A product has a signed application verified by its bootloader. The bootloader itself lives in ordinary flash and nothing verifies it. The adversary can rewrite external flash. Where does the chain fail?',
      choices: [
        {
          t: 'At the bootloader: replace it with one that skips the signature check',
          ok: true,
          why: `The adversary replaces the first stage that is both writable and unverified. Everything that stage would have checked then goes unchecked.`,
        },
        {
          t: 'Nowhere: the app signature still has to be valid',
          why: `The only code that examines the signature is code the adversary has just replaced. A check that never executes protects nothing.`,
        },
        {
          t: 'At the application: with flash access its signature can be forged and then written back',
          why: `No forgery is needed, and none is possible without the private key. The adversary removes the checker instead of defeating the check.`,
        },
      ],
      reveal: `A chain of trust is exactly as strong as the first link that is both writable and unverified. In a design review, walk the chain from reset and ask of each stage: who verified this, with what key, stored where?`,
    },

    {
      t: 'check',
      questions: [
        {
          q: "A chip's boot check compares a hash of the application with a digest held in protected configuration memory. What must the vendor do to ship a new application version?",
          kind: 'arch',
          choices: [
            {
              t: 'Rewrite that stored digest on every unit',
              ok: true,
              why: `The check pins one exact image. A new image hashes to a new value, and only a change to the protected reference lets it boot.`,
            },
            {
              t: 'Nothing, since any vendor build hashes to an accepted value',
              why: `A hash has no notion of who built the image. Every change to the image, the vendor's included, gives a different digest.`,
            },
            {
              t: "Sign the new image with the vendor's private key",
              why: `This check involves no key, so a signature has nothing to be verified against. That is the gap between pinning an image and authenticating one.`,
            },
            {
              t: 'Append the new digest to the end of the new image',
              why: `A reference stored with the image is in writable storage, so anyone who can write the image can write a matching digest beside it.`,
            },
          ],
        },
      ],
    },

    `## What this looks like on real hardware: ESP32 Secure Boot V2

Let's see how one vendor fills in the generic picture. The facts below come from the ESP-IDF v6.1 documentation sources. They differ between chips, so check the guide for the exact part you're using. On Espressif chips the OTP bits are called **eFuses**.

- **Scheme.** The default scheme for Secure Boot V2 is **RSA-PSS with RSA-3072** keys. That's what the original ESP32, the ESP32-S3 and the ESP32-C3 use. Some newer chips use ECDSA or offer it as well. The ESP32-C2 and ESP32-C61 are ECDSA only (ECDSA-256). The ESP32-C6, ESP32-H2 and ESP32-P4 give a choice of RSA-3072 or ECDSA-256, and the ESP32-C5 adds ECDSA-384 to that choice. A device uses one scheme only. The guide's own comparison is that P-256 is about as strong as RSA-3072 with a shorter key, but its verification takes considerably longer.
- **Chain.** The ROM bootloader verifies the second-stage bootloader, and the second-stage bootloader verifies the application. Both use the same image format and verification method.
- **Trust anchor.** A signature block appended to the image carries the public key and the signature. The chip stores the SHA-256 digest of the public key in eFuse.
- **The three checks, in the guide's order.** (1) Hash the public key found in the signature block and compare it with the digest or digests in eFuse. If there's no match, fail. (2) Compute the digest of the image and compare it with the image digest recorded in the signature block. If there's no match, fail. (3) Verify the signature over that digest with the public key (RSA-PSS or ECDSA). Steps 1 and 3 here are the generic steps 3 and 4 you saw above.
- **Chip revisions.** On the original ESP32, V2 is available from chip revision **v3.0** onwards, and the menuconfig option only appears when \`CONFIG_ESP32_REV_MIN\` is set to v3.0 or higher. On the ESP32-C3 it's available from v0.3 (ECO3).
- **Key slots and revocation.** The ESP32 v3.0 stores **one** key digest (eFuse BLK2, with the \`ABS_DONE_1\` eFuse enabling the check), accepts one signature block per image and has no revocation. Chips such as the ESP32-S3 and ESP32-C3 can hold **up to three** digests in key blocks, accept up to three signature blocks, and have one revoke eFuse per digest. The guide says you must revoke unused digest slots before the device leaves the factory. Otherwise someone who can write eFuses could add a key of their own.
- **Order matters.** Once Secure Boot is enabled, read-protecting further eFuse blocks is blocked by default. The point of that is to stop anyone read-protecting the public-key digest and breaking the check. The consequence for you is that keys which must be read-protected, such as the flash-encryption key, have to be burned before Secure Boot is enabled or together with it.
- **Secure Boot V1** is the older AES-based scheme, for the original ESP32 before chip revision v3.0. It uses a 256-bit AES secure-bootloader key in eFuse BLOCK2, the \`ABS_DONE_0\` eFuse to enable it permanently, and app images signed with an ECDSA key pair. For v3.0 and later, V2 is preferred.

One layout detail catches people out. On the original ESP32 the second-stage bootloader sits at flash offset \`0x1000\`. On the ESP32-S3, C3 and C6 it's at \`0x0\`. The partition table defaults to \`0x8000\`. Enabling signature verification makes the bootloader larger, and it must still fit in the space before the partition table.`,

    {
      t: 'check',
      questions: [
        {
          q: 'An ESP32-S3 product signs with one key, whose digest goes into the first of its three digest slots. What must happen to the other two slots before units leave the factory?',
          kind: 'security',
          choices: [
            {
              t: 'Revoke them',
              ok: true,
              why: `The guide requires unused digest slots to be revoked before shipping. A revoked slot can never be made to hold a trusted key.`,
            },
            {
              t: 'Leave them empty for keys you may add later',
              why: `An empty slot can be filled by anyone who can write eFuses, and then their key is trusted. Spare keys are provisioned at the factory, not added in the field.`,
            },
            {
              t: 'Read-protect them so they cannot be dumped',
              why: `Digests are public material, and read-protecting a digest block would break the check that reads it. It also leaves the slot open for a new key.`,
            },
          ],
        },
        {
          q: 'The same product needs a read-protected flash-encryption key in eFuse. When do you burn it?',
          kind: 'security',
          choices: [
            {
              t: 'After secure boot is on and a signed image boots',
              why: `Once Secure Boot is enabled, read-protecting further eFuse blocks is blocked by default, so a key burned afterwards can't be protected that way.`,
            },
            {
              t: 'Before enabling secure boot, or with it',
              ok: true,
              why: `The guide gives this order because enabling Secure Boot blocks further read-protection by default, to keep the public-key digest readable.`,
            },
            {
              t: 'At first boot in the field, from the application',
              why: `By then Secure Boot is already on, so the same ordering problem applies, and an irreversible step has left the scripted, checked factory flow.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'safe',
      md: `Every eFuse write in this section is one-way. A wrong key digest means the unit never boots your images again. A slot left unrevoked can be filled later by someone else. Enabling Secure Boot before a key that must be read-protected is burned means that key can no longer be read-protected by default. And a bootloader that grows past \`0x8000\` with verification enabled won't fit at all.

The safe order is: read the current state first with \`espefuse summary\` (it only reads); confirm the chip revision supports the scheme you plan (V2 on the original ESP32 needs v3.0 or later); check the signed bootloader's size against the space before the partition table; rehearse the whole flow under QEMU or with virtual eFuses; then repeat it on development boards you are prepared to lose, with a throwaway key. Only a script that has passed all of that touches a production unit.`,
    },

    {
      t: 'widget',
      name: 'secure-boot-chain',
      props: { platform: 'esp32' },
      title: 'ESP32 chain: ROM, second-stage bootloader, app',
    },

    {
      t: 'widget',
      name: 'boot-sequence',
      props: { platform: 'esp32' },
      title: 'ESP32 boot sequence',
      caption: `Step from reset through to the application. At each stage, note what gets verified and which code does the verifying.`,
    },

    {
      t: 'code',
      lang: 'c',
      status: 'idf-checked',
      caption: `This function reports the security state at start-up (ESP-IDF v6.1). Every call was checked against the v6.1 headers (esp_secure_boot.h and esp_flash_encrypt.h in the bootloader_support component, which your component must list in its REQUIRES). The block was not compiled as a whole or run on a board.`,
      code: String.raw`#include "esp_log.h"
#include "esp_secure_boot.h"
#include "esp_flash_encrypt.h"

static const char *TAG = "sec-state";

void log_security_state(void)
{
    /* True when the secure-boot eFuse for this chip has been burned. */
    bool sb = esp_secure_boot_enabled();

    /* True when the flash-encryption counter eFuse says "encrypted". */
    bool fe = esp_flash_encryption_enabled();

    ESP_LOGI(TAG, "secure boot: %s, flash encryption: %s",
             sb ? "ON" : "off", fe ? "ON" : "off");

    if (!sb || !fe) {
        ESP_LOGW(TAG, "this unit is NOT in its production security state");
    }
}`,
      explain: [
        {
          lines: '10',
          md: `This reads the secure-boot enable eFuse of the chip the code is running on. Why read the eFuse and not trust the build? A build can have secure boot selected in menuconfig while the unit it's flashed to has never had the eFuse burned. The eFuse is the truth. There's one catch on the original ESP32: the header picks the V1 or V2 eFuse according to which scheme the *build* selected, and returns false if the build selected neither. So run this check from the production configuration.`,
        },
        {
          lines: '13',
          md: `This reads the flash-encryption counter eFuse (\`FLASH_CRYPT_CNT\` on the original ESP32, \`SPI_BOOT_CRYPT_CNT\` on newer chips; lesson 5). If you want a stricter production check, the same headers provide \`esp_secure_boot_cfg_verify_release_mode()\` and \`esp_flash_encryption_cfg_verify_release_mode()\`. Those compare the whole set of security eFuses with the release configuration and return false if any is missing.`,
        },
        {
          lines: '18-20',
          md: `A factory end-of-line test can look for this line on the console and fail the unit if it appears. That turns "we enabled it" into something you measure on every unit.`,
        },
      ],
    },

    `## What it stops, and how designs that get it wrong fail

Secure boot is meant to stop **persistent modification of code**. That covers someone rewriting flash out of circuit, a compromised update writing an unsigned image, and malware making itself permanent.

When a design gets secure boot wrong, it tends to be in one of a small number of repeatable ways. As you read the table, check each row against the chain you'd draw for your own product.

| Failure in the design | Why the mechanism no longer holds |
|---|---|
| Secure boot available in the SDK but never enabled on shipped units | Nothing is checked. The most common failure of all. |
| Trust anchor in writable flash | The adversary rewrites the anchor to their own key, then signs their own image. |
| First stage in flash is not verified by ROM | The checker itself can be replaced. |
| Integrity check (CRC, bare hash) mistaken for authentication | The adversary recomputes it. |
| Signature covers the code but not the header (length, version, load address) | Fields the loader acts on can be changed without invalidating the signature. |
| Development or test signing key accepted by production units | Test keys are widely copied and poorly guarded. |
| Fallback path on verification failure | "If verification fails, boot the recovery image" is only safe if the recovery image is verified too. |
| Debug port or ROM download mode left open | Code and keys can be read or changed without going through the boot check at all. Secure boot assumes these are closed. |
| A security outcome that rests on one conditional branch | A fault at the right moment can skip it. This is covered with fault injection in the other half; the design response is redundancy in the check. |

Secure boot also has limits, and you should state them plainly. It doesn't stop a bug in correctly signed firmware from being exploited at run time. It doesn't hide the firmware from someone reading flash either. Those are the jobs of memory protection and flash encryption.`,

    {
      t: 'worked',
      title: 'Walking a chain from reset in a design review',
      problem: `A product's boot design reads:

- Mask ROM verifies the second-stage bootloader against a public-key digest in OTP.
- The bootloader, in internal flash, verifies the application with a public key it reads from a "keys" partition in the same flash.
- The application loads a configuration file and checks its CRC-32 before using it.

The adversary can rewrite flash. Find the first link that is both writable and unverified, propose a fix, and write the test that proves it.`,
      steps: [
        {
          ask: 'Who verifies the bootloader, with what key, stored where?',
          md: `The ROM, which is immutable, against a digest in OTP, which is also immutable. Both the verifier and the anchor are out of the adversary's reach, so this link holds.`,
        },
        {
          ask: 'Who verifies the application, and where does that key come from?',
          md: `The bootloader verifies it, and the bootloader itself was verified, so the checking code is sound. The key is the problem: it comes from a writable partition that no signature covers. That is the "trust anchor in writable flash" row of the failure table. The adversary writes their own public key into the "keys" partition and signs their own application with the matching private key, and the bootloader accepts it.`,
        },
        {
          ask: 'How do you repair that link?',
          md: `Tie the application's key to something immutable. One way is the ESP32 Secure Boot V2 shape, where both stages use the same method: hash the key in the application's signature block and compare it with the digest or digests in OTP. Another is to build the public key into the bootloader image itself, where the ROM's signature check already covers it. Either way the "keys" partition stops being trusted.`,
        },
        {
          ask: 'What about the configuration file with its CRC?',
          md: `A CRC catches corruption and nothing else. If any field in the file affects security (which features are on, which server to trust), the file needs a signature or a MAC with a key the adversary can't obtain. If nothing in it matters to security, write that down as the reason the CRC is enough.`,
        },
        {
          ask: 'Which tests prove the repair, and where do you run them?',
          md: `On a development unit you own: (1) write a different public key into the old "keys" location together with an application signed by its private key, and expect the bootloader to refuse it; (2) flash a correctly signed application and expect it to boot. The second test matters as much as the first: a repair that refuses good images too would stop every unit at the next update.`,
        },
      ],
      takeaway: `The first broken link is the bootloader's key source, not its code. The method carries over to any chain: from reset, ask of each stage who verified it, with what key, stored where, and stop at the first answer that includes "writable". Then test both the refusal and the normal boot.`,
    },

    {
      t: 'callout',
      kind: 'security',
      title: 'Published example: fault injection against boot verification',
      md: `Espressif's own vulnerability list records CVE-2023-35818, advisory AR2023-005, "Security Advisory Concerning Bypassing Secure Boot and Flash Encryption Using EMFI". It applies to ESP32 chip revision v3.0/v3.1, and the advisory offers no immediate mitigation for it.

Revision v3 did add ROM checks against two earlier fault-injection attacks on the original ESP32 (CVE-2019-15894 on the Secure Boot digest check and CVE-2019-17391 on eFuse read protection). That closed those two attacks. It did not close fault injection as a class, and this advisory is about v3 itself.

The design lesson is general. A ROM-based chain raises the cost of an attack from "a flash programmer" to "a fault-injection bench and a device to practise on". It does not make physical attacks impossible. Your threat model should say which side of that line your adversary is on. Read the advisory itself for the details and the vendor's recommendations.`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      title: 'Common mistake: enabling secure boot for the first time on the production line',
      md: `Secure boot involves irreversible steps: a key digest burned into OTP, and on most chips further bits that lock the configuration. If the digest is wrong, the unit will never boot your images again. So rehearse the complete flow first, on development boards you're prepared to lose, with a throwaway key, using the vendor's development or reflashable mode where one exists. Script it. Only then generate the production key, in its controlled environment, and run the same script.`,
    },

    {
      t: 'callout',
      kind: 'decision',
      title: 'Design decision: digest in OTP, key in the image',
      md: `**Chosen:** store a hash of the public key in OTP, and ship the key itself in each image's signature block.

**Alternative 1, full public key in OTP:** this needs hundreds of bytes of OTP for RSA, and few chips have that much.

**Alternative 2, public key in ordinary flash:** it costs nothing and protects nothing, because the anchor is writable.

**Alternative 3, symmetric key in OTP with a MAC over the bootloader** (the shape of ESP32 Secure Boot V1): this is workable. But the device now holds a secret, and an adversary who extracts it can authorise bootloaders for that device. It also has to be read-protected.

The digest approach keeps only public material on the device. Where the chip allows several key digests, provision more than one so that you can revoke a key later.`,
    },

    `## How you detect that secure boot is missing or misconfigured

Suppose you're reviewing your own product, or one you've been asked to assess. Here's where to look.

- **Read the lifecycle state.** Every vendor provides a way to read the relevant OTP or configuration bits. On Espressif chips it's \`idf.py efuse-summary\` or \`espefuse summary\`, which only read. On MSPM0 it's the NONMAIN boot configuration. The security state is whatever those bits say, and not what the build configuration says. On an original ESP32 you're looking for \`ABS_DONE_1\` set and a write-protected digest in BLK2.
- **Read the boot log.** A second-stage bootloader normally reports whether it verified the application. If there's no verification message at all, that is a finding to follow up.
- **Inspect the image.** Is there a signature block? Does the build system have a signing step, and which key does it use? A build that signs with a key stored in the repository is a development configuration.
- **Trace the anchor.** Find where the verifying code gets its public key or digest. If the address is in ordinary flash, the anchor is writable.`,

    `## How to implement secure boot properly

The failure table told you what to avoid. Here's the same ground as a list of things to do, in the order you'd do them.

1. Decide the chain on paper: every stage, who verifies it, with which key, and where the anchor is stored.
2. Generate the production signing key inside the environment that will hold it (see the next lesson). It never touches a developer laptop or the repository.
3. Sign in the release pipeline, not on the factory line. The factory receives signed images and public material only.
4. Make the signed range cover the header: image length, load address, version, hardware revision.
5. Verify before use. Don't act on any field from an image until the signature over it has been checked. The one exception is the minimum you need to find the signature, and you bounds-check that first.
6. On failure, don't run the stage and don't fall back to anything unverified.
7. Close the doors that secure boot assumes are closed: the debug port and the ROM download mode (lesson 7).
8. Provision in the factory with a script that reads back and compares before each irreversible step, and logs the result per serial number.`,

    {
      t: 'worked',
      title: 'Staging the first secure-boot enable on an ESP32-S3 product',
      problem: `Your product uses an ESP32-S3 with Secure Boot V2 (RSA-3072) and flash encryption. You plan to provision two release-key digests, so that a key can be retired later (next lesson), and you have five development boards you are prepared to lose. Your signed second-stage bootloader is 0x6A00 bytes; that figure is illustrative, so read the size from your own build. Plan the work so that nothing irreversible happens to any unit until each step has worked somewhere reversible.`,
      steps: [
        {
          ask: 'What can you check with no device at all?',
          md: `Two things. First, the signing half: generate throwaway keys and sign, verify, tamper and try the wrong key on the host, as in the \`espsecure\` commands later in this lesson. Second, the size: on the ESP32-S3 the bootloader starts at \`0x0\` and the partition table defaults to \`0x8000\`, so the space is 0x8000 = **32,768 bytes**. The bootloader is 0x6A00 = **27,136 bytes**, leaving **5,632 bytes** spare. (The same binary on an original ESP32, starting at \`0x1000\`, would have 0x7000 = 28,672 bytes and only 1,536 spare.)`,
        },
        {
          ask: 'Where do you rehearse the device side before spending a chip?',
          md: `Under QEMU, or with the virtual-eFuse option (\`CONFIG_EFUSE_VIRTUAL\`), which keeps "burned" values in RAM or flash. This is where you learn the sequence and find mistakes in your script for free. Make sure the virtual-eFuse option is off in every build that leaves the bench, because a unit with virtual eFuses is not protected.`,
        },
        {
          ask: 'In what order do the one-way eFuse writes go on a development board?',
          md: `1. The flash-encryption key, which must be read-protected, before Secure Boot is enabled or together with it.
2. The two release-key digests, into two slots.
3. The revoke bit for the third, unused slot.
4. The Secure Boot enable.

After each write, the script reads the eFuse summary back and compares it with the expected values before it moves on. A mismatch stops the script on that unit.`,
        },
        {
          ask: 'What do you test on the rehearsal boards before going further?',
          md: `The verification test list from this lesson's exercise: the signed images boot; a bit flip in the bootloader or the app is refused; an image signed with another key is refused; the eFuse summary matches the expected state. With two digests provisioned, also rehearse retiring one key on a spare board, as described in the next lesson. Run every test on all five boards, so a one-off success doesn't hide a flaky step.`,
        },
        {
          ask: 'How do you move to production?',
          md: `Generate the production key inside the signing environment, never on a laptop. Run the same script with only the key material changed. Provision a small first batch, read back and record each unit's state against its serial number, and quarantine any unit that fails a check. Only then run the full line.`,
        },
      ],
      takeaway: `Everything that can be checked reversibly (signatures on the host, the bootloader's size, the sequence under QEMU or virtual eFuses) is checked before any eFuse is burned, and the irreversible writes run from a script that has already passed on boards you could afford to lose. That staging, reversible first and one-way last with a read-back before each one-way step, applies to every chip's secure boot.`,
    },

    {
      t: 'callout',
      kind: 'safe',
      md: `Step 7 above closes the debug port and the ROM download mode. After that, a correctly signed update is the only way to change the code on a unit, so prove that path before you close anything. On a rehearsal unit, confirm that a signed update installs and boots, and that a deliberately failed verification leaves the unit in a state where a good signed image can still be delivered. Keep a known-good signed image of every released version. Close the doors last, after every other step has passed, so that a mistake earlier in the flow still leaves you a way back in.`,
    },

    `## A verification you can run today, with no board

The signing and verifying half of secure boot is ordinary host tooling. That means you can watch a signature fail without burning anything. Open an ESP-IDF v6.1 shell (so that \`espsecure\` is on the path), go to an empty directory, and run the commands below.`,

    {
      t: 'code',
      lang: 'bash',
      status: 'reviewed',
      caption: `Sign, verify, tamper, then verify again, using espsecure, the host tool that idf.py calls for its secure-* commands. The subcommands and options were checked against the ESP-IDF v6.1 Secure Boot V2 guide and tools/idf_py_actions/serial_ext.py. The commands were not run in this repository's environment. The key is a throwaway: never reuse it for a product.`,
      code: String.raw`# 1. A throwaway RSA-3072 signing key (Secure Boot V2 format)
espsecure generate-signing-key --version 2 --scheme rsa3072 test_key.pem

# 2. Something to sign: any file will do for the experiment
head -c 8192 /dev/urandom > image.bin

# 3. Sign it. The tool pads the data and appends a signature block.
espsecure sign-data --version 2 --keyfile test_key.pem --output image_signed.bin image.bin

# 4. Verify, and look at what the signature block contains
espsecure verify-signature --version 2 --keyfile test_key.pem image_signed.bin
espsecure signature-info-v2 image_signed.bin

# 5. Tamper: overwrite one byte in the middle of the signed data, verify again
cp image_signed.bin tampered.bin
printf 'ÿ' | dd of=tampered.bin bs=1 seek=100 conv=notrunc
espsecure verify-signature --version 2 --keyfile test_key.pem tampered.bin

# 6. Wrong key: a second key must not verify the first key's signature
espsecure generate-signing-key --version 2 --scheme rsa3072 other_key.pem
espsecure verify-signature --version 2 --keyfile other_key.pem image_signed.bin`,
      explain: [
        {
          lines: '8',
          md: `Compare the sizes of \`image.bin\` and \`image_signed.bin\`. The guide gives the signed format as the data padded to a 4 KB boundary, followed by a 4 KB signature block. So you should see 8192 bytes become 12288.`,
        },
        {
          lines: '12',
          md: `The second command prints the public-key digest for the block. That 32-byte value is what would be burned into eFuse. The device never stores the key itself, and it never sees the private half at all.`,
        },
        {
          lines: '15-17',
          md: `You should see step 4 report a valid signature and this step report a failure. What if the tampered file still verifies? There's a 1-in-256 chance the byte was already 0xFF, so pick another offset and try again. If a one-byte change really does still verify, you aren't verifying what you think you are.`,
        },
        {
          lines: '20-21',
          md: `This is step 1 of the ROM's check, seen from the host: a different key gives a different digest. On a device the comparison is against eFuse, so the image would be refused before its signature was even examined.`,
        },
      ],
    },

    {
      t: 'figure',
      caption: `Top: the signed file from step 3, 8192 bytes of data followed by the 4 KB signature block (8192 is already on a 4 KB boundary, so there is no padding). Bottom: the start of flash on the ESP32-S3, C3 and C6, where the signed bootloader must fit below the partition table. The bottom row is not to scale.`,
      svg: figSignedImage,
    },

    {
      t: 'callout',
      kind: 'hw',
      md: `You can also rehearse the device side without spending a chip. The ESP-IDF security guide points to running the security features under QEMU. The eFuse component also has a virtual-eFuse option (\`CONFIG_EFUSE_VIRTUAL\`) that keeps "burned" values in RAM or flash instead of the real fuses. Both are for learning the flow. A unit with virtual eFuses is not protected, so that option must never reach a production build.`,
    },

    {
      t: 'exercise',
      prompt: `Write the **verification test list** for secure boot on a product with ROM, a second-stage bootloader and an application. Give at least six tests. For each, state what you change and what you expect to observe. All tests run on development units you own.`,
      hints: [
        `Write one test for each link in the chain, and one for each row of the failure table that applies.`,
        `Don't forget the positive case: an untouched, correctly signed image must boot.`,
        `Think about what is signed besides the code. The header fields are part of it.`,
        `Include a test that checks the state of the unit, as opposed to its behaviour.`,
      ],
      solution: `Here is a test list that covers the chain:

1. **Positive.** Correctly signed bootloader and app: the unit boots, and the log reports verification of each stage.
2. **App bit flip.** Change one byte in the middle of the app in flash: the bootloader refuses, reports a signature failure, and does not jump.
3. **App re-signed with a different key.** Valid signature, wrong key: refused at the key-digest or signature step.
4. **Bootloader bit flip.** Change one byte of the second-stage bootloader: the ROM refuses, and the unit does not reach bootloader log output.
5. **Header tamper.** Change the length or version field without re-signing: refused, which proves the header is inside the signed range.
6. **Unsigned image.** Flash an image with no signature block: refused.
7. **Development key.** Image signed with the development key on a production-provisioned unit: refused.
8. **State readback.** Read the OTP/configuration summary and compare it against the expected production values, per unit, in the factory test.
9. **Truncated image.** Cut the image short: refused without a crash (the length check runs before the hash).
10. **Recovery path.** Force a verification failure and confirm that the device does not enter any mode that accepts unauthenticated code.

Each of these is a regression test. Run them again whenever the bootloader, the signing pipeline or the partition layout changes.`,
    },

    `## A harder case: other chips, same questions

Now take the questions you've been answering to a different part.

For the MSPM0L2228, TI's SDK documents a *Customer Secure Code* stage based on MCUboot, for the MSPM0L122x/L222x family. According to the SDK guide, it verifies images with ECDSA P-256 and SHA-256, sets up write, read and IP-protect firewalls, the keystore and a bank-swap policy, and includes rollback protection.

TI also states that it "does not guarantee a full secure boot implementation on a device". Take that as a reminder: an SDK component is a starting point, and the chain is yours to complete and test.

There's a second mechanism on this chip. The device's NONMAIN boot configuration offers a secure-boot application check that can be set to CRC, hash or disabled. The TRM describes the boot configuration routine's own check as a 32-bit CRC of application flash (SLAU847F, section 1.4.2). You already know what that's worth. A CRC has no key, so anyone who can write the application can recompute it. It catches corruption, and it doesn't catch a deliberate replacement.

So ask the same questions of this chip: what is immutable, where is the anchor, who verifies each stage, what does a CRC-mode app check actually prove, and what is the test for each link?

For the MAX78000, this course's fact sheet does not cover its ROM bootloader or secure boot variants. Read the security chapter of the device's user guide and answer the same list.`,

    { t: 'widget', name: 'boot-sequence', props: { platform: 'mspm0l2228' }, title: 'MSPM0L2228 boot sequence' },
  ],
  quiz: [
    {
      q: 'Why must the root of trust be immutable?',
      kind: 'concept',
      choices: [
        {
          t: 'Nothing runs before it, so a change to it could never be detected',
          ok: true,
          why: `You trust every other stage because something earlier checked it. The first stage has nothing before it, so the only way it can be trustworthy is by being unchangeable.`,
        },
        {
          t: 'ROM executes faster than flash',
          why: `Execution speed has nothing to do with it. The property that matters is whether the adversary can rewrite the code.`,
        },
        {
          t: 'It contains the private signing key, which must never be overwritten or read',
          why: `A private signing key should never be on the device at all. The device holds public material only.`,
        },
      ],
    },
    {
      q: "A device stores the SHA-256 digest of the vendor's public key in OTP, and each image carries the public key plus a signature. An adversary replaces the public key in the image with their own and re-signs the image. What happens?",
      kind: 'security',
      choices: [
        {
          t: 'The substituted key does not hash to the OTP digest, so verification stops',
          ok: true,
          why: `The digest binds the device to one specific public key. A different key hashes to a different value, and the comparison fails.`,
        },
        {
          t: 'The image is accepted, because its signature is valid for the key it carries',
          why: `That would only be true if the device trusted whatever key arrived with the image. The OTP digest exists to prevent exactly that.`,
        },
        {
          t: 'The image is accepted but flagged in the log',
          why: `A chain of trust has no "accept with a warning" outcome. A key that doesn't match the anchor isn't trusted for anything.`,
        },
      ],
    },
    {
      q: 'According to the ESP-IDF documentation, which statement about Secure Boot V2 on the original ESP32 is correct?',
      kind: 'arch',
      choices: [
        {
          t: 'It uses RSA-PSS with RSA-3072 keys and is available from chip revision v3.0 onwards',
          ok: true,
          why: `The ESP-IDF Secure Boot V2 guide states both facts. Earlier revisions of the original ESP32 use the AES-based V1 scheme.`,
        },
        {
          t: 'It uses ECDSA P-256 keys and works on every revision of the ESP32',
          why: `The guide restricts V2 on the original ESP32 to later chip revisions, and the scheme it gives for that chip isn't an elliptic-curve one.`,
        },
        {
          t: 'It stores the RSA private key in eFuse',
          why: `A private signing key is never placed on the device. What the eFuse holds is a digest of the public key.`,
        },
        {
          t: 'The ROM verifies the application directly, with no bootloader check',
          why: `There are two links here. The ROM verifies the second-stage bootloader, and the bootloader is the stage that verifies the application.`,
        },
      ],
    },
    {
      q: 'A bootloader computes a CRC-32 over the application and compares it with a value in the image header before jumping. What should the design document call this?',
      kind: 'concept',
      choices: [
        {
          t: 'An integrity check against accidental corruption',
          ok: true,
          why: `Anyone can compute a CRC. It's useful after a power failure during programming, and it tells you nothing about who made the image.`,
        },
        {
          t: 'Secure boot',
          why: `Secure boot requires that only a key holder can produce an image the device accepts. A CRC involves no key.`,
        },
        {
          t: 'A weak digital signature: authentication with only a 32-bit key',
          why: `A CRC is a fixed, public function of the data. There's no key in it of any size.`,
        },
      ],
    },
    {
      q: 'Secure boot is enabled and tested. Which of these does it still NOT protect against?',
      kind: 'security',
      choices: [
        {
          t: 'A run-time exploit of a memory bug in the correctly signed application',
          ok: true,
          why: `Secure boot checks what is loaded, once, before it runs. What the code then does with hostile input is outside its scope.`,
        },
        {
          t: 'An unsigned application written to the flash chip with an external programmer',
          why: `This is the central case that secure boot handles: the image fails verification at the next reset.`,
        },
        {
          t: 'A modified second-stage bootloader',
          why: `The ROM verifies the second-stage bootloader, so it refuses a modified one.`,
        },
      ],
    },
    {
      q: 'What is the safest order of work when bringing up secure boot on a new product?',
      kind: 'concept',
      choices: [
        {
          t: 'Rehearse with a throwaway key on development boards, script it, then run the script with the production key',
          ok: true,
          why: `Irreversible steps should be performed by a script that has already succeeded many times, with read-back checks before each burn.`,
        },
        {
          t: 'Burn the production key digest on the first prototypes so that all testing uses the real key',
          why: `This exposes the production key to the development environment. It also risks permanently mis-provisioned prototypes before anyone understands the flow.`,
        },
        {
          t: 'Enable it by hand on the first production batch and write the script afterwards',
          why: `Manual one-way operations on shippable units are how batches get scrapped. The script has to exist and be proven first.`,
        },
      ],
    },
  ],
};

const keyManagement: Lesson = {
  id: 'sec-a-key-management',
  title: 'Key management and secure key storage',
  minutes: 50,
  summary: `Which keys exist in a product, where each one lives, how devices get them, and what you do when one leaks.`,
  skills: ['sec-a-keys'],
  blocks: [
    `## Why key handling decides the outcome

Take a fleet of 40,000 gateways that authenticate to the cloud with one key. Every gateway has the same key, compiled into the firmware as a byte array, and the firmware image can be downloaded from the support site.

Nobody has to attack the cipher here. The key is in a file anyone can fetch. Once it's known, it's known for every device, and there's no way to replace it short of touching each unit.

That's the general point of this lesson. The cryptography in the previous lessons is only as good as the answers to four questions about every key: **Who has it? Where is it stored? How did it get there? What happens when it leaks?** **Key management** is the engineering of those answers. NIST SP 800-57 is the standard reference, and this lesson applies its ideas to small devices.`,

    `## Start with a key inventory

Before you choose where any key lives, list every key you have. For a typical connected product, the list looks like this:

| Key | Type | Who holds the secret part | On the device | If it leaks |
|---|---|---|---|---|
| Firmware signing key | Asymmetric | Release signing system only | Public key or its digest | Adversary can sign firmware for the whole fleet |
| Device identity key | Asymmetric, per device | The device only | Private key | That one device can be impersonated |
| Storage key (flash encryption, record encryption) | Symmetric, per device | The device only | The key, in hardware-protected storage | That one device's stored data can be read |
| Session keys | Symmetric, short-lived | Device and peer | In RAM only | One session |
| Provisioning or factory key | Either | Factory system | Ideally nothing after provisioning | Depends entirely on what it can still do in the field |

Two of those columns drive the design. "Who holds the secret part" should be as few places as possible. "If it leaks" should be as small as possible for the keys that are easiest to reach.`,

    `## Hierarchy: protect a few keys well, replace the rest cheaply

Look at the "If it leaks" column again. The damage runs from "the whole fleet" down to "one session". You can't make every key equally safe, so the question is how to arrange them so that the dangerous ones are rarely touched.

That arrangement is a [[Key hierarchy]]: keys are layered so that the most valuable ones are used least.

- A **root key** is kept offline and used rarely, only to authorise the next level.
- **Intermediate or release keys** sign day-to-day artefacts. If one leaks, the root authorises a replacement, and devices are told to stop accepting the old one.
- **Device keys** live in devices, and each device has its own.
- **Session keys** are derived per connection and thrown away.

Here's what you get for the effort. The keys most exposed to compromise (the ones in devices and in CI systems) are the ones whose loss is smallest and whose replacement is cheapest.`,

    {
      t: 'ascii',
      caption: `A small hierarchy. Read it from the top down: each arrow means "authorises" or "is derived into".`,
      text: `  ROOT signing key  (offline, in an HSM, used a few times a year)
        |
        | signs
        v
  RELEASE signing key(s) (in the build system's HSM; revocable)
        |
        | signs                      device holds: digest(s) of public key(s) in OTP
        v
  firmware images  ------------------------------------------------>  DEVICE
                                                                       |
  MASTER derivation secret (back end HSM)                              |
        |  KDF(master, device_id)                                      |
        v                                                              v
  per-device key  ---- installed at provisioning ---->  protected storage on device
                                                              |
                                                              | KDF(device_key, "purpose", nonce)
                                                              v
                                                        session / purpose keys (RAM)`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'A release signing key held in the build system leaks. The root key is offline, and devices hold digests for two release keys, each slot with a revoke bit. What restores trust in firmware?',
          kind: 'security',
          choices: [
            {
              t: "Revoke the leaked key's slot and move devices to the second release key",
              ok: true,
              why: `The hierarchy was built for this: the leaked key is retired, the next key is already trusted by the hardware, and the root is used only to authorise the change.`,
            },
            {
              t: 'Sign every future image with the root key and ship it to the devices directly',
              why: `The root is kept offline and used rarely so that it is seldom exposed. Making it the day-to-day signing key puts the most valuable key where the leaked one was.`,
            },
            {
              t: 'Nothing: it is only one level of the hierarchy, and the root key stays safe',
              why: `Devices accept firmware signed by the release key, so whoever holds the leaked key can sign firmware for the fleet until that key is retired.`,
            },
            {
              t: 'Rotate the session keys on every device in the fleet at the next connection',
              why: `Session keys protect individual connections. They play no part in deciding which firmware a device will run.`,
            },
          ],
        },
      ],
    },

    `## Per-device keys and derivation

The gateway fleet failed because every unit held the same secret. The fix is to give each device its own secrets. Then extracting everything from one unit yields that unit and nothing else.

There are two ways to get per-device keys.

**Generate on the device.** At first boot in the factory, the device uses its [[TRNG]] to create a key pair. The private key never exists anywhere else. The device exports the public key, and the factory system records it or issues a certificate. When the chip has protected storage and a good random source, this is the strongest option.

**Derive from a master secret.** The back end holds a master secret in an HSM (a hardware security module, which keeps keys and uses them under access control). It computes \`device_key = KDF(master, device_id)\` with a standard **key-derivation function**, or KDF, such as HKDF. A KDF computes one key from another key plus some context. The factory installs the result.

The advantage is that the back end doesn't need to store 40,000 keys, because it can recompute any of them. The weakness is concentration. The master secret can produce every device key, so it must be guarded like a root key, and it must never be present on a device or a factory PC.

Derivation is also used *inside* the device. There it turns one stored key into separate keys per purpose (\`KDF(device_key, "log-encryption")\`, \`KDF(device_key, "pairing")\`), so that a weakness in one use doesn't expose the others.

Don't invent the KDF. \`key XOR device_id\` and \`SHA-256(master)\` truncated are not key-derivation functions in any analysed sense. Use the HKDF or the CMAC-based KDF in your crypto library.`,

    {
      t: 'predict',
      q: 'A product derives each device key as KDF(master, serial_number). To "simplify provisioning", the master secret is compiled into the firmware so each device can compute its own key at first boot. An adversary extracts the firmware from one unit. What have they obtained?',
      choices: [
        {
          t: 'The master secret, and so the key of every device whose serial they can guess',
          ok: true,
          why: `Derivation only isolates devices from each other if the master stays off them. With the master in the image, per-device keys give you no more protection than one shared key would.`,
        },
        {
          t: "Only that one device's key: every unit derives a different key, so the others are unaffected",
          why: `The keys do differ per device, but the input that generates all of them is sitting in the image. Unique outputs don't help when the generator is exposed.`,
        },
        {
          t: 'Nothing useful, because a KDF cannot be reversed',
          why: `Nobody needs to reverse anything. The adversary has the master and runs the KDF forwards with any serial number they like.`,
        },
      ],
      reveal: `Ask this of every design: "what is the most valuable thing present on a single device?" If the answer is a fleet-wide secret, the hierarchy is upside down.`,
    },

    `## Where keys can live on a device

You know which keys exist and how each device gets its own. The next question is where on the device a key physically sits, because that decides who can read it. The options run from no protection at all to a separate tamper-resistant chip.

| Location | What protects it | Suitable for | Watch for |
|---|---|---|---|
| Constant in firmware image | Nothing | Public keys only | Anyone with the image has it. Never for secrets. |
| Ordinary flash / NVS in the clear | Whatever protects flash readout (debug lock, read-out protection) | Low-value data | Out-of-circuit readout if the flash is external |
| Encrypted flash region or encrypted NVS | A hardware-held key (next lesson) | Per-device secrets on chips without a key store | The encryption key becomes the thing to protect |
| [[OTP memory]] / eFuse key blocks | Read- and write-protect bits; hardware use without software visibility | Flash-encryption keys, key digests, device-unique seeds | Limited space; one chance to write; software-readable unless read-protected |
| On-chip key store | Hardware isolation: firmware asks for an operation and never sees the key | Device identity, storage keys | Semantics are chip-specific; read the manual |
| [[Secure element]] (separate chip) | Tamper-resistant package; private keys never exported | Device identity, high-value keys | The bus to it can be probed; pair the MCU and the element and authenticate the link |
| RAM only | Lost at power-off | Session keys, derived keys | Clear after use; do not log |

Here's how that table maps onto the hardware you'll meet in this course.

- **ESP32 family.** It holds flash-encryption keys in eFuse blocks.
- **MAX78000.** Its header shows an AES engine with dedicated AES key registers, and the MSDK driver accepts 128-, 192- and 256-bit keys. What those key registers protect against is a datasheet question this course has not verified.
- **MSPM0L2228.** Its peripheral list includes a \`KEYSTORECTL\` module alongside its AES engine, and TI's Customer Secure Code sets up the keystore during boot. TI's datasheet (SLASF94A, sections 8.20 and 8.21) says the AES engine takes 128-bit or 256-bit keys (not 192) and supports GCM, CCM, CBC and CTR. It also says the keystore holds up to four AES keys, which are intended to be loaded during customer secure code so that the AES engine can use them without exposing them to later software. For how keys are loaded and locked on the MSPM0L2228, read the keystore chapter of its technical reference manual.`,

    {
      t: 'check',
      questions: [
        {
          q: 'On an MSPM0L2228, a per-device AES storage key must be usable by the AES engine without later software ever seeing it. Where should it live?',
          kind: 'arch',
          choices: [
            {
              t: 'As a constant in the firmware image for that unit',
              why: `Anyone who obtains the image has the key, and the application can read it like any other data. The table keeps image constants for public keys only.`,
            },
            {
              t: 'In the keystore, loaded during customer secure code',
              ok: true,
              why: `TI describes the keystore as holding up to four AES keys, loaded during customer secure code, so that the AES engine can use them without exposing them to later software.`,
            },
            {
              t: 'In ordinary flash, in the clear, behind the debug lock',
              why: `Software running on the chip can still read it there, and its protection is only as good as the readout protection around the flash.`,
            },
            {
              t: 'In RAM only, freshly generated from the TRNG at each boot',
              why: `A storage key has to survive power-off. A new key after every boot would leave all previously stored data unreadable.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'decision',
      title: "Design decision: where the lock's pairing key lives",
      md: `**Chosen:** a per-device key generated at provisioning. It's stored in the chip's hardware-protected key storage if the chip has one, and otherwise in an encrypted partition whose key is in read-protected OTP.

**Not a constant in the image:** that gives fleet-wide exposure from one download.

**Not plain external flash:** a clip-on programmer reads it in minutes.

**A secure element?** It raises the bar against invasive attack, and it costs a part, a bus and factory pairing. The threat model decides. For an adversary with a week and one unit, the on-chip option with debug locked and per-device keys already limits the damage to that unit. If the stated adversary has a fault-injection or decapsulation capability and the asset justifies it, add the element.`,
    },

    `## Provisioning at manufacture

**Provisioning** is the moment keys enter devices. It's done by a contract manufacturer, on equipment you don't operate. So design it as you would for a hostile-ish environment.

1. **The factory gets as little as possible.** It gets signed firmware, public keys and digests. It does not get the signing key or a master derivation secret.
2. **Secrets are generated on the device where the chip allows**, and only the public half leaves.
3. **Where secrets must be injected**, they come from an [[HSM]] or a provisioning service. That service issues one device's worth at a time, logs every issue against a serial number, and can be rate-limited and audited.
4. **Irreversible steps come last and are scripted.** The order is: write keys, read back or verify by use, then burn read/write-protect bits, then lock debug.
5. **Every unit's final state is read back and recorded.** A unit that fails any check is quarantined, not reworked by hand.
6. **Factory test firmware and test keys do not ship.** The last station confirms the production image and the production lifecycle state.`,

    {
      t: 'figure',
      caption: `Rule 4 as a station flow. Everything above the dashed line can still be corrected; a unit crosses it only after its keys have been checked, and everything below it is one-way.`,
      svg: figStation,
    },

    {
      t: 'check',
      questions: [
        {
          q: "A provisioning station has written a device's storage key into an eFuse key block. Which step comes next?",
          kind: 'security',
          choices: [
            {
              t: 'Burn the read-protect bit so the key is safe at once',
              why: `After read protection you can no longer read the key back to check it. A wrong key protected this way leaves a unit that can never be corrected.`,
            },
            {
              t: 'Check the key by reading it back or by using it',
              ok: true,
              why: `The lesson's order is write, verify, then burn protect bits, then lock debug. The check is the last moment a mistake can still be fixed.`,
            },
            {
              t: 'Lock debug access, then check the key over the debugger',
              why: `Once debug is locked, the debugger can no longer reach the key. The check has to come while the unit is still open.`,
            },
            {
              t: 'Ship the unit and let its first boot confirm the key works',
              why: `A failure found in the field is found on a customer's unit, with no station to quarantine it. The final state is read back and recorded before the unit leaves.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'safe',
      md: `Rules 4 and 5 are where units get scrapped. Once a read-protect bit is set, you can't read the key back to check it. Once debug is locked, you can't use the debugger to correct anything. So run the station script first on development units you are prepared to lose, with test keys that only development boards trust, and keep it unchanged when it moves to the line. Verify a secret by using it (sign a challenge, decrypt a test record) where reading it back would copy it onto the station PC. And quarantine a failed unit instead of reworking it by hand: an improvised fix on a half-provisioned unit is an unscripted one-way step on a device that holds secrets.`,
    },

    {
      t: 'worked',
      title: 'One unit through the provisioning station',
      problem: `A redesigned gateway needs: a device identity key pair, generated on the device; a storage key generated from the device's TRNG into an OTP key block that will be read-protected; two release-key digests in separate OTP slots; and debug locked. The station PC holds the signed production image, the two public-key digests with a signed manifest of their values, and access to a certificate service that issues one certificate per serial number, logs every issue and is rate-limited. Put the station's work for one unit in order.`,
      steps: [
        {
          ask: 'What must the station PC not hold?',
          md: `Any private signing key and any master derivation secret. Everything it does hold (signed firmware, public-key digests, the manifest) is public material, so a copy of the PC gives an attacker no ability to sign firmware or derive device keys.`,
        },
        {
          ask: 'Which secrets are created, and where?',
          md: `The device generates its identity key pair with its TRNG and exports only the public key. The station sends that public key to the certificate service, which issues one certificate for this serial and logs it. The device also generates its storage key from the TRNG and writes it into the OTP key block, not yet read-protected. Neither secret ever exists on the PC.`,
        },
        {
          ask: 'How does the station check everything before anything one-way happens?',
          md: `It reads back the two digests and compares them with the signed manifest. It checks the keys by use: the device signs a fresh challenge from the station, and the station verifies it with the exported public key; the device encrypts and decrypts a test record with the storage key. Any mismatch sends the unit to quarantine.`,
        },
        {
          ask: 'What are the one-way steps, and in what order?',
          md: `Burn the read- and write-protect bits for the key blocks, then lock debug. That is the order from rule 4: protection after verification, and the debug lock last, because it removes the station's own access.`,
        },
        {
          ask: 'What happens before the unit leaves the station?',
          md: `The station reads back the final state (protect bits set, debug locked, production image, production lifecycle state) and records it against the serial number. A unit that fails here goes to quarantine like any other failure.`,
        },
      ],
      takeaway: `Generate secrets on the device, verify by use while the unit is still correctable, then run the one-way steps in a fixed order and record the result per serial. The station holds only public material, so even a compromised station PC can't sign firmware or derive device keys.`,
    },

    `## Rotation and revocation: planning for the day a key leaks

Assume that during the product's life a key will leak or an algorithm will weaken, and decide now what you would do about it.

- **Rotation** is planned replacement. Session keys rotate on every connection. Device identity certificates can be reissued over an authenticated channel. A storage key is hard to rotate, because the data has to be re-encrypted, so keep its scope small.
- **Revocation** makes a key permanently unacceptable. For firmware signing, this needs hardware support that you plan from day one: several key-digest slots in OTP with a revoke bit per slot. With those, a signed update can retire a compromised key and move the fleet to the next one. A device with a single digest slot and no revocation has exactly one signing key for life.
- **Anti-rollback** (lesson 6) is part of revocation. After you move to a new key, old images signed by the old key must not be reinstallable.

You can find both kinds of hardware in one product family. According to the ESP-IDF Secure Boot V2 guide, the ESP32 at chip revision v3.0 holds one key digest with no revocation. Chips such as the ESP32-S3 and ESP32-C3 hold up to three, with a revoke eFuse each, and their unused slots must be revoked before the device leaves the factory so that nobody can add a key later.

Write the procedure down before you need it. It should say who decides, how the new key is authorised, how devices learn of it, and what happens to devices that are offline for a year.`,

    {
      t: 'callout',
      kind: 'safe',
      md: `Revocation is one-way, and it can brick a unit. If a device revokes its only working slot before it has booted an image signed with the next key, no image you can sign will ever boot on it again. So the next key has to be proven on each device before the old one is retired, and the whole procedure has to be rehearsed on development units provisioned exactly like production. On a chip with a single digest slot and no revoke bit there is nothing to rehearse: don't write a rotation plan that the hardware can't carry out.`,
    },

    {
      t: 'figure',
      caption: `The digest slots of a three-slot chip before and after retiring key K0, as in the worked example below. Slot 2 was revoked in the factory because it was never used.`,
      svg: figRevokeSlots,
    },

    {
      t: 'worked',
      title: 'A revocation dry run on development units',
      problem: `Devices hold the digests of release keys K0 (slot 0) and K1 (slot 1); slot 2 was revoked in the factory. The fleet runs version 12, signed with K0. Treat K0 as leaked and plan its retirement. You have five development units provisioned exactly like production. The dry run must end with check 5 of the verification list at the end of this lesson: images signed with K0 refused, images signed with K1 booting.`,
      steps: [
        {
          ask: "What must be true before you start, and what do you do if it isn't?",
          md: `On every unit, slot 1 must hold the K1 digest and must not be revoked; read that back. The K1 private key must work in its signing system; sign a test image and verify it on the host. If either check fails, stop. Revoking slot 0 on a unit without a working slot 1 leaves it with no key it can boot.`,
        },
        {
          ask: "What is the first update, and why doesn't it revoke anything yet?",
          md: `Version 13, signed with K1, with no revocation in it. Install it and confirm it boots on all five units. This proves the K1 path end to end while slot 0 still works, so a mistake at this stage costs nothing.`,
        },
        {
          ask: 'What does the second update do?',
          md: `Version 14, also signed with K1, sets the revoke bit for slot 0 and raises the anti-rollback floor to 14. The revoke stops anything new signed with K0; the floor stops the old K0-signed version 12 from being reinstalled.`,
        },
        {
          ask: 'How do you confirm the result on each unit?',
          md: `Read back the slot states: slot 0 revoked, slot 1 in use, slot 2 revoked. Offer an image signed with K0: refused. Offer an image signed with K1 at version 14 or later: boots. Do this on all five units, then record the procedure and its results.`,
        },
        {
          ask: 'How do you take it to the field?',
          md: `In stages. Send version 13 to a small group first, then the fleet; watch for units that fail to boot before going further. Then do the same with version 14. Units that are offline keep trusting K0 until they take both updates, so the written procedure has to say how long you wait for them and what happens to the ones that never return.`,
        },
      ],
      takeaway: `Prove the new key on the device first, revoke the old one second, and raise the rollback floor in the same step, rehearsed on units provisioned like production and rolled out in stages. Splitting the move to K1 from the revocation is what keeps a mistake recoverable.`,
    },

    `## What must never be in source control or a firmware image

- Private signing keys, of any environment that real devices trust.
- Master derivation secrets.
- Cloud credentials, API tokens, Wi-Fi passwords used in testing.
- A per-device secret pasted into a header "temporarily".
- Debug or factory unlock passwords.

Once a secret has been committed, it's compromised, even if a later commit deletes it. History keeps it, and clones exist. The response is to rotate the key. Rewriting history and hoping is not a response.

The same rule applies in miniature to course and competition work. The eCTF reference designs generate deployment secrets with a host tool at build time and inject them into the build (the 2026 flow runs a script that turns a secrets file into a C header before \`make\`). That's acceptable there, because the "factory" is the build. Keep the generated secrets file out of the repository.`,

    {
      t: 'callout',
      kind: 'mistake',
      title: 'Common mistake: one signing key for development and production',
      md: `Developers need to sign builds dozens of times a day, so the key ends up on laptops, in CI variables and in chat messages. If production devices accept that key, the production trust anchor is effectively public. Use separate keys: a development key that only development-provisioned boards trust, and a production key that exists only in the release signing system. Then add a test that a production unit refuses a development-signed image.`,
    },

    `## How you detect key-handling problems

Each of these checks is something you can run on your own repository, your own release, and development units you own.

- **Scan the repository and its history** for key material: PEM headers, long hex or base64 constants, files named like keys. Run a secret scanner in CI so that new ones are caught at commit time.
- **Scan the release binary.** Search for the byte patterns of known test keys, for PEM strings, and for high-entropy blocks of key-like length in data sections. Any private key or symmetric key in the image is a finding.
- **Compare two devices.** Dump the non-code storage of two units (development units you own). Per-device secrets should differ, so identical secret-looking blocks suggest a shared key.
- **Trace each key in the inventory** to its storage location and its protection bits, and read those bits back on a production-configured unit.
- **Review the factory flow.** Ask what the line PC holds, and what a person with access to it could copy.`,

    {
      t: 'exercise',
      prompt: `The 40,000-gateway product from the start of the lesson is being redesigned. Each gateway must authenticate to the cloud, accept only vendor firmware, and encrypt stored customer Wi-Fi credentials.

Produce the key inventory: for each key give its type, where the secret part lives, how it gets there, and the plan if it leaks. Then name the single most damaging thing a compromised factory PC could do in your design.`,
      hints: [
        `You need at least three keys: one for firmware, one for identity, one for storage.`,
        `For identity, could the private key be created in the place where it will be used?`,
        `For firmware signing, plan for the day the key leaks. What must already be in the hardware for you to recover?`,
        `For the factory question, list what the PC holds and what it can ask other systems to do.`,
      ],
      solution: `**Inventory**

| Key | Type | Secret lives | How it gets there | If it leaks |
|---|---|---|---|---|
| Root signing | Asymmetric | Offline HSM | Generated in the HSM, never exported | Worst case; mitigated by rarity of use and custody controls |
| Release signing (two or more) | Asymmetric | Build-system HSM | Generated in the HSM; public-key digests burned into separate OTP slots at provisioning | Signed update revokes that slot and moves to the next; anti-rollback floor raised |
| Device identity | Asymmetric, per device | On the device, in protected storage | Generated on the device at provisioning; public key exported and certified | Revoke that device's certificate in the back end |
| Storage key | Symmetric, per device | On the device, read-protected OTP or key store | Generated on the device from its TRNG | That device's stored credentials are exposed; customer changes Wi-Fi password |
| Session keys | Symmetric | RAM | Key agreement per connection | One session |

**Factory PC compromise.** In this design the PC holds no private keys and no master keys. So what is the worst it can do? It can get certificates issued for public keys that didn't come from real devices, which creates fake identities. Or it can provision units with the wrong digests.

Both have mitigations. The certificate service rate-limits issuance and logs it per serial number, and the digest values are checked by read-back against a signed manifest. Compare that with the original design, where the factory image contained the fleet key.`,
    },

    `## A harder case: a key ceremony on paper

A **key ceremony** is the written procedure for creating an important key. Write a one-page one for generating the production release signing key at a five-person company. It must answer these questions:

- Where is the key generated?
- How many people must be present?
- Where are the backups, and who can reach them?
- How does a build get signed: who requests, who approves, and what is logged?
- How would you prove afterwards that no unsigned-off image was ever signed?
- What happens when the person who set it up leaves?

There's no single right answer. A good one has no step where one person alone, or one stolen laptop, is enough to sign firmware.`,

    {
      t: 'callout',
      kind: 'security',
      title: 'Verification for key management',
      md: `These five checks tell you whether the plan in this lesson is what the product really does.

1. A production unit refuses an image signed with the development key.
2. The device secrets of two units differ.
3. The release binary and the repository contain no secret key material (an automated scan runs in CI and at release).
4. The read-protect and write-protect bits for key storage read back as set on every unit.
5. A dry run of the revocation procedure has been performed on development units: revoke slot 0, then confirm that images signed with key 0 are refused and images signed with key 1 boot.`,
    },
  ],
  quiz: [
    {
      q: 'What is the main reason to give every device its own key instead of one key for the fleet?',
      kind: 'concept',
      choices: [
        {
          t: 'Extracting the secrets of one device then compromises only that device',
          ok: true,
          why: `It caps the damage of a successful physical attack at one unit. That changes the economics for an adversary who can buy one.`,
        },
        {
          t: 'Per-device keys can be longer than a shared key, so each is stronger',
          why: `Key length has nothing to do with whether keys are shared. What you gain from per-device keys is isolation, and strength stays the same.`,
        },
        {
          t: 'It removes the need to protect the key in storage',
          why: `A per-device key still needs protecting. It is that device's whole identity, or the confidentiality of all its data.`,
        },
      ],
    },
    {
      q: 'A design derives device keys as HKDF(master, device_id). Where may the master secret exist?',
      kind: 'security',
      choices: [
        {
          t: 'Only in a protected back-end system such as an HSM',
          ok: true,
          why: `The master can generate every device key. If it were present on any single device, it would undo the isolation that derivation is meant to give.`,
        },
        {
          t: "In each device's OTP, so the device can re-derive its key after a factory reset",
          why: `OTP on a device the adversary owns can be reached with enough effort, and what they would find there is the fleet secret.`,
        },
        {
          t: 'In the firmware image, obfuscated with XOR',
          why: `Obfuscation delays a reader by minutes. And the image is available to anyone with a device or a download link.`,
        },
      ],
    },
    {
      q: 'A chip has exactly one OTP slot for a secure-boot key digest and no revocation mechanism. What does that imply?',
      kind: 'arch',
      choices: [
        {
          t: 'The product has one firmware signing key for life, so custody of that key matters even more',
          ok: true,
          why: `With no second slot, you can't retire a leaked signing key on units in the field. You have to manage the risk through custody of the key, because rotation isn't available.`,
        },
        {
          t: 'The key can still be rotated: a signed firmware update can carry the new public key to each device',
          why: `An update can change code and data in flash. But the anchor that the ROM checks the bootloader against is in OTP, and that can't be rewritten.`,
        },
        {
          t: 'The device cannot use secure boot',
          why: `One slot is enough to run secure boot. What's missing is the ability to change keys later.`,
        },
      ],
    },
    {
      q: 'A developer removes a committed private key from the repository in the next commit. Is the key safe to keep using?',
      kind: 'security',
      choices: [
        {
          t: 'No. It is still in history and in every clone',
          ok: true,
          why: `Version control keeps every past state. Deleting a file changes only the latest tree.`,
        },
        {
          t: 'Yes, because the current tree no longer contains it and builds never read old commits',
          why: `Anyone with a clone, or with access to history, can still retrieve it. The latest tree isn't the only thing that exists.`,
        },
        {
          t: 'Yes, if the repository is private',
          why: `Private repositories are read by contractors, by CI systems and on laptops that get lost. A signing key should never depend on repository access control.`,
        },
      ],
    },
    {
      q: "Which item is acceptable to hand to a contract manufacturer's programming station?",
      kind: 'concept',
      choices: [
        {
          t: 'Signed firmware images and the public-key digests to burn, since both are public material',
          ok: true,
          why: `These are public material. If they're disclosed, nobody gains the ability to sign or to derive device secrets.`,
        },
        {
          t: 'The release signing private key, so the factory can sign the final image',
          why: `Signing belongs in the release pipeline. A key on a factory PC is a key in an environment you don't control.`,
        },
        {
          t: 'The master derivation secret, so the station can compute each device key',
          why: `The station would then be able to compute every device's key. Issue per-device values from a service instead.`,
        },
      ],
    },
    {
      q: 'In a key hierarchy, why is the root key used as rarely as possible?',
      kind: 'concept',
      choices: [
        {
          t: 'Each use is an exposure; rare use keeps the frequently used keys replaceable',
          ok: true,
          why: `The root's only job is to authorise the next level. Lower keys do the day-to-day signing, so a compromise there can be recovered from.`,
        },
        {
          t: 'Asymmetric keys wear out after a number of signatures',
          why: `Keys don't wear out with use. The concern is the exposure of the environment where the key gets used.`,
        },
        {
          t: 'Root signatures use larger keys and take much longer to verify on the device',
          why: `Verification time depends on the algorithm and the key size. Where the key sits in the hierarchy doesn't affect it.`,
        },
      ],
    },
  ],
};

export default [threatModel, cryptoBlocks, secureBoot, keyManagement];
