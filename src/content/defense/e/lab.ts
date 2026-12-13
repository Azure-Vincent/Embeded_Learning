import { LOGCHECK_C } from './src.ts';
import type { Lab } from '../../../core/types.ts';

const FICTIONAL = `Tarn Hydrometrics, the RG-200 gateway, unit 0417, every address, date, log record and SHA-256 value in this lab are invented for the exercise. The digests are consistent within the lab but are not hashes of any real firmware; do not expect to reproduce them.`;

const ARCH = `                       river-gauge station (unattended kiosk)
  +-----------------------------------------------------------------------+
  |   level sensor --RS-485--> +---------------------------+               |
  |   rain gauge  --pulse----> |  RG-200 gateway, unit 0417 |              |
  |                            |  MCU (boot ROM, key hash   |--cellular--> fleet server
  |   station LAN switch <-ETH-|  in OTP) + 8 MiB SPI NOR   |   (TLS, device certificate)
  |     port 6: spare socket   |  LAN-SVC: service login on |              |
  |     inside the kiosk       |  the station LAN (password)|              |
  |                            +---------------------------+               |
  +-----------------------------------------------------------------------+

  Boot chain:  boot ROM --verifies--> bootloader 1.3.0 --verifies--> application in active slot
  Update:      application receives an image, checks its signature, writes the inactive slot,
               sets "pending"; bootloader verifies again and switches slot.
  Rollback:    bootloader 1.3.0 refuses images older than boot_cfg.min_version.
               Production programming leaves min_version = 0 (floor not in use).`;

const MANIFEST = `TARN HYDROMETRICS RG-200   RELEASE MANIFEST 2.4.1            *** FICTIONAL ***
flash: 8 MiB SPI NOR (0x800000 bytes)
hash:  SHA-256 over the whole region; bytes not used by the content are 0xFF

region      offset     size       content in a 2.4.1 unit            sha256
----------  ---------  ---------  ---------------------------------  ----------------------------------------------------------------
bootloader  0x000000   0x010000   bootloader 1.3.0                   f32dee76627b5f1d3549f7fbc7bb06bd9fd758f172f3f2206a0512e0894b3a54
boot_cfg    0x010000   0x010000   mutable: active slot, pending,     (no fixed hash)
                                  min_version, boot counter
app_a       0x020000   0x180000   application 2.4.1                  82b625385f1a3ed44db0b42c114aff5a33accc912601dd205c3372dd14d71e4a
app_b       0x1A0000   0x180000   application 2.3.0 (fallback copy)  f833604fb7d2cda24e7a5e6390d1be2bf38e7ca6ef3aea751566212214aa5619
config      0x320000   0x010000   mutable: settings                  (no fixed hash; per-unit baseline held by fleet server)
secrets     0x330000   0x004000   per unit, written once at          (per unit; recorded in provisioning database)
                                  provisioning: TLS device key and
                                  certificate, APN credential,
                                  log MAC key. Not encrypted.
reserved    0x334000   0x00C000   unused: all 0xFF                   (all 0xFF)
log         0x340000   0x040000   mutable: security event log        (no fixed hash)
data        0x380000   0x480000   mutable: stored measurements       (no fixed hash)

RELEASE ARCHIVE: application images (same region size and hashing rule)
version  sha256                                                            release note (extract)
-------  ----------------------------------------------------------------  ---------------------------------------------
2.4.1    82b625385f1a3ed44db0b42c114aff5a33accc912601dd205c3372dd14d71e4a  current
2.3.0    f833604fb7d2cda24e7a5e6390d1be2bf38e7ca6ef3aea751566212214aa5619
2.2.0    0ff251438acf4e711a58c5b1719b1631ab4a095302273032977f07c114873924  removes the factory diagnostic shell from LAN-SVC
2.1.0    58d14a9f4175b7fbe094e9e44e2df38ed30927c423bdb3280081e4ead49c7f1f  diagnostic shell on LAN-SVC after service login:
                                                                           read/write memory, read/write flash, edit log

PER-UNIT RECORDS FOR UNIT 0417
secrets region sha256 (provisioning database):  b117ad4f103b905fc991d87122fb10537e55e50ed73d2fa9f7c664e80d78ed73
config  region sha256 (fleet baseline, set 2027-01-14):  d129792c605477f0aa03a395f14db7b16f772a4c7023ac73477c38347cd46ca8`;

const READBACK = `IMAGE READ FROM UNIT 0417                                         *** FICTIONAL ***
file: rg200-0417-read1.bin   size: 8,388,608 bytes
sha256: aedc8f672fced07a27eeabad192351ffa0daaba2d8457a4beda5f490666373c5
read2 (second read, same method): identical sha256
method: SPI NOR read with an external programmer, gateway unpowered, by an authorised engineer

region      sha256 of region in the image / decoded content
----------  -----------------------------------------------------------------------------------
bootloader  f32dee76627b5f1d3549f7fbc7bb06bd9fd758f172f3f2206a0512e0894b3a54
boot_cfg    active_slot = B   pending = 0   min_version = 0   boot_count = 215
app_a       82b625385f1a3ed44db0b42c114aff5a33accc912601dd205c3372dd14d71e4a
app_b       58d14a9f4175b7fbe094e9e44e2df38ed30927c423bdb3280081e4ead49c7f1f
            signature block present; verifies with the product public key
config      c0f95c98a049bafcfe5f378d35d0d5c804baa88efc02637b76651a7352c4d416
            decoded and compared with the baseline, field by field:
              update.source    baseline: fleet                          image: local-upload
              upload.dest      baseline: fleet.tarn-hydro.example:8883  image: 198.51.100.23:8883
              lan_svc.enabled  baseline: true                           image: true
              all other fields identical
secrets     b117ad4f103b905fc991d87122fb10537e55e50ed73d2fa9f7c664e80d78ed73
reserved    all 0xFF
log         decoded below. 140 consecutive bytes inside the newest log sector read 0x00.
data        measurement records; last record stamped 2027-03-09 11:30; none after`;

const DEVLOG = `EVENT LOG, DEVICE COPY (decoded from the log region of the image)   *** FICTIONAL ***
Record: seq | boot | uptime_s | wall clock UTC, only if the clock was synchronised in that boot | event
MAC chain: verifies from the sector anchor through 4422. The link check FAILS at 4430.
           4431 to 4435 each verify against their predecessor.

 seq   boot  uptime_s  wall clock (UTC)       event
 4398  212         0   -                      BOOT reset=POWER_ON slot=A ver=2.4.1
 4399  212        41   2027-03-03 02:10:44    TIME_SYNC source=fleet
 4400  212     86441   2027-03-04 02:10:44    LOG_EXPORT ok upto=4399 dest=fleet trigger=daily
 4401 to 4404          (daily)                LOG_EXPORT ok dest=fleet trigger=daily   (four records)
 4405  212    518441   2027-03-09 02:10:44    LOG_EXPORT ok upto=4404 dest=fleet trigger=daily
 4406  212    551930   2027-03-09 11:28:53    AUTH_FAIL iface=LAN-SVC account=service src=10.20.0.57
 4407  212    551934   2027-03-09 11:28:57    AUTH_FAIL iface=LAN-SVC account=service src=10.20.0.57
 4408  212    551938   2027-03-09 11:29:01    AUTH_FAIL iface=LAN-SVC account=service src=10.20.0.57
 4409  212    551942   2027-03-09 11:29:05    AUTH_FAIL iface=LAN-SVC account=service src=10.20.0.57
 4410  212    552002   2027-03-09 11:30:05    SUPPRESSED code=AUTH_FAIL count=212
 4411  212    552002   2027-03-09 11:30:05    AUTH_FAIL iface=LAN-SVC account=service src=10.20.0.57
 4412  212    552062   2027-03-09 11:31:05    SUPPRESSED code=AUTH_FAIL count=239
 4413  212    552062   2027-03-09 11:31:05    AUTH_FAIL iface=LAN-SVC account=service src=10.20.0.57
 4414  212    552097   2027-03-09 11:31:40    AUTH_OK iface=LAN-SVC account=service src=10.20.0.57
 4415  212    552150   2027-03-09 11:32:33    CONFIG_CHANGE setting=update.source iface=LAN-SVC
 4416  212    552171   2027-03-09 11:32:54    UPDATE_BEGIN source=local-upload slot=B
 4417  212    552260   2027-03-09 11:34:23    UPDATE_VERIFY sig=ok offered=2.1.0 min_version=0
 4418  212    552262   2027-03-09 11:34:25    UPDATE_RESULT ok slot=B pending=1
 4419  212    552263   2027-03-09 11:34:26    LOG_EXPORT ok upto=4418 dest=fleet trigger=update
 4420  212    552270   2027-03-09 11:34:33    RESET_REQ reason=update
 4421  213         0   -                      BOOT reset=SOFTWARE slot=B ver=2.1.0
 4422  213        38   -                      NET_UP
       (no records with seq 4423 to 4429 exist in the image)
 4430  213      1912   -                      CONFIG_CHANGE setting=upload.dest iface=LAN-SVC
 4431  214         0   -                      BOOT reset=WATCHDOG slot=B ver=2.1.0
 4432  215         0   -                      BOOT reset=WATCHDOG slot=B ver=2.1.0
 4433  215        20   -                      DEBUG_SHELL_OPEN iface=LAN-SVC src=10.20.0.57
 4434  215        21   -                      LOG_EXPORT ok upto=4433 dest=custom trigger=debug-port
 4435  215      1385   -                      DEBUG_SHELL_CLOSE
 (end of log)

Export rules in all releases: daily; immediately after UPDATE_RESULT; immediately after
DEBUG_SHELL_OPEN. The LOG_EXPORT record is written after the export completes.`;

const OTHER = `RECORDS FROM OUTSIDE THE DEVICE                                    *** FICTIONAL ***
All times UTC. The fleet server and the station switch are synchronised to the same time source.

FLEET SERVER, unit 0417
  2027-03-09 02:10:45   export received, records up to 4404
  2027-03-09 11:34:27   export received, records up to 4418          (matches device copy)
  2027-03-09 11:36:10   export received, records 4419 to 4423:
                          4419, 4420   as in the device copy
                          4421  213   0   BOOT reset=SOFTWARE slot=B ver=2.1.0
                          4422  213  38   NET_UP
                          4423  213  44   DEBUG_SHELL_OPEN iface=LAN-SVC src=10.20.0.57
  2027-03-09 11:36:10   ALERT: unit 0417 reports application 2.1.0; accepted set is {2.4.1}
  2027-03-09 12:36:10   ALERT: unit 0417 silent for 60 minutes
  (nothing further received from unit 0417)

STATION LAN SWITCH
  2027-03-09 11:21:07   port 6 link up, new MAC address, DHCP lease 10.20.0.57
  2027-03-09 13:12:00   port 6 link down

SITE AND CUSTODY
  2027-03-08 to 03-09   no maintenance visit scheduled or recorded for this station
  2027-03-09 15:50      technician arrives; kiosk door lock found forced
  2027-03-09 16:05      technician photographs the gateway, unplugs its LAN cable, powers it off
  2027-03-10 09:30      gateway received at the lab in a sealed bag; flash imaged twice

PRODUCT FACTS (internal service manual)
  The LAN-SVC "service" account has the same password on every RG-200.
  410 RG-200 units are in the field. All carry bootloader 1.3.0 with min_version = 0.`;

const REPORT = `INCIDENT REPORT                                        Reference: ________  Date: ________
1. Summary            three or four sentences: what happened, to what, current state
2. Scope              units, sites and versions affected or possibly affected
3. Timeline           time (UTC) | source | observed / derived / assumed | event
4. Findings           region by region: matches what, differs how, what that implies
5. Root of trust      which evidence supports relying on it (or not); consequence for recovery
6. Containment        actions at device and fleet level, done and still to do, with owners
7. Restoration        path, image source, secrets replaced, verification performed
8. Unknowns           what the evidence cannot tell us, and what would
9. Recommendations    changes to product, pipeline, detection and preparation; each with an owner`;

export default {
  id: 'def-e-lab-investigate',
  title: 'Lab: investigate and recover a compromised device (paper and host exercise)',
  kind: 'Lab',
  minutes: 120,
  summary: `You work a complete incident on a fictional environmental-monitoring gateway, and all you have is the evidence. You'll compare a flash image with the release manifest, reconcile the device log with the server copy, build a timeline, judge the root of trust, and write the containment plan, the restoration plan and the incident report.`,
  skills: [
    'def-e-image-compare',
    'def-e-evidence',
    'def-e-rot-decision',
    'def-e-contain-restore',
    'def-e-incident-report',
    'def-e-fleet-signals',
  ],
  objectives: [
    `Compare a device flash image with a release manifest, one region at a time, and say what each match or difference implies.`,
    `Reconcile a device log with the server's copy, find the missing records, and date records that had no synchronised clock from an external anchor.`,
    `Build a timeline that labels each entry as observed, derived or assumed.`,
    `Decide from the evidence whether you can still rely on the root of trust, and choose the recovery path that follows from that.`,
    `Plan containment at device level and at fleet level, and plan a restoration that replaces every exposed secret.`,
    `Write a short incident report that keeps findings apart from unknowns and ends in tracked changes.`,
  ],
  hardware: ['None. Every piece of evidence is given in the lab text.'],
  software: [
    'A notebook or text editor for the evidence record, the timeline and the report.',
    'Optional, for step 3: a C compiler (GCC or Clang) to build a short log-consistency checker.',
  ],
  background: [
    `Here's the situation. Tarn Hydrometrics operates 410 RG-200 gateways at unattended river-gauge stations. Each gateway collects water-level and rainfall readings and sends them to the fleet server over a cellular link. The readings feed a regional flood-warning service.

On 9 March 2027 the fleet server raised two alerts for unit 0417. The first said it reported an application version outside the accepted set. The second said it had gone silent. A technician was sent, switched the gateway off and brought it to the lab.

You are the engineer assigned to the incident. Tarn Hydrometrics owns the gateway, and your manager has authorised the examination in writing. A colleague has already imaged the flash and decoded the regions. Their output, the release manifest and the records from the server and the station are in the **evidence pack** below.

Nobody is going to tell you what happened. You work it out from the evidence, in the order the incident-response lesson gave you: preserve, compare, build the timeline, judge the root of trust, contain, restore, report. Write your own answers before you open the walkthrough.`,
    { t: 'callout', kind: 'note', title: 'Fictional scenario', md: FICTIONAL },
    {
      t: 'callout',
      kind: 'security',
      md: `This lab practises the defender's side of an incident, on a device its operator owns. It describes what the intruder's actions looked like in the records, at the level you need to recognise them. It contains no procedure for gaining access to a device, and the practices in it apply only to equipment you own or are authorised in writing to examine.`,
    },
    `### What you need from earlier lessons

You'll lean on four sets of ideas. If any of them feels unfamiliar, go back to the lesson before you start.

- **From the logging lesson.** You order records by sequence number. Uptime dates records within a boot. The server's receive time is the calendar anchor you can trust. A chained integrity value shows where a log was altered, but code that holds the key can forge new links.
- **From the integrity-monitoring lesson.** A version outside the accepted set is a fleet signal, and so is silence. A genuine signed image isn't necessarily an acceptable one.
- **From the incident-response lesson.** A matching hash means "not modified", never "not read". You'll also need the root-of-trust table, containment at device and fleet level, and the rule that restoration replaces secrets.
- **From Embedded Security.** The secure update lesson's anti-rollback floor, and the key management lesson's warning about secrets shared across a fleet.`,
  ],
  diagram: [
    { t: 'ascii', text: ARCH, caption: `The station, and how the gateway boots and updates (fictional).` },
    `### Evidence pack

There are four exhibits. Keep them open while you work, because every step refers back to them.`,
    {
      t: 'ascii',
      text: MANIFEST,
      caption:
        'Exhibit A: the release manifest for 2.4.1, the release archive, and the per-unit records for unit 0417. The values are fictional.',
    },
    {
      t: 'ascii',
      text: READBACK,
      caption:
        'Exhibit B: what the image read from unit 0417 contains, one region at a time. The values are fictional.',
    },
    { t: 'ascii', text: DEVLOG, caption: 'Exhibit C: the event log, decoded from the device image. Fictional.' },
    {
      t: 'ascii',
      text: OTHER,
      caption: 'Exhibit D: records that were never on the device, plus some product facts. Fictional.',
    },
  ],
  steps: [
    {
      title: 'Open the evidence record and check how the evidence was collected',
      md: `Before you analyse anything, write down what you have and how it was obtained. Start an evidence record for the gateway, using the form from the incident-response lesson. Fill in what Exhibits B and D give you: the item, owner and authority, the state it was found in, actions on site with times, the image file name, size and SHA-256, and whether the second read matched.

Then review the collection with a critical eye. Write down:

1. Two things that were done well for the integrity of the evidence.
2. Which kinds of information were lost when the gateway was powered off at 16:05, and whether that could have been avoided.
3. One further source in Exhibit D that should be requested and preserved today, because it may not be kept for long.`,
    },
    {
      title: 'Compare the image with the manifest, region by region',
      md: `This is the comparison method from the incident-response lesson, applied to a real-sized table. Make a table with one row for each of the nine regions in Exhibit A. For each region, write four things:

- **Expected:** the manifest digest, the per-unit record, "all 0xFF", or "mutable".
- **Found:** what Exhibit B shows.
- **Verdict:** *matches current release*, *matches another release* (say which), *matches per-unit record*, *differs* (say how), or *mutable, examined*.
- **Implication:** one sentence on what that means.

Compare each digest in full. Go character by character, or paste both values into an editor and search. Don't compare only the first few digits, because two digests can share a beginning and still differ.

Three regions need more than a hash comparison:

- For \`app_b\`, search the release archive for the digest you found.
- For \`boot_cfg\` and \`config\`, interpret each decoded field.
- For \`secrets\`, state precisely what the match shows and what it doesn't.`,
      blocks: [
        {
          t: 'exercise',
          prompt:
            'Which application version does the content of `app_b` in the image correspond to? Enter the version number.',
          hints: [
            'The digest in the image begins `58d14a9f`. Is that the value the manifest lists for `app_b`?',
            'The manifest row is only one place to look. Search the release archive table in Exhibit A for the same 64 characters.',
          ],
          answer: {
            type: 'text',
            accept: ['^\\s*v?2\\.1(\\.0)?\\s*$'],
            nudge: 'Search the release archive in Exhibit A for the full digest found in app_b.',
          },
          solution:
            '**2.1.0.** The digest `58d14a9f…7f1f` is the archive entry for application 2.1.0. So this is a genuine Tarn Hydrometrics release, validly signed and three versions old. According to its release note, it is also the last one with the factory diagnostic shell on LAN-SVC.',
        },
      ],
    },
    {
      title: 'Check the device log for consistency (optional host program)',
      md: `Before you read the log for meaning, check its structure. There are four questions to ask. Are the sequence numbers consecutive? Does the boot counter only increase? Does uptime only increase within a boot? Does each new boot start at uptime 0?

You can do this by hand from Exhibit C, or you can build and run the checker below. The program contains a transcription of the device copy (sequence number, boot counter and uptime only). Before it looks at the device log, it tests itself on a small log with known defects. That's what makes a clean result mean something: you know the checker can find the defects it's looking for.

\`\`\`
gcc -Wall -Wextra -std=c11 -o logcheck logcheck.c
./logcheck
\`\`\`

You should see six self-test lines, then \`--- self-test passed; device log follows ---\`, then the findings for the device log and a count.

Write down what it reports. Then compare that with two other notes: the chain-verification note at the top of Exhibit C, and the "140 bytes of 0x00" note in Exhibit B. A record is 20 bytes. What do the three observations say when you put them together? And on NOR flash, what's the difference between a region that reads \`0xFF\` and one that reads \`0x00\`?`,
      code: LOGCHECK_C,
      lang: 'c',
      status: 'host-tested',
    },
    {
      title: 'Reconcile the device copy with the server copy and date the unsynchronised records',
      md: `You have two copies of the log: the one on the device and the one the server received. Start by listing the records the server holds that the device image doesn't, and the records that neither holds.

Next comes dating. Boots 213 to 215 have no wall-clock time on the device, so you use the server as the anchor, the way the logging lesson described. The export containing record 4423 (boot 213, uptime 44 s) arrived at 11:36:10. Treat the export as taking about a second.

1. Estimate when boot 213 started. Check your estimate against the last record of boot 212.
2. Estimate the wall-clock time of record 4430.
3. Boot 215 can't be dated directly. Use the station switch record to put an upper bound on when it started, and use record 4430 to put a lower bound.`,
      blocks: [
        {
          t: 'exercise',
          prompt: 'Estimate the wall-clock time (UTC) of record 4430, in the form `hh:mm:ss`.',
          hints: [
            'Records 4423 and 4430 are in the same boot. How many seconds of uptime separate them?',
            'The difference is 1,912 − 44 = 1,868 seconds. Convert that to minutes and seconds.',
            'You get 1,868 s = 31 min 8 s. Add that to the time the server received record 4423.',
          ],
          answer: {
            type: 'text',
            accept: ['^\\s*12[:.h]07[:.m]1[5-9]s?\\s*$', '^\\s*12[:.h]07[:.m]2[0-1]s?\\s*$'],
            nudge: 'Add the uptime difference between records 4423 and 4430 to 11:36:10.',
          },
          solution: `**About 12:07:18.** The two records are 1,912 − 44 = 1,868 s apart, which is 31 min 8 s. Add that to the anchor: 11:36:10 + 31:08 = 12:07:18. This is a *derived* time, good to a few seconds. The export took some unknown short time to reach the server, and the device oscillator isn't exact.`,
        },
      ],
    },
    {
      title: 'Build the timeline',
      md: `Now merge Exhibits C and D into one table, ordered by time:

\`time (UTC) | source | observed / derived / assumed | event\`

Label every row. Use *observed* when a record states it, *derived* when you computed it (show the calculation once), and *assumed* when you're filling a gap. Include your colleagues' actions on 9 and 10 March. Mark the interval for which no record exists anywhere.

Then write three sentences: how access was obtained, what was changed, and what was done afterwards to reduce the evidence.`,
    },
    {
      title: 'Decide whether the root of trust can still be relied on',
      md: `Go to the root-of-trust table from the incident-response lesson. State which row the evidence supports, and cite the specific observations: the bootloader digest, the signature status of what ran, \`boot_cfg\`, and how the image was read.

Then answer this question. If the boot chain worked as designed, why did the device end up running a release with a diagnostic shell? Name the two product decisions that made that possible without any cryptographic failure.`,
    },
    {
      title: 'Plan containment',
      md: `Write two lists, and give a reason for each item.

**Unit 0417:** what must be revoked or blocked on the server side, given what the 2.1.0 shell could read?

**Fleet (410 units):** answer four questions. Which indicators of compromise will you search for, and in which data? Which shared secret must be rotated? What prevents the same downgrade on another unit tonight, before a firmware fix exists? What do you ask the station owners to do about physical access and port 6?

Mark each action *reversible* or *irreversible*. Say which you would do immediately, and which need a decision by someone else.`,
    },
    {
      title: 'Plan restoration',
      md: `Write the restoration procedure for unit 0417 as numbered steps. It has to cover:

- the path used to write flash, and why that path is acceptable here;
- where the image comes from, and how it's checked;
- which regions are erased or rewritten;
- which secrets are replaced;
- what is verified afterwards, and how;
- what happens to the original image file and the evidence record.

Finish by stating one check that must pass before the unit is reconnected to the fleet.`,
    },
    {
      title: 'Write the incident report',
      md: `Write a report of at most one page, using the template. Picture a reader who hasn't seen the exhibits. They should come away understanding what happened, how sure you are, what has been done and what will change.

Section 8, *Unknowns*, is not optional. List at least three things the evidence cannot tell you.`,
      code: REPORT,
      lang: 'text',
      status: 'pseudo',
    },
  ],
  walkthrough: [
    `This is the model answer. Compare it with your own after you've written yours. On the uncertain points, a different reading is acceptable if you've argued it well. A certainty the evidence doesn't support is not.

### Step 1: the evidence

*Done well.* There are four things to credit:

- The technician photographed the gateway and noted the forced lock before touching it.
- The flash was read from outside the firmware, with the gateway unpowered, so the suspect code had no part in producing the image.
- It was read twice, and both reads gave an identical SHA-256.
- The hash is recorded.

*Lost at power-off.* RAM contents went, including anything the intruder's session left in memory. So did the reset-cause register and the live connection state.

Was that avoidable? By then the gateway had been unreachable from port 6 since 13:12 and silent to the fleet since 11:36, and unplugging the LAN cable first was the right order. Whether a RAM capture was possible depends on whether a production RG-200 allows an authenticated debug connection, and the exhibits don't say. Powering off an unattended gateway that was already isolated was a reasonable decision. It should be recorded as a decision.

*Request today.* Ask for the station switch and DHCP logs in full (including the MAC address seen on port 6), and for any cellular-network or firewall records of traffic to 198.51.100.23. Network records are often kept for days only.

### Step 2: region comparison

Here is the finished table. The two findings about code are in the \`boot_cfg\` row (the active slot) and the \`app_b\` row (what that slot holds). The \`secrets\` row is the one where "matches" needs the most care.

| Region | Verdict | Implication |
|---|---|---|
| bootloader | matches 1.3.0 | The first mutable stage is the released one. Verification behaved as designed. |
| boot_cfg | mutable, examined | Active slot is B, not A. \`min_version = 0\`: no rollback floor. Boot counter 215 agrees with the log. |
| app_a | matches 2.4.1 | The current release is still stored, untouched, and not running. |
| app_b | matches **2.1.0** from the archive, not the 2.3.0 the manifest expects | A genuine, validly signed, old release was installed and made active: a rollback. 2.1.0 has the diagnostic shell. |
| config | differs from baseline in two fields | Update source switched to local upload (enabled the rollback); uploads redirected to 198.51.100.23 (data and later log exports leave the fleet; the fleet goes silent). \`lan_svc.enabled\` was already true: the entry interface is on by default. |
| secrets | matches the provisioning record | Not modified. Readable in plain text by the 2.1.0 shell, so **assume disclosed**: TLS device key, APN credential, log MAC key. |
| reserved | all 0xFF | Nothing hidden in unused space. |
| log | mutable, examined | Seven records missing; chain broken at that point; 140 bytes programmed to 0x00. |
| data | mutable | Measurements stop at 11:30. Readings after that went elsewhere or nowhere: a gap in flood-warning data to report. |

### Step 3: log structure

The checker reports one finding: **7 records missing between seq 4422 and seq 4430**. Apart from that, the boot counters and uptimes are consistent.

Now put the three observations together. Seven records of 20 bytes are 140 bytes, which is exactly the run of 0x00 in the log sector. Erased NOR flash reads 0xFF, and programming can only clear bits. So bytes of 0x00 are data that someone deliberately programmed over. Records 4423 to 4429 were written and then overwritten in place.

The chain confirms it independently. Record 4430 was linked to the real 4429, so its link check fails against 4422, while the records after it still verify against their predecessors. That's three independent observations in agreement. The release note for 2.1.0 also says its shell can edit the log.

There's a limit you need to note. The log MAC key is in the secrets region, which the shell could read. From record 4423 onward, a valid chain link no longer proves that the firmware wrote the record. The intruder evidently zeroed records instead of forging them, but you should still label records 4430 to 4435 as lower confidence in the report.

### Step 4: reconciliation and dating

- **Server holds, device does not:** record **4423** (DEBUG_SHELL_OPEN at boot 213, uptime 44).
- **Neither holds:** records **4424 to 4429**, six of them. By the export rule, 4424 is very probably the LOG_EXPORT record for the export the server received (*assumed*). The other five are unknown.
- **Start of boot 213:** work backwards from the anchor. Take 11:36:10, subtract the 44 s of uptime and about 1 s for the export, and you get roughly **11:35:25**. Does that fit? Boot 212's last record, RESET_REQ, is at 11:34:33, so the reboot and slot switch took a little under a minute, which is plausible. The two clocks also agree where they overlap: the device stamped record 4419 at 11:34:26, and the server received that export at 11:34:27.
- **Record 4430:** **about 12:07:18** (11:36:10 + 1,868 s).
- **Boot 215:** this one only gets bounds. Its DEBUG_SHELL_CLOSE at uptime 1,385 s came from 10.20.0.57's session, and port 6 went down at 13:12:00. So boot 215 started no later than about **12:48:55**. It started after record 4430, so no earlier than about **12:07:18**. Boot 214 lies somewhere in between and left only its BOOT record.

### Step 5: timeline

| Time (UTC) | Source | Kind | Event |
|---|---|---|---|
| 03-03 02:10:03 | device | derived (02:10:44 − 41 s) | Boot 212, power-on, slot A, 2.4.1 |
| 03-04 … 03-09 02:10 | device, server | observed | Daily exports to fleet, normal operation |
| before 03-09 11:21 | site | observed (time unknown) | Kiosk door lock forced; no visit scheduled |
| 11:21:07 | switch | observed | Unknown device on port 6, lease 10.20.0.57 |
| 11:28:53 to 11:31:05 | device | observed | Password guessing on LAN-SVC \`service\` account: 6 records plus 451 suppressed, 457 failures in about two minutes |
| 11:31:40 | device | observed | Service login succeeds from 10.20.0.57 |
| 11:32:33 | device | observed | update.source changed to local-upload |
| 11:32:54 to 11:34:25 | device | observed | Application 2.1.0 uploaded to slot B; signature valid; no version floor; accepted |
| 11:34:27 | server | observed | Export up to 4418 received |
| 11:34:33 | device | observed | Reset requested for update |
| ≈ 11:35:25 | device + server | derived | Boot 213, slot B, **2.1.0** |
| ≈ 11:36:09 | server copy | observed (record), derived (time) | Diagnostic shell opened from 10.20.0.57 |
| 11:36:10 | server | observed | Export 4419 to 4423 received; version alert raised |
| 11:36 to 12:07 | (none) | **no record** | Six records (4424 to 4429) overwritten; shell could read memory and flash, including secrets |
| ≈ 12:07:18 | device | derived | upload.dest changed to 198.51.100.23; fleet receives nothing more |
| 12:07 to 12:49 | device | derived bounds | Two watchdog resets (boots 214, 215) |
| ≤ 12:49 | device | derived | Shell opened again; log up to 4433 exported to 198.51.100.23 |
| ≤ 13:12:00 | device, switch | derived | Shell closed (uptime 1,385 s of boot 215) |
| 12:36:10 | server | observed | Silence alert |
| 13:12:00 | switch | observed | Port 6 link down |
| 15:50 to 16:05 | custody | observed | Technician on site; photographs; LAN unplugged; power off |
| 03-10 09:30 | custody | observed | Received sealed; imaged twice, hashes equal |

And here are the three sentences the step asked for.

*Access:* someone entered the kiosk, plugged into the spare switch port and guessed the fleet-wide service password in about three minutes.

*Change:* they switched the update source and installed the genuine but obsolete release 2.1.0, which the device accepted because no rollback floor is set. Then they used its diagnostic shell and redirected uploads to their own address.

*Clean-up:* they overwrote the log records covering the first shell session. The server's copy of record 4423 and the broken chain show it.

### Step 6: root of trust

**First row of the table: the root of trust held.** This is the evidence for it:

- The bootloader region matches 1.3.0.
- The boot ROM and the key hash in OTP are not software-writable.
- The only non-current code that ran is a release from the archive whose signature verifies.
- Unused space is erased.
- The image was read from outside the firmware, so these facts don't depend on the device's word.

There's no unreleased signed image, so nothing points at the signing key.

The honest limits are these. OTP and lifecycle settings were not read back in the exhibits and should be checked on the unit. And the 2.1.0 shell can write flash, so the conclusion rests on the read-back digests. It doesn't rest on an assumption that nothing was written.

So why did the device run a vulnerable release with every signature check passing? Because of two product decisions:

- **The rollback floor was never set** (\`min_version = 0\` in production), so every release ever signed remains installable.
- **One service password is shared by all units and guarded only by a rate-limited log**, with the service interface enabled by default on a LAN port that can be reached inside the kiosk.

A third decision contributes: the secrets are stored unencrypted where an old release's diagnostics could read them.

### Step 7: containment

**Unit 0417**

- Revoke its TLS device certificate on the fleet server (*reversible only by re-issuing; do immediately*). You have to assume the key was copied. Otherwise a clone could submit false river levels to a flood-warning service.
- Disable its APN credential with the cellular provider (*immediate*).
- Mark its data from 11:30 on 9 March as missing or untrusted for the flood-warning consumers (*immediate; they need to know*).
- Keep it powered off and in custody.

**Fleet**

- **Search** every unit's telemetry and exported logs for the indicators (*immediate, no side effects*). The indicators are: an application version or digest other than 2.4.1, in particular \`58d14a9f…\`; active slot B when it isn't expected; \`update.source = local-upload\`; any upload destination other than the fleet host, in particular 198.51.100.23; AUTH_FAIL bursts or AUTH_OK on LAN-SVC outside maintenance visits; DEBUG_SHELL events; sequence gaps; and units that have gone silent. Also ask the network provider about traffic to 198.51.100.23 from any unit's SIM.
- **Rotate the shared service password** on all 410 units, to per-unit values if the firmware allows it. If it can't be changed remotely, disable LAN-SVC by configuration (*immediate; needs operations to agree, because it affects field service*).
- **Block the downgrade without waiting for new firmware.** Set \`boot_cfg.min_version\` to the 2.4.1 level on every unit through the authenticated management channel, if a remote command for that exists. If it doesn't, at least disable \`local-upload\` as an update source by configuration, and alert on any change of that setting (*raising the floor is irreversible by design; it needs a release-management decision*).
- **Server side:** refuse sessions from units reporting a version outside the accepted set, instead of only alerting (*reversible*).
- **Physical:** ask station owners to inspect kiosk locks and disable unused switch ports, starting with stations near 0417 (*others must act*).

### Step 8: restoration of unit 0417

1. Confirm on the unit that the OTP key hash and lifecycle settings are as provisioned. If they aren't, stop and retire the unit.
2. Choose the path. The boot chain is intact, so the verified update path would be acceptable in principle. But 2.1.0's shell could write flash, and the unit is already on the bench. So write the **whole flash from the external programmer** and avoid relying on any state left in it.
3. Take bootloader 1.3.0 and application 2.4.1 from the release archive. Check each file's SHA-256 against the signed manifest before you use it.
4. Erase the entire device. Write the bootloader, and write application 2.4.1 to slot A. Leave slot B erased, because a fallback copy older than the new floor would be refused anyway.
5. Write a fresh \`boot_cfg\` with \`min_version\` at the 2.4.1 level.
6. Write the configuration from the fleet baseline, with the new service credential and \`update.source = fleet\`.
7. Provision **new** secrets: a new TLS key pair and certificate, a new APN credential and a new log MAC key. Record the new secrets-region digest in the provisioning database.
8. Verify. Read the flash back and compare every immutable region with the manifest. Boot the unit and confirm the version, slot and floor. Confirm that offering a 2.1.0 image is refused and logged. Confirm that the log starts cleanly and exports to the fleet, and that the server accepts the new certificate and rejects the old one.
9. Return the unit to service on a watch list for a defined period.
10. Keep \`rg200-0417-read1.bin\`, its hash and the evidence record unchanged in the case archive. Record in the fleet database that unit 0417's log sequence restarts after re-provisioning. That way the backward step in its counter is explained and doesn't raise a rollback alert.

*Gate before reconnection:* the downgrade test in step 8 fails closed, and the server rejects the old device certificate.

### Step 9: what the report must contain

- **Summary:** on 9 March 2027 an unknown person with physical access to one station guessed the fleet-wide service password of gateway 0417, downgraded it to a genuine older release with a diagnostic shell, used that shell for up to about ninety minutes, redirected its uploads and removed part of its log. It was detected by the fleet version alert about seven minutes after the first failed login. The unit is in custody, its credentials are revoked, and the fleet search is in progress.
- **Unknowns**, at least these: who did it, and why; what the shell was used for during 11:36 to 12:07, and what records 4425 to 4429 said; whether the secrets were actually read (assumed yes); what caused the two watchdog resets; what was sent to 198.51.100.23; whether readings were falsified or only diverted; and whether any other unit was touched before monitoring would have shown it.
- **Recommendations**, each with an owner:
  - enforce the rollback floor in production, and raise it with every security release;
  - use per-unit service credentials with lock-out, and disable LAN-SVC by default;
  - move secrets out of plain flash, and keep the log MAC key away from application-readable storage;
  - make the server refuse unaccepted versions;
  - export on AUTH_OK and CONFIG_CHANGE as well, so that the server would have held the first configuration change;
  - add a tamper switch event for the kiosk door or enclosure;
  - add the rollback and shared-password cases to the threat model;
  - add "offer an older signed image" to the release test suite.`,
  ],
  testing: `Check your work against these points before you read the walkthrough. You should be able to answer yes to each one.

- Your region table has nine rows, and it contains exactly **two findings about code**: \`app_b\` doesn't hold what the manifest expects, and the active slot is B. Bootloader, \`app_a\`, \`secrets\` and \`reserved\` match their references.
- You identified \`app_b\` as a specific archived release by its full digest. You didn't leave it as "unknown firmware".
- Your log check found **one gap of seven records**, and you connected it to the failed chain link and to the 140 bytes of 0x00.
- You found one record that exists **only on the server**.
- Your time for record 4430 is within a few seconds of **12:07:18**, and you labelled it as derived.
- Your timeline has at least one row labelled "no record", and it separates observed entries from derived ones.
- Your root-of-trust decision cites evidence, and you explained why a device with a working boot chain still ran vulnerable code.
- Your containment list contains at least one **fleet-wide** action that doesn't depend on new firmware.
- Your restoration replaces **three** secrets, and it includes a read-back comparison and a negative test (the downgrade is refused).
- Your report lists unknowns.

If you built the optional program, you should see the line \`gap: 7 record(s) missing between seq 4422 and seq 4430\` and \`1 finding(s) in 31 records\`.`,
  troubleshooting: [
    {
      symptom: 'Every region seems to match the manifest',
      cause:
        'You compared only the first few characters of each digest, or you compared `app_b` with the archive entry when you should have compared it with the manifest row for `app_b`.',
      fix: 'First compare all 64 characters against the manifest row for the same region. Search the archive for the value you found only when that comparison fails.',
    },
    {
      symptom: 'The timeline has boot 213 starting before boot 212 ended',
      cause:
        'You added device uptime from boot 213 to a boot 212 timestamp, or you used the server receive time as if it were the time of record 4421.',
      fix: 'Anchor on the one record of boot 213 whose arrival time you know: 4423 at uptime 44 s, received 11:36:10. Subtract 44 s to get the boot time. For later records in the same boot, add the uptime differences.',
    },
    {
      symptom: 'You concluded the signing key was stolen',
      cause: `You treated "an image that should not be there verifies" as the third row of the root-of-trust table, without checking whether the image is one of the company's own releases.`,
      fix: 'Look up the digest in the release archive. An archived release was signed legitimately when it was made. Installing it later needs no key. It only needs the version floor to be absent.',
    },
    {
      symptom: 'You kept the device keys because the secrets region matches',
      cause: 'You read "matches" as "safe". The hash only shows that the region was not written.',
      fix: `Ask what could read the region. Release 2.1.0's shell reads flash and memory, and it ran for about ninety minutes. Replace everything in the region.`,
    },
    {
      symptom: 'The optional program prints "self-test FAILED" or fails to compile',
      cause:
        'There is a transcription error from typing in the listing. It is most often in the row table or in a comparison operator.',
      fix: 'Compile with `-Wall -Wextra -std=c11` and fix every warning. Then compare the self-test rows and the `check` function with the listing, line by line.',
    },
    {
      symptom: 'The report reads as a story with no doubt in it',
      cause:
        'You wrote derived and assumed entries as facts, and you filled the interval that has no records with a plausible narrative.',
      fix: 'Go back through the timeline labels. Anything that no record states needs either "derived" with its calculation or "assumed". The 11:36 to 12:07 interval belongs in the Unknowns section.',
    },
  ],
  challenge: `These four tasks extend the investigation, and there is no reference solution for them.

1. **Second unit.** The fleet search returns unit 0388, at a station 12 km away. It runs application 2.4.1 with the correct digest and it hasn't gone silent. But its exported log shows 190 suppressed AUTH_FAIL events on LAN-SVC on 7 March and no AUTH_OK, and its boot counter went from 88 to 91 that day with reset cause BROWNOUT each time. Write what you would conclude, what you would not conclude, what you would ask the station owner, and whether this changes the priority of any fleet containment action.
2. **Design change.** Specify the changes to the RG-200 that would have (a) prevented the downgrade, (b) made the password guessing fail, (c) kept the secrets unreadable to an old release, and (d) left the server holding the records the intruder erased. Write them as requirements that a firmware engineer could implement and a tester could verify. For each one, name the test that proves it.
3. **Checker.** Extend \`logcheck.c\` to accept a second table (the server copy). It should report records present in one copy and absent from the other, and any record present in both whose fields differ. Add self-test rows for each new case first, and keep the program free of warnings under \`-Wall -Wextra -std=c11\`.
4. **Communication.** Write the five-sentence notice for the flood-warning service that consumes the data from this station. It must say what they need to know, and nothing that isn't established.`,
  quiz: [
    {
      q: 'In the lab, `app_b` in the image carries a valid signature but does not match the digest the manifest lists for that region. Why does this *not* indicate a compromised signing key?',
      kind: 'security',
      choices: [
        {
          t: 'Its digest equals an archived release that was signed legitimately when it shipped',
          ok: true,
          why: `You'd expect a valid signature on one of your own past releases. What indicates a key compromise is a valid signature on an image that was never released.`,
        },
        {
          t: 'Signing keys cannot be compromised when the public-key hash is stored in OTP on the device',
          why: `OTP protects the device's copy of the public-key hash. The private key lives in the build infrastructure, and it can be exposed there.`,
        },
        {
          t: 'A signature only covers the image header, so any body would verify with it',
          why: `A firmware signature that left the body uncovered would be worthless. The signature is computed over a digest of the whole image.`,
        },
        {
          t: 'The manifest must be wrong, because a signed image always matches its manifest',
          why: `The manifest lists what a unit on this release should contain. If a different genuine image is in that slot, that's a finding about the device, and the manifest is still right.`,
        },
      ],
    },
    {
      q: 'The `secrets` region of the image matches the digest recorded at provisioning. Which statement belongs in the report?',
      kind: 'concept',
      choices: [
        {
          t: 'The region was not modified; its contents must still be treated as disclosed',
          ok: true,
          why: `A digest detects writes, so the match tells you nothing was written. But a release whose shell can read memory and flash ran with access to the region, so you replace every secret in it.`,
        },
        {
          t: 'The region was neither modified nor read, so the existing keys remain valid',
          why: `Reading leaves the stored bytes unchanged, so no digest comparison can show that reading didn't happen.`,
        },
        {
          t: 'The region must have been modified and restored, because attackers always alter keys',
          why: `Nothing in the evidence supports a modification. And an intruder usually gains more from copying a key than from changing it.`,
        },
        {
          t: 'The provisioning record is unreliable, because a real incident would have changed the digest',
          why: `That gets the reasoning backwards. The record is the reference, and a match is a perfectly ordinary outcome for a region nobody needed to write.`,
        },
      ],
    },
    {
      q: 'Records 4423 to 4429 are missing from the device image, the chain link at 4430 fails, and 140 bytes in the log sector read `0x00`. What does the last observation add?',
      kind: 'arch',
      choices: [
        {
          t: 'The records were written and later programmed over, not skipped',
          ok: true,
          why: `Erased NOR flash reads 0xFF, and programming can only clear bits. So a run of 0x00 that is exactly seven records long is data that existed and was deliberately overwritten in place.`,
        },
        {
          t: 'The flash sector is worn out, because worn cells read as zero',
          why: `Wear shows up as scattered bit errors and failed erases. It doesn't produce a clean run that is exactly a whole number of records long.`,
        },
        {
          t: 'The records were never written, because unwritten flash reads as zero',
          why: `Unwritten NOR flash is in the erased state, and the erased state reads as all ones.`,
        },
        {
          t: 'Power failed during those writes, leaving seven torn records',
          why: `A torn write leaves one partially programmed record at the point where power was lost. The sequence numbers wouldn't skip ahead by seven afterwards.`,
        },
      ],
    },
    {
      q: 'Record 4423 is at uptime 44 s of boot 213 and reached the server at 11:36:10. Record 4430 is at uptime 1,912 s of the same boot. Which statement about the time of 4430 is correct?',
      kind: 'concept',
      choices: [
        {
          t: 'About 12:07:18, a derived value good to a few seconds',
          ok: true,
          why: `The record comes 1,912 − 44 = 1,868 s, or 31 min 8 s, after the anchor. The export delay and the oscillator tolerance make it an estimate, so label it as derived.`,
        },
        {
          t: 'Exactly 12:08:02, because the uptime of 1,912 s is added to the server time',
          why: `That adds the whole uptime to a moment that was already 44 s into the boot, so it counts those 44 s twice.`,
        },
        {
          t: 'It cannot be estimated, because the device clock was not synchronised in boot 213',
          why: `Uptime doesn't need a synchronised clock. One record in the same boot with an outside date is enough to date the others.`,
        },
        {
          t: 'About 11:04:02, because the record precedes the anchor by 1,868 s',
          why: `Within one boot, a higher uptime means a later time, so the record can't come before the anchor.`,
        },
      ],
    },
    {
      q: 'Which containment action protects the other 409 gateways *tonight*, before any new firmware is available?',
      kind: 'security',
      choices: [
        {
          t: 'Rotating the shared service password or disabling LAN-SVC by configuration',
          ok: true,
          why: `The entry point was a credential common to every unit. Changing it, or closing the interface, removes that path on each unit without needing a firmware release.`,
        },
        {
          t: 'Revoking the TLS certificate of unit 0417, because it stops the intruder using the fleet',
          why: `That's necessary for unit 0417, and it stops a clone of it. But it leaves the same password valid at every other station.`,
        },
        {
          t: 'Re-flashing unit 0417 with 2.4.1, because the downgrade is then undone',
          why: `It repairs one device. It changes nothing about what can be done to the others.`,
        },
        {
          t: 'Waiting for the incident report to be approved, so that actions are properly authorised',
          why: `The unit's evidence is already preserved. Waiting leaves a credential you know is exposed in use across the fleet.`,
        },
      ],
    },
    {
      q: 'The restoration plan ends with a negative test: offer the restored unit a signed 2.1.0 image. What result is required, and why is the test there?',
      kind: 'code',
      choices: [
        {
          t: 'Refused and logged; it proves the path used in the incident is now closed',
          ok: true,
          why: `If you restored the image without the version floor, the unit would be open to the identical downgrade. A test that exercises the abused path is your evidence that you eradicated the cause as well as recovering the device.`,
        },
        {
          t: 'Accepted; it proves the update mechanism still works after re-flashing',
          why: `Accepting an obsolete release is the defect. A positive update test should use a current or newer release.`,
        },
        {
          t: 'Refused with a signature error; it proves the 2.1.0 signature has been revoked',
          why: `The signature on 2.1.0 is still valid under the same key, so a signature error can't be the reason. The refusal has to come from the version check.`,
        },
        {
          t: 'Any result; the test is only there to add a record to the new log',
          why: `The outcome is the whole purpose of the test. One of the two possible results means the unit must not be reconnected.`,
        },
      ],
    },
  ],
  rubric: [
    {
      criterion: 'Evidence handling',
      points: 10,
      evidence:
        'You completed the evidence record from the exhibits. It states what was done well, what was lost at power-off and which external records to request.',
    },
    {
      criterion: 'Region comparison',
      points: 20,
      evidence:
        'Your table has nine rows with correct verdicts. You identified app_b as release 2.1.0 by its digest and interpreted the boot_cfg and config fields. For secrets, you limited "matches" to "not modified".',
    },
    {
      criterion: 'Log analysis',
      points: 15,
      evidence:
        'You found the seven-record gap and tied it to the failed chain link and the 0x00 run. You identified the record that only the server holds. You flagged the records after 4423 as lower confidence, because the MAC key was exposed.',
    },
    {
      criterion: 'Timeline',
      points: 15,
      evidence:
        'Your table is in time order, with a source and an observed/derived/assumed label on each row. You dated the start of boot 213 and record 4430 from the server anchor and showed the calculation. You gave bounds for boot 215 and marked a "no record" interval.',
    },
    {
      criterion: 'Root-of-trust decision',
      points: 10,
      evidence:
        'You chose the correct row and justified it with specific observations. You stated the limits (OTP not yet read back) and named the two policy failures.',
    },
    {
      criterion: 'Containment plan',
      points: 10,
      evidence:
        'You listed device and fleet actions with a reason for each, and you listed the indicators. The plan rotates the shared password and puts an interim block on the downgrade. Each action is marked reversible or irreversible.',
    },
    {
      criterion: 'Restoration plan',
      points: 10,
      evidence:
        'Your plan uses a trusted path and a verified image source, and it erases the whole device. It replaces three secrets and sets the version floor. It includes a read-back comparison and uses the negative downgrade test as the gate. The evidence is retained.',
    },
    {
      criterion: 'Incident report',
      points: 10,
      evidence:
        'Your report is one page, follows the template and can be read without the exhibits. It lists the unknowns. Each recommendation has an owner and traces back to a finding.',
    },
  ],
} satisfies Lab;
