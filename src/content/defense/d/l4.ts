import { C, PAPER } from './util.ts';
import type { Lesson } from '../../../core/types.ts';

const TREE = C`
GOAL: run attacker-chosen firmware on a customer's Skylark flight controller
 |
 OR
 |
 +-- 1. Make the device accept an image the vendor never approved
 |    OR
 |    +-- 1.1 Obtain a genuine production signature on a malicious image
 |    |    OR
 |    |    +-- 1.1.1 Copy the signing key from the build system          [insider / remote on vendor]
 |    |    +-- 1.1.2 Insert code into a release before it is signed      [insider / remote on vendor]
 |    |
 |    +-- 1.2 Exploit the package parser, which runs BEFORE the signature check
 |    |    AND
 |    |    +-- 1.2.a Find a parser flaw (needs the firmware to study)    [anyone with an image]
 |    |    +-- 1.2.b Deliver a crafted package over the telemetry radio  [adjacent]
 |    |
 |    +-- 1.3 Make the signature check return "valid" by a fault         [physical, laboratory]
 |
 +-- 2. Install a genuine but OLD release, then use a flaw fixed since
 |    AND
 |    +-- 2.1 Obtain an old signed package (public download archive)     [remote]
 |    +-- 2.2 Device accepts a lower version than it is running          [adjacent or local]
 |    +-- 2.3 Exploit the known flaw in the old release                  [adjacent]
 |
 +-- 3. Write the flash directly, bypassing the updater
      OR
      +-- 3.1 Use the SWD header on the board (left open in production)  [physical, basic tools]
      +-- 3.2 Reprogram the flash chip out of circuit                    [physical, laboratory]
`;

const RISK_ROW = C`
Risk R-07       Old signed release reinstalled and a fixed flaw used (tree branch 2)
Asset           Control of the vehicle
Attacker        Adjacent (in radio range), public technique
Likelihood      3 of 5     Impact  4 of 5     Score  12
Controls        Preventive: monotonic security version checked by the bootloader (planned, 3 weeks)
                Detective:  bootloader counts and reports refused downgrades
                Responsive: ground station alerts the operator; old packages withdrawn from the archive
After controls  Likelihood 1     Impact 4     Score 4
Residual risk   An attacker with a production signature can still set any version (see R-02)
Constraint      One flash word per security-version step in a one-time-programmable area: limits
                the number of security-relevant releases over the product's life
Verified by     Test UPD-14: package with version below the stored floor is refused on a test unit
Owner / review  Firmware lead; reviewed at each release
`;

export default {
  id: 'def-d-attack-to-control',
  title: 'Mapping attacks to controls and prioritising by risk',
  minutes: 70,
  summary:
    'A threat list tells you what could happen. In this lesson you add three things to it. An attack tree shows how each threat would be carried out. A control map shows what stops, notices and answers each step. And a risk estimate under real constraints tells you what to fix first and what to write down as accepted.',
  skills: ['def-d-attack-tree', 'def-d-control-map', 'def-d-risk-rank'],
  blocks: [
    `## Why a threat list needs further analysis

You built a threat model in the **Embedded threat modelling** lesson in Embedded Security. It answers *what are we protecting and from whom*, and it produces a list of threats.

The list leaves three questions open:

- Which weakness would an attacker use first?
- Does a proposed fix block a path, or does it only make one step less convenient?
- What stays exposed once the available effort is spent?

These questions matter because security effort is always limited. A team that works from the list alone tends to fund the items that are argued for most strongly.

This lesson adds the analysis that turns the model into an ordered plan. It has four parts: decompose each attacker objective into steps, attach controls to steps, estimate risk under the product's constraints, and record what remains.

### The example we'll use throughout

We'll work with a fictional flight controller called Skylark. Its team has a one-page threat model with assets, adversaries, entry points and fourteen threats. Release is in ten weeks. After features and testing, eight engineer-weeks are left for security work. Four mitigations have been proposed:

- encrypt update packages, so that the firmware is harder to analyse;
- lock the debug header;
- move the signing key off the build server;
- stop the bootloader accepting older versions.

Each one addresses a real weakness. To choose among them, and to state what is left open afterwards, the team needs the methods in this lesson.

## The inputs you already have

Everything here starts from the threat model, so here's a short reminder of its four terms:

- **Assets** are what would hurt if read, changed or made unavailable.
- A [[Trust boundary]] is a line across which you don't control what arrives.
- **Entry points** are the places where something crosses such a line.
- The [[Attack surface]] is the set of all entry points, physical ones included.

If any of those is unfamiliar, revisit the earlier lesson first.

For the worked example, the slice of the Skylark model we need is its firmware-update path:`,
    {
      t: 'ascii',
      caption:
        'The fictional Skylark update path. The dashed lines are trust boundaries, and the numbered arrows are entry points.',
      text: `   vendor side              :   operator side                  :   vehicle
                            :                                  :
  build + sign --> release  :   ground-station laptop          :   +-----------------------------+
  system           archive -(1)-> downloads package            :   | flight controller MCU       |
                 (public)   :        |                         :   |  ROM > bootloader > app     |
                            :        +--(2) telemetry radio ~~~~~~>|  updater: parse, verify,    |
                            :        +--(3) USB cable ------------>|  write slot B, reboot       |
                            :                                  :   |  SWD header (4)   flash (5) |
                            :                                  :   +-----------------------------+

  Assets: control of the vehicle in flight; the fleet's trust in vendor signatures;
          the firmware itself (intellectual property); availability (the vehicle can fly).`,
    },
    `## Describing attackers by capability and objective

Who are you defending against? "A hacker" doesn't work as a design input, because it gives you nothing to design against. Two properties do: what the attacker can *reach and do*, and what they *want*.

### Capability

The earlier lesson introduced a capability table. For defensive analysis, it helps to pin five levels down by what each one requires, because the requirement is what your controls change:

| Level | Position | What they need | Skylark example |
|---|---|---|---|
| **Remote** | anywhere with network reach | an exposed service or a path through vendor or operator infrastructure | the release archive, the vendor's build system |
| **Adjacent** | within radio range or on the same local network or bus | a compatible radio or bus adapter | the telemetry link during a flight |
| **Local** | able to use the device's normal interfaces, or already running code at low privilege | a cable, a user account, a companion app | the USB port on the bench |
| **Physical, basic tools** | holds a unit, can open it | screwdrivers, a debug probe, a USB-serial adapter, a soldering iron | the SWD header |
| **Physical, laboratory** | holds one or more units for weeks | fault-injection or side-channel equipment, rework station, expertise | glitching the signature check |

In practice, each level includes the ones above it in the table: someone with a laboratory also has a radio.

Two cautions go with this ladder:

- *Insider or supply-chain* access (the earlier lesson's fifth row) cuts across it. It's a position inside your trust boundary, and the two previous lessons addressed it.
- Physical doesn't mean unlikely. For a product that is sold, "holds a unit" costs the purchase price.

### Objective

The same capability aimed at different goals takes different paths, and you'd defend those paths differently. For Skylark, an attacker might want to:

- take control of a vehicle in flight (safety, liability);
- ground a customer's fleet (availability);
- copy the firmware to clone the product or find flaws (intellectual property);
- unlock a paid feature on a unit the attacker owns.

An attacker description combines one capability with one objective. Two examples: *an adjacent attacker who wants control of a vehicle in flight*, and *an owner with basic tools who wants to unlock a feature*. Write three to five of these for a product. They become the roots of the trees.

## Attack trees

An attacker description says what someone wants. It doesn't say how they'd get it. An [[Attack tree]] fills that in by decomposing one objective into the steps that could achieve it. It's built like this:

- The **root** is the attacker's objective.
- Each node is refined into children joined by **OR** (any one child suffices) or **AND** (all children are needed).
- You stop refining when a **leaf** is a concrete action whose required capability you can state.

Two rules of reading make the tree useful to you as a defender:

- **To cut an AND node, block any one child.** The attacker needs them all.
- **To cut an OR node, you must block every child.** The attacker needs only one, and will take the cheapest.

The same logic gives you costs. The cost of a path is set by its most demanding step, and the cost of the objective is the cost of its cheapest path. So a defence that makes an already expensive path more expensive changes nothing while a cheap path stays open.

Here is the tree for one Skylark objective. Read it from the goal downwards.`,
    {
      t: 'code',
      lang: 'text',
      status: 'pseudo',
      code: TREE,
      caption:
        'Attack tree for one objective against the fictional Skylark update path. Each leaf carries the minimum capability it needs. This is an analysis aid drawn at mechanism level. It is not a procedure.',
      explain: [
        {
          lines: '7-10',
          md: 'Branch 1.1 never touches the device. It is the subject of the **Secure coding gates, code signing and release integrity** lesson. It defeats every on-device control, because the resulting image is genuinely signed.',
        },
        {
          lines: '12-15',
          md: 'This is an AND node. A flaw in a parser is only useful if crafted input can be delivered to it. The branch exists because of an ordering error: untrusted data is parsed before it is authenticated.',
        },
        {
          lines: '17',
          md: "The **Fault injection and glitching** lesson in Embedded Security covers this leaf. It isn't the likely path. It's listed so that the decision about it is explicit.",
        },
        {
          lines: '19-23',
          md: "All three leaves are needed. The attacker doesn't need a new flaw or a forged signature, because every byte installed is authentic. This is the rollback weakness from the **Secure firmware updates** lesson, seen as a path.",
        },
        {
          lines: '25-28',
          md: "These are paths that go around the updater. If secure boot verifies the image at every start, writing the flash isn't sufficient by itself, and 3.2 needs a further step. An open debug port usually gives much more than flash access.",
        },
      ],
    },
    {
      t: 'predict',
      q: 'Branch 2 is an AND of three leaves: obtain an old signed package (2.1), the device accepts a lower version (2.2), exploit the old flaw (2.3). The team can afford to work on one leaf. Which choice cuts the branch most reliably?',
      choices: [
        {
          t: 'Block 2.2: make the device refuse versions below a stored floor',
          ok: true,
          why: "Blocking any one leaf cuts an AND node, so pick the leaf that's fully under your control and can be tested. The version check is in your bootloader, and it has a clear pass/fail test.",
        },
        {
          t: 'Block 2.1: delete old packages from the download archive, so nobody can obtain one',
          why: "You can't recall copies that were already downloaded, and every customer who updated holds one. Withdrawal is worth doing, but it doesn't make the leaf unreachable.",
        },
        {
          t: 'Block 2.3: fix every flaw in every old release, so reinstalling one gains nothing',
          why: "The way you fix an old release is to replace it, and replacing it is exactly what the attacker is undoing. You also can't fix, in advance, flaws in old code that nobody knows about yet.",
        },
        {
          t: 'All three must be blocked, because leaving any leaf open leaves the branch open',
          why: "That's the rule for an OR node. Under AND the attacker needs every leaf, so one reliable block is enough.",
        },
      ],
      reveal:
        'The tree turns "rollback is a risk" into a choice between three places to intervene, and it shows that the three aren\'t equally good. Withdrawing old packages is still a sensible *additional* measure, because it costs almost nothing and removes the easiest source. The reliable cut is the one enforced on the device.',
    },
    {
      t: 'figure',
      caption:
        'The two cutting rules on branches 2 and 3 of the Skylark tree. Blocking one leaf under AND removes the branch; blocking one leaf under OR leaves the other leaf as a path.',
      svg: `<svg viewBox="0 0 700 280" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <text x="168" y="20" text-anchor="middle" font-weight="600">AND: block any one child</text>
  <text x="530" y="20" text-anchor="middle" font-weight="600">OR: block every child</text>
  <rect x="38" y="34" width="260" height="40" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="168" y="59" text-anchor="middle">2. install an old release</text>
  <line x1="168" y1="74" x2="60" y2="140" stroke="currentColor" stroke-width="1.5"/>
  <line x1="168" y1="74" x2="168" y2="140" stroke="currentColor" stroke-width="1.5"/>
  <line x1="168" y1="74" x2="276" y2="140" stroke="currentColor" stroke-width="1.5"/>
  <rect x="146" y="92" width="44" height="22" rx="4" fill="var(--surface)" stroke="var(--line)"/>
  <text x="168" y="108" text-anchor="middle" font-size="13">AND</text>
  <rect x="8" y="140" width="104" height="52" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="60" y="161" text-anchor="middle" font-weight="600" font-size="13">2.1</text>
  <text x="60" y="181" text-anchor="middle" font-size="13">old package</text>
  <rect x="116" y="140" width="104" height="52" rx="6" fill="var(--ok-soft)" stroke="var(--ok)" stroke-width="2"/>
  <text x="168" y="161" text-anchor="middle" font-weight="600" font-size="13">2.2</text>
  <text x="168" y="181" text-anchor="middle" font-size="13">lower version</text>
  <rect x="224" y="140" width="104" height="52" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="276" y="161" text-anchor="middle" font-weight="600" font-size="13">2.3</text>
  <text x="276" y="181" text-anchor="middle" font-size="13">old flaw</text>
  <text x="60" y="212" text-anchor="middle" font-size="13" fill="var(--muted)">open</text>
  <text x="168" y="212" text-anchor="middle" font-size="13" fill="var(--muted)">blocked</text>
  <text x="276" y="212" text-anchor="middle" font-size="13" fill="var(--muted)">open</text>
  <rect x="38" y="226" width="260" height="40" rx="6" fill="var(--ok-soft)" stroke="var(--ok)"/>
  <text x="168" y="251" text-anchor="middle">branch cut: 2.2 is required</text>
  <line x1="350" y1="30" x2="350" y2="270" stroke="var(--line)" stroke-width="1"/>
  <rect x="400" y="34" width="260" height="40" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="530" y="59" text-anchor="middle">3. write the flash directly</text>
  <line x1="530" y1="74" x2="460" y2="140" stroke="currentColor" stroke-width="1.5"/>
  <line x1="530" y1="74" x2="600" y2="140" stroke="currentColor" stroke-width="1.5"/>
  <rect x="510" y="92" width="40" height="22" rx="4" fill="var(--surface)" stroke="var(--line)"/>
  <text x="530" y="108" text-anchor="middle" font-size="13">OR</text>
  <rect x="400" y="140" width="120" height="52" rx="6" fill="var(--ok-soft)" stroke="var(--ok)" stroke-width="2"/>
  <text x="460" y="161" text-anchor="middle" font-weight="600" font-size="13">3.1</text>
  <text x="460" y="181" text-anchor="middle" font-size="13">SWD header</text>
  <rect x="540" y="140" width="120" height="52" rx="6" fill="var(--bad-soft)" stroke="var(--bad)"/>
  <text x="600" y="161" text-anchor="middle" font-weight="600" font-size="13">3.2</text>
  <text x="600" y="181" text-anchor="middle" font-size="13">flash off board</text>
  <text x="460" y="212" text-anchor="middle" font-size="13" fill="var(--muted)">blocked</text>
  <text x="600" y="212" text-anchor="middle" font-size="13" fill="var(--muted)">open</text>
  <rect x="400" y="226" width="260" height="40" rx="6" fill="var(--bad-soft)" stroke="var(--bad)"/>
  <text x="530" y="251" text-anchor="middle">still open through 3.2</text>
</svg>`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'For the objective in the tree, assume the cheapest open path is 3.1 (basic tools on the SWD header). The team proposes two weeks of work on redundant, fail-closed signature verification against glitching (leaf 1.3). How does that change the cost of the objective?',
          kind: 'security',
          choices: [
            {
              t: 'It rises to laboratory level',
              why: 'Only the cost of path 1.3 rises, and that path already needed a laboratory. The attacker takes the cheapest path, and that path is unchanged.',
            },
            {
              t: 'It doubles, because there are two checks',
              why: 'Costs in a tree do not add up across paths. The objective costs what its cheapest path costs.',
            },
            {
              t: 'Not at all while 3.1 stays open',
              ok: true,
              why: 'The objective costs as much as its cheapest path, and 3.1 needs only basic tools. Making the already expensive path 1.3 dearer changes nothing until the cheap path is closed.',
            },
            {
              t: 'It rises for physical attackers only',
              why: 'Path 3.1 is physical too, and it needs only basic tools. Hardening leaf 1.3 does nothing to it.',
            },
          ],
        },
      ],
    },
    `## From steps to controls

The tree gives you a list of steps. Now you attach defences to them. A [[Security control]] is anything that changes the outcome of an attack step. It helps to sort controls by *when* they act:

| Type | What it does | Examples on an embedded device |
|---|---|---|
| **Preventive** | makes the step impossible or more costly | signature verification, a locked debug port, input validation, memory protection, an authenticated command channel |
| **Detective** | makes the step, or its attempt, visible | counters of rejected packages, a tamper switch, boot-measurement reports, log records sent to the ground station, anomaly checks |
| **Responsive** | limits damage and restores a good state once the step is detected or has succeeded | rate limiting and lockout, erasing keys on tamper, falling back to a known-good image, revoking a key, withdrawing a release, notifying the operator |

Most effort goes into preventive controls, and preventive controls fail. They fail through a bug, through a bypass nobody thought of, or because the attacker has a capability above the one you designed for.

That's the reason for **defence in depth**: each important path meets more than one control, of more than one type, so that a single failure is noticed and survivable. A leaf with only a preventive control has no second chance. A leaf with no control at all is either an oversight or an accepted risk, and the record should say which.

So for every leaf, fill three cells, one per control type. Then, for each control, fill a fourth: **how it is verified**.

### Worked example: control map for the Skylark update path

Here is that table filled in for the leaves of the Skylark tree. The last column records where the product stands today.

| Leaf | Preventive | Detective | Responsive | State today |
|---|---|---|---|---|
| 1.1.1 key copied from build system | key in an HSM, dual control | signing log reconciled with releases | key revocation procedure; advisory | **gap:** key is a CI secret |
| 1.1.2 code inserted before signing | protected branches, review of build files, reproducible build | independent rebuild comparison | withdraw release; security-version bump | partly in place |
| 1.2.a parser flaw found | host fuzzing of the parser, sanitizers | fuzz crashes in CI | patch process (previous lesson) | in place |
| 1.2.b crafted package delivered by radio | authenticate the update command; verify the signature over the whole package **before** parsing its contents; refuse updates while airborne | count and report rejected packages | lock the update function after repeated failures until a wired reset | **gap:** parser runs first, no in-flight interlock |
| 1.3 fault during signature check | redundant, fail-closed verification (Fault injection lesson) | reset-cause and glitch-detector flags, where the MCU provides them | none on a unit the attacker holds | accepted, see below |
| 2.2 lower version accepted | monotonic security version checked by the bootloader | count of refused downgrades | operator alert | **gap:** no version floor |
| 3.1 SWD header open | debug port locked in production configuration | production test reads back the lock state on every unit | quarantine units that fail the check | **gap:** left open |
| 3.2 flash reprogrammed out of circuit | secure boot verifies the image at each start | boot failure counter | fall back to slot A; refuse to arm | in place |

The map shows several things that the threat list didn't.

First, four gaps are visible as empty or weak cells.

Second, look at leaf 1.2.a. Its control ("fuzz the parser") lowers the chance that a flaw exists, but it can't prove there isn't one. So branch 1.2 should really be cut at 1.2.b.

Third, remember the proposal to **encrypt update packages**. It doesn't appear anywhere as a preventive control for this objective. It makes 1.2.a slightly harder for an attacker who lacks a unit, and no harder at all for one who has a unit while 3.1 is open.

## Public catalogues as checklists

Your tree contains the steps *you* thought of. What about the ones you didn't? Public catalogues exist so that you can check your thinking against other people's experience. Three are useful for embedded work, and you need to know what question each one answers:

| Catalogue | What it catalogues | The question it answers | Where it fits |
|---|---|---|---|
| **MITRE EMB3D** | threats to embedded devices, organised by the properties a device has (its hardware, system software, application software and networking), each mapped to mitigations | "Given the features my device has, which threats apply and what mitigations are known?" | checking leaves and preventive controls for completeness |
| **CWE** (Common Weakness Enumeration) | classes of weakness in software and hardware: the *kinds of mistake* that lead to vulnerabilities | "What is the proper name for this defect, how is this class detected, and how is it avoided?" | labelling findings; turning one bug into a rule that catches its relatives |
| **MITRE ATT&CK for ICS** | tactics and techniques that adversaries have used against industrial control systems, organised by the adversary's goal at each stage of an operation | "Once someone is in the system, what do they do next, and would we see it?" | checking detective and responsive controls at system level |

### How to use each one

**EMB3D.** List your device's properties (has a debug port, has a bootloader that accepts updates, has a radio, stores keys in flash), and read the threats attached to each. Every threat should already be a leaf in a tree, or a line marked "not applicable, because...". Any threat that is neither is a gap in your analysis. EMB3D groups its mitigations by how demanding they are to implement, which helps when you're planning.

**CWE.** Tag each finding from review or testing with its weakness class, as the **Memory-safety defects: buffer overflows** lesson did. The class entry tells you what else to look for.

**ATT&CK for ICS.** It describes behaviour across a whole plant or vehicle system more than weaknesses inside one device. Use it when your device is a component of such a system and you're deciding what it should log and report.

These catalogues are revised regularly, and their identifiers change between versions. So cite the version you used, and look entries up at the source. This lesson deliberately quotes none.`,
    {
      t: 'callout',
      kind: 'mistake',
      title: 'Using a catalogue as the threat model',
      md: `Here's how it goes wrong. A team exports every entry of a catalogue into a spreadsheet, writes "mitigated" or "N/A" in each row, and files it as the threat model.

The result is long and looks thorough, and it's useless for decisions. It contains no assets, no attacker, no paths, and no way to tell which of three hundred rows matters for this product.

Catalogues are generic by design. Start from your assets, attackers and trees, and then use the catalogue to ask "what did we miss?". The direction matters: your model first, the checklist second.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'In your control map, one leaf has a preventive control, and its detective and responsive cells are empty with no note. The preventive control has a test, and the test passes. What is missing?',
          kind: 'arch',
          choices: [
            {
              t: 'Nothing, because the preventive control is verified',
              why: 'The test shows the control works as designed today. Preventive controls still fail through bugs, bypasses or a stronger attacker, and nothing here would notice.',
            },
            {
              t: 'A second control type, or a recorded acceptance',
              ok: true,
              why: 'With a preventive control alone, a single failure goes unnoticed and unanswered. Either add a control that notices or limits it, or record that the gap is accepted and why.',
            },
            {
              t: 'A second preventive control of the same kind',
              why: 'Two barriers that fail the same way give no second chance. Depth comes from more than one type of control.',
            },
            {
              t: 'A catalogue entry that confirms the leaf is real',
              why: 'Catalogues help you find missing leaves. They say nothing about how this leaf is defended.',
            },
          ],
        },
      ],
    },
    `## Estimating risk under real constraints

You now have paths and controls, with gaps. To decide which gap to close first, you need some way to compare them. That's what a risk estimate is for.

Risk combines two estimates. How **likely** is it that this path is used successfully? And how bad is the **impact** if it is?

You can't measure either one for a product that hasn't been attacked yet. What you can do is define **ordinal scales** (scales that put things in order without measuring the distance between them) with written criteria. Then two people rate the same path the same way, and the reasoning is open to challenge.

| Score | Likelihood: the cheapest path needs... | Impact: the worst credible result is... |
|---|---|---|
| 5 | a remote attacker, no credentials, a published technique | harm to people, or compromise of the whole fleet |
| 4 | an adjacent attacker, or basic tools on a unit, with a published technique | full control of one vehicle; loss of a customer's fleet availability |
| 3 | adjacent or local access plus one further precondition | one device disabled until serviced; significant data exposed |
| 2 | laboratory equipment, or an insider defeating one control | loss of intellectual property; a paid feature unlocked |
| 1 | several independent controls failing together | a nuisance that recovers without intervention |

Multiplying the two gives you a number for sorting. Treat it as that and no more, for two reasons:

- The scales are ordinal, so 12 isn't "twice as bad" as 6.
- Two risks with the same product can be very different things: one frequent and trivial, the other rare and catastrophic.

What if a ranking by score disagrees with the team's judgement? Look at why. Sometimes the judgement is bias, and sometimes the scale is missing something. Either is worth finding out. And keep the highest-impact rows in view whatever their score.

NIST SP 800-30 describes risk assessment of this kind in general. The automotive standard ISO/SAE 21434 rates *attack feasibility* in a comparable way.

Each risk goes into a **risk register**. It has one row per risk, with its path, scores, controls, the estimate after controls, and what remains. Here is one such row.`,
    {
      t: 'code',
      lang: 'text',
      status: 'pseudo',
      code: RISK_ROW,
      caption: 'One row of a risk register for the fictional product. The scores use the scales above.',
      explain: [
        {
          lines: '1-4',
          md: 'The risk is tied to a tree branch, an asset and an attacker description. That lets anyone re-derive the scores.',
        },
        {
          lines: '5-7',
          md: 'There is one control of each type here. The preventive one carries its cost.',
        },
        {
          lines: '9',
          md: "This line says what the controls don't cover, and points to the row that does cover it.",
        },
        {
          lines: '10-11',
          md: 'This is the constraint the control imposes on the product. Whether a version floor consumes one-time-programmable bits depends on the chip and the bootloader design, so check yours.',
        },
        {
          lines: '12',
          md: 'A control without a test is only a hope. The test identifier links the register to the verification plan.',
        },
      ],
    },
    {
      t: 'worked',
      title: 'Scoring a second objective: copying the firmware',
      problem: `Take a different Skylark objective from the one in the tree: *an attacker wants a copy of the firmware* (intellectual property). Three paths are open today: download an update package from the public release archive (packages aren't encrypted yet), read the flash through the open SWD header (basic tools, as in leaf 3.1), or read the flash chip out of circuit (laboratory). Score the objective with this lesson's scales. It is scored here on its own, separately from the rows in the exercise below.`,
      steps: [
        {
          ask: 'Which path is cheapest, and what likelihood does it give?',
          md: `The download: a remote attacker, no credentials, and no technique beyond fetching a public file. Likelihood **5**.`,
        },
        {
          ask: 'What is the impact, and the score?',
          md: `Loss of intellectual property: impact **2**. Score 5 × 2 = **10**.`,
        },
        {
          ask: 'Lock the debug port (M3) alone. What is the score now?',
          md: `Still **10**. The cheapest path, the public download, is untouched, so the likelihood stays at 5.`,
        },
        {
          ask: 'Encrypt packages (M4) alone, and then both together?',
          md: `With M4 alone, and assuming the package key can't be got more cheaply, the cheapest path left is the SWD header with basic tools: 4 × 2 = **8**. With M3 and M4 together, only the laboratory path remains: 2 × 2 = **4**.`,
        },
        {
          ask: 'How do you put the first control in without harming units?',
          md: `M3 goes first, because it also cuts paths for the other objectives. Locking the debug port is a production-configuration change, and some lock settings are permanent. So lock a development unit first, confirm that it still boots and updates through the normal path and that the factory test reads the lock state back, then apply it in production. M4 waits until this objective is weighed against the others.`,
        },
      ],
      takeaway: `A control changes the score only when it closes the cheapest path, and controls can depend on each other: here neither one alone gets below 8, and together they take the objective from 10 to 4. Re-score the objective after each step instead of scoring each control on its own.`,
    },
    `### The constraints

The register row above had a line called "Constraint". That line is where embedded work differs from server work. A server team can usually add a control and pay for it in money. An embedded team pays in resources the product doesn't have to spare. And if a control breaks the product's purpose, the next engineer will remove it.

For each candidate control, write the cost in these five terms:

- **Unit and engineering cost.** A secure element adds to the bill of materials of every unit ever made. A code change costs engineer-weeks once.
- **Power.** Cryptography and radio activity cost energy. On a battery device, you may not be able to afford verifying a signature on every wake-up, even though verifying once per update is affordable.
- **Memory.** A/B update slots need about twice the application flash. A verification library needs code space and stack. Measure with the map file and the stack-usage methods from Firmware Engineering.
- **Boot time.** Hashing the whole image at every start delays the moment the device does its job. For a flight controller that must recover from a brown-out reset in the air, that delay is a safety parameter. Measure it on your target. Do not estimate it.
- **Safety.** Security instinct says *fail closed*: on any doubt, stop. But a vehicle in flight has no safe "stop". A control whose response is to halt, reset or refuse commands can itself create the hazard.`,
    {
      t: 'worked',
      title: 'Budgeting a one-time-programmable version floor',
      problem: `Register row R-07 says the anti-rollback floor uses one flash word per security-version step in a one-time-programmable area. Suppose (an illustrative figure) **64** words are reserved for it, and the product is expected to stay in service for **15 years**. The team ships **4** releases a year and expects up to **2** extra emergency releases a year.`,
      steps: [
        {
          ask: 'If every release raises the floor, how long do the 64 words last?',
          md: `Planned releases only: 64 ÷ 4 = **16 years**. With 2 emergency releases a year: 64 ÷ 6 ≈ **10.7 years**, short of the 15-year service life.`,
        },
        {
          ask: 'Which releases need to raise the floor?',
          md: `Only a release that fixes a flaw an attacker could use by reinstalling the previous version. A release that adds a feature or fixes an ordinary bug can keep the same security version: the device still refuses anything below the current floor, and no word is spent.`,
        },
        {
          ask: 'When, during a rollout, should a unit write its new floor?',
          md: `After the new image has booted and confirmed, if your bootloader lets you choose. Writing the floor is one-way. Once it is raised, the image in the other slot is below the floor and can no longer serve as the fallback, so writing it before the confirm removes the rollback path exactly when it is most likely to be needed.`,
        },
        {
          ask: 'How do you check the design without spending words on fielded units?',
          md: `Run the whole sequence on development units you own: raise the floor, offer the previous package (test UPD-14 expects a refusal), and check that a failed boot of a new image still reverts while the floor is unchanged. Those units use up their own words, so keep spares.`,
        },
      ],
      takeaway: `A one-way control has a budget and an order. Spend the budget only on releases that need it, write each step only after the new image has proved itself, and rehearse on units you can afford to use up.`,
    },
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: one-way settings',
      md: `A raised version floor, a permanent debug-lock setting or a key digest in one-time-programmable memory can't be taken back. Script each such write instead of typing it, read back what you can before the irreversible step, put the one-way steps last, and run the script on development units before any production unit. Record which value each unit holds, so that a unit that behaves differently can be explained later.`,
    },
    {
      t: 'callout',
      kind: 'decision',
      title: 'What should the flight controller do when a security check fails in flight?',
      md: `Here is the case to decide. While airborne, the application detects that an update package is being offered with a bad signature, or that a runtime integrity check has failed.

**Option A: halt or reset immediately.** This is the standard fail-closed answer, and it's the right one on the ground. In the air it converts a security event into a loss of control. It also hands an adjacent attacker a way to bring the vehicle down by sending garbage, so the control becomes the attack.

**Option B: ignore it and carry on.** This is safe for this flight, but the event is lost, and the attacker can try again indefinitely.

**Option C, chosen: degrade, record, and defer.** In flight, the controller refuses the update outright (updates are only accepted on the ground, with the motors disarmed) and keeps flying on the running image. It counts the event and reports it to the ground station, and it limits how often it will even examine such packages. After landing, it refuses to arm again until the event has been reviewed.

The general rule is this. First decide the *safe state* for each operating mode, with the people responsible for safety. Then design each security response to move towards that state. "Fail closed" means "fail to the safe state", and the safe state depends on whether the vehicle is on the bench or in the air.`,
    },
    {
      t: 'check',
      questions: [
        {
          q: 'Skylark is on the ground with its motors disarmed when the integrity check at power-on fails. Following the rule in the callout above, which response fits?',
          kind: 'arch',
          choices: [
            {
              t: 'Arm normally and report the failure after the flight',
              why: 'That flies an image that failed its integrity check. On the ground there is no reason to accept that risk.',
            },
            {
              t: 'Erase all keys so the image can never run again',
              why: 'Erasing keys removes the authenticated update path the vehicle needs to recover, and a failed check is not proof of tampering.',
            },
            {
              t: 'Refuse to arm, stay grounded, and report it',
              ok: true,
              why: 'On the ground, staying put is the safe state, so failing closed is right. The vehicle stays grounded and the evidence is kept for review.',
            },
            {
              t: 'Reboot repeatedly until the check passes, then arm',
              why: 'A check that fails and then passes has explained nothing. Arming on a retry throws away the evidence the failure gave you.',
            },
          ],
        },
      ],
    },
    `## Choosing what to fix first, and recording what remains

You now have trees, a control map and scored risks. With those in hand, putting the work in order follows a short procedure:

1. **Cheapest open paths first.** For each objective, find the path that needs the least capability. Controls on that path reduce risk. Controls elsewhere don't, yet.
2. **Prefer controls that cut a node over ones that inconvenience a leaf.** Blocking one child of an AND, or the last open child of an OR, removes the path.
3. **Compare risk reduction with cost**, including the constraint costs above.
4. **Check dependencies.** Some controls are worth little until another is in place (confidentiality of a package while the debug port is open, for example).
5. **Do not leave the highest-impact row without an answer**, even if its fix doesn't fit the budget. Find a cheaper interim control, or get an explicit acceptance.
6. **Write down the [[Residual risk]]** for everything that isn't fully treated: what remains, why, who accepted it, and when it will be looked at again.

Before you rank the candidate fixes in the exercise, build the model yourself in the worksheet below.`,
    {
      t: 'widget',
      name: 'threat-model',
      props: { template: 'blank' },
      title: 'Threat model worksheet: Skylark update path',
      caption:
        "Enter the assets, the attacker descriptions (capability and objective), and entry points 1 to 5 from the diagram. Enter the tree leaves as threats, and one preventive, one detective and one responsive control per leaf as mitigations. The worksheet checks which areas you've mentioned. It doesn't judge your tree. Save it to your notebook, because the exercise below uses it.",
    },
    { t: 'callout', kind: 'note', md: PAPER },
    {
      t: 'exercise',
      prompt: `The Skylark team has **8 engineer-weeks**. Five candidate mitigations have been costed, and each risk scored before and after using the scales in this lesson.

| | Mitigation | Tree leaf | Cost (weeks) | Risk before (L × I) | Risk after (L × I) |
|---|---|---|---|---|---|
| M1 | Move the signing key into an HSM with two-person approval | 1.1.1 | 4 | 2 × 5 = 10 | 1 × 5 = 5 |
| M2 | Anti-rollback: version floor checked by the bootloader | 2.2 | 3 | 3 × 4 = 12 | 1 × 4 = 4 |
| M3 | Lock the debug port in production and read the lock back in factory test | 3.1 | 1 | 4 × 4 = 16 | 1 × 4 = 4 |
| M4 | Encrypt update packages | (1.2.a) | 5 | 3 × 2 = 6 | 1 × 2 = 2 |
| M5 | Authenticate the update command, verify before parsing, refuse updates in flight | 1.2.b | 3 | 3 × 5 = 15 | 1 × 5 = 5 |

Mitigations cannot be partly done. **Choose the set that gives the largest total reduction in risk score within 8 weeks, and enter that total reduction.**

Then, on paper: write the order in which you would implement your chosen set and justify it; say what you would do about each mitigation you left out; and name one way in which the score-based answer could mislead the team.`,
      hints: [
        'For each row, work out the reduction (risk before minus risk after) and divide it by the cost. Start with the row that has the best ratio.',
        "The reductions are 5, 8, 12, 4 and 10. Once you've taken the three best ratios you've used 7 weeks. Does anything fit in the last week? Does swapping one item for a more expensive one do better?",
        'For the written part, ask yourself which left-out risk has the highest impact. Then look again at what M4 depends on.',
      ],
      answer: { type: 'number', value: 30, tol: 0 },
      solution: `**Total reduction: 30**, from **M3 + M5 + M2** (1 + 3 + 3 = 7 weeks).

To get there, work out each mitigation's reduction (before minus after) and divide by its cost. Sorted by reduction per week:

| | Reduction | Cost | Reduction per week |
|---|---|---|---|
| M3 | 12 | 1 | 12.0 |
| M5 | 10 | 3 | 3.3 |
| M2 | 8 | 3 | 2.7 |
| M1 | 5 | 4 | 1.3 |
| M4 | 4 | 5 | 0.8 |

Taking the top three gives 12 + 10 + 8 = 30 in 7 weeks. Nothing fits in the one week left, and no other affordable set beats it: M3 + M5 + M1 uses all 8 weeks for 27, and M3 + M2 + M1 gives 25.

**Order and justification.**
1. **M3 first.** It takes one week, gives the largest reduction, and closes the cheapest path in the tree (basic tools on a purchased unit). Several other controls also mean nothing until it's done: with the debug port open, an attacker can read the firmware and bypass the updater altogether.
2. **M5 second.** It cuts branch 1.2 at the leaf you control, and it removes the one path that reaches a vehicle *in flight* from radio range. It also fixes the ordering error at its origin (parse after verify).
3. **M2 third.** It cuts the AND node of branch 2 at its most reliable leaf.

**What was left out.**
- **M1 (signing key).** Its row has impact 5 and stays at score 10, which is now the highest in the register, and it's fleet-wide. It must not be left as a silent gap. Record it as residual risk, with an owner and a date in the next release cycle. Then apply interim controls that cost almost nothing: remove the production key from the CI system today, sign releases by a manual two-person procedure on a dedicated machine, and reconcile the list of signed images with the list of releases. The one spare week of the budget can go here.
- **M4 (package encryption).** It has the worst ratio, and it protects only the confidentiality of the firmware. It doesn't block any branch of this tree. Before M3 was done it would have protected nothing, because the image could be read through the debug port. Record the intellectual-property risk as accepted for this release. Revisit it when firmware confidentiality is assessed as its own objective with its own tree.

**How the scores could mislead.** Any one of these is a good answer:
- The scales are ordinal. Adding reductions treats "12" and "5 + 4 + 3" as the same thing, and they aren't.
- M1's likelihood of 2 is a guess about insiders and vendor infrastructure. That makes it the least knowable number in the table, and it's attached to the worst impact.
- The score for M5 assumes the control works as designed. But verify-before-parse changes the updater's memory needs: either the whole package must be staged, or the format must be redesigned so the signature can be checked incrementally. The table doesn't show that constraint.
- A reduction in score is only real if the control is verified. Each chosen mitigation needs its test in the plan.`,
    },
    `## Verifying the defence

The analysis is finished only when each line of it can be checked. Here's what checking looks like.

**Every control has a test, and the test has been run.** For the three chosen mitigations, on development units you own, that means:

- For M3 (the debug lock): a debugger can't attach to a production-configured unit, and the factory test record shows the lock state.
- For M5 (verify before parsing, refuse updates in flight): a package with one flipped bit anywhere is rejected before any field in it is interpreted, and an update offered while the armed flag is set is refused.
- For M2 (anti-rollback): a package below the version floor is refused.

**Detective controls are exercised too.** Offer ten bad packages and confirm that the counter increments, the ground station shows the alert, and the lockout engages. A detector nobody has seen fire is unverified.

**Re-walk the tree.** After implementation, mark each leaf as blocked, detected or open, and find the new cheapest path. It's now the top of the next list. This is the normal result of doing the work, because there is always a cheapest path.

**Check the catalogues again**, this time with the device's final feature list.

**Review on change.** A new interface, a new attacker description, a new component or an incident reopens the analysis. Put the trees and the register under version control beside the code they describe.

## Harder application: a customer payload on the CAN bus

Here's a situation to work through on paper. The same vehicle carries a payload bay with a CAN connector, so that customers can attach their own cameras and sensors. Payloads send status frames and may request power. A requested new feature lets a payload ask the flight controller to hold position while it takes a measurement.

Build the analysis for the objective *"a malicious or faulty payload causes the vehicle to leave its flight plan"*, in these steps:

1. Write the attacker description. Which of the five capability levels does a device plugged into the bay have, and who puts it there?
2. Draw a tree with at least two branches under an OR and at least one AND node. Recall from the CAN material in Communication Protocols that any node on the bus can transmit any identifier.
3. Fill a control map with at least one preventive, one detective and one responsive control per leaf. For each control, state its cost against one of the five constraints.
4. Decide the safe state for a rejected or implausible hold request in flight.
5. Write the residual-risk statement you'd ask the product owner to sign.

Do this on paper. If you have two CAN nodes of your own, the detective control is something you can prototype on them.`,
    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: exercising the controls',
      md: `Run the bad-package and lockout tests on a bench unit with the motors disarmed or removed, never on a vehicle that is about to fly. Before you trigger the lockout, confirm that the wired reset that clears it works on that unit, so the test can't leave you with a unit you can't recover. Try the debug-lock test on a development unit first, because on some parts the lock can't be undone.`,
    },
    {
      t: 'refs',
      items: [
        {
          title: 'MITRE EMB3D: threat model for embedded devices',
          url: 'https://emb3d.mitre.org/',
          note: 'device properties, threats and tiered mitigations',
        },
        {
          title: 'MITRE CWE: Common Weakness Enumeration',
          url: 'https://cwe.mitre.org/',
          note: 'includes hardware weakness classes',
        },
        { title: 'MITRE ATT&CK for ICS matrix', url: 'https://attack.mitre.org/matrices/ics/' },
        {
          title: 'NIST SP 800-30 Rev. 1: Guide for Conducting Risk Assessments',
          url: 'https://csrc.nist.gov/pubs/sp/800/30/r1/final',
        },
        {
          title: 'ISO/SAE 21434: Road vehicles: Cybersecurity engineering',
          url: 'https://www.iso.org/',
          note: 'threat analysis and risk assessment with attack-feasibility rating; standard by title, search the ISO catalogue',
        },
        { title: 'OWASP Threat Modeling', url: 'https://owasp.org/www-community/Threat_Modeling' },
      ],
    },
  ],
  quiz: [
    {
      q: 'In an attack tree, a node "install an old release and exploit it" has three children joined by AND. A separate node "bypass the updater" has two children joined by OR. The team can fully block exactly one leaf under each. What is the result?',
      kind: 'concept',
      choices: [
        {
          t: 'The AND node is cut; the OR node is still open through its other child',
          ok: true,
          why: 'An AND node needs every child, so one block stops it. An OR node needs only one child, so the child you left unblocked is still a path.',
        },
        {
          t: 'Both nodes are cut, because each has lost one of the steps it lists',
          why: 'Under OR, the listed steps are alternatives. If you remove one alternative, the other is still fully usable.',
        },
        {
          t: 'Neither node is cut, because a tree is only cut when every leaf is blocked',
          why: 'If that were true, AND and OR would be identical. Where all the steps are required, removing any one of them is enough.',
        },
        {
          t: 'The OR node is cut; the AND node is still open, since two of its three steps remain',
          why: "Two remaining steps, when three are required, don't complete the path. The case that survives a single block is the one where the steps are alternatives.",
        },
      ],
    },
    {
      q: 'A product is sold in shops. Its threat model rates "attacker with physical access and basic tools" as very unlikely "because they would need to get hold of a device". What is wrong with the rating?',
      kind: 'security',
      choices: [
        {
          t: 'Getting a device costs only its purchase price, so possession is the cheapest capability',
          ok: true,
          why: 'For a retail product, possession is the cheapest capability there is. The likelihood rating should reflect what the path needs, and here it needs a purchase and a debug probe.',
        },
        {
          t: 'Nothing; physical attacks are rare compared with remote ones and can be rated low for any product',
          why: 'How common an attack class is across all products tells you little about a device that anyone can buy and open at home.',
        },
        {
          t: 'Physical attackers always have a laboratory, so the rating should say "laboratory" instead',
          why: 'Opening a case and connecting to a header needs only hand tools. If you collapse the two levels into one, you hide the cheap path.',
        },
        {
          t: 'Likelihood should not be rated at all, because only impact matters in embedded systems',
          why: "Without a likelihood estimate, every high-impact path looks equally urgent, and you can't put them in any order.",
        },
      ],
    },
    {
      q: 'For the leaf "crafted update package delivered over the radio link", which set gives one control of each type: preventive, detective, responsive?',
      kind: 'security',
      choices: [
        {
          t: 'Verify the signature before parsing; count rejected packages; lock updates after repeated failures',
          ok: true,
          why: 'The first one stops the step. The second makes attempts visible. The third limits what a persistent attacker can do once they have been detected.',
        },
        {
          t: 'Verify the signature before parsing; authenticate the update command; refuse updates in flight',
          why: 'All three of these act before the step succeeds. If one of them is bypassed, nothing in this set notices or reacts.',
        },
        {
          t: 'Count rejected packages; log the sender address; report statistics to the ground station',
          why: 'These make the activity visible in three different ways. None of them does anything to stop it or to limit it.',
        },
        {
          t: 'Encrypt the package; compress the package; add a CRC to the package',
          why: "Compression and a CRC aren't security controls. And none of these three detects a hostile sender or responds to one.",
        },
      ],
    },
    {
      q: 'You want to check whether your device\'s threat model has missed any threat that applies to "a device with an exposed debug port, external flash and a wireless update mechanism". Which public catalogue is organised for exactly that lookup?',
      kind: 'concept',
      choices: [
        {
          t: 'MITRE EMB3D, because it is organised by the properties a device has',
          ok: true,
          why: 'It ties threats to the properties an embedded device has, and maps each threat to mitigations. So a feature list leads you directly to candidate threats.',
        },
        {
          t: 'CWE, because it lists every device feature together with the attacks against it',
          why: "CWE classifies kinds of weakness in design and code. You enter it from a defect you've found. It isn't organised by device features.",
        },
        {
          t: 'ATT&CK for ICS, because it is the catalogue of embedded hardware weaknesses',
          why: "It describes how adversaries behave across industrial control systems during an operation. It doesn't catalogue the weaknesses inside one device.",
        },
        {
          t: 'The CVE list, because every applicable threat already has a published identifier',
          why: "CVE records name specific flaws in specific products. A threat that hasn't yet produced a flaw in your code has no record.",
        },
      ],
    },
    {
      q: 'A reviewer finds that a length field is used in a subtraction before being checked, so a short frame produces a very large count. Why label the finding with its CWE class as well as fixing the line?',
      kind: 'code',
      choices: [
        {
          t: 'The class tells you what related defects to search for and how to detect them',
          ok: true,
          why: 'One instance usually has relatives written by the same hand. The class entry describes the pattern, the detection methods and the mitigations, and that turns one fix into a rule.',
        },
        {
          t: 'A CWE label is required before a compiler will accept a security fix',
          why: 'Compilers know nothing about weakness classes. The label is there for people and tracking tools.',
        },
        {
          t: 'The label raises the CVSS score, which gets the fix scheduled sooner',
          why: 'A weakness class describes the kind of mistake that was made. Severity scoring is a separate assessment of one vulnerability.',
        },
        {
          t: 'Labelling proves the defect is exploitable, which the fix alone would not show',
          why: 'A class name tells you what kind of mistake it is. Whether this particular instance can be exploited depends on reachability and context.',
        },
      ],
    },
    {
      q: 'Two risks both score 10: (A) likelihood 5, impact 2: owners can unlock a paid feature on their own unit; (B) likelihood 2, impact 5: a leaked signing key compromises the fleet. How should the register treat them?',
      kind: 'arch',
      choices: [
        {
          t: 'As different problems; B needs an explicit answer despite the equal score',
          ok: true,
          why: 'The product of two ordinal scales is a sorting aid and nothing more. A rare, unrecoverable, fleet-wide outcome needs a decision by someone accountable, even when a frequent minor one scores the same.',
        },
        {
          t: 'As equal, because equal scores mean equal risk by definition of the method',
          why: "The scales are ordinal labels. They aren't measurements, so equal products don't imply equal consequences.",
        },
        {
          t: 'A first, because a likelihood of 5 means it is certain to happen and certainty outranks severity',
          why: "A low-impact event that happens often can be tolerated or priced in. It doesn't outrank an outcome the company might not survive.",
        },
        {
          t: 'Neither, because a score of 10 out of 25 is below half and can be ignored',
          why: "A threshold on the product alone can't justify ignoring a row whose impact is at the top of the scale.",
        },
      ],
    },
    {
      q: "A flight controller detects, while airborne, that its telemetry link is being sent malformed update packages. Which response fits the lesson's rule about safe states?",
      kind: 'arch',
      choices: [
        {
          t: 'Keep flying, refuse updates, record and report, and block re-arming after landing',
          ok: true,
          why: 'In the air, the safe state is continued controlled flight. This security response moves towards that state. It also preserves the evidence and denies the attacker a retry on the ground.',
        },
        {
          t: 'Reset at once into the bootloader, because fail closed means stopping at the first sign of attack',
          why: 'A reset in flight means loss of control. It would let anyone in radio range bring the vehicle down by sending noise.',
        },
        {
          t: 'Erase the keys immediately, because tamper response should destroy secrets when attacked',
          why: "Bad packages on a radio link aren't evidence that the hardware has been opened. And a controller that has erased its keys in flight has lost its authenticated command link.",
        },
        {
          t: 'Ignore the packages silently, because logging in flight wastes processor time',
          why: 'A counter and a status flag cost almost nothing. Without them, the attempt leaves no trace for anyone to act on.',
        },
      ],
    },
    {
      q: 'After the budget is spent, one high-impact risk has no implemented control. What makes leaving it acceptable from a process point of view?',
      kind: 'concept',
      choices: [
        {
          t: 'A residual-risk entry with reasons, an owner, interim measures and a review date',
          ok: true,
          why: 'With that entry, the gap is a visible decision that someone accountable has taken and will revisit. Without it, the gap is an omission waiting to be discovered.',
        },
        {
          t: 'Removing the row from the register, so that the document shows only treated risks',
          why: 'Deleting the row hides the exposure from the very people who would have to respond to it.',
        },
        {
          t: 'Lowering its likelihood score until it falls below the action threshold',
          why: 'If you change a number without changing the system, you alter the paperwork and leave the path as open as it was before.',
        },
        {
          t: 'Noting that the public catalogues rate that threat as low maturity',
          why: "A catalogue's general maturity rating isn't an assessment of this product, and it isn't a decision by the product's owner.",
        },
      ],
    },
  ],
} satisfies Lesson;
