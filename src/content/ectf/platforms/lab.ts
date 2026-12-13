// eCTF platforms track: laboratory "First day on an unfamiliar competition board".
// A documentation laboratory. Nothing in it was run on hardware; facts are from docs/FACTS.md (round 2) and the
// primary documents cited inline.
import { S, src } from './src.ts';
import type { Lab } from '../../../core/types.ts';

const lab: Lab = {
  id: 'ectf-plat-lab-first-day',
  title: 'First day on an unfamiliar competition board',
  kind: 'Laboratory',
  minutes: 180,
  summary:
    'Working from primary documentation only, you produce a cited platform brief for a board you haven’t used: its memory map, boot flow, debug and flash procedure, toolchain setup, and security features with their documented limits.',
  skills: [
    'ectf-plat-first-day',
    'ectf-plat-read-docs',
    'ectf-plat-compare',
    'ectf-plat-mspm0-map',
    'ectf-plat-max78000-map',
  ],
  requires: ['mcu-architecture', 'security'],
  objectives: [
    'Work out a chip’s flash and RAM bases and sizes from the vendor’s linker file or device header, then lay the competition’s layout from a reference linker script over the top.',
    'Describe the boot flow from reset to the first instruction of team firmware, marking which stage owns which memory and what you don’t know yet.',
    'Write a build, flash and debug procedure that names every tool and version, and trace each one to a file in the reference repository or SDK.',
    'List the hardware security features, giving for each one its documented limits and whether you have confirmed that it’s permitted.',
    'Attach a primary-source citation to every statement, and keep an explicit list of what you couldn’t verify.',
  ],
  hardware: [
    'None required. This is a documentation laboratory: you work from the reference repository, the vendor SDK and the datasheet / reference manual.',
    'Optional, if you own one: the target board (the examples use the TI MSPM0L2228 — the eCTF 2026 MSP-LITO-L2228 board or TI’s LP-MSPM0L2228 LaunchPad — and the Analog Devices MAX78000FTHR from eCTF 2024–2025). Steps that need a board are marked and can be skipped.',
  ],
  software: [
    'A web browser and git, to read the reference repository and vendor SDK on GitHub.',
    'A PDF reader for the datasheet (TI SLASF94) and technical reference manual (TI SLAU847).',
    'This course’s memory-map, boot-sequence, mcu-block-diagram and platform-compare widgets.',
    'Optional: Docker, to reproduce the reference build (eCTF 2025 and 2026 reference designs build in Docker).',
  ],
  background: [
    `Lesson 6 ended with a twelve-item checklist for your first day on a new platform. In this laboratory you work through the part of it that needs only documents, and you hand in the result as a **platform brief**. That's a document of two or three pages that a teammate could use to start work without asking you anything.

The default target is the **MSPM0L2228 as used in eCTF 2026**. It's the current platform, and you can read all four kinds of source for it: the repository, the vendor SDK, the datasheet/TRM and the rules. If you want a second pass afterwards, repeat the lab for the **MAX78000 as used in eCTF 2025** and compare the two briefs.

Three rules apply throughout the lab:

1. **Every line has a citation.** That means a URL to a file in an official repository, or a document name with a section number. "Lesson 4 says so" is not a citation, so follow the lesson's source link and cite that instead.
2. **Unknown is a valid answer.** If the primary source doesn't say, write "not established" and name the document that should say it. A confident guess is the only wrong answer.
3. **Widgets are for exploring, documents are for citing.** The widgets show the same facts interactively and flag what is unverified. They are a simulation of a memory map, and they aren't the chip.`,
    {
      t: 'callout',
      kind: 'sim',
      title: 'Nothing here was run on real hardware',
      md: `Neither this course's authors nor this laboratory ran anything on a physical MSPM0L2228, MAX78000 or ESP32. The commands shown are transcribed from the reference repositories.

If you have a board, the optional steps tell you what you *should* see and how to check it. If what you see doesn't match, treat that as information about your setup or about this text, and trust the vendor's document.`,
    },
    {
      t: 'callout',
      kind: 'note',
      title: 'This is a course exercise',
      md: `The brief format, the rubric and the questions belong to this course. They are not an eCTF deliverable, and they are not official MITRE material. In a real competition, [that year's rules](${S.rules}) define which documents you have to produce.`,
    },
  ],
  diagram: [
    {
      t: 'ascii',
      text: `Where each part of the brief comes from

 ┌────────────────────────┐   MCU part number, CPU flags, SDK + compiler versions
 │ Reference repository   │──► Makefile / Dockerfile
 │ (ectfmitre, 2026)      │──► firmware.ld            competition memory layout
 │                        │──► inc/*.h                pins, interfaces, protocol, sizes
 │                        │──► README                 build commands, do-not-fork notice
 └────────────────────────┘
 ┌────────────────────────┐
 │ Vendor SDK on GitHub   │──► linker file / device header   chip memory map, peripherals
 │ (TI mspm0-sdk)         │──► boot_config.h, CSC guide      boot policy, secure-boot options
 │                        │──► tools docs                    probes, IDE, flashing tools
 └────────────────────────┘
 ┌────────────────────────┐
 │ Datasheet and TRM      │──► limits: frequency, voltage, flash endurance, ADC, tamper pins
 │ (ti.com)               │──► semantics: NONMAIN, write protection, BSL, key store
 └────────────────────────┘
 ┌────────────────────────┐
 │ Rules site (MITRE)     │──► board name, official flash procedure, bootloader, what is allowed
 └────────────────────────┘
                 │
                 ▼
        PLATFORM BRIEF  =  memory map · boot flow · build/flash/debug · security features · open questions`,
      caption: 'There are four kinds of source, and each one is the authority for different lines of the brief.',
    },
    {
      t: 'widget',
      name: 'mcu-block-diagram',
      props: { platform: 'mspm0l2228' },
      caption: 'Use this to get your bearings: these are the blocks you’ll be documenting.',
    },
  ],
  steps: [
    {
      title: 'Set up the brief and the evidence log',
      md: `Start with an empty skeleton, so that every fact you find later has an obvious place to go. Create a document with these headings: *Sources*, *Part and board*, *Memory map*, *Boot flow*, *Build*, *Flash and debug*, *Security features and limits*, *Constraints*, *Open questions*.

Under *Sources*, record the URL and the branch or tag of each repository you use. For 2026 that's the reference repository's \`release\` branch${src('2026 repository', S.y2026)} and the SDK tag that the Dockerfile pins.

At the end, add a three-column **evidence log**: *claim*, *source (URL or document + section)*, and *status* (verified / inferred / not established). Every line you write in the brief gets a row here. This log is what lets a reader tell a checked fact from a guess.`,
    },
    {
      title: 'Pin the part and the board',
      md: `Everything else in the brief depends on knowing exactly which chip you have, so start there. Open the firmware Makefile and Dockerfile and record the device define, the CPU and architecture flags, the float ABI, the SDK version and the compiler version${src('2026 firmware Makefile', S.y2026make, '2026 Dockerfile', S.y2026docker)}.

Next, try to establish the **board name** from the repository alone. You should find that you can't. The repository proves which MCU you have, but it says nothing definite about the board. The obvious guess is TI's evaluation board for this part, the LP-MSPM0L2228 LaunchPad${src('SDK README', S.tiReadme)}, and that guess is wrong.

Only now open the rules' board page${src('2026 board page', S.r26board)}. Record these things:

- the board's name;
- whether it can be bought;
- what the rules say about the LaunchPad;
- where the debug probe is and how it's connected;
- which document the linked user manual is actually for.

Anything about the board that the page doesn't state (its schematic, for one) goes into *Open questions*.`,
      blocks: [
        {
          t: 'callout',
          kind: 'mistake',
          title: 'Filling the gap with the obvious answer',
          md: `"It's the LaunchPad, what else would it be?" That thought is how a wrong board name gets into a brief, and from there into a purchase order or a pinout assumption.

What makes a brief worth having is that a reader can tell verified lines from inferred ones. A gap filled with the obvious answer looks exactly like a verified line, which is why it does damage.`,
        },
      ],
    },
    {
      title: 'Chip-level memory map',
      md: `Now you know the part, you can find out where its memory physically is. Start with the vendor's linker command file for the part${src('mspm0l2228.cmd', S.tiCmd)}. Record the flash origin and length, the SRAM origin and length, and the NONMAIN configuration addresses. Convert each length to kilobytes and work out each region's last address.

Then open the memory-map table in the datasheet (SLASF94A, Table 8-4)${src('datasheet', S.tiDs)} and compare the two. You'll notice that the linker file gives one SRAM line while the table gives several. Record every address range at which the SRAM appears, what error checking each one applies, and which one the linker file uses. Record the two flash banks too.

Check your work against the widget below using its address quiz. Then write one sentence in the brief about anything that differs from what you would have assumed. For this part, that's the fact that the 32 KB of RAM is one memory with three views, which the linker file alone would never have told you.`,
      blocks: [
        {
          t: 'widget',
          name: 'memory-map',
          props: { platform: 'mspm0l2228' },
          caption: 'Explore here, but in your brief cite the linker file, never the widget.',
        },
      ],
    },
    {
      title: 'Competition layout on top of the chip',
      md: `The vendor file told you what memory the chip has. The reference design's linker script tells you how this year's competition divides it up. Open the reference design's \`firmware.ld\`${src('2026 firmware.ld', S.y2026ld)} and record every \`MEMORY\` region: its name, origin, length, and any comment. Draw them stacked, as lesson 4 does.

Then verify four things, and record your working for each:

1. The regions are contiguous, with no gaps or overlaps.
2. They sum to the chip's flash size.
3. The RAM region matches the vendor's SRAM origin and length.
4. The regions match the flash layout in the rules' detailed specifications${src('2026 detailed specifications', S.r26detail)}.

Check 4 should turn up one difference. Write down which document wins, and what the difference means for a large image.

Finally, for each region write who owns it (bootloader, team, or specification-fixed) and the evidence for that.`,
      blocks: [
        {
          t: 'exercise',
          prompt: `From the 2026 reference linker script: BOOTLOADER origin 0x0 length 0x6000; FLASH origin 0x6000 length 0x34000; FAT origin 0x3A000 length 0x400; APP2 origin 0x3A400 length 0x5C00. How many kilobytes (1 KB = 1024 bytes) of flash can team code in the FLASH region occupy at most?`,
          hints: [
            `Only one of the four regions is the one your firmware is linked into, so you can ignore the other three.`,
            `Convert the FLASH length to decimal: 0x34000 = 3 × 65536 + 4 × 4096.`,
            `Now divide that byte count by 1024.`,
          ],
          solution: `Team code is linked into the FLASH region, so its length is the number we want. Convert it step by step: \`0x34000\` = 196 608 + 16 384 = 212 992 bytes. Dividing by 1024 gives **208 KB**.

That's the region's size, but it's an upper bound. The reference design also places file storage inside that region, starting at \`0x10000\`, so the space actually available to *code* is smaller.

There's one more thing worth noticing. The linker script comments APP2 as a second "location of team firmware". Compare its length with the rules: they give APP2 as \`0x5800\`, not \`0x5C00\`, and they reserve the final \`0x400\` bytes at \`0x3FC00\` for the bootloader. So 22 KB of APP2 is yours, not 23.`,
          answer: { type: 'number', value: 208, tol: 0, unit: 'KB' },
        },
      ],
    },
    {
      title: 'Boot flow',
      md: `You have the memory map. The next question is what runs in that memory between reset and your code. Write the boot sequence as numbered stages, from reset to the first instruction of team firmware. For each stage, record what code runs, where it lives, what it reads, what it decides and how it transfers control. Use the widget to explore, then go to the sources.

Here's what you can establish for the MSPM0L2228 from the SDK:

- that boot policy is held in NONMAIN, and which options exist${src('boot_config.h', S.tiBootCfg)};
- that the core has a relocatable vector table${src('mspm0l222x.h', S.tiHdr)};
- that TI offers an MCUboot-based Customer Secure Code stage for this family${src('CSC guide', S.tiCsc)}.

From the reference linker script you can establish that the first \`0x6000\` bytes of flash belong to a bootloader.

Two more sources fill in the stages. From the TRM (SLAU847F, section 1.4)${src('TRM', S.tiTrm)}, add what the ROM boot configuration routine does before any flash code runs: the debug policy, write protection, the optional CRC check, and whether the bootstrap loader starts. Add how the bootstrap loader is invoked, too. From the rules' bootloader page${src('2026 bootloader page', S.r26boot)}, add the MITRE bootloader's visible behaviour: its two modes, how update mode is entered and indicated, and how the design-phase and attack-phase builds differ.

There's one thing you will **not** be able to establish: what the secure bootloader verifies, or how \`.prot\` images are protected. That isn't published. So it becomes a stage marked "not established". That's the honest state, and it matters, because it bounds what your firmware can assume about the stage that runs before it.`,
      blocks: [
        {
          t: 'widget',
          name: 'boot-sequence',
          props: { platform: 'mspm0l2228' },
          caption: 'Any stage the widget marks as unverified should appear as "not established" in your brief as well.',
        },
      ],
    },
    {
      title: 'Toolchain and build procedure',
      md: `Now turn to how an image gets made. Write the build as a numbered procedure that a teammate can follow on a clean machine, with the prerequisites, the commands and the expected outputs. Take every command from the README or the Makefiles${src('2026 README', S.y2026readme, 'root Makefile', S.y2026rootmake)}, and don't write any from memory. For each tool, record the pinned version and where it's pinned.

Then draw the secrets pipeline from lesson 6 for this build. For each artefact (\`global.secrets\`, the generated header, \`hsm.elf\`, \`hsm.bin\`), write down who can read it.

*Optional, needs Docker but no board:* run the reference build unchanged. You should see the build end with \`hsm.elf\` and \`hsm.bin\` in your output directory. If you do, record the image's size and compare it with the team region. If you don't, record the exact error. That's a finding for the brief, and it doesn't mean you've failed the lab.`,
      code: `make docker
uvx --with-editable ./ectf26_design --from ectf26_design secrets global.secrets <groups>
docker run --rm -v ./firmware:/hsm -v ./global.secrets:/secrets/global.secrets:ro -v ./build:/out -e HSM_PIN='1a2b3c' -e PERMISSIONS='1234=R--:4321=RWC' build-hsm`,
      lang: 'bash',
      status: 'reviewed',
    },
    {
      title: 'Flash and debug procedure',
      md: `There are two ways onto this chip, one for putting an image on it and one for looking inside it while it runs. Write a procedure for each and keep them separate, because the rules treat them differently.

**Official flashing path.** Use the rules' bootloader and boot-reference pages${src('2026 bootloader page', S.r26boot, '2026 boot reference', S.r26bootref)}. Answer three questions, giving the exact tool, setting and command for each:

1. How is the bootloader installed? Say which tool, which device and connection, which erase setting, and why that setting matters.
2. How is update mode entered, and what should you see?
3. Which host commands erase, transfer and start an image?

**Debug path.** From the rules' OpenOCD page${src('2026 OpenOCD page', S.r26openocd)}, record the interface and target files, the OpenOCD version requirement and the GDB port. From the SDK's tools documentation, record the vendor alternatives${src('debug_program.rst', S.tiDebug, 'SDK tools docs', S.tiTools)}.

Then state the conditions under which this path applies: a design-phase board with the external probe wired correctly. Note explicitly that the rules document OpenOCD for debugging and not for flashing, and explain why writing flash outside the bootloader is risky on this part.

For contrast, summarise in three lines how the same two paths looked on the MAX78000 in eCTF 2025. Flashing went through the MITRE bootloader over serial with \`python -m ectf25.utils.flash\`, and debugging used the on-board MAX32625PICO DAPLink adapter${src('2025 README', S.y2025readme, 'Feather README', S.maxFthr)}.`,
    },
    {
      title: 'Security features with documented limitations',
      md: `Only now, with the map, the boot chain and the procedures written down, do you have enough context to describe the security features properly. Make a table with these columns: *feature*, *what the source says it does*, *documented limit or caveat*, *permitted by rules?*, and *source*. Fill it from the datasheet's security sections, TRM section 1.4, the device header, the SDK examples, \`boot_config.h\` and the CSC guide${src('datasheet', S.tiDs, 'TRM', S.tiTrm, 'mspm0l222x.h', S.tiHdr, 'SDK examples', S.tiExamples, 'boot_config.h', S.tiBootCfg, 'CSC guide', S.tiCsc)}.

For this part, the table needs at least these rows: AES accelerator; TRNG; keystore; CRC; MPU; SWD security levels; mass-erase and factory-reset policy; bootstrap loader; static write protection; Customer Secure Code; tamper I/O; the ECC- and parity-checked SRAM views; flash ECC.

The *limit* column is the point of the exercise. Here are examples of what belongs there:

- TI's own statement that CSC "does not guarantee a full secure boot implementation on a device";
- that a NONMAIN mistake can remove your own debug access;
- that static write protection is overridden by an SWD mass erase or factory reset, unless those are password-protected or disabled;
- that AESADV has no 192-bit key size;
- that the keystore is meant to be loaded before the application runs;
- that a checked SRAM view faults on memory not initialised through it.

Where you have no documented limit, write "limit not yet read: TRM section …". Never write "none".

Fill the *permitted* column from the 2026 rules. Some features have to be configured before \`INITDONE\`. For each of those, record that on attack boards the MITRE secure bootloader acts as the CSC and issues INITDONE itself${src('2026 bootloader page', S.r26boot)}, and note what that leaves for your firmware to decide. "Not established" is still an acceptable entry. A guess is not.`,
      blocks: [
        {
          t: 'widget',
          name: 'platform-compare',
          props: {},
          caption:
            'Select the security-features and attack-surface axes to see how the same table would look for the other two platforms.',
        },
      ],
    },
    {
      title: 'Constraints and open questions',
      md: `Finish the brief with two lists. These are the parts your teammates will turn to first when they start designing.

**Constraints** are the numbers that will shape the design. Give each one its value and its source: RAM size; the stack size setting in the reference linker script; the team flash region size; the flash page size used by the reference design; the file count and maximum sizes; the number of interrupt priority levels; the absence of an FPU and hardware divide; the serial speed and the number of interfaces.

**Open questions** are everything you couldn't establish. Give each one the document or person that can close it. You should have at least eight. Order them by how much design work each one blocks, so the most blocking question is at the top.`,
    },
  ],
  walkthrough: [
    `Let's go back over what each part of the brief tells you about the machine, and why the steps came in this order.

- **Part before board, board before map.** The MCU define selects the device header and the linker file, and you read everything else from those. If you get the part wrong, every later line is wrong. If you get the board wrong, the pin and probe lines are wrong.
- **Chip map before competition map.** The vendor file says where memory physically exists. The reference script says how this year's system divides it. Reading them in that order is how you notice that a region is reserved (it exists on the chip but you may not use it) instead of mistaking it for absent.
- **Boot flow next, because it decides who is trusted.** On a Cortex-M0+, after reset the processor takes its first stack pointer and program counter from the vector table at address 0. In the 2026 layout address 0 is inside the bootloader region, so the first code to run isn't yours. Your vector table at \`0x6000\` is only used once something has pointed the core at it. Whatever that earlier stage checks, or fails to check, bounds what your firmware can guarantee.
- **Build before flash.** The build determines what is in the image, secrets included. The flash path determines who else can put an image on the device. Those are different attack surfaces, so they belong in different sections.
- **Security features last, with limits.** Only once you know the map, the boot chain and the rules can you say what a feature is protecting and from whom. A feature list without limits reads like a brochure, and a design based on it will be about as reliable as one.`,
    {
      t: 'callout',
      kind: 'why',
      title: 'Why citations and not just answers',
      md: `Think about when a brief actually gets used. It's weeks later, by someone else, when the board does something unexpected. At that moment the only useful line is one they can check.

A citation also records *which revision* of a document, or which tag of an SDK, the line was true for. That matters because those move, as the MSDK change between 2024 and 2025 shows.`,
    },
  ],
  testing: [
    `You can't put a document on a bench, but you can still test it. Here are five ways.

1. **Arithmetic checks.** The region sizes should sum to the chip's flash size, each region's end should equal the next one's start, and the RAM region should equal the vendor's. For the linker script you should see \`0x6000 + 0x34000 + 0x400 + 0x5C00 = 0x40000\`. For the rules' layout you should see \`0x6000 + 0x34000 + 0x400 + 0x5800 + 0x400 = 0x40000\`.
2. **Cross-source checks.** At least three facts in the brief should be confirmed by two independent files. For example, the SRAM origin should appear in both the vendor linker file and the reference linker script, and the MCU in both the Makefile define and the driverlib it links.
3. **Cold-read test.** Give the brief to someone who hasn't seen the platform and ask them five questions. Where is RAM? What runs first after reset? What compiler and version? How do I get an image onto the board? What do we not know yet? They should be able to answer each one from the brief in under a minute. "We don't know; it says to read X" counts as an answer.
4. **Citation audit.** Pick five lines at random and follow their citations. Each one should lead to a page that says what the line says.
5. **Widget cross-check.** Compare your memory map and boot stages with the widgets. The primary source settles any disagreement, and the disagreement is worth noting in the brief either way.

*If you own the board (optional):* follow the official flashing procedure from the rules with the unmodified reference image. You should then see the LED behaviour the rules describe (D1 flashing red in update mode on the MSP-LITO-L2228) and the host-tool responses they list. Record what you observe next to what the documents predicted. Don't write that step up as done unless you actually did it.`,
  ],
  troubleshooting: [
    {
      symptom: 'You cannot find the flash or RAM addresses in the reference repository',
      cause:
        'You’re looking in source files. Memory regions are defined in the linker script, and the chip-level values are in the vendor SDK.',
      fix: 'For the competition layout, open `firmware/firmware.ld` in the reference repository. For the chip-level map, open the vendor’s linker file for the part (for the MSPM0L2228, that’s `mspm0l2228.cmd` under the SDK’s `linker_files/ticlang`).',
    },
    {
      symptom: 'The two linker files give different flash regions for the same chip',
      cause:
        'They answer different questions. The vendor file describes the whole device, while the reference file carves out the bootloader and the specification-fixed regions.',
      fix: 'Record both. Check that the reference regions fit inside the vendor’s flash range and sum to its size. The difference between them is the competition layout, and that’s exactly what you wanted to find.',
    },
    {
      symptom: 'A vendor documentation link from this course does not load',
      cause:
        'Vendor sites get reorganised, and a few URLs in this course (Analog Devices’ product pages, some rendered guides) couldn’t be opened when the fact sheet was checked.',
      fix: 'Search the vendor’s site for the document by part number and title (datasheet, technical reference manual, user guide). Then cite the document number and revision you actually opened.',
    },
    {
      symptom: 'You cannot determine the board name or debugger from the repository',
      cause:
        'The reference repository only establishes the MCU. The board details are in the rules’ getting-started pages and the board’s user guide.',
      fix: 'Read the rules’ board page and cite it. Don’t infer the board from the MCU, because one MCU can sit on several boards with different probes, buttons and LEDs. The 2026 competition board and TI’s LaunchPad are an example.',
    },
    {
      symptom: 'The reference Docker build fails while downloading the SDK or compiler',
      cause:
        'The Dockerfile fetches a pinned SDK tag and compiler release from the network, so a proxy, an offline machine or a moved download will break it.',
      fix: 'Read the failing line of the Dockerfile to see which download failed, check network access to that host, and record the failure in the brief. Don’t substitute a different SDK or compiler version unless you record it as a deviation.',
    },
    {
      symptom: 'Your security-features table has no limits column entries',
      cause:
        'Feature lists come from headers and example names. Those tell you what exists, and they say nothing about what it guarantees.',
      fix: 'For each feature, open the TRM chapter or SDK guide that describes it and look specifically for conditions, exclusions and warnings. If you haven’t read it yet, write that down, with the chapter name.',
    },
  ],
  challenge: [
    `**Do it again, colder.** Take a platform this track hasn't covered. The TI TM4C123GH6PM from eCTF 2023${src('2023 repository', S.y2023)} is suitable, or any development board you own. Produce the same brief in ninety minutes, using only its reference repository (if it has one), vendor SDK, datasheet and reference manual. No solution is provided.

Then write half a page comparing your new brief with the MSPM0L2228 one. Which sections were faster the second time? Which facts did you have to look up again from scratch? And which three questions would you now ask about *any* board in the first ten minutes? Bring that list to the practice scenarios later in this track.`,
  ],
  quiz: [
    {
      kind: 'arch',
      q: `Your brief says "SRAM: 32 KB, linked at 0x20200000 (unchecked view)". A teammate’s startup code sets the initial stack pointer to 0x20208000 and they ask whether that is inside RAM. What do you tell them?`,
      choices: [
        {
          t: 'It is one past the last RAM byte, which is correct for a stack',
          ok: true,
          why: 'Add the origin and the length and you get 0x20208000. A full-descending stack starts there, and its first push decrements the pointer before storing, so the write lands just below that address, inside RAM.',
        },
        {
          t: 'It is outside RAM, so the very first push will raise a fault',
          why: 'Think about the order of operations in a push. The pointer is decremented before the write, so the write lands below this address, never at it.',
        },
        {
          t: 'It is wrong; the stack pointer must start at the RAM origin',
          why: 'This stack grows downward. Starting it at the origin would take it out of RAM on its very first push.',
        },
        {
          t: 'It cannot be judged without knowing which SRAM view is checked',
          why: 'You already have what you need. The origin and length of the view the image is linked against are enough to compute the top of that view.',
        },
      ],
    },
    {
      kind: 'concept',
      q: `While writing the "Flash and debug" section for eCTF 2026 you find that the rules give an OpenOCD command for the MSPM0L2228. What may the brief state?`,
      choices: [
        {
          t: 'OpenOCD is the documented debug path; flashing goes through the eCTF bootloader',
          ok: true,
          why: 'The rules page describes OpenOCD for debugging with the XDS110. A separate page describes UniFlash for the bootloader and `uvx ectf hw … flash` for team images. That’s two procedures, so they get two sections.',
        },
        {
          t: 'Teams flash their images with OpenOCD, since a tool that can debug a chip can also program it',
          why: 'That turns what a tool can do into a statement about the competition’s procedure. The rules document a different flashing path, and they warn about erasing the wrong sector.',
        },
        {
          t: 'Nothing about OpenOCD, because only the official flashing path belongs in a brief',
          why: 'A documented debug path, with its conditions stated, is exactly what a teammate needs. Leaving it out loses information.',
        },
        {
          t: 'The board has an XDS110 on it, because the OpenOCD command selects the xds110 interface',
          why: 'The interface file names the type of probe. It doesn’t say where the probe sits, and on the 2026 board it’s external, on jumper wires.',
        },
      ],
    },
    {
      kind: 'security',
      q: `In the security-features table, which entry for "debug access can be restricted via NONMAIN" is the most useful?`,
      choices: [
        {
          t: 'Does: three SWD levels, from open to disabled. Limit: a wrong write can lock out the owner; SWD mass erase overrides write protection unless restricted. Permitted: to confirm in the rules. Source: TRM 1.4.2',
          ok: true,
          why: 'This entry keeps capability, risk and permission apart, cites the section, and marks which part is still to be confirmed. A reader can see exactly what to rely on.',
        },
        {
          t: 'Does: makes the device secure against physical attackers once the debug port has been turned off. Limit: none known. Permitted: yes, since disabling debug is always good practice. Source: general knowledge',
          why: 'There are three problems here. Disabling one port does nothing about other physical attacks, "none" claims knowledge that nobody has gathered, and permission is asserted without being checked.',
        },
        {
          t: 'Does: disables SWD. Recommended: enable immediately on every board',
          why: 'This recommends an action without knowing whether it’s reversible or what the rules say. That can cost the team its board or its eligibility.',
        },
        {
          t: 'Not applicable to competitions, where the organisers control debug',
          why: 'Whether it applies is exactly what the rules decide. Dismissing it up front leaves a feature unexamined.',
        },
      ],
    },
    {
      kind: 'concept',
      q: `A cold reader of your brief cannot tell which statements you verified and which you inferred. What is the consequence?`,
      choices: [
        {
          t: 'Every statement has to be treated as unverified and checked again',
          ok: true,
          why: 'A brief is valuable because you can rely on its verified lines without re-checking them. Once unmarked inferences are mixed in, that’s no longer true of any line, so the brief saves nobody any work.',
        },
        {
          t: 'None, as long as most of the statements turn out to be right',
          why: 'The reader can’t tell which ones are right, so being mostly right doesn’t help them.',
        },
        {
          t: 'Only the security-features section is affected by the ambiguity',
          why: 'A wrong memory address or tool version costs as much as a wrong security claim. The problem affects the whole brief.',
        },
        {
          t: 'The brief becomes shorter, and a shorter brief is easier to use',
          why: 'If the brief gets shorter by dropping the evidence status, it loses the information the reader needs most.',
        },
      ],
    },
    {
      kind: 'arch',
      q: `You repeat the lab for the MAX78000 as used in eCTF 2025. Which line of the MSPM0L2228 brief can be copied across unchanged?`,
      choices: [
        {
          t: 'None of the factual lines; only the headings and the method',
          ok: true,
          why: 'The memory map, boot owner, compiler, SDK, probe and security blocks all differ between the two parts. What you can reuse is the structure of the brief.',
        },
        {
          t: 'The SRAM line, since both are Cortex-M parts with RAM at 0x20000000',
          why: 'One part has 128 KB at a single address, and the other has 32 KB visible through three views. The core type decides neither of those.',
        },
        {
          t: 'The compiler line, since both builds target Arm cores',
          why: 'Targeting Arm doesn’t fix the toolchain. The 2025 reference build uses the GNU Arm toolchain, and the 2026 one uses TI Arm Clang.',
        },
        {
          t: 'The flash erase-unit line, since both use internal flash',
          why: 'Internal flash doesn’t mean the same erase unit. The MAX78000 header gives 8 KB pages, and the MSPM0L2228 has 1 KB sectors.',
        },
      ],
    },
  ],
  rubric: [
    {
      criterion: 'Memory map',
      points: 20,
      evidence:
        'Chip-level flash and RAM bases and sizes taken from the vendor file; competition regions taken from the reference linker script; the arithmetic shown; the owner of each region stated, with evidence.',
    },
    {
      criterion: 'Boot flow',
      points: 15,
      evidence:
        'Numbered stages from reset to team firmware; each stage gives its location, owner and hand-off; unknown stages are marked, with the document that describes them.',
    },
    {
      criterion: 'Build, flash and debug procedure',
      points: 20,
      evidence:
        'Commands transcribed from the repository; tool and SDK versions, with where each is pinned; the official flash path and the debug path kept separate; the conditions for each stated.',
    },
    {
      criterion: 'Security features and limits',
      points: 20,
      evidence:
        'A table giving every feature either a documented limit or "not yet read: chapter …", and a permitted-by-rules column that is honest.',
    },
    {
      criterion: 'Citations',
      points: 15,
      evidence: 'Every statement can be traced to a primary source, and a random audit of five lines succeeds.',
    },
    {
      criterion: 'Open questions',
      points: 10,
      evidence:
        'At least eight, each with the document or person that can close it, ordered by how much design work each one blocks.',
    },
  ],
};

export default [lab];
