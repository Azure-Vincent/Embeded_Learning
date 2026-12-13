import { widget, FICTIONAL } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const KESTREL = String.raw`
                          KESTREL FC-1  (fictional flight controller)

   J7 USB-C ----------------+                              +--------- J8 SWD pads (6)
   (config, firmware load)  |                              |          TP9/TP10 console UART
                            |                              |
   SW1 BOOT button ---------+--[ strap pin ]               |
                            |                              |
                 +----------+------------------------------+---------+
   Y1 crystal ---|                 U1  MCU                            |--- SPI1 --- U3 IMU (gyro + accel)
                 |   internal flash: bootloader + application         |
   J1 battery -->|   fuses: boot key hash, lifecycle, debug lock      |--- SPI2 --- U2 SPI NOR flash
   via power     |                                                    |             (parameters, geofence,
   module: 5 V,  |                                                    |              mission)
   V-sense,      +--+--------+----------+-----------+-----------+-----+
   I-sense (ADC)    |        |          |           |           |
                    | I2C1   | UART2    | UART3     | UART4     | 4 x motor command
                    |        |          |           |           |
       U4 baro -----+        |          |           |           |
       U6 secure ---+        |          |           |           |
          element   |        |          |           |           |
                    v        v          v           v           v
               J3 mast connector:      J4 telemetry J5 RC       J6 ESC outputs
               compass (I2C1) and      radio        receiver
               GNSS (UART2), 20 cm cable

   J9 microSD socket (SDIO): flight logs, firmware update file read by the bootloader
`;

const TIDEWATER = String.raw`
   TIDEWATER PC-2  (fictional pump-station controller)

   U1  MCU, internal flash (bootloader + application). SWD on test pads TP1-TP5, bottom side.
   U2  I2C EEPROM, 8-pin SOIC: sensor calibration and the maximum-pressure limit.
   U3  Wi-Fi module on UART1, runs its vendor's firmware, AT-style commands.
       Its own strap pin and UART are on pads TP6-TP8.
   U4  RS-485 transceiver -> J2 terminal block: Modbus RTU from the plant controller.
   J3  4-20 mA pressure sensor input, on a 30 m cable to the pipe.
   K1  relay -> J4 terminal block: switches the pump contactor.
   J5  microSD socket behind the service door: configuration import/export,
       firmware update file.
   J6  3-pin console UART header (inside the enclosure).
   JP1 boot jumper: selects the MCU's ROM serial bootloader on the console UART.
   J1  24 V DC supply input.
   Y1  32.768 kHz crystal and coin cell for the real-time clock: pump schedule,
       log timestamps.
   Enclosure: four screws. Service door: quarter-turn latch, no lock.
`;

export default {
  id: 'def-a-board-surface',
  title: 'Hardware trust boundaries and the board as attack surface',
  minutes: 55,
  summary:
    'You learn to read a circuit board as components and the wires between them. Then you list every place an adversary can observe, modify or interrupt a signal, draw the trust boundary where it really is, and give each item a control.',
  skills: ['def-a-board-enumerate', 'def-a-board-boundary', 'def-a-board-controls'],
  blocks: [
    `## What a board-level attack surface is

The board-level attack surface is every place on a circuit board where an adversary holding it can observe, modify or interrupt a signal: external memory chips, buses between chips, test pads, strap pins, connectors, sensors, and the power and clock inputs. Enumerating it is part of threat modelling for any product that leaves the building.

A threat model built from the feature list misses most of this surface. For example, the model of a small UAV flight controller may list "firmware update", "telemetry radio" and "USB" as entry points, with secure boot on, the update signed and the radio link authenticated. The bottom side of the same board carries an eight-pin flash chip, six gold pads in a row, a card socket, a tactile button labelled BOOT, and a cable that runs twenty centimetres up a mast to a GPS puck. None of the three entry points covers these. The model describes the product as its firmware and its links, while an adversary holding the board has a set of chips and the copper between them.

The Threat modelling lesson gave you the four questions and an inventory of entry points. The Physical tampering lesson covered enclosures and tamper response. This lesson supplies the systematic step between them: a method that starts from the schematic instead of the feature list, so that nothing with a pin on it is forgotten.

## Theory: components, wires and three verbs

A board is a graph. The nodes are **components**: every packaged part, connector, socket, switch and test pad. The edges are **nets**: the copper connecting pins. For security purposes the graph has one rule:

> What happens *inside* a package is as protected as that package makes it. What travels *between* packages is on exposed copper.

For each net, ask what an adversary with access can do, using three verbs:

| Verb | Meaning | Typical tool (concept) | Property lost |
|---|---|---|---|
| **Observe** | Read the signal | Logic analyser on a pad, pin or via | Confidentiality |
| **Modify** | Inject, replace or replay a signal; substitute the component at one end | A wire to another device, an [[Interposer]], a swapped chip | Integrity, authenticity |
| **Interrupt** | Stop or delay the signal | Cut trace, held bus line, removed part | Availability, and sometimes a security decision that fails open |

A [[Trust boundary]], from the Threat modelling lesson, is a line that data crosses between parts trusted to different degrees. On hardware, the boundary is **not the edge of the PCB and not the enclosure**. An enclosure costs the adversary time (and may trigger a tamper response); it does not change what the wires carry. The boundary runs around each package you have reason to trust, and sometimes, as the previous lesson showed, around a region inside one package. Everything that crosses that line is [[Attack surface]].

How much access to assume is a threat-model decision. A remote-only adversary reaches none of the copper. An adversary with a stolen or purchased unit and a week reaches all of it. For any product that leaves your building, plan for the second.

## How the surface appears on a real board

Nine kinds of item recur. Each entry below says what the item is, how an attack through it works in principle, and what limits it.

### 1. External memory

A serial flash or EEPROM in its own package holds code or data outside the MCU. Its pins are a complete, documented interface: the Firmware extraction lesson in Debugging showed that it can be read in circuit or after removal. Reading gives the contents. Writing, or substituting a prepared chip, gives control of whatever the MCU later reads from it *without checking*. A less obvious variant is a device that answers one way while the image is being verified and another way when it is later re-read for use. The principle that defeats it is to **use the bytes you verified**: verify a copy in RAM and execute or parse that copy, or re-verify at each use.

Controls: authenticate what is read (signature or MAC), encrypt what is secret (the Flash encryption lesson), and bind stored data to the device and to a version so that an old or foreign copy is refused.

### 2. Buses between chips

I2C, SPI and UART lines between the MCU and a sensor, a radio module or a secure element carry data in the clear by default. The Protocols section taught you to decode them; so can anyone else. The previous lessons showed what follows when a security decision crosses such a bus unauthenticated. Shared buses add reach: on I2C every device sees all traffic and any device can hold a line low, so one bus that serves both a secure element and an external connector exposes the first through the second.

Controls: keep security-relevant traffic off shared and off-board buses; authenticate and, where needed, encrypt at the message level; treat any module with its own firmware as a separate party.

### 3. Test points and debug headers

Production test needs access: SWD or JTAG pads, a console UART, pads on bus nets for in-circuit test, unpopulated footprints for a development connector. Each is a labelled, convenient attachment point. The Debug port lesson covered closing the port itself; this lesson adds the inventory question: *which nets have pads at all?* A test pad on a SPI flash's data line or on a strap pin is surface even with the debug port locked.

Controls: lock (fuse-disable or authenticate debug; remove the console's command interpreter from production builds, keeping at most a one-way log), and minimise (no pads on sensitive nets where the test strategy allows; pads under a shield or component are a delay, not a lock).

### 4. Boot-mode strap pins

A [[Strapping pin]] is sampled at reset to choose how the chip starts, typically between running from flash and entering a ROM loader on UART or USB. A button, a jumper or a bare pad on that net lets anyone holding the board select the loader. What the loader then permits is decided by the chip's fuses: on some parts it can read and write flash freely until download mode is disabled or restricted.

Controls: lock the mode in fuses where the chip allows it, so that the pin no longer matters; where it does not, the loader's behaviour has to be acceptable (for example, mass erase before any access). Remember that the strap is read at reset, so the reset net is part of this item.

### 5. Sensors: inputs from a world the adversary shares

A sensor reports a physical quantity, and the adversary can act on the physical quantity without touching the board. This is surface that no enclosure covers.

- **Satellite navigation.** Most civil signals carry no authentication the receiver can check, and they arrive far weaker than a nearby transmitter. A receiver can therefore report a confident, wrong position or time. Authenticated signals are being introduced on some systems; receiver support varies, so check the module.
- **Inertial sensors.** MEMS gyroscopes and accelerometers contain a small vibrating or suspended mass. Published research has shown that sound near the structure's resonant frequency can produce false readings.
- **Magnetometers, light, temperature, analogue lines.** A magnet, a lamp, a heat source, or interference coupled onto a long cable changes the reading.
- **The sensor's bus.** Item 2 applies: the readings can be replaced on the wire.

A sensor value cannot be authenticated the way a message can, because the real world does not sign anything. The controls are detective: range and rate-of-change limits, cross-checks between independent sensors measuring related quantities (does GNSS velocity agree with integrated acceleration? does barometric altitude agree with GNSS altitude?), and a defined safe behaviour when they disagree.

### 6. Actuators and outputs

Output nets are surface in two ways. An exposed command line can be driven by something other than the MCU, and the actuator does not know the difference. And outputs are where a successful attack on anything else becomes physical: a motor, a valve, a lock. Limits enforced close to the actuator, independently of the main firmware where the hazard justifies it (a hardware interlock, a current limit, a watchdog that forces a safe state), bound the consequence of everything upstream.

### 7. Removable storage and service connectors

A card socket or USB port is a designed-in way to present data to the device. The contents are attacker-chosen input in three layers: the file system structures (a parser the Buffer overflows lesson applies to), the file contents (configuration, scripts, update images), and anything the device *writes* there (logs with positions, keys or personal data that leave with the card).

Controls: authenticate anything that changes behaviour (signed updates and signed or MAC-protected configuration), parse defensively, and decide what may be written to removable media in the clear.

### 8. Power and clock inputs

The supply and the clock are inputs too. The Fault injection lesson covered deliberate glitches on both. Beyond glitches: removing power at a chosen moment interrupts a write (a counter update, a log entry, a lifecycle transition); a clock source outside the package (crystal, oscillator, or a time signal) can be altered to stretch timeouts or shift time; and a real-time clock that can be reset by removing a coin cell lets someone rewind the device's idea of the date, which matters for certificate validity and schedules.

Controls: brown-out and clock-failure detection configured to reset, write sequences that are safe against interruption (the Secure update lesson's rule), time that is checked against a monotonic counter or an authenticated source before it is used for a security decision.

### 9. Counterfeit or substituted components

The board is built from parts you did not make. A remarked or recycled part may fail early. A clone may behave like the original in the functional test and differ in what matters here: a flash without the protection register you rely on, a microcontroller whose read-out protection is weaker, a "secure" part with none of the countermeasures. A part can also be substituted deliberately, in the supply chain or at a repair bench, and a small extra device can be added to a bus.

Controls: buy through authorised channels with traceability, inspect incoming parts, read identifiers in production test ([[JEDEC ID]] of flash, [[IDCODE]] of the MCU) and compare with expected values, and for parts that support it, authenticate cryptographically (a secure element can prove it holds a vendor-provisioned key). An identifier check finds mistakes and crude substitution; it does not stop a part built to lie. The supply-chain lessons later in this section take this further.

## The method

1. **Inventory components** from the bill of materials *and* the layout: include connectors, sockets, switches, jumpers, test pads and unpopulated footprints.
2. **Inventory nets that leave a trusted package.** For each: what it carries, in which direction, and where it can be touched (connector outside the enclosure, pad, exposed pin, buried under a ball-grid package).
3. **Draw the boundary** on the block diagram around the packages that hold secrets or make security decisions. Be honest about what earns a place inside.
4. **For each crossing, apply the three verbs** and write the consequence of each in terms of an asset.
5. **Assign one primary control** to each item, chosen from five:

| Control | Meaning | Example |
|---|---|---|
| **Lock** | Remove or permanently disable the interface | Debug disabled by fuse; download mode disabled; connector not fitted and pads not routed |
| **Authenticate** | Accept data only with proof of origin and freshness | Signed update file; MAC on stored parameters; challenge-response with a secure element |
| **Encrypt** | Make observation useless | Encrypted external flash; encrypted bus session |
| **Detect** | Notice and respond to what cannot be prevented | Sensor cross-checks; tamper switch; version counters; logging to protected storage |
| **Accept** | Record the residual risk and the reason | "Motor command lines can be driven externally by someone who already holds the airframe" |

6. **State how each control is verified.**

The order of the table is roughly the order of preference. An interface that does not exist needs no further thought. Encryption without authentication protects secrecy only, as Embedded Security stressed. "Accept" is a legitimate entry when it is written down with a reason; an item missing from the table is not accepted, only unexamined.

## Worked example: Kestrel FC-1`,
    {
      t: 'callout',
      kind: 'note',
      md: FICTIONAL + ` Kestrel FC-1 is invented for this lesson and does not describe any real flight controller.`,
    },
    {
      t: 'ascii',
      text: KESTREL,
      caption:
        'Block diagram of the fictional Kestrel FC-1. The trust boundary is drawn around two packages only: U1 (the MCU) and U6 (the secure element). Every line in the diagram crosses it.',
    },
    `**Assets** (from the product's threat model): control of the aircraft; the geofence and mission; the firmware's integrity; the device identity key in U6; flight logs, which contain positions.

**Adversaries:** someone who recovers a crashed or stolen aircraft; someone near the aircraft in flight; a repair shop; a parts supplier.

**Boundary:** U1 and U6 are the only packages that hold secrets or make decisions. The IMU, barometer, flash, card and every connector are outside. Before reading the table, test your reading of the diagram.`,
    {
      t: 'predict',
      q: 'The secure element U6 shares bus I2C1 with the barometer, and I2C1 also runs up the mast cable to the external compass on J3. What does that give a person who can plug a small device into the J3 cable, without opening the enclosure?',
      choices: [
        {
          t: "A position on the secure element's bus: its traffic can be seen and disturbed",
          ok: true,
          why: "Every device on an I2C bus sees all traffic and can drive the lines. Routing the bus to an external connector moves the secure element's interface outside the enclosure.",
        },
        {
          t: 'Nothing new, because the secure element only answers commands sent to its own address',
          why: 'Addressing selects the responder; it does not hide the bytes. Anything on the wires can read traffic to any address and can send to that address too.',
        },
        {
          t: 'Access to the compass only, because connector pins are isolated from on-board devices',
          why: 'A connector is a continuation of the net. Unless a separate bus or a bus switch is fitted, the pins are electrically the same wire.',
        },
        {
          t: 'The identity key, because I2C devices return their memory contents to any controller',
          why: "A secure element exports no private key over any bus. The exposure is of the commands and replies, and of the bus's availability.",
        },
      ],
      reveal:
        'This is found from the schematic alone, before any firmware exists, and the fix is free at design time: give U6 its own bus, or put the external compass on a separate one. It is a *lock by design*: remove the path. If the board is already built, the fallback is to authenticate and encrypt the U6 session and to accept that the external device can stall the bus.',
    },
    `| # | Item | Observe / modify / interrupt gives | Control | Verified by |
|---|---|---|---|---|
| 1 | U2 SPI flash (parameters, geofence, mission) | Read mission and geofence; **modify geofence or tuning**; swap chip | **Authenticate:** MAC over each record with a device key, plus a version counter in U1. **Encrypt** mission data. | Alter one byte on a development unit: record rejected, safe defaults loaded, event logged |
| 2 | I2C1 to U6 secure element | Forge or replay replies; stall bus | **Lock by design:** move U6 to a dedicated bus. **Authenticate:** paired, challenge-bound replies (previous lesson) | Host-side test double returns forged and replayed replies: rejected |
| 3 | I2C1 to barometer and J3 compass | False altitude or heading | **Detect:** cross-check against GNSS and inertial estimates; bounded rate of change | Simulation with injected offsets: estimator flags inconsistency |
| 4 | J3 GNSS UART | False position and time (by signal, or on the wire) | **Detect:** consistency with inertial dead-reckoning; position jumps rejected; defined behaviour on loss of trust (hold, land) | Replay of recorded logs with a synthetic position jump in simulation |
| 5 | U3 IMU on SPI1 | False rates by acoustic interference or on the wire | **Detect:** range and variance checks; mechanical damping. **Accept** residual risk for wire-level substitution (requires opening the airframe) | Bench test of the range checks; decision recorded |
| 6 | J4 telemetry radio UART | Commands injected at the connector | **Authenticate** at message level, end to end with the ground station, so the radio module and its wiring are untrusted | Unsigned and replayed messages on the UART are dropped |
| 7 | J5 RC receiver input | Stick commands injected at the connector | **Accept** for physical access to the airframe; **detect** implausible input; link security belongs to the receiver | Decision recorded with reason |
| 8 | J6 motor command outputs | Motors driven by another source | **Accept:** requires hands on the airframe. Arming logic stays in U1 | Decision recorded |
| 9 | J7 USB | Configuration changes; firmware load | **Authenticate:** signed firmware only; configuration changes require an authorised session while disarmed | Unsigned image refused; configuration write refused when armed |
| 10 | J8 SWD pads, console UART | Full read and control of U1 | **Lock:** debug disabled by lifecycle fuse; console transmit-only in production | Probe fails to connect on a secured unit; console ignores input |
| 11 | SW1 BOOT strap | ROM loader selected at reset | **Lock:** loader disabled or restricted in fuses | Hold SW1 through reset on a secured unit: no loader access to flash |
| 12 | J9 microSD | Read logs; plant update file or malformed file system | **Authenticate** update file (signature and version). **Encrypt** logs to an operator key. Defensive parsing | Tampered and downgraded update files refused; fuzzed card images do not crash a host build of the parser |
| 13 | J1 power, V/I sense | Brown-out at a chosen moment; false battery reading | **Detect:** brown-out reset; interruption-safe writes; plausibility of battery values | Power-cut test during parameter and counter writes |
| 14 | Y1 crystal | Altered timing | **Detect:** clock-failure detection where the MCU has it. **Accept** otherwise | Feature enabled and checked in a register dump |
| 15 | All parts: substitution | Weaker or altered component | **Detect:** authorised sourcing; flash JEDEC ID and MCU identifier checked in production test; U6 proves a vendor-provisioned key | Production test log per unit |

The table supports three observations.

The three entry points of a feature-list model ("firmware update", "telemetry radio" and "USB") are items 6, 9 and part of 12. Twelve more came from the schematic.

Row 1 has the largest consequence. Secure boot protects the firmware, but the *data* steering the firmware (geofence, tuning) sits in an unauthenticated chip, and a correct program faithfully executes a modified geofence.

"Accept" appears four times, each with a reason tied to what the adversary must already have. A blank row carries no such reason.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Common mistake: drawing the trust boundary around the enclosure',
      md: `"It is inside the box" is the reasoning behind unauthenticated parameter storage, plain buses to security chips and live debug pads. The enclosure belongs in the threat model as a *delay* and, with a tamper switch, as a *detector*. It is never the reason a wire needs no control. A related mistake is trusting a component because it is on your own board: a radio module, a GNSS receiver and a display controller all run firmware you did not write and cannot verify, so they sit outside the boundary and what they send is input.`,
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Design decision: authenticate the stored parameters, or move them inside?',
      md: `For row 1 there were three candidates. **Move the parameters into internal flash:** the boundary then covers them and the item disappears, which is the strongest answer; it was rejected here only because the mission store exceeds the internal flash that is free. **Encrypt the external flash:** hides the mission, but a modified ciphertext still decrypts to *something*, and an old valid copy can be written back. **MAC each record with a device-unique key and keep a version counter inside U1:** modification and transplanting between aircraft are detected, and rollback is detected by the counter. The design uses the third for integrity and adds encryption for the mission's secrecy. The small safety-critical subset (geofence limits, failsafe settings) is additionally mirrored in internal flash. The general rule: first try to remove the crossing, then authenticate, then add encryption if there is something to hide.`,
    },
    `## Your turn: Tidewater PC-2`,
    {
      t: 'ascii',
      text: TIDEWATER,
      caption:
        'Component list of the fictional Tidewater PC-2. It switches a pump on a schedule and on remote command, and stops the pump if pressure exceeds a limit.',
    },
    {
      t: 'exercise',
      prompt: `Start with one focused question. The over-pressure stop is the product's safety function. Which **single component** on the list could be replaced or rewritten, with the firmware untouched and still passing secure boot, to raise the pressure at which the pump stops? Answer with its reference designator.`,
      hints: [
        'Secure boot protects the code. Where does the code get the number it compares the pressure against?',
        'Look for a memory device outside the MCU package.',
      ],
      answer: {
        type: 'text',
        accept: ['.*\\bu2\\b.*', '.*eeprom.*'],
        nudge: 'Find the part that stores the limit. It is not inside U1.',
      },
      solution: `**U2**, the I2C EEPROM. It holds the maximum-pressure limit and the sensor calibration, both of which change when the pump stops. An eight-pin SOIC can be rewritten in circuit through its own pins or swapped. (J3 is a good second thought: a false 4-20 mA signal also defeats the stop, and that is a sensor-input problem with a different control.)`,
    },
    {
      t: 'exercise',
      prompt: `Now do the full enumeration for Tidewater PC-2. Assume the adversary is (a) a person with a few minutes at the cabinet and (b) a person who takes a unit away for a week.

1. Draw the trust boundary: which packages are inside?
2. List every item of surface. Aim for at least twelve.
3. For each, write the consequence of observe / modify / interrupt in one line, assign lock, authenticate, encrypt, detect or accept, and state the verification.
4. Mark the three items you would fix first and say why.`,
      hints: [
        'Work down the component list in order and do not skip the ones that seem dull (J1, Y1, the enclosure).',
        "U3 runs someone else's firmware and has its own strap and UART pads. Is it inside your boundary? What does U1 accept from it?",
        'Which items can be reached with the service door open and the main enclosure closed? Those matter most for adversary (a).',
        'Trace the safety function end to end: sensor, calibration, limit, comparison, relay. Each hop is a row.',
      ],
      solution: `One reasonable answer. Yours may differ in controls; it should not be missing rows.

**Boundary:** U1 only. U3 is a separate computer with its own firmware and its own exposed boot interface, so it is outside, along with U2 and everything on a connector.

| # | Item | Consequence | Control | Verification |
|---|---|---|---|---|
| 1 | U2 EEPROM | Limit and calibration modified: **safety function defeated** | **Authenticate** (MAC with device key + version counter in U1); hard upper bound for the limit compiled into firmware; or move the limit into internal flash | Modify a byte on a development unit: unit refuses to run the pump and reports a fault |
| 2 | I2C bus to U2 | Same as 1, by interposer | Covered by the MAC on the data | Same test with a host-side fake EEPROM |
| 3 | J3 4-20 mA input | False low pressure; open circuit | **Detect:** below 4 mA or above 20 mA is a fault that stops the pump; rate-of-change and stuck-value checks; where the hazard justifies it, an independent mechanical pressure switch in series with the contactor | Bench test with a loop calibrator on your own unit; simulation of stuck and out-of-range values |
| 4 | K1 / J4 relay output | Contactor driven externally | **Accept** (cabinet wiring access equals control of the pump anyway); relay de-energised = pump off, so loss of the controller fails safe | Decision recorded |
| 5 | J2 RS-485 Modbus | Commands and setpoints from anything on the pair; Modbus RTU itself has no authentication | **Authenticate** if the plant controller supports a secured profile; otherwise **detect/limit:** firmware-enforced bounds that no Modbus write can exceed, and logging; network segmentation is covered later in this section | Out-of-bounds writes rejected |
| 6 | U3 Wi-Fi module and UART1 | Module compromise or UART injection yields remote commands | **Authenticate** end to end between U1 and the server, so U3 is only a pipe; U1 parses its replies defensively | Forged frames on UART1 are dropped; fuzz the response parser on the host |
| 7 | TP6-TP8 (U3 strap and UART) | Module firmware replaced | **Lock** if the module supports it; otherwise covered by row 6 | Check module documentation; test on your own unit |
| 8 | TP1-TP5 SWD | Read and modify U1 | **Lock:** debug disabled in the secured lifecycle state | Probe cannot attach |
| 9 | J6 console UART | Commands, information leak | **Lock:** no command shell in production; output limited | Input ignored on a production build |
| 10 | JP1 boot jumper (+ reset, J6) | ROM serial loader gives flash access | **Lock:** loader disabled or made to mass-erase first, by the chip's protection settings | Fit jumper on a secured unit: no read access |
| 11 | J5 microSD | Planted configuration or update; malformed file system; exported configuration read | **Authenticate** update and configuration files; defensive parsing; no secrets in exports. **Highest priority for adversary (a):** the door has no lock | Tampered and downgraded files refused |
| 12 | J1 24 V supply | Power cut during a write; brown-out | **Detect:** brown-out reset; interruption-safe writes; pump off on reset | Power-cut test during an EEPROM update |
| 13 | Y1 / coin cell RTC | Time rewound or stopped: schedule shifted, log timestamps falsified | **Detect:** monotonic counter alongside timestamps; refuse time earlier than the last recorded; resynchronise from the authenticated server | Remove the cell on a test unit: time flagged invalid |
| 14 | Enclosure and service door | Access to items 8 to 10 (screws) and 11 (latch) | **Detect:** door and lid switches logged and reported; a lock on the door | Opening is reported to the server |
| 15 | Component substitution | Altered U2, cloned U1 or U3 | **Detect:** authorised sourcing; identifier checks in production test | Test log per unit |

**Fix first:** row 1 (the safety limit is modifiable without touching firmware), row 11 (reachable in seconds through an unlocked door) and row 10 or 8 (whichever leaves U1's flash open, since every MAC key lives there). Row 3 comes next: a sensor input cannot be authenticated, so the fault-range checks and an independent interlock carry the safety case.`,
    },
    widget(
      'threat-model',
      { template: 'blank' },
      'Optional: record your Tidewater PC-2 table here. Put each surface item under entry points, with its control as the mitigation, and export it to your notebook. The worksheet is a note-taking aid; it does not grade the content.',
      'Worksheet: Tidewater PC-2 surface',
    ),
    `## How you detect gaps in someone else's enumeration

- Count components on the bill of materials and rows in the table. Every part with a data or control pin should be traceable to a row or covered by one.
- Ask for the layout, not only the schematic. Test pads and unpopulated footprints live there.
- For each stored value that changes behaviour (limits, calibration, feature flags, network addresses): where is it stored, and what authenticates it?
- For each module with its own firmware: what does the main MCU accept from it without checking?
- For each "accept": is there a reason that names what the adversary must already have?
- Is any security chip on a bus that also reaches a connector?

## Verifying the result

The table's last column is a test plan. Run it on development units you own and in host builds: altered storage is rejected, forged bus replies are rejected, debug and loader are closed in the secured state, tampered removable media are refused, out-of-range sensor values lead to the defined safe behaviour. Then repeat the *inventory* at each hardware revision; a new test pad or a bus moved to a connector changes the surface without changing a line of code. MITRE EMB3D catalogues threats to embedded devices by device property and is a useful cross-check that no category has been missed.

## Harder application

Kestrel FC-1 gains a companion computer: a Linux single-board computer on a second PCB, connected to U1 by a UART and powered from the same battery, which runs a camera and computes navigation corrections that it sends to the flight controller. It has its own SD card, USB ports, Wi-Fi and a debug console.

Redraw the block diagram and the boundary. Decide whether the companion computer is inside or outside the flight controller's trust boundary and defend the choice. List what U1 should accept from it, with what limits, and what should never be delegated to it. Identify which rows of the original table change and which new rows appear. Finally, state how the previous lesson's two-world idea could reduce what must be trusted on each side of that UART.`,
    {
      t: 'refs',
      items: [
        {
          title: 'MITRE EMB3D: threat model for embedded devices',
          url: 'https://emb3d.mitre.org/',
          note: 'Threats organised by device properties, with mitigations',
        },
        {
          title: 'CWE-1299: Missing Protection Mechanism for Alternate Hardware Interface',
          url: 'https://cwe.mitre.org/data/definitions/1299.html',
        },
        {
          title: 'CWE-1191: On-Chip Debug and Test Interface With Improper Access Control',
          url: 'https://cwe.mitre.org/data/definitions/1191.html',
        },
        {
          title: 'CWE-1263: Improper Physical Access Control',
          url: 'https://cwe.mitre.org/data/definitions/1263.html',
        },
        {
          title: 'CWE-1357: Reliance on Insufficiently Trustworthy Component',
          url: 'https://cwe.mitre.org/data/definitions/1357.html',
        },
        {
          title: 'CWE-345: Insufficient Verification of Data Authenticity',
          url: 'https://cwe.mitre.org/data/definitions/345.html',
        },
        {
          title: 'MITRE ATT&CK for ICS',
          url: 'https://attack.mitre.org/matrices/ics/',
          note: 'Adversary techniques against control systems, for the sensor and actuator rows',
        },
        {
          title:
            'SAE AS5553: Counterfeit Electrical, Electronic, and Electromechanical (EEE) Parts; Avoidance, Detection, Mitigation, and Disposition',
          url: 'https://www.sae.org/',
          note: 'Standard title; search the SAE site for the current revision',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'Where does the hardware trust boundary of a typical microcontroller product run?',
      kind: 'arch',
      choices: [
        {
          t: 'Around each package that holds secrets or makes security decisions',
          ok: true,
          why: 'Inside a package, signals are not practically reachable; between packages they are on copper. The boundary follows that physical fact.',
        },
        {
          t: 'Around the enclosure, because nothing inside can be reached without opening it',
          why: 'Opening an enclosure takes minutes and changes nothing about what the wires carry. It is a delay and possibly a detector.',
        },
        {
          t: 'Around the PCB edge, because all on-board nets belong to one design team',
          why: 'Ownership of the design does not protect a trace. Any on-board net can be observed and driven by someone holding the board.',
        },
        {
          t: 'Around the firmware image, because hardware carries no trust by itself',
          why: 'Firmware runs on hardware and reads from it. The image boundary ignores the stored data, buses and pins that the code depends on.',
        },
      ],
    },
    {
      q: 'A product verifies its signed application at boot from external SPI flash, then executes it in place from that flash. What residual weakness should the review raise?',
      kind: 'security',
      choices: [
        {
          t: 'The bytes executed later may differ from the bytes that were verified',
          ok: true,
          why: 'Verification and use are separate reads of a device outside the boundary. The defence is to use the verified copy or to re-verify what is fetched.',
        },
        {
          t: 'None, because a valid signature proves the flash chip is genuine and unmodified',
          why: 'The signature covers the bytes returned during that read. It says nothing about what the same pins return on a later read.',
        },
        {
          t: 'Signature checks are too slow for SPI flash, so the boot time will exceed requirements',
          why: 'That is a performance concern, and hashing a few megabytes is routine. The question is about what the check actually covers.',
        },
        {
          t: 'The public key in the image can be read from the flash by anyone with a clip',
          why: 'Public keys are not secret; reading one enables nothing. The anchor that matters is the key digest held inside the MCU.',
        },
      ],
    },
    {
      q: 'Why can a sensor reading not be protected with a MAC in the way a telemetry message can?',
      kind: 'concept',
      choices: [
        {
          t: 'The adversary can alter the physical quantity itself, before any chip sees it',
          ok: true,
          why: 'A MAC proves which device produced a value. A sensor honestly reporting a manipulated environment produces a perfectly authentic wrong value.',
        },
        {
          t: 'Sensors are too small to compute a MAC, since they have no processor',
          why: 'Some sensors can authenticate their output, and that protects the wire. It still does not make the measured quantity truthful.',
        },
        {
          t: 'Sensor data changes too quickly for a MAC to be computed in time',
          why: 'MACs are fast compared with sensor sample rates. Speed is not the obstacle.',
        },
        {
          t: 'A MAC would add noise to the analogue measurement and reduce accuracy',
          why: 'A MAC is computed over digital data and appended to it; it does not alter the value it covers.',
        },
      ],
    },
    {
      q: 'Debug is disabled by fuse on a board. A test pad remains on the strap-pin net, and the ROM download mode has not been restricted. What is the state of the device?',
      kind: 'circuit',
      choices: [
        {
          t: 'Open through the ROM loader, selected by driving the pad at reset',
          ok: true,
          why: "Debug lock and download mode are separate controls on most chips. The strap chooses the loader, and the loader's permissions come from fuses that were left at default.",
        },
        {
          t: 'Closed, because disabling debug also disables every ROM service on all chips',
          why: 'On many parts these are independent settings. Assuming one implies the other is how devices ship with a loader that reads flash.',
        },
        {
          t: 'Closed, because strap pins are only sampled at the first power-up after manufacture',
          why: 'Straps are sampled at every reset. Anyone who can drive the pad and cause a reset selects the mode.',
        },
        {
          t: 'Open only to the manufacturer, because the loader protocol is confidential',
          why: 'ROM loader protocols are documented or easily observed, and vendor tools implement them. Secrecy of a protocol is not a control.',
        },
      ],
    },
    {
      q: 'For the stored geofence in external flash, the team chooses encryption only. Which attack still works?',
      kind: 'security',
      choices: [
        {
          t: 'Writing back an older, valid encrypted copy of the parameters',
          ok: true,
          why: 'Old ciphertext decrypts correctly under the same key. Without a MAC and a version counter inside the MCU, the device cannot tell stale from current.',
        },
        {
          t: 'Reading the geofence coordinates directly with a flash programmer',
          why: 'That is the one thing encryption does prevent: the reader obtains ciphertext without the key.',
        },
        {
          t: 'Recovering the encryption key from the ciphertext by frequency analysis',
          why: 'Modern ciphers in a proper mode do not yield keys to statistical analysis of ciphertext. The gap lies in integrity and freshness.',
        },
        {
          t: 'None; encrypted data cannot be changed without the device noticing',
          why: 'Unauthenticated ciphertext can be altered or replaced and will decrypt to something. Detection needs an integrity check.',
        },
      ],
    },
    {
      q: 'Which entry is a properly recorded "accept" decision?',
      kind: 'concept',
      choices: [
        {
          t: 'Motor lines can be driven externally; this needs hands on the airframe, which already gives control',
          ok: true,
          why: 'It names the item, the consequence and the precondition that makes further control pointless. A reviewer can disagree with it, which is the purpose of writing it down.',
        },
        {
          t: 'Motor lines: not applicable, because the firmware never reads them back',
          why: 'Whether firmware reads a net has no bearing on whether someone else can drive it. This dismisses the item without examining it.',
        },
        {
          t: 'Motor lines: low risk, since no attack has been reported against this product so far',
          why: 'Absence of reports about a new product is not evidence. The entry gives no reasoning about what the adversary needs.',
        },
        {
          t: 'Motor lines: accepted for now, to be reviewed once more of the schedule becomes free',
          why: 'That is a deferral with no stated consequence or owner. It will still read "accepted" when the product ships.',
        },
      ],
    },
    {
      q: 'Production test reads the JEDEC ID of the SPI flash on every board and compares it with the expected value. What does this check establish?',
      kind: 'circuit',
      choices: [
        {
          t: 'That the fitted part reports the expected identity; not that it is genuine',
          ok: true,
          why: 'It catches wrong-part and crude substitution errors cheaply. A clone or a purpose-built device can return any identifier it likes.',
        },
        {
          t: 'That the part is authentic, because JEDEC IDs are cryptographically signed by the maker',
          why: 'The identifier is a few fixed bytes returned by a command. There is no signature or secret behind it.',
        },
        {
          t: 'That the flash contents are intact, because the ID is computed from the stored data',
          why: 'The ID identifies manufacturer and device type. It is unrelated to what has been programmed into the array.',
        },
        {
          t: 'Nothing useful, because identifiers are easy to copy and so should not be read at all',
          why: 'A check that can be defeated by a determined adversary still removes the common cases of error and low-effort substitution.',
        },
      ],
    },
  ],
} satisfies Lesson;
