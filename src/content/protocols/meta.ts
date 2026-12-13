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
    def: 'Short for acknowledge: a signal that says "I got that". On I2C, the receiver of a byte pulls SDA low on the ninth clock. On CAN, any node that received a frame correctly drives the ACK slot dominant. In a message protocol, it is a reply confirming receipt.',
  },
  {
    term: 'NACK',
    def: 'Short for not acknowledge. On I2C, it is SDA left high on the ninth clock. That can mean there is no device at that address, the device is busy, or the controller is ending a read.',
  },
  {
    term: 'Arbitration',
    def: 'The rule that decides which device transmits when more than one wants the bus. On CAN and I2C it is bitwise and non-destructive. SPI, UART and USB have none, because a single device is in charge of each wire.',
  },
  {
    term: 'Asynchronous',
    def: 'Communication with no clock wire. The sender and receiver agree on a bit duration in advance, and the receiver times its own samples.',
  },
  {
    term: 'Baud rate',
    def: 'The number of symbols per second on the line. For a UART one symbol is one bit, so the baud rate equals bits per second, and that count includes the start and stop bits.',
  },
  {
    term: 'Bit banging',
    def: 'Implementing a protocol in software, by toggling and reading GPIO pins from your own code instead of using a hardware peripheral.',
  },
  {
    term: 'Bit stuffing',
    def: 'Inserting an extra bit of the opposite level after a run of identical bits (five on CAN, six on USB). It guarantees the line has enough edges for receivers to stay synchronised.',
  },
  {
    term: 'Bit time',
    def: 'How long one bit lasts, which is 1 / bit rate. That is 104.2 µs at 9600 baud and 8.68 µs at 115200.',
  },
  {
    term: 'Bus contention',
    def: 'What happens when two outputs drive the same wire to different levels. With push-pull outputs it is a short circuit through both drivers.',
  },
  {
    term: 'Bus-off',
    def: 'The CAN controller state in which a node has stopped transmitting. A node enters it when its transmit error counter has exceeded 255.',
  },
  {
    term: 'Byte stuffing',
    def: 'Replacing reserved byte values inside a payload with escape sequences. Once the reserved value can no longer appear in the data, it can serve as an unambiguous frame delimiter. SLIP and COBS are examples.',
  },
  {
    term: 'CAN',
    def: 'Controller area network (ISO 11898). It is a differential bus for many nodes, with priority-based bitwise arbitration, a 15-bit CRC and built-in error confinement.',
  },
  {
    term: 'CDC-ACM',
    def: 'The USB communications device class, abstract control model. In practice it is a standard virtual serial port, and it appears on Linux as `/dev/ttyACM*`.',
  },
  {
    term: 'Checksum',
    def: 'A small value computed from a message and sent with it, so that the receiver can detect accidental corruption. Used loosely, the word means any such value. Used strictly, it means an arithmetic sum.',
  },
  {
    term: 'Chip select',
    def: 'The active-low SPI line that selects one peripheral and frames a transaction. It is written CS, and also SS or nCS.',
  },
  {
    term: 'Clock stretching',
    def: 'An I2C target holding SCL low to make the controller wait until the target is ready.',
  },
  {
    term: 'COBS',
    def: 'Consistent Overhead Byte Stuffing. It encodes a packet so that it contains no zero bytes, which frees 0x00 to delimit frames. The cost is one extra byte per 254.',
  },
  {
    term: 'Controller',
    def: 'The device that generates the clock and starts transfers on SPI and I2C. Older documents call it the "master".',
  },
  {
    term: 'CPHA',
    def: 'SPI clock phase, which says which clock edge data is sampled on. With CPHA = 0, data is sampled on the first clock edge after idle. With CPHA = 1, it is sampled on the second.',
  },
  {
    term: 'CPOL',
    def: 'SPI clock polarity: the level SCLK rests at between transactions. 0 means it rests low, and 1 means it rests high.',
  },
  {
    term: 'CRC',
    def: 'Cyclic redundancy check. You treat the message as a polynomial over GF(2) and divide it by a generator polynomial, and the CRC is the remainder. It detects all burst errors up to its own width.',
  },
  {
    term: 'Descriptor',
    def: 'A data structure that a USB device returns to describe itself. There are device, configuration, interface, endpoint and string descriptors.',
  },
  {
    term: 'Differential signalling',
    def: 'Sending a bit as the voltage difference between two wires. Noise that couples equally onto both wires cancels at the receiver. RS-485, CAN and USB use it.',
  },
  {
    term: 'Dominant',
    def: 'The CAN bus state (logic 0) that a node actively drives. It overrides recessive.',
  },
  {
    term: 'Recessive',
    def: 'The CAN bus state (logic 1) that is present when no node is driving. Any dominant bit overrides it.',
  },
  {
    term: 'Duplex',
    def: 'Which directions a link can carry data in, and when. Full duplex means both directions at once. Half duplex means both directions, one at a time. Simplex means one direction only.',
  },
  {
    term: 'Endianness',
    def: 'The order in which the bytes of a multi-byte value are stored or transmitted. Big-endian ("network order") sends the most significant byte first.',
  },
  {
    term: 'Endpoint',
    def: 'A numbered, one-directional data pipe in a USB device. An IN endpoint carries data from device to host, and an OUT endpoint from host to device. Endpoint 0 carries control requests.',
  },
  {
    term: 'Enumeration',
    def: 'What a USB host does with a newly attached device: it resets the device, reads its descriptors, assigns it an address and selects a configuration.',
  },
  {
    term: 'Flow control',
    def: 'A way for a receiver to make the sender pause. Examples are RTS/CTS wires, XON/XOFF bytes, I2C clock stretching, and acknowledgements in a higher protocol.',
  },
  {
    term: 'Frame',
    def: 'A unit of transmission with defined boundaries. At the UART level, a frame is one byte with its start and stop bits. At the protocol level, it is a complete message with header, payload and check.',
  },
  {
    term: 'Framing error',
    def: 'What a UART receiver reports when it finds a low level where the stop bit should be. Typical causes are a wrong baud rate, a wrong format, noise, or joining mid-stream.',
  },
  {
    term: 'HID',
    def: 'The USB human interface device class. It exchanges small reports, and you do not need to install a driver for it.',
  },
  {
    term: 'I2C',
    def: 'The inter-integrated circuit bus. It has two open-drain wires (SDA and SCL), 7-bit addresses, and an acknowledge after every byte. It is specified in NXP UM10204.',
  },
  {
    term: 'Idle state',
    def: 'The level a line rests at when nothing is being sent. That is high for UART TX, SDA, SCL and SPI CS, and recessive for CAN.',
  },
  {
    term: 'Logic analyser',
    def: 'An instrument that samples several digital lines against a threshold and records them as 0s and 1s over time. It usually comes with protocol decoders.',
  },
  {
    term: 'LSB first',
    def: 'The least significant bit is transmitted first. UART does this. I2C, CAN and most SPI devices send the most significant bit first.',
  },
  {
    term: 'MAC',
    def: 'Message authentication code. It is a check value computed with a secret key, so only someone who holds the key can produce a valid one. That protects against deliberate modification, which a CRC does not.',
  },
  {
    term: 'Open-drain',
    def: 'An output that can pull a line low or release it, and can never drive it high. A pull-up resistor supplies the high level. Several open-drain outputs can share a wire safely.',
  },
  {
    term: 'Oversampling',
    def: 'Sampling the receive line several times per bit (typically 16). The receiver uses the extra samples to find the start edge and to place the data sample in the middle of each bit.',
  },
  {
    term: 'Overrun',
    def: 'A received byte was lost because the previous one had not been read out of the UART (or its FIFO or buffer) in time.',
  },
  {
    term: 'Parity',
    def: 'One extra bit per UART frame, chosen to make the count of 1s even or odd. It detects any odd number of flipped bits.',
  },
  {
    term: 'Peripheral',
    def: 'The device that responds to a controller on SPI. On I2C the specification now says target. Older documents call it the "slave".',
  },
  {
    term: 'Target',
    def: 'The I2C role that responds to its address. The name is used from UM10204 revision 7 onward, and older documents call it the "slave".',
  },
  {
    term: 'Pull-up resistor',
    def: 'A resistor from a signal line to the supply. It defines the level of the line when no device is driving it low. Open-drain buses cannot work without one.',
  },
  {
    term: 'Push-pull',
    def: 'An output with transistors to both supply and ground, so it actively drives both levels. Only one push-pull output may drive a wire at a time.',
  },
  {
    term: 'Repeated start',
    def: 'An I2C START issued without a STOP before it. The controller uses it to change direction or address another device while keeping hold of the bus.',
  },
  {
    term: 'Resynchronisation',
    def: 'A parser finding the frame boundary again after corrupted or missing bytes. It can do that by hunting for a delimiter, waiting for a gap, or sliding along the data until a check value matches.',
  },
  {
    term: 'RS-232',
    def: 'An electrical standard for serial links with inverted, bipolar levels (roughly ±3 V to ±15 V). It is not directly compatible with logic-level UART pins.',
  },
  {
    term: 'RS-485',
    def: 'A differential, multi-drop electrical standard. It is usually half duplex on one twisted pair with 120 Ω termination, and it carries UART frames over long distances.',
  },
  {
    term: 'Sample point',
    def: 'The position within a bit at which the receiver reads the level. For a UART it is mid-bit. On CAN it is typically 75 to 87 % of the way through the bit.',
  },
  {
    term: 'Sequence number',
    def: 'A counter carried in each frame. It lets the receiver match replies to requests and recognise duplicates and losses.',
  },
  {
    term: 'Skew',
    def: 'The difference in arrival time between signals that were launched together, for example the bits of a parallel bus, or a clock and its data.',
  },
  {
    term: 'SLIP',
    def: 'Serial Line Internet Protocol (RFC 1055). It frames packets with the byte 0xC0, and escapes that value inside the data with two-byte sequences.',
  },
  {
    term: 'SPI',
    def: 'Serial peripheral interface. It is a push-pull, full-duplex, clocked bus with SCLK, MOSI, MISO and one chip select per peripheral. It has no formal standard.',
  },
  {
    term: 'Start bit',
    def: "The low bit that begins every UART frame. Its falling edge is the receiver's only timing reference for that frame.",
  },
  {
    term: 'Stop bit',
    def: 'One or two bit times of high level that end a UART frame and return the line to idle.',
  },
  {
    term: 'Synchronous',
    def: 'Communication in which a clock signal tells the receiver when to sample each bit.',
  },
  {
    term: 'Termination',
    def: "A resistor that matches a cable's characteristic impedance. Placed at the ends of the cable, it absorbs edges instead of reflecting them. CAN and RS-485 use 120 Ω at each end.",
  },
  {
    term: 'TLV',
    def: 'Type-length-value. It is a field encoding that describes itself, so a receiver can skip fields it does not understand.',
  },
  {
    term: 'Transceiver',
    def: "A chip that converts between logic-level signals and a bus's physical layer, for example CAN_H/CAN_L, RS-485 A/B, or RS-232 voltages.",
  },
  {
    term: 'TWAI',
    def: "Two-wire automotive interface. It is Espressif's name for the CAN-compatible controller in its chips, and it needs an external transceiver.",
  },
  {
    term: 'UART',
    def: 'Universal asynchronous receiver/transmitter. It is the hardware that sends and receives bytes, each framed by start and stop bits, at an agreed baud rate.',
  },
  {
    term: 'Wired-AND',
    def: 'A shared line that is low if any device pulls it low, and high only when every device has released it. I2C acknowledgement depends on it, and so does arbitration on I2C and CAN.',
  },
];

const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: 'UART: nothing received in either direction',
    area: 'UART',
    causes:
      'Check first for TX wired to TX and RX to RX. It can also be that there is no ground wire between the boards, that the firmware selects the wrong UART or pins, or that the adapter is on a different port from the one your terminal opened.',
    fix: "Start by measuring the idle levels: each TX pin should sit at the logic supply. Then swap the two data wires, and add the ground wire if it is missing. To check the PC side on its own, loop the adapter's TX to its own RX and type. If the characters echo, the PC side works.",
  },
  {
    symptom: 'UART: garbage characters, all of them wrong',
    area: 'UART',
    causes:
      'When every character is wrong, look for a baud rate mismatch by a large factor. The other candidates are an inverted signal (RS-232 or an inverting transceiver against a logic-level UART) and the wrong logic voltage.',
    fix: 'Measure the narrowest pulse on the line and compute 1/t to get the true rate. Check the idle level too: a logic-level UART idles high. Never connect RS-232 levels to an MCU pin.',
  },
  {
    symptom: 'UART: mostly correct text with occasional wrong characters or framing errors',
    area: 'UART',
    causes:
      'Mostly correct text points to a marginal link. The baud rates may be a few percent apart (from divider rounding, or an RC oscillator drifting with temperature). Other causes are slow edges on a long wire, noise, and a missing or poor ground.',
    fix: 'Calculate the actual rate each side produces, and aim for under ±2 % per side. To get there, use a crystal-derived clock, a fractional divider, or a rate the clock divides exactly. If the wiring is the problem, shorten the wires or lower the rate.',
  },
  {
    symptom: 'UART: text readable but some characters have the top bit set or are consistently substituted',
    area: 'UART',
    causes:
      'The two ends disagree on the frame format, for example 7E1 against 8N1, or parity enabled on one side only.',
    fix: 'Set data bits, parity and stop bits identically at both ends. If you do not know the format, decode a capture with each candidate. The one that gives no parity or framing errors is right.',
  },
  {
    symptom: 'UART: bytes go missing in bursts, especially at high rates',
    area: 'UART',
    causes:
      'This is a receiver overrun: the software does not empty the FIFO fast enough, and there is no flow control. On the sending side, the same symptom comes from a transmitter that writes without waiting for the ready flag.',
    fix: 'Any of these fixes it. Use interrupt-driven or DMA-driven reception with a large enough buffer. Enable RTS/CTS. Poll TX-ready before every write. Or add a framed protocol with acknowledgement and retry.',
  },
  {
    symptom: 'UART: first bytes after power-up are garbage, then it works',
    area: 'UART',
    causes:
      'There are three common causes. The receiver started listening in the middle of a frame. The boot ROM prints at a different baud rate from the application. Or the TX pin floated before it was configured.',
    fix: 'Have the protocol resynchronise, using a delimiter or an idle gap. Add a pull-up on TX so that the line idles high during reset. Expect boot-time output and discard it.',
  },
  {
    symptom: 'I2C: every address is NACKed',
    area: 'I2C',
    causes:
      'Nothing on the bus is answering. Check for missing pull-ups, SDA and SCL swapped, a device that is not powered or is held in reset, the wrong pins in firmware, or an 8-bit address form passed where the 7-bit form is expected.',
    fix: "Put a multimeter on both lines at idle: both must read the supply voltage. Check the device's supply pin. Then run a scan. If the device answers at half or double the address you used, the address form was wrong.",
  },
  {
    symptom: 'I2C: one device NACKs, others work',
    area: 'I2C',
    causes:
      'The bus itself is fine, so look at that one device. Its address may be wrong (the address-select pins are strapped differently than you assumed). It may be busy, as an EEPROM is during a write cycle. Or it may need a wake-up or a longer power-on delay.',
    fix: "Scan the bus and compare the result with the datasheet's address table for the strap pins. For EEPROMs, poll for ACK after writes. Check the power-on timing section of the datasheet.",
  },
  {
    symptom: 'I2C: bus stuck, SDA held low',
    area: 'I2C',
    causes:
      'A target may have been interrupted mid-byte by a controller reset, and is now waiting for clocks. It can also be a short to ground, or a powered-off device whose protection diodes clamp the line.',
    fix: 'Send up to nine SCL pulses with SDA released and then a STOP, or reset the target. Run this recovery at every start-up. If the line stays low while you remove the devices one by one, look for a short.',
  },
  {
    symptom: 'I2C: works at 100 kHz, fails at 400 kHz or when a cable is added',
    area: 'I2C',
    causes:
      'The pull-ups are too large for the bus capacitance, so the rising edges take longer than the rise-time limit. Relying on internal pull-ups gives the same fault.',
    fix: 'Estimate C_b and compute R_p(max) = t_r / (0.8473 × C_b). Fit a smaller resistor, but not one below R_p(min) = (V_DD − 0.4 V) / 3 mA. Then look at the rising edge on an oscilloscope.',
  },
  {
    symptom: 'I2C: scan shows devices at every address',
    area: 'I2C',
    causes:
      'SDA is stuck low, or reads low at every ninth clock, so every address looks acknowledged. The cause is a shorted line, a pull-up missing on SDA only, or a misconfigured controller pin.',
    fix: 'Measure SDA at idle. Disconnect the targets one at a time. Confirm that both pins are in open-drain mode, with pull-ups to the correct rail.',
  },
  {
    symptom: 'I2C: data plausible but wrong (temperature of 400 °C, values that jump)',
    area: 'I2C',
    causes:
      'The bus is working and the interpretation is wrong. You may have misread the byte order, alignment or scale from the datasheet. Two devices may be sharing an address. Or the code may be reading without setting the register pointer first.',
    fix: 'Decode the raw bytes by hand against the register description. Remove one device and rescan. Capture the transaction and check that it contains the pointer write and the repeated start.',
  },
  {
    symptom: 'SPI: every byte reads 0xFF',
    area: 'SPI',
    causes:
      '0xFF means MISO is not being driven. CS may not be reaching the device, or may have the wrong polarity. The device may be unpowered or in reset. Or MISO may be unconnected, with a pull-up holding it high.',
    fix: 'Probe CS at the device pin during a transfer: it must go low. Check the supply and reset pins. Check the continuity of MISO.',
  },
  {
    symptom: 'SPI: every byte reads 0x00',
    area: 'SPI',
    causes:
      'MISO may be shorted or held low. The device may be selected but not responding to the command you sent. Or MOSI and MISO may be swapped.',
    fix: 'Read a known constant (the ID register). Compare the command byte and word structure with the datasheet. Verify that SDO goes to MISO and that MOSI goes to SDI (SDO→MISO and SDI←MOSI).',
  },
  {
    symptom: 'SPI: values nearly right, shifted by one bit (0x42 read as 0x84 or 0x21)',
    area: 'SPI',
    causes:
      'A one-bit shift comes from sampling on the wrong edge. Either the clock mode (CPHA) is wrong, or the clock is too fast, so that MISO is sampled before it is valid.',
    fix: 'Re-read the timing diagram for the clock idle level and the sampling edge. Try the other CPHA. Then lower the clock: if the error disappears at low speed, the problem is timing and the mode was right.',
  },
  {
    symptom: 'SPI: first transaction works, later ones fail; or only single-byte commands work',
    area: 'SPI',
    causes:
      'The fault is in how CS is handled. It is toggled between the bytes of one transaction, or never raised between transactions, or its high time is too short.',
    fix: 'Hold CS low for the whole command and raise it afterwards. Check the minimum CS-high time in the datasheet. Capture CS together with the clock.',
  },
  {
    symptom: 'CAN: node transmits the same frame endlessly',
    area: 'CAN',
    causes:
      'There is no other node to acknowledge the frame, so the node keeps retrying. Either it is alone on the bus, or the other nodes are at a different bit rate or in listen-only mode.',
    fix: "Put a second, active node on the bus at the same bit rate. For a single-node test, use the controller's self-test or no-ACK mode.",
  },
  {
    symptom: 'CAN: bursts of error frames, nodes going bus-off',
    area: 'CAN',
    causes:
      'Look for missing or extra termination, CAN_H and CAN_L swapped on one node, a bit-rate or sample-point mismatch, long stubs, and a missing transceiver or common reference.',
    fix: "Power the bus off and measure between CAN_H and CAN_L: you should read 60 Ω. Check each node's polarity and bit-timing configuration. Look at the differential signal on an oscilloscope.",
  },
  {
    symptom: 'USB: board powers up but the computer shows nothing',
    area: 'USB',
    causes:
      'Power is arriving and data is not. The cable may be charge-only. D+ and D− may be swapped. The device pull-up may not be enabled, because the firmware crashed before starting USB. Or the board has no USB data connection on that connector.',
    fix: 'Try a cable you know carries data. Watch `dmesg --follow` while you plug in. On native-USB chips, enter the bootloader manually to rule out the application firmware.',
  },
  {
    symptom: 'USB: "device descriptor read error" in the kernel log',
    area: 'USB',
    causes:
      'Enumeration failed at the first request. The causes are poor signal integrity, VBUS dropping at attach, an inaccurate USB clock, or firmware that does not answer control requests in time.',
    fix: "Try another port and cable, and a powered hub. Measure VBUS at the board. Check what clock source the chip's documentation requires for USB.",
  },
  {
    symptom: 'Serial port name changes between /dev/ttyUSB0, ttyUSB1, ttyACM0',
    area: 'USB',
    causes:
      'This is normal behaviour. Names are assigned in plug order and by driver. A board with native USB also re-enumerates when it switches between bootloader and application.',
    fix: 'Use the stable links under `/dev/serial/by-id/`. On native-USB boards, expect a different device node in bootloader mode.',
  },
  {
    symptom: 'Any bus: works on the bench, fails intermittently when installed',
    area: 'General',
    causes:
      'Ask what installation changed. Longer wires bring capacitance, crosstalk between adjacent signal wires, and reflections. The ground return may now be shared with motor or LED currents. The ground between units may be missing. Or the supply may dip.',
    fix: 'Lower the speed as an experiment. Twist each signal with a ground wire. For long runs, move the link to a differential physical layer (RS-485, CAN). Check supply and ground with an oscilloscope while the fault occurs.',
  },
  {
    symptom: 'Any bus: works until the logic analyser is disconnected (or only when it is connected)',
    area: 'General',
    causes:
      'The analyser is changing the circuit. Either it is supplying the missing ground reference between two boards, or its input capacitance is slowing an edge that was marginal.',
    fix: 'Add a proper ground connection between the boards. Treat the dependence on the probe as proof of a marginal signal, and inspect that signal with an oscilloscope.',
  },
  {
    symptom: 'Framed protocol: receiver locks up or returns stale data after one corrupted frame',
    area: 'Protocol',
    causes:
      'The parser waits for ever for the bytes promised by a corrupted length field. Behind that are two omissions: there is no inter-byte timeout, and the length is not checked against the buffer size.',
    fix: 'Validate the length as soon as it arrives. Reset the parser on an inter-byte timeout. After any error, hunt for the next delimiter. Count errors so that the fault is visible.',
  },
  {
    symptom: 'Framed protocol: CRC always fails although the bytes look right',
    area: 'Protocol',
    causes:
      'The two ends are not computing the same CRC. They use different CRC parameters (polynomial, initial value, reflection, final XOR), cover a different range of bytes, or send the CRC bytes in a different order.',
    fix: 'Compute the check value for the ASCII string "123456789" at both ends, and compare each with the catalogue value for the CRC you intended. Write the coverage and byte order into the protocol document.',
  },
  {
    symptom: 'Request/response: a command is executed twice',
    area: 'Protocol',
    causes:
      'The response was lost, so the requester retried, and the responder treated the retry as a new request.',
    fix: 'Carry a sequence number in each request. The responder caches its last response, and when it sees a repeated sequence number it replays that response instead of acting again.',
  },
];

const refs: Reference[] = [
  {
    org: 'NXP',
    title: 'UM10204: I2C-bus specification and user manual',
    url: 'https://www.nxp.com/docs/en/user-guide/UM10204.pdf',
    note: 'This is the primary source for I2C timing, pull-up sizing, bus clear and the controller/target terminology (revision 7). URL not load-tested from this environment.',
  },
  {
    org: 'Bosch / ISO',
    title:
      'CAN Specification 2.0 (Robert Bosch GmbH, 1991); standardised as ISO 11898-1 (data link layer) and ISO 11898-2 (high-speed physical layer)',
    url: 'https://www.iso.org/standard/63648.html',
    note: 'Cited by title: there is no verified URL for the Bosch document. The link is the ISO catalogue page for ISO 11898-1:2015 and was not load-tested. The standard itself is paid.',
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
