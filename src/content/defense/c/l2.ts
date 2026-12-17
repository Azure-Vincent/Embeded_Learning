import { C, code, SCOPE } from './util.ts';
import { CERT_TIME } from './code.ts';
import type { Lesson } from '../../../core/types.ts';

const MBEDTLS_CFG = C`
/* The bring-up shortcut that shipped: the handshake completes with any peer. */
mbedtls_ssl_conf_authmode(&conf, MBEDTLS_SSL_VERIFY_NONE);

/* What a client needs instead. Every return value is checked in real code. */
mbedtls_ssl_conf_authmode(&conf, MBEDTLS_SSL_VERIFY_REQUIRED);
mbedtls_ssl_conf_ca_chain(&conf, &trust_anchors, NULL);

ret = mbedtls_ssl_conf_own_cert(&conf, &device_cert, &device_key);
if (ret != 0) { goto fail; }

ret = mbedtls_ssl_set_hostname(&ssl, "telemetry.example.com");
if (ret != 0) { goto fail; }

ret = mbedtls_ssl_handshake(&ssl);
if (ret != 0) { goto fail; }                 /* never "log and continue" */
`;

export default {
  id: 'def-c-secure-channels',
  title: 'Secure channels for constrained devices',
  minutes: 55,
  summary:
    "We look at what TLS and DTLS guarantee, how a device checks who it's talking to, and the handful of configuration failures that turn an encrypted link into an open one.",
  skills: ['def-c-channel-requirements', 'def-c-tls-review', 'def-c-device-identity'],
  blocks: [
    `## Why encryption alone does not make a channel secure

A device and its server usually talk across a network that neither of them controls: a Wi-Fi access point, an internet path, a DNS resolver run by someone else. A **secure channel** is what lets them exchange data across that network safely.

TLS and DTLS are the standard protocols for it. Most connected embedded products use one of them for telemetry, configuration and firmware download.

The protocols are sound. The failures that reach the field come from how the device is configured. The most common one is that the device encrypts its traffic without checking who is at the other end.

Let's see how that happens. A fleet of 20 000 environmental sensors posts readings to a server over TLS and fetches configuration from it. The boards have no battery-backed clock and start with the year set to 1970. So during bring-up, the handshake fails with "certificate not yet valid".

Setting the TLS library's verification mode to "none" makes the handshake succeed, and a capture then shows encrypted records. It looks fixed.

Now suppose that setting ships. A party that controls a Wi-Fi access point, or a DNS answer, between a sensor and the server can read and change everything the sensor sends and receives, even though the traffic is encrypted. How can that be? The next section explains it.`,
    {
      t: 'callout',
      kind: 'sim',
      md:
        SCOPE +
        ` The library calls shown here are written against the libraries' documentation and were not run on a board.`,
    },
    `## What a secure channel must provide

A secure channel is a connection over an untrusted network that behaves, for the two endpoints, as if nobody else were on the wire. It's made of the pieces you met in the cryptographic building blocks lesson in Embedded Security.

It has several properties, and each one answers one thing a party on the path could otherwise do. Read the table row by row with that in mind.

| Property | Without it, a party on the path can | Typical mechanism |
|---|---|---|
| **Confidentiality** | read the data | encryption with a session key |
| **Integrity** | change data in transit unnoticed | an [[AEAD]] tag on every record |
| **Peer authentication** | *be* the other end | a signature made with a private key the peer can link to an expected identity, or proof of a shared key |
| **Freshness** | replay old records or a whole old session | per-record sequence numbers; fresh random values from both sides mixed into the session keys |
| **Forward secrecy** (optional) | record traffic now, obtain a long-term key later, and decrypt the recording | ephemeral key agreement, with the ephemeral secrets erased after use |

**Peer authentication** is the property the sensor fleet gave up when it disabled verification, and it's the one the others depend on. Here's why.

Encryption protects data between the device and *whoever completed the handshake*. If the device doesn't check who that is, the party on the path completes one handshake with the device and a second one with the real server. It then reads and rewrites everything in between, while both captures show encrypted records.

So "the traffic is encrypted" doesn't answer the question of what a party on the path can do.

[[Forward secrecy]] deserves a sentence of its own for embedded devices. The physical tampering lesson showed that a device's long-term key may eventually be extracted. With forward secrecy, extracting it doesn't open previously recorded sessions.

## How TLS and DTLS work, at concept level

TLS (Transport Layer Security) provides this channel over a reliable byte stream such as TCP. It has two parts. Keep them apart in your head, because that makes every later failure easier to place.

**The first part is the handshake, which authenticates the peer and agrees keys.** In TLS 1.3 (RFC 8446) it goes like this:

1. The client sends a random value, the algorithms it supports and an ephemeral ECDH public share.
2. The server replies with its own random value and share. Both sides can now derive the same secret, which nobody watching can compute. From here on the handshake is encrypted.
3. The server sends its certificate chain and a **signature over the transcript** of everything exchanged so far, made with the private key that belongs to the certificate. This is the proof of identity: only the holder of that key can sign *this* handshake, with these fresh random values.
4. If the server asked for it, the client sends its own certificate and transcript signature. This is mutual authentication.
5. Both sides send a "Finished" MAC over the whole transcript. Suppose someone altered a handshake message, for example to remove strong algorithms from the client's list. Then the two transcripts differ and the handshake fails. That's the defence against the downgrade attack from the Replay lesson.

**The second part is the record layer, which protects the data.** After the handshake, application data is cut into records. Each record is encrypted and authenticated with an AEAD cipher, under keys derived from the handshake, with a nonce built from a per-direction sequence number. A dropped, repeated, reordered or modified record fails authentication, and the connection is closed.

The diagram shows the same sequence as messages between the two ends.`,
    {
      t: 'ascii',
      text: String.raw`  Device (client)                                          Server
     |-- ClientHello: random, algorithms, key share ----------->|
     |<-- ServerHello: random, key share ------------------------|
     |        both derive handshake keys; the rest is encrypted  |
     |<-- Certificate chain -------------------------------------|
     |<-- CertificateVerify: signature over the transcript ------|
     |<-- Finished: MAC over the transcript ---------------------|
     |   device checks: chain -> trust anchor, validity period,  |
     |   name, then the signature and the MAC                    |
     |-- (Certificate, CertificateVerify if requested) --------->|
     |-- Finished ---------------------------------------------->|
     |<======= application data in AEAD-protected records ======>|`,
      caption:
        'The TLS 1.3 handshake with certificate authentication, simplified. For the message details and the optional extensions, see RFC 8446.',
    },
    `What about devices that use UDP? [[DTLS]] (Datagram TLS, RFC 9147 for version 1.3 and RFC 6347 for 1.2) gives the same guarantees over UDP, which constrained devices often use with CoAP.

Datagrams can be lost, duplicated and reordered. TLS could leave those problems to TCP, so DTLS has to handle them itself:

- records carry an explicit sequence number, and the receiver keeps a sliding **replay window**, so that a late record is accepted once and a duplicate is dropped, without tearing down the connection;
- handshake messages have their own retransmission timers;
- the server can demand that the client echo a **cookie** before it commits memory or CPU, so that a forged source address can't make it do expensive work or send a large reply to a victim.

The security reasoning in the rest of this lesson applies to both protocols.

## Certificates and the chain to a trust anchor

Step 3 of the handshake had the server send a certificate chain. Let's look at what that is and what the device has to do with it.

A **certificate** (X.509, profiled for the Internet in RFC 5280) is a signed statement: "this public key belongs to this name, from this date to that date", signed by an issuer. The issuer's own key is certified by another certificate, and so on up to a **root** that isn't verified by anything else.

Since nothing vouches for the root, the verifier has to hold it already. On a device, that stored copy is the [[Trust anchor]] for the channel, exactly as the key digest in ROM or eFuse is the trust anchor for secure boot.

To accept a server, the device checks four things. If it misses any one of them, the channel is open again.

1. **Chain.** Each certificate's signature verifies under the public key of the one above it, ending at an anchor in the device's store. Intermediates must be marked as allowed to issue certificates. Libraries check this, provided you don't bypass them.
2. **Validity period.** The current time lies between \`notBefore\` and \`notAfter\`.
3. **Name.** The name the device *intended* to reach appears in the certificate (RFC 9525 describes the matching rules). The chain only shows that *some* name was certified by the anchor.
4. **Possession.** The transcript signature verifies under the certificate's public key. A certificate is public, so only this step shows that the peer holds the private key.

### Which anchors to store

A device that talks to one service operated by its maker doesn't need the hundred-odd public roots a browser carries. You can store only the private CA (or the one public root) that issues the service's certificates.

That's smaller. It also removes every other CA from the set of parties that could issue a certificate the device accepts.

The cost is operational, and it has two parts. You must be able to replace the anchor before it expires, or if it's compromised, through the signed update path. And the store itself must be integrity-protected (covered by secure boot, or in protected storage), because whoever can rewrite the anchor store chooses whom the device trusts.`,
    {
      t: 'check',
      questions: [
        {
          q: "A device's anchor store holds only the vendor's private CA. Someone obtains a certificate from a public CA for the vendor's exact server name and presents it. What happens?",
          kind: 'security',
          choices: [
            {
              t: 'The chain check fails at the device',
              ok: true,
              why: "The certificate verifies up to a public root, and that root isn't in this device's store. A correct name doesn't rescue a chain that ends at an anchor the device never trusted.",
            },
            {
              t: 'It is accepted, because the name matches',
              why: 'The name check is one of four. A matching name only means something once the chain has been shown to end at a stored anchor.',
            },
            {
              t: 'It is accepted, because public CAs are trusted',
              why: 'Public CAs are trusted by devices that carry their roots. Storing one private anchor removes them from the set of issuers this device accepts.',
            },
            {
              t: 'It fails only once the certificate expires',
              why: "Expiry is a separate check. A fresh certificate from an issuer the device doesn't trust is refused before dates matter.",
            },
          ],
        },
        {
          q: 'Over DTLS, a record arrives with a sequence number the receiver has already accepted. What does the receiver do?',
          kind: 'concept',
          choices: [
            {
              t: 'Drops it and keeps the connection',
              ok: true,
              why: 'The replay window remembers which sequence numbers were seen. Ordinary networks duplicate datagrams without any attack, so a duplicate is discarded and the session carries on.',
            },
            {
              t: 'Closes the connection, as TLS does',
              why: 'Over UDP, duplicates happen with nobody attacking. Tearing down the session for each one would make the link unusable, which is why DTLS handles them differently.',
            },
            {
              t: 'Accepts it, since its tag is valid',
              why: 'The tag is valid because the record is a genuine copy. Freshness comes from the sequence number, and that is what the receiver checks here.',
            },
            {
              t: 'Asks the sender for a fresh cookie',
              why: 'The cookie belongs to the handshake, where it stops a forged source address from making the server do work. It plays no part in record replay.',
            },
          ],
        },
      ],
    },
    {
      t: 'exercise',
      prompt: `A device stores one root certificate. A server presents a chain of two certificates: its own (the leaf) and one intermediate issued by that root. Counting only public-key signature verifications the device performs during a TLS 1.3 handshake with server authentication, **how many are there?**`,
      hints: [
        'Walk up the chain. Which signature shows the leaf was issued by the intermediate, and which one shows the intermediate was issued by the root?',
        "The root is trusted because it's in the store, so its self-signature doesn't need checking.",
        "A chain of valid certificates is public information, so anyone could present it. One more signature proves the peer holds the leaf's private key.",
      ],
      answer: { type: 'number', value: 3, tol: 0 },
      solution: `**Three.** Let's count them in order.

1. The intermediate's signature on the leaf, verified with the intermediate's public key.
2. The root's signature on the intermediate, verified with the stored root key.
3. The server's CertificateVerify signature over the handshake transcript, verified with the leaf's public key.

This count is a design input. On a microcontroller without a public-key accelerator, each verification takes noticeable time. That's one reason to keep chains short and to prefer elliptic-curve keys. Measure it on your target.`,
    },
    {
      t: 'worked',
      title: 'Replacing the trust anchor without cutting off the fleet',
      problem: `The 20 000 sensors from the start of this lesson, now fixed, hold one private root, R1, in their anchor store. R1 has to be replaced by a new root, R2, well before it expires. The sensors receive firmware, anchor store included, through the signed update path, and they download that update over the same TLS channel.

Assume a firmware campaign reaches 99.5 % of the fleet, and that the rest are units that are switched off or out of coverage. Plan the order of the changes.`,
      steps: [
        {
          ask: 'What happens if the server switches to a certificate issued under R2 first?',
          md: 'Every sensor still holds only R1, so the chain check fails on all 20 000 and none of them can connect. The update that would add R2 travels over that same channel, so the fleet has lost the path that would fix it.',
        },
        {
          ask: 'What must the devices hold before the server changes anything?',
          md: 'Both anchors. Ship an update whose store holds R1 and R2. The server keeps presenting its R1 chain, so nothing changes yet for units that haven\'t updated, and the updated units accept either chain.',
        },
        {
          ask: 'How many sensors still hold only R1 when the campaign stops?',
          md: '20 000 × 0.5 % = 20 000 × 0.005 = 100 sensors. Switching the server cuts each of them off when it next comes online. Decide for them in advance: wait longer, or plan a service visit with a local update, and write the decision down.',
        },
        {
          ask: 'How do you switch the server so that you can go back?',
          md: 'Move one server endpoint to the R2 chain first, keep the R1 certificate and key installed so you can switch back, and watch for connection failures from units that report the dual-anchor firmware. There should be none. Widen only then.',
        },
        {
          md: 'Remove R1 from the store last, in a later update, once the server has served R2 long enough that you won\'t switch back. Removing it is what ends R1\'s ability to vouch for anyone, and it is also what removes your way back, so it comes at the end.',
        },
      ],
      takeaway:
        "Add the new anchor, then change the server, then remove the old anchor, and count units at each step. A device's channel is usually also its update path, so any change that breaks the channel must be preceded by an update that prepares for it.",
    },
    `## Mutual authentication with a per-device identity

Server authentication tells the device it reached the right server. That's half the job. The server also needs to know *which device* connected. Otherwise anyone with the protocol documentation can post readings and fetch configuration as any sensor.

The strongest common form is a **client certificate**. Each device has its own private key, generated on the device or inside a secure element, so that it never exists anywhere else. During provisioning, the manufacturer's CA issues a certificate for the matching public key (the key management lesson).

The server verifies the chain and the transcript signature, then maps the certificate's subject to a device record. Look at what that buys you: one extracted key is worth one device, and that one certificate can be revoked on the server without touching the rest of the fleet.

A weaker form sends a per-device token inside a server-authenticated TLS session. It's acceptable when the token is unique per device and stored as carefully as a key. It fails completely if server verification is also broken, because the token is then handed to the wrong party.

## The failures that actually ship

You now know what a correct channel checks. Here are the five ways products get it wrong. They are configuration and system-design errors, and none of them requires a flaw in TLS.

| Failure | What the adversary on the path can do | How you detect it in review or test |
|---|---|---|
| **Certificate verification disabled** | Complete the handshake with its own key and relay to the real server | Search the code and configuration for "verify none"/"insecure"/"skip" options; test against a server with a self-signed certificate and expect failure |
| **No name check** | Present *any* valid certificate from an accepted CA. With a public trust store, that includes a certificate for a domain the adversary legitimately owns | Test against a valid certificate for a different name and expect failure |
| **No trusted time** | Present an expired certificate whose private key has since leaked; or the team disables checks because 1970 breaks them | Ask where the device gets time before its first connection and who authenticates it |
| **One key or certificate for the whole fleet** | Extract it from one unit (the firmware extraction lesson in the debugging section) and impersonate every device | Compare the credential material in two units' images |
| **Weak entropy at first boot** | Predict "random" values: ephemeral keys, nonces, or a device key generated at first power-up that turns out equal across units | Ask what seeds the random generator before the first key is generated, and when the hardware source is valid |

### Verification disabled, and no name check

We'll start with the first two rows, because they sit next to each other in the code. With Mbed TLS, the library used by ESP-IDF and many other embedded SDKs, the difference between an open channel and a checked one is a few lines:`,
    code(MBEDTLS_CFG, 'reviewed', {
      caption:
        'A fragment of Mbed TLS client configuration, written against the Mbed TLS API documentation. It was not compiled as a whole here. Context set-up, entropy seeding and error handling are left out.',
      explain: [
        {
          lines: '2',
          md: "With `MBEDTLS_SSL_VERIFY_NONE` the library doesn't validate the peer certificate. Key agreement and encryption still happen, with whoever answered.",
        },
        {
          lines: '5-6',
          md: 'Here verification is mandatory, and it is anchored in a store the firmware supplies. `trust_anchors` is a parsed certificate list held in flash that secure boot covers.',
        },
        {
          lines: '8-9',
          md: "This is the device's own certificate and private key, which are sent if the server requests client authentication. If the key lives in a secure element, the library gets a handle that asks the element to sign, and never sees the key bytes.",
        },
        {
          lines: '11-12',
          md: 'This call tells the library which name the certificate must contain. Historically, leaving it out left the name unchecked without any error. Check the behaviour of the version you ship.',
        },
        {
          lines: '14-15',
          md: 'A failed handshake ends the connection attempt. Code that logs the error and goes on to send data has brought the first failure back.',
        },
      ],
    }),
    `ESP-IDF's \`esp_tls\` layer wraps the same checks. Its configuration structure has explicit options to skip the common-name check, and there's a Kconfig option that permits skipping server verification. Both are there for development. A release build should fail CI if either is set.`,
    {
      t: 'predict',
      q: "A device verifies the server's chain against a bundle of public root certificates and checks the validity period, but never tells the TLS library which hostname it expects. An adversary controls DNS on the local network and owns the domain `example.net`, for which a public CA has issued them a certificate. What happens when the device connects to `telemetry.vendor.example`?",
      choices: [
        {
          t: "The adversary's certificate is accepted",
          ok: true,
          why: 'Go through the checks that were made. The chain is genuine and ends at a root in the bundle, the dates are valid, and the adversary holds the private key. The one check that would notice the wrong name was never performed.',
        },
        {
          t: 'The handshake fails, because the certificate was issued for a different domain',
          why: 'That failure comes from the name comparison. If the library was never given a name, it has nothing to compare against.',
        },
        {
          t: 'The handshake fails, because public CAs do not issue certificates to attackers',
          why: 'A CA certifies control of a domain. The adversary really does control their own domain, so the certificate was issued legitimately.',
        },
        {
          t: "The connection succeeds, but the adversary cannot read the data without the vendor's private key",
          why: "The session keys are agreed with the party that completed the handshake. The vendor's key plays no part in this connection.",
        },
      ],
      reveal:
        'A chain answers the question "is this certificate genuine?". Only the name check answers "is it the certificate of the party I meant to reach?". What if you use a single private CA that issues only your server certificates? Then a missing name check is less immediately exploitable. It is still a defect, because any other certificate that CA ever issues becomes a valid server.',
    },
    `### No trusted time

The third failure starts with a hardware fact: a microcontroller without a battery-backed clock starts at zero. The device needs the time to check certificates, and in many designs it gets the time from the network it hasn't yet authenticated. That's circular, so what are the options? Here they are, from weakest to strongest:

- **Unauthenticated network time** (plain NTP or SNTP). Whoever is on the path chooses the device's clock, and can wind it back into the validity period of an old, compromised certificate.
- **A time floor.** The device knows that real time is not earlier than its firmware build time, and not earlier than the last trusted time it saved to flash. A certificate that expired before the floor is certainly expired. This catches the worst case with no network at all.
- **Authenticated time.** Take the time from a source that is itself authenticated: the server over the secure channel (accepting on the first connection only that the floor check passed), Network Time Security, or a battery-backed real-time clock set at manufacture.

The function below implements the floor. Notice that it has a fourth outcome: it doesn't pretend an unchecked certificate is valid.`,
    code(CERT_TIME, 'host-tested', {
      caption:
        'The validity-period decision for a device that may not know the time. It was compiled and run on the host with boundary tests.',
      explain: [
        {
          lines: '20-24',
          md: 'With a trusted clock, this is the ordinary check. The boundaries are inclusive: a certificate is valid at exactly `notAfter`.',
        },
        {
          lines: '25-28',
          md: 'Without a trusted clock, the device still knows a lower bound on real time. If even that lower bound is past `notAfter`, the certificate has expired whatever the true time is.',
        },
        {
          lines: '29',
          md: 'In every other case the result is "unchecked", and policy decides what happens. A reasonable policy is to proceed far enough to obtain authenticated time from this server, then evaluate again before sending anything else. Never map this value to `CERT_TIME_VALID`.',
        },
      ],
    }),
    {
      t: 'figure',
      caption:
        'How `cert_time_check` reasons without a trusted clock: real time is somewhere at or after the floor, so only a certificate that expired before the floor can be called expired. Proportions are illustrative.',
      svg: `<svg viewBox="0 0 680 232" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" role="img" aria-label="Time line with a floor marker; certificate A ends before the floor and is expired, certificate B extends past it and is unchecked">
  <defs>
    <marker id="dl2-time-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker>
  </defs>
  <rect x="420" y="128" width="240" height="30" fill="var(--ok-soft)"/>
  <g stroke="currentColor" stroke-width="1.5">
    <rect x="60" y="40" width="270" height="28" rx="4" fill="var(--bad-soft)"/>
    <rect x="150" y="80" width="490" height="28" rx="4" fill="var(--surface)"/>
    <line x1="30" y1="128" x2="664" y2="128" marker-end="url(#dl2-time-arrow)"/>
  </g>
  <line x1="420" y1="30" x2="420" y2="165" stroke="var(--warn)" stroke-width="2" stroke-dasharray="6 4"/>
  <g fill="currentColor">
    <text x="420" y="22" text-anchor="middle">floor</text>
    <text x="195" y="59" text-anchor="middle">A: not_after is before the floor</text>
    <text x="160" y="99">B: not_after is after the floor</text>
    <text x="30" y="122">time</text>
    <text x="540" y="148" text-anchor="middle">real time lies in here</text>
    <text x="30" y="194">A → CERT_TIME_EXPIRED: expired whatever the true time is</text>
    <text x="30" y="220">B → CERT_TIME_UNCHECKED: policy decides until time is authenticated</text>
  </g>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: '`cert_time_check` is called with `synced = false` and `floor` = 1 750 000 000. Certificate X has `not_after` = 1 740 000 000; certificate Y has `not_after` = 1 760 000 000. What are the two results?',
          kind: 'code',
          choices: [
            {
              t: 'X expired, Y unchecked',
              ok: true,
              why: "Without a trusted clock only the floor is used. X's not_after lies below the floor, so it has expired whatever the true time is. Y's could still be in the future, so the function can't decide and says so.",
            },
            {
              t: 'X expired, Y valid',
              why: "Only a synced clock can report a certificate as valid. With `synced = false` the function doesn't know that the current time is before Y's expiry.",
            },
            {
              t: 'Both unchecked',
              why: "For X the floor already lies after not_after. Real time can't be earlier than the floor, so the function has enough to decide.",
            },
            {
              t: 'Both expired, as the clock reads 1970',
              why: "The function doesn't use the unsynced clock value at all. It reasons only from the floor, which is a lower bound on real time.",
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: '"We will turn verification back on before release"',
      md: `Verification gets disabled during bring-up because something real is wrong: no clock, the wrong anchor in the image, a name mismatch with the staging server.

Turning the check off hides that problem until the day it's turned back on. That day is usually close to a deadline. The fleet then fails to connect, and the check is disabled again.

Fix the cause during bring-up instead: give staging a proper certificate from a test CA, put the test anchor in development builds only, and implement the time floor.

Then add a release-build test that connects to a server with an untrusted certificate, an expired certificate and a wrong-name certificate, and requires all three to fail.`,
    },
    {
      t: 'worked',
      title: 'Turning verification on in a fleet that shipped without it',
      problem: `Back to the 20 000 sensors that shipped with \`MBEDTLS_SSL_VERIFY_NONE\`. A new image sets \`VERIFY_REQUIRED\`, stores the vendor's anchor, sets the expected hostname and implements the time floor.

The sensors use A/B slots with a trial boot, as in the secure update lesson in Embedded Security: a new image runs on trial, and the device falls back to the previous slot unless the image confirms itself. Plan the rollout so that a mistake in the new configuration can't leave sensors that are unable to reach the server, and therefore unable to be fixed.`,
      steps: [
        {
          ask: 'What should the new image check before it confirms itself?',
          md: "That it can complete a verified handshake with the real server and fetch its configuration. An image whose verification fails (wrong anchor, wrong name, a clock problem the floor doesn't cover) then never confirms, and the device returns to the old slot. If the image confirmed on boot alone, a broken channel would be permanent, because updates arrive over that channel.",
        },
        {
          ask: 'What do you test before any field unit gets it?',
          md: 'The release negative tests from the callout above (untrusted, expired and wrong-name certificates must all fail), and a positive test from a development unit on your own network against the production server name. The positive test is the one that catches a wrong anchor or a misspelt hostname.',
        },
        {
          ask: 'How large are the stages?',
          md: 'For example 1 % first, then 10 % in total, then the rest: 200 sensors, then 1 800 more (2 000 in total), then the remaining 18 000. Check: 200 + 1 800 + 18 000 = 20 000. Between stages, compare the number of trial boots with the number of confirmations.',
        },
        {
          ask: 'Three of the first 200 do not confirm. What do you do?',
          md: '3 ÷ 200 = 1.5 %. Across the fleet that would be 0.015 × 20 000 = 300 sensors. Stop the rollout. The three have fallen back to the old image, which is insecure but reachable, so you can collect their logs and find the cause, fix it, and start again at the first stage.',
        },
        {
          ask: 'When do you remove the way back?',
          md: 'Only once the whole fleet has confirmed. Then raise the anti-rollback floor, so the old image, which accepts any server, can no longer be installed. That step is deliberately last, because it removes the way back.',
        },
      ],
      takeaway:
        'Make the self-test exercise the thing you changed, roll out in stages while counting confirmations, keep the old image as the way back, and remove it only when the fleet has shown that the new configuration works.',
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Negative tests belong on your own test network',
      md: `The tests that prove verification works need a server that presents the wrong certificate, which is what a party on the path would do. Build it with your own test CA, on your own network, against your own devices.

Keep the test anchor out of release images. A release image that trusts the test CA accepts every certificate that CA issues, and a leaked test key then works against the fleet.`,
    },
    `### One credential for the fleet, and weak entropy

The last two failures are about where keys and random numbers come from.

A key that is identical in every unit is a [[Hard-coded credential]]. The debugging section showed that extracting it from one device is a matter of reading flash on an unprotected unit, and that one extraction yields the identity of all of them. Per-device keys are a manufacturing cost. They're also the only arrangement in which a single compromised device can be revoked.

Now the random numbers. Every random value in the handshake comes from the device's random number generator. Suppose the generator is seeded from something predictable at first boot, such as a tick counter that has the same value on every unit a fixed time after reset. Then ephemeral keys can be guessed, and device keys generated at first power-up collide across the fleet.

So seed the DRBG from the chip's hardware entropy source, and read the vendor's documentation for the conditions under which that source is valid. On ESP32 parts, for instance, Espressif documents that the hardware generator produces true random numbers only while the radio is enabled or a specific entropy source has been turned on.

There's a check that is cheap to add: generate keys on a sample of units at end of line and confirm that no two public keys are equal.

## Pre-shared keys: authentication without certificates

Certificates cost code and time. Is there a lighter way to authenticate? TLS and DTLS can authenticate with a symmetric [[Pre-shared key (PSK)]] in place of certificates (RFC 4279 for TLS 1.2; built into TLS 1.3).

The client names an identity, and both sides prove they know the key for it. There's no chain to parse and no public-key signature, which removes most of the code and time cost.`,
    {
      t: 'check',
      questions: [
        {
          q: 'At end of line you generate keys on 500 units and find two with the same public key. Which explanation fits best?',
          kind: 'security',
          choices: [
            {
              t: 'The generator ran before its entropy was valid',
              ok: true,
              why: 'Equal keys mean the random input was equal. A generator seeded from something predictable at first boot, before the hardware source is valid, gives the same values on different units.',
            },
            {
              t: 'The two units were given the same serial number',
              why: "A serial number isn't an input to key generation from a random source. Equal keys point at equal random values.",
            },
            {
              t: 'Elliptic-curve keys collide in about 1 in 500 units',
              why: 'Properly generated keys come from a space far too large for two to collide in a batch of this size. A collision points at the random input.',
            },
            {
              t: 'The CA issued both units the same certificate',
              why: "The CA certifies a public key the device generated. It doesn't choose the key, so it can't make two equal.",
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Certificates or pre-shared keys?',
      md: `PSK is reasonable when **all** of these hold: every device has its own key; the key is full-strength random (128 bits or more from a real entropy source, never a passphrase); it's provisioned at manufacture and stored like any other device key; and the server side is one party that you operate.

Know what you accept in exchange:

- The server must store every device's key, so the server database is as sensitive as all the devices together. With certificates, the server stores only public information.
- A PSK shared by the fleet is the fleet-wide credential failure in its purest form.
- A human-chosen PSK can be guessed offline from one recorded handshake.
- A PSK mode *without* ephemeral key agreement has no forward secrecy: extract the key from the device later, and recorded sessions open. Both TLS 1.2 and 1.3 offer PSK combined with ECDHE, which restores forward secrecy at the cost of the key-agreement computation.

So which should you pick? Choose certificates when third parties must verify devices, when you need revocation without touching a secret database, or when the device already has the flash and time budget. Choose per-device PSK with ECDHE for the smallest devices talking to your own back end. RFC 7925 gives TLS and DTLS profiles for constrained devices that cover both.`,
    },
    `## What a secure channel costs on a small microcontroller

A secure channel competes for the same RAM, flash and energy as the product's function. Designs that ignore the cost end up with the shortcuts above.

Budget for four things and **measure each on your target**. The figures vary by an order of magnitude with library configuration, key type and whether the chip has cryptographic accelerators. For each cost, the table shows where it comes from and which levers you have.

| Cost | Where it comes from | Levers |
|---|---|---|
| **RAM during the handshake** | Parsing the peer's certificate chain, big-number arithmetic, the transcript hash | Short chains, elliptic-curve keys, PSK |
| **RAM for the connection** | Input and output record buffers sized for the largest record | Negotiate smaller records where both ends support it (the maximum fragment length and record size limit extensions), so buffers can shrink |
| **Flash** | The library, enabled algorithms, the trust-anchor store | Enable only the protocol versions and cipher suites the server uses; one anchor instead of a public bundle |
| **Handshake time and energy** | Public-key operations, and radio-on time while waiting | Hardware acceleration; session resumption so that a reconnect skips the certificate exchange; keeping a connection open versus reconnecting, compared for your duty cycle |

Take the last row and a battery device as an example. A device that wakes once an hour on a battery pays for the handshake every time, unless it resumes a session. A resumed session reuses keys derived from the earlier one. So decide how long tickets live and where they're stored with the same care as any key.

What if the budget truly can't hold TLS or DTLS? The alternative is an application-layer design built from an AEAD, a per-device key and a counter, as in the Replay lesson. That's a real engineering option. It also means you now own every property in the table at the top of this lesson, including the ones a standard protocol had already solved.

## Verifying the channel

A channel that connects proves very little, because the broken configurations connect too. The useful tests are the ones where connecting is the failure. On your own device and test network, check these:

- **Negative tests in CI**: untrusted issuer, expired certificate, not-yet-valid certificate, wrong name, and a server that offers only an old protocol version. Each must fail to connect.
- **Fleet uniqueness**: two units have different keys and certificates.
- **Capture**: a packet capture of a session shows no application data in the clear, and shows the protocol version and cipher suite you intended.
- **Server side**: a client without a certificate, or with a certificate from another CA, is refused.

## A harder case: an offline controller and a commissioning tool

Here's a design to work through yourself. A handheld commissioning tool connects to installed controllers over the building's Ethernet. The controllers have no internet access and no real-time clock, and they're installed for fifteen years. The proposed design is TLS with a server certificate on each controller, issued by the manufacturer's CA with a two-year validity, and the tool verifying it.

Work through the design in four parts:

- (a) Which side is the TLS server, and what name does the tool check, given that controllers are addressed by IP?
- (b) What happens in year three? Give three ways to handle certificate lifetime on a device that is offline for its whole life.
- (c) How does the *controller* authenticate the *tool*, and what limits the damage if one tool is stolen?
- (d) Which of the five shipping failures is this design most likely to fall into under schedule pressure, and what test would catch it?`,
    {
      t: 'refs',
      items: [
        {
          title: 'RFC 8446: The Transport Layer Security (TLS) Protocol Version 1.3',
          url: 'https://www.rfc-editor.org/rfc/rfc8446',
        },
        {
          title: 'RFC 9147: The Datagram Transport Layer Security (DTLS) Protocol Version 1.3',
          url: 'https://www.rfc-editor.org/rfc/rfc9147',
        },
        {
          title: 'RFC 5280: Internet X.509 Public Key Infrastructure Certificate and CRL Profile',
          url: 'https://www.rfc-editor.org/rfc/rfc5280',
        },
        {
          title: 'RFC 9525: Service Identity in TLS',
          url: 'https://www.rfc-editor.org/rfc/rfc9525',
          note: 'How a client matches the expected name against a certificate.',
        },
        {
          title: 'RFC 7925: TLS/DTLS Profiles for the Internet of Things',
          url: 'https://www.rfc-editor.org/rfc/rfc7925',
        },
        { title: 'RFC 4279: Pre-Shared Key Ciphersuites for TLS', url: 'https://www.rfc-editor.org/rfc/rfc4279' },
        {
          title: 'Mbed TLS documentation',
          url: 'https://mbed-tls.readthedocs.io/',
          note: 'API reference for the SSL configuration calls used above.',
        },
        {
          title: 'ESP-IDF: ESP-TLS',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/protocols/esp_tls.html',
          note: 'Server verification options and the certificate bundle.',
        },
        { title: 'CWE-295: Improper Certificate Validation', url: 'https://cwe.mitre.org/data/definitions/295.html' },
        {
          title: 'CWE-297: Improper Validation of Certificate with Host Mismatch',
          url: 'https://cwe.mitre.org/data/definitions/297.html',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A device completes a TLS handshake with certificate verification set to "none". A capture shows only encrypted records. Which property does the connection still lack?',
      kind: 'security',
      choices: [
        {
          t: 'Any assurance about who holds the other end of the session keys',
          ok: true,
          why: 'The encryption and integrity are real. But they bind the device to whoever answered, and that may be a relay sitting on the path.',
        },
        {
          t: 'Confidentiality, because without verification the records are sent unencrypted',
          why: 'Key agreement and record encryption still run, and the capture really does show ciphertext. The open question is who is able to decrypt it.',
        },
        {
          t: 'Integrity, because the AEAD tag is only computed when a certificate is verified',
          why: "Record protection doesn't depend on the verification mode. Every record still carries a tag under the session key.",
        },
        {
          t: 'Freshness, because random values are only exchanged when certificates are checked',
          why: 'Both sides contribute random values in every handshake, however the certificate is treated.',
        },
      ],
    },
    {
      q: 'Why does a TLS server sign the handshake transcript instead of simply sending its certificate?',
      kind: 'concept',
      choices: [
        {
          t: 'A certificate is public; the signature proves possession of its private key in this session',
          ok: true,
          why: "Anyone can copy a certificate from an earlier connection and send it again. Only the key holder can sign a transcript that contains this session's fresh random values.",
        },
        {
          t: 'The signature encrypts the certificate so that observers cannot see which server it is',
          why: 'A signature gives you authenticity and no secrecy. The handshake encryption is what hides the certificate from observers.',
        },
        {
          t: 'The signature replaces the chain check, so that the client needs no trust anchor',
          why: "The signature is verified with the certificate's key, and the chain is what links that key to a name the client trusts. The client needs both.",
        },
        {
          t: 'The signature is how the two sides derive the shared session key from the certificate',
          why: "In TLS 1.3 the session secret comes from the ephemeral key exchange. The signature's job is to authenticate that exchange.",
        },
      ],
    },
    {
      q: 'This fragment is from a release build. What is the defect?',
      code: C`
mbedtls_ssl_conf_authmode(&conf, MBEDTLS_SSL_VERIFY_REQUIRED);
mbedtls_ssl_conf_ca_chain(&conf, &public_root_bundle, NULL);
/* (no call to mbedtls_ssl_set_hostname) */
ret = mbedtls_ssl_handshake(&ssl);
if (ret != 0) { goto fail; }`,
      kind: 'code',
      choices: [
        {
          t: "No expected name is given, so any certificate from the bundle's CAs can pass",
          ok: true,
          why: 'The chain check succeeds for every certificate those CAs have issued, and that includes one for a domain an adversary owns. Recent library versions may reject this configuration; older ones did not.',
        },
        {
          t: 'The verification mode should be OPTIONAL, so that the handshake result can be inspected afterwards',
          why: 'Optional verification lets the handshake complete with a bad certificate and relies on later code to notice. That is how checks get lost.',
        },
        {
          t: 'A public root bundle cannot be used with `VERIFY_REQUIRED` on a microcontroller',
          why: "A bundle costs flash and widens the set of trusted issuers, but it's a valid anchor store for required verification.",
        },
        {
          t: 'The handshake result is checked too strictly; transient errors should be logged and ignored',
          why: 'If the code carries on after a failed handshake, it sends data over a channel that was never authenticated.',
        },
      ],
    },
    {
      q: 'A sensor has no real-time clock and takes its time from unauthenticated SNTP before its first TLS connection. What does this allow a party on the network path to do?',
      kind: 'security',
      choices: [
        {
          t: 'Set the clock back so an expired certificate with a leaked key appears valid',
          ok: true,
          why: 'The validity check compares the certificate dates against whatever time the device believes. Here that time came from the adversary.',
        },
        {
          t: 'Read the session keys, because they are derived from the current time',
          why: "Session keys come from the key exchange and the random values. Time isn't an input to them.",
        },
        {
          t: 'Forge a certificate chain, because signatures include a timestamp',
          why: "Chain signatures are made over certificate contents and need the issuer's private key. Controlling the clock doesn't provide one.",
        },
        {
          t: 'Nothing useful, because certificates are also protected by the name check',
          why: 'A leaked key for the correct name passes the name check. Expiry exists to bound how long such a key stays useful.',
        },
      ],
    },
    {
      q: 'A product line uses DTLS with a pre-shared key. Which arrangement is defensible?',
      kind: 'arch',
      choices: [
        {
          t: 'A random 128-bit key per device, provisioned at manufacture, used with ECDHE',
          ok: true,
          why: 'Unique full-strength keys limit a compromise to one device. The ephemeral exchange keeps recorded sessions closed if the key is extracted later.',
        },
        {
          t: 'One random 256-bit key compiled into the firmware image for all devices, because it is long',
          why: "Length doesn't help when every unit carries the same key. Reading it from one device yields the identity of all of them.",
        },
        {
          t: 'A per-device key derived as a hash of the serial number printed on the label',
          why: 'Anyone who can read the label and knows the derivation can compute the key. Being unique is not enough for the input; it has to be secret as well.',
        },
        {
          t: 'A per-site passphrase typed by the installer, so that keys differ between customers',
          why: 'Secrets chosen by a person have low entropy, and they can be guessed offline from one recorded handshake.',
        },
      ],
    },
    {
      q: 'What does forward secrecy protect against?',
      kind: 'concept',
      choices: [
        {
          t: "Decryption of recorded sessions after the device's long-term key is later extracted",
          ok: true,
          why: "The session keys came from ephemeral secrets that were erased afterwards, so the long-term key alone doesn't reproduce them.",
        },
        {
          t: 'Impersonation of the device in future sessions after its long-term key is extracted',
          why: 'Once the long-term key is known, future handshakes can be made with it. Revocation is what deals with that; forward secrecy does not.',
        },
        {
          t: 'Replay of records within a session, by numbering each record forwards',
          why: 'Record numbering does give replay protection within a session. Forward secrecy is about something else: what a key compromise reveals about the past.',
        },
        {
          t: 'Use of an older protocol version, by always moving forward to the newest',
          why: 'Downgrade protection comes from authenticating the handshake transcript. The term refers to past traffic and has nothing to do with version numbers.',
        },
      ],
    },
    {
      q: 'A battery-powered node reconnects every hour and the full handshake dominates its energy budget. Which change reduces the cost without weakening peer authentication?',
      kind: 'arch',
      choices: [
        {
          t: 'Resume the earlier session so the certificate exchange is skipped',
          ok: true,
          why: 'Resumption proves knowledge of keys from an authenticated session, so the node avoids the chain transfer and the signature operations. Ticket lifetime and storage then need the same care as a key.',
        },
        {
          t: 'Disable certificate verification on reconnects, since the first connection already checked it',
          why: 'Each connection is a new opportunity for a party on the path. Nothing ties an unverified reconnect to the server from the earlier connection.',
        },
        {
          t: 'Switch to a 512-bit RSA server key so that signature verification is faster',
          why: 'Keys of that size can be factored with modest resources, and that removes authentication entirely.',
        },
        {
          t: 'Send readings unencrypted but append a CRC-32, since readings are not confidential',
          why: 'A CRC gives no protection against deliberate modification. The configuration the node fetches would be unauthenticated too.',
        },
      ],
    },
  ],
} satisfies Lesson;
