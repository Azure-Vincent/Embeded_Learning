import { PAPER } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const GRID = `<svg viewBox="0 0 700 370" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <text x="12" y="40" fill="currentColor" font-weight="600">blast radius</text>
  <text x="220" y="40" text-anchor="middle" fill="currentColor" font-weight="600">reversible</text>
  <text x="410" y="40" text-anchor="middle" fill="currentColor" font-weight="600">recoverable at a cost</text>
  <text x="600" y="40" text-anchor="middle" fill="currentColor" font-weight="600">one-way</text>
  <text x="12" y="105" fill="currentColor">the fleet</text>
  <text x="12" y="195" fill="currentColor">a batch</text>
  <text x="12" y="285" fill="currentColor">one unit</text>
  <rect x="130" y="55" width="180" height="85" rx="4" fill="var(--warn-soft)" stroke="currentColor"/>
  <text x="220" y="88" text-anchor="middle" fill="currentColor">firewall rule with</text>
  <text x="220" y="108" text-anchor="middle" fill="currentColor">a timed revert</text>
  <rect x="320" y="55" width="180" height="85" rx="4" fill="var(--warn-soft)" stroke="currentColor"/>
  <text x="410" y="88" text-anchor="middle" fill="currentColor">OTA release with</text>
  <text x="410" y="108" text-anchor="middle" fill="currentColor">A/B rollback</text>
  <rect x="510" y="55" width="180" height="85" rx="4" fill="var(--bad-soft)" stroke="currentColor"/>
  <text x="600" y="80" text-anchor="middle" fill="currentColor">key revoke bit,</text>
  <text x="600" y="100" text-anchor="middle" fill="currentColor">rollback floor step,</text>
  <text x="600" y="120" text-anchor="middle" fill="currentColor">sent by an update</text>
  <rect x="130" y="145" width="180" height="85" rx="4" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="220" y="178" text-anchor="middle" fill="currentColor">provisioning script</text>
  <text x="220" y="198" text-anchor="middle" fill="currentColor">with writes disabled</text>
  <rect x="320" y="145" width="180" height="85" rx="4" fill="var(--warn-soft)" stroke="currentColor"/>
  <text x="410" y="178" text-anchor="middle" fill="currentColor">erase-to-unlock</text>
  <text x="410" y="198" text-anchor="middle" fill="currentColor">debug setting</text>
  <rect x="510" y="145" width="180" height="85" rx="4" fill="var(--bad-soft)" stroke="currentColor"/>
  <text x="600" y="178" text-anchor="middle" fill="currentColor">eFuse burns run</text>
  <text x="600" y="198" text-anchor="middle" fill="currentColor">by a factory script</text>
  <rect x="130" y="235" width="180" height="85" rx="4" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="220" y="268" text-anchor="middle" fill="currentColor">virtual eFuses,</text>
  <text x="220" y="288" text-anchor="middle" fill="currentColor">QEMU rehearsal</text>
  <rect x="320" y="235" width="180" height="85" rx="4" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="410" y="268" text-anchor="middle" fill="currentColor">flash encryption in</text>
  <text x="410" y="288" text-anchor="middle" fill="currentColor">development mode</text>
  <rect x="510" y="235" width="180" height="85" rx="4" fill="var(--warn-soft)" stroke="currentColor"/>
  <text x="600" y="268" text-anchor="middle" fill="currentColor">secure boot enable</text>
  <text x="600" y="288" text-anchor="middle" fill="currentColor">on a bench board</text>
  <text x="410" y="352" text-anchor="middle" fill="currentColor">more staging needed towards the top right</text>
</svg>`;

const LADDER = `<svg viewBox="0 0 700 440" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <rect x="20" y="20" width="240" height="40" rx="4" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="32" y="45" fill="currentColor">1  Inventory and backups</text>
  <text x="275" y="45" fill="currentColor">gate: state of every unit read and recorded</text>
  <line x1="140" y1="60" x2="140" y2="76" stroke="currentColor"/>
  <rect x="20" y="76" width="240" height="40" rx="4" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="32" y="101" fill="currentColor">2  Prove the way back</text>
  <text x="275" y="101" fill="currentColor">gate: the recovery path worked on a real board</text>
  <line x1="140" y1="116" x2="140" y2="132" stroke="currentColor"/>
  <rect x="20" y="132" width="240" height="40" rx="4" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="32" y="157" fill="currentColor">3  Rehearse (virtual eFuses)</text>
  <text x="275" y="157" fill="currentColor">gate: script passes, every read-back matches</text>
  <line x1="140" y1="172" x2="140" y2="188" stroke="currentColor"/>
  <rect x="20" y="188" width="240" height="40" rx="4" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="32" y="213" fill="currentColor">4  Dev unit, reversible mode</text>
  <text x="275" y="213" fill="currentColor">gate: control tests and product tests pass</text>
  <line x1="140" y1="228" x2="140" y2="268" stroke="currentColor"/>
  <line x1="20" y1="240" x2="690" y2="240" stroke="var(--bad)" stroke-width="2" stroke-dasharray="6 4"/>
  <text x="275" y="260" fill="currentColor">one-way writes start below this line</text>
  <rect x="20" y="268" width="240" height="40" rx="4" fill="var(--warn-soft)" stroke="currentColor"/>
  <text x="32" y="293" fill="currentColor">5  Dev unit, one-way settings</text>
  <text x="275" y="293" fill="currentColor">gate: same tests, plus a signed OTA update boots</text>
  <line x1="140" y1="308" x2="140" y2="324" stroke="currentColor"/>
  <rect x="20" y="324" width="240" height="40" rx="4" fill="var(--warn-soft)" stroke="currentColor"/>
  <text x="32" y="349" fill="currentColor">6  Pilot batch</text>
  <text x="275" y="349" fill="currentColor">gate: every unit passes; updates confirm</text>
  <line x1="140" y1="364" x2="140" y2="380" stroke="currentColor"/>
  <rect x="20" y="380" width="240" height="40" rx="4" fill="var(--warn-soft)" stroke="currentColor"/>
  <text x="32" y="405" fill="currentColor">7  Fleet, in stages</text>
  <text x="275" y="405" fill="currentColor">stop on any failed check, fallback or missed confirm</text>
</svg>`;

export default {
  id: 'def-d-safe-hardening',
  title: 'Hardening without bricking: applying controls safely',
  minutes: 40,
  summary:
    'Many security controls remove a way back into the device the moment you apply them. In this lesson you sort controls by how reversible they are and how far a mistake spreads, then apply them in an order and in stages that always leave one proven way back.',
  skills: ['def-d-risk-rank', 'def-d-control-map', 'def-d-signing-process'],
  blocks: [
    `## Why applying a control is itself a risk

By now you can choose controls. The previous lesson ranked them by risk reduction and cost, and the Embedded Security section explained how secure boot, flash encryption, signed updates and debug lockdown work. What none of that tells you is how to switch them on without hurting the product.

Here's where switching a control on stops being safe. Take an ESP32-S3 product. On the bench, debugging has always been through JTAG, and new builds have always been flashed over serial. Now three settings go into the production configuration: Secure Boot V2, flash encryption in release mode, and the ROM download mode switched off.

- Each of those is written into [[eFuse]] bits, and an eFuse bit can't be cleared.
- Once any of the security features is enabled, JTAG stays disabled on ESP32 chips.
- In release mode, flashing plaintext over serial is no longer possible, so the only way to change the application is an OTA update.

So if the OTA client in that build has a bug, the unit runs the buggy build for the rest of its life. Nothing was attacked and nothing failed in the hardware. The control did exactly what it was designed to do: it closed the doors, including the one you were going to use to fix the bug.

That's the problem this lesson solves. **Safe hardening** means applying a control so that you know it works, you know the product still works, and at every moment there is at least one proven way back for the units you have touched. It's a procedure with a definite order, and you'll leave with a checklist for it.`,

    `## Which controls take the way back with them

It helps to list the controls that are dangerous to apply, and to say what exactly each one removes. The first group is **one-way by design**: the hardware makes them permanent on purpose, because a setting an attacker could undo would protect nothing.

| Control | What becomes permanent | What can go wrong |
|---|---|---|
| [[OTP memory]] or eFuse key writes | the key or key digest | a wrong digest means the unit never boots your images again |
| Secure boot enable | the check itself | an image signed with the wrong key, or a bootloader too large for its space, never runs |
| Flash encryption, release mode | the key, the counter, the closed download path | a broken update client leaves no other way to change the app |
| Debug and readout lock | a closed port | no way to examine a unit that misbehaves, and on some settings no way to reprogram it |
| Key revocation | a slot that can never be trusted again | revoking the only working slot leaves nothing that can be signed for it |
| Rollback counter ([[Anti-rollback]] floor) | each step of the floor | a floor raised too early leaves no image the unit is allowed to run |

The second group is **operational**. These controls are reversible in principle, but a mistake can take down many devices before anyone reverses it:

- **A bad update.** A release that crashes on one hardware variant, or that runs but can't take the next update.
- **A firewall rule.** A rule on a gateway or server that blocks the path the devices (or you) use to reach it.
- **A key rotation done halfway.** Some devices trust only the new key while the back end still signs with the old one, or the reverse. Devices that were offline during the change are the ones that get stranded.

The two groups have something in common. Each control is designed to stop *someone* from doing something, and the controls can't tell an attacker from you on a bad day.`,

    `## Two questions for every control

Before you apply any control, answer two questions about it.

**How reversible is it?** Put it in one of three classes:

- **Reversible.** You can undo it by the normal path at no cost: a configuration value, a rule, a test run of a script with writes switched off.
- **Recoverable at a cost.** A way back exists, but it costs data, time or a physical step. An erase-to-unlock debug setting is the classic case: you can get in again, and the secrets are erased on the way. Flash encryption in development mode is another: its eFuse bits are one-way, but the board can still be re-flashed over serial.
- **One-way.** No way back exists, or the only one destroys the unit's usefulness.

**What is the blast radius?** The **blast radius** is how many units a single mistake reaches before someone can stop it:

- **One unit**: a board on your bench.
- **A batch**: everything a factory script touches before someone reads the log.
- **The fleet**: anything delivered by an update or changed in the back end, which reaches every connected device.

Put the two answers together and you know how much staging the control needs. A reversible change to one unit needs almost none. A one-way change sent to the fleet by an update is the most dangerous thing you can do to a product, and it gets the full procedure.`,
    {
      t: 'figure',
      caption:
        'Controls placed by reversibility and blast radius. The placements are illustrative examples from this course; the same control moves up a row when a script or an update applies it to more units.',
      svg: GRID,
    },
    `Notice something about the top row. A revoke bit or a rollback floor step is an eFuse write on each device, so it's one-way. But because an update triggers it, it happens on every unit that takes the update. That's how a one-way control acquires fleet-wide blast radius, and it's why the course's update lesson moves the floor only after the new image has run and confirmed itself.`,
    {
      t: 'check',
      questions: [
        {
          q: 'Which of these changes belongs in the most dangerous corner of the grid: one-way, with fleet-wide blast radius?',
          kind: 'security',
          choices: [
            {
              t: 'An OTA release whose bootloader sets the revoke bit for key slot 0',
              ok: true,
              why: 'Each revoke is a permanent eFuse write, and the update carries it to every unit that installs it. A mistake in it can strand the whole connected fleet before anyone can stop the rollout.',
            },
            {
              t: 'Burning the secure-boot enable on one development board in your lab, using the factory script',
              why: 'The write is one-way, but only one board you chose to risk is exposed. That is the corner where you are meant to find mistakes.',
            },
            {
              t: 'A gateway firewall rule that blocks a port the whole fleet uses for its daily report',
              why: 'It reaches every device, but a rule can be removed by the normal path. It needs care and a timed revert, and it does not destroy any unit.',
            },
            {
              t: 'Unlocking an MSPM0 board by mass erase after an erase-to-unlock debug setting',
              why: 'The erase costs the data on that board, which makes it recoverable at a cost. It touches one unit, so it sits well away from the dangerous corner.',
            },
          ],
        },
      ],
    },

    `## How it appears on the hardware in this course

The classes above become concrete when you look at what each chip family offers. Everything in this table comes from the Embedded Security, Microcontroller Architecture and Debugging sections, which cite the vendor documents.

| Part | Control | Class | Way back while it's in force |
|---|---|---|---|
| ESP32 family | Secure Boot V2 enable and key digests in eFuse | one-way | a correctly signed image only |
| ESP32-S3, ESP32-C3 | revoke eFuse per digest slot (up to three slots) | one-way | images signed with a key in a slot that isn't revoked |
| ESP32 (rev v3.0) | one digest slot, no revocation | one-way | one signing key for the unit's whole life |
| ESP32 family | flash encryption, development mode | key and counter bits one-way; board still re-flashable | serial flashing of plaintext, which the bootloader encrypts |
| ESP32 family | flash encryption, release mode | one-way | OTA update only |
| ESP32 family | JTAG | disabled once any security feature is enabled | none through JTAG |
| ESP32 family | ROM download mode disabled (\`DIS_DOWNLOAD_MODE\` on newer chips) | one-way | esptool and espefuse no longer work |
| ESP32 family except the original | Secure Download Mode | one-way | a few commands only, including \`get-security-info\`; no memory reads |
| ESP32 family | anti-rollback floor (eFuse field: 4 bits on the ESP32-C2) | one-way, one step per bit | images at or above the floor |
| MSPM0L2228 | SWD level 1, debug disabled, mass erase enabled | recoverable at a cost | mass erase, which wipes the secrets |
| MSPM0L2228 | SWD level 2 (SW-DP fully disabled), or level 1 with debug, mass erase and factory reset all disabled | treat as one-way | none, unless the TRM says otherwise for your configuration |
| MSPM0L2228 | static write protection of NONMAIN | applied last | an SWD mass erase or factory reset overrides it unless those are password-protected or disabled |
| MAX78000 | debug lock | not verified by this course | check the user guide's security chapter |

Three details from those sections matter for *how* you apply the controls:

- **ESP32 ordering.** Once Secure Boot is enabled, read-protecting further eFuse blocks is blocked by default. A key that must be read-protected, such as the flash-encryption key, has to be burned before Secure Boot is enabled or together with it. The signed bootloader must also still fit below the partition table at \`0x8000\` (the bootloader starts at \`0x1000\` on the original ESP32 and at \`0x0\` on the S3, C3 and C6).
- **ESP32 rehearsal.** The eFuse component has a virtual-eFuse option (\`CONFIG_EFUSE_VIRTUAL\`) that keeps "burned" values in RAM or flash, and the security features can be run under QEMU. That lets you rehearse the sequence for free. The option must be off in every build that leaves the bench, because a unit with virtual eFuses isn't protected.
- **MSPM0 configuration values.** The NONMAIN boot configuration (\`BCR_CONFIG\` at \`0x41C0_0000\`) matches critical fields as 16-bit patterns, and a value that matches no pattern falls to the most secure state. One wrong bit in a hand-edited value can lock a field you meant to leave open. Generate the values from the SDK's \`boot_config.h\` settings.

Reading the state is always reversible, and it's always the first step. On ESP32 chips \`idf.py efuse-summary\` and \`espefuse summary\` only read. On the MSPM0 you read NONMAIN back. On a MAX78000 whose debug port is still open, the Debugging section showed how to take and check a backup of its 512 KB of flash at \`0x1000_0000\` with OpenOCD's \`dump_image\`.`,
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: inspecting before you change',
      md: `Keep inspection strictly read-only. The eFuse tools that print a summary can also burn bits, so keep every write command out of the scripts you use to look at a unit, and run write scripts only from a separate, reviewed file. On the MSPM0, compare the NONMAIN contents of the image with your specification before you program anything. Do all of this on boards you own, and label every board whose security state you have changed, so nobody later mistakes a locked board for a blank one.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'An MSPM0L2228 plan is: SWD level 1 with debug disabled and mass erase enabled, then static write protection of NONMAIN. What must you have done on the same board before the write protection goes on?',
          kind: 'arch',
          choices: [
            {
              t: 'Run a mass erase and reprogram the board',
              ok: true,
              why: 'The mass erase is the way back that this configuration keeps. Proving it on the configured board, before the step that freezes the configuration, shows the way back really works with your tools.',
            },
            {
              t: 'Confirm that the debugger can still read flash, since level 1 keeps read access',
              why: 'Debug was set to disabled in this plan, so a successful read would mean the setting did not take. A failed attach is the expected result, and it says nothing about recovery.',
            },
            {
              t: 'Set the BSL password to all zeros so the loader stays usable as a backup route',
              why: 'A known, shared password turns the loader into an open door for anyone. The way back you keep should be one an attacker cannot use without destroying the secrets.',
            },
          ],
        },
        {
          q: 'An ESP32 product needs a read-protected flash-encryption key and Secure Boot V2. A teammate proposes enabling Secure Boot first "so the key is burned under protection". What happens?',
          kind: 'security',
          choices: [
            {
              t: 'The key can then no longer be read-protected by default',
              ok: true,
              why: 'Enabling Secure Boot blocks read-protection of further eFuse blocks by default, to keep the key digest readable. The key that needs read protection has to be burned first or together with the enable.',
            },
            {
              t: 'Nothing changes, because the order of eFuse writes does not matter once all are done',
              why: 'Some eFuse writes change what later writes are allowed to do. Secure Boot is one of them, which is exactly why the vendor documents an order.',
            },
            {
              t: 'The chip refuses to boot until the encryption key is also burned',
              why: 'Secure Boot checks signatures; it does not wait for an encryption key. The problem with this order is about what protection the key can still get.',
            },
          ],
        },
      ],
    },

    `## The staged procedure

The procedure below is what the course's security lessons have been doing one control at a time, written once as a general method. It has seven stages, and each one ends at a **gate**: a check that must pass before you go on. If it doesn't pass, you stop, and you don't move to the next stage until you know why.

1. **Inventory and backups.** Read and record the current state of every unit you'll touch: lifecycle bits, chip revision, firmware version. Archive the known-good signed images and the exact build configuration. On a board with an open debug port, take a flash backup and check it. *Gate: you could rebuild today's state from the records.*
2. **Prove the way back.** Decide which path you'll use to recover a unit once the control is on, and use it on a real board: an OTA update that boots, a mass erase that brings the board back. A way back you haven't used is a hope. *Gate: the recovery path worked.*
3. **Rehearse where mistakes are free.** Run the whole sequence under QEMU or with virtual eFuses, or with the provisioning script's writes disabled, and check every read-back. *Gate: the script passes every time.*
4. **Development unit, reversible form first.** Where a reversible or development form of the control exists (flash encryption in development mode, erase-to-unlock debug), apply that to a board you're prepared to lose. *Gate: the control's own tests pass, and so do the product's.*
5. **Development unit, one-way settings.** Now apply the final settings to a second board. Repeat both sets of tests, and update the board over the recovery path you chose in stage 2. *Gate: everything that passed in stage 4 still passes, and an update still works.*
6. **Pilot batch.** Provision a small first batch with the production script and production keys, read back and record each unit's state against its serial number, and quarantine any unit that fails. *Gate: every unit passes, and the first update on them confirms.*
7. **Fleet, in stages.** Widen to the rest in steps, watching the stop criteria. *Stop on any failed read-back, any unit falling back to its previous image, or any unit that doesn't confirm.*`,
    {
      t: 'figure',
      caption:
        'The staged procedure as a ladder of gates. Everything above the dashed line can be repeated at no cost; below it every step is one-way for the units it touches, so each gate must pass before you go down a rung. The layout is illustrative.',
      svg: LADDER,
    },
    `Three rules sit on top of the ladder.

**Keep one documented way back.** At every stage, write down the path by which a unit you've touched can still be changed, and keep it working. Before release mode it's the serial port. After release mode it's the signed OTA update. After an erase-to-unlock setting it's the mass erase. If a step would remove the last documented way back, that step needs a new way back proven first, or it doesn't happen.

**Order the steps so that each one-way step comes after the test that would have caught its mistake.** Some orderings come straight from the course:

- sign and verify updates, and prove an update works, before you lock debug or close the download mode;
- test the update path on a development-mode board before any board goes to release mode;
- write keys, read them back or verify them by use, then burn read- and write-protect bits, then lock debug;
- prove the next signing key boots on a unit before you revoke the old one;
- raise the rollback floor only after the new image has run its self-test and confirmed;
- apply the setting that freezes the rest (NONMAIN write protection) last.

**Verify both directions.** Every control has two tests. The first shows the control works: a tampered image is refused, a probe can't attach, a plaintext flash fails. The second shows the product still works with the control on: the device does its job, boots within its time budget, and can still take the next update. A rollback check that also refuses good updates would strand every device on its current firmware, so passing only the first test isn't a pass.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Common mistake: verifying the lock and not the product',
      md: `A team enables the lock, confirms that its usual tool can no longer read the chip, and signs off. Two things are missing. The lock was tested on one path only: the debug port with the vendor tool and with OpenOCD, the ROM or serial loader, and any external flash with a reader are three separate paths. And nobody checked what the lock does to the team itself. Can the device still be updated? What does a mass erase wipe? A control is verified when the attack paths are closed *and* the update, the self-test and the product's normal function still pass on a unit configured exactly like production.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'The pilot batch is 10 units. The provisioning script reads back each unit after every eFuse write. Unit 4 shows a key digest that does not match the expected value, and units 1 to 3 passed. What is the right next step?',
          kind: 'security',
          choices: [
            {
              t: 'Stop the line, quarantine unit 4, and find the cause before unit 5',
              ok: true,
              why: 'A mismatch on a one-way write is exactly what the gate is for. Until you know whether it was the unit, the script or the key material, the next unit could fail the same way.',
            },
            {
              t: 'Re-run the digest write on unit 4 so it matches, then carry on with unit 5',
              why: 'eFuse bits can only be set, never cleared, so a second write cannot correct a wrong value. Hand rework also takes the unit outside the checked, scripted flow.',
            },
            {
              t: 'Carry on with the batch and quarantine all failures at the end, since 3 of 4 passed',
              why: 'If the cause is in the script or the key file, carrying on spends more units on the same fault. The pass rate so far does not tell you the fault is limited to one unit.',
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: operational changes',
      md: `The same ladder applies to changes with no eFuse in them. **Updates:** ship through A/B slots with app rollback enabled (it is off by default in ESP-IDF), make the self-test cover what the next update needs, and roll out in stages while watching the confirm rate from trial boots. **Firewall or server rules** (general practice): keep your existing management session open, apply the rule with an automatic revert after a few minutes unless you confirm it, and test from a second session and from one device before you confirm. **Key rotation:** keep the old key accepted until every device has shown it works with the new one, and decide in writing what happens to devices that were offline for the whole change.`,
    },

    `## Worked examples`,
    {
      t: 'worked',
      title: 'A staged plan for secure boot, flash encryption and debug lock on a small ESP32-S3 fleet',
      problem: `A product uses the ESP32-S3. The next production run is **200 units**; you have **5 development boards** you're prepared to lose. The target configuration is: Secure Boot V2 (RSA-3072) with **two** release-key digests (K0 in use, K1 as the spare) and the third slot revoked; flash encryption in release mode; JTAG closed; ROM download switched permanently to Secure Download Mode; app rollback and anti-rollback enabled with \`secure_version\` 1. Updates go over OTA with two app slots.

**Assumed for this example** (not stated by the course; replace with your own figures): the 200 units are new units provisioned in the factory, the pilot is 10 units kept in-house, and stages two and three are 50 and 140 units. Units already shipped without these features are outside this plan; the course doesn't cover enabling eFuse features on units in the field, so treat them as a separate decision.

Write the plan, stage by stage, with the gate for each stage.`,
      steps: [
        {
          ask: 'Which settings in the target configuration are one-way, and what does each leave as the way back?',
          md: `All of them are eFuse writes: the flash-encryption key and its read protection, the two digests, the revoke bit for slot 2, the Secure Boot enable, the release-mode bits (\`DIS_DOWNLOAD_MANUAL_ENCRYPT\`, the write-protected \`SPI_BOOT_CRYPT_CNT\`), the JTAG disable, Secure Download Mode, and every anti-rollback step.

After all of them the documented way back is a single path: **a signed OTA update** into the other app slot, with app rollback as the safety net. K1, in its own slot, is the spare key. Serial flashing of plaintext and JTAG are gone. Secure Download Mode keeps \`get-security-info\`, so the state can still be read over serial. So the plan has to prove the OTA path before the last of these writes, and it must not let anything raise the rollback floor early.`,
        },
        {
          ask: 'What happens before any board is touched?',
          md: `**Stage 1, inventory.** Read \`espefuse summary\` on all five boards and record chip revision and state. Archive the known-good signed images and the exact \`sdkconfig\`.

**On the host:** sign, verify, tamper with and wrong-key-sign test images with throwaway keys. Check the size: on the S3 the bootloader starts at \`0x0\` and the partition table at \`0x8000\`, so the signed bootloader must be under 0x8000 = 32,768 bytes. Check the partition table: \`ota_0\` and \`ota_1\`, no factory or test app (those would be an unversioned way past the floor), and every partition holding a secret marked encrypted.

**Stage 3, rehearsal.** Run the provisioning script under QEMU or with \`CONFIG_EFUSE_VIRTUAL\`, with read-back after each write. Gate: the script passes every time, and the virtual-eFuse option is confirmed off in the build you'll use next.`,
        },
        {
          ask: 'In what order do the reversible and one-way steps go on the development boards?',
          md: `Finish any JTAG debugging you need before this point, because JTAG closes as soon as a security feature is on.

**Board 1, most reversible form (stage 4).** Flash encryption in development mode, with secure boot and throwaway keys. The Secure Boot enable is already one-way here, but the board can still be re-flashed over serial with images signed by the throwaway key. Gate: \`espefuse summary\` shows an odd count in \`SPI_BOOT_CRYPT_CNT\`, still writable; a marker written to an encrypted partition can't be found in a flash dump; the product's functional tests pass; **an OTA update installs and boots** (this is stage 2, proving the way back, while serial flashing still works as a second way back). Also install a build that hangs at start-up and confirm the watchdog resets it, the previous app boots, and the floor hasn't moved.

**Board 2, one-way settings (stage 5).** The script's order: the flash-encryption key with read protection; the two digests; the revoke bit for slot 2; the Secure Boot enable; then the release-mode configuration and Secure Download Mode. (This course's sources fix the order up to the Secure Boot enable. Where the release-mode and Secure Download Mode writes go relative to it, take from Espressif's security guide for your chip and ESP-IDF version, and rehearse that exact order on boards 1 and 2.) Gate: the full verification list (signed images boot; a bit flip or a wrong-key image is refused; a plaintext serial flash fails; the firmware's start-up check reports release mode) **and** a signed OTA update boots and confirms, with the floor read back as 1.

**Board 3:** rehearse retiring K0 in favour of K1 (prove K1 boots, then revoke), so the spare key is known to work. Boards 4 and 5 stay as spares.`,
        },
        {
          ask: 'How do production keys and the pilot go in without risking the run?',
          md: `Generate the production keys inside the signing environment, never on a laptop, and run the **same script** with only the key material changed. **Stage 6, pilot:** provision 10 units. For each one the script reads back every write and logs the result against the serial number; any mismatch stops the line and the unit is quarantined, never reworked by hand. Then send the pilot one signed OTA update and wait for all 10 to confirm. Gate: 10 of 10 provisioned cleanly and 10 of 10 confirmed.`,
        },
        {
          ask: 'How is the rest of the run released, and what stops it?',
          md: `**Stage 7:** 50 units, then the remaining 140 (10 + 50 + 140 = 200). The same read-back gate applies to every unit. Stop criteria: any read-back mismatch; any unit that fails the post-provisioning boot test; in the field, any unit that falls back to its previous image or doesn't confirm an update. Pausing an update rollout costs nothing on units that haven't confirmed, because their floor hasn't moved.`,
        },
      ],
      takeaway:
        'Find the one way back that survives every one-way write (here, the signed OTA path), prove it on a board while a second way back still exists, and only then let the irreversible settings run from a script that has already passed in rehearsal. The pilot is the same script with production keys on a few units, gated by read-back.',
    },
    {
      t: 'worked',
      title: 'Splitting a key retirement so the rollout can be stopped',
      problem: `A fleet of **1,200** ESP32-C3 devices runs version 12, signed with release key K0 (slot 0). Slot 1 holds the K1 digest; slot 2 was revoked in the factory. K0 must be retired. A colleague proposes one release, version 13: signed with K1, it revokes slot 0 and raises the anti-rollback floor, and goes to every device at once. You own **5** development units provisioned like production. Rework the plan. The stage sizes below (1%, 10%, the rest) are an assumption for the example.`,
      steps: [
        {
          ask: 'Classify the changes in the proposed release by reversibility and blast radius.',
          md: `Moving to a K1-signed image: reversible while slot 0 still works, because a K0-signed image can still be installed. Revoking slot 0: one-way. Raising the floor: one-way. All three are delivered by an update, so all three have fleet-wide blast radius. Two one-way, fleet-wide changes in a single release is the most dangerous combination in the grid.`,
        },
        {
          ask: 'How should the release be split?',
          md: `Into two. **Version 13**, signed with K1, revokes nothing. It proves on each device that K1 works while K0 is still accepted. **Version 14**, signed with K1, revokes slot 0 and raises the floor to 14, and the device does that only after version 14 has booted, run its self-test and confirmed. A device that has never booted a K1 image keeps its way back.`,
        },
        {
          ask: 'Where is this rehearsed first?',
          md: `On all five development units: install 13, confirm it boots; install 14, then read back slot 0 revoked, slot 1 in use, slot 2 revoked. Offer an image signed with K0: refused. Offer a K1 image at version 14 or later: boots. Record the procedure and its results.`,
        },
        {
          ask: 'What are the stage sizes, and what stops each one?',
          md: `1% of 1,200 is **12** devices, 10% is **120**, and the rest is 1,200 - 12 - 120 = **1,068**. Version 13 goes out in those three stages, then version 14 does the same, each stage only after every device in the previous one has confirmed. Stop criteria: any device that falls back to its previous image, any device that doesn't confirm, and any device that reports a failed key check. Devices that are offline when version 13 is out must still receive 13 before 14 reaches them; the back end tracks which version each device has confirmed.`,
        },
      ],
      takeaway:
        'When one change contains several one-way steps, split it so the reversible part goes first and proves the ground the one-way part stands on, and make each one-way step happen only after the unit has shown it can carry on without the thing being removed.',
    },

    {
      t: 'predict',
      q: 'A team provisions a pilot of ESP32-S3 units with secure boot, flash encryption in release mode and ROM download mode permanently disabled. Only afterwards do they test OTA, and the update client fails on every unit because of a certificate error. What is the way back for these pilot units?',
      choices: [
        {
          t: 'There is none that changes the firmware; the units keep the build they have',
          ok: true,
          why: 'Release mode removed plaintext serial flashing, the disabled download mode removed esptool and espefuse, and JTAG closed when the security features went on. OTA was the only path left, and it is the thing that is broken.',
        },
        {
          t: 'Flash a fixed build over the serial port; the bootloader will encrypt it',
          why: 'That is how development mode behaves. Release mode takes away the encrypt-on-download path, and here the ROM download mode is disabled as well.',
        },
        {
          t: 'Connect a JTAG probe and write the fixed image directly to flash',
          why: 'On ESP32 chips JTAG stays disabled once any security feature is enabled, so the probe has nothing to attach to.',
        },
        {
          t: 'Clear the release-mode eFuses with espefuse and start again in development mode',
          why: 'eFuse bits can be set but never cleared, and with download mode disabled espefuse no longer works on the unit anyway.',
        },
      ],
      reveal: `Every control did its job. The failure was the order: the one path that would survive the lockdown was tested after the lockdown. Had the OTA test run on a development-mode board first, the certificate error would have cost a serial re-flash. This is why "prove the way back" is stage 2, and why it comes before any setting that removes the other ways back.`,
    },

    {
      t: 'callout',
      kind: 'decision',
      title: 'Design decision: what goes on the pilot units?',
      md: `**Option A: the pilot gets a recoverable configuration** (development-mode flash encryption, debug left open) so that pilot units can be fixed by hand. It feels safer, but the pilot then tests a different product from the one the fleet will run. Development mode isn't protection either: anyone holding a unit can flash a plaintext program of their own and read the flash through it.

**Option B: the pilot gets the full production configuration**, applied by the production script with production keys. A pilot unit that fails may be lost, but the pilot is small, the failure is found on 10 units instead of 200, and every gate has tested exactly what will ship.

**Chosen: B, with one refinement.** Where a control has a recoverable form that is itself acceptable for production (an erase-to-unlock debug setting combined with secure boot, for example), the pilot may use it and the decision to go permanent for volume is recorded separately. What the pilot must not do is run a configuration you don't intend to ship, because then the pilot proves nothing about the fleet.`,
    },

    { t: 'callout', kind: 'note', md: PAPER },
    {
      t: 'exercise',
      prompt: `A team has written this plan for the first production run of an ESP32-C3 product with secure boot, flash encryption in release mode, app rollback and anti-rollback. Read it as a reviewer.

1. Provision all 300 units with the production script and production keys.
2. Enable Secure Boot, then burn the read-protected flash-encryption key.
3. Leave the two unused digest slots empty for keys added later.
4. Flash a test build with \`secure_version\` 3 over serial onto fresh boards to check anti-rollback quickly.
5. Confirm the new image at the first line of \`app_main\`.
6. Verify that a probe can no longer attach. Sign off.
7. Test the OTA path on a production unit after the run is finished.

List every problem you find, say what goes wrong for each, and rewrite the plan as a sequence of stages with a gate after each.`,
      hints: [
        'Go through the plan line by line and ask, for each line, "if this step contains a mistake, which earlier step would have caught it?" Where the answer is "none", the order is wrong.',
        'Look at what the course says about read-protecting eFuse blocks once Secure Boot is on, about unused digest slots, and about flashing a higher-versioned app over serial when `otadata` is blank.',
        'For lines 5 to 7: when does the rollback floor move, what should run before confirming, and which way back is left after release mode?',
      ],
      solution: `**Problems.**

1. **No rehearsal and no pilot.** All 300 units take the one-way writes at once, with no virtual-eFuse or QEMU run and no development board first. A mistake in the script or the key reaches the whole run. Fix: rehearse, then development boards, then a small pilot gated by read-back.
2. **Wrong order.** Once Secure Boot is enabled, read-protecting further eFuse blocks is blocked by default, so the flash-encryption key can't be read-protected that way. Burn it before the enable or together with it.
3. **Unused slots left open.** Someone who can write eFuses could add their own key digest. Revoke unused slots before units leave the factory. (On the C3 you might keep one as a spare release key, but then it's provisioned with your key now, not left empty.)
4. **Floor moved by a test build.** With \`otadata\` blank, a higher-versioned app flashed over serial advances the eFuse floor at once. Those boards now refuse every release below 3, and steps of a small field have been spent. Keep test builds at the release's security version and label any board whose floor has moved.
5. **Confirm before self-test.** Confirming on the first line ends the trial and lets the floor advance before anything is checked. A release that can't start its update client is then stuck. Confirm only after a self-test of storage, the radio stack and the update client.
6. **One-direction, one-path verification.** Only the probe path was tested. The serial loader path and a plaintext flash attempt weren't, and nothing checked that the product and its update path still work.
7. **The way back tested last.** After release mode the OTA update is the only way to change the app. Testing it after 300 units are locked means a broken update client is found when nothing can be done about it.

**Rewritten plan.**

- *Stage 1:* read and record the state of the development boards; archive images and configuration; check the partition table (\`ota_0\`/\`ota_1\`, no factory app, secret partitions encrypted). Gate: records complete.
- *Stage 2 and 4:* on board 1, flash encryption in development mode with secure boot; prove an OTA update boots; prove a hanging build falls back without moving the floor. Gate: product tests, control tests, OTA all pass.
- *Stage 3:* run the provisioning script under QEMU or virtual eFuses in the order key with read protection, digests, revoke unused slots, Secure Boot enable, release mode. Gate: every read-back matches.
- *Stage 5:* board 2 in the full release configuration. Gate: tampered and wrong-key images refused; plaintext serial flash fails; probe and serial-loader read attempts fail; product works; a signed OTA update boots and confirms; floor reads back as expected.
- *Stage 6:* a pilot of a few units with production keys and the same script, each unit read back and logged by serial number. Gate: all pass, and an OTA update confirms on all.
- *Stage 7:* the rest in steps, stopping on any read-back mismatch or failed boot test.`,
    },

    `## A reusable pre-flight checklist

Here's the procedure condensed into a list you can copy into a release plan. Fill in every line before the first one-way step, and attach the evidence.

**Know what you're changing**
- [ ] Each control listed with its class (reversible, recoverable at a cost, one-way) and its blast radius.
- [ ] For each one-way step: what it removes, and what the way back is once it's done.
- [ ] The chip revision supports the scheme (for example, Secure Boot V2 on the original ESP32 needs v3.0 or later).

**Before anything is written**
- [ ] Current state of every unit read with a read-only tool and recorded.
- [ ] Known-good signed images, keys' public material and the exact build configuration archived.
- [ ] The way back proven on a real board, and written down.
- [ ] The sequence rehearsed where mistakes are free (QEMU, virtual eFuses, script with writes off); virtual eFuses off in shipping builds.

**Order**
- [ ] Updates signed and verified, and an update proven to install, before debug or download mode is closed.
- [ ] Keys written and checked before protect bits; protect bits before debug lock; the freezing step last.
- [ ] The vendor's documented order followed where it exists (on ESP32, read-protected keys before or with the Secure Boot enable).
- [ ] New signing key proven on the unit before the old one is revoked; the rollback floor moves only at confirm.

**Verification, both directions**
- [ ] The control works: every attack path it closes tested (probe, serial loader, external flash, tampered image).
- [ ] The product works: functional tests, boot time, self-test, and the next update.

**Rollout**
- [ ] Development unit in the reversible form, then in the final form.
- [ ] Pilot with the production script and keys; every unit read back and logged against its serial number.
- [ ] Stages and stop criteria written down before the rollout starts, with a named person who can stop it.
- [ ] Failed units quarantined, not reworked by hand.`,

    `## Harder application: a sensor network on the MSPM0L2228

Now transfer the method to a different product. A network of sensor nodes uses the MSPM0L2228. The nodes report to a gateway, which forwards to a server. Three changes are planned for the next quarter:

1. New nodes from the factory get SWD security level 1 with debug disabled and mass erase enabled, a changed BSL password, and static write protection of NONMAIN.
2. The nodes' update signing key is rotated. Assume, for this exercise, that the boot stage on the nodes can hold more than one key; check that in the documentation of whatever secure-boot stage you use (TI supplies an optional MCUboot-based one), because the course hasn't verified it.
3. A firewall rule on the gateway restricts which addresses may send update commands to the nodes.

Work through these on paper:

- Classify each change by reversibility and blast radius. Which one is applied per unit in the factory, and which reach the whole network at once?
- For change 1, write the bench order on three LaunchPads you own, including where the configuration values come from, what you prove before write protection goes on, and why a single wrong bit in a BCR value is more dangerous than a wrong choice.
- For change 2, write the two-release split and the rule for nodes that are offline during the rotation.
- For change 3, say how you'd apply the rule so that a mistake can't cut you off from the gateway, and how you'd confirm that legitimate update commands still get through.
- Write the stop criteria for each change, and the one documented way back for a node after all three are in place.

There's no single right plan. A good one has every one-way step after the test that would have caught its mistake, and a way back for each unit at every stage.`,

    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF v6.1: Secure Boot V2',
          url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/security/secure-boot-v2.rst',
          note: 'key digests, revocation, ordering with read-protected keys',
        },
        {
          title: 'ESP-IDF v6.1: Flash Encryption',
          url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/security/flash-encryption.rst',
          note: 'development and release modes',
        },
        {
          title: 'ESP-IDF v6.1: Security overview',
          url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/security/security.rst',
          note: 'JTAG, ROM download mode and Secure Download Mode',
        },
        {
          title: 'ESP-IDF v6.1: Over The Air Updates (OTA)',
          url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/system/ota.rst',
          note: 'app rollback and anti-rollback',
        },
        {
          title: 'TI MSPM0 L-Series Technical Reference Manual (SLAU847)',
          url: 'https://www.ti.com/lit/pdf/slau847',
          note: 'sections 1.4.2 and 1.4.3: NONMAIN security settings and the BSL',
        },
        {
          title: 'NIST SP 800-193: Platform Firmware Resiliency Guidelines',
          url: 'https://csrc.nist.gov/pubs/sp/800/193/final',
          note: 'protection, detection and recovery of firmware',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'Flash encryption in development mode burns the key and a counter bit into eFuse. Why does the lesson still class it as recoverable at a cost rather than one-way?',
      kind: 'security',
      choices: [
        {
          t: 'The board can still be re-flashed over serial',
          ok: true,
          why: 'The eFuse writes themselves are permanent, but the ROM download mode still accepts a plaintext image and the bootloader encrypts it. A mistake in the firmware can therefore still be corrected on the bench.',
        },
        {
          t: 'Development-mode eFuses can be cleared with espefuse once testing is finished',
          why: 'No eFuse bit can be cleared, in any mode. The class depends on whether a way to change the firmware remains, not on whether the bits can be undone.',
        },
        {
          t: 'The key is not burned in development mode, only generated in RAM until release mode',
          why: 'The bootloader writes the key to eFuse with read and write protection on the first boot in either mode. The modes differ in which further eFuses are burned.',
        },
        {
          t: 'Development mode leaves flash unencrypted, so nothing about the board has changed',
          why: 'The flash is encrypted in development mode. What stays open is the path that lets someone with the board flash and run their own plaintext program.',
        },
      ],
    },
    {
      q: 'A device type has one secure-boot digest slot and no revocation, as on the original ESP32 at revision v3.0. What does that mean for a staged key-rotation plan?',
      kind: 'arch',
      choices: [
        {
          t: "It has no rotation to stage; that key is the unit's key for life",
          ok: true,
          why: 'Rotation of the signing key needs a second slot to move to and a way to retire the first. With one slot and no revoke bit, a plan that promises rotation is one the hardware cannot carry out.',
        },
        {
          t: 'Stage it as usual, writing the new digest over the old one in a second release',
          why: 'An eFuse bit can be set but never cleared, so a digest cannot be overwritten with a different value.',
        },
        {
          t: 'Rotate by revoking the slot and letting the bootloader fall back to unsigned images',
          why: 'This chip has no revoke bit, and a secure-boot design never falls back to anything unverified. A unit that did so would have no secure boot at all.',
        },
      ],
    },
    {
      q: 'You are about to close the debug port and the ROM download mode on a development board of an ESP32 product. Of these steps, which has to come first?',
      kind: 'security',
      choices: [
        {
          t: 'Proving that a signed update installs and boots on the target',
          ok: true,
          why: 'Closing debug and the download mode leaves the signed update as the way to change the firmware. It has to be proven while other ways back still exist.',
        },
        {
          t: 'Locking the debug port, so that nobody can tamper with the unit during later tests',
          why: 'Locking first removes a way back before the remaining one has been shown to work. On your own bench units, tampering during testing is not the risk that matters.',
        },
        {
          t: 'Disabling the ROM download mode, since it is the easiest door for an attacker to use',
          why: 'How convenient a door is for an attacker says when it must be closed before shipping. It does not make it safe to close before the update path has been tested.',
        },
        {
          t: 'Raising the anti-rollback floor, to fix the starting version before anything else',
          why: 'The floor should move only after an image has run its self-test and confirmed. Raising it first spends a one-way step with nothing yet proven.',
        },
      ],
    },
    {
      q: 'An MSPM0L2228 board was meant to get a level 1 configuration with mass erase enabled. The engineer typed the BCR value by hand and one bit is wrong in the mass-erase field. What is the likely result?',
      kind: 'arch',
      choices: [
        {
          t: 'That field falls to its most secure state',
          ok: true,
          why: 'Critical fields are matched as 16-bit patterns, and a value that matches none falls to the most secure state. The mass erase you planned as the way back may no longer be available.',
        },
        {
          t: 'The chip ignores the invalid field and uses the factory default, level 0',
          why: 'Falling back to the open default would let a single bit flip unlock the chip. The design goes the other way for exactly that reason.',
        },
        {
          t: 'The boot configuration routine rejects the whole image, so the board stays blank',
          why: 'Nothing in the course describes the configuration being rejected as a whole. The behaviour described is per field, and it moves towards more security.',
        },
      ],
    },
    {
      q: 'After enabling a lock on a test unit, the team confirms that their IDE can no longer read the chip. What is still missing before the lock counts as verified?',
      kind: 'security',
      choices: [
        {
          t: 'Other read paths, and proof the unit still updates and works',
          ok: true,
          why: 'The debug port, the serial loader and any external flash are separate paths with separate locks. And a control is only verified when the product, including its update path, still works with it on.',
        },
        {
          t: 'Nothing, because the IDE uses the debug port and the debug port is the only way to read flash',
          why: 'A ROM or serial loader and a clip on an external flash chip are both read paths that do not go through the debug port.',
        },
        {
          t: 'A second attempt with the same IDE after a power cycle, to show the lock survives reset',
          why: 'A power cycle check is useful, but repeating the same tool still tests one path in one direction.',
        },
      ],
    },
    {
      q: 'A pilot of 10 units passes provisioning, and an OTA update is sent to them. Nine confirm; one boots the new image, then falls back to the previous one on the next reset. What should happen to the wider rollout?',
      kind: 'concept',
      choices: [
        {
          t: 'Hold it until the fallback is explained',
          ok: true,
          why: 'A fallback is one of the stop criteria. The A/B design saved that unit, and the next stage would put the same fault on many more units before anyone understood it.',
        },
        {
          t: 'Continue, because 90% confirmed and the A/B design will catch any other failures',
          why: 'The fallback protects each unit, but it does not explain the fault. A cause tied to a hardware variant could hit a large share of the next stage.',
        },
        {
          t: 'Continue, but raise the rollback floor first so that failing units cannot fall back',
          why: 'That turns a recoverable failure into units with no image they are allowed to run. The floor should only move on units that have confirmed.',
        },
      ],
    },
    {
      q: 'You need to add a rule on a remote gateway that limits which addresses may send update commands. The gateway is your only access path to the nodes behind it. Which way of applying it matches the lesson?',
      kind: 'concept',
      choices: [
        {
          t: 'Apply it with an automatic revert, test from a second session, then confirm',
          ok: true,
          why: 'If the rule cuts you off, it removes itself, and your open session is still there. Testing from a second session and a device shows the legitimate path still works before the change becomes permanent.',
        },
        {
          t: 'Apply it, close the session, and reconnect to check that the rule is in place',
          why: 'If the rule is wrong, reconnecting is exactly what fails, and the session you closed was the way back.',
        },
        {
          t: 'Apply it to all gateways at once so that every site is protected at the same moment',
          why: 'That gives a reversible change the largest blast radius before anyone has seen it work on one gateway.',
        },
      ],
    },
    {
      q: 'A one-way setting is applied by a factory script. Which record lets you tell later which units are in which state?',
      kind: 'concept',
      choices: [
        {
          t: 'Per-unit read-back results logged against each serial number',
          ok: true,
          why: 'Reading the state back after each write and logging it per unit turns "the script ran" into evidence of what each unit actually holds, and it is what lets you find and quarantine the ones that differ.',
        },
        {
          t: 'The build configuration file, since every unit was built with the same settings',
          why: "A build can have a feature selected while a unit never had the eFuse burned. The unit's own bits are the truth, not the configuration that produced the image.",
        },
        {
          t: "The script's exit status at the end of the batch, since it would fail on any error",
          why: 'One exit status for a batch cannot say which unit differed, and a script without read-back checks may not notice a wrong value at all.',
        },
      ],
    },
  ],
} satisfies Lesson;
