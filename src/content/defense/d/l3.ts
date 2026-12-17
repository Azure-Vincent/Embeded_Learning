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

Every product with third-party components and external interfaces receives reports of security flaws, for as long as it's supported. **Vulnerability handling** is the process your team uses to deal with them. You receive the reports, decide which ones affect the product and how urgently, choose a response, and get that response onto fielded devices.

What happens if you have no process? Three things go wrong. Reports go unread. Effort goes to the flaw with the highest published score when it should go to the one an adversary can reach. And fixes take longer to arrive than the flaw takes to become public.

The **Security lifecycle** lesson in Embedded Security gave incident response as eight steps. This lesson covers the first two in detail (intake and triage) and adds the decision that follows. It also deals with the part that is specific to embedded products: getting a fix onto devices that are hard to reach.

### The example we'll use throughout

A small team maintains the firmware of a flight controller. Three facts limit how fast they can move:

- Each firmware release needs two weeks of regression flights before customers will accept it.
- Many customers install updates only at a scheduled maintenance visit.
- The team can realistically ship one release per quarter.

Three reports arrive in one week:

- **A.** An e-mail from an independent researcher, sent to the general \`info@\` address three weeks earlier and forwarded by the sales office. It describes a crash in the update-package parser, and says the researcher intends to publish in 90 days from the original date.
- **B.** An advisory from the supplier of the TLS library, matched against the product's SBOM by an automated feed. The supplier rates it 9.8 out of 10, "critical".
- **C.** A crash found by the team's own fuzzer in a command of the service shell, which is reachable only through the UART header inside the enclosure.

Which one should the team handle first? If you go by the supplier's score, B comes first. The triage method in this lesson gives a different order, and it produces the evidence for that order. The section "The three reports, decided" works it through.

## Where reports come from

Those three reports arrived by three different routes. There are four routes in all, and each one only works if you've prepared something for it:

| Source | What arrives | What you need in place |
|---|---|---|
| Your own testing | fuzzer crashes, static-analysis findings, review findings, penetration-test reports | a tracker where security findings are distinguished from ordinary bugs |
| External researchers and customers | an e-mail or web-form report, often with a proof of concept and a publication date | a published contact point, and someone who reads it |
| Component suppliers | security advisories for the SDK, RTOS, libraries and chips you use | a named owner per component, subscribed to its advisories (the **Third-party components** lesson) |
| Public vulnerability databases | CVE records, matched automatically against your SBOM | an SBOM per release, and a tool or routine that performs the match |

The last row mentions CVE records, so let's pin that term down. A **CVE** (Common Vulnerabilities and Exposures) identifier is a public, unique name for one vulnerability. It's assigned through the CVE Program, so that everyone refers to the same flaw by the same name. Databases such as the US National Vulnerability Database add analysis to CVE records, including which products and versions are affected.

Automatic matching against those records fails in both directions for firmware:

- It misses components that the SBOM doesn't list, or that the SBOM names differently from the database.
- It raises alarms for components that are listed but whose affected code isn't in your image.

So automatic matching is a good way to start a triage and a poor way to finish one.

## A disclosure policy and a contact point

In the example, report A went unread for three weeks because the company had published no address for security reports. The researcher followed normal practice, and 21 of the 90 days before publication were lost.

The normal practice the researcher followed has a name. [[Coordinated vulnerability disclosure]] is the practice in which the finder reports privately to the vendor, the vendor investigates and prepares a fix, and both agree when the details become public. It works only if the vendor can be reached and responds.

Here's the minimum a product company needs:

- **A contact point.** This is a dedicated address such as \`security@\`, monitored by more than one person, plus a \`security.txt\` file on the website that points to it. RFC 9116 defines that file.
- **A published policy.** It says how to report, and what the reporter can expect and when (an acknowledgement within a few days is typical). It says what you ask of them: time to fix before publication, and no access to other people's data or devices. It includes a statement that you won't pursue good-faith reporters legally. And it says which products are in scope and which are past end of life.
- **An internal handler.** This is a named person who acknowledges the report, assigns an internal identifier, and owns the report until it's closed. ISO/IEC 29147 (disclosure) and ISO/IEC 30111 (handling processes) describe the two halves.
- **A way to publish.** This is a security advisories page where you state affected versions, fixed versions and what users should do, and where you credit the reporter if they wish.`,
    {
      t: 'code',
      lang: 'text',
      status: 'reviewed',
      code: SECURITY_TXT,
      caption:
        'A security.txt file with the two required fields (Contact and Expires) and some common optional ones, for a fictional company. It was written against RFC 9116. Check the RFC for the exact field rules before you publish your own.',
      explain: [
        {
          lines: '2-3',
          md: 'These lines give one or more ways to reach the security contact, in order of preference.',
        },
        {
          lines: '4',
          md: 'After this date, the file should be considered stale. The date forces someone to revisit the file, and it tells a reporter whether the contact is likely to be current.',
        },
        {
          lines: '6',
          md: 'This is a link to the disclosure policy, so that the reporter knows the rules before sending anything.',
        },
      ],
    },
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Answering a vulnerability report with silence or a lawyer',
      md: `Two responses reliably make things worse.

**Silence.** The reporter has no way to coordinate, so they publish on their own schedule. The first your customers hear of it is from the press.

**A legal threat.** The reporter publishes anyway, or stops reporting to you, and so does everyone who hears the story. The next finder sells the flaw or uses it.

A person who tells you about a weakness in your product for free is doing part of your testing. Acknowledge within days, give a realistic date, and keep them informed. If you need more time, ask for it *before* the deadline, and give a reason.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'Report A reached its handler 21 days after the researcher sent it, and the researcher plans to publish 90 days from that original date. A qualified release takes this team about a quarter. What should your acknowledgement today say?',
          kind: 'security',
          choices: [
            {
              t: 'A promise of a fix within 69 days, whatever testing allows',
              why: 'That commits you to shipping an image that may not have finished qualification, and an unqualified update risks leaving devices unusable.',
            },
            {
              t: 'A request that the researcher never publish the details',
              why: 'Coordinated disclosure ends in publication by agreement. Asking for permanent silence gives the researcher no reason to coordinate with you.',
            },
            {
              t: 'A realistic date, and a reasoned request for more time',
              ok: true,
              why: 'With 69 days left and a release cycle of about 90, the date cannot be met by the normal path. Asking now, before the deadline, and explaining why keeps the disclosure coordinated.',
            },
            {
              t: 'Nothing until the fix is ready, to avoid revealing plans',
              why: 'Silence leaves the researcher no way to coordinate, so they publish on their own schedule, and 21 days have already been lost.',
            },
          ],
        },
      ],
    },
    `## Triage: four questions in order

Once a report has reached the right person, the next job is **triage**: the first assessment of the report. Does it affect this product, how badly, and how urgently?

For a component advisory, the questions form a funnel. You ask them in order, and you can stop at the first "no".`,
    {
      t: 'ascii',
      caption:
        'The triage funnel. Every "no" needs evidence behind it, because a wrong "not affected" is worse than a late "affected".',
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
    `Let's take the four questions one at a time.

### 1. Present

The SBOM answers "is that component and version in a release?" for every product and version at once. That's its whole purpose.

Then go one step further than the SBOM can: is the *affected code* in the binary? Advisories usually name a function or feature, so check the build configuration and the linker map file of the actual release. If you keep the map file of every release in the archive, this check takes a minute where it would otherwise take an afternoon.

### 2. Reachable

Trace from the affected function back towards the entry points listed in your threat model. What you find on the way shapes the answer:

- If the only caller handles data from an authenticated peer, the flaw needs that authentication to be defeated first.
- If the only path is through an interface that is disabled in production, say so, and cite the test that proves it's disabled.

### 3. Exploitable in this configuration

A flaw may need conditions your product doesn't offer: a particular option enabled, a message size your link can't carry, or heap behaviour your allocator doesn't have.

Existing controls count here too. Examples are memory protection that turns code execution into a reset, or a watchdog that makes a hang recoverable.

Be honest about uncertainty. "We could not make it work in a day" doesn't mean "not exploitable". Treat *unknown* as *yes*, and say that you did.

### 4. Impact

Use the threat model's assets, and ask:

- What does an adversary gain: a crash, data, control of an actuator, a key?
- Is it one device or the whole fleet?
- Does the device recover by itself?
- For a product that moves or controls something, is there a safety consequence?

### Publishing the result

You can publish the outcome for a component advisory in machine-readable form, as a [[VEX]] statement (Vulnerability Exploitability eXchange). For a given product and vulnerability, it gives one of *not affected*, *affected*, *fixed* or *under investigation*, with a justification for "not affected". It lets a customer's scanner stop raising an alarm you've already analysed.`,
    {
      t: 'predict',
      q: "Advisory B: the TLS library's flaw is in the parser for a handshake message that only a TLS *server* receives. The flight controller uses TLS only as a client, to fetch updates, and the build disables server support. The supplier's score is 9.8. What is the right triage result for this product?",
      choices: [
        {
          t: 'Not affected, with the map file as evidence; update the library on schedule',
          ok: true,
          why: "The supplier scored the library in its worst configuration. In this product the affected function isn't in the image, so no input can reach it. Recording the evidence and updating at the next planned release is a proportionate response.",
        },
        {
          t: 'Critical: release an emergency update, because a 9.8 always requires immediate action',
          why: 'The score describes the flaw in the component in general. Whoever assigned it had no knowledge of which features this product compiles in.',
        },
        {
          t: 'Affected but low priority, because TLS traffic is encrypted and cannot carry an attack',
          why: "Handshake messages are processed before any keys protect them, so encryption isn't a barrier. This product does escape, but for a different reason.",
        },
        {
          t: "Unknown: without the supplier's exploit code the team cannot say anything",
          why: "The team can establish whether the affected code is present from the build configuration and the map file. That doesn't need an exploit.",
        },
      ],
      reveal:
        "Think about what an emergency release for B would have cost. It would have used up the quarter's one release slot and its two weeks of regression flights, for no reduction in risk, while A and C waited. The worked example below shows the record that justifies the decision.",
    },
    {
      t: 'code',
      lang: 'text',
      status: 'pseudo',
      code: TRIAGE_RECORD,
      caption:
        'A triage record for advisory B. The product, component, versions and identifiers are fictional. The format matters less than the fact that each answer cites evidence someone else can check.',
      explain: [
        {
          lines: '6-9',
          md: 'There are two levels of "present" here. The SBOM says the library is there. The map file says the affected function isn\'t.',
        },
        {
          lines: '14-15',
          md: 'This is a status and its justification, written in the vocabulary a VEX statement uses.',
        },
        {
          lines: '16-18',
          md: 'Notice that the decision isn\'t "ignore". The condition under which the answer would change is written down and enforced by a build check, and the pin still moves at the next release.',
        },
      ],
    },
    {
      t: 'check',
      questions: [
        {
          q: 'An advisory names a function in your USB stack. The map file of the shipped release contains it. Its only caller handles the USB service port, and the production test confirms that port is disabled on every unit. What does the triage record say?',
          kind: 'security',
          choices: [
            {
              t: 'Not affected, because the vulnerable code never runs in production',
              why: 'In the funnel, "not affected" means the code is not in the image. Here it is present, and a port disabled today could be enabled by a later change.',
            },
            {
              t: 'Present but not reachable; fix on schedule, citing the test',
              ok: true,
              why: 'The code is in the image, so the record says so. The only path to it is closed, the production test is the evidence for that, and the fix still goes into a planned release.',
            },
            {
              t: 'Critical, because the function is linked and the version is in range',
              why: 'Present is only the first question. With no path from outside a trust boundary, an emergency release buys no reduction in risk.',
            },
            {
              t: 'Unknown until someone has built a working exploit for it',
              why: 'Reachability is answered by tracing callers back to entry points and citing the test that shows the port is off. No exploit is needed for that.',
            },
          ],
        },
      ],
    },
    `## Severity scoring with CVSS, and its limits

Advisory B came with a number, 9.8, and that number turned out to say little about this product. So where does such a number come from, and what is it good for?

[[CVSS]], the Common Vulnerability Scoring System maintained by FIRST, turns a description of a vulnerability into a number from 0.0 to 10.0. The *base* metrics describe the flaw itself:

- the **attack vector**, meaning where the attacker has to be (network, adjacent, local or physical),
- the complexity of the attack,
- the privileges and user interaction required,
- the effect on confidentiality, integrity and availability.

The specification maps scores to qualitative ratings: low (0.1 to 3.9), medium (4.0 to 6.9), high (7.0 to 8.9) and critical (9.0 to 10.0).

Further metric groups let the *consumer* adjust for their own environment and for current threat information. The names and details of those groups differ between version 3.1 and version 4.0, so read the specification for the version on the advisory in front of you.

CVSS is valuable as a shared vocabulary. Read the vector string as well as the number: "network, low complexity, no privileges" tells you what kind of adversary the flaw needs.

### Where CVSS falls short for embedded devices

- **The published base score is generic.** A component supplier scores a reasonable worst case across all users. Your configuration may be far better (advisory B) or occasionally worse.
- **Physical access scores low, and for a device it may be the normal case.** The attack-vector metric treats a physical attack as the hardest to mount. That's fair for a server in a locked room. But a product sold to the public is in the adversary's hands by design. Consider a flaw that needs physical access to *one* unit but yields a key shared by *every* unit. That is a fleet-wide compromise, and a base score computed for the single device won't show it.
- **Safety is not part of the base impact metrics.** Confidentiality, integrity and availability don't express "the actuator moved". Version 4.0 adds ways to state safety impact outside the base score. Version 3.1 leaves it to you.
- **It says nothing about how hard the fix is to deploy.** For embedded products, that often dominates the real exposure.
- **It measures severity, and severity isn't risk.** Whether anyone is exploiting the flaw is a separate fact. Two kinds of tool exist to fill that gap. One is a list of vulnerabilities known to be exploited (CISA publishes one). The other is a decision-tree method such as SSVC, which asks about exploitation status, exposure and mission or safety impact.

So use the score to sort the inbox. To decide, use your own triage: present, reachable, exploitable, impact, with the threat model's attacker levels.

## Deciding what to do

Triage tells you whether a flaw matters. Next you choose a response. There are four, and choosing between them is an engineering decision that gets recorded.`,
    {
      t: 'callout',
      kind: 'decision',
      title: 'Patch, mitigation, configuration change or documented acceptance',
      md: `**Patch.** You correct the code and ship a firmware update. This is the only response that removes the flaw. It costs a release: testing, any re-certification, and deployment time. Choose it when the flaw is reachable and the impact matters. And choose it eventually for anything you wouldn't accept forever.

**Mitigation.** You leave the flawed code in place and add a barrier: a length filter in front of the parser, a rate limit, a network rule on the gateway, or an MPU region that contains the damage. A [[Compensating control]] of this kind can often be deployed faster than a patch, sometimes without touching the device at all. It reduces risk, and it adds something else to maintain. Choose it to cover the time until the patch arrives, or when a patch is impossible.

**Configuration change.** You turn off the affected feature or interface, through a setting the customer or a remote command can change. It's fast and reversible, and it has a functional cost. Choose it when the feature is optional for most users. Ship it as the new default in the next release as well.

**Documented acceptance.** You decide to do nothing now, and you write down why: the triage evidence, the residual risk, who accepted it and when it will be reviewed. This is legitimate when the code isn't reachable, or the impact is negligible, or the cure is riskier than the disease. Acceptance without the record is negligence that hasn't been noticed yet.

You can combine these. A typical sequence for a serious flaw goes like this: advise a configuration change today, deploy a mitigation this week, ship the patch with the next qualified release, and state in the advisory which versions are fixed.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: deploying a mitigation',
      md: `A mitigation outside the device still changes a working system. A length filter or a network rule on a gateway can drop legitimate traffic and stop a customer's operation. Try it on a test network first, deploy it to one site, check that normal traffic still flows, and keep a quick way to remove it. Try a configuration change that turns a feature off on a unit you own before you advise it, so you know what stops working before customers find out.`,
    },
    `### The three reports, decided

Now we can go back to the team's inbox and run all three reports through the four questions:

| | A: update-parser crash (researcher) | B: TLS library, scored 9.8 | C: service-shell crash (own fuzzing) |
|---|---|---|---|
| Present | yes, all releases | library yes; affected function no | yes, all releases |
| Reachable | yes: the parser runs on any package offered over the radio link, **before** the signature is checked | no | only via the internal UART header |
| Exploitable | unknown beyond a crash; treated as yes | not applicable | needs the enclosure opened |
| Impact | reset in flight; possibly worse | none | whatever the shell already allows a person with that access |
| Decision | **patch first**; meanwhile advise customers to restrict who can offer updates | not affected; update on schedule | patch in the same release; check why the shell is enabled in production builds |

A goes first, although nobody has scored it at all. Look at why: it's reachable by a remote adversary, before authentication, on a vehicle in flight, and a third party will publish it on a known date.

Finding A also raises a design question from the **Secure firmware updates** lesson: why is unauthenticated data being parsed before the signature check?

## The embedded constraints

Deciding to patch is one thing. Getting the patch onto devices is where embedded products differ from most software. A web service is patched once, centrally. A fleet of devices is patched one unit at a time, and each of the six constraints below stretches the time that takes.

### Devices that are rarely online

Think of a sensor that wakes once a day, a controller on an isolated network, or a vehicle that is updated at a service visit. You can't push an update to these. You wait for the device or a technician to pull it.

The design answers were covered in the **Secure firmware updates** lesson. The process answers are these: know for each product how an update physically reaches it, tell customers clearly, and be able to mitigate outside the device (at the gateway, the ground station, the network) in the meantime.

### Updates that risk bricking

Every update carries a small chance of leaving a device unusable (**bricking** it), and a security patch prepared in a hurry carries a larger one. A device that won't boot is an availability failure caused by the defender.

Three practices follow from this:

- Emergency releases still pass the full release checklist.
- Updates go to a small group of devices first, and wider only when those devices confirm a successful boot.
- The A/B slot and confirm-or-revert scheme from the update lesson is a security feature as much as a reliability one.

### Certification and re-testing

In regulated domains (medical, aviation, automotive, industrial safety), a changed image may need re-verification and sometimes re-approval before it can be installed, however small the change.

Plan for it with three things: an architecture that separates the certified function from the parts most likely to need security patches (communications, parsers), an agreed change-impact analysis that scopes the re-test, and a relationship with the assessor that predates the emergency.

### The customer controls the timing

Operators of industrial and vehicle systems install updates in maintenance windows they choose. Your patch can be available for months before it's running. An advisory that explains the risk and offers an interim mitigation helps them decide.

### Lifetime mismatch

The product may be in service for fifteen years. The RTOS release, the SDK and the compiler it was built with may be supported for a small fraction of that. Prefer components with a stated long-term-support policy, and budget for migrating to a supported version during the product's life.

### End of life

State, when the product is sold, how long security updates will be provided. Announce the end date well in advance.

After that date, the product still exists in the field. Say plainly that it's unsupported, publish what you know, and make sure the final release leaves the device in the safest configuration you can give it.

Regulations in several markets now set expectations for support periods and vulnerability handling for connected products. The references list starting points. The applicable text is the authority, and this lesson is not.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Closing the ticket when the firmware is released',
      md: `The engineering task ends when the fixed image is signed and published, and the tracker shows "resolved". But the vulnerability ends for a given device only when that device is *running* the fix. If the fleet updates at maintenance visits, most units are exactly as exposed the day after release as the day before.

So track deployment as well as release. The back end (or the service records, for offline devices) should be able to say what fraction of the fleet runs which version. The vulnerability stays open until the remaining fraction is patched, mitigated or explicitly accepted.`,
    },
    {
      t: 'figure',
      caption:
        'An illustrative staged rollout of a security release. Each stage widens only when every unit in it has confirmed a good boot. A unit that fails to confirm reverts to the image in its other slot, and the rollout stops until the cause is known.',
      svg: `<svg viewBox="0 0 700 250" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs><marker id="dfd-l3-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
  <text x="350" y="22" text-anchor="middle" fill="var(--muted)">widen only when every unit in the stage has confirmed its boot</text>
  <rect x="10" y="40" width="140" height="60" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="80" y="65" text-anchor="middle" font-weight="600">1. bench units</text>
  <text x="80" y="87" text-anchor="middle" fill="var(--muted)">that you own</text>
  <rect x="190" y="40" width="140" height="60" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="260" y="65" text-anchor="middle" font-weight="600">2. small group</text>
  <text x="260" y="87" text-anchor="middle" fill="var(--muted)">of field units</text>
  <rect x="370" y="40" width="140" height="60" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="440" y="65" text-anchor="middle" font-weight="600">3. wider group</text>
  <text x="440" y="87" text-anchor="middle" fill="var(--muted)">a share of fleet</text>
  <rect x="550" y="40" width="140" height="60" rx="6" fill="var(--ok-soft)" stroke="var(--ok)"/>
  <text x="620" y="65" text-anchor="middle" font-weight="600">4. whole fleet</text>
  <text x="620" y="87" text-anchor="middle">fix running</text>
  <line x1="150" y1="70" x2="188" y2="70" stroke="currentColor" stroke-width="1.5" marker-end="url(#dfd-l3-arrow)"/>
  <line x1="330" y1="70" x2="368" y2="70" stroke="currentColor" stroke-width="1.5" marker-end="url(#dfd-l3-arrow)"/>
  <line x1="510" y1="70" x2="548" y2="70" stroke="currentColor" stroke-width="1.5" marker-end="url(#dfd-l3-arrow)"/>
  <line x1="80" y1="100" x2="80" y2="166" stroke="var(--warn)" stroke-width="1.5" stroke-dasharray="5 4" marker-end="url(#dfd-l3-arrow)"/>
  <line x1="260" y1="100" x2="260" y2="166" stroke="var(--warn)" stroke-width="1.5" stroke-dasharray="5 4" marker-end="url(#dfd-l3-arrow)"/>
  <line x1="440" y1="100" x2="440" y2="166" stroke="var(--warn)" stroke-width="1.5" stroke-dasharray="5 4" marker-end="url(#dfd-l3-arrow)"/>
  <text x="90" y="138" fill="var(--muted)">a unit fails to confirm</text>
  <rect x="10" y="168" width="680" height="70" rx="6" fill="var(--warn-soft)" stroke="var(--warn)"/>
  <text x="350" y="196" text-anchor="middle">that unit reverts to the image in its other slot, and the rollout stops;</text>
  <text x="350" y="220" text-anchor="middle">find the cause before any stage widens</text>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'Stage 2 of a security release goes to 20 fielded units. After two days, 19 have confirmed a good boot and one has reverted to its previous image. What do you do next?',
          kind: 'arch',
          choices: [
            {
              t: 'Widen to the next stage, since 95 % of the units succeeded',
              why: 'The same rate across the whole fleet would revert one unit in twenty. A stage exists to find a cause while it touches few units.',
            },
            {
              t: 'Push the release to every unit at once, as the fix is urgent',
              why: 'Urgency raises the cost of a bad image. A failure nobody understands would then reach the whole fleet at once.',
            },
            {
              t: 'Roll all stage-2 units back to the old release at once',
              why: 'The other 19 booted the fix correctly. Taking it off them reopens the flaw and tells you nothing about the unit that reverted.',
            },
            {
              t: 'Hold the rollout and find out why that unit reverted',
              ok: true,
              why: 'The revert did its job: that unit is running its previous image. Holding the stage keeps an unexplained failure from spreading while you find its cause.',
            },
          ],
        },
      ],
    },
    {
      t: 'worked',
      title: 'Planning the release for report A',
      problem: `Report A from the start of the lesson reaches its handler on **day 21**, counted from the day the researcher sent it. The researcher plans to publish on **day 90**. The fix for the update-package parser is expected on **day 35**, and regression flights take **14 days**. The rollout plan has three stages: a few units for **3 days**, then 10 % of the fleet for **7 days**, then everyone. Many customers install only at maintenance visits.`,
      steps: [
        {
          ask: 'What goes out on day 21, before any fix exists?',
          md: `An acknowledgement to the researcher with a realistic date. And, to customers, the interim mitigation from the decision table: restrict who can offer updates. It needs no firmware change, so customers who update only at visits can apply it at once.`,
        },
        {
          ask: 'When does the release candidate finish qualification?',
          md: `Fix on day 35, plus 14 days of regression flights: day **49**. The fix for report C goes into the same release, because the team can ship one release per quarter.`,
        },
        {
          ask: 'When does each stage start, and how much margin is left?',
          md: `Stage 1: day 49 to 49 + 3 = day **52**. Stage 2: day 52 to 52 + 7 = day **59**. Stage 3 starts on day 59, leaving 90 − 59 = **31 days** before publication.`,
        },
        {
          ask: 'What keeps the plan reversible?',
          md: `The stop rule is written before stage 1: any unit that fails to confirm halts the rollout. Each unit keeps its previous image in the other slot until the new one confirms (the confirm-or-revert scheme), so a bad image reverts without a visit. The emergency release passes the full release checklist like any other.`,
        },
        {
          ask: 'Who may still be exposed on day 90?',
          md: `Customers who install at maintenance visits may not have the fix by publication. The advisory published with the release names the fixed version and repeats the interim mitigation, so those customers can protect themselves until their visit.`,
        },
      ],
      takeaway: `Work backwards from the disclosure date using the real constraints: qualification, stages and the customer's timing. The checklist and the staged rollout stay in the plan, and the gap they leave is covered by a mitigation that needs no firmware.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: shipping a security fix',
      md: `A fix prepared in a hurry is the update most likely to fail. Keep it small: ship the fix, not the fix plus a feature, so that a regression points at one change. The fleet may run several older versions, so test the update from each version still in the field, not only from the latest one. Write the stop rule for the rollout before stage 1 begins, and check on a bench unit that a failed boot really reverts to the previous slot before any customer unit depends on it.`,
    },
    `## Measuring the patch gap

If the vulnerability stays open until devices run the fix, you need a way to measure how long that takes. The [[Patch gap]] is the time during which a fix exists but a device doesn't have it. It's worth splitting into parts, because different people control each one.`,
    {
      t: 'ascii',
      caption:
        "One vulnerability in a third-party component, seen from the device's point of view. The device is exposed for the whole line. The patch gap is the part after a fix exists.",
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
    `Three measures are useful, both per vulnerability and as a trend over time:

- **Integration gap:** the days from the upstream fix (or from the report, for your own code) to your signed release.
- **Deployment gap:** for each device, the days from your release to installation. Report the median and the slow tail (for example, the time by which 90 % of devices had updated), because the tail is where the exposure lives.
- **Never-patched fraction:** the devices that haven't installed the fix by some cut-off. Report it separately, because an average over the devices that did update hides it.

Why does the gap matter so much? Because the upstream fix is public, an adversary can study it to locate the flaw. From that day on, the gap is time in which the flaw is easier to find than it was before, while your devices still have it.

Measuring the gap is how you find out which part is slow: your advisory monitoring, your release process or your deployment channel.

### Worked example: one fix, two customers

Let's follow one fix along the timeline. An RTOS supplier publishes it on day 0. Then:

1. The component owner sees the advisory on day 3.
2. Triage finds the product affected on day 5.
3. The pin is moved and a release is built by day 12.
4. Regression flights finish on day 26.
5. The signed release is published on day 28.

The integration gap is **28 days**. Of those, 14 were testing (day 12 to day 26), and 3 were time when nobody had noticed.

Now the deployment side, for two customers:

- A connected customer's fleet updates on day 30. The deployment gap is 30 − 28 = 2 days, and the patch gap is 30.
- A customer who updates at quarterly maintenance installs it on day 95. The deployment gap is 95 − 28 = 67 days, and the patch gap is 95.

To improve the first number, shorten the noticing and the testing. For the second customer, only a mitigation that doesn't need a firmware change helps before day 95.`,
    {
      t: 'worked',
      title: 'Reading a deployment curve',
      problem: `Your release with a fix is published on **day 28**, counted from the upstream fix on day 0. The fleet is **1,000** devices. Installations in each week after release: week 1: **400**, week 2: **250**, week 3: **150**, week 4: **80**. At the day-120 review, the remaining **120** devices have not updated.`,
      steps: [
        {
          ask: 'What fraction of the fleet runs the fix at the end of each week?',
          md: `Cumulative installs: 400 (**40 %**), 650 (**65 %**), 800 (**80 %**), 880 (**88 %**).`,
        },
        {
          ask: 'Within which week did the median device install it?',
          md: `The 500th device falls in week 2 (between 400 and 650). So the median deployment gap is at most 14 days, and the median patch gap at most 28 + 14 = **42 days**.`,
        },
        {
          ask: 'When did coverage reach 90 %?',
          md: `Never: it stopped at 88 %. **120** devices, **12 %** of the fleet, have no fix at day 120. A report of "median 42 days" on its own would hide them.`,
        },
        {
          ask: 'What do you do about the 12 %?',
          md: `Find out why each group hasn't updated before pushing anything at them: offline, waiting for a maintenance window, or failing to install. A device that tried and failed needs diagnosis, not another forced attempt. For the others, offer a mitigation outside the device, or record the operator's acceptance.`,
        },
      ],
      takeaway: `Report the median, the time to 90 % coverage and the never-patched fraction together. Each points at a different part of the deployment channel, and only the last one tells you who is still exposed.`,
    },
    { t: 'callout', kind: 'note', md: PAPER },
    {
      t: 'exercise',
      prompt: `A fictional fleet has 2,000 devices. A fix for a component flaw is published upstream on day 0, and your release containing it is published on day 30.

- 1,200 connected devices install it on day 37.
- 600 devices are updated by technicians at scheduled visits; treat them all as updated on day 90.
- 200 devices are on isolated networks and have not been updated by the day-120 review.

**Calculate the mean patch gap, in days from the upstream fix, for the devices that did update.** Then answer on paper: what does this number hide, and what would you report alongside it? Which part of the gap would you attack first, and how?`,
      hints: [
        'For one device, the patch gap is the day it installed the fix minus the day the upstream fix was published (day 0).',
        'The two groups are different sizes, so weight each group by its size: (1,200 × 37 + 600 × 90) ÷ 1,800.',
        "For the paper part, notice that the 200 devices aren't in the average at all. What fraction of the fleet is that?",
      ],
      answer: { type: 'number', value: 54.7, tol: 0.5, unit: 'days' },
      solution: `Each device's patch gap is counted from day 0, so the connected devices have a gap of 37 days and the visit-updated ones have 90. There are 1,200 + 600 = 1,800 devices that did update, and we weight each group by its size:

**Mean patch gap for updated devices** = (1,200 × 37 + 600 × 90) ÷ 1,800 = (44,400 + 54,000) ÷ 1,800 = **54.7 days**.

**What it hides.**
- 200 devices, **10 %** of the fleet, are still unpatched at day 120 and don't appear in the figure. Report the never-patched fraction separately, with a plan for those devices: a mitigation on their network, a site visit, or a recorded acceptance by their operator.
- The mean blends two very different populations. The median device (a connected one) had a gap of 37 days, and the slow group had 90. Report both, or report the time to 90 % coverage (here day 90, since 1,800 of 2,000 is exactly 90 %).

**Where to attack.**
- The integration gap is 30 days and applies to *every* device, so it's the first target. Find out how many of those days passed before anyone noticed the advisory, and how many were testing.
- For connected devices the deployment gap is only 7 days, so there's little to gain there.
- For the visit-updated group the deployment gap is 60 days, and it's set by the maintenance schedule. A firmware fix can't beat that. So prepare a mitigation that doesn't need a visit, and give operators the information they need to decide whether to bring a visit forward.`,
    },
    `## Verifying the defence

You test a vulnerability process the same way you test a fire procedure: with a drill. Here are five to run.

- **Contact drill.** Send a test report to the published address from an outside account. Measure the time to a human acknowledgement. Check that \`security.txt\` hasn't expired.
- **Inventory drill.** Pick a component at random and ask "which released versions of which products contain version X?". The answer should take minutes, and it should come from SBOMs and not from someone's memory.
- **Presence drill.** Pick a function in a third-party library and ask whether it's in last year's release. The archived map file should answer it.
- **Deployment query.** Ask what fraction of the fleet runs the latest security release. If nobody can say, the patch gap isn't being measured.
- **Tabletop exercise.** Walk through a serious, fictional report with the people who would handle a real one: who decides, who talks to the reporter, who signs, how the customer hears. Write down every point where someone said "I assume that...".

## Harder application: a flaw in a product past end of support

Here's a situation to work through on paper. A product line reached its announced end of support eight months ago. Around 3,000 units are still in use, some by customers who bought them recently from a distributor's remaining stock. A researcher reports a flaw in its radio protocol handler that allows an adjacent adversary to reset the device repeatedly. The researcher also states that the same code is in the current product, which can be patched.

Decide what you owe to the users of the old product, and write the advisory text for it. Consider these points:

- Was "end of support" communicated at the point of sale?
- What can be offered without a firmware release (a configuration change, guidance, a trade-in)?
- Does a one-off patch for the old product set a precedent, and is that a reason not to do it?
- What will the researcher's publication say either way?
- How does the timing of the fix for the *current* product interact with disclosure of the flaw in the *old* one, given that publishing one reveals the other?

There is no single right answer. A good answer names who decides, records the decision and its reasons, and doesn't leave users to find out from someone else.`,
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
          why: 'The match shows that the component is present. To find out whether the affected code is linked, reachable and exploitable, you need the build configuration, the map file and the threat model.',
        },
        {
          t: 'The product is vulnerable, because feeds only match when the flaw is exploitable',
          why: 'Feeds compare names and version ranges. They know nothing about your configuration or your call paths.',
        },
        {
          t: 'Nothing, because automated matches are false positives in most cases for firmware',
          why: 'Many matches do turn out not to affect the product. But each one still needs the analysis that shows it, and some of them are real.',
        },
        {
          t: 'The supplier has confirmed your product is on its list of affected customers',
          why: 'A supplier publishes an advisory for the component. The supplier usually has no idea which products embed it.',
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
          why: 'This states the precondition precisely. The rating then follows from how well that key is protected, and it changes if another caller is ever added.',
        },
        {
          t: 'Not reachable, because authentication makes the function impossible to call',
          why: 'Authentication narrows down who can reach the function. An authorised station, a stolen key or a flaw in the MAC check would all still lead there.',
        },
        {
          t: 'Reachable by anyone, because any function in the image can be called by an attacker',
          why: 'That would be true only after some other flaw had already let the attacker hijack control flow, and that other flaw would be a separate finding.',
        },
        {
          t: 'Unknown, because reachability can only be decided by running an exploit',
          why: 'You can answer the question by analysing the call paths from the entry points. No exploit is needed for that.',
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
          why: "The base score describes the single vulnerable device. It doesn't capture that the secret obtained is shared, or that physical possession is the normal state for a product on sale.",
        },
        {
          t: 'CVSS cannot express physical attacks at all, so the score must be a mistake',
          why: 'Physical is one of the defined attack-vector values, so CVSS can express it. The limitation is in what the resulting number leaves out.',
        },
        {
          t: 'Physical attacks should always score 10, because hardware access defeats everything',
          why: "Many physical-access flaws affect one device and nothing else. What makes this case serious is the shared key. Physical access as such isn't the issue.",
        },
        {
          t: 'The score is fine; a modest number means the flaw can be accepted without analysis',
          why: "The number was computed without any knowledge of the product's key architecture. It can't stand in for a triage that takes that architecture into account.",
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
          why: 'A configuration change makes the parser unreachable today, at a small functional cost. The patch then removes the flaw itself.',
        },
        {
          t: 'Skip qualification and release the patch tomorrow, because security outranks testing',
          why: 'An unqualified image risks leaving devices unusable. That swaps a possible attack for a certain outage.',
        },
        {
          t: 'Wait three weeks in silence, because announcing a flaw before the fix exists helps attackers',
          why: 'Some customers could protect themselves with one setting. Silence leaves them exposed without knowing it.',
        },
        {
          t: 'Record the flaw as accepted, because an optional feature cannot be a real risk',
          why: 'An optional feature is still enabled on some devices, and on those devices the parser is reachable.',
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
          why: 'With those four things on record, someone else can check the reasoning, and the decision gets revisited when circumstances change.',
        },
        {
          t: 'A CVSS base score under 4.0, since low-rated findings never need fixing',
          why: "A generic low score can understate the effect in a particular product. It also isn't a decision made by anyone accountable.",
        },
        {
          t: 'The absence of any public exploit code, since unexploited flaws are harmless',
          why: "Exploits aren't always published. And the fact that none exists today gives you no assurance for the lifetime of a device.",
        },
        {
          t: 'Agreement among the developers that the fix would be inconvenient to make',
          why: "Inconvenience is a cost to weigh. On its own, it doesn't assess what the flaw exposes.",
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
          why: "Exposure ends device by device, when each one runs the fix. A published release changes nothing on a unit that hasn't installed it.",
        },
        {
          t: "Closed, because the vendor's duty ends when a fixed image is made available",
          why: 'The engineering task is complete. But nearly half the devices are still exactly as exploitable as they were before.',
        },
        {
          t: 'Closed, because 55 % is a majority and the remainder is statistically unlikely to be attacked',
          why: "An adversary can choose targets. Being fewer in number doesn't protect the unpatched units.",
        },
        {
          t: 'Reopened as a new vulnerability, because slow deployment is a separate flaw in the code',
          why: "It's the same flaw. Deployment speed is a process measure, and it belongs in the patch-gap figures.",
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
          why: "No engineering at all happened in that time. You can remove most of it by subscribing the owner to the supplier's advisories, or by matching feeds against the SBOM.",
        },
        {
          t: 'The 7 days of deployment, because devices should install updates on the day of release',
          why: 'A week for the median device is already short, and a staged rollout takes some days on purpose.',
        },
        {
          t: 'The 14 days of integration and test, because a pin change needs no testing',
          why: 'A new component version can change behaviour. The time spent testing is what protects the fleet from a bad update.',
        },
        {
          t: 'None, because the gap only starts counting when your own release is published',
          why: 'The flaw has been easier to find ever since the upstream fix became public. So the clock starts on that day.',
        },
      ],
    },
  ],
} satisfies Lesson;
