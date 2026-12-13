import { C, PAPER } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const SECURITY_TXT = C`
# Served at https://www.example.com/.well-known/security.txt
Contact: mailto:security@example.com
Contact: https://www.example.com/security/report
Expires: 2027-06-30T23:59:00.000Z
Encryption: https://www.example.com/security/pgp-key.txt
Policy: https://www.example.com/security/disclosure-policy
Preferred-Languages: en
`;

const TRIAGE_RECORD = C`
Finding:        VR-2026-014  (internal identifier)
Source:         component advisory, matched by SBOM against product "skylark-fc"
Component:      example-tls 3.1.4 (affected range in advisory: before 3.1.9)
Supplier score: CVSS base 9.8 (critical), network attack vector, no privileges

1 Present?      Releases 3.0.0 to 3.2.0 link example-tls 3.1.4      -> yes (SBOM)
                Affected function: server-side handshake parser
                Build config: TLS_SERVER disabled; function absent
                from the map file of all three releases              -> code NOT present
2 Reachable?    not applicable (code not in the image)
3 Exploitable?  not applicable
4 Impact?       none in shipped configurations

Status:         NOT AFFECTED - vulnerable code not present
Evidence:       map files for 3.0.0, 3.1.0, 3.2.0 (archived with each release)
Residual risk:  a future feature enabling TLS_SERVER would bring the code in
Action:         move the pin to 3.1.9 in the next scheduled release (no emergency);
                add a CI check that fails if TLS_SERVER is enabled with a version below 3.1.9
Decided by:     component owner + security lead, 2026-03-04
Customer text:  "Skylark FC releases 3.0.0 to 3.2.0 are not affected, because the
                affected server-side code is not included in the firmware."
`;

export default {
  id: 'def-d-vuln-management',
  title: 'Vulnerability management and patching for fielded devices',
  minutes: 55,
  summary:
    'Vulnerability reports reach you from four directions. You use triage to decide whether each one matters for this product. The embedded constraints decide how fast a fix can reach a device, and the patch gap measures how well you did.',
  skills: ['def-d-vuln-triage', 'def-d-disclosure-policy', 'def-d-patch-gap'],
  blocks: [
    `## What vulnerability handling is and why it needs a process

Vulnerability handling is the process by which a product team receives reports of security flaws, decides which ones affect the product and how urgently, chooses a response, and gets that response onto fielded devices. Every product with third-party components and external interfaces receives such reports for as long as it is supported. Without a process, reports go unread, effort goes to the flaw with the highest published score instead of the one an adversary can reach, and fixes take longer to arrive than the flaw takes to become public.

The **Security lifecycle** lesson in Embedded Security gave incident response as eight steps. This lesson covers the first two in detail (intake and triage), adds the decision that follows, and deals with the part that is specific to embedded products: getting a fix onto devices that are hard to reach.

The lesson uses one example throughout. A small team maintains the firmware of a flight controller. Each firmware release needs two weeks of regression flights before customers will accept it, many customers install updates only at a scheduled maintenance visit, and the team can realistically ship one release per quarter. Three reports arrive in one week:

- **A.** An e-mail from an independent researcher, sent to the general \`info@\` address three weeks earlier and forwarded by the sales office. It describes a crash in the update-package parser and says the researcher intends to publish in 90 days from the original date.
- **B.** An advisory from the supplier of the TLS library, matched against the product's SBOM by an automated feed. The supplier rates it 9.8 out of 10, "critical".
- **C.** A crash found by the team's own fuzzer in a command of the service shell, which is reachable only through the UART header inside the enclosure.

The supplier's score puts B first. The triage method in this lesson gives a different order and produces the evidence for it; the section "The three reports, decided" works it through.

## Where reports come from

| Source | What arrives | What you need in place |
|---|---|---|
| Your own testing | fuzzer crashes, static-analysis findings, review findings, penetration-test reports | a tracker where security findings are distinguished from ordinary bugs |
| External researchers and customers | an e-mail or web-form report, often with a proof of concept and a publication date | a published contact point, and someone who reads it |
| Component suppliers | security advisories for the SDK, RTOS, libraries and chips you use | a named owner per component, subscribed to its advisories (the **Third-party components** lesson) |
| Public vulnerability databases | CVE records, matched automatically against your SBOM | an SBOM per release, and a tool or routine that performs the match |

A CVE (Common Vulnerabilities and Exposures) identifier is a public, unique name for one vulnerability, assigned through the CVE Program so that everyone refers to the same flaw by the same name. Databases such as the US National Vulnerability Database add analysis to CVE records, including which products and versions are affected.

Automatic matching fails in both directions for firmware. It misses components the SBOM does not list or names differently from the database. And it raises alarms for components that are listed but whose affected code is not in your image. It is a good way to start a triage and a poor way to finish one.

## A disclosure policy and a contact point

In the example, report A went unread for three weeks because the company had published no address for security reports. The researcher followed normal practice, and 21 of the 90 days before publication were lost.

[[Coordinated vulnerability disclosure]] is the practice in which the finder reports privately to the vendor, the vendor investigates and prepares a fix, and both agree when the details become public. It works only if the vendor can be reached and responds. The minimum a product company needs:

- **A contact point.** A dedicated address such as \`security@\`, monitored by more than one person, and a \`security.txt\` file on the website that points to it. RFC 9116 defines that file.
- **A published policy.** How to report; what the reporter can expect and when (an acknowledgement within a few days is typical); what you ask of them (time to fix before publication, no access to other people's data or devices); and a statement that you will not pursue good-faith reporters legally. Which products are in scope and which are past end of life.
- **An internal handler.** A named person who acknowledges, assigns an internal identifier, and owns the report until it is closed. ISO/IEC 29147 (disclosure) and ISO/IEC 30111 (handling processes) describe the two halves.
- **A way to publish.** A security advisories page where you state affected versions, fixed versions and what users should do, and credit the reporter if they wish.`,
    {
      t: 'code',
      lang: 'text',
      status: 'reviewed',
      code: SECURITY_TXT,
      caption:
        'A security.txt file with the two required fields (Contact and Expires) and common optional ones, for a fictional company. Written against RFC 9116; check the RFC for the exact field rules before publishing your own.',
      explain: [
        { lines: '2-3', md: 'One or more ways to reach the security contact, in order of preference.' },
        {
          lines: '4',
          md: 'After this date the file should be considered stale. It forces someone to revisit the file, and tells a reporter whether the contact is likely to be current.',
        },
        { lines: '6', md: 'A link to the disclosure policy, so the reporter knows the rules before sending anything.' },
      ],
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Answering a vulnerability report with silence or a lawyer',
      md: `Two responses reliably make things worse. **Silence:** the reporter has no way to coordinate and publishes on their own schedule, and the first your customers hear of it is from the press. **A legal threat:** the reporter publishes anyway, or stops reporting to you, and so does everyone who hears the story; the next finder sells or uses the flaw instead. A person who tells you about a weakness in your product for free is doing part of your testing. Acknowledge within days, give a realistic date, keep them informed, and ask for more time *before* the deadline if you need it, with a reason.`,
    },
    `## Triage: four questions in order

**Triage** is the first assessment of a report: does it affect this product, how badly, and how urgently? For a component advisory the questions form a funnel, and you can stop at the first "no".`,
    {
      t: 'ascii',
      caption:
        'The triage funnel. Each "no" needs evidence, because a wrong "not affected" is worse than a late "affected".',
      text: `  advisory or report
        |
  1. PRESENT?      Is the affected component and version in a shipped release?        SBOM
        |          Is the affected code compiled and linked in?                       build config, map file
        | yes                                                    no --> NOT AFFECTED (record why)
  2. REACHABLE?    Can input from outside a trust boundary get to that code?          entry points, call paths
        | yes                                                    no --> not exploitable today; fix on schedule
  3. EXPLOITABLE?  In this configuration, with which attacker position and             preconditions, existing
        |          which preconditions? Do existing controls stop it?                 mitigations
        | yes / unknown (treat unknown as yes)
  4. IMPACT?       Which asset, one device or the fleet, recoverable or not,           threat model
        |          any safety consequence?
        v
     decision: patch / mitigate / reconfigure / accept  -->  with owner, date and evidence`,
    },
    `**1. Present.** The SBOM answers "is that component and version in a release?" for every product and version at once, which is its whole purpose. Then go one step further than the SBOM can: is the *affected code* in the binary? Advisories usually name a function or feature. Check the build configuration and the linker map file of the actual release. Keeping the map file of every release in the archive turns this from an afternoon into a minute.

**2. Reachable.** Trace from the affected function back towards the entry points listed in your threat model. If the only caller handles data from an authenticated peer, the flaw needs that authentication to be defeated first. If the only path is through an interface that is disabled in production, say so and cite the test that proves it is disabled.

**3. Exploitable in this configuration.** A flaw may need conditions your product does not offer: a particular option enabled, a message size your link cannot carry, heap behaviour your allocator does not have. Existing controls count here: memory protection that turns code execution into a reset, or a watchdog that makes a hang recoverable. Be honest about uncertainty. "We could not make it work in a day" is not "not exploitable"; treat *unknown* as *yes* and say that you did.

**4. Impact.** Use the threat model's assets. What does an adversary gain: a crash, data, control of an actuator, a key? One device or the whole fleet? Does the device recover by itself? For a product that moves or controls something, is there a safety consequence?

The outcome for a component advisory can be published in machine-readable form as a [[VEX]] statement (Vulnerability Exploitability eXchange): for a given product and vulnerability, one of *not affected*, *affected*, *fixed* or *under investigation*, with a justification for "not affected". It lets a customer's scanner stop raising an alarm you have already analysed.`,
    {
      t: 'predict',
      q: "Advisory B: the TLS library's flaw is in the parser for a handshake message that only a TLS *server* receives. The flight controller uses TLS only as a client, to fetch updates, and the build disables server support. The supplier's score is 9.8. What is the right triage result for this product?",
      choices: [
        {
          t: 'Not affected, with the map file as evidence; update the library on schedule',
          ok: true,
          why: 'The supplier scored the library in its worst configuration. In this product the affected function is not in the image, so no input can reach it. Recording the evidence and updating at the next planned release is proportionate.',
        },
        {
          t: 'Critical: release an emergency update, because a 9.8 always requires immediate action',
          why: 'The score describes the flaw in the component generally. It was assigned without knowledge of which features this product compiles in.',
        },
        {
          t: 'Affected but low priority, because TLS traffic is encrypted and cannot carry an attack',
          why: 'Handshake messages are processed before any keys protect them, so encryption is no barrier. The reason this product escapes is a different one.',
        },
        {
          t: "Unknown: without the supplier's exploit code the team cannot say anything",
          why: 'Presence of the affected code can be established from the build configuration and map file, with no exploit needed.',
        },
      ],
      reveal:
        "An emergency release for B would have consumed the quarter's one release slot and its two weeks of regression flights, for no reduction in risk, while A and C waited. The worked example below shows the record that justifies the decision.",
    },
    {
      t: 'code',
      lang: 'text',
      status: 'pseudo',
      code: TRIAGE_RECORD,
      caption:
        'A triage record for advisory B. Fictional product, component, versions and identifiers. The format matters less than the fact that each answer cites evidence someone else can check.',
      explain: [
        {
          lines: '6-9',
          md: 'Two levels of "present". The SBOM says the library is there; the map file says the affected function is not.',
        },
        { lines: '14-15', md: 'A status and its justification, in the vocabulary a VEX statement uses.' },
        {
          lines: '16-18',
          md: 'The decision is not "ignore". The condition under which the answer would change is written down and enforced by a build check, and the pin still moves at the next release.',
        },
      ],
    },
    `## Severity scoring with CVSS, and its limits

[[CVSS]], the Common Vulnerability Scoring System maintained by FIRST, turns a description of a vulnerability into a number from 0.0 to 10.0. The *base* metrics describe the flaw itself: the **attack vector** (network, adjacent, local or physical), the complexity of the attack, the privileges and user interaction required, and the effect on confidentiality, integrity and availability. The specification maps scores to qualitative ratings: low (0.1 to 3.9), medium (4.0 to 6.9), high (7.0 to 8.9) and critical (9.0 to 10.0). Further metric groups let the *consumer* adjust for their own environment and for current threat information; the names and details of those groups differ between version 3.1 and version 4.0, so read the specification for the version on the advisory in front of you.

CVSS is valuable as a shared vocabulary. Read the vector string, not only the number: "network, low complexity, no privileges" tells you what kind of adversary the flaw needs. Its limits for embedded devices:

- **The published base score is generic.** A component supplier scores a reasonable worst case across all users. Your configuration may be far better (advisory B) or occasionally worse.
- **Physical access scores low, and for a device it may be the normal case.** The attack-vector metric treats a physical attack as the hardest to mount, which is fair for a server in a locked room. A product sold to the public is in the adversary's hands by design. A flaw that needs physical access to *one* unit but yields a key shared by *every* unit is a fleet-wide compromise, and a base score computed for the single device will not show that.
- **Safety is not part of the base impact metrics.** Confidentiality, integrity and availability do not express "the actuator moved". Version 4.0 adds ways to state safety impact outside the base score; version 3.1 leaves it to you.
- **It says nothing about how hard the fix is to deploy**, which for embedded products often dominates the real exposure.
- **It measures severity, not risk.** Whether anyone is exploiting the flaw is a separate fact. Lists of vulnerabilities known to be exploited (CISA publishes one) and decision-tree methods such as SSVC, which ask about exploitation status, exposure and mission or safety impact, exist to fill that gap.

Use the score to sort the inbox. Use your own triage (present, reachable, exploitable, impact, with the threat model's attacker levels) to decide.

## Deciding what to do

There are four responses, and choosing between them is an engineering decision that gets recorded.`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Patch, mitigation, configuration change or documented acceptance',
      md: `**Patch.** Correct the code and ship a firmware update. The only response that removes the flaw. Costs a release: testing, any re-certification, and deployment time. Choose it when the flaw is reachable and the impact matters, and always eventually for anything you would not accept forever.

**Mitigation.** Leave the flawed code and add a barrier: a length filter in front of the parser, a rate limit, a network rule on the gateway, an MPU region that contains the damage. A [[Compensating control]] of this kind can often be deployed faster than a patch, sometimes without touching the device at all. It reduces risk and adds something else to maintain. Choose it to cover the time until the patch arrives, or when a patch is impossible.

**Configuration change.** Turn off the affected feature or interface, by a setting the customer or a remote command can change. Fast and reversible, with a functional cost. Choose it when the feature is optional for most users. Ship it as the new default in the next release as well.

**Documented acceptance.** Decide to do nothing now, and write down why: the triage evidence, the residual risk, who accepted it and when it will be reviewed. Legitimate when the code is not reachable, or the impact is negligible, or the cure is riskier than the disease. Acceptance without the record is negligence that has not been noticed yet.

These combine. A typical sequence for a serious flaw is: advise a configuration change today, deploy a mitigation this week, ship the patch with the next qualified release, and state in the advisory which versions are fixed.`,
    },
    `### The three reports, decided

| | A: update-parser crash (researcher) | B: TLS library, scored 9.8 | C: service-shell crash (own fuzzing) |
|---|---|---|---|
| Present | yes, all releases | library yes; affected function no | yes, all releases |
| Reachable | yes: the parser runs on any package offered over the radio link, **before** the signature is checked | no | only via the internal UART header |
| Exploitable | unknown beyond a crash; treated as yes | not applicable | needs the enclosure opened |
| Impact | reset in flight; possibly worse | none | whatever the shell already allows a person with that access |
| Decision | **patch first**; meanwhile advise customers to restrict who can offer updates | not affected; update on schedule | patch in the same release; check why the shell is enabled in production builds |

A goes first, although nobody has scored it at all: it is reachable by a remote adversary, before authentication, on a vehicle in flight, and a third party will publish it on a known date. Finding A also raises a design question from the **Secure firmware updates** lesson: why is unauthenticated data being parsed before the signature check?

## The embedded constraints

A web service is patched once, centrally. A fleet of devices is patched one unit at a time, and each of these constraints stretches the time that takes.

**Devices that are rarely online.** A sensor that wakes once a day, a controller on an isolated network, a vehicle that is updated at a service visit. You cannot push; you wait for the device or a technician to pull. The design answers were covered in the **Secure firmware updates** lesson. The process answers: know for each product how an update physically reaches it, tell customers clearly, and be able to mitigate outside the device (at the gateway, the ground station, the network) in the meantime.

**Updates that risk bricking.** Every update carries a small chance of leaving a device unusable, and a security patch prepared in a hurry carries a larger one. A device that will not boot is an availability failure caused by the defender. This is why emergency releases still pass the full release checklist, why updates go to a small group of devices first and wider only when they confirm a successful boot, and why the A/B slot and confirm-or-revert scheme from the update lesson is a security feature as much as a reliability one.

**Certification and re-testing.** In regulated domains (medical, aviation, automotive, industrial safety) a changed image may need re-verification and sometimes re-approval before it can be installed, however small the change. Plan for it: an architecture that separates the certified function from the parts most likely to need security patches (communications, parsers), an agreed change-impact analysis that scopes the re-test, and a relationship with the assessor that predates the emergency.

**The customer controls the timing.** Operators of industrial and vehicle systems install updates in maintenance windows they choose. Your patch can be available for months before it is running. An advisory that explains the risk and offers an interim mitigation helps them decide.

**Lifetime mismatch.** The product may be in service for fifteen years. The RTOS release, the SDK and the compiler it was built with may be supported for a small fraction of that. Prefer components with a stated long-term-support policy, and budget for migrating to a supported version during the product's life.

**End of life.** State, when the product is sold, how long security updates will be provided. Announce the end date well in advance. After it, the product still exists in the field: say plainly that it is unsupported, publish what you know, and make sure the final release leaves the device in the safest configuration you can give it. Regulations in several markets now set expectations for support periods and vulnerability handling for connected products; the references list starting points, and the applicable text is the authority, not this lesson.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Closing the ticket when the firmware is released',
      md: `The engineering task ends when the fixed image is signed and published, and the tracker shows "resolved". The vulnerability ends for a given device only when that device is *running* the fix. If the fleet updates at maintenance visits, most units are exactly as exposed the day after release as the day before. Track deployment, not only release: the back end (or the service records, for offline devices) should be able to say what fraction of the fleet runs which version, and the vulnerability stays open until the remaining fraction is patched, mitigated or explicitly accepted.`,
    },
    `## Measuring the patch gap

The [[Patch gap]] is the time during which a fix exists but a device does not have it. It is worth splitting into parts, because different people control each one.`,
    {
      t: 'ascii',
      caption:
        "One vulnerability in a third-party component, from the device's point of view. The device is exposed for the whole line; the patch gap is the part after a fix exists.",
      text: `  flaw        upstream fix      your release       device
  introduced  published         contains the fix   installs it
     |            |                  |                 |
     |------------|------------------|-----------------|---->  time
                  |<-- integration ->|<-- deployment ->|
                  |       gap        |       gap       |
                  |<----------- patch gap ------------>|

  integration gap: you control it    (owner watching advisories, pin update, test, release)
  deployment gap:  shared with the customer   (connectivity, maintenance windows, rollout staging)`,
    },
    `Useful measures, per vulnerability and as a trend over time:

- **Integration gap:** days from the upstream fix (or the report, for your own code) to your signed release.
- **Deployment gap:** for each device, days from your release to installation. Report the median and the slow tail (for example the time by which 90 % of devices had updated), since the tail is where the exposure lives.
- **Never-patched fraction:** devices that have not installed the fix by some cut-off. Report it separately; an average over the devices that did update hides it.

Because the upstream fix is public, an adversary can study it to locate the flaw. From that day the gap is time in which the flaw is easier to find than it was before, while your devices still have it. Measuring the gap is how you find out whether your advisory monitoring, your release process or your deployment channel is the slow part.

### Worked example

An RTOS supplier publishes a fix on day 0. The component owner sees the advisory on day 3, triage finds the product affected on day 5, the pin is moved and a release is built by day 12, regression flights finish on day 26, and the signed release is published on day 28. Integration gap: **28 days**, of which 14 were testing and 3 were simply not noticing. A connected customer's fleet updates on day 30 (deployment gap 2 days, patch gap 30). A customer who updates at quarterly maintenance installs it on day 95 (deployment gap 67, patch gap 95). To improve the first number, shorten noticing and testing. For the second customer, only a mitigation that does not need a firmware change helps before day 95.`,
    { t: 'callout', kind: 'note', md: PAPER },
    {
      t: 'exercise',
      prompt: `A fictional fleet has 2,000 devices. A fix for a component flaw is published upstream on day 0, and your release containing it is published on day 30.

- 1,200 connected devices install it on day 37.
- 600 devices are updated by technicians at scheduled visits; treat them all as updated on day 90.
- 200 devices are on isolated networks and have not been updated by the day-120 review.

**Calculate the mean patch gap, in days from the upstream fix, for the devices that did update.** Then answer on paper: what does this number hide, and what would you report alongside it? Which part of the gap would you attack first, and how?`,
      hints: [
        'Patch gap for a device = the day it installed the fix minus the day the upstream fix was published (day 0).',
        'Weight each group by its size: (1,200 × 37 + 600 × 90) ÷ 1,800.',
        'The 200 devices are not in the average at all. What fraction of the fleet is that?',
      ],
      answer: { type: 'number', value: 54.7, tol: 0.5, unit: 'days' },
      solution: `**Mean patch gap for updated devices** = (1,200 × 37 + 600 × 90) ÷ 1,800 = (44,400 + 54,000) ÷ 1,800 = **54.7 days**.

**What it hides.**
- 200 devices, **10 %** of the fleet, are still unpatched at day 120 and do not appear in the figure. Report the never-patched fraction separately, with a plan for those devices: a mitigation on their network, a site visit, or a recorded acceptance by their operator.
- The mean blends two very different populations. The median device (a connected one) had a gap of 37 days; the slow group had 90. Report both, or the time to 90 % coverage (here day 90, since 1,800 of 2,000 is exactly 90 %).

**Where to attack.**
- The integration gap is 30 days and applies to *every* device, so it is the first target: find out how many of those days passed before anyone noticed the advisory, and how many were testing.
- For connected devices the deployment gap is only 7 days; little to gain.
- For the visit-updated group the deployment gap is 60 days and is set by the maintenance schedule. A firmware fix cannot beat that, so prepare a mitigation that does not need a visit, and give operators the information to decide whether to bring a visit forward.`,
    },
    `## Verifying the defence

A vulnerability process is tested the same way as a fire procedure: by a drill.

- **Contact drill.** Send a test report to the published address from an outside account. Measure the time to a human acknowledgement. Check that \`security.txt\` has not expired.
- **Inventory drill.** Pick a component at random and ask "which released versions of which products contain version X?". The answer should take minutes and come from SBOMs, not from memory.
- **Presence drill.** Pick a function in a third-party library and ask whether it is in last year's release. The archived map file should answer it.
- **Deployment query.** Ask what fraction of the fleet runs the latest security release. If nobody can say, the patch gap is not being measured.
- **Tabletop exercise.** Walk through a serious, fictional report with the people who would handle a real one: who decides, who talks to the reporter, who signs, how the customer hears. Write down every point where someone said "I assume that...".

## Harder application

Given: a product line reached its announced end of support eight months ago. Around 3,000 units are still in use, some by customers who bought them recently from a distributor's remaining stock. A researcher reports a flaw in its radio protocol handler that allows an adjacent adversary to reset the device repeatedly, and states that the same code is in the current product, which can be patched.

Decide what you owe to the users of the old product, and write the advisory text for it. Consider: whether "end of support" was communicated at the point of sale; what can be offered without a firmware release (a configuration change, guidance, a trade-in); whether a one-off patch for the old product sets a precedent, and whether that is a reason not to do it; what the researcher's publication will say either way; and how the timing of the fix for the *current* product interacts with disclosure of the flaw in the *old* one, given that publishing one reveals the other. There is no single right answer. A good answer names who decides, records the decision and its reasons, and does not leave users to find out from someone else.`,
    {
      t: 'refs',
      items: [
        {
          title: 'FIRST: Common Vulnerability Scoring System (CVSS) specifications',
          url: 'https://www.first.org/cvss/',
        },
        { title: 'CVE Program', url: 'https://www.cve.org/' },
        { title: 'NIST National Vulnerability Database', url: 'https://nvd.nist.gov/' },
        {
          title: 'RFC 9116: A File Format to Aid in Security Vulnerability Disclosure (security.txt)',
          url: 'https://www.rfc-editor.org/rfc/rfc9116',
        },
        {
          title: 'CISA: Coordinated Vulnerability Disclosure process',
          url: 'https://www.cisa.gov/coordinated-vulnerability-disclosure-process',
        },
        {
          title: 'CISA: SBOM resources, including Vulnerability Exploitability eXchange (VEX)',
          url: 'https://www.cisa.gov/sbom',
        },
        {
          title: 'CISA: Known Exploited Vulnerabilities catalog',
          url: 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog',
        },
        {
          title: 'CISA: Stakeholder-Specific Vulnerability Categorization (SSVC)',
          url: 'https://www.cisa.gov/stakeholder-specific-vulnerability-categorization-ssvc',
        },
        {
          title: 'ISO/IEC 29147 (Vulnerability disclosure) and ISO/IEC 30111 (Vulnerability handling processes)',
          url: 'https://www.iso.org/',
          note: 'standards by title; search the ISO catalogue',
        },
        {
          title: 'ETSI EN 303 645: Cyber Security for Consumer Internet of Things: Baseline Requirements',
          url: 'https://www.etsi.org/',
          note: 'includes provisions on vulnerability reporting and software updates; search the ETSI standards catalogue',
        },
        {
          title: 'NISTIR 8259: Foundational Cybersecurity Activities for IoT Device Manufacturers',
          url: 'https://csrc.nist.gov/pubs/ir/8259/final',
        },
      ],
    },
  ],
  quiz: [
    {
      q: "An automated feed matches a new advisory to a library listed in your product's SBOM. What has been established at this point?",
      kind: 'concept',
      choices: [
        {
          t: 'The component version is in the build; the rest is for triage to establish',
          ok: true,
          why: 'The match shows presence of the component. Whether the affected code is linked, reachable and exploitable needs the build configuration, the map file and the threat model.',
        },
        {
          t: 'The product is vulnerable, because feeds only match when the flaw is exploitable',
          why: 'Feeds compare names and version ranges. They have no knowledge of your configuration or call paths.',
        },
        {
          t: 'Nothing, because automated matches are false positives in most cases for firmware',
          why: 'Many matches turn out not to affect the product, but each still needs the analysis that shows it, and some are real.',
        },
        {
          t: 'The supplier has confirmed your product is on its list of affected customers',
          why: 'A supplier publishes an advisory for the component. It usually has no idea which products embed it.',
        },
      ],
    },
    {
      q: 'During triage you find that the affected function is compiled into the image, but its only caller is the handler for a command that requires a valid MAC from the ground station. How should "reachable" be recorded?',
      kind: 'security',
      choices: [
        {
          t: 'Reachable only by a peer holding the command key, with that precondition written down',
          ok: true,
          why: 'The precondition is stated precisely, so the rating follows from how well that key is protected, and changes if another caller is ever added.',
        },
        {
          t: 'Not reachable, because authentication makes the function impossible to call',
          why: 'Authentication narrows who can reach it. An authorised station, a stolen key or a flaw in the MAC check all still lead there.',
        },
        {
          t: 'Reachable by anyone, because any function in the image can be called by an attacker',
          why: 'That would follow only after control flow has already been hijacked by some other flaw, which is a separate finding.',
        },
        {
          t: 'Unknown, because reachability can only be decided by running an exploit',
          why: 'Call-path analysis from the entry points answers the question without any exploit.',
        },
      ],
    },
    {
      q: 'A flaw lets someone with a debug probe and one purchased unit read a firmware-decryption key that is the same in every unit. Its CVSS base score is modest because the attack vector is physical. Why is the score a poor guide here?',
      kind: 'security',
      choices: [
        {
          t: "One unit's compromise exposes the whole fleet, and buying a unit is easy",
          ok: true,
          why: 'The base score describes the single vulnerable device. It does not capture that the secret obtained is shared, or that physical possession is the normal state for a product on sale.',
        },
        {
          t: 'CVSS cannot express physical attacks at all, so the score must be a mistake',
          why: 'Physical is one of the defined attack-vector values. The limitation is in what the resulting number leaves out.',
        },
        {
          t: 'Physical attacks should always score 10, because hardware access defeats everything',
          why: 'Many physical-access flaws affect one device and nothing else. The issue is the shared key, not physical access as such.',
        },
        {
          t: 'The score is fine; a modest number means the flaw can be accepted without analysis',
          why: "A number computed without knowledge of the product's key architecture cannot stand in for the triage that considers it.",
        },
      ],
    },
    {
      q: 'A reachable parser flaw is confirmed. A full release needs three weeks of qualification. The parser handles an optional diagnostic message type that few customers use and that can be disabled by a remote setting. What is the best immediate response?',
      kind: 'arch',
      choices: [
        {
          t: 'Advise disabling the message type now, and ship the patch once it has been qualified',
          ok: true,
          why: 'A configuration change removes reachability today at small functional cost, and the patch then removes the flaw itself.',
        },
        {
          t: 'Skip qualification and release the patch tomorrow, because security outranks testing',
          why: 'An unqualified image risks leaving devices unusable, which swaps a possible attack for a certain outage.',
        },
        {
          t: 'Wait three weeks in silence, because announcing a flaw before the fix exists helps attackers',
          why: 'Customers who could protect themselves with one setting are left exposed without knowing it.',
        },
        {
          t: 'Record the flaw as accepted, because an optional feature cannot be a real risk',
          why: 'Optional features are still enabled on some devices, and on those the parser is reachable.',
        },
      ],
    },
    {
      q: 'What makes a "documented acceptance" of a vulnerability defensible?',
      kind: 'concept',
      choices: [
        {
          t: 'Evidence, a named decision-maker, the residual risk and a review date',
          ok: true,
          why: 'Someone else can then check the reasoning, and the decision is revisited when circumstances change.',
        },
        {
          t: 'A CVSS base score under 4.0, since low-rated findings never need fixing',
          why: 'A generic low score can understate the effect in a particular product, and it is not a decision by anyone accountable.',
        },
        {
          t: 'The absence of any public exploit code, since unexploited flaws are harmless',
          why: 'Exploits are not always published, and absence today is no assurance for the lifetime of a device.',
        },
        {
          t: 'Agreement among the developers that the fix would be inconvenient to make',
          why: 'Inconvenience is a cost to weigh. Alone, it is not an assessment of what the flaw exposes.',
        },
      ],
    },
    {
      q: 'Your release with a fix was published 40 days ago. The dashboard shows the tracker item closed. Fleet data shows 55 % of devices on the fixed version. What is the correct status of the vulnerability?',
      kind: 'arch',
      choices: [
        {
          t: 'Open for the other 45 % of the fleet until those units are patched, mitigated or accepted',
          ok: true,
          why: 'Exposure ends per device when it runs the fix. A published release changes nothing on a unit that has not installed it.',
        },
        {
          t: "Closed, because the vendor's duty ends when a fixed image is made available",
          why: 'The engineering task is complete, but nearly half the devices remain exactly as exploitable as before.',
        },
        {
          t: 'Closed, because 55 % is a majority and the remainder is statistically unlikely to be attacked',
          why: 'An adversary can choose targets. Unpatched units are not protected by being fewer in number.',
        },
        {
          t: 'Reopened as a new vulnerability, because slow deployment is a separate flaw in the code',
          why: 'It is the same flaw. Deployment speed is a process measure and belongs in the patch-gap figures.',
        },
      ],
    },
    {
      q: 'An upstream project fixes a flaw on day 0. Your component owner notices on day 20, your release ships on day 34, and the median device installs it on day 41. Where is the largest avoidable delay?',
      kind: 'concept',
      choices: [
        {
          t: 'The 20 days before anyone noticed the advisory, in which no engineering took place',
          ok: true,
          why: "That time contained no engineering at all. Subscribing the owner to the supplier's advisories or matching feeds against the SBOM removes most of it.",
        },
        {
          t: 'The 7 days of deployment, because devices should install updates on the day of release',
          why: 'A week for the median device is already short, and staged rollout deliberately takes some days.',
        },
        {
          t: 'The 14 days of integration and test, because a pin change needs no testing',
          why: 'A new component version can change behaviour. The test time is what protects the fleet from a bad update.',
        },
        {
          t: 'None, because the gap only starts counting when your own release is published',
          why: 'The flaw has been easier to find since the upstream fix became public, so the clock starts there.',
        },
      ],
    },
  ],
} satisfies Lesson;
