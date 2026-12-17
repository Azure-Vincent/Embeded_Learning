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

Suppose you've built a threat model for a small UAV flight controller, working from its feature list. The model lists "firmware update", "telemetry radio" and "USB" as entry points. Secure boot is on, the update is signed and the radio link is authenticated.

Now turn the board over. The bottom side carries an eight-pin flash chip, six gold pads in a row, a card socket, a tactile button labelled BOOT, and a cable that runs twenty centimetres up a mast to a GPS puck. None of your three entry points covers any of these.

The model describes the product as its firmware and its links. An adversary holding the board sees something else: a set of chips and the copper between them. A threat model built from the feature list misses most of that.

What it misses has a name. The **board-level attack surface** is every place on a circuit board where an adversary holding it can observe, modify or interrupt a signal. That covers external memory chips, buses between chips, test pads, strap pins, connectors, sensors, and the power and clock inputs. Enumerating it is part of threat modelling for any product that leaves the building.

You already have the pieces on either side of this. The Threat modelling lesson gave you the four questions and an inventory of entry points. The Physical tampering lesson covered enclosures and tamper response. This lesson supplies the systematic step between them. It's a method that starts from the schematic instead of the feature list, so that nothing with a pin on it gets forgotten.

## The idea behind the method: components, wires and three verbs

Think of a board as a graph. The nodes are **components**: every packaged part, connector, socket, switch and test pad. The edges are **nets**, which is the name for the copper that connects pins. For security purposes, the graph has one rule:

> What happens *inside* a package is as protected as that package makes it. What travels *between* packages is on exposed copper.

So the nets are where you look. For each one, ask what an adversary with access can do. Three verbs cover it:

| Verb | Meaning | Typical tool (concept) | Property lost |
|---|---|---|---|
| **Observe** | Read the signal | Logic analyser on a pad, pin or via | Confidentiality |
| **Modify** | Inject, replace or replay a signal; substitute the component at one end | A wire to another device, an [[Interposer]], a swapped chip | Integrity, authenticity |
| **Interrupt** | Stop or delay the signal | Cut trace, held bus line, removed part | Availability, and sometimes a security decision that fails open |

Next, where does trust end on a board? You met the [[Trust boundary]] in the Threat modelling lesson: it's a line that data crosses between parts trusted to different degrees. On hardware, the boundary is **not the edge of the PCB and not the enclosure**. An enclosure costs the adversary time, and it may trigger a tamper response. It doesn't change what the wires carry.

The boundary runs around each package you have reason to trust. Sometimes, as the previous lesson showed, it runs around a region inside one package. Everything that crosses that line is [[Attack surface]].

How much access should you assume the adversary has? That's a threat-model decision. A remote-only adversary reaches none of the copper. An adversary with a stolen or purchased unit and a week to work on it reaches all of it. For any product that leaves your building, plan for the second.

## How the surface appears on a real board

Nine kinds of item come up again and again. For each one below, I'll say what the item is, how an attack through it works in principle, and what limits it.

### 1. External memory

A serial flash or EEPROM in its own package holds code or data outside the MCU. Its pins are a complete, documented interface. The Firmware extraction lesson in Debugging showed you that such a chip can be read in circuit or after removal.

Reading gives the adversary the contents. Writing to the chip, or substituting a prepared one, gives them control of whatever the MCU later reads from it *without checking*.

There's a less obvious variant. A substituted device can answer one way while the image is being verified, and another way when it's read again later for use. The principle that defeats this is to **use the bytes you verified**. Either verify a copy in RAM and then execute or parse that copy, or verify again at each use.

Controls: authenticate what is read (with a signature or MAC). Encrypt what is secret (the Flash encryption lesson). And bind stored data to the device and to a version, so that an old copy or a copy from another device is refused.

### 2. Buses between chips

The I2C, SPI and UART lines between the MCU and a sensor, a radio module or a secure element carry data in the clear by default. The Protocols section taught you to decode them, and anyone else can decode them too. The previous lessons showed what follows when a security decision crosses such a bus unauthenticated.

Shared buses extend the adversary's reach. On I2C, every device sees all the traffic and any device can hold a line low. So if one bus serves both a secure element and an external connector, the first is exposed through the second.

Controls: keep security-relevant traffic off shared buses and off buses that leave the board. Authenticate at the message level, and encrypt there too where needed. Treat any module with its own firmware as a separate party.

### 3. Test points and debug headers

Production test needs access to the board. That means SWD or JTAG pads, a console UART, pads on bus nets for in-circuit test, and unpopulated footprints for a development connector. Each of these is a labelled, convenient place to attach something.

The Debug port lesson covered closing the port itself. This lesson adds the inventory question: *which nets have pads at all?* A test pad on a SPI flash's data line or on a strap pin is surface even when the debug port is locked.

Controls come in two groups. The first is to lock: disable debug by fuse or authenticate it, and remove the console's command interpreter from production builds, keeping at most a one-way log. The second is to minimise: put no pads on sensitive nets where the test strategy allows it. A pad under a shield or a component only delays the adversary. It is not a lock.

### 4. Boot-mode strap pins

A [[Strapping pin]] is a pin the chip samples at reset to choose how it starts. Typically the choice is between running from flash and entering a ROM loader on UART or USB. If there's a button, a jumper or a bare pad on that net, anyone holding the board can select the loader.

What the loader then permits is decided by the chip's fuses. On some parts it can read and write flash freely until download mode is disabled or restricted.

Controls: where the chip allows it, lock the mode in fuses, so that the pin no longer matters. Where it doesn't, the loader's behaviour has to be acceptable (for example, a mass erase before any access). Remember that the strap is read at reset, so the reset net is part of this item.

### 5. Sensors: inputs from a world the adversary shares

A sensor reports a physical quantity, and the adversary can act on that physical quantity without touching the board. No enclosure covers this part of the surface.

- **Satellite navigation.** Most civil signals carry no authentication that the receiver can check, and they arrive far weaker than a signal from a nearby transmitter. So a receiver can report a position or time that is confident and wrong. Authenticated signals are being introduced on some systems. Receiver support varies, so check the module.
- **Inertial sensors.** MEMS gyroscopes and accelerometers contain a small vibrating or suspended mass. Published research has shown that sound near the structure's resonant frequency can produce false readings.
- **Magnetometers, light, temperature, analogue lines.** A magnet, a lamp, a heat source, or interference coupled onto a long cable changes the reading.
- **The sensor's bus.** Item 2 applies here: the readings can be replaced on the wire.

Can you authenticate a sensor value the way you authenticate a message? You can't, because the real world doesn't sign anything. So the controls are detective ones:

- range limits and rate-of-change limits;
- cross-checks between independent sensors that measure related quantities (does GNSS velocity agree with integrated acceleration? does barometric altitude agree with GNSS altitude?);
- a defined safe behaviour for when they disagree.

### 6. Actuators and outputs

Output nets are surface in two ways. First, an exposed command line can be driven by something other than the MCU, and the actuator can't tell the difference. Second, outputs are where a successful attack on anything else becomes physical: a motor, a valve, a lock.

The control is to enforce limits close to the actuator, and where the hazard justifies it, independently of the main firmware. A hardware interlock, a current limit, or a watchdog that forces a safe state are examples. Limits like these bound the consequence of everything upstream.

### 7. Removable storage and service connectors

A card socket or USB port is a designed-in way to present data to the device. Whatever is on the card is input chosen by the attacker, and it comes in three layers:

- the file system structures, which are read by a parser that the Buffer overflows lesson applies to;
- the file contents: configuration, scripts, update images;
- anything the device *writes* there, such as logs with positions, keys or personal data, all of which leave with the card.

Controls: authenticate anything that changes behaviour (signed updates, and configuration that is signed or MAC-protected). Parse defensively. And decide what may be written to removable media in the clear.

### 8. Power and clock inputs

The supply and the clock are inputs too. The Fault injection lesson covered deliberate glitches on both. There are three more things to consider beyond glitches:

- Removing power at a chosen moment interrupts a write. That write could be a counter update, a log entry or a lifecycle transition.
- A clock source outside the package (a crystal, an oscillator, or a time signal) can be altered to stretch timeouts or shift time.
- If a real-time clock can be reset by removing a coin cell, someone can rewind the device's idea of the date. That matters for certificate validity and for schedules.

Controls: configure brown-out detection and clock-failure detection to reset the device. Make write sequences safe against interruption (the rule from the Secure update lesson). And before time is used for a security decision, check it against a monotonic counter or an authenticated source.

### 9. Counterfeit or substituted components

The board is built from parts you didn't make. A remarked or recycled part may fail early. A clone may behave like the original in the functional test and still differ in what matters here. It might be a flash without the protection register you rely on, a microcontroller whose read-out protection is weaker, or a "secure" part with none of the countermeasures.

A part can also be substituted deliberately, in the supply chain or at a repair bench. And a small extra device can be added to a bus.

Controls: buy through authorised channels with traceability, and inspect incoming parts. In production test, read identifiers ([[JEDEC ID]] of flash, [[IDCODE]] of the MCU) and compare them with the expected values. For parts that support it, authenticate cryptographically: a secure element can prove it holds a vendor-provisioned key.

Be clear about what an identifier check does. It finds mistakes and crude substitution. It does not stop a part that was built to lie. The supply-chain lessons later in this section take this further.

## The method

Now we can put the pieces together into a procedure with six steps.

1. **Inventory components** from the bill of materials *and* the layout. Include connectors, sockets, switches, jumpers, test pads and unpopulated footprints.
2. **Inventory nets that leave a trusted package.** For each one, note what it carries, in which direction, and where it can be touched (a connector outside the enclosure, a pad, an exposed pin, or buried under a ball-grid package).
3. **Draw the boundary** on the block diagram, around the packages that hold secrets or make security decisions. Be honest about what earns a place inside.
4. **For each crossing, apply the three verbs**, and write the consequence of each in terms of an asset.
5. **Assign one primary control** to each item, chosen from these five:

| Control | Meaning | Example |
|---|---|---|
| **Lock** | Remove or permanently disable the interface | Debug disabled by fuse; download mode disabled; connector not fitted and pads not routed |
| **Authenticate** | Accept data only with proof of origin and freshness | Signed update file; MAC on stored parameters; challenge-response with a secure element |
| **Encrypt** | Make observation useless | Encrypted external flash; encrypted bus session |
| **Detect** | Notice and respond to what cannot be prevented | Sensor cross-checks; tamper switch; version counters; logging to protected storage |
| **Accept** | Record the residual risk and the reason | "Motor command lines can be driven externally by someone who already holds the airframe" |

6. **State how each control is verified.**

The table's order is roughly the order of preference, and here's the reasoning. An interface that doesn't exist needs no further thought, so locking comes first. Encryption without authentication protects secrecy only, as Embedded Security stressed, which is why authenticate sits above encrypt.

"Accept" is a legitimate entry when you write it down with a reason. An item that is missing from the table hasn't been accepted. It has only gone unexamined.

## Worked example: Kestrel FC-1

Let's run the method on a board. Here's the block diagram of a flight controller.`,
    {
      t: 'callout',
      kind: 'note',
      md: FICTIONAL + ` Kestrel FC-1 is invented for this lesson and does not describe any real flight controller.`,
    },
    {
      t: 'ascii',
      text: KESTREL,
      caption:
        'This is the block diagram of the fictional Kestrel FC-1. The trust boundary is drawn around only two packages: U1 (the MCU) and U6 (the secure element). Every line in the diagram crosses that boundary.',
    },
    `Before we enumerate anything, we need three things from the product's threat model.

**Assets:** control of the aircraft; the geofence and mission; the firmware's integrity; the device identity key in U6; and the flight logs, which contain positions.

**Adversaries:** someone who recovers a crashed or stolen aircraft; someone near the aircraft in flight; a repair shop; a parts supplier.

**Boundary:** U1 and U6 are the only packages that hold secrets or make decisions. The IMU, the barometer, the flash, the card and every connector are outside.

Before you read the table, test your own reading of the diagram.`,
    {
      t: 'predict',
      q: 'The secure element U6 shares bus I2C1 with the barometer, and I2C1 also runs up the mast cable to the external compass on J3. What does that give a person who can plug a small device into the J3 cable, without opening the enclosure?',
      choices: [
        {
          t: "A position on the secure element's bus: its traffic can be seen and disturbed",
          ok: true,
          why: `Every device on an I2C bus sees all the traffic and can drive the lines. So when the bus is routed to an external connector, the secure element's interface has been moved outside the enclosure.`,
        },
        {
          t: 'Nothing new, because the secure element only answers commands sent to its own address',
          why: `Addressing selects which device responds. It doesn't hide the bytes. Anything on the wires can read traffic to any address, and can send to that address too.`,
        },
        {
          t: 'Access to the compass only, because connector pins are isolated from on-board devices',
          why: `A connector is a continuation of the net. Unless the board has a separate bus or a bus switch, the connector pins are electrically the same wire as the on-board devices.`,
        },
        {
          t: 'The identity key, because I2C devices return their memory contents to any controller',
          why: `A secure element doesn't export a private key over any bus. What's exposed is the commands and replies, and the availability of the bus.`,
        },
      ],
      reveal: `You can find this from the schematic alone, before any firmware exists. At design time the fix is free: give U6 its own bus, or put the external compass on a separate one. That's a *lock by design*, meaning you remove the path.

If the board is already built, you fall back to the next control. Authenticate and encrypt the U6 session, and accept that the external device can stall the bus.`,
    },
    `Here's the full enumeration. Each row is one item of surface, with what the three verbs give the adversary, the control chosen, and how that control is verified.

| # | Item | Observe / modify / interrupt gives | Control | Verified by |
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

There are three things to take from this table.

First, compare it with the feature-list model from the start of the lesson. That model's three entry points ("firmware update", "telemetry radio" and "USB") are items 6, 9 and part of 12. Twelve more came from the schematic.

Second, row 1 has the largest consequence. Secure boot protects the firmware. But the *data* that steers the firmware (the geofence, the tuning) sits in an unauthenticated chip, and a correct program will faithfully execute a modified geofence.

Third, "Accept" appears four times, and each time it comes with a reason tied to what the adversary must already have. A blank row carries no such reason.`,
    {
      t: 'check',
      questions: [
        {
          q: 'Row 10 makes the Kestrel console transmit-only in production. A later revision adds a command shell on that console so that field staff can change parameters. Following the order of controls in the method, what should the review ask for first?',
          kind: 'security',
          choices: [
            {
              t: 'Keep the shell out of production builds',
              ok: true,
              why: `Lock comes first: an interface that doesn't exist needs no further control. If field staff truly need it, the next step is to authenticate it, and the reason goes in the table.`,
            },
            {
              t: 'Encrypt the console so commands cannot be read',
              why: `Encryption hides what is sent. It does nothing to stop someone at the pads sending commands of their own, and the method prefers removing the interface.`,
            },
            {
              t: 'Log every shell command to protected storage',
              why: `Detection tells you afterwards what someone did. It ranks below the controls that stop it, and here the interface can be removed.`,
            },
            {
              t: 'Accept it, as the pads sit inside the enclosure',
              why: `The enclosure is a delay, not a trust boundary. An accept entry needs a reason naming what the adversary must already have, and the console pads give full control of U1.`,
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: running the verification column',
      md: `Several tests in the last column change a real board: altering a byte of external flash, holding SW1 through reset, cutting power during a write. Do them on a development unit you own, never on an aircraft that will fly or a unit someone depends on. Before you attach a clip or a logic-analyser lead, power the board down, and check that the tool's logic levels and ground match the board. Power the board from a current-limited supply while you test. Read out and keep the external flash contents and a known-good image first, so that a test that corrupts the parameters can be undone.`,
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Common mistake: drawing the trust boundary around the enclosure',
      md: `"It is inside the box" is the reasoning behind unauthenticated parameter storage, plain buses to security chips and live debug pads. The enclosure does belong in the threat model, as a *delay* and, with a tamper switch, as a *detector*. It is never the reason a wire needs no control.

There's a related mistake: trusting a component because it's on your own board. A radio module, a GNSS receiver and a display controller all run firmware you didn't write and can't verify. So they sit outside the boundary, and what they send is input.`,
    },
    {
      t: 'figure',
      caption:
        'Part of Kestrel FC-1 drawn as packages and nets. The trust boundary runs around U1 and U6, not around the enclosure, so SPI2 to U2 and the I2C1 bus that leaves through J3 are both surface. Layout is illustrative.',
      svg: `<svg viewBox="0 0 680 305" xmlns="http://www.w3.org/2000/svg" fill="currentColor" font-family="inherit" font-size="14" role="img" aria-label="Enclosure containing U1 and U6 inside the trust boundary, with U2 and J3 outside it"><text x="20" y="24" fill="var(--muted)">Enclosure: a delay, and with a tamper switch a detector</text><rect x="20" y="36" width="520" height="232" rx="6" fill="none" stroke="var(--muted)" stroke-dasharray="6 4"/><text x="50" y="66" fill="currentColor">Trust boundary: around U1 and U6 only</text><rect x="50" y="82" width="150" height="80" rx="6" fill="var(--ok-soft)" stroke="var(--ok)" stroke-width="3"/><rect x="250" y="82" width="150" height="80" rx="6" fill="var(--ok-soft)" stroke="var(--ok)" stroke-width="3"/><text x="125" y="116" text-anchor="middle" fill="currentColor">U1 MCU</text><text x="125" y="140" text-anchor="middle" font-size="13" fill="currentColor">keys, fuses</text><text x="325" y="116" text-anchor="middle" fill="currentColor">U6 secure</text><text x="325" y="140" text-anchor="middle" font-size="13" fill="currentColor">element</text><path d="M200 150H250M225 150V222H530M125 162V200" stroke="currentColor" stroke-width="2" fill="none"/><text x="300" y="214" fill="currentColor">I2C1</text><text x="133" y="186" fill="currentColor">SPI2</text><rect x="50" y="200" width="150" height="46" rx="6" fill="var(--surface)" stroke="currentColor"/><text x="125" y="228" text-anchor="middle" fill="currentColor">U2 SPI flash</text><rect x="530" y="212" width="20" height="20" fill="var(--surface)" stroke="currentColor"/><text x="558" y="210" fill="currentColor">J3</text><text x="558" y="244" font-size="13" fill="var(--muted)">to the mast</text><text x="20" y="292" fill="currentColor">Every net that leaves U1 or U6 is surface: observe, modify, interrupt.</text></svg>`,
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Design decision: authenticate the stored parameters, or move them inside?',
      md: `Row 1 had three candidate controls. Let's go through why the design chose as it did.

- **Move the parameters into internal flash.** The boundary then covers them and the item disappears, which makes this the strongest answer. It was rejected here for one reason only: the mission store is bigger than the internal flash that is free.
- **Encrypt the external flash.** This hides the mission. But a modified ciphertext still decrypts to *something*, and an old valid copy can be written back.
- **MAC each record with a device-unique key and keep a version counter inside U1.** The MAC detects modification, and it detects a chip transplanted from another aircraft. The counter detects rollback.

The design uses the third option for integrity, and adds encryption to keep the mission secret. The small safety-critical subset (geofence limits, failsafe settings) is additionally mirrored in internal flash.

The general rule is: first try to remove the crossing, then authenticate, then add encryption if there is something to hide.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A small device on the J3 mast cable holds SDA low on I2C1 while U1 is waiting for the compass and for U6. Which verb is this, and what must the firmware already have to stay safe?',
          kind: 'security',
          choices: [
            {
              t: 'Interrupt; a defined behaviour for lost replies',
              ok: true,
              why: `Holding a line low reads nothing and changes no value; it stops the traffic. A decision that waits on a reply that never comes must fall back to the defined safe behaviour, so that the stall can't make it fail open.`,
            },
            {
              t: 'Observe; an encrypted session with U6',
              why: `A held line carries no data to observe. Encryption hides traffic, but here there is no traffic at all.`,
            },
            {
              t: 'Modify; a MAC on each reply from U6',
              why: `A MAC lets U1 reject a changed reply. In this attack no reply arrives, so there is nothing for the MAC to check.`,
            },
            {
              t: 'Interrupt; nothing, as a stalled bus does no harm',
              why: `The lesson's table of verbs notes that interruption sometimes makes a security decision fail open. Whether it does here depends on what the firmware does when a reply never arrives.`,
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: "Locking Kestrel's debug and boot loader without losing the unit",
      problem: `On a Kestrel FC-1 development unit you own, row 10 calls for debug disabled by lifecycle fuse, and row 11 for the ROM loader disabled or restricted in fuses. Both are irreversible. Once both are done, the only ways to change the firmware are a signed image over J7 USB (row 9) and an update file on the J9 microSD card that the bootloader reads (row 12). Plan the order of the two locks and the checks around them.`,
      steps: [
        {
          ask: 'What must you prove before either fuse is burned?',
          md: `The recovery path. A signed image over J7 installs and boots, and a signed update file on J9 installs. An unsigned file and a downgraded file are both refused, which is the verification for rows 9 and 12. If these don't work while debug is still open, locking the unit would leave you with a board you can't update.`,
        },
        {
          ask: 'Which lock goes first?',
          md: `The loader (row 11), while debug is still open. Then check it the way row 11 says: hold SW1 through reset, and the loader must give no access to flash. If this step goes wrong, the debug probe can still reach U1 to investigate and reflash.`,
        },
        {
          ask: 'What do you check after closing debug?',
          md: `Row 10's test: the probe fails to connect, and the console ignores input. Then repeat the first step on the locked unit. A signed update over J7 and from J9 must still install, because those are now the only ways in for you as well as for an adversary.`,
        },
        {
          ask: 'What carries over to production?',
          md: `The same order in the factory script, with a readback before each irreversible step and a record per unit, as the Secure boot lesson describes. Production units get the script only after development units have passed every check in it.`,
        },
      ],
      takeaway: `Prove the recovery path first, then remove the interfaces one at a time, keeping the stronger way back (here, debug) until last. After each lock, check that the lock holds and that the recovery path still works.`,
    },
    `## Your turn: Tidewater PC-2`,
    {
      t: 'ascii',
      text: TIDEWATER,
      caption:
        'This is the component list of the fictional Tidewater PC-2. The product switches a pump on a schedule and on remote command, and it stops the pump if the pressure exceeds a limit.',
    },
    {
      t: 'exercise',
      prompt: `Start with one focused question. The over-pressure stop is the product's safety function. Which **single component** on the list could be replaced or rewritten, with the firmware untouched and still passing secure boot, to raise the pressure at which the pump stops? Answer with its reference designator.`,
      hints: [
        `Secure boot protects the code. But the code compares the pressure against a number. Where does it get that number from?`,
        `Look down the list for a memory device that sits outside the MCU package.`,
      ],
      answer: {
        type: 'text',
        accept: ['.*\\bu2\\b.*', '.*eeprom.*'],
        nudge: 'Find the part that stores the limit. It is not inside U1.',
      },
      solution: `**U2**, the I2C EEPROM. It holds the maximum-pressure limit and the sensor calibration, and changing either one changes the pressure at which the pump stops. An eight-pin SOIC can be rewritten in circuit through its own pins, or it can be swapped.

If you thought of J3, that's a good second thought. A false 4-20 mA signal also defeats the stop. But that's a sensor-input problem, and it needs a different control.`,
    },
    {
      t: 'worked',
      title: 'Reading a 4-20 mA pressure input so a broken wire is not "safe"',
      problem: `Suppose the J3 transmitter maps 0 to 10 bar linearly onto 4 to 20 mA, and the stored maximum-pressure limit is 6 bar. (These numbers are for this example and are not part of the Tidewater list.) At different times the firmware reads 12.0 mA, 14.4 mA, 3.1 mA and 0.0 mA. For each reading, work out what it means and what the firmware should do.`,
      steps: [
        {
          ask: 'What is the conversion, and what current corresponds to the 6 bar limit?',
          md: `The span is 20 − 4 = 16 mA for 10 bar, so 1.6 mA per bar, and pressure = (I − 4 mA) / 1.6 mA per bar. The limit sits at 4 + 6 × 1.6 = 13.6 mA.`,
        },
        {
          ask: 'What do 12.0 mA and 14.4 mA mean?',
          md: `12.0 mA: (12.0 − 4) / 1.6 = 5.0 bar, below the limit, so the pump may run. 14.4 mA: (14.4 − 4) / 1.6 = 6.5 bar, above 6 bar, so the pump stops.`,
        },
        {
          ask: 'What does the same formula make of 3.1 mA and 0.0 mA?',
          md: `(3.1 − 4) / 1.6 = −0.5625 bar, and (0.0 − 4) / 1.6 = −2.5 bar. Both are below the limit, so a plain comparison keeps the pump running. But the real pressure is unknown: 0 mA is what an open circuit gives, so a cut cable or an unplugged sensor reads as "safe". The safety function fails open.`,
        },
        {
          ask: 'What should the firmware do instead?',
          md: `Check the current before converting it. Below 4 mA or above 20 mA is a fault that stops the pump and is reported, as in row 3 of the solution. Add the stuck-value and rate-of-change checks, and where the hazard justifies it, an independent mechanical pressure switch in series with the contactor, which works even if the firmware is wrong.`,
        },
        {
          ask: 'How do you verify it?',
          md: `On the bench, on your own unit, feed J3 from a loop calibrator at 3.9, 4.0, 13.5, 13.7, 20.0 and 20.1 mA, and with the loop disconnected, and watch the relay output. Each out-of-range value and the open loop must stop the pump; 13.5 mA (5.9375 bar) must not; 13.7 mA (6.0625 bar) must.`,
        },
      ],
      takeaway: `A sensor input needs a range check before any conversion, because the values outside the signal's range are how wiring faults and tampering show up. Decide what each fault does (here, stop the pump), and test every edge on the bench before the unit goes near a station.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: testing a safety function',
      md: `Never test the over-pressure stop or the sensor fault range on a working station. If the test, or the change it checks, is wrong, a real pump keeps running past its limit. Run it on the bench, on a unit you own, with nothing connected to the contactor and the relay output watched on a meter or an indicator, and feed J3 from a loop calibrator. Change one check at a time, and keep the previous firmware so that you can go back.`,
    },
    {
      t: 'exercise',
      prompt: `Now do the full enumeration for Tidewater PC-2. Assume the adversary is (a) a person with a few minutes at the cabinet and (b) a person who takes a unit away for a week.

1. Draw the trust boundary: which packages are inside?
2. List every item of surface. Aim for at least twelve.
3. For each, write the consequence of observe / modify / interrupt in one line, assign lock, authenticate, encrypt, detect or accept, and state the verification.
4. Mark the three items you would fix first and say why.`,
      hints: [
        `Work down the component list in order, and don't skip the ones that seem dull (J1, Y1, the enclosure).`,
        `U3 runs someone else's firmware, and it has its own strap and UART pads. Is it inside your boundary? And what does U1 accept from it?`,
        `Ask which items someone can reach with the service door open and the main enclosure closed. Those matter most for adversary (a).`,
        `Trace the safety function from end to end: sensor, calibration, limit, comparison, relay. Each hop along that path is a row in your table.`,
      ],
      solution: `Here is one reasonable answer. Yours may differ in the controls it chooses, but it should not be missing rows.

**Boundary:** U1 only. U3 is a separate computer with its own firmware and its own exposed boot interface, so it's outside. So is U2, and so is everything on a connector.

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

**Fix first:** three rows.

- Row 1, because the safety limit can be modified without touching the firmware.
- Row 11, because it can be reached in seconds through an unlocked door.
- Row 10 or row 8, whichever leaves U1's flash open, because every MAC key lives there.

Row 3 comes next. A sensor input can't be authenticated, so the fault-range checks and an independent interlock have to carry the safety case.`,
    },
    widget(
      'threat-model',
      { template: 'blank' },
      'This part is optional. You can record your Tidewater PC-2 table here. Put each surface item under entry points, with its control as the mitigation, and export it to your notebook. The worksheet is a note-taking aid, and it does not grade what you write.',
      'Worksheet: Tidewater PC-2 surface',
    ),
    {
      t: 'check',
      questions: [
        {
          q: 'Row 12 of the Tidewater answer calls for a power-cut test during an EEPROM update. Where and how do you run it?',
          kind: 'circuit',
          choices: [
            {
              t: 'On a bench development unit, with no pump connected',
              ok: true,
              why: `The test is meant to interrupt a write and see whether the unit recovers. If it doesn't, you want that to happen on a unit you own, with the relay output watched instead of a real contactor, so that a failure costs a reflash and nothing else.`,
            },
            {
              t: 'At a live station, since only real wiring shows real faults',
              why: `If the write handling is wrong, a live station is left with a corrupted limit and a running pump. The test exists to find that out before it reaches a station.`,
            },
            {
              t: 'On any production unit, as brown-out reset makes it harmless',
              why: `Brown-out reset is one of the things under test. Assuming it works defeats the purpose, and a production unit is one someone depends on.`,
            },
            {
              t: 'Nowhere: an interrupted write can ruin the EEPROM for good',
              why: `An interrupted write leaves a record half-written, which is exactly the case the firmware must handle. The test is safe on a development unit, and skipping it leaves that path unchecked.`,
            },
          ],
        },
      ],
    },
    `## How you detect gaps in someone else's enumeration

Sooner or later you'll review a table like this that someone else wrote. These six checks show you where it has holes:

- Count the components on the bill of materials, and count the rows in the table. Every part with a data or control pin should be traceable to a row, or covered by one.
- Ask for the layout as well as the schematic. Test pads and unpopulated footprints live in the layout.
- For each stored value that changes behaviour (limits, calibration, feature flags, network addresses), ask where it's stored and what authenticates it.
- For each module with its own firmware, ask what the main MCU accepts from it without checking.
- For each "accept", ask whether there's a reason that names what the adversary must already have.
- Is any security chip on a bus that also reaches a connector?

## Verifying the result

The last column of the table is a test plan. Run it on development units you own and in host builds, and confirm each of these:

- altered storage is rejected;
- forged bus replies are rejected;
- debug and the loader are closed in the secured state;
- tampered removable media are refused;
- out-of-range sensor values lead to the defined safe behaviour.

Then repeat the *inventory* at each hardware revision. A new test pad, or a bus moved to a connector, changes the surface without changing a line of code.

MITRE EMB3D catalogues threats to embedded devices by device property. It's a useful cross-check that you haven't missed a category.

## Harder application: adding a companion computer

This one is for you to work through. Kestrel FC-1 gains a companion computer. It's a Linux single-board computer on a second PCB, connected to U1 by a UART and powered from the same battery. It runs a camera and computes navigation corrections, which it sends to the flight controller. It has its own SD card, USB ports, Wi-Fi and a debug console.

Work through these steps:

1. Redraw the block diagram and the boundary.
2. Decide whether the companion computer is inside or outside the flight controller's trust boundary, and defend your choice.
3. List what U1 should accept from it and with what limits, and what should never be delegated to it.
4. Identify which rows of the original table change, and which new rows appear.
5. Finally, state how the two-world idea from the previous lesson could reduce what must be trusted on each side of that UART.`,
    {
      t: 'refs',
      items: [
        {
          title: 'MITRE EMB3D: threat model for embedded devices',
          url: 'https://emb3d.mitre.org/',
          note: 'Organises threats by device properties and lists mitigations for each',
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
          note: 'Adversary techniques against control systems. Use it for the sensor and actuator rows',
        },
        {
          title:
            'SAE AS5553: Counterfeit Electrical, Electronic, and Electromechanical (EEE) Parts; Avoidance, Detection, Mitigation, and Disposition',
          url: 'https://www.sae.org/',
          note: 'This is the title of the standard. Search the SAE site for the current revision',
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
          why: `Inside a package, signals aren't practically reachable. Between packages, they're on copper. The boundary follows that physical fact.`,
        },
        {
          t: 'Around the enclosure, because nothing inside can be reached without opening it',
          why: `Opening an enclosure takes minutes, and it changes nothing about what the wires carry. An enclosure is a delay, and possibly a detector.`,
        },
        {
          t: 'Around the PCB edge, because all on-board nets belong to one design team',
          why: `Owning the design doesn't protect a trace. Someone holding the board can observe and drive any net on it.`,
        },
        {
          t: 'Around the firmware image, because hardware carries no trust by itself',
          why: `Firmware runs on hardware and reads from it. A boundary around the image ignores the stored data, buses and pins that the code depends on.`,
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
          why: `Verifying and using are two separate reads of a device that sits outside the boundary. The defence is to use the copy you verified, or to verify again whatever you fetch.`,
        },
        {
          t: 'None, because a valid signature proves the flash chip is genuine and unmodified',
          why: `The signature covers the bytes that came back during that one read. It tells you nothing about what the same pins return on a later read.`,
        },
        {
          t: 'Signature checks are too slow for SPI flash, so the boot time will exceed requirements',
          why: `That's a performance concern, and hashing a few megabytes is routine. The question is about what the check actually covers.`,
        },
        {
          t: 'The public key in the image can be read from the flash by anyone with a clip',
          why: `Public keys aren't secret, so reading one enables nothing. The anchor that matters is the key digest held inside the MCU.`,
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
          why: `A MAC proves which device produced a value. If a sensor honestly reports an environment that someone has manipulated, it produces a wrong value that is perfectly authentic.`,
        },
        {
          t: 'Sensors are too small to compute a MAC, since they have no processor',
          why: `Some sensors can authenticate their output, and that protects the wire. It still doesn't make the measured quantity truthful.`,
        },
        {
          t: 'Sensor data changes too quickly for a MAC to be computed in time',
          why: `A MAC is fast to compute compared with sensor sample rates, so speed isn't the obstacle.`,
        },
        {
          t: 'A MAC would add noise to the analogue measurement and reduce accuracy',
          why: `A MAC is computed over digital data and appended to it. It doesn't alter the value it covers.`,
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
          why: `On most chips, the debug lock and the download mode are separate controls. The strap chooses the loader, and the loader's permissions come from fuses, which here were left at their defaults.`,
        },
        {
          t: 'Closed, because disabling debug also disables every ROM service on all chips',
          why: `On many parts these are independent settings. When a team assumes that one implies the other, the device ships with a loader that reads flash.`,
        },
        {
          t: 'Closed, because strap pins are only sampled at the first power-up after manufacture',
          why: `Straps are sampled at every reset. Anyone who can drive the pad and cause a reset gets to select the mode.`,
        },
        {
          t: 'Open only to the manufacturer, because the loader protocol is confidential',
          why: `ROM loader protocols are documented or easily observed, and vendor tools implement them. Keeping a protocol secret is not a control.`,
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
          why: `Old ciphertext decrypts correctly under the same key. Without a MAC and a version counter inside the MCU, the device can't tell a stale copy from the current one.`,
        },
        {
          t: 'Reading the geofence coordinates directly with a flash programmer',
          why: `That's the one thing encryption does prevent. The reader gets ciphertext and doesn't have the key.`,
        },
        {
          t: 'Recovering the encryption key from the ciphertext by frequency analysis',
          why: `A modern cipher in a proper mode doesn't give up its key to statistical analysis of the ciphertext. Think about what encryption leaves unprotected: integrity and freshness.`,
        },
        {
          t: 'None; encrypted data cannot be changed without the device noticing',
          why: `Unauthenticated ciphertext can be altered or replaced, and it will still decrypt to something. To detect that, the device needs an integrity check.`,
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
          why: `It names the item, the consequence, and the precondition that makes further control pointless. A reviewer can disagree with it, and giving them that chance is the purpose of writing it down.`,
        },
        {
          t: 'Motor lines: not applicable, because the firmware never reads them back',
          why: `Whether the firmware reads a net has no bearing on whether someone else can drive it. This entry dismisses the item without examining it.`,
        },
        {
          t: 'Motor lines: low risk, since no attack has been reported against this product so far',
          why: `When a product is new, the absence of reports isn't evidence of anything. This entry gives no reasoning about what the adversary needs.`,
        },
        {
          t: 'Motor lines: accepted for now, to be reviewed once more of the schedule becomes free',
          why: `That's a deferral, with no stated consequence and no owner. It will still read "accepted" when the product ships.`,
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
          why: `The check is cheap, and it catches a wrong part or a crude substitution. But a clone or a purpose-built device can return any identifier it likes.`,
        },
        {
          t: 'That the part is authentic, because JEDEC IDs are cryptographically signed by the maker',
          why: `The identifier is a few fixed bytes that the chip returns in response to a command. There's no signature or secret behind it.`,
        },
        {
          t: 'That the flash contents are intact, because the ID is computed from the stored data',
          why: `The ID identifies the manufacturer and the device type. It has nothing to do with what has been programmed into the array.`,
        },
        {
          t: 'Nothing useful, because identifiers are easy to copy and so should not be read at all',
          why: `A determined adversary can defeat this check. It's still worth having, because it removes the common cases: errors and low-effort substitution.`,
        },
      ],
    },
  ],
} satisfies Lesson;
