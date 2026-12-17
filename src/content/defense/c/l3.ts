import { C, code, widget, SCOPE } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const WIFI_STA = C`
wifi_config_t wifi_cfg = {
    .sta = {
        /* Weakest network this station will join: refuses open, WEP and WPA. */
        .threshold.authmode = WIFI_AUTH_WPA2_PSK,
        /* true = refuse access points without Protected Management Frames. */
        .pmf_cfg = { .required = false },
    },
};
/* SSID and passphrase are copied in from provisioned storage, never compiled in. */
ESP_ERROR_CHECK(esp_wifi_set_config(WIFI_IF_STA, &wifi_cfg));
`;

const NIMBLE_GATT = C`
static const struct ble_gatt_svc_def valve_svcs[] = {
    {
        .type = BLE_GATT_SVC_TYPE_PRIMARY,
        .uuid = &valve_svc_uuid.u,
        .characteristics = (struct ble_gatt_chr_def[]) {
            {   /* Valve state: readable over an encrypted link */
                .uuid      = &valve_state_uuid.u,
                .access_cb = valve_access,
                .flags     = BLE_GATT_CHR_F_READ | BLE_GATT_CHR_F_READ_ENC,
            },
            {   /* Valve command: needs an authenticated (MITM-protected) pairing */
                .uuid      = &valve_cmd_uuid.u,
                .access_cb = valve_access,
                .flags     = BLE_GATT_CHR_F_WRITE | BLE_GATT_CHR_F_WRITE_ENC
                           | BLE_GATT_CHR_F_WRITE_AUTHEN,
                .min_key_size = 16,
            },
            { 0 }
        },
    },
    { 0 }
};

void valve_security_config(void)
{
    ble_hs_cfg.sm_io_cap  = BLE_HS_IO_DISPLAY_ONLY;   /* we can show a passkey */
    ble_hs_cfg.sm_bonding = 1;                        /* store keys for reconnection */
    ble_hs_cfg.sm_mitm    = 1;                        /* ask for an authenticated method */
    ble_hs_cfg.sm_sc      = 1;                        /* LE Secure Connections */
    ble_hs_cfg.sm_sc_only = 1;                        /* and refuse legacy pairing */
}
`;

export default {
  id: 'def-c-wireless',
  title: 'Wi-Fi and Bluetooth Low Energy security',
  minutes: 55,
  summary:
    'Radio links reach people who never touch the device. We look at what Wi-Fi and BLE link security give you, where provisioning and pairing go wrong, and when you need to authenticate above the link.',
  skills: ['def-c-wifi-provisioning', 'def-c-ble-pairing', 'def-c-gatt-permissions'],
  blocks: [
    `## Why wireless links need their own security design

Wi-Fi and Bluetooth Low Energy connect most consumer and building products to a phone or a network. The difference from a wire is reach. A radio link reaches everyone within range, so a party near the device can receive its traffic and transmit to it without ever touching it.

Wireless security covers three things:

- the link protection each standard offers (WPA2 and WPA3 for Wi-Fi, pairing and bonding for BLE);
- the set-up step in which a device with no screen receives its network credentials;
- the authentication of commands above the link.

A product that leaves any of the three open can be read, reconfigured or controlled from outside the building.

We'll use one example device all the way through this lesson. An irrigation controller on a garden wall has no screen and one button. To join the owner's Wi-Fi, a new unit starts an open access point called \`Irrigator-4F2A\` and serves a web page where the owner types the home network's name and passphrase.

For local control it also offers a BLE service with a "valve command" characteristic that the phone app writes to. The characteristic is left open, on the grounds that the app has a login screen.

Keep that design in mind. The sections on provisioning and on GATT permissions show what a party with a laptop 30 metres away can learn and do with it, during set-up and afterwards.`,
    {
      t: 'callout',
      kind: 'sim',
      md: SCOPE + ` Radio experiments in particular belong on your own devices and your own network.`,
    },
    `## Radio removes the physical-access assumption

The wired-bus lesson asked what a party with access to the wire could do. On a radio link, everyone within range has that access. Three things about range work against you as the defender:

- **Range is set by the listener's antenna, not yours.** A product's "10 metre range" describes its own small antenna talking to a phone. A directional antenna and a sensitive receiver hear it from much further away.
- **Listening leaves no trace.** There's no tap to find and no connection event to log.
- **Every identifier on the air is self-declared.** A Wi-Fi network name, a MAC address and a BLE device address are all chosen by the transmitter, like a CAN identifier. An allow-list of addresses is not authentication.

So the three questions from the previous lesson have the same answers for a bare radio link as for an open bus. Observe: yes. Inject: yes. Impersonate: yes.

Everything else in this lesson is cryptography added to change those answers. There's one thing cryptography can't change: anyone can transmit noise. **Availability over radio cannot be guaranteed**, so a device must behave safely when its link disappears. A valve that closes after a time limit, without needing a "close" command, is one example.

## Wi-Fi

### How WPA2-Personal and WPA3-Personal work, at concept level

Both protect frames between a **station** (your device) and an access point, and both start from a passphrase shared by everyone on the network. Where they differ is in how the passphrase is used.

**WPA2-Personal.** A master key is derived from the passphrase and the network name. When a station joins, it and the access point run a four-message handshake. In it, each side contributes a random value, both derive fresh session keys from the master key and those values, and each proves to the other that it knows the master key.

Two weaknesses follow from that construction:

- Someone who records one handshake holds everything needed to test passphrase guesses **offline**, at whatever rate their hardware allows, with no further contact with the network. The security of the network is then exactly the unpredictability of the passphrase.
- Anyone who knows the passphrase and records a station's handshake can derive that station's session keys. There's no forward secrecy, and every legitimate user of the network can read the others' frames.

There was a third gap. WPA2 left most management frames unauthenticated unless Protected Management Frames (PMF) was enabled. So a forged "disconnect" could push a station off the network and make it repeat the handshake on demand.

**WPA3-Personal** replaces the passphrase-derived handshake with SAE (Simultaneous Authentication of Equals), a password-authenticated key exchange. The property that matters is this: a recording of the exchange doesn't let anyone test guesses offline. Each guess needs a live exchange with the access point or station, and a live exchange can be rate-limited and noticed. Session keys have forward secrecy, and PMF is mandatory.

Many networks run a **transition mode** that accepts both. A station that's willing to use either one can be steered to the weaker one. So set a floor on the station side, as the next fragment does.`,
    code(WIFI_STA, 'idf-checked', {
      caption:
        'An ESP-IDF station configuration with a minimum authentication mode. The types, fields and constants were checked against the ESP-IDF v6.1 headers; the fragment was not compiled as a whole or run on a board.',
      explain: [
        {
          lines: '4',
          md: "The station ignores access points that offer anything weaker than WPA2-Personal, so it won't join a look-alike open network with the same name. Set `WIFI_AUTH_WPA3_PSK` where you control the access points and they all support it.",
        },
        {
          lines: '6',
          md: "According to the v6.1 header, the station uses PMF whenever the access point advertises it. Setting `required = true` goes further and refuses access points that don't.",
        },
      ],
    }),
    {
      t: 'check',
      questions: [
        {
          q: "A customer's access point supports WPA2-Personal only, without Protected Management Frames. A field update changes the station configuration to `.pmf_cfg = { .required = true }`. What happens after the update?",
          kind: 'code',
          choices: [
            {
              t: 'The device no longer joins that network',
              ok: true,
              why: "Required PMF makes the station refuse access points that don't offer it. A headless device that refuses its only network goes offline, and an update that would undo the setting can't reach it over Wi-Fi.",
            },
            {
              t: 'It joins and turns PMF on at the access point',
              why: "The station can't change what the access point supports. PMF needs both ends to take part.",
            },
            {
              t: 'It joins without PMF and logs a warning',
              why: 'That describes `required = false`, where PMF is used only when the access point advertises it.',
            },
            {
              t: 'It joins over WPA3 instead',
              why: "This access point offers WPA2 only. The station's settings decide what it will accept, not what the access point can offer.",
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Raising the Wi-Fi floor on installed devices',
      md: `A stricter floor (WPA3, or PMF required) is right where you know the access points. On devices already installed, it can make a unit refuse the network it has been using, and a headless device that is off the network can't receive the update that would undo the change.

Before such a change, find out what each installed unit's network offers (have the device report it, if your stack exposes that). Apply the stricter floor only to units whose network already meets it, roll it out in stages, and check that the physical-button provisioning path still works as the owner's way back. Don't add a silent fallback to a weaker mode: that is the steering the floor exists to stop.`,
    },
    `There are also enterprise modes (802.1X), in which each station authenticates individually to a server. They exist for managed networks. They bring certificate handling to the device, and the failures from the secure-channels lesson apply to them unchanged.

For protocol detail in any mode, the authoritative sources are the Wi-Fi Alliance specifications and IEEE 802.11.

### Treat the local network as untrusted

Link security answers one question: can a party who is *not on the network* read or forge frames? It says nothing about parties who *are* on it.

Who is on a typical network? Every other device, guests who were given the passphrase, a compromised laptop, and whoever operates the access point. Above the link, your device's traffic is ordinary IP traffic to all of them.

That has three consequences for your design:

- Traffic to the vendor's service uses TLS with full verification exactly as in the previous lesson, even though "the Wi-Fi is encrypted".
- A local API (a web page, a control port) authenticates its callers. "Only reachable from the LAN" is not an access control. The next lesson develops this.
- The stored passphrase is a secret that belongs to the *owner*, and it protects all their other devices. Store it as carefully as a key (the flash encryption lesson) and erase it on factory reset.

### The provisioning problem

Here's a chicken-and-egg problem. A headless device needs the network's name and passphrase before it has any secure link at all. So how do the credentials get to it? The way they travel is called [[Provisioning]], and it's the most exposed moment in the product's life.

Go back to the irrigation controller. Its open access point and web form have three weaknesses:

1. The access point is open, so frames to it are unencrypted. A receiver within range reads the home passphrase off the air as the owner submits the form.
2. The owner's phone joins \`Irrigator-4F2A\` because of its name. A stronger transmitter using the same name gets the phone instead, serves an identical form, and collects the passphrase.
3. The controller accepts configuration from whoever connects first. A party within range can connect before the owner does and put the controller on a network they control.

All three trace back to the passphrase: it was sent over a channel with no confidentiality and no authentication in either direction. The safer patterns all add a secret or an action that requires **physical possession** of the device. The table lists four of them.

| Pattern | What makes it safer | What to check |
|---|---|---|
| [[Proof of possession]] | A per-device secret printed on the label or in a QR code authenticates a key exchange between phone and device; credentials then travel encrypted under the agreed key | The secret is unique per device and random; the exchange does not let an observer test guesses offline; attempts are limited |
| **Public key in a QR code** (Wi-Fi Easy Connect) | The phone learns the device's public key by scanning, so it can authenticate the device and encrypt to it | Supported by the device's Wi-Fi stack and the owner's phone |
| **Physical action opens a short window** | Provisioning mode starts only on a button press and closes on success or after a timeout | The window really closes; re-provisioning needs the button again and erases the old credentials |
| **Out-of-band transfer** (NFC, USB) | The channel has centimetre range or a cable | The transfer interface is otherwise closed |

Espressif's provisioning components for ESP-IDF implement the first pattern over BLE or a temporary access point. Their security schemes combine a key exchange with a proof-of-possession string, and their documentation describes each scheme and which ones are recommended.

Wi-Fi Protected Setup's PIN method is an older attempt at the same goal with well-documented weaknesses. Do not rely on it.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Leaving provisioning reachable after set-up',
      md: `Think about a device that returns to provisioning mode whenever it loses its network. Anyone able to disrupt the link can force it there, and it will then accept a new configuration from them.

Provisioning mode should require a deliberate physical action, be time-limited, and be recorded in the device's log.

The same goes for a device that falls back to joining open networks when its own is unavailable. It has handed the choice of network to whoever is nearest.`,
    },
    {
      t: 'exercise',
      prompt: `Compare offline and online guessing with assumed numbers (these rates are **assumptions for the exercise**, not measurements). A WPA2-Personal network uses a passphrase of 8 random lowercase letters, so there are 26⁸ ≈ 2.09 × 10¹¹ possibilities. Someone has recorded one handshake and tests 100 000 guesses per second offline. **How many days does it take to try every possibility?**`,
      hints: [
        'Divide the number of possibilities by the guess rate. That gives you the time in seconds.',
        'The division is 2.09 × 10¹¹ ÷ 10⁵ = 2.09 × 10⁶ seconds. To convert to days, a day is 86 400 seconds.',
      ],
      answer: { type: 'number', value: 24.2, tol: 0.5, unit: 'days' },
      solution: `Divide the possibilities by the rate: 2.09 × 10¹¹ ÷ 100 000 per second ≈ 2.09 × 10⁶ s ≈ **24 days** for the whole space. On average the right passphrase turns up about halfway, so about 12 days. None of it needs any interaction with the network after the first recording.

Now suppose each guess had to be a live exchange limited to one per second, as a password-authenticated exchange allows the access point to enforce. The same search takes 2.09 × 10¹¹ seconds, which is over six thousand years, and every attempt is visible to the access point.

You can draw two design conclusions from this. First, where only WPA2 is available, passphrase strength is the whole defence. A device that generates or displays a passphrase should make it long and random. Second, for your own provisioning secret, choose a protocol in which guesses can't be tested offline, and then limit attempts.`,
    },
    {
      t: 'worked',
      title: 'How many guesses does a provisioning window allow?',
      problem: `A redesigned irrigation controller uses proof of possession: the label carries an 8-digit random code, and the exchange doesn't let an observer test guesses offline. Provisioning mode opens only after a button press, closes after 120 seconds, and closes early after 10 wrong codes. (These numbers are design choices for the example.)

Find the chance that a stranger within range guesses the code during one window, how many windows even odds would take, and what in the design keeps that number meaningful.`,
      steps: [
        {
          ask: 'How large is the space of codes?',
          md: '8 decimal digits give 10⁸ = 100 000 000 possible codes.',
        },
        {
          ask: 'What is the chance of success in one window?',
          md: '10 guesses out of 10⁸: 10 ÷ 10⁸ = 10⁻⁷, or 1 in 10 000 000. Each guess is a live exchange, so the device can count it and record it.',
        },
        {
          ask: 'How many windows does it take to reach even odds?',
          md: 'Half the space is 5 × 10⁷ codes. At 10 per window that is 5 × 10⁷ ÷ 10 = 5 × 10⁶ windows, and every one of them needs the owner to press the button. A stranger only gets the windows the owner opens, usually one.',
        },
        {
          ask: 'Which design change would make the arithmetic meaningless?',
          md: 'Letting the window open without the button, for example whenever the device loses its network (the mistake described above). Then a party who can disrupt the link opens windows at will, and the 10-per-window limit no longer bounds anything. Keep the button, and make the device say why a window closed, so an owner who mistyped ten times knows to press it again.',
        },
      ],
      takeaway:
        'With an online-only exchange, a per-window attempt limit and a window that only a physical action opens, the chance per window is 10 ÷ 10⁸ = 10⁻⁷. The numbers hold only while the owner controls how many windows exist.',
    },
    `## Bluetooth Low Energy

The ESP32 section used BLE's data model: a peripheral advertises, a central connects, and data lives in [[GATT]] characteristics.

Now look at it as a security question. Without further steps, that connection is **unencrypted and unauthenticated**. Any device in range can connect to a connectable peripheral and read or write every characteristic whose permissions allow it. A passive receiver can follow the connection too.

### Pairing and bonding

BLE's answer has two steps with similar names. **Pairing** is the procedure in which two connected devices agree keys and turn on link encryption. **Bonding** is storing those keys, so that later connections can be encrypted without pairing again. A bond is long-term key material, and you store and erase it with the same care as any other key.

Pairing begins with each side stating two things. One is its input/output capabilities: display, yes/no button, keyboard, or none. The other is its requirements, including whether it wants protection against an attacker in the middle. From those, the two devices select one of four **association models**:

| Model | What the user does | Protection against an active attacker in the middle |
|---|---|---|
| **Just Works** | Nothing | None |
| **Passkey Entry** | Reads six digits from one device, types them on the other | Yes, if the passkey is fresh and random each time |
| **Numeric Comparison** | Compares six digits shown on both and confirms | Yes |
| **Out of Band** | Uses another channel, such as NFC, to carry pairing data | As good as the other channel |

The association model is what the user sees. Underneath it there are two generations of the pairing protocol.

- **LE legacy pairing** (the original, from Bluetooth 4.0) derives the link key from a short temporary value: zero for Just Works, the six-digit number for Passkey Entry. Someone who records the pairing exchange can search that small space and recover the key. So legacy pairing doesn't resist even a *passive* listener unless out-of-band data is used.
- [[LE Secure Connections]] (from Bluetooth 4.2) starts with an elliptic-curve Diffie-Hellman exchange on the P-256 curve. A passive listener learns nothing useful, whichever association model is used. Numeric Comparison exists only here.

### Why Just Works does not stop an active attacker

Think back to the secure-channels lesson. A key exchange gives you a secret shared with *whoever sent the other public key*. In TLS, the certificate ties that key to an identity.

BLE pairing has no certificates. So what plays that role? The association model does, by passing a short check through a channel the attacker doesn't control: the user's eyes and fingers, or NFC.

Just Works has no such channel. The exchange completes, the link is encrypted, and neither device has any evidence about who is at the other end.`,
    {
      t: 'predict',
      q: 'A sensor with no display or buttons pairs with a phone using LE Secure Connections and Just Works. During that first pairing, an attacker in range runs two radios: one pretends to be the sensor towards the phone, the other pretends to be a phone towards the sensor. What is the result?',
      choices: [
        {
          t: 'Both pairings succeed and the attacker relays and reads everything',
          ok: true,
          why: 'Each victim completes a valid key exchange with the attacker. Nothing in Just Works compares what the phone saw with what the sensor saw, so neither of them can notice.',
        },
        {
          t: 'Pairing fails, because Secure Connections uses elliptic-curve Diffie–Hellman',
          why: 'Diffie-Hellman defeats someone who only listens. An active party performs one exchange with each side, and each of those exchanges is perfectly valid.',
        },
        {
          t: 'Pairing succeeds, but the attacker sees only ciphertext it cannot decrypt',
          why: 'The attacker is an endpoint of both encrypted links and holds both keys. The ciphertext is addressed to it.',
        },
        {
          t: "The phone detects it, because the attacker's Bluetooth address differs from the sensor's",
          why: "Device addresses are self-declared and can be copied. And the phone has never seen the real sensor's address through any trusted route, so it has nothing to compare against.",
        },
      ],
      reveal:
        'Here is what Just Works with Secure Connections does give you. It protects against someone who only listens, and it protects later sessions if the first pairing happened with nobody interfering. It gives no protection against someone who is actively present at pairing. For a device with no input or output, that gap has to be closed out of band or above the link.',
    },
    {
      t: 'figure',
      caption:
        'The predicted situation drawn out: an attacker present at the first pairing completes two separate, valid pairings, and only an association model with a check through the user can expose it. The layout is illustrative.',
      svg: `<svg viewBox="0 0 680 220" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Phone paired to attacker with key K1, attacker paired to sensor with key K2">
  <g stroke="currentColor" stroke-width="1.5">
    <rect x="20" y="50" width="150" height="64" rx="6" fill="var(--surface)"/>
    <rect x="265" y="50" width="150" height="64" rx="6" fill="var(--bad-soft)"/>
    <rect x="510" y="50" width="150" height="64" rx="6" fill="var(--surface)"/>
    <line x1="170" y1="86" x2="265" y2="86"/>
    <line x1="415" y1="86" x2="510" y2="86"/>
  </g>
  <g fill="currentColor" text-anchor="middle">
    <text x="340" y="24" font-weight="600">First pairing, with an attacker present</text>
    <text x="95" y="77" font-weight="600">Phone</text>
    <text x="95" y="101">thinks: sensor</text>
    <text x="340" y="77" font-weight="600">Attacker</text>
    <text x="340" y="101">two radios</text>
    <text x="585" y="77" font-weight="600">Sensor</text>
    <text x="585" y="101">thinks: phone</text>
    <text x="217" y="78">key K1</text>
    <text x="462" y="78">key K2</text>
    <text x="340" y="152">Just Works: nothing compares K1 with K2, so both pairings succeed.</text>
    <text x="340" y="180">Numeric Comparison: the two displays would show different digits,</text>
    <text x="340" y="204">and a user who compares them rejects the pairing.</text>
  </g>
</svg>`,
    },
    `How do you tell the stack which of these outcomes is acceptable? The Bluetooth Core Specification defines four levels for an encrypted LE link (security mode 1):

1. no security;
2. encryption after unauthenticated pairing (Just Works);
3. encryption after authenticated pairing;
4. encryption after authenticated LE Secure Connections pairing with a full-strength key.

A device can refuse to operate below a chosen level. It can also run in a "Secure Connections only" mode that rejects legacy pairing.

For the exact rules that map capabilities to models, and for key sizes, read the Security Manager part of the Core Specification (Volume 3, Part H) for the version your stack implements.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'A fixed passkey printed in the manual',
      md: `Passkey Entry is designed around a passkey generated at random for each pairing. A constant such as \`000000\` or \`123456\`, or one fixed per product, is known to everyone who has read the manual.

A per-device constant on the label is better, and it's still weaker than it looks, because the protocol doesn't assume the same value will be offered to repeated pairing attempts.

If the device has a display, generate a new passkey each time. If it doesn't, use the label secret in an application-layer exchange built for a static secret (see below), and say so in the threat model.`,
    },
    `### Permissions on GATT characteristics

Pairing does nothing unless something *requires* it. That requirement lives on each characteristic.

Each characteristic carries permissions, and the peripheral's stack enforces them. The first permission is whether the characteristic is readable or writable at all. Separately, a permission can say that the operation requires an **encrypted** link, an **authenticated** pairing (one of the three models that resist an attacker in the middle), or **authorisation** by the application.

What happens when a central attempts an operation without the required security? The stack refuses with an "insufficient encryption" or "insufficient authentication" error, and that normally prompts the central to pair.

Permissions are set per characteristic, and the default is open. That's what went wrong on the irrigation controller. Its valve command was writable by any device in range. The app's login screen gave no protection, because a party who connects directly over BLE doesn't use the app.

Here's the valve service with its permissions set.`,
    code(NIMBLE_GATT, 'idf-checked', {
      caption:
        'A NimBLE service table and security configuration for the valve service, on a variant of the controller that has a small display. The names were checked against the NimBLE headers shipped with ESP-IDF v6.1; the fragment was not compiled as a whole or run on a board. The UUID definitions and the access callback are left out.',
      explain: [
        {
          lines: '9',
          md: '`READ_ENC` makes the stack reject a read on an unencrypted link. Any bonded peer satisfies it, including one that paired with Just Works.',
        },
        {
          lines: '14-16',
          md: '`WRITE_AUTHEN` requires the link key to come from an authenticated pairing, so a peer that paired with Just Works is refused. `min_key_size = 16` refuses a link whose key was negotiated shorter than 16 bytes.',
        },
        {
          lines: '26',
          md: 'Declaring a display lets the stack select Passkey Entry with a central that has a keyboard. Declare only what the hardware really has, because the capabilities decide the model.',
        },
        {
          lines: '28-30',
          md: 'These three lines request protection against an attacker in the middle, turn on LE Secure Connections, and reject peers that offer only legacy pairing.',
        },
      ],
    }),
    {
      t: 'check',
      questions: [
        {
          q: "With the valve service table above, a stranger's phone pairs using Just Works and connects. What can it do?",
          kind: 'code',
          choices: [
            {
              t: 'Read the valve state, but not write commands',
              ok: true,
              why: 'The state needs only an encrypted link, which any Just Works pairing gives. The command also needs an authenticated pairing, so the stack refuses the write with an insufficient-authentication error.',
            },
            {
              t: 'Read and write both, since the link is encrypted',
              why: 'Encryption satisfies the read permission. The write permission asks for more than encryption: the pairing itself must have been authenticated.',
            },
            {
              t: 'Nothing, since Secure Connections only is set',
              why: 'Secure Connections only rejects legacy pairing. Just Works under Secure Connections is still possible, and it gives an encrypted but unauthenticated link.',
            },
            {
              t: 'Write commands, since min_key_size is met',
              why: 'Key size is one condition of the write permission. Meeting it does not turn an unauthenticated pairing into an authenticated one.',
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Which pairing model for which device?',
      md: `The device's hardware decides the model, so decide the hardware with this in mind.

- **A display, or a display and a button:** Numeric Comparison or Passkey Entry with LE Secure Connections. Require authenticated pairing on every characteristic that controls something or reveals something private.
- **An NFC tag or a QR code and nothing else:** carry pairing data or an application-layer secret out of band.
- **No input, no output, no out-of-band path:** only Just Works is available. Use it for what it gives (encryption against listeners), and add application-layer authentication for anything that matters. Adding a single button that must be pressed to allow pairing doesn't authenticate the peer, but it narrows the opportunity from "any time" to "the seconds after the owner pressed it".

Don't declare capabilities the device doesn't have in order to make a stack choose a stronger-sounding model. That produces a pairing that can't complete, or a fixed passkey.`,
    },
    {
      t: 'worked',
      title: 'Tightening the valve command on controllers already installed',
      problem: `Installed controllers of the variant with a small display run firmware in which the valve command is \`BLE_GATT_CHR_F_WRITE | BLE_GATT_CHR_F_WRITE_ENC\`. Owners' phones bonded with Just Works, because the old firmware didn't ask for protection against an attacker in the middle. The new firmware uses the service table and security configuration above.

Work out who loses control when the new firmware installs, and stage the change so that no owner is locked out of their own valve.`,
      steps: [
        {
          ask: 'Which existing bonds still satisfy the new write permission on the valve command?',
          md: 'None. Every existing bond came from Just Works, so none is authenticated, and `WRITE_AUTHEN` refuses all of them. Reading the valve state still works, because `READ_ENC` accepts any encrypted link.',
        },
        {
          ask: 'What has to reach the owners before the firmware changes?',
          md: 'An app version that handles the insufficient-authentication error by starting pairing again, and tells the owner what to do: read six digits from the controller\'s display and type them. Ship it first and check how many owners run it. An old app that ignores the error would show a command that silently does nothing.',
        },
        {
          ask: 'What does re-pairing ask of the owner, and why is that acceptable?',
          md: 'Standing at the controller to read the passkey. That is the point of the change: only someone who can see the display can create an authenticated bond. It also means the change can\'t complete remotely, so tell owners before it happens.',
        },
        {
          ask: 'How do you stage it, and what is the way back?',
          md: 'Start with your own test units, then a small group of owners, and check that re-pairing works with each phone platform the app supports before you widen. Keep the previous image so a unit can be returned to it through the update path. Check, too, that the valve\'s safe behaviour (closing after its time limit) never depends on a BLE command, so a unit that nobody can command for a day is still safe.',
        },
      ],
      takeaway:
        'Tightening a permission cuts off every peer that met only the old one. Find those peers first, ship the client that can meet the new requirement, give owners a way to re-pair, and stage the change with the old image as the way back.',
    },
    `### Address privacy

There's one more BLE topic, and it's about being followed. A device that advertises with a fixed address can be recognised every time it's heard. That matters for anything a person carries.

BLE's privacy feature lets a device use a **resolvable private address** that changes periodically. The address is generated from an Identity Resolving Key that the device shares with peers during bonding. So bonded peers can still recognise the device, and others can't link one address to the next.

Enabling it is a stack configuration. Check, too, that the advertising payload doesn't undo it: a device name containing a serial number identifies the device whatever the address does.

## Authentication above the link

Link security is necessary. In several common cases it isn't sufficient:

- the device can only do Just Works;
- several people or apps share one phone, and on common phone platforms a bond belongs to the phone as a whole, so any app with Bluetooth permission may be able to use the encrypted link;
- different users need different rights, which a link key can't express;
- commands arrive through a gateway or the cloud, and the link ends at the gateway.

In those cases, authenticate at the application layer with the tools from Embedded Security. Here's the recipe:

1. Give each device its own secret at manufacture, delivered to the owner out of band (label or QR code).
2. Use it in a challenge-response or an authenticated key exchange, carried in ordinary characteristic reads and writes.
3. Protect each command with a MAC and a counter.

The model below is the one from the Replay lesson. Read it as a phone sending a valve command over BLE to a controller that could only pair with Just Works.`,
    widget(
      'replay-attack',
      { defence: 'nonce' },
      'With challenge-response, a recorded command is useless against the next challenge. That holds whether or not the link below was encrypted or the pairing authenticated.',
    ),
    {
      t: 'check',
      questions: [
        {
          q: "An owner's phone has an authenticated bond with the controller. A second app on the same phone, with Bluetooth permission, sends a valve command. Which design lets the controller refuse it?",
          kind: 'security',
          choices: [
            {
              t: "A per-user secret held by the owner's app",
              ok: true,
              why: "On common phone platforms the bond belongs to the phone as a whole, so the link can't tell one app from another. A MAC over each command, with a secret only the owner's app holds, can.",
            },
            {
              t: 'Requiring an authenticated pairing',
              why: 'The pairing is already authenticated, and it authenticates the phone. Every app the phone lets use Bluetooth sits behind that same bond.',
            },
            {
              t: 'A longer minimum key size',
              why: 'Key size affects how hard the link key is to break. Both apps use the same link and the same key.',
            },
            {
              t: "Filtering on the phone's Bluetooth address",
              why: 'Both apps send from the same phone, and so from the same address. An address proves nothing on its own anyway.',
            },
          ],
        },
      ],
    },
    `Does that make link encryption pointless? No. With application-layer authentication in place, link encryption still earns its keep: it hides traffic from passive listeners and makes tracking and traffic analysis harder. Use both.

## Verifying the defences

Each defence in this lesson has a test you can run. Do them on your own device, with a second phone or development board playing the "stranger":

- **Unpaired access:** connect without pairing and try to read and write each characteristic. Every sensitive one must return an insufficient-security error.
- **Weak pairing:** pair with a central that declares no input or output, and repeat. Characteristics that require authenticated pairing must still refuse.
- **Provisioning window:** confirm that provisioning can't start without the physical action, that it closes on timeout, and that a wrong proof of possession is refused and counted.
- **Wi-Fi floor:** offer the device an open network with the right name and confirm it doesn't join.
- **Loss of link:** remove the access point or move the phone away, and check the device reaches its safe state.

## A harder case: a door lock with no display

Here's a design to work through yourself. A BLE door lock has no display and no keypad. It has a button on the inside face and a QR code inside the battery cover. Three household members and occasional guests need access from their own phones, and the owner must be able to revoke a guest without touching the lock.

Design the security in five parts:

- (a) Which pairing model the lock will end up with, and what it does and doesn't protect.
- (b) How the first owner proves physical possession, using what the hardware offers.
- (c) An application-layer scheme giving each user their own credential, so that one can be revoked. State where the list of valid users is stored.
- (d) How an "unlock" command is protected against replay, and against a relay that is active only during set-up.
- (e) What the lock does when its bond storage or user list is full, and why "erase the oldest" is a security decision.

Finish by stating what you couldn't solve with this hardware, and what one added component would change.`,
    {
      t: 'refs',
      items: [
        {
          title: 'Bluetooth SIG: Bluetooth Core Specification',
          url: 'https://www.bluetooth.com/specifications/specs/',
          note: 'Volume 3, Part H (Security Manager) for pairing; Part C (Generic Access Profile) for security modes and privacy.',
        },
        {
          title: 'Wi-Fi Alliance: Security (WPA3, Protected Management Frames, Wi-Fi Easy Connect)',
          url: 'https://www.wi-fi.org/discover-wi-fi/security',
        },
        {
          title: 'NIST SP 800-121 Rev. 2: Guide to Bluetooth Security',
          url: 'https://csrc.nist.gov/pubs/sp/800/121/r2/upd1/final',
        },
        {
          title: 'NIST SP 800-153: Guidelines for Securing Wireless Local Area Networks (WLANs)',
          url: 'https://csrc.nist.gov/pubs/sp/800/153/final',
        },
        {
          title: 'ESP-IDF Programming Guide (Wi-Fi security, provisioning, NimBLE host)',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/',
          note: 'See the Wi-Fi security guide and the provisioning API reference for the security schemes.',
        },
        {
          title: 'Apache NimBLE documentation',
          url: 'https://mynewt.apache.org/latest/network/',
          note: 'GATT server definitions and Security Manager configuration.',
        },
        {
          title: 'CWE-306: Missing Authentication for Critical Function',
          url: 'https://cwe.mitre.org/data/definitions/306.html',
        },
        {
          title: 'CWE-300: Channel Accessible by Non-Endpoint',
          url: 'https://cwe.mitre.org/data/definitions/300.html',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A product page says "Bluetooth range: 10 m, so an attacker must be inside the house". Why is that reasoning unsound?',
      kind: 'concept',
      choices: [
        {
          t: "The attacker's antenna and receiver set the usable distance",
          ok: true,
          why: "The quoted range describes the product's own radio talking to a phone. A directional antenna and a better receiver extend both the listening distance and the transmitting distance.",
        },
        {
          t: 'BLE signals are relayed by every phone nearby, so range is effectively unlimited',
          why: "Bystanders' phones don't forward ordinary BLE connections. The issue is what the attacker's own equipment can do.",
        },
        {
          t: 'Radio range is fixed by regulation at 100 m for every device, whatever the product page says',
          why: "Regulation limits transmit power. It doesn't limit how sensitive a receiver may be or how much gain its antenna has.",
        },
        {
          t: 'Walls reflect 2.4 GHz signals outwards, so the signal is always stronger outside',
          why: 'Walls mostly attenuate the signal. It is weaker outside, and a better receiver makes up for that.',
        },
      ],
    },
    {
      q: 'What does WPA3-Personal change about an attacker who records a station joining the network?',
      kind: 'security',
      choices: [
        {
          t: 'The recording no longer allows passphrase guesses to be tested offline',
          ok: true,
          why: 'With SAE, each guess requires a live exchange, and a live exchange can be limited and observed. A recording of a WPA2 handshake could be attacked at leisure.',
        },
        {
          t: "The recording is encrypted with the access point's certificate, which the attacker lacks",
          why: 'Personal modes use no certificates. The difference lies in the kind of key exchange that is performed with the passphrase.',
        },
        {
          t: 'Nothing; the improvement in WPA3 is only a longer minimum passphrase length',
          why: 'The handshake itself was replaced. A weak passphrase is still weak, but now it has to be guessed online.',
        },
        {
          t: 'The recording becomes impossible, because WPA3 hides the handshake frames from other radios',
          why: 'The frames are still radio transmissions that anyone can receive. What changed is what can be computed from them.',
        },
      ],
    },
    {
      q: 'A headless device is provisioned through an open access point and an HTTP form. Which change addresses the root cause?',
      kind: 'arch',
      choices: [
        {
          t: 'Authenticate a key exchange with a per-device secret from the label, then send credentials encrypted',
          ok: true,
          why: 'The label secret demonstrates physical possession and binds the phone to this particular device. The credentials are also never on the air in the clear.',
        },
        {
          t: "Hide the provisioning network's name so that it does not appear in scans",
          why: 'A hidden name is still transmitted whenever a client connects. The frames that carry the passphrase also remain unencrypted.',
        },
        {
          t: 'Accept the form only from the first MAC address that connects to the access point',
          why: 'The first to connect may be the attacker, and addresses can be copied. The passphrase is also still sent in the clear.',
        },
        {
          t: "Reduce the access point's transmit power so that only a nearby phone can connect",
          why: "Lower power shortens the distance for ordinary equipment only. And the owner's phone still transmits the passphrase at full power.",
        },
      ],
    },
    {
      q: 'What is the difference between pairing and bonding in BLE?',
      kind: 'concept',
      choices: [
        {
          t: 'Pairing agrees keys for the link; bonding stores them for later connections',
          ok: true,
          why: 'A device can pair without bonding, and then it has to pair again next time. Stored bond keys are long-term secrets.',
        },
        {
          t: 'Pairing is for phones; bonding is the name of the same procedure between two peripherals',
          why: 'Both terms apply to any central and peripheral. They name two different steps, and the type of device has nothing to do with it.',
        },
        {
          t: 'Pairing encrypts the link; bonding additionally authenticates the user of the phone',
          why: 'Neither step identifies a person. Whether the peer device is authenticated depends on the association model used in pairing.',
        },
        {
          t: 'Bonding happens first and selects the association model that pairing will then use',
          why: 'The model is selected during pairing, from the capabilities the two sides exchange. Keys can only be stored after they exist.',
        },
      ],
    },
    {
      q: 'A characteristic that opens a valve is declared with these flags. Who can open the valve?',
      code: C`
.flags = BLE_GATT_CHR_F_WRITE | BLE_GATT_CHR_F_WRITE_ENC,`,
      kind: 'code',
      choices: [
        {
          t: 'Any device in range that pairs, including with Just Works',
          ok: true,
          why: 'The flag requires an encrypted link and nothing more. A stranger can connect, pair without authentication, and then write.',
        },
        {
          t: 'Only devices that completed Passkey Entry or Numeric Comparison',
          why: 'That restriction needs the flag that demands an authenticated pairing. An unauthenticated pairing is enough to satisfy encryption alone.',
        },
        {
          t: 'Only the phone that was bonded first, because the bond is exclusive',
          why: 'A peripheral can hold several bonds. Nothing here limits which peers may create a new one.',
        },
        {
          t: 'Nobody until the application authorises each write in its callback',
          why: "Per-operation authorisation is a separate flag, and it isn't set here. So the stack doesn't consult the application.",
        },
      ],
    },
    {
      q: 'A wearable enables resolvable private addresses but advertises the device name `Band-SN004512`. What has been achieved?',
      kind: 'security',
      choices: [
        {
          t: 'Little: the constant name lets an observer track it despite the changing address',
          ok: true,
          why: 'Privacy depends on everything in the advertisement. Any field that is stable and unique serves an observer as well as a fixed address did.',
        },
        {
          t: 'Full privacy, because observers can only identify a device by its address',
          why: 'Observers receive the whole advertising payload, and the address is one field among several in it.',
        },
        {
          t: 'Nothing, because private addresses also prevent bonded phones from reconnecting',
          why: 'Bonded peers hold the key that resolves the address, so they can still reconnect.',
        },
        {
          t: 'Protection against an attacker in the middle during pairing',
          why: 'Address privacy is about tracking. Protection during pairing comes from the association model.',
        },
      ],
    },
    {
      q: 'A sensor can only pair with Just Works. Its configuration characteristic must be writable only by the owner. Which design is sound?',
      kind: 'arch',
      choices: [
        {
          t: 'Require a challenge–response with a per-device secret before accepting writes',
          ok: true,
          why: 'The secret reaches the owner out of band. Holding it is what distinguishes the owner from any other device that can pair.',
        },
        {
          t: "Require link encryption, since the link key is known only to the owner's phone",
          why: "Any device can pair and obtain a link key of its own. Encryption shows that the peer paired; it doesn't show that the peer is the owner.",
        },
        {
          t: 'Accept writes only from the Bluetooth address that paired first',
          why: 'An address is a value the peer chooses to present. Another radio can observe it and copy it.',
        },
        {
          t: 'Declare a display capability so that the stack selects Passkey Entry',
          why: 'With no display, the passkey would have to be a constant. That removes the protection the model is meant to give.',
        },
      ],
    },
  ],
} satisfies Lesson;
