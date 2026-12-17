import { C, code, widget, OWN } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const SELF_CHECK = C`
/* Illustrative fragment. Names are placeholders, not a vendor API. */
extern const uint8_t  __text_start[], __text_end[];   /* from the linker script */
extern const uint8_t  expected_digest[32];            /* written by the build, inside the signed image */

void integrity_task(void *arg)
{
    uint8_t digest[32];

    for (;;) {
        hash_region(__text_start, (size_t)(__text_end - __text_start), digest);
        if (!ct_equal(digest, expected_digest, sizeof digest)) {
            evlog_event(EVT_INTEGRITY_FAIL, 0);        /* record first */
            enter_safe_state();                       /* then fail closed */
        }
        health_report(HEALTH_INTEGRITY_OK);           /* one input to the watchdog decision */
        sleep_ms(CHECK_PERIOD_MS + jitter_ms());
    }
}
`;

export default {
  id: 'def-e-integrity-monitoring',
  title: 'Detecting unauthorised firmware changes and anomalous behaviour',
  minutes: 66,
  summary: `How you find out that a device has been changed: integrity checks at boot and at run time, how measured boot differs from verified boot, what remote attestation proves and what the verifier must already know, the fleet-level signals that reveal a changed device, and the limits of a checker that lives beside the thing it checks.`,
  skills: ['def-e-measured-boot', 'def-e-attestation-concept', 'def-e-fleet-signals', 'def-e-self-check-limits'],
  blocks: [
    `## Why prevention needs detection alongside it

Take a fleet of 4,000 metering gateways. Each one has secure boot, signed updates and a locked debug port, built the way the Embedded Security section describes. Here's a question for the operator: how many of them are running the expected firmware right now?

The operator can't say, and there are three reasons:

- Each gateway reports a version string in its status message, but that string is produced by the firmware being asked about. A modified image would report whatever string it was written to report.
- Secure boot ran on each gateway the last time it reset, which for some was eleven months ago, and it reported its verdict to nobody.
- If one device has a boot ROM option that was never locked, or an image that was changed in RAM after boot, nothing in the system reports it.

Everything those gateways have is a prevention control. Secure boot, signed updates and a locked debug port all answer the question "can an unauthorised change be made?". There's a second question you have to be able to answer as a defender: **"has one been made, and how would I find out?"**

**Detection** is what answers it. It's the set of mechanisms that tell an operator whether a fielded device is still running the released code and behaving as expected. It consists of integrity checks at boot and at run time, attestation to a remote party, and signals computed across a fleet. A product that only has prevention gives you no indication when one of its prevention controls has failed.

## Integrity checking at boot and at run time

*Integrity* here means that the code and the security-relevant data are the ones the manufacturer released. You can check it at two moments, and the two catch different things.

### Checking at boot

Before control passes to a stage, the previous stage computes a digest of it and compares the result with a signed reference. This is the chain of trust from the Secure boot lesson.

It catches a change made to *stored* code: a rewritten flash chip, a corrupted update, a substituted image. It has two strengths. It's anchored in something small and hard to change, and it runs before the code being checked has had any chance to interfere.

It also has a blind interval. A boot-time check says nothing about what happens after it:

- code injected through a memory-safety defect,
- a function pointer overwritten in RAM,
- configuration changed through a management interface,
- flash rewritten while the device stays up for months.

The gap between the moment of checking and the moment the code is used is called a **time-of-check to time-of-use** window. On a device that rarely reboots, that window is most of the device's life.

### Checking at run time

Here a periodic task re-hashes code regions, checks canaries and control-flow invariants, and watches liveness. This shortens the blind interval.

Its weakness is structural: the checker usually runs with the same privileges, in the same address space, as whatever it's checking. We'll come back to that in the section on self-checks below.

| | Boot-time check | Run-time check |
|---|---|---|
| Detects | altered stored image | changes after boot, some classes of live corruption |
| Anchored in | ROM or locked first stage | usually the application itself |
| Blind to | everything after hand-off | anything that can also alter the checker |
| Cost | boot time | CPU time, power, worst-case latency |

## Measured boot and verified boot

The Secure boot lesson taught you **[[Verified boot]]**: each stage checks the next against a signature and *refuses to run it* if the check fails. The decision is made locally, on the device, at that moment. The outcome is binary and, in the simplest designs, nobody records it.

**[[Measured boot]]** does something different. Each stage computes a digest of the next stage (called a *measurement*), **records** it in a place later stages can't rewrite, and then runs the next stage regardless. Nothing is enforced locally. What you get is a record that lets some other party decide later, with full knowledge of what booted.

### Where the measurements are kept

The recording place needs one property: values can be added to it but not replaced. The Trusted Computing Group's TPM specifications provide this with a [[Platform Configuration Register]] (PCR). Firmware can't set a PCR directly. The only operation is *extend*:

\`PCR_new = H(PCR_old || measurement)\`

Here \`H\` is a hash function and \`||\` is concatenation. Let's follow it through a boot. The register starts from a known reset value. The first stage extends it with the bootloader's digest, and then the bootloader extends it with the application's digest. The final value depends on both digests *and their order*.

Could a later stage cover its tracks? It can extend further, but it can't compute its way back to a value that hides an earlier measurement, because that would mean inverting the hash.

Alongside the register, the stages keep an ordinary **event log** listing what was measured. The register value proves that the log hasn't been edited.

### Devices without a TPM

Devices without a TPM can get a related property from the TCG's DICE (Device Identifier Composition Engine) approach. Each boot layer derives a secret for the next layer from two inputs: its own secret, and the measurement of that next layer. A changed layer therefore ends up holding different keys.

The details are in the TCG DICE documents listed in the references. The idea to take from it here is that *identity is derived from what booted*.`,
    {
      t: 'ascii',
      text: `VERIFIED BOOT (enforce locally)            MEASURED BOOT (record, decide elsewhere)

ROM --verify sig--> bootloader             ROM --measure--> [register]  then run bootloader
        | fail: stop                                |
bootloader --verify sig--> app             bootloader --measure--> [register]  then run app
        | fail: stop                                |
       app runs                                    app runs; register = H(H(0 || m_bl) || m_app)

Question answered:                          Question answered:
"May this code run here?"                   "What code ran here?"  (to whoever can read
                                             the register with proof it is genuine)`,
      caption:
        'The two work together. Many products verify the early stages and measure them as well, so that a remote party can tell which of several validly signed versions is running.',
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'Verify, measure, or both?',
      md: `**Verified boot alone** suits a device that has to protect itself with no network, because it refuses bad code even when nobody is watching. The price is that it tells the operator nothing. It also accepts every image the key ever signed, including old vulnerable ones, unless anti-rollback is enforced.

**Measured boot alone** never blocks anything, so it never bricks a device over a bad reference value. It also lets a server apply a policy that changes over time ("version 2.3 is no longer acceptable"). It's only useful if someone really does collect and evaluate the measurements, and it needs a protected place to keep them.

**Both** is the usual answer for a connected fleet. You get enforcement for the case where the device is alone, and evidence for the operator. The cost is the protected measurement store, plus the server-side work of keeping reference values current.

For a small MCU with neither a TPM nor an isolated execution environment, verified boot plus honest fleet telemetry and good logging may be the proportionate choice. If you go that way, say in the threat model what it leaves undetected.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'A gateway last rebooted eleven months ago. Three months ago, its application flash was rewritten while it stayed up. When does the boot-time check report the change?',
          kind: 'concept',
          choices: [
            {
              t: 'Within the hour, since secure boot re-verifies the stored image hourly',
              why: `A boot-time check runs when a stage is about to be started, which happens at boot. Between boots it isn't running at all, and that gap is the time-of-check to time-of-use window.`,
            },
            {
              t: 'At the next reset, whenever that happens',
              ok: true,
              why: `The check runs only when the next stage is about to start. Until the gateway resets, the rewritten image sits in flash unexamined, which is why a run-time check or the fleet server has to cover the months in between.`,
            },
            {
              t: 'Immediately, because the write itself triggers a fresh verification',
              why: `Verification is a step in the boot sequence. It doesn't watch flash writes, so nothing runs it when the image is changed.`,
            },
            {
              t: 'Never, because a boot-time check covers the bootloader and nothing else',
              why: `In a chain of trust each stage checks the next one, so the application is checked too. The question is when that check runs.`,
            },
          ],
        },
        {
          q: 'A device has measured boot only, with no verification step. It is given a modified application. What happens at its next boot?',
          kind: 'arch',
          choices: [
            {
              t: 'Boot stops at the application, because its digest does not match',
              why: `Stopping on a mismatch is what verified boot does. A measuring stage records the digest and runs the next stage regardless.`,
            },
            {
              t: 'It runs, and the register ends at a value no release produces',
              ok: true,
              why: `The changed digest is extended into the register like any other, so the final value differs from the one every accepted release gives. A Verifier that receives it can see that.`,
            },
            {
              t: 'The bootloader overwrites the record, so the register stays as before',
              why: `The register offers no overwrite, only extend. That's exactly what stops a later stage from hiding an earlier measurement.`,
            },
            {
              t: 'The register keeps its old value, as only changed stages get measured',
              why: `Every stage is measured on every boot. A changed stage gives a different digest, and that moves the register to a different final value.`,
            },
          ],
        },
      ],
    },
    widget(
      'secure-boot-chain',
      { platform: 'generic' },
      `You've seen this in Embedded Security. This time there's a new question. Tamper with a stage and note where boot stops. Then roll back to an older signed version with anti-rollback off, and boot succeeds. Verified boot can't tell you that happened. Which record, held where, would?`,
    ),
    `## Remote attestation, at concept level

Measured boot leaves a record on the device. The next problem is getting that record to someone who can judge it, in a form they have reason to believe. [[Remote attestation]] is the procedure for that: the device proves to another party what state it's in.

The IETF's *Remote ATtestation procedureS (RATS) Architecture* (RFC 9334) gives the roles standard names, and it's worth using them:

- The **Attester** is the device. It produces **Evidence**: its measurements, signed.
- The **Verifier** appraises the Evidence against what it expects and issues an **Attestation Result**.
- The **Relying Party** is whoever uses the result to make a decision, for example a fleet server deciding whether to release credentials or data to the device.

Three ingredients make the Evidence worth believing.

### A device-unique key that the measured software can't use freely

The Evidence is signed with a key that belongs to this one device and is held by its root of trust: a TPM, a secure element, a ROM-level service or an isolated secure world.

Why does it matter who can use the key? If application code could sign arbitrary statements with it, a modified application would sign a false report. So the whole scheme rests on two things. The signing component has to be more trustworthy than the code it reports on, and it has to sign only the measurements it really holds.

### Freshness

Without freshness, an attacker records one good response and replays it for ever, the same way as in the Replay lesson.

The simplest mechanism is a [[Nonce]], a value used once, chosen by the Verifier and included in the signed Evidence. RFC 9334 also discusses timestamps and epoch identifiers for cases where a round trip isn't possible.

### Things the Verifier must already know

Evidence is a signed list of digests. By itself it means nothing. To reach a conclusion, the Verifier needs three things it already holds:

- **Endorsements:** assurance from the manufacturer that this public key belongs to a genuine device whose root of trust behaves as specified. In practice that's a certificate chain to a manufacturer CA, recorded at provisioning.
- **[[Reference value]]s:** the digests of every component of every release it's prepared to accept. These come out of the build pipeline, which is one reason reproducible builds and release manifests (Firmware Engineering) matter to security.
- **An appraisal policy:** which combinations are acceptable today. A release with a known vulnerability is genuine and still unacceptable.

The diagram below puts the pieces in order.`,
    {
      t: 'ascii',
      text: `   Verifier / fleet server                         Attester / device
   -----------------------                         -----------------
   knows: device public key (endorsed),            holds: device-unique key in its
          reference values, policy                        root of trust; measurements

   1. choose fresh nonce N  -------------------->
                                                   2. root of trust signs
                                                      { measurements, N } with device key
                            <--------------------  3. Evidence (+ measurement log)
   4. check signature with the endorsed key
   5. check N is the one just sent
   6. recompute register value from the log;
      compare each entry with reference values
   7. apply policy -> Attestation Result
          |
          v
   Relying party: grant, restrict or quarantine`,
      caption: `Attestation at concept level, using the role names of RFC 9334. Message formats, key hierarchies and token encodings are defined in the TCG and IETF documents in the references, and they aren't reproduced here.`,
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Treating a self-reported version string as attestation',
      md: `A status message containing \`"fw": "2.4.1"\` over TLS proves that *something holding the device's TLS key says* it is 2.4.1. If the application holds that key, a modified application says the same thing.

That doesn't make the string worthless. It's still useful as telemetry, because careless or accidental changes show up in it, and it's where most fleets start. But write it in the threat model as what it is: a claim by the software about itself.

Attestation asks for more. The statement has to come from a component the reporting software can't impersonate, and it has to cover measurements that software can't rewrite.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'Evidence from a gateway is signed by an endorsed device key, carries the nonce the Verifier just sent, and lists the digests of release 3.1.4. Last month the appraisal policy retired 3.1.4. What should the Attestation Result say?',
          kind: 'security',
          choices: [
            {
              t: 'Pass, because the signature and the nonce both check out',
              why: `Those two checks show which device made the statement and that it is fresh. The digests in it still have to meet today's policy.`,
            },
            {
              t: 'Forged, because a retired release cannot produce valid Evidence',
              why: `An old release is still genuine code, and the root of trust signs whatever was measured. Valid Evidence of an unacceptable state is the expected result here.`,
            },
            {
              t: 'A genuine device running software the policy no longer accepts',
              ok: true,
              why: `Genuine and acceptable are separate questions. The Relying Party can then restrict the device and arrange an update, instead of treating it as a fake.`,
            },
            {
              t: 'Undecided until the application reports its own version string',
              why: `A version string is a claim by the software about itself. It adds nothing to signed measurements that already name the release.`,
            },
          ],
        },
      ],
    },
    `### What attestation doesn't tell you

Attestation has limits, and you should know them before you rely on a good result:

- It reports what was **measured**, normally at boot. Code injected into RAM afterwards isn't in the measurements unless something measures again.
- It can't be better than its **root of trust**. If the first measuring stage can be replaced, it can measure lies.
- It says nothing about **hardware** changes. An added interposer on a bus or a swapped sensor is invisible to software digests (the physical tampering lesson covers those).
- A good result is a statement about one moment. Policy decides how long it's honoured.

## Fleet-level signals

A single device is a poor judge of whether it's behaving strangely, because it has only itself to compare with. An operator with a fleet is in a better position. They have thousands of nominally identical devices, and they can ask which ones differ from the rest or from their own past.

None of the signals below needs a TPM. They need the telemetry and log export from the previous lesson, and a server that keeps history.

| Signal | What it can indicate | Benign explanations to rule out |
|---|---|---|
| **Firmware version or image hash not in the release list** | modified or unknown image | development build shipped by mistake; manifest not updated |
| **Version older than the device previously reported** | rollback to a vulnerable release | authorised field downgrade; restored spare unit |
| **Reset rate rises, or reset-cause mix changes** | crashing injected code, fault-injection attempts, resource exhaustion | failing power supply, a bad release, temperature |
| **New network destination, port or protocol** | data being sent elsewhere; command channel | DNS or CDN change, new feature, misconfiguration |
| **Message timing changes** (interval, latency, size) | extra work being done, relaying through another host | congestion, signal quality, retries |
| **Power or duty-cycle anomaly** (battery drains faster, radio on longer) | additional activity | ageing battery, poor coverage |
| **A counter moves backwards** (log sequence number, boot counter, message counter, anti-rollback version) | restored old flash image, cloned device, replaced board | authorised repair with re-provisioning |
| **Two sessions with one device identity** | cloned credentials | reconnection race after a link drop |
| **Silence** | device disabled or redirected | outage, maintenance |

Counters are worth a closer look. Take a value that's designed only to increase, and have an independent server remember it. You now have a rollback and clone detector that costs a few bytes. If the server last saw log sequence number 4,416 and the device now presents 3,900, something replaced the device's state, whatever the device says about itself.

### The server needs a baseline

To use these signals, the server needs a **baseline**, which is a record of what normal looks like. For each device and for the fleet, that means the expected version set, the typical reset rate, the list of permitted destinations and the normal message timing.

Destinations are the easiest case, because an embedded device usually has a short, fixed list of peers. That makes an **allowlist** at the gateway or firewall practical. Any destination that isn't on the list is blocked, and it also raises an alert. That's far stronger than trying to recognise bad destinations.

## Run-time self-checks and their limits

So far the checking has been done at boot or by the server. A device can also apply some mechanisms to itself while it's running:

- **Periodic hash of code regions.** A low-priority task re-computes a digest over flash regions that should never change and compares it with a reference inside the signed image.
- **Canaries.** These are known values placed where corruption would overwrite them: at stack limits (the [[Stack canary]] from the buffer-overflow lesson, and the RTOS stack-overflow checks from the RTOS section), between heap blocks, and around critical structures.
- **Control-flow and stack checks.** These are checks, supported by the compiler or the hardware, that returns and indirect calls go where they should. Whether you have them depends on the architecture and toolchain. For example, Armv8.1-M defines pointer authentication and branch target identification extensions that only some cores implement. Check the core's reference manual and the compiler documentation instead of assuming.
- **Redundant state checks.** Security-critical variables are stored with a complement or checksum and re-validated before use, as in the fault-injection lesson.
- **Watchdog as a liveness monitor.** The [[Watchdog]] resets the device if it isn't serviced. Used well, it's serviced only when a supervisor has received recent health reports from every critical task, including the integrity task. Then "alive" means "all the checks are still running", which is a much stronger statement than "the idle loop still spins".

The listing shows the shape of the first item, with the watchdog arrangement from the last one.`,
    code(SELF_CHECK, 'pseudo', {
      caption: `The shape of a periodic code-integrity task. It's illustrative only: it hasn't been compiled, and every function name is a placeholder.`,
      explain: [
        {
          lines: '2-3',
          md: 'The region bounds come from linker symbols. The reference digest must itself be covered by the image signature. Otherwise someone who changes both the code and the reference defeats the check.',
        },
        {
          lines: '10',
          md: 'Hashing a megabyte of flash takes tens to hundreds of milliseconds on a small MCU without a hardware hash accelerator. Do it in slices at low priority so that real-time deadlines still hold, and measure the worst case on your target.',
        },
        {
          lines: '12-13',
          md: 'Record first, then act. If the device reset first, the reason would be lost and the fleet would see only an unexplained reset.',
        },
        {
          lines: '15',
          md: `The task reports health and leaves servicing the watchdog to the supervisor. If this task is stopped or starved, the supervisor stops feeding the watchdog.`,
        },
        {
          lines: '16',
          md: `A fixed period tells an attacker exactly how long a temporary change can stay in place unnoticed. Jitter makes that window uncertain, but it doesn't close it.`,
        },
      ],
    }),
    {
      t: 'worked',
      title: 'Slicing a code hash so it never delays real-time work',
      problem: `You're adding the integrity task to a controller. Suppose that on your own bench, on the real target, hashing **1 MiB** of flash took **250 ms** with no hardware accelerator. The application region is **768 KiB**. The timing analysis says the integrity task may hold the CPU for at most **2 ms** at a time, and a full pass should finish within the **60 s** check period. Choose a slice size and a slice interval, then decide how to switch the check on safely.`,
      steps: [
        {
          ask: 'How many bytes per millisecond does the hash process?',
          md: `1 MiB = 1,048,576 bytes. 1,048,576 ÷ 250 ms ≈ **4,194 bytes/ms**.`,
        },
        {
          ask: 'What is the largest convenient slice that fits in 2 ms?',
          md: `2 ms × 4,194 bytes/ms ≈ 8,389 bytes. Round down to a power of two: **8 KiB** (8,192 bytes), which takes 8,192 ÷ 4,194 ≈ **1.95 ms**. Rounding down leaves a little margin under the 2 ms limit.`,
        },
        {
          ask: 'How many slices make a pass, and what interval meets the 60 s period?',
          md: `768 KiB ÷ 8 KiB = **96** slices. One slice every 500 ms gives a pass of 96 × 0.5 s = **48 s**, inside the 60 s period with room for jitter. The CPU share is 1.95 ms ÷ 500 ms ≈ **0.39%**.`,
        },
        {
          ask: 'What must you measure before trusting these numbers?',
          md: `The worst case, not the average: the time of one slice with caches cold and interrupts running, and the deadlines of the real-time tasks while the integrity task is active under peak load. The 250 ms figure came from one bench run; the margin under 2 ms is only about 0.05 ms, so measure it on the target before you rely on it.`,
        },
        {
          ask: 'How do you turn the check on without risking healthy units?',
          md: `In stages. First ship it in a **report-only** form that records a mismatch in the log but doesn't enter the safe state. Run that on development units and then a few field units for long enough to cover their normal operation. Only when no healthy unit has reported a mismatch do you enable the fail-closed action, again on a few units first, with the previous release kept as the way back.`,
        },
      ],
      takeaway: `Size the slice from the measured hash rate and the CPU budget (8 KiB in 1.95 ms here), check that slices × interval fits the check period (96 × 0.5 s = 48 s), and enable the fail-closed response only after a report-only stage has shown no false mismatches.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'A monitor that resets healthy devices',
      md: `A fail-closed integrity check is only as good as its reference and its region bounds. If the hashed range includes anything that legitimately changes, or the build forgot to regenerate the reference digest, every unit that receives the release finds a "mismatch", enters its safe state, and may keep doing so after each reset. A supervisor whose health deadline is too tight does the same thing more slowly: it resets units that are healthy but busy at peak load.

Before you enable either on a fleet, check that the reference is produced by the build and covered by the signature, measure task timing at worst-case load on the target, and confirm the recovery path on a development unit by forcing a mismatch on purpose. Start in report-only form, roll out to a few units at a time, and keep the previous release available to roll back to.`,
    },
    `### The same-domain problem

Every item in that list has one limit in common: **the checker runs in the same protection domain as the thing it checks.** Think about what that allows. An attacker who has achieved arbitrary code execution in the application can:

- patch the comparison or the reference digest;
- stop or starve the checking task while continuing to send health reports;
- keep the flash unchanged and live entirely in RAM, which the code hash never looks at;
- restore the original bytes shortly before a predictable check and reinstate the change after it.

Self-checks still have a purpose. They detect accidental corruption (bit errors, failed partial updates, stray writes). They catch attacks that don't achieve full control. And they force a capable attacker to do extra, fragile work. When you describe them in the design, say that they raise cost and catch faults. Don't describe them as proof of integrity.

To do better, you have to move the checker **out of the domain**. There are three places it can go:

- **Privilege separation on the same chip.** An MPU-enforced supervisor (the MPU lesson) or a TrustZone-M secure-world service that the application can't modify and that can read application memory.
- **A separate chip.** A security MCU, secure element or external windowed watchdog that expects a correctly computed response to a changing challenge within a time window, and holds the device in reset or cuts a power rail otherwise.
- **A separate machine.** The fleet server, through attestation and the signals above. This is the only checker a device compromise can't reach at all, which is why export and telemetry matter more than any on-device check.

NIST SP 800-193, *Platform Firmware Resiliency Guidelines*, organises the same ideas as three capabilities (protection, detection and recovery), each anchored in a root of trust. It's written for larger platforms, but the structure transfers.`,
    {
      t: 'figure',
      caption:
        "Where an integrity checker can live, from inside the application outwards. Code that takes over the application can patch, stop or starve a checker in its own domain; each step outwards puts the checker further out of that code's reach.",
      svg: `<svg viewBox="0 0 700 260" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs>
    <marker id="def-e-l2-domain-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
      <path d="M0,0 L10,5 L0,10 z" fill="currentColor"/>
    </marker>
  </defs>
  <line x1="20" y1="40" x2="680" y2="40" stroke="currentColor" marker-end="url(#def-e-l2-domain-arrow)"/>
  <text x="350" y="30" text-anchor="middle" fill="var(--muted)">further from the application's protection domain</text>
  <rect x="10" y="60" width="160" height="100" rx="4" fill="var(--bad-soft)" stroke="currentColor"/>
  <text x="90" y="88" text-anchor="middle">checker task in</text>
  <text x="90" y="110" text-anchor="middle">the application</text>
  <text x="90" y="140" text-anchor="middle" fill="var(--muted)">same domain</text>
  <rect x="183" y="60" width="160" height="100" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="263" y="88" text-anchor="middle">MPU supervisor or</text>
  <text x="263" y="110" text-anchor="middle" font-size="13">secure-world service</text>
  <text x="263" y="140" text-anchor="middle" fill="var(--muted)">same chip</text>
  <rect x="356" y="60" width="160" height="100" rx="4" fill="var(--surface)" stroke="currentColor"/>
  <text x="436" y="88" text-anchor="middle">security MCU or</text>
  <text x="436" y="110" text-anchor="middle">external watchdog</text>
  <text x="436" y="140" text-anchor="middle" fill="var(--muted)">separate chip</text>
  <rect x="529" y="60" width="160" height="100" rx="4" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="609" y="88" text-anchor="middle">fleet server</text>
  <text x="609" y="110" text-anchor="middle">attestation, signals</text>
  <text x="609" y="140" text-anchor="middle" fill="var(--muted)">separate machine</text>
  <text x="10" y="196">Left: a compromised application can patch, stop or starve the checker.</text>
  <text x="10" y="220">Middle: the application can no longer modify the checker, or its silence is noticed.</text>
  <text x="10" y="244">Right: the only checker that a device compromise can't reach at all.</text>
</svg>`,
    },
    {
      t: 'predict',
      q: 'A device hashes its application flash every 60 seconds and resets into a recovery image on mismatch. An attacker exploits a parsing defect and gains code execution in the application. Their code lives only in RAM; flash is untouched. What does the periodic hash report?',
      choices: [
        {
          t: 'No mismatch, because the region being hashed has not changed',
          ok: true,
          why: `The check answers the question it was asked: is the flash image intact? It is. Injected code in RAM, hijacked return addresses and altered data are all outside what a code-region hash observes.`,
        },
        {
          t: 'A mismatch within 60 seconds, because any compromise changes the code that is running',
          why: `What gets hashed is the code that is *stored*. Execution can be redirected to bytes somewhere else without altering a single stored byte.`,
        },
        {
          t: 'A mismatch, because the hash covers the whole address space including RAM',
          why: `RAM contents change all the time in normal operation, so a fixed reference digest over RAM could never match, even on a healthy device.`,
        },
        {
          t: 'A mismatch only if the attacker forgets to disable the watchdog first',
          why: `The watchdog observes whether it's being serviced. It can't see what the hash task computes or where the processor is executing.`,
        },
      ],
      reveal: `Each detector has a defined field of view. A monitoring design lists, for every check, what it observes and what it can't. Without that list you have a collection of mechanisms and no idea what falls between them.

Here, the detectors that cover what the hash misses are a fault-handler record (many injection attempts crash first), a stack canary, fleet signals such as a new network destination, and attestation after the next reboot.`,
    },
    `## Worked example: reading a fleet report

Let's read a report the way an operator would. A fleet server holds, for each gateway, the last telemetry record and the stored history. The release list says the only accepted application is 3.2.0 with digest ending \`…a91c\`. Five devices stand out in the current report:

| Unit | Reported version | Image digest (from attestation) | Resets, last 7 days (fleet median 0) | Log seq (previous → now) | Destinations seen at site firewall |
|---|---|---|---|---|---|
| G-0112 | 3.2.0 | …a91c | 0 | 880 → 902 | fleet server |
| G-0340 | 3.2.0 | …a91c | 31, all BROWNOUT | 1,204 → 1,290 | fleet server |
| G-0711 | 3.1.4 | …5e02 (in archive: release 3.1.4) | 1, SOFTWARE | 2,051 → 2,077 | fleet server |
| G-0907 | 3.2.0 | …a91c | 0 | 3,310 → 1,150 | fleet server |
| G-1288 | 3.2.0 | (no attestation; self-reported only) | 6, WATCHDOG | 640 → 705 | fleet server, and one unlisted address |

We'll take them one row at a time:

- **G-0112** is the baseline: the expected digest, no resets, and a sequence number that's advancing.
- **G-0340** has the right code and a problem that looks like hardware. Thirty-one brown-outs is a power-supply question first. It stays on the list because repeated brown-outs are also what supply glitching produces. The site, and who has physical access to it, decide which one you're looking at.
- **G-0711** runs a genuine but older release, so verified boot was satisfied. The questions are who installed it, through which interface, and whether 3.1.4 has a known weakness that explains why someone would want it. Its log should contain the update records.
- **G-0907** has a sequence number that went backwards by more than two thousand. Whatever its digest says now, its state was replaced: a restored flash image, a swapped board or a clone. The attested digest and the counter are answering different questions, and you need both answers.
- **G-1288** has the weakest evidence and the most worrying pattern: watchdog resets, an unlisted destination, and only a self-reported version to say that all is well.

None of these is a confirmed compromise yet. Each is a reason to look, and each has a different first question.

## False positives and what to do with an alert

Detectors are tuned on fleets where almost every device is healthy, so most alerts will be wrong. It's worth doing the arithmetic on that now, before you discover the alert volume in production.`,
    {
      t: 'exercise',
      prompt: `A fleet has 20,000 devices. A reset-rate detector flags a healthy device with probability 0.5% on any given day. Suppose that on one day 5 devices are actually compromised and the detector flags 4 of them.

How many **healthy** devices does the detector flag that day? Then work out what fraction of all that day's alerts are real, and decide what that means for how alerts should be handled.`,
      hints: [
        `Almost all of the 20,000 devices are healthy. What is 0.5% of 19,995?`,
        `Total alerts = false alerts + the 4 true ones. The fraction that are real is 4 divided by that total.`,
        `If roughly one alert in twenty-five is real, what should an alert trigger automatically, and what should wait for a second signal or a person?`,
      ],
      answer: { type: 'number', value: 100, tol: 1 },
      solution: `Start with the healthy devices. Take the 5 compromised ones away from 20,000 and there are 19,995 of them, and each is flagged with probability 0.5%, so the false alerts come to 0.005 × 19,995 ≈ **100**.

Add the 4 real ones and the total is about 104 alerts. Only 4 of those are real, so about **3.8%** of the day's alerts are true.

A detector that is "99.5% accurate" on healthy devices still produces twenty-five false alarms for each real one. The reason is that healthy devices outnumber compromised ones four thousand to one. That has consequences for the design:

- **Do not attach a destructive automatic action to a single noisy signal.** Automatically wiping or disabling 100 healthy devices a day is an outage you built yourself, and an attacker who learns the trigger can cause it deliberately.
- **Combine independent signals.** A reset-rate alert together with an unlisted destination or a backwards counter is far rarer on a healthy device than either one alone.
- **Scale the response to confidence** (next section).
- **Measure and tune.** Record how each alert was resolved, so that the false-positive rate is a known number that goes down.`,
    },
    `### Handling an alert

Given that most alerts are false, here's the order to work in when one arrives:

1. **Preserve first.** Have the server pull and store the device's log and telemetry history before anything is changed. The next lesson treats evidence in detail.
2. **Triage against benign causes.** Check the release calendar, site maintenance records, and known power or network problems. Check too whether a batch of devices changed together, because a fleet-wide change usually points at your own release or infrastructure.
3. **Corroborate.** Look for a second, independent signal. Ask the device to attest. Compare it with its neighbours on the same site.
4. **Respond in proportion.** At low confidence, watch more closely and increase reporting. At medium confidence, restrict what the device is allowed to do. For example, accept its data but stop sending it commands or credentials. At high confidence, isolate it and start the incident procedure.
5. **Close the loop.** Record the outcome. A false positive becomes a tuning change. A true positive becomes an incident and, later, a new detection rule.

One rule decides what can be automated. Reversible actions (quarantine, reduced privileges) can be automated at lower confidence than irreversible ones (wipe, key revocation).`,
    {
      t: 'figure',
      caption:
        'Responding in proportion to confidence, as in step 4. Each step up needs more corroborating evidence, and the irreversible actions sit outside the ladder until the evidence and a person decide on them.',
      svg: `<svg viewBox="0 0 700 280" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs>
    <marker id="def-e-l2-ladder-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
      <path d="M0,0 L10,5 L0,10 z" fill="currentColor"/>
    </marker>
  </defs>
  <line x1="20" y1="40" x2="460" y2="40" stroke="currentColor" marker-end="url(#def-e-l2-ladder-arrow)"/>
  <text x="20" y="28" fill="var(--muted)">confidence rises with corroborating signals</text>
  <rect x="20" y="160" width="140" height="70" rx="4" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="90" y="186" text-anchor="middle">low</text>
  <text x="90" y="210" text-anchor="middle">watch closely</text>
  <rect x="170" y="110" width="140" height="120" rx="4" fill="var(--warn-soft)" stroke="currentColor"/>
  <text x="240" y="136" text-anchor="middle">medium</text>
  <text x="240" y="160" text-anchor="middle">restrict: data</text>
  <text x="240" y="182" text-anchor="middle">in, but no</text>
  <text x="240" y="204" text-anchor="middle">commands out</text>
  <rect x="320" y="60" width="140" height="170" rx="4" fill="var(--bad-soft)" stroke="currentColor"/>
  <text x="390" y="86" text-anchor="middle">high</text>
  <text x="390" y="110" text-anchor="middle">isolate, start</text>
  <text x="390" y="132" text-anchor="middle">the incident</text>
  <text x="390" y="154" text-anchor="middle">procedure</text>
  <text x="240" y="256" text-anchor="middle">reversible: can be automated</text>
  <rect x="490" y="60" width="190" height="170" rx="4" fill="var(--sunk)" stroke="currentColor" stroke-dasharray="5 3"/>
  <text x="585" y="86" text-anchor="middle">irreversible</text>
  <text x="585" y="114" text-anchor="middle">wipe, revoke keys</text>
  <text x="585" y="150" text-anchor="middle">only after</text>
  <text x="585" y="172" text-anchor="middle">corroboration and</text>
  <text x="585" y="194" text-anchor="middle">a person's decision</text>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'On the same morning, twelve gateways at one site raise reset-rate alerts. No other signal agrees, and the rest of the fleet is quiet. Which response fits the evidence?',
          kind: 'security',
          choices: [
            {
              t: 'Quarantine all twelve at once and revoke every one of their device keys',
              why: `Key revocation is irreversible, and one weak signal shared by a whole site is the pattern a local cause produces. You'd be paying for new keys and an outage on little evidence.`,
            },
            {
              t: 'Check site power and maintenance records, and watch more closely',
              ok: true,
              why: `A batch changing together points first at something they share: the site's supply, a maintenance visit, a release. Closer watching is reversible and keeps the evidence while you look for a second signal.`,
            },
            {
              t: 'Wipe and re-provision the unit with the most resets, as a precaution',
              why: `Wiping destroys the evidence on the unit most likely to explain the pattern, and a single uncorroborated signal doesn't justify an irreversible step.`,
            },
            {
              t: 'Close the alerts, since a reset-rate signal alone is always benign',
              why: `Resets can also come from crashing injected code or fault-injection attempts. A lone signal calls for a cheap look, not for being dismissed.`,
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: 'Combining two detectors before automating a response',
      problem: `The fleet from the exercise has **20,000** gateways. The reset-rate detector flags a healthy device with probability **0.5%** per day. A second detector, an unlisted destination seen at the site firewall, flagged healthy devices on **0.1%** of device-days when it was replayed over a month of healthy fleet history. Assume for now that the two are independent on healthy devices. Design which response each alert pattern triggers automatically, and how you switch the automation on.`,
      steps: [
        {
          ask: 'How many false alerts per day does each detector produce on its own?',
          md: `With 5 devices compromised there are 19,995 healthy ones. Reset rate: 0.005 × 19,995 ≈ **100** a day. Unlisted destination: 0.001 × 19,995 ≈ **20** a day. Neither is rare enough to justify an automatic restriction by itself.`,
        },
        {
          ask: 'How often do both fire on the same healthy device?',
          md: `If they are independent, 0.005 × 0.001 = 0.000005 per device-day, and 0.000005 × 19,995 ≈ **0.1** a day: about one false joint alert every **10 days**.`,
        },
        {
          ask: 'Which actions can each pattern trigger without a person?',
          md: `One signal alone: closer watching and more reporting, both reversible. Both together: automatic **restriction** (accept the device's data, stop sending it commands and credentials) and a page to a person. Wipe and key revocation are never automatic; a person decides them after corroboration.`,
        },
        {
          ask: 'When could the independence assumption fail, and what limits the damage?',
          md: `When one cause drives both signals on many devices at once, such as a bad release that crashes and also contacts a new host, or a CDN change. Then the joint alert fires fleet-wide. So cap the automatic rule: if more than a handful of devices trip it within an hour, stop restricting and page a person, because a batch changing together usually points at your own release or infrastructure.`,
        },
        {
          ask: 'How do you switch the rule on?',
          md: `Replay it in report-only form over a month of healthy history and count the joint alerts against the estimate of about 3 a month. Then enable automatic restriction for one site, test that lifting a restriction works, and widen it site by site.`,
        },
      ],
      takeaway: `Two independent signals multiply their false-positive rates (100 and 20 a day become about 0.1 a day here), which is what makes a reversible automatic step affordable. Cap the automation, because a shared cause breaks the independence on many devices at once.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Automated responses that take the fleet offline',
      md: `An automatic response is a change pushed to devices in service, and a shared cause can trigger it on all of them at once: your own release, a DNS or CDN change, a site power problem. If the action cuts devices off from the server, it may also cut them off from the fix.

Keep automatic actions reversible, cap how many devices one rule may act on in a given period, and test the undo before you rely on it. Make sure a restricted device can still be reached for the update or recovery that will repair it. Introduce each new rule in report-only form, then on one site, then more widely.`,
    },
    {
      t: 'callout',
      kind: 'security',
      md:
        OWN +
        ` Fleet monitoring concerns devices and networks you operate. The worked example's device names and digests are invented.`,
    },
    `## Verifying that detection works

A detector you've never triggered on purpose is an untested one. These are the checks to run:

- **Seed each condition on a test device you own** and confirm the alert. Install an older signed release. Restore an old flash image so that counters go backwards. Add an outbound connection to an unlisted address. Hold a task so the watchdog fires. Flip a byte in a code region of a development unit.
- **Measure time to detect** for each one, from the change to the alert reaching a person.
- **Run the detectors against a month of healthy fleet history** and count the alerts. That gives you an estimate of the false-positive rate before you switch them on.
- **Test the checker's own failure.** Stop the integrity task: does the watchdog fire? Block telemetry: is the silence reported?
- **Review reference values as part of release.** A release isn't complete until its digests are in the Verifier's accepted set and the retired versions are out.

## A harder problem: detection on a water meter with almost no downlink

Here's a design problem to work through. You're given a fleet of battery-powered water meters in which modified meter firmware must be detected. The meters use a small MCU with no TPM, no TrustZone and an MPU that the current firmware doesn't configure. They wake once an hour, transmit a 24-byte reading over a low-power wide-area network with almost no downlink capacity, and are expected to last 12 years on one cell. Secure boot is in place.

Propose a detection design within these limits. Your design should state:

- what the meter itself checks, and when;
- what fits in the uplink that would let the server notice a rollback, a clone or a restored image;
- how freshness can be obtained when the server can rarely send a nonce (RFC 9334's discussion of freshness is the place to look);
- which signals are computed on the server from data the meter already sends;
- which class of attack remains undetected.

Then estimate the energy cost of your on-device checks as a fraction of the hourly wake budget, and say how you would measure it.`,
    {
      t: 'callout',
      kind: 'safe',
      title: 'Seeding detector tests without confusing the real fleet',
      md: `The seeded conditions in "Verifying that detection works" look exactly like an attack to the server. Restore an old flash image on a test device that shares an identity with a unit in service, and the server records a backwards counter against that real unit; the operators may then contain a healthy device.

Give test devices identities of their own that the server knows are test units, or run the tests against a staging server. Tell whoever handles alerts before you start. Before a test that changes versions, check whether it would raise your product's anti-rollback floor and whether that floor can ever be lowered again on the unit, and keep a known-good image and a working recovery path for every unit you seed.`,
    },
    {
      t: 'refs',
      items: [
        {
          title: 'RFC 9334: Remote ATtestation procedureS (RATS) Architecture',
          url: 'https://www.rfc-editor.org/rfc/rfc9334',
          note: 'Roles, Evidence, Endorsements, Reference Values, Attestation Results and freshness.',
        },
        {
          title: 'Trusted Computing Group: TPM 2.0 Library Specification',
          url: 'https://trustedcomputinggroup.org/',
          note: 'Platform Configuration Registers, the extend operation and quotes.',
        },
        {
          title:
            'Trusted Computing Group: DICE (Device Identifier Composition Engine) specifications, including "Hardware Requirements for a Device Identifier Composition Engine" and "DICE Layering Architecture"',
          url: 'https://trustedcomputinggroup.org/',
          note: 'Measurement-derived identity for devices without a TPM.',
        },
        {
          title: 'IETF RATS working group documents, including "The Entity Attestation Token (EAT)"',
          url: 'https://datatracker.ietf.org/wg/rats/documents/',
          note: 'Token formats for conveying Evidence and results.',
        },
        {
          title: 'NIST SP 800-193: Platform Firmware Resiliency Guidelines',
          url: 'https://csrc.nist.gov/publications/sp800',
          note: 'Protection, detection and recovery, each anchored in a root of trust.',
        },
        {
          title: 'Arm: Platform Security Architecture (PSA) Certified resources, including the PSA attestation API',
          url: 'https://www.psacertified.org/',
          note: 'Initial attestation service on Arm-based MCUs.',
        },
        {
          title: 'MITRE EMB3D Threat Model',
          url: 'https://emb3d.mitre.org/',
          note: 'Device-level threats and mitigations, useful for deciding what to monitor.',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A device has verified boot only. An operator wants to know which of three validly signed releases each unit is running, without trusting the application to say. What is missing?',
      kind: 'arch',
      choices: [
        {
          t: 'A protected record of what was booted, reportable by the root of trust',
          ok: true,
          why: `Verified boot accepts or refuses, and it keeps no evidence either way. To tell the releases apart, a remote party needs a measurement kept in a store that later stages can't rewrite, signed by a key the application can't use.`,
        },
        {
          t: 'A stronger signature algorithm, because the current one cannot distinguish versions',
          why: `All three releases verify correctly under any algorithm, so a stronger check changes nothing. What's missing is that the outcome isn't recorded or reported.`,
        },
        {
          t: 'Flash encryption, because it prevents any image other than the newest from being stored',
          why: `Encryption protects the confidentiality of stored code. An older signed image can still be stored and booted, the same as before.`,
        },
        {
          t: 'A longer version string in the status message, so that the three releases are easy to tell apart',
          why: `Any string in a status message is written by the application you're asking about, so making it longer doesn't make it any more trustworthy.`,
        },
      ],
    },
    {
      q: 'A measurement register starts at a known value and is extended first with digest `A`, then with digest `B`. Which statement is correct?',
      kind: 'concept',
      choices: [
        {
          t: 'Extending with `B` then `A` would give a different final value',
          ok: true,
          why: `Each extend hashes the previous register value together with the new measurement. So the result depends on the order the measurements arrived in, as well as on which measurements they were.`,
        },
        {
          t: 'The final value is the XOR of `A` and `B`, so the order does not matter',
          why: `If the combination didn't depend on order, a later stage could cancel an earlier measurement. Extend uses a hash over the old value and the new one.`,
        },
        {
          t: 'A later stage can restore the register to its state before `A` by extending with `A` again',
          why: `Extending again hashes the current value with the input one more time, which moves the register further on. To undo a step you would need a preimage of the hash.`,
        },
        {
          t: 'The register holds only `B`, because each extend overwrites the previous content',
          why: `Overwriting is the one operation the register doesn't offer. The new value is always computed from the old one.`,
        },
      ],
    },
    {
      q: 'In an attestation exchange, the Verifier sends a random value that the device must include in its signed Evidence. Which attack does this address?',
      kind: 'security',
      choices: [
        {
          t: 'Replaying Evidence captured while the device was in a good state',
          ok: true,
          why: `Old Evidence carries an old value. A response can only contain this value if it was generated after the Verifier chose it.`,
        },
        {
          t: 'Extracting the device key, because the random value encrypts the key in transit',
          why: `The private key is never transmitted in the exchange at all. The value is signed alongside the measurements, and it encrypts nothing.`,
        },
        {
          t: 'Modifying the application in flash, because the value is mixed into the image digest',
          why: `Image digests are fixed properties of the code. The value travels with them in the signed statement and doesn't alter them.`,
        },
        {
          t: 'A compromised Verifier, because the device can check the value is random',
          why: `The device can't judge randomness from a single value. And the mechanism is there to protect the Verifier's conclusion, so it does nothing for the device.`,
        },
      ],
    },
    {
      q: 'A Verifier receives correctly signed, fresh Evidence listing a bootloader digest and an application digest. What else must it already hold in order to reach a conclusion?',
      kind: 'concept',
      choices: [
        {
          t: "Trusted reference digests for acceptable releases, and assurance that the key is a genuine device's",
          ok: true,
          why: `Evidence is only a signed list of numbers. Reference values give those numbers meaning, and the endorsement ties the signing key to real hardware with a real root of trust.`,
        },
        {
          t: "A copy of the device's private key, so that it can re-create the signature and compare",
          why: `Signatures are checked with the public key. If the private key were shared, the Verifier, or anyone who breached it, could impersonate every device.`,
        },
        {
          t: 'The full firmware source code, because digests can only be validated by recompiling on demand',
          why: `Digests are compared with values the build pipeline published at release time. Nothing is rebuilt during appraisal.`,
        },
        {
          t: 'Nothing further, because a valid signature already proves the firmware is unmodified',
          why: `The signature proves who made the statement and that it wasn't altered. Whether the digests in it are acceptable is a separate comparison.`,
        },
      ],
    },
    {
      q: 'The fleet server last recorded log sequence number 7,740 for a unit. Today the unit reports 2,015, with the current firmware version and a normal reset count. What is the most defensible reading?',
      kind: 'security',
      choices: [
        {
          t: "The unit's stored state was replaced or it is a different unit using the same identity",
          ok: true,
          why: `A counter that only increments can't fall by thousands in normal operation. A restored flash image, a swapped board or a cloned identity would all fit, and all of them need investigating.`,
        },
        {
          t: 'The unit is healthy, because the firmware version and reset count are both normal',
          why: `Those two values would look the same if an old image of the same release had been written back. The counter is the only field here that has memory.`,
        },
        {
          t: 'The ring buffer wrapped, because sequence numbers restart when the log is full',
          why: `Wrapping reuses storage while the count carries on upward. A design in which a wrap reset the number would lose its ordering.`,
        },
        {
          t: "The server's stored value is wrong, because devices are more reliable than databases",
          why: `That's possible and you should check it. But it's an assumption chosen for convenience, and the evidence doesn't support it better than the alternatives.`,
        },
      ],
    },
    {
      q: "A product's integrity task hashes application flash every 30 s and feeds the watchdog directly from inside that task after each successful comparison. What is the weakness compared with a supervisor that collects health reports?",
      code: `for (;;) {
    if (hash_ok()) { wdt_feed(); }
    sleep_ms(30000);
}`,
      kind: 'code',
      choices: [
        {
          t: 'The watchdog now shows only that this one task runs, not that the others do',
          ok: true,
          why: `Every other task can hang or be subverted while this loop keeps feeding. A supervisor that feeds only when all the critical tasks have reported makes "alive" describe the whole system.`,
        },
        {
          t: 'The watchdog will fire constantly, because 30 s is longer than any watchdog period',
          why: `Watchdog periods are configurable, and many reach tens of seconds. Nothing in the listing shows that this one is shorter than 30 s.`,
        },
        {
          t: 'Feeding from a task is illegal, because only interrupt handlers may write the watchdog register',
          why: `Feeding from an interrupt is the weaker pattern, because interrupts keep running when tasks have stalled. Feeding from task context is permitted.`,
        },
        {
          t: 'The hash will always fail, because a task cannot read the flash it is executing from',
          why: `On MCUs with memory-mapped flash, you can read code regions as data unless a protection setting says otherwise.`,
        },
      ],
    },
    {
      q: 'Why does moving an integrity checker into a TrustZone-M secure service, a separate security MCU or a fleet server improve on a checking task inside the application?',
      kind: 'arch',
      choices: [
        {
          t: 'Code that takes over the application can no longer alter or silence the checker',
          ok: true,
          why: `A checker inside the application is limited by the privilege and address space it shares with the application. Put the checker in a different domain and, after the application is compromised, it either keeps working or its silence gets noticed.`,
        },
        {
          t: 'The checker runs faster there, so the window between checks becomes negligible',
          why: `Isolation usually adds overhead, so speed isn't what you gain from it.`,
        },
        {
          t: 'Hash functions are only cryptographically valid when computed outside the normal world',
          why: `A digest is the same value wherever it's computed. What differs is whether someone can interfere with the comparison and the reference.`,
        },
        {
          t: 'The application no longer needs secure boot, because the external checker replaces it',
          why: `An external checker detects and reports. Something still has to stop unauthorised code from starting when no checker is reachable.`,
        },
      ],
    },
    {
      q: 'A detector flags 0.2% of healthy devices per day in a fleet of 50,000. On a typical day two devices are really compromised and both are flagged. A manager proposes that every flagged device be wiped and re-provisioned automatically. What is the strongest objection?',
      kind: 'concept',
      choices: [
        {
          t: 'About 100 healthy devices a day would be wiped for every 2 real cases',
          ok: true,
          why: `With so few true cases, nearly all the alerts are false. A destructive automatic action then becomes an outage you inflict on yourself. It also destroys the evidence on the real cases and gives an attacker a lever. Corroborate first, and automate only reversible steps.`,
        },
        {
          t: 'Wiping is unnecessary, because a detector with 99.8% specificity is almost never wrong',
          why: `Specificity is measured per healthy device. Multiply it by tens of thousands of healthy devices and you get far more false alerts than true ones.`,
        },
        {
          t: 'Automatic responses are never acceptable in security, because a human must approve every action',
          why: `Reversible actions such as quarantine or closer monitoring are commonly automated, and sensibly so. The objection here is to irreversible actions taken on weak evidence.`,
        },
        {
          t: 'The detector should be removed, because one that produces false positives is useless',
          why: `It did flag both real cases, so it's doing useful work. Its output needs to be combined with other signals and given a proportionate response.`,
        },
      ],
    },
  ],
} satisfies Lesson;
