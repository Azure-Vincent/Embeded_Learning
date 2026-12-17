import { code, widget, SCOPE } from './util.ts';
import { CAN_AUTH } from './code.ts';
import type { Lesson } from '../../../core/types.ts';

const USB_AUTH = String.raw`# Embedded Linux host. Run as root on a device you own; paths depend on the bus topology.

# 1. New devices on host controller 1 are enumerated but not configured or bound to a driver.
echo 0 > /sys/bus/usb/devices/usb1/authorized_default

# 2. Look at what a newly attached device claims to be before trusting it.
cat /sys/bus/usb/devices/1-1/idVendor /sys/bus/usb/devices/1-1/idProduct
cat /sys/bus/usb/devices/1-1/bDeviceClass

# 3. Only then let the kernel configure it.
echo 1 > /sys/bus/usb/devices/1-1/authorized`;

export default {
  id: 'def-c-wired-buses',
  title: 'Security of wired buses: UART, SPI, I2C, CAN and USB',
  minutes: 55,
  summary:
    'You met these buses in the Protocols section. Here we go back over them as attack surface: what can someone on the wire observe, inject and impersonate, and which links need authentication?',
  skills: ['def-c-bus-threats', 'def-c-can-auth', 'def-c-usb-restrict'],
  blocks: [
    `## Why wired buses need a security review

UART, I2C, SPI, CAN and USB carry most of the traffic inside an embedded product, and between it and its neighbours. When you studied them in the Protocols section, the questions were about bits, frames and catching errors caused by noise. There's one question none of the five answers: *who* is driving the wire?

Each protocol accepts any frame that is well formed, whichever party sent it. So if your product relies on a bus to carry a secret, a security verdict or a safety command, it needs protection that the protocol doesn't supply.

Here's what that looks like in practice. Take a battery pack controller with five links: a fuel-gauge chip on I2C, an external flash chip on SPI, a 3-pin UART header for service, a CAN connection to the machine it powers, and a USB port for diagnostics.

Now suppose a node on the CAN segment, one that isn't the machine controller, sends a well-formed "open contactor" frame. The frame has a correct CRC and the identifier the machine controller always uses. The pack opens its main contactor while the machine is running.

What went wrong? Every layer described in the Protocols section worked as specified. The trouble is that no part of the system was designed to notice that the frame came from the wrong place.

In this lesson we'll go through each bus with that in mind, and then decide which links on a board need more than the protocol gives them.`,
    { t: 'callout', kind: 'sim', md: SCOPE },
    `## What a bus protocol does and does not promise

Each protocol in the Protocols section solves an electrical and timing problem: how to recognise a bit, where a frame starts, who may drive the line, and how to detect corruption by noise. The designers assumed that everything attached to the wire is part of the same product and cooperates.

That assumption is where the vulnerability comes from. It was reasonable for a bus inside a sealed box. It stops being true when:

- someone has **physical access** to the board or the cable (the physical tampering lesson in Embedded Security);
- one node on the bus is **compromised from elsewhere**, for example a module with a radio or a USB port that shares a bus with a controller;
- the bus **leaves the enclosure** through a diagnostic connector, a harness or a service header.

To review a bus, picture a party on the wire and ask three questions about it. Can it **observe** traffic, meaning read what passes? Can it **inject** traffic of its own? Can it **impersonate** a specific node, so that the others can't tell the difference?

The table answers those three questions for each bus. The last column gives the reason the protocol can't help.

| Bus | Observe | Inject | Impersonate | Why the protocol cannot stop it |
|---|---|---|---|---|
| **UART** | Tap TX with a high-impedance probe | Drive the RX pin (trivial if the header is otherwise unconnected) | There is no node identity at all | Point-to-point, no addressing, no check beyond optional parity |
| **I2C** | Tap SDA and SCL; every byte and address is visible | Any attached device can pull the open-drain lines low or start its own transaction when the bus is idle | Answer at another device's 7-bit address, or act as a second controller | An address selects a device; it does not prove which device answered |
| **SPI** | Tap the four lines; a flash chip's contents pass in the clear as they are read | Needs control of a push-pull line: hold the MCU in reset and drive the bus, or isolate a line | Replace or interpose on the peripheral | Chip select is a wire, with no notion of identity |
| **CAN** | Any node receives every frame | Any node can transmit any identifier | The identifier names the content, not the sender | Broadcast bus, no source address, CRC only detects noise |
| **USB** | A tap or hub in the path sees traffic | A device sends whatever its firmware chooses | A device declares its own identity and class in descriptors | The host has nothing to compare the descriptors against |

You might wonder whether the CRC helps here, since every one of these frames is checked. The CRC lesson in Protocols ended with a warning that integrity against noise is not integrity against people, and this is why. A CRC has no secret in it. Anyone who can build a frame can compute its CRC. So a correct CRC tells you the frame arrived as it was sent, and it tells you nothing about who sent it.

## How this shows up on a real board

### UART: everything printed is public

A UART header is usually the first thing anyone examines on an unknown board. The debugging section taught you how to find the baud rate, and those techniques work for anyone else too.

What do people commonly find there? Boot logs that name the software versions and the partition layout, a console, and sometimes a bootloader prompt. The Embedded Security lesson on insecure bootloaders and exposed debug interfaces covers how to close those.

The point at the bus level is simpler: **anything printed on a UART is public to someone holding the board, and anything accepted on a UART is input from an unknown party.** A console that is "only for the factory" has no way to know it's in the factory.

### I2C and SPI: three ways an on-board bus becomes a problem

I2C and SPI usually stay on the board, which makes them feel private. Three patterns turn an on-board bus into a security problem.

**A secret crosses the bus in the clear.** Think of a key read from an external EEPROM at boot, or firmware loaded from an external SPI flash. Both are visible to a logic analyser on those pins. The flash encryption lesson in Embedded Security deals with data at rest in external memory. The same data is in transit on the bus every time it's read.

**A security decision crosses the bus as a plain value.** For example, a host MCU asks a companion chip "is this accessory genuine?", and the chip answers with one byte, 1 or 0. Now put an **interposer** on that trace: a small device that cuts the trace and sits in the middle, speaking to both sides. An interposer that always answers 1 defeats the check without knowing any key.

The fix is the challenge-response idea from the Replay lesson. The answer must be a MAC or signature over a fresh challenge chosen by the party making the decision. Then only the genuine chip can produce it, and yesterday's answer doesn't work today. The diagram after this section shows the two versions side by side.

**A sensor value drives a safety decision.** A temperature or current reading from an I2C sensor is whatever the bus delivers. Authenticating a low-cost sensor is rarely possible, so the defence has to sit in the code that consumes the reading: range and rate-of-change checks, a second independent measurement for decisions that matter, and a defined safe reaction when readings are implausible.`,
    {
      t: 'ascii',
      text: String.raw`   Decision in the clear                     Decision bound to a key

   MCU  -- "genuine?" ------> IC             MCU  -- nonce N ------------> IC
   MCU  <-- 0x01 -----------  IC             MCU  <-- MAC(K, N || result)  IC
                                             MCU checks the MAC itself
   An interposer answers 0x01                An interposer without K cannot
   for every question.                       produce a tag for a new N.`,
      caption:
        "The same I2C exchange drawn twice. The version on the right isn't free: the MCU has to hold a key (or a public key) that lets it verify the answer, and that is a key-management cost.",
    },
    `### CAN: three consequences of having no sender

The CAN lesson in Protocols stated the root cause in one sentence: CAN has no notion of who sent a frame. Three consequences follow, and each one comes from a mechanism you already know.

1. **Spoofing.** A node transmits a frame with an identifier that another node normally owns. Receivers filter on the identifier and accept it. This is the battery pack example from the start of this lesson.
2. **Flooding.** Arbitration always lets the lowest identifier win. So a node that transmits a very low identifier continuously wins every arbitration, and every other node waits. No rule limits how often a node may transmit.
3. **Silencing a node through error handling.** Fault confinement makes a controller take *itself* off the bus when its transmit error counter grows too large. That's a safety feature against a faulty node. As the Protocols lesson noted, it can be turned against a healthy node by a party that deliberately disturbs that node's frames.

Try the arbitration model below with the first consequence in mind. Give two nodes the same identifier, or give the "wrong" node a low identifier. Then look for anything on the bus that tells you which node was the sender.`,
    widget(
      'can-arbitration',
      {},
      'Arbitration is decided bit by bit on the identifier value alone. Look at the frame, and at what the other nodes see: none of it depends on which node is transmitting.',
    ),
    {
      t: 'predict',
      q: 'A CAN controller adds 8 to its transmit error counter for each transmission that ends in an error, subtracts 1 for each success, and goes bus-off when the counter exceeds 255. Starting from 0, what is the smallest number of consecutive disturbed transmissions that takes a healthy node off the bus?',
      choices: [
        {
          t: '32',
          ok: true,
          why: 'Each disturbed transmission adds 8, and 32 × 8 = 256, the first value above 255. Automatic retransmission means the victim supplies those attempts itself within milliseconds. The fault-confinement rules are in ISO 11898-1.',
        },
        {
          t: '255, because the counter must pass 255',
          why: 'That would be right if each error added 1. The counter rises by 8 per transmit error, a step that was chosen so that a faulty node is removed quickly.',
        },
        {
          t: '128, because that is the error-passive threshold',
          why: 'At 128 the node becomes error passive and changes how it signals errors, but it still transmits. Bus-off is a later threshold.',
        },
        {
          t: 'It cannot happen, because a node only counts its own faults',
          why: "The node can't tell a fault of its own from a disturbance imposed from outside. Both look the same to it: a bit that read back differently from what was sent.",
        },
      ],
      reveal:
        "Thirty-two frames is a fraction of a second on a busy bus. Here's how to read that as a defender: a bus-off event on a node with healthy wiring is a security-relevant event, and so is an error counter that climbs while the bus is otherwise quiet. Log both and report them. The reason is what comes next: once the genuine sender is silent, a spoofed stream has no competing frames to give it away.",
    },
    `**How does an adversary get onto a CAN bus in the first place?** There are three routes, in rising order of concern. The first is a diagnostic connector that's wired straight to the bus. The second is a physical splice into the harness. The third is a compromised node, typically one with an external interface such as a radio, a USB port or a media parser. The third matters most, because it needs no physical access at the time of the attack.

## Defences for CAN

We have three defences to work with. They do different jobs, so we'll take them one at a time and compare them at the end.

### 1. Authenticate the frames that matter, with freshness

The receiver's problem is that it can't tell who sent a frame. So give the legitimate sender something a forger can't produce. Add a [[Message authentication code]] computed with a key that only the legitimate sender and receivers hold. Add a counter too, so that a recorded frame can't be replayed later. The Replay lesson covered why the counter must be inside the MAC and why state is updated only after verification.

The difficulty that's specific to CAN is space: a classical CAN frame has 8 data bytes. So schemes send a **truncated** MAC (only some of its bytes) and only the low bits of the counter, and the receiver reconstructs the rest.

AUTOSAR's Secure Onboard Communication (SecOC) specification standardises this pattern for vehicles. CAN FD's larger payload makes it far more comfortable.

The code below is the receiver's side of such a scheme. Read it with one question in mind: at each step, what could a forger influence?`,
    code(CAN_AUTH, 'host-tested', {
      caption:
        'This is the receiver side of an authenticated classical CAN frame: up to 3 data bytes, 1 counter byte, 4 tag bytes. It was compiled and run on the host with a stand-in for `mac_compute`; it was not run on a CAN controller.',
      explain: [
        {
          lines: '34-36',
          md: 'If the counter could wrap round, old frames would become "new" again. So when it nears its maximum, the receiver refuses everything until the key is replaced.',
        },
        {
          lines: '40-43',
          md: "Only the low 8 bits of the counter travel in the frame, so the receiver has to rebuild the rest. It takes its stored counter and substitutes the received low byte. If the result isn't ahead of the stored value, it assumes the low byte has wrapped once.",
        },
        {
          lines: '44-47',
          md: "The acceptance window sets how many frames may be lost before sender and receiver need an explicit resynchronisation. A wide window helps availability. It doesn't help a forger, who still needs a valid tag.",
        },
        {
          lines: '50-57',
          md: 'Look at what goes into the MAC: the identifier and the *full* counter, not only the bytes on the wire. Including the identifier stops a valid frame for one message being accepted as another.',
        },
        {
          lines: '59-61',
          md: 'The truncated tag is compared in constant time, as you saw in the side-channel lesson.',
        },
        {
          lines: '62-66',
          md: "A forged frame changes nothing except the failure count. `last_ctr` moves only for an authentic frame, so garbage can't push the window forward.",
        },
      ],
    }),
    {
      t: 'figure',
      caption:
        'The authenticated frame from the code above: what travels in the 8 data bytes, and the longer input the receiver rebuilds and passes to the MAC. Only the counter low byte is sent; the rest of the counter comes from the receiver.',
      svg: `<svg viewBox="0 0 680 252" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="An 8-byte CAN data field holding data, a counter low byte and a 4-byte tag, above the MAC input of identifier, full counter and data">
  <g stroke="currentColor" stroke-width="1.5">
    <rect x="60" y="32" width="210" height="40" fill="var(--surface)"/>
    <rect x="270" y="32" width="70" height="40" fill="var(--copper-soft)"/>
    <rect x="340" y="32" width="280" height="40" fill="var(--mask-soft)"/>
    <rect x="60" y="152" width="124" height="40" fill="var(--surface)"/>
    <rect x="184" y="152" width="248" height="40" fill="var(--copper-soft)"/>
    <rect x="432" y="152" width="186" height="40" fill="var(--surface)"/>
  </g>
  <g stroke="currentColor" stroke-width="1" stroke-dasharray="3 3" fill="none">
    <line x1="130" y1="32" x2="130" y2="72"/>
    <line x1="200" y1="32" x2="200" y2="72"/>
    <line x1="410" y1="32" x2="410" y2="72"/>
    <line x1="480" y1="32" x2="480" y2="72"/>
    <line x1="550" y1="32" x2="550" y2="72"/>
    <line x1="122" y1="152" x2="122" y2="192"/>
    <line x1="246" y1="152" x2="246" y2="192"/>
    <line x1="308" y1="152" x2="308" y2="192"/>
    <line x1="370" y1="152" x2="370" y2="192"/>
    <line x1="494" y1="152" x2="494" y2="192"/>
    <line x1="556" y1="152" x2="556" y2="192"/>
  </g>
  <g fill="currentColor" text-anchor="middle">
    <text x="60" y="22" text-anchor="start" font-weight="600">Data field on the bus: 8 bytes</text>
    <text x="95" y="57">d0</text>
    <text x="165" y="57">d1</text>
    <text x="235" y="57">d2</text>
    <text x="305" y="57">ctr</text>
    <text x="375" y="57">t0</text>
    <text x="445" y="57">t1</text>
    <text x="515" y="57">t2</text>
    <text x="585" y="57">t3</text>
    <text x="165" y="94">data, up to 3 bytes</text>
    <text x="305" y="94">counter low byte</text>
    <text x="480" y="94">truncated tag, 4 bytes</text>
    <text x="60" y="140" text-anchor="start" font-weight="600">Input the receiver passes to the MAC</text>
    <text x="122" y="177">identifier</text>
    <text x="308" y="177">full 32-bit counter</text>
    <text x="525" y="177">data</text>
    <text x="122" y="214">2 bytes</text>
    <text x="308" y="214">4 bytes, rebuilt by the receiver</text>
    <text x="525" y="214">up to 3 bytes</text>
    <text x="340" y="242">The first 4 bytes of MAC(key, input) must equal the tag in the frame.</text>
  </g>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'In `auth_frame_accept`, `last_ctr` is 0x1F0 and a frame arrives whose counter byte is 0x05. What does the function do?',
          kind: 'code',
          choices: [
            {
              t: 'Refuses it: 0x205 is outside the window',
              ok: true,
              why: 'The rebuilt value 0x105 is not above 0x1F0, so 0x100 is added to give 0x205. That is 0x15, or 21, ahead of the stored counter, past the window of 16, so `fail_count` rises and no MAC is computed.',
            },
            {
              t: 'Checks the tag using 0x105 as the counter',
              why: 'The rebuilt counter must be ahead of the stored one. A value of 0x105 is behind 0x1F0, and the code moves it up by 0x100 before any other test.',
            },
            {
              t: 'Accepts it as 0x205 if the tag is right',
              why: 'A tag is only compared for counters inside the acceptance window. Work out how far 0x205 is from 0x1F0 and compare that distance with `AUTH_WINDOW`.',
            },
            {
              t: 'Sets `last_ctr` to 0x05 to resynchronise',
              why: 'Nothing in the function moves the stored counter backwards, and it changes only after a valid tag. A frame on its own cannot force a resynchronisation.',
            },
          ],
        },
      ],
    },
    {
      t: 'exercise',
      prompt: `The frame above carries a 32-bit tag. A compromised node can inject 1000 forged frames per second and each guess is independent. On average, a blind guess succeeds once in 2³² attempts. **How many days of continuous injection does that correspond to?** (Then repeat the estimate in your head for an 8-bit tag.)`,
      hints: [
        'Start with the number of attempts: 2³² = 4 294 967 296. Divide that by the injection rate to get seconds.',
        'To turn seconds into days, use 86 400 seconds in a day.',
      ],
      answer: { type: 'number', value: 49.7, tol: 0.6, unit: 'days' },
      solution: `Divide the attempts by the rate, then convert to days: 2³² ÷ 1000 per second ≈ 4.29 million seconds ≈ **49.7 days**.

With an 8-bit tag the same sum gives 256 ÷ 1000 ≈ a quarter of a second. So tag length is a direct trade between payload bytes and forgery resistance.

Two more things make the 32-bit figure acceptable in practice. First, the receiver's \`fail_count\` rises a thousand times a second during the attempt, and a monitor should report that long before day 49. Second, a single accepted forgery is one frame with random content. The design should make sure that one frame can't cause lasting harm, for example by requiring a command to be seen in several consecutive authenticated frames before acting on it.`,
    },
    widget(
      'replay-attack',
      { defence: 'counter' },
      'This is the counter model from the Replay lesson. Read the fob as a CAN sender and the lock as a receiver. Capture a message and replay it, then send the next genuine one and check that it is still accepted.',
    ),
    {
      t: 'worked',
      title: 'Switching on authenticated contactor commands without stopping the machines',
      problem: `The machine controller sends the contactor command on identifier 0x120 every 10 ms (an assumption for this example) with 2 data bytes. You want to move it to the authenticated format of the code above: data, 1 counter byte and 4 tag bytes, an acceptance window of 16, and a receiver that refuses everything once its counter is within 0x100 of the 32-bit maximum.

The pack and the machine controller are updated separately, and some machines in the field will run old controller firmware for months. Work out whether the format fits, what could stop a machine once authentication is enforced, and in which order to switch it on.`,
      steps: [
        {
          ask: 'Does the command still fit in a classical CAN frame once it is authenticated?',
          md: 'Add the overhead to the data: 2 data bytes + 1 counter byte + 4 tag bytes = 7 bytes, which is within the 8 bytes of a classical frame. The code allows at most 8 − 5 = 3 data bytes, so 2 is fine, with one byte to spare.',
        },
        {
          ask: 'How much loss can the acceptance window absorb at this rate?',
          md: "The window is 16 frames, and a frame is sent every 10 ms, so 16 × 10 ms = 160 ms of lost frames. A sender whose counter falls further out of step, for example a controller that restarts and forgets its counter, has its frames refused until the two sides resynchronise. So the sender's counter needs the same non-volatile care as the receiver's `last_ctr`, and the resynchronisation procedure has to exist before anything is enforced.",
        },
        {
          ask: 'When does the receiver stop accepting anything on this key?',
          md: 'A 32-bit counter allows about 2³² = 4 294 967 296 frames. At 100 frames per second that is 42 949 673 s, and 42 949 673 ÷ 86 400 ≈ 497 days. After that the pack refuses every command, which stops the machine as surely as an attack would. Key replacement has to be planned, tested and done well before then, and the counter value is worth reporting in telemetry.',
        },
        {
          ask: 'In which order do you switch authentication on across the fleet?',
          md: `1. Provision keys to packs and controllers (the key management lesson).
2. Update the packs to an **observe** mode: they run \`auth_frame_accept\` on every frame and count passes and failures, but still act on the command as before. The frame length (2 bytes or 7) tells the old and new formats apart. Observe mode protects nothing; it gives you data.
3. Update the machine controllers to send the authenticated format. A genuine sender should now produce zero failures; any machine that doesn't is one that enforcement would stop.
4. Enforce on a small group of machines first, then widen once they run normally.`,
        },
        {
          ask: 'What is the way back if enforcement stops a machine?',
          md: "Switching from enforce back to observe must not depend on the link you just protected. Make it a setting changed through the signed update path, which doesn't need the contactor command, and keep the previous pack image available. Test that way back on the small group before you widen.",
        },
      ],
      takeaway:
        'The format fits (7 of 8 bytes), the window covers 160 ms of loss at this rate, and the key must be replaced within about 497 days. Switch authentication on in the order observe, update senders, enforce on a few, widen, with a way back that does not need the link you are protecting.',
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Practise on a bench bus, not on a running machine',
      md: `A frame sent onto a CAN bus that controls a machine can actuate it: a contactor, a motor. Try the authentication code, the window and the counter handling on a bench bus you own (two development boards with CAN transceivers and correct termination) or in the simulation above. Never connect a test tool to a machine in operation.

Keep the error counters in view while you test. A wiring or bit-timing mistake on your bench shows up as error frames and bus-off, and you want to fix that before you read anything into the security counters.`,
    },
    `### 2. Segment the bus with a gateway

Authentication needs a key in every participating node, and older or cheaper nodes can't hold one. What can you do for those? The structural defence is to stop arbitrary traffic reaching the bus at all.

A [[Bus gateway]] is a node with two or more CAN interfaces that forwards only the frames on an allow-list. Each entry says: this identifier, from this side to that side, at most this often, and optionally with the payload checked against its defined ranges. Everything else is dropped and counted.

A gateway turns "any node can send any identifier" into "a node on segment A can cause exactly these frames on segment B". The exposure lesson later in this section comes back to gateways and one-way flows.

### 3. Detect anomalies in timing and content

The third defence relies on how regular CAN traffic is. Most control traffic on CAN is periodic. If identifier 0x120 normally arrives every 10 ms, a receiver or a dedicated monitor can check that it does, and notice when something else is going on.

| Observation | What it suggests |
|---|---|
| Rate of an identifier well above nominal | A second transmitter is adding frames |
| Payload alternating between two inconsistent values | A genuine and a forged stream interleaved |
| A node sees a frame with an identifier that only it transmits | Spoofing of that node, detectable by the victim itself |
| A periodic message stops; a node reports bus-off | Fault, or the silencing step described above |
| Diagnostic requests while the machine is in normal operation | Tooling attached where none is expected |

Be clear about what detection gives you. It doesn't prevent the first forged frame from being acted on. It gives you an event to log, a reason to enter a safe state, and evidence for the investigation.`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Authenticate, gateway or monitor?',
      md: `Use all three where the consequence justifies it. To choose between them, look at what each one costs and what it leaves uncovered.

- **Message authentication** is the only measure that makes the receiver *reject* a spoofed frame. It costs payload bytes, CPU time per frame, and key provisioning in every node (the key management lesson). Apply it to the short list of frames whose forgery is dangerous: actuation, mode changes, immobiliser and unlock messages. Authenticating every frame on a classical CAN bus usually doesn't fit.
- **A gateway** needs no change to existing nodes, and it limits what a compromised node can reach. It does nothing about a node on the *same* segment as the target.
- **Monitoring** is cheap and can be added late. By itself it protects nothing.

A design that picks only monitoring has decided to find out afterwards. If that's your decision, say so in the threat model.`,
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Treating identifier filters as access control',
      md: `A controller's acceptance filter discards identifiers the firmware isn't interested in. It's a performance feature.

In design reviews you'll often see the answer "we only accept 0x120 from the motor controller", when the filter accepts 0x120 from anything. The same mistake appears on I2C ("only the fuel gauge is at address 0x55") and on USB ("we only talk to our own vendor ID").

An address or identifier that the sender chooses for itself proves nothing.`,
    },
    `## USB: the host believes what the device says

USB differs from the other four buses in one important way. One end, the host, loads driver code according to what the other end says about itself. The USB lesson in Protocols put it this way: a USB device is whatever its descriptors claim.

Your product may be on either side of that arrangement, so we'll look at both.

### Your product as a host

When a device is attached, the host reads its [[Descriptor]] set and binds a class driver to each interface: HID for keyboards, mass storage, CDC for serial and network adapters, and so on. The host has no independent knowledge of what was plugged in.

Think about what that allows. A thing shaped like a memory stick may declare a keyboard interface and type commands. It may declare a network adapter and become the default route. A composite device may declare several classes at once. None of that requires a flaw in the host. It's the specified behaviour.

There's a second exposure at a lower level. Descriptors are length-prefixed structures supplied by the device, and the host's USB stack parses them before any driver has decided to trust the device. A parser that believes a length field is the integer and buffer overflow problem from the Embedded Security lessons, and here anyone who can touch the port can reach it.

On the host side you have four defences:

- **Build in only the class drivers the product uses.** If the port exists for memory sticks with update files, there's no reason for HID, network or serial class drivers to be in the image. On a microcontroller this is a build configuration of the vendor's host stack. On embedded Linux it's kernel configuration.
- **Do not authorise by default.** Make acceptance an explicit decision based on class, as in the fragment below.
- **Treat content from an accepted device as untrusted input.** A file from a memory stick goes through the same signature check as a file from the network (the secure update lesson).
- **Disable the host role entirely** if the product doesn't need it. Dual-role and On-The-Go controllers can often be fixed to device-only in configuration. Check the controller's documentation.`,
    {
      t: 'code',
      lang: 'sh',
      code: USB_AUTH,
      status: 'reviewed',
      caption:
        'This is the Linux kernel\'s USB authorisation interface in sysfs, written against the kernel documentation ("Authorizing (or not) your USB devices to connect to the system"). It was not run here. Bus and port numbers differ from system to system, and the behaviour for internal hubs depends on the kernel version.',
    },
    {
      t: 'check',
      questions: [
        {
          q: 'After step 1 of the fragment, a device is plugged into port 1-1 and nobody has written to its `authorized` file yet. Which exposure is still there?',
          kind: 'security',
          choices: [
            {
              t: 'Its descriptors have already been parsed',
              ok: true,
              why: 'Enumeration reads and parses the descriptors before any authorisation decision is made, so a length-field bug in the host USB stack can still be reached by whatever is plugged in.',
            },
            {
              t: 'It can type commands as a keyboard',
              why: 'Typing needs the HID driver bound to the interface, and the device is not configured or bound to any driver until it is authorised.',
            },
            {
              t: 'It can become the default network route',
              why: 'A network interface only appears once a class driver binds to the device, and binding waits for the authorisation write.',
            },
            {
              t: 'The host trusts it because of its vendor ID',
              why: 'Nothing in the fragment grants trust on the vendor ID. Reading it tells you what the device claims, and the decision is still yours.',
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Do not lock yourself out of the host',
      md: `If you reach the device through something that is itself a USB device on that host controller (a USB network adapter, a USB serial adapter, a keyboard), turning off default authorisation can leave it unconfigured the next time it enumerates, and your way in is gone.

Try it first on a development unit that has a second way in, such as the UART console. Use the runtime sysfs write, which lasts only until the next reboot, before you make the setting permanent, and check how your kernel version treats internal hubs.`,
    },
    `You might think of allowing only known vendor and product IDs. Those IDs are part of the same self-declared descriptors, so an allow-list of IDs filters out accidents and doesn't authenticate anything.

There is a way to get real evidence. USB-IF publishes an authentication specification for USB Type-C that lets a host verify a device certificate. Where it's supported, it replaces a claim with a proof. Check the USB-IF document library for its current status and scope.

### Your product as a device

Now turn it round. When your product is the device, the question is what your own descriptors offer to any host that it's plugged into.

Each interface is a door: a CDC serial console, a DFU (device firmware upgrade) interface, a vendor-specific debug interface, a mass-storage view of internal flash. List them from the firmware's descriptor tables, and decide for each one whether a production unit should present it.

Two examples. A DFU interface that accepts unsigned images is the insecure update path of the Embedded Security lesson with a connector on it. The USB Serial/JTAG controller on recent ESP32 variants is a device-side interface of this kind, and Espressif documents how to disable it for production.

## Deciding which links need protection

We've now seen what can go wrong on each bus. Protecting every trace on a board is neither possible nor useful, so you need a way to sort the links. Two questions do it.

1. **Where is the boundary an adversary cannot cross without detection or great effort?** Call it the [[Tamper boundary]]. For most products it's a single chip package. A link between two functions inside one MCU is inside the boundary. A trace between two chips is outside it, because the physical tampering lesson showed how little a plastic enclosure stops. A potted or tamper-responsive module moves the boundary outwards for the adversaries in your threat model.
2. **What crosses the link, and what does the receiver do with it?** Secrets need confidentiality. Values that drive a security or safety decision need authenticity and freshness. Everything else needs only the robustness you would give it anyway.

Put the two answers together and you get this table.

| What crosses the link | Outside the tamper boundary | Inside it |
|---|---|---|
| Key material, credentials | Do not send it. Keep keys inside one chip, or wrap them | Acceptable |
| A security verdict or unlock command | MAC or signature with a fresh nonce or counter | Acceptable |
| Firmware or configuration being loaded | Verified by the loader (secure boot), encrypted if confidential | Acceptable |
| Sensor readings used for control | Plausibility checks; authentication where the sensor supports it | Acceptable |
| Status, telemetry, logs | No secrets in them; otherwise leave in the clear | Acceptable |

One caution about encrypting a link between two chips: the encryption is only as good as the place where the two keys live. If the key sits in external flash next to the bus it protects, the adversary reads the key by the same method as the traffic.`,
    {
      t: 'check',
      questions: [
        {
          q: "An external EEPROM holds a calibration table that sets the pack's over-current trip point. The table is not secret, and the EEPROM and the MCU are separate chips. Using the table above, what does this link need?",
          kind: 'arch',
          choices: [
            {
              t: 'Authenticity, checked by the MCU',
              ok: true,
              why: 'The content drives a safety reaction and crosses outside the tamper boundary, so the MCU should verify a MAC or signature over it before using it. Nothing in it is secret, so encryption adds nothing.',
            },
            {
              t: 'Encryption of the EEPROM contents',
              why: 'Encryption hides values, and there is nothing secret here to hide. Unless something checks the data, a party who rewrites the chip still chooses the trip point.',
            },
            {
              t: 'Nothing, because the board is enclosed',
              why: 'For most products the tamper boundary is the chip package. A plastic enclosure only delays someone who has the board in hand.',
            },
            {
              t: 'A CRC over the table',
              why: 'A CRC catches corruption. Whoever edits the table can recompute it, because it contains no secret.',
            },
          ],
        },
      ],
    },
    {
      t: 'exercise',
      prompt: `Return to the battery pack controller. Its links are:

1. I2C to a fuel-gauge chip (cell voltages, current, temperature).
2. SPI to an external flash chip holding firmware and a log.
3. I2C to a secure element that holds the pack's identity key and signs challenges from the charger.
4. UART service header printing a boot log and offering a console.
5. CAN to the machine: periodic status out, contactor commands in.
6. USB device port presenting a CDC console and a DFU interface.

The MCU, fuel gauge, flash and secure element are separate chips on one board inside a clipped plastic housing. For each link, state what an adversary on the wire gains and choose one main measure. Write your answer before opening the solution.`,
      hints: [
        'Start by drawing the tamper boundary. Is the plastic housing one? And what sits inside each chip?',
        'Go through the links one at a time and ask what crosses each: a secret, a decision, code, a control input, or status. The table in this lesson then tells you what that kind of content needs.',
        'Link 3 looks protected because it involves a secure element. Ask what exactly crosses the bus, and who verifies it. Then ask who is allowed to send the element a request.',
      ],
      solution: `Start with the boundary. The housing is not a tamper boundary; each chip package is. So all six links are outside it, and what matters is what each one carries.

1. **Fuel gauge (I2C)**: observing this link reveals nothing sensitive. Injection or impersonation feeds false cell data to the protection logic. *Measure:* plausibility and rate checks in the MCU, and a hardware protection path (independent over-voltage and over-temperature cut-off) that doesn't depend on the bus.
2. **External flash (SPI)**: the firmware is readable and replaceable. *Measure:* secure boot, so that modified firmware doesn't run, and flash encryption if the firmware or log is confidential. The bus itself stays in the clear.
3. **Secure element (I2C)**: the identity key never crosses the bus, which is the point of the part. The signature goes to the charger, which verifies it, so an interposer can't forge it. What remains is that anything on the bus can *ask* the element to sign. *Measure:* accept that, or use the element's host-pairing feature if it has one, so that it only serves an authenticated MCU. Check its datasheet.
4. **UART header**: the boot log discloses versions, and the console gives control. *Measure:* remove the console from production builds or require authentication with a per-device credential, and reduce the log.
5. **CAN**: the status frames aren't sensitive. A forged contactor command is the example from the start of this lesson. *Measure:* authenticate contactor commands with a counter as in this lesson, require the command in consecutive authenticated frames, and monitor rate and failures. If the machine's controller can't hold a key, a gateway on the machine side is the fallback, and you write down the residual risk.
6. **USB**: this is a console and an update path for whoever plugs in. *Measure:* DFU accepts only signed images with anti-rollback, and the console interface is dropped in production or authenticated.`,
    },
    `## A harder case: a telematics module on the control bus

Here's a design to analyse yourself. A cellular telematics module is added to an existing machine design so that the fleet can be monitored remotely. It's wired to the same CAN segment as the motor controller and the battery pack, because the status frames it needs are already there. The module runs a full network stack and receives over-the-air configuration.

Write down four things:

- (a) What an adversary who compromises the module can now do on the bus, using only the three CAN consequences from this lesson.
- (b) A redesign using a gateway, stating exactly which identifiers may cross in each direction and at what maximum rate.
- (c) Which frames on the control segment you would still authenticate after the gateway is in place, and why the gateway doesn't make that unnecessary.
- (d) Two events the gateway should log.

When you reach the exposure lesson, compare your gateway rule set with the idea of a one-way flow described there.`,
    {
      t: 'refs',
      items: [
        {
          title:
            'ISO 11898-1: Road vehicles — Controller area network (CAN) — Part 1: Data link layer and physical coding sublayer',
          url: 'https://www.iso.org/',
          note: 'Fault confinement and error counter rules. Search the catalogue by number.',
        },
        {
          title: 'AUTOSAR: Specification of Secure Onboard Communication (SecOC)',
          url: 'https://www.autosar.org/',
          note: 'Truncated MAC and freshness value for in-vehicle frames. Find it under Classic Platform standards.',
        },
        {
          title: 'Linux kernel documentation: Authorizing (or not) your USB devices to connect to the system',
          url: 'https://www.kernel.org/doc/html/latest/usb/authorization.html',
        },
        {
          title: 'USB-IF document library (USB 2.0, class specifications, USB Type-C Authentication)',
          url: 'https://www.usb.org/documents',
        },
        {
          title: 'MITRE EMB3D threat model for embedded devices',
          url: 'https://emb3d.mitre.org/',
          note: 'See the networking and hardware threat categories.',
        },
        {
          title: 'CWE-306: Missing Authentication for Critical Function',
          url: 'https://cwe.mitre.org/data/definitions/306.html',
        },
        {
          title: 'CWE-319: Cleartext Transmission of Sensitive Information',
          url: 'https://cwe.mitre.org/data/definitions/319.html',
        },
        {
          title: 'CWE-1299: Missing Protection Mechanism for Alternate Hardware Interface',
          url: 'https://cwe.mitre.org/data/definitions/1299.html',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A design review states: "The pack only acts on contactor commands with identifier 0x120, and the acceptance filter drops everything else, so only the machine controller can command it." What is wrong?',
      kind: 'security',
      choices: [
        {
          t: 'The filter selects by identifier, which any node can transmit',
          ok: true,
          why: "An acceptance filter narrows down what the firmware has to look at, and that's all it does. The sender chooses the identifier, so the identifier carries no evidence of where the frame came from.",
        },
        {
          t: 'Acceptance filters are unreliable and let other identifiers through under load',
          why: "Hardware filters do what they're configured to do, under load as well. The weakness here is in what an identifier means, and the filter mechanism itself is sound.",
        },
        {
          t: 'Nothing, provided the CRC of each accepted frame is also checked by the firmware',
          why: 'The controller already checks the CRC, and a CRC contains no secret. A forged frame sent by a working node has a perfectly valid one.',
        },
        {
          t: 'The filter should use a 29-bit extended identifier, which is harder to guess',
          why: "Every node on the bus can see the identifiers in use, so there's nothing to guess. A longer identifier is as easy to copy as a short one.",
        },
      ],
    },
    {
      q: 'An MCU asks an authentication chip over I2C whether an attached cartridge is genuine. The chip replies with a status byte. Which change removes the weakness?',
      kind: 'arch',
      choices: [
        {
          t: 'Reply with a MAC over a nonce the MCU chose, checked by the MCU',
          ok: true,
          why: "Only a holder of the key can produce a tag for a challenge it hasn't seen before. That leaves an interposer with nothing to replay and nothing it can invent.",
        },
        {
          t: 'Reply with the status byte twice and compare the two copies for agreement',
          why: "Repetition protects against noise. A device that's impersonating the chip sends both copies itself, so they always agree.",
        },
        {
          t: 'Use a less common I2C address so that the chip is harder to find',
          why: "The address appears in every transaction on the bus, and the whole address range can be scanned in seconds. Hiding the chip that way doesn't last.",
        },
        {
          t: 'Raise the bus speed so that an interposer cannot react in time',
          why: 'An interposer is a microcontroller or FPGA, and it handles standard bus speeds easily. Timing gives no meaningful barrier.',
        },
      ],
    },
    {
      q: 'In `auth_frame_accept`, why is `last_ctr` written only after the tag comparison succeeds?',
      kind: 'code',
      choices: [
        {
          t: 'So a forged frame cannot move the acceptance window',
          ok: true,
          why: 'Suppose the state changed before verification. Then anyone could send garbage with a high counter byte, and the next genuine frames would fall outside the window.',
        },
        {
          t: 'Because writing non-volatile memory is slow and should be deferred as long as possible',
          why: "Write cost does matter in a design, but it isn't the reason for this ordering. The ordering is about who is allowed to influence stored state.",
        },
        {
          t: 'Because the counter value is secret until the tag has been checked',
          why: "The counter is sent in the clear, so it isn't secret at any point. Its protection comes from being covered by the MAC.",
        },
        {
          t: 'So that the compiler can keep the counter in a register during the comparison',
          why: "This ordering doesn't affect register allocation, and no security property depends on where the compiler keeps the counter.",
        },
      ],
    },
    {
      q: 'A monitor on a CAN bus sees identifier 0x120 arriving at twice its nominal rate, with payloads alternating between two different values. What is the most likely explanation?',
      kind: 'concept',
      choices: [
        {
          t: 'A second transmitter is sending 0x120 alongside the genuine one',
          ok: true,
          why: 'The genuine node keeps to its schedule. Injected frames therefore add to the rate, and the two streams interleave, which is why the payload alternates.',
        },
        {
          t: 'The genuine node has gone error passive and is retransmitting every frame',
          why: "A retransmission repeats the same payload after an error. It wouldn't produce two distinct values in steady alternation.",
        },
        {
          t: 'Bit stuffing is doubling the apparent frame count at the monitor',
          why: 'The controllers insert and remove stuff bits within a frame. Stuff bits never change how many frames are seen.',
        },
        {
          t: 'The bus is missing a termination resistor, which makes each frame reflect and arrive twice',
          why: "Poor termination causes bit errors and error frames. It doesn't produce clean duplicate frames with different data in them.",
        },
      ],
    },
    {
      q: 'An industrial controller has a USB-A port so that technicians can load recipe files from a memory stick. Which configuration best limits the port as an attack surface?',
      kind: 'security',
      choices: [
        {
          t: 'Include only the mass-storage class driver, and verify a signature on each file',
          ok: true,
          why: 'With no HID, network or serial drivers in the image, a device that claims those classes gets no driver. And the file content is still treated as untrusted input.',
        },
        {
          t: 'Accept only devices that present the vendor ID of an approved memory-stick brand',
          why: 'Vendor and product IDs sit in descriptors that the device writes for itself, so any device can present approved values.',
        },
        {
          t: 'Keep every class driver enabled, but log each device that is attached',
          why: 'A log records what happened. By the time the entry is written, a keyboard or network interface has already been bound and used.',
        },
        {
          t: 'Limit the port to low speed, since attack devices need high-speed USB',
          why: 'Keyboards are classic low-speed devices. The speed of a device says nothing about what it will do.',
        },
      ],
    },
    {
      q: 'Two chips on one board exchange data over SPI. In which case is leaving the link unprotected a defensible decision?',
      kind: 'arch',
      choices: [
        {
          t: 'It carries display pixel data that is also visible on the screen',
          ok: true,
          why: 'Nothing secret crosses this link and no security decision depends on it. Protecting it would add cost without removing a threat.',
        },
        {
          t: 'It carries a device key from external flash, because the board is inside a screwed enclosure',
          why: 'A screwed enclosure delays someone by minutes. After that, the key is readable on the bus every time the device boots.',
        },
        {
          t: 'It carries an unlock verdict from a companion chip, because SPI is harder to tap than I2C',
          why: 'The same logic analyser observes SPI lines. Push-pull drivers make injection slightly more work, and it stays feasible.',
        },
        {
          t: 'It carries firmware to be executed, because the firmware has a CRC-32 appended',
          why: 'A CRC detects accidental corruption only. Someone who replaces the firmware recomputes the CRC to match.',
        },
      ],
    },
    {
      q: 'A gateway sits between a body-electronics CAN segment and a drive-control segment. Which statement about what it achieves is accurate?',
      kind: 'concept',
      choices: [
        {
          t: 'It limits which frames a body-segment node can cause on the control segment',
          ok: true,
          why: 'The gateway forwards by allow-list. That bounds the reach of a compromised node to the listed identifiers, directions and rates.',
        },
        {
          t: 'It authenticates the sender of each forwarded frame for the receiving node',
          why: "The gateway knows which segment a frame came from. It doesn't know which node sent it, and receivers still can't tell senders apart within a segment.",
        },
        {
          t: 'It protects control-segment nodes from each other as well as from the body segment',
          why: 'Nodes that share a segment still see every identifier there and can send any of them. The gateway only stands between segments.',
        },
        {
          t: 'It removes the need for monitoring, because disallowed frames can no longer appear',
          why: 'The frames a gateway drops are the events most worth counting and reporting. Allowed identifiers can still be misused as well.',
        },
      ],
    },
  ],
} satisfies Lesson;
