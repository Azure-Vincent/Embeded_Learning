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
    def: `MITRE's Embedded Capture the Flag competition. Teams build a secure design on specified hardware from a functional specification and security requirements, then attack other teams' designs. The rules for a given year are the authority: [rules.ectf.mitre.org](${S.rules}) hosts 2026 and, as archived reference, 2024 and 2025.`,
  },
  {
    term: 'Insecure reference design',
    def: `The example implementation MITRE publishes each year. It meets the functional requirements and is deliberately insecure. Repositories: [mitre-cyber-academy](${S.mcaOrg}) for 2016–2025, [ectfmitre](${S.y2026}) for 2026 — not \`github.com/ectf\`.`,
  },
  {
    term: 'Functional requirement',
    def: 'A statement of what the system must do for a legitimate user. Defined by the year’s specification; the reference design shows one way to meet it.',
  },
  {
    term: 'Security requirement',
    def: 'A statement of what an attacker must not be able to achieve. Defined by the year’s rules, not by the reference repository. 2024 had five, 2025 and 2026 three each; the platform lessons summarise them and link the rules pages, which remain the authoritative wording.',
  },
  {
    term: 'Host tools',
    def: 'The programs on the PC side that talk to the device over a defined interface (serial in the recent years). They fix the wire protocol; in 2025 the MITRE tools package is marked "DO NOT MODIFY".',
  },
  {
    term: 'eCTF bootloader',
    def: 'A MITRE-provided bootloader that occupies the start of flash and through which team images are installed. 2024/2025: at `0x10000000`, team image at `0x1000E000`, update mode by holding SW1 at reset (blue LED). 2026: at `0x0`, team image at `0x6000`, update mode by holding S2 (PB21) at reset (LED D1 flashes red). Design-phase boards take an unprotected “insecure” build; attack boards carry a keyed secure one. What the secure build checks internally is not published.',
  },
  {
    term: 'Platform brief',
    def: 'This course’s name for a short, fully cited summary of a board: memory map, boot flow, build/flash/debug procedure, security features with limits, open questions. A course exercise, not an eCTF deliverable.',
  },
  {
    term: 'Memory map',
    def: 'The assignment of address ranges to flash, RAM, peripherals and configuration memory. It is a property of the device, not of the CPU core: two Cortex-M parts can place RAM at different addresses, and one part can show the same RAM at several addresses (the MSPM0L2228 does).',
  },
  {
    term: 'Linker script',
    def: 'The file that tells the linker where memory regions are and which sections go in them (`firmware.ld` in the reference designs; a `.cmd` file for TI’s toolchain). The quickest authoritative place to read a memory layout.',
  },
  {
    term: 'Vector table',
    def: 'On Cortex-M, the table whose first word is the initial stack pointer and second word the reset handler address, followed by exception and interrupt handlers.',
  },
  {
    term: 'Memory alias',
    def: 'A second address range that reaches the same physical memory. The MSPM0L2228 maps its one 32 KB SRAM at `0x20000000` (ECC-checked), `0x20100000` (parity-checked) and `0x20200000` (unchecked): a write through one view is visible through the others. The views differ in what error checking the access gets.',
  },
  {
    term: 'VTOR',
    def: 'Vector Table Offset Register. Where present (it is on the MSPM0L2228’s Cortex-M0+), it lets the vector table live somewhere other than address 0, which is how a bootloader can hand over to an application linked higher in flash.',
  },
  {
    term: 'ARMv7-M',
    def: 'The Arm architecture profile implemented by the Cortex-M4: the Thumb-2 instruction set, with optional floating point (present on the MAX78000’s Cortex-M4).',
  },
  {
    term: 'ARMv6-M',
    def: 'The Arm architecture profile implemented by the Cortex-M0+: a smaller Thumb instruction set with no hardware divide and no FPU. The 2026 reference design builds with `-march=thumbv6m -mfloat-abi=soft`.',
  },
  {
    term: 'Xtensa',
    def: 'The instruction-set architecture of the original ESP32 (LX6 cores) and the ESP32-S3 (LX7 cores), per their datasheets. Not Arm and not RISC-V; needs its own toolchain and debugger support.',
  },
  {
    term: 'RISC-V',
    def: 'An open instruction-set architecture. Used by the ESP32-C3 and -C6 as the main core, and by the MAX78000 as a second core that the Arm core must start.',
  },
  {
    term: 'MSDK',
    def: `Analog Devices' "Maxim Microcontrollers SDK" for the MAX78000 and related parts: drivers, board support packages, toolchain components (GNU Arm Embedded, RISC-V GCC, an OpenOCD build, Make). [Repository](${S.msdk}). eCTF 2024 pinned tag \`v2023_06\`; eCTF 2025 pinned \`v2024_02\`.`,
  },
  {
    term: 'Board support package (BSP)',
    def: 'The SDK layer that describes a particular board: which pins carry the console, LEDs and buttons, and how on-board parts are powered. `FTHR_RevA` is the MSDK BSP for the MAX78000FTHR.',
  },
  {
    term: 'DAPLink',
    def: 'Debug-adapter firmware that presents a mass-storage drive, a debug interface and a serial port over one USB connection. On the MAX78000FTHR it runs on the on-board MAX32625PICO adapter; dropping `erase.act` on the drive mass-erases the target.',
  },
  {
    term: 'MAX32625PICO',
    def: 'The debug adapter integrated on the MAX78000FTHR. A separate microcontroller from the MAX78000; holding SW5 while plugging in puts it in MAINTENANCE mode to update its own firmware.',
  },
  {
    term: 'MSPM0 SDK',
    def: `Texas Instruments' SDK for the MSPM0 family: driverlib, examples, middleware and tool documentation. [Repository](${S.ti}). The eCTF 2026 reference design pins \`mspm0_sdk_2_06_00_05\`.`,
  },
  {
    term: 'driverlib',
    def: 'TI’s peripheral driver library in the MSPM0 SDK. The 2026 reference Makefile links the build for the `mspm0l122x_l222x` device family.',
  },
  {
    term: 'SysConfig',
    def: 'TI’s graphical configuration tool that generates pin, clock and peripheral setup code for driverlib. Named in the SDK’s tools documentation; not required to build the 2026 reference design.',
  },
  {
    term: 'TI Arm Clang',
    def: 'TI’s LLVM-based compiler toolchain (`tiarmclang`). The eCTF 2026 reference design builds with version `4.0.3.LTS`, not with `arm-none-eabi-gcc`.',
  },
  {
    term: 'XDS110',
    def: 'A TI debug probe supporting JTAG and SWD, with a UART channel. In eCTF 2026 it is an **external** probe wired to the MSP-LITO-L2228 board with 8 jumper wires; TI’s LP-MSPM0L2228 LaunchPad has one on the board.',
  },
  {
    term: 'MSP-LITO-L2228',
    def: `The eCTF 2026 board: a custom TI board carrying the MSPM0L2228, not sold commercially. MITRE describes TI’s LP-MSPM0L2228 LaunchPad as “largely interchangeable” ([rules](${S.r26board})). Its schematic was not read for this course.`,
  },
  {
    term: 'UniFlash',
    def: 'TI’s stand-alone flash programming tool. In eCTF 2026 it is used once per board, through the XDS110, to install the MITRE insecure bootloader; team images then go through that bootloader with `uvx ectf hw … flash`.',
  },
  {
    term: 'NONMAIN',
    def: 'The MSPM0 configuration flash region (at `0x41C00000` on the MSPM0L2228) holding boot policy: `BCR_CONFIG` and `BSL_CONFIG`. 1 KB at `0x41C00000`–`0x41C003FF`. A wrong write can disable debug access; read TRM SLAU847 section 1.4 before touching it.',
  },
  {
    term: 'BCR (boot configuration routine) configuration',
    def: 'The NONMAIN structure that sets debug access, SWD enable, mass-erase and factory-reset policy, bootloader mode, static write protection and the secure-boot application check on MSPM0 parts.',
  },
  {
    term: 'BSL (bootstrap loader)',
    def: 'The MSPM0’s ROM serial loader, configured by `BSL_CONFIG` in NONMAIN. On the MSPM0L2228 it works over UART or I2C, always requires a 256-bit password, is enabled by default and can be disabled; it starts on the BSL-invoke pin at boot, on a blank device, or on request from software (datasheet SLASF94A section 8.34; TRM SLAU847F section 1.4.3).',
  },
  {
    term: 'Customer Secure Code (CSC)',
    def: 'TI’s MCUboot-based secure-boot stage for the MSPM0L122x/L222x and G351x families: ECDSA P-256 with SHA-256, firewalls, key store setup, bank swapping, rollback protection. TI states it "does not guarantee a full secure boot implementation on a device".',
  },
  {
    term: 'KEYSTORECTL',
    def: 'The MSPM0L222x key store: “secure key storage for up to four AES keys” of 128 or 256 bits, meant to be loaded during Customer Secure Code so that the AES engine can use a key without application code being able to read it (datasheet SLASF94A section 8.21). Whether you can rely on it depends on who runs before your code and issues INITDONE — in eCTF 2026 attack boards, MITRE’s bootloader.',
  },
  {
    term: 'Secure Boot V2',
    def: 'Espressif’s current verified-boot scheme: the ROM verifies the second-stage bootloader, which verifies the app. RSA-PSS with RSA-3072 by default; on the original ESP32 it needs chip revision v3.0 or later.',
  },
  {
    term: 'Flash encryption',
    def: 'Espressif’s feature that keeps the contents of external flash unreadable without a key held in eFuses. The original ESP32 uses an AES-256 scheme with a per-block key tweak; newer chips use XTS-AES. It provides confidentiality, not authenticity.',
  },
  {
    term: 'eFuse',
    def: 'One-time-programmable bits inside an ESP32 chip that hold keys and security configuration. Programming is irreversible, which makes eFuses a trust anchor and makes mistakes permanent.',
  },
  {
    term: 'Strapping pin',
    def: 'A pin sampled at reset to select a boot option. On the original ESP32: GPIO0, 2, 5, 12 and 15 (what each selects is in datasheet section 3, “Boot Configurations”). External circuitry on such a pin can stop the chip booting normally.',
  },
  {
    term: 'USB Serial/JTAG',
    def: 'A fixed-function controller in the ESP32-S3, -C3 and -C6 that provides a serial console, flashing and JTAG debugging over one USB connection at the same time.',
  },
  {
    term: 'OpenOCD',
    def: `Open On-Chip Debugger: host software that drives a debug probe and offers a GDB server. Analog Devices ships its own build with the MSDK; MSPM0 support is in [upstream OpenOCD](${S.oocd}).`,
  },
  {
    term: 'Nix shell',
    def: 'A reproducible development environment described by a `shell.nix` file. The eCTF 2024 reference design used one to provide the compiler, Python, Poetry and an Analog Devices OpenOCD fork.',
  },
  {
    term: 'Poetry',
    def: 'A Python dependency and packaging tool. Used in eCTF 2024 for the `ectf_tools` package; replaced in 2025 by a plain virtual environment and pip.',
  },
  {
    term: 'uv',
    def: 'A Python package and project tool. In eCTF 2026 it is required host software: the MITRE tools run as `uvx ectf …` and the team’s `ectf26_design` secrets generator is run through `uvx` too.',
  },
];

const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: 'ESP32-C3 / S3 / C6 does not boot after flashing with offsets copied from an original-ESP32 project',
    area: 'ESP32 flashing',
    causes: `The ROM-fixed second-stage bootloader offset differs: \`0x1000\` on the original ESP32, \`0x0\` on the S3, C3 and C6 ([ROM caps, ESP32](${S.idfRom32}), [ROM caps, C3](${S.idfRomC3})). The image is intact but not where the ROM looks.`,
    fix: 'Let the ESP-IDF build system supply the offsets for the selected target instead of hard-coding them, or correct the bootloader offset for your chip. Check the offsets the build prints against the target you set.',
  },
  {
    symptom: 'Original ESP32 will not start, or will not enter download mode, once your circuit is attached',
    area: 'ESP32 hardware',
    causes: `A strapping pin (GPIO0, 2, 5, 12 or 15) is being pulled the wrong way at reset by your external circuit, or you are trying to drive an input-only pin (GPIO34–39) ([GPIO notes](${S.idfGpio})).`,
    fix: 'Disconnect the external circuit and confirm the bare board boots. Move the signal off the strapping pin, or make sure the pin is at its required level during reset. Check the strapping table in the chip’s datasheet for the required levels.',
  },
  {
    symptom: 'The Secure Boot V2 option cannot be enabled for an original ESP32',
    area: 'ESP32 security',
    causes: `Secure Boot V2 is available on the ESP32 only from chip revision v3.0 ([secure-boot-v2](${S.idfSb2})). Older revisions support only the V1 scheme.`,
    fix: 'Read the chip revision from the boot log or with Espressif’s esptool, and set the minimum chip revision in the project configuration accordingly. Practise on a v3.0+ part or on a newer family member, and remember eFuse changes are permanent.',
  },
  {
    symptom: 'eCTF 2024/2025 update tool reports no response from the MAX78000 board',
    area: 'MAX78000 flashing',
    causes: `The MITRE bootloader has not been installed, the board is not in update mode (a blinking blue LED), or the tool is pointed at the wrong serial port ([2025 bootloader page](${S.r25boot}), [2024 bootloader page](${S.r24boot})).`,
    fix: 'Install the provided bootloader first by copying it to the DAPLINK drive, confirm the LED indication the README describes, then re-run `ectf_update` (2024) or `python -m ectf25.utils.flash` (2025) with the correct port. Update mode is entered by resetting the board while holding SW1 (in 2024 also the breakout board’s Bootloader Button).',
  },
  {
    symptom:
      'Firmware that runs when programmed directly does nothing when installed through the eCTF 2024/2025 bootloader',
    area: 'MAX78000 build',
    causes: `The image was linked with the stock MSDK linker script, which uses flash from \`0x10000000\`. The competition layout puts the bootloader there and team firmware at \`0x1000E000\` ([firmware.ld](${S.y2025ld})).`,
    fix: 'Build inside the reference design’s project so its `firmware.ld` is used. Confirm by inspecting the ELF: the vector table should be at `0x1000E000` and no loadable section should fall below it.',
  },
  {
    symptom: 'After dropping `erase.act` on the DAPLINK drive, the eCTF update tool no longer works',
    area: 'MAX78000 flashing',
    causes: `\`erase.act\` mass-erases the target ([Feather README](${S.maxFthr})). In the 2024/2025 layout the bootloader lives in that flash, at \`0x10000000\`, so it has been erased along with your image.`,
    fix: 'Reinstall the MITRE bootloader as the year’s README describes, then flash your image through it again. Use mass erase only when you mean to return the board to blank.',
  },
  {
    symptom: 'The MAX78000FTHR shows a MAINTENANCE drive instead of DAPLINK',
    area: 'MAX78000 debug',
    causes: `SW5 was held while the board was plugged in, which starts the debug adapter’s own bootloader for updating adapter firmware ([Feather README](${S.maxFthr})). This is the MAX32625PICO adapter, not the MAX78000.`,
    fix: 'Unplug and reconnect without holding SW5. Do not copy target firmware to the MAINTENANCE drive; it expects debug-adapter firmware.',
  },
  {
    symptom: 'eCTF 2024 build or host tools fail with missing commands or wrong versions',
    area: 'MAX78000 build',
    causes: `The 2024 flow expects to run inside the repository’s Nix shell with dependencies installed by Poetry; the MSDK is pinned to \`v2023_06\` ([shell.nix](${S.y2024nix}), [pyproject.toml](${S.y2024py})). A system-wide toolchain or a different MSDK release is being picked up.`,
    fix: 'Enter the Nix shell from the repository root and install the Poetry environment as the README describes, then run the `ectf_build_*` commands from there. Do not mix in the 2025 Docker flow or its MSDK version.',
  },
  {
    symptom: 'eCTF 2025 `docker run` finishes but there is no `max78000.bin`',
    area: 'MAX78000 build',
    causes: `A volume mount or environment variable is missing or points at the wrong directory. The container expects the source at \`/decoder\`, secrets at \`/secrets\`, an output directory at \`/out\`, and \`DECODER_ID\` set ([2025 README](${S.y2025readme})).`,
    fix: 'Run the command from the `decoder` directory exactly as the README gives it, make sure the secrets file was generated first, and read the container’s build output for the first error rather than the last line.',
  },
  {
    symptom: 'eCTF 2026 firmware will not build with `arm-none-eabi-gcc`',
    area: 'MSPM0 build',
    causes: `The reference design’s Makefile, flags and linker script target TI Arm Clang (\`tiarmclang\`) with the MSPM0 SDK at a pinned tag ([Dockerfile](${S.y2026docker}), [Makefile](${S.y2026make})).`,
    fix: 'Build with `make docker` and the `docker run` command from the README so the pinned compiler and SDK are used. Porting to GCC is possible in principle (TI’s SDK supports it) but is a deliberate project, not a quick fix.',
  },
  {
    symptom: 'MSPM0L2228 firmware faults before `main` after porting from another Cortex-M part',
    area: 'MSPM0 build',
    causes: `Do not blame the RAM base first: on this part \`0x20000000\` (ECC-checked view) and \`0x20200000\` (unchecked view) are the same 32 KB ([datasheet Table 8-4](${S.tiDs})). Likelier causes: a RAM \`LENGTH\` copied from a bigger chip (anything over 32 KB puts the stack beyond the end of memory), flash linked at the old part’s base instead of \`0x6000\`, or — through the ECC-checked view — a read of RAM that was never written, whose check bits are not valid.`,
    fix: 'Take origin and length for every region from the 2026 reference `firmware.ld`. Check that the first word of your vector table is at most RAM origin + `0x8000`, and that the second word (reset handler) lies inside `0x6000`–`0x3A000`. If you choose the ECC view deliberately, read the SRAM section of the datasheet and TRM on initialising memory first.',
  },
  {
    symptom: 'OpenOCD cannot find `target/ti/mspm0.cfg` or does not recognise the MSPM0 flash',
    area: 'MSPM0 debug',
    causes: `MSPM0 support (the \`mspm0\` flash driver and target file) is in upstream OpenOCD ([driver](${S.oocdMspm0})) but newer than many packaged releases; the 2026 rules say the MSPM0L2228 needs the latest OpenOCD pre-release ([OpenOCD page](${S.r26openocd})).`,
    fix: 'Install the pre-release the rules page links, then start it with `-f interface/xds110.cfg -f target/ti/mspm0.cfg`. Check the 8 jumper wires between the XDS110 and the board against the silkscreen labels. Use OpenOCD for debugging; the documented way to load firmware is the eCTF bootloader.',
  },
  {
    symptom: 'No response from the eCTF 2026 reference HSM on the serial port',
    area: 'MSPM0 serial',
    causes: `The adapter is on the wrong UART or TX/RX are swapped, or the speed is not 115200. The reference design uses UART0 (PA10 TX / PA11 RX) for host control and UART1 (PA8 TX / PA9 RX) for HSM-to-HSM transfer ([simple_uart.h](${S.y2026uart}), [ti_msp_dl_config.h](${S.y2026dl})).`,
    fix: 'Confirm which interface the host tool expects, connect to that pair with TX to RX crossed, and set 115200 baud. For two boards talking over UART1, also make sure they share a ground. If the LED is flashing red the board is in the bootloader’s update mode, not running your firmware: run `uvx ectf hw <port> start` or reset without holding S2.',
  },
  {
    symptom: 'eCTF 2026: `uvx ectf hw <port> flash` gets no answer from the board',
    area: 'MSPM0 flashing',
    causes: `The insecure bootloader was never installed (design-phase boards ship without it), or the board is not in update mode ([bootloader page](${S.r26boot})).`,
    fix: 'Install `insecure.out` once with TI UniFlash over the XDS110 (device MSPM0L2228; erase setting “Erase MAIN and NONMAIN necessary sectors only”). Then hold S2 (PB21) while resetting: LED D1 (PB14) should flash red. Only then run `erase`, `flash`, `start`.',
  },
  {
    symptom: 'A debugger can no longer connect to an MSPM0 board after experimenting with boot configuration',
    area: 'MSPM0 debug',
    causes: `NONMAIN boot configuration can restrict or disable debug access and the SWD port, and can restrict mass erase and factory reset ([boot_config.h](${S.tiBootCfg})).`,
    fix: 'Recovery depends on the policy that was written: at SWD security level 1 a mass erase or factory reset over SWD may still be allowed (possibly with a 128-bit password); at level 2 the debug port is off entirely (TRM SLAU847F section 1.4.2). Prevention is the real fix: never write NONMAIN on a board you cannot afford to lose, and check the competition rules before changing it at all.',
  },
];

const refs: Reference[] = [
  {
    org: 'MITRE',
    title: 'eCTF reference designs 2016–2025 (mitre-cyber-academy organisation)',
    url: S.mcaRepos,
    note: 'The MITRE organisation for those years. github.com/ectf is an unrelated account.',
  },
  {
    org: 'MITRE',
    title: 'eCTF 2026 insecure example (ectfmitre organisation)',
    url: S.y2026,
    note: 'Hardware Security Module on the TI MSPM0L2228. Use the release branch; do not fork publicly.',
  },
  {
    org: 'MITRE',
    title: 'eCTF 2025 insecure example',
    url: S.y2025,
    note: 'Satellite TV System decoder on the MAX78000 (FTHR_RevA); Docker build.',
  },
  {
    org: 'MITRE',
    title: 'eCTF 2024 insecure example',
    url: S.y2024,
    note: 'MISC system (Application Processor and Components) on the MAX78000 (FTHR_RevA); Nix + Poetry build.',
  },
  { org: 'MITRE', title: 'eCTF 2024 breakout board design files', url: S.y2024breakout },
  {
    org: 'MITRE',
    title: 'eCTF 2023 insecure example',
    url: S.y2023,
    note: 'PARED car/fob on the TI TM4C123G LaunchPad.',
  },
  {
    org: 'MITRE',
    title: 'eCTF rules site (2026; 2024 and 2025 archived)',
    url: S.rules,
    note: 'The authority for requirements, hardware and procedures in those years.',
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
    note: 'The server refused the request (HTTP 403) when the fact sheet was checked.',
  },
  { org: 'Analog Devices', title: 'MSDK (Maxim Microcontrollers SDK) repository', url: S.msdk },
  {
    org: 'Analog Devices',
    title: 'MSDK: MAX78000 device header',
    url: S.maxHdr,
    note: 'Cores, memory bases and sizes, peripheral instances.',
  },
  { org: 'Analog Devices', title: 'MSDK: MAX78000 GCC linker script', url: S.maxLd },
  { org: 'Analog Devices', title: 'MSDK: FTHR_RevA board support package', url: S.maxBoardH },
  {
    org: 'Analog Devices',
    title: 'MaximAI_Documentation: MAX78000 Feather README',
    url: S.maxFthr,
    note: 'On-board MAX32625PICO debug adapter, DAPLINK drive, erase.act.',
  },
  {
    org: 'Analog Devices',
    title: 'MSDK User Guide (rendered)',
    url: N.msdkGuideSite,
    note: 'NOT load-tested; URL taken from the MSDK README.',
  },
  { org: 'Analog Devices', title: 'MSDK: MAX78000 AES driver header (key sizes)', url: S.maxAes },
  {
    org: 'Analog Devices',
    title: 'MAX78000 product page (datasheet, user guide)',
    url: N.max78000,
    note: 'NOT read: the server returned an empty reply. Needed for every MAX78000 item this course flags as unverified.',
  },
  { org: 'Texas Instruments', title: 'MSPM0 SDK repository', url: S.ti },
  {
    org: 'Texas Instruments',
    title: 'MSPM0 SDK: MSPM0L2228 linker command file',
    url: S.tiCmd,
    note: 'Flash at 0x0, SRAM linked at 0x20200000 (the unchecked view), NONMAIN addresses.',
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
    note: 'Memory map with the three SRAM views (Table 8-4), 32 MHz, security features.',
  },
  {
    org: 'Texas Instruments',
    title: 'MSPM0 L-series technical reference manual (SLAU847F)',
    url: S.tiTrm,
    note: 'NONMAIN, SWD security levels, BSL, static write protection (section 1.4).',
  },
  { org: 'Texas Instruments', title: 'MSPM0L2228 product page', url: S.tiProduct },
  {
    org: 'Texas Instruments',
    title: 'LP-MSPM0L2228 LaunchPad page',
    url: S.tiLp,
    note: 'Not the eCTF 2026 board; MITRE calls it “largely interchangeable” with the MSP-LITO-L2228.',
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
    note: 'Includes AR2023-005 / CVE-2023-35818 (EMFI, ESP32 v3.0/v3.1).',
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
    note: 'Core name (LX6), DC characteristics (Table 5-3), ADC ranges (Table 4-4).',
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
