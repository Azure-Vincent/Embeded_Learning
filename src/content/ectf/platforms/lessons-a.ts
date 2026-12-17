// eCTF platforms track, lessons 1-3: year-by-year hardware, ESP32 as the learning platform, MAX78000FTHR.
// Every hardware / tooling / year statement is taken from docs/FACTS.md. Nothing here was run on hardware.
import { S, NOT_LOADED as N, src } from './src.ts';
import type { Lesson } from '../../../core/types.ts';

const history: Lesson = {
  id: 'ectf-plat-history',
  title: 'What MITRE eCTF is and how its hardware has changed',
  minutes: 42,
  summary:
    'Ten years of reference designs used six processor families. Treat the platform as a variable, and treat the year’s rules as the authority.',
  skills: ['ectf-plat-year-map'],
  blocks: [
    `## Why you can't assume the competition platform in advance

If you want to prepare for eCTF before your kit arrives, the first question is which chip to study. The answer is that you can't know. MITRE's eCTF doesn't use a fixed microcontroller. Across the reference designs for 2017 to 2026, the vendor, the core, the compiler and the way code reaches the board have all changed, sometimes from one year to the next.

So preparation you do before a kit arrives transfers only in part, and it helps to know which part.

Chip-specific knowledge is the part you lose when the platform changes: the address of the UART register on one part, its flash base, the quirks of its SDK. What carries over to the next platform is the method: how to find the memory map, the boot flow and the flashing procedure of any chip from its primary documents.

This lesson sets out the year-by-year evidence for that claim, taken from the reference repositories and the rules pages.`,

    `## What eCTF is

MITRE's Embedded Capture the Flag (eCTF) is a competition with two phases. At the start, your team is given three things: a functional specification, a set of security requirements, and an **insecure reference design**. The reference design is a working example that meets the functional requirements and does not meet the security ones.

In the first phase you build your own secure design on the specified hardware. Later, you attack the other teams' designs.

You can see that design-then-attack shape in the public repositories. Each year MITRE publishes an "insecure example" repository, and from 2024 the READMEs refer to a MITRE-provided bootloader used during the design phase${src('2024 README', S.y2024readme)}.

There are two things this course can't give you, and you should know what they are:

- The **authoritative wording** of a year's rules, scoring and security requirements. Those live on MITRE's rules site, [rules.ectf.mitre.org](${S.rules}), which hosts 2026 and also 2024 and 2025, both marked "archived past competition, for reference only". This track summarises what those pages say and links them. When a summary and the page differ, the page wins. No rules site was found for 2017 to 2023.
- Anything official. The exercises and scenarios in this track are written for this course. They copy the *shape* of eCTF work and none of its content.`,

    {
      t: 'callout',
      kind: 'warn',
      title: 'The repositories are not where you might guess',
      md: `MITRE's public reference designs for 2016 to 2025 are under [github.com/mitre-cyber-academy](${S.mcaOrg}). The 2026 reference design is under [github.com/ectfmitre](${S.y2026}).

The account \`github.com/ectf\` is **not** MITRE's. It is an unrelated account with a single 2016 repository${src('account page', S.notEctf, 'MITRE org repository list', S.mcaRepos)}. Cloning the wrong repository is a cheap mistake to make and an expensive one to discover late.`,
    },

    {
      t: 'check',
      questions: [
        {
          q: `You want to practise on the 2025 reference design and start by cloning it. Where should you look for it?`,
          kind: 'concept',
          choices: [
            {
              t: `Under mitre-cyber-academy, with the other years to 2025`,
              ok: true,
              why: `MITRE's public reference designs for 2016 to 2025 sit under that organisation, so the 2025 repository is there with its neighbours.`,
            },
            {
              t: `Under ectfmitre, where the newest reference design is kept`,
              why: `That organisation holds the 2026 reference design. Moving one year's repository to a new account doesn't move the earlier years with it.`,
            },
            {
              t: `Under the github.com/ectf account, whose name is the closest match`,
              why: `A matching account name is no evidence of ownership. This account is unrelated to MITRE and holds a single 2016 repository.`,
            },
            {
              t: `On rules.ectf.mitre.org, beside the archived 2025 rules pages`,
              why: `The rules site carries the rules, scoring and requirements for 2024 to 2026. It links to the repositories but isn't where the code is hosted.`,
            },
          ],
        },
      ],
    },

    `## Year by year, from the reference repositories

Here is the evidence. Every row below comes from a file in that year's reference repository (README, Makefile, project file or linker script). "Theme" is the wording the repository itself uses. Where a README doesn't give an official theme name, the cell says what the system *is*, because inventing a title would be worse than leaving it plain.

| Year | System in the reference design | MCU / board | Build and flash tooling | Repository |
|---|---|---|---|---|
| 2017 | Secure bootloader plus host tools; host talks to the bootloader over UART1 | Atmel \`atmega1284p\` on a "Protostack board", programmed with an AVR Dragon over the 6-pin ISP header | Vagrant + VirtualBox VM, \`avrdude\`, Python host tools | [2017](${S.y2017}) |
| 2018 | ATM / bank system: bank server, ATM backend, a card and a security module (HSM) | Cypress PSoC 4, device \`CY8C4245AXI-483\` | Docker for the servers; PSoC Creator and PSoC Programmer (Windows) for firmware | [2018](${S.y2018}) |
| 2019 | Game-console-like system ("MES" in the repo): U-Boot stage, game loader, Linux kernel and filesystem | Digilent Arty Z7 (Xilinx Zynq), boots from SD card | Vagrant VM, Xilinx PetaLinux, Vivado hardware project, \`bootgen\` | [2019](${S.y2019}), [hardware](${S.y2019hw}) |
| 2020 | Audio DRM player: Linux-side \`miPod\` driver plus a DRM module on a soft-core MicroBlaze in the FPGA | Digilent Cora Z7-07S (Xilinx Zynq), boots from SD card | Vagrant VM, Vivado board files, \`bootgen\` | [2020](${S.y2020}) |
| 2021 | Secure Common Embedded Wireless Link (SCEWL): bus controller, CPU running user code, SSS, radio emulator | **Emulated** in the reference design: Stellaris \`lm3s6965\` under \`qemu-system-arm\` | Docker, QEMU, root Makefile | [2021](${S.y2021}) |
| 2022 | Secure Avionics Flight Firmware Installation Routine (SAFFIRe): bootloader installing protected firmware and configuration | TI Tiva C \`TM4C123GH6PM\`; emulated (custom QEMU image) and physical modes, where physical was "not supported in the initial code release" | Docker, custom QEMU, Code Composer Studio for the physical MCU, PySerial | [2022](${S.y2022}) |
| 2023 | Protected Automotive Remote Entry Device (PARED): car and key-fob firmware | TI TM4C123G LaunchPad Evaluation Kit (\`TM4C123GH6PM\`) | Docker, Python 3.7+, Stellaris ICDI drivers, TI UniFlash; OpenOCD and the Arm GNU toolchain recommended | [2023](${S.y2023}) |
| 2024 | "MISC" system protecting a medical device from supply-chain attacks: one Application Processor and two Components on I2C | Three Analog Devices **MAX78000FTHR** boards on MITRE's eCTF breakout board (\`BOARD=FTHR_RevA\`) | **Nix** shell + **Poetry**; MSDK tag \`v2023_06\`; MITRE eCTF bootloader for flashing | [2024](${S.y2024}) |
| 2025 | Satellite TV System: a Decoder that decodes frames for subscribed channels | One **MAX78000FTHR** (\`BOARD=FTHR_RevA\`) | **Docker** + pip/venv; MSDK tag \`v2024_02\`; MITRE eCTF bootloader | [2025](${S.y2025}) |
| 2026 | Hardware Security Module (HSM): permissioned file storage and transfer, with group permissions and a PIN | Texas Instruments **MSPM0L2228** on the custom **MSP-LITO-L2228** board, with an external XDS110 probe | **Docker** with TI MSPM0 SDK and **TI Arm Clang**; \`uv\` for the tools; TI **UniFlash** to install the MITRE bootloader | [2026](${S.y2026}) |

Here are the sources for each year: 2017${src('README', S.y2017readme, 'bootloader Makefile', S.y2017make)}; 2018${src('README', S.y2018readme, 'CARD project file', S.y2018proj)}; 2019${src('README', S.y2019readme)}; 2020${src('README', S.y2020readme)}; 2021${src('README', S.y2021readme, 'controller README', S.y2021ctrl)}; 2022${src('README', S.y2022readme, 'bootloader Makefile', S.y2022make)}; 2023${src('README', S.y2023readme, 'tools README', S.y2023tools, 'car Makefile', S.y2023make)}; 2024${src('README', S.y2024readme, 'shell.nix', S.y2024nix)}; 2025${src('README', S.y2025readme, 'Dockerfile', S.y2025docker)}; 2026${src('README', S.y2026readme, 'Dockerfile', S.y2026docker, 'firmware Makefile', S.y2026make)}. The board names for 2024 to 2026 are from the rules pages${src('2024 architecture', S.r24arch, '2025 board', S.r25board, '2026 board', S.r26board)}.`,

    {
      t: 'callout',
      kind: 'note',
      title: 'What this table does not claim',
      md: `- The READMEs for 2017 and 2018 don't state an official theme name, and the 2019 README doesn't expand "MES". Those cells describe the system and nothing more.
- For 2024 to 2026 the board names come from the rules pages, because the repositories can't supply them. A repository proves the MCU (through a compiler define or a board support package). It never proves which board is in the box. The 2026 board is the example to remember: the MCU's obvious evaluation board is TI's LP-MSPM0L2228 LaunchPad, but the kit is a custom **MSP-LITO-L2228** that is not sold commercially. The rules call the LaunchPad "largely interchangeable"${src('2026 board page', S.r26board)}.
- No rules site was found for 2017 to 2023. Those READMEs point at older MITRE pages.
- None of the rows is an ESP32. This course teaches on the ESP32 for reasons the next lesson gives. eCTF using it is not one of them.`,
    },

    {
      t: 'figure',
      caption:
        'The table reduced to two columns: the processor and how code reached it, year by year. The shaded pairs are the only two times a part was reused, and the route onto the chip changed both times.',
      svg: `<svg viewBox="0 0 640 316" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <rect x="12" y="171" width="530" height="52" rx="4" fill="var(--copper-soft)"/>
  <rect x="12" y="223" width="530" height="52" rx="4" fill="var(--copper-soft)"/>
  <text x="20" y="22" font-weight="bold">Year</text>
  <text x="100" y="22" font-weight="bold">Processor</text>
  <text x="270" y="22" font-weight="bold">How code reached the chip</text>
  <line x1="12" y1="32" x2="628" y2="32" stroke="var(--line)"/>
  <line x1="78" y1="40" x2="78" y2="300" stroke="var(--muted)" stroke-width="2"/>
  <g>
    <circle cx="78" cy="54" r="4"/><text x="20" y="58">2017</text><text x="100" y="58">Atmel AVR</text><text x="270" y="58">ISP programmer</text>
    <circle cx="78" cy="80" r="4"/><text x="20" y="84">2018</text><text x="100" y="84">Cypress PSoC 4</text><text x="270" y="84">Vendor IDE programmer</text>
    <circle cx="78" cy="106" r="4"/><text x="20" y="110">2019</text><text x="100" y="110">Zynq, Arty Z7</text><text x="270" y="110">SD card image</text>
    <circle cx="78" cy="132" r="4"/><text x="20" y="136">2020</text><text x="100" y="136">Zynq, Cora Z7-07S</text><text x="270" y="136">SD card image</text>
    <circle cx="78" cy="158" r="4" fill="none" stroke="currentColor"/><text x="20" y="162">2021</text><text x="100" y="162">Stellaris (emulated)</text><text x="270" y="162">Nothing to flash: QEMU</text>
    <circle cx="78" cy="184" r="4"/><text x="20" y="188">2022</text><text x="100" y="188">TI TM4C123</text><text x="270" y="188">Custom QEMU, or CCS</text>
    <circle cx="78" cy="210" r="4"/><text x="20" y="214">2023</text><text x="100" y="214">TI TM4C123</text><text x="270" y="214">TI UniFlash</text>
    <circle cx="78" cy="236" r="4"/><text x="20" y="240">2024</text><text x="100" y="240">MAX78000</text><text x="270" y="240">MITRE bootloader (serial)</text>
    <circle cx="78" cy="262" r="4"/><text x="20" y="266">2025</text><text x="100" y="266">MAX78000</text><text x="270" y="266">MITRE bootloader (serial)</text>
    <circle cx="78" cy="288" r="4"/><text x="20" y="292">2026</text><text x="100" y="292">MSPM0L2228</text><text x="270" y="292">UniFlash once, then bootloader</text>
  </g>
  <path d="M550 170 h8 v44 h-8" fill="none" stroke="var(--copper)" stroke-width="2"/>
  <text x="566" y="190">same</text><text x="566" y="208">part</text>
  <path d="M550 222 h8 v44 h-8" fill="none" stroke="var(--copper)" stroke-width="2"/>
  <text x="566" y="242">same</text><text x="566" y="260">part</text>
</svg>`,
    },

    `## Reading the table as an engineer

A table like this is more useful once you sort it by what changes between years. Four things do:

- **Processor family.** An Atmel AVR (2017), a Cypress PSoC 4 (2018), Zynq boards running Linux with FPGA fabric (2019, 2020), an emulated Stellaris part (2021), TI Tiva C (2022, 2023), a Cortex-M4F with a RISC-V coprocessor (2024, 2025), a Cortex-M0+ (2026). Lessons 3 and 4 establish the cores of the 2024 to 2026 parts from vendor headers. For the earlier parts the fact sheet records part numbers and no cores, so look the core up in each manufacturer's datasheet and don't trust your memory.
- **Whether there is physical hardware at all.** 2021 was emulated, and 2022 was both.
- **How code reaches the chip.** An ISP programmer (2017), a vendor IDE's programmer (2018), an SD card image (2019, 2020), a vendor flashing tool (2023), a MITRE bootloader over serial (2024, 2025). 2026 uses both of the last two: a vendor tool once to install the MITRE bootloader, then the bootloader over serial.
- **How the build is made reproducible.** Vagrant VMs, then Docker, then Nix, then Docker again.

Now look at what does *not* change. Every year has a functional specification, security requirements, host tools that talk to the device over a defined interface, a build that injects per-device secrets, and a reference design that is insecure on purpose.`,

    {
      t: 'check',
      questions: [
        {
          q: `Which pair of years shows that the way code reaches the chip can change even when the chip itself does not?`,
          kind: 'concept',
          choices: [
            {
              t: `2022 and 2023`,
              ok: true,
              why: `Both years used the TM4C123GH6PM. 2022 ran it under a custom QEMU image or through Code Composer Studio, and 2023 required TI UniFlash, so the same part came with a different route onto it.`,
            },
            {
              t: `2019 and 2020`,
              why: `Both years booted from an SD card image, so the route stayed the same. The boards also differ (Arty Z7, then Cora Z7-07S), so this pair isn't a case of one unchanged chip.`,
            },
            {
              t: `2025 and 2026`,
              why: `The method did change between these years, but so did the chip, from the MAX78000 to the MSPM0L2228. A change of chip can't show what happens when the chip stays the same.`,
            },
            {
              t: `2017 and 2018`,
              why: `These years used different parts from different vendors, an AVR and a PSoC 4, so they say nothing about a single chip.`,
            },
          ],
        },
      ],
    },

    {
      t: 'predict',
      q: `Two consecutive years, 2024 and 2025, used the same MCU and the same board support package. A team member proposes reusing the 2024 build environment unchanged for 2025 "because it's the same chip". Before reading on: what, specifically, would you check first, and what do you expect to find?`,
      reveal: `Check the build files of the two reference repositories, because the chip itself can't tell you what the build needs. You'd find that almost everything around the chip changed${src('2024 shell.nix', S.y2024nix, '2025 Dockerfile', S.y2025docker)}:

- Environment: Nix shell + Poetry (2024) became Docker + plain \`venv\`/pip (2025).
- SDK version: MSDK tag \`v2023_06\` (2024) became \`v2024_02\` (2025).
- Host tools: console scripts named \`ectf_*\` (2024) became \`python -m ectf25.*\` modules (2025).
- System shape: several boards on I2C (2024) became one Decoder board talking to the host over UART (2025).

What stayed the same is narrow, and it's worth knowing exactly what it is: the linker layout. Both years place the MITRE bootloader at \`0x10000000\` and team firmware at \`0x1000E000\`${src('2024 firmware.ld', S.y2024ld, '2025 firmware.ld', S.y2025ld)}.

So "same chip" told you one true thing and hid four changes.`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      title: 'Preparing for last year’s board',
      md: `The common error is to treat the most recent reference design as a preview of next year. Count the cases in the table: the same part was reused in consecutive years exactly twice in ten years (TM4C123 in 2022 and 2023, MAX78000 in 2024 and 2025), and in both cases the tooling or the hardware mode changed anyway.

Use old reference designs to practise *the process*: reading a spec, finding the trust boundary, building reproducibly. Treat every chip-specific fact as provisional until the current year's kit and rules are in your hands.`,
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: last year’s flashing habits on this year’s board',
      md: `The flashing column is the one that can cost you a board. A procedure that was harmless on one year's kit can erase or lock another year's, and this track shows two examples. On the MAX78000FTHR, a file named \`erase.act\` dropped on the debug adapter's drive mass-erases the target, MITRE bootloader included (lesson 3). On the MSPM0L2228, the rules name one exact UniFlash erase setting, because erasing or misprogramming the NONMAIN boot-policy memory is how those boards get locked or bricked, and on attack boards a factory reset removes a bootloader that can't be put back (lesson 4).

So before any tool touches a new kit:

- Read that year's getting-started and bootloader pages first, and follow them as written. A command remembered from a previous year is not a procedure for this one.
- Do the first flash with the unmodified reference image, so that a failure points at the procedure and not at your code.
- Keep every experiment that erases, resets or changes boot settings for a design-phase board, and only after the rules say how to recover it.`,
    },

    {
      t: 'callout',
      kind: 'decision',
      title: 'Why this track goes deep on three platforms only',
      md: `It would be possible to give every year a chapter. This track covers three platforms instead: the ESP32 (the board this course's labs use), the MAX78000 (eCTF 2024 and 2025) and the MSPM0L2228 (eCTF 2026).

Three is enough to make every comparison three-sided: Xtensa/RISC-V against Cortex-M4F against Cortex-M0+. And the two eCTF parts are the ones whose reference repositories and SDKs were read for the fact sheet. The older years are here as evidence for one claim only, which is that the platform changes.`,
    },

    {
      t: 'exercise',
      prompt: `Without opening a browser, use the table to answer: in how many of the ten years 2017–2026 could a team have completed the *reference* build and flash flow using only \`arm-none-eabi-gcc\` and OpenOCD, with no vendor-specific build or flashing tool? Write the number, then justify each year you counted.`,
      hints: [
        `Go through the table one row at a time and ask two questions about each. Is the core an Arm microcontroller at all? And does the row name a tool other than GCC/OpenOCD as part of the reference flow?`,
        `Here is what rules most rows out. 2017 is AVR. 2018 uses PSoC Creator. 2019 and 2020 are Zynq boards built with PetaLinux/Vivado. 2021 is emulated, so there's nothing to flash. 2024 and 2025 flash through a MITRE bootloader, and 2024 uses an Analog Devices OpenOCD fork. 2026 uses TI Arm Clang.`,
        `That leaves 2022 and 2023. For 2022, check which tool the row gives for the physical MCU. For 2023, compare what the row lists as *required* with what it lists as *recommended*.`,
      ],
      solution: `The answer is **zero** on a strict reading, and that result is the point of the exercise. Let's go through the years.

- 2017: AVR, \`avrdude\`. 2018: PSoC Creator. 2019/2020: Zynq, PetaLinux/Vivado/\`bootgen\`. 2021: emulated under QEMU.
- 2022: the reference flow is Docker plus a custom QEMU image, and the physical MCU is debugged with Code Composer Studio.
- 2023: this is the closest. The firmware is built in Docker, and OpenOCD plus the Arm GNU toolchain are *recommended*, but the *required* list includes TI UniFlash and the Stellaris ICDI drivers.
- 2024/2025: Arm GCC builds the firmware, but flashing goes through the MITRE bootloader and its host tool, and 2024 packages an Analog Devices fork of OpenOCD.
- 2026: the reference design compiles with TI Arm Clang, so \`arm-none-eabi-gcc\` isn't the compiler, and the MITRE bootloader is installed with TI UniFlash.

If you answered 1 (for 2023), you read the table carefully. The only difference between 1 and 0 is whether "recommended" counts.

Either way, the conclusion you can carry forward is the same. A generic toolchain is necessary background, and each year adds something you have to learn from that year's documents.`,
      answer: { type: 'number', value: 0, tol: 1 },
    },

    `## What the security requirements looked like, 2024 to 2026

The functional system changes completely each year. So do the security requirements change with it? Read the three sets side by side and notice what *kind* of statement each one is. These are paraphrases, and the linked pages are the wording that counts.

| Year | Requirement (summary) | Property |
|---|---|---|
| 2024 | SR1: the Application Processor boots only if every expected Component is present and valid | Authenticity of peers |
| | SR2: Components boot only when commanded by a valid AP that has confirmed integrity | Authenticity of peers |
| | SR3: the Attestation PIN and Replacement Token stay confidential | Confidentiality of credentials |
| | SR4: Component Attestation Data stays confidential | Confidentiality of data |
| | SR5: integrity and authenticity of post-boot messages (confidentiality not required) | Integrity, authenticity |
| 2025 | SR1: frames cannot be decoded without a Decoder holding a valid, currently active subscription for that channel | Access control, confidentiality |
| | SR2: a Decoder decodes only genuine frames from the Satellite System it was provisioned for | Authenticity |
| | SR3: a Decoder decodes only frames with strictly increasing timestamps | Freshness |
| 2026 | SR1: no file action without a validly provisioned HSM holding the matching permission for that file's group | Access control |
| | SR2: no PIN-protected action without knowing the PIN, and the PIN itself must not leak | Authentication, confidentiality |
| | SR3: an HSM receives only files generated by a valid HSM with write permission for that group | Integrity, authenticity |

Sources${src('2024 security requirements', S.r24sec, '2025 security requirements', S.r25sec, '2026 security requirements', S.r26sec)}.

Every row is a statement about what an attacker must **not** achieve. None of them names a mechanism or a chip feature.

That's why the requirements transfer between platforms even though no line of driver code does. "Authenticity", "freshness" and "the secret must not leak" stay the same ideas each year, and you have to re-implement them on each year's hardware with whatever that hardware offers.

One 2026 number is worth carrying into the security section of this course. Any operation with an invalid PIN may take up to **5 seconds**${src('2026 detailed specifications', S.r26detail)}. The specification leaves that room on purpose, for a delay that makes guessing a 6-hex-digit PIN slow.`,

    {
      t: 'check',
      questions: [
        {
          q: `A teammate drafts an extra requirement for your own threat model in the style of the table above. Which draft keeps that style?`,
          kind: 'security',
          choices: [
            {
              t: `A device without the PIN must not learn any file's contents`,
              ok: true,
              why: `It names an attacker and an outcome they must not reach, and it leaves the mechanism open. That is the form every row in the table takes, which is why such a statement survives a change of chip.`,
            },
            {
              t: `All messages between devices must be encrypted with AES-256-GCM`,
              why: `This names a mechanism. A requirement written this way ties the design to one algorithm and still doesn't say which attacker outcome it is meant to prevent.`,
            },
            {
              t: `The firmware must take every nonce from the chip's hardware TRNG`,
              why: `This is an implementation choice. It may be a good one, but it describes how, and the requirements in the table describe what an attacker must not achieve.`,
            },
            {
              t: `The PIN comparison must be written in assembly for constant timing`,
              why: `This prescribes a technique on one platform. A requirement has to stay true when the core and compiler change, and this one would need rewriting each year.`,
            },
          ],
        },
      ],
    },

    {
      t: 'worked',
      title: 'How slow does a 5-second ceiling make PIN guessing?',
      problem: `The 2026 PIN is exactly 6 lowercase hex characters, and the specification allows any operation with an invalid PIN to take up to 5 seconds. Suppose your design uses the whole allowance: every wrong guess costs 5 s, and the attacker has one HSM to guess against. How long would trying every PIN take, and how long on average before the right one turns up? What does the answer depend on?`,
      steps: [
        {
          ask: `How many different PINs are there?`,
          md: `Each character has 16 possible values (0 to 9, a to f), and there are 6 characters. So there are 16⁶ = **16 777 216** PINs.`,
        },
        {
          ask: `How long does trying all of them take at 5 s each?`,
          md: `16 777 216 × 5 s = **83 886 080 s**. A day is 86 400 s, so that is 83 886 080 / 86 400 ≈ **971 days**, about two and a half years.`,
        },
        {
          ask: `How long until the right PIN turns up on average?`,
          md: `If the PIN is equally likely to be any value, the attacker finds it on average halfway through the list: about 971 / 2 ≈ **485 days**.`,
        },
        {
          ask: `What has to be true for those numbers to hold?`,
          md: `Every wrong guess must really cost the full delay. If the attacker can skip it, for example by cutting power or resetting the board during the wait and trying again at once, the delay protects nothing. So the delay has to be enforced in a way that a reset doesn't undo, and that is a design and test task, not a property of the number 5.`,
        },
      ],
      takeaway: `A permitted delay turns a 16.8-million-value PIN into a search measured in years, on one device. The method carries over: count the key space, multiply by the cost per attempt, halve it for the average, and then ask what would let an attacker avoid paying that cost.`,
    },

    `## Applying the pattern: what to ask about a year you haven't seen

Here is a harder task that uses everything above. Assume next year's kit is announced with only a part number you've never seen. From the pattern in this lesson, and before you have any documents, write down the list of questions whose answers you'll need in the first two days.

A good list has at least these:

- the core and instruction set;
- the flash and RAM base addresses and sizes;
- who owns the first bytes of flash (a provided bootloader, or you);
- how firmware is transferred (debug probe, serial bootloader, mass storage);
- the compiler and SDK version that the reference build pins;
- how per-device secrets get into the image;
- which interfaces the host tools use;
- which hardware security features exist *and are permitted by the rules*.

Lesson 6 turns that list into a procedure, and the lab makes you run it.`,

    {
      t: 'refs',
      items: [
        { title: 'MITRE eCTF reference designs, 2016–2025 (mitre-cyber-academy)', url: S.mcaRepos },
        { title: 'MITRE eCTF 2026 insecure example (ectfmitre)', url: S.y2026 },
        {
          title: 'MITRE eCTF rules site (2026; 2024 and 2025 archived)',
          url: S.rules,
          note: 'The authority for those years’ rules.',
        },
        { title: 'eCTF 2026 security requirements', url: S.r26sec },
        { title: 'eCTF 2025 security requirements', url: S.r25sec },
        { title: 'eCTF 2024 security requirements', url: S.r24sec },
      ],
    },
  ],
  quiz: [
    {
      kind: 'concept',
      q: `A classmate says "eCTF is an Arm Cortex-M competition". Which evidence from the reference repositories best tests that claim?`,
      choices: [
        {
          t: 'The 2017 bootloader Makefile sets `MCU = atmega1284p`, an 8-bit AVR, not an Arm part',
          ok: true,
          why: 'The claim says “always”, so the way to test it is to look for one counter-example. An AVR is outside the Cortex-M family, and so are the Zynq boards running Linux in 2019 and 2020.',
        },
        {
          t: 'The 2023 README recommends the Arm GNU toolchain and OpenOCD for development',
          why: 'One year recommending an Arm toolchain supports the claim for that year only. A general claim has to be checked against every year.',
        },
        {
          t: 'The 2021 design runs its controller under `qemu-system-arm` rather than on a board',
          why: 'That shows an Arm target was emulated in one year. It tells you nothing about the years that used other families.',
        },
        {
          t: 'The 2026 Makefile passes `-mcpu=cortex-m0plus` to the TI Arm Clang compiler',
          why: 'This confirms the claim for one year. But you can’t prove “always” by collecting cases that agree. You test it by looking for a case that doesn’t.',
        },
      ],
    },
    {
      kind: 'arch',
      q: `In 2024 and 2025 team firmware is linked at \`0x1000E000\` although MAX78000 flash begins at \`0x10000000\`. What does that gap tell you about how firmware reaches the board in those years?`,
      choices: [
        {
          t: 'Something else owns the first 0xE000 bytes and is what receives and starts your image',
          ok: true,
          why: 'The linker scripts name that region BOOTLOADER. The MITRE bootloader lives there, and your team’s images are transferred through it instead of being written from the base of flash.',
        },
        {
          t: 'The first 0xE000 bytes of flash are factory test data on that part and must be skipped by every application',
          why: 'A linker region records an ownership decision that a design made. It doesn’t describe a property of the silicon. Look at what the region is called in the script.',
        },
        {
          t: 'The vector table of every Cortex-M4 must sit 0xE000 above the flash base',
          why: 'The architecture doesn’t fix any such offset. Where the table sits depends on the particular boot arrangement.',
        },
        {
          t: 'The RISC-V core boots from the first 0xE000 bytes, so the Arm core’s code has to start after it',
          why: 'Nothing in the linker script assigns that region to the second core. The region’s name tells you what it is for.',
        },
      ],
    },
    {
      kind: 'concept',
      q: `Before the 2026 kit arrives, a teammate orders spare boards. The reference Makefile says \`-D__MSPM0L2228__\`, so they buy TI’s LP-MSPM0L2228 LaunchPad and assume it *is* the competition board. What does the evidence support?`,
      choices: [
        {
          t: 'The Makefile proves the MCU only; the rules name a custom board, the MSP-LITO-L2228',
          ok: true,
          why: 'A compiler define identifies the chip. The board in the kit is defined by the rules, and they describe the LaunchPad as "largely interchangeable": close, but with a different button, LED and probe arrangement.',
        },
        {
          t: 'The Makefile define identifies the board as well, since each TI microcontroller has exactly one evaluation board',
          why: 'A microcontroller can sit on any number of boards. The define selects device headers. It doesn’t select a PCB.',
        },
        {
          t: 'The LaunchPad cannot be used at all, because eCTF firmware only runs on boards supplied by MITRE',
          why: 'The rules provide a separate bootloader build for LaunchPad boards, so you can use them. They are not identical to the kit board, though.',
        },
        {
          t: 'Nothing can be known about the 2026 hardware until the physical kit has been opened and inspected',
          why: 'The rules site and the reference repository are public, and between them they state both the MCU and the board before any kit arrives.',
        },
      ],
    },
    {
      kind: 'security',
      q: `You are asked to practise for an upcoming eCTF by attacking the 2023 PARED reference design. Which framing is correct?`,
      choices: [
        {
          t: 'Attack your own build of it, on hardware or emulation you control, to practise the method',
          ok: true,
          why: 'Reference designs are public and vulnerable on purpose, which makes them legitimate practice targets when you run them yourself. Expect next year’s platform and system to differ.',
        },
        {
          t: 'Its vulnerabilities will reappear in this year’s designs, so memorise the list',
          why: 'Each year has a new system and new requirements. What transfers is the method of finding weaknesses. A list of last year’s weaknesses doesn’t.',
        },
        {
          t: 'It is representative of how production car key fobs are built, so findings apply to real vehicles',
          why: 'It is a teaching design that was built to be insecure. Nothing supports drawing conclusions about commercial products from it.',
        },
        {
          t: 'Because the code is public, any device running similar firmware is a fair target for the same attacks',
          why: 'You’re authorised to attack a target only if you own it or have permission. The fact that example code is available never gives you that.',
        },
      ],
    },
    {
      kind: 'concept',
      q: `Across the ten years, which element of the competition setup has been the most stable?`,
      choices: [
        {
          t: 'A functional specification, security requirements and an insecure reference design',
          ok: true,
          why: 'Every repository has this shape, whatever the chip: a reference implementation, host-side tools, and a defined interface between them.',
        },
        {
          t: 'The use of Docker containers to make every reference build reproducible',
          why: 'Vagrant, Nix and vendor IDEs all appear in the table. Containers were used in some years and not in others.',
        },
        {
          t: 'Flashing team firmware over a debug probe with a recent OpenOCD',
          why: 'Look at the flashing column again: different years used ISP programmers, SD cards, vendor tools and serial bootloaders.',
        },
        {
          t: 'A 32-bit microcontroller with at least 256 KB of internal flash',
          why: 'The 2017 part is 8-bit, and two years used Linux-class boards that boot from SD. Memory size isn’t constant across the years.',
        },
      ],
    },
    {
      kind: 'security',
      q: `eCTF 2025 SR2 says a Decoder decodes only genuine frames from its own Satellite System; SR3 says it decodes only frames with strictly increasing timestamps. An attacker records a genuine frame and sends it again an hour later. Which requirement is the one that forbids decoding it?`,
      choices: [
        {
          t: 'SR3: the replayed frame is authentic, but its timestamp does not increase',
          ok: true,
          why: 'A replayed frame still carries a valid proof of origin, so an authenticity check passes it. Only a freshness rule rejects it, and here that rule is that timestamps must increase.',
        },
        {
          t: 'SR2: a frame that has been sent before is no longer a genuine frame from the satellite',
          why: 'Whether a frame is genuine depends on who produced it. A bit-for-bit copy of a real frame was produced by the real system.',
        },
        {
          t: 'Neither: both requirements are met, because the frame was valid when it was first transmitted',
          why: 'The decoder evaluates each frame when it arrives, against the timestamps it has already seen. Being valid the first time doesn’t settle the second arrival.',
        },
        {
          t: 'Both equally: authenticity and freshness are two names for the same property',
          why: 'They are separate properties with separate mechanisms, and a design can have either one without the other.',
        },
      ],
    },
  ],
};

const esp32: Lesson = {
  id: 'ectf-plat-esp32',
  title: 'ESP32 as the introductory platform',
  minutes: 50,
  summary:
    'A cheap board with real secure boot, flash encryption and eFuses that you can learn on. It is also a different machine from any eCTF kit.',
  skills: ['ectf-plat-esp32-security'],
  blocks: [
    `## Why this course practises on the ESP32

Secure boot, key storage and debug lock-down are things you have to practise on real hardware before a competition. So which hardware should you practise on?

The competition board is a poor choice. It's announced late, it costs more, and, as the last lesson showed, next year's board may be a different chip.

A practice board needs three things. It has to be available now. It has to have real hardware security features with public documentation. And it has to be cheap enough that you can afford a mistake.

This course uses the ESP32 family for that. In this lesson we'll look at what the ESP32 gives you, and at where it stops being a guide to competition hardware.`,

    `## "ESP32" is a family, and the members differ

The first thing to know is that "ESP32" isn't one chip. The name covers chips with different instruction sets. Here is the family as ESP-IDF v6.1's own configuration files describe it${src('Kconfig', S.idfKconfig, 'ESP32 caps', S.idfCaps32, 'S3 caps', S.idfCapsS3, 'C3 caps', S.idfCapsC3, 'C6 caps', S.idfCapsC6)}:

| Chip | Architecture | Cores | CPU frequency options up to | Notable |
|---|---|---|---|---|
| ESP32 (original) | Xtensa | 2 | 240 MHz | Wi-Fi + Bluetooth |
| ESP32-S3 | Xtensa | 2 | 240 MHz | USB OTG and USB Serial/JTAG |
| ESP32-C3 | RISC-V | 1 | 160 MHz | USB Serial/JTAG |
| ESP32-C6 | RISC-V | 1 | 160 MHz | Wi-Fi + Bluetooth + IEEE 802.15.4, USB Serial/JTAG |

The configuration files don't name the cores, so those come from the datasheets. The ESP32 has "single-/dual-core 32-bit **LX6** microprocessor(s)" and the ESP32-S3 has an "Xtensa 32-bit **LX7** dual-core microprocessor"${src('ESP32 datasheet v5.3', S.esp32ds, 'ESP32-S3 datasheet v2.2', S.esp32s3ds)}. A common module, the ESP32-WROOM-32E, carries an ESP32-D0WD-V3 chip and 4, 8 or 16 MB of flash${src('module datasheet', S.espWroom32e)}.

Neither Xtensa nor RISC-V is Arm. The eCTF 2024 and 2025 part (MAX78000) and the eCTF 2026 part (MSPM0L2228) both have an Arm Cortex-M core as their main processor, as lessons 3 and 4 show. So the ESP32 already differs from those kits at three levels: the instruction set, the exception model and the debugger.`,

    {
      t: 'widget',
      name: 'mcu-block-diagram',
      props: { platform: 'esp32' },
      caption:
        'Click through the ESP32 blocks. Note which blocks are on the chip and which are outside it. In particular, find where the program flash lives.',
    },

    `## Where the code lives: external flash

The block diagram shows something you should stop on. On the original ESP32 the program is stored in an SPI flash chip *outside* the SoC. GPIO6 to 11 (and usually GPIO16 and 17) are wired to the module's SPI flash/PSRAM${src('ESP-IDF GPIO reference', S.idfGpio)}.

So how does the CPU run code that lives on another chip? It reaches the flash through a cache that maps flash into the address space. The mapped regions are IROM at \`0x400D0000\` to \`0x40400000\` and DROM at \`0x3F400000\` to \`0x3F800000\`. Internal RAM appears as DRAM at \`0x3FFAE000\` to \`0x40000000\` and as IRAM at \`0x40080000\` to \`0x400AA000\`${src('soc.h', S.idfSoc)}.

This one fact shapes the whole security design. Anyone with a soldering iron or a clip can read an external flash chip without touching the CPU. Two features exist because of that:

- **Flash encryption** makes what's stored on that external chip unreadable without a key held inside the SoC.
- **Secure boot** makes the SoC refuse to run flash contents that aren't correctly signed.

The two answer different threats. Flash encryption protects the confidentiality of stored code and data, and secure boot protects the authenticity of what runs. They're usually enabled together.`,

    {
      t: 'widget',
      name: 'memory-map',
      props: { platform: 'esp32' },
      caption:
        'Find the regions that are backed by external flash through the cache. Then find the ones that are internal RAM or mask ROM.',
    },

    `## Boot chain and Secure Boot V2

To see what secure boot protects, we first need the order in which things run after reset.

Code in the mask ROM runs first (the ROM is at \`0x40000000\` to \`0x40070000\` on the ESP32${src('soc.h', S.idfSoc)}). It loads a **second-stage bootloader** from a flash offset that the ROM fixes: \`0x1000\` on the original ESP32, and \`0x0\` on the ESP32-S3, -C3 and -C6. The second-stage bootloader then reads the partition table (default offset \`0x8000\`) and starts the application (the factory app defaults to \`0x10000\`)${src('ROM caps, ESP32', S.idfRom32, 'ROM caps, C3', S.idfRomC3, 'partition tables', S.idfPart)}.

**Secure Boot V2** turns that chain of loading into a chain of verification. The ROM bootloader verifies the second-stage bootloader's signature, and the second-stage bootloader verifies the app. The default scheme is RSA-PSS with RSA-3072 keys.

Not every chip can do this. On the ESP32 it is available only from chip revision v3.0, and on the ESP32-C3 from v0.3. The ESP32-C6 supports RSA-3072 or ECDSA-256${src('secure-boot-v2.rst', S.idfSb2)}.

For ESP32 chips before revision v3.0 there is the older **Secure Boot V1**. It is an AES-based scheme with a 256-bit key in eFuse BLOCK2, and it is enabled permanently by the \`ABS_DONE_0\` eFuse${src('secure-boot-v1.rst', S.idfSb1)}.

Every chain of verification has to start from something that isn't itself verified. That starting point is called the trust anchor, and it's the part an attacker can't rewrite: the mask ROM, plus the [[eFuse]] bits that hold (a digest of) the public key and the enable flags.`,

    {
      t: 'widget',
      name: 'boot-sequence',
      props: { platform: 'esp32' },
      caption:
        'Step from reset to app. At each stage, ask yourself: who verified this stage, and with what key, stored where?',
    },

    {
      t: 'check',
      questions: [
        {
          q: `You are given an original ESP32 whose chip revision reads v1.0 and asked to turn on secure boot. Which scheme can this chip use?`,
          kind: 'arch',
          choices: [
            {
              t: `Secure Boot V1, the older AES-based scheme`,
              ok: true,
              why: `V2 needs revision v3.0 or later on the original ESP32, so a v1.0 part has only V1: a 256-bit key in eFuse BLOCK2, enabled permanently by ABS_DONE_0. Knowing that it is permanent is the reason to rehearse it on a spare.`,
            },
            {
              t: `Secure Boot V2 with its default RSA-3072 keys`,
              why: `V2 is the default scheme in current ESP-IDF, but the silicon has to support it. On the original ESP32 that support starts at a later revision than this one.`,
            },
            {
              t: `Secure Boot V2 with the ECDSA-256 key option`,
              why: `The ECDSA-256 option is listed for the ESP32-C6, a different family member. A choice of key type doesn't help a chip whose ROM lacks V2 altogether.`,
            },
            {
              t: `None, since revisions before v3.0 have no secure boot`,
              why: `Older revisions do have a scheme, the earlier V1. Lacking V2 isn't the same as lacking secure boot.`,
            },
          ],
        },
      ],
    },

    `## Flash encryption: two different schemes under one name

Secure boot covered what runs. Flash encryption covers what can be read, and here the family splits again, into two schemes that share a name:

- **Original ESP32:** this is *not* XTS. It uses AES-256 with the key in the \`flash_encryption\` eFuse (BLOCK1). Each 32-byte block is encrypted with its own key, derived by XORing the main key with the block's flash offset. That's the "key tweak", controlled by \`FLASH_CRYPT_CONFIG\`, with a recommended value of \`0xF\`. The enable state is a counter eFuse, \`FLASH_CRYPT_CNT\`. It has 7 bits, and an odd number of set bits means encryption is on.
- **Newer chips (S3, C3, C6):** these use XTS-AES (IEEE Std 1619-2007). The ESP32-S3 supports a 256-bit or a 512-bit key. The ESP32-C3 and -C6 support the 256-bit key only. Keys live in \`BLOCK_KEYN\` eFuses with a key-purpose eFuse, and the counter is \`SPI_BOOT_CRYPT_CNT\`.

The source for both is the same document${src('flash-encryption.rst', S.idfFe)}.

There are two consequences here that you should learn to draw for yourself. First, a tutorial written for one family member can be wrong for another, even though both say "flash encryption". Second, neither scheme authenticates. Encryption stops an attacker reading the flash, but it doesn't stop them *changing* the ciphertext. Stopping that is secure boot's job.`,

    {
      t: 'check',
      questions: [
        {
          q: `On an original ESP32 you read the 7-bit \`FLASH_CRYPT_CNT\` eFuse and find exactly 3 bits set. What state is flash encryption in?`,
          kind: 'security',
          choices: [
            {
              t: `On, because 3 is an odd number of set bits`,
              ok: true,
              why: `On this chip an odd count of set bits means encryption is enabled. Each further bit you burn flips the state, and once all 7 are used there is nothing left to burn.`,
            },
            {
              t: `Off: it is on only when all 7 bits are set`,
              why: `The counter isn't read as a single flag that needs every bit. Its state comes from whether the number of set bits is odd or even.`,
            },
            {
              t: `Off: 3 set bits is fewer than half of the 7`,
              why: `The counter isn't compared with a threshold. Count the set bits and look at their parity.`,
            },
            {
              t: `Unknown until you read SPI_BOOT_CRYPT_CNT too`,
              why: `That counter belongs to the newer XTS-AES chips (S3, C3, C6). The original ESP32 uses its own counter, which you have already read.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'security',
      title: 'eFuses are one-way, and fault injection is a documented limit',
      md: `You can program an eFuse bit once, and you can never clear it. That is what makes eFuses a trust anchor, and it is also what makes a mistake permanent: a board with secure boot enabled against a key you have lost is finished. Practise the whole flow on a board you are prepared to lose, and read the ESP-IDF security guides end to end first.

Hardware protections also have published limits, and you should know these ones.

Espressif's own vulnerability list records CVE-2023-35818, advisory AR2023-005: bypassing Secure Boot and Flash Encryption using electromagnetic fault injection, applicable to ESP32 chip revisions v3.0/v3.1${src('vulnerabilities.rst', S.idfVuln)}.

Two earlier advisories concern older silicon. CVE-2019-15894 is a fault injection that bypasses the Secure Boot digest check at start-up. CVE-2019-17391 is a fault just after reset that defeats eFuse read protection and exposes the flash-encryption and secure-boot keys. For the second, Espressif states that there is no software mitigation for deployed parts and that the ESP32-D0WD-V3 "has checks in ROM which prevent this attack"${src('CVE-2019-15894 advisory', S.espAdv15894, 'CVE-2019-17391 advisory', S.espAdv17391)}.

Put those together carefully, because this is a place where people really do get it wrong. Revision 3 closed *those two* attacks. AR2023-005 then showed a different fault-injection attack on revision 3 itself, and it says there is "no immediate mitigation". So "V3 fixes fault injection" is false. The accurate sentence is: V3 has ROM checks against the 2019 attacks and is still subject to the 2023 one. (The researchers' own write-ups and the NVD entries were not read for this course. The statements above are Espressif's.)

Here is the defence, and how to check it:

- Treat physical access as a threat-model decision. Secure boot does not make it disappear.
- Where the design allows, keep long-term secrets off devices that will be in an attacker's hands.
- Verify the eFuse state on your own board with the read-only summary command in Espressif's esptool suite (confirm the exact command name in the [esptool repository](${S.esptool})).`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      title: 'Assuming GPIO is GPIO',
      md: `It's tempting to think any GPIO pin will do for any job. On the original ESP32 that goes wrong in four ways${src('ESP-IDF GPIO reference', S.idfGpio)}:

- GPIO0, 2, 5, 12 and 15 are strapping pins, sampled at reset.
- GPIO34 to 39 are input-only and have no software pull resistors.
- GPIO12 to 15 are the JTAG pins.
- ADC2 pins can't be used while Wi-Fi is in use.

A circuit that pulls a strapping pin the wrong way stops the board booting.

None of these particular rules carries over to a MAX78000 or an MSPM0. But every chip has *some* list like this, and finding it is a first-day job.`,
    },

    {
      t: 'predict',
      q: `You have a working flashing script for an original ESP32 that writes the second-stage bootloader at offset 0x1000, the partition table at 0x8000 and the app at 0x10000. You point the same script, unchanged, at an ESP32-C3 board with a bootloader built for the C3. What happens at reset, and why?`,
      choices: [
        {
          t: 'The ROM finds no valid bootloader where it looks, so the board does not start the app',
          ok: true,
          why: 'The C3 ROM expects the second-stage bootloader at flash offset 0x0. The image you wrote at 0x1000 is intact, but the ROM never looks there.',
        },
        {
          t: 'It boots normally, because the ROM scans the flash for a valid bootloader header and starts it',
          why: 'The ROM doesn’t search. The bootloader offset is fixed in each chip’s ROM.',
        },
        {
          t: 'The bootloader starts, but it ignores the partition table and so cannot find the app',
          why: 'It’s the second-stage bootloader that reads the partition table, so that bootloader has to be found and started first.',
        },
        {
          t: 'The C3’s ROM rejects the image, because the script was written for an Xtensa chip',
          why: 'The bootloader was built for the right chip, and a flashing script has no instruction set. Think about where the ROM reads from.',
        },
      ],
      reveal: `The ROM-fixed bootloader offset is \`0x1000\` on the original ESP32 and \`0x0\` on the S3, C3 and C6${src('ROM caps, ESP32', S.idfRom32, 'ROM caps, C3', S.idfRomC3)}. The vendor is the same, the SDK is the same, and the box says "ESP32" both times, yet the offset is different.

Take a wider lesson from that. If two members of one family differ in where the first-stage loader looks, you should assume nothing about a chip from a different vendor.`,
    },

    `## Why it is a good learning board

- Its security features are real hardware features with public, versioned documentation in the ESP-IDF repository. That means you can cite the exact file a claim comes from.
- The newer chips have a built-in USB Serial/JTAG controller. It gives you a serial console, flashing and JTAG debugging over one USB cable at the same time (D+/D− on GPIO19/18 for the C3, GPIO20/19 for the S3, GPIO13/12 for the C6)${src('usb-serial-jtag-console.rst', S.idfUsbJtag)}, so you can practise debugger-based work without a separate probe.
- The family contains two instruction sets, so you meet "same SDK, different core" early.
- The external flash makes the confidentiality threat concrete. You can see for yourself why flash encryption exists.

## Why it is not a substitute for a competition board

Now the other side. Each row below is a question you'd ask about any board, the ESP32's answer, and the reason that answer doesn't carry over to an eCTF kit.

| Question | ESP32 answer | Why that does not transfer |
|---|---|---|
| Where is the program? | External SPI flash, mapped through a cache | The MAX78000 (eCTF 2024, 2025) and MSPM0L2228 (eCTF 2026) have internal flash at fixed addresses (lessons 3 and 4) |
| What is the core? | Xtensa or RISC-V | Those kits are Cortex-M4F (+RISC-V) and Cortex-M0+: different exception model, stack frames, toolchain and disassembly |
| How is firmware installed? | esptool through the ROM's serial download mode, or USB Serial/JTAG | 2024/2025 used a MITRE bootloader dropped onto a DAPLink drive; 2026 uses a MITRE bootloader installed once with TI UniFlash through an external probe |
| Who chooses the security features? | You, in ESP-IDF configuration | The competition rules decide what you may enable; a feature the chip has can be off-limits |
| What runs underneath? | ESP-IDF, which is built on FreeRTOS | The eCTF reference designs are structured around the vendor SDK for that year; whether an RTOS is used is a per-year, per-team decision to check |`,

    {
      t: 'callout',
      kind: 'decision',
      title: 'Learn the mechanism on the ESP32, then re-derive the facts',
      md: `The alternative would be to learn directly on a past competition board. That gives you accurate facts for one year and the same transfer problem the next year, at higher cost and with thinner public material.

The choice here is to learn the *mechanisms* where they are cheapest to practise. Those mechanisms are a ROM that anchors trust, keys in one-time-programmable storage, a verified boot chain, encrypted storage and debug lock-down. After that, you practise re-deriving the chip-specific facts for the MAX78000 and the MSPM0L2228 from their own documents.`,
    },

    {
      t: 'exercise',
      prompt: `An ESP32-based product stores a per-device secret in its application image. The team enables flash encryption but not secure boot, arguing "the attacker cannot read the flash, so they cannot learn the secret or do anything useful". Using only what this lesson has said about what each feature does, describe one concrete attack the team has not ruled out, and say which feature addresses it.`,
      hints: [
        `Separate two properties that the team's argument runs together: who can *read* the stored bytes, and who decides *what code runs*.`,
        `Flash encryption, as this lesson described it, doesn't authenticate. So what can someone with physical access to the flash chip still do to its contents, even without understanding them?`,
        `Suppose the device will execute whatever is in flash. Think about what an attacker would want it to execute, and what the device would then do with its own key on the attacker's behalf.`,
      ],
      solution: `Flash encryption keeps the stored bytes confidential. It doesn't decide what the CPU is allowed to execute. Without secure boot, nothing verifies the bootloader or the app before they run, so the attack that remains is on **authenticity**.

Here's how it goes. An attacker with access to the flash chip (or to the download interface, if it hasn't been restricted) tries to get the device to run code of their choosing. That code runs with the device's own decryption in effect, so it can output the secret directly.

How much work that takes depends on details: whether the attacker can produce validly encrypted content, and whether download mode has been locked down. That dependence is exactly why "they cannot read it" isn't an argument. Encryption alone also doesn't prevent someone modifying ciphertext to corrupt code or roll it back.

The feature that addresses this is **secure boot**. The ROM verifies the second-stage bootloader and the bootloader verifies the app, so unsigned code doesn't run.

The general rule is that confidentiality and authenticity are separate properties, and each needs its own mechanism. To verify the defence on a board you own, enable both, then confirm that an unsigned image is refused at boot and that the eFuse summary shows the enable bits set.`,
    },

    `## Working on the board: pins, electrical limits and interfaces

The rest of this lesson is the practical half: what you need to know to wire, build, flash and debug an original ESP32. It uses the same headings the next two lessons use for the eCTF parts, so you can compare them later.

**Communication interfaces.** ESP-IDF's capability header for the ESP32 counts 3 UARTs, 2 I2C controllers, 3 SPI peripherals (one of them shares the bus of the module's flash), 1 TWAI (CAN) controller, 2 DAC channels and 40 GPIO numbers${src('soc_caps.h', S.idfCaps32h)}.

Most peripheral signals can be routed to most pins. That's convenient, and it's also why the pin *restrictions* matter: the routing is flexible, but the electrical and boot-time rules are not.

**Logic levels and drive.** These values are from the DC characteristics table of the datasheet (Table 5-3, at 3.3 V and 25 °C)${src('ESP32 datasheet v5.3', S.esp32ds)}:

| Parameter | Value |
|---|---|
| Input high, V_IH | at least 0.75 × VDD, at most VDD + 0.3 V |
| Input low, V_IL | at most 0.25 × VDD |
| Output high, V_OH | at least 0.8 × VDD |
| Output low, V_OL | at most 0.1 × VDD |
| Source current I_OH, drive strength at maximum | 40 mA typical (20 mA in the VDD_SDIO domain) |
| Sink current I_OL, drive strength at maximum | 28 mA typical |
| Internal pull-up / pull-down | 45 kΩ typical |
| Supply pins, absolute maximum (Table 5-1) | 3.6 V |

There are two things that table does **not** contain, although you'll read both online.

The first is a 5 V-tolerance statement. The only input limit the table gives is VDD + 0.3 V, so a 5 V signal needs a divider or a level shifter.

The second is a "recommended 12 mA per pin" figure. Designing for a few milliamps per pin is sound conservative practice, because the 40 mA and 28 mA entries are *typical* values at maximum drive strength and are not guaranteed minimums. But that margin is your own design choice. It isn't a datasheet number.

**ADC.** The chip has two 12-bit SAR ADCs. The reference is 1100 mV by design and varies from chip to chip, which is why ESP-IDF has a calibration layer.

The usable input range depends on the attenuation setting (datasheet Table 4-4). For attenuation 0 to 3 the ranges are 100 to 950 mV, 100 to 1250 mV, 150 to 1750 mV and 150 to 2450 mV${src('ESP32 datasheet v5.3', S.esp32ds, 'adc_calibration.rst', S.idfAdcCal)}. So the ADC doesn't read down to 0 V or up to 3.3 V.`,

    {
      t: 'figure',
      caption:
        'The datasheet input thresholds of an original ESP32 at VDD = 3.3 V on one voltage scale, with two signals from other boards placed on it. Positions are to scale from 0 V to 5 V.',
      svg: `<svg viewBox="0 0 660 210" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs>
    <marker id="ectfp2-volt-arrow" viewBox="0 0 10 10" refX="5" refY="9" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L5 9 L10 0" fill="none" stroke="currentColor" stroke-width="1.5"/>
    </marker>
  </defs>
  <text x="254" y="22" text-anchor="middle">1.8 V sensor high</text>
  <line x1="254" y1="30" x2="254" y2="62" stroke="currentColor" stroke-width="1.5" marker-end="url(#ectfp2-volt-arrow)"/>
  <text x="600" y="22" text-anchor="end">5 V sensor output</text>
  <line x1="598" y1="30" x2="598" y2="62" stroke="currentColor" stroke-width="1.5" marker-end="url(#ectfp2-volt-arrow)"/>
  <rect x="60" y="66" width="89" height="50" fill="var(--ok-soft)" stroke="var(--line)"/>
  <rect x="149" y="66" width="178" height="50" fill="var(--warn-soft)" stroke="var(--line)"/>
  <rect x="327" y="66" width="122" height="50" fill="var(--ok-soft)" stroke="var(--line)"/>
  <rect x="449" y="66" width="151" height="50" fill="var(--bad-soft)" stroke="var(--line)"/>
  <text x="104" y="96" text-anchor="middle">reads 0</text>
  <text x="238" y="96" text-anchor="middle">not guaranteed</text>
  <text x="388" y="96" text-anchor="middle">reads 1</text>
  <text x="524" y="96" text-anchor="middle">over the limit</text>
  <line x1="60" y1="116" x2="600" y2="116" stroke="currentColor"/>
  <g stroke="currentColor">
    <line x1="60" y1="116" x2="60" y2="124"/><line x1="149" y1="116" x2="149" y2="124"/>
    <line x1="327" y1="116" x2="327" y2="124"/><line x1="416" y1="116" x2="416" y2="124"/>
    <line x1="449" y1="116" x2="449" y2="124"/><line x1="600" y1="116" x2="600" y2="124"/>
  </g>
  <text x="60" y="142" text-anchor="middle">0 V</text>
  <text x="149" y="142" text-anchor="middle">0.825</text>
  <text x="327" y="142" text-anchor="middle">2.475</text>
  <text x="408" y="142" text-anchor="middle">3.3</text>
  <text x="456" y="142" text-anchor="middle">3.6</text>
  <text x="600" y="142" text-anchor="middle">5 V</text>
  <text x="149" y="176" text-anchor="middle" fill="var(--muted)">0.25 × VDD</text>
  <text x="327" y="176" text-anchor="middle" fill="var(--muted)">0.75 × VDD</text>
  <text x="470" y="176" text-anchor="middle" fill="var(--muted)">VDD + 0.3 V</text>
  <text x="60" y="202" fill="var(--muted)">VDD = 3.3 V. Input thresholds and limit from the datasheet DC table.</text>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: `You need the ESP32's ADC to measure a signal that swings between 0.2 V and 2.0 V. Which attenuation setting covers the whole swing?`,
          kind: 'circuit',
          choices: [
            {
              t: `Attenuation 3, the 150 to 2450 mV range`,
              ok: true,
              why: `Its range starts below 0.2 V and ends above 2.0 V, so both ends of the signal fall inside it. It is the only setting in the table that reaches 2.0 V.`,
            },
            {
              t: `Attenuation 2, the 150 to 1750 mV range`,
              why: `This range ends at 1.75 V, so the top of a 2.0 V swing would clip. Compare the top of each range with the largest voltage you need to read.`,
            },
            {
              t: `Attenuation 0, the 100 to 950 mV range`,
              why: `The lowest attenuation gives the narrowest range. Less than half of this signal's swing would fit in it.`,
            },
            {
              t: `Any setting, since the ADC reads 0 to 3.3 V`,
              why: `No setting covers the full supply range. Each attenuation has its own window, and none of them starts at 0 V.`,
            },
          ],
        },
      ],
    },

    {
      t: 'worked',
      title: 'Bringing a 5 V output safely into an ESP32 input',
      problem: `A sensor board drives a logic output between 0 V and 5 V. You want to read it on an original ESP32 GPIO with VDD = 3.3 V, using a two-resistor divider: R1 from the sensor output to the GPIO, R2 from the GPIO to ground. The available values are 10 kΩ and 20 kΩ. Use the datasheet figures from this lesson: V_IH at least 0.75 × VDD, inputs at most VDD + 0.3 V.`,
      steps: [
        {
          ask: `Between which two voltages must the divided "high" land?`,
          md: `It must be high enough to read as 1: at least 0.75 × 3.3 V = **2.475 V**. And it must not exceed the input limit: 3.3 V + 0.3 V = **3.6 V**. So the target window is 2.475 V to 3.6 V.`,
        },
        {
          ask: `Which way round do the two resistors go, and what voltage results?`,
          md: `The GPIO sees 5 V × R2 / (R1 + R2). With R1 = 10 kΩ and R2 = 20 kΩ that is 5 × 20 / 30 = **3.33 V**, inside the window with 0.27 V to spare below the limit. The other way round, 5 × 10 / 30 = 1.67 V, which falls in the band where the reading isn't guaranteed.`,
        },
        {
          ask: `What does the divider ask of the sensor's output?`,
          md: `While the output is high, current flows through both resistors: 5 V / 30 kΩ ≈ **0.17 mA**. Confirm in the sensor's datasheet that its output can source that. It is the other device's number to check, not yours to assume.`,
        },
        {
          ask: `When is the pin at greatest risk, even with the divider in place?`,
          md: `The input limit is tied to VDD. If the sensor board powers up first and drives 3.33 V into an ESP32 that has no supply yet, the pin is far above VDD + 0.3 V. Power both boards from the same switched supply, or make sure the ESP32 is powered before the sensor's output goes high.`,
        },
      ],
      takeaway: `10 kΩ on top and 20 kΩ to ground puts 3.33 V on the pin: a valid 1 and under the 3.6 V limit. The method carries over: take the window from the datasheet as fractions of the supply, place the divided voltage in it, check the current the source must supply, and check the case where one board is unpowered. A divider only works in this direction; a signal going the other way, or a bidirectional line, needs a level shifter.`,
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: before you connect another board to a GPIO',
      md: `The datasheet gives you no 5 V tolerance and an input limit of VDD + 0.3 V, and the supply pins are rated to 3.6 V absolute maximum. An over-voltage on a pin may not fail at once, which makes it easy to miss on the bench.

- Measure the other board's output high with a meter before you wire it in. Don't trust a forum's or a label's idea of its logic level.
- If it is above 3.6 V, put a divider or a level shifter in the path first, as in the worked example.
- Keep the five strapping pins (GPIO0, 2, 5, 12, 15) free of anything that could pull them at reset, and use GPIO34 to 39 only as inputs with external pull resistors.
- Power the ESP32 before, or together with, anything that drives its pins.
- Design for a few milliamps per output pin. The 40 mA and 28 mA figures are typical values at maximum drive strength, not guaranteed ones.`,
    },

    {
      t: 'code',
      lang: 'c',
      status: 'idf-checked',
      caption:
        'This configures one output and one input with the ESP-IDF v6.1 GPIO driver. Each call and constant was checked against driver/gpio.h. The fragment was not compiled as a program or run on a board.',
      code: String.raw`#include "driver/gpio.h"

void pins_init(void)
{
    gpio_config_t led = {
        .pin_bit_mask = 1ULL << GPIO_NUM_4,
        .mode         = GPIO_MODE_OUTPUT,
        .pull_up_en   = GPIO_PULLUP_DISABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE,
        .intr_type    = GPIO_INTR_DISABLE,
    };
    gpio_config(&led);

    gpio_config_t button = {
        .pin_bit_mask = 1ULL << GPIO_NUM_27,
        .mode         = GPIO_MODE_INPUT,
        .pull_up_en   = GPIO_PULLUP_ENABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE,
        .intr_type    = GPIO_INTR_DISABLE,
    };
    gpio_config(&button);

    gpio_set_level(GPIO_NUM_4, 1);
    int pressed = (gpio_get_level(GPIO_NUM_27) == 0);
    (void)pressed;
}`,
      explain: [
        {
          lines: '5-12',
          md: '`pin_bit_mask` is a 64-bit mask with one bit per GPIO number, so one call can configure several pins. `gpio_config` routes the pad to the GPIO function and enables its output driver. We chose GPIO4 because it avoids all three problems from earlier: it isn’t a strapping pin, it isn’t a flash pin and it isn’t input-only.',
        },
        {
          lines: '14-21',
          md: 'This is an input with the internal pull-up (about 45 kΩ) enabled. The pin reads 1 when the button is open and 0 when the button connects it to ground. The same code on GPIO34 to 39 would leave the pin floating, because those pads have no internal pull resistors.',
        },
        {
          lines: '23-24',
          md: '`gpio_set_level` writes the output register, and `gpio_get_level` samples the pad. "Pressed" is level 0 because the button pulls the pin low.',
        },
      ],
    },

    `## Development environment, build and flash

Getting from nothing to a running program takes four steps.

1. **Install.** Since ESP-IDF v6.0 the default on Linux is the ESP-IDF Installation Manager: add Espressif's APT repository, run \`sudo apt install eim\`, then \`eim install\`${src('eim-install-idf.rst', S.idfEim, 'linux-setup.rst', S.idfLinux)}. The rendered "stable" documentation showed v6.1.1 when it was checked. This course's code is checked against v6.1.
2. **Select the chip.** Run \`idf.py set-target esp32\` (or \`esp32s3\`, \`esp32c3\`, …). This is the step that picks the toolchain, the memory layout and the bootloader offset we met in the boot chain section. It also clears any existing build and configuration in the project.
3. **Build.** \`idf.py build\` compiles the second-stage bootloader, the partition table and your application.
4. **Flash and watch.** \`idf.py -p PORT flash monitor\` writes all three at the offsets for the selected target, using esptool through the ROM's serial download mode. Then it opens the serial console${src('start-project.rst', S.idfStart)}.

You should see the ROM's boot messages, then the second-stage bootloader's log, then your application's output. If nothing appears, the usual causes are the wrong serial port, or a strapping pin that your circuit is holding at the wrong level.

## Debugging workflow

- **Serial log first.** \`idf.py monitor\` shows the boot chain's own messages, so you can tell *which stage* failed. In a boot problem, that's the most useful single fact you can have.
- **JTAG when you need to stop the CPU.** On the original ESP32, JTAG is on GPIO12 to 15 and needs an external probe or a board with one built in. \`idf.py openocd\` starts Espressif's OpenOCD and \`idf.py gdb\` connects GDB to it${src('using-debugger.rst', S.idfJtagUse, 'JTAG guide', S.idfJtag)}. The board configuration file depends on your hardware (the guide's example for the ESP-WROVER-KIT is \`board/esp32-wrover-kit-3.3v.cfg\`). The S3, C3 and C6 need no probe, because their USB Serial/JTAG controller does the job over the USB cable.
- **JTAG is also an attack surface.** By default, enabling Secure Boot or flash encryption makes the bootloader disable JTAG permanently by eFuse on the first boot${src('secure-boot-v2.rst', S.idfSb2, 'flash-encryption.rst', S.idfFe)}. That is one of the irreversible steps to rehearse on a spare board.

## Hardware limitations to design around

To pull the lesson together, these are the limits you have to design around:

- Program storage is outside the chip, so anything that isn't encrypted can be read with a flash clip.
- Pin choice is a design decision. You have five strapping pins, six input-only pins without pull resistors, the flash pins, and ADC2 lost to Wi-Fi.
- Inputs are limited to VDD + 0.3 V. The ADC covers roughly 0.1 to 2.45 V at most and needs calibration.
- eFuse changes are permanent, and published fault-injection attacks exist for every revision of the original ESP32.`,

    {
      t: 'worked',
      title: 'Ordering a first secure-boot rehearsal so the board stays usable',
      problem: `You have a spare original ESP32 development board and want to rehearse turning on Secure Boot V2 and flash encryption. Some of the steps burn eFuses, so they can't be undone. Put the work in an order that leaves you with a board you can still flash and learn from, using only what this lesson states.`,
      steps: [
        {
          ask: `What has to be true of the chip before V2 is even possible, and how do you find out without changing anything?`,
          md: `On the original ESP32, Secure Boot V2 needs chip revision v3.0 or later. Find the revision, and read the current eFuse state with the read-only summary command in Espressif's esptool suite (confirm its exact name in the esptool repository). Both steps only read. If the revision is older, the only scheme is V1, which is enabled permanently, so stop and rethink the rehearsal.`,
        },
        {
          ask: `Which debugging access does the first secure boot take away?`,
          md: `By default, enabling Secure Boot or flash encryption makes the bootloader disable JTAG permanently by eFuse on the first boot. So do any JTAG-based debugging you still need before that boot, and plan to work from the serial log afterwards.`,
        },
        {
          ask: `What must exist somewhere safe before the first signed boot?`,
          md: `The signing key. A board with secure boot enabled against a key you have lost is finished. Keep a copy of the key outside the project's build directory before you enable anything, and check that you can sign an image with it.`,
        },
        {
          ask: `After the irreversible step, how do you confirm it did what you meant?`,
          md: `Two tests: an unsigned image must be refused at boot, and the eFuse summary must now show the enable bits set. If the summary shows something you didn't expect, record it and stop before you burn anything else.`,
        },
      ],
      takeaway: `Read-only checks first, then the steps that remove access, then the key backup, and only then the burn, followed by a test that proves it worked. The same order applies to any one-time setting on any chip: confirm the part supports it, know what it takes away, secure what you'll need afterwards, and practise on a board you are prepared to lose.`,
    },

    {
      t: 'exercise',
      prompt: `A sensor board powered from 1.8 V drives a logic output straight into an ESP32 GPIO. The ESP32's VDD is 3.3 V. Using the datasheet thresholds in this lesson: (a) what is the lowest input voltage the ESP32 is guaranteed to read as a 1? Enter it in volts. (b) Will the sensor's "high" of at most 1.8 V be read reliably? (c) Is the ESP32's own output high safe for the sensor's 1.8 V input?`,
      hints: [
        `The table has rows for inputs and rows for outputs. Which row tells you what the *input* needs, as opposed to what the output delivers?`,
        `V_IH is at least 0.75 × VDD. Between V_IL and V_IH there's a region where the pin isn't guaranteed to read as either level.`,
        `Multiply 0.75 by 3.3 V, and 0.25 by 3.3 V. Then place 1.8 V on that scale. For (c), compute the ESP32's minimum output high, 0.8 × VDD, and ask what the sensor's input limit would have to be.`,
      ],
      solution: `(a) The input-high threshold is a fraction of the supply, so V_IH(min) = 0.75 × 3.3 V = **2.475 V**. We'll need the low threshold for the next part too: V_IL(max) = 0.25 × 3.3 V = 0.825 V.

(b) No. 1.8 V lies between 0.825 V and 2.475 V, and in that region the datasheet guarantees nothing. The pin may read as 1 on your bench and as 0 on a colder day or on another chip. That's the worst kind of fault, because it passes a first test.

(c) You can't say it's safe without checking the sensor's datasheet. The ESP32 drives at least 0.8 × 3.3 V = 2.64 V, which is well above a 1.8 V supply. Unless the sensor's inputs are specified to tolerate that, this direction needs level shifting too.

The fix is a level shifter (or a sensor variant with 3.3 V I/O).

The method transfers to any chip. Find V_IH and V_IL as fractions of the supply in the DC characteristics table, compute them for *your* supply, and compare them with the other device's guaranteed output levels. Do that in both directions.`,
      answer: { type: 'number', value: 2.475, tol: 0.03, unit: 'V' },
    },

    `## Applying it: the same five questions for the ESP32-C3

Go back to the table under "Why it is not a substitute for a competition board". Turn each row into a question you could answer about *any* chip in ten minutes with its documentation:

- Where is the program stored?
- What is the core?
- How is firmware installed?
- Who is allowed to turn on which security feature?
- What software layer sits under the application?

Then answer them for the ESP32-C3, using only the sources cited in this lesson, and note for each answer the file it came from.

Lessons 3 and 4 answer the same questions for the two eCTF parts, and lesson 5 puts the three side by side.`,

    {
      t: 'refs',
      items: [
        { title: 'ESP-IDF v6.1: Secure Boot V2', url: S.idfSb2 },
        { title: 'ESP-IDF v6.1: Flash encryption', url: S.idfFe },
        { title: 'ESP-IDF v6.1: Security vulnerabilities list (includes AR2023-005 / CVE-2023-35818)', url: S.idfVuln },
        { title: 'ESP-IDF v6.1: ESP32 GPIO notes (strapping pins, input-only pins, ADC2)', url: S.idfGpio },
        { title: 'ESP-IDF v6.1: ESP32 memory map (soc.h)', url: S.idfSoc },
        {
          title: 'ESP32 Series Datasheet (v5.3): core, DC characteristics (Table 5-3), ADC (Table 4-4)',
          url: S.esp32ds,
        },
        { title: 'Espressif advisory: fault injection and eFuse protections (CVE-2019-17391)', url: S.espAdv17391 },
        { title: 'Espressif advisory: fault injection and Secure Boot (CVE-2019-15894)', url: S.espAdv15894 },
        { title: 'ESP-IDF v6.1: JTAG debugging guide', url: S.idfJtag },
        { title: 'ESP-IDF Programming Guide (rendered; "stable" showed v6.1.1 when checked)', url: S.idfGuide },
      ],
    },
  ],
  quiz: [
    {
      kind: 'security',
      q: `A design enables Secure Boot V2 on an ESP32 but leaves flash encryption off. Which threat remains open by design?`,
      choices: [
        {
          t: 'Reading the firmware, and any secrets in it, from the external flash chip',
          ok: true,
          why: 'Secure boot checks signatures. It doesn’t hide the stored bytes, and on this chip the program sits in a flash device outside the SoC where it can be read.',
        },
        {
          t: 'Running an application image that has not been signed with the project’s key',
          why: 'Refusing unsigned code is exactly what the verified boot chain gives you, so this threat is closed.',
        },
        {
          t: 'Replacing the second-stage bootloader with one that carries no valid signature',
          why: 'Under Secure Boot V2 the ROM verifies the second-stage bootloader, so this is a case the feature covers.',
        },
        {
          t: 'Clearing the secure-boot eFuses again so that the chip accepts any image',
          why: 'eFuse bits are one-time programmable. Once set, they can’t be returned to the unprogrammed state.',
        },
      ],
    },
    {
      kind: 'arch',
      q: `You are handed an "ESP32" board and asked whether Secure Boot V2 can be enabled. What do you need to find out first?`,
      choices: [
        {
          t: 'Which family member it is, and its chip revision',
          ok: true,
          why: 'Whether V2 is available depends on both. For example, the original ESP32 needs revision v3.0 or later, and the C3 needs v0.3 or later.',
        },
        {
          t: 'How much flash the module carries: 4, 8 or 16 MB',
          why: 'Flash size affects what fits. It doesn’t affect whether the ROM contains the V2 verification scheme.',
        },
        {
          t: 'Whether the application is going to use Wi-Fi or Bluetooth',
          why: 'Radio use constrains the ADC2 pins on some chips. It has no bearing on the ROM’s boot verification.',
        },
        {
          t: 'Whether the board exposes a USB Serial/JTAG connector',
          why: 'That affects how you debug and flash. It doesn’t change which secure boot scheme the silicon supports.',
        },
      ],
    },
    {
      kind: 'concept',
      q: `Why does the original ESP32’s use of external SPI flash matter to a threat model more than the internal flash of a typical Cortex-M microcontroller?`,
      choices: [
        {
          t: 'The image can be read or rewritten at the flash chip’s pins, bypassing the CPU',
          ok: true,
          why: 'An external memory device is a separate attack surface with its own bus that an attacker can reach, so the storage needs its own protection.',
        },
        {
          t: 'External flash is slower than internal flash, which makes timing attacks on the firmware easier',
          why: 'Timing side channels come from code whose running time depends on a secret. How fast the storage is doesn’t create them.',
        },
        {
          t: 'External flash cannot hold signed images, so secure boot is unavailable on such chips',
          why: 'A signature block is ordinary data in the image. Where the image is stored doesn’t prevent signing it.',
        },
        {
          t: 'Internal flash can never be read by an attacker, whereas external flash always can',
          why: 'Internal flash is harder to reach, but it isn’t unreachable: debug ports and fault injection exist. The comparison is about how exposed each one is.',
        },
      ],
    },
    {
      kind: 'concept',
      q: `A blog post describes ESP32 flash encryption as "XTS-AES". For which chip is that description wrong, according to ESP-IDF’s documentation?`,
      choices: [
        {
          t: 'The original ESP32, which uses AES-256 with a per-block key tweak',
          ok: true,
          why: 'The original chip’s scheme derives a per-block key from the main key and the flash offset. XTS-AES arrived with the newer chips.',
        },
        {
          t: 'The ESP32-S3, which uses a 256-bit or 512-bit key held in eFuses',
          why: 'The S3 is one of the chips the documentation describes as using XTS-AES, with a 256-bit or 512-bit key, so the description fits it.',
        },
        {
          t: 'The ESP32-C3, which supports only the 256-bit key option',
          why: 'The documentation describes the C3 as XTS-AES with the 256-bit key option only, so the description fits it.',
        },
        {
          t: 'None of them, because the whole family shares a single scheme',
          why: 'The documentation describes two distinct schemes within the family. That is why you have to read about your specific chip.',
        },
      ],
    },
    {
      kind: 'security',
      q: `A datasheet for a module says it contains an ESP32-D0WD-V3. A colleague concludes: "V3 fixed the fault-injection attacks, so with Secure Boot V2 and flash encryption a stolen device keeps its keys." Which reply matches Espressif’s advisories?`,
      choices: [
        {
          t: 'V3’s ROM checks block the two 2019 attacks; AR2023-005 is a later attack on revisions v3.0/v3.1 themselves',
          ok: true,
          why: 'The V3 ROM addresses CVE-2019-17391 and CVE-2019-15894. CVE-2023-35818 then showed an EMFI bypass on v3.0 and v3.1 with no immediate mitigation, so physical access stays in your threat model.',
        },
        {
          t: 'Correct: revision 3 added ROM checks, and no fault-injection advisory applies to revision 3 parts',
          why: 'Espressif’s own vulnerability list records an advisory that names chip revisions v3.0 and v3.1 specifically.',
        },
        {
          t: 'Wrong, because V3 changed nothing: the 2019 eFuse read-out attack works unchanged on every revision',
          why: 'The advisory for that attack states that the D0WD-V3 has checks in ROM which prevent it. Check what the advisories say about each attack separately.',
        },
        {
          t: 'Correct, provided the device also runs the latest ESP-IDF release, which patches the remaining issue',
          why: 'The 2023 advisory states there is no immediate mitigation. A fault injected while the boot ROM is executing can’t be repaired by application software.',
        },
      ],
    },
    {
      kind: 'circuit',
      q: `A 5 V sensor output is wired straight to an ESP32 GPIO because "a forum says the pins are 5 V tolerant". What does the ESP32 datasheet (v5.3) actually give you to decide with?`,
      choices: [
        {
          t: 'An input maximum of VDD + 0.3 V, which is 3.6 V here, and no 5 V-tolerance statement',
          ok: true,
          why: 'With VDD at 3.3 V, the stated limit works out to 3.6 V. A 5 V signal exceeds it, so it needs a divider or a level shifter, whatever a forum reports.',
        },
        {
          t: 'A statement that all digital inputs tolerate 5 V as long as the pin is configured as an input',
          why: 'No such statement appears in the datasheet’s electrical characteristics. The only input limit it gives is tied to VDD.',
        },
        {
          t: 'A 12 mA recommended input current, which a series resistor can be sized to respect',
          why: 'That figure is widely quoted, but it doesn’t appear in the datasheet. And a current figure wouldn’t replace a voltage limit anyway.',
        },
        {
          t: 'An absolute maximum of 3.6 V on the supply pins only, which places no limit on signal pins',
          why: 'The supply limit is one row of the datasheet. The DC characteristics separately bound the input voltage relative to VDD.',
        },
      ],
    },
  ],
};

const max78000: Lesson = {
  id: 'ectf-plat-max78000',
  title: 'Analog Devices MAX78000FTHR (eCTF 2024 and 2025)',
  minutes: 57,
  summary:
    'A Cortex-M4F with a RISC-V coprocessor, flash at 0x10000000 and an on-board DAPLink, with two years of quite different build tooling around it.',
  skills: ['ectf-plat-max78000-map'],
  blocks: [
    `## What you need to know about this platform, and why

The MAX78000FTHR is the board of the eCTF 2024 and 2025 reference designs. To work on it you need three things: the chip's memory map, the layout the competition imposes on top of that map, and the route an image takes from your disk into flash. In this lesson we'll build all three from the SDK headers and the reference repositories.

Why does it take all three? Because without them, a build can succeed and still not run.

Here is an example with the eCTF 2024 kit. You build a "hello" example straight from Analog Devices' SDK, convert it to a \`.bin\` and send it to the board with the competition's update tool. It doesn't run. The same C source built inside the reference design's project does run. The section on the eCTF layout gives the reason.`,

    `## The chip

Analog Devices describes the MAX78000 as an "Artificial Intelligence Microcontroller with Ultra-Low-Power Convolutional Neural Network Accelerator". The supported boards include the MAX78000FTHR feather board${src('MSDK user guide', S.msdkGuide)}.

Here is what's inside, taken from the SDK's files:

- **Cores.** There are two. The main one is an Arm Cortex-M4 with FPU and MPU (the device header sets \`__FPU_PRESENT 1\` and \`__MPU_PRESENT 1\`). The other is a RISC-V core. The header has a separate RV32 interrupt map for it. The RISC-V core doesn't start by itself: the Arm core has to set it up and start it, and it is debugged over a separate JTAG port${src('max78000.h', S.maxHdr, 'MSDK user guide', S.msdkGuide)}. The Cortex-M4 implements the ARMv7-M architecture (Thumb-2 instructions), which is why the reference builds use \`arm-none-eabi-gcc\`.
- **Clocks.** The internal oscillators, at their nominal frequencies, are IPO 100 MHz, ISO 60 MHz, IBRO 7.3728 MHz, ERTCO 32.768 kHz and INRO about 30 kHz${src('system_max78000.h', S.maxSys)}. Be careful what you conclude from that. The header lists oscillators. The maximum CPU frequency as a specification is not verified here, so check the MAX78000 datasheet's electrical characteristics.
- **Memory.** Flash is at **\`0x10000000\`**, with size \`0x80000\` (512 KB) and page size \`0x2000\` (8 KB). SRAM is at **\`0x20000000\`**, with size \`0x20000\` (128 KB). ROM is at \`0x00000000\`${src('max78000.h', S.maxHdr, 'max78000.ld', S.maxLd)}.
- **Peripherals** (instance counts from the header): UART ×4 (UART3 is the low-power UART), I2C ×3, SPI ×2 on the Arm core, timers ×6 (two low-power), GPIO ports ×4, watchdog ×2, ADC, DMA, RTC, wake-up timer, 1-Wire master, I2S, a parallel camera interface, a low-power comparator, and 8 semaphores for communication between the two cores${src('max78000.h', S.maxHdr)}.
- **Security-relevant peripherals:** an AES engine with separate AES key registers, a true random number generator (TRNG) and a CRC unit${src('max78000.h', S.maxHdr)}.`,

    {
      t: 'widget',
      name: 'mcu-block-diagram',
      props: { platform: 'max78000' },
      caption:
        'Find the two cores, the flash, the SRAM and the security peripherals. Then ask yourself: which blocks does the Cortex-M4 own at reset?',
    },

    {
      t: 'callout',
      kind: 'note',
      title: 'Still not verified: look these up before you rely on them',
      md: `You should know where this lesson's MAX78000 facts come from. They come from Analog Devices' SDK on GitHub and from MITRE's rules pages. Analog Devices' own site returned an empty reply to every request when the fact sheet was checked, so **no MAX78000 datasheet or user guide was read**. Because of that, this lesson does not state the following:

| Item | Where to confirm |
|---|---|
| Maximum CPU frequency as a specification (only the 100 MHz and 60 MHz oscillator constants are verified) | MAX78000 datasheet, electrical characteristics |
| Which RV32 variant the RISC-V core is | MAX78000 datasheet, features; user guide, RISC-V chapter |
| Secure-boot and ROM bootloader variants (only the *existence* of a serial boot ROM interface is verified, through MITRE's procedure) | MAX78000 datasheet ordering information; user guide, bootloader chapter |
| ADC resolution (the driver header shows inputs AIN0 to AIN3 plus internal selections, and does not show the resolution) | MAX78000 datasheet, ADC electrical characteristics |
| TRNG and CNN accelerator details | MAX78000 datasheet and user guide |
| The feather board's microphone part number | MAX78000FTHR board data sheet and schematic |

Two things have been verified since the first version of this lesson: the AES driver's key sizes (128, 192 and 256 bits)${src('aes.h', S.maxAes)}, and the board parts the BSP builds drivers for (see below). Product page (not read): ${N.max78000}.`,
    },

    `## The board: MAX78000FTHR

That was the chip. The board around it is described by a **board support package** (BSP), the SDK layer that says which pins carry what on one particular board. The BSP that the 2024 and 2025 reference designs select is \`FTHR_RevA\`${src('2024 README', S.y2024readme, '2025 README', S.y2025readme)}. Reading that BSP tells you${src('board.h', S.maxBoardH, 'board.c', S.maxBoardC)}:

- The console is on UART0 at 115200 baud.
- There is an RGB LED made of three LEDs on P2.0 (red), P2.1 (green) and P2.2 (blue), and they are **active low**.
- There are two push-buttons, on P0.2 and P1.7.
- The BSP builds drivers for an **OV7692** camera, a **MAX20303** power-management IC (it switches camera, microphone and SD-card power), a **MAX9867** audio codec and a serial SRAM${src('board.mk', S.maxBoardMk, 'board.c', S.maxBoardC)}.

MITRE's 2025 board page lists the same headline features: Cortex-M4 core, RISC-V core, 512 KB flash, 128 KB SRAM, 16 KB cache, neural-network accelerator, camera, audio interface and a DAPLink debugger${src('2025 board page', S.r25board)}.

In 2024 each team had **three** of these boards: one Application Processor and two Components. They plugged into MITRE's eCTF breakout board, which joins them on a shared I2C bus and adds a Bootloader Button${src('2024 architecture', S.r24arch, 'breakout board', S.r24breakout)}.

The board also carries its own debug adapter: "an integrated MAX32625PICO ('PICO') debug adapter". It appears to your PC as a **DAPLINK** mass-storage drive. Two of its behaviours are worth knowing now, because both come up when things go wrong. If you hold SW5 while plugging the board in, the adapter enters MAINTENANCE mode, which is for updating the adapter's own firmware. And if you drop a file named \`erase.act\` on the DAPLINK drive, it mass-erases the target${src('MAX78000 Feather README', S.maxFthr)}.`,

    {
      t: 'callout',
      kind: 'hw',
      title: 'Two processors share that USB cable',
      md: `The USB connector is wired to the debug adapter, which is a separate MAX32625 microcontroller. It is not wired directly to the MAX78000.

So when "the board" misbehaves, first decide which of the two you're talking to. The DAPLINK drive and the debug connection belong to the adapter. Your firmware's console output is the MAX78000's UART0, relayed through the adapter. And the MAINTENANCE drive is the *adapter's* bootloader. It has nothing to do with the target's.`,
    },

    {
      t: 'figure',
      caption:
        'The MAX78000FTHR seen from your PC: everything on the USB cable goes through the MAX32625PICO adapter, which reaches the MAX78000 over SWD and relays its UART0 console. Block sizes are illustrative.',
      svg: `<svg viewBox="0 0 700 264" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14" fill="currentColor">
  <defs>
    <marker id="ectfp3-usb-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="currentColor"/>
    </marker>
  </defs>
  <rect x="12" y="84" width="100" height="56" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="62" y="117" text-anchor="middle">Your PC</text>
  <line x1="112" y1="112" x2="158" y2="112" stroke="currentColor" stroke-width="1.5" marker-start="url(#ectfp3-usb-arrow)" marker-end="url(#ectfp3-usb-arrow)"/>
  <text x="135" y="104" text-anchor="middle">USB</text>
  <rect x="160" y="30" width="212" height="164" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="266" y="54" text-anchor="middle" font-weight="bold">MAX32625PICO</text>
  <text x="266" y="72" text-anchor="middle" fill="var(--muted)">debug adapter</text>
  <text x="176" y="106">DAPLINK drive</text>
  <text x="176" y="134">SWD debug</text>
  <text x="176" y="162">serial bridge</text>
  <line x1="372" y1="130" x2="438" y2="130" stroke="currentColor" stroke-width="1.5" marker-end="url(#ectfp3-usb-arrow)"/>
  <text x="405" y="122" text-anchor="middle">SWD</text>
  <line x1="372" y1="158" x2="438" y2="158" stroke="currentColor" stroke-width="1.5" marker-start="url(#ectfp3-usb-arrow)" marker-end="url(#ectfp3-usb-arrow)"/>
  <text x="405" y="150" text-anchor="middle">UART0</text>
  <rect x="440" y="12" width="248" height="236" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="564" y="36" text-anchor="middle" font-weight="bold">MAX78000</text>
  <rect x="452" y="48" width="224" height="82" rx="4" fill="var(--sunk)" stroke="var(--line)"/>
  <text x="462" y="70">Cortex-M4 (Arm core)</text>
  <text x="462" y="94">flash 0x10000000:</text>
  <text x="472" y="116" fill="var(--muted)">MITRE bootloader</text>
  <text x="462" y="152">0x1000E000: team image</text>
  <text x="462" y="176">UART0: your console</text>
  <rect x="452" y="192" width="224" height="46" rx="4" fill="var(--mask-soft)" stroke="var(--line)"/>
  <text x="462" y="212">RISC-V core:</text>
  <text x="462" y="231">its own JTAG port</text>
  <text x="266" y="222" text-anchor="middle">erase.act on this drive</text>
  <text x="266" y="242" text-anchor="middle">mass-erases the target</text>
</svg>`,
    },

    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: the two files and one button that erase or rewrite',
      md: `Three things on this board change flash. Know which device each one changes before you use it.

- **\`erase.act\` on the DAPLINK drive** mass-erases the MAX78000. That takes the MITRE bootloader at \`0x10000000\` with it, so afterwards update mode won't answer until you reinstall the bootloader by dragging it onto the drive again.
- **Holding SW5 while plugging in** puts the *adapter* into MAINTENANCE mode, which exists to update the adapter's own firmware. If you didn't mean to update the adapter, unplug the board and copy nothing onto that drive.
- **Dragging any image onto DAPLINK** writes the target through the adapter, not through the competition bootloader. Use it for the bootloader install the README describes, and send team images through update mode.

Attack-phase boards arrive with a keyed secure bootloader preinstalled. The sources this lesson uses don't describe any way for a team to put it back, so treat an erase of an attack board as permanent unless that year's rules say otherwise.`,
    },

    `## Memory map, and the layout eCTF puts on top of it

Now we can answer the question from the start of the lesson. The chip gives you 512 KB of flash from \`0x10000000\`. The stock MSDK linker script lets an application use that flash from the very start${src('max78000.ld', S.maxLd)}.

The eCTF 2024 and 2025 reference designs don't. Their \`firmware.ld\` divides flash like this${src('2024 firmware.ld', S.y2024ld, '2025 firmware.ld', S.y2025ld)}:`,

    {
      t: 'ascii',
      text: `eCTF 2024 / 2025 reference layout on the MAX78000 (from firmware.ld)

0x1007FFFF ┌──────────────────────────┐
           │ ROM_BL_PAGE   len 0x2000 │  0x1007E000
0x1007E000 ├──────────────────────────┤
           │ RESERVED     len 0x38000 │  0x10046000
0x10046000 ├──────────────────────────┤
           │ FLASH (team) len 0x38000 │  0x1000E000   <- your firmware is linked here
0x1000E000 ├──────────────────────────┤
           │ BOOTLOADER    len 0xE000 │  0x10000000   <- MITRE eCTF bootloader
0x10000000 └──────────────────────────┘

0x2001FFFF ┌──────────────────────────┐
           │ SRAM         len 0x20000 │  0x20000000
0x20000000 └──────────────────────────┘`,
      caption:
        'The region names and lengths are the ones in the reference linker scripts. You can check that they account for all of flash: 0xE000 + 0x38000 + 0x38000 + 0x2000 = 0x80000, the whole 512 KB.',
    },

    {
      t: 'widget',
      name: 'memory-map',
      props: { platform: 'max78000' },
      caption:
        'Explore the chip-level map, then overlay the eCTF layout above in your head. Which chip-level region does each linker region sit inside?',
    },

    `This layout is why an SDK example built outside the reference project doesn't run under the eCTF bootloader.

An example built with the stock linker script is linked to run from \`0x10000000\`. But the eCTF bootloader occupies that address, and it expects a team image linked at \`0x1000E000\`. The C is the same in both builds. What differs is the addresses baked into the vector table and into every absolute reference, and with the wrong addresses the image doesn't run.`,

    {
      t: 'predict',
      q: `The 2025 flashing tool defines \`PAGE_SIZE = 8192\` and \`APP_PAGES = 28\`. Before calculating anything: do you expect 28 × 8192 to equal the length of one of the linker regions above? Which one, and what would it mean if it did not?`,
      reveal: `Let's do the multiplication. 28 × 8192 = 229 376 = \`0x38000\`, which is exactly the length of the team FLASH region${src('flash.py', S.y2025flash, '2025 firmware.ld', S.y2025ld)}. And 8192 = \`0x2000\` is the chip's flash page size from the device header.

So three independent files agree: the vendor header, the linker script and the host flasher. That agreement is how you gain confidence in a layout you can't yet test on hardware.

If they had *disagreed*, that would be a finding. Either the tool could write beyond the region the linker uses, or part of the region could never be updated. Cross-checking constants between the host tool and the firmware's linker script is a cheap habit, and it finds real bugs.`,
    },

    {
      t: 'check',
      questions: [
        {
          q: `Your firmware wants to check that a pointer lies inside the team FLASH region of the 2024/2025 layout. What is the last byte address that belongs to that region?`,
          kind: 'arch',
          choices: [
            {
              t: `0x10045FFF`,
              ok: true,
              why: `The region starts at 0x1000E000 and is 0x38000 long, so it ends at 0x1000E000 + 0x38000 − 1 = 0x10045FFF. The next byte, 0x10046000, is where RESERVED begins.`,
            },
            {
              t: `0x10037FFF`,
              why: `That is 0x38000 − 1 added to the flash base, as if the team region started at 0x10000000. The region starts after the bootloader's 0xE000 bytes.`,
            },
            {
              t: `0x1007DFFF`,
              why: `That is the byte below ROM_BL_PAGE, at the end of RESERVED. Everything between 0x10046000 and there belongs to another region.`,
            },
            {
              t: `0x10046FFF`,
              why: `This runs 0x1000 bytes past the region's end into RESERVED. Add the length to the start and subtract one, and the result has no stray 0x1000.`,
            },
          ],
        },
      ],
    },

    `## Boot process, as far as the sources go

With the layout in hand, we can follow what runs after reset. Some of this is verified and some isn't, and the steps below say which.

1. Reset. The chip has ROM at \`0x00000000\`${src('max78000.h', S.maxHdr)}. One thing about that ROM is verified: a **serial boot ROM interface** exists. MITRE's procedure for unlocking attack boards enters it by holding the UART0 RX and SWDCLK pads low at power-up, and then talks to it at 115200 baud${src('2025 secure-bootloader removal', S.r25sbl)}. What else the ROM does, and whether a part variant's ROM performs a secure-boot check, is **not verified here** (see the datasheet ordering information and the bootloader chapter of the user guide). The reference linker script reserves a \`ROM_BL_PAGE\` at the top of flash. That tells you the ROM cares about that page. It doesn't tell you what the ROM does with it.
2. In the 2024 and 2025 systems, the **MITRE eCTF bootloader** sits at the start of flash (\`0x10000000\`, \`0xE000\` bytes = 7 pages) and starts the team image at \`0x1000E000\`. It has two modes. You enter **update mode** by resetting the board while holding **SW1** (in 2024, the breakout board's Bootloader Button does this too). The LED blinks blue and the bootloader accepts a new image over serial. If you don't hold the button, it starts the installed image${src('2025 bootloader', S.r25boot, '2024 bootloader', S.r24boot)}.
3. Your image's startup code runs, then \`main\`.

There are two builds of that bootloader, and which one a board has depends on the phase. Design-phase boards ship **without** any bootloader, and you install the unprotected \`insecure.bin\` yourself. Attack-phase boards arrive with a keyed **secure bootloader** preinstalled, "which disables debug functionality"${src('2025 secure-bootloader removal', S.r25sbl)}.

What the secure build checks, and how images for it are protected, is not published. Only its externally visible behaviour is verified.`,

    {
      t: 'widget',
      name: 'boot-sequence',
      props: { platform: 'max78000' },
      caption:
        'Step through the boot sequence. Mark each stage as "verified from a source" or "check the user guide". The widget shows which is which.',
    },

    {
      t: 'check',
      questions: [
        {
          q: `On a design-phase 2025 board with the insecure bootloader installed, the flash tool gets no answer over the serial port. Which step is safe to try first?`,
          kind: 'concept',
          choices: [
            {
              t: `Reset while holding SW1 and look for a blinking blue LED`,
              ok: true,
              why: `The bootloader only accepts images in update mode, and without the button it starts the installed image instead. This step changes nothing in flash, and the LED tells you whether it worked.`,
            },
            {
              t: `Drop erase.act on the DAPLINK drive, then try the tool again`,
              why: `A mass erase removes the bootloader the tool is trying to reach, so the tool still gets no answer and you now have a reinstall to do. Start with steps that change nothing.`,
            },
            {
              t: `Plug in with SW5 held so the board enters MAINTENANCE mode`,
              why: `That mode updates the debug adapter's own firmware. It has no part in the serial path to the MITRE bootloader.`,
            },
            {
              t: `Rebuild the image against the newest MSDK release and resend it`,
              why: `The tool didn't get an answer at all, so the image hasn't been looked at yet. And the reference build pins MSDK v2024_02 for a reason.`,
            },
          ],
        },
      ],
    },

    `## The 2024 system and its tooling

The same board carried two quite different systems in its two years. We'll take 2024 first.

**System.** The 2024 system has one **Application Processor** (AP) and several **Components**. The AP is the I2C controller (\`MXC_I2C1\`, 100 kHz, messages up to 256 bytes), and the Components are I2C peripherals. The example AP is provisioned for two components, with IDs \`0x11111124\` and \`0x11111125\`.

The host tools expose four functions: **list** the components, **boot**, **replace** a component using a token, and read **attestation** data using a PIN. In the insecure example the PIN is \`123456\` and the token is \`0123456789abcdef\`${src('2024 README', S.y2024readme, 'simple_i2c_controller.h', S.y2024i2c, 'application_processor.c', S.y2024ap)}.

**Security requirements (five, summarised).**

- SR1: the AP boots only if all expected Components are present and valid.
- SR2: Components boot only when commanded by a valid AP that has confirmed integrity.
- SR3: the Attestation PIN and Replacement Token stay confidential.
- SR4: Component Attestation Data stays confidential.
- SR5: integrity and authenticity of post-boot messages${src('2024 security requirements', S.r24sec)}.

The detailed specification also sets time limits: wake within 1 s, attest/list/boot within 3 s, and replace within 5 s${src('2024 detailed specifications', S.r24detail)}.

**Tooling.** The 2024 build runs in a **Nix** shell. Its \`shell.nix\` provides gnumake, Python 3.9, \`gcc-arm-embedded\`, Poetry, minicom and a packaged Analog Devices fork of OpenOCD. **Poetry** then handles the \`ectf_tools\` Python package. The MSDK is pinned to tag \`v2023_06\`.

The build entry points are \`ectf_build_depl\`, \`ectf_build_ap\` and \`ectf_build_comp\`. Build parameters are injected into a generated header, \`ectf_params.h\`${src('shell.nix', S.y2024nix, 'pyproject.toml', S.y2024py)}.

**Flashing.** This takes two stages. First you install the provided bootloader by dragging it onto the DAPLINK drive (\`insecure.bin\` for the design phase). A flashing blue LED indicates success. After that, you put the board in update mode (hold SW1 or the Bootloader Button during reset) and send images through the bootloader: \`ectf_update --infile <img> --port <serial>\`${src('2024 README', S.y2024readme, '2024 bootloader', S.r24boot)}.`,

    `## The 2025 system and its tooling

**System.** The 2025 design is a **Satellite TV System**. Follow a frame through it. The team's encoder (host Python) encodes frames, and the satellite broadcasts them. A TV on the host forwards the encoded frames over serial to a **Decoder**, which is the firmware on the MAX78000, and gets decoded frames back.

The reference decoder fixes some constants. There are up to 8 channels. Channel 0 is an emergency channel that the reference design always decodes and refuses subscriptions for. Frames are 64 bytes and timestamps are 64-bit. A subscription carries a device ID, start and end timestamps and a channel. The decoder has three commands: list channels, update subscription and decode frame${src('2025 README', S.y2025readme, 'decoder.c', S.y2025dec)}.

The functional requirements add two things: subscriptions must persist across power loss, and the decoder must keep up with 1,000 64-byte frames per second${src('2025 functional requirements', S.r25func, '2025 detailed specifications', S.r25detail)}.

**Security requirements (three, summarised).**

- SR1: a frame must not be decodable without a Decoder holding a valid, currently active subscription for its channel.
- SR2: a Decoder decodes only genuine frames from the Satellite System it was provisioned for.
- SR3: a Decoder decodes only frames with strictly increasing timestamps${src('2025 security requirements', S.r25sec)}.

Notice that SR3 is about *freshness*, which is a different property from SR2's authenticity. A recorded genuine frame passes SR2 and must still be refused.

**Tooling.** The 2025 build uses **Docker**. The decoder's Dockerfile starts from \`ubuntu:24.04\`, installs \`gcc-arm-none-eabi\`, \`gdb-multiarch\` and make, and downloads MSDK tag \`v2024_02\`. The host Python is a plain \`venv\` with \`pip install\`, and needs Python 3.11 or later${src('Dockerfile', S.y2025docker, 'tools pyproject', S.y2025py)}.`,

    {
      t: 'code',
      lang: 'bash',
      status: 'reviewed',
      caption:
        'The eCTF 2025 reference build and flash, as the 2025 repository gives it. These commands were not run here.',
      code: `# host tools and design package
python -m venv .venv && . .venv/bin/activate
pip install ./tools/
pip install -e ./design/

# 1. secrets for channels 1, 3 and 4
python -m ectf25_design.gen_secrets secrets/secrets.json 1 3 4

# 2. build the decoder image inside the container
cd decoder
docker build -t decoder .
docker run --rm -v ./build_out:/out -v ./:/decoder \\
    -v ./../secrets:/secrets -e DECODER_ID=0xdeadbeef decoder

# 3. flash through the eCTF bootloader (update mode: hold SW1 during reset; LED blinks blue)
python -m ectf25.utils.flash ./build_out/max78000.bin /dev/ttyACM0`,
      explain: [
        {
          lines: '7',
          md: 'The secrets are generated by the *team’s* Python code and written to a JSON file. Whatever that file contains is what the firmware build and the encoder share, so how you design it is a security decision.',
        },
        {
          lines: '11-13',
          md: 'The container gets three mounts: the source, the secrets and an output directory. `DECODER_ID` is the per-device identity, injected at build time. The build emits `max78000.elf` and `max78000.bin`.',
        },
        {
          lines: '15-16',
          md: 'The flasher talks to the MITRE bootloader over the serial port at 115200 baud and writes the team region page by page. It only gets an answer if the board is in update mode. The port name here is an example, and yours will differ.',
        },
      ],
    },

    `These commands come from the 2025 repository and rules${src('2025 README', S.y2025readme, 'flash.py', S.y2025flash, '2025 bootloader', S.r25boot)}.

**What changed from 2024 to 2025.** Put the two years side by side, using only the two repositories:

- Nix + Poetry became Docker + pip/venv.
- MSDK \`v2023_06\` became \`v2024_02\`.
- The \`ectf_*\` console scripts became \`python -m ectf25.*\` modules.
- A multi-board I2C system became a single board on UART.
- A secrets JSON generated by team Python replaced the \`deployment/\` Makefile.

The linker layout did not change.`,

    {
      t: 'callout',
      kind: 'mistake',
      title: 'Using whatever MSDK you already have installed',
      md: `The reference builds pin the SDK: \`v2023_06\` in 2024 and \`v2024_02\` in 2025. If you build the same source against a different MSDK release, the driver behaviour, the startup code or the default clock setup can change.

So if your image behaves differently from a teammate's, compare the toolchain and SDK versions before you compare the C. The whole purpose of the Nix shell and the Dockerfile is to make that comparison unnecessary, so build inside them.`,
    },

    {
      t: 'callout',
      kind: 'decision',
      title: 'Flash through the bootloader, debug through the probe',
      md: `There are two ways to put bytes into the MAX78000's flash. One is the MITRE bootloader over serial. The other is the on-board debug adapter (drag-and-drop on DAPLINK, or OpenOCD with a debugger).

The reference flow uses the bootloader for team images, because that's the path the competition infrastructure uses.

The debug adapter remains the tool for *understanding* your firmware, and the MSDK toolchain includes an OpenOCD build and GDB for this${src('MSDK README', S.msdkReadme)}. But if you write the whole flash through it, or mass-erase with \`erase.act\`, you clear the flash that holds the bootloader at \`0x10000000\`, so expect to reinstall it.

Whether you may attach a debugger at all in a given phase is a rules question. Check that year's rules.`,
    },

    {
      t: 'check',
      questions: [
        {
          q: `You load a full-flash image with OpenOCD to test a startup change, and it works. Later \`flash.py\` can't reach the board in update mode. What explains this, and what restores the normal flow?`,
          kind: 'arch',
          choices: [
            {
              t: `The write replaced the bootloader at 0x10000000; reinstall it`,
              ok: true,
              why: `An image written through the debug adapter from the flash base overwrites whatever was there, here the MITRE bootloader. Reinstalling the bootloader as the README describes puts the update path back.`,
            },
            {
              t: `OpenOCD left the debug port locked; wait for it to time out`,
              why: `Nothing in the sources says an OpenOCD session locks anything on this board. Look at which addresses the full-flash write covered.`,
            },
            {
              t: `The adapter switched into MAINTENANCE mode; hold SW5 to leave`,
              why: `That mode is entered only by holding SW5 while plugging in, and it concerns the adapter's firmware, not the target's flash.`,
            },
            {
              t: `The team region filled up; shrink the image below 28 pages`,
              why: `Image size decides whether a transfer fits. It doesn't explain why the bootloader stopped answering at all.`,
            },
          ],
        },
      ],
    },

    `## Debugging workflow

1. Build inside the pinned environment, so that the ELF matches what you flash.
2. Start Analog Devices' fork of OpenOCD against the board's DAPLink adapter. (The fork is installed with the MSDK, and in 2024 \`shell.nix\` packages it.) The 2025 rules give the command: \`openocd -s scripts/ -f interface/cmsis-dap.cfg -f target/max78000.cfg -c "bindto 0.0.0.0; init"\`, which opens a GDB server on port 3333${src('2025 OpenOCD page', S.r25openocd)}. Upstream OpenOCD is not the documented tool for this part.
3. Connect GDB (\`arm-none-eabi-gdb\`, or \`gdb-multiarch\` as the 2025 Dockerfile installs it), giving it the ELF for symbols: \`target remote :3333\`.
4. Keep a serial terminal open on the console UART (115200) alongside.
5. Know when this stops working. Attack-phase boards carry the secure bootloader, which disables debug. So everything you learn with a debugger, you learn on design-phase boards.

The RISC-V core is a separate debug target on a separate JTAG port${src('MSDK user guide', S.msdkGuide)}. If your design never starts it, it isn't part of your debug session. It *is* still part of your attack-surface inventory.`,

    `## Security capabilities and hardware limits

Start with what the sources establish. The chip has an MPU on the Cortex-M4, an AES engine with dedicated key registers, a TRNG and a CRC unit${src('max78000.h', S.maxHdr)}. The AES driver accepts 128-, 192- and 256-bit keys${src('aes.h', S.maxAes)}. And debug access *can* be disabled, because MITRE's secure bootloader does it on attack boards${src('2025 secure-bootloader removal', S.r25sbl)}.

Now what they do not establish. You must read about each of these before you design around it:

- whether keys in the AES key registers survive reset, or can be read back;
- the TRNG's health tests and throughput;
- whether flash has read or write protection;
- by what mechanism debug is locked.

For each one, go to the MAX78000 user guide chapter for that peripheral. And remember that having a hardware AES engine says nothing about side-channel resistance.

There are also limits you can already reason about from the verified facts:

- **All flash is internal and uniformly addressed.** The header shows no separate secure storage beyond the AES key registers. Anything you store in the team flash region is protected only by whatever access control the chip and the bootloader provide.
- **8 KB flash pages.** Flash is erased a page at a time, so a single updatable secret costs you a whole 8 KB page. With 28 pages in the team region, you can't scatter many of them.
- **Two cores, eight shared semaphores.** A second processor that the first can start is extra capability, and it is extra attack surface too.
- **A debug adapter on the board.** Whoever physically holds the board also holds a ready-made debug connection, unless something disables it.`,

    {
      t: 'worked',
      title: 'Placing a persistent record in the team region without touching the bootloader',
      problem: `Your 2025 decoder must keep subscriptions across power loss, and you decide to keep them in the **last page** of the team FLASH region. Use the reference layout (team region from \`0x1000E000\`, length \`0x38000\`, pages of \`0x2000\` bytes, RESERVED from \`0x10046000\`). Find the page's address range, the largest code image that leaves it free, and what an image update does to it.`,
      steps: [
        {
          ask: `How many pages does the team region hold, and what is the index of the last one?`,
          md: `0x38000 / 0x2000 = 229 376 / 8 192 = **28 pages**, numbered 0 to 27. The last one is page 27.`,
        },
        {
          ask: `Where does page 27 start and end?`,
          md: `Start: 0x1000E000 + 27 × 0x2000 = **0x10044000**. End: 0x10044000 + 0x2000 − 1 = **0x10045FFF**. That is the last byte of the team region, so an erase of this page stays clear of RESERVED at 0x10046000 and far from the bootloader below 0x1000E000.`,
        },
        {
          ask: `How large may the code image be if it must not reach that page?`,
          md: `Code runs from 0x1000E000 up to, but not including, 0x10044000: 0x10044000 − 0x1000E000 = 0x36000 = **221 184 bytes**, which is 27 pages. Put the limit in the linker script as a separate region, so that the link fails if code grows into the record page instead of overwriting it silently.`,
        },
        {
          ask: `What happens to the record when you send a new image through the bootloader?`,
          md: `The 2025 flasher writes the team region with \`APP_PAGES = 28\`, which is the whole region, page 27 included. Read \`flash.py\` to see exactly what it erases, and until you have, plan as if every update wipes the record. Test that the firmware starts correctly from an erased record page.`,
        },
      ],
      takeaway: `The record lives at 0x10044000 to 0x10045FFF, code is capped at 221 184 bytes, and an update probably clears the record. The method carries over to any layout: compute the page from the region table, make the linker enforce the boundary, check that an erase can't reach a region you don't own, and find out what the update path does to your data. Remember also that placing a secret in a particular page gives it no protection; that question is about read access, not location.`,
    },

    `## GPIO and peripheral configuration

Time for some code. On the MAX78000 you describe a pin with one structure and configure it with one call. The LED and button entries below are the ones in the \`FTHR_RevA\` board support package${src('board.c', S.maxBoardC, 'gpio.h', S.maxGpio)}.`,

    {
      t: 'code',
      lang: 'c',
      status: 'reviewed',
      caption:
        'MAX78000FTHR: the red LED (P2.0) and the push-button on P0.2, using the MSDK GPIO driver. The names and fields were checked against gpio.h, uart.h and board.c on the MSDK main branch. The eCTF years pin older tags (v2023_06, v2024_02), so check the same headers at your tag. This code was not compiled or run here.',
      code: String.raw`#include "mxc_device.h"
#include "gpio.h"
#include "uart.h"

static const mxc_gpio_cfg_t led_red = {
    MXC_GPIO2, MXC_GPIO_PIN_0, MXC_GPIO_FUNC_OUT,
    MXC_GPIO_PAD_NONE, MXC_GPIO_VSSEL_VDDIOH, MXC_GPIO_DRVSTR_0 };

static const mxc_gpio_cfg_t button = {
    MXC_GPIO0, MXC_GPIO_PIN_2, MXC_GPIO_FUNC_IN,
    MXC_GPIO_PAD_PULL_UP, MXC_GPIO_VSSEL_VDDIOH, MXC_GPIO_DRVSTR_0 };

void board_pins_init(void)
{
    MXC_GPIO_Config(&led_red);
    MXC_GPIO_Config(&button);

    MXC_GPIO_OutClr(led_red.port, led_red.mask);          /* LED on  */
    if (MXC_GPIO_InGet(button.port, button.mask) == 0) {  /* pressed */
        MXC_GPIO_OutSet(led_red.port, led_red.mask);      /* LED off */
    }

    MXC_UART_Init(MXC_UART0, 115200, MXC_UART_IBRO_CLK);  /* console */
}`,
      explain: [
        {
          lines: '5-7',
          md: 'These are the six fields of `mxc_gpio_cfg_t`: port, pin mask, function, pad (pull) setting, I/O supply selection and drive strength. `MXC_GPIO_FUNC_OUT` makes P2.0 a plain output. The `ALT1` to `ALT4` values of the same field hand the pad to a peripheral instead, so that one field is this chip’s pin multiplexer.',
        },
        {
          lines: '9-11',
          md: 'The button input uses the pad’s pull-up, so an open button reads 1 and a pressed one reads 0. `VSSEL` chooses which of the chip’s two I/O supply rails the pad uses. That is an electrical decision you make per pin, and it has no equivalent on the ESP32 or the MSPM0.',
        },
        {
          lines: '18-20',
          md: 'The board’s LEDs are **active low**. Clearing the output bit drives the pin low and lights the LED, and `OutSet` turns it off. Getting this backwards is the commonest first-hour confusion on this board.',
        },
        {
          lines: '23',
          md: 'The console is UART0 at 115200 baud, clocked here from the 7.3728 MHz IBRO, as the BSP does it. It reaches your PC through the DAPLink adapter’s serial bridge. There is no USB port on the MAX78000 itself in this path.',
        },
      ],
    },

    `**Communication interfaces as the eCTF designs used them.** In 2024 the link was \`MXC_I2C1\` at 100 kHz between the Application Processor (controller) and the Components (peripherals), with messages up to 256 bytes. That is a shared bus, and anyone holding the hardware can watch it and drive it. In 2025 the link was UART0 at 115200 baud to the host.

The chip also has two more UARTs, a low-power UART, two SPI ports, I2S and a 1-Wire master that neither design uses. Unused peripherals still belong on your attack-surface list if their pins are reachable.

**Interrupt priorities.** The device header sets \`__NVIC_PRIO_BITS\` to 3. Three bits give 2³ = 8 values, so the Cortex-M4 here has 8 priority levels${src('max78000.h', S.maxHdr)}. Keep that number in mind for lesson 5.`,

    {
      t: 'callout',
      kind: 'safe',
      title: 'Without breaking anything: wiring the MAX78000 to something else',
      md: `This lesson's MAX78000 facts come from the SDK and the rules, and no MAX78000 datasheet was read for it. So the pin voltage limits and drive currents are not stated here, and you should not guess them from the ESP32 or any other chip.

- Before you connect another board, look up the pin's input limits in the MAX78000 datasheet, and check which I/O supply rail your \`VSSEL\` setting selects for that pad. The same pin can sit on a different rail depending on one configuration field.
- Measure the other side's logic level with a meter before the first connection.
- On a shared bus, such as the 2024 I2C bus between three boards, never configure a pin as a plain push-pull output while another device may be driving the same line. Two outputs driving against each other can damage one of them.
- Change one pin's configuration at a time, and confirm it with the LED or a meter before moving on.`,
    },

    {
      t: 'exercise',
      prompt: `Your 2025 decoder firmware has grown. The linker reports the image's flash usage as 232 000 bytes. Using only the layout in this lesson: (a) does it fit in the team FLASH region, and by how many bytes does it fit or overflow? (b) How many whole 8 KB pages does the team region contain? Enter the answer to (b).`,
      hints: [
        `The layout gives the length of the team FLASH region as 0x38000. Start by converting that to decimal.`,
        `Split the hex number by digit: 0x38000 = 3 × 65536 + 8 × 4096 = 196 608 + 32 768.`,
        `Divide the region length by the page size 0x2000 (8192). Then compare 232 000 with the region length.`,
      ],
      solution: `(a) First convert the region length: \`0x38000\` = 229 376 bytes. Now compare. 232 000 − 229 376 = 2 624 bytes too large, so the image does **not** fit. The linker should refuse to place it. If it doesn't, the flasher writes exactly 28 pages and can't transfer the tail.

(b) 229 376 / 8 192 = **28** pages, which matches \`APP_PAGES = 28\` in the 2025 flasher.

There's a point here to carry forward. The RESERVED region above the team region is the same length, but its name tells you it isn't yours. Before you "fix" an overflow by enlarging the FLASH region in the linker script, find out from the rules who owns the memory you'd be taking.`,
      answer: { type: 'number', value: 28, tol: 0, unit: 'pages' },
    },

    `## Applying it: mapping secrets and wires in the two systems

In 2024, an Application Processor and two Components were three separate MAX78000 boards on one I2C bus. Each had its own DAPLink adapter and its own copy of the bootloader.

Draw that system. Mark every place a secret could exist: the AP's flash, each Component's flash, the host's deployment files, and RAM at run time. Then mark every wire an attacker with the hardware could reach: the I2C bus, three UARTs and three debug ports.

Now do the same for the 2025 single-decoder system. Which system has more trust boundaries? And which of those boundaries does the *hardware* create, as opposed to the specification?

Keep the drawing. The scenarios later in this track use the same technique.`,

    {
      t: 'refs',
      items: [
        { title: 'Analog Devices MSDK (repository)', url: S.msdk },
        { title: 'MSDK: MAX78000 device header (cores, memory, peripherals)', url: S.maxHdr },
        { title: 'MaximAI_Documentation: MAX78000 Feather README (PICO debug adapter, DAPLINK)', url: S.maxFthr },
        { title: 'MITRE eCTF 2024 insecure example', url: S.y2024 },
        { title: 'MITRE eCTF 2025 insecure example', url: S.y2025 },
        { title: 'MITRE eCTF 2024 breakout board design files', url: S.y2024breakout },
        { title: 'eCTF 2025 rules: MAX78000FTHR board', url: S.r25board },
        { title: 'eCTF 2025 rules: eCTF bootloader (update mode, insecure and secure builds)', url: S.r25boot },
        { title: 'eCTF 2025 rules: OpenOCD', url: S.r25openocd },
        { title: 'eCTF 2025 rules: security requirements', url: S.r25sec },
        { title: 'eCTF 2024 rules: security requirements', url: S.r24sec },
        {
          title: 'MSDK User Guide (rendered)',
          url: N.msdkGuideSite,
          note: 'URL taken from the MSDK README; not load-tested.',
        },
      ],
    },
  ],
  quiz: [
    {
      kind: 'arch',
      q: `An MSDK example built with the stock \`max78000.ld\` runs when programmed directly with the debug adapter on a bare board, but not when sent through the eCTF 2025 bootloader. What is the most likely cause?`,
      choices: [
        {
          t: 'It is linked to run at 0x10000000, but team images must be linked at 0x1000E000',
          ok: true,
          why: 'The stock script uses flash from its base. The competition layout reserves the first 0xE000 bytes for the bootloader, so every absolute address in the image is wrong.',
        },
        {
          t: 'The example uses the FPU, which the bootloader leaves disabled when it starts an image',
          why: 'Nothing in the sources says the bootloader changes the FPU state. Look at what differs between the two linker scripts.',
        },
        {
          t: 'Images built inside Docker are big-endian, while the bare board expects little-endian',
          why: 'Byte order is set by the target and the toolchain configuration. Building in a container doesn’t change it.',
        },
        {
          t: 'The SRAM base address differs between the stock script and the eCTF script',
          why: 'Both linker scripts place SRAM at 0x20000000 with the same length. The two scripts differ somewhere else.',
        },
      ],
    },
    {
      kind: 'concept',
      q: `The MAX78000FTHR enumerates on USB as a DAPLINK drive. Which statement is correct?`,
      choices: [
        {
          t: 'The drive is presented by the on-board MAX32625PICO debug adapter',
          ok: true,
          why: 'The adapter is a separate microcontroller from the MAX78000. The mass-storage drive, the debug connection and the serial bridge are all its functions.',
        },
        {
          t: 'The drive is the MAX78000’s internal flash, exposed to the host as a small filesystem',
          why: 'The target’s flash isn’t a filesystem. A file you drop on the drive is interpreted by another device, which then programs the target.',
        },
        {
          t: 'The drive is provided by the MITRE bootloader once it has been installed',
          why: 'The bootloader communicates over serial. And the drive exists even on a blank target, so the bootloader can’t be what provides it.',
        },
        {
          t: 'The drive appears only in MAINTENANCE mode, when SW5 is held',
          why: 'MAINTENANCE mode is the firmware-update mode for the debug adapter itself. In normal operation the drive you see is DAPLINK.',
        },
      ],
    },
    {
      kind: 'security',
      q: `A teammate proposes storing a long-term key in the last page of the team FLASH region "because nobody will look there". Which objection is grounded in what this lesson established?`,
      choices: [
        {
          t: 'It is ordinary internal flash; an obscure location adds no protection',
          ok: true,
          why: 'What matters is whether flash can be read through debug, the bootloader or software, and you have to establish that from the user guide and the rules. Where in the region the bytes sit makes no difference.',
        },
        {
          t: 'The last page of the team region is erased by the bootloader on every boot, so the key would be lost',
          why: 'Nothing in the sources says any team page is erased at boot. Don’t invent behaviour for the bootloader.',
        },
        {
          t: 'Keys must be stored in the RISC-V core’s private memory, which the Arm core cannot read',
          why: 'The sources don’t describe any private key storage that belongs to the second core.',
        },
        {
          t: 'The AES key registers make it impossible to keep key bytes anywhere in flash',
          why: 'The key registers are a peripheral you may use. They don’t stop data being written to flash.',
        },
      ],
    },
    {
      kind: 'concept',
      q: `Which change between the 2024 and 2025 reference designs would most affect a team’s *threat model*, as opposed to its build scripts?`,
      choices: [
        {
          t: 'Three boards on a shared I2C bus became one board on a UART to the host',
          ok: true,
          why: 'The trust boundaries are defined by the set of devices, the buses between them and who can sit on those buses. All of that changed completely.',
        },
        {
          t: 'The Nix shell and Poetry environment were replaced by Docker and a plain pip install',
          why: 'That changes how the build is reproduced. It doesn’t change which parties and channels exist in the deployed system.',
        },
        {
          t: 'The pinned MSDK release moved from tag v2023_06 to tag v2024_02',
          why: 'An SDK update can fix bugs or introduce them, but it doesn’t redefine the system’s assets and adversaries.',
        },
        {
          t: 'Host tools were renamed from `ectf_*` console scripts to `python -m ectf25.*` modules',
          why: 'How you invoke a tool is an interface detail for the developer. It doesn’t change what an attacker can reach.',
        },
      ],
    },
    {
      kind: 'arch',
      q: `Your 2025 practice design uses AES-192 through the MAX78000’s hardware engine. You are now planning the same design for the MSPM0L2228. What do the sources tell you?`,
      choices: [
        {
          t: 'It does not carry over: the MAX78000 driver offers 128/192/256-bit keys, TI’s AESADV only 128 and 256',
          ok: true,
          why: 'Two blocks that are both called "AES" differ in the key sizes they support. The MSDK header and the TI datasheet each state their own list, and 192 appears in only one of them.',
        },
        {
          t: 'It carries over unchanged, because every hardware AES engine implements all three standard key sizes',
          why: 'The AES standard defines three key sizes, but a given hardware block doesn’t have to implement all of them. Read each vendor’s list.',
        },
        {
          t: 'Neither chip supports AES-192, since low-power microcontrollers only implement the 128-bit variant',
          why: 'A chip’s power class doesn’t determine its key sizes, so that is a guess. The MSDK driver header lists 192.',
        },
        {
          t: 'It cannot be decided, because neither vendor documents key sizes outside the datasheet',
          why: 'The MAX78000 key sizes are in the public MSDK driver header, and the TI ones are in its datasheet. Both lists are available to you.',
        },
      ],
    },
    {
      kind: 'code',
      q: `The 2025 flasher uses \`PAGE_SIZE = 8192\` and \`APP_PAGES = 28\`; the linker gives the team region length \`0x38000\`. A teammate edits the linker script to make the team region \`0x3A000\` long to fit a larger image. What happens?`,
      choices: [
        {
          t: 'The link succeeds, but the flasher still transfers only 28 pages of 8192 bytes',
          ok: true,
          why: 'The last 0x2000 bytes are never written, and that page belongs to another region anyway. A linker script describes where you intend code to go. It doesn’t give you ownership of the memory.',
        },
        {
          t: 'The flasher adapts automatically, because it reads the region size from the ELF file',
          why: 'The flasher works from fixed constants and a binary file. It doesn’t derive the region size from your link.',
        },
        {
          t: 'The linker rejects the script, because a region length must be a power of two',
          why: 'A region length doesn’t have to be a power of two. The existing length, 0x38000, isn’t one either.',
        },
        {
          t: 'The extra page is taken from the top of SRAM, reducing the space left for the stack',
          why: 'Flash and SRAM are separate address ranges, so enlarging a flash region can’t consume RAM.',
        },
      ],
    },
    {
      kind: 'concept',
      q: `During the 2025 attack phase a teammate cannot attach GDB to an attack board with the command that worked all through the design phase. The wiring and the OpenOCD version are unchanged. What is the most likely reason?`,
      choices: [
        {
          t: 'Attack boards carry the secure bootloader, which disables debug',
          ok: true,
          why: 'The rules state that the preinstalled secure bootloader disables debug functionality. The design-phase boards ran the unprotected build, which leaves the debug port open.',
        },
        {
          t: 'The DAPLink adapter was put into MAINTENANCE mode when the board was shipped to the team',
          why: 'You enter MAINTENANCE mode by holding SW5 while plugging in, and it changes the drive name. A board doesn’t ship in that state.',
        },
        {
          t: 'GDB can only attach while the board is in update mode with the blue LED blinking',
          why: 'Update mode is about the serial bootloader protocol. On design boards the debug port works in either mode.',
        },
        {
          t: 'The RISC-V core has taken over the debug port, which it shares with the Arm core',
          why: 'The second core is debugged over a separate JTAG port, and it doesn’t start unless the Arm core starts it.',
        },
      ],
    },
  ],
};

export default [history, esp32, max78000];
