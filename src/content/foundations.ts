// Foundations: orientation and a working Ubuntu-based bench.
// Lessons live in ./foundations/part1.js and part2.js, the lab in ./foundations/lab.js.
import part1 from './foundations/part1.ts';
import part2 from './foundations/part2.ts';
import lab from './foundations/lab.ts';
import type { Section } from '../core/types.ts';

const section: Section = {
  id: 'foundations',
  title: 'Foundations',
  track: 'foundations',
  requires: [],
  tagline:
    "How to learn the way engineers do, what to put on your bench, and a toolchain you've verified all the way from your editor to a running chip.",
  intro: `This section gets you ready to work. You'll see how the course measures what you can do, and which piece of
equipment answers which question. You'll pick up the Linux and build-tool knowledge that every later section
assumes. And you'll practise the habit that separates debugging from guessing: predict first, then measure.

The section ends with a lab. In it you install the toolchain, build your first firmware image and, if you have a
board, flash it and read its output. You can complete the whole section without hardware, and the app records which
kind of evidence you have.

One thing to know from the start: nothing in this course was run on physical hardware by its authors. The commands
and expected outputs come from vendor documentation, and from tests on a PC where that was possible. Each code
block says which.`,
  skills: [
    {
      id: 'fnd-learn-loop',
      name: 'Work in a predict, attempt, explain loop and keep a notebook entry someone else could reproduce',
      track: 'foundations',
    },
    {
      id: 'fnd-datasheet',
      name: 'Find absolute maximum ratings, recommended operating conditions and pin current limits in a datasheet and design to the right one',
      track: 'foundations',
    },
    {
      id: 'fnd-bench-plan',
      name: 'Choose bench equipment for a measurement and name the specification that matters',
      track: 'foundations',
    },
    {
      id: 'fnd-safety',
      name: 'Work safely on low-voltage circuits: power off to rewire, avoid shorts, handle ESD-sensitive parts',
      track: 'foundations',
    },
    {
      id: 'fnd-linux-serial',
      name: "Find a board's serial device on Ubuntu and fix enumeration, permission and port-conflict problems",
      track: 'foundations',
    },
    {
      id: 'fnd-toolchain',
      name: 'Explain a cross-compilation build and read a Makefile and a CMakeLists.txt',
      track: 'foundations',
    },
    { id: 'fnd-idf-install', name: 'Install ESP-IDF, then build, flash and monitor an example', track: 'foundations' },
    {
      id: 'fnd-git',
      name: 'Track a firmware project in Git and record exactly which source state was flashed',
      track: 'foundations',
    },
    {
      id: 'fnd-repro',
      name: 'Run a reproducible build in a container and isolate Python tooling in a virtual environment',
      track: 'foundations',
    },
    {
      id: 'fnd-serial-tools',
      name: 'Open, log and exit a serial console from a terminal program and from a Python script',
      track: 'foundations',
    },
    {
      id: 'fnd-multimeter',
      name: 'Measure voltage, continuity, resistance and current correctly with a multimeter',
      track: 'foundations',
    },
    {
      id: 'fnd-debug-method',
      name: 'Debug by observing, hypothesising, predicting and testing one change at a time',
      track: 'foundations',
    },
  ],
  lessons: [...part1, ...part2],
  labs: [lab],
  glossary: [
    {
      term: 'Absolute maximum ratings',
      def: "The datasheet table of stress limits (voltage, current, temperature). Go beyond them and the part may be permanently damaged. The part isn't guaranteed to operate *at* these limits either, so never treat them as design targets.",
    },
    {
      term: 'Recommended operating conditions',
      def: "The datasheet table that gives the range of supply voltage, temperature and so on within which the part's other specifications are guaranteed. This is the range you design inside.",
    },
    {
      term: 'Datasheet',
      def: "The manufacturer's specification for a part: its pinout, electrical limits, guaranteed behaviour and timing. It's the primary source for any number you design with.",
    },
    {
      term: 'Lab notebook',
      def: 'A running record of the goal, setup, prediction, observation and conclusion for each experiment. You write it as you work, so that you or someone else can reproduce the results.',
    },
    {
      term: 'Breadboard',
      def: 'A prototyping board that lets you build circuits without soldering. The holes in each short row are connected together inside the board. The long rails along the edges carry power, and they are sometimes split halfway along.',
    },
    {
      term: 'Multimeter',
      def: "A handheld instrument that measures voltage (across two points), resistance and continuity (with the circuit unpowered) and current (in series). It reports one averaged value, so it can't show you fast changes.",
    },
    {
      term: 'Continuity',
      def: "Whether two points are electrically joined by a very low resistance. A multimeter's continuity mode beeps when they are. Test it with the circuit unpowered.",
    },
    {
      term: 'Logic analyser',
      def: "An instrument that records several digital signals over time as samples of 0 or 1, and decodes protocols such as UART, I2C and SPI. Its sample rate must be several times the signal's bit rate.",
    },
    {
      term: 'Oscilloscope',
      def: "An instrument that records voltage against time. It shows you edge shape, noise, ringing and supply dips, which a logic analyser or multimeter can't.",
    },
    {
      term: 'Sample rate',
      def: 'How many measurements per second an instrument takes. If the rate is too low for the signal, the capture misleads you.',
    },
    {
      term: 'ESD',
      def: 'Electrostatic discharge: a sudden transfer of static charge, for example from your body to a pin. It can damage or weaken semiconductor parts without leaving any visible sign.',
    },
    {
      term: 'Short circuit',
      def: "A low-resistance connection you didn't intend, typically between a supply rail and ground, that lets a large current flow.",
    },
    {
      term: 'Charge-only cable',
      def: 'A USB cable that has power conductors but no data conductors. A board powers up through it, but the computer never sees the board.',
    },
    {
      term: 'Enumeration',
      def: 'The exchange in which a newly connected USB device tells the host what it is (vendor ID, product ID, descriptors), so that the host can attach a driver.',
    },
    {
      term: 'Device node',
      def: 'A special file under `/dev` that programs use to talk to a device driver. For example, `/dev/ttyUSB0` is the node for a USB serial bridge.',
    },
    {
      term: 'USB-to-UART bridge',
      def: 'A chip that converts between USB and the two-wire asynchronous serial (UART) signals of a microcontroller. The common families are CP210x, CH340 and FTDI.',
    },
    {
      term: 'CDC-ACM',
      def: 'The standard USB class for serial-like devices. Linux handles it with the `cdc_acm` driver and names the ports `/dev/ttyACM*`.',
    },
    {
      term: 'dialout',
      def: 'The Unix group that owns serial device nodes on Ubuntu and Debian. To open a serial port without root, you must be a member and you must have logged in since you were added.',
    },
    {
      term: 'udev',
      def: 'The Linux service that creates device nodes when hardware appears, and applies rules for their names, ownership and permissions.',
    },
    {
      term: 'Baud rate',
      def: 'The signalling rate of a serial link, in symbols per second. For a UART that means bits per second. Both ends must use the same rate.',
    },
    {
      term: 'Toolchain',
      def: 'The set of programs that turn source code into a binary for a target: the compiler, assembler and linker, plus utilities such as objcopy, objdump and a debugger.',
    },
    {
      term: 'Cross-compiler',
      def: 'A compiler that runs on one kind of machine (the host) and generates code for another (the target). For example, `arm-none-eabi-gcc` runs on a PC and produces Cortex-M code.',
    },
    {
      term: 'Linker script',
      def: 'A file that tells the linker which memory regions the target has, and where to place code and data in them.',
    },
    {
      term: 'ELF',
      def: "Executable and Linkable Format: the file the linker produces. It holds the program's code and data, plus the symbols, section tables and debug information that debuggers and analysis tools use.",
    },
    {
      term: 'Make',
      def: 'A build tool that follows rules written in a Makefile and reruns only the commands whose inputs are newer than their outputs.',
    },
    {
      term: 'CMake',
      def: 'A build-system generator. You describe the targets and sources in `CMakeLists.txt`, and it produces build files for Ninja or Make.',
    },
    {
      term: 'ESP-IDF',
      def: "Espressif's IoT Development Framework: the official SDK for ESP32-family chips. It contains the toolchains, a CMake-based build system, FreeRTOS, drivers and flashing tools.",
    },
    {
      term: 'PlatformIO',
      def: 'A cross-vendor build and package manager. It wraps SDKs such as ESP-IDF behind one command-line tool and one configuration file.',
    },
    {
      term: 'Bootloader',
      def: "Code that runs before the application. It initialises the chip, optionally checks or updates the firmware, and starts the application. Many chips also have a boot ROM that runs first and can't be changed.",
    },
    {
      term: 'Strapping pin',
      def: 'A pin whose level the chip samples at reset to select a boot option, such as entering the serial bootloader. A circuit attached to it can stop a board from booting or flashing.',
    },
    {
      term: 'Flashing',
      def: "Writing a firmware image into a microcontroller's non-volatile flash memory, either over a serial bootloader or through a debug probe.",
    },
    {
      term: 'Virtual environment',
      def: "A private directory of Python packages for one project, created with `python3 -m venv`. It keeps the project's dependencies from interfering with the system's Python.",
    },
    {
      term: 'Container',
      def: 'An isolated process with its own file system image. In this course you use one so that every machine builds firmware with identical tool versions. Docker is the common implementation.',
    },
    {
      term: 'Commit',
      def: "A recorded snapshot of a Git repository's tracked files, identified by a hash. When you tag the commit you flashed, you tie a device to its exact source.",
    },
    {
      term: 'JTAG and SWD',
      def: "Debug interfaces built into microcontrollers. Through a debug probe, they let you halt the CPU, read and write memory and registers, and program flash. SWD is Arm's two-wire alternative to JTAG.",
    },
    {
      term: 'Debug probe',
      def: "An adapter that sits between a computer's USB port and a chip's JTAG or SWD pins. Many development boards have one built in.",
    },
  ],
  troubleshooting: [
    {
      area: 'Serial',
      symptom: 'You get "Permission denied" when opening /dev/ttyUSB0 or /dev/ttyACM0',
      causes:
        'The device node is owned by `root:dialout` and gives no access to other users, and your login session is not in `dialout`.',
      fix: 'Run `sudo usermod -aG dialout "$USER"`, then log out and back in. Confirm it worked with `id -nG`. Do not work around the problem with `sudo` or `chmod 666`.',
    },
    {
      area: 'Serial',
      symptom: 'The board powers up, but no serial port appears and lsusb shows nothing new',
      causes:
        'There are four usual suspects. 1. A charge-only USB cable. 2. A damaged cable or connector. 3. In a VM or WSL, a device that is still attached to the host. 4. A faulty USB hub.',
      fix: 'Watch `sudo dmesg -w` while you plug the board in. If no new lines appear, the problem is electrical or in the passthrough. Change the cable first, then the port, then check that the device is attached to the VM or WSL.',
    },
    {
      area: 'Serial',
      symptom: 'ttyUSB0 appears, then disappears about a second later',
      causes:
        '`brltty` (a Braille display driver) claims CH340 and CP210x bridge chips on some Ubuntu releases. In dmesg you will see "now disconnected from ttyUSB0" near a line that names brltty.',
      fix: 'If you do not use a Braille display, run `sudo apt remove brltty`, then replug the board.',
    },
    {
      area: 'Serial',
      symptom: 'The port is busy for a few seconds after you plug in, or stray characters reach the board at boot',
      causes: 'ModemManager opens each new serial port and sends modem AT commands to probe it.',
      fix: 'You have three options. Wait and retry. Or, if you have no mobile-broadband modem, run `sudo systemctl disable --now ModemManager`. Or add a udev rule that sets `ENV{ID_MM_DEVICE_IGNORE}="1"` for the board\'s USB IDs.',
    },
    {
      area: 'Serial',
      symptom: 'The serial output has missing characters or arrives in fragments, and no error is reported',
      causes:
        'Two programs have the same port open (a forgotten `screen` session, a second monitor, an IDE serial panel), and each one receives part of the data.',
      fix: 'Find them with `sudo fuser -v /dev/ttyUSB0`, and close all but one.',
    },
    {
      area: 'Serial',
      symptom: 'The serial monitor shows a continuous stream of unreadable characters',
      causes:
        "There are three possibilities. 1. The terminal's baud rate differs from the firmware's. 2. The serial format is wrong. 3. On ESP32 boards, the crystal frequency setting does not match the board, which scales every baud rate.",
      fix: "Set the terminal to the firmware's rate (115200 8N1 for the ESP-IDF defaults). Better, use `idf.py monitor`, which reads the project's setting. If that does not fix it, check the crystal frequency option against the board's documentation.",
    },
    {
      area: 'Serial',
      symptom: 'You are stuck inside a serial terminal, and Ctrl+C does nothing',
      causes: 'Terminal programs pass Ctrl+C through to the device, so it never reaches the terminal program itself.',
      fix: 'Each program has its own exit keys. `idf.py monitor`: Ctrl+]. picocom: Ctrl+A then Ctrl+X. minicom: Ctrl+A then X. screen: Ctrl+A then K, then y.',
    },
    {
      area: 'Serial',
      symptom: 'The port name changes between ttyUSB0 and ttyUSB1',
      causes:
        'The numbers are assigned in order of arrival, and an old node stays reserved while a program still holds it open.',
      fix: 'Close the programs that are holding the old port. If you want a permanent name, add a udev rule with `SYMLINK+="name"` that matches the board\'s vendor and product IDs.',
    },
    {
      area: 'Flashing',
      symptom:
        'Flashing prints a row of dots, then "Failed to connect to ESP32" (the detail after it varies with the esptool version: "No serial data received", or "Timed out waiting for packet header" in older releases)',
      causes:
        'The chip did not enter its ROM serial bootloader. That happens when the DTR/RTS auto-reset circuit is absent or mistimed, when the boot-mode strapping pin (GPIO0 on ESP32 and ESP32-S3, GPIO9 on ESP32-C3 and C6) or EN is loaded by an external circuit, or when a hub or VM delays the control signals.',
      fix: 'Hold BOOT, start flashing, and release the button when writing begins. Remove any circuits from the strapping pins. Connect the board directly to the computer instead of through a hub.',
    },
    {
      area: 'Flashing',
      symptom: 'Flashing starts, then fails partway through with a disconnect or timeout',
      causes:
        'There are four usual causes. 1. A marginal cable or hub. 2. In a VM, the board re-enumerated and went back to the host. 3. A baud rate too high for the link. 4. A dip in the supply.',
      fix: 'Use a short cable you know is good, plugged directly into the computer. Lower the flashing baud rate with `idf.py -b 115200 flash`. In a VM, add a USB filter that covers the board in all its modes.',
    },
    {
      area: 'Flashing',
      symptom:
        'Flashing stops straight after connecting, with a fatal error saying the chip is a different type from the one expected',
      causes:
        'The project was built for a different target chip from the one on the board. The flashing tool reads the chip type first, and it refuses to write an image made for another chip.',
      fix: 'Note the chip type the tool reports. Run `idf.py set-target <chip>` with the matching name (this rebuilds the configuration), then build and flash again.',
    },
    {
      area: 'Flashing',
      symptom: 'The board behaves as if the old firmware is still running',
      causes:
        'There are three possibilities. 1. The flash step failed and you did not notice. 2. The build was stale: a changed header or configuration did not trigger recompilation. 3. You flashed a different board or port.',
      fix: 'Change a printed message, rebuild, flash, and look for the new message. If it does not appear, read the flash output for errors, check the port, and do a clean build (`idf.py fullclean` or `make clean`).',
    },
    {
      area: 'Installation',
      symptom: 'The shell says "idf.py: command not found"',
      causes: 'The ESP-IDF environment is activated per terminal, and this terminal has not been activated.',
      fix: 'Run the activation command for your install. That is the `source` line printed by `eim`, or `. $HOME/esp/esp-idf/export.sh` for the legacy method.',
    },
    {
      area: 'Installation',
      symptom: 'idf.py reports missing Python packages or an unsuitable Python environment',
      causes:
        'There are three possibilities. Another virtual environment or conda is active, so the wrong interpreter runs. Or the ESP-IDF install was interrupted. Or ESP-IDF was updated and its installer was not rerun.',
      fix: 'Deactivate the other environments, open a new terminal, and activate only ESP-IDF. If you still need to, rerun `./install.sh` (legacy) or `eim install`.',
    },
    {
      area: 'Installation',
      symptom: 'pip stops with "error: externally-managed-environment"',
      causes: 'Ubuntu protects the system Python from pip installs, because system tools depend on its packages.',
      fix: 'Create and activate a virtual environment for the project (`python3 -m venv .venv`, then `. .venv/bin/activate`), and install there.',
    },
    {
      area: 'Installation',
      symptom:
        "Python reports ModuleNotFoundError: No module named 'serial', or says `serial` has no attribute `Serial`",
      causes:
        'Either pyserial is not installed in the active environment, or an unrelated package named `serial` was installed in its place.',
      fix: 'In the virtual environment, run `python -m pip uninstall serial`, then `python -m pip install pyserial`.',
    },
    {
      area: 'Setup',
      symptom: "cmake or ninja is not found, or CMake is older than the project's minimum",
      causes:
        'Either the host prerequisites are not installed, or the package your distribution ships is too old for this SDK version.',
      fix: 'Run `sudo apt-get install cmake ninja-build`, then compare `cmake --version` with the minimum the project asks for (3.22 for ESP-IDF v6.1 examples; Ubuntu 22.04 and 24.04 both meet it). On Linux, the ESP-IDF install script does not download CMake or Ninja unless you ask it to. So on an older distribution, run `python3 $IDF_PATH/tools/idf_tools.py install cmake ninja` (legacy route), source `export.sh` again, then check `which cmake`.',
    },
    {
      area: 'Setup',
      symptom: 'Make stops with "Makefile: *** missing separator. Stop."',
      causes: 'A command line in the Makefile begins with spaces where Make requires a TAB character.',
      fix: 'Replace the leading spaces with one TAB. Then configure your editor so it does not expand tabs in Makefiles.',
    },
    {
      area: 'Setup',
      symptom: 'The build fails with errors about permission on files in the build directory',
      causes: 'A previous build or flash was run with `sudo`, and it left root-owned files behind.',
      fix: 'Delete the build directory once with `sudo rm -rf build`, then build as your normal user. Also fix the underlying permission problem that made you use sudo (usually the dialout group).',
    },
    {
      area: 'Setup',
      symptom: 'Inside a Docker container, the serial device is missing or stops working after the board resets',
      causes:
        'The container only has the device nodes you passed with `--device`, as they existed when it started. A device that re-enumerates is not updated inside it. The user inside the container may also lack access to the node.',
      fix: "You have three options. Restart the container after replugging. Add the device's group with `--group-add`. Or build in the container and flash from the host.",
    },
    {
      area: 'Setup',
      symptom: 'An ESP-IDF legacy build fails on missing files under components/',
      causes: 'The repository was cloned without `--recursive`, so its submodules are empty.',
      fix: 'In the ESP-IDF directory, run `git submodule update --init --recursive`.',
    },
    {
      area: 'Setup',
      symptom: 'OpenOCD cannot open the debug probe, although lsusb lists it',
      causes:
        'Raw USB devices are root-only by default, and the udev rules that grant access to debug probes are not installed.',
      fix: 'Install the udev rules file that ships with OpenOCD or comes from the probe vendor into `/etc/udev/rules.d/`. Reload the rules with `sudo udevadm control --reload-rules`, and replug the probe. The Debugging section covers this.',
    },
  ],
  refs: [
    {
      org: 'Espressif',
      title: 'ESP-IDF Get Started: Linux setup with the Installation Manager (v6.1 source)',
      url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/get-started/linux-setup.rst',
    },
    {
      org: 'Espressif',
      title: 'ESP-IDF Get Started: legacy Linux and macOS setup (v6.1 source)',
      url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/get-started/linux-macos-setup-legacy.rst',
    },
    {
      org: 'Espressif',
      title: 'ESP-IDF Get Started: build, flash and monitor a project (v6.1 source)',
      url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/get-started/start-project.rst',
    },
    {
      org: 'Espressif',
      title: 'ESP-IDF: Establish serial connection (v6.1 source)',
      url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/get-started/establish-serial-connection.rst',
    },
    {
      org: 'Espressif',
      title: 'ESP-IDF Docker image guide (v6.1 source)',
      url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-guides/tools/idf-docker-image.rst',
    },
    {
      org: 'Espressif',
      title: 'ESP-IDF Programming Guide (rendered)',
      url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/',
      note: 'The URL loads. "stable" rendered v6.1.1 when it was checked.',
    },
    {
      org: 'Espressif',
      title: 'ESP32 Series Datasheet',
      url: 'https://www.espressif.com/sites/default/files/documentation/esp32_datasheet_en.pdf',
      note: 'The URL loads (it redirects to documentation.espressif.com). This is the source for electrical limits (v5.3: section 5, Tables 5-1 to 5-3). The Foundations lessons leave finding them to you.',
    },
    {
      org: 'PlatformIO',
      title: 'PlatformIO documentation',
      url: 'https://docs.platformio.org/',
      note: 'This is a candidate URL. It has not been load-tested. Source repository: github.com/platformio/platformio-docs.',
    },
    { org: 'Git', title: 'Pro Git, 2nd edition', url: 'https://git-scm.com/book/en/v2' },
    { org: 'Docker', title: 'Docker documentation', url: 'https://docs.docker.com/' },
    { org: 'GNU', title: 'GNU Make manual', url: 'https://www.gnu.org/software/make/manual/' },
    { org: 'Kitware', title: 'CMake reference documentation', url: 'https://cmake.org/cmake/help/latest/' },
    { org: 'pySerial', title: 'pySerial documentation', url: 'https://pyserial.readthedocs.io/' },
    {
      org: 'sigrok',
      title: 'sigrok and PulseView',
      url: 'https://sigrok.org/wiki/Main_Page',
      note: 'This is a candidate URL. It has not been load-tested. Source: github.com/sigrokproject.',
    },
    { org: 'OpenOCD', title: 'OpenOCD source repository', url: 'https://github.com/openocd-org/openocd' },
    {
      org: 'NSA',
      title: 'Ghidra software reverse engineering suite',
      url: 'https://github.com/NationalSecurityAgency/ghidra',
    },
    { org: 'Antmicro', title: 'Renode', url: 'https://github.com/renode/renode' },
    {
      org: 'Microsoft',
      title: 'Connect USB devices to WSL',
      url: 'https://learn.microsoft.com/en-us/windows/wsl/connect-usb',
    },
    {
      org: 'MITRE',
      title: 'eCTF 2024 insecure example (MAX78000FTHR; Nix and Poetry build)',
      url: 'https://github.com/mitre-cyber-academy/2024-ectf-insecure-example',
    },
    {
      org: 'MITRE',
      title: 'eCTF 2025 insecure example (MAX78000FTHR; Docker build)',
      url: 'https://github.com/mitre-cyber-academy/2025-ectf-insecure-example',
    },
    {
      org: 'MITRE',
      title: 'eCTF 2026 insecure example (MSPM0L2228; Docker and TI Arm Clang)',
      url: 'https://github.com/ectfmitre/2026-ectf-insecure-example',
      note: 'The repository proves which microcontroller is used. The board itself is named in the 2026 rules (next entry).',
    },
    {
      org: 'MITRE',
      title: 'eCTF 2026 rules: the MSPM0L2228 board (MSP-LITO-L2228), connecting the XDS110 debugger',
      url: 'https://rules.ectf.mitre.org/2026/getting_started/mspm0l2228.html',
      note: 'The 2026 board is custom and is not sold. The rules describe the LP-MSPM0L2228 LaunchPad as largely interchangeable.',
    },
    {
      org: 'Texas Instruments',
      title: 'LP-MSPM0L2228 LaunchPad product page',
      url: 'https://www.ti.com/tool/LP-MSPM0L2228',
    },
    { org: 'Texas Instruments', title: 'MSPM0 SDK', url: 'https://github.com/TexasInstruments/mspm0-sdk' },
    { org: 'Analog Devices', title: 'MSDK (MAX78000 SDK)', url: 'https://github.com/analogdevicesinc/msdk' },
  ],
};
export default section;
