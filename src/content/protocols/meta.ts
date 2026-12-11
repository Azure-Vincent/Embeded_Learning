// Protocols: skills, glossary, troubleshooting table and references.

import type { GlossaryTerm, Reference, Skill, TroubleshootingEntry } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';

const skills: Skill[] = [
  {
    id: 'proto-line-states',
    name: 'Classify a link (serial or parallel, clocked or not, duplex, output type) and state its idle level',
    track: 'hardware',
  },
  { id: 'proto-uart-decode', name: 'Decode a UART frame from a waveform, bit by bit', track: 'hardware' },
  {
    id: 'proto-uart-wire',
    name: 'Wire a UART link correctly: crossover, ground, voltage levels, flow control',
    track: 'hardware',
  },
  {
    id: 'proto-baud-budget',
    name: 'Calculate bit time and divider error and judge whether two clocks are close enough',
    track: 'hardware',
  },
  {
    id: 'proto-i2c-read',
    name: 'Read an I2C transaction: start, address, direction, ACK/NACK, data, repeated start, stop',
    track: 'hardware',
  },
  {
    id: 'proto-i2c-pullup',
    name: 'Size I2C pull-up resistors from supply voltage, bus capacitance and speed',
    track: 'hardware',
  },
  {
    id: 'proto-spi-mode',
    name: 'Determine the SPI mode and word structure from a datasheet timing diagram or a capture',
    track: 'hardware',
  },
  {
    id: 'proto-can-arb',
    name: 'Predict the winner of CAN arbitration and name the fields of a CAN frame',
    track: 'hardware',
  },
  {
    id: 'proto-usb-enum',
    name: 'Explain USB enumeration and identify a device from its descriptors and device node',
    track: 'hardware',
  },
  {
    id: 'proto-roles',
    name: 'Identify who clocks and who may speak on a bus, and translate old and new signal names',
    track: 'hardware',
  },
  {
    id: 'proto-frame-design',
    name: 'Design a frame format and a receive state machine that resynchronises after garbage',
    track: 'programming',
  },
  { id: 'proto-crc', name: 'Compute a checksum or CRC and specify a CRC unambiguously', track: 'programming' },
  {
    id: 'proto-arbitration',
    name: 'Explain how each bus decides who transmits and design turn-taking rules for a shared line',
    track: 'hardware',
  },
  {
    id: 'proto-debug',
    name: 'Diagnose a broken link systematically, from power and ground up to the protocol',
    track: 'hardware',
  },
  {
    id: 'proto-logic-analyzer',
    name: 'Capture and decode bus traffic with a logic analyser at an adequate sample rate',
    track: 'hardware',
  },
  {
    id: 'proto-reliable',
    name: 'Implement request/response with sequence numbers, timeouts, retries and error counters',
    track: 'programming',
  },
];

const glossary: GlossaryTerm[] = [
  {
    term: 'ACK',
    def: 'Acknowledge. On I2C, the receiver of a byte pulls SDA low on the ninth clock. On CAN, any node that received a frame correctly drives the ACK slot dominant. In a message protocol, a reply confirming receipt.',
  },
  {
    term: 'NACK',
    def: 'Not acknowledge. On I2C, SDA left high on the ninth clock: no device at that address, the device is busy, or the controller is ending a read.',
  },
  {
    term: 'Arbitration',
    def: 'The rule that decides which device transmits when more than one wants the bus. Bitwise and non-destructive on CAN and I2C; absent on SPI, UART and USB, where a single device is in charge of each wire.',
  },
  {
    term: 'Asynchronous',
    def: 'Communication with no clock wire. Sender and receiver agree on a bit duration in advance and the receiver times its own samples.',
  },
  {
    term: 'Baud rate',
    def: 'Symbols per second on the line. For a UART one symbol is one bit, so it equals bits per second, including start and stop bits.',
  },
  {
    term: 'Bit banging',
    def: 'Implementing a protocol by toggling and reading GPIO pins from software instead of using a hardware peripheral.',
  },
  {
    term: 'Bit stuffing',
    def: 'Inserting an extra bit of opposite level after a run of identical bits (five on CAN, six on USB) so the line has enough edges for receivers to stay synchronised.',
  },
  { term: 'Bit time', def: 'The duration of one bit: 1 / bit rate. 104.2 µs at 9600 baud, 8.68 µs at 115200.' },
  {
    term: 'Bus contention',
    def: 'Two outputs driving the same wire to different levels. With push-pull outputs it is a short circuit through both drivers.',
  },
  {
    term: 'Bus-off',
    def: 'The CAN controller state in which a node has stopped transmitting because its transmit error counter exceeded 255.',
  },
  {
    term: 'Byte stuffing',
    def: 'Replacing reserved byte values inside a payload with escape sequences so the reserved value can serve as an unambiguous frame delimiter. SLIP and COBS are examples.',
  },
  {
    term: 'CAN',
    def: 'Controller area network (ISO 11898). A differential multi-node bus with priority-based bitwise arbitration, a 15-bit CRC and built-in error confinement.',
  },
  {
    term: 'CDC-ACM',
    def: 'The USB communications device class, abstract control model: a standard virtual serial port. Appears on Linux as `/dev/ttyACM*`.',
  },
  {
    term: 'Checksum',
    def: 'A small value computed from a message and sent with it so the receiver can detect accidental corruption. Loosely, any such value; strictly, an arithmetic sum.',
  },
  {
    term: 'Chip select',
    def: 'CS (also SS, nCS). The active-low SPI line that selects one peripheral and frames a transaction.',
  },
  { term: 'Clock stretching', def: 'An I2C target holding SCL low to make the controller wait.' },
  {
    term: 'COBS',
    def: 'Consistent Overhead Byte Stuffing. Encodes a packet so that it contains no zero bytes, at a cost of one extra byte per 254, so that 0x00 can delimit frames.',
  },
  {
    term: 'Controller',
    def: 'The device that generates the clock and starts transfers on SPI and I2C. Formerly "master".',
  },
  { term: 'CPHA', def: 'SPI clock phase. 0: data is sampled on the first clock edge after idle. 1: on the second.' },
  { term: 'CPOL', def: 'SPI clock polarity: the level SCLK rests at between transactions. 0 = low, 1 = high.' },
  {
    term: 'CRC',
    def: 'Cyclic redundancy check. The remainder of dividing the message, treated as a polynomial over GF(2), by a generator polynomial. Detects all burst errors up to its own width.',
  },
  {
    term: 'Descriptor',
    def: 'A data structure a USB device returns to describe itself: device, configuration, interface, endpoint and string descriptors.',
  },
  {
    term: 'Differential signalling',
    def: 'Sending a bit as the voltage difference between two wires. Noise coupled equally onto both cancels at the receiver. Used by RS-485, CAN and USB.',
  },
  { term: 'Dominant', def: 'The CAN bus state (logic 0) that is actively driven and overrides recessive.' },
  {
    term: 'Recessive',
    def: 'The CAN bus state (logic 1) present when no node is driving. Any dominant bit overrides it.',
  },
  {
    term: 'Duplex',
    def: 'Full duplex: both directions at once. Half duplex: both directions, one at a time. Simplex: one direction only.',
  },
  {
    term: 'Endianness',
    def: 'The order in which the bytes of a multi-byte value are stored or transmitted. Big-endian ("network order") sends the most significant byte first.',
  },
  {
    term: 'Endpoint',
    def: 'A numbered, one-directional data pipe in a USB device. IN is device-to-host; OUT is host-to-device. Endpoint 0 carries control requests.',
  },
  {
    term: 'Enumeration',
    def: 'The sequence in which a USB host resets a newly attached device, reads its descriptors, assigns an address and selects a configuration.',
  },
  {
    term: 'Flow control',
    def: 'A way for a receiver to make the sender pause: RTS/CTS wires, XON/XOFF bytes, I2C clock stretching, or acknowledgements in a higher protocol.',
  },
  {
    term: 'Frame',
    def: 'A unit of transmission with defined boundaries. At the UART level, one byte with its start and stop bits. At the protocol level, a complete message with header, payload and check.',
  },
  {
    term: 'Framing error',
    def: 'A UART receiver found a low level where the stop bit should be. Typical causes: wrong baud rate, wrong format, noise, or joining mid-stream.',
  },
  { term: 'HID', def: 'USB human interface device class. Exchanges small reports; needs no driver installation.' },
  {
    term: 'I2C',
    def: 'Inter-integrated circuit bus: two open-drain wires (SDA, SCL), 7-bit addresses, an acknowledge after every byte. Specified in NXP UM10204.',
  },
  {
    term: 'Idle state',
    def: 'The level a line rests at when nothing is being sent: high for UART TX, SDA, SCL and SPI CS; recessive for CAN.',
  },
  {
    term: 'Logic analyser',
    def: 'An instrument that samples several digital lines against a threshold and records them as 0s and 1s over time, usually with protocol decoders.',
  },
  {
    term: 'LSB first',
    def: 'The least significant bit is transmitted first. UART does this; I2C, CAN and most SPI devices send the most significant bit first.',
  },
  {
    term: 'MAC',
    def: 'Message authentication code. A check value computed with a secret key, so only a holder of the key can produce a valid one. Protects against deliberate modification, which a CRC does not.',
  },
  {
    term: 'Open-drain',
    def: 'An output that can pull a line low or release it, never drive it high. A pull-up resistor supplies the high level. Several can share a wire safely.',
  },
  {
    term: 'Oversampling',
    def: 'Sampling the receive line several times per bit (typically 16) to find the start edge and place the data sample in the middle of each bit.',
  },
  {
    term: 'Overrun',
    def: 'A received byte was lost because the previous one had not been read out of the UART (or its FIFO or buffer) in time.',
  },
  {
    term: 'Parity',
    def: 'One extra bit per UART frame chosen to make the count of 1s even or odd. Detects any odd number of flipped bits.',
  },
  {
    term: 'Peripheral',
    def: 'The device that responds to a controller on SPI. On I2C the specification now says target. Formerly "slave".',
  },
  { term: 'Target', def: 'The I2C role that responds to its address (UM10204 revision 7 onward). Formerly "slave".' },
  {
    term: 'Pull-up resistor',
    def: 'A resistor from a signal line to the supply that defines the level when no device drives the line low. Mandatory on open-drain buses.',
  },
  {
    term: 'Push-pull',
    def: 'An output with transistors to both supply and ground, so it actively drives both levels. Only one may drive a wire at a time.',
  },
  {
    term: 'Repeated start',
    def: 'An I2C START issued without a preceding STOP, used to change direction or address another device while keeping hold of the bus.',
  },
  {
    term: 'Resynchronisation',
    def: 'A parser recovering the frame boundary after corrupted or missing bytes, by hunting for a delimiter, waiting for a gap, or sliding until a check value matches.',
  },
  {
    term: 'RS-232',
    def: 'An electrical standard for serial links with inverted, bipolar levels (roughly ±3 V to ±15 V). Not directly compatible with logic-level UART pins.',
  },
  {
    term: 'RS-485',
    def: 'A differential, multi-drop electrical standard, usually half duplex on one twisted pair with 120 Ω termination. Carries UART frames over long distances.',
  },
  {
    term: 'Sample point',
    def: 'The position within a bit at which the receiver reads the level. Mid-bit for a UART; typically 75–87 % through the bit on CAN.',
  },
  {
    term: 'Sequence number',
    def: 'A counter carried in each frame so the receiver can match replies to requests and recognise duplicates and losses.',
  },
  {
    term: 'Skew',
    def: 'Difference in arrival time between signals that were launched together, for example the bits of a parallel bus or a clock and its data.',
  },
  {
    term: 'SLIP',
    def: 'Serial Line Internet Protocol (RFC 1055). Frames packets with the byte 0xC0 and escapes that value inside the data with two-byte sequences.',
  },
  {
    term: 'SPI',
    def: 'Serial peripheral interface: a push-pull, full-duplex, clocked bus with SCLK, MOSI, MISO and one chip select per peripheral. Has no formal standard.',
  },
  {
    term: 'Start bit',
    def: "The low bit that begins every UART frame. Its falling edge is the receiver's only timing reference for that frame.",
  },
  { term: 'Stop bit', def: 'One or two high bit times that end a UART frame and return the line to idle.' },
  { term: 'Synchronous', def: 'Communication in which a clock signal tells the receiver when to sample each bit.' },
  {
    term: 'Termination',
    def: "A resistor matching a cable's characteristic impedance, placed at its ends to absorb edges instead of reflecting them. 120 Ω at each end for CAN and RS-485.",
  },
  {
    term: 'TLV',
    def: 'Type-length-value. A self-describing field encoding that lets a receiver skip fields it does not understand.',
  },
  {
    term: 'Transceiver',
    def: "A chip that converts between logic-level signals and a bus's physical layer, for example CAN_H/CAN_L, RS-485 A/B, or RS-232 voltages.",
  },
  {
    term: 'TWAI',
    def: "Two-wire automotive interface: Espressif's name for the CAN-compatible controller in its chips. Needs an external transceiver.",
  },
  {
    term: 'UART',
    def: 'Universal asynchronous receiver/transmitter. Hardware that sends and receives bytes framed by start and stop bits at an agreed baud rate.',
  },
  {
    term: 'Wired-AND',
    def: 'A shared line that is low if any device pulls it low and high only when all release it. The basis of I2C acknowledgement and of I2C and CAN arbitration.',
  },
];

const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: 'UART: nothing received in either direction',
    area: 'UART',
    causes:
      'TX wired to TX and RX to RX; no ground wire between the boards; the wrong UART or pins selected in firmware; the adapter is on a different port than the terminal opened.',
    fix: "Measure idle levels: each TX pin should sit at the logic supply. Swap the two data wires. Add the ground wire. Loop the adapter's TX to its own RX and type: if characters echo, the PC side works.",
  },
  {
    symptom: 'UART: garbage characters, all of them wrong',
    area: 'UART',
    causes:
      'Baud rate mismatch by a large factor; inverted signal (RS-232 or an inverting transceiver against a logic-level UART); wrong logic voltage.',
    fix: 'Measure the narrowest pulse on the line and compute 1/t for the true rate. Check the idle level: logic-level UART idles high. Never connect RS-232 levels to an MCU pin.',
  },
  {
    symptom: 'UART: mostly correct text with occasional wrong characters or framing errors',
    area: 'UART',
    causes:
      'Baud rates a few percent apart (divider rounding, RC oscillator drift with temperature); slow edges on a long wire; noise; a missing or poor ground.',
    fix: 'Calculate the actual rate each side produces. Aim for under ±2 % per side. Use a crystal-derived clock, a fractional divider, or a rate the clock divides exactly. Shorten wires or lower the rate.',
  },
  {
    symptom: 'UART: text readable but some characters have the top bit set or are consistently substituted',
    area: 'UART',
    causes: 'Frame format mismatch (7E1 against 8N1, parity on one side only).',
    fix: 'Set data bits, parity and stop bits identically at both ends. Decode a capture with each candidate format; the one with no parity or framing errors is right.',
  },
  {
    symptom: 'UART: bytes go missing in bursts, especially at high rates',
    area: 'UART',
    causes:
      'Receiver overrun: the software does not empty the FIFO fast enough; no flow control; transmitter writing without waiting for the ready flag.',
    fix: 'Use interrupt- or DMA-driven reception with a large enough buffer; enable RTS/CTS; poll TX-ready before every write; or add a framed protocol with acknowledgement and retry.',
  },
  {
    symptom: 'UART: first bytes after power-up are garbage, then it works',
    area: 'UART',
    causes:
      'The receiver started listening mid-frame; the boot ROM prints at a different baud rate than the application; the TX pin floated before it was configured.',
    fix: 'Have the protocol resynchronise (delimiter or idle gap). Add a pull-up on TX so the line idles high during reset. Expect and discard boot-time output.',
  },
  {
    symptom: 'I2C: every address is NACKed',
    area: 'I2C',
    causes:
      'Missing pull-ups; SDA and SCL swapped; device not powered or held in reset; wrong pins in firmware; 8-bit address form passed where the 7-bit form is expected.',
    fix: "Multimeter on both lines at idle: both must read the supply voltage. Check the device's supply pin. Run a scan; if the device answers at half or double the address you used, the address form was wrong.",
  },
  {
    symptom: 'I2C: one device NACKs, others work',
    area: 'I2C',
    causes:
      'Wrong address (address-select pins strapped differently than assumed); device busy (EEPROM write cycle); device needs a wake-up or longer power-on delay.',
    fix: "Scan the bus and compare with the datasheet's address table for the strap pins. For EEPROMs, poll for ACK after writes. Check the power-on timing section.",
  },
  {
    symptom: 'I2C: bus stuck, SDA held low',
    area: 'I2C',
    causes:
      'A target was interrupted mid-byte by a controller reset and is waiting for clocks; a short to ground; a device powered off whose protection diodes clamp the line.',
    fix: 'Send up to nine SCL pulses with SDA released, then a STOP; or reset the target. Run this recovery at every start-up. If the line stays low with all devices removed one by one, look for a short.',
  },
  {
    symptom: 'I2C: works at 100 kHz, fails at 400 kHz or when a cable is added',
    area: 'I2C',
    causes:
      'Pull-ups too large for the bus capacitance: rising edges exceed the rise-time limit. Relying on internal pull-ups.',
    fix: 'Estimate C_b and compute R_p(max) = t_r / (0.8473 × C_b). Fit a smaller resistor not below R_p(min) = (V_DD − 0.4 V) / 3 mA. Look at the rising edge on an oscilloscope.',
  },
  {
    symptom: 'I2C: scan shows devices at every address',
    area: 'I2C',
    causes:
      'SDA is stuck or reads low at every ninth clock: shorted line, pull-up missing on SDA only, or a controller pin misconfigured.',
    fix: 'Measure SDA at idle. Disconnect targets one at a time. Confirm both pins are in open-drain mode with pull-ups to the correct rail.',
  },
  {
    symptom: 'I2C: data plausible but wrong (temperature of 400 °C, values that jump)',
    area: 'I2C',
    causes:
      'Byte order, alignment or scale misread from the datasheet; two devices sharing an address; reading without setting the register pointer first.',
    fix: 'Decode the raw bytes by hand against the register description. Remove one device and rescan. Capture the transaction and check for the pointer write and repeated start.',
  },
  {
    symptom: 'SPI: every byte reads 0xFF',
    area: 'SPI',
    causes:
      'MISO not driven: CS not reaching the device or wrong polarity; device unpowered or in reset; MISO unconnected with a pull-up.',
    fix: 'Probe CS at the device pin during a transfer: it must go low. Check supply and reset pins. Check continuity of MISO.',
  },
  {
    symptom: 'SPI: every byte reads 0x00',
    area: 'SPI',
    causes: 'MISO shorted or held low; device selected but not responding to the command sent; MOSI and MISO swapped.',
    fix: 'Read a known constant (the ID register). Compare the command byte and word structure with the datasheet. Verify SDO→MISO and SDI←MOSI.',
  },
  {
    symptom: 'SPI: values nearly right, shifted by one bit (0x42 read as 0x84 or 0x21)',
    area: 'SPI',
    causes: 'Wrong clock mode (CPHA); clock too fast so MISO is sampled before it is valid.',
    fix: 'Re-read the timing diagram: clock idle level and sampling edge. Try the other CPHA. Lower the clock; if the error disappears at low speed it is timing, not mode.',
  },
  {
    symptom: 'SPI: first transaction works, later ones fail; or only single-byte commands work',
    area: 'SPI',
    causes:
      'CS toggled between bytes of one transaction, or never raised between transactions; CS high time too short.',
    fix: 'Hold CS low for the whole command and raise it afterwards. Check the minimum CS-high time in the datasheet. Capture CS with the clock.',
  },
  {
    symptom: 'CAN: node transmits the same frame endlessly',
    area: 'CAN',
    causes:
      'No other node to acknowledge: it is alone on the bus, or the other nodes are at a different bit rate or in listen-only mode.',
    fix: "Put a second, active node on the bus at the same bit rate. For a single-node test use the controller's self-test or no-ACK mode.",
  },
  {
    symptom: 'CAN: bursts of error frames, nodes going bus-off',
    area: 'CAN',
    causes:
      'Missing or extra termination; CAN_H and CAN_L swapped on one node; bit-rate or sample-point mismatch; long stubs; no transceiver or no common reference.',
    fix: "Power off and measure 60 Ω between CAN_H and CAN_L. Check each node's polarity and bit-timing configuration. Look at the differential signal on an oscilloscope.",
  },
  {
    symptom: 'USB: board powers up but the computer shows nothing',
    area: 'USB',
    causes:
      'Charge-only cable; D+ and D− swapped; device pull-up not enabled (firmware crashed before starting USB); the board has no USB data connection on that connector.',
    fix: 'Try a known data cable. Watch `dmesg --follow` while plugging in. On native-USB chips, enter the bootloader manually to rule out the application firmware.',
  },
  {
    symptom: 'USB: "device descriptor read error" in the kernel log',
    area: 'USB',
    causes:
      'Enumeration failed at the first request: poor signal integrity, VBUS dropping at attach, inaccurate USB clock, or firmware that does not answer control requests in time.',
    fix: "Try another port and cable, and a powered hub. Measure VBUS at the board. Check the clock source requirement for USB in the chip's documentation.",
  },
  {
    symptom: 'Serial port name changes between /dev/ttyUSB0, ttyUSB1, ttyACM0',
    area: 'USB',
    causes:
      'Names are assigned in plug order and by driver; a board with native USB re-enumerates when it switches between bootloader and application.',
    fix: 'Use the stable links under `/dev/serial/by-id/`. Expect a different device node in bootloader mode on native-USB boards.',
  },
  {
    symptom: 'Any bus: works on the bench, fails intermittently when installed',
    area: 'General',
    causes:
      'Longer wires: capacitance, crosstalk between adjacent signal wires, reflections; ground return shared with motor or LED currents; missing ground between units; supply dips.',
    fix: 'Lower the speed as an experiment. Twist each signal with a ground wire. Move the link to a differential physical layer (RS-485, CAN) for long runs. Check supply and ground with an oscilloscope while the fault occurs.',
  },
  {
    symptom: 'Any bus: works until the logic analyser is disconnected (or only when it is connected)',
    area: 'General',
    causes:
      'The analyser is supplying the missing ground reference between two boards, or its input capacitance is slowing an edge that was marginal.',
    fix: 'Add a proper ground connection between the boards. Treat the dependence on the probe as proof of a marginal signal and inspect it with an oscilloscope.',
  },
  {
    symptom: 'Framed protocol: receiver locks up or returns stale data after one corrupted frame',
    area: 'Protocol',
    causes:
      'Parser waits for ever for the bytes promised by a corrupted length field; no inter-byte timeout; length not checked against the buffer size.',
    fix: 'Validate the length as soon as it arrives. Reset the parser on an inter-byte timeout. Hunt for the next delimiter after any error. Count errors so the fault is visible.',
  },
  {
    symptom: 'Framed protocol: CRC always fails although the bytes look right',
    area: 'Protocol',
    causes:
      'The two ends use different CRC parameters (polynomial, initial value, reflection, final XOR), cover a different range of bytes, or send the CRC bytes in a different order.',
    fix: 'Compute the check value for the ASCII string "123456789" at both ends and compare with the catalogue value for the intended CRC. Write the coverage and byte order into the protocol document.',
  },
  {
    symptom: 'Request/response: a command is executed twice',
    area: 'Protocol',
    causes: 'The response was lost, the requester retried, and the responder treated the retry as a new request.',
    fix: 'Carry a sequence number; the responder caches its last response and replays it for a repeated sequence number instead of acting again.',
  },
];

const refs: Reference[] = [
  {
    org: 'NXP',
    title: 'UM10204: I2C-bus specification and user manual',
    url: 'https://www.nxp.com/docs/en/user-guide/UM10204.pdf',
    note: 'The primary source for I2C timing, pull-up sizing, bus clear and the controller/target terminology (revision 7). URL not load-tested from this environment.',
  },
  {
    org: 'Bosch / ISO',
    title:
      'CAN Specification 2.0 (Robert Bosch GmbH, 1991); standardised as ISO 11898-1 (data link layer) and ISO 11898-2 (high-speed physical layer)',
    url: 'https://www.iso.org/standard/63648.html',
    note: 'Cited by title: no verified URL for the Bosch document. The link is the ISO catalogue page for ISO 11898-1:2015 and was not load-tested; the standard itself is paid.',
  },
  {
    org: 'USB-IF',
    title: 'USB document library: USB 2.0 specification and device class specifications (CDC, HID, MSC, DFU)',
    url: 'https://www.usb.org/documents',
    note: 'URL not load-tested from this environment.',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF: UART driver',
    url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/peripherals/uart.rst',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF: I2C driver',
    url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/peripherals/i2c.rst',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF: SPI master driver',
    url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/peripherals/spi_master.rst',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF: TWAI (CAN-compatible) driver',
    url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/peripherals/twai.rst',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF: USB Serial/JTAG controller console',
    url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-guides/usb-serial-jtag-console.rst',
  },
  {
    org: 'sigrok',
    title: 'sigrok wiki: protocol decoders',
    url: 'https://sigrok.org/wiki/Protocol_decoders',
    note: 'List of decoders usable in PulseView and sigrok-cli. URL not load-tested from this environment.',
  },
  { org: 'sigrok', title: 'PulseView (source repository)', url: 'https://github.com/sigrokproject/pulseview' },
  {
    org: 'IETF',
    title: 'RFC 1055: A nonstandard for transmission of IP datagrams over serial lines: SLIP',
    url: 'https://www.rfc-editor.org/rfc/rfc1055',
    note: 'The original description of SLIP framing. URL not load-tested from this environment.',
  },
];

export default { skills, glossary, troubleshooting, refs } satisfies SectionPart;
