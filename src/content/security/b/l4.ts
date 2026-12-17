import { C, code, widget, SCOPE } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const COUNTER = C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define PROTO_VERSION   2u
#define HDR_LEN         10u     /* version, type, device id (4), counter (4) */
#define TAG_LEN         8u
#define COUNTER_WINDOW  64u     /* how far ahead a fob may legitimately be */

typedef struct {
    uint32_t device_id;
    uint32_t last_counter;      /* kept in non-volatile memory on a product */
} peer_t;

typedef enum { RX_OK, RX_MALFORMED, RX_VERSION, RX_NOT_FOR_US, RX_BAD_TAG, RX_REPLAY } rx_result_t;

/* Platform: MAC over msg[0..len) with the key shared with this peer. */
void mac_compute(const uint8_t *msg, size_t len, uint8_t tag[TAG_LEN]);
bool ct_equal(const uint8_t *a, const uint8_t *b, size_t n);

static uint32_t rd32(const uint8_t *p)
{
    return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

/* frame = header | payload | tag. Returns RX_OK only for an authentic, fresh frame. */
rx_result_t frame_accept(peer_t *peer, const uint8_t *frame, size_t frame_len)
{
    uint8_t expect[TAG_LEN];
    uint32_t counter;
    size_t signed_len;

    if (frame_len < HDR_LEN + TAG_LEN) {
        return RX_MALFORMED;
    }
    signed_len = frame_len - TAG_LEN;           /* everything except the tag is covered */

    if (frame[0] != PROTO_VERSION) {
        return RX_VERSION;                      /* no fallback to older versions */
    }
    if (rd32(frame + 2) != peer->device_id) {
        return RX_NOT_FOR_US;
    }

    mac_compute(frame, signed_len, expect);     /* 1. authenticity */
    if (!ct_equal(expect, frame + signed_len, TAG_LEN)) {
        return RX_BAD_TAG;
    }

    counter = rd32(frame + 6);                  /* 2. freshness, only now */
    if (counter <= peer->last_counter || counter - peer->last_counter > COUNTER_WINDOW) {
        return RX_REPLAY;
    }
    peer->last_counter = counter;               /* 3. commit before acting */
    return RX_OK;
}
`;

const DOOR_FIXED = C`
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define DOOR_VERSION 2u
#define DOOR_HDR_LEN 6u         /* version, command, counter (4, LE) */
#define DOOR_TAG_LEN 8u
#define DOOR_WINDOW  64u

void mac_compute(const uint8_t *msg, size_t len, uint8_t tag[DOOR_TAG_LEN]);
bool ct_equal(const uint8_t *a, const uint8_t *b, size_t n);
uint32_t nv_counter_read(void);             /* platform: non-volatile storage */
void nv_counter_write(uint32_t value);
bool do_command(uint8_t command);

static uint32_t rd32(const uint8_t *p)
{
    return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

bool door_rx(const uint8_t *rx, size_t n)
{
    uint8_t expect[DOOR_TAG_LEN];
    uint32_t counter, last;

    if (rx == NULL || n != DOOR_HDR_LEN + DOOR_TAG_LEN) {
        return false;                       /* exact length, before any byte is read */
    }
    if (rx[0] != DOOR_VERSION) {
        return false;                       /* untagged version 1 is no longer obeyed */
    }
    mac_compute(rx, DOOR_HDR_LEN, expect);  /* the tag covers the version byte as well */
    if (!ct_equal(expect, rx + DOOR_HDR_LEN, DOOR_TAG_LEN)) {
        return false;                       /* nothing has been stored or obeyed yet */
    }
    counter = rd32(rx + 2);
    last = nv_counter_read();
    if (counter <= last || counter - last > DOOR_WINDOW) {
        return false;                       /* replayed, old, or implausibly far ahead */
    }
    nv_counter_write(counter);              /* commit before acting */
    return do_command(rx[1]);
}
`;

const figCoverage = `<svg viewBox="0 0 700 235" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor" role="img" aria-label="Two frames with fields version, type, device id, counter, payload and tag. In the first only the payload is under the MAC, so the header fields can be changed without the key. In the second every byte before the tag is under the MAC">
<text x="40" y="30" font-weight="600">MAC over the payload only</text>
<text x="40" y="140" font-weight="600">MAC over every byte before the tag (as in frame_accept)</text>
<g stroke="currentColor" stroke-width="1.5">
<rect x="40" y="42" width="70" height="40" fill="var(--bad-soft)"/>
<rect x="110" y="42" width="60" height="40" fill="var(--bad-soft)"/>
<rect x="170" y="42" width="110" height="40" fill="var(--bad-soft)"/>
<rect x="280" y="42" width="100" height="40" fill="var(--bad-soft)"/>
<rect x="380" y="42" width="170" height="40" fill="var(--ok-soft)"/>
<rect x="550" y="42" width="110" height="40" fill="var(--surface)"/>
<rect x="40" y="152" width="70" height="40" fill="var(--ok-soft)"/>
<rect x="110" y="152" width="60" height="40" fill="var(--ok-soft)"/>
<rect x="170" y="152" width="110" height="40" fill="var(--ok-soft)"/>
<rect x="280" y="152" width="100" height="40" fill="var(--ok-soft)"/>
<rect x="380" y="152" width="170" height="40" fill="var(--ok-soft)"/>
<rect x="550" y="152" width="110" height="40" fill="var(--surface)"/>
</g>
<g text-anchor="middle">
<text x="75" y="67">version</text><text x="140" y="67">type</text><text x="225" y="67">device id</text>
<text x="330" y="67">counter</text><text x="465" y="67">payload</text><text x="605" y="67">tag</text>
<text x="75" y="177">version</text><text x="140" y="177">type</text><text x="225" y="177">device id</text>
<text x="330" y="177">counter</text><text x="465" y="177">payload</text><text x="605" y="177">tag</text>
</g>
<g text-anchor="middle" fill="var(--muted)">
<text x="210" y="104">can be changed without the key</text>
<text x="465" y="104">covered</text>
<text x="295" y="214">all covered: any change makes the tag wrong</text>
</g>
</svg>`;

const figWindow = `<svg viewBox="0 0 700 170" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor" role="img" aria-label="Counter values on a line. With last_counter at 40 and a window of 64, counters up to 40 are rejected as replays, 41 to 104 are accepted, and 105 or more are rejected as too far ahead">
<text x="350" y="24" text-anchor="middle" font-weight="600">Authentic frame, last_counter = 40, COUNTER_WINDOW = 64</text>
<g stroke="currentColor" stroke-width="1.5">
<rect x="30" y="50" width="200" height="44" fill="var(--bad-soft)"/>
<rect x="230" y="50" width="300" height="44" fill="var(--ok-soft)"/>
<rect x="530" y="50" width="140" height="44" fill="var(--bad-soft)"/>
<path d="M230 94V108M530 94V108" fill="none"/>
</g>
<g text-anchor="middle">
<text x="130" y="77">40 or less: replay</text>
<text x="380" y="77">41 to 104: accepted</text>
<text x="600" y="77">105 or more</text>
<text x="230" y="126">40</text><text x="530" y="126">104</text>
</g>
<g text-anchor="middle" fill="var(--muted)">
<text x="130" y="152">already used, or older</text>
<text x="380" y="152">accepted, then stored as the new last_counter</text>
<text x="600" y="152">too far ahead</text>
</g>
</svg>`;

export default {
  id: 'sec-b-replay',
  title: 'Replay and protocol manipulation',
  minutes: 50,
  summary:
    "A valid MAC proves who wrote a message. It doesn't prove when. This lesson covers freshness, what the MAC has to cover, and why old protocol versions must be refused.",
  skills: ['sec-b-freshness', 'sec-b-protocol-review'],
  blocks: [
    `## What a MAC proves, and what it leaves out

A [[Message authentication code]] (MAC) gives you two things. **Authenticity** means the message was produced by someone who holds the key. **Integrity** means the message hasn't been altered since.

Now ask a question the MAC can't answer: is this message being delivered now, for the first time, in the context it was created for? That property is called **[[Freshness]]**, and a MAC says nothing about it.

A receiver that accepts a genuine message a second time has fallen to a **[[Replay attack]]** (CWE-294, authentication bypass by capture-replay).

Here's an example. A gate remote sends \`UNLOCK\` with an HMAC computed under a key shared with the gate, so nobody without the key can produce a valid message. Now suppose one transmission is recorded and sent again a day later. It still carries a valid MAC, because the key holder computed it. A gate that checks only the MAC opens.

### Replay is one of a family

Replay is the simplest member of a family of manipulations. A message is a sequence of fields, and a protocol is a sequence of messages. An adversary positioned on the wire, or on the air, can also:

- **reorder, delay or drop** genuine messages;
- **reflect** a device's own message back to it;
- **redirect** a message meant for unit A to unit B;
- **alter any field the MAC does not cover**, including length, type and version fields;
- **downgrade**: persuade both ends to use an older, weaker version of the protocol that they still support (CWE-757).

None of these requires the key.

## How it arises

Think back to the frame model from the protocols section: preamble, length, type, payload, check value. A CRC detects accidental corruption, but anyone can recompute it. If you replace the CRC with a MAC, you protect exactly the bytes that are fed into the MAC function, and nothing else.

### The receiver has nothing to compare against

The receiver is a state machine with almost no memory. Unless the firmware stores something that changes after each accepted message, two identical frames arriving a day apart look exactly the same to it.

So the design has to *add* state. There are three ways to do it:

- A **monotonic counter** (one that only ever goes up) stored on both sides. The sender includes the counter under the MAC and increments it. The receiver accepts only counters greater than the last one it accepted.
- A **[[Nonce]]** chosen by the receiver for each exchange, a scheme called **challenge-response**. The receiver sends a fresh random number and accepts only a MAC computed over that number.
- A **timestamp**, which needs a trustworthy clock on both sides and so is rare on small devices.

### Fields the MAC doesn't cover

Field coverage goes wrong in more mundane ways. The header was added to the protocol after the MAC was designed. A "flags" byte is left outside the authenticated region for backward compatibility. The receiver acts on the type byte *before* verifying the tag.

### Old versions that are still accepted

Downgrade comes from compatibility. Say version 1 of the protocol had no MAC and version 2 added one. Firmware that still accepts version 1 frames "for old remotes" lets anyone send version 1 frames.

## What an adversary gains

The adversary gains the ability to cause any action that a genuine party once caused, or to change its meaning: open again, repeat a payment, re-apply an old configuration, re-install an old permission after it was revoked, make unit B obey a command addressed to unit A.

The conditions are that the adversary can observe the channel and inject onto it. For radio, infrared and any bus that leaves the enclosure, assume both. For a UART on an internal header, the question is whether your threat model includes someone with the case open (lesson 8).`,
    {
      t: 'predict',
      q: 'A lock accepts `UNLOCK | counter | HMAC(key, UNLOCK | counter)` if the HMAC is valid and `counter` is greater than the last accepted counter. The fob is pressed out of range of the lock three times while someone records the frames, which carry counters 41, 42 and 43. The lock last accepted 40. What can the recorder do later?',
      choices: [
        {
          t: 'Replay any one of the recorded frames once: the lock has not seen those counters',
          ok: true,
          why: "Freshness is judged against the receiver's state. The receiver never got these frames, so as far as it's concerned they haven't been used up.",
        },
        {
          t: 'Nothing: the counter makes every frame single-use from the moment it is sent',
          why: 'A frame is used up when the receiver accepts it and advances its counter. These three frames never arrived.',
        },
        {
          t: 'Unlock as often as they like by replaying frame 43 repeatedly',
          why: 'After the lock accepts frame 43 once, its stored counter is 43. A second copy carries 43 too, and 43 is no longer greater than the stored value.',
        },
        {
          t: 'Compute the frame for counter 44 from the three examples',
          why: "Producing a MAC for a new counter needs the key, and three examples of a sound MAC don't reveal it.",
        },
      ],
      reveal:
        "A counter stops a message being delivered again once the receiver has accepted it. It doesn't stop the first delivery of a message that was captured where the receiver couldn't hear it. Challenge-response closes that gap, at the cost of a two-way exchange.",
    },
    {
      t: 'callout',
      kind: 'sim',
      md:
        SCOPE +
        ` The fob and the lock are both simulated, and the HMAC is computed with the browser's real cryptographic library.`,
    },
    widget(
      'replay-attack',
      { defence: 'none' },
      'Run 1, no defence. Record an unlock and send it again. Note what the lock reports about the MAC.',
    ),
    widget(
      'replay-attack',
      { defence: 'counter' },
      "Run 2, counter. Replay a frame the lock has already accepted. The channel in this widget is perfect, so every press reaches the lock, and it can't act out the out-of-range presses from your prediction. Use the counters it displays to reason about what the lock would do with a recorded frame it had never received.",
    ),
    widget(
      'replay-attack',
      { defence: 'nonce' },
      'Run 3, challenge-response. Replay a recording again and read the reason the lock gives for its decision. Would a response recorded out of range of the lock be of any use here?',
    ),
    `### What the three runs showed

With **no defence**, the MAC verified every time. The lock had no way to tell the copy from the original.

With the **counter**, an accepted frame couldn't be reused. The widget couldn't show the case from your prediction, but the rule it displayed decides it. A frame captured out of range carries a counter above the lock's stored value, so it stays valid until the lock moves past that counter.

That run also showed an acceptance *window*. The lock needs one so that a few lost presses don't desynchronise the pair, and the window defines how far ahead a frame may be.

With the **nonce**, a response is bound to one challenge that the lock chose and remembers. A recorded response answers a challenge that won't be issued again, provided the nonce is unpredictable and never repeats. That proviso matters. A nonce taken from a counter that resets at power-up, or from a weak random generator, repeats, and then old responses become valid again.

## What a MAC must cover

The simulation dealt with freshness. The other half of the lesson is coverage: which bytes of the frame go into the MAC?

The answer is everything the receiver uses to decide what to do. The table shows what happens when each field is left out:

| Field | If it is outside the MAC |
|---|---|
| Protocol version | downgrade to a weaker format |
| Message type / command | a signed "lock" becomes "unlock" |
| Sender and receiver identity | a frame for unit A is accepted by unit B; a reply is reflected to its sender |
| Counter or nonce | freshness value can be rewritten |
| Length | the payload boundary moves; trailing bytes are appended |
| Payload | the data itself can be changed |

Two more rules go with the table. Use a different key, or at least a different direction byte, for each direction, so that a device never accepts a frame it could have produced itself. And fix the tag length in the receiver. Never read it from the frame.`,
    {
      t: 'figure',
      caption:
        'The frame layout of frame_accept below. A MAC over the payload alone leaves every header field open to change; a MAC over every byte before the tag leaves nothing the receiver reads unprotected.',
      svg: figCoverage,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A counter-based lock last accepted counter 40. Someone recorded fob frames 41, 42 and 43 while the fob was out of range. Later the owner presses the fob next to the lock, and frame 44 is accepted. Which recorded frames will the lock still accept?',
          kind: 'security',
          choices: [
            {
              t: 'None of them',
              ok: true,
              why: 'Accepting 44 moved the stored counter to 44, and 41, 42 and 43 are not greater than 44. Captured frames stay valid only until the receiver moves past them.',
            },
            {
              t: 'Only 43, the newest',
              why: 'Being the newest of the recordings does not help. The receiver compares each counter with the last one it accepted, which is now 44.',
            },
            {
              t: 'All three, once each',
              why: 'That would be true before the owner pressed the fob. Once the lock accepts a higher counter, every lower one counts as used.',
            },
            {
              t: 'Only 41, the oldest',
              why: 'Being closest to the old stored value does not matter once the stored value has moved on to 44.',
            },
          ],
        },
        {
          q: 'Units A and B share one key and the same frame format, with no direction field, and A checks only the MAC. An adversary records a frame A sent to B and transmits it back to A. What happens?',
          kind: 'security',
          choices: [
            {
              t: 'A accepts it as if B had sent it',
              ok: true,
              why: 'The MAC is valid for that key, and nothing in the frame says which way it was travelling. A separate key or a direction byte per direction makes A refuse frames it could have produced itself.',
            },
            {
              t: 'A rejects it, because A computed that MAC itself',
              why: 'A MAC proves that a key holder made the frame. It does not record which key holder, and both units hold the same key.',
            },
            {
              t: 'A rejects it, because the MAC covers the payload',
              why: 'Covering the payload stops the payload being changed. The frame is sent back unchanged, so the tag still verifies.',
            },
            {
              t: 'A ignores it, as radios never receive their own frames',
              why: 'The frame arrives later, from a different transmitter, as ordinary received bits. The receiver has no way to know where it was first sent from.',
            },
          ],
        },
      ],
    },
    widget(
      'packet-explorer',
      { challenge: 'find-length-bug' },
      'This is a receiver that trusts its length field. The widget uses a CRC, not a MAC. Work out which of its fields a sender can alter while still presenting a valid check value, then ask the same question of a frame protected by a MAC that covers only the payload.',
    ),
    `### What the length field showed

The receiver used the length field to decide how many bytes to copy. Whoever builds the frame chooses that field and can recompute the CRC to match. So a correct check value told the receiver nothing about whether the length was honest.

A MAC over the payload alone leaves the same gap. The tag still verifies while an altered length or type byte moves the payload boundary or changes the command.

You need two defences together: the receiver bounds the length against its own buffer (lessons 1 and 2), and the tag covers every header field.

## How a team detects it

### Questions to ask in review

- Draw the frame and shade the bytes under the MAC. Is any unshaded byte read by the receiver?
- If this exact frame arrives twice, what distinguishes the second arrival? Where is that state stored, and does it survive a reset and a battery change?
- Is anything done with the frame's contents before the tag is verified, other than the minimum needed to find the tag?
- Which protocol versions does the receiver accept? Is the oldest accepted version as strong as the newest?
- Could a frame from this device be accepted by this device? By a sibling unit?
- Where do nonces come from, and what happens to that source across a power cycle?

### Tests that find it

- Capture and re-send in a bench set-up of your own devices (or in a host test that calls the receive function twice with the same bytes).
- Flip each header bit in turn and expect rejection.
- Send frames of every old version.

## The defence: authenticity, then freshness, then commit

The receive routine below makes its checks in a fixed order, and each step depends on the one before it. First prove the frame is authentic. Only then look at its counter. Store the new counter before acting.`,
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: capture-and-replay tests',
      md: `Do these tests in the host build first, where calling the receive function twice with the same bytes is the whole test. When you repeat them on hardware, use only a sender and receiver you own, on a bench, with the actuator disconnected or the door clear: a replay test that succeeds operates the lock or the motor.\n\nTransmitting on a radio band is regulated. Prefer a wired link between your own boards for injected frames, and if you do transmit, keep to the rules for that band.\n\nThe forged-high-counter test can lock the genuine sender out of a receiver whose counter is in non-volatile memory, which is the failure it looks for. Run it on a development pair and know how you will reset the counter or re-pair them before you send the frame.`,
    },
    code(COUNTER, 'host-tested', {
      caption:
        'Receive-side checks for a counter-based protocol, in the order they must happen. It was tested on the host with a stand-in MAC, covering replay, reorder, bit flips in every header byte, wrong version, wrong device, the window edge, and a counter at 0xFFFFFFFF.',
      explain: [
        {
          lines: '33-36',
          md: 'The tag length is a constant of the receiver. Everything in front of the tag is authenticated, so no header byte is left unauthenticated.',
        },
        {
          lines: '38-43',
          md: "The version and the addressee are checked before the MAC, but only so that the routine can reject early. Both are also inside the MAC, so a frame can't be altered to pass these tests.",
        },
        {
          lines: '45-48',
          md: 'Authenticity comes first, with a constant-time comparison. Until this passes, no field of the frame is trusted and no state changes.',
        },
        {
          lines: '50-53',
          md: "Freshness comes second. Think about the other order: if the counter were checked and stored before the MAC, a forged frame with a huge counter would push `last_counter` forward and lock out the genuine sender. Notice too that `counter - last_counter` is only evaluated when `counter > last_counter`, so it can't wrap.",
        },
        {
          lines: '54',
          md: "The new counter is stored before the caller acts on the frame. That way a reset during the action can't make the same frame acceptable again. On a product this is a write to non-volatile memory.",
        },
      ],
    }),
    {
      t: 'figure',
      caption: 'What frame_accept does with the counter of an authentic frame, using the window from the code above.',
      svg: figWindow,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'In `frame_accept`, `peer->last_counter` is 1000 and `COUNTER_WINDOW` is 64. An authentic frame arrives. Which counter is accepted?',
          kind: 'code',
          choices: [
            {
              t: '1064',
              ok: true,
              why: '1064 is greater than 1000, and 1064 − 1000 = 64 is not greater than the window, so both tests pass.',
            },
            {
              t: '1065',
              why: '1065 − 1000 = 65, which is greater than 64, so the frame is refused as too far ahead.',
            },
            {
              t: '1000',
              why: 'The test is `counter <= peer->last_counter`, so an equal counter is a replay of the last accepted frame.',
            },
            {
              t: '999',
              why: 'An older counter is refused before the window is even considered.',
            },
          ],
        },
        {
          q: 'Starting again from `last_counter = 1000`, a frame with counter 0xFFFFFFFF and a wrong tag arrives. What is `last_counter` afterwards?',
          kind: 'code',
          choices: [
            {
              t: '1000',
              ok: true,
              why: 'The tag check fails and the function returns `RX_BAD_TAG` before it reads the counter, so no state changes.',
            },
            {
              t: '0xFFFFFFFF',
              why: 'That would happen if the counter were stored before the tag was checked, as in the garage-door exercise below.',
            },
            {
              t: '0',
              why: 'Nothing in the routine resets the counter. A rejected frame leaves the stored value as it was.',
            },
            {
              t: '1001',
              why: 'The stored counter only moves to the counter of an accepted frame. It is never incremented on its own.',
            },
          ],
        },
      ],
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'A counter that lives in RAM',
      md: `If \`last_counter\` returns to zero when the battery is changed, every frame ever recorded becomes fresh again.\n\nThe counter must be stored in non-volatile memory, and the sender's counter must persist too. Keep wear in mind when you do this: flash endurance is finite, so write on change, or reserve a block of counter values per write.\n\nDecide in the design what happens at 0xFFFFFFFF. With the code above, the peer stops being accepted and must be re-keyed, which is the safe outcome.`,
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Counter or challenge-response?',
      md: `A **counter** works on a one-way link (a fob that only transmits). It needs non-volatile state on both sides, and it leaves frames that were captured but never delivered usable within the window.\n\n**Challenge-response** needs a two-way link and a good random source in the verifier. It needs no long-term state, and it leaves nothing to replay.\n\nUse challenge-response when the link is bidirectional and the verifier has a hardware random number generator (the MAX78000 and MSPM0L2228 both list a TRNG among their peripherals). Use a counter when the sender can't listen.\n\nA timestamp is the right tool only when both ends have a clock an adversary cannot set.`,
    },
    {
      t: 'worked',
      title: 'Tracing a receiver through a sequence of frames',
      problem: `A receiver uses the checks of \`frame_accept\` with \`last_counter = 40\` and \`COUNTER_WINDOW = 64\`. These frames arrive in order: (1) authentic, counter 41; (2) the same frame again; (3) a forgery with counter 5000 and a wrong tag; (4) authentic, 43; (5) authentic, 42; (6) authentic, 108; (7) authentic, 107. Work out the result of each frame and the stored counter after it, then turn the trace into a host test.`,
      steps: [
        {
          ask: 'What happens to frames 1 to 3?',
          md: `(1) 41 > 40 and 41 − 40 = 1 ≤ 64: \`RX_OK\`, stored counter 41.\n\n(2) 41 is not greater than 41: \`RX_REPLAY\`, stored counter stays 41.\n\n(3) The tag fails first: \`RX_BAD_TAG\`. The counter 5000 is never read, so the stored counter stays 41.`,
        },
        {
          ask: 'Frames 4 and 5 arrive out of order. What does the receiver do?',
          md: `(4) 43 > 41 and 43 − 41 = 2: \`RX_OK\`, stored counter 43. Frame 42 was lost or delayed, and the window absorbs that.\n\n(5) 42 is not greater than 43: \`RX_REPLAY\`. A late frame is refused even though it is genuine and was never accepted, which is the cost of a simple counter.`,
        },
        {
          ask: 'What about frames 6 and 7?',
          md: `(6) 108 − 43 = 65, more than 64: \`RX_REPLAY\` (the routine uses the same result for "too far ahead"), stored counter stays 43.\n\n(7) 107 − 43 = 64, exactly the window: \`RX_OK\`, stored counter 107.`,
        },
        {
          ask: 'How do you check the trace without any radio?',
          md: `Write it as a table-driven host test: a stand-in MAC, the seven frames, and for each one the expected result and the expected stored counter. We ran the same counter logic compiled with gcc on a PC, and it gave OK, REPLAY, BAD_TAG, OK, REPLAY, REPLAY, OK with the stored counter at 41, 41, 41, 43, 43, 43 and 107.\n\nAdd a simulated restart (reload the counter from the stub non-volatile store) between frames 1 and 2. Frame 2 must still be refused.`,
        },
      ],
      takeaway:
        'Freshness is a comparison with stored state, so trace both the result and the stored value after every frame. The cases worth a test are the equal counter, the window edge and one past it, and a forgery that must leave the state untouched.',
    },
    `### Two more points about the defence

**Versions.** Put the version inside the MAC, accept exactly the versions the product needs, and plan how old versions are retired. One way is a minimum-version value in non-volatile memory that only moves upward. That is the protocol equivalent of the anti-rollback counter in lesson 5.

**Encryption does not help with any of this.** A replayed ciphertext decrypts to the same valid plaintext. Use an authenticated encryption mode and put the counter or nonce in its associated data. Part A covers the building blocks.

## Verifying the defence

Each test below targets one of the failures you've seen in this lesson:

- A host test that feeds the same frame twice and expects \`RX_OK\` then \`RX_REPLAY\`. Add older counters and counters beyond the window.
- A forged frame with a high counter, followed by a genuine frame. The genuine one must still be accepted.
- A loop that flips each bit of the header and payload in turn and expects rejection for every one.
- Frames with each retired version number, with and without a valid tag.
- A reset and a power-cycle between two deliveries of the same frame.
- For challenge-response: collect a few thousand nonces across power cycles and check for repeats. A repeat is a failure. The absence of repeats is only weak evidence, so review the source as well.`,
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: one-way settings in the field',
      md: `A minimum-version value that only moves upward is irreversible on purpose. Raise it on a fleet before every paired sender speaks the new version, and owners are locked out of their own devices, with no rollback to undo it. Raise it first on a development unit, then on a small group, and only after you have confirmed which senders each receiver still hears.\n\nThe same care applies to a counter near 0xFFFFFFFF, which with the code above means the peer must be re-keyed. Make sure the re-keying procedure works on a development pair before any unit in the field needs it.`,
    },
    {
      t: 'worked',
      title: 'Retiring version 1 without locking owners out',
      problem: `A fleet of door receivers runs firmware 3.0, which accepts untagged version 1 frames from old remotes as well as tagged version 2 frames. You want to stop accepting version 1 using a minimum-version value in non-volatile memory that only moves upward. Plan the change so that no owner loses access to their door, and say how you verify each stage.`,
      steps: [
        {
          ask: 'Why not ship firmware that rejects version 1 to every unit at once?',
          md: `Every owner who still uses an old remote loses access the moment the update installs. Because the minimum version only moves upward, installing the previous firmware does not help either: that is the property that makes it a defence against downgrade.`,
        },
        {
          ask: 'What does the first release do?',
          md: `It adds the minimum-version value, set to 1, so behaviour does not change yet. It also counts version 1 frames it receives and reports the count in diagnostics, so you learn which units still depend on old remotes.\n\nVerify it in the host test suite: with the value at 1, version 1 and version 2 frames behave as before; with the value at 2, version 1 frames are rejected with and without a tag, and the value survives a simulated restart.`,
        },
        {
          ask: 'What has to happen before the value is raised?',
          md: `The owners whose units still report version 1 frames get version 2 remotes. Where that is not possible, the lesson's alternative applies: a separate, explicitly weaker mode that the owner must enable, so the default is safe and the exception is a decision someone made.`,
        },
        {
          ask: 'How is the value raised?',
          md: `On a development unit first: raise it to 2, then confirm that a version 2 remote still works, a version 1 frame is refused, and the value is still 2 after a power cycle. Then raise it on a small group of field units whose diagnostics show no version 1 traffic, watch for support reports, and only then on the rest of the fleet.`,
        },
      ],
      takeaway:
        'An irreversible security setting goes out in stages: first measure who depends on the old behaviour, then replace what they use, then switch on a development unit, a small group and the fleet, checking at each stage that the right senders still work.',
    },
    {
      t: 'exercise',
      prompt: `Review this receive routine for a garage-door receiver. \`rx\` holds \`n\` received bytes: \`[0]\` version, \`[1]\` command, \`[2..5]\` counter, \`[6..13]\` tag over bytes 1 to 5. List the defects (there are at least four), give the consequence of each, and describe the corrected order of operations.`,
      code: C`
static uint32_t last_counter;            /* RAM */

bool door_rx(const uint8_t *rx, size_t n)
{
    uint8_t expect[8];
    uint32_t counter = rd32(rx + 2);

    if (counter <= last_counter) {
        return false;
    }
    last_counter = counter;

    if (rx[0] == 1) {                    /* v1 remotes have no tag */
        return do_command(rx[1]);
    }
    mac_compute(rx + 1, 5, expect);
    if (memcmp(expect, rx + 6, 8) != 0) {
        return false;
    }
    return do_command(rx[1]);
}`,
      hints: [
        'Go through the fields one at a time. For each byte, ask: is it under the MAC? Is it used before the MAC is checked?',
        'What happens to `last_counter` when a forged frame with counter 0xFFFFFFFF arrives?',
        'What does a sender have to do to avoid the MAC check entirely? And what happens to `last_counter` at power-up?',
      ],
      solution: `**The defects**

1. **No length check.** \`n\` is never used, so a short frame causes an out-of-bounds read (lesson 1).
2. **The counter is updated before authentication.** A forged frame with a large counter is rejected at the MAC, but by then it has already advanced \`last_counter\`. The genuine remote is locked out, which is a denial of service. A forged counter of 0xFFFFFFFF keeps it locked out until the counter is cleared, and because of defect 4 that happens at the next power cut.
3. **Downgrade.** Version 1 frames are obeyed with no tag, and any sender can choose version 1. The version byte is also outside the MAC, so even a tagged frame can have it rewritten.
4. **The counter is in RAM.** A power cut resets it to zero, and every recorded frame is fresh again.
5. **Variable-time comparison** with \`memcmp\` (lesson 3).
6. **No receiver identity under the MAC.** A frame for one door opens every door sharing the key. (Keys should be per pair in any case.)

**The corrected order.** Check the length → check that the version is exactly the supported one → compute the MAC over *all* bytes before the tag → compare in constant time → check \`counter > last_counter\` and that it's within the window → store the counter in non-volatile memory → act.

For version 1 remotes, either retire them or give them a separate, explicitly weaker mode that the owner must enable.

**Corrected version** (compiled with \`-Wall -Wextra -Wconversion\` and tested on the host under ASan/UBSan with a stand-in MAC and a stub for the non-volatile counter). Version 2 frames now carry a tag over bytes 0 to 5, so the version byte is covered:

\`\`\`c
${DOOR_FIXED}\`\`\`

**The tests.** Send frames of 0, 13 and 15 bytes; the same frame twice; an older counter; a counter 65 ahead; a forged frame with counter 0xFFFFFFFF followed by the genuine next frame, which must still be accepted; version 1 frames with and without a tag; every single-bit change to a valid frame; and a simulated restart between two deliveries of one frame.

Receiver identity (defect 6) is handled here by giving each pair of remote and door its own key.`,
    },
    widget('c-lab', {
      title: 'Add the freshness check',
      prompt: `\`accept\` models the receiver after the MAC has been verified (\`tag_ok\` is 1 for an authentic frame). It currently obeys any authentic frame. Change it so that an authentic frame is obeyed only if its counter is strictly greater than \`last_counter\` and at most \`WINDOW\` ahead, and so that a frame that is not authentic never changes \`last_counter\`.`,
      starter: C`
#include <stdio.h>
#include <stdint.h>

#define WINDOW 16u

static uint32_t last_counter = 40;

int accept(int tag_ok, uint32_t counter)
{
    last_counter = counter;         /* defect: state changes before any check */
    if (!tag_ok) {
        return 0;
    }
    return 1;                       /* defect: no freshness check */
}

int main(void)
{
    printf("%d", accept(1, 41));            /* next press: accept */
    printf("%d", accept(1, 41));            /* same frame again: reject */
    printf("%d", accept(1, 39));            /* older frame: reject */
    printf("%d", accept(0, 5000));          /* forgery with a big counter: reject */
    printf("%d", accept(1, 44));            /* genuine fob, a few presses on: accept */
    printf("%d", accept(1, 44 + 17));       /* too far ahead: reject */
    printf("%d", accept(1, 44 + 16));       /* edge of the window: accept */
    printf(" last=%u\n", last_counter);
    return 0;
}
`,
      solution: C`
#include <stdio.h>
#include <stdint.h>

#define WINDOW 16u

static uint32_t last_counter = 40;

int accept(int tag_ok, uint32_t counter)
{
    if (!tag_ok) {
        return 0;
    }
    if (counter <= last_counter) {
        return 0;
    }
    if (counter - last_counter > WINDOW) {
        return 0;
    }
    last_counter = counter;
    return 1;
}

int main(void)
{
    printf("%d", accept(1, 41));            /* next press: accept */
    printf("%d", accept(1, 41));            /* same frame again: reject */
    printf("%d", accept(1, 39));            /* older frame: reject */
    printf("%d", accept(0, 5000));          /* forgery with a big counter: reject */
    printf("%d", accept(1, 44));            /* genuine fob, a few presses on: accept */
    printf("%d", accept(1, 44 + 17));       /* too far ahead: reject */
    printf("%d", accept(1, 44 + 16));       /* edge of the window: accept */
    printf(" last=%u\n", last_counter);
    return 0;
}
`,
      tests: [{ name: 'replay, reorder, forgery and window', stdout: '1000101 last=60' }],
      hints: [
        'Nothing about the frame may be trusted, or stored, until `tag_ok` has been tested.',
        'Fresh means strictly greater than the last accepted counter. Equal is a replay.',
        'Compute the distance as `counter - last_counter` only after you know `counter > last_counter`, then compare it with `WINDOW`.',
      ],
      explain:
        'The order is authenticity, then freshness, then commit. In the starter the forged frame moved `last_counter` to 5000, so the genuine fob at 44 would have been refused from then on.',
    }),
    `## A harder case: ordering on a one-way broadcast link

This last task uses a published competition design as its starting point. In the 2025 eCTF the reference decoder handles frames that carry a 64-bit timestamp (\`timestamp_t\` in the reference source), and the 2025 rules make ordering a security requirement.

Paraphrased, the requirement says that a Decoder decodes only frames with strictly increasing timestamps, and that the property need not hold across power cycles. This is 2025 Security Requirement 3. The other two cover valid, active subscriptions and frames from the Satellite System the Decoder was provisioned for. Read the exact wording on the [2025 rules site](https://rules.ectf.mitre.org/2025/specs/security_reqs.html).

What follows is a course design exercise, not official material.

Sketch the receive-side state and checks for a broadcast, one-way link with several channels:

- what is stored, per what, and where;
- what the MAC or AEAD covers;
- what must happen at power-up.

Then list the tests you would write first.`,
    {
      t: 'refs',
      items: [
        {
          title: 'CWE-294: Authentication Bypass by Capture-replay',
          url: 'https://cwe.mitre.org/data/definitions/294.html',
        },
        {
          title: 'CWE-757: Selection of Less-Secure Algorithm During Negotiation ("Algorithm Downgrade")',
          url: 'https://cwe.mitre.org/data/definitions/757.html',
        },
        {
          title: 'CWE-345: Insufficient Verification of Data Authenticity',
          url: 'https://cwe.mitre.org/data/definitions/345.html',
        },
        {
          title: 'MITRE eCTF 2025 insecure example design (decoder source)',
          url: 'https://github.com/mitre-cyber-academy/2025-ectf-insecure-example',
          note: 'This is the reference design only. MITRE publishes the competition rules separately.',
        },
        {
          title: 'MITRE eCTF 2025 rules: security requirements',
          url: 'https://rules.ectf.mitre.org/2025/specs/security_reqs.html',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A sensor sends `reading | HMAC(key, reading)` to a controller over radio. Which statement is true?',
      kind: 'security',
      choices: [
        {
          t: 'The controller learns that a key holder produced the reading, but not when',
          ok: true,
          why: 'A reading sent a second ago and one sent last week look the same. A MAC binds content to a key. If you want time or sequence protected, you have to add it to the content and check it against stored state.',
        },
        {
          t: 'The HMAC prevents replay because it cannot be computed without the key',
          why: 'Nobody needs to compute a replayed message. The legitimate sender already computed it, and it is only being sent again.',
        },
        {
          t: 'Encrypting the reading as well would prevent replay',
          why: "A recorded ciphertext decrypts to the same valid plaintext every time it's delivered.",
        },
        {
          t: 'Replay is impossible on radio links because each transmission has different noise',
          why: 'The receiver demodulates the signal to bits before it checks anything. The copy yields the same bits as the original.',
        },
      ],
    },
    {
      q: 'A frame is `version | type | length | payload | tag`, where `tag = MAC(key, payload)`. Which manipulation succeeds without the key?',
      kind: 'security',
      choices: [
        {
          t: 'Changing `type` from "status" to "unlock" on a captured frame',
          ok: true,
          why: "The payload and the tag are kept as captured. The type byte isn't an input to the MAC, so the tag still verifies after that byte is changed.",
        },
        {
          t: 'Changing one byte of the payload and leaving the tag alone',
          why: 'The payload is exactly what the MAC covers. Any change to it makes the tag wrong.',
        },
        {
          t: 'Replacing the tag with a tag from a frame with a different payload',
          why: 'A tag is only valid for the payload it was computed over.',
        },
        {
          t: 'Computing a new tag for a new payload from two captured examples',
          why: "Forging a tag for data it hasn't seen is exactly what a sound MAC prevents, however many examples are available.",
        },
      ],
    },
    {
      q: 'In a receive routine, why must the counter be compared and stored only *after* the MAC has been verified?',
      kind: 'code',
      choices: [
        {
          t: 'Otherwise a forged frame with a large counter advances the stored value',
          ok: true,
          why: 'From that point on, genuine frames are rejected. An unauthenticated counter is a number chosen by whoever is transmitting, so state must change only on authenticated input.',
        },
        {
          t: 'Because computing the MAC is slow and should be done first to save time',
          why: 'Doing the expensive operation first costs time. The ordering is there because of which data may be trusted, and speed has nothing to do with it.',
        },
        {
          t: 'Because the counter is encrypted and must be decrypted by the MAC',
          why: "A MAC doesn't decrypt anything. The counter is readable in the frame. It isn't trustworthy yet.",
        },
        {
          t: 'The order does not matter as long as both checks are performed',
          why: 'Both checks do reject the forged frame. But one ordering leaves a side effect behind from a frame that was rejected.',
        },
      ],
    },
    {
      q: 'A lock uses challenge–response. Its nonce is `boot_count * 65536 + message_count`, with both values held in RAM. What is the weakness?',
      kind: 'arch',
      choices: [
        {
          t: 'The same nonces are issued again after every power cycle',
          ok: true,
          why: 'A nonce has to be unique for the life of the key. State that resets at power-up makes it repeat, and then recorded responses become valid again.',
        },
        {
          t: 'The nonce is too short: 32 bits can be guessed',
          why: "To prevent replay of old responses, a nonce doesn't need to be secret or unguessable. It needs to be one the verifier has never used before.",
        },
        {
          t: 'The nonce is sent in the clear, so an observer can read it',
          why: 'Challenges are public by design. The security rests on the fact that the response needs the key.',
        },
        {
          t: 'Multiplication by 65536 can overflow',
          why: "The arithmetic isn't the security problem. A value that never overflowed but restarted from zero would be exactly as weak.",
        },
      ],
    },
    {
      q: 'Firmware 3.0 adds authenticated frames (version 2) but still accepts unauthenticated version 1 frames so that old handsets keep working. What is the right description?',
      kind: 'security',
      choices: [
        {
          t: 'A downgrade weakness: anyone can choose to send version 1 frames',
          ok: true,
          why: "The receiver decides how strong the protocol is by what it's willing to accept, and the sender chooses the version. So the product is only as secure as version 1.",
        },
        {
          t: 'Acceptable, because genuine new handsets always use version 2',
          why: 'What genuine handsets send has no bearing on what a third party can send.',
        },
        {
          t: 'Acceptable, provided the version byte is included in the version 2 MAC',
          why: 'That protects version 2 frames from being relabelled. It does nothing about a frame that is version 1 from the start and carries no MAC.',
        },
        {
          t: 'A replay weakness, fixed by adding a counter to version 2',
          why: "A counter in version 2 doesn't constrain a sender who picks the version that has none.",
        },
      ],
    },
    {
      q: 'You are writing the regression test for a counter-based receiver. Which sequence gives the strongest evidence?',
      kind: 'code',
      choices: [
        {
          t: 'Accept a frame; reject it again; reject a forged huge counter; accept the next frame; reset; reject the first',
          ok: true,
          why: 'This sequence covers replay, state changes caused by unauthenticated input, and persistence across a reset. Each step has an expected result you can observe.',
        },
        {
          t: 'One hundred valid frames with increasing counters, sent across two resets, all accepted',
          why: 'That shows the receiver works for honest traffic. A receiver with no freshness check at all would pass it too.',
        },
        {
          t: 'A frame with a wrong tag (reject), then the same frame with the right tag (accept)',
          why: 'That only tests authenticity. A replayed frame carries a correct tag.',
        },
        {
          t: 'The same frame sent twice, with a reset in between, both accepted',
          why: 'A second acceptance after a reset is the failure the test should be detecting. This sequence treats it as the expected result.',
        },
      ],
    },
  ],
} satisfies Lesson;
export const TESTED = { COUNTER, DOOR_FIXED };
