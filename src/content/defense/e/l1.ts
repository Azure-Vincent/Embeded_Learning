import { code, OWN } from './util.ts';
import { EVLOG_C } from './src.ts';
import type { Lesson } from '../../../core/types.ts';

export default {
  id: 'def-e-logging-telemetry',
  title: 'Security logging and telemetry on constrained devices',
  minutes: 55,
  summary:
    `What you'll need to know about a device after something has gone wrong, which events are worth a few bytes of flash, how to design a record that survives resets and power loss, and how to stop an attacker from erasing or forging the history.`,
  skills: ['def-e-event-selection', 'def-e-log-design', 'def-e-log-protect'],
  blocks: [
    `## Why a device needs a security event log

Start with a device that has come back from the field. A door controller is returned with the complaint that it unlocked by itself on a known day. On the bench it boots, runs the released firmware version and operates the lock normally. What happened to it?

There are several candidates:

- a brown-out that reset the MCU while the relay was energised,
- a watchdog reset caused by a firmware defect,
- a guessed service PIN,
- a firmware update that was started and failed,
- a debug probe attached after the enclosure was opened.

Each one leads to a different action: a hardware fix, a firmware fix, a credential change across the fleet, or a call to the customer's security staff. At the moment of the event, the device had the information to tell these apart. It recorded nothing, so afterwards you can't separate them.

That's the gap **security logging** fills. On a constrained device it means writing a small, persistent record of each event that changes or tests the device's security state, such as a reset, a failed login or an update attempt. The record is read after something has gone wrong, by someone who wasn't there, to work out what happened and in what order. A device without it can't distinguish causes that look the same afterwards. CWE-778 (Insufficient Logging) names this weakness.

Most embedded products are in the door controller's position, and the reasons are ordinary ones:

- Flash is small and wears out, so teams are reluctant to spend it on records that are almost never read.
- The debug \`printf\` output that developers relied on goes to a UART that is disconnected or disabled in production (the debug-port lesson in Embedded Security explains why it should be).
- There's no battery-backed clock, so "when" seems impossible to answer.
- Logging has no customer-visible feature attached to it, so it loses every schedule argument until the first incident.

It takes only a small amount of recording to reconstruct a timeline, and this lesson covers that amount.

## What you need to know afterwards

A [[Security event log]] is a persistent, ordered record of the events that change or test the device's security state. It's a different thing from a debug trace. A debug trace explains *how the code ran* to the person who wrote it. A security log is written for someone who wasn't there, and it answers four questions for them:

1. **What happened?** An event from a fixed, documented list.
2. **In what order?** So that you can separate cause from effect.
3. **Roughly when?** So that you can match it to events outside the device: a site visit, a network alarm, a power cut.
4. **Can this record be believed?** So that your conclusions rest on something an attacker couldn't quietly edit.

There's a related practice you'll also meet, called [[Telemetry]]. It means sending health and state measurements off the device on a schedule: firmware version, reset counts, free heap, link quality. The difference is that logs record discrete events, while telemetry samples state. A fleet operator needs both, and the next lesson uses telemetry to spot devices that behave differently from their peers.

## Which events are worth recording

Every record costs flash endurance, so you have to choose the list deliberately instead of letting it grow. Here's a useful test for each candidate: *if this event were missing from the log, which question in an investigation could no longer be answered?*

| Event | Why you need it as a defender | Typical compact argument |
|---|---|---|
| **Boot, with [[Reset cause]]** | It separates power-on, brown-out, watchdog, software reset and fault. A change in the reset pattern is often the first sign of trouble. A brown-out at the exact moment a check should have run is also what a supply-glitch attempt looks like (see the fault-injection lesson in Embedded Security). | reset cause code, active image slot, firmware version |
| **Image verification failure** | Something tried to boot or install code that didn't verify. | stage, error code |
| **Update attempt and result** | The start, the version offered, the verification outcome, the version check against the rollback floor, and the final result. An update is the legitimate way to change all the code, which also makes it the most valuable path to abuse. | offered version, result code |
| **Authentication failure and success** | Failures show guessing. A success right after many failures shows guessing that worked. Record which interface and which account, never what was typed. | interface id, account id |
| **Debug-port or tamper event** | Debug authentication attempts, the enclosure switch, tamper pins, and option bytes or lifecycle state found changed at boot. | source id |
| **Configuration change** | Which setting changed, and through which interface. Server addresses, update sources, trusted certificates and feature flags are how an attacker makes a legitimate image misbehave. | setting id |
| **Watchdog reset** | A liveness failure: a defect, resource exhaustion, or an attacker's code that crashed. | task or stage id if known |
| **Fault handler entry** | HardFault, MemManage, panic. A memory-corruption attempt that misses usually ends here. Store the fault address and status so you can match them to the map file, as in the post-mortem lesson in Hardware Debugging. | faulting PC, fault status |
| **Log housekeeping** | Log cleared, export succeeded or failed, records suppressed by rate limiting. The log has to account for its own gaps. | count |

Some things *don't* belong in this log: periodic "still alive" lines, sensor readings, protocol traces, and anything written per packet. Those are telemetry or debug data. Put them here and they'd wear the flash and bury the dozen records that matter.

## How the raw material appears on real hardware

You now have a list of events. The next question is where the device gets the facts to record, and where it puts them. There are four pieces: the reset cause, fault information, time and storage.

### Reset cause

Almost every MCU latches the reason it last reset, in a register that survives the reset itself. The name and layout are vendor-specific:

- Nordic nRF52 parts have a \`RESETREAS\` register in the power peripheral.
- Many STM32 families keep reset flags in a reset-and-clock-control status register whose name varies by family.
- ESP-IDF wraps the chip registers in \`esp_reset_reason()\`.

Three practical rules apply everywhere. First, read the register as early as possible in startup. Second, **clear it after reading**. On most parts the flags accumulate until they're cleared, so an uncleared register reports last month's brown-out together with today's watchdog. Third, check the reference manual for which causes the part can really distinguish.

### Fault information

On Cortex-M, the fault status and fault address registers describe what went wrong, and the exception stack frame holds the program counter. You'd like to log all of that, but the fault handler is running in a corrupted context and can't safely do a slow flash write.

The usual pattern works around this in three steps. The handler stores a few words in a RAM region that isn't initialised at startup (a "no-init" section). Then it resets. The next boot finds those words and turns them into a log record.

### Time

A device without a battery-backed RTC has no idea what the date is at boot. What it always has is a tick count since reset. That's enough to order events within one boot and measure the gaps between them.

### Storage

When you program flash memory, you can only change bits from 1 to 0. To get 1s back you have to erase a whole sector (commonly 4 KiB on SPI NOR, larger on some internal flash). Each sector tolerates a limited number of erase cycles, and the datasheet gives the number.

That shapes how a log is stored. You write it as an append-only sequence within a sector, and you discard old data a sector at a time.

Some devices already have a file system or key-value store with [[Wear levelling]] (for example NVS in ESP-IDF or the settings subsystems of Zephyr). The log can sit on top of that, but check two things first: how that layer behaves on power loss, and how many physical writes one logical write costs.

## Designing the record

A record needs to be small and fixed-size. It also needs to be self-describing enough that you can parse it without the firmware that wrote it.

| Field | Purpose | Notes |
|---|---|---|
| **Sequence number** | A count of every record ever written. It gives a total order across reboots and makes a missing record show up as a gap. | Must never reset. Recover it at boot by scanning for the highest stored value. 32 bits is plenty: at one record per second it lasts 136 years. |
| **Boot counter** | Which boot this record belongs to. | Incremented once per boot and stored persistently. |
| **Uptime** | Seconds (or ticks) since this boot. | Monotonic within a boot, and needs no trusted clock. |
| **Wall-clock time, with a flag** | Optional. Lets a person match the record to the outside world. | Store it only with a flag saying whether the clock had been set, and from what source. |
| **Event code** | An entry in a fixed table kept under version control with the firmware. | One byte. Never free text. |
| **Arguments** | A few bytes of context: interface id, error code, version. | Fixed width. An id, never a string. |
| **Integrity value** | Links the record to the one before it, so that an alteration can be detected. | Covered below. |

### What to do without trusted time

"When did this happen?" sounds like one question, but on a device with no trusted clock it helps to treat time as three separate claims, each with a different strength:

- **Order** comes from the sequence number. It's the only claim the device can make entirely by itself, so sort by it when you analyse a log.
- **Elapsed time within a boot** comes from uptime. It's as good as the device's oscillator.
- **Calendar time** comes from outside: an RTC that may have lost power, a network time source, or a phone app. Record it when you have it, flag where it came from, and expect it to be wrong sometimes.

Calendar time needs one more caution. If the time source isn't authenticated, an attacker on the network path can set the device's clock. So read a wall-clock timestamp as a statement of what the device was told. It isn't evidence of when something happened.

The strongest calendar anchor usually isn't on the device at all. When the device exports its log, the **server records its own receive time** next to the highest sequence number it received. From there you can date any record by counting uptime backwards or forwards from an anchored record in the same boot. The example below does that for one record.`,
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
        `Ordering by sequence number, and dating a record that had no clock from a later anchor in the same boot. The date is only as trustworthy as the phone app that supplied it.`,
    },
    `## Storage: wear, ring buffers and power loss

### Working out the wear budget

Work out the wear budget before you choose a record rate. Let's do it for one set of numbers: a 64 KiB log region made of sixteen 4 KiB sectors, 20-byte records, and a part whose datasheet promises 100,000 erase cycles per sector (a common figure for SPI NOR; use your part's number).

1. A 4 KiB sector holds 204 whole records of 20 bytes.
2. Sixteen sectors hold 16 × 204 = 3,264 records.
3. Each sector is erased once per full pass around the region, so one pass of 3,264 records costs each sector one erase cycle.
4. The region can therefore take about 100,000 × 3,264 ≈ 326 million records before the first sector reaches its rated limit.

How long is 326 million records? At one record per minute it's centuries. At 100 records per second, which is what a careless "log every failed packet" produces under a flood, it's under 38 days.

So endurance is rarely a problem for a well-chosen event list. It quickly becomes one when an attacker controls the event rate.

### How the ring is laid out

A [[Ring buffer]] in flash works sector by sector. You append records to the current sector. When it's full, you erase the oldest sector and continue there. The newest data overwrites the oldest, and the log never fills up.

Two consequences of that matter for security:

- The log's reach into the past is bounded by *record count*, not by time. Whoever controls the event rate controls how far back the history goes.
- Erasing a sector removes a block of records at once, so the integrity scheme has to cope with the oldest part of the chain disappearing legitimately.

### Staying safe when power fails

Power can fail between any two byte writes. The log must never be left in a state that the next boot misreads. These are the standard measures:

- Write the record body first and a small validity marker or checksum last. A record without its marker is a **torn write**, meaning the write was cut off partway. Skip it, and write a "torn record found" event.
- Never update a record in place. Counters that have to change (the boot counter, the sequence number) are recovered by scanning, or kept in a separate wear-levelled store.
- Erase the next sector *before* you need it, while the current one still has room. That way a power failure during the erase doesn't lose the newest records.
- At boot, find the head by scanning for the highest valid sequence number. Don't trust a stored pointer.

## Protecting the log

### Never log secrets

A log is designed to be read by more people and more systems than the data it describes. Assume that anything you write to it will reach a support engineer's laptop, a ticket attachment and a cloud bucket. CWE-532 covers what happens when credentials end up there.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Logging what the user typed on a failed login',
      md: `It looks helpful for support: "AUTH_FAIL pin=4827". Think about what a wrong PIN usually is, though. Most often it's the right PIN with one digit mistyped, or the user's PIN for a different product. So the log ends up holding near-copies of real credentials in plain text, in a region that gets read out for every support case.

The same goes for session tokens, Wi-Fi passphrases received during provisioning, key material in "verification failed" dumps, and whole received frames.

Record *that* authentication failed, on which interface and for which account id. Nothing an attacker could replay belongs in an argument field.`,
    },
    `### Make truncation and tampering detectable

An attacker who gains code execution or physical access to the flash wants to remove the records of how they got in. You can't always prevent that. What you can do is make it **visible**.

The tool for this is a [[Hash chain]]. Each record stores a value computed over its own fields *and the previous record's value*:

\`chain[n] = F(chain[n-1], fields of record n)\`

Let's see what that buys you. Change any field of any record and its value changes, so it no longer matches what the next record was computed from. Remove a record from the middle and the link breaks at that point. The sequence number makes the gap explicit as well.

How much protection you get depends on what \`F\` is, because that decides who can cheat:

- If \`F\` is a plain hash or checksum, anyone who can write the log can recompute the whole chain after editing it. The chain then only detects accidents and unsophisticated edits.
- If \`F\` is a [[MAC]] (a keyed integrity function) under a key the attacker doesn't have, edits can't be re-sealed. This protects against someone who rewrites the flash chip from outside. It does **not** protect against code running on the device with access to the same key, because that code can compute valid values for whatever history it likes.
- Truncation of the *newest* records is the hardest case. A log that ends earlier than it should is still a valid chain. The defence is a copy of the latest chain value somewhere the attacker can't reach.

That last case is why the third measure, export, matters most.

### Export over an authenticated channel

Send records, or at least the newest sequence number and chain value, to a server at intervals and immediately after high-value events. Use the authenticated, encrypted channel the product already has (the TLS and message-authentication material from Embedded Security applies unchanged), and have the server store its own receive time.

Once a record has been exported, three things are true:

- A record the server holds can't be erased by anything that happens to the device.
- If the device later presents a log whose chain doesn't pass through the value the server stored, the log was rewritten.
- If the device stops exporting, that silence is itself a signal.

Export still leaves the stretch between two exports resting on the device alone. Some devices have an isolated environment (a secure element, a TrustZone secure-world service or a separate security MCU). Keeping the MAC key or the latest chain value there narrows that same-device gap.

There's also a more specialised technique. It evolves the key forward after every record and erases the old key, so that code which takes over the device later can't forge records written earlier. If your threat model needs that, use a published, reviewed construction instead of inventing one.`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Where does the integrity value come from?',
      md: `You have three options, in increasing order of cost and strength.

**Plain CRC or hash chain:** costs almost nothing, detects torn writes and casual edits, and stops nobody who can run code. It's adequate only as power-loss protection.

**MAC chain with a device key in normal flash:** stops edits made with an external programmer by someone who hasn't also extracted the key. It's a reasonable choice when the realistic adversary is a returned-unit fraud or a curious owner.

**MAC key or chain head held in an isolated environment, plus regular export:** the device can't rewrite what the server has already seen, and normal-world code can't forge new links. Choose this when the log is meant to be evidence after a compromise of the application.

Choose from the threat model, and write down which adversary the log is expected to survive and which it isn't. Whichever you pick, export is what turns "tamper-evident on the device" into "tamper-evident to you".`,
    },
    `## Rate limiting event classes an attacker can trigger

A ring buffer forgets the oldest record for every new one it writes. Now suppose each failed login writes a record, and an attacker can cause fifty failures a second. A few minutes of noise pushes the record of *how they first got access* out of the log, and wears the flash while doing it. So logging more isn't safer when someone else controls the event rate.

The usual tool is a [[Token bucket]] for each event class. Each class may write a small burst of records immediately, then one more per refill period. Events that arrive when there's no token are **counted, not stored**. The next record of that class is then preceded by a summary record saying how many were left out.

The summary carries real evidence. An investigator needs to know that 58,996 failures happened in that minute, even though only five records describe them.

Rate limiting alone only slows the loss. Two structural measures finish the job:

- **Separate rings by value.** Keep rare, high-value events (boot, update, verification failure, configuration change) in their own region, so that a noisy class can't evict them at any rate.
- **Export before overwrite.** If records leave the device faster than the ring wraps, the wrap loses nothing.

## Worked example: a ring log with a sequence number and a chained integrity value

The listing below puts the whole design into one file you can read. It's a complete RAM-based model: fixed-size records, a ring that overwrites the oldest entry, a sequence number, a chained integrity value, per-code rate limiting with a summary record, and a verifier.

It was compiled with \`gcc -Wall -Wextra -std=c11\` and run on the host with a test program (also under AddressSanitizer and UBSan). The tests cover wrap-around, an altered argument, an altered event code, a removed middle record, a removed newest record and a 100,000-event flood.

**The integrity function in this listing is a placeholder and is not cryptographic.** \`fnv1a32\` is the public 32-bit FNV-1a hash, checked in the tests against its published vectors for the empty string, \`"a"\` and \`"foobar"\`. It has no key and is 32 bits wide, so anyone can recompute it and collisions are easy to find. It's here so that the chaining logic can be compiled and tested without a crypto library.

Production code must replace \`evlog_link()\` with a vetted MAC (HMAC-SHA-256 or AES-CMAC from a maintained library or the chip's secure services) and store a tag of adequate length. The flash layer (sector erase, validity markers, head recovery by scanning) is also left out.`,
    code(EVLOG_C, 'host-tested', {
      caption:
        'evlog.c: a ring-buffer event log with a sequence number, a chained integrity value and rate limiting. Only the logic has been tested, and only on the host. FNV-1a is a non-cryptographic placeholder for a MAC, and nothing here was run on a microcontroller or against real flash.',
      explain: [
        {
          lines: '13-21',
          md: 'This is one record, and it takes 20 bytes on a 32-bit ABI. `seq` orders everything. `boot_count` plus `uptime_s` date the record without a trusted clock. `code` and `arg` are an id and a compact number, never text.',
        },
        {
          lines: '28-29',
          md: '`anchor` is the chain value that the oldest surviving record was linked to. Once the ring has overwritten a record, the chain no longer starts at a fixed constant, so the verifier needs to be given this starting point. In flash you would store it at the head of each sector.',
        },
        {
          lines: '36-46',
          md: 'This is the placeholder. A real implementation calls a MAC here with a device key, and the logic around it stays the same.',
        },
        {
          lines: '54-65',
          md: "The fields are serialised byte by byte in a fixed order before hashing. Why not hash the struct directly? That would include padding bytes and depend on the compiler and the processor's byte order, so a server couldn't recompute the value.",
        },
        {
          lines: '80-82',
          md: "Before a full ring overwrites its oldest slot, that record's chain value becomes the new anchor. That keeps the remaining records verifiable.",
        },
        {
          lines: '85-88',
          md: 'The new record is linked to `last_chain`. If you export only one value, export `last_chain`: a server that holds it can detect any later rewrite of the records that led up to it.',
        },
        {
          lines: '98-105',
          md: 'This is the token refill, and uptime drives it. Each event code regains one token per 60 s, up to a burst of four.',
        },
        {
          lines: '106-111',
          md: "When there's no token, the event is counted and dropped. Nothing is written to the ring, so a flood costs no history and no flash wear.",
        },
        {
          lines: '113-116',
          md: 'When the class is allowed to write again, a summary record goes first. It carries the code and the number of suppressed events.',
        },
        {
          lines: '142-147',
          md: "Verification checks two independent things. The sequence numbers must be consecutive, and each stored chain value must follow from the previous one and the record's fields.",
        },
        {
          lines: '150',
          md: "The final comparison catches a removed newest record, but only while `last_chain` itself is out of the attacker's reach. The test program shows that rewriting `last_chain` hides the truncation, and that's the reason to export it.",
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
          why: `A chain that ends three records earlier is still a correct chain, so the device has nothing to object to. To detect the deletion you need an independent copy of where the chain should end: an exported value, or one held in an isolated environment.`,
        },
        {
          t: 'Yes, because removing any record breaks the MAC of the record after it',
          why: `That's true for a record removed from the middle. The newest records have nothing after them whose value depends on them.`,
        },
        {
          t: 'Yes, because the sequence numbers will show a gap of three',
          why: `A gap needs a record on both sides of it. After truncation the log ends at a lower number, and that looks the same as a device that has written fewer records.`,
        },
        {
          t: 'No, and nothing can detect it, because a MAC chain only protects against edits',
          why: `Something can. If an end-of-chain value is stored off the device, together with the sequence number it belongs to, a shortened log shows up the next time the two are compared.`,
        },
      ],
      reveal: `Tamper evidence inside one storage device has an edge, and the edge is the end of the log. Everything before the last exported or isolated chain value is protected. Everything after it rests on the device alone. That's an argument for exporting immediately after high-value events instead of once a day.`,
    },
    {
      t: 'exercise',
      prompt: `A gateway keeps 3,200 records in a single ring. Each failed login on its local web interface writes one record, and the interface can process 50 login attempts per second.

**(a)** With no rate limiting, how many seconds of flooding are needed to overwrite every older record?

**(b)** The team adds a token bucket that, during a sustained flood, lets the login-failure class write 2 records per minute (one event record and one summary record). How many **hours** of flooding are now needed to overwrite the whole ring? Enter the answer to (b), to one decimal place.`,
      hints: [
        `The ring forgets one old record for every record written. How many records have to be written to replace all 3,200?`,
        `For (a), you have 3,200 records to write at 50 records per second.`,
        `For (b), 3,200 records at 2 records per minute gives you a number of minutes. Convert that to hours.`,
      ],
      answer: { type: 'number', value: 26.7, tol: 0.1, unit: 'h' },
      solution: `**(a)** The ring holds 3,200 records and the flood writes 50 per second, so 3,200 ÷ 50 = **64 seconds**. About one minute of noise erases the record of how the attacker first got in. It also writes 3,200 records' worth of flash wear per minute for as long as it continues.

**(b)** Now only 2 records per minute get through, so 3,200 ÷ 2 = 1,600 minutes. Divide by 60 and you get **26.7 hours**.

The limiter turned a one-minute erasure into a day-long one, and the summary records still state how many attempts were made. It didn't make the history permanent, though.

This is where the other two measures come in. If the device exports its log at least once a day, nothing is lost. If boot, update and configuration records live in their own ring, the flood can't reach them at all. Rate limiting buys the time that export and separation then use.`,
    },
    {
      t: 'callout',
      kind: 'security',
      md:
        OWN +
        ` When you test your own log's flood behaviour, do it against your own device on an isolated bench network.`,
    },
    `## Verifying the logging design

A log that has never been read back under test will fail the first time you need it. Put these checks in the test plan:

- **Each event fires.** For every entry in the event table, a test causes the event and checks the record and its arguments. Causing it means things like pulling the supply down through the brown-out threshold on a bench unit, not feeding the watchdog, or offering an update with a bad signature.
- **Power-loss sweep.** In a host build with a simulated flash, cut "power" after every individual byte write of an append and a sector erase, then reboot. Check that the log parses, the sequence continues and at most the record being written is lost.
- **Wrap.** Fill the ring several times and verify the chain from the anchor.
- **Tamper tests.** Flip one bit in a stored record, remove a record, truncate the end. Confirm which of these the device detects alone and which need the server's copy, and document the difference.
- **Flood.** Drive each externally triggerable event at its maximum rate. Measure the records written per minute and the oldest surviving sequence number.
- **Secrets review.** Read the argument of every event in the table and ask whether an attacker could use it. Grep exported logs from a test run for the test credentials.
- **Decode without the device.** Write a script that parses a raw flash image of the log region, using only the documented format. That script is what an investigator will use in the incident-response lesson.

## A harder problem: logging on a sleeping sensor node

Here's a design problem to work through on paper. You're given a battery-powered sensor node that wakes every 15 minutes, takes a reading, transmits it over a low-power radio, and sleeps. It has 16 KiB of flash available for logging, no RTC battery, and a radio budget that allows about 30 bytes of extra payload per transmission. Its only inbound interface is the radio.

Design its security logging. You have four decisions to make:

- which six events you would record, and what argument each carries;
- how records are ordered and dated when the node loses all state except flash across a battery change;
- what goes into the 30 bytes so that the server can detect a rewritten or truncated log;
- what the server should conclude when a node's reported sequence number goes *down*.

Then state one attack your design doesn't detect, and what it would cost to close that gap.`,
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
          why: `Each new reset sets its own flag and leaves the earlier ones set, so the register reports every cause since it was last cleared. That's why you read it early and then clear it.`,
        },
        {
          t: 'The units really do suffer all three kinds of reset at every single boot, because one reset triggers the others',
          why: `One reset has one cause. If the register shows several at once, it's reporting history, and that points at how the firmware handles the register.`,
        },
        {
          t: 'Flash wear has corrupted the log region, because reset records are written too often',
          why: `Worn flash gives you records that fail their checks. It doesn't give you the same plausible combination of flags on every unit.`,
        },
        {
          t: 'The watchdog always fires during startup, because the log write takes too long',
          why: `That would add a watchdog flag, but it wouldn't explain why a brown-out flag appears on every boot of every unit.`,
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
          why: `It counts every record ever written, so it puts records in order across reboots and shows a missing record as a gap. No clock is involved.`,
        },
        {
          t: 'The uptime in seconds, because it increases monotonically',
          why: `Uptime restarts from zero at every boot, so it can't by itself tell you which of two records from different boots came first.`,
        },
        {
          t: 'The wall-clock timestamp, because calendar time is the only real ordering',
          why: `Without an RTC the wall clock is either unset or set from outside, so it can be wrong or manipulated. You can't base the order on it.`,
        },
        {
          t: 'The event code, because boot events always come first',
          why: `The code tells you what happened. It says nothing about which of two boots came earlier.`,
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
          why: `A 4 KiB sector holds 256 records of 16 bytes, and eight sectors hold 2,048. One pass around the ring erases each sector once, so you get 100,000 passes × 2,048 records ≈ 205 million.`,
        },
        {
          t: 'About 100,000, because each record write uses one erase cycle',
          why: `Programming a record only clears bits in a sector that's already erased. An erase happens once per sector per pass, after hundreds of records have been written.`,
        },
        {
          t: 'About 25.6 million, because only one sector at a time takes the wear',
          why: `That's 100,000 × 256, which is the figure for a log confined to a single sector. A ring spreads its erases evenly across all eight.`,
        },
        {
          t: 'About 800,000, because there are eight sectors of 100,000 cycles',
          why: `That counts the erase operations you have available. The question asks for records, and each erase makes room for a whole sector of them.`,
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
          why: `A passphrase in a log is exposed to every person and every system that handles logs (CWE-532). Record that provisioning happened and through which interface, and leave the passphrase out.`,
        },
        {
          t: 'A, because recording the account id helps an attacker enumerate accounts',
          why: `An account id from a fixed table isn't a secret, and without it an investigator can't tell which account was being guessed.`,
        },
        {
          t: 'B, because firmware version numbers must be kept confidential',
          why: `The offered version is the very thing that reveals a downgrade attempt, and release versions aren't secrets.`,
        },
        {
          t: 'D, because configuration changes are routine and waste flash',
          why: `Changes to server addresses, update sources and trust settings are how someone makes a genuine image misbehave. They're rare, and they're worth the bytes.`,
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
          why: `Without the key they can't compute valid chain values for the records they altered. Code running on the device can, and so can anyone who also reads out the key.`,
        },
        {
          t: 'Malicious code running in the application, because the MAC is cryptographically strong',
          why: `The strength of the MAC doesn't matter when the forger can call it with the real key, and application code here can.`,
        },
        {
          t: 'Anyone at all, because a chained MAC makes the log immutable',
          why: `A chain lets someone who holds a trusted reference detect changes. It doesn't physically prevent anyone from writing to the flash or using the key.`,
        },
        {
          t: 'Nobody, because a MAC with a key on the same device is equivalent to a CRC',
          why: `Anyone who knows the algorithm can recompute a CRC. A MAC needs the key as well, and that's a real obstacle to an edit made from outside.`,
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
          why: `The number of attempts is evidence. If the excess were dropped silently, a 60,000-attempt flood would look like five isolated failures.`,
        },
        {
          t: 'So that the sequence numbers stay consecutive, because dropped events would otherwise leave gaps',
          why: `Dropped events never get a sequence number, so there's no gap to fill. The summary is there for what it says.`,
        },
        {
          t: 'So that the attacker is told the device has noticed, which deters further attempts',
          why: `The log isn't shown to whoever is causing the events, and deterrence isn't what it's for.`,
        },
        {
          t: 'Because flash can only be programmed in whole records, so something must be written per event',
          why: `Nothing forces the firmware to write something for each event. Counting in RAM is how the limiter avoids the wear.`,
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
          why: `Records in a different region can't be evicted by writes to the noisy class, however many there are. Rate limiting only stretches the time a shared ring survives.`,
        },
        {
          t: 'A larger single ring, because more capacity means the flood can never wrap it',
          why: `Capacity divided by a rate the attacker influences is still a finite time. A week of flooding wraps a ring of any practical size.`,
        },
        {
          t: 'A stronger MAC on each record, because integrity protection prevents overwriting',
          why: `The firmware itself overwrites old records, as it was designed to. A MAC detects alteration, and it has no effect on eviction.`,
        },
        {
          t: 'Logging the failures at a lower severity level, so that they are stored after the others',
          why: `A severity label doesn't change which slot the next record goes into, unless the classes are physically stored apart.`,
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
          why: `A counter that only ever increases can't legitimately go down. Possible causes include a restored flash image, a swapped board, a re-provisioned unit or a deliberate rewrite.`,
        },
        {
          t: 'The ring buffer wrapped, because wrapping restarts numbering from the oldest slot',
          why: `Wrapping reuses storage slots, but the sequence number keeps counting upward, so a wrap never lowers it.`,
        },
        {
          t: 'The device rebooted, because the sequence number restarts on each boot',
          why: `Uptime is the field that restarts at boot. The sequence number is recovered from flash so that it carries on counting.`,
        },
        {
          t: 'Nothing can be concluded, because sequence numbers are not security data',
          why: `A counter that only increases, watched by an independent party, is one of the few rollback detectors that needs no cryptography.`,
        },
      ],
    },
  ],
} satisfies Lesson;
