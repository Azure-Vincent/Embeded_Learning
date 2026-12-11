import { code, OWN } from './util.ts';
import { EVLOG_C } from './src.ts';
import type { Lesson } from '../../../core/types.ts';

export default {
  id: 'def-e-logging-telemetry',
  title: 'Security logging and telemetry on constrained devices',
  minutes: 55,
  summary:
    'What a defender needs to know after the fact, which events are worth a few bytes of flash, how to design a record that survives resets and power loss, and how to stop an attacker from erasing or forging the history.',
  skills: ['def-e-event-selection', 'def-e-log-design', 'def-e-log-protect'],
  blocks: [
    `## Why a device needs a security event log

Security logging on a constrained device means writing a small, persistent record of each event that changes or tests the device's security state, such as a reset, a failed login or an update attempt. The record is read after something has gone wrong, by someone who was not present, to work out what happened and in what order. A device without it cannot distinguish causes that look the same afterwards. CWE-778 (Insufficient Logging) names this weakness.

For example, a door controller is returned with the complaint that it unlocked by itself on a known day. On the bench it boots, runs the released firmware version and operates the lock normally. The possible causes include a brown-out that reset the MCU while the relay was energised, a watchdog reset caused by a firmware defect, a guessed service PIN, a firmware update that was started and failed, and a debug probe attached after the enclosure was opened. Each leads to a different action: a hardware fix, a firmware fix, a credential change across the fleet, or a call to the customer's security staff. The device had the information to tell these apart at the moment of the event. Because it recorded nothing, the causes cannot be separated afterwards.

Most embedded products are in this position, for ordinary reasons:

- Flash is small and wears out, so teams are reluctant to spend it on records that are almost never read.
- The debug \`printf\` output that developers relied on goes to a UART that is disconnected or disabled in production (the debug-port lesson in Embedded Security explains why it should be).
- There is no battery-backed clock, so "when" seems impossible to answer.
- Logging has no customer-visible feature attached to it, so it loses every schedule argument until the first incident.

This lesson covers the small amount of recording needed to reconstruct a timeline.

## What a defender needs to know afterwards

A [[Security event log]] is a persistent, ordered record of the events that change or test the device's security state. It is different from a debug trace. A debug trace explains *how the code ran* to the person who wrote it. A security log answers four questions for someone who was not there:

1. **What happened?** An event from a fixed, documented list.
2. **In what order?** So that cause can be separated from effect.
3. **Roughly when?** So that it can be matched to events outside the device: a site visit, a network alarm, a power cut.
4. **Can this record be believed?** So that conclusions rest on something an attacker could not quietly edit.

[[Telemetry]] is the related but different practice of sending health and state measurements off the device on a schedule: firmware version, reset counts, free heap, link quality. Logs record discrete events; telemetry samples state. A fleet operator needs both, and the next lesson uses telemetry to spot devices that behave differently from their peers.

## Which events are worth recording

Every record costs flash endurance, so the list must be chosen, not accumulated. A useful test for each candidate: *if this event were missing from the log, which question in an investigation could no longer be answered?*

| Event | Why a defender needs it | Typical compact argument |
|---|---|---|
| **Boot, with [[Reset cause]]** | Separates power-on, brown-out, watchdog, software reset and fault. A change in reset pattern is often the first sign of trouble, and a brown-out exactly when a check should have run is what a supply-glitch attempt looks like (see the fault-injection lesson in Embedded Security). | reset cause code, active image slot, firmware version |
| **Image verification failure** | Something tried to boot or install code that did not verify. | stage, error code |
| **Update attempt and result** | Start, the version offered, verification outcome, the version check against the rollback floor, final result. An update is the legitimate way to change all the code, so it is also the most valuable one to abuse. | offered version, result code |
| **Authentication failure and success** | Failures show guessing; a success right after many failures shows guessing that worked. Record which interface and which account, never what was typed. | interface id, account id |
| **Debug-port or tamper event** | Debug authentication attempts, enclosure switch, tamper pins, option bytes or lifecycle state found changed at boot. | source id |
| **Configuration change** | Which setting changed, and through which interface. Server addresses, update sources, trusted certificates and feature flags are how an attacker makes a legitimate image misbehave. | setting id |
| **Watchdog reset** | A liveness failure: a defect, resource exhaustion, or an attacker's code that crashed. | task or stage id if known |
| **Fault handler entry** | HardFault, MemManage, panic. A memory-corruption attempt that misses usually ends here. Store the fault address and status so it can be matched to the map file, as in the post-mortem lesson in Hardware Debugging. | faulting PC, fault status |
| **Log housekeeping** | Log cleared, export succeeded or failed, records suppressed by rate limiting. The log must account for its own gaps. | count |

What does *not* belong: periodic "still alive" lines, sensor readings, protocol traces, and anything written per packet. Those are telemetry or debug data, and they would wear the flash and bury the dozen records that matter.

## How the raw material appears on real hardware

**Reset cause.** Almost every MCU latches why it last reset, in a register that survives the reset itself. The name and layout are vendor-specific: Nordic nRF52 parts have a \`RESETREAS\` register in the power peripheral, many STM32 families keep reset flags in a reset-and-clock-control status register whose name varies by family, and ESP-IDF wraps the chip registers in \`esp_reset_reason()\`. Three practical rules apply everywhere: read it as early as possible in startup, **clear it after reading** (on most parts the flags accumulate until cleared, so an uncleared register reports last month's brown-out together with today's watchdog), and check the reference manual for which causes the part can actually distinguish.

**Fault information.** On Cortex-M the fault status and fault address registers describe what went wrong, and the exception stack frame holds the program counter. The handler cannot safely do a slow flash write from a corrupted context, so the usual pattern is to store a few words in a RAM region that is not initialised at startup (a "no-init" section), reset, and let the next boot turn those words into a log record.

**Time.** A device without a battery-backed RTC has no idea what the date is at boot. What it always has is a tick count since reset. That is enough to order events within one boot and measure the gaps between them.

**Storage.** Flash memory can only change bits from 1 to 0 when programming; getting 1s back requires erasing a whole sector (commonly 4 KiB on SPI NOR, larger on some internal flash). Each sector tolerates a limited number of erase cycles, given in the datasheet. A log is therefore written as an append-only sequence within a sector, and old data is discarded a sector at a time. Where the device has a file system or key-value store with [[Wear levelling]] (for example NVS in ESP-IDF or the settings subsystems of Zephyr), the log can sit on top of it, but check how that layer behaves on power loss and how many physical writes one logical write costs.

## Designing the record

A record needs to be small, fixed-size and self-describing enough to parse without the firmware that wrote it.

| Field | Purpose | Notes |
|---|---|---|
| **Sequence number** | A count of every record ever written. It gives total order across reboots and makes a missing record visible as a gap. | Must never reset. Recover it at boot by scanning for the highest stored value. 32 bits is plenty: at one record per second it lasts 136 years. |
| **Boot counter** | Which boot this record belongs to. | Incremented once per boot and stored persistently. |
| **Uptime** | Seconds (or ticks) since this boot. | Monotonic within a boot, and needs no trusted clock. |
| **Wall-clock time, with a flag** | Optional. Lets a human match the record to the outside world. | Store it only with a flag saying whether the clock had been set, and from what source. |
| **Event code** | An entry in a fixed table kept under version control with the firmware. | One byte. Never free text. |
| **Arguments** | A few bytes of context: interface id, error code, version. | Fixed width. An id, not a string. |
| **Integrity value** | Links the record to its predecessor so alteration is detectable. | Covered below. |

### What to do without trusted time

Treat time as three separate claims with different strengths:

- **Order** comes from the sequence number. It is the only claim the device can make entirely by itself, so analysis should sort by it.
- **Elapsed time within a boot** comes from uptime. It is as good as the device's oscillator.
- **Calendar time** comes from outside: an RTC that may have lost power, a network time source, or a phone app. Record it when you have it, flag where it came from, and expect it to be wrong sometimes. If the time source is not authenticated, an attacker on the network path can set the device's clock, so a wall-clock timestamp is a statement of what the device was told, not evidence of when something happened.

The strongest calendar anchor is usually not on the device at all: when the device exports its log, the **server records its own receive time** next to the highest sequence number it received. Any record can then be dated by counting uptime backwards or forwards from an anchored record in the same boot.`,
    {
      t: 'ascii',
      text: `seq    boot  uptime_s  wall clock            event
1041   17    0         (not set)             BOOT        reset=BROWNOUT
1042   17    12        (not set)             AUTH_FAIL   iface=BLE
1043   17    95        2031-05-02 08:14:10*  TIME_SYNC   source=phone-app
1044   17    140       2031-05-02 08:14:55*  CONFIG      setting=unlock-schedule
                                 * = clock was set in this boot

Record 1042 has no calendar time of its own, but it is in the same boot as 1043:
  95 s - 12 s = 83 s before 08:14:10  ->  about 08:12:47`,
      caption:
        'Ordering by sequence number and dating an unsynchronised record from a later anchor in the same boot. The date is as trustworthy as the phone app that supplied it.',
    },
    `## Storage: wear, ring buffers and power loss

**Wear budget.** Work it out before choosing a record rate. Take as given a 64 KiB log region made of sixteen 4 KiB sectors, 20-byte records, and a part whose datasheet promises 100,000 erase cycles per sector (a common figure for SPI NOR; use your part's number). A sector holds 204 whole records, the region holds 3,264, and each sector is erased once per full pass around the region. The region can therefore take about 100,000 × 3,264 ≈ 326 million records before the first sector reaches its rated limit. At one record per minute that is centuries. At 100 records per second, which is what a careless "log every failed packet" produces under a flood, it is under 38 days. Endurance is rarely a problem for a well-chosen event list and quickly becomes one for an attacker-controlled event rate.

**Ring structure.** A [[Ring buffer]] in flash works sector by sector: append records to the current sector; when it is full, erase the oldest sector and continue there. The newest data overwrites the oldest, and the log never fills up. Two consequences matter for security:

- The log's reach into the past is bounded by *record count*, not by time. Whoever controls the event rate controls how far back the history goes.
- Erasing a sector removes a block of records at once, so the integrity scheme must cope with the oldest part of the chain disappearing legitimately.

**Power-loss safety.** Power can fail between any two byte writes. The log must never be left in a state the next boot misreads. The standard measures:

- Write the record body first and a small validity marker or checksum last. A record without its marker is a torn write: skip it, and write a "torn record found" event.
- Never update a record in place. Counters that must change (the boot counter, the sequence number) are recovered by scanning, or kept in a separate wear-levelled store.
- Erase the next sector *before* it is needed, while the current one still has room, so that a power failure during the erase does not lose the newest records.
- At boot, find the head by scanning for the highest valid sequence number instead of trusting a stored pointer.

## Protecting the log

### Never log secrets

A log is designed to be read by more people and more systems than the data it describes. Anything written to it should be assumed to reach a support engineer's laptop, a ticket attachment and a cloud bucket. CWE-532 covers the result when credentials end up there.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Logging what the user typed on a failed login',
      md: `It looks helpful for support: "AUTH_FAIL pin=4827". But the most common wrong PIN is the right PIN with one digit mistyped, or the user's PIN for a different product. The log then holds near-copies of real credentials in plain text, in a region that is read out for every support case. The same applies to session tokens, Wi-Fi passphrases received during provisioning, key material in "verification failed" dumps, and whole received frames. Record *that* authentication failed, on which interface and for which account id. Nothing an attacker could replay belongs in an argument field.`,
    },
    `### Make truncation and tampering detectable

An attacker who gains code execution or physical access to the flash wants to remove the records of how they got in. You cannot always prevent that. You can make it **visible**.

A [[Hash chain]] does this. Each record stores a value computed over its own fields *and the previous record's value*:

\`chain[n] = F(chain[n-1], fields of record n)\`

Changing any field of any record changes its value, which no longer matches what the next record was computed from. Removing a record from the middle breaks the link at that point. The sequence number makes the gap explicit as well.

What \`F\` is decides who can cheat:

- If \`F\` is a plain hash or checksum, anyone who can write the log can recompute the whole chain after editing it. The chain then only detects accidents and unsophisticated edits.
- If \`F\` is a [[MAC]] under a key the attacker does not have, edits cannot be re-sealed. This protects against someone who rewrites the flash chip from outside. It does **not** protect against code running on the device with access to the same key, because that code can compute valid values for whatever history it likes.
- Truncation of the *newest* records is the hardest case: a log that simply ends earlier is still a valid chain. The defence is a copy of the latest chain value somewhere the attacker cannot reach.

That last point is why the third measure matters most.

### Export over an authenticated channel

Send records, or at least the newest sequence number and chain value, to a server at intervals and immediately after high-value events. Use the authenticated, encrypted channel the product already has (the TLS and message-authentication material from Embedded Security applies unchanged), and have the server store its own receive time. After export:

- A record the server holds cannot be erased by anything that happens to the device.
- If the device later presents a log whose chain does not pass through the value the server stored, the log was rewritten.
- If the device stops exporting, that silence is itself a signal.

Where the device has an isolated environment (a secure element, a TrustZone secure-world service or a separate security MCU), keeping the MAC key or the latest chain value there narrows the same-device gap. A further specialised technique evolves the key forward after every record and erases the old key, so that code which takes over the device later cannot forge records written earlier; if your threat model needs that, use a published, reviewed construction instead of inventing one.`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Where does the integrity value come from?',
      md: `**Plain CRC or hash chain:** costs almost nothing, detects torn writes and casual edits, stops nobody who can run code. Adequate only as power-loss protection.

**MAC chain with a device key in normal flash:** stops edits made with an external programmer by someone who has not also extracted the key. Reasonable when the realistic adversary is a returned-unit fraud or a curious owner.

**MAC key or chain head held in an isolated environment, plus regular export:** the device cannot rewrite what the server has already seen, and normal-world code cannot forge new links. This is the choice when the log is meant to be evidence after a compromise of the application.

Choose from the threat model, and write down which adversary the log is and is not expected to survive. Whatever the choice, export is what turns "tamper-evident on the device" into "tamper-evident to you".`,
    },
    `## Rate limiting event classes an attacker can trigger

A ring buffer forgets the oldest record for every new one. If each failed login writes a record and an attacker can cause fifty failures a second, then a few minutes of noise pushes the record of *how they first got access* out of the log, and wears the flash while doing it. Logging more is not safer if the event rate is under someone else's control.

The usual tool is a [[Token bucket]] per event class: each class may write a small burst of records immediately, then one more per refill period. Events that arrive with no token are **counted, not stored**, and the next record of that class is preceded by a summary record saying how many were left out. The summary matters: the investigator needs to know that 58,996 failures happened in that minute even though only five records describe them.

Rate limiting alone only slows the loss. Two structural measures finish the job:

- **Separate rings by value.** Keep rare, high-value events (boot, update, verification failure, configuration change) in their own region so that a noisy class cannot evict them at any rate.
- **Export before overwrite.** If records leave the device faster than the ring wraps, the wrap loses nothing.

## Worked example: a ring log with a sequence number and a chained integrity value

The listing is a complete RAM-based model of the design: fixed-size records, a ring that overwrites the oldest entry, a sequence number, a chained integrity value, per-code rate limiting with a summary record, and a verifier. It was compiled with \`gcc -Wall -Wextra -std=c11\` and run on the host with a test program (also under AddressSanitizer and UBSan); the tests cover wrap-around, an altered argument, an altered event code, a removed middle record, a removed newest record and a 100,000-event flood.

**The integrity function in this listing is a placeholder and is not cryptographic.** \`fnv1a32\` is the public 32-bit FNV-1a hash, checked in the tests against its published vectors for the empty string, \`"a"\` and \`"foobar"\`. It has no key and is 32 bits wide, so anyone can recompute it and collisions are easy to find. It is here so that the chaining logic can be compiled and tested without a crypto library. Production code must replace \`evlog_link()\` with a vetted MAC (HMAC-SHA-256 or AES-CMAC from a maintained library or the chip's secure services) and store a tag of adequate length. The flash layer (sector erase, validity markers, head recovery by scanning) is also left out.`,
    code(EVLOG_C, 'host-tested', {
      caption:
        'evlog.c: ring-buffer event log with sequence number, chained integrity value and rate limiting. Host-tested logic only. FNV-1a is a non-cryptographic placeholder for a MAC; nothing here was run on a microcontroller or against real flash.',
      explain: [
        {
          lines: '13-21',
          md: 'One record is 20 bytes on a 32-bit ABI. `seq` orders everything; `boot_count` plus `uptime_s` date the record without a trusted clock; `code` and `arg` are an id and a compact number, never text.',
        },
        {
          lines: '28-29',
          md: '`anchor` is the chain value that the oldest surviving record was linked to. When the ring overwrites a record, the chain no longer starts at a fixed constant, so the verifier needs this starting point. In flash you would store it at the head of each sector.',
        },
        {
          lines: '36-46',
          md: 'The placeholder. A real implementation calls a MAC here with a device key; the surrounding logic does not change.',
        },
        {
          lines: '54-65',
          md: "The fields are serialised byte by byte in a fixed order before hashing. Hashing the struct directly would include padding bytes and depend on the compiler and the processor's byte order, so a server could not recompute the value.",
        },
        {
          lines: '80-82',
          md: "Before a full ring overwrites its oldest slot, that record's chain value becomes the new anchor, so the remaining records still verify.",
        },
        {
          lines: '85-88',
          md: 'The new record is linked to `last_chain`. `last_chain` is the single value worth exporting: a server that holds it can detect any later rewrite of the records that led up to it.',
        },
        {
          lines: '98-105',
          md: 'Token refill, driven by uptime. Each event code regains one token per 60 s, up to a burst of four.',
        },
        {
          lines: '106-111',
          md: 'No token: the event is counted and dropped. Nothing is written to the ring, so a flood costs no history and no flash wear.',
        },
        {
          lines: '113-116',
          md: 'When the class is allowed to write again, a summary record goes first, carrying the code and the number of suppressed events.',
        },
        {
          lines: '142-147',
          md: "Verification checks two independent things: sequence numbers are consecutive, and each stored chain value follows from the previous one and the record's fields.",
        },
        {
          lines: '150',
          md: "The final comparison catches a removed newest record, but only while `last_chain` itself is out of the attacker's reach. The test program shows that rewriting `last_chain` hides the truncation, which is the reason to export it.",
        },
      ],
    }),
    {
      t: 'predict',
      q: 'An attacker with an external flash programmer deletes the three newest records from a copy of this log and writes the image back. The log uses a MAC chain under a key they do not have. They cannot forge new records. Does on-device verification detect the deletion?',
      choices: [
        {
          t: 'Only if the newest chain value is also kept somewhere they could not rewrite',
          ok: true,
          why: 'A chain that ends three records earlier is still a correct chain. Detection needs an independent copy of where the chain should end: an exported value, or one held in an isolated environment.',
        },
        {
          t: 'Yes, because removing any record breaks the MAC of the record after it',
          why: 'That holds for a record removed from the middle. The newest records have nothing after them whose value depends on them.',
        },
        {
          t: 'Yes, because the sequence numbers will show a gap of three',
          why: 'A gap needs a record on both sides of it. After truncation the log ends at a lower number, which looks the same as a device that has written fewer records.',
        },
        {
          t: 'No, and nothing can detect it, because a MAC chain only protects against edits',
          why: 'An end-of-chain value stored off the device, together with the sequence number it belongs to, makes a shortened log visible the next time the two are compared.',
        },
      ],
      reveal:
        'Tamper evidence inside one storage device has an edge: the end of the log. Everything before the last exported or isolated chain value is protected; everything after it rests on the device alone. That is an argument for exporting immediately after high-value events instead of once a day.',
    },
    {
      t: 'exercise',
      prompt: `A gateway keeps 3,200 records in a single ring. Each failed login on its local web interface writes one record, and the interface can process 50 login attempts per second.

**(a)** With no rate limiting, how many seconds of flooding are needed to overwrite every older record?

**(b)** The team adds a token bucket that, during a sustained flood, lets the login-failure class write 2 records per minute (one event record and one summary record). How many **hours** of flooding are now needed to overwrite the whole ring? Enter the answer to (b), to one decimal place.`,
      hints: [
        'The ring forgets one old record for every record written. How many records must be written to replace all 3,200?',
        'For (a): 3,200 records at 50 records per second.',
        'For (b): 3,200 records at 2 records per minute gives a number of minutes. Convert to hours.',
      ],
      answer: { type: 'number', value: 26.7, tol: 0.1, unit: 'h' },
      solution: `**(a)** 3,200 ÷ 50 = **64 seconds**. One minute of noise erases the record of how the attacker first got in, and writes 3,200 records' worth of flash wear per minute for as long as it continues.

**(b)** 3,200 ÷ 2 = 1,600 minutes = **26.7 hours**.

The limiter turned a one-minute erasure into a day-long one, and the summary records still state how many attempts were made. It did not make the history permanent. If the device exports its log at least once a day, nothing is lost; if boot, update and configuration records live in their own ring, the flood cannot reach them at all. Rate limiting buys the time that export and separation then use.`,
    },
    {
      t: 'callout',
      kind: 'security',
      md:
        OWN +
        ` When you test your own log's flood behaviour, do it against your own device on an isolated bench network.`,
    },
    `## Verifying the logging design

A log that has never been read back under test will fail the first time it is needed. Checks to put in the test plan:

- **Each event fires.** For every entry in the event table, a test causes it (pull the supply down through the brown-out threshold on a bench unit, stop feeding the watchdog, offer an update with a bad signature) and checks the record and its arguments.
- **Power-loss sweep.** In a host build with a simulated flash, cut "power" after every individual byte write of an append and a sector erase, reboot, and check that the log parses, the sequence continues and at most the record being written is lost.
- **Wrap.** Fill the ring several times and verify the chain from the anchor.
- **Tamper tests.** Flip one bit in a stored record, remove a record, truncate the end; confirm which of these the device detects alone and which need the server's copy, and document the difference.
- **Flood.** Drive each externally triggerable event at its maximum rate and measure records written per minute and the oldest surviving sequence number.
- **Secrets review.** Read the argument of every event in the table and ask whether an attacker could use it. Grep exported logs from a test run for the test credentials.
- **Decode without the device.** A script that parses a raw flash image of the log region, using only the documented format. That script is what an investigator will use in the incident-response lesson.

## Harder application

Given: a battery-powered sensor node that wakes every 15 minutes, takes a reading, transmits it over a low-power radio, and sleeps. It has 16 KiB of flash available for logging, no RTC battery, and a radio budget that allows about 30 bytes of extra payload per transmission. Its only inbound interface is the radio.

Design its security logging on paper. Decide which six events you would record and what argument each carries; how records are ordered and dated when the node loses all state except flash across a battery change; what goes into the 30 bytes so that the server can detect a rewritten or truncated log; and what the server should conclude when a node's reported sequence number goes *down*. Then state one attack your design does not detect, and what it would cost to close that gap.`,
    {
      t: 'refs',
      items: [
        { title: 'CWE-778: Insufficient Logging', url: 'https://cwe.mitre.org/data/definitions/778.html' },
        {
          title: 'CWE-532: Insertion of Sensitive Information into Log File',
          url: 'https://cwe.mitre.org/data/definitions/532.html',
        },
        { title: 'CWE-779: Logging of Excessive Data', url: 'https://cwe.mitre.org/data/definitions/779.html' },
        {
          title: 'NIST SP 800-92: Guide to Computer Security Log Management',
          url: 'https://csrc.nist.gov/publications/sp800',
          note: 'Written for enterprise systems; the sections on what to log and on protecting log integrity carry over.',
        },
        {
          title: 'NISTIR 8259A: IoT Device Cybersecurity Capability Core Baseline',
          url: 'https://csrc.nist.gov/publications',
          note: 'Lists cybersecurity state awareness as a baseline device capability.',
        },
        {
          title: 'ETSI EN 303 645: Cyber Security for Consumer Internet of Things: Baseline Requirements',
          url: 'https://www.etsi.org/',
          note: 'Includes a provision on examining telemetry for security anomalies.',
        },
        {
          title: 'RFC 5848: Signed Syslog Messages',
          url: 'https://www.rfc-editor.org/rfc/rfc5848',
          note: 'An example of a published design for detecting missing and altered log messages.',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A device reads its reset-cause register at boot and logs the result, but never clears the register. After a year in the field, most units log "brown-out + watchdog + software reset" at every boot. Why?',
      kind: 'arch',
      choices: [
        {
          t: 'On most parts the cause flags accumulate until firmware clears them',
          ok: true,
          why: 'Each new reset sets its own flag and leaves earlier ones set, so the register reports every cause since it was last cleared. Read it early, then clear it.',
        },
        {
          t: 'The units really do suffer all three kinds of reset at every single boot, because one reset triggers the others',
          why: 'One reset has one cause. A register showing several at once is reporting history, which points at how the firmware handles the register.',
        },
        {
          t: 'Flash wear has corrupted the log region, because reset records are written too often',
          why: 'Worn flash produces records that fail their checks, not a consistent and plausible combination of flags on every unit.',
        },
        {
          t: 'The watchdog always fires during startup, because the log write takes too long',
          why: 'That would add a watchdog flag but would not explain a brown-out flag appearing on every boot of every unit.',
        },
      ],
    },
    {
      q: 'Which field lets an investigator put records from different boots into the correct order on a device with no real-time clock?',
      kind: 'concept',
      choices: [
        {
          t: 'A sequence number that is never reset',
          ok: true,
          why: 'It counts every record ever written, so it orders records across reboots and exposes a missing record as a gap, with no clock involved.',
        },
        {
          t: 'The uptime in seconds, because it increases monotonically',
          why: 'Uptime restarts from zero at every boot, so two records from different boots cannot be compared by it alone.',
        },
        {
          t: 'The wall-clock timestamp, because calendar time is the only real ordering',
          why: 'Without an RTC the wall clock is unset or set from outside, and can be wrong or manipulated; it cannot be the basis for order.',
        },
        {
          t: 'The event code, because boot events always come first',
          why: 'The code says what happened. It carries no information about which of two boots came earlier.',
        },
      ],
    },
    {
      q: 'A log region is 32 KiB (eight 4 KiB sectors) and holds 16-byte records. The flash is rated for 100,000 erase cycles per sector. Roughly how many records can be written before the first sector reaches its rated limit, assuming the ring erases each sector once per pass?',
      kind: 'circuit',
      choices: [
        {
          t: 'About 205 million',
          ok: true,
          why: 'A sector holds 256 records and the region 2,048. One pass erases each sector once, so 100,000 passes × 2,048 records ≈ 205 million.',
        },
        {
          t: 'About 100,000, because each record write uses one erase cycle',
          why: 'Programming a record only clears bits in an already-erased sector. An erase happens once per sector per pass, after hundreds of records.',
        },
        {
          t: 'About 25.6 million, because only one sector at a time takes the wear',
          why: 'That is 100,000 × 256, the figure for a log confined to a single sector. A ring spreads erases evenly across all eight.',
        },
        {
          t: 'About 800,000, because there are eight sectors of 100,000 cycles',
          why: 'That counts erase operations available, not records. Each erase makes room for a whole sector of records.',
        },
      ],
    },
    {
      q: 'Which of these record designs should be rejected in review?',
      code: `A  AUTH_FAIL    iface=2  account=1
B  UPDATE_RESULT  offered=0x020401  result=3
C  PROVISION    ssid_len=11  psk="correct-horse-9"
D  CONFIG       setting=14  iface=1`,
      kind: 'security',
      choices: [
        {
          t: 'C, because it stores a credential in the log',
          ok: true,
          why: 'A passphrase in a log is exposed to everyone and every system that handles logs (CWE-532). Record that provisioning happened and through which interface.',
        },
        {
          t: 'A, because recording the account id helps an attacker enumerate accounts',
          why: 'An account id from a fixed table is not a secret, and without it the investigator cannot tell which account was being guessed.',
        },
        {
          t: 'B, because firmware version numbers must be kept confidential',
          why: 'The offered version is exactly what reveals a downgrade attempt, and release versions are not secrets.',
        },
        {
          t: 'D, because configuration changes are routine and waste flash',
          why: 'Changes to server addresses, update sources and trust settings are how a genuine image is made to misbehave. They are rare and worth the bytes.',
        },
      ],
    },
    {
      q: 'A product protects its log with a MAC chain. The MAC key is stored in the same flash as the application and is readable by application code. Which adversary does this design still defeat?',
      kind: 'security',
      choices: [
        {
          t: 'Someone who edits the log region with an external programmer without extracting the key',
          ok: true,
          why: 'They cannot compute valid chain values for altered records. Code running on the device, or anyone who also reads out the key, can.',
        },
        {
          t: 'Malicious code running in the application, because the MAC is cryptographically strong',
          why: 'The strength of the MAC is irrelevant when the forger can call it with the real key, which application code here can.',
        },
        {
          t: 'Anyone at all, because a chained MAC makes the log immutable',
          why: 'A chain makes changes detectable to someone who holds a trusted reference. It does not physically prevent writes or key use.',
        },
        {
          t: 'Nobody, because a MAC with a key on the same device is equivalent to a CRC',
          why: 'A CRC can be recomputed by anyone with the algorithm. A MAC needs the key, which is a real obstacle to an edit made from outside.',
        },
      ],
    },
    {
      q: 'Why does a rate limiter for log events write a "suppressed, count = N" record instead of silently dropping the excess?',
      kind: 'concept',
      choices: [
        {
          t: 'So the log still states how much activity occurred',
          ok: true,
          why: 'The number of attempts is evidence. Dropping silently would make a 60,000-attempt flood look like five isolated failures.',
        },
        {
          t: 'So that the sequence numbers stay consecutive, because dropped events would otherwise leave gaps',
          why: 'Dropped events never receive a sequence number, so no gap arises. The summary exists for its content.',
        },
        {
          t: 'So that the attacker is told the device has noticed, which deters further attempts',
          why: 'The log is not shown to the party causing the events, and deterrence is not its purpose.',
        },
        {
          t: 'Because flash can only be programmed in whole records, so something must be written per event',
          why: 'Nothing obliges the firmware to write for each event; counting in RAM is exactly what avoids the wear.',
        },
      ],
    },
    {
      q: 'A team wants high-value records (boot, update, configuration change) to survive a sustained flood of login failures lasting a week. Which design achieves that on the device itself?',
      kind: 'arch',
      choices: [
        {
          t: 'A separate ring for the high-value classes',
          ok: true,
          why: 'Records in a different region cannot be evicted by any number of writes to the noisy class. Rate limiting only stretches the time a shared ring survives.',
        },
        {
          t: 'A larger single ring, because more capacity means the flood can never wrap it',
          why: 'Capacity divided by an attacker-influenced rate is still a finite time; a week of flooding wraps any practical size.',
        },
        {
          t: 'A stronger MAC on each record, because integrity protection prevents overwriting',
          why: 'The firmware itself overwrites old records as designed. A MAC detects alteration and has no effect on eviction.',
        },
        {
          t: 'Logging the failures at a lower severity level, so that they are stored after the others',
          why: 'A severity label changes nothing about which slot the next record goes into unless the classes are physically stored apart.',
        },
      ],
    },
    {
      q: 'A server stores, for each device, the highest sequence number and chain value it has received. A device later reports a log whose highest sequence number is *lower* than the stored one. What is the sound first conclusion?',
      kind: 'security',
      choices: [
        {
          t: 'The log or the device state was replaced or rolled back, and needs investigating',
          ok: true,
          why: 'A counter that only increases cannot legitimately decrease. Causes include a restored flash image, a swapped board, a re-provisioned unit or a deliberate rewrite.',
        },
        {
          t: 'The ring buffer wrapped, because wrapping restarts numbering from the oldest slot',
          why: 'Wrapping reuses storage slots while the sequence number keeps counting upward, so wrap never lowers it.',
        },
        {
          t: 'The device rebooted, because the sequence number restarts on each boot',
          why: 'Uptime restarts at boot. The sequence number is recovered from flash precisely so that it continues.',
        },
        {
          t: 'Nothing can be concluded, because sequence numbers are not security data',
          why: 'A monotonic counter observed by an independent party is one of the few rollback detectors that needs no cryptography.',
        },
      ],
    },
  ],
} satisfies Lesson;
