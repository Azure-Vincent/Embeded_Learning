// Skills, glossary, troubleshooting and references for part c: communication and network security.

import type { GlossaryTerm, Reference, Skill, TroubleshootingEntry } from '../../../core/types.ts';

export const skills: Skill[] = [
  {
    id: 'def-c-bus-threats',
    name: 'State what a party on a UART, I2C, SPI, CAN or USB link can observe, inject and impersonate, and decide which board-level links need authentication or encryption',
    track: 'security',
  },
  {
    id: 'def-c-can-auth',
    name: 'Specify message authentication with a freshness counter for a CAN frame and place gateway filtering and timing monitors around it',
    track: 'security',
  },
  {
    id: 'def-c-usb-restrict',
    name: 'Restrict the USB classes and roles a product accepts or presents, and justify each one that remains',
    track: 'security',
  },
  {
    id: 'def-c-channel-requirements',
    name: 'Name the properties a secure channel must provide and identify which one a given design is missing',
    track: 'security',
  },
  {
    id: 'def-c-tls-review',
    name: 'Review an embedded TLS or DTLS client for disabled verification, missing name checks, untrusted time and weak entropy, and write the negative tests that expose each',
    track: 'security',
  },
  {
    id: 'def-c-device-identity',
    name: 'Choose between per-device certificates and pre-shared keys for device authentication and state the cost of each on a small MCU',
    track: 'security',
  },
  {
    id: 'def-c-wifi-provisioning',
    name: 'Design Wi-Fi credential provisioning for a headless device that requires proof of physical possession',
    track: 'security',
  },
  {
    id: 'def-c-ble-pairing',
    name: "Select a BLE pairing model from a device's input and output capabilities and state what it does not protect against",
    track: 'security',
  },
  {
    id: 'def-c-gatt-permissions',
    name: 'Assign encryption and authentication requirements to GATT characteristics and add application-layer authentication where the link is insufficient',
    track: 'security',
  },
  {
    id: 'def-c-exposure-inventory',
    name: 'Inventory the listening services, radios, discovery protocols, debug access and credentials a device exposes, from inside and from outside',
    track: 'security',
  },
  {
    id: 'def-c-surface-reduction',
    name: 'Decide for each exposed interface whether to remove, restrict, authenticate or keep it, with a justification',
    track: 'security',
  },
  {
    id: 'def-c-segmentation',
    name: 'Specify the network flows a device needs and design segmentation, gateway rules and one-way or outbound-only paths around them',
    track: 'security',
  },
];

export const glossary: GlossaryTerm[] = [
  {
    term: 'Tamper boundary',
    def: "The physical boundary that an adversary in your threat model can't cross without detection or great effort. It's often a single chip package, and an ordinary enclosure is not one. Any link that leaves the boundary needs protection that matches what it carries.",
  },
  {
    term: 'Bus gateway',
    def: 'A node with interfaces on two or more bus segments. It forwards only the messages on its allow-list, and it can also check direction, rate and value ranges. Its job is to bound what a compromised node on one segment can cause on another.',
  },
  {
    term: 'TLS',
    def: 'Transport Layer Security. A protocol that builds a secure channel over a reliable byte stream. It has two parts: a handshake that authenticates the peer and agrees keys, and a record layer that encrypts and authenticates the data. Version 1.3 is RFC 8446.',
  },
  {
    term: 'DTLS',
    def: 'Datagram TLS. This is the TLS design adapted to unreliable datagrams such as UDP. To cope with loss and reordering it adds explicit record sequence numbers, a replay window, handshake retransmission and a cookie exchange against forged source addresses. Version 1.3 is RFC 9147.',
  },
  {
    term: 'Forward secrecy',
    def: 'The property that recorded sessions stay confidential even if a long-term key is disclosed later. It works because the session keys came from ephemeral key agreement, and the secrets used for that were erased.',
  },
  {
    term: 'Mutual authentication',
    def: 'Both ends of a channel prove their identity to each other. For a device fleet, that usually means the device checks a server certificate and the server checks a per-device client certificate or key.',
  },
  {
    term: 'Pre-shared key (PSK)',
    def: "A symmetric key installed on both ends before they communicate. It's used to authenticate a TLS or DTLS handshake without certificates. It is sound only when each device has its own key and the key was generated from a real entropy source.",
  },
  {
    term: 'Pairing and bonding',
    def: "Two steps in Bluetooth Low Energy. Pairing is the procedure in which two devices agree keys and encrypt the link. Bonding is storing those keys, so that later connections don't need to pair again.",
  },
  {
    term: 'LE Secure Connections',
    def: 'The BLE pairing protocol introduced in Bluetooth 4.2, based on elliptic-curve Diffie-Hellman on P-256. It resists passive eavesdropping in every association model. Whether it resists an active attacker in the middle still depends on the model, and Just Works does not provide that.',
  },
  {
    term: 'Proof of possession',
    def: 'A per-device secret that only someone holding the device can obtain, because it is printed on the label or in a QR code. It is used to authenticate provisioning or first-time set-up.',
  },
  {
    term: 'Network segmentation',
    def: "Dividing a network into zones that are joined only through filtering points with default-deny rules. Each host can then reach only the flows it needs, and a compromise in one zone doesn't reach the others directly.",
  },
  {
    term: 'Data diode',
    def: 'A link that can physically carry data in one direction only, for example a serial line with a single signal wire connected, or an opto-isolated path. You use one to export telemetry from a control domain, with no return path that software could open.',
  },
];

export const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: 'Authenticated CAN frames are rejected after the receiver was powered off for a while',
    area: 'Bus security',
    causes:
      "There are two likely causes. While the receiver was off, the sender's counter may have advanced further than the receiver's acceptance window. Or the receiver keeps its counter in RAM, so it restarted from an old value.",
    fix: "Persist the receiver's counter, and define an explicit authenticated resynchronisation message. Do not widen the window until the problem disappears.",
  },
  {
    symptom: 'A node goes bus-off repeatedly although wiring and termination measure correctly',
    area: 'Bus security',
    causes:
      "It could be an intermittent electrical fault. It could also be another node that is disturbing this node's frames, or transmitting the same identifier with different data, which produces bit errors for both of them.",
    fix: "Log the error counters and bus-off events with timestamps, capture the bus with an analyser, and look for a second source of the node's identifiers. Treat it as a security event until you can explain it.",
  },
  {
    symptom: 'TLS handshake fails on a new board with "certificate not yet valid" or "expired"',
    area: 'Secure channels',
    causes: 'The device has no real-time clock, so the time it believes is at or near zero.',
    fix: 'Do not disable verification. Implement a time floor from the build time and the last saved time, obtain authenticated time, and check validity again before you send any data.',
  },
  {
    symptom: 'TLS handshake fails or the device resets when connecting to one particular server',
    area: 'Secure channels',
    causes:
      "That server is probably sending a longer certificate chain or larger records than your buffers and heap allow. The other possibility is that it uses an algorithm that wasn't enabled in the library configuration.",
    fix: 'Measure the heap during the handshake. Shorten the chain on the server if you control it, negotiate a smaller record size where that is supported, and enable only the algorithms the server actually uses.',
  },
  {
    symptom: 'A phone app can read or write a BLE characteristic without ever being asked to pair',
    area: 'Wireless',
    causes:
      'The characteristic has no encryption or authentication requirement. So the stack never returns an insufficient-security error, and without that error the central never starts pairing.',
    fix: 'Set the permission flags on each characteristic. Then test with a second device that has never paired.',
  },
  {
    symptom: 'Device re-enters Wi-Fi provisioning mode by itself',
    area: 'Wireless',
    causes:
      'The firmware falls back to provisioning whenever the network is unavailable. Anyone who is able to disrupt the link can trigger that.',
    fix: 'Enter provisioning only on a physical action, and time-limit it. In every other case, keep retrying the stored network indefinitely.',
  },
  {
    symptom: 'External scan shows a port that the inside listing does not explain',
    area: 'Exposure',
    causes:
      "There are three usual explanations. The service is started by a component you didn't review (a vendor agent, a module's co-processor firmware). Or the inside listing was taken before all services had started. Or the listing covered only IPv4.",
    fix: 'List the sockets again after full start-up, for both address families. Identify the process that owns the port and trace it to the image recipe. For a co-processor, read its vendor documentation.',
  },
  {
    symptom: 'Product stops working when the customer puts it on a filtered segment',
    area: 'Exposure',
    causes:
      'The product has a dependency nobody documented: broadcast discovery across subnets, a time server, a second cloud host, or an inbound connection.',
    fix: 'Capture all the traffic on an unfiltered test network and write the complete flow table from it. Then remove the dependencies you can, and document the rest.',
  },
];

export const refs: Reference[] = [
  {
    org: 'IETF',
    title: 'RFC 8446: The Transport Layer Security (TLS) Protocol Version 1.3',
    url: 'https://www.rfc-editor.org/rfc/rfc8446',
  },
  {
    org: 'IETF',
    title: 'RFC 9147: The Datagram Transport Layer Security (DTLS) Protocol Version 1.3',
    url: 'https://www.rfc-editor.org/rfc/rfc9147',
  },
  {
    org: 'IETF',
    title: 'RFC 5280: Internet X.509 Public Key Infrastructure Certificate and CRL Profile',
    url: 'https://www.rfc-editor.org/rfc/rfc5280',
  },
  { org: 'IETF', title: 'RFC 9525: Service Identity in TLS', url: 'https://www.rfc-editor.org/rfc/rfc9525' },
  {
    org: 'IETF',
    title: 'RFC 7925: TLS/DTLS Profiles for the Internet of Things',
    url: 'https://www.rfc-editor.org/rfc/rfc7925',
  },
  {
    org: 'Bluetooth SIG',
    title: 'Bluetooth Core Specification',
    url: 'https://www.bluetooth.com/specifications/specs/',
    note: 'Volume 3, Part H: Security Manager.',
  },
  {
    org: 'Wi-Fi Alliance',
    title: 'Wi-Fi security: WPA3, Protected Management Frames, Wi-Fi Easy Connect',
    url: 'https://www.wi-fi.org/discover-wi-fi/security',
  },
  {
    org: 'NIST',
    title: 'SP 800-121 Rev. 2: Guide to Bluetooth Security',
    url: 'https://csrc.nist.gov/pubs/sp/800/121/r2/upd1/final',
  },
  {
    org: 'NIST',
    title: 'SP 800-82 Rev. 3: Guide to Operational Technology (OT) Security',
    url: 'https://csrc.nist.gov/pubs/sp/800/82/r3/final',
  },
  {
    org: 'NIST',
    title: 'IR 8259A: IoT Device Cybersecurity Capability Core Baseline',
    url: 'https://csrc.nist.gov/pubs/ir/8259/a/final',
  },
  {
    org: 'ETSI',
    title: 'EN 303 645: Cyber Security for Consumer Internet of Things — Baseline Requirements',
    url: 'https://www.etsi.org/technologies/consumer-iot-security',
  },
  {
    org: 'ISO',
    title:
      'ISO 11898-1: Road vehicles — Controller area network (CAN) — Part 1: Data link layer and physical coding sublayer',
    url: 'https://www.iso.org/',
    note: 'Search the catalogue by number.',
  },
  {
    org: 'AUTOSAR',
    title: 'Specification of Secure Onboard Communication (SecOC)',
    url: 'https://www.autosar.org/',
    note: 'Classic Platform standards.',
  },
  { org: 'USB-IF', title: 'USB document library', url: 'https://www.usb.org/documents' },
  {
    org: 'kernel.org',
    title: 'Linux kernel documentation: Authorizing (or not) your USB devices to connect to the system',
    url: 'https://www.kernel.org/doc/html/latest/usb/authorization.html',
  },
  { org: 'Mbed TLS', title: 'Mbed TLS documentation', url: 'https://mbed-tls.readthedocs.io/' },
  {
    org: 'Espressif',
    title: 'ESP-IDF: ESP-TLS',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/protocols/esp_tls.html',
  },
  { org: 'MITRE', title: 'EMB3D threat model for embedded devices', url: 'https://emb3d.mitre.org/' },
  {
    org: 'MITRE',
    title: 'CWE-295: Improper Certificate Validation',
    url: 'https://cwe.mitre.org/data/definitions/295.html',
  },
  {
    org: 'MITRE',
    title: 'CWE-306: Missing Authentication for Critical Function',
    url: 'https://cwe.mitre.org/data/definitions/306.html',
  },
  {
    org: 'MITRE',
    title: 'CWE-1392: Use of Default Credentials',
    url: 'https://cwe.mitre.org/data/definitions/1392.html',
  },
];
