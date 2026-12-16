// ESP32 section, part 1: lessons, shared skills, glossary, troubleshooting, references.
// ESP-IDF listings: every complete program (a listing with app_main) is `idf-built`: compiled and linked for
// the esp32 target with ESP-IDF v6.1 by tools/idf-check. Fragments are `idf-checked`: compiled inside a scratch
// component against the v6.1 headers. Nothing here was run on a board.
import type { GlossaryTerm, Lesson, Reference, Skill, TroubleshootingEntry } from '../../core/types.ts';
import type { SectionPart } from '../part.ts';

const R = String.raw;

const skills: Skill[] = [
  { id: 'esp-choose-chip', name: 'Choose an ESP32 variant and module for a set of requirements', track: 'programming' },
  {
    id: 'esp-pin-plan',
    name: 'Plan a pin assignment that avoids strapping, flash and input-only pins',
    track: 'programming',
  },
  { id: 'esp-idf-project', name: 'Create, configure and build an ESP-IDF project with idf.py', track: 'programming' },
  {
    id: 'esp-flash-layout',
    name: 'Explain what is written to which flash offset and read a partition table',
    track: 'programming',
  },
  {
    id: 'esp-build-flash',
    name: 'Flash a board with idf.py or esptool and enter download mode by hand',
    track: 'programming',
  },
  {
    id: 'esp-arduino-map',
    name: 'Translate an Arduino sketch into the ESP-IDF calls underneath it',
    track: 'programming',
  },
  {
    id: 'esp-error-handling',
    name: 'Handle esp_err_t results deliberately instead of ignoring or aborting',
    track: 'programming',
  },
  { id: 'esp-logging', name: 'Use ESP_LOGx levels and tags to trace firmware behaviour', track: 'programming' },
  { id: 'esp-gpio-config', name: 'Configure GPIO inputs and outputs with gpio_config_t', track: 'programming' },
  { id: 'esp-gpio-isr', name: 'Write a GPIO interrupt handler that defers work to a task', track: 'programming' },
  { id: 'esp-adc-read', name: 'Read a calibrated voltage with the ADC oneshot driver', track: 'programming' },
  { id: 'esp-ledc-pwm', name: 'Generate PWM with LEDC and choose frequency and resolution', track: 'programming' },
  { id: 'esp-timer', name: 'Schedule periodic work with gptimer or esp_timer', track: 'programming' },
  { id: 'esp-uart', name: 'Set up a second UART and exchange bytes with another device', track: 'programming' },
  { id: 'esp-i2c', name: 'Probe an I2C bus and read a device register with the master driver', track: 'programming' },
  { id: 'esp-spi', name: 'Configure an SPI bus and device and run a transaction', track: 'programming' },
  {
    id: 'esp-freertos-tasks',
    name: 'Create FreeRTOS tasks with sensible stack sizes and priorities',
    track: 'programming',
  },
  {
    id: 'esp-freertos-sync',
    name: 'Pass data between tasks with queues and protect shared state with a mutex',
    track: 'programming',
  },
  { id: 'esp-wdt', name: 'Configure the task watchdog and diagnose a watchdog reset', track: 'programming' },
  { id: 'esp-nvs', name: 'Store and retrieve settings in NVS', track: 'programming' },
  {
    id: 'esp-wifi-sta',
    name: 'Connect to Wi-Fi in station mode with event handlers and reconnection',
    track: 'programming',
  },
  {
    id: 'esp-ble-gatt',
    name: 'Describe a BLE peripheral in terms of services and characteristics',
    track: 'programming',
  },
  {
    id: 'esp-panic-decode',
    name: 'Decode a panic backtrace and a reset reason from the serial log',
    track: 'programming',
  },
  { id: 'esp-size', name: 'Analyse firmware size and fit an application into its partition', track: 'programming' },
];

const lessons: Lesson[] = [];

// ───────────────────────────────────────────────────────────── 1. Architecture and variants
lessons.push({
  id: 'esp-l-arch',
  title: 'ESP32 architecture, variants and pins',
  minutes: 40,
  summary: `We'll look at what's inside the metal can, how the family members differ, and which pins will cause you trouble.`,
  skills: ['esp-choose-chip', 'esp-pin-plan'],
  blocks: [
    `## Why pin choice depends on the chip

When someone says "an ESP32", they might mean a chip, a module that carries the chip, or a dev board that carries the module. On top of that, the chip family has several members with different CPUs and radios. In this lesson we'll go through what each level contains, how the family members differ, where the memory regions are, and which pins are restricted.

The pin restrictions deserve the most attention, because they're facts about the chip that no compiler checks. Some pins are sampled at reset to decide how the chip boots. Some pins have no output driver and no pull resistors at all. So choosing pins is a design step, and you do it before you write code.

Here's an example of what goes wrong. Take a classic ESP32 dev board with a push button from GPIO12 to ground with a 10 kΩ pull-up to 3.3 V, and a light sensor on GPIO35 that relies on the internal pull-up. The board never starts the program. With the button removed it boots, but the sensor input reads noise.

The C code is correct in both cases. Both faults come from the two pin choices, and by the end of the lesson you'll be able to say exactly why.`,

    `## Chip, module and dev board: three things with one name

Three different things are all called "an ESP32":

| Level | What it is | Example | What it adds |
|---|---|---|---|
| Chip (SoC) | The silicon in a QFN package | ESP32, ESP32-S3, ESP32-C3 | CPU, RAM, ROM, radio, peripherals. **No program flash** on most variants |
| Module | A small PCB under a metal shield | ESP32-WROOM-32E, ESP32-S3-WROOM-1 | SPI flash, crystal, antenna and matching, RF certification |
| Dev board | A module on a larger PCB | ESP32-DevKitC, ESP32-S3-DevKitC-1 | USB connector, 3.3 V regulator, BOOT and EN buttons, auto-reset circuit, pin headers |

Each level explains something you'll run into. The module is why some chip pins aren't available to you: the flash chip inside the can is wired to them. The dev board is why flashing works without you touching any buttons: a small circuit lets the PC pull the reset and boot pins through the USB-UART chip's control lines.

Which USB-UART chip does your board have, which pin drives its LED, and which button is the boot button? To find out, read the board's schematic or user guide. These are properties of the board, not of the ESP32, and they differ between vendors.`,

    {
      t: 'widget',
      name: 'mcu-block-diagram',
      props: { platform: 'esp32' },
      caption: `Click through the blocks of an ESP32. Look for the program flash: it sits outside the chip, behind a cache.`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'You have a new ESP32 dev board and want to blink its on-board LED. Where do you find out which GPIO drives that LED?',
          kind: 'concept',
          choices: [
            {
              t: 'In the board schematic or user guide',
              ok: true,
              why: `The LED is placed by whoever designed the board, so only that board's own documents say which pin it hangs on.`,
            },
            {
              t: 'In the pin table of the ESP32 chip datasheet',
              why: `The chip datasheet describes the silicon. It can't know what a particular vendor later soldered to each pin.`,
            },
            {
              t: 'In the datasheet of the WROOM module on the board',
              why: `The module datasheet covers what sits under the shield (flash, crystal, antenna). Parts on the larger PCB around it are outside its scope.`,
            },
          ],
        },
      ],
    },

    `## How the family members differ

Espressif reuses the name ESP32 for chips with different CPUs. These are the differences that matter when you choose one:

| Chip | CPU | Cores | Max CPU clock | Radio | USB |
|---|---|---|---|---|---|
| ESP32 | Xtensa LX6 | 2 | 240 MHz | Wi-Fi + Bluetooth | none (external USB-UART chip) |
| ESP32-S3 | Xtensa LX7 | 2 | 240 MHz | Wi-Fi + Bluetooth LE | USB OTG and USB Serial/JTAG |
| ESP32-C3 | RISC-V | 1 | 160 MHz | Wi-Fi + Bluetooth LE | USB Serial/JTAG |
| ESP32-C6 | RISC-V | 1 | 160 MHz | Wi-Fi + Bluetooth LE + IEEE 802.15.4 | USB Serial/JTAG |

You'll meet two more: the ESP32-S2 (single-core Xtensa, Wi-Fi only, USB OTG) and the ESP32-H2 (RISC-V, Bluetooth LE and 802.15.4, no Wi-Fi). Confirm the details for those in their datasheets before you design with them.

Here's what the table means in practice:

- **Xtensa vs RISC-V** is the CPU architecture. It changes the toolchain (LX6 and LX7 are two generations of the Xtensa core and share one), the register names you see in a crash dump, and the interrupt architecture. Your C source for the ESP-IDF drivers is the same either way.
- **Two cores** means two tasks really do run at the same instant. Bugs that stay hidden on a single core show up.
- **USB Serial/JTAG** is a fixed-function block that gives you a serial console, flashing and JTAG debugging over one USB cable with no extra chip. Its D+/D- pins are fixed: GPIO19/18 on the C3, GPIO20/19 on the S3, GPIO13/12 on the C6. If you use those pins as GPIO, you disconnect it.
- Only the original ESP32 has Bluetooth Classic as well as LE.`,

    {
      t: 'widget',
      name: 'platform-compare',
      caption: `Compare the ESP32 with the two eCTF microcontrollers you'll use later in the course.`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'You flash and monitor an ESP32-S3 board through its built-in USB Serial/JTAG port. Your new firmware configures GPIO19 and GPIO20 as LED outputs. What do you expect once it runs?',
          kind: 'arch',
          choices: [
            {
              t: 'The USB console and USB flashing stop working',
              ok: true,
              why: `GPIO20/19 are the S3's fixed USB D+/D- pins. Using them as GPIO disconnects the USB Serial/JTAG block, so the port you were working through disappears.`,
            },
            {
              t: 'Both work, because the pins are shared through the GPIO matrix',
              why: `The USB Serial/JTAG pins are fixed, and a pad can do only one job at a time. Taking it for an LED takes it away from USB.`,
            },
            {
              t: 'The build fails, because those pins are reserved',
              why: `The compiler doesn't know how your board uses its pins. A pin conflict like this only shows up on the hardware, at run time.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'safe',
      md: `**Know your way back in before you take over the USB pins.** If firmware repurposes the USB Serial/JTAG pins, the port you flash through goes away as soon as it runs. Before you flash such code, check in the board's user guide how to force download mode by hand with the BOOT and EN buttons, and try it once while the board still works. Then a mistake costs you a manual reflash, not a board you can't reach.`,
    },

    `## Which pins are restricted on the original ESP32

These rules are for the ESP32 (for example in an ESP32-WROOM-32E module). Other family members have different lists.

| Pins | Restriction | Why |
|---|---|---|
| GPIO0, 2, 5, 12, 15 | **Strapping pins** | Sampled at reset to choose boot mode, flash voltage and boot log behaviour |
| GPIO6 to 11 | Do not use | Wired to the module's SPI flash |
| GPIO16, 17 | Unavailable on modules with PSRAM | Used for the PSRAM chip |
| GPIO34 to 39 | **Input only**, no internal pull-up or pull-down | These pads have no output driver and no pull resistors |
| GPIO12 to 15 | JTAG | Free unless you attach a JTAG debugger |
| ADC2 pins | Not usable for ADC while Wi-Fi is on | Wi-Fi uses ADC2; use ADC1 (GPIO32 to 39) |
| GPIO1, 3 | UART0 TX/RX | The console and flashing port on most dev boards |

The first row needs explaining. A **strapping pin** is a pin the chip reads once, at reset, to decide how to start up. After boot it's an ordinary GPIO. The danger is what your circuit does to it **during reset**.

Two of them matter most. GPIO0 held low at reset puts the chip in download mode, where it waits for a flashing tool instead of running your program. GPIO12 (MTDI) selects the flash supply voltage: on a module with 3.3 V flash, pulling it high at reset selects 1.8 V, the flash can't be read, and boot fails. The full strapping table is in the datasheet's "Strapping pins" section.

Now we can explain both faults in the example at the start of this lesson. The 10 kΩ pull-up on GPIO12 held it high at reset, so the chip chose the wrong flash voltage and never booted. And GPIO35 has no internal pull-up to enable, so the sensor input floated.`,

    {
      t: 'figure',
      caption: `Why the GPIO12 fault can't be fixed in code: the strapping level is read as the chip leaves reset, long before app_main can touch the pin. The time axis is illustrative, not to scale.`,
      svg: `<svg viewBox="0 0 680 260" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <rect x="250" y="30" width="50" height="115" fill="var(--warn)" opacity="0.25"/>
  <text x="275" y="22" text-anchor="middle" fill="currentColor">straps sampled</text>
  <text x="10" y="64" fill="currentColor">EN</text>
  <path d="M120 75 H250 V45 H660" fill="none" stroke="currentColor" stroke-width="2"/>
  <text x="10" y="130" fill="currentColor">GPIO12</text>
  <path d="M120 125 H660" fill="none" stroke="var(--sig2)" stroke-width="2"/>
  <text x="500" y="113" text-anchor="middle" fill="var(--muted)">held high by the 10 kΩ pull-up</text>
  <line x1="420" y1="30" x2="420" y2="170" stroke="var(--muted)" stroke-dasharray="5 4"/>
  <text x="185" y="192" text-anchor="middle" fill="currentColor">in reset</text>
  <text x="335" y="192" text-anchor="middle" fill="currentColor">ROM, bootloader</text>
  <text x="540" y="192" text-anchor="middle" fill="currentColor">app_main runs</text>
  <text x="340" y="235" text-anchor="middle" fill="var(--muted)">Code in app_main can change the pin, but the boot choice is already made.</text>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'A classic ESP32 board with 3.3 V flash boots fine on its own but not with an add-on board plugged in. The add-on drives GPIO12 high from the moment power is applied. Which change fixes it and keeps the add-on?',
          kind: 'circuit',
          choices: [
            {
              t: 'Move that add-on signal to a non-strapping GPIO',
              ok: true,
              why: `The problem is the level on GPIO12 at reset. Moving the signal to a pin that isn't sampled at reset removes it, and the add-on keeps working on the new pin.`,
            },
            {
              t: 'Enable the internal pull-down on GPIO12 in app_main',
              why: `app_main runs after the strapping pins have been read, and with the wrong flash voltage the application never starts anyway. Code can't reach back to the moment of reset.`,
            },
            {
              t: 'Add a delay at the start of app_main before using GPIO12',
              why: `A delay in the application changes nothing about the level the ROM saw at reset, and the application isn't reached when the flash can't be read.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'safe',
      md: `**Check each new connection against the restriction table before you power it.** A wrong level on a strapping pin usually only stops the board from booting. If a board stops booting right after you add a circuit, disconnect the new parts and try again before you suspect the chip.

Voltage is a different kind of risk. The ESP32 datasheet makes no 5 V tolerance statement and limits an input to VDD + 0.3 V, which is 3.6 V on a 3.3 V supply. So before you connect a signal from another board, measure its high level with a multimeter, and divide it down or level-shift it if it is above that limit.`,
    },

    {
      t: 'callout',
      kind: 'hw',
      md: `**The ESP32-S3 is different.** Its strapping pins are GPIO0, GPIO3, GPIO45 and GPIO46. Its flash occupies a different pin range (and more pins with octal flash/PSRAM modules), and it has no input-only pins. Don't carry the ESP32 list across: open the S3 datasheet's pin overview and the module datasheet for the module you actually have.`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      md: `**Using GPIO6 to 11 because the header exposes them.** Some ESP32 dev boards bring the flash pins out to the headers, which makes them look available. They aren't. Driving them corrupts flash access, and the usual result is an immediate crash or a reset loop the moment \`gpio_config()\` runs. If a pin is labelled CLK, CMD, SD0 to SD3 or D0 to D3, leave it alone.`,
    },

    `## Where the memory is

The ESP32's address space is fixed by the hardware. A few ranges are worth learning to recognise on sight, because they appear in every crash dump:

| Range | Region | What lives there |
|---|---|---|
| \`0x3F400000–0x3F800000\` | DROM | Read-only data in flash, seen through the cache |
| \`0x3FFAE000–0x40000000\` | DRAM | Globals, heap, task stacks |
| \`0x40000000–0x40070000\` | Mask ROM | First-stage bootloader and ROM functions |
| \`0x40080000–0x400AA000\` | IRAM | Code copied into RAM (interrupt handlers, flash drivers) |
| \`0x400D0000–0x40400000\` | IROM | Your application code, executed from flash through the cache |

One thing in this table is easy to miss: code in IROM is not in RAM. The CPU fetches it from the external flash chip through a cache. Keep that in mind, because it's the reason interrupt handlers need special treatment later.`,

    {
      t: 'widget',
      name: 'memory-map',
      props: { platform: 'esp32' },
      caption: `Explore the ESP32 address space, then try the "where does this address live?" questions.`,
    },

    {
      t: 'worked',
      title: 'Placing three crash-dump addresses on the memory map',
      problem: `A classic ESP32 crashes. The dump gives three addresses: the program counter \`PC = 0x40081F20\`, the stack pointer \`SP = 0x3FFB4E10\`, and the address the code was trying to write to, \`0x3F4012A8\`. Use the memory map table to place each one, and say what the three together suggest.`,
      steps: [
        {
          ask: 'Which region holds the PC, 0x40081F20?',
          md: `IRAM runs from \`0x40080000\` to \`0x400AA000\`, and \`0x40081F20\` is between them. So the CPU was executing code that had been copied into RAM, the kind used for interrupt handlers and flash drivers. It isn't ordinary application code (that would start with \`0x400D\` or higher).`,
        },
        {
          ask: 'Is the stack pointer, 0x3FFB4E10, somewhere a stack can be?',
          md: `DRAM runs from \`0x3FFAE000\` to \`0x40000000\`, and \`0x3FFB4E10\` is inside it. Task stacks live in DRAM, so the stack pointer looks healthy. A stack pointer outside DRAM would point to a corrupted stack instead.`,
        },
        {
          ask: 'Which region does the write address, 0x3F4012A8, fall in?',
          md: `DROM runs from \`0x3F400000\` to \`0x3F800000\`, so \`0x3F4012A8\` is read-only data in flash, seen through the cache. A write there can't succeed.`,
        },
        {
          ask: 'What do the three answers tell you together?',
          md: `Code running from IRAM, with a sane stack, tried to write into constant data that lives in flash. That points you at a pointer to read-only data (for example a string constant) being used as if it were a writable buffer.`,
        },
      ],
      takeaway: `Each address narrows the search by naming a region: IRAM code, a DRAM stack, a DROM write. Learn the leading hex digits of each range (\`0x3F4\`, \`0x3FF\`, \`0x4008\`, \`0x400D\`) and you can place most crash addresses without looking them up.`,
    },

    {
      t: 'predict',
      q: 'You need a push button that uses the **internal** pull-up on a classic ESP32 module with Wi-Fi running. Which pin is the safest choice?',
      choices: [
        {
          t: 'GPIO34',
          why: `GPIO34 to 39 are input-only and have no internal pull resistors. There's no internal pull-up to enable, so the pin would float whenever the button is open.`,
        },
        {
          t: 'GPIO9',
          why: `GPIO6 to 11 are wired to the SPI flash inside the module. If you reconfigure one, the chip can no longer read its own program.`,
        },
        {
          t: 'GPIO12',
          why: `GPIO12 is a strapping pin that selects the flash voltage. A pull-up there is sampled at reset and can stop a 3.3 V-flash module from booting.`,
        },
        {
          t: 'GPIO27',
          ok: true,
          why: `GPIO27 is an ordinary bidirectional pin with pull resistors, and it isn't a strapping or flash pin. The ADC2/Wi-Fi restriction doesn't affect a digital input.`,
        },
      ],
      reveal: `You might have hesitated over GPIO27 because it's on ADC2. The ADC2 restriction only concerns *analog* reads while Wi-Fi is active, so as a digital input the pin is unaffected. Each of the other three breaks one rule from the table: one is input-only with no pulls, one is a flash pin, and one is a strapping pin.`,
    },

    {
      t: 'exercise',
      prompt: `Plan pins for a classic ESP32 module (no PSRAM) running Wi-Fi. You need: (a) an analog battery-voltage input, (b) a status LED output, (c) a push button to ground using the internal pull-up, (d) I2C SDA and SCL, (e) the USB console must keep working. Choose one GPIO for each signal and justify each choice against the restriction table.`,
      hints: [
        `Start with the signal that has the fewest pins it can go on. Which one has a restriction that depends on Wi-Fi?`,
        `Analog with Wi-Fi on means ADC1, which is GPIO32 to 39. An input-only pin is perfectly good for a signal you only ever read.`,
        `For the outputs and the pulled-up input, cross off 0, 2, 5, 12, 15 (strapping), 6 to 11 (flash), 34 to 39 (no output, no pulls) and 1, 3 (console). Pick from what's left.`,
      ],
      solution: `Here's one good answer:

- **Battery ADC: GPIO34.** It's on ADC1, so Wi-Fi doesn't block it. Being input-only is no drawback for an analog input, and using it here saves a full-featured pin for something that needs one.
- **LED: GPIO4** (or 13, 14, 25 to 27, 32, 33). It isn't a strapping or flash pin.
- **Button: GPIO27.** It has an internal pull-up. GPIO34 to 39 won't do (no pulls), and neither will GPIO0 (pressing the button at reset would enter download mode).
- **I2C: GPIO21 (SDA) and GPIO22 (SCL).** Any free bidirectional pins work, because the I2C signals are routed through the GPIO matrix. 21/22 are the conventional choice and avoid every restricted group.
- **Console:** leave GPIO1 and GPIO3 unconnected.

The method matters more than the particular numbers. Place the constrained signals first, then spend the unrestricted pins on whatever is left.`,
    },

    {
      t: 'exercise',
      prompt: `**Find the faults.** A colleague's pin plan for a classic ESP32-WROOM-32E board with Wi-Fi running is below. Three of the five lines break a rule from the restriction table. Which GPIO numbers are the faulty choices? Answer with the three numbers.`,
      code: R`signal                     pin      configuration
relay driver (output)      GPIO35   push-pull output
pot wiper (analog in)      GPIO33   ADC1 channel 5, 12 dB
mode switch to 3.3 V       GPIO12   input, switch closed at power-up in "service" mode
status LED                 GPIO16   push-pull output
SD card detect             GPIO8    input, internal pull-up`,
      hints: [
        `Take the lines one at a time and ask two questions of each pin. Can it do what the configuration column asks? And what does the circuit do to it while the chip is in reset?`,
        `One pin has no output driver. One is wired to something inside the module. One is sampled at reset, and the circuit can hold it high at that moment.`,
        `Check 35 against the input-only group, 8 against the flash group, and 12 against the strapping list. Then check that 33 and 16 really are free on this module (it has no PSRAM).`,
      ],
      solution: `**35, 12 and 8.**

- **GPIO35** is input-only. It has no output driver, so it can't drive a relay. \`gpio_config\` rejects output mode on it with an error.
- **GPIO12** is the MTDI strapping pin. With the switch closed at power-up it's high at reset, so the chip selects 1.8 V for the flash supply, and a module with 3.3 V flash doesn't boot. The fault appears only in "service" mode, which is what makes it so hard to track down.
- **GPIO8** is one of GPIO6 to 11, which are wired to the SPI flash inside the module.

The other two are fine. GPIO33 is an ADC1 pin, so Wi-Fi doesn't block it. GPIO16 is free on a module without PSRAM. A corrected plan moves the relay to GPIO25, the switch to GPIO27 and card detect to GPIO26.`,
      answer: {
        type: 'text',
        accept: [
          '^(?=.*(?<!\\d)35(?!\\d))(?=.*(?<!\\d)12(?!\\d))(?=.*(?<!\\d)8(?!\\d))(?!.*(?<!\\d)33(?!\\d))(?!.*(?<!\\d)16(?!\\d)).*$',
        ],
        nudge: 'Three pins: one cannot drive, one is sampled at reset, one belongs to the flash.',
      },
    },

    `## A harder case: choosing a chip from requirements

Let's use the family table the other way round, starting from what a product needs. A battery-powered door sensor must join a Thread network (IEEE 802.15.4). It must be flashed and debugged over one USB cable with no extra chips, and it needs only a few GPIOs. Which family member fits, and what do you give up?

Look for the row that has both an 802.15.4 radio and a USB Serial/JTAG controller. That's the ESP32-C6.

Now the cost. You give up the second core and the higher clock of the ESP32 and S3. You also move from Xtensa to RISC-V, which changes what a crash dump looks like but not your driver code. And you must keep GPIO12 and GPIO13 free for USB.`,

    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF GPIO reference: ESP32 pin restrictions (source)',
          url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/peripherals/gpio/esp32.inc',
        },
        {
          title: 'ESP32 Series Datasheet',
          url: 'https://www.espressif.com/sites/default/files/documentation/esp32_datasheet_en.pdf',
          note: 'Pin definitions and strapping pins sections',
        },
        {
          title: 'ESP32-S3 Series Datasheet',
          url: 'https://www.espressif.com/sites/default/files/documentation/esp32-s3_datasheet_en.pdf',
        },
        {
          title: 'ESP Hardware Design Guidelines',
          url: 'https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32/index.html',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A classic ESP32 design reads a potentiometer on GPIO25 with the ADC. It works until Wi-Fi is started, then the reads fail. Why?',
      kind: 'arch',
      choices: [
        {
          t: 'GPIO25 is an ADC2 pin, and ADC2 is used by Wi-Fi',
          ok: true,
          why: `On the ESP32, ADC2 is shared with the Wi-Fi driver, so you can't rely on ADC2 channels while Wi-Fi is running. Move the signal to an ADC1 pin (GPIO32 to 39).`,
        },
        {
          t: 'Wi-Fi raises the supply noise so much that the ADC cannot convert',
          why: `Radio activity does add noise, but noise makes readings jitter. It doesn't make the driver refuse a conversion or time out.`,
        },
        {
          t: 'GPIO25 is input-only and has no ADC',
          why: `The input-only pins are GPIO34 to 39, and GPIO25 does have an ADC channel. Think about which ADC unit that channel belongs to.`,
        },
      ],
    },
    {
      q: 'What does an ESP32-WROOM module add to the bare ESP32 chip?',
      kind: 'concept',
      choices: [
        {
          t: 'SPI flash, a crystal, an antenna and RF certification',
          ok: true,
          why: `On most variants the chip has no program flash of its own. The module supplies it, together with the clock and RF parts.`,
        },
        {
          t: 'A USB connector, a 3.3 V regulator and the BOOT and EN buttons',
          why: `Those belong to the development board that carries the module. The module itself runs from 3.3 V and has no USB connector.`,
        },
        {
          t: 'A second CPU core and extra RAM, which the bare chip lacks',
          why: `The number of cores is a property of the silicon, so a module can't change it.`,
        },
      ],
    },
    {
      q: 'A relay driver circuit pulls GPIO0 low through a transistor base whenever the board is unpowered or in reset. What symptom do you expect on a classic ESP32?',
      kind: 'circuit',
      choices: [
        {
          t: 'The chip waits in download mode after every reset',
          ok: true,
          why: `GPIO0 is sampled at reset, and low selects the serial bootloader. The application never starts until GPIO0 is high at reset.`,
        },
        {
          t: 'The flash is powered at the wrong voltage, so boot fails with flash read errors',
          why: `The flash voltage is selected by a different strapping pin (GPIO12). Look up what GPIO0 chooses between.`,
        },
        {
          t: 'Nothing: strapping pins only matter while a flashing tool is attached',
          why: `The chip samples its strapping pins at every reset, whether or not a flashing tool is attached.`,
        },
      ],
    },
    {
      q: 'You port a project from an ESP32 to an ESP32-C3. Which statement is correct?',
      kind: 'arch',
      choices: [
        {
          t: 'The driver calls stay the same; the core count, CPU architecture and pin list change',
          ok: true,
          why: `ESP-IDF drivers present the same API across chips. What changes is the core count, the toolchain (RISC-V now) and the pin restrictions.`,
        },
        {
          t: 'The same binary runs on both, because the ESP-IDF drivers hide the difference between the chips',
          why: `Xtensa and RISC-V have different instruction sets, so a binary for one won't execute on the other. You have to set the target and rebuild.`,
        },
        {
          t: 'Tasks pinned to core 1 keep working, because the scheduler emulates the second core',
          why: `The C3 has a single core, so there's no core 1 to pin a task to.`,
        },
      ],
    },
    {
      q: 'A crash dump shows `PC: 0x400d1a44`. Using the ESP32 memory map, where was the CPU executing?',
      kind: 'arch',
      choices: [
        {
          t: 'Application code in flash (IROM), via the cache',
          ok: true,
          why: `IROM spans 0x400D0000 to 0x40400000, and this address falls inside it. That's where normal application functions execute from.`,
        },
        {
          t: 'The first-stage bootloader in the mask ROM',
          why: `Mask ROM is 0x40000000 to 0x40070000. The address in the dump is above that range.`,
        },
        {
          t: 'Interrupt-safe code that was copied into internal RAM (IRAM)',
          why: `IRAM is 0x40080000 to 0x400AA000. The address in the dump is higher than that range.`,
        },
      ],
    },
  ],
});

// ───────────────────────────────────────────────────────────── 2. ESP-IDF environment, build and flash
lessons.push({
  id: 'esp-l-idf',
  title: 'The ESP-IDF environment: build, flash, monitor',
  minutes: 50,
  summary: `You'll learn how a project is laid out and configured, which three images end up in flash, and what idf.py and esptool actually do.`,
  skills: ['esp-idf-project', 'esp-flash-layout', 'esp-build-flash', 'esp-size'],
  blocks: [
    `## What a build produces and where it goes

**ESP-IDF** is the SDK you use to configure, build, flash and monitor ESP32 firmware. Two things about it are worth knowing before you type a command. A build is made for one target chip. And "flash the firmware" isn't one write: it covers three separate images and a table, each written to its own place in flash.

Why learn this instead of treating the tools as a black box? Because when a flash fails or a board stays silent, knowing what a build produces and where each piece goes is what lets you diagnose it.

Here's an example. You can take a working project for an ESP32 dev board and flash it to an ESP32-S3 board with \`idf.py flash\`. The tool can report success, and the board prints nothing useful. We'll come back to this in the section on what gets flashed where, and work out what was written to the chip.`,

    `## What ESP-IDF is and how you install it

ESP-IDF is Espressif's SDK. It bundles a CMake build system, a FreeRTOS port, drivers, network stacks and a command-line front end called \`idf.py\`. The current stable release at the time of writing is **v6.1**. From v6.0 the default installer on Linux is the ESP-IDF Installation Manager:

\`\`\`sh
echo "deb [trusted=yes] https://dl.espressif.com/dl/eim/apt/ stable main" | sudo tee /etc/apt/sources.list.d/espressif.list
sudo apt update
sudo apt install eim-cli
eim install
\`\`\`

Older tutorials do it differently. They clone the repository to \`~/esp/esp-idf\`, run \`./install.sh esp32\` and then run \`. $HOME/esp/esp-idf/export.sh\` in each terminal. That legacy method still exists.

Either way you end up in the same place: a shell in which \`idf.py\` and the cross-compilers are on the path. ESP-IDF needs Python 3.10 or newer.`,

    `## How a project is laid out

A project is a directory of **components**. A component is a folder with a \`CMakeLists.txt\` that lists its sources, headers and dependencies. Your own code lives in a component that must be called \`main\`.`,

    {
      t: 'ascii',
      text: `blink/
├── CMakeLists.txt          project file: 3 lines, names the project
├── sdkconfig               generated: every configuration option for this build
├── sdkconfig.defaults      optional, hand-written: the few options you care about
├── partitions.csv          optional: custom partition table
├── main/
│   ├── CMakeLists.txt      component file: lists sources
│   ├── idf_component.yml   optional: dependencies from the component registry
│   └── main.c              contains app_main()
├── components/             optional: your own reusable components
└── build/                  generated: everything the build produces`,
      caption: `A minimal ESP-IDF project. Commit sdkconfig.defaults, and make a deliberate decision about whether to commit sdkconfig.`,
    },

    {
      t: 'code',
      lang: 'cmake',
      status: 'idf-checked',
      caption: 'CMakeLists.txt (project root)',
      code: R`cmake_minimum_required(VERSION 3.22)
include($ENV{IDF_PATH}/tools/cmake/project.cmake)
project(blink)`,
      explain: [
        {
          lines: '1',
          md: 'This sets the minimum CMake version. The number has risen across IDF releases, so copy this line from an example shipped with the IDF version you installed.',
        },
        {
          lines: '2',
          md: 'This pulls in the whole ESP-IDF build system. The environment script sets `IDF_PATH` for you.',
        },
        {
          lines: '3',
          md: 'This names the project. The name decides the output files: the application image will be `build/blink.bin` and the debug file `build/blink.elf`.',
        },
      ],
    },

    {
      t: 'code',
      lang: 'cmake',
      status: 'idf-checked',
      caption: 'main/CMakeLists.txt',
      code: R`idf_component_register(SRCS "main.c"
                       INCLUDE_DIRS ".")`,
      explain: [
        {
          lines: '1-2',
          md: 'This registers the component. `main` is special: it\'s allowed to use every other component without listing them. Any other component must name what it uses with `REQUIRES` or `PRIV_REQUIRES` (for example `esp_driver_gpio`). So if you get a "header not found" build error in your own component, it almost always means an entry is missing there. One more thing to watch for: the v6.1 `hello_world` template also sets `idf_build_set_property(MINIMAL_BUILD ON)` in the project file. With that line even `main` sees only the components it names, so a `main` that includes `driver/gpio.h` needs `PRIV_REQUIRES esp_driver_gpio`.',
        },
      ],
    },

    `## The idf.py commands you'll use every day

Almost everything you do with a project goes through \`idf.py\`. These are the commands:

| Command | What it does |
|---|---|
| \`idf.py set-target esp32s3\` | Selects the chip. Deletes the build directory and regenerates \`sdkconfig\` for that chip |
| \`idf.py menuconfig\` | Text UI over every Kconfig option; writes \`sdkconfig\` |
| \`idf.py build\` | Configures with CMake, compiles with Ninja, links, and produces the binaries |
| \`idf.py -p PORT flash\` | Builds if needed, resets the chip into download mode, writes the images with esptool |
| \`idf.py -p PORT monitor\` | Serial terminal that also decodes crash addresses. Exit with Ctrl-] |
| \`idf.py size\` | Summary of flash and RAM use from the map file |
| \`idf.py fullclean\` | Deletes the build directory |

You can chain commands on one line. \`idf.py -p /dev/ttyUSB0 flash monitor\` is the one you'll type most.

Which port do you pass with \`-p\`? On Linux it's typically \`/dev/ttyUSB0\` for an external USB-UART chip and \`/dev/ttyACM0\` for the built-in USB Serial/JTAG. To be sure, run \`ls /dev/tty*\` before and after plugging the board in and see which name appears.

Several of those commands mention \`sdkconfig\`. That file is the complete configuration of one build: the target chip, flash size, log level, FreeRTOS tick rate, which drivers are enabled, and hundreds of other options. Your C code sees it as \`CONFIG_...\` macros in a generated \`sdkconfig.h\`.`,

    {
      t: 'check',
      questions: [
        {
          q: 'You plug in an unfamiliar dev board, and the only new device that appears on your Linux PC is `/dev/ttyACM0`. What does that suggest about the board?',
          kind: 'arch',
          choices: [
            {
              t: "It uses the chip's built-in USB Serial/JTAG",
              ok: true,
              why: `On Linux the built-in USB Serial/JTAG typically shows up as \`/dev/ttyACM0\`, while an external USB-UART chip typically shows up as \`/dev/ttyUSB0\`.`,
            },
            {
              t: 'It has an external USB-UART chip next to the module',
              why: `The usual name for an external USB-UART chip on Linux is a different one. The device name reflects which USB interface the PC is talking to.`,
            },
            {
              t: 'It is waiting in download mode for a flashing tool',
              why: `Boot mode is decided by a pin level at reset. It doesn't decide which kind of serial device the PC creates for the board.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'decision',
      md: `**Keep \`sdkconfig.defaults\` in version control, not only \`sdkconfig\`.** \`sdkconfig\` is hundreds of lines, most of them defaults, and \`set-target\` regenerates it. \`sdkconfig.defaults\` holds only the handful of options you deliberately changed. That lets a reviewer see your decisions, and it lets the project be rebuilt for another chip. You don't have to write it by hand: \`idf.py save-defconfig\` does it for you.`,
    },

    `## What gets flashed where

A build produces three images, and \`idf.py flash\` writes each one to a fixed place in the external SPI flash:

| Image | File | Offset on ESP32 | Offset on S3 / C3 / C6 |
|---|---|---|---|
| Second-stage bootloader | \`build/bootloader/bootloader.bin\` | \`0x1000\` | \`0x0\` |
| Partition table | \`build/partition_table/partition-table.bin\` | \`0x8000\` | \`0x8000\` |
| Application | \`build/<project>.bin\` | \`0x10000\` | \`0x10000\` |

Why is the bootloader offset different on the ESP32? Because that offset is fixed in each chip's mask ROM (the code built into the silicon that runs first at reset). That's why it differs between chips and why you can't change it.

The other two offsets are defaults: \`0x8000\` for the partition table and \`0x10000\` for the factory app. The table occupies one \`0x1000\` sector.

The **partition table** is the map that says which region of flash holds what. The default table ("Single factory app, no OTA") looks like this:`,

    {
      t: 'code',
      lang: 'csv',
      status: 'idf-checked',
      caption: 'Default partition table (offsets as the build resolves them)',
      code: R`# Name,   Type, SubType, Offset,  Size
nvs,      data, nvs,     0x9000,  0x6000
phy_init, data, phy,     0xf000,  0x1000
factory,  app,  factory, 0x10000, 1M`,
      explain: [
        {
          lines: '2',
          md: '`nvs` is key-value storage. Your code uses it, and so does Wi-Fi, to remember credentials. We cover it in the NVS lesson.',
        },
        { lines: '3', md: '`phy_init` holds radio calibration data.' },
        {
          lines: '4',
          md: '`factory` is the application. Its size is a hard limit: if a build is larger than the partition, it fails at the end of `idf.py build` with an "app partition is too small" message.',
        },
      ],
    },

    {
      t: 'figure',
      caption: `The flash of a classic ESP32 after idf.py flash with the default partition table, drawn for a 4 MB chip. Widths are not to scale.`,
      svg: `<svg viewBox="0 0 700 220" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <text x="80" y="45" text-anchor="middle" fill="var(--muted)">fixed by ROM</text>
  <text x="400" y="45" text-anchor="middle" fill="var(--muted)">default offsets, can be changed</text>
  <rect x="20" y="60" width="120" height="60" fill="var(--copper)" fill-opacity="0.3" stroke="currentColor"/>
  <text x="80" y="95" text-anchor="middle" fill="currentColor">bootloader</text>
  <rect x="140" y="60" width="100" height="60" fill="var(--sig3)" fill-opacity="0.3" stroke="currentColor"/>
  <text x="190" y="86" text-anchor="middle" fill="currentColor">partition</text>
  <text x="190" y="104" text-anchor="middle" fill="currentColor">table</text>
  <rect x="240" y="60" width="80" height="60" fill="var(--surface)" stroke="currentColor"/>
  <text x="280" y="95" text-anchor="middle" fill="currentColor">nvs</text>
  <rect x="320" y="60" width="90" height="60" fill="var(--surface)" stroke="currentColor"/>
  <text x="365" y="95" text-anchor="middle" fill="currentColor">phy_init</text>
  <rect x="410" y="60" width="150" height="60" fill="var(--ok)" fill-opacity="0.3" stroke="currentColor"/>
  <text x="485" y="95" text-anchor="middle" fill="currentColor">factory app (1M)</text>
  <rect x="560" y="60" width="120" height="60" fill="none" stroke="currentColor" stroke-dasharray="5 4"/>
  <text x="620" y="95" text-anchor="middle" fill="var(--muted)">unused</text>
  <text x="20" y="142" text-anchor="start" fill="currentColor">0x1000</text>
  <text x="140" y="142" text-anchor="middle" fill="currentColor">0x8000</text>
  <text x="240" y="142" text-anchor="middle" fill="currentColor">0x9000</text>
  <text x="320" y="142" text-anchor="middle" fill="currentColor">0xF000</text>
  <text x="410" y="142" text-anchor="middle" fill="currentColor">0x10000</text>
  <text x="560" y="142" text-anchor="middle" fill="currentColor">0x110000</text>
  <text x="680" y="142" text-anchor="end" fill="currentColor">0x400000</text>
  <text x="350" y="190" text-anchor="middle" fill="var(--muted)">On the S3, C3 and C6 the bootloader starts at 0x0 instead.</text>
</svg>`,
    },

    {
      t: 'widget',
      name: 'boot-sequence',
      props: { platform: 'esp32' },
      caption: `Step through the boot: from reset, through the ROM, the second-stage bootloader and the partition table, to app_main.`,
    },

    `Now let's follow what the chip does with those images, in order.

At reset the mask ROM reads the strapping pins. In normal boot it loads the second-stage bootloader from its fixed offset. That bootloader reads the partition table, picks an application partition, maps its code and data into the address space through the cache, and jumps to it. ESP-IDF's startup code then initialises the heap and FreeRTOS, and creates a task that calls your \`app_main()\`.

That sequence explains the ESP32-S3 example at the start of this lesson. A project still configured for the ESP32 produces Xtensa code for the ESP32 and writes its bootloader at \`0x1000\`. An S3's ROM looks for a bootloader at \`0x0\`, so it's looking in the wrong place for the wrong code.

Recent esptool versions refuse to flash when the image's chip ID doesn't match the connected chip. If that check is bypassed, or the images are written by hand, the ROM finds nothing valid and prints an error in a loop. The fix is \`idf.py set-target esp32s3\`, then a rebuild.`,

    {
      t: 'worked',
      title: 'Retargeting a project without losing its configuration',
      problem: `A project was built for a classic ESP32, and someone changed the log level and the flash size in menuconfig. Neither change was saved to \`sdkconfig.defaults\`. You now need to build and flash it for an ESP32-S3 board on \`/dev/ttyACM0\`, and you want both settings to survive the move.`,
      steps: [
        {
          ask: 'What happens to the two menuconfig changes if you run set-target straight away?',
          md: `\`set-target\` regenerates \`sdkconfig\` from defaults for the new chip. Options that exist only in \`sdkconfig\` are lost (the old file is kept as \`sdkconfig.old\`, so you could dig them out again, but that's tedious).`,
        },
        {
          ask: 'Which command records the deliberate changes first?',
          md: `\`idf.py save-defconfig\`. It writes \`sdkconfig.defaults\` with only the options that differ from the defaults, here the log level and the flash size. Review the file before you go on: it should hold the two changes you expect and nothing surprising.`,
        },
        {
          md: `Now run \`idf.py set-target esp32s3\`. It deletes the build directory and regenerates \`sdkconfig\` for the S3, starting from \`sdkconfig.defaults\`, so your two settings come back. Check them in menuconfig before you build.`,
        },
        {
          ask: 'Where will the new bootloader be written, and how can you confirm it before flashing?',
          md: `On the S3 the bootloader goes at \`0x0\`, not \`0x1000\`. After \`idf.py build\`, read \`build/flash_args\`: the line for \`bootloader.bin\` should give offset \`0x0\`. Then run \`idf.py -p /dev/ttyACM0 flash monitor\` and check that the boot log reaches your application.`,
        },
      ],
      takeaway: `Save the configuration you care about, then change the target, then build, then check the generated flash arguments before you write anything. The same order works for any change that regenerates \`sdkconfig\`.`,
    },

    `## esptool and download mode

\`idf.py flash\` is a wrapper. The tool that actually talks to the chip is **esptool**, and the exact command it runs is recorded in \`build/flash_args\`. If you ran it by hand for an ESP32, it would look like this:

\`\`\`sh
esptool --chip esp32 -p /dev/ttyUSB0 -b 460800 write-flash \\
  0x1000 build/bootloader/bootloader.bin \\
  0x8000 build/partition_table/partition-table.bin \\
  0x10000 build/blink.bin
\`\`\`

You can read the three offsets from the table straight off that command.

esptool can only talk to the ROM's serial bootloader. So before anything can be written, the chip must be in **download mode**, which means GPIO0 is low while the chip comes out of reset (the strapping pin from the previous lesson).

Dev boards do this for you with two transistors driven by the USB-UART chip's DTR and RTS lines. When that fails, do it by hand: hold BOOT, tap EN (reset), release BOOT. You should see the ROM print a line containing \`waiting for download\`.`,

    {
      t: 'callout',
      kind: 'safe',
      md: `**Serial flashing is recoverable, so keep it that way.** The first-stage bootloader lives in mask ROM and can't be overwritten. On a development board with no security features enabled, a bad image is therefore never final: put the chip in download mode with BOOT and EN and write a known-good build. Keep that build (its \`build/\` folder or the three \`.bin\` files and \`flash_args\`) somewhere safe before you experiment.

Erasing is a separate decision. Erasing the whole chip also wipes the \`nvs\` partition, which holds stored settings such as Wi-Fi credentials, and \`phy_init\`, which holds radio calibration data. Write only the images you changed unless you mean to start from a blank chip.`,
    },

    {
      t: 'callout',
      kind: 'note',
      md: `**Reading old tutorials.** esptool v5 renamed its commands with hyphens (\`write-flash\`, \`erase-flash\`, \`flash-id\`). Older versions and most tutorials use \`esptool.py write_flash\`. ESP-IDF before v4.0 also had a GNU Make build (\`make menuconfig\`, \`make flash\`) that no longer exists. So if a tutorial tells you to edit a \`Makefile\` or \`component.mk\`, it was written before the CMake build system.`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      md: `**Editing \`sdkconfig\` options and then running \`set-target\`.** \`set-target\` regenerates the configuration from defaults for the new chip. Anything you set in menuconfig that isn't in \`sdkconfig.defaults\` is gone (the previous file is kept as \`sdkconfig.old\`). Set the target first and configure second.`,
    },

    {
      t: 'predict',
      q: 'A project builds for an ESP32. You then add a large font table and the application binary grows to 1.2 MB. You are using the default partition table. What happens at `idf.py build`?',
      choices: [
        {
          t: 'The build fails with a message that the app partition is too small',
          ok: true,
          why: `The build system checks the image size against the smallest app partition, and 1.2 MB doesn't fit in the 1 MB factory partition.`,
        },
        {
          t: 'The build succeeds and the app overflows into whatever follows in flash',
          why: `Preventing a silent overflow is exactly why the tools check the binary against the partition size. The bootloader also only maps what the partition table describes.`,
        },
        {
          t: 'The build succeeds because the flash chip is larger than 1 MB',
          why: `The size of the flash chip isn't what limits the app. Look at the size column of the default table's factory entry.`,
        },
      ],
      reveal: `The limit is the partition, not the chip. You have two ways out.

The first is to shrink the image. \`idf.py size\` and \`idf.py size-components\` show where the bytes are, and the failing step prints the overflow in bytes. Lowering the log level and compiling for size are the usual first steps.

The second is to give the app more room with a larger partition. You do that through menuconfig's partition table options or a custom \`partitions.csv\`, provided the flash chip is big enough.`,
    },

    {
      t: 'exercise',
      prompt: `With the default partition table, at which flash offset does the \`factory\` partition end (the first byte after it)? Give a hexadecimal address.`,
      hints: [
        `Read the last row of the table: the partition starts at \`0x10000\` and its size is 1M.`,
        `In a partition table, 1M means 1024 × 1024 bytes = \`0x100000\`. Add that to the start.`,
      ],
      solution: `The end is the start plus the size: \`0x10000 + 0x100000 = 0x110000\`.

That number tells you something useful. On a 4 MB (\`0x400000\`) flash chip, the default table doesn't use anything from \`0x110000\` upwards, which is why a larger app partition or an extra data partition is usually possible.`,
      answer: {
        type: 'text',
        accept: ['^\\s*(0x)?0*110000h?\\s*$'],
        nudge: 'Add the size (1M = 0x100000) to the start offset 0x10000.',
      },
    },

    {
      t: 'exercise',
      prompt: `**Find the bug.** To make room for a larger application and a data partition, someone wrote this custom \`partitions.csv\` for a 4 MB flash chip. The build stops with a partition table error. Find the faulty line, then give the lowest offset at which \`storage\` may start (hexadecimal).`,
      code: R`# Name,   Type, SubType, Offset,   Size
nvs,      data, nvs,     0x9000,   0x6000
phy_init, data, phy,     0xf000,   0x1000
factory,  app,  factory, 0x10000,  0x180000
storage,  data, spiffs,  0x110000, 0x100000`,
      hints: [
        `For each line, work out where the partition ends: offset plus size. What must be true of the next line's offset?`,
        `\`factory\` now ends at \`0x10000 + 0x180000\`. Compare that with where \`storage\` starts.`,
        `The author enlarged \`factory\` from 1 MB to 1.5 MB but left \`storage\` at the offset that followed the old 1 MB partition.`,
      ],
      solution: `Work out where \`factory\` ends. It occupies \`0x10000\` up to but not including \`0x190000\`. \`storage\` starts at \`0x110000\`, which is inside it.

The partition tool refuses the table ("Partitions overlap"). That's far better than the alternative, which would be writing a file system over the second half of the application. \`storage\` may start at **\`0x190000\`**. It then ends at \`0x290000\`, which is inside a 4 MB (\`0x400000\`) chip.

There's a simpler habit that removes this whole class of bug: leave the Offset column **empty**. The tool then places each partition directly after the previous one (aligning app partitions to \`0x10000\`). That's how the default table shipped with ESP-IDF is written.`,
      answer: {
        type: 'text',
        accept: ['^\\s*(0x)?0*190000h?\\s*$'],
        nudge: 'Where does factory end? 0x10000 + 0x180000.',
      },
    },

    {
      t: 'worked',
      title: 'Making room for an app that has outgrown 1M',
      problem: `\`idf.py build\` fails because the application image is \`0x13A000\` bytes, and the default \`factory\` partition is 1M (\`0x100000\`). The module has 4 MB of flash (\`0x400000\`). You also want a 1 MB (\`0x100000\`) \`storage\` data partition. You decide to give \`factory\` 1.75 MB (\`0x1C0000\`) and keep \`nvs\` and \`phy_init\` exactly where they are.`,
      steps: [
        {
          ask: 'By how much is the image too large for the default partition?',
          md: `\`0x13A000 − 0x100000 = 0x3A000\`, which is 237,568 bytes. That's the overflow the failing build reports.`,
        },
        {
          ask: 'With factory at 0x10000 and size 0x1C0000, where does it end?',
          md: `\`0x10000 + 0x1C0000 = 0x1D0000\`. That's the lowest offset where \`storage\` can start.`,
        },
        {
          ask: 'Does storage still fit on the chip?',
          md: `\`storage\` runs from \`0x1D0000\` to \`0x1D0000 + 0x100000 = 0x2D0000\`. That's below \`0x400000\`, so it fits, with \`0x130000\` (1,245,184 bytes) left over.`,
        },
        {
          ask: 'How much room does the app have to grow?',
          md: `\`0x1C0000 − 0x13A000 = 0x86000\`, which is 548,864 bytes of headroom before the build fails again.`,
        },
        {
          md: `Write the table with \`nvs\` at \`0x9000\` and \`phy_init\` at \`0xF000\` unchanged, as in the default. Because those two keep their place, a board that already holds settings in \`nvs\` still finds them after you flash the new table.`,
        },
      ],
      takeaway: `Every partition check is the same addition: offset plus size gives the end, and the next partition must start at or after it. Keep existing data partitions where they are when you change a table, so a device in use doesn't lose what it has stored.`,
    },

    `## A harder task: reading a boot log

Flash any example, open the monitor and press EN. Before your own output you should see lines from the two earlier stages we walked through.

The first lines come from the mask ROM. They include the reset reason and the boot mode (for example \`rst:0x1 (POWERON_RESET),boot:0x13 (SPI_FAST_FLASH_BOOT)\` on an ESP32). After that the second-stage bootloader prints its version, the partition table it found and the segments it mapped.

For one boot of your own board, identify three things: which line is the last one printed by the ROM, which lines list the partitions, and which line is the first from the application. Then hold BOOT while pressing EN and explain the difference in the \`boot:\` value.

This is worth practising because telling which stage printed the last line is the fastest way to narrow down where a boot failure happened.`,

    {
      t: 'check',
      questions: [
        {
          q: 'After a flash, the monitor shows the ROM reset line and then the same error over and over. No bootloader version line and no partition list ever appear. Which stage failed?',
          kind: 'arch',
          choices: [
            {
              t: 'The ROM found no valid second-stage bootloader',
              ok: true,
              why: `The second-stage bootloader prints its version and the partition table it found. Since neither appears, the boot never got past the ROM loading that bootloader.`,
            },
            {
              t: 'The application crashed early in app_main',
              why: `An application crash comes after the bootloader has printed its version and partitions. Those lines would be in the log.`,
            },
            {
              t: 'The partition table at 0x8000 is missing',
              why: `Reading the partition table is the bootloader's job, and it prints its version before it does that. The log stops earlier than this.`,
            },
          ],
        },
      ],
    },

    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF Get Started',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/get-started/index.html',
        },
        {
          title: 'ESP-IDF Build System',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/build-system.html',
        },
        {
          title: 'Partition Tables',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/partition-tables.html',
        },
        {
          title: 'Application Startup Flow',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/startup.html',
        },
        { title: 'esptool documentation', url: 'https://docs.espressif.com/projects/esptool/en/latest/esp32/' },
      ],
    },
  ],
  quiz: [
    {
      q: 'Why is the second-stage bootloader written at `0x1000` on an ESP32 but at `0x0` on an ESP32-C3?',
      kind: 'arch',
      choices: [
        {
          t: "Each chip's mask ROM loads the bootloader from a fixed offset",
          ok: true,
          why: `The first-stage bootloader is in ROM and can't be changed, so the offset it reads from is a fixed property of each chip.`,
        },
        {
          t: 'It is a menuconfig option whose default differs between the two targets',
          why: `You can configure the partition table offset, but not this one. The code that reads the bootloader runs before any configuration exists.`,
        },
        {
          t: 'RISC-V chips need the reset vector at address zero of the flash',
          why: `The offset is a position in external flash, not a CPU address. On both chips the CPU starts executing in mask ROM.`,
        },
      ],
    },
    {
      q: 'You changed the log level in menuconfig and rebuilt. Which file recorded your change?',
      kind: 'concept',
      choices: [
        {
          t: '`sdkconfig`',
          ok: true,
          why: `menuconfig writes the full configuration to sdkconfig, and the build generates sdkconfig.h from it.`,
        },
        {
          t: '`CMakeLists.txt`',
          why: `CMakeLists files describe sources and dependencies. Kconfig options are stored separately, so you can change them without editing build scripts.`,
        },
        {
          t: '`partitions.csv`',
          why: `That file only describes the flash layout. It has nothing to do with compile-time options such as the log level.`,
        },
      ],
    },
    {
      q: 'esptool reports "Failed to connect: No serial data received". What is the most direct manual remedy on a typical dev board?',
      kind: 'circuit',
      choices: [
        {
          t: 'Hold BOOT, tap EN, release BOOT, then retry',
          ok: true,
          why: `That sequence holds GPIO0 low through reset, which puts the ROM in download mode even if the auto-reset circuit didn't manage it.`,
        },
        {
          t: 'Run `idf.py fullclean`, rebuild, then retry the flash',
          why: `That deletes build output on the PC. The error says the chip isn't answering on the serial port, and no rebuild can change that.`,
        },
        {
          t: 'Lower the application log level so the port is quiet',
          why: `The application isn't running when esptool connects. The chip has to be in the ROM serial bootloader, and that depends on a pin level at reset, not on what the application prints.`,
        },
      ],
    },
    {
      q: 'A component you wrote in `components/sensor/` includes `driver/gpio.h` and the build says the header cannot be found, though `main` includes it without trouble. Why?',
      kind: 'code',
      choices: [
        {
          t: 'The component must list the GPIO driver in `REQUIRES` or `PRIV_REQUIRES`',
          ok: true,
          why: 'Only `main` gets every component implicitly. Any other component sees only the include paths of the components it declares.',
        },
        {
          t: 'Driver headers can only be included from `main`; other components must call through it',
          why: 'Any component may include driver headers directly. Ask yourself what differs between how `main` and an ordinary component get their include paths.',
        },
        {
          t: 'The GPIO driver must first be enabled in menuconfig for components other than `main`',
          why: 'No such per-component switch exists, and `main` is using the driver in the same build without one.',
        },
      ],
    },
    {
      q: '`idf.py size` shows the app is 40 kB over its partition. Which action attacks the cause rather than moving the limit?',
      kind: 'concept',
      choices: [
        {
          t: 'Run `idf.py size-components` and shrink the largest contributors',
          ok: true,
          why: `The per-component breakdown shows where the bytes are (often logging strings, unused protocol stacks or tables), and that's where reductions come from.`,
        },
        {
          t: 'Buy a module with more flash, so that the same partition table has room to spare',
          why: `More flash only helps once the partition table is changed as well, and it leaves the image as large as before.`,
        },
        {
          t: 'Erase the whole flash before flashing, to free the space old images occupy',
          why: `Erasing doesn't change the size of the image or the partition. The size check happens at build time on the PC.`,
        },
      ],
    },
  ],
});

// ───────────────────────────────────────────────────────────── 3. Arduino vs ESP-IDF, C and C++
lessons.push({
  id: 'esp-l-frameworks',
  title: 'Arduino versus ESP-IDF, and writing C and C++ for it',
  minutes: 45,
  summary: `We'll see what Arduino hides, what app_main really is, and how ESP-IDF code reports errors and writes logs.`,
  skills: ['esp-arduino-map', 'esp-error-handling', 'esp-logging'],
  blocks: [
    `## Two frameworks for the same chip

ESP32 programs are written against one of two frameworks, Arduino or ESP-IDF. If you search for "ESP32 blink" you'll get both kinds of program. One has \`setup()\` and \`loop()\`. The other has \`app_main()\` and a \`while (1)\` with \`vTaskDelay\`. Both make the same pin toggle on the same silicon.

You need to be able to read both, for two reasons. About half of the published code is in each style. And when you're diagnosing a fault, you have to know which layer of abstraction is responsible for it.

Here are the two versions of blink, side by side.`,

    {
      t: 'code',
      lang: 'cpp',
      status: 'reviewed',
      caption: 'Arduino framework',
      code: R`const int LED = 4;          // choose a pin for your board

void setup() {
  pinMode(LED, OUTPUT);
}

void loop() {
  digitalWrite(LED, HIGH);
  delay(500);
  digitalWrite(LED, LOW);
  delay(500);
}`,
    },

    {
      t: 'code',
      lang: 'c',
      status: 'idf-built',
      caption: 'ESP-IDF',
      code: R`#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/gpio.h"

#define LED_GPIO GPIO_NUM_4          /* choose a pin for your board */

void app_main(void)
{
    gpio_reset_pin(LED_GPIO);
    gpio_set_direction(LED_GPIO, GPIO_MODE_OUTPUT);

    while (1) {
        gpio_set_level(LED_GPIO, 1);
        vTaskDelay(pdMS_TO_TICKS(500));
        gpio_set_level(LED_GPIO, 0);
        vTaskDelay(pdMS_TO_TICKS(500));
    }
}`,
      explain: [
        {
          lines: '1-2',
          md: 'These are the FreeRTOS headers. `FreeRTOS.h` must come before any other FreeRTOS header.',
        },
        {
          lines: '9',
          md: '`gpio_reset_pin` puts the pad in a known state: its IO MUX function is set to plain GPIO, input and output are disabled, and the pull-up is enabled. You do this because some pads power up routed to another peripheral (GPIO12 to 15 go to JTAG, for instance), and this call undoes that.',
        },
        {
          lines: '10',
          md: 'This enables the output driver for the pad. One bit is written to `GPIO_ENABLE_W1TS`, and the GPIO matrix is told to drive the pad from the `GPIO_OUT` register.',
        },
        {
          lines: '13,15',
          md: 'Each call writes one bit to `GPIO_OUT_W1TS` (set) or `GPIO_OUT_W1TC` (clear). The pin changes within a few CPU cycles, and no driver task or interrupt is involved.',
        },
        {
          lines: '14,16',
          md: '`vTaskDelay` puts this task to sleep for a number of scheduler ticks. Until it wakes, the CPU runs other tasks or idles.',
        },
      ],
    },

    `## The same hardware and the same SDK underneath

The Arduino core for ESP32 is a library **built on ESP-IDF**. There's no separate "Arduino firmware". Each Arduino call maps directly onto something you'll meet in this section:

| Arduino | What runs underneath |
|---|---|
| \`setup()\` / \`loop()\` | A FreeRTOS task created by the core calls \`setup()\` once, then \`loop()\` forever |
| \`pinMode\`, \`digitalWrite\` | The GPIO driver and the same registers |
| \`delay(ms)\` | \`vTaskDelay\`: the task sleeps, other tasks run |
| \`Serial.begin\`, \`Serial.print\` | The UART driver (or USB CDC) |
| \`analogRead\` | The ADC driver with a default attenuation and width |
| \`WiFi.begin\` | \`esp_wifi\`, \`esp_netif\` and the event loop |
| Board menu options | A precompiled \`sdkconfig\` you mostly cannot change |

So what does Arduino hide? Choice. The configuration is fixed when the core is compiled, the IDF version is whatever that core release bundles, and the drivers are wrapped in defaults.

That helps with a first prototype. It limits you when you need a non-default partition table, security features, precise control of a peripheral or a known library version.`,

    {
      t: 'figure',
      caption: `Both frameworks end up in the same place: an Arduino sketch reaches the hardware through the Arduino core and then ESP-IDF, while an ESP-IDF application calls ESP-IDF directly.`,
      svg: `<svg viewBox="0 0 680 300" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <defs><marker id="fwArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="currentColor"/></marker></defs>
  <rect x="40" y="20" width="260" height="44" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="170" y="47" text-anchor="middle" fill="currentColor">sketch: setup() and loop()</text>
  <rect x="40" y="90" width="260" height="44" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="170" y="117" text-anchor="middle" fill="currentColor">Arduino core, fixed config</text>
  <rect x="380" y="20" width="260" height="114" rx="6" fill="var(--surface)" stroke="var(--link)"/>
  <text x="510" y="70" text-anchor="middle" fill="currentColor">your ESP-IDF app</text>
  <text x="510" y="92" text-anchor="middle" fill="var(--muted)">app_main() in C</text>
  <rect x="40" y="160" width="600" height="50" rx="6" fill="var(--ok)" fill-opacity="0.2" stroke="currentColor"/>
  <text x="340" y="190" text-anchor="middle" fill="currentColor">ESP-IDF: FreeRTOS, drivers, esp_wifi, sdkconfig</text>
  <rect x="40" y="236" width="600" height="44" rx="6" fill="var(--copper)" fill-opacity="0.2" stroke="currentColor"/>
  <text x="340" y="263" text-anchor="middle" fill="currentColor">ESP32 hardware: GPIO, UART, ADC, radio</text>
  <line x1="170" y1="64" x2="170" y2="88" stroke="currentColor" stroke-width="1.5" marker-end="url(#fwArr)"/>
  <line x1="170" y1="134" x2="170" y2="158" stroke="currentColor" stroke-width="1.5" marker-end="url(#fwArr)"/>
  <line x1="510" y1="134" x2="510" y2="158" stroke="currentColor" stroke-width="1.5" marker-end="url(#fwArr)"/>
  <line x1="340" y1="210" x2="340" y2="234" stroke="currentColor" stroke-width="1.5" marker-end="url(#fwArr)"/>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'An Arduino project for the ESP32 needs a different FreeRTOS tick rate, which is a `sdkconfig` option. Where can you change it?',
          kind: 'arch',
          choices: [
            {
              t: 'Use the core as an ESP-IDF component, then menuconfig',
              ok: true,
              why: `As a component, the Arduino core is compiled inside your IDF build, so your own \`sdkconfig\` applies to it and menuconfig can change the option.`,
            },
            {
              t: 'Add a `#define` for the option at the top of the sketch',
              why: `The configuration was fixed when the core was compiled. A define in your sketch is seen only by your sketch, not by code that is already built.`,
            },
            {
              t: 'Call a FreeRTOS function from setup() to change the tick rate',
              why: `The tick rate is a build-time setting, compiled into the system before setup() ever runs. There's no run-time call that changes the configuration underneath.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'safe',
      md: `**Check a borrowed sketch's pin numbers before you run it on your board.** Arduino examples, like the blink above, name a pin chosen for someone else's board. Before you flash one, compare every pin it drives with your board's schematic and the restriction table from the first lesson. A pin that your board wires to something else, such as a strapping pin, a flash pin or an on-board part, gets driven as soon as the sketch runs, whichever framework it was written for.`,
    },

    {
      t: 'callout',
      kind: 'decision',
      md: `**This course uses ESP-IDF in C.** The goal is for you to understand the machine: the scheduler, the drivers, the flash layout, the security features. Those are first-class in ESP-IDF and partly hidden in Arduino.

Arduino is still a reasonable choice for a quick experiment, or when a library you need exists only there. There's also a middle path: you can add the Arduino core to an ESP-IDF project **as a component**, which gives you \`menuconfig\` and the IDF build with Arduino libraries on top. It supports specific IDF versions only, so check the Arduino core's documentation for the pairing before you rely on it.`,
    },

    {
      t: 'callout',
      kind: 'note',
      md: `**Arduino core versions differ too.** Arduino-ESP32 core 3.x changed several APIs from 2.x. The LEDC PWM functions, for example, went from \`ledcSetup\` + \`ledcAttachPin\` to \`ledcAttach\`. If a sketch won't compile, it was often written for the other major version.`,
    },

    `## app_main is a task

On a bare-metal microcontroller, \`main()\` is all there is. ESP-IDF is different. By the time \`app_main()\` is called, the scheduler is already running, and \`app_main\` is the body of one task among others. That task is called the **main task**. It has a modest stack (a few kilobytes, set by \`CONFIG_ESP_MAIN_TASK_STACK_SIZE\`) and a low priority.

Three things follow from that:

- \`app_main\` **may return**. When it does, the main task is deleted, and every other task you created keeps running.
- A large local array in \`app_main\` can overflow the main task's stack.
- A loop in \`app_main\` that never blocks starves lower-priority work on that core and will trip the task watchdog. Always sleep with \`vTaskDelay\` or block on a queue.`,

    {
      t: 'check',
      questions: [
        {
          q: 'This `app_main` crashes right after boot, before it prints anything. What is the most likely cause?',
          kind: 'code',
          code: R`void app_main(void)
{
    uint8_t frame[16384];
    memset(frame, 0, sizeof frame);
    printf("ready\n");
}`,
          lang: 'c',
          choices: [
            {
              t: "The array overflows the main task's stack",
              ok: true,
              why: `A local array lives on the stack of the task that runs the function. 16 kB is far more than the few kilobytes the main task gets by default.`,
            },
            {
              t: 'The chip has too little RAM for a 16 kB array',
              why: `DRAM holds far more than 16 kB of globals, heap and stacks. The limit that matters here is the size of one particular region of it.`,
            },
            {
              t: 'Tasks are not allowed to declare local arrays',
              why: `Tasks can use local arrays like any C function. What matters is whether the array fits where locals are stored.`,
            },
          ],
        },
      ],
    },

    `## How ESP-IDF reports errors: esp_err_t

Nearly every ESP-IDF function returns \`esp_err_t\`, an integer where \`ESP_OK\` is zero. The compiler doesn't force you to look at it, so what you do with it is up to you. You have three options, and choosing between them is an engineering decision. The listing below shows all three:`,

    {
      t: 'code',
      lang: 'c',
      status: 'idf-built',
      caption: 'Three ways to treat an error',
      code: R`#include "esp_err.h"
#include "esp_log.h"
#include "nvs_flash.h"
#include "nvs.h"

static const char *TAG = "cfg";

esp_err_t load_interval(uint32_t *out_ms)
{
    nvs_handle_t h;
    esp_err_t err = nvs_open("settings", NVS_READONLY, &h);
    if (err != ESP_OK) {
        ESP_LOGW(TAG, "nvs_open failed: %s", esp_err_to_name(err));
        return err;                                   /* 1: propagate */
    }
    err = nvs_get_u32(h, "interval", out_ms);
    nvs_close(h);
    if (err == ESP_ERR_NVS_NOT_FOUND) {
        *out_ms = 1000;                               /* 2: recover */
        return ESP_OK;
    }
    return err;
}

void app_main(void)
{
    ESP_ERROR_CHECK(nvs_flash_init());                /* 3: abort */
    uint32_t ms;
    if (load_interval(&ms) != ESP_OK) {
        ms = 1000;
    }
    ESP_LOGI(TAG, "interval %u ms", (unsigned)ms);
}`,
      explain: [
        {
          lines: '13-14',
          md: "The first option is to propagate. This function can't fix the problem, so it reports it and lets the caller decide. `esp_err_to_name` turns the code into text such as `ESP_ERR_NVS_NOT_FOUND`.",
        },
        {
          lines: '18-20',
          md: "The second option is to recover. A missing key on first boot is expected, so we substitute a default. Notice that `nvs_close` is called before the early return. If it weren't, the handle would leak, and a leaked handle is a resource leak.",
        },
        {
          lines: '27',
          md: "The third option is to abort. `ESP_ERROR_CHECK` prints the error, file and line and calls `abort()`, which resets the chip. That's appropriate only when continuing is pointless.",
        },
        {
          lines: '32',
          md: 'On a 32-bit ESP target `uint32_t` is `unsigned long` on some toolchains. Using `%u` with a cast (or `PRIu32` from `<inttypes.h>`) avoids a format warning.',
        },
      ],
    },

    {
      t: 'callout',
      kind: 'mistake',
      md: `**Wrapping everything in \`ESP_ERROR_CHECK\`.** Examples do it to stay short. In a product it turns every transient fault into a reboot: a sensor that fails to acknowledge once, a Wi-Fi network that's briefly absent. From the outside, the device then appears to "randomly reset". Use it for initialisation that can't fail in a working device, and handle runtime errors properly.`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'A colleague shortened `load_interval` to the version below. What can now go wrong?',
          kind: 'code',
          code: R`err = nvs_get_u32(h, "interval", out_ms);
nvs_close(h);
if (err == ESP_ERR_NVS_NOT_FOUND) {
    *out_ms = 1000;
}
return ESP_OK;`,
          lang: 'c',
          choices: [
            {
              t: 'Other read errors get reported as success',
              ok: true,
              why: `Only the not-found case is handled. Any other error is turned into \`ESP_OK\`, so the caller trusts an interval that was never read.`,
            },
            {
              t: 'The handle leaks because nvs_close comes too early',
              why: `Closing the handle right after the read is correct: the value has already been copied out, and every path closes it exactly once.`,
            },
            {
              t: 'The not-found default of 1000 is never applied',
              why: `The \`if\` still catches the first-boot case and writes the default. The problem lies with the errors that the \`if\` doesn't test for.`,
            },
          ],
        },
      ],
    },

    `## Logging with levels and tags

ESP-IDF gives you five logging macros: \`ESP_LOGE\`, \`ESP_LOGW\`, \`ESP_LOGI\`, \`ESP_LOGD\`, \`ESP_LOGV\`. They print error, warning, info, debug and verbose messages. Each takes a **tag** (a short string naming the module) and a printf-style format.

A line looks like \`I (1234) cfg: interval 1000 ms\`. Reading left to right, that's the level, the milliseconds since boot, the tag, and the message.

Two filters decide which messages you see. The **compile-time maximum level** (\`CONFIG_LOG_MAXIMUM_LEVEL\`, Info by default) removes more verbose calls from the binary entirely, format strings included. The **run-time level** can then be lowered per tag with \`esp_log_level_set("wifi", ESP_LOG_WARN)\`.

So when a debug message doesn't appear, it's usually compiled out, not broken.`,

    `## Writing C++ on ESP-IDF

ESP-IDF compiles \`.cpp\` files with a modern C++ compiler, and you may write components in C++. There are four caveats:

- \`app_main\` is called from C startup code, so in a \`.cpp\` file it must be declared \`extern "C" void app_main(void)\`. Without it the linker reports an undefined reference to \`app_main\`, because the C++ compiler has mangled the name.
- **Exceptions and RTTI are disabled by default** to save flash and RAM. Until you enable them in menuconfig, \`throw\` aborts, and \`dynamic_cast\`/\`typeid\` are unavailable. Check before you pull in a library that depends on either.
- C-style designated initialisers (\`.mode = GPIO_MODE_OUTPUT\`) are allowed in C++20 only **in declaration order** and without skipping into nested designators freely. Config structs copied from C examples sometimes need their fields reordered.
- Global objects with constructors run before \`app_main\`, when little of the system is ready. Don't touch drivers from a global constructor.`,

    {
      t: 'predict',
      q: 'What does this program do after printing `starting`?',
      code: R`static void blink_task(void *arg)
{
    while (1) {
        gpio_set_level(GPIO_NUM_4, 1);
        vTaskDelay(pdMS_TO_TICKS(250));
        gpio_set_level(GPIO_NUM_4, 0);
        vTaskDelay(pdMS_TO_TICKS(250));
    }
}

void app_main(void)
{
    gpio_set_direction(GPIO_NUM_4, GPIO_MODE_OUTPUT);
    printf("starting\n");
    xTaskCreate(blink_task, "blink", 2048, NULL, 5, NULL);
}`,
      choices: [
        {
          t: 'The LED blinks forever',
          ok: true,
          why: `Returning from app_main only deletes the main task. The scheduler and blink_task carry on.`,
        },
        {
          t: 'The chip resets, because main returned',
          why: `In a hosted C program, returning from main ends the process. Here app_main is one task among several, and the system keeps running without it.`,
        },
        {
          t: 'The LED stays off, because the task is deleted with its creator',
          why: `FreeRTOS tasks are independent once they're created. Deleting the task that called xTaskCreate doesn't affect the new task.`,
        },
      ],
      reveal: `\`app_main\` is the main task's function. When it returns, ESP-IDF deletes that task and frees its stack. \`blink_task\` is a different task: it was created with its own 2048-byte stack, and the scheduler keeps running it.

This is the normal structure of an ESP-IDF application. \`app_main\` initialises things, creates tasks and leaves.`,
    },

    {
      t: 'exercise',
      prompt: `The function below aborts the whole device if the sensor does not answer. Rewrite \`read_sensor\` so that it tries up to three times, 50 ms apart, logs a warning for each failure with the error name, and returns the last error to its caller if all three fail. \`sensor_read_raw\` is some driver call returning \`esp_err_t\`.`,
      code: R`int read_sensor(void)
{
    int value;
    ESP_ERROR_CHECK(sensor_read_raw(&value));
    return value;
}`,
      hints: [
        `The function now has two things to report: a value and a status. In ESP-IDF style, which one should be the return value, and how does the other get out?`,
        `Return \`esp_err_t\` and write the value through a pointer parameter, the way \`nvs_get_u32\` does.`,
        `Use a \`for\` loop with three iterations. Return \`ESP_OK\` from inside it as soon as a read succeeds, and call \`vTaskDelay(pdMS_TO_TICKS(50))\` between attempts.`,
      ],
      solution: `\`\`\`c
static const char *TAG = "sensor";

esp_err_t read_sensor(int *out)
{
    esp_err_t err = ESP_FAIL;
    for (int attempt = 1; attempt <= 3; attempt++) {
        err = sensor_read_raw(out);
        if (err == ESP_OK) {
            return ESP_OK;
        }
        ESP_LOGW(TAG, "read failed (attempt %d): %s", attempt, esp_err_to_name(err));
        vTaskDelay(pdMS_TO_TICKS(50));
    }
    return err;
}
\`\`\`

With this version, the caller decides what a dead sensor means: show a fault, use the last good value, or go to a safe state. That decision belongs to the application. It doesn't belong to a driver wrapper, and it certainly doesn't belong to \`abort()\`.`,
    },

    `## A harder task: reading an Arduino sketch as IDF

Find an Arduino sketch for a sensor you own (or any I2C sensor library example). Go through each Arduino call in \`setup()\` and \`loop()\` and write down two things.

First, which ESP-IDF driver the call must be using. Second, one configuration decision the library made for you that you couldn't see: the I2C clock speed, the pull-up setting, the ADC attenuation, the task stack size of \`loop()\`.

The reason to practise this: when a sketch works on the bench and fails in a product, the cause is often one of those invisible defaults.`,

    {
      t: 'worked',
      title: 'Porting a button sketch to ESP-IDF',
      problem: `Port this Arduino sketch to ESP-IDF C. It prints \`pressed\` while a button from GPIO4 to ground is held, using the internal pull-up, and checks every 20 ms.

\`\`\`cpp
void setup() {
  Serial.begin(115200);
  pinMode(4, INPUT_PULLUP);
}
void loop() {
  if (digitalRead(4) == LOW) Serial.println("pressed");
  delay(20);
}
\`\`\``,
      steps: [
        {
          ask: 'Where do setup() and loop() go in an ESP-IDF program?',
          md: `\`app_main\` is already running in a task, so the body of \`setup()\` goes at the top of \`app_main\` and the body of \`loop()\` goes inside a \`while (1)\` after it. That reproduces what the Arduino core's task does: setup once, then loop forever.`,
        },
        {
          ask: 'What replaces pinMode(4, INPUT_PULLUP)?',
          md: `Three GPIO driver calls: \`gpio_reset_pin\` to put the pad in a known state, \`gpio_set_direction\` with \`GPIO_MODE_INPUT\`, and \`gpio_set_pull_mode\` with \`GPIO_PULLUP_ONLY\`. GPIO4 is a full-featured pin, so it has the pull-up the sketch relies on.`,
        },
        {
          ask: 'What happens to Serial.begin and Serial.println?',
          md: `ESP-IDF's startup code has already set up the console UART, so \`Serial.begin\` has no counterpart. \`Serial.println\` becomes \`printf\` (or an \`ESP_LOGI\` line if you want a level and a tag).`,
        },
        {
          ask: 'And delay(20)?',
          md: `\`vTaskDelay(pdMS_TO_TICKS(20))\`. It's what \`delay\` does underneath, and it keeps the loop from starving other tasks and tripping the task watchdog.

\`\`\`c
#include <stdio.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/gpio.h"

void app_main(void)
{
    gpio_reset_pin(GPIO_NUM_4);
    gpio_set_direction(GPIO_NUM_4, GPIO_MODE_INPUT);
    gpio_set_pull_mode(GPIO_NUM_4, GPIO_PULLUP_ONLY);
    while (1) {
        if (gpio_get_level(GPIO_NUM_4) == 0) {
            printf("pressed\\n");
        }
        vTaskDelay(pdMS_TO_TICKS(20));
    }
}
\`\`\``,
        },
      ],
      takeaway: `Each Arduino call maps to one driver or FreeRTOS call, and the mapping makes the hidden choices visible: here the pull-up and the fact that the loop sleeps. Keep the blocking delay in any loop you port.`,
    },

    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF Error Handling',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/error-handling.html',
        },
        {
          title: 'ESP-IDF Logging library',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/log.html',
        },
        {
          title: 'ESP-IDF C++ Support',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/cplusplus.html',
        },
        {
          title: 'Arduino core for ESP32 (source)',
          url: 'https://github.com/espressif/arduino-esp32',
          note: 'See its documentation for use as an ESP-IDF component and supported IDF versions',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'In an Arduino sketch on an ESP32, what is `delay(1000)` doing to the processor?',
      kind: 'concept',
      choices: [
        {
          t: 'Blocking the calling FreeRTOS task for about a second; other tasks can run',
          ok: true,
          why: `The Arduino core implements delay with vTaskDelay. The loop task sleeps, and the scheduler runs whatever else is ready.`,
        },
        {
          t: 'Spinning in a calibrated counting loop with interrupts disabled',
          why: `That's how delay works on some small 8-bit boards. On the ESP32 the core sits on FreeRTOS, and a busy loop of that length would trip a watchdog.`,
        },
        {
          t: 'Putting the whole chip into deep sleep and waking it on a timer',
          why: `Deep sleep powers down the CPU and loses the RAM contents. You have to request it explicitly, and the program restarts afterwards.`,
        },
      ],
    },
    {
      q: 'A `.cpp` file defines `void app_main() { ... }` and the link fails with "undefined reference to app_main". Why?',
      kind: 'code',
      choices: [
        {
          t: 'The C++ compiler mangled the name; it needs `extern "C"`',
          ok: true,
          why: `The startup code calls the unmangled C symbol app_main. Declaring the function extern "C" makes the C++ compiler emit exactly that symbol.`,
        },
        {
          t: 'C++ projects must define `main()` instead, and the startup code calls that',
          why: `ESP-IDF always calls app_main as the entry point, in either language. Think about the symbol name the compiler produced for it.`,
        },
        {
          t: 'ESP-IDF does not compile C++ source files unless a menuconfig option is set',
          why: `C++ is supported and widely used. The file did compile. It's the link step that failed to match a symbol.`,
        },
      ],
    },
    {
      q: 'You add `ESP_LOGD(TAG, "raw=%d", raw);` and nothing is printed, although `ESP_LOGI` lines from the same file appear. Most likely cause?',
      kind: 'code',
      choices: [
        {
          t: 'Debug is above the compile-time maximum log level, so the call was compiled out',
          ok: true,
          why: `The default maximum level is Info. More verbose calls are removed at compile time unless you raise the maximum in menuconfig.`,
        },
        {
          t: 'The tag string is too long for the debug level, which truncates tags',
          why: `Tags are ordinary strings with no practical length limit of that kind, and the Info lines use the same tag without trouble.`,
        },
        {
          t: '`%d` is not supported by the debug and verbose macros, which take strings only',
          why: `ESP_LOGx uses the normal printf formatting from the C library, so %d is supported at every level.`,
        },
      ],
    },
    {
      q: 'A field device calls `ESP_ERROR_CHECK(i2c_master_transmit(...))` for every sensor read. A connector works loose once a day. What does the user observe?',
      kind: 'arch',
      choices: [
        {
          t: 'The device reboots each time a read fails',
          ok: true,
          why: `ESP_ERROR_CHECK calls abort() on any result other than OK, and abort resets the chip.`,
        },
        {
          t: 'The read silently returns zero',
          why: `Silent failure is what you get when the return value is ignored. This macro does the opposite and treats any error as fatal.`,
        },
        {
          t: 'The driver retries until the sensor answers',
          why: `The macro has no retry built in and doesn't imply one. If you want retries, your code has to do them explicitly.`,
        },
      ],
    },
    {
      q: 'Which is a genuine reason to choose ESP-IDF over the Arduino framework for a product?',
      kind: 'concept',
      choices: [
        {
          t: 'You need control of sdkconfig, the partition table and secure boot',
          ok: true,
          why: `You configure those through the IDF build and menuconfig. The plain Arduino flow fixes them in advance.`,
        },
        {
          t: 'ESP-IDF programs run the CPU at a higher clock frequency than Arduino sketches can',
          why: `Both frameworks run on the same chip at the same clock. Arduino is a layer on top of the same SDK.`,
        },
        {
          t: 'The Arduino core has no Wi-Fi support, so networking needs ESP-IDF',
          why: `The Arduino core does expose Wi-Fi through its own library, which is implemented with the same esp_wifi driver.`,
        },
      ],
    },
  ],
});

// ───────────────────────────────────────────────────────────── 4. GPIO
lessons.push({
  id: 'esp-l-gpio',
  title: 'GPIO: digital outputs and inputs',
  minutes: 45,
  summary: `We'll go through gpio_config_t field by field, see what the registers underneath do, and find out why a floating input gives you readings you can't trust.`,
  skills: ['esp-gpio-config', 'esp-pin-plan'],
  blocks: [
    `## Why an input needs a defined level

A GPIO pad can drive a level, read a level, or both, and it has optional weak pull resistors. When you configure a GPIO you're deciding what the pad does electrically, and that's four separate decisions.

One of those decisions catches almost everyone once. An input that nothing drives has no defined level. A CMOS input with nothing driving it settles wherever stray charge and nearby fields push it.

Let's see what that looks like. Take a push button wired between a GPIO and ground, with the pin configured as an input and its level printed every 100 ms. With the button pressed, the output is a steady 0. With the button released, nothing connects the pin to any voltage, and the output is a mixture of 0s and 1s that changes when a hand moves near the wire.

The code is reading the pin correctly. The pin has nothing to read.`,

    `## What a pad can do

Each GPIO pad has four parts: an output driver that can be enabled or not, an input buffer, a weak pull-up resistor to 3.3 V and a weak pull-down to ground. Each has its own switch.

On the ESP32, digital signals reach the pad through one of two routes:

- **IO MUX**: a direct, fast connection from a few fixed peripheral signals to particular pads.
- **GPIO matrix**: a large switch that can route almost any peripheral signal to almost any pad, at the cost of a little delay. This is why you get to choose the UART, I2C and PWM pins on an ESP32.

Plain GPIO uses these registers (the names are from the ESP32 Technical Reference Manual, "IO MUX and GPIO Matrix" chapter):

| Register | Effect of writing a 1 to bit n |
|---|---|
| \`GPIO_ENABLE_W1TS\` / \`W1TC\` | Enable / disable the output driver of GPIO n |
| \`GPIO_OUT_W1TS\` | Drive GPIO n high |
| \`GPIO_OUT_W1TC\` | Drive GPIO n low |
| \`GPIO_IN\` (read) | Bit n is the level currently seen at the pad |

W1TS means "write 1 to set" and W1TC means "write 1 to clear". Any bit you write as 0 is left alone.

Why build the registers that way? Because it makes setting one pin a single write, with no read-modify-write sequence. An interrupt that arrives in the middle can't corrupt another pin's state, because there is no middle.

GPIO32 and above live in a second set of registers (\`GPIO_OUT1\` and so on). That's why the driver takes a 64-bit pin mask.`,

    {
      t: 'check',
      questions: [
        {
          q: 'GPIO4 and GPIO5 are both outputs, both driven high. Code then writes `0x20` to `GPIO_OUT_W1TC`. What are the two pins afterwards?',
          kind: 'arch',
          choices: [
            {
              t: 'GPIO5 low, GPIO4 still high',
              ok: true,
              why: `\`0x20\` has only bit 5 set, and W1TC clears exactly the bits written as 1. Bit 4 was written as 0, so GPIO4 is left alone.`,
            },
            {
              t: 'Both low, since the write replaces the whole register',
              why: `That would be true of a plain write to \`GPIO_OUT\`. A W1TC register only acts on the bits you write as 1 and ignores the zeros.`,
            },
            {
              t: 'GPIO5 high and GPIO4 low',
              why: `Writing a 1 to a W1TC bit clears that pin, it doesn't set it, and a 0 bit changes nothing at all.`,
            },
          ],
        },
      ],
    },

    {
      t: 'widget',
      name: 'register-bits',
      props: { challenge: 'set-bit' },
      caption: `Practise the bit expression that the GPIO driver builds for you.`,
    },

    `## gpio_config_t, field by field`,

    {
      t: 'code',
      lang: 'c',
      status: 'idf-built',
      caption: `An LED output and a button input, each configured with its own gpio_config_t`,
      code: R`#include <stdio.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/gpio.h"

#define LED_GPIO    GPIO_NUM_4       /* choose pins for your board */
#define BUTTON_GPIO GPIO_NUM_27

void app_main(void)
{
    const gpio_config_t led_cfg = {
        .pin_bit_mask = 1ULL << LED_GPIO,
        .mode         = GPIO_MODE_OUTPUT,
        .pull_up_en   = GPIO_PULLUP_DISABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE,
        .intr_type    = GPIO_INTR_DISABLE,
    };
    ESP_ERROR_CHECK(gpio_config(&led_cfg));

    const gpio_config_t btn_cfg = {
        .pin_bit_mask = 1ULL << BUTTON_GPIO,
        .mode         = GPIO_MODE_INPUT,
        .pull_up_en   = GPIO_PULLUP_ENABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE,
        .intr_type    = GPIO_INTR_DISABLE,
    };
    ESP_ERROR_CHECK(gpio_config(&btn_cfg));

    while (1) {
        int pressed = (gpio_get_level(BUTTON_GPIO) == 0);
        gpio_set_level(LED_GPIO, pressed);
        vTaskDelay(pdMS_TO_TICKS(10));
    }
}`,
      explain: [
        {
          lines: '12',
          md: '`pin_bit_mask` is a 64-bit mask with one bit per GPIO, so one call can configure several pins. The `1ULL` matters: `1 << 34` with a 32-bit `int` is undefined behaviour, and it silently configures the wrong pin or none.',
        },
        {
          lines: '13',
          md: '`mode` controls the output driver and the input buffer. `GPIO_MODE_OUTPUT` enables the driver only, so if you read the pin back you get 0. Use `GPIO_MODE_INPUT_OUTPUT` if you need to read what you drive, and `GPIO_MODE_OUTPUT_OD` for open-drain.',
        },
        {
          lines: '14-15',
          md: 'These two fields are the pull resistors. Both are off here, because a push-pull output always drives the pin itself and has no use for them.',
        },
        { lines: '16', md: 'No interrupt for now. The next lesson uses this field.' },
        {
          lines: '18',
          md: "Here's what `gpio_config` does to the hardware, for each pin in the mask. It selects the plain-GPIO function in that pad's IO MUX register, and sets or clears the input-enable, pull-up and pull-down bits there. It sets or clears the pin's bit in the output-enable register (`GPIO_ENABLE`). And it writes the interrupt type into the pin's `GPIO_PINn` register. Nothing is installed: no task, no interrupt handler.",
        },
        {
          lines: '23',
          md: 'The internal pull-up is on. With the button open, the pad is pulled to 3.3 V and reads 1. Pressing the button connects the pad to ground, which easily overpowers the weak pull-up, and it reads 0.',
        },
        {
          lines: '30',
          md: 'The button is **active low**, meaning pressed reads as 0. Converting it to a named boolean here keeps the inversion in one place.',
        },
        {
          lines: '31',
          md: "`gpio_set_level` writes the pin's bit to `GPIO_OUT_W1TS` or `GPIO_OUT_W1TC`. `gpio_get_level` on the line above reads the pin's bit from `GPIO_IN`.",
        },
        {
          lines: '32',
          md: 'Polling every 10 ms is fast enough for a human pressing a button, and the sleep lets other tasks run.',
        },
      ],
    },

    {
      t: 'widget',
      name: 'gpio-electrical',
      caption:
        'Switch one pin between push-pull, open-drain, floating input and pulled input, and watch where the voltage sits against the logic thresholds.',
    },

    `## How much current and voltage a pin can take

A GPIO is a small transistor pair, not a power supply. The ESP32 datasheet's DC characteristics table gives the output current at maximum drive strength as typically 40 mA sourcing and 28 mA sinking, and its absolute-maximum table limits the total over all pins.

Those figures say what a pad can deliver, not what you should ask of it. The output voltage sags as the current rises, and the datasheet gives no "recommended" per-pin current. Keeping each pin to a few milliamps is conservative practice, and that's plenty for an LED with a series resistor of a few hundred ohms. A motor, relay or LED strip needs a transistor.

Now the voltage side. The pins are **3.3 V logic**. An input is guaranteed to read 1 above 0.75 × VDD and 0 below 0.25 × VDD (about 2.5 V and 0.8 V on a 3.3 V supply). In between, the result is undefined.

The highest input voltage the datasheet allows is VDD + 0.3 V, and it makes no 5 V-tolerance statement. So treat every pin as **not 5 V tolerant**: a 5 V signal must go through a divider or level shifter.

Finally, the internal pull resistors are weak (typically 45 kΩ according to the datasheet). They're adequate for a button on a short wire. For long wires, noisy environments or I2C, fit external resistors.`,

    {
      t: 'figure',
      caption: `Input voltage bands for an ESP32 pin on a 3.3 V supply, using the datasheet figures from this lesson. Only the region up to VDD + 0.3 V is allowed; a 5 V signal lands well past it.`,
      svg: `<svg viewBox="0 0 680 260" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <text x="430" y="80" text-anchor="middle" fill="currentColor">VDD = 3.3 V</text>
  <text x="620" y="80" text-anchor="end" fill="var(--bad)">5 V signal</text>
  <rect x="60" y="100" width="90" height="50" fill="var(--ok)" fill-opacity="0.25" stroke="currentColor"/>
  <text x="105" y="130" text-anchor="middle" fill="currentColor">reads 0</text>
  <rect x="150" y="100" width="190" height="50" fill="var(--warn)" fill-opacity="0.25" stroke="currentColor"/>
  <text x="245" y="130" text-anchor="middle" fill="currentColor">undefined</text>
  <rect x="340" y="100" width="90" height="50" fill="var(--ok)" fill-opacity="0.25" stroke="currentColor"/>
  <text x="385" y="130" text-anchor="middle" fill="currentColor">reads 1</text>
  <rect x="430" y="100" width="33" height="50" fill="var(--warn)" fill-opacity="0.4" stroke="currentColor"/>
  <rect x="463" y="100" width="157" height="50" fill="var(--bad)" fill-opacity="0.3" stroke="currentColor"/>
  <text x="541" y="130" text-anchor="middle" fill="currentColor">overstress</text>
  <line x1="620" y1="88" x2="620" y2="100" stroke="var(--bad)" stroke-width="2"/>
  <text x="60" y="175" text-anchor="start" fill="currentColor">0 V</text>
  <text x="150" y="175" text-anchor="middle" fill="currentColor">0.8</text>
  <text x="340" y="175" text-anchor="middle" fill="currentColor">2.5</text>
  <text x="430" y="175" text-anchor="middle" fill="currentColor">3.3</text>
  <text x="464" y="175" text-anchor="middle" fill="currentColor">3.6</text>
  <text x="620" y="175" text-anchor="middle" fill="currentColor">5 V</text>
  <text x="463" y="215" text-anchor="middle" fill="var(--muted)">VDD + 0.3 V: highest allowed input</text>
  <text x="245" y="215" text-anchor="middle" fill="var(--muted)">no guaranteed level</text>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'A sensor output swings between 0 V and 2.2 V, and you connect it to an ESP32 input on a 3.3 V supply. Will its high level read reliably as 1?',
          kind: 'circuit',
          choices: [
            {
              t: 'No, 2.2 V is in the undefined band',
              ok: true,
              why: `A 1 is only guaranteed above 0.75 × VDD, about 2.5 V. At 2.2 V the datasheet promises nothing, so some pins or some days may read 0.`,
            },
            {
              t: 'Yes, anything above half the supply reads as 1',
              why: `A midpoint switching point is a common assumption, but the datasheet only guarantees levels at the two thresholds. Between them, the result isn't defined.`,
            },
            {
              t: 'Yes, anything above 0.8 V reads as 1',
              why: `0.8 V is the level below which a 0 is guaranteed. Being above it only means the input is no longer a guaranteed 0.`,
            },
          ],
        },
      ],
    },

    {
      t: 'worked',
      title: 'Choosing an LED resistor that keeps the pin at a few milliamps',
      problem: `You want to drive a red indicator LED from an ESP32 GPIO on a 3.3 V supply. The LED's datasheet gives a forward voltage of about 2.0 V (use your own LED's figure). You want the pin current around 4 mA, in line with keeping each pin to a few milliamps.`,
      steps: [
        {
          ask: 'How much voltage is left for the resistor when the pin drives high?',
          md: `The pin drives close to 3.3 V and the LED keeps about 2.0 V for itself, so the resistor sees \`3.3 − 2.0 = 1.3 V\`.`,
        },
        {
          ask: 'What resistance gives 4 mA with 1.3 V across it?',
          md: `Ohm's law: \`R = V / I = 1.3 V / 0.004 A = 325 Ω\`.`,
        },
        {
          ask: 'Which standard value do you fit, and what current does it give?',
          md: `Round **up** to the next common value, 330 Ω, so the current only gets smaller: \`I = 1.3 V / 330 Ω ≈ 3.9 mA\`. Rounding down would push the current up instead.`,
        },
        {
          md: `Check it on the bench before you trust it: with the LED lit, measure the voltage across the resistor and divide by 330 Ω. The output voltage sags a little under load, so expect slightly less than the calculation, never more.`,
        },
      ],
      takeaway: `Supply minus forward voltage, divided by the current you want, gives the resistor. Round toward the larger resistor so any error falls on the safe side, and confirm the current with a measurement.`,
    },

    {
      t: 'worked',
      title: 'Dividing a 5 V signal down to a safe input level',
      problem: `A sensor board runs from 5 V and its output swings 0 to 5 V. You want to read it on an ESP32 input (3.3 V supply) with a resistor divider: 10 kΩ from the sensor output to the GPIO, and 20 kΩ from the GPIO to ground. Check that the result is safe, reads as 1, and stays safe if the 5 V rail runs 5 % high.`,
      steps: [
        {
          ask: 'What voltage reaches the pin when the sensor outputs 5 V?',
          md: `The divider passes the fraction \`20 / (10 + 20) = 2/3\`, so the pin sees \`5 V × 2/3 ≈ 3.33 V\`.`,
        },
        {
          ask: 'Is 3.33 V within the allowed input range, and does it read as 1?',
          md: `The highest allowed input is \`VDD + 0.3 V = 3.6 V\`, and 3.33 V is below it. A guaranteed 1 needs more than \`0.75 × 3.3 V ≈ 2.48 V\`, and 3.33 V is above that. Both checks pass.`,
        },
        {
          ask: 'What if the 5 V rail is really 5.25 V?',
          md: `\`5.25 V × 2/3 = 3.5 V\`. Still under 3.6 V, so the divider keeps the pin safe even with a high rail. The margin is small, which is why you measure the rail rather than assume it.`,
        },
        {
          ask: 'How much current does the divider draw from the sensor?',
          md: `\`5 V / 30 kΩ ≈ 0.17 mA\`, a light load for most outputs. Leave the pin's internal pull resistors off: a pull-up or pull-down in parallel with the 20 kΩ would shift the divided voltage.`,
        },
      ],
      takeaway: `Check a divider against both limits: below VDD + 0.3 V at the highest source voltage you expect, and above 0.75 × VDD at the lowest. Then measure the divided level with a multimeter before you connect it to the pin.`,
    },

    {
      t: 'callout',
      kind: 'safe',
      md: `**Before you make a pin an output, know what is on the other end.** If another output can drive the same wire, two push-pull outputs can end up fighting, which is a short from 3.3 V to ground through two transistors. Bring a new connection up as an input first, read the level it sits at, and only then switch to output (or to open-drain, if the line is shared).

For signals from another board, measure the high level with a multimeter before you connect it. Anything above 3.6 V needs a divider or level shifter, and anything that needs more than a few milliamps needs a transistor.`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      md: `**Enabling the pull-up on GPIO34 to 39.** If you call \`gpio_config\` on an input-only ESP32 pin with \`GPIO_PULLUP_ENABLE\`, you don't get a pull-up, because the pad has none. In ESP-IDF v6.1 the call still returns \`ESP_OK\`. The only sign is one error line in the log from \`gpio_pullup_en\` ("input-only pad has no internal PU"), and the input floats exactly as in the example at the start of this lesson. On those pins, add an external resistor.`,
    },

    {
      t: 'callout',
      kind: 'note',
      md: `**Reading old tutorials.** You'll see \`gpio_pad_select_gpio(pin)\` followed by \`gpio_set_direction\`. The first function was removed from the public API in ESP-IDF v5, and \`gpio_reset_pin\` or \`gpio_config\` replaces it. The \`gpio_config_t\` structure itself is unchanged since v4.`,
    },

    {
      t: 'predict',
      q: 'This runs on a classic ESP32 with a button from GPIO34 to ground and nothing else connected to the pin. What is printed while the button is **released**?',
      code: R`const gpio_config_t cfg = {
    .pin_bit_mask = 1ULL << GPIO_NUM_34,
    .mode         = GPIO_MODE_INPUT,
    .pull_up_en   = GPIO_PULLUP_ENABLE,
};
gpio_config(&cfg);
while (1) {
    printf("%d\n", gpio_get_level(GPIO_NUM_34));
    vTaskDelay(pdMS_TO_TICKS(100));
}`,
      choices: [
        {
          t: 'A steady 1, because the pull-up was requested',
          why: `For that, something would have to pull the pin to 3.3 V. On this particular pin, the pull-up the code asks for doesn't exist in the silicon.`,
        },
        {
          t: 'A steady 0, because the button goes to ground',
          why: `While the button is open, nothing connects the pin to ground, so it has no reason to sit at 0.`,
        },
        {
          t: 'An unpredictable mix of 0 and 1',
          ok: true,
          why: `GPIO34 has no internal pull resistors, so the request does nothing and the open input floats.`,
        },
      ],
      reveal: `GPIO34 to 39 have no pull-up or pull-down. Checking the return value wouldn't have helped here. In v6.1 \`gpio_config\` returns \`ESP_OK\`, and the only complaint is one error line in the log saying that an input-only pad has no internal pull-up. So when a pin misbehaves, read the log.

You have two fixes. Move the button to a pin that has pull resistors, or add an external 10 kΩ from GPIO34 to 3.3 V.`,
    },

    {
      t: 'exercise',
      prompt: `Modify the worked example so that each **press** of the button toggles the LED (press once: on; press again: off), instead of the LED following the button. Keep polling every 10 ms; do not use interrupts yet.`,
      hints: [
        `The LED must change on an event, not on a level. What is the event, in terms of two samples taken one after the other?`,
        `Keep the previous sample in a variable. A press is "the previous sample was released and the current one is pressed".`,
        `Because you sample only every 10 ms, most contact bounce (a few milliseconds) falls between samples. That's a crude but effective debounce, so you don't need to add one.`,
      ],
      solution: `\`\`\`c
bool led_on = false;
bool was_pressed = false;

while (1) {
    bool pressed = (gpio_get_level(BUTTON_GPIO) == 0);
    if (pressed && !was_pressed) {        /* falling edge at the pin = new press */
        led_on = !led_on;
        gpio_set_level(LED_GPIO, led_on);
    }
    was_pressed = pressed;
    vTaskDelay(pdMS_TO_TICKS(10));
}
\`\`\`

You'll need to add \`#include <stdbool.h>\`.

Notice that the program keeps its own copy of the LED state instead of reading the pin back. It has to, because the pin is configured as output only and \`gpio_get_level\` would return 0.`,
    },

    `## A harder case: two boards sharing one line

Two boards must both be able to pull one "fault" line low, and either may do so at any time. Suppose both use push-pull outputs. When one drives high while the other drives low, you have a short circuit from 3.3 V to ground through two transistors. Design the pin configuration and external parts so that no combination of states can cause that.

The answer is **open-drain** (\`GPIO_MODE_INPUT_OUTPUT_OD\`) on both boards, with a single pull-up resistor. An open-drain output can only pull the line low or let go of it. The resistor supplies the high level, and each board reads the line back to learn whether anyone is asserting it.

This arrangement is called wired-AND, and it's exactly how I2C's SDA and SCL work. You'll meet it again in that lesson.`,

    {
      t: 'check',
      questions: [
        {
          q: 'On the shared fault line, board A has released the line and board B is pulling it low. What does board A read when it samples the line?',
          kind: 'circuit',
          choices: [
            {
              t: '0, so A knows another board is asserting',
              ok: true,
              why: `An open-drain output that has let go doesn't drive anything, so the line follows whoever pulls it low. Reading 0 while not asserting tells A that someone else is.`,
            },
            {
              t: '1, because A last wrote a 1 to its output',
              why: `With open-drain, writing 1 only releases the line. The level then comes from the pull-up and the other board, not from what A wrote.`,
            },
            {
              t: 'An undefined level, because two boards share it',
              why: `Sharing is exactly what open-drain with one pull-up allows. The line always has a defined level: the resistor holds it high unless a board pulls it low.`,
            },
          ],
        },
      ],
    },

    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF GPIO & RTC GPIO',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/gpio.html',
        },
        {
          title: 'ESP32 Technical Reference Manual',
          url: 'https://www.espressif.com/sites/default/files/documentation/esp32_technical_reference_manual_en.pdf',
          note: 'Chapter "IO MUX and GPIO Matrix"',
        },
        {
          title: 'ESP32 Series Datasheet',
          url: 'https://www.espressif.com/sites/default/files/documentation/esp32_datasheet_en.pdf',
          note: 'Section 5: absolute maximum ratings and DC characteristics (VIH, VIL, IOH, IOL, pull resistors)',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'Why does the GPIO driver write to `GPIO_OUT_W1TS` instead of reading `GPIO_OUT`, OR-ing a bit and writing it back?',
      kind: 'arch',
      choices: [
        {
          t: 'One write changes one pin, so no update to another pin can be lost in between',
          ok: true,
          why: `Read-modify-write takes several instructions. If an interrupt or another core changes a different bit in between, the write-back undoes that change. W1TS/W1TC avoid the read entirely.`,
        },
        {
          t: '`GPIO_OUT` is write-only, so there is nothing to read back and OR',
          why: 'You can read `GPIO_OUT`. Whether the read is possible is not the issue. Think about what may happen between the read and the write.',
        },
        {
          t: 'Writing through W1TS makes the pad switch faster and drive harder',
          why: `The choice of register has no effect on the electrical output level. Both routes end up setting the same output latch.`,
        },
      ],
    },
    {
      q: 'A pin is configured with `GPIO_MODE_OUTPUT` and driven high. `gpio_get_level` on it returns 0. Why?',
      kind: 'code',
      choices: [
        {
          t: 'The input buffer is not enabled in output-only mode',
          ok: true,
          why: `Reading needs the input path. GPIO_MODE_INPUT_OUTPUT enables both the driver and the input buffer.`,
        },
        {
          t: 'The LED is pulling the pin below the logic threshold',
          why: `A correctly sized LED and resistor load a push-pull output very little. And the function would return 0 even with nothing connected.`,
        },
        {
          t: '`gpio_get_level` only works after an interrupt is configured',
          why: `Reading a level has nothing to do with interrupts. The function samples the input register and returns what it finds.`,
        },
      ],
    },
    {
      q: 'What is wrong with `.pin_bit_mask = 1 << 33`?',
      kind: 'code',
      choices: [
        {
          t: '`1` is a 32-bit int, so the shift is undefined and does not select GPIO33',
          ok: true,
          why: `The shift has to be done in a 64-bit type: 1ULL << 33.`,
        },
        {
          t: 'GPIO33 is input-only, so `gpio_config` rejects it',
          why: `GPIO33 is an ordinary pin. The trouble is in how the C expression is evaluated, before the driver ever sees it.`,
        },
        {
          t: 'Pin masks start at bit 1 for GPIO0, so GPIO33 needs `1 << 34`',
          why: `Bit n of the mask corresponds to GPIO n, so the numbering isn't the problem.`,
        },
      ],
    },
    {
      q: 'A 5 V sensor output is wired directly to an ESP32 GPIO and "works". What is the right assessment?',
      kind: 'circuit',
      choices: [
        {
          t: "It exceeds the pin's rated input voltage and needs a divider or level shifter",
          ok: true,
          why: `The datasheet limits a pin's input to VDD + 0.3 V and makes no 5 V-tolerance statement. Overstress may damage the pad gradually instead of all at once, which is why it can seem to work.`,
        },
        {
          t: 'It is fine, because enabling the internal pull-down limits the voltage at the pad',
          why: `A weak pull resistor can't hold down a low-impedance 5 V driver, and it isn't a protection device.`,
        },
        {
          t: 'It is fine as long as the pin stays configured as an input and never drives',
          why: `The voltage limit applies to the pad whatever its mode. Configuration doesn't change what the silicon can withstand.`,
        },
      ],
    },
    {
      q: 'For a button wired between a GPIO and **3.3 V**, which configuration gives a defined level when the button is open?',
      kind: 'circuit',
      choices: [
        {
          t: 'Input with pull-down enabled; pressed reads 1',
          ok: true,
          why: `The pull-down holds the open pin at 0, and pressing the button overrides it to 1.`,
        },
        {
          t: 'Input with pull-up enabled; pressed reads 0',
          why: `The button goes to 3.3 V, so with a pull-up the pin is high whether the button is open or closed. You couldn't see the press.`,
        },
        {
          t: 'Input with both pulls disabled, since the button supplies the level',
          why: `The button only supplies a level while it's closed. When it's open, nothing defines the level and the input floats.`,
        },
      ],
    },
  ],
});

// ───────────────────────────────────────────────────────────── 5. Interrupts
lessons.push({
  id: 'esp-l-interrupts',
  title: 'Interrupt handling',
  minutes: 50,
  summary: `You'll set up GPIO interrupts, learn what an ISR may not do and what IRAM_ATTR is for, and hand the real work to a task.`,
  skills: ['esp-gpio-isr'],
  blocks: [
    `## Why interrupt handlers have their own rules

In the last lesson you found out about a button by polling it every 10 ms. That's fine for a finger, but polling can miss short pulses. A **GPIO interrupt** solves that: it makes the CPU run a function when an edge occurs on a pin, so your firmware doesn't have to keep checking. That makes it the right tool for counting pulses.

The function that runs is called a handler, or an **interrupt service routine (ISR)**. It runs under restrictions on what it may do and where its code may live, and on the ESP32 there's one restriction that other microcontrollers don't have. A handler that breaks these rules fails rarely, and at times that depend on what else the firmware is doing. That's what makes the rules worth learning properly.

Here's an example of that kind of failure. A device counts pulses from a flow meter in a GPIO interrupt and logs each pulse with \`ESP_LOGI\`. On the bench it works for hours. In the field, where it also saves readings to flash, it resets every few days with a panic, and it survives longer when the pulses are slower.

The faults are in what the handler does and where its code lives. We'll take those two in turn.`,

    `## What happens on an interrupt

When the enabled edge occurs, the GPIO peripheral sets a status bit and raises a CPU interrupt. The CPU finishes the current instruction, saves the interrupted context and jumps to the handler.

Think about what that means for whatever was running. It might be a task in the middle of \`printf\`, or a task holding a mutex. Either way, it's frozen until the handler returns.

The rules for any ISR on ESP-IDF follow from that:

- **Never block.** No \`vTaskDelay\`, no waiting on a queue or mutex. There's no task to put to sleep.
- **Use only the \`FromISR\` FreeRTOS functions**: \`xQueueSendFromISR\`, \`xSemaphoreGiveFromISR\`, \`xTaskNotifyFromISR\`.
- **No \`printf\`, no \`ESP_LOGx\`, no \`malloc\`.** They take locks. If the interrupted task holds the same lock, the handler waits for a task that can't run.
- **Be short.** While the handler runs, interrupts of the same or lower priority wait.

One pattern satisfies all four, and it's called **deferral**. The ISR records the minimum (which pin, a timestamp), passes it to a task through a queue, and returns. The task then does the slow work in normal context.`,

    {
      t: 'check',
      questions: [
        {
          q: 'A GPIO handler only needs to wake one task to say "data ready". Which call belongs in the handler?',
          kind: 'code',
          choices: [
            {
              t: '`xTaskNotifyFromISR`',
              ok: true,
              why: `It's one of the \`FromISR\` functions: it never blocks, and it can report through its last argument that a higher-priority task was woken.`,
            },
            {
              t: '`xQueueSend` with a timeout of 0',
              why: `A zero timeout avoids waiting, but the task-level API still assumes it is called from a task. In a handler you need the variants written for interrupt context.`,
            },
            {
              t: '`printf("ready\\n")`, read by a task',
              why: `printf takes a lock. If the interrupted task holds it, the handler waits for a task that can't run until the handler returns.`,
            },
          ],
        },
      ],
    },

    {
      t: 'widget',
      name: 'rtos-scheduler',
      props: { scenario: 'isr-defer' },
      caption: `An ISR hands an event to a task. Watch for the moment the handler task actually runs.`,
    },

    `## The ESP32-specific rule: the flash cache

Remember from the architecture lesson that your application code executes from external flash through a cache. That has a consequence here.

Whenever anything **writes or erases flash** (NVS, OTA, a file system), the cache is disabled for the duration, because the flash chip can't serve code fetches while it's being programmed. During that window, code and constant data located in flash are unreachable.

So what happens to an interrupt that arrives in that window? ESP-IDF gives you two behaviours, depending on how the interrupt was registered.

An interrupt registered normally is **postponed** until the cache is back. That's safe, but its latency can be tens of milliseconds during an erase.

An interrupt registered with the flag \`ESP_INTR_FLAG_IRAM\` stays enabled during flash operations. In exchange, **everything it touches must be in internal RAM**: the handler itself, every function it calls and every constant it reads. Two attributes put things there:

- \`IRAM_ATTR\` on a function places its code in IRAM (the \`0x4008xxxx\` range).
- \`DRAM_ATTR\` on a constant places it in data RAM instead of flash.

If an IRAM-registered handler reaches code in flash while the cache is off, you get a panic reporting that the cache is disabled but a cached memory region was accessed. It happens only when an interrupt coincides with a flash write. That's why the flow-meter device in the opening example fails only every few days.`,

    {
      t: 'figure',
      caption: `The same edge arriving during a flash write, handled three ways. A normally registered handler waits for the cache; an IRAM-registered one runs at once, and panics if it reaches anything stored in flash. Illustrative timing.`,
      svg: `<svg viewBox="0 0 700 300" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <rect x="260" y="40" width="200" height="40" fill="var(--warn)" fill-opacity="0.3" stroke="currentColor"/>
  <text x="360" y="65" text-anchor="middle" fill="currentColor">flash write, cache off</text>
  <text x="300" y="100" text-anchor="middle" fill="currentColor">edge</text>
  <line x1="300" y1="106" x2="300" y2="262" stroke="var(--muted)" stroke-dasharray="4 4"/>
  <text x="10" y="125" fill="currentColor">default flags</text>
  <line x1="300" y1="120" x2="460" y2="120" stroke="currentColor" stroke-dasharray="6 4"/>
  <text x="380" y="112" text-anchor="middle" fill="var(--muted)">postponed</text>
  <rect x="460" y="105" width="50" height="30" fill="var(--ok)" fill-opacity="0.3" stroke="currentColor"/>
  <text x="485" y="125" text-anchor="middle" fill="currentColor">ISR</text>
  <text x="10" y="185" fill="currentColor">IRAM flag, all in IRAM</text>
  <rect x="300" y="165" width="50" height="30" fill="var(--ok)" fill-opacity="0.3" stroke="currentColor"/>
  <text x="325" y="185" text-anchor="middle" fill="currentColor">ISR</text>
  <text x="365" y="185" fill="currentColor">runs on time</text>
  <text x="10" y="245" fill="currentColor">IRAM flag, calls flash</text>
  <rect x="300" y="225" width="50" height="30" fill="var(--bad)" fill-opacity="0.3" stroke="currentColor"/>
  <text x="325" y="245" text-anchor="middle" fill="currentColor">ISR</text>
  <text x="365" y="245" fill="var(--bad)">panic: cache disabled</text>
  <text x="680" y="288" text-anchor="end" fill="var(--muted)">time →</text>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'An `IRAM_ATTR` handler registered with `ESP_INTR_FLAG_IRAM` calls nothing, but it reads `static const uint8_t lut[64]`, declared without any attribute. What is the risk?',
          kind: 'code',
          choices: [
            {
              t: 'A panic if it fires during a flash write',
              ok: true,
              why: `A plain constant is placed in flash. The handler can read it normally, but not while the cache is off for a flash write, which is exactly when an IRAM-registered handler can still run.`,
            },
            {
              t: 'None, because the handler itself is in IRAM',
              why: `Putting the code in IRAM covers the instructions only. Everything the handler reads must be in internal RAM too, and constants go to flash unless told otherwise.`,
            },
            {
              t: 'A panic on every interrupt, from the first one',
              why: `While the cache is enabled, reading a constant in flash works normally. The failure needs a second event happening at the same moment.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'decision',
      md: `**Mark ISRs \`IRAM_ATTR\` as a habit, and keep them trivial.** With the default GPIO ISR service (flag 0), a handler in flash works. It's only delayed during flash writes.

Marking it \`IRAM_ATTR\` costs a few bytes of RAM and removes the cache-miss delay on entry. It also means the handler is already correct if someone later installs the service with \`ESP_INTR_FLAG_IRAM\` for lower latency. The alternative, a large handler that calls library functions, can't be made IRAM-safe at all.`,
    },

    `## Worked example: a button interrupt with a queue`,

    {
      t: 'code',
      lang: 'c',
      status: 'idf-built',
      caption: `A GPIO interrupt that hands its work to a task through a queue`,
      code: R`#include <stdio.h>
#include <inttypes.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "driver/gpio.h"
#include "esp_attr.h"
#include "esp_log.h"

#define BUTTON_GPIO GPIO_NUM_27      /* choose a pin for your board */

static const char *TAG = "button";
static QueueHandle_t s_evt_queue;

static void IRAM_ATTR button_isr(void *arg)
{
    uint32_t gpio_num = (uint32_t)arg;
    BaseType_t woken = pdFALSE;
    xQueueSendFromISR(s_evt_queue, &gpio_num, &woken);
    if (woken == pdTRUE) {
        portYIELD_FROM_ISR();
    }
}

static void button_task(void *arg)
{
    uint32_t gpio_num;
    TickType_t last = 0;
    while (1) {
        if (xQueueReceive(s_evt_queue, &gpio_num, portMAX_DELAY) == pdTRUE) {
            TickType_t now = xTaskGetTickCount();
            if (now - last >= pdMS_TO_TICKS(50)) {
                ESP_LOGI(TAG, "press on GPIO %" PRIu32, gpio_num);
                last = now;
            }
        }
    }
}

void app_main(void)
{
    s_evt_queue = xQueueCreate(10, sizeof(uint32_t));
    xTaskCreate(button_task, "button", 3072, NULL, 10, NULL);

    const gpio_config_t cfg = {
        .pin_bit_mask = 1ULL << BUTTON_GPIO,
        .mode         = GPIO_MODE_INPUT,
        .pull_up_en   = GPIO_PULLUP_ENABLE,
        .intr_type    = GPIO_INTR_NEGEDGE,
    };
    ESP_ERROR_CHECK(gpio_config(&cfg));
    ESP_ERROR_CHECK(gpio_install_isr_service(0));
    ESP_ERROR_CHECK(gpio_isr_handler_add(BUTTON_GPIO, button_isr, (void *)BUTTON_GPIO));
}`,
      explain: [
        {
          lines: '15',
          md: '`IRAM_ATTR` places the handler in internal RAM. The only thing the handler calls is `xQueueSendFromISR`, which ESP-IDF also keeps in IRAM.',
        },
        {
          lines: '17',
          md: 'The argument you registered with the handler comes back here. Passing the pin number lets one handler serve several pins.',
        },
        {
          lines: '18-19',
          md: 'This copies four bytes into the queue without blocking. If the queue is full, the call fails immediately and the event is dropped. `woken` is set if the send unblocked a task of higher priority than the one that was interrupted.',
        },
        {
          lines: '20-22',
          md: 'This asks for a context switch on exit, so the waiting task runs immediately instead of at the next tick. Without it, the response can be up to one tick (10 ms by default) late.',
        },
        { lines: '30', md: 'The task sleeps here, using no CPU, until the ISR posts an event.' },
        {
          lines: '31-35',
          md: 'This is the debounce, done in the task: ignore any event closer than 50 ms to the last accepted one. Logging is safe here because we are in task context.',
        },
        {
          lines: '42-43',
          md: 'Create the queue and the task **before** you enable the interrupt. If the interrupt fired first, it would post to a NULL queue.',
        },
        {
          lines: '49',
          md: 'We want the falling edge, because the pin is pulled up and the button pulls it low.',
        },
        {
          lines: '51',
          md: "`gpio_config` writes the edge type into the pin's `GPIO_PINn` register. From now on a falling edge sets the pin's bit in `GPIO_STATUS`, but no CPU interrupt is connected to it yet.",
        },
        {
          lines: '52',
          md: "`gpio_install_isr_service` allocates one CPU interrupt (with `esp_intr_alloc`, on the core that calls it) for the GPIO peripheral's interrupt source, and attaches the driver's own dispatcher to it. On each interrupt the dispatcher reads `GPIO_STATUS`, clears the bits it is handling through `GPIO_STATUS_W1TC`, and calls the handler registered for each pin. The argument is the interrupt flags, and 0 is the default. Call this once in the whole program.",
        },
        {
          lines: '53',
          md: "This stores the handler and its argument in the dispatcher's table and sets this pin's interrupt-enable bits in `GPIO_PINn`. Now the pin's status bit reaches the CPU.",
        },
      ],
    },

    {
      t: 'check',
      questions: [
        {
          q: 'A noisy wire produces a burst of 15 falling edges before `button_task` gets a chance to run. The queue was created with 10 items. What happens to the 15 events?',
          kind: 'code',
          choices: [
            {
              t: 'Ten are queued and five are dropped',
              ok: true,
              why: `\`xQueueSendFromISR\` never blocks. Once the 10 slots are full, each further send fails at once and that event is lost.`,
            },
            {
              t: 'The ISR waits until the task frees a slot',
              why: `A handler is never allowed to wait, and the FromISR send doesn't try to. There is no task context to suspend.`,
            },
            {
              t: 'The queue grows to hold all fifteen',
              why: `A FreeRTOS queue has the fixed length it was created with. Nothing resizes it at run time.`,
            },
          ],
        },
      ],
    },

    `## Why one press gives several interrupts: debounce

A mechanical switch doesn't close once. The contacts bounce for a few milliseconds and produce a burst of edges, and each of those edges is a real interrupt.

Removing the extra edges is called **debouncing**. The example does it by time, in the task. There are alternatives: an RC filter on the pin, or disabling the pin's interrupt in the ISR (\`gpio_intr_disable\`) and re-enabling it from the task after a delay.

Pick one of them. A product that counts button presses without any debounce counts wrongly.`,

    {
      t: 'widget',
      name: 'state-machine',
      props: { machine: 'debounce' },
      caption: `Step a debounce state machine with raw edges and see which ones it accepts.`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      md: `**Logging from an ISR "just to see if it fires".** \`ESP_LOGI\` in a handler may appear to work, and then deadlock or panic when it interrupts a task that is itself logging.

There are safer ways to observe an ISR. Toggle a spare GPIO and watch it with a logic analyser, or increment a counter that a task prints. You can also use \`ESP_DRAM_LOGI\`/\`ESP_EARLY_LOGI\`, which are designed for restricted contexts and are for debugging only.`,
    },

    {
      t: 'callout',
      kind: 'note',
      md: `**Reading old tutorials.** Many of them call \`gpio_isr_register\` to install one global handler and then read the GPIO status registers by hand. The per-pin service shown here (\`gpio_install_isr_service\` + \`gpio_isr_handler_add\`) is simpler and has been stable since v4. You can't mix the two approaches.`,
    },

    {
      t: 'predict',
      q: 'This handler is attached to a 1 kHz square wave. What do you expect?',
      code: R`static void pulse_isr(void *arg)
{
    static int count;
    count++;
    ESP_LOGI("pulse", "count=%d", count);
    vTaskDelay(1);
}`,
      choices: [
        {
          t: 'It prints 100 lines per second, because each call waits one tick',
          why: `For that to work, the logging lock and the scheduler would both have to be usable from interrupt context, and neither is.`,
        },
        {
          t: 'It crashes or hangs: an ISR must not block or take locks',
          ok: true,
          why: `vTaskDelay needs a task to suspend, and interrupt context has none. ESP_LOGI takes a lock that the interrupted task may be holding.`,
        },
        {
          t: 'It works but counts only every second pulse',
          why: `Nothing in this code would skip alternate edges. The failure is more fundamental than a missed count.`,
        },
      ],
      reveal: `The handler breaks two rules.

First, \`vTaskDelay\` from an ISR is invalid. FreeRTOS has no task context to block, and the usual outcome is an assertion failure or panic.

Second, \`ESP_LOGI\` formats text and takes a lock. At 1 kHz it would also keep the CPU in interrupt context most of the time, which trips the interrupt watchdog.

The handler should increment the counter and return. A task should print the count once a second.`,
    },

    {
      t: 'exercise',
      prompt: `Change the worked example into a pulse counter for the flow meter: the ISR must count every falling edge with no debounce and no queue traffic per pulse, and a task must log the number of pulses seen in each one-second interval. Describe or write the changed ISR and task.`,
      hints: [
        `Sending one queue item per pulse at kilohertz rates wastes CPU. What's the least the ISR can do per pulse?`,
        `Increment a counter, and have the task read it once a second. Which qualifier does a variable shared with an ISR need, and is a 32-bit increment safe here?`,
        `Declare it \`static volatile uint32_t\`. To get pulses per interval, keep the previous reading in the task and subtract. A single aligned 32-bit read is one instruction on these CPUs, so the task sees either the old value or the new one, never a mixture.`,
      ],
      solution: `\`\`\`c
static volatile uint32_t s_pulses;

static void IRAM_ATTR pulse_isr(void *arg)
{
    s_pulses++;
}

static void report_task(void *arg)
{
    uint32_t prev = 0;
    while (1) {
        vTaskDelay(pdMS_TO_TICKS(1000));
        uint32_t now = s_pulses;            /* one 32-bit read */
        ESP_LOGI(TAG, "%" PRIu32 " pulses/s", now - prev);
        prev = now;
    }
}
\`\`\`

Why is there no lock? Only the ISR writes \`s_pulses\`, and the task reads it in one access, so nothing can be caught half-done. Unsigned subtraction gives the right difference even when the counter wraps.

That changes if the task also has to **reset** the counter. A reset would be a read-modify-write shared with the ISR, and it would need a critical section (\`portENTER_CRITICAL\`), a topic the RTOS section treats in depth.

For serious pulse counting, the ESP32 also has a hardware pulse counter peripheral (PCNT) that needs no interrupt per pulse.`,
    },

    {
      t: 'worked',
      title: 'Sizing a queue for a burst of edges',
      problem: `An encoder ISR posts one 4-byte item per edge to a queue, using the pattern from the button example. At full speed the edges arrive 200 µs apart. Assume that the consuming task can be kept from running for up to 20 ms at a time (for example while a higher-priority task is busy). How long must the queue be so that no edge is dropped, and is there a better design?`,
      steps: [
        {
          ask: 'How many edges arrive while the task cannot run?',
          md: `\`20 ms / 0.2 ms = 100\` edges. Each one is a separate \`xQueueSendFromISR\` call.`,
        },
        {
          ask: 'What queue length does that require, and how much storage?',
          md: `At least 100 items, or the 101st send fails and that edge is lost. The item storage alone is \`100 × 4 bytes = 400 bytes\`, plus the queue's own bookkeeping.`,
        },
        {
          ask: 'What does the ISR cost per edge in this design?',
          md: `One queue operation every 200 µs, which is 5,000 per second at full speed, each with a possible context switch. That's a lot of CPU time spent moving numbers that only get added up.`,
        },
        {
          ask: 'What design avoids both costs?',
          md: `Count in the ISR instead: a \`static volatile uint32_t\` that the handler increments, and a task that reads it periodically. Four bytes of storage, no queue traffic, and nothing to drop however long the task is delayed. For still higher rates, the hardware pulse counter needs no interrupt at all.`,
        },
      ],
      takeaway: `Queue length is the event rate times the longest delay of the consumer. When that number gets large, send a summary (a count) instead of one item per event.`,
    },

    `## A harder case: working out a latency budget

A rotary encoder produces edges 200 µs apart at full speed. Your design saves a setting to NVS whenever the user stops turning.

Using the flash-cache rule, explain what can go wrong for an encoder ISR registered with default flags. Then list two different ways to make the design robust.

Three things to consider: when the save happens relative to movement, the IRAM flag and what it demands of the handler, and whether a hardware peripheral could do the counting.`,

    {
      t: 'callout',
      kind: 'safe',
      md: `**Test the rare case on purpose, on a development board.** A handler that breaks the flash-cache rule only fails when an interrupt meets a flash write, so a bench test without flash writes proves nothing. On a development unit, run a test build that writes to NVS repeatedly while the interrupt pin is driven fast, and leave it running. Keep this to test hardware and a test build: repeated writes wear the flash, so don't run it on a unit you plan to ship.

If you drive the pin from a signal generator or another board, set and measure its output as 0 to 3.3 V before you connect it, as in the GPIO lesson.`,
    },

    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF GPIO API: interrupts',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/gpio.html',
        },
        {
          title: 'ESP-IDF Interrupt Allocation',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/intr_alloc.html',
          note: 'IRAM-safe interrupt handlers',
        },
        {
          title: 'SPI Flash API: concurrency constraints',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/spi_flash/spi_flash_concurrency.html',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'Why can application code not run from flash while NVS is writing a value?',
      kind: 'arch',
      choices: [
        {
          t: 'The flash cache is off during the write, so code stored in flash is unreachable',
          ok: true,
          why: `The flash chip can't serve reads while it's programming or erasing, so ESP-IDF turns the cache off for that period.`,
        },
        {
          t: 'NVS disables all interrupts globally until the write completes',
          why: `Interrupts whose handlers are IRAM-safe stay enabled, so this isn't a blanket interrupt mask. The limitation has to do with where code is stored.`,
        },
        {
          t: 'The CPU clock is lowered during flash writes, stalling code in flash',
          why: `No clock change is involved. Think about where the instructions live and what is happening to that chip during the write.`,
        },
      ],
    },
    {
      q: 'An ISR registered with `ESP_INTR_FLAG_IRAM` calls a helper function that is not marked `IRAM_ATTR`. When does this fail?',
      kind: 'code',
      choices: [
        {
          t: 'Only when the interrupt fires during a flash write or erase',
          ok: true,
          why: `The helper lives in flash. It's reachable most of the time, and unreachable exactly while the cache is disabled.`,
        },
        {
          t: 'Every time the interrupt fires',
          why: `While the cache is enabled, calling a function in flash from an ISR works normally. The failure needs something else to be going on at the same moment.`,
        },
        {
          t: 'Never; the linker moves called functions to IRAM automatically',
          why: `Placement is explicit and set per function. The linker doesn't follow call graphs to relocate the functions a handler calls.`,
        },
      ],
    },
    {
      q: 'What is the purpose of the `woken` flag and `portYIELD_FROM_ISR()` after `xQueueSendFromISR`?',
      kind: 'code',
      choices: [
        {
          t: 'To switch to the unblocked task on leaving the ISR if it has higher priority',
          ok: true,
          why: `Without the yield, the higher-priority task would wait until the next scheduler tick before it ran.`,
        },
        {
          t: 'To acknowledge the interrupt in the GPIO peripheral so that the same pin can fire again',
          why: `The GPIO ISR service clears the interrupt status itself. The flag is about the scheduler, not the peripheral.`,
        },
        {
          t: 'To re-enable the interrupts that were masked when the handler was entered',
          why: `The handler didn't disable anything, so there's nothing to re-enable. The flag carries information for the scheduler.`,
        },
      ],
    },
    {
      q: 'A button interrupt on a falling edge reports 3–6 events per press. The most likely cause?',
      kind: 'circuit',
      choices: [
        {
          t: 'Contact bounce producing several real edges',
          ok: true,
          why: `Mechanical contacts chatter for milliseconds, and each transition through the threshold is a genuine edge.`,
        },
        {
          t: 'The queue is duplicating items',
          why: `A FreeRTOS queue delivers each item exactly once. The extra events were generated before they reached the queue.`,
        },
        {
          t: 'The internal pull-up is too strong, so the line rings on release',
          why: `Pull-up strength affects current and rise time. It doesn't change how many times the contacts physically make and break.`,
        },
      ],
    },
    {
      q: 'The queue in the worked example is created after `gpio_isr_handler_add`. What can happen?',
      kind: 'code',
      choices: [
        {
          t: 'An early interrupt calls `xQueueSendFromISR` with a NULL handle and crashes',
          ok: true,
          why: `The interrupt is live as soon as the handler is added, so everything the handler uses must exist before that.`,
        },
        {
          t: 'Nothing; pin interrupts stay disabled until `app_main` returns to the scheduler',
          why: `ESP-IDF doesn't defer anything like that. A pin interrupt is active from the moment it's enabled.`,
        },
        {
          t: 'The queue is created with the wrong item size',
          why: `The item size is set by the argument to xQueueCreate. It doesn't depend on the order of the calls.`,
        },
      ],
    },
  ],
});

// ───────────────────────────────────────────────────────────── 6. ADC
lessons.push({
  id: 'esp-l-adc',
  title: 'Analog input and the ADC',
  minutes: 45,
  summary: `We'll cover the oneshot driver, attenuation and calibration, and how to end up with a number you can trust.`,
  skills: ['esp-adc-read'],
  blocks: [
    `## Why a raw ADC reading is not a voltage

The ADC (analog-to-digital converter) turns a voltage on a pin into a number, called the **raw code**. A common way to convert that code to volts is \`raw * 3.3 / 4095\`, and you'll see it in a lot of example code.

Here's what happens when you use it. Two boards that measure a battery through a divider with that formula can report 3.71 V and 3.94 V while a multimeter shows 3.80 V on both, and the last digit flickers by twenty counts between readings.

The formula assumes an ideal converter with a 3.3 V reference. The ESP32's ADC has neither property:

- Its reference is an internal voltage that is 1100 mV by design and differs from chip to chip.
- Its input range is set by a programmable attenuator.
- Its transfer curve bends near the ends.

So getting volts out takes the driver's calibration, and getting stable volts takes averaging. This lesson covers both.`,

    `## How the ESP32 ADC is arranged

- It's a successive-approximation converter. The classic ESP32 gives 12-bit results (0 to 4095). Other chips differ, and \`ADC_BITWIDTH_DEFAULT\` selects the chip's native width.
- There are two units. On the ESP32, **ADC1** is on GPIO32 to 39. **ADC2** shares pins with other functions and is used by Wi-Fi. Use ADC1 unless you have a reason not to. On the ESP32-C3, ADC2 oneshot reads aren't supported at all.
- The converter itself measures up to roughly its reference voltage. To measure anything larger, an **attenuator** in front scales the input down:

| Attenuation | Effective measurement range on the ESP32 | Use |
|---|---|---|
| \`ADC_ATTEN_DB_0\` | 100 to 950 mV | Small signals; finest resolution in mV per count |
| \`ADC_ATTEN_DB_2_5\` | 100 to 1250 mV | |
| \`ADC_ATTEN_DB_6\` | 150 to 1750 mV | |
| \`ADC_ATTEN_DB_12\` | 150 to 2450 mV | Widest range |

These are the ranges over which the ESP32 datasheet (ADC characteristics table) specifies the calibrated error. Other chips have their own table.

Two things follow from the table. Even at the widest setting, the top of the range is **well below 3.3 V**, and the response flattens beyond it. And the converter can't measure down to 0 V either. So design your dividers to keep the signal in the middle of the range.

- Each chip's reference error is measured at the factory and stored in eFuse. The **calibration** driver uses that stored value to convert raw codes to millivolts.`,

    {
      t: 'figure',
      caption: `The specified measurement range of each attenuation setting on the classic ESP32, drawn to scale against the 3.3 V supply. Even the widest range stops well short of 3.3 V.`,
      svg: `<svg viewBox="0 0 700 260" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <text x="650" y="40" text-anchor="middle" fill="var(--muted)">VDD</text>
  <line x1="650" y1="48" x2="650" y2="215" stroke="var(--muted)" stroke-dasharray="5 4"/>
  <text x="10" y="77" fill="currentColor">0 dB</text>
  <rect x="184.5" y="60" width="123.7" height="24" fill="var(--sig1)" fill-opacity="0.35" stroke="currentColor"/>
  <text x="318" y="77" fill="currentColor">100 to 950 mV</text>
  <text x="10" y="117" fill="currentColor">2.5 dB</text>
  <rect x="184.5" y="100" width="167.3" height="24" fill="var(--sig2)" fill-opacity="0.35" stroke="currentColor"/>
  <text x="362" y="117" fill="currentColor">100 to 1250 mV</text>
  <text x="10" y="157" fill="currentColor">6 dB</text>
  <rect x="191.8" y="140" width="232.7" height="24" fill="var(--sig3)" fill-opacity="0.35" stroke="currentColor"/>
  <text x="434" y="157" fill="currentColor">150 to 1750 mV</text>
  <text x="10" y="197" fill="currentColor">12 dB</text>
  <rect x="191.8" y="180" width="334.6" height="24" fill="var(--sig4)" fill-opacity="0.35" stroke="currentColor"/>
  <text x="536" y="197" fill="currentColor">150 to 2450 mV</text>
  <line x1="170" y1="215" x2="650" y2="215" stroke="currentColor"/>
  <text x="170" y="238" text-anchor="middle" fill="currentColor">0 V</text>
  <text x="315.5" y="238" text-anchor="middle" fill="currentColor">1 V</text>
  <text x="461" y="238" text-anchor="middle" fill="currentColor">2 V</text>
  <text x="606" y="238" text-anchor="middle" fill="currentColor">3 V</text>
  <text x="656" y="238" text-anchor="start" fill="currentColor">3.3</text>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'A sensor on a classic ESP32 outputs between 0.3 V and 1.6 V. Which attenuation gives you the finest resolution while still covering the whole signal?',
          kind: 'circuit',
          choices: [
            {
              t: '`ADC_ATTEN_DB_6`',
              ok: true,
              why: `Its range of 150 to 1750 mV covers 0.3 to 1.6 V, and it is the narrowest setting that does, so each count stands for fewer millivolts than at 12 dB.`,
            },
            {
              t: '`ADC_ATTEN_DB_2_5`',
              why: `Its range tops out at 1250 mV, so the upper part of this signal would be clipped.`,
            },
            {
              t: '`ADC_ATTEN_DB_12`',
              why: `It covers the signal, but its range is wider than needed, so each count is coarser. The widest setting isn't automatically the best one.`,
            },
            {
              t: '`ADC_ATTEN_DB_0`',
              why: `Its range ends at 950 mV, well below the top of this signal, so most of the swing would be lost.`,
            },
          ],
        },
      ],
    },

    {
      t: 'widget',
      name: 'adc-lab',
      props: { bits: 12, vref: 3.3 },
      caption:
        'This is an ideal ADC, showing quantisation steps and aliasing. A real ESP32 adds reference error and non-linearity on top of this model.',
    },

    `## Worked example: calibrated voltage on one channel`,

    {
      t: 'code',
      lang: 'c',
      status: 'idf-built',
      caption: `A oneshot read with calibration (classic ESP32, which uses line fitting)`,
      code: R`#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "esp_adc/adc_oneshot.h"
#include "esp_adc/adc_cali.h"
#include "esp_adc/adc_cali_scheme.h"
#include "esp_log.h"

#define ADC_CHAN ADC_CHANNEL_6       /* ADC1 channel 6 is GPIO34 on the ESP32 */
#define ADC_ATTEN ADC_ATTEN_DB_12

static const char *TAG = "adc";

void app_main(void)
{
    adc_oneshot_unit_handle_t adc;
    const adc_oneshot_unit_init_cfg_t unit_cfg = {
        .unit_id = ADC_UNIT_1,
    };
    ESP_ERROR_CHECK(adc_oneshot_new_unit(&unit_cfg, &adc));

    const adc_oneshot_chan_cfg_t chan_cfg = {
        .atten    = ADC_ATTEN,
        .bitwidth = ADC_BITWIDTH_DEFAULT,
    };
    ESP_ERROR_CHECK(adc_oneshot_config_channel(adc, ADC_CHAN, &chan_cfg));

    adc_cali_handle_t cali = NULL;
#if ADC_CALI_SCHEME_LINE_FITTING_SUPPORTED
    const adc_cali_line_fitting_config_t cali_cfg = {
        .unit_id  = ADC_UNIT_1,
        .atten    = ADC_ATTEN,
        .bitwidth = ADC_BITWIDTH_DEFAULT,
    };
    if (adc_cali_create_scheme_line_fitting(&cali_cfg, &cali) != ESP_OK) {
        cali = NULL;
    }
#endif

    while (1) {
        int sum = 0;
        for (int i = 0; i < 16; i++) {
            int raw;
            ESP_ERROR_CHECK(adc_oneshot_read(adc, ADC_CHAN, &raw));
            sum += raw;
        }
        int raw_avg = sum / 16;

        int mv = 0;
        if (cali != NULL && adc_cali_raw_to_voltage(cali, raw_avg, &mv) == ESP_OK) {
            ESP_LOGI(TAG, "raw %d  ->  %d mV", raw_avg, mv);
        } else {
            ESP_LOGW(TAG, "raw %d (uncalibrated)", raw_avg);
        }
        vTaskDelay(pdMS_TO_TICKS(500));
    }
}`,
      explain: [
        {
          lines: '8',
          md: 'Channels are numbered per ADC unit, not by GPIO. The mapping is chip-specific, and `adc_oneshot_io_to_channel()` converts a GPIO number for you.',
        },
        {
          lines: '15-19',
          md: "This creates a handle for ADC unit 1 and enables the SAR ADC's clock and power. You get one handle per unit, and you configure channels on it. No interrupt or task is installed: a oneshot conversion is started and polled by the calling task.",
        },
        {
          lines: '21-25',
          md: 'Attenuation and width are set per channel. Configuring the channel also hands the pad to the analog (RTC IO) side: its digital input and pull resistors are switched off so they cannot load the signal.',
        },
        {
          lines: '43',
          md: "`adc_oneshot_read` does the whole conversion. It takes the driver's lock for the unit, writes the channel's attenuation, starts one conversion, waits for the done flag and returns the 12-bit code. It blocks for tens of microseconds and must not be called from an ISR.",
        },
        {
          lines: '28-37',
          md: 'Calibration schemes are chip-specific. The ESP32 and S2 use **line fitting**. The S3, C3 and C6 use **curve fitting** (`adc_cali_curve_fitting_config_t` and `adc_cali_create_scheme_curve_fitting`, guarded by `ADC_CALI_SCHEME_CURVE_FITTING_SUPPORTED`). Creation can fail if the eFuse values are absent, so the code carries on uncalibrated and says so.',
        },
        {
          lines: '40-46',
          md: 'Here sixteen conversions are summed and divided. Averaging N readings of random noise reduces the noise by about the square root of N.',
        },
        {
          lines: '49',
          md: 'This converts a raw code to millivolts **at the pin**, using the per-chip reference value. If there is an external divider, scale by its ratio afterwards.',
        },
      ],
    },

    {
      t: 'check',
      questions: [
        {
          q: 'You move the sensor in this example from GPIO34 to GPIO35, rebuild, and leave `#define ADC_CHAN ADC_CHANNEL_6` as it is. What does the program read now?',
          kind: 'code',
          choices: [
            {
              t: 'Still GPIO34, which is now unconnected',
              ok: true,
              why: `A channel number names an input of the ADC unit, and channel 6 of ADC1 is GPIO34 on the ESP32. Moving the wire doesn't change which input the code selects.`,
            },
            {
              t: 'GPIO35, because the driver follows the pin',
              why: `The driver has no idea where you moved the wire. It converts whichever channel the code names, and the channel-to-GPIO mapping is fixed per chip.`,
            },
            {
              t: 'Nothing: the read returns an error code',
              why: `Channel 6 is still a valid ADC1 channel, so the read succeeds. It measures a pin that nothing drives any more.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'note',
      md: `**Reading old tutorials.** Before ESP-IDF v5 the calls were \`adc1_config_width\`, \`adc1_config_channel_atten\`, \`adc1_get_raw\` from \`driver/adc.h\`, with calibration in \`esp_adc_cal.h\`. That legacy driver was deprecated in v5.0 and **removed in v6.0**, so code written that way no longer builds. Also, \`ADC_ATTEN_DB_11\` was renamed \`ADC_ATTEN_DB_12\` during v5 (it's the same setting), and v6.1 has only the new name.`,
    },

    `## Dealing with noise and source impedance

The ADC sits a few millimetres from a radio transmitter. Readings jitter, most of all while Wi-Fi transmits. You have three measures against that, listed here in order of cost:

1. **Average** in software, as the example does.
2. **Add a small capacitor** (around 100 nF) from the ADC pin to ground. Here's why it helps. The converter samples by briefly connecting a small internal capacitor to the pin. A high-impedance source such as a 100 kΩ divider can't recharge it in time, and the external capacitor acts as a local reservoir.
3. **Keep the signal mid-range**, away from the ends of the curve.`,

    {
      t: 'worked',
      title: 'How many samples to average',
      problem: `Single readings of a steady input jitter by about ±20 counts, the flicker from the start of this lesson. You want the averaged result to jitter by no more than about ±5 counts. How many readings should each average contain?`,
      steps: [
        {
          ask: 'By what factor must the noise fall?',
          md: `From ±20 to ±5 counts is a factor of \`20 / 5 = 4\`.`,
        },
        {
          ask: 'How many readings give a factor of 4?',
          md: `Averaging N readings of random noise reduces it by about √N. You need √N = 4, so \`N = 4² = 16\`, which is what the worked example already does.`,
        },
        {
          ask: 'What would 64 readings buy?',
          md: `√64 = 8, so about \`20 / 8 = 2.5\` counts: twice as good as 16, for four times the conversions. Each extra halving costs four times as many readings.`,
        },
        {
          md: `Averaging only removes random variation. A reference error or a bent curve shifts every reading the same way, so the average is wrong by the same amount. You still need calibration, and a multimeter reading at the pin to check the result against.`,
        },
      ],
      takeaway: `Square the improvement factor you need to get the number of readings. Use averaging for jitter and calibration for accuracy; one doesn't replace the other.`,
    },

    {
      t: 'worked',
      title: 'A divider for a 12 V supply rail',
      problem: `You want to monitor a supply that can reach 12.6 V and normally doesn't fall below 10.5 V, using ADC1 at 12 dB (specified range 150 to 2450 mV). You aim for about 2.0 V at the pin at the top of the range, to stay away from the flattened end of the curve, and you have a 100 kΩ resistor for the top of the divider.`,
      steps: [
        {
          ask: 'What divider ratio puts 12.6 V at about 2.0 V?',
          md: `\`2.0 / 12.6 ≈ 0.159\`. With R1 = 100 kΩ on top, the bottom resistor R2 needs \`R2 / (R1 + R2) = 0.159\`, which gives \`R2 ≈ 18.9 kΩ\`.`,
        },
        {
          ask: 'Which standard value do you pick, and should you round up or down?',
          md: `Round **down** to 18 kΩ, which lowers the voltage at the pin. The ratio becomes \`18 / 118 ≈ 0.153\`, and 12.6 V gives \`12.6 × 0.153 ≈ 1.92 V\`, comfortably below 2450 mV.`,
        },
        {
          ask: 'Is the low end still inside the range?',
          md: `\`10.5 × 0.153 ≈ 1.60 V\`, well above the 150 mV floor. The whole working range sits in the middle of the converter's range.`,
        },
        {
          ask: 'What else does the divider need?',
          md: `It draws \`12.6 V / 118 kΩ ≈ 0.11 mA\` all the time. Its source impedance is 100 kΩ and 18 kΩ in parallel, about 15 kΩ, so add the 100 nF capacitor from the pin to ground to feed the sampling capacitor. In firmware, multiply the calibrated pin voltage by \`118 / 18\` to get the rail voltage.`,
        },
      ],
      takeaway: `Choose the ratio for the highest voltage you expect, round toward a lower pin voltage, then check the lowest voltage is still in range. Before connecting the pin, measure the divider's output with a multimeter at the highest supply voltage.`,
    },

    {
      t: 'callout',
      kind: 'safe',
      md: `**Never apply more than the 3.3 V supply to an ADC pin.** A sensor or divider powered from a higher voltage can exceed it. Build the divider first, power it on its own, and measure its output with a multimeter at the highest voltage the source can reach. Connect it to the pin only when that reading is inside the attenuation range you chose (and so well below 3.3 V), and connect the grounds before the signal.

The same check protects you from a wiring slip: a resistor in the wrong position or the wrong value shows up on the meter, not in a damaged pad.`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      md: `**Converting with \`raw * 3.3 / 4095\`.** This is the formula from the start of this lesson, and now you can say what's wrong with it. It's wrong in three ways: the full-scale voltage depends on attenuation and isn't 3.3 V, the reference differs per chip, and the curve isn't straight. Use \`adc_cali_raw_to_voltage\`. If calibration is unavailable, say so in the output and do not present the number as volts.`,
    },

    {
      t: 'predict',
      q: 'On a classic ESP32 this code reads a sensor on GPIO26 and works. Then Wi-Fi station mode is added to the firmware. What is the most likely result?',
      code: R`adc_oneshot_unit_init_cfg_t cfg = { .unit_id = ADC_UNIT_2 };
adc_oneshot_new_unit(&cfg, &adc2);
/* ... channel for GPIO26 configured ... */
esp_err_t err = adc_oneshot_read(adc2, chan, &raw);`,
      choices: [
        {
          t: 'Readings continue unchanged, because the ADC and the radio are separate blocks',
          why: `That would need ADC2 to be independent of the radio. On this chip the Wi-Fi driver uses that converter.`,
        },
        {
          t: '`adc_oneshot_read` starts returning errors while Wi-Fi is active',
          ok: true,
          why: `On the ESP32, ADC2 is shared with Wi-Fi. The driver arbitrates between them, and the application's read loses.`,
        },
        {
          t: 'Wi-Fi fails to connect because the ADC holds the pin',
          why: `In this arbitration the radio has priority over the application, so Wi-Fi isn't the side that suffers.`,
        },
      ],
      reveal: `GPIO26 is an ADC2 pin. On the ESP32, S2 and S3, Wi-Fi also uses ADC2, and \`adc_oneshot_read\` arbitrates between the two. When Wi-Fi has the converter, your reads fail with a timeout error.

There's a second problem in the code. It ignores \`err\`, so \`raw\` would silently keep a stale or uninitialised value. Move the sensor to an ADC1 pin (GPIO32 to 39) and check the return value.`,
    },

    {
      t: 'exercise',
      prompt: `A single lithium cell (up to 4.2 V) is measured through a divider of two equal resistors, so the pin sees half the battery voltage. The calibrated reading at the pin is 1880 mV. What is the battery voltage in millivolts?`,
      hints: [
        `\`adc_cali_raw_to_voltage\` reports the voltage at the pin, which is after the divider.`,
        `Equal resistors divide by two, so multiply back by two.`,
      ],
      solution: `The pin sees half the battery voltage, so we multiply back: 1880 mV × 2 = **3760 mV**.

It's worth checking the divider against the ADC's range too. When the cell is full, the pin sits at 2.1 V, which is inside the 150 to 2450 mV range for 12 dB attenuation.

Two practical points. A divider permanently connected across a battery draws current forever, so use high values plus the capacitor from this lesson, or switch the divider with a transistor. And resistor tolerance adds directly to the error: two 1 % parts can be nearly 2 % out in ratio.`,
      answer: { type: 'number', value: 3760, tol: 5, unit: 'mV' },
    },

    {
      t: 'check',
      questions: [
        {
          q: 'To get finer resolution on the same battery divider, someone switches the channel and its calibration to 6 dB. What happens when the cell is fully charged at 4.2 V?',
          kind: 'circuit',
          choices: [
            {
              t: 'Readings near full charge clip',
              ok: true,
              why: `The pin sees 2.1 V, but 6 dB is specified only up to 1750 mV. Above that the reading flattens, so a full cell and a nearly full one look alike.`,
            },
            {
              t: 'It reads correctly, only with finer steps',
              why: `Finer steps come with a narrower range. Check where 4.2 V puts the pin against the top of the 6 dB range.`,
            },
            {
              t: 'Calibration rescales it back into range',
              why: `Calibration corrects the reference error and the curve within the specified range. It can't recover a voltage the converter never resolved.`,
            },
          ],
        },
      ],
    },

    {
      t: 'exercise',
      prompt: `**Find the bug.** This fragment replaces the set-up in the worked example. It builds and runs with no error, yet 2.00 V at the pin is logged as roughly 0.6 V. One line is wrong. Which configuration field is it, and in which structure?`,
      code: R`const adc_oneshot_chan_cfg_t chan_cfg = {
    .atten    = ADC_ATTEN_DB_12,
    .bitwidth = ADC_BITWIDTH_DEFAULT,
};
ESP_ERROR_CHECK(adc_oneshot_config_channel(adc, ADC_CHANNEL_6, &chan_cfg));

const adc_cali_line_fitting_config_t cali_cfg = {
    .unit_id  = ADC_UNIT_1,
    .atten    = ADC_ATTEN_DB_0,
    .bitwidth = ADC_BITWIDTH_DEFAULT,
};
ESP_ERROR_CHECK(adc_cali_create_scheme_line_fitting(&cali_cfg, &cali));`,
      hints: [
        `Every call succeeds, so no single setting is invalid. The mistake is two settings that disagree. Which settings appear twice?`,
        `The hardware produces the raw code with one attenuation, and a formula built for a different attenuation converts it to millivolts.`,
        `Compare \`.atten\` in the two structures. A raw code of about 2300 means about 2 V at 12 dB, but only about 0.6 V on the 0 dB line.`,
      ],
      solution: `The **\`.atten\` field of \`cali_cfg\`** says 0 dB while the channel is configured for 12 dB.

Follow the reading through. The attenuator really is at 12 dB, so 2.00 V produces a mid-scale raw code. The calibration handle then converts that code with the 0 dB line, whose full scale is about 1 V. Neither driver knows about the other, so nothing reports an error.

The worked example avoids this by using one \`#define ADC_ATTEN\` in both places. That's the general repair for "two settings that must agree": make them one setting. The same rule gives you the answer to the question below about sharing a calibration handle.`,
      answer: {
        type: 'text',
        accept: ['.*atten.*'],
        nudge: 'Which setting is given twice, with two different values?',
      },
    },

    `## A harder case: choosing attenuation for resolution

A temperature sensor outputs 0.1 V to 0.9 V. You could read it at 12 dB attenuation along with everything else, or at 0 dB.

First, reason about which setting gives finer resolution in millivolts per count, and why.

Second, work out what you must check in the datasheet before committing to 0 dB. On the ESP32 the specified range at 0 dB is 100 to 950 mV, so this sensor uses all of it and its lowest readings sit on the edge. Allow margin for chip-to-chip variation.

Third, decide whether one calibration handle can serve both this channel and a battery channel at 12 dB. (It can't. The calibration scheme is created for a specific attenuation, so each attenuation in use needs its own handle.)`,

    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF ADC Oneshot Mode Driver',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/adc_oneshot.html',
        },
        {
          title: 'ESP-IDF ADC Calibration Driver',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/adc_calibration.html',
        },
        {
          title: 'ADC oneshot source documentation (ADC2 and Wi-Fi)',
          url: 'https://github.com/espressif/esp-idf/blob/v6.1/docs/en/api-reference/peripherals/adc/adc_oneshot.rst',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'Two ESP32 boards give different raw codes for the same input voltage. What mainly explains it?',
      kind: 'arch',
      choices: [
        {
          t: 'The internal ADC reference voltage varies from chip to chip',
          ok: true,
          why: `The reference is 1100 mV by design but differs per device. The factory-measured values in eFuse let the calibration driver correct for it.`,
        },
        {
          t: 'The boards have different amounts of flash',
          why: `Flash size has no connection to the analog front end or its reference.`,
        },
        {
          t: 'One board is running the ADC at a different bit width by default',
          why: `The same firmware configures the same width on both boards. The difference is analog, and it's inside the chip.`,
        },
      ],
    },
    {
      q: 'Why does a 100 nF capacitor at the ADC pin improve readings from a 100 kΩ + 100 kΩ divider?',
      kind: 'circuit',
      choices: [
        {
          t: "It supplies the brief charge that the ADC's sampling capacitor draws",
          ok: true,
          why: `The sample-and-hold needs charge in a very short time. A local reservoir keeps the pin voltage from dipping while it samples.`,
        },
        {
          t: 'It raises the ADC reference voltage, widening the input range',
          why: `The reference is internal to the chip. A capacitor on an input pin doesn't affect it.`,
        },
        {
          t: 'It increases the divider ratio, so the pin sits nearer mid-range',
          why: `A capacitor to ground doesn't change the DC ratio, which is set by the two resistors.`,
        },
      ],
    },
    {
      q: 'Firmware written for an ESP32 uses `adc_cali_create_scheme_line_fitting`. On an ESP32-S3 the build fails at that call. Why?',
      kind: 'code',
      choices: [
        {
          t: 'The S3 supports curve-fitting calibration, not line fitting',
          ok: true,
          why: `Calibration schemes are chip-specific. That's why code guards them with the ADC_CALI_SCHEME_..._SUPPORTED macros.`,
        },
        {
          t: 'The S3 has no ADC calibration data in eFuse at all',
          why: `S3 chips carry factory ADC calibration data in eFuse too. Notice also that the failure is at build time, before any eFuse is read.`,
        },
        {
          t: 'Calibration requires Wi-Fi to be initialised first on the S3',
          why: `Calibration only reads eFuse values. It has no dependency on the radio.`,
        },
      ],
    },
    {
      q: 'You average 64 readings instead of 16. Roughly how does random noise in the result change?',
      kind: 'concept',
      choices: [
        {
          t: 'It halves',
          ok: true,
          why: `Averaging N uncorrelated samples reduces noise by √N, and √64/√16 = 2.`,
        },
        {
          t: 'It falls to a quarter',
          why: `That would be direct proportion to the number of samples. Noise falls with the square root of that number.`,
        },
        {
          t: 'It is unchanged; averaging only helps with offset',
          why: `You have it the wrong way round: averaging does nothing for a constant offset. Random variation is exactly what it reduces.`,
        },
      ],
    },
    {
      q: 'A signal that swings up to 3.2 V is read at 12 dB attenuation and the top of the range looks compressed. What is the sound fix?',
      kind: 'circuit',
      choices: [
        {
          t: 'Divide the signal down so it stays in the middle of the ADC range',
          ok: true,
          why: `The usable range ends below the supply, and the response flattens near the top. Keeping the signal away from the ends avoids the non-linear region.`,
        },
        {
          t: 'Switch to 0 dB attenuation to get more headroom at the top of the range',
          why: `Lower attenuation gives a smaller input range, so the signal would clip much sooner.`,
        },
        {
          t: 'Increase the bit width so the top of the range has more codes',
          why: `More bits subdivide the same range more finely. They don't extend the range or straighten the curve.`,
        },
      ],
    },
  ],
});

// ───────────────────────────────────────────────────────────── 7. LEDC PWM
lessons.push({
  id: 'esp-l-ledc',
  title: 'PWM with LEDC',
  minutes: 40,
  summary: `You'll build PWM from a timer plus a channel, see why frequency trades against resolution, and use hardware fades.`,
  skills: ['esp-ledc-pwm'],
  blocks: [
    `## Why frequency and resolution are linked

A PWM output has two properties you choose: a frequency, and a duty resolution (how many distinct duty steps you can set). On the ESP32 the LED Control peripheral (LEDC) generates it.

You might expect to pick those two freely. You can't, because they're two ways of spending one budget: the timer's input clock. If you ask for more of both than the clock can supply, the driver refuses the configuration.

Here's how that plays out. An LED dimmed with PWM at 1 kHz and 8 bits has two defects: a phone camera shows banding, and at the dim end the brightness visibly jumps between steps. Raising the frequency to 40 kHz cures the banding. Then you raise the resolution to 16 bits for smoother dimming, and the driver refuses to start, with an error about frequency and resolution.

To see why, we need to look at how the waveform is made.`,

    `## How LEDC makes a waveform

The LED Control peripheral (LEDC) is the ESP32's general PWM generator. It has two layers:

- A **timer** is a counter that counts up from 0 to 2^bits − 1 and wraps. Its clock divider sets how fast it counts, which sets the PWM **frequency**. Its width in bits is the **duty resolution**.
- A **channel** drives one GPIO. It compares the timer's count with a **duty** value: the output is high while count < duty and low for the rest of the period.

Several channels can share a timer, which gives them the same frequency with different duties. Duty is expressed in counts, so at 13 bits the range is 0 to 8191 and 50 % is 4096.

Now the budget. In one PWM period the counter must take 2^bits steps, and it can't step faster than its source clock. So

\`frequency × 2^bits ≤ source clock\`

Let's put numbers in. With an 80 MHz source at 5 kHz, 80 000 000 / 5 000 = 16 000 counts are available per period. That's enough for 13 bits (8192) but not for 14 (16 384).

At 40 kHz only 2000 counts fit, which is 10 bits. That's the error in the example at the start of this lesson: 16 bits at 40 kHz is far more than the clock can supply.

Which clock sources exist, and the maximum timer width, are chip-specific. \`LEDC_AUTO_CLK\` lets the driver choose.`,

    {
      t: 'figure',
      caption: `One LEDC channel over two periods: the timer counts up and wraps, and the output is high while the count is below the duty value (30 % here). Illustrative proportions.`,
      svg: `<svg viewBox="0 0 680 270" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <text x="10" y="60" fill="currentColor">count</text>
  <text x="360" y="22" text-anchor="middle" fill="var(--muted)">max</text>
  <path d="M80 130 L360 30 L360 130 L640 30 L640 130" fill="none" stroke="var(--sig1)" stroke-width="2"/>
  <line x1="80" y1="100" x2="640" y2="100" stroke="var(--warn)" stroke-width="1.5" stroke-dasharray="6 4"/>
  <text x="70" y="105" text-anchor="end" fill="currentColor">duty</text>
  <line x1="80" y1="130" x2="640" y2="130" stroke="var(--line)"/>
  <text x="10" y="195" fill="currentColor">output</text>
  <path d="M80 210 V170 H164 V210 H360 V170 H444 V210 H640" fill="none" stroke="var(--sig2)" stroke-width="2"/>
  <line x1="164" y1="100" x2="164" y2="210" stroke="var(--muted)" stroke-dasharray="3 4"/>
  <line x1="444" y1="100" x2="444" y2="210" stroke="var(--muted)" stroke-dasharray="3 4"/>
  <line x1="80" y1="232" x2="360" y2="232" stroke="currentColor"/>
  <line x1="80" y1="226" x2="80" y2="238" stroke="currentColor"/>
  <line x1="360" y1="226" x2="360" y2="238" stroke="currentColor"/>
  <text x="220" y="256" text-anchor="middle" fill="currentColor">one period: 2^bits counts</text>
  <text x="500" y="256" text-anchor="middle" fill="var(--muted)">high while count &lt; duty</text>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'You need 12 bits of duty resolution from an 80 MHz source. What is the highest PWM frequency you can ask for?',
          kind: 'concept',
          choices: [
            {
              t: 'About 19.5 kHz',
              ok: true,
              why: `12 bits needs 4096 counts per period, so the frequency can be at most 80 000 000 / 4096 ≈ 19 531 Hz.`,
            },
            {
              t: 'About 39 kHz',
              why: `At that frequency only about 2048 counts fit in a period, which is 11 bits. Each extra bit halves the highest frequency.`,
            },
            {
              t: 'About 6.7 MHz',
              why: `That comes from dividing the clock by 12. The counter needs 2^12 steps per period, not 12.`,
            },
          ],
        },
      ],
    },

    {
      t: 'widget',
      name: 'pwm-lab',
      props: { freq: 5000, duty: 50, bits: 13 },
      caption: `Change the frequency and resolution, and watch which combinations the clock can support.`,
    },

    `## Worked example: a fixed duty, then a fade`,

    {
      t: 'code',
      lang: 'c',
      status: 'idf-built',
      caption: `LEDC set to a fixed duty first, then fading in hardware`,
      code: R`#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/ledc.h"
#include "esp_err.h"

#define LED_GPIO   4                 /* choose a pin for your board */
#define PWM_MODE   LEDC_LOW_SPEED_MODE
#define PWM_TIMER  LEDC_TIMER_0
#define PWM_CHAN   LEDC_CHANNEL_0
#define PWM_BITS   LEDC_TIMER_13_BIT
#define PWM_MAX    ((1 << 13) - 1)

void app_main(void)
{
    const ledc_timer_config_t timer_cfg = {
        .speed_mode      = PWM_MODE,
        .timer_num       = PWM_TIMER,
        .duty_resolution = PWM_BITS,
        .freq_hz         = 5000,
        .clk_cfg         = LEDC_AUTO_CLK,
    };
    ESP_ERROR_CHECK(ledc_timer_config(&timer_cfg));

    const ledc_channel_config_t chan_cfg = {
        .gpio_num   = LED_GPIO,
        .speed_mode = PWM_MODE,
        .channel    = PWM_CHAN,
        .timer_sel  = PWM_TIMER,
        .duty       = 0,
        .hpoint     = 0,
    };
    ESP_ERROR_CHECK(ledc_channel_config(&chan_cfg));

    ESP_ERROR_CHECK(ledc_set_duty(PWM_MODE, PWM_CHAN, PWM_MAX / 4));
    ESP_ERROR_CHECK(ledc_update_duty(PWM_MODE, PWM_CHAN));
    vTaskDelay(pdMS_TO_TICKS(2000));

    ESP_ERROR_CHECK(ledc_fade_func_install(0));
    while (1) {
        ledc_set_fade_with_time(PWM_MODE, PWM_CHAN, PWM_MAX, 1500);
        ledc_fade_start(PWM_MODE, PWM_CHAN, LEDC_FADE_WAIT_DONE);
        ledc_set_fade_with_time(PWM_MODE, PWM_CHAN, 0, 1500);
        ledc_fade_start(PWM_MODE, PWM_CHAN, LEDC_FADE_WAIT_DONE);
    }
}`,
      explain: [
        {
          lines: '7',
          md: '`LEDC_LOW_SPEED_MODE` exists on every chip. The classic ESP32 also has `LEDC_HIGH_SPEED_MODE`, but newer chips do not, so low-speed mode is the portable choice.',
        },
        {
          lines: '15-22',
          md: "This configures the counter: 13 bits wide, wrapping 5000 times a second. On the ESP32, `LEDC_AUTO_CLK` picks among the 80 MHz APB clock, the 8 MHz RC oscillator and the 1 MHz REF_TICK. The driver then computes a divider with 8 fractional bits and writes it, with the counter width, to this timer's configuration register. If no clock source can meet the pair, the call fails with a message telling you to reduce one of them. The ESP32 has 4 timers and 8 channels in each speed mode, and timers up to 20 bits wide.",
        },
        {
          lines: '24-32',
          md: 'This binds a channel to a GPIO and a timer. The GPIO matrix routes the channel output to the pad, so most output-capable pins work. `hpoint` is the count at which the output goes high, and it is normally 0.',
        },
        {
          lines: '34-35',
          md: 'Setting the duty takes two steps on purpose. `ledc_set_duty` stores the new value. `ledc_update_duty` latches it into the hardware at a period boundary, so no pulse is cut short.',
        },
        {
          lines: '38',
          md: "This installs the driver's handler on the LEDC interrupt, which the hardware raises when a fade finishes. You need it once, before any fade function. Until this line the driver used no interrupt at all.",
        },
        {
          lines: '40-41',
          md: 'These two calls ask the hardware to step the duty from its current value to the target over 1500 ms, and block this task until the fade is done. The peripheral does the stepping, not a software loop.',
        },
      ],
    },

    {
      t: 'check',
      questions: [
        {
          q: 'Two LEDs run on `LEDC_TIMER_0` at 5 kHz and 13 bits. Later, code reconfigures `LEDC_TIMER_0` to 25 kHz and 10 bits for a fan on a third channel. What happens to the LEDs?',
          kind: 'arch',
          choices: [
            {
              t: 'They change with it, and their duties mean something new',
              ok: true,
              why: `Frequency and resolution belong to the shared timer. The LEDs now run at 25 kHz on a 1024-count period, so a duty set for 8192 counts gives a very different, possibly full-on, output.`,
            },
            {
              t: 'Nothing, since each channel keeps its own settings',
              why: `A channel only owns its pin and its duty value. The counter it compares against is shared, and so is everything about the period.`,
            },
            {
              t: 'The driver refuses because the timer is in use',
              why: `A timer can be reconfigured at any time; that's how a PWM frequency is changed. Keeping loads with different needs on separate timers is up to you.`,
            },
          ],
        },
      ],
    },

    {
      t: 'worked',
      title: 'Bringing up a PWM motor output without a start-up pulse',
      problem: `A small DC motor is switched by a logic-level N-channel MOSFET whose gate is driven from GPIO4 through LEDC at 25 kHz and 11 bits. You want the motor to stay off from power-on until the firmware asks for speed, and then to start gently. Plan the hardware and the order of the calls.`,
      steps: [
        {
          ask: 'What holds the gate low before the firmware has configured anything?',
          md: `Don't rely on the pin's state around reset to do it. Fit an external pull-down resistor from gate to ground (100 kΩ is a typical choice), so a pin that isn't driven yet keeps the MOSFET off.`,
        },
        {
          ask: 'Which call from the GPIO lesson should you avoid on this pin, and why?',
          md: `\`gpio_reset_pin\`. It enables the pad's pull-up, and a gate is a small capacitor, so even a weak pull-up would charge it towards 3.3 V and turn the motor on. \`ledc_channel_config\` sets the pin up itself.`,
        },
        {
          ask: 'In which order do you configure the timer and the channel, and with what duty?',
          md: `Timer first (\`ledc_timer_config\` with 25 kHz and 11 bits, which fits: 80 000 000 / 25 000 = 3200 counts, and 2^11 = 2048). Then the channel with \`.duty = 0\`. The pin is routed to LEDC only at that call, and its first output is already 0 %.`,
        },
        {
          ask: 'How do you start the motor gently?',
          md: `Install the fade service and fade from 0 to the target duty over, say, a second, instead of writing the full duty at once. For 60 % that target is \`0.60 × 2048 ≈ 1229\` counts.`,
        },
        {
          md: `Before you connect the motor, run the firmware with an LED and resistor in its place, or measure the gate with a multimeter while you hold EN (reset) and while the board boots. It should read 0 V until your code asks for speed.`,
        },
      ],
      takeaway: `Decide what a pin does before your code runs (a resistor), configure in the order that never produces a wrong level (timer, then channel at duty 0), and check the result on a harmless load before the real one.`,
    },

    {
      t: 'callout',
      kind: 'safe',
      md: `**A GPIO drives the switch, never the load.** A pin can source a few milliamps; a motor, fan or LED strip needs a transistor or MOSFET, with the load powered from its own supply and the grounds joined. Try a new PWM configuration on an LED first, then connect the real load from a current-limited bench supply if you have one, so a wrong duty or a wiring mistake can't push more current than you set.`,
    },

    {
      t: 'callout',
      kind: 'decision',
      md: `**Choosing a frequency.** Start from what you're driving.

For LEDs, a few kilohertz avoids visible flicker. Go higher if cameras matter. For a DC motor, anything above about 20 kHz moves the whine out of hearing, at the cost of resolution and switching loss.

A hobby servo wants 50 Hz with a pulse of roughly 1 to 2 ms. That pulse uses only a small slice of the period, so pick a high resolution to get fine position steps.

The order matters: choose the frequency from the load first, then take the largest resolution the clock allows.`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      md: `**Forgetting \`ledc_update_duty\`.** \`ledc_set_duty\` on its own changes nothing on the pin. What you see is a PWM output stuck at its initial duty, with no error anywhere.`,
    },

    {
      t: 'callout',
      kind: 'note',
      md: `**If you're coming from Arduino.** \`analogWrite\` and the \`ledc*\` Arduino functions sit on this same peripheral. Their signatures changed between Arduino-ESP32 core 2.x and 3.x, so match example code to your core version.`,
    },

    {
      t: 'predict',
      q: 'Human brightness perception is roughly logarithmic. With 8-bit PWM, where will a linear fade from 0 to 255 look worst?',
      choices: [
        {
          t: 'At the bright end, where steps are large in absolute terms',
          why: `Every step is the same absolute size. Ask what the eye responds to when it compares two neighbouring levels.`,
        },
        {
          t: 'At the dim end, where one step is a large relative change',
          ok: true,
          why: `Going from duty 1 to 2 doubles the light. Going from 200 to 201 changes it by half a percent.`,
        },
        {
          t: 'Evenly across the range',
          why: `That would be true for a linear sensor. The question tells you the eye's response is roughly logarithmic.`,
        },
      ],
      reveal: `The staircase shows at low duties, because there each count is a large fraction of the current brightness.

Two remedies work well together. Use more bits: 13 bits gives 32 times finer steps than 8. And map a linear "brightness" setting through a curve (gamma correction, for example duty ∝ level²), so the steps are small where the eye is sensitive.`,
    },

    {
      t: 'worked',
      title: 'A ten-step brightness table with duty ∝ level²',
      problem: `A dimmer has brightness levels 0 to 10. Using the curve \`duty = max × (level / 10)²\`, work out the duty counts for a 13-bit timer (\`max\` = 8191) and compare the dimmest steps with an 8-bit timer (\`max\` = 255).`,
      steps: [
        {
          ask: 'What are levels 1, 5 and 10 at 13 bits?',
          md: `Level 1: \`8191 × 0.01 ≈ 82\`. Level 5: \`8191 × 0.25 ≈ 2048\`. Level 10: \`8191 × 1 = 8191\`. Halfway on the dial is a quarter of full duty, which is what makes the steps look even to the eye.`,
        },
        {
          ask: 'What are levels 1 and 2 at 8 bits?',
          md: `Level 1: \`255 × 0.01 ≈ 3\` (2.55 rounded). Level 2: \`255 × 0.04 ≈ 10\`. Only three counts separate level 1 from off, so rounding changes the light at level 1 by about 18 % (2.55 against 3).`,
        },
        {
          ask: 'How does 13 bits compare at the same two levels?',
          md: `Level 1 is 82 counts and level 2 is \`8191 × 0.04 ≈ 328\`. Rounding to a whole count now moves level 1 by less than 1 %, so the curve comes out as designed.`,
        },
        {
          md: `Store the eleven values in a \`const\` table and pass \`table[level]\` to \`ledc_set_duty\` followed by \`ledc_update_duty\`. The 13-bit table needs the timer at 13 bits, which fits at 5 kHz from 80 MHz as shown earlier in this lesson.`,
        },
      ],
      takeaway: `A brightness curve needs resolution at the dim end, where the duty values are smallest. Work out the smallest non-zero step before you choose the timer width.`,
    },

    {
      t: 'exercise',
      prompt: `An ESP32 LEDC timer runs from an 80 MHz clock. You need 25 kHz PWM for a fan. What is the largest whole number of bits of duty resolution available?`,
      hints: [
        `Start with the budget: how many clock ticks fit in one PWM period?`,
        `80 000 000 / 25 000 = 3200 ticks per period.`,
        `Find the largest power of two that isn't more than 3200.`,
      ],
      solution: `One period has 80 000 000 / 25 000 = 3200 counts available. Now find the largest power of two that fits: 2^11 = 2048 does, and 2^12 = 4096 doesn't.

So the answer is **11 bits**, a duty range of 0 to 2047. The driver uses a fractional divider to hit 25 kHz with 2048 counts.`,
      answer: { type: 'number', value: 11, tol: 0, unit: 'bits' },
    },

    {
      t: 'exercise',
      prompt: `**Find the bug, then use the fix.** The worked example was changed to drive a fan at 25 kHz and half speed. It builds and every call returns \`ESP_OK\`, yet the fan runs flat out. Find the wrong line. Then, with the bug fixed, what duty value gives 30 %? (Give the number of counts.)`,
      code: R`#define PWM_BITS   LEDC_TIMER_10_BIT
#define PWM_MAX    ((1 << 13) - 1)

/* timer_cfg as in the worked example, except:
       .duty_resolution = PWM_BITS,
       .freq_hz         = 25000,                                    */

ESP_ERROR_CHECK(ledc_set_duty(PWM_MODE, PWM_CHAN, PWM_MAX / 2));   /* meant: 50 % */
ESP_ERROR_CHECK(ledc_update_duty(PWM_MODE, PWM_CHAN));`,
      hints: [
        `How many counts does one period of this timer have now? And what number is actually passed as the duty?`,
        `The timer is 10 bits, so it counts 0 to 1023. \`PWM_MAX / 2\` is still computed from 13 bits.`,
        `The output is high while count < duty. If the duty is 4095 and the count never exceeds 1023, when does the output go low? For the second part, take 30 % of 1024 counts.`,
      ],
      solution: `**\`PWM_MAX\` was left at 13 bits** when the resolution was lowered to 10.

Follow the numbers. \`PWM_MAX / 2\` is 4095, but the counter wraps at 1024. The count is always below the duty, so the output never goes low: that's 100 %. In v6.1 \`ledc_set_duty\` doesn't range-check the duty, so nothing reports it.

The fix is to derive both constants from one number, so they can't drift apart:

\`\`\`c
#define PWM_BITS_N 10
#define PWM_BITS   ((ledc_timer_bit_t)PWM_BITS_N)   /* LEDC_TIMER_10_BIT has the value 10 */
#define PWM_MAX    ((1 << PWM_BITS_N) - 1)
\`\`\`

With the fix, 30 % is 0.30 × 1024 ≈ **307** counts.`,
      answer: { type: 'number', value: 307, tol: 1, unit: 'counts' },
    },

    `## A harder case: driving a servo

A servo expects a 50 Hz signal whose high time runs from about 1.0 ms to 2.0 ms across its travel (check your servo's datasheet for exact limits).

With a 14-bit LEDC timer at 50 Hz, compute the duty counts for 1.0 ms, 1.5 ms and 2.0 ms, and work out how many distinct positions that gives. (The period is 20 ms and 16 384 counts, so the answers are about 819, 1229 and 1638. That's roughly 820 steps of travel.)

Then say what would happen to the step count if you had chosen 8 bits without thinking about it, and why that makes the servo move in visible jerks.`,

    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF LED Control (LEDC)',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/ledc.html',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'Two LEDC channels are attached to the same timer. What can differ between them?',
      kind: 'arch',
      choices: [
        {
          t: 'Duty cycle and GPIO, but not frequency',
          ok: true,
          why: `Frequency and resolution belong to the shared counter. Each channel only has its own compare value and pin.`,
        },
        {
          t: 'Frequency, but not duty cycle',
          why: `Think about which part is shared. The counter the two channels share fixes how often the waveform repeats.`,
        },
        {
          t: 'Everything; channels are fully independent',
          why: `Independence stops at the timer. Channels that need different frequencies have to use different timers.`,
        },
      ],
    },
    {
      q: 'With a 13-bit timer, which duty value gives approximately 10 % high time?',
      kind: 'code',
      choices: [
        { t: '819', ok: true, why: `2^13 = 8192 counts per period, and 10 % of that is about 819.` },
        { t: '10', why: `Duty is in timer counts, not percent. Ten counts out of 8192 is about 0.1 %.` },
        {
          t: '1638',
          why: `That's 10 % of a 14-bit period of 16 384 counts. Work out how many counts this timer has per period.`,
        },
      ],
    },
    {
      q: '`ledc_timer_config` fails for 100 kHz at 14 bits from an 80 MHz clock. Which change makes it succeed while keeping the frequency?',
      kind: 'concept',
      choices: [
        {
          t: 'Reduce the resolution to 9 bits',
          ok: true,
          why: `80 MHz / 100 kHz = 800 counts per period. 2^9 = 512 fits, and 2^10 = 1024 doesn't.`,
        },
        {
          t: 'Reduce the resolution to 12 bits',
          why: `Twelve bits need 4096 counts per period, but only 800 clock ticks are available at this frequency.`,
        },
        {
          t: 'Use a different GPIO',
          why: `The limit comes from the counter and its clock. Pin routing plays no part in it.`,
        },
      ],
    },
    {
      q: 'Why is a duty change applied with a separate `ledc_update_duty` call?',
      kind: 'arch',
      choices: [
        {
          t: 'So the new value is latched at a period boundary and no pulse is cut short',
          ok: true,
          why: `Changing the compare value in the middle of a period could produce a glitch pulse. Staging the value and applying it synchronously avoids that.`,
        },
        {
          t: 'Because writing the duty register needs the flash cache enabled first',
          why: `Duty registers are ordinary peripheral registers. They have nothing to do with flash or its cache.`,
        },
        {
          t: 'To give the application a window in which it can still cancel the change',
          why: `The split isn't there as an undo mechanism. Think about what happens to the waveform if the value changes partway through a period.`,
        },
      ],
    },
    {
      q: 'A motor driven at 1 kHz PWM whines audibly. What is the trade-off in moving to 25 kHz?',
      kind: 'circuit',
      choices: [
        {
          t: 'The whine becomes inaudible, but fewer duty steps fit and switching losses rise',
          ok: true,
          why: `A higher frequency uses up clock budget that would otherwise provide resolution, and each transition of the power transistor dissipates energy.`,
        },
        {
          t: 'There is none; a higher PWM frequency is better in every respect for a motor',
          why: `Every period needs its share of clock ticks, and the transistor switches more often. Both of those have costs.`,
        },
        {
          t: 'The motor receives a lower average voltage at the same duty, so it slows down',
          why: `For an ideal switch, the average voltage depends on the duty and not on the frequency.`,
        },
      ],
    },
  ],
});

// ───────────────────────────────────────────────────────────── 8. Hardware timers
lessons.push({
  id: 'esp-l-timers',
  title: 'Hardware timers: gptimer and esp_timer',
  minutes: 40,
  summary: `You'll count a known clock to measure time and schedule work, and learn what a timer callback is allowed to do.`,
  skills: ['esp-timer'],
  blocks: [
    `## Why task delays are not enough for precise timing

So far, every time your code needed to wait, it called \`vTaskDelay\`. That works for blinking an LED. It doesn't work when you need regular timing finer than the scheduler tick, or timing that must not drift.

Here's why. The scheduler tick on ESP-IDF is 10 ms by default (100 Hz). \`vTaskDelay\` counts ticks, so it can't express 1 ms. And the period of a loop that works and then delays also includes however long the work took.

Let's make that concrete. A vibration logger must sample every 1 ms, and it can't get that period from a task delay. \`pdMS_TO_TICKS(1)\` evaluates to 0 at a 10 ms tick, so \`vTaskDelay(pdMS_TO_TICKS(1))\` only yields, and the sample interval is whatever the loop and the other tasks make it. If you delay one tick instead, you get samples every 10 ms, sometimes 20, when measured on a debug pin. In both cases a spectrum of the recorded data shows the peaks smeared and in the wrong place.

The tool for this job is a **hardware timer**. It counts a known clock, which lets you measure time and schedule work at exact intervals.`,

    `## What a hardware timer is

A timer is a counter driven by a clock through a **prescaler** (a divider that slows the clock down to the rate you want to count at).

Suppose the count advances once per microsecond. Then a compare value of 1000, called an **alarm**, fires an interrupt every millisecond. It does so exactly, regardless of what the tasks are doing.`,

    {
      t: 'figure',
      caption: `The signal path of the 1 kHz gptimer used later in this lesson: the 80 MHz APB clock divided by 80 gives one count per microsecond, and an auto-reloading alarm at 1000 fires every millisecond.`,
      svg: `<svg viewBox="0 0 700 210" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <defs><marker id="tmArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="currentColor"/></marker></defs>
  <rect x="10" y="40" width="140" height="56" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="80" y="63" text-anchor="middle" fill="currentColor">APB clock</text>
  <text x="80" y="83" text-anchor="middle" fill="var(--muted)">80 MHz</text>
  <rect x="190" y="40" width="140" height="56" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="260" y="63" text-anchor="middle" fill="currentColor">prescaler</text>
  <text x="260" y="83" text-anchor="middle" fill="var(--muted)">÷ 80</text>
  <rect x="370" y="40" width="140" height="56" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="440" y="63" text-anchor="middle" fill="currentColor">counter</text>
  <text x="440" y="83" text-anchor="middle" fill="var(--muted)">1 count = 1 µs</text>
  <rect x="550" y="40" width="140" height="56" rx="6" fill="var(--surface)" stroke="var(--link)"/>
  <text x="620" y="63" text-anchor="middle" fill="currentColor">alarm</text>
  <text x="620" y="83" text-anchor="middle" fill="var(--muted)">count = 1000</text>
  <line x1="150" y1="68" x2="188" y2="68" stroke="currentColor" stroke-width="1.5" marker-end="url(#tmArr)"/>
  <line x1="330" y1="68" x2="368" y2="68" stroke="currentColor" stroke-width="1.5" marker-end="url(#tmArr)"/>
  <line x1="510" y1="68" x2="548" y2="68" stroke="currentColor" stroke-width="1.5" marker-end="url(#tmArr)"/>
  <path d="M580 96 V120 H440 V98" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="5 4" marker-end="url(#tmArr)"/>
  <text x="530" y="145" text-anchor="end" fill="var(--muted)">auto-reload to 0</text>
  <line x1="655" y1="96" x2="655" y2="138" stroke="currentColor" stroke-width="1.5" marker-end="url(#tmArr)"/>
  <rect x="560" y="140" width="130" height="50" rx="6" fill="var(--warn)" fill-opacity="0.25" stroke="currentColor"/>
  <text x="625" y="162" text-anchor="middle" fill="currentColor">on_alarm ISR</text>
  <text x="625" y="181" text-anchor="middle" fill="var(--muted)">every 1 ms</text>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'A timer counts at 2 MHz. Which alarm value gives an alarm every 500 µs?',
          kind: 'concept',
          choices: [
            {
              t: '1000',
              ok: true,
              why: `At 2 MHz one count lasts 0.5 µs, so 500 µs is 500 / 0.5 = 1000 counts.`,
            },
            {
              t: '500',
              why: `That treats one count as 1 µs, which is true at 1 MHz. At this rate each count is shorter, so you need more of them.`,
            },
            {
              t: '250',
              why: `That divides where it should multiply. A faster count needs a larger alarm value for the same period.`,
            },
          ],
        },
      ],
    },

    {
      t: 'widget',
      name: 'timer-lab',
      props: { mode: 'timer' },
      caption: `The four parts of a timer: clock, prescaler, counter and compare. Work out the settings for a given period.`,
    },

    `ESP-IDF gives you two ways to use a hardware timer:

| | \`gptimer\` (\`driver/gptimer.h\`) | \`esp_timer\` (\`esp_timer.h\`) |
|---|---|---|
| What it is | Direct use of one hardware timer | Many software timers multiplexed on one hardware timer |
| Callback runs in | **Interrupt context** | By default a high-priority **task** |
| Resolution | You choose (\`resolution_hz\`) | Microseconds |
| How many | A few per chip (chip-specific) | Limited only by memory |
| Callback may | Do almost nothing: \`FromISR\` calls only | Call normal non-blocking APIs; should still be short |
| Use for | Precise periodic sampling, pulse timing, input capture | Timeouts, periodic housekeeping, one-shot delays |

\`esp_timer\` has one more use. \`esp_timer_get_time()\` returns microseconds since boot as a 64-bit integer, and that's the easiest way to measure how long something took.`,

    {
      t: 'callout',
      kind: 'decision',
      md: `**Default to \`esp_timer\`, and reach for \`gptimer\` when jitter matters.** The difference is where the callback runs.

An \`esp_timer\` callback is dispatched from a task. Anything of higher priority can delay it, and so can critical sections: typically by tens of microseconds, more under load.

A \`gptimer\` alarm is a hardware interrupt with far lower jitter. The price is that its callback has all the ISR restrictions from the interrupt lesson.

There's a third option, a FreeRTOS software timer (\`xTimerCreate\`), but it has tick resolution only.`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'A control loop must take a sample every 100 µs, with as little jitter as possible. Which facility fits?',
          kind: 'arch',
          choices: [
            {
              t: 'A `gptimer` alarm that wakes a task',
              ok: true,
              why: `The alarm is a hardware interrupt, so it fires with far lower jitter than anything dispatched from a task, and waking a task keeps the callback within the ISR rules.`,
            },
            {
              t: 'A periodic `esp_timer` with a 100 µs period',
              why: `Its callback is dispatched from a task, so higher-priority work and critical sections can delay it by tens of microseconds, a large fraction of a 100 µs period.`,
            },
            {
              t: 'A FreeRTOS software timer from `xTimerCreate`',
              why: `Software timers count scheduler ticks, and a tick is 10 ms by default, so 100 µs can't even be expressed.`,
            },
          ],
        },
      ],
    },

    `## Worked example: a 1 kHz gptimer that wakes a task`,

    {
      t: 'code',
      lang: 'c',
      status: 'idf-built',
      caption: `A gptimer alarm that hands its work to a task with a task notification`,
      code: R`#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/gptimer.h"
#include "esp_attr.h"
#include "esp_log.h"

static const char *TAG = "sample";
static TaskHandle_t s_sample_task;

static bool IRAM_ATTR on_alarm(gptimer_handle_t timer,
                               const gptimer_alarm_event_data_t *edata,
                               void *user_ctx)
{
    BaseType_t woken = pdFALSE;
    vTaskNotifyGiveFromISR(s_sample_task, &woken);
    return woken == pdTRUE;
}

static void sample_task(void *arg)
{
    uint32_t n = 0;
    while (1) {
        ulTaskNotifyTake(pdTRUE, portMAX_DELAY);
        /* take one sample here */
        if (++n % 1000 == 0) {
            ESP_LOGI(TAG, "%u samples", (unsigned)n);
        }
    }
}

void app_main(void)
{
    xTaskCreate(sample_task, "sample", 3072, NULL, 10, &s_sample_task);

    gptimer_handle_t timer;
    const gptimer_config_t cfg = {
        .clk_src       = GPTIMER_CLK_SRC_DEFAULT,
        .direction     = GPTIMER_COUNT_UP,
        .resolution_hz = 1000000,
    };
    ESP_ERROR_CHECK(gptimer_new_timer(&cfg, &timer));

    const gptimer_event_callbacks_t cbs = {
        .on_alarm = on_alarm,
    };
    ESP_ERROR_CHECK(gptimer_register_event_callbacks(timer, &cbs, NULL));

    const gptimer_alarm_config_t alarm = {
        .alarm_count  = 1000,
        .reload_count = 0,
        .flags.auto_reload_on_alarm = true,
    };
    ESP_ERROR_CHECK(gptimer_set_alarm_action(timer, &alarm));
    ESP_ERROR_CHECK(gptimer_enable(timer));
    ESP_ERROR_CHECK(gptimer_start(timer));
}`,
      explain: [
        {
          lines: '10-17',
          md: 'The alarm callback runs in interrupt context. It gives a **task notification**, which is the lightest way to wake one specific task. It returns `true` if a higher-priority task was woken, so that the driver requests a context switch.',
        },
        {
          lines: '23',
          md: 'The task blocks here until it is notified. `pdTRUE` clears the count on exit, so if several alarms arrived while the task was busy, it wakes once. If you want to detect overruns, use `pdFALSE` and check the returned count.',
        },
        {
          lines: '33',
          md: 'The task is created first and its handle is stored, because the callback uses that handle.',
        },
        {
          lines: '36-40',
          md: '`resolution_hz` asks for a 1 MHz count, which is one tick per microsecond. `gptimer_new_timer` claims a free hardware timer (the ESP32 has four: two timer groups of two, each a 64-bit counter behind a 16-bit prescaler) and writes the prescaler, which is 80 here for the 80 MHz APB clock.',
        },
        {
          lines: '43-46',
          md: "This stores the callback and installs the driver's interrupt handler on this timer's interrupt source. You must register callbacks while the timer is still in its initial state, before `gptimer_enable`.",
        },
        {
          lines: '48-52',
          md: 'The alarm fires at count 1000, and then the counter reloads to 0 automatically. That gives an exact 1 ms period with no accumulated error.',
        },
        {
          lines: '54-55',
          md: '`enable` arms the interrupt and takes any power-management lock. `start` lets the counter run.',
        },
      ],
    },

    {
      t: 'check',
      questions: [
        {
          q: 'In the worked example, `sample_task` is once kept busy for 3.5 ms while the 1 ms alarm keeps firing. What happens to those alarms?',
          kind: 'code',
          choices: [
            {
              t: 'It wakes once; nothing records the misses',
              ok: true,
              why: `Each alarm adds to the task's notification count, but \`ulTaskNotifyTake(pdTRUE, ...)\` clears the whole count when it returns. The task runs once and has no record that alarms were missed.`,
            },
            {
              t: 'The task runs three times in quick succession',
              why: `That would need each alarm to be kept as a separate wake-up. With \`pdTRUE\` the count is cleared on exit, so the pending alarms collapse into one.`,
            },
            {
              t: 'The alarms wait until the task blocks again',
              why: `The alarm is a hardware interrupt and fires on time whatever the task is doing. What changes is how its notifications are counted.`,
            },
          ],
        },
      ],
    },

    {
      t: 'worked',
      title: 'Setting up a 250 Hz sampling timer',
      problem: `A sensor must be sampled at 250 Hz with a gptimer on a classic ESP32 (80 MHz APB clock, 16-bit prescaler). Each sample, taken in the woken task, takes about 0.5 ms. Choose the resolution and alarm count, and check that the design leaves room for everything else.`,
      steps: [
        {
          ask: 'Could vTaskDelay give a 4 ms period at the default tick?',
          md: `The period is \`1 / 250 Hz = 4 ms\`. \`pdMS_TO_TICKS(4)\` is \`4 × 100 / 1000 = 0\` in integer arithmetic, so no. A hardware timer is the right tool.`,
        },
        {
          ask: 'Which resolution do you ask for, and does its prescaler fit?',
          md: `Take \`resolution_hz = 1000000\` (1 µs per count). The driver needs a prescaler of \`80 MHz / 1 MHz = 80\`, well inside a 16-bit prescaler.`,
        },
        {
          ask: 'What alarm count gives 4 ms?',
          md: `\`4 ms / 1 µs = 4000\` counts, with \`auto_reload_on_alarm\` set so that each period starts exactly where the last one ended.`,
        },
        {
          ask: 'How much of a core does the sampling use?',
          md: `\`0.5 ms / 4 ms = 12.5 %\` of one core, in task context. That's acceptable. The alarm callback itself only gives a notification, so its share is tiny.`,
        },
      ],
      takeaway: `Period from frequency, resolution from the precision you need, alarm count from period divided by count time, then a CPU budget from work time over period. Check the budget before you raise the rate.`,
    },

    {
      t: 'callout',
      kind: 'note',
      md: `**Reading old tutorials.** Before ESP-IDF v5 the API was \`timer_init(TIMER_GROUP_0, TIMER_0, &config)\` with \`timer_isr_callback_add\`, from \`driver/timer.h\`. That legacy driver was deprecated in v5.0 and removed in v6.0, so code using it doesn't build on v6.1. The concept (group, prescaler, alarm, auto-reload) is the same.`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      md: `**Doing the work in the alarm callback.** If you read a sensor over I2C, log, or fill a large buffer inside \`on_alarm\`, you break the ISR rules and hold off other interrupts. There's a cost in CPU time too: at 1 kHz, a callback that takes 300 µs consumes 30 % of a core in interrupt context. Wake a task and return.`,
    },

    {
      t: 'predict',
      q: 'A task runs this loop with the default 100 Hz tick. Roughly how often does `sample()` run?',
      code: R`while (1) {
    sample();                       /* takes about 0.2 ms */
    vTaskDelay(pdMS_TO_TICKS(5));
}`,
      choices: [
        {
          t: 'Every 5.2 ms: the work plus the requested delay',
          why: `That assumes the delay has millisecond resolution. Delays are counted in scheduler ticks, and a tick here is 10 ms.`,
        },
        {
          t: 'Every 10 ms: the delay rounds up to one tick',
          why: `That would be a delay of one tick. Work out what pdMS_TO_TICKS(5) evaluates to with integer division.`,
        },
        {
          t: 'As fast as the loop can spin, with no real delay',
          ok: true,
          why: `In integer arithmetic, pdMS_TO_TICKS(5) is 5 × 100 / 1000 = 0. A delay of 0 ticks only yields to tasks of equal priority.`,
        },
      ],
      reveal: `With a 10 ms tick, \`pdMS_TO_TICKS(5)\` rounds down to **0**, and \`vTaskDelay(0)\` doesn't sleep. The loop runs flat out, starves lower-priority tasks and eventually trips the task watchdog.

Any delay shorter than one tick has this trap. For sub-tick periods use a hardware timer, or accept one tick as the minimum.`,
    },

    {
      t: 'worked',
      title: 'Auditing delays before they reach a running system',
      problem: `You inherit firmware with these delays in five task loops: \`pdMS_TO_TICKS(1)\`, \`pdMS_TO_TICKS(5)\`, \`pdMS_TO_TICKS(15)\`, \`pdMS_TO_TICKS(25)\` and \`pdMS_TO_TICKS(100)\`. The tick is the default 100 Hz. Find which loops don't wait as long as their author meant, and which ones are dangerous.`,
      steps: [
        {
          ask: 'What does each expression evaluate to?',
          md: `\`pdMS_TO_TICKS(ms)\` is \`ms × 100 / 1000\` in integer arithmetic: 1 → 0, 5 → 0, 15 → 1, 25 → 2, 100 → 10 ticks.`,
        },
        {
          ask: 'Which of those are dangerous, not only inaccurate?',
          md: `The two that give **0**. \`vTaskDelay(0)\` doesn't sleep, so those loops spin, starve lower-priority tasks and eventually trip the task watchdog. On a running system that shows up as resets.`,
        },
        {
          ask: 'What do the others actually wait?',
          md: `15 ms becomes one tick and 25 ms becomes two, so roughly 10 and 20 ms instead of 15 and 25. 100 ms is exactly 10 ticks. These loops run, only at a different rate than written.`,
        },
        {
          md: `Fix the two zero delays first: give each loop a real wait of at least one tick, or move the timing to a hardware timer if it really needs 1 or 5 ms. Then decide whether 10 and 20 ms are acceptable for the other two. Change one loop at a time and run the system after each change, so you can tell which change broke something if a problem appears.`,
        },
      ],
      takeaway: `Any requested delay below one tick becomes zero, and a zero delay is a spin loop. Evaluate every \`pdMS_TO_TICKS\` against the tick rate before you trust it.`,
    },

    {
      t: 'callout',
      kind: 'safe',
      md: `**Add a fast timer to a working system one step at a time.** Start the new timer at a low rate, measure how long its work takes with \`esp_timer_get_time()\` before and after, and only then raise it to the target rate. Work that doesn't fit in the period piles up, starves other tasks and ends in watchdog resets, which you would much rather see on the bench than in the field. Keep the previous firmware image at hand so you can go back if the system misbehaves.`,
    },

    {
      t: 'exercise',
      prompt: `Rewrite the periodic part of the worked example using \`esp_timer\` instead of \`gptimer\`: a periodic timer with a 1 ms period whose callback takes the sample directly. State one thing you gain and one you lose.`,
      hints: [
        `You need an \`esp_timer_create_args_t\` with at least \`.callback\` and \`.name\`. After that come \`esp_timer_create\` and a start function.`,
        `You give the period in microseconds: \`esp_timer_start_periodic(handle, 1000)\`.`,
        `The callback signature is \`void cb(void *arg)\`. By default it runs in the esp_timer task, not in an ISR, which tells you what you gain and what you lose.`,
      ],
      solution: `\`\`\`c
#include "esp_timer.h"

static void sample_cb(void *arg)
{
    /* take one sample here: task context, keep it short */
}

void app_main(void)
{
    const esp_timer_create_args_t args = {
        .callback = sample_cb,
        .name     = "sample",
    };
    esp_timer_handle_t t;
    ESP_ERROR_CHECK(esp_timer_create(&args, &t));
    ESP_ERROR_CHECK(esp_timer_start_periodic(t, 1000));   /* microseconds */
}
\`\`\`

**What you gain:** much less code, no dedicated hardware timer used up, and a callback that runs in task context, so ordinary non-blocking calls are allowed.

**What you lose:** timing precision. The esp_timer task dispatches the callback, so it's delayed whenever a higher-priority task or a long critical section is running. A slow callback also delays every other esp_timer.

Whether that matters depends on the job. For audio or vibration sampling the jitter matters. For blinking an LED or a timeout it doesn't.`,
    },

    `## A harder case: measuring a pulse

An ultrasonic ranger outputs a pulse whose width is proportional to distance, from about 150 µs to 25 ms. Design two ways to measure it:

1. A GPIO interrupt on both edges that records \`esp_timer_get_time()\` at each.
2. A busy loop that polls the pin.

For each, estimate the error sources: interrupt latency (and what a flash write does to it), the cost of blocking a core for 25 ms, and what the task watchdog thinks of that. Which would you ship?

Then look up the capture feature of the MCPWM peripheral or the RMT peripheral in the ESP-IDF documentation. Both timestamp edges in hardware. Say why that beats both of your designs.`,

    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF General Purpose Timer (GPTimer)',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/gptimer.html',
        },
        {
          title: 'ESP-IDF ESP Timer (High Resolution Timer)',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/esp_timer.html',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A gptimer is created with `resolution_hz = 1000000` and an auto-reload alarm at count 250. How often does the alarm fire?',
      kind: 'code',
      choices: [
        {
          t: 'Every 250 µs (4 kHz)',
          ok: true,
          why: `At 1 MHz resolution one count is 1 µs, so 250 counts is 250 µs.`,
        },
        {
          t: 'Every 250 ms (4 Hz)',
          why: `That would be right at a 1 kHz count rate. The resolution here is a million counts per second.`,
        },
        {
          t: 'Every 4 µs (250 kHz)',
          why: `That divides the wrong way. The alarm period is the count multiplied by the tick time.`,
        },
      ],
    },
    {
      q: 'Which is safe inside a gptimer `on_alarm` callback?',
      kind: 'code',
      choices: [
        {
          t: '`xQueueSendFromISR`, then returning whether a task was woken',
          ok: true,
          why: `The callback runs in interrupt context, where only the FromISR family of FreeRTOS calls is permitted.`,
        },
        {
          t: '`i2c_master_transmit_receive` to read one register from a sensor',
          why: `A bus transaction blocks while it waits for the transfer to finish, and nothing can block in interrupt context.`,
        },
        {
          t: '`ESP_LOGI` to record the time at which the alarm fired',
          why: `Logging takes a lock and formats text. From an interrupt it can deadlock against the task it interrupted.`,
        },
      ],
    },
    {
      q: 'Why does a loop of "do work, then `vTaskDelay(period)`" drift relative to a true periodic schedule?',
      kind: 'concept',
      choices: [
        {
          t: 'Each cycle lasts the work time plus the delay, so the period stretches',
          ok: true,
          why: `The delay starts when the work ends. A hardware timer, or vTaskDelayUntil, anchors each cycle to an absolute time instead.`,
        },
        {
          t: 'The FreeRTOS tick counter loses ticks whenever a task is delayed',
          why: `The tick interrupt is reliable. The inaccuracy comes from the point the delay is measured from.`,
        },
        {
          t: '`vTaskDelay` rounds every delay up to a whole second of ticks',
          why: `Delays are quantised to the tick period (10 ms by default), not to seconds.`,
        },
      ],
    },
    {
      q: 'You need thirty independent timeouts for thirty network sessions. Which facility fits?',
      kind: 'arch',
      choices: [
        {
          t: '`esp_timer`, which multiplexes many software timers onto one hardware timer',
          ok: true,
          why: `Hardware timers are few. esp_timer keeps a sorted list and needs only memory for each timer.`,
        },
        {
          t: 'Thirty `gptimer` instances, one hardware timer per session for the best precision',
          why: `A chip has only a handful of hardware timers, so allocation would fail long before you reached thirty.`,
        },
        {
          t: 'Thirty tasks that each call `vTaskDelay` and then report the timeout',
          why: `That works in principle, but it spends a whole stack on each timeout, which is a poor use of RAM.`,
        },
      ],
    },
    {
      q: 'What does `esp_timer_get_time()` return?',
      kind: 'concept',
      choices: [
        {
          t: 'Microseconds since boot as a 64-bit signed integer',
          ok: true,
          why: `It's a monotonic microsecond clock, which makes it convenient for measuring durations by subtraction.`,
        },
        {
          t: 'The number of FreeRTOS ticks since boot',
          why: `That's what xTaskGetTickCount returns, with 10 ms resolution by default.`,
        },
        {
          t: 'Wall-clock time in seconds since 1970, set from the network',
          why: `Wall-clock time has to be set from a network or an RTC. This function knows only the time since start-up.`,
        },
      ],
    },
  ],
});

// ───────────────────────────────────────────────────────────── 9. UART
lessons.push({
  id: 'esp-l-uart',
  title: 'UART communication',
  minutes: 40,
  summary: `You'll install the driver on a second port, choose its pins, and leave the console alone.`,
  skills: ['esp-uart'],
  blocks: [
    `## Why external devices go on a second UART

A UART is a serial port. You've been using one since the first lesson without setting it up: it carries the ESP32's console. It's also how you connect devices such as GPS modules.

The obvious pins to use for a new device are the ones labelled TX and RX on the dev board. Those are **UART0**, and the board already uses them. The USB-UART chip is wired to them for the console, for the ROM boot messages and for flashing.

You don't have to share. The ESP32 has more than one UART and can route them to almost any pin, so an external device never needs to be on UART0.

Here's what sharing looks like. A GPS module connected to the pins labelled TX and RX puts two transmitters on one wire. The module's sentences appear mixed into the log output, the log lines confuse the module, and \`idf.py flash\` fails to connect until the module is unplugged.`,

    `## How a UART works, briefly

A UART sends bytes with no clock wire. Each byte goes out as a start bit (low), then the data bits least-significant first, then an optional parity bit, then one or more stop bits (high).

With no clock to mark the bits, both ends must agree in advance on how long a bit lasts. That agreed speed is the **baud rate**.

Three more facts complete the picture. The line idles high. TX of one device goes to RX of the other. And the grounds must be joined. The protocols section treats framing and errors in depth.`,

    {
      t: 'figure',
      caption: `The byte 0x41 sent as one 8N1 frame: a low start bit, eight data bits least-significant first, and a high stop bit. At 9600 baud each bit lasts about 104 µs.`,
      svg: `<svg viewBox="0 0 700 200" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <path d="M20 70 H70 V110 H120 V70 H170 V110 H420 V70 H470 V110 H520 V70 H680" fill="none" stroke="var(--sig1)" stroke-width="2"/>
  <g stroke="var(--line)" stroke-dasharray="3 4">
    <line x1="70" y1="40" x2="70" y2="130"/><line x1="120" y1="40" x2="120" y2="130"/><line x1="170" y1="40" x2="170" y2="130"/>
    <line x1="220" y1="40" x2="220" y2="130"/><line x1="270" y1="40" x2="270" y2="130"/><line x1="320" y1="40" x2="320" y2="130"/>
    <line x1="370" y1="40" x2="370" y2="130"/><line x1="420" y1="40" x2="420" y2="130"/><line x1="470" y1="40" x2="470" y2="130"/>
    <line x1="520" y1="40" x2="520" y2="130"/><line x1="570" y1="40" x2="570" y2="130"/>
  </g>
  <g text-anchor="middle" fill="currentColor">
    <text x="145" y="55">1</text><text x="195" y="55">0</text><text x="245" y="55">0</text><text x="295" y="55">0</text>
    <text x="345" y="55">0</text><text x="395" y="55">0</text><text x="445" y="55">1</text><text x="495" y="55">0</text>
  </g>
  <g text-anchor="middle" fill="var(--muted)">
    <text x="40" y="150">idle</text><text x="95" y="150">start</text>
    <text x="145" y="150">D0</text><text x="195" y="150">D1</text><text x="245" y="150">D2</text><text x="295" y="150">D3</text>
    <text x="345" y="150">D4</text><text x="395" y="150">D5</text><text x="445" y="150">D6</text><text x="495" y="150">D7</text>
    <text x="545" y="150">stop</text><text x="625" y="150">idle</text>
  </g>
  <text x="350" y="185" text-anchor="middle" fill="currentColor">0x41 = 0100 0001, sent from bit 0 upwards</text>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'You send the byte 0x03 in 8N1 format. After the start bit, what are the first three data bits on the wire?',
          kind: 'concept',
          choices: [
            {
              t: '1, 1, 0',
              ok: true,
              why: `0x03 is 0000 0011. Data goes out least-significant bit first, so bit 0 (1), then bit 1 (1), then bit 2 (0).`,
            },
            {
              t: '0, 0, 0',
              why: `Those are the top bits of 0x03, which would come first only if the most-significant bit were sent first. UART does it the other way round.`,
            },
            {
              t: '0, 1, 1',
              why: `That is the start bit followed by two data bits. The question starts counting after the start bit.`,
            },
          ],
        },
      ],
    },

    {
      t: 'widget',
      name: 'uart-terminal',
      props: { baud: 115200 },
      caption: `Send bytes and see each frame. Then set a mismatched baud rate and look at what arrives.`,
    },

    `## The UARTs on the ESP32

The classic ESP32 has three UART controllers (UART0 to UART2). Smaller chips have fewer, so check \`SOC_UART_NUM\` or the datasheet for yours.

UART0 is the console by default (115200 baud, GPIO1 TX and GPIO3 RX on the ESP32). On chips with USB Serial/JTAG the console may be on USB instead, and you select that in menuconfig.

Each controller has small hardware FIFOs for transmit and receive. They fill quickly, so the driver adds an interrupt handler that moves bytes between the hardware FIFO and larger **ring buffers** in RAM. That lets your task read and write at its own pace.`,

    {
      t: 'code',
      lang: 'c',
      status: 'idf-built',
      caption: `UART1 on pins you choose, echoing back whatever it receives`,
      code: R`#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/uart.h"
#include "esp_log.h"

#define PORT    UART_NUM_1
#define TX_GPIO 17                   /* choose free pins for your board */
#define RX_GPIO 16
#define RX_BUF  1024

static const char *TAG = "uart";

void app_main(void)
{
    const uart_config_t cfg = {
        .baud_rate  = 9600,
        .data_bits  = UART_DATA_8_BITS,
        .parity     = UART_PARITY_DISABLE,
        .stop_bits  = UART_STOP_BITS_1,
        .flow_ctrl  = UART_HW_FLOWCTRL_DISABLE,
        .source_clk = UART_SCLK_DEFAULT,
    };
    ESP_ERROR_CHECK(uart_driver_install(PORT, RX_BUF, 0, 0, NULL, 0));
    ESP_ERROR_CHECK(uart_param_config(PORT, &cfg));
    ESP_ERROR_CHECK(uart_set_pin(PORT, TX_GPIO, RX_GPIO,
                                 UART_PIN_NO_CHANGE, UART_PIN_NO_CHANGE));

    uint8_t buf[128];
    while (1) {
        int n = uart_read_bytes(PORT, buf, sizeof(buf), pdMS_TO_TICKS(100));
        if (n > 0) {
            uart_write_bytes(PORT, buf, n);
            ESP_LOGI(TAG, "echoed %d bytes", n);
        } else if (n < 0) {
            ESP_LOGE(TAG, "uart_read_bytes failed");
        }
    }
}`,
      explain: [
        {
          lines: '15-22',
          md: 'This is the frame format: 9600 baud, 8 data bits, no parity, 1 stop bit (written "8N1"). It must match the other device exactly.',
        },
        {
          lines: '23',
          md: "This allocates the ring buffers and installs the driver's handler on this UART's interrupt. The hardware raises that interrupt when the 128-byte receive FIFO passes a threshold or the line goes quiet. The arguments, in order: the port, the RX ring buffer size (it must be larger than the hardware FIFO), the TX ring buffer size (0 means writes block until the bytes are in the FIFO), the event queue length and handle (none here), and the interrupt flags.",
        },
        {
          lines: '24',
          md: "This writes the baud rate divider (source clock ÷ baud, with a fractional part) and the frame settings to this UART's clock-divider and configuration registers.",
        },
        {
          lines: '25-26',
          md: 'This routes UART1 TX and RX to the pads you chose, through the GPIO matrix. RTS and CTS are not used.',
        },
        {
          lines: '30',
          md: 'The read returns as soon as the buffer is full **or** after 100 ms, with however many bytes arrived (possibly 0). It does not wait for a line or a message, because UART is a byte stream.',
        },
        {
          lines: '32',
          md: 'This copies bytes to the transmitter. With no TX buffer, it returns once the data has been pushed to the hardware FIFO.',
        },
      ],
    },

    {
      t: 'callout',
      kind: 'hw',
      md: `**Choosing the pins.** On an ESP32 module without PSRAM, GPIO16/17 are the conventional UART2 pins and they're free. On PSRAM modules they're taken.

Avoid strapping pins, for TX in particular. A UART idles **high**, and another device holding a strapping pin at reset can change the boot mode.

Remember the 3.3 V levels as well: a 5 V device's TX needs a divider before the ESP32's RX.`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'On a classic ESP32 module with 3.3 V flash, you route UART1 RX to GPIO12. The GPS module is powered with the board, and its TX idles high from power-on. What do you expect?',
          kind: 'circuit',
          choices: [
            {
              t: 'The board no longer boots',
              ok: true,
              why: `The GPS holds GPIO12 high while the chip comes out of reset. GPIO12 selects the flash voltage, high selects 1.8 V, and the 3.3 V flash can't be read.`,
            },
            {
              t: 'It works, since RX is only an input',
              why: `Being an input is exactly what lets the GPS set the pin's level. The trouble is what that level is at the moment of reset.`,
            },
            {
              t: 'Bytes arrive garbled until the GPS has settled',
              why: `Garbled bytes come from a baud or level mismatch. This pin choice causes trouble before any firmware runs at all.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'safe',
      md: `**Power both sides before the signal flows.** The input limit of VDD + 0.3 V is relative to the ESP32's own supply. When the ESP32 is unpowered, its VDD is 0 V, so an idle-high TX from a device on its own supply already puts the pin far above that limit. Join the grounds first, power the boards together (or power the ESP32 first), and if the device must stay powered while the ESP32 is off, put a series resistor or a level shifter in the line and check the device's datasheet for its idle state.`,
    },

    `## Events, and where a message ends

The example polls for data with a timeout. There's a better way to find out what the port is doing. If you pass a queue handle to \`uart_driver_install\`, the driver posts \`uart_event_t\` items to it:

- \`UART_DATA\` when bytes arrive.
- \`UART_FIFO_OVF\` and \`UART_BUFFER_FULL\` when your task isn't reading fast enough.
- \`UART_FRAME_ERR\` and \`UART_PARITY_ERR\` for line errors.
- \`UART_BREAK\` for a break condition.

A task that blocks on that queue reacts to data without polling. It also learns about overruns, which a plain read loop never reports.

Now the second idea in this section. UART carries bytes, not messages, so **you** define where a message ends: a terminator such as a newline, a length prefix, or a gap in time. Never assume one \`uart_read_bytes\` call returns one whole message.`,

    {
      t: 'check',
      questions: [
        {
          q: 'Your event task receives `UART_BUFFER_FULL` right after a long flash write kept the reading task busy. What does that tell you?',
          kind: 'arch',
          choices: [
            {
              t: 'Incoming bytes were lost',
              ok: true,
              why: `The ring buffer filled because nobody was reading it, so bytes that arrived after that had nowhere to go. Read faster, enlarge the buffer, or resynchronise your parser.`,
            },
            {
              t: 'The baud rates of the two ends differ',
              why: `A rate mismatch shows up as framing errors and garbage bytes. This event is about how much data is waiting, not how it was decoded.`,
            },
            {
              t: 'The other device sent a break condition',
              why: `A break has its own event type. This one reports that the receive side ran out of room.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'mistake',
      md: `**Reusing UART0 casually.** If you install your own driver on \`UART_NUM_0\`, or wire a device to its pins, you're fighting the console. Log output goes to your device. The device's output corrupts the monitor and auto-reset flashing. And the ROM prints its boot messages on those pins at every reset, whatever your firmware does.

If a design truly needs UART0's pins, move the console (menuconfig, console output options). Accept that the ROM boot log still appears there unless it's silenced by the relevant strapping pin.`,
    },

    {
      t: 'predict',
      q: 'A device sends the 12 bytes `TEMP=23.5C\\r\\n` once a second at 9600 baud. Your loop calls `uart_read_bytes(PORT, buf, 128, pdMS_TO_TICKS(5))` and prints what each call returns. With a 10 ms tick, what do you expect to see for one message?',
      choices: [
        {
          t: 'One read returning all 12 bytes, since they go together',
          why: `For that, the whole message would have to be in the buffer before the read returns. At this speed 12 bytes take over 12 ms to arrive.`,
        },
        {
          t: 'Several reads, each returning a fragment of the message',
          ok: true,
          why: `At 9600 baud each byte takes about 1 ms, and the read returns whatever has arrived when its short timeout expires.`,
        },
        {
          t: 'Nothing, because the timeout is shorter than a message',
          why: `A timeout doesn't discard data. The read returns the bytes that have arrived, and the rest come out on later calls.`,
        },
      ],
      reveal: `Let's work out the timing. At 9600 baud a 10-bit frame takes 1.04 ms, so the 12-byte message takes about 12.5 ms to arrive.

The read has a 5 ms timeout, which rounds to 0 ticks at a 10 ms tick, so it returns immediately. The reads slice the message into pieces.

A longer timeout isn't the fix, because you'd still be guessing where the message ends. The fix is a parser: accumulate bytes into a line buffer until you see the terminator, and only then treat it as a message.`,
    },

    {
      t: 'exercise',
      prompt: `Modify the worked example so that it assembles incoming bytes into lines: accumulate until \`'\\n'\`, then log the complete line (without the line ending) and start again. Lines longer than 80 characters must be dropped without overflowing anything.`,
      hints: [
        `Keep a second buffer and an index that persist across reads. Process the bytes each read returns one at a time.`,
        `When you see \`'\\n'\`, terminate the string, log it and reset the index. Ignore \`'\\r'\`.`,
        `For over-long lines you need to remember that you're discarding until the next newline. A boolean \`overflow\` flag does that.`,
      ],
      solution: `\`\`\`c
char line[81];
size_t len = 0;
bool overflow = false;
uint8_t buf[128];

while (1) {
    int n = uart_read_bytes(PORT, buf, sizeof(buf), pdMS_TO_TICKS(100));
    for (int i = 0; i < n; i++) {
        char c = (char)buf[i];
        if (c == '\\n') {
            if (!overflow) {
                line[len] = '\\0';
                ESP_LOGI(TAG, "line: %s", line);
            } else {
                ESP_LOGW(TAG, "dropped over-long line");
            }
            len = 0;
            overflow = false;
        } else if (c == '\\r') {
            /* ignore */
        } else if (len < sizeof(line) - 1) {
            line[len++] = c;
        } else {
            overflow = true;
        }
    }
}
\`\`\`

Look closely at the bound check \`len < sizeof(line) - 1\`. It's the only thing standing between a noisy or malicious serial peer and a stack buffer overflow. Input from a wire is untrusted input, and the security section returns to exactly this pattern.`,
    },

    {
      t: 'exercise',
      prompt: `**Find the bug.** This loop is meant to log whatever text arrives. It works in every bench test with short messages and corrupts memory in the field. There are two inputs for which the marked line writes outside \`buf\`. Find both, then give the largest length argument (a number) that makes the terminator write safe for every non-negative return value.`,
      code: R`char buf[64];
while (1) {
    int n = uart_read_bytes(PORT, buf, sizeof(buf), pdMS_TO_TICKS(100));
    buf[n] = '\0';                      /* <-- */
    ESP_LOGI(TAG, "got: %s", buf);
}`,
      hints: [
        `List every value \`uart_read_bytes\` can return, not only the ones you saw on the bench.`,
        `It returns the number of bytes read, which can be as large as the length you asked for. On error it returns −1.`,
        `If 64 bytes arrive, where does \`buf[64]\` point? If the call fails, where does \`buf[-1]\` point? Leave one byte for the terminator, and test \`n\` before you use it as an index.`,
      ],
      solution: `Here are the two inputs:

- When a burst fills the buffer, \`n\` is 64, and \`buf[64]\` is one byte **past the end** of the array. That's a stack overwrite triggered by whoever is on the other end of the wire.
- When the call fails, \`n\` is −1, and \`buf[-1]\` is one byte **before** the array.

The fix is to read at most **63** bytes and check the result:

\`\`\`c
int n = uart_read_bytes(PORT, buf, sizeof(buf) - 1, pdMS_TO_TICKS(100));
if (n > 0) {
    buf[n] = '\\0';
    ESP_LOGI(TAG, "got: %s", buf);
}
\`\`\`

Why didn't testing find it? Short bench messages never reach 64 bytes in one read. The data may also contain a zero byte or half a message. Dealing with that is the parser's job, as in the previous exercise.`,
      answer: { type: 'number', value: 63, tol: 0, unit: 'bytes' },
    },

    {
      t: 'worked',
      title: 'Bringing up a new serial device without risking either board',
      problem: `You want to connect a sensor module with a UART to an ESP32 dev board. Its datasheet says 9600 baud, 8N1, but you aren't sure whether it runs its I/O at 3.3 V or 5 V. Plan the bring-up from an unwired module to a working link.`,
      steps: [
        {
          ask: "How do you find out the module's signal level before connecting it?",
          md: `Power the module alone and measure its TX pin against its ground with a multimeter. A UART idles high, so the meter shows the high level directly. Above 3.6 V (VDD + 0.3 V) it needs a divider or level shifter before the ESP32's RX.`,
        },
        {
          ask: 'Which pins do you use on the ESP32?',
          md: `Not UART0 (GPIO1/3, the console), not a strapping pin (the idle-high TX would hold it high at reset), not GPIO6 to 11 or input-only pins for TX. GPIO16/17 on a module without PSRAM, routed to UART1, are a good choice.`,
        },
        {
          ask: 'How can you test your firmware before the module is attached?',
          md: `Connect the ESP32's own TX pin to its RX pin with a wire (a loopback). The echo example then receives exactly what it sends, which proves the pins, baud rate and driver set-up on their own.`,
        },
        {
          md: `Now wire ground first, then module TX to ESP32 RX and ESP32 TX to module RX, and set 9600 8N1 in \`uart_config_t\`. If you see garbage, check the baud rate and the frame format before you suspect the wiring.`,
        },
      ],
      takeaway: `Measure the level, choose pins that don't affect boot or the console, prove the firmware in loopback, then connect ground before signals. Each step tests one thing, so a failure tells you where to look.`,
    },

    {
      t: 'worked',
      title: 'Will the ring buffer survive a busy task?',
      problem: `A device streams data at 57600 baud, 8N1, without pauses. Your reading task can be held up for at most 150 ms (for example by higher-priority work). The RX ring buffer passed to \`uart_driver_install\` is 1024 bytes. Does any data get lost?`,
      steps: [
        {
          ask: 'How many bytes per second does the line carry?',
          md: `An 8N1 frame is 10 bits (start, 8 data, stop), so \`57600 / 10 = 5760\` bytes per second.`,
        },
        {
          ask: 'How many bytes arrive while the task is held up?',
          md: `\`5760 × 0.150 = 864\` bytes.`,
        },
        {
          ask: 'Does that fit?',
          md: `\`1024 − 864 = 160\` bytes to spare, so nothing is lost in this worst case. The margin is small: a slightly longer delay or a higher baud rate would overflow it.`,
        },
        {
          md: `Pass an event queue to the driver and log \`UART_BUFFER_FULL\` and \`UART_FIFO_OVF\`. If your estimate of the worst delay was wrong, those events tell you in testing instead of as silently missing data in the field.`,
        },
      ],
      takeaway: `Bytes per second is baud divided by bits per frame; multiply by the longest time nobody reads, and compare with the buffer. Then make the driver report overflows, so you can see whether the estimate holds.`,
    },

    `## A harder case: two boards on one link

Connect UART1 of two ESP32 boards (TX to RX both ways, grounds joined). Design a small framed protocol so that one board can send a command with a payload of up to 32 bytes and know whether the other received it intact.

You'll need to choose a start byte, a length field, a check value and an acknowledgement. You also need to decide what the sender does after no reply for 200 ms.

Then list what goes wrong if the receiving board's task is busy for 300 ms while a burst arrives at 115200 baud. Count the bytes against the ring buffer size, and say which UART event would tell you.`,

    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF UART driver',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/uart.html',
        },
        {
          title: 'USB Serial/JTAG Controller Console',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32c3/api-guides/usb-serial-jtag-console.html',
        },
      ],
    },
  ],
  quiz: [
    {
      q: "Why should a peripheral not be wired to the dev board's TX0/RX0 pins?",
      kind: 'circuit',
      choices: [
        {
          t: 'They are the console and flashing UART, already driven by the USB-UART chip',
          ok: true,
          why: `A second transmitter on those lines collides with the console and can block auto-reset flashing.`,
        },
        {
          t: 'UART0 runs at a baud rate fixed by the ROM, which few peripherals match',
          why: `You can configure its baud rate like any other port's. Think about who else is already using those wires.`,
        },
        {
          t: 'The UART0 pins are input-only pads, so the peripheral could never receive',
          why: `GPIO1 and GPIO3 on the ESP32 are ordinary bidirectional pads. The input-only group is GPIO34 to 39.`,
        },
      ],
    },
    {
      q: 'What is the role of the RX ring buffer given to `uart_driver_install`?',
      kind: 'arch',
      choices: [
        {
          t: 'The UART interrupt moves bytes from the hardware FIFO into it for the task to read',
          ok: true,
          why: `The hardware FIFO holds only a little data. The driver's ISR drains it into RAM so that nothing is lost while the task is busy.`,
        },
        {
          t: 'It stores the baud rate and frame configuration that `uart_param_config` later applies',
          why: `Those settings live in the UART's configuration registers. A ring buffer holds data, not configuration.`,
        },
        {
          t: 'It is where log output is formatted before the driver sends it to the console',
          why: `Logging has its own path. This buffer belongs to the driver instance for one port.`,
        },
      ],
    },
    {
      q: 'A receiver configured for 115200 baud is connected to a device sending at 9600. What arrives?',
      kind: 'concept',
      choices: [
        {
          t: 'Garbage bytes and framing errors',
          ok: true,
          why: `The receiver samples twelve times too fast, so it reads one long transmitted bit as many bits. Start and stop bits then fall in the wrong places.`,
        },
        {
          t: 'The correct bytes, twelve times slower',
          why: `The receiver has no clock wire to adapt to. It samples at its own configured bit time, right or wrong.`,
        },
        {
          t: 'Nothing at all',
          why: `The line still toggles, so the receiver still detects start bits. It doesn't stay silent.`,
        },
      ],
    },
    {
      q: '`uart_read_bytes(port, buf, 100, pdMS_TO_TICKS(50))` returns 37. What does that mean?',
      kind: 'code',
      choices: [
        {
          t: '37 bytes had arrived when the 50 ms timeout expired',
          ok: true,
          why: `The call returns early only when it reaches the requested length. Otherwise it returns whatever is available at the timeout.`,
        },
        {
          t: 'An error occurred after 37 bytes had been received',
          why: `The driver reports an error with a negative return value. A positive count is a normal partial read.`,
        },
        {
          t: "The device's message was exactly 37 bytes long",
          why: `The driver has no notion of messages. A count only tells you how many bytes had arrived by then.`,
        },
      ],
    },
    {
      q: "A 5 V Arduino's TX is to be connected to an ESP32 RX pin. What is required?",
      kind: 'circuit',
      choices: [
        {
          t: 'A level shifter or divider on that line, plus a common ground',
          ok: true,
          why: `The datasheet limits an input to VDD + 0.3 V, and the idle-high UART line would sit at 5 V on the pin.`,
        },
        {
          t: 'Nothing, because a UART line idles low and so rests at 0 V most of the time',
          why: `UART idles high, so the pin would see 5 V almost all the time.`,
        },
        {
          t: 'Only matching baud rates and frame format on both sides',
          why: `You do need matching baud to decode the bytes, but it does nothing about the voltage on the pin.`,
        },
      ],
    },
  ],
});

// ───────────────────────────────────────────────────────────── 10. I2C
lessons.push({
  id: 'esp-l-i2c',
  title: 'I2C with the master driver',
  minutes: 45,
  summary: `You'll work with bus and device handles, probe for a device, read a register with a repeated start, and size the pull-ups.`,
  skills: ['esp-i2c'],
  blocks: [
    `## Why I2C failures look alike

I2C is a two-wire bus that connects a controller to sensors and other devices. It's convenient, and it has one property that makes it hard to debug: its failures all look alike from software. The only feedback the bus gives you is one bit, acknowledged or not. To reason backwards from that bit, you need to know what's on the wires.

Here's the situation you'll probably meet first. A temperature sensor is wired with SDA, SCL, 3.3 V and ground, and the address in the code matches the breakout board's silkscreen. The first transaction still fails with a timeout or "not found" error.

The cause could be the wiring, the address, the pull-ups, the pins or the code. The error alone doesn't say which, so let's look at how the bus works.`,

    `## How the bus works, briefly

There are two lines, **SDA** (data) and **SCL** (clock), and every device shares them.

All outputs are **open-drain**, the arrangement from the end of the GPIO lesson: a device can pull a line low or release it. **Pull-up resistors** take the released lines high. Without pull-ups the lines never go high and nothing works.

A transaction goes like this. The controller issues a **start**, then sends a 7-bit **address** plus a read/write bit. The addressed device pulls SDA low for one clock to acknowledge, which is called an **ACK**. Data bytes follow, each acknowledged by the receiver, and a **stop** ends the transaction.

What if no device has that address? Then nobody pulls SDA low. That's a **NACK**.

To read a register, most sensors want this sequence: start, address+write, register number, **repeated start**, address+read, data bytes, stop. The repeated start keeps the bus claimed between the two halves.`,

    {
      t: 'figure',
      caption: `The register read from the worked example below, as bytes on the bus: the controller writes the register number, issues a repeated start, and reads two bytes from the sensor at 0x48.`,
      svg: `<svg viewBox="0 0 710 200" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <text x="157" y="45" text-anchor="middle" fill="var(--muted)">write the register number</text>
  <text x="484" y="45" text-anchor="middle" fill="var(--muted)">read two data bytes</text>
  <rect x="30" y="60" width="38" height="40" fill="var(--surface)" stroke="currentColor"/>
  <text x="49" y="85" text-anchor="middle" fill="currentColor">S</text>
  <rect x="68" y="60" width="70" height="40" fill="var(--surface)" stroke="currentColor"/>
  <text x="103" y="85" text-anchor="middle" fill="currentColor">0x48 W</text>
  <rect x="138" y="60" width="38" height="40" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="157" y="85" text-anchor="middle" fill="currentColor">A</text>
  <rect x="176" y="60" width="70" height="40" fill="var(--surface)" stroke="currentColor"/>
  <text x="211" y="85" text-anchor="middle" fill="currentColor">0x00</text>
  <rect x="246" y="60" width="38" height="40" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="265" y="85" text-anchor="middle" fill="currentColor">A</text>
  <rect x="284" y="60" width="38" height="40" fill="var(--surface)" stroke="currentColor"/>
  <text x="303" y="85" text-anchor="middle" fill="currentColor">Sr</text>
  <rect x="322" y="60" width="70" height="40" fill="var(--surface)" stroke="currentColor"/>
  <text x="357" y="85" text-anchor="middle" fill="currentColor">0x48 R</text>
  <rect x="392" y="60" width="38" height="40" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="411" y="85" text-anchor="middle" fill="currentColor">A</text>
  <rect x="430" y="60" width="70" height="40" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="465" y="85" text-anchor="middle" fill="currentColor">0x19</text>
  <rect x="500" y="60" width="38" height="40" fill="var(--surface)" stroke="currentColor"/>
  <text x="519" y="85" text-anchor="middle" fill="currentColor">A</text>
  <rect x="538" y="60" width="70" height="40" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="573" y="85" text-anchor="middle" fill="currentColor">0x00</text>
  <rect x="608" y="60" width="38" height="40" fill="var(--surface)" stroke="currentColor"/>
  <text x="627" y="85" text-anchor="middle" fill="currentColor">N</text>
  <rect x="646" y="60" width="38" height="40" fill="var(--surface)" stroke="currentColor"/>
  <text x="665" y="85" text-anchor="middle" fill="currentColor">P</text>
  <rect x="30" y="128" width="24" height="18" fill="var(--surface)" stroke="currentColor"/>
  <text x="62" y="142" fill="currentColor">sent by the controller</text>
  <rect x="330" y="128" width="24" height="18" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="362" y="142" fill="currentColor">sent by the sensor</text>
  <text x="355" y="182" text-anchor="middle" fill="var(--muted)">S start, Sr repeated start, A ACK, N NACK, P stop</text>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'The controller starts a write to the device at 7-bit address 0x48. Which byte goes on the wire right after the start condition?',
          kind: 'concept',
          choices: [
            {
              t: '0x90',
              ok: true,
              why: `The 7-bit address fills the top seven bits and the R/W bit (0 for write) is the lowest bit: 0x48 shifted left by one is 0x90.`,
            },
            {
              t: '0x48',
              why: `That is the address on its own. The byte on the wire also carries the read/write bit, so the address has to make room for it.`,
            },
            {
              t: '0x91',
              why: `The lowest bit is the direction, and 1 means read. This transfer is a write.`,
            },
          ],
        },
      ],
    },

    {
      t: 'widget',
      name: 'i2c-visualizer',
      props: { device: 'tmp102' },
      caption: `A register read from a TMP102-style sensor, shown bit by bit. Remove the pull-ups and see what the lines do.`,
    },

    `## How the ESP-IDF master driver models the bus

The driver models the bus and each device on it as separate handles:

- A **bus handle** owns the I2C controller, the two pins and the lock that serialises access.
- A **device handle** records one target's address and clock speed. You make every transfer on a device handle.

On the ESP32 the I2C signals go through the GPIO matrix, so any two free bidirectional pins work. GPIO21/22 are the conventional choice on ESP32 dev boards.`,

    {
      t: 'code',
      lang: 'c',
      status: 'idf-built',
      caption: `Probe for the device first, then read a 16-bit register (a TMP102-style sensor at 0x48)`,
      code: R`#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/i2c_master.h"
#include "esp_log.h"

#define SDA_GPIO    21               /* choose pins for your board */
#define SCL_GPIO    22
#define SENSOR_ADDR 0x48
#define REG_TEMP    0x00

static const char *TAG = "i2c";

void app_main(void)
{
    const i2c_master_bus_config_t bus_cfg = {
        .i2c_port          = I2C_NUM_0,
        .sda_io_num        = SDA_GPIO,
        .scl_io_num        = SCL_GPIO,
        .clk_source        = I2C_CLK_SRC_DEFAULT,
        .glitch_ignore_cnt = 7,
        .flags.enable_internal_pullup = true,
    };
    i2c_master_bus_handle_t bus;
    ESP_ERROR_CHECK(i2c_new_master_bus(&bus_cfg, &bus));

    esp_err_t err = i2c_master_probe(bus, SENSOR_ADDR, 100);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "no ACK from 0x%02x: %s", SENSOR_ADDR, esp_err_to_name(err));
        return;
    }

    const i2c_device_config_t dev_cfg = {
        .dev_addr_length = I2C_ADDR_BIT_LEN_7,
        .device_address  = SENSOR_ADDR,
        .scl_speed_hz    = 100000,
    };
    i2c_master_dev_handle_t dev;
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus, &dev_cfg, &dev));

    while (1) {
        const uint8_t reg = REG_TEMP;
        uint8_t rx[2];
        err = i2c_master_transmit_receive(dev, &reg, 1, rx, 2, 100);
        if (err == ESP_OK) {
            int16_t raw = (int16_t)((rx[0] << 8) | rx[1]) >> 4;
            ESP_LOGI(TAG, "raw %d = %d milli-degC", raw, (raw * 625) / 10);
        } else {
            ESP_LOGW(TAG, "read failed: %s", esp_err_to_name(err));
        }
        vTaskDelay(pdMS_TO_TICKS(1000));
    }
}`,
      explain: [
        {
          lines: '15-24',
          md: "`i2c_new_master_bus` does four things. It claims controller 0 (the ESP32 has two). It configures both pads as open-drain with their inputs enabled. It routes SDA and SCL to them through the GPIO matrix. And it installs the driver's handler on the controller's interrupt. From then on, a transfer is run by the hardware and that interrupt while the calling task blocks.",
        },
        {
          lines: '15-22',
          md: 'These are the bus settings. `glitch_ignore_cnt` is the width of the input glitch filter (7 is the documented typical value). `enable_internal_pullup` turns on the weak internal pull-ups, which is only a stopgap.',
        },
        {
          lines: '26-30',
          md: '`i2c_master_probe` sends only the address and reports whether anything ACKed. Doing this first separates "nothing is there" from "my register code is wrong". The last argument is a timeout in milliseconds. A NACK gives `ESP_ERR_NOT_FOUND`. `ESP_ERR_TIMEOUT` from a probe usually means the lines cannot go high, so check the pull-ups.',
        },
        {
          lines: '32-36',
          md: 'This describes the device: a 7-bit address (**not** shifted left, because the driver adds the R/W bit) and its SCL frequency. 100 kHz is standard mode.',
        },
        {
          lines: '43',
          md: 'One call performs the whole register read: start, address+W, the register byte, repeated start, address+R, two data bytes with the controller NACKing the last, stop. If the device NACKs its address or the register byte, the call returns `ESP_ERR_INVALID_RESPONSE`.',
        },
        {
          lines: '45',
          md: 'The sensor sends the high byte first. Its 12-bit reading is left-justified in 16 bits, so we combine the two bytes and shift right by 4. Casting to `int16_t` before shifting keeps the sign for temperatures below zero.',
        },
        {
          lines: '46',
          md: 'One count is 0.0625 °C, which is 62.5 thousandths of a degree. So `raw * 625 / 10` is the temperature in milli-degrees, with no floating point and the right sign. As a check, 25 °C is raw 400 and prints 25000.',
        },
        {
          lines: '48',
          md: 'A failed read is reported and retried next second. One NACK should not reboot a product.',
        },
      ],
    },

    {
      t: 'check',
      questions: [
        {
          q: 'On a new board, `i2c_master_probe` returns `ESP_ERR_TIMEOUT` instead of `ESP_ERR_NOT_FOUND`. What do you check first?',
          kind: 'circuit',
          choices: [
            {
              t: 'That SDA and SCL idle high',
              ok: true,
              why: `A timeout from a probe usually means the lines can't go high, so the controller never completes even the address byte. A multimeter on each line shows whether the pull-ups are doing their job.`,
            },
            {
              t: 'Whether the address is in 8-bit form',
              why: `A wrong address still lets the address byte go out; nobody answers, and that gives a NACK. A timeout points at something earlier on the wire.`,
            },
            {
              t: 'Whether the register number is right',
              why: `A probe sends only the address. No register number is involved yet, so it can't be the cause.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'note',
      md: `**Reading old tutorials.** The previous I2C API (\`driver/i2c.h\`: \`i2c_param_config\`, \`i2c_driver_install\`, \`i2c_cmd_link_create\`, \`i2c_master_write_byte\` ...) built each transaction from commands by hand. \`driver/i2c_master.h\`, shown here, replaced it in ESP-IDF v5.2.

The legacy driver still ships in v6.1, but it was declared end-of-life in v6.0 and is scheduled for removal in v7.0. You can't use the two together in one program.

Old code also often writes the address as \`(0x48 << 1) | READ_BIT\`. With the new driver you give the plain 7-bit address.`,
    },

    `## Sizing the pull-ups

What makes the line rise? On an open-drain line, the rising edge is the pull-up resistor charging the bus capacitance (the wires, the pins, every device). That puts limits on the resistor in both directions.

If the pull-up is too weak, the line rises too slowly to reach a valid high in time. If it's too strong, devices can't pull the line low enough. Typical external values are 2.2 kΩ to 10 kΩ to 3.3 V, lower for faster or longer buses. The I2C specification gives the calculation.

The ESP32's internal pull-ups are tens of kilohms. They may get a single sensor on short wires working at 100 kHz, and you shouldn't rely on them beyond the bench.

One more thing to check: many breakout boards already carry pull-ups. Several such boards in parallel can add up to a pull-up that's too strong.`,

    {
      t: 'check',
      questions: [
        {
          q: 'A single sensor breakout with 10 kΩ pull-ups works at 100 kHz but gives errors at 400 kHz on a 30 cm cable. Which change addresses the cause?',
          kind: 'circuit',
          choices: [
            {
              t: 'Fit lower-value external pull-ups',
              ok: true,
              why: `At 400 kHz the line has less time to rise, and a long cable adds capacitance. A stronger pull-up charges it faster, within the range the specification allows.`,
            },
            {
              t: 'Also enable the internal pull-ups',
              why: `The internal pull-ups are tens of kilohms. In parallel with 10 kΩ they make only a small difference to the rise time.`,
            },
            {
              t: 'Raise the glitch filter setting',
              why: `The filter ignores short spikes on the inputs. It can't make a slow edge rise any faster.`,
            },
          ],
        },
      ],
    },

    {
      t: 'worked',
      title: 'Checking the combined pull-up of a growing bus',
      problem: `A bus has four breakout boards, each with 4.7 kΩ pull-ups on SDA and SCL. Someone has also fitted 2.2 kΩ external pull-ups at the ESP32. The I2C specification (UM10204, linked below) requires standard- and fast-mode devices to sink 3 mA while holding a line at 0.4 V or less. Is the bus within that, and what do you change?`,
      steps: [
        {
          ask: 'What is the combined pull-up on one line?',
          md: `Four 4.7 kΩ in parallel give \`4.7 kΩ / 4 = 1175 Ω\`. In parallel with 2.2 kΩ: \`1 / (1/1175 + 1/2200) ≈ 766 Ω\`.`,
        },
        {
          ask: 'How much current must a device sink to hold the line at 0.4 V?',
          md: `The resistors see \`3.3 − 0.4 = 2.9 V\`, so \`2.9 V / 766 Ω ≈ 3.8 mA\`. That's more than the 3 mA a device is required to sink, so a device may not pull the line low enough to be read as 0.`,
        },
        {
          ask: 'What is the smallest pull-up that stays within 3 mA?',
          md: `\`2.9 V / 0.003 A ≈ 967 Ω\`. The combined value must stay above that.`,
        },
        {
          ask: 'Which change brings it back?',
          md: `Remove the 2.2 kΩ externals: the four boards alone give 1175 Ω, which needs \`2.9 / 1175 ≈ 2.5 mA\`. Better still, remove the pull-ups from all but one or two boards (most breakouts have solder jumpers or small resistors for this), so adding a board later doesn't push the bus out of range again.`,
        },
      ],
      takeaway: `Pull-ups on a shared bus add in parallel. Work out the combined value whenever you add a board, and keep the sink current within the specification.`,
    },

    {
      t: 'worked',
      title: 'How long does one register read hold the bus?',
      problem: `The worked example reads a 2-byte register: address+W, the register number, address+R and two data bytes. Each byte takes 9 clock periods (8 bits and the ACK). Estimate how long one read occupies the bus at 100 kHz and at 400 kHz, ignoring the start, stop and driver overhead.`,
      steps: [
        {
          ask: 'How many clock periods does the read need?',
          md: `Five bytes on the wire: \`5 × 9 = 45\` clock periods.`,
        },
        {
          ask: 'How long is that at 100 kHz?',
          md: `One period is 10 µs, so \`45 × 10 µs = 450 µs\`.`,
        },
        {
          ask: 'And at 400 kHz?',
          md: `One period is 2.5 µs, so \`45 × 2.5 µs ≈ 113 µs\`. Only raise the speed if every device on the bus supports it and the pull-ups give fast enough edges.`,
        },
      ],
      takeaway: `Count bytes on the wire, multiply by 9 clocks each and by the clock period. That number is what other tasks sharing the bus wait for.`,
    },

    {
      t: 'callout',
      kind: 'safe',
      md: `**Check where a breakout's pull-ups go before you connect it.** The pull-ups decide the high level on SDA and SCL. A board powered from 5 V can pull both lines to 5 V, which is above the ESP32's input limit. Power the breakout from the 3V3 pin, then, before connecting SDA and SCL to the ESP32, measure each line against ground with a multimeter: it should read about 3.3 V. Connect ground first, and add one board at a time so a bad one is easy to find.`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      md: `**Using the 8-bit address from a datasheet.** Some datasheets give "write address 0x90, read address 0x91". Those are the 7-bit address 0x48 shifted left with the R/W bit appended. If you put 0x90 in \`device_address\`, you're addressing a device that doesn't exist, and every transfer NACKs. The test is this: if a documented address is above 0x7F, it's in 8-bit form, so shift it right by one.`,
    },

    {
      t: 'predict',
      q: 'The sensor is wired correctly but SDA and SCL are swapped on the breadboard. `i2c_master_probe` is called. What is the most likely result?',
      choices: [
        {
          t: 'It succeeds, because both lines are open-drain and electrically equivalent',
          why: `Being electrically similar doesn't make the lines logically equivalent. The device looks for a specific pattern of one line changing while the other is high.`,
        },
        {
          t: 'It fails with a NACK or timeout: the device never sees a valid start',
          ok: true,
          why: `The device treats the controller's clock as data and the data as clock. It doesn't recognise its address, so it never acknowledges.`,
        },
        {
          t: 'The sensor is damaged, because its clock input is driven as a data line',
          why: `Both lines are open-drain at the same voltage, so swapping them stresses nothing. The fault is purely logical.`,
        },
      ],
      reveal: `Nothing is damaged, and nothing acknowledges.

The wider point is that a swapped pair, a wrong address, a missing ground, an unpowered sensor and a missing pull-up all produce the same software symptom. That's why you troubleshoot the physical side first, in this order:

1. Check for power at the sensor's pins.
2. Check that both lines idle **high** on a multimeter. If they don't, suspect the pull-ups or a short.
3. Probe every address to see whether anything answers anywhere.
4. Only then look at the register code.`,
    },

    {
      t: 'exercise',
      prompt: `Write a bus scanner: after creating the bus in the worked example, probe every valid 7-bit address and log the ones that acknowledge. Which address range should the loop cover, and what timeout is sensible?`,
      hints: [
        `7-bit addresses run from 0x00 to 0x7F, but the I2C specification reserves a few at each end.`,
        `Scan 0x08 to 0x77 inclusive.`,
        `\`i2c_master_probe(bus, addr, timeout_ms)\` returns \`ESP_OK\` on ACK. A short timeout such as 50 ms keeps a scan of 112 addresses reasonable even when something is wrong.`,
      ],
      solution: `\`\`\`c
int found = 0;
for (uint16_t addr = 0x08; addr <= 0x77; addr++) {
    if (i2c_master_probe(bus, addr, 50) == ESP_OK) {
        ESP_LOGI(TAG, "device at 0x%02x", addr);
        found++;
    }
}
ESP_LOGI(TAG, "%d device(s) found", found);
\`\`\`

The code is short. The useful part is interpreting what it prints:

- **Nothing found:** look at the wiring, power, pull-ups or pins.
- **Found at an unexpected address:** an address-select pin is strapped differently from what you assumed, or you had the 8-bit form.
- **Every address "found":** SDA is stuck low (a short, or a device holding it), so every address appears acknowledged.
- **Each probe times out slowly:** SCL is stuck low, or there are no pull-ups.`,
    },

    {
      t: 'exercise',
      prompt: `**Read the code, then find the bug.** Someone "simplified" the conversion line of the worked example. At 25 °C the sensor returns the bytes \`0x19\` and \`0x00\` (the correct raw value is 400). What value does this line give \`raw\`? Answer in decimal.`,
      code: R`uint8_t rx[2];                               /* rx[0] = 0x19, rx[1] = 0x00 */
int16_t raw = rx[0] << 8 | rx[1] >> 4;`,
      hints: [
        `The line has no parentheses. In which order does C apply \`<<\`, \`>>\` and \`|\`?`,
        `Both shifts bind more tightly than \`|\`. So the right shift applies to \`rx[1]\` alone.`,
        `Evaluate \`(0x19 << 8) | (0x00 >> 4)\`, then convert the result to decimal.`,
      ],
      solution: `Shifts have higher precedence than \`|\`, so the line computes \`(rx[0] << 8) | (rx[1] >> 4)\` = \`0x1900\` = **6400**. Multiplied by 0.0625, that's 400 °C.

The intended expression combines the bytes first and then shifts the 16-bit result:

\`\`\`c
int16_t raw = (int16_t)((rx[0] << 8) | rx[1]) >> 4;      /* 0x1900 >> 4 = 0x190 = 400 */
\`\`\`

The cast matters too. \`rx[0] << 8\` is computed as an \`int\`, so without the cast to \`int16_t\` a reading below zero (top bit of \`rx[0]\` set) would come out as a large positive number.

This gives you a diagnostic for later. A value that's exactly 16 times too big, or off by 4096 counts below zero, points at this line and not at the bus.`,
      answer: { type: 'number', value: 6400, tol: 0 },
    },

    `## A harder case: two tasks on one bus

A display and a sensor share the bus. One task updates the display every 50 ms with a 1 kB transfer. Another reads the sensor every 10 ms. The driver's bus lock makes each transaction atomic, so the data is never corrupted.

Corruption isn't the problem here. Work out the timing: at 100 kHz each byte takes 9 clock periods, so a 1 kB transfer occupies the bus for roughly 90 ms. What happens to the sensor task's 10 ms period and its 100 ms timeout?

Propose two changes and say which you'd choose. Consider the bus speed, splitting the display update, and a second I2C controller on other pins.`,

    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF Inter-Integrated Circuit (I2C)',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/i2c.html',
        },
        {
          title: 'NXP UM10204: I2C-bus specification and user manual',
          url: 'https://www.nxp.com/docs/en/user-guide/UM10204.pdf',
          note: 'Pull-up sizing and reserved addresses',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'Why does an I2C bus need pull-up resistors?',
      kind: 'circuit',
      choices: [
        {
          t: 'Devices only pull the lines low; the resistors provide the high level',
          ok: true,
          why: `Open-drain outputs can't drive high. Without pull-ups a released line floats or stays low, and no valid signalling is possible.`,
        },
        {
          t: 'To limit the current when two devices drive opposite levels',
          why: `Open-drain outputs can't drive opposite levels in the first place. Avoiding that is the point of the scheme.`,
        },
        {
          t: 'To terminate the lines against reflections from the far end of the bus',
          why: `Termination matters for fast transmission lines. I2C is far slower than that, so the resistors are there for a different reason.`,
        },
      ],
    },
    {
      q: 'A datasheet lists "address 0xD0 (write), 0xD1 (read)". What goes in `device_address`?',
      kind: 'code',
      choices: [
        {
          t: '`0x68`',
          ok: true,
          why: `0xD0 is the 7-bit address shifted left with R/W = 0. Shifting right by one gives 0x68, and the driver appends the R/W bit itself.`,
        },
        {
          t: '`0xD0`',
          why: `That value doesn't fit in 7 bits, which is the sign that it already includes the read/write bit.`,
        },
        {
          t: '`0xD1`',
          why: `That's the same device with the read bit set. The driver chooses read or write for each transfer, and you supply the address alone.`,
        },
      ],
    },
    {
      q: 'What does `i2c_master_transmit_receive(dev, &reg, 1, rx, 2, 100)` put on the bus between the register byte and the data bytes?',
      kind: 'arch',
      choices: [
        {
          t: 'A repeated start followed by the address with the read bit',
          ok: true,
          why: `The direction has to change from write to read. That means addressing the device again without releasing the bus.`,
        },
        {
          t: 'A stop, then a 100 ms delay',
          why: `The 100 is a timeout for the whole operation. It isn't a delay inserted on the bus.`,
        },
        {
          t: 'Nothing; the device starts sending as soon as it has the register number',
          why: `A device can't begin transmitting in a transfer that was addressed as a write. The direction bit has to be sent again.`,
        },
      ],
    },
    {
      q: 'A bus scan reports a device at every single address. What should you suspect?',
      kind: 'circuit',
      choices: [
        {
          t: 'SDA is stuck low, so every address byte appears to be acknowledged',
          ok: true,
          why: `An ACK is nothing more than SDA low during the ninth clock. A line that's always low looks like a permanent ACK.`,
        },
        {
          t: 'There really are 112 devices on the bus, one per valid address',
          why: `That's possible in theory, but a fault on the bus is a far more likely explanation than a full address space.`,
        },
        {
          t: 'The pull-ups are too weak, so every address looks acknowledged',
          why: `Weak pull-ups make the lines slow to rise. That tends to cause timeouts and corrupted data, not a clean ACK everywhere.`,
        },
      ],
    },
    {
      q: 'Three breakout boards each have 4.7 kΩ pull-ups fitted. What is the effective pull-up on the shared bus?',
      kind: 'circuit',
      choices: [
        {
          t: 'About 1.6 kΩ, because the resistors are in parallel',
          ok: true,
          why: `Three equal resistors in parallel give one third of the value. Stack enough boards and the pull-up becomes stronger than the devices are specified to sink.`,
        },
        {
          t: '14.1 kΩ, because they add up',
          why: `Each resistor goes from the line to the supply, side by side. Resistors connected that way don't add.`,
        },
        {
          t: '4.7 kΩ, because only the pull-up nearest the controller matters',
          why: `All three are connected to the same wire, so all of them conduct at once.`,
        },
      ],
    },
  ],
});

// ───────────────────────────────────────────────────────────── 11. SPI
lessons.push({
  id: 'esp-l-spi',
  title: 'SPI: bus, device, transaction',
  minutes: 45,
  summary: `We'll cover clock modes, the three ESP-IDF structures, chip select, and where DMA comes in.`,
  skills: ['esp-spi'],
  blocks: [
    `## Why the clock mode matters

SPI is a clocked serial bus, and it's simpler than I2C in one way: it has no start bit, no address and no acknowledge. That simplicity has a cost. Nothing on the bus tells you when something is wrong.

Both sides shift data on clock edges. If they disagree about **which** edge, every bit is sampled half a cycle early or late. The link then appears to work, and the data is wrong.

Here's what that looks like. According to its datasheet, the ID register of an SPI sensor returns 0xD1, but the value you read is consistently 0x68, or 0xA2. The wiring is right and the chip responds. The error has a pattern, though: 0xD1 shifted right by one bit is 0x68.`,

    `## How SPI works, briefly

SPI uses four signals: **SCLK** (the clock, from the controller), **MOSI** (controller out), **MISO** (controller in) and one **CS** (chip select, active low) per device.

While CS is low, each clock cycle moves one bit in each direction at once. So SPI is always full duplex, even when you only care about one direction.

The **mode** fixes two things about the clock: its polarity (the level it idles at) and its phase (which edge samples the data).

| Mode | Clock idle (CPOL) | Data sampled on (CPHA) |
|---|---|---|
| 0 | low | rising edge (first edge) |
| 1 | low | falling edge (second edge) |
| 2 | high | falling edge (first edge) |
| 3 | high | rising edge (second edge) |

The device's datasheet states the mode, often only as a timing diagram. Bits are normally sent most-significant first.`,

    {
      t: 'check',
      questions: [
        {
          q: "A sensor's timing diagram shows SCLK resting high between transfers, and data valid on the rising edge. Which mode do you configure?",
          kind: 'concept',
          choices: [
            {
              t: 'Mode 3',
              ok: true,
              why: `Idle high means CPOL = 1. With the clock idling high, the rising edge is the second edge of each cycle, which is CPHA = 1: mode 3.`,
            },
            {
              t: 'Mode 0',
              why: `Mode 0 also samples on rising edges, but its clock idles low. The idle level is the first thing to read off the diagram.`,
            },
            {
              t: 'Mode 2',
              why: `Mode 2 has the right idle level, but it samples on the falling edge, the first edge after idle.`,
            },
          ],
        },
      ],
    },

    {
      t: 'widget',
      name: 'spi-analyzer',
      props: { mode: 0 },
      caption: `One transaction in each mode. Select the wrong mode for the device and see how the data shifts.`,
    },

    `## The three structures the driver uses

ESP-IDF's SPI master driver separates what's shared from what belongs to one device. You fill in three structures:

1. **Bus** (\`spi_bus_config_t\`): which SPI controller, and which pins for SCLK, MOSI, MISO.
2. **Device** (\`spi_device_interface_config_t\`): one device's CS pin, mode and clock speed. Several devices share one bus.
3. **Transaction** (\`spi_transaction_t\`): one exchange. It says how many bits, what to send, and where to put what comes back.

Which controller do you name in the bus structure? The general-purpose controllers are \`SPI2_HOST\` and, where present, \`SPI3_HOST\`. (\`SPI0\`/\`SPI1\` serve the flash chip.)

Each controller has a set of **IO MUX** pins with a direct, fast connection. Any other pins are routed through the GPIO matrix, which limits the maximum clock. The SPI master documentation tabulates the native pins and speed limits per chip. For a sensor at 1 MHz it makes no difference.`,

    {
      t: 'figure',
      caption: `Two devices on one SPI bus, as in the harder case at the end of this lesson: SCLK, MOSI and MISO are shared, and each device has its own chip select, mode and clock speed.`,
      svg: `<svg viewBox="0 0 700 285" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <rect x="20" y="60" width="140" height="150" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="90" y="128" text-anchor="middle" fill="currentColor">ESP32</text>
  <text x="90" y="148" text-anchor="middle" fill="var(--muted)">SPI2_HOST</text>
  <text x="660" y="50" text-anchor="end" fill="var(--muted)">shared: spi_bus_config_t</text>
  <g fill="none" stroke="var(--sig1)" stroke-width="2">
    <line x1="160" y1="80" x2="660" y2="80"/><line x1="160" y1="110" x2="660" y2="110"/><line x1="160" y1="140" x2="660" y2="140"/>
    <line x1="320" y1="80" x2="320" y2="200"/><line x1="345" y1="110" x2="345" y2="200"/><line x1="370" y1="140" x2="370" y2="200"/>
    <line x1="520" y1="80" x2="520" y2="200"/><line x1="545" y1="110" x2="545" y2="200"/><line x1="570" y1="140" x2="570" y2="200"/>
  </g>
  <g fill="var(--sig1)">
    <circle cx="320" cy="80" r="3.5"/><circle cx="345" cy="110" r="3.5"/><circle cx="370" cy="140" r="3.5"/>
    <circle cx="520" cy="80" r="3.5"/><circle cx="545" cy="110" r="3.5"/><circle cx="570" cy="140" r="3.5"/>
  </g>
  <text x="170" y="74" fill="currentColor">SCLK</text>
  <text x="170" y="104" fill="currentColor">MOSI</text>
  <text x="170" y="134" fill="currentColor">MISO</text>
  <path d="M160 168 H440 V200" fill="none" stroke="var(--sig3)" stroke-width="2"/>
  <path d="M160 184 H640 V200" fill="none" stroke="var(--sig4)" stroke-width="2"/>
  <text x="170" y="162" fill="currentColor">CS display</text>
  <text x="452" y="179" fill="currentColor">CS touch</text>
  <rect x="300" y="200" width="160" height="44" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="380" y="227" text-anchor="middle" fill="currentColor">display, 40 MHz</text>
  <rect x="500" y="200" width="160" height="44" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="580" y="227" text-anchor="middle" fill="currentColor">touch, 2 MHz</text>
  <text x="400" y="274" text-anchor="middle" fill="var(--muted)">each device: own CS, mode and clock (spi_device_interface_config_t)</text>
</svg>`,
    },

    {
      t: 'code',
      lang: 'c',
      status: 'idf-built',
      caption: 'Read one register from an SPI sensor (bit 7 of the first byte = read)',
      code: R`#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/spi_master.h"
#include "esp_log.h"

#define PIN_SCLK 18                  /* choose pins for your board */
#define PIN_MOSI 23
#define PIN_MISO 19
#define PIN_CS   5

static const char *TAG = "spi";

static esp_err_t read_reg(spi_device_handle_t dev, uint8_t reg, uint8_t *value)
{
    spi_transaction_t t = {
        .flags   = SPI_TRANS_USE_TXDATA | SPI_TRANS_USE_RXDATA,
        .length  = 16,
        .tx_data = { (uint8_t)(reg | 0x80), 0x00 },
    };
    esp_err_t err = spi_device_polling_transmit(dev, &t);
    if (err == ESP_OK) {
        *value = t.rx_data[1];
    }
    return err;
}

void app_main(void)
{
    const spi_bus_config_t bus_cfg = {
        .sclk_io_num   = PIN_SCLK,
        .mosi_io_num   = PIN_MOSI,
        .miso_io_num   = PIN_MISO,
        .quadwp_io_num = -1,
        .quadhd_io_num = -1,
    };
    ESP_ERROR_CHECK(spi_bus_initialize(SPI2_HOST, &bus_cfg, SPI_DMA_CH_AUTO));

    const spi_device_interface_config_t dev_cfg = {
        .clock_speed_hz = 1000000,
        .mode           = 0,
        .spics_io_num   = PIN_CS,
        .queue_size     = 1,
    };
    spi_device_handle_t dev;
    ESP_ERROR_CHECK(spi_bus_add_device(SPI2_HOST, &dev_cfg, &dev));

    uint8_t id;
    if (read_reg(dev, 0x0F, &id) == ESP_OK) {
        ESP_LOGI(TAG, "ID register = 0x%02x", id);
    }
}`,
      explain: [
        {
          lines: '15-19',
          md: 'This is a 16-bit transaction: 8 bits of command go out, then come 8 clocks during which the device answers. `length` is in **bits**. For transfers of up to four bytes the data can live inside the struct (`tx_data`/`rx_data`) with the two flags, which avoids separate buffers.',
        },
        {
          lines: '18',
          md: "The read/write convention (here, top bit set means read) is the **device's**, taken from its datasheet. SPI itself defines no such thing. Register 0x0F is only an example.",
        },
        {
          lines: '20',
          md: 'This asserts CS, clocks 16 bits, releases CS, and waits by polling. `spi_device_transmit` does the same using an interrupt and blocks the task instead. That is better for long transfers and slower for short ones.',
        },
        {
          lines: '22',
          md: 'This is full duplex at work. Byte 0 of the reply was clocked in while the command went out, so it is meaningless. The answer is byte 1.',
        },
        {
          lines: '29-35',
          md: 'This describes the bus. Unused signals are set to −1. If you left the quad pins at their zero default, the driver would claim GPIO0.',
        },
        {
          lines: '36',
          md: "This initialises controller SPI2, lets the driver pick a DMA channel and connects the three signals to the pads. On the ESP32 these particular pins are not SPI2's IO MUX pins (those are GPIO14, 13 and 12), so the driver routes them through the GPIO matrix. That is fine at 1 MHz and a limit at tens of megahertz.",
        },
        {
          lines: '38-43',
          md: "This describes the device: 1 MHz, mode 0, with CS on `PIN_CS` driven automatically by the driver around each transaction. `spi_bus_add_device` computes the clock divider for 1 MHz and stores it with the mode. The controller's registers are rewritten from that record whenever a transaction addresses a different device. One caution about the pin: GPIO5 is a strapping pin that must be high at reset. A chip select idles high, so it is compatible, but do not hang anything on it that pulls low.",
        },
      ],
    },

    {
      t: 'check',
      questions: [
        {
          q: 'A second SPI device needs its chip select on a spare pin. Its breakout board has a 10 kΩ pull-up on CS so the device stays deselected. On a classic ESP32 with 3.3 V flash, which pin would stop the board from booting?',
          kind: 'circuit',
          choices: [
            {
              t: 'GPIO12',
              ok: true,
              why: `GPIO12 selects the flash voltage at reset. The pull-up holds it high, which selects 1.8 V, and a module with 3.3 V flash can't read its program.`,
            },
            {
              t: 'GPIO5',
              why: `GPIO5 is a strapping pin, but the lesson notes it must be high at reset, and a CS pull-up keeps it high. That level is the one it needs.`,
            },
            {
              t: 'GPIO27',
              why: `GPIO27 isn't sampled at reset, so a pull-up there changes nothing about how the chip boots.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'safe',
      md: `**Leave the flash controllers and their pins alone.** \`SPI0\` and \`SPI1\` serve the flash chip, and on the classic ESP32 that chip sits on GPIO6 to 11. Use \`SPI2_HOST\` or \`SPI3_HOST\` for your devices, set unused bus pins to −1 (a zero default would claim GPIO0, a strapping pin), and check every CS pin against the strapping list: a chip select idles high and often has a pull-up.`,
    },

    `## DMA and where your buffers live

Without DMA, the controller transfers data through a small internal buffer (64 bytes per transaction on these chips). That's enough for a sensor register and not enough for a display.

**DMA** (direct memory access) removes the limit. With it enabled (\`SPI_DMA_CH_AUTO\`), the hardware reads and writes your buffers directly, so transactions can be kilobytes long. That's what displays, SD cards and flash chips need.

DMA imposes a condition in return. The buffers must be in memory the DMA hardware can reach, and it's best that they're word-aligned. A buffer in external PSRAM or a \`const\` array in flash may not qualify. When that happens the driver allocates a temporary copy, or fails.

So allocate large SPI buffers with \`heap_caps_malloc(size, MALLOC_CAP_DMA)\`.`,

    {
      t: 'worked',
      title: 'How long a display update holds the bus',
      problem: `A 240×240 display with 2 bytes per pixel runs at 40 MHz on the same bus as a touch controller. Work out how long one full-screen update occupies the bus, and how long the touch controller may have to wait if the update is sent as one transaction or as 8 equal ones.`,
      steps: [
        {
          ask: 'How many bytes and bits is one frame?',
          md: `\`240 × 240 × 2 = 115 200\` bytes, which is \`115 200 × 8 = 921 600\` bits.`,
        },
        {
          ask: 'How long does that take at 40 MHz?',
          md: `One bit per clock: \`921 600 / 40 000 000 s ≈ 23.0 ms\`. Far more than the 64-byte buffer without DMA can hold, so this needs DMA and a DMA-capable buffer.`,
        },
        {
          ask: 'How long can a touch read wait behind it?',
          md: `As one transaction, up to about 23 ms, because the bus lock is held for the whole transfer. Split into 8 transactions of \`115 200 / 8 = 14 400\` bytes, each takes \`23.04 / 8 ≈ 2.9 ms\`, so a touch read waits at most about 2.9 ms.`,
        },
      ],
      takeaway: `Bus time is bits divided by clock rate. When devices share a bus, the longest single transaction sets the worst-case wait for everyone else, so split long transfers.`,
    },

    {
      t: 'callout',
      kind: 'decision',
      md: `**Let the driver own CS unless the device forbids it.** When you give \`spics_io_num\`, CS frames every transaction exactly, and the driver's bus lock keeps two devices from being selected at once.

Drive CS yourself as a GPIO (set \`spics_io_num = -1\`) only when a device needs CS held low across several transactions or needs unusual timing. The flag \`SPI_TRANS_CS_KEEP_ACTIVE\` covers some of those cases while keeping the driver in charge. To use it, the bus must first be claimed with \`spi_device_acquire_bus\`, or the transaction is rejected.`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      md: `**Setting \`length\` in bytes.** \`.length = 2\` clocks two bits, not two bytes. The device sees a truncated command, and the reply is zeros or nonsense. Write \`8 * n\`.`,
    },

    {
      t: 'callout',
      kind: 'note',
      md: `**Reading old tutorials.** Older code uses the host names \`HSPI_HOST\` and \`VSPI_HOST\` (now \`SPI2_HOST\` and \`SPI3_HOST\`). It also passes a fixed DMA channel number 1 or 2 to \`spi_bus_initialize\` instead of \`SPI_DMA_CH_AUTO\`.`,
    },

    {
      t: 'predict',
      q: 'A sensor specified for SPI mode 3 is configured in the driver as mode 0. Its ID register should read 0xD1. What kind of result do you expect?',
      choices: [
        {
          t: 'A timeout error from the driver, since the device never answers',
          why: `SPI has no acknowledgement, so the controller can't tell that the device disagreed. The transaction completes normally.`,
        },
        {
          t: 'A wrong but repeatable value, often the right bits shifted by one',
          ok: true,
          why: `Sampling on the wrong edge catches each bit half a cycle off, and that usually shows up as a one-bit shift.`,
        },
        {
          t: '0xD1, because the mode only matters above about 10 MHz',
          why: `The mode defines which edge carries valid data at any speed. A lower speed doesn't make the wrong edge right.`,
        },
      ],
      reveal: `\`spi_device_polling_transmit\` returns \`ESP_OK\` whatever comes back, because the controller generates the clock and records whatever is on MISO.

So mode errors appear as plausible-looking wrong data. It's often shifted by a bit, and sometimes correct for some values and wrong for others.

A constant 0x00 or 0xFF points somewhere else: MISO not connected, CS not reaching the device, or the device not powered.`,
    },

    {
      t: 'exercise',
      prompt: `Add a \`write_reg(dev, reg, value)\` function to the worked example for the same sensor, where a write has bit 7 of the first byte **clear** and the second byte is the value. Then say what \`rx_data\` contains afterwards and whether you need it.`,
      hints: [
        `The transaction has the same 16-bit shape as the one in \`read_reg\`.`,
        `Clear the top bit with \`reg & 0x7F\`, so that a caller can't accidentally turn a write into a read.`,
        `If you don't want the received bytes, leave out \`SPI_TRANS_USE_RXDATA\` and leave \`rx_buffer\` NULL. The driver then discards MISO.`,
      ],
      solution: `\`\`\`c
static esp_err_t write_reg(spi_device_handle_t dev, uint8_t reg, uint8_t value)
{
    spi_transaction_t t = {
        .flags   = SPI_TRANS_USE_TXDATA,
        .length  = 16,
        .tx_data = { (uint8_t)(reg & 0x7F), value },
    };
    return spi_device_polling_transmit(dev, &t);
}
\`\`\`

During a write the device drives nothing meaningful on MISO, so we ignore the received bytes by leaving out the RX flag.

Remember that SPI has no acknowledgement. A successful return means sixteen clocks were generated. It doesn't mean the device accepted the value. The only way to verify the write is to read the register back.`,
    },

    {
      t: 'worked',
      title: 'Changing a configuration register safely',
      problem: `You need to set bit 2 of configuration register 0x20 on the sensor from the worked example, using \`read_reg\` and \`write_reg\`, without disturbing its other bits. SPI gives you no acknowledgement, so the write must be checked. Plan the sequence.`,
      steps: [
        {
          ask: 'Why not write the value with only bit 2 set?',
          md: `That would clear every other bit of the register, which may hold settings the device needs. Read the current value first, for example \`0x41\`.`,
        },
        {
          ask: 'What value do you write?',
          md: `Set bit 2 with an OR: \`0x41 | 0x04 = 0x45\`. Every other bit keeps the value you read.`,
        },
        {
          ask: 'How do you know the device took it?',
          md: `Read register 0x20 back and compare. If it isn't \`0x45\`, don't continue as if it were: report the error and leave the device in its previous, known state.

\`\`\`c
uint8_t before, after;
ESP_ERROR_CHECK(read_reg(dev, 0x20, &before));
ESP_ERROR_CHECK(write_reg(dev, 0x20, before | 0x04));
ESP_ERROR_CHECK(read_reg(dev, 0x20, &after));
if (after != (uint8_t)(before | 0x04)) {
    ESP_LOGE(TAG, "write to 0x20 not accepted: 0x%02x", after);
}
\`\`\``,
        },
        {
          md: `Log the original value (\`before\`). If the change misbehaves, writing that value back restores the device to where it started. The \`ESP_ERROR_CHECK\` calls keep the sketch short; in a product, handle those errors as in the frameworks lesson.`,
        },
      ],
      takeaway: `Read, modify only the bits you mean to, write, read back and compare. Keep the original value so the change can be undone.`,
    },

    {
      t: 'exercise',
      prompt: `**Find the bug.** This function should read three consecutive registers in one transaction: one command byte out, then three bytes back. It returns \`ESP_OK\` and \`out\` is always zeros or noise. Which field is wrong, and what value should it have?`,
      code: R`static esp_err_t read3(spi_device_handle_t dev, uint8_t reg, uint8_t out[3])
{
    spi_transaction_t t = {
        .flags   = SPI_TRANS_USE_TXDATA | SPI_TRANS_USE_RXDATA,
        .length  = 4,
        .tx_data = { (uint8_t)(reg | 0x80), 0x00, 0x00, 0x00 },
    };
    esp_err_t err = spi_device_polling_transmit(dev, &t);
    if (err == ESP_OK) {
        out[0] = t.rx_data[1];
        out[1] = t.rx_data[2];
        out[2] = t.rx_data[3];
    }
    return err;
}`,
      hints: [
        `How many clock pulses does the device need to see for one command byte and three reply bytes?`,
        `Check the unit of every number in the structure against the driver documentation.`,
        `\`length\` is in bits, and four bytes need 4 × 8 clocks.`,
      ],
      solution: `**\`.length\` must be 32.**

As written, the controller generates four clock pulses. The device receives half a command byte, CS rises, and it discards the fragment. The controller has no way to know, because SPI has no acknowledge. So the call succeeds, and \`rx_data\` holds whatever MISO did during four clocks.

On a logic analyser this is unmistakable: count the SCLK pulses between CS falling and rising. Counting clocks is the first check for any SPI transfer that "returns OK but reads rubbish".`,
      answer: { type: 'number', value: 32, tol: 0, unit: 'bits' },
    },

    `## A harder case: a display and a touch controller on one bus

A 320×240 display (wants 40 MHz, mode 0) and a touch controller (maximum 2 MHz, mode 0) share SCLK, MOSI and MISO with separate CS pins.

Start by explaining how the device structure lets them coexist at different speeds.

Then consider a full-screen update of 153 600 bytes. Why must it use DMA? What limits the size of a single transaction (\`max_transfer_sz\`)? And what happens to touch latency if the update is sent as one transaction versus 16 smaller ones?

Finally, decide whether the display pins must be the controller's IO MUX pins, and where you'd look up the answer.`,

    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF SPI Master Driver',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/spi_master.html',
          note: 'GPIO matrix vs IO MUX pins, DMA notes, transaction flags',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'What does `spi_transaction_t.length = 24` mean?',
      kind: 'code',
      choices: [
        {
          t: '24 bits (three bytes) are clocked',
          ok: true,
          why: `Transaction lengths are given in bits, which also allows transfers that aren't a whole number of bytes.`,
        },
        {
          t: '24 bytes are clocked',
          why: `Check the unit of this field in the driver documentation. Getting it wrong is the most common cause of truncated transfers.`,
        },
        {
          t: 'The clock runs at 24 MHz for this transaction',
          why: `Clock speed belongs to the device configuration, not to an individual transaction.`,
        },
      ],
    },
    {
      q: 'An SPI read returns 0xFF for every register. Which cause fits best?',
      kind: 'circuit',
      choices: [
        {
          t: 'MISO is not connected or the device is not selected',
          ok: true,
          why: `A constant all-ones pattern means nothing is driving MISO low. Check CS, power and the MISO wire.`,
        },
        {
          t: 'The SPI mode is wrong, so every bit is sampled on the wrong edge',
          why: `A wrong mode gives shifted or scrambled data that still varies with the register. It doesn't give a constant value.`,
        },
        {
          t: 'The clock is too slow for the device to respond',
          why: `SPI devices generally have no minimum clock rate. Slow clocks are the safe direction.`,
        },
      ],
    },
    {
      q: 'Why can two devices with different clock speeds and modes share one SPI bus in ESP-IDF?',
      kind: 'arch',
      choices: [
        {
          t: 'Speed, mode and CS are per device; the driver switches them per transaction',
          ok: true,
          why: `Only the selected device listens, so the bus can change its timing between transactions.`,
        },
        {
          t: "The driver always runs the whole bus at the slowest device's speed",
          why: `Each device handle carries its own clock setting, so the bus isn't held to one speed.`,
        },
        {
          t: 'They cannot; each device with a different mode needs its own controller',
          why: `Sharing a bus with one chip select per device is the normal SPI arrangement, and it's the reason the driver separates bus from device.`,
        },
      ],
    },
    {
      q: 'In the worked example, why is the register value taken from `rx_data[1]` and not `rx_data[0]`?',
      kind: 'arch',
      choices: [
        {
          t: 'It was clocked in while the command byte was still going out',
          ok: true,
          why: `SPI shifts in both directions at the same time. The reply can only begin after the device has received the command byte.`,
        },
        {
          t: 'SPI sends the least significant byte first, so the reply is the second byte',
          why: `Byte order isn't the issue. Think about what the device could possibly know while the first byte is being clocked.`,
        },
        {
          t: 'The driver stores a status code for the transaction in the first byte',
          why: `The driver stores exactly what was on MISO. Software adds nothing to it.`,
        },
      ],
    },
    {
      q: 'A 4 kB buffer for a DMA-enabled SPI transfer is declared as a `static const` array and the transfer misbehaves or is slow. Why might that be?',
      kind: 'arch',
      choices: [
        {
          t: 'The array lives in flash, outside the memory DMA can read directly',
          ok: true,
          why: `DMA needs buffers in DMA-capable internal RAM. Allocating with MALLOC_CAP_DMA guarantees that.`,
        },
        {
          t: 'SPI cannot send more than 64 bytes in one transaction, even with DMA enabled',
          why: `That limit applies only without DMA. With DMA enabled, much larger transactions are normal.`,
        },
        {
          t: 'Data declared `const` cannot be passed as a transmit buffer to the driver',
          why: `The qualifier is a C-level promise and doesn't stop transmission. What matters is which memory region the linker placed the array in.`,
        },
      ],
    },
  ],
});

// ───────────────────────────────────────────────────────────── 12. FreeRTOS fundamentals
lessons.push({
  id: 'esp-l-freertos',
  title: 'FreeRTOS fundamentals on ESP-IDF',
  minutes: 55,
  summary: `We'll cover tasks, stacks and priorities, blocking, queues and mutexes, and what having two cores changes.`,
  skills: ['esp-freertos-tasks', 'esp-freertos-sync'],
  blocks: [
    `## Why firmware is split into tasks

You've been using tasks since the frameworks lesson, where we saw that \`app_main\` is one. A FreeRTOS **task** is a function with its own stack and priority that the scheduler runs alongside other tasks. Every ESP-IDF program already uses them: Wi-Fi, timers and \`app_main\` itself all run as tasks.

Why would you create more? Tasks are the usual way to give several jobs with different timing their own flow of control.

Take a device that must blink a status LED twice a second, read a sensor every 100 ms, and answer commands on a UART whenever they arrive. If you write that as one loop, each job waits for the others. While the sensor read blocks for 20 ms, command bytes pile up. A network request that takes two seconds freezes the LED.

The alternative to tasks is a careful state machine that never blocks. This lesson covers what you need to use tasks correctly on an ESP32. The theory of scheduling, priority inversion and deadlock is the subject of the RTOS section.`,

    `## Tasks and the scheduler

A task is a function that never returns, with its **own stack** and a **priority**. The **scheduler** decides which task runs, and it follows one rule: **the highest-priority task that is ready to run, runs.**

When is a task not ready? While it's **blocked**: sleeping in \`vTaskDelay\`, or waiting for a queue, semaphore or notification.

That rule has a sharp consequence. A task that never blocks prevents every lower-priority task on its core from ever running. So well-behaved tasks spend nearly all their time blocked, waiting for something to do.

Two more details complete the picture. Tasks of equal priority share the CPU in turns, switching on the **tick** interrupt (100 Hz by default, so every 10 ms). And when a higher-priority task becomes ready, for example because an ISR posted to its queue, it **preempts** the running task immediately.`,

    {
      t: 'figure',
      caption: `The three task states this lesson uses, and what moves a task between them. Only one task per core is Running at a time: the highest-priority Ready one.`,
      svg: `<svg viewBox="0 0 700 250" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <defs><marker id="stArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="currentColor"/></marker></defs>
  <rect x="40" y="90" width="140" height="56" rx="28" fill="var(--surface)" stroke="currentColor"/>
  <text x="110" y="123" text-anchor="middle" fill="currentColor">Ready</text>
  <rect x="520" y="90" width="140" height="56" rx="28" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="590" y="123" text-anchor="middle" fill="currentColor">Running</text>
  <rect x="280" y="180" width="140" height="56" rx="28" fill="var(--surface)" stroke="currentColor"/>
  <text x="350" y="213" text-anchor="middle" fill="currentColor">Blocked</text>
  <path d="M180 104 H518" fill="none" stroke="currentColor" stroke-width="1.5" marker-end="url(#stArr)"/>
  <text x="350" y="96" text-anchor="middle" fill="currentColor">highest priority ready: scheduler runs it</text>
  <path d="M520 132 H182" fill="none" stroke="currentColor" stroke-width="1.5" marker-end="url(#stArr)"/>
  <text x="350" y="152" text-anchor="middle" fill="var(--muted)">preempted, or time slice ends</text>
  <path d="M600 146 V208 H422" fill="none" stroke="currentColor" stroke-width="1.5" marker-end="url(#stArr)"/>
  <text x="600" y="232" text-anchor="middle" fill="currentColor">vTaskDelay or wait</text>
  <path d="M280 208 H100 V148" fill="none" stroke="currentColor" stroke-width="1.5" marker-end="url(#stArr)"/>
  <text x="100" y="232" text-anchor="middle" fill="currentColor">event or timeout</text>
  <text x="350" y="40" text-anchor="middle" fill="var(--muted)">A task that never blocks never leaves Ready or Running.</text>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'On a single-core chip, tasks A and B both have priority 5 and never block. Task C has priority 3 and blocks most of the time. What happens?',
          kind: 'arch',
          choices: [
            {
              t: 'A and B take turns; C never runs',
              ok: true,
              why: `Equal-priority tasks share the CPU on each tick, so A and B alternate. There is always a priority-5 task ready, so the lower-priority C never gets the CPU.`,
            },
            {
              t: 'A runs forever; B and C never run',
              why: `The tick switches between tasks of equal priority, so B gets its turns. Starvation only affects tasks of lower priority.`,
            },
            {
              t: 'All three share the CPU in turns',
              why: `Time slicing only happens between tasks of the same priority. A higher-priority ready task always wins over a lower one.`,
            },
          ],
        },
      ],
    },

    {
      t: 'widget',
      name: 'rtos-scheduler',
      props: { scenario: 'preemptive' },
      caption: `Three tasks under a preemptive scheduler. Change the priorities and periods and see which task runs.`,
    },

    `## What is different on ESP-IDF

ESP-IDF uses its own FreeRTOS port. If you've used FreeRTOS elsewhere, these are the differences to know:

- **Stack sizes are in bytes**, not words. \`xTaskCreate(..., 4096, ...)\` allocates 4096 bytes.
- Priorities run from 0 (lowest, the idle task) to \`configMAX_PRIORITIES − 1\` (24 with the default configuration). A larger number is a higher priority. The main task has priority 1.
- On dual-core chips (ESP32, S3) the scheduler is **SMP**, which means both cores schedule from one set of tasks. A task either has **no affinity** (it may run on either core) or is **pinned** to one core with \`xTaskCreatePinnedToCore\`.
- With two cores, two tasks truly run **at the same time**. Disabling interrupts on one core doesn't stop the other, so critical sections take a spinlock: \`portENTER_CRITICAL(&lock)\`.
- Each core has its own idle task. The idle tasks free the memory of deleted tasks and feed the task watchdog, so they must get a chance to run.`,

    `## Worked example: producer, consumer and a shared counter`,

    {
      t: 'code',
      lang: 'c',
      status: 'idf-built',
      caption: `Two tasks that pass samples through a queue and guard a shared total with a mutex`,
      code: R`#include <inttypes.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "freertos/semphr.h"
#include "esp_log.h"

static const char *TAG = "rtos";

typedef struct {
    uint32_t seq;
    int      value;
} sample_t;

static QueueHandle_t     s_queue;
static SemaphoreHandle_t s_stats_lock;
static uint32_t          s_total;            /* shared: protected by s_stats_lock */

static void producer_task(void *arg)
{
    sample_t s = { 0 };
    TickType_t last = xTaskGetTickCount();
    while (1) {
        s.seq++;
        s.value = (int)(s.seq % 50);         /* stand-in for a sensor read */
        if (xQueueSend(s_queue, &s, pdMS_TO_TICKS(10)) != pdTRUE) {
            ESP_LOGW(TAG, "queue full, sample %" PRIu32 " dropped", s.seq);
        }
        vTaskDelayUntil(&last, pdMS_TO_TICKS(100));
    }
}

static void consumer_task(void *arg)
{
    sample_t s;
    while (1) {
        if (xQueueReceive(s_queue, &s, portMAX_DELAY) == pdTRUE) {
            xSemaphoreTake(s_stats_lock, portMAX_DELAY);
            s_total += (uint32_t)s.value;
            xSemaphoreGive(s_stats_lock);
        }
    }
}

void app_main(void)
{
    s_queue = xQueueCreate(8, sizeof(sample_t));
    s_stats_lock = xSemaphoreCreateMutex();
    configASSERT(s_queue != NULL && s_stats_lock != NULL);

    xTaskCreate(consumer_task, "consumer", 3072, NULL, 6, NULL);
    xTaskCreate(producer_task, "producer", 3072, NULL, 5, NULL);

    while (1) {
        vTaskDelay(pdMS_TO_TICKS(2000));
        xSemaphoreTake(s_stats_lock, portMAX_DELAY);
        uint32_t total = s_total;
        xSemaphoreGive(s_stats_lock);
        ESP_LOGI(TAG, "total %" PRIu32 ", free stack %u bytes", total,
                 (unsigned)uxTaskGetStackHighWaterMark(NULL));
    }
}`,
      explain: [
        {
          lines: '10-13',
          md: 'This is the message type. A queue **copies** items, so each task has its own copy and nothing is shared by accident. Do not queue pointers to stack variables.',
        },
        {
          lines: '26',
          md: 'This copies the struct into the queue. If the queue is full, the task waits up to 10 ms for space, then gives up and reports it. That is a deliberate overload policy.',
        },
        {
          lines: '29',
          md: '`vTaskDelayUntil` sleeps until an absolute tick, 100 ms after the previous wake-up. The period therefore does not stretch with the time the work took.',
        },
        {
          lines: '37',
          md: 'The consumer is blocked here, using no CPU, until an item arrives. This is what a healthy task looks like.',
        },
        {
          lines: '38-40',
          md: '`s_total += ...` looks like one step, but it is three: read, add, write. A **mutex** makes them indivisible with respect to other tasks that take the same mutex. Notice that the section held under the lock is as short as possible.',
        },
        {
          lines: '47-49',
          md: 'Create every queue and lock **before** the tasks that use them. `configASSERT` stops immediately if the heap could not supply them.',
        },
        {
          lines: '51-52',
          md: '`xTaskCreate` allocates a task control block and the stack from the heap. It builds an initial register frame on that stack, so the task can be "resumed" into its function, and puts the task on the ready list. No hardware is touched: a task exists only as RAM and scheduler bookkeeping. The arguments are the function, a name (shown in crash dumps), the stack size **in bytes**, an argument, the priority, and an optional handle. The consumer has the higher priority, so it drains the queue as soon as data arrives.',
        },
        {
          lines: '56-58',
          md: 'Copy the shared value out under the lock, then log outside it. Never hold a mutex across something slow such as logging.',
        },
        {
          lines: '60',
          md: 'The high-water mark is the smallest amount of stack that has ever been free for this task, in bytes on ESP-IDF. If it is near zero, the stack is too small.',
        },
      ],
    },

    {
      t: 'check',
      questions: [
        {
          q: 'In the worked example the consumer has priority 6 and the producer 5, with a queue of 8 items. How full is the queue in normal running?',
          kind: 'arch',
          choices: [
            {
              t: 'Nearly always empty',
              ok: true,
              why: `When the producer sends, the higher-priority consumer becomes ready and preempts it at once, taking the item out. The queue only fills if the consumer is held up.`,
            },
            {
              t: 'Usually full, at 8 items',
              why: `The queue would fill only if items arrived faster than the consumer removed them. Here the consumer runs as soon as an item appears.`,
            },
            {
              t: 'About half full, at 4 items',
              why: `There's no averaging effect between the two tasks. Each item is taken almost as soon as it is put in, because of how the priorities are set.`,
            },
          ],
        },
      ],
    },

    `## Choosing stack size and priority

Every \`xTaskCreate\` call makes you pick two numbers. Here's how to choose them.

**Stack.** Each task's stack holds its local variables, the frames of every function it calls, and the saved context when it's switched out. \`printf\`-style formatting alone uses over a kilobyte.

So start at 3072 to 4096 bytes for a task that logs. Then measure with \`uxTaskGetStackHighWaterMark\` under the worst case, and keep a margin. A stack that's too small overflows. ESP-IDF detects most overflows and panics with a message naming the task.

**Priority.** Assign priority by urgency of response, not by importance. A task that must react within a millisecond gets a high priority and must do little. Long computations get a low priority.

Stay below the priorities ESP-IDF uses for its own time-critical tasks (the Wi-Fi and timer tasks run high in the range) unless you have measured a reason.

**Queue, semaphore or mutex?** The worked example used two of these. This table tells you which one fits a given need:

| Need | Use |
|---|---|
| Pass data from one task or ISR to another | Queue |
| Signal "something happened" with no data | Binary semaphore or task notification |
| Protect shared data between tasks | Mutex (it has priority inheritance) |
| Protect data shared with an ISR | Critical section with a spinlock; a mutex cannot be taken in an ISR |`,

    {
      t: 'check',
      questions: [
        {
          q: 'A GPIO ISR must tell one task that a button was pressed. No data needs to travel with it. Which mechanism fits best?',
          kind: 'arch',
          choices: [
            {
              t: 'A task notification',
              ok: true,
              why: `A notification is the lightest way to say "something happened" to one specific task, and it has a \`FromISR\` form that an ISR may call.`,
            },
            {
              t: 'A mutex the ISR gives',
              why: `A mutex protects shared data between tasks and can't be taken in an ISR. It isn't a signalling mechanism from interrupt context.`,
            },
            {
              t: 'A global flag the task checks in a loop',
              why: `The task would have to keep running to check the flag, which starves lower-priority tasks. A blocked task waiting for a signal uses no CPU.`,
            },
          ],
        },
      ],
    },

    {
      t: 'worked',
      title: 'Sizing a task stack from its high-water mark',
      problem: `A logging task was created with 4096 bytes of stack. After running through every code path you can trigger (including its error branch, which logs a long message), \`uxTaskGetStackHighWaterMark\` reports 3100 bytes never used. Decide on a final stack size.`,
      steps: [
        {
          ask: 'How much stack did the task actually use?',
          md: `\`4096 − 3100 = 996\` bytes at the worst point you exercised.`,
        },
        {
          ask: 'Why not set the stack to 1000 bytes?',
          md: `The measurement only covers the paths you triggered. A path you didn't test, or a later change to a called function, can use more, and an overflow panics or corrupts memory. You need a margin.`,
        },
        {
          ask: 'What size do you choose?',
          md: `With roughly 50 % headroom, \`996 × 1.5 ≈ 1494\` bytes; rounding up to 2048 gives \`2048 − 996 = 1052\` bytes spare. The margin is a judgement, not a rule: more for tasks that call into libraries you don't control.`,
        },
        {
          md: `Build with 2048, rerun the same worst-case tests, and log the high-water mark again. Keep that log line in the firmware during development so a future change that eats the margin shows up before it becomes a crash.`,
        },
      ],
      takeaway: `Used stack is the allocated size minus the high-water mark. Measure under the worst case you can produce, add a margin, and measure again after any change.`,
    },

    {
      t: 'worked',
      title: 'Assigning priorities to three jobs',
      problem: `A device runs three tasks of its own: a UART command handler that must answer within a few milliseconds, a sensor task that samples every 100 ms, and a status LED blinker. ESP-IDF's own Wi-Fi and timer tasks also run. Choose priorities.`,
      steps: [
        {
          ask: 'Which job needs the fastest response?',
          md: `The command handler. Priority follows urgency of response, so it gets the highest of the three, for example 10, and must do little work per wake-up so it doesn't hold the CPU.`,
        },
        {
          ask: 'Where does the sensor task go?',
          md: `Below the handler, for example 6. A 100 ms period tolerates a short wait while a command is answered.`,
        },
        {
          ask: 'And the blinker?',
          md: `Lowest of the three, for example 2, above the idle task (0) and the main task (1). A late blink harms nothing, and the blinker can never delay the work it reports on.`,
        },
        {
          md: `Keep all three below the priorities ESP-IDF uses for its time-critical tasks, and make sure each task blocks between jobs. Then run the system and confirm the idle task still runs (the task watchdog stays quiet) before adding anything else.`,
        },
      ],
      takeaway: `Rank tasks by how quickly they must respond, keep the urgent ones short, keep your tasks below the system's critical ones, and check that idle still gets time.`,
    },

    {
      t: 'callout',
      kind: 'safe',
      md: `**Change priorities and stack sizes on a working system one at a time.** A task raised above the Wi-Fi or timer tasks, or one that stops blocking, can starve the system and end in watchdog resets; a stack cut too far ends in a panic. On a development board, change one number, run the worst-case path, check the high-water marks and the log for watchdog warnings, and only then change the next. Keep the last good build so you can go back.`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      md: `**Waiting with a busy loop.** \`while (!flag) { }\`, or a counted delay loop, keeps the task permanently ready. Lower-priority tasks on that core never run, and that includes idle, so the task watchdog fires after a few seconds. Block instead: call \`vTaskDelay\` or, better, wait on the queue or semaphore that the event will signal.`,
    },

    {
      t: 'callout',
      kind: 'decision',
      md: `**Leave tasks unpinned unless there is a reason.** With no affinity, the scheduler uses whichever core is free.

There are two reasons to pin a task. One is that it must not share a core with something: for example, keeping a timing-sensitive task off the core that runs the Wi-Fi stack, which is typically core 0. The other is that it uses a resource tied to one core, such as an interrupt allocated there.

On single-core chips (C3, C6) there's no core 1, and \`xTaskCreatePinnedToCore\` with that core number is an error. So portable code passes \`tskNO_AFFINITY\` or uses \`xTaskCreate\`.`,
    },

    {
      t: 'predict',
      q: 'This task is created with `xTaskCreate(report_task, "report", 1024, NULL, 5, NULL)`. What happens?',
      code: R`static void report_task(void *arg)
{
    char line[512];
    while (1) {
        snprintf(line, sizeof(line), "uptime %lld us", (long long)esp_timer_get_time());
        ESP_LOGI("report", "%s", line);
        vTaskDelay(pdMS_TO_TICKS(1000));
    }
}`,
      choices: [
        {
          t: 'It prints the uptime once a second',
          why: `For that, the stack would need room for the local array plus the formatting and logging call chain. Add up what this task puts on its 1024-byte stack.`,
        },
        {
          t: 'It overflows its stack and the system panics',
          ok: true,
          why: `A 512-byte array leaves about 500 bytes for snprintf, the logging machinery and the saved context, and that isn't enough.`,
        },
        {
          t: 'It fails to compile because 512 bytes is too large for a local',
          why: `The compiler knows nothing about the task's stack size, which is only a run-time argument to xTaskCreate.`,
        },
      ],
      reveal: `Add it up. The stack is 1024 bytes in total, 512 of them go to \`line\`, and formatted output needs more than what's left.

You should see a panic reporting a stack overflow in task \`report\`. If the overflow corrupts memory before it's detected, you may see a less obvious crash instead.

There are two fixes, and you'd normally apply both. Give the task 4096 bytes, and make large buffers \`static\` or heap-allocated so they aren't on the stack at all.`,
    },

    {
      t: 'exercise',
      prompt: `In the worked example, add a third task, \`blink_task\`, that toggles an LED every 250 ms. Then make the LED blink **fast (every 50 ms)** whenever the producer has had to drop a sample in the last second. Decide how the producer tells the blink task, and justify your choice of mechanism and of the blink task's priority.`,
      hints: [
        `What needs to cross between the tasks: a stream of data items, or one small fact?`,
        `It's one fact: "a drop happened at tick T". A single word that one task writes and another reads, in one access each, doesn't need a queue.`,
        `In the producer's failure branch, store \`xTaskGetTickCount()\` in a \`static volatile TickType_t s_last_drop\`. In the blink task, compare \`now - s_last_drop\` with \`pdMS_TO_TICKS(1000)\` to choose the delay. Blinking is the least urgent job, so give it a low priority.`,
      ],
      solution: `\`\`\`c
static volatile TickType_t s_last_drop;
static volatile bool s_dropped_once;

/* in producer_task, where the sample is dropped: */
s_last_drop = xTaskGetTickCount();
s_dropped_once = true;

static void blink_task(void *arg)
{
    bool on = false;
    while (1) {
        on = !on;
        gpio_set_level(LED_GPIO, on);
        bool recent = s_dropped_once &&
                      (xTaskGetTickCount() - s_last_drop) < pdMS_TO_TICKS(1000);
        vTaskDelay(pdMS_TO_TICKS(recent ? 50 : 250));
    }
}

/* in app_main, after configuring the LED pin as an output: */
xTaskCreate(blink_task, "blink", 2048, NULL, 2, NULL);
\`\`\`

Let's justify the mechanism first. On these CPUs, a single aligned 32-bit value written by one task and read by another is safe without a lock: the reader sees the old value or the new one. A queue would be the wrong tool, because the blink task doesn't want every event, only the latest state. A mutex would be needless.

Now the priority. Priority 2 is below both data tasks, so the indicator can never delay the work it indicates.

To test it, shrink the queue to length 1 and add a 300 ms delay in the consumer.`,
    },

    `## A harder case: the same bug on one core and on two

Remove the mutex from the worked example and let two tasks of **equal** priority each execute \`s_total++\` a million times.

On a single-core chip, the final total is wrong only when a tick-driven task switch lands between the read and the write, which is rare. On a dual-core chip with the tasks on different cores, it's wrong almost every run.

Explain three things: why the rate differs so sharply, why "it passed testing on the C3" proves nothing, and why \`volatile\` doesn't fix it. Then try the idea by hand:`,

    {
      t: 'widget',
      name: 'race-condition',
      props: { scenario: 'counter' },
      caption: `Interleave the load, add and store steps of two tasks until an update is lost. Then add a critical section.`,
    },

    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF FreeRTOS (IDF) and SMP differences',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/freertos_idf.html',
        },
        {
          title: 'ESP-IDF FreeRTOS overview and API',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/freertos.html',
        },
        { title: 'FreeRTOS Kernel (source)', url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel' },
      ],
    },
  ],
  quiz: [
    {
      q: 'On ESP-IDF, `xTaskCreate(fn, "t", 2048, NULL, 5, NULL)` allocates how much stack?',
      kind: 'code',
      choices: [
        {
          t: '2048 bytes',
          ok: true,
          why: `The ESP-IDF port specifies stack depth in bytes, unlike most other FreeRTOS ports.`,
        },
        {
          t: '2048 words, that is 8192 bytes',
          why: `That's the convention in upstream FreeRTOS on 32-bit ports. The ESP-IDF port deliberately differs, which catches out ported code.`,
        },
        {
          t: '2048 kilobytes',
          why: `Task stacks are a few kilobytes. The whole chip has only a few hundred kilobytes of RAM.`,
        },
      ],
    },
    {
      q: 'A priority-10 task runs `while (1) { poll_sensor(); }` with no blocking call. What happens to a priority-5 task on the same single-core chip?',
      kind: 'arch',
      choices: [
        {
          t: 'It never runs',
          ok: true,
          why: `The scheduler always runs the highest-priority ready task, and a task that never blocks is always ready.`,
        },
        {
          t: 'It gets a time slice every tick',
          why: `Time slicing happens only between tasks of equal priority. These two tasks have different priorities.`,
        },
        {
          t: 'It runs at half speed',
          why: `Priorities aren't shares of CPU time. They're a strict ordering.`,
        },
      ],
    },
    {
      q: 'Why is a queue of `sample_t` values safer than a queue of pointers to a `sample_t` local variable?',
      kind: 'code',
      choices: [
        {
          t: "The queue copies the value, so the receiver's data cannot change or vanish",
          ok: true,
          why: `A pointer to a local refers to stack memory that the sender will overwrite or leave. A copied value is owned by the queue and then by the receiver.`,
        },
        {
          t: 'Pointers are larger than the struct, so fewer fit in the same queue',
          why: `A pointer is four bytes, which is smaller than this struct. Size isn't the concern here. Think about lifetime and sharing.`,
        },
        {
          t: 'A FreeRTOS queue cannot hold pointers, only plain values up to 32 bits',
          why: `Queues can hold any fixed-size item, pointers included. Queuing pointers is valid when the memory they point to is managed carefully.`,
        },
      ],
    },
    {
      q: 'Shared data is updated by a task and by a GPIO ISR. Why can a mutex not protect it?',
      kind: 'arch',
      choices: [
        {
          t: 'An ISR cannot block, and taking a mutex may mean waiting for its holder',
          ok: true,
          why: `The holder can't run until the ISR returns, so the ISR would wait forever. Data shared with an ISR needs a critical section instead.`,
        },
        {
          t: 'Mutexes only work between tasks on different cores, and an ISR shares a core',
          why: `Mutexes work on any number of cores. Their limitation has to do with what the taker must be able to do while it waits.`,
        },
        {
          t: 'Mutexes are slower than interrupts, so the ISR would miss edges',
          why: `Speed isn't the obstacle. The operation isn't permitted from interrupt context at all.`,
        },
      ],
    },
    {
      q: 'On a dual-core ESP32, what does disabling interrupts on core 0 guarantee about a task running on core 1?',
      kind: 'arch',
      choices: [
        {
          t: 'Nothing; it keeps running and can touch the same data',
          ok: true,
          why: `Each core has its own interrupt enable state. This is why ESP-IDF critical sections also take a spinlock.`,
        },
        {
          t: 'It is paused until core 0 re-enables interrupts',
          why: `One core can't freeze the other by masking its own interrupts.`,
        },
        {
          t: 'It is migrated to core 0',
          why: `Masking interrupts doesn't move tasks. The scheduler on the other core carries on independently.`,
        },
      ],
    },
  ],
});

// ───────────────────────────────────────────────────────────── 13. Watchdogs
lessons.push({
  id: 'esp-l-wdt',
  title: 'Watchdog configuration',
  minutes: 35,
  summary: `We'll look at the interrupt and task watchdogs, what their logs look like, and how to feed one honestly.`,
  skills: ['esp-wdt'],
  blocks: [
    `## What a watchdog is for

What happens when firmware hangs? Without help, it stays hung until someone resets it.

Picture a remote sensor node whose firmware hangs in a loop, waiting for a sensor that never answers. It stops reporting and stays powered with its LED frozen, because nothing in the system is able to notice. It works again only after someone travels to it and presses reset.

A **watchdog** is the part that notices. It's a timer that resets the system unless the software keeps proving it's alive. The proof is called **feeding** (or kicking). When the feeding stops, the timer expires.

That leaves one design question, and it's the one this lesson keeps returning to: what counts as proof?`,

    {
      t: 'widget',
      name: 'timer-lab',
      props: { mode: 'watchdog' },
      caption: `Feed the watchdog on time. Then miss the deadline and see the reset.`,
    },

    `## The three watchdogs in ESP-IDF

| Watchdog | Watches for | Default behaviour |
|---|---|---|
| **Interrupt watchdog (IWDT)** | Interrupts disabled, or an ISR running, for too long (a few hundred milliseconds by default) | Panic and reset |
| **Task watchdog (TWDT)** | Subscribed tasks that have not reset it within the timeout (5 s by default). By default it watches each core's **idle task** | Prints a warning naming the tasks; resets only if configured to panic |
| **RTC watchdog** | The bootloader and early start-up taking too long | Reset |

These are three separate hardware timers. On the ESP32 the task watchdog uses the watchdog of Timer Group 0, the interrupt watchdog uses the one of Timer Group 1, and the RTC watchdog uses a timer in the always-on RTC domain.

How does each one get fed? The interrupt watchdog is fed from the tick interrupt on each core, so it expires when tick interrupts stop being serviced.

The task watchdog works differently. Its hardware timer is restarted only when **every** subscribed task has called \`esp_task_wdt_reset()\` since the last restart. One silent subscriber is enough to let it expire.

Why watch the idle task by default? Idle runs only when nothing else wants the CPU. So if idle hasn't run for five seconds, some task has been hogging a core without blocking. Watching one task catches a misbehaving task anywhere on that core.

A triggered TWDT prints something like this (illustrative):`,

    {
      t: 'ascii',
      text: `E (10314) task_wdt: Task watchdog got triggered. The following tasks/users did not reset the watchdog in time:
E (10314) task_wdt:  - IDLE0 (CPU 0)
E (10314) task_wdt: Tasks currently running:
E (10314) task_wdt: CPU 0: crunch
E (10314) task_wdt: CPU 1: IDLE1
E (10314) task_wdt: Print CPU 0 (current core) backtrace`,
      caption: `Here's how to read it: idle on CPU 0 was starved, and the task running there was "crunch".`,
    },

    `The report has two lists, and they answer different questions. The first list names the **victims**, the tasks that failed to check in. "Tasks currently running" names the **suspects**.

An interrupt watchdog failure looks different. It appears as a panic: \`Guru Meditation Error: Core 0 panic'ed (Interrupt wdt timeout on CPU0)\`.

After a watchdog reset, the ROM's first line and \`esp_reset_reason()\` report why the chip restarted (for example \`ESP_RST_TASK_WDT\`, \`ESP_RST_INT_WDT\`, \`ESP_RST_PANIC\`, \`ESP_RST_BROWNOUT\`, \`ESP_RST_POWERON\`). Log it at every boot.`,

    {
      t: 'figure',
      caption: `How the task watchdog decides: its hardware timer is restarted only when every subscribed task has checked in since the last restart. One silent subscriber lets it run out.`,
      svg: `<svg viewBox="0 0 700 250" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <defs><marker id="wdArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="currentColor"/></marker></defs>
  <text x="100" y="30" text-anchor="middle" fill="var(--muted)">subscribers</text>
  <rect x="30" y="45" width="140" height="40" rx="6" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="100" y="70" text-anchor="middle" fill="currentColor">IDLE0: reset</text>
  <rect x="30" y="100" width="140" height="40" rx="6" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="100" y="125" text-anchor="middle" fill="currentColor">IDLE1: reset</text>
  <rect x="30" y="155" width="140" height="40" rx="6" fill="var(--bad-soft)" stroke="currentColor"/>
  <text x="100" y="180" text-anchor="middle" fill="currentColor">control: silent</text>
  <line x1="170" y1="65" x2="258" y2="110" stroke="currentColor" stroke-width="1.5" marker-end="url(#wdArr)"/>
  <line x1="170" y1="120" x2="258" y2="120" stroke="currentColor" stroke-width="1.5" marker-end="url(#wdArr)"/>
  <line x1="170" y1="175" x2="258" y2="130" stroke="currentColor" stroke-width="1.5" marker-end="url(#wdArr)"/>
  <rect x="260" y="90" width="170" height="60" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="345" y="116" text-anchor="middle" fill="currentColor">all checked in</text>
  <text x="345" y="136" text-anchor="middle" fill="currentColor">since last restart?</text>
  <line x1="430" y1="105" x2="498" y2="70" stroke="currentColor" stroke-width="1.5" marker-end="url(#wdArr)"/>
  <text x="455" y="76" text-anchor="middle" fill="var(--muted)">yes</text>
  <rect x="500" y="45" width="180" height="40" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="590" y="70" text-anchor="middle" fill="currentColor">restart the timer</text>
  <line x1="430" y1="135" x2="498" y2="170" stroke="currentColor" stroke-width="1.5" marker-end="url(#wdArr)"/>
  <text x="455" y="172" text-anchor="middle" fill="var(--muted)">no</text>
  <rect x="500" y="150" width="180" height="56" rx="6" fill="var(--warn-soft)" stroke="currentColor"/>
  <text x="590" y="173" text-anchor="middle" fill="currentColor">after the timeout:</text>
  <text x="590" y="193" text-anchor="middle" fill="currentColor">report, or panic</text>
  <text x="350" y="238" text-anchor="middle" fill="var(--muted)">Default timeout 5 s; panic only if configured.</text>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'A field unit logs `ESP_RST_BROWNOUT` as its reset reason several times a day, and never a watchdog reason. Where do you look first?',
          kind: 'concept',
          choices: [
            {
              t: 'At the power supply',
              ok: true,
              why: `A brownout reset means the supply voltage dropped too low. That points at the power source, wiring or load surges, not at the firmware.`,
            },
            {
              t: 'At a task that never blocks',
              why: `A task hogging a core shows up as a task watchdog reason. The reason recorded here names a different cause.`,
            },
            {
              t: 'At a long critical section in an ISR',
              why: `That would trip the interrupt watchdog and be recorded as such. This reason isn't about software timing at all.`,
            },
          ],
        },
      ],
    },

    `## Subscribing your own task

The idle tasks tell you that something hogged a core. To check that one particular task is doing its job, subscribe that task to the watchdog yourself.`,

    {
      t: 'code',
      lang: 'c',
      status: 'idf-built',
      caption: `A task that must complete a cycle every few seconds, or the watchdog reports it`,
      code: R`#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "esp_task_wdt.h"
#include "esp_system.h"
#include "esp_log.h"

static const char *TAG = "wdt";

static bool read_sensor_ok(void)
{
    vTaskDelay(pdMS_TO_TICKS(20));   /* stand-in for a real sensor transaction */
    return true;
}

static void control_task(void *arg)
{
    ESP_ERROR_CHECK(esp_task_wdt_add(NULL));
    while (1) {
        if (read_sensor_ok()) {
            /* compute and drive outputs here */
            esp_task_wdt_reset();
        } else {
            ESP_LOGW(TAG, "sensor read failed; not feeding");
        }
        vTaskDelay(pdMS_TO_TICKS(500));
    }
}

void app_main(void)
{
    ESP_LOGI(TAG, "reset reason: %d", (int)esp_reset_reason());
    xTaskCreate(control_task, "control", 4096, NULL, 5, NULL);
}`,
      explain: [
        {
          lines: '17',
          md: 'This subscribes the calling task to the task watchdog: the driver adds it to its list of tasks that must check in. From now on this task must call `esp_task_wdt_reset()` within the timeout.',
        },
        {
          lines: '21',
          md: 'This marks the task as having checked in. If all the other subscribers (here, the idle tasks) have checked in too, the driver restarts the hardware watchdog timer.',
        },
        {
          lines: '19-21',
          md: 'Look at where the feed sits: **after** the work that proves the system is functioning, which is a successful sensor read and a completed control cycle.',
        },
        {
          lines: '22-24',
          md: 'If the sensor fails repeatedly, the task is still running, yet it stops feeding. After the timeout the watchdog reports it (and resets, if configured to panic). That is the intended behaviour, because the device is alive but not doing its job.',
        },
        {
          lines: '31',
          md: 'This records why the chip last reset. Compare the value with the `esp_reset_reason_t` enumeration. A field device should store or transmit this.',
        },
      ],
    },

    {
      t: 'check',
      questions: [
        {
          q: 'With the default task watchdog settings, the sensor in this example fails permanently. What does the device do?',
          kind: 'code',
          choices: [
            {
              t: 'Repeated reports naming `control`; no reset',
              ok: true,
              why: `The task stops feeding, so the watchdog expires and reports it. By default the TWDT only warns; it resets only when configured to panic.`,
            },
            {
              t: 'It resets about five seconds after the first failed read',
              why: `That needs the panic option, which is off by default. Out of the box the watchdog reports and lets the program continue.`,
            },
            {
              t: 'Nothing, since the task still runs and keeps blocking',
              why: `Running and blocking keep the idle tasks happy, but this task subscribed itself. As a subscriber it must also check in.`,
            },
          ],
        },
      ],
    },

    `Where do the timeout and the reaction come from? You set them in menuconfig (the \`ESP_TASK_WDT\` options, including "Invoke panic handler on Task Watchdog timeout"). You can also set them at run time with \`esp_task_wdt_reconfigure()\`, which takes an \`esp_task_wdt_config_t\` holding \`timeout_ms\`, \`idle_core_mask\` and \`trigger_panic\`.`,

    {
      t: 'callout',
      kind: 'note',
      md: `**Reading old tutorials.** In ESP-IDF v4, \`esp_task_wdt_init(timeout_seconds, panic)\` took two plain arguments. From v5 it takes a pointer to \`esp_task_wdt_config_t\` with the timeout in milliseconds. And because the watchdog is normally already initialised at start-up, you change it at run time with \`esp_task_wdt_reconfigure\`.`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      md: `**Feeding the watchdog to make the warning go away.** If you sprinkle \`esp_task_wdt_reset()\` inside a long loop, or feed from a timer callback, the watchdog stays quiet whether or not the system works. A timer that feeds on its own will keep a deadlocked application "alive" for ever.

Disabling the watchdog in menuconfig is the same mistake: it removes the symptom and keeps the bug.

Feed from the task being watched, at a point that's reached only when its real work succeeded.`,
    },

    {
      t: 'callout',
      kind: 'decision',
      md: `**For a product, make the task watchdog reset the chip.** The default TWDT action is a warning only. That's right during development, when you can read the report, and wrong in the field, where nobody is reading.

Enable the panic option so that a hung device restarts. Then make sure the restart path is safe: outputs go to a defined state at boot, and the reset reason is recorded.`,
    },

    {
      t: 'worked',
      title: 'Proving that the watchdog really resets the device',
      problem: `You have enabled "Invoke panic handler on Task Watchdog timeout" with the default 5 s timeout, and \`control_task\` from the example is subscribed. Before the firmware ships, you want to see the reset happen and confirm that the device comes back in a safe state. Plan the test.`,
      steps: [
        {
          ask: 'Where do you run it?',
          md: `On a development board, with the outputs connected to LEDs or nothing rather than to the real actuators. A test that resets the chip repeatedly shouldn't be able to move anything.`,
        },
        {
          ask: 'How do you make the task stop feeding on demand?',
          md: `Add a test-only switch in a test build, for example: if a spare input pin reads low, \`read_sensor_ok()\` returns false. The task keeps running, but the feed is no longer reached, which is the fault you want to simulate.`,
        },
        {
          ask: 'What should you observe, and when?',
          md: `About 5 s after you trigger the fault, a watchdog report and a panic, then a reboot. At the next boot, \`esp_reset_reason()\` should print \`ESP_RST_TASK_WDT\`.`,
        },
        {
          md: `Watch the outputs through the reset: they should go to their defined boot state, not hold their last value. Then release the fault and confirm the device returns to normal operation. Remove the test switch (or compile it out) before the production build.`,
        },
      ],
      takeaway: `A watchdog you haven't seen fire is unverified. Inject the fault deliberately on harmless hardware, check the reset reason and the outputs, then remove the test hook.`,
    },

    {
      t: 'worked',
      title: 'What a reset loop does to the rest of the system',
      problem: `A fault that persists after reboot (a disconnected sensor, say) makes the panic-enabled task watchdog fire about 5 s after every boot, and booting takes about 1 s. The firmware also writes the reset reason to flash at every boot. How often does each happen, and what should change?`,
      steps: [
        {
          ask: 'How many resets per hour?',
          md: `One cycle is about \`5 + 1 = 6 s\`, so \`3600 / 6 = 600\` resets per hour.`,
        },
        {
          ask: 'How many flash writes per day does that make?',
          md: `\`600 × 24 = 14 400\` writes a day, from logging the reset reason alone. Flash wears out with repeated writes, so a device left in this state is using up its flash for nothing.`,
        },
        {
          ask: 'What do you change?',
          md: `Keep reporting the reset reason over the log or the network, but write it to flash only when it differs from the value already stored. Better still, handle the foreseeable fault in code (as in the download exercise): detect the missing sensor, report it, and run in a degraded mode instead of letting the watchdog reset the chip every few seconds.`,
        },
      ],
      takeaway: `A watchdog reset turns a hang into a reboot; a persistent fault turns it into a reboot loop. Work out what each boot does (flash writes, outputs, network traffic) and multiply by the loop rate.`,
    },

    {
      t: 'callout',
      kind: 'safe',
      md: `**Turn on the resetting watchdog in stages.** Switching the task watchdog from "warn" to "panic" changes what a fielded device does when something goes wrong, so try it on a development unit first, with the fault-injection test above. Check that the outputs are safe through a reset and that nothing at boot (a flash write, a relay pulse, a burst of network traffic) becomes harmful when it repeats every few seconds. Then roll it out to a few units before all of them.`,
    },

    {
      t: 'predict',
      q: 'This is the only task you created, at priority 5 on a single-core chip with default watchdog settings. What do you see on the monitor?',
      code: R`static void crunch_task(void *arg)
{
    uint32_t x = 1;
    while (1) {
        x = x * 1664525u + 1013904223u;   /* compute forever */
    }
}`,
      choices: [
        {
          t: 'Nothing; the task runs silently and the monitor stays quiet',
          why: `Something is watching for exactly this: a core whose idle task hasn't run for several seconds.`,
        },
        {
          t: 'An immediate Guru Meditation panic naming `crunch_task`',
          why: `The code does nothing illegal, so no CPU exception occurs. The symptom takes several seconds to appear, and it's a report, not a crash.`,
        },
        {
          t: 'A task watchdog report about every five seconds, naming IDLE',
          ok: true,
          why: `The task never blocks, so the idle task never runs. The TWDT reports the starved idle task and the task that was running.`,
        },
      ],
      reveal: `The idle task is starved. By default the TWDT prints its report every timeout period and the program continues. With the panic option enabled, the chip would reset instead.

Feeding the watchdog inside the loop would silence the report, but it isn't the repair. The repair is to let other tasks run. Do the computation in chunks with a \`vTaskDelay(1)\` between them, or lower the task's priority to 0 so that it shares time with idle.`,
    },

    {
      t: 'exercise',
      prompt: `A task downloads a firmware image in a loop that can legitimately take 40 seconds, calling a blocking \`receive_chunk()\` that returns within 2 seconds or fails. The task is subscribed to a TWDT with a 5 s timeout. Where should \`esp_task_wdt_reset()\` go, and what must be true for it to be called? What happens, and should happen, if the server stops sending?`,
      hints: [
        `The watchdog timeout limits the longest gap between proofs of progress. It doesn't limit the length of the whole job.`,
        `One chunk takes at most 2 s. That's a natural unit of progress.`,
        `Feed only after a chunk was actually received. Count consecutive failures yourself, and abandon the download cleanly before the watchdog has to act.`,
      ],
      solution: `Feed once per **successfully received chunk**:

\`\`\`c
int failures = 0;
while (!done) {
    if (receive_chunk(buf, &len) == ESP_OK) {
        failures = 0;
        write_chunk(buf, len);
        esp_task_wdt_reset();          /* progress was made */
    } else if (++failures >= 2) {
        ESP_LOGE(TAG, "download stalled, aborting");
        break;                         /* clean up, report, retry later */
    }
}
\`\`\`

Let's check the timing. Each iteration takes at most 2 s, so a healthy download feeds well inside 5 s for all 40 s.

If the server stalls, the application notices after two failed chunks (4 s) and aborts in an orderly way. That's what should happen: the code handles the failure it can foresee.

The watchdog stays as the backstop for the case the code didn't foresee, such as \`receive_chunk\` itself hanging. A watchdog should be the last line of defence, not the error-handling strategy.`,
    },

    `## A harder case: who watches the watcher?

Three tasks cooperate: sensor, control and communications. Design a scheme in which a watchdog reset occurs if **any one** of them stops making progress, even though the other two are healthy.

Compare two designs. In the first, all three tasks subscribe to the TWDT directly. In the second, each task reports to a supervisor task with a heartbeat counter, and only the supervisor feeds.

Consider what each design does when the communications task is legitimately blocked for 30 s waiting for a network. Then decide how you'd test that the reset really occurs. Inject the fault deliberately: a watchdog that has never been seen to fire is unverified.`,

    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF Watchdogs',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/wdts.html',
        },
        {
          title: 'ESP-IDF Miscellaneous System APIs: reset reason',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/misc_system_api.html',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'Why does the task watchdog watch the idle tasks by default?',
      kind: 'arch',
      choices: [
        {
          t: 'A starved idle task shows that some task is running without ever blocking',
          ok: true,
          why: `It turns "is any task hogging a core?" into a check that needs no cooperation from the application's tasks.`,
        },
        {
          t: 'The idle task is the most likely to crash, since it runs at the lowest priority',
          why: `The idle task is tiny and robust. It's watched because of what it tells you about the other tasks.`,
        },
        {
          t: 'Idle tasks perform the Wi-Fi processing, which must never be starved',
          why: `Wi-Fi has its own high-priority task. Idle does housekeeping, such as freeing the memory of deleted tasks.`,
        },
      ],
    },
    {
      q: 'A TWDT report lists `IDLE0 (CPU 0)` as not reset, and "Tasks currently running: CPU 0: net_task". Where do you look first?',
      kind: 'code',
      choices: [
        {
          t: 'In `net_task`, for a loop that does not block',
          ok: true,
          why: `The task that was running at the moment of the timeout is the prime suspect for having starved idle on that core.`,
        },
        {
          t: "In the idle task's source code",
          why: `Idle is the victim named in the first list. It couldn't run because something else held the core.`,
        },
        {
          t: 'In the watchdog timeout setting, to increase it',
          why: `A longer timeout delays the report. A task would still be monopolising the CPU.`,
        },
      ],
    },
    {
      q: 'A periodic `esp_timer` callback calls `esp_task_wdt_reset()` on behalf of the main control task. What is wrong?',
      kind: 'arch',
      choices: [
        {
          t: 'The feed no longer depends on the control task, so a hang there goes undetected',
          ok: true,
          why: `A watchdog only means as much as the condition under which it's fed. A feed that happens unconditionally proves nothing.`,
        },
        {
          t: 'Timer callbacks are dispatched too slowly and irregularly to feed a 5 s watchdog in time',
          why: `A periodic timer can easily meet a multi-second deadline, so timing isn't the flaw.`,
        },
        {
          t: 'Nothing; feeding from a timer is the pattern the documentation recommends',
          why: `It defeats the purpose. The application could be deadlocked while the timer keeps reporting that all is well.`,
        },
      ],
    },
    {
      q: 'What typically triggers the **interrupt** watchdog?',
      kind: 'concept',
      choices: [
        {
          t: 'A long critical section or an ISR that is slow to return',
          ok: true,
          why: `It detects interrupts being blocked or monopolised for hundreds of milliseconds, which the task watchdog can't see.`,
        },
        {
          t: 'A task that loops for seconds without ever calling `vTaskDelay`',
          why: `A task that never blocks still lets interrupts run, so the tick keeps firing. That case belongs to the task watchdog.`,
        },
        {
          t: 'A GPIO interrupt that is enabled but whose edge never occurs',
          why: `The system can't detect an interrupt that never happens. This watchdog is about interrupts being prevented from running.`,
        },
      ],
    },
    {
      q: 'After an unexplained restart in the field, which piece of information is most valuable and cheapest to collect?',
      kind: 'concept',
      choices: [
        {
          t: 'The value of `esp_reset_reason()` logged or stored at boot',
          ok: true,
          why: `It distinguishes power loss, brownout, panic and watchdog resets, and those point to completely different causes.`,
        },
        {
          t: 'The size of the application binary that was running then',
          why: `The image size doesn't change between restarts, and it says nothing about why one happened.`,
        },
        {
          t: 'The Wi-Fi signal strength just before the restart',
          why: `It may be relevant to connectivity, but it can't tell a power problem from a software hang.`,
        },
      ],
    },
  ],
});

// ───────────────────────────────────────────────────────────── 14. Flash storage and NVS
lessons.push({
  id: 'esp-l-nvs',
  title: 'Flash storage and NVS',
  minutes: 40,
  summary: `You'll see how flash behaves and what a partition is, then store settings as keys and values.`,
  skills: ['esp-nvs', 'esp-flash-layout'],
  blocks: [
    `## Why flash storage needs a library

A variable in RAM is gone when the power goes. Settings that must survive a power cut go in flash, and ESP-IDF's library for small stored values is **NVS** (non-volatile storage).

Storing data in flash isn't like assigning to a variable, though. Flash has physical rules, including wear, and the storage library exists to work within them.

Here's why the rules matter. A thermostat must remember its setpoint through a power cut. Suppose the design writes the setpoint to flash every time the temperature is sampled, once a second. It works on the bench, but it makes 86 400 writes a day. A naive scheme that erases the same sector for each write would reach a typical endurance figure in days.`,

    `## How NOR flash behaves

The flash chip in your module is NOR flash, and it follows four rules:

- An **erased** flash bit reads 1. Programming can only change bits from 1 to 0.
- Getting a 0 back to 1 requires an **erase**. An erase works only on a whole **sector** (4 kB on the usual SPI flash parts) and takes tens of milliseconds.
- Each sector survives a limited number of erase cycles. The figure is in the flash chip's datasheet, and 100 000 is a common order of magnitude.
- While flash is being programmed or erased, the cache is disabled and code in flash can't run (the rule from the interrupt lesson).

Put the first two rules together and you can't overwrite a value in place. A storage system has to append new versions, track which one is current, and erase sectors only when they contain nothing but stale data. Spreading the erases evenly over many sectors is called **wear levelling**.

Where does the storage live? The **partition table** from the build lesson divides flash into regions, each with a type and a purpose. The default table gives NVS a 24 kB (\`0x6000\`) partition at \`0x9000\`.`,

    {
      t: 'check',
      questions: [
        {
          q: 'A flash byte currently reads `0x0F`. Without erasing, you program `0xF0` into it. What does it read afterwards?',
          kind: 'concept',
          choices: [
            {
              t: '`0x00`',
              ok: true,
              why: `Programming can only turn 1s into 0s. Bits that are 0 in either value end up 0, so the result is \`0x0F & 0xF0 = 0x00\`.`,
            },
            {
              t: '`0xF0`',
              why: `That would need the low four bits to go from 1 to 0 (allowed) and the high four from 0 to 1, which only an erase can do.`,
            },
            {
              t: '`0xFF`',
              why: `All ones is the erased state. Programming never sets bits back to 1; it can only clear them.`,
            },
          ],
        },
      ],
    },

    `## NVS: non-volatile storage

NVS is ESP-IDF's key-value store for small items: settings, counters, calibration, credentials.

Underneath, it's a log. Each write appends an entry to the current page, and the newest entry for a key wins. Full pages of stale entries are erased and reused. So you get wear levelling across the partition without doing anything.

Four things to know before you use it:

- A **namespace** groups keys so that components don't collide (Wi-Fi uses its own). Namespace and key names are limited to 15 characters.
- Values are **typed**: integers of 8 to 64 bits, strings, and blobs (arbitrary bytes). Reading with the wrong type fails.
- Changes are guaranteed to be on flash only after **\`nvs_commit\`**.
- NVS is for small values. For files or large data, use a file-system partition (SPIFFS, LittleFS or FAT with wear levelling).`,

    {
      t: 'figure',
      caption: `Why NVS never overwrites in place: each write of a key appends a new entry, the newest one is current, and pages are erased only once everything in them is stale. Entry sizes and counts are illustrative.`,
      svg: `<svg viewBox="0 0 700 230" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <defs><marker id="nvArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="currentColor"/></marker></defs>
  <text x="230" y="35" text-anchor="middle" fill="var(--muted)">one NVS page, entries in write order</text>
  <rect x="30" y="50" width="400" height="30" fill="var(--surface)" stroke="currentColor"/>
  <text x="45" y="70" fill="var(--muted)">boots = 1   (stale)</text>
  <rect x="30" y="80" width="400" height="30" fill="var(--surface)" stroke="currentColor"/>
  <text x="45" y="100" fill="var(--muted)">boots = 2   (stale)</text>
  <rect x="30" y="110" width="400" height="30" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="45" y="130" fill="currentColor">boots = 3   (current)</text>
  <rect x="30" y="140" width="400" height="30" fill="none" stroke="currentColor" stroke-dasharray="4 4"/>
  <text x="45" y="160" fill="var(--muted)">erased: all bits 1</text>
  <rect x="30" y="170" width="400" height="30" fill="none" stroke="currentColor" stroke-dasharray="4 4"/>
  <text x="45" y="190" fill="var(--muted)">erased: all bits 1</text>
  <line x1="470" y1="155" x2="434" y2="155" stroke="currentColor" stroke-width="1.5" marker-end="url(#nvArr)"/>
  <text x="478" y="160" fill="currentColor">next write appends here</text>
  <text x="570" y="70" text-anchor="middle" fill="currentColor">A page holding only</text>
  <text x="570" y="90" text-anchor="middle" fill="currentColor">stale entries is</text>
  <text x="570" y="110" text-anchor="middle" fill="currentColor">erased and reused.</text>
</svg>`,
    },

    {
      t: 'code',
      lang: 'c',
      status: 'idf-built',
      caption: `A boot counter kept in NVS: read it, add one, write it back`,
      code: R`#include <inttypes.h>
#include "nvs_flash.h"
#include "nvs.h"
#include "esp_log.h"

static const char *TAG = "nvs";

void app_main(void)
{
    esp_err_t err = nvs_flash_init();
    if (err == ESP_ERR_NVS_NO_FREE_PAGES || err == ESP_ERR_NVS_NEW_VERSION_FOUND) {
        ESP_ERROR_CHECK(nvs_flash_erase());
        err = nvs_flash_init();
    }
    ESP_ERROR_CHECK(err);

    nvs_handle_t h;
    ESP_ERROR_CHECK(nvs_open("app", NVS_READWRITE, &h));

    uint32_t boots = 0;
    err = nvs_get_u32(h, "boots", &boots);
    if (err != ESP_OK && err != ESP_ERR_NVS_NOT_FOUND) {
        ESP_LOGE(TAG, "read failed: %s", esp_err_to_name(err));
    }

    boots++;
    ESP_ERROR_CHECK(nvs_set_u32(h, "boots", boots));
    ESP_ERROR_CHECK(nvs_commit(h));
    nvs_close(h);

    ESP_LOGI(TAG, "boot number %" PRIu32, boots);
}`,
      explain: [
        {
          lines: '10',
          md: 'This mounts the default NVS partition: it scans the pages and builds an index in RAM. You must call it once before any other NVS use, and before starting Wi-Fi.',
        },
        {
          lines: '11-14',
          md: 'These are two recoverable failures: the partition is full of an old layout, or it was written by a newer NVS format. Erasing and retrying is the standard recovery. It **deletes all stored data**, so a product should consider whether that is acceptable.',
        },
        {
          lines: '18',
          md: 'This opens the namespace `app` and, because the mode is read-write, creates it if needed. A read-only open of a namespace that does not exist yet fails with a not-found error.',
        },
        {
          lines: '20-24',
          md: 'On the very first boot the key is absent. So `ESP_ERR_NVS_NOT_FOUND` is expected, and `boots` keeps its initial 0. Any other error is a real one.',
        },
        {
          lines: '27',
          md: 'This appends a new entry for the key. The old entry is marked stale, and nothing is erased at this point.',
        },
        {
          lines: '28',
          md: 'This ensures the change is written to flash. Without it, a power cut may lose the update.',
        },
        { lines: '29', md: 'This releases the handle and the RAM it used.' },
      ],
    },

    {
      t: 'check',
      questions: [
        {
          q: 'A fielded unit that stores its Wi-Fi credentials in NVS gets `ESP_ERR_NVS_NO_FREE_PAGES` from `nvs_flash_init` after an update, and runs the recovery path in this example. What does the user notice?',
          kind: 'security',
          choices: [
            {
              t: 'Its stored settings, Wi-Fi included, are gone',
              ok: true,
              why: `The recovery erases the whole NVS partition before initialising it again. Every stored value is deleted, so the device comes up as if new.`,
            },
            {
              t: 'Nothing, because only stale entries are erased',
              why: `Reclaiming stale pages is what NVS does in normal operation. This recovery path erases the partition as a whole.`,
            },
            {
              t: 'The device stops booting until it is reflashed',
              why: `After the erase, the second \`nvs_flash_init\` succeeds on an empty partition. The device runs; it has lost its data.`,
            },
          ],
        },
      ],
    },

    `## How often you can afford to write

Let's see how far the log structure stretches the erase budget. Each \`nvs_set\` of a small value consumes one 32-byte entry, and a 4 kB page holds 126 entries before it must be erased. So NVS divides your write rate by a large factor before it turns into erase cycles, and it spreads the erases over all its pages.

That doesn't make writes free. The right design is still to **write when the value changes, not periodically**. For values that change constantly (an energy counter), save on a schedule of minutes, or on a power-fail warning, and not on every sample.

Two commands help during development when you want to examine or reset stored data. \`idf.py erase-flash\` wipes everything, including NVS. \`esptool read-flash\` can dump the partition.`,

    {
      t: 'check',
      questions: [
        {
          q: 'An energy meter updates its running total every second and must not lose much of it at a power cut. Which save policy fits flash best?',
          kind: 'arch',
          choices: [
            {
              t: 'Save every few minutes, or on a power-fail warning',
              ok: true,
              why: `That bounds what a power cut can lose while keeping the write rate low, so the erase budget lasts for the life of the product.`,
            },
            {
              t: 'Save on every update, since NVS levels wear',
              why: `Wear levelling stretches the erase budget but doesn't make writes free. One write a second all day still uses it up far faster than needed.`,
            },
            {
              t: 'Keep it in RAM only, and never save it',
              why: `RAM is lost at every power cut, so the total would start from zero each time. Some saving is needed; the question is how often.`,
            },
          ],
        },
      ],
    },

    {
      t: 'worked',
      title: 'The thermostat from the start of this lesson, three ways',
      problem: `The thermostat writes its setpoint to flash. Take an endurance of 100 000 erases per sector (illustrative), and for NVS the same figures as the exercise below: 126 entries per page and 5 usable pages. Compare (a) erasing one sector for every write, once a second; (b) NVS, once a second; (c) NVS, only when the setpoint changes, about 20 times a day.`,
      steps: [
        {
          ask: 'How long does design (a) last?',
          md: `One erase per write, 86 400 writes a day: \`100 000 / 86 400 ≈ 1.16\` days.`,
        },
        {
          ask: 'How many writes does the NVS partition allow in total?',
          md: `\`126 × 5 × 100 000 = 63 000 000\` writes.`,
        },
        {
          ask: 'How long does design (b) last?',
          md: `\`63 000 000 / 86 400 ≈ 729\` days, about 2 years. A big improvement, and still shorter than most products are expected to work.`,
        },
        {
          ask: 'And design (c)?',
          md: `\`63 000 000 / 20 ≈ 3 150 000\` days, thousands of years. The write budget stops being a concern at all.`,
        },
      ],
      takeaway: `Wear levelling multiplies the budget; writing only on change divides the demand. The second usually matters more, so decide when a value really needs saving before you rely on the library.`,
    },

    {
      t: 'worked',
      title: "Backing up a board's settings before you erase it",
      problem: `A development board shows odd behaviour after an update, and the advice is to erase the flash and retest. The board holds Wi-Fi credentials and a calibration value in NVS that you'd rather not re-enter. It uses the default partition table (NVS at \`0x9000\`, size \`0x6000\`) on \`/dev/ttyUSB0\`.`,
      steps: [
        {
          ask: 'How do you save the NVS partition first?',
          md: `Read exactly that region to a file:

\`\`\`sh
esptool -p /dev/ttyUSB0 read-flash 0x9000 0x6000 nvs-backup.bin
\`\`\`

Check the file is \`0x6000\` = 24 576 bytes long before going on.`,
        },
        {
          md: `Now erase and retest with \`idf.py -p /dev/ttyUSB0 erase-flash flash monitor\`. If the odd behaviour is gone, old stored values were the cause, and you've learned that the new firmware needs a migration (or a schema version check).`,
        },
        {
          ask: 'How do you put the settings back if you decide to?',
          md: `Write the file to the same offset:

\`\`\`sh
esptool -p /dev/ttyUSB0 write-flash 0x9000 nvs-backup.bin
\`\`\`

Only do this with the same partition layout, and remember that it also restores any old value that caused the problem.`,
        },
        {
          md: `Treat \`nvs-backup.bin\` as sensitive: without NVS encryption it contains the credentials in plain bytes. Keep it off shared drives and delete it when you no longer need it.`,
        },
      ],
      takeaway: `Before an irreversible step, save what you can't recreate, and check the copy. A read of one partition is cheap; re-provisioning a device is not.`,
    },

    {
      t: 'callout',
      kind: 'safe',
      md: `**Decide what an erase may cost before you ship the recovery path.** The \`nvs_flash_erase\` recovery in the example deletes every stored value. On a development board that is convenient; on a product it can delete provisioning, credentials or calibration that the user can't restore. For data that must survive, consider a separate partition that the recovery doesn't touch, and test the recovery on a spare unit with realistic stored data. During development, back up the partition with \`read-flash\` before \`erase-flash\`.`,
    },

    {
      t: 'callout',
      kind: 'security',
      md: `**NVS is not secret by default.** Anyone with physical access can read the flash chip with esptool and see every value in plain bytes, including Wi-Fi credentials and API keys.

ESP-IDF provides **NVS encryption**, normally used together with flash encryption. The security section covers how it works and how to verify it. For now, don't assume a value is private because it's "inside the chip".`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      md: `**Flashing new firmware and expecting old settings to be gone.** \`idf.py flash\` writes the bootloader, partition table and app. It doesn't touch the NVS partition. Stored values from a previous firmware version persist, including ones your new code interprets differently.

When behaviour after an update makes no sense, erase the flash once and retest. In a product, store a schema version key and migrate deliberately.`,
    },

    {
      t: 'predict',
      q: 'The boot counter program is changed so that the key is `"number_of_boots_total"`. What happens?',
      choices: [
        {
          t: 'It works as before, since keys are arbitrary strings',
          why: `Count the characters in the new key and compare that with the limit NVS places on key names.`,
        },
        {
          t: '`nvs_set_u32` returns an error because the key is too long',
          ok: true,
          why: `Keys are limited to 15 characters. This one has 21, so the call is rejected.`,
        },
        {
          t: 'The key is silently truncated to 15 characters and stored',
          why: `Silent truncation would let two long keys collide, so the library doesn't do it.`,
        },
      ],
      reveal: `NVS keys and namespace names may be at most 15 characters, so the call fails with a key-too-long error.

Now follow what the example does with that error. It wraps the call in \`ESP_ERROR_CHECK\`, so the device aborts and reboots, fails again, and so on. That's a boot loop caused by a string length.

So this one change shows you two things: the limit, and the hazard of aborting on storage errors.`,
    },

    {
      t: 'exercise',
      prompt: `An NVS partition is written by a design that updates one small value every 10 seconds, all day. One page holds 126 such entries. Suppose the default 24 kB partition gives 5 usable pages (the sixth is kept in reserve) and, illustratively, that each page tolerates 100 000 erases. Roughly how many **years** until the erase budget is exhausted? Give a whole number.`,
      hints: [
        `How many writes can you make per page erase, and how many page erases does the whole partition allow?`,
        `Total writes ≈ 126 entries × 5 pages × 100 000 erases = 63 000 000.`,
        `Writes per year at one every 10 s: 6 per minute × 60 × 24 × 365 = 3 153 600. Divide the total by this.`,
      ],
      solution: `Divide the total number of writes the partition allows by the writes per year: 63 000 000 / 3 153 600 ≈ **20 years**.

Compare that with the naive approach. The same write rate with an erase-per-write scheme on one sector would last 100 000 × 10 s ≈ 11.6 days. The log structure and wear levelling are worth a factor of several hundred here.

Treat the result as a rough figure. The endurance number is illustrative, and the rest is simplified: strings and blobs take several entries each, and endurance depends on the flash part. Check both before you promise a lifetime. A larger NVS partition extends the life proportionally.`,
      answer: { type: 'number', value: 20, tol: 1, unit: 'years' },
    },

    {
      t: 'exercise',
      prompt: `**Find the bugs.** This is a "tidied" version of the boot counter. On a freshly erased chip it aborts at the first marked line. After that line is repaired by hand it aborts at the second. Explain each abort, then name the error the second call returns.`,
      code: R`nvs_handle_t h;
ESP_ERROR_CHECK(nvs_open("app", NVS_READONLY, &h));     /* 1 */

uint32_t boots = 0;
nvs_get_u32(h, "boots", &boots);
boots++;
ESP_ERROR_CHECK(nvs_set_u32(h, "boots", boots));        /* 2 */
nvs_close(h);`,
      hints: [
        `What does a freshly erased NVS partition contain? And what did the worked example say a read-only open does when the namespace isn't there?`,
        `Look at the second argument of \`nvs_open\`, and then at what the code does with the handle.`,
        `A handle opened read-only can't be written. Once both are fixed there's still a third defect, which doesn't abort: compare the end of this fragment with the worked example.`,
      ],
      solution: `1. \`NVS_READONLY\` can't create a namespace. On an erased chip \`app\` doesn't exist, so \`nvs_open\` returns \`ESP_ERR_NVS_NOT_FOUND\` and \`ESP_ERROR_CHECK\` aborts. That's a boot loop on every new device, and on none of the developer's boards, which already had the namespace.
2. With the namespace present, \`nvs_set_u32\` on a read-only handle returns **\`ESP_ERR_NVS_READ_ONLY\`**.

The fix for both is to open with \`NVS_READWRITE\`.

Two more defects remain, and neither aborts anything. There's no \`nvs_commit\`, so the new count isn't guaranteed to be on flash before power is lost. And the result of \`nvs_get_u32\` is ignored, so a real read error is treated like "first boot". The worked example handles all four.`,
      answer: {
        type: 'text',
        accept: ['.*read.?only.*'],
        nudge: 'How was the handle opened, and what is the code then trying to do with it?',
      },
    },

    `## A harder case: power fails in the middle of an update

A device stores a two-part setting, \`mode\` and \`limit\`, and the two must always be consistent with each other. The code writes \`mode\`, then \`limit\`, then commits. Power fails between the two writes.

What might the device read at next boot, and does one commit at the end protect you? (The documentation promises that a single entry is either written or not. It doesn't make a group of keys atomic.)

Redesign the storage so that the pair is always consistent. Consider storing both in one blob, so that the pair is a single entry. Consider also adding a checksum and a version field, so that a damaged or old-format blob is detected and replaced by safe defaults.`,

    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF Non-Volatile Storage Library',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/storage/nvs_flash.html',
        },
        {
          title: 'ESP-IDF NVS Encryption',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/storage/nvs_encryption.html',
        },
        {
          title: 'Partition Tables',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/partition-tables.html',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'Why can a flash-based store not simply overwrite an old value with a new one?',
      kind: 'arch',
      choices: [
        {
          t: 'Programming only clears bits to 0; getting 1s back means erasing a whole sector',
          ok: true,
          why: `That asymmetry is why stores append new entries and reclaim space sector by sector.`,
        },
        {
          t: 'Flash becomes read-only once the firmware has been installed and verified',
          why: `Flash can be written at run time. The restriction is on how its bits can change.`,
        },
        {
          t: 'The CPU cannot address flash for writing, only for reading through the cache',
          why: `Writes go through the SPI flash driver, so addressing isn't the obstacle.`,
        },
      ],
    },
    {
      q: 'After `nvs_set_i32(h, "limit", 42)` the device loses power before `nvs_commit`. What can you rely on at next boot?',
      kind: 'code',
      choices: [
        {
          t: 'Nothing about the new value: only a commit guarantees it reached flash',
          ok: true,
          why: `The API contract is that changes are durable after nvs_commit. Your code mustn't depend on what happens without it.`,
        },
        {
          t: 'The new value is certainly stored, as every set is written at once',
          why: `That assumes every set is flushed synchronously, and the API doesn't promise that.`,
        },
        {
          t: 'The whole namespace is erased, because the page was left half-written',
          why: `An interrupted write doesn't wipe existing data. The previous value of the key remains valid.`,
        },
      ],
    },
    {
      q: 'New firmware is flashed with `idf.py flash` and the device still connects to the old Wi-Fi network without being configured. Why?',
      kind: 'concept',
      choices: [
        {
          t: 'Flashing rewrites the app but leaves the NVS partition, which holds the credentials',
          ok: true,
          why: `Data partitions persist across firmware updates unless you erase them explicitly.`,
        },
        {
          t: 'The credentials are compiled into the bootloader, which `idf.py flash` does not rewrite',
          why: `The bootloader has no Wi-Fi functionality, and the flash operation rewrote it anyway.`,
        },
        {
          t: 'Wi-Fi credentials are stored in the router, which recognises the device by its MAC',
          why: `A station has to present the passphrase itself, so the passphrase must have come from somewhere on the device.`,
        },
      ],
    },
    {
      q: '`nvs_get_u16(h, "level", &v)` fails although `nvs_set_u8(h, "level", 3)` succeeded earlier. Why?',
      kind: 'code',
      choices: [
        {
          t: 'NVS values are typed; a key written as u8 must be read as u8',
          ok: true,
          why: `The stored entry records its type, and a read with a different type doesn't match it.`,
        },
        {
          t: 'A value as small as 3 is treated as "unset" and not stored',
          why: `Small values are perfectly valid. Compare the two function names closely.`,
        },
        {
          t: 'The key was deleted when the earlier write was committed',
          why: `Committing makes entries durable. It never removes them.`,
        },
      ],
    },
    {
      q: 'An attacker has the device in hand and a USB cable. With default settings, what protects an API key stored in NVS?',
      kind: 'security',
      choices: [
        {
          t: 'Nothing: the flash can be read out and the key found in plain bytes',
          ok: true,
          why: `Without flash and NVS encryption, anyone can read the contents of external flash with standard tools.`,
        },
        {
          t: 'The NVS namespace name acts as a password for reading its keys',
          why: `A namespace is only a label for grouping keys. It's stored in the clear next to the data.`,
        },
        {
          t: 'The partition table hides the NVS partition from external tools',
          why: `The partition table is itself readable, and it tells the attacker exactly where NVS is.`,
        },
      ],
    },
  ],
});

// ───────────────────────────────────────────────────────────── 15. Wi-Fi and Bluetooth
lessons.push({
  id: 'esp-l-wireless',
  title: 'Wi-Fi and Bluetooth',
  minutes: 55,
  summary: `We'll treat station mode as a set of events, then cover reconnection, power, the BLE GATT concepts and the security basics.`,
  skills: ['esp-wifi-sta', 'esp-ble-gatt'],
  blocks: [
    `## Why a wireless connection is handled as events

A wire stays connected until someone unplugs it. A wireless link is different: it's a state that changes without asking your firmware.

The ESP-IDF Wi-Fi API is built around that fact. An application **reacts to events** for as long as it runs, and it can't treat a connection made at start-up as a permanent fact.

Here's what happens when it does. A sensor calls \`esp_wifi_connect()\` once, at start-up, and then publishes a reading every minute. On a desk it runs for days. Once installed, it works until the access point restarts for a firmware update. After that it never reports again, though it's still powered and its LED still blinks.`,

    `## The components involved

Four ESP-IDF components work together to give you a network connection:

| Component | Role |
|---|---|
| \`esp_wifi\` | The Wi-Fi driver: radio, scanning, association, WPA2/WPA3 |
| \`esp_netif\` | The network interface layer joining the driver to the TCP/IP stack (lwIP); runs the DHCP client |
| \`esp_event\` | The default **event loop**: a task that calls your handlers when something happens |
| \`nvs_flash\` | Wi-Fi stores calibration and, by default, credentials in NVS, so NVS must be initialised first |

In **station** (STA) mode the ESP32 joins an existing access point. (It can also be an access point itself, or both.) A successful connection produces three events, in this order:

1. \`WIFI_EVENT_STA_START\`: the driver is running. Now you call \`esp_wifi_connect()\`.
2. \`WIFI_EVENT_STA_CONNECTED\`: the ESP32 is associated and authenticated with the access point. There is **no IP address yet**.
3. \`IP_EVENT_STA_GOT_IP\`: DHCP has finished. Only now can sockets work.

A fourth event can arrive at any later time: \`WIFI_EVENT_STA_DISCONNECTED\`, with a reason code. Your handler decides what happens next. If it does nothing, the device stays offline for ever, and that's the failure in the example at the start of this lesson.`,

    {
      t: 'figure',
      caption: `The station-mode events in order, and the path back after a disconnect. A connection is a state the handler keeps restoring, not a step done once at start-up.`,
      svg: `<svg viewBox="0 0 700 230" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <defs><marker id="wfArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="currentColor"/></marker></defs>
  <rect x="10" y="40" width="150" height="56" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="85" y="63" text-anchor="middle" fill="currentColor">esp_wifi_start()</text>
  <text x="85" y="83" text-anchor="middle" fill="var(--muted)">radio on</text>
  <rect x="185" y="40" width="150" height="56" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="260" y="63" text-anchor="middle" fill="currentColor">STA_START</text>
  <text x="260" y="83" text-anchor="middle" fill="var(--muted)">call connect()</text>
  <rect x="360" y="40" width="150" height="56" rx="6" fill="var(--warn-soft)" stroke="currentColor"/>
  <text x="435" y="63" text-anchor="middle" fill="currentColor">STA_CONNECTED</text>
  <text x="435" y="83" text-anchor="middle" fill="currentColor">no IP yet</text>
  <rect x="535" y="40" width="150" height="56" rx="6" fill="var(--ok-soft)" stroke="currentColor"/>
  <text x="610" y="63" text-anchor="middle" fill="currentColor">GOT_IP</text>
  <text x="610" y="83" text-anchor="middle" fill="currentColor">sockets can work</text>
  <line x1="160" y1="68" x2="183" y2="68" stroke="currentColor" stroke-width="1.5" marker-end="url(#wfArr)"/>
  <line x1="335" y1="68" x2="358" y2="68" stroke="currentColor" stroke-width="1.5" marker-end="url(#wfArr)"/>
  <line x1="510" y1="68" x2="533" y2="68" stroke="currentColor" stroke-width="1.5" marker-end="url(#wfArr)"/>
  <line x1="435" y1="96" x2="435" y2="158" stroke="currentColor" stroke-width="1.5" stroke-dasharray="5 4" marker-end="url(#wfArr)"/>
  <line x1="610" y1="96" x2="610" y2="158" stroke="currentColor" stroke-width="1.5" stroke-dasharray="5 4" marker-end="url(#wfArr)"/>
  <text x="522" y="135" text-anchor="middle" fill="var(--muted)">link lost</text>
  <rect x="360" y="160" width="325" height="56" rx="6" fill="var(--bad-soft)" stroke="currentColor"/>
  <text x="522" y="183" text-anchor="middle" fill="currentColor">STA_DISCONNECTED (reason)</text>
  <text x="522" y="203" text-anchor="middle" fill="currentColor">back off, then connect() again</text>
  <path d="M360 188 H260 V98" fill="none" stroke="currentColor" stroke-width="1.5" marker-end="url(#wfArr)"/>
  <text x="250" y="150" text-anchor="end" fill="var(--muted)">retry</text>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'To shorten boot time, someone deletes the `nvs_flash_init` block from the example below and keeps everything else. Which part of start-up is now on shaky ground?',
          kind: 'arch',
          choices: [
            {
              t: 'Wi-Fi initialisation',
              ok: true,
              why: `Wi-Fi keeps its calibration data and, by default, credentials in NVS, so NVS must be initialised before the Wi-Fi driver starts.`,
            },
            {
              t: 'Only the DHCP request',
              why: `DHCP is run by the network interface layer and doesn't read NVS. The dependency on NVS sits earlier, in the driver itself.`,
            },
            {
              t: 'Nothing, unless the app uses NVS itself',
              why: `Your own code may not use NVS, but one of the components in the table does, and it needs NVS ready first.`,
            },
          ],
        },
      ],
    },

    {
      t: 'code',
      lang: 'c',
      status: 'idf-built',
      caption: `Station mode with a handler that reconnects after every disconnect`,
      code: R`#include <string.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "esp_wifi.h"
#include "esp_event.h"
#include "esp_netif.h"
#include "esp_log.h"
#include "nvs_flash.h"

#define WIFI_SSID "your-ssid"        /* for a bench test only: see the security note */
#define WIFI_PASS "your-password"

static const char *TAG = "wifi";

static void on_event(void *arg, esp_event_base_t base, int32_t id, void *data)
{
    if (base == WIFI_EVENT && id == WIFI_EVENT_STA_START) {
        esp_wifi_connect();
    } else if (base == WIFI_EVENT && id == WIFI_EVENT_STA_DISCONNECTED) {
        wifi_event_sta_disconnected_t *d = (wifi_event_sta_disconnected_t *)data;
        ESP_LOGW(TAG, "disconnected, reason %d; retrying", (int)d->reason);
        esp_wifi_connect();
    } else if (base == IP_EVENT && id == IP_EVENT_STA_GOT_IP) {
        ip_event_got_ip_t *e = (ip_event_got_ip_t *)data;
        ESP_LOGI(TAG, "got ip " IPSTR, IP2STR(&e->ip_info.ip));
    }
}

void app_main(void)
{
    esp_err_t err = nvs_flash_init();
    if (err == ESP_ERR_NVS_NO_FREE_PAGES || err == ESP_ERR_NVS_NEW_VERSION_FOUND) {
        ESP_ERROR_CHECK(nvs_flash_erase());
        err = nvs_flash_init();
    }
    ESP_ERROR_CHECK(err);

    ESP_ERROR_CHECK(esp_netif_init());
    ESP_ERROR_CHECK(esp_event_loop_create_default());
    esp_netif_create_default_wifi_sta();

    wifi_init_config_t init = WIFI_INIT_CONFIG_DEFAULT();
    ESP_ERROR_CHECK(esp_wifi_init(&init));

    ESP_ERROR_CHECK(esp_event_handler_instance_register(
        WIFI_EVENT, ESP_EVENT_ANY_ID, &on_event, NULL, NULL));
    ESP_ERROR_CHECK(esp_event_handler_instance_register(
        IP_EVENT, IP_EVENT_STA_GOT_IP, &on_event, NULL, NULL));

    wifi_config_t cfg = {
        .sta = {
            .ssid     = WIFI_SSID,
            .password = WIFI_PASS,
        },
    };
    ESP_ERROR_CHECK(esp_wifi_set_mode(WIFI_MODE_STA));
    ESP_ERROR_CHECK(esp_wifi_set_config(WIFI_IF_STA, &cfg));
    ESP_ERROR_CHECK(esp_wifi_start());
}`,
      explain: [
        {
          lines: '15-27',
          md: 'This is one handler for all three events. It runs in the event loop task, so it may log and call Wi-Fi functions. It must not block for long, because every other event waits behind it.',
        },
        {
          lines: '19-22',
          md: 'This is the line that fixes the failure in the opening example. The reason code says why the link dropped (wrong password, access point gone, beacon timeout ...). A product should back off between retries, because hammering reconnect in a tight loop wastes power and floods the log.',
        },
        {
          lines: '23-25',
          md: 'The interface now has an address. This is the earliest moment at which network code can run.',
        },
        { lines: '31-36', md: 'NVS comes first, because the Wi-Fi driver needs it.' },
        {
          lines: '38-40',
          md: 'These lines start the TCP/IP stack, create the default event loop, and create a network interface bound to the station.',
        },
        {
          lines: '42-43',
          md: 'This allocates the driver with default buffer sizes taken from sdkconfig and creates the Wi-Fi driver task. This is where tens of kilobytes of RAM go. The radio is still off.',
        },
        { lines: '45-48', md: 'These lines subscribe the handler to all Wi-Fi events and to the got-IP event.' },
        {
          lines: '50-58',
          md: 'These lines set station mode and the credentials, then start the driver. `esp_wifi_start` powers up the radio and its PHY (calibrating it, with data kept in NVS) and returns at once. Everything after it happens through events, beginning with `WIFI_EVENT_STA_START`.',
        },
      ],
    },

    {
      t: 'callout',
      kind: 'note',
      md: `**Reading old tutorials.** Before ESP-IDF v4.1 the network layer was \`tcpip_adapter\` (\`tcpip_adapter_init()\`), the handler was registered with \`esp_event_loop_init(callback, ...)\`, and events were named \`SYSTEM_EVENT_STA_GOT_IP\`. All of that is gone, replaced by \`esp_netif\` and \`esp_event\`. Code in the old style won't build.`,
    },

    `## Using the connection

Once you have an IP address, ESP-IDF offers BSD sockets and higher-level clients.

An HTTPS GET with \`esp_http_client\` takes a few lines. You fill an \`esp_http_client_config_t\` with the \`url\`, call \`esp_http_client_init\` and \`esp_http_client_perform\`, read \`esp_http_client_get_status_code\`, then call \`esp_http_client_cleanup\`.

For telemetry there's MQTT (\`esp-mqtt\`). It keeps one connection open to a broker and publishes small messages to topics, which suits devices better than repeated HTTP requests.

Whichever you use, remember that network calls block, sometimes for many seconds. Run them in their own task with a generous stack (TLS needs several kilobytes), never in the event handler, and start them only after \`IP_EVENT_STA_GOT_IP\`.`,

    `## What the radio costs in power and hardware

The radio draws short bursts of high current when it transmits (hundreds of milliamps; see the datasheet's RF power consumption table). That has two consequences for your design:

- **Supply.** A weak USB port, a thin cable or an undersized regulator lets the 3.3 V rail dip during a burst. The brownout detector from the watchdog lesson then resets the chip, typically at the moment Wi-Fi starts. Bulk capacitance close to the module and an adequate regulator are part of the design.
- **Energy.** Station mode uses modem power save by default (\`WIFI_PS_MIN_MODEM\`), which means the radio sleeps between access-point beacons. That saves power at the cost of latency, and \`esp_wifi_set_ps()\` changes it. Battery devices usually go further and deep-sleep between reports, reconnecting each time.

There's also a consequence you met in the pin lesson: on the ESP32, ADC2 is unavailable while Wi-Fi runs.`,

    {
      t: 'check',
      questions: [
        {
          q: 'A mains-powered device in station mode reacts noticeably late to commands sent to it over the network. Which setting trades that latency against power, and in which direction?',
          kind: 'arch',
          choices: [
            {
              t: 'Reduce power save with `esp_wifi_set_ps()`',
              ok: true,
              why: `With the default \`WIFI_PS_MIN_MODEM\` the radio sleeps between beacons, so incoming traffic waits. Reducing power save keeps the radio listening, at the cost of more current, which a mains-powered device can afford.`,
            },
            {
              t: 'Turn power save up, to keep the radio cooler',
              why: `More power save means the radio sleeps more, so traffic waits longer. That moves latency the wrong way.`,
            },
            {
              t: 'Raise the FreeRTOS tick rate for faster task switching',
              why: `The tick affects task timing on the chip. The delay here comes from the radio sleeping between beacons.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'safe',
      md: `**Bring up the radio on a supply that can take the bursts.** If a board resets with a brownout the moment Wi-Fi starts, don't work around it in firmware; fix the supply. Use a short, good USB cable on a port or supply that can deliver the current, keep bulk capacitance close to the module, and log \`esp_reset_reason()\` at boot so you can tell brownouts from software resets. A brownout loop on a product shows up as a device that resets every time it tries to connect.`,
    },

    `## Bluetooth Low Energy as a set of concepts

You might expect BLE to be "wireless serial". It's better understood as a small database protocol, and three ideas describe it:

- **Roles.** A **peripheral** advertises its presence, and a **central** (usually a phone) scans and connects. After connecting, the device that holds the data is the **GATT server** and the one that reads it is the **client**. A sensor is normally peripheral and server.
- **Data model (GATT).** The server exposes **services**, each a group of **characteristics**. A characteristic is one value with a UUID and **properties**: read, write, notify. A heart-rate sensor, for example, has a Heart Rate service containing a measurement characteristic that the phone subscribes to. With **notify**, the peripheral pushes each new value.
- **Advertising.** Before connection the peripheral broadcasts small packets with its name and services. Advertising data is public.

ESP-IDF offers two BLE host stacks: **NimBLE** (smaller, BLE only) and Bluedroid (larger, and it also does Bluetooth Classic on the original ESP32). For BLE-only products NimBLE is the usual choice, and you select it in menuconfig.

When you design a BLE device, you design its GATT table first: which characteristics, which properties, and which of them require an encrypted link.

One hardware limit to keep in mind: only the original ESP32 supports Bluetooth Classic. The S3, C3 and C6 are BLE only.

**Coexistence.** Wi-Fi and Bluetooth share one 2.4 GHz radio and antenna, and a coexistence arbiter time-slices it between them. Both work together, each with reduced throughput and more latency than it would have alone.`,

    {
      t: 'check',
      questions: [
        {
          q: 'A smart lock exposes an "unlock" characteristic with the write property and no requirement for pairing or encryption. Who can write it?',
          kind: 'security',
          choices: [
            {
              t: 'Any BLE device in radio range',
              ok: true,
              why: `Without a pairing and encryption requirement, the characteristic accepts writes from whatever connects. Sensitive characteristics must demand an encrypted link.`,
            },
            {
              t: 'Only the phone that set the lock up',
              why: `Nothing in this design records or checks which phone set it up. Access control has to be declared on the characteristic itself.`,
            },
            {
              t: 'Nobody, because advertising hides it',
              why: `Advertising data is public, and a connected client can discover the whole GATT table. Not advertising a characteristic doesn't hide it.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'security',
      md: `**Three basics.**

1. **Credentials do not belong in source code.** The \`#define\` above ends up in the binary, in version control and in every device. Products obtain credentials at set-up through **provisioning** over BLE or a temporary access point. Espressif's component for this is \`network_provisioning\` from the ESP Component Registry (it was called \`wifi_provisioning\` and shipped inside ESP-IDF until v6.0 removed it from the tree). The credentials are then stored in NVS, which, as you saw, is itself readable unless encrypted.
2. **TLS without certificate verification is not security.** An HTTPS or MQTT-over-TLS connection that doesn't verify the server's certificate is encrypted to whoever answers, and that includes an attacker in the middle. Supply a CA certificate, or attach ESP-IDF's certificate bundle (\`.crt_bundle_attach = esp_crt_bundle_attach\`), and never ship an option that skips verification.
3. **BLE characteristics are readable by any nearby device** unless they require pairing and encryption. Mark sensitive characteristics accordingly, and test with a generic BLE scanner app on a phone you own.

Experiment only on networks and devices that are yours.`,
    },

    {
      t: 'worked',
      title: 'Taking bench credentials out of a project',
      problem: `A project began with the example's \`WIFI_SSID\` and \`WIFI_PASS\` defines holding the real office network's password, and those commits are already in the team's repository. You are turning it into something that can be given to others. What do you do, and in which order?`,
      steps: [
        {
          ask: 'Is deleting the two defines enough?',
          md: `No. The password is in the repository history and in every binary built from it, so anyone with either has it. Treat it as exposed.`,
        },
        {
          ask: 'What is the first action, before any code change?',
          md: `Change the network password (or ask whoever runs the network to). That makes the leaked copies useless, whatever happens to the history.`,
        },
        {
          ask: 'Where do the credentials come from instead?',
          md: `From provisioning at set-up (the \`network_provisioning\` component over BLE or a temporary access point), stored in NVS by the Wi-Fi driver. The firmware then contains no network secret at all.`,
        },
        {
          md: `Remember that NVS is readable with esptool unless it is encrypted. Plan NVS encryption together with flash encryption from the security section before devices go to people you don't control, and test the provisioning flow on your own network first.`,
        },
      ],
      takeaway: `A secret that reached source control is compromised: rotate it first, then remove it, then supply it at provisioning and protect where it is stored.`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      md: `**Starting network work right after \`esp_wifi_start()\`.** The call returns immediately, but association and DHCP take seconds. A request made at that point fails with a DNS or connection error.

Wait for the got-IP event. Have the handler set an event-group bit or give a semaphore, and have the network task block on it.`,
    },

    {
      t: 'predict',
      q: 'The password in the example is wrong. With the handler as written, what does the serial log show?',
      choices: [
        {
          t: 'One "disconnected" line, then silence while the driver gives up',
          why: `Look at what the handler does on every disconnect event, including the ones after the first.`,
        },
        {
          t: 'A repeating stream of "disconnected ... retrying" lines',
          ok: true,
          why: `Each failed authentication produces a disconnected event, and the handler immediately tries again, for ever.`,
        },
        {
          t: 'A panic, because authentication failure is fatal',
          why: `A failed connection is an ordinary event delivered to the handler. It isn't an exception.`,
        },
      ],
      reveal: `An authentication failure arrives as \`WIFI_EVENT_STA_DISCONNECTED\`, with a reason code indicating that the handshake or authentication failed. The handler retries, with no limit and no delay. So the device never gets an address, the log scrolls, and the radio stays busy.

A better policy has three parts. Count the retries. Back off between them (1 s, 2 s, 4 s ... capped). And treat an authentication-type reason differently from "access point not found", for instance by re-entering provisioning after several failures.`,
    },

    {
      t: 'worked',
      title: 'A reconnect schedule with back-off',
      problem: `You replace the example's immediate retry with a back-off: after each failed attempt, wait 1 s, then 2 s, 4 s, and so on, doubling up to a cap of 60 s. The first attempt is at t = 0 and the access point stays unreachable. How many attempts are made in the first 5 minutes, and when does the schedule settle?`,
      steps: [
        {
          ask: 'What are the waits before the cap applies?',
          md: `1, 2, 4, 8, 16, 32 s. The next doubling would be 64 s, so from then on each wait is the 60 s cap.`,
        },
        {
          ask: 'At what times are the attempts made?',
          md: `Adding the waits up: 0, 1, 3, 7, 15, 31, 63, 123, 183, 243 s, and the next would be 303 s.`,
        },
        {
          ask: 'How many attempts fall within 300 s?',
          md: `Ten. After the first minute the device tries once a minute, instead of as fast as the driver reports failures.`,
        },
        {
          md: `Reset the wait to 1 s on \`IP_EVENT_STA_GOT_IP\`, so a short outage later is recovered quickly. For authentication-type reasons, count the failures and fall back to provisioning rather than retrying the same wrong password for ever.`,
        },
      ],
      takeaway: `Back-off keeps recovery fast for short outages and cheap for long ones. Work out the attempt times once, so you know how quickly a device returns after the access point does.`,
    },

    {
      t: 'callout',
      kind: 'safe',
      md: `**Change a production network in stages.** If you change the SSID, password or security mode that deployed devices use, any device that misses the change goes offline and can't be reached to fix it. Keep the old network running until every device has reported in on the new one, make sure devices fall back to provisioning after repeated authentication failures, and try the change on one or two units you can reach physically before the rest.`,
    },

    {
      t: 'exercise',
      prompt: `Modify the example so that a separate task, \`report_task\`, waits until the device has an IP address before doing its (blocking) network work, and waits again after any disconnection. Use an event group. Describe the changes to the handler and write the task's waiting logic.`,
      hints: [
        `An event group is a set of bits that tasks can wait on. You need one bit that means "connected with an IP address".`,
        `Set the bit on got-IP with \`xEventGroupSetBits\`, and clear it on disconnect with \`xEventGroupClearBits\`.`,
        `In the task, call \`xEventGroupWaitBits(group, BIT, pdFALSE, pdTRUE, portMAX_DELAY)\`. Pass \`pdFALSE\` for clear-on-exit so that the bit continues to reflect the link state.`,
      ],
      solution: `The handler clears the bit on a disconnect and sets it on got-IP. The task waits on the bit before each round of network work.

\`\`\`c
#include "freertos/event_groups.h"

#define GOT_IP_BIT BIT0
static EventGroupHandle_t s_net;

/* in on_event: */
/*   on WIFI_EVENT_STA_DISCONNECTED: */  xEventGroupClearBits(s_net, GOT_IP_BIT);
/*   on IP_EVENT_STA_GOT_IP:         */  xEventGroupSetBits(s_net, GOT_IP_BIT);

static void report_task(void *arg)
{
    while (1) {
        xEventGroupWaitBits(s_net, GOT_IP_BIT, pdFALSE, pdTRUE, portMAX_DELAY);
        /* blocking network work: one HTTP request or MQTT publish */
        vTaskDelay(pdMS_TO_TICKS(60000));
    }
}

/* in app_main, before esp_wifi_start(): */
s_net = xEventGroupCreate();
xTaskCreate(report_task, "report", 8192, NULL, 5, NULL);
\`\`\`

While the device is offline the task blocks and uses no CPU, and it resumes by itself when the link returns.

The network call can still fail if the link drops in the middle of a request, so you must handle its error too. The bit only says the link was up when you looked. The 8192-byte stack allows for TLS.`,
    },

    {
      t: 'exercise',
      prompt: `**Find the bug.** The end of \`app_main\` in the worked example was reordered as below. The firmware builds and starts, and then nothing happens: no "disconnected", no "got ip", no connection. Which event did the handler never receive? Give its name.`,
      code: R`    ESP_ERROR_CHECK(esp_wifi_set_mode(WIFI_MODE_STA));
    ESP_ERROR_CHECK(esp_wifi_set_config(WIFI_IF_STA, &cfg));
    ESP_ERROR_CHECK(esp_wifi_start());

    vTaskDelay(pdMS_TO_TICKS(500));          /* "let the driver settle" */

    ESP_ERROR_CHECK(esp_event_handler_instance_register(
        WIFI_EVENT, ESP_EVENT_ANY_ID, &on_event, NULL, NULL));
    ESP_ERROR_CHECK(esp_event_handler_instance_register(
        IP_EVENT, IP_EVENT_STA_GOT_IP, &on_event, NULL, NULL));`,
      hints: [
        `Which line of the whole program actually asks the driver to join the network? And what causes that line to run?`,
        `\`esp_wifi_connect()\` is only ever called from the handler. An event posted while no handler is registered is delivered to nobody, and it isn't kept for later.`,
        `List the events in order from the section on the components involved, and ask which one is posted within the first half second after \`esp_wifi_start()\`.`,
      ],
      solution: `**\`WIFI_EVENT_STA_START\`.** The driver posts it shortly after \`esp_wifi_start()\`. No handler is registered yet, so the event loop has nobody to call and drops the event.

The handler is registered half a second later, and it waits for an event that has already gone. So \`esp_wifi_connect()\` is never called. And since nothing ever connects, no disconnect event arrives to trigger a retry either.

Register handlers **before** you start whatever produces the events. It's the same ordering rule as creating the queue before enabling the interrupt. The delay "to let things settle" is what turned a narrow race into a certain failure.`,
      answer: {
        type: 'text',
        accept: ['.*sta.?start.*'],
        nudge: 'Which event makes the handler call esp_wifi_connect() the first time?',
      },
    },

    `## A harder task: budgeting a battery

A coin-cell-class sensor must report once every 10 minutes for a year. Compare two designs: staying associated in modem sleep, and deep sleep with a full reconnect for each report.

For each design, list what consumes energy (sleep current, the reconnect and DHCP time at full radio power, the TLS handshake). Then list what you'd need from the datasheet to put numbers on it.

Next, consider BLE advertising of the reading in place of Wi-Fi. Which role and GATT design would you use, what receives the data, and what did you give up?

There's no universal answer here. The point of the exercise is to see that the choice of radio protocol is a system design decision.`,

    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF Wi-Fi Driver guide',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/wifi.html',
          note: 'Event sequences and disconnect reason codes',
        },
        {
          title: 'ESP-IDF Event Loop Library',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/esp_event.html',
        },
        {
          title: 'ESP-IDF ESP HTTP Client',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/protocols/esp_http_client.html',
        },
        {
          title: 'ESP-IDF Bluetooth API and NimBLE host',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/bluetooth/index.html',
        },
        {
          title: 'ESP-IDF RF Coexistence',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/coexist.html',
        },
        {
          title: 'network_provisioning component (ESP Component Registry)',
          url: 'https://components.espressif.com/component/espressif/network_provisioning',
          note: 'Successor of wifi_provisioning, which ESP-IDF v6.0 removed from the tree',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'After `WIFI_EVENT_STA_CONNECTED`, a socket connection attempt fails. Why?',
      kind: 'arch',
      choices: [
        {
          t: 'The station is associated but has no IP address yet',
          ok: true,
          why: `Association and addressing are separate steps. Network traffic is possible only after the got-IP event.`,
        },
        {
          t: 'Sockets are not supported in station mode',
          why: `Station mode is the normal mode for client sockets, so the mode isn't what stopped this attempt.`,
        },
        {
          t: 'The event loop must be deleted before using sockets',
          why: `The event loop keeps running for the life of the connection. It's how you learn about later disconnects.`,
        },
      ],
    },
    {
      q: 'An ESP32 resets with a brownout message exactly when Wi-Fi starts. What is the most likely cause?',
      kind: 'circuit',
      choices: [
        {
          t: 'The 3.3 V supply sags during radio transmit current bursts',
          ok: true,
          why: `Transmit bursts draw far more current than idle does. A weak source, cable or regulator lets the rail dip below the brownout threshold.`,
        },
        {
          t: 'The Wi-Fi password is wrong, so the driver resets to retry',
          why: `A wrong password yields disconnect events with a reason code. It doesn't cause a reset, and a brownout message is about voltage.`,
        },
        {
          t: 'The application binary is too large for the radio to run',
          why: `An oversized image is caught at build time. It has no connection with what the board does at run time when the radio starts.`,
        },
      ],
    },
    {
      q: 'In BLE terms, a temperature sensor that a phone connects to and subscribes to is normally…',
      kind: 'concept',
      choices: [
        {
          t: 'A peripheral acting as GATT server, sending notifications',
          ok: true,
          why: `It advertises (peripheral), holds the data (server), and pushes new values to the subscribed client.`,
        },
        {
          t: "A central acting as GATT client, reading the phone's data",
          why: `That describes the phone: it scans, initiates the connection and reads the data.`,
        },
        {
          t: 'A broadcaster with no GATT table, sending only advertisements',
          why: `Nothing can connect to a pure broadcaster or subscribe to it, and the scenario describes a connection.`,
        },
      ],
    },
    {
      q: 'Firmware makes HTTPS requests with certificate verification skipped "because it works". What is the actual exposure?',
      kind: 'security',
      choices: [
        {
          t: 'Anyone who can intercept the connection can impersonate the server',
          ok: true,
          why: `Encryption without authentication protects the data only from passive observers. It doesn't stop an active attacker who terminates the TLS session.`,
        },
        {
          t: 'None; the traffic is still encrypted, so nobody else can read it',
          why: `It's encrypted to whoever answered. Without verification the device can't know who that is.`,
        },
        {
          t: 'Only that the connection is slower, as the handshake is repeated',
          why: `Skipping verification saves a little time, if anything. Think about what the check was there to establish.`,
        },
      ],
    },
    {
      q: 'Why should long work not be done inside a Wi-Fi event handler?',
      kind: 'arch',
      choices: [
        {
          t: 'Handlers share one event loop task, so a slow one delays every other event',
          ok: true,
          why: `Events are dispatched one after another. A handler that blocks for seconds stalls the disconnect and IP events behind it.`,
        },
        {
          t: 'Handlers run in interrupt context, where any blocking call crashes the system',
          why: `Handlers on the default event loop run in a task and may call ordinary APIs, so this isn't interrupt context.`,
        },
        {
          t: 'Handlers have no access to global variables or to the heap',
          why: `They're ordinary C functions with normal access to program state.`,
        },
      ],
    },
  ],
});

// ───────────────────────────────────────────────────────────── 16. Serial debugging and crash analysis
lessons.push({
  id: 'esp-l-debug',
  title: 'Serial debugging, panics and crash analysis',
  minutes: 45,
  summary: `You'll read the boot log, decode a Guru Meditation backtrace, and find out why the chip last reset.`,
  skills: ['esp-panic-decode', 'esp-logging'],
  blocks: [
    `## What a panic dump tells you

When firmware crashes, the monitor fills with \`Guru Meditation Error\`, a table of registers and a line of hexadecimal pairs, and then the board reboots.

That dump looks like noise, but it's a precise bug report. It states which instruction failed, what address it touched, and the chain of calls that led there. Reading it takes five minutes to learn, and you should decode it before you add any print statements.

This lesson covers the serial log, the panic dump, the other fatal messages and the reset reason.`,

    `## The serial log, stage by stage

Everything on the console comes from one of three stages. If you know which stage printed the last line, you know roughly where a failure happened:

1. **ROM.** This prints the first line after reset: the reset reason and boot mode, for example \`rst:0x1 (POWERON_RESET),boot:0x13 (SPI_FAST_FLASH_BOOT)\` on an ESP32. A boot value indicating download mode means a strapping pin was low.
2. **Second-stage bootloader.** These are the lines tagged \`boot:\`. They show the partition table and the image being loaded.
3. **Application.** First come the ESP-IDF start-up lines, then your \`ESP_LOGx\` output.

\`idf.py monitor\` is more than a terminal. It has the ELF file of your build, so it **decodes code addresses** it sees into function names and source lines. It also colours log levels, and it can reset the chip (Ctrl-T Ctrl-R) or rebuild and flash the application (Ctrl-T Ctrl-A). You exit with Ctrl-].

Two symptoms are worth recognising. If the output is unreadable garbage, the baud rate is wrong. If a crash decodes to nonsense, the monitor's ELF doesn't match the firmware on the chip.`,

    {
      t: 'check',
      questions: [
        {
          q: 'After you add a new board to a classic ESP32 design, every reset shows only the ROM line, with a boot value meaning download mode, and the application never starts. What do you suspect?',
          kind: 'circuit',
          choices: [
            {
              t: 'Something holds GPIO0 low at reset',
              ok: true,
              why: `GPIO0 low at reset selects download mode, and the ROM's first line reports exactly that. The new board is the likely source of the low level.`,
            },
            {
              t: 'The application crashes before it prints',
              why: `A crashing application would still be loaded by the bootloader, whose lines would appear. Here the ROM never hands over at all.`,
            },
            {
              t: 'The monitor baud rate is wrong',
              why: `With a wrong baud rate even the ROM line would be garbage. You can read it, so the rate is right.`,
            },
          ],
        },
      ],
    },

    `## Anatomy of a panic

When the CPU hits a fault it can't handle, ESP-IDF's panic handler prints the state and resets. On an Xtensa chip (ESP32, S3) the output looks like this (illustrative values):`,

    {
      t: 'ascii',
      text: `Guru Meditation Error: Core  0 panic'ed (LoadProhibited). Exception was unhandled.

Core  0 register dump:
PC      : 0x400d5a3f  PS      : 0x00060630  A0      : 0x800d5b10  A1      : 0x3ffb4f50
...
EXCVADDR: 0x00000004  LBEG    : 0x00000000  LEND    : 0x00000000  LCOUNT  : 0x00000000

Backtrace: 0x400d5a3c:0x3ffb4f50 0x400d5b0d:0x3ffb4f70 0x400d5c21:0x3ffb4f90 0x40088b11:0x3ffb4fb0`,
      caption: `An illustrative Xtensa panic. Four facts in it matter: the cause, PC, EXCVADDR and the backtrace.`,
    },

    `Let's take those four facts one at a time:

- **Cause** (in parentheses). \`LoadProhibited\` / \`StoreProhibited\` means a read or write through a bad pointer. \`InstrFetchProhibited\` means a jump to a bad address, typically through a NULL or corrupted function pointer. \`IllegalInstruction\` means the CPU executed data, often after stack corruption. There is also \`IntegerDivideByZero\`. On RISC-V chips (C3, C6) the names differ (\`Load access fault\`, \`Store access fault\`, \`Illegal instruction\`).
- **PC** is the address of the failing instruction.
- **EXCVADDR** is the data address that was accessed. A small value such as \`0x00000004\` is the signature of a **NULL pointer**: the code reached for a field at offset 4 of a struct whose pointer is NULL.
- **Backtrace** is a list of \`PC:SP\` pairs, innermost call first. The PCs are the call chain.

You can use the memory map from the first lesson to sanity-check the addresses. \`0x400Dxxxx\` and above is application code in flash, \`0x4008xxxx\` is IRAM, and \`0x3FFBxxxx\` is data RAM. A PC that isn't in a code region at all means the CPU jumped somewhere it should never have been.

To turn the addresses into source lines, let the monitor do it, or run the toolchain's \`addr2line\` on the ELF by hand:

\`\`\`sh
xtensa-esp32-elf-addr2line -pfiaC -e build/myapp.elf 0x400d5a3c 0x400d5b0d 0x400d5c21
\`\`\`

(For RISC-V targets the tool is \`riscv32-esp-elf-addr2line\`.) The output is a function name, file and line for each address. Read it innermost first: the first line is where the program died, and the following lines are who called it.

RISC-V chips don't print a \`Backtrace:\` line by default. They print the registers and a dump of stack memory, and \`idf.py monitor\` reconstructs the call chain from that using the ELF. That's another reason to use the IDF monitor and not a plain terminal.`,

    {
      t: 'figure',
      caption: `How to read the backtrace of the illustrative dump above: the first PC is where the fault happened, and each following entry is the function that called the one before it.`,
      svg: `<svg viewBox="0 0 700 250" xmlns="http://www.w3.org/2000/svg" font-family="inherit" font-size="14">
  <defs><marker id="btArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="currentColor"/></marker></defs>
  <text x="200" y="28" text-anchor="middle" fill="var(--muted)">Backtrace entries (PC:SP)</text>
  <rect x="40" y="40" width="320" height="40" rx="6" fill="var(--bad-soft)" stroke="currentColor"/>
  <text x="200" y="65" text-anchor="middle" fill="currentColor">0x400d5a3c:0x3ffb4f50</text>
  <rect x="40" y="90" width="320" height="40" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="200" y="115" text-anchor="middle" fill="currentColor">0x400d5b0d:0x3ffb4f70</text>
  <rect x="40" y="140" width="320" height="40" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="200" y="165" text-anchor="middle" fill="currentColor">0x400d5c21:0x3ffb4f90</text>
  <rect x="40" y="190" width="320" height="40" rx="6" fill="var(--surface)" stroke="currentColor"/>
  <text x="200" y="215" text-anchor="middle" fill="currentColor">0x40088b11:0x3ffb4fb0</text>
  <text x="380" y="65" fill="currentColor">where it died</text>
  <text x="380" y="115" fill="currentColor">its caller</text>
  <text x="380" y="165" fill="currentColor">the caller's caller</text>
  <text x="380" y="215" fill="currentColor">outermost entry</text>
  <line x1="20" y1="45" x2="20" y2="225" stroke="currentColor" stroke-width="1.5" marker-end="url(#btArr)"/>
  <text x="680" y="115" text-anchor="end" fill="var(--muted)">read top down:</text>
  <text x="680" y="135" text-anchor="end" fill="var(--muted)">innermost first</text>
</svg>`,
    },

    {
      t: 'check',
      questions: [
        {
          q: 'A classic ESP32 panics with `StoreProhibited`, a PC in IROM, and `EXCVADDR: 0x3F401234`. What did the code most likely do?',
          kind: 'code',
          choices: [
            {
              t: 'Wrote into constant data stored in flash',
              ok: true,
              why: `0x3F401234 lies in DROM (0x3F400000 to 0x3F800000), which is read-only data in flash seen through the cache. A store there can't succeed, for example a write into a string constant.`,
            },
            {
              t: 'Wrote through a NULL pointer',
              why: `A NULL-pointer access shows a small EXCVADDR, a few bytes above zero. This address is far from zero and inside a mapped region.`,
            },
            {
              t: 'Jumped to a bad function pointer',
              why: `A bad jump is an instruction-fetch fault with the bad address in the PC. Here the PC is ordinary application code and the fault is a write.`,
            },
          ],
        },
      ],
    },

    {
      t: 'worked',
      title: 'Decoding the illustrative dump from start to finish',
      problem: `Take the Xtensa dump shown above: cause \`LoadProhibited\`, \`PC: 0x400d5a3f\`, \`EXCVADDR: 0x00000004\`, and the backtrace \`0x400d5a3c:0x3ffb4f50 0x400d5b0d:0x3ffb4f70 0x400d5c21:0x3ffb4f90 0x40088b11:0x3ffb4fb0\`. The project's ELF is \`build/myapp.elf\`. Work out what happened and what to look for in the source.`,
      steps: [
        {
          ask: 'What kind of fault is it?',
          md: `\`LoadProhibited\` is a read through a bad pointer.`,
        },
        {
          ask: 'What do PC and EXCVADDR say?',
          md: `The PC \`0x400d5a3f\` is in IROM (\`0x400D0000\` to \`0x40400000\`), so the CPU was running ordinary application code. EXCVADDR \`0x4\` is 4 bytes above zero: a read of the field at offset 4 of a struct whose pointer is NULL.`,
        },
        {
          ask: 'Is the stack believable?',
          md: `The SP values \`0x3ffb4f50\` to \`0x3ffb4fb0\` are in DRAM (\`0x3FFAE000\` to \`0x40000000\`) and rise by \`0x20\` per frame. That's what a healthy stack looks like, so the backtrace can be trusted.`,
        },
        {
          ask: 'How do you get function names and lines?',
          md: `Run \`xtensa-esp32-elf-addr2line -pfiaC -e build/myapp.elf 0x400d5a3c 0x400d5b0d 0x400d5c21\` with the ELF from the build that is on the chip. The first line of output is the function that did the read; the next two are its callers.`,
        },
        {
          md: `In the innermost function, find the pointer dereferenced at offset 4, then follow the callers to where that pointer should have been set: an allocation or a lookup whose failure wasn't checked, or a handle used before it was initialised.`,
        },
      ],
      takeaway: `Cause, then PC region, then EXCVADDR, then a sanity check of the stack, then addr2line. Five minutes of reading usually turns a crash into one question about one pointer.`,
    },

    {
      t: 'callout',
      kind: 'why',
      md: `**Keep the ELF for every build you ship.** The \`.bin\` on the device has no symbols. The \`.elf\` from the *same build* is the only thing that maps addresses back to source.

A crash log from the field is useless without it, and an ELF from a rebuild may not match. So archive \`build/<project>.elf\` alongside each released binary.`,
    },

    `## Other fatal messages

A panic isn't the only way firmware ends. You've met most of these messages in earlier lessons, and here they are in one place:

| You see | Meaning |
|---|---|
| \`abort() was called at PC 0x...\` | Software called \`abort()\`: a failed \`ESP_ERROR_CHECK\` (the lines above name the error, file and line), a failed \`assert\`, or heap corruption detected |
| \`***ERROR*** A stack overflow in task NAME has been detected\` | That task's stack is too small |
| \`Interrupt wdt timeout on CPU0\` | Interrupts blocked too long: a long critical section or ISR |
| \`Task watchdog got triggered\` | A task hogged a core (warning or reset, depending on configuration) |
| \`Brownout detector was triggered\` | Supply voltage dipped |
| \`Cache disabled but cached memory region accessed\` | An IRAM-registered ISR touched code or data in flash during a flash operation |

**Core dumps.** Some crashes happen when you aren't watching. For those, ESP-IDF can save the state of all tasks to a flash partition (or print it on the UART) at the moment of the panic.

To use it, enable it in menuconfig and add a \`coredump\` partition. After the next crash, run \`idf.py coredump-info\` for a summary of every task's backtrace, or \`idf.py coredump-debug\` to open the dump in GDB. It's the embedded equivalent of a post-mortem debugger session, and it's how field failures are diagnosed.`,

    {
      t: 'check',
      questions: [
        {
          q: "A unit in a cabinet reboots about once a week, and nobody is watching its console when it happens. Which tool gives you every task's backtrace from the moment of the crash?",
          kind: 'concept',
          choices: [
            {
              t: 'A core dump saved to flash',
              ok: true,
              why: `With a \`coredump\` partition, the panic handler saves the state of all tasks, and \`idf.py coredump-info\` reads it back after the event.`,
            },
            {
              t: 'Logging \`esp_reset_reason()\` at boot',
              why: `The reset reason tells you what kind of restart it was, which is worth having, but it carries no backtrace.`,
            },
            {
              t: 'Raising the log level to verbose',
              why: `More log lines only help if someone captures the console when it happens, and they change timing and flash use.`,
            },
          ],
        },
      ],
    },

    {
      t: 'callout',
      kind: 'safe',
      md: `**Connecting a serial adapter to a device that has its own supply.** Connect only GND, TX and RX: leave the adapter's 3.3 V or 5 V pin unconnected, so two supplies never drive the same rail. Join ground first. Check that the adapter's signals are 3.3 V, because a 5 V adapter exceeds the ESP32's input limit, and remember that toggling its reset or boot lines can restart a running device. Practise planted crashes on a development board, not on a unit that is doing a real job.`,
    },

    {
      t: 'callout',
      kind: 'security',
      md: `**Diagnostics are also disclosures.** A verbose log, a panic dump and a core dump reveal addresses, task names, and sometimes buffer contents and keys. That's useful to you, and equally useful to anyone else with a serial cable.

For a product, decide deliberately what the console prints, and whether core dumps are stored encrypted. The security section returns to this.`,
    },

    {
      t: 'worked',
      title: 'Deciding what a release build tells the world',
      problem: `A product is about to ship. During development it logged at Info with several Debug lines, printed full panic dumps, and saved core dumps to a \`coredump\` partition. Anyone with the device and a serial cable can read the console. Decide what changes for the release build without losing your ability to diagnose field failures.`,
      steps: [
        {
          ask: 'What does the console reveal today, and to whom?',
          md: `Log lines, panic dumps with addresses and task names, and possibly buffer contents: all of it to anyone with a serial cable. Useful to you, equally useful to someone studying the device.`,
        },
        {
          ask: 'What do you do with the log level?',
          md: `Lower \`CONFIG_LOG_MAXIMUM_LEVEL\` so that Debug and Verbose calls are compiled out, format strings included. Review the remaining Warning and Error lines for anything secret (keys, tokens, full credentials) and remove those outright.`,
        },
        {
          ask: 'How do you keep the ability to diagnose crashes?',
          md: `Keep the core dump, decide whether it must be stored encrypted, and archive \`build/<project>.elf\` for this exact build next to the released binary. A dump without the matching ELF can't be decoded.`,
        },
        {
          md: `Test the release configuration on a development unit before shipping: plant a crash, confirm the device restarts, read the core dump back with \`idf.py coredump-info\` using the archived ELF, and check the console for anything you didn't mean to show.`,
        },
      ],
      takeaway: `Diagnostics are disclosures. Ship the least the console needs to say, keep the post-mortem tools (core dump plus archived ELF), and check the release build the way an outsider would see it.`,
    },

    {
      t: 'callout',
      kind: 'mistake',
      md: `**Debugging by adding prints and reflashing, while ignoring the backtrace.** Each cycle costs minutes. The added logging also changes timing and stack use, which can hide the very bug you're chasing.

Decode the dump first. In most cases it names the exact line. Then your question is "why was this pointer NULL", and you no longer need to ask "where does it crash".`,
    },

    {
      t: 'predict',
      q: 'A panic shows cause `InstrFetchProhibited`, `PC: 0x00000000`, and a backtrace whose second entry decodes to `dispatch_command` in your code. What most likely happened?',
      choices: [
        {
          t: '`dispatch_command` called through a NULL function pointer',
          ok: true,
          why: `The CPU tried to fetch an instruction from address 0. The caller in the backtrace is the function that made the bad call.`,
        },
        {
          t: '`dispatch_command` read a struct field through a NULL data pointer',
          why: `Reading data through a bad pointer is a load fault, with a normal PC inside the function. Here the program counter itself is the bad address.`,
        },
        {
          t: 'The flash chip is faulty and returned zeros for the code',
          why: `A flash fault wouldn't produce a clean jump to exactly address zero from one particular function.`,
        },
      ],
      reveal: `\`InstrFetchProhibited\` with PC = 0 means the processor jumped to address 0 and couldn't fetch code there. The first backtrace entry is the bogus address, and the second is the caller.

So look in \`dispatch_command\` for a call through a table of function pointers or a callback field, and find which entry was never set.

The defence is a check before the call. An unknown command should produce an error reply, and it should never reach an indirect call.`,
    },

    {
      t: 'exercise',
      prompt: `Using the ESP32 memory map (DRAM \`0x3FFAE000–0x40000000\`, IRAM \`0x40080000–0x400AA000\`, IROM \`0x400D0000–0x40400000\`), interpret this illustrative panic: cause \`StoreProhibited\`, \`PC: 0x400d2b14\`, \`EXCVADDR: 0x00000010\`. Which region was executing, what kind of bug is it, and what is the single most likely mistake in the source? Answer the bug type in two words.`,
      hints: [
        `Start by placing the PC in a region. Is this application code, RAM code, or not code at all?`,
        `\`StoreProhibited\` is a failed **write**. Look at the address being written: is \`0x10\` a plausible address for a variable?`,
        `A write to a small offset from zero is a write to a field of a struct, through a pointer whose value is zero.`,
      ],
      solution: `Start with the PC. It's in **IROM**, which is ordinary application code in flash. So the program counter is sane, and the fault is in what that instruction did.

What it did was attempt to **write** to address \`0x10\`, which isn't RAM. That's a **NULL pointer** dereference: something like \`cfg->timeout = 5;\` where \`timeout\` is 16 bytes into the struct and \`cfg\` is NULL.

There are two usual origins. One is an allocation or handle-creation call whose failure wasn't checked. The other is a handle used before initialisation (a queue or driver handle that is still NULL because the init order is wrong).

Decode \`0x400d2b14\` with addr2line to get the line, then ask where that pointer was supposed to be set.`,
      answer: {
        type: 'text',
        accept: ['null\\s*-?\\s*pointer', 'null\\s+deref', 'nullptr'],
        nudge: 'What does a write to an address just above zero tell you about the pointer that was used?',
      },
    },

    {
      t: 'exercise',
      prompt: `**Read the code against the dump.** This code panics with \`LoadProhibited\`, \`EXCVADDR: 0x00000008\`, and the innermost backtrace entry decodes to the marked line. (a) Which pointer was NULL, and which field was being read? (b) If the marked line had instead been \`j->timeout_ms = 0;\`, the cause would be \`StoreProhibited\`. What EXCVADDR would be reported? Answer (b) as a number.`,
      code: R`typedef struct {
    int      id;                 /* offset 0 */
    uint32_t timeout_ms;         /* offset 4 */
    void   (*on_done)(int id);   /* offset 8 */
} job_t;

static job_t s_jobs[4];

static job_t *find_job(int id)
{
    for (int i = 0; i < 4; i++) {
        if (s_jobs[i].id == id) {
            return &s_jobs[i];
        }
    }
    return NULL;
}

void job_finish(int id)
{
    job_t *j = find_job(id);
    j->on_done(id);              /* <-- */
}`,
      hints: [
        `EXCVADDR is the address the instruction tried to read. Which field of \`job_t\` sits 8 bytes from the start?`,
        `The address is the pointer's value plus the field's offset. If the sum is 8 and the offset is 8, what was the pointer?`,
        `For part (b), use the same sum with the offset of \`timeout_ms\`.`,
      ],
      solution: `(a) \`j\` was NULL. \`find_job\` found no job with that id and returned NULL, and \`job_finish\` used the result unchecked.

Notice where the CPU faulted. It was **loading** the function pointer \`on_done\` from address 0 + 8, and it never got as far as calling it. That's why the cause is \`LoadProhibited\` and the PC is still inside \`job_finish\`. (Had \`j\` been valid and \`on_done\` itself NULL, you would see \`InstrFetchProhibited\` with PC = 0, as in the prediction above.)

(b) \`timeout_ms\` is at offset 4, so the failed write is to address **4** (\`0x00000004\`).

The repair is in the caller: \`if (j == NULL) { /* unknown id: report it */ return; }\`. The offset in EXCVADDR tells you which field was touched, and therefore which line, even when two dereferences share a function.`,
      answer: { type: 'number', value: 4, tol: 0 },
    },

    `## A harder task: plant a crash yourself

In any working project, add a function that writes through a NULL struct pointer. Call it three levels deep from a task you created, and trigger it from a button or after ten seconds.

Before you run it, write down what you expect: the cause, the approximate EXCVADDR (compute the field offset), the order of functions in the backtrace, and the reset reason reported at the next boot.

Then flash it and capture the dump. Decode it with \`addr2line\` by hand, without the monitor's help, and compare each prediction with what you see.

Repeat with a 2 kB local array in a task with a 2048-byte stack, and predict which message appears this time.

Planting known faults is how you learn to read the tools, and to trust them, before a real crash arrives.`,

    {
      t: 'refs',
      items: [
        {
          title: 'ESP-IDF Fatal Errors',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/fatal-errors.html',
        },
        {
          title: 'ESP-IDF Monitor',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/tools/idf-monitor.html',
        },
        {
          title: 'ESP-IDF Core Dump',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/core_dump.html',
        },
        {
          title: 'ESP-IDF Logging library',
          url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/log.html',
        },
      ],
    },
  ],
  quiz: [
    {
      q: 'A panic reports `LoadProhibited` with `EXCVADDR: 0x00000008`. What is the most likely bug?',
      kind: 'code',
      choices: [
        {
          t: 'Reading a struct field through a NULL pointer',
          ok: true,
          why: `A read from an address a few bytes above zero is a field offset added to a pointer whose value is zero.`,
        },
        {
          t: 'A stack overflow in the running task',
          why: `ESP-IDF reports a detected stack overflow with its own message, naming the task. This dump has a different cause and a tiny fault address.`,
        },
        {
          t: 'A wrong baud rate corrupting received data',
          why: `A baud mismatch garbles the text you see, but it can't cause a CPU exception.`,
        },
      ],
    },
    {
      q: 'Why does a crash log from a deployed device need the ELF file from exactly that build?',
      kind: 'concept',
      choices: [
        {
          t: "Only that ELF maps the dump's addresses to the right functions and lines",
          ok: true,
          why: `Any change in code or compiler options moves functions, so a different build decodes the same addresses to the wrong places.`,
        },
        {
          t: "The ELF file contains the device's log history up to the moment of the crash",
          why: `The ELF is a build product on the PC. It holds code, data and symbols, and nothing recorded at run time.`,
        },
        {
          t: 'The device cannot boot again until the matching ELF is flashed',
          why: `Only the binary images are flashed. The ELF never leaves the development machine.`,
        },
      ],
    },
    {
      q: 'The log ends with `abort() was called at PC ...`, preceded by `ESP_ERROR_CHECK failed: esp_err_t 0x105 (ESP_ERR_NOT_FOUND) ... file "main.c" line 42`. What is the correct reading?',
      kind: 'code',
      choices: [
        {
          t: 'A call on line 42 returned an error and the macro aborted',
          ok: true,
          why: `This is a stop that the software started, with the cause, file and line already printed. Look at what line 42 called and why that call could fail.`,
        },
        {
          t: 'The CPU hit an illegal instruction while executing line 42 of main.c',
          why: `An illegal instruction is a hardware exception with its own panic cause. Here the program chose to stop.`,
        },
        {
          t: 'The flash is corrupted near address 0x105, where the item should be',
          why: `0x105 is the numeric error code. It isn't an address in memory or flash.`,
        },
      ],
    },
    {
      q: 'Monitor output is a stream of unreadable characters from the moment of reset, on an otherwise working board. What do you check first?',
      kind: 'concept',
      choices: [
        {
          t: 'That the monitor baud rate matches the console baud rate',
          ok: true,
          why: `Consistent garbage from the first character is the signature of a bit-time mismatch.`,
        },
        {
          t: 'That the partition table offset matches the bootloader',
          why: `A bad partition table produces readable error text from the bootloader. Here not even the first line is readable.`,
        },
        {
          t: 'That every task stack is large enough for logging',
          why: `Stack problems appear later, while the application runs, and they're reported in readable text.`,
        },
      ],
    },
    {
      q: 'On an ESP32-C3 the panic output has no `Backtrace:` line. How do you get the call chain?',
      kind: 'arch',
      choices: [
        {
          t: 'Use `idf.py monitor`, which rebuilds it from the stack dump and the ELF',
          ok: true,
          why: `RISC-V targets print registers and stack memory by default, and the IDF monitor does the unwinding on the host.`,
        },
        {
          t: 'It is impossible, because RISC-V chips keep no return addresses on the stack',
          why: `The return addresses are there, in the stack dump. They need processing on the host before you can read them as a call chain.`,
        },
        {
          t: 'Switch the project to the Xtensa toolchain, which emits a backtrace',
          why: `The toolchain must match the CPU in the chip. A C3 can't run Xtensa code.`,
        },
      ],
    },
  ],
});

// ───────────────────────────────────────────────────────────── Glossary
const glossary: GlossaryTerm[] = [
  {
    term: 'ESP-IDF',
    def: 'The Espressif IoT Development Framework. It is the official SDK for ESP32-family chips, and it comprises a CMake build system, a FreeRTOS port, drivers and network stacks.',
  },
  {
    term: 'idf.py',
    def: 'The ESP-IDF command-line front end. It wraps CMake, Ninja, esptool and the monitor behind a handful of commands: `set-target`, `menuconfig`, `build`, `flash`, `monitor`, `size`.',
  },
  {
    term: 'sdkconfig',
    def: 'The generated file that holds every Kconfig option for one build. Your C code sees the options as `CONFIG_...` macros through `sdkconfig.h`.',
  },
  {
    term: 'sdkconfig.defaults',
    def: 'A file you maintain by hand, containing only the options a project deliberately changes. It is used to regenerate `sdkconfig`, and it is the file to keep in version control.',
  },
  {
    term: 'menuconfig',
    def: 'The text-mode configuration editor that `idf.py menuconfig` starts. It edits `sdkconfig`.',
  },
  {
    term: 'Component',
    def: "The unit of code in ESP-IDF. A component is a directory with a `CMakeLists.txt` that calls `idf_component_register`. Every driver, the application's `main` and third-party libraries are all components.",
  },
  {
    term: 'Target',
    def: 'The chip a project is built for (`esp32`, `esp32s3`, `esp32c3` ...). You choose it with `idf.py set-target`, and it determines the toolchain and the default configuration.',
  },
  {
    term: 'SoC',
    def: 'System on chip. In this course it means the ESP32 silicon itself: CPU cores, RAM, ROM, radio and peripherals in one package, usually without program flash.',
  },
  {
    term: 'Module',
    def: 'A small shielded PCB that carries an ESP32 chip together with SPI flash, a crystal and an antenna. ESP32-WROOM-32E and ESP32-S3-WROOM-1 are examples.',
  },
  {
    term: 'Dev board',
    def: 'A development board that carries a module plus a USB connection, regulator, buttons and headers. The LED pin, the USB-UART chip and the button wiring differ from board to board.',
  },
  {
    term: 'Xtensa',
    def: 'The CPU architecture of the ESP32 (LX6 cores) and the ESP32-S3 (LX7 cores). The ESP32-S2 is also an Xtensa chip.',
  },
  { term: 'RISC-V', def: 'The open CPU architecture that the ESP32-C3, C6 and H2 use.' },
  {
    term: 'Strapping pin',
    def: 'A GPIO that the chip samples at reset to select its boot behaviour. On the ESP32 these are GPIO0, 2, 5, 12 and 15. They are normal GPIOs afterwards, but external circuits must not disturb them during reset.',
  },
  {
    term: 'Download mode',
    def: 'The state of the ROM serial bootloader in which esptool can write flash. The chip enters it when GPIO0 is held low at reset.',
  },
  {
    term: 'Auto-reset circuit',
    def: "Two transistors on a dev board that let the USB-UART chip's DTR and RTS lines drive EN and GPIO0. With them, tools can enter download mode without anyone pressing buttons.",
  },
  {
    term: 'EN pin',
    def: "The chip-enable (reset) pin. Pulling it low resets the ESP32, and that is what the dev board's EN or RST button does.",
  },
  {
    term: 'Mask ROM',
    def: 'Read-only memory inside the chip. It holds the first-stage bootloader and utility functions, and it cannot be changed.',
  },
  {
    term: 'Second-stage bootloader',
    def: 'The small program in flash that the ROM loads. It reads the partition table, selects an app, and (when enabled) verifies and decrypts that app.',
  },
  {
    term: 'Partition table',
    def: 'A table in flash (default offset `0x8000`) that lists named regions, each with a type, subtype, offset and size.',
  },
  {
    term: 'Factory app',
    def: 'The application partition the bootloader uses when there is no OTA data. In the default table it is 1 MB at `0x10000`.',
  },
  {
    term: 'OTA',
    def: 'Over-the-air update. It uses two or more app partitions, plus an `otadata` partition that records which one to boot.',
  },
  {
    term: 'esptool',
    def: "Espressif's tool for talking to the ROM bootloader. It writes, reads and erases flash, and it reads chip information.",
  },
  {
    term: 'ELF file',
    def: 'The linked executable with symbols and debug information (`build/<project>.elf`). You need it to decode crash addresses. It is not the file that gets flashed.',
  },
  {
    term: 'IRAM',
    def: 'Instruction RAM. This is internal RAM that holds code which must run while the flash cache is disabled, or with minimal latency.',
  },
  {
    term: 'IRAM_ATTR',
    def: "A function attribute that places the function's code in IRAM, where it would otherwise go in flash.",
  },
  {
    term: 'DRAM',
    def: 'Data RAM. This is internal RAM that holds globals, the heap and task stacks. `DRAM_ATTR` forces constant data to live there, where it would otherwise go in flash.',
  },
  {
    term: 'IROM / DROM',
    def: 'The address ranges through which the CPU sees code and read-only data stored in flash. Access goes through the cache.',
  },
  {
    term: 'Flash cache',
    def: 'The mechanism that maps external SPI flash into the address space. It is disabled during flash writes and erases, and while it is off, code and data that live in flash are unreachable.',
  },
  {
    term: 'GPIO matrix',
    def: 'The signal router that connects almost any peripheral signal to almost any pad. It is flexible, at the cost of a small delay.',
  },
  {
    term: 'IO MUX',
    def: 'The direct pad multiplexer. It connects particular peripheral signals to fixed pads with the least delay.',
  },
  {
    term: 'Input-only pins',
    def: 'On the original ESP32, GPIO34 to 39. They have no output driver and no internal pull resistors.',
  },
  {
    term: 'ADC attenuation',
    def: 'A programmable divider in front of the ADC that sets its input range. `ADC_ATTEN_DB_12` gives you the widest range.',
  },
  {
    term: 'ADC calibration',
    def: 'The conversion of raw ADC codes to millivolts, using per-chip reference data from eFuse. The scheme is line fitting on the ESP32 and S2, and curve fitting on the S3, C3 and C6.',
  },
  {
    term: 'eFuse',
    def: 'One-time-programmable bits in the chip. They hold factory calibration, the MAC address, and security configuration and keys.',
  },
  {
    term: 'LEDC',
    def: "The LED Control peripheral. Despite the name, it is the ESP32's general PWM generator, organised as timers and channels.",
  },
  {
    term: 'Duty resolution',
    def: 'The width in bits of an LEDC timer. It sets the number of duty steps, and it trades against the maximum PWM frequency.',
  },
  {
    term: 'gptimer',
    def: 'The ESP-IDF driver for general-purpose hardware timers. Its alarm callbacks run in interrupt context.',
  },
  {
    term: 'esp_timer',
    def: 'High-resolution software timers that are multiplexed onto one hardware timer. Their callbacks run in a task by default, and `esp_timer_get_time()` gives you microseconds since boot.',
  },
  {
    term: 'ISR service',
    def: 'The shared GPIO interrupt dispatcher that `gpio_install_isr_service` installs. It calls the per-pin handlers you add with `gpio_isr_handler_add`.',
  },
  {
    term: 'esp_err_t',
    def: 'The integer error type that most ESP-IDF functions return. `ESP_OK` is zero, and `esp_err_to_name` gives you the text for any code.',
  },
  {
    term: 'ESP_ERROR_CHECK',
    def: 'A macro that logs the error and calls `abort()` if its argument is not `ESP_OK`.',
  },
  {
    term: 'app_main',
    def: 'The entry point of your application. The main task calls it after the scheduler has started, and it may return.',
  },
  {
    term: 'Main task',
    def: 'The FreeRTOS task that calls `app_main`. `CONFIG_ESP_MAIN_TASK_STACK_SIZE` sets its stack size.',
  },
  {
    term: 'Tick',
    def: 'The periodic scheduler interrupt. It runs at 100 Hz (10 ms) by default on ESP-IDF, and delays are quantised to it.',
  },
  {
    term: 'Core affinity',
    def: 'Whether a task may run on either core of a dual-core chip, or is pinned to one core with `xTaskCreatePinnedToCore`.',
  },
  {
    term: 'SMP',
    def: 'Symmetric multiprocessing. One scheduler runs tasks on two cores at once, as on the ESP32 and ESP32-S3.',
  },
  {
    term: 'Stack high-water mark',
    def: 'The smallest amount of free stack a task has ever had. You read it with `uxTaskGetStackHighWaterMark`, and on ESP-IDF it is in bytes.',
  },
  {
    term: 'Task watchdog (TWDT)',
    def: 'A watchdog that reports or resets when subscribed tasks do not check in within the timeout. By default the subscribed tasks are the idle tasks.',
  },
  {
    term: 'Interrupt watchdog (IWDT)',
    def: 'A watchdog that panics when interrupts are blocked for too long, or when an ISR runs for too long.',
  },
  {
    term: 'Brownout detector',
    def: 'A circuit that resets the chip when the supply voltage falls below a threshold. The reset keeps the chip from running on with corrupted state.',
  },
  {
    term: 'Reset reason',
    def: 'Why the chip last restarted (power-on, software, panic, watchdog, brownout ...). You get it from the ROM boot line and from `esp_reset_reason()`.',
  },
  {
    term: 'NVS',
    def: "Non-volatile storage. It is ESP-IDF's wear-levelled key-value store, kept in a flash partition, with namespaces and typed values.",
  },
  {
    term: 'Namespace (NVS)',
    def: "A named group of NVS keys. The name is at most 15 characters, and it keeps different components' keys apart.",
  },
  {
    term: 'Wear levelling',
    def: 'Spreading erase cycles across the flash sectors so that no single sector wears out early.',
  },
  {
    term: 'esp_netif',
    def: 'The network interface abstraction that sits between the drivers (Wi-Fi, Ethernet) and the TCP/IP stack.',
  },
  {
    term: 'Event loop',
    def: 'The `esp_event` task. It delivers system events, such as Wi-Fi and IP changes, to the registered handlers one at a time.',
  },
  {
    term: 'Station mode (STA)',
    def: 'The Wi-Fi mode in which the ESP32 joins an existing access point as a client.',
  },
  {
    term: 'Provisioning',
    def: "Delivering Wi-Fi credentials to a device at set-up time, over BLE or a temporary access point, so that they are not compiled in. Espressif's implementation is the `network_provisioning` component (formerly `wifi_provisioning`, removed from the ESP-IDF tree in v6.0).",
  },
  {
    term: 'GATT',
    def: 'Generic Attribute Profile, the BLE data model. A device exposes services that contain characteristics, and each characteristic is a value with properties such as read, write and notify.',
  },
  {
    term: 'NimBLE',
    def: 'The smaller of the two BLE host stacks available in ESP-IDF. It supports BLE only.',
  },
  {
    term: 'Coexistence',
    def: 'Time-sharing of the single 2.4 GHz radio between Wi-Fi, Bluetooth and, on some chips, 802.15.4.',
  },
  {
    term: 'USB Serial/JTAG',
    def: 'A fixed-function USB block on chips such as the S3, C3 and C6. It gives you a serial console, flashing and JTAG over one cable.',
  },
  {
    term: 'Guru Meditation Error',
    def: 'The heading of an ESP-IDF panic report for an unhandled CPU exception. The cause, the register dump and the backtrace follow it.',
  },
  {
    term: 'Backtrace',
    def: 'The chain of return addresses at the time of a crash. On Xtensa it is printed as `PC:SP` pairs, and you decode it with the ELF file.',
  },
  {
    term: 'EXCVADDR',
    def: 'The Xtensa register that holds the data address whose access caused an exception. A value near zero indicates a NULL pointer.',
  },
  {
    term: 'addr2line',
    def: 'A toolchain utility that uses an ELF file to convert code addresses to a function, file and line.',
  },
  {
    term: 'Core dump',
    def: "A saved snapshot of all tasks' state at a panic. It is stored in flash or sent over UART, and you analyse it later with `idf.py coredump-info`.",
  },
  {
    term: 'PSRAM',
    def: 'External pseudo-static RAM, fitted on some modules. It adds megabytes of slower RAM and occupies extra pins (GPIO16/17 on ESP32 modules that have it).',
  },
];

// ───────────────────────────────────────────────────────────── Troubleshooting
const troubleshooting: TroubleshootingEntry[] = [
  {
    symptom: 'esptool: "Failed to connect ... No serial data received"',
    area: 'Flashing',
    causes:
      'The chip did not enter download mode. Either the auto-reset circuit failed or is absent, or external circuitry holds GPIO0 high, or you chose the wrong serial port, or the USB cable is charge-only.',
    fix: 'Hold BOOT, tap EN, release BOOT, then retry. Confirm that the port appears and disappears with the cable (`ls /dev/tty*`). Try a cable you know carries data. Disconnect anything wired to GPIO0, GPIO2, EN and the UART0 pins.',
  },
  {
    symptom: 'The serial port does not appear, or opening it on Linux gives "Permission denied"',
    area: 'Flashing',
    causes:
      "The driver for the board's USB-UART chip is missing, or the cable is charge-only, or your user is not in the group that owns serial devices.",
    fix: 'Check `dmesg` after you plug the board in, to see whether a device enumerates and which driver binds. Add your user to the group that owns the device node (often `dialout`) and log in again.',
  },
  {
    symptom: 'Flashing reports success, but the board prints nothing or loops with ROM errors',
    area: 'Flashing',
    causes:
      'The project is built for a different target (for example ESP32 images on an S3, which has a different CPU and bootloader offset), or the flash size, mode or frequency setting does not match the module.',
    fix: 'Run `idf.py set-target` for the chip you actually have and rebuild. Check the flash settings under "Serial flasher config" in menuconfig against the module datasheet. `esptool flash-id` reports the flash it detects.',
  },
  {
    symptom: 'The board sits at "waiting for download" after every reset',
    area: 'Boot',
    causes: 'GPIO0 is low at reset. Either the BOOT button is stuck, or an external circuit is pulling the pin down.',
    fix: 'Measure GPIO0 during reset. It must be high for a normal boot. Move whatever is connected to it to a pin that is not a strapping pin.',
  },
  {
    symptom: 'The ESP32 fails to boot (flash read errors) only when a part is connected to GPIO12',
    area: 'Boot',
    causes:
      'GPIO12 (MTDI) is a strapping pin that selects the flash supply voltage. If it is held high at reset on a module with 3.3 V flash, it selects 1.8 V and the flash cannot be read.',
    fix: 'Do not pull GPIO12 high at reset. Use another pin, or make sure the external circuit leaves it low until after boot.',
  },
  {
    symptom: 'A continuous reset loop: the same boot messages repeat every second or so',
    area: 'Boot',
    causes:
      'The application crashes or aborts early in every boot. The usual reasons are a failed `ESP_ERROR_CHECK` during initialisation, a stack overflow in `app_main`, use of a flash pin, or a brownout as soon as the radio starts.',
    fix: 'Read the lines just before each restart, because they name the cause (`abort()`, Guru Meditation, brownout). Check the `rst:` reason in the ROM line. Fix that cause. Do not disable the detector that reported it.',
  },
  {
    symptom: '"Brownout detector was triggered" and a reset, often when Wi-Fi starts or a motor switches',
    area: 'Power',
    causes:
      "The 3.3 V rail dips under load. Look for a weak USB port, a long or thin cable, an undersized regulator, too little bulk capacitance, or a load powered from the board's 3.3 V pin.",
    fix: 'Power the board from a supply that can deliver the peak current, shorten the cable, and add bulk capacitance near the module. Power motors, servos and LED strips from their own supply, with a common ground.',
  },
  {
    symptom: 'Guru Meditation: LoadProhibited or StoreProhibited with EXCVADDR near zero',
    area: 'Crash',
    causes:
      'This is a NULL pointer dereference. It comes from an unchecked allocation or handle creation, or from a handle used before it was initialised.',
    fix: 'Decode the backtrace (with the monitor, or with `addr2line` and the matching ELF) to find the line. Then trace where the pointer should have been set. Check the return values of create and open functions, and check the initialisation order.',
  },
  {
    symptom: 'Guru Meditation: InstrFetchProhibited or IllegalInstruction with a strange PC',
    area: 'Crash',
    causes:
      'The code made a call through a NULL or corrupted function pointer, or a buffer overflow on the stack overwrote a return address.',
    fix: 'Use the second backtrace entry to find the caller. Check function-pointer tables and callbacks for entries that were never set, and look for writes past the end of local arrays in the functions involved.',
  },
  {
    symptom: '"A stack overflow in task X has been detected"',
    area: 'Crash',
    causes:
      "The task's stack is too small for its call depth and its locals. Typical consumers are large local arrays, `printf`-family formatting, TLS and deep recursion.",
    fix: 'Increase the stack size you give to `xTaskCreate` (in bytes on ESP-IDF), move large buffers to static or heap storage, and measure the margin with `uxTaskGetStackHighWaterMark`. For `app_main`, raise the main task stack size in menuconfig.',
  },
  {
    symptom: '"Task watchdog got triggered" naming IDLE0 or IDLE1',
    area: 'Watchdog',
    causes:
      'A task is running without ever blocking, and it starves the idle task on that core. Look for a busy-wait loop, a polling loop with no delay, or a delay shorter than one tick that rounds to zero.',
    fix: 'Look at "Tasks currently running" in the report to find the culprit. Make it block, with a `vTaskDelay` of at least one tick or a wait on a queue or semaphore. Do not silence the report by feeding the watchdog from the loop.',
  },
  {
    symptom: 'Guru Meditation: "Interrupt wdt timeout on CPU0/1"',
    area: 'Watchdog',
    causes:
      'Interrupts were disabled for too long, or an ISR ran for too long. The usual reasons are a long critical section, blocking or heavy work inside an ISR, or logging from an ISR.',
    fix: 'Shorten critical sections to a few instructions. Move ISR work to a task through a queue or a notification. Remove `printf`/`ESP_LOGx` from interrupt handlers.',
  },
  {
    symptom: 'A rare panic: "Cache disabled but cached memory region accessed"',
    area: 'Crash',
    causes:
      'An interrupt handler registered as IRAM-safe (or a callback with a cache-safe option enabled) reached code or constant data stored in flash while a flash write or erase was in progress.',
    fix: 'You have three options. Mark the handler and everything it calls `IRAM_ATTR`, and the constants it reads `DRAM_ATTR`. Or keep the handler trivial. Or register it without the IRAM flag and accept a delay during flash operations.',
  },
  {
    symptom: 'An I2C probe returns ESP_ERR_NOT_FOUND, or transfers return ESP_ERR_INVALID_RESPONSE (NACK)',
    area: 'I2C',
    causes:
      'No device acknowledged the address. The address may be wrong (often an 8-bit address used where a 7-bit one is expected, or address-select pins strapped differently), SDA and SCL may be swapped, the device may be unpowered, or there may be no common ground.',
    fix: "Measure the device's supply. Scan all addresses with `i2c_master_probe` to see what answers. Convert an 8-bit address by shifting it right one bit. Check the address-select pins against the datasheet.",
  },
  {
    symptom: 'I2C transfers fail with ESP_ERR_TIMEOUT, or the bus scan is very slow',
    area: 'I2C',
    causes:
      'A line is stuck low or cannot rise. The reasons are missing pull-ups, a short, a device holding SDA low after an interrupted transfer, or pull-ups too weak for the bus capacitance and speed.',
    fix: 'With the bus idle, both lines should measure near 3.3 V. Fit external pull-ups (a few kilohms). Power-cycle the device to release a stuck SDA. Lower `scl_speed_hz` or shorten the wiring.',
  },
  {
    symptom: 'An SPI device returns only 0x00 or 0xFF',
    area: 'SPI',
    causes:
      'The device is not driving MISO. CS may not be reaching it or may be the wrong pin, MISO may be unconnected or swapped with MOSI, or the device may be unpowered or held in reset.',
    fix: "Check each of the four signals at the device's pins. Confirm `spics_io_num`, and confirm that CS goes low during a transaction, either with a logic analyser or by slowing the clock and probing.",
  },
  {
    symptom: 'SPI data is wrong but consistent, often shifted by one bit',
    area: 'SPI',
    causes:
      'The clock mode (CPOL/CPHA) does not match the device, or `length` was given in bytes where bits are expected, or the clock is too fast for the wiring or the GPIO-matrix routing.',
    fix: "Take the mode from the timing diagram in the device's datasheet. Set `length` to 8 × bytes. Reduce `clock_speed_hz` to 1 MHz while you debug.",
  },
  {
    symptom: 'A GPIO input reads random values',
    area: 'GPIO',
    causes:
      'The input is floating. Either no pull resistor is enabled, or the pin is one of GPIO34 to 39 on the ESP32, which have no internal pulls.',
    fix: 'Enable the internal pull-up or pull-down, or add an external resistor. On GPIO34 to 39 an external resistor is the only option.',
  },
  {
    symptom: 'The board crashes or resets as soon as a GPIO in the range 6 to 11 is configured (ESP32)',
    area: 'GPIO',
    causes:
      "Those pads are connected to the module's SPI flash. Reconfiguring them cuts the chip off from its own program.",
    fix: 'Choose different pins. On PSRAM modules, avoid GPIO16 and 17 as well. For other chips, consult the module datasheet for the flash and PSRAM pins.',
  },
  {
    symptom: 'ADC readings stop working or return errors once Wi-Fi is started',
    area: 'ADC',
    causes: 'The channel is on ADC2, and Wi-Fi uses ADC2 on the ESP32 (and S2/S3).',
    fix: 'Move the signal to an ADC1 pin (GPIO32 to 39 on the ESP32), and check the return value of `adc_oneshot_read`.',
  },
  {
    symptom: 'The ADC voltage is off by several percent, or differs between boards',
    area: 'ADC',
    causes:
      'There are four usual reasons: raw codes converted with an assumed 3.3 V reference, no calibration, a signal near the ends of the range, and high source impedance.',
    fix: 'Use the calibration driver (`adc_cali_raw_to_voltage`). Keep the signal mid-range for the attenuation you chose. For high-impedance sources, add about 100 nF at the pin and average several readings.',
  },
  {
    symptom: 'LEDC: an error that the requested frequency and duty resolution cannot be achieved',
    area: 'PWM',
    causes: "Frequency × 2^resolution exceeds what the timer's clock source can provide.",
    fix: 'Reduce `duty_resolution` or `freq_hz`. Compute the available counts per period as source clock ÷ frequency, and choose the largest power of two below it.',
  },
  {
    symptom: 'Wi-Fi never connects: repeated disconnect events',
    area: 'Wi-Fi',
    causes:
      'The SSID or password is wrong, or the access point is 5 GHz only (the ESP32 family discussed here is 2.4 GHz for Wi-Fi), or the security mode is unsupported, or the signal is weak, or the access point is rejecting new clients.',
    fix: 'Log the `reason` field of the disconnect event and look it up in the Wi-Fi guide. Confirm that the network is 2.4 GHz. Test near the access point, and test with a phone hotspot to rule out the router.',
  },
  {
    symptom: 'Wi-Fi connects, but network requests fail immediately',
    area: 'Wi-Fi',
    causes: 'The request was made before an IP address was assigned, or DNS is unavailable on that network.',
    fix: 'Start network work only after `IP_EVENT_STA_GOT_IP`. Log the assigned address and gateway. Check the return codes of the client library.',
  },
  {
    symptom: 'The build fails: the app partition is too small for the binary',
    area: 'Build',
    causes: 'The application image is larger than the app partition in the partition table (1 MB by default).',
    fix: 'You can shrink the image: inspect `idf.py size-components`, lower the log level, enable size optimisation, and remove unused components. Or you can make room: choose a larger-app partition table, or a custom `partitions.csv` that fits the flash chip.',
  },
  {
    symptom: 'The build fails with "header not found" in your own component',
    area: 'Build',
    causes: 'Your component does not declare the component that provides that header.',
    fix: "Add the providing component to `REQUIRES` or `PRIV_REQUIRES` in your component's `idf_component_register` call.",
  },
  {
    symptom: 'Code from a tutorial does not compile: unknown header or function',
    area: 'Build',
    causes:
      'The tutorial targets an older ESP-IDF (legacy ADC, timer or I2C drivers, `tcpip_adapter`, the old event loop) or the Arduino APIs.',
    fix: 'Check which IDF version the tutorial used. Then port the code to the current driver using the migration guides in the ESP-IDF documentation, or find the equivalent example in the `examples/` directory of the version you installed.',
  },
  {
    symptom: 'Settings from an earlier firmware reappear after reflashing',
    area: 'Storage',
    causes: '`idf.py flash` does not erase the NVS partition, so stored keys persist across firmware versions.',
    fix: 'During development, run `idf.py erase-flash` and flash again. In products, keep a schema version in NVS, and migrate or reset when it does not match.',
  },
  {
    symptom: 'The monitor shows garbage characters',
    area: 'Debugging',
    causes: 'The baud rate of the monitor does not match the console, or another device is driving the UART0 lines.',
    fix: "Match the monitor baud to the console setting in menuconfig. Disconnect anything on the UART0 pins. Note that on some boards the ROM's own first lines may use a different rate from the application.",
  },
  {
    symptom: 'ESP_LOGD / ESP_LOGV output never appears',
    area: 'Debugging',
    causes:
      'Those levels are above the compile-time maximum log level, so the calls were removed from the binary. Or the run-time level for that tag is lower.',
    fix: 'Raise the maximum (and default) log level in menuconfig and rebuild. If the level is already compiled in, call `esp_log_level_set` for the tag.',
  },
];

// ───────────────────────────────────────────────────────────── References
// docs.espressif.com and www.espressif.com URLs follow Espressif's standard documentation layout but could not be
// load-tested from the authoring environment (see docs/FACTS.md, UNVERIFIED item 9); github.com URLs were reachable.
const refs: Reference[] = [
  {
    org: 'Espressif',
    title: 'ESP-IDF Programming Guide (stable, ESP32)',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/',
    note: 'Use the chip selector at the top left to switch to the S3, C3 or C6',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF source and examples',
    url: 'https://github.com/espressif/esp-idf',
    note: 'The examples/ directory of each release tag matches the API of that release',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF Get Started',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/get-started/index.html',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF Build System',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/build-system.html',
  },
  {
    org: 'Espressif',
    title: 'ESP-IDF Migration Guides',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/migration-guides/index.html',
    note: 'This lists what changed between major versions, driver by driver',
  },
  {
    org: 'Espressif',
    title: 'Partition Tables',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/partition-tables.html',
  },
  {
    org: 'Espressif',
    title: 'Application Startup Flow',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/startup.html',
  },
  {
    org: 'Espressif',
    title: 'GPIO & RTC GPIO',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/gpio.html',
  },
  {
    org: 'Espressif',
    title: 'ADC Oneshot Mode Driver',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/adc_oneshot.html',
  },
  {
    org: 'Espressif',
    title: 'ADC Calibration Driver',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/adc_calibration.html',
  },
  {
    org: 'Espressif',
    title: 'LED Control (LEDC)',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/ledc.html',
  },
  {
    org: 'Espressif',
    title: 'General Purpose Timer (GPTimer)',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/gptimer.html',
  },
  {
    org: 'Espressif',
    title: 'ESP Timer (High Resolution Timer)',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/esp_timer.html',
  },
  {
    org: 'Espressif',
    title: 'Universal Asynchronous Receiver/Transmitter (UART)',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/uart.html',
  },
  {
    org: 'Espressif',
    title: 'Inter-Integrated Circuit (I2C)',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/i2c.html',
  },
  {
    org: 'Espressif',
    title: 'SPI Master Driver',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/spi_master.html',
  },
  {
    org: 'Espressif',
    title: 'Interrupt Allocation',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/intr_alloc.html',
  },
  {
    org: 'Espressif',
    title: 'FreeRTOS (IDF)',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/freertos_idf.html',
  },
  {
    org: 'Espressif',
    title: 'Watchdogs',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/wdts.html',
  },
  {
    org: 'Espressif',
    title: 'Non-Volatile Storage Library',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/storage/nvs_flash.html',
  },
  {
    org: 'Espressif',
    title: 'Wi-Fi Driver',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/wifi.html',
  },
  {
    org: 'Espressif',
    title: 'Bluetooth API',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/bluetooth/index.html',
  },
  {
    org: 'Espressif',
    title: 'Error Handling',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/error-handling.html',
  },
  {
    org: 'Espressif',
    title: 'Logging library',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/log.html',
  },
  {
    org: 'Espressif',
    title: 'Fatal Errors',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/fatal-errors.html',
  },
  {
    org: 'Espressif',
    title: 'IDF Monitor',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/tools/idf-monitor.html',
  },
  {
    org: 'Espressif',
    title: 'Core Dump',
    url: 'https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-guides/core_dump.html',
  },
  {
    org: 'Espressif',
    title: 'esptool documentation',
    url: 'https://docs.espressif.com/projects/esptool/en/latest/esp32/',
  },
  { org: 'Espressif', title: 'esptool source', url: 'https://github.com/espressif/esptool' },
  {
    org: 'Espressif',
    title: 'ESP32 Series Datasheet',
    url: 'https://www.espressif.com/sites/default/files/documentation/esp32_datasheet_en.pdf',
    note: 'Look here for pin definitions, strapping pins, and the electrical and ADC characteristics',
  },
  {
    org: 'Espressif',
    title: 'ESP32 Technical Reference Manual',
    url: 'https://www.espressif.com/sites/default/files/documentation/esp32_technical_reference_manual_en.pdf',
    note: 'This describes every peripheral at register level',
  },
  {
    org: 'Espressif',
    title: 'ESP32-S3 Series Datasheet',
    url: 'https://www.espressif.com/sites/default/files/documentation/esp32-s3_datasheet_en.pdf',
  },
  {
    org: 'Espressif',
    title: 'ESP32-S3 Technical Reference Manual',
    url: 'https://www.espressif.com/sites/default/files/documentation/esp32-s3_technical_reference_manual_en.pdf',
  },
  {
    org: 'Espressif',
    title: 'ESP Hardware Design Guidelines',
    url: 'https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32/index.html',
    note: 'This covers the power supply, strapping pins, flash and RF layout',
  },
  { org: 'Espressif', title: 'Arduino core for ESP32', url: 'https://github.com/espressif/arduino-esp32' },
  {
    org: 'NXP',
    title: 'UM10204: I2C-bus specification and user manual',
    url: 'https://www.nxp.com/docs/en/user-guide/UM10204.pdf',
  },
  { org: 'FreeRTOS', title: 'FreeRTOS Kernel source', url: 'https://github.com/FreeRTOS/FreeRTOS-Kernel' },
];

export default { skills, lessons, labs: [], glossary, troubleshooting, refs } satisfies SectionPart;
