// eCTF section, PLATFORMS part: the hardware / architecture track.
// Every hardware, tooling and year statement is taken from docs/FACTS.md (round 2: MITRE rules, TI and Espressif
// primary documents were read); anything that file still lists as UNVERIFIED is flagged with the document to consult. Nothing here was run on physical hardware.
import lessonsA from './platforms/lessons-a.ts';
import lessonsB from './platforms/lessons-b.ts';
import labs from './platforms/lab.ts';
import { S, NOT_LOADED as N } from './platforms/src.ts';
import type { GlossaryTerm, Reference, Skill, TroubleshootingEntry } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';

const skills: Skill[] = [
  {
    id: 'ectf-plat-year-map',
    name: 'Identify the MCU, board and build tooling of a given eCTF year from its reference repository',
    track: 'competition',
  },
  {
    id: 'ectf-plat-esp32-security',
    name: 'Explain what ESP32 secure boot, flash encryption and eFuses protect, and where they stop',
    track: 'competition',
  },
  {
    id: 'ectf-plat-max78000-map',
    name: 'Derive the MAX78000 memory layout and the eCTF 2024/2025 build and flash flow from the MSDK and reference repositories',
    track: 'competition',
  },
  {
    id: 'ectf-plat-mspm0-map',
    name: 'Derive the MSPM0L2228 memory layout and the eCTF 2026 build flow from the TI SDK and reference repository',
    track: 'competition',
  },
  {
    id: 'ectf-plat-compare',
    name: 'Compare two MCU platforms axis by axis and list what must be re-checked when a design moves between them',
    track: 'competition',
  },
  {
    id: 'ectf-plat-read-docs',
    name: 'Extract requirements, hardware definition, build/flash flow and host interface from a reference repository and rules',
    track: 'competition',
  },
  {
    id: 'ectf-plat-first-day',
    name: 'Produce a cited platform brief for an unfamiliar board, with unknowns stated',
    track: 'competition',
  },
];

const glossary: GlossaryTerm[] = [
  {
    term: 'eCTF',
    def: `MITRE's Embedded Capture the Flag competition. Your team gets a functional specification and a set of security requirements, builds a secure design on the hardware MITRE specifies, and then attacks the other teams' designs. When you need to settle a question about a given year, that year's rules are the authority: [rules.ectf.mitre.org](${S.rules}) hosts 2026 and, as archived reference, 2024 and 2025.`,
  },
  {
    term: 'Insecure reference design',
    def: `The example implementation MITRE publishes each year. It meets the functional requirements, and it's insecure on purpose: securing it is your job. You'll find the repositories under [mitre-cyber-academy](${S.mcaOrg}) for 2016 to 2025 and under [ectfmitre](${S.y2026}) for 2026. They are not at \`github.com/ectf\`.`,
  },
  {
    term: 'Functional requirement',
    def: 'A statement of what the system must do for a legitimate user. The year’s specification defines these, and the reference design shows you one way to meet them.',
  },
  {
    term: 'Security requirement',
    def: 'A statement of what an attacker must not be able to achieve. These come from the year’s rules, so don’t look for them in the reference repository. 2024 had five, and 2025 and 2026 had three each. The platform lessons summarise them and link the rules pages, and the rules pages remain the authoritative wording.',
  },
  {
    term: 'Host tools',
    def: 'The programs that run on the PC and talk to the device over a defined interface (serial in the recent years). Because the device has to answer them, they fix the wire protocol for you. In 2025 the MITRE tools package is marked "DO NOT MODIFY".',
  },
  {
    term: 'eCTF bootloader',
    def: 'A bootloader that MITRE provides. It sits at the start of flash, and your team’s images are installed through it. In 2024/2025 it is at `0x10000000` with the team image at `0x1000E000`, and you enter update mode by holding SW1 at reset (blue LED). In 2026 it is at `0x0` with the team image at `0x6000`, and you enter update mode by holding S2 (PB21) at reset (LED D1 flashes red). Design-phase boards take an unprotected “insecure” build, while attack boards carry a keyed secure one. What the secure build checks internally is not published.',
  },
  {
    term: 'Platform brief',
    def: 'This course’s name for a short summary of a board in which every statement is cited: memory map, boot flow, build/flash/debug procedure, security features with their limits, and open questions. It is a course exercise and is not an eCTF deliverable.',
  },
  {
    term: 'Memory map',
    def: 'The assignment of address ranges to flash, RAM, peripherals and configuration memory. The memory map belongs to the device, and the CPU core doesn’t decide it: two Cortex-M parts can place RAM at different addresses, and one part can show the same RAM at several addresses (the MSPM0L2228 does).',
  },
  {
    term: 'Linker script',
    def: 'The file that tells the linker where the memory regions are and which sections go in them (`firmware.ld` in the reference designs, or a `.cmd` file for TI’s toolchain). When you want a memory layout you can trust, this is the quickest authoritative place to read it.',
  },
  {
    term: 'Vector table',
    def: 'On Cortex-M, the table the CPU reads to find out where to start and where each handler lives. Its first word is the initial stack pointer and its second word is the reset handler address. The exception and interrupt handlers follow.',
  },
  {
    term: 'Memory alias',
    def: 'A second address range that reaches the same physical memory. The MSPM0L2228 maps its one 32 KB SRAM at `0x20000000` (ECC-checked), `0x20100000` (parity-checked) and `0x20200000` (unchecked), so a write through one view is visible through the others. What differs between the views is the error checking each access gets.',
  },
  {
    term: 'VTOR',
    def: 'Vector Table Offset Register. Where a core has one (the MSPM0L2228’s Cortex-M0+ does), it lets the vector table live somewhere other than address 0. That is how a bootloader can hand over to an application linked higher in flash.',
  },
  {
    term: 'ARMv7-M',
    def: 'The Arm architecture profile that the Cortex-M4 implements. It uses the Thumb-2 instruction set and has optional floating point, which is present on the MAX78000’s Cortex-M4.',
  },
  {
    term: 'ARMv6-M',
    def: 'The Arm architecture profile that the Cortex-M0+ implements. It has a smaller Thumb instruction set, with no hardware divide and no FPU. That is why the 2026 reference design builds with `-march=thumbv6m -mfloat-abi=soft`.',
  },
  {
    term: 'Xtensa',
    def: 'The instruction-set architecture of the original ESP32 (LX6 cores) and the ESP32-S3 (LX7 cores), per their datasheets. It is neither Arm nor RISC-V, so it needs its own toolchain and its own debugger support.',
  },
  {
    term: 'RISC-V',
    def: 'An open instruction-set architecture. The ESP32-C3 and -C6 use it as their main core. The MAX78000 has it as a second core, which the Arm core must start.',
  },
  {
    term: 'MSDK',
    def: `Analog Devices' "Maxim Microcontrollers SDK" for the MAX78000 and related parts. It gives you drivers, board support packages and toolchain components (GNU Arm Embedded, RISC-V GCC, an OpenOCD build, Make). [Repository](${S.msdk}). eCTF 2024 pinned tag \`v2023_06\`, and eCTF 2025 pinned \`v2024_02\`.`,
  },
  {
    term: 'Board support package (BSP)',
    def: 'The SDK layer that describes one particular board: which pins carry the console, LEDs and buttons, and how the on-board parts are powered. `FTHR_RevA` is the MSDK BSP for the MAX78000FTHR.',
  },
  {
    term: 'DAPLink',
    def: 'Debug-adapter firmware that gives you a mass-storage drive, a debug interface and a serial port over one USB connection. On the MAX78000FTHR it runs on the on-board MAX32625PICO adapter. If you drop `erase.act` on the drive, it mass-erases the target.',
  },
  {
    term: 'MAX32625PICO',
    def: 'The debug adapter built into the MAX78000FTHR. It is a separate microcontroller from the MAX78000. If you hold SW5 while plugging the board in, the adapter enters MAINTENANCE mode so that its own firmware can be updated.',
  },
  {
    term: 'MSPM0 SDK',
    def: `Texas Instruments' SDK for the MSPM0 family. It contains driverlib, examples, middleware and tool documentation. [Repository](${S.ti}). The eCTF 2026 reference design pins \`mspm0_sdk_2_06_00_05\`.`,
  },
  {
    term: 'driverlib',
    def: 'TI’s peripheral driver library, which is part of the MSPM0 SDK. The 2026 reference Makefile links the build for the `mspm0l122x_l222x` device family.',
  },
  {
    term: 'SysConfig',
    def: 'TI’s graphical configuration tool. It generates the pin, clock and peripheral setup code for driverlib. The SDK’s tools documentation names it, but you don’t need it to build the 2026 reference design.',
  },
  {
    term: 'TI Arm Clang',
    def: 'TI’s LLVM-based compiler toolchain (`tiarmclang`). The eCTF 2026 reference design builds with version `4.0.3.LTS` of it and does not build with `arm-none-eabi-gcc`.',
  },
  {
    term: 'XDS110',
    def: 'A TI debug probe that supports JTAG and SWD and also has a UART channel. In eCTF 2026 it is an **external** probe that you wire to the MSP-LITO-L2228 board with 8 jumper wires. TI’s LP-MSPM0L2228 LaunchPad has one on the board.',
  },
  {
    term: 'MSP-LITO-L2228',
    def: `The eCTF 2026 board. It is a custom TI board that carries the MSPM0L2228, and it isn't sold commercially. MITRE describes TI’s LP-MSPM0L2228 LaunchPad as “largely interchangeable” ([rules](${S.r26board})). Its schematic was not read for this course.`,
  },
  {
    term: 'UniFlash',
    def: 'TI’s stand-alone flash programming tool. In eCTF 2026 you use it once per board, through the XDS110, to install the MITRE insecure bootloader. After that, team images go through that bootloader with `uvx ectf hw … flash`.',
  },
  {
    term: 'NONMAIN',
    def: 'The MSPM0 configuration flash region that holds the boot policy, in the structures `BCR_CONFIG` and `BSL_CONFIG`. On the MSPM0L2228 it is 1 KB, from `0x41C00000` to `0x41C003FF`. A wrong write here can disable debug access, so read TRM SLAU847 section 1.4 before you touch it.',
  },
  {
    term: 'BCR (boot configuration routine) configuration',
    def: 'The NONMAIN structure that holds the boot policy settings on MSPM0 parts. It sets debug access, SWD enable, the mass-erase and factory-reset policy, bootloader mode, static write protection and the secure-boot application check.',
  },
  {
    term: 'BSL (bootstrap loader)',
    def: 'The MSPM0’s serial loader in ROM, which `BSL_CONFIG` in NONMAIN configures. On the MSPM0L2228 it works over UART or I2C and always requires a 256-bit password. It is enabled by default and can be disabled. It starts in three cases: when the BSL-invoke pin is asserted at boot, when the device is blank, or when software requests it (datasheet SLASF94A section 8.34; TRM SLAU847F section 1.4.3).',
  },
  {
    term: 'Customer Secure Code (CSC)',
    def: 'TI’s secure-boot stage for the MSPM0L122x/L222x and G351x families, based on MCUboot. It provides ECDSA P-256 with SHA-256, firewalls, key store setup, bank swapping and rollback protection. Keep TI’s own caveat in mind: it states that CSC "does not guarantee a full secure boot implementation on a device".',
  },
  {
    term: 'KEYSTORECTL',
    def: 'The MSPM0L222x key store: “secure key storage for up to four AES keys” of 128 or 256 bits. The keys are meant to be loaded during Customer Secure Code, so that the AES engine can use a key without application code being able to read it (datasheet SLASF94A section 8.21). Whether you can rely on it depends on who runs before your code and issues INITDONE. On eCTF 2026 attack boards, that is MITRE’s bootloader.',
  },
  {
    term: 'Secure Boot V2',
    def: 'Espressif’s current verified-boot scheme. The ROM verifies the second-stage bootloader, and that bootloader then verifies the app. It uses RSA-PSS with RSA-3072 by default. On the original ESP32 it needs chip revision v3.0 or later.',
  },
  {
    term: 'Flash encryption',
    def: 'Espressif’s feature that keeps the contents of external flash unreadable to anyone without a key held in eFuses. The original ESP32 uses an AES-256 scheme with a per-block key tweak, and newer chips use XTS-AES. It gives you confidentiality only. It does not give you authenticity.',
  },
  {
    term: 'eFuse',
    def: 'One-time-programmable bits inside an ESP32 chip that hold keys and security configuration. Once you program one, you can’t undo it. That permanence is what makes eFuses a trust anchor, and it also makes any mistake permanent.',
  },
  {
    term: 'Strapping pin',
    def: 'A pin that the chip samples at reset to select a boot option. On the original ESP32 these are GPIO0, 2, 5, 12 and 15 (datasheet section 3, “Boot Configurations”, says what each one selects). If your external circuitry pulls on such a pin, it can stop the chip booting normally.',
  },
  {
    term: 'USB Serial/JTAG',
    def: 'A fixed-function controller in the ESP32-S3, -C3 and -C6. It gives you a serial console, flashing and JTAG debugging over one USB connection, all at the same time.',
  },
  {
    term: 'OpenOCD',
    def: `Open On-Chip Debugger: software on your PC that drives a debug probe and offers a GDB server. Analog Devices ships its own build with the MSDK. MSPM0 support is in [upstream OpenOCD](${S.oocd}).`,
  },
  {
    term: 'Nix shell',
    def: 'A reproducible development environment that a `shell.nix` file describes. The eCTF 2024 reference design used one to provide the compiler, Python, Poetry and an Analog Devices OpenOCD fork.',
  },
  {
    term: 'Poetry',
    def: 'A Python dependency and packaging tool. eCTF 2024 used it for the `ectf_tools` package. In 2025 it was replaced by a plain virtual environment and pip.',
  },
  {
    term: 'uv',
    def: 'A Python package and project tool. In eCTF 2026 it is required host software: the MITRE tools run as `uvx ectf …`, and your team’s `ectf26_design` secrets generator runs through `uvx` too.',
  },
];

const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom:
      'Your ESP32-C3 / S3 / C6 doesn’t boot after you flash it with offsets copied from an original-ESP32 project',
    area: 'ESP32 flashing',
    causes: `The ROM looks for the second-stage bootloader at a fixed offset, and that offset differs between chips: \`0x1000\` on the original ESP32, \`0x0\` on the S3, C3 and C6 ([ROM caps, ESP32](${S.idfRom32}), [ROM caps, C3](${S.idfRomC3})). Your image is intact. It isn't where the ROM looks.`,
    fix: 'Let the ESP-IDF build system supply the offsets for the target you selected instead of hard-coding them, or correct the bootloader offset for your chip. Then check the offsets the build prints against the target you set.',
  },
  {
    symptom: 'Your original ESP32 won’t start, or won’t enter download mode, once your circuit is attached',
    area: 'ESP32 hardware',
    causes: `Your external circuit is pulling a strapping pin (GPIO0, 2, 5, 12 or 15) the wrong way at reset, or you're trying to drive an input-only pin (GPIO34 to 39) ([GPIO notes](${S.idfGpio})).`,
    fix: 'Disconnect the external circuit and confirm that the bare board boots. Then either move the signal off the strapping pin, or make sure the pin sits at its required level during reset. The strapping table in the chip’s datasheet gives the required levels.',
  },
  {
    symptom: 'You can’t enable the Secure Boot V2 option for an original ESP32',
    area: 'ESP32 security',
    causes: `On the ESP32, Secure Boot V2 is available only from chip revision v3.0 ([secure-boot-v2](${S.idfSb2})). Older revisions support only the V1 scheme.`,
    fix: 'Read the chip revision from the boot log or with Espressif’s esptool, and set the minimum chip revision in the project configuration to match. Practise on a v3.0+ part or on a newer family member, and remember that eFuse changes are permanent.',
  },
  {
    symptom: 'The eCTF 2024/2025 update tool reports no response from your MAX78000 board',
    area: 'MAX78000 flashing',
    causes: `There are three things to check. The MITRE bootloader may not have been installed, the board may not be in update mode (a blinking blue LED), or the tool may be pointed at the wrong serial port ([2025 bootloader page](${S.r25boot}), [2024 bootloader page](${S.r24boot})).`,
    fix: 'Install the provided bootloader first by copying it to the DAPLINK drive, and confirm the LED indication the README describes. Then re-run `ectf_update` (2024) or `python -m ectf25.utils.flash` (2025) with the correct port. You enter update mode by resetting the board while holding SW1 (in 2024, the breakout board’s Bootloader Button does this too).',
  },
  {
    symptom:
      'Firmware that runs when you program it directly does nothing when you install it through the eCTF 2024/2025 bootloader',
    area: 'MAX78000 build',
    causes: `The image was linked with the stock MSDK linker script, which uses flash from \`0x10000000\`. The competition layout puts the bootloader there and your team's firmware at \`0x1000E000\` ([firmware.ld](${S.y2025ld})), so the image was built for the wrong address.`,
    fix: 'Build inside the reference design’s project, so that its `firmware.ld` is the one used. To confirm, inspect the ELF: the vector table should be at `0x1000E000`, and no loadable section should fall below it.',
  },
  {
    symptom: 'After you drop `erase.act` on the DAPLINK drive, the eCTF update tool no longer works',
    area: 'MAX78000 flashing',
    causes: `\`erase.act\` mass-erases the target ([Feather README](${S.maxFthr})). In the 2024/2025 layout the bootloader lives in that same flash, at \`0x10000000\`, so it was erased along with your image.`,
    fix: 'Reinstall the MITRE bootloader as the year’s README describes, then flash your image through it again. Use mass erase only when you mean to return the board to blank.',
  },
  {
    symptom: 'Your MAX78000FTHR shows a MAINTENANCE drive instead of DAPLINK',
    area: 'MAX78000 debug',
    causes: `SW5 was held while the board was plugged in. That starts the debug adapter’s own bootloader, which exists for updating the adapter's firmware ([Feather README](${S.maxFthr})). The drive you're seeing belongs to the MAX32625PICO adapter. It isn't the MAX78000.`,
    fix: 'Unplug the board and reconnect it without holding SW5. Do not copy target firmware to the MAINTENANCE drive, because it expects debug-adapter firmware.',
  },
  {
    symptom: 'The eCTF 2024 build or host tools fail with missing commands or wrong versions',
    area: 'MAX78000 build',
    causes: `The 2024 flow expects to run inside the repository’s Nix shell, with its dependencies installed by Poetry, and it pins the MSDK to \`v2023_06\` ([shell.nix](${S.y2024nix}), [pyproject.toml](${S.y2024py})). What you're seeing means a system-wide toolchain or a different MSDK release is being picked up instead.`,
    fix: 'Enter the Nix shell from the repository root and install the Poetry environment as the README describes, then run the `ectf_build_*` commands from there. Do not mix in the 2025 Docker flow or its MSDK version.',
  },
  {
    symptom: 'Your eCTF 2025 `docker run` finishes but there is no `max78000.bin`',
    area: 'MAX78000 build',
    causes: `A volume mount or an environment variable is missing, or it points at the wrong directory. The container expects the source at \`/decoder\`, the secrets at \`/secrets\`, an output directory at \`/out\`, and \`DECODER_ID\` set ([2025 README](${S.y2025readme})).`,
    fix: 'Run the command from the `decoder` directory exactly as the README gives it, and make sure you generated the secrets file first. Then read the container’s build output for the first error. The last line usually tells you less.',
  },
  {
    symptom: 'Your eCTF 2026 firmware won’t build with `arm-none-eabi-gcc`',
    area: 'MSPM0 build',
    causes: `The reference design’s Makefile, flags and linker script are all written for TI Arm Clang (\`tiarmclang\`), with the MSPM0 SDK at a pinned tag ([Dockerfile](${S.y2026docker}), [Makefile](${S.y2026make})).`,
    fix: 'Build with `make docker` and the `docker run` command from the README, so that the pinned compiler and SDK are used. Porting to GCC is possible in principle (TI’s SDK supports it), but treat it as a deliberate project. It is not a quick fix.',
  },
  {
    symptom: 'Your MSPM0L2228 firmware faults before `main` after you port it from another Cortex-M part',
    area: 'MSPM0 build',
    causes: `Don't blame the RAM base first. On this part \`0x20000000\` (ECC-checked view) and \`0x20200000\` (unchecked view) are the same 32 KB ([datasheet Table 8-4](${S.tiDs})). Three causes are likelier. The RAM \`LENGTH\` may have been copied from a bigger chip, and anything over 32 KB puts the stack beyond the end of memory. Flash may be linked at the old part’s base instead of \`0x6000\`. Or, if you're using the ECC-checked view, the code may read RAM that was never written, whose check bits are not valid.`,
    fix: 'Take the origin and length of every region from the 2026 reference `firmware.ld`. Then check two words of your vector table: the first word should be at most RAM origin + `0x8000`, and the second word (the reset handler) should lie between `0x6000` and `0x3A000`. If you choose the ECC view deliberately, first read what the SRAM section of the datasheet and the TRM say about initialising memory.',
  },
  {
    symptom: 'OpenOCD can’t find `target/ti/mspm0.cfg` or doesn’t recognise the MSPM0 flash',
    area: 'MSPM0 debug',
    causes: `MSPM0 support (the \`mspm0\` flash driver and the target file) is in upstream OpenOCD ([driver](${S.oocdMspm0})), but it is newer than many packaged releases, so the OpenOCD you installed may not have it. The 2026 rules say the MSPM0L2228 needs the latest OpenOCD pre-release ([OpenOCD page](${S.r26openocd})).`,
    fix: 'Install the pre-release that the rules page links, then start it with `-f interface/xds110.cfg -f target/ti/mspm0.cfg`. Check the 8 jumper wires between the XDS110 and the board against the silkscreen labels. Use OpenOCD for debugging only: the documented way to load firmware is the eCTF bootloader.',
  },
  {
    symptom: 'You get no response from the eCTF 2026 reference HSM on the serial port',
    area: 'MSPM0 serial',
    causes: `Your adapter is on the wrong UART, or TX and RX are swapped, or the speed isn't 115200. The reference design uses UART0 (PA10 TX / PA11 RX) for host control and UART1 (PA8 TX / PA9 RX) for HSM-to-HSM transfer ([simple_uart.h](${S.y2026uart}), [ti_msp_dl_config.h](${S.y2026dl})).`,
    fix: 'Confirm which interface the host tool expects, connect to that pair with TX crossed to RX, and set 115200 baud. If two boards are talking over UART1, also make sure they share a ground. A LED flashing red means the board is in the bootloader’s update mode and isn’t running your firmware: run `uvx ectf hw <port> start`, or reset without holding S2.',
  },
  {
    symptom: 'eCTF 2026: `uvx ectf hw <port> flash` gets no answer from your board',
    area: 'MSPM0 flashing',
    causes: `Either the insecure bootloader was never installed (design-phase boards ship without it), or the board isn't in update mode ([bootloader page](${S.r26boot})).`,
    fix: 'Install `insecure.out` once with TI UniFlash over the XDS110 (device MSPM0L2228; erase setting “Erase MAIN and NONMAIN necessary sectors only”). Then hold S2 (PB21) while you reset the board: LED D1 (PB14) should flash red. Only then run `erase`, `flash`, `start`.',
  },
  {
    symptom: 'Your debugger can no longer connect to an MSPM0 board after you experimented with boot configuration',
    area: 'MSPM0 debug',
    causes: `The NONMAIN boot configuration can restrict or disable debug access and the SWD port, and it can also restrict mass erase and factory reset ([boot_config.h](${S.tiBootCfg})). An experiment there may have locked you out.`,
    fix: 'Whether you can recover depends on the policy that was written. At SWD security level 1, a mass erase or factory reset over SWD may still be allowed (possibly with a 128-bit password). At level 2 the debug port is off entirely (TRM SLAU847F section 1.4.2). The only reliable fix is prevention: never write NONMAIN on a board you cannot afford to lose, and check the competition rules before you change it at all.',
  },
];

const refs: Reference[] = [
  {
    org: 'MITRE',
    title: 'eCTF reference designs 2016–2025 (mitre-cyber-academy organisation)',
    url: S.mcaRepos,
    note: 'This is the MITRE organisation for those years. github.com/ectf is an unrelated account, so don’t look there.',
  },
  {
    org: 'MITRE',
    title: 'eCTF 2026 insecure example (ectfmitre organisation)',
    url: S.y2026,
    note: 'The 2026 design is a Hardware Security Module on the TI MSPM0L2228. Use the release branch, and do not fork it publicly.',
  },
  {
    org: 'MITRE',
    title: 'eCTF 2025 insecure example',
    url: S.y2025,
    note: 'The 2025 design is a Satellite TV System decoder on the MAX78000 (FTHR_RevA). It builds with Docker.',
  },
  {
    org: 'MITRE',
    title: 'eCTF 2024 insecure example',
    url: S.y2024,
    note: 'The 2024 design is the MISC system (Application Processor and Components) on the MAX78000 (FTHR_RevA). It builds with Nix + Poetry.',
  },
  { org: 'MITRE', title: 'eCTF 2024 breakout board design files', url: S.y2024breakout },
  {
    org: 'MITRE',
    title: 'eCTF 2023 insecure example',
    url: S.y2023,
    note: 'The 2023 design is the PARED car/fob system on the TI TM4C123G LaunchPad.',
  },
  {
    org: 'MITRE',
    title: 'eCTF rules site (2026; 2024 and 2025 archived)',
    url: S.rules,
    note: 'When you need the requirements, hardware or procedures for those years, this is the authority.',
  },
  { org: 'MITRE', title: 'eCTF 2026 rules: MSP-LITO-L2228 board and debugger', url: S.r26board },
  { org: 'MITRE', title: 'eCTF 2026 rules: eCTF bootloader', url: S.r26boot },
  { org: 'MITRE', title: 'eCTF 2026 rules: security requirements', url: S.r26sec },
  { org: 'MITRE', title: 'eCTF 2026 rules: detailed specifications', url: S.r26detail },
  { org: 'MITRE', title: 'eCTF 2025 rules: security requirements', url: S.r25sec },
  { org: 'MITRE', title: 'eCTF 2025 rules: eCTF bootloader', url: S.r25boot },
  { org: 'MITRE', title: 'eCTF 2024 rules: security requirements', url: S.r24sec },
  {
    org: 'MITRE',
    title: 'eCTF home page',
    url: N.ectf,
    note: 'The server refused the request (HTTP 403) when the fact sheet was checked, so this page was not read for the course.',
  },
  { org: 'Analog Devices', title: 'MSDK (Maxim Microcontrollers SDK) repository', url: S.msdk },
  {
    org: 'Analog Devices',
    title: 'MSDK: MAX78000 device header',
    url: S.maxHdr,
    note: 'Read this for the cores, the memory bases and sizes, and the peripheral instances.',
  },
  { org: 'Analog Devices', title: 'MSDK: MAX78000 GCC linker script', url: S.maxLd },
  { org: 'Analog Devices', title: 'MSDK: FTHR_RevA board support package', url: S.maxBoardH },
  {
    org: 'Analog Devices',
    title: 'MaximAI_Documentation: MAX78000 Feather README',
    url: S.maxFthr,
    note: 'Covers the on-board MAX32625PICO debug adapter, the DAPLINK drive and erase.act.',
  },
  {
    org: 'Analog Devices',
    title: 'MSDK User Guide (rendered)',
    url: N.msdkGuideSite,
    note: 'NOT load-tested. The URL is taken from the MSDK README.',
  },
  { org: 'Analog Devices', title: 'MSDK: MAX78000 AES driver header (key sizes)', url: S.maxAes },
  {
    org: 'Analog Devices',
    title: 'MAX78000 product page (datasheet, user guide)',
    url: N.max78000,
    note: 'NOT read: the server returned an empty reply. You need this page for every MAX78000 item this course flags as unverified.',
  },
  { org: 'Texas Instruments', title: 'MSPM0 SDK repository', url: S.ti },
  {
    org: 'Texas Instruments',
    title: 'MSPM0 SDK: MSPM0L2228 linker command file',
    url: S.tiCmd,
    note: 'Shows flash at 0x0, SRAM linked at 0x20200000 (the unchecked view) and the NONMAIN addresses.',
  },
  { org: 'Texas Instruments', title: 'MSPM0 SDK: MSPM0L222x device header', url: S.tiHdr },
  { org: 'Texas Instruments', title: 'MSPM0 SDK: LP_MSPM0L2228 driverlib examples', url: S.tiExamples },
  { org: 'Texas Instruments', title: 'MSPM0 SDK: boot configuration header for the L2228', url: S.tiBootCfg },
  { org: 'Texas Instruments', title: 'MSPM0 SDK: Customer Secure Code user guide (source)', url: S.tiCsc },
  { org: 'Texas Instruments', title: 'MSPM0 SDK: debugging and programming tools guide (source)', url: S.tiDebug },
  {
    org: 'Texas Instruments',
    title: 'MSPM0L222x / MSPM0L122x datasheet (SLASF94A)',
    url: S.tiDs,
    note: 'Gives the memory map with the three SRAM views (Table 8-4), the 32 MHz figure and the security features.',
  },
  {
    org: 'Texas Instruments',
    title: 'MSPM0 L-series technical reference manual (SLAU847F)',
    url: S.tiTrm,
    note: 'Section 1.4 covers NONMAIN, the SWD security levels, the BSL and static write protection.',
  },
  { org: 'Texas Instruments', title: 'MSPM0L2228 product page', url: S.tiProduct },
  {
    org: 'Texas Instruments',
    title: 'LP-MSPM0L2228 LaunchPad page',
    url: S.tiLp,
    note: 'This is not the eCTF 2026 board. MITRE calls it “largely interchangeable” with the MSP-LITO-L2228.',
  },
  { org: 'Texas Instruments', title: 'UniFlash', url: S.uniflash },
  { org: 'OpenOCD', title: 'MSPM0 flash driver (upstream)', url: S.oocdMspm0 },
  { org: 'OpenOCD', title: 'MSPM0 LaunchPad board configuration (upstream)', url: S.oocdLp },
  { org: 'Espressif', title: 'ESP-IDF v6.1: Secure Boot V2', url: S.idfSb2 },
  { org: 'Espressif', title: 'ESP-IDF v6.1: Secure Boot V1', url: S.idfSb1 },
  { org: 'Espressif', title: 'ESP-IDF v6.1: Flash encryption', url: S.idfFe },
  {
    org: 'Espressif',
    title: 'ESP-IDF v6.1: Security vulnerabilities and advisories',
    url: S.idfVuln,
    note: 'This list includes AR2023-005 / CVE-2023-35818 (EMFI, ESP32 v3.0/v3.1).',
  },
  { org: 'Espressif', title: 'ESP-IDF v6.1: USB Serial/JTAG controller console', url: S.idfUsbJtag },
  { org: 'Espressif', title: 'ESP-IDF v6.1: ESP32 GPIO notes', url: S.idfGpio },
  {
    org: 'Espressif',
    title: 'ESP-IDF Programming Guide (rendered; “stable” showed v6.1.1 when checked)',
    url: S.idfGuide,
  },
  {
    org: 'Espressif',
    title: 'ESP32 Series Datasheet (v5.3 read)',
    url: S.esp32ds,
    note: 'Used here for the core name (LX6), the DC characteristics (Table 5-3) and the ADC ranges (Table 4-4).',
  },
  {
    org: 'Espressif',
    title: 'Security advisory: fault injection and eFuse protections (CVE-2019-17391)',
    url: S.espAdv17391,
  },
  {
    org: 'Espressif',
    title: 'Security advisory: fault injection and Secure Boot (CVE-2019-15894)',
    url: S.espAdv15894,
  },
];

export default {
  skills,
  lessons: [...lessonsA, ...lessonsB],
  labs,
  glossary,
  troubleshooting,
  refs,
} satisfies SectionPart;
